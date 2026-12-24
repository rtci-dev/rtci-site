// Live interactive WebRTC + rtci-turn STUN diagnostic & benchmark playground.
import { Code } from "../../components/ui.tsx";
import { FFI, RTCI } from "../../lib/site.ts";

export const metadata = {
  title: "Live WebRTC & rtci-turn STUN Playground",
  description:
    "Test your browser's WebRTC stack live against rtci-turn 1.3.0 community STUN servers (US & EU), benchmark DTLS/SCTP DataChannel RTT and throughput, inspect hardware codecs (HEVC, AV1, VP9, H.264), and grab multi-language rtci snippets.",
};

const PLAYGROUND_STYLE = `
.pg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; margin: 1.25rem 0; }
.pg-card { background: var(--surface, #12161d); border: 1px solid var(--border, #262c36); border-radius: 12px; padding: 1rem 1.15rem; }
.pg-card h3 { margin: 0 0 .45rem; font-size: .95rem; letter-spacing: .01em; color: var(--fg, #e6edf3); }
.pg-kv { display: flex; justify-content: space-between; gap: .75rem; font-size: .88rem; padding: .22rem 0; border-bottom: 1px solid rgba(255,255,255,.05); }
.pg-kv:last-child { border-bottom: none; }
.pg-k { color: var(--muted, #8b949e); }
.pg-v { font-family: var(--mono, ui-monospace, monospace); color: var(--fg, #e6edf3); text-align: right; word-break: break-all; }
.pg-ok { color: #3fb950 !important; }
.pg-warn { color: #d29922 !important; }
.pg-controls { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; margin: 1rem 0; }
.pg-log { background: #090c10; border: 1px solid var(--border, #262c36); border-radius: 10px; padding: .85rem 1rem; font-family: var(--mono, ui-monospace, monospace); font-size: .8rem; line-height: 1.5; max-height: 240px; overflow: auto; color: #c9d1d9; white-space: pre-wrap; }
.pg-tabs { display: flex; flex-wrap: wrap; gap: .4rem; margin: 1rem 0 .6rem; }
.pg-tab { background: transparent; border: 1px solid var(--border, #262c36); color: var(--muted, #8b949e); border-radius: 8px; padding: .35rem .75rem; font-size: .84rem; cursor: pointer; font-family: inherit; }
.pg-tab.active { background: var(--accent, #2f81f7); border-color: var(--accent, #2f81f7); color: #fff; }
.pg-panel { display: none; }
.pg-panel.active { display: block; }
`;

const SNIPPET_RUST =
  `use rtci::peer_connection::{RTCPeerConnection, configuration::RTCConfiguration};

// Pure-Rust sans-I/O WebRTC with DTLS 1.3 + ML-KEM-768 post-quantum KEX
let mut pc = RTCPeerConnection::new(RTCConfiguration::default())?;
let dc = pc.create_data_channel("telemetry", None)?;`;

const SNIPPET_PYTHON = `import asyncio
from rtci import Engine

async def main():
    async with Engine() as engine:
        pc = engine.create_peer_connection(
            ice_servers=[{"urls": ["stun:turn-us.reachmy.dev:3478"]}]
        )
        dc = pc.create_data_channel("chat")
        offer = await pc.create_offer()
        print(offer.sdp[:120])

asyncio.run(main())`;

const SNIPPET_SWIFT = `import RtciFFI

let engine = try RtciEngine()
let pc = try engine.createPeerConnection()
let ch = try engine.createDataChannel(pc: pc, label: "realtime")
let offer = try engine.createOffer(pc: pc)`;

const SNIPPET_JS = `import { RtciNativeEngine } from "@rtci/native";

const engine = await RtciNativeEngine.create();
const pc = engine.createPeerConnection();
const { channel } = engine.createDataChannel(pc, { label: "stream" });
console.log(engine.buildId(), engine.createOffer(pc).slice(0, 80));`;

const SNIPPET_C = `#include "rtci_ffi.h"

// Zero-copy C99 ABI over prebuilt librtci_ffi.{so,dylib,dll}
uint8_t id[64];
int32_t n = __dodo_rtci_ffi_build_id(id, sizeof(id));`;

export default function PlaygroundPage() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PLAYGROUND_STYLE }} />
      <section class="hero">
        <span class="badge">
          Live Diagnostic · rtci-turn {RTCI.version} US &amp; EU STUN · Browser WebRTC Stats
        </span>
        <h1>
          Interactive <span class="accent">WebRTC</span> Playground.
        </h1>
        <p class="tagline">
          Probe our live <code>rtci-turn {RTCI.version}</code>{" "}
          edge servers in Kansas City (US) and Helsinki (EU), run a real DTLS + SCTP DataChannel RTT
          &amp; throughput test right in this tab, and inspect your browser&apos;s hardware video
          codec capabilities.
        </p>
        <div class="pg-controls">
          <button id="pg-run-all" class="btn primary" type="button">
            Run Live STUN + WebRTC Diagnostic
          </button>
          <button id="pg-run-stun" class="btn" type="button">
            Probe US &amp; EU STUN Only
          </button>
          <button id="pg-run-dc" class="btn" type="button">
            Run DTLS/SCTP Loopback Benchmark
          </button>
          <span id="pg-status" class="pg-k" style="margin-left:.35rem">
            Ready — click a button to run live tests.
          </span>
        </div>
      </section>

      <section class="pillar">
        <div class="pg-grid">
          <div class="pg-card">
            <h3>1. Live rtci-turn STUN (US &amp; EU)</h3>
            <div class="pg-kv">
              <span class="pg-k">US Edge (Kansas City)</span>
              <span id="pg-stun-us" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">EU Edge (Helsinki)</span>
              <span id="pg-stun-eu" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Reflexive IP (srflx)</span>
              <span id="pg-srflx" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Candidate Types</span>
              <span id="pg-cand-types" class="pg-v">—</span>
            </div>
          </div>

          <div class="pg-card">
            <h3>2. DTLS / SCTP Loopback</h3>
            <div class="pg-kv">
              <span class="pg-k">Handshake Time</span>
              <span id="pg-handshake" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">DataChannel RTT (p50 / p99)</span>
              <span id="pg-rtt" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Burst Throughput (8 MiB)</span>
              <span id="pg-tput" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">DTLS Cipher / Transport</span>
              <span id="pg-dtls" class="pg-v">—</span>
            </div>
          </div>

          <div class="pg-card">
            <h3>3. Browser Codec Capabilities</h3>
            <div class="pg-kv">
              <span class="pg-k">H.265 / HEVC</span>
              <span id="pg-codec-hevc" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">AV1</span>
              <span id="pg-codec-av1" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">H.264 / VP9 / VP8</span>
              <span id="pg-codec-legacy" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Audio (Opus / RED)</span>
              <span id="pg-codec-audio" class="pg-v">—</span>
            </div>
          </div>
        </div>

        <h3 style="margin:.75rem 0 .4rem;font-size:.95rem">Live Diagnostic Trace</h3>
        <div id="pg-log" class="pg-log">
          Waiting for test run… (Uses stun:turn-us.reachmy.dev:3478 &amp;
          stun:turn-eu.reachmy.dev:3478 — zero data leaves your browser except standard RFC 8489
          STUN Binding requests.)
        </div>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Use rtci from any language</h2>
          <p>
            One pure-Rust WebRTC engine (<code>rtci {RTCI.version}</code>) exposed natively in Rust
            or through signed prebuilt <code>rtci-ffi {FFI.version}</code>{" "}
            bindings for Python, Swift, Bun/Node.js, Deno, and C99:
          </p>
        </div>
        <div class="pg-tabs" role="tablist">
          <button class="pg-tab active" data-pg-tab="rust" type="button">Rust</button>
          <button class="pg-tab" data-pg-tab="python" type="button">Python (asyncio)</button>
          <button class="pg-tab" data-pg-tab="swift" type="button">Swift Package</button>
          <button class="pg-tab" data-pg-tab="js" type="button">Bun / Node.js</button>
          <button class="pg-tab" data-pg-tab="c" type="button">C99 / C++</button>
        </div>
        <div class="pg-panel active" data-pg-panel="rust">
          <Code lang="rust">{SNIPPET_RUST}</Code>
        </div>
        <div class="pg-panel" data-pg-panel="python">
          <Code lang="python">{SNIPPET_PYTHON}</Code>
        </div>
        <div class="pg-panel" data-pg-panel="swift">
          <Code lang="swift">{SNIPPET_SWIFT}</Code>
        </div>
        <div class="pg-panel" data-pg-panel="js">
          <Code lang="js">{SNIPPET_JS}</Code>
        </div>
        <div class="pg-panel" data-pg-panel="c">
          <Code lang="c">{SNIPPET_C}</Code>
        </div>
      </section>

      <script src="/playground.js" defer></script>
    </>
  );
}
