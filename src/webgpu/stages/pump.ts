/**
 * @module src/webgpu/stages/pump.ts — Executes single-workgroup parallel tree reduction and non-stalling electron pump transfers between contact terminals on the GPU.
 * @scope Owns `WGSL_PUMP` (`pumpStep` with `@workgroup_size(64)` and shared memory reduction arrays `wgPot`, `wgCount`, `wgExtra`) and `PumpStage`.
 * @anti-scope Must never exceed 16 KB of `var<workgroup>` shared memory; must never dispatch more than 1 workgroup (`dispatchWorkgroups(1)`) so workgroup barriers synchronize across the entire pump state.
 * @invariants
 * - THE stages/pump module SHALL execute `pumpStep` on a single workgroup of 64 threads using 768 bytes of `var<workgroup>` memory (well below the 16 KB mobile ceiling).
 * - WHILE `params.coreRadius > 0.3001` in forward bias, THE stages/pump module SHALL measure terminal voltage via parallel contact electron counting `qAccum / cEff` and transfer candidates into conductor-adjacent contact sites.
 * - WHEN `params.sourceOn == 0u`, THE stages/pump module SHALL reset `stepState.hasSmoothed = 0u` and perform zero electron transfers.
 * @see ../../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 */

import type { GpuState } from '../state.js';
import {
  WGSL_STRUCTS,
  WGSL_GROUP0,
  WGSL_SITES,
  WGSL_FIELD_SAMPLE,
} from '../wgsl/common.js';
import { WGSL_RNG } from '../wgsl/rng.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_PUMP = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read> sites: array<vec2<i32>>;
@group(1) @binding(2) var<storage, read> fieldEB: array<f32>;
@group(1) @binding(3) var<storage, read> minusSites: array<vec2<u32>>;
@group(1) @binding(4) var<storage, read_write> stepState: StepState;

${WGSL_SITES}
${WGSL_FIELD_SAMPLE}
${WGSL_RNG}

const MATERIAL_CONTACT_PLUS: i32 = 6;
const MATERIAL_CONTACT_MINUS: i32 = 7;

fn isSiteInSlice(sx: u32, sy: u32, offset: u32, count: u32) -> bool {
  for (var k = 0u; k < count; k = k + 1u) {
    let s = minusSites[offset + k];
    if (s.x == sx && s.y == sy) {
      return true;
    }
  }
  return false;
}

var<workgroup> wgSum: array<f32, 64>;
var<workgroup> wgCounts: array<u32, 64>;
var<workgroup> wgDestCounts: array<u32, 64>;

@compute @workgroup_size(64)
fn pump(@builtin(local_invocation_id) local_id: vec3<u32>) {
  let tid = local_id.x;

  // 1. Measure V_meas = phi(+) - phi(-) = -integral E . dl
  let dx = (params.plusCentroid.x - params.minusCentroid.x) / 200.0;
  let dy = (params.plusCentroid.y - params.minusCentroid.y) / 200.0;

  var threadSum: f32 = 0.0;
  for (var k = tid; k < 200u; k = k + 64u) {
    let pos = params.minusCentroid + (f32(k) + 0.5) * vec2<f32>(dx, dy);
    let e = sampleE(pos);
    threadSum = threadSum + (e.x * dx + e.y * dy);
  }
  wgSum[tid] = threadSum;
  workgroupBarrier();

  // Fixed-order tree reduction
  for (var s = 32u; s > 0u; s = s >> 1u) {
    if (tid < s) {
      wgSum[tid] = wgSum[tid] + wgSum[tid + s];
    }
    workgroupBarrier();
  }

  let vMeas = -wgSum[0];

  let isPsu = params.coreRadius > 0.3001;
  let forward = select(params.sourceVoltage >= 0.0, true, params._pad0 == 1u);
  let sourceMat = select(MATERIAL_CONTACT_MINUS, MATERIAL_CONTACT_PLUS, forward);
  let destMat = select(MATERIAL_CONTACT_PLUS, MATERIAL_CONTACT_MINUS, forward);
  let sinkOffset = select(0u, params.minusSiteCount, forward);
  let sinkCount = select(params.minusSiteCount, params.plusSiteCount, forward);
  let destOffset = select(params.minusSiteCount, 0u, forward);
  let destCount = select(params.plusSiteCount, params.minusSiteCount, forward);

  // 2. Count total candidates (free electrons inside sourceMat sites) and destFree
  var localCount: u32 = 0u;
  var localDestCount: u32 = 0u;
  for (var i = tid; i < params.electronCount; i = i + 64u) {
    if (electrons[i].bound == 0u) {
      let p = electrons[i].pos;
      let sx = i32(floor(p.x));
      let sy = i32(floor(p.y));
      let mat = siteAt(sx, sy).x;
      if (isPsu) {
        if (mat == MATERIAL_CONTACT_PLUS || mat == MATERIAL_CONTACT_MINUS) {
          if (isSiteInSlice(u32(sx), u32(sy), sinkOffset, sinkCount)) {
            localCount = localCount + 1u;
          } else if (isSiteInSlice(u32(sx), u32(sy), destOffset, destCount)) {
            localDestCount = localDestCount + 1u;
          }
        }
      } else {
        if (mat == sourceMat) {
          localCount = localCount + 1u;
        } else if (mat == destMat) {
          localDestCount = localDestCount + 1u;
        }
      }
    }
  }
  wgCounts[tid] = localCount;
  wgDestCounts[tid] = localDestCount;
  workgroupBarrier();

  for (var s = 32u; s > 0u; s = s >> 1u) {
    if (tid < s) {
      wgCounts[tid] = wgCounts[tid] + wgCounts[tid + s];
      wgDestCounts[tid] = wgDestCounts[tid] + wgDestCounts[tid + s];
    }
    workgroupBarrier();
  }

  let totalCandidates = wgCounts[0];
  let totalDestFree = wgDestCounts[0];

  // 3. Thread 0 evaluates regulation and performs candidate transfer
  if (tid == 0u) {
    let effectiveTarget = abs(params.sourceVoltage);
    if (params.sourceOn == 0u) {
      stepState.hasSmoothed = 0u;
    } else if (params.minusSiteCount > 0u && params.plusSiteCount > 0u && params.pumpRate > 0u && effectiveTarget >= 1e-9) {
      let qAccum = 0.5 * ((f32(totalDestFree) - f32(destCount)) - (f32(totalCandidates) - f32(sinkCount)));
      let cEff = max(1.0, 0.5 * f32(destCount + sinkCount) / 18.0);
      let vEval = select(vMeas, qAccum / cEff, isPsu);

      stepState.lastVMeas = vEval;

      if (stepState.hasSmoothed == 0u) {
        stepState.smoothedVoltage = vEval;
        stepState.hasSmoothed = 1u;
      } else {
        stepState.smoothedVoltage = 0.9 * stepState.smoothedVoltage + 0.1 * vEval;
      }

      let effectiveSmoothed = select(select(-stepState.smoothedVoltage, stepState.smoothedVoltage, forward), stepState.smoothedVoltage, isPsu);
      let effectiveVMeas = select(select(-vEval, vEval, forward), vEval, isPsu);

      let isLegacy = params.coreRadius <= 0.3001;
      let minCooldown = select(8, 5, isLegacy);
      let cooldownPassed = (i32(stepState.step) - stepState.lastTransferStep) >= minCooldown;
      let threshold = min(0.28, 0.5 * effectiveTarget);
      // ELIMINATE REVERSE DEADBAND ABORT: checkDeadband is strictly for legacy mode
      let checkDeadband = isLegacy;
      let deadbandPassed = !checkDeadband || (effectiveSmoothed < (effectiveTarget - threshold));
      let vMeasPassed = !checkDeadband || (effectiveVMeas < effectiveTarget);

      if (cooldownPassed && deadbandPassed && vMeasPassed) {
        let vGap = max(0.0, effectiveTarget - effectiveVMeas);
        let maxSmoothRate = select(1u, min(params.pumpRate, 2u), vGap > 1.5);
        let effectiveRate = select(params.pumpRate, min(params.pumpRate, maxSmoothRate), params.coreRadius > 0.3001);
        let toTransfer = min(effectiveRate, totalCandidates);
        let sigmaE = select(0.0, sqrt(params.surroundingsT / params.electronMass), params.surroundingsT > 0.0);

        for (var t = 0u; t < toTransfer; t = t + 1u) {
          let remaining = totalCandidates - t;
          let r4 = rand4(STREAM_PUMP, t);
          let r = u32(floor(uniform01(r4.x) * f32(remaining)));

          var seen = 0u;
          var targetIdx = 0u;
          for (var i = 0u; i < params.electronCount; i = i + 1u) {
            if (electrons[i].bound == 0u) {
              let p = electrons[i].pos;
              let sx = i32(floor(p.x));
              let sy = i32(floor(p.y));
              let mat = siteAt(sx, sy).x;
              let isCand = select(
                mat == sourceMat,
                (mat == MATERIAL_CONTACT_PLUS || mat == MATERIAL_CONTACT_MINUS) && isSiteInSlice(u32(sx), u32(sy), sinkOffset, sinkCount),
                isPsu
              );
              if (isCand) {
                if (seen == r) {
                  targetIdx = i;
                  break;
                }
                seen = seen + 1u;
              }
            }
          }

          var chosenSite = minusSites[destOffset + min(u32(floor(uniform01(r4.y) * f32(destCount))), destCount - 1u)];
          var nbrDx = 0;
          var nbrDy = 0;
          var hasConductorNbr = false;

          if (params.coreRadius > 0.3001) {
            for (var attempt = 0u; attempt < 8u; attempt = attempt + 1u) {
              let attR4 = rand4(STREAM_PUMP, 2000u + t * 8u + attempt);
              let candIdx = destOffset + min(u32(floor(uniform01(attR4.x) * f32(destCount))), destCount - 1u);
              let candSite = minusSites[candIdx];
              let cx = i32(candSite.x);
              let cy = i32(candSite.y);

              let dirs = array<vec2<i32>, 4>(
                vec2<i32>(1, 0),
                vec2<i32>(-1, 0),
                vec2<i32>(0, 1),
                vec2<i32>(0, -1)
              );
              for (var d = 0u; d < 4u; d = d + 1u) {
                let dir = dirs[d];
                let nx = cx + dir.x;
                let ny = cy + dir.y;
                let code = siteAt(nx, ny).x;
                if (code == 1 || code == 3 || code == 4 || code == 5 || (code == 8 && params.switchOpen == 0u)) {
                  chosenSite = candSite;
                  nbrDx = dir.x;
                  nbrDy = dir.y;
                  hasConductorNbr = true;
                  break;
                }
              }
              if (hasConductorNbr) {
                break;
              }
            }
          }

          var destX = f32(chosenSite.x) + uniform01(r4.z);
          var destY = f32(chosenSite.y) + uniform01(r4.w);

          let v4 = rand4(STREAM_PUMP, 1000u + t);
          let norm = normal2(v4.xy);
          var vx = norm.x * sigmaE;
          var vy = norm.y * sigmaE;

          if (params.coreRadius > 0.3001 && hasConductorNbr) {
            destX = f32(chosenSite.x) + 0.5 + 0.35 * f32(nbrDx) + (uniform01(r4.z) - 0.5) * 0.25;
            destY = f32(chosenSite.y) + 0.5 + 0.35 * f32(nbrDy) + (uniform01(r4.w) - 0.5) * 0.25;
            let vDrift = 0.35 * sqrt(max(0.1, effectiveTarget));
            vx = vx + vDrift * f32(nbrDx);
            vy = vy + vDrift * f32(nbrDy);
          }

          electrons[targetIdx].pos = vec2<f32>(destX, destY);
          electrons[targetIdx].vel = vec2<f32>(vx, vy);
          if (params.coreRadius > 0.3001) {
            electrons[targetIdx].oldPos = vec2<f32>(destX, destY);
          }
        }

        if (toTransfer > 0u) {
          stepState.transfers = stepState.transfers + toTransfer;
          stepState.lastTransferStep = i32(stepState.step);
        }
      }
    }
  }
}
`;

export class PumpStage {
  static async create(state: GpuState): Promise<PumpStage> {
    const device = state.device;

    const group1Layout = device.createBindGroupLayout({
      label: 'pumpGroup1Layout',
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
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
      ],
    });

    const group1 = device.createBindGroup({
      label: 'pumpGroup1',
      layout: group1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.sites } },
        { binding: 2, resource: { buffer: state.buffers.fieldEB } },
        { binding: 3, resource: { buffer: state.buffers.minusSites } },
        { binding: 4, resource: { buffer: state.buffers.stepState } },
      ],
    });

    const pipelineLayout = device.createPipelineLayout({
      label: 'pumpPipelineLayout',
      bindGroupLayouts: [state.group0Layout, group1Layout],
    });

    const pipelines = await createComputePipelines(
      device,
      'pump',
      WGSL_PUMP,
      pipelineLayout,
      ['pump'],
    );

    return new PumpStage(state, group1, pipelines.pump);
  }

  readonly state: GpuState;
  readonly group1: GPUBindGroup;
  readonly pipeline: GPUComputePipeline;

  constructor(
    state: GpuState,
    group1: GPUBindGroup,
    pipeline: GPUComputePipeline,
  ) {
    this.state = state;
    this.group1 = group1;
    this.pipeline = pipeline;
  }

  encode(pass: GPUComputePassEncoder): void {
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.state.group0);
    pass.setBindGroup(1, this.group1);
    pass.dispatchWorkgroups(1);
  }
}
