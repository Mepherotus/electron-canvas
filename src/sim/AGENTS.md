# AGENTS.md — Shared Schema, Setup & Frozen CPU Solver (`src/sim/`)

**ADR-0021:** this directory is the shared schema and setup layer (`materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng`, and the setup parts of `deposit`, `poisson`, `pump` and `diagnostics`). The CPU time-stepping solver here is frozen until the `GPU-ONLY` phases delete it, so physics work belongs in `src/webgpu/stages/`. Moving retained setup code out of solver files is allowed. The rules below describe the code as it stands.

- **Regime flags:** never use continuous parameters like `world.coreRadius > 0.3001` as covert switches. Use `WorldSettings` regime properties (`dampedWall`, `mirrorBoundaryCore`, `wallRestitution`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`).
- **Slowed light:** `DEFAULT_WORLD.c = 10`; lessons use `c = 5` through `CANONICAL_LESSON_WORLD`.
- **Solver details:** harmonic-mean inter-cell permittivity at dielectric/conductor faces; outer boundaries use first-order Mur ABC with a perimeter magnetic damping sponge.
- **Singularity guard:** `Engine.stagePush()` and `Engine.energy()` enforce the same guard (`if (distSq <= 1e-24) continue;`) in their 3x3 neighbor loops, so potential energy matches force integration.
- **t=0 neutrality:** `populate` in `src/sim/bonds.ts` puts donor free electrons at host nucleus centers `(i + 0.5, j + 0.5)`, so `depositCharge` yields `rho = 0` in neutral regions during `solvePoissonInit`. Metallic conduction electrons use a compact jitter around the site centre in the `dampedWall` regime (ADR-0019 amendment).
- **Isotropic stencils:** `fermiDegeneracyForce` (`src/sim/forces.ts`) uses an inline 3x3 smoothed gradient over `rho`. `relaxDirichletPhi` (`src/sim/poisson.ts`) uses `(4 * (N + S + E + W) + (NE + NW + SE + SW) - 20 * C) / (6 * dx * dx)`.
