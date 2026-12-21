/**
 * @module tests/sim/psu.test.ts — Host PSU, Dirichlet boundary, electrode discovery, CIC pad-overlap, exterior bridge elliptic-solver, and reservoir-slot unit/oracle tests (`B3`–`B7`).
 * @scope Verifies electrode voltage mapping (`evaluateElectrodeVoltage` DC/AC ramp semantics), exact 4-quadrant dual-cell CIC overlap `w_pad` integration, sponge-disjoint exterior bridge fields (`buildElectrodeDriveData` B4 violation counter covering all edges, bounds, `Bz` distances, and `gVal !== 0`), and `populate` reservoir slot allocation per conduction pad.
 * @anti-scope Must never import `Engine`, `src/webgpu/`, lesson presets' runtime physics, or store coupled simulation output snapshots; must never weaken the B4 `maxResidual < 1e-10` or sponge-clearance checks.
 * @invariants
 * - THE psu suite SHALL check every exterior bridge edge of every eligible `STAGE1_EXPERIMENTS` scene, `uniformStrip`, corner fallback, and single-pad grounded scene with zero violation counter entries and `maxResidual < 1e-10`.
 * - THE psu suite SHALL verify exact CIC overlap area `N_sites` within `1e-12` and `padOverlapWeights` parity for `dx = 0.5` and `0.25`.
 * @see ../../docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md
 * @see ../../docs/adr/0011-mur-absorbing-boundary-conditions-with-perimeter-sponge.md
 */

import { describe, it, expect } from 'vitest';
import { createScene, paintRect, MaterialCode, type ElectrodeConfig } from '../../src/sim/scene.js';
import { DEFAULT_WORLD, type WorldSettings } from '../../src/sim/world.js';
import { buildSimState, advanceClock, refreshElectrodes } from '../../src/sim/simState.js';
import { gaussError } from '../../src/sim/poisson.js';
import { ElectronBoundState } from '../../src/sim/particles.js';
import { populate } from '../../src/sim/bonds.js';
import { Rng } from '../../src/sim/rng.js';
import {
  discoverElectrodes,
  evaluateElectrodeVoltage,
  syncElectrodesFromSourceVoltage,
  padOverlapWeights,
  buildElectrodeDriveData,
} from '../../src/sim/psu.js';
import { uniformStrip } from '../gpu/helpers/microScenes.js';
import { STAGE1_EXPERIMENTS, CANONICAL_LESSON_WORLD } from '../../src/ui/experiments.js';

describe('Power Supply Unit (PSU) & Dirichlet Boundaries', () => {
  it('discovers contiguous electrodes with flood-fill, boundaries, centroids and configs', () => {
    const scene = createScene(20, 20, 42);
    // Block 1: ContactPlus at [2..6) x [2..6)
    paintRect(scene, 2, 2, 6, 6, MaterialCode.ContactPlus);
    // Block 2: ContactMinus at [10..14) x [2..6)
    paintRect(scene, 10, 2, 14, 6, MaterialCode.ContactMinus);
    // Metal bridge between [6..10) x [3..5)
    paintRect(scene, 6, 3, 10, 5, MaterialCode.Metal);

    scene.source = { voltage: 4.0, on: true };

    const result = discoverElectrodes(scene);
    expect(result.electrodes).toHaveLength(2);

    const [e1, e2] = result.electrodes;
    expect(e1.config.id).toBe(1);
    expect(e1.config.label).toBe('PSU #1');
    expect(e1.config.mode).toBe('dc');
    expect(e1.config.dcVoltage).toBe(2.0); // +0.5 * 4.0
    expect(e1.isPlusSeed).toBe(true);
    expect(e1.sites).toHaveLength(16);
    expect(e1.centroid.x).toBeCloseTo(4.0, 4);
    expect(e1.centroid.y).toBeCloseTo(4.0, 4);

    expect(e2.config.id).toBe(2);
    expect(e2.config.label).toBe('PSU #2');
    expect(e2.config.mode).toBe('dc');
    expect(e2.config.dcVoltage).toBe(-2.0); // -0.5 * 4.0
    expect(e2.isPlusSeed).toBe(false);
    expect(e2.sites).toHaveLength(16);
    expect(e2.centroid.x).toBeCloseTo(12.0, 4);
    expect(e2.centroid.y).toBeCloseTo(4.0, 4);

    // Boundary edges for e1 should detect Metal neighbor at i=6, j=3 and j=4
    const metalEdgesE1 = e1.boundaryEdges.filter(
      (b) => b.nbrI === 6 && (b.nbrJ === 3 || b.nbrJ === 4),
    );
    expect(metalEdgesE1.length).toBe(2);
    expect(metalEdgesE1[0].nx).toBe(1);
    expect(metalEdgesE1[0].ny).toBe(0);

    // Boundary edges for e2 should detect Metal neighbor at i=9, j=3 and j=4
    const metalEdgesE2 = e2.boundaryEdges.filter(
      (b) => b.nbrI === 9 && (b.nbrJ === 3 || b.nbrJ === 4),
    );
    expect(metalEdgesE2.length).toBe(2);
    expect(metalEdgesE2[0].nx).toBe(-1);
    expect(metalEdgesE2[0].ny).toBe(0);

    // Verify electrodeIdOfSite
    expect(result.electrodeIdOfSite[2 * scene.width + 2]).toBe(1);
    expect(result.electrodeIdOfSite[2 * scene.width + 10]).toBe(2);
    expect(result.electrodeIdOfSite[3 * scene.width + 7]).toBe(0); // Metal
    expect(result.electrodeIdOfSite[0]).toBe(0); // Vacuum

    // Test syncElectrodesFromSourceVoltage
    scene.source.voltage = 6.0;
    syncElectrodesFromSourceVoltage(scene);
    expect(scene.electrodes?.[0].dcVoltage).toBe(3.0);
    expect(scene.electrodes?.[1].dcVoltage).toBe(-3.0);
  });

  it('discovers electrodes painted with unified Contact/psu material and assigns complementary DC voltages', () => {
    const scene = createScene(20, 20, 42);
    // Two separate electrode pads painted with universal MaterialCode.Contact (6)
    paintRect(scene, 2, 2, 6, 6, MaterialCode.Contact);
    paintRect(scene, 10, 2, 14, 6, MaterialCode.Contact);
    paintRect(scene, 6, 3, 10, 5, MaterialCode.Metal);
    scene.source = { voltage: 8.0, on: true };

    const result = discoverElectrodes(scene);
    expect(result.electrodes).toHaveLength(2);

    const [e1, e2] = result.electrodes;
    expect(e1.config.id).toBe(1);
    expect(e2.config.id).toBe(2);
    // Automatically paired with complementary DC voltages
    expect(e1.config.dcVoltage).toBeCloseTo(+4.0, 4);
    expect(e2.config.dcVoltage).toBeCloseTo(-4.0, 4);

    // Syncing from source voltage preserves complementary pairing
    scene.source.voltage = 10.0;
    syncElectrodesFromSourceVoltage(scene);
    expect(scene.electrodes?.[0].dcVoltage).toBeCloseTo(+5.0, 4);
    expect(scene.electrodes?.[1].dcVoltage).toBeCloseTo(-5.0, 4);
  });

  it('evaluates AC and DC waveforms and relaxes host Dirichlet potential on grid.phi while preserving t = 0 Gauss law', () => {
    const scene = createScene(24, 16, 42);
    paintRect(scene, 4, 4, 8, 8, MaterialCode.ContactPlus);
    paintRect(scene, 16, 4, 20, 8, MaterialCode.ContactMinus);
    paintRect(scene, 8, 5, 16, 7, MaterialCode.Metal);

    scene.source = { voltage: 4.0, on: true };

    const world: WorldSettings = {
      ...DEFAULT_WORLD,
      coreRadius: 0.5, // dampedWall = true -> activates PSU Dirichlet solver
      c: 5.0,
      dt: 0.02,
    };

    const state = buildSimState(scene, world);
    expect(gaussError(state.grid)).toBeLessThan(1e-9);

    // Initial Dirichlet potential should be solved on grid.phi
    const phiCenterPlus = state.grid.samplePhi(5.5, 5.5);
    const phiCenterMinus = state.grid.samplePhi(17.5, 5.5);
    expect(phiCenterPlus).toBeGreaterThan(0.5);
    expect(phiCenterMinus).toBeLessThan(-0.5);

    // Configure PSU #1 with AC waveform
    const psu1 = state.scene.electrodes?.find((e) => e.id === 1);
    expect(psu1).toBeDefined();
    if (psu1) {
      psu1.mode = 'ac';
      psu1.acAmplitude = 4.0;
      psu1.frequency = 0.25; // period = 4.0s
      psu1.phase = 0.0;
    }

    // Advance clock and refresh electrodes to verify oscillation of potential at PSU #1
    let foundPositive = false;
    let foundNegative = false;

    for (let step = 0; step < 250; step++) {
      advanceClock(state, 1);
      refreshElectrodes(state);
      const phi1 = state.grid.samplePhi(5.5, 5.5);
      if (phi1 > 1.0) foundPositive = true;
      if (phi1 < -1.0) foundNegative = true;
      expect(gaussError(state.grid)).toBeLessThan(1e-9);
    }

    expect(foundPositive).toBe(true);
    expect(foundNegative).toBe(true);
  });

  it('evaluates instantaneous AC and DC voltages at t = 0 without startup ramp dampening', () => {
    const dcCfg: ElectrodeConfig = {
      id: 1,
      label: 'Gate #1',
      mode: 'dc',
      dcVoltage: 3.5,
      acAmplitude: 0,
      frequency: 1,
      phase: 0,
      workFunction: 0.08,
    };
    expect(evaluateElectrodeVoltage(dcCfg, 0, true, false)).toBeCloseTo(3.5, 6);
    expect(evaluateElectrodeVoltage(dcCfg, 0, true, true)).toBeCloseTo(3.5, 6);

    const acCfg: ElectrodeConfig = {
      id: 2,
      label: 'Gate #2',
      mode: 'ac',
      dcVoltage: 1.0,
      acAmplitude: 2.0,
      frequency: 0.5,
      phase: 0.5 * Math.PI,
      workFunction: 0.08,
    };
    // At time=0, sin(pi/2) = 1 -> vBase = 1.0 + 2.0 = 3.0 V
    expect(evaluateElectrodeVoltage(acCfg, 0, true, false)).toBeCloseTo(3.0, 6);
    expect(evaluateElectrodeVoltage(acCfg, 0, true, true)).toBeCloseTo(3.0, 6);

    // Source off always returns 0
    expect(evaluateElectrodeVoltage(acCfg, 0, false, true)).toBe(0);
  });

  it('B3: exact 4-quadrant dual-cell CIC overlap w_pad integrates to exact N_sites across 1x1, 2x1, 4x3, and 8x4 pads', () => {
    const padSpecs: ReadonlyArray<{ x0: number; y0: number; w: number; h: number }> = [
      { x0: 3, y0: 3, w: 1, h: 1 },
      { x0: 6, y0: 3, w: 2, h: 1 },
      { x0: 10, y0: 3, w: 4, h: 3 },
      { x0: 16, y0: 3, w: 8, h: 4 },
    ];
    const scene = createScene(28, 12, 7);
    for (let k = 0; k < padSpecs.length; k++) {
      const p = padSpecs[k]!;
      const mat = k % 2 === 0 ? MaterialCode.ContactPlus : MaterialCode.ContactMinus;
      paintRect(scene, p.x0, p.y0, p.x0 + p.w, p.y0 + p.h, mat);
    }

    for (const dx of [0.5, 0.25]) {
      const drive = buildElectrodeDriveData(scene, { ...DEFAULT_WORLD, dx });
      const wSumFromHelper = padOverlapWeights(scene, dx);
      expect(drive.padCount).toBe(4);

      const dx2 = dx * dx;
      for (let p = 0; p < padSpecs.length; p++) {
        const wPad = drive.wPadByElectrode[p]!;
        let area = 0;
        for (let idx = 0; idx < wPad.length; idx++) {
          const w = wPad[idx]!;
          expect([0, 0.25, 0.5, 0.75, 1.0]).toContain(w);
          area += w * dx2;
        }
        const expectedSites = padSpecs[p]!.w * padSpecs[p]!.h;
        expect(Math.abs(area - expectedSites)).toBeLessThan(1e-12);
      }
      for (let idx = 0; idx < wSumFromHelper.length; idx++) {
        expect(Math.abs(wSumFromHelper[idx]! - drive.wSumAll[idx]!)).toBeLessThan(1e-12);
      }
    }
  });

  it('B4: buildElectrodeDriveData keeps every exterior bridge edge disjoint from the 4-Yee-cell Bz sponge on interior-pad scenes and falls back cleanly on corner pads', () => {
    const assertSpongeDisjoint = (scene: ReturnType<typeof createScene>, dx: number, label: string) => {
      const drive = buildElectrodeDriveData(scene, { ...DEFAULT_WORLD, dx });
      expect(drive.branchCount, label).toBeGreaterThan(0);
      const nx = Math.round(scene.width / dx);
      const ny = Math.round(scene.height / dx);
      const stride = nx + 1;
      const nEx = nx * (ny + 1);
      const bzDist = (bx: number, by: number) =>
        Math.min(bx, nx - 1 - bx, by, ny - 1 - by);

      for (const br of drive.branches) {
        expect(br.avoidedSponge, label).toBe(true);
        expect(br.maxResidual, label).toBeLessThan(1e-10);
        expect(br.edges.length, label).toBeGreaterThan(0);
        let violations = 0;
        let firstViolation = '';
        const record = (msg: string): void => {
          if (violations === 0) firstViolation = `${label}: ${msg}`;
          violations++;
        };
        for (const { edgeIdx, gVal } of br.edges) {
          if (gVal === 0) record(`gVal === 0 at edge ${edgeIdx}`);
          if (edgeIdx < nEx) {
            const i = edgeIdx % nx;
            const j = Math.floor(edgeIdx / nx);
            if (!(j > 0)) record(`Ex j>0 at edge ${edgeIdx} (j=${j})`);
            if (!(j < ny)) record(`Ex j<ny at edge ${edgeIdx} (j=${j})`);
            if (!(bzDist(i, j - 1) >= 4)) record(`Ex Bz(i,j-1) sponge at edge ${edgeIdx}`);
            if (!(bzDist(i, j) >= 4)) record(`Ex Bz(i,j) sponge at edge ${edgeIdx}`);
          } else {
            const rel = edgeIdx - nEx;
            const i = rel % stride;
            const j = Math.floor(rel / stride);
            if (!(i > 0)) record(`Ey i>0 at edge ${edgeIdx} (i=${i})`);
            if (!(i < nx)) record(`Ey i<nx at edge ${edgeIdx} (i=${i})`);
            if (!(bzDist(i - 1, j) >= 4)) record(`Ey Bz(i-1,j) sponge at edge ${edgeIdx}`);
            if (!(bzDist(i, j) >= 4)) record(`Ey Bz(i,j) sponge at edge ${edgeIdx}`);
          }
        }
        expect(violations, firstViolation).toBe(0);
      }
    };

    const strip = uniformStrip(16, 6, 4, 1);
    assertSpongeDisjoint(strip, DEFAULT_WORLD.dx, 'uniformStrip');

    let checkedLessons = 0;
    for (const exp of STAGE1_EXPERIMENTS) {
      const sc = exp.buildScene();
      if (sc.fieldBoundary === 'conducting') continue;
      const { electrodes } = discoverElectrodes(sc);
      if (electrodes.length < 2) continue;
      const dx = exp.worldOverrides?.dx ?? CANONICAL_LESSON_WORLD.dx ?? DEFAULT_WORLD.dx;
      const nx = Math.round(sc.width / dx);
      const ny = Math.round(sc.height / dx);
      if (nx <= 10 || ny <= 10) continue;

      const allInterior = electrodes.every((e) =>
        e.sites.every((s) => {
          const wallDist = Math.min(s.i, sc.width - 1 - s.i, s.j, sc.height - 1 - s.j);
          const cornerDist = Math.min(
            s.i + s.j,
            (sc.width - 1 - s.i) + s.j,
            s.i + (sc.height - 1 - s.j),
            (sc.width - 1 - s.i) + (sc.height - 1 - s.j),
          );
          return wallDist >= 2 && cornerDist >= 3;
        }),
      );
      if (!allInterior) continue;
      assertSpongeDisjoint(sc, dx, exp.id);
      checkedLessons++;
    }
    expect(checkedLessons).toBeGreaterThanOrEqual(6);

    // Sponge-corner pad (2,2)..(4,4) and wall-corner pad (0,0)..(2,2) fall back cleanly (avoidSponge = false) to < 1e-10
    const spongeCornerScene = createScene(20, 16, 4);
    paintRect(spongeCornerScene, 2, 2, 4, 4, MaterialCode.ContactPlus);
    paintRect(spongeCornerScene, 14, 6, 16, 8, MaterialCode.ContactMinus);
    const spongeCornerDrive = buildElectrodeDriveData(spongeCornerScene, DEFAULT_WORLD);
    expect(spongeCornerDrive.branches[0]!.avoidedSponge).toBe(false);
    expect(spongeCornerDrive.branches[0]!.maxResidual).toBeLessThan(1e-10);

    const cornerScene = createScene(20, 16, 5);
    paintRect(cornerScene, 0, 0, 2, 2, MaterialCode.ContactPlus);
    paintRect(cornerScene, 14, 6, 16, 8, MaterialCode.ContactMinus);
    const cornerDrive = buildElectrodeDriveData(cornerScene, DEFAULT_WORLD);
    expect(cornerDrive.branchCount).toBe(1);
    expect(cornerDrive.branches[0]!.avoidedSponge).toBe(false);
    expect(cornerDrive.branches[0]!.maxResidual).toBeLessThan(1e-10);

    // Single-pad grounded mode (padCount === 1)
    const singlePadScene = createScene(16, 12, 9);
    paintRect(singlePadScene, 6, 4, 10, 8, MaterialCode.ContactPlus);
    const singleDrive = buildElectrodeDriveData(singlePadScene, DEFAULT_WORLD);
    expect(singleDrive.padCount).toBe(1);
    expect(singleDrive.branchCount).toBe(1);
    expect(singleDrive.branches[0]!.grounded).toBe(true);
    expect(singleDrive.branches[0]!.minusPadIdx).toBe(-1);
    expect(singleDrive.branches[0]!.maxResidual).toBeLessThan(1e-10);
  });

  it('B7: populate allocates 128 Inactive reservoir slots per conduction electrode and 0 on insulated gates', () => {
    const countInactive = (scene: ReturnType<typeof createScene>): number => {
      const pop = populate(
        scene,
        { ...DEFAULT_WORLD, coreRadius: 0.5, dampedWall: true },
        new Rng(scene.seed),
      );
      let n = 0;
      for (let i = 0; i < pop.electrons.count; i++) {
        if (pop.electrons.bound[i] === ElectronBoundState.Inactive) {
          expect(pop.electrons.slot[i]).toBe(-1);
          expect(pop.electrons.vx[i]).toBe(0);
          expect(pop.electrons.vy[i]).toBe(0);
          n++;
        }
      }
      return n;
    };

    // 2 conduction electrodes + 1 insulated gate -> 2 * 128 = 256 Inactive slots
    const twoCondPlusGate = createScene(24, 16, 11);
    paintRect(twoCondPlusGate, 2, 4, 4, 8, MaterialCode.ContactPlus);
    paintRect(twoCondPlusGate, 4, 4, 12, 8, MaterialCode.Silicon);
    paintRect(twoCondPlusGate, 12, 4, 14, 8, MaterialCode.ContactMinus);
    paintRect(twoCondPlusGate, 6, 8, 10, 10, MaterialCode.Insulator);
    paintRect(twoCondPlusGate, 6, 10, 10, 12, MaterialCode.ContactPlus);
    expect(countInactive(twoCondPlusGate)).toBe(256);

    // 1 conduction electrode -> 128 Inactive slots
    const oneCond = createScene(12, 10, 12);
    paintRect(oneCond, 4, 3, 6, 7, MaterialCode.ContactPlus);
    paintRect(oneCond, 6, 3, 8, 7, MaterialCode.Metal);
    expect(countInactive(oneCond)).toBe(128);

    // Insulated gate only -> 0 Inactive slots
    const gateOnly = createScene(12, 12, 13);
    paintRect(gateOnly, 3, 3, 9, 9, MaterialCode.Insulator);
    paintRect(gateOnly, 5, 5, 7, 7, MaterialCode.ContactPlus);
    expect(countInactive(gateOnly)).toBe(0);
  });
});
