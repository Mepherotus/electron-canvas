/**
 * @module tests/scripts/build-pages.test.ts — Contract tests for the dual-channel GitHub Pages builder and local smoke script.
 * @scope Covers `scripts/build-pages.mjs` header compliance, CLI parsing, preview storage isolation, HTML injection, disposable git-repo release selection and fail-closed site verification, plus `scripts/smoke-pages.mjs` and the workflow YAML contracts.
 * @anti-scope Must never open a real browser, touch repository `src/`, `index.html` or `_site/`, or add npm dependencies; all builds and sites live under `os.tmpdir()`.
 * @invariants
 * - THE tests SHALL fail if any staged Pages site contains files outside `ALLOWED_SITE_FILES`, leaks stable storage keys into `/preview/`, or omits the build SHA or banner requirements.
 * - THE tests SHALL fail if `verifyPagesSite` accepts root-absolute URLs, extra files or directories, or preview banner/style drift.
 * @see ../../scripts/build-pages.mjs
 * @see ../../scripts/smoke-pages.mjs
 * @see ../../.github/workflows/pages.yml
 * @see ../../scripts/audit-headers.ts
 */

import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from 'node:fs';
import http from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import type { PluginBuild } from 'esbuild';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import {
  ALLOWED_SITE_FILES,
  BUILD_SHA_META_NAME,
  DEFAULT_PAGES_OUT_DIR,
  PREVIEW_BANNER_ID,
  PREVIEW_BANNER_STYLE_ID,
  PREVIEW_BANNER_TEXT,
  PREVIEW_LAST_PRESET_KEY,
  PREVIEW_STORAGE_KEY,
  STABLE_LAST_PRESET_KEY,
  STABLE_STORAGE_KEY,
  buildAgplBanner,
  buildPagesSite,
  createPreviewStoragePlugin,
  injectPagesHtml,
  parseBuildPagesArgs,
  resolveLatestReleaseTag,
  runCli,
  selectLatestStableTag,
  verifyPagesSite,
} from '../../scripts/build-pages.mjs';
import type { CdpEventListener, CdpSession, ReadinessState, VisualCheckTransport } from '../../scripts/cdp-visual-check.mjs';
import { profileFor } from '../../scripts/gpu-session.mjs';
import {
  checkPagesRouteDom,
  parseSmokePagesArgs,
  runCli as runSmokeCli,
  runPagesSmoke,
  startStaticSiteServer,
  type RunPagesSmokeDeps,
} from '../../scripts/smoke-pages.mjs';
import { makeTmpRepo, type TmpRepo } from './helpers/tmpRepo.js';

const cleanups: Array<() => void> = [];

afterEach(() => {
  while (cleanups.length > 0) {
    const cleanup = cleanups.pop();
    if (!cleanup) continue;
    try {
      cleanup();
    } catch {
      // Best-effort temp cleanup.
    }
  }
});

function makeTempDir(prefix = 'ec-pages-test-'): string {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function gitIn(root: string, ...args: string[]): string {
  return String(
    execFileSync(
      'git',
      ['-c', 'user.email=test@example.invalid', '-c', 'user.name=test', '-c', 'core.hooksPath=/dev/null', ...args],
      { cwd: root, encoding: 'utf8' },
    ),
  ).trim();
}

function fixtureHtml(marker: string, options: { notice?: boolean } = {}): string {
  const notice = options.notice === true
    ? [
        '  <dialog id="dialog-why-world">',
        '    <div id="liberties-list"></div>',
        '    <div id="agpl-source-notice">',
        '      <a id="agpl-license-link" href="https://github.com/Mepherotus/electron-canvas/blob/main/LICENSE">GNU AGPL-3.0-only</a>',
        '      <a id="agpl-source-link" href="https://github.com/Mepherotus/electron-canvas">Corresponding Source</a>',
        '      <code id="agpl-build-sha">dev</code>',
        '    </div>',
        '  </dialog>',
      ].join('\n')
    : '';
  return [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="UTF-8" />',
    `  <title>${marker}</title>`,
    '  <style>html, body { height: 100vh; display: flex; flex-direction: column; overflow: hidden; }</style>',
    '</head>',
    '<body>',
    `  <div id="top-bar" data-marker="${marker}">${marker}</div>`,
    ...(notice ? [notice] : []),
    '  <script type="module" src="./dist/app.js"></script>',
    '</body>',
    '</html>',
  ].join('\n');
}

const FIXTURE_SHARE_TS = [
  `export const STORAGE_KEY = '${STABLE_STORAGE_KEY}';`,
  `export const LAST_PRESET_KEY = '${STABLE_LAST_PRESET_KEY}';`,
  '',
].join('\n');

const FIXTURE_APP_TS = [
  "import { LAST_PRESET_KEY, STORAGE_KEY } from './share.js';",
  'export const fixtureKeys = { STORAGE_KEY, LAST_PRESET_KEY };',
  '(globalThis as unknown as Record<string, unknown>).ecFixtureKeys = fixtureKeys;',
  '',
].join('\n');

function createFixtureRepo(options: { marker?: string; register?: boolean; notice?: boolean } = {}): {
  repo: TmpRepo;
  headCommit: string;
  headShort: string;
} {
  const repo = makeTmpRepo({
    scripts: ['scripts/build-pages.mjs'],
    nodeModules: true,
    files: {
      'index.html': fixtureHtml(options.marker ?? 'head-v1', { notice: options.notice === true }),
      'src/ui/share.ts': FIXTURE_SHARE_TS,
      'src/ui/app.ts': FIXTURE_APP_TS,
    },
  });
  if (options.register !== false) cleanups.push(repo.cleanup);
  return {
    repo,
    headCommit: gitIn(repo.root, 'rev-parse', 'HEAD'),
    headShort: gitIn(repo.root, 'rev-parse', '--short=7', 'HEAD'),
  };
}

function expectVerifyFailure(siteDir: string, ...substrings: string[]): void {
  let caught: unknown = null;
  try {
    verifyPagesSite(siteDir);
  } catch (err) {
    caught = err;
  }
  expect(caught, 'expected verifyPagesSite to throw').toBeInstanceOf(Error);
  const message = (caught as Error).message;
  for (const substring of substrings) {
    expect(message, `expected verification error to contain ${substring}`).toContain(substring);
  }
}

describe('build-pages: contract header, CLI parsing & helpers', () => {
  it('passes auditHeaderSource for scripts/build-pages.mjs and scripts/smoke-pages.mjs', () => {
    const src = readFileSync(resolve('scripts/build-pages.mjs'), 'utf8');
    expect(auditHeaderSource('scripts/build-pages.mjs', src)).toEqual([]);
    expect(src).toContain('@see ../index.html');
    expect(src).toContain('@see ../src/ui/app.ts');
    expect(src).toContain('@see ./build-singlefile.mjs');
    expect(src).toContain('@see ../.github/workflows/pages.yml');

    const smokeSrc = readFileSync(resolve('scripts/smoke-pages.mjs'), 'utf8');
    expect(auditHeaderSource('scripts/smoke-pages.mjs', smokeSrc)).toEqual([]);
    expect(smokeSrc).toContain('@see ./build-pages.mjs');
    expect(smokeSrc).toContain('@see ./cdp-visual-check.mjs');
    expect(smokeSrc).toContain('@see ./gpu-session.mjs');
  });

  it('builds the preserved AGPL banner for hex SHAs and falls back to the repository root for non-hex SHAs', () => {
    const pinned = buildAgplBanner('abc1234');
    expect(pinned).toBe(
      '/*! Electron Canvas (abc1234) | SPDX-License-Identifier: AGPL-3.0-only | Copyright (c) 2026 Electron Canvas Contributors | NO WARRANTY | Corresponding Source: https://github.com/Mepherotus/electron-canvas/tree/abc1234 */',
    );
    const fallback = buildAgplBanner('unknown');
    expect(fallback).toBe(
      '/*! Electron Canvas | SPDX-License-Identifier: AGPL-3.0-only | Copyright (c) 2026 Electron Canvas Contributors | NO WARRANTY | Corresponding Source: https://github.com/Mepherotus/electron-canvas */',
    );
    expect(fallback).not.toContain('/tree/unknown');
  });

  it('parses --out-dir and --check, defaults to _site, and rejects invalid arguments', () => {
    expect(parseBuildPagesArgs([])).toEqual({ outDir: DEFAULT_PAGES_OUT_DIR, check: false });
    expect(parseBuildPagesArgs(['--out-dir', 'tmp/site', '--check'])).toEqual({
      outDir: 'tmp/site',
      check: true,
    });
    expect(parseBuildPagesArgs(['--out-dir=tmp/site'])).toEqual({ outDir: 'tmp/site', check: false });
    expect(() => parseBuildPagesArgs(['--out-dir'])).toThrow(/Missing value/);
    expect(() => parseBuildPagesArgs(['--out-dir', '--check'])).toThrow(/Missing value/);
    expect(() => parseBuildPagesArgs(['--out-dir='])).toThrow(/Missing value/);
    expect(() => parseBuildPagesArgs(['--unknown'])).toThrow(/Unknown argument/);
  });

  it('parses smoke CLI flags with documented defaults and rejects invalid arguments', () => {
    expect(parseSmokePagesArgs([])).toEqual({
      siteDir: '_site',
      out: 'artifacts/visual/pages-smoke',
      skipBuild: false,
      timeoutMs: 20000,
      session: 'intel',
    });
    expect(
      parseSmokePagesArgs([
        '--site-dir',
        'custom/site',
        '--out',
        'artifacts/visual/custom',
        '--skip-build',
        '--timeout-ms',
        '15000',
        '--session',
        'nvidia',
      ]),
    ).toEqual({
      siteDir: 'custom/site',
      out: 'artifacts/visual/custom',
      skipBuild: true,
      timeoutMs: 15000,
      session: 'nvidia',
    });
    expect(parseSmokePagesArgs(['--skip-build=false'])).toMatchObject({ skipBuild: false });
    expect(parseSmokePagesArgs(['--session=intel', '--timeout-ms=9000'])).toMatchObject({
      session: 'intel',
      timeoutMs: 9000,
    });
    expect(() => parseSmokePagesArgs(['--session', 'bogus'])).toThrow(/expected intel or nvidia/);
    expect(() => parseSmokePagesArgs(['--timeout-ms', '0'])).toThrow(/Invalid --timeout-ms/);
    expect(() => parseSmokePagesArgs(['--timeout-ms', 'abc'])).toThrow(/Invalid --timeout-ms/);
    expect(() => parseSmokePagesArgs(['--site-dir'])).toThrow(/Missing value/);
    expect(() => parseSmokePagesArgs(['--out'])).toThrow(/Missing value/);
    expect(() => parseSmokePagesArgs(['--skip-build=maybe'])).toThrow(/Invalid --skip-build/);
    expect(() => parseSmokePagesArgs(['--unknown'])).toThrow(/Unknown argument/);
  });

  it('selectLatestStableTag picks the highest numeric stable tag and ignores pre-releases/stray tags', () => {
    expect(selectLatestStableTag(['v2.0.0', 'v10.0.0', 'v10.0.1-rc1', 'v-scratch'])).toBe('v10.0.0');
    expect(selectLatestStableTag(['v1.2.3', 'v1.10.0', 'v1.2.10'])).toBe('v1.10.0');
    expect(selectLatestStableTag(['v1.2.3-beta', 'release-v1', 'v1.2'])).toBeNull();
    expect(selectLatestStableTag([])).toBeNull();
  });

  it('createPreviewStoragePlugin rewrites both keys with the ts loader and fails closed on missing/duplicate keys', () => {
    const dir = makeTempDir();
    const validFile = join(dir, 'share.ts');
    writeFileSync(validFile, FIXTURE_SHARE_TS, 'utf8');
    const missingFile = join(dir, 'missing.ts');
    writeFileSync(missingFile, `export const STORAGE_KEY = '${STABLE_STORAGE_KEY}';\n`, 'utf8');
    const duplicateFile = join(dir, 'duplicate.ts');
    writeFileSync(
      duplicateFile,
      `export const A = '${STABLE_STORAGE_KEY}';\nexport const B = '${STABLE_STORAGE_KEY}';\nexport const C = '${STABLE_LAST_PRESET_KEY}';\n`,
      'utf8',
    );

    const plugin = createPreviewStoragePlugin();
    expect(plugin.name).toBe('ec-preview-storage-namespace');
    let handler: ((args: { path: string }) => unknown) | null = null;
    plugin.setup({
      onLoad(_options: unknown, callback: (args: { path: string }) => unknown) {
        handler = callback;
      },
    } as unknown as PluginBuild);
    expect(typeof handler).toBe('function');
    const run = handler as unknown as (args: { path: string }) => { contents: string; loader: string };

    const result = run({ path: validFile });
    expect(result.loader).toBe('ts');
    expect(result.contents).toContain(PREVIEW_STORAGE_KEY);
    expect(result.contents).toContain(PREVIEW_LAST_PRESET_KEY);
    expect(result.contents).not.toContain(STABLE_STORAGE_KEY);
    expect(result.contents).not.toContain(STABLE_LAST_PRESET_KEY);

    expect(() => run({ path: missingFile })).toThrow(/exactly once/);
    expect(() => run({ path: duplicateFile })).toThrow(/exactly once/);
  });
});

describe('build-pages: injectPagesHtml contract', () => {
  const template = [
    '<!DOCTYPE html>',
    '<html lang="en">',
    '<head>',
    '  <meta charset="UTF-8" />',
    '  <title>Fixture $& $$ price</title>',
    '</head>',
    '<body>',
    '  <div id="marker">price $& and $$</div>',
    '  <script type="module" src="./dist/app.js"></script>',
    '</body>',
    '</html>',
  ].join('\n');

  it('injects build SHA and data favicon on root, without banner markers', () => {
    const out = injectPagesHtml(template, { sha: 'abc1234', preview: false });
    expect(out).toContain('<meta name="ec-build-sha" content="abc1234" />');
    expect(out).toContain('<link rel="icon" href="data:," />');
    expect(out).not.toContain(`id="${PREVIEW_BANNER_ID}"`);
    expect(out).not.toContain(`id="${PREVIEW_BANNER_STYLE_ID}"`);
    expect(out).not.toContain(PREVIEW_BANNER_TEXT);
    expect(out).not.toContain('.canvas-diff-popover{top:74px;}');
    expect(out.indexOf('<meta name="ec-build-sha"')).toBeLessThan(out.indexOf('</head>'));
    expect(out).toContain('<title>Fixture $& $$ price</title>');
    expect(out).toContain('<div id="marker">price $& and $$</div>');
    const heads = out.match(/<\/head>/gi) ?? [];
    expect(heads).toHaveLength(1);
  });

  it('injects preview banner style and banner immediately around head/body while preserving $& / $$', () => {
    const out = injectPagesHtml(template, { sha: 'Def5678', preview: true });
    expect(out).toContain('<meta name="ec-build-sha" content="Def5678" />');
    expect(out).toContain('<link rel="icon" href="data:," />');
    expect(out).toContain(`id="${PREVIEW_BANNER_STYLE_ID}"`);
    expect(out).toContain(`id="${PREVIEW_BANNER_ID}"`);
    expect(out).toContain(PREVIEW_BANNER_TEXT);
    expect(out).toContain('.canvas-diff-popover{top:74px;}');
    expect(out).toContain('#teacher-drawer:not([hidden]){top:70px;}');
    expect(out).toContain(`<div id="${PREVIEW_BANNER_ID}" role="status">${PREVIEW_BANNER_TEXT}</div>`);
    expect(out.indexOf(`id="${PREVIEW_BANNER_STYLE_ID}"`)).toBeLessThan(out.indexOf('</head>'));
    expect(out.indexOf('<body>')).toBeLessThan(out.indexOf(`id="${PREVIEW_BANNER_ID}"`));
    expect(out.indexOf(`id="${PREVIEW_BANNER_ID}"`)).toBeLessThan(out.indexOf('id="marker"'));
    expect(out).toContain('<title>Fixture $& $$ price</title>');
    expect(out).toContain('<div id="marker">price $& and $$</div>');
  });

  it('stamps commit-pinned AGPL notice slots on the real index.html template and fails closed on missing slots', () => {
    const realHtml = readFileSync(resolve('index.html'), 'utf8');
    const out = injectPagesHtml(realHtml, { sha: 'abc1234', preview: false });
    expect(out).toContain('id="agpl-source-link" href="https://github.com/Mepherotus/electron-canvas/tree/abc1234"');
    expect(out).toContain('id="agpl-license-link" href="https://github.com/Mepherotus/electron-canvas/blob/abc1234/LICENSE"');
    expect(out).toContain('<code id="agpl-build-sha">abc1234</code>');
    expect(out).toContain('<meta name="ec-build-sha" content="abc1234" />');
    expect(() => injectPagesHtml(realHtml.replace('id="agpl-build-sha"', 'id="other-build-sha"'), { sha: 'abc1234', preview: false })).toThrow(/agpl-build-sha/);
    expect(() => injectPagesHtml(realHtml.replace('id="agpl-source-link"', 'id="other-source-link"'), { sha: 'abc1234', preview: false })).toThrow(/agpl-source-link/);
    expect(() => injectPagesHtml(realHtml.replace('id="agpl-license-link"', 'id="other-license-link"'), { sha: 'abc1234', preview: false })).toThrow(/agpl-license-link/);
  });

  it('fails closed on malformed templates, invalid SHAs, and double injection', () => {
    expect(() => injectPagesHtml(template, { sha: 'not-a-sha', preview: false })).toThrow(/Invalid build SHA/);
    expect(() => injectPagesHtml(template, { sha: 'abc12', preview: false })).toThrow(/Invalid build SHA/);
    expect(() => injectPagesHtml(template, { sha: '$&12345', preview: false })).toThrow(/Invalid build SHA/);
    expect(() => injectPagesHtml(template.replace('</head>', ''), { sha: 'abc1234', preview: false })).toThrow(/<\/head>/);
    expect(() => injectPagesHtml(template.replace('</head>', '</head>\n</head>'), { sha: 'abc1234', preview: false })).toThrow(/<\/head>/);
    expect(() => injectPagesHtml(template.replace('<body>', ''), { sha: 'abc1234', preview: false })).toThrow(/<body>/);
    expect(() => injectPagesHtml(template.replace('<body>', '<body><body>'), { sha: 'abc1234', preview: false })).toThrow(/<body>/);
    expect(() =>
      injectPagesHtml(template.replace('<script type="module" src="./dist/app.js"></script>', ''), {
        sha: 'abc1234',
        preview: false,
      }),
    ).toThrow(/dist\/app\.js/);
    expect(() =>
      injectPagesHtml(
        template.replace(
          '<script type="module" src="./dist/app.js"></script>',
          '<script type="module" src="./dist/app.js"></script>\n<script type="module" src="./dist/app.js"></script>',
        ),
        { sha: 'abc1234', preview: false },
      ),
    ).toThrow(/dist\/app\.js/);
    expect(() =>
      injectPagesHtml(template.replace('<meta charset="UTF-8" />', `<meta name="${BUILD_SHA_META_NAME}" content="abc1234" />`), {
        sha: 'abc1234',
        preview: false,
      }),
    ).toThrow(/ec-build-sha/);
    expect(() =>
      injectPagesHtml(template.replace('<body>', `<body><div id="${PREVIEW_BANNER_ID}"></div>`), {
        sha: 'abc1234',
        preview: false,
      }),
    ).toThrow(/ec-preview-banner/);
    expect(() =>
      injectPagesHtml(template.replace('<body>', `<body><style id="${PREVIEW_BANNER_STYLE_ID}"></style>`), {
        sha: 'abc1234',
        preview: false,
      }),
    ).toThrow(/ec-preview-banner-style/);
    const once = injectPagesHtml(template, { sha: 'abc1234', preview: false });
    expect(() => injectPagesHtml(once, { sha: 'abc1234', preview: false })).toThrow(/ec-build-sha/);
    const previewOnce = injectPagesHtml(template, { sha: 'abc1234', preview: true });
    expect(() => injectPagesHtml(previewOnce, { sha: 'abc1234', preview: true })).toThrow(/ec-build-sha/);
  });
});

describe('build-pages: dual-channel staging in disposable git repos', () => {
  it('Case A: zero v* tags falls back to HEAD for both channels with isolated storage keys', async () => {
    const { repo, headShort } = createFixtureRepo();
    expect(resolveLatestReleaseTag(repo.root)).toBeNull();

    const result = await buildPagesSite({ root: repo.root });
    expect(result).toEqual({
      ok: true,
      outDir: '_site',
      rootSource: 'HEAD',
      rootSha: headShort,
      previewSha: headShort,
      files: [...ALLOWED_SITE_FILES].sort(),
    });
    const siteDir = join(repo.root, '_site');
    expect(verifyPagesSite(siteDir)).toEqual({
      ok: true,
      files: [...ALLOWED_SITE_FILES].sort(),
      rootSha: headShort,
      previewSha: headShort,
    });
    expect(statSync(join(siteDir, '.nojekyll')).size).toBe(0);
    expect(existsSync(join(siteDir, 'lessons'))).toBe(false);
    expect(existsSync(join(siteDir, 'dist', 'app.js.map'))).toBe(false);

    const rootHtml = readFileSync(join(siteDir, 'index.html'), 'utf8');
    const previewHtml = readFileSync(join(siteDir, 'preview', 'index.html'), 'utf8');
    expect(rootHtml).toContain(`<meta name="${BUILD_SHA_META_NAME}" content="${headShort}" />`);
    expect(rootHtml).toContain('<link rel="icon" href="data:," />');
    expect(rootHtml).not.toContain(PREVIEW_BANNER_TEXT);
    expect(rootHtml).not.toContain(`id="${PREVIEW_BANNER_ID}"`);
    expect(rootHtml).not.toContain(`id="${PREVIEW_BANNER_STYLE_ID}"`);
    expect(previewHtml).toContain(`<meta name="${BUILD_SHA_META_NAME}" content="${headShort}" />`);
    expect(previewHtml).toContain(`id="${PREVIEW_BANNER_ID}"`);
    expect(previewHtml).toContain(`id="${PREVIEW_BANNER_STYLE_ID}"`);
    expect(previewHtml).toContain(PREVIEW_BANNER_TEXT);

    const rootJs = readFileSync(join(siteDir, 'dist', 'app.js'), 'utf8');
    const previewJs = readFileSync(join(siteDir, 'preview', 'dist', 'app.js'), 'utf8');
    expect(rootJs).toContain(STABLE_STORAGE_KEY);
    expect(rootJs).toContain(STABLE_LAST_PRESET_KEY);
    expect(rootJs).not.toContain(PREVIEW_STORAGE_KEY);
    expect(rootJs).not.toContain(PREVIEW_LAST_PRESET_KEY);
    expect(previewJs).toContain(PREVIEW_STORAGE_KEY);
    expect(previewJs).toContain(PREVIEW_LAST_PRESET_KEY);
    expect(previewJs).not.toContain(STABLE_STORAGE_KEY);
    expect(previewJs).not.toContain(STABLE_LAST_PRESET_KEY);
    expect(rootJs).toContain(buildAgplBanner(headShort));
    expect(previewJs).toContain(buildAgplBanner(headShort));
    expect(rootJs).toContain('SPDX-License-Identifier: AGPL-3.0-only');
    expect(previewJs).toContain(`/tree/${headShort}`);

    await expect(buildPagesSite({ root: repo.root, outDir: '.' })).rejects.toThrow(/protected/);
    await expect(buildPagesSite({ root: repo.root, outDir: 'src' })).rejects.toThrow(/protected/);

    const outLines: string[] = [];
    const errLines: string[] = [];
    expect(await runCli(['--check'], { root: repo.root, stdout: (l) => outLines.push(l), stderr: (l) => errLines.push(l) })).toBe(0);
    expect(JSON.parse(outLines[0])).toMatchObject({ ok: true, rootSha: headShort, previewSha: headShort });
    expect(errLines).toEqual([]);

    const buildLines: string[] = [];
    const cliOut = join(repo.root, 'cli-site');
    expect(
      await runCli(['--out-dir', 'cli-site'], {
        root: repo.root,
        stdout: (l) => buildLines.push(l),
        stderr: (l) => errLines.push(l),
      }),
    ).toBe(0);
    const cliResult = JSON.parse(buildLines[0]);
    expect(cliResult).toMatchObject({ ok: true, outDir: 'cli-site', rootSource: 'HEAD', rootSha: headShort });
    expect(existsSync(join(cliOut, 'index.html'))).toBe(true);

    const wrongLines: string[] = [];
    expect(
      await runCli(['--check', '--out-dir', 'missing-site'], {
        root: repo.root,
        stdout: () => {},
        stderr: (l) => wrongLines.push(l),
      }),
    ).toBe(1);
    expect(wrongLines.join('\n')).toContain('[build:pages]');
  });

  it('Case B: latest stable tag at HEAD reuses HEAD without creating a worktree', async () => {
    const { repo, headCommit, headShort } = createFixtureRepo();
    gitIn(repo.root, 'tag', '-a', 'v2.0.0', '-m', 'v2 release');
    expect(resolveLatestReleaseTag(repo.root)).toEqual({
      tag: 'v2.0.0',
      commitSha: headCommit,
      shortSha: headShort,
    });

    let worktreeCalls = 0;
    const result = await buildPagesSite({
      root: repo.root,
      checkoutTagWorktree: () => {
        worktreeCalls++;
        throw new Error('should not create a worktree when the tag equals HEAD');
      },
    });
    expect(worktreeCalls).toBe(0);
    expect(result.rootSource).toBe('v2.0.0');
    expect(result.rootSha).toBe(headShort);
    expect(result.previewSha).toBe(headShort);
    expect(result.rootSha).toBe(result.previewSha);

    const siteDir = join(repo.root, '_site');
    const rootJs = readFileSync(join(siteDir, 'dist', 'app.js'), 'utf8');
    const previewJs = readFileSync(join(siteDir, 'preview', 'dist', 'app.js'), 'utf8');
    expect(rootJs).toContain(STABLE_STORAGE_KEY);
    expect(previewJs).toContain(PREVIEW_STORAGE_KEY);
    expect(previewJs).not.toContain(STABLE_STORAGE_KEY);
  });

  it('Case C: annotated tag behind HEAD builds tagged root in a cleaned worktree and HEAD preview', async () => {
    const { repo, headCommit: initialCommit, headShort: initialShort } = createFixtureRepo({ marker: 'release-v1' });
    gitIn(repo.root, 'tag', '-a', 'v1.0.0', '-m', 'v1 release');
    writeFileSync(join(repo.root, 'index.html'), fixtureHtml('head-v2'), 'utf8');
    gitIn(repo.root, 'add', 'index.html');
    gitIn(repo.root, 'commit', '-m', 'bump to head-v2');
    gitIn(repo.root, 'tag', '-a', 'v2.0.0-rc1', '-m', 'pre-release ignored');
    const headCommit = gitIn(repo.root, 'rev-parse', 'HEAD');
    const headShort = gitIn(repo.root, 'rev-parse', '--short=7', 'HEAD');
    expect(headCommit).not.toBe(initialCommit);
    expect(resolveLatestReleaseTag(repo.root)).toEqual({
      tag: 'v1.0.0',
      commitSha: initialCommit,
      shortSha: initialShort,
    });

    const result = await buildPagesSite({ root: repo.root });
    expect(result.rootSource).toBe('v1.0.0');
    expect(result.rootSha).toBe(initialShort);
    expect(result.previewSha).toBe(headShort);
    expect(result.rootSha).not.toBe(result.previewSha);
    expect(result.files).toEqual([...ALLOWED_SITE_FILES].sort());

    const siteDir = join(repo.root, '_site');
    const rootHtml = readFileSync(join(siteDir, 'index.html'), 'utf8');
    const previewHtml = readFileSync(join(siteDir, 'preview', 'index.html'), 'utf8');
    expect(rootHtml).toContain('release-v1');
    expect(rootHtml).not.toContain('head-v2');
    expect(rootHtml).toContain(`content="${initialShort}"`);
    expect(previewHtml).toContain('head-v2');
    expect(previewHtml).not.toContain('release-v1');
    expect(previewHtml).toContain(`content="${headShort}"`);

    const rootJs = readFileSync(join(siteDir, 'dist', 'app.js'), 'utf8');
    const previewJs = readFileSync(join(siteDir, 'preview', 'dist', 'app.js'), 'utf8');
    expect(rootJs).toContain(STABLE_STORAGE_KEY);
    expect(previewJs).toContain(PREVIEW_STORAGE_KEY);

    const worktreeLines = gitIn(repo.root, 'worktree', 'list', '--porcelain')
      .split(/\r?\n/)
      .filter((line) => line.startsWith('worktree '));
    expect(worktreeLines).toHaveLength(1);
  });
});

describe('verifyPagesSite: fail-closed rejections', () => {
  let baseRepo: TmpRepo;
  let baseSite: string;

  beforeAll(async () => {
    const created = createFixtureRepo({ register: false });
    baseRepo = created.repo;
    await buildPagesSite({ root: baseRepo.root });
    baseSite = join(baseRepo.root, '_site');
  });

  afterAll(() => {
    baseRepo?.cleanup();
  });

  const mutateSite = (mutator: (siteDir: string) => void): string => {
    const dir = makeTempDir('ec-pages-reject-');
    cpSync(baseSite, dir, { recursive: true });
    mutator(dir);
    return dir;
  };

  it('rejects extra leaked files and extra directories', () => {
    for (const rel of ['lessons/index.json', 'dist/app.js.map', '.agent/leak.txt']) {
      const dir = mutateSite((siteDir) => {
        mkdirSync(dirname(join(siteDir, rel)), { recursive: true });
        writeFileSync(join(siteDir, rel), 'leak', 'utf8');
      });
      expectVerifyFailure(dir, 'unexpected file in Pages site', rel);
    }
    const emptyDirSite = mutateSite((siteDir) => mkdirSync(join(siteDir, 'lessons'), { recursive: true }));
    expectVerifyFailure(emptyDirSite, 'unexpected directory in Pages site', 'lessons');
  });

  it('rejects missing or empty required files', () => {
    const missing = mutateSite((siteDir) => unlinkSync(join(siteDir, 'dist', 'app.js')));
    expectVerifyFailure(missing, 'missing required file', 'dist/app.js');
    const empty = mutateSite((siteDir) => writeFileSync(join(siteDir, 'preview', 'index.html'), '', 'utf8'));
    expectVerifyFailure(empty, 'site file is empty', 'preview/index.html');
  });

  it('rejects root-absolute and unresolved asset URLs', () => {
    const absoluteRoot = mutateSite((siteDir) => {
      const file = join(siteDir, 'index.html');
      writeFileSync(file, readFileSync(file, 'utf8').replace('./dist/app.js', '/dist/app.js'), 'utf8');
    });
    expectVerifyFailure(absoluteRoot, 'root-absolute URL', '/dist/app.js');
    const absoluteLessons = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'index.html');
      writeFileSync(
        file,
        readFileSync(file, 'utf8').replace('</body>', '<img src="/lessons/x.json" /></body>'),
        'utf8',
      );
    });
    expectVerifyFailure(absoluteLessons, 'root-absolute URL', '/lessons/x.json');
    const missingAsset = mutateSite((siteDir) => {
      const file = join(siteDir, 'index.html');
      writeFileSync(file, readFileSync(file, 'utf8').replace('./dist/app.js', './dist/missing.js'), 'utf8');
    });
    expectVerifyFailure(missingAsset, 'does not resolve to a site file', './dist/missing.js');
  });

  it('rejects missing ec-build-sha metadata and data favicon', () => {
    const missingSha = mutateSite((siteDir) => {
      const file = join(siteDir, 'index.html');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/\s*<meta name="ec-build-sha"[^>]*>/, ''), 'utf8');
    });
    expectVerifyFailure(missingSha, 'ec-build-sha');
    const badSha = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'index.html');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/content="[0-9a-f]{7,40}"/i, 'content="bad"'), 'utf8');
    });
    expectVerifyFailure(badSha, 'invalid ec-build-sha content');
    const missingFavicon = mutateSite((siteDir) => {
      const file = join(siteDir, 'index.html');
      writeFileSync(
        file,
        readFileSync(file, 'utf8').replace(/\s*<link rel="icon" href="data:," \/>/, ''),
        'utf8',
      );
    });
    expectVerifyFailure(missingFavicon, 'missing data favicon');
  });

  it('rejects preview banner or style leaked into root/index.html', () => {
    const leaks: Array<[string, string]> = [
      [`<div id="${PREVIEW_BANNER_ID}"></div>`, 'preview banner id leaked into root channel'],
      [`<style id="${PREVIEW_BANNER_STYLE_ID}"></style>`, 'preview banner style leaked into root channel'],
      [PREVIEW_BANNER_TEXT, 'preview banner text leaked into root channel'],
    ];
    for (const [snippet, expected] of leaks) {
      const dir = mutateSite((siteDir) => {
        const file = join(siteDir, 'index.html');
        writeFileSync(file, readFileSync(file, 'utf8').replace('</body>', `${snippet}</body>`), 'utf8');
      });
      expectVerifyFailure(dir, expected);
    }
  });

  it('rejects preview banner/style/text missing from preview/index.html', () => {
    const missingBanner = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'index.html');
      writeFileSync(
        file,
        readFileSync(file, 'utf8').replace(new RegExp(`<div id="${PREVIEW_BANNER_ID}"[^>]*>[\\s\\S]*?</div>\\s*`), ''),
        'utf8',
      );
    });
    expectVerifyFailure(missingBanner, 'missing preview banner id');
    const missingStyle = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'index.html');
      writeFileSync(
        file,
        readFileSync(file, 'utf8').replace(new RegExp(`\\s*<style id="${PREVIEW_BANNER_STYLE_ID}">[\\s\\S]*?</style>`), ''),
        'utf8',
      );
    });
    expectVerifyFailure(missingStyle, 'missing preview banner style');
    const missingText = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'index.html');
      writeFileSync(file, readFileSync(file, 'utf8').split(PREVIEW_BANNER_TEXT).join('Preview'), 'utf8');
    });
    expectVerifyFailure(missingText, 'missing preview banner text');
  });

  it('rejects missing bundle AGPL banners, wrong commit-pinned URLs, and mismatched stamped notice links', async () => {
    const noBanner = mutateSite((siteDir) => {
      const file = join(siteDir, 'dist', 'app.js');
      writeFileSync(file, readFileSync(file, 'utf8').replace('SPDX-License-Identifier: AGPL-3.0-only', 'SPDX-License-Identifier: MIT'), 'utf8');
    });
    expectVerifyFailure(noBanner, 'missing AGPL-3.0-only SPDX banner');

    const wrongTree = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'dist', 'app.js');
      writeFileSync(file, readFileSync(file, 'utf8').replace(/\/tree\/[0-9a-f]{7,40}/i, '/tree/0000000'), 'utf8');
    });
    expectVerifyFailure(wrongTree, 'missing commit-pinned /tree/', 'preview/dist/app.js');

    const created = createFixtureRepo({ marker: 'agpl-notice', notice: true });
    await buildPagesSite({ root: created.repo.root });
    const builtSite = join(created.repo.root, '_site');
    expect(verifyPagesSite(builtSite).ok).toBe(true);
    const builtRootHtml = readFileSync(join(builtSite, 'index.html'), 'utf8');
    expect(builtRootHtml).toContain(`id="agpl-source-link" href="https://github.com/Mepherotus/electron-canvas/tree/${created.headShort}"`);
    expect(builtRootHtml).toContain(`<code id="agpl-build-sha">${created.headShort}</code>`);

    const badSourceLink = makeTempDir('ec-pages-agpl-source-');
    cpSync(builtSite, badSourceLink, { recursive: true });
    const sourceFile = join(badSourceLink, 'index.html');
    writeFileSync(sourceFile, readFileSync(sourceFile, 'utf8').replace(`/tree/${created.headShort}`, '/tree/0000000'), 'utf8');
    expectVerifyFailure(badSourceLink, 'agpl-source-link', 'expected');

    const badLicenseLink = makeTempDir('ec-pages-agpl-license-');
    cpSync(builtSite, badLicenseLink, { recursive: true });
    const licenseFile = join(badLicenseLink, 'preview', 'index.html');
    writeFileSync(licenseFile, readFileSync(licenseFile, 'utf8').replace(`/blob/${created.headShort}/LICENSE`, '/blob/main/LICENSE'), 'utf8');
    expectVerifyFailure(badLicenseLink, 'agpl-license-link', 'expected');

    const badSha = makeTempDir('ec-pages-agpl-sha-');
    cpSync(builtSite, badSha, { recursive: true });
    const shaFile = join(badSha, 'index.html');
    writeFileSync(shaFile, readFileSync(shaFile, 'utf8').replace(`<code id="agpl-build-sha">${created.headShort}</code>`, '<code id="agpl-build-sha">deadbeef</code>'), 'utf8');
    expectVerifyFailure(badSha, 'agpl-build-sha', 'expected');
  });

  it('rejects stable storage keys leaking into preview/dist/app.js and missing preview keys', () => {
    const stableLeak = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'dist', 'app.js');
      writeFileSync(file, `${readFileSync(file, 'utf8')}\n;globalThis.__leak='${STABLE_STORAGE_KEY}';\n`, 'utf8');
    });
    expectVerifyFailure(stableLeak, 'stable storage key leaked into preview bundle');

    const presetLeak = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'dist', 'app.js');
      writeFileSync(file, `${readFileSync(file, 'utf8')}\n;globalThis.__leak='${STABLE_LAST_PRESET_KEY}';\n`, 'utf8');
    });
    expectVerifyFailure(presetLeak, 'stable last-preset key leaked into preview bundle');

    const missingPreviewKey = mutateSite((siteDir) => {
      const file = join(siteDir, 'preview', 'dist', 'app.js');
      writeFileSync(file, readFileSync(file, 'utf8').split(PREVIEW_STORAGE_KEY).join('ec-removed'), 'utf8');
    });
    expectVerifyFailure(missingPreviewKey, 'missing isolated preview storage key');
  });
});

interface RouteFakeOptions {
  metrics?: Record<string, unknown> | ((url: string) => Record<string, unknown>);
  readiness?: ReadinessState;
  onNavigate?: (emit: (method: string, params: Record<string, unknown>) => void) => void;
  navigateErrorText?: string;
}

function createRouteFakeTransport(options: RouteFakeOptions = {}) {
  const steps: string[] = [];
  const writtenFiles = new Map<string, Buffer>();
  const listeners: CdpEventListener[] = [];
  let currentUrl = 'about:blank';
  let nowMs = 1000;
  const defaultReadiness: ReadinessState = {
    optionCount: 12,
    selectedPreset: 'f2-field-before-flow',
    fallbackDisplay: 'none',
    appReady: true,
  };
  const defaultMetrics: Record<string, unknown> = {
    bannerPresent: false,
    bannerVisible: false,
    bannerText: '',
    bannerRect: null,
    topBarRect: { top: 0, bottom: 44, height: 44, width: 1280 },
    buildSha: 'abc1234',
    appReady: true,
    fallbackDisplay: 'none',
  };
  const emit = (method: string, params: Record<string, unknown>): void => {
    for (const listener of listeners) listener(method, params);
  };
  const session: CdpSession = {
    onEvent(listener: CdpEventListener): void {
      listeners.push(listener);
    },
    async send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
      steps.push(`CDP ${method}`);
      if (method === 'Storage.clearDataForOrigin') {
        steps.push(`CLEAR ${String(params.origin)} current=${currentUrl}`);
      } else if (method === 'Emulation.setDeviceMetricsOverride') {
        steps.push(`VIEWPORT ${String(params.width)}x${String(params.height)}`);
      } else if (method === 'Page.navigate') {
        steps.push(`NAV ${String(params.url)}`);
        if (options.navigateErrorText) return { frameId: 'F1', errorText: options.navigateErrorText };
        currentUrl = String(params.url);
        options.onNavigate?.(emit);
        return { frameId: 'F1' };
      } else if (method === 'Runtime.evaluate') {
        const expression = String(params.expression ?? '');
        if (expression.includes('bannerPresent')) {
          const value = typeof options.metrics === 'function'
            ? options.metrics(currentUrl)
            : (options.metrics ?? defaultMetrics);
          return { result: { type: 'object', value } };
        }
        return { result: { type: 'object', value: options.readiness ?? defaultReadiness } };
      }
      return {};
    },
    async close(): Promise<void> {
      steps.push('WS close');
    },
  };
  const transport: VisualCheckTransport = {
    async httpRequest(method: 'PUT' | 'GET', url: string) {
      const parsed = new URL(url);
      const label = `${method} ${parsed.pathname}${parsed.search}`;
      steps.push(`HTTP ${label}`);
      if (method === 'PUT' && parsed.pathname === '/json/new') {
        const payload = { id: 'TAB-77', webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/page/TAB-77' };
        return { status: 200, text: JSON.stringify(payload), json: payload };
      }
      return { status: 200, text: 'OK' };
    },
    async connectWebSocket(wsUrl: string): Promise<CdpSession> {
      steps.push(`WS connect ${wsUrl}`);
      return session;
    },
    async writeFile(filePath: string, data: Buffer): Promise<void> {
      const normalized = filePath.replace(/\\/g, '/');
      writtenFiles.set(normalized, data);
      steps.push(`WRITE ${normalized}`);
    },
    async sleep(ms: number): Promise<void> {
      steps.push(`SLEEP ${ms}`);
      nowMs += Math.max(ms, 100);
    },
    now(): number {
      return nowMs;
    },
  };
  return { transport, steps, writtenFiles, emit };
}

describe('smoke-pages: checkPagesRouteDom with fake CDP transport', () => {
  const goodRootMetrics = {
    bannerPresent: false,
    bannerVisible: false,
    bannerText: '',
    bannerRect: null,
    topBarRect: { top: 0, bottom: 44, height: 44, width: 1280 },
    buildSha: 'abc1234',
    appReady: true,
    fallbackDisplay: 'none',
  };
  const goodPreviewMetrics = {
    bannerPresent: true,
    bannerVisible: true,
    bannerText: ` ${PREVIEW_BANNER_TEXT} `,
    bannerRect: { top: 0, bottom: 26, height: 26, width: 1280 },
    topBarRect: { top: 26, bottom: 70, height: 44, width: 1280 },
    buildSha: 'def5678',
    appReady: true,
    fallbackDisplay: 'none',
  };

  it('verifies root geometry and step order with cleanup', async () => {
    const { transport, steps } = createRouteFakeTransport({ metrics: goodRootMetrics });
    const result = await checkPagesRouteDom(
      {
        url: 'http://127.0.0.1:4567/',
        cdp: 'http://127.0.0.1:9333',
        expectPreviewBanner: false,
        expectedSha: 'abc1234',
        timeoutMs: 5000,
      },
      transport,
    );
    expect(result).toEqual({
      ok: true,
      url: 'http://127.0.0.1:4567/',
      bannerPresent: false,
      bannerVisible: false,
      bannerText: '',
      buildSha: 'abc1234',
      topBarHeight: 44,
      bannerHeight: null,
      errors: [],
    });
    expect(steps[0]).toBe('HTTP PUT /json/new?about:blank');
    expect(steps[1]).toBe('HTTP GET /json/activate/TAB-77');
    expect(steps[2]).toBe('WS connect ws://127.0.0.1:9333/devtools/page/TAB-77');
    const clearIdx = steps.indexOf('CLEAR http://127.0.0.1:4567 current=about:blank');
    const runtimeEnableIdx = steps.indexOf('CDP Runtime.enable');
    const viewportIdx = steps.indexOf('VIEWPORT 1280x720');
    const navIdx = steps.indexOf('NAV http://127.0.0.1:4567/');
    expect(clearIdx).toBeGreaterThan(-1);
    expect(clearIdx).toBeLessThan(runtimeEnableIdx);
    expect(runtimeEnableIdx).toBeLessThan(viewportIdx);
    expect(viewportIdx).toBeLessThan(navIdx);
    expect(steps.slice(-2)).toEqual(['WS close', 'HTTP GET /json/close/TAB-77']);
  });

  it('verifies preview banner geometry and geometry above #top-bar', async () => {
    const { transport } = createRouteFakeTransport({ metrics: goodPreviewMetrics });
    const result = await checkPagesRouteDom(
      {
        url: 'http://127.0.0.1:4567/preview/',
        cdp: 'http://127.0.0.1:9333',
        expectPreviewBanner: true,
        expectedSha: 'def5678',
        timeoutMs: 5000,
      },
      transport,
    );
    expect(result.ok).toBe(true);
    expect(result.bannerPresent).toBe(true);
    expect(result.bannerVisible).toBe(true);
    expect(result.bannerText).toContain(PREVIEW_BANNER_TEXT);
    expect(result.buildSha).toBe('def5678');
    expect(result.topBarHeight).toBe(44);
    expect(result.bannerHeight).toBe(26);
    expect(result.errors).toEqual([]);
  });

  it('fails closed on wrong/missing banner, geometry drift, SHA mismatch, fallback or page errors', async () => {
    const cases: Array<{ name: string; expectPreviewBanner: boolean; metrics: Record<string, unknown>; expectedSha?: string; expectedError: string }> = [
      {
        name: 'root banner present',
        expectPreviewBanner: false,
        metrics: { ...goodRootMetrics, bannerPresent: true },
        expectedError: 'bannerPresent=true expected false',
      },
      {
        name: 'preview banner missing',
        expectPreviewBanner: true,
        metrics: { ...goodRootMetrics },
        expectedError: 'bannerPresent=false expected true',
      },
      {
        name: 'preview banner invisible',
        expectPreviewBanner: true,
        metrics: { ...goodPreviewMetrics, bannerVisible: false },
        expectedError: 'preview banner is not visible',
      },
      {
        name: 'preview banner height wrong',
        expectPreviewBanner: true,
        metrics: { ...goodPreviewMetrics, bannerRect: { top: 0, bottom: 32, height: 32, width: 1280 } },
        expectedError: 'preview banner height out of range [25,27]',
      },
      {
        name: 'preview banner overlaps top-bar',
        expectPreviewBanner: true,
        metrics: { ...goodPreviewMetrics, topBarRect: { top: 20, bottom: 64, height: 44, width: 1280 } },
        expectedError: 'preview banner overlaps #top-bar',
      },
      {
        name: 'top-bar height wrong',
        expectPreviewBanner: false,
        metrics: { ...goodRootMetrics, topBarRect: { top: 0, bottom: 40, height: 40, width: 1280 } },
        expectedError: '#top-bar height out of range [43,45]',
      },
      {
        name: 'invalid build sha',
        expectPreviewBanner: false,
        metrics: { ...goodRootMetrics, buildSha: 'nope' },
        expectedError: 'invalid ec-build-sha meta value',
      },
      {
        name: 'build sha mismatch',
        expectPreviewBanner: false,
        metrics: { ...goodRootMetrics, buildSha: 'abc1234' },
        expectedSha: 'def5678',
        expectedError: 'ec-build-sha mismatch',
      },
      {
        name: 'app not ready',
        expectPreviewBanner: false,
        metrics: { ...goodRootMetrics, appReady: false },
        expectedError: 'appReady !== true',
      },
      {
        name: 'fallback visible',
        expectPreviewBanner: false,
        metrics: { ...goodRootMetrics, fallbackDisplay: 'flex' },
        expectedError: '#webgpu-fallback display is flex',
      },
    ];
    for (const tc of cases) {
      const { transport, steps } = createRouteFakeTransport({ metrics: tc.metrics });
      const result = await checkPagesRouteDom(
        {
          url: tc.expectPreviewBanner ? 'http://127.0.0.1:4567/preview/' : 'http://127.0.0.1:4567/',
          cdp: 'http://127.0.0.1:9333',
          expectPreviewBanner: tc.expectPreviewBanner,
          expectedSha: tc.expectedSha ?? (tc.expectPreviewBanner ? 'def5678' : 'abc1234'),
          timeoutMs: 5000,
        },
        transport,
      );
      expect(result.ok, tc.name).toBe(false);
      expect(result.errors.join('\n'), tc.name).toContain(tc.expectedError);
      expect(steps.slice(-2), tc.name).toEqual(['WS close', 'HTTP GET /json/close/TAB-77']);
    }

    const { transport: errorTransport, steps: errorSteps } = createRouteFakeTransport({
      metrics: goodRootMetrics,
      onNavigate(emit) {
        emit('Runtime.consoleAPICalled', {
          type: 'error',
          args: [{ type: 'string', value: 'route boom' }],
        });
      },
    });
    const errorResult = await checkPagesRouteDom(
      {
        url: 'http://127.0.0.1:4567/',
        cdp: 'http://127.0.0.1:9333',
        expectPreviewBanner: false,
        expectedSha: 'abc1234',
        timeoutMs: 5000,
      },
      errorTransport,
    );
    expect(errorResult.ok).toBe(false);
    expect(errorResult.errors.join('\n')).toContain('[console.error] route boom');
    expect(errorSteps.slice(-2)).toEqual(['WS close', 'HTTP GET /json/close/TAB-77']);
  });

  it('rejects non-127.0.0.1 origins before touching the transport and cleans up navigate failures', async () => {
    const { transport, steps } = createRouteFakeTransport();
    await expect(
      checkPagesRouteDom(
        {
          url: 'http://localhost:4567/',
          cdp: 'http://127.0.0.1:9333',
          expectPreviewBanner: false,
          timeoutMs: 5000,
        },
        transport,
      ),
    ).rejects.toThrow(/127\.0\.0\.1/);
    expect(steps).toEqual([]);

    const failing = createRouteFakeTransport({ navigateErrorText: 'net::ERR_FAILED' });
    await expect(
      checkPagesRouteDom(
        {
          url: 'http://127.0.0.1:4567/',
          cdp: 'http://127.0.0.1:9333',
          expectPreviewBanner: false,
          timeoutMs: 5000,
        },
        failing.transport,
      ),
    ).rejects.toThrow(/Page\.navigate failed/);
    expect(failing.steps.slice(-2)).toEqual(['WS close', 'HTTP GET /json/close/TAB-77']);
  });
});

function httpGet(port: number, reqPath: string): Promise<{ status: number; headers: http.IncomingHttpHeaders; body: string }> {
  return new Promise((resolveRequest, rejectRequest) => {
    const req = http.request(
      {
        host: '127.0.0.1',
        port,
        path: reqPath,
        method: 'GET',
        agent: false,
        headers: { Connection: 'close' },
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer | string) => {
          chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
        });
        res.on('end', () => {
          resolveRequest({
            status: res.statusCode ?? 0,
            headers: res.headers,
            body: Buffer.concat(chunks).toString('utf8'),
          });
        });
      },
    );
    req.on('error', rejectRequest);
    req.end();
  });
}

describe('smoke-pages: startStaticSiteServer on 127.0.0.1:0', () => {
  it('serves the site allowlist with correct MIME/redirects/204/403/400/404 and closes cleanly', async () => {
    const siteDir = makeTempDir('ec-smoke-server-');
    writeFileSync(join(siteDir, 'index.html'), '<h1>root</h1>', 'utf8');
    mkdirSync(join(siteDir, 'dist'), { recursive: true });
    writeFileSync(join(siteDir, 'dist', 'app.js'), 'console.log("root");', 'utf8');
    mkdirSync(join(siteDir, 'preview', 'dist'), { recursive: true });
    writeFileSync(join(siteDir, 'preview', 'index.html'), '<h1>preview</h1>', 'utf8');
    writeFileSync(join(siteDir, 'preview', 'dist', 'app.js'), 'console.log("preview");', 'utf8');
    writeFileSync(join(siteDir, 'data.json'), '{"ok":true}', 'utf8');

    const server = await startStaticSiteServer(siteDir);
    try {
      expect(server.url).toMatch(/^http:\/\/127\.0\.0\.1:\d+\/$/);
      expect(server.url.endsWith('/')).toBe(true);
      expect(server.port).toBeGreaterThan(0);
      expect(server.port).not.toBe(8124);

      const root = await httpGet(server.port, '/');
      expect(root.status).toBe(200);
      expect(root.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(root.body).toBe('<h1>root</h1>');

      const rootJs = await httpGet(server.port, '/dist/app.js');
      expect(rootJs.status).toBe(200);
      expect(rootJs.headers['content-type']).toBe('application/javascript; charset=utf-8');
      expect(rootJs.body).toBe('console.log("root");');

      const preview = await httpGet(server.port, '/preview/');
      expect(preview.status).toBe(200);
      expect(preview.headers['content-type']).toBe('text/html; charset=utf-8');
      expect(preview.body).toBe('<h1>preview</h1>');

      const previewJs = await httpGet(server.port, '/preview/dist/app.js');
      expect(previewJs.status).toBe(200);
      expect(previewJs.headers['content-type']).toBe('application/javascript; charset=utf-8');
      expect(previewJs.body).toBe('console.log("preview");');

      const json = await httpGet(server.port, '/data.json');
      expect(json.status).toBe(200);
      expect(json.headers['content-type']).toBe('application/json; charset=utf-8');

      const query = await httpGet(server.port, '/?probe=1');
      expect(query.status).toBe(200);
      expect(query.body).toBe('<h1>root</h1>');

      const redirect = await httpGet(server.port, '/preview');
      expect(redirect.status).toBe(302);
      expect(redirect.headers.location).toBe('/preview/');

      const favicon = await httpGet(server.port, '/favicon.ico');
      expect(favicon.status).toBe(204);
      expect(favicon.body).toBe('');

      const rawTraversal = await httpGet(server.port, '/..%2f..%2fpackage.json');
      expect(rawTraversal.status).toBe(403);
      const encodedTraversal = await httpGet(server.port, '/%2e%2e/%2e%2e/package.json');
      expect(encodedTraversal.status).toBe(403);
      const backslash = await httpGet(server.port, '/%2e%2e%5cpackage.json');
      expect(backslash.status).toBe(403);
      const malformed = await httpGet(server.port, '/%E0%A4%A');
      expect(malformed.status).toBe(400);
      const unknown = await httpGet(server.port, '/missing.txt');
      expect(unknown.status).toBe(404);
    } finally {
      await server.close();
    }
  });
});

interface SmokeHarnessState {
  buildCalls: number;
  verifyCalls: number;
  countProfiles: string[];
  countValue: number;
  visualResult: { ok: boolean; errors: string[]; screenshots: string[] };
  domResult: { ok: boolean; errors: string[] };
  sessionError: Error | null;
}

function createSmokeHarness(): {
  deps: RunPagesSmokeDeps;
  lifecycle: string[];
  visualCalls: Array<Record<string, unknown>>;
  domCalls: Array<Record<string, unknown>>;
  state: SmokeHarnessState;
} {
  const lifecycle: string[] = [];
  const visualCalls: Array<Record<string, unknown>> = [];
  const domCalls: Array<Record<string, unknown>> = [];
  const state: SmokeHarnessState = {
    buildCalls: 0,
    verifyCalls: 0,
    countProfiles: [],
    countValue: 0,
    visualResult: { ok: true, errors: [], screenshots: [] },
    domResult: { ok: true, errors: [] },
    sessionError: null,
  };
  const deps: RunPagesSmokeDeps = {
    buildPagesSite: async (options) => {
      state.buildCalls += 1;
      lifecycle.push(`build:${options.outDir}`);
    },
    verifyPagesSite: (dir) => {
      state.verifyCalls += 1;
      lifecycle.push(`verify:${dir}`);
      return { ok: true, files: [...ALLOWED_SITE_FILES], rootSha: 'root123', previewSha: 'prev456' };
    },
    startStaticSiteServer: async (dir) => {
      lifecycle.push(`server:start:${dir}`);
      return {
        url: 'http://127.0.0.1:4567/',
        port: 4567,
        close: async () => {
          lifecycle.push('server:close');
        },
      };
    },
    withChromeSession: async <T>(
      opts: { adapter: string },
      fn: (cdpBase: string) => Promise<T>,
    ): Promise<T> => {
      lifecycle.push(`session:start:${opts.adapter}`);
      try {
        if (state.sessionError) throw state.sessionError;
        return await fn('http://127.0.0.1:9333');
      } finally {
        lifecycle.push('session:stop');
      }
    },
    runVisualCheck: async (options) => {
      lifecycle.push(`visual:${String(options.label)}:${String(options.url)}`);
      visualCalls.push(options);
      return state.visualResult;
    },
    checkPagesRouteDom: async (options) => {
      lifecycle.push(`dom:${String(options.url)}:${String(options.expectPreviewBanner)}:${String(options.expectedSha)}`);
      domCalls.push(options as Record<string, unknown>);
      return state.domResult;
    },
    countChromeProcesses: async (profile) => {
      state.countProfiles.push(profile);
      lifecycle.push(`count:${profile}`);
      return state.countValue;
    },
  };
  return { deps, lifecycle, visualCalls, domCalls, state };
}

describe('smoke-pages: runPagesSmoke and runCli with mocked session/deps', () => {
  it('builds, verifies, serves, runs both routes in one session in order, and counts zero surviving Chrome', async () => {
    const siteDir = makeTempDir('ec-smoke-run-');
    const resolvedSite = resolve(siteDir);
    const harness = createSmokeHarness();
    const result = await runPagesSmoke(
      {
        siteDir,
        out: 'artifacts/visual/pages-smoke',
        timeoutMs: 4321,
        session: 'intel',
      },
      harness.deps,
    );
    expect(result.ok).toBe(true);
    expect(result.siteDir).toBe(resolvedSite);
    expect(result.survivingChrome).toBe(0);
    expect(result.errors).toEqual([]);
    expect(result.routes).toHaveLength(2);
    expect(result.routes[0]).toMatchObject({
      route: '/',
      label: 'pages-root',
      expectPreviewBanner: false,
      expectedSha: 'root123',
      ok: true,
    });
    expect(result.routes[1]).toMatchObject({
      route: '/preview/',
      label: 'pages-preview',
      expectPreviewBanner: true,
      expectedSha: 'prev456',
      ok: true,
    });
    expect(harness.state.buildCalls).toBe(1);
    expect(harness.state.verifyCalls).toBe(1);
    expect(harness.visualCalls).toHaveLength(2);
    expect(harness.visualCalls[0]).toMatchObject({
      url: 'http://127.0.0.1:4567/',
      cdp: 'http://127.0.0.1:9333',
      outDir: 'artifacts/visual/pages-smoke',
      label: 'pages-root',
      viewports: [{ width: 1280, height: 720 }],
      timeoutMs: 4321,
      auditLayout: false,
    });
    expect(harness.visualCalls[1]).toMatchObject({
      url: 'http://127.0.0.1:4567/preview/',
      label: 'pages-preview',
    });
    expect(harness.domCalls).toEqual([
      expect.objectContaining({
        url: 'http://127.0.0.1:4567/',
        cdp: 'http://127.0.0.1:9333',
        expectPreviewBanner: false,
        expectedSha: 'root123',
        timeoutMs: 4321,
      }),
      expect.objectContaining({
        url: 'http://127.0.0.1:4567/preview/',
        expectPreviewBanner: true,
        expectedSha: 'prev456',
      }),
    ]);
    expect(harness.state.countProfiles).toEqual([profileFor('intel')]);
    expect(harness.lifecycle).toEqual([
      `build:${resolvedSite}`,
      `verify:${resolvedSite}`,
      `server:start:${resolvedSite}`,
      'session:start:intel',
      'visual:pages-root:http://127.0.0.1:4567/',
      'dom:http://127.0.0.1:4567/:false:root123',
      'visual:pages-preview:http://127.0.0.1:4567/preview/',
      'dom:http://127.0.0.1:4567/preview/:true:prev456',
      'session:stop',
      `count:${profileFor('intel')}`,
      'server:close',
    ]);
  });

  it('--skip-build skips build but still verifies and passes verified SHAs to both routes', async () => {
    const siteDir = makeTempDir('ec-smoke-skip-');
    const harness = createSmokeHarness();
    const result = await runPagesSmoke({ siteDir, skipBuild: true }, harness.deps);
    expect(result.ok).toBe(true);
    expect(harness.state.buildCalls).toBe(0);
    expect(harness.state.verifyCalls).toBe(1);
    expect(harness.domCalls).toHaveLength(2);
    expect(harness.domCalls[0]?.expectedSha).toBe('root123');
    expect(harness.domCalls[1]?.expectedSha).toBe('prev456');
    expect(harness.lifecycle).not.toContain(`build:${resolve(siteDir)}`);
    expect(harness.lifecycle).toContain(`verify:${resolve(siteDir)}`);
  });

  it('fails closed on surviving Chrome, visual failures, DOM failures, and still closes the server on session errors', async () => {
    const siteDir = makeTempDir('ec-smoke-fail-');
    const surviving = createSmokeHarness();
    surviving.state.countValue = 1;
    const survivingResult = await runPagesSmoke({ siteDir, skipBuild: true }, surviving.deps);
    expect(survivingResult.ok).toBe(false);
    expect(survivingResult.survivingChrome).toBe(1);
    expect(survivingResult.errors.join('\n')).toContain('surviving Chrome processes');
    expect(surviving.lifecycle.at(-1)).toBe('server:close');

    const domFail = createSmokeHarness();
    domFail.state.domResult = { ok: false, errors: ['[dom] bannerPresent=false expected true'] };
    const domResult = await runPagesSmoke({ siteDir, skipBuild: true }, domFail.deps);
    expect(domResult.ok).toBe(false);
    expect(domResult.routes.every((route) => route.ok === false)).toBe(true);
    expect(domResult.errors.join('\n')).toContain('[pages-root]');
    expect(domResult.errors.join('\n')).toContain('bannerPresent=false expected true');
    expect(domFail.lifecycle.at(-1)).toBe('server:close');

    const visualFail = createSmokeHarness();
    visualFail.state.visualResult = { ok: false, errors: ['[console.error] bundled error'], screenshots: [] };
    const visualResult = await runPagesSmoke({ siteDir, skipBuild: true }, visualFail.deps);
    expect(visualResult.ok).toBe(false);
    expect(visualResult.errors.join('\n')).toContain('[pages-preview]');
    expect(visualResult.errors.join('\n')).toContain('bundled error');

    const sessionFail = createSmokeHarness();
    sessionFail.state.sessionError = new Error('session boom');
    await expect(runPagesSmoke({ siteDir, skipBuild: true }, sessionFail.deps)).rejects.toThrow(/session boom/);
    expect(sessionFail.lifecycle.at(-1)).toBe('server:close');
  });

  it('runCli prints one JSON summary and exits 0 iff result.ok is true', async () => {
    const siteDir = makeTempDir('ec-smoke-cli-');
    const harness = createSmokeHarness();
    const outLines: string[] = [];
    const errLines: string[] = [];
    const code = await runSmokeCli(
      [
        '--site-dir',
        siteDir,
        '--out',
        'artifacts/visual/cli',
        '--skip-build',
        '--timeout-ms',
        '9999',
        '--session',
        'intel',
      ],
      { ...harness.deps, stdout: (line) => outLines.push(line), stderr: (line) => errLines.push(line) },
    );
    expect(code).toBe(0);
    expect(JSON.parse(outLines[0])).toMatchObject({ ok: true, survivingChrome: 0 });
    expect(errLines).toEqual([]);
    expect(harness.visualCalls[0]).toMatchObject({ outDir: 'artifacts/visual/cli', timeoutMs: 9999 });

    const failing = createSmokeHarness();
    failing.state.countValue = 2;
    const failOut: string[] = [];
    const failCode = await runSmokeCli(['--site-dir', siteDir, '--skip-build'], {
      ...failing.deps,
      stdout: (line) => failOut.push(line),
      stderr: () => {},
    });
    expect(failCode).toBe(1);
    expect(JSON.parse(failOut[0])).toMatchObject({ ok: false, survivingChrome: 2 });

    const badErr: string[] = [];
    const badCode = await runSmokeCli(['--bogus'], {
      stdout: () => {},
      stderr: (line) => badErr.push(line),
    });
    expect(badCode).toBe(1);
    expect(badErr.join('\n')).toContain('[smoke:pages]');
  });
});

type YamlValue = string | number | boolean | null | YamlValue[] | { [key: string]: YamlValue };
type YamlMapping = { [key: string]: YamlValue };

class YamlBlockParser {
  private readonly lines: string[];
  private index = 0;

  constructor(lines: string[]) {
    this.lines = lines;
  }

  private peek(): { indent: number; text: string; lineNo: number } | null {
    while (this.index < this.lines.length) {
      const raw = this.lines[this.index];
      const trimmed = raw.trim();
      if (trimmed === '' || trimmed.startsWith('#')) {
        this.index++;
        continue;
      }
      const indent = raw.length - raw.trimStart().length;
      return { indent, text: raw.slice(indent).trimEnd(), lineNo: this.index + 1 };
    }
    return null;
  }

  parseDocument(): YamlValue {
    const first = this.peek();
    if (!first) return null;
    if (first.indent !== 0) throw new Error(`Bad indentation at document root line ${first.lineNo}`);
    const value = this.parseBlock(0);
    const trailing = this.peek();
    if (trailing) throw new Error(`Unexpected content at line ${trailing.lineNo}`);
    return value;
  }

  private parseBlock(indent: number): YamlValue {
    const line = this.peek();
    if (!line) return null;
    if (line.indent < indent) return null;
    if (line.indent !== indent) {
      throw new Error(`Bad indentation at line ${line.lineNo}: expected ${indent}, got ${line.indent}`);
    }
    if (line.text === '-' || line.text.startsWith('- ')) return this.parseSequence(indent);
    return this.parseMapping(indent);
  }

  private parseSequence(indent: number): YamlValue[] {
    const out: YamlValue[] = [];
    while (true) {
      const line = this.peek();
      if (!line) break;
      if (line.indent < indent) break;
      if (line.indent > indent) {
        throw new Error(`Bad indentation at line ${line.lineNo}: unexpected indent ${line.indent}`);
      }
      if (!(line.text === '-' || line.text.startsWith('- '))) {
        throw new Error(`Mixed sequence and mapping at line ${line.lineNo}`);
      }
      const afterDash = line.text.slice(1);
      this.index++;
      if (afterDash.trim() === '' || afterDash.trimStart().startsWith('#')) {
        const next = this.peek();
        if (!next || next.indent <= indent) out.push(null);
        else out.push(this.parseBlock(next.indent));
        continue;
      }
      const leadingSpaces = afterDash.length - afterDash.trimStart().length;
      if (leadingSpaces < 1) throw new Error(`Invalid sequence entry at line ${line.lineNo}`);
      const contentIndent = indent + 1 + leadingSpaces;
      const rest = afterDash.trimStart();
      if (this.isMappingEntry(rest)) {
        out.push(this.parseMapping(contentIndent, { text: rest, lineNo: line.lineNo }));
      } else {
        out.push(this.parseScalar(rest, line.lineNo));
      }
    }
    return out;
  }

  private parseMapping(
    indent: number,
    initial?: { text: string; lineNo: number },
  ): YamlMapping {
    const obj: YamlMapping = {};
    const keys = new Set<string>();
    const addEntry = (text: string, lineNo: number): void => {
      const { key, valueRaw } = this.splitMappingEntry(text, lineNo);
      if (keys.has(key)) throw new Error(`Duplicate mapping key "${key}" at line ${lineNo}`);
      keys.add(key);
      if (valueRaw === '') {
        const next = this.peek();
        if (next && next.indent > indent) obj[key] = this.parseBlock(next.indent);
        else obj[key] = null;
      } else if (/^[|>][+-]?$/.test(valueRaw)) {
        obj[key] = this.parseBlockScalar(indent, valueRaw);
      } else {
        obj[key] = this.parseScalar(valueRaw, lineNo);
      }
    };
    if (initial) addEntry(initial.text, initial.lineNo);
    while (true) {
      const line = this.peek();
      if (!line) break;
      if (line.indent < indent) break;
      if (line.indent > indent) {
        throw new Error(`Bad indentation at line ${line.lineNo}: unexpected indent ${line.indent}`);
      }
      if (line.text === '-' || line.text.startsWith('- ')) {
        throw new Error(`Unexpected sequence at line ${line.lineNo}`);
      }
      this.index++;
      addEntry(line.text, line.lineNo);
    }
    return obj;
  }

  private parseBlockScalar(parentIndent: number, indicator: string): string {
    const collected: string[] = [];
    let blockIndent: number | null = null;
    while (this.index < this.lines.length) {
      const raw = this.lines[this.index];
      if (raw.trim() === '') {
        collected.push('');
        this.index++;
        continue;
      }
      const indent = raw.length - raw.trimStart().length;
      if (indent <= parentIndent) break;
      if (blockIndent === null) blockIndent = indent;
      if (indent < blockIndent) {
        throw new Error(`Bad indentation in block scalar at line ${this.index + 1}`);
      }
      collected.push(raw.slice(blockIndent));
      this.index++;
    }
    while (collected.length > 0 && collected[collected.length - 1] === '') collected.pop();
    let value: string;
    if (indicator.startsWith('>')) {
      value = '';
      for (const line of collected) {
        if (line === '') {
          value += '\n';
        } else {
          if (value.length > 0 && !value.endsWith('\n')) value += ' ';
          value += line;
        }
      }
    } else {
      value = collected.join('\n');
    }
    if (indicator.endsWith('-')) return value;
    return value.length > 0 ? `${value}\n` : '';
  }

  private splitMappingEntry(text: string, lineNo: number): { key: string; valueRaw: string } {
    let quote: string | null = null;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quote) {
        if (quote === "'" && ch === "'") {
          if (text[i + 1] === "'") i++;
          else quote = null;
        } else if (quote === '"') {
          if (ch === '\\') i++;
          else if (ch === '"') quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        continue;
      }
      if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]))) break;
      if (ch === ':' && (i === text.length - 1 || text[i + 1] === ' ')) {
        const key = text.slice(0, i).trim();
        if (!key) throw new Error(`Empty mapping key at line ${lineNo}`);
        const valueRaw = this.stripInlineComment(text.slice(i + 1).trim());
        return { key, valueRaw };
      }
    }
    throw new Error(`Invalid YAML mapping entry at line ${lineNo}: ${text}`);
  }

  private stripInlineComment(value: string): string {
    let quote: string | null = null;
    for (let i = 0; i < value.length; i++) {
      const ch = value[i];
      if (quote) {
        if (quote === "'" && ch === "'") {
          if (value[i + 1] === "'") i++;
          else quote = null;
        } else if (quote === '"') {
          if (ch === '\\') i++;
          else if (ch === '"') quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        continue;
      }
      if (ch === '#' && (i === 0 || /\s/.test(value[i - 1]))) return value.slice(0, i).trimEnd();
    }
    return value.trim();
  }

  private isMappingEntry(text: string): boolean {
    let quote: string | null = null;
    for (let i = 0; i < text.length; i++) {
      const ch = text[i];
      if (quote) {
        if (quote === "'" && ch === "'") {
          if (text[i + 1] === "'") i++;
          else quote = null;
        } else if (quote === '"') {
          if (ch === '\\') i++;
          else if (ch === '"') quote = null;
        }
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        continue;
      }
      if (ch === '#' && (i === 0 || /\s/.test(text[i - 1]))) break;
      if (ch === ':' && (i === text.length - 1 || text[i + 1] === ' ')) return true;
    }
    return false;
  }

  private splitInlineArray(inner: string, lineNo: number): string[] {
    const items: string[] = [];
    let current = '';
    let quote: string | null = null;
    for (let i = 0; i < inner.length; i++) {
      const ch = inner[i];
      if (quote) {
        current += ch;
        if (quote === "'" && ch === "'") {
          if (inner[i + 1] === "'") {
            current += inner[i + 1];
            i++;
          } else {
            quote = null;
          }
        } else if (quote === '"') {
          if (ch === '\\' && i + 1 < inner.length) {
            current += inner[i + 1];
            i++;
          } else if (ch === '"') {
            quote = null;
          }
        }
        continue;
      }
      if (ch === "'" || ch === '"') {
        quote = ch;
        current += ch;
        continue;
      }
      if (ch === ',') {
        items.push(current.trim());
        current = '';
        continue;
      }
      if ('[]{}'.includes(ch)) {
        throw new Error(`Unsupported flow collection in inline array at line ${lineNo}`);
      }
      current += ch;
    }
    if (quote) throw new Error(`Unterminated quote in inline array at line ${lineNo}`);
    if (current.trim() !== '') items.push(current.trim());
    else if (items.length > 0) throw new Error(`Trailing comma in inline array at line ${lineNo}`);
    return items;
  }

  private parseScalar(raw: string, lineNo: number): YamlValue {
    const value = raw.trim();
    if (value === '') return null;
    if (value.startsWith('[')) {
      if (!value.endsWith(']')) throw new Error(`Unterminated inline array at line ${lineNo}`);
      const inner = value.slice(1, -1).trim();
      if (inner === '') return [];
      return this.splitInlineArray(inner, lineNo).map((item) => this.parseScalar(item, lineNo));
    }
    if (value.startsWith('{')) throw new Error(`Flow mappings are not supported at line ${lineNo}`);
    if (value.startsWith('"')) {
      if (!value.endsWith('"') || value.length < 2) {
        throw new Error(`Invalid double-quoted scalar at line ${lineNo}`);
      }
      try {
        return JSON.parse(value) as string;
      } catch {
        throw new Error(`Invalid double-quoted scalar at line ${lineNo}`);
      }
    }
    if (value.startsWith("'")) {
      if (!value.endsWith("'") || value.length < 2) {
        throw new Error(`Invalid single-quoted scalar at line ${lineNo}`);
      }
      return value.slice(1, -1).replace(/''/g, "'");
    }
    if (value === 'true') return true;
    if (value === 'false') return false;
    if (value === 'null' || value === '~') return null;
    if (/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/.test(value)) return Number(value);
    return value;
  }
}

function parseBlockYaml(source: string): YamlValue {
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  lines.forEach((line, index) => {
    if (line.includes('\t')) throw new Error(`Tab character at line ${index + 1}`);
    const exprIndex = line.indexOf('${{');
    if (exprIndex !== -1) {
      const before = line.slice(0, exprIndex);
      if (/(^|[^$])\{/.test(before)) {
        throw new Error('Flow mapping cannot contain ${{ ... }} expression at line ' + String(index + 1));
      }
    }
  });
  return new YamlBlockParser(lines).parseDocument();
}

function asMapping(value: YamlValue | undefined, label: string): YamlMapping {
  if (value === null || value === undefined || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error(`Expected mapping for ${label}`);
  }
  return value;
}

function asArray(value: YamlValue | undefined, label: string): YamlValue[] {
  if (!Array.isArray(value)) throw new Error(`Expected sequence for ${label}`);
  return value;
}

function asString(value: YamlValue | undefined, label: string): string {
  if (typeof value !== 'string') throw new Error(`Expected string for ${label}`);
  return value;
}

describe('workflow YAML parser and CI/Pages contracts', () => {
  it('parses block mappings, sequences, inline arrays and |/>- scalars and rejects tabs, bad indent, duplicate keys and ${{ in flow mappings', () => {
    const parsed = asMapping(
      parseBlockYaml([
        'name: Deploy',
        'on:',
        '  push:',
        '    branches: [main]',
        '    tags: [\'v*\']',
        '  workflow_dispatch:',
        'if: >-',
        '  first ||',
        '   second',
        'run: |',
        '  echo hi',
        '  echo bye',
        'nested:',
        '  - name: first',
        '    value: 2',
        '  - plain',
      ].join('\n')),
      'parsed',
    );
    expect(parsed.name).toBe('Deploy');
    expect(asMapping(parsed.on, 'on')).toMatchObject({
      push: { branches: ['main'], tags: ['v*'] },
      workflow_dispatch: null,
    });
    const normalizedIf = asString(parsed.if, 'if').replace(/\s+/g, ' ').trim();
    expect(normalizedIf).toContain('first ||');
    expect(normalizedIf).toContain('second');
    expect(asString(parsed.run, 'run')).toBe('echo hi\necho bye\n');
    const nested = asArray(parsed.nested, 'nested');
    expect(nested[0]).toMatchObject({ name: 'first', value: 2 });
    expect(nested[1]).toBe('plain');

    expect(() => parseBlockYaml('a:\n\tb: 1\n')).toThrow(/Tab character/);
    expect(() => parseBlockYaml('a:\n  b: 1\n   c: 2\n')).toThrow(/Bad indentation/);
    expect(() => parseBlockYaml('a: 1\na: 2\n')).toThrow(/Duplicate mapping key/);
    expect(() =>
      parseBlockYaml('jobs:\n  build:\n    outputs: { pages_enabled: ${{ steps.x.outputs.y }} }\n'),
    ).toThrow(/Flow mapping cannot contain/);
  });

  it('validates ci.yml push branches/tags and name', () => {
    const ci = asMapping(parseBlockYaml(readFileSync(resolve('.github/workflows/ci.yml'), 'utf8')), 'ci');
    expect(ci.name).toBe('CI');
    const on = asMapping(ci.on, 'ci.on');
    const push = asMapping(on.push, 'ci.on.push');
    expect(asArray(push.branches, 'ci.on.push.branches')).toContain('main');
    expect(asArray(push.tags, 'ci.on.push.tags')).toContain('v*');
    expect('pull_request' in on).toBe(true);
  });

  it('validates ci.yml cla-check job permissions, fetch-depth, and base-branch checker execution', () => {
    const ci = asMapping(parseBlockYaml(readFileSync(resolve('.github/workflows/ci.yml'), 'utf8')), 'ci');
    const jobs = asMapping(ci.jobs, 'ci.jobs');
    const cla = asMapping(jobs['cla-check'], 'ci.jobs.cla-check');
    expect(asString(cla.if, 'cla-check.if').replace(/\s+/g, ' ').trim()).toContain("github.event_name == 'pull_request'");
    expect(asMapping(cla.permissions, 'cla-check.permissions').contents).toBe('read');
    const steps = asArray(cla.steps, 'cla-check.steps').map((step, idx) =>
      asMapping(step, `cla-check.steps[${idx}]`),
    );
    const checkout = steps.find((step) => step.uses === 'actions/checkout@v4');
    expect(checkout).toBeDefined();
    expect(asMapping(checkout?.with, 'cla-check.checkout.with')['fetch-depth']).toBe(0);
    const runStep = steps.find((step) => typeof step.run === 'string' && step.run.includes('check-cla'));
    expect(runStep).toBeDefined();
    const run = asString(runStep?.run, 'cla-check.run');
    expect(run).toContain('git cat-file -e "$BASE_SHA:scripts/check-cla.mjs" 2>/dev/null');
    expect(run).toContain('git show "$BASE_SHA:scripts/check-cla.mjs" > /tmp/check-cla-base.mjs');
    expect(run).toContain('node /tmp/check-cla-base.mjs --author "$PR_AUTHOR" --base "$BASE_SHA" --head "$HEAD_SHA"');
    expect(run).toContain('node scripts/check-cla.mjs --author "$PR_AUTHOR" --base "$BASE_SHA" --head "$HEAD_SHA"');
  });

  it('validates pages.yml triggers, guards, checks, deploy concurrency/permissions and artifact wiring', () => {
    const pages = asMapping(parseBlockYaml(readFileSync(resolve('.github/workflows/pages.yml'), 'utf8')), 'pages');
    const on = asMapping(pages.on, 'pages.on');
    const workflowRun = asMapping(on.workflow_run, 'pages.on.workflow_run');
    expect(asArray(workflowRun.workflows, 'workflows')).toContain('CI');
    expect(asArray(workflowRun.types, 'types')).toContain('completed');
    expect('branches' in workflowRun).toBe(false);
    expect('workflow_dispatch' in on).toBe(true);

    const jobs = asMapping(pages.jobs, 'pages.jobs');
    const build = asMapping(jobs.build, 'pages.jobs.build');
    expect(asMapping(build.permissions, 'build.permissions')).toEqual({
      contents: 'read',
      pages: 'read',
    });
    const normalizedIf = asString(build.if, 'build.if').replace(/\s+/g, ' ');
    expect(normalizedIf).toContain('github.event.workflow_run.head_repository.full_name == github.repository');
    expect(normalizedIf).toContain("github.event.workflow_run.event == 'push'");
    expect(normalizedIf).toContain("github.event.workflow_run.head_branch == 'main'");
    expect(normalizedIf).toContain("startsWith(github.event.workflow_run.head_branch, 'v')");

    const buildSteps = asArray(build.steps, 'build.steps').map((step, idx) =>
      asMapping(step, `build.steps[${idx}]`),
    );
    const checkout = buildSteps.find((step) => step.uses === 'actions/checkout@v4');
    expect(checkout).toBeDefined();
    expect(asMapping(checkout?.with, 'checkout.with')['fetch-depth']).toBe(0);
    expect(buildSteps.find((step) => step.id === 'check-freshness')).toBeDefined();
    const checkPages = buildSteps.find((step) => step.id === 'check-pages');
    expect(checkPages).toBeDefined();
    const checkRun = asString(checkPages?.run, 'check-pages.run');
    expect(checkRun).toContain('"200"');
    expect(checkRun).toContain('"404"');
    expect(checkRun).toContain('::notice::');
    expect(checkRun).toContain('::error::');
    expect(checkRun).toContain('exit 1');
    expect(checkRun).toMatch(/\belse\b/);
    const upload = buildSteps.find((step) => step.uses === 'actions/upload-pages-artifact@v3');
    expect(upload).toBeDefined();
    expect(asMapping(upload?.with, 'upload.with').path).toBe('_site');

    const deploy = asMapping(jobs.deploy, 'pages.jobs.deploy');
    expect(deploy.needs).toBe('build');
    expect(asMapping(deploy.concurrency, 'deploy.concurrency')).toEqual({
      group: 'pages',
      'cancel-in-progress': false,
    });
    expect(asMapping(deploy.permissions, 'deploy.permissions')).toEqual({
      pages: 'write',
      'id-token': 'write',
    });
    expect(asMapping(deploy.environment, 'deploy.environment').name).toBe('github-pages');
    const deploySteps = asArray(deploy.steps, 'deploy.steps').map((step, idx) =>
      asMapping(step, `deploy.steps[${idx}]`),
    );
    expect(deploySteps.some((step) => step.uses === 'actions/configure-pages@v5')).toBe(true);
    expect(deploySteps.some((step) => step.uses === 'actions/deploy-pages@v4')).toBe(true);
  });
});
