#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/build-singlefile.mjs — Zero-dependency esbuild single-file HTML collaborator bundler for offline `file://` WebGPU sharing.
 * @scope Owns `DEFAULT_SHARE_OUT_DIR`, `buildAgplBanner`, `parseBuildSingleArgs`, `escapeInlineScript`, `stampHtmlTitle`, `assertSelfContainedHtml`, `inlineAppBundle`, `buildSingleFile`, and `runCli`.
 * @anti-scope Must never emit `<script type="module">`, never leave external `<script src=...>` or `<link rel="stylesheet" href=...>` references, never pass a replacement string to `String.prototype.replace` when injecting bundled JS (which corrupts `$&` and `$$`), and never modify `index.html` or `dist/`.
 * @invariants
 * - WHEN bundling the application entry point, THE bundler SHALL compile `src/ui/app.ts` in memory via `esbuild.build` with `bundle: true`, `format: 'iife'`, `minify: true`, `target: 'es2022'`, `write: false`, and `banner: { js: buildAgplBanner(shortSha) }`, commit-pinned only for a 7–40 character hex SHA and otherwise using the repository-root Corresponding Source URL.
 * - WHEN inlining bundled JavaScript, THE bundler SHALL stamp `#agpl-source-link`, `#agpl-license-link`, and `#agpl-build-sha` whenever `#agpl-source-notice` is present (failing closed if any slot is missing), using repo-root and `/blob/main/LICENSE` fallbacks for a non-hex `shortSha`, and SHALL inject `<meta name="ec-build-sha" content="<shortSha>" />` when absent.
 * - WHEN injecting bundled JavaScript into `index.html`, THE bundler SHALL escape closing `</script` sequences via `js.replace(/<\/(script)/gi, '<\\/$1')` and replace `<script type="module" src="./dist/app.js"></script>` using a function replacer (`() => ...`) inside a plain `<script>...</script>` tag.
 * - WHEN stamping `<title>`, THE bundler SHALL append `(<phase>@<shortSha>)` when `--phase <ID>` is provided, or `(<shortSha>)` when `--phase` is omitted.
 * - IF the resulting HTML lacks the target `<script type="module" src="./dist/app.js"></script>` slot or `<title>` tag, or still contains any external `<script ... src=...>`, `<script ... type="module">`, or `<link ... rel="stylesheet" ... href=...>` tag, THEN THE bundler SHALL throw an `Error` without writing output files.
 * - WHEN writing outputs to `--out-dir <dir>` (defaulting to `EC_SHARE_OUT_DIR` or `artifacts/share`), THE bundler SHALL atomically write `electron-canvas-latest.html` and, when `--phase <ID>` is provided, `electron-canvas-<phase>-<shortSha>.html`.
 * @see ../index.html
 * @see ../src/ui/app.ts
 * @see ../docs/AGENT-COMMANDS.md
 */

import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const THIS_FILE = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(THIS_FILE), '..');
const PHASE_ID_RE = /^[A-Za-z0-9._-]+$/;
const APP_SCRIPT_RE = /<script\s+type="module"\s+src="\.\/dist\/app\.js"\s*><\/script>/gi;
const TITLE_RE = /<title>([\s\S]*?)<\/title>/i;
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const AGPL_REPO_URL = 'https://github.com/Mepherotus/electron-canvas';
export const BUILD_SHA_META_NAME = 'ec-build-sha';

export const DEFAULT_SHARE_OUT_DIR = 'artifacts/share';

/**
 * Returns the preserved AGPL-3.0-only banner for an esbuild bundle, commit-pinned when `sha` is a 7–40 character hex SHA.
 */
export function buildAgplBanner(sha) {
  const pinned = typeof sha === 'string' && SHA_RE.test(sha);
  const source = pinned ? `${AGPL_REPO_URL}/tree/${sha}` : AGPL_REPO_URL;
  const label = pinned ? `Electron Canvas (${sha})` : 'Electron Canvas';
  return `/*! ${label} | SPDX-License-Identifier: AGPL-3.0-only | Copyright (c) 2026 Electron Canvas Contributors | NO WARRANTY | Corresponding Source: ${source} */`;
}

function agplNoticeUrls(sha) {
  if (typeof sha === 'string' && SHA_RE.test(sha)) {
    return {
      source: `${AGPL_REPO_URL}/tree/${sha}`,
      license: `${AGPL_REPO_URL}/blob/${sha}/LICENSE`,
    };
  }
  return {
    source: AGPL_REPO_URL,
    license: `${AGPL_REPO_URL}/blob/main/LICENSE`,
  };
}

function replaceTagAttributeById(html, id, attr, value) {
  const tagRe = new RegExp(`<[a-zA-Z][^>]*\\bid\\s*=\\s*["']${id}["'][^>]*>`, 'i');
  const tag = tagRe.exec(html);
  if (!tag) throw new Error(`HTML template has #agpl-source-notice but is missing #${id}.`);
  const attrRe = new RegExp(`(\\s)${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, 'i');
  if (!attrRe.test(tag[0])) throw new Error(`HTML template #${id} is missing its ${attr} attribute.`);
  const updated = tag[0].replace(attrRe, (match, ws) => {
    const quote = match.includes('"') ? '"' : match.includes("'") ? "'" : '';
    return quote ? `${ws}${attr}=${quote}${value}${quote}` : `${ws}${attr}=${value}`;
  });
  return html.slice(0, tag.index) + updated + html.slice(tag.index + tag[0].length);
}

function stampAgplNotice(html, sha) {
  if (!/\bid\s*=\s*["']agpl-source-notice["']/i.test(html)) return html;
  const urls = agplNoticeUrls(sha);
  let out = replaceTagAttributeById(html, 'agpl-source-link', 'href', urls.source);
  out = replaceTagAttributeById(out, 'agpl-license-link', 'href', urls.license);
  const shaTagRe = /<([a-zA-Z][\w-]*)\b[^>]*\bid\s*=\s*["']agpl-build-sha["'][^>]*>([\s\S]*?)<\/\1\s*>/i;
  const shaTag = shaTagRe.exec(out);
  if (!shaTag) throw new Error('HTML template has #agpl-source-notice but is missing #agpl-build-sha.');
  const open = shaTag[0].slice(0, shaTag[0].indexOf('>') + 1);
  const close = shaTag[0].slice(shaTag[0].lastIndexOf('</'));
  out = out.slice(0, shaTag.index) + `${open}${sha}${close}` + out.slice(shaTag.index + shaTag[0].length);
  return out;
}

function injectBuildShaMeta(html, shortSha) {
  if (/\bname\s*=\s*["']ec-build-sha["']/i.test(html)) return html;
  const headMatches = html.match(/<\/head\s*>/gi);
  if (!headMatches || headMatches.length !== 1) {
    throw new Error('Expected exactly one </head> tag in HTML template.');
  }
  const meta = `  <meta name="${BUILD_SHA_META_NAME}" content="${shortSha}" />`;
  return html.replace(/<\/head\s*>/i, (match) => `${meta}\n${match}`);
}

function writeTextAtomic(filePath, content) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpFile = `${filePath}.tmp.${process.pid}.${randomUUID()}`;
  try {
    fs.writeFileSync(tmpFile, content, 'utf8');
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    fs.rmSync(tmpFile, { force: true });
    throw err;
  }
}

function resolveGitShortSha(cwd) {
  try {
    const res = spawnSync('git', ['--no-optional-locks', 'rev-parse', '--short=7', 'HEAD'], {
      cwd,
      encoding: 'utf8',
    });
    const trimmed = String(res.stdout ?? '').trim();
    if (res.status === 0 && /^[0-9a-f]{7,40}$/i.test(trimmed)) return trimmed;
  } catch {
    // ignore
  }
  return 'unknown';
}

/**
 * Parses CLI flags (`--phase <ID>`, `--out-dir <dir>`).
 */
export function parseBuildSingleArgs(argv = [], env = process.env) {
  let phase = null;
  let outDir = (typeof env?.EC_SHARE_OUT_DIR === 'string' && env.EC_SHARE_OUT_DIR.trim())
    ? env.EC_SHARE_OUT_DIR.trim()
    : DEFAULT_SHARE_OUT_DIR;

  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i]);
    if (arg === '--phase') {
      const next = argv[i + 1];
      if (!next || String(next).startsWith('--')) {
        throw new Error('Missing value for --phase <ID>.');
      }
      phase = String(next);
      i++;
      if (!PHASE_ID_RE.test(phase)) {
        throw new Error(`Invalid --phase identifier: ${phase}`);
      }
    } else if (arg === '--out-dir') {
      const next = argv[i + 1];
      if (!next || String(next).startsWith('--')) {
        throw new Error('Missing value for --out-dir <dir>.');
      }
      outDir = String(next);
      i++;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { phase, outDir };
}

/**
 * Escapes closing `</script` sequences inside an inline JS bundle so HTML parsing never terminates early.
 */
export function escapeInlineScript(js) {
  return String(js).replace(/<\/(script)/gi, '<\\/$1');
}

/**
 * Stamps `(<phase>@<shortSha>)` or `(<shortSha>)` onto the single `<title>` element.
 */
export function stampHtmlTitle(html, { phase = null, shortSha }) {
  if (!shortSha || typeof shortSha !== 'string') {
    throw new Error('shortSha is required to stamp <title>.');
  }
  if (!TITLE_RE.test(html)) {
    throw new Error('Could not find <title>...</title> in HTML template.');
  }
  const stamp = phase ? `(${phase}@${shortSha})` : `(${shortSha})`;
  return html.replace(TITLE_RE, (_match, inner) => `<title>${String(inner).trim()} ${stamp}</title>`);
}

/**
 * Fails closed if any external `<script src=...>`, `<script type="module">`, or `<link rel="stylesheet" href=...>` tag remains outside inline scripts.
 */
export function assertSelfContainedHtml(html) {
  const withoutPlainInlineScripts = String(html).replace(
    /<script\b(?![^>]*\b(?:src\s*=|type\s*=\s*["']?module\b))[^>]*>[\s\S]*?<\/script>/gi,
    '',
  );
  if (/<script\b[^>]*\bsrc\s*=/i.test(withoutPlainInlineScripts)) {
    throw new Error('Single-file HTML still contains an external <script src=...> reference.');
  }
  if (/<script\b[^>]*\btype\s*=\s*["']?module\b/i.test(withoutPlainInlineScripts)) {
    throw new Error('Single-file HTML still contains a <script type="module"> tag, which fails under file:// CORS.');
  }
  if (/<link\b(?=[^>]*\brel\s*=\s*["']?stylesheet\b)(?=[^>]*\bhref\s*=)[^>]*>/i.test(withoutPlainInlineScripts)) {
    throw new Error('Single-file HTML still contains an external <link rel="stylesheet" href=...> reference.');
  }
}

/**
 * Replaces `<script type="module" src="./dist/app.js"></script>` with a plain `<script>` containing escaped IIFE JS,
 * stamps `<title>`, and asserts zero external script or stylesheet references remain.
 */
export function inlineAppBundle(templateHtml, bundledJs, { phase = null, shortSha }) {
  const matches = String(templateHtml).match(APP_SCRIPT_RE);
  if (!matches || matches.length !== 1) {
    throw new Error('Expected exactly one <script type="module" src="./dist/app.js"></script> tag in HTML template.');
  }
  const escapedJs = escapeInlineScript(bundledJs);
  let stampedHtml = stampHtmlTitle(String(templateHtml), { phase, shortSha });
  stampedHtml = stampAgplNotice(stampedHtml, shortSha);
  stampedHtml = injectBuildShaMeta(stampedHtml, shortSha);
  const inlinedHtml = stampedHtml.replace(APP_SCRIPT_RE, () => `<script>\n${escapedJs}\n</script>`);
  assertSelfContainedHtml(inlinedHtml);
  return inlinedHtml;
}

/**
 * Bundles `src/ui/app.ts` in memory as an ES2022 IIFE and writes standalone single-file HTML artifacts.
 */
export async function buildSingleFile(options = {}) {
  const root = options.root ? path.resolve(options.root) : REPO_ROOT;
  const env = options.env ?? process.env;
  const phase = options.phase ?? null;
  if (phase !== null && !PHASE_ID_RE.test(phase)) {
    throw new Error(`Invalid phase identifier: ${String(phase)}`);
  }
  const outDirRaw = options.outDir
    ?? ((typeof env?.EC_SHARE_OUT_DIR === 'string' && env.EC_SHARE_OUT_DIR.trim())
      ? env.EC_SHARE_OUT_DIR.trim()
      : DEFAULT_SHARE_OUT_DIR);
  const entryPoint = options.entryPoint ?? 'src/ui/app.ts';
  const htmlTemplatePath = path.resolve(root, options.htmlPath ?? 'index.html');
  const shortSha = options.shortSha ?? resolveGitShortSha(root);
  const buildImpl = options.esbuildBuild ?? esbuild.build;

  const templateHtml = fs.readFileSync(htmlTemplatePath, 'utf8');
  const buildResult = await buildImpl({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    bundle: true,
    format: 'iife',
    minify: true,
    target: 'es2022',
    banner: { js: buildAgplBanner(shortSha) },
    write: false,
  });

  const bundledJs = buildResult.outputFiles?.[0]?.text;
  if (typeof bundledJs !== 'string' || bundledJs.length === 0) {
    throw new Error('esbuild.build produced no in-memory JS output.');
  }

  const finalHtml = inlineAppBundle(templateHtml, bundledJs, { phase, shortSha });
  const bytes = Buffer.byteLength(finalHtml, 'utf8');

  const outDirAbs = path.resolve(root, outDirRaw);
  const latestAbs = path.join(outDirAbs, 'electron-canvas-latest.html');
  writeTextAtomic(latestAbs, finalHtml);

  let phaseAbs = null;
  if (phase) {
    phaseAbs = path.join(outDirAbs, `electron-canvas-${phase}-${shortSha}.html`);
    writeTextAtomic(phaseAbs, finalHtml);
  }

  const toRelOrAbs = (targetAbs) => {
    const rel = path.relative(root, targetAbs).split(path.sep).join('/');
    return rel.startsWith('..') ? targetAbs : rel;
  };

  return {
    ok: true,
    phase,
    shortSha,
    latestPath: toRelOrAbs(latestAbs),
    phasePath: phaseAbs ? toRelOrAbs(phaseAbs) : null,
    bytes,
  };
}

/**
 * CLI entry point for `npm run build:single`.
 */
export async function runCli(argv = process.argv.slice(2), options = {}) {
  const stdout = options.stdout ?? ((line) => console.log(line));
  const stderr = options.stderr ?? ((line) => console.error(line));
  try {
    const parsed = parseBuildSingleArgs(argv, options.env ?? process.env);
    const result = await buildSingleFile({
      ...options,
      phase: parsed.phase,
      outDir: parsed.outDir,
    });
    stdout(JSON.stringify(result));
    return 0;
  } catch (err) {
    stderr(`[build:single] ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(THIS_FILE);
if (isMain) {
  process.exit(await runCli(process.argv.slice(2)));
}
