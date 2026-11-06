# AGENTS.md — WebGPU Pipeline (`src/webgpu/`)

- **Binary layout:** preserve the byte sizes in `src/webgpu/layout.ts` (`ELECTRON_STRIDE`, `NUCLEUS_STRIDE`, `SPOT_STRIDE`, `SIM_PARAMS_SIZE`, `STEP_STATE_SIZE`, `RENDER_UNIFORMS_BYTES`). Never pass raw byte-offset literals to `device.queue.writeBuffer()`; use its named constants.
- **Fermi smoothing:** `rho` is read-only during `stagePush` (`electronForces` in `src/webgpu/stages/push.ts`). Evaluate the 3x3 smoothed gradient inline, with no new `GPUBuffer` and no new `FULL_STEP` stage.
- **9-point Poisson:** never run a 9-point Laplacian in place with 2-color Red-Black (`(i + j) % 2`); diagonal neighbors share parity and race. Use the 4-color schedule (`color = (i & 1u) | ((j & 1u) << 1u)`) or ping-pong `phi` and `phiPrev`.
- **Diagnostic readbacks:** never `await` a staging `mapAsync()` inside `requestAnimationFrame`, and never encode `copyBufferToBuffer` into a staging buffer that is mapped or pending map.
