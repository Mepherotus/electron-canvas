import { describe, it, expect, vi, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SimulationSession, BrowserApp } from '../../src/ui/app.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import { DEFAULT_WORLD } from '../../src/sim/world.js';

class MockElement {
  id: string;
  tagName: string;
  value: string = '';
  checked: boolean = false;
  hidden: boolean = false;
  style: Record<string, string> = {};
  textContent: string = '';
  attributes: Record<string, string> = {};
  isOpen: boolean = false;
  className: string = '';

  constructor(id: string, tagName: string = 'div') {
    this.id = id;
    this.tagName = tagName.toUpperCase();
  }

  showModal(): void {
    this.isOpen = true;
    this.style.display = 'block';
  }

  close(): void {
    this.isOpen = false;
    this.style.display = 'none';
  }

  setAttribute(name: string, val: string): void {
    this.attributes[name] = val;
    if (name === 'open') this.isOpen = true;
  }

  removeAttribute(name: string): void {
    delete this.attributes[name];
    if (name === 'open') this.isOpen = false;
  }
}

function createWorldSettingsMockDoc() {
  const elements = new Map<string, MockElement>();

  function getOrCreate(id: string, tagName = 'div'): MockElement {
    let el = elements.get(id);
    if (!el) {
      el = new MockElement(id, tagName);
      elements.set(id, el);
    }
    return el;
  }

  getOrCreate('dialog-world-settings', 'dialog');
  getOrCreate('setting-c', 'input');
  getOrCreate('setting-heat', 'input');
  getOrCreate('setting-fermi', 'input');
  getOrCreate('setting-dx', 'select');
  getOrCreate('setting-dt', 'input');
  getOrCreate('setting-repulsion', 'input');
  getOrCreate('setting-coupling', 'input');
  getOrCreate('btn-open-world-settings', 'button');
  getOrCreate('btn-apply-world-settings', 'button');
  getOrCreate('world-settings-live-status', 'div');
  getOrCreate('metric-courant', 'span');
  getOrCreate('metric-debye', 'span');
  getOrCreate('metric-plasma', 'span');
  getOrCreate('metric-cfl', 'span');

  return {
    elements,
    getElementById(id: string): MockElement | null {
      return elements.get(id) ?? null;
    },
  };
}

describe('BrowserApp World Settings Modal & Validation Gate (Task 4)', () => {
  let session: SimulationSession;
  let browserApp: BrowserApp;
  let mockDoc: ReturnType<typeof createWorldSettingsMockDoc>;
  let alertSpy: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    session = new SimulationSession(STAGE1_EXPERIMENTS[0].id);
    browserApp = new BrowserApp(session);
    mockDoc = createWorldSettingsMockDoc();
    alertSpy = vi.fn();
    (globalThis as any).alert = alertSpy;
  });

  describe('populateWorldSettingsModal', () => {
    it('populates all 7 input values from session.world (fermiPressure defaults to 0)', () => {
      session.world.fermiPressure = 0;
      session.world.c = 10;
      session.world.heatExchangeRate = 0.001;
      session.world.dx = 0.5;
      session.world.dt = 0.025;
      session.world.coreRepulsion = 2.0;
      delete session.world.relaxCoupling;

      browserApp.populateWorldSettingsModal(mockDoc);

      expect(mockDoc.getElementById('setting-c')?.value).toBe('10');
      expect(mockDoc.getElementById('setting-heat')?.value).toBe('0.001');
      expect(mockDoc.getElementById('setting-fermi')?.value).toBe('0');
      expect(mockDoc.getElementById('setting-dx')?.value).toBe('0.5');
      expect(mockDoc.getElementById('setting-dt')?.value).toBe('0.025');
      expect(mockDoc.getElementById('setting-repulsion')?.value).toBe('2');
      expect(mockDoc.getElementById('setting-coupling')?.value).toBe('0.02');

      const dialog = mockDoc.getElementById('dialog-world-settings');
      expect(dialog?.isOpen).toBe(true);
    });

    it('populates non-zero custom fermiPressure and relaxCoupling when present', () => {
      session.world.fermiPressure = 0.85;
      session.world.relaxCoupling = 0.05;

      browserApp.populateWorldSettingsModal(mockDoc);

      expect(mockDoc.getElementById('setting-fermi')?.value).toBe('0.85');
      expect(mockDoc.getElementById('setting-coupling')?.value).toBe('0.05');
    });

    it('renders #setting-dx as a <select> in index.html without "Safe: 0.35" and injects 0.125 only when session.world.dx === 0.125', () => {
      const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
      expect(html).toMatch(/<select\s+id="setting-dx">/);
      expect(html).not.toContain('Safe: 0.35');

      const opts: Array<{ value: string; textContent: string; remove: () => void }> = [
        { value: '0.5', textContent: '0.5', remove() {} },
        { value: '0.25', textContent: '0.25', remove() {} },
        { value: '0.2', textContent: '0.2', remove() {} },
        { value: '0.1', textContent: '0.1', remove() {} },
      ];
      const ownerDoc = {
        createElement(_tag: string) {
          const created = {
            value: '',
            textContent: '',
            remove() {
              const idx = opts.indexOf(created);
              if (idx >= 0) opts.splice(idx, 1);
            },
          };
          return created;
        },
      };
      const selectEl = {
        value: '0.5',
        ownerDocument: ownerDoc,
        querySelector(sel: string) {
          const m = /option\[value="([^"]+)"\]/.exec(sel);
          return m ? opts.find((o) => o.value === m[1]) ?? null : null;
        },
        insertBefore(node: (typeof opts)[number], ref: (typeof opts)[number]) {
          const idx = opts.indexOf(ref);
          if (idx >= 0) opts.splice(idx, 0, node);
          else opts.push(node);
        },
        appendChild(node: (typeof opts)[number]) {
          opts.push(node);
        },
      };
      const docWithSelect = {
        getElementById(id: string) {
          if (id === 'setting-dx') return selectEl;
          return mockDoc.getElementById(id);
        },
      };

      session.world.dx = 0.125;
      browserApp.populateWorldSettingsModal(docWithSelect);
      expect(opts.map((o) => o.value)).toEqual(['0.5', '0.25', '0.2', '0.125', '0.1']);
      expect(selectEl.value).toBe('0.125');

      session.world.dx = 0.25;
      browserApp.populateWorldSettingsModal(docWithSelect);
      expect(opts.map((o) => o.value)).toEqual(['0.5', '0.25', '0.2', '0.1']);
      expect(selectEl.value).toBe('0.25');
    });
  });

  describe('applyWorldSettingsModal', () => {
    it('rejects unstable settings, triggers alert, leaves session.world untouched, and returns false', async () => {
      const originalWorld = { ...session.world };
      const rebuildSpy = vi.fn().mockResolvedValue(undefined);
      browserApp.rebuildEngines = rebuildSpy;

      // Set unstable values in inputs: Courant condition violation (c=20, dt=0.05, dx=0.2 => Courant = 7.07 > 1.0)
      mockDoc.getElementById('setting-c')!.value = '20';
      mockDoc.getElementById('setting-dt')!.value = '0.05';
      mockDoc.getElementById('setting-dx')!.value = '0.2';
      mockDoc.getElementById('setting-heat')!.value = '0.02';
      mockDoc.getElementById('setting-fermi')!.value = '0.6';
      mockDoc.getElementById('setting-repulsion')!.value = '2.0';
      mockDoc.getElementById('setting-coupling')!.value = '0.02';

      const result = await browserApp.applyWorldSettingsModal(mockDoc);

      expect(result).toBe(false);
      expect(alertSpy).toHaveBeenCalledTimes(1);
      expect(alertSpy.mock.calls[0][0]).toContain('Numerical stability violated:');
      expect(alertSpy.mock.calls[0][0]).toContain('Courant condition violated');
      expect(rebuildSpy).not.toHaveBeenCalled();
      expect(session.world).toEqual(originalWorld);
    });

    it('accepts valid settings with changed dx, updates session.world, calls rebuildEngines(false), closes dialog, and returns true', async () => {
      const rebuildSpy = vi.fn().mockResolvedValue(undefined);
      browserApp.rebuildEngines = rebuildSpy;

      const dialog = mockDoc.getElementById('dialog-world-settings')!;
      dialog.showModal();
      expect(dialog.isOpen).toBe(true);

      // Valid parameters with changed dx (c = 8, dt = 0.02, dx = 0.25 => Courant = 0.905 <= 1.0)
      mockDoc.getElementById('setting-c')!.value = '8';
      mockDoc.getElementById('setting-heat')!.value = '0.02';
      mockDoc.getElementById('setting-fermi')!.value = '0.80';
      mockDoc.getElementById('setting-dx')!.value = '0.25';
      mockDoc.getElementById('setting-dt')!.value = '0.02';
      mockDoc.getElementById('setting-repulsion')!.value = '3.0';
      mockDoc.getElementById('setting-coupling')!.value = '0.04';

      const result = await browserApp.applyWorldSettingsModal(mockDoc);

      expect(result).toBe(true);
      expect(alertSpy).not.toHaveBeenCalled();
      expect(rebuildSpy).toHaveBeenCalledWith(false);
      expect(dialog.isOpen).toBe(false);

      expect(session.world.c).toBe(8);
      expect(session.world.heatExchangeRate).toBe(0.02);
      expect(session.world.fermiPressure).toBe(0.80);
      expect(session.world.dx).toBe(0.25);
      expect(session.world.dt).toBe(0.02);
      expect(session.world.coreRepulsion).toBe(3.0);
      expect(session.world.relaxCoupling).toBe(0.04);
    });

    it('hot-syncs world settings without calling rebuildEngines when dx is unchanged', async () => {
      session.world.dx = 0.5;
      const rebuildSpy = vi.fn().mockResolvedValue(undefined);
      browserApp.rebuildEngines = rebuildSpy;

      const dialog = mockDoc.getElementById('dialog-world-settings')!;
      dialog.showModal();
      expect(dialog.isOpen).toBe(true);

      mockDoc.getElementById('setting-c')!.value = '12';
      mockDoc.getElementById('setting-heat')!.value = '0.03';
      mockDoc.getElementById('setting-fermi')!.value = '0.10';
      mockDoc.getElementById('setting-dx')!.value = '0.5'; // unchanged
      mockDoc.getElementById('setting-dt')!.value = '0.02';
      mockDoc.getElementById('setting-repulsion')!.value = '2.5';
      mockDoc.getElementById('setting-coupling')!.value = '0.03';

      const result = await browserApp.applyWorldSettingsModal(mockDoc);

      expect(result).toBe(true);
      expect(alertSpy).not.toHaveBeenCalled();
      expect(rebuildSpy).not.toHaveBeenCalled();
      expect(dialog.isOpen).toBe(false);

      expect(session.world.c).toBe(12);
      expect(session.world.heatExchangeRate).toBe(0.03);
      expect(session.world.fermiPressure).toBe(0.10);
      expect(session.world.dx).toBe(0.5);
    });

    it('falls back to existing session.world values when inputs are empty or non-numeric', async () => {
      session.world.c = 10;
      session.world.dx = 0.5;
      session.world.dt = 0.025;
      session.world.coreRepulsion = 2.0;
      session.world.heatExchangeRate = 0.001;

      const rebuildSpy = vi.fn().mockResolvedValue(undefined);
      browserApp.rebuildEngines = rebuildSpy;

      // Empty inputs should fallback to session.world values
      mockDoc.getElementById('setting-c')!.value = '';
      mockDoc.getElementById('setting-dx')!.value = '   ';
      mockDoc.getElementById('setting-dt')!.value = 'invalid';
      mockDoc.getElementById('setting-heat')!.value = '';
      mockDoc.getElementById('setting-fermi')!.value = '';
      mockDoc.getElementById('setting-repulsion')!.value = '';
      mockDoc.getElementById('setting-coupling')!.value = '';

      const result = await browserApp.applyWorldSettingsModal(mockDoc);
      expect(result).toBe(true);
      expect(session.world.c).toBe(10);
      expect(session.world.dx).toBe(0.5);
      expect(session.world.dt).toBe(0.025);
    });

    it('delegates rebuildEngines to rebuildEnginesFn passed in constructor', async () => {
      const rebuildFn = vi.fn().mockResolvedValue(undefined);
      const appWithFn = new BrowserApp(session, undefined, rebuildFn);

      await appWithFn.rebuildEngines(false);
      expect(rebuildFn).toHaveBeenCalledWith(false);

      await appWithFn.rebuildEngines(true);
      expect(rebuildFn).toHaveBeenCalledWith(true);
    });
  });

  describe('updateWorldSettingsLiveStatus (Dynamic Feedback)', () => {
    it('updates live status elements with nominal ratios when inputs are stable', () => {
      session.world = { ...DEFAULT_WORLD };
      browserApp.populateWorldSettingsModal(mockDoc);
      const report = browserApp.updateWorldSettingsLiveStatus(mockDoc);

      expect(report.ok).toBe(true);
      const statusBanner = mockDoc.getElementById('world-settings-live-status');
      expect(statusBanner?.className).toContain('status-stable');
      expect(mockDoc.getElementById('metric-courant')?.textContent).toMatch(/0\.7/);
      expect(mockDoc.getElementById('metric-plasma')?.textContent).toMatch(/0\.025/);
    });

    it('sets status-violation and displays error message when inputs violate Courant limit', () => {
      mockDoc.getElementById('setting-c')!.value = '20';
      mockDoc.getElementById('setting-dt')!.value = '0.05';
      mockDoc.getElementById('setting-dx')!.value = '0.2';

      const report = browserApp.updateWorldSettingsLiveStatus(mockDoc);

      expect(report.ok).toBe(false);
      const statusBanner = mockDoc.getElementById('world-settings-live-status');
      expect(statusBanner?.className).toContain('status-violation');
      expect(statusBanner?.textContent).toContain('Courant');
    });

    it('does not raise a Faraday warning when relaxCoupling exceeds 0.05 and hides the relaxCoupling card in index.html', () => {
      browserApp.populateWorldSettingsModal(mockDoc);
      mockDoc.getElementById('setting-coupling')!.value = '0.08';

      const report = browserApp.updateWorldSettingsLiveStatus(mockDoc);
      expect(report.ok).toBe(true);
      const statusBanner = mockDoc.getElementById('world-settings-live-status');
      expect(statusBanner?.textContent ?? '').not.toMatch(/Faraday/i);

      const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');
      expect(html).toMatch(/<article\s+class="world-setting-card"\s+data-setting="relaxCoupling"\s+hidden>/);
    });

    it('is invoked by populateWorldSettingsModal upon opening the modal', () => {
      const spy = vi.spyOn(browserApp, 'updateWorldSettingsLiveStatus');
      browserApp.populateWorldSettingsModal(mockDoc);
      expect(spy).toHaveBeenCalledWith(mockDoc);
      spy.mockRestore();
    });
  });
});
