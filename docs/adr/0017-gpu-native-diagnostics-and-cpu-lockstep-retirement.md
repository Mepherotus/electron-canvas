# ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep
- **Status:** Accepted (Supersedes [ADR-0002](./0002-dual-engine-lockstep-and-zero-readback-rendering.md)); Decisions 3–6 amended by [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md)
- **Source Modules:** `src/webgpu/engine.ts`, `src/webgpu/stages/thermostat.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`, `src/ui/probes.ts`, `src/sim/engine.ts`

## Context
Under ADR-0002, the browser simulation was designed to execute a dual-engine lockstep architecture: the CPU reference engine advanced physical state (`Engine.step()`) on every animation frame to serve synchronous probe line integrals (voltmeter $\Delta V = -\int \mathbf{E}\cdot d\mathbf{l}$, ammeter $\int \mathbf{J}\cdot\hat{n}\,dl$, thermometer $T$) for live oscilloscope traces, while the WebGPU compute engine stepped in VRAM to feed zero-readback canvas rendering passes.

However, per-frame dual-engine stepping created significant architectural friction:
1. **CPU Stepping Overhead**: Executing full Particle-in-Cell Maxwell FDTD, Esirkepov current deposition, and 4-color Mehrstellen Poisson relaxation on the CPU consumed up to 15–20 ms per frame on mid-range laptops, competing with the UI thread for frame budget.
2. **State Clashing & Potential Divergence**: Clashing potential relaxation updates between CPU and GPU caused runaway potential drift at electrode interfaces (e.g. per-frame full uploads of CPU `phi` into GPU `fieldEB` integrating $-\nabla(\phi_{\text{GPU}} - \phi_{\text{CPU}})$ without bound).
3. **GPU-Native Capability**: WebGPU compute shaders can evaluate line integrals, particle boundary crossings, and regional kinetic temperatures directly in VRAM via workgroup-shared memory reductions (`@workgroup_size(64)`) into a compact 256-byte `probeResults` storage buffer (`STORAGE | COPY_SRC`) at negligible computational cost.

## Decision
1. **GPU-Native Autonomous Diagnostic Reductions**:
   Execute diagnostic reductions directly in VRAM via `diagnostics.wgsl` (`src/webgpu/stages/diagnostics.ts`):
   - **Voltmeters**: Discrete line integrals $-\int \mathbf{E} \cdot d\mathbf{l}$ sampled bilinearly from `fieldEB` across arbitrary segments.
   - **Ammeters**: Directed carrier boundary crossings accumulated via integer counters (`counterLines`, `counterAcc`).
   - **Thermometers**: Regional particle kinetic temperature $T = \frac{m}{2 k_B N} \sum (v_x^2 + v_y^2)$.
   Results are written into a 256-byte `probeResults` storage buffer (`STORAGE | COPY_SRC`).

2. **Non-Blocking Double-Buffered Staging Ring**:
   Diagnostic readbacks are served asynchronously via a 2-buffer double-buffered staging ring (`MAP_READ | COPY_DST`) with `'free' | 'inFlight'` tracking. `pollDiagnostics()` copies `probeResults` and `counterAcc` into a free staging buffer, initiates non-blocking `mapAsync()`, and decodes cached results upon completion before unmapping. Calls never block or `await` inside the active animation loop (`requestAnimationFrame`).

3. **Retirement of Per-Frame CPU Lockstep Stepping**:
   The browser animation frame loop (`frame()`) runs simulation exclusively on the GPU via `gpuEngine.step(session.stepsPerFrame)` without executing `cpuEngine.step()` every frame.

4. **UI Clock & AC Phase Synchronization**:
   `cpuEngine.time` and `cpuEngine.stepCount` advance alongside the GPU steps at zero physics compute cost to maintain UI clock and AC electrode phase synchronization (`refreshElectrodes`).

5. **Electrode Drive Isolation & Live GPU Phi Preservation**:
   While `gpuEngine` is active, `cpuEngine.grid.rho` is frozen. The UI only evaluates the electrode drive on the CPU (`Engine.refreshElectrodes(false)`: electrode nodes of `grid.phi` pinned to `electrodeVoltages`, no interior relaxation, `phiPrev` untouched) and uploads it with `WebGPUEngine.uploadPhi(phi, true)`, writing the `pinPhi` storage buffer only. The GPU's live interior `phi` and `phiPrev` are never overwritten per frame; `snapshotPhi` copies `phiPrev = phi` first and only then pins electrode nodes to `pinPhi`, ensuring `couplePhiToE` couples only the electrode voltage increment.

6. **Retained Roles of the CPU Reference Engine**:
   The CPU engine (`src/sim/`) is retained strictly as:
   - A bit-deterministic, highly validated reference implementation for headless unit and integration tests (`tests/sim/`, `tests/feasibility/`) and headless CI environments lacking WebGPU hardware.
   - Initial state generator and stability gatekeeper (`checkStability`).
   - Ground-truth physics parity counterpart for headless statistical validation (`tests/gpu/parity.test.ts`, `feasibility/gpu-parity.ts`).
   - On-demand state synchronizer (`await gpuEngine.syncTo(cpuEngine)`) for full particle inspection and `#e=` URL / JSON export.
   - Headless fallback simulation engine when WebGPU is unavailable in the client browser.

7. **Headless Simulation Controller Extraction**:
   The dual-engine simulation coordinator, engine rebuilding, live parameter synchronization, and frame stepping orchestration are encapsulated in `src/ui/sessionController.ts` (`SimulationController`, `SimulationSession`) with zero direct DOM element bindings, preserving layer purity and enabling headless simulation execution in unit tests, web workers, and CI runners. `src/ui/app.ts` remains the browser composition root wiring DOM controls and animation frame loops to `sessionController.ts`.

## Rejected Alternatives (Do Not Repeat)
- **Retaining per-frame CPU lockstep stepping**: Rejected because running complete PIC Maxwell FDTD on both CPU and GPU doubles battery consumption and drops frame rates on mobile/laptop devices without didactic benefit.
- **Blocking GPU-to-CPU readbacks (`await staging.mapAsync()`) in the render loop**: Rejected because synchronous mapping stalls the WebGPU pipeline and collapses framerate below 15 FPS.
- **Overwriting live GPU interior `phi` from frozen CPU `rho`**: Rejected because integrating $-\nabla(\phi_{\text{GPU}} - \phi_{\text{CPU}})$ caused uncontrollable potential runaway at contact interfaces.

## Consequences & Invariants
- NEVER call `cpuEngine.step()` inside the active browser animation frame loop while `gpuEngine` is active.
- NEVER insert `await staging.mapAsync()` or `readBuffer()` inside `requestAnimationFrame`.
- NEVER overwrite the GPU's live interior `phi` or `phiPrev` with frozen CPU potential during frame stepping; always upload electrode drive using `uploadPhi(phi, true)`.
- If `gpuEngine` is unavailable, the session controller falls back gracefully to stepping `cpuEngine.step()` across frame sub-steps.
- `src/ui/sessionController.ts` must maintain zero DOM dependencies.

## Amendment (October 2026)
- In `src/webgpu/stages/thermostat.ts` (`reduceDiagnostics`), `PROBE_TYPE_AMMETER` reduces the 5-slice Gaussian-weighted (`weights = [0.1, 0.2, 0.4, 0.2, 0.1]`, `offsets = [-2, -1, 0, +1, +2]`) Eulerian `jx`/`jy` band integral over `fieldJ` (`sampleJx`, `sampleJy`) matching CPU `evaluateProbe` (`src/ui/probes.ts`), replacing discrete 1D crossing counter (`counterAcc`) lookups for ammeter probe readouts while retaining `counterAcc` in `DecodedDiagnostics.counters` for direct particle crossing count queries.
- `PROBE_RESULTS_SIZE` is expanded from 256 bytes (`16 * vec4<f32>`) to 512 bytes (`32 * vec4<f32>`, `DIAGNOSTIC_STAGING_SIZE = 544` bytes). Workgroup `16u` of `reduceDiagnostics` binds `state.buffers.phi` at `@group(1) @binding(7)` (`7/8` total storage buffers) and samples 32 spatial `(phi, eTangential)` points along the primary voltmeter segment (or horizontal midline `(0.15 * W, 0.5 * H) -> (0.85 * W, 0.5 * H)`) into `probeResults[16..31]` (`DecodedDiagnostics.bandProfile`, length 64) at zero additional readback cost.

## Amendment (November 2026) — Documentation audit
- **Location:** there is no `src/webgpu/stages/diagnostics.ts` or `diagnostics.wgsl`. The reduction is the `reduceDiagnostics` entry point in `src/webgpu/stages/thermostat.ts`, encoded by `ThermostatStage` as part of `finishStep`, the last of the nine `FULL_STEP` stages.
- **No browser CPU fallback:** Decision 6 and the last Consequence describe a graceful CPU fallback in the browser. `initApp()` (`src/ui/app.ts`) instead shows the "WebGPU Required" overlay and returns when `navigator.gpu`, the adapter, or the canvas context is unavailable. The CPU-stepping branch in the frame loop is never reached in the browser. The CPU engine's roles are headless testing, parity, initial state, stability gating and `syncTo`; adding a real browser fallback would be a new decision with its own ADR.

## Amendment (November 2026) — voltmeter branch predicate and sample count
- **Closed-switch branch predicate (`B1`):** In `reduceDiagnostics` (`src/webgpu/stages/thermostat.ts`), a closed-switch (`params.switchOpen == 0u`) voltmeter evaluates `samplePhi(b) - samplePhi(a)` when `|dPhi|` exceeds the threshold or `paramHasElectrodes()` (`src/webgpu/wgsl/common.ts`, packed in `SimParams._pad0` by `packSimFlags` in `src/webgpu/layout.ts` and synchronized by `GpuState.create` / `updatePumpContacts` in `src/webgpu/state.ts`) is true, and falls back to $-\int \mathbf{E}\cdot d\mathbf{l}$ otherwise, matching CPU `evaluateProbe` (`src/ui/probes.ts`).
- **Shared quadrature sample count (`B2`):** Both CPU `evaluateProbe` (`src/ui/probes.ts`) and GPU `packProbeDefs` (`src/webgpu/layout.ts`, when `p.samples` is omitted) compute the voltmeter line-integral sample count via `voltmeterSampleCount` (`src/sim/diagnostics.ts`).
- **Superseded text:** the Voltmeters bullet of Decision 1 describes only the line integral. It still holds with the switch open and for the closed-switch fallback; every other closed-switch reading is the potential difference under the predicate above.
- **Rejected alternative (do not repeat):** `sourceOn` as the predicate on either engine. Both engines relax `phi` every step whatever the source state (`Engine.stageAdvanceE`, `pinElectrodeNode` in `src/webgpu/stages/fields.ts`), so `sourceOn` says nothing about whether `phi` is valid. With electrodes and the source off, `phi` is the grounded Dirichlet solution, so its 0 V reading is correct, and falling back to the line integral there restores the longitudinal ratchet that Phase `5F` removed. With no electrodes and a flat `phi`, the line integral is the only honest reading.

## Amendment (November 2026) — one probe estimator and settled diagnostics
- **Sequence numbers:** `DecodedDiagnostics.seq` (`src/webgpu/layout.ts`, set in `src/webgpu/engine.ts`) identifies a readback. `ProbeManager.sample` (`src/ui/probes.ts`) skips a `seq` it has already sampled, so a cached readback is no longer pushed again as a new sample.
- **One estimator:** the CPU path now samples once per frame through `ProbeManager.sample`, and `SimulationController` shares `ProbeManager.rings`, so both engines and the browser use one window, measured in simulation steps, and one elapsed-time-normalised ammeter EMA. `ProbeManager.refresh` displays that state and no longer advances the EMA.
- **Headless reads:** `SimulationController.stepFrameSettled` awaits `flushDiagnostics` for measurement harnesses. The browser keeps the non-blocking `pollDiagnostics`, so the zero-readback rule of this ADR is unchanged for playback.
- **GPU warmup:** `SimulationSession.applyLessonStep` with `gpuWarmupFrame` hooks (`buildGpuWarmupHooks` in `src/ui/sessionController.ts`) steps warmup in frame chunks, refreshing electrode pins and advancing the clocks. This supersedes any reading of a lesson warmup as one uninterrupted `gpuEngine.step` call.

## Amendment (November 2026) — CPU solver retirement
[ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md) amends this ADR as follows:
- **Decisions 3 and 4 (no per-frame CPU stepping, clock sync):** Decision 3 stands. Clock and AC phase move off `cpuEngine` into TypeScript helpers that do not step physics, once a `GPU-ONLY` phase provides them.
- **Decision 5 (electrode drive):** electrode waveform evaluation stays in TypeScript, and the `uploadPhi(phi, true)` rule of never overwriting the live interior stands. Only the dependence on `Engine.refreshElectrodes` is retired.
- **Decision 6 (retained roles):** superseded. The CPU solver no longer serves as test reference, parity counterpart or headless fallback. Initial state and `checkStability` stay as TypeScript setup without time-stepping. `syncTo(cpuEngine)` for inspection and `#e=` / JSON export must be replaced before the solver is deleted. ADR-0021 records how CI replaces the headless CI role.
- **Superseded text:** the Consequence requiring a graceful `cpuEngine.step()` fallback, already corrected by the November 2026 audit amendment, is superseded.

## Amendment (November 2026) — one-shot live-state read before a lesson patch
`GPU-ONLY-4A` folded `HOTFIX-3`: a lesson step with `cellPatches` awaits `WebGPUEngine.syncTo` once through `SimulationSession.prepareLessonStep` (`src/ui/sessionController.ts`), before `morphSceneCells`. This narrows the rejected blocking readback above and does not reverse it. The read runs on a discrete lesson transition, never per frame, and a step without patches reads nothing back. While `pendingLessonPreparation` is set, the render pass continues and the simulation does not step, so playback itself stays zero-readback. `applySnapshot` now accepts a snapshot with more counters than the target's `crossingCounters`, which it previously rejected.

## Amendment (December 2026) — AC electrode voltmeter line-integral gauge
- **Predicate:** a closed-switch voltmeter uses the Mehrstellen potential difference `dPhi = samplePhi(b) - samplePhi(a)` (`reduceDiagnostics` in `src/webgpu/stages/thermostat.ts`, `evaluateProbe` in `src/ui/probes.ts`) only when the switch is closed and no electrode has active AC drive. When any electrode has `mode === 'ac'` and `|acAmplitude| > 0`, both engines read $-\int \mathbf{E}\cdot d\mathbf{l}$ (`hasActiveAcElectrode` in `src/webgpu/layout.ts`, WGSL `paramHasAcElectrode()` in `src/webgpu/wgsl/common.ts`, and CPU `evaluateProbe`), matching the rotational inductive field at AC drive frequencies without GPU-to-CPU readback.
- **Flag and sync:** `SIM_FLAG_HAS_AC_ELECTRODE = 1 << 27` occupies bit 27 of `SimParams._pad0` (`packSimFlags` / `unpackSimParams` in `src/webgpu/layout.ts`; reserved bits `3, 7, 25, 26` remain `0`; frozen default word remains `6`). `GpuState.create` and `GpuState.updatePumpContacts` (`src/webgpu/state.ts`) synchronize `params.hasAcElectrode` from `pump.electrodes`. Live DC -> AC -> DC transitions call `updatePumpContacts` from `SimulationSession.applyLessonStep` (`src/ui/sessionController.ts`), `SimulationController.refreshGpuElectrodes` (`src/ui/sessionController.ts`), `BrowserApp.refreshGpuElectrodes` (`src/ui/app.ts`), and `initApp` `refreshGpuElectrodes` / `frame()` (`src/ui/app.ts`).
- **Scope:** all closed-switch DC lesson steps (`L01`–`L10`) and zero-amplitude AC (`acAmplitude === 0`) stay on `dPhi`. Active-AC steps, including `f4-capacitor` Step 4 (`stepIndex: 3`, `mode: 'ac'`, `acAmp: 8.0`, `acFreq: 0.25`, tracked by `DEBT-15` in `docs/KNOWN-INCONSISTENCIES.md`), intentionally switch their `V_cap` voltmeter to $-\int \mathbf{E}\cdot d\mathbf{l}$. Open-switch voltmeters keep the line-integral branch.
- **Superseded text:** the closed-switch predicate sentence of the November 2026 amendment (`params.switchOpen == 0u` alone, matching `!engine.scene.switchOpen`) is extended by `&& !paramHasAcElectrode()` / `&& !hasActiveAcElectrode(engine.pump.electrodes)`; all other terms and the rejected-alternatives list stand.

## Amendment (December 2026) — Telescoping half-plane crossing counters (`DEBT-18`)
- **Exact sign-transition rule:** `recordCrossing` (`src/webgpu/stages/push.ts`) and `CrossingCounter.record` (`src/sim/diagnostics.ts`) classify a directed crossing segment by the signed cross products $d_{\text{old}}$ and $d_{\text{new}}$ relative to the counter axis and record `+1` iff $d_{\text{old}} < 0 \land d_{\text{new}} \ge 0$, `-1` iff $d_{\text{old}} \ge 0 \land d_{\text{new}} < 0$, and only when the clamped intersection parameter $u \in [0, 1]$ (zero-length segments skipped). Landing exactly on the line in `f32` therefore counts once on the step that enters the $d \ge 0$ half-plane and never double counts on the next step, and touch-and-reverse bounces telescope to zero.
- **Companion bound-carrier indicators:** the collected bound-carrier counts in `tests/long/helpers/lessonContractsCollect.ts` use the matching half-plane partition: `insulatorHostedCount` keeps $y \ge 7.125$, `l04BoundRightCount` keeps $x > 35$, `rcHpBoundRightCount` keeps $x > 48$ (with `rcLpBoundAboveCount` on $y \ge 32$), and the `mosfet70x40` oxide counters keep $y \ge 25.125$ / $y \ge 26.9375$ so bound crossings subtract cleanly from raw counters.
- **Oracles:** CPU four-case pass/bounce tests in `tests/sim/diagnostics.test.ts` and a zero-ULP Pythagorean Dawn test in `tests/gpu/diagnostics.test.ts` pin the rule, and the pre-authored `M7` / `M8` mutants in `docs/audits/PHYS-5-mutants.json` guard it.
