# Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification)

This living document serves as the permanent, phase-agnostic single source of truth for orchestrating all past, present, and future engineering and curriculum phases of **Electron Canvas** (`1`–`4B`, `5A`–`5E`, `6.0`–`6D`, and future phases `7A+`, `8.1`, `PERF-1`, etc.).

It is parsed and validated directly by `scripts/ladder.ts` and the harness-agnostic `/ladder` command (`AGENTS.md` §12 and `.agents/plugins/electron-canvas/skills/ladder/SKILL.md`).

| Action | `/ladder` Slash Command | `npm` / CLI Equivalent |
| :--- | :--- | :--- |
| **Inspect full DAG & edges** | `/ladder get dag` | `npm run ladder status` |
| **List implementable (unblocked) nodes** | `/ladder get implementable nodes` | `npm run ladder:ready` |
| **Validate DAG schema & acyclicity** | `/ladder validate` | `npm run ladder:validate` |
| **Show next ready phase + brief** | `/ladder next` | `npm run ladder:next` |
| **Get standalone prompt for phase `<ID>`** | `/ladder get prompt for phase <ID>` | `npm run ladder -- prompt <ID>` |
| **Get 1-hop brief + spec for phase `<ID>`** | `/ladder get brief for phase <ID>` | `npm run ladder -- brief <ID>` |
| **Copy brief or prompt to clipboard** | `/ladder copy prompt for phase <ID>` | `npm run ladder -- copy <ID>` |
| **Execute phase `<ID>` end-to-end** | `/ladder execute phase <ID>` | `npm run ladder -- start <ID>` |
| **Mark phase status** | `/ladder mark <ID> as done` | `npm run ladder -- done <ID>` |
| **Append handoff note** | `/ladder add note to <ID> "<text>"` | `npm run ladder -- note <ID> "<text>"` |
| **Export 1-hop slice for Goldfish audit** | `/ladder goldfish <ID>` | `npm run ladder -- export-slice <ID>` |
| **Audit completed phase code vs. spec** | `/ladder drift <ID>` | `npm run ladder -- export-slice <ID>` |
| **Scaffold new phase into DAG** | `/ladder add phase <ID> "<Title>" --after <UP> --before <DOWN>` | `npm run ladder -- scaffold <ID> "<Title>" --after <UP> --before <DOWN>` |
| **Pack context artifact for External Elephant** | `/ladder pack for elephant [phase <ID>]` | `npm run elephant:pack -- [--phase <ID>]` |

## Global Architectural Guardrails (Apply to All Phases)

1. **Strict Inward Dependency Hierarchy:** `src/ui/` $\to$ `src/webgpu/` $\to$ `src/sim/`. Lower layers must never import from higher layers.
2. **WebGPU Hardware Limits:**
   * `maxStorageBuffersPerShaderStage` $\le 8$ (strictly enforced; `push.ts`, `fields.ts`, and `bonds.ts` capture are already at $8/8$).
   * `@workgroup_size` product $\le 256$.
3. **Physics Solver Preservation:** UI/CAD/Storyboard phases (`5A`–`5E`) must not alter core electrodynamics, Boris push, or covalent bond solver laws in `src/sim/` or `src/webgpu/stages/`. All CPU and WebGPU test files (`0` skipped) must remain 100% green at every phase boundary.
4. **Coordinate Convention:** Grid/world space is continuous and $y$**-up** (`j = 0` is the bottom row on screen). Cell `(i, j)` spans $[i, i+1) \times [j, j+1)$.

## Completed Historical Baseline (`1` – `4B`)

| Phase ID | Status | Scope Summary | Reference Doc |
| :---: | :---: | :--- | :--- |
| **`1`** | `DONE` | Free-Electron Ornstein-Uhlenbeck Langevin Thermostat & Contact-to-Wire Core Continuity | `docs/FIRST-PRINCIPLES-ROADMAP.md` §1 |
| **`2`** | `DONE` | Zero-Bias Ammeter Noise Elimination & 5-Slice Gaussian Band Flux CPU/WebGPU Parity | `docs/FIRST-PRINCIPLES-ROADMAP.md` §2 |
| **`3`** | `DONE` | Unified Parameterized Material Model (`valenceElectrons`, `bondSlots`, `bindingEnergy`) | `docs/FIRST-PRINCIPLES-ROADMAP.md` §3 |
| **`4`** | `DONE` | Canonical Lesson World Baseline & Inductor Flyback Deficit-Gate Preservation | `docs/FIRST-PRINCIPLES-ROADMAP.md` §4 |
| **`4A`** | `DONE` | GPU-Native Diagnostics & Double-Buffered Staging Ring (`diagnosticRing`) | `docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md` |
| **`4B`** | `DONE` | Isotropic 9-Point Mehrstellen Relaxation & Neutral Cell-Centered Initialization | `docs/adr/0019-isotropic-grid-operators-and-neutral-init.md` |
| **`1–4B`** | `DONE` | Composite alias for all foundational physics & dual-engine parity phases (`1` through `4B`) | `docs/FIRST-PRINCIPLES-ROADMAP.md` |

## Master Execution Matrix

| Order | Phase ID | Status | Title & Scope | Upstream Deps | Downstream Deps | Model | Mode | Effort |
| :---: | :---: | :---: | :--- | :--- | :--- | :--- | :---: | :---: |
| **1** | **`5A`** | `DONE` | Shell, `#teacher-drawer`, HUD Safe-Frame, Live Material Sliders | `1–4B`, Spec `v2.2` | `5B`–`5F`, `6.0`–`6D` | Claude Sonnet 5.5 | `Normal` | `High` |
| **2** | **`5B`** | `DONE` | Camera `safeRect`, `PointerArbiter`, Dynamic Grid (`36x20..140x80`), CAD Tools & Undo | `5A` | `5C`–`5F`, `6.0`–`6D` | Claude Sonnet 5.5 | `Normal` | `High` |
| **3** | **`5C`** | `DONE` | Dopant vs. Ring Hole Hierarchy, De-Collided Multi-Probes, `surfaceCharge` & `currentDensity` | `5A`, `5B` | `5D`–`5F`, `6.0`–`6D` | Gemini Argon | `Normal` | `High` |
| **4** | **`5D`** | `DONE` | Multi-Trace Scope (`Y-T`/`X-Y`, Peak/Min, Ghost) & Live `1D Band & Potential Profile` | `5A`–`5C` | `5E`, `5F`, `6.0`–`6D` | Gemini Argon | `Normal` | `High` |
| **5** | **`5E`** | `DONE` | "On-Rails" Storyboard Player, `morphSceneCells`, Callouts & Teacher Keyframe Recorder | `5A`–`5D` | `5F`, `6.0`, `6A`–`6D` | Gemini Argon | `Normal` | `High` |
| **6** | **`5F`** | `DONE` | Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration | `5A`–`5E` | `6.0`, `6A`–`6D`, `7A` | Gemini Argon | `Normal` | `High` |
| **7** | **`6.0`** | `READY` | Headless Physics Feasibility Gate (`BJT`, `JFET`, `RC Filters`, `Flip-Flop`, `Astable`) | `5A`–`5F` | `6C`, `6D` | Gemini Argon | `Normal` | `High` |
| **8** | **`6A`** | `DONE` | Curriculum Block A: Electrodynamics Foundations (`Lessons L01–L05`) | `5A`–`5F` | `6B`–`6D` | Gemini Argon | `Normal` | `High` |
| **9** | **`6B`** | `READY` | Curriculum Block B: Semiconductors, Doping & PN Diode (`Lessons L06–L08`) | `5A`–`5F`, `6A` | `6C`, `6D` | Gemini Argon | `Normal` | `High` |
| **10** | **`6C`** | `BLOCKED` | Curriculum Block C: Three-Terminal Transistors — `BJT`, `MOSFET`, `JFET` (`Lessons L09–L11`) | `6.0`, `6B` | `6D` | Gemini Argon | `Normal` | `High` |
| **11** | **`6D`** | `BLOCKED` | Curriculum Block D: Filters, Flip-Flops & Multivibrators (`Lessons L12–L15`) | `6.0`, `6C` | `PHYS-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **12** | **`PHYS-1`** | `BLOCKED` | Tier 1 Magic-Number Elimination: Relativistic Boris, Unified `relaxCoupling` & Contact/Ramp De-Tuning | `5A`–`5F`, `6.0`, `6A`–`6D` | `PHYS-2`, `7A` | Gemini Argon | `Normal` | `High` |
| **13** | **`PHYS-2`** | `BLOCKED` | Tier 2 Field & Contact De-Calibration: Helmholtz Projection, Field-Driven Contacts & Boltzmann Scaling | `PHYS-1` | `PHYS-3`, `7A` | Gemini Argon | `Normal` | `High` |
| **14** | **`PHYS-3`** | `BLOCKED` | Tier 3 Semiconductor Bond De-Calibration: Continuous Orbital Well & Energy-Conserving Transitions | `PHYS-2` | `7A` | Gemini Argon | `Normal` | `High` |
| **15** | **`7A`** | `BLOCKED` | AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging | `5A`–`5F`, `6.0`, `6A`–`6D`, `PHYS-1`–`PHYS-3` | Release `v2.0` | Gemini 3.8 Flash | `Normal` | `High` |

## Phase Template (Copy-Paste for Future Phases `7A+`, `8.1`, `PERF-1`, etc.)

````markdown
## Phase `<ID>`: <Concise Phase Title>

* **Phase ID:** `<ID>`
* **Status:** BLOCKED (<Upstream IDs>)
* **Depends On (Upstream):** `<Upstream ID 1>`, `<Upstream ID 2>`
* **Depended On By (Downstream):** `<Downstream ID>`
* **Functional Description:**
  * <User-visible behavior and physics/UX deliverables.>
* **Architectural / Design Description:**
  * <Exact module hook points, struct/buffer layouts, and invariants.>
* **Prompt Metadata:**
  * **Model:** `<Model Name>` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< N tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement **Phase <ID>: <Concise Phase Title>**.
  1. ...
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `<ID>-1`:** <Verification checkpoint or downstream handoff note.>
````

---

# PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`)

## Phase `5A`: Single-Row Top Bar, Zero-Scrollbar 4-Column Shell, `#teacher-drawer`, HUD Safe-Frame & Live Material/Cell Telemetry

* **Phase ID:** `5A`
* **Status:** DONE
* **Depends On (Upstream):** `1–4B`, `UI-UX-SPEC v2.2`
* **Depended On By (Downstream):** `5B`, `5C`, `5D`, `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Consolidates `#top-bar` into a single `44px` non-wrapping row at $\ge 1280\text{ px}$ viewport width.
  * Eliminates nested vertical scrollbars in `#panel-brushes` (left) and `#panel-params` (right) on `1920x1080` screens by moving Teacher-only editors into a dedicated horizontal slide-out column (`#teacher-drawer` with `Material`, `Lesson`, and `Steps` tabs).
  * Establishes the Canvas HUD Safe-Frame bands (`T1` top scrubber/history, `T2` teacher keyframe recorder, `B` bottom hover telemetry/zoom/backend badge).
  * Automatically disables/dims `#btn-switch` when the active circuit contains zero `MaterialCode.Switch` cells.
  * Implements the deferred `Space` `keyup` Play/Pause chord so `Space + Left-drag` can pan the camera in Phase `5B` without accidentally pausing/unpausing.
  * Enables **live, reset-free updates** when dragging `#mat-binding-energy` ($E_b$), `#mat-bond-stiffness` ($k_{\text{spring}}$), or `#mat-energy-offset` ($W_f$) in the `Material` tab (essential for showcasing the transition from insulator $\to$ semiconductor $\to$ semimetal in Lessons `L01` and `L06`).
* **Architectural / Design Description:**
  * **Shell Layout (`index.html` & CSS):** 4-column CSS grid `#workspace-shell` with `grid-template-columns: var(--lw) var(--tw) minmax(0, 1fr) var(--rw)` where `--lw: 248px`, `--tw: 0px` (`264px` when `body.teacher.drawer-open`), and `--rw: 296px`.
  * **Test Contract Preservation (`docs/UI-UX-SPEC.md` Section 1.2):**
    * Pre-declares `#material-editor-drawer` inside the `Material` tab of `#teacher-drawer`.
    * Entering Teacher Mode (`#btn-teacher-toggle`) opens `#teacher-drawer` on the `Steps` tab so `#material-editor-drawer` remains collapsed (`aria-expanded="false"`, `hidden`, `display: none`) until `#btn-edit-material` or the `Material` tab is clicked (satisfying `tests/ui/app.test.ts:1284-1365`).
    * Keeps `#btn-edit-lesson` (`hidden` in Student Mode, exact label `Edit Lesson` with pencil icon) separate from `#btn-teacher-toggle` (satisfying `tests/ui/authoring.test.ts:106`).
  * **Hover Telemetry (`#status-bar`):** Reads `sites`, `phi`, and `Ex`/`Ey` at the hovered cell `(i, j)` in $O(1)$ without per-frame heap allocations.
  * **Live Reset-Free Scalar Material Updates (Codebase Audit Resolution):**
    * **CPU & Uniform Table (`src/sim/materials.ts:26-55, 168-242`, `src/webgpu/layout.ts:451-472`, `src/webgpu/wgsl/common.ts:62-64, 124, 158-178`):** `updateMaterialSpec(code, patch)` mutates `MATERIALS[code]` in-place (`energyOffset` at lines `194-196`, `bindingEnergy`/`freeingEnergy` at lines `198-209`, `bondStiffness` at lines `215-226`). `packMaterialTable()` packs `(energyOffset, bondStiffness, bindingEnergy, packedFlagsAndValence)` into the 144-byte `MaterialTable` uniform (`@group(0) @binding(2) var<uniform> materials: MaterialTable`).
    * **CPU/GPU Stage Consumption (`src/webgpu/stages/push.ts:159-214, 520-538`, `src/webgpu/stages/bonds.ts:112-119, 186-200`, `src/webgpu/state.ts:805-813`):**
      * `energyOffset` ($W_f$) is read dynamically every step via `matEnergyOffset(mat)` in `push.ts:159-164` (`effectiveOffset`) and `bonds.ts:263, 319`, and on CPU via `effectiveOffset` (`src/sim/scene.ts:118-121`) and `baseMaterialOffset` (`src/sim/forces.ts:315-318`).
      * `bindingEnergy` ($E_b$) and `bondStiffness` ($k_{\text{spring}}$) are read from `spots[spotIdx].freeingEnergy` / `spotEffectiveFreeingEnergy(sp)` (`bonds.ts:112-119`, `push.ts:523-527`) and `spots[spotIdx].stiffness` (`push.ts:522`, `bonds.ts:187`). `GpuState.updateMaterialTable()` (`src/webgpu/state.ts:805-813`) already writes **both** `packMaterialTable()` to `buffers.materials` and `packSpots(this.sourceEngine.bonds)` to `buffers.spots` via `device.queue.writeBuffer`.
      * **Required Hook Point (`src/ui/sessionController.ts:549-590`, `src/ui/app.ts:267-378`):** In `SimulationSession.updateMaterialParameters` (`src/ui/sessionController.ts:565-587`), extend the non-structural branch (`if (!structuralChange && (patch.bindingEnergy !== undefined || patch.bondStiffness !== undefined))`) so every non-dopant-ion spot belonging to `code` updates **both** `bonds.spotFreeingEnergy[s] = newMat.bindingEnergy` and `bonds.spotStiffness[s] = newMat.bindingEnergy >= 3.0 ? newMat.bondStiffness : newMat.bondStiffness * 0.75` (matching `src/sim/bonds.ts:162-179`), and wire `#mat-bond-stiffness` (`#val-mat-bond-stiffness`) and `#mat-energy-offset` (`#val-mat-energy-offset`) in `src/ui/app.ts:267-378` (`ensureMaterialEditorDOM`, `syncMaterialEditorUI`, `applyMaterialParameterPatch`).
* **Prompt Metadata:**
  * **Model:** `Claude Sonnet 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 1.2, 3.1, 3.2, 3.3, 4 Phase 5A, and 5.3) and inspect `docs/mockups/ui-v2-mockup.html`, `index.html`, `src/ui/app.ts`, and `src/ui/sessionController.ts`. Implement **Phase 5A: Single-Row Top Bar, Zero-Scrollbar 4-Column Shell with `#teacher-drawer`, HUD Safe-Frame Bands, Contextual Switch Control, Live Hover Inspector, and Live Scalar Material Updates**.

  1. **Hard Scope Guardrails:**
     - Do NOT modify physics solver logic in `src/sim/` or `src/webgpu/stages/`.
     - Preserve 100% of existing DOM IDs, `data-brush`, `data-layer`, `data-collapse-target`, `#speed-select` option values (`1, 2, 4, 12, 36`), and modal dialogs listed in `docs/UI-UX-SPEC.md` Section 1.2.
     - Keep `#btn-edit-lesson` separate from `#btn-teacher-toggle`.
     - Keep `#material-editor-drawer` collapsed by default (`aria-expanded="false"` on `#btn-edit-material`, `hidden` and `style.display = 'none'` on `#material-editor-drawer`) when entering Teacher Mode until `#btn-edit-material` or the `Material` tab is clicked.

  2. **Single-Row `#top-bar` (`44px`) & 4-Column Shell (`index.html` & CSS):**
     - Port the single-row `#top-bar` (`.transport-pill` grouping `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`) and the 4-column CSS grid `#workspace-shell` (`--lw: 248px`, `--tw: 0px | 264px`, `--rw: 296px`) from `docs/mockups/ui-v2-mockup.html`.
     - Apply compact card padding (`6px 8px`), `16px` range slider thumbs (`24px` under `@media (pointer: coarse)`), and 2-column `.brush-grid` and `.layer-grid` so `#panel-brushes` and `#panel-params` have zero vertical scrollbars at `1920x1080`.
     - Pre-declare `#teacher-drawer` with tabs `[data-teacher-tab="material" | "lesson" | "steps"]` hosting `#material-editor-drawer` (`#mat-valence-electrons`, `#mat-bond-slots`, `#mat-binding-energy` `0..6 step 0.05`, plus `#mat-bond-stiffness` `#val-mat-bond-stiffness` and `#mat-energy-offset` `#val-mat-energy-offset`).

  3. **Live Scalar Material Updates (`src/ui/sessionController.ts:549-590`, `src/ui/app.ts:267-378`):**
     - In `SimulationSession.updateMaterialParameters` (`src/ui/sessionController.ts:565-587`), extend the non-structural branch so adjusting `bindingEnergy` or `bondStiffness` updates both `bonds.spotFreeingEnergy[s] = newMat.bindingEnergy` and `bonds.spotStiffness[s] = newMat.bindingEnergy >= 3.0 ? newMat.bondStiffness : newMat.bondStiffness * 0.75` in-place on `this.engine.bonds` for non-dopant-ion spots (matching `src/sim/bonds.ts:162-179`), while `energyOffset` updates `MATERIALS[code].energyOffset` via `updateMaterialSpec`.
     - Call `this.gpuEngine?.updateMaterialTable()` (`src/webgpu/state.ts:805-813`) so both `buffers.materials` (`packMaterialTable`) and `buffers.spots` (`packSpots`) upload live to WebGPU without resetting particles (reserving `rebuildEngines` for `valenceElectrons` and `bondSlots`).

  4. **HUD Safe-Frame Bands, Contextual Switch, Hover Inspector & Deferred `Space`:**
     - Add `#canvas-hud` bands (`T1`, `T2`, `B`) inside `#canvas-container`, moving `#btn-undo` and `#btn-redo` into `#history-pills` in band `T1`.
     - Disable `#btn-switch` (`title="No Switch tiles in this circuit"`) whenever the active scene has zero `MaterialCode.Switch` cells, and re-enable it automatically when switch cells exist.
     - Update `#status-bar` on canvas pointer hover with `Grid {nx}x{ny} | Cell ({i}, {j}) | {MaterialName} | phi = {phi} V | |E| = {eMag} V/cell`.
     - Update the global `Space` handler (`src/ui/app.ts:2457-2469`) so `keydown` sets `spaceHeld = true` (`e.preventDefault()`, ignoring `e.repeat`) and toggles Play/Pause on `keyup` only if no canvas pan gesture consumed the chord.

  5. **Verification Gate:**
     - Add/update UI unit tests in `tests/ui/` covering `#teacher-drawer`, live scalar `bindingEnergy`/`bondStiffness`/`energyOffset` updates without engine rebuild, contextual `#btn-switch`, deferred `Space` `keyup`, and `#status-bar` hover telemetry.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5A-1` (RESOLVED):** Audited `src/sim/materials.ts:185-242`, `src/webgpu/layout.ts:451-472`, `src/webgpu/wgsl/common.ts:62-64, 158-178`, `src/webgpu/stages/bonds.ts:112-119, 187`, `src/webgpu/stages/push.ts:159-164, 520-527`, `src/webgpu/state.ts:805-813`, and `src/ui/sessionController.ts:549-590`. `energyOffset` and `bindingEnergy` are read dynamically from `MaterialTable` (`@group(0) @binding(2)`) and `spots` (`@group(1)`), and `GpuState.updateMaterialTable()` (`state.ts:805-813`) already re-uploads both `packMaterialTable()` and `packSpots(this.sourceEngine.bonds)`. Updating `bonds.spotStiffness[s]` alongside `bonds.spotFreeingEnergy[s]` in `SimulationSession.updateMaterialParameters` (`sessionController.ts:565-587`) makes all three sliders (`bindingEnergy`, `bondStiffness`, `energyOffset`) 100% live and reset-free on both CPU and WebGPU.

---

## Phase `5B`: Camera Safe-Rect Controller, Unified `PointerArbiter`, Dynamic Grid Resizer & CAD Painter Tools

* **Phase ID:** `5B`
* **Status:** DONE
* **Depends On (Upstream):** `5A`
* **Depended On By (Downstream):** `5C`, `5D`, `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Upgrades `ViewportCamera` (`src/ui/camera.ts`) so all automatic fits (`Fit View`, lesson load, grid resize, storyboard step transitions) target the HUD `safeRect` rather than the raw canvas, preventing HUD bands from ever covering the top circuit branch (`y = 23..30`).
  * Raises `MAX_ZOOM` from `120` to `200 px/site` so $5.0\times$ relative zoom (`zoomRel = zoom / fitZoom`) is reachable on `36x20` micro-grids.
  * Replaces ad-hoc pointer handlers in `src/ui/workspaceEvents.ts` with the single 6-tier `PointerArbiter` state machine (`docs/UI-UX-SPEC.md` Section 5).
  * Adds the Dynamic Grid Size switcher (`36x20`, `70x40`, `112x64`, `140x80`, `Custom`) and non-destructive $y$-up anchor resizer (`center` | `top-left`) with reversible even offsets (`2 * Math.trunc(...)`) that preserve the $2 \times 2$ dopant sublattice parity.
  * Expands the painter (`src/ui/painter.ts`) with `wire` (Manhattan L-trace, `Shift` flips elbow), `loop` (hollow rectangle with `Vacuum` interior core), component `stamp` prefabs (`pn-diode`, `capacitor`, `hollow-coil`, `mosfet`, `npn-bjt`, `jfet`), and a 30-step `UndoRedoStack` (`Ctrl+Z` / `Ctrl+Y`).
* **Architectural / Design Description:**
  * **Coordinate Contract (`docs/UI-UX-SPEC.md` Section 6, `src/ui/camera.ts:23-25, 79-189`):** `MAX_ZOOM` raised from `120` to `200`. `screenToGrid` returns both `cell` (`Math.floor` for brushes, hover, switches, ghost preview) and `node` (`Math.round` for $\phi$ nodes), plus `fitToRect(worldRect: GridRect, safeRect: ScreenRect)`, `visibleGridRect(safeRect: ScreenRect)`, `zoomRel(safeRect: ScreenRect)`, and `animateToRect(worldRect: GridRect, safeRect: ScreenRect, durationMs = 380)`.
  * **Screen-Space Probe Hit Radius (`src/ui/workspaceEvents.ts:42-44, 149, 202-219`, `src/ui/probes.ts:392`):** `getProbeHitRadiusSites(pps) = 24 / pps` (`24px` screen radius at all zoom levels).
  * **Tier 3 Click-vs-Drag Demotion:** Pressing on a `Switch` or `PSU` electrode enters `PRESS_PENDING`; releasing within $< 4\text{ px}$ and $< 300\text{ ms}$ toggles the switch (both running and paused, resolving `workspaceEvents.ts:219`) or opens `#psu-electrode-popover`, whereas dragging $\ge 4\text{ px}$ demotes cleanly to a Tier 5 brush stroke starting at the initial down cell.
  * **Non-Destructive Resizer & RLE Schema (`src/ui/sessionController.ts:911`, `src/ui/share.ts:271-276`):** `resizeGrid(newW: number, newH: number, anchor: 'center' | 'top-left')` applies `resizeSceneNonDestructive` with even $y$-up offsets (`2 * Math.trunc(...)`) and calls `rebuildEngines()`. `deserializeExperimentState` (`src/ui/share.ts:271-276`) accepts `w in [16, 200]` and `h in [12, 120]`.
  * **Adaptive Poisson Budget for Larger Grids:** When resizing to `112x64` or `140x80`, scale the Dirichlet/Poisson relaxation sweep count proportionally to $\max(n_x, n_y) / 70$ so long wires settle without voltage sag, without adding any compute storage buffers (`maxStorageBuffersPerShaderStage <= 8` preserved).
* **Prompt Metadata:**
  * **Model:** `Claude Sonnet 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.2, 4 Phase 5B, 5, and 6) and implement **Phase 5B: Camera Safe-Rect Controller, Unified `PointerArbiter`, Dynamic Grid Switcher/Resizer, CAD Painter Tools (`Wire`, `Loop`, `Stamp`), and 30-Step Undo/Redo**.

  1. **Camera & Safe-Rect Contract (`src/ui/camera.ts`):**
     - Widen `MAX_ZOOM` to `200`. Implement `screenToGrid` and `gridToScreen` (Section 6.2), `fitToRect(worldRect, safeRect)`, `visibleGridRect(safeRect)`, `zoomRel(safeRect)`, `animateToRect(worldRect, safeRect, 380)` (interpolating `cx`, `cy`, and `ln z`), and the viewport-resize invariant (Section 6.5).

  2. **Unified `PointerArbiter` (`src/ui/workspaceEvents.ts`):**
     - Implement the Section 5 state machine (`IDLE`, `PINCH`, `PAN`, `DRAG_PROBE`, `PRESS_PENDING`, `STROKE`, `EYEDROPPER`).
     - Pan only on `button === 1`, `Space + Left-drag`, or Tier 4 (brush-locked lessons); reassign `Shift + drag` to orthogonal stroke/square-box lock and `Alt + click` / key `I` to Eyedropper.
     - Set probe hit radius to `24 / pps` (screen-space `24px`), unify box mode on `screenToGrid().cell` (`Math.floor`), implement `< 4px` / `< 300ms` Tier 3 Switch/PSU click with drag demotion to Tier 5 stroke, Right-click Eraser (`contextmenu` suppressed), and `Esc` stroke cancellation (restoring pre-stroke snapshot without pushing an undo entry).

  3. **Dynamic Grid Switcher & Non-Destructive Resizer (`src/ui/sessionController.ts`, `src/ui/share.ts`):**
     - Wire `#grid-size-select` (`36x20`, `70x40`, `112x64`, `140x80`, `custom`) and `#grid-anchor-select` (`center`, `top-left`) using `resizeSceneNonDestructive` with even `2 * Math.trunc(...)` y-up offsets (Section 2.2.3).
     - Shift electrodes, probes, and camera by `(di, dj)`, rebuild CPU/GPU engines cleanly, scale Poisson relaxation sweeps proportionally for grids larger than `70x40`, and relax `deserializeExperimentState` in `src/ui/share.ts` to accept `w in [16, 200]` and `h in [12, 120]`.

  4. **CAD Painter & 30-Step Undo/Redo (`src/ui/painter.ts`):**
     - Extend `PaintMode = 'pen' | 'box' | 'wire' | 'loop' | 'stamp'`.
     - Implement `computeManhattanWireCells` (`Shift` flips elbow), `computeHollowCoilCells` (keeping interior core `Vacuum`), component stamps (`pn-diode`, `capacitor`, `hollow-coil`, `mosfet`, `npn-bjt`, `jfet`), and `UndoRedoStack` (`maxDepth = 30`) wired to `#btn-undo`, `#btn-redo`, and `Ctrl+Z` / `Ctrl+Y`.

  5. **Verification Gate:**
     - Add unit tests in `tests/ui/camera.test.ts` (500-sample `screenToGrid`/`gridToScreen` round-trip and NDC agreement per Section 6.3) and `tests/ui/workspaceEvents.test.ts` (all arbiter tiers, Space chord, Shift orthogonal lock, and lossless `70x40 -> 140x80 -> 70x40` resize round-trips).
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5B-1`:** Ensure that when `P-Acceptor` or `N-Donor` brush is used with `Box`, `Wire`, or `Pen` at stride `2` (`1:4` sublattice), it fills host `Silicon` (`MaterialCode.Silicon`) on non-dopant parity sites automatically (matching existing composite doping behavior in `painter.ts`).

---

## Phase `5C`: Canvas Visual Hierarchy, De-Collided Multi-Probes & WebGPU Field/Charge Overlays

* **Phase ID:** `5C`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`
* **Depended On By (Downstream):** `5D`, `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Visually separates fixed dopant ions (`Donor` $\oplus$, `Acceptor` $\ominus$ drawn at reduced contrast `alpha = 0.42` when neutralized, brightening to `1.0` when uncovered inside a depletion zone) from mobile carriers (`Free Electrons` solid glowing `#38bdf8` circles $\bullet$, `Bond Vacancies / Holes` hollow `#fb7185` coral rings $\bigcirc$ with `2.2px` stroke).
  * Adds two new visualization layers to `#card-layers`, `LayerVisibility`, WebGPU `renderer.ts`, and Canvas2D fallback:
    1. `Surface Charge (+/-)` (`LAYER_SURFACE_CHARGE = 1 << 8`): highlights positive (`#ff6b8b`) and negative (`#38bdf8`) boundary charge accumulation along conductor/semiconductor edges adjacent to `Vacuum`/`Insulator` (essential for Lesson `L02` *Field Before Flow* and Lesson `L04` *Capacitor*).
    2. `Current Density (J)` (`LAYER_CURRENT_DENSITY = 1 << 9`): renders smooth macroscopic current streamlines/arrows from Eulerian `fieldJ`.
  * Uses log-compressed arrow sizing for `Electric Field (E)` so internal wire fields and PN depletion fields are clearly visible alongside vacuum fringes, and adds $\odot / \otimes$ polarity glyphs when `Magnetic Field (B)` is enabled.
  * De-collides on-canvas probe badges (`V`, `I`, `T`) using normal offsets + 1-pass screen-space bounding-box repulsion clamped to `safeRect`, supports multiple distinct voltmeter/ammeter badges (`V_1`, `V_2`, `I_1`, `I_2`), synchronizes canvas and scope EMA readouts, and draws the Ghost Brush preview + `[W x H cells]` dimension badge.
* **Architectural / Design Description:**
  * **Zero Compute Buffer Additions (`docs/UI-UX-SPEC.md` Section 2.1, `maxStorageBuffersPerShaderStage <= 8`):**
    * Compute stages `push.ts:32-39`, `fields.ts:24-31`, and `bonds.ts:341-348` are already at the hardware ceiling (`8/8` storage buffers) and must not be modified.
    * `LayerVisibility` and `packLayerFlags(layers: LayerVisibility)` (`src/webgpu/renderContracts.ts:13-86`, `src/ui/layers.ts`) add `surfaceCharge: boolean` (`LayerBit.SurfaceCharge = 1 << 8 = 256`) and `currentDensity: boolean` (`LayerBit.CurrentDensity = 1 << 9 = 512`).
    * `surfaceCharge` is evaluated inside `fsGrid` (`src/webgpu/renderer.ts:81-84, 210-310`), which *already* binds `sites` (`@binding(0)`) and `rho` (`@binding(2)`) ($4/8$ storage buffers).
    * `currentDensity` binds existing `state.buffers.fieldJ` at `@group(1) @binding(2)` in `vectorGroup1Layout` (`src/webgpu/renderer.ts:457-458, 1432`), bringing `vectorPipeline` from $2$ to $3/8$ read-only storage buffers.
    * `particlePipeline` (`src/webgpu/renderer.ts:773-980`, $4/8$ storage buffers) renders static dopant ions at recessed contrast (`alpha = 0.42`) and mobile vacancies as hollow `#fb7185` coral rings (`2.2px` stroke).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.1, 4 Phase 5C, and 6.3) and implement **Phase 5C: Canvas Visual Hierarchy (Recessed Dopants vs. Ring Holes), De-Collided Multi-Probe Badges, Ghost Brush Preview, and WebGPU/Canvas2D `surfaceCharge` & `currentDensity` Overlays**.

  1. **Zero Compute Buffer Bloat (Section 2.1):**
     - Do NOT add storage buffers to any compute pipeline.
     - Extend `LayerVisibility` (`src/ui/layers.ts`, `src/webgpu/renderContracts.ts`) with `surfaceCharge` (`1 << 8`) and `currentDensity` (`1 << 9`).
     - In `src/webgpu/renderer.ts`, render `surfaceCharge` inside `fsGrid` using already-bound `sites` (`@binding(0)`) and `rho` (`@binding(2)`) (`4/8` buffers), and bind `state.buffers.fieldJ` at `@group(1) @binding(2)` in `vectorGroup1Layout` (`3/8` buffers) to render `currentDensity` streamlines. Mirror both overlays in the Canvas2D fallback renderer.

  2. **Dopant Ion vs. Mobile Hole Visual Hierarchy & Field Glyphs:**
     - Render static `Donor` (+) and `Acceptor` (-) ions with recessed contrast (`alpha = 0.42` when neutralized, `1.0` when uncovered in a depletion zone) and render mobile `vacancies` (holes) as hollow `#fb7185` rings (`2.2px` stroke) distinct from solid `#38bdf8` free electrons.
     - Apply log-compressed scaling to `electricField` arrows so internal wire and PN junction fields are clearly visible, and render out-of-page / into-page polarity glyphs when `magneticField` is active.

  3. **De-Collided Multi-Probe Badges & Ghost Preview (`src/ui/overlay.ts`):**
     - Offset voltmeter badges (`V_diode` or `V_1`, `V_2`) `18px` normal to the `(+)`-`(-)` line, anchor ammeter badges (`I_1`, `I_2`) `16px` below the lower endpoint, run 1-pass screen-space AABB repulsion clamped to `safeRect`, and feed both canvas badges and `#scope-legend` from the same smoothed EMA probe buffer.
     - Draw the floor-quantized Ghost Brush preview and `[W x H cells]` dimension badge from the exact `screenToGrid().cell` footprint used by `PointerArbiter`.

  4. **Verification Gate:**
     - Validate all modified WGSL shaders with `electron-canvas_wgsl-tools` (`validate_and_reflect_wgsl`, `compile_wgsl_dawn`).
     - Add unit/GPU tests for `packLayerFlags`, badge de-collision, and render pipeline bindings.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5C-1`:** Ensure that when a circuit has 2 voltmeters (e.g., $V_{\text{in}}$ and $V_{\text{out}}$ in Lessons `L12`–`L15`) or 2 ammeters ($I_B$ and $I_C$ in Lesson `L09`), each probe gets a distinct color (`#38bdf8` cyan for `V_1`, `#34d399` emerald for `V_2`; `#fb7185` coral for `I_1`, `#f59e0b` amber for `I_2`) both on the canvas and in `#scope-legend`.

---

## Phase `5D`: Hardware-Style Oscilloscope (`Y-T` / `X-Y` Curve Tracer, Multi-Trace) & Live `1D Band & Potential Profile` Dock

* **Phase ID:** `5D`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`, `5C`
* **Depended On By (Downstream):** `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Adds the bottom-dock tab switcher in `#scope-dock`: **`Oscilloscope`** vs. **`1D Band & Potential Profile`**.
  * Upgrades `ScopeRenderer` (`src/ui/probes.ts`):
    * Left/right axis ticks (`0V`, `0A`, $\pm V_{\max}$, $\pm I_{\max}$).
    * Vertical dashed event markers (`Polarity Flip`, `Switch`, `Step`) with labels.
    * Live `V peak / min` transient readout badge (critical for measuring the $>5\times$ inductive flyback spike in `L05` and filter attenuation in `L12`/`L13`).
    * Faint dashed `Ghost Trace` of the previous step or polarity for instant visual comparison.
    * `[Y-T Time | X-Y (I-V)]` mode switch plotting live $I$ vs. $V$ (with operating-point dot) for Ohm's law (`L03`), diode rectification (`L08`), transistor output curves (`L09`–`L11`), and oscillator limit cycles (`L15`).
    * Simultaneous plotting of up to **2 Voltmeters (`V_1`, `V_2`)** and **2 Ammeters (`I_1`, `I_2`)**.
  * Implements `src/ui/bandProfile.ts`:
    * Samples 32 points along the primary voltmeter line `(+) -> (-)` to plot electrostatic potential energy $-q\phi(x)$, Conduction Band edge $E_C(x) = E_{C0}(x) - q\phi(x) - \chi(x)$, Valence Band edge $E_V(x) = E_C(x) - E_{\text{bind}}(x)$, quasi-Fermi level $E_F(x)$, and shaded depletion width $W_{\text{dep}}$.
    * Live changes to `#mat-binding-energy` ($E_b$) immediately widen or close the $E_C(x) - E_V(x)$ gap on the plot.
* **Architectural / Design Description:**
  * **Zero-Stall GPU Profile Readback (`docs/UI-UX-SPEC.md` Section 2.1, `maxStorageBuffersPerShaderStage <= 8`):**
    * Binds `state.buffers.phi` at `@group(1) @binding(7)` in `ThermostatStage` (`src/webgpu/stages/thermostat.ts:23-29, 408`, bringing `thermostat.ts` from $6$ to $7/8$ storage buffers, strictly $\le 8$; `siteMaterial(scene, i, j)` is read directly on CPU from `session.scene.materials` so an 8th buffer is not even required).
    * Expands `PROBE_RESULTS_SIZE` (`src/webgpu/layout.ts:28`) and `probeResults` (`src/webgpu/stages/thermostat.ts:27`) from `16 x vec4<f32>` (`256 B`) to `32 x vec4<f32>` (`512 B`), writing 32 interpolated spatial samples along the primary voltmeter segment `(ax, ay) -> (bx, by)` into `probeResults[16..31]` for asynchronous readback via `diagnosticRing` (`WebGPUEngine.pollDiagnostics()` in `src/webgpu/engine.ts:44-62`).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.1 and 4 Phase 5D) and implement **Phase 5D: Hardware-Style Oscilloscope (`Y-T` & `X-Y` Curve Tracer, Multi-Probe Traces, Peak/Min Badge, Ghost Trace, Event Markers) and Live `1D Band & Potential Profile` Dock**.

  1. **GPU & CPU Spatial Profile Sampling (`src/webgpu/stages/thermostat.ts`, `src/webgpu/engine.ts`):**
     - Bind `state.buffers.phi` at `@group(1) @binding(7)` in `thermostat.ts` (`7/8` storage buffers, obeying `<= 8`) and write 32 spatial profile samples (`phi`, `Ex`, `Ey`, `siteMat`) along the primary voltmeter line `(ax, ay) -> (bx, by)` into `probeResults[16..31]` via `diagnosticRing`.
     - Provide an identical 32-sample spatial reader on the CPU engine (`src/sim/`) when running in CPU fallback mode.

  2. **Oscilloscope Upgrades (`src/ui/probes.ts`):**
     - Add `[Oscilloscope]` and `[1D Band & Potential Profile]` tabs and `[Y-T Time | X-Y (I-V)]` mode buttons in `#scope-dock` header while preserving `#scope-avg-select`, `#scope-timediv-select`, and `#btn-toggle-scope`.
     - Render `0V`/`0A` axis ticks, vertical dashed event markers (`Polarity Flip`, `Switch`, `Step`), a `V peak / min` transient badge, a faint dashed `Ghost Trace` of the prior step/polarity, `X-Y` curve-tracer mode (`I` vs `V`), and simultaneous traces for up to 2 voltmeters (`V_1`, `V_2`) and 2 ammeters (`I_1`, `I_2`).

  3. **Live 1D Energy-Band & Potential Profile (`src/ui/bandProfile.ts`):**
     - Plot live $-q\phi(x)$, $E_C(x) = E_{C0}(x) - q\phi(x) - \chi(x)$, $E_V(x) = E_C(x) - E_{\text{bind}}(x)$, quasi-Fermi level $E_F(x)$, and shaded depletion width $W_{\text{dep}}$ along the primary voltmeter line.
     - Ensure live updates to `#mat-binding-energy` immediately update the $E_C - E_V$ separation in the band plot.

  4. **Verification Gate:**
     - Validate modified WGSL with `electron-canvas_wgsl-tools`.
     - Add unit and GPU tests verifying the 32-point band profile readback, `X-Y` scope mode, and multi-probe traces.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5D-1`:** Apply an exponential moving average ($\alpha \approx 0.15$) to the 32 spatial $\phi(x)$ samples in `bandProfile.ts` so single-particle thermal fluctuations do not make the $E_C(x)$ and $E_V(x)$ curves jitter at low averaging settings.
  * **[Handoff Note]:** Use resolveProbeColors(probes) from src/ui/probes.ts and #scope-legend in #scope-header for multi-trace Y-T and X-Y scope plotting.


---

## Phase `5E`: "On-Rails" Multi-Step Storyboard Player, Surgical Cell Morphing & Teacher Keyframe Recorder

* **Phase ID:** `5E`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`, `5C`, `5D`
* **Depended On By (Downstream):** `5F`, `6.0`, `6A`, `6B`, `6C`, `6D`
* **Functional Description:**
  * Implements the interactive **On-Rails Storyboard Player** (`#step-scrubber-bar` in HUD band `T1`, `[` / `]` and `ArrowLeft` / `ArrowRight` keyboard navigation) and the **Teacher Keyframe Recorder** (`#teacher-keyframe-bar` in HUD band `T2` + `Steps` tab in `#teacher-drawer`).
  * Stepping between `LessonStep` keyframes smoothly animates the camera (`animateToRect(step.cameraRect, safeRect, 380)`), updates the spotlight dimming mask (`spotlightRect`), applies surgical charge-neutral cell patches (`morphSceneCells`), updates circuit parameters (`sourceVoltage`, `gateVoltage`, `temperature`, `switchClosed`, `materialOverrides`, per-electrode AC/DC `electrodeOverrides`, `probes`), switches visualization layers, switches bottom-dock tabs (`scope` vs. `band` and `yt` vs. `xy`), snapshots the oscilloscope `Ghost Trace`, and positions glassmorphic callout cards (`LessonCallout[]`) with SVG leader arrows pinned to `targetCell`.
  * Implements the 12-slot `protectRects` avoidance scorer (`docs/UI-UX-SPEC.md` Section 3.3.3) so auto-placed callout cards never cover circuit wires, the spotlight hole, or `targetCell` pins.
* **Architectural / Design Description:**
  * **Curriculum-Complete `LessonStep` Schema (`src/ui/experiments.ts:45-58`, `src/ui/share.ts:34-68`):**
    * `ElectrodeStepOverride`: `{ electrodeIndex?, role?: 'plus' | 'minus' | 'gate', mode?: 'dc' | 'ac', dcOffset?, acAmp?, acFreq?, acPhaseDeg?, workFunction? }`.
    * `LessonStep`: `{ id, label, cameraRect?, spotlightRect?, protectRects?, sourceVoltage?, gateVoltage?, temperature?, switchClosed?, materialOverrides?, electrodeOverrides?, probes?, layers?, activeDockTab?, scopeMode?, cellPatches?, warmupSteps?, callouts, showPrediction? }`.
  * **Surgical Cell Morphing (`morphSceneCells` in `src/sim/bonds.ts` / `src/ui/sessionController.ts`, `docs/UI-UX-SPEC.md` Section 2.3):** Diffs modified cells $S_{\text{changed}}$ + 8-connected semiconductor halo $S_{\text{halo}}$ (`hasHostSiliconNeighbor8` in `src/sim/bonds.ts:556-607`), preserves all exterior particles' continuous positions/velocities, re-populates only $S_{\text{patch}}$ to exact local charge neutrality ($\rho = 0$), rebuilds `BondTopology` (`buildBondTopology` in `src/sim/bonds.ts:125`), and uploads modified `sites`, `nuclei`, `electrons`, `spots`, and `slotOccupant` buffers via `device.queue.writeBuffer` (`src/webgpu/state.ts:805-830`, zero storage buffer layout changes, `maxStorageBuffersPerShaderStage <= 8` preserved) without a reset shockwave.
  * **Storyboard Controller (`applyLessonStep(stepIndex: number)` in `src/ui/sessionController.ts` & `src/ui/app.ts`):** Coordinates `camera.animateToRect(step.cameraRect, safeRect, 380)`, `morphSceneCells`, parameter/layer/dock transitions, and 12-slot `protectRects` callout placement.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 200 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.3, 3.2, 3.3, and 4 Phase 5E) and `docs/IMPLEMENTATION-LADDER.md` (Phase 5E), and implement **Phase 5E: "On-Rails" Multi-Step Storyboard Player, Surgical Cell Morphing (`morphSceneCells`), Callout Cards with `protectRects` Avoidance, and Teacher Keyframe Recorder**.

  1. **Enriched `LessonStep` Schema (`src/ui/experiments.ts`, `src/ui/share.ts`):**
     - Add `LessonStep`, `LessonCallout`, and `ElectrodeStepOverride` supporting `cameraRect`, `spotlightRect`, `protectRects`, `sourceVoltage`, `gateVoltage`, `temperature`, `switchClosed`, `materialOverrides`, `electrodeOverrides`, `probes`, `layers`, `activeDockTab`, `scopeMode`, `cellPatches`, `warmupSteps`, `callouts`, and `showPrediction`.
     - Maintain 100% backward compatibility with 1-step lessons.

  2. **Surgical Cell Morphing (`morphSceneCells`):**
     - Implement `morphSceneCells` (Section 2.3) so `cellPatches` update only the patched region and its 8-connected halo with local charge neutrality (`rho = 0`), keeping exterior drifting electrons and nuclei intact on both CPU and WebGPU.

  3. **Callouts, Leader Arrows & `protectRects` Avoidance (Section 3.3.3):**
     - Render `#callout-layer` cards (`#guidance-banner` as card 0) inside `safeRect`, score the 12 candidate positions against `protectRects` (clipped to grid), `spotlightRect`, and `targetCell` discs when `cardPos` is omitted, and render SVG leader lines to `gridToScreen(target.x + 0.5, target.y + 0.5)`.
     - Enable Tier 1 card header drag (`cardPos`), `resize-grip` drag (`cardWidth`), and `target-pin` drag (`targetCell`) in Teacher Mode.

  4. **Teacher Keyframe Recorder & JSON Serialization:**
     - Wire `#teacher-keyframe-bar` (`Update Step from View`, `+ Record Step`, `Spotlight = View`, `Add Callout`, `Delete Step`) and the `Steps` tab in `#teacher-drawer` (10-step pagination, reorder up/down) to serialize/deserialize cleanly in `Save JSON`, `Load JSON`, URL share links, and `npm run export:lessons`.
     - Author the reference 4-step storyboard on `f8-pn-diode` (`9. PN Junction & Diode`) and verify smooth playback.

  5. **Verification Gate:**
     - Add unit/integration tests in `tests/ui/` covering `applyLessonStep`, `morphSceneCells` charge neutrality, callout `protectRects` placement, and JSON round-trip serialization.
     - Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5E-1`:** Any manual camera pan/zoom by the student must immediately cancel an in-flight `animateToRect` transition so the storyboard never fights the user.
  * **[Handoff Note]:** Put surgical cell morphing (morphSceneCells) in a dedicated src/sim/morph.ts module and put storyboard/callout/protectRects/keyframe UI logic in a dedicated src/ui/storyboard.ts module so src/ui/app.ts and src/sim/bonds.ts remain compact.

  * **[Handoff Note]:** SimulationSession exposes activeDockTab ('scope' | 'band'), scopeMode ('yt' | 'xy'), and snapshotGhostTrace() for LessonStep transitions.


---

## Phase `5F`: Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration

* **Phase ID:** `5F`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`, `5C`, `5D`, `5E`
* **Depended On By (Downstream):** `6.0`, `6A`, `6B`, `6C`, `6D`, `7A`
* **Functional Description:**
  * Eliminates the ~10x voltmeter over-voltage anomaly where discrete carrier shot-noise and longitudinal field updates ratchet `-\int E \cdot dl` far above the PSU `sourceVoltage`, while strictly preserving the >5x inductive Faraday flyback spike in `f5-inductor` when the switch opens.
* **Architectural / Design Description:**
  * Uses zero-perturbation `samplePhi(b) - samplePhi(a)` voltmeter calibration in `evaluateProbe` (`src/ui/probes.ts`) and `reduceDiagnostics` (`src/webgpu/stages/thermostat.ts`, `PROBE_TYPE_VOLTMETER`) when the circuit switch is closed (`!switchOpen`), while retaining `voltageBetween` (`-\int E \cdot dl`) when `switchOpen` is true so open-switch Faraday inductive flyback (`-\partial_t B`) is captured in full with 100% CPU/WebGPU parity and zero perturbation to the core PIC solver (`src/sim/field.ts`, `src/sim/poisson.ts`, `src/webgpu/stages/fields.ts`).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 70 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement and verify **Phase 5F: Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration** before starting Phase 6.0 and Phase 6A.

  1. Write a reproducer and calibration test (`tests/sim/voltmeterCalibration.test.ts` and GPU parity checks in `tests/gpu/thermostat.test.ts`) measuring `evaluateProbe` (voltmeter) on `f1-wide-vs-narrow`, `f4-capacitor`, `f8-pn-diode`, and `f5-inductor`.
  2. Calibrate `evaluateProbe` (`src/ui/probes.ts`) and `reduceDiagnostics` (`src/webgpu/stages/thermostat.ts`, `PROBE_TYPE_VOLTMETER`) to evaluate `samplePhi(b) - samplePhi(a)` when `!switchOpen` and `voltageBetween` (`-\int E \cdot dl`) when `switchOpen` is true, leaving `src/sim/field.ts`, `src/sim/poisson.ts`, and `src/webgpu/stages/fields.ts` untouched.
  3. Run `npm run ladder:validate && npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5F-1`:** Confirm voltmeter readings in `f1-wide-vs-narrow`, `f4-capacitor`, and `f8-pn-diode` remain bounded within `<= 1.15 * |V_source|` over 1,000 steps on both CPU and WebGPU, and `V_switch` in `f5-inductor` still spikes `>= 5 * |V_source|` when the switch opens.

---

# PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`)

## Phase `6.0`: Headless Device & Circuit Physics Feasibility Gate (`BJT`, `JFET`, `RC Filters`, `Flip-Flop`, `Astable`)

* **Phase ID:** `6.0`
* **Status:** READY
* **Depends On (Upstream):** `5A`–`5F`
* **Depended On By (Downstream):** `6C`, `6D`
* **Functional Description:**
  * Before authoring the multi-step UI storyboards for 3-terminal transistors (`6C`) and multi-component analog/digital circuits (`6D`), this phase builds a headless physics verification suite (`tests/feasibility/curriculum-devices.test.ts`) to tune and lock in exact cell coordinates, doping strides, barrier parameters, and grid dimensions (`70x40`, `112x64`, `140x80`).
  * Resolves the **2D planar wire-crossover constraint** required for cross-coupled bistable (`L14` Flip-Flop) and astable (`L15` Multivibrator) circuits.
* **Architectural / Design Description:**
  * **Device & Circuit Targets Verified in `tests/feasibility/curriculum-devices.test.ts`:**
    1. **`L09` NPN BJT (`f9a-bjt-transistor`, Grid `70x40`, micro-view compatible at `36x20`):** Heavily doped N+ Emitter (`stride = 2`), thin lightly doped P-Base (`width = 2..3` cells, `stride = 3`), N-Collector (`stride = 2`). Forward-biasing Base-Emitter ($V_{BE} > 0.8\text{ V}$) must increase Collector current $I_C$ by $\ge 4\times$ over cutoff ($V_{BE} = 0\text{ V}$) with current gain $\beta = I_C / I_B > 2.5$.
    2. **`L11` N-Channel JFET (`f9b-jfet-transistor`, Grid `70x40`, micro-view compatible at `36x20`):** N-type channel (`height = 4..6` cells) flanked on top and bottom by P+ Gate regions connected to the Gate terminal. Reverse-biasing $V_{GS}$ from $0\text{ V}$ to $-8.0\text{ V}$ must expand the top and bottom depletion zones until they merge at the channel centerline, pinching off $I_{DS}$ by $\ge 6\times$.
    3. **`L12` & `L13` RC Low-Pass (`f10-rc-lowpass`) and High-Pass (`f11-rc-highpass`) Filters (Grid `112x64`):** AC sine-wave PSU electrode driving a series resistive neck + parallel-plate capacitor. Peak-to-peak transfer ratio $|V_{\text{out}} / V_{\text{in}}|$ must differ by $\ge 3\times$ between $\omega_{\text{low}} = 0.04$ and $\omega_{\text{high}} = 0.45$.
    4. **`L14` Bistable Flip-Flop (`f12-bistable-flipflop`) & `L15` Astable Multivibrator (`f13-astable-multivibrator`) (Grid `140x80`):** Evaluates planar layout vs. a minimal 2D `Bridge` / coupled-node mechanism so two active switching stages cross-couple cleanly without shorting, achieving non-volatile two-state retention ($\Delta V_Q \ge 3.0\text{ V}$ after trigger removal in `L14`) and $\ge 2$ self-sustained complementary oscillation half-cycles from a pure DC rail in `L15`.
  * Outputs verified coordinates and parameter tables to `docs/CURRICULUM-GEOMETRIES.md`.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 200 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement **Phase 6.0: Headless Physics Feasibility Gate (`tests/feasibility/curriculum-devices.test.ts` & `docs/CURRICULUM-GEOMETRIES.md`) for 3-Terminal Transistors (`BJT`, `MOSFET`, `JFET`), `RC` Filters (`Low-Pass`, `High-Pass`), and Regenerative Circuits (`Flip-Flop`, `Astable Multivibrator`)**.

  1. Design and verify stable 2D grid geometries (`checkStability(world)` passing) in `tests/feasibility/curriculum-devices.test.ts`:
     - **NPN BJT (`70x40`):** Confirm emitter electron injection across a thin P-base into a reverse-biased collector with $I_C(\text{on}) / I_C(\text{off}) \ge 4$ and $I_C / I_B > 2.5$.
     - **N-Channel JFET (`70x40`):** Confirm symmetric top/bottom P+ gate depletion pinch-off of an N-channel with $I_{DS}(V_{GS}=0) / I_{DS}(V_{GS}=-8\text{ V}) \ge 6$.
     - **RC Low-Pass & High-Pass (`112x64`):** Confirm AC amplitude attenuation/transmission ratio $\ge 3\times$ between low and high AC frequencies.
     - **Bistable Latch & Astable Multivibrator (`140x80`):** Confirm stable two-state memory retention (`L14`) and self-sustained periodic relaxation oscillation (`L15`) from a DC source. If a non-intersecting 2D crossover is required for cross-coupling, implement the cleanest minimal mechanism (e.g., split top/bottom supply rails or an insulated jumper pair) with full CPU/WebGPU parity.
  2. Document the exact verified coordinates, doping strides, and world parameters in `docs/CURRICULUM-GEOMETRIES.md`.
  3. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6.0-1`:** Review `docs/CURRICULUM-GEOMETRIES.md` after Phase `6.0` completes to confirm that BJT base recombination does not starve collector current on WebGPU and that the `140x80` astable oscillator period fits within `1–2 s/div` on the oscilloscope (`~150–400` simulation steps per cycle).
  * **[Handoff Note]:** Enforce Left-to-Right Electron Flow Topology: place ContactMinus (Source/Emitter/Cathode) on the LEFT and ContactPlus (Drain/Collector/Anode) on the RIGHT (no closed return loops) so electrons drift left-to-right under V > 0 and align 1:1 with the 1D Band Profile.


---

## Phase `6A`: Curriculum Block A — Foundations of Electrodynamics (`Lessons L01 – L05`)

* **Phase ID:** `6A`
* **Status:** DONE
* **Depends On (Upstream):** `5A`–`5F`
* **Depended On By (Downstream):** `6B`, `6C`, `6D`
* **Functional Description:**
  * **Lesson `L01`: Conductors, Insulators, Semiconductors & Semimetals (`f1-materials-first-principles`, Grid `70x40`)**
    * *Core Phenomenon:* How covalent bond slots (`bondSlots`) and binding energy ($E_b = E_C - E_V$) alone determine whether matter is a conductor, insulator, semiconductor, or semimetal.
    * *Step 1 (`1. Inside a Conductor (Metal)`):* `cameraRect: {x0: 20, y0: 20, x1: 50, y1: 33}` (`~2.4x` zoom), `spotlightRect: {x0: 22, y0: 24, x1: 47, y1: 29}`. Bar filled with `Metal` (`bondSlots = 0, E_b = 0.0 eV`), `V = 0.0 V`, `T = 0.15 eV`. Layers: `freeElectrons: true, bondingElectrons: true, vacancies: false, nucleiVibration: true`. Dock: `band`. Callout points to unbound cyan electrons ($\bullet$) roaming freely in a gapless conduction band.
    * *Step 2 (`2. Inside an Insulator (Wide Bandgap)`):* Morphs bar to `Insulator` (`bondSlots = 1, E_b = 4.50 eV`), sets `V = +6.0 V`, `T = 0.25 eV`. Dock: `band`. Callout highlights paired `Bond e-` locked in stiff covalent springs and the `4.50 eV` chasm between $E_V$ and $E_C$ (`I = 0.00 A`).
    * *Step 3 (`3. Semiconductor vs. Semimetal (Closing the Gap)`):* Morphs bar to `Silicon` with `E_b = 0.04 eV` (semimetal regime) at cryogenic `T = 0.05 eV`, `V = +4.0 V`. Layers: `freeElectrons: true, vacancies: true, bondingElectrons: true`. Dock: `band`. Callout shows $E_C$ and $E_V$ nearly touching ($E_b \to 0$): unlike a true metal (only free electrons, zero bond slots) or a cold semiconductor (frozen out at `T = 0.05 eV`), a **semimetal** has coexisting intrinsic pockets of both mobile `Free e-` ($\bullet$) and mobile `Holes` ($\bigcirc$) even near absolute zero.
    * *Step 4 (`4. Interactive Bandgap Explorer`):* Full view (`1.0x`), `E_b = 1.10 eV` (Silicon), `V = +6.0 V`, `T = 0.25 eV`, opens `Material` drawer tab (`showPrediction: true`). Invites the student to drag `Binding Energy E_b` live between `0.00 eV` (semimetal), `1.10 eV` (semiconductor), and `4.00 eV` (insulator).
  * **Lesson `L02`: What Are Voltage and Current? — Field Before Flow (`f2-field-before-flow`, Grid `70x40`)**
    * *Core Phenomenon:* Battery voltage establishes a spatial gradient of **surface charges** (`Surface +/-`) along wire boundaries at the speed of light ($c$), creating the interior electric field ($\mathbf{E} = -\nabla\phi$) that steers slow-drifting electrons (`Current J`).
    * *Step 1 (`1. Thermal Motion vs. Net Current (0 V)`):* `2.2x` zoom on top wire bend, `V = 0.0 V`, `T = 0.25 eV`. Layers: `freeElectrons: true, currentDensity: true, nucleiVibration: true`. Dock: `scope` (`yt`). Shows fast random thermal velocity ($v_{\text{th}}$) with net `I = 0.00 A`.
    * *Step 2 (`2. Surface Charges Steer the Interior Field`):* `1.0x` full loop, `V = +8.0 V`. Layers: `surfaceCharge: true, electricField: true, voltageMap: true, freeElectrons: false`. Dock: `band`. Highlights the red (`+`) and blue (`-`) surface-charge gradient steering $\mathbf{E}$ around wire bends.
    * *Step 3 (`3. Slow Electron Drift Inside a Fast Field`):* `1.4x` zoom, `V = +8.0 V`. Layers: `freeElectrons: true, currentDensity: true, electricField: true, energyFlow: true`. Dock: `scope` (`yt`). Contrasts Poynting energy flow at speed $c$ with slow collective electron drift $v_d$.
    * *Step 4 (`4. Scaling Voltage & Reversing Polarity`):* `1.0x`, steps `V` to `+14.0 V` with `Ghost Trace` active (`showPrediction: true`).
  * **Lesson `L03`: Resistance, Constrictions & Joule Heating (`f1-wide-vs-narrow`, Grid `70x40`)**
    * *Core Phenomenon:* Current continuity ($I_{\text{wide}} = I_{\text{narrow}}$) forces higher drift velocity and a steeper electric field inside a narrow constriction ($R \propto L/A$), concentrating voltage drop and lattice Joule heating ($\mathbf{J}\cdot\mathbf{E}$).
    * *Step 1 (`1. Current Continuity: Wide vs. Narrow`):* `1.4x` spanning wide and narrow wire segments, `V = +8.0 V`, dual ammeters `I_wide` and `I_narrow`, `freeElectrons: true, currentDensity: true`.
    * *Step 2 (`2. Concentration of Voltage Drop & Electric Field`):* `1.4x`, Voltmeter spanning constriction, `voltageMap: true, electricField: true, surfaceCharge: true`, Dock: `band`.
    * *Step 3 (`3. Microscopic Collisions & Joule Heating`):* `2.6x` zoom on narrow neck, Thermometer probe inside neck, `freeElectrons: true, nucleiVibration: true`.
    * *Step 4 (`4. Ohm's Law & Metallic Temperature Coefficient`):* `1.0x`, Dock: `scope` in **`X-Y (I-V)` mode** (`showPrediction: true`).
  * **Lesson `L04`: Capacitance, Dielectrics & Displacement Current (`f4-capacitor`, Grid `70x40`)**
    * *Core Phenomenon:* Opposing conductor plates separated by an `Insulator` dielectric store energy in $\mathbf{E}$ ($Q = CV$) and conduct AC via displacement current ($\epsilon_0 \partial_t \mathbf{E}$).
    * *Step 1 (`1. Transient Charging Surge (RC Exponential)`):* `1.3x` on capacitor loop, `V = +10.0 V`, switch closes, `V_cap` and `I_lead` probes, `freeElectrons: true, surfaceCharge: true, electricField: true`, Dock: `scope` (`yt`).
    * *Step 2 (`2. Electrostatic Energy Stored in the Gap`):* `2.5x` zoom on plates and dielectric gap, `electricField: true, voltageMap: true (rho mode), bondingElectrons: true`, Dock: `band`.
    * *Step 3 (`3. Discharging & Polarity Reversal`):* `1.3x`, flips voltage to `-10.0 V` with scope `Ghost Trace` and `Peak/Min` badge active.
    * *Step 4 (`4. AC Displacement Current Across an Insulator`):* `1.3x`, switches PSU electrode to `AC Sine Wave` (`acAmp = 8.0 V, acFreq = 0.25`), `currentDensity: true` (`showPrediction: true`).
  * **Lesson `L05`: Inductance, Magnetic Inertia & Flyback Kick (`f5-inductor`, Grid `70x40`)**
    * *Core Phenomenon:* Current circulating around a hollow vacuum-core coil builds magnetic flux $B_z$ ($\odot/\otimes$), and interrupting that current forces $-\partial_t B_z$ to induce a rotational Faraday EMF ($\nabla \times \mathbf{E} = -\partial_t \mathbf{B}$) that fires a $>5\times$ flyback voltage spike across the open switch.
    * *Step 1 (`1. Ramping Current & Building Magnetic Flux (B_z)`):* `1.2x` on coil (`V = +6.0 V`, `Switch: CLOSED`), `magneticField: true, currentDensity: true, freeElectrons: true`, Dock: `scope` (`yt`).
    * *Step 2 (`2. Steady-State Magnetic Energy Storage`):* `2.0x` zoom on coil core after warmup (`I_coil ~ 1.2 A`, `coreBz > 0.012`), `magneticField: true, energyFlow: true`.
    * *Step 3 (`3. Opening the Switch: Faraday Flyback Spike`):* `1.5x` framing coil core and switch gap (`Switch: OPEN`), Voltmeter across switch, `electricField: true, magneticField: true, voltageMap: true`, Dock: `scope` (`yt` with `Peak/Min` badge).
    * *Step 4 (`4. Prediction: Inductive Kick & Snubbing`):* `1.0x` (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L01` (`f1-materials-first-principles`), `L02` (`f2-field-before-flow`), `L03` (`f1-wide-vs-narrow`), `L04` (`f4-capacitor`), and `L05` (`f5-inductor`) on standardized `70x40` grids in `src/ui/experiments.ts` (while preserving `f3-energy-through-field`, `f6-metal-temperature`, and `sandbox-editor`) and exports `lessons/*.json` + `lessons/index.json`.
  * Quantitative targets verified in `tests/ui/lessons.test.ts`:
    * `L01`: $|I(\text{Metal}, E_b=0)| > 0.25\text{ A}$ vs. $|I(\text{Insulator}, E_b=4.5)| < 0.02\text{ A}$.
    * `L02`: zero-bias $|I(0\text{ V})| < 0.03\text{ A}$ and forward $|I(8\text{ V})| > 0.30\text{ A}$.
    * `L03`: current continuity $|I_{\text{wide}} - I_{\text{narrow}}| / |I_{\text{wide}}| < 0.20$ and neck temperature rise $\Delta T_{\text{neck}} > 0.05\text{ eV}$.
    * `L04`: DC steady-state block $|I_{\text{DC}}(t \gg RC)| < 0.05\text{ A}$ vs. AC displacement current $|I_{\text{AC,rms}}| > 0.15\text{ A}$.
    * `L05`: open-switch inductive flyback spike $|V_{\text{peak}}| \ge 5 \cdot |V_{\text{source}}|$ ($\ge 30\text{ V}$ for $6\text{ V}$ source).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/IMPLEMENTATION-LADDER.md` (Phase 6A) and implement **Phase 6A: First-Principles Electrodynamics Storyboard Curriculum (`L01` Conductors/Insulators/Semimetals, `L02` Voltage & Current, `L03` Resistance & Heating, `L04` Capacitance, `L05` Inductance & Flyback)** in `src/ui/experiments.ts` and `lessons/*.json`.

  1. Author the complete 4-step `LessonStep[]` storyboards for `L01` through `L05` with exact `cameraRect`, `spotlightRect`, `protectRects`, `layers`, `activeDockTab`, `scopeMode`, `materialOverrides` / `electrodeOverrides`, `callouts` (with `targetCell` pins), and Step 4 prediction challenges.
  2. Run `npm run export:lessons` and add automated storyboard tests in `tests/ui/lessons.test.ts` verifying each lesson's 4 steps.
  3. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6A-1`:** Ensure `tests/ui/lessons.test.ts` and `tests/ui/tooltips.test.ts` are updated cleanly when adding new curriculum preset IDs to `#experiment-select` and `lessons/index.json`.
  * **[Handoff Note]:** Enforce Left-to-Right Linear Rail Topology (ContactMinus on left, ContactPlus on right, electrons moving left-to-right for V > 0, no bottom return loop) for L01, L02, L03, and L04 (only L05 inductor keeps a 2D hollow coil loop for Bz flux), and update any affected geometry assertions in tests/ui/experiments.test.ts.

  * **[Handoff Note]:** Use LessonStep[], morphSceneCells (src/sim/morph.ts), and applyLessonStep (src/ui/storyboard.ts) following the f8-pn-diode reference storyboard.

  * **[Handoff Note]:** Layers surfaceCharge (bit 8) and currentDensity (bit 9) are available in LayerVisibility and packLayerFlags for L02 and L04 storyboards.


---

## Phase `6B`: Curriculum Block B — Semiconductors, Extrinsic Doping & The PN Diode (`Lessons L06 – L08`)

* **Phase ID:** `6B`
* **Status:** READY
* **Depends On (Upstream):** `5A`–`5F`, `6A`
* **Depended On By (Downstream):** `6C`, `6D`
* **Functional Description:**
  * **Lesson `L06`: Intrinsic Semiconductors, Band Gap & Thermal Activation (`f7-silicon-temperature`, Grid `70x40`)**
    * *Core Phenomenon:* Thermal phonon excitation across a finite bandgap ($E_b = 1.10\text{ eV}$) creates equal electron-hole pairs ($n = p$), causing resistance to drop exponentially with temperature (NTC thermistor), whereas collapsing $E_b \to 0$ turns the crystal into a semimetal.
    * *Step 1 (`1. Cryogenic Freeze-Out (T = 0.05 eV)`):* `2.8x` zoom on intrinsic `Silicon` bar (`E_b = 1.10 eV, V = +6.0 V, T = 0.05 eV`), `bondingElectrons: true, freeElectrons: true, vacancies: true, nucleiVibration: true`, Dock: `band`.
    * *Step 2 (`2. Thermal Bond Breaking & Electron-Hole Pairs (T = 0.30 eV)`):* `2.4x` zoom, raises `T` to `0.30 eV`, Dock: `band`.
    * *Step 3 (`3. Hot Silicon: Exponential NTC Conduction (T = 0.65 eV)`):* `1.2x` zoom, `T = 0.65 eV`, Dock: `scope` (`yt` with `Ghost Trace`).
    * *Step 4 (`4. Semiconductor vs. Semimetal Threshold`):* `2.0x` zoom, returns `T` to `0.06 eV`, switches dock to `band`, and steps `E_b` down to `0.02 eV` (`showPrediction: true`).
  * **Lesson `L07`: Extrinsic Doping — P-Type Acceptors & N-Type Donors (`f7b-extrinsic-doping`, Grid `70x40`)**
    * *Core Phenomenon:* Substituting `1:4` lattice sites with `Donor` ($\oplus$) or `Acceptor` ($\ominus$) impurity atoms creates abundant majority carriers (`Free e-` or `Holes`) at room temperature while keeping every region macroscopically charge-neutral ($\rho = 0$).
    * *Step 1 (`1. Intrinsic Silicon Baseline`):* `2.4x` zoom on pure `Silicon` at low `T = 0.12 eV`, `V = +4.0 V`, Dock: `band`.
    * *Step 2 (`2. N-Type Doping: Donor Ions (+) & Majority Electrons`):* Surgically morphs (`cellPatches`) the bar to `Donor` (`stride = 2`), `2.6x` zoom, `freeElectrons: true, vacancies: true, bondingElectrons: true`, Dock: `band`.
    * *Step 3 (`3. P-Type Doping: Acceptor Ions (-) & Majority Holes`):* Surgically morphs the bar to `Acceptor` (`stride = 2`), `2.6x` zoom, Dock: `band`.
    * *Step 4 (`4. Macroscopic Charge Neutrality (rho = 0)`):* `1.5x` zoom, `V = 0.0 V`, enables `voltageMap` in `Charge rho` mode (`showPrediction: true`).
  * **Lesson `L08`: The PN Junction, Depletion Region & Diode Rectification (`f8-pn-diode`, Grid `70x40`)**
    * *Core Phenomenon:* Joining P-type and N-type silicon causes majority carriers to diffuse and recombine across `x = 35`, uncovering a fixed $\ominus / \oplus$ space-charge dipole (**depletion region** $W_{\text{dep}}$) whose built-in electric field bends the energy bands ($qV_{bi}$) and creates a one-way current valve.
    * *Step 1 (`1. Diffusion & Uncovering the Depletion Dipole (0 V)`):* `2.2x` zoom on `{x0: 20, y0: 19, x1: 50, y1: 34}`, `spotlightRect: {x0: 25, y0: 23, x1: 45, y1: 30}`, `V = 0.0 V`, `warmupSteps: 120`. Layers: `freeElectrons: true, vacancies: true, electricField: true, voltageMap: true (rho mode)`.
    * *Step 2 (`2. Built-In Potential Hill & Band Bending (qV_bi)`):* `2.0x` zoom on diode bar, switches dock to **`1D Band & Potential Profile`**.
    * *Step 3 (`3. Forward Bias (+6 V): Collapsing the Depletion Zone`):* `1.0x` full circuit, `V = +6.0 V`, `freeElectrons: true, vacancies: true, currentDensity: true, electricField: true`.
    * *Step 4 (`4. Reverse Bias (-6 V): Widening the Depletion Barrier`):* `1.6x` zoom on diode, `V = -6.0 V`, `freeElectrons: true, vacancies: true, electricField: true, voltageMap: true (rho mode)`, Dock: `scope` in **`X-Y (I-V)` mode** with `Ghost Trace` (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L06` (`f7-silicon-temperature`), `L07` (`f7b-extrinsic-doping`), and `L08` (`f8-pn-diode`) on `70x40` grids (with `36x20` micro-zoom camera frames on the junction core), using `morphSceneCells` in `L07` and `warmupSteps: 120` in `L08` Step 1 so the equilibrium zero-bias depletion zone is immediately visible on load.
  * Quantitative targets verified in `tests/ui/lessons.test.ts`:
    * `L06`: NTC thermal activation ratio $|I(T=0.65\text{ eV})| / \max(|I(T=0.05\text{ eV})|, 10^{-3}) \ge 5.0$.
    * `L07`: local charge neutrality $|\langle\rho\rangle| < 0.02$ after N-type and P-type `morphSceneCells` patches, with doped conductivity $\ge 3\times$ intrinsic baseline at $T = 0.12\text{ eV}$.
    * `L08`: diode rectification ratio $|I(+6\text{ V})| / \max(|I(-6\text{ V})|, 10^{-3}) \ge 8.0$ and depletion width expansion $W_{\text{dep}}(-6\text{ V}) / W_{\text{dep}}(0\text{ V}) \ge 1.6$.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 150 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/IMPLEMENTATION-LADDER.md` (Phase 6B) and implement **Phase 6B: Solid-State & PN Junction Storyboard Curriculum (`L06` Intrinsic Semiconductors & Bandgap, `L07` Extrinsic P & N Doping, `L08` PN Junction, Depletion Region & Diode Rectification)** in `src/ui/experiments.ts` and `lessons/*.json`.

  1. Author the 4-step `LessonStep[]` storyboards for `L06`, `L07`, and `L08` with `cameraRect`, `spotlightRect`, `cellPatches` (for live N/P doping morphs in `L07`), `warmupSteps` (for zero-bias depletion formation in `L08` Step 1), `1D Band & Potential Profile` transitions, and Step 4 prediction challenges.
  2. Run `npm run export:lessons` and add automated verification tests in `tests/ui/lessons.test.ts`.
  3. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6B-1`:** Verify in `L08` Step 1 (`V = 0 V`) and Step 4 (`V = -6 V`) that the shaded depletion width $W_{\text{dep}}$ in `bandProfile.ts` visibly widens by $\ge 1.6\times$ when switching from `0 V` to `-6 V`.
  * **[Handoff Note]:** Enforce Left-to-Right Linear Rail Topology (ContactMinus on left, ContactPlus on right, no bottom return loop) for L06, L07, and L08 so electrons drift left-to-right under V > 0 and the 1D Band Profile aligns vertically with the bar.


---

## Phase `6C`: Curriculum Block C — Three-Terminal Transistors: `BJT`, `MOSFET` & `JFET` (`Lessons L09 – L11`)

* **Phase ID:** `6C`
* **Status:** BLOCKED (5F, 6.0, 6B)
* **Depends On (Upstream):** `5A`–`5F`, `6.0`, `6B`
* **Depended On By (Downstream):** `6D`
* **Functional Description:**
  * **Lesson `L09`: Bipolar Junction Transistor — NPN BJT (`f9a-bjt-transistor`, Grid `70x40`)**
    * *Core Phenomenon:* How a small forward Base-Emitter bias ($V_{BE}$) lowers the Emitter-Base potential barrier of an `N+ | thin P-Base | N` sandwich, injecting minority electrons across the narrow P-Base into the reverse-biased Base-Collector depletion waterfall ($I_C = \beta I_B$).
    * *Step 1 (`1. Back-to-Back Depletion Zones in Cutoff (V_BE = 0 V)`):* `2.0x` zoom on `N+ Emitter | thin P-Base (3 cells) | N-Collector` (`V_CE = +8.0 V, V_BE = 0.0 V`), Voltmeter spanning Emitter $\to$ Base $\to$ Collector, Ammeters `I_B` and `I_C`, Dock: `band`.
    * *Step 2 (`2. Forward-Biasing the Base (V_BE = +1.8 V): Minority Injection`):* `2.4x` zoom on junctions, sets `gateVoltage` ($V_{BE}$) to `+1.8 V`, Dock: `band`.
    * *Step 3 (`3. Swept Down the Collector Waterfall (Current Amplification)`):* `1.4x` zoom showing Base and Collector leads (`I_B` vs. `I_C`), `currentDensity: true`, Dock: `scope` (`yt`).
    * *Step 4 (`4. Active Control vs. Cutoff Explorer`):* `1.0x` full circuit, `#group-gate-voltage` labeled `Base V_BE` (`showPrediction: true`).
  * **Lesson `L10`: MOSFET — Insulated-Gate Field-Effect Transistor (`f9-mosfet-transistor`, Grid `70x40`)**
    * *Core Phenomenon:* How a voltage on an insulated `Metal` Gate (`I_G = 0.00 A`) projects an electric field across a thin `Insulator` oxide that repels holes and pulls a thin **N-type inversion layer** of mobile electrons to the semiconductor surface, connecting Source and Drain.
    * *Step 1 (`1. Normally-Off Blocking State (V_GS = 0 V)`):* `2.0x` zoom on `N+ Source | P-Body | N+ Drain` beneath `Insulator` gate oxide (`V_DS = +6.0 V, V_GS = 0.0 V`), Dock: `band`.
    * *Step 2 (`2. Capacitive Field & Hole Depletion Beneath the Oxide (V_GS = +2.0 V)`):* `2.6x` zoom on Gate-Oxide-Body interface, `V_GS = +2.0 V`, `surfaceCharge: true, electricField: true, vacancies: true`.
    * *Step 3 (`3. Surface Inversion & Channel Conduction (V_GS = +4.5 V)`):* `2.2x` zoom, `V_GS = +4.5 V`, `freeElectrons: true, vacancies: true, currentDensity: true, electricField: true`, Dock: `scope` (`yt`).
    * *Step 4 (`4. MOSFET I-V Output Characteristics`):* `1.0x`, Dock: `scope` in **`X-Y (I-V)` mode** (`showPrediction: true`).
  * **Lesson `L11`: JFET — Depletion-Mode Junction Field-Effect Transistor (`f9b-jfet-transistor`, Grid `70x40`)**
    * *Core Phenomenon:* How a normally-conducting N-type semiconductor channel is throttled and pinched off by applying a **reverse bias** ($V_{GS} < 0$) to top and bottom P+ Gate regions, expanding their **depletion zones** inward until they merge and close the channel.
    * *Step 1 (`1. Normally-On Open Channel (V_GS = 0 V)`):* `2.0x` zoom on N-channel flanked by top and bottom P+ Gate bars (`V_DS = +6.0 V, V_GS = 0.0 V`), `freeElectrons: true, currentDensity: true, voltageMap: true (rho mode)`, Dock: `scope` (`yt`).
    * *Step 2 (`2. Squeezing the Channel with Reverse Gate Bias (V_GS = -3.5 V)`):* `2.2x` zoom, `V_GS = -3.5 V`, `freeElectrons: true, electricField: true, voltageMap: true (rho mode)`.
    * *Step 3 (`3. Complete Depletion Pinch-Off (V_GS = -7.5 V)`):* `2.4x` zoom on channel center, `V_GS = -7.5 V`, vertical Voltmeter (`Top Gate -> Channel -> Bottom Gate`), Dock: `band`.
    * *Step 4 (`4. Comparing All Three Transistor Families`):* `1.0x` (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L09` (`f9a-bjt-transistor`), `L10` (`f9-mosfet-transistor`), and `L11` (`f9b-jfet-transistor`) on `70x40` grids using the verified coordinates from `docs/CURRICULUM-GEOMETRIES.md` (Phase `6.0`), and dynamically configures `#group-gate-voltage` (`#label-gate-voltage`, `min`, `max`, `step`) per lesson (`[0, 5]` for BJT/MOSFET, `[-8, 0]` for JFET).
  * Quantitative targets verified in `tests/ui/lessons.test.ts` and `tests/feasibility/curriculum-devices.test.ts`:
    * `L09` (`f9a-bjt-transistor`, `70x40`): $I_C(V_{BE}=+1.8\text{ V}) / \max(I_C(V_{BE}=0\text{ V}), 10^{-3}) \ge 4.0$ and $\beta = I_C / I_B > 2.5$.
    * `L10` (`f9-mosfet-transistor`, `70x40`): $I_{DS}(V_{GS}=+4.5\text{ V}) / \max(I_{DS}(V_{GS}=0\text{ V}), 10^{-3}) \ge 5.0$ with insulated gate leakage $|I_G| < 0.01\text{ A}$.
    * `L11` (`f9b-jfet-transistor`, `70x40`): depletion pinch-off ratio $I_{DS}(V_{GS}=0\text{ V}) / \max(I_{DS}(V_{GS}=-7.5\text{ V}), 10^{-3}) \ge 6.0$.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Using the verified geometries from `docs/CURRICULUM-GEOMETRIES.md` (Phase 6.0) and the specifications in `docs/IMPLEMENTATION-LADDER.md` (Phase 6C), implement **Phase 6C: Three-Terminal Transistor Storyboard Curriculum (`L09` NPN BJT, `L10` N-Channel MOSFET, `L11` N-Channel JFET)** in `src/ui/experiments.ts` and `lessons/*.json`.

  1. Author the 4-step `LessonStep[]` storyboards for `L09`, `L10`, and `L11`, configuring `#group-gate-voltage` bounds (`[-8, 0]` for JFET, `[0, 6]` for BJT/MOSFET), multi-probe placements (`I_B`/`I_C`, vertical JFET pinch-off voltmeter), and `1D Band` / `Oscilloscope` transitions.
  2. Run `npm run export:lessons` and add automated verification tests in `tests/ui/lessons.test.ts` asserting each transistor's on/off current modulation across steps.
  3. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6C-1`:** Ensure that when `L09` (`BJT`) or `L11` (`JFET`) is loaded, the `npn-bjt` and `jfet` prefabs in `#stamp-select` match the lesson's verified geometry so students can stamp additional transistors in Sandbox Mode.
  * **[Handoff Note]:** Enforce Left-to-Right Electron Flow for all 3 transistors (L09 NPN BJT, L10 MOSFET, L11 JFET): Emitter/Source (ContactMinus) on LEFT, Base/Gate in CENTER, Collector/Drain (ContactPlus) on RIGHT so electrons flow left-to-right.


---

## Phase `6D`: Curriculum Block D — Analog Filters, Flip-Flops & Multivibrators (`Lessons L12 – L15`)

* **Phase ID:** `6D`
* **Status:** BLOCKED (5F, 6.0, 6C)
* **Depends On (Upstream):** `5A`–`5F`, `6.0`, `6A`–`6C`
* **Depended On By (Downstream):** `PHYS-1`, `7A`
* **Functional Description:**
  * **Lesson `L12`: RC Low-Pass Filter (`f10-rc-lowpass`, Grid `112x64`)**
    * *Core Phenomenon:* A series resistive constriction ($R$) followed by a shunt parallel-plate capacitor ($C$) passes slow DC / low-frequency AC signals to the output ($V_{\text{out}} \approx V_{\text{in}}$) while shunting rapid high-frequency AC fluctuations before the capacitor can charge ($V_{\text{out}} \to 0$).
    * *Step 1 (`1. Series R + Shunt C Topology & DC Pass-Through`):* `1.0x` on `112x64` (`DC mode, V = +8.0 V`), dual voltmeters `V_in` (cyan) and `V_out` (emerald), Dock: `scope` (`yt`).
    * *Step 2 (`2. Low-Frequency AC Passband (omega << 1/RC)`):* `1.0x`, sets PSU electrode via `electrodeOverrides` to slow AC sine wave (`mode: 'ac', acAmp: 8.0, acFreq: 0.04`), Dock: `scope` (`yt`).
    * *Step 3 (`3. High-Frequency AC Attenuation (omega >> 1/RC)`):* `1.4x` zoom on R-C node and capacitor, steps `acFreq` to `0.45` with `Ghost Trace` and `Peak/Min` badge active.
    * *Step 4 (`4. Interactive Corner Frequency Explorer`):* `1.0x` (`showPrediction: true`).
  * **Lesson `L13`: RC High-Pass Filter & Edge Detector (`f11-rc-highpass`, Grid `112x64`)**
    * *Core Phenomenon:* Placing the parallel-plate **capacitor in series** with the signal path and the **resistor in shunt** to the return rail blocks steady DC and slow waves while transmitting rapid voltage transitions ($dV_{\text{in}}/dt$) and high-frequency AC via displacement current.
    * *Step 1 (`1. Series Capacitor Blocks Steady DC`):* `1.0x` on `112x64` (`DC mode, V = +8.0 V, warmupSteps: 160`), dual voltmeters `V_in` (cyan) and `V_out` (emerald, across shunt resistor).
    * *Step 2 (`2. Edge Detection: Differentiating a Voltage Step`):* `1.2x` zoom, flips input polarity (`+8 V -> -8 V`) with `Ghost Trace` active.
    * *Step 3 (`3. High-Frequency AC Passband (omega >> 1/RC)`):* `1.0x`, switches source to fast AC (`mode: 'ac', acAmp: 8.0, acFreq: 0.45`).
    * *Step 4 (`4. Low-Frequency Roll-Off & Filter Comparison`):* `1.0x`, steps `acFreq` down to `0.04` with `Ghost Trace` active (`showPrediction: true`).
  * **Lesson `L14`: Bistable Flip-Flop / Latch — 1-Bit Electronic Memory (`f12-bistable-flipflop`, Grid `140x80`)**
    * *Core Phenomenon:* Cross-coupling two active switching stages creates positive feedback with two stable equilibrium states (`State 0: Q = LOW, Q_bar = HIGH` and `State 1: Q = HIGH, Q_bar = LOW`) that store 1 bit of digital memory indefinitely after a trigger pulse ends.
    * *Step 1 (`1. Cross-Coupled Equilibrium: Storing State 0`):* `1.0x` on `140x80` showing Stage A and Stage B with dual voltmeters `V_Q` (cyan) and `V_Qbar` (emerald).
    * *Step 2 (`2. Triggering a Set Pulse: Regenerative Flip`):* `1.4x` zoom on cross-coupling paths, applies Set trigger bias.
    * *Step 3 (`3. Non-Volatile Static Memory After Trigger Removal`):* `1.0x`, removes trigger input (`gateVoltage = 0.0 V`), Dock: `scope` (`yt` with `Ghost Trace`).
    * *Step 4 (`4. Interactive Set / Reset Memory Toggle`):* `1.0x` (`showPrediction: true`).
  * **Lesson `L15`: Astable Multivibrator — Self-Sustained Oscillator (`f13-astable-multivibrator`, Grid `140x80`)**
    * *Core Phenomenon:* Replacing static coupling with $RC$ capacitive timing networks removes any stable DC equilibrium, causing a DC-powered circuit to perpetually flip back and forth and generate its own periodic clock wave.
    * *Step 1 (`1. Pure DC Battery In, Periodic Clock Wave Out`):* `1.0x` on `140x80` powered by constant DC supply (`V = +10.0 V`), dual voltmeters `V_out1` (cyan) and `V_out2` (emerald), Dock: `scope` (`yt`).
    * *Step 2 (`2. Half-Cycle A: RC Capacitive Timing Ramp`):* `1.8x` zoom on coupling capacitor and charging resistor, `surfaceCharge: true, electricField: true, freeElectrons: true`.
    * *Step 3 (`3. Half-Cycle B: Regenerative Snap & Recharge`):* `1.4x` zoom on active switching stage during turnover, `currentDensity: true, voltageMap: true`.
    * *Step 4 (`4. Nonlinear Limit Cycle in X-Y Phase Space`):* `1.0x`, switches dock to **`X-Y` mode** (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L12` (`f10-rc-lowpass`, Grid `112x64`), `L13` (`f11-rc-highpass`, Grid `112x64`), `L14` (`f12-bistable-flipflop`, Grid `140x80`), and `L15` (`f13-astable-multivibrator`, Grid `140x80`) using the dynamic grid presets from Phase `5B`, dual-voltmeter scope traces from Phase `5D`, `electrodeOverrides` from Phase `5E`, and verified device geometries from `docs/CURRICULUM-GEOMETRIES.md` (Phase `6.0`).
  * Quantitative targets verified in `tests/ui/lessons.test.ts` and `tests/feasibility/curriculum-devices.test.ts`:
    * `L12` (`f10-rc-lowpass`, `112x64`): low-frequency passband gain $|V_{\text{out}}/V_{\text{in}}|_{\omega=0.04} \ge 0.70$ and high-frequency attenuation ratio $|V_{\text{out}}/V_{\text{in}}|_{\omega=0.04} / |V_{\text{out}}/V_{\text{in}}|_{\omega=0.45} \ge 3.0$.
    * `L13` (`f11-rc-highpass`, `112x64`): DC blocking $|V_{\text{out}}(\text{DC})| < 0.4\text{ V}$ after warmup and high-frequency transmission ratio $|V_{\text{out}}/V_{\text{in}}|_{\omega=0.45} / |V_{\text{out}}/V_{\text{in}}|_{\omega=0.04} \ge 3.0$.
    * `L14` (`f12-bistable-flipflop`, `140x80`): bistable state separation $|V_Q - V_{\bar{Q}}| \ge 3.0\text{ V}$ retained across $\ge 200$ steps after Set/Reset trigger removal.
    * `L15` (`f13-astable-multivibrator`, `140x80`): self-sustained periodic oscillation from constant DC input ($V_{\text{supply}} = +10.0\text{ V}$) with $\ge 2$ zero-crossings of $V_{\text{out1}} - V_{\text{out2}}$ and peak-to-peak swing $\ge 3.0\text{ V}$.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Using the verified geometries from `docs/CURRICULUM-GEOMETRIES.md` (Phase 6.0) and the specifications in `docs/IMPLEMENTATION-LADDER.md` (Phase 6D), implement **Phase 6D: Multi-Component Analog & Digital Circuit Storyboard Curriculum (`L12` RC Low-Pass Filter, `L13` RC High-Pass Filter, `L14` Bistable Flip-Flop, `L15` Astable Multivibrator)** on `112x64` and `140x80` grids in `src/ui/experiments.ts` and `lessons/*.json`.

  1. Author the 4-step `LessonStep[]` storyboards for `L12`, `L13`, `L14`, and `L15`, including `electrodeOverrides` (for low/high AC frequency sweeps in `L12`/`L13`), dual-voltmeter scope traces (`V_in`/`V_out` and `V_Q`/`V_Qbar`), and Step 4 prediction challenges.
  2. Run `npm run export:lessons` and add automated verification tests in `tests/ui/lessons.test.ts` and `tests/ui/experiments.test.ts`.
  3. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6D-1`:** After completing Phase `6D`, run a full 15-lesson browser walkthrough (`L01` through `L15`) at `1920x1080` to verify that every step's callout cards obey `protectRects` avoidance and never obscure active circuit branches.
  * **[Handoff Note]:** Enforce Left-to-Right Topology for L12-L15: place input/negative supply terminals on the left and output/positive supply terminals on the right so electron drift and signal propagation flow left-to-right.


---

# PART III: Phase PHYS — First-Principles Magic-Number Elimination & Solver De-Calibration (`PHYS-1` – `PHYS-3`)

## Phase `PHYS-1`: Tier 1 Magic-Number Elimination — Relativistic Boris Push, Unified `relaxCoupling` & Contact/Turn-On De-Tuning

* **Phase ID:** `PHYS-1`
* **Status:** BLOCKED (6D)
* **Depends On (Upstream):** `5A`–`5F`, `6.0`, `6A`–`6D`
* **Depended On By (Downstream):** `PHYS-2`, `7A`
* **Functional Description:**
  * Eliminates the Tier 1 redundant speed clamps, dead parameters, and CPU/WebGPU tuning drift accumulated during earlier calibration loops without altering macroscopic lesson behavior.
  * Retires `MAX_FREE_ELECTRON_SPEED = 3.4` (`0.68c`) by activating the existing relativistic proper-velocity Boris integrator (`u = gamma * v`), which naturally bounds carrier speeds strictly below `world.c`.
  * Unifies CPU and WebGPU longitudinal relaxation (`jAlpha`) and contact-edge space-charge thresholds (`localRho`) so `WorldSettings.relaxCoupling` is no longer a dead `void relaxCoupling` parameter.
* **Architectural / Design Description:**
  * **Relativistic Boris Push (`src/sim/forces.ts:31, 135-162`, `src/sim/engine.ts:491`, `src/webgpu/stages/push.ts:46, 52-72, 716`):** Pass `this.world.c` (CPU) and `params.c` (WebGPU) into `borisPush(...)` instead of `0.0`, and remove the post-push `clampElectronSpeed(tempV, MAX_FREE_ELECTRON_SPEED)` hard clamp.
  * **Unified `relaxCoupling` (`src/sim/poisson.ts:252, 285`, `src/webgpu/stages/fields.ts:404, 434`, `src/webgpu/layout.ts`):** Remove `void relaxCoupling;` in `relaxDirichletPhi` and unify the hardcoded CPU (`jAlpha = 0.15`) and WebGPU (`0.05`) longitudinal replenishment factors onto `relaxCoupling`.
  * **Contact Space-Charge Threshold Parity (`src/sim/engine.ts:424`, `src/webgpu/stages/push.ts:682`):** Unify the split CPU (`localRho > 0.35`) and WebGPU (`localRho > 0.45`) contact-to-wire space-charge unsticking threshold onto a single grid-derived threshold.
  * **Transit-Time PSU Turn-On Ramp (`src/sim/psu.ts:294`):** Replace the hardcoded `min(1.0, 0.35 + 0.65 * (time / 1.5))` startup ramp with a smooth light-transit ramp parameterized by `c * time / max(width, height)`.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement **Phase PHYS-1: Tier 1 Magic-Number Elimination — Relativistic Boris Push, Unified `relaxCoupling` & Contact/Turn-On De-Tuning**.

  1. **Relativistic Boris Push Integration (`forces.ts`, `engine.ts`, `stages/push.ts`):**
     - Pass `this.world.c` (CPU) and `params.c` (WebGPU) to `borisPush(...)` instead of `0.0`.
     - Remove the post-push hard clamp `clampElectronSpeed(tempV, MAX_FREE_ELECTRON_SPEED)` and retire `MAX_FREE_ELECTRON_SPEED = 3.4` across CPU and WebGPU.
  2. **Unified `relaxCoupling` Factor (`poisson.ts`, `stages/fields.ts`, `layout.ts`):**
     - Remove `void relaxCoupling;` in `relaxDirichletPhi`.
     - Parameterize CPU `jAlpha = 0.15` and WebGPU `0.05` longitudinal replenishment factors from `WorldSettings.relaxCoupling`.
  3. **Contact Space-Charge Threshold Parity (`engine.ts`, `stages/push.ts`):**
     - Unify split CPU (`localRho > 0.35`) and WebGPU (`localRho > 0.45`) contact-to-wire space-charge unsticking threshold onto a single grid-derived threshold.
  4. **Transit-Time PSU Turn-On Ramp (`psu.ts`):**
     - Replace hardcoded `min(1.0, 0.35 + 0.65 * (time / 1.5))` with smooth light-transit ramp parameterized by `c * time / max(width, height)`.
  5. **Verification Gate:**
     - Validate WGSL with `electron-canvas_wgsl-tools`.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-1-1`:** Confirm that relativistic Boris integration at `c = 5` preserves all 15 lesson quantitative targets (`tests/ui/lessons.test.ts` and `tests/feasibility/curriculum-devices.test.ts`) with zero Courant or CFL violations.

---

## Phase `PHYS-2`: Tier 2 Field & Contact De-Calibration — Helmholtz Longitudinal Projection, Field-Driven Ohmic Contacts & Boltzmann Bound Scaling

* **Phase ID:** `PHYS-2`
* **Status:** BLOCKED (PHYS-1)
* **Depends On (Upstream):** `PHYS-1`
* **Depended On By (Downstream):** `PHYS-3`, `7A`
* **Functional Description:**
  * Eliminates the Tier 2 field-coupling and battery-pump magic numbers that were originally introduced to compensate for 6-sweep SOR potential lag and non-local carrier teleportation.
  * Makes the Yee electric field longitudinal component match `-grad(phi)` by construction so `-int E · dl` and `phi(b) - phi(a)` agree without one-way `jAlpha` boosts.
* **Architectural / Design Description:**
  * **Helmholtz Longitudinal/Transverse Field Projection (`src/sim/poisson.ts:300-374`, `src/webgpu/stages/fields.ts:380-450`):** Decompose the electric field update into transverse Faraday induction (`E_trans = E + grad(phiPrev)`) and exact longitudinal electrostatic gradient (`-grad(phi)`), retiring the hardcoded `alpha = 0.55` electrode factor and `jAlpha` one-way rectifier while preserving open-switch rotational Faraday induction (`-dB/dt`) in `L05`.
  * **Field-Driven Neutral Ohmic Contact Reservoirs (`src/sim/pump.ts:609-689`, `src/webgpu/stages/pump.ts:196-292`):** Replace the 5 empirical pump constants (`frac = clamp(0.06 + 0.06 * deltaV, 0.10, 0.30)`, `0.72` interior threshold, `0.42` edge offset, `vDrift = min(1.2, 0.35 * sqrt(deltaV))`, `cooldown = 5`) with local charge-neutral Ohmic contact replenishment driven directly by the boundary electric field `-grad(phi)`.
  * **Boltzmann-Derived Bound-Electron Thermostat Scaling (`src/sim/thermostat.ts:55`, `src/sim/bonds.ts:593`, `src/webgpu/stages/thermostat.ts:193`):** Replace `boundScale = clamp((T - 0.25) * 1.5 + 0.20, 0.20, 1.0)` with a parameterless Boltzmann factor derived from `T / bindingEnergy`.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement **Phase PHYS-2: Tier 2 Field & Contact De-Calibration — Helmholtz Longitudinal Projection, Field-Driven Ohmic Contacts & Boltzmann Bound Scaling**.

  1. **Helmholtz Longitudinal/Transverse Field Projection (`poisson.ts`, `stages/fields.ts`):**
     - Decompose the electric field update into transverse Faraday induction (`E_trans = E + grad(phiPrev)`) and exact longitudinal electrostatic gradient (`-grad(phi)`).
     - Retire the hardcoded `alpha = 0.55` electrode factor and `jAlpha` one-way rectifier while preserving open-switch rotational Faraday induction (`-dB/dt`) in `L05`.
  2. **Field-Driven Neutral Ohmic Contact Reservoirs (`pump.ts`, `stages/pump.ts`):**
     - Replace the 5 empirical injection heuristics (`frac = clamp(0.06 + 0.06 * deltaV, 0.10, 0.30)`, `0.72` interior threshold, `0.42` edge offset, `vDrift = min(1.2, 0.35 * sqrt(deltaV))`, `cooldown = 5`) with local charge-neutral Ohmic contact replenishment driven directly by the boundary electric field `-grad(phi)`.
  3. **Boltzmann-Derived Bound-Electron Thermostat Scaling (`thermostat.ts`, `bonds.ts`, `stages/thermostat.ts`):**
     - Replace `boundScale = clamp((T - 0.25) * 1.5 + 0.20, 0.20, 1.0)` with a parameterless Boltzmann factor derived from `T / bindingEnergy`.
  4. **Verification Gate:**
     - Validate WGSL with `electron-canvas_wgsl-tools`.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-2-1`:** Verify that `voltageBetween` (`-int E · dl`) and `samplePhi(b) - samplePhi(a)` agree within `<= 10%` across `L01`–`L15` and that `f5-inductor` retains its `>= 5x` open-switch flyback spike.

---

## Phase `PHYS-3`: Tier 3 Semiconductor Bond & Interface De-Calibration — Continuous Orbital Potential & Energy-Conserving Band Transitions

* **Phase ID:** `PHYS-3`
* **Status:** BLOCKED (PHYS-2)
* **Depends On (Upstream):** `PHYS-2`
* **Depended On By (Downstream):** `7A`
* **Functional Description:**
  * Replaces the Tier 3 piecewise semiconductor state-machine thresholds (~15 magic numbers across `bondDynamics.ts`, `bonds.ts`, `forces.ts`, and `stages/bonds.ts`) with a continuous saturating orbital potential and a unified energy-conservation law for ionization, capture, vacancy hopping, and metal-semiconductor contacts.
* **Architectural / Design Description:**
  * **Continuous Saturating Orbital Well (`src/sim/bonds.ts:162-171`, `src/sim/bondDynamics.ts:240, 331-342`, `src/webgpu/stages/bonds.ts`):** Replace the `0.75` host stiffness multiplier, `1 + 12 * distSq^2` anharmonic wall, `thermoScale = clamp((T - 0.25) * 4.0, 0, 1)`, and `0.25`/`0.65 * Ef` ionization gates with a single continuous saturating orbital potential `U(r) = E_b * (1 - exp(-k * r^2 / (2 * E_b)))` parameterized strictly by `(bindingEnergy, bondStiffness)`.
  * **Unified Energy-Conserving Capture, Hopping & Contact Injection (`src/sim/bondDynamics.ts:368-375, 539-572, 772-867`, `src/sim/forces.ts:390, 426`, `src/webgpu/stages/bonds.ts`, `src/webgpu/stages/push.ts`):** Replace the ad-hoc geometric/velocity gates (`dotDv > -0.10`, `dist < 0.54`, `efScale = 0.55`, `dNew <= 0.55`, `0.18 * vRel`, `score > 0.012`, `vTarget` saddle kick, and the hardcoded `+6.0 eV` conductor-to-P barrier) with a local two-band energy-and-momentum conservation criterion (`Delta E_band + Delta U_orbital + q * Delta phi <= E_kin`) on both CPU and WebGPU while keeping `maxStorageBuffersPerShaderStage <= 8`.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 200 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement **Phase PHYS-3: Tier 3 Semiconductor Bond & Interface De-Calibration — Continuous Orbital Potential & Energy-Conserving Band Transitions**.

  1. **Continuous Saturating Orbital Well (`bonds.ts`, `bondDynamics.ts`, `stages/bonds.ts`):**
     - Replace the `0.75` host stiffness multiplier, `1 + 12 * distSq^2` anharmonic wall, `thermoScale = clamp((T - 0.25) * 4.0, 0, 1)`, and `0.25`/`0.65 * Ef` ionization gates with a single continuous saturating orbital potential `U(r) = E_b * (1 - exp(-k * r^2 / (2 * E_b)))` parameterized strictly by `(bindingEnergy, bondStiffness)`.
  2. **Unified Energy-Conserving Capture, Hopping & Contact Injection (`bondDynamics.ts`, `forces.ts`, `stages/bonds.ts`, `stages/push.ts`):**
     - Replace the ad-hoc geometric/velocity gates (`dotDv > -0.10`, `dist < 0.54`, `efScale = 0.55`, `dNew <= 0.55`, `0.18 * vRel`, `score > 0.012`, `vTarget` saddle kick, and hardcoded `+6.0 eV` conductor-to-P barrier) with a local two-band energy-and-momentum conservation criterion (`Delta E_band + Delta U_orbital + q * Delta phi <= E_kin`) on both CPU and WebGPU while keeping `maxStorageBuffersPerShaderStage <= 8`.
  3. **Verification Gate:**
     - Validate WGSL with `electron-canvas_wgsl-tools`.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-3-1`:** Confirm that PN diode rectification (`L08`), NPN BJT current gain `beta > 2.5` (`L09`), MOSFET inversion (`L10`), and JFET pinch-off (`L11`) emerge from the unified orbital potential without per-device threshold branches.

---

# PART IV: Open-Source Licensing & Public Release (`7A`)

## Phase `7A`: AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging

* **Phase ID:** `7A`
* **Status:** BLOCKED (6D, PHYS-1–PHYS-3)
* **Depends On (Upstream):** `5A`–`5F`, `6.0`, `6A`–`6D`, `PHYS-1`–`PHYS-3`
* **Depended On By (Downstream):** `Release v2.0`
* **Functional Description:**
  * Prepares **Electron Canvas** for public open-source release under the **GNU Affero General Public License v3.0 (`AGPL-3.0-or-later`)**.
  * Adds the canonical GNU AGPLv3 `LICENSE` file, `THIRD-PARTY-NOTICES.md`, `CONTRIBUTING.md`, `CITATION.cff`, and a comprehensive public `README.md` documenting the first-principles physics engine, 15-lesson curriculum (`L01`–`L15`), and local development/test workflows.
  * Implements native **AGPLv3 Section 13 (Remote Network Interaction)** compliance in the WebUI by displaying an explicit open-source license notice and source-repository link inside `#dialog-why-world` so any hosted deployment automatically offers users the Corresponding Source.
  * Audits `.gitignore`, build scripts, and tracked files to ensure zero hardcoded local filesystem paths, zero leaked scratch artifacts, and a reproducible static deployment bundle (`index.html`, `dist/app.js`, `lessons/*.json`).
* **Architectural / Design Description:**
  * **License & SPDX Metadata (`LICENSE`, `package.json`, `src/**`):** Full GNU AGPLv3 text in `LICENSE`, `"license": "AGPL-3.0-or-later"` in `package.json`, and `SPDX-License-Identifier: AGPL-3.0-or-later` in primary entry-point headers (`src/sim/engine.ts`, `src/webgpu/engine.ts`, `src/ui/app.ts`, `index.html`).
  * **AGPLv3 Section 13 UI Disclosure (`index.html`, `src/ui/strings.ts`):** Adds a dedicated footer block inside `#dialog-why-world` (`#agpl-source-notice`) stating that Electron Canvas is free and open-source software licensed under GNU AGPLv3 and linking to the public source repository.
  * **Clean Static Bundle Verification:** Confirms `dist/app.js` bundles zero external runtime dependencies and passes a clean-tree check (`git status` + path/PII grep).
* **Prompt Metadata:**
  * **Model:** `Gemini 3.8 Flash` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement **Phase 7A: AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging**.

  1. **GNU AGPL-3.0 License & SPDX Headers (`LICENSE`, `package.json`, `THIRD-PARTY-NOTICES.md`):**
     - Write the full canonical GNU Affero General Public License v3.0 text to `LICENSE`.
     - Set `"license": "AGPL-3.0-or-later"` in `package.json` and add `SPDX-License-Identifier: AGPL-3.0-or-later` to the top-level module headers of `src/sim/engine.ts`, `src/webgpu/engine.ts`, `src/ui/app.ts`, and `index.html`.
     - Create `THIRD-PARTY-NOTICES.md` confirming zero third-party runtime dependencies in `dist/app.js` and listing dev/test toolchain licenses.

  2. **AGPLv3 Section 13 Network Source Disclosure in WebUI (`index.html`, `src/ui/strings.ts`):**
     - Add `#agpl-source-notice` inside `#dialog-why-world` in `index.html` (and `UI_STRINGS` in `src/ui/strings.ts`) clearly stating the `GNU AGPLv3` license and providing a prominent link to obtain the complete Corresponding Source code per AGPLv3 Section 13.

  3. **Public Documentation, Citation & Repo Hygiene (`README.md`, `CONTRIBUTING.md`, `CITATION.cff`, `.gitignore`):**
     - Write a comprehensive public `README.md` covering the project mission, first-principles 2D Maxwell-PIC + covalent-bond architecture, the 15 interactive lessons (`L01`–`L15`), keyboard/mouse controls, and build/test commands.
     - Add `CONTRIBUTING.md` (architectural invariants, CPU/WebGPU parity rules, verification gates) and `CITATION.cff`.
     - Audit `.gitignore` and tracked files to ensure `artifacts/`, local logs, and any absolute local paths (`/home/...`) are excluded or scrubbed.

  4. **Verification Gate:**
     - Add a release-readiness unit test in `tests/ui/` verifying `LICENSE` exists with GNU AGPLv3 text, `package.json` has `"license": "AGPL-3.0-or-later"`, and `#dialog-why-world` contains `#agpl-source-notice`.
     - Run `npm run ladder:validate && npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `7A-1`:** Confirm the canonical public Git repository URL to embed in `#agpl-source-notice`, `package.json`, and `CITATION.cff` prior to tagging `v2.0.0`.
