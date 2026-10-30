import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';
import { siliconStripScene } from './helpers/scenes.js';
import { Engine } from '../../src/sim/engine.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import { updateMaterialSpec, resetMaterialsToDefault } from '../../src/sim/materials.js';
import { slotAnchor, vacancySlots } from '../../src/sim/bonds.js';
import { WebGPUEngine } from '../../src/webgpu/engine.js';
import type { GpuSnapshot } from '../../src/webgpu/state.js';

let device: GPUDevice;

beforeAll(async () => {
  device = await getTestDevice();
});

afterAll(() => {
  releaseTestDevice();
});

const anchorOf = (e: Engine, slot: number) => {
  const a = { x: 0, y: 0, vx: 0, vy: 0 };
  slotAnchor(e.bonds, e.nuclei, slot, a);
  return a;
};

const detach = (e: Engine, i: number) => {
  e.bonds.slotOccupant[e.electrons.slot[i]] = -1;
  e.electrons.bound[i] = 0;
  e.electrons.slot[i] = -1;
};

const sharedVacancy = (e: Engine) =>
  vacancySlots(e.bonds).find((s) => e.bonds.spotCapacity[s >> 1] === 2)!;

const farBound = (
  e: Engine,
  from: { x: number; y: number },
  minDist: number,
  skip: number[] = [],
) => {
  for (let i = 0; i < e.electrons.count; i++) {
    if (e.electrons.bound[i] !== 1 || skip.includes(i)) continue;
    const a = anchorOf(e, e.electrons.slot[i]);
    if (Math.hypot(a.x - from.x, a.y - from.y) > minDist) return i;
  }
  throw new Error('none');
};

describe('BondStage', () => {
  it('capture binds electron and conserves momentum on nuclei', async () => {
    const cpu = new Engine(siliconStripScene(5), { surroundingsTemperature: 0.05 });
    const v = sharedVacancy(cpu);
    const anc = anchorOf(cpu, v);
    const f = farBound(cpu, anc, 3);
    detach(cpu, f);

    cpu.electrons.x[f] = anc.x + 0.05;
    cpu.electrons.y[f] = anc.y;
    cpu.electrons.vx[f] = 0;
    cpu.electrons.vy[f] = 0;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      const spot = v >> 1;
      const nA = cpu.bonds.spotA[spot];
      const nB = cpu.bonds.spotB[spot];
      const pInitialX =
        cpu.world.electronMass * cpu.electrons.vx[f] +
        cpu.nuclei.mass[nA] * cpu.nuclei.vx[nA] +
        (nB >= 0 ? cpu.nuclei.mass[nB] * cpu.nuclei.vx[nB] : 0);
      const pInitialY =
        cpu.world.electronMass * cpu.electrons.vy[f] +
        cpu.nuclei.mass[nA] * cpu.nuclei.vy[nA] +
        (nB >= 0 ? cpu.nuclei.mass[nB] * cpu.nuclei.vy[nB] : 0);

      cpu.stageBondEvents();
      gpu.runStages(['bondEvents']);

      const snap = await gpu.readSnapshot();

      expect(cpu.electrons.bound[f]).toBe(1);
      expect(snap.electrons.bound[f]).toBe(1);
      expect(cpu.electrons.slot[f]).toBe(v);
      expect(snap.electrons.slot[f]).toBe(v);

      expect(Array.from(snap.electrons.bound)).toEqual(
        Array.from(cpu.electrons.bound),
      );
      expect(Array.from(snap.electrons.slot)).toEqual(
        Array.from(cpu.electrons.slot),
      );
      expect(Array.from(snap.slotOccupant)).toEqual(
        Array.from(cpu.bonds.slotOccupant),
      );

      const pFinalX =
        cpu.world.electronMass * snap.electrons.vx[f] +
        snap.nuclei.mass[nA] * snap.nuclei.vx[nA] +
        (nB >= 0 ? snap.nuclei.mass[nB] * snap.nuclei.vx[nB] : 0);
      const pFinalY =
        cpu.world.electronMass * snap.electrons.vy[f] +
        snap.nuclei.mass[nA] * snap.nuclei.vy[nA] +
        (nB >= 0 ? snap.nuclei.mass[nB] * snap.nuclei.vy[nB] : 0);

      expect(Math.abs(pFinalX - pInitialX)).toBeLessThan(1e-4);
      expect(Math.abs(pFinalY - pInitialY)).toBeLessThan(1e-4);
    } finally {
      gpu.destroy();
    }
  });

  it('conflict: deterministic arbitration picks lower index and is bit-identical', async () => {
    const cpu = new Engine(siliconStripScene(5), { surroundingsTemperature: 0.05 });
    const v = sharedVacancy(cpu);
    const anc = anchorOf(cpu, v);

    let f1 = farBound(cpu, anc, 3);
    detach(cpu, f1);
    let f2 = farBound(cpu, anc, 3, [f1]);
    detach(cpu, f2);

    if (f1 > f2) {
      const tmp = f1;
      f1 = f2;
      f2 = tmp;
    }

    cpu.electrons.x[f1] = anc.x + 0.05;
    cpu.electrons.y[f1] = anc.y;
    cpu.electrons.vx[f1] = 0;
    cpu.electrons.vy[f1] = 0;

    cpu.electrons.x[f2] = anc.x - 0.05;
    cpu.electrons.y[f2] = anc.y;
    cpu.electrons.vx[f2] = 0;
    cpu.electrons.vy[f2] = 0;

    const gpu = await WebGPUEngine.create(device, cpu);
    let snap1: GpuSnapshot;
    try {
      await gpu.syncTo(cpu);

      cpu.stageBondEvents();
      gpu.runStages(['bondEvents']);

      snap1 = await gpu.readSnapshot();

      expect(cpu.electrons.bound[f1]).toBe(1);
      expect(snap1.electrons.bound[f1]).toBe(1);
      expect(cpu.electrons.slot[f1]).toBe(v);
      expect(snap1.electrons.slot[f1]).toBe(v);

      expect(cpu.electrons.bound[f2]).toBe(0);
      expect(snap1.electrons.bound[f2]).toBe(0);
      expect(cpu.electrons.slot[f2]).toBe(-1);
      expect(snap1.electrons.slot[f2]).toBe(-1);

      expect(Array.from(snap1.electrons.bound)).toEqual(
        Array.from(cpu.electrons.bound),
      );
      expect(Array.from(snap1.electrons.slot)).toEqual(
        Array.from(cpu.electrons.slot),
      );
      expect(Array.from(snap1.slotOccupant)).toEqual(
        Array.from(cpu.bonds.slotOccupant),
      );
    } finally {
      gpu.destroy();
    }

    // Replay on a fresh GPU engine from identical state to verify bit-identical output
    const cpuCopy = new Engine(siliconStripScene(5), { surroundingsTemperature: 0.05 });
    detach(cpuCopy, f1);
    detach(cpuCopy, f2);
    cpuCopy.electrons.x[f1] = anc.x + 0.05;
    cpuCopy.electrons.y[f1] = anc.y;
    cpuCopy.electrons.vx[f1] = 0;
    cpuCopy.electrons.vy[f1] = 0;
    cpuCopy.electrons.x[f2] = anc.x - 0.05;
    cpuCopy.electrons.y[f2] = anc.y;
    cpuCopy.electrons.vx[f2] = 0;
    cpuCopy.electrons.vy[f2] = 0;

    const gpu2 = await WebGPUEngine.create(device, cpuCopy);
    try {
      gpu2.runStages(['bondEvents']);
      const snap2 = await gpu2.readSnapshot();

      expect(Array.from(new Uint8Array(snap1.slotOccupant.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.slotOccupant.buffer)),
      );
      expect(Array.from(new Uint8Array(snap1.electrons.bound.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.electrons.bound.buffer)),
      );
      expect(Array.from(new Uint8Array(snap1.electrons.slot.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.electrons.slot.buffer)),
      );
      expect(Array.from(new Uint8Array(snap1.electrons.vx.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.electrons.vx.buffer)),
      );
      expect(Array.from(new Uint8Array(snap1.electrons.vy.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.electrons.vy.buffer)),
      );
      expect(Array.from(new Uint8Array(snap1.nuclei.vx.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.nuclei.vx.buffer)),
      );
      expect(Array.from(new Uint8Array(snap1.nuclei.vy.buffer))).toEqual(
        Array.from(new Uint8Array(snap2.nuclei.vy.buffer)),
      );
    } finally {
      gpu2.destroy();
    }
  });

  it('hop reassigns bound electron to closer vacant adjacent slot', async () => {
    const cpu = new Engine(siliconStripScene(5), { surroundingsTemperature: 0.05 });
    const v = sharedVacancy(cpu);
    const vacSpot = v >> 1;
    const nA = cpu.bonds.spotA[vacSpot];
    const nB = cpu.bonds.spotB[vacSpot];

    const nucleiToCheck = nB >= 0 ? [nA, nB] : [nA];
    let h = -1;
    for (const n of nucleiToCheck) {
      for (let dir = 0; dir < 4; dir++) {
        const adjSpot = cpu.bonds.spotsOfNucleus[n * 4 + dir];
        if (adjSpot < 0 || adjSpot === vacSpot) continue;
        if (
          cpu.bonds.spotStiffness[adjSpot] !==
          cpu.bonds.spotStiffness[vacSpot]
        ) {
          continue;
        }
        const occ0 = cpu.bonds.slotOccupant[2 * adjSpot];
        if (occ0 >= 0) {
          h = occ0;
          break;
        }
        if (cpu.bonds.spotCapacity[adjSpot] === 2) {
          const occ1 = cpu.bonds.slotOccupant[2 * adjSpot + 1];
          if (occ1 >= 0) {
            h = occ1;
            break;
          }
        }
      }
      if (h >= 0) break;
    }
    expect(h).toBeGreaterThanOrEqual(0);

    const slotH = cpu.electrons.slot[h];
    const ancV = anchorOf(cpu, v);
    const ancH = anchorOf(cpu, slotH);

    cpu.electrons.x[h] = ancV.x + 0.25 * (ancH.x - ancV.x);
    cpu.electrons.y[h] = ancV.y + 0.25 * (ancH.y - ancV.y);

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      cpu.stageBondEvents();
      gpu.runStages(['bondEvents']);

      const snap = await gpu.readSnapshot();

      expect(cpu.electrons.slot[h]).toBe(v);
      expect(snap.electrons.slot[h]).toBe(v);

      expect(Array.from(snap.electrons.bound)).toEqual(
        Array.from(cpu.electrons.bound),
      );
      expect(Array.from(snap.electrons.slot)).toEqual(
        Array.from(cpu.electrons.slot),
      );
      expect(Array.from(snap.slotOccupant)).toEqual(
        Array.from(cpu.bonds.slotOccupant),
      );
    } finally {
      gpu.destroy();
    }
  });

  it('freeing frees bound electron pulled beyond threshold', async () => {
    const cpu = new Engine(siliconStripScene(5), { surroundingsTemperature: 0.05 });
    let b = -1;
    for (let i = 0; i < cpu.electrons.count; i++) {
      if (cpu.electrons.bound[i] === 1) {
        b = i;
        break;
      }
    }
    expect(b).toBeGreaterThanOrEqual(0);

    const slotB = cpu.electrons.slot[b];
    const ancB = anchorOf(cpu, slotB);
    cpu.electrons.x[b] = ancB.x + 1.5;
    cpu.electrons.y[b] = ancB.y;

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);

      cpu.stageBondEvents();
      gpu.runStages(['bondEvents']);

      const snap = await gpu.readSnapshot();

      expect(cpu.electrons.bound[b]).toBe(0);
      expect(snap.electrons.bound[b]).toBe(0);
      expect(cpu.electrons.slot[b]).toBe(-1);
      expect(snap.electrons.slot[b]).toBe(-1);
      expect(cpu.bonds.slotOccupant[slotB]).toBe(-1);
      expect(snap.slotOccupant[slotB]).toBe(-1);

      expect(Array.from(snap.electrons.bound)).toEqual(
        Array.from(cpu.electrons.bound),
      );
      expect(Array.from(snap.electrons.slot)).toEqual(
        Array.from(cpu.electrons.slot),
      );
      expect(Array.from(snap.slotOccupant)).toEqual(
        Array.from(cpu.bonds.slotOccupant),
      );
    } finally {
      gpu.destroy();
    }
  });

  it('invariants under load over 200 push+bondEvents steps', async () => {
    const cpu = new Engine(siliconStripScene(7), { surroundingsTemperature: 1.0 });
    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      for (let step = 1; step <= 200; step++) {
        gpu.runStages(['push', 'bondEvents']);
        if (step % 50 === 0) {
          const snap = await gpu.readSnapshot();

          // Every bound electron i: slotOccupant[slot[i]] === i
          for (let i = 0; i < snap.electrons.x.length; i++) {
            if (snap.electrons.bound[i] === 1) {
              const s = snap.electrons.slot[i];
              expect(s).toBeGreaterThanOrEqual(0);
              expect(snap.slotOccupant[s]).toBe(i);
            } else {
              expect(snap.electrons.slot[i]).toBe(-1);
            }
          }

          // Every occupied slot points to a bound electron with that slot
          for (let s = 0; s < snap.slotOccupant.length; s++) {
            const occ = snap.slotOccupant[s];
            if (occ >= 0) {
              expect(snap.electrons.bound[occ]).toBe(1);
              expect(snap.electrons.slot[occ]).toBe(s);
            }
          }

          // No capacity-1 spot has slot 1 occupied
          for (let sp = 0; sp < cpu.bonds.spotCount; sp++) {
            if (cpu.bonds.spotCapacity[sp] === 1) {
              expect(snap.slotOccupant[2 * sp + 1]).toBe(-1);
            }
          }
        }
      }
    } finally {
      gpu.destroy();
    }
  });

  it('P-contact hole injection in host-silicon mode matches CPU velocity and nuclear recoil momentum conservation', async () => {
    const scene = createScene(10, 6, 42);
    paintRect(scene, 2, 2, 5, 4, MaterialCode.Acceptor);
    paintRect(scene, 5, 2, 8, 4, MaterialCode.Metal);
    const cpu = new Engine(scene, {
      dx: 0.1,
      dt: 0.005,
      coreRadius: 0.4,
      coreRepulsion: 0.45,
      surroundingsTemperature: 0.01,
      heatExchangeRate: 0,
    });

    // Find a bound electron on the Acceptor site (x=4, y=2 or 3) adjacent to Metal (x=5)
    let targetElec = -1;
    let targetNuc = -1;
    for (let i = 0; i < cpu.electrons.count; i++) {
      if (cpu.electrons.bound[i] !== 1) continue;
      const slot = cpu.electrons.slot[i];
      const anc = anchorOf(cpu, slot);
      if (Math.floor(anc.x) === 4 && Math.floor(anc.y) === 2) {
        targetElec = i;
        targetNuc = cpu.bonds.spotA[slot >> 1];
        // Pull bound electron slightly toward Metal (+x direction, dx = 0.15 > 0.08)
        cpu.electrons.x[i] = anc.x + 0.15;
        cpu.electrons.y[i] = anc.y;
        cpu.electrons.vx[i] = 0.1;
        cpu.electrons.vy[i] = 0;
        cpu.nuclei.vx[targetNuc] = 0.02;
        cpu.nuclei.vy[targetNuc] = -0.01;
        break;
      }
    }
    expect(targetElec).toBeGreaterThanOrEqual(0);
    expect(targetNuc).toBeGreaterThanOrEqual(0);

    // Keep other free electrons away from the interface so this unit test isolates the single-carrier recoil
    for (let j = 0; j < cpu.electrons.count; j++) {
      if (j !== targetElec && cpu.electrons.bound[j] === 0) {
        cpu.electrons.x[j] = 7.5;
      }
    }

    const pBeforeX =
      cpu.world.electronMass * cpu.electrons.vx[targetElec] +
      cpu.nuclei.mass[targetNuc] * cpu.nuclei.vx[targetNuc];

    const gpu = await WebGPUEngine.create(device, cpu);
    try {
      await gpu.syncTo(cpu);
      cpu.stageBondEvents();
      gpu.runStages(['bondEvents']);

      const snap = await gpu.readSnapshot();

      expect(cpu.electrons.bound[targetElec]).toBe(0);
      expect(snap.electrons.bound[targetElec]).toBe(0);
      expect(snap.electrons.vx[targetElec]).toBeCloseTo(
        cpu.electrons.vx[targetElec],
        5,
      );
      expect(snap.nuclei.vx[targetNuc]).toBeCloseTo(
        cpu.nuclei.vx[targetNuc],
        5,
      );

      const pAfterGpuX =
        cpu.world.electronMass * snap.electrons.vx[targetElec] +
        snap.nuclei.mass[targetNuc] * snap.nuclei.vx[targetNuc];
      expect(pAfterGpuX).toBeCloseTo(pBeforeX, 4);
    } finally {
      gpu.destroy();
    }
  });

  it('Phase 3 parameterized materials: CPU and WebGPU match across metal, intrinsic, N-type, and P-type configurations and live bindingEnergy = 0 update', async () => {
    const s = createScene(6, 6, 7);
    paintRect(s, 1, 1, 5, 5, MaterialCode.Silicon);
    const w = {
      dx: 0.5,
      dt: 0.005,
      coreRadius: 0.5,
      dampedWall: true,
      surroundingsTemperature: 0.02,
      heatExchangeRate: 0,
    };

    try {
      // 1. Intrinsic semiconductor initially (valenceElectrons = 1, bondSlots = 1, bindingEnergy = 0.8),
      // then live-update bindingEnergy to 0.0 via updateMaterialSpec + gpu.updateMaterialTable()
      resetMaterialsToDefault();
      const cpu = new Engine(s, w);
      // Displace bound electrons slightly so springU > 0 when Ef is lowered to 0
      for (let i = 0; i < cpu.electrons.count; i++) {
        if (cpu.electrons.bound[i] === 1) {
          cpu.electrons.x[i] += 0.05;
        }
      }
      const gpu = await WebGPUEngine.create(device, cpu);
      try {
        await gpu.syncTo(cpu);

        updateMaterialSpec(MaterialCode.Silicon, { bindingEnergy: 0.0 });
        for (let sp = 0; sp < cpu.bonds.spotCount; sp++) {
          cpu.bonds.spotFreeingEnergy[sp] = 0.0;
        }
        gpu.updateMaterialTable();

        cpu.stageBondEvents();
        gpu.runStages(['bondEvents']);

        const snap = await gpu.readSnapshot();
        const cpuFree = Array.from(cpu.electrons.bound.subarray(0, cpu.electrons.count)).filter((b) => b === 0).length;
        const gpuFree = Array.from(snap.electrons.bound).filter((b) => b === 0).length;
        expect(cpuFree).toBe(16);
        expect(gpuFree).toBe(16);
      } finally {
        gpu.destroy();
      }

      // 2. N-type (valenceElectrons = 2, bondSlots = 1) and P-type (valenceElectrons = 0, bondSlots = 1) CPU/GPU parity
      for (const valenceElectrons of [2, 0, 1]) {
        resetMaterialsToDefault();
        updateMaterialSpec(MaterialCode.Silicon, {
          valenceElectrons,
          bondSlots: 1,
          bindingEnergy: 0.8,
        });
        const cpuMode = new Engine(s, w);
        const gpuMode = await WebGPUEngine.create(device, cpuMode);
        try {
          cpuMode.stageBondEvents();
          gpuMode.runStages(['bondEvents']);
          const snapMode = await gpuMode.readSnapshot();
          expect(Array.from(snapMode.electrons.bound)).toEqual(
            Array.from(cpuMode.electrons.bound.subarray(0, cpuMode.electrons.count)),
          );
          expect(Array.from(snapMode.slotOccupant)).toEqual(
            Array.from(cpuMode.bonds.slotOccupant),
          );
        } finally {
          gpuMode.destroy();
        }
      }
    } finally {
      resetMaterialsToDefault();
    }
  });
});
