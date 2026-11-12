/**
 * @module src/webgpu/stages/thermostat.ts — Executes GPU compute passes for Newtonian nuclear Langevin thermalization, Dunkel–Hänggi relativistic electron Langevin thermalization, step counter advancement, and diagnostic probe reductions.
 * @scope Owns `WGSL_THERMOSTAT` (`thermostatNuclei`, `thermostatElectrons`, `finishStep`, `reduceDiagnostics`) and `ThermostatStage`.
 * @anti-scope Must never apply thermal kicks to dormant reservoir electrons (`bound == 2u`); must never share mutable RNG state across threads.
 * @invariants
 * - IF `params.heatExchangeRate <= 0.0` or `params.dt <= 0.0`, THEN THE stages/thermostat module SHALL exit `thermostatNuclei` and `thermostatElectrons` without modifying velocities.
 * - WHEN `thermostatElectrons` executes, THE stages/thermostat module SHALL integrate Dunkel–Hänggi relativistic momentum-space Ornstein-Uhlenbeck damping (`gammaEff = params.heatExchangeRate / gamma0`) and `gamma0`-weighted Fluctuation-Dissipation kicks (`u1 / sqrt(1 + |u1|^2 / c^2)`) on bound electrons (`bound == 1u`), and WHEN `paramDampedWall()` is true, SHALL also apply the same Maxwell–Jüttner Langevin update (`STREAM_THERMO_FREE`) to free electrons (`bound == 0u`).
 * - WHEN `encodeFinishStep` is dispatched, THE stages/thermostat module SHALL increment `stepState.step` by `1u` and execute `reduceDiagnostics` across 17 workgroups, evaluating `PROBE_TYPE_VOLTMETER` via `samplePhi(b) - samplePhi(a)` when `params.switchOpen == 0u` and (`abs(dPhi) > 1e-12` or `paramHasElectrodes()`) and via parallel `-\int E \cdot dl` reduction otherwise, reducing `PROBE_TYPE_AMMETER` via a 5-slice Gaussian-weighted (`[0.1, 0.2, 0.4, 0.2, 0.1]`, offsets `[-2, -1, 0, +1, +2]`) Eulerian `jx`/`jy` band integral over `fieldJ`, and in workgroup `16u` sampling 32 spatial `(phi, eTangential)` points along the primary voltmeter segment (or horizontal midline) into `probeResults[16..31]` (`7/8` total storage buffers).
 * @see ../../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 * @see ../../../docs/adr/0013-gaussian-spatial-band-averaging-for-ammeters.md
 * @see ../../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0, WGSL_FIELD_SAMPLE } from '../wgsl/common.js';
import { WGSL_RNG } from '../wgsl/rng.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_THERMOSTAT = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(1) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(2) var<storage, read_write> stepState: StepState;
@group(1) @binding(3) var<uniform> probeDefs: ProbeDefs;
@group(1) @binding(4) var<storage, read_write> probeResults: array<vec4<f32>, 32>;
@group(1) @binding(5) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(6) var<storage, read> fieldJ: array<f32>;
@group(1) @binding(7) var<storage, read> fieldPhi: array<f32>;

${WGSL_RNG}
${WGSL_FIELD_SAMPLE}

fn samplePhi(p: vec2<f32>) -> f32 {
  let nx = i32(params.nx);
  let ny = i32(params.ny);
  let dx = params.dx;
  let u = p.x / dx;
  let v = p.y / dx;

  var i0: i32 = 0;
  var i1: i32 = 0;
  var fx: f32 = 0.0;
  if (nx > 0) {
    i0 = clamp(i32(floor(u)), 0, nx - 1);
    i1 = i0 + 1;
    fx = clamp(u - f32(i0), 0.0, 1.0);
  }

  var j0: i32 = 0;
  var j1: i32 = 0;
  var fy: f32 = 0.0;
  if (ny > 0) {
    j0 = clamp(i32(floor(v)), 0, ny - 1);
    j1 = j0 + 1;
    fy = clamp(v - f32(j0), 0.0, 1.0);
  }

  let stride = u32(nx + 1);
  let p00 = fieldPhi[u32(j0) * stride + u32(i0)];
  let p10 = fieldPhi[u32(j0) * stride + u32(i1)];
  let p01 = fieldPhi[u32(j1) * stride + u32(i0)];
  let p11 = fieldPhi[u32(j1) * stride + u32(i1)];

  return (1.0 - fx) * (1.0 - fy) * p00 +
         fx * (1.0 - fy) * p10 +
         (1.0 - fx) * fy * p01 +
         fx * fy * p11;
}

fn sampleJx(x: f32, y: f32) -> f32 {
  let nx = i32(params.nx);
  let ny = i32(params.ny);
  let dx = params.dx;

  let ux = x / dx - 0.5;
  let vx = y / dx;

  var i0x: i32 = 0;
  var i1x: i32 = 0;
  var fx: f32 = 0.0;
  if (nx > 1) {
    i0x = clamp(i32(floor(ux)), 0, nx - 2);
    i1x = i0x + 1;
    fx = clamp(ux - f32(i0x), 0.0, 1.0);
  }

  var j0x: i32 = 0;
  var j1x: i32 = 0;
  var fyX: f32 = 0.0;
  if (ny > 0) {
    j0x = clamp(i32(floor(vx)), 0, ny - 1);
    j1x = j0x + 1;
    fyX = clamp(vx - f32(j0x), 0.0, 1.0);
  }

  let jx00 = fieldJ[u32(j0x * nx + i0x)];
  let jx10 = fieldJ[u32(j0x * nx + i1x)];
  let jx01 = fieldJ[u32(j1x * nx + i0x)];
  let jx11 = fieldJ[u32(j1x * nx + i1x)];

  return (1.0 - fx) * (1.0 - fyX) * jx00 +
         fx * (1.0 - fyX) * jx10 +
         (1.0 - fx) * fyX * jx01 +
         fx * fyX * jx11;
}

fn sampleJy(x: f32, y: f32) -> f32 {
  let nx = i32(params.nx);
  let ny = i32(params.ny);
  let dx = params.dx;

  let uy = x / dx;
  let vy = y / dx - 0.5;

  var i0y: i32 = 0;
  var i1y: i32 = 0;
  var fxY: f32 = 0.0;
  if (nx > 0) {
    i0y = clamp(i32(floor(uy)), 0, nx - 1);
    i1y = i0y + 1;
    fxY = clamp(uy - f32(i0y), 0.0, 1.0);
  }

  var j0y: i32 = 0;
  var j1y: i32 = 0;
  var fyY: f32 = 0.0;
  if (ny > 1) {
    j0y = clamp(i32(floor(vy)), 0, ny - 2);
    j1y = j0y + 1;
    fyY = clamp(vy - f32(j0y), 0.0, 1.0);
  }

  let baseEy = params.nx * (params.ny + 1u);
  let strideEy = params.nx + 1u;
  let jy00 = fieldJ[baseEy + u32(j0y) * strideEy + u32(i0y)];
  let jy10 = fieldJ[baseEy + u32(j0y) * strideEy + u32(i1y)];
  let jy01 = fieldJ[baseEy + u32(j1y) * strideEy + u32(i0y)];
  let jy11 = fieldJ[baseEy + u32(j1y) * strideEy + u32(i1y)];

  return (1.0 - fxY) * (1.0 - fyY) * jy00 +
         fxY * (1.0 - fyY) * jy10 +
         (1.0 - fxY) * fyY * jy01 +
         fxY * fyY * jy11;
}

@compute @workgroup_size(64)
fn thermostatNuclei(@builtin(global_invocation_id) id: vec3<u32>) {
  let k = id.x;
  if (k >= params.nucleusCount) {
    return;
  }
  if (params.heatExchangeRate <= 0.0 || params.dt <= 0.0) {
    return;
  }

  let gamma = params.heatExchangeRate;
  let dt = params.dt;
  let gDt = gamma * dt;
  let damping = select(exp(-gDt), 1.0 - gDt, gDt < 0.02);
  let factor = select((1.0 - damping * damping) * params.surroundingsT, 2.0 * gamma * params.surroundingsT * dt, gDt < 0.02);

  let mass = nuclei[k].mass;
  let noiseSigma = select(0.0, sqrt(factor / mass), factor > 0.0 && mass > 0.0);

  let r4 = rand4(STREAM_THERMO_NUCLEUS, k);
  let norm = normal2(r4.xy);

  var nuc = nuclei[k];
  nuc.vel = nuc.vel * damping + noiseSigma * norm;
  nuclei[k] = nuc;
}

@compute @workgroup_size(64)
fn thermostatElectrons(@builtin(global_invocation_id) id: vec3<u32>) {
  let i = id.x;
  if (i >= params.electronCount) {
    return;
  }
  if (params.heatExchangeRate <= 0.0 || params.dt <= 0.0) {
    return;
  }

  var e = electrons[i];
  if (e.bound == 2u) {
    return;
  }
  if (e.bound == 1u || (e.bound == 0u && paramDampedWall())) {
    let invC2 = 1.0 / (params.c * params.c);
    let gamma0 = 1.0 / sqrt(max(1e-7, 1.0 - dot(e.vel, e.vel) * invC2));
    let u0 = gamma0 * e.vel;
    let gammaEff = params.heatExchangeRate / gamma0;
    let dt = params.dt;
    let gDt = gammaEff * dt;
    let damping = select(exp(-gDt), 1.0 - gDt, gDt < 0.02);
    let factor = select((1.0 - damping * damping) * gamma0 * params.surroundingsT, 2.0 * params.heatExchangeRate * params.surroundingsT * dt, gDt < 0.02);

    let sigmaU = select(0.0, sqrt(factor / params.electronMass), factor > 0.0 && params.electronMass > 0.0);
    let boundScale = select(1.0, clamp((params.surroundingsT - 0.25) * 1.5 + 0.20, 0.20, 1.0), paramDampedWall());
    let sigma = select(sigmaU, sigmaU * boundScale, e.bound == 1u);

    let stream = select(STREAM_THERMO_FREE, STREAM_THERMO_BOUND, e.bound == 1u);
    let r4 = rand4(stream, i);
    let norm = normal2(r4.xy);

    let u1 = u0 * damping + sigma * norm;
    e.vel = u1 / sqrt(1.0 + dot(u1, u1) * invC2);
    electrons[i] = e;
  }
}

@compute @workgroup_size(1)
fn finishStep() {
  stepState.step = stepState.step + 1u;
}

const PROBE_TYPE_NONE: u32 = 0u;
const PROBE_TYPE_VOLTMETER: u32 = 1u;
const PROBE_TYPE_AMMETER: u32 = 2u;
const PROBE_TYPE_THERMOMETER: u32 = 3u;

var<workgroup> s_count: array<u32, 64>;
var<workgroup> s_vx: array<f32, 64>;
var<workgroup> s_vy: array<f32, 64>;
var<workgroup> s_var: array<f32, 64>;
var<workgroup> s_meanVx: f32;
var<workgroup> s_meanVy: f32;
var<workgroup> s_totalCount: u32;

@compute @workgroup_size(64)
fn reduceDiagnostics(
  @builtin(workgroup_id) wid: vec3<u32>,
  @builtin(local_invocation_id) lid: vec3<u32>
) {
  let probeIdx = wid.x;
  let tid = lid.x;

  if (probeIdx == 16u) {
    if (tid < 16u) {
      var ax = 0.15 * f32(params.sceneW);
      var ay = 0.5 * f32(params.sceneH);
      var bx = 0.85 * f32(params.sceneW);
      var by = 0.5 * f32(params.sceneH);
      for (var pIdx: u32 = 0u; pIdx < 16u; pIdx = pIdx + 1u) {
        let cand = probeDefs.probes[pIdx];
        if (cand.kind == PROBE_TYPE_VOLTMETER) {
          ax = cand.bounds.x;
          ay = cand.bounds.y;
          bx = cand.bounds.z;
          by = cand.bounds.w;
          break;
        }
      }
      let segVec = vec2<f32>(bx - ax, by - ay);
      let segLen = length(segVec);
      let unitDir = select(vec2<f32>(1.0, 0.0), segVec / segLen, segLen > 1e-6);

      let k0 = 2u * tid;
      let t0 = f32(k0) / 31.0;
      let p0 = vec2<f32>(ax + t0 * segVec.x, ay + t0 * segVec.y);
      let phi0 = samplePhi(p0);
      let eTang0 = dot(sampleE(p0), unitDir);

      let k1 = 2u * tid + 1u;
      let t1 = f32(k1) / 31.0;
      let p1 = vec2<f32>(ax + t1 * segVec.x, ay + t1 * segVec.y);
      let phi1 = samplePhi(p1);
      let eTang1 = dot(sampleE(p1), unitDir);

      probeResults[16u + tid] = vec4<f32>(phi0, eTang0, phi1, eTang1);
    }
    return;
  }

  if (probeIdx > 16u) {
    return;
  }
  let probe = probeDefs.probes[probeIdx];

  if (probe.kind == PROBE_TYPE_NONE) {
    if (tid == 0u) {
      probeResults[probeIdx] = vec4<f32>(0.0, 0.0, 0.0, 0.0);
    }
    return;
  }

  // --- VOLTMETER ---
  if (probe.kind == PROBE_TYPE_VOLTMETER) {
    let ax = probe.bounds.x;
    let ay = probe.bounds.y;
    let bx = probe.bounds.z;
    let by = probe.bounds.w;

    let samples = select(200u, probe.samples, probe.samples > 0u);
    if (params.switchOpen == 0u) {
      let dPhi = samplePhi(vec2<f32>(bx, by)) - samplePhi(vec2<f32>(ax, ay));
      if (abs(dPhi) > 1e-12 || paramHasElectrodes()) {
        if (tid == 0u) {
          let voltage = select(dPhi, 0.0, abs(dPhi) < 1e-12);
          probeResults[probeIdx] = vec4<f32>(voltage, f32(samples), 0.0, 0.0);
        }
        return;
      }
    }

    let dx = (bx - ax) / f32(samples);
    let dy = (by - ay) / f32(samples);

    var threadEdl: f32 = 0.0;
    for (var k = tid; k < samples; k += 64u) {
      let x = ax + (f32(k) + 0.5) * dx;
      let y = ay + (f32(k) + 0.5) * dy;
      let e = sampleE(vec2<f32>(x, y));
      threadEdl += e.x * dx + e.y * dy;
    }

    s_vx[tid] = threadEdl;
    workgroupBarrier();

    for (var stride: u32 = 32u; stride > 0u; stride >>= 1u) {
      if (tid < stride) {
        s_vx[tid] += s_vx[tid + stride];
      }
      workgroupBarrier();
    }

    if (tid == 0u) {
      let rawV = -s_vx[0];
      let voltage = select(rawV, 0.0, abs(rawV) < 1e-12);
      probeResults[probeIdx] = vec4<f32>(voltage, f32(samples), 0.0, 0.0);
    }
    return;
  }

  // --- AMMETER ---
  if (probe.kind == PROBE_TYPE_AMMETER) {
    var x0 = probe.bounds.x;
    var y0 = probe.bounds.y;
    var x1 = probe.bounds.z;
    var y1 = probe.bounds.w;

    if (x0 != x1 && y0 != y1) {
      if (abs(x1 - x0) >= abs(y1 - y0)) {
        y1 = y0;
      } else {
        x1 = x0;
      }
    }

    let isVertical = x0 == x1;
    let segLen = select(abs(x1 - x0), abs(y1 - y0), isVertical);
    if (segLen == 0.0) {
      if (tid == 0u) {
        probeResults[probeIdx] = vec4<f32>(0.0, 0.0, 0.0, 0.0);
      }
      return;
    }

    let autoSamples = max(8u, u32(ceil(2.0 * segLen)));
    let samples = select(autoSamples, probe.samples, probe.samples > 0u);
    let ds = segLen / f32(samples);
    let worldW = f32(params.sceneW);
    let worldH = f32(params.sceneH);
    let offsets = array<f32, 5>(-2.0, -1.0, 0.0, 1.0, 2.0);
    let weights = array<f32, 5>(0.1, 0.2, 0.4, 0.2, 0.1);

    var threadSum: f32 = 0.0;
    if (isVertical) {
      let sign = select(-1.0, 1.0, y1 >= y0);
      let yMin = min(y0, y1);
      for (var k = tid; k < samples; k += 64u) {
        let y = yMin + (f32(k) + 0.5) * ds;
        var sliceSum: f32 = 0.0;
        for (var s: u32 = 0u; s < 5u; s++) {
          let sx = clamp(x0 + offsets[s], 0.0, worldW);
          sliceSum += weights[s] * sampleJx(sx, y);
        }
        threadSum += sign * sliceSum * ds;
      }
    } else {
      let sign = select(1.0, -1.0, x1 >= x0);
      let xMin = min(x0, x1);
      for (var k = tid; k < samples; k += 64u) {
        let x = xMin + (f32(k) + 0.5) * ds;
        var sliceSum: f32 = 0.0;
        for (var s: u32 = 0u; s < 5u; s++) {
          let sy = clamp(y0 + offsets[s], 0.0, worldH);
          sliceSum += weights[s] * sampleJy(x, sy);
        }
        threadSum += sign * sliceSum * ds;
      }
    }

    s_vx[tid] = threadSum;
    workgroupBarrier();

    for (var stride: u32 = 32u; stride > 0u; stride >>= 1u) {
      if (tid < stride) {
        s_vx[tid] += s_vx[tid + stride];
      }
      workgroupBarrier();
    }

    if (tid == 0u) {
      let rawI = s_vx[0];
      let current = select(rawI, 0.0, abs(rawI) < 1e-12);
      probeResults[probeIdx] = vec4<f32>(current, f32(samples), 0.0, 0.0);
    }
    return;
  }

  // --- THERMOMETER ---
  if (probe.kind == PROBE_TYPE_THERMOMETER) {
    let x0 = min(probe.bounds.x, probe.bounds.z);
    let y0 = min(probe.bounds.y, probe.bounds.w);
    let x1 = max(probe.bounds.x, probe.bounds.z);
    let y1 = max(probe.bounds.y, probe.bounds.w);

    var threadCount: u32 = 0u;
    var threadSumVx: f32 = 0.0;
    var threadSumVy: f32 = 0.0;

    for (var i = tid; i < params.nucleusCount; i += 64u) {
      let n = nuclei[i];
      if (n.pos.x >= x0 && n.pos.x <= x1 && n.pos.y >= y0 && n.pos.y <= y1) {
        threadCount += 1u;
        threadSumVx += n.vel.x;
        threadSumVy += n.vel.y;
      }
    }

    s_count[tid] = threadCount;
    s_vx[tid] = threadSumVx;
    s_vy[tid] = threadSumVy;
    workgroupBarrier();

    for (var stride: u32 = 32u; stride > 0u; stride >>= 1u) {
      if (tid < stride) {
        s_count[tid] += s_count[tid + stride];
        s_vx[tid] += s_vx[tid + stride];
        s_vy[tid] += s_vy[tid + stride];
      }
      workgroupBarrier();
    }

    if (tid == 0u) {
      s_totalCount = s_count[0];
      if (s_totalCount > 1u) {
        s_meanVx = s_vx[0] / f32(s_totalCount);
        s_meanVy = s_vy[0] / f32(s_totalCount);
      } else {
        s_meanVx = 0.0;
        s_meanVy = 0.0;
      }
    }
    workgroupBarrier();

    let meanVx = s_meanVx;
    let meanVy = s_meanVy;

    var threadVar: f32 = 0.0;
    for (var i = tid; i < params.nucleusCount; i += 64u) {
      let n = nuclei[i];
      if (n.pos.x >= x0 && n.pos.x <= x1 && n.pos.y >= y0 && n.pos.y <= y1) {
        let dvx = n.vel.x - meanVx;
        let dvy = n.vel.y - meanVy;
        threadVar += n.mass * (dvx * dvx + dvy * dvy);
      }
    }

    s_var[tid] = threadVar;
    workgroupBarrier();

    for (var stride: u32 = 32u; stride > 0u; stride >>= 1u) {
      if (tid < stride) {
        s_var[tid] += s_var[tid + stride];
      }
      workgroupBarrier();
    }

    if (tid == 0u) {
      var temp: f32 = 0.0;
      let totalCount = s_totalCount;
      if (totalCount > 1u) {
        temp = s_var[0] / (2.0 * f32(totalCount - 1u));
      }
      probeResults[probeIdx] = vec4<f32>(temp, f32(totalCount), 0.0, 0.0);
    }
    return;
  }

  if (tid == 0u) {
    probeResults[probeIdx] = vec4<f32>(0.0, 0.0, 0.0, 0.0);
  }
}
`;

export class ThermostatStage {
  static async create(state: GpuState): Promise<ThermostatStage> {
    const device = state.device;

    const group1Layout = device.createBindGroupLayout({
      label: 'thermostatGroup1Layout',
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
          buffer: { type: 'uniform' },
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
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 7,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    const group1 = device.createBindGroup({
      label: 'thermostatGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.nuclei } },
        { binding: 1, resource: { buffer: state.buffers.electrons } },
        { binding: 2, resource: { buffer: state.buffers.stepState } },
        { binding: 3, resource: { buffer: state.buffers.probeDefs } },
        { binding: 4, resource: { buffer: state.buffers.probeResults } },
        { binding: 5, resource: { buffer: state.buffers.fieldEB } },
        { binding: 6, resource: { buffer: state.buffers.fieldJ } },
        { binding: 7, resource: { buffer: state.buffers.phi } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: 'thermostatPipelineLayout',
      bindGroupLayouts: [state.group0Layout, group1Layout],
    });

    const pipelines = await createComputePipelines(
      device,
      'thermostat',
      WGSL_THERMOSTAT,
      pipelineLayout,
      [
        'thermostatNuclei',
        'thermostatElectrons',
        'finishStep',
        'reduceDiagnostics',
      ],
    );

    return new ThermostatStage(
      state,
      group1,
      pipelines.thermostatNuclei,
      pipelines.thermostatElectrons,
      pipelines.finishStep,
      pipelines.reduceDiagnostics,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineNuclei: GPUComputePipeline;
  readonly pipelineElectrons: GPUComputePipeline;
  readonly pipelineFinishStep: GPUComputePipeline;
  readonly pipelineDiagnostics: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineNuclei: GPUComputePipeline,
    pipelineElectrons: GPUComputePipeline,
    pipelineFinishStep: GPUComputePipeline,
    pipelineDiagnostics: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineNuclei = pipelineNuclei;
    this.pipelineElectrons = pipelineElectrons;
    this.pipelineFinishStep = pipelineFinishStep;
    this.pipelineDiagnostics = pipelineDiagnostics;
  }

  encodeThermostat(pass: GPUComputePassEncoder): void {
    if (
      this.state.params.heatExchangeRate <= 0.0 ||
      this.state.params.dt <= 0.0
    ) {
      return;
    }

    const nucCount = this.state.params.nucleusCount;
    const nucWorkgroups = Math.ceil(nucCount / 64);
    if (nucWorkgroups > 0) {
      pass.setPipeline(this.pipelineNuclei);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(nucWorkgroups);
    }

    const elecCount = this.state.params.electronCount;
    const elecWorkgroups = Math.ceil(elecCount / 64);
    if (elecWorkgroups > 0) {
      pass.setPipeline(this.pipelineElectrons);
      pass.setBindGroup(0, this.state.group0);
      pass.setBindGroup(1, this.group1);
      pass.dispatchWorkgroups(elecWorkgroups);
    }
  }

  encodeDiagnostics(pass: GPUComputePassEncoder): void {
    pass.setPipeline(this.pipelineDiagnostics);
    pass.setBindGroup(0, this.state.group0);
    pass.setBindGroup(1, this.group1);
    pass.dispatchWorkgroups(17);
  }

  encodeFinishStep(pass: GPUComputePassEncoder): void {
    pass.setPipeline(this.pipelineFinishStep);
    pass.setBindGroup(0, this.state.group0);
    pass.setBindGroup(1, this.group1);
    pass.dispatchWorkgroups(1);
    this.encodeDiagnostics(pass);
  }
}
