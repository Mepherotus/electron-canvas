// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/stages/pump.ts — Executes single-workgroup local carrier thermalization (`PadReservoirStage` / `PumpStage`) between continuous pad reservoir charge `rho_pad` and discrete active electrons (`bound: 2u <-> 0u`).
 * @scope Owns `WGSL_PUMP` (`runPadReservoir` with `@workgroup_size(64)` and `788` bytes of `var<workgroup>` shared memory), `PadReservoirStage`, and `PumpStage`.
 * @anti-scope Must never exceed 16 KB of `var<workgroup>` shared memory; must never dispatch more than 1 workgroup (`dispatchWorkgroups(1)`); must never bind more than 8 storage buffers (uses 5); must never teleport electrons between distinct pads or snatch carriers outside a pad's own lattice sites; must never apply ad-hoc `vDrift` velocity kicks or spatial pad insets; must never perform global topology sniffing (`hasDiode`, `isReverseBiasedDiode`).
 * @invariants
 * - THE stages/pump module SHALL execute `runPadReservoir` on a single workgroup of 64 threads using 788 bytes of `var<workgroup>` memory (`wgQPad`, `wgBestScore`, `wgBestIdx`, `wgAction`, `wgTargetSlot`, `wgTargetSite`, `wgPadCharge`, `wgUniformPadCount`) and reading workgroup-uniform control flow via `workgroupUniformLoad`.
 * - THE stages/pump module SHALL skip inactive and `isInsulatedGate` pads (`(flags & 2u) != 0u || (flags & 1u) == 0u`), iterate `swapIter < 16u` per conduction pad reducing continuous pad reservoir charge `qPad = sum((w_p / w_sum) * rho_pad * dx^2)` until `abs(qPad) < 0.5` (or slots/candidates exhaust), break as a no-op inside the `(-0.5, +0.5)` half-quantum deadband, spawn a `bound: 2u -> 0u` electron at 2D Maxwell–Jüttner thermal velocity (`|v| < c` when `c > 0`, zero `vDrift`) across 100% of pad `p`'s sites when `qPad <= -0.5`, and absorb a `bound: 0u -> 2u` electron across 100% of pad `p`'s sites when `qPad >= +0.5`.
 * - WHEN spawning or absorbing at `pos`, THE stages/pump module SHALL update `rho[2 * nRho .. 3 * nRho)` (`rho_pad`) and `rho[nRho .. 2 * nRho)` (`q_free`) by exact snapped CIC weights (`+1.0` on spawn, `-1.0` on absorb) via `applyReservoirCicDelta` while leaving `rho[0 .. nRho)` (`rho_total`) and `snapshotTotalCharge` invariant.
 * @see ../../../docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md
 * @see ../../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../../docs/adr/0020-mobile-webgpu-baseline-ceilings.md
 */

import type { GpuState } from '../state.js';
import { WGSL_STRUCTS, WGSL_GROUP0 } from '../wgsl/common.js';
import { WGSL_RNG } from '../wgsl/rng.js';
import { createComputePipelines } from '../compile.js';

export const WGSL_PUMP = `
${WGSL_STRUCTS}
${WGSL_GROUP0}

@group(1) @binding(0) var<storage, read_write> electrons: array<Electron>;
@group(1) @binding(1) var<storage, read_write> rho: array<f32>;
@group(1) @binding(2) var<storage, read> padMeta: array<u32>;
@group(1) @binding(3) var<storage, read> padNodes: array<u32>;
@group(1) @binding(4) var<storage, read_write> stepState: StepState;

${WGSL_RNG}

var<workgroup> wgQPad: array<f32, 64>;
var<workgroup> wgBestScore: array<f32, 64>;
var<workgroup> wgBestIdx: array<u32, 64>;
var<workgroup> wgAction: u32;
var<workgroup> wgTargetSlot: u32;
var<workgroup> wgTargetSite: u32;
var<workgroup> wgPadCharge: f32;
var<workgroup> wgUniformPadCount: u32;

fn oneUlpBelow(upper: f32) -> f32 {
  return upper - max(1e-7, abs(upper) * 1.1920929e-7);
}

fn nibbleSum(word: u32) -> u32 {
  return (word & 0xfu) +
    ((word >> 4u) & 0xfu) +
    ((word >> 8u) & 0xfu) +
    ((word >> 12u) & 0xfu) +
    ((word >> 16u) & 0xfu) +
    ((word >> 20u) & 0xfu) +
    ((word >> 24u) & 0xfu) +
    ((word >> 28u) & 0xfu);
}

fn denseWFixedForPad(c: u32, p: u32, section0bOffset: u32) -> u32 {
  let word = select(
    padNodes[section0bOffset + 2u * c],
    padNodes[section0bOffset + 2u * c + 1u],
    p >= 8u
  );
  let shift = (p & 7u) * 4u;
  return (word >> shift) & 0xfu;
}

fn sampleMaxwellJuttnerVel(padIdx: u32, swapSeq: u32) -> vec2<f32> {
  let temp = max(0.0, params.surroundingsT);
  let mass = params.electronMass;
  if (!(temp > 0.0) || !(mass > 0.0)) {
    return vec2<f32>(0.0, 0.0);
  }
  let z = normalPairWithOffsets(
    params.seed,
    stepState.step,
    STREAM_PUMP + 300u + padIdx,
    swapSeq,
    0u,
    1000u
  );
  let s = 0.5 * dot(z, z);
  if (!(s > 0.0)) {
    return vec2<f32>(0.0, 0.0);
  }
  let sigmaE = sqrt(temp / mass);
  let c = params.c;
  let tau = select(0.0, temp / (mass * c * c), c > 0.0);
  let a = select(0.0, tau / (1.0 + tau), tau > 0.0);
  var y = s + log(1.0 + a * s);
  if (a > 0.0) {
    for (var iter = 0u; iter < 4u; iter = iter + 1u) {
      let denom = 1.0 + a * y;
      let f = y - log(denom) - s;
      let fp = (1.0 - a + a * y) / denom;
      y = max(0.0, y - f / fp);
    }
  }
  let gamma = 1.0 + tau * y;
  let scale = (sigmaE * sqrt(y * (1.0 + 0.5 * tau * y))) / (sqrt(s) * gamma);
  return scale * z;
}

fn applyReservoirCicDelta(pos: vec2<f32>, signQ: f32) {
  let nx = params.nx;
  let ny = params.ny;
  let stride = nx + 1u;
  let nRho = stride * (ny + 1u);
  let invDx2 = 1.0 / (params.dx * params.dx);
  let kN = max(2, i32(round(1.0 / params.dx)));
  let fk = f32(kN);

  let u1 = round((pos.x * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let v1 = round((pos.y * fk) * DEPOSIT_SNAP) / DEPOSIT_SNAP;
  let i0 = clamp(i32(floor(u1)), 0, i32(nx));
  let j0 = clamp(i32(floor(v1)), 0, i32(ny));
  let fx = u1 - f32(i0);
  let fy = v1 - f32(j0);

  let q00 = signQ * (f32(i32(round((1.0 - fx) * (1.0 - fy) * CHARGE_SCALE))) / CHARGE_SCALE);
  let q10 = signQ * (f32(i32(round(fx * (1.0 - fy) * CHARGE_SCALE))) / CHARGE_SCALE);
  let q01 = signQ * (f32(i32(round((1.0 - fx) * fy * CHARGE_SCALE))) / CHARGE_SCALE);
  let q11 = signQ * (f32(i32(round(fx * fy * CHARGE_SCALE))) / CHARGE_SCALE);

  let n00 = u32(j0) * stride + u32(i0);
  rho[2u * nRho + n00] += q00 * invDx2;
  rho[nRho + n00] = max(0.0, rho[nRho + n00] + q00);

  if (i0 + 1 <= i32(nx)) {
    let n10 = u32(j0) * stride + u32(i0 + 1);
    rho[2u * nRho + n10] += q10 * invDx2;
    rho[nRho + n10] = max(0.0, rho[nRho + n10] + q10);
  }
  if (j0 + 1 <= i32(ny)) {
    let n01 = u32(j0 + 1) * stride + u32(i0);
    rho[2u * nRho + n01] += q01 * invDx2;
    rho[nRho + n01] = max(0.0, rho[nRho + n01] + q01);
  }
  if (i0 + 1 <= i32(nx) && j0 + 1 <= i32(ny)) {
    let n11 = u32(j0 + 1) * stride + u32(i0 + 1);
    rho[2u * nRho + n11] += q11 * invDx2;
    rho[nRho + n11] = max(0.0, rho[nRho + n11] + q11);
  }
}

@compute @workgroup_size(64)
fn runPadReservoir(@builtin(local_invocation_index) tid: u32) {
  if (tid == 0u) {
    wgUniformPadCount = min(padMeta[0], 16u);
  }
  let padCount = workgroupUniformLoad(&wgUniformPadCount);
  if (padCount == 0u) {
    return;
  }

  let totalSites = params.sceneW * params.sceneH;
  let nx = params.nx;
  let ny = params.ny;
  let stride = nx + 1u;
  let nRho = stride * (ny + 1u);
  let dx2 = params.dx * params.dx;
  let kN = u32(max(2, i32(round(1.0 / params.dx))));
  let fk = f32(kN);

  for (var p = 0u; p < padCount; p = p + 1u) {
    if (tid == 0u) {
      let flags = padMeta[4u + p * 8u];
      wgAction = select(1u, 0u, (flags & 2u) != 0u || (flags & 1u) == 0u);
    }
    if (workgroupUniformLoad(&wgAction) == 0u) {
      continue;
    }

    let metaBase = 4u + p * 8u;
    let nodeStart = padMeta[metaBase + 2u];
    let nodeCount = padMeta[metaBase + 3u];
    let siteStart = padMeta[metaBase + 4u];
    let siteCount = padMeta[metaBase + 5u];

    for (var swapIter = 0u; swapIter < 16u; swapIter = swapIter + 1u) {
      var localQ: f32 = 0.0;
      for (var m = tid; m < nodeCount; m = m + 64u) {
        let c = padNodes[nodeStart + 2u * m];
        let wf = padNodes[nodeStart + 2u * m + 1u];
        let wfSum = max(
          wf,
          nibbleSum(padNodes[totalSites + 2u * c]) +
            nibbleSum(padNodes[totalSites + 2u * c + 1u])
        );
        localQ = localQ + (f32(wf) / f32(wfSum)) * rho[2u * nRho + c] * dx2;
      }
      wgQPad[tid] = localQ;
      workgroupBarrier();

      for (var s = 32u; s > 0u; s = s >> 1u) {
        if (tid < s) {
          wgQPad[tid] = wgQPad[tid] + wgQPad[tid + s];
        }
        workgroupBarrier();
      }

      if (tid == 0u) {
        let qPad = wgQPad[0];
        wgPadCharge = qPad;
        if (qPad <= -0.5) {
          wgAction = 1u;
        } else if (qPad >= 0.5) {
          wgAction = 2u;
        } else {
          wgAction = 0u;
        }
      }
      let action = workgroupUniformLoad(&wgAction);
      if (action == 0u) {
        break;
      }

      let swapSeq = stepState.transfers;
      if (action == 1u) {
        var bestSlot: u32 = 0xffffffffu;
        for (var i = tid; i < params.electronCount; i = i + 64u) {
          if (electrons[i].bound == 2u) {
            bestSlot = i;
            break;
          }
        }
        wgBestIdx[tid] = bestSlot;
        workgroupBarrier();

        for (var s = 32u; s > 0u; s = s >> 1u) {
          if (tid < s) {
            wgBestIdx[tid] = min(wgBestIdx[tid], wgBestIdx[tid + s]);
          }
          workgroupBarrier();
        }
        if (tid == 0u) {
          wgTargetSlot = wgBestIdx[0];
        }
        let slotIdx = workgroupUniformLoad(&wgTargetSlot);
        if (slotIdx == 0xffffffffu) {
          break;
        }

        var myBestScore: f32 = -1e30;
        var myBestSite: u32 = 0xffffffffu;
        for (var sIdx = tid; sIdx < siteCount; sIdx = sIdx + 64u) {
          let packedSite = padNodes[siteStart + sIdx];
          let siteI = packedSite & 0xffffu;
          let siteJ = (packedSite >> 16u) & 0xffffu;
          var sumScore: f32 = 0.0;
          var cnt: f32 = 0.0;
          for (var dj = 0u; dj <= kN; dj = dj + 1u) {
            let gj = siteJ * kN + dj;
            if (gj > ny) {
              continue;
            }
            for (var di = 0u; di <= kN; di = di + 1u) {
              let gi = siteI * kN + di;
              if (gi > nx) {
                continue;
              }
              let c = gj * stride + gi;
              let wf = denseWFixedForPad(c, p, totalSites);
              if (wf >= 1u) {
                let wp = 0.25 * f32(wf);
                sumScore = sumScore + (-rho[2u * nRho + c] / wp);
                cnt = cnt + 1.0;
              }
            }
          }
          let meanScore = sumScore / max(cnt, 1.0);
          let jr = pcg4d(vec4<u32>(params.seed, stepState.step, STREAM_PUMP + 10u + p, sIdx ^ (swapSeq * 747796405u)));
          let score = meanScore + 1e-5 * uniform01(jr.x);
          if (myBestSite == 0xffffffffu || score > myBestScore) {
            myBestScore = score;
            myBestSite = packedSite;
          }
        }
        wgBestScore[tid] = myBestScore;
        wgBestIdx[tid] = myBestSite;
        workgroupBarrier();

        for (var s = 32u; s > 0u; s = s >> 1u) {
          if (tid < s) {
            let otherSite = wgBestIdx[tid + s];
            let otherScore = wgBestScore[tid + s];
            if (
              otherSite != 0xffffffffu &&
              (wgBestIdx[tid] == 0xffffffffu || otherScore > wgBestScore[tid])
            ) {
              wgBestScore[tid] = otherScore;
              wgBestIdx[tid] = otherSite;
            }
          }
          workgroupBarrier();
        }
        if (tid == 0u) {
          wgTargetSite = wgBestIdx[0];
        }
        let chosenSite = workgroupUniformLoad(&wgTargetSite);
        if (chosenSite == 0xffffffffu) {
          break;
        }

        if (tid == 0u) {
          let siteXf = f32(chosenSite & 0xffffu);
          let siteYf = f32((chosenSite >> 16u) & 0xffffu);
          let pr = pcg4d(vec4<u32>(params.seed, stepState.step, STREAM_PUMP + 100u + p, swapSeq));
          let px = clamp(siteXf + uniform01(pr.x), siteXf, oneUlpBelow(siteXf + 1.0));
          let py = clamp(siteYf + uniform01(pr.y), siteYf, oneUlpBelow(siteYf + 1.0));
          let pos = vec2<f32>(px, py);
          let vel = sampleMaxwellJuttnerVel(p, swapSeq);

          electrons[slotIdx].pos = pos;
          electrons[slotIdx].oldPos = pos;
          electrons[slotIdx].vel = vel;
          electrons[slotIdx].bound = 0u;
          electrons[slotIdx].slot = -1;
          applyReservoirCicDelta(pos, 1.0);
          stepState.transfers = swapSeq + 1u;
          stepState.lastTransferStep = i32(stepState.step);
        }
        storageBarrier();
      } else {
        var myBestScore: f32 = -1e30;
        var myBestCand: u32 = 0xffffffffu;
        for (var i = tid; i < params.electronCount; i = i + 64u) {
          if (electrons[i].bound != 0u) {
            continue;
          }
          let pos = electrons[i].pos;
          let si = i32(floor(pos.x));
          let sj = i32(floor(pos.y));
          if (si < 0 || si >= i32(params.sceneW) || sj < 0 || sj >= i32(params.sceneH)) {
            continue;
          }
          if (padNodes[u32(sj) * params.sceneW + u32(si)] != p) {
            continue;
          }
          let u = clamp(pos.x * fk, 0.0, f32(nx));
          let v = clamp(pos.y * fk, 0.0, f32(ny));
          let i0 = min(u32(floor(u)), max(nx, 1u) - 1u);
          let j0 = min(u32(floor(v)), max(ny, 1u) - 1u);
          let i1 = min(i0 + 1u, nx);
          let j1 = min(j0 + 1u, ny);
          let fx = u - f32(i0);
          let fy = v - f32(j0);
          let c00 = j0 * stride + i0;
          let c10 = j0 * stride + i1;
          let c01 = j1 * stride + i0;
          let c11 = j1 * stride + i1;
          let s00 = rho[2u * nRho + c00] / max(0.25 * f32(denseWFixedForPad(c00, p, totalSites)), 0.25);
          let s10 = rho[2u * nRho + c10] / max(0.25 * f32(denseWFixedForPad(c10, p, totalSites)), 0.25);
          let s01 = rho[2u * nRho + c01] / max(0.25 * f32(denseWFixedForPad(c01, p, totalSites)), 0.25);
          let s11 = rho[2u * nRho + c11] / max(0.25 * f32(denseWFixedForPad(c11, p, totalSites)), 0.25);
          let interpScore =
            (1.0 - fx) * (1.0 - fy) * s00 +
            fx * (1.0 - fy) * s10 +
            (1.0 - fx) * fy * s01 +
            fx * fy * s11;
          let jr = pcg4d(vec4<u32>(params.seed, stepState.step, STREAM_PUMP + 200u + p, i ^ (swapSeq * 747796405u)));
          let score = interpScore + 1e-5 * uniform01(jr.x);
          if (myBestCand == 0xffffffffu || score > myBestScore) {
            myBestScore = score;
            myBestCand = i;
          }
        }
        wgBestScore[tid] = myBestScore;
        wgBestIdx[tid] = myBestCand;
        workgroupBarrier();

        for (var s = 32u; s > 0u; s = s >> 1u) {
          if (tid < s) {
            let otherCand = wgBestIdx[tid + s];
            let otherScore = wgBestScore[tid + s];
            if (
              otherCand != 0xffffffffu &&
              (wgBestIdx[tid] == 0xffffffffu || otherScore > wgBestScore[tid])
            ) {
              wgBestScore[tid] = otherScore;
              wgBestIdx[tid] = otherCand;
            }
          }
          workgroupBarrier();
        }
        if (tid == 0u) {
          wgTargetSlot = wgBestIdx[0];
        }
        let absorbIdx = workgroupUniformLoad(&wgTargetSlot);
        if (absorbIdx == 0xffffffffu) {
          break;
        }

        if (tid == 0u) {
          let pos = electrons[absorbIdx].pos;
          electrons[absorbIdx].bound = 2u;
          electrons[absorbIdx].slot = -1;
          electrons[absorbIdx].vel = vec2<f32>(0.0, 0.0);
          electrons[absorbIdx].oldPos = pos;
          applyReservoirCicDelta(pos, -1.0);
          stepState.transfers = swapSeq + 1u;
          stepState.lastTransferStep = i32(stepState.step);
        }
        storageBarrier();
      }
    }
  }
}
`;

export class PadReservoirStage {
  static async create(state: GpuState): Promise<PadReservoirStage> {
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
          buffer: { type: 'storage' },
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
        { binding: 1, resource: { buffer: state.buffers.rho } },
        { binding: 2, resource: { buffer: state.buffers.padMeta } },
        { binding: 3, resource: { buffer: state.buffers.padNodes } },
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
      ['runPadReservoir'],
    );

    return new PadReservoirStage(state, group1, pipelines.runPadReservoir);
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
    if (this.state.padCount === 0) {
      return;
    }
    pass.setPipeline(this.pipeline);
    pass.setBindGroup(0, this.state.group0);
    pass.setBindGroup(1, this.group1);
    pass.dispatchWorkgroups(1);
  }
}

export { PadReservoirStage as PumpStage };
