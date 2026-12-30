# Electron Canvas — UI/UX Architecture & Responsive Layout Specification (`v3.0`)

- **Status:** Binding specification (`v3.0`, locked by Phase `UX-0` against `HEAD e252908`, GPU-only `ADR-0021`, 14 shipped presets / 11 four-step storyboards).
- **Historical Archive:** [`## Appendix A`](#appendix-a--historical-v22-design-review-phase-5a5e-archive--migration-changelog) preserves the `v2.2` Pass 2 review, parity audit, Phase `5A`–`5E` hook points, section/citation map, and every retired identifier.
- **Archived Reference Mockup:** [`docs/mockups/ui-v2-mockup.html`](./mockups/ui-v2-mockup.html) (historical `v2.2` archive, `#selftest` `70/70`; not binding where it differs from `v3.0`).
- **Execution DAG & Phase Prompts:** [`docs/ladder/INDEX.md`](./ladder/INDEX.md) (`UX-0`, `UX-1`, `UX-2`, `UX-3`, `7A`).
- **Target Viewports:** Desktop `>= 1600 px` (reference `1920 × 1080`), Mid-Desktop `1280–1599 px` (reference `1280 × 720`), Tablet `769–1279 px` (reference `1024 × 768`), and Phone `<= 768 px` (reference `390 × 844`).
- **Architectural Guardrails:** Strict inward dependency hierarchy (`src/ui/` → `src/webgpu/` → `src/sim/`), zero `any` in production code, `maxStorageBuffersPerShaderStage ≤ 8`, `@workgroup_size ≤ 256`, `<= 16 KB` `var<workgroup>`, zero playback GPU-to-CPU readback (`ADR-0017`), canvas DPR clamped to `<= 2.0` (`ADR-0014`), and `AGENTS.md` §5 `48 × 48 px` touch targets on touch/coarse/phone viewports (§3.1 precedence clause).

---

## 1. Live App Inventory, Selector Preservation & Diff-Badge Contract (`HEAD e252908`)

### 1.1 Canonical Preset Registry & Live Control Bounds

Verified against `src/ui/experiments.ts`, `docs/generated/LESSON-INDEX.md:9-22`, and `docs/KNOWN-INCONSISTENCIES.md:81-96`. There are **14 shipped presets** (`0.`–`13.`), **11 four-step storyboards** (`44` steps), and **3 stepless presets** (`3.`, `6.`, `13.`). Preset `L02` (`f2-field-before-flow`) is the default startup preset and the **sole preset with empty `visibleBrushes: []`**.

| `L`-Code | Preset ID | Title `#` | Grid | Steps | `visibleBrushes` (Student Mode) | Notes |
| :---: | :--- | :---: | :---: | :---: | :--- | :--- |
| `L01` | `f1-materials-first-principles` | `0.` | `70×40` | `4` | `metal`, `insulator`, `silicon`, `eraser` | `T = 0.25 eV`; `cellPatches` `[22..46]×[24..28]` |
| `L02` | `f2-field-before-flow` | `1.` | `70×40` | `4` | `[]` (**sole empty set**) | Default startup preset; guided brush-lock (`PAN` fallback) |
| `L03` | `f1-wide-vs-narrow` | `2.` | `70×40` | `4` | `metal`, `eraser` | `latticeScattering: 'full'`, `heatExchangeRate: 0.01`, `V_wire`/`I_wide`/`I_narrow`/`T_wire` |
| `—` | `f3-energy-through-field` | `3.` | `70×40` | `0` | `metal`, `eraser` | Stepless Poynting-flow scene |
| `L04` | `f4-capacitor` | `4.` | `70×40` | `4` | `insulator`, `eraser` | `stepIndex 3` anti-phase AC (`f = 0.05 Hz`, `0°/180°`) |
| `L05` | `f5-inductor` | `5.` | `70×40` | `4` | `metal`, `eraser`, `switch` | Hollow-core 1-turn chamfered C-loop (`258` Vacuum core sites) |
| `—` | `f6-metal-temperature` | `6.` | `70×40` | `0` | `metal`, `eraser` | Stepless classical effusion scene |
| `L06` | `f7-silicon-temperature` | `7.` | `70×40` | `4` | `silicon`, `metal`, `eraser` | `T = 0.25 / 0.45 / 0.65 / 0.25 eV`; `stepIndex 3` `bindingEnergy = 0.02` |
| `L07` | `f7b-extrinsic-doping` | `8.` | `70×40` | `4` | `silicon`, `donor`, `acceptor`, `metal`, `eraser`, `psu` | Dual `13×7` bars; `18` Donor vs `24` Acceptor stride-2 patches |
| `L08` | `f8-pn-diode` | `9.` | `70×40` | `4` | `donor`, `acceptor`, `silicon`, `metal`, `eraser` | `+13 V` / `-6 V`; `voltageMapMode: 'rho'` on `stepIndex 0` & `3`; Student-Mode `voltageRange: [-8, 15]` |
| `L10` | `f9-mosfet-transistor` | `10.` | `70×40` | `4` | `silicon`, `donor`, `acceptor`, `insulator`, `metal`, `contactPlus`, `contactMinus`, `eraser`, `psu` (7 visible buttons) | `G0_planar_8ion` (`V_DS = +6 V`, `V_GS = 0 / +2 / +7 / +7 V`, `[V_channel, V_gs, I_DS]`) |
| `L12` | `f10-rc-lowpass` | `11.` | `112×64` | `4` | `insulator`, `eraser`, `psu` | `stepIndex 1` (`step-2`) AC `f = 0.005 Hz` (`src/ui/experiments.ts:2294`) |
| `L13` | `f11-rc-highpass` | `12.` | `112×64` | `4` | `insulator`, `eraser`, `psu` | `stepIndex 3` (`step-4`) AC `f = 0.005 Hz` (`src/ui/experiments.ts:2559`) |
| `—` | `sandbox-editor` | `13.` | `70×40` | `0` | `metal`, `insulator`, `contactPlus`, `contactMinus`, `switch`, `eraser`, `silicon`, `donor`, `acceptor`, `psu` (8 visible buttons) | Unconstrained Teacher/Authoring sandbox |

Note: `contactPlus` and `contactMinus` are hidden legacy brush buttons; the visible power-supply brush button is `data-brush="psu"`.

#### Live Controls & Bounds

- **World Settings (`index.html:2435-2608`, `src/ui/sessionController.ts:132-148`):** Exactly **6 cards** plus `#world-settings-live-status` (`#metric-courant`, `#metric-debye`, `#metric-plasma`, `#metric-cfl`):
  1. `#setting-c` (`c`, default `5`, `min="1" max="20"`)
  2. `#setting-heat` (`heatExchangeRate`, default `0.1`, `min="0" max="0.5" step="0.01"`)
  3. `#setting-fermi` (`fermiPressure`, default `0.6`, `min="0" max="2.0" step="0.05"`)
  4. `#setting-dx` (`dx`, default `0.5`, `<select>` offering `0.5`, `0.25`, `0.2`, `0.1`, plus `0.125` when already `0.125`, listening on `'change'` and `'input'`)
  5. `#setting-dt` (`dt`, default `0.025`, `min="0.005" max="0.05" step="0.005"`)
  6. `#setting-repulsion` (`coreRepulsion`, default `0.45`, `min="0.1" max="10" step="0.05"`)
- **Temperature (`src/sim/world.ts:115-127`, `src/ui/sessionController.ts:29,1486-1499`, `src/ui/app.ts:3,495-501`, `index.html:2276`):** `#slider-temp` (`max="1.5" step="0.05"`, static HTML `min="0.05"`) has a **dynamic floor** computed by `computeMinStableTemperature(world, maxElectronDensity)` (`>= 0.05`, `0.25` on canonical Metal scenes at `dx = 0.5`). Clamping emits a transient `#toast` notice (`1800 ms`).
- **Source Voltage & Polarity (`index.html:2319`, `src/ui/experiments.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`):** `#slider-voltage` defaults to `min="-20" max="20" step="0.5"`, narrowed in Student Mode when `session.uiProfile.voltageRange` (`-20 <= min < max <= 20`) is defined (`[-8, 15] V` on `f8-pn-diode`; full `[-20, 20] V` when `session.unlockAllControls` is active). `#btn-flip-polarity` toggles contact polarity while keeping `getCanvasDivergence` pristine, `#slider-voltage` maps signed bias consistently under flipped contacts, and `applyLessonStep` restores canonical contact polarity on unedited sessions.
- **Gate & Material Sliders:**
  - `#slider-gate-voltage`: `min="-4" max="8" step="0.1"` (`index.html:2268`).
  - Material Editor (`ensureMaterialEditorDOM` in `src/ui/materialEditor.ts:26`, wrapper in `src/ui/app.ts:828`; pre-declared in `index.html:2006-2055`): `#mat-valence-electrons` `[0, 2]` step `1`, `#mat-bond-slots` `[0, 1]` step `1`, `#mat-binding-energy` `[0, 25]` step `0.05`, `#mat-bond-stiffness` `[0, 5]` step `0.05`, `#mat-energy-offset` `[-2, 16]` step `0.05` (`src/ui/materialEditor.ts:70-98`). Note: `ElectrodeStepOverride.workFunction` (`src/ui/experiments.ts:73`) is an electrode override property distinct from material `energyOffset`.
- **Oscilloscope & AC Popover:**
  - `#scope-avg-select` (`index.html:2214-2220`): values `1` (`Off (latest sample)`), `64` (`Light (64 steps)`), `256` (`Medium (256 steps)`), `512` (`Smooth (512 steps)`, default), `1024` (`Ultra (1024 steps)`).
  - `#scope-timediv-select` (`index.html:2222-2230`): values `0.5`, `1` (default), `2`, `5`, `10`, `20`, `50` `t/div`.
  - Ring buffer & renderer: `DEFAULT_SCOPE_RING_CAPACITY = 8192` (`TimeSeriesRing` zero-allocation `Float64Array` circular storage with `getSmoothedView` cached `O(N)` running-sum smoothing, `Y-T` device-pixel column min/max envelope decimation, `< 0.5 px` `X-Y`/ghost decimation, and `WeakMap`-cached `renderScopeLegend` DOM reuse in `src/ui/probes.ts`).
  - `#slider-popover-ac-freq` (`index.html:2173`): `min="0.005" max="1.5" step="0.001"`, formatted by `formatAcFrequencyLabel` (`src/ui/app.ts:507`: `.toFixed(3)` below `0.1 Hz`, `.toFixed(2)` otherwise).
- **Speed Select (`index.html:1853-1859`):** `#speed-select` values `1` (`Slow (0.25×)`), `2` (`Half (0.5×)`), `4` (`Normal (1×)`, default), `12` (`Fast (3×)`), `36` (`Turbo (9×)`).

---

### 1.2 UI & E2E Test Preservation Contract

All future changes in `index.html` and `src/ui/` **MUST** preserve these live production DOM IDs, attribute selectors, and structural classes:

1. **Top Bar (`#top-bar`, `index.html:1842-1877`):**
   - `#btn-toggle-left-sidebar`, `#btn-toggle-right-sidebar`
   - `#experiment-select`, `#canvas-diff-badge` (`data-diff-state="pristine" | "edited" | "outdated" | "unknown"`), `#top-grid-badge`
   - `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`
   - `#btn-share`, `#btn-save-json`, `#btn-load-json`, `#file-load-json`
   - `#btn-why-world`, `#btn-teacher-toggle`, `#btn-edit-lesson` (hidden in Student Mode; exact text `✏️ Edit Lesson`)
   - `#canvas-diff-popover` (mounted outside `#top-bar` at `index.html:1879-1885`), `#canvas-diff-popover-summary`, `#btn-diff-reset`, `#btn-diff-keep`
2. **Left Sidebar (`#panel-brushes`, `index.html:1890-1993`):**
   - `#card-grid-size`, `#grid-badge-label`, `#grid-size-select`, `#grid-anchor-select`, `#custom-grid-controls`, `#input-grid-w`, `#input-grid-h`, `#btn-apply-custom-grid`
   - `#card-brushes`, `button[data-collapse-target="card-brushes"]`
   - `button[data-brush="metal" | "insulator" | "psu" | "contactPlus" | "contactMinus" | "switch" | "eraser" | "silicon" | "donor" | "acceptor"]`
   - `#btn-paint-pen`, `#btn-paint-box`, `#btn-paint-wire`, `#btn-paint-loop`, `#brush-size-select`, `#stamp-select`, `#group-dopant-stride`, `#select-dopant-stride`, `#chk-auto-insulate`, `#btn-fit-camera`, `#btn-clear-canvas`
   - `#btn-edit-material` inside `#card-brushes` header (Teacher only, `aria-expanded="false"` by default)
3. **Teacher Drawer (`#teacher-drawer`, `index.html:1996-2072`):**
   - `[data-teacher-tab="material" | "lesson" | "steps"]`, `[data-teacher-pane="material" | "lesson" | "steps"]`, `#btn-close-drawer`, `#btn-open-author-dialog`, `#teacher-steps-summary`
   - Pre-declared `#material-editor-drawer` inside `[data-teacher-pane="material"]` so `ensureMaterialEditorDOM()` (`src/ui/materialEditor.ts:26-31`) returns early: `#material-editor-title`, `#mat-target-select`, `#btn-reset-material`, `#mat-valence-electrons`, `#val-mat-valence-electrons`, `#mat-bond-slots`, `#val-mat-bond-slots`, `#mat-binding-energy`, `#val-mat-binding-energy`, `#mat-bond-stiffness`, `#val-mat-bond-stiffness`, `#mat-energy-offset`, `#val-mat-energy-offset`
4. **Right Sidebar (`#panel-params`, `index.html:2241-2411`):**
   - `#card-params`, `#card-layers`, `#card-probes`, `button[data-collapse-target="card-params" | "card-layers" | "card-probes"]`
   - Unnamed `.toggle-row` wrapping `#toggle-source`, `#group-voltage`, `#slider-voltage`, `#val-voltage`, `#btn-flip-polarity`
   - `#group-gate-voltage`, `#label-gate-voltage`, `#slider-gate-voltage`, `#val-gate-voltage`
   - `#group-temp`, `#slider-temp`, `#val-temp`, `#group-switch`, `#btn-switch`, `#toggle-switch`, `#group-world-settings`, `#btn-open-world-settings`
   - `.layer-grid > label.layer-row > input[type="checkbox"][data-layer="freeElectrons" | "bondingElectrons" | "vacancies" | "nucleiVibration" | "electricField" | "magneticField" | "voltageMap" | "energyFlow" | "surfaceCharge" | "currentDensity"]`
   - `#group-voltage-map-settings`, `#select-voltage-mode` (`potential` / `rho`), `#slider-voltage-blur`, `#val-voltage-blur`
   - `#btn-add-voltmeter`, `#btn-add-ammeter`, `#btn-add-thermometer`, `#btn-clear-probes`
5. **Canvas, HUD, Dock & Dialogs (`index.html:2075-2238,2423-2728`):**
   - `#workspace-shell`, `#center-column`, `#canvas-container`, `#sim-canvas`, `#overlay-canvas`, `#webgpu-fallback`
   - `#callout-layer`, `#callout-leaders-svg`, `#guidance-banner`, `#guidance-header`, `#guidance-badge-title`, `.callout-warn-tag`, `#btn-toggle-guidance`, `#guidance-toggle-icon`, `#guidance-body`, `#guidance-text`, `#prediction-card`, `#prediction-prompt`, `#prediction-options`, `#prediction-explanation`, `#prediction-explanation-text`, `.callout-resize-grip`
   - `#canvas-hud`, `#band-t1`, `#step-scrubber-bar`, `#history-pills`, `#btn-undo`, `#btn-redo`, `#band-t2`, `#teacher-keyframe-bar`, `#btn-step-update`, `#btn-step-record`, `#btn-step-spotlight`, `#btn-step-add-callout`, `#btn-step-delete`, `#toast`, `#band-b`, `#status-bar`, `#hud-right`, `#hud-zoom`, `#backend-badge`
   - `#psu-electrode-popover`, `#popover-title`, `#btn-close-popover`, `#popover-mode`, `#slider-popover-dc`, `#slider-popover-ac-amp`, `#slider-popover-ac-freq`, `#slider-popover-ac-phase`, `#slider-popover-workfunc`
   - `#scope-dock`, `#scope-header`, `#btn-dock-scope`, `#btn-dock-band`, `#scope-legend`, `#scope-controls`, `#btn-scope-yt`, `#btn-scope-xy`, `#btn-scope-ghost`, `#scope-avg-select`, `#scope-timediv-select`, `#btn-toggle-scope`, `#scope-body`, `#scope-canvas`
   - `#dialog-why-world` (`#dialog-why-world[open]` flex column with `.why-world-body` scroll pane), `.btn-close-dialog` (`type="button" aria-label="Close"`), `#liberties-list`, `#pic-scaling-section` (`.pic-table-scroll` horizontal wrapper + `#pic-scaling-table` + `#pic-scaling-body`), `#model-boundary-section` (`#model-boundary-lists`), `#agpl-source-notice`, `#agpl-license-link`, `#agpl-source-link`, `#agpl-build-sha`, `#support-project-notice`, `#support-bmc-link`, `#support-patreon-link`
   - `#dialog-world-settings`, `#world-settings-live-status`, `#metric-courant`, `#metric-debye`, `#metric-plasma`, `#metric-cfl`, `#setting-c`, `#setting-heat`, `#setting-fermi`, `#setting-dx`, `#setting-dt`, `#setting-repulsion`, `#btn-apply-world-settings`, `#btn-reset-world-settings`, `.btn-close-dialog`
   - `#dialog-author-lesson`, `#author-title`, `#author-guidance`, `#author-prediction-enabled`, `#author-prediction-fields`, `#author-prediction-prompt`, `#author-opt-0`, `#author-opt-1`, `#author-opt-2`, `#author-correct-idx`, `#author-prediction-explanation`, `#author-show-voltage`, `#author-show-gate-voltage`, `#author-show-temp`, `#author-show-switch`, `#author-show-probes`, `#btn-author-apply`, `#btn-author-close`
   - `#canvas-diff-dialog`, `#canvas-diff-dialog-title`, `#canvas-diff-dialog-desc`, `#btn-diff-dialog-close`, `#btn-diff-download`, `#btn-diff-confirm`, `#btn-diff-cancel`

6. **Interactive AGPL source notice, Why-World transparency modal & touch guard (`REL-0`, `SCI-1`):** Inside `#dialog-why-world` (`#dialog-why-world[open]` flex column with scrollable `.why-world-body` and no nested scroll trap on `.liberties-container`), DOM-safe `populateWhyWorldDialog(doc)` (`src/ui/modals.ts`, `createElement`/`textContent` only, `0` `innerHTML`, idempotent child clearing, `null`-container safe) populates `#liberties-list`, `#pic-scaling-body` (`13` `PIC_SCALING_ROWS` inside `.pic-table-scroll > #pic-scaling-table`), and `#model-boundary-lists` (`4` directly integrated laws + `9` effective 2D mesoscopic closures from `MODEL_BOUNDARY_SUMMARY`). `#agpl-source-notice` and `#support-project-notice` sit in order below `#liberties-list` (`#liberties-list` < `#pic-scaling-section` < `#model-boundary-section` < `#agpl-source-notice` < `#support-project-notice`), and `#webgpu-fallback-legal` sits inside `#webgpu-fallback .fallback-box`. The first-match `@media (pointer: coarse), (max-width: 768px)` block (`scripts/audit-release.mjs` `INDEX_TOUCH_CSS`) gives `#agpl-source-notice a, #webgpu-fallback-legal a` and `.modal-legal-note a` `display: inline-flex; align-items: center; min-height: var(--touch-min); min-width: var(--touch-min); padding: 0 6px;` and MUST remain untouched as the first match; subsequent mobile/coarse rules enforce `dialog .btn-close-dialog { min-height: var(--touch-min); min-width: var(--touch-min); }` (`48 × 48 px`) and `#dialog-why-world[open] { width: calc(100vw - 16px); max-width: calc(100vw - 16px); padding: 14px; }` on `<= 768 px` phones with `scrollWidth <= clientWidth + 1`.

---

### 1.3 Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading (`Phase UI-1`)

- **Diff State Type (`src/ui/app.ts:250`):**
  ```typescript
  export type CanvasDiffState = 'pristine' | 'edited' | 'outdated' | 'unknown';
  ```
- **Divergence & Staleness (`getCanvasDivergence(session)` in `src/ui/sessionController.ts`):** compares the live `SimulationSession` against the step-aware shipped preset baseline at `session.appliedStepIndex`.
  - Runtime-only fields (`unlockAllControls`, `voltage`, `gateVoltage`, `switchOpen`, `surroundingsTemperature`, `layers`, `activeDockTab`, `scopeMode`, `activeStepIndex`) never mark the canvas edited.
  - Flip Polarity alone stays pristine: cell diffs compare against both original and contact-swapped baselines (taking the smaller count), and AC electrode phase is compared modulo a half turn.
  - `stale` is `false` whenever `structural.length === 0`; otherwise `loadedPresetHash` is compared against `computePresetHash(session.preset)` (`undefined -> false`, `null -> 'unknown'`, string mismatch -> `true`).
- **Badge Precedence (`syncCanvasDiffBadge`, `src/ui/app.ts:255-310`, `#canvas-diff-badge` `index.html:1863`):**
  1. `stale === true` → `state = 'outdated'`, text `'Outdated copy'`, tooltip prefix `'Saved before this lesson changed'`, `hidden = false`.
  2. `stale === 'unknown'` → `state = 'unknown'`, text `'May be outdated'`, tooltip prefix `'Saved by an older version'`, `hidden = false`.
  3. `structural.length > 0` → `state = 'edited'`, text `'Edited'`, tooltip `structural.join(' · ')`, `hidden = false`.
  4. Otherwise → `state = 'pristine'`, `hidden = true`, popover forced closed.
- **Popover & Confirmation Dialog (`#canvas-diff-popover`, `<dialog id="canvas-diff-dialog">`):** clicking `#canvas-diff-badge` toggles `#canvas-diff-popover` (outside `#top-bar` so `overflow: hidden` never clips it) with `#btn-diff-keep` (**Keep my version**, adopting `computePresetHash(session.preset)` and persisting) and `#btn-diff-reset` (**Reset to the shipped lesson**, opening `#canvas-diff-dialog` with **Download my version (.json)**, **Reset**, and **Cancel**). Switching `#experiment-select` with structural edits opens `#canvas-diff-dialog`.
- **Storage & Startup (`persistSession`, `STORAGE_KEY`, `LAST_PRESET_KEY`, `src/ui/share.ts:27-28`, `src/ui/sessionController.ts:27`):**
  - `persistSession(session)` is a no-op when `session.snapshotDetached === true` (sessions opened from a `#e=` share link, including undecodable fallbacks).
  - Otherwise it writes `session.preset.id` to `LAST_PRESET_KEY` (`electron-canvas:last-preset`), writes `STORAGE_KEY` (`electron-canvas:experiment-state:v2`, `v: 2`) only when `structural.length > 0` or `stale` is truthy, and clears `STORAGE_KEY` when pristine.
  - `initApp` persists on `window` `pagehide` and `document` `visibilitychange` (`hidden`).
  - On startup, pristine snapshots without `startupNotice` are purged and reloaded fresh from code (unknown preset IDs fall back to `'f2-field-before-flow'`). Snapshots with structural edits or `startupNotice` (e.g. sanitized stale `dx` or Debye temperature clamp) are preserved without re-applying startup `applyLessonStep`, while `syncGpuProbes()`, `syncGpuParams()`, and `refreshProbeValues()` still run.

---

## 2. GPU-Only Compute/Render Limits, Dynamic Grid, Schema & Storyboard Morphing

### 2.1 Live GPU-Only Storage-Buffer Budget (`ADR-0021`, `docs/generated/WGSL-INDEX.md:10-24`)

WebGPU baseline limits (`ADR-0020`, `AGENTS.md §3`) restrict every shader stage to **`<= 8` storage buffers**, **`<= 256` invocations/workgroup**, and **`<= 16 KB` `var<workgroup>`**. Playback runs zero-readback on the GPU (`ADR-0017`); diagnostics reduce in VRAM and drain through double-buffered staging buffers.

| Shader Module | Source Location | Entry Points | Storage Buffers (`/ 8`) | Live Architectural Role |
| :--- | :--- | :---: | :---: | :--- |
| `WGSL_BONDS` | `src/webgpu/stages/bonds.ts:612` | `7` | **`8 / 8` (MAX)** | On-site `dir = 4` bond freeing/capture/hop with `3×3` neighborhood `atomicMin` arbitration (`electrons`, `nuclei`, `spots`, `slotOccupant`, `claims`, `bondChoice`, `sites`, `rho`) |
| `WGSL_DEPOSIT` | `src/webgpu/stages/deposit.ts:18` | `4` | **`5 / 8`** | Fixed-point (`CHARGE_SCALE`) charge & Esirkepov current deposition (`electrons`, `nuclei`, `accum`, `fieldJ`, `rho`) |
| `WGSL_FIELDS` | `src/webgpu/stages/fields.ts:22` | `10` | **`8 / 8` (MAX)** | 2D Yee FDTD `halfB` / `updateE` / `murSnapshot` / `boundaryE`, parameter-free pad-buffered Thevenin closure (`solveTheveninDrive`, `applyBridgeDrive`), and **read-only diagnostic** 4-color 9-point Mehrstellen `relaxPhiColor0..3` with **zero feedback into `E`** (`fieldEB`, `fieldJ`, `murPrev`, `rho`, `phi`, `electrodeDrive`, `electrodeState`, `stepState`) |
| `WGSL_PUMP` | `src/webgpu/stages/pump.ts:19` | `1` | **`5 / 8`** | Post-`halfB` local zero-jump `runPadReservoir` (`electrons`, `rho`, `padMeta`, `padNodes`, `stepState`) |
| `WGSL_PUSH` | `src/webgpu/stages/push.ts:33` | `2` | **`8 / 8` (MAX)** | Relativistic Boris push, adjoint `sampleForceE`, `sampleNucleusForceE`, 4-momentum barriers, Fermi pair pressure (`electrons`, `nuclei`, `fieldEB`, `nucleusForce`, `spots`, `sites`, `counterAcc`, `rho`) |
| `WGSL_THERMOSTAT` | `src/webgpu/stages/thermostat.ts:20` | `4` | **`7 / 8`** | Dunkel–Hänggi thermostat (`heatExchangeRate`), `finishStep`, `reduceDiagnostics` writing `probeResults` (`array<vec4<f32>, 32>`) + 32-point band profile (`nuclei`, `electrons`, `stepState`, `probeResults`, `fieldEB`, `fieldJ`, `fieldPhi`, plus uniform `probeDefs`) |
| `WGSL_RENDER_GRID` | `src/webgpu/wgsl/renderShaders.ts:14` | `2` | **`5 / 8`** | Full-screen grid, `voltageMap` (1 bilinear `convolvedVoltage` fetch), `surfaceCharge`, `energyFlow` (`sites`, `fieldEB`, `rho`, `phi`, `convolvedVoltage`) |
| `WGSL_RENDER_VOLTAGE_PREPASS` | `src/webgpu/wgsl/renderShaders.ts` | `2` | **`4 / 8`** | Separable Yee-node `convolveVoltageX` -> `convolveVoltageY` (`@workgroup_size(64)`) pre-convolution (`rho`, `phi`, `voltageScratch`, `convolvedVoltage`) |
| `WGSL_HOVER_TELEMETRY` | `src/webgpu/hoverTelemetry.ts` | `1` | **`3 / 8`** | Zero-stall cell-center hover sampler (`@workgroup_size(1)`, `0` bytes `var<workgroup>`, `fieldEB`, `fieldPhi`, `hoverResult`) |
| `WGSL_RENDER_VECTORS` | `src/webgpu/wgsl/renderShaders.ts:442` | `2` | **`3 / 8`** | `E` (zoom-scaled stride, conductor/floor culled), `Bz`, and `currentDensity` (`J`) streamlines (`fieldEB`, `sites`, `fieldJ`) |
| `WGSL_RENDER_PARTICLES` | `src/webgpu/wgsl/renderShaders.ts:816` | `4` | **`4 / 8`** | Nuclei, bond vacancies ("holes"), bound & free electrons (`electrons`, `nuclei`, `spots`, `slotOccupant`) |

Host-side setup and diagnostic structures live exclusively in `src/sim/setupGrid.ts` and `src/sim/simState.ts` (`SimState`) with no time-stepping host solver (`ADR-0021`). Zero additional compute storage buffers are permitted in `WGSL_BONDS`, `WGSL_FIELDS`, or `WGSL_PUSH` without retiring an existing binding.

#### 2.1b Canvas Visual Hierarchy, Pre-Convolution & Live Hover Telemetry (`UX-2`)

- **Dopant hierarchy:** `WGSL_RENDER_GRID` paints Donor cells `(36/255, 62/255, 138/255)` and Acceptor cells `(76/255, 42/255, 118/255)` as calm Silicon-tinted washes. `WGSL_RENDER_PARTICLES` draws nuclei at `select(0.24, 0.175, isDopant) * renderParams.pointScale`, tints Donor `#7CD4FD` / Acceptor `#FD7C8F`, sets alpha `select(0.58, 0.24, hasNearbyFree|hasVacancy)`, and gates `⊕`/`⊖` glyphs strictly on `renderParams.zoomRel >= 2.5`.
- **Vacuum potential opacity cap:** `WGSL_RENDER_GRID` mixes `voltageMap` tint with `t * select(0.72, 0.25, matCode == 0)` so vacuum cells cap at `25%` while materials stay at `72%`.
- **Thermal tails:** free electrons use `vTh = sqrt(max(0.05, 2.0 * params.surroundingsT / max(1e-4, params.electronMass)))`, `tailThreshold = 1.25 * vTh`, `#00E5FF`-base cyan head/tail plus drift brightening, and smooth along/across fade.
- **E-field culling & density:** E-field arrows stride `3`/`2`/`1` for `zoomRel < 0.75` / `< 1.5` / `>= 1.5`, cull Metal, PSU contacts, and closed Switch sites, and drop floor-length sub-threshold arrows (`lenScale <= 0.2 * pointScale`); copy explains E arrows show gaps/insulators/semiconductors/surrounding space while electrons/`J` show wire response.
- **Framing:** the 12 desktop `cameraRect` entries tighten full-scene framing with `overlapsProtect === '0'`; every driven storyboard step frames at least 2 columns of every PSU pad, with an exact 13-step detail-zoom allowlist pinned in `tests/ui/ux2-hierarchy.test.ts` (`f2-field-before-flow` step 3 frames `99/99` pad cells per pad).
- **DEBT-19 pre-convolution:** `CanvasRenderer.renderToView` dispatches `convolveVoltageX` and `convolveVoltageY` (`ceil(nRho / 64)` workgroups, `4/8` storage buffers) on the same command encoder before Pass A whenever `layers.voltageMap && kernelRadius > 0`; `WGSL_RENDER_GRID` binds `convolvedVoltage` at `@binding(4)` and performs one bilinear Yee-node fetch per fragment, falling back to raw sampling when `kernelRadius == 0`.
- **Live hover telemetry:** `GpuHoverSampler` (`src/webgpu/hoverTelemetry.ts`) samples bilinear `phi` and uniform-stencil `|E|` at the hovered cell center with a 2-slot double-buffered `16`-byte `MAP_READ` ring, busy-ring latest-cell retry, and epoch-safe `rebindState`/`destroy`. `src/ui/app.ts` gates polling via `shouldPollHover` (zero paused-idle polls) with `onSampleReady -> framePacer.markOverlayDirty()`, and `BrowserApp.updateHoverStatusBar(cell, doc, liveSample)` appends one ` · φ = ±φ V · |E| = |E| V/cell` readout only for matching finite in-scene samples.
- **Grid badges & config-only disclosure:** `syncGridBadges` dirty-checks `#top-grid-badge`/`#grid-badge-label` and syncs `#grid-size-select` (presets including resync from `custom`, or `custom` for non-preset `32×20`); `#btn-save-json`/`#btn-share` and `formatSaveJsonToast` state saved JSON (`electron-canvas-<preset>.json`) and `#e=` links preserve circuit, probe, step, and world configuration re-seeded at `t = 0`, not mid-flight particle positions; fallback copy matches `README.md` (`Chrome / Edge 113+`, `Safari 26+`, `Firefox with WebGPU enabled`).

---

### 2.2 Dynamic Grid, Stability & Serialization (`v: 1 | 2`)

#### 2.2.1 Canonical Grid Presets

`#grid-size-select` (`index.html:1898-1904`) supports arbitrary `(nx, ny)` without shader recompilation (`SimulationController.rebuildEngines`):

| Preset | Dimensions (`nx × ny`) | Cells | Typical Use |
| :--- | :---: | :---: | :--- |
| **Micro** | `36 × 20` | `720` | Single junction / atomic bond close-up |
| **Standard** | `70 × 40` | `2,800` | Default single-component lessons (`L01`–`L08`, `L10`, `sandbox-editor`) |
| **Large** | `112 × 64` | `7,168` | RC filters (`L12`, `L13`), snubber topologies |
| **XL** | `140 × 80` | `11,200` | Multi-stage circuits / bridge rectifiers |
| **Custom** | `[20..140] × [12..80]` | `<= 11,200` | Teacher-authored even-dimension layouts (aligned with `MAX_SCENE_WIDTH`/`MAX_SCENE_HEIGHT` in `share.ts`) |

#### 2.2.2 Numerical Stability & 1:4 Sublattice Parity

All four canonical presets share the `7:4` aspect ratio, `dx = 0.5`, `dt = 0.025`, and `c = 5.0` (`DEFAULT_WORLD`, `src/sim/world.ts:65-83`), verified by `checkStability(world, maxElectronDensity)`:
- Grid commensurability: `1 / dx` integer `>= 2` (`1 / 0.5 = 2`).
- Light Courant: `c · dt · √2 / dx = 5 · 0.025 · √2 / 0.5 ≈ 0.354 <= 1.0`.
- Plasma frequency: `ω_p · dt <= 0.20`.
- Debye length: `dx / λ_D <= 1.0` (`T >= computeMinStableTemperature(world, maxElectronDensity)`).
- Particle CFL: `v_max · dt / dx < 1.0`.
- **1:4 sublattice dopant parity (`src/ui/sessionController.ts:169-190`):** resize offsets `(di, dj)` are strictly **even** integers so `(i % 2 === 0 && j % 2 === 0)` dopant placement parity is preserved across every grid resize.

#### 2.2.3 Non-Destructive Anchor Resize (`resizeSceneNonDestructive`)

Grid coordinates are **y-up** (`j = 0` is the bottom row, `j = h - 1` is the top row, §6.1). `resizeSceneNonDestructive(scene, newW, newH, anchor, probes, steps)` (`src/ui/sessionController.ts:172-190`) clamps `(w, h)` to `[16..140] × [12..80]` and shifts `materials`, `electrodes`, `probes`, and step rects by:
- `anchor === 'top-left'`: `di = 0`, `dj = 2 * Math.trunc((h - oldH) / 2)` (pins the top circuit row).
- `anchor === 'center'`: `di = 2 * Math.trunc((w - oldW) / 4)`, `dj = 2 * Math.trunc((h - oldH) / 4)` (truncation toward zero makes grow→shrink round trips exact with zero 2-cell drift).

#### 2.2.4 `SerializedExperimentState` Schema (`v: 1 | 2`, `src/ui/share.ts:54-90`)

`SerializedExperimentState` carries **24 live fields**:

```typescript
export interface SerializedExperimentState {
  v: 1 | 2;
  presetId: string;
  presetHash?: string;
  stepIndex?: number | null;
  materialOverrides?: Partial<Record<MaterialCode, MaterialPatch>>;
  surroundingsTemperature?: number;
  activeDockTab?: 'scope' | 'band';
  scopeMode?: 'yt' | 'xy';
  voltageMapMode?: VoltageMapMode;
  scopeAvgSteps?: number;
  scopeTimePerDiv?: number;
  spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null;
  title?: string;
  subtitle?: string;
  scene: {
    w: number; h: number; seed: number; vSrc: number;
    on: boolean; sw: boolean; fb: 'absorbing' | 'conducting';
    m: string; // RLE + base64url encoded materials Uint8Array
    electrodes?: ElectrodeConfig[];
  };
  layers: number;
  probes: Probe[];
  guidance?: string;
  prediction?: SerializedPredictionQuestion | null;
  uiProfile?: SerializedUIProfileOverride;
  unlockAll?: boolean;
  worldOverrides?: Partial<WorldSettings>;
  defaultGateVoltage?: number;
  steps?: LessonStep[];
}
```

- `parseExperimentJson` (`MAX_EXPERIMENT_JSON_BYTES = 262_144`), `decodeExperimentHash` (`MAX_SHARE_HASH_CHARS = 65_536`), and `decodeRleBase64Url` (`MAX_SCENE_CELLS = 11_200`, `MAX_RLE_BASE64_CHARS = 30_000`, `MAX_RLE_RUNS = 11_200`) enforce pre-parse and pre-allocation bounds before `JSON.parse` or `Uint8Array` allocation. `validateSerializedExperimentState` accepts `v: 1` and `v: 2`, strips retired world keys via `KNOWN_LEGACY_WORLD_KEYS`, coerces non-finite `worldOverrides.dx` to `NaN` for safe sanitization without dropping user edits, validates `voltageMapMode` (`undefined | 'potential' | 'rho'`), integer `scopeAvgSteps` in `[1, 65_536]`, finite `scopeTimePerDiv` in `(0, 1e6]`, top-level and per-step `probes` (`<= 16`, `samples` in `[1, 4096]`), `materialOverrides`, `electrodeOverrides` (`<= 15`, `|acPhaseDeg| <= 360`), `warmupSteps <= 4_000`, string caps (`256` / `8_192`), and sanitizes callout `bodyHtml` via `sanitizeInlineHtml` (`src/ui/sanitizeHtml.ts`).
- `#e=` share links — and fallback sessions after `loadStorageState` rejects a non-empty `STORAGE_KEY` payload — set `session.snapshotDetached = true` (with a `startupNotice` toast on rejected storage) so `persistSession()` never overwrites or silently deletes local user storage.
- Unexpected WebGPU `device.lost` (excluding `reason === 'destroyed'` and stale acquisition tokens) or fatal uncaptured GPU errors pause playback, preserve diverged edits, halt stepping/rendering/polling, and present `#gpu-recovery-banner` (`role="alert"`, `aria-live="assertive"`, `>= 48 × 48 px` `#btn-rebuild-gpu-engine`) backed by `createGpuRecoveryController`.

---

### 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`)

#### Live `LessonStep` Schema (`src/ui/experiments.ts:85-120`, 23 live fields)

```typescript
export interface LessonStep {
  id: string;
  label: string;
  cameraRect?: { x0: number; y0: number; x1: number; y1: number };
  spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null;
  protectRects?: Array<{ x0: number; y0: number; x1: number; y1: number }>;
  sourceVoltage?: number;
  gateVoltage?: number;
  temperature?: number;
  switchClosed?: boolean;
  materialOverrides?: Partial<Record<MaterialCode, Partial<{
    valenceElectrons: number; bondSlots: number; bindingEnergy: number;
    bondStiffness: number; energyOffset: number;
  }>>>;
  electrodeOverrides?: ElectrodeStepOverride[];
  probes?: Probe[];
  layers?: Partial<LayerVisibility>;
  activeDockTab?: 'scope' | 'band';
  scopeMode?: 'yt' | 'xy';
  voltageMapMode?: VoltageMapMode;
  scopeAvgSteps?: number;
  scopeTimePerDiv?: number;
  ghostTraceId?: string | null;
  cellPatches?: CellPatch[];
  warmupSteps?: number;
  callouts: LessonCallout[];
  showPrediction?: boolean;
}
```

`UX-1` adds optional `shortLabel?: string` (`<= 24` chars) for `.step-pill` display (§4.2 item 3). Each `LessonCallout` (`src/ui/experiments.ts:56-63`) holds `{ id, title, bodyHtml, cardPos?, cardWidth?, targetCell? }`.

#### Surgical Cell Morphing (`morphSceneCells`, `src/sim/morph.ts`)

When a storyboard step specifies `cellPatches` at unchanged `(nx, ny)`:
1. `SimulationController.applyLessonStep` pulls live GPU state via `prepareLessonStep` (`gpuEngine.syncTo(this.state)`) before morphing so exterior particles survive intact (`sessionController.ts:24`).
2. `morphSceneCells` diffs modified sites plus their 8-connected semiconductor halo, re-populates only the patched region neutrally, reconciles live-morph `rho` via curl-free `solvePoissonDelta`, and uploads via `gpuEngine.syncMorphedState(state)`.
3. Structural material changes (e.g., `valenceElectrons` / `bondSlots`) or `syncMorphedState` returning `true` mark `sceneDirtyForRebuild = true` and trigger `rebuildEngines(false)`.

---

## 3. 3-Tier Responsive Shell, Teacher Drawer & HUD Safe-Frame (`2A`)

### 3.1 Width × Pointer Breakpoint Matrix & Touch-Target Precedence Clause

> [!IMPORTANT]
> **Touch-Target Precedence Clause (`AGENTS.md` §5 + Approved Decision `2A`):**
> `AGENTS.md` §5's **`48 × 48 px`** rule governs all touch targets — unconditionally under `@media (pointer: coarse)` and on **`100%` of visible, enabled, in-viewport interactive controls on phone viewports (`<= 768 px`)**.
> Under operator-approved `2A`, fine-pointer desktop and tablet environments (`@media (hover: hover) and (pointer: fine) and (min-width: 769px)`) use the compact fine-pointer carve-out (`44 px` `#top-bar` with `28–36 px` controls; `28 px` `#history-pills button` inside `<= 36 px` `#band-t1`).
> Implementations **MUST preserve `--touch-min: 48px` and the global `button, select { min-height: var(--touch-min); }` rule (`index.html:29,230-233`, pinned by `tests/ui/worldSettingsDom.test.ts:146`)** so coarse pointers and phone viewports inherit `48 px` automatically, applying compact sizes strictly inside the fine-pointer media query.

#### Breakpoint Migration Plan (`UX-3`)

- Live `@media (max-width: 899px)` (`index.html:1705`) migrates to **`@media (max-width: 768px)`**.
- Add a new **`@media (min-width: 769px) and (max-width: 1279px)`** Tablet tier.
- Retain live `@media (max-width: 600px)` (`index.html:1627`, stacking `.setting-card-header` in `#dialog-world-settings`) as a narrow-phone sub-query inside Tier 3.

#### Width × Pointer Matrix

| Tier & Viewport | Pointer | `#top-bar` | `#workspace-shell` Layout | `#band-t1` | `#scope-dock` (expanded) | Drawers / Sheets |
| :--- | :--- | :---: | :--- | :---: | :---: | :--- |
| **Desktop `>= 1600 px`** (ref `1920×1080`) | Fine | `44 px` | 4-col grid `248 \| 0 or 264 \| 1fr \| 296` | `<= 36 px` (`32 px` target) | `169 px ± 2 px` border-box | `#teacher-drawer` inline column (`264 px`) |
| **Desktop `>= 1600 px`** | Coarse | `48 px` | 4-col grid `248 \| 0 or 264 \| 1fr \| 296` | `<= 56 px` | `>= 169 px` (all buttons `>= 48 px`) | `#teacher-drawer` inline column (`264 px`) |
| **Mid-Desktop `1280–1599 px`** (ref `1280×720`) | Fine / Coarse | `44 px` / `48 px` | 3-col active `248 \| 0 \| 1fr \| 296` | `<= 36 px` / `<= 56 px` | `169 px ± 2 px` (fine) | `#teacher-drawer` fixed slide-over over `#panel-brushes` so **`#center-column >= 700 px`** |
| **Tablet `769–1279 px`** (ref `1024×768`) | Fine / Coarse | `44 px` / `48 px` | Full-width `#center-column` (`>= 95%`, target `100%`) | `<= 36 px` / `<= 56 px` | Standard collapsible dock | `#btn-toggle-left-sidebar` & `#btn-toggle-right-sidebar` visible; `#panel-brushes`, `#panel-params`, `#teacher-drawer` open as fixed slide-over overlay drawers with scrim backdrop (above canvas, below `<dialog>`) |
| **Phone `<= 768 px`** (ref `390×844`) | All | `48 px` | ID-specificity `display: flex; flex-direction: column`; `#sim-canvas` width **`>= 90%`** (`>= 351 px` at `390 px`, target `100%`, DPR `<= 2.0`) | Replaced by 1-line `#mobile-step-bar` | Collapsed by default; expanded 2-row `#scope-header` with `scrollWidth <= clientWidth` | `#mobile-tab-bar` (`56 px`, 5 tabs) opens bottom sheets (`max-height: 60vh; overflow-y: auto`) |

#### `#scope-dock` Desktop Border-Box Geometry (`169 px ± 2 px`)

`#scope-dock` expanded border-box height on desktop fine-pointer viewports (`1920×1080`) equals `169 px ± 2 px`:
- `1 px` `border-top` (`index.html:542`)
- `34 px` `#scope-header` (`padding: 2px 10px`, `26 px` selects/buttons inside fine-pointer override)
- `134 px` `#scope-body`
When `#btn-dock-band` (Band tab) is active, scope-only controls (`#btn-scope-yt`, `#btn-scope-xy`, `#btn-scope-ghost`, `#scope-avg-select`, `#scope-timediv-select`, `.scope-ctrl-label`) are hidden.

#### Desktop CSS Bug Fixes (`UX-1`)

1. **Global `[hidden]` enforcement:** add `[hidden] { display: none !important; }` so `#btn-edit-lesson` (`index.html:1874`) stays hidden in Student Mode (fixing override by `button { display: inline-flex; }` at `index.html:230-233`).
2. **`.layer-grid` overflow fix (`index.html:1084,2297`):** change `grid-template-columns: 1fr 1fr` to `repeat(2, minmax(0, 1fr))` with `min-width: 0` on `.layer-row` / label text so `#panel-params.scrollWidth <= #panel-params.clientWidth` (resolving live `+32 px` overflow: `326 > 295`).
3. **`#band-t1` height fix (`index.html:2109-2114`):** remove inline `style="min-height: 48px;"` from `#btn-undo` and `#btn-redo` and apply `@media (hover: hover) and (pointer: fine) and (min-width: 769px) { #history-pills button { min-height: 28px; height: 28px; } }` so `#band-t1` stays `<= 36 px` (`32 px` target) inside `safeRect.top = 48`, while coarse/phone viewports inherit `48 px` from `--touch-min`.

#### Phone Layout & Tab-Bar Migration (`<= 768 px`, `UX-3`)

1. **Root-cause `#workspace-shell` specificity fix:** `index.html:313-328` ID selector `#workspace-shell` (`1-0-0`) overrides `.app-main` (`0-1-0`, `index.html:1706`) and collapses `#sim-canvas` to `w = 0, x = 248` at `390×844`. Under `@media (max-width: 768px)`, `#workspace-shell` MUST override with ID specificity (`display: flex; flex-direction: column; padding-bottom: 56px`) and pull sidebars out of grid flow so `#sim-canvas` width is `>= 90%` (`>= 351 px` at `390 px`, `100%` target, DPR `<= 2.0`).
2. **Condensed `48 px` `#top-bar`:** show `#btn-play` (`Run`), `#btn-step` (`Step`), `#btn-reset` (`Reset`), `#experiment-select` (`>= 96 px` across all `CanvasDiffState` values), and `#btn-mobile-overflow` (`⋯`, opening `#mobile-overflow-menu` containing `Why this world?`, Teacher Mode, Share, Save/Load JSON, World Settings, Speed). Render `#canvas-diff-badge` as a compact non-overlapping pill/banner that never squeezes `#experiment-select` below `96 px`.
3. **1-Line Mobile Stepper (`#mobile-step-bar`):** replace the `907 px` `#step-scrubber-bar` pill row and `120 px` `#history-pills` over the canvas with `‹ 1/4 ›` (`#btn-mobile-step-prev`, `#mobile-step-label`, `#btn-mobile-step-next`, each `>= 48 × 48 px`). Undo/Redo move into the Brushes/Edit sheet or compact toolbar.
4. **Collapsible `#scope-dock`:** starts collapsed by default on `<= 768 px`. When expanded, `#scope-header` uses a 2-row layout with `scrollWidth <= clientWidth` (fixing live `831 px` overflow).
5. **Live-to-`v3.0` Mobile Tab Bar (`index.html:2415-2419,2730-2783`):**
   - Live markup has an unnamed `<nav class="mobile-tab-bar">` with 4 tabs (`#tab-brushes`, `#tab-params`, `#tab-layers`, `#tab-probes` `"Probes/Guide"`) and an inline `<script>` toggling `.mobile-open`.
   - `v3.0` (`UX-3`) adds **`id="mobile-tab-bar"`** (`height: 56px`), splits `"Probes/Guide"` into **`#tab-guide`** + **`#tab-probes`** (`"Probes"`) for 5 tabs (`Guide | Params | Layers | Probes | Brushes`), hides `#tab-brushes` **only** when `!session.unlockAllControls && session.uiProfile.visibleBrushes.length === 0` (`L02` Student Mode), moves tab wiring into `src/ui/app.ts`, retains `.mobile-open` on active sheet containers (`#mobile-guide-sheet`, `#panel-params`, `#panel-brushes`), enforces `overflow-y: auto; max-height: 60vh` on open sheets, renders callouts/predictions inside `#mobile-guide-sheet`, and anchors `#psu-electrode-popover` as an in-viewport bottom sheet.
6. **Strict Measurable Touch-Target Rule (Phone `<= 768 px` & Coarse Pointer):** for every visible, enabled, in-viewport interactive element matching `button, select, a[href], input:not([type="hidden"]), [role="button"], [tabindex="0"]` (excluding elements inside closed sheets/dialogs, `display: none`, `visibility: hidden`, or zero-area; checkboxes/radios/ranges measured via their interactive `<label>` / hit wrapper), **`getBoundingClientRect()` MUST satisfy `width >= 47.5 px` and `height >= 47.5 px`**. Invisible `::after`-only hitbox expansion is forbidden because it fails `getBoundingClientRect()`. Canvas probe handles independently enforce a `48 px` touch diameter via `getProbeHitRadiusSites(pps) = 24 / Math.max(1, pps)` (§5.2 Rule 5).

#### Responsive Implementation Status (`UX-3`)

`UX-3` implements the 3-tier responsive shell and visual gates with `0` diff lines in `src/sim/**`, `src/webgpu/**`, `src/ui/experiments.ts`, and `lessons/*.json`:

- **CSS/DOM (`index.html`):** `@media (max-width: 899px)` migrated to `<= 768 px` with `#workspace-shell` ID-specificity flex column (`padding-bottom: 56px`) so `#sim-canvas` fills `100%` (`390 px` at `390×844`, DPR clamped `<= 2.0`). Added `@media (min-width: 769px) and (max-width: 1599px)` scope-header wrapping, `@media (min-width: 769px) and (max-width: 1366px)` step-pill compaction, `@media (min-width: 769px) and (max-width: 1279px)` tablet fixed slide-over drawers (`--lw/--tw/--rw: 0px`; `769–1023 px` narrow-tablet `#btn-mobile-overflow`), the untouched existing AGPL `@media (pointer: coarse), (max-width: 768px)` block, the subsequent `@media (max-width: 768px), (pointer: coarse)` unconditional 48px touch-target override (including `.drawer-tab`, `#btn-close-drawer`, `.teacher-step-label-input`, `.toggle-row`, `.layer-row`, `.prediction-opt`, `input[type="range"]`), and `@media (max-width: 768px)` phone sheets.
- **New mobile DOM IDs (synced in `docs/generated/DOM-INDEX.md`):** `#btn-mobile-overflow`, `#mobile-overflow-menu`, `#mobile-menu-why-world`, `#mobile-menu-teacher`, `#mobile-menu-edit-lesson`, `#mobile-menu-world-settings`, `#mobile-menu-share`, `#mobile-menu-save-json`, `#mobile-menu-load-json`, `#mobile-menu-speed-select`, `#btn-mobile-undo`, `#btn-mobile-redo`, `#mobile-step-bar`, `#btn-mobile-step-prev`, `#mobile-step-label`, `#btn-mobile-step-next`, `#drawer-scrim`, `#mobile-guide-sheet`, `#mobile-guide-title`, `#btn-close-mobile-guide`, `#mobile-guide-body`, `#mobile-guide-prediction-slot`, `#mobile-tab-bar`, `#tab-guide`, `#tab-params`, `#tab-layers`, `#tab-probes`, `#tab-brushes`, and `#mobile-probes-locked-note`. The inline mobile `<script>` was removed; `#toggle-source` is wrapped in `<label class="toggle-row" for="toggle-source">`.
- **Responsive helpers (`src/ui/app.ts`):** Exported `MOBILE_BREAKPOINT_PX = 768`, `TABLET_MAX_PX = 1279`, `ResponsiveTier`, `MobileSheetTab`, `resolveResponsiveTier`, `clampCanvasDevicePixelRatio`, `syncMobileTabBar`, `toggleMobileSheet`, `toggleMobileOverflowMenu`, `syncMobileStepBar`, `syncMobileGuideSheet`, `applyMobileDefaultScopeCollapse`, and `toggleTabletDrawer`; wired `initApp()`, `resizeCanvas()` tier cleanup, `updateUI()`, tablet sidebar toggles, `#scope-dock` default collapse (`scopeUserToggled`), `#drawer-scrim` dismissal, mobile tabs/stepper/undo-redo/overflow menu, `Escape`, and backward-compatible mobile `syncPredictionPlacement`.
- **Touch arbitration (`src/ui/workspaceEvents.ts`):** 2-touch `PINCH` cancels uncommitted pen strokes via `cancelActiveStroke()` while restoring materials, pre-stroke `running`/`sceneDirtyForRebuild`, and zero undo entries; touch stamp and guided-lock Switch/PSU commits are deferred to `pointerup` (`< 4 px`, `< 300 ms`); interrupted `DRAG_PROBE` clears `activeProbeHandle`/`activePointerId` and persists/updates UI; 3rd+ touches are ignored; lifting one of two touches stays in `PINCH` until all pointers lift; single-touch probe drags use `getProbeHitRadiusSites(pps) = 24 / Math.max(1, pps)`.
- **Fold D zero-clipping:** `.layer-info` wraps to 2 lines (`white-space: normal; overflow-wrap: break-word; line-height: 1.15; font-size: 0.70rem`), `#band-t1`/`.step-pill` compact in `769–1366 px`, `#scope-header` wraps in `769–1599 px` and `<= 768 px` with `scrollWidth <= clientWidth + 1` across all 5 audit viewports while `1920×1080` keeps `34 px` `#scope-header` / `169 px` `#scope-dock`.

---

### 3.2 Teacher Drawer (`#teacher-drawer`)

- **Visibility:** shown iff `session.unlockAllControls === true && session.teacherDrawerOpen`. Entering Teacher Mode opens the `Steps` tab while `#material-editor-drawer` remains collapsed (`aria-expanded="false"`, `hidden`, `display: none`) until `#btn-edit-material` or the `Material` tab is clicked.
- **Desktop `>= 1600 px`:** inline `264 px` column between `#panel-brushes` and `#center-column` (sidebars never grow vertically).
- **Mid-Desktop `1280–1599 px`:** fixed slide-over overlay over `#panel-brushes` (not over `#center-column`), guaranteeing `#center-column` width stays `>= 700 px` at `1280 × 720`.
- **Tablet `769–1279 px`:** fixed slide-over overlay drawer with scrim backdrop.
- **Tabs (`[data-teacher-tab]`):** `material` (`#material-editor-drawer`), `lesson` (`#btn-open-author-dialog` → `#dialog-author-lesson`), and `steps` (step list, callouts, spotlight, `protectRects`).
- **Keyframe bar coupling:** `#teacher-keyframe-bar` (band `T2`, `y ∈ [46, 78]`) holds capture actions (`#btn-step-update`, `#btn-step-record`, `#btn-step-spotlight`, `#btn-step-add-callout`, `#btn-step-delete`).

---

### 3.3 Canvas HUD Safe-Frame Contract

#### 3.3.1 Fixed HUD Bands (CSS px relative to `#canvas-container`, `W × H`)

| Element | Band | Anchor | Size | `z-index` | Pointer Events |
| :--- | :---: | :--- | :--- | :---: | :--- |
| `#step-scrubber-bar` | `T1` `y ∈ [8, 40]` | `left: 12` | `max-width: W - 24 - 168 - 12` (desktop); replaced by `#mobile-step-bar` on `<= 768 px` | `30` | on pills only |
| `#history-pills` (`#btn-undo`, `#btn-redo`) | `T1` | `right: 12` | `<= 36 px` tall (fine) / `<= 56 px` (coarse) | `30` | on buttons only |
| `#teacher-keyframe-bar` | `T2` `y ∈ [46, 78]` (Teacher only) | `left: 12` | `max-width: W - 24` | `30` | on buttons only |
| `#status-bar` | `B` `y ∈ [H - 36, H - 8]` | `left: 12` | ellipsized hover telemetry | `30` | `none` |
| `#hud-right` (`#hud-zoom`, `#backend-badge`) | `B` | `right: 12` | `<= 336 × 28` | `30` | `#hud-zoom` click = Fit |
| `#toast` | `B` center | flex `1` | transient (`1800 ms`) | `30` | `none` |
| `#callout-layer` (`#guidance-banner`, `#callout-leaders-svg`, pins) | inside `safeRect` | per §3.3.3 | `220..360 px` wide | `20` | cards always; pins Teacher only |
| `#psu-electrode-popover` | inside `safeRect` | beside electrode (or bottom sheet on phone) | `240 × auto` (desktop) | `40` | always |

Band wrappers use `pointer-events: none`; only interactive controls use `pointer-events: auto`.

#### 3.3.2 Safe Rect & Fit Zoom (`src/ui/camera.ts:82-118`)

- `safeRect = { left: 12, top: T, right: max(left + 1, W - 12), bottom: max(top + 1, H - 44) }`, where `T = 86` when Teacher Drawer is open, else `T = 48`.
- `fitZoomForRect(nx, ny, safeRect) = clamp(0.94 · min(safeW / nx, safeH / ny), 4, 200)`.

#### 3.3.3 Callout Placement & `protectRects` Avoidance (`src/ui/storyboard.ts:195-215`)

1. If `cardPos` (`x, y ∈ [0, 1]`) is set, position at `safe.left + cardPos.x · (safeW - cardW)`, `safe.top + cardPos.y · (safeH - cardH)`, clamped inside `safeRect`.
2. Otherwise, score 12 candidate slots (`{left, center, right} × {top, 1/3, 2/3, bottom}` of `safeRect`, inset `8 px`):
   $$\text{score} = \sum_{r \in \mathcal{K}} \operatorname{area}(\text{card} \cap r) + 0.002 \cdot \lVert \text{leader} \rVert$$
   where $\mathcal{K}$ contains screen-space `protectRects` (shifted by resize offset and clipped to the grid), the spotlight rect, a `24 px` radius (`48 × 48 px` box) around every target pin (`src/ui/storyboard.ts:185-189`), and already placed cards. Lowest score wins.
3. Re-run placement for auto-placed cards after camera animation settles and on resize (never every frame).
4. In Teacher Mode, dropping a card over a protect rect shows `.callout-warn-tag` (`⚠ covers circuit`) without blocking the drop.
5. Leader lines in `#callout-leaders-svg` connect the nearest card border point to `gridToScreen(target.x + 0.5, target.y + 0.5)`.

---

## 4. Downstream Mechanical Visual Gates, `UX-1` Desktop Polish (`3A`) & Pinned-Test Contracts

### 4.1 `--audit-layout` CLI & Numeric Gate Contract (`scripts/cdp-visual-check.mjs`)

Desktop checks `1`–`8` are implemented by **`UX-1`**; tablet/phone checks `9`–`10`, `no-text-clipping`, and the CDP `mobile-touch-gestures` check are added by **`UX-3`** (implemented in `scripts/cdp-visual-check.mjs`).

- **CLI & Backward Compatibility:** add boolean `--audit-layout` (default `false`) to `parseArgs` (`scripts/cdp-visual-check.mjs:77`). **KEEP `--settle-ms` intact** (`tests/scripts/cdp-visual-check.test.ts:170,186,308` and header `L9`). `document.documentElement.dataset.appReady === '1'` is an **additional** readiness predicate in `waitForAppReady`, not a replacement for `--settle-ms`.
- **Output & Exit Code:** emit structured JSON `{ ok, viewports, checks: [{ id, viewport, pass, measured, limit }] }` and **exit `1`** if any check fails.
- **Viewports:** `UX-3` runs `AUDIT_LAYOUT_VIEWPORTS` across all `5` reference viewports: `1920×1080`, `1366×768`, `1280×720`, `1024×768`, and `390×844` (keeping `DEFAULT_VIEWPORTS` `1920×1080` + `390×844` and `--settle-ms` intact).

#### Required Numeric Checks

1. `app-ready`: `document.documentElement.dataset.appReady === '1'` after startup `applyLessonStep()` + `updateUI()`; `#boot-loading-overlay` is `[hidden]` once ready.
2. `no-visible-hidden`: `0` elements matching `[hidden]` have `getBoundingClientRect().width > 0 && height > 0` (including `#btn-edit-lesson` in Student Mode).
3. `no-sidebar-overflow` (`1920×1080`, `1280×720`): `#panel-params.scrollWidth <= #panel-params.clientWidth` and `#panel-brushes.scrollWidth <= #panel-brushes.clientWidth`.
4. `no-clipped-step-pills` (`1920×1080`): every visible `.step-pill` satisfies `scrollWidth <= clientWidth + 1`.
5. `band-t1-inside-safe-rect` (`1920×1080` fine pointer): `#band-t1` height `<= 36 px` (`32 px` target) inside `safeRect.top = 48`.
6. `scope-dock-geometry` (`1920×1080`): expanded `#scope-dock` border-box height `169 px ± 2 px` (`1 px` border + `34 px` header + `134 px` body); on Band tab (`#btn-dock-band`), `#btn-scope-yt`, `#btn-scope-xy`, `#btn-scope-ghost`, `#scope-avg-select`, `#scope-timediv-select`, and `.scope-ctrl-label` are hidden.
7. `top-bar-height-and-diff-states` (`1920×1080` & `390×844`): `#top-bar` height `44 px ± 1 px` (desktop fine) / `48 px ± 1 px` (phone `390×844`). Across all four `CanvasDiffState` values (`'pristine'`, `'edited'`, `'outdated'`, `'unknown'` — driven deterministically via `STORAGE_KEY` injection from a detached `about:blank` / `#e=` origin with matching hash, mismatched hash, and `v: 1` missing hash respectively): on `'pristine'`, `#canvas-diff-badge.hidden === true` and `#experiment-select` width `>= 96 px`; on all 3 visible states, pairwise `getBoundingClientRect()` non-overlap, full `#top-bar` containment, and `#experiment-select` width `>= 96 px`.
8. `mid-desktop-teacher-overlay` (`1280×720`, `UX-1`): opening `#teacher-drawer` keeps `#center-column` width `>= 700 px`.
9. `tablet-overlay-drawers` (`1024×768`, `UX-3`): `#center-column` width `>= 95%` of viewport, `#btn-toggle-left-sidebar` and `#btn-toggle-right-sidebar` visible, drawers open as fixed overlays.
10. `phone-layout-and-touch` (`390×844`, `UX-3`): `#sim-canvas` width `>= 0.90 * 390` (`>= 351 px`), `#mobile-tab-bar` height `56 px ± 1 px`, `#mobile-step-bar` visible with `scrollWidth <= clientWidth`, `#scope-dock` collapsed by default (and expanded `#scope-header.scrollWidth <= clientWidth`), open mobile sheet `overflow-y: auto` with `height <= 0.60 * 844`, and **`100%` of visible, enabled, in-viewport interactive controls have `getBoundingClientRect()` `width >= 47.5 px` and `height >= 47.5 px`**.
11. `no-text-clipping` (`UX-3` implemented): across the `5` audit viewports every visible `.layer-grid .layer-info` (including Teacher-unlocked all `10` layers), `.step-pill`, `#band-t1`, and `#scope-header` satisfies `scrollWidth <= clientWidth + 1`; `#top-bar` Check 7 measures every visible descendant `button, select` for overlap/containment/touch sizes and covers phone `pristine/edited/outdated/unknown` states.
12. `mobile-touch-gestures` (`390×844`, `f4-capacitor`, `UX-3` implemented): after a clean load, CDP `Input.dispatchTouchEvent` (explicit touch ids; `Emulation.setTouchEmulationEnabled`) drives a 2-finger pinch out (`dx` `60 -> 150`, release one finger, move the remaining finger, release) that scales `#hud-zoom` by `>= 1.4x` while `dataset.diffState` stays `'pristine'`, then after `#btn-fit-camera` a 1-finger touch drag from the native `v1` probe handle (`32.5, 20`) moves `probes.v1` by `> 1.5` sites with unchanged `#hud-zoom`, verified from `localStorage['electron-canvas:experiment-state:v2']`.

---

### 4.2 `UX-1` Desktop Polish Scope (`3A`) & Upstream Mutant Overlaps

1. **Boot Readiness & Desktop `--audit-layout`:** set `document.documentElement.dataset.appReady = '1'` at the end of `initApp()` after startup `applyLessonStep()` + `updateUI()`, add `#boot-loading-overlay` (`"Preparing GPU…"`, visible before ready and `[hidden]` once `dataset.appReady === '1'`), and add checks `1`–`8` to `scripts/cdp-visual-check.mjs`.
2. **AC PSU Badge Formatting & Off-Screen Vacuum Badges (`src/ui/overlay.ts:727`):** extract `formatAcFrequencyLabel` (`src/ui/app.ts:507`) into a leaf helper module (e.g., `src/ui/format.ts`, re-exported from `src/ui/app.ts`) so `src/ui/overlay.ts` never imports `src/ui/app.ts` (avoiding a circular import). Use it at `src/ui/overlay.ts:727` so `0.005 Hz` renders accurately on `L12` (`f10-rc-lowpass`, `stepIndex 1` / `step-2`, `src/ui/experiments.ts:2294`) and `L13` (`f11-rc-highpass`, `stepIndex 3` / `step-4`, `src/ui/experiments.ts:2559`), formatting AC badges with a space before `Hz` and updating `tests/ui/overlay.test.ts:528` (`⚡ PSU #2: 3.0V~ 0.25 Hz`) and `src/ui/overlay.ts` `@invariants` together. Suppress off-screen vacuum PSU badges (e.g. `L08` detail zoom) and clarify pad polarity vs. across-source slider wording.
3. **`LessonStep.shortLabel` (`<= 24` chars) across all 11 storyboards (`44` steps in `src/ui/experiments.ts`, extended with `L10` in `6C`):** update `src/ui/storyboard.ts:470` (`pill.textContent`) to render `step.shortLabel ?? step.label`, update `.step-pill` (`index.html:1204`) to `display: block; overflow: hidden; text-overflow: ellipsis;`, re-export `lessons/*.json` via `npm run export:lessons`, and update `src/ui/experiments.ts:10` `@invariants` and `tests/ui/lessons.test.ts:16,705`. Adding `shortLabel` intentionally changes `computePresetHash` (`src/ui/share.ts:736-755`), so previously saved edited snapshots of those 11 lessons show `Outdated copy` (intended `UI-1` behavior).
4. **Band-Profile `W_dep` Badge & Uniform-Bar Shading (`src/ui/bandProfile.ts`):** hide `W_dep` badge in `renderBandProfile` (`src/ui/bandProfile.ts:568-571`) when no semiconductor is in the profile (`L02` metal-only). For uniform-bar amber shading (`docs/KNOWN-INCONSISTENCIES.md:76`), the fallback `Math.abs(eTangEma) > DEPLETION_FIELD_THRESHOLD` (`src/ui/bandProfile.ts:273-274`, `DEBT-06`) is pinned by `tests/ui/bandProfile.test.ts:77-99` on uniform Silicon: gate **visual** amber shading in `renderBandProfile` (`src/ui/bandProfile.ts:445-450`) to profiles containing both P- and N-type samples (leaving `sampleBandProfile`, `DEBT-06`, and `bandProfile.test.ts:77-99` intact), OR amend `sampleBandProfile` + `bandProfile.test.ts:77-99` + `KNOWN-INCONSISTENCIES.md:76` together.
   - **Upstream `Mutation Regression` overlaps for `UX-1`:**
     - `src/ui/bandProfile.ts` → **`PHYS-2B`** (`docs/audits/PHYS-2B-mutants.json`: `P6` `L311`, `P7` `L208`)
     - `src/ui/experiments.ts` → **`6A-R`, `6B`, `6D`, `PHYS-1C`**
     - `src/ui/probes.ts` → **`6.0`, `6D`**
     - `src/ui/sessionController.ts` → **`6A-R`, `6B`, `6D`, `PHYS-3`**
5. **Scope Readout & Label Parity (`src/ui/probes.ts:1170,1218,1268-1299`, `src/ui/app.ts:22,3274-3280`):** display `Avg ${session.scopeAvgSteps} steps` on the scope canvas badge (matching `#scope-avg-select` labels `Light (64 steps)` / `Smooth (512 steps)` instead of frame-divided `Avg 16×` / `Avg 128×`, updating `src/ui/app.ts:22` `@invariants` if options change); align paused-at-`t=0` canvas readout (`-- V`, `probes.ts:1268`) with `#scope-legend` (`+0.00 V`); offset `Step N` event marker label (`probes.ts:1170`) away from the `+V_max` left-axis tick (`probes.ts:1218`).
6. **Guided-Lesson Left Chrome Policy (`UX-1`):** when `session.preset.steps?.length > 0 && !session.unlockAllControls` (guided storyboard lesson in Student Mode: `L01`–`L08`, `L10`, `L12`, `L13`), hide Grid Size and destructive `#btn-clear-canvas` (shown only in `sandbox-editor` or Teacher Mode), mount `#lesson-mission-card` (mission, Step 1 prediction card visible until answered/dismissed, guidance) at the top of `#panel-brushes`, hide the Brush Palette card **only** when `uiProfile.visibleBrushes.length === 0` (`L02`), and include non-vacuum cells in default `protectRects` callout avoidance.
7. **GPU Hover Telemetry Placeholder (`#status-bar`, `docs/KNOWN-INCONSISTENCIES.md:75`):** `UX-1` hid dead `φ = — V · |E| = — V/cell` placeholders via `stripGpuHoverPlaceholder`; `UX-2` closed the remaining gap with live `GpuHoverSampler` φ/|E| samples appended through `BrowserApp.updateHoverStatusBar(cell, doc, liveSample)` while preserving non-GPU `formatCellTelemetry`.

---

### 4.3 Pinned-Test Inventory (`UX-1` & `UX-3`)

| # | Test Pin | Assertion | Ruling |
| :-: | :--- | :--- | :--- |
| 1 | `tests/ui/app.test.ts:403-410` | `.app-main.left-collapsed`/`.right-collapsed` grid tracks & `.panel-card-body { overflow-y: auto; }` | **Preserve** |
| 2 | `tests/ui/app.test.ts:1150-1156` | `#btn-undo` & `#btn-redo` inline `min-height: 48px` | **Update in `UX-1`** when moving `48 px` to coarse/phone CSS |
| 3 | `tests/ui/app.test.ts:1278` | `#btn-clear-canvas` `min-height: 48px` | **Preserve** |
| 4 | `tests/ui/app.test.ts:1806-1809` | `#workspace-shell > #panel-brushes/#teacher-drawer/#center-column/#panel-params` desktop grid rules | **Preserve** desktop rules; override with ID specificity inside `@media (max-width: 768px)` |
| 5 | `tests/ui/app.test.ts:1996-2020` | `formatCellTelemetry` GPU placeholder text | **Preserve** (or update with `sessionController.ts:30,1408-1410` if changing `formatCellTelemetry`) |
| 6 | `tests/ui/appBoxPaint.test.ts:199-207` | `#btn-paint-pen` & `#btn-paint-box` `min-height: 48px` | **Preserve** |
| 7 | `tests/ui/worldSettingsDom.test.ts:136-147` | Global `button { min-height: var(--touch-min); }` | **Preserve** (anchors `2A` precedence clause) |
| 8 | `tests/ui/lessons.test.ts:16,705` | Header & assertion rejecting `shortLabel` on `L12`/`L13` | **Update in `UX-1`** alongside `src/ui/experiments.ts:10` |
| 9 | `tests/ui/overlay.test.ts:528` | `⚡ PSU #2: 3.0V~ 0.25 Hz` | **Updated in `UX-1`** to spaced `Hz` via leaf `formatAcFrequencyLabel` + `overlay.ts` `@invariants` |
| 10 | `tests/ui/bandProfile.test.ts:77-99` | Uniform Silicon bar `depletionSpans` fallback | **Preserve** by gating render-only in `renderBandProfile` (or amend with `KNOWN-INCONSISTENCIES.md:76`) |
| 11 | `tests/scripts/cdp-visual-check.test.ts:142-186,252,308` | `parseArgs` default shape, `--settle-ms` retained, `DEFAULT_VIEWPORTS`, header audit | **Preserve** `--settle-ms` and header; extend default shape tests for `--audit-layout` in `UX-1`/`UX-3` and `--audit-fallback` in `UX-4` |

---

### 4.4 Accessibility, Reduced Motion, Read-Only Fallback Explorer & CVD Contrast Audit (`UX-4`)

- **Read-Only `#webgpu-fallback` Curriculum Explorer (`src/ui/fallbackExplorer.ts`, `ADR-0021` zero-CPU-solver boundary):**
  - On any WebGPU startup failure (`!navigator.gpu`, `requestSimDevice` rejection, or null `canvas.getContext('webgpu')`), `renderWebGpuDiagnostic` hides `#boot-loading-overlay`, sets `document.documentElement.dataset.webgpuFallback = '1'` (**never** `dataset.appReady = '1'`), displays `#webgpu-fallback` as a fixed scrollable overlay (`overflow-y: auto`), keeps `.fallback-box` / `#webgpu-fallback-legal` free of nested `<div>` tags before the legal notice (`scripts/audit-release.mjs`), and mounts `<section id="fallback-explorer">` as a sibling after `.fallback-box`.
  - Initializes at `'f2-field-before-flow'` step `0` (ignoring `localStorage` and `#e=` URL hashes), clones fresh `Scene` objects via `preset.buildScene()`, applies cumulative `steps[0..activeStepIndex].cellPatches` via `applyPatchMaterials`, carries `sourceVoltage` and boolean `switchClosed` safely, renders a static y-up (`j = 0` bottom) 2D Canvas preview (`DPR` clamped to `[0.5, 2.0]`) with signed contact polarity, switch open/closed styling, ordinal probe overlays, and badge `"Static Circuit Preview (WebGPU required for live particle simulation)"`.
  - Sanitizes every callout `bodyHtml` through `sanitizeInlineHtml`; renders titles, guidance, and prediction cards (`textContent`-only) on every step and stepless preset whenever `preset.prediction` exists.
- **Progressive `<optgroup>` Pathways & Dismissible `#entry-banner`:**
  - Both `#experiment-select` and `#fallback-preset-select` group all `14` `STAGE1_EXPERIMENTS` presets into `5` ordered `<optgroup>` tiers (`Foundations`, `Passives & Fields`, `Semiconductors & Devices`, `Filters`, `Open Sandbox`), appending `Other Experiments` only for unlisted/custom preset IDs.
  - `#entry-banner` sits between `#canvas-diff-popover` and `#workspace-shell` (`<= 36 px` desktop fine pointer, `<= 104 px` wrapped phone with `>= 48 × 48 px` touch targets) and persists dismissal exclusively in dedicated `ENTRY_BANNER_DISMISSED_KEY = 'electron-canvas:entry-banner-dismissed:v1'` (leaving `STORAGE_KEY`, `LAST_PRESET_KEY`, and `createPreviewStoragePlugin` untouched; cross-channel sharing of this boolean onboarding flag across `/` and `/preview/` on the same origin is intentional). Always hidden when dismissed or `session.snapshotDetached === true`.
- **Reduced Motion, Polite `aria-live` & `#scope-avg-select` Polish:**
  - `ViewportCamera` stays pure (`0` DOM/`window` reads) with `setReducedMotion(enabled)` / `isReducedMotion()` and instant snap inside `animateToRect`; `src/ui/app.ts` binds `prefersReducedMotion(window)` and live `matchMedia('(prefers-reduced-motion: reduce)')` change events, paired with `@media (prefers-reduced-motion: reduce)` in `index.html`.
  - `#a11y-live-announcer` (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`, `.sr-only`) announces user-initiated step transitions (`formatStepAnnouncement`) and prediction selections (`formatPredictionAnnouncement`) only (never startup, preset switches, resets, or per-frame ticks); active `.step-pill` elements set `aria-current="step"`.
  - `#scope-avg-select` is widened from `100px` to `170px` (`769–1599 px`) and `180px` (`<= 768 px`) so verbatim `'Smooth (512 steps)'` renders unclipped across `1366×768`, `1280×720`, `1024×768`, and expanded `390×844` (`scope-avg-select-unclipped`).
- **Verified Two-Background WCAG 2.1 & Machado (2009) CVD Contrast Matrix (severity `1.0`):**
  - All `8` test-pinned probe hexes (`src/ui/probes.ts:74-76`) and all `4` 1D Band curve hexes (`src/ui/bandProfile.ts:550-620`) remain unchanged and exceed WCAG AA `>= 4.5:1` across Normal, Deuteranopia (D), Protanopia (P), and Tritanopia (T) against `#0B1020` and `#0F172A`:

| Channel / Layer | Hex | vs `#0B1020` | vs `#0F172A` | D vs `#0B1020` | P vs `#0B1020` | T vs `#0B1020` | Non-Color Encoding |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :--- |
| `V_1` | `#38bdf8` | `8.84:1` | `8.33:1` | `8.17:1` | `9.81:1` | `9.60:1` | Twin `+/-` leads, `V` unit, `probe.label` / `V_1` badge |
| `V_2` | `#34d399` | `9.85:1` | `9.29:1` | `9.26:1` | `10.61:1` | `10.01:1` | Twin `+/-` leads, `V` unit, `probe.label` / `V_2` badge |
| `V_3+` | `#818cf8` | `6.35:1` | `5.98:1` | `6.13:1` | `6.71:1` | `6.57:1` | Twin `+/-` leads, `V` unit, `probe.label` / `V_3` badge |
| `I_1` | `#fb7185` | `7.03:1` | `6.63:1` | `7.98:1` | `5.58:1` | `6.42:1` | Cross-section + sense arrow, `A` unit, `probe.label` / `I_1` |
| `I_2` | `#f59e0b` | `8.82:1` | `8.31:1` | `9.62:1` | `7.51:1` | `8.22:1` | Cross-section + sense arrow, `A` unit, `probe.label` / `I_2` |
| `I_3+` | `#f472b6` | `7.15:1` | `6.74:1` | `7.92:1` | `5.95:1` | `7.08:1` | Cross-section + sense arrow, `A` unit, `probe.label` / `I_3` |
| `T_1` | `#a855f7` | `4.78:1` | `4.51:1` | `4.91:1` | `4.81:1` | `5.04:1` | Dashed sampling box, `°` unit, `probe.label` / `T_1` |
| `T_2+` | `#eab308` | `9.87:1` | `9.31:1` | `10.46:1` | `8.91:1` | `9.74:1` | Dashed sampling box, `°` unit, `probe.label` / `T_2` |
| Band `E_C` | `#38bdf8` | `8.84:1` | `8.33:1` | `8.17:1` | `9.81:1` | `9.60:1` | Solid upper band line |
| Band `E_V` | `#fb7185` | `7.03:1` | `6.63:1` | `7.98:1` | `5.58:1` | `6.42:1` | Solid lower band line |
| Band `E_F` | `#fbbf24` | `11.34:1` | `10.69:1` | `12.09:1` | `10.17:1` | `10.53:1` | Dotted `[2, 3]` line |
| Band `-qφ(x)` | `#E2E8F0` | `15.36:1` | `14.48:1` | `15.37:1` | `15.28:1` | `15.40:1` | Dashed `[5, 4]` line |

  - **WGSL canvas layers (`src/webgpu/wgsl/renderShaders.ts`, non-text UI `>= 3.0:1` across all 4 profiles):** `Free e- #00E5FF` (`11.31–13.65`), `Hole #FB7185` (`5.58–7.98`), `E #FFD600` (`12.37–14.02`), `S #FF9100` (`6.90–9.31`), `J #34D399` (`9.26–10.61`), `Bz + #00D9BF` (`9.80–11.54`, `⊙` dot), `Bz - #D91ABF` (`3.40–5.05`, `⊗` cross), `V/rho + #F24026` (`3.45–5.99`) vs `- #2673F2` (`4.09–5.11`, $\Delta E_{76} = 108.8\text{–}133.9$), `Donor + #7CD4FD` (`10.79–12.29`) vs `Acceptor - #FD7C8F` (`6.18–8.55`, `⊕`/`⊖` glyphs at `zoomRel >= 2.5`).
  - **Tightest secondary multi-probe CVD pairs ($\Delta E_{76}$) & mandatory redundancy:** Deuteranopia `I_2`/`T_2+` (`3.0`), Deuteranopia `V_2`/`I_1` (`9.3`), Tritanopia `I_1`/`I_3+` (`9.0`), and Tritanopia `V_1`/`V_2` (`11.8`) are disambiguated by explicit `probe.label` & ordinal fallback badges (`V_1`/`I_1`/`T_1`), `#scope-legend` units (`V`, `A`, `°`), and distinct voltmeter/ammeter/thermometer geometries.

---

## 5. Pointer, Zoom & Keyboard Arbitration

### 5.1 Pointer Hit-Testing Priority (Live 6-Tier Order, `src/ui/workspaceEvents.ts:2,17`)

DOM overlay callouts sit above `#sim-canvas` and call `e.preventDefault(); e.stopPropagation()` before canvas arbitration. On the canvas stack, `PointerArbiter` evaluates strictly in order:

| Tier | Target / Signature | Gesture / Outcome | Gate |
| :-: | :--- | :--- | :--- |
| **1** | `activeTouches.size === 2`, middle button (`button === 1`), or `Space + left-drag` (`button === 0 && spaceHeld`) | `PINCH` (cancels active stroke & reverts) or `PAN` (consumes Space chord) | Always (wheel zooms about cursor, `passive: false`, cancels `animateToRect`) |
| **2** | Probe handle within `getProbeHitRadiusSites(pps) = 24 / Math.max(1, pps)` (`24 px` radius / `48 px` touch diameter) | `DRAG_PROBE` → `moveProbeHandle` | `session.allowProbes()` |
| **3** | `Switch` cell or PSU electrode (`ContactPlus` / `ContactMinus`) | `PRESS_PENDING` (`< 4 px` travel and `< 300 ms` on `pointerup` toggles switch or opens `#psu-electrode-popover` **without pausing** — pause-to-edit rule, `src/ui/sessionController.ts:1549`; `>= 4 px` travel demotes to `STROKE`) | Not Eraser / right-click |
| **4** | Guided-lesson brush lock (`session.allowBrushes().length === 0`, i.e. `L02` Student Mode) | Falls back to `PAN` | Brush-locked lessons |
| **5** | Active CAD tool (`pen \| box \| wire \| loop \| stamp`) | `STROKE` (right-click = Eraser; `Shift` = orthogonal lock / square box / wire elbow flip; never pans) | Brushes allowed |
| **6** | Eyedropper (`Alt + Left-click` or `KeyI + Left-click`) | `EYEDROPPER` (selects material brush under cell; never pans) | Brushes allowed |

### 5.2 Pointer State Machine (Two-Layer Architecture + `Rules 1–5`)

Canvas and callout pointer handling are split cleanly into two layers:

1. **DOM Overlay Layer (`src/ui/storyboard.ts:735-876`):**
   - `StoryboardUI.bindCardInteractions` (`storyboard.ts:735-836`): header `pointerdown` drags callout cards (`cardPos ∈ [0, 1]` normalized to `safeRect`); `.callout-resize-grip` (`↘`) drags width (`cardWidth ∈ [220, 360]`). Calls `e.preventDefault(); e.stopPropagation()` and attaches `window` `pointermove`/`pointerup` only when `session.unlockAllControls === true`.
   - `StoryboardUI.bindPinInteractions` (`storyboard.ts:838-876`): `🎯` target-pin `pointerdown` updates `targetCell = camera.screenToGrid().cell` with `e.preventDefault(); e.stopPropagation()` only when `session.unlockAllControls === true`.
2. **Canvas `PointerArbiter` (`src/ui/workspaceEvents.ts:42-49`):** strictly 7 `ArbiterMode` states:

```typescript
export type ArbiterMode =
  | 'IDLE'
  | 'PINCH'
  | 'PAN'
  | 'DRAG_PROBE'
  | 'PRESS_PENDING'
  | 'STROKE'
  | 'EYEDROPPER';
```

```mermaid
stateDiagram-v2
  [*] --> IDLE
  IDLE --> PINCH: second touch down
  IDLE --> PAN: middle down / Space+left / tier 4
  IDLE --> DRAG_PROBE: tier 2
  IDLE --> PRESS_PENDING: tier 3
  IDLE --> STROKE: tier 5
  IDLE --> EYEDROPPER: tier 6 (Alt or I)
  PRESS_PENDING --> IDLE: up, travel < 4px & < 300ms (toggle / popover)
  PRESS_PENDING --> STROKE: travel >= 4px (demote)
  STROKE --> PINCH: second touch (cancelStroke)
  STROKE --> IDLE: up (commit) / Esc or cancel (cancelStroke)
  DRAG_PROBE --> IDLE: up / cancel
  PAN --> IDLE: up / Space released
  PINCH --> IDLE: all touches up
  EYEDROPPER --> IDLE: up
```

**Retained Rules `1–5`:**
1. **One owner per gesture.** Exactly one `ArbiterMode` owns the captured `pointerId`. `Shift` and `Alt` never trigger `PAN` (`src/ui/workspaceEvents.ts:262`).
2. **`pointercancel` / `lostpointercapture`** act as `Esc`: active strokes revert via `session.cancelStroke()` without pushing an undo snapshot, drags keep their last valid position, and state returns to `IDLE`.
3. **Hover & Undo suppression.** Hover runs read-only cursor resolution (`resolveCanvasCursor`); `Ctrl/⌘ + Z` / `Ctrl/⌘ + Y` are suppressed while `mode === 'STROKE'` (`src/ui/app.ts:3310-3325`).
4. **Undo granularity.** Exactly one undo history entry per committed stroke.
5. **Hit radius.** `getProbeHitRadiusSites(pixelsPerSite) = 24 / Math.max(1, pixelsPerSite)` (`src/ui/workspaceEvents.ts:56-58`, `src/ui/sessionController.ts:154-156`) guarantees a `24 px` screen radius (`48 px` touch diameter) at every zoom.

### 5.3 Keyboard Map & Chord Arbitration

Global `keydown` ignores events while focus is in `input`, `textarea`, `select`, or `contentEditable`, or while any `dialog[open]` exists (`src/ui/app.ts:3288-3306`).

| Key / Chord | Action | Conflict Resolution |
| :--- | :--- | :--- |
| `Space` (tap) | Play / Pause | Fires on `keyup` only if no pointer gesture consumed the Space chord; ignores `e.repeat`; `keydown` sets `spaceHeld` and calls `preventDefault()` |
| `Space` + Left-drag | `PAN` | Consumes the Space chord (suppresses Play/Pause on release) |
| `Shift` + drag | Orthogonal lock / square box / wire elbow flip | Never pans |
| `Alt` + click, or hold `I` | Eyedropper | Never pans; `I` is primary trigger because Linux window managers intercept `Alt + drag` |
| `Esc` | Cancel stroke/drag (revert) → close `#psu-electrode-popover` → exit Eyedropper | Highest priority during active gesture |
| `Ctrl/⌘ + Z`, `Ctrl/⌘ + Shift + Z`, `Ctrl/⌘ + Y` | Undo / Redo | Suppressed while `mode === 'STROKE'` |
| `R`, `S` | Reset / single Step | `S` skipped while `pendingLessonPreparation` is active |
| `1`–`8` | Brush select (`metal`, `insulator`, `psu`, `switch`, `eraser`, `silicon`, `donor`, `acceptor`) | Unchanged |
| `B`, `W`, `L` | Pen↔Box toggle, Wire, Loop | Paint mode switching |
| `F` | Fit View (`fitToRect(scene, safeRect)`) | Fits inside `safeRect` |
| `[` / `]` or `←` / `→` | Previous / next storyboard step | Ignored when a probe handle has focus |
| `+` / `-` | Zoom `×1.25` / `÷1.25` about safe-rect center | Clamped to `[MIN_ZOOM, MAX_ZOOM]` |

---

## 6. Coordinate Transform Contract (`screenToGrid` / `gridToScreen`)

Verified verbatim against `src/ui/camera.ts:71-583`.

### 6.1 Conventions

- **Grid / world space** is continuous, measured in lattice sites, and **y-up**: cell `(i, j)` covers `[i, i + 1) × [j, j + 1)`. Row `j = 0` is at the bottom. Lattice nodes (`phi`, `rho`) sit at integer points `(i, j) ∈ [0, nx] × [0, ny]`.
- **Camera state:** `(centerX, centerY, zoom)`, where `zoom` is in **CSS px per lattice site**.
- **Canvas rect:** `(left, top, width, height)` from `canvas.getBoundingClientRect()` (CSS px), read once per event/frame. DPR is clamped to `d = Math.min(rawDpr || 1.0, 2.0)` (`MAX_DPR = 2.0`, `src/ui/camera.ts:73,214,234`).

### 6.2 Forward and Inverse Affine Maps (`src/ui/camera.ts:123-192,495-528`)

With canvas-local `u = clientX - rect.left` and `v = clientY - rect.top`:

$$
\begin{bmatrix}\text{clientX}\\ \text{clientY}\\ 1\end{bmatrix}
=
\begin{bmatrix} z & 0 & L + \tfrac{W}{2} - z\,c_x \\ 0 & -z & T + \tfrac{H}{2} + z\,c_y \\ 0 & 0 & 1 \end{bmatrix}
\begin{bmatrix}x\\ y\\ 1\end{bmatrix},
\qquad
M^{-1} = \begin{bmatrix} \tfrac{1}{z} & 0 & c_x - \tfrac{L + W/2}{z} \\ 0 & -\tfrac{1}{z} & c_y + \tfrac{T + H/2}{z} \\ 0 & 0 & 1 \end{bmatrix}
$$

- `screenToGrid` returns `{ world: { x, y }, cell: { i: clamp(floor(x), 0, nx - 1), j: clamp(floor(y), 0, ny - 1) }, node: { i: clamp(round(x), 0, nx), j: clamp(round(y), 0, ny) }, inBounds }`. Brushes, hover inspector, switch/PSU hit-tests, and ghost previews use **`cell`**.
- `gridToScreen(worldX, worldY, rect)` returns `{ x: rect.left + width * 0.5 + (worldX - centerX) * zoom, y: rect.top + height * 0.5 - (worldY - centerY) * zoom }`.
- Cell `(i, j)` maps to the CSS rectangle with top-left `gridToScreen(i, j + 1)` and size `z × z`.
- WebGPU NDC: `ndc_x = (2z / W)(x - centerX)`, `ndc_y = (2z / H)(y - centerY)`.

### 6.3 Pixel-Lock Rules

1. **Single snapshot per frame:** WebGPU render, `#overlay-canvas`, `#callout-layer`, probe badges, and `#status-bar` share the same `(centerX, centerY, zoom, left, top, width, height)` snapshot captured at frame start.
2. **No CSS transitions** on grid-anchored DOM positions (`left`, `top`, `transform`). Animate the camera instead; anchors re-project every frame.
3. `#callout-leaders-svg` uses CSS-pixel `viewBox = 0 0 W H` so leader strokes stay constant width across zoom levels.
4. Ghost brush previews draw from the exact `screenToGrid().cell` footprint used by `paintStroke`.
5. Round-trip invariant (`tests/ui/camera.test.ts`): `screenToGrid(gridToScreen(x, y)).world` matches `(x, y)` within `1e-9`.

### 6.4 Zoom Contract (`src/ui/camera.ts:71-72,258-297,558-583`)

- **Enforced absolute zoom clamp:** `MIN_ZOOM = 4`, `MAX_ZOOM = 200` CSS px/site (`src/ui/camera.ts:71-72,571`).
- **`zoomRel` is readout-only:** `camera.zoomRel(safeRect, sceneW, sceneH) = state.zoom / fitZoomForRect(sceneW, sceneH, safeRect)` (`src/ui/camera.ts:289-297`) is used for the `#hud-zoom` percentage readout (`src/ui/app.ts:3249-3250`) and preserving relative zoom in `resizeViewport` (`src/ui/camera.ts:258,263`); it is **not** independently clamped to `[1.0, 5.0]` or `[0.5, 5.0]`.
- **Zoom about cursor (`zoomAtScreenPoint`):** scales `zoom` within `[MIN_ZOOM, MAX_ZOOM]` while keeping the world coordinate under `(clientX, clientY)` stationary, clamping `(centerX, centerY)` to `[0, sceneW] × [0, sceneH]`.
- **Pan (`panByScreenDelta`):** shifts `centerX -= dxPx / zoom`, `centerY += dyPx / zoom`, clamped to `[0, sceneW] × [0, sceneH]`.

### 6.5 Safe-Rect Fitting, Step Animation & Resize Invariants

- `fitToRect(worldRect, safeRect)` (`src/ui/camera.ts:302-340`) cancels any active animation, sets `zoom = fitZoomForRect(rectW, rectH, safeRect)`, and aligns the world-rect center with `(safeRect.cx, safeRect.cy)`.
- `visibleGridRect(safeRect)` (`src/ui/camera.ts:345`) returns the world rect framed by `safeRect` for Teacher keyframe capture.
- `animateToRect` interpolates `(centerX, centerY, ln zoom)` with cubic-out easing; any user wheel/pinch/pan cancels it immediately.
- `resizeViewport` (`src/ui/camera.ts:245-277`) preserves `zoomRel` and keeps the world point under `(safeRect.cx, safeRect.cy)` stationary across sidebar toggles, Teacher Drawer slides, dock collapse, and window resize.

---

## Appendix A — Historical v2.2 Design Review, Phase 5A–5E Archive & Migration Changelog

> [!NOTE]
> Everything in Appendix A is **historical archive only** (pre-`v3.0`, superseded by `§§1–6` above). Every retired DOM ID, symbol spelling, retired CPU-engine file, and phantom state name removed from `§§1–6` is recorded exclusively here.

### A.1 `v2.2 -> v3.0` Section Disposition & Citation Map

| `v2.2` Section / External Citation | `v3.0` Disposition | Live Code / Test Citations |
| :--- | :--- | :--- |
| `v2.2 §0` (Pass 2 findings `P2-1`–`P2-14`) | Archived in **Appendix A.3** | Historical only |
| `v2.2 §1.1` (Phase 5 parity matrix) | Archived in **Appendix A.4**; replaced by **`v3.0 §1.1`** | `docs/generated/LESSON-INDEX.md:9-22` |
| `v2.2 §1.2` (selector preservation) | Retained & cleaned in **`v3.0 §1.2`** | Dead mockup IDs removed |
| `v2.2 §1.3` (Phase `UI-1` diff badge) | Retained & updated in **`v3.0 §1.3`** | `src/ui/app.ts:250` (`CanvasDiffState`) |
| `v2.2 §2.1` (buffer bloat proof) | Rebuilt for GPU-only in **`v3.0 §2.1`** | `docs/generated/WGSL-INDEX.md:10-24` |
| `v2.2 §2.2` (`§2.2.2`–`§2.2.4`) | Retained & updated in **`v3.0 §2.2`** | `§2.2.2` cited by `src/ui/sessionController.ts:170` |
| `v2.2 §2.3` (`LessonStep[]` & morphing) | Updated to 23 live fields in **`v3.0 §2.3`** | `src/ui/experiments.ts:85-120` |
| `v2.2 §3.1` (desktop-only budgets) | Replaced by 3-tier matrix in **`v3.0 §3.1`** | Decision `2A` + `UX-1`/`UX-3` |
| `v2.2 §3.2` (`#teacher-drawer`) | Extended (`1280–1599 px` overlay) in **`v3.0 §3.2`** | `src/ui/materialEditor.ts:7` |
| `v2.2 §3.3` (`§3.3.3` callouts & `protectRects`) | Retained in **`v3.0 §3.3`** | `§3.3.3` cited by `src/ui/storyboard.ts:196` |
| `v2.2 §4` (Phase `5A`–`5E` hook points) | Archived in **Appendix A.4**; **`v3.0 §4`** holds `--audit-layout`, `UX-1` `3A`, and pinned tests | `UX-1`, `UX-3` |
| `v2.2 §5.1`–`§5.3` | Updated to 6-tier priority & 2-layer split in **`v3.0 §5.1`–`§5.3`** | `§5.1`: `sessionController.ts:1549`, `app.test.ts:196`; `§5.2`: `workspaceEvents.ts:54,262`, `sessionController.ts:152`, `app.ts:3310`, `app.test.ts:349` |
| `v2.2 §6.1`–`§6.5` | Updated (`zoomRel` readout-only) in **`v3.0 §6.1`–`§6.5`** | `§6.2`/`§6.3`/`§6.5`: `camera.ts:80,121,171,243,328,507,520` |
| Pre-v2.0 `§4.2`, `§5.4`, `§5.5` citations | Historical pre-v2.0 section numbers (already absent in `v2.2`) | `tests/ui/app.test.ts:46,341,385`, `tests/ui/tooltips.test.ts:281` |

### A.2 Retired Token Changelog (Sole Record)

| Retired Token (Removed from `§§1–6`) | Reason / Replacement in `v3.0` |
| :--- | :--- |
| `#group-source-toggle` | Mockup-only ID; live `index.html:2249` uses unnamed `.toggle-row` around `#toggle-source`. |
| `#btn-close-world-settings` | Mockup-only ID; live `index.html:2438` uses `.btn-close-dialog`. |
| `#why-world-list` | Mockup-only ID; live `index.html:2431` uses `#liberties-list`. |
| `#btn-close-why-world` | Mockup-only ID; live `index.html:2429` uses `.btn-close-dialog`. |
| `#setting-coupling` | Retired `relaxCoupling` World Setting card deleted in `PHYS-3`. |
| `ensureMaterialEditorDom` | Stale casing; live symbol is `ensureMaterialEditorDOM` (`src/ui/materialEditor.ts:26`, wrapper `src/ui/app.ts:828`). |
| `ScopeRenderer` | Stale symbol name; live renderer is `renderOscilloscope` (`src/ui/probes.ts:708`). |
| `springK` | Stale property alias; live field is `bondStiffness` (`src/ui/materialEditor.ts:89`, `src/ui/experiments.ts:102`). |
| `src/sim/fields.ts` | Retired CPU Maxwell field module deleted under `ADR-0021`. |
| `src/sim/engine.ts` | Retired CPU stepping engine deleted under `ADR-0021`; setup lives in `src/sim/setupGrid.ts` & `src/sim/simState.ts`. |
| `couplePhiToE`, `CouplePhiToE` | Retired one-way longitudinal replenishment pass deleted in `PHYS-1B1`. |
| `pinPhi`, `phiPrev` | Retired `WGSL_FIELDS` buffers replaced by `electrodeDrive`, `electrodeState`, `stepState` in `PHYS-1B1`. |
| `SimulationEngine`, `cpuEngine`, `session.engine` | Retired CPU engine class/references deleted under `ADR-0021` (replaced by `SimState` and `WebGPUEngine`). |
| `DRAG_CALLOUT`, `DRAG_PIN`, `RESIZE_CALLOUT` | Phantom `PointerArbiter` states absent from `ArbiterMode` (`src/ui/workspaceEvents.ts:42-49`); handled in DOM layer `StoryboardUI.bindCardInteractions` & `bindPinInteractions` (`src/ui/storyboard.ts:735-876`). |

### A.3 Archived `v2.2 §0` Pass 2 Adversarial Findings (`P2-1`–`P2-14`, Historical)

Summary of pre-Phase-5 findings resolved during Phases `5A`–`5E`:
- `P2-1`: sidebars span full workspace height (`1036 px` at `1080 p`); only canvas subtracts `#scope-dock`.
- `P2-2`: Teacher material editor moved out of `#card-brushes` into `#teacher-drawer` (formerly inline via `ensureMaterialEditorDom`).
- `P2-3`: restored `#val-mat-valence-electrons`, `#val-mat-bond-slots`, `#val-mat-binding-energy` (range since widened to `[0, 25]`).
- `P2-4`: introduced HUD `safeRect` and `fitToScene` / `fitToRect` insets.
- `P2-5` / `P2-6`: reassigned `Shift` (orthogonal lock) and `Alt` / `I` (Eyedropper); deferred `Space` Play/Pause to `keyup`.
- `P2-7`: fixed probe hit radius in screen space (`24 / pps`).
- `P2-8`: unified brush/ghost/hit-test quantization on `screenToGrid().cell` (`floor`).
- `P2-9` / `P2-12`: fixed y-up resize anchors using `Math.trunc` for exact grow→shrink reversibility.
- `P2-10`: widened `MAX_ZOOM` from `120` to `200 px/site` (and later documented `zoomRel` as readout-only in `v3.0 §6.4`).
- `P2-11`: documented `I` key as primary Eyedropper trigger on Linux.
- `P2-13`: kept `#btn-edit-lesson` (`✏️ Edit Lesson`) hidden in Student Mode and `#material-editor-drawer` collapsed by default in Teacher Mode.
- `P2-14`: clipped shifted `protectRects` to grid bounds before screen projection.

### A.4 Archived `v2.2 §1.1` Parity Matrix & `v2.2 §4` Phase `5A`–`5E` Hook Points (Historical)

- **`v2.2 §1.1` (Phase 5 parity audit):** reconciled 27 pre-Phase-5 selector/feature gaps across top-bar toggles, transport speed options, lesson dropdown (`11`→`12` pre-`6D` lessons, now `14` in `v3.0 §1.1`), persistence modals, 10 `data-brush` buttons, paint tools, material editor (with legacy `springK` label), circuit params (including retired `#setting-coupling`), 10 visualization layers, 4 probe buttons, `#guidance-banner` / `#psu-electrode-popover`, and `#scope-dock` (then `0.5..10 t/div`, now `0.5..50 t/div`).
- **`v2.2 §4` (Phase `5A`–`5E` implementation hooks, all `DONE`):**
  - `5A`: single-row `44 px` `#top-bar`, 4-column `#workspace-shell`, pre-declared `#teacher-drawer`, `#history-pills` (`#btn-undo` / `#btn-redo`).
  - `5B`: `MAX_ZOOM = 200`, `fitToRect` / `animateToRect`, `PointerArbiter` in `src/ui/workspaceEvents.ts`, `wire`/`loop`/`stamp` modes in `src/ui/painter.ts`, `resizeSceneNonDestructive` (formerly creating `new SimulationEngine`), variable-grid `src/ui/share.ts`.
  - `5C`: `surfaceCharge` (`1 << 8`) and `currentDensity` (`1 << 9`) render layers, `fieldJ` bound in `vectorPipeline` (`3/8`), de-collided probe badges in `src/ui/overlay.ts`.
  - `5D`: `phi` bound at `@binding(7)` (`7/8`) in `src/webgpu/stages/thermostat.ts`, 32-sample band profile in `src/ui/bandProfile.ts`, `renderOscilloscope` (formerly called `ScopeRenderer`) Y-T/X-Y/ghost trace in `src/ui/probes.ts`.
  - `5E`: `applyLessonStep`, `morphSceneCells`, `#teacher-keyframe-bar`, draggable callouts and target pins in `src/ui/storyboard.ts`.
- **Legacy `v2.2 §2.1` snapshot note:** prior to `ADR-0021`, `v2.2 §2.1` listed `stageAdvanceE` buffers `phiPrev` and `pinPhi`, `pipelineCouplePhiToE`, CPU fallback reads of `session.engine`, and `src/sim/fields.ts` / `src/sim/engine.ts`. All were retired by `PHYS-1B1` and `GPU-ONLY-6` (`ADR-0021`); live GPU bindings appear in `v3.0 §2.1`.
- **Archived mockup verification (`docs/mockups/ui-v2-mockup.html#selftest`):** `70/70` synthetic assertions (historical `v2.2` reference only; replaced for the live app by `--audit-layout` in `v3.0 §4.1`).
