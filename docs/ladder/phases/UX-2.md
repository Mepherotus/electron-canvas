## Phase `UX-2`: Canvas Visual Hierarchy (Visual Review)

* **Phase ID:** `UX-2`
* **Status:** READY
* **Release:** v2.1
* **Roadmap:** Canvas visual hierarchy polish for dopants, voltage maps, tails, field arrows, and camera framing
* **Depends On (Upstream):** `6A`, `HOTFIX-1`, `TOOLS-1`, `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02 (clean origin, 1920×855, WebGPU). Each item is measured against the visual-encoding standard in the `didactical-physics-visualization` skill. Lesson names map to preset ids: `L02` is `f2-field-before-flow`, `L04` is `f4-capacitor`, `L05` is `f5-inductor`, `L08` is `f8-pn-diode`. Each **Proposal** below is the requirement unless Checkpoint `UX-2-1` changes it.
    1. **Dopant ions dominate the scene.** `L08` draws acceptor and donor ions as large saturated squares (about 70% of a cell) with ⊖/⊕ glyphs, which drowns out the electrons and hole rings the lesson is about. The standard asks for subtle fixed background dots (`#FD7C8F` acceptor, `#7CD4FD` donor).
       * **Proposal:** at most 35% of cell size and 40–60% opacity, with glyphs only at zoom ≥ 2.5×. Carriers must be the most salient layer.
    2. **The voltage map floods empty space.** In `L02` Step 2 and `L08` at 0 V, large vacuum areas are tinted red/blue.
       * **Proposal:** cap the potential map's opacity at 25% on vacuum cells (`matCode == 0` in `WGSL_RENDER_GRID`). Do not add a "Show in vacuum" option: it would need a new layer bit, a control and a saved field, and the capped map still shows the field in a capacitor gap.
    3. **Battery contacts are cropped.** The `L02` step index 2 camera (`10,14,60,34`) holds 45 of each pad's 99 cells; in `L08` step index 3 no pad cell is in the frame while the pad labels are visible.
       * **Proposal:** every step with a non-zero `sourceVoltage` frames at least 2 cell columns of each pad. Add a storyboard lint test in `tests/ui/` that checks this from `buildScene()` and each `cameraRect`.
       * **Allowed exceptions:** measured on 2026-11-04, 5 of the 20 steps with a non-zero `sourceVoltage` frame no cell of at least one pad, on purpose, because they zoom into a detail: `f1-materials-first-principles` step indices 1 and 2, `f1-wide-vs-narrow` 2, `f5-inductor` 1, `f8-pn-diode` 3. List exactly these five in the lint test as an allowlist with a one-line reason each. Hide a PSU badge when its pad is outside the frame, so a detail view never shows a label without its pad. `L02` step index 2 is not on the list and must be fixed.
    4. **Wasted canvas.** In full view the `L02` circuit fills about 20% of the canvas height.
       * **Proposal:** the 6 steps with `cameraRect` `0,0,70,40` fit the scene's material bounding box plus a 2-cell margin. Expect a modest gain, not a full-height circuit: `L02` spans 62 of 70 cells, so its width limits the zoom. Report the measured circuit height before and after.
    5. **Electron tails are noisy.** At 0 V, velocity tails render as long white streaks that dominate the picture.
       * **Proposal:** cyan-tinted tails (`#00E5FF`), length capped and faded relative to thermal speed, so thermal motion reads as jitter and drift reads as direction.
    6. **E-field arrows add noise.** A dense arrow lattice covers conductors and semiconductors even at 0 V.
       * **Proposal:** in `WGSL_RENDER_VECTORS`, cull arrows that sit at the `max(0.2, lenScale)` length floor and arrows on conductor sites, and scale arrow density with zoom. Keep the sub-linear adaptive gain from the skill.
* **Architectural / Design Description:**
  * Hook points: `src/webgpu/renderer.ts` and `WGSL_RENDER_GRID`, `WGSL_RENDER_VECTORS` and `WGSL_RENDER_PARTICLES` in `src/webgpu/wgsl/renderShaders.ts` (dopant radius and alpha, vacuum opacity, tail colour and `tailLen`, arrow culling); PSU badges in `src/ui/overlay.ts`; the camera rects in `src/ui/experiments.ts`; and a new storyboard lint test in `tests/ui/`.
  * Changing a `cameraRect` changes the lesson data: run `npm run export:lessons` and commit `lessons/*.json`. It also changes `computePresetHash`, so an edited snapshot of those lessons shows `Outdated copy`. That is the intended `UI-1` behaviour, not a bug.
  * Rendering only: never read back from the GPU during playback, and keep explicit WGSL struct offset comments.
  * Update `docs/UI-UX-SPEC.md` (visual hierarchy section, v2.3), its version reference in `AGENTS.md`, and the headers.
  * Visual review gate: open the app on a clean origin (`http://127.0.0.1:8124/`), clear that origin's `localStorage` / IndexedDB / Cache Storage, hard-reload, and confirm the default preset loads. Never clear storage on `localhost:8124`, which holds the owner's edited canvases. Capture before/after screenshots at 1920×1080 and at a 390×844 viewport (an iframe of that size works when the window cannot shrink), and list them with `npm run ladder note <ID> "<what changed, screenshot paths>"`. Compare `L02`, `L04`, `L05` and `L08` at the same camera before and after.
  * **Out of scope:** physics, and HUD numbers.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-2: items 1–6) and implement **Phase UX-2: Canvas Visual Hierarchy**.

  0. This phase changes no physics, so no `npm run measure` runs are needed.
  1. Take before-screenshots of L02, L04, L05 and L08 on a clean `127.0.0.1` origin (follow the visual review gate). Apply item 1 to `L08` only, record a side-by-side screenshot with `npm run ladder note UX-2 "<text>"`, run `npm run ladder status-set UX-2 BLOCKED` and stop for Checkpoint `UX-2-1`. Continue when the owner has answered.
  2. Implement items 1–6 in the renderer and WGSL render passes, plus the storyboard camera fixes and the pad-framing lint test. Rendering changes must not alter any simulation number (`npm test` unchanged).
  3. Validate shaders with `npm run test:gpu` (and the wgsl-tools MCP when available).
  4. Update `docs/UI-UX-SPEC.md` (v2.3 visual hierarchy) and the headers, and record before/after screenshot paths via `npm run ladder note UX-2 "<text>"`.
  5. Run `npm run export:lessons`, then `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-2-1`:** Confirm the dopant styling with the owner, using a side-by-side screenshot, before applying it across all lessons.
  * **[Handoff Note]:** From HOTFIX-1: main test suite restored to 68/68 green.
  * **[Handoff Note]:** Code-fit pass 2026-11-04: verified render hook points and that WGSL_RENDER_GRID and WGSL_RENDER_VECTORS can read site materials without a new binding; measured pad framing and material bounds from buildScene for all 24 steps. Screenshots from the 2026-11-02 review were not retaken, so each visual claim is unverified until prompt step 1.
  * **[Handoff Note]:** Elephant task before this phase's Goldfish review (2026-11-05): clean up docs/UI-UX-SPEC.md. Four ids exist only in the mockup: #group-source-toggle (§1.1), #btn-close-world-settings, #why-world-list and #btn-close-why-world (§1.2). Stale names: ensureMaterialEditorDom (wrong case), ScopeRenderer, springK, and src/sim/fields.ts, which is src/sim/field.ts. Re-check each against the code first. The §5.2 callout states go to UX-0, not here. This is also the time to rerun this phase's code-fit items, because TOOLS-1 changes its visual gate: use scripts/cdp-visual-check.mjs.
  * **[Handoff Note]:** TOOLS-1 delivered scripts/cdp-visual-check.mjs (and scripts/cdp-visual-check.d.mts). Run 'node scripts/cdp-visual-check.mjs --label <name>' with BypassSandbox: true (writes artifacts/visual/<name>-1920x1080.png and artifacts/visual/<name>-390x844.png after clearing http://127.0.0.1:8124 storage on about:blank and polling for #experiment-select options), or import 'runVisualCheck(options, transport)' from 'scripts/cdp-visual-check.mjs'.
  * **[Handoff Note]:** Elephant audit of TOOLS-1 (2026-11-05): before this phase's visual gate, add a --settle-ms option to scripts/cdp-visual-check.mjs, waiting after readiness and after each viewport change and collecting errors throughout, with a test. Today a run ends about 1 s after start on a paused app, so a later error is missed. Press Run before judging the canvas, and do not use the reload option until it waits for the old document to go. The 390x844 canvas stays empty until UX-3, so review canvas changes at 1920x1080 and do not count the phone shot as evidence.
  * **[Handoff Note]:** GPU-ONLY-7 review 2026-11-10: no CPU or parity instruction here, so the spec is unchanged. Two stale items for the code-fit rerun: the 2026-11-04 code-fit note predates the solver deletion, and the UI-UX-SPEC cleanup note names src/sim/field.ts, which GPU-ONLY-6 deleted (its arrays are in src/sim/setupGrid.ts).
  * **[Handoff Note]:** UX-0 DONE (UI-UX-SPEC.md v3.0): dead mockup IDs and stale symbol cleanup completed in UX-0; GPU hover phi/|E| status-bar telemetry remains ownerless pending UX-1 decision (KNOWN-INCONSISTENCIES.md §2.4).
  * **[Handoff Note]:** UX-1 DONE (9d1b398): dead GPU hover phi/|E| status-bar placeholders suppressed in BrowserApp.updateHoverStatusBar (preserving formatCellTelemetry); live GPU hover telemetry readback slot assigned to UX-2 per docs/KNOWN-INCONSISTENCIES.md:75.
  * **[Handoff Note]:** Goldfish G2-1 Major DEFER from 7A: Decision 6A: sync in-app WebGPU fallback browser compatibility prose in index.html:2373 and src/ui/strings.ts:263 from Safari 18+ / Firefox Nightly to match README.md late-2026 guidance (Chrome/Edge 113+, Safari 26+, Firefox with WebGPU enabled); mismatch disclosed in v2.0.0 CHANGELOG.md Known Limitations.
  * **[Handoff Note]:** PHYS-4 DONE (5b6d0e1): in src/webgpu/wgsl/renderShaders.ts keep WGSL_RENDER_GRID D1 (isRhoMode/mapGain/scale above let t = tanh(abs(vVal) * scale);) and D2 (sampleConvolvedVoltage isRho/rTaps=R*sub/denom Yee-pitch 3-sigma kernel) plus WGSL_RENDER_PARTICLES vsNuclei D3 (strideE = select(1u, (nElec + 4095u) / 4096u, nElec > 4096u) on isDonor) verbatim so UX-2 vacuum mix(..., t * 0.72) opacity cap and dopant radius/alpha tuning stay snippet-compatible with PHYS-4-mutants.json (and check tests/gpu/renderer.test.ts D3 sumDeltaRed ratio > 1.8 if screened/unscreened Donor alpha changes).
