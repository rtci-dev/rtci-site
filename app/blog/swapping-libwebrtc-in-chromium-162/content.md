---
title: Swapping Out C++ libwebrtc Inside Sandboxed Chromium 162 for Pure-Rust rtci
slug: swapping-libwebrtc-in-chromium-162
---

WebRTC is one of the largest remaining C++ network attack surfaces inside Chromium. Before a single line of application JavaScript authenticates a peer, `third_party/webrtc` parses untrusted UDP and TCP datagrams across ICE, STUN, TURN, DTLS, SRTP/SRTCP, SCTP (`dcsctp`), RTCP, and SDP — directly inside a browser process.

For years, the conventional wisdom was that `libwebrtc` is too deeply welded into Blink to ever swap out without rewriting half of Chromium.

We tested that assumption by building [`chromium-rtci`](https://github.com/rtci-dev/chromium-rtci): a minimal, Brave-style patch overlay on **Chromium `162.0.8225.0`** that replaces C++ `libwebrtc`'s transport and signaling stack behind `#if BUILDFLAG(USE_RTCI_WEBRTC)` with [**`rtci`**](https://github.com/rtci-dev/rtci) — a pure-Rust, sans-I/O WebRTC engine with **DTLS 1.3 (`0xFEFC`)**, **post-quantum hybrid `X25519MLKEM768` (`4588`)**, and 193 Lean 4 theorems — while keeping Chromium's macOS Seatbelt renderer sandbox, Mojo `P2PSocketManager`, and native Opus/VP8/VP9/AV1/H.264 media pipelines completely intact.

This post covers the exact Blink integration seam, how sans-I/O Rust talks to Chromium's sandboxed Mojo sockets without breaking isolation, how we dead-stripped `libwebrtc` and hid Rust symbols with Fat-LTO + `N_PEXT`, and the real apples-to-apples numbers we measured against stock Chromium 162.

---

## 1. The Blink Seam: 4 Files (~200 Lines), Zero Patches to `third_party/webrtc`

If you fork Chromium, every touched file is a rebase tax every four weeks. The key architectural decision in `chromium-rtci` was **not** touching `third_party/webrtc/` at all.

Instead, we intercept at Blink's dependency-injection boundary in `third_party/blink/renderer/modules/peerconnection/`:

- **`third_party/blink/renderer/modules/peerconnection/BUILD.gn`**: depends on `//third_party/rtci:rtci_peer_connection`. When `use_rtci_webrtc = false`, that GN target collapses to an empty group exporting only `:rtci_buildflags` — zero compile or link overhead on stock builds.
- **`peer_connection_dependency_factory.cc`**: in `InitializeSignalingThread()`, `#if BUILDFLAG(USE_RTCI_WEBRTC)` instantiates `CreateRtciPeerConnectionFactory()` instead of `webrtc::EnableMedia()` + `webrtc::CreateModularPeerConnectionFactory()`.
- **Keeping Blink's codecs & `MediaStream` untouched**: Chromium's hardware/software `RTCVideoEncoderFactory`, `RTCVideoDecoderFactory`, and `AudioEncoderFactory` stay in place. Encoded Opus/VP8/VP9/AV1/H.264 frames enter `rtci` as RTP via `rtci_cr_pc_write_rtp()`, decrypted inbound RTP flows back via `on_rtp_packet`, and live RTCP PLI/FIR + GCC/TWCC/REMB bitrate targets drive `encoder->SetRates()` directly.

The entire Blink diff is **4 files (~200 lines)**, gated 100% behind `BUILDFLAG(USE_RTCI_WEBRTC)`.

---

## 2. Staying Inside the Renderer Sandbox via Mojo `P2PSocketManager`

A Chromium renderer process on macOS runs under Seatbelt (and seccomp-bpf / AppContainer on Linux / Windows): it **cannot** call `socket(2)` or `bind(2)` directly. Any WebRTC replacement that demands `--no-sandbox` is a toy.

This is where `rtci`'s **sans-I/O** architecture pays off immediately. Because `rtci` opens zero sockets of its own — it only consumes `(datagram, peer_addr, Instant)` and emits outbound datagrams + next timer wakeups — we didn't have to fight an embedded C++ socket loop.

Instead:

1. Blink's existing `IpcPacketSocketFactory` and `IpcNetworkManager` allocate UDP/TCP sockets through **`network::mojom::P2PSocketManager`** in the unsandboxed Network Service process over Mojo IPC (a single default-route Mojo `P2PSocket` paired with a 4 KiB double-buffered `RecvSlab`).
2. Inbound datagrams arriving over Mojo are handed across the panic-safe C11 FFI (`rtci_chromium_bridge.h`, `catch_unwind` at every entry point) directly into `rtci`'s sans-I/O engine.
3. Because interface enumeration and socket creation stay in Chromium's `P2PSocketManager` broker, **`chrome://settings/privacy` WebRTC IP handling policies** (`default_public_interface_only` stripping RFC 1918 / RFC 4193 LAN candidates, and `disable_non_proxied_udp` enforcing relay-only TURN) work natively inside the sandbox.

---

## 3. Link-Time Hygiene: Dead-Stripping `libwebrtc` + Fat-LTO & `N_PEXT`

Our early integration phases hit two real systems-engineering traps worth sharing:

1. **Bloated binary & exported Rust symbols:** Naively linking a Rust `staticlib` into `Content Shell Framework` (or `Chromium Framework`) exports thousands of internal Rust/allocator/crypto symbols into `LC_DYLD_EXPORTS_TRIE` and bloats the framework by ~18 MiB.
2. **Duplicate crypto libraries:** Pulling in `rtci`'s default `crypto-ring` alongside `aws-lc-rs` compiled two full crypto stacks into the bridge.

In Phases 4 and 5 we cleaned up both:

- Built `librtci_chromium_bridge.a` with **Fat-LTO**, `opt-level = 3`, `panic = "abort"`, single crypto backend (`aws-lc-rs`, zero duplicate `rtci-ring`), and **`N_PEXT` Mach-O symbol hiding** so only the C11 `rtci_cr_*` ABI is visible to the C++ adapter.
- Because `PeerConnectionDependencyFactory` no longer references `webrtc::EnableMedia` or `CreateModularPeerConnectionFactory`, **`ld64.lld -Wl,-dead_strip`** strips C++ `libwebrtc`'s `PeerConnectionFactory`, `DcSctpTransport`, `WebRtcVoiceEngine`, `WebRtcVideoEngine`, and `RtcEventLogFactory` to **0 symbols**.

The result: **-17.77 MiB** trimmed off the Phase 2 framework size (`306.87 MiB` vs Stock's `299.76 MiB`, +2.4%), and a smaller `LC_DYLD_EXPORTS_TRIE` (`90,752 B`) than Stock Chromium (`91,128 B`). _(Next step: wiring Chromium's already-linked BoringSSL into `rtci-crypto` to drop `aws-lc-sys` and land strictly below Stock's `299.76 MiB`.)_

---

## 4. Measured Benchmarks: Stock Chromium 162 vs `chromium-rtci 162`

Both binaries were compiled from the exact same Chromium `162.0.8225.0` source tree (`is_debug = false`, `dcheck_always_on = false`, Apple Silicon macOS `arm64`, real macOS Seatbelt sandbox enabled), differing only by `use_rtci_webrtc = false` vs `use_rtci_webrtc = true`, and driven side-by-side over Chrome DevTools Protocol by [`bench/run-bench.ts`](https://github.com/rtci-dev/chromium-rtci/blob/master/bench/run-bench.ts) ([full report](https://github.com/rtci-dev/chromium-rtci/blob/master/bench/results/native-chromium162-stock-vs-rtci.md)):

| Benchmark (`DTLS 1.3 0xFEFC` + PQ `X25519MLKEM768` `4588`, Sandboxed `P2PSocketManager`) | Stock Chromium 162 (`libwebrtc`) | **`chromium-rtci 162`** (Pure-Rust `rtci`) | Delta                                  |
| ---------------------------------------------------------------------------------------- | -------------------------------: | -----------------------------------------: | -------------------------------------- |
| **Call Setup Latency — Min / p50** (20 calls)                                            |                     7.0 / 7.9 ms |                           **3.2 / 3.5 ms** | **-55.7% (2.26× faster)**              |
| **Call Setup Latency — p95 / p99** (20 calls)                                            |                    8.5 / 11.8 ms |                           **4.8 / 5.9 ms** | **-50.0% (2.00× faster tail)**         |
| **Call Setup Latency — Mean** (20 calls)                                                 |                          8.03 ms |                                **3.79 ms** | **-52.8% (2.12× faster)**              |
| **DataChannel Bulk Throughput** (10 MiB, 16 KiB chunks)                                  |                      265.21 Mbps |                            **513.69 Mbps** | **+93.7% (1.94× faster)**              |
| **DataChannel Ping-Pong RTT** (500× 64 B, p50 / p95 / p99)                               |               0.1 / 0.2 / 0.3 ms |                     **0.1 / 0.2 / 0.3 ms** | **Sub-0.50 ms parity (0.147 ms mean)** |
| **DataChannel Ping-Pong Max RTT** (500× 64 B)                                            |                           2.1 ms |                                 **0.8 ms** | **-61.9% (2.63× tighter tail)**        |
| **Live VP8 Video — 4 streams × 4 s** (Enc / Dec / Lost)                                  |        30.5 / 30.25 fps (0 lost) |               **30.0 / 30.0 fps (0 lost)** | **Full 30 fps parity**                 |
| **Live VP8 Video — 8 streams × 4 s** (Enc / Dec / Lost)                                  |        30.25 / 30.0 fps (0 lost) |             **29.38 / 29.38 fps (0 lost)** | **Full 8-stream parity**               |
| **50-PC Creation Batch** (25 → 50 tier)                                                  |                          27.0 ms |                                 **9.9 ms** | **-63.3% (2.73× faster)**              |
| **Net OS RSS Growth (0 → 50 PCs, sandboxed Content Shell)**                              |       +3.34 MiB (`0.067 MiB/PC`) |             **+2.56 MiB (`0.051 MiB/PC`)** | **-23.4% less RAM**                    |

_(Also notable from our earlier MV3 extension preview against full Stock Google Chrome — [`bench/results/preview-chrome-vs-rtci-ext.md`](https://github.com/rtci-dev/chromium-rtci/blob/master/bench/results/preview-chrome-vs-rtci-ext.md): under full Chrome's multi-process allocation behavior, 0 → 50 concurrent `RTCPeerConnection`s grew Stock Chrome by **+272.17 MiB (`5.44 MiB/PC`)** vs **+7.12 MiB (`0.14 MiB/PC`)** combined on `rtci` — **~38× lower per-PC RSS growth**.)_

Inside the branded macOS `Chromium RTCI.app` binary (with interactive `chrome://whats-new/` loopback self-test), a fresh sandboxed DTLS 1.3 + `X25519MLKEM768` loopback session consistently clocks **sub-0.50 ms DataChannel RTT** (down to `0.1 ms` p50 / `0.3 ms` p99 in `bench/suite.html`) with zero IPC hops.

---

## 5. Try the Signed Build or Reproduce the Benchmark Yourself

### Download the Signed macOS Apple Silicon Build (`v162.0.8225.0-rtci.3`)

A Developer-ID-signed, Hardened-Runtime macOS `arm64` build (running side-by-side with Google Chrome in its own isolated `~/Library/Application Support/Chromium RTCI` profile) is available directly in GitHub Releases:

- **Release:** [`rtci-dev/chromium-rtci` — `v162.0.8225.0-rtci.3`](https://github.com/rtci-dev/chromium-rtci/releases/tag/v162.0.8225.0-rtci.3)
- **SHA-256 (`Chromium-RTCI-162.0.8225.0-macOS-arm64.dmg`):**

```text
4cffc367cefe8226021043ed2b95a4a4cac8932cad8480eb9cdd6e06423bbe7e
```

Open **`chrome://whats-new/`** after launching to run an offline live loopback verification displaying the negotiated DTLS 1.3 (`0xFEFC`) version, post-quantum `X25519MLKEM768` group, cipher suite, setup latency, and DataChannel RTT, or open **`chrome://settings/privacy`** to toggle native WebRTC IP handling policies.

### Build & Run the Apples-to-Apples Benchmark Suite Locally

```bash
git clone https://github.com/rtci-dev/chromium-rtci.git
cd chromium-rtci

# 1. Build & test the Rust staticlib + C11/C++20 bridge standalone
(cd rtci-chromium-bridge && cargo test && cargo build --release --lib)

# 2. Build Stock (out/Stock) and RTCI (out/Rtci) Chromium 162 content_shell side-by-side
./scripts/bootstrap-chromium.sh --content-shell-only --no-branding --jobs 6

# 3. Run all 5 live CDP benchmarks (setup, 0->50 PC RSS, 10 MiB DC bulk, 500x ping-pong, 1/4/8-stream VP8)
deno run --allow-all bench/run-bench.ts \
  --stock /path/to/ContentShell-Stock.app/Contents/MacOS/Content\ Shell \
  --rtci  /path/to/ContentShell-Rtci.app/Contents/MacOS/Content\ Shell
```

The integration seam map lives in [`docs/chromium-seam.md`](https://github.com/rtci-dev/chromium-rtci/blob/master/docs/chromium-seam.md), and we have also published a draft opt-in GN buildflag RFC for downstream Chromium browsers (such as `brave-core`) in [`docs/brave-rfc.md`](https://github.com/rtci-dev/chromium-rtci/blob/master/docs/brave-rfc.md).
