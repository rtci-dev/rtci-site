---
title: Voice & multimodal AI agent gateway
slug: voice-ai-gateway
lead: Bridge WebRTC 48 kHz Opus audio and SCTP DataChannels to conversational AI backends (OpenAI Realtime, Gemini Live, ElevenLabs, or cascaded Whisper + LLM + TTS) with rtci-audio::gateway's sans-I/O VoiceAgentPipeline.
---

WebRTC is the lowest-latency transport for human-to-AI voice conversations, but browser WebRTC peers speak **48 kHz Opus RTP** in 20 ms frames while conversational AI APIs typically ingest and emit **16 kHz or 24 kHz mono PCM16** over WebSockets or gRPC. [`rtci-audio::gateway`](/docs/api/rtci-audio) bridges the two domains in a pure-Rust, sans-I/O pipeline with energy-based speech endpointing, atomic barge-in cancellation, exact 20 ms outbound framing, and a zero-dependency DataChannel JSON control protocol.

## End-to-end architecture

```text
Browser / Mobile WebRTC Peer (48 kHz Opus RTP + SCTP DataChannel)
       │  ▲
       │  │  SRTP (20 ms Opus frames) + DataChannel ("agent-control", JSON)
       ▼  │
┌──────────────────────────────────────────────────────────────────┐
│                     rtci::RTCPeerConnection                      │
└──────────────────────────────┬───────────────────────────────────┘
                               │
┌──────────────────────────────▼───────────────────────────────────┐
│                 rtci_audio::VoiceAgentPipeline                   │
│                                                                  │
│  Inbound:  48 kHz Opus/PCM ─▶ RFC 6464 VAD ─▶ Kaiser Sinc Resamp │
│            ─▶ AgentAudioEvent (16/24 kHz mono PCM16)             │
│                                                                  │
│  Barge-In: Speech onset while TTS queued ─▶ atomic flush +       │
│            resampler reset + AgentAudioEvent::BargeIn            │
│                                                                  │
│  Outbound: AI TTS (16/24/48 kHz PCM16) ─▶ Kaiser Sinc Resampler  │
│            ─▶ exact 20 ms (960-sample) 48 kHz Opus RTP packets   │
└──────────────────────────────┬───────────────────────────────────┘
                               │
┌──────────────────────────────▼───────────────────────────────────┐
│  AI Backend: OpenAI Realtime (24 kHz) / Gemini Live (16→24 kHz)  │
│              ElevenLabs / Cascaded Whisper + LLM + streaming TTS │
└──────────────────────────────────────────────────────────────────┘
```

## Installation and feature flags

`VoiceAgentPipeline` is part of [`rtci-audio`](/docs/api/rtci-audio). Enable the `opus` feature for built-in pure-Rust Opus RTP encode/decode (`push_inbound_rtp`, `push_inbound_opus`, `poll_outbound_opus`, `poll_outbound_rtp`); without `opus`, the pipeline operates on raw PCM16 and `AudioFrame`s with zero codec dependencies:

```toml
[dependencies]
rtci = "{{rtci.version}}"
rtci-audio = { version = "{{rtci.version}}", features = ["opus"] }
```

## Configuring `VoiceAgentPipeline`

`VoiceAgentConfig` includes presets for the two standard AI audio sample rates (`8_000` and `48_000` Hz are also accepted):

- `VoiceAgentConfig::wideband_16khz()` — targets `16_000` Hz mono PCM16 inbound (Whisper, Deepgram, Gemini Live input).
- `VoiceAgentConfig::superwideband_24khz()` — targets `24_000` Hz mono PCM16 inbound (OpenAI Realtime).

| Field                     | Default           | Purpose                                                                        |
| ------------------------- | ----------------- | ------------------------------------------------------------------------------ |
| `ai_sample_rate`          | `16_000`          | Target inbound mono PCM16 rate emitted in `AgentAudioEvent::AudioChunk`        |
| `barge_in_enabled`        | `true`            | Atomically flush queued outbound TTS when user speech starts                   |
| `vad_threshold_dbov`      | `50` (`-50 dBov`) | RFC 6464 energy threshold (`0..=127`; lower values are louder)                 |
| `min_speech_frames`       | `2` (40 ms)       | Consecutive active 20 ms frames before `SpeechStart` (filters clicks)          |
| `silence_hangover_frames` | `15` (300 ms)     | Consecutive silent 20 ms frames before `SpeechEnd`                             |
| `max_tts_queue_ms`        | `10_000` (10 s)   | Backpressure bound on queued outbound TTS (`GatewayError::TtsQueueFull`)       |
| `opus_payload_type`       | `111`             | Outbound RTP payload type stamped by `poll_outbound_rtp` / `wrap_outbound_rtp` |
| `ssrc`                    | `0x564F_4943`     | Outbound RTP SSRC (`"VOIC"`)                                                   |
| `clock_rate`              | `48_000`          | WebRTC Opus RTP clock rate (must be `48_000`)                                  |

## VAD endpointing and interruptible barge-in

Inbound 48 kHz audio (from `push_inbound_rtp`, `push_inbound_opus`, `push_inbound_frame`, or `push_inbound_pcm`) is buffered into exact 20 ms (`960`-sample) windows and scored by `AudioLevelMeter` (RFC 6464 `dBov` energy):

1. **Onset debouncing (`Idle` → `Active`)**: while `Idle`, active frames are resampled via the polyphase Kaiser-windowed sinc `Resampler` into an onset pre-roll buffer. Transient clicks shorter than `min_speech_frames` are discarded and the resampler resets. Once `min_speech_frames` consecutive active frames arrive, the pipeline transitions to `Active` and emits `SpeechStart` followed by every buffered pre-roll `AudioChunk` so the first syllable is never clipped.
2. **Atomic barge-in**: if `barge_in_enabled` is `true` and `is_tts_queued()` is `true` when onset confirms, the pipeline calls `interrupt_tts()` immediately—clearing `tts_outbound_samples` and resetting the outbound resampler filter state—and emits `AgentAudioEvent::BargeIn { timestamp_ms, flushed_tts_ms }` **before** `SpeechStart`. Zero stale TTS frames leak onto the wire afterwards.
3. **Active streaming & hangover (`Active` → `Idle`)**: every 20 ms frame during `Active` emits a resampled `AudioChunk`. Once `silence_hangover_frames` consecutive silent frames elapse, the pipeline emits `AgentAudioEvent::SpeechEnd { timestamp_ms, duration_ms }`, resets the inbound resampler, and returns to `Idle`.

You can also trigger manual cancellation (for example, on an external UI interrupt button) via `pipeline.interrupt_tts()`.

## Bridging inbound RTP and outbound TTS

```rust
use rtci_audio::gateway::{AgentAudioEvent, VoiceAgentConfig, VoiceAgentPipeline};

let mut pipeline = VoiceAgentPipeline::new(VoiceAgentConfig::superwideband_24khz())?;

// 1. Inbound: feed each received WebRTC Opus RTP packet (feature "opus")
for event in pipeline.push_inbound_rtp(&inbound_rtp_packet, now_ms)? {
    match event {
        AgentAudioEvent::BargeIn { timestamp_ms, flushed_tts_ms } => {
            // Cancel in-flight model generation (e.g. OpenAI `response.cancel`)
            // and notify the browser over the DataChannel.
            cancel_upstream_generation(timestamp_ms, flushed_tts_ms);
        }
        AgentAudioEvent::SpeechStart { timestamp_ms } => {
            on_user_speech_start(timestamp_ms);
        }
        AgentAudioEvent::AudioChunk { sample_rate, pcm, timestamp_ms } => {
            // Forward 24 kHz mono PCM16 directly to OpenAI Realtime / Gemini Live
            send_pcm_to_ai(sample_rate, &pcm, timestamp_ms);
        }
        AgentAudioEvent::SpeechEnd { timestamp_ms, duration_ms } => {
            commit_user_turn(timestamp_ms, duration_ms);
        }
    }
}

// 2. Outbound: push streaming TTS PCM16 at any rate (e.g. 24 kHz from OpenAI/Gemini/ElevenLabs)
pipeline.push_tts_pcm(24_000, &tts_pcm_24khz)?;

// When the TTS turn ends, pad any trailing <20 ms remainder with silence:
pipeline.flush_tts_tail();

// 3. On each 20 ms playout tick, emit one Opus RTP packet to your RTCRtpSender:
if let Some(rtp_packet) = pipeline.poll_outbound_rtp()? {
    sender.write_rtp(now, rtp_packet)?;
}
```

`push_tts_pcm(sample_rate, pcm)` automatically creates or swaps its internal outbound `Resampler` whenever the TTS source sample rate changes (for example, `24_000` Hz from OpenAI Realtime or Gemini Live output, or `16_000` / `22_050` / `48_000` Hz from ElevenLabs or local TTS).

## Multimodal DataChannel control protocol

Voice agents rarely exchange audio alone—browsers also render live transcripts, speaking indicators, barge-in cues, and client-side tool calls. `AgentControlMessage` provides a zero-dependency RFC 8259 JSON encoder (`to_json`) and bounded-depth parser (`from_json`, max nesting depth 32) designed for a WebRTC DataChannel (such as `"agent-control"`):

| Variant                           | JSON `"type"`   | Fields                                                                       |
| --------------------------------- | --------------- | ---------------------------------------------------------------------------- |
| `AgentControlMessage::Transcript` | `"transcript"`  | `role` (`User` / `Assistant` / `System`), `text`, `is_final`, `timestamp_ms` |
| `AgentControlMessage::BargeIn`    | `"barge_in"`    | `timestamp_ms`                                                               |
| `AgentControlMessage::ToolCall`   | `"tool_call"`   | `id`, `name`, `arguments_json`                                               |
| `AgentControlMessage::ToolResult` | `"tool_result"` | `id`, `output_json`, `is_error`                                              |
| `AgentControlMessage::AgentState` | `"agent_state"` | `state` (`Listening` / `Thinking` / `Speaking`)                              |

```rust
use rtci_audio::gateway::{AgentControlMessage, AgentTurnState, TranscriptRole};

let msg = AgentControlMessage::Transcript {
    role: TranscriptRole::Assistant,
    text: "The forecast in Austin is 74 degrees and sunny.".to_owned(),
    is_final: true,
    timestamp_ms: 4_200,
};
let wire_json = msg.to_json();
let parsed = AgentControlMessage::from_json(&wire_json)?;
assert_eq!(parsed, msg);
```

## Provider integration patterns

| Backend                                   | Recommended config                        | Inbound handling                                                           | Outbound & barge-in                                                                                |
| ----------------------------------------- | ----------------------------------------- | -------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| **OpenAI Realtime**                       | `VoiceAgentConfig::superwideband_24khz()` | Base64-encode `AudioChunk.pcm` into `input_audio_buffer.append`            | Send `response.cancel` on `BargeIn`; decode `response.audio.delta` → `push_tts_pcm(24_000, &pcm)`  |
| **Gemini Live**                           | `VoiceAgentConfig::wideband_16khz()`      | Stream 16 kHz `AudioChunk.pcm` in `realtimeInput`                          | Cancel active response on `BargeIn`; feed 24 kHz model audio → `push_tts_pcm(24_000, &pcm)`        |
| **ElevenLabs / Cascaded STT + LLM + TTS** | `VoiceAgentConfig::wideband_16khz()`      | Buffer chunks between `SpeechStart` and `SpeechEnd` for Whisper / Deepgram | Abort HTTP/WS TTS stream on `BargeIn`; push PCM chunks at the TTS stream's rate via `push_tts_pcm` |

## Running `examples/voice-ai-gateway`

The workspace includes a complete, runnable offline demo in [`examples/voice-ai-gateway`](https://github.com/Brainwires/rtci/tree/{{rtci.tag}}/examples/voice-ai-gateway) that connects two real `rtci::RTCPeerConnection` instances over ICE, DTLS-SRTP, pure-Rust Opus, and an `"agent-control"` DataChannel with no API keys required:

```bash
# Default 16 kHz AI input (Whisper / Gemini Live profile)
cargo run -p voice-ai-gateway -- --demo

# 24 kHz AI input (OpenAI Realtime profile)
cargo run -p voice-ai-gateway -- --demo --ai-rate 24000
```

The demo exercises two full conversational turns: Turn 1 runs VAD endpointing, emits a multimodal `ToolCall` / `ToolResult` (`get_weather`) on the DataChannel, and streams 24 kHz TTS back as 48 kHz Opus RTP; Turn 2 triggers mid-TTS barge-in, demonstrating atomic TTS queue flush and zero stale frames.

## Telephony SIP, SRTP-SDES, G.722, N-minus-1 mixer & Voice AI adapters (1.4+ line)

On `master`, `rtci-sdp` and `rtci-audio` add full enterprise telephony and production Voice AI primitives:

- **SIP signaling & RFC 4568 SRTP-SDES (`rtci-sdp::sip`, `rtci-sdp::sdes`)**: sans-I/O SIP invite/register client (`SipRegisterClient`) and `a=crypto:` SRTP-SDES negotiation for PSTN/SBC trunks (inspectable live in the [Playground SDP Inspector](/playground#sdp-inspector)).
- **Pure-Rust ITU-T G.722 (`rtci-audio::g722`)**: 64 kbps 16 kHz wideband SB-ADPCM encoder & decoder with RFC 3551 PT 9 / 8 kHz RTP clock helpers.
- **Server-side N-minus-1 `AudioMixer` (`rtci-audio::mixer`)**: top-K loudest speaker selection, smooth `tanh`-knee soft-clipping limiter, and RFC 6465 CSRC audio-level header stamping.
- **Sans-I/O Voice AI provider adapters (`rtci-audio::ai_adapters`)**: turnkey protocol adapters for OpenAI Realtime, Gemini Multimodal Live, Deepgram Nova/Flux STT, and ElevenLabs WebSocket TTS, paired with `TurnTakingDetector` (adaptive spectral-tilt + zero-crossing + noise-floor tracking) and bounded 64-bit NTP `abs-capture-time` `MultimodalTimeline`.

## Related pages

- [Media](/docs/media) — how `rtci` carries RTP and delegates audio/video pipelines to companion crates.
- [Data channels](/docs/data-channels) — setting up the SCTP DataChannel for `AgentControlMessage`.
- [`rtci-audio` API reference](/docs/api/rtci-audio) — NetEQ jitter buffer, AEC3/NS/AGC, resampler, and VAD.
