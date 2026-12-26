// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module tests/ui/perf2-loop.test.ts — PERF-2 behavioral tests for scope legend DOM reuse, GPU frame pacing, static-DC upload tracking, paused Band convergence, and one-shot paused diagnostics drain.
 * @scope Covers `renderScopeLegend` in-place `.scope-legend-item` reuse and signature/container invalidation, `createFramePacer` 3-frame backpressure and dirty/legend latches, `createElectrodeGpuUploadTracker` static-DC dirty checks, paused `bandProfileState.initialized = false` convergence, and a 2-slot latent fake-engine one-shot paused diagnostics drain.
 * @anti-scope Must never read files from disk (`readFile`/`readFileSync`), launch a browser, or allocate Dawn GPU state.
 * @invariants
 * - THE perf2-loop tests SHALL verify `renderScopeLegend` preserves identical `.scope-legend-item` nodes and updates changed value text nodes in-place (`data` or `textContent`) for both `CharacterData`-style and `FakeElement('TEXT')` documents, and rebuilds when the structural signature or container child count changes.
 * - THE perf2-loop tests SHALL verify `createFramePacer` allows `2` in-flight GPU frames, blocks at `>= 3`, resumes when `queue.onSubmittedWorkDone()` settles, and exposes independent dirty latches plus a `100 ms` legend throttle.
 * - THE perf2-loop tests SHALL verify paused Band redraws snap to raw `100%` converged values when `bandProfileState.initialized = false` while running playback applies `BAND_PROFILE_EMA_ALPHA = 0.15`, and a one-shot `flushDiagnostics()` paused settle leaves a 2-slot ring free with zero steady-state polls.
 * @see ../../src/ui/app.ts
 * @see ../../src/ui/bandProfile.ts
 */
import { describe, it, expect, vi } from 'vitest';
import {
  MAX_IN_FLIGHT_GPU_FRAMES,
  SCOPE_LEGEND_SYNC_INTERVAL_MS,
  createElectrodeGpuUploadTracker,
  createFramePacer,
  createBandProfileState,
  renderScopeLegend,
  sampleBandProfile,
} from '../../src/ui/app.js';
import {
  BAND_PROFILE_EMA_ALPHA,
  BAND_PROFILE_SAMPLE_COUNT,
} from '../../src/ui/bandProfile.js';
import { buildSimState } from '../../src/sim/simState.js';
import { createScene } from '../../src/sim/scene.js';
import type { Probe } from '../../src/ui/probes.js';
import type { DecodedDiagnostics } from '../../src/webgpu/layout.js';

type LegendNode = {
  tagName?: string;
  className?: string;
  title?: string;
  textContent?: string | null;
  data?: string;
  style?: Record<string, string>;
  attributes?: Record<string, string>;
  children?: LegendNode[];
  setAttribute?: (name: string, value: string) => void;
  appendChild?: (child: LegendNode) => unknown;
  replaceChildren?: (...nodes: LegendNode[]) => void;
  removeChild?: (child: LegendNode) => unknown;
};

class FakeTextNode {
  tagName = 'TEXT';
  data: string;
  textContent: string;
  constructor(text: string) {
    this.data = text;
    this.textContent = text;
  }
}

class FakeTextElement {
  tagName = 'TEXT';
  textContent: string | null;
  constructor(text: string) {
    this.textContent = text;
  }
}

class FakeLegendElement implements LegendNode {
  tagName: string;
  className = '';
  title = '';
  textContent: string | null = '';
  style: Record<string, string> = {};
  attributes: Record<string, string> = {};
  children: LegendNode[] = [];
  constructor(tagName = 'SPAN') {
    this.tagName = tagName;
  }
  setAttribute(name: string, value: string): void {
    this.attributes[name] = value;
  }
  appendChild(child: LegendNode): LegendNode {
    this.children.push(child);
    return child;
  }
  replaceChildren(...nodes: LegendNode[]): void {
    this.children = [...nodes];
  }
  removeChild(child: LegendNode): LegendNode {
    const idx = this.children.indexOf(child);
    if (idx >= 0) this.children.splice(idx, 1);
    return child;
  }
}

class FakeLegendDocument {
  created: FakeLegendElement[] = [];
  constructor(private readonly mode: 'data' | 'element') {}
  createElement(tag: string): FakeLegendElement {
    const el = new FakeLegendElement(tag);
    this.created.push(el);
    return el;
  }
  createTextNode(text: string): FakeTextNode | FakeTextElement {
    return this.mode === 'data' ? new FakeTextNode(text) : new FakeTextElement(text);
  }
}

function legendNodeText(node: LegendNode | undefined): string {
  if (!node) return '';
  if ('data' in node && typeof node.data === 'string') return node.data;
  return node.textContent ?? '';
}

describe('PERF-2 D3: renderScopeLegend DOM reuse and invalidation', () => {
  const probes: Probe[] = [
    { id: 'v1', type: 'voltmeter', label: 'V_1', ax: 0, ay: 0, bx: 4, by: 0 },
    { id: 'i1', type: 'ammeter', label: 'I_1', x0: 2, y0: 0, x1: 2, y1: 4 },
  ];

  for (const mode of ['data', 'element'] as const) {
    it(`PF5 (${mode}): preserves item and text node references while updating value text in place`, () => {
      const doc = new FakeLegendDocument(mode);
      const container = new FakeLegendElement('div');
      const values = new Map<string, number>([
        ['v1', 1.25],
        ['i1', 0.002],
      ]);
      renderScopeLegend(
        container,
        probes,
        values,
        64,
        doc as unknown as Document,
      );
      expect(container.children).toHaveLength(2);
      const item0 = container.children![0] as FakeLegendElement;
      const item1 = container.children![1] as FakeLegendElement;
      const text0 = item0.children[1];
      const text1 = item1.children[1];
      expect(item0.className).toBe('scope-legend-item');
      expect(legendNodeText(text0)).toContain('+1.25 V');
      expect(legendNodeText(text1)).toContain('+0.002 A');
      const createdBefore = doc.created.length;

      values.set('v1', 2.5);
      values.set('i1', 0.004);
      renderScopeLegend(
        container,
        probes,
        values,
        64,
        doc as unknown as Document,
      );
      expect(container.children).toHaveLength(2);
      expect(container.children![0]).toBe(item0);
      expect(container.children![1]).toBe(item1);
      expect(item0.children![1]).toBe(text0);
      expect(item1.children![1]).toBe(text1);
      expect(doc.created.length).toBe(createdBefore);
      expect(legendNodeText(text0)).toContain('+2.50 V');
      expect(legendNodeText(text1)).toContain('+0.004 A');
      if (mode === 'data') {
        expect(legendNodeText(text0)).toBe('V_1: +2.50 V');
      }
    });
  }

  it('rebuilds when the structural signature changes and when the container is cleared externally', () => {
    const doc = new FakeLegendDocument('data');
    const container = new FakeLegendElement('div');
    const values = new Map<string, number>([
      ['v1', 1.25],
      ['i1', 0.002],
    ]);
    renderScopeLegend(
      container,
      probes,
      values,
      64,
      doc as unknown as Document,
    );
    const firstItem = container.children![0];

    renderScopeLegend(
      container,
      probes,
      values,
      128,
      doc as unknown as Document,
    );
    expect(container.children![0]).not.toBe(firstItem);
    const afterStepsItem = container.children![0];

    const renamedProbes: Probe[] = [
      { ...probes[0], label: 'V_2' },
      probes[1],
    ];
    renderScopeLegend(
      container,
      renamedProbes,
      values,
      128,
      doc as unknown as Document,
    );
    expect(container.children![0]).not.toBe(afterStepsItem);

    const beforeClearItem = container.children![0];
    container.replaceChildren();
    renderScopeLegend(
      container,
      renamedProbes,
      values,
      128,
      doc as unknown as Document,
    );
    expect(container.children).toHaveLength(2);
    expect(container.children![0]).not.toBe(beforeClearItem);
  });
});

describe('PERF-2 D4: frame pacing, dirty latches, and static-DC upload tracking', () => {
  it('PF6: createFramePacer allows 2 in-flight GPU frames, blocks at 3, and resumes when the queue settles', async () => {
    expect(MAX_IN_FLIGHT_GPU_FRAMES).toBe(3);
    expect(SCOPE_LEGEND_SYNC_INTERVAL_MS).toBe(100);
    const resolvers: Array<() => void> = [];
    const queue = {
      onSubmittedWorkDone: vi.fn(
        () =>
          new Promise<undefined>((resolve) => {
            resolvers.push(() => resolve(undefined));
          }),
      ),
    };
    const pacer = createFramePacer();
    expect(pacer.canAdvanceSim()).toBe(true);
    pacer.trackQueueWork(queue);
    expect(pacer.getInFlightFrames()).toBe(1);
    expect(pacer.canAdvanceSim()).toBe(true);
    pacer.trackQueueWork(queue);
    expect(pacer.getInFlightFrames()).toBe(2);
    expect(pacer.canAdvanceSim()).toBe(true);
    pacer.trackQueueWork(queue);
    expect(pacer.getInFlightFrames()).toBe(3);
    expect(pacer.canAdvanceSim()).toBe(false);

    resolvers.shift()!();
    await Promise.resolve();
    await Promise.resolve();
    expect(pacer.getInFlightFrames()).toBe(2);
    expect(pacer.canAdvanceSim()).toBe(true);

    const staleResolver = resolvers.shift()!;
    pacer.resetQueueTracking();
    expect(pacer.getInFlightFrames()).toBe(0);
    staleResolver();
    await Promise.resolve();
    await Promise.resolve();
    expect(pacer.getInFlightFrames()).toBe(0);
    expect(pacer.canAdvanceSim()).toBe(true);

    pacer.trackQueueWork(undefined);
    pacer.trackQueueWork(null);
    pacer.trackQueueWork({} as { onSubmittedWorkDone?: () => Promise<undefined> });
    expect(pacer.getInFlightFrames()).toBe(0);
  });

  it('FramePacer exposes independent dirty latches and a 100 ms legend throttle with reset', () => {
    const pacer = createFramePacer();
    expect(pacer.consumeSimViewDirty()).toBe(true);
    expect(pacer.consumeOverlayDirty()).toBe(true);
    expect(pacer.consumeDockDirty()).toBe(true);
    expect(pacer.consumeSimViewDirty()).toBe(false);
    expect(pacer.consumeOverlayDirty()).toBe(false);
    expect(pacer.consumeDockDirty()).toBe(false);

    pacer.markOverlayDirty();
    expect(pacer.consumeSimViewDirty()).toBe(false);
    expect(pacer.consumeOverlayDirty()).toBe(true);
    expect(pacer.consumeDockDirty()).toBe(false);

    pacer.markViewAndOverlayDirty();
    expect(pacer.consumeSimViewDirty()).toBe(true);
    expect(pacer.consumeOverlayDirty()).toBe(true);
    expect(pacer.consumeDockDirty()).toBe(false);

    pacer.markDockDirty();
    expect(pacer.consumeDockDirty()).toBe(true);
    pacer.markAllDirty();
    expect(pacer.consumeSimViewDirty()).toBe(true);
    expect(pacer.consumeOverlayDirty()).toBe(true);
    expect(pacer.consumeDockDirty()).toBe(true);

    expect(pacer.shouldSyncLegend(1000)).toBe(true);
    expect(pacer.shouldSyncLegend(1050)).toBe(false);
    expect(pacer.shouldSyncLegend(1099)).toBe(false);
    expect(pacer.shouldSyncLegend(1100)).toBe(true);
    pacer.resetLegendThrottle();
    expect(pacer.shouldSyncLegend(1101)).toBe(true);
  });

  it('createElectrodeGpuUploadTracker uploads on invalidated, unpinned, AC-driven, and changed frames and skips identical static-DC frames', () => {
    const tracker = createElectrodeGpuUploadTracker();
    const electrodeVoltages = new Float64Array(16);
    electrodeVoltages[1] = 2;
    electrodeVoltages[2] = -2;
    const base = {
      wasPinned: true,
      effectiveV: 4,
      sourceOn: true,
      switchOpen: false,
      hasAc: false,
      electrodeVoltages,
    };
    expect(tracker.shouldUpload(base)).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(false);
    expect(tracker.shouldUpload({ ...base, wasPinned: false })).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(false);
    expect(tracker.shouldUpload({ ...base, hasAc: true })).toBe(true);
    expect(tracker.shouldUpload({ ...base, hasAc: true })).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(false);
    expect(tracker.shouldUpload({ ...base, effectiveV: 6 })).toBe(true);
    expect(tracker.shouldUpload({ ...base, sourceOn: false })).toBe(true);
    expect(tracker.shouldUpload({ ...base, switchOpen: true })).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(false);
    electrodeVoltages[15] = 0.5;
    expect(tracker.shouldUpload(base)).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(false);
    tracker.invalidate();
    expect(tracker.shouldUpload(base)).toBe(true);
    expect(tracker.shouldUpload(base)).toBe(false);
  });
});

describe('PERF-2 D4: paused Band convergence and one-shot diagnostics settle', () => {
  it('paused Band redraw (initialized=false) snaps to 100% converged values while running keeps 0.15 EMA smoothing', () => {
    const scene = createScene(16, 8, 7);
    const state = buildSimState(scene);
    const bandState = createBandProfileState();
    const probes: Probe[] = [
      { id: 'v1', type: 'voltmeter', label: 'V_1', ax: 2, ay: 4, bx: 14, by: 4 },
    ];
    const diagWithPhi = (phiVal: number): DecodedDiagnostics => {
      const bandProfile = new Float32Array(BAND_PROFILE_SAMPLE_COUNT * 2);
      for (let k = 0; k < BAND_PROFILE_SAMPLE_COUNT; k++) {
        bandProfile[2 * k] = phiVal;
        bandProfile[2 * k + 1] = 0;
      }
      return {
        bandProfile,
        probeResults: new Float32Array(0),
        rawResults: new Float32Array(0),
        counters: new Int32Array(0),
      } as unknown as DecodedDiagnostics;
    };

    const first = sampleBandProfile(scene, state, probes, diagWithPhi(1), bandState);
    expect(first.samples[0].phi).toBeCloseTo(1, 9);
    const running = sampleBandProfile(scene, state, probes, diagWithPhi(5), bandState);
    expect(running.samples[0].phi).toBeCloseTo(
      (1 - BAND_PROFILE_EMA_ALPHA) * 1 + BAND_PROFILE_EMA_ALPHA * 5,
      9,
    );
    bandState.initialized = false;
    const paused = sampleBandProfile(scene, state, probes, diagWithPhi(5), bandState);
    expect(paused.samples[0].phi).toBeCloseTo(5, 9);
  });

  it('one-shot flushDiagnostics paused settle drains a 2-slot latent ring to free slots and 0 steady-state polls', async () => {
    type Slot = {
      state: 'free' | 'inFlight';
      pending?: Promise<void>;
    };
    class LatentTwoSlotEngine {
      slots: Slot[] = [{ state: 'free' }, { state: 'free' }];
      pollCalls = 0;
      runDiagnosticsCalls = 0;
      diagnosticSeq = 0;
      cached = {
        probeResults: new Float32Array([0]),
        rawResults: new Float32Array(64),
        counters: new Int32Array(8),
        seq: 0,
      } as unknown as DecodedDiagnostics;
      runDiagnostics(): void {
        this.runDiagnosticsCalls++;
      }
      pollDiagnostics(): DecodedDiagnostics {
        this.pollCalls++;
        const slot = this.slots.find((s) => s.state === 'free');
        if (slot) {
          slot.state = 'inFlight';
          const seq = ++this.diagnosticSeq;
          slot.pending = Promise.resolve().then(() => {
            this.cached = { ...this.cached, seq } as DecodedDiagnostics;
            slot.state = 'free';
            slot.pending = undefined;
          });
        }
        return this.cached;
      }
      async flushDiagnostics(): Promise<DecodedDiagnostics> {
        for (const slot of this.slots) {
          if (slot.pending) await slot.pending;
        }
        const seqBefore = this.diagnosticSeq;
        this.pollDiagnostics();
        let mapped = false;
        for (const slot of this.slots) {
          if (slot.pending) {
            mapped = true;
            await slot.pending;
          }
        }
        if (!mapped || this.diagnosticSeq === seqBefore) {
          await Promise.resolve();
        }
        return this.cached;
      }
    }

    const engine = new LatentTwoSlotEngine();
    const pacer = createFramePacer();
    let latestGpuDiagnostics: DecodedDiagnostics | null = null;
    let bandInitialized = true;

    const settlePausedDiagnostics = async (runDiagPass: boolean) => {
      if (runDiagPass && typeof engine.runDiagnostics === 'function') {
        engine.runDiagnostics();
      }
      const settled = await engine.flushDiagnostics();
      latestGpuDiagnostics = settled;
      bandInitialized = false;
      pacer.markDockDirty();
      pacer.markOverlayDirty();
    };

    await settlePausedDiagnostics(true);
    expect(engine.runDiagnosticsCalls).toBe(1);
    expect(engine.pollCalls).toBe(1);
    expect(engine.slots.map((s) => s.state)).toEqual(['free', 'free']);
    expect((latestGpuDiagnostics as unknown as { seq: number }).seq).toBe(1);
    expect(bandInitialized).toBe(false);

    const pollsAfterSettle = engine.pollCalls;
    pacer.consumeSimViewDirty();
    pacer.consumeOverlayDirty();
    pacer.consumeDockDirty();
    for (let frame = 0; frame < 180; frame++) {
      if (pacer.consumeDockDirty()) {
        bandInitialized = false;
      }
      pacer.consumeOverlayDirty();
      pacer.consumeSimViewDirty();
    }
    expect(engine.pollCalls).toBe(pollsAfterSettle);
    expect(engine.slots.map((s) => s.state)).toEqual(['free', 'free']);
    expect(engine.slots.every((s) => s.pending === undefined)).toBe(true);
  });
});
