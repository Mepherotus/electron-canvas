/**
 * @module tests/ui/worldSettingsDom.test.ts — Static DOM contract checks for `#dialog-world-settings` in `index.html`.
 * @scope Verifies `#dialog-world-settings` numeric `<input>` controls, the `#setting-dx` commensurable `<select>` control (`0.5`, `0.25`, `0.2`, `0.1`), 48 px touch-target CSS rules, live stability banner ids, and educational setting cards.
 * @anti-scope Does not mount a live browser DOM or run GPU simulations.
 * @invariants
 * - WHEN `index.html` defines `#dialog-world-settings`, THE dialog SHALL expose `#setting-fermi` defaulting to `0.6` (`DEFAULT_FERMI_PRESSURE`) and `#setting-dx` as a `<select>` with commensurable options `0.5` (selected), `0.25`, `0.2`, and `0.1` and no `"Safe: 0.35 – 0.70"` badge.
 * - WHEN dialog controls are styled in `index.html`, THE stylesheet SHALL enforce 48 px touch targets on both `input[type="number"]` and `.setting-input-wrapper select`.
 * @see ../../index.html
 * @see ../../docs/UI-UX-SPEC.md
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { populateWhyWorldDialog } from '../../src/ui/modals.js';
import { MODEL_BOUNDARY_SUMMARY, PIC_SCALING_ROWS, UI_STRINGS } from '../../src/ui/strings.js';

describe('World Settings Dialog DOM Structure (Task 3)', () => {
  const htmlPath = resolve(__dirname, '../../index.html');
  const html = readFileSync(htmlPath, 'utf-8');

  it('contains the #dialog-world-settings element', () => {
    expect(html).toContain('id="dialog-world-settings"');
  });

  const dialogMatch = html.match(/<dialog[^>]*id="dialog-world-settings"[^>]*>([\s\S]*?)<\/dialog>/i);
  const dialogHtml = dialogMatch ? dialogMatch[1] : '';

  interface ExpectedInput {
    id: string;
    type: string;
    min: string;
    max: string;
    step?: string;
    value: string;
    labelSubstring: string;
  }

  const expectedInputs: ExpectedInput[] = [
    {
      id: 'setting-c',
      type: 'number',
      min: '1',
      max: '20',
      value: '5',
      labelSubstring: 'Light Speed',
    },
    {
      id: 'setting-heat',
      type: 'number',
      min: '0',
      max: '0.5',
      step: '0.01',
      value: '0.1',
      labelSubstring: 'Heat Exchange',
    },
    {
      id: 'setting-fermi',
      type: 'number',
      min: '0',
      max: '2.0',
      step: '0.05',
      value: '0.6',
      labelSubstring: 'Fermi',
    },
    {
      id: 'setting-dt',
      type: 'number',
      min: '0.005',
      max: '0.05',
      step: '0.005',
      value: '0.025',
      labelSubstring: 'dt',
    },
    {
      id: 'setting-repulsion',
      type: 'number',
      min: '0.1',
      max: '10',
      step: '0.05',
      value: '0.45',
      labelSubstring: 'Repulsion',
    },
  ];

  for (const exp of expectedInputs) {
    it(`contains input #${exp.id} with expected type, min, max, step, and value in #dialog-world-settings`, () => {
      expect(dialogHtml, `#dialog-world-settings missing in HTML`).toBeTruthy();

      // Find the input tag matching id
      const inputRegex = new RegExp(`<input[^>]*id=["']${exp.id}["'][^>]*>`, 'i');
      const inputMatch = dialogHtml.match(inputRegex);
      expect(inputMatch, `Input element #${exp.id} not found in #dialog-world-settings`).not.toBeNull();
      const inputTag = inputMatch![0];

      // Type check
      expect(inputTag).toMatch(new RegExp(`type=["']${exp.type}["']`, 'i'));

      // Min check
      expect(inputTag).toMatch(new RegExp(`min=["']${exp.min}["']`, 'i'));

      // Max check
      expect(inputTag).toMatch(new RegExp(`max=["']${exp.max}["']`, 'i'));

      // Step check (if specified)
      if (exp.step) {
        expect(inputTag).toMatch(new RegExp(`step=["']${exp.step}["']`, 'i'));
      }

      // Default value check
      expect(inputTag).toMatch(new RegExp(`value=["']${exp.value}["']`, 'i'));

      // Corresponding label check
      const labelRegex = new RegExp(`<label[^>]*for=["']${exp.id}["'][^>]*>([\\s\\S]*?)<\\/label>`, 'i');
      const labelMatch = dialogHtml.match(labelRegex);
      expect(labelMatch, `Label for #${exp.id} not found in #dialog-world-settings`).not.toBeNull();
      expect(labelMatch![1]).toContain(exp.labelSubstring);
    });
  }

  it('contains select #setting-dx with commensurable options (0.5 selected, 0.25, 0.2, 0.1) and no legacy 0.35–0.70 badge', () => {
    const selectMatch = dialogHtml.match(/<select[^>]*id=["']setting-dx["'][^>]*>([\s\S]*?)<\/select>/i);
    expect(selectMatch, 'Select element #setting-dx not found in #dialog-world-settings').not.toBeNull();
    const selectInner = selectMatch![1];
    expect(selectInner).toMatch(/<option[^>]*value=["']0\.5["'][^>]*selected/i);
    for (const val of ['0.5', '0.25', '0.2', '0.1']) {
      expect(selectInner).toMatch(new RegExp(`<option[^>]*value=["']${val.replace('.', '\\.')}["']`, 'i'));
    }
    const labelMatch = dialogHtml.match(/<label[^>]*for=["']setting-dx["'][^>]*>([\s\S]*?)<\/label>/i);
    expect(labelMatch, 'Label for #setting-dx not found in #dialog-world-settings').not.toBeNull();
    expect(labelMatch![1]).toContain('dx');
    expect(dialogHtml).not.toContain('0.35 – 0.70');
  });

  it('contains the apply button #btn-apply-world-settings', () => {
    expect(dialogHtml).toMatch(/<button[^>]*id=["']btn-apply-world-settings["']/i);
  });

  it('maintains touch target footprint (min 48px height) for dialog controls', () => {
    // Check that CSS contains styling enforcing min-height for dialog input controls (AGENTS.md §3)
    const hasDialogInputMinHeight =
      html.includes('dialog input') ||
      html.includes('var(--touch-min)') ||
      html.includes('min-height: 48px');
    expect(hasDialogInputMinHeight).toBe(true);

    // Check that button and setting-input-wrapper select have min touch target sizing
    expect(html).toContain('.setting-input-wrapper select');
    expect(html).toMatch(/button[^{]*\{[^}]*min-height:\s*var\(--touch-min\)/);
  });

  describe('World Settings Educational Cards Structure', () => {
    const settingKeys = [
      { id: 'setting-c', key: 'c', formula: 'c · Δt · √2 / Δx' },
      { id: 'setting-heat', key: 'heatExchangeRate', formula: 'γ' },
      { id: 'setting-fermi', key: 'fermiPressure', formula: 'K_deg' },
      { id: 'setting-dx', key: 'dx', formula: 'λ_D' },
      { id: 'setting-dt', key: 'dt', formula: 'ω_p' },
      { id: 'setting-repulsion', key: 'coreRepulsion', formula: 'k_core' },
    ];

    it('contains the live stability status banner and metric elements in #dialog-world-settings', () => {
      expect(dialogHtml).toContain('id="world-settings-live-status"');
      expect(dialogHtml).toContain('id="metric-courant"');
      expect(dialogHtml).toContain('id="metric-debye"');
      expect(dialogHtml).toContain('id="metric-plasma"');
      expect(dialogHtml).toContain('id="metric-cfl"');
    });

    for (const s of settingKeys) {
      it(`renders educational card with description, effects, and stability formula for ${s.key}`, () => {
        // Find setting card container
        const cardRegex = new RegExp(
          `<article[^>]*class=["'][^"']*world-setting-card[^"']*["'][^>]*data-setting=["']${s.key}["'][\\s\\S]*?<\\/article>`,
          'i'
        );
        const cardMatch = dialogHtml.match(cardRegex);
        expect(cardMatch, `Card for ${s.key} not found in #dialog-world-settings`).not.toBeNull();
        const card = cardMatch![0];

        // Assert input and label inside this card
        expect(card).toContain(`id="${s.id}"`);
        expect(card).toContain(`for="${s.id}"`);

        // Assert description paragraph
        expect(card).toMatch(/<p[^>]*class=["'][^"']*setting-description[^"']*["']>[^<]{15,}<\/p>/i);

        // Assert increase and decrease effect items
        expect(card).toMatch(/class=["'][^"']*effect-item effect-increase[^"']*["']/i);
        expect(card).toMatch(/class=["'][^"']*effect-item effect-decrease[^"']*["']/i);

        // Assert stability badge and formula
        expect(card).toMatch(/class=["'][^"']*setting-stability[^"']*["']/i);
        expect(card).toMatch(/class=["'][^"']*stability-badge[^"']*["']/i);
        expect(card).toContain(s.formula);
        expect(card).toMatch(/class=["'][^"']*stability-warning[^"']*["']/i);
      });
    }

    it('contains responsive card styles and touch target sizing for world settings cards', () => {
      expect(html).toContain('.world-settings-scroll-container');
      expect(html).toContain('.world-setting-card');
      expect(html).toContain('.setting-input-wrapper');
    });
  });

  describe('populateWhyWorldDialog DOM safety and idempotency', () => {
    interface FakeEl {
      tag: string;
      className: string;
      textContent: string;
      attrs: Record<string, string>;
      children: FakeEl[];
      readonly firstChild: FakeEl | null;
      innerHTML: string;
      setAttribute: (name: string, value: string) => void;
      appendChild: (child: FakeEl) => FakeEl;
      removeChild: (child: FakeEl) => FakeEl;
      replaceChildren: () => void;
    }

    function createFakeDoc(containerIds: string[]) {
      let innerHtmlWrites = 0;
      const makeEl = (tag: string): FakeEl => {
        const el: FakeEl = {
          tag,
          className: '',
          textContent: '',
          attrs: {},
          children: [],
          get firstChild() {
            return el.children[0] ?? null;
          },
          get innerHTML() {
            return '';
          },
          set innerHTML(_v: string) {
            innerHtmlWrites++;
          },
          setAttribute(name, value) {
            el.attrs[name] = value;
          },
          appendChild(child) {
            el.children.push(child);
            return child;
          },
          removeChild(child) {
            const idx = el.children.indexOf(child);
            if (idx >= 0) el.children.splice(idx, 1);
            return child;
          },
          replaceChildren() {
            el.children.length = 0;
          },
        };
        return el;
      };
      const map = new Map<string, FakeEl>();
      for (const id of containerIds) {
        map.set(id, makeEl(id === 'pic-scaling-body' ? 'tbody' : 'div'));
      }
      return {
        map,
        getInnerHtmlWrites: () => innerHtmlWrites,
        doc: {
          getElementById: (id: string) => map.get(id) ?? null,
          createElement: (tag: string) => makeEl(tag),
        },
      };
    }

    it('renders all 6 liberties, 13 scaling rows, and 4 + 9 boundary items via createElement/textContent with zero innerHTML writes and idempotent re-runs', () => {
      const fixture = createFakeDoc([
        'liberties-list',
        'pic-scaling-body',
        'model-boundary-lists',
      ]);

      populateWhyWorldDialog(fixture.doc);
      populateWhyWorldDialog(fixture.doc);

      expect(fixture.getInnerHtmlWrites()).toBe(0);

      const liberties = fixture.map.get('liberties-list')!;
      expect(liberties.children).toHaveLength(UI_STRINGS.liberties.length);
      expect(liberties.children).toHaveLength(6);

      const scalingBody = fixture.map.get('pic-scaling-body')!;
      expect(scalingBody.children).toHaveLength(PIC_SCALING_ROWS.length);
      expect(scalingBody.children).toHaveLength(13);

      const boundary = fixture.map.get('model-boundary-lists')!;
      expect(boundary.children).toHaveLength(2);
      expect(boundary.children[0].attrs['data-boundary-group']).toBe('directly-integrated');
      expect(boundary.children[0].children[1].children).toHaveLength(
        MODEL_BOUNDARY_SUMMARY.directlyIntegrated.length,
      );
      expect(boundary.children[0].children[1].children).toHaveLength(4);
      expect(boundary.children[1].attrs['data-boundary-group']).toBe('mesoscopic-closures');
      expect(boundary.children[1].children[1].children).toHaveLength(
        MODEL_BOUNDARY_SUMMARY.mesoscopicClosures.length,
      );
      expect(boundary.children[1].children[1].children).toHaveLength(9);
    });

    it('safely skips any null container in minimal mock documents', () => {
      const onlyScaling = createFakeDoc(['pic-scaling-body']);
      expect(() => populateWhyWorldDialog(onlyScaling.doc)).not.toThrow();
      expect(onlyScaling.map.get('pic-scaling-body')!.children).toHaveLength(13);
      expect(onlyScaling.getInnerHtmlWrites()).toBe(0);

      const empty = createFakeDoc([]);
      expect(() => populateWhyWorldDialog(empty.doc)).not.toThrow();
      expect(empty.getInnerHtmlWrites()).toBe(0);
    });
  });
});

