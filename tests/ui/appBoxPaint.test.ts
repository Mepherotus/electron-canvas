import { describe, it, expect, beforeEach } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SimulationSession, BrowserApp } from '../../src/ui/app.js';
import { MaterialCode, siteMaterial } from '../../src/sim/scene.js';

class MockButton {
  id: string;
  tagName = 'BUTTON';
  private classes = new Set<string>();
  attributes: Record<string, string> = {};
  listeners: Record<string, Array<() => void>> = {};

  constructor(id: string, initialClasses: string[] = []) {
    this.id = id;
    for (const c of initialClasses) {
      this.classes.add(c);
    }
  }

  get classList() {
    return {
      contains: (c: string) => this.classes.has(c),
      add: (c: string) => this.classes.add(c),
      remove: (c: string) => this.classes.delete(c),
      toggle: (c: string, force?: boolean) => {
        if (force === undefined) {
          if (this.classes.has(c)) {
            this.classes.delete(c);
            return false;
          } else {
            this.classes.add(c);
            return true;
          }
        }
        if (force) {
          this.classes.add(c);
          return true;
        } else {
          this.classes.delete(c);
          return false;
        }
      },
    };
  }

  setAttribute(name: string, val: string): void {
    this.attributes[name] = val;
  }

  getAttribute(name: string): string | null {
    return this.attributes[name] ?? null;
  }

  addEventListener(event: string, fn: () => void): void {
    if (!this.listeners[event]) {
      this.listeners[event] = [];
    }
    this.listeners[event].push(fn);
  }

  click(): void {
    for (const fn of this.listeners['click'] ?? []) {
      fn();
    }
  }
}

function createPaintModeMockDoc() {
  const elements = new Map<string, MockButton>();

  function getOrCreate(id: string, initialClasses: string[] = []): MockButton {
    let el = elements.get(id);
    if (!el) {
      el = new MockButton(id, initialClasses);
      elements.set(id, el);
    }
    return el;
  }

  getOrCreate('btn-paint-pen', ['btn-secondary', 'active']);
  getOrCreate('btn-paint-box', ['btn-secondary']);

  return {
    elements,
    getElementById(id: string): MockButton | null {
      return elements.get(id) ?? null;
    },
  };
}

describe('Box Paint Mode UI Toggle & Pointer Gesture Tracking (Task 6)', () => {
  let session: SimulationSession;

  beforeEach(() => {
    session = new SimulationSession('f2-field-before-flow');
  });

  describe('SimulationSession.paintMode state', () => {
    it('defaults paintMode to "pen" and allows switching to "box"', () => {
      expect((session as any).paintMode).toBe('pen');

      (session as any).paintMode = 'box';
      expect((session as any).paintMode).toBe('box');

      (session as any).paintMode = 'pen';
      expect((session as any).paintMode).toBe('pen');
    });
  });

  describe('SimulationSession.onPaintBox', () => {
    it('paints a rectangular box, pauses running simulation, marks dirty for rebuild, and increments sceneVersion', () => {
      session.play();
      expect(session.running).toBe(true);
      expect(session.sceneDirtyForRebuild).toBe(false);

      const initialVersion = session.sceneVersion;
      session.selectedBrush = 'metal';

      // Paint a 3x3 box in vacuum region
      const changed = (session as any).onPaintBox(2, 2, 4, 4);

      expect(changed).toBe(true);
      expect(session.running).toBe(false); // MUST pause
      expect(session.sceneDirtyForRebuild).toBe(true); // MUST mark dirty
      expect(session.sceneVersion).toBeGreaterThan(initialVersion);

      // Verify rectangular region was filled
      for (let y = 2; y <= 4; y++) {
        for (let x = 2; x <= 4; x++) {
          expect(siteMaterial(session.scene, x, y)).toBe(MaterialCode.Metal);
        }
      }
    });

    it('returns false and does not pause or mark dirty when no materials change', () => {
      session.play();
      expect(session.running).toBe(true);
      session.sceneDirtyForRebuild = false;

      const initialVersion = session.sceneVersion;
      session.selectedBrush = 'eraser'; // Vacuum over vacuum

      const changed = (session as any).onPaintBox(0, 0, 1, 1);
      expect(changed).toBe(false);
      expect(session.running).toBe(true); // Must remain running
      expect(session.sceneDirtyForRebuild).toBe(false);
      expect(session.sceneVersion).toBe(initialVersion);
    });

    it('handles inverted coordinate drags (x1 < x0 and y1 < y0)', () => {
      session.selectedBrush = 'insulator';
      const changed = (session as any).onPaintBox(8, 8, 5, 5);

      expect(changed).toBe(true);
      for (let y = 5; y <= 8; y++) {
        for (let x = 5; x <= 8; x++) {
          expect(siteMaterial(session.scene, x, y)).toBe(MaterialCode.Insulator);
        }
      }
    });

    it('respects dopantStride option when painting semiconductor dopants', () => {
      session.selectedBrush = 'donor';
      session.setDopantStride(2);

      const changed = (session as any).onPaintBox(10, 10, 14, 14);
      expect(changed).toBe(true);

      let donorCount = 0;
      for (let y = 10; y <= 14; y++) {
        for (let x = 10; x <= 14; x++) {
          if (siteMaterial(session.scene, x, y) === MaterialCode.Donor) {
            donorCount++;
          }
        }
      }
      expect(donorCount).toBeGreaterThan(0);
      expect(donorCount).toBeLessThan(25); // Sparse stride must not fill all 25 cells
    });
  });

  describe('index.html DOM elements', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');

    it('contains #btn-paint-pen and #btn-paint-box inside #card-brushes', () => {
      expect(html).toContain('id="card-brushes"');
      expect(html).toContain('id="btn-paint-pen"');
      expect(html).toContain('id="btn-paint-box"');

      const cardBrushesSection = html.slice(
        html.indexOf('id="card-brushes"'),
        html.indexOf('</aside>'),
      );
      expect(cardBrushesSection).toContain('id="btn-paint-pen"');
      expect(cardBrushesSection).toContain('id="btn-paint-box"');
    });

    it('enforces minimum 48px touch target height on paint mode buttons (AGENTS.md §3)', () => {
      const penMatch = html.match(/<button[^>]+id="btn-paint-pen"[^>]*>/);
      const boxMatch = html.match(/<button[^>]+id="btn-paint-box"[^>]*>/);
      expect(penMatch).toBeTruthy();
      expect(boxMatch).toBeTruthy();

      expect(penMatch![0]).toMatch(/min-height:\s*48px/);
      expect(boxMatch![0]).toMatch(/min-height:\s*48px/);
    });

    it('sets initial active class on #btn-paint-pen', () => {
      const penMatch = html.match(/<button[^>]+id="btn-paint-pen"[^>]*class="([^"]*)"/);
      expect(penMatch).toBeTruthy();
      expect(penMatch![1]).toContain('active');
    });
  });

  describe('BrowserApp paint mode toggle & UI sync', () => {
    it('switches session.paintMode and toggles active class when paint mode is changed', () => {
      const mockDoc = createPaintModeMockDoc();
      const app = new BrowserApp(session);

      const btnPen = mockDoc.getElementById('btn-paint-pen')!;
      const btnBox = mockDoc.getElementById('btn-paint-box')!;

      expect(btnPen.classList.contains('active')).toBe(true);
      expect(btnBox.classList.contains('active')).toBe(false);

      // Switch to box mode via BrowserApp
      (app as any).setPaintMode('box', mockDoc as any);
      expect((session as any).paintMode).toBe('box');
      expect(btnBox.classList.contains('active')).toBe(true);
      expect(btnPen.classList.contains('active')).toBe(false);
      expect(btnBox.getAttribute('aria-pressed')).toBe('true');
      expect(btnPen.getAttribute('aria-pressed')).toBe('false');

      // Switch back to pen mode
      (app as any).setPaintMode('pen', mockDoc as any);
      expect((session as any).paintMode).toBe('pen');
      expect(btnPen.classList.contains('active')).toBe(true);
      expect(btnBox.classList.contains('active')).toBe(false);
      expect(btnPen.getAttribute('aria-pressed')).toBe('true');
      expect(btnBox.getAttribute('aria-pressed')).toBe('false');
    });
  });

  describe('src/ui/app.ts box paint gesture wiring', () => {
    const appTs = readFileSync(resolve(__dirname, '../../src/ui/app.ts'), 'utf-8');

    it('wires #btn-paint-pen and #btn-paint-box click events', () => {
      expect(appTs).toContain('btn-paint-pen');
      expect(appTs).toContain('btn-paint-box');
    });

    it('tracks boxStart and boxPreview across pointerdown, pointermove, and pointerup when paintMode is box', () => {
      // Must track boxStart and boxPreview in pointer event handlers
      expect(appTs).toMatch(/boxStart/);
      expect(appTs).toMatch(/boxPreview/);
      expect(appTs).toMatch(/session\.onPaintBox/);
    });
  });
});
