#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/audit-release.mjs — Deterministic pre-release AGPL compliance, license, PII/host-path and repository-hygiene auditor.
 * @scope Owns `ALLOWED_LOCK_LICENSES`, `CLA_FLA_HASHES`, `runReleaseAudit`, and CLI flag parsing (`--stage-c`, `--json`).
 * @anti-scope Must never modify files, git state, or publish/deploy anything; only reads existing tracked/non-ignored working-tree files and reports deterministic findings without printing matched secret or PII values.
 * @invariants
 * - THE auditor SHALL scan existing regular non-binary files from `git ls-files -co --exclude-standard`.
 * - THE auditor SHALL verify GNU AGPLv3 `LICENSE`, AGPL-3.0-only manifests, 100% SPDX coverage across `{src,scripts,bench}` code plus `index.html`, zero bundled `node_modules` in the esbuild metafile, permissive lockfile licenses, verbatim FLA-2.0 section hashes, signature and companion docs, UI notices/touch CSS, zero secrets/PII/home paths, 14 lessons, and zero active `it.fails` lines.
 * - WHEN `stageC` is true, THE auditor SHALL fail closed if `[FIDUCIARY_LEGAL_NAME]` or `[PUBLIC_CONTACT_EMAIL]` placeholders remain in `CLA.md` or `SECURITY.md`.
 * @see ../CLA.md
 * @see ../THIRD-PARTY-NOTICES.md
 * @see ./check-cla.mjs
 */

import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';
import { parseSignaturesTable } from './check-cla.mjs';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AGPL_REPO_URL = 'https://github.com/Mepherotus/electron-canvas';
const SPDX_CODE_LINE = '// SPDX-License-Identifier: AGPL-3.0-only';
const SPDX_HTML_LINE = '<!-- SPDX-License-Identifier: AGPL-3.0-only -->';

export const ALLOWED_LOCK_LICENSES = Object.freeze(['MIT', 'ISC', 'BSD-2-Clause', 'BSD-3-Clause', 'Apache-2.0']);
export const CLA_FLA_HASHES = Object.freeze({
  section0: 'a9355c4b6413af78ac9cf702a7a6e4ab5558eefe8e8749642f12b53dcbd3793e',
  sections1to9: 'efaf53b63660fae1b9547b3fdcf6a846f93a19f7466938b63eaede594f6c8af7',
});

// All detection patterns are assembled from split/char-class literals so this scanner and its tests never self-match.
const SECRET_PATTERNS = [
  { code: 'SECRET', name: 'GitHub token', re: new RegExp(['ghp', '_', '[A-Za-z0-9]{20,}'].join('')) },
  { code: 'SECRET', name: 'GitHub fine-grained token', re: new RegExp(['github', '_', 'pat', '_', '[A-Za-z0-9_]{20,}'].join('')) },
  { code: 'SECRET', name: 'OpenAI-style key', re: new RegExp(['sk', '-', '[A-Za-z0-9]{20,}'].join('')) },
  { code: 'SECRET', name: 'Google API key', re: new RegExp(['AI', 'za', '[0-9A-Za-z_-]{35}'].join('')) },
  { code: 'SECRET', name: 'AWS access key', re: new RegExp(['AK', 'IA', '[0-9A-Z]{16}'].join('')) },
  { code: 'SECRET', name: 'Slack token', re: new RegExp(['xox', '[baprs]', '-', '[0-9A-Za-z-]{10,}'].join('')) },
  { code: 'SECRET', name: 'Private key block', re: new RegExp(['-----', 'BEGIN ', '[A-Z ]*', 'PRIVATE ', 'KEY', '-----'].join('')) },
];

const WSL_PROFILE_RE = new RegExp(['/', 'mnt', '/', '[a-z]', '/', 'Users', '/'].join(''));
const WINDOWS_PROFILE_RE = new RegExp(['[A-Za-z]', ':', '\\\\', 'Users', '\\\\'].join(''));
const LOCAL_USERNAME_RE = new RegExp(['p', 'dent'].join(''), 'i');
const PERSONAL_EMAIL_RE = new RegExp(['[A-Za-z0-9._%+-]+', '@', 'gmail', '\\.', 'com'].join(''), 'i');
const PUBLIC_CONTACT_EMAIL_FILES = new Set(['CLA.md', 'SECURITY.md']);
const PUBLIC_CONTACT_EMAIL = ['pd', '.', 'entropy', '@', 'gmail', '.', 'com'].join('');
const HOME_PATH_RE = new RegExp(['/', 'home', '/', '([A-Za-z0-9._-]+)'].join(''), 'g');
const SYNTHETIC_HOME_SEGMENTS = new Set(['...', 'alice', 'u']);
const IT_FAILS_RE = /^\s*(?:it|test)\.fails\b/;

function lineAt(text, index) {
  let line = 1;
  for (let i = 0; i < index && i < text.length; i++) if (text.charCodeAt(i) === 10) line++;
  return line;
}

function findText(root, rel) {
  const abs = path.join(root, rel);
  try {
    if (!fs.statSync(abs).isFile()) return null;
    return fs.readFileSync(abs, 'utf8');
  } catch {
    return null;
  }
}

function collectFiles(root) {
  const res = spawnSync('git', ['--no-optional-locks', 'ls-files', '-co', '--exclude-standard', '-z'], {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.status !== 0) {
    throw new Error(`git ls-files failed: ${String(res.stderr ?? '').trim()}`);
  }
  const rels = String(res.stdout ?? '').split('\0').filter(Boolean).sort();
  const out = [];
  for (const rel of rels) {
    const abs = path.join(root, rel);
    let stat;
    try {
      stat = fs.statSync(abs);
    } catch {
      continue;
    }
    if (!stat.isFile()) continue;
    let bytes;
    try {
      bytes = fs.readFileSync(abs);
    } catch {
      continue;
    }
    if (bytes.includes(0)) continue;
    out.push({ rel: rel.split('\\').join('/'), abs, text: bytes.toString('utf8') });
  }
  return out;
}

function sha256(text) {
  return crypto.createHash('sha256').update(text, 'utf8').digest('hex');
}

function sectionHash(text, startMarker, endMarker) {
  const start = text.indexOf(startMarker);
  if (start === -1) return null;
  const endStart = text.indexOf(endMarker, start);
  if (endStart === -1) return null;
  return sha256(text.slice(start, endStart + endMarker.length));
}

function isAllowedHomePath(rel, line, segment) {
  if (!SYNTHETIC_HOME_SEGMENTS.has(segment)) return false;
  if (rel.startsWith('tests/scripts/')) return true;
  if (rel === 'docs/ladder/phases/7A.md' || rel === 'docs/ladder/phases/TOOLS-3.md') return true;
  if (rel === 'docs/logs/ELEPHANT-LOG.md' && line === 798) return true;
  return false;
}

/**
 * Runs every release-hygiene check against `root` and returns deterministic findings.
 */
export function runReleaseAudit(options = {}) {
  const root = options.root ? path.resolve(options.root) : REPO_ROOT;
  const stageC = options.stageC === true;
  const findings = [];
  const add = (code, message, file = null, line = null) => {
    findings.push({ code, file, line, message });
  };

  let files;
  try {
    files = collectFiles(root);
  } catch (err) {
    add('GIT_LS_FILES_FAILED', err instanceof Error ? err.message : String(err));
    return { ok: false, root, stageC, findings };
  }

  // 1. LICENSE — verbatim GNU AGPLv3 markers.
  const licenseText = findText(root, 'LICENSE');
  if (licenseText === null) {
    add('LICENSE_NOT_AGPL', 'LICENSE is missing', 'LICENSE');
  } else {
    const markers = [
      'GNU AFFERO GENERAL PUBLIC LICENSE',
      'Version 3, 19 November 2007',
      '13. Remote Network Interaction',
      'END OF TERMS AND CONDITIONS',
      'How to Apply These Terms to Your New Programs',
    ];
    const missing = markers.filter((marker) => !licenseText.includes(marker));
    if (missing.length > 0) add('LICENSE_NOT_AGPL', `LICENSE is missing GNU AGPLv3 markers: ${missing.join('; ')}`, 'LICENSE');
  }

  // 2. Manifests — license, repository URL, zero runtime dependencies, AGPL build banners.
  let pkg = null;
  try {
    pkg = JSON.parse(findText(root, 'package.json') ?? 'null');
  } catch {
    pkg = null;
  }
  if (!pkg || typeof pkg !== 'object' || Array.isArray(pkg)) {
    add('MANIFEST_INVALID', 'package.json is missing or invalid JSON', 'package.json');
  } else {
    if (pkg.license !== 'AGPL-3.0-only') add('MANIFEST_INVALID', `package.json license is ${String(pkg.license)}`, 'package.json');
    const repoUrl = pkg.repository && typeof pkg.repository === 'object' ? pkg.repository.url : null;
    if (repoUrl !== `${AGPL_REPO_URL}.git`) add('MANIFEST_INVALID', 'package.json repository.url is missing or wrong', 'package.json');
    const deps = pkg.dependencies && typeof pkg.dependencies === 'object' ? Object.keys(pkg.dependencies) : [];
    if (deps.length !== 0) add('MANIFEST_INVALID', `package.json has ${deps.length} runtime dependencies`, 'package.json');
    for (const name of ['build', 'build:app']) {
      const command = pkg.scripts && typeof pkg.scripts === 'object' ? pkg.scripts[name] : null;
      const ok = typeof command === 'string'
        && command.includes('--banner:js')
        && command.includes('SPDX-License-Identifier: AGPL-3.0-only')
        && command.includes('NO WARRANTY')
        && command.includes(`Corresponding Source: ${AGPL_REPO_URL} */`);
      if (!ok) add('MANIFEST_INVALID', `package.json scripts.${name} lacks the repo-root AGPL banner`, 'package.json');
    }
  }
  for (const tool of ['repo-tools', 'wgsl-tools']) {
    const rel = `.agents/tools/${tool}/package.json`;
    let manifest = null;
    try {
      manifest = JSON.parse(findText(root, rel) ?? 'null');
    } catch {
      manifest = null;
    }
    if (!manifest || manifest.license !== 'AGPL-3.0-only') {
      add('MANIFEST_INVALID', `${rel} license is not AGPL-3.0-only`, rel);
    }
  }

  // 3. SPDX coverage across existing code files and index.html.
  const codeRe = /^(?:src|scripts|bench)\/.+\.(?:ts|mts|js|mjs|cjs)$/;
  const spdxFiles = files.filter((file) => codeRe.test(file.rel) || file.rel === 'index.html');
  if (spdxFiles.length < 94) {
    add('SPDX_COVERAGE', `expected at least 94 SPDX-covered files, found ${spdxFiles.length}`);
  }
  for (const file of spdxFiles) {
    const lines = file.text.split(/\r?\n/);
    if (file.rel === 'index.html') {
      if (lines[0] === '<!DOCTYPE html>' && lines[1] === SPDX_HTML_LINE) continue;
      if (lines[1] && lines[1].startsWith('<!-- SPDX-License-Identifier:')) {
        add('SPDX_INVALID', 'index.html SPDX line is not AGPL-3.0-only', 'index.html', 2);
      } else {
        add('SPDX_MISSING', 'index.html is missing its SPDX line after DOCTYPE', 'index.html', 2);
      }
      continue;
    }
    const index = lines[0] && lines[0].startsWith('#!') ? 1 : 0;
    const line = lines[index] ?? '';
    if (line === SPDX_CODE_LINE) continue;
    if (line.startsWith('// SPDX-License-Identifier:')) {
      add('SPDX_INVALID', 'SPDX identifier is not AGPL-3.0-only', file.rel, index + 1);
    } else {
      add('SPDX_MISSING', 'SPDX identifier line is missing', file.rel, index + 1);
    }
  }

  // 4. esbuild metafile proves zero node_modules bundled into dist/app.js.
  try {
    const built = esbuild.buildSync({
      absWorkingDir: root,
      entryPoints: ['src/ui/app.ts'],
      bundle: true,
      format: 'esm',
      outfile: 'dist/app.js',
      write: false,
      metafile: true,
      logLevel: 'silent',
    });
    const inputs = Object.keys(built.metafile?.inputs ?? {});
    const outputs = Object.keys(built.metafile?.outputs ?? {});
    if (!outputs.includes('dist/app.js')) add('BUNDLE_METAFILE_FAILED', 'esbuild metafile has no dist/app.js output');
    const nodeInputs = inputs.filter((input) => /(^|[\\/])node_modules[\\/]/.test(input));
    if (nodeInputs.length > 0) {
      add('BUNDLE_HAS_NODE_MODULES', `esbuild metafile shows ${nodeInputs.length} bundled node_modules input(s)`);
    }
  } catch (err) {
    add('BUNDLE_METAFILE_FAILED', `esbuild metafile build failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  // 5. Lockfile license allowlist.
  const lockfiles = [
    'package-lock.json',
    '.agents/tools/repo-tools/package-lock.json',
    '.agents/tools/wgsl-tools/package-lock.json',
  ];
  const allowedLicenses = new Set(ALLOWED_LOCK_LICENSES);
  for (const lockRel of lockfiles) {
    const raw = findText(root, lockRel);
    if (raw === null) {
      add('LOCKFILE_LICENSE', `Missing ${lockRel}`, lockRel);
      continue;
    }
    let lock;
    try {
      lock = JSON.parse(raw);
    } catch {
      add('LOCKFILE_LICENSE', `${lockRel} is invalid JSON`, lockRel);
      continue;
    }
    const entries = Object.entries(lock.packages && typeof lock.packages === 'object' ? lock.packages : {})
      .filter(([key]) => key.length > 0);
    if (entries.length === 0) {
      add('LOCKFILE_LICENSE', `${lockRel} has no package entries`, lockRel);
      continue;
    }
    for (const [key, entry] of entries) {
      const license = entry && typeof entry.license === 'string' ? entry.license : null;
      if (!license || !allowedLicenses.has(license)) {
        add('LOCKFILE_LICENSE', `${key} uses disallowed or unknown license ${String(license)}`, lockRel);
      }
    }
  }

  // 6. Verbatim FLA-2.0 cryptographic check on CLA.md.
  const claText = findText(root, 'CLA.md');
  if (claText === null) {
    add('CLA_FLA_HASH', 'CLA.md is missing', 'CLA.md');
  } else {
    if (sectionHash(claText, '### 0\\. Preamble', 'inalienable.') !== CLA_FLA_HASHES.section0) {
      add('CLA_FLA_HASH', 'CLA.md Section 0 SHA-256 mismatch', 'CLA.md');
    }
    if (sectionHash(claText, '### 1\\. Definitions', 'inaccurate in any respect.') !== CLA_FLA_HASHES.sections1to9) {
      add('CLA_FLA_HASH', 'CLA.md Sections 1-9 SHA-256 mismatch', 'CLA.md');
    }
    if (claText.includes('Max Mustermann') || claText.includes('source.project')) {
      add('CLA_FORBIDDEN_TEXT', 'CLA.md still contains template placeholder text', 'CLA.md');
    }
    const attribution = [
      'contributoragreements/ca-cla-chooser',
      '7b15a9851b638a1c77cdf09b52aced9bc56373eb',
      'Copyright (c) 2013-2024 Contributor Agreements',
      'licensed under the MIT License',
    ];
    if (!attribution.every((part) => claText.includes(part))) {
      add('CLA_ATTRIBUTION', 'CLA.md is missing the MIT attribution footer', 'CLA.md');
    }
  }

  // 7. CLA-SIGNATURES and companion docs.
  const signaturesText = findText(root, 'CLA-SIGNATURES.md');
  if (signaturesText === null) {
    add('CLA_SIGNATURES', 'CLA-SIGNATURES.md is missing', 'CLA-SIGNATURES.md');
  } else {
    const table = parseSignaturesTable(signaturesText);
    const seeded = table.rows.some(
      (row) => row.normalizedHandle === 'mepherotus' && row.agreement === 'FLA-2.0' && row.date === '2026-12-23',
    );
    const validHeader = signaturesText.includes('# Contributor License Agreement Signatures (FSFE FLA-2.0)')
      && table.headerOk && table.separatorOk && table.errors.length === 0;
    if (!validHeader || !seeded) {
      add('CLA_SIGNATURES', 'CLA-SIGNATURES.md lacks a valid header or the seeded Mepherotus row', 'CLA-SIGNATURES.md');
    }
  }
  for (const rel of ['.github/PULL_REQUEST_TEMPLATE.md', 'SECURITY.md']) {
    if (findText(root, rel) === null) add('COMPANION_DOC', `${rel} is missing`, rel);
  }
  const prTemplate = findText(root, '.github/PULL_REQUEST_TEMPLATE.md');
  if (prTemplate !== null && (!prTemplate.includes('CLA.md') || !prTemplate.includes('CLA-SIGNATURES.md'))) {
    add('COMPANION_DOC', 'Pull request template lacks CLA checkboxes', '.github/PULL_REQUEST_TEMPLATE.md');
  }
  const securityText = findText(root, 'SECURITY.md');
  if (securityText !== null) {
    for (const heading of ['## Supported Versions', '## Reporting a Vulnerability', '## Response Timeline']) {
      if (!securityText.includes(heading)) add('COMPANION_DOC', `SECURITY.md is missing ${heading}`, 'SECURITY.md');
    }
  }
  const thirdPartyText = findText(root, 'THIRD-PARTY-NOTICES.md');
  if (thirdPartyText === null) {
    add('THIRD_PARTY_NOTICES', 'THIRD-PARTY-NOTICES.md is missing', 'THIRD-PARTY-NOTICES.md');
  } else if (!thirdPartyText.includes('MIT License') || !thirdPartyText.includes('Contributor Agreements')) {
    add('THIRD_PARTY_NOTICES', 'THIRD-PARTY-NOTICES.md lacks the upstream MIT notice for Contributor Agreements', 'THIRD-PARTY-NOTICES.md');
  }

  // 8. index.html interactive notice, fallback legal line, and coarse/phone touch CSS.
  const indexText = findText(root, 'index.html');
  if (indexText === null) {
    add('INDEX_NOTICE', 'index.html is missing', 'index.html');
  } else {
    const dialogRe = /<dialog\b[^>]*\bid\s*=\s*["']dialog-why-world["'][^>]*>([\s\S]*?)<\/dialog\s*>/i;
    const dialog = dialogRe.exec(indexText);
    if (!dialog) {
      add('INDEX_NOTICE', 'index.html is missing #dialog-why-world', 'index.html');
    } else {
      const content = dialog[1];
      const liberties = /<div\b[^>]*\bid\s*=\s*["']liberties-list["'][^>]*>([\s\S]*?)<\/div\s*>/i.exec(content);
      const notice = /<div\b[^>]*\bid\s*=\s*["']agpl-source-notice["'][^>]*>([\s\S]*?)<\/div\s*>/i.exec(content);
      if (!notice) {
        add('INDEX_NOTICE', 'index.html is missing #agpl-source-notice inside #dialog-why-world', 'index.html');
      } else {
        if (liberties && notice.index < liberties.index + liberties[0].length) {
          add('INDEX_NOTICE', '#agpl-source-notice must be a sibling below #liberties-list', 'index.html');
        }
        for (const slot of ['agpl-license-link', 'agpl-source-link', 'agpl-build-sha']) {
          if (!new RegExp(`\\bid\\s*=\\s*["']${slot}["']`, 'i').test(notice[1])) {
            add('INDEX_NOTICE', `#agpl-source-notice is missing #${slot}`, 'index.html');
          }
        }
        for (const text of ['Copyright © 2026 Electron Canvas Contributors', 'GNU AGPL-3.0-only', 'Provided "AS IS" without warranty of any kind']) {
          if (!notice[1].includes(text)) add('INDEX_NOTICE', `#agpl-source-notice is missing text: ${text}`, 'index.html');
        }
      }
    }
    const fallbackBox = /id\s*=\s*["']webgpu-fallback["'][^>]*>\s*<div\b[^>]*class\s*=\s*["'][^"']*\bfallback-box\b[^"']*["'][^>]*>([\s\S]*?)<\/div\s*>/i.exec(indexText);
    if (!fallbackBox) {
      add('INDEX_NOTICE', 'index.html is missing #webgpu-fallback .fallback-box', 'index.html');
    } else {
      if (!/\bid\s*=\s*["']webgpu-fallback-legal["']/i.test(fallbackBox[1])) {
        add('INDEX_NOTICE', 'index.html is missing #webgpu-fallback-legal inside .fallback-box', 'index.html');
      }
      if (!fallbackBox[1].includes('GNU AGPL-3.0-only') || !fallbackBox[1].includes('No warranty') || !fallbackBox[1].includes(AGPL_REPO_URL)) {
        add('INDEX_NOTICE', '#webgpu-fallback-legal lacks AGPL/warranty/source text', 'index.html');
      }
    }
    const mediaRe = /@media\s*\(\s*pointer\s*:\s*coarse\s*\)\s*,\s*\(\s*max-width\s*:\s*768px\s*\)\s*\{/i;
    const mediaMatch = mediaRe.exec(indexText);
    if (!mediaMatch) {
      add('INDEX_TOUCH_CSS', 'index.html is missing the coarse/<=768px media query', 'index.html');
    } else {
      let depth = 1;
      let cursor = mediaMatch.index + mediaMatch[0].length;
      while (cursor < indexText.length && depth > 0) {
        if (indexText[cursor] === '{') depth++;
        else if (indexText[cursor] === '}') depth--;
        cursor++;
      }
      const block = indexText.slice(mediaMatch.index + mediaMatch[0].length, depth === 0 ? cursor - 1 : cursor);
      const ruleRe = /#agpl-source-notice\s+a\s*,\s*#webgpu-fallback-legal\s+a\s*\{([^}]*)\}/i;
      const rule = ruleRe.exec(block);
      if (!rule) {
        add('INDEX_TOUCH_CSS', 'coarse/<=768px media query lacks the AGPL link rule', 'index.html');
      } else {
        for (const decl of ['display: inline-flex', 'align-items: center', 'min-height: var(--touch-min)', 'min-width: var(--touch-min)', 'padding: 0 6px']) {
          if (!rule[1].includes(decl)) add('INDEX_TOUCH_CSS', `AGPL link rule is missing ${decl}`, 'index.html');
        }
      }
    }
  }

  // 9. Secret and PII/host-path scan across all non-binary files.
  for (const file of files) {
    if (file.rel.startsWith('docs/audits/PHYS-0C-codefit/') || file.rel.startsWith('docs/audits/PHYS-0D-proto/')) {
      add('FORBIDDEN_AUDIT_DIR', 'File remains under a retired audit directory', file.rel);
    }
    for (const pattern of SECRET_PATTERNS) {
      const regex = new RegExp(pattern.re.source, 'g');
      let match;
      let reported = false;
      while ((match = regex.exec(file.text)) !== null) {
        if (!reported) {
          add(pattern.code, `${pattern.name} pattern found`, file.rel, lineAt(file.text, match.index));
          reported = true;
        }
        if (match[0].length === 0) regex.lastIndex++;
      }
    }
    for (const [pattern, code, message] of [
      [WSL_PROFILE_RE, 'PII_PATH', 'WSL/Windows user-profile mount path found'],
      [WINDOWS_PROFILE_RE, 'PII_PATH', 'Windows user-profile path found'],
      [LOCAL_USERNAME_RE, 'PII_USERNAME', 'Local Windows username literal found'],
    ]) {
      const regex = new RegExp(pattern.source, pattern.flags.includes('i') ? 'gi' : 'g');
      const match = regex.exec(file.text);
      if (match) add(code, message, file.rel, lineAt(file.text, match.index));
    }
    const emailRegex = new RegExp(PERSONAL_EMAIL_RE.source, 'gi');
    let emailMatch;
    let emailReported = false;
    while ((emailMatch = emailRegex.exec(file.text)) !== null) {
      const allowedContact = PUBLIC_CONTACT_EMAIL_FILES.has(file.rel)
        && emailMatch[0].toLowerCase() === PUBLIC_CONTACT_EMAIL;
      if (!allowedContact && !emailReported) {
        add('PII_EMAIL', 'Personal email address found', file.rel, lineAt(file.text, emailMatch.index));
        emailReported = true;
      }
      if (emailMatch[0].length === 0) emailRegex.lastIndex++;
    }
    const homeRegex = new RegExp(HOME_PATH_RE.source, 'g');
    let homeMatch;
    let homeReported = false;
    while ((homeMatch = homeRegex.exec(file.text)) !== null) {
      const segment = homeMatch[1];
      const line = lineAt(file.text, homeMatch.index);
      if (!isAllowedHomePath(file.rel, line, segment)) {
        if (!homeReported) {
          add('HOME_PATH', 'Unix home-dir path literal found', file.rel, line);
          homeReported = true;
        }
      }
      if (homeMatch[0].length === 0) homeRegex.lastIndex++;
    }
  }

  // 10. 14 shipped lessons and zero active it.fails/test.fails lines in tests/.
  const lessonIndexText = findText(root, 'lessons/index.json');
  if (lessonIndexText === null) {
    add('LESSONS_COUNT', 'lessons/index.json is missing', 'lessons/index.json');
  } else {
    try {
      const lessonIndex = JSON.parse(lessonIndexText);
      const lessons = Array.isArray(lessonIndex.lessons) ? lessonIndex.lessons : [];
      if (lessons.length !== 14) add('LESSONS_COUNT', `expected 14 lessons, found ${lessons.length}`, 'lessons/index.json');
    } catch {
      add('LESSONS_COUNT', 'lessons/index.json is invalid JSON', 'lessons/index.json');
    }
  }
  for (const file of files) {
    if (!file.rel.startsWith('tests/')) continue;
    const lines = file.text.split(/\r?\n/);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();
      if (trimmed.startsWith('//') || trimmed.startsWith('*') || trimmed.startsWith('/*')) continue;
      if (IT_FAILS_RE.test(line)) add('TEST_IT_FAILS', 'Active it.fails/test.fails line found', file.rel, i + 1);
    }
  }

  // 11. Stage C placeholder gate (operator fills these before release).
  if (stageC) {
    for (const rel of ['CLA.md', 'SECURITY.md']) {
      const text = findText(root, rel);
      if (text !== null && (text.includes('[FIDUCIARY_LEGAL_NAME]') || text.includes('[PUBLIC_CONTACT_EMAIL]'))) {
        add('STAGE_C_PLACEHOLDER', 'Unresolved Stage C legal placeholder remains', rel);
      }
    }
  }

  return { ok: findings.length === 0, root, stageC, findings };
}

function parseCliArgs(argv) {
  let stageC = false;
  let json = false;
  for (const arg of argv) {
    if (arg === '--stage-c') stageC = true;
    else if (arg === '--json') json = true;
    else throw new Error(`Unknown argument: ${String(arg)}`);
  }
  return { stageC, json };
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));
if (isMain) {
  try {
    const parsed = parseCliArgs(process.argv.slice(2));
    const result = runReleaseAudit({ stageC: parsed.stageC });
    if (parsed.json) {
      console.log(JSON.stringify(result, null, 2));
    } else if (result.ok) {
      console.log(`release audit: OK (${result.findings.length} findings)`);
    } else {
      for (const finding of result.findings) {
        const location = finding.file ? ` ${finding.file}${finding.line ? `:${finding.line}` : ''}` : '';
        console.log(`${finding.code}${location}: ${finding.message}`);
      }
      console.log(`release audit: ${result.findings.length} finding(s)`);
    }
    process.exitCode = result.ok ? 0 : 1;
  } catch (err) {
    console.error(`[audit-release] ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  }
}
