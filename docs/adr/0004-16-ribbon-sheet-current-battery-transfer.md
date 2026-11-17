# ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/deposit.ts`, `src/webgpu/stages/deposit.ts`, `src/sim/pump.ts`

## Context
In a closed circuit, an electron pump transfers electrons from the positive contact across the battery interior to the negative contact. If an electron is moved non-locally without depositing current along its path, Gauss's law is violated; conversely, depositing the non-local move along a single line segment creates an intense, artificial current spike that radiates high-frequency cylindrical shockwaves across the Yee grid.

## Decision
Decompose non-local electron transfer current into a 16-ribbon sheet current distribution (`depositRibbonTransfer`). When an electron is transferred across contacts, its charge current is divided equally across 16 parallel horizontal ribbons spanning the vertical aperture between contacts. Each ribbon carries $q/16$ along an orthogonal 3-segment path ($x_0, y_0 \rightarrow x_0, y_m \rightarrow x_1, y_m \rightarrow x_1, y_1$), perfectly preserving charge continuity while spreading electromagnetic flux across a smooth spatial sheet.

## Rejected Alternatives (Do Not Repeat)
- Instantaneous particle teleportation without current deposition: Rejected because it leaves an uncompensated dipole charge defect, blasting massive electric field gradients across the domain.
- Single line-segment diagonal deposition: Rejected because concentrated current in a single cell column excites resonant cylindrical shockwaves that drown out physical electromagnetic signals.

## Consequences & Invariants
- Any non-local electron pump move where $\Delta x^2 + \Delta y^2 > 2.25$ must invoke `depositRibbonTransfer` rather than single-segment deposition.
- Both CPU and GPU engines must implement identical 16-ribbon aperture paths and weights.

## Amendment (October 2026)
16-ribbon sheet current deposition (`depositRibbonTransfer`) is now governed by the explicit solver regime property `ribbonTransfer?: boolean` on `WorldSettings` (resolved by `resolveWorldSettings`), replacing the legacy implicit threshold check `coreRadius > 0.3001`. When `ribbonTransfer` is enabled (defaulting to true when `dampedWall` or `coreRadius > 0.3001`), non-local electron moves with $\Delta x^2 + \Delta y^2 > 2.25$ route through `depositRibbonTransfer`; when disabled, non-local moves route through standard segment deposition.

## Amendment (November 2026) — CPU solver retirement
The requirement that both engines implement identical ribbon paths and weights lapses under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). The 16-ribbon transfer remains binding on `src/webgpu/stages/pump.ts` and `src/webgpu/stages/deposit.ts`; `src/sim/pump.ts` and `src/sim/deposit.ts` are frozen.

## Amendment (November 2026) — Retirement of GPU 16-ribbon sheet current in favor of continuous Thevenin bridge closure
Supersedes the GPU 16-ribbon transfer requirement in Decision, the October 2026 amendment, and the November 2026 "CPU solver retirement" amendment:
- `ribbonCharge` and the `paramRibbonTransfer()` `moveSq > 2.25` branch in `src/webgpu/stages/deposit.ts` are retired; `depositParticles` routes every particle segment through `depositLinearPath`, and `depositConvert` folds persistent continuous pad reservoir density `rho[2u * nRho + idx]` into `rho[0 .. nRho)`.
- Non-local single-step inter-pad particle teleports are superseded by smooth continuous external circuit current injection (`solveTheveninDrive` and `applyBridgeDrive` in `src/webgpu/stages/fields.ts`, built from `buildElectrodeDriveData` in `src/sim/psu.ts`) paired with strictly local zero-monopole-jump carrier swaps inside each conduction pad (`PadReservoirStage` / `runPadReservoir` in `src/webgpu/stages/pump.ts`). Frozen host files `src/sim/deposit.ts` and `src/sim/pump.ts` await cleanup in `PHYS-1B2`.

## Amendment (November 2026) — Retire `ribbonTransfer` GPU flag and host pump scaffolding
Supersedes the October 2026 amendment's `ribbonTransfer` regime flag on the GPU and the "Frozen host files await cleanup in `PHYS-1B2`" clause:
- `SIM_FLAG_RIBBON_TRANSFER` (bit 3), `paramRibbonTransfer()` (`src/webgpu/wgsl/common.ts`), and the `SimParamsValues.ribbonTransfer` field (`src/webgpu/layout.ts`) are deleted; bit 3 of `SimParams._pad0` stays reserved `0`. `ribbonTransfer` on `WorldSettings` (`src/sim/world.ts`) remains only for `v: 1`/`v: 2` snapshot round-trips and no longer reaches the GPU.
- `src/sim/pump.ts` drops its `ContactSite` slices (`minusSites`/`plusSites`/`activeLowSites`/`activeHighSites`), masks, and host `lastVMeas`; `src/webgpu/state.ts` drops the `pumpAux`/`minusSites` buffers. Continuous Thevenin bridge closure and `PadReservoirStage` remain the only energy-transfer mechanism.
