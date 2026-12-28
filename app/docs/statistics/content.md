---
title: Statistics
slug: statistics
lead: getStats per the W3C WebRTC Statistics API, for what a transport measures. The instant is passed in, so a snapshot is as reproducible as the rest of the session.
---

## Take a report

@code rtci README.md "Statistics"

`get_stats(now, selector)` takes the current instant and a `StatsSelector` (the whole connection,
or a sender or receiver). The report has typed accessors (`peer_connection()`,
`inbound_rtp_streams()`, ...); the stats types follow the W3C dictionaries
([`statistics::stats`](/docs/api/rtci#rtci-statistics-stats) has one module per stats type:
codec, transport, candidate, candidate pair, certificate, data channel, peer connection, media
source and the RTP stream types).

## What is reported, and what is not

Statistics members are reported for what a transport measures. Members that need an encoder,
decoder or playout (the engine has none) are left out of the report, not reported as 0. An
application that encodes or plays out can supply those figures:
[`rtci::statistics`](/docs/api/rtci#rtci-statistics) re-exports update types for them
(`EncoderStatsUpdate`, `DecoderStatsUpdate`, `AudioSourceStatsUpdate`, `VideoSourceStatsUpdate`,
`AudioPlayoutStatsUpdate`, ...).

The figures of the RTCP reports the engine receives (round trip, remote loss) appear as
`remote-inbound-rtp` and `remote-outbound-rtp` stats: the RTCP session takes sender and receiver
reports in itself, so they never reach `poll_read`.

## Key exchange group

`RTCStatsReport::tls_group(transport_id)` gives a transport's `tlsGroup`
(webrtc-provisional-stats): the key exchange group of its DTLS handshake, by its IANA name, such as
`"X25519MLKEM768"` (the default between two DTLS 1.3 peers with the hybrids), `"SecP384r1MLKEM1024"`,
`"x25519"` or `"secp256r1"`. `transport_id` is an `RTCTransportStats`'s `stats.id`. It is `None`
before the handshake completes, for an id that is not a transport of this report, and when the
handshake ran no (EC)DHE exchange (a pre-shared key without one, a resumed DTLS 1.2 session).

It is an accessor rather than a serialized field of `RTCTransportStats`, so serializing an
`RTCTransportStats` gives no `tlsGroup`: add it from the accessor. Which groups are offered, and
how to prefer or require the post-quantum ones, is on
[DTLS, SRTP and crypto providers](/docs/crypto#key-exchange).

## FEC statistics

`RTCPeerConnection::fec_stats()` returns `FecStats`: the FEC each stream sent and received and
what became of it, outside the W3C report.

## Example

The repository's
[`stats`](https://github.com/rtci-dev/rtci/tree/{{rtci.tag}}/examples/stats) example prints a
peer connection's statistics.

## Conformance

The W3C statistics specification is one of the audited specifications
([Conformance](/docs/conformance), file `w3c-webrtc-stats.md`).
