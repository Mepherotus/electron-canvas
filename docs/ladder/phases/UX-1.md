## Phase `UX-1`: Guided-Lesson Chrome & Information Design (Visual Review)

* **Phase ID:** `UX-1`
* **Status:** BLOCKED (6A-R, UX-0, PHYS-3)
* **Depends On (Upstream):** `PARITY-1`, `UI-1`, `6A-R`, `HOTFIX-2`, `UX-0`, `PHYS-3`
* **Depended On By (Downstream):** `UX-3`, `7A`
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02, on a clean `127.0.0.1` origin at 1920×855, WebGPU, lessons `L02`, `L04` and `L08`. Each item below is a proposal with the evidence behind it, ordered by impact on learning.
    1. **Authoring tools appear in guided lessons.** The left column shows Grid Size, Material Brushes (Pen / Box / Wire / Loop, Stamps, Dopant Density, Auto-Insulate), Fit View and **Clear Canvas** in `L02`, whose `uiProfile.visibleBrushes` is `[]`, and in `L04` / `L08`. A destructive Clear Canvas inside a lesson invites accidental loss.
       * **Proposal:** in guided lessons (a storyboard is present and Teacher Unlock is off), turn the left column into a lesson panel (mission, prediction, step list, guidance) and hide the authoring sections. Show Clear Canvas only in the sandbox or Teacher mode.
    2. **Step tabs are clipped at both ends, mid-word:** "hermal Motion vs. Net Current (", "urface Charges Steer the Interior", "caling Voltage & Reversing Pola".
       * **Proposal:** numbered pills ("1 Thermal motion") built from a new `LessonStep.shortLabel` of at most 24 characters, with the full label in the tooltip and callout. Truncate only at the end.
    3. **Callouts cover the circuit.** The `L04` Step 1 callout covers the right lead and `ContactPlus`; the `L08` Step 1 callout covers the top-left of the P region.
       * **Proposal:** the callout placement scorer treats every non-vacuum cell in view as an obstacle by default (extend `protectRects`). When no free slot exists, dock the callout in the lesson panel instead.
    4. **The mission and prediction card is not visible** on first load of `L02` / `L04` / `L08` (it did show for `f6`). Predict-observe-explain needs the prediction before Run.
       * **Proposal:** show the prediction card at Step 1 until it is answered or dismissed. Check whether it is hidden by step application.
    5. **PSU labels confuse.** The pads read "PSU #1: −4.0 V" / "PSU #2: +4.0 V" while the slider says 8 V. In `L08` the labels float at the bottom of the canvas while the pads themselves are off-screen.
       * **Proposal:** label each pad with its polarity and potential ("− terminal · −4 V"), anchor labels to the visible pad edge, and show "8 V across" once next to the slider.
    6. **Irrelevant readout:** the band dock shows "W_dep = 0.0 cells" in metal-only lessons (`L02`).
       * **Proposal:** show the depletion badge only when a semiconductor is in the profile.
    7. **Truncated right-panel labels:** visualization layer labels are cut off or overlapped by checkboxes ("Energy Flow (Poynting", "Surface Charge (+/-)").
       * **Proposal:** a single-column list with full labels, or short labels with tooltips.
    8. **Boot flash:** on a clean load, a generic shell (blank lesson selector, "Grid 64×36", sandbox brushes) shows for about 3 s before the lesson appears.
       * **Proposal:** a loading overlay ("Preparing GPU…") until the session and the GPU engine are ready.
    9. **Scope scaling (verify):** the `L04` scope showed a ±1 V axis at 0.5 V/div while `V_cap` rises to about 3.4 V.
       * **Proposal:** confirm autoscale behaviour; if the trace clips, autoscale per channel with a visible scale label.
* **Architectural / Design Description:**
  * Hook points: `index.html` (left column sections, step strip, right panel), `src/ui/app.ts` (`updateUI`, step strip rendering, boot sequence), `src/ui/storyboard*` (callout scorer and `protectRects`), `src/ui/overlay.ts` (PSU labels), `src/ui/bandProfile.ts` (`W_dep` badge), and the scope rendering in `src/ui/app.ts`. Add `shortLabel` to `LessonStep` in `src/ui/experiments.ts` and to `lessons/*.json` via `npm run export:lessons`.
  * This phase depends on `PARITY-1`, so HUD numbers are already trustworthy, and on `UI-1`, which owns the top-bar badge.
  * Update `docs/UI-UX-SPEC.md` (append a `v2.3` change list), the mockup and its `#selftest`, and the headers.
  * Visual review gate: open the app on a clean origin (`http://127.0.0.1:8124/`), clear that origin's `localStorage` / IndexedDB / Cache Storage, hard-reload, and confirm the default preset loads. Never clear storage on `localhost:8124`, which holds the owner's edited canvases. Capture before/after screenshots at 1920×1080 and at a 390×844 viewport (an iframe of that size works when the window cannot shrink), and list them with `npm run ladder note <ID> "<what changed, screenshot paths>"`.
  * **Out of scope:** physics, and lesson claims. Copy may only shorten labels.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-1: items 1–9) and implement **Phase UX-1: Guided-Lesson Chrome & Information Design**.

  1. Reproduce each item on a clean `127.0.0.1` origin first (follow the visual review gate), and record before-screenshots via `npm run ladder note UX-1 "<text>"`.
  2. Implement items 1–8 in order; item 9 is verify-then-fix. Give every change a DOM or unit test (guided-lesson chrome hidden; step pills not clipped; callout placement never overlapping non-vacuum cells; prediction visible at Step 1; PSU label text; `W_dep` badge only with semiconductors; loading overlay lifecycle).
  3. Add `LessonStep.shortLabel` to every shipped storyboard and re-export the lessons with `npm run export:lessons`.
  4. Update `docs/UI-UX-SPEC.md` (v2.3 change list), the mockup and its `#selftest`, and the headers.
  5. Record after-screenshots via `npm run ladder note UX-1 "<text>"`.
  6. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-1-1`:** Items 4 and 9 were seen once and need confirming before any fix.
  * **[Handoff Note]:** From UI-1: #top-bar now mounts #canvas-diff-badge next to #experiment-select with #canvas-diff-popover and <dialog id="canvas-diff-dialog"> outside #top-bar; persistSession(session) in src/ui/sessionController.ts replaces direct saveStorageState calls.
  * **[Handoff Note]:** HOTFIX-2 DONE: SerializedExperimentState (v: 2) now round-trips surroundingsTemperature, activeDockTab, scopeMode, and spotlightRect; initApp persists on pagehide/visibilitychange(hidden) and runs syncGpuProbes/syncGpuParams/refreshProbeValues when startup applyLessonStep is skipped; #e= sessions set session.snapshotDetached = true so persistSession never overwrites localStorage; resolveLoadedSession validates JSON uploads before mutating MATERIALS.
  * **[Handoff Note]:** Add to the visual review gate: at a 390 px viewport, for each #canvas-diff-badge state (Edited, Outdated copy, May be outdated), read getBoundingClientRect of every visible #top-bar control and assert no two overlap and none is clipped by #top-bar. In UI-1 a screenshot passed the gate while the badge was covered.
  * **[Handoff Note]:** 6A-R DONE (fb0196c): exported UI seams in src/ui/app.ts — showToastMessage(msg, doc?, scheduleHide?), syncTemperatureSliderBounds(session, doc?), applyTemperatureSliderInput(session, requestedVal, opts?); PresentationSession exposes temperatureClampNotice, getMinStableTemperature(), syncTemperatureToStabilityFloor(reason?); #slider-temp min is dynamic (>=0.05, 0.25 on Metal/scene presets) via #slider-temp/.min and #val-temp; #toast displays clamp notice for 1800 ms; keep 390x844 layout changes in UX-3.
  * **[Handoff Note]:** Correction to 6A-R note: class name is SimulationSession (not PresentationSession).
  * **[Handoff Note]:** 6B visual-gate follow-up (2026-12-20): set document.documentElement.dataset.appReady = '1' at the end of initApp() after startup applyLessonStep() + updateUI() so scripts/cdp-visual-check.mjs can gate deterministically on post-startup readiness instead of --settle-ms.
  * **[Handoff Note]:** 6D drift audit 2026-12-21: src/ui/overlay.ts canvas PSU badge formats acFreq=0.005 with .toFixed(2) -> 0.01Hz; switch to formatAcFrequencyLabel for 3 decimals below 0.1 Hz.
