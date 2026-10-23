/**
 * @module tests/gpu/helpers/device.ts — Headless Node/Dawn WebGPU device lifecycle helper with module-scoped `wgpu::Instance` (`GPU`) lifetime pinning.
 * @scope
 * - `currentGpu` module-scoped reference pinning the Dawn `GPU` instance across the lifetime of `currentDevice`.
 * - `getTestDevice` lazy initialization of WebGPU globals and shared `GPUDevice`.
 * - `releaseTestDevice` deterministic teardown destroying `currentDevice` before unpinning `currentGpu`.
 * @anti-scope
 * - Must never allow the `GPU` object returned by `create([])` to become eligible for V8 garbage collection while `currentDevice` is still active.
 * - Must never be imported by browser runtime bundles (`src/ui/`, `src/sim/`, `src/webgpu/`).
 * @invariants
 * - THE device helper module SHALL pin the `GPU` instance returned by `create([])` in module-scoped `currentGpu` for the entire lifetime of `currentDevice` to prevent Dawn C++ mutex/futex (`tpp.c`) segfaults during V8 garbage collection.
 * - WHEN `releaseTestDevice()` is invoked THE device helper module SHALL call `currentDevice.destroy()` before setting `currentGpu = null`.
 * - WHEN `getTestDevice()` is called for the first time THE device helper module SHALL inject Dawn's `globals` (`GPUBufferUsage`, `GPUMapMode`, `GPUShaderStage`) onto `globalThis`.
 * @see ../../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { create, globals } from 'webgpu';
import { requestSimDevice } from '../../../src/webgpu/device.js';

let currentGpu: GPU | null = null;
let devicePromise: Promise<GPUDevice> | null = null;
let currentDevice: GPUDevice | null = null;
let globalsInitialized = false;

export async function getTestDevice(): Promise<GPUDevice> {
  if (!globalsInitialized) {
    Object.assign(globalThis, globals);
    globalsInitialized = true;
  }
  if (!devicePromise) {
    devicePromise = (async () => {
      const gpu = create([]);
      currentGpu = gpu;
      const device = await requestSimDevice(gpu);
      currentDevice = device;
      return device;
    })();
  }
  return devicePromise;
}

export function releaseTestDevice(): void {
  if (currentDevice) {
    try {
      currentDevice.destroy();
    } catch {
      // Ignore if already destroyed
    }
    currentDevice = null;
  }
  currentGpu = null;
  devicePromise = null;
}

