# ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition
- **Status:** Accepted (CPU counterpart retired under ADR-0021)
- **Source Modules:** `src/sim/deposit.ts`, `src/webgpu/stages/deposit.ts`

## Context
Standard Cloud-in-Cell (CIC) current deposition based on particle velocities does not satisfy the discrete continuity equation on a staggered Yee grid ($\partial \rho / \partial t + \nabla \cdot \mathbf{J} = 0$). Over thousands of time steps, numerical divergence errors accumulate, causing catastrophic Gauss's law violation and unphysical electric field explosions unless expensive Poisson divergence cleaning is performed on every step.

## Decision
Implement the rigorous Esirkepov (2001) current deposition algorithm on both CPU and GPU. Charge density $\rho$ is deposited via bilinear weighting onto grid nodes, and current density $\mathbf{J}$ is deposited onto staggered cell faces using 1D shape function differences along the particle trajectory. On the GPU, particle positions are snapped to $1/256$ of a field cell before deposition to ensure exact integer arithmetic in `atomic<i32>` buffers.

## Rejected Alternatives (Do Not Repeat)
- Velocity-weighted CIC current deposition: Rejected because it violates discrete Gauss's law conservation, requiring full Poisson solver sweeps on every sub-step.
- Floating-point atomic current accumulation: Rejected because WGSL does not support atomic operations on `f32`, leading to race conditions between parallel threads.

## Consequences & Invariants
- The discrete continuity equation holds to machine floating-point precision on CPU and exact integer precision on GPU.
- Long particle displacements exceeding $0.49\Delta x$ must be subdivided into sub-segments (`depositSegment`) to prevent particles from jumping over grid cell faces without depositing intermediate flux.

## Amendment (November 2026) — CPU solver retirement
`src/sim/deposit.ts` is frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). "On both CPU and GPU" in the Decision and the machine-precision clause in the Consequences now apply to `src/webgpu/stages/deposit.ts` alone. Integer charge continuity on the GPU is a Rank 1 oracle in ADR-0021.

## Amendment (November 2026) — Adjoint Esirkepov electric force gather and 1-ULP boundary reflection
Extends the Decision and Consequences to particle force gathering and specular cell-wall reflection on the GPU (`PHYS-1A`): `sampleForceE` (`src/webgpu/wgsl/common.ts`), called by `pushElectrons` outside legacy equipotential electrode pads (which continue to re-sample `sampleE` until `PHYS-1B`), interpolates $(S_0(x)S_1(y) E_x,\; S_1(x)S_0(y) E_y)$ adjoint to Esirkepov edge current deposition while `pushNuclei` (`src/webgpu/stages/push.ts`) gathers nuclear electrostatic forces via `sampleNucleusForceE` (a purely position-dependent $C^1$ `smoothstep` collar around integer Yee grid nodes matching `sampleForceE` outside the collar and canceling self-field jumps at equilibrium site centers), retaining trajectory snapping (`DEPOSIT_SNAP` in `src/webgpu/wgsl/common.ts`) in `src/webgpu/stages/deposit.ts`, and `oneUlpBelow` / `reflectIntoCell` (`src/webgpu/stages/push.ts`) replace inward position-snapping wall tolerances (`EDGE_EPS`, retired from `src/webgpu/wgsl/common.ts`).
