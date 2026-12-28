---
title: DTLS, SRTP and crypto providers
slug: crypto
lead: DTLS 1.2 and 1.3 secure every connection and export the SRTP keys; SRTP and SRTCP protect media. All cryptography goes through a pluggable provider, chosen per peer connection.
---

## Crypto providers

All cryptography goes through a pluggable `RTCCryptoProvider`. Two built-in providers ship with
the crate and the Cargo features are **additive**: enabling both builds, and `ring` is preferred
when both are on.

@code rtci README.md "Crypto providers"

There is **no process-global provider to install**. The provider is selected per peer connection
through `SettingEngine::set_crypto_provider` (or `SettingEngineBuilder::with_crypto_provider`), so
two peer connections in one process may use different ones.

Applications needing OpenSSL, a FIPS-validated module, an HSM or a platform backend can implement
the public traits themselves and validate the result against the bundled conformance suite,
`rtci_crypto::conformance::assert_provider`, behind the `test-support` feature of `rtci-crypto`:

@code rtci rtci-crypto/README.md "rtci-crypto"

With neither backend enabled, applications construct their own `Arc<dyn RTCCryptoProvider>` and
`default_provider()` returns `CryptoError::NoDefaultProvider`. `rtci-crypto` owns the primitives and
opaque keyed state; DTLS, SRTP, STUN, certificate policy and wire-format composition remain in
their protocol crates.

## DTLS

[`rtci-dtls`](/docs/api/rtci-dtls) implements DTLS 1.2 (RFC 6347) and DTLS 1.3 (RFC 9147, no
0-RTT, no resumption across processes), `use_srtp` (RFC 5764) and the export of SRTP keying
material, the extended master secret (RFC 7627), renegotiation indication (RFC 5746), connection
identifiers for DTLS 1.2 (RFC 9146), session tickets (RFC 5077), and the certificate fingerprint
rules of RFC 8122 and RFC 8827. Applications normally get DTLS from `rtci`, which configures it
from the peer connection's certificates and fingerprints.

In the peer connection, renegotiation is refused (RFC 8827 section 6.5 forbids it in WebRTC, and
DTLS 1.3 removed it). Certificates are `RTCCertificate`s
([`peer_connection::certificate`](/docs/api/rtci#rtci-peer-connection-certificate)), given in the
configuration with `RTCConfigurationBuilder::with_certificates`.

Interop cells at the release negotiate DTLS 1.2 with Pion and aiortc and DTLS 1.2 or 1.3 with
str0m, in either role ([Interoperability](/docs/interop)).

## Key exchange

DTLS 1.3 offers hybrid post-quantum key exchange (RFC 10024) by default, on both built-in crypto
providers: aws-lc-rs through AWS-LC, ring through RustCrypto's pure-Rust `ml-kem`. A handshake
recorded today cannot be decrypted later with a quantum computer, and a hybrid is never weaker
than its classical curve alone.

By default a DTLS 1.3 client offers, most preferred first,
`[X25519MLKEM768, SecP384r1MLKEM1024, secp256r1, x25519, secp384r1]`, with key shares for
X25519MLKEM768 (code point 0x11EC) and secp256r1. SecP384r1MLKEM1024 (P-384 ECDH and ML-KEM-1024,
0x11ED) is listed without a share, so a server that has it and not X25519MLKEM768 may choose it
with a HelloRetryRequest. The X25519MLKEM768 share makes the ClientHello two datagrams at the
default MTU. A server takes the first of the client's groups that it has a share for. The same
hybrids, X25519MLKEM768 first, are offered by TURN over DTLS and by TURN over TLS (the engine's
rustls providers).

Two settings change this, on `DtlsSettings` (via `SettingEngine::builder().dtls(|d| ...)`) for a
peer connection and on `dtls::config::ConfigBuilder` for `rtci-dtls` used on its own:

- `DtlsSettings::with_prefer_post_quantum_1024(true)` puts SecP384r1MLKEM1024 first with its key
  share (1665 bytes) and keeps X25519MLKEM768's share second, so a peer with either hybrid answers
  without a HelloRetryRequest. The ClientHello becomes three datagrams instead of two. It changes
  what this side offers as the client, not what it picks as the server. It also covers TURN over
  DTLS and TURN over TLS; for rustls used on its own,
  `dtls::rustls_provider::ring_crypto_provider_prefer_post_quantum_1024` and
  `aws_lc_rs_crypto_provider_prefer_post_quantum_1024` are the same setting.
- `DtlsSettings::with_require_post_quantum_key_exchange(true)` (off by default) makes a hybrid the
  only key exchange accepted. This side then speaks DTLS 1.3 only and offers X25519MLKEM768 and
  SecP384r1MLKEM1024 alone, with a key share for each, in the order `with_prefer_post_quantum_1024`
  gives them. As the server it refuses a client that offers neither with `insufficient_security`
  (RFC 8446 section 6.2); as the client it refuses a ServerHello that selects anything else
  (`illegal_parameter`) or DTLS 1.2 (`protocol_version`), and the transport goes to `Failed`. A
  configuration that cannot offer the hybrids (a provider without ML-KEM, `rtci-dtls`'s
  `with_post_quantum_key_share(false)`, versions that do not reach DTLS 1.3) does not build. It
  covers the peer connection's DTLS, TURN over DTLS, and TURN over TLS / `stuns:` (rustls): the
  client offers TLS 1.3 alone with the two hybrids alone (no classical key share) and fails a
  handshake with a server that has neither, so such a TURN server is not used. For rustls used on
  its own, `dtls::rustls_provider::require_post_quantum_key_exchange(provider)` retains a
  provider's key exchange groups to the hybrids (`is_post_quantum_hybrid` tells them apart). It is
  for peers known to have the hybrids, where it closes the classical fallback a configuration
  error or a downgrade would otherwise take silently. Among the browsers below that is Chromium
  and Firefox; a call to WebKit, which offers no hybrid for WebRTC, fails with it on.

With browsers, measured in the release gate's interop run (Playwright 1.64.1 on Linux; the group is
rtci's `tlsGroup`): Chromium 156 and Firefox 157 negotiate DTLS 1.3 with X25519MLKEM768 with rtci
in both DTLS roles, so such a call is keyed by the hybrid. WebKit 27.2 negotiates DTLS 1.3 with a
classical group (secp256r1 when it offers, x25519 when rtci does): it offers no hybrid for WebRTC.
The interop matrix records the group per browser build on every run
([Interoperability](/docs/interop#browsers-dtls-version-and-key-exchange-group)). Browser
authentication is classical (ECDSA certificates) in every case.

## Post-quantum authentication, CNSA 2.0 and FIPS 140-3

Between `rtci` peers built with `crypto-aws-lc-rs` or `crypto-aws-lc-fips` (FIPS 140-3 mode,
routing all cryptographic primitives through AWS-LC's validated FIPS module), `rtci` {{rtci.version}}
adds FIPS 204 **`ML-DSA-87`** (`0x0906`) DTLS 1.3 authentication and certificate generation
(`RTCCertificate::generate(..., SignatureScheme::MlDsa87, ...)`), and the strict NSA CNSA 2.0
policy via `SettingEngineBuilder::with_cnsa_2_0(Cnsa20Policy::strict())` (or
`Cnsa20Policy::transitional()`), locking DTLS 1.3, `SecP384r1MLKEM1024`,
`TLS_AES_256_GCM_SHA384`, `SRTP_AEAD_AES_256_GCM`, `sha-384` SDP fingerprints, and TURN-over-TLS.
See [CNSA 2.0, FIPS 140-3 & ML-DSA-87](/docs/cnsa-2-0).

What stays classical by default: DTLS 1.2's key exchange (an ECDHE curve; a DTLS 1.2 client refuses
a ServerKeyExchange over a curve it did not offer), and default self-signed certificates (ECDSA
P-256, for WebRTC browser compatibility).

The group a transport negotiated is in the statistics as `tlsGroup`, read with
`RTCStatsReport::tls_group(transport_id)` ([Statistics](/docs/statistics#key-exchange-group)).

## SRTP and SRTCP

[`rtci-srtp`](/docs/api/rtci-srtp) encrypts and authenticates RTP and RTCP with the protection
profiles DTLS-SRTP negotiates: RFC 3711, AES-GCM (RFC 7714), AES-192 and AES-256 counter mode (RFC
6188), keys from DTLS-SRTP (RFC 5764), Cryptex (RFC 9335) and header extension encryption (RFC
6904), with replay protection, rollover counter tracking, key lifetimes and rekeying.

Whether Cryptex is negotiated follows the configuration's `rtpHeaderEncryptionPolicy` (W3C
webrtc-extensions 10.2; default "negotiate"):
`RTCConfigurationBuilder::with_rtp_header_encryption_policy`.

## Key erasure

[docs/key-erasure.md](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/docs/key-erasure.md)
lists each piece of key material the DTLS and SRTP code holds, where it lives, and whether it is
erased, per provider, with the test behind each answer. ring does not erase its own key objects;
since 0.2 the ring provider keeps them in an allocation that is overwritten after the drop. The CI
job `key_residue` searches dead stack frames for SRTP and DTLS keys in unoptimised and optimised
builds. The document also states the limits: for example, ring's RSA key pair keeps its private
limbs in heap allocations of ring's own, which the crate cannot reach, and the AWS-LC provider's
HMAC states are not erased from the stack.

## Security reports

Security problems are reported privately, as
[SECURITY.md](https://github.com/rtci-dev/rtci/blob/{{rtci.tag}}/SECURITY.md) describes.
