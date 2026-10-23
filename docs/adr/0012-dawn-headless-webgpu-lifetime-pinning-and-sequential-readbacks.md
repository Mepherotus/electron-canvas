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
