/**
 * @module src/webgpu/stages/pump.ts — Executes single-workgroup parallel tree reduction and non-stalling electron pump transfers between contact terminals on the GPU.
 * @scope Owns `WGSL_PUMP` (`pump` with `@workgroup_size(64)` and shared memory reduction arrays `wgSum`, `wgCounts`, `wgDestCounts`, `wgResIdx`, `wgLeadD2`, `wgLeadIdx`) and `PumpStage`.
 * @anti-scope Must never exceed 16 KB of `var<workgroup>` shared memory; must never dispatch more than 1 workgroup (`dispatchWorkgroups(1)`) so workgroup barriers synchronize across the entire pump state; must never bind more than 8 storage buffers (uses 6).
 * @invariants
 * - THE stages/pump module SHALL execute `pump` on a single workgroup of 64 threads using 1536 bytes of `var<workgroup>` memory (well below the 16 KB mobile ceiling).
 * - WHILE `params.coreRadius > 0.3001` in forward bias, THE stages/pump module SHALL measure terminal voltage via parallel contact electron counting `qAccum / cEff` and transfer candidates into conductor-adjacent contact sites without a target-deadband abort (non-stalling PSU).
 * - WHILE PSU mode and the `_pad0` bit 7 (reverse-biased p-n junction, set by the host from `ElectronPump.isReverseBiasedDiode`) is set, THE stages/pump module SHALL regulate on the measured terminal potential and abort transfers inside the target deadband, matching `src/sim/pump.ts`.
 * - WHEN the PSU source slice holds no free electrons, THE stages/pump module SHALL fall back to the lowest-index dormant reservoir electron (`bound == 2u`), then to the closest free electron on a host-marked lead site (`pumpAux` lead mask, `d^2 <= 400` from a source boundary edge), and SHALL set `bound = 0u`, `slot = -1` on every transferred electron.
 * - WHEN transferring in PSU mode, THE stages/pump module SHALL place the electron at a uniformly chosen destination boundary edge from `pumpAux` (0.35 toward the neighbor, inward drift), never deep inside the equipotential contact pad.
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
// Host-built contact topology (GpuState.writePumpAux):
//   [0] lowEdgeCount, [1] highEdgeCount, [2] totalSites, [3] reserved
//   [4 .. 4 + totalSites)  per-site lead mask (bit0: lead of low slice, bit1: lead of high slice)
//   [4 + totalSites ..)    boundary edges (i, j, nx, ny) as bitcast i32, low slice first
@group(1) @binding(5) var<storage, read> pumpAux: array<u32>;

${WGSL_SITES}
${WGSL_FIELD_SAMPLE}
${WGSL_RNG}

const MATERIAL_CONTACT_PLUS: i32 = 6;
const MATERIAL_CONTACT_MINUS: i32 = 7;
const NO_IDX: u32 = 0xFFFFFFFFu;
const AUX_HEADER: u32 = 4u;
const FLAG_PUMP_REVERSE_REGULATION: u32 = 128u;

fn isSiteInSlice(sx: u32, sy: u32, offset: u32, count: u32) -> bool {
  for (var k = 0u; k < count; k = k + 1u) {
    let s = minusSites[offset + k];
    if (s.x == sx && s.y == sy) {
      return true;
    }
  }
  return false;
}

fn auxLeadMask(sx: i32, sy: i32) -> u32 {
  if (sx < 0 || sy < 0 || sx >= i32(params.sceneW) || sy >= i32(params.sceneH)) {
    return 0u;
  }
  return pumpAux[AUX_HEADER + u32(sy) * params.sceneW + u32(sx)];
}

fn auxEdge(k: u32) -> vec4<i32> {
  let base = AUX_HEADER + params.sceneW * params.sceneH + 4u * k;
  return vec4<i32>(
    bitcast<i32>(pumpAux[base]),
    bitcast<i32>(pumpAux[base + 1u]),
    bitcast<i32>(pumpAux[base + 2u]),
    bitcast<i32>(pumpAux[base + 3u])
  );
}

var<workgroup> wgSum: array<f32, 64>;
var<workgroup> wgCounts: array<u32, 64>;
var<workgroup> wgDestCounts: array<u32, 64>;
var<workgroup> wgResIdx: array<u32, 64>;
var<workgroup> wgLeadD2: array<f32, 64>;
var<workgroup> wgLeadIdx: array<u32, 64>;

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
  let forward = select(params.sourceVoltage >= 0.0, true, paramUsePinnedPhi());
  let sourceMat = select(MATERIAL_CONTACT_MINUS, MATERIAL_CONTACT_PLUS, forward);
  let destMat = select(MATERIAL_CONTACT_PLUS, MATERIAL_CONTACT_MINUS, forward);
  let sinkOffset = select(0u, params.minusSiteCount, forward);
  let sinkCount = select(params.minusSiteCount, params.plusSiteCount, forward);
  let destOffset = select(params.minusSiteCount, 0u, forward);
  let destCount = select(params.plusSiteCount, params.minusSiteCount, forward);

  let lowEdgeCount = pumpAux[0];
  let highEdgeCount = pumpAux[1];
  let sinkEdgeBase = select(0u, lowEdgeCount, forward);
  let sinkEdgeCount = select(lowEdgeCount, highEdgeCount, forward);
  let destEdgeBase = select(lowEdgeCount, 0u, forward);
  let destEdgeCount = select(highEdgeCount, lowEdgeCount, forward);
  let sinkLeadBit = select(1u, 2u, forward);

  // 2. Count candidates (free electrons inside the source slice) and destFree;
  //    track the first dormant reservoir electron (bound == 2) and the closest
  //    free lead electron reachable from the source contact (non-stalling PSU).
  var localCount: u32 = 0u;
  var localDestCount: u32 = 0u;
  var localResIdx: u32 = NO_IDX;
  var localLeadD2: f32 = 1e30;
  var localLeadIdx: u32 = NO_IDX;
  for (var i = tid; i < params.electronCount; i = i + 64u) {
    let b = electrons[i].bound;
    if (b == 0u) {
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
        } else if ((auxLeadMask(sx, sy) & sinkLeadBit) != 0u) {
          for (var k = 0u; k < sinkEdgeCount; k = k + 1u) {
            let edge = auxEdge(sinkEdgeBase + k);
            let d = p - (vec2<f32>(f32(edge.x), f32(edge.y)) + vec2<f32>(0.5, 0.5));
            let d2 = dot(d, d);
            if (d2 < localLeadD2 && d2 <= 400.0) {
              localLeadD2 = d2;
              localLeadIdx = i;
            }
          }
        }
      } else {
        if (mat == sourceMat) {
          localCount = localCount + 1u;
        } else if (mat == destMat) {
          localDestCount = localDestCount + 1u;
        }
      }
    } else if (b == 2u && localResIdx == NO_IDX) {
      localResIdx = i;
    }
  }
  wgCounts[tid] = localCount;
  wgDestCounts[tid] = localDestCount;
  wgResIdx[tid] = localResIdx;
  wgLeadD2[tid] = localLeadD2;
  wgLeadIdx[tid] = localLeadIdx;
  workgroupBarrier();

  for (var s = 32u; s > 0u; s = s >> 1u) {
    if (tid < s) {
      wgCounts[tid] = wgCounts[tid] + wgCounts[tid + s];
      wgDestCounts[tid] = wgDestCounts[tid] + wgDestCounts[tid + s];
      wgResIdx[tid] = min(wgResIdx[tid], wgResIdx[tid + s]);
      let dA = wgLeadD2[tid];
      let dB = wgLeadD2[tid + s];
      let iB = wgLeadIdx[tid + s];
      if (dB < dA || (dB == dA && iB < wgLeadIdx[tid])) {
        wgLeadD2[tid] = dB;
        wgLeadIdx[tid] = iB;
      }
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
      // Reverse-biased p-n junction (host flag): regulate on the measured
      // terminal potential like src/sim/pump.ts, storing the CPU sign
      // convention phi(p) - phi(n) = -(phi(sink) - phi(dest)).
      let reverseReg = isPsu && (params._pad0 & FLAG_PUMP_REVERSE_REGULATION) != 0u;
      let qAccum = 0.5 * ((f32(totalDestFree) - f32(destCount)) - (f32(totalCandidates) - f32(sinkCount)));
      let cEff = max(1.0, 0.5 * f32(destCount + sinkCount) / 18.0);
      let vSinkDest = select(-vMeas, vMeas, forward);
      var vEval = select(vMeas, qAccum / cEff, isPsu);
      if (reverseReg) {
        vEval = -vSinkDest;
      }

      stepState.lastVMeas = vEval;

      if (stepState.hasSmoothed == 0u) {
        stepState.smoothedVoltage = vEval;
        stepState.hasSmoothed = 1u;
      } else {
        stepState.smoothedVoltage = 0.9 * stepState.smoothedVoltage + 0.1 * vEval;
      }

      var effectiveSmoothed = select(select(-stepState.smoothedVoltage, stepState.smoothedVoltage, forward), stepState.smoothedVoltage, isPsu);
      var effectiveVMeas = select(select(-vEval, vEval, forward), vEval, isPsu);
      if (reverseReg) {
        effectiveSmoothed = -stepState.smoothedVoltage;
        effectiveVMeas = -vEval;
      }

      let isLegacy = !isPsu;
      let minCooldown = select(8, 5, isLegacy);
      let cooldownPassed = (i32(stepState.step) - stepState.lastTransferStep) >= minCooldown;
      let threshold = min(0.28, 0.5 * effectiveTarget);
      // Target deadband: legacy mode, or a reverse-biased junction in PSU mode.
      // Forward PSU conduction never aborts on the deadband (non-stalling PSU).
      let checkDeadband = isLegacy || reverseReg;
      let deadbandPassed = !checkDeadband || (effectiveSmoothed < (effectiveTarget - threshold));
      let vMeasPassed = !checkDeadband || (effectiveVMeas < effectiveTarget);
      // Field-emission work-function threshold (ElectrodeConfig.workFunction default 0.08).
      let workFunctionPassed = !isPsu || effectiveTarget > 0.08;

      if (cooldownPassed && deadbandPassed && vMeasPassed && workFunctionPassed) {
        // Depleted source contact: fall back to a dormant reservoir electron,
        // then to the closest reachable lead electron (src/sim/pump.ts parity).
        var fallbackIdx = NO_IDX;
        if (isPsu && totalCandidates == 0u) {
          if (wgResIdx[0] != NO_IDX) {
            fallbackIdx = wgResIdx[0];
          } else if (wgLeadIdx[0] != NO_IDX) {
            fallbackIdx = wgLeadIdx[0];
          }
        }
        let candTotal = select(totalCandidates, 1u, fallbackIdx != NO_IDX);

        let vGap = max(0.0, effectiveTarget - select(effectiveVMeas, vEval, isPsu));
        let maxSmoothRate = select(1u, min(params.pumpRate, 2u), vGap > 1.5);
        let effectiveRate = select(params.pumpRate, min(params.pumpRate, maxSmoothRate), isPsu);
        let toTransfer = min(effectiveRate, candTotal);
        let sigmaE = select(0.0, sqrt(params.surroundingsT / params.electronMass), params.surroundingsT > 0.0);

        for (var t = 0u; t < toTransfer; t = t + 1u) {
          let r4 = rand4(STREAM_PUMP, t);
          var targetIdx = fallbackIdx;
          if (fallbackIdx == NO_IDX) {
            let remaining = totalCandidates - t;
            let r = u32(floor(uniform01(r4.x) * f32(remaining)));
            var seen = 0u;
            targetIdx = 0u;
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
          }

          var chosenSite = minusSites[destOffset + min(u32(floor(uniform01(r4.y) * f32(destCount))), destCount - 1u)];
          var nbrDx = 0;
          var nbrDy = 0;
          var hasConductorNbr = false;

          if (isPsu) {
            if (destEdgeCount > 0u) {
              // Uniform pick over the destination's boundary edges (always
              // conductor-facing when the contact touches a conductor).
              let edgeR4 = rand4(STREAM_PUMP, 2000u + t);
              let k = min(u32(floor(uniform01(edgeR4.x) * f32(destEdgeCount))), destEdgeCount - 1u);
              let edge = auxEdge(destEdgeBase + k);
              chosenSite = vec2<u32>(u32(edge.x), u32(edge.y));
              nbrDx = edge.z;
              nbrDy = edge.w;
              hasConductorNbr = true;
            } else {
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
          }

          var destX = f32(chosenSite.x) + uniform01(r4.z);
          var destY = f32(chosenSite.y) + uniform01(r4.w);

          let v4 = rand4(STREAM_PUMP, 1000u + t);
          let norm = normal2(v4.xy);
          var vx = norm.x * sigmaE;
          var vy = norm.y * sigmaE;

          if (isPsu && hasConductorNbr) {
            destX = f32(chosenSite.x) + 0.5 + 0.35 * f32(nbrDx) + (uniform01(r4.z) - 0.5) * 0.25;
            destY = f32(chosenSite.y) + 0.5 + 0.35 * f32(nbrDy) + (uniform01(r4.w) - 0.5) * 0.25;
            let vDrift = 0.35 * sqrt(max(0.1, effectiveTarget));
            vx = vx + vDrift * f32(nbrDx);
            vy = vy + vDrift * f32(nbrDy);
          }

          electrons[targetIdx].pos = vec2<f32>(destX, destY);
          electrons[targetIdx].vel = vec2<f32>(vx, vy);
          // Activated reservoir / lead carriers join the free pool.
          electrons[targetIdx].bound = 0u;
          electrons[targetIdx].slot = -1;
          if (isPsu) {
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
        {
          binding: 5,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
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
        { binding: 5, resource: { buffer: state.buffers.pumpAux } },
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
