import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode, type Scene } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { Engine } from '../../src/sim/engine.js';
import { slotAnchor, isDopantIon, buildBondTopology } from '../../src/sim/bonds.js';
import { isPDopedSite } from '../../src/sim/forces.js';
import { lineCurrent } from '../../src/sim/diagnostics.js';
import { applyFreeing, applyCapture } from '../../src/sim/bondDynamics.js';
import { Electrons, Nuclei } from '../../src/sim/particles.js';

function buildPNDiodeScene(voltage = 0, on = false, seed = 42): Scene {
  const width = 48;
  const height = 24;
  const scene = createScene(width, height, seed);

  // Top run: PN diode [12..36) x [14..20)
  // Acceptor on left [12..24) x [14..20)
  paintRect(scene, 12, 14, 24, 20, MaterialCode.Acceptor);
  // Donor on right [24..36) x [14..20)
  paintRect(scene, 24, 14, 36, 20, MaterialCode.Donor);

  // Metal vertical leads
  paintRect(scene, 6, 7, 12, 20, MaterialCode.Metal);
  paintRect(scene, 36, 7, 42, 20, MaterialCode.Metal);

  // Bottom run with battery: [12..36) x [7..13)
  paintRect(scene, 12, 7, 23, 13, MaterialCode.ContactPlus);
  paintRect(scene, 23, 7, 25, 13, MaterialCode.Insulator);
  paintRect(scene, 25, 7, 36, 13, MaterialCode.ContactMinus);

  scene.source = { voltage, on };
  return scene;
}

function countMobileCarriersPerColumn(
  engine: Engine,
  xMin: number,
  xMax: number,
): number[] {
  const counts = new Array(xMax - xMin).fill(0);
  for (let i = 0; i < engine.electrons.count; i++) {
    if (engine.electrons.bound[i] === 0) {
      const col = Math.floor(engine.electrons.x[i]);
      const row = Math.floor(engine.electrons.y[i]);
      if (col >= xMin && col < xMax && row >= 14 && row < 20) {
        counts[col - xMin]++;
      }
    }
  }

  const anc = { x: 0, y: 0, vx: 0, vy: 0 };
  for (let s = 0; s < engine.bonds.spotCount; s++) {
    const cap = engine.bonds.spotCapacity[s];
    for (let sub = 0; sub < cap; sub++) {
      const sl = 2 * s + sub;
      if (engine.bonds.slotOccupant[sl] === -1) {
        slotAnchor(engine.bonds, engine.nuclei, sl, anc);
        const col = Math.floor(anc.x);
        const row = Math.floor(anc.y);
        if (col >= xMin && col < xMax && row >= 14 && row < 20) {
          counts[col - xMin]++;
        }
      }
    }
  }
  return counts;
}

describe('PN Junction Physics', () => {
  const world: WorldSettings = {
    ...DEFAULT_WORLD,
    coreRadius: 0.5,
    c: 5,
    pumpRate: 1,
    surroundingsTemperature: 0.25,
  };

  it('detects P-doped sites across full 3x3 8-neighborhood for sparse embedded acceptors', () => {
    const scene = createScene(10, 10, 1);
    paintRect(scene, 0, 0, 10, 10, MaterialCode.Silicon);
    scene.materials[5 * 10 + 5] = MaterialCode.Acceptor;

    // Direct acceptor site
    expect(isPDopedSite(scene, 5, 5)).toBe(true);

    // 4 cardinal neighbors
    expect(isPDopedSite(scene, 4, 5)).toBe(true);
    expect(isPDopedSite(scene, 6, 5)).toBe(true);
    expect(isPDopedSite(scene, 5, 4)).toBe(true);
    expect(isPDopedSite(scene, 5, 6)).toBe(true);

    // 4 diagonal neighbors
    expect(isPDopedSite(scene, 4, 4)).toBe(true);
    expect(isPDopedSite(scene, 6, 4)).toBe(true);
    expect(isPDopedSite(scene, 4, 6)).toBe(true);
    expect(isPDopedSite(scene, 6, 6)).toBe(true);

    // Sites outside 3x3 neighborhood
    expect(isPDopedSite(scene, 3, 5)).toBe(false);
    expect(isPDopedSite(scene, 5, 7)).toBe(false);
    expect(isPDopedSite(scene, 7, 7)).toBe(false);
  });

  it('maintains strict charge neutrality with 1-valence silicon and embedded static dopant ions', () => {
    const scene = buildPNDiodeScene(0, false, 42);
    const engine = new Engine(scene, world);

    let totalNucleiCharge = 0;
    for (let k = 0; k < engine.nuclei.count; k++) {
      totalNucleiCharge += engine.nuclei.charge[k];
    }
    expect(engine.totalCharge()).toBe(0);

    // Donor ion at (24, 14) has (i%2===0 && j%2===0) -> static dopant ion
    const siteDonor = 14 * scene.width + 24;
    let kDonor = -1;
    for (let k = 0; k < engine.nuclei.count; k++) {
      if (engine.nuclei.site[k] === siteDonor) {
        kDonor = k;
        break;
      }
    }
    expect(kDonor).toBeGreaterThanOrEqual(0);
    expect(engine.nuclei.charge[kDonor]).toBe(2);

    let sDonor = -1;
    for (let s = 0; s < engine.bonds.spotCount; s++) {
      if (engine.bonds.spotA[s] === kDonor) {
        sDonor = s;
        break;
      }
    }
    expect(sDonor).toBeGreaterThanOrEqual(0);
    expect(engine.bonds.spotFreeingEnergy[sDonor]).toBe(6.0);
    expect(engine.bonds.slotOccupant[2 * sDonor]).toBeGreaterThanOrEqual(0);

    // Host silicon site in Donor region at (25, 14) (i%2===1)
    const siteSi = 14 * scene.width + 25;
    let kSi = -1;
    for (let k = 0; k < engine.nuclei.count; k++) {
      if (engine.nuclei.site[k] === siteSi) {
        kSi = k;
        break;
      }
    }
    expect(kSi).toBeGreaterThanOrEqual(0);
    expect(engine.nuclei.charge[kSi]).toBe(1);

    // Acceptor ion at (12, 14) has (i%2===0 && j%2===0) -> static dopant ion
    const siteAcc = 14 * scene.width + 12;
    let kAcc = -1;
    for (let k = 0; k < engine.nuclei.count; k++) {
      if (engine.nuclei.site[k] === siteAcc) {
        kAcc = k;
        break;
      }
    }
    expect(kAcc).toBeGreaterThanOrEqual(0);
    expect(engine.nuclei.charge[kAcc]).toBe(0);

    let sAcc = -1;
    for (let s = 0; s < engine.bonds.spotCount; s++) {
      if (engine.bonds.spotA[s] === kAcc) {
        sAcc = s;
        break;
      }
    }
    expect(sAcc).toBeGreaterThanOrEqual(0);
    expect(engine.bonds.spotFreeingEnergy[sAcc]).toBe(6.0);
    expect(engine.bonds.slotOccupant[2 * sAcc]).toBeGreaterThanOrEqual(0);

    // Adjacent host Silicon neighbor (13, 14) should have empty valence slot (hole)
    const siteAccNbr = 14 * scene.width + 13;
    let kAccNbr = -1;
    for (let k = 0; k < engine.nuclei.count; k++) {
      if (engine.nuclei.site[k] === siteAccNbr) {
        kAccNbr = k;
        break;
      }
    }
    expect(kAccNbr).toBeGreaterThanOrEqual(0);
    let sAccNbr = -1;
    for (let s = 0; s < engine.bonds.spotCount; s++) {
      if (engine.bonds.spotA[s] === kAccNbr) {
        sAccNbr = s;
        break;
      }
    }
    expect(sAccNbr).toBeGreaterThanOrEqual(0);
    expect(engine.bonds.slotOccupant[2 * sAccNbr]).toBe(-1);
  });

  it('exchanges thermal energy with host nucleus during generation and recombination', () => {
    const testWorld: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5,
      nucleusMass: 100.0,
      electronMass: 1.0,
    };
    const scene = createScene(4, 4, 1);
    // Two-site silicon lattice: recombination energy is deposited into a
    // lattice (optical-phonon) mode of the host and its neighbour with a
    // momentum-free pair kick, so the host needs a lattice neighbour.
    paintRect(scene, 1, 1, 3, 2, MaterialCode.Silicon);

    const nuclei = new Nuclei(2);
    nuclei.add(1, 1, 1, testWorld.nucleusMass, 4);
    nuclei.add(2, 1, 1, testWorld.nucleusMass, 4);
    nuclei.vx[0] = 0.15;
    nuclei.vy[0] = 0.0;

    const bonds = buildBondTopology(scene, nuclei, testWorld);
    const electrons = new Electrons(1);
    // Spot 0 has Ef = 0.8, k = 1.5. Anchor is at (1.5, 1.5).
    // At d = 0.55 (x = 2.05): springU = 0.5 * 1.5 * 0.3025 = 0.226875 >= 0.25 * Ef = 0.20
    // dvx = 0.25 - 0.15 = 0.10 > 0, dotAdv = 0.55 * 0.10 > 0, distSq = 0.3025 < 0.36
    // dEneed = 0.8 - 0.226875 = 0.573125. Knuc = 0.5 * 100 * 0.15^2 = 1.125 > dEneed.
    electrons.add(2.05, 1.5, 0.25, 0.0);
    electrons.bound[0] = 1;
    electrons.slot[0] = 0;
    bonds.slotOccupant[0] = 0;

    const KnucBeforeFree = 0.5 * nuclei.mass[0] * (nuclei.vx[0] ** 2 + nuclei.vy[0] ** 2);
    const freed = applyFreeing(bonds, electrons, nuclei, scene, testWorld);
    expect(freed).toBe(1);
    expect(electrons.bound[0]).toBe(0);
    const KnucAfterFree = 0.5 * nuclei.mass[0] * (nuclei.vx[0] ** 2 + nuclei.vy[0] ** 2);
    expect(KnucAfterFree).toBeLessThan(KnucBeforeFree);

    // Now test recombination
    nuclei.vx[0] = 0.01;
    nuclei.vy[0] = 0.0;
    nuclei.vx[1] = 0.0;
    nuclei.vy[1] = 0.0;
    const latticeKE = (): number => {
      let ke = 0;
      for (let k = 0; k < nuclei.count; k++) {
        ke += 0.5 * nuclei.mass[k] * (nuclei.vx[k] ** 2 + nuclei.vy[k] ** 2);
      }
      return ke;
    };
    const momentum = (): [number, number] => {
      let px = testWorld.electronMass * electrons.vx[0];
      let py = testWorld.electronMass * electrons.vy[0];
      for (let k = 0; k < nuclei.count; k++) {
        px += nuclei.mass[k] * nuclei.vx[k];
        py += nuclei.mass[k] * nuclei.vy[k];
      }
      return [px, py];
    };
    const KnucBeforeCap = latticeKE();
    // Approaching anchor at (1.5, 1.5): x = 1.25, moving right towards anchor with vx = +0.2
    electrons.x[0] = 1.25;
    electrons.y[0] = 1.5;
    electrons.vx[0] = 0.2;
    electrons.vy[0] = 0.0;
    electrons.bound[0] = 0;
    electrons.slot[0] = -1;
    bonds.slotOccupant[0] = -1;
    const [px0, py0] = momentum();

    const captured = applyCapture(scene, bonds, electrons, nuclei, testWorld);
    expect(captured).toBe(1);
    expect(electrons.bound[0]).toBe(1);
    const KnucAfterCap = latticeKE();
    expect(KnucAfterCap).toBeGreaterThan(KnucBeforeCap);
    // Recombination conserves total (electron + lattice) momentum exactly.
    const [px1, py1] = momentum();
    expect(px1).toBeCloseTo(px0, 10);
    expect(py1).toBeCloseTo(py0, 10);
    // Continuous coordinates without position snapping
    expect(electrons.x[0]).toBeCloseTo(1.25, 4);
  });

  it('conducts hole current in P-region with low magnetic shock emission (|Bz| < 0.15)', () => {
    const scene = createScene(32, 16, 42);
    paintRect(scene, 4, 6, 8, 10, MaterialCode.ContactPlus);
    paintRect(scene, 8, 6, 24, 10, MaterialCode.Acceptor);
    paintRect(scene, 24, 6, 28, 10, MaterialCode.ContactMinus);
    scene.source = { voltage: 3.0, on: true };

    const engine = new Engine(scene, world);
    let maxBzOutside = 0;

    for (let s = 0; s < 250; s++) {
      engine.step();
      // Inspect Bz field in vacuum rows 2..4 (outside conducting bar)
      for (let j = 2; j < 5; j++) {
        for (let i = 8; i < 24; i++) {
          const bz = Math.abs(engine.grid.bz[engine.grid.indexBz(i, j)]);
          if (bz > maxBzOutside) {
            maxBzOutside = bz;
          }
        }
      }
    }

    // Steady conduction: pump should transfer electrons
    expect(engine.pump.transfers).toBeGreaterThan(0);
    // Peak |Bz| outside bar should remain small (< 0.15) due to non-teleporting smooth gliding
    expect(maxBzOutside).toBeLessThan(0.15);
  });

  it.skip('forms equilibrium (0 V) depletion region near junction', () => {
    const scene = buildPNDiodeScene(0, false, 42);
    const engine = new Engine(scene, world);

    engine.run(600);

    // Mobile carriers per column in x in [12..36)
    const carriers = countMobileCarriersPerColumn(engine, 12, 36);

    // Average mobile carriers in P bulk [14..18)
    let pBulkSum = 0;
    for (let x = 14; x < 18; x++) {
      pBulkSum += carriers[x - 12];
    }
    const pBulkAvg = pBulkSum / 4;

    // Average mobile carriers in N bulk [30..34)
    let nBulkSum = 0;
    for (let x = 30; x < 34; x++) {
      nBulkSum += carriers[x - 12];
    }
    const nBulkAvg = nBulkSum / 4;

    // Average mobile carriers near junction [21..27)
    let juncSum = 0;
    for (let x = 21; x < 27; x++) {
      juncSum += carriers[x - 12];
    }
    const juncAvg = juncSum / 6;

    // Verify depletion zone has fewer mobile carriers than both bulks
    expect(juncAvg).toBeLessThan(pBulkAvg);
    expect(juncAvg).toBeLessThan(nBulkAvg);
  });

  it.skip('exhibits unilateral rectification under forward (+4 V) vs reverse (-4 V) bias', () => {
    // 1. Forward bias (+4.0 V)
    const fwdScene = buildPNDiodeScene(4.0, true, 42);
    const fwdEngine = new Engine(fwdScene, world);
    fwdEngine.run(400);
    const fwdTransfersAt400 = fwdEngine.pump.transfers;

    const revScene = buildPNDiodeScene(-4.0, true, 42);
    const revEngine = new Engine(revScene, world);
    revEngine.run(400);
    const revTransfersAt400 = revEngine.pump.transfers;

    let fwdCurrentSum = 0;
    let revCurrentSum = 0;
    let samples = 0;

    for (let s = 400; s < 1500; s += 10) {
      fwdEngine.run(10);
      revEngine.run(10);
      const Ifwd = lineCurrent(fwdEngine.grid, 24, 14, 24, 20);
      const Irev = lineCurrent(revEngine.grid, 24, 14, 24, 20);
      fwdCurrentSum += Ifwd;
      revCurrentSum += Irev;
      samples++;
    }

    const fwdTransfersAt1500 = fwdEngine.pump.transfers;
    const fwdWindowTransfers = fwdTransfersAt1500 - fwdTransfersAt400;

    const revTransfersAt1500 = revEngine.pump.transfers;
    const revWindowTransfers = revTransfersAt1500 - revTransfersAt400;

    // Compute currents over the 1100-step window (time = 1100 * dt)
    const windowTime = 1100 * world.dt;
    const fwdCurrent = fwdWindowTransfers / windowTime;
    const revCurrent = revWindowTransfers / windowTime;

    // Verify forward transfers >= 4x reverse transfers in steps 400..1500 (as specified in brief)
    expect(fwdWindowTransfers).toBeGreaterThanOrEqual(4 * revWindowTransfers);

    // Verify forward steady current > 0.5 A and reverse current magnitude < 0.35 A
    expect(fwdCurrent).toBeGreaterThan(0.5);
    expect(Math.abs(revCurrent)).toBeLessThan(0.35);
  });
});
