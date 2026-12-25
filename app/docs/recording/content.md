---
title: Synchronized A/V recording
slug: recording
lead: Record synchronized WebRTC audio and video directly to WebM/Matroska or CMAF Fragmented MP4 (fMP4) in pure safe Rust (#![forbid(unsafe_code)]) with 32-bit RTP timestamp wraparound synchronization and keyframe-aligned segment rotation.
---

[`rtci-record`](/docs/api/rtci-record) is a pure-Rust, `#![forbid(unsafe_code)]`, sans-I/O server-side recorder whose only crate dependency is `thiserror`. It eliminates the need to shell out to FFmpeg or GStreamer just to mux WebRTC frames into playable WebM or CMAF fMP4 recordings, DVR buffers, or HLS/DASH VOD segments.

## Installation

```toml
[dependencies]
rtci-record = "{{rtci.version}}"
```

## Architecture

`rtci-record` splits recording into four composable layers:

1. **Timeline synchronization (`sync`)** — `RtpClock` and `TimelineSync` unwrap independent 32-bit RTP timestamps (90 kHz video, 48 kHz Opus audio) across `u32::MAX → 0` boundaries into a unified monotonic 64-bit recording timeline, handling late-joining tracks without negative timestamps or backward jumps.
2. **EBML & WebM/Matroska muxing (`ebml`, `webm`)** — `WebmMuxer<W: Write>` writes RFC 8794 VINT EBML headers, track entries (including standard 19-byte RFC 7845 `OpusHead` `CodecPrivate`), and `SimpleBlock` frames, rotating `Cluster` elements automatically on video keyframes and before relative timestamps exceed `i16::MAX` (~32.7 s).
3. **Fragmented MP4 / CMAF muxing (`fmp4`)** — `Fmp4Muxer` writes ISO BMFF / CMAF initialization segments (`ftyp` + `moov` with `mvex`/`trex`) and per-GOP media fragments (`moof` + `mdat`) with exact `default-base-is-moof` byte offsets.
4. **Segmenting recorder (`recorder`)** — `Recorder` wires `TimelineSync`, either muxer, and a `SegmentPolicy` together to emit self-contained `RecordedSegment` buffers ready for disk (`FileSegmentSink`) or S3/GCS object-store upload.

## Supported containers and codecs

| Codec        | `VideoCodec` / `AudioCodec` | WebM / Matroska (`WebmMuxer`)          | fMP4 / CMAF (`Fmp4Muxer`) |
| ------------ | --------------------------- | -------------------------------------- | ------------------------- |
| VP8          | `VideoCodec::Vp8`           | `V_VP8`                                | —                         |
| VP9          | `VideoCodec::Vp9`           | `V_VP9`                                | `vp09` / `vpcC`           |
| AV1          | `VideoCodec::Av1`           | `V_AV1`                                | `av01` / `av1C`           |
| H.264 / AVC  | `VideoCodec::H264`          | `V_MPEG4/ISO/AVC`                      | `avc1` / `avcC`           |
| H.265 / HEVC | `VideoCodec::H265`          | `V_MPEGH/ISO/HEVC`                     | `hvc1` / `hvcC`           |
| Opus         | `AudioCodec::Opus`          | `A_OPUS` (19-byte RFC 7845 `OpusHead`) | `Opus` / `dOps`           |

For H.264, H.265, AV1, or VP9 tracks that require out-of-band decoder configuration (`avcC`, `hvcC`, `av1C`, `vpcC`, or Matroska `CodecPrivate`), attach the raw configuration bytes via `VideoTrackConfig::with_codec_private(...)`. For Opus, `AudioTrackConfig::opus(48_000, channels)` automatically generates the RFC 7845 `OpusHead` (default pre-skip `312` samples = 6.5 ms; customizable via `with_pre_skip` and `with_output_gain`) and sets the Matroska `SeekPreRoll` (`80_000_000` ns = 80 ms).

## Recording with `Recorder` and keyframe-aligned rotation

Feed assembled frames (for example, straight out of [`rtci::frame::FrameReceiver`](/docs/frame-api) or an SFU tap) into `Recorder::push_video_rtp` and `Recorder::push_audio_rtp`. When `SegmentPolicy::align_to_keyframe` is `true` (the default), exceeding `max_duration_ms` or `max_bytes` waits until the next video keyframe so no segment ever cuts mid-GOP:

```rust
use rtci_record::{
    AudioTrackConfig, ContainerFormat, FileSegmentSink, Recorder, RecorderConfig,
    SegmentPolicy, VideoCodec, VideoTrackConfig,
};

let config = RecorderConfig::new(
    ContainerFormat::Fmp4, // or ContainerFormat::Webm
    Some(VideoTrackConfig::new(VideoCodec::Vp9, 1280, 720)),
    Some(AudioTrackConfig::opus(48_000, 2)),
)
.with_segment_policy(
    SegmentPolicy::default()
        .with_max_duration_ms(4_000) // 4-second HLS/DASH/DVR segments
        .with_max_bytes(8 * 1024 * 1024)
        .with_align_to_keyframe(true),
);

let mut recorder = Recorder::new(config)?;
let sink = FileSegmentSink::new("/var/recordings/room-42", "seg");

// Push assembled encoded frames with their raw 32-bit RTP timestamps:
if let Some(segment) = recorder.push_video_rtp(video_rtp_ts, is_keyframe, &video_bytes)? {
    // Each RecordedSegment is self-contained (init headers + GOPs)
    sink.write_segment(&segment)?;
}
if let Some(segment) = recorder.push_audio_rtp(audio_rtp_ts, &opus_bytes)? {
    sink.write_segment(&segment)?;
}

// Flush the final segment when the call ends:
if let Some(final_seg) = recorder.finish()? {
    sink.write_segment(&final_seg)?;
}
```

Each emitted `RecordedSegment` includes `sequence`, `start_ms`, `duration_ms`, `format`, `video_frames`, `audio_frames`, and `data: Vec<u8>`. Because `data` is completely self-contained (full EBML+Segment header for WebM, or `ftyp`+`moov`+`moof`+`mdat` for fMP4), you can upload segments directly to S3/GCS or feed them to a DVR/VOD pipeline without a post-processing pass.

## 32-bit RTP timestamp wraparound & late-joining tracks

A 90 kHz 32-bit RTP video clock wraps every ~13.25 hours (`2^32 / 90_000 ≈ 47,721 s`), and a 48 kHz Opus clock wraps every ~24.85 hours. Worse, WebRTC peers frequently start audio before video (or toggle camera mute mid-call).

- **`RtpClock`** unwraps 32-bit unsigned RTP timestamps using half-range modular distance so wraparounds across `u32::MAX → 0` advance monotonically into 64-bit ticks, milliseconds (`update_ms`), and nanoseconds (`update_ns`) while tolerating small out-of-order packets.
- **`TimelineSync`** tracks independent clocks per track and anchors late-joining tracks cleanly. For exact lip-sync when a video track joins seconds after audio (or resumes after a mute), use `Recorder::push_video_rtp_at(rtp_ts, arrival, is_keyframe, data)` and `Recorder::push_audio_rtp_at(rtp_ts, arrival, data)` with a caller-supplied monotonic `Duration` (preserving full sans-I/O determinism).

## Direct low-level muxers (`WebmMuxer` & `Fmp4Muxer`)

When you need streaming control—such as serving CMAF init segments once and pushing per-GOP `moof`+`mdat` fragments over LL-HLS or MSE—use the muxers directly:

### `Fmp4Muxer` (CMAF init + per-GOP fragments)

```rust
use rtci_record::{AudioTrackConfig, Fmp4Config, Fmp4Muxer, VideoCodec, VideoTrackConfig};

let cfg = Fmp4Config::new(
    Some(VideoTrackConfig::new(VideoCodec::H264, 1920, 1080).with_codec_private(avcc_bytes)),
    Some(AudioTrackConfig::opus(48_000, 2)),
);
let mut muxer = Fmp4Muxer::new(cfg)?;

// 1. Emit the CMAF initialization segment (`ftyp` + `moov`) once:
let init_segment: Vec<u8> = muxer.init_segment()?;

// 2. Push frames; every new video keyframe automatically flushes the completed GOP (`moof` + `mdat`):
if let Some(fragment) = muxer.write_video_frame(pts_90k, None, is_keyframe, &h264_avcc)? {
    publish_cmaf_fragment(fragment);
}
muxer.write_audio_frame(pts_48k, Some(960), &opus_payload)?;

// 3. Flush the final fragment on stream end:
if let Some(tail) = muxer.finish()? {
    publish_cmaf_fragment(tail);
}
```

### `WebmMuxer<W: Write>`

`WebmMuxer::new(writer, WebmConfig::new(video, audio))` streams EBML directly into any `std::io::Write` (`Vec<u8>`, `File`, or network sink). Call `write_video_frame(timestamp_ms, is_keyframe, data)` and `write_audio_frame(timestamp_ms, data)`, then `finish()` to flush the last `Cluster` and return the inner writer.

## Broadcast LL-HLS, captions & crash-safe PCI-DSS recording (1.4+ line)

On `master`, `rtci-record` expands beyond basic WebM/fMP4 muxing into broadcast egress and regulated legal recording:

- **Low-Latency HLS (`LlHlsPackager`)**: sans-I/O CMAF `init.mp4`, `seg_<n>.m4s`, and LL-HLS partial segments (`part_<n>_<p>.m4s`), RFC 8216 + Apple LL-HLS master/media playlists with RFC 6381 `CODECS`, sliding window retention, and blocking reload (`can_serve_msn_part`).
- **Live captions (`captions`)**: WebVTT writer/parser, H.264/HEVC GA94 CEA-608/708 SEI extractor/packetizer, and a live WebRTC DataChannel `CaptionMessage` JSON codec.
- **Crash-safe streaming & PCI-DSS compliance (`compliance`, `multitrack`)**: durable flush-on-cluster streaming recording, tamper-evident SHA-256 hash-chained audit logs with redactable pause/resume windows for PCI-DSS / HIPAA contact centers, and synchronized multi-track legal recorders.

## Related pages

- [Frame-level media API](/docs/frame-api) — assembling whole encoded frames from RTP before handing them to `rtci-record`.
- [Media](/docs/media) — how tracks, codecs, and companion media crates fit together.
- [`rtci-record` API reference](/docs/api/rtci-record).
