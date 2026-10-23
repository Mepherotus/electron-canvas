import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { UI_STRINGS } from '../../src/ui/strings.js';
import {
  resolveTooltipTarget,
  initHoverTooltips,
  HOVER_TOOLTIP_DELAY_MS,
  STATIONARY_TOLERANCE_PX,
} from '../../src/ui/tooltips.js';

// --- Lightweight Mock DOM for headless node testing ---
class MockElement {
  tagName: string;
  id: string = '';
  className: string = '';
  attributes: Record<string, string> = {};
  children: MockElement[] = [];
  parentElement: MockElement | null = null;
  textContent: string = '';
  style: Record<string, string> = {};
  listeners: Record<string, { handler: Function; capture: boolean }[]> = {};

  addEventListener(type: string, handler: Function, options?: boolean | { capture?: boolean }) {
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push({ handler, capture });
  }

  removeEventListener(type: string, handler: Function, options?: boolean | { capture?: boolean }) {
    if (!this.listeners[type]) return;
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    this.listeners[type] = this.listeners[type].filter(
      (l) => !(l.handler === handler && l.capture === capture),
    );
  }

  dispatchEvent(event: { type: string; [key: string]: unknown }) {
    const list = this.listeners[event.type] || [];
    for (const entry of list) {
      entry.handler(event);
    }
  }

  constructor(tagName: string, attrs: Record<string, string> = {}) {
    this.tagName = tagName.toUpperCase();
    this.attributes = { ...attrs };
    this.id = attrs.id || '';
    this.className = attrs.class || '';
  }

  get parentNode(): MockElement | null {
    return this.parentElement;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  setAttribute(name: string, val: string): void {
    this.attributes[name] = val;
    if (name === 'id') this.id = val;
    if (name === 'class') this.className = val;
  }

  removeAttribute(name: string): void {
    delete this.attributes[name];
    if (name === 'id') this.id = '';
    if (name === 'class') this.className = '';
  }

  hasAttribute(name: string): boolean {
    return name in this.attributes;
  }

  classList = {
    add: (...classes: string[]) => {
      const set = new Set(this.className ? this.className.split(/\s+/) : []);
      classes.forEach((c) => set.add(c));
      this.className = Array.from(set).join(' ');
      this.attributes['class'] = this.className;
    },
    remove: (...classes: string[]) => {
      const set = new Set(this.className ? this.className.split(/\s+/) : []);
      classes.forEach((c) => set.delete(c));
      this.className = Array.from(set).join(' ');
      this.attributes['class'] = this.className;
    },
    contains: (c: string): boolean => {
      return (this.className ? this.className.split(/\s+/) : []).includes(c);
    },
    toggle: (c: string, force?: boolean): boolean => {
      const exists = this.classList.contains(c);
      const shouldHave = force !== undefined ? force : !exists;
      if (shouldHave) {
        this.classList.add(c);
      } else {
        this.classList.remove(c);
      }
      return shouldHave;
    },
  };

  appendChild<T extends MockElement>(child: T): T {
    child.parentElement = this;
    this.children.push(child);
    return child;
  }

  removeChild<T extends MockElement>(child: T): T {
    const idx = this.children.indexOf(child);
    if (idx !== -1) {
      this.children.splice(idx, 1);
      child.parentElement = null;
    }
    return child;
  }

  getBoundingClientRect() {
    return {
      left: 100,
      top: 100,
      right: 200,
      bottom: 140,
      width: 100,
      height: 40,
      x: 100,
      y: 100,
      toJSON: () => {},
    };
  }

  matches(sel: string): boolean {
    if (sel === '*') return true;
    if (sel.startsWith('#')) return this.id === sel.slice(1);
    if (sel.startsWith('.')) return this.classList.contains(sel.slice(1));
    if (sel.startsWith('[') && sel.endsWith(']')) {
      const inside = sel.slice(1, -1);
      const [attr, rawVal] = inside.split('=');
      if (!rawVal) return this.hasAttribute(attr);
      const val = rawVal.replace(/^['"]|['"]$/g, '');
      return this.getAttribute(attr) === val;
    }
    const matchAttr = sel.match(/^([a-zA-Z0-9\-]+)\[([^\]]+)\]$/);
    if (matchAttr) {
      const [, tagPart, attrPart] = matchAttr;
      if (this.tagName.toLowerCase() !== tagPart.toLowerCase()) return false;
      return this.matches(`[${attrPart}]`);
    }
    return this.tagName.toLowerCase() === sel.toLowerCase();
  }

  closest(sel: string): MockElement | null {
    let curr: MockElement | null = this;
    while (curr) {
      if (curr.matches(sel)) return curr;
      curr = curr.parentElement;
    }
    return null;
  }

  querySelector(sel: string): MockElement | null {
    for (const child of this.children) {
      if (child.matches(sel)) return child;
      const found = child.querySelector(sel);
      if (found) return found;
    }
    return null;
  }

  querySelectorAll(sel: string): MockElement[] {
    const res: MockElement[] = [];
    for (const child of this.children) {
      if (child.matches(sel)) res.push(child);
      res.push(...child.querySelectorAll(sel));
    }
    return res;
  }
}

class MockDocument {
  body: MockElement;
  documentElement: MockElement;
  listeners: Record<string, { handler: Function; capture: boolean }[]> = {};

  constructor() {
    this.documentElement = new MockElement('html');
    this.body = new MockElement('body');
    this.documentElement.appendChild(this.body);
  }

  createElement(tag: string): MockElement {
    return new MockElement(tag);
  }

  getElementById(id: string): MockElement | null {
    return this.documentElement.querySelector(`#${id}`);
  }

  querySelector(sel: string): MockElement | null {
    if (this.documentElement.matches(sel)) return this.documentElement;
    return this.documentElement.querySelector(sel);
  }

  querySelectorAll(sel: string): MockElement[] {
    const res: MockElement[] = [];
    if (this.documentElement.matches(sel)) res.push(this.documentElement);
    res.push(...this.documentElement.querySelectorAll(sel));
    return res;
  }

  addEventListener(type: string, handler: Function, options?: boolean | { capture?: boolean }) {
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    if (!this.listeners[type]) this.listeners[type] = [];
    this.listeners[type].push({ handler, capture });
  }

  removeEventListener(type: string, handler: Function, options?: boolean | { capture?: boolean }) {
    if (!this.listeners[type]) return;
    const capture = typeof options === 'boolean' ? options : !!options?.capture;
    this.listeners[type] = this.listeners[type].filter(
      (l) => !(l.handler === handler && l.capture === capture),
    );
  }

  dispatchEvent(event: { type: string; [key: string]: unknown }) {
    const list = this.listeners[event.type] || [];
    for (const entry of list) {
      entry.handler(event);
    }
  }
}

function parseHtmlIntoMockDoc(html: string): MockDocument {
  const doc = new MockDocument();
  const voidTags = new Set([
    'area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr',
  ]);

  const bodyStart = html.indexOf('<body');
  const bodyEnd = html.indexOf('</body>');
  const bodyHtml = bodyStart !== -1 && bodyEnd !== -1 ? html.slice(bodyStart, bodyEnd) : html;

  const stack: MockElement[] = [doc.body];
  const tagRegex = /<([a-zA-Z0-9\-]+)([^>]*)>|<\/([a-zA-Z0-9\-]+)>/g;
  let match;

  while ((match = tagRegex.exec(bodyHtml)) !== null) {
    if (match[3]) {
      const tag = match[3].toLowerCase();
      for (let i = stack.length - 1; i > 0; i--) {
        if (stack[i].tagName.toLowerCase() === tag) {
          stack.splice(i);
          break;
        }
      }
    } else if (match[1]) {
      const tag = match[1].toLowerCase();
      if (tag === 'body') continue;
      const attrStr = match[2];
      const attrs: Record<string, string> = {};
      const attrRegex = /([a-zA-Z0-9\-]+)(?:=(?:\"([^\"]*)\"|'([^']*)'|([^\\s>]+)))?/g;
      let attrMatch;
      while ((attrMatch = attrRegex.exec(attrStr)) !== null) {
        const name = attrMatch[1];
        const val = attrMatch[2] ?? attrMatch[3] ?? attrMatch[4] ?? '';
        attrs[name] = val;
      }
      const node = new MockElement(tag, attrs);
      const parent = stack[stack.length - 1];
      parent.appendChild(node);
      if (!voidTags.has(tag) && !attrStr.trim().endsWith('/')) {
        stack.push(node);
      }
    }
  }

  return doc;
}

describe('Hover Tooltip Target Resolution (Spec §4.2, §5.5 & Task 2)', () => {
  const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
  const doc = parseHtmlIntoMockDoc(html);

  it('resolves every top-bar control to a valid non-empty tooltip entry', () => {
    const topBarIds = [
      'experiment-select',
      'btn-play',
      'btn-step',
      'btn-reset',
      'speed-select',
      'btn-share',
      'btn-save-json',
      'btn-load-json',
      'btn-why-world',
      'btn-teacher-toggle',
      'btn-toggle-guidance',
    ];

    for (const id of topBarIds) {
      const el = doc.getElementById(id);
      expect(el, `Element #${id} not found in index.html`).not.toBeNull();
      const resolved = resolveTooltipTarget(el as unknown as EventTarget);
      expect(resolved, `Failed to resolve target for #${id}`).not.toBeNull();
      expect(resolved!.key).toBe(id);
      const info = UI_STRINGS.tooltips[resolved!.key];
      expect(info, `Missing UI_STRINGS.tooltips['${resolved!.key}']`).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }
  });

  it('resolves every material brush and brush control to a valid non-empty tooltip entry', () => {
    const brushTools = [
      'metal',
      'insulator',
      'contactPlus',
      'contactMinus',
      'switch',
      'eraser',
      'silicon',
      'donor',
      'acceptor',
    ];

    for (const tool of brushTools) {
      const el = doc.querySelector(`button[data-brush="${tool}"]`);
      expect(el, `Brush button for ${tool} not found`).not.toBeNull();
      const resolved = resolveTooltipTarget(el as unknown as EventTarget);
      expect(resolved, `Failed to resolve brush target for ${tool}`).not.toBeNull();
      expect(resolved!.key).toBe(`brush:${tool}`);
      const info = UI_STRINGS.tooltips[resolved!.key];
      expect(info, `Missing UI_STRINGS.tooltips['${resolved!.key}']`).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }

    // Brush size and fit view
    const brushSizeEl = doc.getElementById('brush-size-select');
    expect(brushSizeEl).not.toBeNull();
    const resolvedSize = resolveTooltipTarget(brushSizeEl as unknown as EventTarget);
    expect(resolvedSize).not.toBeNull();
    expect(resolvedSize!.key).toBe('brush-size-select');
    expect(UI_STRINGS.tooltips['brush-size-select']).toBeDefined();

    const fitEl = doc.getElementById('btn-fit-camera');
    expect(fitEl).not.toBeNull();
    const resolvedFit = resolveTooltipTarget(fitEl as unknown as EventTarget);
    expect(resolvedFit).not.toBeNull();
    expect(resolvedFit!.key).toBe('btn-fit-camera');
    expect(UI_STRINGS.tooltips['btn-fit-camera']).toBeDefined();
  });

  it('resolves every parameter slider, toggle, and world setting control to a valid tooltip entry', () => {
    const paramControls = [
      { id: 'toggle-source', expectedKey: 'toggle-source' },
      { id: 'slider-voltage', expectedKey: 'slider-voltage' },
      { id: 'slider-temp', expectedKey: 'slider-temp' },
      { id: 'toggle-switch', expectedKey: 'toggle-switch' },
      { id: 'btn-open-world-settings', expectedKey: 'btn-open-world-settings' },
      { id: 'setting-c', expectedKey: 'setting-c' },
      { id: 'setting-heat', expectedKey: 'setting-heat' },
      { id: 'btn-apply-world-settings', expectedKey: 'btn-apply-world-settings' },
    ];

    for (const { id, expectedKey } of paramControls) {
      const el = doc.getElementById(id);
      expect(el, `Element #${id} not found`).not.toBeNull();
      const resolved = resolveTooltipTarget(el as unknown as EventTarget);
      expect(resolved, `Failed to resolve target for #${id}`).not.toBeNull();
      expect(resolved!.key).toBe(expectedKey);
      const info = UI_STRINGS.tooltips[expectedKey];
      expect(info, `Missing UI_STRINGS.tooltips['${expectedKey}']`).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }
  });

  it('resolves every visualization layer row to a valid tooltip entry', () => {
    const layers = [
      'freeElectrons',
      'bondingElectrons',
      'vacancies',
      'nucleiVibration',
      'electricField',
      'magneticField',
      'voltageMap',
      'energyFlow',
    ];

    for (const layer of layers) {
      const input = doc.querySelector(`input[data-layer="${layer}"]`);
      expect(input, `Input for layer ${layer} not found`).not.toBeNull();
      const row = input!.closest('.layer-row');
      expect(row, `Parent .layer-row for ${layer} not found`).not.toBeNull();

      // Hit testing either the input or the row resolves to layer:<layer>
      const resFromInput = resolveTooltipTarget(input as unknown as EventTarget);
      expect(resFromInput).not.toBeNull();
      expect(resFromInput!.key).toBe(`layer:${layer}`);

      const resFromRow = resolveTooltipTarget(row as unknown as EventTarget);
      expect(resFromRow).not.toBeNull();
      expect(resFromRow!.key).toBe(`layer:${layer}`);

      const info = UI_STRINGS.tooltips[`layer:${layer}`];
      expect(info, `Missing UI_STRINGS.tooltips['layer:${layer}']`).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }
  });

  it('resolves every probe button to a valid tooltip entry', () => {
    const probeIds = [
      'btn-add-voltmeter',
      'btn-add-ammeter',
      'btn-add-thermometer',
      'btn-clear-probes',
    ];

    for (const id of probeIds) {
      const el = doc.getElementById(id);
      expect(el, `Probe button #${id} not found`).not.toBeNull();
      const resolved = resolveTooltipTarget(el as unknown as EventTarget);
      expect(resolved).not.toBeNull();
      expect(resolved!.key).toBe(id);
      const info = UI_STRINGS.tooltips[id];
      expect(info).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }
  });

  it('resolves oscilloscope controls, sidebar toggles, and card collapse buttons to valid tooltip entries', () => {
    const scopeControlIds = [
      'scope-avg-select',
      'scope-timediv-select',
      'btn-toggle-scope',
      'btn-toggle-left-sidebar',
      'btn-toggle-right-sidebar',
    ];

    for (const id of scopeControlIds) {
      const el = doc.getElementById(id);
      expect(el, `Element #${id} not found in index.html`).not.toBeNull();
      const resolved = resolveTooltipTarget(el as unknown as EventTarget);
      expect(resolved, `Failed to resolve target for #${id}`).not.toBeNull();
      expect(resolved!.key).toBe(id);
      const info = UI_STRINGS.tooltips[resolved!.key];
      expect(info, `Missing UI_STRINGS.tooltips['${resolved!.key}']`).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }

    const collapseButtons = doc.querySelectorAll('button[data-collapse-target]');
    expect(collapseButtons.length).toBeGreaterThanOrEqual(4);
    for (const btn of collapseButtons) {
      const resolved = resolveTooltipTarget(btn as unknown as EventTarget);
      expect(resolved).not.toBeNull();
      expect(resolved!.key).toBe('collapse-card');
      const info = UI_STRINGS.tooltips['collapse-card'];
      expect(info).toBeDefined();
      expect(info.title.length).toBeGreaterThan(0);
      expect(info.body.length).toBeGreaterThan(15);
    }
  });
});

describe('1-Second Stationary Hover Tooltip Controller Timing & Events', () => {
  let doc: MockDocument;
  let targetEl: MockElement;

  beforeEach(() => {
    vi.useFakeTimers();
    doc = new MockDocument();
    targetEl = new MockElement('button', { id: 'btn-play', title: 'Run simulation' });
    doc.body.appendChild(targetEl);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('strips native title and preserves it in data-original-title', () => {
    expect(targetEl.getAttribute('title')).toBe('Run simulation');
    const controller = initHoverTooltips(doc as unknown as Document);
    expect(targetEl.hasAttribute('title')).toBe(false);
    expect(targetEl.getAttribute('data-original-title')).toBe('Run simulation');
    controller.destroy();
  });

  it('does NOT show tooltip before 1000 ms hover duration', () => {
    const controller = initHoverTooltips(doc as unknown as Document);
    expect(controller.isVisible()).toBe(false);

    // Initial pointermove over targetEl
    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });

    vi.advanceTimersByTime(500);
    expect(controller.isVisible()).toBe(false);

    vi.advanceTimersByTime(499);
    expect(controller.isVisible()).toBe(false);

    controller.destroy();
  });

  it('shows tooltip after 1000 ms stationary hover with title, body, and aria attributes', () => {
    const controller = initHoverTooltips(doc as unknown as Document);

    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });

    vi.advanceTimersByTime(1000);
    expect(controller.isVisible()).toBe(true);
    expect(controller.getActiveKey()).toBe('btn-play');

    const tooltipEl = doc.getElementById('ui-hover-tooltip');
    expect(tooltipEl).not.toBeNull();
    expect(tooltipEl!.classList.contains('visible')).toBe(true);
    expect(tooltipEl!.getAttribute('aria-hidden')).toBe('false');

    const titleEl = tooltipEl!.querySelector('.ui-hover-tooltip-title');
    const bodyEl = tooltipEl!.querySelector('.ui-hover-tooltip-body');
    expect(titleEl?.textContent).toBe(UI_STRINGS.tooltips['btn-play'].title);
    expect(bodyEl?.textContent).toBe(UI_STRINGS.tooltips['btn-play'].body);

    controller.destroy();
  });

  it('resets 1000 ms countdown when pointer moves by more than 4 px (tolerance)', () => {
    const controller = initHoverTooltips(doc as unknown as Document);

    // Pointer move at t = 0
    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });

    // Advance 600 ms
    vi.advanceTimersByTime(600);
    expect(controller.isVisible()).toBe(false);

    // Minor tremor within tolerance (3 px <= STATIONARY_TOLERANCE_PX) -> does not reset
    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 52,
      clientY: 52, // dist = sqrt(4+4) = 2.82 px <= 4
    });

    // Substantial move at t = 600 ms (> 4 px) -> resets timer
    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 65,
      clientY: 65, // dist > 4 px
    });

    // At t = 1200 ms (600 ms after substantial move), still hidden
    vi.advanceTimersByTime(600);
    expect(controller.isVisible()).toBe(false);

    // At t = 1600 ms (1000 ms after substantial move), now visible
    vi.advanceTimersByTime(400);
    expect(controller.isVisible()).toBe(true);

    controller.destroy();
  });

  it('hides active tooltip immediately upon pointerdown', () => {
    const controller = initHoverTooltips(doc as unknown as Document);

    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });
    vi.advanceTimersByTime(1000);
    expect(controller.isVisible()).toBe(true);

    doc.dispatchEvent({ type: 'pointerdown' });
    expect(controller.isVisible()).toBe(false);
    expect(controller.getActiveKey()).toBeNull();

    controller.destroy();
  });

  it('hides active tooltip immediately upon Escape keydown', () => {
    const controller = initHoverTooltips(doc as unknown as Document);

    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });
    vi.advanceTimersByTime(1000);
    expect(controller.isVisible()).toBe(true);

    doc.dispatchEvent({ type: 'keydown', key: 'Escape' });
    expect(controller.isVisible()).toBe(false);

    controller.destroy();
  });

  it('hides active tooltip upon wheel or scroll events', () => {
    const controller = initHoverTooltips(doc as unknown as Document);

    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });
    vi.advanceTimersByTime(1000);
    expect(controller.isVisible()).toBe(true);

    doc.dispatchEvent({ type: 'wheel' });
    expect(controller.isVisible()).toBe(false);

    // Re-trigger and test scroll
    doc.dispatchEvent({
      type: 'pointermove',
      target: targetEl,
      clientX: 50,
      clientY: 50,
    });
    vi.advanceTimersByTime(1000);
    expect(controller.isVisible()).toBe(true);

    doc.dispatchEvent({ type: 'scroll' });
    expect(controller.isVisible()).toBe(false);

    controller.destroy();
  });

  it('removes tooltip DOM element on controller.destroy()', () => {
    const controller = initHoverTooltips(doc as unknown as Document);
    expect(doc.getElementById('ui-hover-tooltip')).not.toBeNull();

    controller.destroy();
    expect(doc.getElementById('ui-hover-tooltip')).toBeNull();
  });
});
