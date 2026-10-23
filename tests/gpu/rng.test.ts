import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { createComputePipelines } from '../../src/webgpu/compile.js';
import {
  SIM_PARAMS_SIZE,
  STEP_STATE_SIZE,
  type SimParamsValues,
  packSimParams,
  packStepState,
} from '../../src/webgpu/layout.js';
import { WGSL_STRUCTS } from '../../src/webgpu/wgsl/common.js';
import { WGSL_RNG } from '../../src/webgpu/wgsl/rng.js';
import { pcg4d } from '../../src/webgpu/rngRef.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

async function readBuffer(targetDevice: GPUDevice, buffer: GPUBuffer, size: number): Promise<ArrayBuffer> {
  const staging = targetDevice.createBuffer({
    size,
    usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ,
  });
  const encoder = targetDevice.createCommandEncoder();
  encoder.copyBufferToBuffer(buffer, 0, staging, 0, size);
  targetDevice.queue.submit([encoder.finish()]);
  await staging.mapAsync(GPUMapMode.READ);
  const copy = staging.getMappedRange().slice(0);
  staging.unmap();
  staging.destroy();
  return copy;
}

const defaultParams: SimParamsValues = {
  sceneW: 64,
  sceneH: 64,
  nx: 64,
  ny: 64,
  electronCount: 0,
  nucleusCount: 0,
  spotCount: 0,
  seed: 12345,
  dx: 1,
  dt: 0.1,
  c: 1,
  eps0: 1,
  electronMass: 1,
  nucleusSpring: 1,
  coreRepulsion: 1,
  coreRadius: 1,
  latticeMode: 0,
  boundary: 0,
  sourceOn: 0,
  switchOpen: 0,
  surroundingsT: 0,
  heatExchangeRate: 0,
  sourceVoltage: 0,
  pumpRate: 0,
  externalEx: 0,
  externalEy: 0,
  captureRadius: 0,
  counterCount: 0,
  minusCentroid: [0, 0],
  plusCentroid: [0, 0],
  minusSiteCount: 0,
  plusSiteCount: 0,
};

describe('WebGPU RNG (pcg4d and Box-Muller normal2)', () => {
  it('matches TS pcg4d bit-for-bit across 4096 rand4 invocations', async () => {
    const paramsBuf = device.createBuffer({
      size: SIM_PARAMS_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(paramsBuf, 0, packSimParams(defaultParams));

    const stepStateBuf = device.createBuffer({
      size: STEP_STATE_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(
      stepStateBuf,
      0,
      packStepState({
        step: 7,
        transfers: 0,
        lastTransferStep: -999,
        hasSmoothed: 0,
        smoothedVoltage: 0,
        lastVMeas: 0,
      }),
    );

    const count = 4096;
    const outByteLength = count * 16;
    const outBuf = device.createBuffer({
      size: outByteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });

    const code = `
${WGSL_STRUCTS}

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> stepState: StepState;

${WGSL_RNG}

@group(1) @binding(0) var<storage, read_write> randOut: array<vec4<u32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x < 4096u) {
    randOut[id.x] = rand4(2u, id.x);
  }
}
`;

    const bgl0 = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      ],
    });
    const bgl1 = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [bgl0, bgl1],
    });

    const { main } = await createComputePipelines(device, 'rand4-test', code, layout, ['main']);

    const bg0 = device.createBindGroup({
      layout: bgl0,
      entries: [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: stepStateBuf } },
      ],
    });
    const bg1 = device.createBindGroup({
      layout: bgl1,
      entries: [{ binding: 0, resource: { buffer: outBuf } }],
    });

    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(main);
    pass.setBindGroup(0, bg0);
    pass.setBindGroup(1, bg1);
    pass.dispatchWorkgroups(Math.ceil(count / 64));
    pass.end();
    device.queue.submit([enc.finish()]);

    const readback = await readBuffer(device, outBuf, outByteLength);
    const outU32 = new Uint32Array(readback);

    const expected = new Uint32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const [a, b, c, d] = pcg4d(12345, 7, 2, i);
      expected[i * 4] = a;
      expected[i * 4 + 1] = b;
      expected[i * 4 + 2] = c;
      expected[i * 4 + 3] = d;
    }

    expect(outU32).toEqual(expected);

    paramsBuf.destroy();
    stepStateBuf.destroy();
    outBuf.destroy();
  });

  it('generates normal2 variates with mean ~ 0 and variance ~ 1', async () => {
    const paramsBuf = device.createBuffer({
      size: SIM_PARAMS_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(paramsBuf, 0, packSimParams(defaultParams));

    const stepStateBuf = device.createBuffer({
      size: STEP_STATE_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(
      stepStateBuf,
      0,
      packStepState({
        step: 7,
        transfers: 0,
        lastTransferStep: -999,
        hasSmoothed: 0,
        smoothedVoltage: 0,
        lastVMeas: 0,
      }),
    );

    const pairCount = 32768;
    const outByteLength = pairCount * 8; // vec2<f32> is 8 bytes
    const outBuf = device.createBuffer({
      size: outByteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });

    const code = `
${WGSL_STRUCTS}

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> stepState: StepState;

${WGSL_RNG}

@group(1) @binding(0) var<storage, read_write> normalOut: array<vec2<f32>>;

@compute @workgroup_size(64)
fn main(@builtin(global_invocation_id) id: vec3<u32>) {
  if (id.x < 32768u) {
    let r = rand4(0u, id.x);
    normalOut[id.x] = normal2(r.xy);
  }
}
`;

    const bgl0 = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      ],
    });
    const bgl1 = device.createBindGroupLayout({
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } }],
    });
    const layout = device.createPipelineLayout({
      bindGroupLayouts: [bgl0, bgl1],
    });

    const { main } = await createComputePipelines(device, 'normal2-test', code, layout, ['main']);

    const bg0 = device.createBindGroup({
      layout: bgl0,
      entries: [
        { binding: 0, resource: { buffer: paramsBuf } },
        { binding: 1, resource: { buffer: stepStateBuf } },
      ],
    });
    const bg1 = device.createBindGroup({
      layout: bgl1,
      entries: [{ binding: 0, resource: { buffer: outBuf } }],
    });

    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(main);
    pass.setBindGroup(0, bg0);
    pass.setBindGroup(1, bg1);
    pass.dispatchWorkgroups(Math.ceil(pairCount / 64));
    pass.end();
    device.queue.submit([enc.finish()]);

    const readback = await readBuffer(device, outBuf, outByteLength);
    const outF32 = new Float32Array(readback);
    const nTotal = outF32.length;
    expect(nTotal).toBe(65536);

    let sum = 0;
    let sumSq = 0;
    for (let i = 0; i < nTotal; i++) {
      const v = outF32[i];
      sum += v;
      sumSq += v * v;
    }
    const mean = sum / nTotal;
    const variance = sumSq / nTotal - mean * mean;

    expect(Math.abs(mean)).toBeLessThan(0.02);
    expect(variance).toBeGreaterThanOrEqual(0.97);
    expect(variance).toBeLessThanOrEqual(1.03);

    paramsBuf.destroy();
    stepStateBuf.destroy();
    outBuf.destroy();
  });
});
