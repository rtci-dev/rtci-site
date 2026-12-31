---
title: Security & external audit packet
slug: security
lead: Defense-in-depth across all 31 crates — 24/31 pure-Rust #![forbid(unsafe_code)] library crates, zero crypto outside rtci-crypto, 193 Lean 4 theorems (17/17 modules in rtci-oracle), 184 libFuzzer targets across 21 fuzz crates, 30/30 crates under ASan+LSan, verified heap/stack key erasure, and a turnkey External Security Audit Packet (#114).
---

WebRTC exposes complex network parsers, cryptographic state machines, and NAT/relay routers directly to untrusted internet packets before authentication completes. `rtci` enforces structural memory safety, deterministic state-machine invariants, and continuous adversarial testing across every untrusted entry point.

## Security guarantees at a glance

| Assurance layer               | Coverage in `rtci {{rtci.version}}`                                                                                                                                                     | Automated gate                                                                  |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| **Memory-safe protocol core** | **24 of 31** published library crates declare `#![forbid(unsafe_code)]`; remaining 7 declare `#![deny(unsafe_op_in_unsafe_fn)]`                                                         | `scripts/check-unsafe.py` (750 sites, every site requires a `// SAFETY:` block) |
| **Cryptographic boundary**    | Zero cryptographic primitives outside `rtci-crypto` (`ring`, `aws-lc-rs`, `aws-lc-fips`, or custom HSM)                                                                                 | `scripts/check-crypto-boundary.py`                                              |
| **Post-quantum & CNSA 2.0**   | Pure FIPS 203 `ML-KEM-1024` (`0x0202`) & hybrid `SecP384r1MLKEM1024` / `X25519MLKEM768`, FIPS 204 `ML-DSA-87`, fail-closed FIPS 140-3 (`with_require_fips`), CycloneDX 1.6 CBOM         | [CNSA 2.0](/docs/cnsa-2-0) · [Federal & `rtci-gov`](/docs/federal-compliance)   |
| **Secret key erasure**        | Heap + stack zeroization of SRTP/DTLS exporter and traffic secrets verified across x86_64, AArch64, and portable QEMU code paths                                                        | `docs/key-erasure.md` + CI key-residue jobs                                     |
| **Formal verification**       | **193 machine-checked Lean 4 theorems** across **17/17 modules** (`0 sorry`, `0` custom axioms), wired into `rtci-oracle` (150,000+ differential ops across 12 crates)                  | [Lean 4 formal verification](/docs/formal-verification)                         |
| **Continuous fuzzing**        | **184 libFuzzer targets** across **21 fuzz crates** covering every wire parser (incl. SIP, SDES, TURN proxy/WS/mobility, RTMP/SRT/RTSP, MoQ, captions/LL-HLS, MAVLink/ROS2, eBPF v4/v6) | `scripts/check-fuzz-registry.py` + `oss-fuzz/build.sh`                          |
| **Sanitizers & Miri**         | **30/30** library crates under **ASan + LSan**, expanded **TSan** (`ShardPool`, `TurnTlsListeners`, `rtci-sfu`, `rtci-audio`), and **Miri** (`protocols` + core)                        | `scripts/memory-safety.sh`                                                      |
| **Bounded model checking**    | **17 Kani harnesses** (`#[kani::proof]`) on `rtci-rtp`, `rtci-sctp`, `rtci-srtp`, and `rtci-stun`                                                                                       | `cargo kani`                                                                    |

## External Security Audit Packet (`#114`)

We maintain a dedicated, auditor-ready onboarding packet in [`docs/security-audit-packet.md`](https://github.com/rtci-dev/rtci/blob/master/docs/security-audit-packet.md) (tracking [#114](https://github.com/rtci-dev/rtci/issues/114)) so independent reviewers can jump straight into high-risk attack surfaces without hunting through 31 crates:

- **Untrusted network entry-point matrix:** Maps every externally reachable parser (STUN, TURN UDP/TCP/TLS/Proxy/WS/Mobility, ICE, DTLS 1.2/1.3, SRTP/SRTCP, SCTP, DCEP, SDP/SDES/SIP, RTP/RTCP, mDNS/DNS-SD, SFrame, WHIP, MoQ, RTMP/SRT/RTSP/MPEG-TS, WebVTT/CEA-608/LL-HLS, MAVLink/ROS2, `FlightRecorder`, `rtci-turn-ebpf`, `rtci-c`) to its source file, fuzz target(s), and Lean 4 module.
- **Complete `unsafe` inventory by risk tier:** Breaks down all 740 documented `unsafe` sites (`559` library sites across 7 crates + `181` test/bench/example sites):
  - **Tier 1 (FFI & kernel ABI):** `rtci-c` (C11 opaque-handle FFI) and `rtci-turn-ebpf` (Linux XDP/TC packet rewrite & BPF map ABI).
  - **Tier 2 (OS & hardware codec FFI):** `rtci-video` (runtime `dlopen` VideoToolbox/NVENC/NVDEC/VA-API/MediaFoundation/libvpx/OpenH264) and `rtci-capture` (OS screen/window/audio capture).
  - **Tier 3 (Crypto erasure, SIMD & socket helpers):** `rtci-crypto`, `rtci-stream-driver`, and `rtci-shared`.
- **State-machine hardening (`v1.5.1`):** Documents the 9 live contradictory-state & parser bugs (`B1`–`B8` + IPv4 `rtci-turn-ebpf` `u16` length underflow) eliminated via data-carrying Rust enums and core protocol typestate refactors (`ContextDirection` enforcing RFC 3711 §3.2 unidirectional SRTP usage, `ConnLifecycle`, `SrtpKeyState`, `PendingDtlsAction`, `PairAvailability`, `InFlightReconfig`, `AllocationSlots`).

## Running the full assurance suite locally

```sh
# 1. Verify all 193 Lean 4 theorems (0 sorry, 0 custom axioms) + build rtci-oracle (~15 s)
./formal/lean/verify.sh

# 2. Run repository security & determinism policy checks
python3 scripts/check-unsafe.py
python3 scripts/check-crypto-boundary.py
python3 scripts/check-sans-io-deterministic-time.py
python3 scripts/check-fuzz-registry.py

# 3. Run AddressSanitizer + LeakSanitizer across all 30 library crates (nightly)
./scripts/memory-safety.sh asan

# 4. Run ThreadSanitizer on concurrent shard, TLS TURN, SFU, and audio paths
./scripts/memory-safety.sh tsan

# 5. Run Miri UB detection on core and protocol parsers
./scripts/memory-safety.sh miri
```

## Responsible disclosure

Please report security vulnerabilities **privately** using GitHub's private vulnerability reporting on [`rtci-dev/rtci`](https://github.com/rtci-dev/rtci/security/advisories/new) — never in a public issue or pull request. See [`SECURITY.md`](https://github.com/rtci-dev/rtci/blob/master/SECURITY.md) for response SLAs (acknowledgement within 3 working days, assessment within 10 working days) and published advisories.

## Related pages

- [Lean 4 formal verification](/docs/formal-verification) — complete theorem index for all 17 modules.
- [CNSA 2.0 & FIPS 140-3](/docs/cnsa-2-0) — pure `ML-KEM-1024` & hybrid post-quantum policy and FIPS crypto backend.
- [Federal, DoD & `rtci-gov` Compliance](/docs/federal-compliance) — fail-closed FIPS 140-3, CycloneDX 1.6 CBOM, air-gapped SCIF builds, NIST SP 800-53 mapping, and companion `rtci-gov`.
- [RFC conformance audit](/docs/conformance) — clause-by-clause MUST/SHOULD audit across 114 specifications.
