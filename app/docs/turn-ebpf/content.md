---
title: Linux eBPF XDP & TC TURN offload
slug: turn-ebpf
lead: Offload bidirectional IPv4/UDP TURN ChannelData relaying directly into the Linux kernel via native/generic XDP or TC ingress hooks while keeping rtci-turn 100% safe Rust and non-Linux targets zero-dependency.
---

[`rtci-turn-ebpf`](/docs/api/rtci-turn-ebpf) is an opt-in companion crate introduced in `rtci` {{rtci.version}} that accelerates RFC 8656 UDP `ChannelData` forwarding for [`rtci-turn`](/docs/api/rtci-turn) inside the Linux kernel. Once a client authenticates and binds a channel in user space, the steady-state media stream never crosses the kernel/user-space boundary: packets are decapsulated or encapsulated in place at NIC ingress and forwarded out the egress interface with `XDP_TX` or `bpf_redirect`.

## Fast path vs. slow path

`rtci-turn-ebpf` enforces strict control-plane separation. The sans-I/O [`rtci-turn`](/docs/turn-server) server stays authoritative for authentication, quotas, peer IP policies, lifetimes, and all non-fast-path traffic:

```text
NIC ingress (turn_xdp / turn_tc)
   │
   ├─ IPv4 UDP + ChannelData (0b01xxxxxx) hit in CLIENT_TO_PEER
   │    └─ not expired, exact length, FIB/L2 resolved
   │       └─ strip 4-byte ChannelData header, rewrite L2/L3/L4 + RFC 1624 csums
   │          └─ XDP_TX (same NIC) / bpf_redirect (multi-NIC)
   │
   ├─ IPv4 UDP hit in PEER_TO_CLIENT
   │    └─ not expired, fits MTU + 4, FIB/L2 resolved
   │       └─ prepend 4-byte ChannelData header, rewrite L2/L3/L4 + RFC 1624 csums
   │          └─ XDP_TX / bpf_redirect
   │
   └─ Everything else (STUN Allocate/Refresh/ChannelBind, IPv6, TCP/TLS,
      IPv4 fragments, padded UDP, expired entries, FIB misses, rate-limited allocations)
        └─ XDP_PASS / TC_ACT_OK ──▶ user-space rtci-turn::server::Server
```

Truncated or malformed `ChannelData` frames whose declared length exceeds the UDP datagram payload are dropped in the kernel (`XDP_DROP` / `TC_ACT_SHOT`) and counted under `OffloadStats::drop_malformed`.

## Kernel program architecture

The BPF program lives in [`rtci-turn-ebpf/bpf/turn_offload.c`](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/rtci-turn-ebpf/bpf/turn_offload.c) and exposes two entry points sharing three BPF maps:

| Map / Program    | Type / Section              | Purpose                                                                                                                                      |
| ---------------- | --------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `turn_xdp`       | `SEC("xdp")`                | Native (`XDP_FLAGS_DRV_MODE`) or generic (`XDP_FLAGS_SKB_MODE`) XDP ingress program using `bpf_xdp_adjust_head(ctx, ±4)`                     |
| `turn_tc`        | `SEC("classifier")`         | Linux TC `clsact` / TCX ingress program using `bpf_skb_adjust_room` + `bpf_l3_csum_replace` / `bpf_l4_csum_replace`                          |
| `CLIENT_TO_PEER` | `BPF_MAP_TYPE_HASH`         | Keyed by `(client_ip, server_ip, client_port, server_port, channel_num)` → `(relay_ip, peer_ip, relay_port, peer_port, expiry_ns, L2 hints)` |
| `PEER_TO_CLIENT` | `BPF_MAP_TYPE_HASH`         | Keyed by `(peer_ip, relay_ip, peer_port, relay_port)` → `(server_ip, client_ip, server_port, client_port, channel_num, expiry_ns, L2 hints)` |
| `OFFLOAD_STATS`  | `BPF_MAP_TYPE_PERCPU_ARRAY` | Lock-free per-CPU packet, byte, fallback, and drop counters (`OffloadStats`)                                                                 |

All `#[repr(C)]` ABI structs in `rtci_turn_ebpf::abi` store IPv4 addresses, UDP ports, and channel numbers in network byte order (`__be32` / `__be16`) with explicit zero-initialized padding fields and zero implicit padding bytes, so the kernel hot path performs lookups and header rewrites without byte-swapping and `aya::Pod` transmutation is sound.

### Route & neighbor resolution (`bpf_fib_lookup`)

For each matched packet, `resolve_l2` resolves the egress interface index and L2 MAC addresses:

1. If `TURN_FLAG_STATIC_L2` is set with a non-zero `out_ifindex`, the static MACs and interface index from the route entry are used directly (zero FIB lookup overhead).
2. Otherwise, it performs an ingress-perspective `bpf_fib_lookup(ctx, &fib, sizeof(fib), 0)` for multi-NIC forwarding when `net.ipv4.ip_forward=1`.
3. If forwarding is disabled (`BPF_FIB_LKUP_RET_FWD_DISABLED`), it automatically retries with `BPF_FIB_LOOKUP_OUTPUT` so single-NIC hairpin deployments work even with `net.ipv4.ip_forward=0`.
4. If the neighbor ARP entry is incomplete or no route exists, the packet falls back cleanly to user space (`XDP_PASS` / `TC_ACT_OK`) and increments `pass_fib`, triggering normal Linux ARP resolution.

### Incremental RFC 1624 checksums

Rewriting the 5-tuple and adding or removing the 4-byte `ChannelData` header updates both L3 and L4 checksums incrementally in O(1) time without walking the RTP/SRTP payload:

- **XDP (`turn_xdp`)**: uses `bpf_csum_diff` over only the modified fields (`tot_len`, `saddr`, `daddr` for IPv4; pseudo-header, UDP ports, UDP length, and the 4-byte `ChannelData` words for UDP), preserving `0x0000` when the incoming UDP checksum was zero (or when `TURN_FLAG_ZERO_UDP_CSUM` is set) and mapping computed `0x0000` to `0xFFFF` per RFC 768.
- **TC (`turn_tc`)**: uses `bpf_l3_csum_replace` and `bpf_l4_csum_replace` with `BPF_F_PSEUDO_HDR | BPF_F_MARK_MANGLED_0`.
- **Cross-platform reference**: `rtci_turn_ebpf::rewrite` provides a pure-Rust reference implementation of the exact RFC 1624 incremental checksum and packet rewrite logic on every OS for unit and property testing.

### Licensing and cross-platform safety

- **`rtci-turn` stays `#![forbid(unsafe_code)]`**: `rtci-turn-ebpf` is a separate crate; `rtci-turn` has zero dependency on eBPF or `unsafe`.
- **Zero impact off Linux**: `aya` and `libc` are compiled only under `#[cfg(target_os = "linux")]`. macOS, Windows, FreeBSD, iOS, Android, and WebAssembly compile a tiny stub where `TurnOffload::attach` returns `Err(OffloadError::UnsupportedPlatform)`.
- **Dual MIT/GPL BPF object**: the Rust crate is dual-licensed `MIT OR Apache-2.0`. `bpf/turn_offload.c` uses `SPDX-License-Identifier: MIT OR Apache-2.0 OR GPL-2.0-only` and declares `SEC("license") = "Dual MIT/GPL"` because the Linux kernel marks `bpf_fib_lookup` as a GPL-only helper in `net/core/filter.c`, while downstream Rust applications remain under `MIT OR Apache-2.0`.

## Building the BPF object and running `turn-server`

Compile `turn_offload.c` to a BPF ELF object on Linux with Clang:

```bash
clang -target bpf -O2 -g -Wall -Werror -Wframe-larger-than=448 \
  -I/usr/include/$(uname -m)-linux-gnu \
  -c rtci-turn-ebpf/bpf/turn_offload.c \
  -o rtci-turn-ebpf/bpf/turn_offload.o
```

Then run [`examples/turn-server`](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/examples/turn-server/turn-server.rs) with kernel offload enabled (requires `CAP_BPF` + `CAP_NET_ADMIN`, or `root`):

```bash
sudo cargo run --release --example turn-server -- \
  --listening-ip 10.0.0.1 \
  --relay-ip 10.0.1.1 \
  --realm example.org \
  --user alice:secret \
  --offload auto \
  --offload-iface eth0 \
  --offload-bpf rtci-turn-ebpf/bpf/turn_offload.o
```

Supported `--offload` modes (`OffloadEngine`):

| Mode             | Variant                     | Behaviour                                                                              |
| ---------------- | --------------------------- | -------------------------------------------------------------------------------------- |
| `none` (default) | `OffloadEngine::None`       | Pure user-space relaying in `rtci-turn`                                                |
| `auto`           | `OffloadEngine::Auto`       | Tries `XdpNative` first, falls back to `Tc` ingress if the NIC driver lacks native XDP |
| `xdp`            | `OffloadEngine::XdpNative`  | Native driver XDP (`XDP_FLAGS_DRV_MODE`)                                               |
| `xdp-generic`    | `OffloadEngine::XdpGeneric` | Generic SKB-mode XDP (`XDP_FLAGS_SKB_MODE`, works on `veth` / virtual NICs)            |
| `tc`             | `OffloadEngine::Tc`         | Linux Traffic Control `clsact` / TCX ingress (`BPF_PROG_TYPE_SCHED_CLS`)               |

When `bpf_elf_path` is `None`, `TurnOffload::attach` searches `RTCI_TURN_EBPF_ELF`, `./turn_offload.o`, `rtci-turn-ebpf/bpf/turn_offload.o`, `/usr/lib/rtci/turn_offload.o`, and `/usr/local/lib/rtci/turn_offload.o`.

## Embedding `TurnOffload` with `rtci-turn`

Add `rtci-turn-ebpf` alongside `rtci-turn`:

```toml
[dependencies]
rtci-turn = "{{rtci.version}}"
rtci-turn-ebpf = "{{rtci.version}}"
```

Attach the offload engine at server startup, install bidirectional routes when `rtci_turn::server::Server::channel_route` reports an active UDP channel binding, refresh expiry timestamps on `Refresh` / `ChannelBind` / `CreatePermission`, and remove routes on `ServerEvent::AllocationDeleted`:

```rust
use std::net::SocketAddrV4;
use std::time::Duration;
use rtci_turn_ebpf::{
    ChannelOffloadRoute, OffloadConfig, OffloadEngine, TURN_OFFLOAD_MAX_ENTRIES,
    TurnOffload, expiry_after,
};

let offload = TurnOffload::attach(OffloadConfig {
    engine: OffloadEngine::Auto,
    interfaces: vec!["eth0".to_owned()],
    bpf_elf_path: Some("rtci-turn-ebpf/bpf/turn_offload.o".into()),
    max_entries: TURN_OFFLOAD_MAX_ENTRIES,
})?;

// Install a bidirectional route after ChannelBind succeeds (IPv4 UDP):
let route = ChannelOffloadRoute::new(
    client_v4,
    server_v4,
    relay_v4,
    peer_v4,
    0x4000, // RFC 8656 channel number in 0x4000..=0x7FFF
    expiry_after(Duration::from_secs(600)),
);
offload.upsert_channel_route(route)?;

// Refresh all channels on an allocation after a TURN Refresh:
offload.refresh_allocation_expiry(client_v4, server_v4, expiry_after(Duration::from_secs(600)))?;

// Tear down all routes for an allocation on ServerEvent::AllocationDeleted:
offload.remove_allocation(client_v4, server_v4)?;
```

Dropping `TurnOffload` cleanly detaches all XDP/TC links and closes the map file descriptors so traffic reverts seamlessly to user space.

## Per-CPU metrics

Call `offload.stats()` to aggregate lock-free per-CPU counters from `OFFLOAD_STATS` into an `OffloadStats` struct:

| Counter                     | Meaning                                                                                   |
| --------------------------- | ----------------------------------------------------------------------------------------- |
| `c2p_packets` / `c2p_bytes` | Client → peer `ChannelData` packets and inner payload bytes offloaded in kernel           |
| `p2c_packets` / `p2c_bytes` | Peer → client packets wrapped in `ChannelData` and offloaded in kernel                    |
| `pass_control`              | STUN control messages, padded UDP `ChannelData`, or oversize packets passed to user space |
| `pass_miss`                 | Unmatched UDP datagrams passed to user space                                              |
| `pass_expired`              | Matched routes whose `expiry_ns` elapsed, passed to user space for cleanup                |
| `pass_fib`                  | Matched routes where `bpf_fib_lookup` returned no route or incomplete ARP neighbor        |
| `drop_malformed`            | Truncated `ChannelData` packets dropped in kernel                                         |

## Security and expiry guarantees

- **Monotonic kernel expiry**: every route carries `expiry_ns` computed from `CLOCK_MONOTONIC` (`expiry_after(ttl)` matching kernel `bpf_ktime_get_ns()`). The kernel checks `bpf_ktime_get_ns() > expiry_ns` on every packet before forwarding; even if the user-space control plane stalls, an expired channel stops offloading on the exact nanosecond its permission, channel, or allocation expires.
- **Channel & address validation**: `ChannelOffloadRoute::to_abi` rejects channel numbers outside `0x4000..=0x7FFF` (`OffloadError::InvalidChannel`), unspecified IPv4 addresses (`0.0.0.0`), and zero UDP ports (`OffloadError::InvalidRoute`) before touching BPF maps.
- **Bandwidth quota preservation**: when `rtci-turn` has a per-allocation `max_bps` cap configured, `examples/turn-server` intentionally skips kernel offload for that server so the user-space token bucket enforces `max_bps` accurately.

## Verified multi-core Linux netns benchmarks

Measured on a 4-vCPU Linux x86_64 runner (`client_ns ↔ turn_ns ↔ peer_ns` multi-queue `veth`, bidirectional `echo` saturation, [Run `50120593691`](https://github.com/rtci-dev/rtci/actions/runs/50120593691)) via `bench/run-turn-ebpf-bench.sh`:

| Frame (B) | Allocs |      Userspace `rtci-turn` |          TC eBPF (`proc = 0.00 CPU`) | XDP (`xdp-generic`, `proc = 0.00 CPU`) |
| --------: | -----: | -------------------------: | -----------------------------------: | -------------------------------------: |
|    **64** |      1 |                0.0874 Mpps |              0.2072 Mpps (**2.37×**) |            **0.6080 Mpps** (**6.96×**) |
|    **64** |     16 |                0.0544 Mpps |             0.5805 Mpps (**10.67×**) |           **0.6874 Mpps** (**12.64×**) |
|    **64** |    128 |    0.0019 Mpps _(softirq)_ |               0.5111 Mpps (**264×**) |             **0.5291 Mpps** (**273×**) |
| **1,024** |     16 | 0.0802 Mpps (0.655 Gbit/s) | **0.5891 Mpps (4.82 Gbit/s, 7.35×)** |       0.5669 Mpps (4.64 Gbit/s, 7.07×) |
| **1,024** |    128 | 0.1039 Mpps (0.850 Gbit/s) | **0.5221 Mpps (4.27 Gbit/s, 5.02×)** |       0.4760 Mpps (3.89 Gbit/s, 4.58×) |

All offloaded cells recorded `0.00` user-space TURN process CPUs, `0` FIB fallbacks (`pass_fib = 0`), and `0` malformed drops. See [Benchmarks](/docs/benchmarks) for full stack comparisons.

## Related pages

- [TURN server](/docs/turn-server) — deploying `rtci-turn` and its coturn-compatible hardening options.
- [`rtci-turn-ebpf` API reference](/docs/api/rtci-turn-ebpf) and [`rtci-turn` API reference](/docs/api/rtci-turn).
