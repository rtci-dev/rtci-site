// The landing page. Every statement here restates rtci's README, its manifests or the audit's
// generated counts at the release tag (data/), with the source linked.
import { Code } from "../components/ui.tsx";
import { SansIoPipelineDiagram } from "../components/diagrams.tsx";
import { AUDIT_SCOPE, blobAt, cratesIo, docsRs, FFI, HOST, RTCI, WHATS_NEW } from "../lib/site.ts";
import { renderInline } from "../lib/markdown.ts";
import crates from "../data/crates.json" with { type: "json" };
import conformance from "../data/conformance.json" with { type: "json" };
import profiles from "../data/profiles.json" with { type: "json" };

export const metadata = {
  title: "rtci: a sans-I/O WebRTC implementation in Rust",
  description:
    "rtci is a sans-I/O WebRTC implementation in Rust: peer connections with ICE, DTLS-SRTP, SCTP data channels, RTP/RTCP and JSEP negotiation, with the I/O, threads and clock left to the application.",
};

// README.md "Event Loop Example" (a compiled doctest), the heart of the loop.
const LOOP = `loop {
    // Drain everything the connection wants to send.
    while let Some(msg) = pc.poll_write() {
        socket.send_to(&msg.message, msg.transport.peer_addr).await?;
    }

    // Drain state changes and notifications.
    while let Some(event) = pc.poll_event() { /* ... */ }

    // Drain inbound application messages.
    while let Some(TaggedRTCMessage { now, message }) = pc.poll_read() { /* ... */ }

    // Wait for whichever comes first: a packet or the next protocol deadline.
    let timeout = pc.poll_timeout().unwrap_or(Instant::now() + DEFAULT_TIMEOUT);
    // ... then pc.handle_timeout(Instant::now()) or pc.handle_read(datagram)
}`;

/** README.md "Features", one card each (the README's own wording, shortened). */
const COVERS: { title: string; body: string }[] = [
  {
    title: "ICE, STUN, TURN, mDNS",
    body:
      "NAT traversal with STUN and TURN, trickle ICE and ICE restart, ICE over TCP (active, passive, simultaneous-open) and mDNS candidates. TURN over UDP, TCP, TLS and DTLS is run by the engine; rtci-stun and rtci-turn also have sans-I/O STUN and TURN servers.",
  },
  {
    title: "DTLS, SRTP and SFrame",
    body:
      "DTLS 1.2 and 1.3 with hybrid post-quantum key exchange (X25519MLKEM768, SecP384r1MLKEM1024), FIPS 204 ML-DSA-87 authentication, CNSA 2.0 / FIPS 140-3 mode, SRTP/SRTCP with AES-GCM and Cryptex, and RFC 9605 SFrame E2EE. Cryptography goes through a pluggable provider: ring or aws-lc-rs built in, or your own.",
  },
  {
    title: "SCTP data channels",
    body:
      "SCTP (RFC 9260) under data channels, in-band (DCEP) and out-of-band, with ordered, unordered and partially reliable delivery.",
  },
  {
    title: "RTP / RTCP media transport",
    body:
      "Audio and video RTP transport, a frame-level API (encoded frames in and out), simulcast (RID-based, both ways), SVC, RTX, FlexFEC and ULPFEC, and the RTCP session. Encoding, decoding, capture and playout are the application's.",
  },
  {
    title: "JSEP, SDP and DirectApi",
    body:
      "Offer/answer negotiation with Unified Plan SDP, BUNDLE, renegotiation and rollback, plus SDP-less DirectApi for encrypted server-to-server and SFU-to-SFU links.",
  },
  {
    title: "Interceptors",
    body:
      "A composable RTP/RTCP pipeline: NACK, TWCC and RFC 8888 feedback, GCC bandwidth estimation (with OLS Trendline, LossBasedBweV2 and L4S Prague ECN-CE) with a pacer, the RTP circuit breaker and key-frame requests by default.",
  },
  {
    title: "Statistics",
    body:
      "getStats per the W3C WebRTC Statistics API, for what a transport measures; members that need an encoder, decoder or playout are left out, not reported as 0.",
  },
  {
    title: "Behaviour profiles",
    body:
      "The defaults follow the RFCs. Every place where the engine and an RFC, or the engine and libwebrtc, choose differently is a setting, and a profile (Rfc, Chrome, StrictRfc, Performance) sets them all in one call.",
  },
];

const byName = Object.fromEntries(crates.rtci.map((c) => [c.name, c]));

const COMPANION_CRATES = new Set([
  "rtci",
  "rtci-stream-driver",
  "rtci-video",
  "rtci-audio",
  "rtci-capture",
  "rtci-sfu",
  "rtci-whip",
  "rtci-simnet",
  "rtci-c",
  "rtci-turn-ebpf",
  "rtci-record",
  "rtci-ingest",
  "rtci-moq",
  "rtci-terminal",
]);

const FAMILY = [
  {
    name: "rtci",
    version: RTCI.version,
    role: "The engine",
    body: byName.rtci.description,
    extra: `and ${
      crates.rtci.filter((c) => !COMPANION_CRATES.has(c.name)).length
    } protocol crates (rtci-ice, rtci-dtls, rtci-sctp, rtci-sframe, ...), each usable alone, plus 13 companion crates (rtci-stream-driver, rtci-sfu, rtci-whip, rtci-turn-ebpf, rtci-record, rtci-ingest, rtci-moq, rtci-terminal, rtci-video, rtci-audio, rtci-capture, rtci-simnet, rtci-c) — ${crates.rtci.length} published crates on crates.io.`,
    repo: RTCI.repo,
  },
  {
    name: "rtci-host",
    version: HOST.version,
    role: "Host I/O",
    body: crates.host.description,
    extra: `Builds against rtci ${
      crates.pins["rtci-host"].rtci.version
    } with optional crypto-ring and deno-runtime features for JavaScript runtimes and browser embedders (Denext, rtci-ffi, rtci-chrome-ext, chromium-rtci).`,
    repo: HOST.repo,
  },
  {
    name: "rtci-ffi",
    version: FFI.version,
    role: "Multi-language FFI",
    body: crates.ffi.description,
    extra:
      `Prebuilt for five targets on each GitHub release with SHA-256 checksums, plus zero-Rust-toolchain bindings for Python (asyncio), Swift Package (macOS/Linux), Bun/Node.js (@rtci/native), Deno, and C99 (built against rtci-host ${
        crates.pins["rtci-ffi"]["rtci-host"]
      } and rtci ${crates.pins["rtci-ffi"].rtci.version}).`,
    repo: FFI.repo,
  },
];

const must = conformance.rfcBehaviour.rows.find((r) => r[0] === "MUST")!;
const should = conformance.rfcBehaviour.rows.find((r) => r[0] === "SHOULD")!;
const mustTotal = conformance.total.rows.find((r) => r[0] === "MUST")!;
const col = (name: string) => conformance.total.columns.indexOf(name);

export default function Landing() {
  return (
    <>
      <section class="hero">
        <span class="badge">rtci {RTCI.version} · MSRV {RTCI.rustVersion} · MIT OR Apache-2.0</span>
        <h1>
          WebRTC in Rust,<br />
          <span class="accent">without the I/O</span>.
        </h1>
        <p class="tagline">
          rtci is a Rust implementation of WebRTC with a sans-I/O architecture: the protocol logic
          is separate from all I/O, so the application controls networking, threading and the async
          runtime. There is no ambient clock either: every method that needs the time takes an{" "}
          <code>Instant</code>{" "}
          from you, which makes a whole session reproducible in a test without a socket or a sleep.
        </p>
        <div class="cta">
          <a class="btn primary" href="/docs/getting-started">Get started →</a>
          <a class="btn" href="/docs">Documentation</a>
          <a class="btn" href="/playground">Live Playground</a>
          <a class="btn" href="/turn">Drop-in coturn</a>
        </div>
        <div class="hero-proof" aria-label="Verified highlights">
          <a class="proof-pill" href="/docs/benchmarks">
            <strong>4.78 Gbps</strong>
            <span>DataChannel (#1)</span>
          </a>
          <a class="proof-pill" href="/docs/benchmarks">
            <strong>27 KiB</strong>
            <span>idle RSS / peer</span>
          </a>
          <a class="proof-pill" href="/docs/formal-verification">
            <strong>193 proofs</strong>
            <span>17/17 Lean 4 oracle</span>
          </a>
          <a class="proof-pill" href="/docs/security">
            <strong>184 fuzzers</strong>
            <span>30/30 ASan+LSan</span>
          </a>
          <a class="proof-pill" href="/docs/crates">
            <strong>{crates.rtci.length} crates</strong>
            <span>SemVer {RTCI.version}</span>
          </a>
        </div>
        <div class="hero-tabs" data-tabs>
          <div class="tab-bar" role="tablist" aria-label="Quick start commands">
            <button
              type="button"
              role="tab"
              aria-selected="true"
              class="tab-btn is-active"
            >
              Rust / Cargo
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              class="tab-btn"
            >
              CLI Doctor (10s)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected="false"
              class="tab-btn"
            >
              Drop-in TURN (Docker)
            </button>
          </div>
          <div role="tabpanel">
            <Code lang="sh">{`cargo add rtci@${RTCI.version}`}</Code>
          </div>
          <div role="tabpanel" hidden>
            <Code lang="sh">
              {`cargo install --git https://github.com/rtci-dev/rtci --tag ${RTCI.tag} --example rtci-cli && rtci-cli doctor`}
            </Code>
          </div>
          <div role="tabpanel" hidden>
            <Code lang="sh">
              {`docker run --network host ghcr.io/rtci-dev/rtci-turn:latest --realm example.com --secret "$TURN_SECRET"`}
            </Code>
          </div>
        </div>
        {WHATS_NEW && (
          <div class="callout">
            <p>
              <strong>rtci {WHATS_NEW.version}:</strong>{" "}
              <span dangerouslySetInnerHTML={{ __html: renderInline(WHATS_NEW.headline) }} />{" "}
              <a href="/docs/changelog#whats-new">What&apos;s new in {WHATS_NEW.version}</a>.
            </p>
          </div>
        )}
        <div class="callout">
          <p>
            <strong>
              Drop-in <code>coturn</code> replacement (<a href="/turn">rtci.dev/turn</a>) &amp;{" "}
              rtci Cloud (<a href="https://cloud.rtci.dev" rel="noopener">cloud.rtci.dev</a>):
            </strong>{" "}
            Self-host <code>ghcr.io/rtci-dev/rtci-turn:latest</code>{" "}
            (+37% UDP throughput, 10× less RAM, native <code>turns:5349</code>{" "}
            TLS 1.3 hot-reload, zero OpenSSL) or use managed US/EU relays ($0.05/GB with hard
            spending caps) — plus free public STUN at <code>stun:turn-us.reachmy.dev:3478</code> and
            {" "}
            <code>stun:turn-eu.reachmy.dev:3478</code>. <a href="/turn">Deploy rtci-turn →</a> ·
            {" "}
            <a href="https://cloud.rtci.dev" rel="noopener">Launch rtci Cloud →</a>
          </p>
        </div>
        <SansIoPipelineDiagram />
        <Code
          lang="rust"
          source="README.md, Event Loop Example (excerpt)"
          href={blobAt("rtci", "README.md")}
        >
          {LOOP}
        </Code>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>What it covers</h2>
          <p>
            Peer connections with ICE, DTLS-SRTP, SCTP data channels, RTP/RTCP and JSEP negotiation.
            Each claim of the README's feature list has its specification section, its code and the
            test that proves it in{" "}
            <a href={blobAt("rtci", "docs/conformance.md")} rel="noopener">docs/conformance.md</a>.
          </p>
        </div>
        <div class="features">
          {COVERS.map((f) => (
            <div key={f.title} class="feature">
              <h3>{f.title}</h3>
              <p>{f.body}</p>
            </div>
          ))}
        </div>
        <p class="pillar-link">
          <a href="/docs/crates">How the crates fit together →</a>
        </p>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>The crate family</h2>
          <p>
            The engine decides and runs every protocol and never touches a socket or a clock. A host
            layer owns the sockets and timers; an FFI library carries it to JavaScript runtimes.
          </p>
        </div>
        <div class="features family">
          {FAMILY.map((c) => (
            <div key={c.name} class="feature">
              <span class="feature-kicker">{c.role}</span>
              <h3>
                <code>{c.name}</code> {c.version}
              </h3>
              <p>{c.body}</p>
              <p class="feature-extra">{c.extra}</p>
              <p class="feature-links">
                <a href={cratesIo(c.name, c.version)} rel="noopener">crates.io</a>
                <a href={docsRs(c.name, c.version)} rel="noopener">docs.rs</a>
                <a href={c.repo} rel="noopener">GitHub</a>
              </p>
            </div>
          ))}
        </div>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>
            Production breakthroughs in <code>rtci {RTCI.version}</code>
          </h2>
          <p>
            Beyond the core RFC WebRTC engine, <code>rtci</code>{" "}
            delivers end-to-end production observability, zero-interruption operations, mobile &amp;
            enterprise NAT traversal, HDR10 broadcast/legal recording, telephony, and robotics
            telemetry — all in memory-safe sans-I/O Rust:
          </p>
        </div>
        <div class="features">
          <div class="feature">
            <h3>Flight-Recorder &amp; Deterministic Incident Replay</h3>
            <p>
              Bounded-memory <code>RTCIFLT1</code>{" "}
              ring buffer (<code>FlightRecorder</code>) with pinned signaling prefix and optional
              payload scrubbing, deterministic offline <code>FlightReplayer</code>, Chrome{" "}
              <code>webrtc-internals</code>{" "}
              JSON export, and Wireshark PCAPNG Decryption Secrets Block (DSB) +{" "}
              <code>SSLKEYLOGFILE</code>.
            </p>
            <p class="feature-link">
              <a href="/docs/observability">Observability &amp; capture →</a>
            </p>
          </div>
          <div class="feature">
            <h3>Zero-Interruption Rolling Upgrades</h3>
            <p>
              <code>rtci-turn</code> native <code>draining</code> mode with{" "}
              <code>300 ALTERNATE-SERVER</code>, dual-secret HMAC rotation, UDP/TLS DoS hardening,
              and Prometheus <code>/metrics</code> — plus <code>rtci-sfu</code>{" "}
              <code>RoomManager</code> / <code>FederationRouter</code>{" "}
              live node drain, Dynacast, Last-N video caps, and full VP9/AV1 SVC routing.
            </p>
            <p class="feature-link">
              <a href="/turn">rtci-turn ops →</a> · <a href="/docs/sfu-federation">SFU mesh →</a>
            </p>
          </div>
          <div class="feature">
            <h3>Zero-Drop Mobile &amp; Enterprise Traversal</h3>
            <p>
              Controlling-side continuous ICE renomination, RFC 8016 TURN{" "}
              <code>MOBILITY-TICKET</code> seamless Wi-Fi↔cellular handover, HTTP{" "}
              <code>CONNECT</code>, SOCKS5, and WebSocket-TURN proxies, plus a Port-443 SNI/ALPN
              multiplexer alongside IPv6 eBPF TURN offload and per-allocation <code>max_bps</code>
              {" "}
              policing.
            </p>
            <p class="feature-link">
              <a href="/docs/ice">ICE &amp; TURN traversal →</a> ·{" "}
              <a href="/playground">Test your NAT live →</a>
            </p>
          </div>
          <div class="feature">
            <h3>10-bit HDR10, Broadcast, Legal Recording, Telephony &amp; Robotics</h3>
            <p>
              True 10-bit HDR10 (<code>P010</code>) &amp; 4:4:4 (<code>I444</code>) hardware
              video/capture, Broadcast Complete LL-HLS + encrypted SRT/RTMP egress + WebVTT/CEA-608
              captions, crash-safe PCI-DSS hash-chained recording, Telephony SIP + RFC 4568
              SRTP-SDES + G.722 + N-minus-1 mixer + Voice AI adapters, and Robotics MAVLink v2 / ROS
              2 CDR telemetry + <code>no_std</code> <code>rtci-moq</code>.
            </p>
            <p class="feature-link">
              <a href="/docs/media">HDR10 &amp; media →</a> ·{" "}
              <a href="/docs/recording">Recording &amp; LL-HLS →</a> ·{" "}
              <a href="/docs/voice-ai-gateway">Telephony &amp; Voice AI →</a>
            </p>
          </div>
        </div>
        <p class="pillar-link">
          Migrating from webrtc-rs, str0m, Pion, libwebrtc, coturn, or LiveKit/mediasoup?{" "}
          <a href="/docs/migrations">Read the Competitor Migration Guides →</a>
        </p>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Status, as released</h2>
          <p>
            Stable {RTCI.version} across {crates.rtci.length}{" "}
            published crates under Semantic Versioning 2.0.0 — 9,234 tests, 184 fuzz targets across
            21 fuzz crates, 30/30 library crates under ASan+LSan, 17 Kani harnesses, and{" "}
            <strong>193 machine-checked Lean 4 theorems across 17 modules</strong>{" "}
            (all 17/17 wired into <code>rtci-oracle</code>{" "}
            with 150,000+ differential ops across 12 crates; external security audit tracked
            post-1.0). From the audit&apos;s generated counts at {RTCI.tag} (
            <a href={blobAt("rtci", "docs/conformance/audit/COUNTS.md")} rel="noopener">
              COUNTS.md
            </a>
            ), across {conformance.specFiles.length} audited specifications:
          </p>
        </div>
        <div class="features compact stats">
          <div class="feature">
            <h3>
              {must[2]} of {must[1]}
            </h3>
            <p>
              MUST rows that apply have their RFC behaviour tested ({must[3]} %); {must[4]}{" "}
              ({must[5]} %) as the default. {mustTotal[col("partial")]} partial,{" "}
              {mustTotal[col("violated")]} violated.
            </p>
          </div>
          <div class="feature">
            <h3>
              {should[2]} of {should[1]}
            </h3>
            <p>
              SHOULD rows that apply have their RFC behaviour tested ({should[3]} %); {should[4]}
              {" "}
              ({should[5]} %) as the default.
            </p>
          </div>
          <div class="feature">
            <h3>{profiles.counts.governed} governed defaults</h3>
            <p>
              Where the engine and an RFC, or the engine and Chrome, choose differently: each one a
              setting, each with its value in all four profiles.
            </p>
          </div>
          <div class="feature">
            <h3>Interop gate</h3>
            <p>
              Browser, independent-peer and external SFU cells (Chromium, Firefox, WebKit, Pion,
              str0m, aiortc, libdatachannel, GStreamer webrtcbin, native libwebrtc, mediasoup,
              Janus, LiveKit) run in the test environment; the gate fails the run unless every cell
              is a pass or a cited n/a.
            </p>
          </div>
        </div>
        {AUDIT_SCOPE && (
          <p class="pillar-note" dangerouslySetInnerHTML={{ __html: renderInline(AUDIT_SCOPE) }} />
        )}
        <p class="pillar-link">
          <a href="/docs/conformance">How the audit works, and what is open →</a>
          {" · "}
          <a href="/docs/formal-verification">
            193 Lean 4 theorems (17/17 modules in oracle) →
          </a>
          {" · "}
          <a href="/docs/benchmarks">Benchmarks &amp; Chrome 159 preview →</a>
        </p>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Built with rtci</h2>
          <p>
            Applications and browser drop-in integrations running their WebRTC calls, remote
            desktop, live streaming, and browser engine transport on <code>rtci</code>:
          </p>
        </div>
        <div class="features compact">
          <div class="feature">
            <h3>
              <a href="https://parol.social" rel="noopener">ParolNet</a>
            </h3>
            <p>
              End-to-end encrypted messaging, voice/video calls, file transfer and screen share (
              <a href="https://github.com/Brainwires/parol-social" rel="noopener">source</a>) with
              DTLS 1.3 + hybrid post-quantum <code>X25519MLKEM768</code>.
            </p>
          </div>
          <div class="feature">
            <h3>
              <a href="https://reachmy.dev" rel="noopener">ReachMyDevice / rtci-access</a>
            </h3>
            <p>
              Peer-to-peer remote desktop (
              <a href="https://github.com/rtci-dev/rtci-access" rel="noopener">
                rtci-dev/rtci-access
              </a>
              ): H.264/HEVC/AV1 video tracks, Linux Hyprland/Sway headless virtual displays, 1-click
              viewer audio toggle, and 60 Hz Web Gamepad API + DataChannel input over{" "}
              <code>rtci</code>.
            </p>
          </div>
          <div class="feature">
            <h3>
              <a href="https://github.com/rtci-dev/rtci-live" rel="noopener">rtci-live</a>
            </h3>
            <p>
              Low-latency live broadcast platform combining WHIP/WHEP, RTMP/SRT ingest (
              <code>rtci-ingest</code>), WebM/fMP4 DVR recording (<code>rtci-record</code>), and P2P
              WebRTC swarm offloading.
            </p>
          </div>
          <div class="feature">
            <h3>
              <a href="https://github.com/rtci-dev/chromium-rtci" rel="noopener">
                chromium-rtci
              </a>{" "}
              &amp;{" "}
              <a href="https://github.com/rtci-dev/rtci-chrome-ext" rel="noopener">
                rtci-chrome-ext
              </a>
            </h3>
            <p>
              Replacing Chrome&apos;s <code>libwebrtc</code> with Rust{" "}
              <code>rtci</code>: Chrome 159 drop-in preview measures{" "}
              <strong>~38× lower per-PC OS RSS growth</strong> and <strong>+21.1% faster</strong>
              {" "}
              10 MiB DataChannel bulk throughput (
              <a href="/docs/benchmarks">results</a>).
            </p>
          </div>
        </div>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>
            RTCI Cloud Suite, ReachMyDevice &amp; <code>rtci-gov</code>
          </h2>
          <p>
            <code>rtci</code>{" "}
            is open-source under MIT / Apache-2.0. Two front doors — one pure-Rust post-quantum
            engine — backed directly by{" "}
            <a href="https://brainwires.net" rel="noopener">Brainwires</a>:
          </p>
        </div>
        <div class="features compact">
          <div class="feature">
            <h3>
              <a href="https://cloud.rtci.dev" rel="noopener">RTCI Cloud (Unified Suite)</a>
            </h3>
            <p>
              One subscription ($49–$1,499/mo) bundling global STUN/TURN/TURNS, zero-access SFrame
              E2EE SFU rooms, <code>rtci-access</code> remote KVM hosts,{" "}
              <a href="https://cloud.rtci.dev/workspace" rel="noopener">
                <strong>RTCI Workspace</strong>
              </a>{" "}
              (PQ E2EE team chat + voice + 1-click KVM), and air-gapped BYOC VPC clusters.
            </p>
          </div>
          <div class="feature">
            <h3>
              <a href="https://reachmy.dev" rel="noopener">ReachMyDevice (Standalone KVM)</a>
            </h3>
            <p>
              Dead-simple standalone browser remote desktop &amp; terminal for individuals, teams,
              and MSPs ($9–$299/mo), plus white-label OEM licensing on the same pure-Rust{" "}
              <code>rtci</code> stack.
            </p>
          </div>
          <div class="feature">
            <h3>
              <a href="/docs/federal-compliance">
                <code>rtci-gov</code> Commercial Compliance Pack
              </a>
            </h3>
            <p>
              Zero-footgun pure <code>ML-KEM-1024</code>{" "}
              + fail-closed FIPS 140-3 crate with signed CycloneDX 1.6 CBOM/VEX, CISA
              Self-Attestation, and full AGPL-3.0 waiver (self-serve $10,000/yr Federal Contractor
              or $35,000/yr Defense Prime, or bundled in RTCI Cloud Gov/Enterprise).
            </p>
          </div>
        </div>
        <p class="pillar-link">
          <a href="https://cloud.rtci.dev" rel="noopener">Launch RTCI Cloud →</a> ·{" "}
          <a href="https://reachmy.dev" rel="noopener">Visit reachmy.dev →</a> ·{" "}
          <a href="/docs/federal-compliance">Federal &amp; CNSA 2.0 Docs →</a> ·{" "}
          <a href="mailto:josh@brainwires.net?subject=RTCI%20Commercial%20Licensing%20%2F%20Enterprise">
            josh@brainwires.net
          </a>
        </p>
      </section>

      <section class="closing">
        <h2>Lineage</h2>
        <p>
          rtci descends from webrtc-rs <code>rtc</code> as of upstream commit <code>0fbcaa74</code>
          {" "}
          and is developed independently; its crates were renamed from <code>rtc</code> /{" "}
          <code>rtc-*</code> to <code>rtci</code> / <code>rtci-*</code>{" "}
          at 0.1.0. Upstream&apos;s licence and copyright notices are retained.{" "}
          <a href={blobAt("rtci", "FORK.md")} rel="noopener">FORK.md</a>{" "}
          lists what it carries over upstream.
        </p>
        <a class="btn primary" href="/docs/install">Install rtci →</a>
      </section>
    </>
  );
}
