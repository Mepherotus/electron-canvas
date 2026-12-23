// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/materialEditor.ts — DOM injection, event wiring, and telemetry synchronization for the Teacher Material Editor drawer.
 * @scope Owns `MATERIAL_EDITOR_LABELS`, `ensureMaterialEditorDOM`, and `syncMaterialEditorUI`.
 * @anti-scope Must never mutate simulation physics directly; physics modifications route through `SimulationSession`.
 * @invariants
 * - THE materialEditor module SHALL mirror active material parameters to slider inputs with two decimal places.
 * - THE materialEditor module SHALL synchronize `#teacher-drawer` tabs, `#workspace-shell.teacher`, and `#workspace-shell.drawer-open` states atomically.
 */

import { MaterialCode, MATERIALS } from '../sim/materials.js';
import type { SimulationSession } from './sessionController.js';

export const MATERIAL_EDITOR_LABELS: Partial<Record<MaterialCode, string>> = {
  [MaterialCode.Metal]: 'Metal',
  [MaterialCode.Insulator]: 'Insulator',
  [MaterialCode.Silicon]: 'Silicon',
  [MaterialCode.Donor]: 'N-Dopant',
  [MaterialCode.Acceptor]: 'P-Dopant',
};

export interface MaterialEditorAppLike {
  session: SimulationSession;
  unlockAllControls: boolean;
}

export function ensureMaterialEditorDOM(
  doc?: Document | { getElementById(id: string): HTMLElement | null; createElement?: (tag: string) => HTMLElement } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc || typeof targetDoc.createElement !== 'function') return;
  if (targetDoc.getElementById('btn-edit-material')) return;

  const cardBrushes = targetDoc.getElementById('card-brushes');
  if (!cardBrushes) return;
  const container =
    (cardBrushes.querySelector?.('.panel-card-body') as HTMLElement | null) ?? cardBrushes;

  const toggleRow = targetDoc.createElement('div');
  toggleRow.className = 'control-group compact material-editor-toggle-row';

  const btnEdit = targetDoc.createElement('button') as HTMLButtonElement;
  btnEdit.id = 'btn-edit-material';
  btnEdit.type = 'button';
  btnEdit.className = 'btn-secondary btn-small';
  btnEdit.textContent = 'Edit Material...';
  btnEdit.hidden = true;
  btnEdit.style.display = 'none';
  btnEdit.setAttribute('aria-expanded', 'false');
  btnEdit.setAttribute('aria-controls', 'material-editor-drawer');
  toggleRow.appendChild(btnEdit);
  container.appendChild(toggleRow);

  const drawer = targetDoc.createElement('div');
  drawer.id = 'material-editor-drawer';
  drawer.className = 'material-editor-drawer';
  drawer.hidden = true;
  drawer.style.display = 'none';
  drawer.innerHTML = `
    <div class="control-group compact">
      <div class="slider-header">
        <strong id="material-editor-title">Material: Metal</strong>
        <button id="btn-reset-material" type="button" class="btn-secondary btn-small">Reset Material</button>
      </div>
    </div>
    <div class="control-group compact">
      <div class="slider-header">
        <label for="mat-valence-electrons">Valence Electrons</label>
        <span id="val-mat-valence-electrons" class="slider-val">1</span>
      </div>
      <input id="mat-valence-electrons" type="range" min="0" max="2" step="1" value="1" />
    </div>
    <div class="control-group compact">
      <div class="slider-header">
        <label for="mat-bond-slots">Bond Slots</label>
        <span id="val-mat-bond-slots" class="slider-val">0</span>
      </div>
      <input id="mat-bond-slots" type="range" min="0" max="1" step="1" value="0" />
    </div>
    <div class="control-group compact">
      <div class="slider-header">
        <label for="mat-binding-energy">Binding Energy</label>
        <span id="val-mat-binding-energy" class="slider-val">0.00 eV</span>
      </div>
      <input id="mat-binding-energy" type="range" min="0" max="25" step="0.05" value="0" />
    </div>
    <div class="control-group compact">
      <div class="slider-header">
        <label for="mat-bond-stiffness">Bond Stiffness</label>
        <span id="val-mat-bond-stiffness" class="slider-val">0.00</span>
      </div>
      <input id="mat-bond-stiffness" type="range" min="0" max="5" step="0.05" value="0" />
    </div>
    <div class="control-group compact">
      <div class="slider-header">
        <label for="mat-energy-offset">Energy Offset</label>
        <span id="val-mat-energy-offset" class="slider-val">0.00 eV</span>
      </div>
      <input id="mat-energy-offset" type="range" min="-2" max="16" step="0.05" value="0" />
    </div>
  `;
  container.appendChild(drawer);
}

export function syncMaterialEditorUI(
  app: MaterialEditorAppLike,
  doc?: Document | { getElementById(id: string): HTMLElement | null } | null,
): void {
  const targetDoc = doc ?? (typeof document !== 'undefined' ? document : null);
  if (!targetDoc) return;

  const showToggle = app.unlockAllControls;
  const showDrawer = app.session.isMaterialEditorVisible();
  const showTeacherDrawer =
    app.unlockAllControls && app.session.teacherDrawerOpen;
  const activeTab = app.session.activeTeacherTab;

  const btnEdit = targetDoc.getElementById('btn-edit-material') as HTMLButtonElement | null;
  if (btnEdit) {
    btnEdit.hidden = !showToggle;
    btnEdit.style.display = showToggle ? 'inline-flex' : 'none';
    btnEdit.setAttribute('aria-expanded', showDrawer ? 'true' : 'false');
    btnEdit.classList.toggle('active', showDrawer);
  }

  const drawer = targetDoc.getElementById('material-editor-drawer');
  if (drawer) {
    drawer.hidden = !showDrawer;
    drawer.style.display = showDrawer ? 'block' : 'none';
  }

  const teacherDrawer = targetDoc.getElementById('teacher-drawer');
  if (teacherDrawer) {
    teacherDrawer.hidden = !showTeacherDrawer;
    teacherDrawer.style.display = showTeacherDrawer ? 'flex' : 'none';
    if (typeof teacherDrawer.querySelectorAll === 'function') {
      teacherDrawer
        .querySelectorAll<HTMLElement>('[data-teacher-tab]')
        .forEach((tabBtn) => {
          const tabName = tabBtn.getAttribute('data-teacher-tab');
          const isActive = tabName === activeTab;
          tabBtn.classList.toggle('active', isActive);
          tabBtn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        });
      teacherDrawer
        .querySelectorAll<HTMLElement>('[data-teacher-pane]')
        .forEach((pane) => {
          const paneName = pane.getAttribute('data-teacher-pane');
          const isActive = paneName === activeTab;
          pane.classList.toggle('active', isActive);
          if (paneName !== 'material') {
            pane.hidden = !isActive;
          }
        });
    }
  }

  const workspaceShell = targetDoc.getElementById('workspace-shell');
  if (workspaceShell && workspaceShell.classList) {
    workspaceShell.classList.toggle('teacher', showToggle);
    workspaceShell.classList.toggle('drawer-open', showTeacherDrawer);
  }
  const bodyEl = (targetDoc as Document).body;
  if (bodyEl && bodyEl.classList) {
    bodyEl.classList.toggle('teacher', showToggle);
    bodyEl.classList.toggle('drawer-open', showTeacherDrawer);
  }

  const bandT2 = targetDoc.getElementById('band-t2');
  if (bandT2) {
    bandT2.hidden = !showToggle;
    bandT2.style.display = showToggle ? 'flex' : 'none';
  }

  const code = app.session.getEditableMaterialCode();
  const mat = MATERIALS[code];
  if (!mat) return;

  const titleEl = targetDoc.getElementById('material-editor-title');
  if (titleEl) {
    titleEl.textContent = `Material: ${MATERIAL_EDITOR_LABELS[code] ?? 'Custom'}`;
  }

  const matSelect = targetDoc.getElementById('mat-target-select') as HTMLSelectElement | null;
  if (matSelect) {
    matSelect.value = String(code);
  }

  const valElectronsInput = targetDoc.getElementById('mat-valence-electrons') as HTMLInputElement | null;
  const valElectronsSpan = targetDoc.getElementById('val-mat-valence-electrons');
  if (valElectronsInput) {
    valElectronsInput.value = String(mat.valenceElectrons);
  }
  if (valElectronsSpan) {
    valElectronsSpan.textContent = String(mat.valenceElectrons);
  }

  const bondSlotsInput = targetDoc.getElementById('mat-bond-slots') as HTMLInputElement | null;
  const bondSlotsSpan = targetDoc.getElementById('val-mat-bond-slots');
  if (bondSlotsInput) {
    bondSlotsInput.value = String(mat.bondSlots);
  }
  if (bondSlotsSpan) {
    bondSlotsSpan.textContent = String(mat.bondSlots);
  }

  const bindingInput = targetDoc.getElementById('mat-binding-energy') as HTMLInputElement | null;
  const bindingSpan = targetDoc.getElementById('val-mat-binding-energy');
  if (bindingInput) {
    bindingInput.value = mat.bindingEnergy.toFixed(2);
  }
  if (bindingSpan) {
    bindingSpan.textContent = `${mat.bindingEnergy.toFixed(2)} eV`;
  }

  const stiffnessInput = targetDoc.getElementById('mat-bond-stiffness') as HTMLInputElement | null;
  const stiffnessSpan = targetDoc.getElementById('val-mat-bond-stiffness');
  if (stiffnessInput) {
    stiffnessInput.value = mat.bondStiffness.toFixed(2);
  }
  if (stiffnessSpan) {
    stiffnessSpan.textContent = mat.bondStiffness.toFixed(2);
  }

  const offsetInput = targetDoc.getElementById('mat-energy-offset') as HTMLInputElement | null;
  const offsetSpan = targetDoc.getElementById('val-mat-energy-offset');
  if (offsetInput) {
    offsetInput.value = mat.energyOffset.toFixed(2);
  }
  if (offsetSpan) {
    offsetSpan.textContent = `${mat.energyOffset.toFixed(2)} eV`;
  }
}
