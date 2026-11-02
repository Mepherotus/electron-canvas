/**
 * @module src/webgpu/stages/fields.ts — Evolves the 2D staggered Yee electromagnetic fields (`Ex`, `Ey`, `Bz`), Mur absorbing boundaries, outer magnetic sponge, and GPU 4-color 9-point Mehrstellen SOR potential relaxation.
 * @scope Owns `WGSL_FIELDS` (`halfB`, `murSnapshot`, `updateE`, `boundaryE`, `snapshotPhi`, `relaxPhiColor0`, `relaxPhiColor1`, `relaxPhiColor2`, `relaxPhiColor3`, `couplePhiToE`) and `FieldStage`.
 * @anti-scope Must never allocate auxiliary PML storage buffers; must never update adjacent or diagonal 9-point stencil nodes in the same compute dispatch (2-color Red-Black is forbidden for 9-point stencils); must never bind more than 8 storage buffers.
 * @invariants
 * - WHEN `encodeHalfB` is dispatched, THE stages/fields module SHALL advance `Bz` by `0.5 * dt` and apply the 4-cell outer perimeter quadratic sponge when `paramDampedWall()` and `params.boundary == 0u`.
 * - WHEN `encodeAdvanceE` is dispatched with `params.boundary == 0u` (absorbing), THE stages/fields module SHALL snapshot pre-step boundary tangential fields in `murSnapshot` before `updateE` and apply first-order Mur updates in `boundaryE`.
 * - WHILE `dirichletRelaxation` is enabled (`paramDirichletRelaxation()`), THE stages/fields module SHALL snapshot `phi` into `phiPrev`, execute `Math.max(6, Math.round(6 * maxSiteExtent / 70))` 4-color 9-point isotropic Mehrstellen SOR sweeps (`relaxPhiColor0`..`relaxPhiColor3`) followed by curl-preserving longitudinal field cleaning (`couplePhiToE`).
 * - WHEN `snapshotPhi` runs, THE stages/fields module SHALL copy `phiPrev = phi` BEFORE pinning electrode nodes; WHILE `usePinnedPhi` is set, electrode nodes SHALL be pinned to the host-provided `pinPhi` targets (binding 7) and interior nodes SHALL keep the GPU's own warm-started potential.
 * - WHILE the longitudinal replenishment in `couplePhiToE` exists, THE stages/fields module SHALL apply it only on conducting edges with `params.sourceOn != 0u && params.switchOpen == 0u` and `eDotG < g2 && jDotG >= 0`, scaled by `0.05`. This is a known CPU/GPU split (the CPU uses `0.15` and also requires `eDotG >= 0`) and a global switch gate, owned by ladder phases `PHYS-0`, `PHYS-1` and `PHYS-2` (docs/KNOWN-INCONSISTENCIES.md §2.3); it SHALL NOT be extended or tuned.
 * @see ../../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../../docs/adr/0011-mur-absorbing-boundary-conditions-with-perimeter-sponge.md
 * @see ../../../docs/adr/0019-isotropic-grid-operators-and-neutral-init.md
 * @see ../../../docs/KNOWN-INCONSISTENCIES.md
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0 } from '../wgsl/common.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_FIELDS = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> fieldEB: array<f32>;
@group(1) @binding(1) var<storage, read_write> fieldJ: array<f32>;
@group(1) @binding(2) var<storage, read_write> murPrev: array<f32>;
@group(1) @binding(3) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(4) var<storage, read> rho: array<f32>;
@group(1) @binding(5) var<storage, read_write> phi: array<f32>;
@group(1) @binding(6) var<storage, read_write> phiPrev: array<f32>;
@group(1) @binding(7) var<storage, read> pinPhi: array<f32>;

fn siteMatAt(i: i32, j: i32) -> i32 {
  if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
    return 0;
  }
  return sites[u32(j) * params.sceneW + u32(i)].x;
}

fn isElectrodeMat(m: i32) -> bool {
  return m == 6 || m == 7;
}

fn isConductingMat(m: i32) -> bool {
  return m != 3 && m != 4 && m != 5;
}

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

  let siteI = i32(floor((f32(i) + 0.5) * params.dx));
  let siteJ = i32(floor((f32(j) + 0.5) * params.dx));
  if (paramDampedWall() && isElectrodeMat(siteMatAt(siteI, siteJ))) {
    fieldEB[bzOffset + idx] = 0.0;
    return;
  }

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
    if (paramDampedWall()) {
      let mA = siteMatAt(i32(floor((f32(i) + 0.5) * params.dx)), i32(floor((f32(j) - 0.5) * params.dx)));
      let mB = siteMatAt(i32(floor((f32(i) + 0.5) * params.dx)), i32(floor((f32(j) + 0.5) * params.dx)));
      if (isElectrodeMat(mA) && mA == mB) {
        fieldEB[exIdx] = 0.0;
        return;
      }
    }
    let bzIdx = j * nx + i;
    let bzPrevIdx = (j - 1u) * nx + i;
    let dBz = fieldEB[bzOffset + bzIdx] - fieldEB[bzOffset + bzPrevIdx];
    fieldEB[exIdx] += c2DtOverDx * dBz - dtOverEps0 * fieldJ[exIdx];
  } else {
    let eyLinear = idx - numEx;
    let j = eyLinear / (nx - 1u);
    let i = (eyLinear % (nx - 1u)) + 1u;
    let eyIdx = j * (nx + 1u) + i;
    if (paramDampedWall()) {
      let mA = siteMatAt(i32(floor((f32(i) - 0.5) * params.dx)), i32(floor((f32(j) + 0.5) * params.dx)));
      let mB = siteMatAt(i32(floor((f32(i) + 0.5) * params.dx)), i32(floor((f32(j) + 0.5) * params.dx)));
      if (isElectrodeMat(mA) && mA == mB) {
        fieldEB[nEx + eyIdx] = 0.0;
        return;
      }
    }
    let bzIdx = j * nx + i;
    let bzLeftIdx = j * nx + (i - 1u);
    let dBz = fieldEB[bzOffset + bzIdx] - fieldEB[bzOffset + bzLeftIdx];
    fieldEB[nEx + eyIdx] += -c2DtOverDx * dBz - dtOverEps0 * fieldJ[nEx + eyIdx];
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

fn isElectrodeNode(i: u32, j: u32) -> i32 {
  let nx = params.nx;
  let ny = params.ny;
  var found: i32 = 0;
  for (var cj: i32 = i32(j) - 1; cj <= i32(j); cj = cj + 1) {
    if (cj < 0 || cj >= i32(ny)) {
      continue;
    }
    let siteJ = i32(floor((f32(cj) + 0.5) * params.dx));
    for (var ci: i32 = i32(i) - 1; ci <= i32(i); ci = ci + 1) {
      if (ci < 0 || ci >= i32(nx)) {
        continue;
      }
      let siteI = i32(floor((f32(ci) + 0.5) * params.dx));
      let m = siteMatAt(siteI, siteJ);
      if (m == 6) {
        return 6;
      }
      if (m == 7) {
        found = 7;
      }
    }
  }
  return found;
}

// Pins an electrode node to its Dirichlet target. With usePinnedPhi (bit 0 of
// the _pad0 flag word) the host-provided per-electrode potential in pinPhi is
// used (multi-electrode, AC, ramped, gate and flipped-polarity drives);
// otherwise the legacy symmetric +/-0.5 * sourceVoltage two-terminal drive.
fn pinElectrodeNode(idx: u32, m: i32) {
  if (params.sourceOn == 0u) {
    phi[idx] = 0.0;
  } else if (paramUsePinnedPhi()) {
    phi[idx] = pinPhi[idx];
  } else if (m == 6) {
    phi[idx] = 0.5 * params.sourceVoltage;
  } else if (m == 7) {
    phi[idx] = -0.5 * params.sourceVoltage;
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

  let m = isElectrodeNode(i, j);
  if (m > 0) {
    pinElectrodeNode(idx, m);
    return;
  }

  if (i == 0u || i == nx || j == 0u || j == ny) {
    phi[idx] = 0.0;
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

@compute @workgroup_size(64)
fn snapshotPhi(@builtin(global_invocation_id) id: vec3<u32>) {
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let stride = nx + 1u;
  let totalNodes = stride * (ny + 1u);
  if (idx >= totalNodes) {
    return;
  }
  phiPrev[idx] = phi[idx];

  let j = idx / stride;
  let i = idx % stride;
  let m = isElectrodeNode(i, j);
  if (m > 0) {
    // Pins are applied strictly AFTER phiPrev captured the previous step's
    // potential, so couplePhiToE sees the electrode voltage increment.
    pinElectrodeNode(idx, m);
    return;
  }
  if (i == 0u || i == nx || j == 0u || j == ny) {
    phi[idx] = 0.0;
  }
}

@compute @workgroup_size(64)
fn couplePhiToE(@builtin(global_invocation_id) id: vec3<u32>) {
  if (!paramDirichletRelaxation()) {
    return;
  }
  let idx = id.x;
  let nx = params.nx;
  let ny = params.ny;
  let stride = nx + 1u;
  let nEx = nx * (ny + 1u);
  let nEy = (nx + 1u) * ny;
  let total = nEx + nEy;
  if (idx >= total) {
    return;
  }

  if (idx < nEx) {
    let j = idx / nx;
    let i = idx % nx;
    if (j == 0u || j == ny) {
      return;
    }
    let e0 = isElectrodeNode(i, j);
    let e1 = isElectrodeNode(i + 1u, j);
    if (e0 > 0 && e0 == e1) {
      fieldEB[idx] = 0.0;
    } else {
      let rowPhi = j * stride;
      let gradNew = -(phi[rowPhi + i + 1u] - phi[rowPhi + i]) / params.dx;
      let gradOld = -(phiPrev[rowPhi + i + 1u] - phiPrev[rowPhi + i]) / params.dx;
      if (e0 > 0 || e1 > 0) {
        fieldEB[idx] = (1.0 - 0.55) * (fieldEB[idx] - gradOld) + gradNew;
      } else {
        var exVal = fieldEB[idx] + (gradNew - gradOld);
        let si = i32(floor((f32(i) + 0.5) * params.dx));
        let sj0 = i32(floor((f32(j) - 0.5) * params.dx));
        let sj1 = i32(floor((f32(j) + 0.5) * params.dx));
        let isCond = isConductingMat(siteMatAt(si, sj0)) && isConductingMat(siteMatAt(si, sj1));
        if (params.sourceOn != 0u && params.switchOpen == 0u && isCond) {
          let gx = gradNew;
          let g2 = gx * gx;
          let eDotG = exVal * gx;
          let jDotG = fieldJ[idx] * gx;
          if (g2 > 1e-6 && eDotG < g2 && jDotG >= 0.0) {
            // Only replenish forward DC Ampere drain along g; never overwrite opposing Faraday EMF
            let scale = 0.05 * (g2 - eDotG) / g2;
            exVal = exVal + scale * gx;
          }
        }
        fieldEB[idx] = exVal;
      }
    }
  } else {
    let eyIdx = idx - nEx;
    let j = eyIdx / (nx + 1u);
    let i = eyIdx % (nx + 1u);
    if (i == 0u || i == nx) {
      return;
    }
    let e0 = isElectrodeNode(i, j);
    let e1 = isElectrodeNode(i, j + 1u);
    if (e0 > 0 && e0 == e1) {
      fieldEB[nEx + eyIdx] = 0.0;
    } else {
      let rowPhi = j * stride;
      let rowPhiNext = (j + 1u) * stride;
      let gradNew = -(phi[rowPhiNext + i] - phi[rowPhi + i]) / params.dx;
      let gradOld = -(phiPrev[rowPhiNext + i] - phiPrev[rowPhi + i]) / params.dx;
      if (e0 > 0 || e1 > 0) {
        fieldEB[nEx + eyIdx] = (1.0 - 0.55) * (fieldEB[nEx + eyIdx] - gradOld) + gradNew;
      } else {
        var eyVal = fieldEB[nEx + eyIdx] + (gradNew - gradOld);
        let sj = i32(floor((f32(j) + 0.5) * params.dx));
        let si0 = i32(floor((f32(i) - 0.5) * params.dx));
        let si1 = i32(floor((f32(i) + 0.5) * params.dx));
        let isCond = isConductingMat(siteMatAt(si0, sj)) && isConductingMat(siteMatAt(si1, sj));
        if (params.sourceOn != 0u && params.switchOpen == 0u && isCond) {
          let gy = gradNew;
          let g2 = gy * gy;
          let eDotG = eyVal * gy;
          let jDotG = fieldJ[nEx + eyIdx] * gy;
          if (g2 > 1e-6 && eDotG < g2 && jDotG >= 0.0) {
            // Only replenish forward DC Ampere drain along g; never overwrite opposing Faraday EMF
            let scale = 0.05 * (g2 - eDotG) / g2;
            eyVal = eyVal + scale * gy;
          }
        }
        fieldEB[nEx + eyIdx] = eyVal;
      }
    }
  }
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
          buffer: { type: 'storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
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
        { binding: 3, resource: { buffer: state.buffers.sites } },
        { binding: 4, resource: { buffer: state.buffers.rho } },
        { binding: 5, resource: { buffer: state.buffers.phi } },
        { binding: 6, resource: { buffer: state.buffers.phiPrev } },
        { binding: 7, resource: { buffer: state.buffers.pinPhi } },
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
        'boundaryE',
        'snapshotPhi',
        'relaxPhiColor0',
        'relaxPhiColor1',
        'relaxPhiColor2',
        'relaxPhiColor3',
        'couplePhiToE',
      ],
    );

    return new FieldStage(
      state,
      group1,
      pipelines.halfB,
      pipelines.murSnapshot,
      pipelines.updateE,
      pipelines.boundaryE,
      pipelines.snapshotPhi,
      pipelines.relaxPhiColor0,
      pipelines.relaxPhiColor1,
      pipelines.relaxPhiColor2,
      pipelines.relaxPhiColor3,
      pipelines.couplePhiToE,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineHalfB: GPUComputePipeline;
  readonly pipelineMurSnapshot: GPUComputePipeline;
  readonly pipelineUpdateE: GPUComputePipeline;
  readonly pipelineBoundaryE: GPUComputePipeline;
  readonly pipelineSnapshotPhi: GPUComputePipeline;
  readonly pipelineRelaxPhiColor0: GPUComputePipeline;
  readonly pipelineRelaxPhiColor1: GPUComputePipeline;
  readonly pipelineRelaxPhiColor2: GPUComputePipeline;
  readonly pipelineRelaxPhiColor3: GPUComputePipeline;
  readonly pipelineCouplePhiToE: GPUComputePipeline;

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
    pipelineBoundaryE: GPUComputePipeline,
    pipelineSnapshotPhi: GPUComputePipeline,
    pipelineRelaxPhiColor0: GPUComputePipeline,
    pipelineRelaxPhiColor1: GPUComputePipeline,
    pipelineRelaxPhiColor2: GPUComputePipeline,
    pipelineRelaxPhiColor3: GPUComputePipeline,
    pipelineCouplePhiToE: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineHalfB = pipelineHalfB;
    this.pipelineMurSnapshot = pipelineMurSnapshot;
    this.pipelineUpdateE = pipelineUpdateE;
    this.pipelineBoundaryE = pipelineBoundaryE;
    this.pipelineSnapshotPhi = pipelineSnapshotPhi;
    this.pipelineRelaxPhiColor0 = pipelineRelaxPhiColor0;
    this.pipelineRelaxPhiColor1 = pipelineRelaxPhiColor1;
    this.pipelineRelaxPhiColor2 = pipelineRelaxPhiColor2;
    this.pipelineRelaxPhiColor3 = pipelineRelaxPhiColor3;
    this.pipelineCouplePhiToE = pipelineCouplePhiToE;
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

    // 3. boundaryE (conducting or first-order Mur)
    const boundaryCount = Math.max(nx, ny);
    const boundaryWorkgroups = Math.ceil(boundaryCount / 64);
    if (boundaryWorkgroups > 0) {
      pass.setPipeline(this.pipelineBoundaryE);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(boundaryWorkgroups);
    }

    // 4. 4-color 9-point Mehrstellen relaxPhiColor0..3 and couplePhiToE (dispatched only when dirichletRelaxation is enabled)
    if (this.state.params.dirichletRelaxation) {
      const stride = nx + 1;
      const totalNodes = stride * (ny + 1);
      const phiWorkgroups = Math.ceil(totalNodes / 64);
      if (phiWorkgroups > 0) {
        pass.setBindGroup(0, this.state.group0);
        pass.setBindGroup(1, this.group1);

        // Snapshot phi before sweeps for curl-preserving longitudinal coupling
        pass.setPipeline(this.pipelineSnapshotPhi);
        pass.dispatchWorkgroups(phiWorkgroups);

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

      const totalFields = this.state.layout.nEx + this.state.layout.nEy;
      const coupleWorkgroups = Math.ceil(totalFields / 64);
      if (coupleWorkgroups > 0) {
        pass.setPipeline(this.pipelineCouplePhiToE);
        pass.setBindGroup(0, this.state.group0);
        pass.setBindGroup(1, this.group1);
        pass.dispatchWorkgroups(coupleWorkgroups);
      }
    }
  }
}
