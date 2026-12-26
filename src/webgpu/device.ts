// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/device.ts — Requests high-performance WebGPU adapters and initializes simulation `GPUDevice` instances using mobile-safe baseline limits.
 * @scope Owns `WebGpuUnavailableError`, `RequestSimDeviceOptions`, and `requestSimDevice`.
 * @anti-scope Must never import the Node-only `webgpu` npm package directly (accepts `GPU` via dependency injection); must never request elevated `requiredLimits` that exceed mobile hardware baselines.
 * @invariants
 * - IF the `gpu` interface is nullish or `requestAdapter` returns `null`, THEN THE device module SHALL throw `WebGpuUnavailableError`.
 * - THE device module SHALL call `adapter.requestDevice()` with default WebGPU limits so mobile ceilings (`maxComputeInvocationsPerWorkgroup = 256`, `maxStorageBuffersPerShaderStage = 8`) are hardware-enforced.
 * - WHEN `device.lost` resolves, THE device module SHALL unconditionally log `console.error` and forward the `GPUDeviceLostInfo` to `options?.onDeviceLost?.(info)` when provided.
 * - WHEN the created device dispatches `uncapturederror`, THE device module SHALL log the error and forward it to `options?.onUncapturedError?.(error)` when provided.
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

export class WebGpuUnavailableError extends Error {
  constructor(message = 'WebGPU is unavailable: no compatible adapter found') {
    super(message);
    this.name = 'WebGpuUnavailableError';
  }
}

export interface RequestSimDeviceOptions {
  onDeviceLost?: (info: GPUDeviceLostInfo) => void;
  onUncapturedError?: (error: GPUError) => void;
}

export async function requestSimDevice(
  gpu: GPU,
  options?: RequestSimDeviceOptions,
): Promise<GPUDevice> {
  if (!gpu) {
    throw new WebGpuUnavailableError('WebGPU is unavailable: GPU interface is missing');
  }
  let adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
  if (!adapter) {
    adapter = await gpu.requestAdapter();
  }
  if (!adapter) {
    adapter = await gpu.requestAdapter({ powerPreference: 'low-power' });
  }
  if (!adapter) {
    adapter = await gpu.requestAdapter({ fallbackAdapter: true } as GPURequestAdapterOptions);
  }
  if (!adapter) {
    throw new WebGpuUnavailableError();
  }
  const device = await adapter.requestDevice();
  device.lost.then((info) => {
    console.error(`WebGPU device lost (${info.reason}): ${info.message}`);
    options?.onDeviceLost?.(info);
  });
  if (typeof device.addEventListener === 'function') {
    device.addEventListener('uncapturederror', (event: GPUUncapturedErrorEvent) => {
      console.error('WebGPU uncaptured error:', event.error);
      options?.onUncapturedError?.(event.error);
    });
  }
  return device;
}
