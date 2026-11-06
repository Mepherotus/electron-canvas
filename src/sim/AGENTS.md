# AGENTS.md — Shared Schema, Setup & Frozen CPU Solver (`src/sim/`)

> **ADR-0021:** this directory is the shared TypeScript schema and setup layer (`materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng`, and the setup parts of `deposit`, `poisson`, `pump` and `diagnostics`). The CPU time-stepping solver here is frozen until the `GPU-ONLY` phases delete it: never change its behaviour, add features to it, or fix physics in it. Physics work belongs in `src/webgpu/stages/`. The rules below describe the code as it stands.

## Local Physics Invariants
- **Stability Gate**: Every time step must obey CFL ($\Delta t < \Delta x / v_{\max}$) and plasma frequency ($\omega_p \Delta t \le 0.2$).
- **Yee FDTD Grid**: Maxwell equations evolve $E_x, E_y, B_z$ on a staggered Yee grid with slowed light speed (`DEFAULT_WORLD.c = 10`; lessons use `c = 5` via `CANONICAL_LESSON_WORLD`).
- **Interface Permittivity**: Inter-cell permittivity uses harmonic mean across dielectric/conductor faces.
- **Charge Conservation**: Current deposition strictly follows Esirkepov discrete continuity.
- **Holes**: Holes are empty covalent bond slots in the lattice, NEVER autonomous particles.
- **Boundaries**: Outer grid boundaries enforce first-order Mur ABC with perimeter magnetic damping sponge.

<!-- REFACTOR-GUARDRAILS-2026-10 -->
## Simulation Core Refactoring Guardrails (October 2026)

- **No Float-Threshold Feature Switching**: Never use continuous parameters like `world.coreRadius > 0.3001` as covert boolean switches. Use explicit solver regime properties on `WorldSettings` (`dampedWall`, `mirrorBoundaryCore`, `wallRestitution`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`).
- **Symplectic Singularity & Radial Cutoff Parity**: Both `Engine.stagePush()` and `Engine.energy()` in `src/sim/engine.ts` MUST enforce the exact same distance-squared guard (`if (distSq <= 1e-24) continue;`) in their 3x3 neighbor loops so potential energy accounting matches force integration to machine precision.
- **t=0 Local Charge Neutrality**: In `src/sim/bonds.ts` (`populate`), initialize donor free electrons at exact host nucleus centers `(i + 0.5, j + 0.5)` so `depositCharge` yields `rho = 0` across neutral semiconductor regions during `solvePoissonInit`. Metallic conduction electrons use a compact jitter around the site centre in the `dampedWall` regime (ADR-0019 amendment).
- **Isotropic Stencils**:
  - Compute `fermiDegeneracyForce` (`src/sim/forces.ts`) using an inline 3x3 smoothed gradient over `rho` rather than a 1-cell 2x2 finite difference.
  - Use the 4-color 9-point isotropic Mehrstellen stencil (`(4 * (N + S + E + W) + (NE + NW + SE + SW) - 20 * C) / (6 * dx * dx)`) in `relaxDirichletPhi` (`src/sim/poisson.ts`).
- **No Parity Obligation**: CPU/GPU parity is retired under ADR-0021. Moving retained setup code out of solver files is allowed; physics changes here are not.
