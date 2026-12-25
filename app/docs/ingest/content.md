---
title: Zero-transcode RTSP, RTMP & SRT ingest
slug: ingest
lead: Pull IP cameras over RTSP 1.0 and accept OBS, FFmpeg, or broadcast encoders over RTMP 1.0 / Enhanced-RTMP and SRT + MPEG-TS straight into WebRTC RTP packets with zero transcoding and zero unsafe code.
---

[`rtci-ingest`](/docs/api/rtci-ingest) is a pure-Rust, `#![forbid(unsafe_code)]`, sans-I/O ingest bridge that converts legacy and broadcast media protocols directly into `rtci_rtp::packet::Packet`s ready to forward into an `RTCPeerConnection` or [`rtci-sfu`](/docs/sfu) room—without decoding or re-encoding a single video frame.

## Installation

```toml
[dependencies]
rtci-ingest = "{{rtci.version}}"
```

## Unified sans-I/O model

Every protocol engine in `rtci-ingest` (`RtspClient`, `RtmpIngest`, `SrtIngest`, `MpegTsDemuxer`) owns zero sockets, threads, or timers and follows the same 3-step loop:

1. **Feed bytes in** — `feed(&[u8])` for TCP streams (`RtspClient`, `RtmpIngest`, `MpegTsDemuxer`) or `feed_datagram(&[u8])` for UDP (`SrtIngest`).
2. **Drain bytes out** — `while let Some(buf) = engine.poll_transmit() { ... }` to send protocol handshakes, commands, or ACKs on your socket.
3. **Drain normalized events** — `while let Some(ev) = engine.poll_event() { ... }` yielding `IngestEvent`:
   - `IngestEvent::StreamPublished { app, stream_key }` — publisher announced an RTMP app/key or SRT Stream ID.
   - `IngestEvent::TrackDiscovered(IngestTrack)` — track metadata (`track_id`, `codec: IngestCodec`, `clock_rate`, `payload_type`, `ssrc`, `fmtp`).
   - `IngestEvent::RtpPacket { track_id, packet }` — MTU-bounded WebRTC RTP packet ready for `RTCRtpSender::write_rtp` or SFU ingress.
   - `IngestEvent::Closed` — clean session termination.

Supported codecs in `IngestCodec`: `H264`, `H265`, `Vp8`, `Vp9`, `Av1`, `Opus`, and `Aac`.

## RTSP 1.0 client (`rtci_ingest::rtsp`)

`RtspClient` implements the RFC 2326 pull state machine (`OPTIONS → DESCRIBE → SETUP → PLAY → TEARDOWN`) with HTTP Basic authentication (`with_credentials`), SDP `a=rtpmap` / `a=fmtp` / `a=control` track discovery, and RFC 2326 §10.12 `$` TCP interleaved RTP/RTCP framing (reassembling arbitrary TCP segmentation down to 1-byte reads):

```rust
use rtci_ingest::rtsp::RtspClient;
use rtci_ingest::IngestEvent;

let mut client = RtspClient::new("rtsp://192.168.1.50:554/stream1")?
    .with_credentials("admin", "secret");
client.start()?; // queues initial OPTIONS request

// In your TCP loop:
while let Some(out) = client.poll_transmit() {
    tcp_write_all(&out).await?;
}
client.feed(&tcp_read_buf)?;
while let Some(event) = client.poll_event() {
    match event {
        IngestEvent::TrackDiscovered(track) => {
            // Configure matching WebRTC transceiver / SFU track
            println!(
                "discovered {:?} ({}, pt={}) fmtp={:?}",
                track.codec,
                track.codec.mime_type(),
                track.payload_type,
                track.fmtp
            );
        }
        IngestEvent::RtpPacket { track_id, packet } => {
            // Forward straight into RTCPeerConnection or rtci-sfu (zero transcode)
            forward_rtp(track_id, packet);
        }
        IngestEvent::Closed => break,
        _ => {}
    }
}
```

Interleaved RTCP packets arriving on odd channels are separated automatically and counted in `client.rtcp_packets_received()`. Call `client.teardown()?` to emit a clean `TEARDOWN` before closing the TCP socket.

## RTMP 1.0 & Enhanced-RTMP ingest server (`rtci_ingest::rtmp`)

`RtmpIngest` is a sans-I/O RTMP 1.0 ingest server compatible with OBS Studio, FFmpeg (`-f flv`), and hardware RTMP encoders:

- **Full handshake**: C0/C1/C2 ↔ S0/S1/S2 negotiation (`RtmpState::WaitC0C1 → WaitC2 → Connected → Publishing`).
- **Chunk stream demuxer**: 1-, 2-, and 3-byte chunk stream IDs (CSID), all chunk header formats (`FMT 0/1/2/3`), extended 32-bit timestamps, and dynamic `SetChunkSize`.
- **AMF0 command codec**: handles `connect`, `releaseStream`, `FCPublish`, `createStream`, and `publish`, emitting `IngestEvent::StreamPublished { app, stream_key }` with `app()` and `stream_key()` accessors.
- **FLV & Enhanced-RTMP demuxing**: extracts AVCC H.264 sequence headers and frames, Enhanced-RTMP FourCC video (`hvc1` HEVC, `av01` AV1, `vp09` VP9), and Opus / AAC audio, converting H.264 NALUs straight into RFC 6184 RTP packets via `H264Packetizer`.

```rust
use rtci_ingest::rtmp::RtmpIngest;
use rtci_ingest::IngestEvent;

let mut rtmp = RtmpIngest::new().with_mtu(1200)?;

// For each TCP read from an accepted RTMP publisher socket (port 1935):
rtmp.feed(&incoming_bytes)?;

while let Some(reply) = rtmp.poll_transmit() {
    tcp_write_all(&reply).await?;
}
while let Some(event) = rtmp.poll_event() {
    match event {
        IngestEvent::StreamPublished { app, stream_key } => {
            authenticate_stream(&app, &stream_key)?;
        }
        IngestEvent::TrackDiscovered(track) => register_track(track),
        IngestEvent::RtpPacket { track_id, packet } => forward_rtp(track_id, packet),
        IngestEvent::Closed => break,
    }
}
```

## SRT & 188-byte MPEG-TS ingest (`rtci_ingest::srt`, `mpegts`)

`SrtIngest` accepts broadcast contribution streams (OBS SRT, Haivision, FFmpeg `srt://...`) over UDP with integrated MPEG-TS demuxing:

- **SRT protocol**: handles the 2-step Induction + Conclusion handshake with SYN cookie verification (`syn_cookie()`), parses `SRT_CMD_SID` stream IDs (`decode_srt_stream_id` / `parse_stream_id_resource` for `#!::r=app/key` syntax) into `IngestEvent::StreamPublished`, answers Keepalive/ACK/Shutdown control packets, and delivers data packets in sequence order.
- **MPEG-TS demuxer (`mpegts::MpegTsDemuxer`)**: parses 188-byte transport stream packets, discovers the Program Map Table via PAT (`PID 0`), identifies elementary streams in PMT, reassembles PES packets with 33-bit 90 kHz PTS/DTS timestamps (`parse_pes_timestamp`), and packetizes Annex-B H.264 video directly into RFC 6184 WebRTC RTP packets.

```rust
use rtci_ingest::srt::SrtIngest;
use rtci_ingest::IngestEvent;

let mut srt = SrtIngest::new().with_mtu(1200)?;

// For each UDP datagram received on your SRT listener socket:
srt.feed_datagram(&udp_datagram)?;

while let Some(ctrl) = srt.poll_transmit() {
    udp_send_to(&ctrl, peer_addr).await?;
}
while let Some(event) = srt.poll_event() {
    match event {
        IngestEvent::StreamPublished { app, stream_key } => {
            println!("SRT publish: {app}/{stream_key}");
        }
        IngestEvent::TrackDiscovered(track) => register_track(track),
        IngestEvent::RtpPacket { track_id, packet } => forward_rtp(track_id, packet),
        IngestEvent::Closed => break,
    }
}
```

You can also use `rtci_ingest::mpegts::MpegTsDemuxer` standalone on raw UDP MPEG-TS streams or `.ts` files, and call `flush()` at EOF to drain the final buffered PES frame.

## RFC 6184 H.264 packetizer (`rtci_ingest::h264`)

Under the hood (and usable directly for custom ingest pipelines), `H264Packetizer` bridges Annex-B (`00 00 01` / `00 00 00 01` start codes) and AVCC length-prefixed H.264 streams into WebRTC-compliant RFC 6184 RTP packets:

- Splits NALUs cleanly with `split_annex_b` or `split_avcc`, emitting Single NALU packets when a NALU fits within `mtu` (default `1200` bytes) and FU-A fragments otherwise.
- Parses AVCC `AVCDecoderConfigurationRecord` blobs via `parse_avcc_config` to extract SPS/PPS parameter sets and synthesize SDP `a=fmtp` (`sprop-parameter-sets`, `profile-level-id`) via `fmtp()`.
- Caches the latest SPS (`NALU_TYPE_SPS = 7`) and PPS (`NALU_TYPE_PPS = 8`) and automatically injects them immediately before every IDR keyframe (`NALU_TYPE_IDR = 5`), ensuring late-joining WebRTC subscribers decode the very first keyframe cleanly.

## Broadcast egress, encrypted SRT & RTSP Digest auth (1.4+ line)

On `master`, `rtci-ingest` becomes bidirectional for full broadcast workflows:

- **Encrypted SRT (`SrtSender` & `SrtIngest`)**: pure-Rust AES-128/192/256-CTR with PBKDF2-HMAC-SHA1 and RFC 3394 AES Key Wrap for encrypted contribution ingest and egress, paired with `MpegTsMuxer` (PAT/PMT/PES 188-byte packetizer with MPEG-2 CRC-32).
- **RTMP 1.0 & Enhanced-RTMP egress (`RtmpPublisher`)**: push WebRTC/SFU streams out to Twitch, YouTube Live, or CDN origins without FFmpeg.
- **RTSP Digest authentication**: RFC 2617 Digest auth alongside Basic auth for enterprise IP cameras.

## Related pages

- [Building an SFU](/docs/sfu) — forwarding ingested RTP tracks to WebRTC subscribers at scale.
- [Synchronized A/V recording](/docs/recording) — archiving ingested streams to WebM or fMP4.
- [Media](/docs/media) — writing RTP packets directly to `RTCRtpSender`.
- [`rtci-ingest` API reference](/docs/api/rtci-ingest).
