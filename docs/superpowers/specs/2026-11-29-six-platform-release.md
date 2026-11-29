# Concat six-platform v0.1.3 release

Continue the user's authorized commit/publish work on main. Deliver native packages for macOS arm64/x64, Windows x64/arm64 and Linux x64/arm64. Do not move v0.1.2 or edit parent submodule pointers. Preserve eight locales, SDK ^0.4.0, sidecar authentication and the existing editor.

Extend the existing source-locked FFmpeg/x264 build rather than download third-party media binaries. macOS builds natively on Apple Silicon and Intel. Linux builds natively on each architecture. Windows x64 retains MinGW; Windows ARM64 uses a SHA256-pinned upstream LLVM-MinGW cross compiler, then executes/certifies on a native Windows ARM64 runner. Runtime dependency reports, licenses, corresponding source archives and checksums remain mandatory. Both macOS packages retain deployment target 12.0 and ad-hoc signature verification.

Each of six runners must validate process architecture, run source/build/Rust tests, native relocated H.264/AAC encode/probe/decode, service smoke and installer-like package smoke. macOS additionally runs the real compiled frontend WKWebView smoke. Publication depends on every package job; URLs derive from the six-target matrix, not optimistic support flags. Release/market readback must verify six assets and URLs before claiming completion.
