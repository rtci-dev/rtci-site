---
title: CLI diagnostics (rtci-cli)
slug: cli
lead: A single-binary developer & operations toolkit built directly on rtci {{rtci.version}} — classify NAT mapping behavior, probe live TURN/TURNS & RFC 8016 mobility relays, inspect SDP offers, replay .rtciflt incident captures, and benchmark DTLS 1.3 + X25519MLKEM768 loopback performance in seconds.
---

`rtci-cli` ships inside the `rtci` repository as an installable example binary (`examples/rtci-cli`). It gives engineers and operators immediate, scriptable WebRTC diagnostics with zero external runtime dependencies.

## Install in 10 seconds

```sh
cargo install --git https://github.com/rtci-dev/rtci --tag {{rtci.tag}} --example rtci-cli
rtci-cli doctor
```

Or run directly from a local checkout:

```sh
cargo run --release --example rtci-cli -- doctor
```

## Subcommand reference

| Command                | What it does                                                                                                                                                                             | Best used for                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `rtci-cli doctor`      | Inspects compiled crypto/PQ/codec capabilities and probes dual STUN servers to classify RFC 4787 NAT mapping (`EndpointIndependent` / Cone vs. `Symmetric`)                              | Diagnosing why P2P fails behind a hotel, office, or carrier CGNAT                        |
| `rtci-cli turn-test`   | Runs live STUN Binding or authenticated TURN Allocate / Refresh / RFC 8016 Mobility / Teardown over UDP or TCP                                                                           | Validating `rtci-turn`, `coturn`, or `cloud.rtci.dev` credentials and relay reachability |
| `rtci-cli sdp-inspect` | Parses any SDP from a file or stdin (`-`) and prints a structured breakdown of m-lines, codecs, BUNDLE, ICE credentials, DTLS fingerprints, SSRC/simulcast RIDs, and RFC 4568 SDES lines | Debugging browser/SIP SDP negotiation mismatches in CI or production tickets             |
| `rtci-cli replay`      | Reads `.rtciflt` (`FlightRecorder`) or `.rtcielog` captures, detects protocol anomalies, and exports Chrome `chrome://webrtc-internals` JSON                                             | Post-mortem incident triage without reproducing customer networks                        |
| `rtci-cli bench`       | Runs an in-process DTLS 1.3 + `X25519MLKEM768` + SCTP DataChannel loopback benchmark on your machine                                                                                     | Verifying local CPU throughput, handshake latency, and crypto backend performance        |

## `doctor` — NAT classification & capability check

`doctor` binds a local UDP socket, queries two distinct STUN endpoints (defaulting to the free community servers `stun:turn-us.reachmy.dev:3478` and `stun:turn-eu.reachmy.dev:3478`), and compares the returned XOR-MAPPED-ADDRESS ports to determine whether your NAT reuses bindings (Cone) or allocates per-destination ports (Symmetric — requiring a TURN relay):

```sh
rtci-cli doctor
rtci-cli doctor --json
rtci-cli doctor --stun stun:turn-us.reachmy.dev:3478 --stun2 stun:turn-eu.reachmy.dev:3478
```

## `turn-test` — live TURN & RFC 8016 mobility probe

Verify a TURN server with either static long-term credentials or time-limited TURN REST HMAC-SHA1 secrets (`--secret`), including optional RFC 8016 `MOBILITY-TICKET` live migration:

```sh
# Free STUN Binding check
rtci-cli turn-test --server turn-us.reachmy.dev:3478 --stun-only

# Authenticated TURN Allocate + Refresh + Teardown via shared REST secret
rtci-cli turn-test \
  --server turn-us.reachmy.dev:3478 \
  --secret "$TURN_REST_SECRET" \
  --user "ops-probe"

# Verify RFC 8016 MOBILITY-TICKET handover across a fresh client UDP socket
rtci-cli turn-test \
  --server turn-us.reachmy.dev:3478 \
  --secret "$TURN_REST_SECRET" \
  --mobility
```

Want to test from a browser instead? Use the [Live Playground](/playground).

## `sdp-inspect` — structured SDP diagnostics

Pipe any browser, SIP, or SFU offer/answer straight into `sdp-inspect`:

```sh
pbpaste | rtci-cli sdp-inspect -
rtci-cli sdp-inspect offer.sdp --json
```

`sdp-inspect` surfaces session-level vs. media-level `a=fingerprint`, `BUNDLE` groups, `a=rtcp-mux`, ICE `ufrag`/`pwd` parity, simulcast `a=rid` / `a=simulcast`, `a=extmap` URIs (including `abs-capture-time`, `color-space`, and `playout-delay`), and RFC 4568 `a=crypto` SDES suites.

## `replay` — `.rtciflt` incident triage & Chrome export

Turn any scrubbed [FlightRecorder](/docs/observability) capture from production into a timeline summary and anomaly report, or export directly to Chrome's `chrome://webrtc-internals` JSON format:

```sh
rtci-cli replay incident.rtciflt
rtci-cli replay incident.rtciflt --export-chrome-internals internals.json
```

## `bench` — local DTLS 1.3 PQ + SCTP benchmark

Measure real handshake setup time and DataChannel throughput on your own hardware:

```sh
rtci-cli bench
rtci-cli bench --messages 2000 --payload-bytes 16384
```

## Related pages

- [Live Playground](/playground) — browser-side Cone/Symmetric NAT detector, SDP inspector, and custom TURN probe.
- [Observability & FlightRecorder](/docs/observability) — embedding `FlightRecorder` and `FlightReplayer` in your application.
- [Drop-in TURN server](/docs/turn-server) — running `rtci-turn` with Prometheus `/metrics` and graceful draining.
