# ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection
- **Status:** Accepted
- **Source Modules:** `src/sim/psu.ts`, `src/sim/pump.ts`, `src/sim/poisson.ts`, `src/webgpu/stages/fields.ts`, `src/webgpu/stages/pump.ts`

## Context
When power sources in PIC simulations rely purely on field emission ($E_{\text{normal}} > E_{\text{wf}}$) or Dirichlet boundary contacts, emitted electrons quickly accumulate in front of the negative electrode. This negative space charge screens the outward electric field below the material work function, completely shutting down emission and causing total circuit current stall.

## Decision
Implement a multi-tier non-stalling PSU architecture. Evaluate the instantaneous terminal voltage from the net charge difference between contacts ($V_{\text{meas}} = q_{\text{accum}} / C_{\text{eff}}$), inject electrons directly into adjacent conductor neighbors when biased, and execute 12 Red-Black SOR sweeps per step (`relaxDirichletPhi`) to maintain smooth potential throughout the domain while coupling tangential electric fields toward $-\nabla \phi$ ($\alpha = 0.55$ at boundaries, $\alpha = 0.20$ in interior) for longitudinal divergence cleaning.

## Rejected Alternatives (Do Not Repeat)
- Pure field emission without injection: Rejected because emitted electrons form an impenetrable space-charge barrier that screens the contact field, collapsing closed-circuit current to zero.
- Rigid Dirichlet boundary electrodes: Rejected because hard Dirichlet boundary conditions on a staggered Yee grid reflect electromagnetic waves incorrectly and forbid internal electron flow across the electrode boundary.

## Consequences & Invariants
- Battery terminals must remain permeable to circulating conduction electrons.
- The coupling factor $\alpha$ in `relaxDirichletPhi` must maintain longitudinal potential alignment without overwriting transverse electromagnetic radiation waves.

## Amendment (October 2026)
- `relaxDirichletPhi` (`src/sim/poisson.ts`) and GPU potential relaxation (`src/webgpu/stages/fields.ts`) have been upgraded from the 2-color 5-point axial stencil to the **4-color 9-point isotropic Mehrstellen stencil** ($\phi_{\text{new}} = (4(N + S + E + W) + (NE + NW + SE + SW) + 6 \Delta x^2 \rho / \epsilon_0) / 20$), executed over 4 independent color sub-passes (`color = (i & 1) | ((j & 1) << 1)`) per sweep with clamped neighbor coordinates (`ni = clamp(i + di, 0, nx)`, `nj = clamp(j + dj, 0, ny)`). See [ADR-0012](./0012-isotropic-grid-operators-and-neutral-init.md).


## Amendment (October 2026) — GPU pump parity
- The GPU pump (`src/webgpu/stages/pump.ts`) now mirrors the CPU non-stalling fallbacks: when the PSU source slice holds no free electrons it activates the lowest-index dormant reservoir electron (`bound == 2u`), then the closest free electron on a lead site reachable from the source contact (`markLeadReachable` in `src/sim/psu.ts`, `d^2 <= 400` from a source boundary edge, never across insulators or open switches). Every transferred electron gets `bound = 0u`, `slot = -1`.
- Destination placement uses host-built boundary edges (`contactBoundaryEdges`, uploaded in the `pumpAux` buffer) instead of 8 random site attempts, which missed the conductor-facing edge of large contact pads ~47% of the time and stranded electrons inside the zero-field pad.
- Reverse-biased p-n junctions keep CPU-matching target regulation through `_pad0` bit 7 (`ElectronPump.isReverseBiasedDiode`); forward PSU conduction never aborts on the deadband.
- `ElectronPump.syncContactShielded` is invoked from `Engine.refreshElectrodes()`, so contact shielding exists at construction (before the first `stagePush` and before `WebGPUEngine.create` packs the nuclei) and is classified by the nucleus rest site.
