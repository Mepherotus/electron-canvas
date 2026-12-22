# First-Principles Refactoring Roadmap (4-Phase Plan)

**Status:** Complete (Phases 1–4 Implemented October 2026)  
**Historical note (November 2026):** This roadmap describes the code as it was in October 2026 (11 presets at the time; `f1-materials-first-principles` was added later, and `DEFAULT_WORLD.fermiPressure` became `DEFAULT_FERMI_PRESSURE` globally in `PHYS-0D`). Where its quoted constants disagree with the code, the code wins. In particular the ammeter band weights are `[0.1, 0.2, 0.4, 0.2, 0.1]` on both engines, not the Gaussian values quoted in §2 below.  
**Scope:** `src/sim/`, `src/webgpu/`, `src/ui/`, `lessons/*.json`

---

## Executive Audit & Critique of Initial Proposal

A comprehensive audit of the CPU simulation core (`src/sim/`), WebGPU compute pipelines (`src/webgpu/`), UI probe/preset layer (`src/ui/`), and exported lesson corpus (`lessons/*.json`) confirmed the core physical diagnosis while uncovering four critical implementation realities that refine the original hypotheses:

1. **Phase 1 Critique (Thermostat Damping & Contact-to-Wire Equilibrium):**
   - *Actual Thermostat Behavior:* In `src/sim/thermostat.ts` (`applyLangevinThermostat`) and `src/webgpu/stages/thermostat.ts` (`thermostatElectrons`), the thermostat did **not** rescale speed magnitudes; it already implemented an exact discrete Ornstein-Uhlenbeck (Langevin) momentum-relaxation + Fluctuation-Dissipation thermal kick (`v <- exp(-gamma * dt) * v + sqrt((1 - exp(-2 * gamma * dt)) * T / m) * N(0,1)`), **but explicitly skipped free conduction electrons (`bound === 0`)**, acting only on nuclei and bound electrons (`bound === 1`) even though `STREAM_THERMO_FREE = 3u` was already reserved in `src/webgpu/wgsl/rng.ts`.
   - *Actual Contact-to-Wire Behavior:* In `src/sim/pump.ts` (`syncContactShielded`), all nuclei inside `ContactPlus`/`ContactMinus` electrodes have `contactShielded[k] = 1`. When `mirrorBoundaryCore` is active in `'full'` mode (`src/sim/engine.ts`, `src/webgpu/stages/push.ts`), static core repulsion onto electrons was already mirrored across `contactShielded` nuclei and empty vacuum boundary neighbors, **except** that: (a) nuclear reaction forces (`fn = -fR`) were omitted on `contactShielded` nuclei, (b) `contactShielded` nuclei still suppressed phonon displacement forces (`fR - fS`) in `'displacementOnly'` mode, and (c) `Engine.energy()` omitted `mirrorBoundaryCore` contributions on `contactShielded` nuclei.
   - *Actual World Overrides Drift:* Nine of the eleven interactive presets in `src/ui/experiments.ts` (`f2`, `f3`, `f4`, `f7`, `f7b`, `f8`, `f9`, `sandbox-editor`) omitted `heatExchangeRate` in `worldOverrides`, silently falling back to `DEFAULT_WORLD.heatExchangeRate = 0.001`, while `f2` and `f5` omitted `fermiPressure: DEFAULT_FERMI_PRESSURE` (`0.60`).
   - *Backward-Compatibility Invariant:* Legacy unit tests (`tests/sim/engineStages.test.ts` golden hashes `LOOP_HASH = '2fae2fdc'`, `BLOCK_HASH = '6dce81a1'` and `tests/e2e/tier1-features.test.ts` `F3.3`) run under raw `DEFAULT_WORLD` (`coreRadius = 0.30` -> `dampedWall = false`, `mirrorBoundaryCore = false`). Gating free-electron Langevin damping on `dampFreeElectrons` (`!!this.world.dampedWall` on CPU, `paramDampedWall()` on WebGPU) and full contact-core parity on `mirrorBoundaryCore` preserves 100% of closed-box symplectic and golden-hash tests while damping macroscopic Langmuir waves across all interactive presets and `dampedWall` circuits.

2. **Phase 2 Critique (Zero-Bias Ammeter Noise & Flux Measurement):**
   - *Actual CPU vs. WebGPU Estimator Divergence:* The proposal assumed both CPU and WebGPU ammeters use discrete 1D line-crossing counts (`counterAcc`). In reality, CPU `evaluateProbe` (`src/ui/probes.ts`, `src/sim/diagnostics.ts`, ADR-0013) already integrates the Eulerian Esirkepov grid current density $\mathbf{J}$ across a **5-slice Gaussian spatial band** (`weights = [0.06136, 0.24477, 0.38774, 0.24477, 0.06136]`), whereas WebGPU (`src/webgpu/stages/thermostat.ts` `reduceProbes`, `src/webgpu/stages/push.ts` `recordCrossing`) still reads `counterAcc`—a discrete 1D line-crossing integer counter restricted to `bound == 0u` free electrons.
   - *Refinement:* Phase 2 must eliminate this CPU/GPU estimator divergence by replacing the discrete 1D crossing counter in WebGPU probe reduction with a continuous slab/band velocity-projection or Esirkepov grid-flux integral matching CPU's 5-slice Gaussian band, paired with temporal smoothing in `ProbeManager`.

3. **Phase 3 Critique (Unified Parameterized Material Model):**
   - *Actual Material Table Layout:* `src/sim/materials.ts` defines `(code, hasNucleus, coreCharge, valence, bondStiffness, freeingEnergy, energyOffset)`, but `MaterialTable` in `src/webgpu/wgsl/common.ts` and `packMaterialTable` in `src/webgpu/layout.ts` (`144 B` = `9 x vec4<f32>`) currently packs only `(x: energyOffset, y: isBonded, z: hasNucleus, w: 0.0)` and scatters hardcoded `MaterialCode` comparisons across `src/sim/bonds.ts`, `src/sim/bondDynamics.ts`, `src/webgpu/stages/push.ts`, and `src/webgpu/stages/bonds.ts`.
   - *Active-Shell Sublattice Nuance:* In modern `dampedWall` mode (`src/sim/bonds.ts`), semiconductors use a 1-active-orbital-per-site (`dir = 4`, capacity 2) effective valence shell with a 25% sparse dopant sublattice (`isDopantIon`) rather than 4 full valence electrons per site, to prevent $4\times$ particle count inflation and Debye-length violations. Phase 3 must parameterize `(valenceElectrons, bondSlots, bindingEnergy)` within this effective active-shell representation and pack the parameters into the existing 144-byte `MaterialTable` uniform without exceeding WebGPU uniform alignment or storage buffer limits.

4. **Phase 4 Critique (Lesson Corpus Rewrite):**
   - *Single Source of Truth:* `lessons/*.json` and `lessons/index.json` are generated deterministically from `STAGE1_EXPERIMENTS` in `src/ui/experiments.ts` via `npm run export:lessons` (`scripts/export-lessons.ts` -> `src/ui/lessonExport.ts`) and verified for byte-for-byte parity in `tests/ui/lessons.test.ts`. All curriculum parameter updates must be authored in `src/ui/experiments.ts` and exported via `npm run export:lessons`.

---

## Phase 1: Langevin Plasma-Wave Damping, Contact-to-Wire Equilibrium & Canonical Preset Defaults (Implemented)

### 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat
- **Files:** `src/sim/thermostat.ts`, `src/sim/engine.ts`, `src/webgpu/stages/thermostat.ts`.
- **Mechanism:**
  - When `heatExchangeRate > 0` and `dampFreeElectrons` (`!!this.world.dampedWall` in `Engine.stageThermostat()`, `paramDampedWall()` in `thermostatElectrons`), apply the exact discrete Ornstein-Uhlenbeck update to free conduction electrons (`bound === 0`) as well as bound electrons (`bound === 1`):
    $$\mathbf{v}_i(t + \Delta t) = e^{-\gamma \Delta t} \mathbf{v}_i(t) + \sqrt{\frac{(1 - e^{-2\gamma \Delta t}) k_B T}{m_e}}\,\boldsymbol{\xi}_i, \qquad \boldsymbol{\xi}_i \sim \mathcal{N}(\mathbf{0}, \mathbf{I})$$
    using the Taylor expansion $e^{-\gamma \Delta t} \approx 1 - \gamma \Delta t$ and $1 - e^{-2\gamma \Delta t} \approx 2\gamma \Delta t$ for $\gamma \Delta t < 0.02$, and drawing independent normal variates on GPU from `STREAM_THERMO_FREE` (`3u`).
  - Coherent macroscopic plasma waves ($\langle \mathbf{v} \rangle \neq 0$) decay exponentially at rate $\gamma = \text{heatExchangeRate}$ while single-particle kinetic energy equilibrates to $\langle K_e \rangle = k_B T$ (`surroundingsTemperature`).
  - When `heatExchangeRate === 0`, the thermostat remains an exact no-op (`if (gamma <= 0 || dt <= 0) return`), preserving closed-box symplectic energy conservation.

### 1.2 Contact-to-Wire Core Interaction Continuity
- **Files:** `src/sim/engine.ts`, `src/webgpu/stages/push.ts`.
- **Mechanism:**
  - When `mirrorBoundaryCore` is active (`!!this.world.mirrorBoundaryCore` on CPU, `paramMirrorBoundaryCore()` on WebGPU), `contactShielded` electrode nuclei apply the full core interaction (`fR` in `'full'` mode, `fR - fS` in `'displacementOnly'` mode) onto conduction electrons AND receive the equal-and-opposite Hamiltonian reaction force `fn = -fR`, while `Engine.energy()` includes the corresponding `mirrorBoundaryCore` core potential.
  - Eliminates any step discontinuity in static core potential or phonon scattering across `ContactPlus`/`ContactMinus` $\leftrightarrow$ `Metal` interfaces.

### 1.3 Preset & Lesson World Parameter Standardization
- **Files:** `src/ui/experiments.ts`, `lessons/*.json`, `lessons/index.json`.
- **Mechanism:**
  - Standardize `worldOverrides` across all 11 presets in `STAGE1_EXPERIMENTS` so every interactive lesson specifies explicit, stable `heatExchangeRate` (`0.02`–`0.05`) and `fermiPressure: DEFAULT_FERMI_PRESSURE` (`0.60`), while keeping `DEFAULT_WORLD.fermiPressure = 0` for conservative baseline unit tests.
  - Regenerate `lessons/*.json` and `lessons/index.json` via `npm run export:lessons`.

---

## Phase 2: Zero-Bias Ammeter Noise Elimination & CPU/WebGPU Flux Parity (Implemented)

### 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux
- **Files:** `src/webgpu/stages/thermostat.ts` (`reduceProbes`), `src/webgpu/engine.ts`, `src/ui/probes.ts`, `src/sim/diagnostics.ts`.
- **Mechanism:**
  - Replace the high-variance discrete 1D line-crossing counter (`counterAcc` in `reduceProbes`) for `PROBE_TYPE_AMMETER` on WebGPU with the same 5-slice Gaussian-weighted Eulerian `jx`/`jy` band integral (`lineCurrent` across offsets `[-2, -1, 0, +1, +2] * dx` with weights `[0.06136, 0.24477, 0.38774, 0.24477, 0.06136]`) used by CPU `evaluateProbe` (`src/ui/probes.ts:253-284`).
  - Because `jx` and `jy` are already deposited in VRAM during `stageDeposit` via Esirkepov 2D W1 (`src/webgpu/stages/deposit.ts` with `FIXED_SCALE = 65536`), `reduceProbes` can sample `jx`/`jy` directly in workgroup-shared memory without extra storage buffer bindings (staying within `<= 8` storage buffers per stage).
- **Verification:**
  - Confirm CPU and WebGPU ammeter readings match within floating-point/fixed-point tolerance at both $V = 0$ and $V > 0$, with zero-bias RMS current noise reduced by $>5\times$ compared to 1D discrete crossing counts.

---

## Phase 3: Unified Parameterized Material Model (`valenceElectrons`, `bondSlots`, `bindingEnergy`) + Teacher-Mode Material Editor UI (Implemented)

### 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform
- **Files:** `src/sim/materials.ts`, `src/sim/bonds.ts`, `src/sim/bondDynamics.ts`, `src/webgpu/layout.ts`, `src/webgpu/wgsl/common.ts`, `src/webgpu/stages/push.ts`, `src/webgpu/stages/bonds.ts`, `src/webgpu/state.ts`, `src/webgpu/engine.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`.
- **Mechanism:**
  - Extend `Material` in `src/sim/materials.ts` with explicit active-shell parameters `(valenceElectrons, bondSlots, bindingEnergy, bondStiffness, energyOffset)` and runtime mutation/reset helpers (`updateMaterialSpec`, `resetMaterialsToDefault`).
  - Pack `(energyOffset, bondStiffness, bindingEnergy, packedFlagsAndValence)` into the existing 144-byte `MaterialTable` (`array<vec4<f32>, 9>`) in `packMaterialTable` (`src/webgpu/layout.ts`) and expose WGSL helpers (`matEnergyOffset`, `matBondStiffness`, `matBindingEnergy`, `matHasNucleus`, `matBondSlots`, `matValenceElectrons`) in `src/webgpu/wgsl/common.ts`, without changing `MATERIAL_TABLE_SIZE = 144` or 16-byte alignment.
  - Replace scattered `MaterialCode` branches in bond capture/hop/freeing and push stages with table lookups while preserving the 25% sparse dopant sublattice (`isDopantIon`) in `dampedWall` mode when `valenceElectrons !== bondSlots` so Debye length and plasma frequency stability criteria remain satisfied.
  - Provide a clutter-free Teacher-Mode Material Editor UI inside `#card-brushes` (`#btn-edit-material` + `#material-editor-drawer`), hidden in Student Mode and collapsed by default in Teacher Mode, with live GPU/CPU synchronization.

---

## Phase 4: Lesson Corpus Cleanup & Didactic Progression Verification (Implemented)

### 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks
- **Files:** `src/ui/experiments.ts`, `src/sim/poisson.ts`, `src/sim/field.ts`, `src/webgpu/stages/fields.ts`, `lessons/*.json`, `lessons/index.json`, `tests/sim/inductor-spike.test.ts`, `tests/e2e/tier4-scenarios.test.ts`.
- **Mechanism:**
  - Define a single `CANONICAL_LESSON_WORLD` baseline in `src/ui/experiments.ts` (`c: 5`, `epsilon0: 1.0`, `coreRadius: 0.5`, `coreRepulsion: 0.45`, `latticeScattering: 'displacementOnly'`, `surroundingsTemperature: 0.25`, `heatExchangeRate: 0.1`, `pumpRate: 8`, `fermiPressure: DEFAULT_FERMI_PRESSURE`) so individual presets only override the specific physical parameter their lesson teaches (e.g., `fermiPressure: 0` in `f2`, `pumpRate` in `f7`/`f7b`/`f8`/`f9`, `junctionBarriers: true` in `f8`); `f5-inductor` keeps `CANONICAL_LESSON_WORLD` unchanged and differentiates through its hollow-core C-loop geometry.
  - Gate longitudinal deficit replenishment in `relaxDirichletPhi` (`src/sim/poisson.ts`) and `couplePhiToE` (`src/webgpu/stages/fields.ts`) on `!switchOpen` and `eDotG >= 0 && eDotG < g2 && jDotG >= 0` so forward DC conduction drain is replenished without erasing opposing Faraday rotational EMFs ($\mathbf{E}_{\text{rot}}$) or open-switch charge pileup gradients during inductive flyback (`f5-inductor`).
  - Re-export `lessons/*.json` via `npm run export:lessons` and verify macroscopic didactic benchmarks across all 11 lessons on both CPU and WebGPU (`56/56` CPU test files and `20/20` GPU test files passing with 0 skipped).

---

## Next Stage: Phase 5 UI/UX & Phase 6 Interactive Curriculum Ladder

With Phases 1–4 complete, all subsequent UI/UX, Metrology, CAD Painter, Storyboard Engine (`5A`–`5E`), and 15-Lesson First-Principles Curriculum (`6.0`, `6A`–`6D`) work is tracked in:
- **Execution DAG & Agent Prompts:** [`docs/ladder/INDEX.md`](./ladder/INDEX.md) (per-phase files in `docs/ladder/phases/`)
- **UI/UX Architecture Specification (`v3.0`):** [`docs/UI-UX-SPEC.md`](./UI-UX-SPEC.md)
- **Interactive Reference Mockup (historical `v2.2` archive, `70/70` `#selftest`):** [`docs/mockups/ui-v2-mockup.html`](./mockups/ui-v2-mockup.html)
- **CLI & `/ladder` Workflow (`scripts/ladder.ts`):** `npm run ladder status | ready | next | validate | brief <ID> | prompt <ID> | copy <ID> | start <ID> | done <ID> | note <ID> "<text>"` (or `/ladder get dag`, `/ladder get implementable nodes`, `/ladder get prompt for phase <ID>`, `/ladder execute phase <ID>`)
