// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/fallbackExplorer.ts — Read-only curriculum explorer, canonical `<optgroup>` lesson pathway taxonomy, static y-up 2D Canvas circuit preview, and shared ARIA live announcement formatters for browsers without WebGPU.
 * @scope Owns `ExperimentPathwayGroup`, `EXPERIMENT_PATHWAY_GROUPS`, `FALLBACK_PATHWAY_LABEL`, `FALLBACK_PREVIEW_BADGE_TEXT`, `resolveExperimentPathwayGroup`, `SelectNodeLike`, `SelectElementLike`, `SelectDocumentLike`, `populateExperimentSelect`, `formatStepAnnouncement`, `formatPredictionAnnouncement`, `FallbackViewRect`, `FallbackPreviewState`, `Canvas2DLike`, `clampFallbackDpr`, `buildFallbackPreviewState`, `renderFallbackCircuitCanvas`, `FallbackExplorerController`, `MountFallbackExplorerOptions`, and `mountFallbackExplorer`.
 * @anti-scope Must never import WebGPU engine/device modules, `src/ui/app.ts`, or `src/ui/sessionController.ts`; must never instantiate a CPU time-stepping physics solver (ADR-0021); must never mutate `MATERIALS` or `STAGE1_EXPERIMENTS`; must never write unsanitized HTML to `innerHTML`; must never read `localStorage` or URL hash state.
 * @invariants
 * - THE fallbackExplorer module SHALL group all 14 `STAGE1_EXPERIMENTS` presets into 5 ordered `<optgroup>` tiers (`Foundations`, `Passives & Fields`, `Semiconductors & Devices`, `Filters`, `Open Sandbox`) and append `Other Experiments` only when an unlisted preset ID is supplied.
 * - WHEN `populateExperimentSelect` populates a `<select>` element, THE fallbackExplorer module SHALL clear existing children and build `<optgroup>` and `<option>` nodes strictly via DOM creation and `textContent` (`0` `innerHTML` writes).
 * - WHEN `buildFallbackPreviewState` constructs a static preview for step `activeStepIndex`, THE fallbackExplorer module SHALL clone a fresh `Scene` from `preset.buildScene()`, apply cumulative `steps[0..activeStepIndex].cellPatches` via `applyPatchMaterials`, carry `sourceVoltage` only when defined, guard `switchClosed` with `typeof === 'boolean'` so omitted values never open closed switches, and resolve `step.probes ?? preset.defaultProbes`.
 * - WHEN `renderFallbackCircuitCanvas` renders the static preview, THE fallbackExplorer module SHALL clamp DPR to `[0.5, 2.0]`, project continuous y-up coordinates with `j = 0` at the bottom and `j = height - 1` at the top, color contacts using effective signed `scene.source.voltage`, color switches by `scene.switchOpen`, and draw ordinal probe overlays via `resolveProbeColors`.
 * - WHEN `mountFallbackExplorer` mounts `#fallback-explorer` inside `#webgpu-fallback`, THE fallbackExplorer module SHALL place it idempotently as a sibling after `.fallback-box`, initialize at `'f2-field-before-flow'` step `0` ignoring storage and `#e=` hashes, sanitize every callout `bodyHtml` through `sanitizeInlineHtml`, display `#fallback-prediction-card` whenever `preset.prediction` exists using `textContent`, and emit plain-text step/prediction live announcements.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/UI-UX-SPEC.md
 */

import { MaterialCode, type Scene } from '../sim/scene.js';
import { applyPatchMaterials } from '../sim/morph.js';
import {
  STAGE1_EXPERIMENTS,
  type ExperimentPreset,
  type LessonCallout,
  type LessonStep,
} from './experiments.js';
import { resolveProbeColors, type Probe } from './probes.js';
import { sanitizeInlineHtml } from './sanitizeHtml.js';

export interface ExperimentPathwayGroup {
  readonly label: string;
  readonly presetIds: readonly string[];
}

export const FALLBACK_PATHWAY_LABEL = 'Other Experiments';

export const FALLBACK_PREVIEW_BADGE_TEXT =
  'Static Circuit Preview (WebGPU required for live particle simulation)';

export const EXPERIMENT_PATHWAY_GROUPS: readonly ExperimentPathwayGroup[] = Object.freeze([
  Object.freeze({
    label: 'Foundations',
    presetIds: Object.freeze([
      'f1-materials-first-principles',
      'f2-field-before-flow',
      'f1-wide-vs-narrow',
    ]),
  }),
  Object.freeze({
    label: 'Passives & Fields',
    presetIds: Object.freeze([
      'f3-energy-through-field',
      'f4-capacitor',
      'f5-inductor',
      'f6-metal-temperature',
    ]),
  }),
  Object.freeze({
    label: 'Semiconductors & Devices',
    presetIds: Object.freeze([
      'f7-silicon-temperature',
      'f7b-extrinsic-doping',
      'f8-pn-diode',
      'f9-mosfet-transistor',
    ]),
  }),
  Object.freeze({
    label: 'Filters',
    presetIds: Object.freeze([
      'f10-rc-lowpass',
      'f11-rc-highpass',
    ]),
  }),
  Object.freeze({
    label: 'Open Sandbox',
    presetIds: Object.freeze(['sandbox-editor']),
  }),
]);

const EXPERIMENT_PATHWAY_BY_ID: Record<string, string> = Object.create(null);
for (const group of EXPERIMENT_PATHWAY_GROUPS) {
  for (const id of group.presetIds) {
    EXPERIMENT_PATHWAY_BY_ID[id] = group.label;
  }
}

/**
 * Resolves the canonical `<optgroup>` pathway tier label for a preset ID,
 * falling back to `FALLBACK_PATHWAY_LABEL` for unlisted/custom presets.
 */
export function resolveExperimentPathwayGroup(presetId: string): string {
  return EXPERIMENT_PATHWAY_BY_ID[presetId] ?? FALLBACK_PATHWAY_LABEL;
}

export interface SelectNodeLike {
  value?: string;
  label?: string;
  textContent?: string | null;
  selected?: boolean;
  setAttribute?: (name: string, value: string) => void;
  appendChild?: (child: never) => unknown;
}

export interface SelectElementLike extends SelectNodeLike {
  firstChild?: unknown;
  children?: ArrayLike<unknown>;
  removeChild?: (child: never) => unknown;
  replaceChildren?: (...nodes: never[]) => void;
  innerHTML?: string;
}

export interface SelectDocumentLike {
  createElement(tag: string): unknown;
}

function clearSelectChildren(el: SelectElementLike): void {
  if (typeof el.replaceChildren === 'function') {
    (el.replaceChildren as () => void)();
    return;
  }
  if (typeof el.removeChild === 'function') {
    const remove = el.removeChild as (child: unknown) => unknown;
    while (el.firstChild) {
      remove.call(el, el.firstChild);
    }
    return;
  }
  if (Array.isArray(el.children)) {
    el.children.length = 0;
  }
}

/**
 * Populates a `<select>` element with progressive `<optgroup>` tiers via
 * DOM creation and `textContent` (`0` `innerHTML` writes).
 */
export function populateExperimentSelect(
  selectEl: SelectElementLike | null | undefined,
  presets: readonly ExperimentPreset[],
  selectedId: string,
  doc?: SelectDocumentLike | null,
): void {
  if (!selectEl) return;
  const targetDoc =
    doc ?? (typeof document !== 'undefined' ? (document as unknown as SelectDocumentLike) : null);
  if (!targetDoc || typeof targetDoc.createElement !== 'function') return;

  clearSelectChildren(selectEl);

  const buckets = new Map<string, ExperimentPreset[]>();
  for (const group of EXPERIMENT_PATHWAY_GROUPS) {
    buckets.set(group.label, []);
  }
  const fallbackPresets: ExperimentPreset[] = [];

  for (const preset of presets) {
    const label = resolveExperimentPathwayGroup(preset.id);
    if (label === FALLBACK_PATHWAY_LABEL) {
      fallbackPresets.push(preset);
    } else {
      let list = buckets.get(label);
      if (!list) {
        list = [];
        buckets.set(label, list);
      }
      list.push(preset);
    }
  }

  const orderedGroups: Array<{ label: string; items: ExperimentPreset[] }> = [];
  for (const group of EXPERIMENT_PATHWAY_GROUPS) {
    const items = buckets.get(group.label) ?? [];
    if (items.length > 0) {
      orderedGroups.push({ label: group.label, items });
    }
  }
  if (fallbackPresets.length > 0) {
    orderedGroups.push({ label: FALLBACK_PATHWAY_LABEL, items: fallbackPresets });
  }

  let matchedSelected = false;
  for (const { label, items } of orderedGroups) {
    const optgroup = targetDoc.createElement('optgroup') as SelectNodeLike;
    optgroup.label = label;
    optgroup.setAttribute?.('label', label);
    for (const preset of items) {
      const option = targetDoc.createElement('option') as SelectNodeLike;
      option.value = preset.id;
      option.textContent = preset.title;
      option.setAttribute?.('value', preset.id);
      if (preset.id === selectedId) {
        option.selected = true;
        option.setAttribute?.('selected', '');
        matchedSelected = true;
      }
      (optgroup.appendChild as ((child: unknown) => unknown) | undefined)?.call(optgroup, option);
    }
    (selectEl.appendChild as ((child: unknown) => unknown) | undefined)?.call(selectEl, optgroup);
  }

  if (matchedSelected) {
    selectEl.value = selectedId;
  } else if (presets.length > 0) {
    selectEl.value = presets[0].id;
  }
}

/**
 * Formats a concise plain-text polite live-region announcement for user-initiated step changes.
 */
export function formatStepAnnouncement(
  stepIndex: number,
  totalSteps: number,
  label: string,
): string {
  const safeTotal = Math.max(1, Math.floor(totalSteps));
  const safeIdx = Math.max(0, Math.min(safeTotal - 1, Math.floor(stepIndex)));
  const trimmed = label.trim();
  return trimmed
    ? `Step ${safeIdx + 1} of ${safeTotal}: ${trimmed}`
    : `Step ${safeIdx + 1} of ${safeTotal}`;
}

/**
 * Formats a concise plain-text polite live-region announcement when a prediction option is selected.
 */
export function formatPredictionAnnouncement(
  isCorrect: boolean,
  explanation: string,
): string {
  const prefix = isCorrect ? 'Prediction correct.' : 'Prediction revealed.';
  const trimmed = explanation.trim();
  return trimmed ? `${prefix} ${trimmed}` : prefix;
}

export interface FallbackViewRect {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface FallbackPreviewState {
  preset: ExperimentPreset;
  stepIndex: number;
  totalSteps: number;
  step: LessonStep | null;
  scene: Scene;
  probes: Probe[];
  viewRect: FallbackViewRect;
  callouts: LessonCallout[];
  guidance: string;
}

export interface Canvas2DLike {
  fillStyle: string | CanvasGradient | CanvasPattern;
  strokeStyle: string | CanvasGradient | CanvasPattern;
  lineWidth: number;
  font: string;
  textAlign: CanvasTextAlign | string;
  textBaseline: CanvasTextBaseline | string;
  fillRect(x: number, y: number, w: number, h: number): void;
  strokeRect?(x: number, y: number, w: number, h: number): void;
  beginPath?(): void;
  moveTo?(x: number, y: number): void;
  lineTo?(x: number, y: number): void;
  arc?(x: number, y: number, r: number, startAngle: number, endAngle: number): void;
  stroke?(): void;
  fill?(): void;
  fillText?(text: string, x: number, y: number): void;
  setLineDash?(segments: number[]): void;
  save?(): void;
  restore?(): void;
  setTransform?(a: number, b: number, c: number, d: number, e: number, f: number): void;
  scale?(x: number, y: number): void;
  measureText?(text: string): { width: number };
}

/**
 * Clamps canvas DPR for the static fallback preview to `[0.5, 2.0]` (ADR-0014).
 */
export function clampFallbackDpr(rawDpr: number): number {
  const safe = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  return Math.min(Math.max(safe, 0.5), 2.0);
}

const DEFAULT_FALLBACK_PRESET_ID = 'f2-field-before-flow';

function resolvePreset(
  presetOrId: string | ExperimentPreset,
  presets: readonly ExperimentPreset[] = STAGE1_EXPERIMENTS,
): ExperimentPreset {
  if (typeof presetOrId !== 'string') {
    return presetOrId;
  }
  const found = presets.find((p) => p.id === presetOrId);
  if (found) return found;
  const canonical = STAGE1_EXPERIMENTS.find((p) => p.id === presetOrId);
  if (canonical) return canonical;
  return (
    presets.find((p) => p.id === DEFAULT_FALLBACK_PRESET_ID) ??
    STAGE1_EXPERIMENTS.find((p) => p.id === DEFAULT_FALLBACK_PRESET_ID) ??
    presets[0] ??
    STAGE1_EXPERIMENTS[0]
  );
}

/**
 * Builds a static, solver-free preview snapshot by cloning `preset.buildScene()` and applying
 * cumulative `steps[0..activeStepIndex]` material patches, optional `sourceVoltage`, and
 * optional boolean `switchClosed` overrides without mutating global material tables or presets.
 */
export function buildFallbackPreviewState(
  presetOrId: string | ExperimentPreset,
  stepIndex: number = 0,
  presets?: readonly ExperimentPreset[],
): FallbackPreviewState {
  const preset = resolvePreset(presetOrId, presets);
  const scene = preset.buildScene();
  const steps = preset.steps ?? [];
  const totalSteps = steps.length;
  let activeStepIndex = 0;
  let step: LessonStep | null = null;

  if (totalSteps > 0) {
    activeStepIndex = Math.max(0, Math.min(totalSteps - 1, Math.floor(stepIndex)));
    for (let s = 0; s <= activeStepIndex; s++) {
      const st = steps[s];
      if (st?.cellPatches && st.cellPatches.length > 0) {
        applyPatchMaterials(scene, st.cellPatches);
      }
      if (typeof st?.sourceVoltage === 'number') {
        scene.source.voltage = st.sourceVoltage;
      }
      if (typeof st?.switchClosed === 'boolean') {
        scene.switchOpen = !st.switchClosed;
      }
    }
    step = steps[activeStepIndex] ?? null;
  }

  const probes = step?.probes ? [...step.probes] : [...preset.defaultProbes];
  const viewRect: FallbackViewRect = step?.cameraRect
    ? {
        x0: step.cameraRect.x0,
        y0: step.cameraRect.y0,
        x1: step.cameraRect.x1,
        y1: step.cameraRect.y1,
      }
    : { x0: 0, y0: 0, x1: scene.width, y1: scene.height };
  const callouts = step?.callouts ? [...step.callouts] : [];

  return {
    preset,
    stepIndex: activeStepIndex,
    totalSteps,
    step,
    scene,
    probes,
    viewRect,
    callouts,
    guidance: preset.guidance,
  };
}

const MATERIAL_FILL_COLORS: Partial<Record<MaterialCode, string>> = {
  [MaterialCode.Metal]: '#334155',
  [MaterialCode.Insulator]: '#312E81',
  [MaterialCode.Silicon]: '#1E293B',
  [MaterialCode.Donor]: '#243E8A',
  [MaterialCode.Acceptor]: '#4C2A76',
};

function drawBadge(
  ctx: Canvas2DLike,
  text: string,
  x: number,
  y: number,
  color: string,
  maxW: number,
  maxH: number,
): void {
  if (!ctx.fillText) return;
  const approxW = Math.max(24, text.length * 6.5 + 10);
  const boxH = 16;
  const bx = Math.max(4, Math.min(maxW - approxW - 4, x - approxW * 0.5));
  const by = Math.max(4, Math.min(maxH - boxH - 4, y - boxH * 0.5));
  ctx.fillStyle = 'rgba(11, 16, 32, 0.88)';
  ctx.fillRect(bx, by, approxW, boxH);
  if (ctx.strokeRect) {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, by, approxW, boxH);
  }
  ctx.fillStyle = color;
  ctx.font = 'bold 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + approxW * 0.5, by + boxH * 0.5 + 0.5);
}

/**
 * Draws a static y-up (`j = 0` bottom, `j = height - 1` top) 2D Canvas circuit preview
 * with explicit material, switch, signed-contact, and ordinal probe overlays.
 */
export function renderFallbackCircuitCanvas(
  ctx: Canvas2DLike,
  state: FallbackPreviewState,
  widthCss: number,
  heightCss: number,
  dpr: number = 1,
): void {
  const safeW = Math.max(1, widthCss);
  const safeH = Math.max(1, heightCss);
  const safeDpr = clampFallbackDpr(dpr);
  const { scene, viewRect, probes } = state;

  if (typeof ctx.save === 'function') ctx.save();
  if (typeof ctx.setTransform === 'function') {
    ctx.setTransform(safeDpr, 0, 0, safeDpr, 0, 0);
  }

  ctx.fillStyle = '#0B1020';
  ctx.fillRect(0, 0, safeW, safeH);

  const viewX0 = viewRect.x0;
  const viewY0 = viewRect.y0;
  const viewX1 = viewRect.x1;
  const viewY1 = viewRect.y1;
  const viewW = Math.max(1e-6, viewX1 - viewX0);
  const viewH = Math.max(1e-6, viewY1 - viewY0);

  const margin = 12;
  const availW = Math.max(1, safeW - margin * 2);
  const availH = Math.max(1, safeH - margin * 2);
  const scale = Math.min(availW / viewW, availH / viewH);
  const padX = (safeW - viewW * scale) * 0.5;
  const padY = (safeH - viewH * scale) * 0.5;

  const iStart = Math.max(0, Math.floor(viewX0));
  const iEnd = Math.min(scene.width - 1, Math.ceil(viewX1) - 1);
  const jStart = Math.max(0, Math.floor(viewY0));
  const jEnd = Math.min(scene.height - 1, Math.ceil(viewY1) - 1);

  const sourceVoltage = scene.source.voltage;
  const isNeutralVoltage = Math.abs(sourceVoltage) < 1e-6;
  const drawGlyphs = scale >= 7;

  // Frame the active world view rect
  if (ctx.strokeRect) {
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.28)';
    ctx.lineWidth = 1;
    ctx.strokeRect(padX, padY, viewW * scale, viewH * scale);
  }

  for (let j = jStart; j <= jEnd; j++) {
    const screenY = padY + (viewY1 - (j + 1)) * scale;
    const rowOffset = j * scene.width;
    for (let i = iStart; i <= iEnd; i++) {
      const code = scene.materials[rowOffset + i] as MaterialCode;
      if (code === MaterialCode.Vacuum) continue;

      const screenX = padX + (i - viewX0) * scale;
      let fill = MATERIAL_FILL_COLORS[code] ?? '#334155';
      let glyph: string | null = null;
      let glyphColor = '#F8FAFC';

      if (code === MaterialCode.Switch) {
        fill = scene.switchOpen ? '#D97706' : '#059669';
      } else if (code === MaterialCode.ContactPlus || code === MaterialCode.ContactMinus) {
        if (isNeutralVoltage) {
          fill = '#475569';
        } else {
          const isPositivePad =
            (code === MaterialCode.ContactPlus && sourceVoltage > 0) ||
            (code === MaterialCode.ContactMinus && sourceVoltage < 0);
          fill = isPositivePad ? '#B91C1C' : '#1D4ED8';
          glyph = isPositivePad ? '+' : '−';
          glyphColor = '#F8FAFC';
        }
      } else if (code === MaterialCode.Donor) {
        glyph = '+';
        glyphColor = '#7CD4FD';
      } else if (code === MaterialCode.Acceptor) {
        glyph = '−';
        glyphColor = '#FD7C8F';
      }

      ctx.fillStyle = fill;
      ctx.fillRect(screenX, screenY, Math.max(1, scale + 0.25), Math.max(1, scale + 0.25));

      if (scale >= 6 && ctx.strokeRect) {
        ctx.strokeStyle = 'rgba(15, 23, 42, 0.45)';
        ctx.lineWidth = 0.75;
        ctx.strokeRect(screenX, screenY, scale, scale);
      }

      if (drawGlyphs && glyph && ctx.fillText) {
        ctx.fillStyle = glyphColor;
        ctx.font = `bold ${Math.max(8, Math.min(13, Math.floor(scale * 0.72)))}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(glyph, screenX + scale * 0.5, screenY + scale * 0.5 + 0.5);
      }
    }
  }

  // Ordinal probe overlays
  const probeColors = resolveProbeColors(probes);
  const toScreenX = (wx: number) => padX + (wx - viewX0) * scale;
  const toScreenY = (wy: number) => padY + (viewY1 - wy) * scale;

  let vOrd = 0;
  let iOrd = 0;
  let tOrd = 0;

  for (let pIdx = 0; pIdx < probes.length; pIdx++) {
    const probe = probes[pIdx];
    const color = probeColors[pIdx];

    if (probe.type === 'voltmeter') {
      vOrd++;
      const x1 = toScreenX(probe.ax);
      const y1 = toScreenY(probe.ay);
      const x2 = toScreenX(probe.bx);
      const y2 = toScreenY(probe.by);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash?.([4, 3]);
      ctx.beginPath?.();
      ctx.moveTo?.(x1, y1);
      ctx.lineTo?.(x2, y2);
      ctx.stroke?.();
      ctx.setLineDash?.([]);

      for (const [px, py] of [
        [x1, y1],
        [x2, y2],
      ]) {
        ctx.fillStyle = color;
        ctx.beginPath?.();
        ctx.arc?.(px, py, 3.5, 0, Math.PI * 2);
        ctx.fill?.();
      }
      const label = probe.label || `V_${vOrd}`;
      drawBadge(ctx, label, (x1 + x2) * 0.5, (y1 + y2) * 0.5 - 12, color, safeW, safeH);
    } else if (probe.type === 'ammeter') {
      iOrd++;
      const x1 = toScreenX(probe.x0);
      const y1 = toScreenY(probe.y0);
      const x2 = toScreenX(probe.x1);
      const y2 = toScreenY(probe.y1);

      ctx.strokeStyle = color;
      ctx.lineWidth = 2.5;
      ctx.setLineDash?.([]);
      ctx.beginPath?.();
      ctx.moveTo?.(x1, y1);
      ctx.lineTo?.(x2, y2);
      ctx.stroke?.();

      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const dx = x2 - x1;
      const dy = y2 - y1;
      const len = Math.max(1e-6, Math.hypot(dx, dy));
      const nx = -dy / len;
      const ny = dx / len;
      ctx.beginPath?.();
      ctx.moveTo?.(mx, my);
      ctx.lineTo?.(mx + nx * 10, my + ny * 10);
      ctx.stroke?.();

      const label = probe.label || `I_${iOrd}`;
      drawBadge(ctx, label, mx + nx * 14, my + ny * 14 - 8, color, safeW, safeH);
    } else {
      tOrd++;
      const rx = probe.rx ?? probe.radius ?? 2;
      const ry = probe.ry ?? probe.radius ?? 2;
      const left = toScreenX(probe.x - rx);
      const top = toScreenY(probe.y + ry);
      const w = Math.max(6, rx * 2 * scale);
      const h = Math.max(6, ry * 2 * scale);

      ctx.strokeStyle = color;
      ctx.lineWidth = 1.75;
      ctx.setLineDash?.([4, 2]);
      ctx.strokeRect?.(left, top, w, h);
      ctx.setLineDash?.([]);

      const label = probe.label || `T_${tOrd}`;
      drawBadge(ctx, label, left + w * 0.5, top - 10, color, safeW, safeH);
    }
  }

  if (typeof ctx.restore === 'function') ctx.restore();
}

export interface MountFallbackExplorerOptions {
  initialPresetId?: string;
  presets?: readonly ExperimentPreset[];
  onAnnounce?: (message: string) => void;
}

export interface FallbackExplorerController {
  setPreset(presetId: string, stepIndex?: number): FallbackPreviewState;
  setStep(stepIndex: number): FallbackPreviewState;
  getState(): FallbackPreviewState;
  renderCanvas(): void;
}

function clearElementChildren(el: HTMLElement): void {
  if (typeof el.replaceChildren === 'function') {
    el.replaceChildren();
    return;
  }
  while (el.firstChild) {
    el.removeChild(el.firstChild);
  }
}

const LEGEND_ITEMS: ReadonlyArray<{ label: string; color: string; glyph?: string }> = [
  { label: 'Metal', color: '#334155' },
  { label: 'Insulator', color: '#312E81' },
  { label: 'Silicon', color: '#1E293B' },
  { label: 'Donor (+)', color: '#243E8A', glyph: '+' },
  { label: 'Acceptor (−)', color: '#4C2A76', glyph: '−' },
  { label: '+ Contact', color: '#B91C1C', glyph: '+' },
  { label: '− Contact', color: '#1D4ED8', glyph: '−' },
  { label: 'Switch Open', color: '#D97706' },
  { label: 'Switch Closed', color: '#059669' },
];

/**
 * Mounts the read-only curriculum explorer inside `#webgpu-fallback` as a sibling
 * `<section id="fallback-explorer">` after `.fallback-box`. Safe and idempotent on repeat calls.
 */
export function mountFallbackExplorer(
  doc?: Document | null,
  options?: MountFallbackExplorerOptions,
): FallbackExplorerController | null {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return null;

  const fallbackRoot = targetDoc.getElementById('webgpu-fallback');
  if (!fallbackRoot) return null;

  const presets = options?.presets ?? STAGE1_EXPERIMENTS;
  if (presets.length === 0) return null;

  let section = targetDoc.getElementById('fallback-explorer') as HTMLElement | null;
  if (!section) {
    section = targetDoc.createElement('section');
    section.id = 'fallback-explorer';
    section.className = 'fallback-explorer';
    section.setAttribute('aria-label', 'Read-Only Curriculum Explorer');
    fallbackRoot.appendChild(section);
  }
  section.hidden = false;
  clearElementChildren(section);

  const announce = (message: string): void => {
    const trimmed = message.trim();
    if (!trimmed) return;
    if (options?.onAnnounce) {
      options.onAnnounce(trimmed);
      return;
    }
    const announcer = targetDoc.getElementById('a11y-live-announcer');
    if (announcer) {
      announcer.textContent = trimmed;
    }
  };

  // Top controls bar
  const toolbar = targetDoc.createElement('div');
  toolbar.className = 'fallback-toolbar';

  const selectWrap = targetDoc.createElement('label');
  selectWrap.className = 'fallback-select-wrap';
  selectWrap.htmlFor = 'fallback-preset-select';
  const selectLabel = targetDoc.createElement('span');
  selectLabel.className = 'fallback-select-label';
  selectLabel.textContent = 'Lesson';
  const presetSelect = targetDoc.createElement('select');
  presetSelect.id = 'fallback-preset-select';
  presetSelect.setAttribute('aria-label', 'Select curriculum lesson for static preview');
  selectWrap.appendChild(selectLabel);
  selectWrap.appendChild(presetSelect);

  const previewBadge = targetDoc.createElement('span');
  previewBadge.id = 'fallback-preview-badge';
  previewBadge.className = 'fallback-preview-badge';
  previewBadge.textContent = FALLBACK_PREVIEW_BADGE_TEXT;

  toolbar.appendChild(selectWrap);
  toolbar.appendChild(previewBadge);
  section.appendChild(toolbar);

  // Step navigation bar (hidden on stepless presets)
  const stepBar = targetDoc.createElement('div');
  stepBar.id = 'fallback-step-bar';
  stepBar.className = 'fallback-step-bar';
  stepBar.setAttribute('role', 'navigation');
  stepBar.setAttribute('aria-label', 'Lesson steps');
  section.appendChild(stepBar);

  // Responsive 2-col desktop / 1-col mobile grid
  const grid = targetDoc.createElement('div');
  grid.className = 'fallback-explorer-grid';

  const previewPane = targetDoc.createElement('div');
  previewPane.className = 'fallback-preview-pane';
  const canvasWrap = targetDoc.createElement('div');
  canvasWrap.className = 'fallback-canvas-wrap';
  const previewCanvas = targetDoc.createElement('canvas');
  previewCanvas.id = 'fallback-preview-canvas';
  previewCanvas.setAttribute('role', 'img');
  previewCanvas.setAttribute('aria-label', 'Static circuit layout preview');
  canvasWrap.appendChild(previewCanvas);
  previewPane.appendChild(canvasWrap);

  const legend = targetDoc.createElement('div');
  legend.className = 'fallback-legend';
  legend.setAttribute('aria-label', 'Circuit material legend');
  for (const item of LEGEND_ITEMS) {
    const chip = targetDoc.createElement('span');
    chip.className = 'fallback-legend-item';
    const swatch = targetDoc.createElement('span');
    swatch.className = 'fallback-legend-swatch';
    swatch.style.background = item.color;
    swatch.textContent = item.glyph ?? '';
    const txt = targetDoc.createElement('span');
    txt.textContent = item.label;
    chip.appendChild(swatch);
    chip.appendChild(txt);
    legend.appendChild(chip);
  }
  previewPane.appendChild(legend);

  const infoPane = targetDoc.createElement('div');
  infoPane.className = 'fallback-info-pane';

  const titleEl = targetDoc.createElement('h3');
  titleEl.id = 'fallback-lesson-title';
  const subtitleEl = targetDoc.createElement('p');
  subtitleEl.id = 'fallback-lesson-subtitle';
  subtitleEl.className = 'fallback-lesson-subtitle';
  const guidanceEl = targetDoc.createElement('p');
  guidanceEl.id = 'fallback-guidance';
  guidanceEl.className = 'fallback-guidance';
  const calloutsEl = targetDoc.createElement('div');
  calloutsEl.id = 'fallback-callouts';
  calloutsEl.className = 'fallback-callouts';

  const predictionCard = targetDoc.createElement('div');
  predictionCard.id = 'fallback-prediction-card';
  predictionCard.className = 'fallback-prediction-card';
  const predHeading = targetDoc.createElement('h4');
  predHeading.textContent = 'Check Your Intuition';
  const predPrompt = targetDoc.createElement('p');
  predPrompt.id = 'fallback-prediction-prompt';
  const predOptions = targetDoc.createElement('div');
  predOptions.id = 'fallback-prediction-options';
  predOptions.className = 'fallback-prediction-options';
  const predExplanation = targetDoc.createElement('div');
  predExplanation.id = 'fallback-prediction-explanation';
  predExplanation.className = 'fallback-prediction-explanation';
  predExplanation.hidden = true;

  predictionCard.appendChild(predHeading);
  predictionCard.appendChild(predPrompt);
  predictionCard.appendChild(predOptions);
  predictionCard.appendChild(predExplanation);

  infoPane.appendChild(titleEl);
  infoPane.appendChild(subtitleEl);
  infoPane.appendChild(guidanceEl);
  infoPane.appendChild(calloutsEl);
  infoPane.appendChild(predictionCard);

  grid.appendChild(previewPane);
  grid.appendChild(infoPane);
  section.appendChild(grid);

  let currentState = buildFallbackPreviewState(
    options?.initialPresetId ?? DEFAULT_FALLBACK_PRESET_ID,
    0,
    presets,
  );
  let predictionChoice: number | null = null;

  populateExperimentSelect(
    presetSelect as unknown as SelectElementLike,
    presets,
    currentState.preset.id,
    targetDoc as unknown as SelectDocumentLike,
  );

  const renderCanvas = (): void => {
    const rawW = previewCanvas.clientWidth || canvasWrap.clientWidth || 640;
    const widthCss = Math.max(240, rawW);
    const aspect = currentState.scene.height / Math.max(1, currentState.scene.width);
    const heightCss = Math.max(180, Math.min(420, Math.round(widthCss * aspect)));
    const dpr = clampFallbackDpr(
      typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1,
    );
    previewCanvas.width = Math.round(widthCss * dpr);
    previewCanvas.height = Math.round(heightCss * dpr);
    previewCanvas.style.width = `${widthCss}px`;
    previewCanvas.style.height = `${heightCss}px`;
    const ctx =
      typeof previewCanvas.getContext === 'function' ? previewCanvas.getContext('2d') : null;
    if (ctx) {
      renderFallbackCircuitCanvas(ctx as unknown as Canvas2DLike, currentState, widthCss, heightCss, dpr);
    }
    const stepText = currentState.step
      ? `, step ${currentState.stepIndex + 1} of ${currentState.totalSteps}: ${currentState.step.label}`
      : '';
    previewCanvas.setAttribute(
      'aria-label',
      `Static circuit preview for ${currentState.preset.title}${stepText}`,
    );
  };

  const renderStepBar = (): void => {
    clearElementChildren(stepBar);
    if (currentState.totalSteps === 0) {
      stepBar.hidden = true;
      return;
    }
    stepBar.hidden = false;

    const prevBtn = targetDoc.createElement('button');
    prevBtn.id = 'btn-fallback-step-prev';
    prevBtn.type = 'button';
    prevBtn.className = 'btn-secondary fallback-step-nav';
    prevBtn.textContent = '‹ Prev';
    prevBtn.disabled = currentState.stepIndex <= 0;
    prevBtn.addEventListener('click', () => {
      if (currentState.stepIndex > 0) {
        selectStep(currentState.stepIndex - 1, true);
      }
    });
    stepBar.appendChild(prevBtn);

    const steps = currentState.preset.steps ?? [];
    steps.forEach((step, idx) => {
      const pill = targetDoc.createElement('button');
      pill.type = 'button';
      const isActive = idx === currentState.stepIndex;
      pill.className = `btn-secondary fallback-step-pill${isActive ? ' active' : ''}`;
      pill.dataset.stepIndex = String(idx);
      pill.textContent = step.shortLabel || step.label || `Step ${idx + 1}`;
      pill.title = step.label || `Step ${idx + 1}`;
      if (isActive) {
        pill.setAttribute('aria-current', 'step');
      }
      pill.addEventListener('click', () => {
        selectStep(idx, true);
      });
      stepBar.appendChild(pill);
    });

    const nextBtn = targetDoc.createElement('button');
    nextBtn.id = 'btn-fallback-step-next';
    nextBtn.type = 'button';
    nextBtn.className = 'btn-secondary fallback-step-nav';
    nextBtn.textContent = 'Next ›';
    nextBtn.disabled = currentState.stepIndex >= currentState.totalSteps - 1;
    nextBtn.addEventListener('click', () => {
      if (currentState.stepIndex < currentState.totalSteps - 1) {
        selectStep(currentState.stepIndex + 1, true);
      }
    });
    stepBar.appendChild(nextBtn);
  };

  const renderCallouts = (): void => {
    clearElementChildren(calloutsEl);
    if (currentState.callouts.length === 0) {
      calloutsEl.hidden = true;
      return;
    }
    calloutsEl.hidden = false;
    for (const callout of currentState.callouts) {
      const card = targetDoc.createElement('div');
      card.className = 'fallback-callout-card';
      const heading = targetDoc.createElement('h4');
      heading.textContent = callout.title || 'Step Note';
      const bodyEl = targetDoc.createElement('p');
      bodyEl.innerHTML = sanitizeInlineHtml(callout.bodyHtml);
      card.appendChild(heading);
      card.appendChild(bodyEl);
      calloutsEl.appendChild(card);
    }
  };

  const renderPrediction = (): void => {
    const pred = currentState.preset.prediction;
    if (!pred) {
      predictionCard.hidden = true;
      clearElementChildren(predOptions);
      clearElementChildren(predExplanation);
      predExplanation.hidden = true;
      return;
    }
    predictionCard.hidden = false;
    predPrompt.textContent = pred.prompt;
    clearElementChildren(predOptions);

    pred.options.forEach((opt, idx) => {
      const btn = targetDoc.createElement('button');
      btn.type = 'button';
      const selected = predictionChoice === idx;
      btn.className = `btn-secondary fallback-prediction-opt${selected ? ' selected' : ''}`;
      btn.setAttribute('aria-pressed', selected ? 'true' : 'false');
      btn.textContent = opt;
      btn.addEventListener('click', () => {
        predictionChoice = idx;
        renderPrediction();
        const isCorrect = idx === pred.correctIndex;
        announce(formatPredictionAnnouncement(isCorrect, pred.explanation));
      });
      predOptions.appendChild(btn);
    });

    clearElementChildren(predExplanation);
    if (predictionChoice !== null) {
      predExplanation.hidden = false;
      const isCorrect = predictionChoice === pred.correctIndex;
      const statusEl = targetDoc.createElement('p');
      statusEl.className = `fallback-prediction-status ${isCorrect ? 'correct' : 'incorrect'}`;
      const strong = targetDoc.createElement('strong');
      strong.textContent = isCorrect ? 'Correct! ' : 'Not quite. ';
      statusEl.appendChild(strong);
      const explainSpan = targetDoc.createElement('span');
      explainSpan.textContent = pred.explanation;
      statusEl.appendChild(explainSpan);
      predExplanation.appendChild(statusEl);
    } else {
      predExplanation.hidden = true;
    }
  };

  const renderAll = (): void => {
    titleEl.textContent = currentState.preset.title;
    subtitleEl.textContent = currentState.preset.subtitle;
    guidanceEl.textContent = currentState.guidance;
    presetSelect.value = currentState.preset.id;
    renderStepBar();
    renderCallouts();
    renderPrediction();
    renderCanvas();
  };

  const selectStep = (nextStepIndex: number, shouldAnnounce: boolean): FallbackPreviewState => {
    currentState = buildFallbackPreviewState(currentState.preset, nextStepIndex, presets);
    renderAll();
    if (shouldAnnounce && currentState.step) {
      announce(
        formatStepAnnouncement(
          currentState.stepIndex,
          currentState.totalSteps,
          currentState.step.label,
        ),
      );
    }
    return currentState;
  };

  const selectPreset = (presetId: string, stepIndex = 0): FallbackPreviewState => {
    currentState = buildFallbackPreviewState(presetId, stepIndex, presets);
    predictionChoice = null;
    renderAll();
    return currentState;
  };

  presetSelect.addEventListener('change', () => {
    selectPreset(presetSelect.value, 0);
  });

  if (typeof ResizeObserver !== 'undefined') {
    const ro = new ResizeObserver(() => {
      renderCanvas();
    });
    ro.observe(canvasWrap);
  }

  renderAll();

  return {
    setPreset: selectPreset,
    setStep: (stepIndex: number) => selectStep(stepIndex, true),
    getState: () => currentState,
    renderCanvas,
  };
}
