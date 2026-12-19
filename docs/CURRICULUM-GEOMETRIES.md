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
