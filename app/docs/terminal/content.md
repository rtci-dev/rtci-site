---
title: Ambient & robotics fabric (rtci-terminal)
slug: terminal
lead: Pure-Rust sans-I/O (#![forbid(unsafe_code)], deterministic Instant, zero crypto dependencies) protocol crate for multi-device ambient computing, XR/HUD surface handoff, RFC 9266 DTLS channel-bound hardware step-up, and MAVLink v2 / ROS 2 CDR robotics telemetry.
---

[`rtci-terminal`](/docs/api/rtci-terminal) separates compute ("mainframe") from thin display/audio/XR endpoints ("terminals") and robotics nodes over WebRTC DataChannels, SRTP media, or optional IETF MoQ fanout (`feature = "moq"`).

## Install

```sh
cargo add rtci-terminal@{{rtci.version}}

# With optional IETF MoQ multi-building fanout:
cargo add rtci-terminal@{{rtci.version}} --features moq
```

## Core building blocks

| Component                                | Role                                                                                                                                                                 | Formal guarantee                                                                                                                      |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| **`TerminalHub`**                        | Unified sans-I/O coordinator multiplexing bounded `Envelope` frames across connected terminals (`Desktop`, `Mobile`, `Browser`, `TvWall`, `SpatialXr`, `HudGlasses`) | Zero ambient clocks (`now: Instant`)                                                                                                  |
| **`SemanticNode` & `UiPatch`**           | Form-factor-agnostic semantic UI tree + minimal diff/patch engine so thin clients render native skins (Futuristic, Industrial, Minimal, Spatial XR panels, 10-ft TV) | Bounded envelope decoding (fuzzed via `telemetry_parse`)                                                                              |
| **`SurfaceManager`**                     | Live `Move` and `Mirror` handoff of UI surfaces and media slots between terminals with instant "Pull Back" recovery                                                  | Proved consistent in `RtciFormal.Terminal`                                                                                            |
| **`MultiRoomMicArbiter`**                | Deterministic floor arbitration across multiple room microphones with barge-in support                                                                               | Deterministic `now: Instant` arbitration                                                                                              |
| **`TrustGate`**                          | Hardware passkey / WebAuthn step-up bound directly to `RTCPeerConnection::channel_binding()` (RFC 9266 `EXPORTER-Channel-Binding`, 32 bytes)                         | Anti-replay, channel-binding rotation, and non-bypassability proved in `RtciFormal.Terminal` (16 Lean 4 theorems + 20,000 oracle ops) |
| **`telemetry` (MAVLink v2 & ROS 2 CDR)** | Pure sans-I/O `CRC-16/MCRF4XX` MAVLink v2 framing and ROS 2 CDR serialization for drone/robot command & telemetry over WebRTC DataChannels                           | Fuzzed via `rtci-terminal/fuzz/fuzz_targets/telemetry_parse.rs`                                                                       |

## Channel-bound passkey step-up (`TrustGate`)

Sensitive actions (e.g., unlocking a door or arming a robot actuator) bind the WebAuthn challenge directly to the active DTLS session's 32-byte RFC 9266 `tls-exporter` channel binding exported by `RTCPeerConnection::channel_binding()`:

1. `rtci` exports `EXPORTER-Channel-Binding` right before RFC 8446 exporter-secret zeroization, rotating on DTLS renewal and clearing on close.
2. `TrustGate` issues a single-use nonce bound to `(terminal_id, dtls_channel_binding, action_digest)` with a strict deterministic expiry.
3. Replayed proofs, expired nonces, or proofs bound to a different DTLS session are unconditionally rejected — proved mathematically in [`RtciFormal.Terminal`](/docs/formal-verification).

## Robotics telemetry (MAVLink v2 & ROS 2 CDR)

`rtci-terminal::telemetry` frames low-latency vehicle/robot commands and sensor streams for transport over unordered/partially-reliable WebRTC DataChannels (or `#![no_std]` `rtci-moq` datagrams):

- **MAVLink v2:** Full header encoding/decoding with `0xFD` start-of-frame magic, incompatibility/compatibility flags, sequence/system/component IDs, 24-bit message ID, and `CRC-16/MCRF4XX` with `CRC_EXTRA`.
- **ROS 2 CDR:** Little/big-endian Common Data Representation encapsulation header and aligned primitive/string/sequence codecs with zero `unsafe` code.

## Related pages

- [API reference: `rtci-terminal`](/docs/api/rtci-terminal) — full public types, traits, and modules.
- [Lean 4 formal verification](/docs/formal-verification) — the 16 constructive theorems in `RtciFormal.Terminal`.
- [DTLS, SRTP & crypto](/docs/crypto) — RFC 9266 DTLS `tls-exporter` channel bindings in `rtci`.
- [RTSP, RTMP, SRT & MoQ](/docs/ingest) — `#![no_std]` `rtci-moq` multi-building pub/sub fanout.
