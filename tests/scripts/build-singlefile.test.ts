/**
 * @module tests/scripts/build-singlefile.test.ts — Unit tests for the single-file HTML collaborator bundler (`scripts/build-singlefile.mjs`).
 * @scope Covers `@module` EARS header compliance (`auditHeaderSource`), CLI flag parsing (`--phase`, `--out-dir`, `EC_SHARE_OUT_DIR`), ES2022 `iife` plain-`<script>` inlining, `$&`/`$$` function-replacer safety, literal `</script>` escaping, `<title>` stamping with and without `--phase`, and fail-closed rejection of remaining external `<script src=...>` or `<link rel="stylesheet" href=...>` references.
 * @anti-scope Must never overwrite repository `index.html`, `dist/`, or `artifacts/share/` during tests; all filesystem writes target disposable `os.tmpdir()` directories.
 * @invariants
 * - THE tests SHALL fail if `inlineAppBundle` corrupts `$&` or `$$` tokens, leaves an unescaped closing `</script` inside the inline script, emits `<script type="module">`, or permits external script or stylesheet tags.
 * - THE tests SHALL fail if `buildSingleFile` invokes `esbuild.build` without `format: 'iife'`, `bundle: true`, `minify: true`, `target: 'es2022'`, and `write: false`.
 * @see ../../scripts/build-singlefile.mjs
 * @see ../../scripts/audit-headers.ts
 */

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import {
  BUILD_SHA_META_NAME,
  DEFAULT_SHARE_OUT_DIR,
  assertSelfContainedHtml,
  buildAgplBanner,
  buildSingleFile,
  escapeInlineScript,
  inlineAppBundle,
  parseBuildSingleArgs,
  runCli,
  stampHtmlTitle,
} from '../../scripts/build-singlefile.mjs';

const MINIMAL_HTML = [
  '<!DOCTYPE html>',
  '<html lang="en">',
  '<head>',
  '  <meta charset="UTF-8" />',
  '  <title>Electron Canvas - Physical Semiconductor & Circuit Simulator</title>',
  '  <style>body { margin: 0; }</style>',
  '</head>',
  '<body>',
  '  <script>window.__inlineHelper = 1;</script>',
  '  <script type="module" src="./dist/app.js"></script>',
  '</body>',
  '</html>',
].join('\n');

describe('build-singlefile contract header & CLI parsing', () => {
  it('passes auditHeaderSource with zero findings', () => {
    const src = readFileSync(resolve('scripts/build-singlefile.mjs'), 'utf8');
    expect(auditHeaderSource('scripts/build-singlefile.mjs', src)).toEqual([]);
  });

  it('builds the preserved AGPL banner for hex SHAs and falls back to the repository root for non-hex SHAs', () => {
    expect(buildAgplBanner('abc1234')).toBe(
      '/*! Electron Canvas (abc1234) | SPDX-License-Identifier: AGPL-3.0-only | Copyright (c) 2026 Electron Canvas Contributors | NO WARRANTY | Corresponding Source: https://github.com/Mepherotus/electron-canvas/tree/abc1234 */',
    );
    expect(buildAgplBanner('unknown')).toBe(
      '/*! Electron Canvas | SPDX-License-Identifier: AGPL-3.0-only | Copyright (c) 2026 Electron Canvas Contributors | NO WARRANTY | Corresponding Source: https://github.com/Mepherotus/electron-canvas */',
    );
    expect(buildAgplBanner('unknown')).not.toContain('/tree/unknown');
  });

  it('parses --phase, --out-dir, and EC_SHARE_OUT_DIR defaults, and rejects invalid arguments', () => {
    expect(parseBuildSingleArgs([], {})).toEqual({
      phase: null,
      outDir: DEFAULT_SHARE_OUT_DIR,
    });
    expect(parseBuildSingleArgs([], { EC_SHARE_OUT_DIR: 'custom/out' })).toEqual({
      phase: null,
      outDir: 'custom/out',
    });
    expect(parseBuildSingleArgs(['--phase', 'TOOLS-4', '--out-dir', '/tmp/share'], { EC_SHARE_OUT_DIR: 'ignored' })).toEqual({
      phase: 'TOOLS-4',
      outDir: '/tmp/share',
    });
    expect(() => parseBuildSingleArgs(['--phase', '../bad'])).toThrow(/Invalid --phase/);
    expect(() => parseBuildSingleArgs(['--phase'])).toThrow(/Missing value/);
    expect(() => parseBuildSingleArgs(['--out-dir'])).toThrow(/Missing value/);
    expect(() => parseBuildSingleArgs(['--unknown'])).toThrow(/Unknown argument/);
  });
});

describe('HTML inlining, escaping, title stamping, and fail-closed guards', () => {
  const temps: string[] = [];
  afterEach(() => {
    while (temps.length > 0) {
      const dir = temps.pop();
      if (dir) rmSync(dir, { recursive: true, force: true });
    }
  });

  const makeTempRepo = (): string => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-build-single-'));
    temps.push(dir);
    return dir;
  };

  it('stamps (<phase>@<shortSha>) when phase is provided and (<shortSha>) when omitted', () => {
    const withPhase = stampHtmlTitle(MINIMAL_HTML, { phase: 'TOOLS-4', shortSha: '222d3cb' });
    expect(withPhase).toContain(
      '<title>Electron Canvas - Physical Semiconductor & Circuit Simulator (TOOLS-4@222d3cb)</title>',
    );

    const shaOnly = stampHtmlTitle(MINIMAL_HTML, { phase: null, shortSha: '222d3cb' });
    expect(shaOnly).toContain(
      '<title>Electron Canvas - Physical Semiconductor & Circuit Simulator (222d3cb)</title>',
    );
  });

  it('preserves $&, $$, $`, $\' and escapes literal </script> sequences inside plain <script> IIFE output', () => {
    const trickyJs = [
      '(()=>{',
      'const dollarMatch = "$&";',
      'const doubleDollar = "$$";',
      'const prefixSuffix = "$` and $\'";',
      'const closingLower = "</script>";',
      'const closingUpper = "</SCRIPT >";',
      'window.__bundleCheck = { dollarMatch, doubleDollar, prefixSuffix, closingLower, closingUpper };',
      '})();',
    ].join('');

    expect(escapeInlineScript(trickyJs)).toContain('<\\/script>');
    expect(escapeInlineScript(trickyJs)).toContain('<\\/SCRIPT >');

    const out = inlineAppBundle(MINIMAL_HTML, trickyJs, { phase: 'PHYS-1B2', shortSha: 'abcdef1' });
    expect(out).not.toContain('type="module"');
    expect(out).not.toContain('./dist/app.js');
    expect(out).toContain('const dollarMatch = "$&";');
    expect(out).toContain('const doubleDollar = "$$";');
    expect(out).toContain('const prefixSuffix = "$` and $\'";');
    expect(out).toContain('const closingLower = "<\\/script>";');
    expect(out).toContain('const closingUpper = "<\\/SCRIPT >";');

    // Only two closing </script> tags may exist in the final document: the helper script and the inlined app script.
    const closingTags = out.match(/<\/script>/gi) ?? [];
    expect(closingTags).toHaveLength(2);
  });

  it('stamps AGPL notice slots on real index.html with hex pinning, non-hex fallbacks, ec-build-sha meta, and fails closed on missing slots', () => {
    const realHtml = readFileSync(resolve('index.html'), 'utf8');
    const out = inlineAppBundle(realHtml, '(()=>{})();', { phase: null, shortSha: 'abc1234' });
    expect(out).toContain('id="agpl-source-link" href="https://github.com/Mepherotus/electron-canvas/tree/abc1234"');
    expect(out).toContain('id="agpl-license-link" href="https://github.com/Mepherotus/electron-canvas/blob/abc1234/LICENSE"');
    expect(out).toContain('<code id="agpl-build-sha">abc1234</code>');
    expect(out).toContain(`<meta name="${BUILD_SHA_META_NAME}" content="abc1234" />`);
    expect(out.indexOf(`name="${BUILD_SHA_META_NAME}"`)).toBeLessThan(out.indexOf('</head>'));

    const fallback = inlineAppBundle(realHtml, '(()=>{})();', { phase: null, shortSha: 'unknown' });
    expect(fallback).toContain('id="agpl-source-link" href="https://github.com/Mepherotus/electron-canvas"');
    expect(fallback).toContain('id="agpl-license-link" href="https://github.com/Mepherotus/electron-canvas/blob/main/LICENSE"');
    expect(fallback).toContain('<code id="agpl-build-sha">unknown</code>');
    expect(fallback).not.toContain('/tree/unknown');
    expect(fallback).toContain(`<meta name="${BUILD_SHA_META_NAME}" content="unknown" />`);

    expect(() => inlineAppBundle(realHtml.replace('id="agpl-build-sha"', 'id="other-build-sha"'), '(()=>{})();', { phase: null, shortSha: 'abc1234' })).toThrow(/agpl-build-sha/);
    expect(() => inlineAppBundle(realHtml.replace('id="agpl-source-link"', 'id="other-source-link"'), '(()=>{})();', { phase: null, shortSha: 'abc1234' })).toThrow(/agpl-source-link/);
    expect(() => inlineAppBundle(realHtml.replace('id="agpl-license-link"', 'id="other-license-link"'), '(()=>{})();', { phase: null, shortSha: 'abc1234' })).toThrow(/agpl-license-link/);
  });

  it('fails closed when external <script src=...>, <script type="module">, or <link rel="stylesheet" href=...> remains', () => {
    const withExtScript = MINIMAL_HTML.replace('</body>', '  <script src="./vendor.js"></script>\n</body>');
    expect(() => inlineAppBundle(withExtScript, '(()=>{})();', { phase: 'TOOLS-4', shortSha: '222d3cb' })).toThrow(
      /external <script src=/,
    );

    const withStylesheet = MINIMAL_HTML.replace('</head>', '  <link rel="stylesheet" href="./styles.css" />\n</head>');
    expect(() => inlineAppBundle(withStylesheet, '(()=>{})();', { phase: 'TOOLS-4', shortSha: '222d3cb' })).toThrow(
      /external <link rel="stylesheet"/,
    );

    const withExtraModule = MINIMAL_HTML.replace('</body>', '  <script type="module">console.log(1);</script>\n</body>');
    expect(() => assertSelfContainedHtml(withExtraModule.replace('<script type="module" src="./dist/app.js"></script>', '<script>1</script>'))).toThrow(
      /type="module"/,
    );

    // String literals inside an inline script mentioning <link rel="stylesheet"> or <script src=> must NOT false-positive.
    const jsMentioningTags = '(()=>{const s="<link rel=\\"stylesheet\\" href=\\"a.css\\"><script src=\\"b.js\\"></script>";console.log(s);})();';
    expect(() => inlineAppBundle(MINIMAL_HTML, jsMentioningTags, { phase: 'TOOLS-4', shortSha: '222d3cb' })).not.toThrow();
  });

  it('bundles TypeScript with esbuild iife/es2022 in memory and writes latest + phase-stamped single-file HTML', async () => {
    const repo = makeTempRepo();
    mkdirSync(join(repo, 'src', 'ui'), { recursive: true });
    writeFileSync(join(repo, 'index.html'), MINIMAL_HTML, 'utf8');
    writeFileSync(
      join(repo, 'src', 'ui', 'dep.ts'),
      'export const TOKENS = { amp: "$&", dbl: "$$", close: "</script>" };\n',
      'utf8',
    );
    writeFileSync(
      join(repo, 'src', 'ui', 'app.ts'),
      'import { TOKENS } from "./dep.js";\n(globalThis as Record<string, unknown>).APP_READY = TOKENS;\n',
      'utf8',
    );

    let capturedOptions: Record<string, unknown> | null = null;
    const realEsbuild = await import('esbuild');
    const result = await buildSingleFile({
      root: repo,
      phase: 'TOOLS-4',
      shortSha: '222d3cb',
      esbuildBuild: async (opts) => {
        capturedOptions = { ...opts };
        return realEsbuild.build(opts);
      },
    });

    expect(capturedOptions).toMatchObject({
      entryPoints: ['src/ui/app.ts'],
      bundle: true,
      format: 'iife',
      minify: true,
      target: 'es2022',
      write: false,
    });
    expect((capturedOptions as { banner?: { js?: string } } | null)?.banner?.js).toBe(buildAgplBanner('222d3cb'));
    expect(result).toMatchObject({
      ok: true,
      phase: 'TOOLS-4',
      shortSha: '222d3cb',
      latestPath: 'artifacts/share/electron-canvas-latest.html',
      phasePath: 'artifacts/share/electron-canvas-TOOLS-4-222d3cb.html',
    });
    expect(result.bytes).toBeGreaterThan(200);

    const latestFile = join(repo, result.latestPath);
    const phaseFile = join(repo, result.phasePath!);
    expect(existsSync(latestFile)).toBe(true);
    expect(existsSync(phaseFile)).toBe(true);

    const html = readFileSync(latestFile, 'utf8');
    expect(readFileSync(phaseFile, 'utf8')).toBe(html);
    expect(html).toContain('(TOOLS-4@222d3cb)</title>');
    expect(html).not.toContain('type="module"');
    expect(html).toContain('"$&"');
    expect(html).toContain('"$$"');
    expect(html).toContain('"<\\/script>"');

    // Run via runCli without --phase into a custom --out-dir and verify only latest is written.
    const outLines: string[] = [];
    const customOut = join(repo, 'dist-share');
    const code = await runCli(['--out-dir', customOut], {
      root: repo,
      shortSha: '991a7fa',
      stdout: (line) => outLines.push(line),
    });
    expect(code).toBe(0);
    const cliParsed = JSON.parse(outLines[0]);
    expect(cliParsed).toMatchObject({
      ok: true,
      phase: null,
      shortSha: '991a7fa',
      latestPath: 'dist-share/electron-canvas-latest.html',
      phasePath: null,
    });
    expect(readFileSync(join(repo, 'dist-share', 'electron-canvas-latest.html'), 'utf8')).toContain('(991a7fa)</title>');
  });
});
