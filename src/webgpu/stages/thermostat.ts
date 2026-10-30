/**
 * @module src/webgpu/stages/thermostat.ts — Executes GPU compute passes for Ornstein-Uhlenbeck (Langevin) thermalization of nuclei, bound electrons, and conduction electrons, plus step counter advancement and diagnostic probe reductions.
 * @scope Owns `WGSL_THERMOSTAT` (`thermostatNuclei`, `thermostatElectrons`, `finishStep`, `reduceDiagnostics`) and `ThermostatStage`.
 * @anti-scope Must never apply thermal kicks to dormant reservoir electrons (`bound == 2u`); must never share mutable RNG state across threads.
 * @invariants
 * - IF `params.heatExchangeRate <= 0.0` or `params.dt <= 0.0`, THEN THE stages/thermostat module SHALL exit `thermostatNuclei` and `thermostatElectrons` without modifying velocities.
 * - WHEN `thermostatElectrons` executes, THE stages/thermostat module SHALL apply Ornstein-Uhlenbeck damping and Fluctuation-Dissipation thermal kicks to bound electrons (`bound == 1u`), and WHEN `paramDampedWall()` is true, SHALL also apply Ornstein-Uhlenbeck damping and thermal kicks (`STREAM_THERMO_FREE`) to free electrons (`bound == 0u`).
 * - WHEN `encodeFinishStep` is dispatched, THE stages/thermostat module SHALL increment `stepState.step` by `1u` and execute `reduceDiagnostics`.
 * @see ../../../docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0, WGSL_FIELD_SAMPLE } from '../wgsl/common.js';
import { WGSL_RNG } from '../wgsl/rng.js';
import { createComputePipelines } from '../compile.js';

const WGSL_THERMOSTAT = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(1) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(2) var<storage, read_write> stepState: StepState;
@group(1) @binding(3) var<uniform> probeDefs: ProbeDefs;
@group(1) @binding(4) var<storage, read_write> probeResults: array<vec4<f32>, 16>;
@group(1) @binding(5) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(6) var<storage, read_write> counterAcc: array<atomic<i32>>;

${WGSL_RNG}
${WGSL_FIELD_SAMPLE}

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
    let gamma = params.heatExchangeRate;
    let dt = params.dt;
    let gDt = gamma * dt;
    let damping = select(exp(-gDt), 1.0 - gDt, gDt < 0.02);
    let factor = select((1.0 - damping * damping) * params.surroundingsT, 2.0 * gamma * params.surroundingsT * dt, gDt < 0.02);

    let noiseSigmaE = select(0.0, sqrt(factor / params.electronMass), factor > 0.0 && params.electronMass > 0.0);

    let stream = select(STREAM_THERMO_FREE, STREAM_THERMO_BOUND, e.bound == 1u);
    let r4 = rand4(stream, i);
    let norm = normal2(r4.xy);

    e.vel = e.vel * damping + noiseSigmaE * norm;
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
  if (probeIdx >= 16u) {
    return;
  }
  let tid = lid.x;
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
    if (tid == 0u) {
      let cIdx = probe.counterIdx;
      var countVal: f32 = 0.0;
      if (cIdx < 8u) {
        countVal = f32(atomicLoad(&counterAcc[cIdx]));
      }
      probeResults[probeIdx] = vec4<f32>(countVal, 0.0, 0.0, 0.0);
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
          buffer: { type: 'storage' },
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
        { binding: 6, resource: { buffer: state.buffers.counterAcc } },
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
    pass.dispatchWorkgroups(16);
  }

  encodeFinishStep(pass: GPUComputePassEncoder): void {
    pass.setPipeline(this.pipelineFinishStep);
    pass.setBindGroup(0, this.state.group0);
    pass.setBindGroup(1, this.group1);
    pass.dispatchWorkgroups(1);
    this.encodeDiagnostics(pass);
  }
}
