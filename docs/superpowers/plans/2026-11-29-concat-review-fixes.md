# Concat WebView Review Fixes Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Preserve imports received during sidecar startup and make WebView smoke tests execute the selected package's shipped UI.

**Architecture:** Make sidecar connection single-flight and serialize all media import batches behind readiness. Serve the chosen package's existing `dist` assets (test-only HTML CSP) in WKWebView, inject only a test host bridge/DOM driver, and include negative controls.

**Tech Stack:** Vue/TypeScript, Vite SSR, Node.js `node:test`, Swift `WKWebView`/`WKURLSchemeHandler`.

**Spec:** `docs/superpowers/specs/2026-11-29-concat-review-fixes-design.md`

## Global Constraints

- Work on `main`; do not create a branch or worktree.
- Do not publish, release, update market metadata, or change parent submodule pointers.
- Keep the client health-gated and preserve the sidecar protocol.
- The selected package's `dist` is authoritative; never substitute workspace frontend source.

## Review Focus

- Startup file events wait for a successful health check without publishing an unverified client — Task 1's Vite SSR tests.
- Concurrent batches retain order and stay busy until the last probe; duplicates are deduplicated — Task 1's Vite SSR tests.
- Health/probe failures settle promises and do not poison later retries/batches — Task 1's failure/retry tests.
- Smoke rejects an unbound-fetch bundle and missing package assets — Task 2's negative package controls.
- A good package runs its production UI import, thumbnail, and Unicode project round trips from its own root — Task 2's native integration.

---

### Task 1: Coordinate startup and serialized imports

**Files:**
- Modify: `src/editor/store.ts`
- Test: `scripts/store-import.test.mjs`

**Interfaces:**
- Consumes: existing exported `connectService()`, `importPaths()`, `adapter`, `client`, `serviceState`, `project`, and `importState`.
- Produces: shared connection readiness and serial import batches that settle on success/failure.

**Steps:**
- [x] Add Vite SSR tests for delayed readiness, concurrent ordered imports, failure settlement/retry, probe-error recovery, and import-before-connect behavior.
- [x] Run `node --test scripts/store-import.test.mjs`; it now passes all six regression cases after removing a duplicate queue declaration introduced while integrating parallel work.
- [x] Implement one in-flight connection promise and a serialized import queue; capture batch paths and use the ready client only after health succeeds.
- [x] Run `node --test scripts/store-import.test.mjs` and confirm all six tests pass.

**Expected:** Delayed health does not lose imports, only one connection starts, probes remain ordered, failures settle, and later retries are available.

---

### Task 2: Verify the selected package's actual frontend in WKWebView

**Files:**
- Modify: `scripts/smoke-webview.mjs`
- Modify: `scripts/fixtures/webview-smoke.swift`
- Create: `scripts/fixtures/webview-package.js`
- Create: `scripts/webview-package.integration.mjs`
- Modify: `package.json`
- Modify: `docs/VERIFICATION.md`

**Interfaces:**
- Consumes: `--root <package>` and its real `dist/index.html`, JavaScript/CSS assets, sidecar, and FFmpeg runtime.
- Produces: native smoke result naming loaded package assets and proving production UI behavior; `npm run test:webview` runs positive/negative controls.

**Steps:**
- [x] Review the custom-scheme file-serving boundary, host bridge surface, and driver assertions; ensure only selected-root `dist` assets can satisfy the test.
- [x] Run `npm run build` and `npm run smoke:webview` against the current package root.
- [x] Run `npm run test:webview`; the deliberately unbound-fetch and missing-assets packages failed as expected, while the working package completed UI import and Unicode project round trips.
- [x] Run final verification commands and document exact package coverage/limitations in `docs/VERIFICATION.md`.

**Expected:** `--root <extracted-package>` exercises its own `dist` without source substitution; known stale frontend defects and missing assets fail; working package succeeds in WKWebView.

---

### Final verification

- [x] Run `npm test` (50/50; 8 store SSR regressions).
- [x] Run `npm run test:src` (18/18).
- [x] Run `npm run build`.
- [x] Run `npm run smoke`.
- [x] Run `npm run smoke:webview` (8 production UI checks).
- [x] Run `npm run test:webview` (6/6: parent + 5 scenarios).
- [x] Run `git diff --check` and inspect the final diff for unrelated changes.


## Integration and verification ledger

- Consolidated the concurrent fixes into this plan and its linked design; removed the duplicate local plan. No branch/worktree, release, push or parent pointer change.
- `connectService(): Promise<ConcatdClient | null>` captures each attempt's result. Eight real-store SSR tests cover failed-attempt isolation and raw client identity as well as startup FIFO behavior.
- A failing identity regression plus build error exposed Vue deep-ref unwrapping; `shallowRef` preserves the service instance and resolves both.
- Corrected the Swift evaluation call to the supported page-world callback overload; only host replies/events run in that world. The DOM driver/report channel remains isolated.
- Raw-extraction validation exposed EACCES when fixture creation preceded sidecar startup. Added a failing native installed-permissions case, then moved fixture generation until concatd emits its first stdout after preparing tools.
- Negative controls reject the known receiver defect, missing assets and dist symlink escape; the old installed package is also rejected. The good build and host-permission-normalized extracted `.oplg` both pass 8 UI checks.
- Final verification: 50 script tests, 18 source tests, build, service smoke (2 s H.264/AAC), WebView smoke, 6 native integration tests, local pack/verify and extracted-package UI smoke all passed. Coverage limits and the existing Vite warning are recorded in `docs/VERIFICATION.md`.
