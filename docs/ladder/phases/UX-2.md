## Phase `UX-2`: Canvas Visual Hierarchy (Visual Review)

* **Phase ID:** `UX-2`
* **Status:** BLOCKED (SEC-1, 6C, SCI-1)
* **Release:** v2.1
* **Roadmap:** Canvas visual hierarchy polish for dopants, voltage maps, tails, field arrows, and camera framing
* **Depends On (Upstream):** `6A`, `HOTFIX-1`, `TOOLS-1`, `7A`, `SEC-1`, `6C`, `SCI-1`, `PERF-2`
* **Depended On By (Downstream):** `UX-3`, `UX-4`, `DOCS-4`
* **Mutation Regression:** `PHYS-1B2`, `PHYS-4`, `UX-1`
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02 (clean origin, 1920×855, WebGPU) plus post-`v2.0.0` Fold-In Items A–C. Each visual item is measured against the visual-encoding standard in `didactical-physics-visualization`. Lesson names map to preset ids: `L02` = `f2-field-before-flow`, `L04` = `f4-capacitor`, `L05` = `f5-inductor`, `L08` = `f8-pn-diode`. Each **Proposal** below is the requirement unless Checkpoint `UX-2-1` changes it.
    1. **Dopant ions dominate the scene.** `L08` draws acceptor and donor ions as large saturated squares (~70% of a cell) with ⊖/⊕ glyphs, drowning out electrons and hole rings.
       * **Proposal:** at most 35% of cell size and 40–60% opacity (`#FD7C8F` acceptor, `#7CD4FD` donor), with glyphs only at zoom ≥ 2.5×. Carriers must be the most salient layer.
    2. **The voltage map floods empty space.** In `L02` Step 2 and `L08` at 0 V, large vacuum areas are tinted red/blue.
       * **Proposal:** cap the potential map's opacity at 25% on vacuum cells (`matCode == 0` in `WGSL_RENDER_GRID`). Do not add a "Show in vacuum" option; the capped map still shows the field in a capacitor gap.
    3. **Battery contacts are cropped.** `L02` step index 2 (`10,14,60,34`) holds 45 of each pad's 99 cells; in `L08` step index 3 no pad cell is in the frame while pad labels remain visible.
       * **Proposal:** every step with a non-zero `sourceVoltage` frames at least 2 cell columns of each pad, enforced by a storyboard lint test in `tests/ui/` checked from `buildScene()` and each `cameraRect` (re-measure the intentional detail-zoom allowlist across all `44` post-`6C` steps at Code-Fit Pass; the pre-`6B`/`6C`/`6D` baseline had 5 intentional exceptions: `f1-materials-first-principles` 1–2, `f1-wide-vs-narrow` 2, `f5-inductor` 1, `f8-pn-diode` 3). Hide a PSU badge when its pad is outside the frame. `L02` step index 2 is not exempt and must be fixed.
    4. **Wasted canvas.** In full view the `L02` circuit fills ~20% of canvas height.
       * **Proposal:** fit full-scene `cameraRect` steps (`0,0,70,40`) to the scene's material bounding box plus a 2-cell margin. Report measured circuit height before and after.
    5. **Electron tails are noisy.** At 0 V, velocity tails render as long white streaks.
       * **Proposal:** cyan-tinted tails (`#00E5FF`), length capped and faded relative to thermal speed, so thermal motion reads as jitter and drift reads as direction.
    6. **E-field arrows add noise.** A dense arrow lattice covers conductors and semiconductors even at 0 V.
       * **Proposal:** in `WGSL_RENDER_VECTORS`, cull arrows sitting at the `max(0.2, lenScale)` length floor and arrows on conductor sites, and scale arrow density with zoom while preserving sub-linear adaptive gain.
    7. **Fold A — Dynamic Grid-Size Badge Sync (`index.html`, `src/ui/app.ts`):** replace hardcoded `64×36` static placeholders on `#top-grid-badge` (`index.html:2033`) and `#grid-badge-label` (`index.html:2070`) with `70×40`, extract shared `syncGridBadges(session, doc)` called in both `BrowserApp.updateUI` and `initApp`'s `updateUI`, sync `#grid-size-select` cleanly on non-preset dimensions (`32x20`/custom), and pin in `tests/ui/app.test.ts` and `tests/ui/ux1-desktop.test.ts`.
    8. **Fold B — Dopant Density Terminology (`index.html:2151-2155`):** align `#select-dopant-stride` option text with `(x % stride === 0 && y % stride === 0)` (`src/ui/painter.ts`, `src/sim/morph.ts`): `value="2" selected` -> `Medium 1:4 (25%)`, `value="3"` -> `Sparse 1:9 (11%)`, `value="1"` -> `Dense 1:1 (100%)`.
    9. **Fold C — Save / Share Configuration vs. Particle-State Disclosure (`src/ui/strings.ts:477-487`, `src/ui/app.ts`):** update `#btn-save-json` and `#btn-share` tooltips and toast copy to state explicitly that saved JSON and `#e=` links preserve reproducible circuit, probe, step, and world configuration (re-seeded at `t = 0`), not mid-flight particle coordinates.
* **Architectural / Design Description:**
  * Hook points: `src/webgpu/renderer.ts` and `WGSL_RENDER_GRID`, `WGSL_RENDER_VECTORS`, `WGSL_RENDER_PARTICLES` in `src/webgpu/wgsl/renderShaders.ts` (dopant radius/alpha, vacuum opacity, tail color/`tailLen`, arrow culling; `WGSL_RENDER_GRID` and `WGSL_RENDER_VECTORS` already bind `sites` with no new storage binding); PSU badges in `src/ui/overlay.ts`; camera rects in `src/ui/experiments.ts`; `index.html`, `src/ui/app.ts`, `src/ui/strings.ts` for Folds A–C & `7A` Decision `6A`; and a storyboard pad-framing lint test in `tests/ui/`.
  * Changing a `cameraRect` updates lesson data: run `npm run export:lessons` and commit `lessons/*.json` (updating `computePresetHash` as expected under `UI-1`).
  * Rendering only: never issue blocking GPU-to-CPU readbacks in playback; keep explicit WGSL struct offset comments.
  * Update `docs/UI-UX-SPEC.md` (post-`UX-0` v3.0 visual hierarchy section; dead mockup IDs and stale `src/sim/field.ts` cleanup were completed in `UX-0` / `GPU-ONLY-6`), its version reference if bumped, and module headers.
  * Visual review gate: use `node scripts/cdp-visual-check.mjs --label <name> --settle-ms <ms>` (`BypassSandbox: true`; clears `http://127.0.0.1:8124` storage on `about:blank`, never touch `localhost:8124`). Compare `L02`, `L04`, `L05`, `L08` at 1920×1080 before/after (press Run when judging motion/tails; 390×844 phone layout lands in `UX-3`). Record screenshot paths via `npm run ladder note UX-2`.
  * **Out of scope:** physics, and HUD probe math (aside from the live GPU hover telemetry slot noted below).
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-2: items 1–9 and every `[Handoff Note]`) and implement **Phase UX-2: Canvas Visual Hierarchy**.

  0. This phase changes no physics, so no `npm run measure` runs are needed.
  1. Take before-screenshots of L02, L04, L05 and L08 on clean `http://127.0.0.1:8124/` via `scripts/cdp-visual-check.mjs`. Apply item 1 to `L08` only, record a side-by-side screenshot with `npm run ladder note UX-2 "<text>"`, run `npm run ladder status-set UX-2 BLOCKED` and stop for Checkpoint `UX-2-1`. Continue when approved.
  2. Implement items 1–9 (WGSL render passes, PSU badge visibility, storyboard camera fixes + pad-framing lint test, Folds A–C, 7A Decision 6A fallback copy, and live GPU hover telemetry slot) preserving `PHYS-4` `D1`–`D3` and `PHYS-1B2` `P2`–`P5` verbatim WGSL snippets.
  3. Validate shaders with `bash scripts/test-gpu.sh` (and `wgsl-tools` MCP when available).
  4. Update `docs/UI-UX-SPEC.md` and headers; record before/after screenshot paths via `npm run ladder note UX-2`.
  5. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-2-1`:** Confirm dopant styling with the owner using a side-by-side screenshot before applying across all lessons.
  * **Goldfish Focus:** G1, G2, G3, G4, G5 — verify `PHYS-4` `D1`–`D3` and `PHYS-1B2` `P2`–`P5` mutant-snippet disjointness, `tests/gpu/renderer.test.ts` `D3 sumDeltaRed > 1.8`, zero-readback hover telemetry, Folds A–C, and post-`6C` 44-step pad-framing allowlist.
  * **[Handoff Note]:** UX-1 DONE (9d1b398): dead GPU hover phi/|E| status-bar placeholders suppressed in BrowserApp.updateHoverStatusBar (preserving formatCellTelemetry); live GPU hover telemetry readback slot (zero-stall DecodedDiagnostics / host fallback) assigned to UX-2 per docs/KNOWN-INCONSISTENCIES.md:75.
  * **[Handoff Note]:** Goldfish G2-1 Major DEFER from 7A: Decision 6A: sync in-app WebGPU fallback browser compatibility prose in index.html:2373 and src/ui/strings.ts:263 from Safari 18+ / Firefox Nightly to match README.md late-2026 guidance (Chrome/Edge 113+, Safari 26+, Firefox with WebGPU enabled); mismatch disclosed in v2.0.0 CHANGELOG.md Known Limitations.
  * **[Handoff Note]:** PHYS-4 DONE (5b6d0e1): in src/webgpu/wgsl/renderShaders.ts keep WGSL_RENDER_GRID D1 (isRhoMode/mapGain/scale above let t = tanh(abs(vVal) * scale);) and D2 (sampleConvolvedVoltage isRho/rTaps=R*sub/denom Yee-pitch 3-sigma kernel), PHYS-1B2 P2-P5 Poynting lines, plus WGSL_RENDER_PARTICLES vsNuclei D3 (strideE = select(1u, (nElec + 4095u) / 4096u, nElec > 4096u) on isDonor) verbatim so UX-2 vacuum mix(..., t * 0.72) opacity cap and dopant radius/alpha tuning stay snippet-compatible with PHYS-4-mutants.json & PHYS-1B2-mutants.json (and check tests/gpu/renderer.test.ts D3 sumDeltaRed ratio > 1.8 if screened/unscreened Donor alpha changes).
  * **[Handoff Note]:** SEC-1 closed: recovery overlay #gpu-recovery-banner (role=alert, aria-live=assertive, #btn-rebuild-gpu-engine min 48x48) renders inside #canvas-container via renderGpuRecoveryBanner/hideGpuRecoveryBanner; DOM-safe renderScopeLegend/renderPredictionOptions/renderPredictionExplanation replace app.ts innerHTML sinks; interactive grid ceiling is 140x80; cdp-visual-check --audit-layout --label sec1-after passed 40/40 checks with 0 console errors. Preserve these helpers and banner hooks in visual hierarchy work.
  * **[Handoff Note]:** PERF-2 Stage 1A (2026-12-26, DEBT-19 owner): Intel gen-12lp 1920x1080 DPR 2 (2752x1734 = 4.77 MP) benchmark on f8-pn-diode Step 4 measured VoltageMap OFF 35.24 FPS (p50=27.8 ms, GPU queue p50=107.1 ms) vs VoltageMap ON R=3 potential 7.66 FPS / rho 7.89 FPS (p50=132 ms, 169 taps/px, L07/L08 default), R=8 potential 5.20 FPS (p50=201.4 ms, 289 taps/px), and R=8 rho 1.66 FPS (p50=683.8 ms, GPU queue p50=2,738.6 ms, 1,089 taps/px); vsNuclei Donor loop (M1) measured <0.05 ms delta (37.50 vs 37.63 FPS). Close DEBT-19 in UX-2 by pre-convolving smoothed potential/rho once per frame on the (nx+1)x(ny+1) Yee node grid (<=45,241 nodes) while keeping PHYS-4 D1/D2 snippets and renderer.test.ts pixel oracles intact.
  * **[Handoff Note]:** PERF-2 landed: TimeSeriesRing.getSmoothedView, Y-T column-envelope decimation (<=4*plotW), X-Y/ghost <0.5 px decimation, WeakMap ghost smoothing cache, ProbeManager.pruneToProbes; renderScopeLegend reuses DOM nodes in place; framePacer dirty latches and 100 ms legend throttle; DEBT-19 remains OPEN on UX-2.
  * **[Handoff Note]:** 44 post-6C steps; f9-mosfet-transistor stepIndex 0..2 are intentional 2.0x-2.5x microscopic device/oxide detail zooms while stepIndex 3 1.0x frames all 3 pads.
