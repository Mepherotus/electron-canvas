/**
 * @module tests/ui/experiments.test.ts — Stage-1 classroom preset metadata, progressive-disclosure UI profiles, stability, probe geometry, and Block B (`L06`–`L08`), Block C (`L10`), plus Block D (`L12`–`L13`) storyboard contracts.
 * @scope Covers the 14 `STAGE1_EXPERIMENTS` presets, scene builders, default probes, Phase 6B structural oracles for B4 (`L06` step 3 `bindingEnergy = 0.02 eV`) and B5 (`L07` inclusive stride-2 `cellPatches`, 18 Donors >= 1 cell clear of Metal, `x = 28/42` Metal), Phase 6C `L10` `70x40` `G0_planar_8ion` geometry/probes/storyboard oracles (`C1`–`C4`), and Phase 6D D5/D6 RC override and locked geometry oracles.
 * @anti-scope Must never launch a browser or Dawn GPU; dynamic GPU contracts live in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`.
 * @invariants
 * - THE experiments tests SHALL verify `L06` steps `0..2` omit Silicon `bindingEnergy` overrides (`2.70 eV`) and step `3` sets `0.02 eV` at `T = 0.25 eV`.
 * - THE experiments tests SHALL verify `L07` steps `1..3` use inclusive `x1 = 41` stride-2 patches producing `18` Donor sites at even `(x, y)` clear of Metal `x = 28/42`, and that `L08` sets `voltageMapMode: 'rho'` only on steps `0` and `3`.
 * - THE experiments tests SHALL verify `L10` (`f9-mosfet-transistor`) builds the locked `70x40` `G0_planar_8ion` scene (`8` sparse `Acceptor` ions, `Vacuum` flanks, `2`-cell `Insulator` gate oxide, insulated Gate, no `pumpRate` override), orders default probes `[V_channel, V_gs, I_DS]`, and pins `V_DS = [6, 6, 6, 6]`, `V_GS = [0, 2, 7, 7]`, `activeDockTab = ['band', 'scope', 'scope', 'scope']`, `scopeMode = ['yt', 'yt', 'yt', 'xy']`, and `showPrediction = [false, false, false, true]`.
 * - THE experiments tests SHALL verify Block D `f10-rc-lowpass` steps `1..3` and `f11-rc-highpass` steps `2..3` carry anti-phase (`|Δphase| = 180 deg`) zero-DC `acAmp = 4.0` AC overrides and `buildScene()` yields `96`/`140` pure Insulator sites with `V_bd >= 2.5 * 8.0` (D5/D6).
 * - THE experiments tests SHALL verify `f8-pn-diode.uiProfile.voltageRange` is `{ min: -8, max: 15 }` and its guidance and Step 4 callout direct sweeping `+13 V` to `-8 V` while observing `Charge rho`, `Band`, `W_dep`, `🔓 Teacher`, and Zener breakdown alongside `'⚡ PSU'`.
 * @see ../../src/ui/experiments.ts
 */
import { describe, it, expect } from 'vitest';
import {
  CANONICAL_LESSON_WORLD,
  checkStability,
  DEFAULT_WORLD,
  resolveWorldSettings,
} from '../../src/sim/world.js';
import { MaterialCode } from '../../src/sim/scene.js';
import { DEFAULT_MATERIALS } from '../../src/sim/materials.js';
import { applyPatchMaterials } from '../../src/sim/morph.js';
import {
  buildSimState,
  getGateVoltage,
  hasInsulatedGate,
} from '../../src/sim/simState.js';
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  buildF9MosfetScene,
  buildRcAcOverrides,
  buildRcDcOverrides,
  rcBreakdownVoltage,
} from '../../src/ui/experiments.js';
import { evaluateProbe } from '../../src/ui/probes.js';

describe('Stage-1 Classroom Experiments', () => {
  it('defines exactly 14 curated classroom presets in STAGE1_EXPERIMENTS', () => {
    expect(STAGE1_EXPERIMENTS).toHaveLength(14);
    const ids = STAGE1_EXPERIMENTS.map((e) => e.id);
    expect(ids).toEqual([
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
      'f3-energy-through-field',
      'f4-capacitor',
      'f5-inductor',
      'f6-metal-temperature',
      'f7-silicon-temperature',
      'f7b-extrinsic-doping',
      'f8-pn-diode',
      'f9-mosfet-transistor',
      'f10-rc-lowpass',
      'f11-rc-highpass',
      'sandbox-editor',
    ]);
  });

  it('retrieves presets by ID and throws on unknown ID', () => {
    for (const preset of STAGE1_EXPERIMENTS) {
      expect(getExperimentById(preset.id)).toBe(preset);
    }
    expect(() => getExperimentById('non-existent-experiment')).toThrow(/Unknown experiment preset/i);
  });

  it('provides complete metadata, guidance, and default layers for every preset', () => {
    for (const preset of STAGE1_EXPERIMENTS) {
      expect(preset.id).toBeTruthy();
      expect(preset.title).toBeTruthy();
      expect(preset.subtitle).toBeTruthy();
      expect(preset.guidance.length).toBeGreaterThan(10);
      expect(preset.uiProfile).toBeDefined();
      expect(preset.defaultLayers).toBeDefined();
      expect(Array.isArray(preset.uiProfile.visibleBrushes)).toBe(true);
      expect(Array.isArray(preset.uiProfile.visibleLayers)).toBe(true);
      expect(Array.isArray(preset.defaultProbes)).toBe(true);
    }
  });

  it('includes educational prediction questions on all guided classroom experiments', () => {
    const guidedIds = [
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
      'f3-energy-through-field',
      'f4-capacitor',
      'f5-inductor',
      'f6-metal-temperature',
      'f7-silicon-temperature',
      'f7b-extrinsic-doping',
      'f8-pn-diode',
      'f9-mosfet-transistor',
      'f10-rc-lowpass',
      'f11-rc-highpass',
    ];

    for (const id of guidedIds) {
      const preset = getExperimentById(id);
      expect(preset.prediction).toBeDefined();
      const q = preset.prediction!;
      expect(q.prompt).toBeTruthy();
      expect(q.options.length).toBeGreaterThanOrEqual(2);
      expect(q.correctIndex).toBeGreaterThanOrEqual(0);
      expect(q.correctIndex).toBeLessThan(q.options.length);
      expect(q.explanation.length).toBeGreaterThan(10);
    }
  });

  it('enforces progressive disclosure UI profiles across presets', () => {
    // 1. First lesson (Field before flow): no brushes, only voltage slider, freeElectrons + electricField, no probes
    const f2 = getExperimentById('f2-field-before-flow');
    expect(f2.uiProfile.visibleBrushes).toEqual([]);
    expect(f2.uiProfile.showVoltageSlider).toBe(true);
    expect(f2.uiProfile.showTemperatureSlider).toBe(false);
    expect(f2.uiProfile.showSwitchToggle).toBe(false);
    expect(f2.uiProfile.showWorldSettings).toBe(false);
    expect(f2.uiProfile.allowProbes).toBe(false);
    expect(f2.uiProfile.visibleLayers).toContain('freeElectrons');
    expect(f2.uiProfile.visibleLayers).toContain('electricField');

    // 2. Wide vs narrow: metal and eraser brushes unlocked, probes allowed
    const f1 = getExperimentById('f1-wide-vs-narrow');
    expect(f1.uiProfile.visibleBrushes).toContain('metal');
    expect(f1.uiProfile.visibleBrushes).toContain('eraser');
    expect(f1.uiProfile.allowProbes).toBe(true);

    // 4. Capacitor: insulator and eraser brushes unlocked
    const f4 = getExperimentById('f4-capacitor');
    expect(f4.uiProfile.visibleBrushes).toContain('insulator');
    expect(f4.uiProfile.visibleBrushes).toContain('eraser');
    expect(f4.uiProfile.allowProbes).toBe(true);

    // 5. Inductor: switch toggle unlocked, tuned c=5 override
    const f5 = getExperimentById('f5-inductor');
    expect(f5.uiProfile.showSwitchToggle).toBe(true);
    expect(f5.worldOverrides?.c).toBe(5);

    // 6. Metal temperature: surroundings temperature slider unlocked, displacementOnly scattering override
    const f6 = getExperimentById('f6-metal-temperature');
    expect(f6.uiProfile.showTemperatureSlider).toBe(true);
    expect(f6.worldOverrides?.latticeScattering).toBe('displacementOnly');

    // 7. Silicon temperature: silicon brush, vacancies & bonding layers visible, voltage & temperature sliders unlocked
    const f7 = getExperimentById('f7-silicon-temperature');
    expect(f7.title).toBe('7. Intrinsic Silicon & Temperature (Thermistor)');
    expect(f7.uiProfile.showVoltageSlider).toBe(true);
    expect(f7.uiProfile.showTemperatureSlider).toBe(true);
    expect(f7.uiProfile.visibleLayers).toContain('vacancies');
    expect(f7.uiProfile.visibleLayers).toContain('bondingElectrons');

    // 8. N-type vs P-type Doping: majority carriers, ammeter probes on both branches
    const f7b = getExperimentById('f7b-extrinsic-doping');
    expect(f7b.title).toBe('8. N-Type vs. P-Type Doping (Majority Carriers)');
    expect(f7b.uiProfile.visibleBrushes).toEqual(['silicon', 'donor', 'acceptor', 'metal', 'eraser', 'psu']);
    expect(f7b.uiProfile.showVoltageSlider).toBe(true);
    expect(f7b.uiProfile.showTemperatureSlider).toBe(true);
    expect(f7b.uiProfile.showSwitchToggle).toBe(false);
    expect(f7b.uiProfile.showGateVoltageSlider).toBe(false);
    expect(f7b.uiProfile.visibleLayers).toContain('vacancies');
    expect(f7b.uiProfile.visibleLayers).toContain('bondingElectrons');
    expect(f7b.uiProfile.allowProbes).toBe(true);
    expect(f7b.defaultProbes).toHaveLength(3);

    // 9. PN Junction Diode: donor, acceptor, silicon, metal, eraser brushes visible, vacancies & voltageMap visible
    const f8 = getExperimentById('f8-pn-diode');
    expect(f8.title).toBe('9. PN Junction & Diode (Depletion & Rectification)');
    expect(f8.guidance).toContain('⚡ PSU');
    expect(f8.uiProfile.visibleBrushes).toEqual(['donor', 'acceptor', 'silicon', 'metal', 'eraser']);
    expect(f8.uiProfile.showVoltageSlider).toBe(true);
    expect(f8.uiProfile.showTemperatureSlider).toBe(true);
    expect(f8.uiProfile.showSwitchToggle).toBe(false);
    expect(f8.uiProfile.visibleLayers).toContain('vacancies');
    expect(f8.uiProfile.visibleLayers).toContain('voltageMap');
    expect(f8.uiProfile.allowProbes).toBe(true);

    // 10. MOSFET Transistor: gate voltage slider, insulated gate, probes allowed
    const f9 = getExperimentById('f9-mosfet-transistor');
    expect(f9.title).toBe('10. Field-Effect Transistor (N-Channel MOSFET)');
    expect(f9.uiProfile.showGateVoltageSlider).toBe(true);
    expect(f9.uiProfile.showVoltageSlider).toBe(true);
    expect(f9.uiProfile.showTemperatureSlider).toBe(true);
    expect(f9.uiProfile.showSwitchToggle).toBe(false);
    expect(f9.defaultGateVoltage).toBe(0.0);
    expect(f9.uiProfile.visibleBrushes).toContain('insulator');
    expect(f9.uiProfile.visibleBrushes).toContain('silicon');
    expect(f9.uiProfile.allowProbes).toBe(true);
    expect(f9.defaultProbes).toHaveLength(3);

    // 11. RC Low-Pass Filter: psu/insulator/eraser brushes, probes allowed
    const f10 = getExperimentById('f10-rc-lowpass');
    expect(f10.title).toBe('11. RC Low-Pass Filter');
    expect(f10.uiProfile.visibleBrushes).toEqual(['insulator', 'eraser', 'psu']);
    expect(f10.uiProfile.allowProbes).toBe(true);
    expect(f10.defaultProbes).toHaveLength(3);

    // 12. RC High-Pass Filter: psu/insulator/eraser brushes, probes allowed
    const f11 = getExperimentById('f11-rc-highpass');
    expect(f11.title).toBe('12. RC High-Pass Filter & Edge Detector');
    expect(f11.uiProfile.visibleBrushes).toEqual(['insulator', 'eraser', 'psu']);
    expect(f11.uiProfile.allowProbes).toBe(true);
    expect(f11.defaultProbes).toHaveLength(3);

    // 13. Sandbox: all brushes, world settings, all layers unlocked
    const sandbox = getExperimentById('sandbox-editor');
    expect(sandbox.title).toBe('13. Open Sandbox Editor (Teacher / Authoring Mode)');
    expect(sandbox.uiProfile.showGateVoltageSlider).toBe(false);
    expect(sandbox.uiProfile.visibleBrushes).toContain('metal');
    expect(sandbox.uiProfile.visibleBrushes).toContain('insulator');
    expect(sandbox.uiProfile.visibleBrushes).toContain('contactPlus');
    expect(sandbox.uiProfile.visibleBrushes).toContain('contactMinus');
    expect(sandbox.uiProfile.visibleBrushes).toContain('switch');
    expect(sandbox.uiProfile.visibleBrushes).toContain('eraser');
    expect(sandbox.uiProfile.visibleBrushes).toContain('silicon');
    expect(sandbox.uiProfile.visibleBrushes).toContain('donor');
    expect(sandbox.uiProfile.visibleBrushes).toContain('acceptor');
    expect(sandbox.uiProfile.showWorldSettings).toBe(true);
    expect(sandbox.uiProfile.showVoltageSlider).toBe(true);
    expect(sandbox.uiProfile.showTemperatureSlider).toBe(true);
    expect(sandbox.uiProfile.showSwitchToggle).toBe(true);
  });

  it('configures circuit presets with grid-matched coreRepulsion=0.45, coreRadius=0.5, T=0.25, and pre-populated capacitor dielectric', () => {
    const f2 = getExperimentById('f2-field-before-flow');
    expect(f2.buildScene().source.voltage).toBe(4.0);
    expect(f2.worldOverrides?.latticeScattering).toBe('displacementOnly');
    expect(f2.worldOverrides?.coreRepulsion).toBe(0.45);
    expect(f2.worldOverrides?.coreRadius).toBe(0.5);
    const f2World = resolveWorldSettings(f2.worldOverrides);
    expect(f2World.surroundingsTemperature).toBe(0.25);
    expect(f2World.pumpRate).toBe(8);

    const f4 = getExperimentById('f4-capacitor');
    const f4Scene = f4.buildScene();
    expect(f4Scene.source.voltage).toBe(4.0);
    expect(f4.worldOverrides?.coreRepulsion).toBe(0.45);
    expect(f4.worldOverrides?.coreRadius).toBe(0.5);
    // Verify dielectric (Insulator) sites exist inside the capacitor gap x in [33, 37), y in [15, 25)
    let gapInsulatorCount = 0;
    for (let y = 15; y < 25; y++) {
      for (let x = 33; x < 37; x++) {
        if (f4Scene.materials[y * f4Scene.width + x] === MaterialCode.Insulator) {
          gapInsulatorCount++;
        }
      }
    }
    expect(gapInsulatorCount).toBeGreaterThan(0);
  });

  it('builds valid scenes, passes numerical stability, has valid probes, and initializes finite SimState for all 14 presets', () => {
    expect(STAGE1_EXPERIMENTS).toHaveLength(14);
    for (const preset of STAGE1_EXPERIMENTS) {
      const scene = preset.buildScene();
      expect(scene.width).toBeGreaterThan(0);
      expect(scene.height).toBeGreaterThan(0);
      expect(scene.materials.length).toBe(scene.width * scene.height);

      // 1. Verify numerical stability criteria
      const world = { ...DEFAULT_WORLD, ...preset.worldOverrides };
      const report = checkStability(world, 1.0);
      expect(report.ok).toBe(true);

      // 2. Verify all default probes are valid and within scene bounds
      for (const probe of preset.defaultProbes) {
        expect(probe.id).toBeTruthy();
        expect(probe.label).toBeTruthy();
        if (probe.type === 'voltmeter') {
          expect(probe.ax).toBeGreaterThanOrEqual(0);
          expect(probe.ax).toBeLessThanOrEqual(scene.width);
          expect(probe.ay).toBeGreaterThanOrEqual(0);
          expect(probe.ay).toBeLessThanOrEqual(scene.height);
          expect(probe.bx).toBeGreaterThanOrEqual(0);
          expect(probe.bx).toBeLessThanOrEqual(scene.width);
          expect(probe.by).toBeGreaterThanOrEqual(0);
          expect(probe.by).toBeLessThanOrEqual(scene.height);
        } else if (probe.type === 'ammeter') {
          expect(probe.x0).toBeGreaterThanOrEqual(0);
          expect(probe.x0).toBeLessThanOrEqual(scene.width);
          expect(probe.y0).toBeGreaterThanOrEqual(0);
          expect(probe.y0).toBeLessThanOrEqual(scene.height);
          expect(probe.x1).toBeGreaterThanOrEqual(0);
          expect(probe.x1).toBeLessThanOrEqual(scene.width);
          expect(probe.y1).toBeGreaterThanOrEqual(0);
          expect(probe.y1).toBeLessThanOrEqual(scene.height);
        } else if (probe.type === 'thermometer') {
          expect(probe.x).toBeGreaterThanOrEqual(0);
          expect(probe.x).toBeLessThanOrEqual(scene.width);
          expect(probe.y).toBeGreaterThanOrEqual(0);
          expect(probe.y).toBeLessThanOrEqual(scene.height);
        }
      }

      // 3. Construct initial SimState (multi-frame GPU stepping is verified in tests/gpu/sessionController.test.ts)
      const state = buildSimState(scene, preset.worldOverrides);
      expect(state.scene.width).toBe(scene.width);
      expect(state.electrons.count).toBeGreaterThan(0);

      // 4. Verify initial fields and particles are clean and finite (no NaNs or infinities)
      for (let i = 0; i < Math.min(100, state.grid.bz.length); i++) {
        expect(Number.isFinite(state.grid.bz[i])).toBe(true);
        expect(Number.isFinite(state.grid.ex[i])).toBe(true);
        expect(Number.isFinite(state.grid.ey[i])).toBe(true);
      }
      for (let i = 0; i < Math.min(50, state.electrons.count); i++) {
        expect(Number.isFinite(state.electrons.x[i])).toBe(true);
        expect(Number.isFinite(state.electrons.y[i])).toBe(true);
        expect(Number.isFinite(state.electrons.vx[i])).toBe(true);
        expect(Number.isFinite(state.electrons.vy[i])).toBe(true);
      }

      // 5. Verify all default probes evaluate cleanly on the initial SimState
      for (const probe of preset.defaultProbes) {
        const val = evaluateProbe(probe, state);
        expect(Number.isFinite(val)).toBe(true);
      }
    }
  });

  it('builds f5-inductor hollow-core coil scene with switch, exterior contacts, sponge clearance, and default probes', () => {
    const preset = getExperimentById('f5-inductor');
    const scene = preset.buildScene();
    expect(scene.width).toBe(70);
    expect(scene.height).toBe(40);
    expect(scene.source.voltage).toBe(8.0);
    expect(scene.source.on).toBe(true);
    expect(scene.switchOpen).toBe(false);

    // Verify materials present in scene
    let metalCount = 0;
    let switchCount = 0;
    let contactPlusCount = 0;
    let contactMinusCount = 0;
    for (const mat of scene.materials) {
      if (mat === MaterialCode.Metal) metalCount++;
      if (mat === MaterialCode.Switch) switchCount++;
      if (mat === MaterialCode.ContactPlus) contactPlusCount++;
      if (mat === MaterialCode.ContactMinus) contactMinusCount++;
    }
    expect(metalCount).toBeGreaterThan(100);
    expect(switchCount).toBe(16); // 2x8 Switch sites [30, 32) x [6, 14)
    expect(contactPlusCount).toBe(130); // [14, 24) x [21, 34)
    expect(contactMinusCount).toBe(130); // [14, 24) x [6, 19)

    // The [24, 46) x [14, 26) hollow core is 258 pure Vacuum sites with 0 contact sites
    let vacCoreSites = 0;
    for (let y = 14; y < 26; y++) {
      for (let x = 24; x < 46; x++) {
        const mat = scene.materials[y * scene.width + x]!;
        expect(mat === MaterialCode.ContactPlus || mat === MaterialCode.ContactMinus).toBe(false);
        if (mat === MaterialCode.Vacuum) vacCoreSites++;
      }
    }
    expect(vacCoreSites).toBe(258);

    // Sponge clearance: every non-Vacuum site stays >= 6 sites (>= 12 Yee cells) from every
    // domain edge, inside [14, 54) x [6, 34).
    let minX = scene.width;
    let maxX = -1;
    let minY = scene.height;
    let maxY = -1;
    for (let y = 0; y < scene.height; y++) {
      for (let x = 0; x < scene.width; x++) {
        if (scene.materials[y * scene.width + x] === MaterialCode.Vacuum) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
    expect(minX).toBeGreaterThanOrEqual(14);
    expect(maxX).toBeLessThan(54);
    expect(minY).toBeGreaterThanOrEqual(6);
    expect(maxY).toBeLessThan(34);
    expect(minX).toBeGreaterThanOrEqual(6);
    expect(minY).toBeGreaterThanOrEqual(6);
    expect(scene.width - 1 - maxX).toBeGreaterThanOrEqual(6);
    expect(scene.height - 1 - maxY).toBeGreaterThanOrEqual(6);

    // Canonical delocalization owns the inductive loop; no legacy low-core-repulsion override.
    expect(preset.worldOverrides?.coreRepulsion).toBe(0.45);
    expect('relaxCoupling' in (preset.worldOverrides ?? {})).toBe(false);

    // Default probes include the coil ammeter and the switch-gap voltmeter.
    expect(preset.defaultProbes).toHaveLength(2);
    const coilProbe = preset.defaultProbes.find((p) => p.type === 'ammeter' && p.label === 'I_coil');
    const switchProbe = preset.defaultProbes.find((p) => p.type === 'voltmeter' && p.label === 'V_switch');
    expect(coilProbe).toEqual({ id: 'a1', type: 'ammeter', label: 'I_coil', x0: 36, y0: 26, x1: 36, y1: 34 });
    expect(switchProbe).toEqual({ id: 'v1', type: 'voltmeter', label: 'V_switch', ax: 28, ay: 10, bx: 34, by: 10 });

    const copyTexts = [
      preset.title,
      preset.guidance,
      preset.prediction!.prompt,
      ...(preset.steps ?? []).flatMap((step) => step.callouts.map((callout) => callout.bodyHtml)),
    ];
    for (const text of copyTexts) {
      expect(text).not.toMatch(/spiral|3-turn|5×|5x|30\s*V/i);
    }
  });

  it('positions default probes within scene bounds for presets with probes', () => {
    for (const preset of STAGE1_EXPERIMENTS) {
      const scene = preset.buildScene();
      for (const probe of preset.defaultProbes) {
        expect(probe.id).toBeTruthy();
        expect(probe.label).toBeTruthy();
        if (probe.type === 'voltmeter') {
          expect(probe.ax).toBeGreaterThanOrEqual(0);
          expect(probe.ax).toBeLessThanOrEqual(scene.width);
          expect(probe.ay).toBeGreaterThanOrEqual(0);
          expect(probe.ay).toBeLessThanOrEqual(scene.height);
          expect(probe.bx).toBeGreaterThanOrEqual(0);
          expect(probe.bx).toBeLessThanOrEqual(scene.width);
          expect(probe.by).toBeGreaterThanOrEqual(0);
          expect(probe.by).toBeLessThanOrEqual(scene.height);
        } else if (probe.type === 'ammeter') {
          expect(probe.x0).toBeGreaterThanOrEqual(0);
          expect(probe.x0).toBeLessThanOrEqual(scene.width);
          expect(probe.y0).toBeGreaterThanOrEqual(0);
          expect(probe.y0).toBeLessThanOrEqual(scene.height);
          expect(probe.x1).toBeGreaterThanOrEqual(0);
          expect(probe.x1).toBeLessThanOrEqual(scene.width);
          expect(probe.y1).toBeGreaterThanOrEqual(0);
          expect(probe.y1).toBeLessThanOrEqual(scene.height);
        } else if (probe.type === 'thermometer') {
          expect(probe.x).toBeGreaterThanOrEqual(0);
          expect(probe.x).toBeLessThanOrEqual(scene.width);
          expect(probe.y).toBeGreaterThanOrEqual(0);
          expect(probe.y).toBeLessThanOrEqual(scene.height);
        }
      }
    }
  });

  it('configures circuit presets with smooth propagation speed c: 5', () => {
    const circuitPresets = [
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
      'f3-energy-through-field',
      'f4-capacitor',
      'f5-inductor',
      'f6-metal-temperature',
      'f7-silicon-temperature',
      'f7b-extrinsic-doping',
      'f8-pn-diode',
      'f9-mosfet-transistor',
      'f10-rc-lowpass',
      'f11-rc-highpass',
      'sandbox-editor',
    ];
    for (const id of circuitPresets) {
      const preset = getExperimentById(id);
      expect(preset.worldOverrides?.c).toBe(5);
    }
  });

  it('builds the locked 70x40 L06 (f7-silicon-temperature) rail, probes, and B4 semimetal storyboard override', () => {
    const preset = getExperimentById('f7-silicon-temperature');
    const scene = preset.buildScene();
    expect(scene.width).toBe(70);
    expect(scene.height).toBe(40);
    expect(scene.source.voltage).toBe(6.0);
    expect(scene.source.on).toBe(true);

    const at = (x: number, y: number) => scene.materials[y * scene.width + x];
    let bottomSites = 0;
    for (let y = 0; y < scene.height; y++) {
      for (let x = 0; x < scene.width; x++) {
        if (y < 14 && at(x, y) !== MaterialCode.Vacuum) bottomSites++;
      }
    }
    expect(bottomSites).toBe(0);

    for (let y = 22; y < 30; y++) {
      for (let x = 6; x < 14; x++) expect(at(x, y)).toBe(MaterialCode.ContactMinus);
      for (let x = 14; x < 27; x++) expect(at(x, y)).toBe(MaterialCode.Metal);
      for (let x = 27; x < 43; x++) expect(at(x, y)).toBe(MaterialCode.Silicon);
      for (let x = 43; x < 56; x++) expect(at(x, y)).toBe(MaterialCode.Metal);
      for (let x = 56; x < 64; x++) expect(at(x, y)).toBe(MaterialCode.ContactPlus);
    }

    expect(preset.defaultProbes).toHaveLength(3);
    expect(preset.defaultProbes.find((p) => p.label === 'V_silicon')).toEqual({
      id: 'v1',
      type: 'voltmeter',
      label: 'V_silicon',
      ax: 25,
      ay: 26,
      bx: 45,
      by: 26,
    });
    expect(preset.defaultProbes.find((p) => p.label === 'I_silicon')).toEqual({
      id: 'a1',
      type: 'ammeter',
      label: 'I_silicon',
      x0: 18,
      y0: 22,
      x1: 18,
      y1: 30,
    });
    expect(preset.defaultProbes.find((p) => p.label === 'T_silicon')).toEqual({
      id: 't1',
      type: 'thermometer',
      label: 'T_silicon',
      x: 35,
      y: 26,
      rx: 6,
      ry: 3,
    });
    for (let y = 22; y < 30; y++) {
      expect(at(18, y)).toBe(MaterialCode.Metal);
    }

    expect(preset.steps).toHaveLength(4);
    const expectedLabels = [
      '1. Cold Silicon: Few Free Carriers (T = 0.25 eV)',
      '2. Thermal Bond Breaking & Electron-Hole Pairs (T = 0.45 eV)',
      '3. Hot Silicon: Exponential NTC Conduction (T = 0.65 eV)',
      '4. Semiconductor vs. Semimetal Threshold',
    ];
    const expectedTemps = [0.25, 0.45, 0.65, 0.25];
    const expectedCallouts = ['c1-cold-si', 'c2-warm-si', 'c3-hot-si', 'c4-semimetal'];
    for (let idx = 0; idx < 4; idx++) {
      const step = preset.steps![idx]!;
      expect(step.id).toBe(`step-${idx + 1}`);
      expect(step.label).toBe(expectedLabels[idx]);
      expect(step.temperature).toBe(expectedTemps[idx]);
      expect(step.sourceVoltage).toBe(6.0);
      expect(step.cameraRect).toBeDefined();
      expect(step.layers).toEqual({
        freeElectrons: true,
        bondingElectrons: true,
        vacancies: true,
        nucleiVibration: true,
      });
      expect(step.activeDockTab).toBe('scope');
      expect(step.scopeMode).toBe('yt');
      expect(step.callouts[0]!.id).toBe(expectedCallouts[idx]);
      expect(step.callouts[0]!.targetCell).toEqual({ x: 35, y: 26 });
    }
    expect(preset.steps![3]!.showPrediction).toBe(true);
    expect(preset.steps![0]!.protectRects).toEqual([{ x0: 27, y0: 22, x1: 43, y1: 30 }]);

    // B4 analytical oracle: canonical 2.70 eV gap on steps 0..2, collapsed 0.02 eV on step 3.
    expect(DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy).toBe(2.70);
    for (let idx = 0; idx < 3; idx++) {
      const override = preset.steps![idx]!.materialOverrides?.[MaterialCode.Silicon];
      expect(override?.bindingEnergy).toBeUndefined();
    }
    expect(preset.steps![3]!.temperature).toBe(0.25);
    expect(preset.steps![3]!.materialOverrides?.[MaterialCode.Silicon]?.bindingEnergy).toBe(0.02);
    expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/0\.02 eV/);
    expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/semimetal/i);
  });

  it('builds the locked 70x40 L07 (f7b-extrinsic-doping) dual bars, probes, and B5 inclusive stride-2 dopant clearance', () => {
    const preset = getExperimentById('f7b-extrinsic-doping');
    const scene = preset.buildScene();
    expect(scene.width).toBe(70);
    expect(scene.height).toBe(40);
    expect(scene.source.voltage).toBe(6.0);
    expect(scene.source.on).toBe(true);

    const at = (s: typeof scene, x: number, y: number) => s.materials[y * s.width + x];
    let bottomSites = 0;
    for (let y = 0; y < scene.height; y++) {
      for (let x = 0; x < scene.width; x++) {
        if (y < 14 && at(scene, x, y) !== MaterialCode.Vacuum) bottomSites++;
      }
    }
    expect(bottomSites).toBe(0);

    for (let y = 16; y < 34; y++) {
      for (let x = 6; x < 14; x++) expect(at(scene, x, y)).toBe(MaterialCode.ContactMinus);
      for (let x = 56; x < 64; x++) expect(at(scene, x, y)).toBe(MaterialCode.ContactPlus);
    }
    for (let y = 27; y < 34; y++) {
      for (let x = 14; x < 29; x++) expect(at(scene, x, y)).toBe(MaterialCode.Metal);
      for (let x = 29; x < 42; x++) expect(at(scene, x, y)).toBe(MaterialCode.Silicon);
      for (let x = 42; x < 56; x++) expect(at(scene, x, y)).toBe(MaterialCode.Metal);
    }
    for (let y = 16; y < 23; y++) {
      for (let x = 14; x < 29; x++) expect(at(scene, x, y)).toBe(MaterialCode.Metal);
      for (let x = 29; x < 42; x++) expect(at(scene, x, y)).toBe(MaterialCode.Silicon);
      for (let x = 42; x < 56; x++) expect(at(scene, x, y)).toBe(MaterialCode.Metal);
    }
    let initialDopants = 0;
    for (const mat of scene.materials) {
      if (mat === MaterialCode.Donor || mat === MaterialCode.Acceptor) initialDopants++;
    }
    expect(initialDopants).toBe(0);

    expect(preset.defaultProbes).toEqual([
      { id: 'v1', type: 'voltmeter', label: 'V_bar', ax: 27, ay: 30.5, bx: 44, by: 30.5 },
      { id: 'a1', type: 'ammeter', label: 'I_n', x0: 20, y0: 27, x1: 20, y1: 34 },
      { id: 'a2', type: 'ammeter', label: 'I_p', x0: 20, y0: 16, x1: 20, y1: 23 },
    ]);
    for (const probe of preset.defaultProbes) {
      if (probe.type !== 'ammeter') continue;
      for (let y = probe.y0; y < probe.y1; y++) {
        expect(at(scene, probe.x0, y)).toBe(MaterialCode.Metal);
      }
      expect(probe.x0 - 14).toBeGreaterThanOrEqual(6);
    }
    expect(preset.guidance).toMatch(/18/);
    expect(preset.guidance).toMatch(/24/);
    expect(preset.guidance).not.toMatch(/equally doped/i);

    expect(preset.steps).toHaveLength(4);
    const expectedCallouts = ['c1-intrinsic', 'c2-ntype', 'c3-ptype', 'c4-neutrality'];
    for (let idx = 0; idx < 4; idx++) {
      const step = preset.steps![idx]!;
      expect(step.id).toBe(`step-${idx + 1}`);
      expect(step.temperature).toBe(0.25);
      expect(step.layers).toEqual({
        freeElectrons: true,
        bondingElectrons: idx !== 3,
        vacancies: true,
        electricField: true,
        voltageMap: idx === 3,
      });
      expect(step.probes).toHaveLength(3);
      expect(step.callouts[0]!.id).toBe(expectedCallouts[idx]);
      const vBar = step.probes!.find((p) => p.label === 'V_bar');
      expect(vBar).toBeDefined();
      if (vBar!.type === 'voltmeter') {
        expect(vBar!.ay).toBe(idx === 2 ? 19.5 : 30.5);
        expect(vBar!.by).toBe(idx === 2 ? 19.5 : 30.5);
      }
      expect(step.callouts[0]!.bodyHtml).not.toMatch(/equally doped/i);
    }
    expect(preset.steps![0]!.sourceVoltage).toBe(6.0);
    expect(preset.steps![1]!.sourceVoltage).toBe(6.0);
    expect(preset.steps![2]!.sourceVoltage).toBe(6.0);
    expect(preset.steps![3]!.sourceVoltage).toBe(0.0);
    expect(preset.steps![0]!.activeDockTab).toBe('scope');
    expect(preset.steps![1]!.activeDockTab).toBe('scope');
    expect(preset.steps![2]!.activeDockTab).toBe('scope');
    expect(preset.steps![3]!.activeDockTab).toBe('band');
    expect(preset.steps![3]!.voltageMapMode).toBe('rho');
    expect(preset.steps![3]!.showPrediction).toBe(true);
    for (let idx = 0; idx < 3; idx++) {
      expect(preset.steps![idx]!.voltageMapMode).toBeUndefined();
    }
    expect(preset.steps![1]!.callouts[0]!.bodyHtml).toMatch(/18/);
    expect(preset.steps![2]!.callouts[0]!.bodyHtml).toMatch(/24/);
    expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/18/);
    expect(preset.steps![3]!.callouts[0]!.bodyHtml).toMatch(/24/);

    // B5 analytical oracle: exact inclusive stride-2 cellPatches, 18 even Donors, x=28/42 stay Metal.
    const step1 = preset.steps![1]!;
    expect(step1.cellPatches).toEqual([
      { x0: 29, y0: 27, x1: 41, y1: 33, material: 'donor', stride: 2 },
      { x0: 29, y0: 16, x1: 41, y1: 22, material: 'silicon' },
    ]);
    const patched = preset.buildScene();
    applyPatchMaterials(patched, step1.cellPatches!);
    let donorCount = 0;
    for (let y = 0; y < patched.height; y++) {
      for (let x = 0; x < patched.width; x++) {
        const mat = at(patched, x, y);
        if ((x === 28 || x === 42) && y >= 27 && y < 34) {
          expect(mat).toBe(MaterialCode.Metal);
        }
        if ((x === 28 || x === 42) && y >= 16 && y < 23) {
          expect(mat).toBe(MaterialCode.Metal);
        }
        if (mat === MaterialCode.Donor) {
          donorCount++;
          expect(x % 2).toBe(0);
          expect(y % 2).toBe(0);
          expect(x).toBeGreaterThanOrEqual(30);
          expect(x).toBeLessThanOrEqual(40);
          expect(y).toBeGreaterThanOrEqual(28);
          expect(y).toBeLessThanOrEqual(32);
        }
      }
    }
    expect(donorCount).toBe(18);
    expect(at(patched, 29, 30)).toBe(MaterialCode.Silicon);
    expect(at(patched, 41, 30)).toBe(MaterialCode.Silicon);
    for (let y = 16; y <= 22; y++) {
      for (let x = 29; x <= 41; x++) {
        expect(at(patched, x, y)).toBe(MaterialCode.Silicon);
      }
    }
  });

  it('preserves L08 (f8-pn-diode) 70x40 geometry and sets voltageMapMode rho only on steps 0 and 3', () => {
    const preset = getExperimentById('f8-pn-diode');
    expect(preset.steps).toHaveLength(4);
    expect(preset.steps![0]!.voltageMapMode).toBe('rho');
    expect(preset.steps![1]!.voltageMapMode).toBeUndefined();
    expect(preset.steps![2]!.voltageMapMode).toBeUndefined();
    expect(preset.steps![3]!.voltageMapMode).toBe('rho');
    expect(preset.steps![0]!.sourceVoltage).toBe(0.0);
    expect(preset.steps![1]!.activeDockTab).toBe('band');
    expect(preset.steps![2]!.sourceVoltage).toBe(13.0);
    expect(preset.steps![3]!.sourceVoltage).toBe(-6.0);
    expect(preset.steps![3]!.scopeMode).toBe('xy');
    expect(preset.steps![3]!.showPrediction).toBe(true);
  });

  it('PHYS-4: sets f8 voltageRange [-8, 15] and reverse-bias guidance with Charge rho, Band, W_dep, Teacher Unlock, and Zener tokens', () => {
    const preset = getExperimentById('f8-pn-diode');
    expect(preset.uiProfile.voltageRange).toEqual({ min: -8, max: 15 });
    expect(preset.guidance).toContain('⚡ PSU');
    for (const token of [
      '+13 V',
      '-8 V',
      'Charge rho',
      'Band',
      'W_dep',
      '🔓 Teacher',
      'Zener',
    ]) {
      expect(preset.guidance, `guidance token ${token}`).toContain(token);
    }
    const callout = preset.steps![3]!.callouts[0]!.bodyHtml;
    for (const token of [
      '+13 V',
      '-8 V',
      'Charge rho',
      'Band',
      'W_dep',
      '🔓 Teacher',
      'Zener',
    ]) {
      expect(callout, `callout token ${token}`).toContain(token);
    }
  });

  it('builds the locked 70x40 G0_planar_8ion L10 MOSFET scene, probes, and 4-step storyboard', () => {
    const preset = getExperimentById('f9-mosfet-transistor');
    const scene = preset.buildScene();
    expect(scene.width).toBe(70);
    expect(scene.height).toBe(40);
    expect(scene.source.voltage).toBe(6.0);
    expect(scene.source.on).toBe(true);
    expect(preset.defaultGateVoltage).toBe(0.0);
    expect(preset.worldOverrides).toEqual({ ...CANONICAL_LESSON_WORLD });
    expect('pumpRate' in (preset.worldOverrides ?? {})).toBe(false);
    expect(Array.from(scene.materials)).toEqual(
      Array.from(buildF9MosfetScene(1, 6.0).materials),
    );

    const at = (x: number, y: number) => scene.materials[y * scene.width + x];
    // 8 sparse Acceptor ions at [31, 34, 37, 39] x [19, 21], planar P-Well [30, 40) x [19, 23)
    const expectedAcceptor = new Set<number>();
    for (const j of [19, 21]) {
      for (const i of [31, 34, 37, 39]) {
        expectedAcceptor.add(j * scene.width + i);
      }
    }
    let acceptorCount = 0;
    for (let y = 19; y < 23; y++) {
      for (let x = 30; x < 40; x++) {
        const mat = at(x, y);
        if (expectedAcceptor.has(y * scene.width + x)) {
          expect(mat, `P-Well ion (${x}, ${y})`).toBe(MaterialCode.Acceptor);
          acceptorCount++;
        } else {
          expect(mat, `P-Well host (${x}, ${y})`).toBe(MaterialCode.Silicon);
        }
      }
    }
    expect(acceptorCount).toBe(8);
    // Vacuum isolation flanks [24, 30) x [19, 21) and [40, 46) x [19, 21)
    for (let y = 19; y < 21; y++) {
      for (let x = 24; x < 30; x++) {
        expect(at(x, y), `left flank (${x}, ${y})`).toBe(MaterialCode.Vacuum);
      }
      for (let x = 40; x < 46; x++) {
        expect(at(x, y), `right flank (${x}, ${y})`).toBe(MaterialCode.Vacuum);
      }
    }
    // 2-cell Insulator gate oxide [28, 42) x [25, 27) and insulated Gate [29, 41) x [27, 30)
    for (let y = 25; y < 27; y++) {
      for (let x = 28; x < 42; x++) {
        expect(at(x, y), `gate oxide (${x}, ${y})`).toBe(MaterialCode.Insulator);
      }
    }
    for (let y = 27; y < 30; y++) {
      for (let x = 29; x < 41; x++) {
        expect(at(x, y), `gate (${x}, ${y})`).toBe(MaterialCode.ContactPlus);
      }
    }
    expect(at(28, 26)).toBe(MaterialCode.Insulator);

    const state = buildSimState(scene, preset.worldOverrides);
    expect(hasInsulatedGate(state)).toBe(true);
    expect(getGateVoltage(state)).toBe(0.0);
    expect(state.pump.electrodes).toHaveLength(3);

    const gateElectrode = state.pump.electrodes.find((e) => e.isInsulatedGate);
    expect(gateElectrode).toBeDefined();
    expect(gateElectrode?.isPlusSeed).toBe(true);

    // Load-bearing probe order: V_channel first (band profile and X-Y pairing), V_gs, I_DS
    expect(preset.defaultProbes).toEqual([
      { id: 'v-channel', type: 'voltmeter', label: 'V_channel', ax: 26, ay: 24, bx: 44, by: 24 },
      { id: 'v-gs', type: 'voltmeter', label: 'V_gs', ax: 10, ay: 21, bx: 35, by: 28.5 },
      { id: 'i-ds', type: 'ammeter', label: 'I_DS', x0: 51, y0: 25, x1: 51, y1: 21 },
    ]);

    expect(preset.steps).toHaveLength(4);
    expect(preset.steps!.map((s) => s.id)).toEqual(['step-1', 'step-2', 'step-3', 'step-4']);
    expect(preset.steps!.map((s) => s.sourceVoltage)).toEqual([6.0, 6.0, 6.0, 6.0]);
    expect(preset.steps!.map((s) => s.gateVoltage)).toEqual([0.0, 2.0, 7.0, 7.0]);
    expect(preset.steps!.map((s) => s.activeDockTab)).toEqual([
      'band',
      'scope',
      'scope',
      'scope',
    ]);
    expect(preset.steps!.map((s) => s.scopeMode)).toEqual(['yt', 'yt', 'yt', 'xy']);
    expect(preset.steps!.map((s) => s.showPrediction === true)).toEqual([
      false,
      false,
      false,
      true,
    ]);
    expect(preset.steps![3]!.protectRects).toEqual([
      { x0: 6, y0: 17, x1: 63, y1: 24 },
      { x0: 28, y0: 25, x1: 41, y1: 29 },
    ]);
    expect(preset.steps![3]!.cameraRect).toEqual({ x0: 0, y0: 0, x1: 70, y1: 40 });
    expect(preset.steps![3]!.spotlightRect).toBeNull();
  });

  it('builds f8-pn-diode scene with valid PN junction materials and battery contacts', () => {
    const preset = getExperimentById('f8-pn-diode');
    const scene = preset.buildScene();
    expect(scene.width).toBe(70);
    expect(scene.height).toBe(40);
    expect(scene.source.voltage).toBe(6.0);
    expect(scene.source.on).toBe(true);
    expect('junctionBarriers' in (preset.worldOverrides ?? {})).toBe(false);

    let siliconCount = 0;
    let acceptorCount = 0;
    let donorCount = 0;
    let metalCount = 0;
    let contactPlusCount = 0;
    let contactMinusCount = 0;
    for (const mat of scene.materials) {
      if (mat === MaterialCode.Silicon) siliconCount++;
      if (mat === MaterialCode.Acceptor) acceptorCount++;
      if (mat === MaterialCode.Donor) donorCount++;
      if (mat === MaterialCode.Metal) metalCount++;
      if (mat === MaterialCode.ContactPlus) contactPlusCount++;
      if (mat === MaterialCode.ContactMinus) contactMinusCount++;
    }
    expect(siliconCount).toBeGreaterThan(acceptorCount + donorCount);
    expect(acceptorCount).toBeGreaterThan(0);
    expect(donorCount).toBeGreaterThan(0);
    expect(metalCount).toBeGreaterThan(200);
    expect(contactPlusCount).toBe(63);
    expect(contactMinusCount).toBe(63);
  });

  it('Block D RC AC/DC overrides drive zero-DC anti-phase differential waveforms (D5)', () => {
    const direct = buildRcAcOverrides(0.05);
    expect(direct).toEqual([
      { role: 'plus', mode: 'ac', dcOffset: 0, acAmp: 4.0, acFreq: 0.05, acPhaseDeg: 0 },
      { role: 'minus', mode: 'ac', dcOffset: 0, acAmp: 4.0, acFreq: 0.05, acPhaseDeg: 180 },
    ]);
    expect(buildRcAcOverrides(0.005, 10)).toEqual([
      { role: 'plus', mode: 'ac', dcOffset: 0, acAmp: 5, acFreq: 0.005, acPhaseDeg: 0 },
      { role: 'minus', mode: 'ac', dcOffset: 0, acAmp: 5, acFreq: 0.005, acPhaseDeg: 180 },
    ]);
    expect(buildRcDcOverrides(8.0)).toEqual([
      { role: 'plus', mode: 'dc', dcOffset: 4, acAmp: 0, acFreq: 0, acPhaseDeg: 0 },
      { role: 'minus', mode: 'dc', dcOffset: -4, acAmp: 0, acFreq: 0, acPhaseDeg: 0 },
    ]);
    expect(buildRcDcOverrides(-8.0)).toEqual([
      { role: 'plus', mode: 'dc', dcOffset: -4, acAmp: 0, acFreq: 0, acPhaseDeg: 0 },
      { role: 'minus', mode: 'dc', dcOffset: 4, acAmp: 0, acFreq: 0, acPhaseDeg: 0 },
    ]);

    const acChecks: Array<{ id: string; steps: number[] }> = [
      { id: 'f10-rc-lowpass', steps: [1, 2, 3] },
      { id: 'f11-rc-highpass', steps: [2, 3] },
    ];
    for (const { id, steps } of acChecks) {
      const preset = getExperimentById(id);
      for (const stepIndex of steps) {
        const step = preset.steps![stepIndex]!;
        const plus = step.electrodeOverrides?.find((o) => o.role === 'plus');
        const minus = step.electrodeOverrides?.find((o) => o.role === 'minus');
        expect(plus, `${id} step ${stepIndex} plus`).toBeDefined();
        expect(minus, `${id} step ${stepIndex} minus`).toBeDefined();
        for (const ov of [plus!, minus!]) {
          expect(ov.mode).toBe('ac');
          expect(ov.dcOffset).toBe(0);
          expect(ov.acAmp).toBe(4.0);
          expect(ov.acFreq).toBeGreaterThan(0);
        }
        expect(plus!.acFreq).toBe(minus!.acFreq);
        expect(Math.abs((plus!.acPhaseDeg ?? 0) - (minus!.acPhaseDeg ?? 0))).toBe(180);
      }
    }
    expect(getExperimentById('f10-rc-lowpass').steps![0]!.electrodeOverrides).toEqual(
      buildRcDcOverrides(8.0),
    );
    expect(getExperimentById('f11-rc-highpass').steps![0]!.electrodeOverrides).toEqual(
      buildRcDcOverrides(8.0),
    );
    expect(getExperimentById('f11-rc-highpass').steps![1]!.electrodeOverrides).toEqual(
      buildRcDcOverrides(-8.0),
    );
  });

  it('Block D locked RC geometries keep pure Insulator gaps of 96 and 140 sites with breakdown margin (D6)', () => {
    const lp = getExperimentById('f10-rc-lowpass');
    const lpScene = lp.buildScene();
    expect(lpScene.width).toBe(112);
    expect(lpScene.height).toBe(64);
    expect(lpScene.source.voltage).toBe(8.0);
    expect(lpScene.source.on).toBe(true);
    let lpInsulatorTotal = 0;
    for (const mat of lpScene.materials) {
      if (mat === MaterialCode.Insulator) lpInsulatorTotal++;
    }
    expect(lpInsulatorTotal).toBe(96);
    let lpGap = 0;
    for (let y = 28; y < 36; y++) {
      for (let x = 53; x < 65; x++) {
        expect(lpScene.materials[y * lpScene.width + x]).toBe(MaterialCode.Insulator);
        lpGap++;
      }
    }
    expect(lpGap).toBe(96);
    expect(rcBreakdownVoltage(8)).toBeGreaterThanOrEqual(2.5 * 8.0);

    const hp = getExperimentById('f11-rc-highpass');
    const hpScene = hp.buildScene();
    expect(hpScene.width).toBe(112);
    expect(hpScene.height).toBe(64);
    expect(hpScene.source.voltage).toBe(8.0);
    expect(hpScene.source.on).toBe(true);
    let hpInsulatorTotal = 0;
    for (const mat of hpScene.materials) {
      if (mat === MaterialCode.Insulator) hpInsulatorTotal++;
    }
    expect(hpInsulatorTotal).toBe(140);
    let hpGap = 0;
    for (let y = 27; y < 37; y++) {
      for (let x = 41; x < 55; x++) {
        expect(hpScene.materials[y * hpScene.width + x]).toBe(MaterialCode.Insulator);
        hpGap++;
      }
    }
    expect(hpGap).toBe(140);
    expect(rcBreakdownVoltage(14)).toBeGreaterThanOrEqual(2.5 * 8.0);
  });
});

describe('UX-1 LessonStep.shortLabel table', () => {
  const expected: Readonly<Record<string, readonly string[]>> = {
    'f1-materials-first-principles': [
      '1. Conductor (Metal)',
      '2. Insulator Bandgap',
      '3. Semimetal vs. Semi',
      '4. Bandgap Explorer',
    ],
    'f2-field-before-flow': [
      '1. Thermal vs. Drift',
      '2. Surface Charges',
      '3. Slow Drift, Fast E',
      '4. Voltage & Polarity',
    ],
    'f1-wide-vs-narrow': [
      '1. Current Continuity',
      '2. Narrow-Neck Field',
      '3. Joule Heating',
      "4. Ohm's Law & Width",
    ],
    'f4-capacitor': [
      '1. RC Charging Surge',
      '2. Stored Gap Energy',
      '3. Reverse Discharge',
      '4. AC Displacement I',
    ],
    'f5-inductor': [
      '1. Building B_z Flux',
      '2. Steady B_z Energy',
      '3. Flyback Kick Spike',
      '4. Kick & Snubbing',
    ],
    'f7-silicon-temperature': [
      '1. Cold Si (0.25 eV)',
      '2. Warm Pairs (0.45)',
      '3. Hot NTC (0.65 eV)',
      '4. Semimetal Collapse',
    ],
    'f7b-extrinsic-doping': [
      '1. Intrinsic Si (+6 V)',
      '2. N-Type Donors (+)',
      '3. P-Type Acceptors',
      '4. Charge Neutrality',
    ],
    'f8-pn-diode': [
      '1. Depletion Dipole',
      '2. Band Bending qV_bi',
      '3. Forward Bias (+13V)',
      '4. Reverse Bias (-6V)',
    ],
    'f9-mosfet-transistor': [
      '1. Cutoff (V_GS = 0 V)',
      '2. Depletion (+2.0 V)',
      '3. Inversion (+7.0 V)',
      '4. MOSFET I-V Curves',
    ],
    'f10-rc-lowpass': [
      '1. DC Pass-Through',
      '2. Low-f Passband',
      '3. High-f Attenuation',
      '4. Corner f_c Explorer',
    ],
    'f11-rc-highpass': [
      '1. Series C Blocks DC',
      '2. Step Edge Spike',
      '3. High-f Passband',
      '4. Low-f Roll-Off',
    ],
  };

  it('pins the exact 44 shortLabel strings across all 11 four-step storyboards', () => {
    let count = 0;
    for (const [id, labels] of Object.entries(expected)) {
      const preset = getExperimentById(id);
      expect(preset.steps, id).toHaveLength(4);
      expect(preset.steps!.map((s) => s.shortLabel), id).toEqual(labels);
      for (const label of labels) {
        expect(label.length).toBeLessThanOrEqual(24);
        expect(label).not.toContain('<<');
        expect(label).not.toContain('>>');
        count++;
      }
    }
    expect(count).toBe(44);
  });
});
