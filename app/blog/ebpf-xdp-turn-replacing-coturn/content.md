---
title: Replacing coturn in Pure Rust (+37% Faster) and Offloading TURN to Native Linux XDP at 4.82 Gbps
slug: ebpf-xdp-turn-replacing-coturn
---

If you operate WebRTC infrastructure at scale, `coturn` is probably the quietest piece of C + OpenSSL sitting directly on the public internet in your fleet.

It works, everybody knows `turnserver.conf`, and `use-auth-secret` HMAC-SHA1 REST credentials are effectively the industry standard. It also carries a familiar set of operational headaches:

- A large C codebase linked against OpenSSL parsing untrusted UDP/TCP/TLS datagrams from anyone on the internet.
- High per-allocation RAM (~22 KiB/allocation) and ~1.18 Gbps userspace ceiling on a 4-vCPU box.
- SSRF footguns unless you hand-maintain a long list of `denied-peer-ip` rules — and even then, `coturn` ships no default NAT64 (`64:ff9b::/96`) or 6to4 (`2002::/16`) unwrapping rules.
- Painful rolling deploys: `SIGTERM` drops active calls instead of gracefully draining new allocations, and TLS cert rotation requires restarts or `SIGUSR2` gymnastics.

We built [`rtci-turn`](https://github.com/rtci-dev/rtci/blob/master/docs/turn-server.md) and [`rtci-turn-ebpf`](https://github.com/rtci-dev/rtci/blob/master/rtci-turn-ebpf/README.md) (`rtci v{{rtci.version}}`) as a drop-in `coturn` replacement — same `turnserver.conf`, same `use-auth-secret` REST credentials, zero client changes — with two layers:

1. **A `#![forbid(unsafe_code)]` pure-Rust userspace TURN/STUN server (`rtci-turn`)** that beats `coturn` by **+37% on saturated TURN-UDP** (`1,621.9` vs `1,185.1 Mbit/s`) while using **10.1× less RAM** (`2.17 KiB/alloc` vs `21.97 KiB/alloc`) and zero OpenSSL.
2. **An optional Linux eBPF XDP / TC kernel fast path (`rtci-turn-ebpf`)** that offloads established RFC 8656 `ChannelData` packet relaying into the kernel — including **in-kernel per-route byte accounting (`ROUTE_STATS`)**, **64-bit token-bucket `max_bps` policing (`RATE_LIMITS`)**, and **IPv6 offload** verified under least-privilege `CAP_BPF` (without `CAP_SYS_ADMIN`) — reaching **4.82 Gbit/s / 0.687 Mpps at `0.00` userspace CPU**, with its RFC 1624 incremental IPv4 and IPv6 UDP checksum math machine-checked in Lean 4 (`bv_decide`).

Here is how both layers work, what we measured head-to-head against `coturn`, the real Linux BPF verifier edge case we caught on live production canary nodes, and how to migrate an existing `coturn` deployment in one command.

---

## 1. Userspace `rtci-turn` vs `coturn`: Exact Numbers

Everything below was measured on the same 4-vCPU `ubuntu-latest` Linux runner (GitHub Actions [Run `49331300749`](https://github.com/rtci-dev/rtci/actions/runs/49331300749), 1,200 B RFC 8656 `ChannelData` payloads, reproducible via `.github/workflows/bench-ecosystem.yml`):

| Scenario                                    |               `rtci-turn` (Pure Rust) |            `coturn` (C + OpenSSL) | Delta                          |
| ------------------------------------------- | ------------------------------------: | --------------------------------: | ------------------------------ |
| **TURN-UDP saturated**                      | **1,621.9 Mbit/s** (`0.855 CPU/Gbit`) | 1,185.1 Mbit/s (`0.983 CPU/Gbit`) | **+37% faster, -15% CPU/Gbit** |
| **TURN-TLS (`turns:`) saturated**           |      **905.8 Mbit/s** (`p99 41.5 ms`) |      807.5 Mbit/s (`p99 42.1 ms`) | **+12% faster, zero OpenSSL**  |
| **1,000 concurrent allocations setup**      |             **79.4 ms** (`1000/1000`) |            103.0 ms (`1000/1000`) | **30% faster bring-up**        |
| **Memory per allocation (at 1,000 allocs)** |                  **2.17 KiB / alloc** |                 21.97 KiB / alloc | **10.1× less RAM**             |

_(On unencrypted `TURN-TCP`, `coturn` still leads at `1,320.3` vs `897.0 Mbit/s` because of its C event-loop TCP path; on real WebRTC deployments, clients overwhelmingly use UDP or `turns:` TLS on 443/5349.)_

Why was `rtci-turn` able to take a 10× RAM reduction and +37% UDP speedup without `unsafe` in the protocol crate?

- **Sans-I/O protocol core (`#![forbid(unsafe_code)]`):** `rtci_turn::server::Server` opens no sockets and reads no wall clock. Allocations live in flat indexed maps (`O(1)` lookup on `FastRoutes` instead of linear scans), paired with `SO_REUSEPORT` multi-worker UDP sockets in the Tokio driver (`examples/turn-server`).
- **Stateless HMAC-SHA256 nonces:** Nonces encode `expiry || HMAC-SHA256(nonce_key, expiry || client_5tuple)` compared in constant time — zero server-side nonce table to bloat under UDP floods, and no cross-client nonce replay.

---

## 2. Production Hardening `coturn` Doesn't Give You by Default

### Pure-Rust `turns:` TLS 1.3 Hot-Reload (Zero OpenSSL)

`rtci_turn::server::tls` uses `tokio-rustls` with TLS 1.3 + post-quantum hybrid key exchange (`X25519MLKEM768` / `SecP384r1MLKEM1024`), ALPN `stun.turn` (plus Port-443 `AlpnDemux` sharing `443` with `h2`/`http/1.1`), and multi-port listeners (`5349` + `443`). Certificates sit behind a wait-free `ArcSwap` (`ReloadableCertResolver`) that hot-reloads on PEM `mtime` changes (`--cert-reload-interval 300`) or Unix `SIGHUP` **without dropping a single active allocation**.

### UDP 401 Anti-Amplification & Formally Proved SSRF Defense

Unauthenticated UDP STUN `Allocate` requests receive a `401 Unauthorized` challenge (~6× larger than a minimal request). `rtci-turn` enforces a per-source token bucket keyed on **IPv4 `/32`** and **IPv6 `/64`** prefixes (`TurnSecurity.lean` proves `prefixKeyOf_v6_ignores_host64` and `unauth_amplification_bounded`), stopping IPv6 `/64` source-address cycling from bypassing rate limits.

For SSRF protection, `PeerPolicy` blocks loopback, RFC 1918, CGNAT (`100.64/10`), link-local / cloud metadata (`169.254/16`, `fe80::/10`), multicast, broadcast, and special-purpose IPv6 ranges **by default** — and explicitly unwraps IPv4-mapped (`::ffff:0:0/96`), **NAT64 (`64:ff9b::/96`)**, and **6to4 (`2002::/16`)** addresses before applying IPv4 deny rules (proved in `TurnSecurity.lean::ssrf_all_three_embeddings_blocked` and cross-checked against Rust via `rtci-oracle`).

### Graceful Zero-Drop Drain (`300 ALTERNATE-SERVER`) & Prometheus `/metrics`

Before rebooting a node or rolling a Kubernetes DaemonSet pod:

```bash
# Enter drain mode: active relays stay alive, new Allocate requests get 300 Try Alternate / 503
curl -fsS -X POST http://127.0.0.1:9100/admin/drain

# Watch active allocations reach 0 via Prometheus /metrics
curl -fsS http://127.0.0.1:9100/metrics | grep -E '^(rtci_turn_active_allocations|rtci_turn_draining) '
```

Combine with `--alternate-server 203.0.113.11:3478 --drain-timeout 2700` (already wired into the `preStop` hook of our Helm chart in `deploy/helm/rtci-turn/`) and zero calls drop during upgrades.

---

## 3. Offloading `ChannelData` to Linux XDP & TC (`rtci-turn-ebpf`)

Once a TURN client authenticates, allocates a relay port, and binds a channel (`0x4000..=0x7FFF`), 99%+ of the packets on a media call are not STUN control messages — they are steady-state RFC 8656 `ChannelData` UDP datagrams:

- **Client → Peer:** strip the 4-byte `ChannelData` header (`channel_num || len`), rewrite L2/L3/L4 addresses/ports from `(client → server)` to `(relay → peer)`, decrement IP & UDP lengths by 4, incrementally update checksums, and forward.
- **Peer → Client:** prepend the 4-byte `ChannelData` header, rewrite `(peer → relay)` to `(server → client)`, increment IP & UDP lengths by 4, incrementally update checksums, and forward.

There is zero reason for those packets to cross the kernel/userspace boundary, allocate an `sk_buff`, traverse sockets, and wake Tokio tasks.

### Architecture: Control Plane in Rust, Data Plane & Metering in Kernel BPF

`rtci-turn-ebpf` keeps **all** control plane logic in `#![forbid(unsafe_code)]` userspace `rtci-turn`:

- STUN `Allocate`, `Refresh`, `CreatePermission`, `ChannelBind`, credentials, quotas, SSRF policy, TCP/TLS, fragmented packets, expired routes, and FIB misses always return `XDP_PASS` / `TC_ACT_OK` to userspace.
- When `rtci-turn` creates or refreshes a bound channel (`Server::channel_route_policed`), the driver mirrors the route into BPF maps via `aya`:
  - `CLIENT_TO_PEER` / `PEER_TO_CLIENT` (plus `CLIENT_TO_PEER_V6` / `PEER_TO_CLIENT_V6` for IPv6) with monotonic `expiry_ns`.
  - `ROUTE_STATS` (`BPF_MAP_TYPE_PERCPU_HASH`) for lock-free per-route `c2p_bytes`, `p2c_bytes`, `policer_drops`, and `last_seen_ns` (giving multi-tenant clouds exact per-project byte billing and accurate idle eviction without leaving the kernel).
  - `RATE_LIMITS` (`BPF_MAP_TYPE_HASH` with `bpf_spin_lock`) running a 64-bit overflow-free integer token bucket enforcing per-route `max_bps` and `burst_bytes` directly inside `turn_xdp` (`XDP_DROP`) and `turn_tc` (`TC_ACT_SHOT`).
- In `bpf/turn_offload.c`, `turn_xdp` (and `turn_tc` fallback via `--offload auto`) uses `bpf_xdp_adjust_head(+4 / -4)` (or `bpf_skb_adjust_room`), `bpf_fib_lookup` for dynamic L3 route + neighbor MAC resolution, and `bpf_redirect` / `XDP_TX` to forward packets directly on the NIC RX softirq.
- On Linux, `rtci-turn-ebpf` hits **4.82 Gbit/s / 0.687 Mpps at `0.00` userspace `turn-server` CPU** — leaving the userspace binary idle for STUN control plane traffic.
- Licensing stays clean for commercial adopters: the Rust crate is `MIT OR Apache-2.0`, and `bpf/turn_offload.c` is dual-licensed `SPDX-License-Identifier: MIT OR Apache-2.0 OR GPL-2.0-only` (`SEC("license") = "Dual MIT/GPL"`, required by Linux's verifier for `bpf_fib_lookup`).

### The Real-World `CAP_BPF` Spectre v1 Verifier Catch

When we rolled `v1.6.0`'s new `ROUTE_STATS` map out to our least-privilege production containers (`--cap-drop=ALL --cap-add=BPF --cap-add=NET_ADMIN`, **no `CAP_SYS_ADMIN`**), Linux's BPF verifier caught something `sudo bpftool prog loadall` (root) hadn't flagged:

```text
1103: (bf) r3 = r0
1104: (0f) r3 += r1
R3 tried to add from different maps, paths or scalars, pointer arithmetic with it prohibited for !root
```

Why? Under `CAP_BPF` without `CAP_SYS_ADMIN`, Linux enables **Spectre v1 pointer-arithmetic hardening** (`bypass_spec_v1 == false`). LLVM's `SimplifyCFG` had merged our `if (kind == C2P) rs->c2p_packets++ else if (kind == P2C) rs->p2c_packets++` branches into a single variable-offset pointer addition `r3 = rs + offset`.

The fix was splitting `record_route_event` into three dedicated `TURN_NOINLINE` helpers (`record_route_c2p`, `record_route_p2c`, `record_route_drop`) that only ever touch compile-time constant struct offsets — verified cleanly under `capsh --drop=cap_sys_admin` on Linux 6.8.

### Live Production Trans-Atlantic Soak Results (`v{{rtci.version}}`)

We validated the live metered XDP stack end-to-end over the public internet between our production Kansas City (`turn-us`, `ens6` native XDP) and Helsinki (`turn-eu`, `eth0` native XDP) edge nodes with a `7,500,000 B/s` (`60.0 Mbps`) per-allocation `max_bps` cap:

| Live Trans-Atlantic Test (`turn-us` ↔ `turn-eu`, Least-Privilege `CAP_BPF`) | Measured Result                                                                                                          |
| --------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **Under-cap XDP echo (`600 × 1,200 B`)**                                    | **600 / 600 echoed (`0%` loss)**, `ebpf_p2c_bytes = 720,000 B` (exact to the byte)                                       |
| **In-kernel `RATE_LIMITS` burst (`96.0 Mbps` offered vs `60.0 Mbps` cap)**  | **Delivered `60.19 Mbps`** (within `0.3%` of exact cap); **`10,194` pkts / `13.54 MB`** dropped at `ens6` via `XDP_DROP` |
| **Native XDP offload & per-route billing ratio**                            | **`99.93%`** offloaded on `turn-us` (`24,180,600 / 24,197,860 B`), **`99.70%`** on `turn-eu`                             |
| **40-cycle allocation churn + TURNS TLS 1.3 (`:5349`)**                     | `0` leaked routes/allocations, flat RSS (`62.07 → 62.20 MiB`), `<0.2%` CPU                                               |

### Machine-Checked RFC 1624 Incremental Checksums (IPv4 & IPv6)

Incremental UDP checksum updates in eBPF are notoriously easy to get subtly wrong — especially around RFC 768's zero-checksum rule (`0x0000` means "no checksum" in IPv4, whereas `0xFFFF` is valid, and IPv6 RFC 8200 forbids zero UDP checksums) and endianness across 32-bit `csum_diff` folds.

Rather than trusting hand-checked test vectors alone, `formal/lean/RtciFormal/TurnEbpf.lean` models our exact `csum_fold_16`, `csum_partial_words`, and `csum_diff_be32` logic and proves **bit-exact equivalence** to full RFC 791 / 768 / 8200 recomputation using Lean 4's `bv_decide` SAT bit-blaster across **both IPv4 and IPv6**:

- `incrementalIpCsum_eq_full` — IPv4 header incremental checksum equals full RFC 791 recomputation over arbitrary old/new `tot_len`, `saddr`, `daddr`, and unchanged header words.
- `incrementalUdpCsum_eq_full` & `ipv6_udp_csum_incremental_eq_full` — incremental UDP checksum equals full RFC 768 / RFC 8200 recomputation across arbitrary endpoints, ports, dual pseudo-header + UDP lengths, and 4-byte `ChannelData` headers.
- `incrementalUdpCsum_zero_preserved`, `incrementalUdpCsum_never_zero_when_nonzero`, & `incrementalUdpIpv6Csum_never_zero` — guarantees zero checksums are never accidentally forged on IPv4 or emitted on IPv6.
- `ipv6_channeldata_length_conserved` — exact `-4` / `+4` length round-trip conservation without overflow/underflow.

Every theorem is audited (`0 sorry`, `0` custom axioms) and cross-checked against `rtci-turn-ebpf/src/rewrite.rs` via `rtci-oracle` on every CI push, alongside a libFuzzer target (`rewrite_v4_v6`) and a 3-netns `veth` Linux CI verifier (`bpftool prog loadall` + `scripts/test-turn-ebpf-netns.py`).

---

## 4. Migrate from `coturn` in One Command

Your existing `turnserver.conf` and `use-auth-secret` REST credential generator work out of the box.

### Option A: Single-Command Docker (`ghcr.io/rtci-dev/rtci-turn:latest`)

```bash
docker run -d --name rtci-turn \
  --network host \
  --read-only --cap-drop ALL --security-opt no-new-privileges:true \
  -e RTCI_TURN_STATIC_AUTH_SECRET="$(openssl rand -hex 32)" \
  -v /etc/rtci-turn/turnserver.conf:/etc/rtci-turn/turnserver.conf:ro \
  -v /etc/letsencrypt:/etc/letsencrypt:ro \
  ghcr.io/rtci-dev/rtci-turn:latest \
  --config /etc/rtci-turn/turnserver.conf \
  --metrics-addr 127.0.0.1:9100 \
  --cert-reload-interval 300
```

_(Need `443/tcp`? Add `--cap-add NET_BIND_SERVICE`. Want Compose? `deploy/rtci-turn/docker-compose.yml` is ready to copy.)_

### Option B: Bare-Metal Linux with Native XDP / TC Kernel Offload

```bash
# Compile the BPF object (Linux)
clang -target bpf -O2 -g -Wall -Werror -Wframe-larger-than=448 \
  -I/usr/include/$(uname -m)-linux-gnu \
  -c rtci-turn-ebpf/bpf/turn_offload.c \
  -o rtci-turn-ebpf/bpf/turn_offload.o

# Run with automatic native XDP -> TC ingress fallback (least-privilege CAP_BPF + CAP_NET_ADMIN)
rtci-turn \
  --config /etc/rtci-turn/turnserver.conf \
  --offload auto \
  --offload-iface eth0 \
  --offload-bpf rtci-turn-ebpf/bpf/turn_offload.o \
  --metrics-addr 127.0.0.1:9100 \
  --alternate-server 203.0.113.11:3478 \
  --drain-timeout 2700
```

### Reproduce the Multi-Core eBPF Benchmark Locally on Linux

```bash
# Reproducible 3-netns multi-queue veth sweep (64 B & 1024 B frames, 1..128 allocs, JSON + Markdown)
sudo bench/run-turn-ebpf-bench.sh --json turn-ebpf.json --md turn-ebpf.md

# Or against a real 10G/40G NIC with native driver XDP and pinned relay CPUs:
sudo bench/run-turn-ebpf-bench.sh \
  --iface eth0 --iface eth1 --xdp-mode native \
  --server-ip 10.10.0.1 --relay-ip 10.20.0.1 \
  --client-ip 10.10.0.2 --peer-ip 10.20.0.2 \
  --relay-cpus 0,1,2,3 \
  --json turn-ebpf-nic.json --md turn-ebpf-nic.md
```

Production deployment kits (Kubernetes Helm chart with `preStop` drain, Terraform edge module with `nf_conntrack NOTRACK` + 32 MiB socket sysctls, and hardened `systemd` units) live under [`deploy/`](https://github.com/rtci-dev/rtci/tree/master/deploy), and the full flag-by-flag `coturn` compatibility matrix is in [`docs/migrations/from-coturn.md`](https://github.com/rtci-dev/rtci/blob/master/docs/migrations/from-coturn.md).
