# Elephant-Ladder Dogfood Log

Observations, ergonomics discoveries, and failure-mode postmortems collected while dogfooding the **External Elephant + Local DAG Ladder** workflow (`scripts/ladder.ts` + `scripts/elephant-pack.ts` + `docs/IMPLEMENTATION-LADDER.md`). Used as the design backlog for extracting Elephant-Ladder into a standalone open-source orchestrator after Phase `6D`.

---

## Entry #1 — Phase `5C` Pre-Flight: Why `mode: full` Beat `HEAD~3` Diff-Only Packing

* **Date:** 2026-10-31
* **Phase:** `5C` (*Canvas Visual Hierarchy, De-Collided Multi-Probes & WebGPU Field/Charge Overlays*)
* **Symptom:**
  * Running `elephant-pack.ts` in default `HEAD~3` git-diff mode (`--since HEAD~3`) included only files touched in the previous 3 commits (`5A` and `5B`: `camera.ts`, `pointerArbiter.ts`, `teacherDrawer.ts`, `overlay.ts`), completely omitting untouched target files that Phase `5C` needed to modify or integrate with (`src/ui/strings.ts`, `src/ui/experiments.ts`, `src/webgpu/renderer.ts`, `src/webgpu/renderContracts.ts`).
  * An External Elephant reviewing only the `HEAD~3` diff + 1-hop slice had to guess the exact symbol shapes of `UI_STRINGS.layers`, `ExperimentPreset.uiProfile.visibleLayers`, and the `@group(1)` storage buffer bindings on `WGSL_RENDER_GRID` (`4/8`), `WGSL_RENDER_VECTORS` (`2/8 -> 3/8`), and `WGSL_RENDER_PARTICLES` (`4/8`).
* **Root Cause:**
  * Git recency (`HEAD~N`) correlates with *completed* upstream phases, not the *upcoming* phase's blast radius when a phase crosses into a subsystem (such as `src/webgpu/renderer.ts` or curriculum presets in `src/ui/experiments.ts`) that hasn't been touched in recent commits.
* **Fix & Takeaway for Standalone Extraction:**
  * Switched `scripts/elephant-pack.ts` to support full-codebase/phase-targeted packing (`mode: full`) that bundles the complete current source of all phase hook-point files alongside the 1-hop DAG slice.
  * Inspecting the full pack before executing Phase `5C` immediately exposed the untouched `src/ui/strings.ts` tooltip keys (`'layer:surfaceCharge'`, `'layer:currentDensity'`), the `ExperimentPreset.defaultLayers` exhaustive object literals across all presets in `src/ui/experiments.ts`, and the exact `@group(1) @binding(2)` slot for `fieldJ` in `src/webgpu/renderer.ts` while keeping every shader stage strictly `<= 4/8` storage buffers.
  * **Design Rule for Standalone Tool:** Default `elephant-pack` to resolve file paths referenced in the target phase's **Architectural Hook Points & File Touchpoints** + their 1-hop CodeGraph imports (`mode: full` for target slice), rather than relying solely on `git diff HEAD~N`.

---

## Entry #2 — Phase `5C` Live Browser Verification: CSS Grid Auto-Placement Trap & Teacher Drawer Hydration

* **Date:** 2026-10-31
* **Phase:** `5C` -> `5D` Pre-Flight
* **Symptom:**
  * In headless unit tests (`tests/ui/app.test.ts`), all 470 tests passed, yet opening `http://localhost:8124/` in a live browser in Student Mode showed `#sim-canvas` collapsed into a `0px`-wide track and refreshing after enabling Teacher Mode closed `#teacher-drawer`.
* **Root Cause:**
  * `#workspace-shell` defined 4 tracks (`grid-template-columns: var(--lw) var(--tw) minmax(0, 1fr) var(--rw)`), where `--tw: 0px` in Student Mode. Because `#teacher-drawer[hidden]` had `display: none !important;` and the 4 child elements lacked explicit `grid-column` assignments, CSS Grid auto-placement shifted `#center-column` (child #3) into column 2 (`--tw = 0px`) whenever `#teacher-drawer` was hidden.
  * Additionally, `SimulationSession.fromSerializedState` assigned `session.unlockAllControls = state.unlockAll ?? false` directly instead of calling `session.setTeacherUnlock(...)`, leaving `session.teacherDrawerOpen = false` on page reload.
* **Fix & Takeaway for Standalone Extraction:**
  * Explicitly pinned `#workspace-shell > #panel-brushes { grid-column: 1; }`, `#teacher-drawer { grid-column: 2; }`, `#center-column { grid-column: 3; min-width: 0; }`, and `#panel-params { grid-column: 4; }` in `index.html`, routed `fromSerializedState` through `session.setTeacherUnlock(...)`, and attached a `ResizeObserver` on the canvas container in `initApp()`.
  * **Design Rule for Standalone Tool:** Every UI/UX phase verification gate in `IMPLEMENTATION-LADDER.md` should pair unit/GPU tests with a layout-geometry assertion (or headless computed-box check) verifying `canvas.clientWidth > 0` across both Student and Teacher modes.

---

## Entry #3 — Dual `full` + `delta` Artifact Pack Architecture (~85% Turn 2+ Token Reduction)

* **Date:** 2026-10-31
* **Phase:** `5D` (*Hardware-Style Oscilloscope & Live 1D Band & Potential Profile Dock*)
* **Symptom:**
  * Re-uploading the entire `mode: full` pack (~360k tokens) on every subsequent turn in an active External Elephant session wasted ~85% of context tokens on unchanged `src/sim/**`, `src/webgpu/**`, and `docs/UI-UX-SPEC.md` files that were already loaded in Turn 1.
* **Root Cause:**
  * Turn 1 of an External Elephant session needs the full repository baseline (`elephant-pack-<slug>-full.md`), whereas Turn 2+ inside the same conversation only needs the updated DAG table, unified `git diff`, modified files, and the next phase's 1-hop hook-point files (`elephant-pack-<slug>-delta.md`).
* **Fix & Takeaway for Standalone Extraction:**
  * Upgraded `generateElephantPack` in `scripts/elephant-pack.ts` to emit **both** `elephant-pack-<slug>-full.md` (`elephant-pack-latest-full.md` / `elephant-pack-latest.md`) and `elephant-pack-<slug>-delta.md` (`elephant-pack-latest-delta.md`) on every invocation, with `--clip-delta` support for one-command clipboard handoff on Turn 2+.
  * **Design Rule for Standalone Tool:** Always generate dual `full` (Turn 1 cold-start) and `delta` (Turn 2+ warm-session) context artifacts simultaneously so the human operator can pick the right artifact without re-running the CLI with different flags.

---

## Entry #4 — Pre-5E Ergonomics: Viewport Transition Lag, Box Corner Footprint, Untracked Delta Inclusions & Modular Split

* **Date:** 2026-10-31
* **Phase:** `5D` -> `5E` Pre-Flight
* **Symptom:**
  * **Cursor Offset During Drawer Animation:** When toggling `#teacher-drawer`, `#workspace-shell` animated its grid tracks over a `160ms` CSS transition (`var(--transition-drawer)`). Pointer coordinates sampled by `screenToWorld` during this transition acquired a horizontal offset because `camera.viewportWidth` was only updated upon observer/resize events rather than matching the live `canvasRect.width` mid-flight.
  * **Box Paint Mode Preview:** In `Box` paint mode, the hover footprint overlay displayed `state.brushSize x state.brushSize` rather than the exact `1x1` cell anchoring the initial box corner, and `#brush-size-select` remained visible despite box mode ignoring brush sizes.
  * **Untracked File Omission in Delta Packs:** `collectModifiedGitFiles` in `scripts/elephant-pack.ts` checked only committed (`sinceRef..HEAD`) and working-tree modified files (`git diff HEAD`), omitting newly created untracked source files (`git ls-files --others --exclude-standard`) from `delta` artifacts.
  * **Monolithic File Growth:** Prior to Phase `5E`, `src/webgpu/renderer.ts` grew past 1700 lines due to inline WGSL shader templates (`WGSL_RENDER_GRID`, `WGSL_RENDER_VECTORS`, `WGSL_RENDER_PARTICLES`), and `src/ui/app.ts` grew past 3200 lines containing material editor and modal dialog helpers.
* **Root Cause:**
  * `ViewportCamera.screenToWorld` / `worldToScreen` previously relied strictly on `this.viewportWidth` / `this.viewportHeight` instead of querying optional live `canvasRect.width` / `canvasRect.height`.
  * `overlay.ts` directly passed `state.brushSize` to `computeBrushFootprint` without branch-checking `state.paintMode === 'box'`.
  * `git diff` alone cannot inspect files that have not yet been added to git index.
* **Fix & Takeaway for Standalone Extraction:**
  * Widened `canvasRect` in `ViewportCamera` to `{ left, top, width?, height? }`, using live `width`/`height` when present in coordinate conversions, and added per-frame client dimensions check at the top of `frame()` in `initApp()`.
  * Quantized `Box` mode hover footprint to `1x1` anchor cell (`effectiveBrushSize = state.paintMode === 'box' ? 1 : state.brushSize`) and hid `#brush-size-select` when `paintMode === 'box' || paintMode === 'stamp'`.
  * Added `git ls-files --others --exclude-standard` to `collectModifiedGitFiles` in `scripts/elephant-pack.ts`.
  * Extracted `renderShaders.ts` (re-exported from `renderer.ts`), `materialEditor.ts`, and `modals.ts` with zero broken imports and 100% API compatibility on `BrowserApp`.
  * **Design Rule for Standalone Tool:** Viewport transform matrices must consume instantaneous element geometry (`getBoundingClientRect`) to remain affine-accurate during CSS layout transitions, and delta context generators must include untracked new files.

---

## Entry #5 — `initApp()` Lexical TDZ & Class-Isolation Test Blindspots

* **Date:** 2026-10-31
* **Phase:** `5E` Pre-Flight
* **Symptom:**
  * When opening the app in a live browser, `initApp()` threw an uncaught runtime exception (`ReferenceError: Cannot access 'browserApp' before initialization`) and aborted initialization at `resizeCanvas()`.
  * Despite this critical startup failure, the entire unit test suite (850+ tests) passed with 100% green status.
* **Root Cause:**
  * `resizeCanvas()` invokes `browserApp?.storyboard?.layoutCalloutsAndLeaders()`. In JavaScript/TypeScript, even with optional chaining (`?.`), accessing a `const` or `let` variable prior to its declaration statement triggers a Temporal Dead Zone (`TDZ`) `ReferenceError`.
  * `resizeCanvas()` was called immediately during canvas setup at line ~826, while `const browserApp = new BrowserApp(...)` was not declared until line ~976.
  * Unit tests isolated and instantiated `new BrowserApp(...)` and its individual helper methods directly against mock sessions and mock DOMs, completely bypassing top-level `initApp()` execution and its lexical declaration sequence.
* **Fix & Takeaway for Standalone Extraction:**
  * Hoisted `let browserApp: BrowserApp | undefined;` and `let workspaceController: WorkspaceEventsController | undefined;` to the very top of `initApp()`, assigned `browserApp = new BrowserApp(...)` later in sequence, and removed the duplicate lower-scope declaration of `workspaceController`.
  * Added initial step state dispatch (`browserApp.applyLessonStep(session.activeStepIndex)`) upon multi-step lesson load/reset and hid `#step-scrubber-bar` when inactive.
  * Added lexical ordering assertions in `tests/ui/app.test.ts` verifying that `initApp` declares top-level controller variables before `resizeCanvas()` and has zero duplicate lower declarations.
  * **Design Rule for Standalone Tool:** Class-isolated unit tests create blind spots around entrypoint orchestration; every application entrypoint must be protected either through end-to-end smoke mounting or AST/source-level declaration ordering assertions preventing lexical TDZ traps.
