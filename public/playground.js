// Live WebRTC, Multi-Server NAT-Type, Custom TURN & SDP Inspector playground (zero external deps).
(() => {
  const $ = (id) => document.getElementById(id);
  const logEl = $("pg-log");
  const statusEl = $("pg-status");

  const STUN_US = "stun:turn-us.reachmy.dev:3478";
  const STUN_EU = "stun:turn-eu.reachmy.dev:3478";

  function log(msg) {
    if (!logEl) return;
    const ts = new Date().toISOString().slice(11, 23);
    logEl.textContent += `\n[${ts}] ${msg}`;
    logEl.scrollTop = logEl.scrollHeight;
  }

  function setStatus(msg) {
    if (statusEl) statusEl.textContent = msg;
  }

  function setVal(id, text, cls) {
    const el = $(id);
    if (!el) return;
    el.textContent = text;
    el.className = "pg-v" + (cls ? ` ${cls}` : "");
  }

  function escHtml(s) {
    return String(s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function isIPv6(addr) {
    return typeof addr === "string" && addr.includes(":");
  }

  function isIPv4(addr) {
    return typeof addr === "string" && /^\d{1,3}(\.\d{1,3}){3}$/.test(addr);
  }

  function isPrivateIPv4(ip) {
    if (!isIPv4(ip)) return false;
    const p = ip.split(".").map(Number);
    if (p[0] === 10 || p[0] === 127 || p[0] === 0) return true;
    if (p[0] === 172 && p[1] >= 16 && p[1] <= 31) return true;
    if (p[0] === 192 && p[1] === 168) return true;
    if (p[0] === 169 && p[1] === 254) return true;
    if (p[0] === 100 && p[1] >= 64 && p[1] <= 127) return true; // CGNAT 100.64.0.0/10
    return false;
  }

  function parseCandidateLine(line, eventUrl) {
    const raw = (line || "").replace(/^a=/, "").replace(/^candidate:/, "");
    const parts = raw.trim().split(/\s+/);
    if (parts.length < 8) return null;
    const out = {
      foundation: parts[0],
      component: Number(parts[1]),
      protocol: (parts[2] || "").toLowerCase(),
      priority: Number(parts[3]),
      address: parts[4],
      port: Number(parts[5]),
      type: parts[7] || "unknown",
      raddr: null,
      rport: null,
      url: eventUrl || null,
    };
    for (let i = 8; i + 1 < parts.length; i += 2) {
      if (parts[i] === "raddr") out.raddr = parts[i + 1];
      else if (parts[i] === "rport") out.rport = Number(parts[i + 1]);
    }
    return out;
  }

  // ---------- 1. Browser Codec Capabilities ----------
  function inspectCodecs() {
    if (typeof RTCRtpSender === "undefined" || !RTCRtpSender.getCapabilities) {
      setVal("pg-codec-hevc", "unsupported API", "pg-warn");
      return;
    }
    const v = (RTCRtpSender.getCapabilities("video")?.codecs || []).map((c) =>
      c.mimeType.toLowerCase()
    );
    const a = (RTCRtpSender.getCapabilities("audio")?.codecs || []).map((c) =>
      c.mimeType.toLowerCase()
    );
    const has = (arr, needle) => arr.some((m) => m.includes(needle));
    setVal(
      "pg-codec-hevc",
      has(v, "h265") || has(v, "hevc") ? "Supported (HW)" : "Not advertised",
      has(v, "h265") || has(v, "hevc") ? "pg-ok" : "pg-warn",
    );
    setVal(
      "pg-codec-av1",
      has(v, "av1") ? "Supported" : "Not advertised",
      has(v, "av1") ? "pg-ok" : "pg-warn",
    );
    const legacy = ["h264", "vp9", "vp8"].filter((c) => has(v, c)).map((c) => c.toUpperCase()).join(
      " · ",
    );
    setVal("pg-codec-legacy", legacy || "None", legacy ? "pg-ok" : "pg-warn");
    const audio = ["opus", "red", "g722"].filter((c) => has(a, c)).map((c) => c.toUpperCase()).join(
      " · ",
    );
    setVal("pg-codec-audio", audio || "None", audio ? "pg-ok" : "pg-warn");
  }

  // ---------- 2. Multi-Server NAT-Type Detection (Single-PC US + EU STUN) ----------
  async function probeSingleStunRtt(url) {
    const t0 = performance.now();
    const pc = new RTCPeerConnection({ iceServers: [{ urls: url }] });
    pc.createDataChannel("rtt");
    let srflx = null;
    let ms = null;
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3000);
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          clearTimeout(timer);
          resolve();
          return;
        }
        const parsed = parseCandidateLine(ev.candidate.candidate, ev.url);
        if (parsed && parsed.type === "srflx" && srflx === null) {
          ms = performance.now() - t0;
          srflx = `${parsed.address}:${parsed.port}`;
          clearTimeout(timer);
          resolve();
        }
      };
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => {
        clearTimeout(timer);
        resolve();
      });
    });
    pc.close();
    return { srflx, ms };
  }

  async function runNatAndStunProbes() {
    setStatus("Running multi-server NAT-type detection (US + EU STUN in single gather)…");
    setVal("pg-nat-type", "detecting…");
    setVal("pg-stun-us", "probing…");
    setVal("pg-stun-eu", "probing…");
    setVal("pg-srflx", "—");
    setVal("pg-ip-stack", "—");
    setVal("pg-mdns", "—");
    setVal("pg-cand-types", "—");

    const t0 = performance.now();
    const pc = new RTCPeerConnection({
      iceServers: [
        { urls: STUN_US },
        { urls: STUN_EU },
      ],
    });
    pc.createDataChannel("nat-probe");

    const gathered = [];
    const types = new Set();
    let usEntry = null;
    let euEntry = null;

    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 4500);
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          clearTimeout(timer);
          resolve();
          return;
        }
        const elapsed = performance.now() - t0;
        const parsed = parseCandidateLine(ev.candidate.candidate, ev.url);
        if (!parsed) return;
        parsed.ms = elapsed;
        gathered.push(parsed);
        types.add(parsed.type);

        if (parsed.type === "srflx") {
          const urlStr = (ev.url || "").toLowerCase();
          if (urlStr.includes("turn-us") && !usEntry) usEntry = parsed;
          else if (urlStr.includes("turn-eu") && !euEntry) euEntry = parsed;
          log(
            `[Single-PC gather] srflx ${parsed.address}:${parsed.port} (base ${
              parsed.raddr || "0.0.0.0"
            }:${parsed.rport ?? 0}) via ${ev.url || "STUN"} in ${elapsed.toFixed(1)} ms`,
          );
        }
      };
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(() => {
        clearTimeout(timer);
        resolve();
      });
    });
    pc.close();

    // Some browsers deduplicate identical srflx ip:port across multiple STUN servers in a
    // single RTCPeerConnection. If one edge didn't emit a separate event, verify its reachability
    // & RTT so we distinguish "Cone NAT (deduplicated identical mapping)" from "Edge blocked".
    let usMs = usEntry ? usEntry.ms : null;
    let euMs = euEntry ? euEntry.ms : null;
    let usReachable = Boolean(usEntry);
    let euReachable = Boolean(euEntry);

    if (!usEntry || !euEntry) {
      const checks = [];
      if (!usEntry) {
        checks.push(
          probeSingleStunRtt(STUN_US).then((r) => {
            if (r.srflx) {
              usReachable = true;
              usMs = r.ms;
              log(`STUN US reachability check: ${r.srflx} in ${r.ms.toFixed(1)} ms`);
            } else {
              log("STUN US reachability check: blocked / timeout");
            }
          }),
        );
      }
      if (!euEntry) {
        checks.push(
          probeSingleStunRtt(STUN_EU).then((r) => {
            if (r.srflx) {
              euReachable = true;
              euMs = r.ms;
              log(`STUN EU reachability check: ${r.srflx} in ${r.ms.toFixed(1)} ms`);
            } else {
              log("STUN EU reachability check: blocked / timeout");
            }
          }),
        );
      }
      await Promise.all(checks);
    }

    setVal(
      "pg-stun-us",
      usMs != null ? `${usMs.toFixed(1)} ms` : "blocked / timeout",
      usMs != null ? "pg-ok" : "pg-warn",
    );
    setVal(
      "pg-stun-eu",
      euMs != null ? `${euMs.toFixed(1)} ms` : "blocked / timeout",
      euMs != null ? "pg-ok" : "pg-warn",
    );

    // Analyze host candidates for IPv4/IPv6 & mDNS .local privacy
    const hosts = gathered.filter((c) => c.type === "host");
    const srflxAll = gathered.filter((c) => c.type === "srflx");
    const srflxV4 = srflxAll.filter((c) => isIPv4(c.address));
    const hasV4 = gathered.some((c) => isIPv4(c.address));
    const hasV6 = gathered.some((c) => isIPv6(c.address));
    const hasMdns = hosts.some((c) => c.address.toLowerCase().endsWith(".local"));
    const hasRawLanHost = hosts.some(
      (c) => (isIPv4(c.address) && isPrivateIPv4(c.address)) || isIPv6(c.address),
    );
    const publicHostSet = new Set(
      hosts
        .filter((c) => isIPv4(c.address) && !isPrivateIPv4(c.address))
        .map((c) => `${c.address}:${c.port}`),
    );

    // Classify NAT Mapping Type across the single-PC multi-STUN gather
    let natLabel = "UDP Blocked";
    let natCls = "pg-err";

    if (srflxAll.length === 0) {
      natLabel = "UDP Blocked (use turns:443)";
      natCls = "pg-err";
    } else {
      // Group IPv4 srflx candidates by local base socket (raddr:rport)
      const byBase = new Map();
      for (const c of srflxV4.length ? srflxV4 : srflxAll) {
        const baseKey = `${c.raddr || "0.0.0.0"}:${c.rport ?? 0}`;
        if (!byBase.has(baseKey)) byBase.set(baseKey, new Set());
        byBase.get(baseKey).add(`${c.address}:${c.port}`);
      }
      let symmetricDetected = false;
      for (const mappings of byBase.values()) {
        if (mappings.size >= 2) {
          symmetricDetected = true;
          break;
        }
      }
      // Also compare US vs EU directly if both emitted distinct srflx events on IPv4
      if (
        !symmetricDetected &&
        usEntry &&
        euEntry &&
        isIPv4(usEntry.address) === isIPv4(euEntry.address) &&
        `${usEntry.address}:${usEntry.port}` !== `${euEntry.address}:${euEntry.port}`
      ) {
        symmetricDetected = true;
      }

      const uniqueV4Maps = [...new Set(srflxV4.map((c) => `${c.address}:${c.port}`))];
      const isDirect = uniqueV4Maps.some((m) => publicHostSet.has(m));

      if (symmetricDetected) {
        natLabel = "Symmetric NAT (Address/Port-Dependent)";
        natCls = "pg-warn";
      } else if (isDirect) {
        natLabel = "Direct / Open (No NAT)";
        natCls = "pg-ok";
      } else if (usReachable && euReachable) {
        natLabel = "Cone NAT (Endpoint-Independent)";
        natCls = "pg-ok";
      } else {
        natLabel = "Partial (1 STUN edge reachable)";
        natCls = "pg-warn";
      }
    }

    setVal("pg-nat-type", natLabel, natCls);

    // Reflexive IP:port summary
    const usStr = usEntry ? `${usEntry.address}:${usEntry.port}` : null;
    const euStr = euEntry ? `${euEntry.address}:${euEntry.port}` : null;
    if (usStr && euStr) {
      setVal(
        "pg-srflx",
        usStr === euStr ? `${usStr} (identical)` : `US ${usStr} ≠ EU ${euStr}`,
        usStr === euStr ? "pg-ok" : "pg-warn",
      );
    } else if (srflxAll.length > 0) {
      const first = `${srflxAll[0].address}:${srflxAll[0].port}`;
      setVal(
        "pg-srflx",
        usReachable && euReachable ? `${first} (same across US & EU)` : first,
        "pg-ok",
      );
    } else {
      setVal("pg-srflx", "none", "pg-warn");
    }

    // IPv4 / IPv6 stack
    const ipStack = hasV4 && hasV6
      ? "Dual-Stack (IPv4 + IPv6)"
      : hasV4
      ? "IPv4 only"
      : hasV6
      ? "IPv6 only"
      : "Masked / None";
    setVal("pg-ip-stack", ipStack, hasV4 || hasV6 ? "pg-ok" : "pg-warn");

    // mDNS .local host privacy check
    const mdnsText = hasMdns && !hasRawLanHost
      ? "Active (.local host masked)"
      : hasMdns && hasRawLanHost
      ? "Mixed (.local + raw host)"
      : hasRawLanHost
      ? "Off (LAN IP exposed)"
      : "No host candidates";
    setVal("pg-mdns", mdnsText, hasMdns ? "pg-ok" : "pg-info");

    setVal("pg-cand-types", [...types].join(", ") || "none");
    log(`NAT Classification: ${natLabel} | IP Stack: ${ipStack} | mDNS: ${mdnsText}`);
  }

  // ---------- 3. DTLS / SCTP Loopback Benchmark ----------
  async function runLoopbackBench() {
    setStatus("Running DTLS + SCTP DataChannel benchmark…");
    setVal("pg-handshake", "connecting…");
    const t0 = performance.now();
    const a = new RTCPeerConnection();
    const b = new RTCPeerConnection();
    a.onicecandidate = (e) => e.candidate && b.addIceCandidate(e.candidate).catch(() => {});
    b.onicecandidate = (e) => e.candidate && a.addIceCandidate(e.candidate).catch(() => {});

    const dc = a.createDataChannel("bench", { ordered: true });
    dc.binaryType = "arraybuffer";
    let remoteDc = null;
    const openP = new Promise((res) => {
      dc.onopen = res;
    });
    const remoteP = new Promise((res) => {
      b.ondatachannel = (ev) => {
        remoteDc = ev.channel;
        remoteDc.binaryType = "arraybuffer";
        res();
      };
    });

    const offer = await a.createOffer();
    await a.setLocalDescription(offer);
    await b.setRemoteDescription(offer);
    const answer = await b.createAnswer();
    await b.setLocalDescription(answer);
    await a.setRemoteDescription(answer);
    await Promise.all([openP, remoteP]);
    const handshakeMs = performance.now() - t0;
    setVal("pg-handshake", `${handshakeMs.toFixed(1)} ms`, "pg-ok");
    log(`DTLS + ICE + SCTP handshake completed in ${handshakeMs.toFixed(1)} ms`);

    // 1. RTT ping-pong (40 samples, discard first 5 warmup)
    const rtts = [];
    remoteDc.onmessage = (ev) => {
      if (typeof ev.data === "string" && ev.data.startsWith("ping:")) {
        remoteDc.send(ev.data);
      }
    };
    for (let i = 0; i < 40; i++) {
      const p0 = performance.now();
      await new Promise((res) => {
        dc.onmessage = () => res();
        dc.send(`ping:${i}`);
      });
      if (i >= 5) rtts.push(performance.now() - p0);
    }
    rtts.sort((x, y) => x - y);
    const p50 = rtts[Math.floor(rtts.length * 0.5)] || 0;
    const p99 = rtts[Math.min(rtts.length - 1, Math.floor(rtts.length * 0.99))] || 0;
    setVal("pg-rtt", `${p50.toFixed(2)} ms / ${p99.toFixed(2)} ms`, "pg-ok");
    log(`SCTP DataChannel RTT (35 samples): p50=${p50.toFixed(2)} ms, p99=${p99.toFixed(2)} ms`);

    // 2. 8 MiB burst throughput (512 × 16 KiB chunks)
    const totalBytes = 8 * 1024 * 1024;
    const chunk = new Uint8Array(16384);
    let rxBytes = 0;
    const b0 = performance.now();
    await new Promise((res) => {
      remoteDc.onmessage = (ev) => {
        rxBytes += ev.data.byteLength || 0;
        if (rxBytes >= totalBytes) res();
      };
      let sent = 0;
      dc.bufferedAmountLowThreshold = 256 * 1024;
      const pump = () => {
        while (sent < totalBytes && dc.bufferedAmount < 1024 * 1024) {
          dc.send(chunk);
          sent += chunk.byteLength;
        }
      };
      dc.onbufferedamountlow = pump;
      pump();
    });
    const elapsedSec = (performance.now() - b0) / 1000;
    const mbps = (totalBytes * 8) / elapsedSec / 1e6;
    setVal("pg-tput", `${mbps.toFixed(0)} Mbit/s`, "pg-ok");
    log(
      `SCTP 8 MiB burst: ${mbps.toFixed(1)} Mbit/s (${
        (totalBytes / 1048576 / elapsedSec).toFixed(1)
      } MiB/s)`,
    );

    // 3. Negotiated DTLS cipher / transport from getStats()
    let dtlsInfo = "DTLS/SCTP";
    try {
      const stats = await a.getStats();
      stats.forEach((s) => {
        if (s.type === "transport") {
          const parts = [s.tlsVersion, s.dtlsCipher, s.srtpCipher].filter(Boolean);
          if (parts.length) dtlsInfo = parts.join(" · ");
        }
      });
    } catch {
      // Optional transport stats not exposed by all browsers.
    }
    setVal("pg-dtls", dtlsInfo, "pg-ok");
    log(`Transport stats: ${dtlsInfo}`);

    a.close();
    b.close();
  }

  // ---------- 4. Custom TURN / turns: Credential Probe ----------
  async function runCustomTurnProbe() {
    const url = ($("pg-turn-url")?.value || "").trim();
    const username = ($("pg-turn-user")?.value || "").trim();
    const credential = ($("pg-turn-cred")?.value || "").trim();
    const relayOnly = Boolean($("pg-turn-relay-only")?.checked);

    if (!url || !/^turns?:/i.test(url)) {
      setVal("pg-turn-status", "Enter a turn: or turns: URL", "pg-warn");
      setVal("pg-turn-rtt", "—");
      setVal("pg-turn-addr", "—");
      setVal("pg-turn-detail", "Example: turns:turn-us.reachmy.dev:5349?transport=tcp");
      return;
    }

    setVal("pg-turn-status", "Allocating relay…", "pg-info");
    setVal("pg-turn-rtt", "—");
    setVal("pg-turn-addr", "—");
    setVal("pg-turn-detail", relayOnly ? "policy=relay" : "policy=all");
    log(`Custom TURN probe: ${url} (relayOnly=${relayOnly})`);

    const iceServer = { urls: url };
    if (username) iceServer.username = username;
    if (credential) iceServer.credential = credential;

    let pc;
    try {
      pc = new RTCPeerConnection({
        iceServers: [iceServer],
        iceTransportPolicy: relayOnly ? "relay" : "all",
      });
    } catch (err) {
      setVal("pg-turn-status", "Invalid config", "pg-err");
      setVal("pg-turn-detail", String(err?.message || err), "pg-err");
      log(`Custom TURN config error: ${err?.message || err}`);
      return;
    }

    pc.createDataChannel("turn-probe");
    const t0 = performance.now();
    let relayCand = null;
    let relayMs = null;
    let lastError = null;

    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 6000);
      pc.onicecandidateerror = (ev) => {
        if (ev.errorCode && ev.errorCode !== 701) {
          lastError = `${ev.errorCode} ${ev.errorText || ""}`.trim();
        } else if (!lastError && ev.errorCode) {
          lastError = `${ev.errorCode} ${ev.errorText || "ICE server error"}`.trim();
        }
        log(
          `TURN candidate error (${ev.url || url}): ${ev.errorCode} ${ev.errorText || ""}`.trim(),
        );
      };
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          clearTimeout(timer);
          resolve();
          return;
        }
        const parsed = parseCandidateLine(ev.candidate.candidate, ev.url);
        if (parsed && parsed.type === "relay" && !relayCand) {
          relayCand = parsed;
          relayMs = performance.now() - t0;
          clearTimeout(timer);
          resolve();
        }
      };
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch((err) => {
        lastError = String(err?.message || err);
        clearTimeout(timer);
        resolve();
      });
    });

    pc.close();

    if (relayCand) {
      const transport = url.toLowerCase().startsWith("turns:")
        ? "TLS (turns)"
        : url.toLowerCase().includes("transport=tcp")
        ? "TCP (turn)"
        : "UDP (turn)";
      setVal("pg-turn-status", "Allocated (relay OK)", "pg-ok");
      setVal("pg-turn-rtt", `${relayMs.toFixed(1)} ms`, "pg-ok");
      setVal("pg-turn-addr", `${relayCand.address}:${relayCand.port}`, "pg-ok");
      setVal("pg-turn-detail", `${transport} · ${relayCand.protocol.toUpperCase()}`, "pg-info");
      log(
        `Custom TURN SUCCESS: relay ${relayCand.address}:${relayCand.port} (${transport}) in ${
          relayMs.toFixed(1)
        } ms`,
      );
    } else {
      setVal("pg-turn-status", lastError ? "Allocation Failed" : "Timeout / Blocked", "pg-err");
      setVal("pg-turn-rtt", "—");
      setVal("pg-turn-addr", "none", "pg-warn");
      setVal(
        "pg-turn-detail",
        lastError || "No relay candidate within 6s (check URL, TLS cert, or credentials)",
        "pg-warn",
      );
      log(`Custom TURN FAILED: ${lastError || "timeout (6s)"}`);
    }
  }

  // ---------- 5. Interactive Live SDP Inspector ----------
  const SAMPLE_SDP = `v=0
o=rtci 482910482 2 IN IP4 127.0.0.1
s=rtci-simulcast-and-sip-sdes-demo
t=0 0
a=group:BUNDLE 0 1 2
a=ice-options:trickle renomination
a=fingerprint:sha-256 9F:1A:4B:7C:22:8E:D1:0A:54:B3:66:90:12:4C:EE:7A:33:8D:51:F0:2B:99:C4:17:E2:05:81:6B:4D:A9:3F:0C
m=audio 9 UDP/TLS/RTP/SAVPF 111 9 0
c=IN IP4 0.0.0.0
a=mid:0
a=sendrecv
a=ice-ufrag:r7c1
a=ice-pwd:supersecreticepassword24chars
a=setup:actpass
a=rtpmap:111 opus/48000/2
a=fmtp:111 minptime=10;useinbandfec=1
a=rtpmap:9 G722/8000
a=rtpmap:0 PCMU/8000
a=extmap:1 urn:ietf:params:rtp-hdrext:ssrc-audio-level
a=extmap:3 http://www.webrtc.org/experiments/rtp-hdrext/abs-capture-time
a=crypto:1 AES_CM_128_HMAC_SHA1_80 inline:d0RmdmcmVCspeEc3QGZiNWpVLFJhQX1cfHAwJSoj
a=candidate:1 1 udp 2122260223 192.0.2.10 54320 typ host
a=candidate:2 1 udp 1686052607 198.51.100.42 41920 typ srflx raddr 192.0.2.10 rport 54320
m=video 9 UDP/TLS/RTP/SAVPF 45 98 96 102 97
c=IN IP4 0.0.0.0
a=mid:1
a=sendonly
a=ice-ufrag:r7c1
a=ice-pwd:supersecreticepassword24chars
a=setup:actpass
a=rtpmap:45 AV1/90000
a=rtpmap:98 H265/90000
a=fmtp:98 profile-id=2;tier-flag=0;level-id=120
a=rtpmap:96 H264/90000
a=fmtp:96 level-asymmetry-allowed=1;packetization-mode=1;profile-level-id=42e01f
a=rtpmap:102 VP9/90000
a=fmtp:102 profile-id=2
a=rtpmap:97 rtx/90000
a=fmtp:97 apt=96
a=rtcp-fb:96 nack pli
a=rtcp-fb:96 transport-cc
a=extmap:2 http://www.ietf.org/id/draft-holmer-rmcat-transport-wide-cc-extensions-01
a=extmap:4 urn:ietf:params:rtp-hdrext:sdes:rtp-stream-id
a=rid:low send
a=rid:mid send
a=rid:high send
a=simulcast:send low;mid;high
m=application 9 UDP/DTLS/SCTP webrtc-datachannel
c=IN IP4 0.0.0.0
a=mid:2
a=sctp-port:5000
a=max-message-size:262144`;

  function parseSdp(raw) {
    const lines = (raw || "").replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter(
      Boolean,
    );
    const session = {
      origin: null,
      name: null,
      bundle: null,
      iceUfrag: null,
      icePwd: null,
      iceOptions: [],
      fingerprint: null,
      setup: null,
      crypto: [],
      media: [],
    };
    let cur = null;

    for (const line of lines) {
      if (line.startsWith("m=")) {
        const parts = line.slice(2).split(/\s+/);
        cur = {
          kind: parts[0] || "unknown",
          port: parts[1] || "0",
          proto: parts[2] || "",
          payloads: parts.slice(3),
          mid: null,
          direction: "sendrecv",
          iceUfrag: null,
          icePwd: null,
          fingerprint: null,
          setup: null,
          rtpmap: new Map(),
          fmtp: new Map(),
          rtcpFb: new Set(),
          rids: [],
          simulcast: [],
          crypto: [],
          candidates: [],
          extmaps: [],
          sctpPort: null,
        };
        session.media.push(cur);
        continue;
      }

      if (!cur) {
        if (line.startsWith("o=")) session.origin = line.slice(2);
        else if (line.startsWith("s=")) session.name = line.slice(2);
        else if (line.startsWith("a=group:BUNDLE ")) session.bundle = line.slice(15);
        else if (line.startsWith("a=ice-ufrag:")) session.iceUfrag = line.slice(12);
        else if (line.startsWith("a=ice-pwd:")) session.icePwd = line.slice(10);
        else if (line.startsWith("a=ice-options:")) {
          session.iceOptions.push(...line.slice(14).split(/\s+/));
        } else if (line.startsWith("a=fingerprint:")) session.fingerprint = line.slice(14);
        else if (line.startsWith("a=setup:")) session.setup = line.slice(8);
        else if (line.startsWith("a=crypto:")) session.crypto.push(line.slice(9));
        continue;
      }

      if (line.startsWith("a=mid:")) cur.mid = line.slice(6);
      else if (["a=sendrecv", "a=sendonly", "a=recvonly", "a=inactive"].includes(line)) {
        cur.direction = line.slice(2);
      } else if (line.startsWith("a=ice-ufrag:")) cur.iceUfrag = line.slice(12);
      else if (line.startsWith("a=ice-pwd:")) cur.icePwd = line.slice(10);
      else if (line.startsWith("a=fingerprint:")) cur.fingerprint = line.slice(14);
      else if (line.startsWith("a=setup:")) cur.setup = line.slice(8);
      else if (line.startsWith("a=sctp-port:")) cur.sctpPort = line.slice(12);
      else if (line.startsWith("a=rtpmap:")) {
        const m = /^a=rtpmap:(\S+)\s+(.+)$/.exec(line);
        if (m) cur.rtpmap.set(m[1], m[2]);
      } else if (line.startsWith("a=fmtp:")) {
        const m = /^a=fmtp:(\S+)\s+(.+)$/.exec(line);
        if (m) cur.fmtp.set(m[1], m[2]);
      } else if (line.startsWith("a=rtcp-fb:")) {
        const m = /^a=rtcp-fb:\S+\s+(.+)$/.exec(line);
        if (m) cur.rtcpFb.add(m[1]);
      } else if (line.startsWith("a=rid:")) {
        cur.rids.push(line.slice(6));
      } else if (line.startsWith("a=simulcast:")) {
        cur.simulcast.push(line.slice(12));
      } else if (line.startsWith("a=crypto:")) {
        cur.crypto.push(line.slice(9));
      } else if (line.startsWith("a=candidate:")) {
        const c = parseCandidateLine(line, null);
        if (c) cur.candidates.push(c);
      } else if (line.startsWith("a=extmap:")) {
        const m = /^a=extmap:(\d+)\S*\s+(\S+)$/.exec(line);
        if (m) cur.extmaps.push({ id: m[1], uri: m[2] });
      }
    }

    return session;
  }

  function codecChipClass(name) {
    const u = name.toUpperCase();
    if (u.startsWith("AV1") || u.startsWith("H265") || u.startsWith("HEVC")) return "accent";
    if (
      u.startsWith("H264") || u.startsWith("VP9") || u.startsWith("OPUS") || u.startsWith("G722")
    ) {
      return "cyan";
    }
    return "";
  }

  function renderSdp(raw) {
    const out = $("pg-sdp-output");
    if (!out) return;
    if (!raw || !raw.trim()) {
      out.innerHTML =
        `<p class="pg-note">Paste an SDP or click <strong>Inspect Local Offer</strong> to analyze it.</p>`;
      return;
    }

    const s = parseSdp(raw);
    if (s.media.length === 0 && !s.origin) {
      out.innerHTML =
        `<p class="pg-note pg-warn">No valid SDP lines (<code>v=0</code> / <code>m=</code>) detected.</p>`;
      return;
    }

    const ufrag = s.iceUfrag || s.media.find((m) => m.iceUfrag)?.iceUfrag || "—";
    const fp = s.fingerprint || s.media.find((m) => m.fingerprint)?.fingerprint || "—";
    const fpShort = fp.length > 44 ? `${fp.slice(0, 38)}…` : fp;
    const setup = s.setup || s.media.find((m) => m.setup)?.setup || "—";
    const allCands = s.media.flatMap((m) => m.candidates);
    const allCryptos = [...s.crypto, ...s.media.flatMap((m) => m.crypto)];

    let html = `
      <div class="pg-card" style="background:#0e1119;margin-bottom:.85rem">
        <h3>Session Overview <span class="pg-chip cyan">${s.media.length} m-section(s)</span></h3>
        <div class="pg-kv"><span class="pg-k">ICE ufrag / options</span><span class="pg-v">${
      escHtml(ufrag)
    }${s.iceOptions.length ? ` (${escHtml(s.iceOptions.join(", "))})` : ""}</span></div>
        <div class="pg-kv"><span class="pg-k">DTLS Fingerprint / Setup</span><span class="pg-v" title="${
      escHtml(fp)
    }">${escHtml(fpShort)} · ${escHtml(setup)}</span></div>
        <div class="pg-kv"><span class="pg-k">BUNDLE Group</span><span class="pg-v">${
      escHtml(s.bundle || "none")
    }</span></div>
        <div class="pg-kv"><span class="pg-k">ICE Candidates / SRTP-SDES</span><span class="pg-v">${allCands.length} candidate(s) · ${allCryptos.length} a=crypto line(s)</span></div>
      </div>
      <div class="pg-sdp-grid">
    `;

    for (const m of s.media) {
      const codecsHtml = m.rtpmap.size > 0
        ? [...m.rtpmap.entries()].map(([pt, spec]) => {
          const fmtp = m.fmtp.get(pt);
          const title = fmtp ? `fmtp: ${fmtp}` : spec;
          return `<span class="pg-chip ${codecChipClass(spec)}" title="${escHtml(title)}">${
            escHtml(spec)
          } (PT ${escHtml(pt)})</span>`;
        }).join("")
        : m.sctpPort
        ? `<span class="pg-chip green">SCTP port ${escHtml(m.sctpPort)}</span>`
        : `<span class="pg-chip">${escHtml(m.payloads.join(" "))}</span>`;

      const simHtml = (m.rids.length || m.simulcast.length)
        ? `<div class="pg-subhead">Simulcast RIDs</div><div class="pg-chip-row">${
          m.rids.map((r) => `<span class="pg-chip accent">rid:${escHtml(r)}</span>`).join("")
        }${
          m.simulcast.map((sc) => `<span class="pg-chip green">simulcast: ${escHtml(sc)}</span>`)
            .join("")
        }</div>`
        : "";

      const cryptoHtml = m.crypto.length
        ? `<div class="pg-subhead">RFC 4568 SRTP-SDES (a=crypto)</div><div class="pg-chip-row">${
          m.crypto.map((c) => {
            const parts = c.split(/\s+/);
            const tag = parts[0] || "";
            const suite = parts[1] || c;
            return `<span class="pg-chip warn">tag ${escHtml(tag)}: ${escHtml(suite)}</span>`;
          }).join("")
        }</div>`
        : "";

      const extHtml = m.extmaps.length
        ? `<div class="pg-subhead">Header Extensions (${m.extmaps.length})</div><div class="pg-chip-row">${
          m.extmaps.slice(0, 8).map((e) => {
            const shortUri = e.uri.split("/").pop() || e.uri;
            return `<span class="pg-chip" title="${escHtml(e.uri)}">#${escHtml(e.id)} ${
              escHtml(shortUri)
            }</span>`;
          }).join("")
        }</div>`
        : "";

      const candHtml = m.candidates.length
        ? `<div class="pg-subhead">ICE Candidates (${m.candidates.length})</div><div class="pg-chip-row">${
          m.candidates.map((c) =>
            `<span class="pg-chip">${escHtml(c.type)} ${escHtml(c.protocol)} ${
              escHtml(c.address)
            }:${c.port}</span>`
          ).join("")
        }</div>`
        : "";

      html += `
        <div class="pg-card" style="background:#0e1119">
          <h3>
            <span>m=${escHtml(m.kind)}${m.mid != null ? ` (mid ${escHtml(m.mid)})` : ""}</span>
            <span class="pg-chip cyan">${escHtml(m.direction)}</span>
          </h3>
          <div class="pg-kv"><span class="pg-k">Transport</span><span class="pg-v">${
        escHtml(m.proto)
      }</span></div>
          ${
        m.iceUfrag
          ? `<div class="pg-kv"><span class="pg-k">ICE ufrag / setup</span><span class="pg-v">${
            escHtml(m.iceUfrag)
          } · ${escHtml(m.setup || setup)}</span></div>`
          : ""
      }
          <div class="pg-subhead">Codecs / Payload</div>
          <div class="pg-chip-row">${codecsHtml}</div>
          ${simHtml}
          ${cryptoHtml}
          ${extHtml}
          ${candHtml}
        </div>
      `;
    }

    html += `</div>`;
    out.innerHTML = html;
  }

  async function inspectLocalOffer() {
    const input = $("pg-sdp-input");
    if (!input) return;
    setStatus("Generating local WebRTC offer (audio + video + DataChannel)…");
    const pc = new RTCPeerConnection({ iceServers: [{ urls: STUN_US }] });
    pc.addTransceiver("audio", { direction: "sendrecv" });
    pc.addTransceiver("video", { direction: "sendrecv" });
    pc.createDataChannel("inspect");

    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);

    // Wait briefly (up to 1.2s) for initial ICE candidates to enrich the local SDP
    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 1200);
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          clearTimeout(timer);
          resolve();
        }
      };
    });

    const sdp = pc.localDescription?.sdp || offer.sdp || "";
    pc.close();
    input.value = sdp;
    renderSdp(sdp);
    log(`SDP Inspector: generated & parsed local WebRTC offer (${sdp.split("\n").length} lines)`);
    setStatus("Local offer inspected.");
  }

  // ---------- Language tabs ----------
  document.querySelectorAll("[data-pg-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const target = btn.getAttribute("data-pg-tab");
      document.querySelectorAll("[data-pg-tab]").forEach((b) =>
        b.classList.toggle("active", b === btn)
      );
      document.querySelectorAll("[data-pg-panel]").forEach((p) =>
        p.classList.toggle("active", p.getAttribute("data-pg-panel") === target)
      );
    });
  });

  // ---------- Event wiring ----------
  inspectCodecs();

  $("pg-run-stun")?.addEventListener("click", async () => {
    if (logEl) logEl.textContent = "Starting multi-server NAT-type & STUN probe…";
    await runNatAndStunProbes();
    setStatus("NAT-type & STUN probe complete.");
  });

  $("pg-run-dc")?.addEventListener("click", async () => {
    if (logEl) logEl.textContent = "Starting DTLS/SCTP loopback benchmark…";
    await runLoopbackBench();
    setStatus("Loopback benchmark complete.");
  });

  $("pg-run-all")?.addEventListener("click", async () => {
    if (logEl) logEl.textContent = "Starting full WebRTC + multi-server NAT diagnostic…";
    inspectCodecs();
    await runNatAndStunProbes();
    await runLoopbackBench();
    setStatus("All diagnostics complete.");
  });

  $("pg-turn-run")?.addEventListener("click", () => {
    runCustomTurnProbe();
  });

  $("pg-turn-clear")?.addEventListener("click", () => {
    if ($("pg-turn-url")) $("pg-turn-url").value = "";
    if ($("pg-turn-user")) $("pg-turn-user").value = "";
    if ($("pg-turn-cred")) $("pg-turn-cred").value = "";
    setVal("pg-turn-status", "Idle");
    setVal("pg-turn-rtt", "—");
    setVal("pg-turn-addr", "—");
    setVal("pg-turn-detail", "—");
  });

  $("pg-sdp-local")?.addEventListener("click", () => {
    inspectLocalOffer().catch((err) => {
      log(`Local offer error: ${err?.message || err}`);
      setStatus("Failed to generate local offer.");
    });
  });

  $("pg-sdp-sample")?.addEventListener("click", () => {
    const input = $("pg-sdp-input");
    if (input) {
      input.value = SAMPLE_SDP;
      renderSdp(SAMPLE_SDP);
      log("SDP Inspector: loaded sample Simulcast + RFC 4568 SRTP-SDES SDP");
    }
  });

  $("pg-sdp-parse")?.addEventListener("click", () => {
    const input = $("pg-sdp-input");
    if (input) renderSdp(input.value);
  });

  $("pg-sdp-clear")?.addEventListener("click", () => {
    const input = $("pg-sdp-input");
    if (input) input.value = "";
    renderSdp("");
  });

  $("pg-sdp-input")?.addEventListener("input", (ev) => {
    renderSdp(ev.target.value);
  });
})();
