---
name: pic-semiconductor-physics
description: Numerical Particle-in-Cell (PIC) simulation algorithms and semiconductor device physics models for passive components and semiconductor junctions.
---

# Particle-in-Cell (PIC) & Semiconductor Modeling Guide

Use this skill when designing numerical algorithms, discretization stencils, physical stability criteria, and device models for passive components and semiconductor devices.

`src/webgpu/` is the only time-stepping solver (ADR-0021). `src/sim/` holds the shared TypeScript schema and setup layer; active time-stepping behaviour lives in `src/webgpu/stages/`.

## 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Pad-Buffered Thevenin Closure)

Each simulation time step $\Delta t$ follows the 9-stage `FULL_STEP` cycle (`src/webgpu/engine.ts`):
`halfB` → `push` → `bondEvents` → `deposit` → `advanceE` → `halfB` → `pump` → `thermostat` → `finishStep`:

```
+-------------------------------------------------------+
| 1. Magnetic Field Half-Step (halfB)                   |
|    Update Bz by half-step dt/2 from curl(E)           |
|    Apply 4-Yee-cell outer open-boundary Bz sponge     |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 2. Field Gather & Particle Push (push)                |
|    Adjoint sampleForceE (e-), sampleNucleusForceE (n) |
|    Push e- with relativistic Boris (crossBarrier4Mom) |
|    Enforce 1-ULP specular bounce (oneUlpBelow)        |
|    Evaluate smooth 3x3 Gaussian nuclear core forces   |
|    Enforce symmetric open-switch barrier              |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 3. Bond Events (bondEvents)                           |
|    Evaluate freeing, hopping into vacancies, capture  |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 4. Charge-Conserving Current Deposit (deposit)        |
|    Deposit exact Esirkepov face current J & vertex    |
|    charge; fold rho_pad into rho_total = rho[0..nRho) |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 5. Electric Field & Thevenin Bridge (advanceE)        |
|    murSnapshot -> updateE -> solveTheveninDrive &     |
|    applyBridgeDrive (J_ext & rho_pad) -> boundaryE -> |
|    read-only diagnostic 4-color 9-pt Mehrstellen phi  |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 6. Second Magnetic Half-Step (halfB)                  |
|    Update Bz by second half-step dt/2 from curl(E)    |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 7. Local Pad Reservoir (pump / runPadReservoir)       |
|    Swap bound: 2 <-> 0 inside conduction pads when    |
|    |Q_pad| >= 0.5 at 2D Maxwell-Juttner thermal vel;  |
|    skip capacitive insulated gates (IG = 0)           |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 8-9. Thermostat & Diagnostics (thermostat/finishStep) |
|    Langevin nuclei + Dunkel-Hanggi relativistic e- OU |
|    Advance step counter + VRAM diagnostic reductions  |
+-------------------------------------------------------+
```

### Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition
For a particle at normalized position $(x, y)$ inside grid cell $(i, j)$:
$$\Delta x_p = x - i, \quad \Delta y_p = y - j$$
The fraction of charge assigned to the 4 surrounding nodes is:
- Node $(i, j)$: $(1 - \Delta x_p)(1 - \Delta y_p)$
- Node $(i+1, j)$: $\Delta x_p (1 - \Delta y_p)$
- Node $(i, j+1)$: $(1 - \Delta x_p) \Delta y_p$
- Node $(i+1, j+1)$: $\Delta x_p \Delta y_p$

Current density $\mathbf{J}$ is deposited on staggered Yee faces via the exact discrete **Esirkepov scheme** (`src/sim/deposit.ts`, `src/webgpu/stages/deposit.ts`) so that $\partial_t \rho + \nabla \cdot \mathbf{J} = 0$ holds identically to machine/fixed-point precision. Bulk free electrons gather $\mathbf{E}$ through its discrete adjoint `sampleForceE` ($S_0(x)S_1(y)E_x, S_1(x)S_0(y)E_y$ in `src/webgpu/wgsl/common.ts`), nuclei use the $C^1$ `smoothstep` cell-face collar `sampleNucleusForceE`, relativistic `borisPush(..., params.c)` and 4-momentum barrier crossings `crossBarrier4Mom` keep $|\mathbf{v}| < c$, `oneUlpBelow` keeps upper-wall reflections inside $[lo, hi)$, and `thermostatElectrons` (`src/webgpu/stages/thermostat.ts`) equilibrates electrons via the Dunkel–Hänggi momentum-space Langevin thermostat.

## 2. Exterior Thevenin Boundary Closure & Read-Only Diagnostic Mehrstellen Relaxation

### Parameter-Free Exterior Bridge Drive (`ADR-0006`, `ADR-0011`):
- `buildElectrodeDriveData` (`src/sim/psu.ts`) computes exact 4-quadrant dual-cell CIC pad overlap weights $w_{\text{pad},e}[g] \in \{0, 0.25, 0.5, 0.75, 1.0\}$ ($\sum_g w_{\text{pad},e}[g]\,\Delta x^2 = N_{\text{sites}}(e)$), solves a `Float64` sponge-disjoint weighted-elliptic exterior bridge basis $\mathbf{g}_b$ (`Vacuum` + `branchSites` weight `1.0`, interior matter weight `1e-4`), and inverts the zero-$R_{\text{int}}$ step elastance matrix $M_{ab} = (\Delta t / \varepsilon_0) \sum_e g_{a,e} g_{b,e}\,\Delta x^2$.
- During `advanceE` (`src/webgpu/stages/fields.ts`), `solveTheveninDrive` integrates collocated $V_{\text{bridge},b}(\mathbf{E}) = -\sum_e g_{b,e} E_e\,\Delta x^2$ and solves $I_{\text{ext},a} = \sum_b (M^{-1})_{ab} \Delta V_b$ (with open-relay $\Delta V_b = 0$ when `sourceOn == 0u && !paramUsePinnedPhi()`), while `applyBridgeDrive` injects $-\frac{\Delta t}{\varepsilon_0}\mathbf{J}_{\text{ext}}$ into $\mathbf{E}$ and accumulates $-\Delta t\,\nabla_h \cdot \mathbf{J}_{\text{ext}}$ into persistent `rho_pad` (`rho[2 * nRho .. 3 * nRho)`) and `rho_total` (`rho[0 .. nRho)`), preserving exact discrete Gauss's law and interior solenoidal Faraday circulation without interior $\mathbf{E}$/$B_z$ clamps or $-\nabla\phi$ damping.
- Immediately after the second `halfB`, `PadReservoirStage` (`runPadReservoir` in `src/webgpu/stages/pump.ts`) performs local zero-jump `bound: 2u <-> 0u` carrier swaps across 100% of each conduction pad's sites whenever $|Q_{\text{pad}}| \ge 0.5$, updating `rho_pad` and `q_free` (`rho[nRho .. 2 * nRho)`) by exact snapped CIC weights while leaving `rho_total` and `snapshotTotalCharge` invariant.

### Nine-Point Isotropic Mehrstellen Stencil & Diagnostic Gauge Potential (ADR-0019):
- Host cold start (`refreshElectrodes` in `src/sim/simState.ts`) runs **`max(40, round(40 * extent / 70))` decoupled 4-color Mehrstellen sweeps** (`coupleE === false`, `extent` = larger scene dimension in sites) for initial UI potential telemetry without injecting uncompensated boundary charge onto `grid.ex`/`grid.ey`.
- During active GPU stepping (`advanceE` in `src/webgpu/stages/fields.ts`), `relaxPhiColor0..3` runs **`max(6, round(6 * extent / 70))` read-only diagnostic 4-color 9-point Mehrstellen sweeps** over `rho_total = rho[0 .. nRho)` with **zero** interior `nodeElectrodeId` pins and **zero** feedback into $\mathbf{E}$ (pure-Neumann mirror edges with corner gauge `phi[0] = 0.0` on open boundaries; homogeneous Dirichlet `phi = 0.0` on conducting boundaries). (2-color Red-Black is strictly forbidden for 9-point stencils on GPU due to diagonal read-write data races).

## 3. Physical Models for Educational Showcases

### A. Passive Components & Continuous Kernels
1. **Resistor (Emergent Resistance & Continuous Gaussian Core Potential)**:
   - Resistance arises directly from electron–nucleus core interaction, with energy transferred into lattice vibration (phonons / heat). No artificial Drude collision-rate parameters are used.
   - **Continuous Potential Kernel Invariant**: The repulsive/attractive nuclear core potential $U(r) = U_0 \exp(-r^2 / 2\sigma^2)$ must be evaluated smoothly across the full $3 \times 3$ neighbor stencil (`src/webgpu/stages/push.ts`, `src/webgpu/evaluators.ts`). Never impose a hard Heaviside step cutoff at $r = \sigma$ (`if (distSq >= rCoreSq) continue;`), which creates an infinite gradient impulse at the boundary and breaks symplectic energy conservation in closed conducting boxes.
2. **Capacitor (Dielectric Polarization & Displacement Current)**:
   - Plates accumulate charge driven by the exterior Thevenin bridge closure and local pad carrier reservoirs (`PadReservoirStage`). The dielectric integrity contract is Tier 2 `L04` (3-seed 16,000-step DC matrix with `|mean iInExact| < 0.005 A`, `condCrossPerStep < 0.0002`, `sagPct < 5%`, `freedSlots === 0`, plus `8 V` AC Step 3 `iAcRms > 0.15 A`).
   - Dielectric region (`Insulator`) between plates polarizes as bound electrons shift within their saturating Gaussian orbital wells (`U_orb = -E_b exp(-k r^2 / (2 E_b))`) under the electric field, demonstrating Maxwell displacement current $\varepsilon_0 \partial_t \mathbf{E}$ and capacitance increase (`DEFAULT_MATERIALS[Insulator].bondStiffness = 1.35` gives `eps_r(0) = 1.741`; see `docs/KNOWN-INCONSISTENCIES.md` §2.5 `L04`, closed in `PHYS-2A`).
3. **Inductor (Hollow Magnetic Core & Natural Open-Switch Barrier)**:
   - Inductive behavior emerges self-consistently from the coil's own out-of-plane magnetic field $B_z$ and Faraday's law ($\nabla \times \mathbf{E} = -\partial_t \mathbf{B}$). Lumped circuit ODE coupling ($V = L \frac{dI}{dt}$) is forbidden.
   - **Hollow Core Requirement**: Inductor coils must wrap around a **hollow `Vacuum` core** so magnetic flux $B_z$ builds freely inside the loop without placing PSU contact pads (`ContactPlus`, `ContactMinus`) over the core, keeping PSU terminals exclusively on the outer lead ends.
   - **Local Open-Switch Barrier**: An open switch (`MaterialCode.Switch` when `scene.switchOpen === true`) is a strictly local unit-cell barrier in `transitionDelta` (`src/webgpu/stages/push.ts`): the `params.switchOpen != 0u && (mFrom == 8 || mTo == 8)` check returns an impassable $1e30\text{ eV}$ **before** the `mFrom == mTo` early-out, so every `Metal | Switch`, `Switch | Metal` and internal `Switch | Switch` face reflects elastically via `crossBarrier4Mom` (no position snap or velocity kick), and `isConductorCode` excludes open `Switch` from Fermi walkability. This eliminates any need for non-physical BFS particle teleportation.

### B. Semiconductor Devices
1. **Bond Slots, Free Electrons, and Vacancies**:
   - Carriers are mobile free electrons plus vacancies in bond slots (holes are empty bond slots `slotOccupant[slot] === -1`, never independent positive particles).
   - Freeing an electron costs the local free energy `uFree - uOrb`: the shipped Option S slot potential `uOrb = -E_b exp(-k r^2 / (2 E_b))`, the local `3x3` Gaussian nuclear core potential `localCoreEnergy(e.pos)`, and the snapped-CIC Fermi chemical potential `fermiDeltaFreeing` read from `rho[nRho .. 2 * nRho)` over the evaluator's walkable dual area. The cost is paid out of the electron-plus-host CM kinetic energy, and the freed electron's momentum is balanced by an exact equal-and-opposite host recoil from a 4-step relativistic Newton solve (`solveCmVel`, `velFromMom`), leaving the slot vacant. Bound electrons hop only into adjacent empty slots whose Option S potential does not increase (`uNew <= uCurr`), depositing the released energy as momentum-free `pairKickNuclei` phonon kicks, without snapping `(x, y)` coordinates.
   - **Conservative capture (`src/webgpu/stages/bonds.ts`)**: damped capture requires `dot(dVec, dv) <= 0` with `electronKe(dv) + orbitalPotential < 0`, releases `dErelease = keBefore - keAfter + (uFreeCap - uOrbCap)` (including the captured electron's own pre-push CIC weights at `e.oldPos` subtracted from `rho`) into `latticeSinkPairs`/`findKickPartner` pair kicks, and records `bondChoice = -2` so same-step re-capture is deferred. The retired `properSpeedFromKe`/`addProperVelKick` band-offset hack, `thermoScale` bath-temperature gates, `fromConductor` barriers and P-contact hole injection are gone; no bond-event kernel reads `params.surroundingsT`, `fieldPhi`, or `fieldEB`.
   - **2DEG Pauli Degeneracy Pressure (`src/webgpu/stages/push.ts`, `src/webgpu/evaluators.ts`)**: Models quantum incompressibility in 2D conduction channels (`mu = K_deg n_f`, `P_deg = (1/2) K_deg n_f^2`) via the conservative walkable-area free-electron pair energy $U_F = \frac{K_{\text{deg}}}{2} \sum_g A_g^{-1} \bigl(Q_{f,g}^2 - \sum_p w_{s,pg}^2\bigr)$, applying $\mathbf{F}_p = -K_{\text{deg}} \nabla_{\mathbf{x}_p} \sum_g A_g^{-1} w_g(\mathbf{x}_p)(Q_{f,g} - w_{s,pg})$ from `rho[nRho .. 2 * nRho)` (`DEFAULT_WORLD.fermiPressure = DEFAULT_FERMI_PRESSURE` in `src/sim/world.ts`, grid commensurability `1 / dx` integer $\ge 2$, acoustic CFL ceiling $c_s \Delta t / \Delta x \le 0.5$). Tests whose premise is no Fermi force set `fermiPressure: 0` in their own scene.
2. **Sparse Percolating Dopant Sub-Lattice (`Donor` & `Acceptor`)**:
   - Painted extrinsic regions (`sameNeighbors >= 2`) place static dopant ions on a **25% sparse sub-lattice** (`i % 2 === 0 && j % 2 === 0`), while the remaining **75% of sites** are host `Silicon` atoms (`isDopantIon` / `isHostSilicon` in `src/sim/bonds.ts`).
   - This guarantees a 100% 4-connected percolating host Silicon bond network around donor ($Z = +1$ loose conduction electron) and acceptor ($Z = -1$ valence vacancy) sites.
3. **PN Junction & Depletion**:
   - Mobile electrons diffuse across the P–N interface, recombining into acceptor vacancies and leaving uncompensated fixed dopant cores that establish the depletion zone and built-in potential $V_{bi}$.
   - Forward bias lowers the barrier for exponential injection; reverse bias widens the depletion zone and blocks majority flow.
4. **N-Channel MOSFET (`isInsulatedGate`) & Smooth Homojunction Band Collar (`PHYS-5`)**:
   - During electrode flood-fill discovery (`src/sim/psu.ts`), any contact island bordering `Insulator` (`SiO2`) with zero conducting or semiconductor neighbors is marked `isInsulatedGate: true`.
   - `buildElectrodeDriveData` pairs `isInsulatedGate` pads in capacitive bridge branches while `populate` (`src/sim/bonds.ts`) allocates `0` dormant reservoir slots and `PadReservoirStage` (`src/webgpu/stages/pump.ts`) skips `(flags & 2u) != 0u`, guaranteeing zero DC gate current ($I_G \equiv 0$).
   - Free conduction electrons (`bound == 0u`) across uncompensated real semiconductor hosts (`isSemiconductorCode`, excluding virtual compensated `code 9`) evolve on the continuous upward-only $C^1$ Hermite band-offset collar (`BAND_COLLAR_WIDTH`, `bandOffsetInCell`, `bandForceAt`, and clamped `faceTransitionDelta` in `src/webgpu/stages/push.ts`, mirrored in `posBandOffset` in `src/webgpu/stages/bonds.ts` and `posBandOffsetTs` in `src/webgpu/evaluators.ts`), while `bound == 1u` valence orbitals remain on `effectiveSiteOffset` / `blocksCrossInterfaceValence` (`ADR-0005`, `ADR-0018`).
   - Applying positive Source-referenced Gate voltage ($V_G = V_S + V_{GS}$, $V_{GS} > 0$) establishes a transverse electric field $E_y$ across the gate oxide that bends the planar P-Well potential, lowers the continuous `Source | Channel` homojunction saddle, and attracts an inversion channel of free electrons between the N+ Source and Drain reservoirs; exact half-plane crossing counters (`recordCrossing`, `CrossingCounter.record`, `ADR-0017`) ensure endpoint landings telescope without double-counting across mid-oxide planes.

## 4. Zero-Allocation Hot-Path Engineering
To sustain $> 60\text{ FPS}$ ($4$ sub-steps/frame) without garbage-collection pauses:
- **Potential Relaxation (`src/sim/poisson.ts`)**: Cache typed-array references (`phi`, `rho`, `nodeElectrodeId`, `electrodeVoltages`) in local variables inside `relaxDirichletPhi`, with zero per-sweep heap allocations or material-table branching.
- **Grid Interpolation (`src/sim/setupGrid.ts`)**: Mutate the caller-supplied `out` vector in `sampleE(x, y, out)` without allocating heap objects.
