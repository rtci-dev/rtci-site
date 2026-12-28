---
title: Peer connection lifecycle
slug: peer-connection
lead: An RTCPeerConnection from build to close, in the W3C model: build it with a configuration, negotiate with offers and answers, watch its states, restart ICE, close it and keep driving it until it is done.
---

## Build

`RTCPeerConnectionBuilder` takes the configuration (`RTCConfigurationBuilder`: ICE servers,
transport policy, bundle policy, certificates), optionally a `SettingEngine`, a `MediaEngine` and
an interceptor registry, and `build(now)`, the instant the session starts:

@code rtci README.md "Event Loop Example"

The builder pieces, all in `rtci::peer_connection`:

| Piece                     | What it sets                                                                                                 | Where                                                                                                           |
| ------------------------- | ------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------- |
| `RTCConfigurationBuilder` | the W3C `RTCConfiguration`: ICE servers, ICE transport policy, bundle policy, RTCP mux policy, certificates  | [`configuration`](/docs/api/rtci#rtci-peer-connection-configuration)                                            |
| `SettingEngineBuilder`    | everything outside the W3C configuration: timers, candidate filters, mDNS, DTLS, SCTP, the behaviour profile | [`configuration::setting_engine`](/docs/api/rtci#rtci-peer-connection-configuration-setting-engine)             |
| `MediaEngine`             | codecs and RTP header extensions (`register_default_codecs`, `for_profile`)                                  | [`configuration::media_engine`](/docs/api/rtci#rtci-peer-connection-configuration-media-engine)                 |
| interceptor registry      | the RTP/RTCP pipeline: RTCP session, NACK, feedback, congestion control                                      | [`configuration::interceptor_registry`](/docs/api/rtci#rtci-peer-connection-configuration-interceptor-registry) |

**The bare builder has no congestion control.** `RTCPeerConnectionBuilder::new()` without
`with_interceptor_registry` runs the RTCP session and key-frame requests only: no NACK, no
transport-wide feedback, no GCC, no pacer, no circuit breaker. Build the registry with
`register_default_interceptors_with_handles` (or `register_default_interceptors_with_options`); see
[Congestion control and pacing](/docs/congestion-control).

## Choose the defaults: behaviour profiles

The defaults follow the RFCs. To take libwebrtc's choices where the two differ, pass a profile to
the setting engine, the media engine and (through the media engine) the interceptors:

@code rtci README.md "Behaviour profiles"

A setting given after the profile overrides it. Every governed setting and its value per profile:
[Behaviour profiles](/docs/profiles).

## Negotiate

Every description call takes the current instant:

@code rtci README.md "Signaling"

As the answerer: `set_remote_description(now, offer)`, then `create_answer(None)` and
`set_local_description(now, answer)`. Renegotiation follows the W3C model:
`OnNegotiationNeededEvent` says when an offer is needed, `signaling_state()` tells a collision, and
an `RTCSdpType::Rollback` description undoes a local offer. The repository's
[`perfect-negotiation`](https://github.com/rtci-dev/rtci/tree/{{rtci.tag}}/examples/perfect-negotiation)
example implements glare-free renegotiation with rollback at the application level.

**Answers list the offered formats only** (since 0.3.0): without codec preferences, an answer lists
the offered formats this endpoint supports, in the offer's order, as libwebrtc (Chrome, WebKit)
answers (RFC 9429 section 5.3.1 says both "MUST be added" and "MAY include" for the other formats).
`SettingEngine::builder().sdp(|s| s.with_answer_offered_formats_only(false))`, or the `StrictRfc`
profile, also lists the other registered formats after them.

**Bundle-only sections and browsers.** With the default profile, an initial offer's bundle-only
m= sections are written in the RFC 9143 / RFC 9429 form, which Chromium, WebKit and Firefox refuse:
no browser accepts an rtci offer under `max-bundle` with more than one m= section. Use the `Chrome`
profile, or `SettingEngine::builder().sdp(|s| s.with_bundle_only_sections_in_browser_form(true))`
alone, or `balanced` with one section of each type. Offers from browsers, and answers, are not
affected.

**SDP-less `DirectApi`.** For server-to-server or SFU-to-SFU links where both sides exchange ICE
credentials, DTLS fingerprints, and stream declarations out of band,
`RTCPeerConnection::direct_api()` establishes full ICE/DTLS/SRTP/SCTP links with no SDP exchange.

## Watch the states

States and notifications come out of `poll_event()` as `RTCPeerConnectionEvent` values, which is
`#[non_exhaustive]`. The W3C ones: `OnNegotiationNeededEvent`, `OnIceCandidateEvent`,
`OnIceCandidateErrorEvent`, `OnSignalingStateChangeEvent`, `OnIceConnectionStateChangeEvent`,
`OnIceGatheringStateChangeEvent`, `OnConnectionStateChangeEvent`, `OnDataChannel` and `OnTrack`.
Others report what the transports did, among them `OnSelectedCandidatePairChange`,
`OnDtlsTransportStateChange`, `OnSctpTransportStateChange`, `OnKeyFrameRequest`,
`OnCircuitBreaker`, `OnPathMtuExceeded`, `OnLocalCandidatesNeeded`, `OnTurnAllocationReleased` and
`OnTurnRequestRejected`; the
[`event` module](https://docs.rs/rtci/{{rtci.version}}/rtci/peer_connection/event/enum.RTCPeerConnectionEvent.html)
documents each.

`RTCPeerConnectionState` is `New`, `Connecting`, `Connected`, `Disconnected`, `Failed` or `Closed`
(and `Unspecified`); `connection_state()` and `signaling_state()` read the current ones.

## Restart ICE

Two ways, which stage the same restart:

- `RTCOfferOptions::default().with_ice_restart(true)` restarts ICE in the one offer `create_offer`
  is called with;
- `restart_ice()` (W3C `restartIce`) marks the restart until an offer carries it and fires
  negotiation-needed.

After a restart, send your local candidates to the peer again: a candidate the engine kept across
the restart is not announced again, and without them a peer reached only through a relay never
selects a pair in the new generation. TURN credentials that expire are rotated on a live connection
with `rotate_ice_servers(now, servers)` and one offer / answer round, which the peer sees as an ICE
restart. See [ICE, STUN, TURN and mDNS](/docs/ice).

## Close

`close()` queues the last datagrams (DTLS `close_notify`, a TURN Refresh of lifetime 0 for each
allocation the engine runs). Keep the loop running for the connection until `poll_timeout()`
returns `None`: drain `poll_write` onto the socket, feed what arrives with `handle_read`, call
`handle_timeout` at `poll_timeout`. Each allocation released raises `OnTurnAllocationReleased`.
Dropping a connection without `close()` sends nothing.

## Porting from webrtc-rs rtc

The README's section "Porting from webrtc-rs `rtc` / older forks" lists the behaviour that differs
from webrtc-rs `rtc` and trips ported code first: `add_remote_candidate` needs `sdp_mid` or
`sdp_mline_index`; the bare builder has no congestion control; the target before feedback is a
seed (300 kbit/s by default), never zero; data channel messages to browsers are capped at 16 KiB
under the `Rfc` profile; after `close()`, keep draining `poll_write`; the engine gathers
server-reflexive and relay candidates itself by default; and there are two ways to restart ICE.
Read it in full in
[README.md at {{rtci.tag}}](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/README.md).
