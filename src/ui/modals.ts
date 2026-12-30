// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/modals.ts — Dialog handlers, form bindings, and live numerical stability telemetry for World Settings, Lesson Authoring, and WebGPU diagnostics.
 * @scope Owns `populateWhyWorldDialog`, `populateWorldSettingsModal`, `updateWorldSettingsLiveStatus`, `applyWorldSettingsModal`, `resetWorldSettingsModal`, `closeWorldSettingsModal`, `populateAuthoringModal`, `applyAuthoringModal`, `closeAuthoringModal`, `hideBootLoadingOverlay`, `renderWebGpuDiagnostic`, `GPU_RECOVERY_BANNER_ID`, `renderGpuRecoveryBanner`, and `hideGpuRecoveryBanner`.
 * @anti-scope Must never mutate physics state without stability validation (`checkStability`); must never bypass modal accessibility contracts (`aria-expanded`, `.showModal()`).
 * @invariants
 * - WHEN `populateWhyWorldDialog` populates `#dialog-why-world`, THE modals module SHALL clear existing children on `#liberties-list`, `#pic-scaling-body`, and `#model-boundary-lists` before appending via `createElement` and `textContent` (`0` `innerHTML` writes), skipping any `null` container safely.
 * - WHEN applying world settings, THE modals module SHALL reject numerical stability violations (`!report.ok`) before mutating `session.world`.
 * - WHEN `dx` changes in world settings, THE modals module SHALL trigger engine rebuilding rather than in-place uniform synchronization.
 * - WHEN `populateWorldSettingsModal` binds `#setting-dx` (`HTMLSelectElement`), THE modals module SHALL include `<option value="0.125">` iff `session.world.dx === 0.125`.
 * - WHEN `renderWebGpuDiagnostic` shows the WebGPU fallback, THE modals module SHALL call `hideBootLoadingOverlay(doc)`, set `document.documentElement.dataset.webgpuFallback = '1'` without setting `dataset.appReady`, and invoke `mountFallbackExplorer(targetDoc)`.
 * - WHEN `applyAuthoringModal` reads authored fields, THE modals module SHALL slice `title` to `MAX_LABEL_CHARS` and `guidance`, prediction `prompt`, `options`, and `explanation` to `MAX_TEXT_FIELD_CHARS`.
 * - WHEN `renderGpuRecoveryBanner` renders `#gpu-recovery-banner`, THE modals module SHALL set `role="alert"`, `aria-live="assertive"`, reuse the banner DOM node with the latest callback stored per button in a `WeakMap`, and keep `#btn-rebuild-gpu-engine` at `minHeight`/`minWidth` `48px`.
 */

import {
  type WorldSettings,
  DEFAULT_WORLD,
  checkStability,
  type StabilityReport,
} from '../sim/world.js';
import type {
  SimulationSession,
} from './sessionController.js';
import {
  CANONICAL_WORLD_SETTINGS_DEFAULTS,
  SETTING_KEY_TO_ID,
} from './sessionController.js';
import type {
  PredictionQuestion,
  ExperimentUIProfile,
} from './experiments.js';
import { MODEL_BOUNDARY_SUMMARY, PIC_SCALING_ROWS, UI_STRINGS } from './strings.js';
import { MAX_LABEL_CHARS, MAX_TEXT_FIELD_CHARS } from './share.js';
import { mountFallbackExplorer } from './fallbackExplorer.js';

export interface WorldSettingsAppLike {
  session: SimulationSession;
  syncWorldParams: (world: WorldSettings) => void;
  rebuildEngines: (fitCamera?: boolean) => Promise<void>;
  closeWorldSettingsModal: (doc?: Document | { getElementById(id: string): unknown } | null) => void;
  updateWorldSettingsLiveStatus: (doc?: Document | { getElementById(id: string): unknown } | null) => StabilityReport;
}

export interface AuthoringAppLike {
  session: SimulationSession;
  closeAuthoringModal: (doc?: Document | { getElementById(id: string): HTMLElement | null } | null) => void;
  applyUIProfile: (profile?: ExperimentUIProfile, doc?: Document | { getElementById(id: string): HTMLElement | null } | null) => void;
}

type WhyWorldElementLike = {
  className?: string;
  textContent?: string | null;
  firstChild?: unknown;
  setAttribute?: (name: string, value: string) => void;
  appendChild?: (child: unknown) => unknown;
  removeChild?: (child: unknown) => unknown;
  replaceChildren?: () => void;
};

type WhyWorldDocumentLike = {
  getElementById(id: string): unknown;
  createElement?(tag: string): unknown;
};

function clearElementChildren(el: WhyWorldElementLike): void {
  if (typeof el.replaceChildren === 'function') {
    el.replaceChildren();
    return;
  }
  while (el.firstChild && typeof el.removeChild === 'function') {
    el.removeChild(el.firstChild);
  }
}

/**
 * Populates `#dialog-why-world` sections (`#liberties-list`, `#pic-scaling-body`,
 * and `#model-boundary-lists`) idempotently using strictly DOM element creation
 * and `textContent` (`0` `innerHTML` writes).
 */
export function populateWhyWorldDialog(
  doc?: Document | WhyWorldDocumentLike | null,
): void {
  const targetDoc =
    (doc as WhyWorldDocumentLike | null | undefined) ??
    ((typeof document !== 'undefined' ? document : null) as Document | null);
  if (!targetDoc || typeof targetDoc.createElement !== 'function') return;

  const createEl = (tag: string): WhyWorldElementLike =>
    targetDoc.createElement!(tag) as WhyWorldElementLike;

  const libertiesList = targetDoc.getElementById('liberties-list') as WhyWorldElementLike | null;
  if (libertiesList && typeof libertiesList.appendChild === 'function') {
    clearElementChildren(libertiesList);
    for (const liberty of UI_STRINGS.liberties) {
      const card = createEl('div');
      card.className = 'liberty-card';

      const heading = createEl('h4');
      heading.textContent = liberty.title;

      const summary = createEl('p');
      summary.className = 'liberty-summary';
      const summaryStrong = createEl('strong');
      summaryStrong.textContent = liberty.summary;
      summary.appendChild?.(summaryStrong);

      const detail = createEl('p');
      detail.className = 'liberty-detail';
      detail.textContent = liberty.detail;

      card.appendChild?.(heading);
      card.appendChild?.(summary);
      card.appendChild?.(detail);
      libertiesList.appendChild(card);
    }
  }

  const scalingBody = targetDoc.getElementById('pic-scaling-body') as WhyWorldElementLike | null;
  if (scalingBody && typeof scalingBody.appendChild === 'function') {
    clearElementChildren(scalingBody);
    for (const row of PIC_SCALING_ROWS) {
      const tr = createEl('tr');

      const paramCell = createEl('td');
      const symbolEl = createEl('code');
      symbolEl.className = 'pic-param-symbol';
      symbolEl.textContent = row.symbol;
      const labelEl = createEl('span');
      labelEl.className = 'pic-param-label';
      labelEl.textContent = ` ${row.label}`;
      paramCell.appendChild?.(symbolEl);
      paramCell.appendChild?.(labelEl);

      const valueCell = createEl('td');
      valueCell.className = 'pic-param-value';
      valueCell.textContent = row.displayValue;

      const unitCell = createEl('td');
      unitCell.className = 'pic-param-unit';
      unitCell.textContent = row.unit;

      const noteCell = createEl('td');
      noteCell.className = 'pic-param-note';
      noteCell.textContent = row.note;

      tr.appendChild?.(paramCell);
      tr.appendChild?.(valueCell);
      tr.appendChild?.(unitCell);
      tr.appendChild?.(noteCell);
      scalingBody.appendChild(tr);
    }
  }

  const boundaryLists = targetDoc.getElementById('model-boundary-lists') as WhyWorldElementLike | null;
  if (boundaryLists && typeof boundaryLists.appendChild === 'function') {
    clearElementChildren(boundaryLists);
    const groups = [
      {
        id: 'directly-integrated',
        heading: 'Directly Integrated Laws',
        items: MODEL_BOUNDARY_SUMMARY.directlyIntegrated,
      },
      {
        id: 'mesoscopic-closures',
        heading: 'Effective 2D Mesoscopic Closures',
        items: MODEL_BOUNDARY_SUMMARY.mesoscopicClosures,
      },
    ];
    for (const group of groups) {
      const groupEl = createEl('div');
      groupEl.className = 'model-boundary-group';
      groupEl.setAttribute?.('data-boundary-group', group.id);

      const heading = createEl('h4');
      heading.textContent = group.heading;

      const list = createEl('ul');
      list.className = 'model-boundary-list';
      for (const item of group.items) {
        const li = createEl('li');
        const titleEl = createEl('strong');
        titleEl.textContent = item.title;
        const detailEl = createEl('span');
        detailEl.textContent = `: ${item.detail}`;
        li.appendChild?.(titleEl);
        li.appendChild?.(detailEl);
        list.appendChild?.(li);
      }

      groupEl.appendChild?.(heading);
      groupEl.appendChild?.(list);
      boundaryLists.appendChild(groupEl);
    }
  }
}

export function populateWorldSettingsModal(
  session: { world: WorldSettings },
  doc?: Document | { getElementById(id: string): unknown } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;

  const settingC = targetDoc.getElementById('setting-c') as HTMLInputElement | null;
  if (settingC) {
    settingC.value = session.world.c.toString();
  }
  const settingHeat = targetDoc.getElementById('setting-heat') as HTMLInputElement | null;
  if (settingHeat) {
    settingHeat.value = session.world.heatExchangeRate.toString();
  }
  const settingFermi = targetDoc.getElementById('setting-fermi') as HTMLInputElement | null;
  if (settingFermi) {
    settingFermi.value = (
      session.world.fermiPressure ??
      DEFAULT_WORLD.fermiPressure ??
      0
    ).toString();
  }
  const settingDx = targetDoc.getElementById('setting-dx') as HTMLSelectElement | null;
  if (settingDx) {
    if (typeof settingDx.querySelector === 'function') {
      const opt0125 = settingDx.querySelector('option[value="0.125"]');
      if (session.world.dx === 0.125) {
        if (!opt0125 && settingDx.ownerDocument && typeof settingDx.ownerDocument.createElement === 'function') {
          const opt = settingDx.ownerDocument.createElement('option');
          opt.value = '0.125';
          opt.textContent = '0.125';
          const opt01 = settingDx.querySelector('option[value="0.1"]');
          if (opt01 && typeof settingDx.insertBefore === 'function') {
            settingDx.insertBefore(opt, opt01);
          } else if (typeof settingDx.appendChild === 'function') {
            settingDx.appendChild(opt);
          }
        }
      } else if (opt0125 && typeof opt0125.remove === 'function') {
        opt0125.remove();
      }
    }
    settingDx.value = session.world.dx.toString();
  }
  const settingDt = targetDoc.getElementById('setting-dt') as HTMLInputElement | null;
  if (settingDt) {
    settingDt.value = session.world.dt.toString();
  }
  const settingRepulsion = targetDoc.getElementById('setting-repulsion') as HTMLInputElement | null;
  if (settingRepulsion) {
    settingRepulsion.value = session.world.coreRepulsion.toString();
  }

  const dialog = targetDoc.getElementById('dialog-world-settings') as HTMLDialogElement | null;
  if (dialog) {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      dialog.style.display = 'block';
    }
  }
}

export function updateWorldSettingsLiveStatus(
  session: { world: WorldSettings },
  doc?: Document | { getElementById(id: string): unknown } | null,
): StabilityReport {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);

  let settingC: HTMLInputElement | { value: string } | null = null;
  let settingHeat: HTMLInputElement | { value: string } | null = null;
  let settingFermi: HTMLInputElement | { value: string } | null = null;
  let settingDx: HTMLInputElement | { value: string } | null = null;
  let settingDt: HTMLInputElement | { value: string } | null = null;
  let settingRepulsion: HTMLInputElement | { value: string } | null = null;

  if (targetDoc) {
    settingC = targetDoc.getElementById('setting-c') as (HTMLInputElement | { value: string }) | null;
    settingHeat = targetDoc.getElementById('setting-heat') as (HTMLInputElement | { value: string }) | null;
    settingFermi = targetDoc.getElementById('setting-fermi') as (HTMLInputElement | { value: string }) | null;
    settingDx = targetDoc.getElementById('setting-dx') as (HTMLSelectElement | { value: string }) | null;
    settingDt = targetDoc.getElementById('setting-dt') as (HTMLInputElement | { value: string }) | null;
    settingRepulsion = targetDoc.getElementById('setting-repulsion') as (HTMLInputElement | { value: string }) | null;
  }

  const defaultFermi = session.world.fermiPressure ?? DEFAULT_WORLD.fermiPressure ?? 0;
  const parsedC = settingC && settingC.value && settingC.value.trim() !== '' ? parseFloat(settingC.value) : session.world.c;
  const parsedHeat = settingHeat && settingHeat.value && settingHeat.value.trim() !== '' ? parseFloat(settingHeat.value) : session.world.heatExchangeRate;
  const parsedFermi = settingFermi && settingFermi.value && settingFermi.value.trim() !== '' ? parseFloat(settingFermi.value) : defaultFermi;
  const parsedDx = settingDx && settingDx.value && settingDx.value.trim() !== '' ? parseFloat(settingDx.value) : session.world.dx;
  const parsedDt = settingDt && settingDt.value && settingDt.value.trim() !== '' ? parseFloat(settingDt.value) : session.world.dt;
  const parsedRepulsion = settingRepulsion && settingRepulsion.value && settingRepulsion.value.trim() !== '' ? parseFloat(settingRepulsion.value) : session.world.coreRepulsion;

  const testWorld: WorldSettings = {
    ...session.world,
    c: Number.isFinite(parsedC) ? parsedC : session.world.c,
    heatExchangeRate: Number.isFinite(parsedHeat) ? parsedHeat : session.world.heatExchangeRate,
    fermiPressure: Number.isFinite(parsedFermi) ? parsedFermi : defaultFermi,
    dx: Number.isFinite(parsedDx) ? parsedDx : session.world.dx,
    dt: Number.isFinite(parsedDt) ? parsedDt : session.world.dt,
    coreRepulsion: Number.isFinite(parsedRepulsion) ? parsedRepulsion : session.world.coreRepulsion,
  };

  const baseReport = checkStability(testWorld, 1.0);
  const warnings = [...baseReport.warnings];

  const report: StabilityReport = {
    ...baseReport,
    warnings,
  };

  if (targetDoc) {
    const metricCourant = targetDoc.getElementById('metric-courant') as HTMLElement | { textContent: string } | null;
    if (metricCourant) {
      metricCourant.textContent = report.courant.toFixed(3);
    }
    const metricDebye = targetDoc.getElementById('metric-debye') as HTMLElement | { textContent: string } | null;
    if (metricDebye) {
      metricDebye.textContent = Number.isFinite(report.debyeRatio) ? report.debyeRatio.toFixed(3) : '∞';
    }
    const metricPlasma = targetDoc.getElementById('metric-plasma') as HTMLElement | { textContent: string } | null;
    if (metricPlasma) {
      metricPlasma.textContent = report.plasma.toFixed(3);
    }
    const metricCfl = targetDoc.getElementById('metric-cfl') as HTMLElement | { textContent: string } | null;
    if (metricCfl) {
      metricCfl.textContent = report.particleCfl.toFixed(3);
    }

    const statusBanner = targetDoc.getElementById('world-settings-live-status') as
      | (HTMLElement & { className?: string; textContent?: string })
      | ({ className?: string; textContent?: string })
      | null;

    if (statusBanner) {
      const bannerClass = !report.ok
        ? 'status-violation'
        : report.warnings.length > 0
          ? 'status-warning'
          : 'status-stable';

      if ('classList' in statusBanner && statusBanner.classList && typeof statusBanner.classList.add === 'function') {
        statusBanner.classList.remove('status-stable', 'status-warning', 'status-violation');
        statusBanner.classList.add(bannerClass);
      } else {
        statusBanner.className = bannerClass;
      }

      const statusMessage = !report.ok
        ? `Numerical stability violation: ${report.violations.join('; ')}`
        : report.warnings.length > 0
          ? `Stability warning: ${report.warnings.join('; ')}`
          : '● Numerical Stability: Nominal';

      const docWithQuery = targetDoc as { querySelector?: (sel: string) => unknown };
      const indicator = typeof docWithQuery.querySelector === 'function'
        ? (docWithQuery.querySelector('#world-settings-live-status .status-indicator') as HTMLElement | null)
        : null;

      if (indicator) {
        indicator.textContent = statusMessage;
      } else {
        statusBanner.textContent = statusMessage;
      }
    }
  }

  return report;
}

export function closeWorldSettingsModal(
  doc?: Document | { getElementById(id: string): unknown } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;
  const dialog = targetDoc.getElementById('dialog-world-settings') as HTMLDialogElement | null;
  if (dialog) {
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      dialog.style.display = 'none';
    }
  }
}

export function resetWorldSettingsModal(
  app: { updateWorldSettingsLiveStatus: (doc?: Document | { getElementById(id: string): unknown } | null) => StabilityReport },
  doc?: Document | { getElementById(id: string): unknown } | null,
  settingKey?: keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;

  if (settingKey) {
    const inputId = (SETTING_KEY_TO_ID as Record<string, string>)[settingKey];
    if (inputId) {
      const input = targetDoc.getElementById(inputId) as (HTMLInputElement | HTMLSelectElement) | null;
      if (input) {
        input.value = CANONICAL_WORLD_SETTINGS_DEFAULTS[settingKey].toString();
      }
    }
  } else {
    for (const [key, id] of Object.entries(SETTING_KEY_TO_ID)) {
      const input = targetDoc.getElementById(id) as (HTMLInputElement | HTMLSelectElement) | null;
      if (input) {
        const val = CANONICAL_WORLD_SETTINGS_DEFAULTS[key as keyof typeof CANONICAL_WORLD_SETTINGS_DEFAULTS];
        input.value = val.toString();
      }
    }
  }

  app.updateWorldSettingsLiveStatus(targetDoc);
}

export async function applyWorldSettingsModal(
  app: WorldSettingsAppLike,
  doc?: Document | { getElementById(id: string): unknown } | null,
): Promise<boolean> {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return false;

  const settingC = targetDoc.getElementById('setting-c') as HTMLInputElement | null;
  const settingHeat = targetDoc.getElementById('setting-heat') as HTMLInputElement | null;
  const settingFermi = targetDoc.getElementById('setting-fermi') as HTMLInputElement | null;
  const settingDx = targetDoc.getElementById('setting-dx') as HTMLSelectElement | null;
  const settingDt = targetDoc.getElementById('setting-dt') as HTMLInputElement | null;
  const settingRepulsion = targetDoc.getElementById('setting-repulsion') as HTMLInputElement | null;

  const fallbackFermi = app.session.world.fermiPressure ?? DEFAULT_WORLD.fermiPressure ?? 0;
  const parsedC = settingC && settingC.value.trim() !== '' ? parseFloat(settingC.value) : app.session.world.c;
  const parsedHeat = settingHeat && settingHeat.value.trim() !== '' ? parseFloat(settingHeat.value) : app.session.world.heatExchangeRate;
  const parsedFermi = settingFermi && settingFermi.value.trim() !== '' ? parseFloat(settingFermi.value) : fallbackFermi;
  const parsedDx = settingDx && settingDx.value.trim() !== '' ? parseFloat(settingDx.value) : app.session.world.dx;
  const parsedDt = settingDt && settingDt.value.trim() !== '' ? parseFloat(settingDt.value) : app.session.world.dt;
  const parsedRepulsion = settingRepulsion && settingRepulsion.value.trim() !== '' ? parseFloat(settingRepulsion.value) : app.session.world.coreRepulsion;

  const testWorld: WorldSettings = {
    ...app.session.world,
    c: Number.isFinite(parsedC) ? parsedC : app.session.world.c,
    heatExchangeRate: Number.isFinite(parsedHeat) ? parsedHeat : app.session.world.heatExchangeRate,
    fermiPressure: Number.isFinite(parsedFermi) ? parsedFermi : fallbackFermi,
    dx: Number.isFinite(parsedDx) ? parsedDx : app.session.world.dx,
    dt: Number.isFinite(parsedDt) ? parsedDt : app.session.world.dt,
    coreRepulsion: Number.isFinite(parsedRepulsion) ? parsedRepulsion : app.session.world.coreRepulsion,
  };

  const report = checkStability(testWorld, 1.0);
  if (!report.ok) {
    const msg = 'Numerical stability violated:\n' + report.violations.join('\n');
    const alertFn =
      typeof alert === 'function'
        ? alert
        : typeof window !== 'undefined' && typeof window.alert === 'function'
          ? window.alert
          : undefined;
    if (alertFn) {
      alertFn(msg);
    }
    return false;
  }

  const dxChanged = testWorld.dx !== app.session.world.dx;

  app.session.world.c = testWorld.c;
  app.session.world.heatExchangeRate = testWorld.heatExchangeRate;
  app.session.world.fermiPressure = testWorld.fermiPressure;
  app.session.world.dx = testWorld.dx;
  app.session.world.dt = testWorld.dt;
  app.session.world.coreRepulsion = testWorld.coreRepulsion;
  app.session.worldOverrides = {
    ...(app.session.worldOverrides ?? {}),
    c: testWorld.c,
    heatExchangeRate: testWorld.heatExchangeRate,
    fermiPressure: testWorld.fermiPressure,
    dx: testWorld.dx,
    dt: testWorld.dt,
    coreRepulsion: testWorld.coreRepulsion,
  };

  if (dxChanged) {
    await app.rebuildEngines(false);
  } else {
    app.syncWorldParams(testWorld);
  }
  app.closeWorldSettingsModal(targetDoc);
  return true;
}

export function populateAuthoringModal(
  session: SimulationSession,
  doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;

  const titleInput = targetDoc.getElementById('author-title') as HTMLInputElement | null;
  if (titleInput) {
    titleInput.value = session.getEffectiveTitle();
  }

  const guidanceInput = targetDoc.getElementById('author-guidance') as HTMLTextAreaElement | null;
  if (guidanceInput) {
    guidanceInput.value = session.getEffectiveGuidance();
  }

  const pred = session.getEffectivePrediction();
  const predEnabledInput = targetDoc.getElementById('author-prediction-enabled') as HTMLInputElement | null;
  if (predEnabledInput) {
    predEnabledInput.checked = Boolean(pred);
  }

  const predPromptInput = targetDoc.getElementById('author-prediction-prompt') as HTMLInputElement | null;
  if (predPromptInput) {
    predPromptInput.value = pred ? pred.prompt : '';
  }

  const opt0Input = targetDoc.getElementById('author-opt-0') as HTMLInputElement | null;
  if (opt0Input) {
    opt0Input.value = pred?.options[0] ?? '';
  }

  const opt1Input = targetDoc.getElementById('author-opt-1') as HTMLInputElement | null;
  if (opt1Input) {
    opt1Input.value = pred?.options[1] ?? '';
  }

  const opt2Input = targetDoc.getElementById('author-opt-2') as HTMLInputElement | null;
  if (opt2Input) {
    opt2Input.value = pred?.options[2] ?? '';
  }

  const correctIdxSelect = targetDoc.getElementById('author-correct-idx') as HTMLSelectElement | null;
  if (correctIdxSelect) {
    correctIdxSelect.value = pred ? String(pred.correctIndex) : '0';
  }

  const explanationInput = targetDoc.getElementById('author-prediction-explanation') as HTMLTextAreaElement | null;
  if (explanationInput) {
    explanationInput.value = pred ? pred.explanation : '';
  }

  const profile = session.getEffectiveUIProfile();
  const showVoltageInput = targetDoc.getElementById('author-show-voltage') as HTMLInputElement | null;
  if (showVoltageInput) {
    showVoltageInput.checked = Boolean(profile.showVoltageSlider);
  }

  const showGateVoltageInput = targetDoc.getElementById('author-show-gate-voltage') as HTMLInputElement | null;
  if (showGateVoltageInput) {
    showGateVoltageInput.checked = Boolean(profile.showGateVoltageSlider);
  }

  const showTempInput = targetDoc.getElementById('author-show-temp') as HTMLInputElement | null;
  if (showTempInput) {
    showTempInput.checked = Boolean(profile.showTemperatureSlider);
  }

  const showSwitchInput = targetDoc.getElementById('author-show-switch') as HTMLInputElement | null;
  if (showSwitchInput) {
    showSwitchInput.checked = Boolean(profile.showSwitchToggle);
  }

  const showProbesInput = targetDoc.getElementById('author-show-probes') as HTMLInputElement | null;
  if (showProbesInput) {
    showProbesInput.checked = Boolean(profile.allowProbes);
  }

  const dialog = targetDoc.getElementById('dialog-author-lesson') as HTMLDialogElement | null;
  if (dialog) {
    if (typeof dialog.showModal === 'function') {
      dialog.showModal();
    } else {
      dialog.setAttribute('open', '');
      dialog.style.display = 'block';
    }
  }
}

export function closeAuthoringModal(
  doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;
  const dialog = targetDoc.getElementById('dialog-author-lesson') as HTMLDialogElement | null;
  if (dialog) {
    if (typeof dialog.close === 'function') {
      dialog.close();
    } else {
      dialog.removeAttribute('open');
      dialog.style.display = 'none';
    }
  }
}

export function applyAuthoringModal(
  app: AuthoringAppLike,
  doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;

  const titleInput = targetDoc.getElementById('author-title') as HTMLInputElement | null;
  const guidanceInput = targetDoc.getElementById('author-guidance') as HTMLTextAreaElement | null;
  const predEnabledInput = targetDoc.getElementById('author-prediction-enabled') as HTMLInputElement | null;
  const predPromptInput = targetDoc.getElementById('author-prediction-prompt') as HTMLInputElement | null;
  const opt0Input = targetDoc.getElementById('author-opt-0') as HTMLInputElement | null;
  const opt1Input = targetDoc.getElementById('author-opt-1') as HTMLInputElement | null;
  const opt2Input = targetDoc.getElementById('author-opt-2') as HTMLInputElement | null;
  const correctIdxSelect = targetDoc.getElementById('author-correct-idx') as HTMLSelectElement | null;
  const explanationInput = targetDoc.getElementById('author-prediction-explanation') as HTMLTextAreaElement | null;

  const showVoltageInput = targetDoc.getElementById('author-show-voltage') as HTMLInputElement | null;
  const showGateVoltageInput = targetDoc.getElementById('author-show-gate-voltage') as HTMLInputElement | null;
  const showTempInput = targetDoc.getElementById('author-show-temp') as HTMLInputElement | null;
  const showSwitchInput = targetDoc.getElementById('author-show-switch') as HTMLInputElement | null;
  const showProbesInput = targetDoc.getElementById('author-show-probes') as HTMLInputElement | null;

  const title = titleInput
    ? titleInput.value.trim().slice(0, MAX_LABEL_CHARS)
    : undefined;
  const guidance = guidanceInput
    ? guidanceInput.value.trim().slice(0, MAX_TEXT_FIELD_CHARS)
    : undefined;

  let prediction: PredictionQuestion | null | undefined = undefined;
  if (predEnabledInput) {
    if (predEnabledInput.checked) {
      const prompt = (predPromptInput?.value.trim() || 'What do you predict will happen?').slice(
        0,
        MAX_TEXT_FIELD_CHARS,
      );
      const opt0 = (opt0Input?.value.trim() || 'Option 1').slice(0, MAX_TEXT_FIELD_CHARS);
      const opt1 = (opt1Input?.value.trim() || 'Option 2').slice(0, MAX_TEXT_FIELD_CHARS);
      const opt2 = (opt2Input?.value.trim() || '').slice(0, MAX_TEXT_FIELD_CHARS);
      const options = opt2 ? [opt0, opt1, opt2] : [opt0, opt1];
      const rawIdx = correctIdxSelect ? parseInt(correctIdxSelect.value, 10) : 0;
      const correctIndex =
        Number.isFinite(rawIdx) && rawIdx >= 0 && rawIdx < options.length ? rawIdx : 0;
      const explanation = (explanationInput?.value.trim() || '').slice(0, MAX_TEXT_FIELD_CHARS);
      prediction = { prompt, options, correctIndex, explanation };
    } else {
      prediction = null;
    }
  }

  const uiProfile: Partial<ExperimentUIProfile> = {
    ...app.session.customUIProfile,
    ...(showVoltageInput ? { showVoltageSlider: showVoltageInput.checked } : {}),
    ...(showGateVoltageInput ? { showGateVoltageSlider: showGateVoltageInput.checked } : {}),
    ...(showTempInput ? { showTemperatureSlider: showTempInput.checked } : {}),
    ...(showSwitchInput ? { showSwitchToggle: showSwitchInput.checked } : {}),
    ...(showProbesInput ? { allowProbes: showProbesInput.checked } : {}),
  };

  app.session.setCustomLessonMetadata({
    title,
    guidance,
    prediction,
    uiProfile,
  });

  app.closeAuthoringModal(targetDoc);
  app.applyUIProfile(undefined, targetDoc);

  const guidanceText = targetDoc.getElementById('guidance-text');
  if (guidanceText) {
    guidanceText.textContent = app.session.getEffectiveGuidance();
  }
}

export const GPU_RECOVERY_BANNER_ID = 'gpu-recovery-banner';

type RecoveryDocumentLike = {
  getElementById(id: string): unknown;
  createElement?(tag: string): unknown;
};

type RecoveryButton = {
  id?: string;
  type?: string;
  textContent?: string | null;
  style?: Record<string, string>;
  hidden?: boolean;
  addEventListener?: (event: string, fn: () => void) => void;
};

type RecoveryBannerPart = {
  detail: { textContent?: string | null };
  button: RecoveryButton;
};

const rebuildCallbackByButton = new WeakMap<object, () => Promise<void> | void>();
const bannerPartByBanner = new WeakMap<object, RecoveryBannerPart>();
const bannerByDoc = new WeakMap<object, HTMLElement>();

/**
 * Renders (or refreshes) the accessible `#gpu-recovery-banner` overlay inside `#canvas-container`.
 * Reuses the existing banner DOM node and updates the latest retry callback via a WeakMap.
 */
export function renderGpuRecoveryBanner(
  detailText: string,
  onRebuild: () => Promise<void> | void,
  doc?: Document | RecoveryDocumentLike | null,
): HTMLElement | null {
  const targetDoc =
    (doc as RecoveryDocumentLike | null | undefined) ??
    ((typeof document !== 'undefined' ? document : null) as Document | null);
  if (!targetDoc || typeof targetDoc.createElement !== 'function') return null;
  const docObj = targetDoc as unknown as object;

  let banner =
    (targetDoc.getElementById(GPU_RECOVERY_BANNER_ID) as HTMLElement | null) ??
    (bannerByDoc.get(docObj) as HTMLElement | undefined) ??
    null;
  let parts = banner ? bannerPartByBanner.get(banner) : undefined;

  if (!banner) {
    const createdBanner = targetDoc.createElement('div') as HTMLElement;
    createdBanner.id = GPU_RECOVERY_BANNER_ID;
    if (typeof createdBanner.setAttribute === 'function') {
      createdBanner.setAttribute('role', 'alert');
      createdBanner.setAttribute('aria-live', 'assertive');
    }
    if (createdBanner.style) {
      createdBanner.style.position = 'absolute';
      createdBanner.style.left = '12px';
      createdBanner.style.right = '12px';
      createdBanner.style.top = '12px';
      createdBanner.style.zIndex = '50';
      createdBanner.style.padding = '12px 16px';
      createdBanner.style.borderRadius = '8px';
      createdBanner.style.background = '#3b1219';
      createdBanner.style.border = '1px solid #f87171';
      createdBanner.style.color = '#fee2e2';
      createdBanner.style.display = 'flex';
      createdBanner.style.flexWrap = 'wrap';
      createdBanner.style.alignItems = 'center';
      createdBanner.style.gap = '12px';
    }

    const title = targetDoc.createElement('div') as HTMLElement;
    title.textContent = 'GPU device lost';

    const detail = targetDoc.createElement('div') as HTMLElement;
    detail.id = 'gpu-recovery-detail';
    detail.textContent = detailText;

    const button = targetDoc.createElement('button') as unknown as RecoveryButton;
    button.id = 'btn-rebuild-gpu-engine';
    button.type = 'button';
    button.textContent = 'Rebuild GPU Engine';
    if (!button.style) button.style = {};
    button.style.minHeight = '48px';
    button.style.minWidth = '48px';
    button.style.padding = '0 16px';
    button.style.borderRadius = '8px';
    if (typeof button.addEventListener === 'function') {
      button.addEventListener('click', () => {
        const latest = rebuildCallbackByButton.get(button as unknown as object);
        if (latest) void latest();
      });
    }

    if (typeof createdBanner.appendChild === 'function') {
      createdBanner.appendChild(title);
      createdBanner.appendChild(detail);
      createdBanner.appendChild(button as unknown as HTMLElement);
    }

    const container = targetDoc.getElementById('canvas-container') as HTMLElement | null;
    if (container && typeof container.appendChild === 'function') {
      container.appendChild(createdBanner);
    }
    banner = createdBanner;
    bannerByDoc.set(docObj, createdBanner);
    parts = { detail, button };
    bannerPartByBanner.set(createdBanner, parts);
  } else if (!parts) {
    const detail =
      (targetDoc.getElementById('gpu-recovery-detail') as { textContent?: string | null } | null) ??
      null;
    const button = targetDoc.getElementById('btn-rebuild-gpu-engine') as RecoveryButton | null;
    if (detail && button) {
      parts = { detail, button };
      bannerPartByBanner.set(banner, parts);
    }
  }

  if (parts) {
    parts.detail.textContent = detailText;
    rebuildCallbackByButton.set(parts.button as unknown as object, onRebuild);
    if (parts.button.style) {
      parts.button.style.minHeight = '48px';
      parts.button.style.minWidth = '48px';
    }
  }
  banner.hidden = false;
  if (banner.style) {
    banner.style.display = 'flex';
  }
  return banner;
}

/**
 * Hides the `#gpu-recovery-banner` overlay without removing its DOM node.
 */
export function hideGpuRecoveryBanner(
  doc?: Document | RecoveryDocumentLike | null,
): void {
  const targetDoc =
    (doc as RecoveryDocumentLike | null | undefined) ??
    ((typeof document !== 'undefined' ? document : null) as Document | null);
  if (!targetDoc || typeof targetDoc.getElementById !== 'function') return;
  const banner =
    (targetDoc.getElementById(GPU_RECOVERY_BANNER_ID) as HTMLElement | null) ??
    (bannerByDoc.get(targetDoc as unknown as object) ?? null);
  if (!banner) return;
  banner.hidden = true;
  if (banner.style) {
    banner.style.display = 'none';
  }
}

export function hideBootLoadingOverlay(
  doc?: Document | { getElementById(id: string): { hidden: boolean } | null } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;
  const overlay = targetDoc.getElementById('boot-loading-overlay');
  if (overlay) overlay.hidden = true;
}

export function renderWebGpuDiagnostic(
  detailText: string,
  doc?: Document | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;

  hideBootLoadingOverlay(targetDoc);
  if (targetDoc.documentElement?.dataset) {
    targetDoc.documentElement.dataset.webgpuFallback = '1';
  }
  const fallbackEl = targetDoc.getElementById('webgpu-fallback');
  if (!fallbackEl) return;
  fallbackEl.style.display = 'flex';
  const msgEl = fallbackEl.querySelector('.fallback-msg');
  if (msgEl) msgEl.textContent = UI_STRINGS.webgpuUnavailable;
  const boxEl = fallbackEl.querySelector('.fallback-box');
  if (boxEl && !boxEl.querySelector('.fallback-diagnostic')) {
    const diagEl = targetDoc.createElement('div');
    diagEl.className = 'fallback-diagnostic';
    diagEl.style.marginTop = '16px';
    diagEl.style.paddingTop = '14px';
    diagEl.style.borderTop = '1px solid rgba(255,255,255,0.12)';
    diagEl.style.fontSize = '0.88rem';
    diagEl.style.color = '#E2E8F0';
    diagEl.style.textAlign = 'left';

    const p = targetDoc.createElement('p');
    p.style.marginBottom = '12px';
    p.textContent = detailText;
    diagEl.appendChild(p);

    if (typeof window !== 'undefined' && window.isSecureContext === false) {
      const portNum = parseInt(window.location.port || '8124', 10);
      const httpsPort = isNaN(portNum) ? 8125 : portNum + 1;
      const suffix = `${window.location.pathname}${window.location.search}${window.location.hash}`;
      const localhostUrl = `http://localhost:${isNaN(portNum) ? 8124 : portNum}${suffix}`;
      const httpsUrl = `https://${window.location.hostname}:${httpsPort}${suffix}`;

      const btnRow = targetDoc.createElement('div');
      btnRow.style.display = 'flex';
      btnRow.style.flexWrap = 'wrap';
      btnRow.style.gap = '10px';
      btnRow.style.marginTop = '8px';

      const btnLocal = targetDoc.createElement('a');
      btnLocal.href = localhostUrl;
      btnLocal.textContent = `Open ${localhostUrl}`;
      btnLocal.style.display = 'inline-flex';
      btnLocal.style.alignItems = 'center';
      btnLocal.style.justifyContent = 'center';
      btnLocal.style.minHeight = '48px';
      btnLocal.style.padding = '0 16px';
      btnLocal.style.borderRadius = '8px';
      btnLocal.style.background = '#0284C7';
      btnLocal.style.color = '#FFFFFF';
      btnLocal.style.fontWeight = '600';
      btnLocal.style.textDecoration = 'none';

      const btnHttps = targetDoc.createElement('a');
      btnHttps.href = httpsUrl;
      btnHttps.textContent = `Open Secure LAN (${httpsUrl})`;
      btnHttps.style.display = 'inline-flex';
      btnHttps.style.alignItems = 'center';
      btnHttps.style.justifyContent = 'center';
      btnHttps.style.minHeight = '48px';
      btnHttps.style.padding = '0 16px';
      btnHttps.style.borderRadius = '8px';
      btnHttps.style.background = '#1C2640';
      btnHttps.style.border = '1px solid #38BDF8';
      btnHttps.style.color = '#38BDF8';
      btnHttps.style.fontWeight = '600';
      btnHttps.style.textDecoration = 'none';

      btnRow.appendChild(btnLocal);
      btnRow.appendChild(btnHttps);
      diagEl.appendChild(btnRow);
    }

    boxEl.appendChild(diagEl);
  }
  mountFallbackExplorer(targetDoc);
}
