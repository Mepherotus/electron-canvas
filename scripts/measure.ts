#!/usr/bin/env tsx
/**
 * @module scripts/measure.ts — Headless multi-seed measurement CLI for lesson presets.
 * @scope Owns `MeasureOptions`, `MeasureReport`, `parseMeasureArgs`, `runMeasurement`, `formatMeasureReport`, and the `npm run measure` entry point. Builds a preset scene on the CPU `Engine`, applies optional voltage / temperature / world / material / paint overrides, and reports probe, `Bz` sample, free-electron region-count, and crossing-counter statistics across seeds, optionally across an open-switch transient.
 * @anti-scope Must never modify files under `src/`, `tests/`, `lessons/`, or `docs/`, never tune physics constants on the caller's behalf, and never bypass `checkStability` (a `StabilityError` is reported per combination, not suppressed).
 * @invariants
 * - THE measure CLI SHALL run every (voltage, temperature) combination for every requested seed by setting `scene.seed` before constructing a fresh `Engine`, so seeds are independent.
 * - THE measure CLI SHALL average each channel over exactly `window` steps after `warm` warmup steps, and, WHEN `--open-switch` is passed, SHALL then call `setSwitchOpen(true)` and record per-seed peak `|x|`, the step of that peak, the post-open mean, and `--trace` samples over `post` steps.
 * - WHEN `--material` overrides are passed, THE measure CLI SHALL apply them through `updateMaterialSpec` before each scene is built and SHALL call `resetMaterialsToDefault()` in a `finally` block after every run.
 * - THE measure CLI SHALL report a `StabilityError` for a combination as that combination's `error` and continue with the remaining combinations.
 * - THE measure CLI SHALL contain zero `any` and import only from `src/sim/`, `src/ui/experiments.ts`, and `src/ui/probes.ts`.
 */

import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Engine } from '../src/sim/engine.js';
import { MaterialCode, resetMaterialsToDefault, updateMaterialSpec, type MaterialPatch } from '../src/sim/materials.js';
import { ElectronBoundState } from '../src/sim/particles.js';
import { paintRect } from '../src/sim/scene.js';
import { StabilityError, resolveWorldSettings, type WorldSettings } from '../src/sim/world.js';
import { getExperimentById } from '../src/ui/experiments.js';
import { evaluateProbe, type Probe } from '../src/ui/probes.js';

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

export interface PointChannel {
  label: string;
  x: number;
  y: number;
}

export interface MeasureOptions {
  preset: string;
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
  counters: SegmentChannel[];
  /** Free-electron count inside half-open rects [x0, x1) x [y0, y1). */
  regions: SegmentChannel[];
  bzPoints: PointChannel[];
  world: Partial<WorldSettings>;
  materials: MaterialOverride[];
  paints: PaintOverride[];
  openSwitch: boolean;
  post: number;
  /** Post-open step indices (1-based) at which to record trace samples. */
  trace: number[];
  json: boolean;
}

export interface ChannelStats {
  label: string;
  /** Mean over seeds of each seed's signed window mean. */
  mean: number;
  /** Smallest and largest per-seed window mean. */
  seedMin: number;
  seedMax: number;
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

export interface ComboReport {
  voltage: number | null;
  temperature: number | null;
  error?: string;
  closed: ChannelStats[];
  open: TransientStats[];
}

export interface MeasureReport {
  options: MeasureOptions;
  combos: ComboReport[];
}

interface Channel {
  label: string;
  sample(engine: Engine): number;
}

const MATERIAL_BY_NAME: ReadonlyMap<string, MaterialCode> = new Map(
  Object.entries(MaterialCode)
    .filter((entry): entry is [string, MaterialCode] => typeof entry[1] === 'number')
    .map(([name, code]) => [name.toLowerCase(), code]),
);

const USAGE = `Usage: npm run measure -- --preset <id> [options]

  --V <list>              Source voltages, e.g. 6,8 or -6,6 (default: preset scene voltage)
  --T <list>              Surroundings temperatures in eV (default: preset world)
  --seeds <list|a-b>      Seeds, e.g. 1-3 or 1,2,5 (default: 1)
  --warm <n>              Warmup steps before the window (default: 400)
  --window <n>            Averaging window in steps (default: 600)
  --probes <labels>       Keep only these default-probe labels (default: all)
  --voltmeter L:ax,ay,bx,by   Extra voltmeter channel (repeatable)
  --ammeter L:x0,y0,x1,y1     Extra ammeter channel (repeatable)
  --counter L:x0,y0,x1,y1     Net electron crossings per step through a segment (repeatable)
  --region L:x0,y0,x1,y1      Free electrons inside the half-open rect [x0,x1) x [y0,y1) (repeatable)
  --bz x,y                Sample Bz at a point (repeatable)
  --world k=v[,k=v]       WorldSettings overrides, e.g. junctionBarriers=false,pumpRate=4
  --material M.key=v      Material override, e.g. Silicon.bindingEnergy=0.04 (repeatable)
  --paint M:x0,y0,x1,y1   Paint a half-open rect before building the engine (repeatable)
  --open-switch           After the window, open the switch and record the transient
  --post <n>              Post-open steps (default: window)
  --trace <list>          Post-open steps to sample, e.g. 5,80,800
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
    voltages: null,
    temperatures: null,
    seeds: [1],
    warm: 400,
    window: 600,
    probeLabels: null,
    voltmeters: [],
    ammeters: [],
    counters: [],
    regions: [],
    bzPoints: [],
    world: {},
    materials: [],
    paints: [],
    openSwitch: false,
    post: -1,
    trace: [],
    json: false,
  };

  for (let i = 0; i < tokens.length; i++) {
    const flag = tokens[i];
    if (flag === '--open-switch') {
      options.openSwitch = true;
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
        options.counters.push(parseSegment(value, flag));
        break;
      case '--region':
        options.regions.push(parseSegment(value, flag));
        break;
      case '--bz': {
        const [x, y] = parseCoords(value, 2, flag);
        options.bzPoints.push({ label: `Bz@${x},${y}`, x, y });
        break;
      }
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
        throw new Error(`Unknown flag "${flag}"\n\n${USAGE}`);
    }
  }

  if (options.preset.length === 0) {
    throw new Error(`--preset is required\n\n${USAGE}`);
  }
  if (options.window === 0) {
    throw new Error('--window must be at least 1 step');
  }
  if (options.post < 0) {
    options.post = options.window;
  }

  const knownWorldKeys = new Set(Object.keys(resolveWorldSettings({})));
  for (const key of Object.keys(world)) {
    if (!knownWorldKeys.has(key)) {
      throw new Error(`--world: unknown WorldSettings key "${key}"`);
    }
  }
  options.world = world as Partial<WorldSettings>;
  return options;
}

function buildChannels(options: MeasureOptions, defaultProbes: readonly Probe[]): Channel[] {
  const channels: Channel[] = [];
  for (const probe of defaultProbes) {
    if (options.probeLabels && !options.probeLabels.includes(probe.label)) continue;
    channels.push({ label: probe.label, sample: (e) => evaluateProbe(probe, e) });
  }
  for (const seg of options.voltmeters) {
    const probe: Probe = { id: seg.label, type: 'voltmeter', label: seg.label, ax: seg.x0, ay: seg.y0, bx: seg.x1, by: seg.y1 };
    channels.push({ label: seg.label, sample: (e) => evaluateProbe(probe, e) });
  }
  for (const seg of options.ammeters) {
    const probe: Probe = { id: seg.label, type: 'ammeter', label: seg.label, x0: seg.x0, y0: seg.y0, x1: seg.x1, y1: seg.y1 };
    channels.push({ label: seg.label, sample: (e) => evaluateProbe(probe, e) });
  }
  for (const r of options.regions) {
    channels.push({
      label: `${r.label} (free e-)`,
      sample: (e) => {
        const el = e.electrons;
        let count = 0;
        for (let i = 0; i < el.count; i++) {
          if (el.bound[i] !== ElectronBoundState.Free) continue;
          const x = el.x[i];
          const y = el.y[i];
          if (x >= r.x0 && x < r.x1 && y >= r.y0 && y < r.y1) count++;
        }
        return count;
      },
    });
  }
  for (const pt of options.bzPoints) {
    channels.push({ label: pt.label, sample: (e) => e.grid.sampleB(pt.x, pt.y) });
  }
  return channels;
}

/** Counters need an engine to attach to, so they are created per run and sampled as per-step deltas. */
function attachCounters(engine: Engine, segments: readonly SegmentChannel[]): Channel[] {
  return segments.map((seg) => {
    const counter = engine.addCrossingCounter(seg.x0, seg.y0, seg.x1, seg.y1);
    let last = counter.electronCount;
    return {
      label: `${seg.label} (e-/step)`,
      sample: () => {
        const delta = counter.electronCount - last;
        last = counter.electronCount;
        return delta;
      },
    };
  });
}

interface SeedRun {
  closedMeans: number[];
  peakAbs: number[];
  peakStep: number[];
  openMeans: number[];
  trace: number[][];
}

function runSeed(options: MeasureOptions, seed: number, voltage: number | null, temperature: number | null): { labels: string[]; run: SeedRun } {
  const preset = getExperimentById(options.preset);
  try {
    for (const m of options.materials) {
      const patch: MaterialPatch = { [m.key]: m.value };
      updateMaterialSpec(m.code, patch);
    }
    const scene = preset.buildScene();
    scene.seed = seed;
    for (const p of options.paints) {
      paintRect(scene, p.x0, p.y0, p.x1, p.y1, p.code);
    }
    if (voltage !== null) {
      scene.source = { voltage, on: true };
    }
    const world: Partial<WorldSettings> = { ...preset.worldOverrides, ...options.world };
    if (temperature !== null) {
      world.surroundingsTemperature = temperature;
    }

    const engine = new Engine(scene, world);
    if (voltage !== null) {
      engine.setSource(voltage, true);
    }
    const channels = [...buildChannels(options, preset.defaultProbes), ...attachCounters(engine, options.counters)];

    for (let k = 0; k < options.warm; k++) engine.step();
    for (const ch of channels) ch.sample(engine); // reset counter deltas at the window start

    const sums = new Float64Array(channels.length);
    for (let k = 0; k < options.window; k++) {
      engine.step();
      for (let c = 0; c < channels.length; c++) sums[c] += channels[c].sample(engine);
    }
    const run: SeedRun = {
      closedMeans: Array.from(sums, (s) => s / options.window),
      peakAbs: [],
      peakStep: [],
      openMeans: [],
      trace: [],
    };

    if (options.openSwitch) {
      engine.setSwitchOpen(true);
      const peak = new Float64Array(channels.length);
      const peakAt = new Float64Array(channels.length);
      const openSums = new Float64Array(channels.length);
      const traceRows: number[][] = channels.map(() => []);
      for (let k = 1; k <= options.post; k++) {
        engine.step();
        for (let c = 0; c < channels.length; c++) {
          const v = channels[c].sample(engine);
          openSums[c] += v;
          if (Math.abs(v) > peak[c]) {
            peak[c] = Math.abs(v);
            peakAt[c] = k;
          }
          if (options.trace.includes(k)) traceRows[c].push(v);
        }
      }
      run.peakAbs = Array.from(peak);
      run.peakStep = Array.from(peakAt);
      run.openMeans = Array.from(openSums, (s) => s / Math.max(1, options.post));
      run.trace = traceRows;
    }
    return { labels: channels.map((ch) => ch.label), run };
  } finally {
    if (options.materials.length > 0) {
      resetMaterialsToDefault();
    }
  }
}

function mean(values: readonly number[]): number {
  return values.length === 0 ? Number.NaN : values.reduce((a, b) => a + b, 0) / values.length;
}

/** Runs every (voltage, temperature) combination over every seed and aggregates channel statistics. */
export function runMeasurement(options: MeasureOptions): MeasureReport {
  getExperimentById(options.preset); // fail fast on an unknown preset id
  const voltages: Array<number | null> = options.voltages ?? [null];
  const temperatures: Array<number | null> = options.temperatures ?? [null];
  const combos: ComboReport[] = [];

  for (const voltage of voltages) {
    for (const temperature of temperatures) {
      const combo: ComboReport = { voltage, temperature, closed: [], open: [] };
      try {
        const runs: SeedRun[] = [];
        let labels: string[] = [];
        for (const seed of options.seeds) {
          const result = runSeed(options, seed, voltage, temperature);
          labels = result.labels;
          runs.push(result.run);
        }
        combo.closed = labels.map((label, c) => {
          const perSeed = runs.map((r) => r.closedMeans[c]);
          return { label, mean: mean(perSeed), seedMin: Math.min(...perSeed), seedMax: Math.max(...perSeed) };
        });
        if (options.openSwitch) {
          const traceSteps = options.trace.filter((k) => k >= 1 && k <= options.post);
          combo.open = labels.map((label, c) => {
            const peaks = runs.map((r) => r.peakAbs[c]);
            return {
              label,
              peakAbs: mean(peaks),
              peakAbsMin: Math.min(...peaks),
              peakAbsMax: Math.max(...peaks),
              peakStep: mean(runs.map((r) => r.peakStep[c])),
              mean: mean(runs.map((r) => r.openMeans[c])),
              trace: traceSteps.map((step, t) => ({ step, value: mean(runs.map((r) => r.trace[c][t])) })),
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
  return { options, combos };
}

function fmt(value: number, digits = 4): string {
  return Number.isFinite(value) ? value.toFixed(digits) : String(value);
}

/** Formats a report as an aligned plain-text table. */
export function formatMeasureReport(report: MeasureReport): string {
  const o = report.options;
  const lines: string[] = [
    `${o.preset} | seeds ${o.seeds.join(',')} | warm ${o.warm} + window ${o.window}` +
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
    lines.push(`  ${'channel'.padEnd(width)}  ${'mean'.padStart(10)}  ${'seed-min'.padStart(10)}  ${'seed-max'.padStart(10)}`);
    for (const s of combo.closed) {
      lines.push(`  ${s.label.padEnd(width)}  ${fmt(s.mean).padStart(10)}  ${fmt(s.seedMin).padStart(10)}  ${fmt(s.seedMax).padStart(10)}`);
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

export function main(argv: readonly string[] = process.argv.slice(2)): void {
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(USAGE);
    return;
  }
  let options: MeasureOptions;
  try {
    options = parseMeasureArgs(argv);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
  const report = runMeasurement(options);
  process.stdout.write(`${options.json ? JSON.stringify(report, null, 2) : formatMeasureReport(report)}\n`);
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
