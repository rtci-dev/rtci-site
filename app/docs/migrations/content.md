---
title: Migrating to rtci
slug: migrations
lead: Side-by-side migration guides for teams moving to rtci from webrtc-rs, str0m, Go Pion, C++ libwebrtc, coturn, and LiveKit / mediasoup.
---

Teams move to `rtci` for deterministic sans-I/O testing, `#![forbid(unsafe_code)]` protocol safety, DTLS 1.3 + hybrid post-quantum key exchange (`X25519MLKEM768` / `SecP384r1MLKEM1024`), CNSA 2.0 / FIPS 140-3 support, **193 machine-checked Lean 4 theorems across 17/17 oracle-wired modules**, **184 fuzz targets & 30/30 ASan+LSan coverage**, and #1 benchmarked performance across loopback, WAN, TURN, and SFU workloads ([Benchmarks](/docs/benchmarks)).

## Quick decision matrix

| Current stack               | Target `rtci` crate(s)                          | Primary migration wins                                                                                                                                                                    |
| --------------------------- | ----------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Rust `webrtc-rs`**        | `rtci` + `rtci-stream-driver` (`PeerDriver`)    | Deterministic sans-I/O testing, 10× lower idle memory (`27.1 KiB/peer`), DTLS 1.3 + PQ ML-KEM-768, GCC + L4S, single concrete `RTCPeerConnection`                                         |
| **Rust `str0m`**            | `rtci` (+ `rtci-sfu`, `rtci-turn`, `rtci-moq`)  | DTLS 1.3 + PQ hybrid KEX, SCTP I-DATA (RFC 8260), L4S Prague ECN-CE, FlexFEC/ULPFEC, built-in SFU/TURN/MoQ, W3C JSEP + SDP-less `DirectApi`                                               |
| **Go `Pion WebRTC`**        | `rtci` (Rust) or `rtci-c` (C11 ABI via cgo)     | Zero GC pauses, `#![forbid(unsafe_code)]` core, `4.78 Gbit/s` DC throughput, DTLS 1.3 + PQ ML-KEM-768, `rtci-c` drop-in C11/cgo FFI with full RTP + `getStats()`                          |
| **C++ `libwebrtc`**         | `rtci-c` + `rtci-video` + `rtci-audio`          | Eliminates 12+ MiB C++ monolith & GN/`depot_tools` build, memory-safe Rust core, C11/C++17 CMake & `pkg-config` ABI, PQ DTLS 1.3, RFC 9266 channel binding                                |
| **`coturn`**                | `rtci-turn` (+ `rtci-turn-ebpf`)                | Drop-in `turnserver.conf` & `use-auth-secret`, +37% UDP relay (`1,622 Mbit/s`) or `4.82 Gbit/s` IPv4/IPv6 eBPF offload, zero-downtime `SIGHUP` TLS reload, `/admin/drain`, `/metrics`     |
| **`LiveKit` / `mediasoup`** | `rtci-sfu` + `rtci-whip` + `rtci-stream-driver` | Single-binary pure-Rust SFU (`1.16 ms` p99 / `33.5 MiB` RSS), multi-core `ShardPool` (`UfragMux`), Dynacast, Last-N, Simulcast + VP9/AV1 SVC, `DirectApi` federation, graceful node drain |

---

## From `webrtc-rs`

`rtci` descends from `webrtc-rs`'s sans-I/O `rtc` crate and retains familiar W3C JSEP naming while delivering major memory, throughput, and cryptographic upgrades.

### Key differences

- **Sans-I/O by default (or use `PeerDriver`)**: Instead of spawning dozens of hidden `tokio` tasks per peer connection, `rtci::RTCPeerConnection` is a single synchronous state machine driven by `poll_write` / `poll_read` / `poll_event` / `poll_timeout`. If you want async socket ownership out of the box, wrap it with [`rtci-stream-driver`](/docs/api/rtci-stream-driver)'s `PeerDriver`.
- **Single concrete `RTCPeerConnection` & typed errors**: No generic interceptor explosion on the public type; every crate returns a focused `#[non_exhaustive]` `Error` enum with zero `Error::Other*` catch-alls.
- **Browser compatibility in one call**: Select `BehaviourProfile::Chrome` via `SettingEngine::builder().with_profile(BehaviourProfile::Chrome)` whenever talking to browsers ([Behaviour profiles](/docs/profiles)).

### Concept mapping

| `webrtc-rs`                                        | `rtci`                                                                                    |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------- |
| `APIBuilder::new().with_media_engine(...).build()` | `RTCPeerConnectionBuilder::new().with_media_engine(...).with_setting_engine(...).build()` |
| `pc.on_data_channel(Box::new(\|_dc\| ...))`        | `while let Some(RTCPeerConnectionEvent::OnDataChannel(ev)) = pc.poll_event()`             |
| `pc.on_track(Box::new(\|_track, _rx, _tx\| ...))`  | `while let Some(RTCPeerConnectionEvent::OnTrack(ev)) = pc.poll_event()`                   |
| `TrackLocalStaticRTP::write_rtp(&pkt).await`       | `pc.rtp_sender(id)?.write_rtp(now, pkt)` or [`FrameSender`](/docs/frame-api)              |
| Hidden `tokio::spawn` tasks per peer               | Explicit `poll_timeout()` + `handle_timeout(now)` or `PeerDriver`                         |

---

## From `str0m`

Both `str0m` and `rtci` embrace the sans-I/O model with caller-supplied `Instant` timestamps, making the core event-loop migration straightforward.

### Why teams switch

- **Complete WebRTC + infrastructure ecosystem**: Built-in `rtci-sfu` (multi-room simulcast/SVC + multi-region federation), `rtci-turn` (userspace + Linux eBPF XDP/TC offload), `rtci-record` (WebM/fMP4/LL-HLS + PCI-DSS audit), `rtci-ingest` (RTSP/RTMP/SRT), `rtci-moq` (with `no_std` support), `rtci-video` (10-bit HDR10 hardware codecs), and `rtci-audio` (NetEQ + AEC3 + Voice AI).
- **Post-quantum DTLS 1.3 & L4S**: Hybrid `X25519MLKEM768` / `SecP384r1MLKEM1024`, CNSA 2.0 / FIPS 140-3, RFC 9605 SFrame, L4S Prague ECN-CE, FlexFEC/ULPFEC, and SCTP I-DATA (RFC 8260).
- **Both W3C JSEP and SDP-less `DirectApi`**: Keep full browser W3C offer/answer semantics while using `RTCPeerConnection::direct_api()` for zero-SDP SFU-to-SFU cascades.

### Loop mapping

| `str0m`                                      | `rtci`                                       |
| -------------------------------------------- | -------------------------------------------- |
| `rtc.poll_output()` → `Output::Transmit`     | `pc.poll_write()`                            |
| `rtc.poll_output()` → `Output::Timeout`      | `pc.poll_timeout()`                          |
| `rtc.poll_output()` → `Output::Event`        | `pc.poll_event()` & `pc.poll_read()`         |
| `rtc.handle_input(Input::Receive(now, ...))` | `pc.handle_read(TaggedBytesMut { now, .. })` |
| `rtc.handle_input(Input::Timeout(now))`      | `pc.handle_timeout(now)`                     |
| `rtc.direct_api()`                           | `pc.direct_api()`                            |

---

## From Go `Pion WebRTC`

Move latency-sensitive media relays, SFUs, or high-density telemetry servers off Go's garbage collector—either by rewriting in pure Rust (`rtci`) or embedding `rtci-c` directly from Go via `cgo`.

### Migration paths

1. **Pure Rust (`rtci` + `rtci-stream-driver`)**: Zero GC stop-the-world jitter spikes, `~27.1 KiB/peer` idle RSS at 5,000 concurrent pairs, and up to `4.78 Gbit/s` single-stream DataChannel throughput.
2. **Incremental Go via `rtci-c` (`cgo`)**: Keep your existing Go signaling/control plane while linking `librtci_c` (`rtci.h`) for zero-GC DTLS 1.3 + PQ SRTP/SCTP transport, `rtci_pc_add_track` / `rtci_pc_write_rtp`, `rtci_pc_channel_binding` (RFC 9266), and live `rtci_pc_get_stats_json`.

### Concept mapping

| Pion (`pion/webrtc/v4`)           | `rtci` (Rust) / `rtci-c` (C11)                                            |
| --------------------------------- | ------------------------------------------------------------------------- |
| `webrtc.NewPeerConnection(cfg)`   | `RTCPeerConnection::new(cfg)` / `rtci_pc_new(cfg, now_us)`                |
| `pc.AddTrack(track)`              | `pc.add_track(track)` / `rtci_pc_add_track(...)`                          |
| `track.WriteRTP(&pkt)`            | `pc.rtp_sender(id)?.write_rtp(now, pkt)` / `rtci_pc_write_rtp(...)`       |
| `pc.CreateDataChannel("dc", nil)` | `pc.create_data_channel("dc", None)` / `rtci_pc_create_data_channel(...)` |
| `pc.GetStats()`                   | `pc.get_stats(now)` / `rtci_pc_get_stats_json(...)`                       |

---

## From C++ `libwebrtc`

Replacing Google's `libwebrtc` removes multi-gigabyte `depot_tools` / GN / Ninja checkouts and ~12+ MiB C++ binary overhead while keeping a clean C11/C++17 ABI (`rtci-c`).

### What changes

- **Simple CMake / `pkg-config` integration**: Link `librtci_c` against `rtci.h` (`RTCI_ABI_VERSION`, panic-safe `RTCI_ERR_PANIC` boundary, forward-compatible `RtciEvent::struct_size`).
- **Bring your own event loop & media codecs (or use `rtci-video` / `rtci-audio`)**: `rtci-c` is strictly sans-I/O—feed UDP packets from `epoll` / `kqueue` / `IOCP` / ASIO and drive timers from your own scheduler. For native hardware video (VideoToolbox, NVENC/NVDEC, VA-API, MediaFoundation including 10-bit HDR10 `P010` and 4:4:4 `I444`) and NetEQ/AEC3 audio, pair with [`rtci-video`](/docs/api/rtci-video) and [`rtci-audio`](/docs/api/rtci-audio).
- **Browser drop-in parity**: The [Chrome 159 Browser Drop-In Preview](/docs/benchmarks) measured **~38× lower per-PC OS RSS growth** and **+21.1% faster** 10 MiB DataChannel throughput when replacing `libwebrtc` with `rtci`.

---

## From `coturn`

`rtci-turn` is a drop-in, memory-safe Rust replacement for `coturn` with zero OpenSSL dependency. See the dedicated [Drop-in coturn replacement](/turn) page and [TURN server docs](/docs/turn-server).

### Step-by-step swap

1. **Keep your existing `turnserver.conf` and HMAC REST secret**: `rtci-turn` accepts `coturn`'s flags (`--realm`, `--use-auth-secret`, `--static-auth-secret`, `--external-ip`, `--listening-port`, `--tls-listening-port`, `--cert`, `--pkey`, `--min-port`, `--max-port`, `-c /etc/turnserver.conf`).
2. **Enable zero-interruption operations**:
   - **TLS cert hot-reload**: Automatic PEM mtime watch + `SIGHUP` reload via wait-free `ArcSwap` (zero dropped calls on `certbot renew`).
   - **Dual-secret rotation**: Pass `--previous-auth-secret` alongside `--static-auth-secret` during credential rollovers.
   - **Graceful node drain**: Trigger `POST /admin/drain` (or `set_draining(true)`) so new `Allocate` requests receive RFC 8656 `300 ALTERNATE-SERVER` redirects while active allocations complete uninterrupted.
   - **Built-in Prometheus `/metrics`**: Scrape active allocations, relayed bytes/packets, permission drops, and drain state directly.
3. **Optional 4.82 Gbit/s Linux eBPF offload**: Enable [`rtci-turn-ebpf`](/docs/turn-ebpf) for IPv4 & IPv6 XDP/TC `ChannelData` kernel fast-path relaying with per-allocation `max_bps` policing.
4. **Verify live**: Test your newly deployed `turn:` / `turns:` credentials immediately in the [Live Playground TURN Probe](/playground#turn-probe).

---

## From `LiveKit` / `mediasoup`

For teams building custom video platforms, cloud gaming, robotics teleop, or multi-region conferencing who want a single statically-linked Rust binary without Node.js/C++ IPC bridges (`mediasoup`) or Go GC tail spikes (`LiveKit`):

- **Single-binary pure-Rust SFU**: [`rtci-sfu`](/docs/sfu) embeds directly into your Rust server alongside [`rtci-whip`](/docs/api/rtci-whip) (RFC 9725 WHIP/WHEP) and [`rtci-stream-driver`](/docs/api/rtci-stream-driver)'s multi-core `ShardPool` (`UfragMux` on a single UDP port).
- **Production SFU feature parity**:
  - **Simulcast + full VP9/AV1 SVC routing** with automatic keyframe-aligned layer switching
  - **Dynacast** (pausing unused publisher layers when zero subscribers request them — formally proved leak-free in `RtciFormal.SfuIsolation`)
  - **Last-N video cap** with active-speaker pinning
  - **Zero-downtime node drain** in `RoomManager` and [`FederationRouter`](/docs/sfu-federation) (rejects new joins while migrating/finishing active rooms)
  - **Multi-region mesh federation** over zero-SDP `DirectApi` DTLS-SRTP cascades with health-weighted Dijkstra routing and automatic failover
- **Measured efficiency**: In head-to-head live 3-way SFU benchmarks ([Benchmarks](/docs/benchmarks)), `rtci-sfu` achieves **1.4–1.6× lower p99 latency and 3.3–3.4× less RAM than `mediasoup`**, and **2.2× lower p99 latency and 7.5–9.4× less RAM than `LiveKit`** at 100.0% packet delivery.

## Related pages

- [Upgrading `rtci` 0.9 → 1.0](/docs/migration-0-9-to-1-0) — SemVer-compatible upgrade notes for existing `rtci` users.
- [Behaviour profiles](/docs/profiles) — one-call `Chrome`, `Rfc`, `StrictRfc`, and `Performance` presets.
- [Live Playground](/playground) — test NAT type, custom TURN credentials, and live SDPs in your browser.
