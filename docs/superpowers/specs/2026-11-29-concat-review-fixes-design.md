# Concat WebView Review Fixes — Design

## Intent

Fix the two P2 findings from review of `b2f6ad3`: file-open/drop paths that arrive before the sidecar health check finishes must not disappear, and `smoke-webview --root` must execute the selected package's shipped frontend rather than workspace source.

## Goals

- Share one in-flight sidecar connection, keep the client private until health succeeds, and serialize import batches received during startup.
- Settle queued imports with the existing unavailable-service feedback if connection startup fails; later explicit retries remain usable.
- Load the selected root's actual `dist/index.html` and JavaScript/CSS assets in WKWebView.
- Exercise production UI startup, host file-open delivery, media import, thumbnail loading, and Unicode project persistence.
- Include negative controls proving the smoke rejects an unbound `fetch` build and missing frontend assets.

## Non-goals

- Change the sidecar HTTP/stdio protocol, installed plugin API, media rendering behavior, package/version metadata, or market/release state.
- Change the plugin's UI or language copy.
- Keep imports silently pending after a terminal connection failure; surface the existing error and allow the user to retry after reconnecting.

## Approaches

1. **Recommended — test the target package UI.** Serve the selected `root/dist` through the existing custom `otools-plugin://localhost` scheme in WKWebView. Inject only a small host bridge and DOM driver, and run positive and negative package controls. This proves the shipped bundle's real WebKit behavior and catches missing assets.
2. Extract `src/host/service.ts` into a named build chunk and test the chunk directly. This is narrower but requires a product build-layout change only for testability and omits UI integration.
3. Check for an expected string in the minified bundle. This is easy but brittle and does not demonstrate runtime behavior.

The requested fix covers both findings; use approach 1.

## Design

`connectService()` will be single-flight. `importPaths()` captures each batch, waits on an in-progress connection before reading the client, and appends its work to a serialized queue so all paths are probed once and the busy state remains accurate. A failed connection settles pending calls with the existing localized unavailable-service message and clears the in-flight marker for a later retry.

The macOS runner serves the selected package's real `dist` from a custom scheme: application JavaScript/CSS is unchanged, while the fixture adds a restrictive HTML CSP. A test-only bridge will implement the minimal SDK surface for spawning concatd, forwarding stdout/stdin/events and project-readback. An isolated-world DOM driver will deliver a host file-open event during startup, exercise the production UI, import media, and save/reopen a Unicode project. Negative package fixtures will prove a bad `fetch` receiver or absent assets cannot falsely pass.

## Constraints

- Work directly on `main`; do not create a branch or worktree.
- Do not publish, release, update market metadata, or change parent submodule pointers.
- Preserve the health-gated client and existing sidecar protocol.
- The selected package root is authoritative; never substitute workspace frontend source.


## Final implementation notes

The connection promise returns its own verified client or null, so batches from a failed attempt cannot accidentally use a subsequent retry's client. A shallow ref preserves the original service instance. The native fixture starts concatd before creating test media, allowing the existing sidecar runtime preparation to handle a fresh installation's 0644 media tools. Native integration covers that installed-permission state as well as the positive package and three negative controls. No production build-layout change was needed.
