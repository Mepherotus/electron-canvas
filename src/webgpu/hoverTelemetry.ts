// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/hoverTelemetry.ts — Zero-stall live GPU hover telemetry sampler resolving bilinear potential φ and electric-field magnitude |E| through a 2-slot double-buffered MAP_READ ring.
 * @scope Owns `HoverTelemetrySample`, `WGSL_HOVER_TELEMETRY`, and `GpuHoverSampler` (`create`, `rebindState`, `poll`, `flush`, `getCached`, `destroy`).
 * @anti-scope Must never issue concurrent `mapAsync` calls via `Promise.all` on Dawn, never block the render loop waiting for a pending slot, never import DOM/UI modules, and must never exceed mobile limits (`@workgroup_size(1)`, `3/8` storage buffers, `0` bytes `var<workgroup>`).
 * @invariants
 * - WHEN `poll(null)` or an out-of-scene cell is passed, THE hoverTelemetry module SHALL return `null` with zero dispatches and clear any pending retry cell.
 * - WHEN both 2-slot ring buffers are `'inFlight'`, THE hoverTelemetry module SHALL record the latest requested cell and automatically re-dispatch it once on the next slot completion without idle polling.
 * - WHEN `rebindState(state)` bumps `stateEpoch` or `destroy()` is called, THE hoverTelemetry module SHALL clear cached samples and pending retries, discard late callbacks from prior epochs, catch `mapAsync` rejections without throwing, and destroy owned buffers.
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import type { GpuState } from './state.js';
import { WGSL_FIELD_SAMPLE } from './wgsl/common.js';

export interface HoverTelemetrySample {
  readonly i: number;
  readonly j: number;
  readonly phi: number;
  readonly eMag: number;
  readonly seq: number;
}

export const WGSL_HOVER_TELEMETRY = `
struct SimParams {
  sceneW: u32,               // offset 0, size 4
  sceneH: u32,               // offset 4, size 4
  nx: u32,                   // offset 8, size 4
  ny: u32,                   // offset 12, size 4
  electronCount: u32,        // offset 16, size 4
  nucleusCount: u32,         // offset 20, size 4
  spotCount: u32,            // offset 24, size 4
  seed: u32,                 // offset 28, size 4
  dx: f32,                   // offset 32, size 4
  dt: f32,                   // offset 36, size 4
  c: f32,                    // offset 40, size 4
  eps0: f32,                 // offset 44, size 4
  electronMass: f32,         // offset 48, size 4
  nucleusSpring: f32,        // offset 52, size 4
  coreRepulsion: f32,        // offset 56, size 4
  coreRadius: f32,           // offset 60, size 4
  latticeMode: u32,          // offset 64, size 4
  boundary: u32,             // offset 68, size 4
  sourceOn: u32,             // offset 72, size 4
  switchOpen: u32,           // offset 76, size 4
  surroundingsT: f32,        // offset 80, size 4
  heatExchangeRate: f32,     // offset 84, size 4
  sourceVoltage: f32,        // offset 88, size 4
  pumpRate: u32,             // offset 92, size 4
  externalEx: f32,           // offset 96, size 4
  externalEy: f32,           // offset 100, size 4
  captureRadius: u32,        // offset 104, size 4
  counterCount: u32,         // offset 108, size 4
  minusCentroid: vec2<f32>,  // offset 112, size 8
  plusCentroid: vec2<f32>,   // offset 120, size 8
  minusSiteCount: u32,       // offset 128, size 4
  plusSiteCount: u32,        // offset 132, size 4
  _pad0: u32,                // offset 136, size 4 (flag word; bit0 usePinnedPhi, see packSimFlags)
  _pad1: u32,                // offset 140, size 4 -> total stride: 144 bytes
};

struct HoverParams {
  pos: vec2<f32>,            // offset 0, size 8
  cellI: u32,                // offset 8, size 4
  cellJ: u32,                // offset 12, size 4 -> total stride: 16 bytes
};

struct HoverResult {
  phi: f32,                  // offset 0, size 4
  eMag: f32,                 // offset 4, size 4
  cellI: u32,                // offset 8, size 4
  cellJ: u32,                // offset 12, size 4 -> total stride: 16 bytes
};

@group(0) @binding(0) var<uniform> params: SimParams;
@group(0) @binding(1) var<uniform> hoverParams: HoverParams;

@group(1) @binding(0) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(1) var<storage, read> fieldPhi: array<f32>;
@group(1) @binding(2) var<storage, read_write> hoverResult: HoverResult;

${WGSL_FIELD_SAMPLE}

fn samplePhi(p: vec2<f32>) -> f32 {
  let nx = params.nx;
  let ny = params.ny;
  let dx = params.dx;
  let u = p.x / dx;
  let v = p.y / dx;
  let i0 = clamp(i32(floor(u)), 0, i32(nx) - 1);
  let j0 = clamp(i32(floor(v)), 0, i32(ny) - 1);
  let fx = clamp(u - f32(i0), 0.0, 1.0);
  let fy = clamp(v - f32(j0), 0.0, 1.0);
  let stride = nx + 1u;
  let p00 = fieldPhi[u32(j0) * stride + u32(i0)];
  let p10 = fieldPhi[u32(j0) * stride + u32(i0 + 1)];
  let p01 = fieldPhi[u32(j0 + 1) * stride + u32(i0)];
  let p11 = fieldPhi[u32(j0 + 1) * stride + u32(i0 + 1)];
  return (1.0 - fx) * (1.0 - fy) * p00 +
         fx * (1.0 - fy) * p10 +
         (1.0 - fx) * fy * p01 +
         fx * fy * p11;
}

@compute @workgroup_size(1)
fn sampleHoverCell() {
  let p = hoverParams.pos;
  let result = HoverResult(
    samplePhi(p),
    length(sampleE(p)),
    hoverParams.cellI,
    hoverParams.cellJ,
  );
  hoverResult.phi = result.phi;
  hoverResult.eMag = result.eMag;
  hoverResult.cellI = result.cellI;
  hoverResult.cellJ = result.cellJ;
}
`;

interface HoverSlot {
  resultBuffer: GPUBuffer;
  stagingBuffer: GPUBuffer;
  state: 'free' | 'inFlight';
  dispatchSeq: number;
  pending: Promise<void> | null;
}

export class GpuHoverSampler {
  private readonly device: GPUDevice;
  private state: GpuState;
  private readonly group0Layout: GPUBindGroupLayout;
  private readonly group1Layout: GPUBindGroupLayout;
  private readonly pipeline: GPUComputePipeline;
  private readonly hoverParamsBuffer: GPUBuffer;
  private readonly hoverParamsArrayBuffer: ArrayBuffer;
  private readonly paramsF32: Float32Array;
  private readonly paramsU32: Uint32Array;
  private readonly slots: [HoverSlot, HoverSlot];
  private bindGroup0: GPUBindGroup;
  private bindGroup1: [GPUBindGroup, GPUBindGroup];
  private readonly onSampleReady?: () => void;
  private stateEpoch = 0;
  private dispatchCounter = 0;
  private sampleSeq = 0;
  private cached: HoverTelemetrySample | null = null;
  private pendingRetryCell: { i: number; j: number } | null = null;
  private destroyed = false;

  static async create(
    state: GpuState,
    onSampleReady?: () => void,
  ): Promise<GpuHoverSampler> {
    const device = state.device;
    const group0Layout = device.createBindGroupLayout({
      label: 'hoverGroup0Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
      ],
    });
    const group1Layout = device.createBindGroupLayout({
      label: 'hoverGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
      ],
    });
    const pipelineLayout = device.createPipelineLayout({
      label: 'hoverPipelineLayout',
      bindGroupLayouts: [group0Layout, group1Layout],
    });
    const shaderModule = device.createShaderModule({
      label: 'hoverTelemetryModule',
      code: WGSL_HOVER_TELEMETRY,
    });
    const pipeline = device.createComputePipeline({
      label: 'hoverTelemetryPipeline',
      layout: pipelineLayout,
      compute: { module: shaderModule, entryPoint: 'sampleHoverCell' },
    });
    const hoverParamsBuffer = device.createBuffer({
      label: 'hoverParams',
      size: 16,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });
    const makeSlot = (suffix: string): HoverSlot => ({
      resultBuffer: device.createBuffer({
        label: `hoverResult${suffix}`,
        size: 16,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC,
      }),
      stagingBuffer: device.createBuffer({
        label: `hoverStaging${suffix}`,
        size: 16,
        usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST,
      }),
      state: 'free',
      dispatchSeq: 0,
      pending: null,
    });
    const sampler = new GpuHoverSampler(
      device,
      state,
      group0Layout,
      group1Layout,
      pipeline,
      hoverParamsBuffer,
      [makeSlot('0'), makeSlot('1')],
      onSampleReady,
    );
    sampler.bindGroupsForState(state);
    return sampler;
  }

  private constructor(
    device: GPUDevice,
    state: GpuState,
    group0Layout: GPUBindGroupLayout,
    group1Layout: GPUBindGroupLayout,
    pipeline: GPUComputePipeline,
    hoverParamsBuffer: GPUBuffer,
    slots: [HoverSlot, HoverSlot],
    onSampleReady?: () => void,
  ) {
    this.device = device;
    this.state = state;
    this.group0Layout = group0Layout;
    this.group1Layout = group1Layout;
    this.pipeline = pipeline;
    this.hoverParamsBuffer = hoverParamsBuffer;
    this.slots = slots;
    this.onSampleReady = onSampleReady;
    this.hoverParamsArrayBuffer = new ArrayBuffer(16);
    this.paramsF32 = new Float32Array(this.hoverParamsArrayBuffer);
    this.paramsU32 = new Uint32Array(this.hoverParamsArrayBuffer);
    this.bindGroup0 = this.bindGroupForGroup0(state);
    this.bindGroup1 = [this.bindGroupForGroup1(state, 0), this.bindGroupForGroup1(state, 1)];
  }

  private bindGroupForGroup0(state: GpuState): GPUBindGroup {
    return this.device.createBindGroup({
      label: 'hoverGroup0',
      layout: this.group0Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.params } },
        { binding: 1, resource: { buffer: this.hoverParamsBuffer } },
      ],
    });
  }

  private bindGroupForGroup1(state: GpuState, slotIndex: number): GPUBindGroup {
    return this.device.createBindGroup({
      label: `hoverGroup1-${slotIndex}`,
      layout: this.group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.fieldEB } },
        { binding: 1, resource: { buffer: state.buffers.phi } },
        { binding: 2, resource: { buffer: this.slots[slotIndex]!.resultBuffer } },
      ],
    });
  }

  private bindGroupsForState(state: GpuState): void {
    this.bindGroup0 = this.bindGroupForGroup0(state);
    this.bindGroup1 = [
      this.bindGroupForGroup1(state, 0),
      this.bindGroupForGroup1(state, 1),
    ];
  }

  rebindState(state: GpuState): void {
    this.state = state;
    this.stateEpoch += 1;
    this.cached = null;
    this.pendingRetryCell = null;
    if (!this.destroyed) {
      this.bindGroupsForState(state);
    }
  }

  private matchingCached(i: number, j: number): HoverTelemetrySample | null {
    if (this.cached && this.cached.i === i && this.cached.j === j) {
      return this.cached;
    }
    return null;
  }

  poll(cell: { i: number; j: number } | null): HoverTelemetrySample | null {
    if (this.destroyed) {
      this.pendingRetryCell = null;
      return null;
    }
    if (!cell) {
      this.pendingRetryCell = null;
      return null;
    }
    const ci = cell.i;
    const cj = cell.j;
    const sceneW = this.state.params.sceneW;
    const sceneH = this.state.params.sceneH;
    if (
      !Number.isFinite(ci) ||
      !Number.isFinite(cj) ||
      ci < 0 ||
      cj < 0 ||
      ci >= sceneW ||
      cj >= sceneH
    ) {
      this.pendingRetryCell = null;
      return null;
    }
    const freeIndex = this.slots.findIndex((slot) => slot.state === 'free');
    if (freeIndex < 0) {
      this.pendingRetryCell = { i: ci, j: cj };
      return this.matchingCached(ci, cj);
    }
    this.pendingRetryCell = null;
    this.dispatchSlot(ci, cj, freeIndex);
    return this.matchingCached(ci, cj);
  }

  async flush(cell: { i: number; j: number }): Promise<HoverTelemetrySample | null> {
    if (this.destroyed || !cell) {
      return null;
    }
    await this.awaitSlots();
    const immediate = this.poll(cell);
    if (immediate) {
      return immediate;
    }
    await this.awaitSlots();
    const cached = this.getCached();
    if (cached && cached.i === cell.i && cached.j === cell.j) {
      return cached;
    }
    return null;
  }

  getCached(): HoverTelemetrySample | null {
    return this.destroyed ? null : this.cached;
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.stateEpoch += 1;
    this.cached = null;
    this.pendingRetryCell = null;
    for (const slot of this.slots) {
      slot.state = 'free';
      slot.pending = null;
    }
    this.hoverParamsBuffer.destroy();
    for (const slot of this.slots) {
      slot.resultBuffer.destroy();
      slot.stagingBuffer.destroy();
    }
  }

  private async awaitSlots(): Promise<void> {
    for (let guard = 0; guard < 8; guard++) {
      const active = this.slots.filter(
        (slot) => slot.state === 'inFlight' && slot.pending !== null,
      );
      if (active.length === 0) {
        return;
      }
      for (const slot of active) {
        const pending = slot.pending;
        if (pending) {
          try {
            await pending;
          } catch {
            // Slot failure handling already freed the slot without throwing.
          }
        }
      }
    }
  }

  private dispatchSlot(ci: number, cj: number, slotIndex: number): void {
    const slot = this.slots[slotIndex]!;
    if (slot.state !== 'free') return;
    slot.state = 'inFlight';
    slot.dispatchSeq += 1;
    const dispatchSeq = slot.dispatchSeq;
    const epoch = this.stateEpoch;
    this.dispatchCell(ci, cj, slotIndex);
    let pending: Promise<void>;
    try {
      pending = slot.stagingBuffer.mapAsync(GPUMapMode.READ).then(
        () => {
          this.completeSlot(slotIndex, dispatchSeq, epoch);
        },
        () => {
          this.failSlot(slotIndex, dispatchSeq, epoch);
        },
      );
    } catch {
      this.failSlot(slotIndex, dispatchSeq, epoch);
      return;
    }
    slot.pending = pending;
  }

  private dispatchCell(ci: number, cj: number, slotIndex: number): void {
    const slot = this.slots[slotIndex];
    if (slot && slot.state === 'inFlight') {
      this.paramsF32[0] = ci + 0.5;
      this.paramsF32[1] = cj + 0.5;
      this.paramsU32[2] = ci >>> 0;
      this.paramsU32[3] = cj >>> 0;
      this.device.queue.writeBuffer(
        this.hoverParamsBuffer,
        0,
        this.hoverParamsArrayBuffer,
      );
      const encoder = this.device.createCommandEncoder({
        label: 'GpuHoverSamplerEncoder',
      });
      const pass = encoder.beginComputePass({ label: 'GpuHoverSamplerCompute' });
      pass.setPipeline(this.pipeline);
      pass.setBindGroup(0, this.bindGroup0);
      pass.setBindGroup(1, this.bindGroup1[slotIndex]!);
      pass.dispatchWorkgroups(1);
      pass.end();
      encoder.copyBufferToBuffer(slot.resultBuffer, 0, slot.stagingBuffer, 0, 16);
      this.device.queue.submit([encoder.finish()]);
    }
  }

  private completeSlot(slotIndex: number, dispatchSeq: number, epoch: number): void {
    const slot = this.slots[slotIndex]!;
    if (slot.dispatchSeq !== dispatchSeq) {
      return;
    }
    if (this.destroyed || epoch !== this.stateEpoch) {
      try {
        slot.stagingBuffer.unmap();
      } catch {
        // Buffer may already be destroyed after destroy().
      }
      slot.state = 'free';
      slot.pending = null;
      return;
    }
    let phi = Number.NaN;
    let eMag = Number.NaN;
    let i = 0;
    let j = 0;
    try {
      const range = slot.stagingBuffer.getMappedRange();
      const f32 = new Float32Array(range.slice(0, 16));
      const u32 = new Uint32Array(range.slice(0, 16));
      phi = f32[0] ?? Number.NaN;
      eMag = f32[1] ?? Number.NaN;
      i = u32[2] ?? 0;
      j = u32[3] ?? 0;
      slot.stagingBuffer.unmap();
    } catch {
      try {
        slot.stagingBuffer.unmap();
      } catch {
        // Ignore unmap failure after a rejected map.
      }
    }
    slot.state = 'free';
    slot.pending = null;
    if (Number.isFinite(phi) && Number.isFinite(eMag)) {
      this.sampleSeq += 1;
      this.cached = { i, j, phi, eMag, seq: this.sampleSeq };
      this.onSampleReady?.();
    }
    this.maybeRetryPending();
  }

  private failSlot(slotIndex: number, dispatchSeq: number, epoch: number): void {
    const slot = this.slots[slotIndex]!;
    if (slot.dispatchSeq !== dispatchSeq) {
      return;
    }
    slot.state = 'free';
    slot.pending = null;
    if (this.destroyed || epoch !== this.stateEpoch) {
      return;
    }
    this.maybeRetryPending();
  }

  private maybeRetryPending(): void {
    if (this.destroyed) {
      this.pendingRetryCell = null;
      return;
    }
    const retry = this.pendingRetryCell;
    if (!retry) return;
    const freeIndex = this.slots.findIndex((slot) => slot.state === 'free');
    if (freeIndex < 0) return;
    const sceneW = this.state.params.sceneW;
    const sceneH = this.state.params.sceneH;
    if (
      retry.i < 0 ||
      retry.j < 0 ||
      retry.i >= sceneW ||
      retry.j >= sceneH
    ) {
      this.pendingRetryCell = null;
      return;
    }
    this.pendingRetryCell = null;
    this.dispatchSlot(retry.i, retry.j, freeIndex);
  }
}
