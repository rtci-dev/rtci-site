---
title: The sans-I/O model
slug: sans-io
lead: rtci handles the protocol logic; you control all I/O. You feed it network data and the time, and it tells you what to send, what happened and when to call it next.
---

## What sans-I/O means here

Instead of the library performing network reads and writes, the application feeds it network
data and it says what to send. That makes the engine independent of the async runtime (tokio,
async-std, smol or blocking I/O), leaves threading, scheduling and I/O multiplexing to the
application, lets the protocol logic run in tests without a network, and fits it into existing
networking code.

There is no ambient clock either: every method that needs the time takes an `Instant` from the
caller. That is what makes a whole session reproducible in a test without a socket or a sleep.
The protocol crates' READMEs (rtci-ice, rtci-dtls, rtci-sctp, rtci-srtp and the others) each
have a "Sans-I/O" section to the same effect: no I/O, no clock, time passed in by the caller.

## The event loop methods

The loop is the [`sansio::Protocol`](https://docs.rs/sansio/latest/sansio/trait.Protocol.html)
trait implemented by `RTCPeerConnection`. **Bring it into scope with `use rtci::sansio::Protocol;`
or none of these methods will resolve.** From the README:

| Method                                           | Direction | What it does                                                                    |
| ------------------------------------------------ | --------- | ------------------------------------------------------------------------------- |
| `handle_read(TaggedBytesMut)`                    | in        | Feed one received UDP/TCP datagram, tagged with its 5-tuple and arrival instant |
| `poll_write() -> Option<TaggedBytesMut>`         | out       | Take the next packet to put on the wire; drain until `None`                     |
| `poll_read() -> Option<TaggedRTCMessage>`        | out       | Take the next inbound RTP/RTCP/data-channel message for the application         |
| `poll_event() -> Option<RTCPeerConnectionEvent>` | out       | Take the next state change or notification                                      |
| `poll_timeout() -> Option<Instant>`              | out       | Next deadline for retransmissions, keepalives and ICE checks                    |
| `handle_timeout(Instant)`                        | in        | Tell the connection a deadline has passed                                       |
| `handle_write(TaggedRTCMessage)`                 | in        | Queue an outbound RTP/RTCP/data-channel message                                 |
| `close()`                                        | in        | Shut the connection down                                                        |

Order matters only in that `poll_write` should be drained after anything that could have produced
output: `handle_read`, `handle_timeout`, `handle_write` and the negotiation calls all queue packets
rather than sending them.

`handle_event` is also part of the trait, but `RTCEvent` is currently uninhabited: no value of it
can be constructed, so there is nothing to call it with.

## Timers

`poll_timeout()` is the next protocol deadline (retransmissions, keepalives, ICE checks). Wait for
whichever comes first, a datagram or that deadline, and call `handle_timeout(now)` when the
deadline passes. The README's loop uses a long default when there is no deadline:

@code rtci README.md "Event Loop Example"

`poll_read` yields a tagged message: its `now` is when the packet was observed at the socket, not
when you drained it.

## The local address of a datagram

The `local_addr` of a datagram given to `handle_read` is the address of the local **candidate** it
arrived on, not necessarily the socket's own address: the ICE agent matches it exactly against its
local candidates (RFC 8445 section 7.3.1.4) and discards anything else. Two cases trip ported
code:

- **A socket bound to the unspecified address** (`0.0.0.0:port`, `[::]:port`) must report the
  concrete local address each datagram was received on (`IP_PKTINFO` / `IPV6_RECVPKTINFO` or the
  platform's equivalent). Or bind one socket per local address, as `rtci-stream-driver`'s
  `PeerDriver` does.
- **A datagram relayed by a TURN allocation the application runs**
  (`RelayGathering::Application`) carries the relayed address as `local_addr`. In the other
  direction, a datagram from `poll_write` whose `transport.local_addr` is the relayed address goes
  through the allocation, not out of a socket.

@code rtci README.md "Driving the Engine"

## The stream half: TCP without sockets

The second half of the loop is needed only when the engine is to run TCP itself (ICE-TCP
candidates, TURN over TCP or TLS). The engine names its TCP connections and listeners by id; the
application only owns the sockets. After each input:

@code rtci README.md "Driving the Engine" 1

Once the application serves this interface, the engine gathers passive, simultaneous-open and
active TCP candidates for each UDP host address it is given (RFC 6544), frames with RFC 4571,
connects to `turn:...?transport=tcp` and `turns:` servers (names resolved through
`StreamCommand::Resolve`, Happy Eyeballs across the addresses) and closes the connections ICE no
longer needs. `StreamEvent::Written` is the back-pressure signal. An application that never polls
the stream interface gets no TCP candidate and nothing changes;
`IceSettings::with_tcp_candidate_gathering(false)` keeps the engine's TCP off.

Poll the stream interface before adding the end of candidates: the end of gathering waits for the
listeners only of an application that has served the interface.

The reference driver, [`rtci-stream-driver`](/docs/api/rtci-stream-driver), implements this half
on an async runtime of your choice; its loop:

@code rtci examples/stream-driver/README.md "The stream half"

## Back-pressure

`poll_read` is the throttle. Undrained data-channel messages leave bytes in SCTP's reassembly
queue, which lowers the receiver-window credit advertised in every SACK, which tells the peer to
slow down. **Declining to call `poll_read` is how you apply back-pressure**; resume when the
application catches up. Media is never throttled this way: RTP arrives over SRTP and is subject to
none of SCTP's flow control.

## After close()

After `close()`, keep the loop running for the connection until `poll_timeout()` returns `None`:
drain `poll_write` onto the socket, feed what arrives with `handle_read`, call `handle_timeout` at
`poll_timeout`. `close()` queues the last datagrams (DTLS `close_notify`, a TURN Refresh of
lifetime 0 that releases an allocation, retransmitted as an ordinary STUN transaction). Each
released allocation raises `OnTurnAllocationReleased` with the local address it used. Dropping a
connection without `close()` sends nothing.

## Where to read more

- The README sections quoted here: [README.md at {{rtci.tag}}](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/README.md).
- [`sansio`](https://docs.rs/sansio/latest/sansio/), the trait crate.
- [docs/sans-io-deterministic-time.md](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/docs/sans-io-deterministic-time.md)
  in the repository: how the absence of a clock is checked.
