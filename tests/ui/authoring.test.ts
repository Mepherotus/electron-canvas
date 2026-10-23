import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { SimulationSession, BrowserApp } from '../../src/ui/app.js';
import { STAGE1_EXPERIMENTS } from '../../src/ui/experiments.js';
import {
  encodeExperimentHash,
  decodeExperimentHash,
  type SerializedExperimentState,
} from '../../src/ui/share.js';

// Lightweight mock element for DOM testing without full browser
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

function createAuthoringMockDoc() {
  const elements = new Map<string, MockElement>();

  function getOrCreate(id: string, tagName = 'div'): MockElement {
    let el = elements.get(id);
    if (!el) {
      el = new MockElement(id, tagName);
      elements.set(id, el);
    }
    return el;
  }

  // Pre-create known modal & control elements
  getOrCreate('btn-edit-lesson', 'button').hidden = true;
  getOrCreate('dialog-author-lesson', 'dialog');
  getOrCreate('author-title', 'input');
  getOrCreate('author-guidance', 'textarea');
  getOrCreate('author-prediction-enabled', 'input');
  getOrCreate('author-prediction-prompt', 'input');
  getOrCreate('author-opt-0', 'input');
  getOrCreate('author-opt-1', 'input');
  getOrCreate('author-opt-2', 'input');
  getOrCreate('author-correct-idx', 'select');
  getOrCreate('author-prediction-explanation', 'textarea');
  getOrCreate('author-show-voltage', 'input');
  getOrCreate('author-show-gate-voltage', 'input');
  getOrCreate('author-show-temp', 'input');
  getOrCreate('author-show-switch', 'input');
  getOrCreate('author-show-probes', 'input');
  getOrCreate('btn-author-apply', 'button');
  getOrCreate('btn-author-close', 'button');

  // Groups and display elements
  getOrCreate('group-voltage', 'div');
  getOrCreate('group-gate-voltage', 'div');
  getOrCreate('slider-gate-voltage', 'input');
  getOrCreate('val-gate-voltage', 'span');
  getOrCreate('group-temp', 'div');
  getOrCreate('group-switch', 'div');
  getOrCreate('card-probes', 'div');
  getOrCreate('guidance-text', 'p');

  return {
    elements,
    getElementById(id: string): MockElement | null {
      return elements.get(id) ?? null;
    },
  };
}

describe('Teacher Lesson Authoring Modal & Shareable State', () => {
  describe('index.html structure', () => {
    const html = readFileSync(resolve(__dirname, '../../index.html'), 'utf-8');

    it('contains #btn-edit-lesson next to teacher unlock in header-actions', () => {
      expect(html).toContain('id="btn-edit-lesson"');
      expect(html).toMatch(/<button[^>]+id="btn-edit-lesson"[^>]*hidden[^>]*>✏️ Edit Lesson<\/button>/);
    });

    it('contains #dialog-author-lesson with all required authoring fields', () => {
      expect(html).toContain('id="dialog-author-lesson"');
      expect(html).toContain('id="author-title"');
      expect(html).toContain('id="author-guidance"');
      expect(html).toContain('id="author-prediction-enabled"');
      expect(html).toContain('id="author-prediction-prompt"');
      expect(html).toContain('id="author-opt-0"');
      expect(html).toContain('id="author-opt-1"');
      expect(html).toContain('id="author-opt-2"');
      expect(html).toContain('id="author-correct-idx"');
      expect(html).toContain('id="author-prediction-explanation"');
      expect(html).toContain('id="author-show-voltage"');
      expect(html).toContain('id="author-show-gate-voltage"');
      expect(html).toContain('id="author-show-temp"');
      expect(html).toContain('id="author-show-switch"');
      expect(html).toContain('id="author-show-probes"');
      expect(html).toContain('id="btn-author-apply"');
      expect(html).toContain('id="btn-author-close"');
    });
  });

  describe('SimulationSession effective getters & custom metadata', () => {
    it('defaults to preset values when no custom metadata is provided', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      const preset = session.currentExperiment;
      expect(session.getEffectiveTitle()).toBe(preset.title);
      expect(session.getEffectiveGuidance()).toBe(preset.guidance);
      expect(session.getEffectivePrediction()).toEqual(preset.prediction);
      expect(session.getEffectiveUIProfile()).toEqual(preset.uiProfile);
    });

    it('updates effective values when custom metadata is set', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      session.setCustomLessonMetadata({
        title: 'Custom Title',
        guidance: 'Custom Guidance',
        prediction: {
          prompt: 'Custom Prompt?',
          options: ['A', 'B', 'C'],
          correctIndex: 1,
          explanation: 'Because B',
        },
        uiProfile: {
          showVoltageSlider: false,
          showTemperatureSlider: true,
          showGateVoltageSlider: true,
          allowProbes: false,
        },
      });

      expect(session.getEffectiveTitle()).toBe('Custom Title');
      expect(session.getEffectiveGuidance()).toBe('Custom Guidance');
      expect(session.getEffectivePrediction()?.prompt).toBe('Custom Prompt?');
      expect(session.getEffectivePrediction()?.correctIndex).toBe(1);

      const effectiveProfile = session.getEffectiveUIProfile();
      expect(effectiveProfile.showVoltageSlider).toBe(false);
      expect(effectiveProfile.showTemperatureSlider).toBe(true);
      expect(effectiveProfile.showGateVoltageSlider).toBe(true);
      expect(effectiveProfile.allowProbes).toBe(false);
    });

    it('allows explicitly disabling prediction with null', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      expect(session.getEffectivePrediction()).toBeDefined();

      session.setCustomLessonMetadata({ prediction: null });
      expect(session.getEffectivePrediction()).toBeUndefined();
    });

    it('resets custom overrides when selectExperiment() or loadPreset() is called', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      session.setCustomLessonMetadata({
        title: 'Custom',
        guidance: 'Custom',
      });
      expect(session.getEffectiveTitle()).toBe('Custom');

      session.selectExperiment('f2-field-before-flow');
      expect(session.customTitle).toBeUndefined();
      expect(session.customGuidance).toBeUndefined();
      expect(session.customPrediction).toBeUndefined();
      expect(session.customUIProfile).toBeUndefined();
      expect(session.getEffectiveTitle()).toBe(session.currentExperiment.title);

      session.setCustomLessonMetadata({ title: 'Another Custom' });
      session.loadPreset('f3-energy-through-field');
      expect(session.customTitle).toBeUndefined();
      expect(session.getEffectiveTitle()).toBe(session.currentExperiment.title);
    });
  });

  describe('BrowserApp authoring modal controller & student view toggling', () => {
    it('shows #btn-edit-lesson only when unlockAllControls === true', () => {
      const mockDoc = createAuthoringMockDoc();
      const session = new SimulationSession('f1-wide-vs-narrow');
      const app = new BrowserApp(session);

      // Student Mode initially
      app.applyUIProfile(undefined, mockDoc as any);
      const btnEdit = mockDoc.getElementById('btn-edit-lesson')!;
      expect(btnEdit.hidden).toBe(true);

      // Switch to Teacher Unlock mode
      app.unlockAllControls = true;
      app.applyUIProfile(undefined, mockDoc as any);
      expect(btnEdit.hidden).toBe(false);

      // Switch back to Student Mode
      app.unlockAllControls = false;
      app.applyUIProfile(undefined, mockDoc as any);
      expect(btnEdit.hidden).toBe(true);
    });

    it('populates #dialog-author-lesson from session effective values and opens dialog', () => {
      const mockDoc = createAuthoringMockDoc();
      const session = new SimulationSession('f1-wide-vs-narrow');
      const app = new BrowserApp(session);

      app.populateAuthoringModal(mockDoc as any);

      const dialog = mockDoc.getElementById('dialog-author-lesson')!;
      expect(dialog.isOpen).toBe(true);

      expect((mockDoc.getElementById('author-title') as MockElement).value).toBe(
        session.getEffectiveTitle(),
      );
      expect((mockDoc.getElementById('author-guidance') as MockElement).value).toBe(
        session.getEffectiveGuidance(),
      );
      expect((mockDoc.getElementById('author-prediction-enabled') as MockElement).checked).toBe(true);
      expect((mockDoc.getElementById('author-prediction-prompt') as MockElement).value).toBe(
        session.getEffectivePrediction()!.prompt,
      );
      expect((mockDoc.getElementById('author-opt-0') as MockElement).value).toBe(
        session.getEffectivePrediction()!.options[0],
      );
      expect((mockDoc.getElementById('author-correct-idx') as MockElement).value).toBe(
        String(session.getEffectivePrediction()!.correctIndex),
      );
    });

    it('applies edited values, updates session, and reflects changes in student mode', () => {
      const mockDoc = createAuthoringMockDoc();
      const session = new SimulationSession('f1-wide-vs-narrow');
      const app = new BrowserApp(session);

      // 1. Teacher Unlock mode
      app.unlockAllControls = true;
      app.populateAuthoringModal(mockDoc as any);

      // 2. Edit values in modal
      (mockDoc.getElementById('author-title') as MockElement).value = 'Bottleneck Lab (Teacher Modified)';
      (mockDoc.getElementById('author-guidance') as MockElement).value = 'Measure heating when wire narrows down.';
      (mockDoc.getElementById('author-prediction-enabled') as MockElement).checked = true;
      (mockDoc.getElementById('author-prediction-prompt') as MockElement).value = 'Will current increase or decrease?';
      (mockDoc.getElementById('author-opt-0') as MockElement).value = 'Increase';
      (mockDoc.getElementById('author-opt-1') as MockElement).value = 'Decrease';
      (mockDoc.getElementById('author-opt-2') as MockElement).value = 'Stay the same';
      (mockDoc.getElementById('author-correct-idx') as MockElement).value = '1';
      (mockDoc.getElementById('author-prediction-explanation') as MockElement).value =
        'Narrowing the cross section increases total resistance and decreases current.';

      // Student controls overrides: hide voltage slider, show temp slider, show gate slider, hide probes
      (mockDoc.getElementById('author-show-voltage') as MockElement).checked = false;
      (mockDoc.getElementById('author-show-temp') as MockElement).checked = true;
      (mockDoc.getElementById('author-show-gate-voltage') as MockElement).checked = true;
      (mockDoc.getElementById('author-show-switch') as MockElement).checked = false;
      (mockDoc.getElementById('author-show-probes') as MockElement).checked = false;

      // 3. Apply modal
      app.applyAuthoringModal(mockDoc as any);

      // Modal should be closed
      const dialog = mockDoc.getElementById('dialog-author-lesson')!;
      expect(dialog.isOpen).toBe(false);

      // Effective metadata should match
      expect(session.getEffectiveTitle()).toBe('Bottleneck Lab (Teacher Modified)');
      expect(session.getEffectiveGuidance()).toBe('Measure heating when wire narrows down.');
      expect(session.getEffectivePrediction()?.prompt).toBe('Will current increase or decrease?');
      expect(session.getEffectivePrediction()?.correctIndex).toBe(1);

      // 4. Switch back to Student Mode
      app.unlockAllControls = false;
      app.applyUIProfile(undefined, mockDoc as any);

      // In Student Mode, UI profile controls reflect custom authoring overrides:
      expect(session.showVoltageSlider()).toBe(false);
      expect(session.showTemperatureSlider()).toBe(true);
      expect(session.showGateVoltageSlider()).toBe(true);
      expect(session.allowProbes()).toBe(false);

      expect(mockDoc.getElementById('group-voltage')!.style.display).toBe('none');
      expect(mockDoc.getElementById('group-temp')!.style.display).toBe('block');
      expect(mockDoc.getElementById('group-gate-voltage')!.style.display).toBe('block');
      expect(mockDoc.getElementById('card-probes')!.style.display).toBe('none');
    });
  });

  describe('Serialized state round-trip with authoring metadata', () => {
    it('round-trips custom lesson authoring state losslessly through SerializedExperimentState and #e= hash', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      session.setCustomLessonMetadata({
        title: 'Custom Diode Lab',
        guidance: 'Observe electron depletion and conduction.',
        prediction: {
          prompt: 'Does current flow in reverse bias?',
          options: ['Yes', 'No, depletion blocks it'],
          correctIndex: 1,
          explanation: 'Reverse bias pulls carriers away from the junction.',
        },
        uiProfile: {
          showVoltageSlider: true,
          showGateVoltageSlider: true,
          showTemperatureSlider: false,
          showSwitchToggle: false,
          allowProbes: true,
        },
      });

      // Serialize
      const state = session.toSerializedState();
      expect(state.title).toBe('Custom Diode Lab');
      expect(state.guidance).toBe('Observe electron depletion and conduction.');
      expect(state.prediction?.prompt).toBe('Does current flow in reverse bias?');
      expect(state.uiProfile?.showGateVoltageSlider).toBe(true);
      expect(state.uiProfile?.showTempSlider).toBe(false);

      // Round-trip via #e= hash
      const hash = session.toShareHash();
      const decoded = decodeExperimentHash(hash);
      expect(decoded).not.toBeNull();
      expect(decoded!.title).toBe('Custom Diode Lab');

      // Restore into a fresh SimulationSession
      const restoredSession = SimulationSession.fromSerializedState(decoded!);
      expect(restoredSession.getEffectiveTitle()).toBe('Custom Diode Lab');
      expect(restoredSession.getEffectiveGuidance()).toBe('Observe electron depletion and conduction.');
      expect(restoredSession.getEffectivePrediction()?.prompt).toBe('Does current flow in reverse bias?');
      expect(restoredSession.getEffectivePrediction()?.correctIndex).toBe(1);

      // Verify student mode behavior on restored session
      expect(restoredSession.unlockAllControls).toBe(false);
      expect(restoredSession.showGateVoltageSlider()).toBe(true);
      expect(restoredSession.showTemperatureSlider()).toBe(false);
      expect(restoredSession.allowProbes()).toBe(true);
    });

    it('round-trips customPrediction = null (explicitly disabled prediction) losslessly', () => {
      const session = new SimulationSession('f1-wide-vs-narrow');
      expect(session.getEffectivePrediction()).toBeDefined();

      // Teacher explicitly disables prediction
      session.setCustomLessonMetadata({
        prediction: null,
      });
      expect(session.getEffectivePrediction()).toBeUndefined();

      // Serialize
      const state = session.toSerializedState();
      expect(state.prediction).toBeNull();

      // Hash round-trip
      const hash = session.toShareHash();
      const decoded = decodeExperimentHash(hash);
      expect(decoded).not.toBeNull();
      expect(decoded!.prediction).toBeNull();

      // Restore into a fresh session
      const restored = SimulationSession.fromSerializedState(decoded!);
      expect(restored.customPrediction).toBeNull();
      expect(restored.getEffectivePrediction()).toBeUndefined();

      // Round-trip again
      const state2 = restored.toSerializedState();
      expect(state2.prediction).toBeNull();
    });

    it('preserves customUIProfile allowedBrushes and allowedLayers when applying authoring modal text changes', () => {
      const mockDoc = createAuthoringMockDoc();
      const session = new SimulationSession('f1-wide-vs-narrow');
      session.customUIProfile = {
        visibleBrushes: ['metal', 'silicon'],
        visibleLayers: ['freeElectrons', 'electricField'],
      };
      const app = new BrowserApp(session);

      app.populateAuthoringModal(mockDoc as any);
      (mockDoc.getElementById('author-title') as MockElement).value = 'New Title';
      app.applyAuthoringModal(mockDoc as any);

      // Custom brushes and layers should not be dropped
      expect(session.customUIProfile?.visibleBrushes).toEqual(['metal', 'silicon']);
      expect(session.customUIProfile?.visibleLayers).toEqual(['freeElectrons', 'electricField']);
      expect(session.getEffectiveUIProfile().visibleBrushes).toEqual(['metal', 'silicon']);
    });
  });
});
