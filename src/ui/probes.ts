// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/probes.ts — Interactive diagnostic probes (voltmeter, ammeter, thermometer), sliding-window signal smoothing, and real-time oscilloscope time plot.
 * @scope
 * - `ProbeType`, `Probe` (`VoltmeterProbe`, `AmmeterProbe`, `ThermometerProbe`), `ProbeHost`, `TimeSeriesRing` (`DEFAULT_SCOPE_RING_CAPACITY = 8192`, `version`, `timeAt`, `valueAt`, `lowerBoundTime`, `upperBoundTime`, `getSmoothedView`), and `ProbeManager` state (including `pruneToProbes`) for placed voltmeter, ammeter, and thermometer probes.
 * - `evaluateProbe`, `computeAveragedSeries`, and `computeLatestAveragedValue` for probe sampling and temporal moving-average filtering.
 * - `renderOscilloscope` 2D HUD DSO plotting (including pixel-column Y-T envelope and `< 0.5 px` X-Y/ghost decimation) and pointer hit-testing/dragging (`hitTestProbeHandle`, `moveProbeHandle`).
 * @anti-scope
 * - Must never mutate simulation physics state, grid fields, or particle kinematics (strictly a read-only diagnostic observer).
 * - Must never issue blocking GPU buffer readbacks directly; consumes the non-blocking cached GPU diagnostics passed to `ProbeManager.sample` / `refresh`, or evaluates host `SimState` (`ProbeHost`) state via `evaluateProbe`.
 * @invariants
 * - THE probes module SHALL feed `ProbeManager.sample` / `refresh` from cached GPU diagnostic reductions (`DecodedDiagnostics`) when they are supplied (deduplicating repeated `gpuDiagnostics.seq` values in `sample`), and SHALL fall back to direct `ProbeHost` evaluation (`evaluateProbe`) when they are not (headless tests and paused-state refreshes; the browser has no CPU-only mode).
 * - THE probes module SHALL sample ammeter current using `lineCurrent` 5-slice Gaussian spatial band averaging combined with step-normalized sliding-window temporal averaging (`averagingWindow`, default `512` simulation steps) and elapsed-time-normalized exponential moving average (`ammeterEmaAlpha`) smoothing in `ProbeManager.sample` (while `refresh` never mutates `emaValues`) so zero-mean thermal Johnson-Nyquist noise at `0.0 V` reads `~0.00 A` visually while responding smoothly to voltage changes.
 * - WHEN hit-testing interactive probe handles (`hitTestProbeHandle`) THE probes module SHALL accept a caller-supplied `hitRadiusSites` in world lattice units (the UI passes the 24 CSS px radius / 48 px touch target from `getProbeHitRadiusSites`).
 * - WHILE a voltmeter probe pair is active THE probes module SHALL compute potential difference `V(b) - V(a)` between measurement lead `(bx, by)` and reference lead `(ax, ay)` via `samplePhi(bx, by) - samplePhi(ax, ay)` when the circuit switch is closed (`!engine.scene.switchOpen`), no electrode has active AC drive (`!hasActiveAcElectrode(engine.pump.electrodes)`), and `|dPhi| > 1e-12 || engine.pump.electrodes.length > 0`, and otherwise via `voltageBetween` (`-\int E \cdot dl`) with `voltmeterSampleCount(segmentLength)` midpoint samples so active-AC and open-switch rotational Faraday inductive fields (`-\partial_t B`) are captured in full.
 * - THE probes module SHALL set `DEFAULT_SCOPE_RING_CAPACITY = 8192` samples (819.2 sim-time at `stepsPerFrame = 4`) so a `50 t/div` (`500` sim-time) slow-AC trace retains its full span without eviction.
 * - THE probes module SHALL assign per-type ordinal colors (`resolveProbeColor` / `resolveProbeColors`: Voltmeter `V_1=#38bdf8`, `V_2=#34d399`, `V_3+=#818cf8`; Ammeter `I_1=#fb7185`, `I_2=#f59e0b`, `I_3+=#f472b6`; Thermometer `T_1=#a855f7`, `T_2+=#eab308`) across canvas badges, `#scope-legend`, and `renderOscilloscope`.
 * - WHEN `renderOscilloscope` is invoked, THE probes module SHALL support both `Y-T` time-domain (`mode === 'yt'`) and `X-Y` (`I-V` curve tracer, `mode === 'xy'`) modes, rendering left/right axis ticks (`0V`, `±V_max`, `0A`, `±I_max`), a primary voltage `Peak / Min` badge, vertical dashed event markers (`options.events`), and a dashed `Ghost Trace` overlay (`options.ghostSeries`, `alpha = 0.42`, `setLineDash([5, 4])`).
 * - WHEN `renderOscilloscope` renders the compact info label, THE probes module SHALL print `Avg ${avgSteps} steps` when `options.avgSteps > 1` (falling back to `Avg ${avgWindow}×` when omitted), format a finite `latestValue` as unsigned `toFixed(2)` even with an empty ring, and clamp event-marker labels to `[leftMargin + 48, leftMargin + plotW - 44]`.
 * - WHEN `renderOscilloscope` reads a `TimeSeriesRing`, THE probes module SHALL use the preallocated `getSmoothedView(avgWindow)` cache (`0` ULP identical to `computeAveragedSeries` across wraparound and live window changes, direct raw copy for `w <= 1`, causal raw running sum for `w > 1`), scan the exact `[lowerBoundTime(tStart), upperBoundTime(tEnd))` visible domain for unit auto-scale and the `Peak / Min` badge when `timePerDiv > 0`, decimate `Y-T` traces above `2 * cols` visible samples via integer pixel-column entry/min/max/exit envelopes (`<= 4 * cols` vertices), decimate `X-Y`/ghost polylines at `< 0.5 px` screen distance while preserving the exact final operating-point disc, and cache ghost smoothing in a `WeakMap` so steady-state playback allocates `0 B`.
 * - WHEN `ProbeManager.pruneToProbes(probes)` runs, THE probes module SHALL evict ring buffers, latest values, and EMA entries for probe IDs absent from `probes` without allocating a `Set`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0013-gaussian-spatial-band-averaging-for-ammeters.md
 * @see ../../docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
 */

import type { SimState } from '../sim/simState.js';
import { hasActiveAcElectrode, type DecodedDiagnostics } from '../webgpu/layout.js';
import {
  voltageBetween,
  voltmeterSampleCount,
  lineCurrent,
  regionTemperature,
  type Rect,
} from '../sim/diagnostics.js';

export type ProbeHost = Pick<SimState, 'scene' | 'world' | 'grid' | 'nuclei' | 'pump'>;

export type ProbeType = 'voltmeter' | 'ammeter' | 'thermometer';

export interface VoltmeterProbe {
  id: string;
  type: 'voltmeter';
  label: string;
  ax: number;
  ay: number; // reference (-) lead in world sites
  bx: number;
  by: number; // measurement (+) lead in world sites
}

export interface AmmeterProbe {
  id: string;
  type: 'ammeter';
  label: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number; // axis-aligned segment in world sites
}

export interface ThermometerProbe {
  id: string;
  type: 'thermometer';
  label: string;
  x: number;
  y: number; // center of sampling box
  radius?: number; // legacy fallback (default 2 sites)
  rx?: number; // half-width in world sites
  ry?: number; // half-height in world sites
}

export type Probe = VoltmeterProbe | AmmeterProbe | ThermometerProbe;

const VOLTMETER_PALETTE = ['#38bdf8', '#34d399', '#818cf8'] as const;
const AMMETER_PALETTE = ['#fb7185', '#f59e0b', '#f472b6'] as const;
const THERMOMETER_PALETTE = ['#a855f7', '#eab308'] as const;

/**
 * Resolves the per-type ordinal color for a probe within `allProbes`:
 * - Voltmeters: V_1 = #38bdf8 (cyan), V_2 = #34d399 (emerald), V_3+ = #818cf8.
 * - Ammeters: I_1 = #fb7185 (coral), I_2 = #f59e0b (amber), I_3+ = #f472b6.
 * - Thermometers: T_1 = #a855f7 (purple), T_2+ = #eab308.
 */
export function resolveProbeColor(probe: Probe, allProbes: ReadonlyArray<Probe>): string {
  let ordinal = 0;
  for (let i = 0; i < allProbes.length; i++) {
    const p = allProbes[i];
    if (p.id === probe.id || p === probe) {
      break;
    }
    if (p.type === probe.type) {
      ordinal++;
    }
  }
  switch (probe.type) {
    case 'voltmeter':
      return VOLTMETER_PALETTE[Math.min(ordinal, VOLTMETER_PALETTE.length - 1)];
    case 'ammeter':
      return AMMETER_PALETTE[Math.min(ordinal, AMMETER_PALETTE.length - 1)];
    case 'thermometer':
      return THERMOMETER_PALETTE[Math.min(ordinal, THERMOMETER_PALETTE.length - 1)];
  }
}

/**
 * Resolves per-type ordinal colors for all probes in `probes`.
 */
export function resolveProbeColors(probes: ReadonlyArray<Probe>): string[] {
  return probes.map((p) => resolveProbeColor(p, probes));
}

export const DEFAULT_SCOPE_RING_CAPACITY = 8192;
export const SCOPE_DIVISIONS = 10;

export const DEFAULT_UNIT_MIN_SPANS: Readonly<Record<string, number>> = {
  V: 2.0,
  A: 0.5,
  '°': 0.2,
  K: 0.2,
};
export const DEFAULT_MIN_SPAN = 1.0;

export interface OscilloscopeEventMarker {
  time: number;
  label: string;
  color?: string;
}

export interface OscilloscopeGhostSeries {
  label: string;
  color: string;
  unit: string;
  times: Float64Array;
  values: Float64Array;
}

export interface OscilloscopeOptions {
  /** Moving average window size in samples (e.g., 1 = Off, 4 = Light, 16 = Medium, 64 = Heavy). */
  averagingWindow?: number;
  /** Scope averaging window in simulation steps for the compact `Avg N steps` readout. */
  avgSteps?: number;
  /** Simulation time units per horizontal division (10 divisions total). If <= 0 or omitted, auto-fits full buffer time span. */
  timePerDiv?: number;
  /** Optional per-unit minimum vertical span overrides. */
  unitMinSpans?: Record<string, number>;
  /** Oscilloscope display mode: 'yt' (time domain, default) or 'xy' (I-V curve tracer). */
  mode?: 'yt' | 'xy';
  /** Transient event markers (polarity flip, switch toggle, step) rendered as vertical dashed lines in Y-T mode. */
  events?: ReadonlyArray<OscilloscopeEventMarker>;
  /** Reference Ghost Trace series rendered as faint dashed curves (alpha = 0.42, setLineDash([5, 4])). */
  ghostSeries?: ReadonlyArray<OscilloscopeGhostSeries>;
}

/**
 * Bounded ring buffer holding recent time-series samples for oscilloscope visualization.
 */
export class TimeSeriesRing {
  readonly capacity: number;
  private readonly _times: Float64Array;
  private readonly _values: Float64Array;
  private _head: number = 0;
  private _count: number = 0;
  private _version: number = 0;
  private _smoothTimes?: Float64Array;
  private _smoothValues?: Float64Array;
  private _smoothVersion = -1;
  private _smoothWindow = -1;
  private _smoothCount = -1;
  private _smoothView?: { times: Float64Array; smoothed: Float64Array; count: number };

  constructor(capacity: number = 300) {
    this.capacity = Math.max(1, capacity);
    this._times = new Float64Array(this.capacity);
    this._values = new Float64Array(this.capacity);
  }

  push(time: number, value: number): void {
    this._times[this._head] = time;
    this._values[this._head] = value;
    this._head = (this._head + 1) % this.capacity;
    if (this._count < this.capacity) {
      this._count++;
    }
    this._version++;
  }

  get count(): number {
    return this._count;
  }

  get version(): number {
    return this._version;
  }

  timeAt(i: number): number {
    if (i < 0 || i >= this._count) return 0;
    const oldest = this._count === this.capacity ? this._head : 0;
    return this._times[(oldest + i) % this.capacity];
  }

  valueAt(i: number): number {
    if (i < 0 || i >= this._count) return 0;
    const oldest = this._count === this.capacity ? this._head : 0;
    return this._values[(oldest + i) % this.capacity];
  }

  lowerBoundTime(tMin: number): number {
    const oldest = this._count === this.capacity ? this._head : 0;
    let lo = 0;
    let hi = this._count;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this._times[(oldest + mid) % this.capacity] < tMin) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  upperBoundTime(tMax: number): number {
    const oldest = this._count === this.capacity ? this._head : 0;
    let lo = 0;
    let hi = this._count;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (this._times[(oldest + mid) % this.capacity] <= tMax) {
        lo = mid + 1;
      } else {
        hi = mid;
      }
    }
    return lo;
  }

  getSmoothedView(windowSize: number): {
    readonly times: Float64Array;
    readonly smoothed: Float64Array;
    readonly count: number;
  } {
    const w = Math.max(1, Math.round(windowSize || 1));
    const count = this._count;
    if (this._smoothTimes === undefined || this._smoothValues === undefined) {
      this._smoothTimes = new Float64Array(this.capacity);
      this._smoothValues = new Float64Array(this.capacity);
    }
    if (this._smoothVersion === this._version && this._smoothWindow === w && this._smoothCount === count) {
      if (!this._smoothView) {
        this._smoothView = {
          times: this._smoothTimes,
          smoothed: this._smoothValues,
          count,
        };
      }
      this._smoothView.count = count;
      return this._smoothView;
    }
    const oldest = this._count === this.capacity ? this._head : 0;
    const smoothTimes = this._smoothTimes;
    const smoothValues = this._smoothValues;
    for (let i = 0; i < count; i++) {
      smoothTimes[i] = this._times[(oldest + i) % this.capacity];
    }
    if (w <= 1) {
      for (let i = 0; i < count; i++) {
        smoothValues[i] = this._values[(oldest + i) % this.capacity];
      }
    } else {
      let runningSum = 0;
      for (let i = 0; i < count; i++) {
        runningSum += this._values[(oldest + i) % this.capacity];
        if (i >= w) {
          runningSum -= this._values[(oldest + i - w) % this.capacity];
          smoothValues[i] = runningSum / w;
        } else {
          smoothValues[i] = runningSum / (i + 1);
        }
      }
    }
    this._smoothVersion = this._version;
    this._smoothWindow = w;
    this._smoothCount = count;
    if (!this._smoothView || this._smoothView.times !== smoothTimes) {
      this._smoothView = { times: smoothTimes, smoothed: smoothValues, count };
    }
    this._smoothView.count = count;
    return this._smoothView;
  }

  latestAverage(windowSteps: number = 1, dt: number = 1): number {
    if (this._count === 0) {
      return 0;
    }
    const w = Math.max(1, Math.round(windowSteps || 1));
    const maxSamples = Math.min(this._count, w);
    const newestIdx = (this._head - 1 + this.capacity) % this.capacity;
    const tLatest = this._times[newestIdx];
    const cutoff = tLatest - (w - 0.5) * dt;
    let sum = 0 + this._values[newestIdx];
    let n = 1;
    for (let i = 1; i < maxSamples; i++) {
      const idx = (this._head - 1 - i + this.capacity) % this.capacity;
      if (this._times[idx] <= cutoff) {
        break;
      }
      sum += this._values[idx];
      n++;
    }
    return sum / n;
  }

  clear(): void {
    this._head = 0;
    this._count = 0;
    this._version++;
  }

  values(): {
    times: Float64Array;
    values: Float64Array;
    count: number;
    latest: number;
    min: number;
    max: number;
  } {
    const count = this._count;
    const times = new Float64Array(count);
    const values = new Float64Array(count);

    if (count === 0) {
      return {
        times,
        values,
        count: 0,
        latest: 0,
        min: 0,
        max: 0,
      };
    }

    const start = this._count === this.capacity ? this._head : 0;
    let min = Infinity;
    let max = -Infinity;
    let latest = 0;

    for (let i = 0; i < count; i++) {
      const idx = (start + i) % this.capacity;
      const t = this._times[idx];
      const v = this._values[idx];
      times[i] = t;
      values[i] = v;
      if (v < min) min = v;
      if (v > max) max = v;
      if (i === count - 1) {
        latest = v;
      }
    }

    return {
      times,
      values,
      count,
      latest,
      min,
      max,
    };
  }
}

/**
 * Computes a causal trailing moving average series using a running sum in O(N) time.
 */
export function computeAveragedSeries(
  values: Float64Array,
  windowSize: number,
): Float64Array {
  const n = values.length;
  const w = Math.max(1, Math.round(windowSize || 1));
  const out = new Float64Array(n);
  if (n === 0) return out;
  if (w <= 1) {
    out.set(values);
    return out;
  }
  let runningSum = 0;
  for (let i = 0; i < n; i++) {
    runningSum += values[i];
    if (i >= w) {
      runningSum -= values[i - w];
      out[i] = runningSum / w;
    } else {
      out[i] = runningSum / (i + 1);
    }
  }
  return out;
}

/**
 * Computes the mean of the samples within the latest `windowSteps` simulation steps in a time series ring buffer without heap allocation.
 */
export function computeLatestAveragedValue(
  ring: TimeSeriesRing,
  windowSteps: number,
  dt: number = 1,
): number {
  return ring.latestAverage(windowSteps, dt);
}

const ghostSmoothCache = new WeakMap<
  Float64Array,
  { w: number; len: number; out: Float64Array }
>();

function getCachedGhostSmoothed(values: Float64Array, avgWindow: number): Float64Array {
  const w = Math.max(1, Math.round(avgWindow || 1));
  const len = values.length;
  const cached = ghostSmoothCache.get(values);
  if (cached && cached.w === w && cached.len === len) {
    return cached.out;
  }
  const out = computeAveragedSeries(values, w);
  ghostSmoothCache.set(values, { w, len, out });
  return out;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Evaluates the instant physical value measured by the probe.
 * When `gpuDiagnostics` and a valid `probeIndex` are provided, returns the GPU-reduced reading.
 * Otherwise falls back to direct CPU evaluation over `engine`.
 */
export function evaluateProbe(
  probe: Probe,
  engine: ProbeHost,
  gpuDiagnostics?: DecodedDiagnostics | null,
  probeIndex?: number,
): number {
  if (
    gpuDiagnostics &&
    probeIndex !== undefined &&
    probeIndex >= 0 &&
    probeIndex < gpuDiagnostics.probeResults.length
  ) {
    return gpuDiagnostics.probeResults[probeIndex];
  }

  switch (probe.type) {
    case 'voltmeter': {
      if (!engine.scene.switchOpen && !hasActiveAcElectrode(engine.pump.electrodes)) {
        const dPhi =
          engine.grid.samplePhi(probe.bx, probe.by) -
          engine.grid.samplePhi(probe.ax, probe.ay);
        if (Math.abs(dPhi) > 1e-12 || engine.pump.electrodes.length > 0) {
          return dPhi;
        }
      }
      const segmentLength = Math.hypot(probe.bx - probe.ax, probe.by - probe.ay);
      const samples = voltmeterSampleCount(segmentLength);
      return voltageBetween(engine.grid, probe.ax, probe.ay, probe.bx, probe.by, samples);
    }

    case 'ammeter': {
      // Evaluates directed lineCurrent along the segment normal, matching the HUD sense arrow
      let { x0, y0, x1, y1 } = probe;
      if (x0 !== x1 && y0 !== y1) {
        if (Math.abs(x1 - x0) >= Math.abs(y1 - y0)) {
          y1 = y0;
        } else {
          x1 = x0;
        }
      }
      const segmentLength = Math.hypot(x1 - x0, y1 - y0);
      const samples = Math.max(8, Math.ceil(2 * segmentLength));
      const offsets = [-2, -1, 0, 1, 2];
      const weights = [0.1, 0.2, 0.4, 0.2, 0.1];
      const isVertical = x0 === x1;
      let sum = 0;
      let wSum = 0;
      for (let k = 0; k < offsets.length; k++) {
        const off = offsets[k];
        const w = weights[k];
        if (isVertical) {
          const sx = clamp(x0 + off, 0, engine.scene.width);
          sum += w * lineCurrent(engine.grid, sx, y0, sx, y1, samples);
          wSum += w;
        } else {
          const sy = clamp(y0 + off, 0, engine.scene.height);
          sum += w * lineCurrent(engine.grid, x0, sy, x1, sy, samples);
          wSum += w;
        }
      }
      return wSum > 0 ? sum / wSum : 0;
    }

    case 'thermometer': {
      const rx = probe.rx ?? probe.radius ?? 2;
      const ry = probe.ry ?? probe.radius ?? 2;
      const rect: Rect = {
        x0: probe.x - rx,
        y0: probe.y - ry,
        x1: probe.x + rx,
        y1: probe.y + ry,
      };
      return regionTemperature(engine.nuclei, rect);
    }
  }
}

/**
 * Manages probe time series ring buffers and smoothed values, feeding either from
 * GPU-reduced diagnostic results (`WebGPUEngine.pollDiagnostics()`) or direct CPU evaluation.
 */
export class ProbeManager {
  readonly rings = new Map<string, TimeSeriesRing>();
  readonly latestValues = new Map<string, number>();
  readonly emaValues = new Map<string, number>();
  averagingWindow: number;
  ammeterEmaAlpha: number;
  private lastSampledSeq = 0;
  private lastSampleTime: number | null = null;

  constructor(averagingWindow: number = 512, ammeterEmaAlpha: number = 0.15) {
    this.averagingWindow = averagingWindow;
    this.ammeterEmaAlpha = ammeterEmaAlpha;
  }

  getRing(probeId: string, capacity: number = DEFAULT_SCOPE_RING_CAPACITY): TimeSeriesRing {
    let ring = this.rings.get(probeId);
    if (!ring) {
      ring = new TimeSeriesRing(capacity);
      this.rings.set(probeId, ring);
    }
    return ring;
  }

  clear(): void {
    this.rings.clear();
    this.latestValues.clear();
    this.emaValues.clear();
    this.lastSampledSeq = 0;
    this.lastSampleTime = null;
  }

  pruneToProbes(probes: readonly Probe[]): void {
    for (const id of this.rings.keys()) {
      if (!probes.some((p) => p.id === id)) { this.rings.delete(id); }
    }
    for (const id of this.latestValues.keys()) {
      if (!probes.some((p) => p.id === id)) { this.latestValues.delete(id); }
    }
    for (const id of this.emaValues.keys()) {
      if (!probes.some((p) => p.id === id)) { this.emaValues.delete(id); }
    }
  }

  private smoothAmmeterValue(
    probeId: string,
    windowAvg: number,
    alpha: number = this.ammeterEmaAlpha,
  ): number {
    const prev = this.emaValues.get(probeId) ?? 0;
    const nextEma = prev + alpha * (windowAvg - prev);
    this.emaValues.set(probeId, nextEma);
    return Math.abs(nextEma) < 0.005 ? 0 : nextEma;
  }

  sample(
    probes: readonly Probe[],
    time: number,
    engine: ProbeHost,
    gpuDiagnostics?: DecodedDiagnostics | null,
  ): void {
    if (
      gpuDiagnostics?.seq !== undefined &&
      gpuDiagnostics.seq === this.lastSampledSeq
    ) {
      return;
    }
    if (gpuDiagnostics?.seq !== undefined) {
      this.lastSampledSeq = gpuDiagnostics.seq;
    }
    const dt = engine.world.dt;
    const elapsedSteps =
      this.lastSampleTime === null
        ? 4
        : Math.max(0, (time - this.lastSampleTime) / dt);
    this.lastSampleTime = time;
    const alpha = 1 - Math.pow(1 - this.ammeterEmaAlpha, elapsedSteps / 4);
    for (let i = 0; i < probes.length; i++) {
      const probe = probes[i];
      const val = evaluateProbe(probe, engine, gpuDiagnostics, i);
      const ring = this.getRing(probe.id);
      ring.push(time, val);
      const windowAvg = computeLatestAveragedValue(
        ring,
        this.averagingWindow,
        dt,
      );
      this.latestValues.set(
        probe.id,
        probe.type === 'ammeter'
          ? this.smoothAmmeterValue(probe.id, windowAvg, alpha)
          : windowAvg,
      );
    }
  }

  refresh(
    probes: readonly Probe[],
    engine: ProbeHost,
    gpuDiagnostics?: DecodedDiagnostics | null,
  ): void {
    const dt = engine.world.dt;
    for (let i = 0; i < probes.length; i++) {
      const probe = probes[i];
      const ring = this.getRing(probe.id);
      if (ring.count > 0) {
        const windowAvg = computeLatestAveragedValue(
          ring,
          this.averagingWindow,
          dt,
        );
        if (probe.type === 'ammeter') {
          const rawEma = this.emaValues.get(probe.id) ?? windowAvg;
          const shown = Math.abs(rawEma) < 0.005 ? 0 : rawEma;
          this.latestValues.set(probe.id, shown);
        } else {
          this.latestValues.set(probe.id, windowAvg);
        }
      } else {
        const val = evaluateProbe(probe, engine, gpuDiagnostics, i);
        this.latestValues.set(
          probe.id,
          probe.type === 'ammeter'
            ? Math.abs(val) < 0.005
              ? 0
              : val
            : val,
        );
      }
    }
  }
}

/**
 * Tests if (worldX, worldY) is within hitRadiusSites of any handle across probes.
 * Returns the closest matching handle, or null if none hit.
 */
export function hitTestProbeHandle(
  probes: readonly Probe[],
  worldX: number,
  worldY: number,
  hitRadiusSites: number,
): { probeId: string; handle: 'a' | 'b' | 'center' } | null {
  let bestMatch: { probeId: string; handle: 'a' | 'b' | 'center' } | null = null;
  let bestDist = hitRadiusSites;

  function check(probeId: string, handle: 'a' | 'b' | 'center', hx: number, hy: number) {
    const dist = Math.hypot(worldX - hx, worldY - hy);
    if (dist <= hitRadiusSites && (bestMatch === null || dist < bestDist)) {
      bestDist = dist;
      bestMatch = { probeId, handle };
    }
  }

  for (const probe of probes) {
    switch (probe.type) {
      case 'voltmeter':
        check(probe.id, 'a', probe.ax, probe.ay);
        check(probe.id, 'b', probe.bx, probe.by);
        check(probe.id, 'center', (probe.ax + probe.bx) / 2, (probe.ay + probe.by) / 2);
        break;

      case 'ammeter':
        check(probe.id, 'a', probe.x0, probe.y0);
        check(probe.id, 'b', probe.x1, probe.y1);
        check(probe.id, 'center', (probe.x0 + probe.x1) / 2, (probe.y0 + probe.y1) / 2);
        break;

      case 'thermometer':
        check(probe.id, 'center', probe.x, probe.y);
        break;
    }
  }

  return bestMatch;
}

/**
 * Moves or translates a probe handle in world coordinates, clamping within scene bounds.
 */
export function moveProbeHandle(
  probe: Probe,
  handle: 'a' | 'b' | 'center',
  worldX: number,
  worldY: number,
  sceneW: number,
  sceneH: number,
): void {
  const clampedX = clamp(worldX, 0, sceneW);
  const clampedY = clamp(worldY, 0, sceneH);

  switch (probe.type) {
    case 'voltmeter': {
      if (handle === 'a') {
        probe.ax = clampedX;
        probe.ay = clampedY;
      } else if (handle === 'b') {
        probe.bx = clampedX;
        probe.by = clampedY;
      } else if (handle === 'center') {
        const cx = (probe.ax + probe.bx) / 2;
        const cy = (probe.ay + probe.by) / 2;
        let dx = worldX - cx;
        let dy = worldY - cy;

        const minX = Math.min(probe.ax, probe.bx);
        const maxX = Math.max(probe.ax, probe.bx);
        const minY = Math.min(probe.ay, probe.by);
        const maxY = Math.max(probe.ay, probe.by);

        if (maxX - minX <= sceneW) {
          dx = Math.max(-minX, Math.min(sceneW - maxX, dx));
        }
        if (maxY - minY <= sceneH) {
          dy = Math.max(-minY, Math.min(sceneH - maxY, dy));
        }

        probe.ax = clamp(probe.ax + dx, 0, sceneW);
        probe.bx = clamp(probe.bx + dx, 0, sceneW);
        probe.ay = clamp(probe.ay + dy, 0, sceneH);
        probe.by = clamp(probe.by + dy, 0, sceneH);
      }
      break;
    }

    case 'ammeter': {
      if (handle === 'center') {
        const cx = (probe.x0 + probe.x1) / 2;
        const cy = (probe.y0 + probe.y1) / 2;
        let dx = worldX - cx;
        let dy = worldY - cy;

        const minX = Math.min(probe.x0, probe.x1);
        const maxX = Math.max(probe.x0, probe.x1);
        const minY = Math.min(probe.y0, probe.y1);
        const maxY = Math.max(probe.y0, probe.y1);

        if (maxX - minX <= sceneW) {
          dx = Math.max(-minX, Math.min(sceneW - maxX, dx));
        }
        if (maxY - minY <= sceneH) {
          dy = Math.max(-minY, Math.min(sceneH - maxY, dy));
        }

        probe.x0 = clamp(probe.x0 + dx, 0, sceneW);
        probe.x1 = clamp(probe.x1 + dx, 0, sceneW);
        probe.y0 = clamp(probe.y0 + dy, 0, sceneH);
        probe.y1 = clamp(probe.y1 + dy, 0, sceneH);
      } else if (handle === 'a') {
        const anchorX = probe.x1;
        const anchorY = probe.y1;
        const dx = clampedX - anchorX;
        const dy = clampedY - anchorY;

        if (Math.abs(dx) >= Math.abs(dy)) {
          // Horizontal
          probe.y0 = anchorY;
          if (Math.abs(dx) < 1) {
            if (dx >= 0) {
              probe.x0 = anchorX + 1 <= sceneW ? anchorX + 1 : anchorX - 1;
            } else {
              probe.x0 = anchorX - 1 >= 0 ? anchorX - 1 : anchorX + 1;
            }
          } else {
            probe.x0 = clampedX;
          }
        } else {
          // Vertical
          probe.x0 = anchorX;
          if (Math.abs(dy) < 1) {
            if (dy >= 0) {
              probe.y0 = anchorY + 1 <= sceneH ? anchorY + 1 : anchorY - 1;
            } else {
              probe.y0 = anchorY - 1 >= 0 ? anchorY - 1 : anchorY + 1;
            }
          } else {
            probe.y0 = clampedY;
          }
        }
      } else if (handle === 'b') {
        const anchorX = probe.x0;
        const anchorY = probe.y0;
        const dx = clampedX - anchorX;
        const dy = clampedY - anchorY;

        if (Math.abs(dx) >= Math.abs(dy)) {
          // Horizontal
          probe.y1 = anchorY;
          if (Math.abs(dx) < 1) {
            if (dx >= 0) {
              probe.x1 = anchorX + 1 <= sceneW ? anchorX + 1 : anchorX - 1;
            } else {
              probe.x1 = anchorX - 1 >= 0 ? anchorX - 1 : anchorX + 1;
            }
          } else {
            probe.x1 = clampedX;
          }
        } else {
          // Vertical
          probe.x1 = anchorX;
          if (Math.abs(dy) < 1) {
            if (dy >= 0) {
              probe.y1 = anchorY + 1 <= sceneH ? anchorY + 1 : anchorY - 1;
            } else {
              probe.y1 = anchorY - 1 >= 0 ? anchorY - 1 : anchorY + 1;
            }
          } else {
            probe.y1 = clampedY;
          }
        }
      }
      break;
    }

    case 'thermometer': {
      if (handle === 'center') {
        probe.x = clampedX;
        probe.y = clampedY;
      }
      break;
    }
  }
}

function formatDivScale(val: number): string {
  if (!Number.isFinite(val) || val <= 0) return '--';
  if (val >= 100) return val.toFixed(0);
  if (val >= 10) return val.toFixed(1);
  if (val >= 1) return val.toFixed(1);
  const s2 = val.toFixed(2);
  return s2.endsWith('0') ? val.toFixed(1) : s2;
}

/**
 * Renders the oscilloscope time plot onto a 2D canvas context.
 */
export function renderOscilloscope(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  series: ReadonlyArray<{
    label: string;
    color: string;
    unit: string;
    ring: TimeSeriesRing;
    latestValue?: number;
  }>,
  options?: OscilloscopeOptions,
): void {
  // Clear and fill dark slate background
  ctx.fillStyle = '#0B1020';
  ctx.fillRect(0, 0, width, height);

  if (width <= 0 || height <= 0) {
    return;
  }

  const topMargin = 22;
  const bottomMargin = 8;
  const leftMargin = 8;
  const rightMargin = 8;
  const plotW = Math.max(1, width - leftMargin - rightMargin);
  const plotH = Math.max(1, height - topMargin - bottomMargin);

  const avgWindow = Math.max(1, Math.round(options?.averagingWindow ?? 1));
  const avgSteps = Math.max(1, Math.round(options?.avgSteps ?? 1));
  const timePerDiv = options?.timePerDiv && options.timePerDiv > 0 ? options.timePerDiv : 0;

  // Pre-extract series data and preallocated smoothed views
  const seriesData = series.map((s) => {
    const view = s.ring.getSmoothedView(avgWindow);
    const latestSmoothed =
      s.latestValue !== undefined && Number.isFinite(s.latestValue)
        ? s.latestValue
        : view.count > 0
          ? view.smoothed[view.count - 1]
          : 0;
    return {
      series: s,
      view,
      smoothedValues: view.smoothed,
      latestSmoothed,
    };
  });

  // Determine global time window across series
  let globalTMin = Infinity;
  let globalTMax = -Infinity;
  let hasTimeData = false;

  for (const item of seriesData) {
    const view = item.view;
    if (view.count > 0) {
      hasTimeData = true;
      const firstT = view.times[0];
      const lastT = view.times[view.count - 1];
      if (firstT < globalTMin) globalTMin = firstT;
      if (lastT > globalTMax) globalTMax = lastT;
    }
  }

  let tStart: number;
  let tEnd: number;
  let tSpan: number;

  if (timePerDiv > 0) {
    const windowSpan = SCOPE_DIVISIONS * timePerDiv;
    tEnd = hasTimeData ? Math.max(globalTMin + windowSpan, globalTMax) : windowSpan;
    tStart = tEnd - windowSpan;
    tSpan = windowSpan;
  } else {
    tStart = hasTimeData ? globalTMin : 0;
    tEnd = hasTimeData ? globalTMax : 0;
    tSpan = hasTimeData ? globalTMax - globalTMin : 0;
  }

  // 1. Group series data by physical unit
  const unitGroups = new Map<string, typeof seriesData>();
  for (const item of seriesData) {
    const u = item.series.unit || '';
    let grp = unitGroups.get(u);
    if (!grp) {
      grp = [];
      unitGroups.set(u, grp);
    }
    grp.push(item);
  }

  // 2. Compute independent [min, max] per unit group across visible samples
  interface UnitScale {
    unit: string;
    min: number;
    max: number;
    rawMin: number;
    rawMax: number;
    hasData: boolean;
    zeroFrac: number;
  }
  const unitScales = new Map<string, UnitScale>();

  for (const [unit, groupItems] of unitGroups.entries()) {
    let uMin = Infinity;
    let uMax = -Infinity;
    let uHasData = false;

    for (const item of groupItems) {
      const view = item.view;
      const smoothedValues = item.smoothedValues;
      const visStart = timePerDiv > 0 ? item.series.ring.lowerBoundTime(tStart) : 0;
      const visEnd = timePerDiv > 0 ? item.series.ring.upperBoundTime(tEnd) : view.count;
      for (let i = visStart; i < visEnd; i++) {
        uHasData = true;
        const v = smoothedValues[i];
        if (v < uMin) uMin = v;
        if (v > uMax) uMax = v;
      }
    }

    if (options?.ghostSeries) {
      for (const gs of options.ghostSeries) {
        if ((gs.unit || '') !== unit) continue;
        const gValues = getCachedGhostSmoothed(gs.values, avgWindow);
        for (let i = 0; i < gValues.length; i++) {
          const v = gValues[i];
          if (!Number.isFinite(v)) continue;
          uHasData = true;
          if (v < uMin) uMin = v;
          if (v > uMax) uMax = v;
        }
      }
    }

    const rawMinVal = uHasData ? uMin : 0;
    const rawMaxVal = uHasData ? uMax : 0;

    if (!uHasData) {
      uMin = -1;
      uMax = 1;
    } else {
      uMin = Math.min(uMin, 0);
      uMax = Math.max(uMax, 0);
      const rawSpan = uMax - uMin;
      const minSpan =
        options?.unitMinSpans?.[unit] ??
        DEFAULT_UNIT_MIN_SPANS[unit] ??
        DEFAULT_MIN_SPAN;
      if (rawSpan < minSpan) {
        const extra = (minSpan - rawSpan) * 0.5;
        uMin -= extra;
        uMax += extra;
      } else {
        const pad = rawSpan * 0.1;
        uMin -= pad;
        uMax += pad;
      }
    }

    const span = Math.max(1e-9, uMax - uMin);
    const zeroFrac = (0 - uMin) / span;
    unitScales.set(unit, {
      unit,
      min: uMin,
      max: uMax,
      rawMin: rawMinVal,
      rawMax: rawMaxVal,
      hasData: uHasData,
      zeroFrac,
    });
  }

  const mode = options?.mode ?? 'yt';

  // --- X-Y (I-V) CURVE TRACER MODE ---
  if (mode === 'xy') {
    // Subtle 4x4 gridlines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
    ctx.lineWidth = 1;
    for (let i = 1; i <= 3; i++) {
      const gy = topMargin + (plotH * i) / 4;
      ctx.beginPath();
      ctx.moveTo(leftMargin, gy);
      ctx.lineTo(leftMargin + plotW, gy);
      ctx.stroke();

      const gx = leftMargin + (plotW * i) / 4;
      ctx.beginPath();
      ctx.moveTo(gx, topMargin);
      ctx.lineTo(gx, topMargin + plotH);
      ctx.stroke();
    }

    const vGroup = seriesData.filter((s) => s.series.unit === 'V');
    const iGroup = seriesData.filter((s) => s.series.unit === 'A');

    const vScale = unitScales.get('V') ?? {
      unit: 'V',
      min: -2,
      max: 2,
      rawMin: 0,
      rawMax: 0,
      hasData: false,
      zeroFrac: 0.5,
    };
    const iScale = unitScales.get('A') ?? {
      unit: 'A',
      min: -0.5,
      max: 0.5,
      rawMin: 0,
      rawMax: 0,
      hasData: false,
      zeroFrac: 0.5,
    };

    const vSpan = Math.max(1e-9, vScale.max - vScale.min);
    const iSpan = Math.max(1e-9, iScale.max - iScale.min);

    const zeroX = leftMargin + ((0 - vScale.min) / vSpan) * plotW;
    const zeroY = topMargin + plotH * (1 - (0 - iScale.min) / iSpan);

    // 0V vertical crosshair & 0A horizontal crosshair
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    if (zeroX >= leftMargin && zeroX <= leftMargin + plotW) {
      ctx.beginPath();
      ctx.moveTo(zeroX, topMargin);
      ctx.lineTo(zeroX, topMargin + plotH);
      ctx.stroke();
    }
    if (zeroY >= topMargin && zeroY <= topMargin + plotH) {
      ctx.beginPath();
      ctx.moveTo(leftMargin, zeroY);
      ctx.lineTo(leftMargin + plotW, zeroY);
      ctx.stroke();
    }

    // Ghost I-V trajectory if provided
    if (options?.ghostSeries && options.ghostSeries.length > 0) {
      const ghostV = options.ghostSeries.filter((g) => g.unit === 'V');
      const ghostI = options.ghostSeries.filter((g) => g.unit === 'A');
      const ghostPairs = Math.min(ghostV.length, ghostI.length);
      for (let p = 0; p < ghostPairs; p++) {
        const gv = getCachedGhostSmoothed(ghostV[p].values, avgWindow);
        const gi = getCachedGhostSmoothed(ghostI[p].values, avgWindow);
        const n = Math.min(gv.length, gi.length);
        if (n > 0) {
          ctx.save?.();
          if ('globalAlpha' in ctx) ctx.globalAlpha = 0.42;
          ctx.setLineDash?.([5, 4]);
          ctx.strokeStyle = ghostI[p].color || '#38bdf8';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          let started = false;
          let emittedX = 0;
          let emittedY = 0;
          let lastX = 0;
          let lastY = 0;
          for (let k = 0; k < n; k++) {
            const x = leftMargin + ((gv[k] - vScale.min) / vSpan) * plotW;
            const y = topMargin + plotH * (1 - (gi[k] - iScale.min) / iSpan);
            lastX = x;
            lastY = y;
            if (!started) {
              ctx.moveTo(x, y);
              emittedX = x;
              emittedY = y;
              started = true;
              continue;
            }
            const dx = x - emittedX;
            const dy = y - emittedY;
            if (dx * dx + dy * dy < 0.25) continue;
            ctx.lineTo(x, y);
            emittedX = x;
            emittedY = y;
          }
          if (started && (emittedX !== lastX || emittedY !== lastY)) {
            ctx.lineTo(lastX, lastY);
          }
          ctx.stroke();
          ctx.setLineDash?.([]);
          if ('globalAlpha' in ctx) ctx.globalAlpha = 1.0;
          ctx.restore?.();
        }
      }
    }

    // Plot paired (V_k, I_k) trajectories and glowing operating-point disc
    const pairCount = Math.min(vGroup.length, iGroup.length);
    for (let p = 0; p < pairCount; p++) {
      const vItem = vGroup[p];
      const iItem = iGroup[p];
      const n = Math.min(vItem.view.count, iItem.view.count);
      if (n === 0) continue;

      ctx.strokeStyle = iItem.series.color || vItem.series.color;
      ctx.lineWidth = 1.75;
      ctx.beginPath();
      let started = false;
      let emittedX = zeroX;
      let emittedY = zeroY;
      let lastX = zeroX;
      let lastY = zeroY;

      for (let k = 0; k < n; k++) {
        const t = vItem.view.times[k];
        if (timePerDiv > 0 && t < tStart) continue;
        const vVal = vItem.smoothedValues[k];
        const iVal = iItem.smoothedValues[k];
        const x = leftMargin + ((vVal - vScale.min) / vSpan) * plotW;
        const y = topMargin + plotH * (1 - (iVal - iScale.min) / iSpan);
        lastX = x;
        lastY = y;
        if (!started) {
          ctx.moveTo(x, y);
          emittedX = x;
          emittedY = y;
          started = true;
          continue;
        }
        const dx = x - emittedX;
        const dy = y - emittedY;
        if (dx * dx + dy * dy < 0.25) continue;
        ctx.lineTo(x, y);
        emittedX = x;
        emittedY = y;
      }
      if (started) {
        if (emittedX !== lastX || emittedY !== lastY) {
          ctx.lineTo(lastX, lastY);
        }
        ctx.stroke();
        // Glowing operating-point disc at latest (V, I)
        ctx.fillStyle = vItem.series.color;
        if (typeof ctx.arc === 'function' && typeof ctx.fill === 'function') {
          ctx.beginPath();
          ctx.arc(lastX, lastY, 4, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(lastX - 3, lastY - 3, 6, 6);
        }
      }
    }

    // Axis ticks for X-Y mode
    ctx.font = '10px sans-serif';
    ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
    ctx.fillText(`0V`, Math.min(leftMargin + plotW - 18, Math.max(leftMargin + 2, zeroX + 3)), topMargin + plotH - 3);
    ctx.fillText(`+${formatDivScale(vScale.max)}V`, leftMargin + plotW - 38, topMargin + plotH - 3);
    ctx.fillText(`-${formatDivScale(Math.abs(vScale.min))}V`, leftMargin + 4, topMargin + plotH - 3);
    ctx.fillText(`0A`, leftMargin + 4, Math.min(topMargin + plotH - 12, Math.max(topMargin + 10, zeroY - 3)));
    ctx.fillText(`+${formatDivScale(iScale.max)}A`, leftMargin + 4, topMargin + 10);
    ctx.fillText(`-${formatDivScale(Math.abs(iScale.min))}A`, leftMargin + 4, topMargin + plotH - 13);

    // Top bar legend in X-Y mode
    ctx.font = '11px sans-serif';
    let lx = leftMargin;
    const ly = 15;
    for (const { series: s, view, latestSmoothed } of seriesData) {
      const valStr = view.count > 0 && Number.isFinite(latestSmoothed) ? latestSmoothed.toFixed(2) : '--';
      const text = `${s.label}: ${valStr} ${s.unit}`;
      ctx.fillStyle = s.color;
      ctx.fillText(text, lx, ly);
      const textWidth = ctx.measureText ? (ctx.measureText(text)?.width || 65) : 65;
      lx += textWidth + 14;
    }
    const modeLabel = 'X-Y (I-V)';
    ctx.fillStyle = '#94A3B8';
    const modeW = ctx.measureText ? (ctx.measureText(modeLabel)?.width || 56) : 56;
    ctx.fillText(modeLabel, width - rightMargin - modeW, ly);
    return;
  }

  // 3. Align zero reference across unit groups with zero crossings (min <= 0 && max >= 0)
  const allGroups = Array.from(unitScales.values());
  const activeCrossingGroups = allGroups.filter((g) => g.hasData && g.min <= 0 && g.max >= 0 && g.max > g.min);
  const crossingGroups = activeCrossingGroups.length > 0
    ? activeCrossingGroups
    : allGroups.filter((g) => g.min <= 0 && g.max >= 0 && g.max > g.min);

  let commonZeroFrac: number | null = null;
  if (crossingGroups.length > 0) {
    if (crossingGroups.length === 1) {
      commonZeroFrac = crossingGroups[0].zeroFrac;
    } else {
      const zMin = Math.min(...crossingGroups.map((g) => g.zeroFrac));
      const zMax = Math.max(...crossingGroups.map((g) => g.zeroFrac));
      if (zMin < 0.45 && zMax > 0.55) {
        commonZeroFrac = 0.5;
      } else if (zMax <= 0.55) {
        commonZeroFrac = zMax;
      } else {
        commonZeroFrac = zMin;
      }
    }

    if (commonZeroFrac > 0 && commonZeroFrac < 1) {
      const Z = commonZeroFrac;
      for (const g of crossingGroups) {
        const sMin = -g.min / Z;
        const sMax = g.max / (1 - Z);
        const span = Math.max(sMin, sMax);
        g.min = -Z * span;
        g.max = (1 - Z) * span;
        g.zeroFrac = Z;
      }
    }
  }

  // Subtle horizontal gridlines
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const gy = topMargin + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(leftMargin, gy);
    ctx.lineTo(leftMargin + plotW, gy);
    ctx.stroke();
  }

  // Vertical division gridlines (10 divisions)
  for (let d = 1; d < SCOPE_DIVISIONS; d++) {
    const gx = leftMargin + (plotW * d) / SCOPE_DIVISIONS;
    ctx.beginPath();
    ctx.moveTo(gx, topMargin);
    ctx.lineTo(gx, topMargin + plotH);
    ctx.stroke();
  }

  // Zero line if commonZeroFrac is established
  let resolvedZeroY = topMargin + plotH * 0.5;
  if (commonZeroFrac !== null && commonZeroFrac > 0 && commonZeroFrac < 1) {
    const zeroY = topMargin + plotH * (1 - commonZeroFrac);
    resolvedZeroY = zeroY;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.25)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(leftMargin, zeroY);
    ctx.lineTo(leftMargin + plotW, zeroY);
    ctx.stroke();
  }

  // Ghost Trace Overlay (faint dashed curves aligned to relative time window [0, tSpan])
  if (options?.ghostSeries && options.ghostSeries.length > 0) {
    for (const gs of options.ghostSeries) {
      const gCount = Math.min(gs.times.length, gs.values.length);
      if (gCount === 0) continue;
      const gSmoothed = getCachedGhostSmoothed(gs.values, avgWindow);
      const scale = unitScales.get(gs.unit || '');
      const gMin = scale ? scale.min : -1;
      const gMax = scale ? scale.max : 1;
      const gSpan = Math.max(1e-9, gMax - gMin);
      const gT0 = gs.times[0];
      const gT1 = gs.times[gCount - 1];
      const gTSpan = Math.max(1e-9, tSpan > 0 ? tSpan : gT1 - gT0);

      ctx.save?.();
      if ('globalAlpha' in ctx) ctx.globalAlpha = 0.42;
      ctx.setLineDash?.([5, 4]);
      ctx.strokeStyle = gs.color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      let emittedX = 0;
      let emittedY = 0;
      let lastX = 0;
      let lastY = 0;
      for (let i = 0; i < gCount; i++) {
        const relT = gs.times[i] - gT0;
        if (timePerDiv > 0 && relT > gTSpan) continue;
        const x = leftMargin + Math.min(1, Math.max(0, relT / gTSpan)) * plotW;
        const y = topMargin + plotH * (1 - (gSmoothed[i] - gMin) / gSpan);
        lastX = x;
        lastY = y;
        if (!started) {
          ctx.moveTo(x, y);
          emittedX = x;
          emittedY = y;
          started = true;
          continue;
        }
        const dx = x - emittedX;
        const dy = y - emittedY;
        if (dx * dx + dy * dy < 0.25) continue;
        ctx.lineTo(x, y);
        emittedX = x;
        emittedY = y;
      }
      if (started && (emittedX !== lastX || emittedY !== lastY)) {
        ctx.lineTo(lastX, lastY);
      }
      ctx.stroke();
      ctx.setLineDash?.([]);
      if ('globalAlpha' in ctx) ctx.globalAlpha = 1.0;
      ctx.restore?.();
    }
  }

  // Event Markers (vertical dashed lines with top labels)
  if (options?.events && options.events.length > 0 && tSpan > 0) {
    ctx.font = '10px sans-serif';
    for (const ev of options.events) {
      if (ev.time < tStart || ev.time > tEnd) continue;
      const ex = leftMargin + ((ev.time - tStart) / tSpan) * plotW;
      ctx.save?.();
      ctx.setLineDash?.([4, 3]);
      ctx.strokeStyle = ev.color ?? 'rgba(251, 191, 36, 0.75)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(ex, topMargin);
      ctx.lineTo(ex, topMargin + plotH);
      ctx.stroke();
      ctx.setLineDash?.([]);
      ctx.fillStyle = ev.color ?? '#FBBF24';
      ctx.fillText(ev.label, Math.max(leftMargin + 48, Math.min(leftMargin + plotW - 44, ex + 3)), topMargin + 10);
      ctx.restore?.();
    }
  }

  // Plot series aligned to shared global time axis and per-unit vertical scale
  for (const item of seriesData) {
    const s = item.series;
    const view = item.view;
    if (view.count === 0) continue;

    const scale = unitScales.get(s.unit || '');
    const gMin = scale ? scale.min : -1;
    const gMax = scale ? scale.max : 1;
    const gSpan = Math.max(1e-9, gMax - gMin);

    ctx.strokeStyle = s.color;
    ctx.lineWidth = 1.5;
    ctx.beginPath();

    const plotStart = timePerDiv > 0 ? s.ring.lowerBoundTime(tStart) : 0;
    const visibleCount = view.count - plotStart;
    const cols = Math.max(1, Math.floor(plotW));
    const maxDirectPoints = 2 * cols;
    let started = false;

    if (visibleCount <= maxDirectPoints || tSpan <= 0 || cols <= 1) {
      for (let i = plotStart; i < view.count; i++) {
        const t = view.times[i];
        const v = item.smoothedValues[i];
        const x = tSpan > 0
          ? leftMargin + ((t - tStart) / tSpan) * plotW
          : leftMargin + plotW;
        const y = topMargin + plotH * (1 - (v - gMin) / gSpan);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
    } else {
      let activeCol = -1;
      let colFirstX = 0;
      let colFirstY = 0;
      let colMinX = 0;
      let colMinY = 0;
      let colMinIdx = 0;
      let colMaxX = 0;
      let colMaxY = 0;
      let colMaxIdx = 0;
      let colLastX = 0;
      let colLastY = 0;
      let colCount = 0;
      let lastEmitX = 0;
      let lastEmitY = 0;
      const emitVertex = (x: number, y: number): void => {
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
          lastEmitX = x;
          lastEmitY = y;
          return;
        }
        if (x === lastEmitX && y === lastEmitY) return;
        ctx.lineTo(x, y);
        lastEmitX = x;
        lastEmitY = y;
      };
      const flushColumn = (): void => {
        if (colCount <= 0) return;
        emitVertex(colFirstX, colFirstY);
        if (colCount > 1) {
          if (colMinIdx <= colMaxIdx) {
            emitVertex(colMinX, colMinY);
            emitVertex(colMaxX, colMaxY);
          } else {
            emitVertex(colMaxX, colMaxY);
            emitVertex(colMinX, colMinY);
          }
        }
        if (colCount > 2) {
          emitVertex(colLastX, colLastY);
        }
      };

      for (let i = plotStart; i < view.count; i++) {
        const t = view.times[i];
        const v = item.smoothedValues[i];
        const x = leftMargin + ((t - tStart) / tSpan) * plotW;
        const y = topMargin + plotH * (1 - (v - gMin) / gSpan);
        const col = Math.max(0, Math.min(cols - 1, Math.floor(((t - tStart) / tSpan) * cols)));
        if (col !== activeCol) {
          flushColumn();
          activeCol = col;
          colFirstX = x;
          colFirstY = y;
          colMinX = x;
          colMinY = y;
          colMinIdx = i;
          colMaxX = x;
          colMaxY = y;
          colMaxIdx = i;
          colLastX = x;
          colLastY = y;
          colCount = 1;
        } else {
          if (y < colMinY) { colMinY = y; colMinX = x; colMinIdx = i; }
          if (y > colMaxY) { colMaxY = y; colMaxX = x; colMaxIdx = i; }
          colLastX = x;
          colLastY = y;
          colCount++;
        }
      }
      flushColumn();
    }
    if (started) {
      ctx.stroke();
    }
  }

  // Left/Right Axis Ticks (Left: 0V, +V_max, -V_max; Right: 0A, +I_max, -I_max)
  const vUnitScale = unitScales.get('V');
  const iUnitScale = unitScales.get('A');
  ctx.font = '10px sans-serif';
  if (vUnitScale) {
    ctx.fillStyle = 'rgba(56, 189, 248, 0.78)';
    ctx.fillText(`+${formatDivScale(vUnitScale.max)}V`, leftMargin + 2, topMargin + 9);
    ctx.fillText(`0V`, leftMargin + 2, Math.min(topMargin + plotH - 11, Math.max(topMargin + 19, resolvedZeroY - 2)));
    ctx.fillText(`-${formatDivScale(Math.abs(vUnitScale.min))}V`, leftMargin + 2, topMargin + plotH - 2);
  }
  if (iUnitScale) {
    ctx.fillStyle = 'rgba(251, 113, 133, 0.78)';
    const iTopStr = `+${formatDivScale(iUnitScale.max)}A`;
    const iZeroStr = `0A`;
    const iBotStr = `-${formatDivScale(Math.abs(iUnitScale.min))}A`;
    const wTop = ctx.measureText ? (ctx.measureText(iTopStr)?.width || 28) : 28;
    const wZero = ctx.measureText ? (ctx.measureText(iZeroStr)?.width || 16) : 16;
    const wBot = ctx.measureText ? (ctx.measureText(iBotStr)?.width || 28) : 28;
    ctx.fillText(iTopStr, leftMargin + plotW - wTop - 2, topMargin + 9);
    ctx.fillText(
      iZeroStr,
      leftMargin + plotW - wZero - 2,
      Math.min(topMargin + plotH - 11, Math.max(topMargin + 19, resolvedZeroY - 2)),
    );
    ctx.fillText(iBotStr, leftMargin + plotW - wBot - 2, topMargin + plotH - 2);
  }

  // Transient Peak / Min Badge on primary voltage trace
  const primaryV = seriesData.find((item) => item.series.unit === 'V' && item.view.count > 0);
  if (primaryV) {
    const primaryVisStart =
      timePerDiv > 0 ? primaryV.series.ring.lowerBoundTime(tStart) : 0;
    const primaryVisEnd =
      timePerDiv > 0
        ? primaryV.series.ring.upperBoundTime(tEnd)
        : primaryV.view.count;
    let vPeak = -Infinity;
    let vMin = Infinity;
    for (let i = primaryVisStart; i < primaryVisEnd; i++) {
      const v = primaryV.smoothedValues[i];
      if (v > vPeak) vPeak = v;
      if (v < vMin) vMin = v;
    }
    if (Number.isFinite(vPeak) && Number.isFinite(vMin)) {
      const peakStr = `${vPeak >= 0 ? '+' : ''}${vPeak.toFixed(2)} V`;
      const minStr = `${vMin >= 0 ? '+' : ''}${vMin.toFixed(2)} V`;
      const badgeText = `Peak: ${peakStr} | Min: ${minStr}`;
      ctx.font = '10px sans-serif';
      const badgeW = ctx.measureText ? (ctx.measureText(badgeText)?.width || 140) : 140;
      ctx.fillStyle = 'rgba(148, 163, 184, 0.9)';
      ctx.fillText(badgeText, Math.max(leftMargin + 40, leftMargin + plotW - badgeW - 38), topMargin + 10);
    }
  }

  // Compact legend/readout showing `label: latest unit (scale/div)`
  ctx.font = '11px sans-serif';
  let lx = leftMargin;
  const ly = 15;

  for (const { series: s, view, latestSmoothed } of seriesData) {
    let valStr = '--';
    if (view.count > 0 || (s.latestValue !== undefined && Number.isFinite(s.latestValue))) {
      valStr = Number.isFinite(latestSmoothed) ? latestSmoothed.toFixed(2) : '--';
    }
    const unitScale = unitScales.get(s.unit || '');
    const scaleSpan = unitScale ? Math.max(1e-9, unitScale.max - unitScale.min) : 4.0;
    const divScale = scaleSpan / 4;
    const divScaleStr = formatDivScale(divScale);
    const text = s.unit
      ? `${s.label}: ${valStr} ${s.unit} (${divScaleStr} ${s.unit}/div)`
      : `${s.label}: ${valStr} (${divScaleStr}/div)`;
    ctx.fillStyle = s.color;
    ctx.fillText(text, lx, ly);
    const textWidth = ctx.measureText ? (ctx.measureText(text)?.width || 70) : 70;
    lx += textWidth + 14;
  }

  // Draw compact right-aligned info label if configured
  if (
    options?.timePerDiv !== undefined ||
    (options?.averagingWindow !== undefined && options.averagingWindow > 1) ||
    avgSteps > 1
  ) {
    const infoParts: string[] = [];
    if (timePerDiv > 0) {
      infoParts.push(`${timePerDiv} t/div`);
    }
    if (avgSteps > 1) {
      infoParts.push(`Avg ${avgSteps} steps`);
    } else if (avgWindow > 1) {
      infoParts.push(`Avg ${avgWindow}×`);
    }
    if (infoParts.length > 0) {
      const infoText = infoParts.join(' | ');
      ctx.fillStyle = '#94A3B8';
      const textW = ctx.measureText ? (ctx.measureText(infoText)?.width || 60) : 60;
      ctx.fillText(infoText, width - rightMargin - textW, ly);
    }
  }
}
