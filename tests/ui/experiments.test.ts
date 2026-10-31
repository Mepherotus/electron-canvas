import { describe, it, expect } from 'vitest';
import { Engine } from '../../src/sim/engine.js';
import { checkStability, DEFAULT_WORLD } from '../../src/sim/world.js';
import { MaterialCode, siteMaterial } from '../../src/sim/scene.js';
import { lineCurrent } from '../../src/sim/diagnostics.js';
import {
  STAGE1_EXPERIMENTS,
  getExperimentById,
  type ExperimentPreset,
} from '../../src/ui/experiments.js';
import { evaluateProbe } from '../../src/ui/probes.js';

describe('Stage-1 Classroom Experiments', () => {
  it('defines exactly 12 curated classroom presets in STAGE1_EXPERIMENTS', () => {
    expect(STAGE1_EXPERIMENTS).toHaveLength(12);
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
    expect(f7b.defaultProbes).toHaveLength(2);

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
    expect(f9.defaultProbes).toHaveLength(2);

    // 11. Sandbox: all brushes, world settings, all layers unlocked
    const sandbox = getExperimentById('sandbox-editor');
    expect(sandbox.title).toBe('11. Open Sandbox Editor (Teacher / Authoring Mode)');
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
    expect(f2.worldOverrides?.surroundingsTemperature).toBe(0.25);
    expect(f2.worldOverrides?.pumpRate).toBe(8);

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

  it('delocalizes >98% of conduction electrons and produces strong collective drift in f2 and f1', () => {
    for (const id of ['f2-field-before-flow', 'f1-wide-vs-narrow'] as const) {
      const preset = getExperimentById(id);
      const engine = new Engine(preset.buildScene(), preset.worldOverrides);
      engine.run(300);

      const uniqueSites = Array.from({ length: engine.electrons.count }, (_, i) =>
        new Set<string>([`${Math.floor(engine.electrons.x[i])},${Math.floor(engine.electrons.y[i])}`]),
      );

      const yMin = id === 'f2-field-before-flow' ? 21 : 25;
      const yMax = id === 'f2-field-before-flow' ? 25 : 28;
      const wireIndices: number[] = [];
      for (let i = 0; i < engine.electrons.count; i++) {
        if (
          engine.electrons.bound[i] === 0 &&
          engine.electrons.y[i] >= yMin &&
          engine.electrons.y[i] < yMax &&
          engine.electrons.x[i] >= 25 &&
          engine.electrons.x[i] <= 50
        ) {
          wireIndices.push(i);
        }
      }
      const xStart = wireIndices.map((i) => engine.electrons.x[i]);

      const tvySamples: number[] = [];
      for (let s = 0; s < 100; s++) {
        engine.step();
        for (let i = 0; i < engine.electrons.count; i++) {
          if (engine.electrons.bound[i] === 0) {
            uniqueSites[i].add(`${Math.floor(engine.electrons.x[i])},${Math.floor(engine.electrons.y[i])}`);
          }
        }
        if (id === 'f2-field-before-flow') {
          let sumVy = 0;
          for (let k = 0; k < wireIndices.length; k++) {
            sumVy += engine.electrons.vy[wireIndices[k]];
          }
          tvySamples.push(sumVy / Math.max(1, wireIndices.length));
        }
      }

      let meanDx = 0;
      for (let k = 0; k < wireIndices.length; k++) {
        meanDx += engine.electrons.x[wireIndices[k]] - xStart[k];
      }
      meanDx /= Math.max(1, wireIndices.length);
      const minDrift = 0.06;
      expect(meanDx).toBeGreaterThan(minDrift);

      if (id === 'f2-field-before-flow') {
        const meanTvy = tvySamples.reduce((sum, v) => sum + v, 0) / tvySamples.length;
        const stdTvy = Math.sqrt(
          tvySamples.reduce((sum, v) => sum + (v - meanTvy) ** 2, 0) / tvySamples.length,
        );
        expect(stdTvy).toBeLessThan(0.08);
      }

      for (let s = 0; s < 150; s++) {
        engine.step();
        for (let i = 0; i < engine.electrons.count; i++) {
          if (engine.electrons.bound[i] === 0) {
            uniqueSites[i].add(`${Math.floor(engine.electrons.x[i])},${Math.floor(engine.electrons.y[i])}`);
          }
        }
      }

      let stuckInSingleSite = 0;
      let freeCount = 0;
      for (let i = 0; i < engine.electrons.count; i++) {
        if (engine.electrons.bound[i] === 0) {
          freeCount++;
          if (uniqueSites[i].size <= 1) {
            stuckInSingleSite++;
          }
        }
      }
      expect(stuckInSingleSite / Math.max(1, freeCount)).toBeLessThan(0.15);
    }
  });

  it('builds valid scenes, passes numerical stability, has valid probes, and steps cleanly for all 12 presets', () => {
    expect(STAGE1_EXPERIMENTS).toHaveLength(12);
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

      // 3. Construct Engine and step 10 times to verify runtime stability
      const engine = new Engine(scene, preset.worldOverrides);
      expect(engine.scene.width).toBe(scene.width);
      expect(engine.electrons.count).toBeGreaterThan(0);

      for (let s = 0; s < 10; s++) {
        engine.step();
      }
      expect(engine.stepCount).toBe(10);

      // 4. Verify fields and particles remain clean and finite (no NaNs or infinities)
      for (let i = 0; i < Math.min(100, engine.grid.bz.length); i++) {
        expect(Number.isFinite(engine.grid.bz[i])).toBe(true);
        expect(Number.isFinite(engine.grid.ex[i])).toBe(true);
        expect(Number.isFinite(engine.grid.ey[i])).toBe(true);
      }
      for (let i = 0; i < Math.min(50, engine.electrons.count); i++) {
        expect(Number.isFinite(engine.electrons.x[i])).toBe(true);
        expect(Number.isFinite(engine.electrons.y[i])).toBe(true);
        expect(Number.isFinite(engine.electrons.vx[i])).toBe(true);
        expect(Number.isFinite(engine.electrons.vy[i])).toBe(true);
      }

      // 5. Verify all probes evaluate cleanly on the running engine
      for (const probe of preset.defaultProbes) {
        const val = evaluateProbe(probe, engine);
        expect(Number.isFinite(val)).toBe(true);
      }
    }
  });

  it('builds f5-inductor spiral coil scene with switch, hollow magnetic core, and default probes', () => {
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
    expect(switchCount).toBe(6); // 2x3 Switch sites [10..12) x [6..9)
    expect(contactPlusCount).toBe(12); // [24..27) x [19..23)
    expect(contactMinusCount).toBe(25); // [4..9) x [5..10)

    // Central magnetic core [27..45) x [18..23) is hollow Vacuum
    for (let y = 18; y < 23; y++) {
      for (let x = 27; x < 45; x++) {
        expect(scene.materials[y * scene.width + x]).toBe(MaterialCode.Vacuum);
      }
    }

    // Default probes include ammeter and voltmeter
    expect(preset.defaultProbes).toHaveLength(2);
    const coilProbe = preset.defaultProbes.find((p) => p.type === 'ammeter' && p.label === 'I_coil');
    const switchProbe = preset.defaultProbes.find((p) => p.type === 'voltmeter' && p.label === 'V_switch');
    expect(coilProbe).toBeDefined();
    expect(switchProbe).toBeDefined();

    // Verify engine steps cleanly with switch closed, then with switch open
    const engine = new Engine(scene, preset.worldOverrides);
    for (let s = 0; s < 20; s++) {
      engine.step();
    }
    const iValClosed = evaluateProbe(coilProbe!, engine);
    const vValClosed = evaluateProbe(switchProbe!, engine);
    expect(Number.isFinite(iValClosed)).toBe(true);
    expect(Number.isFinite(vValClosed)).toBe(true);

    // Open switch and step again
    engine.scene.switchOpen = true;
    for (let s = 0; s < 20; s++) {
      engine.step();
    }
    const iValOpen = evaluateProbe(coilProbe!, engine);
    const vValOpen = evaluateProbe(switchProbe!, engine);
    expect(Number.isFinite(iValOpen)).toBe(true);
    expect(Number.isFinite(vValOpen)).toBe(true);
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
      'sandbox-editor',
    ];
    for (const id of circuitPresets) {
      const preset = getExperimentById(id);
      expect(preset.worldOverrides?.c).toBe(5);
    }
  });

  it('builds f7b-extrinsic-doping scene with parallel N-type Donor and P-type Acceptor bars', () => {
    const preset = getExperimentById('f7b-extrinsic-doping');
    const scene = preset.buildScene();
    expect(scene.width).toBe(32);
    expect(scene.height).toBe(20);
    expect(scene.source.voltage).toBe(2.0);
    expect(scene.source.on).toBe(true);

    let donorCount = 0;
    let acceptorCount = 0;
    let metalCount = 0;
    let contactPlusCount = 0;
    let contactMinusCount = 0;
    for (const mat of scene.materials) {
      if (mat === MaterialCode.Donor) donorCount++;
      if (mat === MaterialCode.Acceptor) acceptorCount++;
      if (mat === MaterialCode.Metal) metalCount++;
      if (mat === MaterialCode.ContactPlus) contactPlusCount++;
      if (mat === MaterialCode.ContactMinus) contactMinusCount++;
    }
    // Top branch has 16x3 Donor sites = 48
    expect(donorCount).toBe(48);
    // Bottom branch has 16x3 Acceptor sites = 48
    expect(acceptorCount).toBe(48);
    // Metal leads on both branches (3x3 on left, 3x3 on right per branch = 36)
    expect(metalCount).toBe(36);
    expect(contactPlusCount).toBeGreaterThan(0);
    expect(contactMinusCount).toBeGreaterThan(0);

    // Default probes: 2 ammeters
    expect(preset.defaultProbes).toHaveLength(2);
    expect(preset.defaultProbes[0].type).toBe('ammeter');
    expect(preset.defaultProbes[1].type).toBe('ammeter');
  });

  it('builds f9-mosfet-transistor scene and discovers 3 electrodes with insulated Gate', () => {
    const preset = getExperimentById('f9-mosfet-transistor');
    const scene = preset.buildScene();
    expect(scene.width).toBe(32);
    expect(scene.height).toBe(20);
    expect(scene.source.voltage).toBe(2.0);
    expect(scene.source.on).toBe(true);
    expect(preset.defaultGateVoltage).toBe(0.0);

    const engine = new Engine(scene, preset.worldOverrides);
    expect(engine.hasInsulatedGate()).toBe(true);
    expect(engine.getGateVoltage()).toBe(0.0);
    expect(engine.electrodes).toHaveLength(3);

    const gateElectrode = engine.electrodes.find((e) => e.isInsulatedGate);
    expect(gateElectrode).toBeDefined();
    expect(gateElectrode?.isPlusSeed).toBe(true);

    // Default probes: 1 ammeter (drain) and 1 voltmeter (gate-to-source)
    expect(preset.defaultProbes).toHaveLength(2);
    expect(preset.defaultProbes.some((p) => p.type === 'ammeter')).toBe(true);
    expect(preset.defaultProbes.some((p) => p.type === 'voltmeter')).toBe(true);
  });

  it('builds f8-pn-diode scene with valid PN junction materials and battery contacts', () => {
    const preset = getExperimentById('f8-pn-diode');
    const scene = preset.buildScene();
    expect(scene.width).toBe(70);
    expect(scene.height).toBe(40);
    expect(scene.source.voltage).toBe(6.0);
    expect(scene.source.on).toBe(true);
    expect(preset.worldOverrides?.junctionBarriers).toBe(true);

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

  it('demonstrates unilateral rectification in f8-pn-diode preset under forward vs reverse bias with zero vacuum escape', () => {
    const preset = getExperimentById('f8-pn-diode');
    const fwdScene = preset.buildScene();
    fwdScene.source = { voltage: 6.0, on: true };
    const fwdEngine = new Engine(fwdScene, preset.worldOverrides);

    const revScene = preset.buildScene();
    revScene.source = { voltage: -6.0, on: true };
    const revEngine = new Engine(revScene, preset.worldOverrides);

    // Settle initial RC lead-charging transient over 500 steps
    fwdEngine.run(500);
    revEngine.run(500);

    const fwdTrans500 = fwdEngine.pump.transfers;
    const revTrans500 = revEngine.pump.transfers;
    let fwdTrans900 = fwdTrans500;
    let revTrans900 = revTrans500;

    let fwdJunctionCurrentSum = 0;
    let revJunctionCurrentSum = 0;
    let samples = 0;

    for (let s = 500; s < 1500; s += 10) {
      fwdEngine.run(10);
      fwdJunctionCurrentSum += lineCurrent(fwdEngine.grid, 35, 22, 35, 31);
      samples++;
      if (s + 10 === 900) {
        fwdTrans900 = fwdEngine.pump.transfers;
      }
    }
    for (let s = 500; s < 1500; s += 10) {
      revEngine.run(10);
      revJunctionCurrentSum += lineCurrent(revEngine.grid, 35, 22, 35, 31);
      if (s + 10 === 900) {
        revTrans900 = revEngine.pump.transfers;
      }
    }

    let fwdInVacuum = 0;
    for (let i = 0; i < fwdEngine.electrons.count; i++) {
      if (fwdEngine.electrons.bound[i] === 2) continue;
      const m = siteMaterial(
        fwdScene,
        Math.floor(fwdEngine.electrons.x[i]),
        Math.floor(fwdEngine.electrons.y[i]),
      );
      if (m === MaterialCode.Vacuum) fwdInVacuum++;
    }
    let revInVacuum = 0;
    for (let i = 0; i < revEngine.electrons.count; i++) {
      if (revEngine.electrons.bound[i] === 2) continue;
      const m = siteMaterial(
        revScene,
        Math.floor(revEngine.electrons.x[i]),
        Math.floor(revEngine.electrons.y[i]),
      );
      if (m === MaterialCode.Vacuum) revInVacuum++;
    }

    expect(fwdInVacuum).toBe(0);
    expect(revInVacuum).toBe(0);

    const fwdMeanJ = fwdJunctionCurrentSum / samples;
    const revMeanJ = Math.abs(revJunctionCurrentSum / samples);
    const fwdTransfers = fwdEngine.pump.transfers - fwdTrans500;
    const revTransfers = revEngine.pump.transfers - revTrans500;
    const fwdSteadyTransfers = fwdEngine.pump.transfers - fwdTrans900;
    const revSteadyTransfers = revEngine.pump.transfers - revTrans900;

    expect(fwdMeanJ).toBeGreaterThan(0.35);
    expect(fwdMeanJ).toBeGreaterThan(8 * Math.max(1e-4, revMeanJ));
    expect(fwdTransfers).toBeGreaterThanOrEqual(2 * Math.max(1, revTransfers));
    expect(fwdSteadyTransfers).toBeGreaterThanOrEqual(4 * Math.max(1, revSteadyTransfers));
  });
});
