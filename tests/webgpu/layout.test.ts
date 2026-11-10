import { describe, it, expect } from 'vitest';
import {
  ELECTRON_STRIDE,
  NUCLEUS_STRIDE,
  SPOT_STRIDE,
  SIM_PARAMS_SIZE,
  SIM_PARAMS_USE_PINNED_PHI_OFFSET,
  SIM_FLAG_HAS_ELECTRODES,
  SIM_FLAG_CONTACT_UNSTICKING,
  SIM_FLAG_PUMP_INTERIOR_REPLENISH,
  COUNTER_LINES_SIZE,
  MATERIAL_TABLE_SIZE,
  STEP_STATE_SIZE,
  MAX_PROBES,
  PROBE_DEF_STRIDE,
  PROBE_DEFS_SIZE,
  PROBE_RESULTS_SIZE,
  COUNTER_ACC_SIZE,
  DIAGNOSTIC_STAGING_SIZE,
  PROBE_KIND_NONE,
  PROBE_KIND_VOLTMETER,
  PROBE_KIND_AMMETER,
  PROBE_KIND_THERMOMETER,
  packProbeDefs,
  unpackProbeDefs,
  unpackDiagnostics,
  type GpuProbeDef,
  type SimParamsValues,
  packSimParams,
  unpackSimParams,
  packElectrons,
  unpackElectrons,
  packNuclei,
  unpackNuclei,
  packSpots,
  packMaterialTable,
  packCounterLines,
  type StepStateValues,
  packStepState,
  unpackStepState,
  fieldLayout,
} from '../../src/webgpu/layout.js';
import { Electrons, Nuclei } from '../../src/sim/particles.js';
import { type BondTopology } from '../../src/sim/bonds.js';
import {
  MATERIALS,
  MaterialCode,
  updateMaterialSpec,
  resetMaterialsToDefault,
} from '../../src/sim/materials.js';

describe('Layout constants & sizes', () => {
  it('has struct strides and sizes that divide by 16 bytes', () => {
    expect(ELECTRON_STRIDE).toBe(32);
    expect(NUCLEUS_STRIDE).toBe(64);
    expect(SPOT_STRIDE).toBe(32);
    expect(SIM_PARAMS_SIZE).toBe(144);
    expect(SIM_PARAMS_USE_PINNED_PHI_OFFSET).toBe(136);
    expect(COUNTER_LINES_SIZE).toBe(128);
    expect(MATERIAL_TABLE_SIZE).toBe(144);
    expect(STEP_STATE_SIZE).toBe(32);
    expect(MAX_PROBES).toBe(16);
    expect(PROBE_DEF_STRIDE).toBe(32);
    expect(PROBE_DEFS_SIZE).toBe(512);
    expect(PROBE_RESULTS_SIZE).toBe(512);
    expect(COUNTER_ACC_SIZE).toBe(32);
    expect(DIAGNOSTIC_STAGING_SIZE).toBe(544);

    expect(ELECTRON_STRIDE % 16).toBe(0);
    expect(NUCLEUS_STRIDE % 16).toBe(0);
    expect(SPOT_STRIDE % 16).toBe(0);
    expect(SIM_PARAMS_SIZE % 16).toBe(0);
    expect(COUNTER_LINES_SIZE % 16).toBe(0);
    expect(MATERIAL_TABLE_SIZE % 16).toBe(0);
    expect(STEP_STATE_SIZE % 16).toBe(0);
    expect(PROBE_DEF_STRIDE % 16).toBe(0);
    expect(PROBE_DEFS_SIZE % 16).toBe(0);
    expect(PROBE_RESULTS_SIZE % 16).toBe(0);
    expect(DIAGNOSTIC_STAGING_SIZE % 4).toBe(0);
  });
});

describe('fieldLayout', () => {
  it('computes field buffer sizes matching Yee grid conventions', () => {
    const layout = fieldLayout(4, 3);
    expect(layout).toEqual({
      nx: 4,
      ny: 3,
      nEx: 16,
      nEy: 15,
      nBz: 12,
      nRho: 20,
    });
  });

  it('computes field sizes for larger grid', () => {
    const layout = fieldLayout(60, 40);
    expect(layout.nEx).toBe(60 * 41);
    expect(layout.nEy).toBe(61 * 40);
    expect(layout.nBz).toBe(60 * 40);
    expect(layout.nRho).toBe(61 * 41);
  });
});

describe('SimParams packing', () => {
  const sampleParams: SimParamsValues = {
    sceneW: 64,
    sceneH: 48,
    nx: 64,
    ny: 48,
    electronCount: 500,
    nucleusCount: 300,
    spotCount: 600,
    seed: 12345678,
    dx: 1.0,
    dt: 0.05,
    c: 10.0,
    eps0: 1.0,
    electronMass: 1.0,
    nucleusSpring: 10.0,
    coreRepulsion: 5.0,
    coreRadius: 0.5,
    latticeMode: 0,
    boundary: 1,
    sourceOn: 1,
    switchOpen: 0,
    surroundingsT: 0.25,
    heatExchangeRate: 0.01,
    sourceVoltage: 1.5,
    pumpRate: 2,
    externalEx: 0.1,
    externalEy: -0.2,
    captureRadius: 3,
    counterCount: 2,
    minusCentroid: [10.5, 20.5],
    plusCentroid: [50.5, 20.5],
    minusSiteCount: 16,
    plusSiteCount: 16,
  };

  it('packs SimParams with exact byte offsets matching WGSL std430', () => {
    const buf = packSimParams(sampleParams);
    expect(buf.byteLength).toBe(SIM_PARAMS_SIZE);

    const u32 = new Uint32Array(buf);
    const f32 = new Float32Array(buf);

    expect(u32[0]).toBe(64); // sceneW at offset 0
    expect(u32[1]).toBe(48); // sceneH at offset 4
    expect(u32[2]).toBe(64); // nx at offset 8
    expect(u32[3]).toBe(48); // ny at offset 12
    expect(u32[4]).toBe(500); // electronCount at offset 16
    expect(u32[5]).toBe(300); // nucleusCount at offset 20
    expect(u32[6]).toBe(600); // spotCount at offset 24
    expect(u32[7]).toBe(12345678); // seed at offset 28

    expect(f32[8]).toBeCloseTo(1.0); // dx at offset 32
    expect(f32[9]).toBeCloseTo(0.05); // dt at offset 36
    expect(f32[10]).toBeCloseTo(10.0); // c at offset 40
    expect(f32[11]).toBeCloseTo(1.0); // eps0 at offset 44
    expect(f32[12]).toBeCloseTo(1.0); // electronMass at offset 48
    expect(f32[13]).toBeCloseTo(10.0); // nucleusSpring at offset 52
    expect(f32[14]).toBeCloseTo(5.0); // coreRepulsion at offset 56
    expect(f32[15]).toBeCloseTo(0.5); // coreRadius at offset 60

    expect(u32[16]).toBe(0); // latticeMode at offset 64
    expect(u32[17]).toBe(1); // boundary at offset 68
    expect(u32[18]).toBe(1); // sourceOn at offset 72
    expect(u32[19]).toBe(0); // switchOpen at offset 76

    expect(f32[20]).toBeCloseTo(0.25); // surroundingsT at offset 80
    expect(f32[21]).toBeCloseTo(0.01); // heatExchangeRate at offset 84
    expect(f32[22]).toBeCloseTo(1.5); // sourceVoltage at offset 88
    expect(u32[23]).toBe(2); // pumpRate at offset 92

    expect(f32[24]).toBeCloseTo(0.1); // externalEx at offset 96
    expect(f32[25]).toBeCloseTo(-0.2); // externalEy at offset 100
    expect(u32[26]).toBe(3); // captureRadius at offset 104
    expect(u32[27]).toBe(2); // counterCount at offset 108

    expect(f32[28]).toBeCloseTo(10.5); // minusCentroid.x at offset 112
    expect(f32[29]).toBeCloseTo(20.5); // minusCentroid.y at offset 116
    expect(f32[30]).toBeCloseTo(50.5); // plusCentroid.x at offset 120
    expect(f32[31]).toBeCloseTo(20.5); // plusCentroid.y at offset 124

    expect(u32[32]).toBe(16); // minusSiteCount at offset 128
    expect(u32[33]).toBe(16); // plusSiteCount at offset 132
    expect(u32[34]).toBe(0); // _pad0 at offset 136
    expect(f32[35]).toBeCloseTo(0); // fermiPressure at offset 140
  });

  it('roundtrips packSimParams -> unpackSimParams with f32 precision', () => {
    const buf = packSimParams(sampleParams);
    const unpacked = unpackSimParams(buf);

    expect(unpacked.sceneW).toBe(sampleParams.sceneW);
    expect(unpacked.sceneH).toBe(sampleParams.sceneH);
    expect(unpacked.nx).toBe(sampleParams.nx);
    expect(unpacked.ny).toBe(sampleParams.ny);
    expect(unpacked.electronCount).toBe(sampleParams.electronCount);
    expect(unpacked.nucleusCount).toBe(sampleParams.nucleusCount);
    expect(unpacked.spotCount).toBe(sampleParams.spotCount);
    expect(unpacked.seed).toBe(sampleParams.seed);
    expect(unpacked.dx).toBe(Math.fround(sampleParams.dx));
    expect(unpacked.dt).toBe(Math.fround(sampleParams.dt));
    expect(unpacked.c).toBe(Math.fround(sampleParams.c));
    expect(unpacked.eps0).toBe(Math.fround(sampleParams.eps0));
    expect(unpacked.electronMass).toBe(Math.fround(sampleParams.electronMass));
    expect(unpacked.nucleusSpring).toBe(Math.fround(sampleParams.nucleusSpring));
    expect(unpacked.coreRepulsion).toBe(Math.fround(sampleParams.coreRepulsion));
    expect(unpacked.coreRadius).toBe(Math.fround(sampleParams.coreRadius));
    expect(unpacked.latticeMode).toBe(sampleParams.latticeMode);
    expect(unpacked.boundary).toBe(sampleParams.boundary);
    expect(unpacked.sourceOn).toBe(sampleParams.sourceOn);
    expect(unpacked.switchOpen).toBe(sampleParams.switchOpen);
    expect(unpacked.surroundingsT).toBe(Math.fround(sampleParams.surroundingsT));
    expect(unpacked.heatExchangeRate).toBe(Math.fround(sampleParams.heatExchangeRate));
    expect(unpacked.sourceVoltage).toBe(Math.fround(sampleParams.sourceVoltage));
    expect(unpacked.pumpRate).toBe(sampleParams.pumpRate);
    expect(unpacked.externalEx).toBe(Math.fround(sampleParams.externalEx));
    expect(unpacked.externalEy).toBe(Math.fround(sampleParams.externalEy));
    expect(unpacked.captureRadius).toBe(sampleParams.captureRadius);
    expect(unpacked.counterCount).toBe(sampleParams.counterCount);
    expect(unpacked.minusCentroid[0]).toBe(Math.fround(sampleParams.minusCentroid[0]));
    expect(unpacked.minusCentroid[1]).toBe(Math.fround(sampleParams.minusCentroid[1]));
    expect(unpacked.plusCentroid[0]).toBe(Math.fround(sampleParams.plusCentroid[0]));
    expect(unpacked.plusCentroid[1]).toBe(Math.fround(sampleParams.plusCentroid[1]));
    expect(unpacked.minusSiteCount).toBe(sampleParams.minusSiteCount);
    expect(unpacked.usePinnedPhi).toBeUndefined();
    expect(unpacked.dampedWall).toBe(true);
    expect(unpacked.mirrorBoundaryCore).toBe(true);
    expect(unpacked.wallRestitution).toBe(0.35);
    expect(unpacked.ribbonTransfer).toBe(true);
    expect(unpacked.dirichletRelaxation).toBe(true);
    expect(unpacked.junctionBarriers).toBe(true);
  });

  it('packs and unpacks usePinnedPhi when set', () => {
    const withPinned = { ...sampleParams, usePinnedPhi: 1 };
    const buf = packSimParams(withPinned);
    const u32 = new Uint32Array(buf);
    expect(u32[34]).toBe(1); // usePinnedPhi at offset 136

    const unpacked = unpackSimParams(buf);
    expect(unpacked.usePinnedPhi).toBe(1);
  });

  it('round-trips regime flags decoupled from coreRadius through the _pad0 flag word', () => {
    // PSU-size core radius with every regime flag explicitly overridden off.
    const decoupled = {
      ...sampleParams,
      coreRadius: 0.5,
      usePinnedPhi: 1,
      dampedWall: false,
      mirrorBoundaryCore: false,
      ribbonTransfer: false,
      dirichletRelaxation: false,
      junctionBarriers: false,
      wallRestitution: 0.6,
      pumpReverseRegulation: true,
    };
    const unpacked = unpackSimParams(packSimParams(decoupled));
    expect(unpacked.usePinnedPhi).toBe(1);
    expect(unpacked.dampedWall).toBe(false);
    expect(unpacked.mirrorBoundaryCore).toBe(false);
    expect(unpacked.ribbonTransfer).toBe(false);
    expect(unpacked.dirichletRelaxation).toBe(false);
    expect(unpacked.junctionBarriers).toBe(false);
    expect(unpacked.wallRestitution).toBeCloseTo(0.6, 4);
    expect(unpacked.pumpReverseRegulation).toBe(true);

    // Legacy core radius with every regime flag explicitly overridden on.
    const legacyOn = {
      ...sampleParams,
      coreRadius: 0.2,
      dampedWall: true,
      mirrorBoundaryCore: true,
      ribbonTransfer: true,
      dirichletRelaxation: true,
      junctionBarriers: true,
    };
    const u2 = unpackSimParams(packSimParams(legacyOn));
    expect(u2.usePinnedPhi).toBeUndefined();
    expect(u2.dampedWall).toBe(true);
    expect(u2.mirrorBoundaryCore).toBe(true);
    expect(u2.ribbonTransfer).toBe(true);
    expect(u2.dirichletRelaxation).toBe(true);
    expect(u2.junctionBarriers).toBe(true);
    // Default restitution follows the resolved dampedWall flag.
    expect(u2.wallRestitution).toBe(0.35);
    expect(u2.pumpReverseRegulation).toBeUndefined();
  });

  it('keeps the flag word zero when regime flags equal the coreRadius default', () => {
    const legacyDefault = {
      ...sampleParams,
      coreRadius: 0.2,
      dampedWall: false,
      mirrorBoundaryCore: false,
      wallRestitution: 1.0,
      ribbonTransfer: false,
      dirichletRelaxation: false,
      junctionBarriers: false,
    };
    expect(new Uint32Array(packSimParams(legacyDefault))[34]).toBe(0);
    expect(new Uint32Array(packSimParams(sampleParams))[34]).toBe(0);
  });

  it('round-trips hasElectrodes (bit 24) through packSimParams -> unpackSimParams', () => {
    const withElectrodes = { ...sampleParams, hasElectrodes: true };
    const buf = packSimParams(withElectrodes);
    const u32 = new Uint32Array(buf);
    expect(u32[34]).toBe(SIM_FLAG_HAS_ELECTRODES);

    const unpacked = unpackSimParams(buf);
    expect(unpacked.hasElectrodes).toBe(true);

    const withoutElectrodes = { ...sampleParams, hasElectrodes: false };
    const bufWithout = packSimParams(withoutElectrodes);
    expect(new Uint32Array(bufWithout)[34]).toBe(0);
    expect(unpackSimParams(bufWithout).hasElectrodes).toBeUndefined();
  });

  it('packs contactUnsticking (bit 25) and pumpInteriorReplenish (bit 26) defaulting from fermiPressure > 0 and honoring explicit overrides', () => {
    // (1) Omitted flags at fermiPressure 0 and 0.6 equal fermiPressure > 0
    const bufAt0 = packSimParams({ ...sampleParams, fermiPressure: 0 });
    const flagsAt0 = new Uint32Array(bufAt0)[34];
    expect((flagsAt0 & SIM_FLAG_CONTACT_UNSTICKING) !== 0).toBe(false);
    expect((flagsAt0 & SIM_FLAG_PUMP_INTERIOR_REPLENISH) !== 0).toBe(false);
    expect(flagsAt0).toBe(0);

    const bufAt06 = packSimParams({ ...sampleParams, fermiPressure: 0.6 });
    const flagsAt06 = new Uint32Array(bufAt06)[34];
    expect((flagsAt06 & SIM_FLAG_CONTACT_UNSTICKING) !== 0).toBe(true);
    expect((flagsAt06 & SIM_FLAG_PUMP_INTERIOR_REPLENISH) !== 0).toBe(true);

    // (2) Explicit false at 0.6 and explicit true at 0 win
    const explicitFalseAt06 = packSimParams({
      ...sampleParams,
      fermiPressure: 0.6,
      contactUnsticking: false,
      pumpInteriorReplenish: false,
    });
    const flagsFalseAt06 = new Uint32Array(explicitFalseAt06)[34];
    expect((flagsFalseAt06 & SIM_FLAG_CONTACT_UNSTICKING) !== 0).toBe(false);
    expect((flagsFalseAt06 & SIM_FLAG_PUMP_INTERIOR_REPLENISH) !== 0).toBe(false);
    expect(flagsFalseAt06).toBe(0);

    const explicitTrueAt0 = packSimParams({
      ...sampleParams,
      fermiPressure: 0,
      contactUnsticking: true,
      pumpInteriorReplenish: true,
    });
    const flagsTrueAt0 = new Uint32Array(explicitTrueAt0)[34];
    expect((flagsTrueAt0 & SIM_FLAG_CONTACT_UNSTICKING) !== 0).toBe(true);
    expect((flagsTrueAt0 & SIM_FLAG_PUMP_INTERIOR_REPLENISH) !== 0).toBe(true);

    // (3) unpackSimParams(packSimParams(v)) round-trips both fields
    const rtTrue = unpackSimParams(explicitTrueAt0);
    expect(rtTrue.contactUnsticking).toBe(true);
    expect(rtTrue.pumpInteriorReplenish).toBe(true);

    const rtFalse = unpackSimParams(explicitFalseAt06);
    expect(rtFalse.contactUnsticking).toBe(false);
    expect(rtFalse.pumpInteriorReplenish).toBe(false);

    const rtSplit = unpackSimParams(
      packSimParams({
        ...sampleParams,
        fermiPressure: 0,
        contactUnsticking: true,
        pumpInteriorReplenish: false,
      }),
    );
    expect(rtSplit.contactUnsticking).toBe(true);
    expect(rtSplit.pumpInteriorReplenish).toBe(false);
  });
});

describe('Electrons packing & unpacking', () => {
  it('packs electrons with exact byte offsets and defaults oldPos to pos', () => {
    const e = new Electrons(3);
    e.add(10.5, 20.25, 0.5, -0.5);
    e.add(15.75, 25.5, 1.25, -1.25);
    e.add(30.0, 40.0, 0.0, 2.0);

    e.bound[2] = 1;
    e.slot[2] = 42;

    const buf = packElectrons(e);
    expect(buf.byteLength).toBe(3 * ELECTRON_STRIDE);

    const dv = new DataView(buf);

    // x[1] at byte 32 + 0
    expect(dv.getFloat32(32 + 0, true)).toBeCloseTo(15.75);
    // vy[2] at 64 + 12
    expect(dv.getFloat32(64 + 12, true)).toBeCloseTo(2.0);
    // bound[2] at 64 + 24 (u32)
    expect(dv.getUint32(64 + 24, true)).toBe(1);
    // slot[0] = -1 at 28 (i32)
    expect(dv.getInt32(28, true)).toBe(-1);
    // slot[2] = 42 at 64 + 28 (i32)
    expect(dv.getInt32(64 + 28, true)).toBe(42);

    // oldPos defaults to current pos
    expect(dv.getFloat32(32 + 16, true)).toBeCloseTo(15.75);
    expect(dv.getFloat32(32 + 20, true)).toBeCloseTo(25.5);
  });

  it('honours explicit oldX and oldY arrays', () => {
    const e = new Electrons(1);
    e.add(10, 20, 1, 2);

    const oldX = [9.5];
    const oldY = [19.0];
    const buf = packElectrons(e, oldX, oldY);
    const dv = new DataView(buf);

    expect(dv.getFloat32(16, true)).toBeCloseTo(9.5);
    expect(dv.getFloat32(20, true)).toBeCloseTo(19.0);
  });

  it('unpacks electrons buffer to ElectronArrays', () => {
    const e = new Electrons(2);
    e.add(1.0, 2.0, 3.0, 4.0);
    e.add(5.0, 6.0, 7.0, 8.0);
    e.bound[1] = 1;
    e.slot[1] = 10;

    const buf = packElectrons(e, [0.5, 4.5], [1.5, 5.5]);
    const unpacked = unpackElectrons(buf, 2);

    expect(unpacked.x[0]).toBeCloseTo(1.0);
    expect(unpacked.y[0]).toBeCloseTo(2.0);
    expect(unpacked.vx[0]).toBeCloseTo(3.0);
    expect(unpacked.vy[0]).toBeCloseTo(4.0);
    expect(unpacked.oldX[0]).toBeCloseTo(0.5);
    expect(unpacked.oldY[0]).toBeCloseTo(1.5);
    expect(unpacked.bound[0]).toBe(0);
    expect(unpacked.slot[0]).toBe(-1);

    expect(unpacked.x[1]).toBeCloseTo(5.0);
    expect(unpacked.y[1]).toBeCloseTo(6.0);
    expect(unpacked.vx[1]).toBeCloseTo(7.0);
    expect(unpacked.vy[1]).toBeCloseTo(8.0);
    expect(unpacked.oldX[1]).toBeCloseTo(4.5);
    expect(unpacked.oldY[1]).toBeCloseTo(5.5);
    expect(unpacked.bound[1]).toBe(1);
    expect(unpacked.slot[1]).toBe(10);
  });
});

describe('Nuclei packing & unpacking', () => {
  it('packs nuclei with exact byte offsets matching WGSL std430', () => {
    const n = new Nuclei(2);
    n.add(5, 10, 4.0, 100.0, 64);
    n.add(6, 10, 5.0, 120.0, 64);

    const spotsOfNucleus = new Int32Array(4 * 2);
    spotsOfNucleus.set([0, 1, -1, -1, 2, 3, 4, 7]);

    const buf = packNuclei(n, spotsOfNucleus);
    expect(buf.byteLength).toBe(2 * NUCLEUS_STRIDE);

    const dv = new DataView(buf);

    // Nucleus 0: pos=(5.5, 10.5), vel=(0, 0), site=(5.5, 10.5), oldPos=(5.5, 10.5)
    expect(dv.getFloat32(0, true)).toBeCloseTo(5.5);
    expect(dv.getFloat32(4, true)).toBeCloseTo(10.5);
    expect(dv.getFloat32(16, true)).toBeCloseTo(5.5);
    expect(dv.getFloat32(20, true)).toBeCloseTo(10.5);
    expect(dv.getFloat32(32, true)).toBeCloseTo(4.0);
    expect(dv.getFloat32(36, true)).toBeCloseTo(100.0);
    expect(dv.getUint32(40, true)).toBe(10 * 64 + 5);
    expect(dv.getUint32(44, true)).toBe(0); // _pad
    expect(dv.getInt32(48, true)).toBe(0);
    expect(dv.getInt32(52, true)).toBe(1);
    expect(dv.getInt32(56, true)).toBe(-1);
    expect(dv.getInt32(60, true)).toBe(-1);

    // Nucleus 1: offset 64
    // charge[1] at 64 + 32
    expect(dv.getFloat32(64 + 32, true)).toBeCloseTo(5.0);
    // spots[4*1+3] at 64 + 60
    expect(dv.getInt32(64 + 60, true)).toBe(7);
  });

  it('unpacks nuclei buffer to NucleusArrays', () => {
    const n = new Nuclei(1);
    n.add(2, 3, 4.0, 50.0, 10);
    n.vx[0] = 0.1;
    n.vy[0] = -0.2;

    const spots = new Int32Array([10, 11, 12, 13]);
    const buf = packNuclei(n, spots, [2.4], [3.4]);
    const unpacked = unpackNuclei(buf, 1);

    expect(unpacked.x[0]).toBeCloseTo(2.5);
    expect(unpacked.y[0]).toBeCloseTo(3.5);
    expect(unpacked.vx[0]).toBeCloseTo(0.1);
    expect(unpacked.vy[0]).toBeCloseTo(-0.2);
    expect(unpacked.siteX[0]).toBeCloseTo(2.5);
    expect(unpacked.siteY[0]).toBeCloseTo(3.5);
    expect(unpacked.oldX[0]).toBeCloseTo(2.4);
    expect(unpacked.oldY[0]).toBeCloseTo(3.4);
    expect(unpacked.charge[0]).toBeCloseTo(4.0);
    expect(unpacked.mass[0]).toBeCloseTo(50.0);
    expect(unpacked.siteIndex[0]).toBe(3 * 10 + 2);
    expect(unpacked.contactShielded?.[0]).toBe(0);
    expect(Array.from(unpacked.spots)).toEqual([10, 11, 12, 13]);
  });

  it('packs and unpacks contactShielded flag for electrode nuclei', () => {
    const n = new Nuclei(2);
    n.add(5, 10, 4.0, 100.0, 64);
    n.add(6, 10, 4.0, 100.0, 64);
    (n as any).contactShielded = new Uint8Array([1, 0]);

    const spotsOfNucleus = new Int32Array(4 * 2);
    const buf = packNuclei(n, spotsOfNucleus);
    const dv = new DataView(buf);
    expect(dv.getUint32(44, true)).toBe(1);
    expect(dv.getUint32(64 + 44, true)).toBe(0);

    const unpacked = unpackNuclei(buf, 2);
    expect(unpacked.contactShielded?.[0]).toBe(1);
    expect(unpacked.contactShielded?.[1]).toBe(0);
  });
});

describe('Spots packing', () => {
  it('packs Spot array with exact byte offsets', () => {
    const t: BondTopology = {
      spotCount: 2,
      spotA: new Int32Array([0, 1]),
      spotB: new Int32Array([1, -1]),
      spotDir: new Uint8Array([0, 2]),
      spotCapacity: new Uint8Array([2, 1]),
      spotStiffness: new Float64Array([2.5, 4.0]),
      spotFreeingEnergy: new Float64Array([1.5, 5.0]),
      slotOccupant: new Int32Array(4).fill(-1),
      spotsOfNucleus: new Int32Array(8).fill(-1),
    };

    const buf = packSpots(t);
    expect(buf.byteLength).toBe(2 * SPOT_STRIDE);

    const dv = new DataView(buf);
    // Spot 0
    expect(dv.getInt32(0, true)).toBe(0);
    expect(dv.getInt32(4, true)).toBe(1);
    expect(dv.getUint32(8, true)).toBe(0);
    expect(dv.getUint32(12, true)).toBe(2);
    expect(dv.getFloat32(16, true)).toBeCloseTo(2.5);
    expect(dv.getFloat32(20, true)).toBeCloseTo(1.5);
    expect(dv.getUint32(24, true)).toBe(0); // _pad0
    expect(dv.getUint32(28, true)).toBe(0); // _pad1

    // Spot 1
    expect(dv.getInt32(32 + 0, true)).toBe(1);
    expect(dv.getInt32(32 + 4, true)).toBe(-1);
    expect(dv.getUint32(32 + 8, true)).toBe(2);
    expect(dv.getUint32(32 + 12, true)).toBe(1);
    expect(dv.getFloat32(32 + 16, true)).toBeCloseTo(4.0);
    expect(dv.getFloat32(32 + 20, true)).toBeCloseTo(5.0);
  });
});

describe('MaterialTable packing', () => {
  it('packs all 9 materials into 144 bytes', () => {
    const buf = packMaterialTable();
    expect(buf.byteLength).toBe(MATERIAL_TABLE_SIZE);

    const f32 = new Float32Array(buf);
    // Each material takes 4 f32s (16 bytes): (energyOffset, bondStiffness, bindingEnergy, packedFlagsAndValence)
    for (let code = 0; code < 9; code++) {
      const mat = MATERIALS[code as MaterialCode];
      const offset = code * 4;
      expect(f32[offset + 0]).toBeCloseTo(mat.energyOffset);
      expect(f32[offset + 1]).toBeCloseTo(mat.bondSlots > 0 ? mat.bondStiffness : 0);
      expect(f32[offset + 2]).toBeCloseTo(mat.bindingEnergy);
      const packed = Math.round(f32[offset + 3]) >>> 0;
      expect((packed & 1) !== 0).toBe(mat.hasNucleus);
      expect((packed >>> 1) & 0x7).toBe(mat.bondSlots);
      expect((packed >>> 4) & 0x7).toBe(mat.valenceElectrons);
    }
  });

  it('reflects updateMaterialSpec dynamically at call time', () => {
    const originalBuf = packMaterialTable();
    const origF32 = new Float32Array(originalBuf);
    expect(origF32[MaterialCode.Silicon * 4 + 0]).toBeCloseTo(MATERIALS[MaterialCode.Silicon].energyOffset);

    try {
      updateMaterialSpec(MaterialCode.Silicon, { energyOffset: 99.0 });
      const overriddenBuf = packMaterialTable();
      const overriddenF32 = new Float32Array(overriddenBuf);
      expect(overriddenF32[MaterialCode.Silicon * 4 + 0]).toBeCloseTo(99.0);
    } finally {
      resetMaterialsToDefault();
    }

    // Check restored
    const restoredBuf = packMaterialTable();
    const restoredF32 = new Float32Array(restoredBuf);
    expect(restoredF32[MaterialCode.Silicon * 4 + 0]).toBeCloseTo(MATERIALS[MaterialCode.Silicon].energyOffset);
  });
});

describe('CounterLines packing', () => {
  it('packs up to 8 counter lines into 128 bytes', () => {
    const lines = [
      [10, 20, 30, 40],
      [15, 25, 35, 45],
    ] as const;

    const buf = packCounterLines(lines);
    expect(buf.byteLength).toBe(COUNTER_LINES_SIZE);

    const f32 = new Float32Array(buf);
    // Line 0
    expect(f32[0]).toBeCloseTo(10);
    expect(f32[1]).toBeCloseTo(20);
    expect(f32[2]).toBeCloseTo(30);
    expect(f32[3]).toBeCloseTo(40);

    // Line 1
    expect(f32[4]).toBeCloseTo(15);
    expect(f32[5]).toBeCloseTo(25);
    expect(f32[6]).toBeCloseTo(35);
    expect(f32[7]).toBeCloseTo(45);

    // Line 2 (empty padding)
    expect(f32[8]).toBe(0);
    expect(f32[9]).toBe(0);
    expect(f32[10]).toBe(0);
    expect(f32[11]).toBe(0);
  });

  it('throws if more than 8 lines are provided', () => {
    const nineLines = Array.from({ length: 9 }, (_, i) => [i, i, i + 1, i + 1] as const);
    expect(() => packCounterLines(nineLines)).toThrow();
  });
});

describe('StepState packing & unpacking', () => {
  const sampleState: StepStateValues = {
    step: 1000,
    transfers: 42,
    lastTransferStep: -999,
    hasSmoothed: 1,
    smoothedVoltage: 1.45,
    lastVMeas: 1.52,
  };

  it('packs StepState into 32 bytes with signed lastTransferStep', () => {
    const buf = packStepState(sampleState);
    expect(buf.byteLength).toBe(STEP_STATE_SIZE);

    const dv = new DataView(buf);
    expect(dv.getUint32(0, true)).toBe(1000);
    expect(dv.getUint32(4, true)).toBe(42);
    expect(dv.getInt32(8, true)).toBe(-999);
    expect(dv.getUint32(12, true)).toBe(1);
    expect(dv.getFloat32(16, true)).toBeCloseTo(1.45);
    expect(dv.getFloat32(20, true)).toBeCloseTo(1.52);
    expect(dv.getUint32(24, true)).toBe(0);
    expect(dv.getUint32(28, true)).toBe(0);
  });

  it('roundtrips packStepState -> unpackStepState', () => {
    const buf = packStepState(sampleState);
    const unpacked = unpackStepState(buf);

    expect(unpacked.step).toBe(1000);
    expect(unpacked.transfers).toBe(42);
    expect(unpacked.lastTransferStep).toBe(-999);
    expect(unpacked.hasSmoothed).toBe(1);
    expect(unpacked.smoothedVoltage).toBe(Math.fround(1.45));
    expect(unpacked.lastVMeas).toBe(Math.fround(1.52));
  });
});

describe('packProbeDefs and unpackProbeDefs', () => {
  it('packs voltmeter, ammeter, and thermometer probes with correct byte layout', () => {
    const probes: GpuProbeDef[] = [
      { type: 'voltmeter', ax: 2, ay: 5, bx: 7, by: 5, samples: 100 },
      { type: 'ammeter', x0: 10, y0: 1, x1: 10, y1: 8, counterIndex: 3 },
      { type: 'thermometer', x: 20, y: 20, rx: 4, ry: 4 },
      { type: 'thermometer', x: 30, y: 30, radius: 3 },
      { type: 'thermometer', x0: 5, y0: 5, x1: 15, y1: 15 },
    ];

    const buf = packProbeDefs(probes);
    expect(buf.byteLength).toBe(PROBE_DEFS_SIZE); // 512 bytes

    const dv = new DataView(buf);
    // Probe 0: Voltmeter
    expect(dv.getFloat32(0, true)).toBeCloseTo(2);
    expect(dv.getFloat32(4, true)).toBeCloseTo(5);
    expect(dv.getFloat32(8, true)).toBeCloseTo(7);
    expect(dv.getFloat32(12, true)).toBeCloseTo(5);
    expect(dv.getUint32(16, true)).toBe(PROBE_KIND_VOLTMETER);
    expect(dv.getUint32(20, true)).toBe(0);
    expect(dv.getUint32(24, true)).toBe(100);

    // Probe 1: Ammeter
    expect(dv.getFloat32(32 + 0, true)).toBeCloseTo(10);
    expect(dv.getFloat32(32 + 4, true)).toBeCloseTo(1);
    expect(dv.getFloat32(32 + 8, true)).toBeCloseTo(10);
    expect(dv.getFloat32(32 + 12, true)).toBeCloseTo(8);
    expect(dv.getUint32(32 + 16, true)).toBe(PROBE_KIND_AMMETER);
    expect(dv.getUint32(32 + 20, true)).toBe(3);

    // Probe 2: Thermometer with rx, ry (center 20,20, rx=4, ry=4 -> [16, 16, 24, 24])
    expect(dv.getFloat32(64 + 0, true)).toBeCloseTo(16);
    expect(dv.getFloat32(64 + 4, true)).toBeCloseTo(16);
    expect(dv.getFloat32(64 + 8, true)).toBeCloseTo(24);
    expect(dv.getFloat32(64 + 12, true)).toBeCloseTo(24);
    expect(dv.getUint32(64 + 16, true)).toBe(PROBE_KIND_THERMOMETER);

    // Probe 3: Thermometer with radius (center 30,30, radius=3 -> [27, 27, 33, 33])
    expect(dv.getFloat32(96 + 0, true)).toBeCloseTo(27);
    expect(dv.getFloat32(96 + 4, true)).toBeCloseTo(27);
    expect(dv.getFloat32(96 + 8, true)).toBeCloseTo(33);
    expect(dv.getFloat32(96 + 12, true)).toBeCloseTo(33);
    expect(dv.getUint32(96 + 16, true)).toBe(PROBE_KIND_THERMOMETER);

    // Probe 4: Thermometer with x0, y0, x1, y1
    expect(dv.getFloat32(128 + 0, true)).toBeCloseTo(5);
    expect(dv.getFloat32(128 + 4, true)).toBeCloseTo(5);
    expect(dv.getFloat32(128 + 8, true)).toBeCloseTo(15);
    expect(dv.getFloat32(128 + 12, true)).toBeCloseTo(15);
    expect(dv.getUint32(128 + 16, true)).toBe(PROBE_KIND_THERMOMETER);

    // Unassigned probes: kind == 0
    for (let p = 5; p < MAX_PROBES; p++) {
      expect(dv.getUint32(p * 32 + 16, true)).toBe(PROBE_KIND_NONE);
    }
  });

  it('roundtrips packProbeDefs -> unpackProbeDefs', () => {
    const probes: GpuProbeDef[] = [
      { type: PROBE_KIND_VOLTMETER, x0: 1, y0: 2, x1: 3, y1: 4, samples: 64 },
      { type: PROBE_KIND_AMMETER, x0: 5, y0: 6, x1: 7, y1: 8, counterIndex: 2 },
    ];
    const buf = packProbeDefs(probes);
    const unpacked = unpackProbeDefs(buf);
    expect(unpacked.length).toBe(MAX_PROBES);
    expect(unpacked[0].type).toBe(PROBE_KIND_VOLTMETER);
    expect(unpacked[0].x0).toBe(1);
    expect(unpacked[0].y0).toBe(2);
    expect(unpacked[0].x1).toBe(3);
    expect(unpacked[0].y1).toBe(4);
    expect(unpacked[0].samples).toBe(64);

    expect(unpacked[1].type).toBe(PROBE_KIND_AMMETER);
    expect(unpacked[1].counterIndex).toBe(2);

    expect(unpacked[2].type).toBe(PROBE_KIND_NONE);
  });

  it('unpacks diagnostics staging buffer with probeResults, counterAcc, and 32-point bandProfile', () => {
    const stagingBuf = new ArrayBuffer(DIAGNOSTIC_STAGING_SIZE); // 544 bytes
    const fView = new Float32Array(stagingBuf, 0, 128);
    const iView = new Int32Array(stagingBuf, PROBE_RESULTS_SIZE, 8);

    // Set probe 0 to 3.14 V
    fView[0] = 3.14;
    // Set probe 1 to 0.42 K
    fView[4] = 0.42;
    // Set bandProfile sample 0 (phi = -1.25, eTang = 0.15) at fView[64..65]
    fView[64] = -1.25;
    fView[65] = 0.15;
    // Set bandProfile sample 31 (phi = 1.25, eTang = -0.05) at fView[126..127]
    fView[126] = 1.25;
    fView[127] = -0.05;
    // Set counter 0 to 17 crossings
    iView[0] = 17;
    // Set counter 1 to -5 crossings
    iView[1] = -5;

    const decoded = unpackDiagnostics(stagingBuf);
    expect(decoded.probeResults.length).toBe(MAX_PROBES);
    expect(decoded.probeResults[0]).toBeCloseTo(3.14);
    expect(decoded.probeResults[1]).toBeCloseTo(0.42);
    expect(decoded.counters.length).toBe(8);
    expect(decoded.counters[0]).toBe(17);
    expect(decoded.counters[1]).toBe(-5);
    expect(decoded.bandProfile).toBeDefined();
    expect(decoded.bandProfile!.length).toBe(64);
    expect(decoded.bandProfile![0]).toBeCloseTo(-1.25);
    expect(decoded.bandProfile![1]).toBeCloseTo(0.15);
    expect(decoded.bandProfile![62]).toBeCloseTo(1.25);
    expect(decoded.bandProfile![63]).toBeCloseTo(-0.05);
  });
});

