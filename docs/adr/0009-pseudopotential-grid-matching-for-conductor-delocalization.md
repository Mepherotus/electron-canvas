# ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/world.ts`, `src/sim/forces.ts`, `src/ui/experiments.ts`

## Context
In early simulation builds, positive nuclei placed at site centers $(i+0.5, j+0.5)$ deposited positive charge onto the Yee grid at $\Delta x = 0.5$, producing an attractive electrostatic grid Coulomb well of depth $\approx 0.50\text{ V}$. Under `displacementOnly` scattering, subtracting the static core potential removed physical short-range core repulsion, trapping $57.9\%$ of conduction electrons permanently at rest in local lattice sites.

## Decision
Configure conductor circuit presets with `latticeScattering: 'full'` and grid-matched pseudopotential parameters (`coreRepulsion: 0.45`, `coreRadius: 0.50`). The soft repulsive core potential cancels the static Yee-grid Coulomb well of the nucleus, reducing single-site electron trapping from $57.9\%$ to $<0.6\%$ and enabling fluid, collective conduction drift around closed circuits under battery bias.

## Rejected Alternatives (Do Not Repeat)
- Artificial thermal agitation or velocity randomization: Rejected because it introduces non-physical heating and obscures true Fermi-Dirac conduction dynamics.
- Fictitious collision-rate knobs (Drude models): Rejected because macroscopic collision knobs violate the fundamental first-principles mandate of the project.

## Consequences & Invariants
- Default circuit presets (`f1`, `f2`, `f3`, `f4`, `f5`, `sandbox`) must use `latticeScattering: 'full'` with grid-matched parameters ($U_0 = 0.45, \sigma = 0.50$).
- Code modifications affecting core potential radii or grid cell spacing ($\Delta x$) must re-verify electron delocalization percentage ($>98\%$ mobile).

## Amendment (October 2026)
Continuous physical parameters `coreRadius` and `coreRepulsion` now strictly model the physical Gaussian pseudopotential $U(r) = U_0 \exp(-r^2 / \sigma^2)$ without functioning as implicit boolean switches. Simulation solver regimes (such as `dampedWall`, `mirrorBoundaryCore`, `wallRestitution`, `ribbonTransfer`, `dirichletRelaxation`, and `junctionBarriers`) are configured explicitly on `WorldSettings` and resolved by `resolveWorldSettings()`, decoupling physical core geometry from algorithmic solver behavior while maintaining 100% backward compatibility with legacy presets.
Interactive lesson presets (`STAGE1_EXPERIMENTS` in `src/ui/experiments.ts`) standardize onto `CANONICAL_LESSON_WORLD` (`latticeScattering: 'displacementOnly'`, `coreRadius: 0.50`, `coreRepulsion: 0.45`, `heatExchangeRate: 0.10`, `fermiPressure: 0.60`), eliminating static background core barriers between contacts and wires while preserving $>98\%$ conduction electron delocalization and damping macroscopic Langmuir plasma oscillations.

## Amendment (November 2026) — Documentation audit
- The Decision's `latticeScattering: 'full'` for circuit presets and the Consequences list (`f1`–`f5`, `sandbox` with $U_0 = 0.45$) are superseded by the October amendment: lessons inherit `CANONICAL_LESSON_WORLD` (`latticeScattering: 'displacementOnly'`, `coreRadius: 0.50`, `coreRepulsion: 0.45`) from `src/ui/experiments.ts`, and individual presets override only what they teach (for example `f5-inductor` uses `coreRepulsion: 0.20`). The delocalization re-verification requirement still applies whenever core radius, core repulsion or $\Delta x$ change.

## Amendment (November 2026) — CPU solver retirement
`src/sim/forces.ts` is frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). This decision now applies to the WebGPU push stage (`src/webgpu/stages/push.ts`); world defaults stay in `src/sim/world.ts`.

## Amendment (November 2026) — `f5-inductor` canonical delocalization

The October amendment's example exception (`f5-inductor` using `coreRepulsion: 0.20` with `relaxCoupling: 0.05`) is superseded. `f5-inductor` now inherits `CANONICAL_LESSON_WORLD` unchanged (`latticeScattering: 'displacementOnly'`, `coreRadius: 0.50`, `coreRepulsion: 0.45`, `heatExchangeRate: 0.10`, `fermiPressure: 0.60`) in `src/ui/experiments.ts`, and its 1-turn, 8-site-wide, 45°-chamfered C-loop places both `ContactMinus` and `ContactPlus` pads outside the 258-site hollow `Vacuum` core. The `>98%` delocalization re-verification requirement applies to this new geometry.
