---
title: Lean 4 formal verification & differential oracle
slug: formal-verification
lead: Seventeen pure Lean 4 modules proving 193 machine-checked headline theorems (0 sorry, 0 custom axioms, zero Mathlib) across rtci's security-critical RFC state machines, SFU isolation, TURN SSRF/drain security, SFrame sender uniqueness, DTLS flight termination, ICE pacing, wire codecs, IPv4 & IPv6 eBPF checksum arithmetic, federation routing, terminal trust/handoff, and end-to-end WebRTC session trace monitor—all 17/17 wired into rtci-oracle and cross-checked against 12 Rust crates via 150,000+ randomized differential oracle operations, real RTCPeerConnection session traces, 17 Kani harnesses, 184 fuzz targets across 21 fuzz crates, and 30/30 library crates under ASan+LSan.
---

Alongside the [RFC conformance audit](/docs/conformance), **9,166 tests**, **30/30 library crates under ASan+LSan**, **17 Kani harnesses**, and **184 fuzz targets** across **21 fuzz crates**, `rtci` ships machine-checked **Lean 4** (`leanprover/lean4:v4.20.0`) proofs under [`formal/lean/`](https://github.com/rtci-dev/rtci/tree/master/formal/lean) (`v1.1.0` introduced the initial 5-module suite; `v1.3.0` reached 12 modules / 141 theorems; `v1.5.0` added 5 security & termination modules; `v1.5.1` adds 5 IPv6 eBPF proofs and wires all **17/17 modules and 193 headline theorems** into `rtci-oracle` & Rust differential CI). Every proof targets a security-critical or protocol-critical invariant where a single off-by-one bug causes nonce reuse, replay bypass, authentication bypass, cross-room leaks, SSRF bypass, livelock, routing loops, checksum corruption, or congestion-window drift.

## Verification guarantees

- **193 headline theorems** across **17 Lean 4 modules** (`RtciFormal.Srtp`, `RtciFormal.Sframe`, `RtciFormal.Dtls`, `RtciFormal.Ice`, `RtciFormal.Sctp`, `RtciFormal.TurnEbpf`, `RtciFormal.RtpSync`, `RtciFormal.Jsep`, `RtciFormal.SfuFederation`, `RtciFormal.Moq`, `RtciFormal.TraceMonitor`, `RtciFormal.Terminal`, plus the five crown-jewel security & termination modules: **`RtciFormal.SfuIsolation`**, **`RtciFormal.TurnSecurity`**, **`RtciFormal.SframeSender`**, **`RtciFormal.DtlsFlight`**, and **`RtciFormal.IcePacing`**).
- **Zero `sorry` and zero custom axioms**: `formal/lean/verify.sh` scans `RtciFormal/` for any `axiom` declaration and runs `#print axioms` on all 193 theorems in `check_axioms.lean`, permitting only Lean 4's standard trusted core axioms (`propext`, `Quot.sound`, `Classical.choice`, `Lean.ofReduceBool`, `Lean.trustCompiler`).
- **Zero Mathlib dependency**: pure Lean 4 core + `Std.Tactic.BVDecide`, so a cold build, full 193-theorem axiom audit, and native `rtci-oracle` binary compilation complete in ~15 seconds in CI.
- **Bit-vector exhaustiveness**: bit-packing, RFC 1982 serial-number arithmetic, and RFC 1624 incremental IPv4/IPv6 UDP checksum theorems (`PackedSentSlot`, `sna32*`, `sna16lt`, `incrementalIpCsum`, `incrementalUdpCsum`, `incrementalUdpIpv6Csum`) are discharged with `bv_decide` over the full `2^16`, `2^32 × 2^32`, and `2^64` input spaces rather than sampled tests.
- **17/17 modules wired into `rtci-oracle` (150,000+ differential ops)** across **12 Rust crates** (`rtci-dtls`, `rtci-sframe`, `rtci-srtp`, `rtci-sctp`, `rtci-ice`, `rtci-turn`, `rtci-turn-ebpf`, `rtci-record`, `rtci-sfu`, `rtci-moq`, `rtci-terminal`, and `rtci`) plus an **end-to-end `RTCPeerConnection` session trace conformance monitor** (`tests/lean_trace_conformance_rtc2rtc.rs` via `rtci-oracle trace-check`) and the **`lean_oracle_diff` libFuzzer target**.

## The seventeen Lean 4 modules (193 headline theorems)

### 1. `RtciFormal.Srtp` — [`rtci-srtp`](/docs/api/rtci-srtp) (11 theorems)

Mirrors `rtci-srtp/src/context/mod.rs` and `rtci-srtp/src/keying.rs` (RFC 3711 §3.3.1, §4.3.1, §9.1–9.2; RFC 7714 §8.1, §10):

| Theorem                                  | Invariant proved                                                                                                                                                       |
| ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `packedSentSlot_isOccupied`              | Every packed `PackedSentSlot` has its occupied tag bit set (`bv_decide`)                                                                                               |
| `packedSentSlot_roundtrip_index`         | Lossless 48-bit packet index round-trip for all `index < 2^48` (`bv_decide`)                                                                                           |
| `packedSentSlot_roundtrip_epoch`         | Lossless 15-bit send epoch round-trip for all `epoch < 2^15` (`bv_decide`)                                                                                             |
| `SentIndexes.no_nonce_reuse`             | Once an SRTP index protects a packet, no arbitrary future send trace can ever return `.new` for that index again (prevents AES-GCM / AES-CTR two-time-pad nonce reuse) |
| `updateRolloverCount_monotonic`          | Rollover counter (ROC) never decreases across valid updates                                                                                                            |
| `nextRolloverCount_forward_wrap`         | Exact forward wraparound (`0xFFFF → 0x0000`) increments ROC by 1                                                                                                       |
| `nextRolloverCount_backward_wrap`        | Exact backward wraparound (`0x0000 → 0xFFFF`) selects previous ROC for late-arriving packets                                                                           |
| `nextRolloverCount_detects_roc_overflow` | Explicitly detects 32-bit ROC overflow (`u32::MAX → 0`) instead of silently wrapping                                                                                   |
| `kdrEpoch_monotonic`                     | Key Derivation Rate (KDR) epoch is monotonic in packet index                                                                                                           |
| `keyLifetime_enforces_srtp_ceiling`      | Hard `2^48` packet key-lifetime cutoff for SRTP                                                                                                                        |
| `keyLifetime_enforces_srtcp_ceiling`     | Hard `2^31` packet key-lifetime cutoff for SRTCP                                                                                                                       |

### 2. `RtciFormal.Sframe` — [`rtci-sframe`](/docs/api/rtci-sframe) (6 theorems)

Mirrors `rtci-sframe/src/header.rs` and `rtci-sframe/src/replay.rs` (RFC 9605 §4.3, §9.3):

| Theorem                        | Invariant proved                                                                                                                                                                    |
| ------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `encodeHeader_length_bounds`   | Every encoded SFrame header is between `1` and `17` bytes                                                                                                                           |
| `decodeHeader_encodeHeader`    | `decode (encode h ++ suffix) = .ok (h, (encode h).length)` for all 64-bit `(kid, ctr)` and arbitrary trailing AEAD ciphertext                                                       |
| `decodeHeader_canonical`       | Strict non-malleability: if `decode bytes = .ok (h, len)`, then `bytes.take len = encode h` (no two distinct wire encodings decode to the same header, preventing AAD malleability) |
| `ReplayWindow.wf_accept`       | Sliding-window well-formedness is preserved across `accept`                                                                                                                         |
| `ReplayWindow.no_replay_ever`  | Once counter `ctr` is accepted, `isFresh ctr` can never return `true` across any future trace of `accept` calls                                                                     |
| `ReplayWindow.above_top_fresh` | Any counter strictly above the window top is always fresh                                                                                                                           |

### 3. `RtciFormal.Dtls` — [`rtci-dtls`](/docs/api/rtci-dtls) (16 theorems)

Mirrors the exact 12-state DTLS 1.3 handshake machine, key-update epoch separation, record sequence-number reconstruction, and anti-replay guard in `rtci-dtls/src/dtls13/` (RFC 9147 §4.2.2, §4.5.1, §6.1, §8; RFC 5764 §4.2):

| Theorem                                                                 | Invariant proved                                                                                                                                                                                                                                                                                             |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `Conn13State.inv_initClient` / `inv_initServer` / `inv_runTrace`        | Initial client/server states and arbitrary event traces preserve the full protocol security invariant                                                                                                                                                                                                        |
| `Conn13State.epoch_monotonic_trace`                                     | `writeEpoch` and `readEpoch` never decrease across handshake or `KeyUpdate` traces, and `writeEpoch` never exceeds `MAX_SEND_EPOCH = 2^48 - 1`                                                                                                                                                               |
| `established_implies_full_authentication`                               | Zero SRTP key export (`canExportSrtp`) or application-data acceptance (`canAcceptAppData`) before peer `Finished` MAC, certificate fingerprint, `CertificateVerify` signature verification, and—when `requireHybridPq = true` ([CNSA 2.0](/docs/cnsa-2-0))—ML-KEM hybrid key-share binding in the transcript |
| `sendKeyUpdate_strictly_monotonic` / `recvKeyUpdate_strictly_monotonic` | Every sent or received `KeyUpdate` strictly advances the send/receive application epoch                                                                                                                                                                                                                      |
| `trafficKeyForEpoch_injective` / `sendKeyUpdate_fresh_traffic_key`      | Key-update separation: distinct epochs always derive distinct traffic keys (zero cross-epoch key reuse)                                                                                                                                                                                                      |
| `pruneAppReadEpochs_rejects_stale`                                      | Pruning old application read epochs guarantees stale epochs are permanently rejected                                                                                                                                                                                                                         |
| `consecutive_app_epochs_disjoint_bits`                                  | Consecutive application epochs have disjoint 2-bit wire epoch tags (unambiguous header disambiguation)                                                                                                                                                                                                       |
| `advanceReadEpochWindow_rejects_old_keys`                               | Security review F-2: a `KeyUpdate` arriving under any epoch older than the newest read epoch is refused                                                                                                                                                                                                      |
| `reconstructSequenceNumber_low_bits` / `exact_in_window`                | RFC 9147 §4.2.2 sequence-number reconstruction preserves low bits and is exact within the sliding window                                                                                                                                                                                                     |
| `RecordGuard.no_replay_same_epoch` / `stale_epoch_always_rejected`      | Anti-replay guard rejects any duplicate record in the same epoch and unconditionally rejects records from stale epochs                                                                                                                                                                                       |

### 4. `RtciFormal.Ice` — [`rtci-ice`](/docs/api/rtci-ice) (13 theorems)

Mirrors `rtci-ice/src/agent/mod.rs` and `rtci-ice/src/candidate/candidate_pair.rs` (RFC 8445 §6.1.2.3, §6.1.2.6, §7.2.5.1, §7.3.1.1, §8.1.1; RFC 7675 §5.1):

| Theorem                                             | Invariant proved                                                                                                                                                              |
| --------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `roleConflict_opposite_noop`                        | Opposite roles (`controlling` vs. `controlled`) never conflict or mutate role                                                                                                 |
| `roleConflict_resolves_in_one_rtt`                  | Same-role peers resolve into opposite roles within at most one STUN request/response round trip                                                                               |
| `roleConflict_simultaneous_antisymmetry`            | Simultaneous binding requests with distinct 64-bit tie-breakers (`tbA ≠ tbB`) cause exactly one peer to switch and the other to send `487`, ruling out role-conflict livelock |
| `CandidatePairState.failed_absorbing`               | Once a candidate pair reaches `Failed`, no check, unfreeze, or response event can resurrect it                                                                                |
| `ConsentState.hard_stop_after_30s`                  | After `30_000 ms` without an authenticated consent response, media transmission halts unconditionally                                                                         |
| `ConsentState.unauth_never_refreshes`               | Unauthenticated packets can never extend the RFC 7675 consent deadline                                                                                                        |
| `ConsentState.stale_response_never_revives`         | A stale consent response cannot revive an expired consent timer                                                                                                               |
| `ConsentSession.expired_permanently_revokes_5tuple` | Once consent expires on a 5-tuple, that 5-tuple is permanently revoked across the session                                                                                     |
| `pairPriority_role_agreement`                       | Controlling and controlled agents compute identical candidate-pair priority regardless of role                                                                                |
| `pairPriority_tie_breaking_injective`               | RFC 8445 §6.1.2.3 pair-priority formula is injective over distinct `(G, D)` priority pairs                                                                                    |
| `nomination_highestPriority_monotonic` / `finality` | Under highest-priority nomination, selected-pair priority is monotonic and irreversible once finalized                                                                        |
| `nomination_latest_renomination_monotonic`          | Under latest-nomination (renomination), accepted nomination counters are strictly monotonic                                                                                   |

### 5. `RtciFormal.Sctp` — [`rtci-sctp`](/docs/api/rtci-sctp) (9 theorems)

Mirrors `rtci-sctp/src/util.rs` and `rtci-sctp/src/association/` (RFC 9260 §3.3.4, §7.2; RFC 1982):

| Theorem                             | Invariant proved                                                                                                                                                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `sna32lt_irrefl`                    | 32-bit RFC 1982 `sna32lt` is irreflexive across all `2^32` values (`bv_decide`)                                                                                                                   |
| `sna32lt_asymm`                     | `sna32lt` is strictly asymmetric across all `2^32 × 2^32` pairs (`bv_decide`)                                                                                                                     |
| `sna32gt_iff_sna32lt_non_antipodal` | Exact duality `sna32gt a b = sna32lt b a` everywhere off the undefined antipodal boundary `(b - a = 2^31)` (`bv_decide`)                                                                          |
| `sna32lt_trans_window`              | Local transitivity within any `< 2^30` TSN window (`bv_decide`)                                                                                                                                   |
| `sna16lt_irrefl` / `sna16lt_asymm`  | Irreflexivity and asymmetry of 16-bit SSN comparisons across all `2^16 × 2^16` pairs (`bv_decide`)                                                                                                |
| `validGapBlocks_implies_bounds`     | Valid SACK gap-ack blocks satisfy `start ≤ end`, offset `≥ 2`, and strict disjoint ordering                                                                                                       |
| `advanceCumulativeTsn_monotonic`    | Cumulative TSN acknowledgement point never regresses                                                                                                                                              |
| `FlightState.flight_size_conserved` | Across arbitrary `send`, `ack`, `markForRetransmit`, and `retransmit` traces, `flight_size` equals the exact sum of wire bytes of all currently in-flight chunks (zero drift, leak, or underflow) |

### 6. `RtciFormal.TurnEbpf` — [`rtci-turn-ebpf`](/docs/api/rtci-turn-ebpf) (19 theorems)

Mirrors `rtci-turn-ebpf` kernel XDP/TC IPv4 & IPv6 packet rewriting and RFC 1624 incremental checksum arithmetic (RFC 1071, RFC 1624, RFC 768, RFC 8200, RFC 8656; see [Linux eBPF TURN offload](/docs/turn-ebpf)):

| Theorem                                                                                                               | Invariant proved                                                                                                               |
| --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `csumFold16_idempotent_inv`                                                                                           | 16-bit one's-complement folding is idempotent (`bv_decide`)                                                                    |
| `onesAdd16_comm` / `onesAdd16_assoc`                                                                                  | One's-complement 16-bit addition is commutative and associative (`bv_decide`)                                                  |
| `csumAdd32_order_independent`                                                                                         | 32-bit word checksum accumulation is endianness/order-independent (`bv_decide`)                                                |
| `incrementalIpCsum_eq_full` / `incrementalIpCsum_eq_full_mod_zero`                                                    | RFC 1624 incremental IPv4 header checksum matches full RFC 791 recomputation across all 16/32-bit inputs (`bv_decide`)         |
| `incrementalUdpCsum_zero_preserved`                                                                                   | A zero IPv4 UDP checksum (`0x0000`, checksum disabled per RFC 768) remains `0x0000` after rewriting                            |
| `incrementalUdpCsum_never_zero_when_nonzero`                                                                          | A non-zero UDP checksum never folds to `0x0000` (`0xFFFF` canonicalization per RFC 768 / RFC 1624)                             |
| `incrementalUdpCsum_eq_full`                                                                                          | Incremental UDP checksum rewrite equals full RFC 768 recomputation across pseudo-header, ports, length, and ChannelData words  |
| `incrementalUdpIpv6Csum_never_zero` / `ipv6_udp_csum_incremental_eq_full`                                             | IPv6 UDP checksums are strictly non-zero (RFC 8200 §8.1) and incremental IPv6 rewrite matches full pseudo-header recomputation |
| `channelNumber_valid_bounds`                                                                                          | TURN `ChannelData` channel numbers are strictly bounded to `0x4000..=0x7FFF` (RFC 8656)                                        |
| `rewriteLengthsC2P_reduces_by_four` / `rewriteLengthsP2C_increases_by_four`                                           | IPv4 client→peer strips exactly 4 bytes (`ChannelData` header); peer→client prepends exactly 4 bytes                           |
| `rewriteLengths_c2p_p2c_roundtrip` / `rewriteLengths_p2c_c2p_roundtrip`                                               | Bidirectional IPv4 IP/UDP length rewrites are exact inverses (length conservation)                                             |
| `rewriteLengthsC2PV6_reduces_by_four` / `rewriteLengthsP2CV6_increases_by_four` / `ipv6_channeldata_length_conserved` | IPv6 payload/UDP length rewrites strip/prepend exactly 4 bytes and conserve length round-trip                                  |

### 7. `RtciFormal.RtpSync` — [`rtci-record`](/docs/api/rtci-record) (14 theorems)

Mirrors `rtci-record`'s 32-bit RTP timestamp wraparound unwrapper, 16-bit sequence unwrapper, and nanosecond/millisecond conversion (RFC 3550; see [Synchronized A/V recording](/docs/recording)):

| Theorem                                                                                                             | Invariant proved                                                                                   |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| `rtpClockUpdate_first_is_zero`                                                                                      | First RTP timestamp establishes origin `0`                                                         |
| `rtpClockUpdate_highwater_monotonic` / `trace_highwater_monotonic`                                                  | 64-bit unwrapped high-water timestamp is monotonic across every single update and arbitrary traces |
| `rtpClockUpdate_returned_le_highwater`                                                                              | Every returned unwrapped timestamp is bounded above by the current high-water mark                 |
| `rtpClockUpdate_forward_step`                                                                                       | Normal forward deltas advance by the exact 32-bit difference                                       |
| `rtpClockUpdate_wraparound_continuity` / `wraparound_step`                                                          | Exact 32-bit wraparound (`u32::MAX → 0`) advances continuously by `+1` without discontinuity       |
| `rtpClockUpdate_out_of_order_preserves_highwater`                                                                   | Half-space out-of-order packets never regress high-water and clamp safely at `0`                   |
| `rtpSeqUnwrap_first_is_zero` / `highwater_monotonic` / `wraparound_continuity` / `out_of_order_preserves_highwater` | Equivalent wraparound continuity and out-of-order safety for 16-bit RTP sequence numbers           |
| `ticksToNs_monotonic` / `ticksToMs_monotonic`                                                                       | Unwrapped tick-to-nanosecond and tick-to-millisecond conversions are monotonic in ticks            |

### 8. `RtciFormal.Jsep` — [`rtci`](/docs/api/rtci) (11 theorems)

Mirrors `RTCSignalingState` transitions in `src/peer_connection/state/signaling_state.rs` (RFC 9429 §5.6–5.7, RFC 3264):

| Theorem                                                             | Invariant proved                                                                               |
| ------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| `checkNextSignalingState_iff_nextSignalingState`                    | Exact equivalence between the transition predicate and state-transition function               |
| `closed_is_absorbing`                                               | Once `Closed`, no SDP operation can transition out of `Closed`                                 |
| `offer_answer_local_roundtrip` / `remote_roundtrip`                 | Local and remote offer/answer exchanges round-trip cleanly back to `Stable`                    |
| `answer_always_lands_stable`                                        | Every valid `Answer` transition lands in `Stable`                                              |
| `rollback_always_lands_stable` / `rollback_only_from_pending_offer` | `Rollback` is accepted only from a pending offer/pranswer state and always returns to `Stable` |
| `glare_remote_answer_rejected_in_stable`                            | Remote answers are rejected in `Stable` (glare protection)                                     |
| `no_transition_reaches_closed` / `no_sdp_trace_reaches_closed`      | No single SDP transition or arbitrary SDP trace can enter `Closed` (only explicit `close()`)   |
| `transition_deterministic`                                          | Every `(state, op, sdpType)` tuple has at most one valid next signaling state                  |

### 9. `RtciFormal.SfuFederation` — [`rtci-sfu`](/docs/api/rtci-sfu) (13 theorems)

Mirrors `rtci-sfu::federation` split-horizon `HopPath` cycle prevention and shortest-path relay selection (see [Multi-region SFU federation](/docs/sfu-federation)):

| Theorem                                                                          | Invariant proved                                                                                      |
| -------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `hopPath_new_nodup` / `hopPath_extend_preserves_nodup`                           | `HopPath::new` and `HopPath::extend` maintain strict duplicate-freedom (`Nodup`)                      |
| `hopPath_extend_rejects_cycle`                                                   | Extending a `HopPath` with any region already present is unconditionally rejected                     |
| `hopPath_extend_len_succ`                                                        | Every accepted hop increases path length by exactly `1`                                               |
| `hopPath_trace_nodup`                                                            | Arbitrary federation forwarding traces remain strictly loop-free across any graph topology            |
| `hopPath_bounded_by_universe`                                                    | Path length is bounded by the finite region universe (guarantees forwarding termination)              |
| `compositeCost_down_none` / `relaxDistance_down_noop` / `down_link_never_routed` | Links in `Down` health state have infinite cost (`none`), never relax distances, and are never routed |
| `relaxDistance_monotonic`                                                        | Dijkstra distance relaxation never increases a region's best-known distance                           |
| `selectBestLink_mem` / `selectBestLink_optimal`                                  | Selected next-hop link is drawn from candidate links and achieves minimum composite cost              |
| `selectNextHop_loop_free_and_up`                                                 | Every selected next hop is both `Up` (not `Down`) and guaranteed not to close a cycle in `HopPath`    |

### 10. `RtciFormal.Moq` — [`rtci-moq`](https://github.com/Brainwires/rtci/tree/master/rtci-moq) (9 theorems)

Mirrors `rtci-moq` (on `master`, headed for `v1.2.0`): RFC 9000 §16 QUIC variable-length integer codec and bounded sorted `GroupCache` eviction (`draft-ietf-moq-transport`):

| Theorem                              | Invariant proved                                                                                     |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| `encodedLen_valid_values`            | Every valid varint encoding length is strictly in `{1, 2, 4, 8}` bytes                               |
| `encodedLen_none_iff_overflow`       | Encoding returns `none` if and only if the value exceeds the 62-bit QUIC varint ceiling (`2^62 - 1`) |
| `encodeVarint_length_eq_encodedLen`  | Emitted byte count always equals `encodedLen`                                                        |
| `decodeVarint_encodeVarint`          | Exact round-trip `decode (encode v) = some (v, len)` for all `v ≤ 2^62 - 1`                          |
| `decodeVarint_prefix_independent`    | Trailing payload bytes after the varint never affect the decoded value or consumed length            |
| `decodeVarint_value_le_max`          | Any decoded varint value is guaranteed `≤ 2^62 - 1`                                                  |
| `groupCache_insert_respects_cap`     | Inserting into `GroupCache` never exceeds `maxGroups`, `maxObjectsPerGroup`, or `maxTotalBytes`      |
| `groupCache_insert_preserves_sorted` | Eviction and insertion preserve sorted group-ID ordering                                             |
| `groupCache_insert_retains_inserted` | An accepted insertion is always retained in the cache after eviction                                 |

### 11. `RtciFormal.TraceMonitor` — [`rtci`](/docs/api/rtci) end-to-end session conformance (9 theorems)

Composes JSEP (RFC 9429), ICE (RFC 8445), Consent Freshness (RFC 7675), DTLS 1.3 (RFC 9147), SRTP (RFC 3711), and SFrame (RFC 9605) into an executable session trace conformance monitor (`validateTrace` / `rtci-oracle trace-check`):

| Theorem                                                                               | Invariant proved                                                                             |
| ------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `MonitorState.inv_init` / `stepMonitor_preserves_inv` / `validateTrace_preserves_inv` | The composed session invariant holds initially and across every accepted multi-layer trace   |
| `validateTrace_dtls_epoch_monotonic`                                                  | Accepted traces have monotonically non-decreasing DTLS epochs                                |
| `validateTrace_closed_absorbing`                                                      | Once a trace records `close`, no subsequent protocol event can leave `Closed`                |
| `validateTrace_no_media_before_dtls`                                                  | No SRTP media protection/delivery is accepted before DTLS handshake authentication completes |
| `validateTrace_no_srtp_nonce_reuse`                                                   | No SRTP `(ssrc, index)` nonce is ever reused anywhere in an accepted session trace           |
| `validateTrace_no_dtls_replay`                                                        | No DTLS `(epoch, seq)` record is ever replayed in an accepted session trace                  |
| `validateTrace_no_sframe_replay`                                                      | No SFrame counter is ever replayed outside the sliding window in an accepted session trace   |

### 12. `RtciFormal.Terminal` — [`rtci-terminal`](/docs/api/rtci-terminal) (16 theorems)

Mirrors `TrustGate` and `SurfaceManager` in `rtci-terminal` (`v1.3.0`), proving RFC 9266 DTLS channel-bound step-up authorization and multi-surface handoff invariants:

| Invariant family                            | Proved guarantees                                                                                                                                                                   |
| ------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `TrustGate` non-bypassability & anti-replay | Hardware step-up actions never execute on ambient presence alone; challenges are single-use, expire strictly after TTL, and invalidate immediately on DTLS channel-binding rotation |
| `SurfaceManager` handoff consistency        | `Move` transfers ownership cleanly with a single active host, `Mirror` tracks replica sets without duplicates, and disconnecting a surface preserves ownership invariants           |

### 13. `RtciFormal.SfuIsolation` — [`rtci-sfu`](/docs/api/rtci-sfu) (13 theorems)

Mirrors `rtci-sfu`'s multi-tenant room router, Dynacast layer pausing, graceful node drain, and sequence-number rewriting:

| Theorem                                                                                                                             | Invariant proved                                                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `SfuState.wf_empty` / `wf_joinPeer` / `wf_subscribe` / `wf_setLayerPaused` / `wf_switchLayer` / `wf_beginDrain` / `wf_forwardMedia` | Multi-room state well-formedness is preserved across every join, subscribe, layer pause/switch, drain, and forward step |
| `no_cross_room_media_leak`                                                                                                          | Media packets from a publisher in room `R1` can never be forwarded to any subscriber in a distinct room `R2 ≠ R1`       |
| `no_cross_room_pli_or_dc_leak`                                                                                                      | PLI keyframe requests and DataChannel messages never cross room boundaries                                              |
| `paused_layer_never_forwarded` / `setLayerPaused_true_blocks_forwarding`                                                            | Dynacast paused layers emit zero forwarded packets until explicitly resumed                                             |
| `drain_rejects_new_joins`                                                                                                           | Once a room/node enters `draining`, no new peer join is accepted while existing sessions finish cleanly                 |
| `rewrite_seq_monotonic`                                                                                                             | Outbound RTP sequence-number rewriting across layer switches remains strictly monotonic                                 |

### 14. `RtciFormal.TurnSecurity` — [`rtci-turn`](/docs/api/rtci-turn) (13 theorems)

Mirrors `rtci-turn`'s SSRF peer-address policy (including embedded IPv6 encodings), permission checks, graceful draining, IPv6 `/64` rate-limiting, and unauthenticated amplification bounds:

| Theorem                                                                              | Invariant proved                                                                                                               |
| ------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------ |
| `embeddedIpv4_ipv4Mapped` / `embeddedIpv4_nat64WellKnown` / `embeddedIpv4_sixToFour` | Exact extraction of embedded IPv4 addresses from IPv4-mapped (`::ffff:0:0/96`), NAT64 (`64:ff9b::/96`), and 6to4 (`2002::/16`) |
| `ssrf_ipv4_blocked` / `ssrf_ipv4_named_ranges_blocked`                               | RFC 1918, loopback, link-local, and cloud metadata (`169.254.169.254`) IPv4 peer targets are unconditionally denied            |
| `ssrf_ipv6_direct_blocked` / `ssrf_ipv6_named_ranges_blocked`                        | Loopback (`::1`), ULA (`fc00::/7`), and link-local (`fe80::/10`) IPv6 peer targets are unconditionally denied                  |
| `ssrf_embedded_ipv6_blocked` / `ssrf_all_three_embeddings_blocked`                   | All three IPv6-embedded private IPv4 SSRF bypass vectors (`::ffff:`, `64:ff9b::`, `2002::`) are blocked uniformly              |
| `relay_requires_valid_alloc_and_perm`                                                | No packet is ever relayed without both an active allocation and an unexpired peer permission                                   |
| `draining_never_creates_allocation`                                                  | While `draining = true`, `Allocate` never creates a new allocation (returns `300 ALTERNATE-SERVER` / error)                    |
| `prefixKeyOf_v6_ignores_host64`                                                      | IPv6 rate-limiting keys collapse the lower 64 interface bits so `/64` address rotation cannot evade per-source rate limits     |
| `unauth_amplification_bounded`                                                       | Unauthenticated STUN/TURN error responses are strictly bounded against reflection amplification                                |

### 15. `RtciFormal.SframeSender` — [`rtci-sframe`](/docs/api/rtci-sframe) (5 theorems)

Mirrors `rtci-sframe`'s sender encryption counter, key-ratchet transition, and multi-sender nonce separation (RFC 9605):

| Theorem                                | Invariant proved                                                                                         |
| -------------------------------------- | -------------------------------------------------------------------------------------------------------- |
| `SFrameSenderState.wf_init`            | Initial SFrame sender state satisfies key/counter invariants                                             |
| `sender_ctr_strictly_monotonic`        | Every encrypted frame strictly increments the sender's monotonic counter                                 |
| `no_nonce_reuse_same_key`              | No `(key_epoch, counter)` pair is ever reused under the same encryption key across arbitrary send traces |
| `ratchet_preserves_key_ctr_uniqueness` | Key ratcheting strictly advances key material while preserving global `(key, ctr)` uniqueness            |
| `multi_sender_nonce_disjointness`      | Distinct sender `kid` namespaces produce disjoint AEAD nonces even with identical local frame counters   |

### 16. `RtciFormal.DtlsFlight` — [`rtci-dtls`](/docs/api/rtci-dtls) (8 theorems)

Mirrors `rtci-dtls`'s handshake flight retransmission timer, ACK progression, and bounded fragment reassembly buffer (RFC 9147):

| Theorem                                                          | Invariant proved                                                                                               |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `timeout_strictly_decreases_measure`                             | Every retransmission timeout strictly decreases the remaining retry budget measure                             |
| `flight_retransmission_terminates`                               | Handshake flight retransmission always terminates in finite steps (rules out infinite retry loops / livelock)  |
| `ack_advances_flight_monotonically`                              | Authenticated ACKs advance the DTLS flight number monotonically without regression                             |
| `failed_flight_absorbing`                                        | Once a DTLS flight reaches `Failed`, no timeout or stray packet can resurrect it                               |
| `ReassemblyBuf.wf_empty` / `wf_insertFragment`                   | Handshake fragment reassembly buffer invariants hold initially and across every insertion                      |
| `out_of_range_fragment_rejected` / `fragment_reassembly_bounded` | Out-of-bounds fragments are unconditionally rejected and total buffered fragment bytes remain strictly bounded |

### 17. `RtciFormal.IcePacing` — [`rtci-ice`](/docs/api/rtci-ice) (8 theorems)

Mirrors `rtci-ice`'s triggered-check queue, connectivity-check termination measure, restart generation isolation, and RFC 8445 `Ta` pacing interval:

| Theorem                                                                                                   | Invariant proved                                                                                      |
| --------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| `triggered_queue_bounded`                                                                                 | The ICE triggered-check queue stays strictly within its configured capacity bound under flood         |
| `CandidatePair.measure_zero_iff_terminal` / `terminal_absorbing` / `driveOnce_strictly_decreases_measure` | Every check step strictly reduces a non-terminal pair's measure; terminal states are absorbing        |
| `checklist_finite_termination`                                                                            | Every ICE checklist reaches completion (`Succeeded` or `Failed`) in finitely many check steps         |
| `IcePacingState.wf_init`                                                                                  | Initial ICE pacing state satisfies generation and timer invariants                                    |
| `restart_generation_isolated`                                                                             | Connectivity checks and responses from a superseded ICE restart generation cannot mutate active state |
| `pacing_enforces_ta_interval`                                                                             | Outbound connectivity checks never violate the minimum RFC 8445 `Ta` pacing interval                  |

## Bridging proofs to Rust: `rtci-oracle` (17/17 modules, 150,000+ differential ops)

Proving properties of a Lean model only protects production code if the Rust implementation agrees with the Lean model. `formal/lean/Main.lean` compiles all **17/17** verified Lean modules directly into a native executable, **`rtci-oracle`**, with a line-oriented `batch` mode over stdin/stdout and a `trace-check` mode for end-to-end sessions.

Across **12 Rust crates**, CI runs both boundary tests and deterministic high-volume randomized multi-step differential stress tests (**150,000+ operations total**) comparing the production Rust crates directly against `rtci-oracle`:

| Rust crate & test file                          | Oracle commands                                                                  | Verified coverage                                                                                                                                                                |
| ----------------------------------------------- | -------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `rtci-dtls/src/lean_oracle_test.rs`             | `dtls-reconstruct-seq`, `dtls-epoch-*`, `dtls-flight-*`                          | DTLS 1.3 sequence reconstruction, read-epoch progression & F-2 rejection, plus flight retransmission termination & fragment reassembly bounds (+ **10,200** randomized ops)      |
| `rtci-sframe/src/lean_oracle_test.rs`           | `sframe-encode`, `sframe-decode`, `sframe-replay`, `sframe-sender-*`             | `Header::encode`/`decode`, `ReplayWindow`, plus `SFrameContext` & `SenderKeyRatchet` monotonic nonce uniqueness & exhaustion (+ **17,000** randomized ops)                       |
| `rtci-srtp/src/context/lean_oracle_test.rs`     | `srtp-pack`, `srtp-roc`                                                          | `PackedSentSlot::pack`/`unpack`, `SrtpSsrcState::next_rollover_count` (+ **10,000** randomized ops)                                                                              |
| `rtci-sctp/src/lean_oracle_test.rs`             | `sctp-sna32`, `sctp-sna16`                                                       | `sna32lt`, `sna32lte`, `sna32gt`, `sna32gte`, `sna16lt` (+ **10,000** randomized ops)                                                                                            |
| `rtci-ice/src/agent/lean_oracle_test.rs`        | `ice-role`, `ice-pair-priority`, `ice-nominate`, `ice-consent-*`, `ice-pacing-*` | Role conflict, pair priority, nomination, consent expiry, plus `Agent::restart` generation isolation, `triggered_queue` bounds & pacing termination (+ **10,300** ops)           |
| `rtci-turn/src/lean_oracle_test.rs`             | `turn-ssrf`, `turn-security-trace`                                               | `PeerPolicy::is_allowed` + IPv4-mapped/NAT64/6to4 `embedded_ipv4` SSRF checks (**3,935** queries), `Server::set_draining(true)`, and IPv6 `/64` 401 rate-limit bucketing         |
| `rtci-turn-ebpf/src/lean_oracle_test.rs`        | `turn-ip-csum`, `turn-udp-csum`, `turn-ipv6-udp-csum`, `turn-lengths-*`          | IPv4 & IPv6 incremental checksums and bidirectional client↔peer rewrites (+ **13,000** randomized ops)                                                                           |
| `rtci-record/src/lean_oracle_test.rs`           | `rtp-clock-trace`, `rtp-seq-trace`, `rtp-ticks-ns`, `rtp-ticks-ms`               | `RtpClock::update` 32-bit wraparound & out-of-order clamping, `ticks_to_ns`/`ticks_to_ms` (+ **14,000** randomized ops)                                                          |
| `rtci-sfu/src/lean_oracle_test.rs`              | `sfu-hop-trace`, `sfu-select-hop`, `sfu-isolation-trace`                         | `HopPath` cycle prevention & next-hop selection, plus multi-room isolation, Dynacast paused-layer zero-forwarding, `begin_drain`, and `StreamRewriter` traces (+ **11,200** ops) |
| `rtci-moq/src/lean_oracle_test.rs`              | `moq-varint-encode`, `moq-varint-decode`, `moq-cache-trace`                      | RFC 9000 `encode_varint`/`decode_varint` & `GroupCache` bounded eviction (+ **10,500** randomized ops)                                                                           |
| `src/peer_connection/state/lean_oracle_test.rs` | `jsep-next`, `jsep-check`                                                        | Exhaustive **288-cell** JSEP signaling state matrix + **10,000** randomized signaling state-machine steps                                                                        |
| `rtci-terminal/src/lean_oracle_test.rs`         | `terminal-trust-*`, `terminal-surface-*`                                         | `TrustGate` step-up anti-replay & channel-binding rotation + `SurfaceManager` handoff consistency (+ **20,000** randomized ops)                                                  |

### End-to-end `RTCPeerConnection` session trace conformance

`tests/lean_trace_conformance_rtc2rtc.rs` drives real sans-I/O `RTCPeerConnection` ↔ `RTCPeerConnection` sessions over an in-memory simulated network on a virtual clock—exercising real JSEP offer/answer, ICE restart, STUN connectivity checks, RFC 7675 consent refreshes, DTLS handshakes, SRTP media with NACK/RTX, SCTP DataChannels, and RFC 9605 SFrame encryption/decryption—and validates the recorded session traces directly through `rtci-oracle trace-check`:

- **Clean session + ICE restart**: full offer/answer, DTLS handshake, SRTP media + SFrame + DataChannel exchange, mid-session ICE restart, and graceful teardown.
- **Impaired network session**: **5% packet loss, 45% reordering, and 4% duplication** spanning RFC 7675 consent expiry and SRTP rollover-counter (ROC) wraparound.
- **6 adversarial violation rejection tests**: intentionally mutated traces (e.g., media before DTLS establishment, SRTP nonce reuse, DTLS/SFrame replay, post-close transitions, DTLS epoch regression) verified to be rejected by `rtci-oracle trace-check`.

## Fuzzing (`184` targets), ASan+LSan (`30/30` crates) & Kani (`17` harnesses)

Lean 4 proofs complement—and cross-check—three additional automated assurance layers in `rtci`:

- **184 libFuzzer targets across 21 fuzz crates** (including `lean_oracle_diff` plus every `v1.5.x` wire parser: SIP, SDES, TURN proxy/WS/mobility, `FlightRecorder`, RTMP/SRT/RTSP/MPEG-TS, captions/LL-HLS, MoQ, MAVLink/ROS2 telemetry, and `rtci-turn-ebpf` IPv4/IPv6 rewriters), all built by `oss-fuzz/build.sh` and verified in CI.
- **30/30 library crates under ASan+LSan** (covering 100% of unsafe crates including `rtci-c`, `rtci-video`, `rtci-capture`, and `rtci-turn-ebpf`), plus TSan (`ShardPool`, `TurnTlsListeners`, `rtci-sfu`, `rtci-audio`) and Miri (`protocols`).
- **17 Kani formal verification harnesses** (`#[kani::proof]`): Rust-level bounded model checking directly on production source without an external specification layer, covering `rtci-rtp` (4 harnesses), `rtci-sctp` (5 harnesses), `rtci-srtp` (5 harnesses), and `rtci-stun` (3 harnesses).

## Running locally

Install [elan](https://github.com/leanprover/elan) (which automatically picks up `leanprover/lean4:v4.20.0` from `formal/lean/lean-toolchain`), then run:

```bash
# 1. Check for custom axioms, build all 17 Lean modules + rtci-oracle,
#    and audit the axioms of all 193 headline theorems (~15 s cold)
./formal/lean/verify.sh

# 2. Run the Rust differential oracle tests across all 12 crates
RTCI_LEAN_ORACLE="$PWD/formal/lean/.lake/build/bin/rtci-oracle" \
  cargo test -p rtci-dtls -p rtci-sframe -p rtci-srtp -p rtci-sctp -p rtci-ice \
             -p rtci-turn -p rtci-turn-ebpf -p rtci-record -p rtci-sfu \
             -p rtci-moq -p rtci-terminal --lib lean_oracle
RTCI_LEAN_ORACLE="$PWD/formal/lean/.lake/build/bin/rtci-oracle" \
  cargo test -p rtci --lib peer_connection::state::lean_oracle

# 3. Run the end-to-end RTCPeerConnection session trace conformance suite
RTCI_LEAN_ORACLE="$PWD/formal/lean/.lake/build/bin/rtci-oracle" \
  cargo test -p rtci --test lean_trace_conformance_rtc2rtc
```

You can also invoke `rtci-oracle` directly for ad-hoc inspection:

```bash
./formal/lean/.lake/build/bin/rtci-oracle sctp-sna32 4294967295 0
# Output: 1 1 0 0  (lt=1, lte=1, gt=0, gte=0)

./formal/lean/.lake/build/bin/rtci-oracle ice-role controlling 100 controlling 200
# Output: controlled 0  (local switches to controlled, does not send 487)
```

## Related pages

- [Conformance](/docs/conformance) — the specification-by-specification MUST/SHOULD audit.
- [CNSA 2.0 & FIPS 140-3](/docs/cnsa-2-0) — hybrid post-quantum policy verified by `RtciFormal.Dtls`.
- [Linux eBPF TURN offload](/docs/turn-ebpf) — kernel fast-path checksums and packet rewrites verified by `RtciFormal.TurnEbpf`.
- [DTLS, SRTP and crypto providers](/docs/crypto) — cryptographic architecture of `rtci-dtls`, `rtci-srtp`, and `rtci-sframe`.
