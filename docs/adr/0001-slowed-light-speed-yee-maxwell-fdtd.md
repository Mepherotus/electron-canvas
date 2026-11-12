# ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/field.ts`, `src/webgpu/stages/fields.ts`, `src/sim/world.ts`

## Context
Pure electrostatic Poisson solvers ($\nabla^2 \phi = -\rho/\varepsilon_0$) cannot model electromagnetic wave propagation, self-inductance, or Poynting energy flow ($\mathbf{S} = (\mathbf{E} \times \mathbf{B})/\mu_0$). Conversely, simulating physical light speed ($c = 3 \times 10^8\text{ m/s}$) requires sub-femtosecond time steps, rendering interactive visualization impossible.

## Decision
Evolve the full 2D electromagnetic fields ($E_x, E_y, B_z$) on a staggered Yee lattice using standard Maxwell leapfrog time-advancement. Slow the numerical light speed to $c \in [5, 10]$ so electromagnetic waves travel across the canvas in dozens of frames while remaining $5\times$ to $10\times$ faster than electron drift speed.

## Rejected Alternatives (Do Not Repeat)
- Electrostatic Poisson-only solver: Rejected because it fundamentally precludes wave propagation, magnetic back-EMF in coils, and Poynting vector field visualization.
- Unscaled physical speed of light ($c = 3 \times 10^8$): Rejected because the Courant condition would force $\Delta t \approx 10^{-15}\text{ s}$, requiring billions of steps per second to show visible particle motion.

## Consequences & Invariants
- All world configurations must satisfy the light Courant condition: $c \cdot \Delta t \cdot \sqrt{2} / \Delta x \le 1.0$.
- Electron velocities must remain non-relativistic with respect to the slowed speed of light ($v_{\max} \le 0.1c$) to maintain causal separation between field propagation and charge drift.

## Amendment (November 2026) — CPU solver retirement
`src/sim/field.ts` is frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). This decision now applies to `src/webgpu/stages/fields.ts` alone.

## Amendment (November 2026) — Subluminal relativistic electron kinematics
Supersedes the non-relativistic electron speed ceiling ($v_{\max} \le 0.1c$) in Consequences & Invariants for particle time-stepping and initialization (`MAX_FREE_ELECTRON_SPEED` in `src/webgpu/stages/push.ts` is retired). `pushElectrons` and `borisPush` (`src/webgpu/stages/push.ts`) integrate proper velocity $\mathbf{u} = \gamma \mathbf{v}$ with $c = \text{params.c}$, `crossBarrier4Mom` (`src/webgpu/stages/push.ts`) enforces exact 4-momentum potential-step crossings, `WGSL_BOND_HELPERS` (`src/webgpu/stages/bonds.ts`) and `WGSL_PUMP` (`src/webgpu/stages/pump.ts`) apply proper-velocity kicks and relativistic electron momentum recoil (`electronMom`), `thermostatElectrons` (`src/webgpu/stages/thermostat.ts`) integrates a Dunkel–Hänggi relativistic Langevin process in proper-velocity space (`gammaEff`, `factor`), `sampleThermalElectronVel` and `addProperVel2D` (`src/sim/bonds.ts`) sample subluminal 2D Maxwell–Jüttner initial velocities, and `snapshotEnergy` / `snapshotMomentum` (`src/webgpu/evaluators.ts`) accumulate cancellation-free relativistic kinetic energy and momentum, guaranteeing $|\mathbf{v}| < c$ at all field strengths and temperatures while keeping the drift-vs-light check in `checkStability` (`src/sim/world.ts`) as an advisory world-configuration warning.
