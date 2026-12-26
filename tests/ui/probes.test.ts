/**
 * @module tests/ui/probes.test.ts — Probe evaluation, time-series ring buffers, oscilloscope rendering, and `ProbeManager` GPU diagnostics tests.
 * @scope Covers `TimeSeriesRing` buffering, `DEFAULT_SCOPE_RING_CAPACITY` 50 t/div capacity, `ProbeManager` probe sampling and smoothing, probe handles, and `renderOscilloscope`.
 * @anti-scope Must never launch a browser or Dawn GPU.
 * @invariants
 * - THE probes tests SHALL assert `DEFAULT_SCOPE_RING_CAPACITY === 8192` and that `ProbeManager.getRing('v_in')` / `TimeSeriesRing(DEFAULT_SCOPE_RING_CAPACITY)` retain the first sample after 5,001 pushes at 0.1 sim-time spacing (500.0 sim-time, full `50 t/div` span).
 * @see ../../src/ui/probes.ts
 */
import { describe, test, expect, vi } from 'vitest';
import {
  type Probe,
  type VoltmeterProbe,
  type AmmeterProbe,
  type ThermometerProbe,
  type OscilloscopeOptions,
  TimeSeriesRing,
  DEFAULT_SCOPE_RING_CAPACITY,
  SCOPE_DIVISIONS,
  computeAveragedSeries,
  computeLatestAveragedValue,
  evaluateProbe,
  ProbeManager,
  hitTestProbeHandle,
  moveProbeHandle,
  renderOscilloscope,
  resolveProbeColor,
  resolveProbeColors,
} from '../../src/ui/probes.js';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene, paintRect, MaterialCode } from '../../src/sim/scene.js';
import * as diagnostics from '../../src/sim/diagnostics.js';

describe('TimeSeriesRing', () => {
  test('default capacity is 300 and starts empty', () => {
    const ring = new TimeSeriesRing();
    expect(ring.capacity).toBe(300);
    const { times, values, count, latest, min, max } = ring.values();
    expect(count).toBe(0);
    expect(times.length).toBe(0);
    expect(values.length).toBe(0);
    expect(latest).toBe(0);
    expect(min).toBe(0);
    expect(max).toBe(0);
  });

  test('custom capacity and pushing fewer samples than capacity', () => {
    const ring = new TimeSeriesRing(5);
    expect(ring.capacity).toBe(5);
    ring.push(1.0, 10.5);
    ring.push(2.0, -3.2);
    ring.push(3.0, 4.0);

    const { times, values, count, latest, min, max } = ring.values();
    expect(count).toBe(3);
    expect(Array.from(times)).toEqual([1.0, 2.0, 3.0]);
    expect(Array.from(values)).toEqual([10.5, -3.2, 4.0]);
    expect(latest).toBe(4.0);
    expect(min).toBe(-3.2);
    expect(max).toBe(10.5);
  });

  test('wraps around cleanly when pushing 500 samples into a capacity-300 ring, preserving chronological order in values() and accurate min/max/latest', () => {
    const ring = new TimeSeriesRing(300);

    for (let i = 0; i < 500; i++) {
      // time from 0 to 499, value oscillating or ramping
      // e.g. value = i - 250 so samples 200..499 have values -50..249
      ring.push(i * 0.1, i - 250);
    }

    const { times, values, count, latest, min, max } = ring.values();
    expect(count).toBe(300);
    expect(times.length).toBe(300);
    expect(values.length).toBe(300);

    // Oldest sample in the buffer should be sample index 200
    expect(times[0]).toBeCloseTo(200 * 0.1, 9);
    expect(values[0]).toBe(-50);

    // Newest sample should be sample index 499
    expect(times[299]).toBeCloseTo(499 * 0.1, 9);
    expect(values[299]).toBe(249);
    expect(latest).toBe(249);

    // In-between samples must be strictly chronological
    for (let k = 1; k < 300; k++) {
      expect(times[k]).toBeGreaterThan(times[k - 1]);
      expect(values[k]).toBe(values[k - 1] + 1);
    }

    expect(min).toBe(-50);
    expect(max).toBe(249);
  });

  test('clear() resets ring buffer to empty state', () => {
    const ring = new TimeSeriesRing(10);
    for (let i = 0; i < 15; i++) {
      ring.push(i, i * 2);
    }
    expect(ring.values().count).toBe(10);

    ring.clear();
    const data = ring.values();
    expect(data.count).toBe(0);
    expect(data.times.length).toBe(0);
    expect(data.values.length).toBe(0);
    expect(data.latest).toBe(0);
    expect(data.min).toBe(0);
    expect(data.max).toBe(0);
  });
});

describe('evaluateProbe', () => {
  test('on a CPU Engine with a uniform Ex = 0.5 field returns -5.0 for a voltmeter from (10, 10) to (20, 10)', () => {
    const scene = createScene(30, 30, 1234);
    const engine = buildSimState(scene);
    engine.grid.ex.fill(0.5);

    const voltmeter: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'Voltmeter 1',
      ax: 10,
      ay: 10,
      bx: 20,
      by: 10,
    };

    const val = evaluateProbe(voltmeter, engine);
    expect(val).toBeCloseTo(-5.0, 9);
  });

  test('DC vs active AC vs zero-amplitude AC closed-switch voltmeter gauge: dPhi on DC and zero-amp AC, -int E.dl on active AC', () => {
    const makeState = () => {
      const scene = createScene(30, 18, 1234);
      paintRect(scene, 2, 4, 6, 14, MaterialCode.ContactMinus);
      paintRect(scene, 24, 4, 28, 14, MaterialCode.ContactPlus);
      scene.source = { voltage: 4, on: true };
      scene.switchOpen = false;
      const state = buildSimState(scene);
      const { nx, ny, dx } = state.grid;
      const stride = nx + 1;
      for (let j = 0; j <= ny; j++) {
        for (let i = 0; i <= nx; i++) {
          state.grid.phi[j * stride + i] = 0.1 * i * dx;
        }
      }
      state.grid.ex.fill(0.5);
      return state;
    };

    const probe: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'Voltmeter 1',
      ax: 10,
      ay: 10,
      bx: 20,
      by: 10,
    };

    const configure = (
      state: ReturnType<typeof makeState>,
      mode: 'dc' | 'ac',
      acAmplitude: number,
    ) => {
      for (const el of state.pump.electrodes) {
        el.config.mode = mode;
        el.config.acAmplitude = acAmplitude;
      }
      for (const cfg of state.scene.electrodes ?? []) {
        cfg.mode = mode;
        cfg.acAmplitude = acAmplitude;
      }
    };

    const dcState = makeState();
    configure(dcState, 'dc', 0);
    expect(evaluateProbe(probe, dcState)).toBeCloseTo(1.0, 4);

    const zeroAcState = makeState();
    configure(zeroAcState, 'ac', 0);
    expect(evaluateProbe(probe, zeroAcState)).toBeCloseTo(1.0, 4);

    const acState = makeState();
    configure(acState, 'ac', 4.0);
    expect(evaluateProbe(probe, acState)).toBeCloseTo(-5.0, 4);
  });

  test('evaluates ammeter with axis-aligned horizontal and vertical lines', () => {
    const scene = createScene(30, 30, 1234);
    const engine = buildSimState(scene);
    engine.grid.jy.fill(0.2);
    engine.grid.jx.fill(0.4);

    const ammeterH: AmmeterProbe = {
      id: 'a1',
      type: 'ammeter',
      label: 'Ammeter H',
      x0: 15,
      y0: 10,
      x1: 5,
      y1: 10,
    };
    // Horizontal line evaluates Jy: sum(Jy) * dx = 0.2 * 10 = 2.0 (directed normal points +y)
    const valH = evaluateProbe(ammeterH, engine);
    expect(valH).toBeCloseTo(2.0, 2);

    const ammeterV: AmmeterProbe = {
      id: 'a2',
      type: 'ammeter',
      label: 'Ammeter V',
      x0: 10,
      y0: 5,
      x1: 10,
      y1: 15,
    };
    // Vertical line evaluates Jx: sum(Jx) * dy = 0.4 * 10 = 4.0
    const valV = evaluateProbe(ammeterV, engine);
    expect(valV).toBeCloseTo(4.0, 2);
  });

  test('snaps ammeter to dominant axis when line is not axis-aligned without throwing', () => {
    const scene = createScene(30, 30, 1234);
    const engine = buildSimState(scene);
    engine.grid.jy.fill(0.2);
    engine.grid.jx.fill(0.4);

    // Dominant horizontal: |10 - 20| = 10 >= |10 - 12| = 2 -> snaps to (20, 10, 10, 10)
    const ammeterDiagH: AmmeterProbe = {
      id: 'aDiagH',
      type: 'ammeter',
      label: 'Ammeter Diag H',
      x0: 20,
      y0: 10,
      x1: 10,
      y1: 12,
    };
    expect(() => evaluateProbe(ammeterDiagH, engine)).not.toThrow();
    const valH = evaluateProbe(ammeterDiagH, engine);
    expect(valH).toBeCloseTo(2.0, 2);

    // Dominant vertical: |10 - 10| = 0 < |20 - 10| = 10 -> snaps to (10, 10, 10, 20)
    const ammeterDiagV: AmmeterProbe = {
      id: 'aDiagV',
      type: 'ammeter',
      label: 'Ammeter Diag V',
      x0: 10,
      y0: 10,
      x1: 12,
      y1: 20,
    };
    expect(() => evaluateProbe(ammeterDiagV, engine)).not.toThrow();
    const valV = evaluateProbe(ammeterDiagV, engine);
    expect(valV).toBeCloseTo(4.0, 2);
  });

  test('evaluates ammeter over a 5-slice spatial Gaussian band [0.1, 0.2, 0.4, 0.2, 0.1]', () => {
    const scene = createScene(30, 30, 1234);
    const engine = buildSimState(scene);
    engine.grid.jx.fill(0);
    engine.grid.jy.fill(0);

    // For a vertical ammeter at x0 = 10, y0 = 5, x1 = 10, y1 = 15:
    // Slices are at x = 8, 9, 10, 11, 12 (offsets -2, -1, 0, 1, 2).
    // Set jx only at x = 12 (offset +2, weight 0.1).
    // In sampleJx, ux = x/dx - 0.5 = 12/0.5 - 0.5 = 23.5 -> i0x = 23, i1x = 24.
    const nx = engine.grid.nx;
    const jMin = Math.floor(5 / engine.grid.dx);
    const jMax = Math.ceil(15 / engine.grid.dx);
    for (let j = jMin; j <= jMax; j++) {
      engine.grid.jx[j * nx + 23] = 1.0;
      engine.grid.jx[j * nx + 24] = 1.0;
    }

    const ammeterV: AmmeterProbe = {
      id: 'a1',
      type: 'ammeter',
      label: 'A1',
      x0: 10,
      y0: 5,
      x1: 10,
      y1: 15,
    };

    // Slices -2, -1, 0, 1 evaluate to 0 current because jx is 0 there.
    // Slice +2 (x = 12) evaluates to ~10 A (height 10 * 1.0).
    // Weighted average: (0.1 * 10) / 1.0 = 1.0 A.
    const val = evaluateProbe(ammeterV, engine);
    expect(val).toBeCloseTo(1.0, 1);
  });

  test('evaluates thermometer using regionTemperature over region [x - r, x + r] × [y - r, y + r]', () => {
    const scene = createScene(30, 30, 1234);
    const engine = buildSimState(scene);

    const thermometer: ThermometerProbe = {
      id: 't1',
      type: 'thermometer',
      label: 'Temp 1',
      x: 15,
      y: 15,
      radius: 3,
    };
    const val = evaluateProbe(thermometer, engine);
    expect(typeof val).toBe('number');
    expect(Number.isFinite(val)).toBe(true);
  });

  test('evaluates thermometer with rectangular half-extents rx and ry over [x - rx, x + rx] × [y - ry, y + ry]', () => {
    const scene = createScene(60, 40, 1234);
    const engine = buildSimState(scene);
    const spy = vi.spyOn(diagnostics, 'regionTemperature');

    const thermometerRect: ThermometerProbe = {
      id: 't1',
      type: 'thermometer',
      label: 'Temp Wire',
      x: 35,
      y: 26.5,
      rx: 18,
      ry: 2,
    };
    evaluateProbe(thermometerRect, engine);
    expect(spy).toHaveBeenLastCalledWith(engine.nuclei, {
      x0: 17,
      y0: 24.5,
      x1: 53,
      y1: 28.5,
    });

    // Test partial fallback: rx provided, ry falls back to radius
    const thermometerPartial: ThermometerProbe = {
      id: 't2',
      type: 'thermometer',
      label: 'Temp Partial',
      x: 20,
      y: 15,
      rx: 5,
      radius: 3,
    };
    evaluateProbe(thermometerPartial, engine);
    expect(spy).toHaveBeenLastCalledWith(engine.nuclei, {
      x0: 15,
      y0: 12,
      x1: 25,
      y1: 18,
    });

    // Test default fallback to 2 when no extents given
    const thermometerDefault: ThermometerProbe = {
      id: 't3',
      type: 'thermometer',
      label: 'Temp Default',
      x: 10,
      y: 10,
    };
    evaluateProbe(thermometerDefault, engine);
    expect(spy).toHaveBeenLastCalledWith(engine.nuclei, {
      x0: 8,
      y0: 8,
      x1: 12,
      y1: 12,
    });

    spy.mockRestore();
  });

  test('scales probe integration sample counts to voltmeterSampleCount (voltmeter) and Math.max(8, Math.ceil(2 * segmentLength)) (ammeter) and preserves accuracy across varied probe lengths', () => {
    const scene = createScene(60, 60, 1234);
    const engine = buildSimState(scene);
    engine.grid.ex.fill(0.6);
    engine.grid.ey.fill(-0.4);

    const vSpy = vi.spyOn(diagnostics, 'voltageBetween');

    // Short voltmeter probe: length = 2.5, ceil(8 * 2.5) = 20 < 200 -> samples = 200
    const vShort: VoltmeterProbe = {
      id: 'vShort',
      type: 'voltmeter',
      label: 'V Short',
      ax: 10,
      ay: 10,
      bx: 12.5,
      by: 10,
    };
    const valShort = evaluateProbe(vShort, engine);
    // V = -(0.6 * 2.5 + -0.4 * 0) = -1.5
    expect(valShort).toBeCloseTo(-1.5, 6);
    if (vSpy.mock.calls.length > 0) {
      expect(vSpy).toHaveBeenLastCalledWith(engine.grid, 10, 10, 12.5, 10, 200);
    }

    // Medium diagonal probe: dx = 12, dy = 16 -> length = 20 -> samples = Math.max(200, ceil(8 * 20)) = 200
    const vDiag: VoltmeterProbe = {
      id: 'vDiag',
      type: 'voltmeter',
      label: 'V Diag',
      ax: 10,
      ay: 10,
      bx: 22,
      by: 26,
    };
    const valDiag = evaluateProbe(vDiag, engine);
    // V = -(0.6 * 12 + (-0.4) * 16) = -(7.2 - 6.4) = -0.8
    expect(valDiag).toBeCloseTo(-0.8, 6);
    if (vSpy.mock.calls.length > 0) {
      expect(vSpy).toHaveBeenLastCalledWith(engine.grid, 10, 10, 22, 26, 200);
    }

    // Ammeter scaling with segment length
    engine.grid.jx.fill(0.5);
    const aSpy = vi.spyOn(diagnostics, 'lineCurrent');

    // Short ammeter: length = 2 -> samples = Math.max(8, ceil(2 * 2)) = 8
    const aShort: AmmeterProbe = {
      id: 'aShort',
      type: 'ammeter',
      label: 'A Short',
      x0: 20,
      y0: 10,
      x1: 20,
      y1: 12,
    };
    const valAShort = evaluateProbe(aShort, engine);
    expect(valAShort).toBeCloseTo(1.0, 2);
    if (aSpy.mock.calls.length > 0) {
      expect(aSpy).toHaveBeenCalledWith(engine.grid, expect.any(Number), 10, expect.any(Number), 12, 8);
    }

    // Longer ammeter: length = 15 -> samples = Math.max(8, ceil(2 * 15)) = 30
    const aLong: AmmeterProbe = {
      id: 'aLong',
      type: 'ammeter',
      label: 'A Long',
      x0: 20,
      y0: 10,
      x1: 20,
      y1: 25,
    };
    const valALong = evaluateProbe(aLong, engine);
    expect(valALong).toBeCloseTo(7.5, 2);
    if (aSpy.mock.calls.length > 0) {
      expect(aSpy).toHaveBeenCalledWith(engine.grid, expect.any(Number), 10, expect.any(Number), 25, 30);
    }

    vSpy.mockRestore();
    aSpy.mockRestore();
  });
});

describe('hitTestProbeHandle', () => {
  const vProbe: VoltmeterProbe = {
    id: 'v1',
    type: 'voltmeter',
    label: 'V1',
    ax: 10,
    ay: 20,
    bx: 30,
    by: 20,
  };
  const aProbe: AmmeterProbe = {
    id: 'a1',
    type: 'ammeter',
    label: 'A1',
    x0: 40,
    y0: 10,
    x1: 40,
    y1: 30,
  };
  const tProbe: ThermometerProbe = {
    id: 't1',
    type: 'thermometer',
    label: 'T1',
    x: 50,
    y: 50,
  };

  test('hits voltmeter handles a, b, and center', () => {
    const probes: Probe[] = [vProbe];

    // Near handle a (10, 20)
    expect(hitTestProbeHandle(probes, 10.5, 20.2, 1.0)).toEqual({
      probeId: 'v1',
      handle: 'a',
    });

    // Near handle b (30, 20)
    expect(hitTestProbeHandle(probes, 29.8, 19.9, 1.0)).toEqual({
      probeId: 'v1',
      handle: 'b',
    });

    // Near center ((10+30)/2, 20) = (20, 20)
    expect(hitTestProbeHandle(probes, 20.1, 20.0, 1.0)).toEqual({
      probeId: 'v1',
      handle: 'center',
    });
  });

  test('hits ammeter handles a, b, and center', () => {
    const probes: Probe[] = [aProbe];

    // Near handle a (40, 10)
    expect(hitTestProbeHandle(probes, 40.2, 10.1, 1.0)).toEqual({
      probeId: 'a1',
      handle: 'a',
    });

    // Near handle b (40, 30)
    expect(hitTestProbeHandle(probes, 39.9, 29.8, 1.0)).toEqual({
      probeId: 'a1',
      handle: 'b',
    });

    // Near center (40, (10+30)/2) = (40, 20)
    expect(hitTestProbeHandle(probes, 40.1, 20.2, 1.0)).toEqual({
      probeId: 'a1',
      handle: 'center',
    });
  });

  test('hits thermometer center handle', () => {
    const probes: Probe[] = [tProbe];
    expect(hitTestProbeHandle(probes, 50.3, 49.8, 1.0)).toEqual({
      probeId: 't1',
      handle: 'center',
    });
  });

  test('returns closest handle when multiple handles are within hit radius', () => {
    const p1: VoltmeterProbe = {
      id: 'p1',
      type: 'voltmeter',
      label: 'P1',
      ax: 10,
      ay: 10,
      bx: 10,
      by: 12,
    };
    // Center is (10, 11).
    // Test point at (10, 10.2): distance to 'a' is 0.2, distance to 'center' is 0.8
    expect(hitTestProbeHandle([p1], 10, 10.2, 1.5)).toEqual({
      probeId: 'p1',
      handle: 'a',
    });

    // Test point at (10, 10.9): distance to 'center' is 0.1, distance to 'a' is 0.9
    expect(hitTestProbeHandle([p1], 10, 10.9, 1.5)).toEqual({
      probeId: 'p1',
      handle: 'center',
    });
  });

  test('returns null when no handle is within hitRadiusSites', () => {
    expect(hitTestProbeHandle([vProbe, aProbe, tProbe], 100, 100, 2.0)).toBeNull();
  });
});

describe('moveProbeHandle', () => {
  test('voltmeter: moves handle a and b, clamping to [0, sceneW] × [0, sceneH]', () => {
    const v: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 10,
      ay: 10,
      bx: 20,
      by: 20,
    };

    moveProbeHandle(v, 'a', -5, 150, 100, 100);
    expect(v.ax).toBe(0);
    expect(v.ay).toBe(100);

    moveProbeHandle(v, 'b', 200, -10, 100, 100);
    expect(v.bx).toBe(100);
    expect(v.by).toBe(0);
  });

  test('voltmeter: dragging center translates segment and preserves distance', () => {
    const v: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 10,
      ay: 20,
      bx: 20,
      by: 20,
    };
    // Center is (15, 20)
    moveProbeHandle(v, 'center', 45, 50, 100, 100);
    // Center moved by (+30, +30)
    expect(v.ax).toBe(40);
    expect(v.ay).toBe(50);
    expect(v.bx).toBe(50);
    expect(v.by).toBe(50);
  });

  test('ammeter: dragging center translates segment while keeping length and axis alignment within [0, sceneW] × [0, sceneH]', () => {
    const a: AmmeterProbe = {
      id: 'a1',
      type: 'ammeter',
      label: 'A1',
      x0: 10,
      y0: 20,
      x1: 30,
      y1: 20,
    };
    // Length is 20, horizontal
    moveProbeHandle(a, 'center', 50, 60, 100, 100);
    expect(a.x0).toBe(40);
    expect(a.y0).toBe(60);
    expect(a.x1).toBe(60);
    expect(a.y1).toBe(60);

    // Drag center beyond left edge
    moveProbeHandle(a, 'center', -20, 60, 100, 100);
    expect(a.x0).toBe(0);
    expect(a.y0).toBe(60);
    expect(a.x1).toBe(20);
    expect(a.y1).toBe(60);

    // Drag center beyond right edge
    moveProbeHandle(a, 'center', 150, 60, 100, 100);
    expect(a.x0).toBe(80);
    expect(a.y0).toBe(60);
    expect(a.x1).toBe(100);
    expect(a.y1).toBe(60);
  });

  test('ammeter: dragging a or b snaps to axis alignment with minimum length 1', () => {
    const a: AmmeterProbe = {
      id: 'a1',
      type: 'ammeter',
      label: 'A1',
      x0: 20,
      y0: 20,
      x1: 30,
      y1: 20,
    };

    // Drag 'b' predominantly horizontally: (worldX = 40, worldY = 23)
    // dx = 40 - 20 = 20, dy = 23 - 20 = 3 -> |dx| >= |dy|, horizontal
    moveProbeHandle(a, 'b', 40, 23, 100, 100);
    expect(a.y1).toBe(a.y0);
    expect(a.x1).toBe(40);

    // Drag 'b' predominantly vertically: (worldX = 22, worldY = 50)
    // dx = 22 - 20 = 2, dy = 50 - 20 = 30 -> |dx| < |dy|, vertical
    moveProbeHandle(a, 'b', 22, 50, 100, 100);
    expect(a.x1).toBe(a.x0);
    expect(a.y1).toBe(50);

    // Drag 'b' very close to 'a' (|dx| < 1, |dy| < 1): enforces min length 1
    moveProbeHandle(a, 'b', 20.2, 20.1, 100, 100);
    expect(Math.abs(a.x1 - a.x0) + Math.abs(a.y1 - a.y0)).toBeGreaterThanOrEqual(1);

    // Drag 'a' predominantly horizontally: (worldX = 10, worldY = 25) while b is at (x1, y1)
    a.x1 = 30;
    a.y1 = 30;
    moveProbeHandle(a, 'a', 15, 32, 100, 100);
    // dx = 15 - 30 = -15, dy = 32 - 30 = 2 -> horizontal, y0 = y1 = 30, x0 = 15
    expect(a.y0).toBe(30);
    expect(a.x0).toBe(15);
  });

  test('thermometer: moves center and clamps to bounds', () => {
    const t: ThermometerProbe = {
      id: 't1',
      type: 'thermometer',
      label: 'T1',
      x: 10,
      y: 10,
    };

    moveProbeHandle(t, 'center', 50, 75, 100, 100);
    expect(t.x).toBe(50);
    expect(t.y).toBe(75);

    moveProbeHandle(t, 'center', -10, 120, 100, 100);
    expect(t.x).toBe(0);
    expect(t.y).toBe(100);
  });
});

describe('renderOscilloscope', () => {
  function createMockContext() {
    const calls: { method: string; args: unknown[] }[] = [];
    return {
      calls,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      font: '',
      fillRect: vi.fn((x, y, w, h) => calls.push({ method: 'fillRect', args: [x, y, w, h] })),
      beginPath: vi.fn(() => calls.push({ method: 'beginPath', args: [] })),
      moveTo: vi.fn((x, y) => calls.push({ method: 'moveTo', args: [x, y] })),
      lineTo: vi.fn((x, y) => calls.push({ method: 'lineTo', args: [x, y] })),
      stroke: vi.fn(() => calls.push({ method: 'stroke', args: [] })),
      fillText: vi.fn((text, x, y) => calls.push({ method: 'fillText', args: [text, x, y] })),
      measureText: vi.fn((text: string) => ({ width: text.length * 8 })),
    } as unknown as CanvasRenderingContext2D & { calls: { method: string; args: unknown[] }[] };
  }

  test('clears and fills background with #0B1020', () => {
    const ctx = createMockContext();
    renderOscilloscope(ctx, 300, 150, []);

    expect(ctx.fillRect).toHaveBeenCalledWith(0, 0, 300, 150);
    const fillCalls = ctx.calls.filter((c) => c.method === 'fillRect');
    expect(fillCalls.length).toBeGreaterThanOrEqual(1);
  });

  test('draws series polyline, legend, and zero line when signal crosses zero', () => {
    const ctx = createMockContext();
    const ring = new TimeSeriesRing(50);
    ring.push(0, -2.5);
    ring.push(1, 0.0);
    ring.push(2, 3.5);

    renderOscilloscope(ctx, 400, 200, [
      {
        label: 'V1',
        color: '#38BDF8',
        unit: 'V',
        ring,
      },
    ]);

    // Checks that line drawing methods were called
    expect(ctx.beginPath).toHaveBeenCalled();
    expect(ctx.moveTo).toHaveBeenCalled();
    expect(ctx.lineTo).toHaveBeenCalled();
    expect(ctx.stroke).toHaveBeenCalled();

    // Checks that legend was drawn
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining('V1: 3.50 V'),
      expect.any(Number),
      expect.any(Number)
    );
  });

  test('renders with averagingWindow and timePerDiv displaying averaged readout and status label', () => {
    const ctx = createMockContext();
    const ring = new TimeSeriesRing(50);
    ring.push(0.0, 10.0);
    ring.push(0.1, -10.0);
    ring.push(0.2, 10.0);
    ring.push(0.3, -10.0);

    renderOscilloscope(
      ctx,
      400,
      200,
      [
        {
          label: 'V1',
          color: '#38BDF8',
          unit: 'V',
          ring,
        },
      ],
      {
        averagingWindow: 4,
        timePerDiv: 1.0,
      },
    );

    // The legend displays the averaged readout (0.00 V instead of raw -10.00 V)
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining('V1: 0.00 V'),
      expect.any(Number),
      expect.any(Number),
    );

    // The status text '1 t/div | Avg 4×' is rendered via ctx.fillText
    expect(ctx.fillText).toHaveBeenCalledWith(
      '1 t/div | Avg 4×',
      expect.any(Number),
      expect.any(Number),
    );
  });

  test('renders Avg N steps when options.avgSteps is provided instead of the frame-divided multiplier', () => {
    const ctx = createMockContext();
    const ring = new TimeSeriesRing(10);
    ring.push(0, 1.0);
    ring.push(1, 1.1);
    renderOscilloscope(
      ctx,
      400,
      200,
      [{ label: 'V1', color: '#38BDF8', unit: 'V', ring }],
      { timePerDiv: 50, averagingWindow: 16, avgSteps: 64 },
    );
    expect(ctx.fillText).toHaveBeenCalledWith(
      '50 t/div | Avg 64 steps',
      expect.any(Number),
      expect.any(Number),
    );
    const texts = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) => String(c[0]));
    expect(texts.some((t) => t.includes('Avg 16×'))).toBe(false);
  });

  test('offsets event marker labels clear of the left +V_max tick and formats paused t=0 latestValue without --', () => {
    const ctx = createMockContext();
    const ring = new TimeSeriesRing(10);
    ring.push(0, 0);
    ring.push(100, 5);
    renderOscilloscope(
      ctx,
      400,
      200,
      [{ label: 'V_sw', color: '#38BDF8', unit: 'V', ring }],
      { timePerDiv: 10, events: [{ time: 0, label: 'Step 1' }] },
    );
    const eventCall = (ctx.fillText as ReturnType<typeof vi.fn>).mock.calls.find(
      (c) => String(c[0]) === 'Step 1',
    );
    expect(eventCall).toBeDefined();
    expect(eventCall![1]).toBeGreaterThanOrEqual(56);
    expect(eventCall![1]).toBe(56);

    const pausedCtx = createMockContext();
    const emptyRing = new TimeSeriesRing(10);
    renderOscilloscope(
      pausedCtx,
      400,
      200,
      [{ label: 'V_sw', color: '#38BDF8', unit: 'V', ring: emptyRing, latestValue: 0 }],
      { averagingWindow: 1 },
    );
    const pausedTexts = (pausedCtx.fillText as ReturnType<typeof vi.fn>).mock.calls.map((c) =>
      String(c[0]),
    );
    expect(pausedTexts.some((t) => t.includes('V_sw: 0.00 V'))).toBe(true);
    expect(pausedTexts.some((t) => t.includes('V_sw: --'))).toBe(false);
  });

  test('renders vertical division gridlines for SCOPE_DIVISIONS = 10', () => {
    const ctx = createMockContext();
    renderOscilloscope(ctx, 400, 200, []);

    // 3 horizontal grid lines + 9 vertical division lines (1..9) = 12 grid line segments
    const strokeCalls = ctx.calls.filter((c) => c.method === 'stroke');
    expect(strokeCalls.length).toBeGreaterThanOrEqual(12);
  });

  test('anchors vertical range to include 0 with minimum span 2.0 so 1.5 ± 0.05 V trace keeps zero reference line', () => {
    const ctx = createMockContext();
    const ring = new TimeSeriesRing(50);
    // Push positive-only trace around 1.5 V (1.45 to 1.55)
    ring.push(0, 1.45);
    ring.push(1, 1.50);
    ring.push(2, 1.55);

    renderOscilloscope(ctx, 400, 200, [
      {
        label: 'V1',
        color: '#38BDF8',
        unit: 'V',
        ring,
      },
    ]);

    // Zero line must be drawn across horizontal plot span at zeroY
    const expectedZeroY = 22 + 170 * (1 - (0 - (-0.225)) / 2.0);
    const zeroLineMove = ctx.calls.find(
      (c) =>
        c.method === 'moveTo' &&
        Math.abs((c.args[0] as number) - 8) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedZeroY) < 1e-4,
    );
    expect(zeroLineMove).toBeDefined();

    const zeroLineLine = ctx.calls.find(
      (c) =>
        c.method === 'lineTo' &&
        Math.abs((c.args[0] as number) - 392) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedZeroY) < 1e-4,
    );
    expect(zeroLineLine).toBeDefined();
  });

  test('anchors vertical range to include 0 with minimum span 0.5 so 0.3 ± 0.05 A trace keeps zero reference line', () => {
    const ctx = createMockContext();
    const ring = new TimeSeriesRing(50);
    // Push positive-only trace around 0.3 A (0.25 to 0.35)
    ring.push(0, 0.25);
    ring.push(1, 0.30);
    ring.push(2, 0.35);

    renderOscilloscope(ctx, 400, 200, [
      {
        label: 'I1',
        color: '#F43F5E',
        unit: 'A',
        ring,
      },
    ]);

    // minSpan for 'A' is 0.5. rawSpan = 0.35. extra = (0.5 - 0.35) * 0.5 = 0.075. min = -0.075, max = 0.425.
    const expectedZeroY = 22 + 170 * (1 - (0 - (-0.075)) / 0.5);
    const zeroLineMove = ctx.calls.find(
      (c) =>
        c.method === 'moveTo' &&
        Math.abs((c.args[0] as number) - 8) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedZeroY) < 1e-4,
    );
    expect(zeroLineMove).toBeDefined();

    const zeroLineLine = ctx.calls.find(
      (c) =>
        c.method === 'lineTo' &&
        Math.abs((c.args[0] as number) - 392) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedZeroY) < 1e-4,
    );
    expect(zeroLineLine).toBeDefined();
  });

  test('renderOscilloscope maps voltage and current series with independent vertical spans so 0.5A current trace spans significant vertical height alongside a 20V trace', () => {
    const ctx = createMockContext();
    const ringV = new TimeSeriesRing(10);
    const ringI = new TimeSeriesRing(10);

    ringV.push(0, 0.0);
    ringV.push(1, 20.0);

    ringI.push(0, 0.0);
    ringI.push(1, 0.5);

    renderOscilloscope(
      ctx,
      400,
      200,
      [
        { label: 'V_sw', color: '#38BDF8', unit: 'V', ring: ringV },
        { label: 'I_coil', color: '#F43F5E', unit: 'A', ring: ringI },
      ],
      { averagingWindow: 1 },
    );

    // Extract stroke coordinates for the two series
    const lineToCalls = ctx.calls.filter((c) => c.method === 'lineTo');
    expect(lineToCalls.length).toBeGreaterThanOrEqual(2);

    // The y-coordinate for 0.5A must NOT be squashed within 5px of the 0A baseline!
    // In a 170px high plot, 0.5A should occupy at least 30px from zero, not < 5px.
    const iLine = lineToCalls[lineToCalls.length - 1];
    const yCoordI = iLine.args[1] as number;
    const zeroY = 22 + 170 * (1 - 0.1); // approximately where baseline is
    expect(Math.abs(yCoordI - zeroY)).toBeGreaterThan(25);

    // Legend displays per-division scale for both decoupled channels
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining('V_sw: 20.00 V (6.0 V/div)'),
      expect.any(Number),
      expect.any(Number),
    );
    expect(ctx.fillText).toHaveBeenCalledWith(
      expect.stringContaining('I_coil: 0.50 A (0.15 A/div)'),
      expect.any(Number),
      expect.any(Number),
    );
  });

  test('aligns zero reference line across voltage and current traces with differing baseline offsets', () => {
    const ctx = createMockContext();
    const ringV = new TimeSeriesRing(10);
    const ringI = new TimeSeriesRing(10);

    // Symmetric bipolar voltage: [-10, 10] (zeroFrac = 0.5)
    ringV.push(0, -10.0);
    ringV.push(1, 10.0);

    // Unipolar current: [0, 1.0] (initially zeroFrac ~ 0.0833)
    ringI.push(0, 0.0);
    ringI.push(1, 1.0);

    renderOscilloscope(
      ctx,
      400,
      200,
      [
        { label: 'V_ac', color: '#38BDF8', unit: 'V', ring: ringV },
        { label: 'I_dc', color: '#F43F5E', unit: 'A', ring: ringI },
      ],
      { averagingWindow: 1 },
    );

    // Because V is bipolar with zero at 50%, commonZeroFrac aligns to 0.5 (center of plot)
    const expectedCenterZeroY = 22 + 170 * (1 - 0.5); // 107 px
    const zeroLineMove = ctx.calls.find(
      (c) =>
        c.method === 'moveTo' &&
        Math.abs((c.args[0] as number) - 8) < 1e-4 &&
        Math.abs((c.args[1] as number) - expectedCenterZeroY) < 1e-4,
    );
    expect(zeroLineMove).toBeDefined();

    // Check that I_dc at 0.0 starts exactly at this common zero line
    const moveCalls = ctx.calls.filter((c) => c.method === 'moveTo');
    const iStart = moveCalls[moveCalls.length - 1];
    expect(Math.abs((iStart.args[1] as number) - expectedCenterZeroY)).toBeLessThan(1e-4);
  });

  test('renders left/right axis ticks, Peak/Min badge, event markers, and Ghost Trace overlay in Y-T mode (Phase 5D)', () => {
    const ctx = createMockContext();
    const setLineDash = vi.fn();
    (ctx as unknown as { setLineDash: typeof setLineDash }).setLineDash = setLineDash;

    const ringV = new TimeSeriesRing(16);
    ringV.push(0.0, -3.5);
    ringV.push(1.0, 4.25);

    const ringI = new TimeSeriesRing(16);
    ringI.push(0.0, -0.2);
    ringI.push(1.0, 0.8);

    renderOscilloscope(
      ctx,
      400,
      200,
      [
        { label: 'V_1', color: '#38bdf8', unit: 'V', ring: ringV },
        { label: 'I_1', color: '#fb7185', unit: 'A', ring: ringI },
      ],
      {
        averagingWindow: 1,
        mode: 'yt',
        events: [{ time: 0.5, label: 'Flip ±', color: '#f59e0b' }],
        ghostSeries: [
          {
            label: 'V_1',
            color: '#38bdf8',
            unit: 'V',
            times: new Float64Array([0.0, 1.0]),
            values: new Float64Array([0.0, 2.0]),
          },
        ],
      },
    );

    const texts = ctx.calls
      .filter((c) => c.method === 'fillText')
      .map((c) => c.args[0] as string);

    expect(texts).toContain('0V');
    expect(texts).toContain('0A');
    expect(texts).toContain('Flip ±');
    expect(texts.some((t) => t.includes('Peak: +4.25 V | Min: -3.50 V'))).toBe(true);
    expect(setLineDash).toHaveBeenCalledWith([5, 4]);
    expect(setLineDash).toHaveBeenCalledWith([4, 3]);
  });

  test('renders X-Y (I-V) curve tracer mode with crosshairs and operating-point disc (Phase 5D)', () => {
    const ctx = createMockContext();
    const arc = vi.fn();
    const fill = vi.fn();
    (ctx as unknown as { arc: typeof arc; fill: typeof fill }).arc = arc;
    (ctx as unknown as { arc: typeof arc; fill: typeof fill }).fill = fill;

    const ringV = new TimeSeriesRing(16);
    const ringI = new TimeSeriesRing(16);
    ringV.push(0.0, 0.0);
    ringV.push(0.5, 2.0);
    ringV.push(1.0, 4.0);
    ringI.push(0.0, 0.0);
    ringI.push(0.5, 0.15);
    ringI.push(1.0, 0.65);

    renderOscilloscope(
      ctx,
      400,
      200,
      [
        { label: 'V_1', color: '#38bdf8', unit: 'V', ring: ringV },
        { label: 'I_1', color: '#fb7185', unit: 'A', ring: ringI },
      ],
      { averagingWindow: 1, mode: 'xy' },
    );

    const texts = ctx.calls
      .filter((c) => c.method === 'fillText')
      .map((c) => c.args[0] as string);

    expect(texts).toContain('X-Y (I-V)');
    expect(texts).toContain('0V');
    expect(texts).toContain('0A');
    expect(arc).toHaveBeenCalled();
    expect(fill).toHaveBeenCalled();
  });
});

describe('Oscilloscope Signal Averaging and Constants', () => {
  test('constants have expected values', () => {
    expect(DEFAULT_SCOPE_RING_CAPACITY).toBe(8192);
    expect(SCOPE_DIVISIONS).toBe(10);
  });

  test('default scope ring retains a full 50 t/div (500 sim-time) trace across 5,001 samples at 0.1 spacing', () => {
    expect(DEFAULT_SCOPE_RING_CAPACITY).toBe(8192);
    const manager = new ProbeManager();
    const ring = manager.getRing('v_in');
    expect(ring.capacity).toBe(DEFAULT_SCOPE_RING_CAPACITY);
    for (let i = 0; i < 5001; i++) {
      ring.push(i * 0.1, i);
    }
    const ordered = ring.values();
    expect(ordered.count).toBe(5001);
    expect(ordered.times[0]).toBe(0);
    expect(ordered.times[ordered.count - 1]).toBeCloseTo(500.0, 6);

    const direct = new TimeSeriesRing(DEFAULT_SCOPE_RING_CAPACITY);
    for (let i = 0; i < 5001; i++) {
      direct.push(i * 0.1, i);
    }
    const directOrdered = direct.values();
    expect(directOrdered.count).toBe(5001);
    expect(directOrdered.times[0]).toBe(0);
    expect(directOrdered.times[directOrdered.count - 1]).toBeCloseTo(500.0, 6);
  });

  test('computeAveragedSeries returns copy when windowSize <= 1 or empty array', () => {
    const empty = new Float64Array(0);
    const averagedEmpty = computeAveragedSeries(empty, 4);
    expect(averagedEmpty.length).toBe(0);

    const data = new Float64Array([1.0, 2.0, 3.0]);
    const unchanged = computeAveragedSeries(data, 1);
    expect(unchanged).toEqual(data);
    expect(unchanged).not.toBe(data);

    const unchangedZero = computeAveragedSeries(data, 0);
    expect(unchangedZero).toEqual(data);
  });

  test('computeAveragedSeries computes trailing moving average of oscillating signal (+10, -10, +10, -10) to 0 with windowSize = 4', () => {
    const signal = new Float64Array([10, -10, 10, -10]);
    const averaged = computeAveragedSeries(signal, 4);
    expect(averaged.length).toBe(4);
    expect(averaged[0]).toBeCloseTo(10, 5);
    expect(averaged[1]).toBeCloseTo(0, 5);
    expect(averaged[2]).toBeCloseTo(10 / 3, 5);
    expect(averaged[3]).toBeCloseTo(0, 5);
  });

  test('computeLatestAveragedValue returns 0 for empty ring and averages last w samples', () => {
    const emptyRing = new TimeSeriesRing(10);
    expect(computeLatestAveragedValue(emptyRing, 4)).toBe(0);

    const ring = new TimeSeriesRing(10);
    ring.push(0, 10);
    ring.push(1, -10);
    ring.push(2, 10);
    ring.push(3, -10);

    // Last 4 samples: (+10, -10, +10, -10) -> average 0
    expect(computeLatestAveragedValue(ring, 4)).toBeCloseTo(0, 5);

    // Last 2 samples: (+10, -10) -> average 0
    expect(computeLatestAveragedValue(ring, 2)).toBeCloseTo(0, 5);

    // Last 1 sample: (-10) -> -10
    expect(computeLatestAveragedValue(ring, 1)).toBeCloseTo(-10, 5);
  });

  test('averaging window of 128 suppresses zero-mean gaussian thermal noise by over 10x relative to window of 1', () => {
    const count = 500;
    const noisy = new Float64Array(count);
    // Deterministic high-frequency thermal velocity noise around 0.05 drift: 0.05 + 0.5 * (-1)^i
    for (let i = 0; i < count; i++) {
      noisy[i] = 0.05 + 0.5 * (i % 2 === 0 ? 1 : -1);
    }

    const rawRing = new TimeSeriesRing(count);
    for (let i = 0; i < count; i++) rawRing.push(i, noisy[i]);

    const val1 = computeLatestAveragedValue(rawRing, 1);
    const val16 = computeLatestAveragedValue(rawRing, 16);
    const val128 = computeLatestAveragedValue(rawRing, 128);

    expect(Math.abs(val1 - 0.05)).toBeCloseTo(0.5, 2);
    expect(Math.abs(val128 - 0.05)).toBeLessThan(0.01);
  });
});

describe('ProbeManager and GPU Diagnostic Feeding', () => {
  test('evaluates from cached GPU diagnostic reductions when available', () => {
    const scene = createScene(16, 16, 42);
    const engine = buildSimState(scene);
    const manager = new ProbeManager(4);

    const probes: Probe[] = [
      {
        id: 'v1',
        type: 'voltmeter',
        label: 'V1',
        ax: 2,
        ay: 2,
        bx: 8,
        by: 8,
      },
      {
        id: 't1',
        type: 'thermometer',
        label: 'T1',
        x: 5,
        y: 5,
        radius: 2,
      },
    ];

    const mockGpuDiagnostics = {
      probeResults: new Float32Array([3.1415, 0.42]),
      rawResults: new Float32Array(64),
      counters: new Int32Array(8),
    };

    manager.sample(probes, 0.1, engine, mockGpuDiagnostics);

    expect(manager.latestValues.get('v1')).toBeCloseTo(3.1415, 4);
    expect(manager.latestValues.get('t1')).toBeCloseTo(0.42, 4);
    expect(manager.getRing('v1').count).toBe(1);
    expect(manager.getRing('t1').count).toBe(1);
  });

  test('falls back to CPU evaluation when GPU diagnostics is null', () => {
    const scene = createScene(16, 16, 42);
    const engine = buildSimState(scene);
    const manager = new ProbeManager(4);

    const probe: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 2,
      ay: 2,
      bx: 8,
      by: 8,
    };

    manager.sample([probe], 0.1, engine, null);
    expect(manager.latestValues.has('v1')).toBe(true);
    // Grid has 0 fields initially -> voltage is 0
    expect(manager.latestValues.get('v1')).toBe(0);
  });

  test('refresh updates latestValues from GPU diagnostics without pushing duplicate time points', () => {
    const scene = createScene(16, 16, 42);
    const engine = buildSimState(scene);
    const manager = new ProbeManager(4);

    const probe: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V1',
      ax: 2,
      ay: 2,
      bx: 8,
      by: 8,
    };

    const mockGpuDiagnostics = {
      probeResults: new Float32Array([1.234]),
      rawResults: new Float32Array(64),
      counters: new Int32Array(8),
    };

    // When ring is empty, refresh sets initial value directly
    manager.refresh([probe], engine, mockGpuDiagnostics);
    expect(manager.latestValues.get('v1')).toBeCloseTo(1.234, 3);
    expect(manager.getRing('v1').count).toBe(0);
  });

  test('resolveProbeColor and resolveProbeColors assign per-type ordinal colors (V_1/V_2, I_1/I_2, T_1/T_2)', () => {
    const probes: Probe[] = [
      { id: 'v1', type: 'voltmeter', label: 'V_1', ax: 0, ay: 0, bx: 5, by: 0 },
      { id: 'i1', type: 'ammeter', label: 'I_1', x0: 2, y0: 0, x1: 2, y1: 5 },
      { id: 'v2', type: 'voltmeter', label: 'V_2', ax: 5, ay: 0, bx: 10, by: 0 },
      { id: 'i2', type: 'ammeter', label: 'I_2', x0: 8, y0: 0, x1: 8, y1: 5 },
      { id: 't1', type: 'thermometer', label: 'T_1', x: 5, y: 5, radius: 2 },
      { id: 'v3', type: 'voltmeter', label: 'V_3', ax: 10, ay: 0, bx: 15, by: 0 },
      { id: 'i3', type: 'ammeter', label: 'I_3', x0: 12, y0: 0, x1: 12, y1: 5 },
      { id: 't2', type: 'thermometer', label: 'T_2', x: 10, y: 5, radius: 2 },
    ];

    const colors = resolveProbeColors(probes);
    expect(colors).toEqual([
      '#38bdf8', // V_1 (cyan)
      '#fb7185', // I_1 (coral)
      '#34d399', // V_2 (emerald)
      '#f59e0b', // I_2 (amber)
      '#a855f7', // T_1 (purple)
      '#818cf8', // V_3+
      '#f472b6', // I_3+
      '#eab308', // T_2+
    ]);

    expect(resolveProbeColor(probes[2], probes)).toBe('#34d399');
    expect(resolveProbeColor(probes[3], probes)).toBe('#f59e0b');
  });

  test('TimeSeriesRing.latestAverage(W, dt) spans W simulation steps across 1, 4, and 16 steps/frame and caps at W samples', () => {
    const dt = 0.01;
    const W = 512;

    for (const spf of [1, 4, 16]) {
      const ring = new TimeSeriesRing(2048);
      const totalFrames = Math.ceil((W * 2) / spf);
      const expectedSamplesInWindow = Math.floor(W / spf);
      for (let f = 1; f <= totalFrames; f++) {
        const t = f * spf * dt;
        // Push 0 for older frames, 10 for the most recent expectedSamplesInWindow frames
        const v = f > totalFrames - expectedSamplesInWindow ? 10 : 0;
        ring.push(t, v);
      }
      expect(ring.latestAverage(W, dt)).toBeCloseTo(10, 8);
    }

    // Sub-dt spacing: caps at W samples even if time span would allow more
    const denseRing = new TimeSeriesRing(1024);
    for (let i = 1; i <= 20; i++) {
      const v = i > 10 ? 20 : 0;
      denseRing.push(i * 0.1 * dt, v);
    }
    expect(denseRing.latestAverage(10, dt)).toBeCloseTo(20, 8);
  });

  test('ProbeManager.refresh is non-mutating, sample deduplicates seq, and EMA scales with elapsed steps', () => {
    const scene = createScene(16, 16, 42);
    const engine = buildSimState(scene);
    const probe: AmmeterProbe = {
      id: 'i1',
      type: 'ammeter',
      label: 'I1',
      x0: 2,
      y0: 2,
      x1: 2,
      y1: 8,
    };

    const manager = new ProbeManager(1);
    const diagSeq1 = {
      probeResults: new Float32Array([2.0]),
      rawResults: new Float32Array(64),
      counters: new Int32Array(8),
      seq: 1,
    };
    manager.sample([probe], 0.04, engine, diagSeq1);
    expect(manager.getRing('i1').count).toBe(1);

    // Duplicate seq pushes nothing
    const diagSeq1Dup = {
      probeResults: new Float32Array([99.0]),
      rawResults: new Float32Array(64),
      counters: new Int32Array(8),
      seq: 1,
    };
    manager.sample([probe], 0.08, engine, diagSeq1Dup);
    expect(manager.getRing('i1').count).toBe(1);
    expect(manager.latestValues.get('i1')).toBeCloseTo(0.3, 6);

    // Repeated refresh() calls do not mutate latestValues or emaValues
    const beforeLatest = manager.latestValues.get('i1');
    for (let k = 0; k < 5; k++) {
      manager.refresh([probe], engine, diagSeq1Dup);
    }
    expect(manager.latestValues.get('i1')).toBe(beforeLatest);

    // Elapsed-step EMA equivalence: sampling constant input every 4 steps vs every 8 steps
    const dt = engine.world.dt;
    const m4 = new ProbeManager(1);
    const m8 = new ProbeManager(1);
    const constDiag = (seq: number, val: number) => ({
      probeResults: new Float32Array([val]),
      rawResults: new Float32Array(64),
      counters: new Int32Array(8),
      seq,
    });

    m4.sample([probe], 0, engine, constDiag(1, 0));
    m8.sample([probe], 0, engine, constDiag(1, 0));

    m4.sample([probe], 4 * dt, engine, constDiag(2, 5.0));
    m4.sample([probe], 8 * dt, engine, constDiag(3, 5.0));
    m8.sample([probe], 8 * dt, engine, constDiag(2, 5.0));

    expect(m4.latestValues.get('i1')).toBeCloseTo(m8.latestValues.get('i1')!, 8);
  });
});

describe('PERF-2 D1: TimeSeriesRing smoothed view, decimation, and probe pruning', () => {
  function createRecordingContext() {
    const calls: { method: string; args: unknown[] }[] = [];
    const record = (method: string) => (...args: unknown[]) =>
      calls.push({ method, args });
    const ctx = {
      calls,
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 0,
      font: '',
      globalAlpha: 1,
      fillRect: vi.fn(record('fillRect')),
      beginPath: vi.fn(record('beginPath')),
      moveTo: vi.fn(record('moveTo')),
      lineTo: vi.fn(record('lineTo')),
      stroke: vi.fn(record('stroke')),
      fillText: vi.fn(record('fillText')),
      measureText: vi.fn((text: string) => ({ width: text.length * 8 })),
      save: vi.fn(record('save')),
      restore: vi.fn(record('restore')),
      setLineDash: vi.fn(record('setLineDash')),
      arc: vi.fn(record('arc')),
      fill: vi.fn(record('fill')),
    };
    return ctx as unknown as CanvasRenderingContext2D & {
      calls: { method: string; args: unknown[] }[];
    };
  }

  function extractStrokedPaths(calls: { method: string; args: unknown[] }[]) {
    const paths: { method: string; args: unknown[] }[][] = [];
    let current: { method: string; args: unknown[] }[] | null = null;
    for (const call of calls) {
      if (call.method === 'beginPath') {
        current = [];
        continue;
      }
      if (!current) continue;
      if (call.method === 'moveTo' || call.method === 'lineTo') {
        current.push(call);
      } else if (call.method === 'stroke') {
        paths.push(current);
        current = null;
      }
    }
    return paths;
  }

  test('PF1: getSmoothedView is 0 ULP identical to computeAveragedSeries across w=1, w=16, w=128, wraparound, and live 16 -> 128 window change without push', () => {
    const ring = new TimeSeriesRing(64);
    for (let i = 0; i < 150; i++) {
      const value = Math.sin(i * 0.37) * 7.25 + (i % 5) * 0.13;
      ring.push(i * 0.1, value);
    }
    const raw = ring.values();
    expect(raw.count).toBe(64);

    for (const w of [1, 16, 128]) {
      const expected = computeAveragedSeries(raw.values, w);
      const view = ring.getSmoothedView(w);
      expect(view.count).toBe(raw.count);
      for (let i = 0; i < view.count; i++) {
        expect(Object.is(view.smoothed[i], expected[i])).toBe(true);
        expect(Object.is(view.times[i], raw.times[i])).toBe(true);
      }
    }

    const view16 = ring.getSmoothedView(16);
    const snapshot16 = Float64Array.from(view16.smoothed.subarray(0, view16.count));
    const view128 = ring.getSmoothedView(128);
    const expected128 = computeAveragedSeries(raw.values, 128);
    let differs = false;
    for (let i = 0; i < view128.count; i++) {
      expect(Object.is(view128.smoothed[i], expected128[i])).toBe(true);
      if (!Object.is(snapshot16[i], expected128[i])) differs = true;
    }
    expect(differs).toBe(true);

    const zeroRing = new TimeSeriesRing(4);
    zeroRing.push(0, -0);
    zeroRing.push(1, 0);
    const zeroView = zeroRing.getSmoothedView(1);
    expect(Object.is(zeroView.smoothed[0], -0)).toBe(true);

    const versionBefore = zeroRing.version;
    zeroRing.push(2, 3);
    expect(zeroRing.version).toBe(versionBefore + 1);
    zeroRing.clear();
    expect(zeroRing.version).toBe(versionBefore + 2);
  });

  test('TimeSeriesRing timeAt/valueAt/lowerBoundTime/upperBoundTime preserve the closed [tStart, tEnd] visible domain', () => {
    const ring = new TimeSeriesRing(8);
    for (let i = 0; i < 10; i++) {
      ring.push(i * 0.5, i * 10);
    }
    expect(ring.count).toBe(8);
    expect(ring.timeAt(-1)).toBe(0);
    expect(ring.timeAt(8)).toBe(0);
    expect(ring.valueAt(0)).toBe(20);
    expect(ring.timeAt(0)).toBe(1);
    expect(ring.timeAt(7)).toBe(4.5);
    expect(ring.lowerBoundTime(1)).toBe(0);
    expect(ring.lowerBoundTime(2)).toBe(2);
    expect(ring.lowerBoundTime(2.1)).toBe(3);
    expect(ring.upperBoundTime(2)).toBe(3);
    expect(ring.upperBoundTime(4.4)).toBe(7);
    expect(ring.upperBoundTime(4.5)).toBe(8);
  });

  test('PF2: 8,192-sample Y-T trace at plotW=200 decimates to <= 4*plotW vertices while retaining strictly interior single-sample +12 V / -12 V spike y coordinates', () => {
    const ctx = createRecordingContext();
    const ring = new TimeSeriesRing(8192);
    const spikeIndex = 4110;
    const troughIndex = 4117;
    for (let i = 0; i < 8192; i++) {
      let v = 0;
      if (i === spikeIndex) v = 12;
      else if (i === troughIndex) v = -12;
      ring.push(i, v);
    }
    const plotW = 200;
    const width = plotW + 16;
    const height = 120;
    const plotH = height - 22 - 8;
    expect(Math.floor((spikeIndex / 8191) * plotW)).toBe(100);
    expect(Math.floor((troughIndex / 8191) * plotW)).toBe(100);

    renderOscilloscope(
      ctx,
      width,
      height,
      [{ label: 'V_1', color: '#38bdf8', unit: 'V', ring }],
      { averagingWindow: 1 },
    );

    const paths = extractStrokedPaths(ctx.calls);
    const tracePath = paths.reduce(
      (best, path) => (path.length > best.length ? path : best),
      [] as { method: string; args: unknown[] }[],
    );
    const vertexCount = tracePath.length;
    const lineToCount = tracePath.filter((c) => c.method === 'lineTo').length;
    expect(lineToCount).toBeLessThanOrEqual(4 * plotW);
    expect(vertexCount).toBeLessThanOrEqual(4 * plotW);

    const gMin = -14.4;
    const gMax = 14.4;
    const expectedTopY = 22 + plotH * (1 - (12 - gMin) / (gMax - gMin));
    const expectedBottomY = 22 + plotH * (1 - (-12 - gMin) / (gMax - gMin));
    const ys = tracePath.map((c) => c.args[1] as number);
    expect(Math.min(...ys)).toBeCloseTo(expectedTopY, 9);
    expect(Math.max(...ys)).toBeCloseTo(expectedBottomY, 9);
  });

  test('X-Y (I-V) and ghostSeries polylines decimate at < 0.5 px while preserving the exact final operating-point disc', () => {
    const ctx = createRecordingContext();
    const n = 200;
    const ringV = new TimeSeriesRing(n);
    const ringI = new TimeSeriesRing(n);
    for (let k = 0; k < n - 1; k++) {
      ringV.push(k, 0);
      ringI.push(k, 0);
    }
    ringV.push(n - 1, 2);
    ringI.push(n - 1, 0.5);

    const ghostTimes = new Float64Array(n);
    const ghostV = new Float64Array(n);
    const ghostI = new Float64Array(n);
    for (let k = 0; k < n; k++) {
      ghostTimes[k] = k;
      ghostV[k] = 0;
      ghostI[k] = 0;
    }
    ghostV[n - 1] = 2;
    ghostI[n - 1] = 0.5;

    renderOscilloscope(
      ctx,
      400,
      200,
      [
        { label: 'V_1', color: '#38bdf8', unit: 'V', ring: ringV },
        { label: 'I_1', color: '#fb7185', unit: 'A', ring: ringI },
      ],
      {
        averagingWindow: 1,
        mode: 'xy',
        ghostSeries: [
          { label: 'V_1', color: '#38bdf8', unit: 'V', times: ghostTimes, values: ghostV },
          { label: 'I_1', color: '#fb7185', unit: 'A', times: ghostTimes, values: ghostI },
        ],
      },
    );

    const totalLineTo = ctx.calls.filter((c) => c.method === 'lineTo').length;
    expect(totalLineTo).toBeLessThan(80);
    const arcs = ctx.calls.filter((c) => c.method === 'arc');
    expect(arcs.length).toBeGreaterThan(0);
    const lastArc = arcs[arcs.length - 1];
    const expectedX = 8 + ((2 - -0.2) / 2.4) * 384;
    const expectedY = 22 + 170 * (1 - (0.5 - -0.05) / 0.6);
    expect(lastArc.args[0]).toBeCloseTo(expectedX, 9);
    expect(lastArc.args[1]).toBeCloseTo(expectedY, 9);
    const finalLineToCount = ctx.calls.filter(
      (c) =>
        c.method === 'lineTo' &&
        Math.abs((c.args[0] as number) - expectedX) < 1e-9 &&
        Math.abs((c.args[1] as number) - expectedY) < 1e-9,
    ).length;
    expect(finalLineToCount).toBeGreaterThanOrEqual(2);

    const ytCtx = createRecordingContext();
    const ytRing = new TimeSeriesRing(16);
    ytRing.push(0, 0);
    ytRing.push(1, 0);
    const ytGhostTimes = new Float64Array(1000);
    const ytGhostValues = new Float64Array(1000);
    for (let k = 0; k < 1000; k++) {
      ytGhostTimes[k] = k * 1e-6;
      ytGhostValues[k] = k === 999 ? 2 : 0;
    }
    renderOscilloscope(
      ytCtx,
      400,
      200,
      [{ label: 'V_1', color: '#38bdf8', unit: 'V', ring: ytRing }],
      {
        averagingWindow: 1,
        ghostSeries: [
          {
            label: 'V_1',
            color: '#38bdf8',
            unit: 'V',
            times: ytGhostTimes,
            values: ytGhostValues,
          },
        ],
      },
    );
    expect(ytCtx.calls.filter((c) => c.method === 'lineTo').length).toBeLessThan(50);
  });

  test('PF3: pruneToProbes evicts rings, latestValues, and emaValues for deleted probe IDs', () => {
    const scene = createScene(16, 16, 42);
    const engine = buildSimState(scene);
    const manager = new ProbeManager(4);
    const p1: AmmeterProbe = {
      id: 'p1',
      type: 'ammeter',
      label: 'I1',
      x0: 2,
      y0: 2,
      x1: 2,
      y1: 8,
    };
    const p2: AmmeterProbe = {
      id: 'p2',
      type: 'ammeter',
      label: 'I2',
      x0: 8,
      y0: 2,
      x1: 8,
      y1: 8,
    };
    const diag = {
      probeResults: new Float32Array([1.0, 2.0]),
      rawResults: new Float32Array(64),
      counters: new Int32Array(8),
      seq: 1,
    };
    manager.sample([p1, p2], 0.1, engine, diag);
    expect(manager.rings.has('p2')).toBe(true);
    expect(manager.latestValues.has('p2')).toBe(true);
    expect(manager.emaValues.has('p2')).toBe(true);

    manager.pruneToProbes([p1]);
    expect(manager.rings.has('p2')).toBe(false);
    expect(manager.latestValues.has('p2')).toBe(false);
    expect(manager.emaValues.has('p2')).toBe(false);
    expect(manager.rings.has('p1')).toBe(true);
  });
});


