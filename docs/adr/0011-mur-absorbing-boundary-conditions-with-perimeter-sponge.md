# ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/field.ts`, `src/webgpu/stages/fields.ts`

## Context
Finite-difference time-domain (FDTD) grids reflect outgoing electromagnetic waves at the outer simulation boundary unless terminated with absorbing boundary conditions. Oblique-incident waves reflect back into the circuit, corrupting delicate inductive and capacitive measurements. However, full Perfectly Matched Layer (PML) boundary schemes require 10–16 auxiliary differential equation (ADE) field buffers across the domain boundary, exceeding mobile GPU memory ceilings.

## Decision
Terminate open domain edges using first-order Mur Absorbing Boundary Conditions (ABC) on tangential electric fields ($E_y$ at $x=0, x=W$ and $E_x$ at $y=0, y=H$), augmented with a 4-cell outer perimeter quadratic magnetic sponge. The sponge scales magnetic fields smoothly near boundaries: $s = (4 - \text{dist}) \cdot 0.25$, $B_z \leftarrow B_z \cdot \max(0, 1 - 0.5 s^2 \Delta t)$.

## Rejected Alternatives (Do Not Repeat)
- Perfectly Matched Layers (PML / CPML): Rejected because storing auxiliary polarization and dispersion buffers exceeds workgroup storage limits on mobile GPUs and complicates shader layouts.
- Simple conducting Dirichlet walls ($\mathbf{E}_{\parallel} = 0$): Rejected because conducting outer walls act as metallic cavities, trapping all radiated radiation inside the canvas.

## Consequences & Invariants
- First-order Mur ABC and the 4-cell $B_z$ sponge require zero auxiliary buffer allocations.
- Outer perimeter cells ($4$ grid cells from domain edges) are reserved for wave absorption and must not contain active circuit elements.

## Amendment (November 2026) — CPU solver retirement
`src/sim/field.ts` is frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). This decision now applies to `src/webgpu/stages/fields.ts` alone.

## Amendment (November 2026) — Sponge-disjoint exterior Thevenin bridge support
Extends Consequences & Invariants to exterior circuit bridge fields (`buildBranchWeights` in `src/sim/psu.ts`):
- On open-boundary scenes (`fieldBoundary !== 'conducting'`) with grid dimensions exceeding the perimeter sponge collar, `buildBranchWeights` excludes non-grounded exterior Thevenin bridge basis edges $\mathbf{g}_b$ from the 4-Yee-cell outer open-boundary `Bz` sponge in `halfB` (`src/webgpu/stages/fields.ts`) so magnetic sponge damping never masquerades as a collocated $V_{\text{bridge}}(\mathbf{E})$ voltage drop.
- If an electrode touches or overlaps the sponge collar so the sponge-disjoint CG solve cannot satisfy its residual tolerance, `buildElectrodeDriveData` automatically retries once with `avoidSponge = false` so perimeter-hugging custom scenes remain solvable.

## Amendment (November 2026) — Deterministic `L05` sponge clearance

`f5-inductor` (`buildF5SpiralScene`, `src/ui/experiments.ts`) confines every non-`Vacuum` site to `[14, 54) x [6, 34)` on the `70 x 40` grid: at least 6 sites (12 Yee cells) from every domain edge and at least 3x the 2-site (4-Yee-cell) `halfB` magnetic sponge collar. `tests/ui/experiments.test.ts` enforces this geometric clearance as a deterministic setup gate rather than a coupled-run measurement, so no sponge-bypass comparison or coupled-run output constant is stored (ADR-0021 Decision 6).
