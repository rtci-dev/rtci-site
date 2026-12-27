// The crate family. Names, versions and descriptions are the manifests' at the release tags
// (data/crates.json); the prose restates rtci's README ("Crates", "Driving the Engine") and the
// rtci-host / rtci-ffi READMEs.
import { Callout, DocsShell } from "../../../components/ui.tsx";
import { EcosystemMapDiagram } from "../../../components/diagrams.tsx";
import { blobAt, cratesIo, docsRs, FFI, HOST, RTCI } from "../../../lib/site.ts";
import crates from "../../../data/crates.json" with { type: "json" };

export const metadata = {
  title: "The crate family",
  description:
    "How rtci, its protocol crates, the reference driver, rtci-host and rtci-ffi fit together.",
};

const LAYERS =
  `  your application (signalling, the loop)        a JavaScript runtime (Deno.dlopen)   C / C++
                 |                                              |                        |
                 |                                         rtci-ffi ${FFI.version}          rtci-c ${RTCI.version}
                 |                                              |                        |
                 |                     rtci-host ${HOST.version}  (sockets, timers, STUN/TURN    |
                 |                         |        clients, ICE-TCP, mDNS, media, events)|
                 v                         v                                             v
  rtci ${RTCI.version}  the engine: JSEP, DirectApi, ICE, DTLS, SCTP, data channels, SRTP, RTP/RTCP
                 |      (never opens a socket, arms a timer or reads the clock)
                 +-- rtci-ice  rtci-stun  rtci-turn  rtci-mdns  rtci-dtls  rtci-srtp
                 +-- rtci-sctp  rtci-datachannel  rtci-rtp  rtci-rtcp  rtci-sdp
                 +-- rtci-interceptor (+ -derive)  rtci-media  rtci-sframe
                 +-- rtci-shared  rtci-crypto (ring | aws-lc-rs | aws-lc-fips | custom)

  Companion crates (${RTCI.version}):
    rtci-stream-driver   tokio / smol / mio ShardPool / custom-runtime socket driver
    rtci-sfu  rtci-whip  sans-I/O multi-room SFU (federation) & RFC 9725 WHIP/WHEP
    rtci-turn-ebpf       Linux eBPF XDP/TC kernel fast-path offload for rtci-turn
    rtci-record          pure-Rust WebM/Matroska & CMAF fMP4 synchronized A/V recorder
    rtci-ingest          pure-Rust sans-I/O RTSP, RTMP & SRT/MPEG-TS WebRTC ingest
    rtci-video  rtci-audio  rtci-capture   video/audio pipelines (NetEQ, AI gateway, capture)
    rtci-simnet          deterministic virtual-time network simulator`;

function CrateRow({ c }: { c: { name: string; version: string; description: string } }) {
  return (
    <tr>
      <td>
        <a href={`/docs/api/${c.name}`}>
          <code>{c.name}</code>
        </a>
      </td>
      <td>{c.description}</td>
      <td class="nowrap">
        <a href={cratesIo(c.name, c.version)} rel="noopener">crates.io</a>
        {" · "}
        <a href={docsRs(c.name, c.version)} rel="noopener">docs.rs</a>
      </td>
    </tr>
  );
}

export default function Crates() {
  const engine = crates.rtci.filter((c) => c.name !== "rtci-stream-driver");
  const driver = crates.rtci.find((c) => c.name === "rtci-stream-driver")!;
  return (
    <DocsShell
      active="crates"
      title="The crate family"
      lead={`${crates.rtci.length} crates published from the rtci workspace at ${RTCI.version}, plus rtci-host ${HOST.version} and rtci-ffi ${FFI.version}, each in a repository of its own.`}
    >
      <EcosystemMapDiagram />
      <details class="perfile">
        <summary>Text dependency diagram (ASCII)</summary>
        <pre class="code diagram no-copy" aria-label="How the crates depend on each other">
          <code>{LAYERS}</code>
        </pre>
      </details>

      <h2>Engine and driver</h2>
      <p>
        The engine (<code>rtci</code>) decides and runs every protocol: which TCP candidates exist,
        which connections to open and when to close them, RFC 4571 and TURN framing, TLS and DTLS to
        TURN servers, the TURN client, STUN Binding requests, the Happy Eyeballs race, NAPTR / SRV
        resolution order, ICE, DTLS, SCTP and SRTP. It names listeners and connections by id and
        never touches a socket or a clock. A driver owns the sockets and nothing else: it binds,
        connects, accepts, reads, writes, closes and resolves names when the engine says so, and
        reports what happened. The application owns its UDP sockets, signalling and the loop (
        <a href={blobAt("rtci", "README.md")} rel="noopener">README, "Driving the Engine"</a>).
      </p>

      <h2>The rtci workspace</h2>
      <p>
        The engine is the root crate,{" "}
        <code>rtci</code>; each Tier-1 protocol is a crate of its own, usable alone and re-exported
        by <code>rtci</code> (<code>rtci::ice</code>,{" "}
        <code>rtci::dtls</code>, ...). Companion Tier-2 crates build on or alongside{" "}
        <code>rtci</code> and are not re-exported: <code>rtci-video</code>, <code>rtci-audio</code>
        {" "}
        (<a href="/docs/voice-ai-gateway">AI gateway</a>), <code>rtci-capture</code>,{" "}
        <code>rtci-sfu</code> (<a href="/docs/sfu-federation">federation</a>),{" "}
        <code>rtci-whip</code>, <code>rtci-turn-ebpf</code> (
        <a href="/docs/turn-ebpf">eBPF offload</a>), <code>rtci-record</code> (
        <a href="/docs/recording">A/V recording</a>), <code>rtci-ingest</code> (
        <a href="/docs/ingest">RTSP/RTMP/SRT ingest</a>), <code>rtci-simnet</code>,{" "}
        <code>rtci-c</code>, the reference driver <code>rtci-stream-driver</code>, and (on{" "}
        <code>master</code>, 30 workspace crates total) <code>rtci-moq</code>{" "}
        for sans-I/O IETF MoQ Transport (see{" "}
        <a href="/docs/stability">Stability &amp; path to 1.0</a>{" "}
        for crate tiers). Each crate&apos;s README lists the specifications it implements; its API
        page here renders that README.
      </p>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Crate</th>
              <th>What it is (its manifest)</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {engine.map((c) => <CrateRow key={c.name} c={c} />)}
          </tbody>
        </table>
      </div>

      <h2>The reference driver</h2>
      <div class="table-wrap">
        <table>
          <tbody>
            <CrateRow c={driver} />
          </tbody>
        </table>
      </div>
      <p>
        Unlike the other crates of the workspace this one does I/O, through the async runtime it is
        given (<code>runtime::Runtime</code>; tokio, smol and a virtual-time mock are built in
        behind features). It carries out the engine&apos;s stream commands (listen, connect, close,
        reset, resolve), and with the default feature <code>peer</code>,{" "}
        <code>peer::PeerDriver</code>{" "}
        drives a whole peer connection over sockets it owns, its UDP host sockets included. It also
        has what a server decides and the engine does not: port ranges, which local addresses get
        candidates, one UDP port and one passive ICE-TCP port shared by many peer connections.
      </p>

      <h2>rtci-host</h2>
      <div class="table-wrap">
        <table>
          <tbody>
            <CrateRow c={crates.host} />
          </tbody>
        </table>
      </div>
      <p>
        rtci-host gives each <code>Peer</code> (one{" "}
        <code>RTCPeerConnection</code>) its UDP sockets, timers and driver task, STUN/TURN clients
        over UDP, TCP and TLS, ICE-TCP in both roles and mDNS, media (transceivers, packetizing,
        frame assembly, encoded frames, DTMF, stats and fake capture devices for tests) and a queue
        of W3C events for the front end. Two traits stand between the engine and the network:{" "}
        <code>NetGate</code>, the permission gate (there is no allowing default), and{" "}
        <code>NetIo</code>, the socket factory. Extracted from the Denext-Deno fork&apos;s{" "}
        <code>ext/webrtc</code>, version {HOST.version} makes both <code>crypto-aws-lc-rs</code> /
        {" "}
        <code>crypto-ring</code> and <code>deno-runtime</code>{" "}
        feature-gated so pure-Rust browser embedders (such as Ladybird, Servo,{" "}
        <a href="https://github.com/Brainwires/rtci-chrome-ext" rel="noopener">rtci-chrome-ext</a>,
        and{" "}
        <a href="https://github.com/Brainwires/chromium-rtci" rel="noopener">chromium-rtci</a>) can
        embed it alongside Denext and <code>rtci-ffi</code>. Source:{" "}
        <a href={HOST.repo} rel="noopener">Brainwires/rtci-host</a>. See{" "}
        <a href="/docs/rtci-host">Using rtci-host</a>.
      </p>

      <h2>rtci-ffi</h2>
      <div class="table-wrap">
        <table>
          <tbody>
            <CrateRow c={crates.ffi} />
          </tbody>
        </table>
      </div>
      <p>
        The native half of WebRTC for runtimes that load it through plain FFI (
        <code>Deno.dlopen</code>), built with dodo-bindgen 2.0: one class, <code>Engine</code>, and
        {" "}
        <code>buildId</code>. Every value crosses in caller-provided buffers, so a host needs only
        {" "}
        <code>Deno.dlopen</code> and symbol calls. The JavaScript half, the shim that installs{" "}
        <code>RTCPeerConnection</code>{" "}
        and the rest of the W3C API over it, lives with the runtime that uses it. Source:{" "}
        <a href={FFI.repo} rel="noopener">Brainwires/rtci-ffi</a>. See{" "}
        <a href="/docs/rtci-ffi">rtci-ffi from JavaScript</a> and the{" "}
        <a href="/docs/install#rtci-ffi-prebuilt-libraries">prebuilt libraries</a>.
      </p>

      <h2>Not published</h2>
      <p>
        {crates.rtciUnpublished.map((n, i) => (
          <span key={n}>
            {i > 0 && ", "}
            <code>{n}</code>
          </span>
        ))}
        . These are example and interop crates (such as <code>rtci-sfu-example</code> from{" "}
        <a href="/docs/sfu">Building an SFU</a>, the examples&apos; signalling helper, the fuzz
        crates and the benchmarks).
      </p>
      <Callout>
        Versions move together inside the rtci workspace (every published crate is{" "}
        {RTCI.version}). rtci-host {HOST.version} is currently built against rtci{" "}
        {crates.pins["rtci-host"].rtci.version}, and rtci-ffi {FFI.version} against rtci-host{" "}
        {crates.pins["rtci-ffi"]["rtci-host"]} and rtci {crates.pins["rtci-ffi"].rtci.version}{" "}
        (their manifests and crates.io).
      </Callout>
    </DocsShell>
  );
}
