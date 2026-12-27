// Theme-aware, zero-JS, infinite-DPI SVG architecture flowcharts for rtci.dev.
// All colors use CSS custom properties (--bg, --panel, --line, --fg, --muted, --accent, --accent2)
// so every diagram adapts seamlessly to both dark and light themes.

function DiagramFrame(
  { title, caption, children }: {
    title: string;
    caption: string;
    children: unknown;
  },
) {
  return (
    <figure class="diagram-card">
      <div class="diagram-head">{title}</div>
      <div class="diagram-svg-wrap">{children}</div>
      <figcaption class="diagram-cap">{caption}</figcaption>
    </figure>
  );
}

/** 1. Sans-I/O Protocol Loop Flowchart (Landing Page & /docs/sans-io). */
export function SansIoPipelineDiagram() {
  return (
    <DiagramFrame
      title="The Sans-I/O Protocol Loop"
      caption="rtci never opens a socket, spawns a thread, or reads a system clock — you feed datagrams and Instant timestamps in, and drain outbound packets, events, and wake deadlines out."
    >
      <svg
        viewBox="0 0 860 270"
        role="img"
        aria-label="Sans-I/O WebRTC protocol pipeline flowchart"
        class="diagram-svg"
      >
        <defs>
          <marker
            id="arr-a"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
          </marker>
          <marker
            id="arr-b"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent2)" />
          </marker>
        </defs>

        {/* Left: Application I/O & Clock */}
        <rect
          x="14"
          y="34"
          width="168"
          height="202"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.6"
        />
        <text
          x="98"
          y="60"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="11"
          font-weight="700"
        >
          YOUR RUNTIME
        </text>
        <text
          x="98"
          y="82"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="13.5"
          font-weight="700"
        >
          Sockets &amp; Clock
        </text>
        <text x="98" y="106" text-anchor="middle" fill="var(--muted)" font-size="11">
          Tokio · smol · mio
        </text>
        <text x="98" y="124" text-anchor="middle" fill="var(--muted)" font-size="11">
          Chromium Mojo IPC
        </text>
        <text x="98" y="142" text-anchor="middle" fill="var(--muted)" font-size="11">
          rtci-simnet (virtual)
        </text>
        <line x1="34" y1="164" x2="162" y2="164" stroke="var(--line)" stroke-width="1" />
        <text x="98" y="186" text-anchor="middle" fill="var(--prose)" font-size="11">
          UDP / TCP / TLS
        </text>
        <text x="98" y="204" text-anchor="middle" fill="var(--prose)" font-size="11">
          Instant::now() / sim
        </text>

        {/* Arrows In */}
        <line
          x1="182"
          y1="90"
          x2="256"
          y2="90"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#arr-a)"
        />
        <text
          x="219"
          y="80"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="10.5"
          font-weight="600"
        >
          handle_read()
        </text>
        <text x="219" y="106" text-anchor="middle" fill="var(--muted)" font-size="10">
          handle_timeout(now)
        </text>

        {/* Center: Pure Sans-I/O rtci Engine */}
        <rect
          x="260"
          y="18"
          width="340"
          height="234"
          rx="14"
          fill="var(--bg)"
          stroke="var(--accent)"
          stroke-width="1.8"
          stroke-dasharray="6 4"
        />
        <text
          x="430"
          y="42"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11.5"
          font-weight="700"
        >
          rtci ENGINE — #![forbid(unsafe_code)] · ZERO I/O
        </text>

        <rect
          x="278"
          y="58"
          width="142"
          height="58"
          rx="9"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.3"
        />
        <text
          x="349"
          y="81"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          ICE + STUN / TURN
        </text>
        <text x="349" y="100" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Trickle · Mobility · mDNS
        </text>

        <line
          x1="420"
          y1="87"
          x2="444"
          y2="87"
          stroke="var(--accent2)"
          stroke-width="1.8"
          marker-end="url(#arr-b)"
        />

        <rect
          x="448"
          y="58"
          width="134"
          height="58"
          rx="9"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.3"
        />
        <text
          x="515"
          y="81"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          DTLS 1.3 + PQ
        </text>
        <text x="515" y="100" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          ML-KEM · RFC 9266
        </text>

        <line
          x1="515"
          y1="116"
          x2="349"
          y2="148"
          stroke="var(--accent2)"
          stroke-width="1.5"
          marker-end="url(#arr-b)"
        />
        <line
          x1="515"
          y1="116"
          x2="515"
          y2="148"
          stroke="var(--accent2)"
          stroke-width="1.5"
          marker-end="url(#arr-b)"
        />

        <rect
          x="278"
          y="152"
          width="142"
          height="82"
          rx="9"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.3"
        />
        <text
          x="349"
          y="176"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          SRTP + SFrame
        </text>
        <text x="349" y="195" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          GCC · L4S ECN · FlexFEC
        </text>
        <text x="349" y="213" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          HDR10 P010 · 4:4:4 I444
        </text>

        <rect
          x="448"
          y="152"
          width="134"
          height="82"
          rx="9"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.3"
        />
        <text
          x="515"
          y="176"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          SCTP / DCEP
        </text>
        <text x="515" y="195" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Ordered / Unordered
        </text>
        <text x="515" y="213" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          4.78 Gbps · I-DATA
        </text>

        {/* Arrows Out */}
        <line
          x1="600"
          y1="90"
          x2="674"
          y2="90"
          stroke="var(--accent2)"
          stroke-width="2"
          marker-end="url(#arr-b)"
        />
        <text
          x="637"
          y="80"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="600"
        >
          poll_write()
        </text>
        <line
          x1="600"
          y1="176"
          x2="674"
          y2="176"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#arr-a)"
        />
        <text
          x="637"
          y="166"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="10.5"
          font-weight="600"
        >
          poll_read()
        </text>
        <text x="637" y="192" text-anchor="middle" fill="var(--muted)" font-size="10">
          poll_event/timeout
        </text>

        {/* Right: Application & Network Outputs */}
        <rect
          x="678"
          y="34"
          width="168"
          height="202"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.6"
        />
        <text
          x="762"
          y="60"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          OUTPUTS
        </text>
        <text x="762" y="84" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          Encrypted Packets
        </text>
        <text x="762" y="102" text-anchor="middle" fill="var(--muted)" font-size="11">
          send_to(peer_addr)
        </text>
        <line x1="698" y1="124" x2="826" y2="124" stroke="var(--line)" stroke-width="1" />
        <text
          x="762"
          y="148"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="13"
          font-weight="700"
        >
          Frames &amp; Events
        </text>
        <text x="762" y="168" text-anchor="middle" fill="var(--muted)" font-size="11">
          DataChannel msgs
        </text>
        <text x="762" y="186" text-anchor="middle" fill="var(--muted)" font-size="11">
          RTP / Audio / Video
        </text>
        <text x="762" y="204" text-anchor="middle" fill="var(--muted)" font-size="11">
          FlightRecorder logs
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** 2. 31-Crate Ecosystem Architecture Map (/docs Hub & /docs/crates). */
export function EcosystemMapDiagram() {
  return (
    <DiagramFrame
      title="rtci 4-Layer Crate Architecture (31 Workspace Crates + Siblings)"
      caption="Every protocol crate is usable standalone; higher layers compose cleanly without pulling in unwanted runtimes or codecs."
    >
      <svg
        viewBox="0 0 860 310"
        role="img"
        aria-label="Four-layer rtci crate ecosystem diagram"
        class="diagram-svg"
      >
        {/* Layer 4 */}
        <rect
          x="16"
          y="14"
          width="828"
          height="60"
          rx="10"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.5"
        />
        <text x="34" y="36" fill="var(--accent)" font-size="11" font-weight="700">
          LAYER 4 · RUNTIMES, FFI &amp; APPLICATIONS
        </text>
        <text x="34" y="57" fill="var(--fg)" font-size="12.5">
          rtci-stream-driver (Tokio/smol/mio ShardPool) · rtci-host · rtci-ffi (Python/Swift/JS/C99)
          · rtci-c · chromium-rtci · rtci-access
        </text>

        {/* Layer 3 */}
        <rect
          x="16"
          y="88"
          width="828"
          height="60"
          rx="10"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.5"
        />
        <text x="34" y="110" fill="var(--accent2)" font-size="11" font-weight="700">
          LAYER 3 · MEDIA, BROADCAST, AI &amp; AMBIENT FABRIC
        </text>
        <text x="34" y="131" fill="var(--fg)" font-size="12.5">
          rtci-video (P010 HDR10/I444/HW) · rtci-audio (Opus/AEC3/G.722/Mixer) · rtci-capture ·
          rtci-record (LL-HLS) · rtci-ingest (SRT/RTMP/RTSP) · rtci-moq · rtci-terminal
        </text>

        {/* Layer 2 */}
        <rect
          x="16"
          y="162"
          width="828"
          height="60"
          rx="10"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.5"
        />
        <text x="34" y="184" fill="var(--accent)" font-size="11" font-weight="700">
          LAYER 2 · EDGE SERVERS, SFU &amp; SIMULATION
        </text>
        <text x="34" y="205" fill="var(--fg)" font-size="12.5">
          rtci-sfu (Multi-Room · Dynacast · Last-N · SVC · Federation) · rtci-whip (RFC 9725) ·
          rtci-turn (UDP/TCP/TLS 1.3) · rtci-turn-ebpf (XDP/TC) · rtci-simnet
        </text>

        {/* Layer 1 */}
        <rect
          x="16"
          y="236"
          width="828"
          height="60"
          rx="10"
          fill="var(--bg)"
          stroke="var(--accent2)"
          stroke-width="1.8"
        />
        <text x="34" y="258" fill="var(--accent2)" font-size="11" font-weight="700">
          LAYER 1 · PURE SANS-I/O CORE ENGINE (rtci + 17 PROTOCOL CRATES)
        </text>
        <text x="34" y="279" fill="var(--fg)" font-size="12.5">
          rtci · rtci-ice · rtci-stun · rtci-mdns · rtci-dtls · rtci-srtp · rtci-sframe · rtci-sctp
          · rtci-datachannel · rtci-rtp · rtci-rtcp · rtci-sdp (SIP/SDES) · rtci-interceptor ·
          rtci-crypto
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** 3. Linux XDP/eBPF TURN Fast-Path Flowchart (/turn & /docs/turn-ebpf). */
export function EbpfTurnDiagram() {
  return (
    <DiagramFrame
      title="Native Linux XDP / eBPF TURN Fast Path (4.82 Gbps @ 0% Userspace CPU)"
      caption="Matched UDP ChannelData packets are rewritten with Lean-verified RFC 1624 IPv4/IPv6 checksums and bounced straight out the NIC via XDP_TX; STUN/Auth/TLS control traffic passes cleanly to userspace rtci-turn."
    >
      <svg
        viewBox="0 0 860 250"
        role="img"
        aria-label="Linux XDP eBPF TURN fast path flowchart"
        class="diagram-svg"
      >
        <defs>
          <marker
            id="earr-a"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
          </marker>
          <marker
            id="earr-b"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent2)" />
          </marker>
        </defs>

        <rect
          x="16"
          y="88"
          width="128"
          height="72"
          rx="10"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.5"
        />
        <text x="80" y="118" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          Linux NIC RX
        </text>
        <text x="80" y="138" text-anchor="middle" fill="var(--muted)" font-size="11">
          eth0 / ens6 (UDP)
        </text>

        <line
          x1="144"
          y1="124"
          x2="188"
          y2="124"
          stroke="var(--accent2)"
          stroke-width="2"
          marker-end="url(#earr-b)"
        />

        <rect
          x="192"
          y="72"
          width="188"
          height="104"
          rx="12"
          fill="var(--bg)"
          stroke="var(--accent)"
          stroke-width="1.8"
        />
        <text
          x="286"
          y="98"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          KERNEL XDP / TC HOOK
        </text>
        <text
          x="286"
          y="120"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="13"
          font-weight="700"
        >
          turn_offload.o
        </text>
        <text x="286" y="140" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Lookup CLIENT_TO_PEER /
        </text>
        <text x="286" y="156" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          PEER_TO_CLIENT BPF maps
        </text>

        {/* Fast path branch (top) */}
        <path
          d="M 380 100 L 444 62"
          stroke="var(--accent)"
          stroke-width="2"
          fill="none"
          marker-end="url(#earr-a)"
        />
        <text
          x="404"
          y="66"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="10.5"
          font-weight="700"
        >
          Hit
        </text>

        <rect
          x="448"
          y="18"
          width="234"
          height="92"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.8"
        />
        <text
          x="565"
          y="42"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          FAST PATH · XDP_TX (0% CPU)
        </text>
        <text
          x="565"
          y="63"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          Strip/Prepend 4B ChannelData
        </text>
        <text x="565" y="82" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          RFC 1624 IPv4/IPv6 checksum (Lean 4)
        </text>
        <text x="565" y="98" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          bpf_fib_lookup + MAC rewrite
        </text>

        <line
          x1="682"
          y1="64"
          x2="722"
          y2="64"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#earr-a)"
        />
        <rect
          x="726"
          y="30"
          width="118"
          height="68"
          rx="10"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.5"
        />
        <text
          x="785"
          y="59"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          Peer / Client
        </text>
        <text
          x="785"
          y="79"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          4.82 Gbps
        </text>

        {/* Control plane branch (bottom) */}
        <path
          d="M 380 148 L 444 186"
          stroke="var(--accent2)"
          stroke-width="2"
          fill="none"
          marker-end="url(#earr-b)"
        />
        <text
          x="400"
          y="184"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          Miss / Ctrl
        </text>

        <rect
          x="448"
          y="138"
          width="396"
          height="94"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.5"
        />
        <text
          x="646"
          y="162"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="11"
          font-weight="700"
        >
          CONTROL PLANE · XDP_PASS → USERSPACE rtci-turn
        </text>
        <text
          x="646"
          y="184"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          STUN Binding · HMAC Auth · Allocate · Refresh · turns:5349 TLS
        </text>
        <text x="646" y="204" text-anchor="middle" fill="var(--muted)" font-size="11">
          401 Anti-Amplification · 300 Try Alternate Drain · Prometheus /metrics
        </text>
        <text x="646" y="220" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Syncs verified ChannelBind / Permission rules into BPF maps
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** 4. Defense-in-Depth Verification Funnel (/docs/security & /docs/formal-verification). */
export function VerificationPipelineDiagram() {
  return (
    <DiagramFrame
      title="Five-Layer Formal Verification & Security Assurance Pipeline"
      caption="Mathematical proofs in Lean 4 are directly cross-checked against production Rust crates via rtci-oracle, then pounded by 184 libFuzzer targets, 30/30 ASan+LSan, Kani, and 6 real browsers."
    >
      <svg
        viewBox="0 0 860 185"
        role="img"
        aria-label="Five-layer security and formal verification pipeline"
        class="diagram-svg"
      >
        <defs>
          <marker
            id="varr"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="6"
            markerHeight="6"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
          </marker>
        </defs>

        <rect
          x="12"
          y="24"
          width="148"
          height="136"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.5"
        />
        <text
          x="86"
          y="50"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          1. TYPE SYSTEM
        </text>
        <text x="86" y="76" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          24/31 Crates
        </text>
        <text x="86" y="96" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          forbid(unsafe_code)
        </text>
        <text x="86" y="114" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Enum typestates
        </text>
        <text x="86" y="132" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Zero crypto leak
        </text>

        <line
          x1="160"
          y1="92"
          x2="180"
          y2="92"
          stroke="var(--accent)"
          stroke-width="1.8"
          marker-end="url(#varr)"
        />

        <rect
          x="184"
          y="24"
          width="148"
          height="136"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.6"
        />
        <text
          x="258"
          y="50"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="10.5"
          font-weight="700"
        >
          2. LEAN 4 PROOFS
        </text>
        <text x="258" y="76" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          193 Theorems
        </text>
        <text x="258" y="96" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          17/17 modules
        </text>
        <text x="258" y="114" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          0 sorry · 0 axioms
        </text>
        <text x="258" y="132" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          bv_decide exhaustive
        </text>

        <line
          x1="332"
          y1="92"
          x2="352"
          y2="92"
          stroke="var(--accent)"
          stroke-width="1.8"
          marker-end="url(#varr)"
        />

        <rect
          x="356"
          y="24"
          width="148"
          height="136"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.5"
        />
        <text
          x="430"
          y="50"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          3. RTCI-ORACLE
        </text>
        <text x="430" y="76" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          150k+ Diff Ops
        </text>
        <text x="430" y="96" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          12 Rust crates
        </text>
        <text x="430" y="114" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Live PC trace check
        </text>
        <text x="430" y="132" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          17 Kani harnesses
        </text>

        <line
          x1="504"
          y1="92"
          x2="524"
          y2="92"
          stroke="var(--accent)"
          stroke-width="1.8"
          marker-end="url(#varr)"
        />

        <rect
          x="528"
          y="24"
          width="148"
          height="136"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.6"
        />
        <text
          x="602"
          y="50"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="10.5"
          font-weight="700"
        >
          4. FUZZ + SANITIZERS
        </text>
        <text x="602" y="76" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          184 Fuzzers
        </text>
        <text x="602" y="96" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          21 fuzz crates
        </text>
        <text x="602" y="114" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          30/30 ASan+LSan
        </text>
        <text x="602" y="132" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          TSan + Miri + OSS-Fuzz
        </text>

        <line
          x1="676"
          y1="92"
          x2="696"
          y2="92"
          stroke="var(--accent)"
          stroke-width="1.8"
          marker-end="url(#varr)"
        />

        <rect
          x="700"
          y="24"
          width="148"
          height="136"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.5"
        />
        <text
          x="774"
          y="50"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          5. INTEROP GATE
        </text>
        <text x="774" y="76" text-anchor="middle" fill="var(--fg)" font-size="13" font-weight="700">
          9,166 Tests
        </text>
        <text x="774" y="96" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          6 real browsers
        </text>
        <text x="774" y="114" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          6 stacks · 3 SFUs
        </text>
        <text x="774" y="132" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Key-residue CI
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** 5. Multi-Region SFU & Broadcast Dataflow (/docs/sfu & /docs/sfu-federation). */
export function SfuTopologyDiagram() {
  return (
    <DiagramFrame
      title="Multi-Core ShardPool SFU & Loop-Free Multi-Region Cascade"
      caption="Single-port SO_REUSEPORT UfragMux shards fan out Simulcast/SVC streams locally with Dynacast & Last-N, while DirectApi cascades across regions with Lean-verified split-horizon HopPath routing."
    >
      <svg
        viewBox="0 0 860 225"
        role="img"
        aria-label="Multi-region SFU federation and broadcast pipeline diagram"
        class="diagram-svg"
      >
        <defs>
          <marker
            id="sarr-a"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
          </marker>
          <marker
            id="sarr-b"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent2)" />
          </marker>
        </defs>

        <rect
          x="16"
          y="34"
          width="144"
          height="156"
          rx="11"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.5"
        />
        <text
          x="88"
          y="60"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          PUBLISHERS
        </text>
        <text
          x="88"
          y="88"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="600"
        >
          WebRTC / WHIP
        </text>
        <text x="88" y="112" text-anchor="middle" fill="var(--muted)" font-size="11">
          SRT / RTMP / RTSP
        </text>
        <text x="88" y="136" text-anchor="middle" fill="var(--muted)" font-size="11">
          Simulcast (RID)
        </text>
        <text x="88" y="160" text-anchor="middle" fill="var(--muted)" font-size="11">
          AV1 / VP9 SVC
        </text>

        <line
          x1="160"
          y1="112"
          x2="196"
          y2="112"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#sarr-a)"
        />

        <rect
          x="200"
          y="22"
          width="234"
          height="180"
          rx="12"
          fill="var(--bg)"
          stroke="var(--accent)"
          stroke-width="1.7"
        />
        <text
          x="317"
          y="46"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          REGION A · ShardSfuHost
        </text>
        <rect
          x="218"
          y="60"
          width="198"
          height="44"
          rx="8"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.2"
        />
        <text x="317" y="80" text-anchor="middle" fill="var(--fg)" font-size="12" font-weight="700">
          ShardPool (SO_REUSEPORT)
        </text>
        <text x="317" y="96" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          UfragMux · 1 UDP port · N cores
        </text>
        <rect
          x="218"
          y="116"
          width="198"
          height="70"
          rx="8"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.2"
        />
        <text
          x="317"
          y="138"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12"
          font-weight="700"
        >
          Room + Layer Router
        </text>
        <text x="317" y="156" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Dynacast · Last-N · Active Speaker
        </text>
        <text x="317" y="173" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Zero-drop Drain + Migration
        </text>

        {/* DirectApi cascade arrow */}
        <line
          x1="434"
          y1="84"
          x2="516"
          y2="84"
          stroke="var(--accent2)"
          stroke-width="2"
          marker-end="url(#sarr-b)"
        />
        <text
          x="475"
          y="72"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          DirectApi
        </text>
        <text x="475" y="100" text-anchor="middle" fill="var(--muted)" font-size="9.5">
          HopPath (no loops)
        </text>

        <rect
          x="520"
          y="28"
          width="144"
          height="104"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.5"
        />
        <text
          x="592"
          y="54"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="700"
        >
          REGION B · EDGE
        </text>
        <text
          x="592"
          y="78"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          FederationRouter
        </text>
        <text x="592" y="98" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          EWMA Dijkstra
        </text>
        <text x="592" y="115" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          0→1 / 1→0 demand
        </text>

        {/* Bottom recording / LL-HLS branch */}
        <path
          d="M 434 156 L 516 174"
          stroke="var(--accent)"
          stroke-width="1.8"
          fill="none"
          marker-end="url(#sarr-a)"
        />
        <rect
          x="520"
          y="148"
          width="144"
          height="54"
          rx="10"
          fill="var(--panel)"
          stroke="var(--line)"
          stroke-width="1.3"
        />
        <text
          x="592"
          y="171"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12"
          font-weight="700"
        >
          Record / LL-HLS
        </text>
        <text x="592" y="189" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          WebM · fMP4 · Audit
        </text>

        <line
          x1="664"
          y1="80"
          x2="704"
          y2="80"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#sarr-a)"
        />
        <rect
          x="708"
          y="34"
          width="136"
          height="156"
          rx="11"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.5"
        />
        <text
          x="776"
          y="60"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="10.5"
          font-weight="700"
        >
          VIEWERS
        </text>
        <text
          x="776"
          y="88"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="600"
        >
          Browsers / WHEP
        </text>
        <text x="776" y="112" text-anchor="middle" fill="var(--muted)" font-size="11">
          1.16 ms p99 SFU
        </text>
        <text x="776" y="136" text-anchor="middle" fill="var(--muted)" font-size="11">
          SFrame E2EE
        </text>
        <text x="776" y="160" text-anchor="middle" fill="var(--muted)" font-size="11">
          MoQ / LL-HLS
        </text>
      </svg>
    </DiagramFrame>
  );
}

/** 6. Chromium 162 Blink Integration Seam & Seatbelt Sandbox Flowchart (/blog/swapping-libwebrtc-in-chromium-162). */
export function ChromiumSeamDiagram() {
  return (
    <DiagramFrame
      title="Chromium 162 Blink Seam & Sandboxed Mojo I/O"
      caption="Zero patches to third_party/webrtc: a 4-file Blink seam routes PeerConnectionDependencyFactory into pure-Rust rtci while keeping Seatbelt sandboxing, Mojo P2PSocketManager, and native codecs intact."
    >
      <svg
        viewBox="0 0 860 270"
        role="img"
        aria-label="Chromium 162 Blink to rtci sandboxed integration flowchart"
        class="diagram-svg"
      >
        <defs>
          <marker
            id="chr-a"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent)" />
          </marker>
          <marker
            id="chr-b"
            viewBox="0 0 10 10"
            refX="8"
            refY="5"
            markerWidth="7"
            markerHeight="7"
            orient="auto-start-reverse"
          >
            <path d="M 0 1 L 10 5 L 0 9 z" fill="var(--accent2)" />
          </marker>
        </defs>

        {/* Sandboxed Renderer Box */}
        <rect
          x="14"
          y="16"
          width="612"
          height="238"
          rx="14"
          fill="none"
          stroke="var(--line)"
          stroke-width="1.5"
          stroke-dasharray="6 4"
        />
        <text x="30" y="36" fill="var(--muted)" font-size="11" font-weight="700">
          SANDBOXED RENDERER PROCESS (MACOS SEATBELT · NO DIRECT socket(2))
        </text>

        {/* Blink Web IDL */}
        <rect
          x="30"
          y="54"
          width="160"
          height="182"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.6"
        />
        <text
          x="110"
          y="78"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="11"
          font-weight="700"
        >
          BLINK WEB IDL
        </text>
        <text
          x="110"
          y="100"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="13"
          font-weight="700"
        >
          RTCPeerConnection
        </text>
        <text x="110" y="122" text-anchor="middle" fill="var(--muted)" font-size="11">
          RTCDataChannel
        </text>
        <text x="110" y="140" text-anchor="middle" fill="var(--muted)" font-size="11">
          RTCRtpTransceiver
        </text>
        <line x1="48" y1="158" x2="172" y2="158" stroke="var(--line)" stroke-width="1" />
        <text x="110" y="178" text-anchor="middle" fill="var(--prose)" font-size="11">
          Native Blink Codecs
        </text>
        <text x="110" y="196" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Opus · VP8/VP9
        </text>
        <text x="110" y="212" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          AV1 · H.264 HW
        </text>

        {/* Arrow Blink -> Seam */}
        <line
          x1="190"
          y1="145"
          x2="226"
          y2="145"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#chr-a)"
        />

        {/* 4-File Seam + C11 Bridge */}
        <rect
          x="228"
          y="54"
          width="174"
          height="182"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="1.6"
        />
        <text
          x="315"
          y="78"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          4-FILE BLINK SEAM
        </text>
        <text
          x="315"
          y="100"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="12.5"
          font-weight="700"
        >
          USE_RTCI_WEBRTC
        </text>
        <text x="315" y="122" text-anchor="middle" fill="var(--muted)" font-size="11">
          RtciWebRtcPC (C++20)
        </text>
        <text x="315" y="140" text-anchor="middle" fill="var(--muted)" font-size="11">
          C11 ABI + catch_unwind
        </text>
        <line x1="246" y1="158" x2="384" y2="158" stroke="var(--line)" stroke-width="1" />
        <text x="315" y="178" text-anchor="middle" fill="var(--prose)" font-size="11">
          Fat-LTO + N_PEXT
        </text>
        <text x="315" y="196" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          libwebrtc dead-stripped
        </text>
        <text x="315" y="212" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          0 symbols exported
        </text>

        {/* Arrow Seam -> rtci */}
        <line
          x1="402"
          y1="145"
          x2="438"
          y2="145"
          stroke="var(--accent)"
          stroke-width="2"
          marker-end="url(#chr-a)"
        />

        {/* Pure-Rust rtci */}
        <rect
          x="440"
          y="54"
          width="170"
          height="182"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent)"
          stroke-width="2"
        />
        <text
          x="525"
          y="78"
          text-anchor="middle"
          fill="var(--accent)"
          font-size="11"
          font-weight="700"
        >
          PURE-RUST SANS-I/O
        </text>
        <text
          x="525"
          y="100"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="14"
          font-weight="700"
        >
          rtci Engine
        </text>
        <text x="525" y="124" text-anchor="middle" fill="var(--prose)" font-size="11">
          DTLS 1.3 (0xFEFC)
        </text>
        <text x="525" y="142" text-anchor="middle" fill="var(--prose)" font-size="11">
          X25519MLKEM768
        </text>
        <text x="525" y="160" text-anchor="middle" fill="var(--muted)" font-size="11">
          ICE · SRTP · SCTP
        </text>
        <text x="525" y="178" text-anchor="middle" fill="var(--muted)" font-size="11">
          GCC · TWCC · PLI/FIR
        </text>
        <text
          x="525"
          y="206"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="11"
          font-weight="600"
        >
          3.5 ms setup · 514 Mbps DC
        </text>

        {/* Mojo IPC Arrow to Network Service */}
        <line
          x1="610"
          y1="145"
          x2="664"
          y2="145"
          stroke="var(--accent2)"
          stroke-width="2"
          marker-end="url(#chr-b)"
          marker-start="url(#chr-b)"
        />
        <text
          x="637"
          y="133"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="10.5"
          font-weight="600"
        >
          Mojo
        </text>

        {/* Network Service Process */}
        <rect
          x="668"
          y="54"
          width="178"
          height="182"
          rx="12"
          fill="var(--panel)"
          stroke="var(--accent2)"
          stroke-width="1.6"
        />
        <text
          x="757"
          y="78"
          text-anchor="middle"
          fill="var(--accent2)"
          font-size="11"
          font-weight="700"
        >
          NETWORK SERVICE
        </text>
        <text
          x="757"
          y="100"
          text-anchor="middle"
          fill="var(--fg)"
          font-size="13"
          font-weight="700"
        >
          P2PSocketManager
        </text>
        <text x="757" y="124" text-anchor="middle" fill="var(--muted)" font-size="11">
          IpcPacketSocketFactory
        </text>
        <text x="757" y="142" text-anchor="middle" fill="var(--muted)" font-size="11">
          IpcNetworkManager
        </text>
        <line x1="686" y1="160" x2="828" y2="160" stroke="var(--line)" stroke-width="1" />
        <text x="757" y="180" text-anchor="middle" fill="var(--prose)" font-size="11">
          Privacy IP Policies
        </text>
        <text x="757" y="198" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          UDP / TCP / TURN
        </text>
        <text x="757" y="214" text-anchor="middle" fill="var(--muted)" font-size="10.5">
          Real OS sockets
        </text>
      </svg>
    </DiagramFrame>
  );
}
