# Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)

- **Interactive Reference Mockup:** [`docs/mockups/ui-v2-mockup.html`](./mockups/ui-v2-mockup.html)
- **Execution DAG & Phase Prompts:** [`docs/IMPLEMENTATION-LADDER.md`](./IMPLEMENTATION-LADDER.md) (Phases `5A`–`5E` and `6.0`–`6D`)
- **Target Desktop Viewport:** `1920 × 1080` (`overflow: hidden`, zero nested sidebar scrollbars, zero top-bar line wrapping)
- **Mockup verification:** open `ui-v2-mockup.html#selftest` (70 synthetic-event assertions covering §2.2.3, §3.3, §5, §6 and Phase UI-1 `#canvas-diff-badge`; the report panel and console show `SUMMARY 70/70`). Deep links for review: `#teacher`, `#step=N`, `#grid=140x80`, `#safe` (draw the HUD bands, `safeRect` and protect rects), `#dock=band`, `#xy`, `#static` (disable transitions).
- **Revision `v2.2` (Pass 2 Frontend UX Review):** adds the Teacher Drawer column (§3.2), the Canvas HUD Safe-Frame contract (§3.3), the Pointer / Zoom / Keyboard arbitration state machine (§5), and the exact `screenToGrid` / `gridToScreen` affine contract (§6). Pass 2 findings are listed in §0.
- **Architectural Guardrails:** Strict inward dependency hierarchy (`src/ui/` → `src/webgpu/` → `src/sim/`), zero `any`, `maxStorageBuffersPerShaderStage ≤ 8`, `@workgroup_size ≤ 256`, and 100% backward compatibility with all existing unit, GPU, and E2E tests (`tests/ui/`, `tests/e2e/`).

---

## 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup)

Pass 2 cross-checked `v2.1` against `src/ui/camera.ts`, `src/ui/workspaceEvents.ts`, `src/ui/app.ts` (`ensureMaterialEditorDom`, global `keydown` handler) and `tests/ui/app.test.ts`. Every finding below is resolved in this revision and demonstrated in the mockup.

| # | Trap Found in `v2.1` | Evidence in Code | Resolution in `v2.2` |
| :-: | :--- | :--- | :--- |
| P2-1 | §3.1 budgeted both sidebars against `826px`, but sidebars span the full workspace height (`1080 − 44 = 1036px`); only the **canvas** is `826px` tall (`1036 − 210px` dock). | Mockup `#workspace-shell` is a 3-column flex row; `#scope-dock` lives inside `#center-column` only. | §3.1 now budgets sidebars against `1036px` and the canvas against `1376 × 826` (Student) / `1112 × 826` (Teacher). |
| P2-2 | The Teacher `#material-editor-drawer` expanded **inline** inside `#panel-brushes`, pushing `MATERIAL BRUSHES` / `SHAPE & OPTIONS` downward. Together with Custom Grid, Stamps and future `bondStiffness` / `energyOffset` rows it overflows on any viewport shorter than `~900px` and invites a nested scrollbar. | `ensureMaterialEditorDom` (`app.ts:236-300`) appends the drawer into `#card-brushes`. | Teacher-only controls move into a dedicated **`#teacher-drawer` column** (§3.2) inserted between `#panel-brushes` and `#center-column`. The left and right sidebars keep a fixed card stack in both modes. |
| P2-3 | The mockup labels used `#val-mat-valence`, `#val-mat-slots`, `#val-mat-binding`, and `#mat-binding-energy` used `min = 0.1`. | `app.ts:277-293` and `app.test.ts:1323` use `#val-mat-valence-electrons`, `#val-mat-bond-slots`, `#val-mat-binding-energy`, and `min = 0, max = 6, step = 0.05`. | Restored the production IDs and ranges. |
| P2-4 | The floating Scrubber Bar, Keyframe Bar, Hover Inspector, Undo/Redo pills and callouts had no shared geometry contract, so they could overlap each other and hide the top circuit branch. `fitToScene` centres the scene in the **full** canvas, which puts the top rows under the HUD. | `ViewportCamera.fitToScene` (`camera.ts:79-87`) ignores HUD insets. | Added the **HUD Safe-Frame** (§3.3): fixed HUD bands, a `safeRect` used by every camera fit, and protect-rect avoidance when placing callouts. |
| P2-5 | **Shift and Alt currently pan.** That collides with the requested `Shift + drag = orthogonal lock` and `Alt + click = Eyedropper`. | `workspaceEvents.ts:149`: `if (e.button === 1 \|\| e.shiftKey \|\| e.altKey) { isPanning = true; … }` | Pan now uses only `Middle-drag` and `Space + Left-drag`. Shift and Alt are reassigned (§5.3). No test asserts Shift-pan (`workspaceEvents.test.ts:136-137` passes `shiftKey: false`). |
| P2-6 | **`Space` toggles Play/Pause on `keydown`**, which collides with `Space + Left-drag = pan`. | `app.ts:2457-2469`. | Space becomes a deferred chord: Play/Pause fires on **`keyup`** only if no pointer gesture happened while Space was held (§5.3). |
| P2-7 | The probe hit radius `max(1.8, 24 / pps)` sites becomes `1.8 × 172 ≈ 310px` at `5×` zoom on `36×20`. At that size probe handles swallow switch clicks and brush strokes. | `workspaceEvents.ts:42-44`. | The hit radius is now measured in screen space: `24px` (48px touch diameter) at every zoom, i.e. `r_sites = 24 / pps` (§5.2). |
| P2-8 | Box mode snaps with `Math.round(world)` (lattice **node**) while `worldToSite` uses `Math.floor` (lattice **cell**). A box can start half a cell off from where the ghost preview shows. | `workspaceEvents.ts:202-203` vs `camera.ts:136-137`. | §6 defines a single `screenToGrid` that returns both a cell (`floor`) and a node (`round`). Brushes, the ghost preview and hit-tests use the **cell**. |
| P2-9 | **The world is y-up** (`screenToWorld` flips `v`, and `toNdcTransform` maps `+y` to `+NDC`). `v2.1`'s `'top-left'` resize anchor (`Δj = 0`) therefore pins the **bottom-left** corner. | `camera.ts:100-101, 184-189`. | Fixed the anchor formula (§2.2.3) and documented the y-up grid convention (§6). |
| P2-10 | The `5.0×` zoom target is impossible on small grids because `MAX_ZOOM = 120 px/site`: `36×20` fits at `≈34.5 px/site`, so `5×` would need `172 px/site`. | `camera.ts:23-24`. | Zoom is now specified as **relative** `zoomRel = zoom / fitZoom ∈ [1, 5]`, and the absolute clamp is widened to `[4, 200] px/site` (§6.4). |
| P2-11 | `Alt + drag` is taken by the window manager on most Linux desktops (GNOME/KDE move the window), and a bare `Alt` press focuses the browser menu on Windows. | Platform behaviour. | `Alt + click` is kept as an alias. The canonical Eyedropper trigger is the **`I`** key (hold or toggle), with `preventDefault()` on `Alt` `keydown` (§5.3). |
| P2-12 | The `v2.1` centre-anchor offset $2\lfloor\Delta/4\rfloor$ is asymmetric for negative $\Delta$, so `70×40 → 140×80 → 70×40` leaves a 2-cell drift in the scene, probes and lesson rects. | Mockup self-test. | Use `trunc` (§2.2.3). |
| P2-13 | Label and default-state contracts: `#btn-edit-lesson` must be `hidden` with exact text `✏️ Edit Lesson` (`authoring.test.ts:106`), and Teacher Mode must open with the Material editor **collapsed** (`app.test.ts:1284`). `v2.1` gave the toggle and the dialog button the same "Edit Lesson" wording. | Tests. | Toggle label is `🎓 Student Mode` ↔ `✎ Teacher Mode (editing)`. `#btn-edit-lesson` keeps `✏️ Edit Lesson`. The drawer opens on `🎬 Steps` (§3.2). |
| P2-14 | Protect rects authored at `70×40` can extend past a cropped grid (e.g. the `y = 30` cladding row on `36×20`) and then wrongly push callouts into HUD bands. | Mockup self-test. | `protectRects` are shifted by `(Δi, Δj)` and then **clipped to the grid** before screen projection (§3.3.3). |

---

## 1. Adversarial Feature-Parity Audit & Resolution Matrix

An adversarial line-by-line audit of the initial Phase 5 proposal against `index.html`, `src/ui/app.ts`, `src/ui/sessionController.ts`, `src/ui/painter.ts`, `src/ui/probes.ts`, `src/ui/overlay.ts`, `src/ui/strings.ts`, and `tests/ui/*.test.ts` uncovered **27 feature-parity gaps and selector regressions**. Every single regression is resolved in this specification and interactively restored in `docs/mockups/ui-v2-mockup.html`.

### 1.1 Comprehensive Parity Matrix

| Subsystem | Production Control / Contract (`index.html` & `src/ui/`) | Gap Found in Initial v2 Draft | Resolution in `v2.1` Spec & Mockup |
| :--- | :--- | :--- | :--- |
| **Top Bar — Sidebar Toggles** | `#btn-toggle-left-sidebar` (`◧ Brushes`) & `#btn-toggle-right-sidebar` (`◨ Controls`), asserted by `tests/ui/tooltips.test.ts:439-440` | Omitted from top bar | Restored at far-left and far-right of `#top-bar` (`44px` single row); clicking collapses/expands `#panel-brushes` (`248px`) and `#panel-params` (`296px`) and triggers canvas resize. |
| **Top Bar — Transport & Speed** | `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select` with exact values `1` (`Slow 0.25×`), `2` (`Half 0.5×`), `4` (`Normal 1×`), `12` (`Fast 3×`), `36` (`Turbo 9×`) (`app.ts:46-52`) | Used non-standard `0.5, 1, 2, 4` speed values | Restored exact production option values (`1`, `2`, `4`, `12`, `36`) inside the consolidated transport pill while keeping `#btn-play`, `#btn-step`, `#btn-reset`, and `#speed-select` IDs. |
| **Top Bar — Lesson Registry** | `#experiment-select` with all 12 lessons (`f1-materials-first-principles`, `f2-field-before-flow` .. `f9-mosfet-transistor`, `sandbox-editor`) from `lessons/index.json` | Only included 6 options with mismatched IDs | Restored all 11 canonical preset IDs and titles in `#experiment-select`. |
| **Top Bar — Persistence & Modals** | `#btn-share` (`Share Link`), `#btn-save-json` (`Save JSON`), `#btn-load-json` (`Load JSON`) + `#file-load-json`, `#btn-why-world` (`Why this world?`) + `#dialog-why-world` (`tooltips.test.ts:292-295`) | Omitted `Share Link`, `Save JSON`, `Load JSON`, and `Why this world?` | Restored all 4 buttons in compact single-row top bar + full `#dialog-why-world` modal rendering the 6 pedagogical simulation liberties (`UI_STRINGS.liberties`). |
| **Top Bar — Teacher Unlock vs. Lesson Editor** | `#btn-teacher-toggle` (`Teacher Unlock` / `Student Mode`) AND `#btn-edit-lesson` (`✏️ Edit Lesson` opening `#dialog-author-lesson`, asserted by `tests/ui/authoring.test.ts:209-283`) | Merged into a single button, breaking `#btn-edit-lesson` and `#dialog-author-lesson` | Preserved both `#btn-teacher-toggle` (toggles `unlockAllControls` & keyframe recorder bar) and `#btn-edit-lesson` (opens `#dialog-author-lesson` with `#author-title`, `#author-guidance`, `#author-prediction-*`, `#author-show-*`). |
| **Left Sidebar — Brush Tools (`data-brush`)** | 10 `button[data-brush]` tools: `metal`, `insulator`, `psu` (`⚡ PSU Electrode`), `contactPlus`, `contactMinus`, `switch`, `eraser`, `silicon`, `donor`, `acceptor` (`app.test.ts:545`, `tooltips.test.ts:314-324`) | Renamed `data-brush` to `P, N, Si, M...` and omitted `psu` and `switch` | Restored all 10 exact `button[data-brush="..."]` elements (`psu`, `metal`, `insulator`, `switch`, `silicon`, `acceptor`, `donor`, `eraser`, plus hidden `contactPlus`/`contactMinus` legacy buttons for tooltip test parity). |
| **Left Sidebar — Paint Mode & Brush Options** | `#btn-paint-pen` (`✏️ Pen`), `#btn-paint-box` (`▭ Box`), `#btn-clear-canvas` (`🗑️ Clear Canvas`), `#brush-size-select` (`1, 2, 4, 8`), `#select-dopant-stride` (`2` Sparse 1:4, `3` Medium 1:9, `1` Dense 1:1), `#chk-auto-insulate`, `#btn-fit-camera` (`appBoxPaint.test.ts:221`, `tooltips.test.ts:339-346`) | Used custom IDs and omitted `#chk-auto-insulate`, `#btn-clear-canvas`, `#btn-fit-camera` | Restored all exact DOM IDs (`#btn-paint-pen`, `#btn-paint-box`, `#brush-size-select`, `#select-dopant-stride`, `#chk-auto-insulate`, `#btn-clear-canvas`, `#btn-fit-camera`) alongside new Phase 5 `Wire`, `Loop`, and `Stamps ▾` tools. |
| **Left Sidebar — Teacher Material Editor** | `#btn-edit-material` (`Edit Material...`), `#material-editor-drawer` (`#material-editor-title`, `#btn-reset-material`, `#mat-valence-electrons`, `#mat-bond-slots`, `#mat-binding-energy`) (`index.html:1164-1228`, `app.ts:959-1035`) | Omitted Teacher-Mode Material Properties drawer | Restored `#material-editor-drawer` (`display: block` when open, `hidden` + `display: none` when closed; `#btn-edit-material` is `display: inline-flex` with `aria-expanded` in Teacher Mode, matching `app.test.ts:1340-1365`). **`v2.2`:** the drawer moves out of `#card-brushes` into the `🧪 Material` tab of `#teacher-drawer` (§3.2). It exposes `valenceElectrons`, `bondSlots`, `bindingEnergy` (`0..6`, step `0.05`), plus Phase 5 additions `bondStiffness` (`springK`) and `energyOffset` (`workFunction`), with `#btn-reset-material`. |
| **Right Sidebar — Circuit Parameters** | `#group-source-toggle` (`#toggle-source`), `#group-voltage` (`#slider-voltage` `[-20, 20]`, `#btn-flip-polarity`), `#group-gate-voltage` (`#slider-gate-voltage` `[-4, 6]`, `#val-gate-voltage`, `#label-gate-voltage`), `#group-temp` (`#slider-temp` `[0.05, 1.50]`), `#group-switch` (`#btn-switch` + `#toggle-switch`), `#group-world-settings` (`#btn-open-world-settings`) (`app.test.ts:570-635`, `authoring.test.ts:302-305`) | Replaced real controls with non-existent `Series Resistance` & `Doping cm⁻³` sliders; omitted `Battery Power`, `Gate VG`, `Switch`, and `World Settings...` | Restored 100% of production `#card-params` controls and group wrappers (`#group-voltage`, `#group-gate-voltage`, `#group-temp`, `#group-switch`, `#group-world-settings`) plus full `#dialog-world-settings` modal (`#setting-c`, `#setting-heat`, `#setting-fermi`, `#setting-dx`, `#setting-dt`, `#setting-repulsion`, `#setting-coupling`, `#world-settings-live-status`). |
| **Right Sidebar — Visualization Layers** | 8 `input[type="checkbox"][data-layer]` inside `.layer-row`: `freeElectrons`, `bondingElectrons`, `vacancies`, `nucleiVibration`, `electricField`, `magneticField`, `voltageMap` (with `#group-voltage-map-settings`: `#select-voltage-mode` `potential`/`rho` & `#slider-voltage-blur` `0..16`), `energyFlow` (`tooltips.test.ts:380-396`, `app.test.ts:559-564`) | Omitted `nucleiVibration`, `voltageMap` (+ mode/blur), and `energyFlow`; lacked `data-layer` & `.layer-row` | Restored all 8 production `.layer-row > input[data-layer="..."]` rows AND `#group-voltage-map-settings` (`#select-voltage-mode`, `#slider-voltage-blur`), plus the 2 new Phase 5 layers (`surfaceCharge`, `currentDensity`) = 10 layers in compact 2-column grid. |
| **Right Sidebar — Measurement Probes** | `#card-probes` with `#btn-add-voltmeter`, `#btn-add-ammeter`, `#btn-add-thermometer`, `#btn-clear-probes` (`tooltips.test.ts:414-422`, `authoring.test.ts:305`) | Omitted `#card-probes` and Thermometer probe | Restored `#card-probes` with all 4 buttons (`+ Voltmeter`, `+ Ammeter`, `+ Temp`, `Clear`) and interactive canvas Thermometer probe alongside de-collided Voltmeter and Ammeter probes. |
| **Canvas Overlays — Guidance & PSU Popover** | `#guidance-banner` (`#btn-toggle-guidance`, `#guidance-text`, `#prediction-card`, `#prediction-prompt`, `#prediction-options`, `#prediction-explanation`) & `#psu-electrode-popover` (`#popover-mode`, `#slider-popover-dc`, `#slider-popover-ac-amp`, `#slider-popover-ac-freq`, `#slider-popover-ac-phase`, `#slider-popover-workfunc`, `#btn-close-popover`) | Replaced `#guidance-banner` with custom callout IDs and omitted `#psu-electrode-popover` | Kept `#guidance-banner` and `#prediction-card` DOM IDs bound to the active step's primary callout card, and restored `#psu-electrode-popover` when clicking any PSU electrode on the canvas. |
| **Bottom Dock — Scope Controls** | `#scope-dock` with `#scope-avg-select` (`1, 64, 256, 512, 1024`), `#scope-timediv-select` (`0.5, 1, 2, 5, 10`), `#btn-toggle-scope` (`−`/`+`), `#scope-canvas`, `#scope-legend` (`app.test.ts:420-425`, `tooltips.test.ts:435-438`) | Omitted `Avg`, `Time/div`, and collapse button `#btn-toggle-scope` | Restored `#scope-avg-select`, `#scope-timediv-select`, and `#btn-toggle-scope` in the right header of `#scope-dock` alongside the new `[📈 Oscilloscope]` / `[⚡ 1D Band & Potential Profile]` tab switcher and `[Y-T Time | X-Y I-V]` toggle. |

---

### 1.2 UI & E2E Test Preservation Contract

Phase 5 implementation in `index.html` and `src/ui/` **MUST** preserve every DOM ID, attribute selector, and controller method asserted by `tests/ui/` and `tests/e2e/`:

1. **Top Bar Selectors (`tests/ui/tooltips.test.ts`, `tests/ui/authoring.test.ts`):**
   - `#btn-toggle-left-sidebar`, `#btn-toggle-right-sidebar`
   - `#experiment-select`, `#canvas-diff-badge` (`data-diff-state="pristine" | "edited" | "outdated" | "unknown"`), `#canvas-diff-popover` (mounted outside `#top-bar`), `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`
   - `#btn-share`, `#btn-save-json`, `#btn-load-json`, `#file-load-json`
   - `#btn-why-world`, `#btn-teacher-toggle`, `#btn-edit-lesson`
2. **Left Sidebar Selectors (`tests/ui/app.test.ts`, `tests/ui/appBoxPaint.test.ts`, `tests/ui/tooltips.test.ts`):**
   - `#panel-brushes`, `#card-brushes`, `button[data-collapse-target="card-brushes"]`
   - `button[data-brush="metal" | "insulator" | "psu" | "contactPlus" | "contactMinus" | "switch" | "eraser" | "silicon" | "donor" | "acceptor"]`
   - `#btn-paint-pen`, `#btn-paint-box`, `#btn-clear-canvas`, `#brush-size-select`, `#select-dopant-stride`, `#chk-auto-insulate`, `#btn-fit-camera`
   - `#btn-edit-material`, `#material-editor-drawer`, `#material-editor-title`, `#btn-reset-material`, `#mat-valence-electrons`, `#val-mat-valence-electrons`, `#mat-bond-slots`, `#val-mat-bond-slots`, `#mat-binding-energy`, `#val-mat-binding-energy`
   - **`v2.2` placement rule:** `#btn-edit-material` stays in the `#card-brushes` header (Teacher only). `#material-editor-drawer` is **pre-declared in `index.html`** inside `#teacher-drawer`, so `ensureMaterialEditorDom()` hits its early return (`if (getElementById('btn-edit-material')) return;`). No selector or `style.display` contract changes.
   - Phase 5 canvas HUD additions: `#canvas-hud`, `#step-scrubber-bar`, `#teacher-keyframe-bar`, `#history-pills` (wraps the existing `#btn-undo` / `#btn-redo`, which keep `min-height: 48px` under `@media (pointer: coarse)`), `#callout-layer`, and `#teacher-drawer` (with `[data-teacher-tab="material" | "lesson" | "steps"]`).
3. **Right Sidebar Selectors (`tests/ui/app.test.ts`, `tests/ui/authoring.test.ts`, `tests/ui/tooltips.test.ts`):**
   - `#panel-params`, `#card-params`, `#card-layers`, `#card-probes`, `button[data-collapse-target="card-params" | "card-layers" | "card-probes"]`
   - `#group-source-toggle`, `#toggle-source`, `#group-voltage`, `#slider-voltage`, `#val-voltage`, `#btn-flip-polarity`
   - `#group-gate-voltage`, `#slider-gate-voltage`, `#val-gate-voltage`, `#label-gate-voltage`
   - `#group-temp`, `#slider-temp`, `#val-temp`, `#group-switch`, `#btn-switch`, `#toggle-switch`, `#group-world-settings`, `#btn-open-world-settings`
   - `.layer-row > input[type="checkbox"][data-layer="freeElectrons" | "bondingElectrons" | "vacancies" | "nucleiVibration" | "electricField" | "magneticField" | "voltageMap" | "energyFlow" | "surfaceCharge" | "currentDensity"]`
   - `#group-voltage-map-settings`, `#select-voltage-mode` (`potential` / `rho`), `#slider-voltage-blur`, `#val-voltage-blur`
   - `#btn-add-voltmeter`, `#btn-add-ammeter`, `#btn-add-thermometer`, `#btn-clear-probes`
4. **Canvas, Dock & Dialog Selectors (`tests/ui/appWorldSettings.test.ts`, `tests/ui/authoring.test.ts`):**
   - `#canvas-container`, `#sim-canvas`, `#overlay-canvas`, `#backend-badge`, `#status-bar`
   - `#guidance-banner`, `#guidance-header`, `#btn-toggle-guidance`, `#guidance-text`, `#prediction-card`, `#prediction-prompt`, `#prediction-options`, `#prediction-explanation`
   - `#psu-electrode-popover`, `#popover-mode`, `#slider-popover-dc`, `#slider-popover-ac-amp`, `#slider-popover-ac-freq`, `#slider-popover-ac-phase`, `#slider-popover-workfunc`, `#btn-close-popover`
   - `#scope-dock`, `#scope-avg-select`, `#scope-timediv-select`, `#btn-toggle-scope`, `#scope-canvas`, `#scope-legend`
   - `#dialog-world-settings`, `#setting-c`, `#setting-heat`, `#setting-fermi`, `#setting-dx`, `#setting-dt`, `#setting-repulsion`, `#setting-coupling`, `#world-settings-live-status`, `#metric-courant`, `#metric-debye`, `#metric-plasma`, `#btn-apply-world-settings`, `#btn-reset-world-settings`, `#btn-close-world-settings`
   - `#dialog-author-lesson`, `#author-title`, `#author-guidance`, `#author-prediction-enabled`, `#author-prediction-prompt`, `#author-opt-0`, `#author-opt-1`, `#author-opt-2`, `#author-correct-idx`, `#author-prediction-explanation`, `#author-show-voltage`, `#author-show-gate-voltage`, `#author-show-temp`, `#author-show-switch`, `#author-show-probes`, `#btn-author-apply`, `#btn-author-close`
   - `#dialog-why-world`, `#why-world-list`, `#btn-close-why-world`
   - `#canvas-diff-dialog`, `#btn-diff-download`, `#btn-diff-confirm`, `#btn-diff-cancel`

### 1.3 Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading (Phase UI-1)

- **Divergence & Staleness (`getCanvasDivergence(session)`):** compares the live `SimulationSession` against the step-aware shipped preset baseline at `session.appliedStepIndex`.
  - Structural divergence (`structural: string[]`): ordered strings `Grid size changed`, `Materials: N cell(s) changed`, `Material settings changed`, `Electrodes changed`, `Probes: +N` / `Probes: -N` / `Probes edited`, `Storyboard edited`, `Title edited`, `Guidance edited`, `Prediction edited`, `UI profile edited`, `World settings changed`. `unlockAllControls` and live student controls (`voltage`, `gateVoltage`, `switchOpen`, `surroundingsTemperature`, `layers`, `activeDockTab`, `scopeMode`, `activeStepIndex`) never mark the canvas edited.
  - Flip Polarity is a runtime control: cells are also compared against the baseline with `ContactPlus` and `ContactMinus` swapped, the lower count is reported, and electrode phase is compared modulo a half turn, so a flip alone stays pristine and a flip plus an edit reports only the edit.
  - Staleness (`stale: boolean | 'unknown'`): `false` when `structural.length === 0`; otherwise compares `session.loadedPresetHash` against `computePresetHash(session.preset)` (`undefined -> false`, `null -> 'unknown'`, string -> `loadedPresetHash !== computePresetHash(session.preset)`).
- **Top-Bar Badge (`#canvas-diff-badge`):** sits next to `#experiment-select` (`min-height: 44px; height: 44px; min-width: 48px`) with `data-diff-state`:
  - `stale === true` → `Outdated copy` (`data-diff-state="outdated"`, red, tooltip prefix `'Saved before this lesson changed'`).
  - `stale === 'unknown'` → `May be outdated` (`data-diff-state="unknown"`, amber outline, tooltip prefix `'Saved by an older version'`).
  - `structural.length > 0` → `Edited` (`data-diff-state="edited"`, amber, no prefix).
  - Otherwise hidden (`data-diff-state="pristine"`).
  - Under `@media (max-width: 899px)`, `.brand` text hides, `#btn-why-world` paints the short label `Why?` (its accessible name is unchanged), and top-bar neighbours compact so every `#canvas-diff-badge` label remains uncovered at `390×844`.
- **Popover & Confirmation Dialog (`#canvas-diff-popover`, `<dialog id="canvas-diff-dialog">`):**
  - Clicking `#canvas-diff-badge` opens `#canvas-diff-popover` (mounted outside `#top-bar` so `overflow: hidden` never clips it) with **Keep my version** (adopts `computePresetHash(session.preset)` and persists) and **Reset to the shipped lesson** (opens `#canvas-diff-dialog` with **Download my version (.json)**, **Reset**, and **Cancel**).
  - Switching `#experiment-select` when `structural.length > 0` opens `#canvas-diff-dialog` with **Download my version (.json)**, **Switch lesson**, and **Cancel**.
- **Save Only Edits (`persistSession`, `LAST_PRESET_KEY`):**
  - `persistSession(session)` returns immediately without touching storage when `session.snapshotDetached === true` (sessions opened from a `#e=` share link, including undecodable links that fall back to `'f2-field-before-flow'`). Otherwise it saves `session.preset.id` to `electron-canvas:last-preset`, writes `STORAGE_KEY` (`electron-canvas:experiment-state:v2`) (`v: 2` with `presetHash`, `stepIndex`, `materialOverrides`, `surroundingsTemperature`, `activeDockTab`, `scopeMode`, and `spotlightRect`) when `structural.length > 0` or `stale` is truthy, and removes `STORAGE_KEY` (`electron-canvas:experiment-state:v2`) when `structural.length === 0`.
  - `initApp` also persists `session` on `window` `pagehide` and `document` `visibilitychange` (`hidden`) so runtime slider/dock/switch changes on an already-edited session stay current without counting as structural edits.
  - Startup purges pristine `localStorage` snapshots when `startupNotice` is absent and loads the shipped preset from code (falling back to `'f2-field-before-flow'` and overwriting `LAST_PRESET_KEY` if the stored preset id is unknown); snapshots whose stale `dx` was sanitized (`startupNotice` set, surfaced once via `#toast` and `console.warn`) or whose `structural` divergence is non-empty are preserved without clearing storage and without re-applying startup `applyLessonStep` on top of saved edits, while `initApp` still runs `syncGpuProbes()`, `syncGpuParams()`, and `refreshProbeValues()`.
  - `#setting-dx` in `#dialog-world-settings` is a 48 px `<select>` offering commensurate grid spacings `0.5`, `0.25`, `0.2`, and `0.1` (plus `0.125` when `session.world.dx === 0.125`), listening on `'change'` alongside `'input'`.

---

## 2. Codebase-Grounded Feasibility & Architecture Audit

### 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`)

WebGPU's baseline mobile and desktop limit is `maxStorageBuffersPerShaderStage = 8` (enforced by ADR-0011 and `AGENTS.md §3`). A complete audit of every `@group(1)` bind group across `src/webgpu/stages/*.ts` and `src/webgpu/renderer.ts` confirms that **three compute stages are already at the 8-buffer ceiling**:

| Pipeline / Stage | Source File | Current `@group(1)` Storage Buffers | Count | Phase 5 Changes Allowed in Compute? |
| :--- | :--- | :--- | :---: | :--- |
| **Deposit (`stageDeposit`)** | `src/webgpu/stages/deposit.ts:22-26` | `electrons`, `nuclei`, `accum`, `fieldJ`, `rho` | **5 / 8** | None needed |
| **Push (`stagePush`)** | `src/webgpu/stages/push.ts:32-39` | `electrons`, `nuclei`, `fieldEB`, `nucleusForce`, `spots`, `sites`, `counterAcc`, `rho` | **8 / 8 (MAX)** | **FORBIDDEN (At ceiling)** |
| **Fields (`stageAdvanceE` / `halfB`)** | `src/webgpu/stages/fields.ts:24-31` | `fieldEB`, `fieldJ`, `murPrev`, `sites`, `rho`, `phi`, `phiPrev`, `pinPhi` | **8 / 8 (MAX)** | **FORBIDDEN (At ceiling)** |
| **Pump (`stagePump`)** | `src/webgpu/stages/pump.ts:29-38` | `electrons`, `sites`, `fieldEB`, `minusSites`, `stepState`, `pumpAux` | **6 / 8** | None needed |
| **Bonds — Freeing (`stageBondEvents`)** | `src/webgpu/stages/bonds.ts:126-132` | `electrons`, `nuclei`, `spots`, `slotOccupant`, `sites`, `fieldPhi`, `fieldEB` | **7 / 8** | None needed |
| **Bonds — Capture (`stageBondEvents`)** | `src/webgpu/stages/bonds.ts:341-348` | `electrons`, `nuclei`, `spots`, `slotOccupant`, `sites`, `claims`, `bondChoice`, `fieldEB` | **8 / 8 (MAX)** | **FORBIDDEN (At ceiling)** |
| **Thermostat & Probes (`stageThermostat`)** | `src/webgpu/stages/thermostat.ts:23-29` | `nuclei`, `electrons`, `stepState`, `probeResults`, `fieldEB`, `fieldJ` (+ uniform `probeDefs`) | **6 / 8** | Optional read-only `phi` (`@binding(7)` → **7 / 8**) |
| **Render — Grid (`gridPipeline`)** | `src/webgpu/renderer.ts:81-84` | `sites`, `fieldEB`, `rho`, `phi` (fragment read-only storage) | **4 / 8** | Uses existing `rho`, `phi`, `sites` for `surfaceCharge` |
| **Render — Vectors (`vectorPipeline`)** | `src/webgpu/renderer.ts:457-458` | `fieldEB`, `sites` (vertex read-only storage) | **2 / 8** | Bind existing `fieldJ` at `@binding(2)` → **3 / 8** |
| **Render — Particles (`particlePipeline`)** | `src/webgpu/renderer.ts:773-776` | `electrons`, `nuclei`, `spots`, `slotOccupant` (vertex read-only storage) | **4 / 8** | None needed |

#### How Each New Phase 5 Feature Operates with Zero Compute Buffer Additions:
1. **Camera Zoom & Pan (`camera.ts`, `renderContracts.ts`):** Purely updates `RenderUniforms.cameraRect` (`offset 0, size 16` in `@group(0) @binding(1)` of `renderer.ts`) and 2D canvas transform in `overlay.ts`. **0 storage buffers added.**
2. **Surface Charge (`+/-`) Wire-Boundary Overlay (`LAYER_SURFACE_CHARGE = 1 << 8`):** Computed directly inside `fsGrid` (`src/webgpu/renderer.ts:81-84`), which *already* binds `sites` (`@binding(0)`) and `rho` (`@binding(2)`). When `(renderParams.layerFlags & 256u) != 0u`, `fsGrid` checks if the current cell `(i, j)` is a conductor/semiconductor adjacent to an insulator/vacuum neighbor and renders a crisp edge highlight proportional to `rho[j * nx + i]` (`#ff6b8b` for $\rho > +0.04$, `#38bdf8` for $\rho < -0.04$). **0 storage buffers added.**
3. **Current Density (`J`) Streamline Arrows (`LAYER_CURRENT_DENSITY = 1 << 9`):** `state.buffers.fieldJ` (`nEx + nEy` floats) already exists in `GpuState` (`src/webgpu/state.ts:593`). Binding `state.buffers.fieldJ` as `@group(1) @binding(2) var<storage, read> fieldJ: array<f32>` in `vectorGroup1Layout` (`src/webgpu/renderer.ts:457`) increases `vectorPipeline` read-only storage buffers from **2 to 3** (well below 8) while leaving all compute stages untouched.
4. **Hover Cell Inspector (`Grid W×H | Cell (i, j) | Mat | φ | |E|`) & 1D Energy-Band Profile (`EC(x)`, `EV(x)`, `EF`, `-qφ(x)`):**
   - **CPU Fallback Mode:** Reads `session.engine.grid.phi`, `Ex`, `Ey`, and `MATERIALS[siteMaterial(scene, i, j)]` directly in $O(1)$ time.
   - **WebGPU Active Playback Mode:** Uses the existing double-buffered `diagnosticRing` (`src/webgpu/engine.ts:44-62`, ADR-0017). By binding existing `state.buffers.phi` as `@group(1) @binding(7) var<storage, read> phi: array<f32>` in `thermostat.ts` (bringing `thermostat` from 6 to **7 storage buffers**, still $\le 8$) and packing 64 samples along the active voltmeter line + hovered cell `(hoverI, hoverJ)` into `probeResults` (expanding `probeResults` from `16 × vec4<f32>` to `32 × vec4<f32>` = `512 bytes`), both the 1D Band Profile and Hover Cell Inspector receive live GPU readbacks every frame via `pollDiagnostics()` with **zero synchronous staging stalls** and **zero 9th-buffer violations**.

---

### 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility

#### 1. Current Initialization & Buffer Layout Audit
- **CPU (`src/sim/scene.ts`, `src/sim/fields.ts`, `src/sim/engine.ts`):** `new Scene(width, height)` and `new YeeGrid(nx, ny)` already accept arbitrary `(width, height)`. Only `SCENE_WIDTH = 70` and `SCENE_HEIGHT = 40` in `src/ui/experiments.ts:27-28` and `src/ui/share.ts:21-22` hardcode `70 × 40` as defaults.
- **WebGPU (`src/webgpu/state.ts:535-650`):** `computeBufferLayout(nx, ny, maxElectrons, maxNuclei, spotCount)` and `createGpuState(device, engine)` dynamically size every GPU buffer (`fieldEB`, `fieldJ`, `rho`, `phi`, `phiPrev`, `pinPhi`, `sites`, `electrons`, `nuclei`, `spots`) from `engine.scene.width` and `engine.scene.height`.
- **WebGPU Workgroup Dispatches (`src/webgpu/stages/*.ts`):**
  - `fields.ts`: 1D workgroups of size `64`:
    - `encodeHalfB`: `Math.ceil(((nx + 1) * (ny + 1)) / 64)`
    - `pipelineUpdateE`: `Math.ceil((nx * (ny - 1) + (nx - 1) * ny) / 64)`
    - `pipelineRelaxPhiColor0..3`: `Math.ceil(((nx + 1) * (ny + 1)) / 64)`
    - `pipelineCouplePhiToE`: `Math.ceil((nx * (ny + 1) + (nx + 1) * ny) / 64)`
  - `deposit.ts`, `push.ts`, `bonds.ts`, `thermostat.ts`: 1D workgroups of size `64` over `maxElectrons`, `maxNuclei`, `spotCount`, and `nx * ny`.
  - `renderer.ts`: `vectorPipeline` dispatches `6 * nx * ny` vertices (`1` instance per cell); `gridPipeline` renders a full-screen quad (`6` vertices) sampling `nx × ny` in `fsGrid`.
  - Consequently, changing `(nx, ny)` requires **zero shader recompilation**—only calling `SimulationController.rebuildEngines()` (`src/ui/sessionController.ts:911`), which calls `createGpuState(device, cpuEngine)` and `renderer.setState(gpuEngine.state)`.

#### 2. Numerical Stability Gate Across Grid Presets
All four canonical grid presets (`36×20`, `70×40`, `112×64`, `140×80`) preserve the aspect ratio `7:4` (`1.75:1`) and keep cell physical size $\Delta x = 0.5$, time step $\Delta t = 0.025$, and slowed speed of light $c = 5.0$ invariant. Therefore `checkStability(world)` (`src/sim/world.ts`) guarantees:
- **Courant Number:** $c \cdot \Delta t \cdot \sqrt{2} / \Delta x = 5.0 \times 0.025 \times \sqrt{2} / 0.5 \approx 0.354 \le 1.0$ (Stable)
- **Debye Ratio:** $\Delta x / \lambda_D \approx 0.35 \le 1.0$ (Stable)
- **Plasma Frequency:** $\omega_p \Delta t \approx 0.025 \le 0.20$ (Stable)

| Preset Name | Dimensions (`nx × ny`) | Total Cells | Max Electrons (`5 × nx × ny`) | `phi` Nodes (`(nx+1)(ny+1)`) | Target Pedagogical Use Case |
| :--- | :---: | :---: | :---: | :---: | :--- |
| **Micro** | `36 × 20` | `720` | `3,600` | `777` | Single P-N junction / atomic covalent bond zoom-in |
| **Standard** | `70 × 40` | `2,800` | `14,000` | `2,911` | Default single-component lessons (`f1`–`f9`) |
| **Large** | `112 × 64` | `7,168` | `35,840` | `7,345` | Inductor + Flyback Diode Snubber / Half-Wave RC Filter |
| **XL** | `140 × 80` | `11,200` | `56,000` | `11,421` | Full-Wave 4-Diode Bridge Rectifier / Dual-Stage Logic |
| **Custom** | `[20..180] × [12..100]` | $\le 18,000$ | $\le 90,000$ | $\le 18,281$ | Teacher-authored custom macro layouts (even integers enforced so 4-color Mehrstellen parity holds) |

#### 3. Non-Destructive Anchor Resize (`resizeSceneNonDestructive`)
When a user or teacher switches `(oldW, oldH) → (newW, newH)` with anchor `mode: 'center' | 'top-left'`:
> [!IMPORTANT]
> Grid row `j = 0` is the **bottom** row on screen, because the world is y-up (§6). "Top-left" therefore means "keep the row `j = oldH − 1` at `j = newH − 1`".
- Compute integer cell offset $(\Delta i, \Delta j)$. Both offsets are always **even**, so the 25% dopant sublattice parity `i % 2 === 0 && j % 2 === 0` in `isDopantIon` (`src/sim/bonds.ts:69`) is preserved:
  - `'top-left'`: $\Delta i = 0$, $\Delta j = 2 \operatorname{trunc}((\text{newH} - \text{oldH}) / 2)$ (`v2.1` wrote $\Delta j = 0$, which pins the bottom-left corner). On `70×40 → 36×20` this keeps rows `20..39`, i.e. the top circuit branch `y = 23..30`.
  - `'center'`: $\Delta i = 2 \operatorname{trunc}((\text{newW} - \text{oldW}) / 4)$, $\Delta j = 2 \operatorname{trunc}((\text{newH} - \text{oldH}) / 4)$. Use **truncation toward zero**, not `floor`: with `floor`, `70 → 140` gives `Δi = +34` but `140 → 70` gives `Δi = −36`, so a grow-then-shrink round trip drifts by 2 cells. With `trunc`, every preset round trip is exactly reversible (verified by the mockup `#selftest`).
- When shrinking, a negative offset crops the grid symmetrically (for `'center'`) or crops it from the bottom (for `'top-left'`). The **camera** is shifted by $(\Delta i, \Delta j)$ in the same step, so the cell under the safe-rect centre stays in place on screen (§6.5).
- Copy `oldScene.materials[j * oldW + i]` to `newScene.materials[(j + Δj) * newW + (i + Δi)]` for all in-bounds cells; out-of-bounds padding defaults to `MaterialCode.Vacuum` (`0`).
- Shift all `scene.electrodes[k].sites`, `probes` (`ax, ay, bx, by`, `x0, y0, x1, y1`, `x, y`), and `lessonSteps[].cameraRect` / `callouts[].targetCell` by $(\Delta i, \Delta j)$, clamped to `[0, newW - 1] × [0, newH - 1]`.

#### 4. Backward-Compatible Lesson & URL Schema (`SerializedExperimentState`)
`SerializedExperimentState` (`src/ui/share.ts:34-61`) **already** serializes `scene: { w: number; h: number; m: string; ... }`. To support variable grid sizes in `deserializeExperimentState` (`src/ui/share.ts:271-276`):
- Replace the rigid `if (sc.w !== SCENE_WIDTH || sc.h !== SCENE_HEIGHT) throw ...` check with bounded validation:
  ```typescript
  const w = Math.round(Number(sc.w));
  const h = Math.round(Number(sc.h));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w < 16 || w > 200 || h < 12 || h > 120) {
    throw new Error(`Invalid scene dimensions: ${sc.w}x${sc.h}`);
  }
  const materials = decodeMaterialsRLE(sc.m, w * h);
  ```
- Existing `lessons/*.json` files (`w: 70, h: 40`) and URL hashes decode identically with zero schema version bump (`v: 1` preserved).

---

### 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`)

#### 1. Critique of Full-Reset vs. Surgical Cell Morphing
In `src/sim/bonds.ts:464`, `populate(scene, w, rng)` reconstructs all `Nuclei`, `BondTopology`, and `Electrons` from scratch. Calling `populate()` when stepping from **Step 1 (Intrinsic Silicon Lattice)** to **Step 2 (P-N Doped Sublattices)** during an interactive storyboard has two drawbacks if done naively:
1. It wipes out existing conduction electron drift and thermal vibrations in the exterior metal leads.
2. If material codes are changed in `scene.materials` *without* updating `Nuclei.charge`, `BondTopology`, and local carrier counts, `depositCharge` sees uncompensated core charges ($\rho \ne 0$) and launches a non-physical electrostatic shockwave.

#### 2. Surgical Cell Morphing Algorithm (`morphSceneCells`)
When a `LessonStep` transitions with a `cellPatches?: Array<{ rect: [number, number, number, number]; material: MaterialCode }>` delta on a running or paused simulation of the same `(nx, ny)`:
1. **Diff Modified Sites:** Collect the set of site indices $S_{\text{changed}} = \{ j \cdot \text{nx} + i \mid \text{oldMat}(i,j) \ne \text{newMat}(i,j) \}$ plus their 8-connected semiconductor neighbors $S_{\text{halo}}$ (since `hasHostSiliconNeighbor8` and `absorbedByAcceptor` in `src/sim/bonds.ts:556-607` couple P-type `Acceptor` ions to an adjacent host `Silicon` site).
2. **Preserve Exterior Particles:** Retain all nuclei and free electrons located outside $S_{\text{patch}} = S_{\text{changed}} \cup S_{\text{halo}}$ with their exact continuous positions `(x, y)` and velocities `(vx, vy)`.
3. **Neutral Local Re-Population Inside $S_{\text{patch}}$ ($\rho = 0$ Invariant):**
   - Remove bound electrons and locally-spawned dopant free electrons inside $S_{\text{patch}}$.
   - Recompute `nuclei.charge[k]` for $s \in S_{\text{patch}}$ using the exact `dampedWall` rule in `src/sim/bonds.ts:484-492`:
     - `Donor` ion (`isDopantIon && valenceElectrons > bondSlots`): `coreCharge = 2` (`+2q`), 1 bound electron (`-1q`) + 1 free electron placed at exact site center `(i + 0.5, j + 0.5)` (`-1q`) → **net cell charge $\rho = 0$**.
     - `Acceptor` ion (`isDopantIon && valenceElectrons < bondSlots` with host Si neighbor): `coreCharge = 0` on acceptor site + 1 bound electron on acceptor (`-1q`) wait—per `bonds.ts:490, 568, 638, 660`: Acceptor ion has `coreCharge = 0` and 1 bound electron (`slotOccupant = eIdx`, net `-1q` after capturing), while its paired adjacent host `Silicon` site (`absorbedByAcceptor == 1`) has `coreCharge = 1` and an empty bond slot (`slotOccupant = -1`, hole, net `+1q`) prior to diffusion—or at $t=0$ before diffusion, each site starts locally neutral and diffusion immediately forms the dipole!
   - Rebuild `BondTopology` (`buildBondTopology(scene, nuclei, w)`) and remap surviving bound electron `slot` indices.
   - Upload the updated `sites`, `nuclei`, `electrons`, `spots`, and `slotOccupant` buffers to `GpuState` via `device.queue.writeBuffer(...)` without destroying or reallocating `GPUBuffer` objects (`sceneDirtyForRebuild = false`).

#### 3. Backward-Compatible `LessonStep` Schema Extension
Optional `steps?: LessonStep[]` is added to `ExperimentPreset` (`src/ui/experiments.ts`) and `SerializedExperimentState` (`src/ui/share.ts`):
```typescript
export interface LessonCallout {
  id: string;
  title: string;
  bodyHtml: string;
  /**
   * v2.2: card top-left corner, normalized to the HUD safe rect (§3.3), with x, y ∈ [0, 1].
   * It is resolution- and zoom-independent, and is clamped so the whole card stays inside safeRect.
   * When omitted, the card is auto-placed by the protect-rect avoidance rule (§3.3.3).
   */
  cardPos?: { x: number; y: number };
  /** Optional card width in CSS px (clamped to [220, 360]); height is content-driven. */
  cardWidth?: number;
  /** Optional grid cell (i, j), y-up grid coordinates (§6), where the leader arrow points (to the cell centre i + 0.5, j + 0.5). */
  targetCell?: { x: number; y: number };
}

/** Axis-aligned grid rectangle in y-up cell coordinates, inclusive of x0..x1 and y0..y1. */
export interface GridRect { x0: number; y0: number; x1: number; y1: number }

export interface LessonStep {
  id: string;
  label: string;
  /** Fitted into the HUD safe rect (never into the full canvas) by CameraController.animateToRect (§6.5). */
  cameraRect?: GridRect;
  spotlightRect?: GridRect | null;
  /**
   * v2.2: regions that callout cards, the PSU popover and HUD pills must not cover
   * (default: the bounding box of every Metal/PSU/Switch cell row, i.e. the circuit branches).
   */
  protectRects?: GridRect[];
  sourceVoltage?: number;
  gateVoltage?: number;
  switchClosed?: boolean;
  layers?: Partial<LayerVisibility>;
  activeDockTab?: 'scope' | 'band';
  /** v2.2: oscilloscope mode applied together with activeDockTab === 'scope'. */
  scopeMode?: 'yt' | 'xy';
  ghostTraceId?: string | null;
  cellPatches?: Array<{ x0: number; y0: number; x1: number; y1: number; material: string }>;
  callouts: LessonCallout[];
  showPrediction?: boolean;
}
```

---

## 3. Viewport & Zero-Scrollbar Shell Architecture (`1920 × 1080`)

### 3.1 Pixel-Exact Height & Width Budgets

```
STUDENT MODE (1920 × 1080)
+--------------------------------------------------------------------------------------------------+
| #top-bar (44px, flex-wrap: nowrap)                                                               |
| [◧] ⚡ Electron Canvas | [⏸ | ⏭ | ↺ | 1× ▾] | Lesson ▾ | Grid 70×40 | 🔗 💾 📂 ❓ | 🎓 | ✏️ | [◨]   |
+-------------------+----------------------------------------------------------+-------------------+
| #panel-brushes    | #canvas-container  1376 × 826                            | #panel-params     |
| 248 × 1036        | ┌ T1  8..40 ──────────────────────────────────────────┐ | 296 × 1036        |
|                   | │ [#step-scrubber-bar ‹ 1 2 3 4 ›]   [#history-pills ↶ ↷]│ |                   |
| 1. GRID SIZE 118  | ├─────────────────────────────────────────────────────┤ | 1. CIRCUIT   254  |
|   (+26 custom)    | │                                                     │ | 2. LAYERS    332  |
| 2. BRUSHES   216  | │  safeRect = [12, 48] → [W−12, H−44]  (1352 × 734)    │ | 3. PROBES    110  |
| 3. SHAPE+OPT 228  | │  scene fit, callouts, popover, spotlight live here   │ |                   |
|                   | │                                                     │ |  Σ 696 ≤ 1036     |
|  Σ 614 ≤ 1036     | ├─────────────────────────────────────────────────────┤ |                   |
|                   | │ [#status-bar Hover Inspector]      [🔍 2.0× | WebGPU] │ |                   |
|                   | └ B  H−36..H−8 ───────────────────────────────────────┘ |                   |
|                   | #scope-dock 1376 × 210 (collapsible to 32)               |                   |
+-------------------+----------------------------------------------------------+-------------------+

TEACHER MODE (Edit Lesson active): #teacher-drawer column slides in; nothing grows vertically
+-------------------+----------------+-----------------------------------------+-------------------+
| #panel-brushes    | #teacher-drawer| #canvas-container  1112 × 826           | #panel-params     |
| 248 × 1036        | 264 × 1036     | T1: scrubber + ↶ ↷                      | 296 × 1036        |
| (unchanged stack, | [🧪][📝][🎬]   | T2: #teacher-keyframe-bar (46..78)      | (unchanged)       |
|  + "Edit Mat…"    | Material  ≤ 330| safeRect = [12, 86] → [W−12, H−44]      |                   |
|  header button)   | Lesson    ≤ 420|          (1088 × 696)                   |                   |
|                   | Steps     ≤ 600| B: Hover Inspector | zoom | badge       |                   |
+-------------------+----------------+-----------------------------------------+-------------------+
```

| Region | Student `W × H` | Teacher `W × H` | Vertical content budget | Overflow policy |
| :--- | :---: | :---: | :--- | :--- |
| `#top-bar` | `1920 × 44` | `1920 × 44` | 1 row | `white-space: nowrap; overflow: hidden` |
| `#panel-brushes` | `248 × 1036` | `248 × 1036` | `118 (+26) + 216 + 228 = 614` | `overflow: hidden` (422px margin) |
| `#teacher-drawer` | — | `264 × 1036` | `32` tab strip + the active tab's content (max `600`) | `overflow: hidden`; lists paginate |
| `#canvas-container` | `1376 × 826` | `1112 × 826` | HUD Safe-Frame §3.3 | `overflow: hidden` |
| `#scope-dock` | `1376 × 210` | `1112 × 210` | `30` header + `180` plot | collapses to `32` |
| `#panel-params` | `296 × 1036` | `296 × 1036` | `254 + 332 + 110 = 696` | `overflow: hidden` (340px margin) |

> [!IMPORTANT]
> **Invariant (zero nested scrollbars):** opening Teacher Mode, the Material editor or the Lesson editor must **never** change the height of any card in `#panel-brushes` or `#panel-params`. Teacher controls take **horizontal** space (the drawer column) or **modal** space (`#dialog-author-lesson`); they never take vertical space in the sidebars.

### 3.2 Teacher Drawer (`#teacher-drawer`) — Fitting Teacher Controls Without Scrollbars

- **Visibility:** shown iff `session.unlockAllControls === true`. Entering Teacher Mode (`#btn-teacher-toggle`) opens the drawer on the **`🎬 Steps`** tab. `#material-editor-drawer` stays **collapsed** (`aria-expanded="false"`, `hidden`, `display: none`) until `#btn-edit-material` or the `🧪 Material` tab is clicked, which preserves `app.test.ts:1284-1365` ("collapsed by default in Teacher Mode"). Clicking `#btn-edit-material` again switches back to `🎬 Steps` without closing the drawer, and `«` collapses the drawer while Teacher Mode stays on. The column animates with `grid-template-columns` (`0px → 264px`, `180ms`). The canvas `ResizeObserver` then calls `camera.setViewport()`, applies the **resize invariant** (§6.5) and repaints synchronously (resizing a canvas clears it), so the scene never jumps or flashes.
- **Tabs (`[data-teacher-tab]`):** exactly one tab body is mounted at a time, so the drawer height is the max of the tab heights, not their sum.

| Tab | Contents | Height | Overflow strategy |
| :--- | :--- | :---: | :--- |
| `🧪 Material` | `#material-editor-drawer`: material picker (follows the selected brush; `Silicon`, `Insulator`, `Metal`, `Donor`, `Acceptor`), `#material-editor-title`, `#btn-reset-material`, 5 sliders (`valenceElectrons`, `bondSlots`, `bindingEnergy`, `bondStiffness`, `energyOffset`), and a "changes apply on next Reset" note | `≈ 330px` | Fixed set of rows; nothing to overflow |
| `📝 Lesson` | Quick fields (title, guidance), allowed-brush chips, visible-controls chips, `Grid size locked to lesson` toggle, `[Open full Lesson Editor…]` → `#btn-edit-lesson` → `#dialog-author-lesson` (modal; prediction challenge and long text live there) | `≈ 420px` | Long-form text lives in the **modal** |
| `🎬 Steps` | Step list (rename / reorder / delete), the current step's callouts (title, `🎯` target readout, delete), spotlight on/off, `protectRects` editor | `≤ 600px` | Step list shows **10 rows per page** with a `‹ 1–10 of N ›` pager instead of a scrollbar |

- **Keyframe bar coupling:** `#teacher-keyframe-bar` (canvas band T2) holds only the *capture* actions (`● Update Step from View`, `+ Record Step`, `⌖ Spotlight = View`, `🎯 Add Callout`, `🗑 Delete Step`). Editing *properties* happens in the drawer. This keeps T2 to a single `32px` row at `1112px` canvas width.
- **Narrow fallback (`< 1600px` viewport width):** the drawer becomes a `position: absolute` sheet over the **left sidebar** (not over the canvas), so the canvas HUD geometry is unchanged.

### 3.3 Canvas HUD Safe-Frame Contract

#### 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`)

| Element | Band | Anchor | Size | z-index | Pointer events |
| :--- | :---: | :--- | :--- | :---: | :--- |
| `#step-scrubber-bar` | T1 `y ∈ [8, 40]` | `left: 12` | `max-width: W − 24 − 168 − 12` (labels ellipsize; ≤ 6 steps as numbered pills and labels, > 6 as numbers only) | 30 | on pills only |
| `#history-pills` (`#btn-undo`, `#btn-redo`) | T1 | `right: 12` | `168 × 32` | 30 | on pills only |
| `#teacher-keyframe-bar` | T2 `y ∈ [46, 78]` (Teacher only) | `left: 12` | `max-width: W − 24` | 30 | on buttons only |
| `#status-bar` (Hover Inspector) | B `y ∈ [H − 36, H − 8]` | `left: 12` | `max-width: min(560, W − 24 − 348)` | 30 | `none` (read-only) |
| `#hud-zoom` + `#backend-badge` (+ mockup-only `▣ Safe-frame` debug toggle) | B | `right: 12` | `≤ 336 × 28` | 30 | `#hud-zoom` click = Fit |
| Toast / transient status | B (centre, between inspector and right cluster) | flex `1` | ellipsized | 30 | `none` |
| `#callout-layer` (`#guidance-banner`, extra cards, leader SVG, `🎯` pins) | inside `safeRect` | per §3.3.3 | `220..360px` wide | 20 | cards: always; pins: Teacher only |
| `#psu-electrode-popover` | inside `safeRect` | beside electrode, flipped/clamped | `240 × auto` | 40 | always |
| Spotlight mask | full canvas | — | — | 10 | `none` |

The band containers are `pointer-events: none`; only their interactive children use `pointer-events: auto`. Canvas gestures therefore pass through the empty band area.

#### 2. Safe rect and camera fit
- `safeRect = { left: 12, top: T, right: W − 12, bottom: H − 44 }`, with `T = 48` (Student) or `T = 86` (Teacher, band T2 present).
- **Every** automatic camera placement (`Fit View`, lesson load, grid resize, `animateToRect(step.cameraRect)`) fits into `safeRect`, never into the full canvas (§6.5). At `zoomRel = 1` the whole scene, including the top circuit branch (`y = 23..30` on `70×40`, shifted by `Δj` after a resize), is guaranteed to be outside every HUD band.
- `fitZoom = 0.94 · min(safeW / nx, safeH / ny)`:

| Grid | Student fit (`1352 × 734`) | `5×` | Teacher fit (`1088 × 696`) | `5×` | Within `[4, 200]`? |
| :--- | :---: | :---: | :---: | :---: | :---: |
| `36 × 20` | `34.5 px/site` | `172.5` | `28.4` | `142` | ✓ |
| `70 × 40` | `17.3` | `86.3` | `14.6` | `73.0` | ✓ |
| `112 × 64` | `10.8` | `53.9` | `9.1` | `45.7` | ✓ |
| `140 × 80` | `8.6` | `43.1` | `7.3` | `36.5` | ✓ |

#### 3. Callout placement and protect-rect avoidance
1. If `cardPos` is set, `left = safe.left + cardPos.x · (safeW − cardW)` and `top = safe.top + cardPos.y · (safeH − cardH)`. The result is always inside `safeRect`.
2. Otherwise, score 12 candidate slots (`x ∈ {left, centre, right}` × `y ∈ {top, ⅓, ⅔, bottom}` of `safeRect`, inset `8px`):
   $$\text{score} = \sum_{r \in \mathcal{K}} \operatorname{area}(\text{card} \cap r) + 0.002 \cdot \lVert \text{leader} \rVert$$
   where $\mathcal{K}$ = screen-space `protectRects` (shifted by the resize offset and clipped to the grid) ∪ the spotlight rect ∪ a `24px` disc around every `🎯` target ∪ already placed cards. The lowest score wins; ties go to the first slot in order.
3. Re-run placement for auto-placed cards **after** the camera animation settles, and whenever the canvas is resized. Do not re-run it every frame (that causes jitter).
4. In Teacher Mode, a card dragged so it overlaps a protect rect gets a red outline and the warning `⚠ covers circuit`, but the drop is allowed.
5. Leader lines go from the nearest point on the card border to `gridToScreen(target.x + 0.5, target.y + 0.5)`. If the target is outside `safeRect`, the line is clipped at the edge and ends in a `›` chevron.

---

## 4. Exact Codebase Hook Points (Phases `5A` – `5E`)

### Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell
- **`index.html`:**
  - Consolidate `.transport-group` into a unified `.transport-pill` (`#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`) inside `#top-bar` (`height: 44px; flex-wrap: nowrap`).
  - Shell = CSS grid `grid-template-columns: [brushes] 248px [teacher] 0|264px [center] 1fr [params] 296px`. Set `min-width: 0` on `#center-column` so the canvas shrinks instead of overflowing.
  - Pre-declare `#teacher-drawer` with `#material-editor-drawer` inside it (§1.2 placement rule). Move `#btn-undo` / `#btn-redo` into `#history-pills` inside `#canvas-hud`.
  - Compact sidebar padding (`--panel-pad: 6px 8px`), slider thumbs (`16px × 16px`, `24px` under `@media (pointer: coarse)`), and `.layer-grid` (`grid-template-columns: repeat(2, 1fr); gap: 4px`).
- **`src/ui/app.ts`:**
  - Keep all existing `BrowserApp.bindEvents()` bindings. Replace the `keydown` Space handler with the deferred Space chord (§5.3).

### Phase 5B: Dynamic Grid Switcher, Non-Destructive Resizer, CAD Painter Tools & Pointer Arbitration
- **`src/ui/camera.ts`:** widen `MAX_ZOOM` to `200`. Add `fitToRect(world: GridRect, safe: ScreenRect)`, `zoomRel(safe)`, and `animateToRect(world, safe, 380ms)` using the formulas in §6. Update the `@invariants` header (`[4, 120]` → `[4, 200]`).
- **`src/ui/workspaceEvents.ts`:** replace the `if (e.button === 1 || e.shiftKey || e.altKey)` pan branch with the `PointerArbiter` state machine (§5). Screen-space probe hit radius: `getProbeHitRadiusSites(pps) = 24 / pps`. Unify box start/end on `screenToGrid().cell` (`floor`). Add `contextmenu` `preventDefault()` on the canvas. Update the module `@invariants`.
- **`src/ui/painter.ts`:**
  - Extend `PaintMode = 'pen' | 'box' | 'wire' | 'loop' | 'stamp'`.
  - Add `computeManhattanWireCells(x0, y0, x1, y1, width, elbowFirst)` (L-shaped orthogonal trace) and `computeHollowCoilCells(x0, y0, x1, y1)` (keeping the interior core `Vacuum` per `AGENTS.md §4`, so $B_z$ flux builds freely).
  - Add `UndoRedoStack` (`maxDepth = 30`) storing compact `Uint8Array` snapshots of `scene.materials` + `ElectrodeConfig[]` before each stroke. A stroke cancelled by pinch, `Esc` or `pointercancel` restores its snapshot **without** pushing an undo entry.
- **`src/ui/sessionController.ts`:**
  - Add `resizeGrid(newW: number, newH: number, anchor: 'center' | 'top-left'): void`, which runs `resizeSceneNonDestructive` with the y-up anchor (§2.2.3), updates `this.cpuEngine = new SimulationEngine(newScene, this.worldSettings)`, invokes `this.rebuildEngines()`, and returns `(Δi, Δj)` so the camera can shift.
- **`src/ui/share.ts`:**
  - Relax `deserializeExperimentState` (`src/ui/share.ts:271`) to accept any `sc.w ∈ [16, 200]` and `sc.h ∈ [12, 120]`.

### Phase 5C: Canvas Visual Hierarchy, De-Collided Probes & Field/Charge Overlays
- **`src/webgpu/renderContracts.ts` & `src/ui/layers.ts`:**
  - Extend `LayerVisibility` with `surfaceCharge: boolean` (`LAYER_SURFACE_CHARGE = 1 << 8 = 256`) and `currentDensity: boolean` (`LAYER_CURRENT_DENSITY = 1 << 9 = 512`).
  - Update `packLayerFlags()` in `src/webgpu/renderContracts.ts:74-86` to pack bits 8 and 9 into `RenderUniforms.layerFlags`.
- **`src/webgpu/renderer.ts`:**
  - In `fsGrid` (`renderer.ts:210-310`), render `surfaceCharge` boundary highlights using the already bound `sites` (`@binding(0)`) and `rho` (`@binding(2)`).
  - In `vectorGroup1Layout` (`renderer.ts:457`), add `@binding(2) var<storage, read> fieldJ: array<f32>` (`3/8` storage buffers) and render amber/orange current density streamlines when `(renderParams.layerFlags & 512u) != 0u`.
  - In `particlePipeline` (`renderer.ts:770-980`), draw static dopant ions (`Donor` $\oplus$, `Acceptor` $\ominus$) at reduced contrast (`alpha = 0.42`) so glowing cyan `Free Electrons` (`#38bdf8`) and hollow coral/magenta `Bond Vacancies ("Holes")` (`#fb7185`, `2.2px` ring stroke) stand out.
- **`src/ui/overlay.ts`:**
  - Offset the Voltmeter pill (`V_diode`) by `18px` along the normal of the `(+)`–`(-)` dashed line, anchor the Ammeter pill (`I_diode`) `16px` below `(x1, y1)`, and run a 1-pass screen-space bounding-box repulsion check so probe badges never overlap, even when probes cross at the same cell.
  - Draw the Ghost Brush preview + `[W × H cells]` dimension badge during hover/drag from the **same** `screenToGrid` result the stroke uses (§6.3).

### Phase 5D: Bottom Dock Tabs (`📈 Oscilloscope` & `⚡ 1D Band & Potential Profile`)
- **`src/webgpu/stages/thermostat.ts` & `src/webgpu/engine.ts`:**
  - Bind `state.buffers.phi` at `@group(1) @binding(7)` (`7/8` storage buffers) in `thermostat.ts` and write 32 profile samples along the primary voltmeter line `(ax, ay) → (bx, by)` into `probeResults[16..31]`.
- **`src/ui/probes.ts` & `src/ui/bandProfile.ts` (new module):**
  - Enhance `ScopeRenderer` in `src/ui/probes.ts` with `0V`/`0A` left-axis ticks, vertical dashed event markers (`Polarity Flip`, `Switch`), a `Peak/Min` readout badge, a `Ghost Trace` overlay, and a `[Y-T Time | X-Y I-V Curve]` mode.
  - Render the live `1D Band & Potential Profile` along the active voltmeter line:
    - electrostatic potential energy $-q\phi(x)$,
    - Conduction Band edge $E_C(x) = E_{C0}(x) - q\phi(x) - \chi(x)$,
    - Valence Band edge $E_V(x) = E_C(x) - E_{\text{bind}}(x)$,
    - Fermi / quasi-Fermi level $E_F(x)$, and shaded depletion width $W_{\text{dep}}$.
  - Dock-pane pointer events never reach the canvas arbiter (separate DOM subtree). The dock has no canvas gestures.

### Phase 5E: "On-Rails" Multi-Step Lesson Player & Teacher Keyframe Recorder
- **`src/ui/app.ts` & `src/ui/sessionController.ts`:**
  - Add `applyLessonStep(stepIndex: number)` with smooth `380ms` cubic-out camera interpolation (`CameraController.animateToRect(step.cameraRect, safeRect)`, interpolating `cx`, `cy`, and `ln z`), surgical cell morphing (`morphSceneCells`), layer visibility updates, dock tab + `scopeMode` auto-switching, and draggable glassmorphic callouts (`LessonCallout[]`) whose leader arrows are pinned to grid coordinates `(targetCell.x, targetCell.y)` and re-projected every frame (§6.3).
  - Any user camera input (wheel, pinch, pan) **cancels** a running `animateToRect` immediately and keeps the current interpolated pose. Lessons never "fight" the user.
  - In Teacher Mode (`unlockAllControls === true`), reveal `#teacher-keyframe-bar` (band T2) and `#teacher-drawer`. Callout windows and target pins (`🎯`) become draggable, the spotlight box becomes resizable, and `[● Update Step from View]` / `[+ Record Step]` serialize `cameraRect = visibleGridRect(safeRect)` (§6.5), `spotlightRect`, and normalized `cardPos` into `Save JSON`.

---

## 5. Pointer, Zoom & Keyboard Arbitration (single `PointerArbiter`)

> [!IMPORTANT]
> Phase 5B, 5D and 5E agents MUST NOT add their own `pointerdown` / `wheel` / `keydown` listeners on `#sim-canvas` or `window`. All canvas input goes through one `PointerArbiter` in `src/ui/workspaceEvents.ts`. Features register **hit-testers** with a fixed tier number. DOM HUD elements (pills, cards, popover, dock) are ordinary DOM targets above the canvas and call `stopPropagation()` on `pointerdown`.

### 5.1 Pointer hit-testing priority (`pointerdown` on the canvas stack)

**Step A — signature pre-filter (no hit-testing).** These inputs state the user's intent explicitly, so they go straight to the camera and are never captured by a probe, switch or callout:

| Signature | Route | Notes |
| :--- | :--- | :--- |
| `≥ 2` active touch pointers | `PINCH` (zoom about the midpoint + 2-finger pan) | Cancels any in-flight stroke and restores its undo snapshot |
| `wheel` (any target in `#canvas-container`) | Zoom about the cursor (`wheelZoomFactor`, `ctrlKey` = trackpad pinch) | `passive: false`. Never paints. Cancels `animateToRect` |
| `button === 1` (middle) | `PAN` | No hit-test |
| `button === 0 && spaceHeld` | `PAN` | Marks the Space chord as consumed (§5.3) |

**Step B — tiered hit-test** for `button === 0` (primary / touch / pen) and `button === 2` (right). Hit-testers run in tier order and the **first hit claims the pointer** (`setPointerCapture`):

| Tier | Target | Hit-test (screen space) | Gesture | Mode gate |
| :-: | :--- | :--- | :--- | :--- |
| **1** | Callout window drag (header) / resize (`↘` 16px grip) / `🎯` target-pin drag | DOM elements in `#callout-layer` (they receive the event before the canvas) | `DRAG_CALLOUT` / `RESIZE_CALLOUT` / `DRAG_PIN` → writes normalized `cardPos` / `cardWidth` / `targetCell` (snapped to `floor`) | Teacher only for drag/resize/pin. In Student mode, cards accept only clicks (collapse `−`, prediction options) |
| **2** | Probe handles: voltmeter `(+)` / `(-)`, ammeter `a` / `b` / `center`, thermometer | `‖p − gridToScreen(handle)‖ ≤ 24px` (§5.2); the nearest handle wins | `DRAG_PROBE` → `moveProbeHandle(screenToGrid(p).world)` | `session.allowProbes()` |
| **3** | Interactive canvas components: `Switch` cell (toggle); `PSU` / `ContactPlus` / `ContactMinus` electrode (open `#psu-electrode-popover`) | `screenToGrid(p).cell` is a Switch or electrode site | `PRESS_PENDING` → on `pointerup` with travel `< 4px` and duration `< 300ms`: toggle the switch or open the popover. If travel `≥ 4px` first, **demote** the press to tier 5 (a stroke starting at the down point) | Not when the Eraser is active or the button is right. Switch toggling works while running **and** paused (resolves the `session.running` asymmetry in `workspaceEvents.ts:219`) |
| **4** | Camera pan fallback | — | `PAN` | Only when `session.allowBrushes().length === 0` (current behaviour: plain drag pans in brush-locked lessons) |
| **5** | Active material brush | Always matches | `button 0`: paint by `paintMode` (`pen`, `box`, `wire`, `loop`, `stamp`); `button 2`: Eraser stroke (any mode, `contextmenu` suppressed); `Alt` or `I` held: Eyedropper (sets `selectedBrush` from the cell material, no paint); `Shift` held: orthogonal lock (axis chosen by the first `≥ 4px` of travel; for `wire` it flips the elbow side) | Brushes allowed. Respects `session.isBrushVisible` |

### 5.2 Pointer state machine

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> PINCH: second touch down
  IDLE --> PAN: middle down / Space+left / tier 4
  IDLE --> DRAG_CALLOUT: tier 1 header (Teacher)
  IDLE --> DRAG_PIN: tier 1 pin (Teacher)
  IDLE --> DRAG_PROBE: tier 2
  IDLE --> PRESS_PENDING: tier 3
  IDLE --> STROKE: tier 5 (snapshot pushed)
  IDLE --> EYEDROPPER: tier 5 with Alt or I
  PRESS_PENDING --> IDLE: up, travel < 4px (toggle / popover)
  PRESS_PENDING --> STROKE: travel >= 4px (demote)
  STROKE --> PINCH: second touch (revert stroke)
  STROKE --> IDLE: up (commit, push undo) / Esc or cancel (revert)
  DRAG_PROBE --> IDLE: up / cancel
  DRAG_CALLOUT --> IDLE: up (persist cardPos)
  DRAG_PIN --> IDLE: up (persist targetCell)
  PAN --> IDLE: up / Space released
  PINCH --> IDLE: all touches up
  EYEDROPPER --> IDLE: up
```

Rules:
1. **One owner per gesture.** Exactly one state owns the captured `pointerId`. Extra pointers (other than the second touch for `PINCH`) are ignored until `IDLE`.
2. **`pointercancel` / `lostpointercapture`** act as `Esc`: strokes revert, drags keep their last valid position, and the state returns to `IDLE`.
3. **Hover** (no buttons down) runs the same tier list read-only to pick the cursor: tier 1 → `move` / `nwse-resize`, tier 2 → `grab`, tier 3 → `pointer`, Space held → `grab`, tier 5 → `crosshair` + ghost preview. The Hover Inspector (`#status-bar`) always reports `screenToGrid(p).cell`, whatever the tier.
4. **Undo granularity:** one `UndoRedoStack` entry per committed stroke. `Ctrl+Z` during an active stroke is ignored until `pointerup`.
5. **Hit radius:** `getProbeHitRadiusSites(pps) = 24 / pps`, i.e. exactly `24px` on screen at every zoom.

### 5.3 Keyboard map & chord arbitration

The global `keydown` guard stays as it is: it ignores keys while focus is in `input`, `textarea`, `select` or `contentEditable`, or while any `dialog[open]` exists. In Teacher Mode this also covers inline title editing in `#teacher-drawer`.

| Key / chord | Action | Conflict resolution |
| :--- | :--- | :--- |
| `Space` (tap) | Play / Pause | **Changed:** fires on `keyup`, and only if no pointer gesture started while Space was held. Ignore `e.repeat`. `keydown` only sets `spaceHeld = true` + cursor `grab` and calls `preventDefault()` (stops page scroll) |
| `Space` + Left-drag | Pan | Consumes the chord, so no Play/Pause on release |
| `Shift` + drag | Orthogonal lock (pen / wire / box keeps a square aspect) | **Changed:** Shift no longer pans (`workspaceEvents.ts:149`) |
| `Alt` + click, or hold `I` | Eyedropper | **Changed:** Alt no longer pans. `preventDefault()` on `Alt` `keydown` stops Windows menu focus. Document `I` as the primary trigger (Linux WMs grab `Alt + drag`) |
| `Esc` | Cancel the active stroke/drag (revert) → else close `#psu-electrode-popover` → else exit Eyedropper | Highest priority while a gesture is active |
| `Ctrl/⌘ + Z`, `Ctrl/⌘ + Shift + Z`, `Ctrl/⌘ + Y` | Undo / Redo | Ignored while a stroke is active |
| `R`, `S` | Reset / single Step | Unchanged |
| `1`–`8` | Brush select (`metal`, `insulator`, `psu`, `switch`, `eraser`, `silicon`, `donor`, `acceptor`) | Unchanged |
| `B`, `W`, `L` | Paint mode Pen↔Box toggle, Wire, Loop | New; no conflicts |
| `F` | Fit View (`fitToRect(scene, safeRect)`) | New |
| `[` / `]` or `←` / `→` (Student, lesson with steps) | Previous / next storyboard step | Arrow keys are ignored while a probe handle is focused |
| `+` / `-` | Zoom ×1.25 / ÷1.25 about the **safe-rect centre** | Same clamp as the wheel |

---

## 6. Coordinate Transform Contract (`screenToGrid` / `gridToScreen`)

### 6.1 Conventions
- **Grid / world space** is continuous and measured in lattice sites, and it is **y-up**. Cell `(i, j)` covers $[i, i+1) \times [j, j+1)$. Row `j = 0` is drawn at the **bottom**. Lattice nodes (`phi`, `rho`) sit at integer points $(i, j) \in [0, n_x] \times [0, n_y]$.
- **Camera** `(c_x, c_y, z)`: world point at the canvas centre, and `z` in **CSS px per site** (`ViewportCamera.state`).
- **Canvas rect** `(L, T, W, H)` comes from `canvas.getBoundingClientRect()` (CSS px), read **once per event / frame**. DPR is $d = \min(\text{devicePixelRatio}, 2)$.

### 6.2 Forward and inverse affine maps
Screen-local coordinates: $u = \text{clientX} - L$, $v = \text{clientY} - T$.

$$
\begin{bmatrix}\text{clientX}\\ \text{clientY}\\ 1\end{bmatrix}
=
\underbrace{\begin{bmatrix} z & 0 & L + \tfrac{W}{2} - z\,c_x \\ 0 & -z & T + \tfrac{H}{2} + z\,c_y \\ 0 & 0 & 1 \end{bmatrix}}_{M_{\text{grid}\to\text{screen}}}
\begin{bmatrix}x\\ y\\ 1\end{bmatrix},
\qquad
M^{-1} = \begin{bmatrix} \tfrac{1}{z} & 0 & c_x - \tfrac{L + W/2}{z} \\ 0 & -\tfrac{1}{z} & c_y + \tfrac{T + H/2}{z} \\ 0 & 0 & 1 \end{bmatrix}
$$

```typescript
// screenToGrid: identical to ViewportCamera.screenToWorld + cell/node quantization
function screenToGrid(clientX: number, clientY: number, rect: DOMRectReadOnly, cam: CameraState, nx: number, ny: number) {
  const u = clientX - rect.left, v = clientY - rect.top;
  const x = cam.centerX + (u - rect.width * 0.5) / cam.zoom;
  const y = cam.centerY + (rect.height * 0.5 - v) / cam.zoom;
  const i = Math.floor(x), j = Math.floor(y);              // CELL (brushes, hover, switch, ghost)
  return {
    world: { x, y },
    cell: { i: clamp(i, 0, nx - 1), j: clamp(j, 0, ny - 1) },
    node: { i: clamp(Math.round(x), 0, nx), j: clamp(Math.round(y), 0, ny) }, // NODE (phi readout)
    inBounds: x >= 0 && x < nx && y >= 0 && y < ny,
  };
}
// gridToScreen: identical to ViewportCamera.worldToScreen
function gridToScreen(x: number, y: number, rect: DOMRectReadOnly, cam: CameraState) {
  return {
    x: rect.left + rect.width * 0.5 + (x - cam.centerX) * cam.zoom,
    y: rect.top + rect.height * 0.5 - (y - cam.centerY) * cam.zoom,
  };
}
```

- **Cell rectangle on screen:** cell `(i, j)` maps to the CSS rect with top-left `gridToScreen(i, j + 1)` and size `z × z`. The `+1` is required because of the y-flip.
- **WebGPU NDC** (must agree with `toNdcTransform`): $\text{ndc}_x = \frac{2z}{W}(x - c_x)$, $\text{ndc}_y = \frac{2z}{H}(y - c_y)$, so $u = \frac{W}{2}(\text{ndc}_x + 1)$ and $v = \frac{H}{2}(1 - \text{ndc}_y)$.
- **Overlay canvas** (`#overlay-canvas`, device px): draw in CSS px with `ctx.setTransform(d, 0, 0, d, 0, 0)` and project every anchor through `gridToScreen` (minus `L`, `T`). For world-space fills, `ctx.setTransform(d·z, 0, 0, −d·z, d(W/2 − z·c_x), d(H/2 + z·c_y))` is equivalent.

### 6.3 Pixel-lock rules (brushes, probes, tooltips, leader lines)
1. **Single snapshot per frame:** the WebGPU render, `#overlay-canvas`, `#callout-layer` (cards, leader SVG, `🎯` pins), probe badges and the Hover Inspector must read the **same** `(c_x, c_y, z, L, T, W, H)` tuple, captured at the start of the `requestAnimationFrame` callback.
2. **No CSS transitions** on any grid-anchored DOM element (`left`, `top`, `transform`). Animate the camera instead; anchors re-project every frame.
3. Leader-line SVG uses `viewBox = 0 0 W H` with `W, H` = the canvas CSS size (not a world-space viewBox), so stroke widths stay `1.5px` at every zoom.
4. **Ghost brush preview** = cells from `computeBrushFootprint(cell, brushSize)` (or the wire/box/loop footprint), each drawn as the cell rectangle above. The `[W × H cells]` badge sits `12px` right of and below the cursor, flipped inside `safeRect`.
5. **Round-trip test (Phase 5B unit test, `tests/ui/camera.test.ts`):** for random `(c_x, c_y, z ∈ [4, 200], W, H, nx ∈ {36, 70, 112, 140})`, `screenToGrid(gridToScreen(x, y)).world ≈ (x, y)` within `1e-9`, and the NDC-derived `(u, v)` equals the `gridToScreen` result within `1e-6px`.

### 6.4 Zoom contract
- `fitZoom(nx, ny, safeRect) = 0.94 · min(safeW / nx, safeH / ny)`. `zoomRel = z / fitZoom`.
- User and lesson zoom clamp: `zoomRel ∈ [1.0, 5.0]` in Student mode, `[0.5, 5.0]` in Teacher mode (so the teacher can frame margins). The absolute clamp is `z ∈ [4, 200] px/site` (`MAX_ZOOM` raised from `120`).
- **Zoom about the cursor** (wheel, pinch midpoint) keeps the world point $(x_p, y_p)$ under $(u, v)$ fixed:
  $$z' = \operatorname{clamp}(z \cdot f), \quad c_x' = x_p - \frac{u - W/2}{z'}, \quad c_y' = y_p - \frac{H/2 - v}{z'}$$
- **Pan** by a screen delta $(\Delta u, \Delta v)$: $c_x \mathrel{-}= \Delta u / z$, $c_y \mathrel{+}= \Delta v / z$. The centre is clamped to $[0, n_x] \times [0, n_y]$ (existing behaviour).
- The `#hud-zoom` readout shows `zoomRel` (e.g. `🔍 2.0×`), not px/site.

### 6.5 Safe-rect fitting, step animation, resize invariants
- **`fitToRect(R, S)`** places grid rect $R$ (inclusive cells, so the extent is $[x_0, x_1 + 1] \times [y_0, y_1 + 1]$) at the centre of safe rect $S$:
  $$z = \operatorname{clamp}\!\Big(0.94 \cdot \min\big(\tfrac{S_w}{R_w}, \tfrac{S_h}{R_h}\big)\Big), \quad c_x = R_{cx} - \frac{S_{cx} - W/2}{z}, \quad c_y = R_{cy} + \frac{S_{cy} - H/2}{z}$$
  ($S_{cx}, S_{cy}$ in canvas-local CSS px.) This is why the scene sits slightly **below** the canvas centre when band T2 is present.
- **`visibleGridRect(S)`** (used by `● Update Step from View`) is the inverse: the corners $(S_{\text{left}}, S_{\text{bottom}})$ and $(S_{\text{right}}, S_{\text{top}})$ mapped through $M^{-1}$, then floored/ceiled to cells.
- **`animateToRect`**: interpolate $(c_x, c_y, \ln z)$ with cubic-out over `380ms`. Interpolating $\ln z$ makes zoom speed look uniform. User input cancels the animation (§4 Phase 5E).
- **Canvas resize** (sidebar toggle, Teacher Drawer, dock collapse, window resize): keep `zoomRel` constant and keep the world point under the safe-rect centre fixed.
- **Grid resize** with offset $(\Delta i, \Delta j)$: $c_x \mathrel{+}= \Delta i$, $c_y \mathrel{+}= \Delta j$. If `zoomRel` was `1.0`, re-fit to the new scene. Otherwise keep `z` and clamp `zoomRel` to the new `[1, 5]` band.
