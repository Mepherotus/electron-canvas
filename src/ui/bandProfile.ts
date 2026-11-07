/**
 * @module src/ui/bandProfile.ts — Live 1D Band & Potential Profile sampler and renderer for the bottom oscilloscope dock.
 * @scope
 * - `BandProfileSample`, `BandProfileState`, `DepletionSpan`, and `BandProfileData` types for 32-point spatial cross-sections along the primary voltmeter probe (or horizontal scene midline).
 * - `sampleBandProfile` consuming zero-stall GPU `DecodedDiagnostics.bandProfile` (or host `SetupGrid.samplePhi` / `sampleE` fallback) with EMA temporal smoothing (`alpha = 0.15`).
 * - `renderBandProfile` rendering background material regions, shaded depletion zone(s) with `W_dep` width badge, `-q*phi(x)`, `E_C(x)`, `E_V(x)`, and `E_F(x)` curves on `#scope-canvas`.
 * @anti-scope
 * - Must never mutate simulation physics state, grid fields, or particle arrays.
 * - Must never issue blocking GPU buffer readbacks (`mapAsync`).
 * @invariants
 * - THE bandProfile module SHALL sample 32 equidistant points (`k = 0..31`, `t_k = k / 31`) along the first active voltmeter `(ax, ay) -> (bx, by)` or default horizontal midline `(0.15 * W, 0.5 * H) -> (0.85 * W, 0.5 * H)`.
 * - THE bandProfile module SHALL apply exponential moving average (EMA) temporal smoothing with `alpha = 0.15` to the 32 spatial `phi(x_k)` and `eTang(x_k)` samples when a persistent `BandProfileState` is supplied.
 * - AT each sample point `k`, THE bandProfile module SHALL compute `-q*phi(x_k) = -phi_ema(x_k)`, `E_C(x_k) = -phi_ema(x_k) + effectiveOffset(scene, matCode) + 0.5 * E_bind(x_k)`, and `E_V(x_k) = E_C(x_k) - E_bind(x_k)` where `E_bind(x_k) = MATERIALS[matCode].bindingEnergy`, so adjusting `#mat-binding-energy` immediately widens or narrows `E_C - E_V` live.
 * - THE bandProfile module SHALL identify contiguous semiconductor depletion spans where `|E_t(x_k)| > 0.08 V/cell` and report total depletion width `W_dep` in lattice cells.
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

export const BAND_PROFILE_SAMPLE_COUNT = 32;
export const BAND_PROFILE_EMA_ALPHA = 0.15;
export const DEPLETION_FIELD_THRESHOLD = 0.08;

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

function resolveEffectiveSemiconductorMaterial(
  scene: Scene,
  x: number,
  y: number,
): MaterialCode {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const centerMat = siteMaterial(scene, ix, iy);
  if (centerMat !== MaterialCode.Donor && centerMat !== MaterialCode.Acceptor) {
    return centerMat;
  }
  // Dopant ions sit inside a host Silicon lattice; check if surrounded by Silicon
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
  engine: Pick<SimState, 'grid'>,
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

  for (let k = 0; k < BAND_PROFILE_SAMPLE_COUNT; k++) {
    const t = k / (BAND_PROFILE_SAMPLE_COUNT - 1);
    const x = ax + t * dxSeg;
    const y = ay + t * dySeg;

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
    const baseMat =
      matCode === MaterialCode.Donor || matCode === MaterialCode.Acceptor
        ? MATERIALS[MaterialCode.Silicon]
        : MATERIALS[matCode];
    const bindingEnergy = baseMat?.bindingEnergy ?? 0;
    const offset = effectiveOffset(scene, matCode);

    const qPhi = -phiEma;
    const ec = qPhi + offset + 0.5 * bindingEnergy;
    const ev = ec - bindingEnergy;
    const dopingShift = isSemiconductorMaterial(matCode)
      ? computeLocalDopingOffset(scene, x, y, bindingEnergy)
      : 0;
    const ef = qPhi + offset + dopingShift * 0.25;

    const isSemi = isSemiconductorMaterial(matCode);
    const isDepleted =
      isSemi && Math.abs(eTangEma) > DEPLETION_FIELD_THRESHOLD;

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
      isDepleted,
    });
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
  const stepCells =
    segmentLength / Math.max(1, BAND_PROFILE_SAMPLE_COUNT - 1);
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

  // 2. Shaded depletion zone(s)
  for (const span of data.depletionSpans) {
    const x0 = leftMargin + span.startFrac * plotW;
    const x1 = leftMargin + span.endFrac * plotW;
    ctx.fillStyle = 'rgba(251, 191, 36, 0.14)';
    ctx.fillRect(x0, topMargin, Math.max(2, x1 - x0), plotH);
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

  const depBadge = `W_dep = ${data.depletionWidthCells.toFixed(1)} cells`;
  ctx.fillStyle = data.depletionWidthCells > 0 ? '#fbbf24' : '#94A3B8';
  const badgeW = ctx.measureText ? (ctx.measureText(depBadge)?.width || 95) : 95;
  ctx.fillText(depBadge, width - rightMargin - badgeW, ly);
}
