# Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.1`)

- **Interactive Reference Mockup:** [`docs/mockups/ui-v2-mockup.html`](./mockups/ui-v2-mockup.html)
- **Target Desktop Viewport:** `1920 × 1080` (`overflow: hidden`, zero nested sidebar scrollbars, zero top-bar line wrapping)
- **Architectural Guardrails:** Strict inward dependency hierarchy (`src/ui/` → `src/webgpu/` → `src/sim/`), zero `any`, `maxStorageBuffersPerShaderStage ≤ 8`, `@workgroup_size ≤ 256`, and 100% backward compatibility with all existing unit, GPU, and E2E tests (`tests/ui/`, `tests/e2e/`).

---

## 1. Adversarial Feature-Parity Audit & Resolution Matrix

An adversarial line-by-line audit of the initial Phase 5 proposal against `index.html`, `src/ui/app.ts`, `src/ui/sessionController.ts`, `src/ui/painter.ts`, `src/ui/probes.ts`, `src/ui/overlay.ts`, `src/ui/strings.ts`, and `tests/ui/*.test.ts` uncovered **27 feature-parity gaps and selector regressions**. Every single regression is resolved in this specification and interactively restored in `docs/mockups/ui-v2-mockup.html`.

### 1.1 Comprehensive Parity Matrix

| Subsystem | Production Control / Contract (`index.html` & `src/ui/`) | Gap Found in Initial v2 Draft | Resolution in `v2.1` Spec & Mockup |
| :--- | :--- | :--- | :--- |
| **Top Bar — Sidebar Toggles** | `#btn-toggle-left-sidebar` (`◧ Brushes`) & `#btn-toggle-right-sidebar` (`◨ Controls`), asserted by `tests/ui/tooltips.test.ts:439-440` | Omitted from top bar | Restored at far-left and far-right of `#top-bar` (`44px` single row); clicking collapses/expands `#panel-brushes` (`248px`) and `#panel-params` (`296px`) and triggers canvas resize. |
| **Top Bar — Transport & Speed** | `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select` with exact values `1` (`Slow 0.25×`), `2` (`Half 0.5×`), `4` (`Normal 1×`), `12` (`Fast 3×`), `36` (`Turbo 9×`) (`app.ts:46-52`) | Used non-standard `0.5, 1, 2, 4` speed values | Restored exact production option values (`1`, `2`, `4`, `12`, `36`) inside the consolidated transport pill while keeping `#btn-play`, `#btn-step`, `#btn-reset`, and `#speed-select` IDs. |
| **Top Bar — Lesson Registry** | `#experiment-select` with all 11 presets (`f2-field-before-flow` .. `f9-mosfet-transistor`, `sandbox-editor`) from `lessons/index.json` | Only included 6 options with mismatched IDs | Restored all 11 canonical preset IDs and titles in `#experiment-select`. |
| **Top Bar — Persistence & Modals** | `#btn-share` (`Share Link`), `#btn-save-json` (`Save JSON`), `#btn-load-json` (`Load JSON`) + `#file-load-json`, `#btn-why-world` (`Why this world?`) + `#dialog-why-world` (`tooltips.test.ts:292-295`) | Omitted `Share Link`, `Save JSON`, `Load JSON`, and `Why this world?` | Restored all 4 buttons in compact single-row top bar + full `#dialog-why-world` modal rendering the 6 pedagogical simulation liberties (`UI_STRINGS.liberties`). |
| **Top Bar — Teacher Unlock vs. Lesson Editor** | `#btn-teacher-toggle` (`Teacher Unlock` / `Student Mode`) AND `#btn-edit-lesson` (`✏️ Edit Lesson` opening `#dialog-author-lesson`, asserted by `tests/ui/authoring.test.ts:209-283`) | Merged into a single button, breaking `#btn-edit-lesson` and `#dialog-author-lesson` | Preserved both `#btn-teacher-toggle` (toggles `unlockAllControls` & keyframe recorder bar) and `#btn-edit-lesson` (opens `#dialog-author-lesson` with `#author-title`, `#author-guidance`, `#author-prediction-*`, `#author-show-*`). |
| **Left Sidebar — Brush Tools (`data-brush`)** | 10 `button[data-brush]` tools: `metal`, `insulator`, `psu` (`⚡ PSU Electrode`), `contactPlus`, `contactMinus`, `switch`, `eraser`, `silicon`, `donor`, `acceptor` (`app.test.ts:545`, `tooltips.test.ts:314-324`) | Renamed `data-brush` to `P, N, Si, M...` and omitted `psu` and `switch` | Restored all 10 exact `button[data-brush="..."]` elements (`psu`, `metal`, `insulator`, `switch`, `silicon`, `acceptor`, `donor`, `eraser`, plus hidden `contactPlus`/`contactMinus` legacy buttons for tooltip test parity). |
| **Left Sidebar — Paint Mode & Brush Options** | `#btn-paint-pen` (`✏️ Pen`), `#btn-paint-box` (`▭ Box`), `#btn-clear-canvas` (`🗑️ Clear Canvas`), `#brush-size-select` (`1, 2, 4, 8`), `#select-dopant-stride` (`2` Sparse 1:4, `3` Medium 1:9, `1` Dense 1:1), `#chk-auto-insulate`, `#btn-fit-camera` (`appBoxPaint.test.ts:221`, `tooltips.test.ts:339-346`) | Used custom IDs and omitted `#chk-auto-insulate`, `#btn-clear-canvas`, `#btn-fit-camera` | Restored all exact DOM IDs (`#btn-paint-pen`, `#btn-paint-box`, `#brush-size-select`, `#select-dopant-stride`, `#chk-auto-insulate`, `#btn-clear-canvas`, `#btn-fit-camera`) alongside new Phase 5 `Wire`, `Loop`, and `Stamps ▾` tools. |
| **Left Sidebar — Teacher Material Editor** | `#btn-edit-material` (`Edit Material...`), `#material-editor-drawer` (`#material-editor-title`, `#btn-reset-material`, `#mat-valence-electrons`, `#mat-bond-slots`, `#mat-binding-energy`) (`index.html:1164-1228`, `app.ts:959-1035`) | Omitted Teacher-Mode Material Properties drawer | Restored collapsible `#material-editor-drawer` triggered by `#btn-edit-material`, exposing `valenceElectrons`, `bondSlots`, `bindingEnergy`, plus Phase 5 additions `bondStiffness` (`springK`) and `energyOffset` (`workFunction`) with `#btn-reset-material`. |
| **Right Sidebar — Circuit Parameters** | `#group-source-toggle` (`#toggle-source`), `#group-voltage` (`#slider-voltage` `[-20, 20]`, `#btn-flip-polarity`), `#group-gate-voltage` (`#slider-gate-voltage` `[-4, 6]`, `#val-gate-voltage`, `#label-gate-voltage`), `#group-temp` (`#slider-temp` `[0.05, 1.50]`), `#group-switch` (`#btn-switch` + `#toggle-switch`), `#group-world-settings` (`#btn-open-world-settings`) (`app.test.ts:570-635`, `authoring.test.ts:302-305`) | Replaced real controls with non-existent `Series Resistance` & `Doping cm⁻³` sliders; omitted `Battery Power`, `Gate VG`, `Switch`, and `World Settings...` | Restored 100% of production `#card-params` controls and group wrappers (`#group-voltage`, `#group-gate-voltage`, `#group-temp`, `#group-switch`, `#group-world-settings`) plus full `#dialog-world-settings` modal (`#setting-c`, `#setting-heat`, `#setting-fermi`, `#setting-dx`, `#setting-dt`, `#setting-repulsion`, `#setting-coupling`, `#world-settings-live-status`). |
| **Right Sidebar — Visualization Layers** | 8 `input[type="checkbox"][data-layer]` inside `.layer-row`: `freeElectrons`, `bondingElectrons`, `vacancies`, `nucleiVibration`, `electricField`, `magneticField`, `voltageMap` (with `#group-voltage-map-settings`: `#select-voltage-mode` `potential`/`rho` & `#slider-voltage-blur` `0..16`), `energyFlow` (`tooltips.test.ts:380-396`, `app.test.ts:559-564`) | Omitted `nucleiVibration`, `voltageMap` (+ mode/blur), and `energyFlow`; lacked `data-layer` & `.layer-row` | Restored all 8 production `.layer-row > input[data-layer="..."]` rows AND `#group-voltage-map-settings` (`#select-voltage-mode`, `#slider-voltage-blur`), plus the 2 new Phase 5 layers (`surfaceCharge`, `currentDensity`) = 10 layers in compact 2-column grid. |
| **Right Sidebar — Measurement Probes** | `#card-probes` with `#btn-add-voltmeter`, `#btn-add-ammeter`, `#btn-add-thermometer`, `#btn-clear-probes` (`tooltips.test.ts:414-422`, `authoring.test.ts:305`) | Omitted `#card-probes` and Thermometer probe | Restored `#card-probes` with all 4 buttons (`+ Voltmeter`, `+ Ammeter`, `+ Temp`, `Clear`) and interactive canvas Thermometer probe alongside de-collided Voltmeter and Ammeter probes. |
| **Canvas Overlays — Guidance & PSU Popover** | `#guidance-banner` (`#btn-toggle-guidance`, `#guidance-text`, `#prediction-card`, `#prediction-prompt`, `#prediction-options`, `#prediction-explanation`) & `#psu-electrode-popover` (`#popover-mode`, `#slider-popover-dc`, `#slider-popover-ac-amp`, `#slider-popover-ac-freq`, `#slider-popover-ac-phase`, `#slider-popover-workfunc`, `#btn-close-popover`) | Replaced `#guidance-banner` with custom callout IDs and omitted `#psu-electrode-popover` | Kept `#guidance-banner` and `#prediction-card` DOM IDs bound to the active step's primary callout card, and restored `#psu-electrode-popover` when clicking any PSU electrode on the canvas. |
| **Bottom Dock — Scope Controls** | `#scope-dock` with `#scope-avg-select` (`1, 16, 64, 128, 256`), `#scope-timediv-select` (`0.5, 1, 2, 5, 10`), `#btn-toggle-scope` (`−`/`+`), `#scope-canvas`, `#scope-legend` (`app.test.ts:420-425`, `tooltips.test.ts:435-438`) | Omitted `Avg`, `Time/div`, and collapse button `#btn-toggle-scope` | Restored `#scope-avg-select`, `#scope-timediv-select`, and `#btn-toggle-scope` in the right header of `#scope-dock` alongside the new `[📈 Oscilloscope]` / `[⚡ 1D Band & Potential Profile]` tab switcher and `[Y-T Time | X-Y I-V]` toggle. |

---

### 1.2 UI & E2E Test Preservation Contract

Phase 5 implementation in `index.html` and `src/ui/` **MUST** preserve every DOM ID, attribute selector, and controller method asserted by `tests/ui/` and `tests/e2e/`:

1. **Top Bar Selectors (`tests/ui/tooltips.test.ts`, `tests/ui/authoring.test.ts`):**
   - `#btn-toggle-left-sidebar`, `#btn-toggle-right-sidebar`
   - `#experiment-select`, `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`
   - `#btn-share`, `#btn-save-json`, `#btn-load-json`, `#file-load-json`
   - `#btn-why-world`, `#btn-teacher-toggle`, `#btn-edit-lesson`
2. **Left Sidebar Selectors (`tests/ui/app.test.ts`, `tests/ui/appBoxPaint.test.ts`, `tests/ui/tooltips.test.ts`):**
   - `#panel-brushes`, `#card-brushes`, `button[data-collapse-target="card-brushes"]`
   - `button[data-brush="metal" | "insulator" | "psu" | "contactPlus" | "contactMinus" | "switch" | "eraser" | "silicon" | "donor" | "acceptor"]`
   - `#btn-paint-pen`, `#btn-paint-box`, `#btn-clear-canvas`, `#brush-size-select`, `#select-dopant-stride`, `#chk-auto-insulate`, `#btn-fit-camera`
   - `#btn-edit-material`, `#material-editor-drawer`, `#material-editor-title`, `#btn-reset-material`, `#mat-valence-electrons`, `#mat-bond-slots`, `#mat-binding-energy`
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
- Compute integer cell offset $(\Delta i, \Delta j)$:
  - `'top-left'`: $\Delta i = 0, \Delta j = 0$
  - `'center'`: $\Delta i = \lfloor(\text{newW} - \text{oldW}) / 2\rfloor$ (rounded to an **even** integer $2 \lfloor (\text{newW} - \text{oldW}) / 4 \rfloor$ so the 25% dopant sublattice parity `i % 2 === 0 && j % 2 === 0` in `isDopantIon` (`src/sim/bonds.ts:69`) is strictly preserved!), $\Delta j = 2 \lfloor (\text{newH} - \text{oldH}) / 4 \rfloor$.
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
  /** Normalized or grid-space anchor for the floating glassmorphic card */
  cardPos: { x: number; y: number };
  /** Optional grid cell (i, j) where the SVG leader arrow points */
  targetCell?: { x: number; y: number };
}

export interface LessonStep {
  id: string;
  label: string;
  cameraRect?: { x0: number; y0: number; x1: number; y1: number };
  spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null;
  sourceVoltage?: number;
  gateVoltage?: number;
  switchClosed?: boolean;
  layers?: Partial<LayerVisibility>;
  activeDockTab?: 'scope' | 'band';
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
+--------------------------------------------------------------------------------------------------+
| #top-bar (44px fixed height, flex-wrap: nowrap, 1920px wide)                                     |
| [◧] ⚡ Electron Canvas | [⏸ Pause | ⏭ Step | ↺ Reset | Normal 1× ▾] | Lesson ▾ | Step 1..4 | ... |
+-------------------+----------------------------------------------------------+-------------------+
| #panel-brushes    | #canvas-container (flex: 1, width: 1376px, height: 826px)| #panel-params     |
| (248px wide,      | +------------------------------------------------------+ | (296px wide,      |
|  826px tall,      | | #step-scrubber-bar (Student) & #keyframe-bar (Teach) | |  826px tall,      |
|  overflow:hidden) | +------------------------------------------------------+ |  overflow:hidden) |
|                   | |                                                      | |                   |
| 1. GRID SIZE      | |           Interactive PIC Canvas & SVG Overlay       | | 1. CIRCUIT PARAMS |
|    (118px)        | |           - Spotlight Mask & Leader-Line Callouts    | |    (254px)        |
| 2. BRUSH PALETTE  | |           - De-collided V_diode / I_diode / T_diode  | | 2. VISUALIZATION  |
|    (216px)        | |           - Ghost Brush Preview + Dimension Badge    | |    LAYERS (10)    |
| 3. SHAPE & OPTS   | |           - PSU AC/DC Electrode Popover              | |    (332px)        |
|    (228px)        | |                                                      | | 3. MEASUREMENT    |
| 4. MATERIAL PROPS | | [Grid 70×40 | Cell (35,26) | P-Si | φ=+0.42V | |E|]  | |    PROBES (110px) |
|    DRAWER (210px) | +------------------------------------------------------+ |                   |
|                   | #scope-dock (210px height, collapsible to 32px)          |                   |
|                   | [📈 Oscilloscope] [⚡ 1D Band & Potential Profile]  Avg/T |                   |
+-------------------+----------------------------------------------------------+-------------------+
```

- **Left Sidebar (`#panel-brushes`, `826px` available vertical budget):**
  - Grid Size & Anchor Card: `118px`
  - Material Brushes (`8` visible 2-col tiles + `2` hidden legacy buttons): `216px`
  - Paint Mode (`Pen`, `Box`, `Wire`, `Loop`, `Stamps ▾`) + Size/Stride/Auto-Insulate/Clear/Fit: `228px`
  - Teacher Material Properties Drawer (`#material-editor-drawer`, collapsible): `210px` when open
  - **Total Height (with Material Drawer expanded):** `772px ≤ 826px` (**54px safety margin, zero vertical scrollbar**).
- **Right Sidebar (`#panel-params`, `826px` available vertical budget):**
  - Circuit Parameters (`Battery Power`, `Source Voltage` + `Flip Polarity`, `Gate VG`, `Surroundings Temp`, `Switch`, `World Settings...`): `254px`
  - Visualization Layers (`10` layers in compact 2-column grid + `Voltage Map Mode` & `Blur` sub-row): `332px`
  - Measurement Probes (`+ Voltmeter`, `+ Ammeter`, `+ Temp`, `Clear`): `110px`
  - **Total Height (all controls visible):** `696px ≤ 826px` (**130px safety margin, zero vertical scrollbar**).

---

## 4. Exact Codebase Hook Points (Phases `5A` – `5E`)

### Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell
- **`index.html`:**
  - Consolidate `.transport-group` into a unified `.transport-pill` (`#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`) inside `#top-bar` (`height: 44px; flex-wrap: nowrap`).
  - Compact sidebar padding (`--panel-pad: 6px 8px`), slider thumbs (`16px × 16px`), and `.layer-grid` (`grid-template-columns: repeat(2, 1fr); gap: 4px`) so `#panel-brushes` and `#panel-params` never scroll vertically at `1920 × 1080`.
- **`src/ui/app.ts`:**
  - Keep all existing event bindings in `BrowserApp.bindEvents()` intact; add `#btn-undo` and `#btn-redo` bindings calling `session.undoPaint()` / `session.redoPaint()`.

### Phase 5B: Dynamic Grid Switcher, Non-Destructive Resizer & CAD Painter Tools
- **`src/ui/painter.ts`:**
  - Extend `PaintMode = 'pen' | 'box' | 'wire' | 'loop' | 'stamp'`.
  - Add `computeManhattanWireCells(x0, y0, x1, y1, width, elbowFirst)` (L-shaped orthogonal trace) and `computeHollowCoilCells(x0, y0, x1, y1)` (enforcing a hollow `Vacuum` interior core per `AGENTS.md §4` so $B_z$ flux builds freely).
  - Add `UndoRedoStack` (`maxDepth = 30`) storing compact `Uint8Array` snapshots of `scene.materials` + `ElectrodeConfig[]` before each stroke.
- **`src/ui/sessionController.ts`:**
  - Add `resizeGrid(newW: number, newH: number, anchor: 'center' | 'top-left'): void` which runs `resizeSceneNonDestructive`, updates `this.cpuEngine = new SimulationEngine(newScene, this.worldSettings)`, and invokes `this.rebuildEngines()`.
- **`src/ui/share.ts`:**
  - Relax `deserializeExperimentState` (`src/ui/share.ts:271`) to accept any `sc.w ∈ [16, 200]` and `sc.h ∈ [12, 120]`.

### Phase 5C: Canvas Visual Hierarchy, De-Collided Probes & Field/Charge Overlays
- **`src/webgpu/renderContracts.ts` & `src/ui/layers.ts`:**
  - Extend `LayerVisibility` with `surfaceCharge: boolean` (`LAYER_SURFACE_CHARGE = 1 << 8 = 256`) and `currentDensity: boolean` (`LAYER_CURRENT_DENSITY = 1 << 9 = 512`).
  - Update `packLayerFlags()` in `src/webgpu/renderContracts.ts:74-86` to pack bits 8 and 9 into `RenderUniforms.layerFlags`.
- **`src/webgpu/renderer.ts`:**
  - In `fsGrid` (`renderer.ts:210-310`), render `surfaceCharge` boundary highlights using already-bound `sites` (`@binding(0)`) and `rho` (`@binding(2)`).
  - In `vectorGroup1Layout` (`renderer.ts:457`), add `@binding(2) var<storage, read> fieldJ: array<f32>` (`3/8` storage buffers) and render amber/orange current density streamlines when `(renderParams.layerFlags & 512u) != 0u`.
  - In `particlePipeline` (`renderer.ts:770-980`), style static dopant ions (`Donor` $\oplus$, `Acceptor` $\ominus$) at recessed contrast (`alpha = 0.42`) so glowing cyan `Free Electrons` (`#38bdf8`) and hollow coral/magenta `Bond Vacancies ("Holes")` (`#fb7185`, `2.2px` ring stroke) visually pop.
- **`src/ui/overlay.ts`:**
  - Offset Voltmeter pill (`V_diode`) by `(0, -18px)` normal to the `(+)`–`(-)` dashed line, anchor Ammeter pill (`I_diode`) `+16px` below `(x1, y1)`, and run a 1-pass screen-space bounding-box repulsion check so probe badges never overlap even when probes cross at the same cell.
  - Render Ghost Brush preview + `[W × H cells]` dimension badge during hover/drag in `overlay.ts`.

### Phase 5D: Bottom Dock Tabs (`📈 Oscilloscope` & `⚡ 1D Band & Potential Profile`)
- **`src/webgpu/stages/thermostat.ts` & `src/webgpu/engine.ts`:**
  - Bind `state.buffers.phi` at `@group(1) @binding(7)` (`7/8` storage buffers) in `thermostat.ts` and write 32 profile samples along the primary voltmeter line `(ax, ay) → (bx, by)` into `probeResults[16..31]`.
- **`src/ui/probes.ts` & `src/ui/bandProfile.ts` (new module):**
  - Enhance `ScopeRenderer` in `src/ui/probes.ts` with `0V`/`0A` left-axis ticks, vertical dashed event markers (`Polarity Flip`, `Switch`), `Peak/Min` readout badge, `Ghost Trace` overlay, and `[Y-T Time | X-Y I-V Curve]` mode.
  - Render live `1D Band & Potential Profile` along the active voltmeter line:
    - electrostatic potential energy $-q\phi(x)$,
    - Conduction Band edge $E_C(x) = E_{C0}(x) - q\phi(x) - \chi(x)$,
    - Valence Band edge $E_V(x) = E_C(x) - E_{\text{bind}}(x)$,
    - Fermi / quasi-Fermi level $E_F(x)$, and shaded depletion width $W_{\text{dep}}$.

### Phase 5E: "On-Rails" Multi-Step Lesson Player & Teacher Keyframe Recorder
- **`src/ui/app.ts` & `src/ui/sessionController.ts`:**
  - Add `applyLessonStep(stepIndex: number)` with smooth `380ms` cubic-out camera interpolation (`CameraController.animateToRect`), surgical cell morphing (`morphSceneCells`), layer visibility updates, dock tab auto-switching, and draggable glassmorphic callouts (`LessonCallout[]`) with SVG leader arrows pinned to grid coordinates `(targetCell.x, targetCell.y)`.
  - In Teacher Mode (`unlockAllControls === true`), reveal `#teacher-keyframe-bar` allowing live dragging of callout windows and target pins (`🎯`), spotlight box resizing, and `[● Update Step from Current View]` / `[+ Record Step]` serialization into `Save JSON`.
