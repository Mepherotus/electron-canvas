# ADR-0021: GPU-Only Architecture and CPU Solver Retirement
- **Status:** Accepted (November 2026). Supersedes what remains of [ADR-0002](./0002-dual-engine-lockstep-and-zero-readback-rendering.md) and amends Decisions 3–6 of [ADR-0017](./0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md).
- **Source Modules:** `src/webgpu/engine.ts`, `src/webgpu/state.ts`, `src/webgpu/layout.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`, `src/sim/`, `feasibility/`, `scripts/measure.ts`, `tests/gpu/`, `tests/long/`

## Context
ADR-0002 ran a CPU and a WebGPU engine in lockstep. ADR-0017 stopped stepping the CPU in the browser but kept the solver in `src/sim/` as test reference, initial-state generator, parity counterpart, export target and headless fallback.

Maintaining two solvers now costs more than it returns:
1. **Duplicated physics work:** every physics change had to be written twice, once in TypeScript and once in WGSL, and then reconciled statistically.
2. **Test time:** large multi-seed sweeps run the same workloads through both engines, and most of the test ceiling comes from those sweeps.
3. **A weak oracle:** agreement between two implementations shows they match, not that either is right. Phase `PARITY-1` left 25 known gaps between the engines, 21 of them unattributed, and none of them can be settled by comparing the engines again.

The product already runs only on WebGPU: `initApp()` (`src/ui/app.ts`) stops with the "WebGPU Required" overlay when WebGPU is unavailable.

## Decision
1. **One time-stepping engine.** `src/webgpu/` is the only engine that advances physics. CPU/GPU parity is no longer a requirement of any phase, review or test added from now on.

2. **Retired: CPU time-stepping only.** The retirement covers the solver stages in `src/sim/` and every role that depends on stepping them: test reference, parity counterpart, benchmark workload and headless fallback.

3. **Retained: TypeScript schema and setup.** Scene compilation, initial-state assembly, stability checks and electrode waveform evaluation remain TypeScript running on the host. They never advance simulated time. `src/sim/` stays the directory for this layer, and there is no `src/core/`. After the migration each file falls into one of three groups:

   | Verdict | Files | Notes |
   | :--- | :--- | :--- |
   | **Delete whole** | `engine`, `bondDynamics`, `forces`, `thermostat`, `field` | `field` goes once setup uses plain arrays |
   | **Split** | `deposit`, `poisson`, `pump`, `diagnostics` | Keep `depositCharge`; keep `relaxDirichletPhi` and `solvePoissonInit` as setup-only cold-start solves; keep `ContactSite`, contact geometry and `computeVoltages`; keep `voltmeterSampleCount` |
   | **Keep** | `materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng` | Their setup unit tests stay. `morph` loses its `Engine` type dependency. |

4. **Zero-readback rendering stays in force.** This decision does not repeat the alternative ADR-0002 rejected, a GPU-only simulation with per-frame `mapAsync`. Playback diagnostics keep using the non-blocking staging ring of ADR-0017.

5. **Verification oracle hierarchy.** A physics claim is verified in this order, and a higher rank is never overruled by a lower one:

   | Rank | Oracle | Rule |
   | :--- | :--- | :--- |
   | **1** | Discrete conservation | Integer fixed-point accumulations are exact: Esirkepov charge continuity $\partial_t \rho + \nabla \cdot \mathbf{J} = 0$ holds identically in `atomic<i32>` units. Floating-point energy and momentum ($\Delta \mathbf{P}_n + \Delta \mathbf{P}_e = 0$) carry a bounded drift budget over $N \ge 100$ steps. Momentum is checked on a closed, neutral, undriven micro-scenario with no nuclear springs, no wall contact and the thermostat off, because tethered nuclei, walls and fields all exchange momentum with the particles. The budget is derived from `FORCE_SCALE` and `f32` rounding and is never tuned to pass. A Gauss or Poisson residual is valid only for an isolated Mehrstellen solve, not during damped FDTD stepping with incremental `phi` coupling and `jAlpha`. |
   | **2** | Closed-form and manufactured solutions | D'Alembert wave propagation, harmonic Mehrstellen Poisson potentials, cyclotron radius and frequency, the Fermi degeneracy oracle in Decision 7, uniform-field line integrals. |
   | **3** | GPU self-convergence | $2^p$ spatial and temporal refinement on WebGPU alone, measured on smooth deterministic fields and stopped at the `f32` floor, where precision and PIC shot noise dominate. |

6. **No empirical output snapshots.** Boundary rules, semiconductor dynamics and inductance are untrusted and scheduled for rework, so numerical outputs of coupled multi-step GPU runs are never stored as a reference, even as change detectors: not in a repository file, a test constant or a gate. Comparing two live same-seed runs for determinism stores nothing and stays allowed. So does checking deterministic initial-buffer upload bytes during a pure setup refactor. The CPU `stateHash` goldens in `tests/sim/engineStages.test.ts` predate this rule, are not extended, and leave with the solver.

7. **Fermi degeneracy oracle.** The 2DEG degeneracy force has a two-part GPU oracle, so that no single test depends on noisy particle statistics:
   - **Deterministic stage test:** feed a smooth synthetic density field $n(x, y)$ into the Sobel Fermi force calculation in `electronForces` (`src/webgpu/stages/push.ts`) and assert $-\nabla P_F(n)$ to `f32` tolerance. There is no shot noise in this test.
   - **Ensemble monotonicity:** assert that transverse beam variance $\sigma_y^2(t)$ is strictly larger with Fermi pressure enabled than disabled on the same seed.

8. **Silent zero-buffer guard.** A WebGPU test can pass on an empty buffer. Every new or rewritten WebGPU test therefore runs under `pushErrorScope('validation')`, through a shared helper, and pairs any analytical error or drift target of zero with a strictly positive companion norm (`> 0`). A `GPU-ONLY` phase backfills existing tests through that helper.

9. **GPU evaluators before deletion.** Standalone evaluators of GPU buffers or snapshots for `energy()`, `totalCharge()` and momentum must exist before `src/sim/engine.ts` is deleted. Those functions are CPU-only today, and `tests/gpu/` reaches them through `syncTo(cpu)`. Removing them first would delete the conservation assertions that `AGENTS.md` §8 protects. They live in `src/webgpu/evaluators.ts` as TypeScript with `Float64` accumulation over `GpuSnapshot`. One temporary test may compare them with `Engine.energy()` and `Engine.totalCharge()` on the same static state with zero CPU time-stepping, to prove the formula port. It is deleted with the solver and is the only exception to the parity rule.

10. **Two-tier test strategy.** Physics verification has two tiers, and the first carries the weight:
    - **Tier 1, first-principles micro-scenarios (`tests/gpu/`, `tests/webgpu/`):** fast, geometry-minimal, self-contained scenes such as a vacuum box, a 2-electrode Dirichlet box, a uniform strip or a closed box. They test only basic physical principles and isolated WGSL operators through the oracle hierarchy, and they have zero dependency on lesson presets.
    - **Tier 2, scoped live lesson contracts (`tests/ui/lessons.test.ts`, `tests/long/`):** behavioural physics contracts apply only to lessons on the new lesson architecture and in trusted physical regimes. Lessons outside that set, including semiconductor and inductance lessons, get non-crash smoke checks, or their contracts are deferred to the owning `PHYS-*` phase through `it.fails` or phase scope.

11. **Legacy scene suites retire without a port.** `feasibility/cases/f*.ts` (F1–F8) and `tests/e2e/tier*.test.ts` were built on scene topologies that have drifted from the current architecture. They are not ported to `WebGPUEngine`. Analytic content worth keeping moves into Tier 1 first.

12. **Open physics questions stay open.** No CPU-versus-GPU difference is attributed on the CPU solver. The `KNOWN_GAPS` rows and the F1–F8 criteria are open **GPU-vs-First-Principles Physics Targets**. Each is settled by a Tier 1 scenario, a Tier 2 contract or the owning `PHYS-*` phase. Removing the comparison closes none of them.

13. **Continuous integration.** ADR-0017 kept the CPU engine partly for CI hosts without WebGPU, and GPU suites are local-only today. A `GPU-ONLY` phase evaluates a fast headless Dawn / `llvmpipe` smoke and stage-oracle job in GitHub Actions with a budget under 3 minutes. Long multi-step sweeps stay local.

## Transition (staged)
This ADR takes effect now for reviews and new work, while the code changes land through the `GPU-ONLY` ladder phases.
- **Freeze:** the CPU time-stepping solver in `src/sim/` is frozen. Its behaviour must not change, and it gets no new features. Moving retained setup code out of solver files is allowed.
- **Phase gate:** no open `PHYS-*`, `HOTFIX-3`, `6A-R`, `6.0`, `6B` or `PERF-1` phase starts until the `GPU-ONLY` phases have retired the pure-CPU and CPU/GPU comparison tests and decoupled `WebGPUEngine` from the CPU `Engine`. Otherwise a GPU-only physics fix turns a comparison test red, and the Worker Contract forbids skipping or deleting tests.
- **Existing suites:** `tests/gpu/parity.test.ts`, `tests/long/lesson-parity.test.ts`, `tests/long/feasibility-parity.test.ts` and `tests/long/feasibility-lesson.test.ts` keep running until a `GPU-ONLY` phase replaces them. A failure in them during the transition is still a regression to explain.
- **Open phases:** ADR-0021 overrides any open phase text that still asks for CPU measurement or parity, until the phase is rescoped.
- **Graph migration:** Graphify's `update` drops deleted files without `--force`, and `merge` in `scripts/graph_update_steps.py` retires the saved nodes of files gone from disk. Deleting the solver needs no special graph procedure, and `--force` stays forbidden.

## Rejected Alternatives (Do Not Repeat)
- **Keeping the CPU solver as a permanent witness:** Rejected because it keeps the dual-maintenance cost, and agreement between engines has not resolved the open gaps.
- **Attributing the `KNOWN_GAPS` rows on the CPU before retiring it:** Rejected because the effort produces no physical verdict. First-principles targets decide those rows.
- **Empirical / Golden-Value Output Snapshots of Coupled Simulations:** Rejected, even as change detectors. Some GPU behaviour is known or believed wrong, so a stored output would lock defects in and make a correct fix look like a regression.
- **Porting F1–F8 and `tests/e2e/tier*.test.ts` to asynchronous `GpuSnapshot` reads:** Rejected because the scenes have drifted from the current architecture, and geometry-minimal micro-scenarios test the same principles faster.
- **Locking behavioural assertions onto legacy or untrusted lessons:** Rejected because it would encode defects as contracts before the owning `PHYS-*` phase has fixed them.
- **A one-time `graphify update --force` for the migration:** Rejected because it disarms the shrink guard, and real deletions already pass it.
- **Moving initial-state assembly into compute shaders as part of this migration:** Rejected for now. Setup is not time-stepping, and a port would add risk without removing the dependency being retired.
- **A browser CPU fallback:** Rejected, as already recorded in the November 2026 audit amendment of ADR-0017.

## Consequences & Invariants
- NEVER add a CPU/GPU parity requirement to a phase, review or test, apart from the temporary zero-step formula check in Decision 9.
- NEVER change the behaviour of the frozen CPU solver, and never fix a physics defect there.
- NEVER delete `src/sim/engine.ts` before GPU evaluators for `energy()`, `totalCharge()` and momentum exist.
- NEVER store numerical outputs of a coupled multi-step simulation as a reference, in a file, a test constant or a gate.
- NEVER make a Tier 1 scenario depend on a lesson preset.
- NEVER close a physics gap on the grounds that the CPU comparison was retired.
- `src/ui/` → `src/webgpu/` → `src/sim/` remains the import direction, with `src/sim/` as the shared schema and setup layer.
- New measurements pass `--engine gpu` to `npm run measure`, because the default measures the frozen CPU `Engine`.
- Headless Dawn on the development machine is `llvmpipe`. Same-code agreement with an integrated GPU supports its use for physics, not for timing.

## Amendment (November 2026) — New retained setup files
`GPU-ONLY-2` added `src/sim/simState.ts` (`SimState`, `buildSimState`, `refreshElectrodes`, `advanceClock`) and `src/sim/setupGrid.ts` (`SetupGrid`). Both join the keep-whole group of Decision 3, which this amendment extends. `SetupGrid` takes the array storage and electrode maps out of `FieldGrid`, so `src/sim/field.ts` can still be deleted whole. `Engine` composes this layer until `GPU-ONLY-6`.

## Amendment (November 2026) — Split keep-lists after GPU-ONLY-6
Supersedes the Split row of Decision 3. poisson.ts also keeps gaussError, an isolated static Gauss residual used by Tier-1 tests. pump.ts keeps ElectronPump without apply(), because src/webgpu/state.ts reads its state and centroids. diagnostics.ts keeps Rect, regionTemperature, voltmeterSampleCount, voltageBetween, lineCurrent and CrossingCounter: they read setup arrays and never advance time, and evaluateProbe and Tier-1 helpers use them. GPU-ONLY-2 mutants S1 and S2 moved to tests/sim/simState.test.ts. docs/audits/VER-5F-mutants.json can no longer run; its regression consumer FIX-5F is DONE, and the files stay as a record. The Consequences line on --engine gpu has been obsolete since GPU-ONLY-4B: npm run measure is GPU-only. Transition ends: Status Accepted.

## Amendment (November 2026) — Phase gate lifted by GPU-ONLY-7
Supersedes the "Phase gate" and "Open phases" bullets of the Transition section. `GPU-ONLY-7` (2026-11-10) rescoped every open phase to measure on `WebGPUEngine` only and to state its targets through Decision 5 and Decision 10, so the gate no longer holds any phase back and no open phase text needs overriding. `HOTFIX-3` closed without a worker: `GPU-ONLY-4A` delivered it. Phase `6.0` no longer rests on the deleted `feasibility/` harness; it is the GPU feasibility check for the RC filter lessons. The retired F1–F8 criteria that were unmet when last measured stay open under Decision 12 and are named in their owning phases: `F6` in `PHYS-1`; `F1` and `F3` in `PHYS-2`; `F4` in `PHYS-0B`; `F5` in `PHYS-0`; `F8` in `PHYS-3`. Long contract gates run on the RTX (`npm run test:long:rtx`) with a 20-minute cap per run; this changes where a gate runs, not what it asserts.

## Amendment (November 2026) — Energy-consistent Fermi degeneracy oracle
Supersedes the Sobel wording of Decision 7 (`Fermi degeneracy oracle`). Under the walkable-area free-electron pair-energy Fermi force (`pushElectrons` in `src/webgpu/stages/push.ts` and `snapshotEnergy` in `src/webgpu/evaluators.ts`; [ADR-0019](./0019-isotropic-grid-operators-and-neutral-init.md)), the deterministic GPU stage tests (`tests/gpu/tier1-fermi.test.ts`) verify: (1) exact zero single-electron self-force and `U_F = 0` in `f32` across interior, wall, corner, `Insulator`, and `Vacuum` positions; (2) synthetic free-electron deposits written to `rho[nRho .. 2 * nRho)` (`Q_g = n_f(x_g) A_g + sum_p ws_pg` with disjoint probe stencils and without calling `refreshFreeDensity`), reproducing exact `-K grad n_f` on affine `n_f` (`< 1e-6`), zero force on uniform walkable density across walls and corners (`< 1e-6`), and `f32` agreement (`< 1e-6`) with the bilinear interpolant gradient plus first-order $O(\Delta x)$ analytic-gradient convergence on a smooth Gaussian; (3) bit-for-bit free-region deposit equivalence after `create`, `step`, and `syncMorphedState`, and central finite-difference force–energy consistency against $E_p$ and `snapshotEnergy(...).fermi`; and (4) same-seed transverse beam variance monotonicity inside a painted `Metal` region.

## Amendment (November 2026) — Relativistic GPU evaluators and 6-phase physics target ownership
Amends Decision 9 (`GPU evaluators before deletion`) and supersedes the owning-phase mapping in the `GPU-ONLY-7` amendment: `snapshotEnergy` and `snapshotMomentum` (`src/webgpu/evaluators.ts`) now evaluate cancellation-free relativistic electron kinetic energy $K_e = \gamma^2 m_e |\mathbf{v}|^2 / (\gamma + 1)$ and momentum $\mathbf{p}_e = \gamma m_e \mathbf{v}$ (matching `sampleThermalElectronVel` and `addProperVel2D` in `src/sim/bonds.ts`), while nuclear kinetic energy and momentum remain Newtonian. Closed-box symplectic energy conservation (`F6.1` and `F6.3` in `tests/gpu/tier1-conservation.test.ts`) belongs to `PHYS-1A`; remaining open physics targets map to `PHYS-1B` (`F1`, `F3`, `L03` width scaling), `PHYS-1C` (`F5`, `L05` coil back-EMF), `PHYS-2A` (`F4` / `L04` dielectric leakage, `F7` / `L06`), `PHYS-2B` (`F8` / `L08` junction rectification), `PHYS-3` (`F6` metal `displacementOnly` $R(T)$), and `6A-R` (`L01`).

## Amendment (November 2026) — Continuous `rhoPad` charge accounting, restored driven Gauss invariant, and `PHYS-1B1` / `PHYS-1B2` split
Amends Decision 5 (Rank 1 discrete conservation), Decision 9 (`snapshotTotalCharge`), and the `PHYS-1B` target mapping in the November 2026 "Relativistic GPU evaluators" amendment:
- `snapshotTotalCharge` (`src/webgpu/evaluators.ts`) integrates persistent continuous pad reservoir charge `qPad` over `GpuSnapshot.rhoPad` (`rho[2 * nRho .. 3 * nRho)` in `src/webgpu/state.ts`) alongside nuclear charge and active electrons (`bound !== ElectronBoundState.Inactive`), preserving exact total-charge invariance across sub-quantum `applyBridgeDrive` charging steps and discrete `PadReservoirStage` swaps.
- With `couplePhiToE` retired on the GPU (`src/webgpu/stages/fields.ts`) and `depositConvert` (`src/webgpu/stages/deposit.ts`) folding `rho[2 * nRho .. 3 * nRho)` into `rho[0 .. nRho)`, discrete Gauss's law $\varepsilon_0 \nabla_h \cdot \mathbf{E} = \rho_{\text{total}}$ holds again as a Rank 1 invariant across driven FDTD stepping (modulo static $t = 0$ sub-cell coordinate snapping), superseding the Rank 1 caveat that restricted Gauss checks to isolated Mehrstellen solves.
- Ladder phase `PHYS-1B` is split into `PHYS-1B1` (pad-buffered continuous Thevenin boundary closure, full-pad CIC overlap, `PadReservoirStage`, isothermal bath-coupled `F1` scaling, `F2` signal arrival, and `L04` open-circuit `padRatio`) and `PHYS-1B2` (Poynting rendering shader fix, `L03` constriction width scaling, `F3` Poynting energy balance, and retirement of frozen host `src/sim/pump.ts` / `poisson.ts` / `SimParams` scaffolding), while canonical lattice-dominated `F1` width scaling and lab-frame thermostat drag decoupling remain tracked under `PHYS-3`.

## Amendment (November 2026) — PHYS-3 physics sign-off (symbols only)
Supersedes the `PHYS-3` mapping in the November 2026 "Relativistic GPU evaluators and 6-phase physics target ownership" amendment and the `F1` retention clause of the November 2026 `PHYS-1B1`/`PHYS-1B2` split amendment.
- `F1` isothermal voltage and width scaling now run 3-seed means under one bath (`tests/gpu/tier1-relations.test.ts`, `[1.6, 2.4]`).
- Classical `F6` constant-density metallic effusion is a live Tier-2 contract (`metalTempSweep`, current gain `>= 1.30` inside $(1.0,\sqrt{0.85/0.25}]$ with `meanFree` ratio in `[0.90, 1.10]`), plus a 1-seed Dawn smoke.
- `F8` is a Tier-1 discrete integer-`siteX` P-type vacancy-drift oracle at `T = 0.25 eV` (`mean dx > +0.15 / < -0.15` sites, `vacCount - freeCount === 24`, `freeCount <= 2`), alongside the `L08` 3-seed steady-DC rectification contract.
- The 5 deferred `collectLessonContracts` job kinds plus `metalTempSweep` (`82` default jobs), the cumulative `cellPatches` ammeter-clearance lint, and the retired `knownWorldKeys`/quarantine entries are part of the GPU-only harness. No empirical coupled-run ratio is committed as a reference.
