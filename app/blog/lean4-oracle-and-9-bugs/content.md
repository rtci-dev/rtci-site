---
title: 193 Lean 4 Theorems + a Differential Oracle on a Rust WebRTC Stack (and the 9 Bugs Our Audit & Fuzzer Actually Caught)
slug: lean4-oracle-and-9-bugs
---

Formal verification posts usually end in one of two ways: a clean mathematical proof of a toy model that quietly drifted away from production code six months ago, or a 40-page paper nobody outside a PhD lab can rerun.

While hardening [`rtci`](https://github.com/rtci-dev/rtci) (our pure-Rust, sans-I/O WebRTC stack, 31 crates, `v{{rtci.version}}`) ahead of an independent external security audit, we hit a sharper engineering question:

> **When you have both Rust's type system and a Lean 4 proof suite, what belongs in Rust enums, what belongs in Lean 4, and what stops the proofs from lying about the code?**

The short answer we landed on — and validated by actually catching **9 live bugs** across our `v1.5.0` codebase in a single audit pass — is a three-layer rule:

1. **Rust data-carrying `enum`s / typestates come first** for every _local structural contradiction_ inside a struct.
2. **Lean 4 + a compiled differential oracle (`rtci-oracle`)** handles _relational, modular-arithmetic, and temporal invariants_ that Rust's type system cannot express — and cross-checks production Rust directly on 150,000+ randomized & boundary operations per CI run.
3. **libFuzzer + ASan/TSan/Miri + Kani** hammer the real wire parsers and unsafe edges that abstract logic models never touch.

This post walks through why that division matters, shows the **9 concrete bugs** (8 contradictory-state bugs `B1`–`B8` plus an IPv4 `u16` underflow panic in our eBPF packet rewriter caught in the fuzzer's first 60 seconds), and gives you the exact commands to reproduce every proof and test locally in ~15 seconds.

---

## 1. Why Lean 4 Alone Wasn't Enough (and Why Rust Enums Come First)

A classic trap when adding formal verification to an existing systems codebase is proving theorems about a clean Lean 4 state machine while the production Rust struct still looks like this:

```rust
struct Recorder {
    active: Option<Segment>,
    finalized: bool,
    redacting: bool,
    redaction_gap_pending: bool,
}
```

Four fields, sixteen combinations, and only three of them are legal (`Active`, `Redacting`, `Finalized`). You can prove 50 Lean theorems over a clean three-state inductive type and **still ship a live bug in Rust** because `pause_redaction()` forgot to check `if self.finalized { return; }`.

That is not a theorem-proving problem. That is a representation problem.

Once you collapse those fields into a data-carrying internal Rust `enum`:

```rust
enum RecorderPhase<M> {
    Active { segment: M, gap_pending: bool },
    Redacting { segment: M },
    Finalized,
}
```

- `finalized && redacting` is **literally unrepresentable**.
- There is **zero runtime overhead** and **zero model-vs-code drift**.
- Better yet, every Lean 4 model you write _on top_ of the crate gets smaller and cleaner because local state-explosion disappears before it ever reaches the prover.

So what _does_ belong in Lean 4? The properties Rust's borrow checker and enum exhaustiveness cannot prove:

- **Modular & bit-exact wraparound arithmetic:** RFC 1982 32-bit/16-bit SCTP serial numbers (`sna32lt` transitivity over the full `2^32 × 2^32` domain), 48-bit SRTP ROC forward/backward wraparound (`0xFFFF → 0x0000` and `0x0000 → 0xFFFF`), 32-bit RTP clock unwrapping, and RFC 1624 incremental IPv4/IPv6 UDP one's-complement checksum equivalence (`bv_decide` bit-blasted via SAT inside Lean 4's kernel).
- **Unbounded trace & temporal invariants:** "Across _any_ arbitrarily long sequence of send/receive/rekey/timeout events, `SentIndexes` never hands out `.new` twice for the same SRTP index", "DTLS 1.3 never exports SRTP keys or emits application data before `Certificate` fingerprint + `CertificateVerify` + `Finished` MAC", "RFC 7675 consent expiry permanently revokes the 5-tuple after 30 s", "ICE role-conflict resolves in 1 RTT without livelock for any distinct 64-bit tie-breakers".
- **Cross-entity relational invariants:** Multi-region SFU split-horizon loop freedom (`HopPath` `Nodup` across arbitrary topologies), multi-tenant room isolation (no cross-`(tenant, room)` media, PLI, or DataChannel leak), and TURN SSRF blocking across IPv4, IPv6, IPv4-mapped (`::ffff:0:0/96`), NAT64 (`64:ff9b::/96`), and 6to4 (`2002::/16`) embeddings.

---

## 2. How `rtci-oracle` Prevents Proof-to-Code Drift

Writing Lean 4 proofs in `formal/lean/RtciFormal/` without coupling them to Rust is half a bridge. In `v1.5.0`, we actually caught ourselves on this exact mistake: we had added 5 new Lean modules (47 theorems) without wiring them into `Main.lean` yet.

In `v1.5.1`, we wired **all 17/17 Lean 4 modules (193 headline theorems, 0 `sorry`, 0 custom axioms, zero Mathlib)** into a compiled native executable, **`rtci-oracle`**, built directly from the verified Lean definitions.

Because `formal/lean` depends only on pure Lean 4 core (`leanprover/lean4:v4.20.0`, no Mathlib), a cold build of all 17 modules, the 193-theorem `#print axioms` audit, and the native `rtci-oracle` binary finishes in **~15 seconds**.

Then **12 Rust crates** spawn `rtci-oracle` inside `cargo test` (`lean_oracle_test.rs`) and feed identical inputs — boundary cases plus 10,000+ deterministic randomized multi-step operations per crate — to both the production Rust code and the verified Lean executable, asserting bit-for-bit agreement on every step:

| Lean 4 Module                               | Rust Crate                                 | Headline Invariants Proved & Oracle-Checked                                                                                                                                  |
| ------------------------------------------- | ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Srtp.lean`                                 | `rtci-srtp`                                | `PackedSentSlot` bit-packing (`bv_decide`), `SentIndexes.no_nonce_reuse`, ROC wraparound & `u32::MAX` overflow, `2^48` / `2^31` key ceilings                                 |
| `Sframe.lean` + `SframeSender.lean`         | `rtci-sframe`                              | RFC 9605 canonical non-malleable `1..=17` B header round-trip, `ReplayWindow.no_replay_ever`, sender monotonicity & ratchet uniqueness                                       |
| `Dtls.lean` + `DtlsFlight.lean`             | `rtci-dtls`                                | 12-state DTLS 1.3 auth gate, epoch monotonicity, cross-epoch traffic-key separation, F-2 `KeyUpdateUnderOldKeys` rejection, flight termination & bounded fragment reassembly |
| `Ice.lean` + `IcePacing.lean`               | `rtci-ice`                                 | 1-RTT role-conflict resolution, tie-breaker antisymmetry, 30s RFC 7675 consent revocation, bounded triggered-check queue, restart generation isolation                       |
| `Sctp.lean`                                 | `rtci-sctp`                                | Full `2^32 × 2^32` RFC 1982 `sna32*`/`sna16lt` proofs (`bv_decide`), SACK gap-ack validity, flight-size conservation                                                         |
| `TurnEbpf.lean`                             | `rtci-turn-ebpf`                           | RFC 1624 incremental IPv4 & IPv6 UDP checksum equivalence to full RFC 791/768/8200 recomputation (`bv_decide`), ChannelData `-4`/`+4` conservation                           |
| `TurnSecurity.lean`                         | `rtci-turn`                                | SSRF blocking across IPv4, IPv6, IPv4-mapped, NAT64 & 6to4; drain rejects allocations; `/32` & `/64` 401 amplification bound                                                 |
| `SfuIsolation.lean` + `SfuFederation.lean`  | `rtci-sfu`                                 | Zero cross-`(tenant, room)` media/PLI/DC leaks, Dynacast paused-layer blocking, split-horizon loop-free multi-hop routing                                                    |
| `Jsep.lean` + `TraceMonitor.lean`           | `rtci`                                     | Exhaustive 288-cell JSEP matrix + end-to-end `RTCPeerConnection ↔ RTCPeerConnection` live session trace conformance (`rtci-oracle trace-check`)                              |
| `RtpSync.lean`, `Moq.lean`, `Terminal.lean` | `rtci-record`, `rtci-moq`, `rtci-terminal` | 32-bit RTP clock wraparound & clamping, RFC 9000 varint round-trip + bounded `GroupCache`, RFC 9266 DTLS-bound `TrustGate` step-up & `SurfaceManager` ownership              |

And `TraceMonitor.lean` closes the end-to-end loop: `tests/lean_trace_conformance_rtc2rtc.rs` runs **real** `RTCPeerConnection` pairs (clean sessions, ICE restarts, and impaired links with 5% loss / 45% reordering / 4% duplication across consent expiry and SRTP ROC wraparound), records every state transition, and validates the live session trace through `rtci-oracle trace-check` — plus 6 negative tests verifying the monitor rejects adversarial violations (media before DTLS, SRTP nonce reuse, DTLS/SFrame replay, post-close transitions).

---

## 3. The 9 Real Bugs Our Audit & Fuzzer Caught

Theory is cheap. Here are the **9 live bugs** this exact methodology found in `rtci v1.5.0` and fixed in `v1.5.1` (`#231`, `#233`, `#234`), all reachable through public APIs:

### Bugs `B1`–`B8`: Contradictory Flag-Soup States (Fixed by Data-Carrying Rust Enums)

- **`B1` — Post-finalization PCI-DSS audit log corruption (`rtci-record/src/recorder.rs`):**
  `Recorder` and `StreamingRecorder` tracked `finalized: bool`, `redacting: bool`, and `active: Option<Segment>` as separate fields. Calling `pause_redaction()` or `resume_redaction()` _after_ `finish()` never checked `self.finalized` — it flipped `redacting = true` and appended redaction entries **after `RecordingFinalized`** in the SHA-256 hash-chained `ComplianceAuditLog`. Separately, an error in `maybe_rotate()` after `self.active.take()` left `finalized == false && active == None` permanently.
  _Fix:_ `enum RecorderPhase<M> { Active { segment, gap_pending }, Redacting { segment }, Finalized }`, allocating the next muxer before swapping segments.

- **`B2` — SIP dialog resurrection & premature `ACK` (`rtci-sdp/src/sip.rs`):**
  `SipCallSession::handle_response()` accepted `200 OK` even when `To;tag=` was missing (`remote_tag == None`) and didn't guard `role == Uac` or current state — so a late `200 OK` could revive a `Terminated` session. On the UAS side, `accept_invite()` left `state == Ringing`, allowing an inbound `ACK` _before_ `accept_invite()` to enter `Established` without ever sending `200 OK`.
  _Fix:_ Role-specific `UacPhase` / `UasPhase` enums where `ConfirmedDialog` owns a non-optional `(call_id, remote_uri, remote_tag)` and `Terminated` is strictly absorbing.

- **`B3` — Pre-publish RTMP media injection (`rtci-ingest/src/rtmp.rs`):**
  `RtmpIngest::dispatch_message()` handled `MSG_VIDEO` and `MSG_AUDIO` without checking `state == Publishing`. A remote peer completing only the C0/C1/C2 handshake could inject FLV video/audio and emit `TrackDiscovered` + `RtpPacket` while `stream_key == None`.
  _Fix:_ Moved `app`, `stream_key`, and `FlvMediaState` inside `RtmpPhase::Publishing`. Media packets literally have no demuxer to touch until publish succeeds.

- **`B4` — Non-transactional SRT handshake side effects (`rtci-ingest/src/srt.rs`):**
  While parsing SRT Conclusion handshake extensions, if `SRT_CMD_SID` appeared before a malformed or missing `SRT_CMD_KMREQ` crypto block, `SrtIngest` mutated `self.stream_id` and queued `IngestEvent::StreamPublished` _before_ returning `Err(SrtHandshakeRejected)`.
  _Fix:_ Parse all extensions transactionally into locals and commit into `SrtPhase::Connected { peer_socket_id, crypto_mode, .. }` atomically.

- **`B5` — MoQ `GOAWAY` drain bypass (`rtci-moq/src/relay.rs`):**
  `MoqSession::require_established()` matched `Established | Draining`. After receiving `GOAWAY`, a peer could still open new `Subscribe`s, `Announce` namespaces, `Fetch`es, and `publish_object`.
  _Fix:_ `SessionPhase::{AwaitingSetup, Established, Draining}` rejects new resource-creating messages during `Draining` while still permitting `Unsubscribe`, `Unannounce`, `SubscribeDone`, `FetchCancel`, and outbound drain.

- **`B6` — SFU permanent black-screen BWE lockout & cross-mode corruption (`rtci-sfu/src/room.rs`):**
  `Subscription` carried four independent booleans (`paused_by_user`, `paused_by_bwe`, `paused_by_last_n`, `needs_resume_pli`) alongside separate simulcast and SVC fields. `update_subscriber_bwe()` skipped subscriptions where `paused_by_user || paused_by_last_n`, so a previously set `paused_by_bwe = true` stayed stuck forever after the user unpaused (black screen). Meanwhile `set_subscription_svc_target()` could set `svc_enabled = true` on an audio or simulcast track, and `RoomManager::drain_status()` could report `Drained` after direct `room_mut()` joins.
  _Fix:_ Exclusive `RoutingMode::{Audio, Simulcast(..), Svc { .. }}`, unified `ForwardingState::{Active { needs_resume_pli }, Paused(PauseReasons)}` (where audio structurally cannot enter `BWE` or `LAST_N`), and live-count reconciliation in `DrainTracker`.

- **`B7` — Unbounded RTSP Digest retry loop & out-of-state interleaved framing (`rtci-ingest/src/rtsp.rs`):**
  `RtspClient` accepted `$` interleaved RTP/RTCP framing in any state (including `Init` and `Closed`) and retried `401 stale=true` responses with no cap — an infinite loop against a hostile or broken camera/server.
  _Fix:_ Gated `$` framing strictly to `Playing` and bounded `DigestState.stale_retries` at `MAX_STALE_DIGEST_RETRIES = 3`.

- **`B8` — `FlightRecorder` memory budget breach (`src/observability/flight_recorder.rs`):**
  `push_prepared()` inserted the pinned `SessionHeader` without checking `<= config.max_bytes`, breaking the ring buffer's `used_bytes() <= config.max_bytes` invariant on small budgets and allowing encoded-size drift.
  _Fix:_ Cached per-record encoded sizes and unified budget enforcement across pinned and rolling records.

_(We also followed up in `#235` with internal typestate refactors across the core protocol crates — including `ContextDirection` in `rtci-srtp` so mixing `encrypt_rtp` and `decrypt_rtp` on the same `Context` returns `Error::ContextDirectionMismatch` instead of corrupting `SrtpSsrcState::index`, plus shrinking `Tls13State` by 8 B, `SrtpKeyState` by 8 B, and `PendingDtlsAction` by 16 B.)_

### Bug #9: The IPv4 `u16` Underflow Caught in 60 Seconds by `rewrite_v4_v6`

While proving our IPv4 and IPv6 eBPF packet rewriters in `TurnEbpf.lean` and expanding libFuzzer coverage from 16 → **21 fuzz crates (170 → 184 targets)**, we added `rtci-turn-ebpf/fuzz/fuzz_targets/rewrite_v4_v6.rs` and ran it for 60 seconds.

Within its **first 60 seconds**, libFuzzer handed `rewrite_client_to_peer` a 63-byte malformed Ethernet/IPv4/UDP packet with:

- `ip_tot_len = 0`
- `udp_len = 12` (`UDP_LEN (8) + CD_LEN (4) + cd_len (0)`)
- `frame.len() = 63 >= ETH_LEN (14) + ip_tot_len (0)`

Because `rewrite_client_to_peer` checked `udp_len == UDP_LEN + CD_LEN + cd_len` and `frame.len() >= ETH_LEN + ip_tot_len`, **but forgot to check `ip_tot_len == IP_LEN + udp_len`**, the line computing the stripped IPv4 total length:

```rust
let new_ip_tot_len = ip_tot_len - 4; // 0u16 - 4 => panic! (underflow)
```

panicked immediately. Notice _why_ Lean 4 didn't catch this one while libFuzzer caught it in seconds: `TurnEbpf.lean` proved RFC 1624 checksum equivalence and length conservation _under the precondition of a valid IPv4 header_ (`ip_tot_len = 20 + udp_len`). The Rust parser forgot to _establish_ that precondition on untrusted wire bytes.

That single bug is the clearest advertisement for running **both** formal proofs and fuzzers together: Lean proves your math is right when preconditions hold; libFuzzer + Kani prove your untrusted parser actually enforces those preconditions on arbitrary garbage.

The fix was 3 lines in `rtci-turn-ebpf/src/rewrite.rs` (plus the exact 63-byte crash vector committed as a permanent regression test in `malformed_ipv4_and_ipv6_header_lengths_never_panic`):

```rust
if usize::from(ip_tot_len) != IP_LEN + usize::from(udp_len) {
    return None;
}
```

---

## 4. Reproduce Everything Yourself in Under a Minute

Every claim in this post is reproducible on a laptop from [`rtci-dev/rtci`](https://github.com/rtci-dev/rtci) (`v{{rtci.version}}`):

```bash
git clone https://github.com/rtci-dev/rtci.git
cd rtci

# 1. Build all 17 Lean 4 modules + rtci-oracle + run the 193-theorem axiom audit (~15s cold)
#    (requires elan: https://github.com/leanprover/elan — pins leanprover/lean4:v4.20.0)
./formal/lean/verify.sh

# 2. Run the Rust <-> Lean differential oracle tests across all 12 crates
RTCI_LEAN_ORACLE="$PWD/formal/lean/.lake/build/bin/rtci-oracle" \
  cargo test -p rtci-dtls -p rtci-sframe -p rtci-srtp -p rtci-sctp -p rtci-ice \
             -p rtci-turn -p rtci-turn-ebpf -p rtci-record -p rtci-sfu -p rtci-moq -p rtci-terminal \
             --lib lean_oracle

RTCI_LEAN_ORACLE="$PWD/formal/lean/.lake/build/bin/rtci-oracle" \
  cargo test -p rtci --lib peer_connection::state::lean_oracle

# 3. Run live RTCPeerConnection <-> RTCPeerConnection trace conformance + 6 negative violation tests
RTCI_LEAN_ORACLE="$PWD/formal/lean/.lake/build/bin/rtci-oracle" \
  cargo test -p rtci --test lean_trace_conformance_rtc2rtc

# 4. Run the fuzz target that caught the IPv4 u16 underflow (60s)
(cd rtci-turn-ebpf/fuzz && cargo +nightly fuzz run rewrite_v4_v6 -- -max_total_time=60)

# 5. Check all policy gates (740 documented unsafe sites, 24 forbid(unsafe_code) crates, 184 fuzz targets)
python3 scripts/check-unsafe.py --check
python3 scripts/check-crypto-boundary.py
python3 scripts/check-sans-io-deterministic-time.py
python3 scripts/check-fuzz-registry.py
```

Full module tables, theorem descriptions, and verification architecture are documented in the [Lean 4 formal verification guide](/docs/formal-verification) and in [`formal/lean/README.md`](https://github.com/rtci-dev/rtci/blob/master/formal/lean/README.md). If you are a security researcher or auditor looking to poke holes in any of the 17 models or the Rust implementations underneath them, our turnkey external audit packet is live at [Security & Audit Packet](/docs/security) and in [`docs/security-audit-packet.md`](https://github.com/rtci-dev/rtci/blob/master/docs/security-audit-packet.md).
