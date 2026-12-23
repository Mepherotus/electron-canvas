## Phase `TOOLS-1`: Reusable CDP Visual Check Helper

* **Phase ID:** `TOOLS-1`
* **Status:** DONE
* **Release:** internal
* **Depends On (Upstream):** `HOTFIX-2`
* **Depended On By (Downstream):** `UX-2`, `7A`
* **Functional Description:**
  * **Problem (Antigravity adversarial review, November 2026):** every visual gate hand-writes a raw CDP script. The `HOTFIX-2` worker did, and its script read app state before `initApp` had finished. `electron-canvas_chrome-devtools` and `electron-canvas_playwright-webgpu` now work, but a multi-step gate through them takes many separate tool calls, and neither exposes CDP `Storage.clearDataForOrigin`.
  * **Deliverable:** `scripts/cdp-visual-check.mjs`, usable as a command and as an importable module (`runVisualCheck(options, transport)`), so `UX-2`, `UX-0`, `UX-1` and `UX-3` share one tested sequence.
  * **Command:** `node scripts/cdp-visual-check.mjs [--url http://127.0.0.1:8124/] [--cdp http://127.0.0.1:9222] [--out artifacts/visual] [--label <name>] [--timeout-ms 20000]`. Screenshots go to `<out>/<label>-<width>x<height>.png`. `artifacts/` is gitignored. Print each path and a one-line result.
  * The sequence, each step measured in the review: `PUT /json/new?about:blank`, `GET /json/activate/<id>`, `Storage.clearDataForOrigin` for `http://127.0.0.1:8124` while on `about:blank`, `Page.navigate`, wait for the app, set each viewport with `Emulation.setDeviceMetricsOverride` (1920×1080 and 390×844), `Page.captureScreenshot`, and `GET /json/close/<id>` in a `finally`.
  * **Waiting for the app:** `Page.navigate` and `Page.reload` return before `initApp` finishes. After each, poll until `#experiment-select` has options or `getComputedStyle(#webgpu-fallback).display` is not `none`, with a stated timeout that fails the run. The overlay is always in the DOM, so its presence proves nothing. If it is shown, fail the run: a screenshot of the overlay reviews nothing.
  * **Reporting:** collect `Runtime.exceptionThrown`, `console.error` calls and `Log.entryAdded` entries at level `error`, and exit non-zero if any occurred. Warnings are listed but do not fail the run: a clean load logs one `powerPreference` warning on Windows.
  * **Safety:** refuse any `--url` or `--cdp` whose hostname is not exactly `127.0.0.1`, before any request is sent, so the helper can never clear storage on `localhost:8124`, which holds the owner's edited canvases. Clear the origin of `--url`.
* **Architectural / Design Description:**
  * Use Node's built-in `fetch` and `WebSocket`. Add no dependency.
  * Inject the transport, so tests can drive the sequence with a fake CDP endpoint. `tests/scripts/cdp-visual-check.test.ts` covers the step order, the readiness poll and its timeout, the `127.0.0.1` refusal, tab cleanup after a failure, and a non-zero exit on a page error.
  * Run it with `BypassSandbox: true` in Antigravity (Worker Contract item 5).
  * Add `scripts/cdp-visual-check.d.mts` for everything the test imports. `tsconfig.json` has no `allowJs`, so without it `npm run typecheck` cannot type the import. `scripts/mutation-runner.d.mts` is the pattern.
  * Document the command in `AGENTS.md` §1, and leave a `ladder note` for the elephant to point Worker Contract item 5 at it. Give the script a `@module` header in the format of `scripts/mutation-runner.mjs` (`AGENTS.md` §3). `npm run headers:audit` reads `.ts` files only, so it will not check this header; the drift audit reads it.
  * **Out of scope:** changing the MCP servers, and any app code.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 50 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (Phase TOOLS-1) and implement **Phase TOOLS-1: Reusable CDP Visual Check Helper**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test or skip one; if a target cannot be met, record the measured values with `npm run ladder note TOOLS-1 "<text>"`, run `npm run ladder status-set TOOLS-1 BLOCKED` and stop, leaving your work in place; never revert it.
  1. Write `tests/scripts/cdp-visual-check.test.ts` first, against an injected fake transport.
  2. Implement `scripts/cdp-visual-check.mjs` with its header and `scripts/cdp-visual-check.d.mts`.
  3. Run it for real on the clean `http://127.0.0.1:8124/` origin, at both viewports, and record the output paths with `npm run ladder note TOOLS-1 "<text>"`.
  4. Update `AGENTS.md` §1, and record the Worker Contract change for the elephant with `npm run ladder note TOOLS-1 "<text>"`.
  5. Run `npm run typecheck && npm test && npm run headers:audit && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-1-1`:** Before the handoff, the elephant runs the code-fit pass on this phase and decides whether a Goldfish review is worth it for a tooling phase this small.
  * **[Handoff Note]:** Scheduled 2026-11-05 from the `HOTFIX-2` tooling friction and claim C5 of `.agent/tmp/antigravity-friction-review.md`. `UX-2` waits for this phase so its visual gate uses the helper.
  * **[Handoff Note]:** Code-fit pass 2026-11-05: #experiment-select and #webgpu-fallback exist, app.ts fills the select after the first WebGPUEngine.create, and no top-level await follows that in initApp. Node 24 has fetch and WebSocket, tests/scripts is in the npm test include, and artifacts/ is ignored. Run live on Chrome 157 against the clean 127.0.0.1:8124 origin: PUT /json/new, /json/activate, Storage.clearDataForOrigin on about:blank, Page.navigate and /json/close all worked; the app was ready in 639 ms with 12 options, overlay hidden, 0 exceptions and 1 Log warning (powerPreference). The spec above now states the command, the fallback failure, the error levels, the .d.mts file and the headers:audit limit. Goldfish skipped: elephant decision under TOOLS-1-1, because this is a small tooling phase with no app code and its sequence was run live here.
  * **[Handoff Note]:** Live CDP visual check executed via 'node scripts/cdp-visual-check.mjs --label tools-1' against clean http://127.0.0.1:8124/ origin on Headless Chrome (127.0.0.1:9222): output paths artifacts/visual/tools-1-1920x1080.png (227 KB) and artifacts/visual/tools-1-390x844.png (8.2 KB). Result: PASS url=http://127.0.0.1:8124/ preset=f2-field-before-flow options=12 screenshots=2 errors=0 warnings=1 ([Log.warning] powerPreference ignored on Windows). Updated AGENTS.md §1 to document 'node scripts/cdp-visual-check.mjs'; for the elephant: point Worker Contract item 5 in docs/IMPLEMENTATION-LADDER.md at 'node scripts/cdp-visual-check.mjs [--url http://127.0.0.1:8124/] [--cdp http://127.0.0.1:9222] [--out artifacts/visual] [--label <name>] [--timeout-ms 20000]' (or import 'runVisualCheck(options, transport)' from 'scripts/cdp-visual-check.mjs') with BypassSandbox: true.
  * **[Handoff Note]:** Elephant drift audit (2026-11-05): PASS. Spec, tests and header match the helper. Live on Chrome 157: 3 of 3 runs PASS at about 1 s, no tab left open, and localhost, an unreachable page and an unreachable CDP port each exit 1. Both git commands and the live run used BypassSandbox: true, and the transcript has no git push. The 390x844 screenshot shows an empty canvas in every run, including a direct load at that size: that is the 0 px canvas UX-3 owns, not a helper fault.
