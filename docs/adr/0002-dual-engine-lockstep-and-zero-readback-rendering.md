# ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- **Status:** Superseded by [ADR-0017](./0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md) (October 2026) and [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md) (November 2026)
- **Source Modules:** `src/sim/engine.ts`, `src/webgpu/engine.ts`, `src/webgpu/renderer.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts`

> **Note (October 2026):** Superseded by [ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep](./0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md). Per-frame CPU lockstep stepping was retired in favor of GPU-native diagnostic reductions and double-buffered asynchronous staging readbacks. The CPU engine is retained as an offline/test reference and fallback. Historical context is preserved below.

## Context
Interactive classroom features require instant sampling of arbitrary line integrals (voltmeter $\Delta V = -\int \mathbf{E}\cdot d\mathbf{l}$, ammeter $\int \mathbf{J}\cdot\hat{n}\,dl$, thermometer $T$) for live oscilloscope traces. If the simulation runs exclusively on the GPU, reading back buffers on every animation frame causes severe staging pipeline stalls, collapsing frame rates below 20 FPS.

## Decision
Execute a dual-engine lockstep architecture in the browser. The CPU reference engine advances physical state in memory to serve synchronous probe line integrals and potential relaxation, while the WebGPU compute engine steps in VRAM and renders directly to the canvas swapchain texture in a single render pass without any GPU-to-CPU staging readbacks during active playback.

## Rejected Alternatives (Do Not Repeat)
- GPU-only simulation with per-frame `mapAsync` staging readbacks: Rejected because asynchronous buffer mapping introduces multi-frame latency and drops rendering throughput from 60 FPS to $<15\text{ FPS}$.
- CPU-only simulation and 2D Canvas rendering: Rejected because rendering $>3,000$ particles, bond springs, and 14,400 field cells in Canvas 2D drops laptop performance below 25 FPS.

## Consequences & Invariants
- Never insert `await staging.mapAsync()` or `readBuffer()` inside the active animation loop (`requestAnimationFrame`).
- The CPU and GPU engines must execute bit-for-bit or statistically identical compute stages in lockstep to keep diagnostic probes synchronized with the rendered visual display.

## Amendment (October 2026)
To support autonomous GPU-native diagnostic reductions (AP-3) without stalling the animation loop:
- Diagnostic observables (voltmeter $\Delta V = -\int \mathbf{E}\cdot d\mathbf{l}$, ammeter crossing counts, and regional kinetic temperature $T$) are reduced directly in VRAM via workgroup-shared memory reductions (`@workgroup_size(64)`) into a 256-byte `probeResults` storage buffer (`STORAGE | COPY_SRC`).
- GPU-to-CPU diagnostic readbacks are served asynchronously via a 2-buffer double-buffered staging ring (`MAP_READ | COPY_DST`) with `'free' | 'inFlight'` state tracking.
- `pollDiagnostics()` copies `probeResults` and `counterAcc` into an available free staging buffer, initiates non-blocking `mapAsync()`, and caches the decoded values upon completion before unmapping. Calls never block or `await` inside the active animation loop, preserving 60 FPS zero-readback rendering.
- **Retirement of Per-Frame CPU Lockstep Stepping**: With GPU-native reductions feeding `ProbeManager`, the browser animation frame loop (`frame()`) runs simulation exclusively on the GPU via `gpuEngine.step(stepsPerFrame)` without executing `cpuEngine.step()` every frame. `cpuEngine.time` and `cpuEngine.stepCount` advance alongside the GPU steps at zero physics compute cost to maintain UI clock and AC electrode phase synchronization (`refreshElectrodes`).
- **On-Demand CPU Synchronization**: Full CPU particle/field state inspection and JSON state serialization synchronize from the GPU on demand via `await gpuEngine.syncTo(cpuEngine)`. Direct CPU stepping is retained exclusively as a fallback for environments without WebGPU device access and for headless unit tests.
- **Headless Simulation Coordinator Extraction**: The dual-engine simulation coordinator, engine rebuilding, live parameter synchronization, and frame stepping orchestration are extracted from the browser DOM host into `src/ui/sessionController.ts` (`SimulationController`, `SimulationSession`). `src/ui/sessionController.ts` contains zero direct DOM element bindings (`document.getElementById`, `document.querySelector`, `window`, `HTMLElement`), preserving layer purity and enabling headless simulation execution in unit tests, web workers, and CI runners. `src/ui/app.ts` remains the browser composition root wiring DOM controls and animation frame loops to `sessionController.ts`.

## Amendment (October 2026) — GPU-driven electrode pinning
- While `gpuEngine` is active the CPU `Engine` does not step, so `cpuEngine.grid.rho` is frozen. The UI (`SimulationController` / `src/ui/app.ts`) therefore only evaluates the electrode drive on the CPU (`Engine.refreshElectrodes(false)`: electrode nodes of `grid.phi` pinned to `electrodeVoltages`, no interior relaxation, `phiPrev` untouched) and uploads it with `WebGPUEngine.uploadPhi(phi, true)`, which writes the new `pinPhi` storage buffer only.
- The GPU's live interior `phi` / `phiPrev` are never overwritten per frame. `snapshotPhi` copies `phiPrev = phi` first and only then pins electrode nodes to `pinPhi` (when `usePinnedPhi`), so `couplePhiToE` couples exactly the electrode voltage increment and a telescoping interior `-grad(phi_t - phi_{t-dt})`. The previous per-frame full `uploadPhi` integrated `-grad(phi_GPU - phi_CPU(rho_t0))` into `fieldEB` every frame without bound.
- `uploadPhi(phi)` without the flag remains a cold-start/test operation that overwrites `phi`, `phiPrev` and `pinPhi`.

## Amendment (November 2026) — CPU solver retirement
[ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md) supersedes what remained of this ADR: the requirement that the CPU and GPU engines stay statistically identical no longer applies, and the CPU engine is not kept as a fallback. The zero-readback rule stays in force through ADR-0017. The rejected alternative of a GPU-only simulation with per-frame `mapAsync` also stays rejected: ADR-0021 is GPU-only with the non-blocking staging ring, which is a different design.

## Amendment (November 2026) — Per-electrode `electrodeState` target synchronization
Supersedes the October 2026 "GPU-driven electrode pinning" amendment (`pinPhi`, `phiPrev`, `snapshotPhi`, `couplePhiToE`):
- `GpuBuffers.pinPhi` and `GpuBuffers.phiPrev` (`src/webgpu/state.ts`) are retired. Per-electrode target potentials are synchronized into `electrodeState[0 .. 16)` (`src/webgpu/state.ts`: `uploadElectrodePhi`, `uploadPhi`, `electrodeSampleNode`), which maps each discovered electrode to a single scalar slot without overwriting live interior `buffers.phi` or circuit telemetry slots `electrodeState[16 .. 32)`.
- On the GPU (`src/webgpu/stages/fields.ts`), `solveTheveninDrive` reads `electrodeState[0 .. 16)` when `paramUsePinnedPhi()` is set (or evaluates waveform config descriptors from `electrodeDrive` at `tNext`) and drives the circuit via `applyBridgeDrive`, while `relaxPhiColor0..3` relaxes `buffers.phi` as a read-only diagnostic gauge potential with zero interior electrode pins and zero feedback into `fieldEB`.
