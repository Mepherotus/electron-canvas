#!/usr/bin/env tsx
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/wgsl-check.ts — Compiles the embedded WGSL modules of `src/webgpu/` with headless Dawn (Tint) so the mutation runner can tell a shader-breaking mutant (INVALID) from one a test kills.
 * @scope Owns `composeWgsl`, `affectedModules`, `checkWgsl`, `checkWgslBatch` and the command-line entry point. Reads `WGSL_*` template literals through `collectWgslModules`, from disk or from a batch item's in-memory source, inlines every `${WGSL_*}` include in place, and compiles each composed module that declares an entry point: `createShaderModule` + `getCompilationInfo`, plus `createComputePipelineAsync` with `layout: 'auto'` for every `@compute` entry point (workgroup-size, workgroup-memory and storage-buffer limits).
 * @anti-scope Must never modify files, never import modules from `src/` (the source is read statically), and never hold more than one Dawn device. Callers that share the GPU must serialise it through the `/tmp/electron-canvas-gpu.lock` flock, as `scripts/test-gpu.sh` does.
 * @invariants
 * - WHEN `--file <path>` arguments are given, THE checker SHALL compile only the modules declared in those files plus every module that includes them, directly or transitively; without `--file` it SHALL compile every module.
 * - THE checker SHALL exit 0 when every compiled module has no compilation error and every compute pipeline is created, 1 when any error exists, and 3 when no WebGPU adapter is available (the result is then unknown, never a pass).
 * - WHEN `--batch <file>` is given, THE checker SHALL check each item's in-memory source against one device and print `{ unavailable, results }`, exiting 0 unless no adapter exists.
 * - THE checker SHALL pin the Dawn `GPU` instance in a module-scoped variable until after `device.destroy()` (ADR-0012).
 * - WHEN invoked with `--json`, THE checker SHALL print exactly one JSON object `{ ok, unavailable, checked, errors }` on stdout.
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ./mutation-runner.mjs
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectWgslModules, parseWgsl, type WgslModule } from './export-wgsl-index.js';

export interface WgslCheckError {
  module: string;
  file: string;
  stage: 'compile' | 'pipeline';
  message: string;
}

export interface WgslCheckResult {
  ok: boolean;
  unavailable: boolean;
  checked: string[];
  errors: WgslCheckError[];
}

let pinnedGpu: GPU | null = null;

/** Inlines every `${WGSL_*}` include at the position the template literal places it. */
export function composeWgsl(mod: WgslModule, byName: ReadonlyMap<string, WgslModule>, stack: readonly string[] = []): string {
  if (stack.includes(mod.name)) throw new Error(`WGSL include cycle: ${[...stack, mod.name].join(' -> ')}`);
  return mod.text.replace(/\/\* \$\{(WGSL_[A-Z0-9_]+)\} \*\//g, (_m, name: string) => {
    const dep = byName.get(name);
    if (!dep) throw new Error(`${mod.name} includes unknown module ${name}`);
    return composeWgsl(dep, byName, [...stack, mod.name]);
  });
}

/** Modules declared in `files`, plus every module that includes one of them. */
export function affectedModules(modules: readonly WgslModule[], files: readonly string[]): WgslModule[] {
  if (files.length === 0) return [...modules];
  const wanted = new Set(files.map((f) => f.split('\\').join('/')));
  const hit = new Set(modules.filter((m) => wanted.has(m.file)).map((m) => m.name));
  let grew = true;
  while (grew) {
    grew = false;
    for (const m of modules) {
      if (!hit.has(m.name) && m.includes.some((i) => hit.has(i))) {
        hit.add(m.name);
        grew = true;
      }
    }
  }
  return modules.filter((m) => hit.has(m.name));
}

export interface WgslBatchItem {
  id: string;
  /** Repo-relative file the item replaces; omit both fields to check the tree on disk. */
  file?: string;
  source?: string;
}

export interface WgslBatchResult {
  unavailable: boolean;
  results: (WgslCheckResult & { id: string })[];
}

async function openDevice(): Promise<GPUDevice | null> {
  const { create, globals } = await import('webgpu');
  Object.assign(globalThis, globals);
  pinnedGpu = create([]);
  const adapter = (await pinnedGpu.requestAdapter()) ?? (await pinnedGpu.requestAdapter({ forceFallbackAdapter: true }));
  if (!adapter) {
    pinnedGpu = null;
    return null;
  }
  return adapter.requestDevice();
}

async function compileTargets(device: GPUDevice, targets: readonly WgslModule[], byName: ReadonlyMap<string, WgslModule>, result: WgslCheckResult): Promise<void> {
  for (const mod of targets) {
    result.checked.push(mod.name);
    const code = composeWgsl(mod, byName);
    device.pushErrorScope('validation');
    const shader = device.createShaderModule({ label: mod.name, code });
    const info = await shader.getCompilationInfo();
    const scopeError = await device.popErrorScope();
    const messages = info.messages.filter((msg) => msg.type === 'error');
    for (const msg of messages) {
      result.errors.push({ module: mod.name, file: mod.file, stage: 'compile', message: `${msg.lineNum}:${msg.linePos} ${msg.message}` });
    }
    if (messages.length === 0 && scopeError) {
      result.errors.push({ module: mod.name, file: mod.file, stage: 'compile', message: scopeError.message });
    }
    if (messages.length > 0 || scopeError) continue;
    const flat = code.replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
    for (const m of flat.matchAll(/@compute\s*@workgroup_size\([^)]*\)\s*fn\s+(\w+)/g)) {
      try {
        await device.createComputePipelineAsync({ label: `${mod.name}.${m[1]}`, layout: 'auto', compute: { module: shader, entryPoint: m[1] } });
      } catch (err) {
        result.errors.push({ module: mod.name, file: mod.file, stage: 'pipeline', message: `${m[1]}: ${err instanceof Error ? err.message : String(err)}` });
      }
    }
  }
}

const computeTargets = (modules: readonly WgslModule[], files: readonly string[]): WgslModule[] =>
  affectedModules(modules, files).filter((m) => parseWgsl(m.text).entryPoints.length > 0);

export async function checkWgsl(files: readonly string[] = [], modules: readonly WgslModule[] = collectWgslModules()): Promise<WgslCheckResult> {
  const byName = new Map(modules.map((m) => [m.name, m]));
  const targets = computeTargets(modules, files);
  const result: WgslCheckResult = { ok: true, unavailable: false, checked: [], errors: [] };
  if (targets.length === 0) return result;
  const device = await openDevice();
  if (!device) return { ok: false, unavailable: true, checked: [], errors: [] };
  try {
    await compileTargets(device, targets, byName, result);
  } finally {
    device.destroy();
    pinnedGpu = null;
  }
  result.ok = result.errors.length === 0;
  return result;
}

/** Checks each item against one device, so a batch pays for one Dawn instance. Items are compiled in order, never in parallel. */
export async function checkWgslBatch(items: readonly WgslBatchItem[], base: readonly WgslModule[] = collectWgslModules()): Promise<WgslBatchResult> {
  const device = await openDevice();
  if (!device) return { unavailable: true, results: [] };
  const results: WgslBatchResult['results'] = [];
  try {
    for (const item of items) {
      const { file, source } = item;
      const modules = file === undefined || source === undefined ? base : [...base.filter((m) => m.file !== file), ...collectWgslModules([resolve(file)], () => source)];
      const result: WgslCheckResult = { ok: true, unavailable: false, checked: [], errors: [] };
      try {
        await compileTargets(device, computeTargets(modules, file === undefined ? [] : [file]), new Map(modules.map((m) => [m.name, m])), result);
      } catch (err) {
        result.errors.push({ module: '(compose)', file: file ?? '', stage: 'compile', message: err instanceof Error ? err.message : String(err) });
      }
      result.ok = result.errors.length === 0;
      results.push({ id: item.id, ...result });
    }
  } finally {
    device.destroy();
    pinnedGpu = null;
  }
  return { unavailable: false, results };
}

async function main(argv: readonly string[]): Promise<void> {
  const files: string[] = [];
  let batchFile: string | null = null;
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--file' && argv[i + 1]) files.push(argv[++i]);
    else if (argv[i] === '--batch' && argv[i + 1]) batchFile = argv[++i];
  }
  if (batchFile) {
    const batch = await checkWgslBatch(JSON.parse(readFileSync(batchFile, 'utf8')) as WgslBatchItem[]);
    process.stdout.write(`${JSON.stringify(batch)}\n`);
    process.exit(batch.unavailable ? 3 : 0);
  }
  const result = await checkWgsl(files);
  if (argv.includes('--json')) {
    process.stdout.write(`${JSON.stringify(result)}\n`);
  } else if (result.unavailable) {
    console.error('wgsl-check: no WebGPU adapter available; shader validity is unknown.');
  } else {
    for (const e of result.errors) console.error(`${e.file} ${e.module} [${e.stage}] ${e.message}`);
    console.log(`wgsl-check: ${result.checked.length} modules compiled, ${result.errors.length} errors`);
  }
  process.exit(result.unavailable ? 3 : result.ok ? 0 : 1);
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main(process.argv.slice(2)).catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
