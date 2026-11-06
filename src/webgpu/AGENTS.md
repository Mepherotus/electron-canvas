# AGENTS.md — WebGPU Pipeline (`src/webgpu/`)

## Local GPU Invariants
- **16-Byte Alignment**: All WGSL uniform and storage struct fields must be explicitly aligned and commented.
- **Uniform Buffer Constraints**: Dynamic offsets must align to 256 bytes; struct strides must be multiples of 16.
- **Mobile Floor Limits**: Workgroup size must not exceed 256 invocations; shared memory must not exceed 16 KB.
- **Fixed-Point Atomics**: Particle charge and current deposition into grid cells must use `atomic<i32>`.
- **Sole Time-Stepping Engine**: Under ADR-0021 this directory is the only engine that advances physics. Verify physics with the ADR-0021 oracle hierarchy, never by comparing against `src/sim/`.
- **Dawn Headless Stability**: The `GPU` instance from `create([])` must remain pinned until `device.destroy()`.
- **Sequential Readbacks**: Staging buffer readbacks (`mapAsync`) must be executed sequentially, never via `Promise.all`.

<!-- REFACTOR-GUARDRAILS-2026-10 -->
## WebGPU Compute & Buffer Layout Guardrails (October 2026)

- **No Upward UI Imports**: Never import from `src/ui/`. Import shared render uniform contracts from `src/webgpu/renderContracts.ts`.
- **Binary Layout Invariants**: Preserve exact byte sizes in `src/webgpu/layout.ts` (`ELECTRON_STRIDE = 32`, `NUCLEUS_STRIDE = 64`, `SPOT_STRIDE = 32`, `SIM_PARAMS_SIZE = 144`, `STEP_STATE_SIZE = 32`, `RENDER_UNIFORMS_BYTES = 64`). Never pass raw byte-offset literals (like `136` in `uploadPhi`) to `device.queue.writeBuffer()`; always use named constants from `src/webgpu/layout.ts`.
- **Zero Extra Buffers for Fermi Smoothing**: `rho` is strictly read-only during `stagePush` (`electronForces` in `src/webgpu/stages/push.ts`). Evaluate the 3x3 smoothed Fermi gradient inline without allocating new `GPUBuffer` instances or adding new stages to `FULL_STEP`.
- **Race-Free 9-Point Poisson Relaxation**: Never run a 9-point Laplacian in-place using a 2-color Red-Black pass (`(i + j) % 2`), because diagonal neighbors `(i +- 1, j +- 1)` share Red/Black parity and will data-race across GPU threads. Always use a 4-color schedule (`color = (i & 1u) | ((j & 1u) << 1u)`) or ping-pong between `phi` and `phiPrev`.
- **Non-Blocking Diagnostic Readbacks**: Never `await` a staging buffer `mapAsync()` inside `requestAnimationFrame`, and never encode `copyBufferToBuffer` targeting a staging buffer that is currently mapped or pending map.
