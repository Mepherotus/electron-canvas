/**
 * @module tests/scripts/check-cla.test.ts — Unit and disposable-repository tests for the fork-safe CLA checker (`scripts/check-cla.mjs`).
 * @scope Covers signature-table parsing, allowlist bypass, fork self-signing, merge-base safety when the base branch advances, unsigned rejection, protected-file tamper rejection, signature-row deletion/modification rejection, and CLI exit codes.
 * @anti-scope Must never run against the real repository history or modify tracked files; all git fixtures live under `os.tmpdir()`.
 * @invariants
 * - THE tests SHALL verify that a fork pull request cannot pass by editing `CLA.md`, `scripts/check-cla.mjs`, `.github/workflows/ci.yml`, or any pre-existing signature row.
 * @see ../../scripts/check-cla.mjs
 * @see ../../CLA.md
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import { parseSignaturesTable, runCli, verifyClaCheck } from '../../scripts/check-cla.mjs';

const temps: string[] = [];
afterEach(() => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

const SIGNATURES_HEADER = [
  '# Contributor License Agreement Signatures (FSFE FLA-2.0)',
  '',
  '| GitHub Handle | Agreement | Date (YYYY-MM-DD) |',
  '| :--- | :--- | :--- |',
].join('\n');

const BASE_SIGNATURES = `${SIGNATURES_HEADER}\n| Mepherotus | FLA-2.0 | 2026-12-23 |\n`;

function git(root: string, ...args: string[]): string {
  return String(
    execFileSync(
      'git',
      ['--no-optional-locks', '-c', 'user.email=test@example.invalid', '-c', 'user.name=test', '-c', 'core.hooksPath=/dev/null', ...args],
      { cwd: root, encoding: 'utf8' },
    ),
  ).trim();
}

function write(root: string, rel: string, content: string): void {
  mkdirSync(dirname(join(root, rel)), { recursive: true });
  writeFileSync(join(root, rel), content, 'utf8');
}

function makeRepo(): string {
  const root = mkdtempSync(join(tmpdir(), 'ec-cla-test-'));
  temps.push(root);
  git(root, 'init', '-q', '-b', 'main');
  write(root, 'CLA.md', '# CLA\n');
  write(root, 'CLA-SIGNATURES.md', BASE_SIGNATURES);
  write(root, 'scripts/check-cla.mjs', '// base checker\n');
  write(root, '.github/workflows/ci.yml', 'name: CI\n');
  write(root, 'src/example.ts', 'export const value = 1;\n');
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', 'base');
  return root;
}

function addBranch(root: string, branch: string, mutations: Record<string, string | null>, message: string): string {
  git(root, 'checkout', '-q', '-b', branch);
  for (const [rel, content] of Object.entries(mutations)) {
    if (content === null) git(root, 'rm', '-q', rel);
    else write(root, rel, content);
  }
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', message);
  const head = git(root, 'rev-parse', 'HEAD');
  git(root, 'checkout', '-q', '-');
  return head;
}

describe('check-cla: parseSignaturesTable', () => {
  it('parses valid header, separator, and signature rows', () => {
    const table = parseSignaturesTable(BASE_SIGNATURES);
    expect(table.headerOk).toBe(true);
    expect(table.separatorOk).toBe(true);
    expect(table.errors).toEqual([]);
    expect(table.rows).toHaveLength(1);
    expect(table.rows[0]).toMatchObject({
      handle: 'Mepherotus',
      normalizedHandle: 'mepherotus',
      agreement: 'FLA-2.0',
      date: '2026-12-23',
    });
  });

  it('flags malformed rows, bad agreements, bad dates, and missing table header', () => {
    const bad = parseSignaturesTable([
      '| Mepherotus | MIT | 2026-12-23 |',
      '| broken | FLA-2.0 | 2026-13-40 |',
      '| only-two | FLA-2.0 |',
    ].join('\n'));
    expect(bad.headerOk).toBe(false);
    expect(bad.separatorOk).toBe(false);
    expect(bad.errors.join('\n')).toContain('Missing signature table header');
    expect(bad.errors.join('\n')).toContain('Invalid agreement');
    expect(bad.errors.join('\n')).toContain('Invalid date');
    expect(bad.errors.join('\n')).toContain('Malformed signature table row');
  });
});

describe('check-cla: verifyClaCheck and merge-base behavior', () => {
  it('allows allowlisted authors immediately, case-insensitively and with optional @', () => {
    const calls: string[][] = [];
    const result = verifyClaCheck({
      author: '@Mepherotus',
      base: 'base',
      head: 'head',
      git: (args) => {
        calls.push(args);
        throw new Error('git must not run for allowlisted authors');
      },
    });
    expect(result).toMatchObject({ ok: true, allowed: true, errors: [] });
    expect(calls).toEqual([]);
    expect(verifyClaCheck({ author: 'DEPENDABOT[BOT]', base: 'b', head: 'h' })).toMatchObject({ ok: true, allowed: true });
    expect(verifyClaCheck({ author: 'GitHub-Actions[bot]', base: 'b', head: 'h' })).toMatchObject({ ok: true, allowed: true });
  });

  it('accepts fork self-signing and uses merge-base so an advancing main does not break open PRs', () => {
    const root = makeRepo();
    const base = git(root, 'rev-parse', 'HEAD');
    const signedTable = `${BASE_SIGNATURES}| alice | FLA-2.0 | 2026-12-24 |\n`;
    const head = addBranch(root, 'fork-pr', {
      'CLA-SIGNATURES.md': signedTable,
      'src/example.ts': 'export const value = 2;\n',
    }, 'fork self-sign');
    const result = verifyClaCheck({ author: 'alice', base, head, cwd: root });
    expect(result.ok).toBe(true);
    expect(result.allowed).toBe(false);
    expect(result.mergeBase).toBe(base);
    expect(result.errors).toEqual([]);

    const leadingAt = verifyClaCheck({ author: '@ALICE', base, head, cwd: root });
    expect(leadingAt.ok).toBe(true);

    git(root, 'checkout', '-q', 'main');
    write(root, 'CLA-SIGNATURES.md', `${BASE_SIGNATURES}| bob | FLA-2.0 | 2026-12-25 |\n`);
    git(root, 'add', '-A');
    git(root, 'commit', '-q', '-m', 'advance main');
    const advancedMain = git(root, 'rev-parse', 'HEAD');
    expect(advancedMain).not.toBe(base);

    const advancing = verifyClaCheck({ author: 'alice', base: advancedMain, head, cwd: root });
    expect(advancing.ok).toBe(true);
    expect(advancing.mergeBase).toBe(base);
  });

  it('rejects unsigned authors, protected-file tampering, and pre-existing signature row changes', () => {
    const root = makeRepo();
    const base = git(root, 'rev-parse', 'HEAD');
    const unsigned = addBranch(root, 'unsigned', { 'src/example.ts': 'export const value = 3;\n' }, 'unsigned');
    const unsignedResult = verifyClaCheck({ author: 'mallory', base, head: unsigned, cwd: root });
    expect(unsignedResult.ok).toBe(false);
    expect(unsignedResult.errors.join('\n')).toContain('no valid FLA-2.0 signature row');

    const signed = `${BASE_SIGNATURES}| mallory | FLA-2.0 | 2026-12-24 |\n`;
    const tamperCla = addBranch(root, 'tamper-cla', {
      'CLA.md': '# Changed CLA\n',
      'CLA-SIGNATURES.md': signed,
    }, 'tamper CLA');
    expect(verifyClaCheck({ author: 'mallory', base, head: tamperCla, cwd: root }).errors.join('\n'))
      .toContain('modifies protected file: CLA.md');

    const tamperChecker = addBranch(root, 'tamper-checker', {
      'scripts/check-cla.mjs': '// bypass\n',
      'CLA-SIGNATURES.md': signed,
    }, 'tamper checker');
    expect(verifyClaCheck({ author: 'mallory', base, head: tamperChecker, cwd: root }).errors.join('\n'))
      .toContain('modifies protected file: scripts/check-cla.mjs');

    const tamperWorkflow = addBranch(root, 'tamper-workflow', {
      '.github/workflows/ci.yml': 'name: Bypassed\n',
      'CLA-SIGNATURES.md': signed,
    }, 'tamper workflow');
    expect(verifyClaCheck({ author: 'mallory', base, head: tamperWorkflow, cwd: root }).errors.join('\n'))
      .toContain('modifies protected file: .github/workflows/ci.yml');

    const deleteRow = addBranch(root, 'delete-row', {
      'CLA-SIGNATURES.md': `${SIGNATURES_HEADER}\n| mallory | FLA-2.0 | 2026-12-24 |\n`,
    }, 'delete row');
    expect(verifyClaCheck({ author: 'mallory', base, head: deleteRow, cwd: root }).errors.join('\n'))
      .toContain('Pre-existing CLA signature row modified or removed');

    const modifyRow = addBranch(root, 'modify-row', {
      'CLA-SIGNATURES.md': `${SIGNATURES_HEADER}\n| Mepherotus | FLA-2.0 | 2026-12-22 |\n| mallory | FLA-2.0 | 2026-12-24 |\n`,
    }, 'modify row');
    expect(verifyClaCheck({ author: 'mallory', base, head: modifyRow, cwd: root }).errors.join('\n'))
      .toContain('Pre-existing CLA signature row modified or removed');
  });
});

describe('check-cla: runCli and script contract header', () => {
  it('passes auditHeaderSource for scripts/check-cla.mjs', () => {
    const src = readFileSync(resolve('scripts/check-cla.mjs'), 'utf8');
    expect(auditHeaderSource('scripts/check-cla.mjs', src)).toEqual([]);
  });

  it('exits 0 for signed or allowlisted authors and 1 for unsigned or malformed CLI invocations', () => {
    const root = makeRepo();
    const base = git(root, 'rev-parse', 'HEAD');
    const head = addBranch(root, 'cli-pr', {
      'CLA-SIGNATURES.md': `${BASE_SIGNATURES}| alice | FLA-2.0 | 2026-12-24 |\n`,
    }, 'cli signed');
    const out: string[] = [];
    const err: string[] = [];
    const ok = runCli(['--author', 'alice', '--base', base, '--head', head], {
      cwd: root,
      stdout: (line) => out.push(line),
      stderr: (line) => err.push(line),
    });
    expect(ok).toBe(0);
    expect(out.join('\n')).toContain('CLA check passed for alice');
    expect(err).toEqual([]);

    const allow = runCli(['--author', 'new-contributor', '--base', base, '--head', head, '--allowlist', 'new-contributor'], {
      cwd: root,
      stdout: (line) => out.push(line),
      stderr: (line) => err.push(line),
    });
    expect(allow).toBe(0);
    expect(out.join('\n')).toContain('(allowlisted)');

    const unsigned = runCli(['--author', 'mallory', '--base', base, '--head', head], {
      cwd: root,
      stdout: () => {},
      stderr: (line) => err.push(line),
    });
    expect(unsigned).toBe(1);
    expect(err.join('\n')).toContain('[check-cla]');

    expect(runCli(['--bogus'], { stdout: () => {}, stderr: () => {} })).toBe(1);
    expect(runCli(['--author', 'alice'], { stdout: () => {}, stderr: () => {} })).toBe(1);
  });
});
