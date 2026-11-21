# ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization
- **Status:** Accepted (CPU counterparts retired under ADR-0021)
- **Source Modules:** `src/sim/bonds.ts`, `src/sim/engine.ts`, `src/sim/forces.ts`, `src/sim/poisson.ts`, `src/webgpu/rngRef.ts`, `src/webgpu/wgsl/rng.ts`, `src/webgpu/stages/push.ts`, `src/webgpu/stages/fields.ts`

## Context
Three subtle numerical anisotropy and initialization artifacts affected grid-to-particle operators and CPU/WebGPU lockstep fidelity:

1. **Initial Sub-Cell Jitter & Singularity Asymmetries (Step 2.1)**:
   - Placing initial free/conduction donor electrons at jittered sub-cell offsets relative to their host nucleus at `(i + 0.5, j + 0.5)` produced non-zero Cloud-in-Cell (CIC) charge density $\rho \neq 0$ across macroscopically neutral semiconductor regions during `solvePoissonInit`, seeding spurious initial electrostatic fields.
   - `Engine.energy()` evaluated `coreInteraction()` at zero electron-nucleus separation without the `distSq <= 1e-24` coincidence guard present in `stagePush()`, and GPU `pushElectrons` lacked the `r2R <= 1e-24` guard.
   - Drawing both Box-Muller uniform variates $(u_1, u_2)$ from lanes `.x` and `.y` of a single `pcg4d` call introduced cross-lane correlation between radius and angle.

2. **Nyquist Checkerboard Modes in 1-Cell Fermi Pressure Gradients (Step 2.2)**:
   - Evaluating the Pauli degeneracy pressure gradient $\nabla \rho$ from a 1-cell $2 \times 2$ finite difference is blind to $45^\circ$ Nyquist checkerboard modes $(-1)^{i+j}$ and induces non-physical single-node self-force when a lone electron deposits charge onto its enclosing cell corners.

3. **Axial Anisotropy in 5-Point Laplace/Poisson Relaxation (Step 2.3)**:
   - The 5-point axial Laplace stencil ($\phi_{\text{new}} = \frac{1}{4}(N + S + E + W)$) has $O(h^2)$ leading truncation error proportional to $\partial_x^4 \phi + \partial_y^4 \phi$, causing equipotential contours around point charges and electrode corners to bulge along grid axes rather than remaining rotationally isotropic.
   - Upgrading to a 9-point stencil cannot be scheduled with a 2-color Red-Black pass (`(i + j) % 2`) because diagonal neighbors `(i ± 1, j ± 1)` share the same Red/Black parity (`(i ± 1 + j ± 1) % 2 === (i + j) % 2`), which causes read-write data races in parallel WGSL compute dispatches.

## Decision
1. **Exact Neutral Initialization, Coincidence Guard Parity & Decoupled Box-Muller (Step 2.1)**:
   - In `src/sim/bonds.ts` (`populate`), initialize donor free/conduction electrons at the exact site center `(i + 0.5, j + 0.5)` matching their host nucleus so CIC `depositCharge` yields $\rho = 0$ to machine precision across neutral semiconductor regions at $t = 0$.
   - In `src/sim/engine.ts` (`energy()`) and `src/webgpu/stages/push.ts` (`pushElectrons`), enforce the `distSq <= 1e-24` (`r2R <= 1e-24`) coincidence guard while preserving the continuous Gaussian core potential limit across the full $3 \times 3$ stencil.
   - In `src/webgpu/wgsl/rng.ts` (`normalPair`) and `src/webgpu/rngRef.ts`, draw $u_1$ and $u_2$ from two independent `pcg4d` calls using distinct stream offsets (`stream` and `stream + 1000u`).

2. **Bilinearly Interpolated $3 \times 3$ Sobel Fermi Gradient (Step 2.2)**:
   - In `src/sim/forces.ts` (`fermiDegeneracyForce`) and `src/webgpu/stages/push.ts` (`pushElectrons`), replace the 1-cell $2 \times 2$ difference with bilinear interpolation of the $3 \times 3$ Sobel-smoothed centered gradients (`[1, 2, 1]` transverse weights, `/ (8 * dx)` normalization) at the 4 corners of cell `(i0, j0)`, clamping neighbor node coordinates to `[0, nx] x [0, ny]`. This annihilates $(-1)^{i+j}$ checkerboard modes and single-node self-force while preserving $C^0$ continuity across cell boundaries.

3. **4-Color 9-Point Isotropic Mehrstellen Poisson Relaxation (Step 2.3)**:
   - In `src/sim/poisson.ts` (`relaxDirichletPhi`) and `src/webgpu/stages/fields.ts` (`relaxPhiColor0`..`relaxPhiColor3`), upgrade the homogeneous and inhomogeneous potential relaxation from the 5-point axial stencil to the $O(h^4)$-isotropic 9-point Mehrstellen stencil:
     $$\phi_{\text{new}} = \frac{4(N + S + E + W) + (NE + NW + SE + SW) + 6 \Delta x^2 \rho / \epsilon_0}{20}$$
   - Execute each SOR sweep via a race-free **4-color Gauss-Seidel schedule** (`color = (i & 1) | ((j & 1) << 1)`, 4 sub-passes per iteration) so no two nodes of the same color are axial or diagonal neighbors.
   - Always clamp neighbor coordinates `ni = clamp(i + di, 0, nx)` and `nj = clamp(j + dj, 0, ny)` before computing 1D array indices, preserving all Dirichlet pinned electrode nodes (`nodeElectrodeId > 0`) and boundary conditions without row-wrapping or out-of-bounds reads.

## Rejected Alternatives (Do Not Repeat)
- Running a 9-point stencil in-place under a 2-color Red-Black schedule: Rejected because diagonal neighbors `(i ± 1, j ± 1)` have identical `(i + j) & 1` parity, creating non-deterministic GPU read-write data races across workgroups.
- Computing 1D neighbor index offsets (`idx ± stride ± 1`) without coordinate clamping: Rejected because boundary evaluations can wrap across rows or read out of bounds.
- Hard step cutoffs (`if (distSq >= rCutSq) continue;`) on the Gaussian core potential: Rejected because discontinuous step cutoffs inject non-physical impulse energy and violate symplectic conservation in closed boxes.

## Consequences & Invariants
- Neutral semiconductor lattices initialize with $\rho = 0$ to machine precision prior to external bias application.
- Degeneracy pressure gradients are rotationally isotropic and free of Nyquist checkerboard self-forces.
- Electrostatic potential relaxation is rotationally isotropic ($O(h^4)$ Laplace rotational invariance) and completely data-race-free across CPU and WebGPU compute pipelines.

## Amendment (October 2026)
- In `src/sim/bonds.ts` (`populate`), `Donor` free electrons initialize at the exact site center `(i + 0.5, j + 0.5)` matching their host nucleus while metallic conduction electrons (`Metal`, `ContactPlus`, `ContactMinus`, `Switch`) sample a compact jittered offset `i + 0.5 + (rng.next() - 0.5) * 0.15` around `(i + 0.5, j + 0.5)` when `dampedWall` is true (`[i, i + 1) x [j, j + 1)` when `dampedWall` is false, 1 electron per host cell) so `t = 0` starts near local charge neutrality without launching a step-0 Langmuir plasma wave, and the 64 dormant reservoir electrons (`bound = 2`) are spawned only when `conductionElectrodes.length === 1` (single-electrode vacuum field emission).
- In `src/sim/forces.ts` (`coreInteraction`) and `src/webgpu/stages/push.ts` (`pushElectrons`), the nuclear reaction force in `displacementOnly` mode (`latticeMode == 1u`) enforces the exact canonical Hamiltonian force `Fn = -dU/dR_k = -fR` (`Fe = -dU/dr_e = fR - fS`, with `+fS` absorbed by the fixed crystal frame `s_k`).

## Amendment (November 2026) — CPU solver retirement
`src/sim/forces.ts` and the stepping path of `src/sim/poisson.ts` are frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). Neutral initialization in `src/sim/bonds.ts` (`populate`) stays in the TypeScript setup layer. The `distSq <= 1e-24` coincidence guard shared by `Engine.energy()` and `pushElectrons` must carry over to the GPU energy evaluator that ADR-0021 requires.

## Amendment (November 2026) — Walkable-area free-electron pair-energy Fermi force
Supersedes Decision 2 (Step 2.2, 3x3 Sobel net-`rho` Fermi gradient):
- The 3x3 Sobel gradient over net $\rho$ (including nuclei and bound electrons) and `MAX_FERMI_FORCE` were non-conservative, heating undriven closed boxes.
- `depositParticles` and `depositConvert` (`src/webgpu/stages/deposit.ts`, plus on-demand `refreshFreeDensity` in `src/webgpu/engine.ts`) accumulate raw snapped CIC weights $Q_{f,g}$ of free electrons (`bound == 0u`) in `rho[nRho .. 2 * nRho)`, converting node coordinates via exact integer multiply `u = pos * f32(kN)` with `kN = max(2, i32(round(1.0 / params.dx)))` (`checkStability` in `src/sim/world.ts` enforces `1 / dx` integer $\ge 2$).
- `pushElectrons` (`src/webgpu/stages/push.ts`) subtracts each electron's own snapped weights $w_{s,pg}$ from $Q_{f,g}$ (giving exact zero single-particle self-force in `f32`), normalizes each node by its walkable dual area $A_g = m_g / (4 k_N^2)$ over conducting/semiconducting quadrants ($0$ when $m_g = 0$), and differentiates with continuous in-cell weights: $\mathbf{F}_p = -K \nabla_{\mathbf{x}_p} \sum_g A_g^{-1} w_g(\mathbf{x}_p) (Q_{f,g} - w_{s,pg})$.
- `snapshotEnergy` (`src/webgpu/evaluators.ts`) includes the matching pair energy $U_F = \frac{K}{2} \sum_g A_g^{-1} \bigl(Q_{f,g}^2 - \sum_p w_{s,pg}^2\bigr)$ in `fermi` and `total`, and `DEFAULT_WORLD.fermiPressure` (`src/sim/world.ts`) is enabled globally at `DEFAULT_FERMI_PRESSURE`.

## Amendment (November 2026) — Multi-electrode dormant reservoir headroom and pure-Neumann diagnostic `phi`
Supersedes the single-electrode reservoir clause of the October 2026 amendment (`populate` in `src/sim/bonds.ts`) and amends Decision 3 (`relaxPhiColor0..3` in `src/webgpu/stages/fields.ts`):
- When `dampedWall` is active, `populate` (`src/sim/bonds.ts`, mirrored on contact edits by `morphSceneCells` in `src/sim/morph.ts`) allocates dormant `ElectronBoundState.Inactive` (`bound = 2`) reservoir slots on every conduction electrode (`!elec.isInsulatedGate`) and `0` reservoir slots on insulated gates, consuming zero `rng` draws so initial bulk particle states stay bit-identical.
- On the GPU (`src/webgpu/stages/fields.ts`), `relaxPhiColor0..3` drops interior `nodeElectrodeId > 0` Dirichlet pins and relaxes `phi` as a read-only diagnostic 4-color 9-point Mehrstellen gauge potential sourced by `rho_total = rho[0 .. nRho)`: open boundaries (`params.boundary == 0u`) enforce homogeneous Neumann mirror edges and corners with corner gauge pin `phi[0] = 0.0`, while conducting boundaries (`params.boundary != 0u`) enforce homogeneous outer Dirichlet `phi = 0.0`.

## Amendment (November 2026) — Sole on-site neutral initialization (PHYS-3)
Supersedes the `dir = 0..3` shared/dangling and `dampedWall`-conditional clauses of the October 2026 amendment.
- `buildBondTopology` (`src/sim/bonds.ts`) always builds one on-site `dir = 4` orbital per bonded host, with sparse donor/acceptor hosts resolved through `resolveSparseHostCode` and the host's own spot stored in its first unused `spotsOfNucleus[k * 4 + dir]` slot.
- `populate` and `morphSceneCells` always use the charge-neutral on-site assignment: one bound valence electron per host (or an `absorbedByAcceptor` vacancy), donor excess as free electrons, and 128 dormant `Inactive` reservoir electrons per conduction electrode. Metallic conduction electrons keep the compact `0.15` jitter inside the damped regime and a uniform per-cell placement in the undamped closed-box regime so Rank-1 conservation retains its premise.
- `relaxDirichletPhi` (`src/sim/poisson.ts`) drops its unused fourth coupling parameter; the 4-color 9-point Mehrstellen stencil and diagnostic `phi` semantics are unchanged.
