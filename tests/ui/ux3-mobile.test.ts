/**
 * @module tests/ui/ux3-mobile.test.ts — Behavioral tests for Phase UX-3 mobile/tablet responsive seams (`resolveResponsiveTier`, `clampCanvasDevicePixelRatio`, `syncMobileTabBar`, `toggleMobileSheet`, `toggleMobileOverflowMenu`, `syncMobileStepBar`, `syncMobileGuideSheet`, `applyMobileDefaultScopeCollapse`, `toggleTabletDrawer`, and mobile `syncPredictionPlacement`).
 * @scope Covers 3-tier breakpoint classification, 2.0x canvas DPR clamp, 5-tab mobile tab bar with empty-brush-only Brushes hiding, 60vh bottom-sheet toggle/dismissal and section filtering, overflow-menu toggle mutual exclusion, phone/stepless/1-step/guided mobile step bar, escaped/sanitized mobile guide sheet callouts, phone-default scope collapse guard, tablet slide-over drawer toggling, and mobile prediction slot reparenting.
 * @anti-scope Must never call `readFile`/`readFileSync`, launch a browser, or allocate Dawn GPU state.
 * @invariants
 * - THE UX-3 mobile tests SHALL verify `resolveResponsiveTier` classifies `<= 768` as `'phone'`, `769..1279` as `'tablet'`, and `>= 1280` as `'desktop'`, and `clampCanvasDevicePixelRatio` clamps to `[0.5, 2.0]`.
 * - THE UX-3 mobile tests SHALL verify `syncMobileTabBar` hides `#tab-brushes` only on empty-brush Student Mode lessons (L02), keeps it on brush-enabled lessons and Teacher Mode, and sets `#mobile-probes-locked-note.hidden = session.allowProbes()`.
 * - THE UX-3 mobile tests SHALL verify `toggleMobileSheet` toggles bottom sheets with `data-mobile-section`, active/aria-expanded state, scrim visibility, and mutual exclusion with `toggleMobileOverflowMenu`.
 * - THE UX-3 mobile tests SHALL verify `syncMobileStepBar`, `syncMobileGuideSheet`, `applyMobileDefaultScopeCollapse`, `toggleTabletDrawer`, and mobile `syncPredictionPlacement` edge cases.
 * @see ../../src/ui/app.ts
 */
import { describe, it, expect } from 'vitest';
import {
  SimulationSession,
  MOBILE_BREAKPOINT_PX,
  TABLET_MAX_PX,
  resolveResponsiveTier,
  clampCanvasDevicePixelRatio,
  syncMobileTabBar,
  toggleMobileSheet,
  toggleMobileOverflowMenu,
  syncMobileStepBar,
  syncMobileGuideSheet,
  applyMobileDefaultScopeCollapse,
  toggleTabletDrawer,
  syncPredictionPlacement,
} from '../../src/ui/app.js';

class FakeClassList {
  private tokens = new Set<string>();
  add(token: string): void {
    this.tokens.add(token);
  }
  remove(token: string): void {
    this.tokens.delete(token);
  }
  toggle(token: string, force?: boolean): boolean {
    if (force === undefined) {
      if (this.tokens.has(token)) {
        this.tokens.delete(token);
        return false;
      }
      this.tokens.add(token);
      return true;
    }
    if (force) this.tokens.add(token);
    else this.tokens.delete(token);
    return force;
  }
  contains(token: string): boolean {
    return this.tokens.has(token);
  }
}

class FakeElement {
  id: string;
  hidden = false;
  disabled = false;
  textContent: string | null = '';
  innerHTML = '';
  value = '';
  classList = new FakeClassList();
  attributes = new Map<string, string>();
  dataset: Record<string, string | undefined> = {};
  style: { display?: string } = {};
  parentElement: FakeElement | null = null;
  children: FakeElement[] = [];

  constructor(id: string) {
    this.id = id;
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
    if (name === 'data-mobile-section') {
      this.dataset.mobileSection = value;
    }
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  appendChild(child: FakeElement): FakeElement {
    if (child.parentElement) {
      child.parentElement.children = child.parentElement.children.filter((c) => c !== child);
    }
    this.children.push(child);
    child.parentElement = this;
    return child;
  }
}

function createFakeDoc(ids: string[]) {
  const elements = new Map<string, FakeElement>();
  for (const id of ids) elements.set(id, new FakeElement(id));
  const doc = {
    elements,
    getElementById(id: string) {
      return elements.get(id) ?? null;
    },
  };
  return doc;
}

describe('UX-3 responsive helpers: tier classification and DPR clamp (M1, M6)', () => {
  it('resolveResponsiveTier classifies phone/tablet/desktop breakpoints', () => {
    expect(MOBILE_BREAKPOINT_PX).toBe(768);
    expect(TABLET_MAX_PX).toBe(1279);
    expect(resolveResponsiveTier(390)).toBe('phone');
    expect(resolveResponsiveTier(390)).toBe('phone');
    expect(resolveResponsiveTier(768)).toBe('phone');
    expect(resolveResponsiveTier(769)).toBe('tablet');
    expect(resolveResponsiveTier(1024)).toBe('tablet');
    expect(resolveResponsiveTier(1279)).toBe('tablet');
    expect(resolveResponsiveTier(1280)).toBe('desktop');
    expect(resolveResponsiveTier(1920)).toBe('desktop');
  });

  it('clampCanvasDevicePixelRatio caps DPR at 2.0 and floors at 0.5', () => {
    expect(clampCanvasDevicePixelRatio(3.0)).toBe(2.0);
    expect(clampCanvasDevicePixelRatio(4.0)).toBe(2.0);
    expect(clampCanvasDevicePixelRatio(2.0)).toBe(2.0);
    expect(clampCanvasDevicePixelRatio(1.5)).toBe(1.5);
    expect(clampCanvasDevicePixelRatio(0.25)).toBe(0.5);
    expect(clampCanvasDevicePixelRatio(Number.NaN)).toBe(1.0);
    expect(clampCanvasDevicePixelRatio(Number.POSITIVE_INFINITY)).toBe(1.0);
    expect(clampCanvasDevicePixelRatio(-2)).toBe(1.0);
  });
});

describe('UX-3 mobile tab bar and locked-probe note (M2)', () => {
  const ids = [
    'tab-guide',
    'tab-params',
    'tab-layers',
    'tab-probes',
    'tab-brushes',
    'mobile-guide-sheet',
    'panel-brushes',
    'panel-params',
    'drawer-scrim',
    'mobile-overflow-menu',
    'btn-mobile-overflow',
    'mobile-probes-locked-note',
  ];

  it('hideBrushesTab is true only on L02 Student Mode; closes an active brushes sheet and restores in Teacher Mode', () => {
    const l02 = new SimulationSession('f2-field-before-flow');
    const doc = createFakeDoc(ids);
    doc.elements.get('tab-brushes')!.classList.add('active');
    doc.elements.get('panel-brushes')!.classList.add('mobile-open');
    doc.elements.get('drawer-scrim')!.hidden = false;
    const res = syncMobileTabBar(l02, doc);
    expect(res).toEqual({ hideBrushesTab: true });
    expect(doc.elements.get('tab-brushes')!.hidden).toBe(true);
    expect(doc.elements.get('panel-brushes')!.classList.contains('mobile-open')).toBe(false);
    expect(doc.elements.get('drawer-scrim')!.hidden).toBe(true);
    expect(doc.elements.get('mobile-probes-locked-note')!.hidden).toBe(false);

    for (const id of ['f4-capacitor', 'f8-pn-diode', 'f10-rc-lowpass']) {
      const session = new SimulationSession(id);
      const brushDoc = createFakeDoc(ids);
      const brushRes = syncMobileTabBar(session, brushDoc);
      expect(brushRes, id).toEqual({ hideBrushesTab: false });
      expect(brushDoc.elements.get('tab-brushes')!.hidden, id).toBe(false);
    }

    l02.setTeacherUnlock(true);
    const teacherDoc = createFakeDoc(ids);
    const teacherRes = syncMobileTabBar(l02, teacherDoc);
    expect(teacherRes).toEqual({ hideBrushesTab: false });
    expect(teacherDoc.elements.get('tab-brushes')!.hidden).toBe(false);
    expect(teacherDoc.elements.get('mobile-probes-locked-note')!.hidden).toBe(true);
  });
});

describe('UX-3 mobile bottom sheets and overflow menu (M3, M4)', () => {
  const ids = [
    'tab-guide',
    'tab-params',
    'tab-layers',
    'tab-probes',
    'tab-brushes',
    'mobile-guide-sheet',
    'panel-brushes',
    'panel-params',
    'drawer-scrim',
    'mobile-overflow-menu',
    'btn-mobile-overflow',
    'mobile-probes-locked-note',
  ];

  it('toggleMobileSheet opens layers with section/active/aria/scrim state and second invocation dismisses', () => {
    const doc = createFakeDoc(ids);
    doc.elements.get('mobile-overflow-menu')!.hidden = true;
    expect(toggleMobileSheet('layers', doc)).toBe('layers');
    const params = doc.elements.get('panel-params')!;
    expect(params.classList.contains('mobile-open')).toBe(true);
    expect(params.getAttribute('data-mobile-section')).toBe('layers');
    expect(doc.elements.get('tab-layers')!.classList.contains('active')).toBe(true);
    expect(doc.elements.get('tab-layers')!.getAttribute('aria-expanded')).toBe('true');
    expect(doc.elements.get('drawer-scrim')!.hidden).toBe(false);
    expect(doc.elements.get('mobile-guide-sheet')!.hidden).toBe(true);

    expect(toggleMobileSheet('layers', doc)).toBeNull();
    expect(params.classList.contains('mobile-open')).toBe(false);
    expect(doc.elements.get('tab-layers')!.classList.contains('active')).toBe(false);
    expect(doc.elements.get('tab-layers')!.getAttribute('aria-expanded')).toBe('false');
    expect(doc.elements.get('drawer-scrim')!.hidden).toBe(true);
  });

  it('supports guide, params, probes, and brushes sheets with section switching and mutual exclusion', () => {
    const doc = createFakeDoc(ids);
    doc.elements.get('mobile-overflow-menu')!.hidden = false;
    doc.elements.get('btn-mobile-overflow')!.setAttribute('aria-expanded', 'true');

    expect(toggleMobileSheet('guide', doc)).toBe('guide');
    const guide = doc.elements.get('mobile-guide-sheet')!;
    expect(guide.hidden).toBe(false);
    expect(guide.classList.contains('mobile-open')).toBe(true);
    // Opening a sheet closes the overflow menu.
    expect(doc.elements.get('mobile-overflow-menu')!.hidden).toBe(true);
    expect(doc.elements.get('btn-mobile-overflow')!.getAttribute('aria-expanded')).toBe('false');

    expect(toggleMobileSheet('params', doc)).toBe('params');
    expect(guide.hidden).toBe(true);
    expect(guide.classList.contains('mobile-open')).toBe(false);
    expect(doc.elements.get('panel-params')!.getAttribute('data-mobile-section')).toBe('params');

    expect(toggleMobileSheet('probes', doc)).toBe('probes');
    expect(doc.elements.get('panel-params')!.getAttribute('data-mobile-section')).toBe('probes');
    expect(doc.elements.get('tab-params')!.classList.contains('active')).toBe(false);
    expect(doc.elements.get('tab-probes')!.classList.contains('active')).toBe(true);

    expect(toggleMobileSheet('brushes', doc)).toBe('brushes');
    expect(doc.elements.get('panel-brushes')!.classList.contains('mobile-open')).toBe(true);
    expect(doc.elements.get('panel-params')!.classList.contains('mobile-open')).toBe(false);

    expect(toggleMobileSheet(null, doc)).toBeNull();
    expect(doc.elements.get('panel-brushes')!.classList.contains('mobile-open')).toBe(false);
    expect(doc.elements.get('drawer-scrim')!.hidden).toBe(true);
  });

  it('toggleMobileOverflowMenu toggles without force and closes any open mobile sheet when opened (M4)', () => {
    const doc = createFakeDoc(ids);
    const menu = doc.elements.get('mobile-overflow-menu')!;
    const btn = doc.elements.get('btn-mobile-overflow')!;
    menu.hidden = true;
    btn.setAttribute('aria-expanded', 'false');

    expect(toggleMobileOverflowMenu(undefined, doc)).toBe(true);
    expect(menu.hidden).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('true');

    expect(toggleMobileOverflowMenu(undefined, doc)).toBe(false);
    expect(menu.hidden).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');

    // Opening the overflow menu closes an open bottom sheet.
    doc.elements.get('panel-params')!.classList.add('mobile-open');
    doc.elements.get('tab-params')!.classList.add('active');
    doc.elements.get('drawer-scrim')!.hidden = false;
    expect(toggleMobileOverflowMenu(true, doc)).toBe(true);
    expect(doc.elements.get('panel-params')!.classList.contains('mobile-open')).toBe(false);
    expect(doc.elements.get('tab-params')!.classList.contains('active')).toBe(false);
    expect(doc.elements.get('drawer-scrim')!.hidden).toBe(true);

    expect(toggleMobileOverflowMenu(false, doc)).toBe(false);
    expect(menu.hidden).toBe(true);
  });
});

describe('UX-3 mobile step bar and guide sheet', () => {
  const ids = [
    'mobile-step-bar',
    'mobile-step-label',
    'btn-mobile-step-prev',
    'btn-mobile-step-next',
    'mobile-guide-title',
    'mobile-guide-body',
  ];

  it('syncMobileStepBar handles stepless, 1-step, and guided multi-step presets', () => {
    const stepless = new SimulationSession('f3-energy-through-field');
    const steplessDoc = createFakeDoc(ids);
    expect(syncMobileStepBar(stepless, steplessDoc)).toEqual({
      visible: false,
      label: '',
      activeIndex: -1,
      totalSteps: 0,
    });
    expect(steplessDoc.elements.get('mobile-step-bar')!.hidden).toBe(true);
    expect(steplessDoc.elements.get('mobile-step-label')!.textContent).toBe('');
    expect(steplessDoc.elements.get('btn-mobile-step-prev')!.disabled).toBe(true);
    expect(steplessDoc.elements.get('btn-mobile-step-next')!.disabled).toBe(true);

    const oneSteps = [{ id: 's', label: 'Only Step', callouts: [] }];
    const oneStep = {
      steps: oneSteps,
      activeStepIndex: 0,
      getEffectiveSteps() {
        return oneSteps;
      },
    } as unknown as SimulationSession;
    const oneDoc = createFakeDoc(ids);
    expect(syncMobileStepBar(oneStep, oneDoc)).toEqual({
      visible: false,
      label: '',
      activeIndex: 0,
      totalSteps: 1,
    });
    expect(oneDoc.elements.get('mobile-step-bar')!.hidden).toBe(true);
    expect(oneDoc.elements.get('btn-mobile-step-prev')!.disabled).toBe(true);
    expect(oneDoc.elements.get('btn-mobile-step-next')!.disabled).toBe(true);

    const guided = new SimulationSession('f2-field-before-flow');
    const guideDoc = createFakeDoc(ids);
    guided.activeStepIndex = 0;
    const first = syncMobileStepBar(guided, guideDoc);
    expect(first.visible).toBe(true);
    expect(first.activeIndex).toBe(0);
    expect(first.totalSteps).toBe(4);
    expect(first.label).toContain('1/4');
    expect(guideDoc.elements.get('btn-mobile-step-prev')!.disabled).toBe(true);
    expect(guideDoc.elements.get('btn-mobile-step-next')!.disabled).toBe(false);
    expect(guideDoc.elements.get('mobile-step-bar')!.hidden).toBe(false);

    guided.activeStepIndex = 1;
    const middle = syncMobileStepBar(guided, guideDoc);
    expect(middle.label).toContain('2/4');
    expect(guideDoc.elements.get('btn-mobile-step-prev')!.disabled).toBe(false);
    expect(guideDoc.elements.get('btn-mobile-step-next')!.disabled).toBe(false);

    guided.activeStepIndex = 3;
    const last = syncMobileStepBar(guided, guideDoc);
    expect(last.label).toContain('4/4');
    expect(guideDoc.elements.get('btn-mobile-step-prev')!.disabled).toBe(false);
    expect(guideDoc.elements.get('btn-mobile-step-next')!.disabled).toBe(true);
  });

  it('syncMobileGuideSheet escapes stepless guidance and sanitizes guided callout HTML', () => {
    const steplessDoc = createFakeDoc(ids);
    const steplessFake = {
      steps: [],
      activeStepIndex: 0,
      getEffectiveTitle: () => 'Field Guide',
      getEffectiveGuidance: () => 'Compare V<Vth & 5>3',
      getEffectiveSteps: () => [],
    } as unknown as SimulationSession;
    syncMobileGuideSheet(steplessFake, steplessDoc);
    expect(steplessDoc.elements.get('mobile-guide-title')!.textContent).toBe('Field Guide');
    const steplessHtml = steplessDoc.elements.get('mobile-guide-body')!.innerHTML;
    expect(steplessHtml).toContain('V&lt;Vth &amp; 5&gt;3');
    expect(steplessHtml).not.toContain('V<Vth');
    expect(steplessDoc.elements.get('mobile-guide-body')!.innerHTML).toContain(
      '<div class="mobile-guide-callout"><p>',
    );

    const callouts = [
      { id: 'c1', title: 'Safe <Title>', bodyHtml: 'Hello <b>bold</b><script>alert(1)</script><img src=x onerror=alert(2)>' },
      { id: 'c2', title: '', bodyHtml: '' },
    ];
    const guidedFake = {
      steps: [{ id: 's1', callouts }],
      activeStepIndex: 0,
      getEffectiveTitle: () => 'Guided Title',
      getEffectiveGuidance: () => 'Plain <guidance> & text',
      getEffectiveSteps: () => [{ id: 's1', callouts }],
    } as unknown as SimulationSession;
    const guidedDoc = createFakeDoc(ids);
    syncMobileGuideSheet(guidedFake, guidedDoc);
    expect(guidedDoc.elements.get('mobile-guide-title')!.textContent).toBe('Guided Title');
    const guidedHtml = guidedDoc.elements.get('mobile-guide-body')!.innerHTML;
    expect(guidedHtml).toContain('<h4>Safe &lt;Title&gt;</h4>');
    expect(guidedHtml).toContain('Hello <b>bold</b>');
    expect(guidedHtml).not.toContain('<script');
    expect(guidedHtml).not.toContain('<img');
    expect(guidedHtml).toContain('<h4>Step Guide</h4>');
    expect(guidedHtml).toContain('Plain &lt;guidance&gt; &amp; text');
    expect(guidedHtml.match(/mobile-guide-callout/g)?.length).toBe(2);
  });
});

describe('UX-3 scope-dock default collapse and tablet drawer toggles (M5)', () => {
  const ids = [
    'scope-dock',
    'btn-toggle-scope',
    'panel-brushes',
    'panel-params',
    'btn-toggle-left-sidebar',
    'btn-toggle-right-sidebar',
    'drawer-scrim',
    'mobile-overflow-menu',
    'btn-mobile-overflow',
  ];

  it('applyMobileDefaultScopeCollapse collapses phones, un-collapses desktop/tablet, and respects userToggled', () => {
    const doc = createFakeDoc(ids);
    const dock = doc.elements.get('scope-dock')!;
    const btn = doc.elements.get('btn-toggle-scope')!;
    expect(applyMobileDefaultScopeCollapse(390, doc, false)).toBe(true);
    expect(dock.classList.contains('collapsed')).toBe(true);
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(btn.getAttribute('aria-label')).toBe('Expand oscilloscope');
    expect(btn.textContent).toBe('+');

    expect(applyMobileDefaultScopeCollapse(1920, doc, false)).toBe(false);
    expect(dock.classList.contains('collapsed')).toBe(false);
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-label')).toBe('Minimize oscilloscope');
    expect(btn.textContent).toBe('−');

    applyMobileDefaultScopeCollapse(390, doc, false);
    expect(dock.classList.contains('collapsed')).toBe(true);
    expect(applyMobileDefaultScopeCollapse(390, doc, true)).toBe(true);
    expect(dock.classList.contains('collapsed')).toBe(true);
    expect(applyMobileDefaultScopeCollapse(1024, doc, true)).toBe(false);
    expect(dock.classList.contains('collapsed')).toBe(true);
  });

  it('toggleTabletDrawer opens left/right drawers with scrim, closes the opposite and overflow menu, and closes on null', () => {
    const doc = createFakeDoc(ids);
    const menu = doc.elements.get('mobile-overflow-menu')!;
    const left = doc.elements.get('panel-brushes')!;
    const right = doc.elements.get('panel-params')!;
    const scrim = doc.elements.get('drawer-scrim')!;
    menu.hidden = false;

    expect(toggleTabletDrawer('left', doc)).toBe('left');
    expect(left.classList.contains('tablet-open')).toBe(true);
    expect(right.classList.contains('tablet-open')).toBe(false);
    expect(doc.elements.get('btn-toggle-left-sidebar')!.getAttribute('aria-expanded')).toBe('true');
    expect(doc.elements.get('btn-toggle-right-sidebar')!.getAttribute('aria-expanded')).toBe('false');
    expect(menu.hidden).toBe(true);
    expect(scrim.hidden).toBe(false);

    expect(toggleTabletDrawer('right', doc)).toBe('right');
    expect(left.classList.contains('tablet-open')).toBe(false);
    expect(right.classList.contains('tablet-open')).toBe(true);
    expect(doc.elements.get('btn-toggle-left-sidebar')!.getAttribute('aria-expanded')).toBe('false');
    expect(doc.elements.get('btn-toggle-right-sidebar')!.getAttribute('aria-expanded')).toBe('true');
    expect(scrim.hidden).toBe(false);

    expect(toggleTabletDrawer('right', doc)).toBeNull();
    expect(right.classList.contains('tablet-open')).toBe(false);
    expect(scrim.hidden).toBe(true);

    expect(toggleTabletDrawer('left', doc)).toBe('left');
    expect(toggleTabletDrawer(null, doc)).toBeNull();
    expect(left.classList.contains('tablet-open')).toBe(false);
    expect(scrim.hidden).toBe(true);
  });
});

describe('UX-3 mobile prediction placement', () => {
  it('reparents #prediction-card into #mobile-guide-prediction-slot on mobile and restores desktop slots', () => {
    const predictionCard = new FakeElement('prediction-card');
    const missionSlot = new FakeElement('lesson-mission-prediction-slot');
    const mobileSlot = new FakeElement('mobile-guide-prediction-slot');
    const guidanceBody = new FakeElement('guidance-body');
    guidanceBody.appendChild(predictionCard);
    const titleEl = new FakeElement('lesson-mission-title');
    const textEl = new FakeElement('lesson-mission-text');
    const dismissBtn = new FakeElement('lesson-mission-dismiss-pred');
    const elements = new Map<string, FakeElement>([
      ['prediction-card', predictionCard],
      ['lesson-mission-prediction-slot', missionSlot],
      ['mobile-guide-prediction-slot', mobileSlot],
      ['guidance-body', guidanceBody],
      ['lesson-mission-title', titleEl],
      ['lesson-mission-text', textEl],
      ['lesson-mission-dismiss-pred', dismissBtn],
    ]);
    const doc = {
      getElementById(id: string) {
        return elements.get(id) ?? null;
      },
    };
    const session = new SimulationSession('f4-capacitor');
    session.activeStepIndex = 0;

    expect(syncPredictionPlacement(session, doc, false, true)).toEqual({
      visible: true,
      inMissionSlot: true,
    });
    expect(predictionCard.parentElement).toBe(mobileSlot);
    expect(mobileSlot.children).toEqual([predictionCard]);
    expect(missionSlot.children).toEqual([]);
    expect(guidanceBody.children).toEqual([]);
    expect(predictionCard.hidden).toBe(false);

    // Desktop/tablet restores the mission slot in guided Student Mode.
    expect(syncPredictionPlacement(session, doc, false, false)).toEqual({
      visible: true,
      inMissionSlot: true,
    });
    expect(predictionCard.parentElement).toBe(missionSlot);
    expect(mobileSlot.children).toEqual([]);

    // Teacher Mode restores the guidance body even when isMobileViewport is true.
    session.setTeacherUnlock(true);
    expect(syncPredictionPlacement(session, doc, false, true)).toEqual({
      visible: false,
      inMissionSlot: false,
    });
    expect(predictionCard.parentElement).toBe(mobileSlot);
    session.activeStepIndex = 3;
    syncPredictionPlacement(session, doc, false, false);
    expect(predictionCard.parentElement).toBe(guidanceBody);
  });
});
