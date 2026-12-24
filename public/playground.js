// Live WebRTC & rtci-turn STUN diagnostic playground (zero external deps).
(() => {
  const $ = (id) => document.getElementById(id);
  const logEl = $("pg-log");
  const statusEl = $("pg-status");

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

  async function probeStun(url, label) {
    const t0 = performance.now();
    const pc = new RTCPeerConnection({ iceServers: [{ urls: url }] });
    pc.createDataChannel("probe");
    const types = new Set();
    let srflx = null;
    let srflxMs = null;

    await new Promise((resolve) => {
      const timer = setTimeout(resolve, 3500);
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) {
          clearTimeout(timer);
          resolve();
          return;
        }
        const c = ev.candidate.candidate || "";
        const mType = c.match(/ typ (\w+)/);
        if (mType) types.add(mType[1]);
        if (mType && mType[1] === "srflx" && srflx === null) {
          srflxMs = performance.now() - t0;
          const parts = c.split(/\s+/);
          srflx = `${parts[4]}:${parts[5]}`;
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
    log(
      `STUN ${label} (${url}): ${
        srflx ? `srflx ${srflx} in ${srflxMs.toFixed(1)} ms` : "no srflx (UDP blocked or timeout)"
      }`,
    );
    return { srflx, ms: srflxMs, types: [...types] };
  }

  async function runStunProbes() {
    setStatus("Probing US & EU rtci-turn STUN servers…");
    setVal("pg-stun-us", "probing…");
    setVal("pg-stun-eu", "probing…");
    const [us, eu] = await Promise.all([
      probeStun("stun:turn-us.reachmy.dev:3478", "US Kansas City"),
      probeStun("stun:turn-eu.reachmy.dev:3478", "EU Helsinki"),
    ]);
    setVal(
      "pg-stun-us",
      us.ms != null ? `${us.ms.toFixed(1)} ms` : "blocked / timeout",
      us.ms != null ? "pg-ok" : "pg-warn",
    );
    setVal(
      "pg-stun-eu",
      eu.ms != null ? `${eu.ms.toFixed(1)} ms` : "blocked / timeout",
      eu.ms != null ? "pg-ok" : "pg-warn",
    );
    setVal("pg-srflx", us.srflx || eu.srflx || "none", us.srflx || eu.srflx ? "pg-ok" : "pg-warn");
    const allTypes = [...new Set([...us.types, ...eu.types])];
    setVal("pg-cand-types", allTypes.join(", ") || "none");
  }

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

    // 1. RTT ping-pong (40 samples)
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

  // Language tabs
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

  inspectCodecs();

  $("pg-run-stun")?.addEventListener("click", async () => {
    logEl.textContent = "Starting STUN probes…";
    await runStunProbes();
    setStatus("STUN probe complete.");
  });

  $("pg-run-dc")?.addEventListener("click", async () => {
    logEl.textContent = "Starting DTLS/SCTP loopback benchmark…";
    await runLoopbackBench();
    setStatus("Loopback benchmark complete.");
  });

  $("pg-run-all")?.addEventListener("click", async () => {
    logEl.textContent = "Starting full WebRTC + rtci-turn diagnostic…";
    inspectCodecs();
    await runStunProbes();
    await runLoopbackBench();
    setStatus("All diagnostics complete.");
  });
})();
