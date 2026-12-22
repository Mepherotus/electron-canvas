/**
 * @module tests/ui/ux1-desktop.test.ts — Behavioral tests for Phase UX-1 desktop UI seams (`syncGuidedDesktopChrome`, `syncDockTabControls`, `syncPredictionPlacement`, `markAppReady`, `hideBootLoadingOverlay`, `stripGpuHoverPlaceholder`, and `BrowserApp.updateHoverStatusBar`).
 * @scope Covers guided Student Mode left-chrome visibility, scope-the-band control hiding, single `#prediction-card` placement and Step-1 dismissal lifecycle, app-ready boot overlay hiding, GPU hover placeholder stripping, and `BrowserApp.updateHoverStatusBar` with a mock GPU engine.
 * @anti-scope Must never call `readFile`/`readFileSync` on `src/ui/app.ts`, launch a browser, or allocate Dawn GPU state.
 * @invariants
 * - THE UX-1 desktop tests SHALL verify guided Student Mode hides Grid Size and Clear Canvas and shows `#lesson-mission-card`, hides `#card-brushes` only on empty-brush L02, and restores chrome in Teacher Mode or `sandbox-editor`.
 * - THE UX-1 desktop tests SHALL verify `syncPredictionPlacement` reparents one `#prediction-card` subtree between `#lesson-mission-prediction-slot` and `#guidance-body`, honors Step-1 dismissal, and leaves `steps[3].showPrediction` unmutated.
 * - THE UX-1 desktop tests SHALL verify `markAppReady`/`hideBootLoadingOverlay` set `dataset.appReady = '1'` and hide `#boot-loading-overlay`, and `stripGpuHoverPlaceholder`/`BrowserApp.updateHoverStatusBar` remove the GPU placeholder in GPU mode only.
 * @see ../../src/ui/app.ts
 */
import { describe, it, expect } from 'vitest';
import {
  BrowserApp,
  SimulationSession,
  syncGuidedDesktopChrome,
  syncDockTabControls,
  syncPredictionPlacement,
  markAppReady,
  stripGpuHoverPlaceholder,
  hideBootLoadingOverlay,
  shouldShowPredictionCard,
} from '../../src/ui/app.js';
import { createFakeGpuEngine } from './helpers/fakeGpuEngine.js';

function createHiddenDoc(ids: string[]) {
  const elements = new Map<string, { hidden: boolean }>();
  for (const id of ids) {
    elements.set(id, { hidden: false });
  }
  return {
    elements,
    getElementById(id: string) {
      return elements.get(id) ?? null;
    },
  };
}

describe('UX-1 desktop chrome helpers', () => {
  it('syncGuidedDesktopChrome toggles guided mission card, Grid Size, Clear Canvas, and Brush Palette', () => {
    const ids = [
      'lesson-mission-card',
      'card-grid-size',
      'btn-clear-canvas',
      'card-brushes',
    ];
    const l02 = new SimulationSession('f2-field-before-flow');
    const l02Doc = createHiddenDoc(ids);
    l02Doc.elements.get('lesson-mission-card')!.hidden = true;
    const l02Res = syncGuidedDesktopChrome(l02, l02Doc);
    expect(l02Res).toEqual({ isGuidedStudent: true, hideBrushesCard: true });
    expect(l02Doc.elements.get('lesson-mission-card')!.hidden).toBe(false);
    expect(l02Doc.elements.get('card-grid-size')!.hidden).toBe(true);
    expect(l02Doc.elements.get('btn-clear-canvas')!.hidden).toBe(true);
    expect(l02Doc.elements.get('card-brushes')!.hidden).toBe(true);

    for (const id of ['f4-capacitor', 'f8-pn-diode']) {
      const session = new SimulationSession(id);
      const doc = createHiddenDoc(ids);
      doc.elements.get('card-brushes')!.hidden = true;
      const res = syncGuidedDesktopChrome(session, doc);
      expect(res, id).toEqual({ isGuidedStudent: true, hideBrushesCard: false });
      expect(doc.elements.get('lesson-mission-card')!.hidden, id).toBe(false);
      expect(doc.elements.get('card-grid-size')!.hidden, id).toBe(true);
      expect(doc.elements.get('btn-clear-canvas')!.hidden, id).toBe(true);
      expect(doc.elements.get('card-brushes')!.hidden, id).toBe(false);
    }

    l02.setTeacherUnlock(true);
    const teacherDoc = createHiddenDoc(ids);
    const teacherRes = syncGuidedDesktopChrome(l02, teacherDoc);
    expect(teacherRes).toEqual({ isGuidedStudent: false, hideBrushesCard: false });
    expect(teacherDoc.elements.get('lesson-mission-card')!.hidden).toBe(true);
    expect(teacherDoc.elements.get('card-grid-size')!.hidden).toBe(false);
    expect(teacherDoc.elements.get('btn-clear-canvas')!.hidden).toBe(false);
    expect(teacherDoc.elements.get('card-brushes')!.hidden).toBe(false);

    const sandbox = new SimulationSession('sandbox-editor');
    const sandboxDoc = createHiddenDoc(ids);
    const sandboxRes = syncGuidedDesktopChrome(sandbox, sandboxDoc);
    expect(sandboxRes).toEqual({ isGuidedStudent: false, hideBrushesCard: false });
    expect(sandboxDoc.elements.get('lesson-mission-card')!.hidden).toBe(true);
    expect(sandboxDoc.elements.get('card-grid-size')!.hidden).toBe(false);
    expect(sandboxDoc.elements.get('btn-clear-canvas')!.hidden).toBe(false);
    expect(sandboxDoc.elements.get('card-brushes')!.hidden).toBe(false);
  });

  it('syncDockTabControls hides all scope-only controls on the Band tab and restores them on Scope', () => {
    const ids = [
      'btn-scope-yt',
      'btn-scope-xy',
      'btn-scope-ghost',
      'scope-avg-select',
      'scope-timediv-select',
    ];
    const elements = new Map<string, { hidden: boolean }>();
    for (const id of ids) elements.set(id, { hidden: false });
    const labels = [{ hidden: false }, { hidden: false }];
    let queried = '';
    const doc = {
      getElementById(id: string) {
        return elements.get(id) ?? null;
      },
      querySelectorAll(selector: string) {
        queried = selector;
        return labels;
      },
    };
    const session = new SimulationSession('f2-field-before-flow');
    expect(syncDockTabControls(session, doc)).toBe(false);
    expect(queried).toBe('#scope-controls .scope-ctrl-label');
    for (const id of ids) expect(elements.get(id)!.hidden, id).toBe(false);
    for (const label of labels) expect(label.hidden).toBe(false);

    session.activeDockTab = 'band';
    expect(syncDockTabControls(session, doc)).toBe(true);
    for (const id of ids) expect(elements.get(id)!.hidden, id).toBe(true);
    for (const label of labels) expect(label.hidden).toBe(true);

    session.activeDockTab = 'scope';
    expect(syncDockTabControls(session, doc)).toBe(false);
    for (const id of ids) expect(elements.get(id)!.hidden, id).toBe(false);
    for (const label of labels) expect(label.hidden).toBe(false);
  });

  it('syncPredictionPlacement keeps one #prediction-card, reparents it, and tracks Step-1 dismissal without mutating showPrediction', () => {
    class PredictionElement {
      id: string;
      hidden = false;
      style = { display: 'none' };
      textContent = '';
      parentElement: PredictionElement | null = null;
      children: PredictionElement[] = [];
      constructor(id: string) {
        this.id = id;
      }
      appendChild(child: PredictionElement): PredictionElement {
        if (child.parentElement) {
          child.parentElement.children = child.parentElement.children.filter((c) => c !== child);
        }
        this.children.push(child);
        child.parentElement = this;
        return child;
      }
    }
    const predictionCard = new PredictionElement('prediction-card');
    const missionSlot = new PredictionElement('lesson-mission-prediction-slot');
    const guidanceBody = new PredictionElement('guidance-body');
    guidanceBody.appendChild(predictionCard);
    const titleEl = new PredictionElement('lesson-mission-title');
    const textEl = new PredictionElement('lesson-mission-text');
    const dismissBtn = new PredictionElement('lesson-mission-dismiss-pred');
    const elements = new Map<string, PredictionElement>([
      ['prediction-card', predictionCard],
      ['lesson-mission-prediction-slot', missionSlot],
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
    const res = syncPredictionPlacement(session, doc, false);
    expect(res).toEqual({ visible: true, inMissionSlot: true });
    expect(predictionCard.parentElement).toBe(missionSlot);
    expect(missionSlot.children).toEqual([predictionCard]);
    expect(guidanceBody.children).toEqual([]);
    expect(titleEl.textContent).toBe(session.getEffectiveTitle());
    expect(textEl.textContent).toBe(session.getEffectiveGuidance());
    expect(predictionCard.hidden).toBe(false);
    expect(predictionCard.style.display).toBe('');
    expect(dismissBtn.hidden).toBe(false);
    expect(elements.get('prediction-card')).toBe(predictionCard);

    // Selecting a prediction and playing never auto-hide the card.
    session.selectPrediction(0);
    session.play();
    expect(syncPredictionPlacement(session, doc, false).visible).toBe(true);

    // Dismissing Step 1 hides the card and dismiss button.
    const dismissed = syncPredictionPlacement(session, doc, true);
    expect(dismissed).toEqual({ visible: false, inMissionSlot: true });
    expect(predictionCard.hidden).toBe(true);
    expect(predictionCard.style.display).toBe('none');
    expect(dismissBtn.hidden).toBe(true);

    // Step 2 stays hidden even when not dismissed.
    session.activeStepIndex = 1;
    expect(syncPredictionPlacement(session, doc, false).visible).toBe(false);
    expect(dismissBtn.hidden).toBe(true);

    // Step 4 still shows its explicit prediction even after Step-1 dismissal.
    session.activeStepIndex = 3;
    const step4 = syncPredictionPlacement(session, doc, true);
    expect(step4.visible).toBe(true);
    expect(predictionCard.hidden).toBe(false);
    expect(dismissBtn.hidden).toBe(true);
    expect(session.steps[3].showPrediction).toBe(true);
    expect(shouldShowPredictionCard(session, true)).toBe(true);

    // Teacher Mode returns the card subtree to #guidance-body; explicit step prediction still shows.
    session.setTeacherUnlock(true);
    session.activeStepIndex = 0;
    const teacherStep0 = syncPredictionPlacement(session, doc, false);
    expect(teacherStep0).toEqual({ visible: false, inMissionSlot: false });
    expect(predictionCard.parentElement).toBe(guidanceBody);
    expect(guidanceBody.children).toEqual([predictionCard]);
    session.activeStepIndex = 3;
    expect(syncPredictionPlacement(session, doc, false).visible).toBe(true);
    expect(predictionCard.parentElement).toBe(guidanceBody);
    expect(dismissBtn.hidden).toBe(true);

    // Removing the prediction hides the card.
    session.setCustomLessonMetadata({ prediction: null });
    expect(syncPredictionPlacement(session, doc, false).visible).toBe(false);
    expect(predictionCard.hidden).toBe(true);
  });

  it('markAppReady and hideBootLoadingOverlay set appReady=1 and hide the boot overlay', () => {
    const boot = { hidden: false };
    const doc = {
      documentElement: { dataset: {} as Record<string, string | undefined> },
      getElementById(id: string) {
        if (id === 'boot-loading-overlay') return boot;
        return null;
      },
    };
    markAppReady(doc);
    expect(doc.documentElement.dataset.appReady).toBe('1');
    expect(boot.hidden).toBe(true);

    const overlay = { hidden: false };
    hideBootLoadingOverlay({
      getElementById(id: string) {
        return id === 'boot-loading-overlay' ? overlay : null;
      },
    });
    expect(overlay.hidden).toBe(true);
    expect(() => hideBootLoadingOverlay(null)).not.toThrow();
    expect(() =>
      hideBootLoadingOverlay({ getElementById: () => null }),
    ).not.toThrow();
  });

  it('stripGpuHoverPlaceholder and BrowserApp.updateHoverStatusBar strip only the GPU placeholder suffix', () => {
    const raw = 'Grid 70×40 · Cell (10, 10) · Metal · φ = — V · |E| = — V/cell';
    expect(stripGpuHoverPlaceholder(raw, true)).toBe(
      'Grid 70×40 · Cell (10, 10) · Metal',
    );
    expect(stripGpuHoverPlaceholder(raw, false)).toBe(raw);

    const session = new SimulationSession('f2-field-before-flow');
    const fake = createFakeGpuEngine();
    const app = new BrowserApp(session, fake.engine);
    const statusBar = { textContent: '' };
    const topGridBadge = { textContent: '' };
    const mockDoc = {
      getElementById(id: string) {
        if (id === 'status-bar') return statusBar;
        if (id === 'top-grid-badge') return topGridBadge;
        if (id === 'grid-badge-label') return { textContent: '' };
        return null;
      },
    };
    const idleText = app.updateHoverStatusBar(null, mockDoc as never);
    expect(idleText).not.toContain('φ = — V');
    expect(idleText).not.toContain('|E| = — V/cell');
    expect(statusBar.textContent).toBe(idleText);
    const cellText = app.updateHoverStatusBar({ i: 10, j: 10 }, mockDoc as never);
    expect(cellText).toContain('Cell (10, 10)');
    expect(cellText).not.toContain('φ = — V');
    expect(cellText).not.toContain('|E| = — V/cell');
    expect(statusBar.textContent).toBe(cellText);

    // Non-GPU mode is unchanged by the stripper.
    const cpuApp = new BrowserApp(session);
    const cpuStatus = { textContent: '' };
    const cpuDoc = {
      getElementById(id: string) {
        if (id === 'status-bar') return cpuStatus;
        return null;
      },
    };
    const cpuText = cpuApp.updateHoverStatusBar({ i: 10, j: 10 }, cpuDoc as never);
    expect(cpuText).toMatch(/φ = [+-]\d+\.\d{2} V/);
    expect(cpuText).toContain('V/cell');
  });
});
