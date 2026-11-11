# AGENTS.md — WebGPU Pipeline (`src/webgpu/`)

- **Binary layout:** preserve the byte sizes in `src/webgpu/layout.ts` (`ELECTRON_STRIDE`, `NUCLEUS_STRIDE`, `SPOT_STRIDE`, `SIM_PARAMS_SIZE`, `STEP_STATE_SIZE`, `RENDER_UNIFORMS_BYTES`). Never pass raw byte-offset literals to `device.queue.writeBuffer()`; use its named constants.
- **Fermi pair-energy force:** `rho[nRho .. 2 * nRho)` stores raw snapped free-electron weights `Q_f` and is read-only during `push` (`pushElectrons` in `src/webgpu/stages/push.ts`). Subtract each free electron's own snapped CIC weights, normalize by walkable dual area `A_g`, and differentiate inline with continuous in-cell weights, with no new `GPUBuffer` and no new `FULL_STEP` stage (`refreshFreeDensity` runs only on init and morph).
- **9-point Poisson:** never run a 9-point Laplacian in place with 2-color Red-Black (`(i + j) % 2`); diagonal neighbors share parity and race. Use the 4-color schedule (`color = (i & 1u) | ((j & 1u) << 1u)`) or ping-pong `phi` and `phiPrev`.
- **Diagnostic readbacks:** never `await` a staging `mapAsync()` inside `requestAnimationFrame`, and never encode `copyBufferToBuffer` into a staging buffer that is mapped or pending map.
