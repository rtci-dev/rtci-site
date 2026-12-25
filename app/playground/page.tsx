// Live interactive WebRTC, NAT-type, SDP Inspector & custom TURN diagnostic playground.
import { Code } from "../../components/ui.tsx";
import { FFI, RTCI } from "../../lib/site.ts";

export const metadata = {
  title: "Live WebRTC, NAT-Type, SDP & TURN Playground",
  description:
    "Detect exact NAT mapping type (Cone vs Symmetric vs Direct) via multi-server rtci-turn US & EU STUN, test custom TURN/turns: credentials, inspect live or pasted WebRTC/SIP SDPs (codecs, DTLS, ICE, simulcast RIDs, RFC 4568 SRTP-SDES), benchmark DTLS/SCTP throughput, and copy rtci 1.4+ snippets.",
};

const PLAYGROUND_STYLE = `
.pg-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 1rem; margin: 1.25rem 0; }
.pg-card { background: var(--panel, #13161b); border: 1px solid var(--line, #232833); border-radius: 12px; padding: 1rem 1.15rem; }
.pg-card h3 { margin: 0 0 .55rem; font-size: .96rem; letter-spacing: .01em; color: var(--fg, #e8ebf1); display: flex; align-items: center; justify-content: space-between; gap: .5rem; }
.pg-kv { display: flex; justify-content: space-between; gap: .75rem; font-size: .86rem; padding: .26rem 0; border-bottom: 1px solid rgba(255,255,255,.05); }
.pg-kv:last-child { border-bottom: none; }
.pg-k { color: var(--muted, #9aa4b4); }
.pg-v { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--fg, #e8ebf1); text-align: right; word-break: break-all; }
.pg-ok { color: #3fb950 !important; }
.pg-warn { color: #f0b45b !important; }
.pg-err { color: #f85149 !important; }
.pg-info { color: var(--accent2, #6cc4d9) !important; }
.pg-controls { display: flex; flex-wrap: wrap; gap: .6rem; align-items: center; justify-content: center; margin: 1.1rem 0 .5rem; }
.pg-controls-left { display: flex; flex-wrap: wrap; gap: .55rem; align-items: center; margin: .75rem 0; }
.pg-log { background: #090c10; border: 1px solid var(--line, #232833); border-radius: 10px; padding: .85rem 1rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .8rem; line-height: 1.5; max-height: 240px; overflow: auto; color: #c9d1d9; white-space: pre-wrap; }
.pg-tabs { display: flex; flex-wrap: wrap; gap: .45rem; margin: 1rem 0 .65rem; }
.pg-tab { background: transparent; border: 1px solid var(--line, #232833); color: var(--muted, #9aa4b4); border-radius: 8px; padding: .38rem .8rem; font-size: .84rem; cursor: pointer; font-family: inherit; font-weight: 600; }
.pg-tab:hover { border-color: var(--accent, #f2a65a); color: var(--fg, #e8ebf1); }
.pg-tab.active { background: var(--accent, #f2a65a); border-color: var(--accent, #f2a65a); color: #071021; }
.pg-panel { display: none; }
.pg-panel.active { display: block; }
.pg-form-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: .75rem; margin: .75rem 0; }
.pg-field { display: flex; flex-direction: column; gap: .3rem; }
.pg-field label { font-size: .8rem; color: var(--muted, #9aa4b4); font-weight: 600; }
.pg-input, .pg-textarea { width: 100%; background: #090c10; border: 1px solid var(--line, #232833); border-radius: 8px; padding: .55rem .75rem; color: var(--fg, #e8ebf1); font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .83rem; }
.pg-input:focus, .pg-textarea:focus { outline: none; border-color: var(--accent, #f2a65a); }
.pg-textarea { min-height: 170px; resize: vertical; line-height: 1.45; }
.pg-check { display: inline-flex; align-items: center; gap: .45rem; font-size: .84rem; color: var(--muted, #9aa4b4); cursor: pointer; }
.pg-sdp-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(300px, 1fr)); gap: .9rem; margin-top: .9rem; }
.pg-chip-row { display: flex; flex-wrap: wrap; gap: .38rem; margin: .35rem 0 .45rem; }
.pg-chip { display: inline-flex; align-items: center; gap: .25rem; font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: .76rem; padding: 2px 8px; border-radius: 999px; border: 1px solid var(--line, #232833); background: #0e1119; color: var(--fg, #e8ebf1); }
.pg-chip.accent { border-color: rgba(242,166,90,.5); color: var(--accent, #f2a65a); }
.pg-chip.cyan { border-color: rgba(108,196,217,.5); color: var(--accent2, #6cc4d9); }
.pg-chip.green { border-color: rgba(63,185,80,.5); color: #3fb950; }
.pg-chip.warn { border-color: rgba(240,180,91,.5); color: #f0b45b; }
.pg-subhead { font-size: .76rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted, #9aa4b4); margin: .65rem 0 .25rem; font-weight: 700; }
.pg-note { font-size: .82rem; color: var(--muted, #9aa4b4); margin: .35rem 0 0; }
.pg-btn-sm { padding: 7px 14px; font-size: 13.5px; cursor: pointer; background: var(--panel, #13161b); font-family: inherit; }
.pg-btn-sm.primary { background: var(--accent, #f2a65a); color: #071021; }
`;

const SNIPPET_RUST = `use rtci::observability::{
    FlightRecorder, FlightRecorderConfig, FlightReplayer, webrtc_internals_json,
};
use rtci::peer_connection::{RTCPeerConnection, configuration::RTCConfiguration};

// Pure-Rust sans-I/O WebRTC with DTLS 1.3 + ML-KEM-768 post-quantum KEX
let mut pc = RTCPeerConnection::new(RTCConfiguration::default())?;
let _dc = pc.create_data_channel("telemetry", None)?;

// Bounded-memory production FlightRecorder (RTCIFLT1 + payload scrubbing)
let mut recorder = FlightRecorder::new(
    FlightRecorderConfig::default()
        .with_max_bytes(4 * 1024 * 1024)
        .with_scrub_payloads(true),
);
// Snapshot on incident -> deterministic offline replay + Chrome webrtc-internals JSON
let bytes = recorder.snapshot_bytes();
let replayer = FlightReplayer::decode(&bytes)?;
let _chrome_json = webrtc_internals_json(&replayer.summary());`;

const SNIPPET_TURN = `# Zero-interruption rtci-turn rolling upgrade + dual-secret HMAC rotation
# 1. Start rtci-turn with Prometheus /metrics & admin drain listener
rtci-turn \\
  --realm turn.example.com \\
  --use-auth-secret \\
  --static-auth-secret "\${NEW_SECRET}" \\
  --previous-auth-secret "\${OLD_SECRET}" \\
  --external-ip "\${PUBLIC_IP}" \\
  --tls-listening-port 5349 \\
  --cert /certs/fullchain.pem --pkey /certs/privkey.pem \\
  --metrics-addr 127.0.0.1:9090

# 2. Drain gracefully: new Allocate -> 300 ALTERNATE-SERVER; active calls stay live
curl -X POST http://127.0.0.1:9090/admin/drain
curl -s http://127.0.0.1:9090/metrics | grep rtci_turn_active_allocations`;

const SNIPPET_C = `#include "rtci.h"
#include <stdio.h>

// Zero-copy C11/C++17 sans-I/O WebRTC with full RTP media, channel binding & stats
RtciConfig *cfg = rtci_config_new();
rtci_config_add_ice_server(cfg, "stun:turn-us.reachmy.dev:3478", NULL, NULL);
RtciPeerConnection *pc = rtci_pc_new(cfg, 0);

uint64_t sender_id = 0;
rtci_pc_add_track(pc, RTCI_MEDIA_VIDEO, "video/H264", 90000, 0,
                  0x11223344, "cam-0", "stream-0", &sender_id);
rtci_pc_write_rtp(pc, sender_id, rtp_bytes, rtp_len);

uint8_t binding[32]; // RFC 9266 DTLS tls-exporter channel binding
if (rtci_pc_channel_binding(pc, binding) == RTCI_OK) {
    printf("DTLS channel binding ready (%u)\\n", binding[0]);
}`;

const SNIPPET_PYTHON = `import asyncio
from rtci import Engine

async def main():
    async with Engine() as engine:
        pc = engine.create_peer_connection(
            ice_servers=[
                {"urls": ["stun:turn-us.reachmy.dev:3478", "stun:turn-eu.reachmy.dev:3478"]},
            ]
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

export default function PlaygroundPage() {
  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: PLAYGROUND_STYLE }} />
      <section class="hero">
        <span class="badge">
          Live WebRTC Diagnostics · Multi-Server NAT Detection · SDP Inspector · Custom TURN Probe
        </span>
        <h1>
          Interactive <span class="accent">WebRTC</span> Playground.
        </h1>
        <p class="tagline">
          Detect your exact <strong>NAT Mapping Type</strong>{" "}
          (Cone vs Symmetric vs Direct) by probing <code>rtci-turn</code>{" "}
          in Kansas City (US) and Helsinki (EU) from a single ICE gather, inspect any live or pasted
          WebRTC / SIP SDP, test custom <code>turn:</code> / <code>turns:</code>{" "}
          credentials, and benchmark DTLS + SCTP DataChannel throughput right in this tab.
        </p>
        <div class="pg-controls">
          <button id="pg-run-all" class="btn primary" type="button">
            Run Full NAT + WebRTC Diagnostic
          </button>
          <button id="pg-run-stun" class="btn" type="button">
            Detect NAT Type (US &amp; EU STUN)
          </button>
          <button id="pg-run-dc" class="btn" type="button">
            DTLS/SCTP Loopback Benchmark
          </button>
        </div>
        <p id="pg-status" class="pg-note">
          Ready — zero data leaves your browser except standard RFC 8489 STUN / RFC 8656 TURN
          requests.
        </p>
      </section>

      <section class="pillar">
        <div class="pg-grid">
          <div class="pg-card">
            <h3>1. Multi-Server NAT &amp; STUN (US + EU)</h3>
            <div class="pg-kv">
              <span class="pg-k">NAT Mapping Type</span>
              <span id="pg-nat-type" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">US Edge (Kansas City)</span>
              <span id="pg-stun-us" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">EU Edge (Helsinki)</span>
              <span id="pg-stun-eu" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">US / EU Reflexive Map</span>
              <span id="pg-srflx" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">IP Stack (v4 / v6)</span>
              <span id="pg-ip-stack" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">mDNS .local Privacy</span>
              <span id="pg-mdns" class="pg-v">—</span>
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
              <span class="pg-k">Audio (Opus / RED / G.722)</span>
              <span id="pg-codec-audio" class="pg-v">—</span>
            </div>
          </div>
        </div>
      </section>

      <section class="pillar" id="turn-probe">
        <div class="pillar-head">
          <h2>
            Custom TURN / <code>turns:</code> Credential Probe
          </h2>
          <p>
            Verify live <code>relay</code> candidate allocation and RTT against your self-hosted
            {" "}
            <a href="/turn">
              <code>rtci-turn</code>
            </a>,{" "}
            <a href="https://cloud.rtci.dev" rel="noopener">rtci Cloud</a>, or any RFC 8656 / RFC
            7350 TURN server directly from your browser. Credentials never leave this tab.
          </p>
        </div>
        <div class="pg-card" style="margin:1rem 28px">
          <div class="pg-form-grid">
            <div class="pg-field">
              <label for="pg-turn-url">TURN / TURNS URL</label>
              <input
                id="pg-turn-url"
                class="pg-input"
                type="text"
                placeholder="turns:turn-us.reachmy.dev:5349?transport=tcp"
                autocomplete="off"
                spellcheck={false}
              />
            </div>
            <div class="pg-field">
              <label for="pg-turn-user">Username (static or HMAC timestamp:user)</label>
              <input
                id="pg-turn-user"
                class="pg-input"
                type="text"
                placeholder="1766700000:testuser"
                autocomplete="off"
                spellcheck={false}
              />
            </div>
            <div class="pg-field">
              <label for="pg-turn-cred">Credential / Password</label>
              <input
                id="pg-turn-cred"
                class="pg-input"
                type="password"
                placeholder="HMAC-SHA1 credential or static password"
                autocomplete="off"
              />
            </div>
          </div>
          <div class="pg-controls-left">
            <button id="pg-turn-run" class="btn pg-btn-sm primary" type="button">
              Probe TURN Relay Allocation
            </button>
            <button id="pg-turn-clear" class="btn pg-btn-sm" type="button">
              Clear
            </button>
            <label class="pg-check">
              <input id="pg-turn-relay-only" type="checkbox" checked />
              Force <code>iceTransportPolicy: &quot;relay&quot;</code>
            </label>
          </div>
          <div class="pg-grid" style="margin:.75rem 0 0">
            <div class="pg-kv">
              <span class="pg-k">Relay Status</span>
              <span id="pg-turn-status" class="pg-v">Idle</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Allocation RTT</span>
              <span id="pg-turn-rtt" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Allocated Relay Address</span>
              <span id="pg-turn-addr" class="pg-v">—</span>
            </div>
            <div class="pg-kv">
              <span class="pg-k">Transport / Details</span>
              <span id="pg-turn-detail" class="pg-v">—</span>
            </div>
          </div>
        </div>
      </section>

      <section class="pillar" id="sdp-inspector">
        <div class="pillar-head">
          <h2>Interactive Live SDP Inspector</h2>
          <p>
            Paste any WebRTC or SIP SDP — or click <strong>Inspect Local Offer</strong>{" "}
            to inspect your browser&apos;s live generated offer. Parses media sections, codecs (AV1,
            HEVC, H.264, VP9, Opus, G.722), ICE ufrag/candidates, DTLS fingerprints, simulcast RIDs,
            header extensions, and RFC 4568 <code>a=crypto:</code> SRTP-SDES.
          </p>
        </div>
        <div class="pg-card" style="margin:1rem 28px">
          <div class="pg-controls-left" style="margin-top:0">
            <button id="pg-sdp-local" class="btn pg-btn-sm primary" type="button">
              Inspect Local Offer
            </button>
            <button id="pg-sdp-sample" class="btn pg-btn-sm" type="button">
              Load Sample (Simulcast + SIP SDES)
            </button>
            <button id="pg-sdp-parse" class="btn pg-btn-sm" type="button">
              Parse SDP
            </button>
            <button id="pg-sdp-clear" class="btn pg-btn-sm" type="button">
              Clear
            </button>
          </div>
          <textarea
            id="pg-sdp-input"
            class="pg-textarea"
            placeholder="Paste raw WebRTC or SIP SDP here (v=0 ...), or click 'Inspect Local Offer' above."
            spellcheck={false}
          />
          <div id="pg-sdp-output" style="margin-top:.85rem">
            <p class="pg-note">
              Click <strong>Inspect Local Offer</strong> or <strong>Load Sample</strong>{" "}
              to see a visual breakdown of codecs, ICE, DTLS, simulcast RIDs, and SRTP-SDES.
            </p>
          </div>
        </div>
      </section>

      <section class="pillar">
        <div style="margin:0 28px">
          <h3 style="margin:.75rem 0 .45rem;font-size:.96rem">Live Diagnostic Trace</h3>
          <div id="pg-log" class="pg-log">
            Waiting for test run… (Uses stun:turn-us.reachmy.dev:3478 &amp;
            stun:turn-eu.reachmy.dev:3478 — zero data leaves your browser except standard RFC 8489
            STUN Binding requests.)
          </div>
        </div>
      </section>

      <section class="pillar">
        <div class="pillar-head">
          <h2>Use rtci 1.4+ from any language or edge stack</h2>
          <p>
            One pure-Rust WebRTC engine (<code>rtci {RTCI.version}</code> / <code>1.4+</code> on
            {" "}
            <code>master</code>) with bounded-memory <code>FlightRecorder</code>, zero-downtime{" "}
            <code>rtci-turn</code> draining, native <code>rtci-c</code>{" "}
            media ABI, and signed prebuilt <code>rtci-ffi {FFI.version}</code>{" "}
            bindings for Python, Swift, Bun/Node.js, and Deno:
          </p>
        </div>
        <div style="margin:0 28px">
          <div class="pg-tabs" role="tablist">
            <button class="pg-tab active" data-pg-tab="rust" type="button">
              Rust (FlightRecorder)
            </button>
            <button class="pg-tab" data-pg-tab="turn" type="button">
              rtci-turn (Zero-Downtime Drain)
            </button>
            <button class="pg-tab" data-pg-tab="c" type="button">C11 / C++17 (rtci-c Media)</button>
            <button class="pg-tab" data-pg-tab="python" type="button">Python (asyncio)</button>
            <button class="pg-tab" data-pg-tab="swift" type="button">Swift Package</button>
            <button class="pg-tab" data-pg-tab="js" type="button">Bun / Node.js</button>
          </div>
          <div class="pg-panel active" data-pg-panel="rust">
            <Code lang="rust">{SNIPPET_RUST}</Code>
          </div>
          <div class="pg-panel" data-pg-panel="turn">
            <Code lang="sh">{SNIPPET_TURN}</Code>
          </div>
          <div class="pg-panel" data-pg-panel="c">
            <Code lang="c">{SNIPPET_C}</Code>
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
        </div>
      </section>

      <script src="/playground.js" defer></script>
    </>
  );
}
