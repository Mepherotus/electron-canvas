/**
 * @module tests/scripts/release-hygiene.test.ts — Live and planted-violation tests for the deterministic release auditor (`scripts/audit-release.mjs`).
 * @scope Verifies the live repository passes `runReleaseAudit({ stageC: false })`, validates project funding links (`.github/FUNDING.yml`, `README.md`, `#support-project-notice`), and covers each check class with disposable `os.tmpdir()` fixtures (`LICENSE`, manifests, SPDX, esbuild metafile, lockfiles, FLA hashes, signatures/companions, index notices/CSS, secrets/PII/home paths/retired audit dirs, lessons/it.fails, and `stageC` placeholder rejection).
 * @anti-scope Must never modify the real repository or touch `docs/audits/`; every mutated fixture is a disposable git-initialized copy under `os.tmpdir()`.
 * @invariants
 * - THE tests SHALL fail if the live repository has any release-audit finding or if a planted fixture violation is not reported with its finding code.
 * @see ../../scripts/audit-release.mjs
 * @see ../../scripts/check-cla.mjs
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { runReleaseAudit } from '../../scripts/audit-release.mjs';
import { REPO_ROOT } from './helpers/tmpRepo.js';

let baseRoot = '';
const temps: string[] = [];

afterEach(() => {
  while (temps.length > 0) {
    const dir = temps.pop();
    if (dir) rmSync(dir, { recursive: true, force: true });
  }
});

afterAll(() => {
  if (baseRoot) rmSync(baseRoot, { recursive: true, force: true });
});

function writeFixture(root: string, rel: string, content: string): void {
  const target = join(root, rel);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, content, 'utf8');
}

function editFixture(root: string, rel: string, transform: (text: string) => string): void {
  const target = join(root, rel);
  writeFileSync(target, transform(readFileSync(target, 'utf8')), 'utf8');
}

function findCode(root: string, code: string, stageC = false): void {
  const result = runReleaseAudit({ root, stageC });
  expect(result.findings.map((finding) => finding.code), `${code} expected in ${result.findings.map((f) => f.code).join(',') || '(none)'}`).toContain(code);
  expect(result.ok).toBe(false);
}

function cloneFixture(): string {
  const parent = mkdtempSync(join(tmpdir(), 'ec-release-hygiene-'));
  temps.push(parent);
  const clone = join(parent, 'repo');
  cpSync(baseRoot, clone, { recursive: true });
  return clone;
}

const FIXTURE_FILES = new Set([
  'LICENSE',
  'package.json',
  'package-lock.json',
  'index.html',
  'CLA.md',
  'CLA-SIGNATURES.md',
  'SECURITY.md',
  'THIRD-PARTY-NOTICES.md',
  '.github/PULL_REQUEST_TEMPLATE.md',
  'lessons/index.json',
]);

function inFixture(rel: string): boolean {
  return FIXTURE_FILES.has(rel)
    || rel.startsWith('src/')
    || rel.startsWith('scripts/')
    || rel.startsWith('bench/')
    || rel === '.agents/tools/repo-tools/package.json'
    || rel === '.agents/tools/repo-tools/package-lock.json'
    || rel === '.agents/tools/wgsl-tools/package.json'
    || rel === '.agents/tools/wgsl-tools/package-lock.json';
}

beforeAll(() => {
  baseRoot = mkdtempSync(join(tmpdir(), 'ec-release-hygiene-base-'));
  const listed = execFileSync('git', ['--no-optional-locks', 'ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: REPO_ROOT,
    encoding: 'utf8',
  });
  for (const rel of listed.split('\0').filter(Boolean)) {
    if (!inFixture(rel)) continue;
    const source = join(REPO_ROOT, rel);
    if (!existsSync(source) || !statSync(source).isFile()) continue;
    const target = join(baseRoot, rel);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(source, target);
  }
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: baseRoot });
  execFileSync('git', ['--no-optional-locks', 'add', '-A', '-f'], { cwd: baseRoot });
});

describe('audit-release: live repository and fixture baseline', () => {
  it('passes the live repo and the copied base fixture with zero findings (Stages A+B and Stage C)', () => {
    const live = runReleaseAudit({ stageC: false });
    expect(live.findings).toEqual([]);
    expect(live.ok).toBe(true);
    const liveStageC = runReleaseAudit({ stageC: true });
    expect(liveStageC.findings).toEqual([]);
    expect(liveStageC.ok).toBe(true);
    const fixture = runReleaseAudit({ root: baseRoot, stageC: false });
    expect(fixture.findings).toEqual([]);
    expect(fixture.ok).toBe(true);
    const fixtureStageC = runReleaseAudit({ root: baseRoot, stageC: true });
    expect(fixtureStageC.findings).toEqual([]);
    expect(fixtureStageC.ok).toBe(true);
  });
});

describe('audit-release: planted violations by check class', () => {
  it('rejects a non-AGPL LICENSE', () => {
    const root = cloneFixture();
    writeFixture(root, 'LICENSE', 'Not the AGPL\n');
    findCode(root, 'LICENSE_NOT_AGPL');
  });

  it('rejects manifest license, repository, dependency, and build-banner drift', () => {
    const root = cloneFixture();
    editFixture(root, 'package.json', (text) => {
      const pkg = JSON.parse(text);
      pkg.license = 'MIT';
      pkg.dependencies = { 'left-pad': '1.0.0' };
      pkg.repository = { type: 'git', url: 'https://example.invalid/repo.git' };
      pkg.scripts.build = 'esbuild src/ui/app.ts --bundle --format=esm --outfile=dist/app.js';
      return JSON.stringify(pkg, null, 2);
    });
    findCode(root, 'MANIFEST_INVALID');
  });

  it('rejects missing and invalid SPDX headers in code files', () => {
    const missing = cloneFixture();
    editFixture(missing, 'src/sim/rng.ts', (text) => text.replace('// SPDX-License-Identifier: AGPL-3.0-only\n', ''));
    findCode(missing, 'SPDX_MISSING');

    const invalid = cloneFixture();
    editFixture(invalid, 'src/sim/rng.ts', (text) => text.replace('// SPDX-License-Identifier: AGPL-3.0-only', '// SPDX-License-Identifier: MIT'));
    findCode(invalid, 'SPDX_INVALID');
  });

  it('rejects bundled node_modules inputs in the esbuild metafile', () => {
    const root = cloneFixture();
    writeFixture(root, 'node_modules/fake-dep/package.json', JSON.stringify({ name: 'fake-dep', version: '1.0.0', main: 'index.js' }));
    writeFixture(root, 'node_modules/fake-dep/index.js', 'export const fake = 1;\n');
    editFixture(root, 'src/ui/app.ts', (text) => `${text}\nimport 'fake-dep';\n`);
    findCode(root, 'BUNDLE_HAS_NODE_MODULES');
  });

  it('rejects disallowed or unknown lockfile licenses', () => {
    const root = cloneFixture();
    editFixture(root, 'package-lock.json', (text) => {
      const lock = JSON.parse(text) as { packages: Record<string, { license?: string }> };
      const entry = Object.entries(lock.packages).find(([key, value]) => key.length > 0 && typeof value?.license === 'string');
      if (!entry) throw new Error('fixture lockfile has no license entry');
      entry[1].license = 'GPL-3.0-only';
      return JSON.stringify(lock, null, 2);
    });
    findCode(root, 'LOCKFILE_LICENSE');
  });

  it('rejects modified FLA-2.0 sections, forbidden template text, and missing attribution', () => {
    const hash = cloneFixture();
    editFixture(hash, 'CLA.md', (text) => text.replace('**"You"** means the individual Copyright owner who Submits a Contribution to Us.', '**"You"** means a tampered definition.'));
    findCode(hash, 'CLA_FLA_HASH');

    const forbidden = cloneFixture();
    editFixture(forbidden, 'CLA.md', (text) => text.replace('### How to use this FLA', 'Max Mustermann\n\n### How to use this FLA'));
    findCode(forbidden, 'CLA_FORBIDDEN_TEXT');

    const attribution = cloneFixture();
    editFixture(attribution, 'CLA.md', (text) => text.replace('licensed under the MIT License', 'licensed under another license'));
    findCode(attribution, 'CLA_ATTRIBUTION');
  });

  it('rejects invalid CLA signatures and missing companion or third-party notice docs', () => {
    const signatures = cloneFixture();
    editFixture(signatures, 'CLA-SIGNATURES.md', (text) => text.replace('| Mepherotus | FLA-2.0 | 2026-12-23 |', '| Mepherotus | FLA-2.0 | not-a-date |'));
    findCode(signatures, 'CLA_SIGNATURES');

    const companion = cloneFixture();
    unlinkSync(join(companion, 'SECURITY.md'));
    findCode(companion, 'COMPANION_DOC');

    const notices = cloneFixture();
    unlinkSync(join(notices, 'THIRD-PARTY-NOTICES.md'));
    findCode(notices, 'THIRD_PARTY_NOTICES');
  });

  it('rejects missing or misplaced index notices and missing touch-target CSS', () => {
    const notice = cloneFixture();
    editFixture(notice, 'index.html', (text) => text.replace('id="agpl-source-notice"', 'id="not-the-agpl-source-notice"'));
    findCode(notice, 'INDEX_NOTICE');

    const fallback = cloneFixture();
    editFixture(fallback, 'index.html', (text) => text.replace('id="webgpu-fallback-legal"', 'id="other-fallback-legal"'));
    findCode(fallback, 'INDEX_NOTICE');

    const css = cloneFixture();
    editFixture(css, 'index.html', (text) => text.replace(
      '      #agpl-source-notice a,\n      #webgpu-fallback-legal a {\n        display: inline-flex;\n        align-items: center;',
      '      #agpl-source-notice a,\n      #webgpu-fallback-legal a {\n        align-items: center;',
    ));
    findCode(css, 'INDEX_TOUCH_CSS');
  });

  it('rejects secrets, PII/host paths (including truncated home prefixes), and retired audit dirs', () => {
    const secret = cloneFixture();
    writeFixture(secret, 'docs/leak-secret.txt', `${['ghp', '_', 'A'.repeat(30)].join('')}\n`);
    findCode(secret, 'SECRET');

    const wsl = cloneFixture();
    writeFixture(wsl, 'docs/leak-wsl.txt', `${['/', 'mnt', '/', 'c', '/', 'Users', '/', 'someone', '/', 'x'].join('')}\n`);
    findCode(wsl, 'PII_PATH');

    const username = cloneFixture();
    writeFixture(username, 'docs/leak-user.txt', `${['p', 'dent'].join('')}\n`);
    findCode(username, 'PII_USERNAME');

    const email = cloneFixture();
    writeFixture(email, 'docs/leak-email.txt', `${['person', '@', 'gmail', '.', 'com'].join('')}\n`);
    findCode(email, 'PII_EMAIL');

    const contactOutside = cloneFixture();
    writeFixture(contactOutside, 'docs/leak-contact.txt', `${['pd', '.', 'entropy', '@', 'gmail', '.', 'com'].join('')}\n`);
    findCode(contactOutside, 'PII_EMAIL');

    const unexpectedInSecurity = cloneFixture();
    editFixture(unexpectedInSecurity, 'SECURITY.md', (text) => `${text}\nBackup: ${['other', '@', 'gmail', '.', 'com'].join('')}\n`);
    findCode(unexpectedInSecurity, 'PII_EMAIL');

    const truncated = cloneFixture();
    writeFixture(truncated, 'docs/leak-home.txt', `${['/', 'home', '/', 'm', '/repo'].join('')}\n`);
    findCode(truncated, 'HOME_PATH');

    const retired = cloneFixture();
    writeFixture(retired, 'docs/audits/PHYS-0C-codefit/leak.txt', 'leak\n');
    findCode(retired, 'FORBIDDEN_AUDIT_DIR');
  });

  it('rejects a non-14 lesson corpus and active it.fails/test.fails lines', () => {
    const lessons = cloneFixture();
    editFixture(lessons, 'lessons/index.json', (text) => {
      const index = JSON.parse(text);
      index.lessons.pop();
      return JSON.stringify(index, null, 2);
    });
    findCode(lessons, 'LESSONS_COUNT');

    const failing = cloneFixture();
    writeFixture(failing, 'tests/planted.test.ts', `${['it', '.', 'fails', '("x", () => {});'].join('')}\n`);
    findCode(failing, 'TEST_IT_FAILS');
  });

  it('rejects unresolved Stage C placeholders and accepts the filled contacts', () => {
    const unresolvedCla = cloneFixture();
    editFixture(unresolvedCla, 'CLA.md', (text) => text.replace('Przemyslaw Drewnowski', '[FIDUCIARY_LEGAL_NAME]'));
    findCode(unresolvedCla, 'STAGE_C_PLACEHOLDER', true);

    const unresolvedSecurity = cloneFixture();
    editFixture(unresolvedSecurity, 'SECURITY.md', (text) => text.replace(/by emailing [^\s.]+\.[^\s.]+\.[^\s.]+/, 'by emailing [PUBLIC_CONTACT_EMAIL]'));
    findCode(unresolvedSecurity, 'STAGE_C_PLACEHOLDER', true);

    const result = runReleaseAudit({ root: baseRoot, stageC: true });
    expect(result.findings).toEqual([]);
    expect(result.ok).toBe(true);
  });
});

describe('project funding CTA configuration', () => {
  const BMC_URL = 'https://buymeacoffee.com/mepherotus';
  const PATREON_URL = 'https://www.patreon.com/c/PrzemyslawDrewnowski';

  it('keeps .github/FUNDING.yml valid block YAML with Buy Me a Coffee and Patreon', () => {
    const fundingPath = join(REPO_ROOT, '.github/FUNDING.yml');
    expect(existsSync(fundingPath)).toBe(true);
    const raw = readFileSync(fundingPath, 'utf8');
    expect(raw).not.toContain('\t');

    const parsed: Record<string, string> = {};
    for (const line of raw.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (trimmed.length === 0 || trimmed.startsWith('#')) continue;
      const match = /^([a-z_]+):\s*(.+)$/.exec(trimmed);
      expect(match, `expected block YAML key:value line, got: ${line}`).not.toBeNull();
      const [, key, rawVal] = match!;
      expect(rawVal.startsWith('{') || rawVal.startsWith('['), `inline flow syntax disallowed: ${line}`).toBe(false);
      expect(Object.prototype.hasOwnProperty.call(parsed, key), `duplicate key: ${key}`).toBe(false);
      parsed[key] = rawVal.replace(/^"(.*)"$/, '$1').replace(/^'(.*)'$/, '$1');
    }

    expect(parsed.buy_me_a_coffee).toBe('mepherotus');
    expect(raw).toContain('mepherotus');
    expect(raw).toContain('PrzemyslawDrewnowski');
    expect(parsed.patreon === 'PrzemyslawDrewnowski' || parsed.custom === PATREON_URL).toBe(true);
  });

  it('exposes Buy Me a Coffee and Patreon links in README.md and #support-project-notice in index.html', () => {
    const readme = readFileSync(join(REPO_ROOT, 'README.md'), 'utf8');
    expect(readme).toContain(BMC_URL);
    expect(readme).toContain(PATREON_URL);
    expect(readme).toContain('## Support Electron Canvas');

    const indexHtml = readFileSync(join(REPO_ROOT, 'index.html'), 'utf8');
    const dialogMatch = /<dialog\b[^>]*\bid="dialog-why-world"[^>]*>([\s\S]*?)<\/dialog>/i.exec(indexHtml);
    expect(dialogMatch).not.toBeNull();
    const dialogBody = dialogMatch![1];
    const libertiesIdx = dialogBody.indexOf('id="liberties-list"');
    const agplIdx = dialogBody.indexOf('id="agpl-source-notice"');
    const supportMatch = /<section\b[^>]*\bid="support-project-notice"[^>]*>([\s\S]*?)<\/section>/i.exec(dialogBody);
    expect(supportMatch).not.toBeNull();
    expect(supportMatch!.index).toBeGreaterThan(libertiesIdx);
    expect(supportMatch!.index).toBeGreaterThan(agplIdx);
    expect(supportMatch![1]).toContain(BMC_URL);
    expect(supportMatch![1]).toContain(PATREON_URL);
    expect(supportMatch![1]).toContain('rel="noopener noreferrer"');
  });
});
