#!/usr/bin/env tsx
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/export-wgsl-index.ts — Generates `docs/generated/WGSL-INDEX.md`, a Markdown index of every WGSL module embedded in TypeScript template literals.
 * @scope Owns `collectWgslModules` (with an optional `readSource` override, so a caller can scan text that is not on disk), `parseWgsl`, `renderWgslIndex`, and a standalone entry point; normally invoked through `scripts/export-graph-docs.ts` (`npm run graph:docs`). Finds top-level `WGSL_*` template-literal constants under `src/webgpu/` with the TypeScript compiler API, records their `${WGSL_*}` composition, and extracts entry points, bindings, structs (with offset comments), module constants, workgroup memory and functions. It exists so the Graphify knowledge graph can index the shader layer, which neither Graphify nor CodeGraph parse inside template literals.
 * @anti-scope Must never modify files under `src/`, never execute or compile WGSL, and never emit non-deterministic content (no timestamps, no commit hashes), so the output only changes when shader source changes.
 * @invariants
 * - THE exporter SHALL write `docs/generated/WGSL-INDEX.md` with modules sorted by file path and then by declaration order.
 * - THE exporter SHALL resolve `${WGSL_*}` includes recursively to report each module's composed storage-buffer count and flag any module whose composed count exceeds `maxStorageBuffersPerShaderStage = 8`.
 * - THE exporter SHALL emit a `Host` line naming `<file>::<WGSL_NAME>` under each module heading so the knowledge graph links the shader section to its host TypeScript constant.
 * - WHEN invoked with `--check`, THE exporter SHALL exit non-zero if the file on disk differs from the freshly rendered index, without writing.
 */

import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const SRC_DIR = join(ROOT, 'src', 'webgpu');
export const OUTPUT_PATH = join(ROOT, 'docs', 'generated', 'WGSL-INDEX.md');
const MAX_STORAGE_BUFFERS = 8;

export interface WgslModule {
  file: string;
  name: string;
  line: number;
  text: string;
  includes: string[];
}

export interface WgslBinding {
  group: number;
  binding: number;
  addressSpace: string;
  name: string;
  type: string;
}

export interface WgslStruct {
  name: string;
  fields: string[];
}

export interface WgslSummary {
  entryPoints: string[];
  bindings: WgslBinding[];
  structs: WgslStruct[];
  constants: string[];
  workgroupVars: string[];
  functions: string[];
}

function listTsFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...listTsFiles(full));
    else if (entry.endsWith('.ts')) out.push(full);
  }
  return out;
}

/** Finds top-level `WGSL_*` constants initialised with a template literal. */
export function collectWgslModules(
  files: readonly string[] = listTsFiles(SRC_DIR),
  readSource: (file: string) => string = (file) => readFileSync(file, 'utf8'),
): WgslModule[] {
  const modules: WgslModule[] = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, readSource(file), ts.ScriptTarget.ES2022, true);
    for (const stmt of source.statements) {
      if (!ts.isVariableStatement(stmt)) continue;
      for (const decl of stmt.declarationList.declarations) {
        if (!ts.isIdentifier(decl.name) || !decl.name.text.startsWith('WGSL_') || !decl.initializer) continue;
        const init = decl.initializer;
        let text: string;
        const includes: string[] = [];
        if (ts.isNoSubstitutionTemplateLiteral(init)) {
          text = init.text;
        } else if (ts.isTemplateExpression(init)) {
          text = init.head.text;
          for (const span of init.templateSpans) {
            const expr = span.expression.getText(source);
            if (/^WGSL_[A-Z0-9_]+$/.test(expr)) includes.push(expr);
            text += `/* \${${expr}} */` + span.literal.text;
          }
        } else {
          continue;
        }
        const line = source.getLineAndCharacterOfPosition(decl.getStart(source)).line + 1;
        modules.push({ file: relative(ROOT, file).split('\\').join('/'), name: decl.name.text, line, text, includes });
      }
    }
  }
  return modules;
}

function stripComments(wgsl: string): string {
  return wgsl.replace(/\/\*[\s\S]*?\*\//g, ' ');
}

/** Extracts the declarations a reader needs to navigate a WGSL module. */
export function parseWgsl(text: string): WgslSummary {
  const noBlock = stripComments(text);
  const flat = noBlock.replace(/\/\/[^\n]*/g, ' ').replace(/\s+/g, ' ');
  const entryPoints: string[] = [];
  for (const m of flat.matchAll(/@(compute|vertex|fragment)((?:\s*@workgroup_size\([^)]*\))?)\s*fn\s+(\w+)/g)) {
    entryPoints.push(`\`${m[3]}\` — \`@${m[1]}${m[2] ? ' ' + m[2].trim() : ''}\``);
  }
  const entryNames = new Set([...flat.matchAll(/@(?:compute|vertex|fragment)(?:\s*@workgroup_size\([^)]*\))?\s*fn\s+(\w+)/g)].map((m) => m[1]));
  const bindings: WgslBinding[] = [];
  for (const m of flat.matchAll(/@group\((\d+)\)\s*@binding\((\d+)\)\s*var(?:<([^>]+(?:<[^>]*>)?)>)?\s+(\w+)\s*:\s*([^;]+);/g)) {
    bindings.push({ group: Number(m[1]), binding: Number(m[2]), addressSpace: (m[3] ?? 'handle').replace(/\s+/g, ''), name: m[4], type: m[5].trim() });
  }
  const structs: WgslStruct[] = [];
  for (const m of noBlock.matchAll(/struct\s+(\w+)\s*\{([\s\S]*?)\}/g)) {
    const fields = m[2]
      .split('\n')
      .map((l) => l.trim())
      .filter((l) => /^\w+\s*:/.test(l))
      .map((l) => l.replace(/\s+/g, ' '));
    structs.push({ name: m[1], fields });
  }
  const constants: string[] = [];
  for (const m of flat.matchAll(/(?:^|[;}\s])const\s+([A-Z][A-Z0-9_]*)\s*(?::\s*([\w<>, ]+?))?\s*=\s*([^;]+);/g)) {
    constants.push(`\`${m[1]}${m[2] ? ': ' + m[2].trim() : ''} = ${m[3].trim()}\``);
  }
  const workgroupVars: string[] = [];
  for (const m of flat.matchAll(/var<workgroup>\s+(\w+)\s*:\s*([^;]+);/g)) workgroupVars.push(`\`${m[1]}: ${m[2].trim()}\``);
  const functions: string[] = [];
  for (const m of flat.matchAll(/fn\s+(\w+)\s*\(/g)) if (!entryNames.has(m[1]) && !functions.includes(m[1])) functions.push(m[1]);
  return { entryPoints, bindings, structs, constants, workgroupVars, functions };
}

function composedText(mod: WgslModule, byName: ReadonlyMap<string, WgslModule>, seen = new Set<string>()): string {
  if (seen.has(mod.name)) return '';
  seen.add(mod.name);
  let out = mod.text;
  for (const inc of mod.includes) {
    const dep = byName.get(inc);
    if (dep) out += '\n' + composedText(dep, byName, seen);
  }
  return out;
}

export function renderWgslIndex(modules: readonly WgslModule[]): string {
  const byName = new Map(modules.map((m) => [m.name, m]));
  const includedBy = new Map<string, string[]>();
  for (const m of modules) for (const inc of m.includes) includedBy.set(inc, [...(includedBy.get(inc) ?? []), m.name]);
  const lines: string[] = [
    '# WGSL Shader Index (generated)',
    '',
    'Generated by `scripts/export-graph-docs.ts` (`npm run graph:docs`, also run by the pre-commit hook). Do not edit by hand.',
    '',
    'Neither CodeGraph nor Graphify parses WGSL inside TypeScript template literals, so this file gives the knowledge graph the shader layer: module composition, entry points, bind-group layouts, struct layouts with offset comments, module constants (including physics constants mirrored from `src/sim/`), workgroup memory and helper functions. Each module\'s `Host` line names its TypeScript constant as `file.ts::WGSL_*`, which links the shader section to the host module node in the graph.',
    '',
    `| Module | File | Entry points | Composed storage buffers |`,
    `| :--- | :--- | :--- | ---: |`,
  ];
  for (const m of modules) {
    const s = parseWgsl(m.text);
    const storage = parseWgsl(composedText(m, byName)).bindings.filter((b) => b.addressSpace.startsWith('storage')).length;
    const flag = storage > MAX_STORAGE_BUFFERS ? ` ⚠️ > ${MAX_STORAGE_BUFFERS}` : '';
    lines.push(`| \`${m.name}\` | \`${m.file}:${m.line}\` | ${s.entryPoints.length} | ${storage}${flag} |`);
  }
  for (const m of modules) {
    const s = parseWgsl(m.text);
    lines.push('', `## \`${m.name}\` — \`${m.file}:${m.line}\``, '');
    // The path-qualified span resolves to the host constant's graph node (exported constants only); the
    // Markdown link resolves to the host file node, which also covers module-private constants.
    lines.push(`- Host: \`${m.file}::${m.name}\` in [${m.file}](${relative(dirname(OUTPUT_PATH), join(ROOT, m.file)).split('\\').join('/')})`);
    if (m.includes.length) lines.push(`- Includes: ${m.includes.map((i) => `\`${i}\``).join(', ')}`);
    const users = includedBy.get(m.name);
    if (users?.length) lines.push(`- Included by: ${users.map((u) => `\`${u}\``).join(', ')}`);
    if (s.entryPoints.length) {
      lines.push('', `### Entry points of \`${m.name}\``, '');
      for (const e of s.entryPoints) lines.push(`- ${e}`);
    }
    if (s.bindings.length) {
      lines.push('', `### Bindings of \`${m.name}\``, '', '| Group | Binding | Address space | Name | Type |', '| ---: | ---: | :--- | :--- | :--- |');
      for (const b of s.bindings) lines.push(`| ${b.group} | ${b.binding} | \`${b.addressSpace}\` | \`${b.name}\` | \`${b.type}\` |`);
    }
    for (const st of s.structs) {
      lines.push('', `### Struct \`${st.name}\` (in \`${m.name}\`)`, '');
      for (const f of st.fields) lines.push(`- \`${f.replace(/`/g, "'")}\``);
    }
    if (s.constants.length) {
      lines.push('', `### Constants of \`${m.name}\``, '');
      for (const c of s.constants) lines.push(`- ${c}`);
    }
    if (s.workgroupVars.length) {
      lines.push('', `### Workgroup memory of \`${m.name}\``, '');
      for (const v of s.workgroupVars) lines.push(`- ${v}`);
    }
    if (s.functions.length) {
      lines.push('', `### Functions of \`${m.name}\``, '', s.functions.map((f) => `\`${f}\``).join(', '));
    }
  }
  return lines.join('\n') + '\n';
}

export function main(argv: readonly string[] = process.argv.slice(2)): void {
  const rendered = renderWgslIndex(collectWgslModules());
  if (argv.includes('--check')) {
    const current = existsSync(OUTPUT_PATH) ? readFileSync(OUTPUT_PATH, 'utf8') : '';
    if (current !== rendered) {
      process.stderr.write(`${relative(ROOT, OUTPUT_PATH)} is out of date; run npm run graph:docs\n`);
      process.exit(1);
    }
    return;
  }
  mkdirSync(dirname(OUTPUT_PATH), { recursive: true });
  const current = existsSync(OUTPUT_PATH) ? readFileSync(OUTPUT_PATH, 'utf8') : '';
  if (current !== rendered) writeFileSync(OUTPUT_PATH, rendered);
}

const isMainModule = process.argv[1] !== undefined && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));
if (isMainModule) {
  main();
}
