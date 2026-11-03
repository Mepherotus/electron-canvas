#!/usr/bin/env tsx
/**
 * @module scripts/wgsl-check.ts — Compiles the embedded WGSL modules of `src/webgpu/` with headless Dawn (Tint) so the mutation runner can tell a shader-breaking mutant (INVALID) from one a test kills.
 * @scope Owns `composeWgsl`, `affectedModules`, `checkWgsl` and the command-line entry point. Reads `WGSL_*` template literals from disk through `collectWgslModules` (so a mutated file is checked as it stands), inlines every `${WGSL_*}` include in place, and compiles each composed module that declares an entry point: `createShaderModule` + `getCompilationInfo`, plus `createComputePipelineAsync` with `layout: 'auto'` for every `@compute` entry point (workgroup-size, workgroup-memory and storage-buffer limits).
 * @anti-scope Must never modify files, never import modules from `src/` (the source is read statically), and never hold more than one Dawn device. Callers that share the GPU must serialise it through the `/tmp/electron-canvas-gpu.lock` flock, as `scripts/test-gpu.sh` does.
 * @invariants
 * - WHEN `--file <path>` arguments are given, THE checker SHALL compile only the modules declared in those files plus every module that includes them, directly or transitively; without `--file` it SHALL compile every module.
 * - THE checker SHALL exit 0 when every compiled module has no compilation error and every compute pipeline is created, 1 when any error exists, and 3 when no WebGPU adapter is available (the result is then unknown, never a pass).
 * - THE checker SHALL pin the Dawn `GPU` instance in a module-scoped variable until after `device.destroy()` (ADR-0012).
 * - WHEN invoked with `--json`, THE checker SHALL print exactly one JSON object `{ ok, unavailable, checked, errors }` on stdout.
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ./mutation-runner.mjs
 */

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

export async function checkWgsl(files: readonly string[] = [], modules: readonly WgslModule[] = collectWgslModules()): Promise<WgslCheckResult> {
  const byName = new Map(modules.map((m) => [m.name, m]));
  const targets = affectedModules(modules, files).filter((m) => parseWgsl(m.text).entryPoints.length > 0);
  const result: WgslCheckResult = { ok: true, unavailable: false, checked: [], errors: [] };
  if (targets.length === 0) return result;

  const { create, globals } = await import('webgpu');
  Object.assign(globalThis, globals);
  pinnedGpu = create([]);
  const adapter = (await pinnedGpu.requestAdapter()) ?? (await pinnedGpu.requestAdapter({ forceFallbackAdapter: true }));
  if (!adapter) {
    pinnedGpu = null;
    return { ok: false, unavailable: true, checked: [], errors: [] };
  }
  const device = await adapter.requestDevice();
  try {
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
  } finally {
    device.destroy();
    pinnedGpu = null;
  }
  result.ok = result.errors.length === 0;
  return result;
}

async function main(argv: readonly string[]): Promise<void> {
  const files: string[] = [];
  for (let i = 0; i < argv.length; i++) if (argv[i] === '--file' && argv[i + 1]) files.push(argv[++i]);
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
