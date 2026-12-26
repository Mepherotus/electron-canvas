## Phase `PHYS-4`: Reverse-Bias PN Diode Depletion Visualization, Sublattice Band Filtering & Polarity UX

* **Phase ID:** `PHYS-4`
* **Status:** DONE
* **Release:** v2.1
* **Roadmap:** Reverse-bias PN diode depletion visualization, sublattice-filtered band profile, and polarity/breakdown UX
* **Depends On (Upstream):** `PHYS-3`, `6B`, `UX-1`, `7A`
* **Depended On By (Downstream):** `6C`, `8.1`, `SEC-1`, `PHYS-5`
* **Mutation Regression:** `6A-R`, `6B`, `6D`, `PHYS-1B2`, `PHYS-1C`, `PHYS-2B`, `PHYS-3`, `UX-1`
* **Functional Description:**
  * **Operator-approved scope (Option 1, locked 2026-12-25; closes `DEBT-16`):**
    * **Hard scope boundary (`0` simulation / HTML diffs):** keep `src/sim/`, `src/webgpu/stages/`, and `index.html` at **`0` diff lines**, and keep the `70×40` `buildF8DiodeScene` geometry (`20×7` semiconductor bar `[25, 45) × [23, 30)`, `Silicon: 100`, `Acceptor: 20`, `Donor: 20`, `Metal: 518`, `Contact: 63`, `ContactMinus: 63`) completely unchanged so `l08SteadyDc` (`mean(I_fwd) > 0.25 A`, measured `+0.2855 A`) and every `L01`–`L13` particle/field trajectory remain bit-identical.
    * **Root causes closed (`DEBT-16`):** real-engine calibration on `f8-pn-diode` (`1,600` warmup + `600` window across `+13 V .. -14 V`) proved physical carrier evacuation widens `13.4x` from `0 V` to `-6 V` (`W_phys(<50%) = 0.7 -> 4.3 -> 6.8 -> 9.4` cells at `0 -> -2 -> -4 -> -6 V`, matching 2D electrostatic junction scaling with `>97%` of reverse `dV` dropped across the junction and `|I_diode| <= 0.009 A` down to `-8 V`), while four visualization, measurement-stencil, and polarity-UX defects masked the widening in interactive use:
      1. **`Charge rho` voltage-gain dimming & Yee sub-step checkerboard (`src/webgpu/wgsl/renderShaders.ts`):** `fsGrid` multiplied `sampleConvolvedVoltage` by `renderParams.fieldGain = baseGain / max(1, |sourceVoltage|)^0.35` even in `voltageMapMode == 1u` (`'rho'`), dimming identical uncovered dopant space-charge density by `47%` at `-6 V` and `65%` at `-20 V`, while `sampleConvolvedVoltage` stepped `di, dj in [-R, R]` by `params.dx = 0.5` with `2*sigma = R` (`0.75`-cell `sigma` at default `R = 3`), leaving intra-cell nuclear checkerboard across neutral covalent Silicon. Decouple `Charge rho` from `renderParams.fieldGain` (`mapGain = select(renderParams.fieldGain, 1.0, isRhoMode)`, `scale = select(0.85, 2.5, isRhoMode)`) while preserving adaptive `fieldGain` in `'potential'` mode, and widen `sampleConvolvedVoltage` at Yee pitch `stepDist = params.dx` to `rTaps = R * max(1, round(1 / dx))` Yee steps (`capped at 16` with `stepK = 1` in `'rho'` mode so large `R` never aliases `1.0`-site nuclear or `stride = 2` dopant sublattices) with `3*sigma` window truncation `sigma = max(0.5 * f32(sub), f32(rTaps) / 3.0)`.
      2. **`vsNuclei` `Donor (+)` free-electron screening decimation (`src/webgpu/wgsl/renderShaders.ts`):** `vsNuclei` scanned `electrons[0..nElec)` with `strideE = max(1u, nElec / 64u)` (`strideE = 18` on `f8-pn-diode` where `nElec = 1,156` and only `~16` free electrons sit in the N-bar), skipping `94%` of N-bar free electrons so `18.7 / 20` neutral `Donor (+)` glyphs rendered at unscreened `alpha = 0.95` even at `0 V`. Use `strideE = select(1u, (nElec + 4095u) / 4096u, nElec > 4096u)` so every classroom preset (`nElec <= 4,096`) checks all free electrons (`3`-seed RTX uncovered `Donor (+)` count out of `20`: `0.0` at `+13 V`, `0.3` at `0 V`, `0.7` at `-2 V`, `4.3` at `-4 V`, `9.0` at `-6 V`, `11.0` at `-8 V`).
      3. **`sampleBandProfile` `stride = 2` dopant-sublattice ripple aliasing (`src/ui/bandProfile.ts`):** raw `32`-point `eTangential` (`0.71`-cell spacing along `V_diode`) resolved alternating `±0.22 V/cell` zero-mean local electric-field ripples around individual `stride = 2` dopant ions, crossing `-0.08 V/cell` in neutral bulk (`W_dep(0 V) = 7.05` cells across `4.0` fragmented spans vs physical `0.7` cells, and `W_dep(+13 V) = 3.31` cells under forward bias). Apply a semiconductor-clamped, orientation-invariant `2.0`-site spatial tent low-pass filter (`BAND_FIELD_FILTER_RADIUS_CELLS = 2.0`) to `eTangential` strictly across `isSemiconductorMaterial` samples prior to depletion classification (`3`-seed RTX fresh-start `W_dep`: `0.00 (+13 V) -> 3.06 (0 V) -> 9.66 (-2 V) -> 13.21 (-4 V) -> 16.94 (-6 V)` cells; sequential `L08` storyboard `Step 0: 4.49`, `Step 1: 2.60`, `Step 2 (+13 V): 0.00`, `Step 3 (-6 V): 14.67` cells, `W_dep(3) / W_dep(0) = 3.26 >= 1.6`, `W_dep(3) / max(1.0, W_dep(2)) = 14.67 >= 1.6`).
      4. **Polarity / slider desync, Step-4 flip inversion & Student-Mode pre-Zener `voltageRange` (`src/ui/sessionController.ts`, `src/ui/app.ts`, `src/ui/experiments.ts`, `src/ui/share.ts`, `src/ui/lessonExport.ts`, `lessons/f8-pn-diode.json`):**
         * Add optional `voltageRange?: { readonly min: number; readonly max: number }` to `ExperimentUIProfile`, set `voltageRange: { min: -8, max: 15 }` on `f8-pn-diode.uiProfile` (keeping the Student-Mode `#slider-voltage` inside the blocking reverse-depletion regime `|I_diode| < 0.01 A` and avoiding field-assisted Zener breakdown `|E_junc| > 1.35 V/cell` at `<= -10 V`, while preserving full `[-20, 20]` in static `index.html`, when Teacher Unlock `session.unlockAllControls` is active, and on direct per-pad `#psu-electrode-popover` overrides), and propagate `voltageRange` through `SerializedUIProfileOverride`, `validateSerializedExperimentState` (`-20 <= min < max <= 20`), `exportLessonPresetToJson`, and `SimulationSession` round-trip serialization.
         * Keep `flipPolarity()` `pristine` under `getCanvasDivergence(session)` (`structural === []`), map `#slider-voltage` and `#val-voltage` through preset-canonical signed circuit voltage `session.getSignedSourceVoltage()` (`+` = forward bias, `-` = reverse bias regardless of whether contacts were flipped via `#btn-flip-polarity`), clamp out-of-range post-flip or Teacher->Student re-lock voltages into `session.getEffectiveVoltageRange()`, and restore canonical contact-pad orientation on unedited pads inside `SimulationSession.applyLessonStep` so `L08` Step 3 (`+13 V`) -> `Flip Polarity` -> Step 4 (`-6 V`) lands on true `-6 V` reverse bias (`V_diode = +5.84 V`, `W_dep = 17.03` cells) instead of `+6 V` forward conduction.
         * Update `f8-pn-diode.guidance` (retaining `'⚡ PSU'`) and `steps[3].callouts[0].bodyHtml` to guide sweeping `#slider-voltage` across `+13 V .. -8 V`, observing simultaneous `Charge rho` + `Band` (`W_dep`) widening, and noting Zener breakdown beyond `-8 V` in Teacher Unlock (`🔓 Teacher`), without altering any `steps[0..3]` structural field (`label`, `shortLabel`, `cameraRect`, `spotlightRect`, `sourceVoltage`, `warmupSteps`, `layers`, `voltageMapMode`, `activeDockTab`, `scopeMode`, `showPrediction`).
* **Architectural / Design Description:**
  * **1. WGSL Render Shaders (`src/webgpu/wgsl/renderShaders.ts`, `0` struct layout or binding count changes; stays at `4/8` storage buffers):**
    * **`sampleConvolvedVoltage(p: vec2<f32>) -> f32` (`WGSL_RENDER_GRID`):** DO NOT change `stepDist = params.dx` to `1.0` (on `dx = 0.5`, lattice nuclei sit on odd-odd Yee nodes `(2i+1, 2j+1)` while valence/free electron clouds spread onto surrounding even Yee nodes, so `stepDist = 1.0` stroboscopically aliases nuclear spikes!). Keep `R <= 0` early return `sampleRawVoltageSource(p)` intact, and replace the kernel setup/loop header verbatim (`D2`):
      ```wgsl
        let sub = max(1, i32(round(1.0 / params.dx)));
        let isRho = renderParams.voltageMapMode == 1u;
        let rTaps = select(R * sub, min(R * sub, 16), isRho);
        let stepK = select(max(1, (rTaps + 11) / 12), 1, isRho);
        let sigma = max(0.5 * f32(sub), f32(rTaps) / 3.0);
        let inv2Sigma2 = 1.0 / (2.0 * sigma * sigma);
        let stepDist = params.dx;
        let maxX = f32(params.sceneW);
        let maxY = f32(params.sceneH);
        var sumVal: f32 = 0.0;
        var sumW: f32 = 0.0;
        for (var dj: i32 = -rTaps; dj <= rTaps; dj = dj + stepK) {
          for (var di: i32 = -rTaps; di <= rTaps; di = di + stepK) {
      ```
      At default `R = 3, dx = 0.5` (`sub = 2`), `rTaps = 6` (`13×13 = 169` taps), `stepK = 1`, `sigma = 2.0` Yee steps (`1.0` lattice cell, `3*sigma = 3.0` lattice cells), attenuating a periodic neutral Yee checkerboard (`+16` at odd-odd nodes, `-4` accumulated onto each of 4 adjacent nodes) from `spreadR = 19` RGB counts down to `2` on headless Dawn. Render-pass tap budget (`169` taps at default `R = 3`, capped at `33×33 = 1,089` taps in `'rho'` mode for manual `R >= 8` and `<= 25×25 = 625` taps in `'potential'` mode, `0` per-step compute cost) is an accepted trade-off so `'rho'` mode never aliases nuclear/dopant sublattices (mobile render/layout audit belongs to `UX-3`).
    * **`fsGrid` voltage/charge overlay (`WGSL_RENDER_GRID`):** replace the `((flags >> 6u) & 1u) == 1u` gain lines verbatim (`D1`):
      ```wgsl
        if (((flags >> 6u) & 1u) == 1u) {
          let isRhoMode = renderParams.voltageMapMode == 1u;
          let mapGain = select(renderParams.fieldGain, 1.0, isRhoMode);
          let vVal = sampleConvolvedVoltage(vec2<f32>(wx, wy)) * mapGain;
          let scale = select(0.85, 2.5, isRhoMode);
          let t = tanh(abs(vVal) * scale);
      ```
      Leave `PHYS-1B2` snippets `P3`, `P4`, `P5` (`sVec`, `visualMag`, `vecVal`) completely untouched.
    * **`vsNuclei` `Donor (+)` free-electron scan (`WGSL_RENDER_PARTICLES`):** replace the `strideE` loop header verbatim (`D3`):
      ```wgsl
          let nElec = params.electronCount;
          let strideE = select(1u, (nElec + 4095u) / 4096u, nElec > 4096u);
          for (var ei: u32 = 0u; ei < nElec; ei = ei + strideE) {
      ```
    * **Sibling `UX-2` interface consideration (`src/webgpu/wgsl/renderShaders.ts`):** `UX-2` (`READY`, `v2.1` sibling) will later cap `matCode == 0` vacuum voltage-map blend opacity on the `mix(color, ..., t * 0.72)` lines below `let t = tanh(abs(vVal) * scale);` and adjust `vsNuclei` dopant `alpha` / `radius`. `D1` and `D3` deliberately exclude `mix(..., t * 0.72)`, `alpha = select(...)`, and `radius = ...` so `PHYS-4` and `UX-2` stay snippet-disjoint. **Firewall rule:** `UX-2` is a sibling (not a 1-hop downstream dependent of `PHYS-4`; only `6C` and `8.1` are 1-hop downstreams), so the Worker MUST NOT run `ladder note UX-2` (`complete_worker`'s `ladder-firewall` rejects notes on non-1-hop phases).
  * **2. Sublattice-Filtered `sampleBandProfile` (`src/ui/bandProfile.ts`):**
    * Export `export const BAND_FIELD_FILTER_RADIUS_CELLS = 2.0;` (`D4a`).
    * Add helper `filterSemiconductorTangentialField(samples: readonly BandProfileSample[], stepCells: number): Float64Array`:
      * For non-semiconductor samples (`!isSemiconductorMaterial(center.matCode)`), return `center.eTangential` unchanged.
      * For semiconductor samples, initialize `weightedSum = center.eTangential`, `weightSum = 1.0`, and iterate `for (let m = 1; m * safeStep < BAND_FIELD_FILTER_RADIUS_CELLS; m++)` (`safeStep = stepCells > 0 ? stepCells : 1`, `w = 1.0 - (m * safeStep) / BAND_FIELD_FILTER_RADIUS_CELLS`), checking neighbor semiconductor membership verbatim (`D4b`):
        ```ts
              const leftSemi = left !== undefined && isSemiconductorMaterial(left.matCode);
              const rightSemi = right !== undefined && isSemiconductorMaterial(right.matCode);
        ```
        When `leftSemi && rightSemi`, accumulate `weightedSum += w * (left.eTangential + right.eTangential); weightSum += 2.0 * w;` (commutative IEEE-754 pair sum guarantees **`0`-ULP exact `W_dep(P -> N) === W_dep(N -> P)` reversal symmetry** under `k <-> 31 - k`!); when only one side is semiconductor, accumulate that side alone (`0` Metal-contact edge bleed).
    * Keep `sample.eTangential = eTangEma` unmutated on each `BandProfileSample`. Compute `stepCells = segmentLength / Math.max(1, BAND_PROFILE_SAMPLE_COUNT - 1)` and `filteredETang = filterSemiconductorTangentialField(samples, stepCells)` before `pCnt`/`nCnt` classification:
      * When `pCnt > 0 && nCnt > 0`: keep `const pnSign = nSumT / nCnt >= pSumT / pCnt ? 1 : -1;` **verbatim** (`PHYS-2B:P6`) and set `sample.isDepleted = isSemiconductorMaterial(sample.matCode) && pnSign * filteredETang[k]! < -DEPLETION_FIELD_THRESHOLD;`.
      * Else (`!(pCnt > 0 && nCnt > 0)`): set `sample.isDepleted = isSemiconductorMaterial(sample.matCode) && Math.abs(filteredETang[k]!) > DEPLETION_FIELD_THRESHOLD;` (preserves `tests/ui/bandProfile.test.ts` `[12, 19]` uniform-Silicon span pin while suppressing sublattice ripples on `L07` neutral single-dopant bars).
    * Keep `kFermi` (`PHYS-2B:P7`) and `renderBandProfile` (`UX-1:X4`) untouched.
  * **3. Polarity State, Step Restoration & `voltageRange` Schema (`src/ui/sessionController.ts`, `src/ui/app.ts`, `src/ui/experiments.ts`, `src/ui/share.ts`, `src/ui/lessonExport.ts`):**
    * **`src/ui/experiments.ts`:** add `readonly voltageRange?: { readonly min: number; readonly max: number };` to `ExperimentUIProfile`; set `voltageRange: { min: -8, max: 15 }` on `f8-pn-diode.uiProfile`; update `f8-pn-diode.guidance` (preserving `'⚡ PSU'`) and `steps[3].callouts[0].bodyHtml` to explain sweeping Voltage from `+13 V` to `-8 V`, viewing `Charge rho` alongside the `Band` dock (`W_dep`), and unlocking Teacher Mode (`🔓 Teacher`) beyond `-8 V` to observe Zener breakdown.
    * **`src/ui/share.ts` & `src/ui/lessonExport.ts`:** add `voltageRange?: { min: number; max: number };` to `SerializedUIProfileOverride`; in `validateSerializedExperimentState`, when `prof.voltageRange !== undefined`, reject non-objects/arrays and validate `{ min, max }` verbatim (`D7`):
      ```ts
            if (
              typeof min !== 'number' ||
              typeof max !== 'number' ||
              !Number.isFinite(min) ||
              !Number.isFinite(max) ||
              min < -20 ||
              max > 20 ||
              min >= max
            ) {
              return null;
            }
      ```
      In `exportLessonPresetToJson`, include `voltageRange: { min: prof.voltageRange.min, max: prof.voltageRange.max }` on `state.uiProfile` only when `prof.voltageRange !== undefined` (so only `lessons/f8-pn-diode.json` changes when `npm run export:lessons` runs).
    * **`src/ui/sessionController.ts`:**
      * Propagate `voltageRange` in `getEffectiveUIProfile()`, `toSerializedState()`, and `fromSerializedState()`.
      * Export `hasInvertedBaselineContacts(curMats: Uint8Array, baseMats: Uint8Array): boolean`: returns `true` iff `curMats.length === baseMats.length`, baseline has `>= 1` `ContactPlus`/`ContactMinus` site, every baseline `ContactPlus` holds `ContactMinus`, every baseline `ContactMinus` holds `ContactPlus`, and zero non-baseline cells hold `ContactPlus` or `ContactMinus` (tolerates student semiconductor/metal edits outside the pads while leaving custom-painted PSU pads untouched).
      * Add `SimulationSession` methods:
        * `isContactPolarityFlipped(stepIndex: number | null = this.appliedStepIndex): boolean` -> `hasInvertedBaselineContacts(this.scene.materials, getStepBaseline(this.preset, stepIndex).scene.materials)`.
        * `getEffectiveVoltageRange(): { min: number; max: number }` -> `{ min: -20, max: 20 }` when `this.unlockAllControls` or `!this.getEffectiveUIProfile().voltageRange`, else `{ min: Math.max(-20, Math.min(20, vr.min)), max: Math.max(min, Math.min(20, vr.max)) }`.
        * `getSignedSourceVoltage(): number` -> `(this.isContactPolarityFlipped() ? -this.scene.source.voltage : this.scene.source.voltage)` with `-0` normalized to `0`.
        * `private restoreCanonicalContactPolarity(stepIdx: number, opts?: { gpuEngine?: WebGPUEngine | null; structuralMaterialChange?: boolean }): boolean`: if `!hasInvertedBaselineContacts(this.scene.materials, getStepBaseline(this.preset, stepIdx).scene.materials)` return `false`; otherwise swap `ContactPlus <-> ContactMinus` in `this.scene.materials` in-place (without pushing to `this.history`), negate non-gate `cfg.dcVoltage` (`-0 -> 0`) and shift AC `cfg.phase` by `+Math.PI` mod `2 * Math.PI`, increment `this.sceneVersion++`, call `refreshElectrodes(this.state, false)`, and when `!opts?.structuralMaterialChange` call `opts?.gpuEngine?.updateSiteMaterials?.(this.scene.materials)` (use `?.` so partial mock `gpuEngine` objects in unit tests never throw!).
      * In `SimulationSession.applyLessonStep`, right after Step 3 (`morphSceneCells`) and before `step.electrodeOverrides` / `step.sourceVoltage`, invoke verbatim (`D5`):
        ```ts
            const restoredPolarity = this.restoreCanonicalContactPolarity(idx, {
              gpuEngine: options?.gpuEngine,
              structuralMaterialChange,
            });
        ```
        And right after Step 5 (`electrodeOverrides`), if `restoredPolarity && !structuralMaterialChange && options?.gpuEngine`, push `effectiveV = computeEffectivePSUVoltage(this.state, this.scene.source.voltage)` via `options.gpuEngine.setSource?.(effectiveV, this.scene.source.on)`, `options.gpuEngine.uploadPhi?.(this.state.grid.phi, true)`, and `options.gpuEngine.updatePumpContacts?.(this.state.pump)`.
      * In `updateActiveStepFromView` and `recordStepFromView`, save `step.sourceVoltage = this.getSignedSourceVoltage();`. In `applyElectrodeConfigPatch`, write `const displayV = session.getSignedSourceVoltage();` to `feedback.voltageVal` and `feedback.voltageSlider` (equals `effectiveV` whenever unflipped, preserving `tests/ui/app.test.ts`; per-electrode `#psu-electrode-popover` remains an advanced direct-pad override exempt from `#slider-voltage` `voltageRange`).
    * **`src/ui/app.ts`:**
      * Export all three voltage-slider helpers with exact signatures and bodies (containing verbatim `D6` inside `applyVoltageSliderInput`):
        ```ts
        export function syncVoltageSliderBounds(
          session: SimulationSession,
          doc?: ToastDocument | { getElementById(id: string): unknown } | null,
        ): { min: number; max: number; displayVoltage: number; flipped: boolean } {
          const range = session.getEffectiveVoltageRange();
          const flipped = session.isContactPolarityFlipped();
          const displayVoltage = session.getSignedSourceVoltage();
          const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
          if (targetDoc) {
            const slider = targetDoc.getElementById('slider-voltage') as {
              min: string;
              max: string;
              value: string;
            } | null;
            const valEl = targetDoc.getElementById('val-voltage') as {
              textContent: string | null;
            } | null;
            const flipBtn = targetDoc.getElementById('btn-flip-polarity') as {
              setAttribute?(name: string, value: string): void;
            } | null;
            if (slider) {
              slider.min = String(range.min);
              slider.max = String(range.max);
              slider.value = String(displayVoltage);
            }
            if (valEl) {
              valEl.textContent = `${displayVoltage.toFixed(1)} V`;
            }
            flipBtn?.setAttribute?.('aria-pressed', flipped ? 'true' : 'false');
          }
          return { min: range.min, max: range.max, displayVoltage, flipped };
        }

        export function applyVoltageSliderInput(
          session: SimulationSession,
          requestedDisplayVolts: number,
          opts?: {
            voltageSlider?: { value: string } | null;
            voltageVal?: { textContent: string | null } | null;
          },
        ): { displayVoltage: number; rawSourceVoltage: number; clamped: boolean } {
          const range = session.getEffectiveVoltageRange();
          const cleanReq = Number.isFinite(requestedDisplayVolts) ? requestedDisplayVolts : 0;
          const clampedDisplay = Math.max(range.min, Math.min(range.max, cleanReq));
          const clamped = clampedDisplay !== cleanReq;
          const normalizedDisplay = Object.is(clampedDisplay, -0) ? 0 : clampedDisplay;
          const rawSourceVoltage = session.isContactPolarityFlipped()
            ? (Object.is(-normalizedDisplay, -0) ? 0 : -normalizedDisplay)
            : normalizedDisplay;
          session.setSourceVoltage(rawSourceVoltage);
          if (opts?.voltageSlider) {
            opts.voltageSlider.value = String(normalizedDisplay);
          }
          if (opts?.voltageVal) {
            opts.voltageVal.textContent = `${normalizedDisplay.toFixed(1)} V`;
          }
          return { displayVoltage: normalizedDisplay, rawSourceVoltage, clamped };
        }

        export function clampSessionVoltageToEffectiveRange(
          session: SimulationSession,
          opts?: {
            voltageSlider?: { value: string } | null;
            voltageVal?: { textContent: string | null } | null;
          },
        ): { displayVoltage: number; rawSourceVoltage: number; clamped: boolean } {
          const signedV = session.getSignedSourceVoltage();
          const range = session.getEffectiveVoltageRange();
          if (signedV < range.min || signedV > range.max) {
            return applyVoltageSliderInput(session, signedV, opts);
          }
          return {
            displayVoltage: signedV,
            rawSourceVoltage: session.scene.source.voltage,
            clamped: false,
          };
        }
        ```
      * Note: `syncVoltageSliderBounds` reflects `session.getSignedSourceVoltage()` without mutating `session.scene.source.voltage` (so direct `#psu-electrode-popover` overrides display their true `#val-voltage` while `#slider-voltage` reflects `[min, max]`), whereas `applyVoltageSliderInput` and `clampSessionVoltageToEffectiveRange` enforce `getEffectiveVoltageRange()` and call `session.setSourceVoltage(rawSourceVoltage)`.
      * Call `syncVoltageSliderBounds(session, document)` in `updateUI()` (replacing raw `voltageSlider.value = session.scene.source.voltage.toString()`).
      * Wire `#slider-voltage` `'input'` to `applyVoltageSliderInput(session, parseFloat(voltageSlider.value), { voltageSlider, voltageVal })` + `syncGpuParams()`.
      * In `#btn-flip-polarity` `'click'`, after `session.flipPolarity()` returns `true`, call `clampSessionVoltageToEffectiveRange(session, { voltageSlider, voltageVal })` (so flipping `+13 V` on `L08` Student Mode lands at `-8.0 V` pre-Zener reverse bias instead of `-13.0 V` breakdown, while Teacher Mode `[-20, 20]` flips `+13.0 V -> -13.0 V` unclipped) before `gpuEngine.updateSiteMaterials`, `pushGpuElectrodeState(true)`, `persistSession`, and `updateUI()`.
      * In `#btn-teacher-toggle` `'click'`, when re-locking to Student Mode (`!session.unlockAllControls`), call `if (clampSessionVoltageToEffectiveRange(session, { voltageSlider, voltageVal }).clamped) { syncGpuParams(); }` before `updateUI()`.
      * Preserve every `UX-1:X6` snippet (`syncGuidedDesktopChrome`) and `tests/ui/app.test.ts` source-text / ordering invariant untouched.
  * **4. Pre-Authored `docs/audits/PHYS-4-mutants.json` (`D1`–`D7`, `8` mutants):**
    * Pre-authored on disk by Elephant (committed before `dispatch_worker` and verified tracked via `git ls-files --error-unmatch docs/audits/PHYS-4-mutants.json`), verified `0 INVALID` against both `--reference` and a disposable PoC patched repository (`84/84` mutants `OK` across `PHYS-4`'s `8` mutants + all `76` mutants in the `8` `Mutation Regression` specs via `scripts/mutation-precheck.mjs`).
    * **`D6` target-test hygiene:** `tests/ui/app.test.ts` reads `src/ui/app.ts` from disk (`target_test_reads_source`), so `D6` targets a new dedicated behavioral test file `tests/ui/phys4-polarity.test.ts` that MUST NEVER call `readFile` or `readFileSync`.
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase PHYS-4, including every `[Handoff Note]`) and implement **Phase PHYS-4: Reverse-Bias PN Diode Depletion Visualization, Sublattice Band Filtering & Polarity UX** (closing `DEBT-16`).

  Hard boundaries:
  - **`0` diff lines** in `src/sim/`, `src/webgpu/stages/`, and `index.html`, and **`0` edits** to `buildF8DiodeScene` geometry or any `PHYS-1B2`/`PHYS-1C`/`PHYS-2B`/`PHYS-3`/`6A-R`/`6B`/`6D`/`UX-1` upstream mutant snippet.
  - **`0` hand edits** to `docs/ladder/**` or `docs/KNOWN-INCONSISTENCIES.md` (`ladder start`, `ladder debt close DEBT-16`, and `ladder done PHYS-4` CLI writes only). **Firewall rule:** NEVER run `ladder note UX-2` (`UX-2` is a sibling, not a 1-hop downstream dependent of `PHYS-4`; only `PHYS-4`, `6C`, and `8.1` are allowed note targets).
  - Never place personal contact email addresses or Unix user-home path literals in any tracked file. Log test/gate runs to `/tmp/ec-phys4-*.log` (never pipe through `| tail`). Record `BASE_HEAD="$(git --no-optional-locks rev-parse HEAD)"` before editing.

  **Step 1 — WGSL Renderer & Sublattice Band-Profile Fixes (`DEBT-16`)**
  1. Read module headers of `src/webgpu/wgsl/renderShaders.ts` and `src/ui/bandProfile.ts`, and inspect `docs/audits/PHYS-4-mutants.json` (`D1`, `D2`, `D3`, `D4a`, `D4b`).
  2. In `src/webgpu/wgsl/renderShaders.ts` (updating `@invariants` in the module header):
     - In `sampleConvolvedVoltage` (`WGSL_RENDER_GRID`), keep `if (R <= 0) { return sampleRawVoltageSource(p); }` and `stepDist = params.dx`, and apply the exact `D2` Yee-pitch `3*sigma` lattice-cell kernel (`sub`, `isRho`, `rTaps`, `stepK`, `sigma`, looping `dj` and `di` over `-rTaps .. rTaps` by `stepK`).
     - In `fsGrid` (`WGSL_RENDER_GRID`), apply the exact `D1` `Charge rho` gain decoupling (`isRhoMode`, `mapGain = select(renderParams.fieldGain, 1.0, isRhoMode)`, `scale = select(0.85, 2.5, isRhoMode)`). Leave `PHYS-1B2` (`P3`, `P4`, `P5`) untouched.
     - In `vsNuclei` (`WGSL_RENDER_PARTICLES`), apply the exact `D3` free-electron scan stride (`let strideE = select(1u, (nElec + 4095u) / 4096u, nElec > 4096u);`), leaving `alpha = select(0.95, 0.42, hasNearbyFree)` and `radius` untouched.
     - Validate WGSL compilation via `npx tsx scripts/wgsl-check.ts`.
  3. In `src/ui/bandProfile.ts` (updating `@scope` and `@invariants` in the module header):
     - Export `export const BAND_FIELD_FILTER_RADIUS_CELLS = 2.0;` (`D4a`) and add `filterSemiconductorTangentialField(samples, stepCells)` with exact `D4b` `leftSemi`/`rightSemi` semiconductor guards and commutative pair sum `w * (left.eTangential + right.eTangential)` (`0`-ULP `P -> N` vs `N -> P` reversal symmetry, `0` Metal-contact edge bleed).
     - Keep `sample.eTangential = eTangEma` unchanged; classify `sample.isDepleted` using `filteredETang[k]` in both `pCnt > 0 && nCnt > 0` (preserving `const pnSign = nSumT / nCnt >= pSumT / pCnt ? 1 : -1;` verbatim for `PHYS-2B:P6`) and the `else` fallback. Leave `kFermi` (`PHYS-2B:P7`) and `renderBandProfile` (`UX-1:X4`) untouched.

  **Step 2 — Polarity Sync, Canonical Step Restoration & Student-Mode `voltageRange`**
  1. Read module headers of `src/ui/experiments.ts`, `src/ui/share.ts`, `src/ui/lessonExport.ts`, `src/ui/sessionController.ts`, and `src/ui/app.ts`, and inspect `docs/audits/PHYS-4-mutants.json` (`D5`, `D6`, `D7`).
  2. Update `ExperimentUIProfile` (`src/ui/experiments.ts`) with `readonly voltageRange?: { readonly min: number; readonly max: number };`, add `voltageRange: { min: -8, max: 15 }` to `f8-pn-diode.uiProfile`, and update `f8-pn-diode.guidance` (preserving `'⚡ PSU'`) and `steps[3].callouts[0].bodyHtml` to explain sweeping `#slider-voltage` across `+13 V .. -8 V`, viewing `Charge rho` + `Band` (`W_dep`), and noting Zener breakdown beyond `-8 V` in Teacher Unlock (`🔓 Teacher`). Keep all `f8-pn-diode` `steps[0..3]` structural properties unchanged.
  3. Update `SerializedUIProfileOverride` and `validateSerializedExperimentState` (`src/ui/share.ts`, exact `D7` snippet rejecting non-finite or out-of-`[-20, 20]` or `min >= max` ranges with `null`), and export `voltageRange` in `exportLessonPresetToJson` (`src/ui/lessonExport.ts`) only when `prof.voltageRange !== undefined`. Run `npm run export:lessons` (verifying only `lessons/f8-pn-diode.json` changes in `lessons/`).
  4. In `src/ui/sessionController.ts` (updating `@scope` and `@invariants`):
     - Propagate `voltageRange` in `getEffectiveUIProfile`, `toSerializedState`, and `fromSerializedState`.
     - Export `hasInvertedBaselineContacts(curMats, baseMats)` and implement `isContactPolarityFlipped(stepIndex?)`, `getEffectiveVoltageRange()`, `getSignedSourceVoltage()`, and `private restoreCanonicalContactPolarity(stepIdx, opts)` (using optional chaining `opts?.gpuEngine?.updateSiteMaterials?.(...)`).
     - In `SimulationSession.applyLessonStep`, invoke `restoreCanonicalContactPolarity` verbatim (`D5`) right after Step 3 (`morphSceneCells`), and push `setSource?.` + `uploadPhi?.(this.state.grid.phi, true)` + `updatePumpContacts?.` after Step 5 when `restoredPolarity && !structuralMaterialChange && options?.gpuEngine`.
     - Use `this.getSignedSourceVoltage()` in `updateActiveStepFromView`, `recordStepFromView`, and `applyElectrodeConfigPatch` UI feedback.
  5. In `src/ui/app.ts` (updating `@scope` and `@invariants` without breaking `tests/ui/app.test.ts` source-text / ordering pins or `UX-1:X6`):
     - Export `syncVoltageSliderBounds(session, doc)`, `applyVoltageSliderInput(session, requestedDisplayVolts, opts)` (exact `D6` snippet and signature from Architectural §3), and `clampSessionVoltageToEffectiveRange(session, opts)`.
     - Call `syncVoltageSliderBounds(session, document)` in `updateUI()`, wire `#slider-voltage` `'input'` to `applyVoltageSliderInput` + `syncGpuParams()`, call `clampSessionVoltageToEffectiveRange(session, { voltageSlider, voltageVal })` in `#btn-flip-polarity` `'click'`, and call `if (clampSessionVoltageToEffectiveRange(session, { voltageSlider, voltageVal }).clamped) { syncGpuParams(); }` when re-locking Teacher -> Student Mode in `#btn-teacher-toggle` `'click'`.

  **Step 3 — Unit, GPU & RTX Verification + Commit 1 (Implementation)**
  1. Add deterministic behavioral tests (updating module headers on edited test files):
     - `tests/gpu/renderer.test.ts`:
       - `D1` oracle (`16×16` conducting scene with `Silicon [2, 14) × [2, 14)`, `160×160` viewport): write uniform `+0.35` to `gpu.state.buffers.rho` (`[0..nRho)`) and uniform `+0.80` to `gpu.state.buffers.phi` (`[0..nRho)`); render `voltageMap: true` (`voltageMapMode: 'rho'`, `voltageKernelRadius: 3`) at `sourceVoltage = 1.0 V` vs `20.0 V` (`gpu.setSource(v, true)`) and assert center pixel `(80, 80)` red `===` at `1 V` and `20 V` (`red - baseRed >= 60`, `maxAbsChannelDiff === 0`), then render `voltageMapMode: 'potential'` at `1.0 V` vs `20.0 V` and assert `red(1 V) - red(20 V) >= 35` (measured `131` vs `82`).
       - `D2` oracle (same `16×16` `Silicon [2, 14) × [2, 14)` scene, `dx = 0.5`, `nx1 = gpu.state.layout.nx + 1`): build a synthetic zero-net-charge periodic Yee array (`+= +16.0` at `(2*j + 1) * nx1 + (2*i + 1)` and `-= 4.0` accumulated per cell `(i, j) in [2, 14) × [2, 14)` onto each of `(2*j + 1, 2*i + 2)`, `(2*j + 1, 2*i)`, `(2*j + 2, 2*i + 1)`, `(2*j, 2*i + 1)`), write to `gpu.state.buffers.rho`, render `voltageMapMode: 'rho', voltageKernelRadius: 3`, and assert interior pixel box `[60..100) × [60..100)` satisfies `maxRed - minRed <= 6` and `maxBlue - minBlue <= 6` (measured `2`, vs `>= 15` under `D2`).
       - `D3` oracle (`36×36` conducting scene with `Metal [2, 34) × [12, 36)` + `16` `Donor` row `[10, 26) × [5, 6)`, `nElec >= 750`, `180×180` or `360×360` unzoomed `ViewportCamera`): render base grid (`allOff`) first, then render `vacancies: true` (all other 9 layers `false` so only `Donor (+)` `#7CD4FD` glyphs draw over `Donor` tile RGB `(2, 132, 199)`) in two states — `depleted` (move ALL `bound === 0` free electrons, including each `Donor`'s own initial free electron, to `(18, 25)` `> 1.65` cells from `y = 5.5`) vs `screened` (move `16` `bound === 0` electrons at indices `i % Math.floor(nElec / 64) !== 0` to `(10.5 + m + 0.15, 5.5)`) — summing `max(0, px[idx] - basePx[idx])` on the red channel across the `Donor` row band and asserting `sumDeltaRed(depleted) > 1.8 * sumDeltaRed(screened)` (measured `2.27x` vs `1.00x`).
     - `tests/ui/bandProfile.test.ts`:
       - `D4a` oracle (`70×40` scene with `Acceptor [25, 35) × [23, 30)`, `Donor [35, 45) × [23, 30)`, voltmeter `(24, 26) -> (46, 26)`, synthetic `gpuDiagnostics.bandProfile` setting `eTang(x) = 0.22 * Math.sin(Math.PI * x) + (x >= 33.5 && x <= 36.5 ? -0.30 : 0.0)` for `x in [25, 45)` and `0` outside): assert `depletionSpans.length === 1` and `depletionWidthCells < 5.5` (measured `4.26` vs `9` spans / `9.94` under `D4a`).
       - `D4b` oracle (`Metal [20, 25)` | `Acceptor [25, 35)` | `Donor [35, 45)` | `Metal [45, 50)` at `y in [23, 30)`, voltmeter `(22, 26) -> (48, 26)` with `-0.90 V/cell` on `Metal` samples and `0.0` on semiconductor samples): assert `depletionWidthCells === 0` and `depletionSpans.length === 0`, plus `0`-ULP exact `W_dep(P -> N) === W_dep(N -> P)` reversal symmetry.
     - `tests/ui/canvas-divergence.test.ts`: Oracle for `D5` (`f8-pn-diode` `applyLessonStep(2)` -> `flipPolarity()` stays `structural === []` with `isContactPolarityFlipped() === true` -> `applyLessonStep(3)` restores canonical contacts with `isContactPolarityFlipped() === false`, `getSignedSourceVoltage() === -6`, P-electrode `< 0 <` N-electrode, `structural === []`; custom-painted PSU pads are not overwritten).
     - `tests/ui/phys4-polarity.test.ts` (**new file; MUST contain zero `readFile`/`readFileSync` calls**): Oracle for `D6` (`syncVoltageSliderBounds` Student Mode `[-8, 15]` vs Teacher Mode `[-20, 20]`, `aria-pressed` sync, `applyVoltageSliderInput` clamping `-14 -> -8` and `NaN -> 0` in Student Mode vs `-14` in Teacher Mode, flipped-contact mapping `-6 -> rawSourceVoltage === +6` with `getSignedSourceVoltage() === -6`, `clampSessionVoltageToEffectiveRange` clamping post-flip `+13 V -> -8 V` in Student Mode vs `-13 V` in Teacher Mode and Teacher->Student re-lock `-14 V -> -8 V`, and `applyElectrodeConfigPatch` / `updateActiveStepFromView` signed-voltage consistency).
     - `tests/ui/share.test.ts` & `tests/ui/experiments.test.ts`: Oracle for `D7` (`f8-pn-diode` `voltageRange: { min: -8, max: 15 }` export, `validateSerializedExperimentState` rejection of `-25`, `25`, `min >= max`, `NaN`, and `SimulationSession.fromSerializedState` round-trip).
     - `tests/long/lesson-contracts.test.ts` (updating `@invariants`): keep existing `L08` `step3 / step0 >= 1.6` and `step3 / step2 >= 1.6` lines intact, and add `expect(step2.depletionWidthCells!).toBeLessThan(1.5)`, `expect(step3.depletionWidthCells!).toBeGreaterThanOrEqual(8.0)`, and `expect(step3.depletionWidthCells! / Math.max(1.0, step2.depletionWidthCells!)).toBeGreaterThanOrEqual(1.6)` so forward-bias collapse (`0.00 < 1.5`, vs `3.31` pre-fix) and non-vacuous reverse widening (`14.67 >= 8.0`) are both enforced on 3-seed RTX.
  2. Run `npm run graph:docs` so `docs/generated/{LESSON-INDEX,MODULE-CONTRACTS,WGSL-INDEX}.md` match the updated code/headers.
  3. Run pre-mutation verification (logging each to `/tmp/ec-phys4-*.log`, never piped through `| tail`):
     - `git --no-optional-locks ls-files --error-unmatch docs/audits/PHYS-4-mutants.json` (if untracked, `git add docs/audits/PHYS-4-mutants.json`)
     - `npm run mutation:verify -- docs/audits/PHYS-4-mutants.json` (confirm `0 INVALID`, `0 SKIPPED`)
     - `npm run headers:audit` (`0` errors)
     - `npm run typecheck && npm test`
     - `bash scripts/test-gpu.sh`
     - `npm run build`
     - `npm run export:lessons && test "$(git --no-optional-locks diff --name-only lessons/)" = "lessons/f8-pn-diode.json"`
     - `npm run graph:docs -- --check`
     - `node scripts/audit-release.mjs --stage-c` (`0` findings)
     - `timeout 20m npm run test:long:rtx` (confirm `L08` `W_dep(2) < 1.5`, `W_dep(3) >= 8.0`, `W_dep(3)/W_dep(0) >= 1.6`, `W_dep(3)/max(1.0, W_dep(2)) >= 1.6`, `l08SteadyDc`, and all 126 RTX jobs pass within `<= 1,100 s`)
  4. Verify `git --no-optional-locks diff "$BASE_HEAD" -- src/sim/ src/webgpu/stages/ index.html` is empty (`0` lines), stage all implementation files (`src/**`, `tests/**`, `lessons/f8-pn-diode.json`, `docs/generated/**`, and `docs/audits/PHYS-4-mutants.json` if modified/untracked), confirm `npm run export:lessons && git --no-optional-locks diff --exit-code lessons/`, and create **Commit 1**: `fix(PHYS-4): reverse-bias diode depletion rendering, sublattice band filter, and polarity UX`.

  **Step 4 — Hardened Mutation Reports, `DEBT-16` Closeout & Commit 2**
  1. On clean Commit 1 `HEAD` (`0` uncommitted `src/` or `tests/` edits), run hardened mutation verification for `PHYS-4` and all `8` `Mutation Regression` specs (logging to `/tmp/ec-phys4-mut-*.log`):
     - `npm run mutation:hardened -- docs/audits/PHYS-4-mutants.json`
     - `for id in 6A-R 6B 6D PHYS-1B2 PHYS-1C PHYS-2B PHYS-3 UX-1; do npm run mutation:hardened -- "docs/audits/${id}-mutants.json" || exit 1; done`
     Confirm every report records `SURVIVED = 0` and `INVALID = 0` at Commit 1 `gitHead`.
  2. Close `DEBT-16`:
     `npx tsx scripts/ladder.ts debt close DEBT-16 --verification "Closed in PHYS-4: Charge-rho voltage-invariant gain + 3-sigma Yee-pitch lattice-cell kernel + vsNuclei Donor strideE=1u (src/webgpu/wgsl/renderShaders.ts), 2.0-site semiconductor-clamped symmetric band filter (src/ui/bandProfile.ts), canonical step contact-polarity restore + Student-Mode [-8, 15] voltageRange (src/ui/{sessionController,app,experiments,share,lessonExport}.ts), RTX L08 contracts, and hardened PHYS-4-mutants.json (8/8 KILLED, 0 INVALID)" --no-clip`
  3. Append a concise Worker log entry to `docs/logs/WORKER-LOG.md`.
  4. Mark `PHYS-4` `DONE`: `npx tsx scripts/ladder.ts done PHYS-4 --no-clip`.
  5. Refresh roadmap markers and graph:
     - `npm run roadmap && npm run roadmap -- --check`
     - `npm run graph:semantic` (an `ast-only` fallback on `worker:dsh` is expected; Elephant finalizes semantic labels in Drift Audit)
  6. Run post-`done` sanity checks (`npx tsx scripts/ladder.ts validate --no-clip`, `node scripts/audit-release.mjs --stage-c`, and `npm test`), stage all closeout artifacts (`docs/audits/*-mutation-report.json`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/**`, `docs/ROADMAP.md`, `README.md`, `docs/logs/WORKER-LOG.md`, `graphify-out/**`), and create **Commit 2**: `chore(PHYS-4): mutation reports, DEBT-16 closeout, and ladder done`. Do NOT run `git push`.

  **Miss Policy**
  - If any test, WGSL check, RTX contract, release audit, or hardened mutant fails or survives, stop and diagnose at the narrowest responsible layer without touching `src/sim/`, `src/webgpu/stages/`, or `index.html`, and never weaken an existing conservation, Tier 1/2, layout, or upstream mutant assertion.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-4-1` (resolved 2026-12-25):** Operator locked **Option 1** (`0` `src/sim/` and `src/webgpu/stages/` diff lines, `buildF8DiodeScene` `20×7` geometry preserved, WGSL `Charge rho` + `vsNuclei` fixes, `2.0`-site semiconductor-clamped symmetric `sampleBandProfile` filter, canonical contact restoration + signed `#slider-voltage` mapping + Student-Mode `voltageRange = { min: -8, max: 15 }` on `f8-pn-diode`), `DEBT-16` registration in `docs/KNOWN-INCONSISTENCIES.md` §3, and DAG placement `--after PHYS-3,6B,UX-1,7A --before 6C,8.1 --release v2.1`.
  * **Goldfish Focus:** G1, G2, G3, G4, G5 (verify zero `src/sim/` and `src/webgpu/stages/` diffs; WGSL `Charge rho` voltage invariance, `3`-sigma Yee-pitch lattice-cell kernel avoiding `stepDist = 1.0` odd-Yee nuclear aliasing, and `vsNuclei` `Donor (+)` `strideE = 1u` within `4/8` storage-buffer Dawn limits and snippet-disjoint from sibling `UX-2`; `sampleBandProfile` `2.0`-site semiconductor-clamped symmetric tent filter preserving `DEBT-06` `P6`/`P7`, `UX-1` `X4`, `[12, 19]` span pin, and `L08` `W_dep >= 1.6x` contracts; pristine `flipPolarity` + `applyLessonStep` canonical contact restoration + Student-Mode `[-8, 15]` `voltageRange`; verbatim `D1`–`D7` snippets with `0` `TS18048` dead-branch mutants and `0` `target_test_reads_source`; two-commit mutation report + `DEBT-16` closeout order)
  * **[Handoff Note]:** Code-fit pass 2026-12-25: verified clean HEAD eb77ac4, 0 src/sim and src/webgpu/stages edits, DEBT-16 registered OPEN in KNOWN-INCONSISTENCIES.md s3, Dawn pixel oracles R1 (Charge rho red=147 invariant at 1V and 20V vs potential 131->82), R2 (3-sigma Yee-pitch rTaps=R*sub cuts covalent Silicon checkerboard spreadR 19->2 without stepDist=1.0 odd-Yee nuclear aliasing), and R3 (vsNuclei Donor strideE=1u <=4096 screening deltaRed ratio 2.27x vs 1.00x; snippet-disjoint from sibling UX-2), 3-seed RTX L08 sampleBandProfile 2.0-site symmetric semiconductor-clamped tent filter (0-ULP reversal invariance, 0 Metal-edge bleed, fresh W_dep 0.00/3.06/9.66/13.21/16.94 cells at +13/0/-2/-4/-6V, storyboard W_dep(3)/W_dep(0)=3.26>=1.6, preserves P6/P7/X4 and [12,19] span pin), pristine flipPolarity + applyLessonStep canonical contact restore (RTX Step3->Flip->Step4 V_diode=+5.84V, W_dep=17.03) + optional chaining on mock gpuEngine + Student-Mode [-8,15] voltageRange round-trip, and precheckSpec receipt 84/84 OK (0 INVALID, 0 TS/WGSL errors) across PHYS-4 + 6A-R/6B/6D/PHYS-1B2/PHYS-1C/PHYS-2B/PHYS-3/UX-1.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G2-1, G2-2, G2-3, G2-4, G2-5, G2-6, G3-1, G3-2, G3-3, G4-1, G4-2, G4-3, G4-4, G4-5, G4-6, G5-1, G5-2, G5-3
  * **[Handoff Note]:** Step 4.1 dsh execution hygiene: on clean Commit 1 HEAD run npm run mutation:baseline -- docs/audits/PHYS-4-mutants.json before npm run mutation:hardened -- docs/audits/PHYS-4-mutants.json, and run the 8 Mutation Regression specs in batches of 1-2 specs per bash call (6A-R + 6B, 6D + UX-1, PHYS-1B2 + PHYS-1C, PHYS-2B, PHYS-3; or collect any >600 s backgrounded job_output to exit 0) because worker:dsh caps foreground bash calls at 600 s; also run npm run roadmap if running roadmap -- --check after ladder start.
  * **[Handoff Note]:** PHYS-4 measured gates: mutation:verify 8/8 OK (24084 ms, 0 INVALID); npm test 62 files/1241 passed; bash scripts/test-gpu.sh 33 files/240 passed (263.28 s); timeout 20m npm run test:long:rtx 126 jobs/77 tests passed elapsedMs=972586 (<=1100 s), L08 sequential storyboard W_dep steps 0..3 = 4.521/4.389/0.554/13.736 cells (step2 <1.5, step3 >=8.0, step3/max(1,step2)=13.736 >=1.6, step3/step0=3.038 >=1.6), l08SteadyDc iFwdSeedMeans=[0.32915625,0.270625,0.3135625] (mean 0.30444791666666666 >0.25 A), iRevSeedMeans=[-0.01978125,-0.00615625,-0.0065625]; baseline measure f8-pn-diode step3 seeds 1-3 V_diode mean 2.5828708700256215, I_diode mean -0.17151041666666667; headers 65 files 0 errors; release audit stage-c 0 findings; hardened mutation PHYS-4 8/8 KILLED plus 6A-R 7/7, 6B 5/5, 6D 6/6, PHYS-1B2 12/12, PHYS-1C 10/10, PHYS-2B 18/18, PHYS-3 12/12, UX-1 6/6 KILLED (0 SURVIVED, 0 INVALID at Commit1 5b6d0e1); surprise: RTX artifact sequential L08 W_dep values 4.521/4.389/0.554/13.736 differ from handoff calibration note 4.49/2.60/0.00/14.67 but all contract assertions pass and step3/step0=3.038 >=1.6; DEBT-16 closed via CLI.
  * **[Handoff Note]:** Drift audit of PHYS-4: PASS (complete_worker 6/6 ok, 0 src/sim/ & src/webgpu/stages/ & index.html diffs, 84/84 hardened mutants non-stale at 5b6d0e1, cdp-visual-check --audit-layout 40/40 ok + live Chrome +13/0/-6 V diode visuals/polarity verified with 0 surviving Chrome processes, independent typecheck/unit/gpu:ci/headers/graph:docs/roadmap/ladder/audit-release/build gates green, docs reconciled, sibling UX-2 & TOOLS-3 notes recorded, friction logs triaged to 0 open).
