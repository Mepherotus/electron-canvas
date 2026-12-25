/**
 * @module tests/ui/phys4-polarity.test.ts — Behavioral oracles for PHYS-4 voltage-slider bounds, flipped-contact polarity mapping, Teacher/Student re-lock clamping, and signed-voltage consistency.
 * @scope Covers `syncVoltageSliderBounds`, `applyVoltageSliderInput`, `clampSessionVoltageToEffectiveRange`, and `applyElectrodeConfigPatch`/`updateActiveStepFromView`/`recordStepFromView` signed-voltage feedback on `f8-pn-diode`.
 * @anti-scope Must never launch a browser or GPU device; behavior is exercised through headless sessions and mock DOM elements.
 * @invariants
 * - THE phys4-polarity tests SHALL verify Student Mode clamps `#slider-voltage` to `[-8, 15]` while Teacher Mode allows `[-20, 20]`, `applyVoltageSliderInput` clamps `-14 -> -8` and `NaN -> 0` in Student Mode, and flipped contacts map displayed `-6 V` to raw source `+6 V`.
 * - THE phys4-polarity tests SHALL verify post-flip `+13 V` clamps to `-8 V` in Student Mode and `-13 V` in Teacher Mode, Teacher-to-Student re-lock clamps `-14 V -> -8 V`, and UI feedback reports the signed source voltage.
 * @see ../../src/ui/app.ts
 * @see ../../src/ui/sessionController.ts
 */
import { describe, it, expect } from 'vitest';
import {
  SimulationSession,
  syncVoltageSliderBounds,
  applyVoltageSliderInput,
  clampSessionVoltageToEffectiveRange,
  applyElectrodeConfigPatch,
} from '../../src/ui/app.js';

interface MockVoltageDom {
  slider: { min: string; max: string; value: string };
  val: { textContent: string | null };
  flipBtn: {
    attrs: Record<string, string>;
    setAttribute(name: string, value: string): void;
  };
  doc: { getElementById(id: string): unknown };
}

function createMockVoltageDom(): MockVoltageDom {
  const slider = { min: '', max: '', value: '' };
  const val = { textContent: null as string | null };
  const flipBtn = {
    attrs: {} as Record<string, string>,
    setAttribute(name: string, value: string) {
      flipBtn.attrs[name] = value;
    },
  };
  const elements: Record<string, unknown> = {
    'slider-voltage': slider,
    'val-voltage': val,
    'btn-flip-polarity': flipBtn,
  };
  return {
    slider,
    val,
    flipBtn,
    doc: { getElementById: (id: string) => elements[id] ?? null },
  };
}

describe('PHYS-4 polarity and Student-Mode voltageRange oracles', () => {
  it('D6: Student Mode bounds and input clamping vs Teacher Mode range', () => {
    const session = new SimulationSession('f8-pn-diode');
    const dom = createMockVoltageDom();

    const bounds = syncVoltageSliderBounds(session, dom.doc);
    expect(bounds).toEqual({
      min: -8,
      max: 15,
      displayVoltage: 6,
      flipped: false,
    });
    expect(dom.slider.min).toBe('-8');
    expect(dom.slider.max).toBe('15');
    expect(dom.slider.value).toBe('6');
    expect(dom.val.textContent).toBe('6.0 V');
    expect(dom.flipBtn.attrs['aria-pressed']).toBe('false');

    const clamped = applyVoltageSliderInput(session, -14, {
      voltageSlider: dom.slider,
      voltageVal: dom.val,
    });
    expect(clamped).toEqual({
      displayVoltage: -8,
      rawSourceVoltage: -8,
      clamped: true,
    });
    expect(session.scene.source.voltage).toBe(-8);
    expect(dom.slider.value).toBe('-8');
    expect(dom.val.textContent).toBe('-8.0 V');

    const nanInput = applyVoltageSliderInput(session, Number.NaN, {
      voltageSlider: dom.slider,
      voltageVal: dom.val,
    });
    expect(nanInput.displayVoltage).toBe(0);
    expect(nanInput.rawSourceVoltage).toBe(0);
    expect(session.scene.source.voltage).toBe(0);

    session.setTeacherUnlock(true);
    const teacherBounds = syncVoltageSliderBounds(session, dom.doc);
    expect(teacherBounds.min).toBe(-20);
    expect(teacherBounds.max).toBe(20);
    expect(dom.slider.min).toBe('-20');
    expect(dom.slider.max).toBe('20');

    const unclamped = applyVoltageSliderInput(session, -14, {
      voltageSlider: dom.slider,
      voltageVal: dom.val,
    });
    expect(unclamped).toEqual({
      displayVoltage: -14,
      rawSourceVoltage: -14,
      clamped: false,
    });
    expect(session.scene.source.voltage).toBe(-14);
  });

  it('D6: flipped-contact mapping, post-flip range clamping, and aria-pressed sync', () => {
    const session = new SimulationSession('f8-pn-diode');
    const dom = createMockVoltageDom();
    session.setSourceVoltage(13);
    expect(session.flipPolarity()).toBe(true);
    expect(session.isContactPolarityFlipped()).toBe(true);
    expect(session.getSignedSourceVoltage()).toBe(-13);

    const bounds = syncVoltageSliderBounds(session, dom.doc);
    expect(bounds.flipped).toBe(true);
    expect(bounds.displayVoltage).toBe(-13);
    expect(bounds.min).toBe(-8);
    expect(bounds.max).toBe(15);
    expect(dom.flipBtn.attrs['aria-pressed']).toBe('true');
    expect(dom.slider.value).toBe('-13');

    const clamped = clampSessionVoltageToEffectiveRange(session, {
      voltageSlider: dom.slider,
      voltageVal: dom.val,
    });
    expect(clamped).toEqual({
      displayVoltage: -8,
      rawSourceVoltage: 8,
      clamped: true,
    });
    expect(session.scene.source.voltage).toBe(8);
    expect(session.getSignedSourceVoltage()).toBe(-8);
    expect(dom.slider.value).toBe('-8');
    expect(dom.val.textContent).toBe('-8.0 V');

    const mapped = applyVoltageSliderInput(session, -6, {
      voltageSlider: dom.slider,
      voltageVal: dom.val,
    });
    expect(mapped.clamped).toBe(false);
    expect(mapped.displayVoltage).toBe(-6);
    expect(mapped.rawSourceVoltage).toBe(6);
    expect(session.scene.source.voltage).toBe(6);
    expect(session.getSignedSourceVoltage()).toBe(-6);

    const teacher = new SimulationSession('f8-pn-diode');
    teacher.setTeacherUnlock(true);
    teacher.setSourceVoltage(13);
    expect(teacher.flipPolarity()).toBe(true);
    const teacherClamp = clampSessionVoltageToEffectiveRange(teacher);
    expect(teacherClamp).toEqual({
      displayVoltage: -13,
      rawSourceVoltage: 13,
      clamped: false,
    });
    expect(teacher.getSignedSourceVoltage()).toBe(-13);
  });

  it('D6: Teacher-to-Student re-lock clamps out-of-range voltage', () => {
    const session = new SimulationSession('f8-pn-diode');
    session.setTeacherUnlock(true);
    session.setSourceVoltage(-14);
    expect(session.scene.source.voltage).toBe(-14);

    session.setTeacherUnlock(false);
    const dom = createMockVoltageDom();
    const clamped = clampSessionVoltageToEffectiveRange(session, {
      voltageSlider: dom.slider,
      voltageVal: dom.val,
    });
    expect(clamped).toEqual({
      displayVoltage: -8,
      rawSourceVoltage: -8,
      clamped: true,
    });
    expect(session.getSignedSourceVoltage()).toBe(-8);
    expect(session.scene.source.voltage).toBe(-8);
    expect(dom.slider.value).toBe('-8');
  });

  it('signed voltage consistency in applyElectrodeConfigPatch, updateActiveStepFromView, and recordStepFromView', () => {
    const session = new SimulationSession('f8-pn-diode');
    session.applyLessonStep(2, { skipWarmup: true });
    expect(session.flipPolarity()).toBe(true);

    const viewStep = session.updateActiveStepFromView({
      x0: 0,
      y0: 0,
      x1: 70,
      y1: 40,
    });
    expect(viewStep.sourceVoltage).toBe(-13);
    expect(viewStep.sourceVoltage).toBe(session.getSignedSourceVoltage());

    const recorded = session.recordStepFromView({
      x0: 2,
      y0: 2,
      x1: 68,
      y1: 38,
    });
    expect(recorded.sourceVoltage).toBe(session.getSignedSourceVoltage());

    const patchSession = new SimulationSession('f8-pn-diode');
    patchSession.applyLessonStep(2, { skipWarmup: true });
    expect(patchSession.flipPolarity()).toBe(true);
    const electrode = patchSession.scene.electrodes?.[0];
    expect(electrode).toBeDefined();
    const val = { textContent: null as string | null };
    const slider = { value: '' };
    applyElectrodeConfigPatch(
      patchSession,
      patchSession.state,
      undefined,
      electrode!.id,
      { dcVoltage: electrode!.dcVoltage - 0.5 },
      { voltageVal: val, voltageSlider: slider },
    );
    const signed = patchSession.getSignedSourceVoltage();
    expect(slider.value).toBe(signed.toString());
    expect(val.textContent).toBe(`${signed.toFixed(1)} V`);
  });
});
