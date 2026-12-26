/**
 * @module tests/ui/sec1-resilience.test.ts — SEC-1 runtime resilience, inline HTML sanitization, payload bounds, storyboard render defense, and GPU device-loss recovery tests.
 * @scope Covers `sanitizeInlineHtml`/`escapeHtmlText`, shipped callout identity, storyboard render sanitization and creation caps, DOM-safe prediction/scope rendering, non-destructive `resolveStartupSession` storage preservation, share-link evaluation/toasts, `requestSimDevice` callbacks, `BrowserApp` device-loss/uncapturederror guards, `renderGpuRecoveryBanner` reuse, and `createGpuRecoveryController` success/failure/re-entrancy/token/queue behavior.
 * @anti-scope Must never read source or fixture files from disk, launch a browser, or allocate Dawn GPU state.
 * @invariants
 * - THE sec1-resilience tests SHALL verify that the inline sanitizer strips script/embed/event-handler payloads, preserves shipped `STAGE1_EXPERIMENTS` callout HTML byte-for-byte, escapes bare `<` and plain-text `V<Vth` via `escapeHtmlText`, and reaches a fixed point.
 * - THE sec1-resilience tests SHALL verify non-destructive startup storage preservation (`snapshotDetached = true`, raw `STORAGE_KEY` untouched after `persistSession`) for legacy `144x96` and oversized `> 256 KB` payloads, and shall keep empty-storage startups attached.
 * - THE sec1-resilience tests SHALL verify `BrowserApp.handleDeviceLost`/`handleUncapturedGpuError`, `stepFrame`/`stepSingle` loss guards, recovery banner callback refresh, and `createGpuRecoveryController` token, queue, re-sync, mid-rebuild-loss, and failure-retry invariants.
 * @see ../../src/ui/sanitizeHtml.ts
 * @see ../../src/ui/app.ts
 */
import { describe, it, expect, vi } from 'vitest';
import {
  ALLOWED_INLINE_TAGS,
  STRIP_CONTENT_TAGS,
  escapeHtmlText,
  sanitizeInlineHtml,
} from '../../src/ui/sanitizeHtml.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import {
  SimulationSession,
  persistSession,
  resolveStartupSession,
  evaluateShareLink,
  formatShareLinkToast,
  renderScopeLegend,
  renderPredictionOptions,
  renderPredictionExplanation,
  createGpuRecoveryController,
  BrowserApp,
  GPU_RECOVERY_BANNER_ID,
  renderGpuRecoveryBanner,
  hideGpuRecoveryBanner,
  type GpuRecoveryControllerDeps,
} from '../../src/ui/app.js';
import {
  StoryboardUI,
  type StoryboardCallbacks,
} from '../../src/ui/storyboard.js';
import {
  STORAGE_KEY,
  MAX_STEPS,
  MAX_CALLOUTS_PER_STEP,
  MAX_LABEL_CHARS,
  MAX_EXPERIMENT_JSON_BYTES,
  encodeRleBase64Url,
} from '../../src/ui/share.js';
import { UI_STRINGS } from '../../src/ui/strings.js';
import { requestSimDevice, type RequestSimDeviceOptions } from '../../src/webgpu/device.js';
import type { Probe } from '../../src/ui/probes.js';

class FakeElement {
  id = '';
  tagName: string;
  className = '';
  type = '';
  name = '';
  value = '';
  checked = false;
  title = '';
  textContent: string | null = '';
  innerHTML = '';
  hidden = false;
  disabled = false;
  maxLength = 0;
  style: Record<string, string> = {};
  dataset: Record<string, string> = {};
  attributes: Record<string, string> = {};
  children: FakeElement[] = [];
  listeners: Record<string, Array<(e?: unknown) => void>> = {};
  private visibleClasses = new Set<string>();
  private qChildren = new Map<string, FakeElement>();
  classList = {
    add: (token: string) => {
      this.visibleClasses.add(token);
    },
    remove: (...tokens: string[]) => {
      for (const t of tokens) this.visibleClasses.delete(t);
    },
    contains: (token: string) => this.visibleClasses.has(token),
    toggle: (token: string, force?: boolean) => {
      const next = force === undefined ? !this.visibleClasses.has(token) : force;
      if (next) this.visibleClasses.add(token);
      else this.visibleClasses.delete(token);
      return next;
    },
  };

  constructor(tag: string) {
    this.tagName = tag.toUpperCase();
  }

  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  appendChild(child: FakeElement): FakeElement {
    this.children.push(child);
    return child;
  }

  replaceChildren(...nodes: FakeElement[]): void {
    this.children = [...nodes];
  }

  removeChild(child: FakeElement): FakeElement {
    const idx = this.children.indexOf(child);
    if (idx >= 0) this.children.splice(idx, 1);
    return child;
  }

  addEventListener(event: string, fn: (e?: unknown) => void): void {
    (this.listeners[event] ??= []).push(fn);
  }

  click(): void {
    for (const fn of this.listeners.click ?? []) fn();
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === '.callout-title' || selector === '.callout-body') {
      let child = this.qChildren.get(selector);
      if (!child) {
        child = new FakeElement('span');
        this.qChildren.set(selector, child);
      }
      return child;
    }
    return null;
  }

  assignedQueryChild(selector: string): FakeElement | undefined {
    return this.qChildren.get(selector);
  }
}

class FakeDocument {
  elements = new Map<string, FakeElement>();
  created: FakeElement[] = [];

  register(id: string, tag = 'div'): FakeElement {
    const el = new FakeElement(tag);
    el.id = id;
    this.elements.set(id, el);
    return el;
  }

  getElementById(id: string): FakeElement | null {
    return this.elements.get(id) ?? null;
  }

  createElement(tag: string): FakeElement {
    const el = new FakeElement(tag);
    this.created.push(el);
    return el;
  }

  createTextNode(text: string): FakeElement {
    const el = new FakeElement('text');
    el.textContent = text;
    return el;
  }
}

function withGlobalDocument<T>(doc: unknown, fn: () => T): T {
  const globalObj = globalThis as unknown as { document?: unknown };
  const previous = globalObj.document;
  globalObj.document = doc;
  try {
    return fn();
  } finally {
    if (previous === undefined) {
      delete globalObj.document;
    } else {
      globalObj.document = previous;
    }
  }
}

function withGlobalLocalStorage<T>(storage: unknown, fn: () => T): T {
  const globalObj = globalThis as unknown as { localStorage?: unknown };
  const previous = globalObj.localStorage;
  globalObj.localStorage = storage;
  try {
    return fn();
  } finally {
    if (previous === undefined) {
      delete globalObj.localStorage;
    } else {
      globalObj.localStorage = previous;
    }
  }
}

function createMemoryStorage() {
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

function createFakeGpuEngineForApp() {
  const step = vi.fn();
  const engine = {
    state: { params: { usePinnedPhi: 0, hasAcElectrode: false } },
    setSource: vi.fn(),
    uploadPhi: vi.fn(),
    updatePumpContacts: vi.fn(),
    step,
    pollDiagnostics: vi.fn(() => null),
  };
  return { engine, step };
}

describe('SEC-1 inline HTML sanitizer', () => {
  it('exports the allowlist and strip-content sets', () => {
    expect([...ALLOWED_INLINE_TAGS].sort()).toEqual(
      ['b', 'br', 'code', 'em', 'i', 'strong', 'sub', 'sup'].sort(),
    );
    for (const tag of ['script', 'style', 'iframe', 'object', 'embed', 'svg', 'math', 'noscript', 'template']) {
      expect(STRIP_CONTENT_TAGS.has(tag)).toBe(true);
    }
  });

  it('S3: escapes bare non-tag less-than while preserving literal greater-than', () => {
    expect(sanitizeInlineHtml('f < f_c and |I| < 0.01 A and |H| >= 0.70')).toBe(
      'f &lt; f_c and |I| &lt; 0.01 A and |H| >= 0.70',
    );
  });

  it('keeps allowlisted tags attribute-free, ASCII-folds names, and normalizes br', () => {
    expect(sanitizeInlineHtml('<B onclick="alert(1)" style="color:red">Bold</B>')).toBe(
      '<b>Bold</b>',
    );
    expect(sanitizeInlineHtml('<strong>s</strong><em>e</em><code>c</code><sub>1</sub><sup>2</sup>')).toBe(
      '<strong>s</strong><em>e</em><code>c</code><sub>1</sub><sup>2</sup>',
    );
    expect(sanitizeInlineHtml('a<br/>b<br />c</br>d')).toBe('a<br>b<br>cd');
    expect(sanitizeInlineHtml('<i>one</i>')).toBe('<i>one</i>');
  });

  it('S1: strips script/style/iframe/object/svg/math/noscript/template content and treats embed as void strip', () => {
    expect(sanitizeInlineHtml('<script>alert(1)</script>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<style>body{display:none}</style>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<iframe src="x">bad</iframe>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<object data="x">bad</object>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<svg><script>alert(1)</script><text>bad</text></svg>Safe')).toBe(
      'Safe',
    );
    expect(sanitizeInlineHtml('<math><mi>x</mi></math>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<noscript>bad</noscript>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<template><b>bad</b></template>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('<embed src=x>after')).toBe('after');
    expect(sanitizeInlineHtml('<EMBED src=x>after')).toBe('after');
  });

  it('strips nested reconstruction payloads, comments, declarations, PIs, and non-allowlisted tags', () => {
    expect(sanitizeInlineHtml('<scr<script>ipt>alert(1)</script>Safe')).toBe('Safe');
    expect(sanitizeInlineHtml('a<!-- <script>alert(1)</script> -->b')).toBe('ab');
    expect(sanitizeInlineHtml('a<!DOCTYPE html>b')).toBe('ab');
    expect(sanitizeInlineHtml('a<?xml version="1.0"?>b')).toBe('ab');
    expect(sanitizeInlineHtml('<img src=x onerror=alert(1)>Text<a href="x">link</a>')).toBe(
      'Textlink',
    );
    expect(sanitizeInlineHtml('<div foo=<script>x</script>>Safe')).not.toContain('<script');
    expect(sanitizeInlineHtml('safe\0text')).toBe('safetext');
  });

  it('drops unmatched closing tags, closes unclosed allowlisted tags LIFO, and is idempotent', () => {
    expect(sanitizeInlineHtml('x</b>y')).toBe('xy');
    expect(sanitizeInlineHtml('<b>bold <i>it')).toBe('<b>bold <i>it</i></b>');
    expect(sanitizeInlineHtml('<b><i>x</b>')).toBe('<b><i>x</i></b>');
    const samples = [
      '<b>Bold</b>',
      'f < f_c and |H| >= 0.70',
      '<script>alert(1)</script>Safe',
      '<scr<script>ipt>alert(1)</script>Safe',
      '<b onclick="x">B</b><img src=x>tail',
    ];
    for (const sample of samples) {
      const once = sanitizeInlineHtml(sample);
      expect(sanitizeInlineHtml(once)).toBe(once);
    }
  });

  it('escapeHtmlText escapes all five characters and preserves plain-text V<Vth through sanitization', () => {
    expect(escapeHtmlText(`A & B < C > D "E" 'F'`)).toBe(
      'A &amp; B &lt; C &gt; D &quot;E&quot; &#39;F&#39;',
    );
    const escaped = escapeHtmlText('V<Vth');
    expect(escaped).toBe('V&lt;Vth');
    expect(sanitizeInlineHtml(escaped)).toBe('V&lt;Vth');
    expect(sanitizeInlineHtml(escapeHtmlText('f < f_c'))).toBe('f &lt; f_c');
  });

  it('preserves all 40 shipped STAGE1_EXPERIMENTS callout bodyHtml strings byte-for-byte', () => {
    let count = 0;
    for (const preset of STAGE1_EXPERIMENTS) {
      for (const step of preset.steps ?? []) {
        for (const callout of step.callouts) {
          count++;
          expect(
            sanitizeInlineHtml(callout.bodyHtml),
            `${preset.id} ${callout.id}`,
          ).toBe(callout.bodyHtml);
        }
      }
    }
    expect(count).toBe(40);
  });
});

describe('SEC-1 storyboard render defense and creation caps', () => {
  it('S9: sanitizes primary and extra callout bodyHtml on render even if state was mutated directly', () => {
    const doc = new FakeDocument();
    const banner = doc.register('guidance-banner');
    const title = doc.register('guidance-badge-title');
    const text = doc.register('guidance-text');
    const layer = doc.register('callout-layer');
    doc.register('prediction-card');
    const session = new SimulationSession('f2-field-before-flow');
    session.steps = [
      {
        id: 'step-1',
        label: 'Step 1',
        callouts: [
          {
            id: 'c0',
            title: 'Primary',
            bodyHtml: '<b onclick="alert(1)">Bold</b><script>alert(1)</script><img src=x>Safe',
          },
          {
            id: 'c1',
            title: 'Extra',
            bodyHtml: '<i onmouseover="alert(1)">Italic</i><script>alert(2)</script>Tail',
          },
        ],
      },
    ];
    session.activeStepIndex = 0;

    withGlobalDocument(doc, () => {
      const ui = new StoryboardUI({
        getSession: () => session,
        getCamera: () => null,
        onSelectStep: () => {},
        onStepsMutated: () => {},
      });
      ui.renderCalloutCards();
    });

    expect(text.innerHTML).toBe('<b>Bold</b>Safe');
    expect(text.innerHTML).not.toContain('onclick');
    expect(text.innerHTML).not.toContain('<script');
    expect(banner.dataset.calloutIndex).toBe('0');
    expect(title.textContent).toBe('Primary');

    const extraCard = layer.children.find((el) =>
      el.className.split(' ').includes('extra-callout-card'),
    );
    expect(extraCard).toBeDefined();
    expect(extraCard!.assignedQueryChild('.callout-body')?.innerHTML).toBe(
      '<i>Italic</i>Tail',
    );
  });

  it('caps + Record Step and + Callout with onNotice and clamps step labels to MAX_LABEL_CHARS', () => {
    const doc = new FakeDocument();
    const recordBtn = doc.register('btn-step-record', 'button');
    const addCalloutBtn = doc.register('btn-step-add-callout', 'button');
    const pane = doc.register('teacher-steps-pane');
    const fakeDoc = {
      getElementById: (id: string) => doc.getElementById(id),
      createElement: (tag: string) => doc.createElement(tag),
      createTextNode: (text: string) => doc.createTextNode(text),
      querySelector(selector: string) {
        if (selector === '[data-teacher-pane="steps"]') return pane;
        return null;
      },
    };

    const session = new SimulationSession('f2-field-before-flow');
    session.steps = Array.from({ length: MAX_STEPS }, (_, idx) => ({
      id: `step-${idx + 1}`,
      label: `Step ${idx + 1}`,
      callouts: Array.from({ length: MAX_CALLOUTS_PER_STEP }, (__, cIdx) => ({
        id: `c-${idx}-${cIdx}`,
        title: 'C',
        bodyHtml: 'Body',
      })),
    }));
    session.activeStepIndex = 0;

    const notices: string[] = [];
    const mutated = vi.fn();
    const callbacks: StoryboardCallbacks = {
      getSession: () => session,
      getCamera: () => null,
      onSelectStep: () => {},
      onStepsMutated: mutated,
      onNotice: (msg) => notices.push(msg),
    };

    withGlobalDocument(fakeDoc, () => {
      const ui = new StoryboardUI(callbacks);
      ui.bindControls();
      recordBtn.click();
      addCalloutBtn.click();
      expect(session.steps).toHaveLength(MAX_STEPS);
      expect(session.steps[0].callouts).toHaveLength(MAX_CALLOUTS_PER_STEP);
      expect(mutated).not.toHaveBeenCalled();

      ui.renderTeacherStepsPane();
      const labelInput = doc.created.find(
        (el) => el.className === 'teacher-step-label-input',
      );
      expect(labelInput).toBeDefined();
      expect(labelInput!.maxLength).toBe(MAX_LABEL_CHARS);
      labelInput!.value = 'x'.repeat(MAX_LABEL_CHARS + 25);
      for (const fn of labelInput!.listeners.change ?? []) fn();
      expect(session.steps[0].label.length).toBe(MAX_LABEL_CHARS);
    });

    expect(notices).toEqual([
      `Maximum of ${MAX_STEPS} steps reached.`,
      `Maximum of ${MAX_CALLOUTS_PER_STEP} callouts per step reached.`,
    ]);
  });
});

describe('SEC-1 DOM-safe legends, prediction options, and share link bounds', () => {
  it('renders crafted probe labels and prediction payloads through textContent without innerHTML sinks', () => {
    const doc = new FakeDocument();
    const legend = doc.register('scope-legend');
    const probes: Probe[] = [
      {
        id: '"><img src=x onerror=alert(1)>',
        type: 'voltmeter',
        label: '<script>alert(1)</script>',
        ax: 1,
        ay: 1,
        bx: 2,
        by: 2,
      },
    ];
    const values = new Map<string, number>([[probes[0].id, 1.25]]);
    renderScopeLegend(legend, probes, values, 64, doc as unknown as Document);
    expect(legend.children).toHaveLength(1);
    const item = legend.children[0];
    expect(item.className).toBe('scope-legend-item');
    expect(item.attributes['data-probe-id']).toBe(probes[0].id);
    expect(item.innerHTML).toBe('');
    const textNode = item.children.find((c) => c.tagName === 'TEXT');
    expect(textNode?.textContent).toContain('<script>alert(1)</script>');

    const optionsEl = doc.register('prediction-options');
    const selected: number[] = [];
    renderPredictionOptions(
      optionsEl,
      ['<img src=x onerror=alert(1)>', 'Safe option'],
      1,
      (idx) => selected.push(idx),
      doc as unknown as Document,
    );
    expect(optionsEl.children).toHaveLength(2);
    expect(optionsEl.children[0].innerHTML).toBe('');
    const firstLabel = optionsEl.children[0];
    const radio = firstLabel.children[0];
    const span = firstLabel.children[1];
    expect(radio.type).toBe('radio');
    expect(radio.value).toBe('0');
    expect(radio.checked).toBe(false);
    expect(span.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(optionsEl.children[1].children[0].checked).toBe(true);
    for (const fn of radio.listeners.change ?? []) fn();
    expect(selected).toEqual([0]);

    const explanationEl = doc.register('prediction-explanation-text');
    renderPredictionExplanation(
      explanationEl,
      false,
      '<svg onload=alert(1)>',
      doc as unknown as Document,
    );
    expect(explanationEl.children).toHaveLength(2);
    expect(explanationEl.children[0].className).toBe('status incorrect');
    expect(explanationEl.children[0].innerHTML).toBe('');
    expect(explanationEl.children[0].children[0].textContent).toBe(
      UI_STRINGS.predictions.incorrect,
    );
    expect(explanationEl.children[1].textContent).toBe('<svg onload=alert(1)>');
  });

  it('evaluates share links into ok/warn/too_large outcomes', () => {
    expect(formatShareLinkToast(200)).toBe(UI_STRINGS.controls.copied);
    expect(formatShareLinkToast(8193)).toBe(
      `${UI_STRINGS.controls.copied} (8193 chars > 8192; some browsers truncate long URLs — use Save JSON for large lessons.)`,
    );
    expect(evaluateShareLink('https://example.test/#e=abc', 10)).toEqual({
      ok: true,
      message: UI_STRINGS.controls.copied,
    });
    const warned = evaluateShareLink(`https://example.test/${'a'.repeat(8200)}`, 20);
    expect(warned.ok).toBe(true);
    expect(warned.message).toContain('chars > 8192');
    const tooLarge = evaluateShareLink('https://example.test/#e=abc', 65_537);
    expect(tooLarge.ok).toBe(false);
    expect(tooLarge.message).toContain('65536');
    expect(tooLarge.message).toContain('Save JSON');
  });
});

describe('SEC-1 non-destructive startup storage preservation', () => {
  it('preserves a legacy 144x96 STORAGE_KEY payload untouched and returns a detached fallback session', () => {
    const session = new SimulationSession('f8-pn-diode');
    const state = session.toSerializedState();
    const legacyState = {
      ...state,
      scene: {
        ...state.scene,
        w: 144,
        h: 96,
        m: encodeRleBase64Url(new Uint8Array(144 * 96)),
      },
    };
    const rawLegacy = JSON.stringify(legacyState);
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, rawLegacy);

    const resolved = resolveStartupSession('', storage);
    expect(resolved.session.snapshotDetached).toBe(true);
    expect(resolved.session.startupNotice).toContain('140x80');
    expect(resolved.session.startupNotice).toContain('256 KB');
    expect(resolved.shouldApplyStartupStep).toBe(true);
    expect(resolved.fromShareHash).toBe(false);
    expect(storage.getItem(STORAGE_KEY)).toBe(rawLegacy);

    persistSession(resolved.session, storage);
    expect(storage.getItem(STORAGE_KEY)).toBe(rawLegacy);
  });

  it('preserves an oversized >256KB STORAGE_KEY payload untouched and keeps empty-storage startups attached', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const oversizedRaw = JSON.stringify(session.toSerializedState()).padEnd(
      MAX_EXPERIMENT_JSON_BYTES + 32,
      ' ',
    );
    const storage = createMemoryStorage();
    storage.setItem(STORAGE_KEY, oversizedRaw);

    const resolved = resolveStartupSession('', storage);
    expect(resolved.session.snapshotDetached).toBe(true);
    expect(resolved.session.startupNotice).toContain('256 KB');
    persistSession(resolved.session, storage);
    expect(storage.getItem(STORAGE_KEY)).toBe(oversizedRaw);

    const empty = createMemoryStorage();
    const normal = resolveStartupSession('', empty);
    expect(normal.session.snapshotDetached).toBe(false);
    expect(normal.session.startupNotice).toBeNull();
  });
});

describe('SEC-1 WebGPU device callbacks and device-lost runtime guards', () => {
  it('S12: requestSimDevice forwards device.lost and uncapturederror events to callbacks while logging', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let resolveLost!: (info: { reason: string; message: string }) => void;
    const lost = new Promise<{ reason: string; message: string }>((resolve) => {
      resolveLost = resolve;
    });
    const listeners: Record<string, Array<(event: unknown) => void>> = {};
    const fakeDevice = {
      lost,
      addEventListener(event: string, fn: (evt: unknown) => void) {
        (listeners[event] ??= []).push(fn);
      },
    } as unknown as GPUDevice;
    const fakeAdapter = {
      requestDevice: async () => fakeDevice,
    } as unknown as GPUAdapter;
    const fakeGpu = {
      requestAdapter: async () => fakeAdapter,
    } as unknown as GPU;

    const onDeviceLost = vi.fn();
    const onUncapturedError = vi.fn();
    try {
      await requestSimDevice(fakeGpu, { onDeviceLost, onUncapturedError });
      const error = { message: 'validation warning', name: 'GPUBindingError' };
      for (const fn of listeners.uncapturederror ?? []) fn({ error });
      expect(onUncapturedError).toHaveBeenCalledWith(error);
      resolveLost({ reason: 'unknown', message: 'lost-device' });
      await lost;
      await new Promise((r) => setTimeout(r, 0));
      expect(onDeviceLost).toHaveBeenCalledWith({
        reason: 'unknown',
        message: 'lost-device',
      });
      expect(consoleSpy).toHaveBeenCalled();
    } finally {
      consoleSpy.mockRestore();
    }
  });

  it('S10: handleDeviceLost ignores destroyed and stale-device losses; unexpected loss latches, pauses, persists edits, and renders the banner', () => {
    const session = new SimulationSession('f8-pn-diode');
    session.setTeacherUnlock(true);
    session.selectedBrush = 'metal';
    session.brushSize = 1;
    session.paintCell(0, 0);
    session.play();
    const storage = createMemoryStorage();
    const fakeDoc = new FakeDocument();
    const container = fakeDoc.register('canvas-container');
    const app = new BrowserApp(session);

    expect(
      app.handleDeviceLost(
        { reason: 'destroyed', message: '' },
        { doc: fakeDoc as unknown as Document },
      ),
    ).toBe(false);
    expect(app.deviceLost).toBe(false);
    expect(app.deviceLostMessage).toBeNull();
    expect(
      app.handleDeviceLost(
        { reason: 'unknown', message: 'old device' },
        { isCurrentDevice: false, doc: fakeDoc as unknown as Document },
      ),
    ).toBe(false);
    expect(app.deviceLost).toBe(false);

    const onRebuild = vi.fn();
    withGlobalLocalStorage(storage, () => {
      const handled = app.handleDeviceLost(
        { reason: 'unknown', message: 'kaboom' },
        { doc: fakeDoc as unknown as Document, onRebuild },
      );
      expect(handled).toBe(true);
    });
    expect(app.deviceLost).toBe(true);
    expect(app.deviceLostMessage).toContain('kaboom');
    expect(session.running).toBe(false);
    expect(storage.store.has(STORAGE_KEY)).toBe(true);

    const banner = container.children.find((c) => c.id === GPU_RECOVERY_BANNER_ID);
    expect(banner).toBeDefined();
    expect(banner!.attributes.role).toBe('alert');
    expect(banner!.attributes['aria-live']).toBe('assertive');
    const detail = banner!.children.find((c) => c.id === 'gpu-recovery-detail');
    expect(detail?.textContent).toContain('kaboom');
    const button = banner!.children.find((c) => c.id === 'btn-rebuild-gpu-engine');
    expect(button).toBeDefined();
    expect(button!.style.minHeight).toBe('48px');
    expect(button!.style.minWidth).toBe('48px');
    button!.click();
    expect(onRebuild).toHaveBeenCalledTimes(1);

    app.clearDeviceLost(fakeDoc as unknown as Document);
    expect(app.deviceLost).toBe(false);
    expect(app.deviceLostMessage).toBeNull();
    expect(banner!.hidden).toBe(true);
  });

  it('S11: stepFrame halts when deviceLost with running session and fake gpuEngine; stepSingle guard precedes stepSingleFn', async () => {
    const session = new SimulationSession('f2-field-before-flow');
    session.running = true;
    const fake = createFakeGpuEngineForApp();
    const app = new BrowserApp(session, fake.engine as any);
    app.deviceLost = true;
    expect(app.stepFrame()).toBe(false);
    expect(fake.step).not.toHaveBeenCalled();

    let stepSingleCalled = false;
    app.stepSingleFn = async () => {
      stepSingleCalled = true;
      return true;
    };
    expect(await app.stepSingle()).toBe(false);
    expect(stepSingleCalled).toBe(false);
  });

  it('handleUncapturedGpuError latches fatal errors by name/constructor/message and toasts non-fatal warnings', () => {
    const session = new SimulationSession('f2-field-before-flow');
    const fakeDoc = new FakeDocument();
    fakeDoc.register('canvas-container');
    const toast = fakeDoc.register('toast');
    const app = new BrowserApp(session);

    expect(
      app.handleUncapturedGpuError(
        { name: 'GPUBindingError', message: 'minor validation warning' },
        { doc: fakeDoc as unknown as Document },
      ),
    ).toBe('toast');
    expect(app.deviceLost).toBe(false);
    expect(toast.textContent).toContain('minor validation warning');
    expect(toast.classList.contains('visible')).toBe(true);

    class GPUInternalError {
      message = 'internal fault';
    }
    expect(
      app.handleUncapturedGpuError(
        new GPUInternalError() as unknown as { message: string; name?: string },
        { doc: fakeDoc as unknown as Document },
      ),
    ).toBe('lost');
    expect(app.deviceLost).toBe(true);
    expect(app.deviceLostMessage).toContain('internal fault');

    const app2 = new BrowserApp(new SimulationSession('f2-field-before-flow'));
    expect(
      app2.handleUncapturedGpuError(
        { name: 'GPUOutOfMemoryError', message: 'oom' },
        { doc: fakeDoc as unknown as Document },
      ),
    ).toBe('lost');
    expect(app2.deviceLost).toBe(true);

    const app3 = new BrowserApp(new SimulationSession('f2-field-before-flow'));
    expect(
      app3.handleUncapturedGpuError(
        { name: 'GenericError', message: 'CUDA out of memory while stepping' },
        { doc: fakeDoc as unknown as Document },
      ),
    ).toBe('lost');
    expect(app3.deviceLost).toBe(true);

    const app4 = new BrowserApp(new SimulationSession('f2-field-before-flow'));
    expect(
      app4.handleUncapturedGpuError(
        { name: 'GPUOutOfMemoryError', message: 'stale' },
        { isCurrentDevice: false, doc: fakeDoc as unknown as Document },
      ),
    ).toBe('ignored');
    expect(app4.deviceLost).toBe(false);
  });

  it('renderGpuRecoveryBanner reuses the banner node, refreshes the retry callback, and hides cleanly', () => {
    const doc = new FakeDocument();
    doc.register('canvas-container');
    let firstCalls = 0;
    let secondCalls = 0;
    const firstBanner = renderGpuRecoveryBanner(
      'first detail',
      () => {
        firstCalls++;
      },
      doc as unknown as Document,
    );
    const secondBanner = renderGpuRecoveryBanner(
      'second detail',
      () => {
        secondCalls++;
      },
      doc as unknown as Document,
    );
    expect(firstBanner).not.toBeNull();
    expect(secondBanner).toBe(firstBanner);
    const fakeBanner = firstBanner as unknown as FakeElement;
    const detail = fakeBanner.children.find((c) => c.id === 'gpu-recovery-detail');
    expect(detail?.textContent).toBe('second detail');
    const button = fakeBanner.children.find((c) => c.id === 'btn-rebuild-gpu-engine');
    expect(button).toBeDefined();
    button!.click();
    expect(firstCalls).toBe(0);
    expect(secondCalls).toBe(1);
    hideGpuRecoveryBanner(doc as unknown as Document);
    expect(fakeBanner.hidden).toBe(true);
    expect(fakeBanner.style.display).toBe('none');
  });
});

describe('SEC-1 createGpuRecoveryController', () => {
  function makeControllerDeps(overrides: Partial<GpuRecoveryControllerDeps> = {}) {
    const session = new SimulationSession('f2-field-before-flow');
    const doc = new FakeDocument();
    doc.register('canvas-container');
    const oldEngine = {
      destroy: vi.fn(() => {
        throw new Error('old engine teardown error');
      }),
    };
    const oldRenderer = { destroy: vi.fn() };
    const oldDevice = { destroy: vi.fn() };
    const newDevice = { destroy: vi.fn() };
    const newEngine = { destroy: vi.fn() };
    const newRenderer = { destroy: vi.fn() };
    const context = { configure: vi.fn() };
    let app: BrowserApp | undefined;
    let activeSession: SimulationSession = session;
    const deps: GpuRecoveryControllerDeps = {
      getSession: () => activeSession,
      getBrowserApp: () => app,
      getDevice: () => oldDevice as unknown as GPUDevice,
      getGpuEngine: () => oldEngine as any,
      getRenderer: () => oldRenderer as any,
      setDevice: vi.fn(),
      setGpuEngine: vi.fn(),
      setRenderer: vi.fn(),
      getCanvasContext: () => context as unknown as GPUCanvasContext,
      getCanvasFormat: () => 'rgba8unorm' as GPUTextureFormat,
      requestDevice: vi.fn(async () => newDevice as unknown as GPUDevice),
      resetTransientState: vi.fn(),
      createEngineAndRenderer: vi.fn(async () => ({
        engine: newEngine as any,
        renderer: newRenderer as any,
      })),
      finalizeRecovery: vi.fn(),
      getDoc: () => doc as unknown as Document,
      ...overrides,
    };
    return {
      deps,
      doc,
      session,
      getSession: () => activeSession,
      setSession: (next: SimulationSession) => {
        activeSession = next;
      },
      oldEngine,
      oldRenderer,
      oldDevice,
      newDevice,
      newEngine,
      newRenderer,
      context,
      getApp: () => app,
      setApp: (next: BrowserApp | undefined) => {
        app = next;
      },
    };
  }

  it('recovers atomically: advances token before teardown, reconfigures context, runs rebuild invariants, stays paused, clears loss, and hides banner', async () => {
    const harness = makeControllerDeps();
    const controller = createGpuRecoveryController(harness.deps);
    const app = new BrowserApp(harness.session, harness.oldEngine as any);
    harness.setApp(app);
    app.deviceLost = true;
    app.deviceLostMessage = 'lost';
    harness.session.running = true;
    harness.session.sceneDirtyForRebuild = true;
    const banner = renderGpuRecoveryBanner(
      'lost',
      () => {},
      harness.doc as unknown as Document,
    ) as unknown as FakeElement;

    await controller.recover(true);

    expect(harness.oldEngine.destroy).toHaveBeenCalledTimes(1);
    expect(harness.oldRenderer.destroy).toHaveBeenCalledTimes(1);
    expect(harness.oldDevice.destroy).toHaveBeenCalledTimes(1);
    expect(harness.deps.requestDevice).toHaveBeenCalledTimes(1);
    expect(harness.context.configure).toHaveBeenCalledWith(
      expect.objectContaining({
        device: harness.newDevice,
        format: 'rgba8unorm',
        alphaMode: 'opaque',
      }),
    );
    expect(harness.deps.resetTransientState).toHaveBeenCalledTimes(1);
    expect(harness.deps.createEngineAndRenderer).toHaveBeenCalledWith(
      harness.newDevice,
      harness.session,
    );
    expect(harness.deps.setDevice).toHaveBeenCalledWith(harness.newDevice);
    expect(harness.deps.setGpuEngine).toHaveBeenCalledWith(harness.newEngine);
    expect(harness.deps.setRenderer).toHaveBeenCalledWith(harness.newRenderer);
    expect(harness.deps.finalizeRecovery).toHaveBeenCalledWith(
      harness.newEngine,
      harness.session,
      true,
    );
    expect(harness.session.sceneDirtyForRebuild).toBe(false);
    expect(harness.session.running).toBe(false);
    expect(app.deviceLost).toBe(false);
    expect(app.deviceLostMessage).toBeNull();
    expect(banner.hidden).toBe(true);
    expect(controller.getActiveTokenId()).toBe(2);

    expect(
      controller.notifyDeviceLost({ reason: 'unknown', message: 'old' }, 1),
    ).toBe(false);
    expect(controller.notifyUncapturedError({ message: 'old' }, 1)).toBe('ignored');
    expect(app.deviceLost).toBe(false);
  });

  it('merges concurrent recovery calls and re-syncs if session or sceneVersion changes mid-recovery', async () => {
    let resolveCreate!: () => void;
    const createGate = new Promise<void>((resolve) => {
      resolveCreate = resolve;
    });
    let createStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      createStarted = resolve;
    });
    const builtEngines: Array<{ destroy: ReturnType<typeof vi.fn> }> = [];
    const harness = makeControllerDeps({
      createEngineAndRenderer: vi.fn(async () => {
        if (builtEngines.length === 0) {
          createStarted();
          await createGate;
        }
        const engine = { destroy: vi.fn() };
        const renderer = { destroy: vi.fn() };
        builtEngines.push(engine);
        return { engine: engine as any, renderer: renderer as any };
      }),
    });
    const controller = createGpuRecoveryController(harness.deps);
    const app = new BrowserApp(harness.session, harness.oldEngine as any);
    harness.setApp(app);
    app.deviceLost = true;

    const p1 = controller.recover(false);
    const p2 = controller.recover(false);
    expect(p2).toBe(p1);
    await started;

    const nextSession = new SimulationSession('f5-inductor');
    harness.session.sceneVersion++;
    harness.setSession(nextSession);
    const p3 = controller.recover(false);
    expect(p3).toBe(p1);
    resolveCreate();
    await p1;

    expect(builtEngines).toHaveLength(2);
    expect(builtEngines[0].destroy).toHaveBeenCalled();
    expect(harness.deps.finalizeRecovery).toHaveBeenCalledTimes(1);
    expect(harness.deps.finalizeRecovery).toHaveBeenCalledWith(
      builtEngines[1],
      nextSession,
      false,
    );
    expect(controller.getActiveTokenId()).toBe(2);
  });

  it('keeps deviceLost true on failure, updates banner detail, releases the lock, and permits retry success', async () => {
    let requestAttempts = 0;
    let fail = true;
    const harness = makeControllerDeps({
      requestDevice: vi.fn(async () => {
        requestAttempts++;
        if (fail) throw new Error('adapter gone');
        return harness.newDevice as unknown as GPUDevice;
      }),
    });
    const controller = createGpuRecoveryController(harness.deps);
    const app = new BrowserApp(harness.session, harness.oldEngine as any);
    harness.setApp(app);
    app.deviceLost = true;

    await controller.recover(false);
    expect(app.deviceLost).toBe(true);
    expect(app.deviceLostMessage).toContain('adapter gone');
    const banner = harness.doc.created.find(
      (el) => el.id === GPU_RECOVERY_BANNER_ID,
    );
    expect(banner).toBeDefined();
    const detail = banner!.children.find((c) => c.id === 'gpu-recovery-detail');
    expect(detail?.textContent).toContain('adapter gone');
    expect(harness.deps.finalizeRecovery).not.toHaveBeenCalled();
    expect(app.deviceLostMessage).toContain('GPU recovery failed');

    fail = false;
    await controller.recover(false);
    expect(requestAttempts).toBe(2);
    expect(app.deviceLost).toBe(false);
    expect(harness.deps.finalizeRecovery).toHaveBeenCalledTimes(1);
  });

  it('queues pre-browserApp startup losses, ignores stale/destroyed tokens, and keeps loss latched if the new token dies mid-rebuild', async () => {
    const harness = makeControllerDeps();
    const controller = createGpuRecoveryController(harness.deps);

    expect(
      controller.notifyDeviceLost({ reason: 'destroyed', message: '' }, 1),
    ).toBe(false);
    expect(
      controller.notifyDeviceLost({ reason: 'unknown', message: 'stale' }, 99),
    ).toBe(false);
    expect(
      controller.notifyDeviceLost({ reason: 'unknown', message: 'early startup' }, 1),
    ).toBe(true);
    const app = new BrowserApp(harness.session, harness.oldEngine as any);
    harness.setApp(app);
    expect(controller.flushStartupLoss()).toBe(true);
    expect(app.deviceLost).toBe(true);
    expect(app.deviceLostMessage).toContain('early startup');
    expect(controller.flushStartupLoss()).toBe(false);

    // Pre-browserApp uncaptured errors queue until flush too.
    const harness2 = makeControllerDeps();
    const controller2 = createGpuRecoveryController(harness2.deps);
    expect(controller2.notifyUncapturedError({ message: 'queued warning' })).toBe('ignored');
    const app2 = new BrowserApp(harness2.session, harness2.oldEngine as any);
    harness2.setApp(app2);
    const toast = harness2.doc.register('toast');
    expect(controller2.flushStartupLoss()).toBe(true);
    expect(toast.textContent).toContain('queued warning');

    // Mid-rebuild loss of the new token must keep deviceLost latched and skip finalization.
    let resolveCreate!: () => void;
    const gate = new Promise<void>((resolve) => {
      resolveCreate = resolve;
    });
    let createStarted!: () => void;
    const started = new Promise<void>((resolve) => {
      createStarted = resolve;
    });
    let capturedHandlers: RequestSimDeviceOptions | undefined;
    const harness3 = makeControllerDeps({
      requestDevice: vi.fn(async (handlers?: RequestSimDeviceOptions) => {
        capturedHandlers = handlers;
        return harness3.newDevice as unknown as GPUDevice;
      }),
      createEngineAndRenderer: vi.fn(async () => {
        createStarted();
        await gate;
        return { engine: harness3.newEngine as any, renderer: harness3.newRenderer as any };
      }),
    });
    const controller3 = createGpuRecoveryController(harness3.deps);
    const app3 = new BrowserApp(harness3.session, harness3.oldEngine as any);
    harness3.setApp(app3);
    app3.deviceLost = true;
    const recovery = controller3.recover(false);
    await started;
    capturedHandlers?.onDeviceLost?.({
      reason: 'unknown',
      message: 'mid-rebuild loss',
    } as GPUDeviceLostInfo);
    expect(app3.deviceLost).toBe(true);
    resolveCreate();
    await recovery;
    expect(app3.deviceLost).toBe(true);
    expect(app3.deviceLostMessage).toContain('GPU recovery failed');
    expect(harness3.deps.finalizeRecovery).not.toHaveBeenCalled();
  });
});
