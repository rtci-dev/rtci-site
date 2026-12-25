---
title: Media
slug: media
lead: The engine is a transport. It negotiates codecs, carries RTP and RTCP over SRTP and runs the RTCP session; encoding, decoding, capture and playout are the application's.
---

## Add a track

@code rtci README.md "Media Tracks"

`add_track` returns an `RTCRtpSenderId`; `rtp_sender(id)` gives the sender, `rtp_receiver(id)` a
receiver, and `get_senders()`, `get_receivers()` and `get_transceivers()` list them.
`add_transceiver_from_kind` and `add_transceiver_from_track` add a transceiver the W3C way, and
`remove_track(sender_id)` removes one.

## Encoded frames: the frame-level API

Since 0.6.12 an application with an encoder of its own can hand the engine whole encoded frames
instead of RTP packets. `rtci::frame::FrameSender` binds to a negotiated `RTCRtpSender` (codec,
payload type, encodings, RIDs, the Dependency Descriptor id, `scalabilityMode`) and packetizes each
`EncodedFrame` for Opus, VP8, VP9, AV1, H.264 or H.265; `rtci::frame::FrameReceiver` binds to an
`RTCRtpReceiver` and gives the received frames back whole and in order, waiting for
retransmissions, dropping what a loss broke and asking for a key frame (PLI, or FIR where only that
was negotiated). The sans-I/O halves without the engine, `FramePacketizer` and `FrameAssembler`,
are in `rtci_media::frame`. The design, what each codec gets on the wire, simulcast, SVC and the
move from `write_rtp` are on [Frame-level media API](/docs/frame-api).

## Sending: you write RTP

Without the frame API, the application writes RTP with `RTCRtpSender::write_rtp(now,
packet)`. What it sends is the codec negotiated for the sender, the first media codec of
`RTCRtpSender::get_parameters().rtp_parameters.codecs`, with that codec's payload type (the remote
description's number, RFC 3264 section 5.1). A remote description changes it, so after applying an
answer (or, when answering, an offer) read it again and encode that codec.

A packet written with a payload type that is not negotiated is sent with the negotiated one:
`write_rtp` rewrites the number, never the payload. Each rewrite is counted:
`RTCRtpSender::rewritten_payload_type_rtp_packets()` (every rewrite) and
`RTCRtpSender::rewritten_from_another_codec_rtp_packets()` (the written number names a different
format), summed on the connection by the `RTCPeerConnection` methods of the same names. An
application's tests can assert the second stays 0.

The sender also has `write_rtp_with_capture_time`, `write_rtp_with_audio_level` and
`write_rtp_with_video_orientation` (the header extensions those name), `replace_track`,
`set_parameters` and, with the default interceptors, `target_bitrates()`: the congestion
controller's target per encoding, for your encoder ([Congestion control](/docs/congestion-control)).

## Receiving

Inbound RTP and RTCP arrive from `poll_read()` as `RTCMessage::RtpPacket(track_id, packet)` and
`RTCMessage::RtcpPacket(receiver_id, packets)`; a new remote track is
`RTCPeerConnectionEvent::OnTrack(RTCTrackEvent::OnOpen(init))`. The engine's RTCP session takes
sender and receiver reports in itself: they do not reach `poll_read`, and their figures appear in
the statistics instead. Inbound key-frame requests (PLI, FIR) are `OnKeyFrameRequest` events.

## Codecs

`MediaEngine::register_default_codecs()` registers the default codecs; the media engine's MIME
constants name what it knows: Opus, G.722, PCMU, PCMA, VP8, VP9, H.264, H.265, AV1, RTX, FlexFEC
(RFC 8627 and draft-03), ULPFEC, RED, telephone-event, comfort noise and SMPTE 336M (see the
[`media_engine` module](/docs/api/rtci#rtci-peer-connection-configuration-media-engine)). An
application registers others with `MediaEngine::register_codec`. Payload types are negotiated.

## Simulcast and SVC

RID-based simulcast is implemented, sending and receiving; through the frame API a frame goes to
each RID encoding, and `set_scalability_mode` sends SVC (VP8 temporal layers, VP9 and AV1 spatial
and temporal layers with the Dependency Descriptor; [Frame-level media API](/docs/frame-api)). `rtci-rtp` has the SVC signalling: the
W3C scalability modes and their layer structures, VP8 / VP9 layer descriptors, the AV1 Dependency
Descriptor and forwarder-side layer selectors (`scalabilityMode` on an encoding,
`RTCRtpSender::set_configured_scalability_mode`). The repository's `simulcast` (three simulcast encodings received in one track) and
`simulcast_bidirection` examples show it.

## Payload formats and containers

[`rtci-rtp`](/docs/api/rtci-rtp) has the RTP packets, header extensions and codec payload formats
(packetizers and depacketizers); [`rtci-media`](/docs/api/rtci-media) has media samples and
container readers and writers (IVF, Ogg Opus, H.264 / H.265 Annex B), which the `play-from-disk-*`
and `save-to-disk-*` examples use.

## DTMF, SFrame and encoded transforms

- DTMF: [`rtp_transceiver::rtp_sender::dtmf`](/docs/api/rtci#rtci-rtp-transceiver-rtp-sender-dtmf)
  (RFC 4733 telephone-event).
- SFrame end-to-end media encryption (RFC 9605): [`rtci-sframe`](/docs/api/rtci-sframe) encrypts
  and decrypts, and
  [`rtp_transceiver::sframe_transform`](/docs/api/rtci#rtci-rtp-transceiver-sframe-transform) has
  the W3C webrtc-encoded-transform SFrame transforms, `RTCRtpSFrameEncryptor` and
  `RTCRtpSFrameDecryptor`, over it.

## Not in the engine

Encoding, decoding, capture and playout stay outside the core `rtci` transport crate. Beside the
engine, three opt-in companion crates cover native media pipelines:

- [`rtci-video`](/docs/api/rtci-video) has frame assembly, frame reference finding, a jitter buffer
  with playout timing, key-frame requests, W3C video statistics, simulcast/SVC rate allocation, and
  a send pipeline, with decoders and encoders behind traits and every codec an opt-in feature
  (pure-Rust VP8 and AV1; libvpx, libdav1d, OpenH264, and hardware codecs VideoToolbox, VA-API,
  NVCodec and MediaFoundation loaded dynamically at run time; see
  [its features](/docs/install#rtci-video)).
- [`rtci-audio`](/docs/api/rtci-audio) provides a pure-Rust sans-I/O audio pipeline: PCM frames,
  resampling, full-duplex AEC3/NS/AGC, NetEQ-class adaptive jitter buffer (`rtci_audio::neteq`),
  G.711, DTMF, RFC 6464 VAD, opt-in pure-Rust Opus, OS audio I/O, and the
  [Voice & multimodal AI agent gateway](/docs/voice-ai-gateway) (`rtci_audio::gateway`).
- [`rtci-capture`](/docs/api/rtci-capture) provides synthetic test patterns, pure-Rust pixel
  conversion, SIMD crop/zoom scaling, camera capture and cross-platform screen capture.
- [`rtci-record`](/docs/api/rtci-record) provides pure-Rust `#![forbid(unsafe_code)]` server-side
  [Synchronized A/V recording](/docs/recording) to WebM/Matroska and CMAF fMP4 with 32-bit RTP
  wraparound synchronization and keyframe-aligned segment rotation.
- [`rtci-ingest`](/docs/api/rtci-ingest) provides pure-Rust `#![forbid(unsafe_code)]` sans-I/O
  [RTSP, RTMP & SRT ingest](/docs/ingest) outputting WebRTC RTP packets directly with zero
  transcoding.

## Hardware video codecs

`rtci-video`'s hardware codec layer (`rtci_video::codec::hw`) probes and loads OS and GPU driver
libraries dynamically at run time (`dlopen` / `LoadLibrary` via `libloading`), requiring zero
proprietary SDK headers or C compiler at build time:

- **Unified hardware probing & factories:** `probe_hardware_backends()`, `open_hardware_encoder()`,
  and `open_hardware_decoder()` select across `HwBackend::{VideoToolbox, VaApi, NvCodec, MediaFoundation}`
  in platform priority order using the `#[non_exhaustive]` `HwCodec` enum:
  - `HwCodec::H264` (Annex-B)
  - `HwCodec::Hevc` (H.265 Annex-B)
  - `HwCodec::Av1` (OBU stream; probes hardware AV1 where supported by the GPU driver and cleanly
    returns `EncodeError::InvalidConfig` / `DecodeError::Corrupt` when unavailable so callers fall
    back seamlessly to software `dav1d` / `rav1e`).
- **True 10-bit HDR10 (`P010`) & 4:4:4 (`I444`) end-to-end pipeline (1.4+ line):** `rtci-video` and `rtci-capture` extend hardware video and cross-platform screen capture with native `P010` 10-bit HDR10 and full-chroma `I444` (4:4:4) pixel paths, runtime-loaded NVDEC and VA-API hardware decoders alongside VideoToolbox and MediaFoundation, and cross-platform capture parity across macOS, Linux, and Windows.
- **Apple VideoToolbox HEVC 10-bit HDR profiles:** `VideoToolboxEncoderConfig::with_hevc_profile(...)`
  supports `VideoToolboxHevcProfile::Main` (8-bit), `VideoToolboxHevcProfile::Main10` (10-bit HDR),
  and `VideoToolboxHevcProfile::Main42210` (4:2:2 10-bit on Apple Silicon Pro/Max/Ultra media
  engines), resolving `kVTProfileLevel_HEVC_Main10_AutoLevel` and
  `kVTProfileLevel_HEVC_Main42210_AutoLevel` dynamically at run time with graceful fallback to
  `HEVC_Main_AutoLevel` on older macOS releases. H.264 profiles (`ConstrainedBaseline`, `Main`,
  `High`) and `with_max_frame_qp(1..=51)` quality ceilings are configured on the same builder.
