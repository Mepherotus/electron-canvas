// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/bandProfile.ts — Live 1D Band & Potential Profile sampler and renderer for the bottom oscilloscope dock.
 * @scope
 * - `BandProfileSample`, `BandProfileState`, `DepletionSpan`, and `BandProfileData` types for 32-point spatial cross-sections along the primary voltmeter probe (or horizontal scene midline).
 * - `sampleBandProfile` consuming zero-stall GPU `DecodedDiagnostics.bandProfile` (or host `SetupGrid.samplePhi` / `sampleE` fallback) with EMA temporal smoothing (`alpha = 0.15`).
 * - `BAND_FIELD_FILTER_RADIUS_CELLS` and `filterSemiconductorTangentialField` applying a semiconductor-clamped 2.0-site orientation-invariant spatial tent low-pass filter to tangential field samples before depletion classification.
 * - `renderBandProfile` rendering background material regions, shaded depletion zone(s) with `W_dep` width badge, `-q*phi(x)`, `E_C(x)`, `E_V(x)`, and `E_F(x)` curves on `#scope-canvas`.
 * @anti-scope
 * - Must never mutate simulation physics state, grid fields, or particle arrays.
 * - Must never issue blocking GPU buffer readbacks (`mapAsync`).
 * @invariants
 * - THE bandProfile module SHALL sample 32 equidistant points (`k = 0..31`, `t_k = k / 31`) along the first active voltmeter `(ax, ay) -> (bx, by)` or default horizontal midline `(0.15 * W, 0.5 * H) -> (0.85 * W, 0.5 * H)`.
 * - THE bandProfile module SHALL apply exponential moving average (EMA) temporal smoothing with `alpha = 0.15` to the 32 spatial `phi(x_k)` and `eTang(x_k)` samples when a persistent `BandProfileState` is supplied.
 * - AT each sample point `k`, THE bandProfile module SHALL compute `-q*phi(x_k) = -phi_ema(x_k)`, `E_C(x_k) = -phi_ema(x_k) + effectiveOffset(scene, matCode) + kFermi * deficit`, `E_V(x_k) = E_C(x_k) - E_bind(x_k)` when `E_bind > 0`, and a conductor/donor `E_F = E_C + kFermi * nRef` or otherwise `E_F = E_C - 0.5 * E_bind + dopingShift * 0.25`, with `kFermi = engine.world.fermiPressure ?? DEFAULT_FERMI_PRESSURE`.
 * - THE bandProfile module SHALL identify contiguous semiconductor depletion spans after applying a semiconductor-clamped, orientation-invariant `2.0`-site spatial tent low-pass filter (`BAND_FIELD_FILTER_RADIUS_CELLS`) to `eTangential`, classifying `pnSign * filtered_E_t(x_k) < -0.08 V/cell` when both P- and N-type samples exist (otherwise `|filtered_E_t(x_k)| > 0.08 V/cell`), deriving `pnSign` from the sample-weighted `E_F - midGap` sign over P- and N-type samples so reversing the voltmeter leaves `W_dep` invariant.
 * - WHEN `renderBandProfile` renders a profile, THE bandProfile module SHALL shade amber depletion zones only when the profile contains both P- and N-type semiconductor samples, omit the `W_dep` badge when no semiconductor sample is present, and print muted `W_dep = 0.0 cells` for other semiconductor profiles while leaving `sampleBandProfile` unchanged.
 */

import type { SimState } from '../sim/simState.js';
import {
  type Scene,
  MaterialCode,
  MATERIALS,
  siteMaterial,
  effectiveOffset,
} from '../sim/scene.js';
import type { DecodedDiagnostics } from '../webgpu/layout.js';
import type { Probe, VoltmeterProbe } from './probes.js';
import { DEFAULT_FERMI_PRESSURE } from '../sim/world.js';

export const BAND_PROFILE_SAMPLE_COUNT = 32;
export const BAND_PROFILE_EMA_ALPHA = 0.15;
export const DEPLETION_FIELD_THRESHOLD = 0.08;
export const BAND_FIELD_FILTER_RADIUS_CELLS = 2.0;

export interface BandProfileSample {
  index: number;
  t: number;
  x: number;
  y: number;
  matCode: MaterialCode;
  phi: number;
  eTangential: number;
  qPhi: number; // -q * phi(x) = -phi_ema(x)
  ec: number; // E_C(x)
  ev: number; // E_V(x)
  ef: number; // E_F(x)
  bindingEnergy: number;
  isDepleted: boolean;
}

export interface DepletionSpan {
  startIndex: number;
  endIndex: number;
  startFrac: number;
  endFrac: number;
  widthCells: number;
}

export interface BandProfileState {
  initialized: boolean;
  phiEma: Float64Array;
  eTangEma: Float64Array;
  ax: number;
  ay: number;
  bx: number;
  by: number;
}

export interface BandProfileData {
  ax: number;
  ay: number;
  bx: number;
  by: number;
  segmentLength: number;
  sourceLabel: string;
  samples: BandProfileSample[];
  depletionSpans: DepletionSpan[];
  depletionWidthCells: number;
}

export function createBandProfileState(): BandProfileState {
  return {
    initialized: false,
    phiEma: new Float64Array(BAND_PROFILE_SAMPLE_COUNT),
    eTangEma: new Float64Array(BAND_PROFILE_SAMPLE_COUNT),
    ax: 0,
    ay: 0,
    bx: 0,
    by: 0,
  };
}

function isSemiconductorMaterial(m: MaterialCode): boolean {
  return (
    m === MaterialCode.Silicon ||
    m === MaterialCode.Donor ||
    m === MaterialCode.Acceptor
  );
}

function filterSemiconductorTangentialField(
  samples: readonly BandProfileSample[],
  stepCells: number,
): Float64Array {
  const safeStep = stepCells > 0 ? stepCells : 1;
  const out = new Float64Array(samples.length);
  for (let k = 0; k < samples.length; k++) {
    const center = samples[k]!;
    if (!isSemiconductorMaterial(center.matCode)) {
      out[k] = center.eTangential;
      continue;
    }
    let weightedSum = center.eTangential;
    let weightSum = 1.0;
    for (let m = 1; m * safeStep < BAND_FIELD_FILTER_RADIUS_CELLS; m++) {
      const w = 1.0 - (m * safeStep) / BAND_FIELD_FILTER_RADIUS_CELLS;
      const left = samples[k - m];
      const right = samples[k + m];
      const leftSemi = left !== undefined && isSemiconductorMaterial(left.matCode);
      const rightSemi = right !== undefined && isSemiconductorMaterial(right.matCode);
      if (leftSemi && rightSemi) {
        weightedSum += w * (left.eTangential + right.eTangential);
        weightSum += 2.0 * w;
      } else if (leftSemi && left !== undefined) {
        weightedSum += w * left.eTangential;
        weightSum += w;
      } else if (rightSemi && right !== undefined) {
        weightedSum += w * right.eTangential;
        weightSum += w;
      }
    }
    out[k] = weightedSum / weightSum;
  }
  return out;
}

function resolveEffectiveSemiconductorMaterial(
  scene: Scene,
  x: number,
  y: number,
): MaterialCode {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const centerMat = siteMaterial(scene, ix, iy);
  if (centerMat !== MaterialCode.Silicon) {
    return centerMat;
  }
  const sparseType = (sx: number, sy: number): number => {
    const mc = siteMaterial(scene, sx, sy);
    if (mc !== MaterialCode.Donor && mc !== MaterialCode.Acceptor) return 0;
    let same = 0;
    if (siteMaterial(scene, sx + 1, sy) === mc) same++;
    if (siteMaterial(scene, sx - 1, sy) === mc) same++;
    if (siteMaterial(scene, sx, sy + 1) === mc) same++;
    if (siteMaterial(scene, sx, sy - 1) === mc) same++;
    if (same >= 2) return 0;
    return mc === MaterialCode.Donor ? 1 : -1;
  };
  let nSparse = 0;
  let pSparse = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      if (di === 0 && dj === 0) continue;
      const sd = sparseType(ix + di, iy + dj);
      if (sd > 0) nSparse++;
      else if (sd < 0) pSparse++;
    }
  }
  if (nSparse > pSparse) return MaterialCode.Donor;
  if (pSparse > nSparse) return MaterialCode.Acceptor;
  return centerMat;
}

function computeLocalDopingOffset(
  scene: Scene,
  x: number,
  y: number,
  bindingEnergy: number,
): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  let donorCount = 0;
  let acceptorCount = 0;
  for (let dj = -1; dj <= 1; dj++) {
    for (let di = -1; di <= 1; di++) {
      const m = siteMaterial(scene, ix + di, iy + dj);
      if (m === MaterialCode.Donor) donorCount++;
      else if (m === MaterialCode.Acceptor) acceptorCount++;
    }
  }
  if (donorCount > acceptorCount) {
    return 0.28 * bindingEnergy;
  }
  if (acceptorCount > donorCount) {
    return -0.28 * bindingEnergy;
  }
  return 0;
}

export function sampleBandProfile(
  scene: Scene,
  engine: Pick<SimState, 'grid'> & Partial<Pick<SimState, 'world'>>,
  probes: ReadonlyArray<Probe>,
  gpuDiagnostics?: DecodedDiagnostics | null,
  state?: BandProfileState,
): BandProfileData {
  const primaryVoltmeter = probes.find(
    (p): p is VoltmeterProbe => p.type === 'voltmeter',
  );

  const ax = primaryVoltmeter ? primaryVoltmeter.ax : 0.15 * scene.width;
  const ay = primaryVoltmeter ? primaryVoltmeter.ay : 0.5 * scene.height;
  const bx = primaryVoltmeter ? primaryVoltmeter.bx : 0.85 * scene.width;
  const by = primaryVoltmeter ? primaryVoltmeter.by : 0.5 * scene.height;
  const sourceLabel = primaryVoltmeter
    ? `${primaryVoltmeter.label} (${ax.toFixed(0)},${ay.toFixed(0)}→${bx.toFixed(0)},${by.toFixed(0)})`
    : `Midline (${ax.toFixed(0)},${ay.toFixed(0)}→${bx.toFixed(0)},${by.toFixed(0)})`;

  const dxSeg = bx - ax;
  const dySeg = by - ay;
  const segmentLength = Math.hypot(dxSeg, dySeg);
  const ux = segmentLength > 1e-6 ? dxSeg / segmentLength : 1;
  const uy = segmentLength > 1e-6 ? dySeg / segmentLength : 0;

  // Check if GPU bandProfile has valid non-zero data
  const gpuBand = gpuDiagnostics?.bandProfile;
  let useGpuBand = false;
  if (gpuBand && gpuBand.length >= BAND_PROFILE_SAMPLE_COUNT * 2) {
    for (let i = 0; i < BAND_PROFILE_SAMPLE_COUNT * 2; i++) {
      if (gpuBand[i] !== 0) {
        useGpuBand = true;
        break;
      }
    }
  }

  const segChanged =
    state !== undefined &&
    (Math.abs(state.ax - ax) > 1e-3 ||
      Math.abs(state.ay - ay) > 1e-3 ||
      Math.abs(state.bx - bx) > 1e-3 ||
      Math.abs(state.by - by) > 1e-3);

  const eOut = { x: 0, y: 0 };
  const samples: BandProfileSample[] = [];
  const kFermi = Math.max(0, engine.world?.fermiPressure ?? DEFAULT_FERMI_PRESSURE);
  const nMax = BAND_PROFILE_SAMPLE_COUNT - 1;

  for (let k = 0; k < BAND_PROFILE_SAMPLE_COUNT; k++) {
    const t = k / nMax;
    const x = ((nMax - k) * ax + k * bx) / nMax;
    const y = ((nMax - k) * ay + k * by) / nMax;

    let rawPhi: number;
    let rawETang: number;

    if (useGpuBand && gpuBand) {
      rawPhi = gpuBand[2 * k];
      rawETang = gpuBand[2 * k + 1];
    } else {
      rawPhi = engine.grid.samplePhi(x, y);
      engine.grid.sampleE(x, y, eOut);
      rawETang = eOut.x * ux + eOut.y * uy;
    }

    let phiEma = rawPhi;
    let eTangEma = rawETang;

    if (state) {
      if (!state.initialized || segChanged) {
        state.phiEma[k] = rawPhi;
        state.eTangEma[k] = rawETang;
      } else {
        state.phiEma[k] =
          (1 - BAND_PROFILE_EMA_ALPHA) * state.phiEma[k] +
          BAND_PROFILE_EMA_ALPHA * rawPhi;
        state.eTangEma[k] =
          (1 - BAND_PROFILE_EMA_ALPHA) * state.eTangEma[k] +
          BAND_PROFILE_EMA_ALPHA * rawETang;
      }
      phiEma = state.phiEma[k];
      eTangEma = state.eTangEma[k];
    }

    const matCode = resolveEffectiveSemiconductorMaterial(scene, x, y);
    // Use Silicon bindingEnergy for Donor/Acceptor embedded in Silicon so the semiconductor band gap is continuous across P-N junctions
    const baseMat = MATERIALS[matCode];
    const bindingEnergy = baseMat?.bindingEnergy ?? 0;
    const offset = effectiveOffset(scene, matCode);

    const qPhi = -phiEma;
    const isConductor =
      matCode !== MaterialCode.Vacuum &&
      Boolean(MATERIALS[matCode]?.hasNucleus) &&
      (MATERIALS[matCode]?.bondSlots ?? 0) === 0 &&
      (MATERIALS[matCode]?.valenceElectrons ?? 0) > 0 &&
      !(matCode === MaterialCode.Switch && scene.switchOpen);
    const isSemi = isSemiconductorMaterial(matCode);
    const nRef = isConductor ? 1 : matCode === MaterialCode.Donor ? 0.25 : 0;
    const deficit = isConductor ? 0 : isSemi ? 1 - nRef : 0;
    const ec = qPhi + offset + kFermi * deficit;
    const ev = bindingEnergy > 0 ? ec - bindingEnergy : ec;
    const dopingShift = isSemi
      ? computeLocalDopingOffset(scene, x, y, bindingEnergy)
      : 0;
    const ef = isConductor
      ? ec + kFermi * nRef
      : matCode === MaterialCode.Donor
        ? ec + kFermi * nRef
        : ec - 0.5 * bindingEnergy + dopingShift * 0.25;
    samples.push({
      index: k,
      t,
      x,
      y,
      matCode,
      phi: phiEma,
      eTangential: eTangEma,
      qPhi,
      ec,
      ev,
      ef,
      bindingEnergy,
      isDepleted: false,
    });
  }

  const stepCells =
    segmentLength / Math.max(1, BAND_PROFILE_SAMPLE_COUNT - 1);
  const filteredETang = filterSemiconductorTangentialField(samples, stepCells);

  let pSumT = 0;
  let pCnt = 0;
  let nSumT = 0;
  let nCnt = 0;
  for (let k = 0; k < samples.length; k++) {
    const sample = samples[k];
    if (!isSemiconductorMaterial(sample.matCode)) continue;
    const midGap = sample.ec - 0.5 * (sample.ec - sample.ev);
    const intrinsicShift = sample.ef - midGap;
    if (intrinsicShift < -1e-4) {
      pSumT += sample.t;
      pCnt++;
    } else if (intrinsicShift > 1e-4) {
      nSumT += sample.t;
      nCnt++;
    }
  }
  if (pCnt > 0 && nCnt > 0) {
    const pnSign = nSumT / nCnt >= pSumT / pCnt ? 1 : -1;
    for (let k = 0; k < samples.length; k++) {
      const sample = samples[k];
      sample.isDepleted =
        isSemiconductorMaterial(sample.matCode) &&
        pnSign * filteredETang[k]! < -DEPLETION_FIELD_THRESHOLD;
    }
  } else {
    for (let k = 0; k < samples.length; k++) {
      const sample = samples[k];
      sample.isDepleted =
        isSemiconductorMaterial(sample.matCode) &&
        Math.abs(filteredETang[k]!) > DEPLETION_FIELD_THRESHOLD;
    }
  }

  if (state) {
    state.initialized = true;
    state.ax = ax;
    state.ay = ay;
    state.bx = bx;
    state.by = by;
  }

  // Extract contiguous depletion spans where isDepleted is true
  const depletionSpans: DepletionSpan[] = [];
  let totalDepletionCells = 0;

  let spanStart = -1;
  for (let k = 0; k < samples.length; k++) {
    if (samples[k].isDepleted) {
      if (spanStart < 0) {
        spanStart = k;
      }
    } else if (spanStart >= 0) {
      const spanEnd = k - 1;
      const startFrac = Math.max(
        0,
        (spanStart - 0.5) / (BAND_PROFILE_SAMPLE_COUNT - 1),
      );
      const endFrac = Math.min(
        1,
        (spanEnd + 0.5) / (BAND_PROFILE_SAMPLE_COUNT - 1),
      );
      const widthCells = (spanEnd - spanStart + 1) * stepCells;
      depletionSpans.push({
        startIndex: spanStart,
        endIndex: spanEnd,
        startFrac,
        endFrac,
        widthCells,
      });
      totalDepletionCells += widthCells;
      spanStart = -1;
    }
  }
  if (spanStart >= 0) {
    const spanEnd = samples.length - 1;
    const startFrac = Math.max(
      0,
      (spanStart - 0.5) / (BAND_PROFILE_SAMPLE_COUNT - 1),
    );
    const endFrac = 1.0;
    const widthCells = (spanEnd - spanStart + 1) * stepCells;
    depletionSpans.push({
      startIndex: spanStart,
      endIndex: spanEnd,
      startFrac,
      endFrac,
      widthCells,
    });
    totalDepletionCells += widthCells;
  }

  return {
    ax,
    ay,
    bx,
    by,
    segmentLength,
    sourceLabel,
    samples,
    depletionSpans,
    depletionWidthCells: totalDepletionCells,
  };
}

function materialBandTint(m: MaterialCode): string {
  switch (m) {
    case MaterialCode.Metal:
    case MaterialCode.ContactPlus:
    case MaterialCode.ContactMinus:
      return 'rgba(148, 163, 184, 0.08)';
    case MaterialCode.Silicon:
      return 'rgba(56, 189, 248, 0.06)';
    case MaterialCode.Donor:
      return 'rgba(52, 211, 153, 0.09)';
    case MaterialCode.Acceptor:
      return 'rgba(251, 113, 133, 0.09)';
    case MaterialCode.Insulator:
      return 'rgba(168, 85, 247, 0.10)';
    default:
      return 'rgba(15, 23, 42, 0.0)';
  }
}

export function renderBandProfile(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  data: BandProfileData,
): void {
  ctx.fillStyle = '#0B1020';
  ctx.fillRect(0, 0, width, height);

  if (width <= 0 || height <= 0 || data.samples.length === 0) {
    return;
  }

  const topMargin = 22;
  const bottomMargin = 8;
  const leftMargin = 8;
  const rightMargin = 8;
  const plotW = Math.max(1, width - leftMargin - rightMargin);
  const plotH = Math.max(1, height - topMargin - bottomMargin);

  const n = data.samples.length;

  // 1. Background material region bands
  const colW = plotW / n;
  for (let k = 0; k < n; k++) {
    const tint = materialBandTint(data.samples[k].matCode);
    if (tint !== 'rgba(15, 23, 42, 0.0)') {
      ctx.fillStyle = tint;
      ctx.fillRect(leftMargin + k * colW, topMargin, Math.ceil(colW), plotH);
    }
  }

  let hasSemi = false;
  let hasP = false;
  let hasN = false;
  for (const s of data.samples) {
    if (!isSemiconductorMaterial(s.matCode)) continue;
    hasSemi = true;
    const intrinsicShift = s.ef - (s.ec - 0.5 * (s.ec - s.ev));
    if (intrinsicShift < -1e-4) hasP = true;
    else if (intrinsicShift > 1e-4) hasN = true;
  }
  const showDepletionShading = hasP && hasN;

  // 2. Shaded depletion zone(s) (render-only P/N gate; preserves sampleBandProfile DEBT-06)
  if (showDepletionShading) {
    for (const span of data.depletionSpans) {
      const x0 = leftMargin + span.startFrac * plotW;
      const x1 = leftMargin + span.endFrac * plotW;
      ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
      ctx.fillRect(x0, topMargin, Math.max(2, x1 - x0), plotH);
    }
  }

  // 3. Determine vertical energy scale [eMin, eMax]
  let eMin = -1.2;
  let eMax = 1.2;
  for (let k = 0; k < n; k++) {
    const s = data.samples[k];
    if (s.ev < eMin) eMin = s.ev;
    if (s.qPhi < eMin) eMin = s.qPhi;
    if (s.ec > eMax) eMax = s.ec;
    if (s.qPhi > eMax) eMax = s.qPhi;
  }
  const rawSpan = Math.max(1.5, eMax - eMin);
  eMin -= rawSpan * 0.12;
  eMax += rawSpan * 0.12;
  const eSpan = Math.max(1e-6, eMax - eMin);

  const mapX = (t: number): number => leftMargin + t * plotW;
  const mapY = (eVal: number): number =>
    topMargin + plotH * (1 - (eVal - eMin) / eSpan);

  // Subtle horizontal gridlines + 0 eV reference
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.lineWidth = 1;
  for (let i = 1; i <= 3; i++) {
    const gy = topMargin + (plotH * i) / 4;
    ctx.beginPath();
    ctx.moveTo(leftMargin, gy);
    ctx.lineTo(leftMargin + plotW, gy);
    ctx.stroke();
  }
  const zeroY = mapY(0);
  if (zeroY >= topMargin && zeroY <= topMargin + plotH) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.beginPath();
    ctx.moveTo(leftMargin, zeroY);
    ctx.lineTo(leftMargin + plotW, zeroY);
    ctx.stroke();
  }

  // 4. Electrostatic potential energy -q*phi(x) (dashed slate/white curve)
  ctx.save?.();
  ctx.setLineDash?.([5, 4]);
  ctx.strokeStyle = 'rgba(226, 232, 240, 0.78)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const s = data.samples[k];
    const x = mapX(s.t);
    const y = mapY(s.qPhi);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash?.([]);
  ctx.restore?.();

  // 5. Quasi-Fermi level E_F(x) (amber #fbbf24 dotted curve)
  ctx.save?.();
  ctx.setLineDash?.([2, 3]);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const s = data.samples[k];
    const x = mapX(s.t);
    const y = mapY(s.ef);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.setLineDash?.([]);
  ctx.restore?.();

  // 6. Conduction band edge E_C(x) (cyan #38bdf8 curve)
  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const s = data.samples[k];
    const x = mapX(s.t);
    const y = mapY(s.ec);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 7. Valence band edge E_V(x) (coral #fb7185 curve)
  ctx.strokeStyle = '#fb7185';
  ctx.lineWidth = 1.75;
  ctx.beginPath();
  for (let k = 0; k < n; k++) {
    const s = data.samples[k];
    const x = mapX(s.t);
    const y = mapY(s.ev);
    if (k === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();

  // 8. Top header legend & W_dep badge
  ctx.font = '11px sans-serif';
  const ly = 15;
  let lx = leftMargin;

  const legendItems = [
    { text: 'E_C (Conduction)', color: '#38bdf8' },
    { text: 'E_V (Valence)', color: '#fb7185' },
    { text: 'E_F (Fermi)', color: '#fbbf24' },
    { text: '-qφ(x)', color: '#E2E8F0' },
  ];
  for (const item of legendItems) {
    ctx.fillStyle = item.color;
    ctx.fillText(item.text, lx, ly);
    const w = ctx.measureText ? (ctx.measureText(item.text)?.width || 72) : 72;
    lx += w + 14;
  }

  if (hasSemi) {
    const depCells = showDepletionShading ? data.depletionWidthCells : 0;
    const depBadge = `W_dep = ${depCells.toFixed(1)} cells`;
    ctx.fillStyle = showDepletionShading && depCells > 0 ? '#fbbf24' : '#94A3B8';
    const badgeW = ctx.measureText ? (ctx.measureText(depBadge)?.width || 95) : 95;
    ctx.fillText(depBadge, width - rightMargin - badgeW, ly);
  }
}
