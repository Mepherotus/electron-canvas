/**
 * @module tests/ui/bandProfile.test.ts — Unit oracles for `sampleBandProfile` and `renderBandProfile`, including the PHYS-4 semiconductor-clamped 2.0-site spatial tent filter and contact-edge isolation.
 * @scope Covers 32-point sampling, EMA smoothing, live binding-energy updates, P/N depletion span classification, `E_F` Fermi alignment, renderer curves/badges, and `BAND_FIELD_FILTER_RADIUS_CELLS` reversal symmetry.
 * @anti-scope Must never issue GPU readbacks or depend on lesson presets.
 * @invariants
 * - THE bandProfile suite SHALL verify that the 2.0-site tent filter collapses stride-2 dopant-sublattice field ripples to a single central depletion span and excludes non-semiconductor Metal contact spikes.
 * - THE bandProfile suite SHALL assert exact reversal symmetry (`W_dep(P -> N) === W_dep(N -> P)`) with strict equality.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */
import { describe, test, expect, vi } from 'vitest';
import {
  BAND_FIELD_FILTER_RADIUS_CELLS,
  BAND_PROFILE_SAMPLE_COUNT,
  BAND_PROFILE_EMA_ALPHA,
  createBandProfileState,
  sampleBandProfile,
  renderBandProfile,
} from '../../src/ui/bandProfile.js';
import { createScene, paintRect, MaterialCode, MATERIALS } from '../../src/sim/scene.js';
import { updateMaterialSpec, resetMaterialsToDefault } from '../../src/sim/materials.js';
import { buildSimState } from '../../src/sim/simState.js';
import { siteMaterial } from '../../src/sim/scene.js';
import type { VoltmeterProbe } from '../../src/ui/probes.js';

describe('sampleBandProfile & renderBandProfile (Phase 5D)', () => {
  test('samples 32 points along primary voltmeter or horizontal midline when no voltmeter is placed', () => {
    const scene = createScene(40, 20, 42);
    paintRect(scene, 6, 4, 20, 16, MaterialCode.Acceptor);
    paintRect(scene, 20, 4, 34, 16, MaterialCode.Donor);
    const engine = buildSimState(scene);

    // 1. No voltmeter -> defaults to horizontal midline (0.15*W, 0.5*H) -> (0.85*W, 0.5*H)
    const midlineData = sampleBandProfile(scene, engine, []);
    expect(midlineData.ax).toBeCloseTo(6);
    expect(midlineData.ay).toBeCloseTo(10);
    expect(midlineData.bx).toBeCloseTo(34);
    expect(midlineData.by).toBeCloseTo(10);
    expect(midlineData.samples).toHaveLength(BAND_PROFILE_SAMPLE_COUNT);

    // 2. With voltmeter -> uses voltmeter coordinates
    const vProbe: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V_1',
      ax: 8,
      ay: 10,
      bx: 32,
      by: 10,
    };
    const vData = sampleBandProfile(scene, engine, [vProbe]);
    expect(vData.ax).toBe(8);
    expect(vData.bx).toBe(32);
    expect(vData.sourceLabel).toContain('V_1');
  });

  test('applies EMA smoothing (alpha = 0.15) and reflects live E_bind changes in E_C - E_V gap', () => {
    resetMaterialsToDefault();
    try {
      const scene = createScene(30, 16, 7);
      paintRect(scene, 4, 2, 26, 14, MaterialCode.Silicon);
      const engine = buildSimState(scene);
      const state = createBandProfileState();

      // Step 1: initial phi = 0
      engine.grid.phi.fill(0);
      const d0 = sampleBandProfile(scene, engine, [], null, state);
      expect(d0.samples[16].phi).toBeCloseTo(0, 5);
      expect(d0.samples[16].ec - d0.samples[16].ev).toBeCloseTo(
        MATERIALS[MaterialCode.Silicon].bindingEnergy,
        5,
      );

      // Step 2: step phi to +2.0 V -> EMA alpha = 0.15 yields phiEma = 0.30 V, qPhi = -0.30 eV
      engine.grid.phi.fill(2.0);
      const d1 = sampleBandProfile(scene, engine, [], null, state);
      expect(d1.samples[16].phi).toBeCloseTo(2.0 * BAND_PROFILE_EMA_ALPHA, 5);
      expect(d1.samples[16].qPhi).toBeCloseTo(-2.0 * BAND_PROFILE_EMA_ALPHA, 5);

      // Step 3: live update Silicon bindingEnergy to 1.60 eV -> E_C - E_V widens immediately
      updateMaterialSpec(MaterialCode.Silicon, { bindingEnergy: 1.6 });
      const d2 = sampleBandProfile(scene, engine, [], null, state);
      expect(d2.samples[16].ec - d2.samples[16].ev).toBeCloseTo(1.6, 5);
    } finally {
      resetMaterialsToDefault();
    }
  });

  test('identifies semiconductor depletion spans where |E_t(x)| > 0.08 V/cell and computes W_dep', () => {
    const scene = createScene(40, 20, 11);
    paintRect(scene, 4, 2, 36, 18, MaterialCode.Silicon);
    const engine = buildSimState(scene);

    // Inject strong electric field (|E_x| = 0.25 V/cell > 0.08) in middle 8 samples (k = 12..19)
    const bandProfile = new Float32Array(64);
    for (let k = 0; k < 32; k++) {
      bandProfile[2 * k] = (k - 16) * 0.1; // phi
      bandProfile[2 * k + 1] = k >= 12 && k <= 19 ? -0.25 : 0.01; // eTangential
    }

    const data = sampleBandProfile(scene, engine, [], {
      probeResults: new Float32Array(16),
      rawResults: new Float32Array(128),
      counters: new Int32Array(8),
      bandProfile,
    });

    expect(data.depletionSpans).toHaveLength(1);
    expect(data.depletionSpans[0].startIndex).toBe(12);
    expect(data.depletionSpans[0].endIndex).toBe(19);
    expect(data.depletionWidthCells).toBeGreaterThan(5);
  });

  test('P6: signed depletion width is invariant when the voltmeter orientation is reversed', () => {
    const scene = createScene(40, 20, 13);
    paintRect(scene, 4, 2, 20, 18, MaterialCode.Acceptor);
    paintRect(scene, 20, 2, 36, 18, MaterialCode.Donor);
    const engine = buildSimState(scene);
    engine.grid.ex.fill(-0.25);
    engine.grid.ey.fill(0);

    const forward: VoltmeterProbe = {
      id: 'v1', type: 'voltmeter', label: 'V_fwd', ax: 5, ay: 10, bx: 35, by: 10,
    };
    const reverse: VoltmeterProbe = {
      id: 'v1', type: 'voltmeter', label: 'V_rev', ax: 35, ay: 10, bx: 5, by: 10,
    };
    const fwd = sampleBandProfile(scene, engine, [forward]);
    const rev = sampleBandProfile(scene, engine, [reverse]);
    expect(fwd.depletionWidthCells).toBeGreaterThan(0);
    expect(rev.depletionWidthCells).toBeCloseTo(fwd.depletionWidthCells, 9);
  });

  test('P7: E_F alignment follows the live world fermiPressure instead of a hardcoded constant', () => {
    const scene = createScene(24, 8, 3);
    paintRect(scene, 0, 0, 8, 8, MaterialCode.Metal);
    paintRect(scene, 8, 0, 16, 8, MaterialCode.Donor);
    paintRect(scene, 16, 0, 24, 8, MaterialCode.Insulator);
    const engine = buildSimState(scene, { fermiPressure: 0.8 });
    const data = sampleBandProfile(scene, engine, []);
    const metal = data.samples.find((s) => s.matCode === MaterialCode.Metal);
    const donor = data.samples.find((s) => s.matCode === MaterialCode.Donor);
    expect(metal).toBeDefined();
    expect(donor).toBeDefined();
    expect(metal!.ef - metal!.ec).toBeCloseTo(0.8, 9);
    expect(donor!.ef - donor!.ec).toBeCloseTo(0.2, 9);
  });

  test('D4a: 2.0-site tent filter collapses stride-2 dopant-sublattice ripples into one central depletion span', () => {
    expect(BAND_FIELD_FILTER_RADIUS_CELLS).toBe(2.0);
    const scene = createScene(70, 40, 1);
    paintRect(scene, 25, 23, 35, 30, MaterialCode.Acceptor);
    paintRect(scene, 35, 23, 45, 30, MaterialCode.Donor);
    const engine = buildSimState(scene);

    const ax = 24;
    const ay = 26;
    const bx = 46;
    const by = 26;
    const bandProfile = new Float32Array(BAND_PROFILE_SAMPLE_COUNT * 2);
    for (let k = 0; k < BAND_PROFILE_SAMPLE_COUNT; k++) {
      const x = ((BAND_PROFILE_SAMPLE_COUNT - 1 - k) * ax + k * bx) / (BAND_PROFILE_SAMPLE_COUNT - 1);
      let eTang = 0;
      if (x >= 25 && x < 45) {
        eTang =
          0.22 * Math.sin(Math.PI * x) +
          (x >= 33.5 && x <= 36.5 ? -0.30 : 0.0);
      }
      bandProfile[2 * k] = 0;
      bandProfile[2 * k + 1] = eTang;
    }
    const probe: VoltmeterProbe = {
      id: 'v1',
      type: 'voltmeter',
      label: 'V_diode',
      ax,
      ay,
      bx,
      by,
    };
    const data = sampleBandProfile(scene, engine, [probe], {
      probeResults: new Float32Array(16),
      rawResults: new Float32Array(128),
      counters: new Int32Array(8),
      bandProfile,
    });

    expect(data.depletionSpans).toHaveLength(1);
    expect(data.depletionWidthCells).toBeLessThan(5.5);
  });

  test('D4b: Metal contact spikes are excluded from semiconductor samples and reversal symmetry is exact', () => {
    const scene = createScene(70, 40, 1);
    paintRect(scene, 20, 23, 25, 30, MaterialCode.Metal);
    paintRect(scene, 25, 23, 35, 30, MaterialCode.Acceptor);
    paintRect(scene, 35, 23, 45, 30, MaterialCode.Donor);
    paintRect(scene, 45, 23, 50, 30, MaterialCode.Metal);
    const engine = buildSimState(scene);

    const buildProfile = (
      ax: number,
      bx: number,
      fieldAt: (x: number) => number,
    ): Float32Array => {
      const bandProfile = new Float32Array(BAND_PROFILE_SAMPLE_COUNT * 2);
      for (let k = 0; k < BAND_PROFILE_SAMPLE_COUNT; k++) {
        const x = ((BAND_PROFILE_SAMPLE_COUNT - 1 - k) * ax + k * bx) / (BAND_PROFILE_SAMPLE_COUNT - 1);
        bandProfile[2 * k] = 0;
        bandProfile[2 * k + 1] = fieldAt(x);
      }
      return bandProfile;
    };
    const asProbe = (ax: number, bx: number): VoltmeterProbe => ({
      id: 'v1',
      type: 'voltmeter',
      label: 'V_diode',
      ax,
      ay: 26,
      bx,
      by: 26,
    });
    const diagnostics = (bandProfile: Float32Array) => ({
      probeResults: new Float32Array(16),
      rawResults: new Float32Array(128),
      counters: new Int32Array(8),
      bandProfile,
    });

    const metalSpikeProfile = buildProfile(22, 48, (x) =>
      siteMaterial(scene, Math.floor(x), 26) === MaterialCode.Metal ? -0.90 : 0.0,
    );
    const zeroData = sampleBandProfile(
      scene,
      engine,
      [asProbe(22, 48)],
      diagnostics(metalSpikeProfile),
    );
    expect(zeroData.depletionWidthCells).toBe(0);
    expect(zeroData.depletionSpans).toHaveLength(0);

    const symmetricField = (x: number): number => {
      if (siteMaterial(scene, Math.floor(x), 26) === MaterialCode.Metal) return 0;
      return x >= 32 && x <= 38 ? -0.30 : 0.0;
    };
    const forward = sampleBandProfile(
      scene,
      engine,
      [asProbe(22, 48)],
      diagnostics(buildProfile(22, 48, symmetricField)),
    );
    const reverse = sampleBandProfile(
      scene,
      engine,
      [asProbe(48, 22)],
      diagnostics(buildProfile(48, 22, (x) => -symmetricField(x))),
    );
    expect(forward.depletionWidthCells).toBeGreaterThan(0);
    expect(reverse.depletionWidthCells).toBe(forward.depletionWidthCells);
    expect(reverse.depletionSpans.length).toBe(forward.depletionSpans.length);
  });

  test('renderBandProfile draws E_C, E_V, E_F, -q*phi curves and W_dep badge onto canvas context', () => {
    const scene = createScene(40, 20, 11);
    paintRect(scene, 4, 2, 36, 18, MaterialCode.Silicon);
    const engine = buildSimState(scene);
    engine.grid.ex.fill(-0.2);

    const data = sampleBandProfile(scene, engine, []);
    const texts: string[] = [];
    const mockCtx = {
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      font: '',
      fillRect: vi.fn(),
      beginPath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      stroke: vi.fn(),
      setLineDash: vi.fn(),
      save: vi.fn(),
      restore: vi.fn(),
      fillText: vi.fn((t: string) => texts.push(t)),
      measureText: vi.fn((t: string) => ({ width: t.length * 7 })),
    } as unknown as CanvasRenderingContext2D;

    renderBandProfile(mockCtx, 600, 110, data);

    expect(mockCtx.fillRect).toHaveBeenCalledWith(0, 0, 600, 110);
    expect(mockCtx.stroke).toHaveBeenCalled();
    expect(texts.some((t) => t.includes('E_C (Conduction)'))).toBe(true);
    expect(texts.some((t) => t.includes('E_V (Valence)'))).toBe(true);
    expect(texts.some((t) => t.includes('E_F (Fermi)'))).toBe(true);
    expect(texts.some((t) => t.includes('W_dep ='))).toBe(true);
  });

  test('renderBandProfile gates amber depletion shading on P+N samples, omits W_dep for metal-only, and prints muted W_dep = 0.0 cells for uniform Silicon', () => {
    const makeCaptureCtx = () => {
      const fillRects: Array<{ fillStyle: string; x: number; y: number; w: number; h: number }> = [];
      const texts: Array<{ fillStyle: string; text: string }> = [];
      const ctx = {
        fillStyle: '',
        strokeStyle: '',
        lineWidth: 1,
        font: '',
        fillRect: vi.fn((x: number, y: number, w: number, h: number) => {
          fillRects.push({ fillStyle: String(ctx.fillStyle), x, y, w, h });
        }),
        beginPath: vi.fn(),
        moveTo: vi.fn(),
        lineTo: vi.fn(),
        stroke: vi.fn(),
        setLineDash: vi.fn(),
        save: vi.fn(),
        restore: vi.fn(),
        fillText: vi.fn((text: string) => {
          texts.push({ fillStyle: String(ctx.fillStyle), text });
        }),
        measureText: vi.fn((t: string) => ({ width: t.length * 7 })),
      } as unknown as CanvasRenderingContext2D;
      return { ctx, fillRects, texts };
    };

    // 1. Metal-only profile omits W_dep entirely.
    const metalScene = createScene(40, 20, 11);
    paintRect(metalScene, 4, 2, 36, 18, MaterialCode.Metal);
    const metalData = sampleBandProfile(metalScene, buildSimState(metalScene), []);
    const metalCapture = makeCaptureCtx();
    renderBandProfile(metalCapture.ctx, 600, 110, metalData);
    expect(metalCapture.texts.some((t) => t.text.includes('W_dep'))).toBe(false);
    expect(
      metalCapture.fillRects.some((r) => r.fillStyle === 'rgba(251, 191, 36, 0.14)'),
    ).toBe(false);

    // 2. Uniform Silicon with strong field emits no amber shading and muted W_dep = 0.0 cells.
    const siliconScene = createScene(40, 20, 11);
    paintRect(siliconScene, 4, 2, 36, 18, MaterialCode.Silicon);
    const siliconEngine = buildSimState(siliconScene);
    siliconEngine.grid.ex.fill(-0.25);
    const siliconData = sampleBandProfile(siliconScene, siliconEngine, []);
    expect(siliconData.depletionWidthCells).toBeGreaterThan(0);
    const siliconCapture = makeCaptureCtx();
    renderBandProfile(siliconCapture.ctx, 600, 110, siliconData);
    expect(
      siliconCapture.fillRects.some((r) => r.fillStyle === 'rgba(251, 191, 36, 0.14)'),
    ).toBe(false);
    const siliconBadge = siliconCapture.texts.find((t) => t.text.includes('W_dep'));
    expect(siliconBadge?.text).toBe('W_dep = 0.0 cells');
    expect(siliconBadge?.fillStyle).toBe('#94A3B8');

    // 3. P-N junction emits amber depletion shading and a positive W_dep badge.
    const pnScene = createScene(40, 20, 13);
    paintRect(pnScene, 4, 2, 20, 18, MaterialCode.Acceptor);
    paintRect(pnScene, 20, 2, 36, 18, MaterialCode.Donor);
    const pnEngine = buildSimState(pnScene);
    pnEngine.grid.ex.fill(-0.25);
    pnEngine.grid.ey.fill(0);
    const pnData = sampleBandProfile(pnScene, pnEngine, []);
    expect(pnData.depletionWidthCells).toBeGreaterThan(0);
    const pnCapture = makeCaptureCtx();
    renderBandProfile(pnCapture.ctx, 600, 110, pnData);
    expect(
      pnCapture.fillRects.some((r) => r.fillStyle === 'rgba(251, 191, 36, 0.14)'),
    ).toBe(true);
    const pnBadge = pnCapture.texts.find((t) => t.text.includes('W_dep'));
    expect(pnBadge?.text).toBe(`W_dep = ${pnData.depletionWidthCells.toFixed(1)} cells`);
    expect(pnBadge?.fillStyle).toBe('#fbbf24');
  });
});
