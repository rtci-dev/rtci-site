---
title: Getting started
slug: getting-started
lead: Minimal rtci programs. Every code block on this page is copied from rtci {{rtci.version}} (README doctests, which CI compiles, and the repository's examples) and linked to the file at the tag.
---

## Add the crate

```sh
cargo add rtci@{{rtci.version}}
```

The examples below also use `tokio` and `bytes`, as the README's do. The minimum supported Rust
version is {{rtci.msrv}}; see [Install & download](/docs/install) for the crypto provider features.

## One rule first: bring the trait into scope

The event loop is the `sansio::Protocol` trait implemented by `RTCPeerConnection`. Bring it into
scope with `use rtci::sansio::Protocol;`, or `handle_read`, `poll_write`, `poll_read`,
`poll_event`, `poll_timeout`, `handle_timeout` and `handle_write` will not resolve. The
[sans-I/O model](/docs/sans-io) explains each of them.

## A peer connection and its event loop

You own the socket and the loop. The connection is built with the instant the session starts,
every description call takes the current instant, and the loop drains what the connection wants
to send, its events and its inbound messages, then waits for a packet or the next deadline:

@code rtci README.md "Event Loop Example"

Two things to note in it: the socket is bound to a concrete local address (the address of the host
candidate you add, never `0.0.0.0`), and `RTCPeerConnectionEvent` and `RTCMessage` are
`#[non_exhaustive]`, so a `match` on them needs a `_` arm.

## Tell it your candidates

The engine does no I/O, so it does no host candidate gathering either: you bind the sockets, so
you add the local candidates. An empty candidate is the end-of-gathering sentinel:

@code rtci README.md "Feeding ICE Candidates"

Remote candidates arrive over your signalling channel and go in through `add_remote_candidate`,
after a remote description has been set. With `stun:` / `turn:` servers configured the engine
gathers the server-reflexive and relayed candidates itself, from the UDP host candidates you add
([ICE, STUN, TURN and mDNS](/docs/ice)).

## Signalling

rtci needs an external signalling channel to exchange offers and answers, as any WebRTC stack
does:

@code rtci README.md "Signaling"

## A data channel

@code rtci README.md "Data Channels"

Send only once the channel is open, and keep the channel's id rather than the handle, which
borrows the connection. See [Data channels](/docs/data-channels) for the message size limit
toward browsers.

## The smallest complete program

`stream-driver-loopback` runs two peer connections in one process over loopback TCP, through the
reference driver (`rtci-stream-driver`), with a data channel: the README calls it the smallest
complete program. It exits 0 once 50 messages crossed the data channel in order. In the
repository the driver is imported as `stream_driver` (the workspace's dependency key); from
crates.io the crate is `rtci_stream_driver` (`cargo add rtci-stream-driver@{{rtci.version}}`).

@file rtci examples/stream-driver-loopback/stream-driver-loopback.rs

Run it from a checkout of the tag with `cargo run --example stream-driver-loopback`.

## More examples

The repository's [examples](https://github.com/rtci-dev/rtci/tree/{{rtci.tag}}/examples) cover
the common cases; they are not part of the published crate. Among them: `data-channels-offer` /
`data-channels-answer` (complete data channel setup with signalling), `data-channels-flow-control`
(back-pressure), `trickle-ice`, `ice-restart`, `perfect-negotiation` (glare-free renegotiation
with rollback), `reflect`, `save-to-disk-vpx` / `play-from-disk-vpx`, `simulcast`, `broadcast` and
`stats`. Run one by its registered name:

@code rtci README.md "Examples"

## Next

- [The sans-I/O model](/docs/sans-io): inputs, outputs, timers and the stream half.
- [Behaviour profiles](/docs/profiles): the defaults follow the RFCs; one call switches to
  libwebrtc's choices where they differ.
- [Using rtci-host](/docs/rtci-host): if you would rather not own the sockets and timers.
