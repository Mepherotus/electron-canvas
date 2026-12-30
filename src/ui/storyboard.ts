// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/storyboard.ts — Multi-step "on-rails" storyboard player, 12-slot `protectRects` callout placement scorer, SVG leader arrows, and Teacher Keyframe Recorder UI.
 * @scope
 * - `computeDefaultProtectRects`, `clipGridRectToScene`, `gridRectToScreenRect`, `rectOverlapArea`, `buildCalloutKeepOutRects`, and `scoreCalloutPlacement`.
 * - `StoryboardUI`: DOM controller for `#step-scrubber-bar` (HUD band T1), `#teacher-keyframe-bar` (HUD band T2), `#callout-layer` + `<svg id="callout-leaders-svg">`, and the paginated `Steps` tab inside `#teacher-drawer`.
 * @anti-scope Must never import WebGPU modules directly; must never re-run auto-callout scoring on every animation frame while the camera is stationary.
 * @invariants
 * - THE ui/storyboard module SHALL derive default `protectRects` from the bounding boxes of non-vacuum cells (including `Insulator`) and union them with any explicit `step.protectRects`, clipping all `protectRects` to `[0, scene.width - 1] x [0, scene.height - 1]`.
 * - WHEN `callout.cardPos` is defined, THE ui/storyboard module SHALL place the callout at `left = safe.left + cardPos.x * (safe.width - cardW)`, `top = safe.top + cardPos.y * (safe.height - cardH)` clamped inside `safeRect`.
 * - WHEN `callout.cardPos` is omitted, THE ui/storyboard module SHALL evaluate the 12 candidate slots (`{left, center, right} x {top, 1/3, 2/3, bottom}` of `safeRect`, inset `8px`) and select the slot minimizing `sum(overlapArea) + 0.002 * leaderLength`.
 * - WHEN Teacher Mode (`session.unlockAllControls`) is active, THE ui/storyboard module SHALL allow dragging callout headers (`cardPos` normalized to `[0, 1]`), dragging `↘` resize grips (`cardWidth` clamped to `[220, 360]`), and dragging `🎯` target pins (`targetCell` snapped to `camera.screenToGrid().cell`), highlighting cards overlapping a `protectRect` with `⚠ covers circuit`.
 * - WHEN `layoutCalloutsAndLeaders` places a callout, THE ui/storyboard module SHALL stamp `el.dataset.overlapsProtect` with `'1'` or `'0'` so protect-rect overlap is observable in Student Mode as well as Teacher Mode.
 * - WHEN `renderStepScrubber` renders step pills, THE ui/storyboard module SHALL display `step.shortLabel || step.label || `${idx + 1}``, keep the full `step.label` in `pill.title`, and set `aria-current="step"` on the active step pill.
 * - WHEN `shouldShowPredictionCard` evaluates a session, THE ui/storyboard module SHALL return false without a prediction, true for a stepless lesson, and otherwise `Boolean(step.showPrediction)` or an undismissed guided Student-Mode Step 1 card.
 * - WHEN `renderCalloutCards` renders callout bodies, THE ui/storyboard module SHALL sanitize every callout `bodyHtml` with `sanitizeInlineHtml` before writing `innerHTML`, cap `+ Record Step` at `MAX_STEPS` and `+ Callout` at `MAX_CALLOUTS_PER_STEP` with an `onNotice` message, and clamp step label edits to `MAX_LABEL_CHARS`.
 * @see ../../docs/UI-UX-SPEC.md
 * @see ../../docs/ladder/INDEX.md
 */

import { MaterialCode, type Scene } from '../sim/scene.js';
import type { LessonCallout, LessonStep } from './experiments.js';
import { sanitizeInlineHtml } from './sanitizeHtml.js';
import { MAX_STEPS, MAX_CALLOUTS_PER_STEP, MAX_LABEL_CHARS } from './share.js';
import {
  computeSafeRect,
  type ViewportCamera,
  type ScreenRect as SafeRect,
  type GridRect,
} from './camera.js';
import type { SimulationSession } from './sessionController.js';

export interface ScreenBox {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface CalloutPlacementInput {
  safeRect: SafeRect;
  cardWidth?: number;
  cardHeight?: number;
  cardPos?: { x: number; y: number };
  targetScreen?: { x: number; y: number } | null;
  keepOutRects?: ReadonlyArray<ScreenBox>;
  protectScreenRects?: ReadonlyArray<ScreenBox>;
  placedCards?: ReadonlyArray<ScreenBox>;
}

export interface CalloutPlacementResult {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
  slotIndex: number;
  overlapsProtectRect: boolean;
}

function isActiveCircuitMaterial(code: number): boolean {
  return code !== MaterialCode.Vacuum;
}

/**
 * Clips an inclusive grid rectangle to `[0, sceneW - 1] x [0, sceneH - 1]`.
 */
export function clipGridRectToScene(
  rect: GridRect,
  sceneW: number,
  sceneH: number,
): GridRect {
  const maxX = Math.max(0, sceneW - 1);
  const maxY = Math.max(0, sceneH - 1);
  const x0 = Math.max(0, Math.min(maxX, Math.floor(Math.min(rect.x0, rect.x1))));
  const x1 = Math.max(0, Math.min(maxX, Math.floor(Math.max(rect.x0, rect.x1))));
  const y0 = Math.max(0, Math.min(maxY, Math.floor(Math.min(rect.y0, rect.y1))));
  const y1 = Math.max(0, Math.min(maxY, Math.floor(Math.max(rect.y0, rect.y1))));
  return { x0, y0, x1, y1 };
}

/**
 * Computes default `protectRects` from the bounding boxes of non-vacuum rows
 * (including `Insulator`), clipped to `[0, scene.width - 1] x [0, scene.height - 1]`.
 */
export function computeDefaultProtectRects(scene: Scene): GridRect[] {
  const w = scene.width;
  const h = scene.height;
  const mats = scene.materials;
  const rects: GridRect[] = [];

  for (let j = 0; j < h; j++) {
    const rowOffset = j * w;
    let runStart = -1;
    for (let i = 0; i <= w; i++) {
      const active = i < w && isActiveCircuitMaterial(mats[rowOffset + i]);
      if (active && runStart < 0) {
        runStart = i;
      } else if (!active && runStart >= 0) {
        const x0 = runStart;
        const x1 = i - 1;
        runStart = -1;
        // Try merging with an existing rect ending at j - 1 with identical [x0, x1]
        const prev = rects.find(
          (r) => r.y1 === j - 1 && r.x0 === x0 && r.x1 === x1,
        );
        if (prev) {
          prev.y1 = j;
        } else {
          rects.push(clipGridRectToScene({ x0, y0: j, x1, y1: j }, w, h));
        }
      }
    }
  }

  return rects;
}

/**
 * Projects a y-up inclusive cell rectangle `[x0..x1] x [y0..y1]` into screen-space `{ x, y, w, h }`.
 */
export function gridRectToScreenRect(
  rect: GridRect,
  camera: ViewportCamera,
): ScreenBox {
  const minX = Math.min(rect.x0, rect.x1);
  const maxX = Math.max(rect.x0, rect.x1);
  const minY = Math.min(rect.y0, rect.y1);
  const maxY = Math.max(rect.y0, rect.y1);
  const tl = camera.gridToScreen(minX, maxY + 1);
  const br = camera.gridToScreen(maxX + 1, minY);
  const x = Math.min(tl.x, br.x);
  const y = Math.min(tl.y, br.y);
  const w = Math.max(0, Math.abs(br.x - tl.x));
  const h = Math.max(0, Math.abs(br.y - tl.y));
  return { x, y, w, h };
}

/**
 * Computes the intersection area of two screen-space boxes.
 */
export function rectOverlapArea(a: ScreenBox, b: ScreenBox): number {
  const ox = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const oy = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return ox > 0 && oy > 0 ? ox * oy : 0;
}

/**
 * Builds the keep-out screen rectangles (`protectRects`, `spotlightRect`, and 24px target pin discs)
 * for callout placement on `step`.
 */
export function buildCalloutKeepOutRects(
  scene: Scene,
  step: LessonStep,
  camera: ViewportCamera,
  activeSpotlightRect?: GridRect | null,
): { keepOutRects: ScreenBox[]; protectScreenRects: ScreenBox[] } {
  const defaultProtect = computeDefaultProtectRects(scene);
  const rawProtect =
    step.protectRects && step.protectRects.length > 0
      ? [...defaultProtect, ...step.protectRects]
      : defaultProtect;

  const protectScreenRects: ScreenBox[] = rawProtect.map((r) =>
    gridRectToScreenRect(
      clipGridRectToScene(r, scene.width, scene.height),
      camera,
    ),
  );

  const keepOutRects: ScreenBox[] = [...protectScreenRects];
  const spot =
    activeSpotlightRect !== undefined ? activeSpotlightRect : step.spotlightRect;
  if (spot) {
    keepOutRects.push(
      gridRectToScreenRect(
        clipGridRectToScene(spot, scene.width, scene.height),
        camera,
      ),
    );
  }

  for (const co of step.callouts) {
    if (co.targetCell) {
      const p = camera.gridToScreen(co.targetCell.x + 0.5, co.targetCell.y + 0.5);
      keepOutRects.push({ x: p.x - 24, y: p.y - 24, w: 48, h: 48 });
    }
  }

  return { keepOutRects, protectScreenRects };
}

/**
 * Resolves whether the single `#prediction-card` should be visible for the active session.
 */
export function shouldShowPredictionCard(
  session: SimulationSession,
  step0Dismissed: boolean,
): boolean {
  if (!session.getEffectivePrediction()) return false;
  if (session.steps.length === 0) return true;
  return (
    Boolean(session.steps[session.activeStepIndex]?.showPrediction) ||
    (session.activeStepIndex === 0 && !session.unlockAllControls && !step0Dismissed)
  );
}

/**
 * Evaluates the 12 candidate callout slots inside `safeRect` (`{left, center, right} x {top, 1/3, 2/3, bottom}`, inset 8px)
 * or uses explicit normalized `cardPos` (`[0, 1]`), returning the lowest-scoring placement per UI-UX-SPEC §3.3.3:
 * `score = sum_{r in K} area(card intersect r) + 0.002 * ||leader||`.
 */
export function scoreCalloutPlacement(
  input: CalloutPlacementInput,
): CalloutPlacementResult {
  const safe = input.safeRect;
  const w = Math.max(220, Math.min(360, Math.round(input.cardWidth ?? 300)));
  const h = Math.max(40, Math.round(input.cardHeight ?? 110));
  const safeW = Math.max(0, safe.width);
  const safeH = Math.max(0, safe.height);
  const keepOut = input.keepOutRects ?? [];
  const protectRects = input.protectScreenRects ?? keepOut;
  const placed = input.placedCards ?? [];
  const tgt = input.targetScreen ?? null;

  const clampX = (x: number): number =>
    Math.max(safe.left, Math.min(Math.max(safe.left, safe.right - w), x));
  const clampY = (y: number): number =>
    Math.max(safe.top, Math.min(Math.max(safe.top, safe.bottom - h), y));

  const computeLeaderLen = (rect: ScreenBox): number => {
    if (!tgt) return 0;
    const px = Math.max(rect.x, Math.min(rect.x + rect.w, tgt.x));
    const py = Math.max(rect.y, Math.min(rect.y + rect.h, tgt.y));
    return Math.hypot(tgt.x - px, tgt.y - py);
  };

  if (input.cardPos) {
    const cx = clampX(
      safe.left +
        Math.max(0, Math.min(1, input.cardPos.x)) * Math.max(0, safeW - w),
    );
    const cy = clampY(
      safe.top +
        Math.max(0, Math.min(1, input.cardPos.y)) * Math.max(0, safeH - h),
    );
    const rect: ScreenBox = { x: cx, y: cy, w, h };
    let score = 0;
    for (const r of keepOut) score += rectOverlapArea(rect, r);
    for (const r of placed) score += rectOverlapArea(rect, r);
    score += 0.002 * computeLeaderLen(rect);
    const overlapsProtectRect = protectRects.some(
      (r) => rectOverlapArea(rect, r) > 0,
    );
    return {
      x: Math.round(cx),
      y: Math.round(cy),
      w,
      h,
      score,
      slotIndex: -1,
      overlapsProtectRect,
    };
  }

  const xs = [
    safe.left + 8,
    safe.left + (safeW - w) / 2,
    safe.right - 8 - w,
  ];
  const ys = [
    safe.top + 8,
    safe.top + (safeH - h) / 3,
    safe.top + (2 * (safeH - h)) / 3,
    safe.bottom - 8 - h,
  ];

  let bestX = clampX(xs[0]);
  let bestY = clampY(ys[0]);
  let bestScore = Infinity;
  let bestSlot = 0;

  let slotIdx = 0;
  for (const rawY of ys) {
    for (const rawX of xs) {
      const xx = clampX(rawX);
      const yy = clampY(rawY);
      const rect: ScreenBox = { x: xx, y: yy, w, h };
      let score = 0;
      for (const r of keepOut) {
        score += rectOverlapArea(rect, r);
      }
      for (const r of placed) {
        score += rectOverlapArea(rect, r);
      }
      score += 0.002 * computeLeaderLen(rect);

      if (score < bestScore - 1e-6) {
        bestScore = score;
        bestX = xx;
        bestY = yy;
        bestSlot = slotIdx;
      }
      slotIdx++;
    }
  }

  const finalRect: ScreenBox = { x: bestX, y: bestY, w, h };
  const overlapsProtectRect = protectRects.some(
    (r) => rectOverlapArea(finalRect, r) > 0,
  );

  return {
    x: Math.round(bestX),
    y: Math.round(bestY),
    w,
    h,
    score: Number.isFinite(bestScore) ? bestScore : 0,
    slotIndex: bestSlot,
    overlapsProtectRect,
  };
}

export interface StoryboardCallbacks {
  getSession: () => SimulationSession;
  getCamera: () => ViewportCamera | null;
  onSelectStep: (stepIndex: number) => void;
  onStepsMutated: () => void;
  showToast?: (msg: string) => void;
  onNotice?: (msg: string) => void;
  isStep0PredictionDismissed?: () => boolean;
}

const STEPS_PER_PAGE = 10;

/**
 * Manages DOM rendering and interactions for `#step-scrubber-bar`, `#teacher-keyframe-bar`,
 * `#callout-layer` (including `#guidance-banner` and `<svg id="callout-leaders-svg">`),
 * and the paginated `Steps` pane in `#teacher-drawer`.
 */
export class StoryboardUI {
  private readonly callbacks: StoryboardCallbacks;
  private extraCards: HTMLElement[] = [];
  private targetPins: HTMLElement[] = [];

  constructor(callbacks: StoryboardCallbacks) {
    this.callbacks = callbacks;
  }

  bindControls(): void {
    if (typeof document === 'undefined') return;

    const btnUpdate = document.getElementById('btn-step-update');
    btnUpdate?.addEventListener('click', () => {
      const session = this.callbacks.getSession();
      const cam = this.callbacks.getCamera();
      const sr = this.getSafeRect();
      const vis = cam
        ? cam.visibleGridRect(sr)
        : { x0: 0, y0: 0, x1: session.scene.width, y1: session.scene.height };
      session.updateActiveStepFromView(vis);
      this.syncAll();
      this.callbacks.onStepsMutated();
      this.callbacks.showToast?.('● Updated active step from current view');
    });

    const btnRecord = document.getElementById('btn-step-record');
    btnRecord?.addEventListener('click', () => {
      const session = this.callbacks.getSession();
      if (session.getEffectiveSteps().length >= MAX_STEPS) {
        this.callbacks.onNotice?.(`Maximum of ${MAX_STEPS} steps reached.`);
        return;
      }
      const cam = this.callbacks.getCamera();
      const sr = this.getSafeRect();
      const vis = cam
        ? cam.visibleGridRect(sr)
        : { x0: 0, y0: 0, x1: session.scene.width, y1: session.scene.height };
      const step = session.recordStepFromView(vis);
      this.syncAll();
      this.callbacks.onStepsMutated();
      this.callbacks.showToast?.(`+ Recorded ${step.label}`);
    });

    const btnSpotlight = document.getElementById('btn-step-spotlight');
    btnSpotlight?.addEventListener('click', () => {
      const session = this.callbacks.getSession();
      const cam = this.callbacks.getCamera();
      const sr = this.getSafeRect();
      if (session.activeSpotlightRect) {
        session.setSpotlightFromView(null);
        this.callbacks.showToast?.('⌖ Spotlight cleared');
      } else {
        const vis = cam
          ? cam.visibleGridRect(sr)
          : { x0: 0, y0: 0, x1: session.scene.width, y1: session.scene.height };
        session.setSpotlightFromView(vis);
        this.callbacks.showToast?.('⌖ Spotlight set to current view');
      }
      this.syncAll();
      this.callbacks.onStepsMutated();
    });

    const btnAddCallout = document.getElementById('btn-step-add-callout');
    btnAddCallout?.addEventListener('click', () => {
      const session = this.callbacks.getSession();
      const steps = session.getEffectiveSteps();
      const activeIdx = Math.max(0, Math.min(steps.length - 1, session.activeStepIndex));
      const activeStep = steps[activeIdx];
      if (activeStep && activeStep.callouts.length >= MAX_CALLOUTS_PER_STEP) {
        this.callbacks.onNotice?.(
          `Maximum of ${MAX_CALLOUTS_PER_STEP} callouts per step reached.`,
        );
        return;
      }
      session.addCalloutToActiveStep();
      this.syncAll();
      this.callbacks.onStepsMutated();
      this.callbacks.showToast?.('🎯 Added callout card');
    });

    const btnDeleteStep = document.getElementById('btn-step-delete');
    btnDeleteStep?.addEventListener('click', () => {
      const session = this.callbacks.getSession();
      if (session.deleteActiveStep()) {
        this.callbacks.onSelectStep(session.activeStepIndex);
        this.syncAll();
        this.callbacks.onStepsMutated();
        this.callbacks.showToast?.('🗑 Deleted step');
      } else {
        this.callbacks.showToast?.('Lesson must retain at least 1 step');
      }
    });

    const primaryBanner = document.getElementById('guidance-banner');
    if (primaryBanner) {
      this.bindCardInteractions(primaryBanner, 0);
    }
  }

  getSafeRect(): SafeRect {
    const session = this.callbacks.getSession();
    const cam = this.callbacks.getCamera();
    const vw = cam?.viewportWidth || 1376;
    const vh = cam?.viewportHeight || 826;
    return computeSafeRect(vw, vh, session.unlockAllControls);
  }

  syncAll(): void {
    this.renderStepScrubber();
    this.renderCalloutCards();
    this.layoutCalloutsAndLeaders();
    this.renderTeacherStepsPane();
  }

  renderStepScrubber(): void {
    if (typeof document === 'undefined') return;
    const bar = document.getElementById('step-scrubber-bar');
    if (!bar) return;

    const session = this.callbacks.getSession();
    const steps = session.getEffectiveSteps();
    const activeIdx = Math.max(0, Math.min(steps.length - 1, session.activeStepIndex));

    if (steps.length <= 1 && !session.unlockAllControls) {
      bar.hidden = true;
      bar.style.display = 'none';
      bar.innerHTML = '';
      return;
    }

    bar.hidden = false;
    bar.style.display = '';
    bar.innerHTML = '';

    const prevBtn = document.createElement('button');
    prevBtn.id = 'btn-step-prev';
    prevBtn.type = 'button';
    prevBtn.className = 'hud-pill-btn step-nav-btn';
    prevBtn.textContent = '‹ Prev';
    prevBtn.disabled = activeIdx <= 0;
    prevBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeIdx > 0) {
        this.callbacks.onSelectStep(activeIdx - 1);
      }
    });
    bar.appendChild(prevBtn);

    steps.forEach((step, idx) => {
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className =
        'hud-pill-btn step-pill' +
        (idx === activeIdx ? ' active' : '') +
        (session.visitedSteps.has(idx) ? ' visited' : '');
      pill.dataset.stepIndex = String(idx);
      pill.textContent = step.shortLabel || step.label || `${idx + 1}`;
      pill.title = step.label || `Step ${idx + 1}`;
      if (idx === activeIdx) {
        pill.setAttribute('aria-current', 'step');
      }
      pill.addEventListener('click', (e) => {
        e.stopPropagation();
        this.callbacks.onSelectStep(idx);
      });
      bar.appendChild(pill);
    });

    const nextBtn = document.createElement('button');
    nextBtn.id = 'btn-step-next';
    nextBtn.type = 'button';
    nextBtn.className = 'hud-pill-btn step-nav-btn';
    nextBtn.textContent = 'Next ›';
    nextBtn.disabled = activeIdx >= steps.length - 1;
    nextBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (activeIdx < steps.length - 1) {
        this.callbacks.onSelectStep(activeIdx + 1);
      }
    });
    bar.appendChild(nextBtn);
  }

  private ensureExtraCardsAndPins(count: number): void {
    if (typeof document === 'undefined') return;
    const layer = document.getElementById('callout-layer');
    if (!layer) return;

    while (this.extraCards.length < Math.max(0, count - 1)) {
      const cardIdx = this.extraCards.length + 1;
      const el = document.createElement('div');
      el.className = 'callout-card extra-callout-card';
      el.dataset.calloutIndex = String(cardIdx);
      el.innerHTML =
        '<div class="callout-header guidance-header">' +
        '<span class="guidance-badge callout-title">Callout</span>' +
        '<span class="callout-warn-tag" hidden>⚠ covers circuit</span>' +
        '<button type="button" class="btn-icon callout-collapse-btn" title="Minimize">−</button>' +
        '</div>' +
        '<div class="callout-body guidance-body"></div>' +
        '<div class="callout-resize-grip" title="Drag to resize callout width">↘</div>';
      layer.appendChild(el);
      this.bindCardInteractions(el, cardIdx);
      this.extraCards.push(el);
    }

    while (this.targetPins.length < count) {
      const pinIdx = this.targetPins.length;
      const pin = document.createElement('div');
      pin.className = 'callout-target-pin';
      pin.dataset.pinIndex = String(pinIdx);
      pin.textContent = '🎯';
      pin.title = 'Drag to reposition callout target cell';
      layer.appendChild(pin);
      this.bindPinInteractions(pin, pinIdx);
      this.targetPins.push(pin);
    }
  }

  renderCalloutCards(): void {
    if (typeof document === 'undefined') return;
    const session = this.callbacks.getSession();
    const steps = session.getEffectiveSteps();
    const activeIdx = Math.max(0, Math.min(steps.length - 1, session.activeStepIndex));
    const step = steps[activeIdx];
    if (!step) return;

    const callouts = step.callouts ?? [];
    this.ensureExtraCardsAndPins(callouts.length);

    const primaryBanner = document.getElementById('guidance-banner');
    const primaryTitle = document.getElementById('guidance-badge-title');
    const primaryText = document.getElementById('guidance-text');

    if (primaryBanner) {
      primaryBanner.dataset.calloutIndex = '0';
      const c0 = callouts[0];
      if (c0) {
        if (primaryTitle) {
          primaryTitle.textContent = c0.title || 'Experiment Guide';
        }
        if (primaryText) {
          if (session.steps.length > 0 && c0.bodyHtml) {
            primaryText.innerHTML = sanitizeInlineHtml(c0.bodyHtml);
          } else {
            primaryText.textContent = session.getEffectiveGuidance();
          }
        }
        if (c0.cardWidth) {
          primaryBanner.style.width = `${Math.max(220, Math.min(360, c0.cardWidth))}px`;
        } else {
          primaryBanner.style.width = '';
        }
      }
    }

    this.extraCards.forEach((card, i) => {
      const co = callouts[i + 1];
      if (!co) {
        card.hidden = true;
        card.style.display = 'none';
        return;
      }
      card.hidden = false;
      card.style.display = '';
      const titleEl = card.querySelector('.callout-title');
      const bodyEl = card.querySelector('.callout-body');
      if (titleEl) titleEl.textContent = co.title;
      if (bodyEl) bodyEl.innerHTML = sanitizeInlineHtml(co.bodyHtml);
      card.style.width = `${Math.max(220, Math.min(360, co.cardWidth ?? 280))}px`;
    });

    // Prediction visibility: shared with updateUI() via shouldShowPredictionCard
    const predCard = document.getElementById('prediction-card');
    if (predCard) {
      const showPred = shouldShowPredictionCard(
        session,
        this.callbacks.isStep0PredictionDismissed?.() ?? false,
      );
      predCard.hidden = !showPred;
      predCard.style.display = showPred ? '' : 'none';
    }
  }

  layoutCalloutsAndLeaders(): void {
    if (typeof document === 'undefined') return;
    const session = this.callbacks.getSession();
    const cam = this.callbacks.getCamera();
    if (!cam) return;

    const steps = session.getEffectiveSteps();
    const activeIdx = Math.max(0, Math.min(steps.length - 1, session.activeStepIndex));
    const step = steps[activeIdx];
    if (!step) return;

    const safe = this.getSafeRect();
    const { keepOutRects, protectScreenRects } = buildCalloutKeepOutRects(
      session.scene,
      step,
      cam,
      session.activeSpotlightRect,
    );

    const primaryBanner = document.getElementById('guidance-banner');
    const allCardEls: Array<HTMLElement | null> = [
      primaryBanner,
      ...this.extraCards,
    ];
    const placed: ScreenBox[] = [];

    step.callouts.forEach((co, k) => {
      const el = allCardEls[k];
      if (!el) return;
      const cardW = el.offsetWidth || co.cardWidth || 300;
      const cardH = el.offsetHeight || 110;
      const tgtScreen = co.targetCell
        ? cam.gridToScreen(co.targetCell.x + 0.5, co.targetCell.y + 0.5)
        : null;

      const placement = scoreCalloutPlacement({
        safeRect: safe,
        cardWidth: cardW,
        cardHeight: cardH,
        cardPos: co.cardPos,
        targetScreen: tgtScreen,
        keepOutRects,
        protectScreenRects,
        placedCards: placed,
      });

      el.style.left = `${placement.x}px`;
      el.style.top = `${placement.y}px`;
      placed.push({
        x: placement.x,
        y: placement.y,
        w: placement.w,
        h: placement.h,
      });

      el.dataset.overlapsProtect = placement.overlapsProtectRect ? '1' : '0';
      const showWarn = session.unlockAllControls && placement.overlapsProtectRect;
      el.classList.toggle('callout-warn', showWarn);
      const warnTag = el.querySelector('.callout-warn-tag') as HTMLElement | null;
      if (warnTag) {
        warnTag.hidden = !showWarn;
        warnTag.style.display = showWarn ? 'inline-flex' : 'none';
      }
    });

    this.renderLeaderSvg(step, cam, safe, allCardEls, placed);
  }

  private renderLeaderSvg(
    step: LessonStep,
    cam: ViewportCamera,
    safe: SafeRect,
    allCardEls: Array<HTMLElement | null>,
    placed: ScreenBox[],
  ): void {
    if (typeof document === 'undefined') return;
    const svg = document.getElementById('callout-leaders-svg');
    if (!svg) return;

    const vw = cam.viewportWidth || 1376;
    const vh = cam.viewportHeight || 826;
    svg.setAttribute('viewBox', `0 0 ${vw} ${vh}`);

    const session = this.callbacks.getSession();
    let html =
      '<defs><marker id="callout-arrowhead" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0,0 L10,5 L0,10 z" fill="#38bdf8"/></marker></defs>';

    step.callouts.forEach((co, k) => {
      const pin = this.targetPins[k];
      const el = allCardEls[k];
      const box = placed[k];
      if (!co.targetCell || !el || !box) {
        if (pin) {
          pin.hidden = true;
          pin.style.display = 'none';
        }
        return;
      }

      const t = cam.gridToScreen(co.targetCell.x + 0.5, co.targetCell.y + 0.5);
      const px = Math.max(box.x, Math.min(box.x + box.w, t.x));
      const py = Math.max(box.y, Math.min(box.y + box.h, t.y));
      const insideSafe =
        t.x >= safe.left &&
        t.x <= safe.right &&
        t.y >= safe.top &&
        t.y <= safe.bottom;
      const ex = Math.max(safe.left, Math.min(safe.right, t.x));
      const ey = Math.max(safe.top, Math.min(safe.bottom, t.y));
      const insideCard =
        t.x >= box.x &&
        t.x <= box.x + box.w &&
        t.y >= box.y &&
        t.y <= box.y + box.h;

      if (!insideCard) {
        html += `<line class="callout-leader-line" x1="${px.toFixed(1)}" y1="${py.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#38bdf8" stroke-width="1.5" stroke-dasharray="${insideSafe ? '0' : '4 3'}" marker-end="url(#callout-arrowhead)" opacity="0.9"/>`;
        if (insideSafe) {
          html += `<circle cx="${t.x.toFixed(1)}" cy="${t.y.toFixed(1)}" r="5" fill="none" stroke="#38bdf8" stroke-width="1.5"/>`;
        } else {
          html += `<text x="${ex.toFixed(1)}" y="${ey.toFixed(1)}" fill="#38bdf8" font-size="14" text-anchor="middle" dominant-baseline="middle">›</text>`;
        }
      }

      if (pin) {
        const showPin = session.unlockAllControls && insideSafe;
        pin.hidden = !showPin;
        pin.style.display = showPin ? 'flex' : 'none';
        pin.style.left = `${Math.round(t.x)}px`;
        pin.style.top = `${Math.round(t.y)}px`;
      }
    });

    for (let k = step.callouts.length; k < this.targetPins.length; k++) {
      const pin = this.targetPins[k];
      if (pin) {
        pin.hidden = true;
        pin.style.display = 'none';
      }
    }

    svg.innerHTML = html;
  }

  private bindCardInteractions(cardEl: HTMLElement, calloutIndex: number): void {
    const header = cardEl.querySelector('.guidance-header, .callout-header') as HTMLElement | null;
    const grip = cardEl.querySelector('.callout-resize-grip') as HTMLElement | null;
    const collapseBtn = cardEl.querySelector('.callout-collapse-btn') as HTMLButtonElement | null;

    if (collapseBtn) {
      collapseBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const body = cardEl.querySelector('.callout-body') as HTMLElement | null;
        if (body) {
          const isHidden = body.hidden;
          body.hidden = !isHidden;
          body.style.display = isHidden ? '' : 'none';
          collapseBtn.textContent = isHidden ? '−' : '+';
        }
      });
    }

    if (header) {
      header.addEventListener('pointerdown', (e: PointerEvent) => {
        const session = this.callbacks.getSession();
        if (!session.unlockAllControls) return;
        const target = e.target as HTMLElement | null;
        if (target?.closest('button')) return;
        e.preventDefault();
        e.stopPropagation();

        const startX = e.clientX;
        const startY = e.clientY;
        const origLeft = parseFloat(cardEl.style.left || '12') || 12;
        const origTop = parseFloat(cardEl.style.top || '86') || 86;

        const onMove = (ev: PointerEvent) => {
          const safe = this.getSafeRect();
          const w = cardEl.offsetWidth || 300;
          const h = cardEl.offsetHeight || 110;
          const nextLeft = Math.max(
            safe.left,
            Math.min(Math.max(safe.left, safe.right - w), origLeft + (ev.clientX - startX)),
          );
          const nextTop = Math.max(
            safe.top,
            Math.min(Math.max(safe.top, safe.bottom - h), origTop + (ev.clientY - startY)),
          );
          const steps = session.ensureEditableSteps();
          const step = steps[Math.max(0, Math.min(steps.length - 1, session.activeStepIndex))];
          const idx = Number(cardEl.dataset.calloutIndex ?? calloutIndex);
          const co = step?.callouts[idx];
          if (co) {
            co.cardPos = {
              x: safe.width - w > 0 ? (nextLeft - safe.left) / (safe.width - w) : 0,
              y: safe.height - h > 0 ? (nextTop - safe.top) / (safe.height - h) : 0,
            };
            this.layoutCalloutsAndLeaders();
          }
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          this.renderTeacherStepsPane();
          this.callbacks.onStepsMutated();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }

    if (grip) {
      grip.addEventListener('pointerdown', (e: PointerEvent) => {
        const session = this.callbacks.getSession();
        if (!session.unlockAllControls) return;
        e.preventDefault();
        e.stopPropagation();
        const startX = e.clientX;
        const startW = cardEl.offsetWidth || 300;

        const onMove = (ev: PointerEvent) => {
          const nextW = Math.max(220, Math.min(360, Math.round(startW + (ev.clientX - startX))));
          cardEl.style.width = `${nextW}px`;
          const steps = session.ensureEditableSteps();
          const step = steps[Math.max(0, Math.min(steps.length - 1, session.activeStepIndex))];
          const idx = Number(cardEl.dataset.calloutIndex ?? calloutIndex);
          const co = step?.callouts[idx];
          if (co) {
            co.cardWidth = nextW;
            this.layoutCalloutsAndLeaders();
          }
        };

        const onUp = () => {
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
          this.callbacks.onStepsMutated();
        };

        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });
    }
  }

  private bindPinInteractions(pinEl: HTMLElement, pinIndex: number): void {
    pinEl.addEventListener('pointerdown', (e: PointerEvent) => {
      const session = this.callbacks.getSession();
      const cam = this.callbacks.getCamera();
      if (!session.unlockAllControls || !cam) return;
      e.preventDefault();
      e.stopPropagation();

      const container = document.getElementById('canvas-container');
      const onMove = (ev: PointerEvent) => {
        const rect = container?.getBoundingClientRect();
        const gridPt = cam.screenToGrid(
          ev.clientX,
          ev.clientY,
          rect,
          session.scene.width,
          session.scene.height,
        );
        const steps = session.ensureEditableSteps();
        const step = steps[Math.max(0, Math.min(steps.length - 1, session.activeStepIndex))];
        const idx = Number(pinEl.dataset.pinIndex ?? pinIndex);
        const co = step?.callouts[idx];
        if (co) {
          co.targetCell = { x: gridPt.cell.i, y: gridPt.cell.j };
          this.layoutCalloutsAndLeaders();
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        this.renderTeacherStepsPane();
        this.callbacks.onStepsMutated();
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  renderTeacherStepsPane(): void {
    if (typeof document === 'undefined') return;
    const pane = document.querySelector('[data-teacher-pane="steps"]') as HTMLElement | null;
    if (!pane) return;

    const session = this.callbacks.getSession();
    const steps = session.getEffectiveSteps();
    const totalPages = Math.max(1, Math.ceil(steps.length / STEPS_PER_PAGE));
    session.stepPage = Math.max(0, Math.min(totalPages - 1, session.stepPage));

    const startIdx = session.stepPage * STEPS_PER_PAGE;
    const endIdx = Math.min(steps.length, startIdx + STEPS_PER_PAGE);
    const activeIdx = Math.max(0, Math.min(steps.length - 1, session.activeStepIndex));
    const activeStep = steps[activeIdx];

    pane.innerHTML = '';

    // 1. Header & Pager (`‹ 1–10 of N ›`)
    const headerRow = document.createElement('div');
    headerRow.className = 'teacher-steps-header';
    headerRow.innerHTML =
      `<span class="control-label">Steps (${steps.length})</span>` +
      `<div class="step-pager">` +
      `<button type="button" id="step-pager-prev" class="btn-small" ${session.stepPage <= 0 ? 'disabled' : ''}>‹</button>` +
      `<span id="step-pager-label" class="step-pager-label">${startIdx + 1}–${endIdx} of ${steps.length}</span>` +
      `<button type="button" id="step-pager-next" class="btn-small" ${session.stepPage >= totalPages - 1 ? 'disabled' : ''}>›</button>` +
      `</div>`;
    pane.appendChild(headerRow);

    const prevPageBtn = headerRow.querySelector('#step-pager-prev');
    prevPageBtn?.addEventListener('click', () => {
      if (session.stepPage > 0) {
        session.stepPage--;
        this.renderTeacherStepsPane();
      }
    });
    const nextPageBtn = headerRow.querySelector('#step-pager-next');
    nextPageBtn?.addEventListener('click', () => {
      if (session.stepPage < totalPages - 1) {
        session.stepPage++;
        this.renderTeacherStepsPane();
      }
    });

    // 2. Paginated Step List (max 10 rows per page)
    const listEl = document.createElement('div');
    listEl.id = 'teacher-step-list';
    listEl.className = 'teacher-step-list';

    for (let k = startIdx; k < endIdx; k++) {
      const s = steps[k];
      const row = document.createElement('div');
      row.className = 'teacher-step-row' + (k === activeIdx ? ' active' : '');
      row.dataset.stepIndex = String(k);

      const labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.className = 'teacher-step-label-input';
      labelInput.value = s.label;
      labelInput.maxLength = MAX_LABEL_CHARS;
      labelInput.addEventListener('click', (e) => e.stopPropagation());
      labelInput.addEventListener('change', () => {
        const editable = session.ensureEditableSteps();
        if (editable[k]) {
          const nextLabel = labelInput.value.trim().slice(0, MAX_LABEL_CHARS);
          labelInput.value = nextLabel;
          editable[k].label = nextLabel || `${k + 1}. Step ${k + 1}`;
          delete editable[k].shortLabel;
          this.renderStepScrubber();
          this.callbacks.onStepsMutated();
        }
      });

      const selectBtn = document.createElement('button');
      selectBtn.type = 'button';
      selectBtn.className = 'btn-small step-select-btn';
      selectBtn.textContent = `#${k + 1}`;
      selectBtn.addEventListener('click', () => {
        this.callbacks.onSelectStep(k);
      });

      const upBtn = document.createElement('button');
      upBtn.type = 'button';
      upBtn.className = 'btn-small step-up-btn';
      upBtn.textContent = '↑';
      upBtn.disabled = k === 0;
      upBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (session.reorderStep(k, -1)) {
          this.syncAll();
          this.callbacks.onStepsMutated();
        }
      });

      const downBtn = document.createElement('button');
      downBtn.type = 'button';
      downBtn.className = 'btn-small step-down-btn';
      downBtn.textContent = '↓';
      downBtn.disabled = k === steps.length - 1;
      downBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (session.reorderStep(k, 1)) {
          this.syncAll();
          this.callbacks.onStepsMutated();
        }
      });

      const delBtn = document.createElement('button');
      delBtn.type = 'button';
      delBtn.className = 'btn-small step-del-btn';
      delBtn.textContent = '✕';
      delBtn.disabled = steps.length <= 1;
      delBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        session.activeStepIndex = k;
        if (session.deleteActiveStep()) {
          this.callbacks.onSelectStep(session.activeStepIndex);
          this.syncAll();
          this.callbacks.onStepsMutated();
        }
      });

      row.appendChild(selectBtn);
      row.appendChild(labelInput);
      row.appendChild(upBtn);
      row.appendChild(downBtn);
      row.appendChild(delBtn);
      listEl.appendChild(row);
    }
    pane.appendChild(listEl);

    // 3. Callouts for Active Step
    if (activeStep) {
      const calloutHeader = document.createElement('div');
      calloutHeader.className = 'control-label';
      calloutHeader.textContent = `Step ${activeIdx + 1} Callouts (${activeStep.callouts.length})`;
      pane.appendChild(calloutHeader);

      const calloutList = document.createElement('div');
      calloutList.id = 'teacher-callout-list';
      calloutList.className = 'teacher-callout-list';

      activeStep.callouts.forEach((co, ck) => {
        const crow = document.createElement('div');
        crow.className = 'teacher-step-row';
        const tgtStr = co.targetCell
          ? `🎯 (${co.targetCell.x}, ${co.targetCell.y})`
          : '🎯 (none)';
        const lbl = document.createElement('span');
        lbl.className = 'teacher-callout-summary';
        lbl.textContent = `${tgtStr} · ${co.title}`;

        const autoBtn = document.createElement('button');
        autoBtn.type = 'button';
        autoBtn.className = 'btn-small';
        autoBtn.title = 'Auto-place with protectRects avoidance';
        autoBtn.textContent = '⟲';
        autoBtn.addEventListener('click', () => {
          const editable = session.ensureEditableSteps();
          const targetCo = editable[activeIdx]?.callouts[ck];
          if (targetCo) {
            delete targetCo.cardPos;
            this.layoutCalloutsAndLeaders();
            this.callbacks.onStepsMutated();
          }
        });

        const delCoBtn = document.createElement('button');
        delCoBtn.type = 'button';
        delCoBtn.className = 'btn-small';
        delCoBtn.title = 'Delete callout';
        delCoBtn.textContent = '✕';
        delCoBtn.disabled = activeStep.callouts.length <= 1;
        delCoBtn.addEventListener('click', () => {
          const editable = session.ensureEditableSteps();
          const st = editable[activeIdx];
          if (st && st.callouts.length > 1) {
            st.callouts.splice(ck, 1);
            this.syncAll();
            this.callbacks.onStepsMutated();
          }
        });

        crow.appendChild(lbl);
        crow.appendChild(autoBtn);
        crow.appendChild(delCoBtn);
        calloutList.appendChild(crow);
      });

      pane.appendChild(calloutList);
    }
  }
}
