// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/measure-core.ts — Browser-safe GPU measurement core for lesson presets through `SimulationController` and `WebGPUEngine`.
 * @scope Owns `AdapterInfoSummary`, `MaterialOverride`, `PaintOverride`, `SegmentChannel`, `MeasureOptions`, `ChannelStats`, `TransientStats`, `EdgeStats`, `PumpSample`, `ComboReport`, `MeasureReport`, `StepWindow`, `AppMeasureContext`, `MEASURE_USAGE`, `getAdapterInfo`, `getAdapterString`, `isConductorMaterialCode`, `isSemiconductorMaterialCode`, `parseMeasureArgs`, `replayLessonSteps`, `runAppMeasurement`, `formatMeasureReport`, `stringifyWithNonFinite`, and `parseWithNonFinite`.
 * @anti-scope Must never import `node:*`, `fs`, `path`, `webgpu`, or `vitest`, never reference `process`, never modify files under `src/`, `tests/`, `lessons/`, or `docs/`, never tune physics constants on the caller's behalf, never import the retired CPU `Engine`, and never bypass `checkStability` (a `StabilityError` is reported per combination, not suppressed).
 * @invariants
 * - THE measurement core SHALL run every (voltage, temperature) combination for every requested seed by setting `scene.seed` before rebuilding `SimulationController`, so seeds are independent.
 * - THE measurement core SHALL average each channel over `window` steps after `warm` warmup steps (in whole `stepsPerFrame` frames), and, WHEN `--open-switch` is passed, SHALL then call `setSwitchOpen(true)` and record per-seed peak `|x|`, the step of that peak, the post-open mean, and `--trace` samples over `post` steps.
 * - WHEN `--edges` is passed, THE measurement core SHALL read `GpuSnapshot` on the sample cadence to report `edges` (`padEdge`, `padInterior`, `padRatio`, `wireEdge`, `wireInterior`, `wireRatio`, averaged every 40 steps once past `warmFrames` with `null` for a zero-interior ratio) and `pumpSeries` (per 20-step `step`, `transfers`, `minusFill`, `plusFill`), and SHALL average `depletionWidthCells` from `sampleBandProfile` across every `f8-pn-diode` window frame (`f > warmFrames`) when a `V_diode` probe is present.
 * - WHEN `--material` overrides are passed, THE measurement core SHALL apply them through `updateMaterialSpec` before building the simulation state and SHALL call `resetMaterialsToDefault()` in a `finally` block after every run.
 * - THE measurement core SHALL report a `StabilityError` for a combination as that combination's `error` and continue with the remaining combinations.
 * - WHEN `replayLessonSteps` runs pure-DC warmup with `warm > 1024`, no pump series, no active AC electrode, and a real `gpuEngine.state.device`, THE measurement core SHALL run frame 1 via `stepFrameSettled()`, batch middle warmup frames in `<= 100`-step drained chunks, and keep the final `>= 1024` warm steps and 100% of window frames on `stepFrameSettled()`.
 * - WHEN `stringifyWithNonFinite` and `parseWithNonFinite` serialize and revive values across CDP, THE measurement core SHALL preserve `NaN`, `Infinity`, `-Infinity`, and `-0` via `{ "$num": "NaN" | "Infinity" | "-Infinity" | "-0" }`.
 * @see ../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import {
  MATERIALS,
  MaterialCode,
  resetMaterialsToDefault,
  updateMaterialSpec,
  type MaterialPatch,
} from '../src/sim/materials.js';
import { paintRect } from '../src/sim/scene.js';
import { advanceClock, buildSimState, type SimState } from '../src/sim/simState.js';
import { StabilityError, resolveWorldSettings, type WorldSettings } from '../src/sim/world.js';
import { getExperimentById } from '../src/ui/experiments.js';
import { sampleBandProfile } from '../src/ui/bandProfile.js';
import { evaluateProbe } from '../src/ui/probes.js';
import { SimulationController, SimulationSession } from '../src/ui/sessionController.js';
import type { WebGPUEngine } from '../src/webgpu/engine.js';
import { hasActiveAcElectrode, type DecodedDiagnostics } from '../src/webgpu/layout.js';

export interface AdapterInfoSummary {
  vendor: string;
  architecture: string;
  description: string;
}

export function getAdapterInfo(
  device?: GPUDevice | null,
  fallback?: Partial<AdapterInfoSummary> | null,
): AdapterInfoSummary {
  const raw = (
    device as unknown as {
      adapterInfo?: { vendor?: string; architecture?: string; description?: string; device?: string };
    } | null | undefined
  )?.adapterInfo;
  return {
    vendor: String(raw?.vendor || fallback?.vendor || ''),
    architecture: String(raw?.architecture || fallback?.architecture || ''),
    description: String(raw?.description || raw?.device || fallback?.description || ''),
  };
}

export function getAdapterString(
  device: GPUDevice,
  fallback?: Partial<AdapterInfoSummary> | null,
): string {
  const info = (
    device as unknown as {
      adapterInfo?: { description?: string; device?: string; vendor?: string; architecture?: string };
    }
  ).adapterInfo;
  if (info) {
    if (info.description) return String(info.description);
    if (info.device) return String(info.device);
    if (info.vendor && info.architecture) return `${String(info.vendor)} (${String(info.architecture)})`;
    if (info.vendor) return String(info.vendor);
  }
  if (fallback) {
    if (fallback.description) return String(fallback.description);
    if (fallback.vendor && fallback.architecture) return `${fallback.vendor} (${fallback.architecture})`;
    if (fallback.vendor) return String(fallback.vendor);
  }
  return 'WebGPU Device';
}

type NumericMaterialKey = Exclude<keyof MaterialPatch, 'hasNucleus'>;

const NUMERIC_MATERIAL_KEYS: readonly NumericMaterialKey[] = [
  'coreCharge',
  'valence',
  'valenceElectrons',
  'bondSlots',
  'bondStiffness',
  'freeingEnergy',
  'bindingEnergy',
  'energyOffset',
];

export interface MaterialOverride {
  code: MaterialCode;
  key: NumericMaterialKey;
  value: number;
}

export interface PaintOverride {
  code: MaterialCode;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface SegmentChannel {
  label: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export interface MeasureOptions {
  preset: string;
  /** Execution engine through `SimulationController` (GPU-only). */
  engine: 'gpu';
  /** WebGPU execution backend (`dawn` headless or `chrome` session). */
  backend: 'dawn' | 'chrome';
  /** Storyboard step index (`0 .. steps.length - 1`) to replay up to; `null` applies no step. */
  step: number | null;
  /** Steps to run on intermediate storyboard steps `0 .. step - 1` (default 200). */
  dwell: number;
  /** Source voltages to sweep; `null` keeps the preset's scene voltage. */
  voltages: number[] | null;
  /** Surroundings temperatures to sweep; `null` keeps the preset's world temperature. */
  temperatures: number[] | null;
  seeds: number[];
  warm: number;
  window: number;
  /** Default-probe labels to keep; `null` keeps every default probe. */
  probeLabels: string[] | null;
  voltmeters: SegmentChannel[];
  ammeters: SegmentChannel[];
  world: Partial<WorldSettings>;
  materials: MaterialOverride[];
  paints: PaintOverride[];
  openSwitch: boolean;
  post: number;
  /** Post-open step indices (1-based) at which to record trace samples. */
  trace: number[];
  /** Whether to sample `GpuSnapshot` for `edges` and `pumpSeries`. */
  edges?: boolean;
  json: boolean;
}

export interface AppMeasureContext {
  device?: GPUDevice;
  adapterInfo?: Partial<AdapterInfoSummary>;
  createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine;
}

export interface ChannelStats {
  label: string;
  /** Mean over seeds of each seed's signed window mean. */
  mean: number;
  /** Smallest and largest per-seed window mean. */
  seedMin: number;
  seedMax: number;
  /** Per-seed signed window means. */
  seedMeans: number[];
  /** Mean over seeds of each seed's HUD-smoothed window mean. */
  hud?: number;
}

export interface TransientStats {
  label: string;
  /** Mean over seeds of each seed's peak |x| after opening. */
  peakAbs: number;
  peakAbsMin: number;
  peakAbsMax: number;
  /** Mean over seeds of the post-open step at which |x| peaked. */
  peakStep: number;
  /** Mean over seeds of the signed post-open mean. */
  mean: number;
  /** Seed-mean value at each requested trace step. */
  trace: Array<{ step: number; value: number }>;
}

export interface EdgeStats {
  padEdge: number;
  padInterior: number;
  padRatio: number | null;
  wireEdge: number;
  wireInterior: number;
  wireRatio: number | null;
}

export interface PumpSample {
  step: number;
  transfers: number;
  minusFill: number;
  plusFill: number;
  seedTransfers?: number[];
}

export interface ComboReport {
  voltage: number | null;
  temperature: number | null;
  error?: string;
  closed: ChannelStats[];
  open: TransientStats[];
  edges?: EdgeStats;
  pumpSeries?: PumpSample[];
}

export interface MeasureReport {
  options: MeasureOptions;
  adapter?: string;
  adapterInfo?: AdapterInfoSummary;
  combos: ComboReport[];
  edges?: EdgeStats;
  pumpSeries?: PumpSample[];
}

export interface StepWindow {
  stepIndex: number;
  channels: { label: string; raw: number; hud: number }[];
  edges?: EdgeStats;
  pumpSeries?: PumpSample[];
  depletionWidthCells?: number;
}

/**
 * Mirrors `isConductorCode` in `src/webgpu/stages/push.ts`, reading `MATERIALS`.
 * A closed `Switch` (`code === 8` with `!switchOpen`) counts as a conductor; an open one does not.
 */
export function isConductorMaterialCode(code: number, switchOpen: boolean): boolean {
  if (code <= 0 || (code === MaterialCode.Switch && switchOpen)) {
    return false;
  }
  const mat = MATERIALS[code as MaterialCode];
  if (!mat) return false;
  return Boolean(mat.hasNucleus) && mat.bondSlots === 0 && mat.valenceElectrons > 0;
}

/**
 * Mirrors `isSemiconductorCode` in `src/webgpu/stages/push.ts`, reading `MATERIALS`.
 */
export function isSemiconductorMaterialCode(code: number): boolean {
  if (code <= 0) {
    return false;
  }
  const mat = MATERIALS[code as MaterialCode];
  if (!mat) return false;
  return mat.bondSlots > 0 && mat.bondStiffness > 0 && mat.bindingEnergy < 3.5;
}

const MATERIAL_BY_NAME: ReadonlyMap<string, MaterialCode> = new Map(
  Object.entries(MaterialCode)
    .filter((entry): entry is [string, MaterialCode] => typeof entry[1] === 'number')
    .map(([name, code]) => [name.toLowerCase(), code]),
);

export const MEASURE_USAGE = `Usage: npm run measure -- --preset <id> [options]

  --engine gpu            Step through SimulationController on WebGPU (default: gpu)
  --backend dawn|chrome   WebGPU backend: headless Dawn or RTX Chrome session (default: dawn)
  --step <n>              Replay storyboard steps 0..n before measuring
  --dwell <steps>         Steps to run on intermediate steps 0..n-1 (default: 200)
  --V <list>              Source voltages, e.g. 6,8 or -6,6 (default: preset scene voltage)
  --T <list>              Surroundings temperatures in eV (default: preset world)
  --seeds <list|a-b>      Seeds, e.g. 1-3 or 1,2,5 (default: 1)
  --warm <n>              Warmup steps before the window (default: 400)
  --window <n>            Averaging window in steps (default: 600)
  --probes <labels>       Keep only these default-probe labels (default: all)
  --voltmeter L:ax,ay,bx,by   Extra voltmeter channel (repeatable)
  --ammeter L:x0,y0,x1,y1     Extra ammeter channel (repeatable)
  --world k=v[,k=v]       WorldSettings overrides, e.g. dampedWall=false,pumpRate=4
  --material M.key=v      Material override, e.g. Silicon.bindingEnergy=0.04 (repeatable)
  --paint M:x0,y0,x1,y1   Paint a half-open rect before building the state (repeatable)
  --open-switch           After the window, open the switch and record the transient
  --post <n>              Post-open steps (default: window)
  --trace <list>          Post-open steps to sample, e.g. 5,80,800
  --edges                 Sample GpuSnapshot for pad/wire edge density and pumpSeries
  --json                  Print the report as JSON
`;

function parseNumber(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isFinite(value)) {
    throw new Error(`${flag}: "${raw}" is not a finite number`);
  }
  return value;
}

function parseNumberList(raw: string, flag: string): number[] {
  return raw
    .split(',')
    .filter((part) => part.trim().length > 0)
    .map((part) => parseNumber(part.trim(), flag));
}

function parseSteps(raw: string, flag: string): number {
  const value = parseNumber(raw, flag);
  if (!Number.isInteger(value) || value < 0) {
    throw new Error(`${flag}: "${raw}" must be a non-negative integer`);
  }
  return value;
}

function parseSeeds(raw: string): number[] {
  const range = /^(\d+)-(\d+)$/.exec(raw.trim());
  if (range) {
    const lo = Number(range[1]);
    const hi = Number(range[2]);
    if (hi < lo) {
      throw new Error(`--seeds: range "${raw}" is reversed`);
    }
    const seeds: number[] = [];
    for (let s = lo; s <= hi; s++) seeds.push(s);
    return seeds;
  }
  return parseNumberList(raw, '--seeds');
}

function parseMaterialName(raw: string, flag: string): MaterialCode {
  const code = MATERIAL_BY_NAME.get(raw.trim().toLowerCase());
  if (code === undefined) {
    throw new Error(`${flag}: unknown material "${raw}" (known: ${[...MATERIAL_BY_NAME.keys()].join(', ')})`);
  }
  return code;
}

function parseCoords(raw: string, count: number, flag: string): number[] {
  const coords = parseNumberList(raw, flag);
  if (coords.length !== count) {
    throw new Error(`${flag}: expected ${count} comma-separated numbers, got "${raw}"`);
  }
  return coords;
}

function parseSegment(raw: string, flag: string): SegmentChannel {
  const colon = raw.indexOf(':');
  if (colon <= 0) {
    throw new Error(`${flag}: expected "Label:x0,y0,x1,y1", got "${raw}"`);
  }
  const [x0, y0, x1, y1] = parseCoords(raw.slice(colon + 1), 4, flag);
  return { label: raw.slice(0, colon), x0, y0, x1, y1 };
}

function parseWorld(raw: string, target: Record<string, number | boolean | string>): void {
  for (const pair of raw.split(',')) {
    const eq = pair.indexOf('=');
    if (eq <= 0) {
      throw new Error(`--world: expected key=value, got "${pair}"`);
    }
    const key = pair.slice(0, eq).trim();
    const value = pair.slice(eq + 1).trim();
    if (value === 'true' || value === 'false') {
      target[key] = value === 'true';
    } else if (value.length > 0 && Number.isFinite(Number(value))) {
      target[key] = Number(value);
    } else {
      target[key] = value;
    }
  }
}

function parseMaterial(raw: string): MaterialOverride {
  const match = /^([A-Za-z]+)\.([A-Za-z]+)=(.+)$/.exec(raw.trim());
  if (!match) {
    throw new Error(`--material: expected "Material.key=value", got "${raw}"`);
  }
  const key = NUMERIC_MATERIAL_KEYS.find((k) => k === match[2]);
  if (!key) {
    throw new Error(`--material: unknown key "${match[2]}" (known: ${NUMERIC_MATERIAL_KEYS.join(', ')})`);
  }
  return { code: parseMaterialName(match[1], '--material'), key, value: parseNumber(match[3], '--material') };
}

function parsePaint(raw: string): PaintOverride {
  const colon = raw.indexOf(':');
  if (colon <= 0) {
    throw new Error(`--paint: expected "Material:x0,y0,x1,y1", got "${raw}"`);
  }
  const [x0, y0, x1, y1] = parseCoords(raw.slice(colon + 1), 4, '--paint');
  return { code: parseMaterialName(raw.slice(0, colon), '--paint'), x0, y0, x1, y1 };
}

/**
 * Parses CLI arguments into `MeasureOptions`. Accepts both `--flag value` and `--flag=value`.
 * Throws an Error with a readable message on any malformed or unknown flag.
 */
export function parseMeasureArgs(argv: readonly string[]): MeasureOptions {
  const tokens: string[] = [];
  for (const arg of argv) {
    const eq = arg.startsWith('--') ? arg.indexOf('=') : -1;
    if (eq > 0) {
      tokens.push(arg.slice(0, eq), arg.slice(eq + 1));
    } else {
      tokens.push(arg);
    }
  }

  const world: Record<string, number | boolean | string> = {};
  const options: MeasureOptions = {
    preset: '',
    engine: 'gpu',
    backend: 'dawn',
    step: null,
    dwell: 200,
    voltages: null,
    temperatures: null,
    seeds: [1],
    warm: 400,
    window: 600,
    probeLabels: null,
    voltmeters: [],
    ammeters: [],
    world: {},
    materials: [],
    paints: [],
    openSwitch: false,
    post: -1,
    trace: [],
    edges: false,
    json: false,
  };

  for (let i = 0; i < tokens.length; i++) {
    const flag = tokens[i];
    if (flag === '--open-switch') {
      options.openSwitch = true;
      continue;
    }
    if (flag === '--edges') {
      options.edges = true;
      continue;
    }
    if (flag === '--json') {
      options.json = true;
      continue;
    }
    const value = tokens[i + 1];
    if (value === undefined) {
      throw new Error(`${flag}: missing value`);
    }
    i++;
    switch (flag) {
      case '--preset':
        options.preset = value;
        break;
      case '--engine':
        if (value !== 'gpu') {
          throw new Error('--engine: only "gpu" is supported (CPU Engine is retired)');
        }
        options.engine = 'gpu';
        break;
      case '--backend':
        if (value !== 'dawn' && value !== 'chrome') {
          throw new Error('--backend: must be "dawn" or "chrome"');
        }
        options.backend = value;
        break;
      case '--step': {
        const parsedStep = parseNumber(value, flag);
        if (!Number.isInteger(parsedStep)) {
          throw new Error(`--step: "${value}" must be an integer`);
        }
        options.step = parsedStep;
        break;
      }
      case '--dwell':
        options.dwell = parseSteps(value, flag);
        break;
      case '--V':
        options.voltages = parseNumberList(value, flag);
        break;
      case '--T':
        options.temperatures = parseNumberList(value, flag);
        break;
      case '--seeds':
        options.seeds = parseSeeds(value);
        break;
      case '--warm':
        options.warm = parseSteps(value, flag);
        break;
      case '--window':
        options.window = parseSteps(value, flag);
        break;
      case '--post':
        options.post = parseSteps(value, flag);
        break;
      case '--trace':
        options.trace = [...new Set(parseNumberList(value, flag).map((k) => parseSteps(String(k), flag)))].sort(
          (a, b) => a - b,
        );
        break;
      case '--probes':
        options.probeLabels = value.split(',').map((label) => label.trim());
        break;
      case '--voltmeter':
        options.voltmeters.push(parseSegment(value, flag));
        break;
      case '--ammeter':
        options.ammeters.push(parseSegment(value, flag));
        break;
      case '--counter':
      case '--region':
      case '--bz':
        throw new Error(
          '--counter, --region, and --bz cannot be used with --engine gpu because they read CPU state that is frozen in GPU mode',
        );
      case '--world':
        parseWorld(value, world);
        break;
      case '--material':
        options.materials.push(parseMaterial(value));
        break;
      case '--paint':
        options.paints.push(parsePaint(value));
        break;
      default:
        throw new Error(`Unknown flag "${flag}"\n\n${MEASURE_USAGE}`);
    }
  }

  if (options.preset.length === 0) {
    throw new Error(`--preset is required\n\n${MEASURE_USAGE}`);
  }
  if (options.window === 0) {
    throw new Error('--window must be at least 1 step');
  }
  if (options.step !== null && options.materials.length > 0) {
    throw new Error(
      '--material cannot be combined with --step (applyLessonStep resets materials to DEFAULT_MATERIALS + step.materialOverrides)',
    );
  }
  if (options.post < 0) {
    options.post = options.window;
  }

  const knownWorldKeys = new Set([...Object.keys(resolveWorldSettings({}))]);
  for (const key of Object.keys(world)) {
    if (!knownWorldKeys.has(key)) {
      throw new Error(`--world: unknown WorldSettings key "${key}"`);
    }
  }
  options.world = world as Partial<WorldSettings>;
  return options;
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? Number.NaN : values.reduce((a, b) => a + b, 0) / values.length;
}

/**
 * Steps a `SimulationController` through storyboard steps `0..lastStep` (or no step when `lastStep === -1`)
 * in whole `stepsPerFrame` frames and returns per-step raw and HUD-smoothed probe window means.
 */
export async function replayLessonSteps(
  controller: SimulationController,
  opts: {
    lastStep: number;
    warm: number;
    window: number;
    dwell?: number;
    edges?: boolean;
    pumpSeries?: boolean;
    device?: GPUDevice | null;
    createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine;
    afterApply?: (stepIndex: number) => void;
  },
): Promise<StepWindow[]> {
  if (opts.createGpuEngine !== undefined) {
    controller.createGpuEngine = opts.createGpuEngine;
  }
  controller.session.running = true;
  const spf = Math.max(1, controller.session.stepsPerFrame);
  const toFrames = (steps: number): number => Math.ceil(Math.max(0, steps) / spf);

  const runWindow = async (stepIndex: number): Promise<StepWindow> => {
    const warmFrames = toFrames(opts.warm);
    const windowFrames = toFrames(opts.window);
    const totalFrames = warmFrames + windowFrames;
    const warmSteps = opts.warm;
    const probes = controller.session.probes;
    const rawSums = new Float64Array(probes.length);
    const hudSums = new Float64Array(probes.length);
    const trackDepletionWidth =
      controller.session.preset.id === 'f8-pn-diode' &&
      probes.some((p) => p.label === 'V_diode');
    let depletionWidthSum = 0;
    let lastDiag: Awaited<ReturnType<SimulationController['stepFrameSettled']>> = null;

    const canReadSnapshot =
      Boolean(opts.edges) && typeof controller.gpuEngine?.readSnapshot === 'function';
    const wantPump = (opts.pumpSeries ?? Boolean(opts.edges)) && canReadSnapshot;
    const sc = controller.session.scene;
    const W = sc.width;
    const H = sc.height;
    const cls = canReadSnapshot ? new Int8Array(W * H) : null;
    const siteCounts = [0, 0, 0, 0, 0];
    let nMinus = 0;
    let nPlus = 0;
    if (cls) {
      for (let j = 0; j < H; j++) {
        for (let i = 0; i < W; i++) {
          const m = sc.materials[j * W + i]!;
          if (m === MaterialCode.ContactMinus) nMinus++;
          else if (m === MaterialCode.ContactPlus) nPlus++;
          if (
            m !== MaterialCode.Metal &&
            m !== MaterialCode.ContactPlus &&
            m !== MaterialCode.ContactMinus
          ) {
            continue;
          }
          const isEdge = (
            [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ] as const
          ).some(([dx, dy]) => {
            const x = i + dx;
            const y = j + dy;
            if (x < 0 || y < 0 || x >= W || y >= H) return true;
            const nb = sc.materials[y * W + x]!;
            return (
              !isConductorMaterialCode(nb, sc.switchOpen) && !isSemiconductorMaterialCode(nb)
            );
          });
          const k = m === MaterialCode.Metal ? (isEdge ? 3 : 4) : isEdge ? 1 : 2;
          cls[j * W + i] = k;
          siteCounts[k]!++;
        }
      }
    }

    const edgeCounts = [0, 0, 0, 0, 0];
    let edgeSnaps = 0;
    const pumpSeries: PumpSample[] = [];
    let lastTransfers = 0;
    if (wantPump) {
      const snap0 = await controller.gpuEngine!.readSnapshot();
      lastTransfers = snap0.stepState.transfers;
    }

    const accumulateEdgeSnapshot = (
      snap: Awaited<ReturnType<WebGPUEngine['readSnapshot']>>,
    ): void => {
      if (!cls) return;
      edgeSnaps++;
      for (let p = 0; p < snap.electrons.x.length; p++) {
        if (snap.electrons.bound[p] !== 0) continue;
        const i = Math.floor(snap.electrons.x[p]!);
        const j = Math.floor(snap.electrons.y[p]!);
        if (i >= 0 && j >= 0 && i < W && j < H) {
          edgeCounts[cls[j * W + i]!]!++;
        }
      }
    };

    const canBatchDcWarmup =
      !wantPump &&
      !hasActiveAcElectrode(controller.state.pump.electrodes) &&
      warmSteps > 1024 &&
      typeof controller.gpuEngine?.step === 'function' &&
      Boolean(controller.gpuEngine?.state?.device);
    let firstFrame = 1;
    if (canBatchDcWarmup && warmFrames > 0) {
      const diag = await controller.stepFrameSettled();
      lastDiag = diag;
      const settleWarmFrames = Math.min(warmFrames - 1, Math.ceil(1024 / spf));
      const batchWarmFrames = Math.max(0, warmFrames - 1 - settleWarmFrames);
      const batchSteps = batchWarmFrames * spf;
      if (batchSteps > 0) {
        const engine = controller.gpuEngine!;
        const dt = controller.state.world.dt;
        let done = 0;
        while (done < batchSteps) {
          const chunk = Math.min(100, batchSteps - done);
          engine.step(chunk);
          advanceClock(controller.state, chunk);
          controller.simTime += chunk * dt;
          done += chunk;
          await engine.state.device.queue.onSubmittedWorkDone();
        }
      }
      firstFrame = batchWarmFrames + 2;
    }

    for (let f = firstFrame; f <= totalFrames; f++) {
      const diag = await controller.stepFrameSettled();
      lastDiag = diag;
      if (f > warmFrames) {
        for (let i = 0; i < probes.length; i++) {
          const p = probes[i];
          rawSums[i] += evaluateProbe(p, controller.state, diag, i);
          hudSums[i] += controller.probeManager.latestValues.get(p.id) ?? 0;
        }
        if (trackDepletionWidth) {
          depletionWidthSum += sampleBandProfile(
            controller.session.scene,
            controller.state,
            controller.session.probes,
            diag,
          ).depletionWidthCells;
        }
      }
      if (canReadSnapshot) {
        const step = f * spf;
        const needPump = wantPump && step % 20 === 0;
        const needEdge = f > warmFrames && step % 40 === 0;
        if (needPump || needEdge) {
          const snap = await controller.gpuEngine!.readSnapshot();
          if (needPump) {
            let mCount = 0;
            let pCount = 0;
            for (let k = 0; k < snap.electrons.x.length; k++) {
              if (snap.electrons.bound[k] !== 0) continue;
              const i = Math.floor(snap.electrons.x[k]!);
              const j = Math.floor(snap.electrons.y[k]!);
              if (i < 0 || j < 0 || i >= W || j >= H) continue;
              const mat = sc.materials[j * W + i];
              if (mat === MaterialCode.ContactMinus) mCount++;
              else if (mat === MaterialCode.ContactPlus) pCount++;
            }
            pumpSeries.push({
              step,
              transfers: snap.stepState.transfers - lastTransfers,
              minusFill: nMinus > 0 ? mCount / nMinus : 0,
              plusFill: nPlus > 0 ? pCount / nPlus : 0,
            });
            lastTransfers = snap.stepState.transfers;
          }
          if (needEdge) {
            accumulateEdgeSnapshot(snap);
          }
        }
      }
    }

    let edges: EdgeStats | undefined;
    if (canReadSnapshot) {
      if (edgeSnaps === 0) {
        accumulateEdgeSnapshot(await controller.gpuEngine!.readSnapshot());
      }
      const density = (k: number): number =>
        edgeSnaps > 0 && siteCounts[k]! > 0 ? edgeCounts[k]! / (edgeSnaps * siteCounts[k]!) : 0;
      const padEdge = density(1);
      const padInterior = density(2);
      const wireEdge = density(3);
      const wireInterior = density(4);
      edges = {
        padEdge,
        padInterior,
        padRatio: siteCounts[2]! > 0 && padInterior > 0 ? padEdge / padInterior : null,
        wireEdge,
        wireInterior,
        wireRatio: siteCounts[4]! > 0 && wireInterior > 0 ? wireEdge / wireInterior : null,
      };
    }

    const denom = Math.max(1, windowFrames);
    const depletionWidthCells = trackDepletionWidth
      ? depletionWidthSum / denom
      : undefined;
    return {
      stepIndex,
      channels: probes.map((p, i) => ({
        label: p.label,
        raw: rawSums[i] / denom,
        hud: hudSums[i] / denom,
      })),
      ...(edges ? { edges, pumpSeries } : {}),
      ...(depletionWidthCells !== undefined ? { depletionWidthCells } : {}),
    };
  };

  if (opts.lastStep === -1) {
    opts.afterApply?.(-1);
    return [await runWindow(-1)];
  }

  const results: StepWindow[] = [];
  for (let s = 0; s <= opts.lastStep; s++) {
    await controller.applyLessonStep(s);
    if (controller.session.sceneDirtyForRebuild) {
      await controller.rebuildEngines(opts.device !== undefined ? opts.device : controller.device);
      controller.session.running = true;
    }
    opts.afterApply?.(s);
    if (opts.dwell !== undefined && s < opts.lastStep) {
      const dwellFrames = toFrames(opts.dwell);
      for (let f = 0; f < dwellFrames; f++) {
        await controller.stepFrameSettled();
      }
    } else {
      results.push(await runWindow(s));
    }
  }
  return results;
}

interface AppSeedRun {
  labels: string[];
  closedMeans: number[];
  closedHuds: Array<number | undefined>;
  peakAbs: number[];
  peakStep: number[];
  openMeans: number[];
  trace: number[][];
  edges?: EdgeStats;
  pumpSeries?: PumpSample[];
}

async function runAppSeed(
  options: MeasureOptions,
  seed: number,
  voltage: number | null,
  temperature: number | null,
  device: GPUDevice | null,
  createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine,
): Promise<AppSeedRun> {
  let controller: SimulationController | null = null;
  try {
    const session = new SimulationSession(options.preset);
    for (const m of options.materials) {
      const patch: MaterialPatch = { [m.key]: m.value };
      updateMaterialSpec(m.code, patch);
    }
    for (const p of options.paints) {
      paintRect(session.scene, p.x0, p.y0, p.x1, p.y1, p.code);
    }
    Object.assign(session.world, options.world);
    session.scene.seed = seed;

    if (temperature !== null) {
      buildSimState(session.scene, {
        ...session.world,
        surroundingsTemperature: temperature,
      });
    }

    controller = new SimulationController({ session, device, createGpuEngine });
    await controller.rebuildEngines(device);
    session.running = true;

    const lastStep = options.step ?? -1;
    const explicitLabels = new Set<string>([
      ...options.voltmeters.map((v) => v.label),
      ...options.ammeters.map((a) => a.label),
    ]);

    const windows = await replayLessonSteps(controller, {
      lastStep,
      warm: options.warm,
      window: options.window,
      dwell: options.step !== null ? options.dwell : undefined,
      edges: options.edges,
      device,
      createGpuEngine,
      afterApply: (s) => {
        if (s !== lastStep) return;
        if (voltage !== null) {
          controller!.setSource(voltage, true);
        }
        if (temperature !== null) {
          session.world.surroundingsTemperature = temperature;
          controller!.syncGpuParams();
        }
        if (options.voltmeters.length > 0 || options.ammeters.length > 0) {
          for (const seg of options.voltmeters) {
            session.probes.push({
              id: seg.label,
              type: 'voltmeter',
              label: seg.label,
              ax: seg.x0,
              ay: seg.y0,
              bx: seg.x1,
              by: seg.y1,
            });
          }
          for (const seg of options.ammeters) {
            session.probes.push({
              id: seg.label,
              type: 'ammeter',
              label: seg.label,
              x0: seg.x0,
              y0: seg.y0,
              x1: seg.x1,
              y1: seg.y1,
            });
          }
          controller!.syncGpuProbes();
        }
      },
    });

    const spf = Math.max(1, session.stepsPerFrame);
    const keepProbe = (label: string): boolean =>
      explicitLabels.has(label) ||
      !options.probeLabels ||
      options.probeLabels.includes(label);

    const keptProbeIndices: number[] = [];
    for (let i = 0; i < session.probes.length; i++) {
      if (keepProbe(session.probes[i].label)) {
        keptProbeIndices.push(i);
      }
    }

    const labels: string[] = keptProbeIndices.map((idx) => session.probes[idx].label);
    const closedMeans: number[] = [];
    const closedHuds: Array<number | undefined> = [];

    const targetWin = windows[windows.length - 1];
    for (const idx of keptProbeIndices) {
      const ch = targetWin.channels[idx];
      closedMeans.push(ch.raw);
      closedHuds.push(ch.hud);
    }

    const run: AppSeedRun = {
      labels,
      closedMeans,
      closedHuds,
      peakAbs: [],
      peakStep: [],
      openMeans: [],
      trace: [],
      ...(targetWin.edges
        ? {
            edges: targetWin.edges,
            pumpSeries: targetWin.pumpSeries ?? [],
          }
        : {}),
    };

    if (options.openSwitch) {
      controller.setSwitchOpen(true);
      const postFrames = Math.max(1, Math.ceil(options.post / spf));
      const maxPostStep = postFrames * spf;
      const snappedTraceSet = new Set<number>();
      for (const rawStep of options.trace) {
        if (rawStep >= 1 && rawStep <= options.post) {
          const snapped = Math.min(maxPostStep, Math.ceil(rawStep / spf) * spf);
          snappedTraceSet.add(snapped);
        }
      }
      const peak = new Float64Array(labels.length);
      const peakAt = new Float64Array(labels.length);
      const openSums = new Float64Array(labels.length);
      const traceRows: number[][] = labels.map(() => []);

      for (let f = 1; f <= postFrames; f++) {
        const kStep = f * spf;
        const diag: DecodedDiagnostics | null = await controller.stepFrameSettled();
        const vals: number[] = [];
        for (const pIdx of keptProbeIndices) {
          vals.push(evaluateProbe(session.probes[pIdx], controller.state, diag, pIdx));
        }
        for (let c = 0; c < vals.length; c++) {
          const v = vals[c];
          openSums[c] += v;
          if (Math.abs(v) > peak[c]) {
            peak[c] = Math.abs(v);
            peakAt[c] = kStep;
          }
          if (snappedTraceSet.has(kStep)) {
            traceRows[c].push(v);
          }
        }
      }
      run.peakAbs = Array.from(peak);
      run.peakStep = Array.from(peakAt);
      run.openMeans = Array.from(openSums, (s) => s / postFrames);
      run.trace = traceRows;
    }

    return run;
  } finally {
    controller?.destroy();
    resetMaterialsToDefault();
  }
}

function resolveMeasureContext(deviceOrCtx?: GPUDevice | AppMeasureContext): {
  device: GPUDevice | null;
  adapterInfo?: Partial<AdapterInfoSummary>;
  createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine;
} {
  if (!deviceOrCtx) {
    return { device: null };
  }
  if ('createBuffer' in deviceOrCtx) {
    return { device: deviceOrCtx };
  }
  return {
    device: deviceOrCtx.device ?? null,
    adapterInfo: deviceOrCtx.adapterInfo,
    createGpuEngine: deviceOrCtx.createGpuEngine,
  };
}

/**
 * Runs every `(voltage, temperature)` combination over every seed through `SimulationController`
 * on `WebGPUEngine` and aggregates raw and HUD channel statistics.
 */
export async function runAppMeasurement(
  options: MeasureOptions,
  deviceOrCtx?: GPUDevice | AppMeasureContext,
): Promise<MeasureReport> {
  const preset = getExperimentById(options.preset);
  if (options.step !== null) {
    const stepsLen = preset.steps?.length ?? 0;
    if (stepsLen === 0) {
      throw new Error(`--step: preset "${options.preset}" has no storyboard steps`);
    }
    if (options.step < 0 || options.step >= stepsLen) {
      throw new Error(
        `--step: step ${options.step} is out of range [0, ${stepsLen - 1}] for preset "${options.preset}"`,
      );
    }
  }

  const { device, adapterInfo, createGpuEngine } = resolveMeasureContext(deviceOrCtx);
  if (!createGpuEngine && !device) {
    throw new Error('runAppMeasurement: GPUDevice (or createGpuEngine) is required');
  }

  const voltages: Array<number | null> = options.voltages ?? [null];
  const temperatures: Array<number | null> = options.temperatures ?? [null];
  const combos: ComboReport[] = [];

  for (const voltage of voltages) {
    for (const temperature of temperatures) {
      const combo: ComboReport = { voltage, temperature, closed: [], open: [] };
      try {
        const runs: AppSeedRun[] = [];
        let labels: string[] = [];
        for (const seed of options.seeds) {
          const run = await runAppSeed(options, seed, voltage, temperature, device, createGpuEngine);
          labels = run.labels;
          runs.push(run);
        }
        combo.closed = labels.map((label, c) => {
          const perSeed = runs.map((r) => r.closedMeans[c]);
          const hudSeeds = runs
            .map((r) => r.closedHuds[c])
            .filter((v): v is number => v !== undefined);
          return {
            label,
            mean: mean(perSeed),
            seedMin: Math.min(...perSeed),
            seedMax: Math.max(...perSeed),
            seedMeans: perSeed,
            ...(hudSeeds.length > 0 ? { hud: mean(hudSeeds) } : {}),
          };
        });
        if (options.edges && runs.length > 0 && runs.every((r) => r.edges !== undefined)) {
          const padEdge = mean(runs.map((r) => r.edges!.padEdge));
          const padInterior = mean(runs.map((r) => r.edges!.padInterior));
          const wireEdge = mean(runs.map((r) => r.edges!.wireEdge));
          const wireInterior = mean(runs.map((r) => r.edges!.wireInterior));
          const hasPadInterior = runs.some((r) => r.edges!.padRatio !== null) && padInterior > 0;
          const hasWireInterior = runs.some((r) => r.edges!.wireRatio !== null) && wireInterior > 0;
          combo.edges = {
            padEdge,
            padInterior,
            padRatio: hasPadInterior ? padEdge / padInterior : null,
            wireEdge,
            wireInterior,
            wireRatio: hasWireInterior ? wireEdge / wireInterior : null,
          };
          const sampleCount = runs[0]!.pumpSeries?.length ?? 0;
          combo.pumpSeries = Array.from({ length: sampleCount }, (_, idx) => {
            const seedTransfers = runs.map((r) => r.pumpSeries![idx]!.transfers);
            return {
              step: runs[0]!.pumpSeries![idx]!.step,
              transfers: mean(seedTransfers),
              minusFill: mean(runs.map((r) => r.pumpSeries![idx]!.minusFill)),
              plusFill: mean(runs.map((r) => r.pumpSeries![idx]!.plusFill)),
              ...(runs.length > 1 ? { seedTransfers } : {}),
            };
          });
        }
        if (options.openSwitch) {
          const spf = 4;
          const postFrames = Math.max(1, Math.ceil(options.post / spf));
          const maxPostStep = postFrames * spf;
          const traceSteps = [
            ...new Set(
              options.trace
                .filter((k) => k >= 1 && k <= options.post)
                .map((k) => Math.min(maxPostStep, Math.ceil(k / spf) * spf)),
            ),
          ];
          combo.open = labels.map((label, c) => {
            const peaks = runs.map((r) => r.peakAbs[c]);
            return {
              label,
              peakAbs: mean(peaks),
              peakAbsMin: Math.min(...peaks),
              peakAbsMax: Math.max(...peaks),
              peakStep: mean(runs.map((r) => r.peakStep[c])),
              mean: mean(runs.map((r) => r.openMeans[c])),
              trace: traceSteps.map((step, t) => ({
                step,
                value: mean(runs.map((r) => r.trace[c][t])),
              })),
            };
          });
        }
      } catch (err) {
        if (err instanceof StabilityError) {
          combo.error = err.message;
        } else {
          throw err;
        }
      }
      combos.push(combo);
    }
  }

  return {
    options,
    ...(device
      ? {
          adapter: getAdapterString(device, adapterInfo),
          adapterInfo: getAdapterInfo(device, adapterInfo),
        }
      : adapterInfo
        ? {
            adapterInfo: getAdapterInfo(null, adapterInfo),
          }
        : {}),
    combos,
    ...(combos[0]?.edges
      ? {
          edges: combos[0].edges,
          pumpSeries: combos[0].pumpSeries,
        }
      : {}),
  };
}

function fmt(value: number, digits = 4): string {
  return Number.isFinite(value) ? value.toFixed(digits) : String(value);
}

/** Formats a report as an aligned plain-text table. */
export function formatMeasureReport(report: MeasureReport): string {
  const o = report.options;
  const modeLabel = `gpu engine through SimulationController${report.adapter ? ` (${report.adapter})` : ''}`;
  const lines: string[] = [
    `${o.preset} | ${modeLabel} | seeds ${o.seeds.join(',')} | warm ${o.warm} + window ${o.window}` +
      (o.step !== null && o.step !== undefined ? ` | step ${o.step} (dwell ${o.dwell})` : '') +
      (o.openSwitch ? ` | open switch, post ${o.post}` : ''),
  ];
  const width = Math.max(
    8,
    ...report.combos.flatMap((c) => [...c.closed.map((s) => s.label.length), ...c.open.map((s) => s.label.length)]),
  );
  for (const combo of report.combos) {
    const v = combo.voltage === null ? 'preset' : String(combo.voltage);
    const t = combo.temperature === null ? 'preset' : String(combo.temperature);
    lines.push('', `V = ${v}, T = ${t}`);
    if (combo.error) {
      lines.push(`  error: ${combo.error}`);
      continue;
    }
    lines.push(
      `  ${'channel'.padEnd(width)}  ${'mean'.padStart(10)}  ${'hud'.padStart(10)}  ${'seed-min'.padStart(10)}  ${'seed-max'.padStart(10)}`,
    );
    for (const s of combo.closed) {
      const hudStr = s.hud === undefined ? '-' : fmt(s.hud);
      lines.push(
        `  ${s.label.padEnd(width)}  ${fmt(s.mean).padStart(10)}  ${hudStr.padStart(10)}  ${fmt(s.seedMin).padStart(10)}  ${fmt(s.seedMax).padStart(10)}`,
      );
    }
    if (combo.edges) {
      const e = combo.edges;
      const pr = e.padRatio === null ? 'n/a' : fmt(e.padRatio, 3);
      const wr = e.wireRatio === null ? 'n/a' : fmt(e.wireRatio, 3);
      lines.push(
        `  edges: padEdge=${fmt(e.padEdge, 3)} padInterior=${fmt(e.padInterior, 3)} padRatio=${pr} wireEdge=${fmt(e.wireEdge, 3)} wireInterior=${fmt(e.wireInterior, 3)} wireRatio=${wr}`,
      );
    }
    if (combo.open.length > 0) {
      lines.push(
        `  after opening:`,
        `  ${'channel'.padEnd(width)}  ${'peak|x|'.padStart(10)}  ${'peak-min'.padStart(10)}  ${'peak-max'.padStart(10)}  ${'@step'.padStart(7)}  ${'mean'.padStart(10)}`,
      );
      for (const s of combo.open) {
        lines.push(
          `  ${s.label.padEnd(width)}  ${fmt(s.peakAbs).padStart(10)}  ${fmt(s.peakAbsMin).padStart(10)}  ${fmt(s.peakAbsMax).padStart(10)}  ${fmt(s.peakStep, 0).padStart(7)}  ${fmt(s.mean).padStart(10)}`,
        );
      }
      const traceSteps = combo.open[0]?.trace.map((p) => p.step) ?? [];
      for (const step of traceSteps) {
        const values = combo.open.map((s) => `${s.label}=${fmt(s.trace.find((p) => p.step === step)?.value ?? Number.NaN, 3)}`);
        lines.push(`  k=${step}: ${values.join('  ')}`);
      }
    }
  }
  return lines.join('\n');
}

export type EncodedNonFiniteToken = 'NaN' | 'Infinity' | '-Infinity' | '-0';

/**
 * Serializes a value to JSON while encoding `NaN`, `Infinity`, `-Infinity`, and `-0`
 * as `{ "$num": "NaN" | "Infinity" | "-Infinity" | "-0" }`.
 */
export function stringifyWithNonFinite(value: unknown, space?: number): string {
  return JSON.stringify(
    value,
    (_key, val: unknown) => {
      if (typeof val === 'number') {
        if (Number.isNaN(val)) return { $num: 'NaN' };
        if (val === Number.POSITIVE_INFINITY) return { $num: 'Infinity' };
        if (val === Number.NEGATIVE_INFINITY) return { $num: '-Infinity' };
        if (Object.is(val, -0)) return { $num: '-0' };
      }
      return val;
    },
    space,
  );
}

/**
 * Parses a JSON string produced by `stringifyWithNonFinite` and revives
 * `{ "$num": "NaN" | "Infinity" | "-Infinity" | "-0" }` back to numeric values.
 */
export function parseWithNonFinite<T = unknown>(json: string): T {
  return JSON.parse(json, (_key, val: unknown) => {
    if (val !== null && typeof val === 'object' && !Array.isArray(val)) {
      const record = val as Record<string, unknown>;
      const keys = Object.keys(record);
      if (keys.length === 1 && keys[0] === '$num') {
        const token = record.$num;
        if (token === 'NaN') return Number.NaN;
        if (token === 'Infinity') return Number.POSITIVE_INFINITY;
        if (token === '-Infinity') return Number.NEGATIVE_INFINITY;
        if (token === '-0') return -0;
      }
    }
    return val;
  }) as T;
}
