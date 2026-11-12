---
name: pic-semiconductor-physics
description: Numerical Particle-in-Cell (PIC) simulation algorithms and semiconductor device physics models for passive components and semiconductor junctions.
---

# Particle-in-Cell (PIC) & Semiconductor Modeling Guide

Use this skill when designing numerical algorithms, discretization stencils, physical stability criteria, and device models for passive components and semiconductor devices.

`src/webgpu/` is the only time-stepping solver (ADR-0021). `src/sim/` holds the shared TypeScript schema and setup layer; active time-stepping behaviour lives in `src/webgpu/stages/`.

## 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation)

Each simulation time step $\Delta t$ follows the cycle:
half-step $B$ → gather and push → bond events → pump → charge-conserving current deposit → $E$ step + curl-preserving potential relaxation → half-step $B$:

```
+-------------------------------------------------------+
| 1. Magnetic Field Half-Step (Grid)                    |
|    Update Bz by half-step dt/2 from curl(E)           |
|    Enforce Bz = 0 inside multi-cell PSU electrodes    |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 2. Field Gather & Particle Push                       |
|    Adjoint sampleForceE (e-), sampleNucleusForceE (n) |
|    Push e- with relativistic Boris (crossBarrier4Mom) |
|    Enforce 1-ULP specular bounce (oneUlpBelow)        |
|    Evaluate smooth 3x3 Gaussian nuclear core forces   |
|    Enforce symmetric open-switch barrier              |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 3. Bond Events (Quantum Stand-in)                     |
|    Evaluate freeing, hopping into vacancies, capture  |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 4. Electron Pump (Non-Stalling Voltage Source)        |
|    Transfer electrons between + and - contacts        |
|    Exclude capacitive insulated gates (IG = 0)        |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 5. Charge-Conserving Current Deposit (Esirkepov)      |
|    Deposit exact vertex charge rho and face current J |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 6. Electric Field Step & Curl-Preserving Coupling     |
|    Update Ex, Ey by full-step dt from curl(B) and J   |
|    Save phiPrev <- phi; run 6 warm-started 4-color    |
|    9-pt Mehrstellen sweeps with pinned voltages       |
|    Couple incremental -grad(phi - phiPrev) into E     |
+---------------------------+---------------------------+
                            |
                            v
+-------------------------------------------------------+
| 7. Magnetic Field Half-Step & Thermostat              |
|    Update Bz by second half-step dt/2 from curl(E)    |
|    Langevin nuclei + Dunkel-Hanggi relativistic e- OU |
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

## 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling

For heterogeneous media with spatially varying permittivity $\epsilon_r(x, y)$:
$$\frac{\partial}{\partial x}\left(\epsilon_r \frac{\partial \phi}{\partial x}\right) + \frac{\partial}{\partial y}\left(\epsilon_r \frac{\partial \phi}{\partial y}\right) = -\frac{\rho}{\epsilon_0}$$

### Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):
- Cold start (`syncElectrodes`) runs **`max(40, round(40 * extent / 70))` 4-color Mehrstellen sweeps** (`extent` = larger scene dimension in sites) to establish equilibrium electrostatic potential.
- During active stepping (`advanceE`), copy $\phi_{\text{prev}} \leftarrow \phi$ and run **`max(6, round(6 * extent / 70))` warm-started 4-color 9-point isotropic Mehrstellen sweeps** in `src/webgpu/stages/fields.ts` (matching cold-start `relaxDirichletPhi` in `src/sim/poisson.ts`). (2-color Red-Black is strictly forbidden for 9-point stencils on GPU due to diagonal read-write data races).
- Pinned electrode nodes (`nodeElectrodeId > 0`) hold their assigned DC, AC, or Gate potentials; interior nodes relax with **unclamped** $\phi$ and $\rho$ so inductive back-EMF spikes and junction space-charge layers are never artificially clipped.
- **Curl-Preserving Incremental Coupling**: To keep the longitudinal electric field consistent with electrode potentials and space charge without damping out the rotational Faraday induction component ($\nabla \times \mathbf{E}_{\text{rot}} = -\partial_t \mathbf{B}$), couple only the incremental gradient $-\nabla(\phi - \phi_{\text{prev}})$:
  $$\mathbf{E} \leftarrow (1 - \alpha)\bigl(\mathbf{E} + \nabla\phi_{\text{prev}}\bigr) - \nabla\phi, \quad \alpha = 0.55 \text{ (electrode boundaries)}, \; \alpha = 0.0 \text{ (interior)}$$
  Never damp total $\mathbf{E}$ directly toward $-\nabla\phi$ with large $\alpha$, as $\nabla \times (-\nabla\phi) \equiv 0$ erases magnetic induction.

## 3. Physical Models for Educational Showcases

### A. Passive Components & Continuous Kernels
1. **Resistor (Emergent Resistance & Continuous Gaussian Core Potential)**:
   - Resistance arises directly from electron–nucleus core interaction, with energy transferred into lattice vibration (phonons / heat). No artificial Drude collision-rate parameters are used.
   - **Continuous Potential Kernel Invariant**: The repulsive/attractive nuclear core potential $U(r) = U_0 \exp(-r^2 / 2\sigma^2)$ must be evaluated smoothly across the full $3 \times 3$ neighbor stencil (`src/webgpu/stages/push.ts`, `src/webgpu/evaluators.ts`). Never impose a hard Heaviside step cutoff at $r = \sigma$ (`if (distSq >= rCoreSq) continue;`), which creates an infinite gradient impulse at the boundary and breaks symplectic energy conservation in closed conducting boxes.
2. **Capacitor (Dielectric Polarization & Displacement Current)**:
   - Plates accumulate charge driven by circulating current from the electron pump contacts.
   - Dielectric region (`Insulator`) between plates polarizes as bound electrons shift within their harmonic bond spots under the electric field, demonstrating Maxwell displacement current $\varepsilon_0 \partial_t \mathbf{E}$ and capacitance increase.
3. **Inductor (Hollow Magnetic Core & Natural Open-Switch Barrier)**:
   - Inductive behavior emerges self-consistently from the coil's own out-of-plane magnetic field $B_z$ and Faraday's law ($\nabla \times \mathbf{E} = -\partial_t \mathbf{B}$). Lumped circuit ODE coupling ($V = L \frac{dI}{dt}$) is forbidden.
   - **Hollow Core Requirement**: Multi-cell PSU terminals (`ContactPlus`, `ContactMinus`) represent equipotential conductors and enforce $\mathbf{E} = 0, B_z = 0$ inside their footprint. Inductor coils must wrap around a **hollow `Vacuum` or dielectric core** so $B_z$ builds freely inside the loop, with PSU contacts attached exclusively to the outer lead terminals.
   - **Symmetric Open-Switch Barrier**: An open switch (`MaterialCode.Switch` when `scene.switchOpen === true`) imposes a symmetric **interface barrier** (`transitionDeltaMat` in `src/webgpu/stages/push.ts`) across `mFrom !== mTo` and **$0.0\text{ eV}$** within the switch (`mFrom === mTo`). Electrons cannot enter an open switch, and any electrons inside are not accelerated across intra-switch cell boundaries, eliminating any need for non-physical BFS particle teleportation.

### B. Semiconductor Devices
1. **Bond Slots, Free Electrons, and Vacancies**:
   - Carriers are mobile free electrons plus vacancies in bond slots (holes are empty bond slots `slotOccupant[slot] === -1`, never independent positive particles).
   - Freeing an electron costs a material-specific energy $E_f$, leaving behind an empty bond slot. Bound electrons hop into adjacent empty bond slots via harmonic attraction without coordinate snapping.
   - **First-Principles Band-Offset Interface Release (`src/webgpu/stages/bonds.ts`)**: When a valence electron releases adjacent to a lower-affinity conductor ($\Delta \Phi = \Phi_{\text{semicond}} - \Phi_{\text{metal}} > 0$), accelerate it continuously along the interface normal by adding proper speed `properSpeedFromKe(max(0, deltaPhi))` via `addProperVelKick` without snapping `(x, y)` coordinates, and impart equal-and-opposite relativistic momentum recoil `-(electronMom(e.vel) - electronMom(vBefore)) / nuc.mass` to the host nucleus (scheduled for retirement in `PHYS-2A`/`PHYS-2B`).
   - **2DEG Pauli Degeneracy Pressure (`src/webgpu/stages/push.ts`, `src/webgpu/evaluators.ts`)**: Models quantum incompressibility in 2D conduction channels (`mu = K_deg n_f`, `P_deg = (1/2) K_deg n_f^2`) via the conservative walkable-area free-electron pair energy $U_F = \frac{K_{\text{deg}}}{2} \sum_g A_g^{-1} \bigl(Q_{f,g}^2 - \sum_p w_{s,pg}^2\bigr)$, applying $\mathbf{F}_p = -K_{\text{deg}} \nabla_{\mathbf{x}_p} \sum_g A_g^{-1} w_g(\mathbf{x}_p)(Q_{f,g} - w_{s,pg})$ from `rho[nRho .. 2 * nRho)` (`DEFAULT_WORLD.fermiPressure = DEFAULT_FERMI_PRESSURE = 0.60`, grid commensurability `1 / dx` integer $\ge 2$, acoustic CFL ceiling $c_s \Delta t / \Delta x \le 0.5$). Tests whose premise is no Fermi force set `fermiPressure: 0` in their own scene.
2. **Sparse Percolating Dopant Sub-Lattice (`Donor` & `Acceptor`)**:
   - Painted extrinsic regions (`sameNeighbors >= 2`) place static dopant ions on a **25% sparse sub-lattice** (`i % 2 === 0 && j % 2 === 0`), while the remaining **75% of sites** are host `Silicon` atoms (`isDopantIon` / `isHostSilicon` in `src/sim/bonds.ts`).
   - This guarantees a 100% 4-connected percolating host Silicon bond network around donor ($Z = +1$ loose conduction electron) and acceptor ($Z = -1$ valence vacancy) sites.
3. **PN Junction & Depletion**:
   - Mobile electrons diffuse across the P–N interface, recombining into acceptor vacancies and leaving uncompensated fixed dopant cores that establish the depletion zone and built-in potential $V_{bi}$.
   - Forward bias lowers the barrier for exponential injection; reverse bias widens the depletion zone and blocks majority flow.
4. **N-Channel MOSFET (`isInsulatedGate`)**:
   - During electrode flood-fill discovery (`src/sim/psu.ts`), any contact island bordering `Insulator` (`SiO2`) with zero conducting or semiconductor neighbors is marked `isInsulatedGate: true`.
   - `ElectronPump` excludes `isInsulatedGate` electrodes from particle transfer, guaranteeing zero DC gate current ($I_G \equiv 0$).
   - Applying positive Gate voltage ($V_G > 0$) establishes a transverse electric field $E_y$ across the gate oxide that electrostatically bends the P-body potential and attracts an inversion channel of free electrons between the N+ Source and Drain reservoirs.

## 4. Zero-Allocation Hot-Path Engineering
To sustain $> 60\text{ FPS}$ ($4$ sub-steps/frame) without garbage-collection pauses:
- **Potential Relaxation (`src/sim/poisson.ts`)**: Cache typed-array references (`phi`, `rho`, `nodeElectrodeId`, `electrodeVoltages`) in local variables inside `relaxDirichletPhi`, with zero per-sweep heap allocations or material-table branching.
- **Grid Interpolation (`src/sim/setupGrid.ts`)**: Mutate the caller-supplied `out` vector in `sampleE(x, y, out)` without allocating heap objects.
