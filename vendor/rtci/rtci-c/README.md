# rtci-c

C11 and C++17 FFI bindings for the [`rtci`](..) sans-I/O WebRTC engine.

`rtci-c` builds both a dynamic library (`cdylib`: `librtci_c.so` / `librtci_c.dylib` / `rtci_c.dll`) and a static archive (`staticlib`: `librtci_c.a` / `rtci_c.lib`), accompanied by the generated C11/C++ header [`include/rtci.h`](include/rtci.h) and a CMake package exporting `rtci::rtci`.

## Design

- **Pure sans-I/O**: `rtci-c` opens no sockets, spawns no threads, and reads no ambient clock. The caller owns the UDP sockets, event loop (`poll` / `epoll` / `kqueue` / IOCP), and monotonic microsecond clock (`now_us`).
- **Opaque handles**: `RtciConfig` and `RtciPeerConnection` are opaque pointers with explicit `*_free` destructors (`NULL`-safe).
- **Panic-safe**: every `extern "C"` entry point catches panics before crossing the FFI boundary and records human-readable diagnostics via `rtci_last_error()`.
- **Clean symbol prefix**: every exported function, type, enum, and include guard is prefixed with `rtci_` / `Rtci` / `RTCI_` (`RTCI_H`).

## Building the Rust library

```sh
# Default crypto backend (rtci-ring)
cargo build -p rtci-c --release

# Alternative crypto backend (AWS-LC)
cargo build -p rtci-c --release --no-default-features --features crypto-aws-lc-rs

# FIPS 140-3 validated module boundary (AWS-LC FIPS + CNSA 2.0 pure PQC)
cargo build -p rtci-c --release --no-default-features --features crypto-aws-lc-fips
```

## FIPS 140-3 & NSA CNSA 2.0 Controls (C11 / C++17)

When compiled with `crypto-aws-lc-rs` or `crypto-aws-lc-fips`, C/C++ embedders can enforce CNSA 2.0 (including pure FIPS 203 `ML-KEM-1024` `0x0202` + FIPS 204 `ML-DSA-87` `0x0906`) and fail-closed FIPS 140-3 verification directly via `rtci.h`:

```c
assert(rtci_is_fips_mode());
assert(rtci_fips_self_test_passed());

RtciConfig *cfg = rtci_config_new();
rtci_config_set_cnsa_2_0(cfg, /*strict_pqc_auth=*/true, /*require_pure_pqc_kex=*/true);
rtci_config_set_require_fips(cfg, true);
RtciPeerConnection *pc = rtci_pc_new(cfg, /*now_us=*/0);
```

## Building with CMake and running examples

```sh
cargo build -p rtci-c

# Shared library build + C11 and C++17 loopback examples
cmake -S rtci-c -B build-rtci-c -DRTCI_LIB_DIR="$(pwd)/target/debug"
cmake --build build-rtci-c
ctest --test-dir build-rtci-c --output-on-failure

# Static library build
cmake -S rtci-c -B build-rtci-c-static \
  -DRTCI_LIB_DIR="$(pwd)/target/debug" \
  -DRTCI_DEFAULT_STATIC=ON
cmake --build build-rtci-c-static
ctest --test-dir build-rtci-c-static --output-on-failure
```

### Installing and consuming via `find_package(rtci)`

```sh
cmake --install build-rtci-c --prefix /usr/local
```

Then in your downstream `CMakeLists.txt`:

```cmake
find_package(rtci CONFIG REQUIRED)
target_link_libraries(my_app PRIVATE rtci::rtci)
```

Or via `pkg-config`:

```sh
cc -std=c11 my_app.c $(pkg-config --cflags --libs rtci) -o my_app
```

## Examples

- [`examples/c_datachannel_loopback.c`](examples/c_datachannel_loopback.c): C11 two-peer UDP loopback DataChannel echo (text + binary) over POSIX sockets.
- [`examples/c_media_loopback.c`](examples/c_media_loopback.c): C11 two-peer UDP loopback RTP media + PLI key-frame request + W3C `getStats()` JSON + RFC 9266 DTLS channel binding + ICE restart test.
- [`examples/cpp_datachannel_loopback.cpp`](examples/cpp_datachannel_loopback.cpp): C++17 RAII wrapper + two-peer UDP loopback DataChannel echo.
- [`examples/c_browser_peer.c`](examples/c_browser_peer.c): C11 HTTP-signaled DataChannel echo server for real browser interop (`POST /offer` -> SDP answer).

## Regenerating `include/rtci.h`

The header is committed so downstream consumers do not need `cbindgen` at build time. When modifying exported FFI items in `rtci-c/src/lib.rs`, regenerate and verify the header:

```sh
scripts/check-c-header.sh --write
scripts/check-c-header.sh
```
