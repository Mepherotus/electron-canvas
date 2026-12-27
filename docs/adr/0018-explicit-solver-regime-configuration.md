# ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/world.ts`, `src/sim/engine.ts`, `src/sim/forces.ts`, `src/webgpu/layout.ts`, `src/webgpu/state.ts`

## Context
Previously, several disparate solver mechanisms were implicitly toggled on a magic floating-point threshold `coreRadius > 0.3001` (covertly named "dampedWall" or "legacy vs modern" mode):
1. Outer magnetic boundary sponge damping (`stageHalfB`, `stageAdvanceE`).
2. Periodic mirror boundary core repulsion on empty vacuum neighbors (`stagePush`).
3. Normal boundary reflection velocity restitution (`stagePush`, hardcoded to 0.35).
4. 16-ribbon sheet current distribution for non-local electron pump transfer (`stageDeposit`).
5. Red-Black SOR Poisson potential relaxation and longitudinal curl-preserving E field coupling (`stageAdvanceE`, `syncElectrodes`).
6. Conductor-to-P-doped reverse-bias potential barriers (`transitionDelta`).

Keying macroscopic solver algorithms to a continuous physical parameter (`coreRadius`) violated the clean separation between physical material parameters and discrete numerical solver regimes. Adjusting core radius for short-range repulsion modeling inadvertently switched on or off whole solver subsystems, and prevented configuring elastic specular walls alongside modern multi-ribbon battery transfer.

## Decision
1. **Explicit Optional Regime Properties on `WorldSettings`**:
   Add explicit optional regime properties to `WorldSettings`:
   - `dampedWall?: boolean`: controls boundary magnetic sponge damping.
   - `mirrorBoundaryCore?: boolean`: controls periodic image core repulsion along conductor walls.
   - `wallRestitution?: number`: multiplier applied to normal velocity on wall reflections (default 0.35 when damped, 1.0 when specular).
   - `ribbonTransfer?: boolean`: distributes non-local pump transfer current across 16 horizontal ribbons.
   - `dirichletRelaxation?: boolean`: runs Red-Black SOR potential relaxation for Dirichlet electrodes.
   - `junctionBarriers?: boolean`: enforces the +1.0 eV barrier for conductor-to-P-doped interfaces in reverse bias.

2. **Backward-Compatible Defaulting via `resolveWorldSettings`**:
   Export `resolveWorldSettings(w?: Partial<WorldSettings>): WorldSettings` from `src/sim/world.ts`.
   When any regime property is omitted, it defaults from `(w?.dampedWall ?? ((w?.coreRadius ?? DEFAULT_WORLD.coreRadius) > 0.3001))`.
   This guarantees 100% backward compatibility with all existing tests, presets, and serialized URLs without requiring changes to existing configuration objects.

3. **Replaced Raw Magic Checks**:
   Replace all raw `coreRadius > 0.3001` checks in `src/sim/engine.ts` with explicit checks on `this.world` regime flags (`this.world.dampedWall`, `this.world.mirrorBoundaryCore`, `this.world.ribbonTransfer`, `this.world.dirichletRelaxation`, `this.world.junctionBarriers`), and replace hardcoded `0.35` velocity damping with `this.world.wallRestitution ?? (this.world.dampedWall ? 0.35 : 1.0)`.

4. **WebGPU Layout Constant & Lockstep State Packing**:
   Export `SIM_PARAMS_USE_PINNED_PHI_OFFSET = 136` from `src/webgpu/layout.ts` and use it in `WebGPUEngine.uploadPhi()`, avoiding raw magic literal offsets. Maintain exact `SIM_PARAMS_SIZE = 144` and 16-byte alignment invariants in WGSL compute layouts.

## Rejected Alternatives (Do Not Repeat)
- Retaining float-threshold switching (`coreRadius > 0.3001`): Rejected because continuous physical potential parameters must never serve as disguised boolean feature flags.
- Expanding WGSL `SimParams` beyond 144 bytes: Rejected because 144 bytes is the strictly enforced 16-byte aligned stride ceiling across mobile GPU uniform buffers.

## Consequences & Invariants
- Continuous parameters like `coreRadius` and `coreRepulsion` strictly model continuous physics ($U(r) = U_0 \exp(-r^2 / \sigma^2)$).
- Solver regime behavior is fully observable and independently configurable in both CPU and WebGPU engines.
- `resolveWorldSettings` preserves bit-exact regression parity for all legacy presets and tests.

## Amendment (October 2026) — Regime flags on the GPU
- `SimParams._pad0` (byte offset 136) is a flag word (`packSimFlags` in `src/webgpu/layout.ts`): bit 0 `usePinnedPhi`; bits 1-5 `dampedWall`, `mirrorBoundaryCore`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers` stored as overrides relative to the legacy default `coreRadius > 0.3001` (so default params still pack as `0`); bit 6 plus bits 8-23 a custom `wallRestitution`; bit 7 PSU reverse-bias pump regulation.
- WGSL decodes them with `paramUsePinnedPhi()`, `paramDampedWall()`, `paramMirrorBoundaryCore()`, `paramRibbonTransfer()`, `paramDirichletRelaxation()`, `paramJunctionBarriers()` and `paramWallRestitution()` (`WGSL_GROUP0`). All CPU (`src/sim/engine.ts`, `src/sim/forces.ts`, `src/sim/bonds.ts`, `src/sim/bondDynamics.ts`, `src/sim/pump.ts`) and WebGPU (`src/webgpu/stages/fields.ts`, `src/webgpu/stages/push.ts`, `src/webgpu/stages/deposit.ts`, `src/webgpu/stages/bonds.ts`, `src/webgpu/stages/pump.ts`, `src/webgpu/state.ts`) physics stages read these explicit resolved regime flags rather than branching on raw `coreRadius > 0.3001`.
- Both CPU (`src/sim/bondDynamics.ts`) and WebGPU (`src/webgpu/stages/bonds.ts`) preserve continuous particle coordinates (`e.pos`) across all freeing, capture, and hopping branches without position snapping.

## Amendment (November 2026) — Documentation audit
- **Junction barrier height:** `junctionBarriers` enforces a +6.0 eV conductor-to-P-doped barrier (`transitionDelta`, `src/sim/forces.ts`), not +1.0 eV as Decision 1 states.
- **Relaxation scheme:** `dirichletRelaxation` runs the 4-color 9-point Mehrstellen relaxation of ADR-0019, not Red-Black SOR.
- **Flag bit 7:** `SIM_FLAG_PUMP_REVERSE_REGULATION` is still packed and unpacked for layout stability but is read by neither pump since the contact recirculator (ADR-0006) removed reverse-bias sniffing. Treat bit 7 as reserved.
- **Legacy default:** `DEFAULT_WORLD.coreRadius` is `0.3`, below the `0.3001` threshold, so raw `DEFAULT_WORLD` resolves to the undamped closed-box regime while lessons (`coreRadius: 0.50`) resolve to the damped regime.

## Amendment (November 2026) — CPU solver retirement
The CPU `Engine` stops being a consumer of the regime flags under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). `resolveWorldSettings` (`src/sim/world.ts`) and explicit regime flags stay in the TypeScript setup layer and keep driving `src/webgpu/layout.ts` and `src/webgpu/state.ts`. "Bit-exact regression parity" in the Consequences refers to CPU history and sets no requirement on new work.

## Amendment (November 2026) — Elastic wall default in the damped regime
Supersedes Decision 1 and Decision 3 regarding the damped-regime `wallRestitution` default: `resolveWorldSettings` (`src/sim/world.ts`), `packSimFlags` and `unpackSimParams` (`src/webgpu/layout.ts`), `paramWallRestitution` (`src/webgpu/wgsl/common.ts`), and `GpuState.create` (`src/webgpu/state.ts`) now default `wallRestitution` to elastic unity (`1.0`) regardless of `dampedWall`, while preserving explicit `wallRestitution` overrides in `SimParams._pad0` (`SIM_FLAG_WALL_RESTITUTION` and `SIM_FLAG_WALL_RESTITUTION_SHIFT`).

## Amendment (November 2026) — Reserved `_pad0` bits after scaffolding retirement
Supersedes the October 2026 "Regime flags on the GPU" bit list and the November 2026 audit's bit-7 note:
- `SimParams._pad0` now packs only bit 0 `usePinnedPhi`, bits 1 (`dampedWall`), 2 (`mirrorBoundaryCore`), 4 (`dirichletRelaxation`), 5 (`junctionBarriers`) as overrides relative to `coreRadius > 0.3001`, bit 6 plus bits 8-23 `wallRestitution`, and bit 24 `hasElectrodes`. Bits `3`, `7`, `25`, and `26` stay reserved `0`.
- `SIM_FLAG_RIBBON_TRANSFER`, `SIM_FLAG_PUMP_REVERSE_REGULATION`, `SIM_FLAG_CONTACT_UNSTICKING`, and `SIM_FLAG_PUMP_INTERIOR_REPLENISH` plus `paramRibbonTransfer()`, `paramContactUnsticking()`, and `paramPumpInteriorReplenish()` (`src/webgpu/wgsl/common.ts`) are deleted. `WorldSettings.ribbonTransfer`, `contactUnsticking`, and `pumpInteriorReplenish` remain in `src/sim/world.ts` solely for `v: 1`/`v: 2` snapshot round-trips.

## Amendment (November 2026) — PHYS-2B homojunction contacts
Supersedes the November 2026 audit's "+6.0 eV conductor-to-P-doped barrier" note and Decision 1's use of `junctionBarriers` for semiconductor device physics. `transitionDelta` (`src/webgpu/stages/push.ts`) no longer branches on `paramJunctionBarriers()` or the retired `isPDopedSite` / `isIntrinsicSemiconductorCode` / `isPAcceptorCode` contact sniffer; the flag, `SIM_FLAG_JUNCTION_BARRIERS` and `WorldSettings.junctionBarriers` stay packed for `v: 1`/`v: 2` round-trips until `PHYS-3` retires the schema field. Heterojunction transport instead resolves `effectiveHostCode` (raw, sparse dopant, or virtual code `9`), `effectiveSiteOffset`, and `fermiSiteDeficit`, and uses the time-reversal-symmetric `contactSaddleBoost` crest term in `crossBarrier4Mom` on `Conductor -> P-Acceptor` faces only.

## Amendment (November 2026) — Direct absolute `_pad0` regime bits (PHYS-3)
Supersedes the October 2026 "Regime flags on the GPU" bit list, every later `coreRadius > 0.3001` override clause (including the November 2026 "Reserved `_pad0` bits after scaffolding retirement" amendment), and the `junctionBarriers` round-trip retention clause of the November 2026 "PHYS-2B homojunction contacts" amendment.
- `packSimFlags` / `unpackSimParams` (`src/webgpu/layout.ts`) store absolute bits: bit 0 `usePinnedPhi`, bit 1 `dampedWall`, bit 2 `mirrorBoundaryCore`, bit 6 plus bits 8-23 `wallRestitution`, bit 24 `hasElectrodes`; bits 3-5, 7, 25 and 26 stay reserved `0`. The frozen default regime packs `6`.
- `paramDampedWall` and `paramMirrorBoundaryCore` (`src/webgpu/wgsl/common.ts`) read their bits directly. `paramDefaultRegime`, `paramRegimeFlag`, `paramDirichletRelaxation`, `paramJunctionBarriers`, `SIM_FLAG_DIRICHLET_RELAXATION` and `SIM_FLAG_JUNCTION_BARRIERS` are deleted.
- `WorldSettings` no longer carries `relaxCoupling`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`, `contactUnsticking` or `pumpInteriorReplenish`; `KNOWN_LEGACY_WORLD_KEYS` in `src/ui/share.ts` strips them from `v: 1`/`v: 2` snapshots. `resolveWorldSettings` defaults `dampedWall` and `mirrorBoundaryCore` to `true` and `wallRestitution` to `1.0` with no `coreRadius` inference.
- `relaxDirichletPhi` runs whenever conduction electrodes exist; `relaxPhiColor0..3` (`src/webgpu/stages/fields.ts`) runs every step unconditionally; `syncContactShielded` runs whenever nuclei exist; and the sole on-site `dir = 4` valence-bond topology replaces the `dir = 0..3` shared/dangling branches.

## Amendment (December 2026) — Continuous `U_band` supersedes discrete homojunction faces (`PHYS-5`)
Supersedes the `PHYS-2B` discrete `Semiconductor <-> Semiconductor` `transitionDelta` clause of the November 2026 "PHYS-2B homojunction contacts" amendment. `transitionDelta` (`src/webgpu/stages/push.ts`) now returns `0.0` for every real semiconductor-semiconductor face (`isSemiconductorCode` on both sides), and free-electron (`bound == 0u`) band offsets across real semiconductor hosts evolve through the continuous upward-only Hermite collar `bandOffsetInCell` / `bandForceAt` with `BAND_COLLAR_WIDTH` in `src/webgpu/stages/push.ts` (mirrored in `src/webgpu/stages/bonds.ts` and `src/webgpu/evaluators.ts`). Mixed faces where exactly one side is a real semiconductor use the clamped `faceTransitionDelta` at the crossing coordinate; virtual compensated `code 9` remains excluded from the collar. `bound == 1u` valence electrons keep `effectiveSiteOffset` / `blocksCrossInterfaceValence`, and `contactSaddleBoost` is unchanged. The `PHYS-1C` open-`Switch` `1e30` guard and `mFrom == mTo` early-out stay verbatim.
