// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/tooltips.ts — 1-second stationary hover tooltip controller displaying didactic plain-language explanations for UI controls without canvas occlusion during active pointer movement.
 * @scope
 * - `initHoverTooltips`, `resolveTooltipTarget`, `HoverTooltipController`, `HOVER_TOOLTIP_DELAY_MS` (`1000` ms) and `STATIONARY_TOLERANCE_PX` (`4`) timer lifecycle and pointer stationarity tracking (`pointermove`, `pointerdown`, `pointerleave`, `scroll`, `keydown`).
 * - Viewport-clamped popover positioning and ARIA/DOM visibility toggling for the `#custom-tooltip` element.
 * @anti-scope
 * - Must never mutate simulation state, canvas rendering pipelines, or UI control values.
 * - Must never intercept pointer events on the tooltip element itself (`pointer-events: none`) or block touch/click interactions on underlying controls.
 * @invariants
 * - THE tooltips module SHALL wait `HOVER_TOOLTIP_DELAY_MS` (`1000` ms) after the last pointer movement inside a `[data-tooltip]` element before making the tooltip visible.
 * - WHEN the pointer moves, presses down, leaves the target element, scrolls, or a key is pressed THE tooltips module SHALL immediately hide any active tooltip and reset or cancel the pending timer.
 * - WHEN positioning the tooltip popover THE tooltips module SHALL clamp its bounding box within the browser viewport margins so it never overflows off-screen.
 * @see ../../docs/adr/0015-stationary-hover-tooltips-for-didactic-clarity.md
 */

import { UI_STRINGS } from './strings.js';

export const HOVER_TOOLTIP_DELAY_MS = 1000;
export const STATIONARY_TOLERANCE_PX = 4;

export interface ResolvedTooltipTarget {
  key: string;
  anchor: HTMLElement;
}

export interface HoverTooltipController {
  destroy: () => void;
  isVisible: () => boolean;
  getActiveKey: () => string | null;
}

function hasClosest(t: EventTarget | null): t is HTMLElement {
  return typeof t === 'object' && t !== null && 'closest' in t && typeof (t as { closest?: unknown }).closest === 'function';
}

/**
 * Resolves an event target to an active tooltip key and anchor element.
 */
export function resolveTooltipTarget(target: EventTarget | null): ResolvedTooltipTarget | null {
  if (typeof Element !== 'undefined' && !(target instanceof Element)) {
    // If running in an environment with real DOM, verify target is an Element
    if (!hasClosest(target)) {
      return null;
    }
  } else if (!hasClosest(target)) {
    return null;
  }

  const el = target;

  // 1. Explicit data-tooltip-key
  const custom = el.closest('[data-tooltip-key]') as HTMLElement | null;
  if (custom) {
    const key = custom.getAttribute('data-tooltip-key');
    if (key && UI_STRINGS.tooltips[key]) {
      return { key, anchor: custom };
    }
  }

  // 2. Brush button
  const brushEl = el.closest('button[data-brush]') as HTMLElement | null;
  if (brushEl) {
    const brushAttr = brushEl.getAttribute('data-brush');
    if (brushAttr) {
      const key = `brush:${brushAttr}`;
      if (UI_STRINGS.tooltips[key]) {
        return { key, anchor: brushEl };
      }
    }
  }

  // 3. Visualization layer row or input
  const layerContainer = (el.closest('.layer-row') || el.closest('input[data-layer]')) as HTMLElement | null;
  if (layerContainer) {
    const input = (layerContainer.matches('input[data-layer]')
      ? layerContainer
      : layerContainer.querySelector('input[data-layer]')) as HTMLInputElement | null;
    if (input) {
      const layerAttr = input.getAttribute('data-layer');
      if (layerAttr) {
        const key = `layer:${layerAttr}`;
        if (UI_STRINGS.tooltips[key]) {
          const anchor = (el.closest('.layer-row') || layerContainer) as HTMLElement;
          return { key, anchor };
        }
      }
    }
  }

  // 4. Voltage slider group
  const gVoltage = el.closest('#group-voltage') as HTMLElement | null;
  if (gVoltage && UI_STRINGS.tooltips['slider-voltage']) {
    return { key: 'slider-voltage', anchor: gVoltage };
  }

  // 5. Temperature slider group
  const gTemp = el.closest('#group-temp') as HTMLElement | null;
  if (gTemp && UI_STRINGS.tooltips['slider-temp']) {
    return { key: 'slider-temp', anchor: gTemp };
  }

  // 6. Switch closed toggle group
  const gSwitch = el.closest('#group-switch') as HTMLElement | null;
  if (gSwitch && UI_STRINGS.tooltips['toggle-switch']) {
    return { key: 'toggle-switch', anchor: gSwitch };
  }

  // 7. Toggle-source in .toggle-row
  const toggleRow = el.closest('.toggle-row') as HTMLElement | null;
  if (toggleRow && toggleRow.querySelector('#toggle-source') && UI_STRINGS.tooltips['toggle-source']) {
    return { key: 'toggle-source', anchor: toggleRow };
  }

  // 8. Special .control-row items (brush size, world settings c/heat)
  const ctrlRow = el.closest('.control-row') as HTMLElement | null;
  if (ctrlRow) {
    if (ctrlRow.querySelector('#brush-size-select') && UI_STRINGS.tooltips['brush-size-select']) {
      return { key: 'brush-size-select', anchor: ctrlRow };
    }
    if (ctrlRow.querySelector('#setting-c') && UI_STRINGS.tooltips['setting-c']) {
      return { key: 'setting-c', anchor: ctrlRow };
    }
    if (ctrlRow.querySelector('#setting-heat') && UI_STRINGS.tooltips['setting-heat']) {
      return { key: 'setting-heat', anchor: ctrlRow };
    }
  }

  // 9. Match by element or ancestor ID in UI_STRINGS.tooltips
  let curr: HTMLElement | null = el.closest('[id]');
  while (curr) {
    const id = curr.id;
    if (id && UI_STRINGS.tooltips[id]) {
      return { key: id, anchor: curr };
    }
    curr = curr.parentElement ? (curr.parentElement.closest('[id]') as HTMLElement | null) : null;
  }

  return null;
}

/**
 * Initializes the hover tooltip controller on the specified document.
 */
export function initHoverTooltips(
  doc: Document = document,
  delayMs: number = HOVER_TOOLTIP_DELAY_MS,
): HoverTooltipController {
  // Find or create tooltip DOM container
  let tooltipEl = doc.getElementById('ui-hover-tooltip') as HTMLElement | null;
  if (!tooltipEl) {
    tooltipEl = doc.createElement('div') as HTMLElement;
    tooltipEl.id = 'ui-hover-tooltip';
    tooltipEl.className = 'ui-hover-tooltip';
    tooltipEl.setAttribute('role', 'tooltip');
    tooltipEl.setAttribute('aria-hidden', 'true');

    const titleEl = doc.createElement('div');
    titleEl.className = 'ui-hover-tooltip-title';
    const bodyEl = doc.createElement('div');
    bodyEl.className = 'ui-hover-tooltip-body';

    tooltipEl.appendChild(titleEl);
    tooltipEl.appendChild(bodyEl);
    if (doc.body) {
      doc.body.appendChild(tooltipEl);
    } else if (doc.documentElement) {
      doc.documentElement.appendChild(tooltipEl);
    }
  }

  // Strip native title attributes so native browser tooltips don't collide
  const titled = doc.querySelectorAll('[title]');
  titled.forEach((node) => {
    const orig = node.getAttribute('title');
    if (orig) {
      node.setAttribute('data-original-title', orig);
      node.removeAttribute('title');
    }
  });

  let timerId: ReturnType<typeof setTimeout> | null = null;
  let pendingTarget: ResolvedTooltipTarget | null = null;
  let activeKey: string | null = null;
  let lastX = 0;
  let lastY = 0;

  function hideTooltip(): void {
    if (timerId !== null) {
      clearTimeout(timerId);
      timerId = null;
    }
    activeKey = null;
    if (tooltipEl) {
      tooltipEl.classList.remove('visible');
      tooltipEl.setAttribute('aria-hidden', 'true');
    }
  }

  function showTooltip(resolved: ResolvedTooltipTarget, clientX: number, clientY: number): void {
    const info = UI_STRINGS.tooltips[resolved.key];
    if (!info || !tooltipEl) return;

    const titleEl = tooltipEl.querySelector('.ui-hover-tooltip-title');
    const bodyEl = tooltipEl.querySelector('.ui-hover-tooltip-body');
    if (titleEl) titleEl.textContent = info.title;
    if (bodyEl) bodyEl.textContent = info.body;

    activeKey = resolved.key;
    tooltipEl.setAttribute('aria-hidden', 'false');
    tooltipEl.classList.add('visible');

    // Position tooltip near anchor element
    const anchorRect = resolved.anchor.getBoundingClientRect
      ? resolved.anchor.getBoundingClientRect()
      : { left: clientX, top: clientY, right: clientX, bottom: clientY, width: 0, height: 0 };
    const win = (doc.defaultView || (typeof window !== 'undefined' ? window : null)) as Window | null;
    const innerW = win?.innerWidth || 1024;
    const innerH = win?.innerHeight || 768;

    const tipRect = tooltipEl.getBoundingClientRect
      ? tooltipEl.getBoundingClientRect()
      : { width: 240, height: 80 };
    const tipW = tipRect.width || 240;
    const tipH = tipRect.height || 80;

    // Default below the anchor, flipping above if near bottom edge
    let top = anchorRect.bottom + 6;
    if (top + tipH > innerH - 8) {
      top = anchorRect.top - tipH - 6;
    }
    let left = anchorRect.left;

    // Viewport clamping
    left = Math.max(8, Math.min(innerW - tipW - 8, left));
    top = Math.max(8, Math.min(innerH - tipH - 8, top));

    tooltipEl.style.left = `${Math.round(left)}px`;
    tooltipEl.style.top = `${Math.round(top)}px`;
  }

  function onPointerMove(e: Event): void {
    const pe = e as PointerEvent | MouseEvent;
    const resolved = resolveTooltipTarget(pe.target);
    if (!resolved) {
      hideTooltip();
      pendingTarget = null;
      return;
    }

    if (resolved.anchor.hasAttribute('title')) {
      const orig = resolved.anchor.getAttribute('title');
      if (orig) {
        resolved.anchor.setAttribute('data-original-title', orig);
        resolved.anchor.removeAttribute('title');
      }
    }

    const dist = Math.hypot(pe.clientX - lastX, pe.clientY - lastY);
    if (!pendingTarget || pendingTarget.key !== resolved.key || dist > STATIONARY_TOLERANCE_PX) {
      hideTooltip();
      pendingTarget = resolved;
      lastX = pe.clientX;
      lastY = pe.clientY;
      timerId = setTimeout(() => {
        showTooltip(resolved, lastX, lastY);
      }, delayMs);
    }
  }

  function onDismiss(): void {
    hideTooltip();
    pendingTarget = null;
  }

  function onKeyDown(e: Event): void {
    if ((e as KeyboardEvent).key === 'Escape') {
      onDismiss();
    }
  }

  doc.addEventListener('pointermove', onPointerMove);
  doc.addEventListener('pointerdown', onDismiss);
  doc.addEventListener('wheel', onDismiss);
  doc.addEventListener('scroll', onDismiss, true);
  doc.addEventListener('keydown', onKeyDown);
  if (doc.documentElement && typeof doc.documentElement.addEventListener === 'function') {
    doc.documentElement.addEventListener('pointerleave', onDismiss);
  }

  function destroy(): void {
    doc.removeEventListener('pointermove', onPointerMove);
    doc.removeEventListener('pointerdown', onDismiss);
    doc.removeEventListener('wheel', onDismiss);
    doc.removeEventListener('scroll', onDismiss, true);
    doc.removeEventListener('keydown', onKeyDown);
    if (doc.documentElement && typeof doc.documentElement.removeEventListener === 'function') {
      doc.documentElement.removeEventListener('pointerleave', onDismiss);
    }
    hideTooltip();
    pendingTarget = null;
    if (tooltipEl && tooltipEl.parentNode) {
      tooltipEl.parentNode.removeChild(tooltipEl);
    }
  }

  return {
    destroy,
    isVisible: () => activeKey !== null,
    getActiveKey: () => activeKey,
  };
}
