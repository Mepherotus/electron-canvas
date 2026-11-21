import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { createComputePipelines, ShaderCompileError } from '../../src/webgpu/compile.js';

let device: GPUDevice;
beforeAll(async () => {
  device = await getTestDevice();
});
afterAll(() => releaseTestDevice());

const layoutFor = (d: GPUDevice) =>
  d.createPipelineLayout({
    bindGroupLayouts: [
      d.createBindGroupLayout({
        entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
      }),
    ],
  });

describe('GPU device', () => {
  it('uses the mobile-safe default limits', () => {
    expect(device.limits.maxComputeInvocationsPerWorkgroup).toBe(256);
    expect(device.limits.maxComputeWorkgroupStorageSize).toBe(16384);
    expect(device.limits.maxStorageBuffersPerShaderStage).toBe(8);
  });

  it('reports WGSL errors with label and line', async () => {
    await expect(createComputePipelines(device, 'broken', 'fn main( {', layoutFor(device), ['main'])).rejects.toThrow(
      /broken:\d+:\d+/,
    );
  });

  it('caches validated shader modules per device and code, and evicts failed compilations', async () => {
    const valid = '@compute @workgroup_size(1) fn main() { let a = 1u; }';
    const broken = 'fn cachedBroken( {';
    const spy = vi.spyOn(device, 'createShaderModule');
    try {
      await createComputePipelines(device, 'cache-valid', valid, layoutFor(device), ['main']);
      await createComputePipelines(device, 'cache-valid', valid, layoutFor(device), ['main']);
      const validCalls = spy.mock.calls.filter(([desc]) => desc.code === valid);
      expect(validCalls).toHaveLength(1);

      await expect(
        createComputePipelines(device, 'cache-broken', broken, layoutFor(device), ['main']),
      ).rejects.toBeInstanceOf(ShaderCompileError);
      await expect(
        createComputePipelines(device, 'cache-broken', broken, layoutFor(device), ['main']),
      ).rejects.toBeInstanceOf(ShaderCompileError);
      const brokenCalls = spy.mock.calls.filter(([desc]) => desc.code === broken);
      expect(brokenCalls).toHaveLength(2);
    } finally {
      spy.mockRestore();
    }
  });

  it('rejects workgroups above 256 invocations', async () => {
    const code =
      '@group(0) @binding(0) var<storage, read_write> a: array<u32>;\n@compute @workgroup_size(512) fn main() { a[0] = 1u; }';
    await expect(createComputePipelines(device, 'big', code, layoutFor(device), ['main'])).rejects.toBeInstanceOf(
      ShaderCompileError,
    );
  });

  it('accumulates fixed-point atomics exactly', async () => {
    const code = `@group(0) @binding(0) var<storage, read_write> acc: array<atomic<i32>>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x < 4096u) { atomicAdd(&acc[id.x % 4u], i32(round(0.25 * 65536.0))); } }`;
    const { main } = await createComputePipelines(device, 'atomics', code, layoutFor(device), ['main']);
    const buf = device.createBuffer({ size: 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const rb = device.createBuffer({ size: 16, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ });
    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(main);
    pass.setBindGroup(
      0,
      device.createBindGroup({ layout: main.getBindGroupLayout(0), entries: [{ binding: 0, resource: { buffer: buf } }] }),
    );
    pass.dispatchWorkgroups(64);
    pass.end();
    enc.copyBufferToBuffer(buf, 0, rb, 0, 16);
    device.queue.submit([enc.finish()]);
    await rb.mapAsync(GPUMapMode.READ);
    expect(Array.from(new Int32Array(rb.getMappedRange()))).toEqual([16777216, 16777216, 16777216, 16777216]);
  });
});
