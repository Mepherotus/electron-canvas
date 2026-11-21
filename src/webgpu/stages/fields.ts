/**
 * @module src/webgpu/stages/fields.ts — Evolves the 2D staggered Yee electromagnetic fields (`Ex`, `Ey`, `Bz`), continuous multi-branch Thevenin electrode bridge closure (`solveTheveninDrive`, `applyBridgeDrive`), Mur absorbing boundaries, outer magnetic sponge, and diagnostic 4-color 9-point Mehrstellen potential relaxation.
 * @scope Owns `WGSL_FIELDS` (`halfB`, `murSnapshot`, `updateE`, `solveTheveninDrive`, `applyBridgeDrive`, `boundaryE`, `relaxPhiColor0`, `relaxPhiColor1`, `relaxPhiColor2`, `relaxPhiColor3`), `FIELDS_WGSL`, and `FieldStage`.
 * @anti-scope Must never allocate auxiliary PML storage buffers; must never update adjacent or diagonal 9-point stencil nodes in the same compute dispatch (2-color Red-Black is forbidden for 9-point stencils); must never bind more than 8 storage buffers; must never clamp interior `E` or `Bz` inside electrodes or couple `phi` back into `E`.
 * @invariants
 * - WHEN `encodeHalfB` is dispatched, THE stages/fields module SHALL advance `Bz` by `0.5 * dt` across all Yee cells and apply the 4-cell outer perimeter quadratic sponge when `paramDampedWall()` and `params.boundary == 0u`.
 * - WHEN `encodeAdvanceE` is dispatched, THE stages/fields module SHALL execute `murSnapshot` (when `params.boundary == 0u`), `updateE`, `solveTheveninDrive` and `applyBridgeDrive` (unconditionally whenever `state.driveBranchCount > 0`), `boundaryE`, and `relaxPhiColor0..3` (when `paramDirichletRelaxation()`).
 * - WHEN `solveTheveninDrive` evaluates a branch whose plus pad is an insulated Gate (`plusFlags & 2u`), THE stages/fields module SHALL drive `emf = vPlus` source-referenced to the first `ContactMinus` pad (`V_G = V_S + V_GS`) instead of `vPlus - vMinus`, so a +V_DS mid-rail offset never inverts a zero-bias channel.
 * - WHEN `solveTheveninDrive` and `applyBridgeDrive` execute, THE stages/fields module SHALL evaluate each pad's instantaneous target potential at `(stepState.step + 1) * dt` (using `electrodeState[p]` when `paramUsePinnedPhi()` and `0` when `sourceOn == 0`), integrate collocated `vBridge = -sum(g_b * E * dx^2)`, solve `iExt = M^{-1} dv` with `dv = 0` when `params.sourceOn == 0u && !paramUsePinnedPhi()` (open PSU relay) and `dv = emf - vBridge` otherwise (including passive `sourceOn == 1u, voltage == 0` short-circuit discharge), subtract `(dt / eps0) * J_ext` from `fieldEB`, and add `-dt * div_h(J_ext)` to both `rho[2 * nRho .. 3 * nRho)` and `rho[0 .. nRho)`.
 * - WHILE `dirichletRelaxation` is enabled (`paramDirichletRelaxation()`), THE stages/fields module SHALL relax read-only diagnostic `phi` against `rho[0 .. nRho)` using 4-color 9-point isotropic Mehrstellen sweeps with zero interior `nodeElectrodeId` pins, enforcing homogeneous Neumann mirror outer edges plus corner gauge `phi[0] = 0.0` when `params.boundary == 0u` and `phi = 0.0` outer edges when `params.boundary != 0u`.
 * @see ../../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../../docs/adr/0011-mur-absorbing-boundary-conditions-with-perimeter-sponge.md
 * @see ../../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 * @see ../../../docs/adr/0020-mobile-webgpu-baseline-ceilings.md
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0 } from '../wgsl/common.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_FIELDS = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> fieldEB: array<f32>;
@group(1) @binding(1) var<storage, read> fieldJ: array<f32>;
@group(1) @binding(2) var<storage, read_write> murPrev: array<f32>;
@group(1) @binding(3) var<storage, read_write> rho: array<f32>;
@group(1) @binding(4) var<storage, read_write> phi: array<f32>;
@group(1) @binding(5) var<storage, read> electrodeDrive: array<u32>;
@group(1) @binding(6) var<storage, read_write> electrodeState: array<f32>;
@group(1) @binding(7) var<storage, read> stepState: StepState;

@compute @workgroup_size(64)
fn halfB(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let nBz = nx * ny;
  if (idx >= nBz) {
    return;
  }

  let j = idx / nx;
  let i = idx % nx;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let bzOffset = nEx + nEy;

  let eyRow = j * (nx + 1u);
  let exRow = j * nx;
  let exNextRow = (j + 1u) * nx;

  let dEy = fieldEB[nEx + eyRow + i + 1u] - fieldEB[nEx + eyRow + i];
  let dEx = fieldEB[exNextRow + i] - fieldEB[exRow + i];
  let dtOverDx = (0.5 * params.dt) / params.dx;
  var bzVal = fieldEB[bzOffset + idx] - dtOverDx * (dEy - dEx);
  if (paramDampedWall() && params.boundary == 0u) {
    let distX = min(i, nx - 1u - i);
    let distY = min(j, ny - 1u - j);
    let distEdge = min(distX, distY);
    if (distEdge < 4u) {
      let s = f32(4u - distEdge) * 0.25;
      let halfDt = 0.5 * params.dt;
      bzVal = bzVal * max(0.0, 1.0 - 0.5 * s * s * halfDt);
    }
  }
  fieldEB[bzOffset + idx] = bzVal;
}

@compute @workgroup_size(64)
fn murSnapshot(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let nEx = nx * (ny + 1u);

  if (idx < ny) {
    let j = idx;
    let eyRow = j * (nx + 1u);
    murPrev[j] = fieldEB[nEx + eyRow];
    murPrev[ny + j] = fieldEB[nEx + eyRow + 1u];
    murPrev[2u * ny + j] = fieldEB[nEx + eyRow + nx];
    murPrev[3u * ny + j] = fieldEB[nEx + eyRow + nx - 1u];
  }

  if (idx < nx) {
    let i = idx;
    let exTopRow = ny * nx;
    let exTopInnerRow = (ny - 1u) * nx;
    let baseEx = 4u * ny;
    murPrev[baseEx + i] = fieldEB[i];
    murPrev[baseEx + nx + i] = fieldEB[nx + i];
    murPrev[baseEx + 2u * nx + i] = fieldEB[exTopRow + i];
    murPrev[baseEx + 3u * nx + i] = fieldEB[exTopInnerRow + i];
  }
}

@compute @workgroup_size(64)
fn updateE(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  if (nx < 2u && ny < 2u) {
    return;
  }

  let numEx = select(0u, nx * (ny - 1u), ny > 1u);
  let numEy = select(0u, (nx - 1u) * ny, nx > 1u);
  let total = numEx + numEy;
  if (idx >= total) {
    return;
  }

  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let bzOffset = nEx + nEy;
  let c2 = params.c * params.c;
  let c2DtOverDx = (c2 * params.dt) / params.dx;
  let dtOverEps0 = params.dt / params.eps0;

  if (idx < numEx) {
    let j = idx / nx + 1u;
    let i = idx % nx;
    let exIdx = j * nx + i;
    let bzIdx = j * nx + i;
    let bzPrevIdx = (j - 1u) * nx + i;
    let dBz = fieldEB[bzOffset + bzIdx] - fieldEB[bzOffset + bzPrevIdx];
    fieldEB[exIdx] += c2DtOverDx * dBz - dtOverEps0 * fieldJ[exIdx];
  } else {
    let eyLinear = idx - numEx;
    let j = eyLinear / (nx - 1u);
    let i = (eyLinear % (nx - 1u)) + 1u;
    let eyIdx = j * (nx + 1u) + i;
    let bzIdx = j * nx + i;
    let bzLeftIdx = j * nx + (i - 1u);
    let dBz = fieldEB[bzOffset + bzIdx] - fieldEB[bzOffset + bzLeftIdx];
    fieldEB[nEx + eyIdx] += -c2DtOverDx * dBz - dtOverEps0 * fieldJ[nEx + eyIdx];
  }
}

fn evalElectrodeTarget(p: u32, tNext: f32) -> f32 {
  if (params.sourceOn == 0u) {
    return 0.0;
  }
  let cfgBase = 8u + p * 8u;
  let modeCode = electrodeDrive[cfgBase];
  let flags = electrodeDrive[cfgBase + 1u];
  if ((flags & 1u) == 0u) {
    return 0.0;
  }
  if (paramUsePinnedPhi()) {
    return electrodeState[p];
  }
  let dcV = bitcast<f32>(electrodeDrive[cfgBase + 2u]);
  let acAmp = bitcast<f32>(electrodeDrive[cfgBase + 3u]);
  let freq = bitcast<f32>(electrodeDrive[cfgBase + 4u]);
  let phase = bitcast<f32>(electrodeDrive[cfgBase + 5u]);
  if (modeCode == 1u) {
    return dcV + acAmp * sin(6.283185307179586 * freq * tNext + phase);
  }
  return dcV;
}

var<workgroup> wgVBridge: array<f32, 64>;
var<workgroup> wgPadTargets: array<f32, 16>;
var<workgroup> wgUniformBranchCount: u32;

@compute @workgroup_size(64)
fn solveTheveninDrive(@builtin(local_invocation_index) tid: u32) {
  let padCount = min(electrodeDrive[0], 16u);
  if (tid == 0u) {
    wgUniformBranchCount = min(electrodeDrive[1], 8u);
  }
  let branchCount = workgroupUniformLoad(&wgUniformBranchCount);
  if (branchCount == 0u) {
    return;
  }
  let branchEdgeOffset = electrodeDrive[2];
  let tNext = f32(stepState.step + 1u) * params.dt;
  let dx2 = params.dx * params.dx;

  if (tid < 16u) {
    var vTarget: f32 = 0.0;
    if (tid < padCount) {
      vTarget = evalElectrodeTarget(tid, tNext);
      electrodeState[tid] = vTarget;
    }
    wgPadTargets[tid] = vTarget;
  }
  workgroupBarrier();

  var dv: array<f32, 8>;
  for (var b = 0u; b < 8u; b = b + 1u) {
    dv[b] = 0.0;
  }
  for (var b = 0u; b < branchCount; b = b + 1u) {
    let brBase = 136u + b * 16u;
    let edgeStart = electrodeDrive[brBase + 2u];
    let edgeCount = electrodeDrive[brBase + 3u];

    var vBridge: f32 = 0.0;
    for (var m = tid; m < edgeCount; m = m + 64u) {
      let pairWord = branchEdgeOffset + 2u * (edgeStart + m);
      let k = electrodeDrive[pairWord];
      let gVal = bitcast<f32>(electrodeDrive[pairWord + 1u]);
      vBridge -= gVal * fieldEB[k] * dx2;
    }
    wgVBridge[tid] = vBridge;
    workgroupBarrier();

    for (var s = 32u; s > 0u; s = s >> 1u) {
      if (tid < s) {
        wgVBridge[tid] = wgVBridge[tid] + wgVBridge[tid + s];
      }
      workgroupBarrier();
    }

    if (tid == 0u) {
      let plus = bitcast<i32>(electrodeDrive[brBase]);
      let minus = bitcast<i32>(electrodeDrive[brBase + 1u]);
      let plusFlags = select(0u, electrodeDrive[8u + u32(plus) * 8u + 1u], plus >= 0 && u32(plus) < padCount);
      let vPlus = select(0.0, wgPadTargets[u32(plus)], plus >= 0 && u32(plus) < padCount);
      let vMinus = select(0.0, wgPadTargets[u32(minus)], minus >= 0 && u32(minus) < padCount);
      let emf = select(vPlus - vMinus, vPlus, (plusFlags & 2u) != 0u && minus >= 0);
      let totalVBridge = wgVBridge[0];
      electrodeState[24u + b] = totalVBridge;
      dv[b] = select(emf - totalVBridge, 0.0, params.sourceOn == 0u && !paramUsePinnedPhi());
    }
    workgroupBarrier();
  }

  if (tid == 0u) {
    for (var a = 0u; a < branchCount; a = a + 1u) {
      let brBase = 136u + a * 16u;
      var iExt: f32 = 0.0;
      for (var b = 0u; b < branchCount; b = b + 1u) {
        let mInvVal = bitcast<f32>(electrodeDrive[brBase + 8u + b]);
        iExt = iExt + mInvVal * dv[b];
      }
      electrodeState[16u + a] = iExt;
    }
  }
}

@compute @workgroup_size(64)
fn applyBridgeDrive(@builtin(global_invocation_id) id: vec3<u32>) {
  let t = id.x;
  let uniqueEdgeCount = electrodeDrive[3];
  let uniqueEdgeDescOffset = electrodeDrive[4];
  let uniqueEdgeTermOffset = electrodeDrive[5];
  let uniqueNodeCount = electrodeDrive[6];
  let uniqueNodeDescOffset = electrodeDrive[7];
  let uniqueNodeTermOffset = uniqueNodeDescOffset + 3u * uniqueNodeCount;

  if (t < uniqueEdgeCount) {
    let descWord = uniqueEdgeDescOffset + 3u * t;
    let idx = electrodeDrive[descWord];
    let termStart = electrodeDrive[descWord + 1u];
    let termCount = electrodeDrive[descWord + 2u];
    var jExt: f32 = 0.0;
    for (var k = 0u; k < termCount; k = k + 1u) {
      let termWord = uniqueEdgeTermOffset + 2u * (termStart + k);
      let branchIdx = electrodeDrive[termWord];
      let gVal = bitcast<f32>(electrodeDrive[termWord + 1u]);
      jExt = jExt + electrodeState[16u + branchIdx] * gVal;
    }
    let dtOverEps0 = params.dt / params.eps0;
    fieldEB[idx] -= dtOverEps0 * jExt;
  }

  if (t < uniqueNodeCount) {
    let descWord = uniqueNodeDescOffset + 3u * t;
    let idx = electrodeDrive[descWord];
    let termStart = electrodeDrive[descWord + 1u];
    let termCount = electrodeDrive[descWord + 2u];
    var delta: f32 = 0.0;
    for (var k = 0u; k < termCount; k = k + 1u) {
      let termWord = uniqueNodeTermOffset + 2u * (termStart + k);
      let branchIdx = electrodeDrive[termWord];
      let negDivG = bitcast<f32>(electrodeDrive[termWord + 1u]);
      delta = delta + (params.dt * electrodeState[16u + branchIdx]) * negDivG;
    }
    let nRho = (params.nx + 1u) * (params.ny + 1u);
    rho[2u * nRho + idx] += delta;
    rho[idx] += delta;
  }
}

@compute @workgroup_size(64)
fn boundaryE(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let nEx = nx * (ny + 1u);

  if (idx < ny) {
    let j = idx;
    let eyRow = j * (nx + 1u);
    if (params.boundary == 1u) {
      fieldEB[nEx + eyRow] = 0.0;
      fieldEB[nEx + eyRow + nx] = 0.0;
    } else {
      let prevLeft = murPrev[j];
      let prevLeftInner = murPrev[ny + j];
      let prevRight = murPrev[2u * ny + j];
      let prevRightInner = murPrev[3u * ny + j];
      let coef = (params.c * params.dt - params.dx) / (params.c * params.dt + params.dx);
      fieldEB[nEx + eyRow] =
        prevLeftInner + coef * (fieldEB[nEx + eyRow + 1u] - prevLeft);
      fieldEB[nEx + eyRow + nx] =
        prevRightInner + coef * (fieldEB[nEx + eyRow + nx - 1u] - prevRight);
    }
  }

  if (idx < nx) {
    let i = idx;
    let exTopRow = ny * nx;
    if (params.boundary == 1u) {
      fieldEB[i] = 0.0;
      fieldEB[exTopRow + i] = 0.0;
    } else {
      let baseEx = 4u * ny;
      let prevBottom = murPrev[baseEx + i];
      let prevBottomInner = murPrev[baseEx + nx + i];
      let prevTop = murPrev[baseEx + 2u * nx + i];
      let prevTopInner = murPrev[baseEx + 3u * nx + i];
      let coef = (params.c * params.dt - params.dx) / (params.c * params.dt + params.dx);
      fieldEB[i] =
        prevBottomInner + coef * (fieldEB[nx + i] - prevBottom);
      fieldEB[exTopRow + i] =
        prevTopInner + coef * (fieldEB[(ny - 1u) * nx + i] - prevTop);
    }
  }
}

fn relaxPhiColor(idx: u32, targetColor: u32) {
  let nx = params.nx;
  let ny = params.ny;
  let stride = nx + 1u;
  let totalNodes = stride * (ny + 1u);
  if (idx >= totalNodes) {
    return;
  }

  let j = idx / stride;
  let i = idx % stride;
  let color = (i & 1u) | ((j & 1u) << 1u);
  if (color != targetColor) {
    return;
  }

  if (i == 0u || i == nx || j == 0u || j == ny) {
    if (params.boundary != 0u || nx < 2u || ny < 2u) {
      phi[idx] = 0.0;
      return;
    }
    if (idx == 0u) {
      phi[0] = 0.0;
    } else if (i == 0u && j == ny) {
      phi[idx] = phi[(ny - 1u) * stride + 1u];
    } else if (i == nx && j == 0u) {
      phi[idx] = phi[stride + (nx - 1u)];
    } else if (i == nx && j == ny) {
      phi[idx] = phi[(ny - 1u) * stride + (nx - 1u)];
    } else if (i == 0u) {
      phi[idx] = phi[j * stride + 1u];
    } else if (i == nx) {
      phi[idx] = phi[j * stride + (nx - 1u)];
    } else if (j == 0u) {
      phi[idx] = phi[stride + i];
    } else {
      phi[idx] = phi[(ny - 1u) * stride + i];
    }
    return;
  }

  let niE = u32(clamp(i32(i) + 1, 0, i32(nx)));
  let niW = u32(clamp(i32(i) - 1, 0, i32(nx)));
  let njN = u32(clamp(i32(j) + 1, 0, i32(ny)));
  let njS = u32(clamp(i32(j) - 1, 0, i32(ny)));

  let row = j * stride;
  let rowN = njN * stride;
  let rowS = njS * stride;

  let pE = phi[row + niE];
  let pW = phi[row + niW];
  let pN = phi[rowN + i];
  let pS = phi[rowS + i];
  let pNE = phi[rowN + niE];
  let pNW = phi[rowN + niW];
  let pSE = phi[rowS + niE];
  let pSW = phi[rowS + niW];

  let dx2OverEps0 = (params.dx * params.dx) / params.eps0;
  phi[idx] = (4.0 * (pN + pS + pE + pW) + (pNE + pNW + pSE + pSW) + 6.0 * dx2OverEps0 * rho[idx]) / 20.0;
}

@compute @workgroup_size(64)
fn relaxPhiColor0(@builtin(global_invocation_id) id: vec3<u32>) {
  relaxPhiColor(id.x, 0u);
}

@compute @workgroup_size(64)
fn relaxPhiColor1(@builtin(global_invocation_id) id: vec3<u32>) {
  relaxPhiColor(id.x, 1u);
}

@compute @workgroup_size(64)
fn relaxPhiColor2(@builtin(global_invocation_id) id: vec3<u32>) {
  relaxPhiColor(id.x, 2u);
}

@compute @workgroup_size(64)
fn relaxPhiColor3(@builtin(global_invocation_id) id: vec3<u32>) {
  relaxPhiColor(id.x, 3u);
}
`;

export const FIELDS_WGSL = WGSL_FIELDS;

export class FieldStage {
  static async create(state: GpuState): Promise<FieldStage> {
    const device = state.device;

    const group1Layout = device.createBindGroupLayout({
      label: 'fieldGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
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
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 6,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 7,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    const group1 = device.createBindGroup({
      label: 'fieldGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.fieldEB } },
        { binding: 1, resource: { buffer: state.buffers.fieldJ } },
        { binding: 2, resource: { buffer: state.buffers.murPrev } },
        { binding: 3, resource: { buffer: state.buffers.rho } },
        { binding: 4, resource: { buffer: state.buffers.phi } },
        { binding: 5, resource: { buffer: state.buffers.electrodeDrive } },
        { binding: 6, resource: { buffer: state.buffers.electrodeState } },
        { binding: 7, resource: { buffer: state.buffers.stepState } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: 'fieldPipelineLayout',
      bindGroupLayouts: [state.group0Layout, group1Layout],
    });

    const pipelines = await createComputePipelines(
      device,
      'fields',
      WGSL_FIELDS,
      pipelineLayout,
      [
        'halfB',
        'murSnapshot',
        'updateE',
        'solveTheveninDrive',
        'applyBridgeDrive',
        'boundaryE',
        'relaxPhiColor0',
        'relaxPhiColor1',
        'relaxPhiColor2',
        'relaxPhiColor3',
      ],
    );

    return new FieldStage(
      state,
      group1,
      pipelines.halfB,
      pipelines.murSnapshot,
      pipelines.updateE,
      pipelines.solveTheveninDrive,
      pipelines.applyBridgeDrive,
      pipelines.boundaryE,
      pipelines.relaxPhiColor0,
      pipelines.relaxPhiColor1,
      pipelines.relaxPhiColor2,
      pipelines.relaxPhiColor3,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineHalfB: GPUComputePipeline;
  readonly pipelineMurSnapshot: GPUComputePipeline;
  readonly pipelineUpdateE: GPUComputePipeline;
  readonly pipelineSolveTheveninDrive: GPUComputePipeline;
  readonly pipelineApplyBridgeDrive: GPUComputePipeline;
  readonly pipelineBoundaryE: GPUComputePipeline;
  readonly pipelineRelaxPhiColor0: GPUComputePipeline;
  readonly pipelineRelaxPhiColor1: GPUComputePipeline;
  readonly pipelineRelaxPhiColor2: GPUComputePipeline;
  readonly pipelineRelaxPhiColor3: GPUComputePipeline;

  get pipelineRelaxPhi(): GPUComputePipeline {
    return this.pipelineRelaxPhiColor0;
  }

  get pipelineRelaxPhiRed(): GPUComputePipeline {
    return this.pipelineRelaxPhiColor0;
  }

  get pipelineRelaxPhiBlack(): GPUComputePipeline {
    return this.pipelineRelaxPhiColor1;
  }

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineHalfB: GPUComputePipeline,
    pipelineMurSnapshot: GPUComputePipeline,
    pipelineUpdateE: GPUComputePipeline,
    pipelineSolveTheveninDrive: GPUComputePipeline,
    pipelineApplyBridgeDrive: GPUComputePipeline,
    pipelineBoundaryE: GPUComputePipeline,
    pipelineRelaxPhiColor0: GPUComputePipeline,
    pipelineRelaxPhiColor1: GPUComputePipeline,
    pipelineRelaxPhiColor2: GPUComputePipeline,
    pipelineRelaxPhiColor3: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineHalfB = pipelineHalfB;
    this.pipelineMurSnapshot = pipelineMurSnapshot;
    this.pipelineUpdateE = pipelineUpdateE;
    this.pipelineSolveTheveninDrive = pipelineSolveTheveninDrive;
    this.pipelineApplyBridgeDrive = pipelineApplyBridgeDrive;
    this.pipelineBoundaryE = pipelineBoundaryE;
    this.pipelineRelaxPhiColor0 = pipelineRelaxPhiColor0;
    this.pipelineRelaxPhiColor1 = pipelineRelaxPhiColor1;
    this.pipelineRelaxPhiColor2 = pipelineRelaxPhiColor2;
    this.pipelineRelaxPhiColor3 = pipelineRelaxPhiColor3;
  }

  encodeHalfB(pass: GPUComputePassEncoder): void {
    const workgroups = Math.ceil(this.state.layout.nBz / 64);
    if (workgroups > 0) {
      pass.setPipeline(this.pipelineHalfB);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(workgroups);
    }
  }

  encodeAdvanceE(pass: GPUComputePassEncoder): void {
    // 1. murSnapshot (dispatched only when boundary == 0, i.e. absorbing)
    if (this.state.params.boundary === 0) {
      const murCount = Math.max(this.state.layout.nx, this.state.layout.ny);
      const murWorkgroups = Math.ceil(murCount / 64);
      if (murWorkgroups > 0) {
        pass.setPipeline(this.pipelineMurSnapshot);
        pass.setBindGroup(0, this.state.group0);
        pass.setBindGroup(1, this.group1);
        pass.dispatchWorkgroups(murWorkgroups);
      }
    }

    // 2. updateE (interior Ex and Ey)
    const nx = this.state.layout.nx;
    const ny = this.state.layout.ny;
    const numEx = ny > 1 ? nx * (ny - 1) : 0;
    const numEy = nx > 1 ? (nx - 1) * ny : 0;
    const totalInterior = numEx + numEy;
    if (totalInterior > 0) {
      pass.setPipeline(this.pipelineUpdateE);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(Math.ceil(totalInterior / 64));
    }

    // 3. Continuous multi-branch Thevenin bridge drive across all regimes whenever electrodes exist
    if (this.state.driveBranchCount > 0) {
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.setPipeline(this.pipelineSolveTheveninDrive);
      pass.dispatchWorkgroups(1);

      const maxBridgeWork = Math.max(
        this.state.uniqueEdgeCount,
        this.state.uniqueNodeCount,
      );
      const bridgeWorkgroups = Math.ceil(maxBridgeWork / 64);
      if (bridgeWorkgroups > 0) {
        pass.setPipeline(this.pipelineApplyBridgeDrive);
        pass.dispatchWorkgroups(bridgeWorkgroups);
      }
    }

    // 4. boundaryE (conducting or first-order Mur)
    const boundaryCount = Math.max(nx, ny);
    const boundaryWorkgroups = Math.ceil(boundaryCount / 64);
    if (boundaryWorkgroups > 0) {
      pass.setPipeline(this.pipelineBoundaryE);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(boundaryWorkgroups);
    }

    // 5. Read-only diagnostic 4-color 9-point Mehrstellen relaxPhiColor0..3
    if (this.state.params.dirichletRelaxation) {
      const stride = nx + 1;
      const totalNodes = stride * (ny + 1);
      const phiWorkgroups = Math.ceil(totalNodes / 64);
      if (phiWorkgroups > 0) {
        pass.setBindGroup(0, this.state.group0);
        pass.setBindGroup(1, this.group1);

        const maxSiteExtent = Math.max(nx, ny) * (this.state.params.dx || 0.5);
        const sweeps = Math.max(6, Math.round((6 * maxSiteExtent) / 70));
        for (let r = 0; r < sweeps; r++) {
          pass.setPipeline(this.pipelineRelaxPhiColor1);
          pass.dispatchWorkgroups(phiWorkgroups);

          pass.setPipeline(this.pipelineRelaxPhiColor2);
          pass.dispatchWorkgroups(phiWorkgroups);

          pass.setPipeline(this.pipelineRelaxPhiColor0);
          pass.dispatchWorkgroups(phiWorkgroups);

          pass.setPipeline(this.pipelineRelaxPhiColor3);
          pass.dispatchWorkgroups(phiWorkgroups);
        }
      }
    }
  }
}
