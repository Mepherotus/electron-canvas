/**
 * @module tests/ui/ux2-hierarchy.test.ts — Pure-CPU behavioral tests for Phase UX-2 UI helpers, live hover formatting, grid badge sync, and the 44-step PSU pad-framing lint.
 * @scope Covers `BrowserApp.updateHoverStatusBar` live GPU hover φ/|E| formatting, `syncGridBadges`, `shouldPollHover`, `formatSaveJsonToast` / `UI_STRINGS` disclosure copy, `UI_STRINGS.webgpuUnavailable`, 44-step driven-storyboard PSU pad framing with the exact 13-step detail-zoom allowlist and `f2-field-before-flow` step-3 99/99 framing.
 * @anti-scope Must never call `readFile`/`readFileSync`, launch a browser, or allocate Dawn GPU state.
 * @invariants
 * - THE UX-2 hierarchy tests SHALL verify live GPU hover telemetry appends exactly one `φ =` and `|E| =` readout for matching finite in-scene samples while suppressing placeholders on mismatch/null/out-of-scene cells and preserving non-GPU host telemetry.
 * - THE UX-2 hierarchy tests SHALL verify `syncGridBadges` dirty-checks `#top-grid-badge`/`#grid-badge-label` for `70×40`, `112×64`, and custom `32×20`, and resyncs `#grid-size-select` from `custom` to presets.
 * - THE UX-2 hierarchy tests SHALL verify `shouldPollHover` returns `false` for paused-idle frames and true for hover change, sim-view render, or running submitted work.
 * - THE UX-2 hierarchy tests SHALL assert the exact 13-step detail-zoom allowlist across all 44 storyboard steps and that every driven non-allowlisted step frames at least 2 columns of every PSU pad.
 * @see ../../src/ui/app.ts
 * @see ../../src/ui/experiments.ts
 */
import { describe, it, expect } from 'vitest';
import {
  BrowserApp,
  SimulationSession,
  syncGridBadges,
  shouldPollHover,
  formatSaveJsonToast,
} from '../../src/ui/app.js';
import { UI_STRINGS } from '../../src/ui/strings.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { MaterialCode } from '../../src/sim/scene.js';
import { createFakeGpuEngine } from './helpers/fakeGpuEngine.js';

function createHoverDoc(options: { includeCustom?: boolean; selectValue?: string } = {}) {
  const values = ['36x20', '70x40', '112x64', '140x80'];
  if (options.includeCustom !== false) values.push('custom');
  let topWrites = 0;
  let topValue = '64×36';
  const statusBar = { textContent: '' };
  const topGridBadge = {
    get textContent() {
      return topValue;
    },
    set textContent(v: string) {
      topWrites++;
      topValue = v;
    },
  };
  const gridBadgeLabel = { textContent: '64×36' };
  const select = {
    value: options.selectValue ?? 'custom',
    options: values.map((value) => ({ value })),
  };
  const doc = {
    getElementById(id: string) {
      if (id === 'status-bar') return statusBar;
      if (id === 'top-grid-badge') return topGridBadge;
      if (id === 'grid-badge-label') return gridBadgeLabel;
      if (id === 'grid-size-select') return select;
      return null;
    },
  };
  return {
    doc,
    statusBar,
    topGridBadge,
    gridBadgeLabel,
    select,
    getTopWrites: () => topWrites,
  };
}

describe('UX-2 Canvas Visual Hierarchy UI Helpers', () => {
  it('U7: updateHoverStatusBar appends one live φ/|E| readout only for matching finite in-scene samples and preserves non-GPU telemetry', () => {
    const session = new SimulationSession('f8-pn-diode');
    const fake = createFakeGpuEngine();
    const gpuApp = new BrowserApp(session, fake.engine);
    const gpuDoc = createHoverDoc();

    const liveText = gpuApp.updateHoverStatusBar(
      { i: 35, j: 26 },
      gpuDoc.doc as never,
      { i: 35, j: 26, phi: 0.52, eMag: 0.15, seq: 1 },
    );
    expect(liveText).toMatch(
      /^Grid 70×40 · Cell \(35, 26\) · .+ · φ = \+0\.52 V · \|E\| = 0\.15 V\/cell$/,
    );
    expect(liveText.endsWith(' · φ = +0.52 V · |E| = 0.15 V/cell')).toBe(true);
    expect(liveText.split('φ =').length - 1).toBe(1);
    expect(liveText.split('|E| =').length - 1).toBe(1);
    expect(liveText).not.toContain('φ = — V');
    expect(gpuDoc.statusBar.textContent).toBe(liveText);

    const mismatched = gpuApp.updateHoverStatusBar(
      { i: 35, j: 26 },
      gpuDoc.doc as never,
      { i: 36, j: 26, phi: 0.52, eMag: 0.15, seq: 2 },
    );
    expect(mismatched).not.toContain('φ =');
    expect(mismatched).not.toContain('|E| =');
    expect(gpuDoc.statusBar.textContent).toBe(mismatched);

    const nullSample = gpuApp.updateHoverStatusBar(
      { i: 35, j: 26 },
      gpuDoc.doc as never,
      null,
    );
    expect(nullSample).not.toContain('φ =');
    expect(nullSample).not.toContain('|E| =');

    const outOfScene = gpuApp.updateHoverStatusBar(
      { i: 70, j: 26 },
      gpuDoc.doc as never,
      { i: 70, j: 26, phi: 0.52, eMag: 0.15, seq: 3 },
    );
    expect(outOfScene).not.toContain('φ =');
    expect(outOfScene).not.toContain('|E| =');
    expect(outOfScene).not.toContain('Cell (70');

    const nonFinite = gpuApp.updateHoverStatusBar(
      { i: 35, j: 26 },
      gpuDoc.doc as never,
      { i: 35, j: 26, phi: Number.NaN, eMag: 0.15, seq: 4 },
    );
    expect(nonFinite).not.toContain('φ =');

    const idleGpu = gpuApp.updateHoverStatusBar(null, gpuDoc.doc as never, null);
    expect(idleGpu).not.toContain('φ =');
    expect(idleGpu).not.toContain('|E| =');

    const cpuSession = new SimulationSession('f8-pn-diode');
    const cpuApp = new BrowserApp(cpuSession);
    const cpuDoc = createHoverDoc();
    const cpuText = cpuApp.updateHoverStatusBar(
      { i: 35, j: 26 },
      cpuDoc.doc as never,
      { i: 35, j: 26, phi: 0.52, eMag: 0.15, seq: 1 },
    );
    expect(cpuText).toBe(cpuSession.formatCellTelemetry(35, 26, false));
    expect(cpuText).toMatch(/φ = [+-]\d+\.\d{2} V/);
    expect(cpuText).toContain('V/cell');
    expect(cpuDoc.statusBar.textContent).toBe(cpuText);
  });

  it('U8: syncGridBadges dirty-checks live dimensions, syncs custom 32×20, and resyncs presets from custom', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const doc = createHoverDoc({ selectValue: 'custom' });
    syncGridBadges(session, doc.doc);
    expect(doc.topGridBadge.textContent).toBe('70×40');
    expect(doc.gridBadgeLabel.textContent).toBe('70×40');
    expect(doc.select.value).toBe('70x40');
    const writesAfterFirst = doc.getTopWrites();
    expect(writesAfterFirst).toBe(1);
    syncGridBadges(session, doc.doc);
    expect(doc.getTopWrites()).toBe(writesAfterFirst);

    const session112 = new SimulationSession('f10-rc-lowpass');
    doc.select.value = 'custom';
    syncGridBadges(session112, doc.doc);
    expect(doc.topGridBadge.textContent).toBe('112×64');
    expect(doc.gridBadgeLabel.textContent).toBe('112×64');
    expect(doc.select.value).toBe('112x64');

    const custom = new SimulationSession('sandbox-editor');
    custom.scene.width = 32;
    custom.scene.height = 20;
    doc.select.value = '70x40';
    syncGridBadges(custom, doc.doc);
    expect(doc.topGridBadge.textContent).toBe('32×20');
    expect(doc.gridBadgeLabel.textContent).toBe('32×20');
    expect(doc.select.value).toBe('custom');

    const noCustomDoc = createHoverDoc({ includeCustom: false, selectValue: '36x20' });
    syncGridBadges(custom, noCustomDoc.doc);
    expect(noCustomDoc.topGridBadge.textContent).toBe('32×20');
    expect(noCustomDoc.select.value).toBe('36x20');
  });

  it('shouldPollHover keeps paused idle at zero polls and polls on hover change, sim-view render, or running submitted work', () => {
    const idle = {
      hasHoverCell: true,
      hoverCellChanged: false,
      renderedSimView: false,
      running: false,
      submittedGpuWork: false,
    };
    expect(shouldPollHover(idle)).toBe(false);
    expect(shouldPollHover({ ...idle, hoverCellChanged: true })).toBe(true);
    expect(shouldPollHover({ ...idle, renderedSimView: true })).toBe(true);
    expect(shouldPollHover({ ...idle, running: true, submittedGpuWork: true })).toBe(true);
    expect(shouldPollHover({ ...idle, running: true, submittedGpuWork: false })).toBe(false);
    expect(
      shouldPollHover({
        ...idle,
        hasHoverCell: false,
        hoverCellChanged: true,
        renderedSimView: true,
        running: true,
        submittedGpuWork: true,
      }),
    ).toBe(false);
  });

  it('exposes config-only Save JSON and share-link disclosure copy plus README-aligned WebGPU fallback messaging', () => {
    expect(formatSaveJsonToast('f8-pn-diode')).toBe(
      'Saved electron-canvas-f8-pn-diode.json (circuit, probe, step, and world configuration; re-seeded at t = 0, not mid-flight particle positions).',
    );
    expect(UI_STRINGS.controls.copied).toContain('Link copied to clipboard');
    expect(UI_STRINGS.controls.copied).toContain('circuit, probe, step, and world configuration');
    expect(UI_STRINGS.controls.copied).toContain('t = 0');
    expect(UI_STRINGS.controls.copied).toContain('not mid-flight particle positions');
    const saveTooltip = UI_STRINGS.tooltips['btn-save-json'];
    expect(saveTooltip.body).toContain('electron-canvas-<preset>.json');
    expect(saveTooltip.body).toContain('circuit, probe, step, and world configuration');
    expect(saveTooltip.body).toContain('t = 0');
    expect(saveTooltip.body).toContain('not mid-flight particle positions');
    const shareTooltip = UI_STRINGS.tooltips['btn-share'];
    expect(shareTooltip.body).toContain('#e=');
    expect(shareTooltip.body).toContain('circuit, probe, step, and world configuration');
    expect(shareTooltip.body).toContain('t = 0');
    expect(shareTooltip.body).toContain('not mid-flight particle positions');
    const EfieldTooltip = UI_STRINGS.tooltips['layer:electricField'];
    expect(EfieldTooltip.body).toContain('gaps, insulators, semiconductors, and surrounding space');
    expect(EfieldTooltip.body).toContain('electrons and current-density (J)');
    expect(EfieldTooltip.body).not.toContain('propagate along wires');

    expect(UI_STRINGS.webgpuUnavailable).toContain('Chrome / Edge 113+');
    expect(UI_STRINGS.webgpuUnavailable).toContain('Safari 26+');
    expect(UI_STRINGS.webgpuUnavailable).toContain('Firefox with WebGPU enabled');
    expect(UI_STRINGS.webgpuUnavailable).not.toMatch(/Safari 18|Firefox Nightly/);
  });

  it('enforces the exact 13-step detail-zoom allowlist and PSU pad framing across all 44 storyboard steps', () => {
    const allowlistKeys = [
      'f1-materials-first-principles[1]',
      'f1-materials-first-principles[2]',
      'f1-wide-vs-narrow[2]',
      'f7-silicon-temperature[0]',
      'f7-silicon-temperature[1]',
      'f7-silicon-temperature[3]',
      'f7b-extrinsic-doping[0]',
      'f7b-extrinsic-doping[1]',
      'f7b-extrinsic-doping[2]',
      'f8-pn-diode[3]',
      'f9-mosfet-transistor[0]',
      'f9-mosfet-transistor[1]',
      'f9-mosfet-transistor[2]',
    ];
    expect(allowlistKeys).toHaveLength(13);
    const allowSet = new Set(allowlistKeys);
    const padFrames = (scene: ReturnType<typeof STAGE1_EXPERIMENTS[number]['buildScene']>) => {
      const pads: Array<{ mat: number; cells: Array<[number, number]>; columns: Set<number> }> = [];
      for (const mat of [MaterialCode.ContactMinus, MaterialCode.ContactPlus]) {
        const visited = new Set<number>();
        for (let j = 0; j < scene.height; j++) {
          for (let i = 0; i < scene.width; i++) {
            const key = j * scene.width + i;
            if (visited.has(key) || scene.materials[key] !== mat) continue;
            const stack = [key];
            visited.add(key);
            const cells: Array<[number, number]> = [];
            while (stack.length > 0) {
              const cur = stack.pop()!;
              const ci = cur % scene.width;
              const cj = Math.floor(cur / scene.width);
              cells.push([ci, cj]);
              for (const [di, dj] of [
                [1, 0],
                [-1, 0],
                [0, 1],
                [0, -1],
              ] as const) {
                const ni = ci + di;
                const nj = cj + dj;
                if (ni < 0 || nj < 0 || ni >= scene.width || nj >= scene.height) continue;
                const nk = nj * scene.width + ni;
                if (visited.has(nk) || scene.materials[nk] !== mat) continue;
                visited.add(nk);
                stack.push(nk);
              }
            }
            pads.push({ mat, cells, columns: new Set(cells.map(([ci]) => ci)) });
          }
        }
      }
      return pads;
    };

    let totalSteps = 0;
    let drivenSteps = 0;
    const failingKeys: string[] = [];
    let f2Step2PadAssertions = 0;

    for (const preset of STAGE1_EXPERIMENTS) {
      if (!preset.steps || preset.steps.length === 0) continue;
      const scene = preset.buildScene();
      const pads = padFrames(scene);
      expect(pads.length, `${preset.id} PSU pads`).toBeGreaterThanOrEqual(2);
      preset.steps.forEach((step, stepIndex) => {
        totalSteps++;
        const sourceVoltage = step.sourceVoltage ?? scene.source.voltage ?? 0;
        if (sourceVoltage === 0) return;
        drivenSteps++;
        const rect = step.cameraRect ?? {
          x0: 0,
          y0: 0,
          x1: scene.width,
          y1: scene.height,
        };
        let padMeetsFraming = true;
        for (const pad of pads) {
          const framedColumns = new Set<number>();
          let framedCells = 0;
          for (const [i, j] of pad.cells) {
            if (i >= rect.x0 && i < rect.x1 && j >= rect.y0 && j < rect.y1) {
              framedColumns.add(i);
              framedCells++;
            }
          }
          if (framedColumns.size < 2) {
            padMeetsFraming = false;
          }
          if (preset.id === 'f5-inductor') {
            expect(
              framedColumns.size,
              `${preset.id}[${stepIndex}] pad columns`,
            ).toBe(pad.columns.size);
          }
          if (preset.id === 'f2-field-before-flow' && stepIndex === 2) {
            expect(pad.cells.length).toBe(99);
            expect(framedCells, 'f2-field-before-flow step-3 pad cells').toBe(99);
            f2Step2PadAssertions++;
          }
        }
        if (!padMeetsFraming) {
          failingKeys.push(`${preset.id}[${stepIndex}]`);
        }
      });
    }

    expect(totalSteps).toBe(44);
    expect(drivenSteps).toBe(39);
    expect(f2Step2PadAssertions).toBe(2);
    expect([...failingKeys].sort()).toEqual([...allowSet].sort());
  });
});
