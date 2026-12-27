// Dedicated landing page for deploying rtci-turn as a drop-in coturn replacement.
import { Callout, Code } from "../../components/ui.tsx";
import { EbpfTurnDiagram } from "../../components/diagrams.tsx";
import { cratesIo, RTCI } from "../../lib/site.ts";

export const metadata = {
  title: "rtci-turn: drop-in Rust coturn replacement",
  description:
    "Deploy rtci-turn as a drop-in coturn replacement: multi-arch GHCR container, 2.5 MB static Linux tarballs, native turns:5349/443 TLS 1.3 cert hot-reload, zero-interruption draining (300 ALTERNATE-SERVER), dual-secret rotation, Prometheus /metrics, RFC 8016 MOBILITY-TICKET, Port-443 SNI/ALPN mux, +37% UDP throughput, 10x less RAM, and IPv4/IPv6 eBPF XDP/TC offload.",
};

const DOCKER_RUN = `docker run -d --name rtci-turn --restart unless-stopped --network host \\
  -v /etc/letsencrypt/live/turn.example.com:/certs:ro \\
  ghcr.io/rtci-dev/rtci-turn:latest \\
  --realm turn.example.com \\
  --use-auth-secret \\
  --static-auth-secret "\${TURN_SECRET}" \\
  --external-ip "\${PUBLIC_IP}" \\
  --listening-port 3478 \\
  --tls-listening-port 5349 \\
  --cert /certs/fullchain.pem \\
  --pkey /certs/privkey.pem \\
  --min-port 49152 --max-port 65535`;

const DOCKER_COMPOSE = `services:
  rtci-turn:
    image: ghcr.io/rtci-dev/rtci-turn:${RTCI.version}
    restart: unless-stopped
    network_mode: host
    volumes:
      - ./turnserver.conf:/etc/turnserver.conf:ro
      - /etc/letsencrypt/live/turn.example.com:/certs:ro
    command: ["-c", "/etc/turnserver.conf"]`;

const TARBALL_INSTALL = `# Linux x86_64 (also available for linux-aarch64)
curl -fsSLO https://github.com/rtci-dev/rtci/releases/download/${RTCI.tag}/rtci-turn-${RTCI.tag}-linux-x86_64.tar.gz
tar -xzf rtci-turn-${RTCI.tag}-linux-x86_64.tar.gz
./rtci-turn --help`;

const STUN_CONFIG = `const pc = new RTCPeerConnection({
  iceServers: [
    // Free public community STUN (operated by reachmy.dev on rtci-turn)
    { urls: ["stun:turn-us.reachmy.dev:3478", "stun:turn-eu.reachmy.dev:3478"] },
  ],
});`;

export default function TurnReplacementPage() {
  return (
    <>
      <section class="hero">
        <span class="badge">
          rtci-turn {RTCI.version} · MIT OR Apache-2.0 · Zero OpenSSL · amd64 &amp; arm64
        </span>
        <h1>
          Drop-in Rust replacement for <span class="accent">coturn</span>.
        </h1>
        <p class="tagline">
          <code>rtci-turn</code> implements RFC 8656 TURN, RFC 8489 STUN, and RFC 7350{" "}
          <code>turns:</code> over TLS 1.3 in memory-safe Rust (<code>#![forbid(unsafe_code)]</code>
          {" "}
          in the core crate). It accepts <code>coturn</code> flags and{" "}
          <code>-c turnserver.conf</code> directly, ships as a <code>~2.5 MB</code>{" "}
          static Linux binary or multi-arch GHCR container, and reloads TLS certificates with zero
          dropped allocations.
        </p>
        <div class="cta">
          <a
            class="btn primary"
            href={`https://github.com/rtci-dev/rtci/releases/tag/${RTCI.tag}`}
            rel="noopener"
          >
            Download {RTCI.tag} binaries
          </a>
          <a class="btn" href="/playground#turn-probe">Test TURN live in Playground</a>
          <a class="btn" href="/docs/migrations#from-coturn">Migrate from coturn</a>
          <a class="btn" href="/docs/turn-server">CLI &amp; config reference</a>
          <a class="btn" href="/docs/turn-ebpf">eBPF XDP/TC offload</a>
          <a class="btn" href="https://cloud.rtci.dev" rel="noopener">Managed rtci Cloud →</a>
        </div>
        <Code lang="sh">{DOCKER_RUN}</Code>
        <EbpfTurnDiagram />
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Measured vs coturn</h2>
          <p>
            Same-machine head-to-head measurements from{" "}
            <a href="/docs/benchmarks">Benchmarks ({RTCI.tag})</a> and{" "}
            <a href="/docs/turn-ebpf">Linux eBPF TURN offload</a>{" "}
            (100% delivery, identical RFC 8656 UDP/TLS workloads):
          </p>
        </div>
        <div class="features compact stats">
          <div class="feature">
            <h3>+37% UDP relay</h3>
            <p>
              <code>1,622 Mbit/s</code> saturated TURN-UDP throughput in pure userspace Rust vs{" "}
              <code>coturn</code> on identical hardware, plus <code>+12%</code> on TURN-over-TLS.
            </p>
          </div>
          <div class="feature">
            <h3>10.1× less RAM</h3>
            <p>
              <code>2.17 KiB / allocation</code> and <code>79.4 ms</code>{" "}
              to bring up 1,000 concurrent allocations — no OpenSSL session bloat per connection.
            </p>
          </div>
          <div class="feature">
            <h3>4.82 Gbit/s IPv4/IPv6 eBPF</h3>
            <p>
              Opt-in <code>rtci-turn-ebpf</code> offloads bidirectional IPv4 &amp; IPv6 UDP{" "}
              <code>ChannelData</code> with per-allocation <code>max_bps</code>{" "}
              policing directly in Linux XDP/TC ingress hooks with zero GPL code.
            </p>
          </div>
          <div class="feature">
            <h3>Zero-interruption ops</h3>
            <p>
              Native <code>draining</code>{" "}
              mode (<code>300 ALTERNATE-SERVER</code>), dual-secret HMAC rotation, Prometheus{" "}
              <code>/metrics</code>, wait-free <code>ArcSwap</code>{" "}
              TLS 1.3 cert hot-reload, RFC 8016 <code>MOBILITY-TICKET</code>{" "}
              handover, and Port-443 SNI/ALPN mux.
            </p>
          </div>
        </div>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Zero-interruption rolling upgrades &amp; enterprise traversal</h2>
          <p>
            Built for always-on production fleets and verified by{" "}
            <a href="/docs/formal-verification">
              <code>RtciFormal.TurnSecurity</code>
            </a>{" "}
            (13 machine-checked Lean 4 theorems covering IPv4/IPv6/NAT64/6to4 SSRF blocking, drain
            safety, and amplification bounds):
          </p>
        </div>
        <div class="features compact">
          <div class="feature">
            <h3>
              Native draining &amp; <code>300 ALTERNATE-SERVER</code>
            </h3>
            <p>
              Flip <code>set_draining(true)</code> or hit <code>POST /admin/drain</code>{" "}
              before rebooting a node: new <code>Allocate</code> requests receive RFC 8656{" "}
              <code>300 ALTERNATE-SERVER</code>{" "}
              redirects while existing calls finish cleanly with zero packet drops.
            </p>
          </div>
          <div class="feature">
            <h3>Dual-secret rotation &amp; Prometheus</h3>
            <p>
              Accept both current and previous HMAC REST secrets simultaneously during credential
              rollovers, expose <code>/metrics</code>{" "}
              in Prometheus exposition format, and enforce per-IPv4 / IPv6-<code>/64</code>{" "}
              UDP &amp; TLS DoS ceilings out of the box.
            </p>
          </div>
          <div class="feature">
            <h3>Mobile handover &amp; Port-443 mux</h3>
            <p>
              RFC 8016 TURN <code>MOBILITY-TICKET</code>{" "}
              migrates active relay allocations across Wi-Fi↔cellular IP changes without
              re-allocating, while HTTP{" "}
              <code>CONNECT</code>, SOCKS5, WebSocket-TURN, and a Port-443 SNI/ALPN multiplexer
              traverse strict corporate firewalls.
            </p>
          </div>
        </div>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Deploy in 30 seconds</h2>
          <p>
            The official container image (<code>ghcr.io/rtci-dev/rtci-turn:{RTCI.version}</code>,
            {" "}
            <code>linux/amd64</code> &amp; <code>linux/arm64</code>) runs non-root as{" "}
            <code>uid=10001</code> and reads existing <code>coturn</code>{" "}
            config files and Let&apos;s Encrypt PEM chains directly.
          </p>
        </div>
        <Code lang="yaml" source="docker-compose.yml">{DOCKER_COMPOSE}</Code>
        <Code lang="sh" source={`GitHub Release ${RTCI.tag}`}>{TARBALL_INSTALL}</Code>
        <Callout>
          <strong>Hardened by default:</strong> unlike stock <code>coturn</code>,{" "}
          <code>rtci-turn</code>{" "}
          denies RFC 1918 private networks, loopback, link-local, cloud metadata (<code>
            169.254.169.254
          </code>), and the server&apos;s own addresses out of the box, enforces per-user and total
          allocation quotas, and supports <code>--use-auth-secret</code>{" "}
          HMAC-SHA1 REST credentials with zero config changes.
        </Callout>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Free public community STUN servers</h2>
          <p>
            Need a reliable STUN server for development or peer-to-peer NAT traversal? Two public
            community STUN endpoints powered by <code>rtci-turn</code>{" "}
            are open and free to use (operated by{" "}
            <a href="https://reachmy.dev" rel="noopener">reachmy.dev</a>; TURN relaying on those
            hosts remains HMAC-authenticated):
          </p>
        </div>
        <div class="features compact">
          <div class="feature">
            <h3>US (Kansas City)</h3>
            <p>
              <code>stun:turn-us.reachmy.dev:3478</code>
            </p>
          </div>
          <div class="feature">
            <h3>EU (Helsinki)</h3>
            <p>
              <code>stun:turn-eu.reachmy.dev:3478</code>
            </p>
          </div>
        </div>
        <Code lang="js">{STUN_CONFIG}</Code>
        <p class="pillar-link">
          <a href="/docs/turn-server">Full rtci-turn CLI &amp; architecture docs →</a>
          {" · "}
          <a href={cratesIo("rtci-turn", RTCI.version)} rel="noopener">rtci-turn on crates.io →</a>
          {" · "}
          <a href="https://github.com/rtci-dev/rtci/pkgs/container/rtci-turn" rel="noopener">
            GHCR container →
          </a>
          {" · "}
          <a
            href="https://github.com/rtci-dev/rtci/blob/master/deploy/Dockerfile.turn"
            rel="noopener"
          >
            Dockerfile.turn →
          </a>
          {" · "}
          <a href="https://cloud.rtci.dev" rel="noopener">
            Need managed TURN? rtci Cloud ($0.05/GB) →
          </a>
        </p>
      </section>
    </>
  );
}
