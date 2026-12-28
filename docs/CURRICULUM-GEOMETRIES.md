# Curriculum Geometries — RC Filters (`L12` / `L13`)

Locked geometry, probe, world, and drive registry for Phase `6D` (`Lessons L12 – L13`), generalized in Phase `6.0`. The single-source scene builders, constants, types, `buildRcDcOverrides`, and `buildRcAcOverrides` now live in `src/ui/experiments.ts` (extracted by `6D`); `tests/long/helpers/rcFilterScenes.ts` is a thin browser-safe collector wrapper that re-exports them, attaches collector probes (`I_mid` on LP; `V_cap`, `I_mid` on HP), and runs `validateRcScene`. Per `ADR-0021` Decision 6 this document records **zero measured coupled-run outputs**; measured Phase `6.0` tables live only in the `6.0` ladder note and `6D` measurements live only in the `6D` ladder note.

## Grid and World

- Grid: `112 x 64` sites on `DEFAULT_WORLD` with zero world or material overrides (`CANONICAL_LESSON_WORLD` matches the post-`PHYS-3` defaults).
- `DEFAULT_WORLD`: `c = 5`, `dx = 0.5`, `dt = 0.025`, `epsilon0 = 1`, `electronMass = 1`, `nucleusMass = 200`, `nucleusSpring = 20`, `coreRepulsion = 0.45`, `coreRadius = 0.5`, `latticeScattering = 'displacementOnly'`, `surroundingsTemperature = 0.25`, `heatExchangeRate = 0.1`, `pumpRate = 8`, `fermiPressure = 0.60`, `dampedWall = true`, `mirrorBoundaryCore = true`, `wallRestitution = 1.0`.
- Both builders call `checkStability(DEFAULT_WORLD, computeMaxFreeDensity(scene))` and verify static `[-2..+2]` pure-material ammeter clearance (`I_in` in `Metal`, `I_mid` in `Insulator`).
- Section cut (owner decision): `6.0` keeps `L12` / `L13` builders out of `src/ui/experiments.ts` so `6.0` shares no file with `6B`; `6D` promotes them.

## `f10-rc-lowpass` — `lp-zsym-L16-d8W12`

Symmetric left/right pads centered at `y = 32` with an orthogonal vertical-gap parallel-plate shunt capacitor (`L = 16, W = 2` neck, `capW = 12`, `d = 8`, `plateH = 4`). `V_out` (`dx = 0`) is orthogonal to horizontal drive/return-bridge `E_ind,x`. `minVac = (25, 22)`.

Half-open rects `[x0, x1) x [y0, y1)`:

| Region | Material | x0 | y0 | x1 | y1 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| ContactMinus | `ContactMinus` | 25 | 27 | 31 | 37 |
| leadL | `Metal` | 31 | 28 | 37 | 38 |
| neck | `Metal` | 37 | 36 | 53 | 38 |
| topPlate | `Metal` | 53 | 36 | 65 | 40 |
| Insulator | `Insulator` | 53 | 28 | 65 | 36 |
| botPlate | `Metal` | 53 | 24 | 65 | 28 |
| botBus | `Metal` | 65 | 22 | 75 | 28 |
| leadR | `Metal` | 75 | 22 | 81 | 36 |
| ContactPlus | `ContactPlus` | 81 | 27 | 87 | 37 |

`botBus` leaves a 10-cell vacuum clearance between `topPlate` and `leadR`.

Probes:

| Label | Type | Endpoints (site coords) | Notes |
| :--- | :--- | :--- | :--- |
| `V_in` | voltmeter | `(28, 32) -> (84, 32)` | drive reference |
| `V_out` | voltmeter | `(59, 38) -> (59, 26)` | strictly vertical, 2-site bulk-Metal clearance from Insulator/Vacuum |
| `I_in` | ammeter | `(34, 28) -> (34, 38)` | `[-2..+2]` pure `Metal` |
| `I_mid` | ammeter | `(53, 32) -> (65, 32)` | horizontal across vertical gap midline `y = 32`, `[-2..+2]` pure `Insulator`; bound-subtracted conduction crossings `|(cMidEnd - cMidWarm) - (boundAboveEnd - boundAboveWarm)| / 12800` with `boundAbove` counting `bound === 1` electrons in `x in [53, 65]`, `y >= 32` |

## `f11-rc-highpass` — `hp-W2-L12-d14H10`

1D series-C + series-R divider (`L = 12, W = 2` neck, `d = 14`, `H = 10`). `minVac = (27, 27)`.

Half-open rects `[x0, x1) x [y0, y1)`:

| Region | Material | x0 | y0 | x1 | y1 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| ContactMinus | `ContactMinus` | 27 | 27 | 33 | 37 |
| leadL | `Metal` | 33 | 28 | 39 | 36 |
| plateL | `Metal` | 39 | 27 | 41 | 37 |
| Insulator | `Insulator` | 41 | 27 | 55 | 37 |
| plateR | `Metal` | 55 | 27 | 57 | 37 |
| mid | `Metal` | 57 | 28 | 61 | 36 |
| neck | `Metal` | 61 | 31 | 73 | 33 |
| leadR | `Metal` | 73 | 28 | 79 | 36 |
| ContactPlus | `ContactPlus` | 79 | 27 | 85 | 37 |

Probes:

| Label | Type | Endpoints (site coords) | Notes |
| :--- | :--- | :--- | :--- |
| `V_in` | voltmeter | `(30, 32) -> (82, 32)` | drive reference |
| `V_out` | voltmeter | `(59, 32) -> (76, 32)` | output across series R |
| `V_cap` | voltmeter | `(40, 32) -> (56, 32)` | capacitor gap voltage, used for `tau63` and `sagPct` |
| `I_in` | ammeter | `(36, 28) -> (36, 36)` | `[-2..+2]` pure `Metal` |
| `I_mid` | ammeter | `(48, 27) -> (48, 37)` | `[-2..+2]` pure `Insulator`; bound-subtracted conduction crossings `|(cMidEnd - cMidWarm) + (boundRightEnd - boundRightWarm)| / 12800` with `boundRight` counting `bound === 1` electrons in `x >= 48`, `y in [27, 37]` |

## Drive Contract

Both builders accept `RcDriveSpec = { mode: 'dc'; voltage: number } | { mode: 'ac'; peakVoltage: number; frequency: number }`, return `{ scene, probes, metadata }`, always set `scene.source.on = true`, and configure `ContactPlus`/`ContactMinus` explicitly from step `0`. The design amplitudes are `RC_DC_VOLTAGE = 8.0 V` (DC) and `RC_AC_PEAK_VOLTAGE = 8.0 V` peak / `16.0 V` pp (AC), with ordinary frequencies `f = 0.005` and `f = 0.05` cycles / sim-time (`T = 200` and `T = 20` time units; `8,000` and `800` steps at `dt = 0.025`).

| Drive | `scene.source` | ContactPlus config | ContactMinus config | Differential waveform |
| :--- | :--- | :--- | :--- | :--- |
| `{ mode: 'dc', voltage: V }` | `{ voltage: V, on: true }` | `mode: 'dc'`, `dcVoltage: +V/2`, `acAmplitude: 0`, `frequency: 0`, `phase: 0` | `mode: 'dc'`, `dcVoltage: -V/2`, `acAmplitude: 0`, `frequency: 0`, `phase: 0` | `V_diff = V` |
| `{ mode: 'ac', peakVoltage: P, frequency: f }` | `{ voltage: 0, on: true }` | `mode: 'ac'`, `dcVoltage: 0`, `acAmplitude: P/2`, `frequency: f`, `phase: 0` | `mode: 'ac'`, `dcVoltage: 0`, `acAmplitude: P/2`, `frequency: f`, `phase: Math.PI` | `V_diff(t) = P * sin(2 * pi * f * t)` (`8.0 V` peak / `16.0 V` pp) |

## `6D` Extraction & Storyboard Registry (`src/ui/experiments.ts`)

- **Extracted symbols (`src/ui/experiments.ts`):** `RcSceneId`, `RcDriveSpec`, `RcRect`, `RcSceneMetadata`, `RcSceneBuild`, `RC_GRID`, `RC_SCENE_IDS`, `RC_AC_FREQUENCIES`, `RC_DC_VOLTAGE`, `RC_AC_PEAK_VOLTAGE`, `RC_LOWPASS_RECTS`, `RC_HIGHPASS_RECTS`, `rcBreakdownVoltage`, `rcAmmeterBandPure`, `buildRcDcOverrides(voltage)`, `buildRcAcOverrides(acFreq, peakVoltage?)`, `buildF10RcLowPassScene(seed = 1, drive = { mode: 'dc', voltage: RC_DC_VOLTAGE })`, `buildF11RcHighPassScene(seed = 1, drive = { mode: 'dc', voltage: RC_DC_VOLTAGE })`, and `validateRcScene(scene, probes)` (collector-only). `buildF10RcLowPassScene`/`buildF11RcHighPassScene` paint the locked rects and configure `scene.source` (`on: true`), `scene.switchOpen = false`, and explicit `scene.electrodes` configs without calling `validateRcScene`/`rcAmmeterBandPure`.
- **Preset registration (`STAGE1_EXPERIMENTS`, `14` presets):** `f10-rc-lowpass` is registered at `11.` immediately before `f11-rc-highpass` (`12.`) and `sandbox-editor` (`13.`). Both presets use `worldOverrides: { ...CANONICAL_LESSON_WORLD }`, the 10-key default layers `freeElectrons: true, bondingElectrons: true, vacancies: false, nucleiVibration: false, electricField: true, magneticField: false, voltageMap: false, energyFlow: false, surfaceCharge: true, currentDensity: false`, `uiProfile: { visibleBrushes: ['insulator', 'eraser', 'psu'], showVoltageSlider: true, showTemperatureSlider: false, showSwitchToggle: false, showWorldSettings: false, visibleLayers: ['freeElectrons', 'bondingElectrons', 'electricField', 'voltageMap', 'surfaceCharge', 'currentDensity'], allowProbes: true }`, and default probes `V_in`, `V_out`, `I_in` (collector wrapper adds `I_mid`, and `V_cap` on HP).
- **Oscilloscope scope window:** both Block D storyboards set `activeDockTab: 'scope'`, `scopeMode: 'yt'`, `scopeAvgSteps: 64` on every step; `DEFAULT_SCOPE_RING_CAPACITY = 8192` (`src/ui/probes.ts`) holds `819.2` sim-time at `stepsPerFrame = 4`, `#scope-timediv-select` adds `20` and `50 t/div`, and `#slider-popover-ac-freq` exposes `min="0.005" max="1.5" step="0.001"` with `formatAcFrequencyLabel`.
- **Drive override symbols:** every `L12`/`L13` step carries explicit `electrodeOverrides`: DC steps use `buildRcDcOverrides(voltage)` (`plus` `role: 'plus', mode: 'dc', dcOffset: +voltage/2, acAmp: 0, acFreq: 0, acPhaseDeg: 0`; `minus` `role: 'minus', mode: 'dc', dcOffset: -voltage/2, acAmp: 0, acFreq: 0, acPhaseDeg: 0`), and AC steps use `buildRcAcOverrides(frequency)` (`plus`/`minus` `mode: 'ac', dcOffset: 0, acAmp: 4.0, acFreq: frequency, acPhaseDeg: 0 / 180`).

### `L12` (`f10-rc-lowpass`) storyboard (`stepIndex 0..3`, `112x64`)

All steps use the default `cameraRect` unless shown; `showPrediction` is only on `stepIndex 3`; `protectRects` are listed as half-open grid rects. Callouts use the same `title` as the step label.

| stepIndex | id | label | cameraRect | spotlightRect | protectRects | sourceVoltage | electrodeOverrides | ghostTraceId | warmupSteps | scopeAvgSteps | scopeTimePerDiv | callout (`id` @ `targetCell`) | showPrediction |
| ---: | :--- | :--- | :--- | :--- | :--- | ---: | :--- | :--- | ---: | ---: | ---: | :--- | :--- |
| 0 | `step-1` | `1. Series R + Capacitor Topology & DC Pass-Through` | `{0, 0, 112, 64}` | `null` | `[{25, 22, 87, 40}]` | `8.0` | `buildRcDcOverrides(8.0)` | — | — | `64` | `20` | `c1-lp-dc` @ `{59, 32}` | false |
| 1 | `step-2` | `2. Low-Frequency AC Passband (f < f_c)` | `{0, 0, 112, 64}` | `null` | `[{25, 22, 87, 40}]` | `8.0` | `buildRcAcOverrides(0.005)` | — | — | `64` | `50` | `c2-lp-slow` @ `{59, 32}` | false |
| 2 | `step-3` | `3. High-Frequency AC Attenuation (f > f_c)` | `{16, 10, 96, 56}` | `{37, 24, 65, 40}` | `[{37, 24, 65, 40}]` | `8.0` | `buildRcAcOverrides(0.05)` | `step-2` | — | `64` | `5` | `c3-lp-fast` @ `{45, 37}` | false |
| 3 | `step-4` | `4. Interactive Corner Frequency Explorer` | `{0, 0, 112, 64}` | `null` | `[{25, 22, 87, 40}]` | `8.0` | `buildRcAcOverrides(0.01)` | — | — | `64` | `20` | `c4-lp-corner` @ `{59, 32}` | true |

### `L13` (`f11-rc-highpass`) storyboard (`stepIndex 0..3`, `112x64`)

All steps use the default `cameraRect` unless shown; `showPrediction` is only on `stepIndex 3`.

| stepIndex | id | label | cameraRect | spotlightRect | protectRects | sourceVoltage | electrodeOverrides | ghostTraceId | warmupSteps | scopeAvgSteps | scopeTimePerDiv | callout (`id` @ `targetCell`) | showPrediction |
| ---: | :--- | :--- | :--- | :--- | :--- | ---: | :--- | :--- | ---: | ---: | ---: | :--- | :--- |
| 0 | `step-1` | `1. Series Capacitor Blocks Steady DC` | `{0, 0, 112, 64}` | `null` | `[{27, 27, 85, 37}]` | `8.0` | `buildRcDcOverrides(8.0)` | — | `160` | `64` | `10` | `c1-hp-dc` @ `{48, 32}` | false |
| 1 | `step-2` | `2. Edge Detection: Differentiating a Voltage Step` | `{10, 6, 102, 58}` | `{39, 27, 75, 37}` | `[{39, 27, 75, 37}]` | `-8.0` | `buildRcDcOverrides(-8.0)` | `step-1` | — | `64` | `10` | `c2-hp-edge` @ `{67, 32}` | false |
| 2 | `step-3` | `3. High-Frequency AC Passband (f > f_c)` | `{0, 0, 112, 64}` | `null` | `[{27, 27, 85, 37}]` | `8.0` | `buildRcAcOverrides(0.05)` | — | — | `64` | `5` | `c3-hp-fast` @ `{67, 32}` | false |
| 3 | `step-4` | `4. Low-Frequency Roll-Off & Filter Comparison (f < f_c)` | `{0, 0, 112, 64}` | `null` | `[{27, 27, 85, 37}]` | `8.0` | `buildRcAcOverrides(0.005)` | `step-3` | — | `64` | `50` | `c4-hp-slow` @ `{48, 32}` | true |

## Measurement Scheduling Registry (Feasibility Gate)

- AC jobs (`12` atomic `rcAc` jobs = 2 scenes x 2 frequencies x 3 seeds): single-tone DFT over integer drive periods from zero-readback GPU `diag.probeResults` (Option A1 `-int E.dl` gauge): `1,600` warm + `16,000` window steps at `f = 0.005` (`stepsPerFrame = 16`, `1,000` samples); `1,600` warm + `3,200` window steps at `f = 0.05` (`stepsPerFrame = 4`, `800` samples). Co-reports `Vpp_fund = 2 * amp` and `Vpp_raw = max - min`; primary gain `|H|(f) = amp(V_out) / amp(V_in)`.
- LP quasi-static gauge (`f = 0.005`): every `25` frames (`400` steps, `40` instants across the `16,000`-step window) loads `snap.phi` into `ctrl.state.grid.phi` and compares `dPhi` at `V_out` against the GPU `-int E.dl` sample on the same instant.
- DC jobs (`6` atomic `rcDc` jobs = 2 scenes x 3 seeds): `200` warm frames (`3,200` steps) + `800` DC-block frames (`12,800` steps) at `stepsPerFrame = 16`; `V_final` late-half-window steady `capProbe` mean (`V_out` on LP, `V_cap` on HP), `tau63` first linear-interpolated crossing of `0.6321205588 * V_final`, `f_c = 1 / (2 * pi * tau63)`, HP `V_out(DC)` mean over the `12,800`-step block window, `sagPct` early/late `capProbe` magnitude drop, `iInExact` contiguous half-window counter difference, bound-subtracted mid-gap `condCrossPerStep`, and active-`Insulator` `freedSlots`.
- Breakdown margin: `V_bd = d * sqrt(ins.bondStiffness * ins.freeingEnergy) * exp(-0.5)` computed from `DEFAULT_MATERIALS[MaterialCode.Insulator]` for each scene's `d` (`8` LP, `14` HP).
- Opt-in gate: `npm run test:long:rtx:rc` (`tests/long/rc-filters.test.ts`, `RC_FEASIBILITY_OPTIONS`, `18` jobs) and fast 1-seed Dawn smoke `tests/gpu/rc-filters-smoke.test.ts`.

## Checkpoint `6.0-1`

Before `6D` starts, the elephant reviews this registry and the `6.0` measured ladder note, and confirms at least one period of the slow drive (`T_slow = 200` time units) fits the `6D` oscilloscope window (`20` / `50 t/div`).

---

# Curriculum Block B Geometries (`L06`–`L08`)

Locked `70x40` geometry, probe, world, patch, and `voltageMapMode` registry for Phase `6B`, mirrored from `buildF7Scene`, `buildF7bScene`, `buildF8DiodeScene`, and `STAGE1_EXPERIMENTS` in `src/ui/experiments.ts`. Per `ADR-0021` Decision 6 this document records **zero measured coupled-run outputs**; measured `6B` tables live only in the `6B` ladder note. All Block B presets use `worldOverrides: { ...CANONICAL_LESSON_WORLD }` (`L08` keeps `pumpRate: 4`) and half-open rects `[x0, x1) x [y0, y1)` below.

## `f7-silicon-temperature` (`L06`, `70x40`)

Left-to-right rail with zero non-Vacuum sites at `y < 14`; canonical intrinsic Silicon has `bindingEnergy = 2.70 eV`, `bondStiffness = 2.20`, `energyOffset = 1.35`, and steps `0..2` carry zero `materialOverrides`.

| Region | Material | x0 | y0 | x1 | y1 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| ContactMinus | `ContactMinus` | 6 | 22 | 14 | 30 |
| leadL | `Metal` | 14 | 22 | 27 | 30 |
| bar | `Silicon` | 27 | 22 | 43 | 30 |
| leadR | `Metal` | 43 | 22 | 56 | 30 |
| ContactPlus | `ContactPlus` | 56 | 22 | 64 | 30 |

Default/step probes: `V_silicon` voltmeter `(25, 26) -> (45, 26)`, `I_silicon` ammeter `(18, 22) -> (18, 30)` (pure `Metal`, `4` cells clear of `ContactMinus`, `9` cells clear of `Silicon`), `T_silicon` thermometer `(35, 26, rx: 6, ry: 3)`.

Steps (`0`-based `stepIndex`; uniform `+6 V`; `activeDockTab: 'scope'`, `scopeMode: 'yt'`, layers `freeElectrons/bondingElectrons/vacancies/nucleiVibration`):

| stepIndex | id | Temperature | Material override | Callout |
| ---: | :--- | ---: | :--- | :--- |
| 0 | `step-1` | `0.25 eV` | none (`E_b = 2.70 eV`) | `c1-cold-si` |
| 1 | `step-2` | `0.45 eV` | none (`E_b = 2.70 eV`) | `c2-warm-si` |
| 2 | `step-3` | `0.65 eV` | none (`E_b = 2.70 eV`) | `c3-hot-si` |
| 3 | `step-4` | `0.25 eV` | `materialOverrides[MaterialCode.Silicon] = { bindingEnergy: 0.02 }` | `c4-semimetal` |

`stepIndex 0`, `1`, and `3` carry `protectRects: [{ x0: 27, y0: 22, x1: 43, y1: 30 }]`; `stepIndex 2` omits `protectRects` and sets `spotlightRect: null`; `stepIndex 3` sets `showPrediction: true`.

## `f7b-extrinsic-doping` (`L07`, `70x40`)

Dual parallel bars with zero non-Vacuum sites at `y < 14`; both bars begin as pure intrinsic `Silicon` so `stepIndex 0` loads pristine with zero initial morph.

| Region | Material | x0 | y0 | x1 | y1 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| ContactMinus | `ContactMinus` | 6 | 16 | 14 | 34 |
| ContactPlus | `ContactPlus` | 56 | 16 | 64 | 34 |
| topLeadL | `Metal` | 14 | 27 | 29 | 34 |
| topBar | `Silicon` | 29 | 27 | 42 | 34 |
| topLeadR | `Metal` | 42 | 27 | 56 | 34 |
| botLeadL | `Metal` | 14 | 16 | 29 | 23 |
| botBar | `Silicon` | 29 | 16 | 42 | 23 |
| botLeadR | `Metal` | 42 | 16 | 56 | 23 |

Default/step probes: `V_bar` voltmeter `(27, 30.5) -> (44, 30.5)` (moved to `(27, 19.5) -> (44, 19.5)` on `stepIndex 2` and restored on `stepIndex 0, 1, 3`), `I_n` ammeter `(20, 27) -> (20, 34)`, `I_p` ammeter `(20, 16) -> (20, 23)` (both pure `Metal`, `9` cells clear of the `[29..41]` patches and `6` cells clear of `ContactMinus`).

Inclusive `cellPatches` (`morphSceneCells` treats `x0..x1, y0..y1` inclusively; `stride = 2` dopants sit on `(i % 2 === 0 && j % 2 === 0)`):

| stepIndex | Top bar patch | Bottom bar patch | Result |
| ---: | :--- | :--- | :--- |
| 0 | `[29..41] x [27..33]` `'silicon'` | `[29..41] x [16..22]` `'silicon'` | pristine intrinsic bars |
| 1 | `[29..41] x [27..33]` `'donor'`, `stride: 2` | `[29..41] x [16..22]` `'silicon'` | `18` Donors at `{30,32,34,36,38,40} x {28,30,32}` |
| 2 | `[29..41] x [27..33]` `'donor'`, `stride: 2` | `[29..41] x [16..22]` `'acceptor'`, `stride: 2` | `18` Donors top + `24` Acceptors at `{30,32,34,36,38,40} x {16,18,20,22}` |
| 3 | same as `stepIndex 2` | same as `stepIndex 2` | same doped bars at `0 V` |

The two bars intentionally carry different dopant site counts: **`18` Donors vs `24` Acceptors** (top bar has `3` even rows, bottom bar has `4` even rows); `guidance` and callouts disclose those counts and do not claim equal doping. Inclusive `x1 = 41` (matching half-open `[29, 42)`) keeps every dopant column `>= 1` cell clear of the `Metal` faces at `x = 28` and `x = 42` (`x = 29` and `x = 41` remain pure `Silicon`).

Steps: `stepIndex 0..2` use `+6.0 V` (`activeDockTab: 'scope'`, `scopeMode: 'yt'`, `voltageMapMode` omitted); `stepIndex 3` uses `0.0 V`, `activeDockTab: 'band'`, `voltageMapMode: 'rho'`, `layers: { freeElectrons: true, bondingElectrons: false, vacancies: true, electricField: true, voltageMap: true }`, and `showPrediction: true`. All four steps carry explicit `probes` and `layers`.

## `f8-pn-diode` (`L08`, `70x40`, preserved)

Keeps the verified bottom-loop geometry and `+13.0 V` forward / `-6.0 V` reverse 4-step storyboard verbatim: `ContactPlus [18, 27) x [6, 13)`, `ContactMinus [43, 52) x [6, 13)`, legs `Metal [8, 18) x [6, 13)`, `[8, 15) x [13, 30)`, `[15, 25) x [23, 30)`, `[52, 62) x [6, 13)`, `[55, 62) x [13, 30)`, `[45, 55) x [23, 30)`, and `20x7` host Silicon bar `[25, 45) x [23, 30)` with sparse `Acceptor` P-side (`[25, 35)`) and `Donor` N-side (`[35, 45)`) columns; `worldOverrides: { ...CANONICAL_LESSON_WORLD, pumpRate: 4 }` with zero `junctionBarriers`. Default probes `V_diode` `(24, 26) -> (46, 26)` and `I_diode` `(35, 22) -> (35, 31)` are unchanged.

`voltageMapMode: 'rho'` is added on `stepIndex 0` (`0 V`, `layers.voltageMap: true`) and `stepIndex 3` (`-6 V`, `layers.voltageMap: true`), and omitted on `stepIndex 1` (`0 V`, `activeDockTab: 'band'`) and `stepIndex 2` (`+13 V` forward bias) so stepping away from `'rho'` resets `session.voltageMapMode` to `'potential'`.

Checkpoint `6B-1`: `stepIndex 0` (`0 V`) and `stepIndex 3` (`-6 V`) window-averaged `depletionWidthCells` (`scripts/measure-core.ts`) must satisfy `W_dep(3) / W_dep(0) >= 1.6` alongside `W_dep(3) / W_dep(2) >= 1.6`, with `Charge rho` rendering on `stepIndex 0` and `stepIndex 3`.

---

# Curriculum Block C Geometry (`L10`)

Locked `70x40` `G0_planar_8ion` N-channel MOSFET registry for Phase `6C` (`Lesson L10`, `f9-mosfet-transistor`), promoted from the verified `PHYS-5` geometry into `buildF9MosfetScene(seed = 1, voltage = 6.0)` and `STAGE1_EXPERIMENTS` in `src/ui/experiments.ts`. The scene uses `worldOverrides: { ...CANONICAL_LESSON_WORLD }` (no `pumpRate` override), `scene.source = { voltage: 6.0, on: true }`, and the `26x13` device core `[22, 48) x [17, 30)` is mirrored by the `mosfet` stamp prefab in `src/ui/painter.ts`. Per `ADR-0021` Decision 6 this document records **zero measured coupled-run outputs**; measured `6C` tables live only in the `6C` ladder note.

## `f9-mosfet-transistor` (`L10`, `70x40`, `G0_planar_8ion`)

Half-open rects `[x0, x1) x [y0, y1)`:

| Region | Material | x0 | y0 | x1 | y1 |
| :--- | :--- | ---: | ---: | ---: | ---: |
| leftVacuumFlank | `Vacuum` | 24 | 19 | 30 | 21 |
| rightVacuumFlank | `Vacuum` | 40 | 19 | 46 | 21 |
| Source ContactMinus | `ContactMinus` | 6 | 17 | 14 | 25 |
| Source Metal lead | `Metal` | 14 | 17 | 24 | 25 |
| Source Metal P-body tie | `Metal` | 24 | 17 | 35 | 19 |
| Planar P-Well | `Silicon` (with sparse `Acceptor` ions) | 30 | 19 | 40 | 23 |
| N+ Source Donor | `Donor` | 24 | 21 | 30 | 25 |
| N+ Drain Donor | `Donor` | 40 | 21 | 46 | 25 |
| Surface inversion channel | `Silicon` | 30 | 23 | 40 | 25 |
| Drain Metal lead | `Metal` | 46 | 21 | 56 | 25 |
| Drain ContactPlus | `ContactPlus` | 56 | 17 | 64 | 25 |
| Gate oxide | `Insulator` | 28 | 25 | 42 | 27 |
| Insulated Gate | `ContactPlus` | 29 | 27 | 41 | 30 |

Sparse P-Well `Acceptor` coordinates (`8` sites, `40/40` P-Well cells resolve `resolveSparseHostCode === MaterialCode.Acceptor`, `20/20` surface channel cells resolve `MaterialCode.Silicon`):

| j | i |
| ---: | :--- |
| 19 | 31, 34, 37, 39 |
| 21 | 31, 34, 37, 39 |

Probes (`defaultProbes`, exact order; `V_channel` must stay at index `0` for the Band profile and X-Y oscillation pairing):

| Index | Label | Type | Endpoints (site coords) | Notes |
| ---: | :--- | :--- | :--- | :--- |
| 0 | `V_channel` | voltmeter | `(26, 24) -> (44, 24)` | horizontal Source–channel–Drain cut; `1.15x` bounded (`<= 6.90 V` at `V_DS = 6.0 V`) |
| 1 | `V_gs` | voltmeter | `(10, 21) -> (35, 28.5)` | Source-referenced Gate potential (`V_GS`; not source-voltage bounded) |
| 2 | `I_DS` | ammeter | `(51, 25) -> (51, 21)` | `y1 < y0` gives `+A` Drain current; all `20/20` `[-2..+2]` cells over `y in [21, 25)` lie inside Drain `Metal` |

### `L10` (`f9-mosfet-transistor`) storyboard (`stepIndex 0..3`, `70x40`)

All steps use explicit 10-key `layers` and omit `voltageMapMode` / `scopeAvgSteps` / `scopeTimePerDiv` (resetting to `'potential'` / `512` / `1.0`); `showPrediction` is only on `stepIndex 3`.

| stepIndex | id | label | shortLabel | cameraRect | spotlightRect | protectRects | sourceVoltage | gateVoltage | activeDockTab | scopeMode | callout (`id` @ `targetCell`) |
| ---: | :--- | :--- | :--- | :--- | :--- | :--- | ---: | ---: | :--- | :--- | :--- |
| 0 | `step-1` | `1. Normally-Off Blocking State (V_GS = 0 V)` | `1. Cutoff (V_GS = 0 V)` | `{17, 14, 53, 34}` | `{24, 19, 45, 26}` | `[{24, 17, 45, 24}, {28, 25, 41, 29}]` | `6.0` | `0.0` | `band` | `yt` | `c1-cutoff` @ `{35, 24}` |
| 1 | `step-2` | `2. Capacitive Field & Hole Depletion Beneath the Oxide (V_GS = +2.0 V)` | `2. Depletion (+2.0 V)` | `{21, 16, 49, 32}` | `{28, 19, 41, 29}` | `[{24, 17, 45, 24}, {28, 25, 41, 29}]` | `6.0` | `2.0` | `scope` | `yt` | `c2-depletion` @ `{35, 25}` |
| 2 | `step-3` | `3. Surface Inversion & Channel Conduction (V_GS = +7.0 V)` | `3. Inversion (+7.0 V)` | `{19, 15, 52, 33}` | `{24, 21, 45, 26}` | `[{24, 17, 51, 24}, {28, 25, 41, 29}]` | `6.0` | `7.0` | `scope` | `yt` | `c3-inversion` @ `{35, 24}` |
| 3 | `step-4` | `4. MOSFET I-V Output Characteristics` | `4. MOSFET I-V Curves` | `{0, 0, 70, 40}` | `null` | `[{6, 17, 63, 24}, {28, 25, 41, 29}]` | `6.0` | `7.0` | `scope` | `xy` | `c4-iv-curves` @ `{35, 24}` |

Layer keys on every step: `freeElectrons`, `bondingElectrons`, `vacancies`, `nucleiVibration`, `electricField`, `magneticField`, `voltageMap`, `energyFlow`, `surfaceCharge`, `currentDensity` (`stepIndex 0` uses `{ freeElectrons: true, bondingElectrons: false, vacancies: true, nucleiVibration: false, electricField: false, magneticField: false, voltageMap: true, energyFlow: false, surfaceCharge: false, currentDensity: false }`; `stepIndex 1` enables `bondingElectrons`, `electricField`, `surfaceCharge`; `stepIndex 2` enables `electricField`, `surfaceCharge`, `currentDensity`; `stepIndex 3` enables `electricField`, `voltageMap`, `currentDensity` and sets `showPrediction: true`).

## Checkpoint `6C-1`

The `mosfet` stamp prefab in `#stamp-select` matches this lesson's verified `26x13` `G0_planar_8ion` device core (`[22, 48) x [17, 30)` when stamped at `(35, 23)`), including `8`-ion planar P-Well, `2`-cell `Silicon` surface channel, `Vacuum` isolation flanks, `2`-cell `Insulator` gate oxide, isolated `ContactPlus` Gate, and full-footprint `Vacuum` clearance over pre-existing substrates, so students can stamp working transistors in Sandbox Mode. The `npn-bjt` and `jfet` prefabs remain Phase `8.1` scope.
