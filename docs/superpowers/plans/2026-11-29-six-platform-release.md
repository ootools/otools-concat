# Six-platform Release Implementation Plan

> **For agentic workers:** Use superpowers:executing-plans inline. User requested continued execution and publication; do not create branches/worktrees.

**Goal:** Publish Concat v0.1.3 with six architecture-correct, natively tested packages.
**Architecture:** Extend existing source-locked builders and native certification; keep platform packages and release policy. Pin the Windows ARM cross compiler and gate publication on all six native runs.
**Tech Stack:** Node 22, Rust, FFmpeg/x264, GitHub Actions.
**Spec:** docs/superpowers/specs/2026-11-29-six-platform-release.md

## Global Constraints
- main only; no parent pointer changes; published tags immutable.
- SDK ^0.4.0, eight locales and existing sidecar authentication unchanged.
- No emulated architecture certification or fake/borrowed media binaries.
- Windows ARM compiler 20261117 upstream archive SHA256 e7a15a49a2ea95e9f3d8a9d0cfabe5052a4b10fb4777cc54de5a8c27b64bb701.

## Review Focus
- ARM binaries must be ARM, not x64 binaries renamed with ARM suffix.
- Windows ARM DLL reports must use Windows, not Linux allowlists.
- Existing x64/macOS ARM runtime paths and deployment floors must not regress.
- Runtime metadata architecture must match the package target before formal packaging.
- Publication must never proceed after a missing/failing native job.

## Task 1: Target-aware runtime builders
Files: scripts/runtime-targets.mjs (new), portable-runtime.mjs, build-media-runtime.mjs, verify-media-runtime.mjs, runtime-metadata.mjs; tests scripts/six-platform.test.mjs.
- [x] Write unit tests for all target settings, unknown targets, native arch mismatch, Windows ARM .exe/dependency selection and metadata mismatch; observe RED.
- [x] Implement shared settings and generalize locked source builders/certifiers without weakening guards.
- [x] Run targeted tests and npm suites; observe GREEN.

## Task 2: Six-runner release gate
Files: .github/workflows/release-plugin.yml, scripts/six-platform.test.mjs.
- [x] Add failing regression for native runner coverage and all-six publish matrix.
- [x] Add native macOS Intel/Linux ARM/Windows ARM package jobs, pinned LLVM-MinGW acquisition, correct CRT flags, and both macOS UI smokes.
- [x] Run local suites/build/Rust/macOS package smoke, review diff, synchronize version and release docs.
- [x] Commit and push main; dispatch build-only run. Inspect/fix any failures before tagging.

## Task 3: Publish and prove
Files: version manifests/locks, README.md, docs/RELEASE.md, docs/VERIFICATION.md, docs/verification-v0.1.3.json.
- [x] Verify all six native jobs and artifacts; immutable v0.1.3 tag, dispatch publish workflow.
- [x] Wait for successful release/market job; independently verify public six assets, digests, target headers, identical frontend and marketplace URLs.
- [x] Record evidence, commit/push docs; report actual release/run results.

## Execution ledger
- Initial state: main clean at f204f13; remote latest v0.1.2. No six-platform work existed.
- Ruling: execute inline, directly on main — explicit workspace/user instructions. No new product decisions or UI changes required.
- Official upstream LLVM-MinGW release API checked: 20261117, Ubuntu 22.04 x64 compiler archive SHA256 pinned above.

- TDD: target module absent → expected module-not-found RED; target tests GREEN. Workflow native coverage RED → GREEN. Final local npm script suite 57/57; source suite 18/18; Rust 2/2; build and real WKWebView 8 checks, sidecar export, formal macOS pack/installed archive smoke all passed.

- Review finding (2026-11-30): Windows path.join uses backslashes; reproduced the POSIX-only test expectation with path.win32.join. Corrected the assertion to use native path.join, without changing compiler behavior.

- First CI run 46280994572: all four portable runtime builds passed; both native macOS package jobs including WebView passed; native Windows x64/ARM64 certification passed. Both Windows test jobs reproduced only the separator assertion defect before Rust/package stages.
- Independent read-only review returned no further concrete blockers. Ruling: after the test-only correction, use the full six-target publication workflow itself as the final gate; it cannot publish on a failed native package job. Do not claim six-platform release from the first run.

- Completion (2026-11-30 Asia/Shanghai): tag plugin-otools-concat-v0.1.3 at 242730c; formal run 46282370031 all 11 jobs succeeded. Six public assets downloaded and compared to GitHub digests, native executable headers and source/runtime hashes verified, frontend identical and marketplace six URLs read back at 0.1.3. Public macOS arm64 archive passed 8 real UI checks with installer-like permissions. Local negative/positive WebView regressions 6/6. Evidence: docs/verification-v0.1.3.json.
