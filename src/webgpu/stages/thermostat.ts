/**
 * @module src/webgpu/stages/thermostat.ts — Executes GPU compute passes for Langevin thermalization of nuclei, bound electrons, and free electrons, plus step counter advancement.
 * @scope Owns `WGSL_THERMOSTAT` (`thermostatNuclei`, `thermostatElectrons`, `finishStep`) and `ThermostatStage`.
 * @anti-scope Must never apply thermal kicks to dormant reservoir electrons (`bound == 2u`); must never share mutable RNG state across threads.
 * @invariants
 * - IF `params.heatExchangeRate <= 0.0` or `params.dt <= 0.0`, THEN THE stages/thermostat module SHALL exit `thermostatNuclei` and `thermostatElectrons` without modifying velocities.
 * - WHEN `thermostatElectrons` executes, THE stages/thermostat module SHALL apply thermal damping/kicks strictly to bound electrons (`bound == 1u`). Free electrons (`bound == 0u`) are never damped.
 * - WHEN `encodeFinishStep` is dispatched on workgroup count `1`, THE stages/thermostat module SHALL increment `stepState.stepCount` by `1u`.
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0 } from '../wgsl/common.js';
import { WGSL_RNG } from '../wgsl/rng.js';
import { createComputePipelines } from '../compile.js';

const WGSL_THERMOSTAT = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> nuclei: array<Nucleus>;
@group(1) @binding(1) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(2) var<storage, read_write> stepState: StepState;

${WGSL_RNG}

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
  if (e.bound == 1u) {
    let gamma = params.heatExchangeRate;
    let dt = params.dt;
    let gDt = gamma * dt;
    let damping = select(exp(-gDt), 1.0 - gDt, gDt < 0.02);
    let factor = select((1.0 - damping * damping) * params.surroundingsT, 2.0 * gamma * params.surroundingsT * dt, gDt < 0.02);

    let noiseSigmaE = select(0.0, sqrt(factor / params.electronMass), factor > 0.0 && params.electronMass > 0.0);

    let r4 = rand4(STREAM_THERMO_BOUND, i);
    let norm = normal2(r4.xy);

    e.vel = e.vel * damping + noiseSigmaE * norm;
    electrons[i] = e;
  }
}

@compute @workgroup_size(1)
fn finishStep() {
  stepState.step = stepState.step + 1u;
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
      ],
    });

    const group1 = device.createBindGroup({
      label: 'thermostatGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.nuclei } },
        { binding: 1, resource: { buffer: state.buffers.electrons } },
        { binding: 2, resource: { buffer: state.buffers.stepState } },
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
      ['thermostatNuclei', 'thermostatElectrons', 'finishStep'],
    );

    return new ThermostatStage(
      state,
      group1,
      pipelines.thermostatNuclei,
      pipelines.thermostatElectrons,
      pipelines.finishStep,
    );
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipelineNuclei: GPUComputePipeline;
  readonly pipelineElectrons: GPUComputePipeline;
  readonly pipelineFinishStep: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipelineNuclei: GPUComputePipeline,
    pipelineElectrons: GPUComputePipeline,
    pipelineFinishStep: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipelineNuclei = pipelineNuclei;
    this.pipelineElectrons = pipelineElectrons;
    this.pipelineFinishStep = pipelineFinishStep;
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

  encodeFinishStep(pass: GPUComputePassEncoder): void {
    pass.setPipeline(this.pipelineFinishStep);
    pass.setBindGroup(0, this.state.group0);
    pass.setBindGroup(1, this.group1);
    pass.dispatchWorkgroups(1);
  }
}
