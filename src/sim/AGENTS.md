# AGENTS.md — Shared Schema & Setup (`src/sim/`)

**ADR-0021:** this directory is the shared schema and setup layer (`materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng`, `simState`, `setupGrid`, and the setup parts of `deposit`, `poisson`, `pump` and `diagnostics`). It never advances simulated time; physics time-stepping lives in `src/webgpu/stages/`.

- **Regime flags:** never use continuous parameters like `world.coreRadius > 0.3001` as covert switches. Use `WorldSettings` regime properties (`dampedWall`, `mirrorBoundaryCore`, `wallRestitution`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`).
- **Slowed light:** `DEFAULT_WORLD.c = 10`; lessons use `c = 5` through `CANONICAL_LESSON_WORLD`.
- **Solver details:** a single uniform `eps0`; outer boundaries use first-order Mur ABC with a perimeter magnetic damping sponge.
- **Singularity guard:** `pushElectrons` (`src/webgpu/stages/push.ts`) and `snapshotEnergy` (`src/webgpu/evaluators.ts`) enforce the same guard (`r2R <= 1e-24` / `distSq <= 1e-24`) in their 3x3 neighbor loops, so potential energy matches force integration.
- **t=0 neutrality:** `populate` in `src/sim/bonds.ts` puts donor free electrons at host nucleus centers `(i + 0.5, j + 0.5)`, so `depositCharge` yields `rho = 0` in neutral regions during `solvePoissonInit`. Metallic conduction electrons use a compact jitter around the site centre in the `dampedWall` regime (ADR-0019 amendment).
- **Isotropic stencils & Fermi pair energy:** `relaxDirichletPhi` (`src/sim/poisson.ts`) uses `(4 * (N + S + E + W) + (NE + NW + SE + SW) - 20 * C) / (6 * dx * dx)`. Fermi degeneracy pressure in `pushElectrons` (`src/webgpu/stages/push.ts`) differentiates the walkable-area (`A_g`) free-electron pair energy stored in `rho[nRho .. 2 * nRho)` with each particle's own snapped CIC weights removed (no 3x3 Sobel gradient over net `rho`).
