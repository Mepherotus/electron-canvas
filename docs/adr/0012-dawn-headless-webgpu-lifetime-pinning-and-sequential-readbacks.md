# ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks
- **Status:** Accepted
- **Source Modules:** `tests/gpu/helpers/device.ts`, `src/webgpu/state.ts`, `vitest.gpu.config.ts`

## Context
Running automated WebGPU compute tests in headless Node.js using Dawn (`webgpu` npm package) is susceptible to severe native C++ crashes. If the JavaScript `GPU` instance returned by `create([])` is garbage collected while a `GPUDevice` is still active, native Dawn destructors trigger mutex deadlocks and `SIGSEGV` in `tpp.c`. Furthermore, issuing concurrent `mapAsync` calls via `Promise.all` triggers race conditions in Dawn's internal staging memory manager.

## Decision
1. Retain the `GPU` instance in a module-scoped variable (`currentGpu` in `tests/gpu/helpers/device.ts`) for the entire lifetime of any `GPUDevice`, clearing the reference only after `device.destroy()`.
2. Perform all staging buffer readbacks sequentially using `for ... await this.readBuffer(...)` instead of `Promise.all`.
3. Configure `vitest.gpu.config.ts` with `poolOptions: { forks: { singleFork: true } }` and `reporters: ['basic']` to isolate Vulkan ICD driver access and eliminate terminal spinner flooding.

## Rejected Alternatives (Do Not Repeat)
- Inline unpinned `requestSimDevice(create([]))`: Rejected because V8 garbage collection destroys the underlying `wgpu::Instance` mid-test, causing unrecoverable process hangs and core dumps.
- Concurrent staging readbacks with `Promise.all([b1.mapAsync(), b2.mapAsync()])`: Rejected because Dawn's native staging queues fail with multi-threaded data corruption.

## Consequences & Invariants
- Any script or test helper utilizing Dawn must pin the `GPU` object until after device destruction.
- Multi-buffer GPU readbacks must never execute parallel `mapAsync` calls on Dawn.

## Amendment (November 2026) — On-Demand Chrome Session Backend
- **Supersedes:** Applies the headless GPU lifetime and teardown rules to the on-demand Windows Chrome backend (`withChromeSession` in `scripts/gpu-session.mjs` and `runInChromeTab` in `scripts/measure.ts`), alongside the Dawn rules above.
- The Chrome backend (`--backend chrome` in `scripts/measure.ts` and `npm run test:long:rtx` in `tests/long/lesson-contracts.test.ts`) creates no Dawn `wgpu::Instance` and pins no Node `GPU` object; instead, each adapter profile (`C:\temp\ec-session-<adapter>`) is serialized by an exclusive `flock` on `/tmp/electron-canvas-chrome-<adapter>.lock` (`acquireChromeLock` in `scripts/gpu-session.mjs`) and never acquires `/tmp/electron-canvas-gpu.lock`.
- Teardown order for every injected Chrome session is strictly: close the target page (`/json/close/<id>` in `runInChromeTab`), issue `Browser.close` over the browser CDP socket, and sweep remaining processes matching the profile path via `Get-CimInstance Win32_Process` (`stopChromeSession` in `scripts/gpu-session.mjs`).

## Amendment (December 2026) — Packed Single-Buffer Readback and Multi-Fork Dawn Under One Flock
- **Supersedes:** Decision 2 (permits single-buffer packed readbacks with exactly one sequential `mapAsync(READ)` and never `Promise.all`) and Decision 3 (permits multiple Vitest forks for Dawn under the existing single `/tmp/electron-canvas-gpu.lock` `flock`).
- `GpuState.readBuffersPacked()` in `src/webgpu/state.ts` encodes all snapshot `copyBufferToBuffer` copies into ONE shared `COPY_DST | MAP_READ` staging buffer at 4-byte-aligned disjoint offsets, submits once, awaits exactly ONE sequential `staging.mapAsync(GPUMapMode.READ)`, copies each slice before `staging.unmap()`, and destroys the staging buffer in `finally`. `readSnapshot()` uses it; `readBuffer()` remains for single-buffer reads; zero `Promise.all` staging reads remain.
- `vitest.gpu.config.ts` sets `poolOptions.forks` to `{ singleFork: true }` when effective forks is `1`, and `{ minForks: 1, maxForks }` otherwise, where effective forks is a positive-integer `EC_GPU_MAX_FORKS` override or the default `cpus >= 6 ? 2 : 1` (`os.availableParallelism?.() ?? os.cpus().length`). `scripts/test-gpu.sh` keeps its single exclusive `/tmp/electron-canvas-gpu.lock` `flock` around the whole Vitest run and, when `LP_NUM_THREADS` is unset and effective forks `>= 2`, exports `LP_NUM_THREADS = max(1, floor((nproc - 2) / forks))` so 2-4 core CI runners stay at `maxForks = 1` without oversubscription.
