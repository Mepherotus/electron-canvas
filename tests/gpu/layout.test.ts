import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { createComputePipelines } from '../../src/webgpu/compile.js';
import {
  ELECTRON_STRIDE,
  NUCLEUS_STRIDE,
  SPOT_STRIDE,
  SIM_PARAMS_SIZE,
  COUNTER_LINES_SIZE,
  MATERIAL_TABLE_SIZE,
  STEP_STATE_SIZE,
  type SimParamsValues,
  packSimParams,
  packElectrons,
  packNuclei,
  packSpots,
  packStepState,
  type StepStateValues,
  packMaterialTable,
  unpackMaterialTable,
  packCounterLines,
} from '../../src/webgpu/layout.js';
import {
  MATERIALS,
  MaterialCode,
  updateMaterialSpec,
  resetMaterialsToDefault,
} from '../../src/sim/materials.js';
import {
  WGSL_STRUCTS,
  WGSL_GROUP0,
  WGSL_SITES,
  WGSL_FIELD_SAMPLE,
  WGSL_SLOT_ANCHOR,
  WGSL_FIXED,
} from '../../src/webgpu/wgsl/common.js';
import { Electrons, Nuclei } from '../../src/sim/particles.js';
import { type BondTopology } from '../../src/sim/bonds.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

describe('GPU layout probe', () => {
  it('matches host packing bit-for-bit across all struct fields', async () => {
    const probeWgsl = `
${WGSL_STRUCTS}

@group(0) @binding(0) var<uniform> params: SimParams;

@group(1) @binding(0) var<storage, read> probeElectrons: array<Electron>;
@group(1) @binding(1) var<storage, read> probeNuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read> probeSpots: array<Spot>;
@group(1) @binding(3) var<storage, read> probeStepState: StepState;
@group(1) @binding(4) var<storage, read_write> probeOut: array<f32>;

@compute @workgroup_size(1)
fn main() {
  var idx: u32 = 0u;

  // 1. SimParams fields (36 words, 144 bytes)
  probeOut[idx] = bitcast<f32>(params.sceneW); idx++;
  probeOut[idx] = bitcast<f32>(params.sceneH); idx++;
  probeOut[idx] = bitcast<f32>(params.nx); idx++;
  probeOut[idx] = bitcast<f32>(params.ny); idx++;
  probeOut[idx] = bitcast<f32>(params.electronCount); idx++;
  probeOut[idx] = bitcast<f32>(params.nucleusCount); idx++;
  probeOut[idx] = bitcast<f32>(params.spotCount); idx++;
  probeOut[idx] = bitcast<f32>(params.seed); idx++;
  probeOut[idx] = params.dx; idx++;
  probeOut[idx] = params.dt; idx++;
  probeOut[idx] = params.c; idx++;
  probeOut[idx] = params.eps0; idx++;
  probeOut[idx] = params.electronMass; idx++;
  probeOut[idx] = params.nucleusSpring; idx++;
  probeOut[idx] = params.coreRepulsion; idx++;
  probeOut[idx] = params.coreRadius; idx++;
  probeOut[idx] = bitcast<f32>(params.latticeMode); idx++;
  probeOut[idx] = bitcast<f32>(params.boundary); idx++;
  probeOut[idx] = bitcast<f32>(params.sourceOn); idx++;
  probeOut[idx] = bitcast<f32>(params.switchOpen); idx++;
  probeOut[idx] = params.surroundingsT; idx++;
  probeOut[idx] = params.heatExchangeRate; idx++;
  probeOut[idx] = params.sourceVoltage; idx++;
  probeOut[idx] = bitcast<f32>(params.pumpRate); idx++;
  probeOut[idx] = params.externalEx; idx++;
  probeOut[idx] = params.externalEy; idx++;
  probeOut[idx] = bitcast<f32>(params.captureRadius); idx++;
  probeOut[idx] = bitcast<f32>(params.counterCount); idx++;
  probeOut[idx] = params.minusCentroid.x; idx++;
  probeOut[idx] = params.minusCentroid.y; idx++;
  probeOut[idx] = params.plusCentroid.x; idx++;
  probeOut[idx] = params.plusCentroid.y; idx++;
  probeOut[idx] = bitcast<f32>(params.minusSiteCount); idx++;
  probeOut[idx] = bitcast<f32>(params.plusSiteCount); idx++;
  probeOut[idx] = bitcast<f32>(params._pad0); idx++;
  probeOut[idx] = params.fermiPressure; idx++;

  // 2. Electron[1] fields (8 words, 32 bytes)
  let e = probeElectrons[1];
  probeOut[idx] = e.pos.x; idx++;
  probeOut[idx] = e.pos.y; idx++;
  probeOut[idx] = e.vel.x; idx++;
  probeOut[idx] = e.vel.y; idx++;
  probeOut[idx] = e.oldPos.x; idx++;
  probeOut[idx] = e.oldPos.y; idx++;
  probeOut[idx] = bitcast<f32>(e.bound); idx++;
  probeOut[idx] = bitcast<f32>(e.slot); idx++;

  // 3. Nucleus[1] fields (16 words, 64 bytes)
  let n = probeNuclei[1];
  probeOut[idx] = n.pos.x; idx++;
  probeOut[idx] = n.pos.y; idx++;
  probeOut[idx] = n.vel.x; idx++;
  probeOut[idx] = n.vel.y; idx++;
  probeOut[idx] = n.site.x; idx++;
  probeOut[idx] = n.site.y; idx++;
  probeOut[idx] = n.oldPos.x; idx++;
  probeOut[idx] = n.oldPos.y; idx++;
  probeOut[idx] = n.charge; idx++;
  probeOut[idx] = n.mass; idx++;
  probeOut[idx] = bitcast<f32>(n.siteIndex); idx++;
  probeOut[idx] = bitcast<f32>(n.contactShielded); idx++;
  probeOut[idx] = bitcast<f32>(n.spots.x); idx++;
  probeOut[idx] = bitcast<f32>(n.spots.y); idx++;
  probeOut[idx] = bitcast<f32>(n.spots.z); idx++;
  probeOut[idx] = bitcast<f32>(n.spots.w); idx++;

  // 4. Spot[1] fields (8 words, 32 bytes)
  let s = probeSpots[1];
  probeOut[idx] = bitcast<f32>(s.a); idx++;
  probeOut[idx] = bitcast<f32>(s.b); idx++;
  probeOut[idx] = bitcast<f32>(s.dir); idx++;
  probeOut[idx] = bitcast<f32>(s.capacity); idx++;
  probeOut[idx] = s.stiffness; idx++;
  probeOut[idx] = s.freeingEnergy; idx++;
  probeOut[idx] = bitcast<f32>(s._pad0); idx++;
  probeOut[idx] = bitcast<f32>(s._pad1); idx++;

  // 5. StepState fields (8 words, 32 bytes)
  probeOut[idx] = bitcast<f32>(probeStepState.step); idx++;
  probeOut[idx] = bitcast<f32>(probeStepState.transfers); idx++;
  probeOut[idx] = bitcast<f32>(probeStepState.lastTransferStep); idx++;
  probeOut[idx] = bitcast<f32>(probeStepState.hasSmoothed); idx++;
  probeOut[idx] = probeStepState.smoothedVoltage; idx++;
  probeOut[idx] = probeStepState.lastVMeas; idx++;
  probeOut[idx] = bitcast<f32>(probeStepState._pad0); idx++;
  probeOut[idx] = bitcast<f32>(probeStepState._pad1); idx++;
}
`;

    const bgl0 = device.createBindGroupLayout({
      label: 'bgl0',
      entries: [{ binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } }],
    });

    const bgl1 = device.createBindGroupLayout({
      label: 'bgl1',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      bindGroupLayouts: [bgl0, bgl1],
    });

    const { main } = await createComputePipelines(device, 'probe-layout', probeWgsl, pipelineLayout, ['main']);

    // Prepare host data
    const sampleParams: SimParamsValues = {
      sceneW: 64,
      sceneH: 48,
      nx: 64,
      ny: 48,
      electronCount: 500,
      nucleusCount: 300,
      spotCount: 600,
      seed: 12345678,
      dx: 1.0,
      dt: 0.05,
      c: 10.0,
      eps0: 1.0,
      electronMass: 1.0,
      nucleusSpring: 10.0,
      coreRepulsion: 5.0,
      coreRadius: 0.5,
      latticeMode: 0,
      boundary: 1,
      sourceOn: 1,
      switchOpen: 0,
      surroundingsT: 0.25,
      heatExchangeRate: 0.01,
      sourceVoltage: 1.5,
      pumpRate: 2,
      externalEx: 0.1,
      externalEy: -0.2,
      captureRadius: 3,
      counterCount: 2,
      minusCentroid: [10.5, 20.5],
      plusCentroid: [50.5, 20.5],
      minusSiteCount: 16,
      plusSiteCount: 16,
    };
    const paramsBuf = packSimParams(sampleParams);

    const electrons = new Electrons(2);
    electrons.add(1.0, 2.0, 0.1, -0.1);
    electrons.add(15.25, 25.75, 1.5, -2.5);
    electrons.bound[1] = 1;
    electrons.slot[1] = 17;
    const electronsBuf = packElectrons(electrons, [0.5, 14.5], [1.5, 24.5]);

    const nuclei = new Nuclei(2);
    nuclei.add(1, 2, 4.0, 50.0, 64);
    nuclei.add(10, 20, 5.0, 100.0, 64);
    nuclei.vx[1] = 0.25;
    nuclei.vy[1] = -0.75;
    const spotsOfNucleus = new Int32Array([0, 1, 2, 3, 10, 20, 30, 40]);
    const nucleiBuf = packNuclei(nuclei, spotsOfNucleus, [0.5, 9.5], [1.5, 19.5]);

    const spotTopology: BondTopology = {
      spotCount: 2,
      spotA: new Int32Array([0, 5]),
      spotB: new Int32Array([1, -1]),
      spotDir: new Uint8Array([0, 3]),
      spotCapacity: new Uint8Array([2, 1]),
      spotStiffness: new Float64Array([2.0, 4.5]),
      spotFreeingEnergy: new Float64Array([1.5, 3.5]),
      slotOccupant: new Int32Array(4).fill(-1),
      spotsOfNucleus: new Int32Array(8).fill(-1),
    };
    const spotsBuf = packSpots(spotTopology);

    const sampleStepState: StepStateValues = {
      step: 54321,
      transfers: 77,
      lastTransferStep: -999,
      hasSmoothed: 1,
      smoothedVoltage: 2.34,
      lastVMeas: 2.38,
    };
    const stepStateBuf = packStepState(sampleStepState);

    // Create GPU buffers
    const gpuParams = device.createBuffer({
      size: SIM_PARAMS_SIZE,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(gpuParams, 0, paramsBuf);

    const gpuElectrons = device.createBuffer({
      size: electronsBuf.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(gpuElectrons, 0, electronsBuf);

    const gpuNuclei = device.createBuffer({
      size: nucleiBuf.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(gpuNuclei, 0, nucleiBuf);

    const gpuSpots = device.createBuffer({
      size: spotsBuf.byteLength,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(gpuSpots, 0, spotsBuf);

    const gpuStepState = device.createBuffer({
      size: STEP_STATE_SIZE,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
    });
    device.queue.writeBuffer(gpuStepState, 0, stepStateBuf);

    const TOTAL_WORDS = 36 + 8 + 16 + 8 + 8; // 76 words
    const OUT_BYTES = TOTAL_WORDS * 4; // 304 bytes

    const gpuOut = device.createBuffer({
      size: OUT_BYTES,
      usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
    });

    const readback = device.createBuffer({
      size: OUT_BYTES,
      usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
    });

    const bg0 = device.createBindGroup({
      layout: bgl0,
      entries: [{ binding: 0, resource: { buffer: gpuParams } }],
    });

    const bg1 = device.createBindGroup({
      layout: bgl1,
      entries: [
        { binding: 0, resource: { buffer: gpuElectrons } },
        { binding: 1, resource: { buffer: gpuNuclei } },
        { binding: 2, resource: { buffer: gpuSpots } },
        { binding: 3, resource: { buffer: gpuStepState } },
        { binding: 4, resource: { buffer: gpuOut } },
      ],
    });

    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(main);
    pass.setBindGroup(0, bg0);
    pass.setBindGroup(1, bg1);
    pass.dispatchWorkgroups(1);
    pass.end();

    enc.copyBufferToBuffer(gpuOut, 0, readback, 0, OUT_BYTES);
    device.queue.submit([enc.finish()]);

    await readback.mapAsync(GPUMapMode.READ);
    const readArray = new Uint32Array(readback.getMappedRange().slice(0));
    readback.unmap();

    // Verify raw 32-bit words match bit-for-bit:
    // 1. SimParams (words 0..35)
    const expectedParamsWords = new Uint32Array(paramsBuf);
    for (let i = 0; i < 36; i++) {
      expect(readArray[i]).toBe(expectedParamsWords[i]);
    }

    // 2. Electron[1] (words 36..43) -> bytes 32..63 of electronsBuf
    const expectedElectronWords = new Uint32Array(electronsBuf.slice(ELECTRON_STRIDE, 2 * ELECTRON_STRIDE));
    for (let i = 0; i < 8; i++) {
      expect(readArray[36 + i]).toBe(expectedElectronWords[i]);
    }

    // 3. Nucleus[1] (words 44..59) -> bytes 64..127 of nucleiBuf
    const expectedNucleusWords = new Uint32Array(nucleiBuf.slice(NUCLEUS_STRIDE, 2 * NUCLEUS_STRIDE));
    for (let i = 0; i < 16; i++) {
      expect(readArray[44 + i]).toBe(expectedNucleusWords[i]);
    }

    // 4. Spot[1] (words 60..67) -> bytes 32..63 of spotsBuf
    const expectedSpotWords = new Uint32Array(spotsBuf.slice(SPOT_STRIDE, 2 * SPOT_STRIDE));
    for (let i = 0; i < 8; i++) {
      expect(readArray[60 + i]).toBe(expectedSpotWords[i]);
    }

    // 5. StepState (words 68..75) -> bytes 0..31 of stepStateBuf
    const expectedStepStateWords = new Uint32Array(stepStateBuf);
    for (let i = 0; i < 8; i++) {
      expect(readArray[68 + i]).toBe(expectedStepStateWords[i]);
    }
  });

  it('compiles and executes shared WGSL snippets on GPU', async () => {
    // Tests WGSL_GROUP0, WGSL_SITES, WGSL_FIELD_SAMPLE, WGSL_SLOT_ANCHOR, WGSL_FIXED
    const snippetCode = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(1) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(2) var<storage, read> nuclei: array<Nucleus>;
@group(1) @binding(3) var<storage, read> spots: array<Spot>;
@group(1) @binding(4) var<storage, read_write> testOut: array<f32>;

${WGSL_FIXED}
${WGSL_SITES}
${WGSL_FIELD_SAMPLE}
${WGSL_SLOT_ANCHOR}

@compute @workgroup_size(1)
fn main() {
  // Test site functions
  let s = siteAt(0, 0);
  let off = siteOffset(0, 0);
  let isB = isBondedAt(vec2<f32>(0.5, 0.5));

  // Test field sampling at staggered Ex origin (0.5, 0.0) and Bz center (0.5, 0.5)
  let eSample = sampleE(vec2<f32>(0.5, 0.0));
  let bSample = sampleB(vec2<f32>(0.5, 0.5));

  // Test slot anchor
  let anc = slotAnchor(0);

  // Test toFixed
  let fixedVal = toFixed(1.5, 100.0);

  testOut[0] = f32(s.x);
  testOut[1] = off;
  testOut[2] = select(0.0, 1.0, isB);
  testOut[3] = eSample.x;
  testOut[4] = bSample;
  testOut[5] = anc.pos.x;
  testOut[6] = f32(fixedVal);
}
`;

    const bgl0 = device.createBindGroupLayout({
      label: 'bgl0-shared',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
      ],
    });

    const bgl1 = device.createBindGroupLayout({
      label: 'bgl1-shared',
      entries: [
        { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 3, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'read-only-storage' } },
        { binding: 4, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      bindGroupLayouts: [bgl0, bgl1],
    });

    const pipelines = await createComputePipelines(device, 'shared-snippets', snippetCode, pipelineLayout, ['main']);
    expect(pipelines.main).toBeDefined();

    // Prepare minimal buffers to execute shader
    const paramsValues: SimParamsValues = {
      sceneW: 2,
      sceneH: 2,
      nx: 2,
      ny: 2,
      electronCount: 0,
      nucleusCount: 1,
      spotCount: 1,
      seed: 0,
      dx: 1.0,
      dt: 0.1,
      c: 1.0,
      eps0: 1.0,
      electronMass: 1.0,
      nucleusSpring: 1.0,
      coreRepulsion: 1.0,
      coreRadius: 0.5,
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
      captureRadius: 1,
      counterCount: 0,
      minusCentroid: [0, 0],
      plusCentroid: [0, 0],
      minusSiteCount: 0,
      plusSiteCount: 0,
    };
    const pBuf = packSimParams(paramsValues);
    const linesBuf = packCounterLines([]);
    const matBuf = packMaterialTable();

    const gParams = device.createBuffer({ size: SIM_PARAMS_SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const gLines = device.createBuffer({ size: COUNTER_LINES_SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const gMats = device.createBuffer({ size: MATERIAL_TABLE_SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(gParams, 0, pBuf);
    device.queue.writeBuffer(gLines, 0, linesBuf);
    device.queue.writeBuffer(gMats, 0, matBuf);

    // Group 1
    // sites: 4 sites * 8 bytes (vec2<i32>) = 32 bytes
    const sitesData = new Int32Array([
      3, 0, // site 0: Silicon, nucleus 0
      0, -1, // site 1: Vacuum
      0, -1, // site 2: Vacuum
      0, -1, // site 3: Vacuum
    ]);
    const gSites = device.createBuffer({ size: sitesData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(gSites, 0, sitesData);

    // fieldEB: nEx(6) + nEy(6) + nBz(4) = 16 f32s = 64 bytes
    const fieldData = new Float32Array(16);
    fieldData[0] = 3.5; // Ex[0]
    fieldData[12] = 1.2; // Bz[0]
    const gField = device.createBuffer({ size: fieldData.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(gField, 0, fieldData);

    // nuclei: 1 nucleus
    const n = new Nuclei(1);
    n.add(0, 0, 4.0, 50.0, 2);
    const nBuf = packNuclei(n, new Int32Array(4).fill(-1));
    const gNuclei = device.createBuffer({ size: nBuf.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(gNuclei, 0, nBuf);

    // spots: 1 dangling spot
    const spTop: BondTopology = {
      spotCount: 1,
      spotA: new Int32Array([0]),
      spotB: new Int32Array([-1]),
      spotDir: new Uint8Array([0]), // +x
      spotCapacity: new Uint8Array([1]),
      spotStiffness: new Float64Array([2.0]),
      spotFreeingEnergy: new Float64Array([1.5]),
      slotOccupant: new Int32Array(2).fill(-1),
      spotsOfNucleus: new Int32Array(4).fill(-1),
    };
    const spBuf = packSpots(spTop);
    const gSpots = device.createBuffer({ size: spBuf.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(gSpots, 0, spBuf);

    const gTestOut = device.createBuffer({ size: 32, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    const gReadback = device.createBuffer({ size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });

    const bg0 = device.createBindGroup({
      layout: bgl0,
      entries: [
        { binding: 0, resource: { buffer: gParams } },
        { binding: 1, resource: { buffer: gLines } },
        { binding: 2, resource: { buffer: gMats } },
      ],
    });

    const bg1 = device.createBindGroup({
      layout: bgl1,
      entries: [
        { binding: 0, resource: { buffer: gSites } },
        { binding: 1, resource: { buffer: gField } },
        { binding: 2, resource: { buffer: gNuclei } },
        { binding: 3, resource: { buffer: gSpots } },
        { binding: 4, resource: { buffer: gTestOut } },
      ],
    });

    const enc = device.createCommandEncoder();
    const pass = enc.beginComputePass();
    pass.setPipeline(pipelines.main);
    pass.setBindGroup(0, bg0);
    pass.setBindGroup(1, bg1);
    pass.dispatchWorkgroups(1);
    pass.end();

    enc.copyBufferToBuffer(gTestOut, 0, gReadback, 0, 32);
    device.queue.submit([enc.finish()]);

    await gReadback.mapAsync(GPUMapMode.READ);
    const outFloats = new Float32Array(gReadback.getMappedRange().slice(0));
    gReadback.unmap();

    // siteAt(0, 0) returned Silicon (3)
    expect(outFloats[0]).toBe(3);
    // siteOffset(0, 0) returned Silicon energyOffset (1.35)
    expect(outFloats[1]).toBeCloseTo(1.35);
    // isBondedAt returned true (1.0)
    expect(outFloats[2]).toBe(1.0);
    // Ex sampled at (0.5, 0.5)
    expect(outFloats[3]).toBeCloseTo(3.5);
    // slotAnchor for dangling +x spot: nuc.x (0.5) + 0.35 = 0.85
    expect(outFloats[5]).toBeCloseTo(0.85);
    // toFixed(1.5, 100.0) = 150
    expect(outFloats[6]).toBe(150);
  });

  it('packMaterialTable round-trips (energyOffset, bondStiffness, bindingEnergy, valenceElectrons, bondSlots) in 144-byte MaterialTable and matches WGSL mat* helpers', async () => {
    try {
      resetMaterialsToDefault();
      const buf = packMaterialTable();
      expect(buf.byteLength).toBe(MATERIAL_TABLE_SIZE);
      expect(buf.byteLength).toBe(144);

      const unpacked = unpackMaterialTable(buf);
      expect(unpacked).toHaveLength(9);
      for (let code = 0; code < 9; code++) {
        const mat = MATERIALS[code as MaterialCode];
        expect(unpacked[code].energyOffset).toBeCloseTo(mat.energyOffset);
        expect(unpacked[code].bondStiffness).toBeCloseTo(mat.bondSlots > 0 ? mat.bondStiffness : 0);
        expect(unpacked[code].bindingEnergy).toBeCloseTo(mat.bindingEnergy);
        expect(unpacked[code].hasNucleus).toBe(mat.hasNucleus);
        expect(unpacked[code].bondSlots).toBe(mat.bondSlots);
        expect(unpacked[code].valenceElectrons).toBe(mat.valenceElectrons);
      }

      // Mutate Silicon via updateMaterialSpec and verify round-trip + WGSL helper readback on GPU
      updateMaterialSpec(MaterialCode.Silicon, {
        valenceElectrons: 2,
        bondSlots: 1,
        bindingEnergy: 1.25,
        bondStiffness: 2.5,
        energyOffset: 1.75,
      });

      const customBuf = packMaterialTable();
      const customUnpacked = unpackMaterialTable(customBuf);
      expect(customUnpacked[MaterialCode.Silicon].energyOffset).toBeCloseTo(1.75);
      expect(customUnpacked[MaterialCode.Silicon].bondStiffness).toBeCloseTo(2.5);
      expect(customUnpacked[MaterialCode.Silicon].bindingEnergy).toBeCloseTo(1.25);
      expect(customUnpacked[MaterialCode.Silicon].bondSlots).toBe(1);
      expect(customUnpacked[MaterialCode.Silicon].valenceElectrons).toBe(2);
      expect(customUnpacked[MaterialCode.Silicon].hasNucleus).toBe(true);

      const matProbeWgsl = `
${WGSL_STRUCTS}
${WGSL_GROUP0}
@group(1) @binding(0) var<storage, read_write> out: array<f32, 54>;

@compute @workgroup_size(1)
fn main() {
  for (var c: u32 = 0u; c < 9u; c = c + 1u) {
    let base = c * 6u;
    out[base + 0u] = matEnergyOffset(c);
    out[base + 1u] = matBondStiffness(c);
    out[base + 2u] = matBindingEnergy(c);
    out[base + 3u] = select(0.0, 1.0, matHasNucleus(c));
    out[base + 4u] = f32(matBondSlots(c));
    out[base + 5u] = f32(matValenceElectrons(c));
  }
}
`;
      const bgl0 = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 1, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
          { binding: 2, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'uniform' } },
        ],
      });
      const bgl1 = device.createBindGroupLayout({
        entries: [
          { binding: 0, visibility: GPUShaderStage.COMPUTE, buffer: { type: 'storage' } },
        ],
      });
      const pipelineLayout = device.createPipelineLayout({
        bindGroupLayouts: [bgl0, bgl1],
      });
      const pipelines = await createComputePipelines(device, 'matProbe', matProbeWgsl, pipelineLayout, ['main']);

      const gParams = device.createBuffer({ size: SIM_PARAMS_SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const gLines = device.createBuffer({ size: COUNTER_LINES_SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      const gMats = device.createBuffer({ size: MATERIAL_TABLE_SIZE, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(gMats, 0, customBuf);

      const outBytes = 54 * 4;
      const gOut = device.createBuffer({ size: outBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
      const gRead = device.createBuffer({ size: outBytes, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });

      const bg0 = device.createBindGroup({
        layout: bgl0,
        entries: [
          { binding: 0, resource: { buffer: gParams } },
          { binding: 1, resource: { buffer: gLines } },
          { binding: 2, resource: { buffer: gMats } },
        ],
      });
      const bg1 = device.createBindGroup({
        layout: bgl1,
        entries: [{ binding: 0, resource: { buffer: gOut } }],
      });

      const enc = device.createCommandEncoder();
      const pass = enc.beginComputePass();
      pass.setPipeline(pipelines.main);
      pass.setBindGroup(0, bg0);
      pass.setBindGroup(1, bg1);
      pass.dispatchWorkgroups(1);
      pass.end();
      enc.copyBufferToBuffer(gOut, 0, gRead, 0, outBytes);
      device.queue.submit([enc.finish()]);

      await gRead.mapAsync(GPUMapMode.READ);
      const gpuOut = new Float32Array(gRead.getMappedRange().slice(0));
      gRead.unmap();

      for (let c = 0; c < 9; c++) {
        const m = MATERIALS[c as MaterialCode];
        const base = c * 6;
        expect(gpuOut[base + 0]).toBeCloseTo(m.energyOffset);
        expect(gpuOut[base + 1]).toBeCloseTo(m.bondSlots > 0 ? m.bondStiffness : 0);
        expect(gpuOut[base + 2]).toBeCloseTo(m.bindingEnergy);
        expect(gpuOut[base + 3]).toBe(m.hasNucleus ? 1 : 0);
        expect(gpuOut[base + 4]).toBe(m.bondSlots);
        expect(gpuOut[base + 5]).toBe(m.valenceElectrons);
      }
    } finally {
      resetMaterialsToDefault();
    }
  });
});
