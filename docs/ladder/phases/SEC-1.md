## Phase `SEC-1`: Runtime Resilience, HTML Sanitization & Payload Bounds

* **Phase ID:** `SEC-1`
* **Status:** READY
* **Release:** v2.1
* **Roadmap:** WebGPU device-loss recovery, sanitized lesson imports, and share payload bounds
* **Depends On (Upstream):** `PHYS-4`
* **Depended On By (Downstream):** `6C`, `UX-2`, `UX-4`, `6E`
* **Mutation Regression:** `6A-R`, `6B`, `6D`, `PHYS-3`, `PHYS-4`, `UX-1`
* **Functional Description:**
  * **Hard scope boundary (`0` physics / compute / lesson diffs):** keep `src/sim/`, `src/webgpu/stages/`, `src/webgpu/wgsl/`, `src/webgpu/engine.ts`, `src/ui/experiments.ts`, and `lessons/*.json` at **`0` diff lines** (`npm run export:lessons` must produce `0` diff across all `14` `lessons/*.json` files and `0` `computePresetHash` drift). Keep all `14` shipped `STAGE1_EXPERIMENTS` presets, `40/40` callout `bodyHtml` strings, and existing WebGPU/Dawn tests passing without altering simulation trajectories.
  * **1. Zero-Dependency Inline HTML Sanitizer & XSS Sink Closure (`src/ui/sanitizeHtml.ts`, `src/ui/share.ts`, `src/ui/storyboard.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`):**
    * Introduce `src/ui/sanitizeHtml.ts` implementing a zero-dependency state-machine allowlist sanitizer `sanitizeInlineHtml(input: string): string` plus `escapeHtmlText(input: string): string`.
    * Allow **only** `{b, strong, i, em, code, sub, sup, br}` with **zero attributes** (shipped `STAGE1_EXPERIMENTS` callouts use `<b>` `100x`, `<code>` `48x`, `<sub>` `34x`, and bare `>` inside `<code>|H| >= 0.70</code>` on `f10-rc-lowpass`). Normalize `<br/>` to `<br>`, strip both tags and inner contents of `{script, style, iframe, object, embed, svg, math, noscript, template}` plus HTML comments (`<!--...-->`) and declarations/PIs (`<!...>`, `<?...>`), strip non-allowlisted tags (`<img>`, `<a>`, etc.) while keeping safe plain text, escape bare non-tag `<` (e.g., `f < f_c`, `|I| < 0.01 A`) to `&lt;` while preserving literal text `>` (`|H| >= 0.70`), close unclosed allowlisted tags at EOF, and iterate to a fixed point (`<= 4` passes) so nested reconstruction payloads (`<scr<script>ipt>...`) cannot bypass filtering.
    * Enforce sanitization at **all three boundaries** (import, authoring, render):
      * **Import:** `validateSerializedExperimentState` (`src/ui/share.ts`) sanitizes every `step.callouts[*].bodyHtml` in place (copy-on-change, never mutating caller input objects).
      * **Authoring:** `SimulationSession.getEffectiveSteps` and `recordStepFromView` (`src/ui/sessionController.ts`) wrap `this.getEffectiveGuidance()` in `sanitizeInlineHtml(...)` when deriving step `bodyHtml`.
      * **Render:** `StoryboardUI.renderCalloutCards` (`src/ui/storyboard.ts`) wraps both `c0.bodyHtml` (`primaryText.innerHTML`) and extra `co.bodyHtml` (`bodyEl.innerHTML`) in `sanitizeInlineHtml(...)`.
    * Replace the remaining user-string `innerHTML` sinks in `src/ui/app.ts` (`#scope-legend` probe IDs/labels, `#prediction-options` choices, and `#prediction-text` explanation) with DOM `createElement` + `textContent` helpers (`renderScopeLegend`, `renderPredictionOptions`, `renderPredictionExplanation`). Every other `innerHTML` site in `src/ui/` (`app.ts` static `UI_STRINGS.liberties`/`STAGE1_EXPERIMENTS`, `materialEditor.ts` static template, `storyboard.ts` empty clears, static card skeleton, numeric SVG leaders, and integer pager header) interpolates zero untrusted strings.
  * **2. Pre-Parse Payload Size Caps, Pre-Allocation RLE Bounds & Round-Trip Grid Alignment (`src/ui/share.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`, `index.html`):**
    * Bound all untrusted import paths (`#e=` URL hashes, JSON file uploads, `localStorage`, and programmatic `parseExperimentJson`/`decodeRleBase64Url` calls) **before** `JSON.parse` or `Uint8Array` allocation:
      * Grid caps: `MAX_SCENE_WIDTH = 140`, `MAX_SCENE_HEIGHT = 80`, `MAX_SCENE_CELLS = 11_200` (matching the existing `70x40 -> 140x80` resize test in `tests/ui/workspaceEvents.test.ts` and `112x64` RC presets, while still permitting `w, h >= 1` for micro-fixture unit tests). Align interactive resize ceilings in `sessionController.ts` (`resizeSceneNonDestructive`, `SimulationSession.resizeGrid`) and `index.html` (`#input-grid-w max="140"`, `#input-grid-h max="80"`) from `200x120`/`180x100` to `140x80` so every UI-created grid round-trips cleanly through `share.ts`.
      * RLE pre-allocation bounds in `decodeRleBase64Url(encoded, expectedLength)`: reject non-integer or out-of-range `expectedLength` (`< 0` or `> MAX_SCENE_CELLS`), reject `encoded.length > MAX_RLE_BASE64_CHARS` (`30_000`; measured worst-case `140x80` checkerboard is `11,200` runs = `22,400` bytes = `29,656` base64url chars), reject `runCount > MAX_RLE_RUNS` (`11_200`), and pre-scan cumulative run counts against `expectedLength` (rejecting `count === 0`, overflow, and underflow) **before** allocating `new Uint8Array(expectedLength)`.
      * Pre-`JSON.parse` byte/length caps: `MAX_SHARE_HASH_CHARS = 65_536` in `decodeExperimentHash` and `MAX_EXPERIMENT_JSON_BYTES = 262_144` in `parseExperimentJson` (used by `resolveLoadedSession`, `loadStorageState`, and the `#file-load-input` `change` listener, which also checks `file.size > MAX_EXPERIMENT_JSON_BYTES` prior to `FileReader.readAsText`).
      * Array & string caps in `validateSerializedExperimentState`: `MAX_PROBES = 16`, `MAX_ELECTRODES = 15` (on both `sc.electrodes` and `step.electrodeOverrides`), `MAX_STEPS = 64`, `MAX_CALLOUTS_PER_STEP = 16`, `MAX_CELL_PATCHES_PER_STEP = 64`, `MAX_PROTECT_RECTS_PER_STEP = 64`, `MAX_PREDICTION_OPTIONS = 8`, `MAX_LABEL_CHARS = 256`, `MAX_TEXT_FIELD_CHARS = 8_192`.
    * Replace blocking `alert(...)` calls in `#btn-share` and `#file-load-input` (`src/ui/app.ts`) with non-blocking `showToast(...)`, and append a `SHARE_URL_WARN_CHARS = 8_192` length warning via `formatShareLinkToast(shareUrl.length)` (largest shipped `#e=` hash is `f7b-extrinsic-doping` at `8,286` chars; `f10-rc-lowpass` is `8,053` chars) recommending `Save JSON` when long URLs risk browser truncation.
  * **3. WebGPU `device.lost` & `uncapturederror` Runtime Recovery (`src/webgpu/device.ts`, `src/ui/modals.ts`, `src/ui/app.ts`):**
    * Extend `requestSimDevice(gpu, options?)` backward-compatibly with optional `RequestSimDeviceOptions { onDeviceLost?: (info: GPUDeviceLostInfo) => void; onUncapturedError?: (error: GPUError) => void }` while preserving unconditional `console.error(...)` logging (required by `tests/webgpu/device.test.ts`), mobile-baseline `adapter.requestDevice()` limits, and `ADR-0012` Dawn `GPU` lifetime pinning.
    * Ignore `device.lost` when `info.reason === 'destroyed'` or when the lost `GPUDevice` is no longer `activeDevice` (`isCurrentDevice === false`), so intentional `destroy()` / `rebuildEngines()` teardown never shows false device-loss UI.
    * On unexpected `device.lost` (or fatal uncaptured `GPUOutOfMemoryError` / `GPUInternalError` / `/out of memory|device lost/i` errors; non-fatal uncaptured errors surface a warning toast without latching loss):
      * Latch `browserApp.deviceLost = true` and `deviceLostMessage`, call `session.pause()`, persist diverged user edits (`if (getCanvasDivergence(session).structural.length > 0) persistSession(session)`), and halt `BrowserApp.stepFrame()`, `BrowserApp.stepSingle()`, and `initApp()`'s `frame()` GPU stepping/polling/rendering without throwing unhandled rejections.
      * Render an accessible recovery overlay (`#gpu-recovery-banner`, `role="alert"`, `aria-live="assertive"`) inside `#canvas-container` (already `position: relative` in `index.html`) with a `>= 48x48 px` **`Rebuild GPU Engine`** button (`#btn-rebuild-gpu-engine`) that acquires a fresh `GPUDevice`, reconfigures the canvas context, destroys dead handles inside `try/catch`, resets diagnostic/scope buffers, rebuilds `WebGPUEngine` + `CanvasRenderer`, clears `deviceLost`, hides the banner, re-syncs probes/params/UI, and restores interactive stepping (and re-routes `rebuildEngines()` through `recoverGpuDevice()` while `deviceLost` is latched).
* **Architectural / Design Description:**
  * **Import direction:** `src/ui/ -> src/webgpu/ -> src/sim/` stays strictly inward (`sanitizeHtml.ts` imports nothing; `device.ts` imports nothing). Zero `src/webgpu/engine.ts` edits (`pollDiagnostics()` already swallows `mapAsync` rejection on teardown, and `SHADER_MODULE_CACHE` in `src/webgpu/compile.ts` is a `WeakMap<GPUDevice, ...>`).
  * **1. `src/ui/sanitizeHtml.ts` (new file with AGPLv3 SPDX + `@module` header):**
    * Exports `ALLOWED_INLINE_TAGS`, `STRIP_CONTENT_TAGS`, `escapeHtmlText(input: string): string`, and `sanitizeInlineHtml(input: string): string`.
    * Verbatim mutant-pinned snippets (`S1`, `S2`, `S3` in `docs/audits/SEC-1-mutants.json`):
      * `S1`:
        ```ts
        export const STRIP_CONTENT_TAGS: ReadonlySet<string> = new Set([
          'script',
          'style',
          'iframe',
          'object',
          'embed',
          'svg',
          'math',
          'noscript',
          'template',
        ]);
        ```
      * `S2` (inside `sanitizePass`, when emitting an opening allowlisted tag; `rawInside` holds the slice between `tagName` and `>`):
        ```ts
                out += `<${tagName}>`;
        ```
      * `S3` (inside `sanitizePass`, when `<` is not followed by ASCII alpha or `/alpha`):
        ```ts
              if (skipStack.length === 0) {
                out += '&lt;';
              }
        ```
    * Every `<` emitted by `sanitizePass` originates solely from `<br>`, `<${tagName}>`, or `</${tagName}>` for `ALLOWED_INLINE_TAGS.has(tagName)`; bare `<` becomes `&lt;`, null bytes `\0` are stripped, rawtext tags (`script`, `style`) advance past their matching `</tag>` close marker, malformed tags breaking on an unquoted inner `<` discard the malformed prefix and re-parse from the inner `<`, unclosed tags at EOF are discarded, and `sanitizeInlineHtml` iterates `sanitizePass` up to 4 passes until fixed-point equality.
  * **2. `src/ui/share.ts` (update `@scope`/`@invariants` header):**
    * Export cap constants: `MAX_SCENE_WIDTH = 140`, `MAX_SCENE_HEIGHT = 80`, `MAX_SCENE_CELLS = MAX_SCENE_WIDTH * MAX_SCENE_HEIGHT`, `MAX_RLE_RUNS = MAX_SCENE_CELLS`, `MAX_RLE_BASE64_CHARS = 30_000`, `MAX_SHARE_HASH_CHARS = 65_536`, `MAX_EXPERIMENT_JSON_BYTES = 262_144`, `SHARE_URL_WARN_CHARS = 8_192`, `MAX_PROBES = 16`, `MAX_ELECTRODES = 15`, `MAX_STEPS = 64`, `MAX_CALLOUTS_PER_STEP = 16`, `MAX_CELL_PATCHES_PER_STEP = 64`, `MAX_PROTECT_RECTS_PER_STEP = 64`, `MAX_PREDICTION_OPTIONS = 8`, `MAX_TEXT_FIELD_CHARS = 8_192`, `MAX_LABEL_CHARS = 256`.
    * Export `parseExperimentJson(raw: string): SerializedExperimentState | null`, computing UTF-8 byte length (`raw.length > MAX_EXPERIMENT_JSON_BYTES ? raw.length : new TextEncoder().encode(raw).byteLength`) and checking verbatim (`S7`):
      ```ts
        if (rawBytes > MAX_EXPERIMENT_JSON_BYTES) return null;
      ```
      before `JSON.parse(raw)` + `validateSerializedExperimentState(parsed)`. Route `loadStorageState` through `parseExperimentJson(raw)`.
    * In `decodeRleBase64Url(encoded, expectedLength)`: guard verbatim (`S4`) inside the `expectedLength` validation check:
      ```ts
        if (
          !Number.isInteger(expectedLength) ||
          expectedLength < 0 ||
          expectedLength > MAX_SCENE_CELLS
        ) {
          throw new Error(
            `Invalid expectedLength ${expectedLength}: must be an integer in [0, ${MAX_SCENE_CELLS}]`,
          );
        }
      ```
      Then guard `encoded.length > MAX_RLE_BASE64_CHARS`, decode base64url, check even length and `runCount > MAX_RLE_RUNS`, perform the pre-allocation scan verifying `count !== 0` and cumulative `totalDecoded <= expectedLength` and final `totalDecoded === expectedLength`, and only then allocate `new Uint8Array(expectedLength)` and fill.
    * In `validateSerializedExperimentState(data)`:
      * Preserve all existing `6B` (`B3`), `6D` (`D4`), `PHYS-3` (`U10`), and `PHYS-4` (`D7`) snippets verbatim.
      * Replace `sc.w > 4096 || sc.h > 4096` with `sc.w > MAX_SCENE_WIDTH || sc.h > MAX_SCENE_HEIGHT || sc.w * sc.h > MAX_SCENE_CELLS`.
      * Check verbatim (`S5`):
        ```ts
          if (!Array.isArray(s.probes) || s.probes.length > MAX_PROBES) return null;
        ```
      * Cap `sc.electrodes.length <= MAX_ELECTRODES`, `s.steps.length <= MAX_STEPS`, `step.callouts.length <= MAX_CALLOUTS_PER_STEP`, `step.protectRects.length <= MAX_PROTECT_RECTS_PER_STEP`, `step.cellPatches.length <= MAX_CELL_PATCHES_PER_STEP`, `step.electrodeOverrides` (if present, array of length `<= MAX_ELECTRODES`), `pred.options.length <= MAX_PREDICTION_OPTIONS`, label/ID fields `<= MAX_LABEL_CHARS`, and long text fields `<= MAX_TEXT_FIELD_CHARS`.
      * Sanitize each callout's `bodyHtml` via verbatim (`S8`) without mutating caller input:
        ```ts
                const cleanBody = sanitizeInlineHtml(c.bodyHtml);
        ```
        Return a shallow copy with `steps: sanitizedSteps` whenever any callout changed (cooperating cleanly with `coerceDxToNaN`).
    * In `decodeExperimentHash(hash)`: guard verbatim (`S6`) before slicing/decoding `#e=`:
      ```ts
        if (typeof hash !== 'string' || hash.length === 0 || hash.length > MAX_SHARE_HASH_CHARS) {
          return null;
        }
      ```
  * **3. `src/ui/storyboard.ts` & `src/ui/sessionController.ts` & `index.html`:**
    * `src/ui/storyboard.ts`: import `sanitizeInlineHtml` from `./sanitizeHtml.js`; preserve `UX-1:X3` untouched; replace `primaryText.innerHTML = c0.bodyHtml;` verbatim (`S9`):
      ```ts
                  primaryText.innerHTML = sanitizeInlineHtml(c0.bodyHtml);
      ```
      and `if (bodyEl) bodyEl.innerHTML = sanitizeInlineHtml(co.bodyHtml);` for extra callouts.
    * `src/ui/sessionController.ts`: clamp `resizeSceneNonDestructive` and `SimulationSession.resizeGrid` max bounds to `140` x `80` (preserving `6A-R:A3/A4`, `6B:B1/B2`, `6D:D2/D3`, `PHYS-3:U11`, `PHYS-4:D5` untouched), and wrap `this.getEffectiveGuidance()` in `sanitizeInlineHtml(...)` when building fallback/recorded step `bodyHtml` in `getEffectiveSteps()` and `recordStepFromView()`.
    * `index.html`: align `#input-grid-w` `max="140"` and `#input-grid-h` `max="80"`.
  * **4. `src/webgpu/device.ts` (update `@scope`/`@invariants` header):**
    * Export `RequestSimDeviceOptions { onDeviceLost?: (info: GPUDeviceLostInfo) => void; onUncapturedError?: (error: GPUError) => void; }` and accept optional `options?: RequestSimDeviceOptions` in `requestSimDevice(gpu: GPU, options?: RequestSimDeviceOptions)`.
    * Keep `console.error(\`WebGPU device lost (${info.reason}): ${info.message}\`);` unconditional inside `device.lost.then(...)`, followed verbatim by (`S12`):
      ```ts
          options?.onDeviceLost?.(info);
      ```
    * Attach `device.addEventListener('uncapturederror', ...)` when `typeof device.addEventListener === 'function'`, logging `console.error(...)` and invoking `options?.onUncapturedError?.(error)`.
  * **5. `src/ui/modals.ts` & `src/ui/app.ts` (update `@scope`/`@invariants` headers):**
    * `src/ui/modals.ts`: export `GPU_RECOVERY_BANNER_ID = 'gpu-recovery-banner'`, `renderGpuRecoveryBanner(detailText, onRebuild, doc?)`, and `hideGpuRecoveryBanner(doc?)`. Store the latest `onRebuild` callback per button in a module-private `WeakMap<HTMLElement, () => Promise<void> | void>` so repeated device-loss calls reuse the banner DOM node without holding stale closures. Set `role="alert"`, `aria-live="assertive"`, and `#btn-rebuild-gpu-engine` `minHeight = '48px'`, `minWidth = '48px'`. Re-export all three from `src/ui/app.ts`.
    * `src/ui/app.ts`:
      * Preserve source-pinned assertions in `tests/ui/app.test.ts`:
        * Keep the existing `@invariants` sentence (`WHEN the animation frame loop steps while \`session.running === true\` and \`session.pendingLessonPreparation\` is null...`) intact.
        * Keep `Boolean(gpuEngine.state.params.hasAcElectrode)` (non-optional `.`) inside `frame()` by gating the block with `if (session.running && !session.pendingLessonPreparation && !browserApp?.deviceLost && gpuEngine)` and gating `renderer.renderToView(...)` with `if (!browserApp?.deviceLost)`.
        * Keep `browserApp`, `workspaceController`, `boxStart`, `boxPreview` declared before `function resizeCanvas()` in `initApp()`.
        * Preserve `PHYS-4:D6` and `UX-1:X6` verbatim.
      * Export `formatShareLinkToast`, `renderScopeLegend`, `renderPredictionOptions`, and `renderPredictionExplanation`.
      * Route `resolveLoadedSession` through `parseExperimentJson(raw)`. Update `#btn-share` and `#file-load-input` to use `showToast(...)` instead of `alert(...)`, and check `file.size > MAX_EXPERIMENT_JSON_BYTES` before reading.
      * Add `deviceLost: boolean = false`, `deviceLostMessage: string | null = null`, `handleDeviceLost(info, opts?)`, `handleUncapturedGpuError(error, opts?)`, and `clearDeviceLost(doc?)` to `BrowserApp`:
        * Verbatim `S10` inside `handleDeviceLost`:
          ```ts
              if (info.reason === 'destroyed' || opts?.isCurrentDevice === false) {
                return false;
              }
          ```
        * Verbatim `S11` inside `stepFrame()`:
          ```ts
              if (
                this.deviceLost ||
                !this.session.running ||
                this.session.pendingLessonPreparation ||
                !this.gpuEngine
              ) {
          ```
        * Also return `false` from `stepSingle()` when `this.deviceLost` is true.
      * In `initApp()`: change `const renderer` to `let renderer`, track `activeDevice` + `recoveringGpu`, acquire via `acquireDevice()` wiring `onDeviceLost` / `onUncapturedError` with `isCurrentDevice: created === activeDevice` and `onRebuild: () => recoverGpuDevice()`, implement `recoverGpuDevice()` (guarded against re-entrancy), and delegate `rebuildEngines(fitCamera)` to `recoverGpuDevice()` while `browserApp?.deviceLost` is true.
  * **6. Tests & Mutation Hygiene (`tests/ui/sec1-resilience.test.ts`, `tests/ui/share.test.ts`):**
    * **Target-test rule:** NEVER target `tests/ui/app.test.ts` from `docs/audits/SEC-1-mutants.json` (`tests/ui/app.test.ts` reads `src/ui/app.ts` via `readFileSync`, triggering `target_test_reads_source`). Put all sanitizer, storyboard render, `app.ts` DOM/device-loss, and `device.ts` callback tests in a new `tests/ui/sec1-resilience.test.ts` (`0` `readFile`/`readFileSync` calls), and extend `tests/ui/share.test.ts` for RLE/JSON/hash/array/callout sanitization bounds.
    * Verify `docs/audits/SEC-1-mutants.json` (`S1`–`S12`, pre-authored and PoC-verified) plus all six `Mutation Regression` specs (`6A-R`, `6B`, `6D`, `PHYS-3`, `PHYS-4`, `UX-1`) pass `100% KILLED`, `0 SURVIVED`, `0 INVALID`.
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase SEC-1: Runtime Resilience, HTML Sanitization & Payload Bounds** per the Architectural / Design Description above.

  1. Create `src/ui/sanitizeHtml.ts` (zero-dependency inline HTML allowlist sanitizer + `escapeHtmlText`) with the exact exported symbols and verbatim `S1`–`S3` snippets.
  2. Harden `src/ui/share.ts` with pre-parse byte/length caps (`parseExperimentJson`, `MAX_SHARE_HASH_CHARS`), pre-allocation RLE bounds in `decodeRleBase64Url`, grid/array/string/electrodeOverride bounds and copy-on-change `sanitizeInlineHtml` in `validateSerializedExperimentState` (verbatim `S4`–`S8`), and route `loadStorageState` through `parseExperimentJson`. Align custom grid resize caps to `140x80` in `src/ui/sessionController.ts` and `index.html`, and sanitize derived step `bodyHtml` in `sessionController.ts` and `src/ui/storyboard.ts` (verbatim `S9`).
  3. Extend `src/webgpu/device.ts` (`RequestSimDeviceOptions`, verbatim `S12`, keeping `console.error` unconditional), add `#gpu-recovery-banner` helpers in `src/ui/modals.ts` (using a `WeakMap` for latest `onRebuild` callback and `>= 48x48 px` rebuild button), and wire `BrowserApp` device-loss / uncaptured-error handling (`S10`, `S11`), `recoverGpuDevice()`, DOM-built `renderScopeLegend` / `renderPredictionOptions` / `renderPredictionExplanation`, `formatShareLinkToast`, and non-blocking `showToast` in `src/ui/app.ts` without breaking any `tests/ui/app.test.ts` source assertions or `PHYS-4`/`UX-1` mutant snippets.
  4. Add unit/DOM resilience tests in `tests/ui/sec1-resilience.test.ts` (zero `readFile`/`readFileSync` calls) covering adversarial XSS vectors, nested reconstruction, idempotence, 40/40 shipped `STAGE1_EXPERIMENTS` byte-for-byte callout identity, safe DOM rendering of crafted probe/prediction payloads, storyboard defense-in-depth, and `device.lost` (`destroyed` ignore, stale-device ignore, unexpected pause/persist/banner/halt, `uncapturederror` fatal vs warning, recovery banner callback refresh). Extend `tests/ui/share.test.ts` for `S4`–`S8` (use space-padded valid JSON/hash payloads for `S6`/`S7` and valid `encodeRleBase64Url` over `MAX_SCENE_CELLS + 1` bytes for `S4` so mutants are killed strictly by the cap guards).
  5. Keep `src/sim/`, `src/webgpu/stages/`, `src/webgpu/wgsl/`, `src/webgpu/engine.ts`, `src/ui/experiments.ts`, and `lessons/*.json` untouched (`0` diff lines).
  6. Run verification gates (log outputs to files, never pipe through `tail`):
     - `npm run typecheck && npm test && npm run headers:audit && npm run build`
     - `npm run export:lessons && git --no-optional-locks diff --exit-code lessons/`
     - `bash scripts/test-gpu.sh` (touches `src/webgpu/device.ts`)
     - `node scripts/mutation-runner.mjs docs/audits/SEC-1-mutants.json --stage hardened` plus regression runs on `6A-R`, `6B`, `6D`, `PHYS-3`, `PHYS-4`, `UX-1` (`100% KILLED`, `0 SURVIVED`, `0 INVALID`).
     - `node scripts/audit-release.mjs --stage-c` (`0` findings).
  ```
* **Missing Information / TODOs:**
  * **Goldfish Focus:** `G1, G2, G3, G4, G5` — (G1/G2) verify zero remaining untrusted HTML sinks across `src/ui/`, check `sanitizeInlineHtml` state-machine edge cases (nested/malformed/rawtext/SVG/MathML/quote-escape/idempotence) and `40/40` shipped callout byte-identity; (G3) verify `device.lost` `destroyed` + stale-device + re-entrant recovery guards and zero violation of `ADR-0012` Dawn pinning or `frame()`/`tests/ui/app.test.ts` invariants; (G4) verify pre-parse and pre-allocation bounds in `share.ts` cannot be bypassed or reject valid `140x80` scenes / shipped presets; (G5) verify `docs/audits/SEC-1-mutants.json` (`S1`–`S12`) and `Mutation Regression: 6A-R, 6B, 6D, PHYS-3, PHYS-4, UX-1` target hygiene and snippet disjointness.
  * **Checkpoint `SEC-1-1`:** Zero-dependency `sanitizeInlineHtml` passes adversarial XSS + nested reconstruction + fixed-point idempotence + `40/40` shipped callout identity (`0` `lessons/*.json` diff), and all untrusted `src/ui/` sinks are closed.
  * **Checkpoint `SEC-1-2`:** Pre-parse JSON/hash caps, pre-allocation RLE bounds, array/string caps, and `140x80` grid round-trip alignment pass `tests/ui/share.test.ts` and `tests/ui/workspaceEvents.test.ts`.
  * **Checkpoint `SEC-1-3`:** `requestSimDevice` loss/error callbacks, `BrowserApp` `destroyed`/stale-device/stepping-halt guards, and `#gpu-recovery-banner` rebuild flow pass `tests/ui/sec1-resilience.test.ts`, `tests/webgpu/device.test.ts`, `bash scripts/test-gpu.sh`, and `12/12` hardened `SEC-1` mutants + 6 regression specs (`0 SURVIVED`, `0 INVALID`).
  * **[Handoff Note]:** Code-fit pass 2026-12-26: verified all src/ui innerHTML sinks (app.ts:1700/2148/2170, storyboard.ts:565/590, sessionController.ts:1973/2398); measured 40/40 shipped STAGE1_EXPERIMENTS callout bodyHtml tags (b/code/sub + bare '>' on f10-rc-lowpass, 0 lessons/*.json diff, 0 computePresetHash drift), max shipped #e= hash 8286 chars (f7b-extrinsic-doping), worst-case 140x80 checkerboard RLE 11200 runs / 29656 base64url chars, and 140x80 round-trip clamp alignment; disposable PoC verified npm run typecheck, npm run headers:audit, npm run build (921.8kb), npm test (63/63 files, 1250/1250 tests), 7-spec mutation-precheck (SEC-1 + 6A-R/6B/6D/PHYS-3/PHYS-4/UX-1: 56/56 OK, 0 INVALID), and SEC-1 hardened mutation run (12/12 KILLED, 0 SURVIVED, 0 INVALID), then deleted PoC.
