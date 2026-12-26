# Electron Canvas Architecture

## 1. System Overview

**Electron Canvas** is an interactive, first-principles 2D electromagnetic Particle-in-Cell (PIC) and semiconductor simulation built for physics education and research. It models emergent circuit phenomena—Ohm's law, wave propagation before charge drift, Poynting vector energy transport, capacitor displacement, inductor back-EMF, thermal ionization, extrinsic semiconductor doping (N-type majority electrons and P-type acceptor hole-hopping conduction without positive mobile particles), PN junction rectification, and field-effect transistor (MOSFET) gate-voltage modulation and channel inversion—without macroscopic lumped equations ($V=IR$, $V=L\frac{dI}{dt}$), Drude collision-rate knobs, or fictitious positive hole particles.

The system runs a **single-engine WebGPU architecture** ([ADR-0021](adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md)):
1. **WebGPU Compute, Diagnostics & Zero-Readback Render Engine (`src/webgpu/`)**: A high-throughput WGSL compute pipeline that executes physics stages in GPU VRAM (>5,000 steps/s on integrated GPUs), evaluates diagnostic observables directly via workgroup-shared memory reductions, and feeds a direct multi-pipeline render pass to the canvas swapchain without blocking GPU-to-CPU readbacks during active stepping ([ADR-0017](adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md)).
2. **Shared Schema & Setup Layer (`src/sim/`)**: TypeScript that never advances simulated time: `materials`, `scene`, `world` (including `checkStability`), `psu`, `morph`, `bonds`, `particles`, `rng`, `simState` (`SimState`, `buildSimState`), `setupGrid`, and the setup parts of `deposit`, `poisson`, `pump` and `diagnostics`. It supplies the host setup state (`SimState`), UI clock, electrode drive and `syncTo` target. There is no CPU time-stepping solver and no browser fallback: `initApp()` (`src/ui/app.ts`) shows the "WebGPU Required" overlay and stops when `navigator.gpu` or the adapter is unavailable.

The browser requires WebGPU.

---

## 2. Module Topology & System Boundaries

```
                      ┌───────────────────────────────────────────────┐
                      │              UI Layer (DOM / Canvas)          │
                      │  src/ui/app.ts (Composition Root & Host Loop) │
                      │  src/ui/sessionController.ts (Headless State) │
                      │  src/ui/workspaceEvents.ts (Canvas Gestures)  │
                      │  src/ui/camera.ts (NDC & High-DPI Clamping)   │
                      │  src/ui/experiments.ts (14 Curated Lessons)   │
                      │  src/ui/probes.ts (Oscilloscope & Gauges)     │
                      │  src/ui/overlay.ts (Interactive 2D HUD)       │
                      │  src/ui/painter.ts, tooltips.ts, share.ts     │
                      │  src/ui/sanitizeHtml.ts, modals.ts (Recovery) │
                      │  #dialog-author-lesson (Teacher Authoring UI) │
                      └──────────────┬────────────────┬───────────────┘
                                     │                │
            Host Frame Step          │                │ WebGPU Canvas View
            (gpuEngine.step)         │                │ (Zero Readback)
                                     ▼                ▼
┌───────────────────────────────────────────┐   ┌────────────────────────────────────────────┐
│   Shared Schema & Setup (ADR-0021)        │   │         GPU Simulation & Diagnostics       │
│  src/sim/materials.ts & scene.ts          │   │  src/webgpu/engine.ts (WebGPUEngine)       │
│  src/sim/world.ts (checkStability)        │   │  src/webgpu/state.ts (GpuState Buffers)    │
│  src/sim/psu.ts & morph.ts                │   │  src/webgpu/renderer.ts (CanvasRenderer)   │
│  Initial particle and bond layout         │   │  WGSL Compute Stages (src/webgpu/stages/): │
│  Diagnostic sample helpers                │───┼─►• halfB & advanceE (fields.ts)            │
│  Uploaded at build time and on edits      │   │  • push (push.ts + fixed-point atomic force)
│  src/sim/simState.ts & setupGrid.ts       │   │  • bondEvents (bonds.ts + atomicMin claim) │
│  Supplies host clock and electrode drive  │   │  • deposit (deposit.ts + atomic i32 accum) │
│  No time-stepping solver on CPU           │   │  • pump (pump.ts + local pad reservoir)    │
└───────────────────────────────────────────┘   │  • thermostat (thermostat.ts + pcg4d RNG)  │
                                                │  • reduceDiagnostics (thermostat.ts, 0017) │
                                                └────────────────────────────────────────────┘
```

### Module Responsibilities:

| Subsystem | Source Path | Primary Responsibilities | Concurrency & Memory Boundaries |
| :--- | :--- | :--- | :--- |
| **Schema & Setup** | `src/sim/` | Scene and material schema (including the `PHYS-2A` calibrated `DEFAULT_MATERIALS` table and the `sampleBoundOrbitalVel` truncated relativistic Boltzmann sampler), world settings and stability gates (`checkStability`, `computeMinStableTemperature`), multi-electrode flood-fill discovery, capacitive insulated Gate detection, exact 4-quadrant dual-cell CIC pad overlap $w_{\text{pad}}$ and sponge-disjoint topological exterior bridge $\mathbf{g}_b$ (`buildElectrodeDriveData` in `psu.ts`), surgical cell morphing with curl-free incremental Gauss reconciliation (`morphSceneCells` + `solvePoissonDelta` in `poisson.ts`, uploaded to GPU by `GpuState.syncMorphedState`), initial particle and bond layout (`128` dormant reservoir slots per conduction pad), directed segment normal ammeter line-integral helpers. Mehrstellen cold-start and warm-sweep counts scale as `max(40, round(40 * extent / 70))` and `max(6, round(6 * extent / 70))`, where `extent` is the larger scene dimension in sites. Never advances simulated time ([ADR-0021](adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md)). In active browser playback, `advanceClock(session.state)` advances clock and AC phase alongside GPU at zero physics compute cost ([ADR-0017](adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md)). | Pure synchronous TypeScript. Operates on flat `Float64Array`, `Int32Array`, and typed particle structs with zero per-step heap allocations. |
| **WebGPU Compute & Diagnostics** | `src/webgpu/stages/`, `src/webgpu/engine.ts` | The only time-stepping engine. Dispatches the `FULL_STEP` compute stages, plus GPU-native diagnostic reductions (`reduceDiagnostics` in `stages/thermostat.ts`, [ADR-0017](adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md)). Evaluates 2D Maxwell FDTD + pad-buffered continuous Thevenin boundary closure (`solveTheveninDrive` & `applyBridgeDrive` in `fields.ts`), particle movement with 2DEG Fermi degeneracy pressure (`push.ts`), bond arbitration, atomic charge deposition + continuous pad charge (`rho[0..3*nRho)`), read-only diagnostic 4-color Mehrstellen gauge relaxation (`relaxPhiColor0..3`), and post-`halfB` local zero-jump reservoir thermalization (`runPadReservoir` in `pump.ts`). Synchronizes pinned per-electrode target potentials (`electrodeState[0..16)` via `uploadElectrodePhi`). Reduces voltmeter line integrals, ammeter crossings, and temperatures directly in VRAM. | Storage buffers in GPU VRAM (`electrons`, `nuclei`, `fieldEB`, `fieldJ`, `accum`, `claims`, `rho`, `phi`, `electrodeDrive`, `electrodeState`, `padMeta`, `padNodes`, `probeResults`; $\le 8$ per stage). 16-byte std430 alignment. Double-buffered asynchronous staging ring for non-blocking diagnostic readbacks; `GpuState.readBuffersPacked()` packs all snapshot buffers at 4-byte-aligned offsets into one `COPY_DST | MAP_READ` staging allocation with exactly one sequential `mapAsync(READ)` (never `Promise.all`, `ADR-0012` December 2026 amendment), and `WebGPUEngine.flushDiagnostics()` awaits the fresh map with a single `onSubmittedWorkDone()` fallback only when no slot mapped. |
| **Snapshot Evaluators** | `src/webgpu/evaluators.ts` | Conservation and residual checks for tests and measurement, over a `GpuSnapshot` and an `EvaluatorContext`: `snapshotEnergy` (cancellation-free relativistic electron kinetic energy), `snapshotTotalCharge`, `snapshotMomentum` (relativistic electron momentum $\gamma m_e \mathbf{v}$), plus `poissonResidual` for isolated Mehrstellen solves and `continuityResidual` on integer `accum` values. They replace `Engine.energy()` and `Engine.totalCharge()` (ADR-0001, ADR-0021 Decision 9). | Pure TypeScript with `Float64` accumulation. Never runs in playback: reading a snapshot is a blocking GPU readback. |
| **WebGPU Renderer** | `src/webgpu/renderer.ts` | Multi-pipeline render pass rendering background materials, smoothed voltage heatmaps, vector fields ($\mathbf{E}, \mathbf{S}$) with sublinear power-law tone mapping ($\gamma \approx 0.35$) and Dirichlet PSU contact pad masking, scalar fields ($B_z$), bond springs, and cometed particles. | Direct read-only storage buffer access to simulation VRAM in a single render pass targeting the canvas swapchain texture. |
| **Interactive UI** | `src/ui/` | Viewport camera with pan/zoom, headless session controller (`sessionController.ts`), canvas gesture handlers (`workspaceEvents.ts`), 10 interactive paint brushes with Teacher Unlock mode, sparse dopant brush (`dopantStride`), auto-insulated wire routing (`autoInsulate`), $\pm 20\text{ V}$ source voltage & Gate voltage ($V_G$) sliders, live switch toggle (`#btn-switch`), dual-axis DSO oscilloscope with decoupled V/A scaling and aligned zero reference, directed ammeter HUD overlay canvas, Teacher Lesson Authoring modal (`#dialog-author-lesson`), zero-dependency inline HTML sanitizer (`sanitizeHtml.ts`), bounded `#e=` URL hash and JSON state serialization (`share.ts`), WebGPU `device.lost` recovery banner (`#gpu-recovery-banner` via `modals.ts` + `createGpuRecoveryController`), hover tooltips. | Manages DOM events, `<dialog>` prediction and authoring modals, and high-DPI scaling ($\text{DPR} \le 2.0$). Samples asynchronous GPU diagnostics via `pollDiagnostics()` (gated off during `deviceLost` and `rebuildingEngines`). |
| **Deployment Scripts** | `scripts/` | Local area network static HTTP server (`serve.js`), active interface scanner, automatic port retry, runtime metadata output (`server-info.js`). | Node.js standalone CLI utilities. Writes `.server-info.json` in workspace root. |

---

## 3. Data Flow & Execution Pipeline

The browser rendering loop is driven by `requestAnimationFrame`. On each animation frame, the composition root (`app.ts` / `sessionController.ts`) advances the GPU compute simulation across `session.stepsPerFrame` sub-steps (default 4), polls asynchronous diagnostic reductions, updates oscilloscope probe time-series, and renders the scene ([ADR-0017](adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md)):

```mermaid
graph TD
  subgraph HostLoop["Animation Frame Cycle (app.ts / sessionController.ts)"]
    RAF["requestAnimationFrame"] --> StepCheck{"Running & Valid?"}
    StepCheck -- Yes --> SubSteps["Advance GPU (default: 4 sub-steps)"]
    StepCheck -- No / Paused --> RedrawOnly["Redraw Static View"]
    SubSteps --> SyncCPUClock["advanceClock(session.state)\n(Clock & AC Phase Sync at Zero Physics Cost)"]
  end

  subgraph GPUUpload["Electrode Drive Synchronization"]
    SubSteps -.->|"uploadPhi(phi, true)"| GPUBufferPin["electrodeState[0..16) Storage Buffer\n(Preserves Live Interior phi)"]
    SubSteps -.->|"writeBuffer(buffers.params)"| GPUBufferParams["SimParams Uniform Buffer"]
  end

  subgraph GPUPipeline["WebGPU Compute Pipeline (WebGPUEngine.step)"]
    GPUBufferParams --> GPUStepSequence["CommandEncoder.beginComputePass()"]
    GPUBufferPin -.-> GPUStepSequence
    GPUStepSequence --> GPUStageHalfB1["1. halfB (Bz half-step)"]
    GPUStageHalfB1 --> GPUStagePush["2. push (Boris + Atomic Reaction Forces)"]
    GPUStagePush --> GPUStageBonds["3. bondEvents (atomicMin Claim Arbitration)"]
    GPUStageBonds --> GPUStageDeposit["4. deposit (Exact Fixed-Point Esirkepov + rho_pad)"]
    GPUStageDeposit --> GPUStageFields2["5. advanceE: murSnapshot, updateE, solveTheveninDrive, applyBridgeDrive, boundaryE, relaxPhiColor0..3"]
    GPUStageFields2 --> GPUStageHalfB2["6. halfB (Bz half-step)"]
    GPUStageHalfB2 --> GPUStagePump["7. pump (runPadReservoir Local Carrier Thermalization)"]
    GPUStagePump --> GPUStageThermo["8. thermostat (pcg4d RNG Thermalization)"]
    GPUStageThermo --> GPUStageFinish["9. finishStep (step counter + reduceDiagnostics)"]
  end

  subgraph GPUDiagnostics["WebGPU Autonomous Diagnostics (ADR-0017)"]
    GPUStageFinish --> DiagPass["reduceDiagnostics (stages/thermostat.ts)"]
    DiagPass --> WorkgroupReduct["Workgroup Shared Reductions (@workgroup_size 64)"]
    WorkgroupReduct --> ProbeBuffer["probeResults Storage Buffer (512B)"]
    ProbeBuffer -.->|"copyBufferToBuffer"| StagingBuffer["Double-Buffered Staging Ring (MAP_READ)"]
    StagingBuffer -.->|"non-blocking pollDiagnostics()"| HostSample["ProbeManager.sample()"]
    HostSample --> ScopeRing["TimeSeriesRing Ring-Buffer Append"]
    ScopeRing --> ScopeCanvas["renderOscilloscope() on #scope-canvas"]
    HostSample --> HUDCanvas["renderCanvasOverlay() on #overlay-canvas"]
  end

  subgraph GPURender["WebGPU Render Pass (CanvasRenderer)"]
    GPUStageFinish -.->|"Zero Readback (VRAM)"| RenderPass["beginRenderPass(swapchainView)"]
    RenderPass --> LayerBg["Layer 1: Material Grid & Smoothed Potential"]
    LayerBg --> LayerFields["Layer 2: Field Vectors (E, S, Bz)"]
    LayerFields --> LayerBonds["Layer 3: Lattice Springs & Hole Rings"]
    LayerBonds --> LayerParticles["Layer 4: Conduction Particles & Comet Tails"]
  end

  ScopeCanvas --> FinalComposition["Composite Screen Output"]
  HUDCanvas --> FinalComposition
  LayerParticles --> FinalComposition
```

---

## 4. Subsystem Invariants & Core Constraints

### 4.1 Numerical Stability Gate & Relativistic Electron Kinematics
Every preset and custom scene configuration must satisfy all criteria in `checkStability()` (`src/sim/world.ts`):
1. **Light CFL Condition**: $c \cdot \Delta t \cdot \sqrt{2} / \Delta x \le 1.0$ (numerical wave speed does not exceed the grid).
2. **Plasma Frequency Resolution**: $\omega_p \Delta t = \sqrt{n_0 / (\varepsilon_0 m_e)} \cdot \Delta t \le 0.2$ (resolves fast plasma oscillations).
3. **Debye Length Resolution**: $\Delta x \le \lambda_D = \sqrt{\varepsilon_0 T / n_0}$ (eliminates non-physical grid self-heating; `computeMinStableTemperature()` in `src/sim/world.ts` computes the exact 1-ULP-guarded floor $T_{\min} = \Delta x^2 n_{\max} / \varepsilon_0$, enforced across snapshot restore, storyboard steps, scene/material/history mutations, engine rebuilds, and the dynamic `#slider-temp` minimum in `src/ui/sessionController.ts` and `src/ui/app.ts` with no sub-floor `buildEngine()` bypass).
4. **Grid Commensurability & Subluminal Electron Kinematics**: Integer grid subdivision `1 / dx >= 2` (`ADR-0019`), and relativistic 4-momentum electron updates (`borisPush` and `crossBarrier4Mom` in `src/webgpu/stages/push.ts`, Dunkel–Hänggi `thermostatElectrons` in `src/webgpu/stages/thermostat.ts`, and 2D Maxwell–Jüttner `sampleThermalElectronVel` in `src/sim/bonds.ts`) that enforce $|\mathbf{v}| < c$ (`ADR-0001`, `ADR-0010`).

### 4.2 Exact Discrete Charge Conservation & Adjoint Work-Current Duality
- Deposition uses the **Esirkepov scheme** (`src/sim/deposit.ts`, `src/webgpu/stages/deposit.ts`), where charge $\rho$ is deposited at cell vertices and current $\mathbf{J}$ is deposited at staggered Yee faces using differences of 1D shape functions.
- This ensures the discrete continuity equation $\partial \rho / \partial t + \nabla \cdot \mathbf{J} = 0$ holds identically.
- On the GPU, coordinates are snapped to $1/256$ of a cell before current evaluation, allowing exact integer accumulation in `atomic<i32>` buffers with scale factor $2^{17}$.
- **Adjoint Force Gather & 1-ULP Reflection**: Bulk free electrons gather Lorentz electric fields via the Esirkepov-adjoint $S_0 S_1$ / $S_1 S_0$ interpolator `sampleForceE` (`src/webgpu/wgsl/common.ts`, `ADR-0003`), nuclei use the $C^1$ `smoothstep` cell-face collar `sampleNucleusForceE` (`src/webgpu/stages/push.ts`), and upper-wall specular bounces clamp within 1 ULP of `[lo, hi)` (`oneUlpBelow` / `reflectIntoCell`).

### 4.3 Emergent Solid-State Physics
- **No Hole Particles**: Holes are strictly empty bond slots in the valence band (`slotOccupant[slot] == -1`). Apparent positive hole current emerges exclusively from bound electrons hopping between adjacent slots in the opposite direction (`src/sim/bonds.ts`, `src/webgpu/stages/bonds.ts`, ADR-0005).
- **Extrinsic Doping & Valence Hopping**: Donor atoms supply loosely bound conduction electrons ($Z = +1$, $E_{\text{bind}} = 0.05\text{ eV}$), producing majority electron drift. Acceptor atoms supply vacant valence bond slots ($Z = -1$, $E_{\text{bind}} = 0.05\text{ eV}$) that permit bound valence electrons to hop between adjacent atoms in the opposite direction. Apparent positive hole current emerges purely through valence electron vacancy transitions without introducing positive mobile particles.
- **Conservative Valence-Bond Hamiltonian & Dielectric Integrity**: Every bonded species uses one smooth saturating Gaussian orbital well `U_orb(r) = -E_b exp(-k r^2 / (2 E_b))` applied by `pushElectrons` as `fBond = -(k exp(-springU / E_b)) d` with the exact `FORCE_SCALE` host reaction, plus the Option S slot-referenced evaluator (`U_slot = E_b (1 - exp(-k r^2 / (2 E_b)))` occupied, `+E_b` on active vacant slots) in `snapshotEnergy`/`subBoxEnergyAndBathPower`. There is no harmonic wall, no stiffness multiplier, and no force cutoff: the force peaks at the saddle `r_* = sqrt(E_b / k)`, giving the closed-form breakdown field `q E_crit = sqrt(k E_b / e)` with `e = Math.E`. `DEFAULT_MATERIALS[Insulator] = (bondStiffness: 1.35, freeingEnergy: 22.0, bindingEnergy: 22.0, energyOffset: 14.0)` reproduces bulk `eps_r(0) = 1 + 1 / 1.35 = 1.741` and `q E_crit = 3.305 V/site`, while `freeingEnergy == bindingEnergy` across all bonded species. Freeing/capture/hop (`src/webgpu/stages/bonds.ts`) evaluate the local `3x3` Gaussian core potential and the snapped-CIC Fermi chemical potential deltas from `rho[nRho .. 2 * nRho)` (capture subtracts the captured electron's own pre-push CIC weights), arbitrate slot/nucleus/neighborhood ownership with deterministic `atomicMin`, and deposit exact released energy as momentum-free `pairKickNuclei` phonon kicks, conserving `snapshotEnergy.total` and relativistic `snapshotMomentum` per event. Bound-electron proper velocities use the truncated relativistic Boltzmann sampler `sampleBoundOrbitalVel`, and the Dunkel–Hänggi thermostat applies unscaled noise to bound electrons.
- **Unified World Regime & Sole On-Site Valence Topology (`PHYS-3`)**: `DEFAULT_WORLD` freezes one first-principles regime (`c = 5`, `coreRepulsion = 0.45`, `coreRadius = 0.5`, `latticeScattering = 'displacementOnly'`, `surroundingsTemperature = 0.25`, `heatExchangeRate = 0.1`, `dampedWall = true`, `mirrorBoundaryCore = true`, `wallRestitution = 1.0`), and `CANONICAL_LESSON_WORLD` carries the matching six staged keys. `resolveWorldSettings` has no `coreRadius > 0.3001` inference; `_pad0` bits 1/2 are absolute `dampedWall`/`mirrorBoundaryCore`; `relaxCoupling`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`, `contactUnsticking` and `pumpInteriorReplenish` are retired schema keys stripped from `v: 1`/`v: 2` snapshots by `KNOWN_LEGACY_WORLD_KEYS`. `buildBondTopology`/`populate`/`morphSceneCells` use the sole on-site `dir = 4` orbital assignment, `BondStage` uses the `r = 1` 3x3 capture stencil and `latticeSinkPairs` unconditionally, `relaxPhiColor0..3` runs every step as a read-only diagnostic, and the Dunkel–Hänggi bath thermostats every active carrier (`bound != 2u`) whenever `heatExchangeRate > 0`.
- **Emergent Field-Effect Gating & MOSFET Channel Inversion**: A capacitive Gate electrode is separated from the semiconductor channel by a dielectric `Insulator` ($\text{SiO}_2$). Applying a positive gate voltage ($V_G > 0$) sets up a transverse electric field $E_y$ across the oxide. The field penetrates into the channel, electrostatically bending the potential and attracting a conducting inversion layer of free electrons from the N+ Source/Drain reservoirs into the channel beneath the oxide. This modulates Source–Drain conduction current ($I_D$) while the Gate current remains identically zero ($I_G = 0$) because the Gate is insulated from the conduction lattice.
- **Lattice-Coupled Resistance**: Electrical resistance emerges from electrons scattering off thermally vibrating nuclei tethered by harmonic springs via a smooth $3 \times 3$ Gaussian nuclear core potential (with no discontinuous step cutoffs). Energy is transferred directly into nuclear vibrations (phonons), producing authentic Joule heating.
- **Inductive Back-EMF & Local Open-Switch Barrier**: Magnetic induction emerges strictly from the self-consistent Biot-Savart $B_z$ generated by circuit currents in a hollow `Vacuum` coil core (outside equipotential PSU contact footprints) and the curl of electric fields via Faraday's law ($\nabla \times \mathbf{E} = -\partial_t \mathbf{B}$). An open switch (`MaterialCode.Switch`) is a strictly local unit-cell barrier: `transitionDelta` returns an impassable $1e30\text{ eV}$ on every face adjoining an open `Switch`, including internal `Switch | Switch` faces, so `crossBarrier4Mom` specularly reflects electrons with no position snapping or velocity kick and current is interrupted without lumped $V = L \frac{dI}{dt}$ equations or particle teleportation. The `f5-inductor` loop is a 1-turn, 8-site-wide, $45^\circ$-chamfered C-loop enclosing a 258-site hollow `Vacuum` core with both PSU contacts outside the core.

### 4.4 Pad-Buffered Continuous Thevenin Boundary Closure & Capacitive Insulated Gate
- **Parameter-Free Exterior Bridge Drive (`buildElectrodeDriveData`, `solveTheveninDrive`, `applyBridgeDrive`)**: Whenever electrodes exist (`padCount > 0`), `buildElectrodeDriveData` (`src/sim/psu.ts`) computes each electrode's exact 4-quadrant dual-cell CIC overlap $w_{\text{pad},e}[g] \in \{0, 0.25, 0.5, 0.75, 1.0\}$ ($\sum_g w_{\text{pad},e}[g]\,\Delta x^2 = N_{\text{sites}}(e)$) and solves a `Float64` diagonally preconditioned CG weighted-elliptic exterior bridge field $\mathbf{g}_b$ (`Vacuum` + `branchSites` weight `1.0`, interior matter weight `1e-4`, strictly disjoint from the 4-Yee-cell open-boundary `Bz` sponge with automatic perimeter fallback) and zero-$R_{\text{int}}$ step elastance $M_{ab} = (\Delta t / \varepsilon_0) \sum_e g_{a,e} g_{b,e}\,\Delta x^2$. During `advanceE` (`src/webgpu/stages/fields.ts`), `solveTheveninDrive` evaluates collocated $V_{\text{bridge},b}(\mathbf{E}) = -\sum_e g_{b,e} E_e\,\Delta x^2$ and solves $I_{\text{ext},a} = \sum_b (M^{-1})_{ab} (\mathcal{E}_b - V_{\text{bridge},b})$, while `applyBridgeDrive` injects $-\frac{\Delta t}{\varepsilon_0}\mathbf{J}_{\text{ext}}$ into $\mathbf{E}$ and accumulates $-\Delta t\,\nabla_h \cdot \mathbf{J}_{\text{ext}}$ into persistent continuous pad charge $\rho_{\text{pad}}$ (`rho[2 * nRho .. 3 * nRho)`) and `rho_total` (`rho[0 .. nRho)`), preserving exact discrete Gauss's law and interior solenoidal Faraday circulation without `couplePhiToE`, `snapshotPhi`, `pinPhi`, or interior $\mathbf{E}/B_z$ clamps ([ADR-0006](adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md)).
- **Local Zero-Jump Carrier Reservoir (`PadReservoirStage`)**: Immediately after the second `halfB` in `FULL_STEP`, `runPadReservoir` (`src/webgpu/stages/pump.ts`) integrates each conduction pad's continuous reservoir charge $Q_{\text{pad}} = \sum_g (w_p[g]/w_{\text{sum}}[g]) \rho_{\text{pad}}[g]\,\Delta x^2$. Inside $(-0.5, +0.5)$ it leaves particles untouched; when $Q_{\text{pad}} \le -0.5$ it spawns one dormant `bound: 2 -> 0` electron at a 2D Maxwell–Jüttner thermal velocity (`STREAM_PUMP`) across 100% of pad `p`'s sites while adding $+1e$ snapped CIC weight to $\rho_{\text{pad}}$ and $+1$ to `q_free`; when $Q_{\text{pad}} \ge +0.5$ it absorbs one `bound: 0 -> 2` free electron inside 100% of pad `p`'s sites while subtracting $-1e$ snapped CIC weight from $\rho_{\text{pad}}$ and $-1$ from `q_free`, leaving `rho_total` and `snapshotTotalCharge` invariant at every step.
- **Heterojunction Fermi Alignment & Ohmic Contact Closure (`PHYS-2B`)**: `Silicon`, `Donor`, and `Acceptor` share homojunction orbital wells (`Eb < 3.5` semiconductor cutoff, `DEFAULT_FERMI_PRESSURE` co-update in `src/sim/materials.ts` and `src/ui/sessionController.ts`), resolving sparse embedded dopant sites via `isSparseDopantIon` / `resolveSparseHostCode` / `effectiveHostCode` (including virtual balanced junction code `9`). `pushElectrons` (`src/webgpu/stages/push.ts`) retires `junctionBarriers` and `isPDopedSite`, replacing them with `fermiSiteDeficit` gradients, time-reversal-symmetric `contactSaddleBoost` crest reflection in `crossBarrier4Mom` on `Conductor <-> P-Acceptor` faces, and specular `isBoundImpassable` dielectric orbital confinement. `BondStage` (`src/webgpu/stages/bonds.ts`) enforces `wonNeighborhood3x3` capture arbitration, `blocksCrossInterfaceValence`, `isOhmicCondToP` bilateral Ohmic recombination, Wigner-gated heterogeneous `hopChoose`, and exothermic `freeingApply`, while `solveTheveninDrive` (`src/webgpu/stages/fields.ts`) references insulated gates to Source (`V_G = V_S + V_GS`) and `sampleBandProfile` (`src/ui/bandProfile.ts`) computes dynamic `pnSign` and `kFermi` and smooths `eTangential` with the orientation-invariant semiconductor-clamped tent filter (`BAND_FIELD_FILTER_RADIUS_CELLS`, `PHYS-4`).
- **Capacitive Insulated Gate Detection (`isInsulatedGate`)**: During 4-connected electrode discovery (`src/sim/psu.ts`), any electrode island that borders `Insulator` sites and has zero conduction/semiconductor neighbors (`Metal`, `Silicon`, `Donor`, `Acceptor`, closed `Switch`) is classified with `isInsulatedGate: true`. Insulated gates participate in capacitive Thevenin bridge branches (`padRho` charging across the gate oxide) while `populate` (`src/sim/bonds.ts`) allocates `0` reservoir slots and `runPadReservoir` skips `(flags & 2u) != 0u`, guaranteeing $I_G = 0$.
- **Read-Only Diagnostic Potential & Target Synchronization (`electrodeState`)**: On the GPU (`src/webgpu/stages/fields.ts`), `relaxPhiColor0..3` relaxes `phi` as a read-only diagnostic 4-color 9-point Mehrstellen gauge solve over `rho_total` (homogeneous Neumann mirror edges with `phi[0] = 0.0` on open boundaries, homogeneous Dirichlet `0.0` on conducting boundaries, zero interior `nodeElectrodeId` pins, and zero feedback into $\mathbf{E}$). Per-electrode target potentials synchronize via `uploadElectrodePhi` (`src/webgpu/state.ts`) into `electrodeState[0 .. 16)` (`usePinnedPhi` in `params._pad0`). `reduceDiagnostics` (`src/webgpu/stages/thermostat.ts`) and CPU fallback `evaluateProbe` (`src/ui/probes.ts`) evaluate `PROBE_TYPE_VOLTMETER` via diagnostic `dPhi` on closed-switch DC steps and switch to $-\int \mathbf{E}\cdot d\mathbf{l}$ whenever `switchOpen` is set or `paramHasAcElectrode()` (`SIM_FLAG_HAS_AC_ELECTRODE`, bit 27 in `params._pad0`, synchronized via `GpuState.create`/`updatePumpContacts`) is active ([ADR-0017](adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md) December 2026 amendment).

### 4.5 2DEG Fermi Degeneracy Pressure Force
- **Boundary Condensation in Curved Conductors**: In a purely classical Particle-in-Cell simulation, conduction electrons drifting through curved geometries (such as wide chamfered coil turns or sharp wire bends) experience magnetic Lorentz forces ($\mathbf{v} \times \mathbf{B}$) and mutual Coulomb attraction toward positive grid nodes, collapsing into 1D boundary sheets along conductor edges.
- **Physical Formulation**: In a two-dimensional electron gas (2DEG), the Pauli exclusion principle generates an emergent degeneracy pressure $P_{\text{deg}} = \frac{1}{2} K_{\text{deg}} n_f^2$ ($\mu_F = K_{\text{deg}} n_f$), yielding a chemical-potential force per free electron $\mathbf{F}_{\text{deg}} = -\nabla \mu_F = -K_{\text{deg}} \nabla n_f$. On the node grid (`1 / dx` integer $k_N \ge 2$), raw snapped CIC free-electron weights $Q_{f,g}$ are accumulated into `rho[nRho .. 2 * nRho)` (`src/webgpu/stages/deposit.ts`), each particle's own snapped weights $w_{s,pg}$ are subtracted identically in `f32`, and each node is normalized by its walkable dual area $A_g = m_g / (4 k_N^2)$ over conducting and semiconducting quadrants:
  $$U_F = \frac{K_{\text{deg}}}{2} \sum_g A_g^{-1} \Bigl(Q_{f,g}^2 - \sum_p w_{s,pg}^2\Bigr), \quad \mathbf{F}_p = -K_{\text{deg}} \nabla_{\mathbf{x}_p} \sum_g A_g^{-1} w_g(\mathbf{x}_p)(Q_{f,g} - w_{s,pg})$$
  where $K_{\text{deg}} = 0.60$ (`DEFAULT_WORLD.fermiPressure = DEFAULT_FERMI_PRESSURE`).
- **Bond-stage chemical potential reuse**: `src/webgpu/stages/bonds.ts` evaluates the same walkable-dual-area Fermi chemical potential deltas (`fermiDeltaFreeing` / `fermiDeltaCapture`) with the shared `fermiNodeInvA` normalization, so freeing a saturated orbital into the free-electron gas and recapturing it pay and release exactly the Fermi (plus local `3x3` Gaussian core) energy that `snapshotEnergy` accounts for.
- **Curl-Preserving Electromagnetic Compatibility**: Unlike artificial damping of electric fields $\mathbf{E}$ (which would erase Faraday induction $\nabla \times \mathbf{E}_{\text{rot}} = -\partial_t \mathbf{B}$), the Fermi degeneracy pressure acts as an internal conservative particle-pair force in the Boris push stage (`src/webgpu/stages/push.ts`, tracked in `snapshotEnergy(...).fermi` in `src/webgpu/evaluators.ts`) without altering the Maxwell Yee-grid fields or Poisson potential equation.

### 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope
- **Dual-Axis DSO Auto-Ranging**: To display simultaneous voltage ($V$) and current ($I$) waveforms with vastly different dynamic ranges without mutual compression, the oscilloscope (`src/ui/probes.ts`) groups time-series by physical unit and calculates independent vertical scales $[V_{\min}, V_{\max}]$ and $[I_{\min}, I_{\max}]$ with unit-specific minimum spans (`DEFAULT_UNIT_MIN_SPANS`).
- **Aligned Common Zero Reference**: For channels crossing zero, the vertical axes dynamically rescale around a unified common fractional zero level ($Z \in (0, 1)$), aligning zero volts and zero amperes along the identical horizontal grid division line. Dual-color vertical axis ticks and value readouts provide clear quantitative readings.
- **Signal Averaging**: To filter out high-frequency thermal velocity fluctuations ($v_{\text{th}} \approx \sqrt{T / m}$) from discrete PIC particles without inducing phase distortion, the oscilloscope and HUD apply a default moving-average window measured in simulation steps (the default of `scopeAveragingWindow` in `src/ui/sessionController.ts`; ammeters are then smoothed by `ProbeManager.ammeterEmaAlpha`, normalised to elapsed steps), suppressing thermal noise by $>10\times$. `ProbeManager` (`src/ui/probes.ts`) keeps one sample per frame on both engines, so the window spans the same simulation time on each.
- **Directed Ammeter Normal Convention**: The line current diagnostic $\int \mathbf{J} \cdot \hat{\mathbf{n}} \, dl$ (`src/sim/diagnostics.ts`) uses a directed normal vector $\hat{\mathbf{n}} = \left(\frac{y_1 - y_0}{L}, -\frac{x_1 - x_0}{L}\right)$ strictly aligned with the ammeter probe segment endpoints $(x_0, y_0) \to (x_1, y_1)$ and its rendered on-canvas HUD sense arrow (`src/ui/overlay.ts`). For vertical segments, $y_1 > y_0$ measures current in the $+x$ normal direction; for horizontal segments, $x_1 > x_0$ measures current in the $-y$ normal direction (screen-space down). Conventional current flowing along the arrow yields positive measured current ($I > 0$).

### 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping
- **Perceptual Power-Law Tone Mapping**: The Poynting vector $\mathbf{S} = \mathbf{E} \times \mathbf{B} / \mu_0$ spans several orders of magnitude between high-field battery terminals and distant radiated fringes. To present both localized battery energy extraction and circuit transmission without blinding saturation, the fragment shader (`src/webgpu/renderer.ts`) applies sublinear power-law tone mapping ($\gamma \approx 0.35$):
  $$\text{visualMag} = \operatorname{clamp}\left( (50 \cdot \|\mathbf{S}\|)^{0.35}, 0, 1 \right) \cdot \text{mask}_{\text{PSU}}$$
- **Dirichlet PSU Contact Pad Masking**: Equipotential Dirichlet PSU contacts enforce steep synthetic boundary potentials, creating localized field discontinuities. The Poynting shader attenuates energy flow inside contact pads (`matCode == 6 || matCode == 7`) using $\text{mask}_{\text{PSU}} = 0.15$, highlighting the authentic physical flow of electromagnetic energy from the source through outer vacuum space into resistive loads.
- **Voltage-Invariant `Charge rho` Convolution & `Donor (+)` Screening (`PHYS-4`)**: In `WGSL_RENDER_GRID` (`src/webgpu/wgsl/renderShaders.ts`), `voltageMapMode == 1u` (`isRhoMode`) bypasses `renderParams.fieldGain` so fixed space-charge density renders with bias-invariant saturation, and `sampleConvolvedVoltage` steps at Yee pitch (`params.dx`) across `rTaps = select(R * sub, min(R * sub, 16), isRho)` sub-cells with a $3\sigma$ Gaussian window so lattice-cell dipole pairs average smoothly without stroboscopic nuclear aliasing. In `WGSL_RENDER_PARTICLES` (`vsNuclei`), `isDonor` evaluates free-electron screening at `strideE = select(1u, (nElec + 4095u) / 4096u, nElec > 4096u)` so evacuated reverse-bias N-side donor ions uncover visibly.

### 4.8 Verification Harness & Test Suite Architecture
- **Dawn parallel suites (`vitest.gpu.config.ts`, `scripts/test-gpu.sh`)**: Dawn forks scale dynamically (`cpus >= 6 ? 2 : 1`, positive-integer `EC_GPU_MAX_FORKS` override) while one exclusive `/tmp/electron-canvas-gpu.lock` `flock` wraps the whole run; when `LP_NUM_THREADS` is unset and effective forks are `>= 2`, the script exports `LP_NUM_THREADS = max(1, floor((nproc - 2) / forks))`. Every ad-hoc Dawn loop drains `onSubmittedWorkDone()` in `<= 100`-step chunks (`stepDrained` / `advanceDcSteps`).
- **RTX long collector (`tests/long/helpers/lessonContractsCollect.ts`, `tests/long/lesson-contracts.test.ts`)**: the default plan runs `126` atomic `(task, seed)` jobs, including the 13 `PERF-1` relocated Tier 1/Tier 2 kinds (`f3EnergyThroughField`, `l02PoyntingSmoothness`, `l07StoryboardGauss`, `l12StoryboardContract`, `l13StoryboardContract`, `tier1BondsV14`, `tier1BondsF4`, `tier1BondsF7`, `tier1RelationsF1`, `tier1RelationsF2`, `tier1RelationsF3`, `sessionF2Polarity20V`, `tier1ConservationF63`); pure scene builders in `tests/long/helpers/tier1Scenes.ts` import only `src/sim/scene.ts`. `scripts/measure-core.ts` batches pure-DC warmups only when `warm > 1024`, no pump, and no active AC electrode, keeping frame 1 and the final `>= 1,024` warm steps plus every window frame on `stepFrameSettled()`.
- **Fast unit and mutation runners**: `scripts/graphify-daemon.mjs` supports `EC_GRAPH_DEBOUNCE_MS` / `EC_GRAPH_LOCK_POLL_MS` test overrides; `scripts/mutation-runner.mjs` caches `vitest list --filesOnly` once per config; `tests/sim/psu.test.ts` checks every bridge edge with a zero-violation counter; `tests/ui/canvas-divergence.test.ts` walks each preset sequentially with one session.

---

## 5. Curated Curriculum Presets & Teacher Lesson Authoring

### 5.1 Curated Curriculum Presets (`src/ui/experiments.ts`)
The application includes 14 curated lessons accessible via the experiment picker (`STAGE1_EXPERIMENTS`). `lessons/*.json` is generated from this array by `npm run export:lessons`; edit `src/ui/experiments.ts`, never the JSON. Lesson titles below are paraphrased; the exact titles live in `lessons/index.json`.

| Preset ID | Title | Core Physical Principle |
| :--- | :--- | :--- |
| `f1-materials-first-principles` | 0. Conductors, Insulators, Semiconductors & Semimetals | Whether a material conducts follows from covalent bond slots and binding energy alone. |
| `f2-field-before-flow` | 1. Electric Field Propagation Before Charge Drift | Maxwell wave propagation at speed of light $c$ establishes surface charge gradients long before physical electron drift begins. |
| `f1-wide-vs-narrow` | 2. Wire Geometry & Resistance (Wide vs. Narrow) | Emergent Ohm's law ($R \propto L/A$) from microscopic electron-lattice collisions in geometries of varying cross-section. |
| `f3-energy-through-field` | 3. Poynting Vector & Energy Transport | Energy flows from battery to resistor through electromagnetic fields in the surrounding space ($\mathbf{S} = \mathbf{E} \times \mathbf{B} / \mu_0$), not inside wire bulk. |
| `f4-capacitor` | 4. Capacitor Charging & Displacement Current | True Maxwell displacement current ($\varepsilon_0 \partial \mathbf{E} / \partial t$) completes the circuit across a dielectric insulator gap until full charge counter-EMF builds. |
| `f5-inductor` | 5. Hollow-Core Coil Inductor & Magnetic Kick | Magnetic energy storage in a 1-turn chamfered hollow-core coil; opening the switch reverses coil polarity and drives the switch voltage above the supply via Faraday curl $\nabla \times \mathbf{E} = -\partial \mathbf{B} / \partial t$. |
| `f6-metal-temperature` | 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals) | In the classical `displacementOnly` regime, thermal lattice vibrations ($\langle u^2 \rangle \propto T$) create oscillating nuclear-dipole scattering while higher thermal speed ($v_{\text{th}} \propto \sqrt{T}$) shortens deflection interaction time and raises classical effusion/ballistic throughput—contrasting quantum metals pinned at the Fermi velocity. |
| `f7-silicon-temperature` | 7. Intrinsic Silicon & Temperature (Thermistor) | Valence electrons thermally ionize across bandgap into conduction band at high temperatures, exhibiting negative temperature coefficient of resistance (NTC thermistor). |
| `f7b-extrinsic-doping` | 8. N-Type vs. P-Type Doping (Majority Carriers) | Visual comparison of N-type conduction (free donor electrons drifting through conduction band) vs. P-type conduction (bound valence electrons hopping into vacant acceptor bond slots). |
| `f8-pn-diode` | 9. PN Junction & Diode (Depletion & Rectification) | Spontaneous diffusion creates built-in potential barrier and carrier depletion region; conducts under forward bias ($+V$), blocks under reverse bias ($-V$), rectifies AC sine waves. |
| `f9-mosfet-transistor` | 10. Field-Effect Transistor (N-Channel MOSFET) | Third-terminal capacitive insulated Gate electrode modulates channel inversion layer across gate oxide; controls Source–Drain current ($I_D$) with zero Gate current ($I_G = 0$). |
| `f10-rc-lowpass` | 11. RC Low-Pass Filter (Integrator & Frequency Cutoff) | Series intrinsic-Silicon resistor and shunt parallel-plate capacitor pass DC and low-frequency AC (`f = 0.005`) while shunting high-frequency AC (`f = 0.05`) through displacement current. |
| `f11-rc-highpass` | 12. RC High-Pass Filter (Differentiator & DC Blocking) | Series parallel-plate capacitor blocks steady DC (`V_out ≈ 0`) while passing fast AC (`f = 0.05`) across the dielectric gap to the shunt intrinsic-Silicon load. |
| `sandbox-editor` | 13. Open Sandbox Editor (Teacher / Authoring Mode) | Unrestricted open canvas with all 10 material brushes (`ALL_BRUSHES`), custom electrode placement, and teacher lesson authoring modal. |

### 5.2 Teacher Lesson Authoring UI (`#dialog-author-lesson`)
When Teacher Unlock mode is toggled (`#btn-teacher-unlock`), instructors gain access to the lesson authoring dialog (`#dialog-author-lesson`, opened via `#btn-edit-lesson` in `index.html` and managed in `src/ui/app.ts`):
- **Lesson Metadata**: Custom lesson title and markdown guidance text rendered in the student guidance banner.
- **Interactive Prediction Challenge**: Configurable multiple-choice question (question prompt, 3 selectable option strings, 0-based correct answer index, didactic post-answer explanation). Can be selectively enabled or disabled (`customPrediction === null`).
- **Student UI Profiles**: Checkbox overrides controlling which UI elements students can access when Student Mode is active (`showVoltageSlider`, `showGateVoltageSlider`, `showTempSlider`, `showSwitchToggle`, `showProbes`), plus optional `ExperimentUIProfile.voltageRange` (`{ min, max }`, $-20 \le \min < \max \le 20$, serialized on `SerializedUIProfileOverride`) bounding `#slider-voltage` in Student Mode while Teacher Unlock exposes the full $[-20, +20]\text{ V}$ range.
- **Full Brush Palette**: Teacher Unlock mode provides access to all 10 material brushes (`ALL_BRUSHES`: `metal`, `silicon`, `donor`, `acceptor`, `insulator`, `contactPlus`, `contactMinus`, `switch`, `eraser`, `psu`).

### 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON)
Experiment state serialization (`src/ui/share.ts`) provides full offline portability:
- **Extended Serialized Schema (`SerializedExperimentState`)**:
  - `presetId`: Base experiment preset identifier.
  - `title?`: Custom authored lesson title.
  - `scene`: Grid dimensions ($W \times H$), RNG seed, power supply parameters ($V_{\text{source}}$, on/off, switch, boundary), a single RLE-compressed Base64Url material array (dopants are material codes `Donor = 4` and `Acceptor = 5`, not a separate doping layer), and the electrode configuration array.
  - `layers`: Bitmask of visible display layers.
  - `probes`: Active diagnostic probes (voltmeters, ammeters, thermometers) with exact coordinates.
  - `stepIndex?`, `surroundingsTemperature?`, `activeDockTab?`, `scopeMode?`, `voltageMapMode?`, `scopeAvgSteps?`, `scopeTimePerDiv?`, `spotlightRect?`: Active storyboard step and view-state fields (`voltageMapMode` validates as `'potential' | 'rho'`, `scopeAvgSteps` as integer `[1, 65_536]`, and `scopeTimePerDiv` as finite `(0, 1e6]`; captured alongside `scopeMode` in teacher keyframes and reset to defaults `'potential'` / `512` / `1.0` on steps that omit them).
  - `guidance?`: Authored lesson guidance plain text (escaped via `escapeHtmlText` when copied into derived step callouts).
  - `prediction?`: Authored `SerializedPredictionQuestion` or `null` if explicitly omitted (rendered via DOM `textContent`, never `innerHTML`).
  - `uiProfile?`: Authored `SerializedUIProfileOverride` controlling student-facing controls.
- **Security & Payload Bounds (`SEC-1`)**:
  - **Inline HTML Sanitization (`src/ui/sanitizeHtml.ts`)**: `sanitizeInlineHtml` restricts callout `bodyHtml` at import (`share.ts`), authoring (`sessionController.ts`), and render (`storyboard.ts`) to `{b, strong, i, em, code, sub, sup, br}` with zero attributes, strips `{script, style, iframe, object, embed, svg, math, noscript, template}` content (`embed` void-strip), comments/declarations, and escapes bare `<` to `&lt;` across up to 4 fixed-point passes.
  - **Pre-Parse & Pre-Allocation Bounds (`src/ui/share.ts`)**: `parseExperimentJson` caps raw JSON at `MAX_EXPERIMENT_JSON_BYTES = 262_144` before `JSON.parse`; `decodeExperimentHash` caps `#e=` hashes at `MAX_SHARE_HASH_CHARS = 65_536` (`evaluateShareLink` warns above `SHARE_URL_WARN_CHARS = 8_192` and refuses above `65_536`); `decodeRleBase64Url` bounds `expectedLength <= MAX_SCENE_CELLS = 11_200` (`140 × 80`), `MAX_RLE_BASE64_CHARS = 30_000`, and `MAX_RLE_RUNS = 11_200` before allocation; `validateSerializedExperimentState` caps top-level and per-step arrays (`MAX_PROBES = 16`, `MAX_SHARE_ELECTRODES = 15`, `MAX_STEPS = 64`, `MAX_CALLOUTS_PER_STEP = 16`), string lengths (`256` / `8_192`), and finite numeric DoS fields (`samples [1, 4096]`, `warmupSteps <= 4_000`, `materialOverrides`, `worldOverrides`, electrode voltages/phases `|acPhaseDeg| <= 360`).
- **Transport Formats**:
  - **URL Hash (`#e=...`)**: Base64Url-encoded compressed state string for one-click assignment links.
  - **JSON Export / Import**: Lossless `.json` lesson files for curriculum repositories and offline distribution.
  - **Local Persistence**: `persistSession` keeps one snapshot of an edited session in browser `localStorage` (`STORAGE_KEY`), and saves nothing for a pristine lesson. A session opened from a `#e=` link or a fallback session after `loadStorageState` rejects a non-empty stored payload sets `snapshotDetached = true` so local storage is never silently overwritten or cleared (`resolveStartupSession` preserves rejected payloads untouched with a `startupNotice` toast).
- **WebGPU Runtime Recovery (`SEC-1`)**: `requestSimDevice` (`src/webgpu/device.ts`) forwards `device.lost` and `uncapturederror` callbacks without relaxing mobile baseline limits or `ADR-0012` Dawn pinning. Intentional `reason === 'destroyed'` and stale acquisition tokens are ignored; unexpected device loss or fatal OOM pauses playback, preserves diverged edits, halts GPU stepping/rendering/polling (`rebuildingEngines` also guards ordinary rebuilds), and presents `#gpu-recovery-banner` (`src/ui/modals.ts`) backed by `createGpuRecoveryController` (`src/ui/app.ts`) for one-click device re-acquisition and rebuild.
