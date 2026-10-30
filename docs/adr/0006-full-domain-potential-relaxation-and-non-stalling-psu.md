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
- `relaxDirichletPhi` (`src/sim/poisson.ts`) and GPU potential relaxation (`src/webgpu/stages/fields.ts`) have been upgraded from the 2-color 5-point axial stencil to the **4-color 9-point isotropic Mehrstellen stencil** ($\phi_{\text{new}} = (4(N + S + E + W) + (NE + NW + SE + SW) + 6 \Delta x^2 \rho / \epsilon_0) / 20$), executed over 4 independent color sub-passes (`color = (i & 1) | ((j & 1) << 1)`) per sweep with clamped neighbor coordinates (`ni = clamp(i + di, 0, nx)`, `nj = clamp(j + dj, 0, ny)`). See [ADR-0019](./0019-isotropic-grid-operators-and-neutral-init.md).


## Amendment (October 2026) — GPU pump parity
- The GPU pump (`src/webgpu/stages/pump.ts`) and CPU pump (`src/sim/pump.ts`) enforce exact charge neutrality (`totalCharge() === 0`) in two-terminal conduction circuits (`conduction.length >= 2`) by never consuming dormant reservoir electrons (`bound == 2u`, reserved exclusively for single-electrode vacuum field emission), regulating forward transfers via minimum positive-contact reserve (`minHighReserve = min(8, floor(0.1 * sites))` on pads `>= 32` sites) and negative-contact pileup cap (`maxLowExcess = 2 * sites`), and restricting depleted-contact lead replenishment on small contacts to the attached 3-cell conduction stub (`d^2 <= 12.25` / `dx^2 + dy^2 <= 9` from a source boundary edge).
- Destination placement uses host-built boundary edges (`contactBoundaryEdges`, uploaded in the `pumpAux` buffer) instead of 8 random site attempts, which missed the conductor-facing edge of large contact pads ~47% of the time and stranded electrons inside the zero-field pad.
- In `stagePush` (`src/sim/engine.ts`) and `pushElectrons` (`src/webgpu/stages/push.ts`), free electrons inside equipotential electrode cells (`ContactPlus` / `ContactMinus`) when `dampedWall` is active have `sampleE` components facing non-conducting neighbors (`Vacuum`, `Insulator`, or open `Switch`) zeroed so bilinear interpolation of outer insulating-gap fringe fields cannot trap carriers against non-conducting contact walls.
- Reverse-biased p-n junctions keep CPU-matching target regulation through `_pad0` bit 7 (`ElectronPump.isReverseBiasedDiode`).
- `ElectronPump.syncContactShielded` is invoked from `Engine.refreshElectrodes()`, so contact shielding exists at construction (before the first `stagePush` and before `WebGPUEngine.create` packs the nuclei) and is classified by the nucleus rest site.

## Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator
- The two-terminal PSU conduction pump heuristic in `src/sim/pump.ts` and `src/webgpu/stages/pump.ts` has been replaced by a **First-Principles Neutral Ohmic Contact Recirculator** across all contact sizes (`1..N`):
  - **Zero Wire-Snatching, Zero Diode Sniffing & Zero Reservoir Injection**: `markLeadReachable`, `hasDiode`, `pSideElectrodeId`, `nSideElectrodeId`, `isReverseBiasedDiode`, `isReverseBias`, `qAccum / cEff`, and all `< 32`-site or `12..25`-site exemptions have been removed; only free electrons (`bound == 0`) strictly inside `highElec.sites` are eligible for recirculation, and dormant reservoir (`bound == 2`) electrons are only spawned when `conductionElectrodes.length === 1` and are never selected in two-terminal circuits.
  - **Voltage-Scaled Charge-Neutral Recirculation Bounds**: For all contact sizes (`1..N`), `frac = clamp(0.06 + 0.06 * deltaV, 0.10, 0.45)`, `minHighKeep = max(1, floor(highSites * (1 - frac)))`, `maxLowAllow = ceil(lowSites * (1 + frac))`, `cooldown = 5`, `availHigh = max(0, highFree - minHighKeep)`, `availLow = max(0, maxLowAllow - lowFree)`, and `toTransfer = min(maxSmoothRate, availHigh, availLow, candidateCount)`.
  - **Smooth Contact-Wire Interface**: `syncContactShielded` shields all nuclei whose own site `(si, sj)` is an electrode site (`electrodeIdOfSite[sj * width + si] > 0`, excluding `Silicon`/`Donor`/`Acceptor`) and zero wire sites outside the electrode, without internal `6.0 eV` barriers between interior and boundary contact cells in `siteTransitionDelta`, and `Engine.refreshElectrodes(true)` preserves pre-relaxation `phi` until `relaxDirichletPhi` snapshots `phiPrev`.

## Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning
- **Tight Near-Neutral Capacitance Window & Two-Regime Destination Placement**: In `src/sim/pump.ts` and `src/webgpu/stages/pump.ts`, `frac = clamp(0.05 + 0.0035 * deltaV, 0.08, 0.12)` retains $\ge 88\%$ of neutral carriers inside `highElec` even at $20\text{ V}$. When `lowFree + t < lowSites`, transferred electrons replenish interior sites of `lowElec` (`chosenSite + 0.15 + 0.7 * rng`) with thermal velocity before resuming boundary-edge drift injection once `lowFree + t >= lowSites`.
- **Contact-Edge Depletion Shielding**: In `src/sim/engine.ts` (`stagePush`) and `src/webgpu/stages/push.ts` (`pushElectrons`), when a free electron inside a `ContactPlus` or `ContactMinus` site approaches a conductor-facing boundary and local charge density `localRho >= -1.2`, outward-pulling `sampleE` components are zeroed and positive space-charge (`localRho > 0`) applies an inward restoring field so thermal effusion cannot empty the contact pad into the wire.
- **J/Conductor-Gated Longitudinal Cleaning**: In `relaxDirichletPhi` (`src/sim/poisson.ts`) and `couplePhiToE` (`src/webgpu/stages/fields.ts`), interior edges with active conduction current or conducting site material apply `alpha = 0.15` to prevent unclosed pump teleportation current (`J_pump = 0`) from cancelling steady-state wire $-\nabla\phi$, while current-free vacuum/insulator edges keep `alpha = 0.0` (preserving $100.00\%$ of solenoidal Faraday circulation $\mathbf{E}_{\text{rot}}$).


