# US Federal, Defense & Regulated Compliance Guide (`rtci`)

This guide maps `rtci`'s open-source protocol, cryptographic, supply-chain, and build-time
controls to current US federal and defense requirements:

- **NSA CNSA 2.0** (National Security Systems — Jan 1, 2027 PQC gate, 2035 exclusive cutoff)
- **FIPS 140-3** (`aws-lc-fips-sys` CMVP-validated module boundary + runtime fail-closed guard)
- **Executive Order 14412, OMB M-26-15 & NIST IR 8547** (2030/2031/2035 federal civilian & FAR contractor PQC milestones)
- **CISA Secure Software Development Attestation Form (OMB M-22-18 / M-23-16)** & **NIST SP 800-218 (SSDF)**
- **CISA / NSA Memory-Safe Software Guidance** (pure Rust replacing C++ `libwebrtc`)
- **OMB M-21-07 (Federal IPv6-Only Mandate):** Native IPv6-only & dual-stack ICE, STUN, TURN, and eBPF XDP relay support, plus `RTCIceTransportPolicy::Relay` for zero enclave LAN IP leakage
- **NIST SP 800-53 Rev. 5** (`SC-8`, `SC-12`, `SC-13`, `IA-3`, `AU-2`/`AU-3`, `CM-8`, `SA-11`)

For turnkey DoD PKI CRL/OCSP revocation verification, SHA-384 hash-chained NIST SP 800-53 SIEM
audit trails, runtime CBOM emission, and ATO procurement templates, see the companion
[`rtci-gov`](https://github.com/rtci-dev/rtci-gov) compliance pack.

---

## Architecture & Compliance Boundary

```mermaid
flowchart TB
  subgraph App["Federal / Defense Application (Rust or C11/C++17)"]
    A1["rtci-gov (Optional Compliance Pack — AGPL-3.0-only OR Commercial)"]
    A1 --> P1["FederalProfile\nCnsa20StrictPurePqc / Hybrid / FedRAMP High"]
    A1 --> P2["DodPkiVerifier\nX.509 CA Chain · Signed CRL Freshness · OCSP"]
    A1 --> P3["AuditTrail (NIST SP 800-53 AU-2/AU-3/AU-9)\nSHA-384 Hash-Chained SIEM NDJSON"]
    A1 --> P4["Runtime CycloneDX 1.6 CBOM Exporter"]
  end

  subgraph Core["rtci v1.7.0 Core Workspace (31 Crates — MIT OR Apache-2.0)"]
    C1["rtci / rtci-dtls / rtci-c\nDTLS 1.3 · Pure ML-KEM-1024 (0x0202) · ML-DSA-87 (0x0906)\nSRTP AES-256-GCM · SFrame AES-256-GCM · with_require_fips(true)"]
    C2["rtci-turn\nturns: TLS 1.3 (AES-256-GCM) · DoD PKI mTLS\nRFC 8489 SHA-256-Only Auth (No MD5 / No SHA-1)"]
  end

  subgraph Fips["CMVP FIPS 140-3 Cryptographic Module Boundary"]
    F1["aws-lc-fips-sys (--features crypto-aws-lc-fips)\nAES-256-GCM/CTR/ECB/CBC · SHA-384 · HMAC-SHA-384\nML-KEM-1024 · ML-DSA-87 · P-384 · SP 800-90A DRBG"]
  end

  P1 --> C1
  P1 --> C2
  P2 --> C1
  P2 --> C2
  C1 --> F1
  C2 --> F1
```

---

## 1. Fail-Closed FIPS 140-3 & Pure Post-Quantum CNSA 2.0

### Rust (`rtci` & `rtci-dtls`)

```rust
use std::sync::Arc;
use std::time::Instant;
use rtci::crypto::providers::AwsLcRsProvider;
use rtci::peer_connection::RTCPeerConnectionBuilder;
use rtci::peer_connection::configuration::setting_engine::{Cnsa20Policy, SettingEngineBuilder};

let provider = Arc::new(AwsLcRsProvider::new());

// Strict Pure-PQC CNSA 2.0 (FIPS 203 ML-KEM-1024 0x0202 + FIPS 204 ML-DSA-87 0x0906,
// zero classical asymmetric crypto) + fail-closed FIPS 140-3 runtime guard:
let settings = SettingEngineBuilder::new()
    .with_crypto_provider(provider)
    .with_cnsa_2_0(Cnsa20Policy::strict_pure_pqc())
    .with_require_fips(true)
    .build();

// Fails closed with Error::Cnsa20PolicyViolation if built without `crypto-aws-lc-fips`
// or if AWS-LC's FIPS 140-3 power-on self-test did not enter FIPS mode.
let pc = RTCPeerConnectionBuilder::new()
    .with_setting_engine(settings)
    .build(Instant::now())?;
```

Available `Cnsa20Policy` presets:

| Preset | Key Exchange | Peer Authentication | DTLS / SRTP AEAD | SDP Fingerprint |
|---|---|---|---|---|
| `Cnsa20Policy::strict_pure_pqc()` | Pure `MLKEM1024` (`0x0202`, FIPS 203) | `ML-DSA-87` (`0x0906`, FIPS 204) | `AES-256-GCM` + `SHA-384` | `sha-384` only |
| `Cnsa20Policy::strict()` | Hybrid `SecP384r1MLKEM1024` (`0x11ED`) | `ML-DSA-87` (`0x0906`, FIPS 204) | `AES-256-GCM` + `SHA-384` | `sha-384` only |
| `Cnsa20Policy::transitional()` | Hybrid `SecP384r1MLKEM1024` (`0x11ED`) | `ML-DSA-87` or `ECDSA-P384-SHA384` | `AES-256-GCM` + `SHA-384` | `sha-384` only |

### C11 / C++17 (`rtci-c`)

```c
#include <assert.h>
#include "rtci.h"

assert(rtci_is_fips_mode());
assert(rtci_fips_self_test_passed());

RtciConfig *cfg = rtci_config_new();
rtci_config_set_cnsa_2_0(cfg, /*strict_pqc_auth=*/true, /*require_pure_pqc_kex=*/true);
rtci_config_set_require_fips(cfg, true);
RtciPeerConnection *pc = rtci_pc_new(cfg, /*now_us=*/0);
```

### Hardened `rtci-turn` Relay (No MD5, CNSA 2.0 TLS 1.3, DoD PKI mTLS)

```rust
use rtci_turn::server::{Server, ServerConfig, TlsServerConfig, TurnTlsAcceptor};

// 1. Refuse legacy MD5 password derivation and HMAC-SHA1 MESSAGE-INTEGRITY;
//    require RFC 8489 PASSWORD-ALGORITHM=SHA-256 + MESSAGE-INTEGRITY-SHA256:
let server = Server::new(server_cfg, provider, now, unix_time)?
    .with_require_sha256_auth(true);

// 2. Lock turns:5349/443 to TLS 1.3 + TLS_AES_256_GCM_SHA384 (strict CNSA 2.0 kx_groups:
//    MLKEM1024 / SecP384r1MLKEM1024 / secp384r1 only — excludes X25519MLKEM768, X25519, P-256)
//    + DoD PKI mTLS with CRL revocation + FIPS guard:
let tls_cfg = TlsServerConfig::new("/etc/turn/fullchain.pem", "/etc/turn/privkey.pem")
    .with_cnsa_2_0()
    .with_client_ca_pem_path("/etc/turn/dod-root-ca-bundle.pem")
    .with_client_crl_pem_path("/etc/turn/dod-ca.crl.pem")
    .with_require_fips(true);
let acceptor = TurnTlsAcceptor::new(&tls_cfg)?;
```

---

## 2. Cryptographic Bill of Materials (CycloneDX 1.6 CBOM) & SLSA Provenance

Every tagged GitHub Release of `rtci` automatically publishes and signs via GitHub OIDC SLSA v1
build provenance:

- `rtci-vX.Y.Z-source.tar.gz` — Clean source archive
- `rtci-sbom.cdx.json` — CycloneDX 1.5 Software Bill of Materials (SBOM)
- `rtci-cbom.cdx.json` — CycloneDX 1.6 Cryptographic Bill of Materials (CBOM) enumerating all
  OIDs (`2.16.840.1.101.3.4.4.3` ML-KEM-1024, `2.16.840.1.101.3.4.3.19` ML-DSA-87,
  `2.16.840.1.101.3.4.1.46` AES-256-GCM, `2.16.840.1.101.3.4.2.2` SHA-384), NIST quantum
  security levels, protocol profiles, and the `aws-lc-fips-sys` module boundary
- `rtci-vex.cdx.json` — CycloneDX 1.6 Vulnerability Exploitability eXchange (VEX) attesting zero
  known exploitable vulnerabilities at release time (verified against `cargo-audit`, `cargo-deny`,
  and 52 permanent historical-CVE regression tests)
- `SHA384SUMS` & `SHA256SUMS` — CNSA 2.0 SHA-384 and SHA-256 digest manifests covering all
  release artifacts

To regenerate the CBOM and VEX offline inside an air-gapped enclave:

```bash
python3 scripts/generate-cbom.py --output rtci-cbom.cdx.json
python3 scripts/generate-vex.py --output rtci-vex.cdx.json
```

---

## 3. Air-Gapped / SCIF Vendored FIPS 140-3 Build Procedure

`rtci` has zero runtime telemetry, zero phone-home behavior, and builds 100% offline once
dependencies are vendored.

### Step A — On a Connected Build Staging Machine

```bash
# 1. Verify pinned Cargo.lock and vendor all crates (including aws-lc-fips-sys C/asm sources)
cargo vendor --locked vendor/

# 2. Record offline Cargo configuration
mkdir -p .cargo
cat > .cargo/config.toml <<'EOF'
[source.crates-io]
replace-with = "vendored-sources"

[source.vendored-sources]
directory = "vendor"
EOF

# 3. Generate CNSA 2.0 SHA-384 & SHA-256 manifests + CycloneDX CBOM/VEX for air-gap transfer
python3 scripts/generate-cbom.py --output rtci-cbom.cdx.json
python3 scripts/generate-vex.py --output rtci-vex.cdx.json
tar -czf rtci-scif-bundle.tar.gz Cargo.toml Cargo.lock .cargo/ vendor/ src/ rtci-*/ rtci-cbom.cdx.json rtci-vex.cdx.json
sha384sum rtci-scif-bundle.tar.gz > rtci-scif-bundle.tar.gz.sha384
sha256sum rtci-scif-bundle.tar.gz > rtci-scif-bundle.tar.gz.sha256
```

### Step B — Inside the Air-Gapped / SCIF Enclave

Prerequisites (pre-installed OS packages only — no network access required): `rustc` (1.92+),
`cargo`, `cmake`, `ninja`, `go`, `perl`, and a C compiler (`cc`/`clang`).

```bash
sha384sum -c rtci-scif-bundle.tar.gz.sha384
sha256sum -c rtci-scif-bundle.tar.gz.sha256
tar -xzf rtci-scif-bundle.tar.gz

# Build strictly offline with the FIPS 140-3 module enabled:
cargo build --offline --locked --release \
    --no-default-features --features crypto-aws-lc-fips

# Verify FIPS 140-3 mode activation & CNSA 2.0 compliance tests offline:
cargo test --offline --locked \
    --no-default-features --features crypto-aws-lc-fips \
    --test cnsa_2_0_compliance_rtc2rtc
```

---

## 4. NIST SP 800-53 Rev. 5 Control Mapping Summary

| Control | Requirement | `rtci` Control / Evidence |
|---|---|---|
| `SC-8` / `SC-8(1)` | Transmission Confidentiality & Integrity | DTLS 1.3 (`TLS_AES_256_GCM_SHA384`), DTLS-SRTP (`SRTP_AEAD_AES_256_GCM`), SFrame (`AES_256_GCM_SHA512_128`), `turns:` TLS 1.3 |
| `SC-12` | Cryptographic Key Establishment | Pure FIPS 203 `ML-KEM-1024` (`0x0202`) & hybrid `SecP384r1MLKEM1024` (`0x11ED`), deterministic secret zeroization + stack erasure |
| `SC-13` | Cryptographic Protection | `crypto-aws-lc-fips` CMVP FIPS 140-3 module + fail-closed `with_require_fips(true)` + `Cnsa20Policy` downgrade refusal |
| `IA-3` | Device Identification & Authentication | Mutual FIPS 204 `ML-DSA-87` DTLS 1.3 auth, RFC 8122 `sha-384` SDP fingerprints, `rtci-turn` mTLS client CA verification & RFC 8489 SHA-256 auth |
| `CM-8` / `SR-4` | Component Inventory & Provenance | Release-attached CycloneDX 1.5 SBOM + CycloneDX 1.6 CBOM + GitHub SLSA v1 provenance attestations |
| `SA-11` | Developer Testing & Evaluation | 193 Lean 4 formal proofs (0 `sorry`) differentially tested against Rust, 184 fuzz targets, 52 historical WebRTC CVE regression tests, `cargo-deny` & `cargo-audit` |
| `AU-2` / `AU-3` / `IA-5(2)` | SIEM Audit Trails & DoD PKI CRL/OCSP | Provided by companion [`rtci-gov`](https://github.com/rtci-dev/rtci-gov) compliance crate |

### Auditor Notes (OMB M-21-07 IPv6, SCIF Relay-Only Mode & RFC 8445 ICE)

- **OMB M-21-07 (Federal IPv6-Only Mandate):** `rtci-ice`, `rtci-turn` (`turns:` TLS + UDP/TCP),
  and `rtci-turn-ebpf` natively support IPv6-only and dual-stack networks (including IPv6 RFC 1624
  incremental checksums in XDP). For SCIF / zero-LAN-leakage deployments, set
  `RTCIceTransportPolicy::Relay` so internal host interface addresses are never gathered or leaked.
- **RFC 8445 ICE `MESSAGE-INTEGRITY` (HMAC-SHA1):** WebRTC ICE connectivity checks (RFC 8445)
  mandate HMAC-SHA1 `MESSAGE-INTEGRITY` on STUN Binding checks. Under NIST SP 800-131A Rev. 2,
  HMAC-SHA1 remains approved for keyed message authentication (unlike collision-sensitive SHA-1
  digital signatures, which `rtci` rejects). When deployed in `Relay`-only mode over `turns:`
  (TLS 1.3 `TLS_AES_256_GCM_SHA384`), all ICE traffic is additionally encapsulated inside CNSA 2.0
  TLS 1.3, and `rtci-turn` enforces RFC 8489 `PASSWORD-ALGORITHM = SHA-256` +
  `MESSAGE-INTEGRITY-SHA256` on both server and client.

---

## 5. Licensing & Commercial Federal Support

- All 31 core `rtci` workspace crates are permanently open-source under **`MIT OR Apache-2.0`**.
- Government contractors, defense primes, and regulated enterprises needing turnkey ATO/STIG
  compliance automation (DoD PKI CRL/OCSP enforcement, SHA-384 hash-chained NIST SP 800-53 SIEM
  logging, runtime CBOM export, CISA self-attestation templates, and commercial licensing/SLA)
  can adopt [`rtci-gov`](https://github.com/rtci-dev/rtci-gov) (dual-licensed under
  `AGPL-3.0-only` or a flat-rate commercial contractor license).
