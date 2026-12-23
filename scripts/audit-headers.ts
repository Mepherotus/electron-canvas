#!/usr/bin/env tsx
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/audit-headers.ts — Checks every `@module` contract header for the format the generated contracts index and agents rely on, and flags header claims that no longer match the code.
 * @scope Owns `HeaderFinding`, `auditHeaderSource`, `auditHeaders`, and the `npm run headers:audit` entry point over `listContractFiles()` (`src/`, `scripts/`, `bench/`).
 * @anti-scope Must never rewrite source files; it only reports. Must never treat a heuristic warning as proof: a `warn` finding means "verify against the code", and fixing it is the auditor's job.
 * @invariants
 * - THE audit SHALL report an `error` for a missing header, a missing leading `// SPDX-License-Identifier: AGPL-3.0-only` line (`MISSING-SPDX`) or any other SPDX identifier (`INVALID-SPDX`), a header that is not the first block comment, a `@module` line that is not `@module <repo-relative path> — <description>` or names another file, an unknown or duplicated tag, a missing `@scope` / `@anti-scope` / `@invariants`, an invariant line that does not start with `- ` (it would be split into a separate bullet), a `@see` line with no target or more than one token, and a `@see` target that does not exist.
 * - THE audit SHALL report a `warn` for an invariant without `SHALL` (not EARS) and for a backticked identifier in `@scope` that appears nowhere in the file body (a renamed or removed symbol).
 * - WHEN invoked from the command line, THE audit SHALL print one line per finding as `<file>: <level> <code> <detail>` and exit non-zero only if at least one `error` exists.
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listContractFiles } from './export-graph-docs.js';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const KNOWN_TAGS = new Set(['module', 'scope', 'anti-scope', 'invariants', 'see']);
const REQUIRED_TAGS = ['scope', 'anti-scope', 'invariants'] as const;

export interface HeaderFinding {
  file: string;
  level: 'error' | 'warn';
  code: string;
  detail: string;
}

/** Audits one file's header. `file` is the repo-relative path with forward slashes. */
export function auditHeaderSource(file: string, source: string, exists: (p: string) => boolean = existsSync): HeaderFinding[] {
  const out: HeaderFinding[] = [];
  const add = (level: HeaderFinding['level'], code: string, detail = ''): void => {
    out.push({ file, level, code, detail });
  };
  const m = /^(?:#![^\n]*\n)?(?:\/\/\s*SPDX-License-Identifier:\s*([^\r\n]+)\r?\n)?\s*\/\*\*([\s\S]*?)\*\//.exec(source);
  if (!m || !m[2].includes('@module')) {
    add('error', source.slice(0, 4000).includes('@module') ? 'HEADER-NOT-FIRST' : 'NO-HEADER');
    return out;
  }
  const spdx = (m[1] ?? '').trim();
  if (!spdx) add('error', 'MISSING-SPDX');
  else if (spdx !== 'AGPL-3.0-only') add('error', 'INVALID-SPDX', spdx);
  const body = source.slice(m.index + m[0].length);
  const lines = m[2].split('\n').map((l) => l.replace(/^\s*\* ?/, '').trimEnd());
  const seen: string[] = [];
  let current: string | null = null;
  let scopeText = '';
  for (const raw of lines) {
    const line = raw.trim();
    if (!line) continue;
    const tag = /^@([A-Za-z-]+)\s*(.*)$/.exec(line);
    if (tag) {
      current = tag[1];
      const rest = tag[2].trim();
      if (!KNOWN_TAGS.has(current)) add('error', 'UNKNOWN-TAG', `@${current}`);
      else if (current !== 'see' && seen.includes(current)) add('error', 'DUPLICATE-TAG', `@${current}`);
      seen.push(current);
      if (current === 'module') {
        const mod = /^(\S+)\s+—\s+\S/.exec(rest);
        if (!mod) add('error', 'MODULE-FORMAT', 'expected "@module <path> — <description>"');
        else if (mod[1] !== file) add('error', 'MODULE-PATH', `names ${mod[1]}`);
      } else if (current === 'see') {
        if (!rest) add('error', 'SEE-EMPTY');
        else if (/\s/.test(rest)) add('error', 'SEE-MULTI', `one target per @see line: ${rest}`);
        else {
          const target = rest.startsWith('.') ? resolve(ROOT, dirname(file), rest) : join(ROOT, rest);
          if (!exists(target)) add('error', 'SEE-BROKEN', rest);
        }
      } else if (current === 'invariants' && rest) {
        add('error', 'INVARIANT-ON-TAG-LINE', 'start invariants on the next line as "- ..."');
      } else if (current === 'scope') {
        scopeText += ` ${rest}`;
      }
    } else if (current === null) {
      add('error', 'TEXT-BEFORE-TAGS', line.slice(0, 60));
    } else if (current === 'invariants') {
      if (!line.startsWith('- ')) add('error', 'INVARIANT-CONTINUATION', line.slice(0, 70));
      else if (!line.includes('SHALL')) add('warn', 'INVARIANT-NOT-EARS', line.slice(0, 70));
    } else if (current === 'scope') {
      scopeText += ` ${line}`;
    }
  }
  for (const req of REQUIRED_TAGS) if (!seen.includes(req)) add('error', 'MISSING-TAG', `@${req}`);
  const symbols = new Set([...scopeText.matchAll(/`([A-Za-z_][A-Za-z0-9_]*)(?:\(\))?`/g)].map((s) => s[1]));
  for (const sym of symbols) {
    if (!new RegExp(`\\b${sym}\\b`).test(body)) add('warn', 'SCOPE-SYMBOL-MISSING', sym);
  }
  return out;
}

export function auditHeaders(files: readonly string[] = listContractFiles()): HeaderFinding[] {
  return files.flatMap((f) => auditHeaderSource(relative(ROOT, f).split('\\').join('/'), readFileSync(f, 'utf8')));
}

const isMain = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const files = listContractFiles();
  const findings = auditHeaders(files);
  for (const f of findings) console.log(`${f.file}: ${f.level} ${f.code}${f.detail ? ` ${f.detail}` : ''}`);
  const errors = findings.filter((f) => f.level === 'error').length;
  console.log(`${files.length} files, ${errors} errors, ${findings.length - errors} warnings`);
  process.exit(errors > 0 ? 1 : 0);
}
