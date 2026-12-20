# Curriculum Geometries — RC Filters (`L12` / `L13`)

Locked geometry, probe, world, and drive registry for Phase `6D` (`Lessons L12 – L13`), generalized in Phase `6.0`. The scene builders live in `tests/long/helpers/rcFilterScenes.ts` and are promoted into `src/ui/experiments.ts` by `6D`. Per `ADR-0021` Decision 6 this document records **zero measured coupled-run outputs**; measured Phase `6.0` tables live only in the `6.0` ladder note.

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
