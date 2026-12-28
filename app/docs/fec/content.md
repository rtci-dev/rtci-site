---
title: FEC, RTX and RED
slug: fec
lead: RFC 4588 retransmission with NACK is in the default interceptors. FlexFEC (draft-03 as browsers send it, and RFC 8627), ULPFEC in RED and redundant audio are opt-in interceptors, configured in the interceptor registry.
---

## Retransmission (RTX)

RFC 4588 retransmission: the default interceptors generate NACKs for lost packets and answer the
peer's NACKs with RTX (`configure_nack` configures the NACK interceptors on their own). Interop cells at the
release repair video under netem loss in both directions against Pion, str0m and aiortc
([Interoperability](/docs/interop)).

Since 0.6.8 the NACK generator asks for a gap on the packet that reveals it, looks for first requests
every 20 ms, repeats a request at most every 100 ms and assumes a 100 ms round trip until one is
measured (`DefaultInterceptorOptions::nack_interval` and `nack_initial_rtt`,
`NackGeneratorBuilder::with_repeat_interval`). A retransmission that arrives after the receiver gave
its gap up is no longer taken for path reordering, which in ParolNet's simulation had stopped every
NACK for ten seconds. A PLI or FIR drops the responder's repairs still waiting for room, so the key
frame's repairs are not held behind them.

## The opt-in coders

All in
[`interceptor_registry`](/docs/api/rtci#rtci-peer-connection-configuration-interceptor-registry);
the coders themselves are in [rtci-interceptor](/docs/api/rtci-interceptor).

| Function                                                 | What it adds (its documentation, shortened)                                                                                |
| -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------- |
| `configure_video_flexfec`                                | RFC 8627 FlexFEC for video, in both directions (`DefaultInterceptorOptions::video_flexfec`, on in the `StrictRfc` profile) |
| `configure_ulpfec` / `configure_ulpfec_with_placement`   | ULPFEC (RFC 5109) carried in RED (RFC 2198) for video, in both directions                                                  |
| `configure_video_red_ulpfec` / `_with`                   | video `red` and `ulpfec` as Chromium offers them, and ULPFEC in RED in both directions (used by the `Chrome` profile)      |
| `configure_ulpfec_sessions` / `_with`                    | ULPFEC for FEC sessions of their own (RFC 5109 section 14.1, `RTCPeerConnection::add_fec_session`)                         |
| `configure_audio_redundancy` / `_with` / `_with_builder` | redundant audio data, RED (RFC 2198), in both directions                                                                   |

FlexFEC is implemented both as browsers send it (draft-ietf-payload-flexible-fec-scheme-03,
`video/flexfec-03`, `MIME_TYPE_FLEX_FEC03`) and as published (RFC 8627, `video/flexfec`,
`MIME_TYPE_FLEX_FEC`: masks, row / column / 2-D protection, retransmission). For draft-03, where
libwebrtc departs from the draft's letter, the engine follows libwebrtc, the only draft-03 peer.

Which of these each profile turns on is in the `fec.*` rows (`fec.video-red-ulpfec`,
`fec.video-flexfec`, ...) of the
[profiles table](/docs/profiles).

## Statistics

FEC sent and received per stream, and packets rebuilt by FEC, are in `RTCPeerConnection::fec_stats`
(`FecStats`, `FecSentStats`, `FecReceivedStats` in
[`rtci::statistics`](/docs/api/rtci#rtci-statistics)).

## Examples

The repository's
[`play-from-disk-fec`](https://github.com/rtci-dev/rtci/tree/{{rtci.tag}}/examples/play-from-disk-fec)
and
[`save-to-disk-fec`](https://github.com/rtci-dev/rtci/tree/{{rtci.tag}}/examples/save-to-disk-fec)
examples send and receive with FEC.
