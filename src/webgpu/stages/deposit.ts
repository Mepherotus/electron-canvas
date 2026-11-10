/**
 * @module src/webgpu/stages/deposit.ts — Executes exact fixed-point charge-conserving Cloud-in-Cell, Esirkepov current, and free-electron density deposition on the GPU.
 * @scope Owns `WGSL_DEPOSIT` (`depositParticles`, `depositConvert`, `depositFreeOnly`, `convertFreeOnly`) and `DepositStage` (including `encodeFreeRefresh`).
 * @anti-scope Must never use non-atomic floating-point writes during parallel particle deposition; must never omit `DEPOSIT_SNAP` position snapping before evaluating Esirkepov shape products; must never divide the `rho[nRho .. 2 * nRho)` free-electron weight slice by `dx^2`.
 * @invariants
 * - THE stages/deposit module SHALL convert particle coordinates to field-node units via exact integer multiplication (`pos * f32(max(2, i32(round(1.0 / params.dx))))`), snap to `1 / DEPOSIT_SNAP` (`1/256` cell), and scale weights by `CHARGE_SCALE` (`131072.0`) into `atomic<i32>` accumulators so discrete charge continuity and single-particle free-weight cancellation hold identically across threads.
 * - WHEN `depositParticles` processes a free electron (`bound == 0u`), THE stages/deposit module SHALL also accumulate its positive snapped CIC weights (`round(w * CHARGE_SCALE)`) into the free region `accum[nJ + nRho .. nJ + 2 * nRho)`.
 * - WHEN `paramRibbonTransfer()` is enabled and an electron's single-step displacement satisfies `dx^2 + dy^2 > 2.25`, THE stages/deposit module SHALL decompose the current across 16 horizontal ribbons (`M = 16`) matching `depositRibbonTransfer`.
 * - WHEN `depositConvert` completes, THE stages/deposit module SHALL divide fixed-point integer totals into `fieldJ` (`Jx`, `Jy`), `rho[0 .. nRho)` (`f32(accRho) / (CHARGE_SCALE * dx * dx)`), and raw `rho[nRho .. 2 * nRho)` (`f32(accF) / CHARGE_SCALE`) while zeroing `accum`, and `depositFreeOnly` / `convertFreeOnly` SHALL refresh only the free region on demand without modifying `fieldJ` or `rho[0 .. nRho)`.
 * @see ../../../docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md
 * @see ../../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../../docs/adr/0007-fixed-point-atomic-accumulation-in-wgsl.md
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0 } from '../wgsl/common.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_DEPOSIT = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read> nuclei: array<Nucleus>;
@group(1) @binding(2) var<storage, read_write> accum: array<atomic<i32>>;
@group(1) @binding(3) var<storage, read_write> fieldJ: array<f32>;
@group(1) @binding(4) var<storage, read_write> rho: array<f32>;

fn shape1D(u: f32, i: i32) -> f32 {
  let d = abs(u - f32(i));
  if (d < 1.0) {
    return 1.0 - d;
  }
  return 0.0;
}

fn ribbonCharge(q: f32, sx: f32, sy: f32, m: i32, M: i32) -> i32 {
  let total = i32(round(q * sx * sy * CHARGE_SCALE));
  if (M <= 1) {
    return total;
  }
  return ((m + 1) * total) / M - (m * total) / M;
}

fn depositLinearPath(
  ua: f32,
  va: f32,
  ub: f32,
  vb: f32,
  q: f32,
  m: i32,
  M: i32,
  dx: f32,
  nx: u32,
  ny: u32,
  nEx: u32,
) {
  let du = abs(ub - ua);
  let dv = abs(vb - va);
  let isSegment = (du >= 0.49 || dv >= 0.49);
  var n: u32 = 1u;
  if (isSegment) {
    let dist = length(vec2<f32>((ub - ua) * dx, (vb - va) * dx));
    n = min(1000u, max(1u, u32(ceil(dist / (0.49 * dx)))));
  }

  let qSub = q / f32(M);
  var curU = ua;
  var curV = va;

  for (var step = 0u; step < n; step = step + 1u) {
    var nextU: f32;
    var nextV: f32;
    if (step + 1u == n) {
      nextU = ub;
      nextV = vb;
    } else {
      let t = f32(step + 1u) / f32(n);
      nextU = round((ua + t * (ub - ua)) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
      nextV = round((va + t * (vb - va)) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
    }

    let iMin = min(i32(floor(curU)), i32(floor(nextU)));
    let iMax = max(i32(floor(curU)), i32(floor(nextU))) + 1;
    let jMin = min(i32(floor(curV)), i32(floor(nextV)));
    let jMax = max(i32(floor(curV)), i32(floor(nextV))) + 1;

    let countX = u32(iMax - iMin + 1);
    let countY = u32(jMax - jMin + 1);

    var s0x: array<f32, 3>;
    var s1x: array<f32, 3>;
    for (var kx = 0u; kx < countX; kx = kx + 1u) {
      let i = iMin + i32(kx);
      s0x[kx] = shape1D(curU, i);
      s1x[kx] = shape1D(nextU, i);
    }

    var s0y: array<f32, 3>;
    var s1y: array<f32, 3>;
    for (var ky = 0u; ky < countY; ky = ky + 1u) {
      let j = jMin + i32(ky);
      s0y[ky] = shape1D(curV, j);
      s1y[ky] = shape1D(nextV, j);
    }

    var Wx: array<i32, 9>;
    var Wy: array<i32, 9>;

    for (var ky = 0u; ky < countY; ky = ky + 1u) {
      for (var kx = 0u; kx < countX; kx = kx + 1u) {
        let wx = i32(round(qSub * (s1x[kx] - s0x[kx]) * 0.5 * (s0y[ky] + s1y[ky]) * CHARGE_SCALE));
        let d = ribbonCharge(q, s1x[kx], s1y[ky], m, M) - ribbonCharge(q, s0x[kx], s0y[ky], m, M);
        let wy = d - wx;
        let cellIdx = ky * 3u + kx;
        Wx[cellIdx] = wx;
        Wy[cellIdx] = wy;
      }
    }

    for (var ky = 0u; ky < countY; ky = ky + 1u) {
      let j = jMin + i32(ky);
      if (j >= 0 && j <= i32(ny)) {
        var cur: i32 = 0;
        for (var kx = 0u; kx < countX; kx = kx + 1u) {
          let i = iMin + i32(kx);
          cur -= Wx[ky * 3u + kx];
          if (i >= 0 && i < i32(nx)) {
            let idx = u32(j) * nx + u32(i);
            atomicAdd(&accum[idx], cur);
          }
        }
      }
    }

    for (var kx = 0u; kx < countX; kx = kx + 1u) {
      let i = iMin + i32(kx);
      if (i >= 0 && i <= i32(nx)) {
        var cur: i32 = 0;
        for (var ky = 0u; ky < countY; ky = ky + 1u) {
          let j = jMin + i32(ky);
          cur -= Wy[ky * 3u + kx];
          if (j >= 0 && j < i32(ny)) {
            let idx = nEx + u32(j) * (nx + 1u) + u32(i);
            atomicAdd(&accum[idx], cur);
          }
        }
      }
    }

    curU = nextU;
    curV = nextV;
  }
}

@compute @workgroup_size(64)
fn depositParticles(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = id.x;
  let totalParticles = params.electronCount + params.nucleusCount;
  if (p >= totalParticles) {
    return;
  }

  var q: f32;
  var p0: vec2<f32>;
  var p1: vec2<f32>;
  var isFree = false;

  if (p < params.electronCount) {
    let e = electrons[p];
    if (e.bound == 2u) {
      return;
    }
    isFree = e.bound == 0u;
    q = -1.0;
    p0 = e.oldPos;
    p1 = e.pos;
  } else {
    let nIdx = p - params.electronCount;
    let nuc = nuclei[nIdx];
    q = nuc.charge;
    p0 = nuc.oldPos;
    p1 = nuc.pos;
  }

  if (q == 0.0) {
    return;
  }

  let dx = params.dx;
  let kN = max(2, i32(round(1.0 / dx)));
  let fk = f32(kN);
  let nx = params.nx;
  let ny = params.ny;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let rhoBase = nEx + nEy;

  // Snap old and new positions in field-cell units via exact integer multiply
  let u0 = round((p0.x * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let v0 = round((p0.y * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let u1 = round((p1.x * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let v1 = round((p1.y * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;

  let moveSq = dot(p1 - p0, p1 - p0);
  if (p < params.electronCount && paramRibbonTransfer() && moveSq > 2.25) {
    let hasContacts = params.minusSiteCount > 0u && params.plusSiteCount > 0u;
    let yc = select(0.5 * (p0.y + p1.y), 0.5 * (params.minusCentroid.y + params.plusCentroid.y), hasContacts);
    let sceneH = f32(params.sceneH);
    let yMin = clamp(min(yc - 4.0, min(p0.y, p1.y)), 0.5, sceneH - 0.5);
    let yMax = clamp(max(yc + 4.0, max(p0.y, p1.y)), 0.5, sceneH - 0.5);
    let M: i32 = 16;
    for (var m: i32 = 0; m < M; m = m + 1) {
      let ym = yMin + ((f32(m) + 0.5) / 16.0) * (yMax - yMin);
      let vm = round((ym * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
      depositLinearPath(u0, v0, u0, vm, q, m, M, dx, nx, ny, nEx);
      depositLinearPath(u0, vm, u1, vm, q, m, M, dx, nx, ny, nEx);
      depositLinearPath(u1, vm, u1, v1, q, m, M, dx, nx, ny, nEx);
    }
  } else {
    depositLinearPath(u0, v0, u1, v1, q, 0, 1, dx, nx, ny, nEx);
  }

  // 2. Charge deposition onto rho at final snapped position (u1, v1)
  let i0 = i32(floor(u1));
  let j0 = i32(floor(v1));
  let fx = u1 - f32(i0);
  let fy = v1 - f32(j0);

  let w00 = i32(round(q * (1.0 - fx) * (1.0 - fy) * CHARGE_SCALE));
  let w10 = i32(round(q * fx * (1.0 - fy) * CHARGE_SCALE));
  let w01 = i32(round(q * (1.0 - fx) * fy * CHARGE_SCALE));
  let w11 = i32(round(q * fx * fy * CHARGE_SCALE));

  if (i0 >= 0 && i0 <= i32(nx) && j0 >= 0 && j0 <= i32(ny)) {
    let idx = rhoBase + u32(j0) * (nx + 1u) + u32(i0);
    atomicAdd(&accum[idx], w00);
  }
  if (i0 + 1 >= 0 && i0 + 1 <= i32(nx) && j0 >= 0 && j0 <= i32(ny)) {
    let idx = rhoBase + u32(j0) * (nx + 1u) + u32(i0 + 1);
    atomicAdd(&accum[idx], w10);
  }
  if (i0 >= 0 && i0 <= i32(nx) && j0 + 1 >= 0 && j0 + 1 <= i32(ny)) {
    let idx = rhoBase + u32(j0 + 1) * (nx + 1u) + u32(i0);
    atomicAdd(&accum[idx], w01);
  }
  if (i0 + 1 >= 0 && i0 + 1 <= i32(nx) && j0 + 1 >= 0 && j0 + 1 <= i32(ny)) {
    let idx = rhoBase + u32(j0 + 1) * (nx + 1u) + u32(i0 + 1);
    atomicAdd(&accum[idx], w11);
  }
  if (isFree) {
    depositFreeWeights(u1, v1, rhoBase + (nx + 1u) * (ny + 1u), nx, ny);
  }
}

fn depositFreeWeights(u1: f32, v1: f32, freeBase: u32, nx: u32, ny: u32) {
  let i0 = i32(floor(u1));
  let j0 = i32(floor(v1));
  let fx = u1 - f32(i0);
  let fy = v1 - f32(j0);
  var ws = array<i32, 4>(
    i32(round((1.0 - fx) * (1.0 - fy) * CHARGE_SCALE)),
    i32(round(fx * (1.0 - fy) * CHARGE_SCALE)),
    i32(round((1.0 - fx) * fy * CHARGE_SCALE)),
    i32(round(fx * fy * CHARGE_SCALE))
  );
  for (var k = 0; k < 4; k = k + 1) {
    let ii = i0 + (k & 1);
    let jj = j0 + (k >> 1u);
    if (ii >= 0 && ii <= i32(nx) && jj >= 0 && jj <= i32(ny)) {
      atomicAdd(&accum[freeBase + u32(jj) * (nx + 1u) + u32(ii)], ws[k]);
    }
  }
}

@compute @workgroup_size(64)
fn depositFreeOnly(@builtin(global_invocation_id) id: vec3<u32>) {
  let p = id.x;
  if (p >= params.electronCount) {
    return;
  }
  let e = electrons[p];
  if (e.bound != 0u) {
    return;
  }
  let nx = params.nx;
  let ny = params.ny;
  let kN = max(2, i32(round(1.0 / params.dx)));
  let fk = f32(kN);
  let nJ = nx * (ny + 1u) + (nx + 1u) * ny;
  let u1 = round((e.pos.x * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let v1 = round((e.pos.y * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  depositFreeWeights(u1, v1, nJ + (nx + 1u) * (ny + 1u), nx, ny);
}

@compute @workgroup_size(64)
fn convertFreeOnly(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let nRho = (nx + 1u) * (ny + 1u);
  let nJ = nx * (ny + 1u) + (nx + 1u) * ny;
  if (idx < nRho) {
    let a = atomicLoad(&accum[nJ + nRho + idx]);
    rho[nRho + idx] = f32(a) / CHARGE_SCALE;
    atomicStore(&accum[nJ + nRho + idx], 0);
  }
}

@compute @workgroup_size(64)
fn depositConvert(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let nRho = (nx + 1u) * (ny + 1u);
  let nJ = nEx + nEy;

  if (idx < nJ) {
    let accJ = atomicLoad(&accum[idx]);
    fieldJ[idx] = f32(accJ) / (CHARGE_SCALE * params.dx * params.dt);
    atomicStore(&accum[idx], 0);
  }

  if (idx < nRho) {
    let accRho = atomicLoad(&accum[nJ + idx]);
    rho[idx] = f32(accRho) / (CHARGE_SCALE * params.dx * params.dx);
    atomicStore(&accum[nJ + idx], 0);
    let accF = atomicLoad(&accum[nJ + nRho + idx]);
    rho[nRho + idx] = f32(accF) / CHARGE_SCALE;
    atomicStore(&accum[nJ + nRho + idx], 0);
  }
}
`;

export class DepositStage {
  static async create(state: GpuState): Promise<DepositStage> {
    const device = state.device;

    const group1Layout = device.createBindGroupLayout({
      label: 'depositGroup1Layout',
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
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
      ],
    });

    const group1 = device.createBindGroup({
      label: 'depositGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.accum } },
        { binding: 3, resource: { buffer: state.buffers.fieldJ } },
        { binding: 4, resource: { buffer: state.buffers.rho } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: 'depositPipelineLayout',
      bindGroupLayouts: [state.group0Layout, group1Layout],
    });

    const pipelines = await createComputePipelines(
      device,
      'deposit',
      WGSL_DEPOSIT,
      pipelineLayout,
      ['depositParticles', 'depositConvert', 'depositFreeOnly', 'convertFreeOnly'],
    );

    return new DepositStage(
      state,
      group1,
      pipelines.depositParticles,
      pipelines.depositConvert,
      pipelines.depositFreeOnly,
      pipelines.convertFreeOnly,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineParticles: GPUComputePipeline;
  readonly pipelineConvert: GPUComputePipeline;
  readonly pipelineFree: GPUComputePipeline;
  readonly pipelineFreeConvert: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineParticles: GPUComputePipeline,
    pipelineConvert: GPUComputePipeline,
    pipelineFree: GPUComputePipeline,
    pipelineFreeConvert: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineParticles = pipelineParticles;
    this.pipelineConvert = pipelineConvert;
    this.pipelineFree = pipelineFree;
    this.pipelineFreeConvert = pipelineFreeConvert;
  }

  encodeFreeRefresh(pass: GPUComputePassEncoder): void {
    const ne = this.state.params.electronCount;
    if (ne > 0) {
      pass.setPipeline(this.pipelineFree);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(Math.ceil(ne / 64));
    }
    const nRho = this.state.layout.nRho;
    if (nRho > 0) {
      pass.setPipeline(this.pipelineFreeConvert);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(Math.ceil(nRho / 64));
    }
  }

  encodeParticles(pass: GPUComputePassEncoder): void {
    const totalParticles =
      this.state.params.electronCount + this.state.params.nucleusCount;
    const workgroups = Math.ceil(totalParticles / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineParticles);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeConvert(pass: GPUComputePassEncoder): void {
    const nJ = this.state.layout.nEx + this.state.layout.nEy;
    const nRho = this.state.layout.nRho;
    const maxElements = Math.max(nJ, nRho);
    const workgroups = Math.ceil(maxElements / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineConvert);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encode(pass: GPUComputePassEncoder): void {
    this.encodeParticles(pass);
    this.encodeConvert(pass);
  }
}
