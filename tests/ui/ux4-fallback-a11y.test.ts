// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module tests/ui/ux4-fallback-a11y.test.ts — Behavioral unit tests for Phase UX-4 read-only WebGPU fallback explorer, progressive `<optgroup>` pathways, `#entry-banner` storage isolation, pure reduced-motion camera snapping, polite `aria-live` announcements, and WCAG AA contrast ratios.
 * @scope Tests all `8` `UX4-M1`–`UX4-M8` behaviors across `fallbackExplorer.ts`, `modals.ts`, `camera.ts`, and `app.ts` with synthetic mock DOMs and zero source-file reads or GPU allocations.
 * @anti-scope Must never call `readFileSync`, launch a browser, or acquire a WebGPU device.
 * @invariants
 * - WHEN testing `buildFallbackPreviewState`, `mountFallbackExplorer`, `renderFallbackCircuitCanvas`, `populateExperimentSelect`, `setEntryBannerDismissed`, `ViewportCamera.animateToRect`, `announceLiveStatus`, and `renderWebGpuDiagnostic`, THE test suite SHALL assert behavioral outputs that fail under every `UX4-M1`–`UX4-M8` mutant.
 * @see ../../src/ui/fallbackExplorer.ts
 * @see ../../docs/UI-UX-SPEC.md
 */

import { describe, expect, it } from 'vitest';
import { createScene, MaterialCode } from '../../src/sim/scene.js';
import { DEFAULT_LAYERS } from '../../src/ui/layers.js';
import { STAGE1_EXPERIMENTS, type ExperimentPreset } from '../../src/ui/experiments.js';
import { ViewportCamera } from '../../src/ui/camera.js';
import {
  EXPERIMENT_PATHWAY_GROUPS,
  FALLBACK_PATHWAY_LABEL,
  FALLBACK_PREVIEW_BADGE_TEXT,
  ENTRY_BANNER_DISMISSED_KEY,
  resolveExperimentPathwayGroup,
  populateExperimentSelect,
  formatStepAnnouncement,
  formatPredictionAnnouncement,
  buildFallbackPreviewState,
  renderFallbackCircuitCanvas,
  mountFallbackExplorer,
  isEntryBannerDismissed,
  setEntryBannerDismissed,
  syncEntryBanner,
  dismissEntryBanner,
  prefersReducedMotion,
  announceLiveStatus,
  renderWebGpuDiagnostic,
  type Canvas2DLike,
  type StorageLike,
} from '../../src/ui/app.js';
import { LAST_PRESET_KEY, STORAGE_KEY } from '../../src/ui/share.js';

class MockStyle {
  [key: string]: string;
}

class MockClassList {
  private readonly tokens = new Set<string>();
  add(...names: string[]): void {
    for (const n of names) this.tokens.add(n);
  }
  remove(...names: string[]): void {
    for (const n of names) this.tokens.delete(n);
  }
  contains(name: string): boolean {
    return this.tokens.has(name);
  }
}

class MockElement {
  tagName: string;
  id = '';
  className = '';
  type = '';
  value = '';
  label = '';
  title = '';
  name = '';
  htmlFor = '';
  href = '';
  hidden = false;
  disabled = false;
  selected = false;
  width = 0;
  height = 0;
  clientWidth = 640;
  clientHeight = 360;
  textContent: string | null = '';
  private _innerHTML = '';
  children: MockElement[] = [];
  parentNode: MockElement | null = null;
  dataset: Record<string, string> = {};
  style = new MockStyle();
  classList = new MockClassList();
  attributes = new Map<string, string>();
  listeners = new Map<string, Array<(ev: unknown) => void>>();
  canvasCtx: Canvas2DLike | null = null;

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  get innerHTML(): string {
    return this._innerHTML;
  }

  set innerHTML(val: string) {
    this._innerHTML = val;
    if (val === '') {
      this.children = [];
    }
  }

  get firstChild(): MockElement | null {
    return this.children[0] ?? null;
  }

  appendChild(child: MockElement): MockElement {
    child.parentNode = this;
    this.children.push(child);
    return child;
  }

  removeChild(child: MockElement): MockElement {
    const idx = this.children.indexOf(child);
    if (idx >= 0) {
      this.children.splice(idx, 1);
      child.parentNode = null;
    }
    return child;
  }

  replaceChildren(...nodes: MockElement[]): void {
    for (const c of this.children) c.parentNode = null;
    this.children = [];
    for (const n of nodes) this.appendChild(n);
  }

  setAttribute(k: string, v: string): void {
    this.attributes.set(k, v);
    if (k === 'id') this.id = v;
    if (k === 'class') this.className = v;
    if (k === 'value') this.value = v;
    if (k === 'label') this.label = v;
    if (k === 'selected') this.selected = true;
  }

  getAttribute(k: string): string | null {
    return this.attributes.get(k) ?? null;
  }

  addEventListener(type: string, fn: (ev: unknown) => void): void {
    let list = this.listeners.get(type);
    if (!list) {
      list = [];
      this.listeners.set(type, list);
    }
    list.push(fn);
  }

  dispatchEvent(ev: { type: string }): void {
    const list = this.listeners.get(ev.type) ?? [];
    for (const fn of list) fn(ev);
  }

  click(): void {
    this.dispatchEvent({ type: 'click' });
  }

  getContext(mode: string): Canvas2DLike | null {
    if (mode === '2d') return this.canvasCtx;
    return null;
  }

  private matchesSelector(sel: string): boolean {
    if (sel.startsWith('#')) return this.id === sel.slice(1);
    if (sel.startsWith('.')) return this.className.split(/\s+/).includes(sel.slice(1));
    return this.tagName === sel.toUpperCase();
  }

  querySelector(sel: string): MockElement | null {
    for (const child of this.children) {
      if (child.matchesSelector(sel)) return child;
      const found = child.querySelector(sel);
      if (found) return found;
    }
    return null;
  }

  querySelectorAll(sel: string): MockElement[] {
    const out: MockElement[] = [];
    for (const child of this.children) {
      if (child.matchesSelector(sel)) out.push(child);
      out.push(...child.querySelectorAll(sel));
    }
    return out;
  }
}

function createMockDocument() {
  const root = new MockElement('html');
  const body = new MockElement('body');
  root.appendChild(body);
  const byId = new Map<string, MockElement>();

  const register = (el: MockElement): MockElement => {
    if (el.id) byId.set(el.id, el);
    return el;
  };

  const doc = {
    documentElement: root,
    body,
    createElement(tag: string): MockElement {
      return new MockElement(tag);
    },
    getElementById(id: string): MockElement | null {
      if (byId.has(id)) return byId.get(id)!;
      return root.querySelector(`#${id}`);
    },
    register,
  };

  return doc;
}

function createMemoryStorage(): StorageLike & { store: Map<string, string>; removeItem(key: string): void } {
  const store = new Map<string, string>();
  return {
    store,
    getItem(key: string): string | null {
      return store.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      store.set(key, value);
    },
    removeItem(key: string): void {
      store.delete(key);
    },
  };
}

function createRecordingCanvas(): {
  ctx: Canvas2DLike;
  rects: Array<{ x: number; y: number; w: number; h: number; fill: string }>;
  texts: Array<{ text: string; x: number; y: number; fill: string }>;
} {
  const rects: Array<{ x: number; y: number; w: number; h: number; fill: string }> = [];
  const texts: Array<{ text: string; x: number; y: number; fill: string }> = [];
  const ctx: Canvas2DLike = {
    fillStyle: '#000000',
    strokeStyle: '#000000',
    lineWidth: 1,
    font: '10px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    fillRect(x, y, w, h) {
      rects.push({ x, y, w, h, fill: String(this.fillStyle) });
    },
    fillText(text, x, y) {
      texts.push({ text, x, y, fill: String(this.fillStyle) });
    },
  };
  return { ctx, rects, texts };
}

function makeFallbackDom() {
  const doc = createMockDocument();
  const boot = doc.createElement('div');
  boot.id = 'boot-loading-overlay';
  boot.hidden = false;
  doc.body.appendChild(boot);

  const announcer = doc.createElement('div');
  announcer.id = 'a11y-live-announcer';
  doc.body.appendChild(announcer);

  const fallback = doc.createElement('div');
  fallback.id = 'webgpu-fallback';
  fallback.style.display = 'none';
  const box = doc.createElement('div');
  box.className = 'fallback-box';
  const msg = doc.createElement('p');
  msg.className = 'fallback-msg';
  const legal = doc.createElement('p');
  legal.id = 'webgpu-fallback-legal';
  box.appendChild(msg);
  box.appendChild(legal);
  fallback.appendChild(box);
  doc.body.appendChild(fallback);

  return { doc, boot, announcer, fallback, box };
}

function srgbToLinear(c: number): number {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
}

function relativeLuminance(hex: string): number {
  const clean = hex.replace('#', '');
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 0.2126 * srgbToLinear(r) + 0.7152 * srgbToLinear(g) + 0.0722 * srgbToLinear(b);
}

function wcagContrast(fgHex: string, bgHex: string): number {
  const l1 = relativeLuminance(fgHex);
  const l2 = relativeLuminance(bgHex);
  const hi = Math.max(l1, l2);
  const lo = Math.min(l1, l2);
  return (hi + 0.05) / (lo + 0.05);
}

describe('Phase UX-4: Read-only fallback explorer, pathways, entry banner & accessibility', () => {
  it('UX4-M1: applies cumulative step cellPatches, preserves omitted switchClosed, and renders signed contacts', () => {
    const syntheticPreset: ExperimentPreset = {
      id: 'synthetic-disjoint',
      title: 'Synthetic Disjoint Patches',
      subtitle: 'Unit test fixture',
      guidance: 'Check cumulative patch application.',
      defaultLayers: { ...DEFAULT_LAYERS },
      uiProfile: {
        showVoltageSlider: false,
        showTemperatureSlider: false,
        showSwitchToggle: false,
        showWorldSettings: false,
        visibleBrushes: [],
        visibleLayers: [],
        allowProbes: false,
      },
      defaultProbes: [],
      buildScene() {
        const s = createScene(10, 8, 1);
        s.switchOpen = false;
        return s;
      },
      steps: [
        {
          id: 'step-0',
          label: 'Step 0',
          cellPatches: [{ x0: 2, y0: 2, x1: 2, y1: 2, material: 'metal' }],
          callouts: [],
        },
        {
          id: 'step-1',
          label: 'Step 1',
          cellPatches: [{ x0: 6, y0: 4, x1: 6, y1: 4, material: 'silicon' }],
          callouts: [],
        },
      ],
    };

    const st1 = buildFallbackPreviewState(syntheticPreset, 1);
    expect(st1.scene.materials[2 * 10 + 2]).toBe(MaterialCode.Metal);
    expect(st1.scene.materials[4 * 10 + 6]).toBe(MaterialCode.Silicon);
    expect(st1.scene.switchOpen).toBe(false);

    // Smoke-check all 14 shipped presets across every step without mutating presets
    expect(STAGE1_EXPERIMENTS.length).toBe(14);
    for (const preset of STAGE1_EXPERIMENTS) {
      const count = Math.max(1, preset.steps?.length ?? 0);
      for (let i = 0; i < count; i++) {
        const preview = buildFallbackPreviewState(preset.id, i);
        expect(preview.scene.width).toBeGreaterThan(0);
        expect(preview.scene.height).toBeGreaterThan(0);
      }
    }

    // Signed contact polarity reversal on f8-pn-diode (+13 V step 2 vs -6 V step 3) using full-scene viewRect so bottom PSU pads are visible, and 0 V neutral on f1 step 0
    const diodeFwd = buildFallbackPreviewState('f8-pn-diode', 2);
    const diodeRev = buildFallbackPreviewState('f8-pn-diode', 3);
    expect(diodeFwd.scene.source.voltage).toBeGreaterThan(0);
    expect(diodeRev.scene.source.voltage).toBeLessThan(0);
    const fullFwd = {
      ...diodeFwd,
      viewRect: { x0: 0, y0: 0, x1: diodeFwd.scene.width, y1: diodeFwd.scene.height },
    };
    const fullRev = {
      ...diodeRev,
      viewRect: { x0: 0, y0: 0, x1: diodeRev.scene.width, y1: diodeRev.scene.height },
    };
    const fwdRec = createRecordingCanvas();
    const revRec = createRecordingCanvas();
    renderFallbackCircuitCanvas(fwdRec.ctx, fullFwd, 640, 360, 1);
    renderFallbackCircuitCanvas(revRec.ctx, fullRev, 640, 360, 1);
    const fwdPos = fwdRec.rects.filter((r) => r.fill === '#B91C1C').map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`);
    const revPos = revRec.rects.filter((r) => r.fill === '#B91C1C').map((r) => `${r.x.toFixed(1)},${r.y.toFixed(1)}`);
    expect(fwdPos.length).toBeGreaterThan(0);
    expect(revPos.length).toBeGreaterThan(0);
    expect(fwdPos).not.toEqual(revPos);

    const f1Neutral = buildFallbackPreviewState('f1-materials-first-principles', 0);
    expect(Math.abs(f1Neutral.scene.source.voltage)).toBeLessThan(1e-6);
    const fullNeutral = {
      ...f1Neutral,
      viewRect: { x0: 0, y0: 0, x1: f1Neutral.scene.width, y1: f1Neutral.scene.height },
    };
    const neuRec = createRecordingCanvas();
    renderFallbackCircuitCanvas(neuRec.ctx, fullNeutral, 640, 360, 1);
    expect(neuRec.rects.some((r) => r.fill === '#475569')).toBe(true);
    expect(neuRec.rects.some((r) => r.fill === '#B91C1C')).toBe(false);
    expect(neuRec.rects.some((r) => r.fill === '#1D4ED8')).toBe(false);
  });

  it('UX4-M2: sanitizes hostile callout bodyHtml when mounting fallback explorer', () => {
    const hostilePreset: ExperimentPreset = {
      id: 'hostile-callout',
      title: 'Hostile Fixture',
      subtitle: 'Sanitization test',
      guidance: 'Guidance text.',
      prediction: {
        prompt: 'What happens?',
        options: ['A', 'B'],
        correctIndex: 0,
        explanation: 'Because physics.',
      },
      defaultLayers: { ...DEFAULT_LAYERS },
      uiProfile: {
        showVoltageSlider: false,
        showTemperatureSlider: false,
        showSwitchToggle: false,
        showWorldSettings: false,
        visibleBrushes: [],
        visibleLayers: [],
        allowProbes: false,
      },
      defaultProbes: [],
      buildScene: () => createScene(8, 6, 1),
      steps: [
        {
          id: 's0',
          label: 'Hostile Step',
          callouts: [
            {
              id: 'c0',
              title: 'Note',
              targetCell: { x: 2, y: 2 },
              bodyHtml: '<script>alert(1)</script><img src=x onerror=alert(2)><b>ok</b>',
            },
          ],
        },
      ],
    };

    const { doc, announcer } = makeFallbackDom();
    const ctrl = mountFallbackExplorer(doc as unknown as Document, {
      initialPresetId: 'hostile-callout',
      presets: [hostilePreset],
    });
    expect(ctrl).not.toBeNull();
    const callouts = doc.getElementById('fallback-callouts');
    const bodyP = callouts?.querySelector('.fallback-callout-card')?.querySelector('p');
    expect(bodyP?.innerHTML).toBe('<b>ok</b>');

    // Prediction card visible on step 0 and reveals explanation + polite announcement
    const predCard = doc.getElementById('fallback-prediction-card');
    expect(predCard?.hidden).toBe(false);
    const firstOpt = predCard?.querySelector('.fallback-prediction-opt');
    firstOpt?.click();
    expect(doc.getElementById('fallback-prediction-explanation')?.hidden).toBe(false);
    expect(announcer.textContent).toBe('Prediction correct. Because physics.');

    // Badge matches spec
    expect(doc.getElementById('fallback-preview-badge')?.textContent).toBe(
      FALLBACK_PREVIEW_BADGE_TEXT,
    );
  });

  it('UX4-M3: projects continuous y-up coordinates with j = height - 1 drawn above j = 0', () => {
    const preset: ExperimentPreset = {
      id: 'y-up-check',
      title: 'Y-Up Check',
      subtitle: 'Row ordering',
      guidance: 'Check orientation.',
      defaultLayers: { ...DEFAULT_LAYERS },
      uiProfile: {
        showVoltageSlider: false,
        showTemperatureSlider: false,
        showSwitchToggle: false,
        showWorldSettings: false,
        visibleBrushes: [],
        visibleLayers: [],
        allowProbes: false,
      },
      defaultProbes: [],
      buildScene() {
        const s = createScene(10, 10, 1);
        s.materials[0 * 10 + 4] = MaterialCode.Metal; // bottom row j = 0
        s.materials[9 * 10 + 4] = MaterialCode.Insulator; // top row j = 9
        return s;
      },
    };

    const preview = buildFallbackPreviewState(preset, 0);
    const rec = createRecordingCanvas();
    renderFallbackCircuitCanvas(rec.ctx, preview, 400, 400, 1);
    const bottomRect = rec.rects.find((r) => r.fill === '#334155');
    const topRect = rec.rects.find((r) => r.fill === '#312E81');
    expect(bottomRect).toBeDefined();
    expect(topRect).toBeDefined();
    expect(topRect!.y).toBeLessThan(bottomRect!.y);
  });

  it('UX4-M4: groups all 14 shipped presets into 5 ordered <optgroup> tiers with fallback group only for unlisted IDs', () => {
    expect(EXPERIMENT_PATHWAY_GROUPS.length).toBe(5);
    expect(EXPERIMENT_PATHWAY_GROUPS.map((g) => g.label)).toEqual([
      'Foundations',
      'Passives & Fields',
      'Semiconductors & Devices',
      'Filters',
      'Open Sandbox',
    ]);
    expect(resolveExperimentPathwayGroup('f1-materials-first-principles')).toBe('Foundations');
    expect(resolveExperimentPathwayGroup('f4-capacitor')).toBe('Passives & Fields');
    expect(resolveExperimentPathwayGroup('f8-pn-diode')).toBe('Semiconductors & Devices');
    expect(resolveExperimentPathwayGroup('f10-rc-lowpass')).toBe('Filters');
    expect(resolveExperimentPathwayGroup('sandbox-editor')).toBe('Open Sandbox');
    expect(resolveExperimentPathwayGroup('custom-unknown')).toBe(FALLBACK_PATHWAY_LABEL);

    const doc = createMockDocument();
    const sel = doc.createElement('select');
    populateExperimentSelect(sel, STAGE1_EXPERIMENTS, 'f2-field-before-flow', doc);
    const groups = sel.querySelectorAll('optgroup');
    expect(groups.length).toBe(5);
    expect(groups.map((g) => g.label)).toEqual([
      'Foundations',
      'Passives & Fields',
      'Semiconductors & Devices',
      'Filters',
      'Open Sandbox',
    ]);
    const options = sel.querySelectorAll('option');
    expect(options.length).toBe(14);
    expect(options.map((o) => o.value)).toEqual(STAGE1_EXPERIMENTS.map((p) => p.id));
    expect(sel.value).toBe('f2-field-before-flow');

    const withCustom = [
      ...STAGE1_EXPERIMENTS,
      { ...STAGE1_EXPERIMENTS[0], id: 'custom-teacher-demo', title: 'Custom Demo' },
    ];
    populateExperimentSelect(sel, withCustom, 'custom-teacher-demo', doc);
    const customGroups = sel.querySelectorAll('optgroup');
    expect(customGroups.length).toBe(6);
    expect(customGroups[5].label).toBe(FALLBACK_PATHWAY_LABEL);
  });

  it('UX4-M5: isolates ENTRY_BANNER_DISMISSED_KEY from STORAGE_KEY and LAST_PRESET_KEY and hides on snapshotDetached', () => {
    const store = createMemoryStorage();
    const doc = createMockDocument();
    const banner = doc.createElement('div');
    banner.id = 'entry-banner';
    doc.body.appendChild(banner);

    expect(isEntryBannerDismissed(store)).toBe(false);
    expect(syncEntryBanner({ snapshotDetached: false }, doc, store)).toBe(true);
    expect(banner.hidden).toBe(false);

    expect(syncEntryBanner({ snapshotDetached: true }, doc, store)).toBe(false);
    expect(banner.hidden).toBe(true);

    expect(dismissEntryBanner(doc, store)).toBe(true);
    expect(store.getItem(ENTRY_BANNER_DISMISSED_KEY)).toBe('1');
    expect(store.getItem(STORAGE_KEY)).toBeNull();
    expect(store.getItem(LAST_PRESET_KEY)).toBeNull();
    expect(isEntryBannerDismissed(store)).toBe(true);
    expect(banner.hidden).toBe(true);

    setEntryBannerDismissed(false, store);
    expect(isEntryBannerDismissed(store)).toBe(false);
  });

  it('UX4-M6: snaps ViewportCamera immediately when reduced motion is enabled and reads prefersReducedMotion safely', () => {
    const cam = new ViewportCamera(70, 40, 800, 600, 1);
    expect(cam.isReducedMotion()).toBe(false);

    cam.animateToRect({ x0: 10, y0: 5, x1: 30, y1: 20 }, undefined, 380, 100);
    expect(cam.isAnimating()).toBe(true);

    cam.setReducedMotion(true);
    expect(cam.isReducedMotion()).toBe(true);
    expect(cam.isAnimating()).toBe(false);

    cam.animateToRect({ x0: 20, y0: 10, x1: 50, y1: 30 }, undefined, 380, 200);
    expect(cam.isAnimating()).toBe(false);

    const camArg = new ViewportCamera(70, 40, 800, 600, 1);
    camArg.animateToRect({ x0: 20, y0: 10, x1: 50, y1: 30 }, undefined, 380, 200, 70, 40, true);
    expect(camArg.isAnimating()).toBe(false);

    expect(prefersReducedMotion({ matchMedia: () => ({ matches: true }) })).toBe(true);
    expect(prefersReducedMotion({ matchMedia: () => ({ matches: false }) })).toBe(false);
    expect(prefersReducedMotion({})).toBe(false);
  });

  it('UX4-M7: formats and writes normalized polite live announcements into #a11y-live-announcer', () => {
    const doc = createMockDocument();
    const announcer = doc.createElement('div');
    announcer.id = 'a11y-live-announcer';
    doc.body.appendChild(announcer);

    const stepMsg = formatStepAnnouncement(1, 4, 'Close the switch');
    expect(stepMsg).toBe('Step 2 of 4: Close the switch');
    announceLiveStatus(`  ${stepMsg}  \n  now  `, doc);
    expect(announcer.textContent).toBe('Step 2 of 4: Close the switch now');

    expect(formatPredictionAnnouncement(true, 'Field leads flow.')).toBe(
      'Prediction correct. Field leads flow.',
    );
    expect(formatPredictionAnnouncement(false, 'Try checking the field.')).toBe(
      'Prediction revealed. Try checking the field.',
    );
  });

  it('UX4-M8: sets dataset.webgpuFallback without appReady and mounts #fallback-explorer sibling after .fallback-box', () => {
    const { doc, boot, fallback, box } = makeFallbackDom();
    renderWebGpuDiagnostic('No WebGPU adapter.', doc as unknown as Document);

    expect(boot.hidden).toBe(true);
    expect(doc.documentElement.dataset.webgpuFallback).toBe('1');
    expect(doc.documentElement.dataset.appReady).toBeUndefined();
    expect(fallback.style.display).toBe('flex');

    const explorer = doc.getElementById('fallback-explorer');
    expect(explorer).not.toBeNull();
    expect(explorer?.hidden).toBe(false);
    expect(box.querySelector('#fallback-explorer')).toBeNull();
    expect(fallback.children.indexOf(explorer!)).toBeGreaterThan(fallback.children.indexOf(box));

    const select = doc.getElementById('fallback-preset-select');
    expect(select?.querySelectorAll('optgroup').length).toBe(5);
    expect(select?.querySelectorAll('option').length).toBe(14);
  });

  it('satisfies WCAG AA >= 4.5:1 contrast across all 8 probe colors and 4 1D Band colors on both dark surfaces', () => {
    const probeHexes = [
      '#38bdf8',
      '#34d399',
      '#818cf8',
      '#fb7185',
      '#f59e0b',
      '#f472b6',
      '#a855f7',
      '#eab308',
    ];
    const bandHexes = ['#38bdf8', '#fb7185', '#fbbf24', '#E2E8F0'];
    for (const bg of ['#0B1020', '#0F172A']) {
      for (const fg of [...probeHexes, ...bandHexes]) {
        expect(wcagContrast(fg, bg), `${fg} vs ${bg}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });
});
