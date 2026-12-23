#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/build-pages.mjs — Dual-channel GitHub Pages staging and fail-closed static verification for the stable `/` release and the `/preview/` development channel.
 * @scope Owns `DEFAULT_PAGES_OUT_DIR`, `PREVIEW_BANNER_ID`, `PREVIEW_BANNER_STYLE_ID`, `PREVIEW_BANNER_TEXT`, `BUILD_SHA_META_NAME`, `STABLE_STORAGE_KEY`, `STABLE_LAST_PRESET_KEY`, `PREVIEW_STORAGE_KEY`, `PREVIEW_LAST_PRESET_KEY`, `STABLE_RELEASE_TAG_RE`, `ALLOWED_SITE_FILES`, `buildAgplBanner`, `parseBuildPagesArgs`, `createPreviewStoragePlugin`, `injectPagesHtml`, `selectLatestStableTag`, `resolveLatestReleaseTag`, `buildPagesSite`, `verifyPagesSite`, and `runCli`.
 * @anti-scope Must never deploy or publish to GitHub Pages, never enable Pages or mutate git refs or tags, never edit application source or tracked `index.html`, never emit a file outside `ALLOWED_SITE_FILES`, and never apply the preview storage plugin to the stable root `/` channel.
 * @invariants
 * - WHEN staging the Pages site, THE builder SHALL emit only `ALLOWED_SITE_FILES` (`.nojekyll`, `index.html`, `dist/app.js`, `preview/index.html`, `preview/dist/app.js`) and refuse to write into the repository root, `src/`, or the filesystem root.
 * - WHEN bundling the `/preview/` channel, THE builder SHALL replace `STABLE_STORAGE_KEY` and `STABLE_LAST_PRESET_KEY` in memory with `PREVIEW_STORAGE_KEY` and `PREVIEW_LAST_PRESET_KEY` via `createPreviewStoragePlugin()` so browser `localStorage` is isolated from the stable `/` channel.
 * - WHEN injecting channel metadata with `injectPagesHtml`, THE builder SHALL fail closed unless `sha` matches `/^[0-9a-f]{7,40}$/i` and the template contains exactly one `</head>`, one `<body>`, and one external app script tag, and SHALL use function replacers free of `$` replacement hazards.
 * - WHEN a stable `v<major>.<minor>.<patch>` release tag differs from `HEAD`, THE builder SHALL bundle the tagged commit from a detached temporary `git worktree` created with `core.hooksPath=/dev/null` and remove that worktree in `finally`.
 * - WHEN verifying a staged Pages site, THE verifier SHALL fail closed on any allowlist mismatch, empty site file, root-absolute or unresolved asset URL, missing build SHA or data favicon, preview banner leakage into root or absence from `/preview/`, stable storage keys leaking into the preview bundle, missing `SPDX-License-Identifier: AGPL-3.0-only` or commit-pinned `/tree/<sha>` Corresponding Source banner in either app bundle, or mismatched `#agpl-source-notice` stamped links/build SHA whenever the notice is present.
 * - WHEN bundling either Pages channel, THE builder SHALL prepend `buildAgplBanner(sha)` and stamp `#agpl-source-link`, `#agpl-license-link`, and `#agpl-build-sha` whenever `#agpl-source-notice` is present, failing closed if any slot is missing.
 * @see ../index.html
 * @see ../src/ui/app.ts
 * @see ./build-singlefile.mjs
 * @see ../.github/workflows/pages.yml
 */

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const THIS_FILE = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(THIS_FILE), '..');
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const AGPL_REPO_URL = 'https://github.com/Mepherotus/electron-canvas';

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

export const DEFAULT_PAGES_OUT_DIR = '_site';
export const PREVIEW_BANNER_ID = 'ec-preview-banner';
export const PREVIEW_BANNER_STYLE_ID = 'ec-preview-banner-style';
export const PREVIEW_BANNER_TEXT = 'Development build — may be unstable';
export const BUILD_SHA_META_NAME = 'ec-build-sha';
export const STABLE_STORAGE_KEY = 'electron-canvas:experiment-state:v2';
export const STABLE_LAST_PRESET_KEY = 'electron-canvas:last-preset';
export const PREVIEW_STORAGE_KEY = 'electron-canvas-preview:experiment-state:v2';
export const PREVIEW_LAST_PRESET_KEY = 'electron-canvas-preview:last-preset';
export const STABLE_RELEASE_TAG_RE = /^v(\d+)\.(\d+)\.(\d+)$/;
export const ALLOWED_SITE_FILES = Object.freeze([
  '.nojekyll',
  'index.html',
  'dist/app.js',
  'preview/index.html',
  'preview/dist/app.js',
]);

const ALLOWED_SITE_DIRS = Object.freeze(
  [...new Set(
    ALLOWED_SITE_FILES.flatMap((file) => {
      const parts = file.split('/');
      const dirs = [];
      for (let i = 1; i < parts.length; i++) dirs.push(parts.slice(0, i).join('/'));
      return dirs;
    }),
  )].sort(),
);

const BANNER_STYLE =
  '#ec-preview-banner{height:26px;line-height:26px;padding:0 12px;flex-shrink:0;background:#92400E;color:#FEF3C7;border-bottom:1px solid #F59E0B;font-size:0.78rem;font-weight:600;text-align:center;z-index:25;}'
  + '.canvas-diff-popover{top:74px;}'
  + '@media (min-width:1280px) and (max-width:1599px){#teacher-drawer:not([hidden]){top:70px;}}';

function runGit(root, args) {
  return spawnSync('git', ['--no-optional-locks', ...args], {
    cwd: root,
    encoding: 'utf8',
  });
}

function defaultResolveHeadSha(root) {
  const full = runGit(root, ['rev-parse', 'HEAD']);
  const short = runGit(root, ['rev-parse', '--short=7', 'HEAD']);
  const commitSha = String(full.stdout ?? '').trim();
  const shortSha = String(short.stdout ?? '').trim();
  if (
    full.status !== 0
    || short.status !== 0
    || !SHA_RE.test(commitSha)
    || !SHA_RE.test(shortSha)
  ) {
    throw new Error(
      `Failed to resolve git HEAD in ${root}: ${String(full.stderr || short.stderr || '').trim()}`,
    );
  }
  return { commitSha, shortSha };
}

function defaultCheckoutTagWorktree(root, commitSha) {
  if (typeof commitSha !== 'string' || !SHA_RE.test(commitSha)) {
    throw new Error(`Invalid release commit SHA for temporary worktree: ${String(commitSha)}`);
  }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ec-pages-tag-'));
  const res = spawnSync(
    'git',
    ['--no-optional-locks', '-c', 'core.hooksPath=/dev/null', 'worktree', 'add', '--detach', dir, commitSha],
    { cwd: root, encoding: 'utf8' },
  );
  if (res.status !== 0) {
    fs.rmSync(dir, { recursive: true, force: true });
    throw new Error(
      `Failed to create temporary worktree for ${commitSha}: ${String(res.stderr ?? '').trim()}`,
    );
  }
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    try {
      spawnSync('git', ['--no-optional-locks', 'worktree', 'remove', '--force', dir], {
        cwd: root,
        encoding: 'utf8',
      });
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  };
  return { dir, cleanup };
}

/**
 * Parses CLI flags (`--out-dir <dir>`, `--check`).
 */
export function parseBuildPagesArgs(argv = []) {
  let outDir = DEFAULT_PAGES_OUT_DIR;
  let check = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i]);
    if (arg === '--out-dir') {
      const next = argv[i + 1];
      if (typeof next !== 'string' || next.length === 0 || next.startsWith('--')) {
        throw new Error('Missing value for --out-dir <dir>.');
      }
      outDir = next;
      i++;
    } else if (arg.startsWith('--out-dir=')) {
      const value = arg.slice('--out-dir='.length);
      if (value.length === 0) throw new Error('Missing value for --out-dir <dir>.');
      outDir = value;
    } else if (arg === '--check') {
      check = true;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return { outDir, check };
}

/**
 * Creates the esbuild plugin that rewrites the preview channel's `localStorage` namespace in memory.
 */
export function createPreviewStoragePlugin() {
  return {
    name: 'ec-preview-storage-namespace',
    setup(build) {
      build.onLoad({ filter: /[\\/]src[\\/]ui[\\/]share\.ts$/ }, (args) => {
        const source = fs.readFileSync(args.path, 'utf8');
        const countOccurrences = (haystack, needle) => haystack.split(needle).length - 1;
        const storageCount = countOccurrences(source, STABLE_STORAGE_KEY);
        const lastPresetCount = countOccurrences(source, STABLE_LAST_PRESET_KEY);
        if (storageCount !== 1 || lastPresetCount !== 1) {
          throw new Error(
            `Preview storage plugin expected ${STABLE_STORAGE_KEY} and ${STABLE_LAST_PRESET_KEY} exactly once in ${args.path} (found ${storageCount} and ${lastPresetCount}).`,
          );
        }
        const contents = source
          .split(STABLE_STORAGE_KEY)
          .join(PREVIEW_STORAGE_KEY)
          .split(STABLE_LAST_PRESET_KEY)
          .join(PREVIEW_LAST_PRESET_KEY);
        return { contents, loader: 'ts' };
      });
    },
  };
}

/**
 * Injects build metadata, data favicon, and (for `/preview/`) the development banner and overlay offsets.
 */
export function injectPagesHtml(templateHtml, { sha, preview }) {
  const html = String(templateHtml);
  if (typeof sha !== 'string' || !SHA_RE.test(sha)) {
    throw new Error(`Invalid build SHA: ${String(sha)}`);
  }
  const headMatches = html.match(/<\/head\s*>/gi);
  if (!headMatches || headMatches.length !== 1) {
    throw new Error('Expected exactly one </head> tag in HTML template.');
  }
  const bodyMatches = html.match(/<body\b[^>]*>/gi);
  if (!bodyMatches || bodyMatches.length !== 1) {
    throw new Error('Expected exactly one <body> tag in HTML template.');
  }
  const scriptMatches = html.match(
    /<script\b[^>]*\btype\s*=\s*["']module["'][^>]*\bsrc\s*=\s*["']\.\/dist\/app\.js["'][^>]*>\s*<\/script\s*>/gi,
  );
  if (!scriptMatches || scriptMatches.length !== 1) {
    throw new Error('Expected exactly one <script type="module" src="./dist/app.js"></script> tag in HTML template.');
  }
  if (/\bname\s*=\s*["']ec-build-sha["']/i.test(html)) {
    throw new Error('HTML template already contains name="ec-build-sha".');
  }
  if (/\bid\s*=\s*["']ec-preview-banner["']/i.test(html)) {
    throw new Error('HTML template already contains id="ec-preview-banner".');
  }
  if (/\bid\s*=\s*["']ec-preview-banner-style["']/i.test(html)) {
    throw new Error('HTML template already contains id="ec-preview-banner-style".');
  }

  const isPreview = preview === true;
  const metaTags = [
    `<meta name="${BUILD_SHA_META_NAME}" content="${sha}" />`,
    '<link rel="icon" href="data:," />',
  ];
  if (isPreview) {
    metaTags.push(`<style id="${PREVIEW_BANNER_STYLE_ID}">${BANNER_STYLE}</style>`);
  }
  const headInjection = metaTags.map((line) => `  ${line}`).join('\n');
  let out = html.replace(/<\/head\s*>/i, () => `${headInjection}\n</head>`);
  if (isPreview) {
    const banner = `  <div id="${PREVIEW_BANNER_ID}" role="status">${PREVIEW_BANNER_TEXT}</div>`;
    out = out.replace(/<body\b[^>]*>/i, (match) => `${match}\n${banner}`);
  }
  out = stampAgplNotice(out, sha);
  return out;
}

/**
 * Selects the highest stable `v<major>.<minor>.<patch>` tag using numeric ordering.
 */
export function selectLatestStableTag(tags) {
  const candidates = [];
  for (const raw of tags ?? []) {
    const tag = String(raw).trim();
    const m = STABLE_RELEASE_TAG_RE.exec(tag);
    if (!m) continue;
    candidates.push({ tag, parts: [Number(m[1]), Number(m[2]), Number(m[3])] });
  }
  if (candidates.length === 0) return null;
  candidates.sort(
    (a, b) => (b.parts[0] - a.parts[0])
      || (b.parts[1] - a.parts[1])
      || (b.parts[2] - a.parts[2]),
  );
  return candidates[0].tag;
}

/**
 * Resolves the latest stable release tag to its commit SHA and 7-character short SHA.
 */
export function resolveLatestReleaseTag(root) {
  const res = runGit(root, ['tag', '-l', 'v*']);
  if (res.status !== 0) {
    throw new Error(`Failed to list git tags in ${root}: ${String(res.stderr ?? '').trim()}`);
  }
  const tags = String(res.stdout ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  const tag = selectLatestStableTag(tags);
  if (tag === null) return null;

  const commit = runGit(root, ['rev-parse', '--verify', `${tag}^{commit}`]);
  const short = runGit(root, ['rev-parse', '--short=7', `${tag}^{commit}`]);
  const commitSha = String(commit.stdout ?? '').trim();
  const shortSha = String(short.stdout ?? '').trim();
  if (
    commit.status !== 0
    || short.status !== 0
    || !SHA_RE.test(commitSha)
    || !SHA_RE.test(shortSha)
  ) {
    throw new Error(
      `Failed to dereference stable release tag ${tag} in ${root}: ${String(commit.stderr || short.stderr || '').trim()}`,
    );
  }
  return { tag, commitSha, shortSha };
}

function walkSiteEntries(siteDirAbs) {
  const files = [];
  const dirs = [];
  const walk = (absDir, relDir) => {
    const entries = fs.readdirSync(absDir, { withFileTypes: true });
    for (const entry of entries) {
      const rel = relDir ? `${relDir}/${entry.name}` : entry.name;
      const abs = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        dirs.push(rel);
        walk(abs, rel);
      } else {
        files.push(rel);
      }
    }
  };
  walk(siteDirAbs, '');
  files.sort();
  dirs.sort();
  return { files, dirs };
}

function extractAttr(tag, attr) {
  const re = new RegExp(`\\b${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, 'i');
  const m = re.exec(tag);
  if (!m) return null;
  return m[1] ?? m[2] ?? m[3] ?? null;
}

function stripInlineScriptsAndStyles(html) {
  return html
    .replace(/<script\b(?![^>]*\bsrc\s*=)[^>]*>[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style\s*>/gi, '');
}

function isInsideDir(parentDir, targetAbs) {
  if (targetAbs === parentDir) return false;
  const rel = path.relative(parentDir, targetAbs);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

function verifyAgplNoticeHtml(html, sha, rel, violations) {
  if (!/\bid\s*=\s*["']agpl-source-notice["']/i.test(html)) return;
  const urls = agplNoticeUrls(sha);
  for (const [id, attr, expected] of [
    ['agpl-source-link', 'href', urls.source],
    ['agpl-license-link', 'href', urls.license],
  ]) {
    const tagRe = new RegExp(`<[a-zA-Z][^>]*\\bid\\s*=\\s*["']${id}["'][^>]*>`, 'i');
    const tag = tagRe.exec(html);
    if (!tag) {
      violations.push(`${rel}: #agpl-source-notice is missing #${id}`);
      continue;
    }
    const attrRe = new RegExp(`\\s${attr}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'=<>]+))`, 'i');
    const attrMatch = attrRe.exec(tag[0]);
    const actual = attrMatch ? (attrMatch[1] ?? attrMatch[2] ?? attrMatch[3] ?? null) : null;
    if (actual !== expected) {
      violations.push(`${rel}: #${id} ${attr} is ${String(actual)} expected ${expected}`);
    }
  }
  const shaTagRe = /<([a-zA-Z][\w-]*)\b[^>]*\bid\s*=\s*["']agpl-build-sha["'][^>]*>([\s\S]*?)<\/\1\s*>/i;
  const shaTag = shaTagRe.exec(html);
  if (!shaTag) violations.push(`${rel}: #agpl-source-notice is missing #agpl-build-sha`);
  else if (shaTag[2].trim() !== sha) violations.push(`${rel}: #agpl-build-sha is ${shaTag[2].trim()} expected ${sha}`);
}

function extractBuildSha(html) {
  const values = [];
  for (const match of html.matchAll(/<meta\b[^>]*>/gi)) {
    const tag = match[0];
    if (extractAttr(tag, 'name') === BUILD_SHA_META_NAME) {
      values.push(extractAttr(tag, 'content'));
    }
  }
  if (values.length !== 1) {
    return { ok: false, reason: `expected exactly one <meta name="${BUILD_SHA_META_NAME}"> tag, found ${values.length}` };
  }
  const value = values[0];
  if (typeof value !== 'string' || !SHA_RE.test(value)) {
    return { ok: false, reason: `invalid ${BUILD_SHA_META_NAME} content ${String(value)}` };
  }
  return { ok: true, sha: value };
}

function hasDataFavicon(html) {
  return /<link\b(?=[^>]*\brel\s*=\s*["']?icon\b)(?=[^>]*\bhref\s*=\s*["']data:,[^"']*["'])[^>]*>/i.test(html);
}

function checkAssetUrls(html, htmlRel, htmlAbs, siteDirAbs, violations) {
  const stripped = stripInlineScriptsAndStyles(html);
  const specs = [
    { tag: 'script', attr: 'src' },
    { tag: 'link', attr: 'href' },
    { tag: 'img', attr: 'src' },
    { tag: 'a', attr: 'href' },
  ];
  for (const spec of specs) {
    const tagRe = new RegExp(`<${spec.tag}\\b[^>]*>`, 'gi');
    for (const match of stripped.matchAll(tagRe)) {
      const value = extractAttr(match[0], spec.attr);
      if (value === null) continue;
      const trimmed = value.trim();
      if (trimmed.startsWith('#') || /^(?:data:|https?:\/\/|mailto:)/i.test(trimmed)) continue;
      if (trimmed.startsWith('/')) {
        violations.push(`${htmlRel}: root-absolute URL is not allowed: ${trimmed}`);
        continue;
      }
      const pathPart = trimmed.split(/[?#]/)[0];
      if (!pathPart) {
        violations.push(`${htmlRel}: empty asset URL: ${trimmed}`);
        continue;
      }
      const resolved = path.resolve(path.dirname(htmlAbs), pathPart);
      if (!isInsideDir(siteDirAbs, resolved)) {
        violations.push(`${htmlRel}: asset URL escapes the site directory: ${trimmed}`);
        continue;
      }
      if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
        violations.push(`${htmlRel}: asset URL does not resolve to a site file: ${trimmed}`);
      }
    }
  }
}

/**
 * Fail-closed static verifier for the staged `_site/` tree.
 */
export function verifyPagesSite(siteDir) {
  const siteDirAbs = path.resolve(siteDir);
  if (!fs.existsSync(siteDirAbs) || !fs.statSync(siteDirAbs).isDirectory()) {
    throw new Error(`Pages site verification failed:\n- Pages site directory not found: ${siteDirAbs}`);
  }
  const violations = [];
  const { files, dirs } = walkSiteEntries(siteDirAbs);
  const allowedFiles = new Set(ALLOWED_SITE_FILES);
  const allowedDirs = new Set(ALLOWED_SITE_DIRS);

  for (const file of ALLOWED_SITE_FILES) {
    if (!files.includes(file)) violations.push(`missing required file: ${file}`);
  }
  for (const file of files) {
    if (!allowedFiles.has(file)) violations.push(`unexpected file in Pages site: ${file}`);
    else if (file !== '.nojekyll') {
      const size = fs.statSync(path.join(siteDirAbs, file)).size;
      if (size <= 0) violations.push(`site file is empty: ${file}`);
    }
  }
  for (const dir of dirs) {
    if (!allowedDirs.has(dir)) violations.push(`unexpected directory in Pages site: ${dir}`);
  }

  const readIfExists = (rel) => {
    const abs = path.join(siteDirAbs, rel);
    return fs.existsSync(abs) && fs.statSync(abs).isFile() ? fs.readFileSync(abs, 'utf8') : null;
  };
  const rootHtml = readIfExists('index.html');
  const previewHtml = readIfExists('preview/index.html');

  let rootMeta = { ok: false, sha: null };
  let previewMeta = { ok: false, sha: null };
  if (rootHtml !== null) {
    checkAssetUrls(rootHtml, 'index.html', path.join(siteDirAbs, 'index.html'), siteDirAbs, violations);
    if (!hasDataFavicon(rootHtml)) violations.push('index.html: missing data favicon <link rel="icon" href="data:," />');
    rootMeta = extractBuildSha(rootHtml);
    if (!rootMeta.ok) violations.push(`index.html: ${rootMeta.reason}`);
    if (/\bid\s*=\s*["']ec-preview-banner["']/i.test(rootHtml)) {
      violations.push('index.html: preview banner id leaked into root channel');
    }
    if (/\bid\s*=\s*["']ec-preview-banner-style["']/i.test(rootHtml)) {
      violations.push('index.html: preview banner style leaked into root channel');
    }
    if (rootHtml.includes(PREVIEW_BANNER_TEXT)) {
      violations.push('index.html: preview banner text leaked into root channel');
    }
    if (rootMeta.ok) verifyAgplNoticeHtml(rootHtml, rootMeta.sha, 'index.html', violations);
  }
  if (previewHtml !== null) {
    checkAssetUrls(previewHtml, 'preview/index.html', path.join(siteDirAbs, 'preview/index.html'), siteDirAbs, violations);
    if (!hasDataFavicon(previewHtml)) violations.push('preview/index.html: missing data favicon <link rel="icon" href="data:," />');
    previewMeta = extractBuildSha(previewHtml);
    if (!previewMeta.ok) violations.push(`preview/index.html: ${previewMeta.reason}`);
    if (!/\bid\s*=\s*["']ec-preview-banner["']/i.test(previewHtml)) {
      violations.push('preview/index.html: missing preview banner id');
    }
    if (!/\bid\s*=\s*["']ec-preview-banner-style["']/i.test(previewHtml)) {
      violations.push('preview/index.html: missing preview banner style');
    }
    if (!previewHtml.includes(PREVIEW_BANNER_TEXT)) {
      violations.push('preview/index.html: missing preview banner text');
    }
    if (previewMeta.ok) verifyAgplNoticeHtml(previewHtml, previewMeta.sha, 'preview/index.html', violations);
  }

  const rootJs = readIfExists('dist/app.js');
  const previewJs = readIfExists('preview/dist/app.js');
  if (rootJs !== null) {
    if (!rootJs.includes('SPDX-License-Identifier: AGPL-3.0-only')) {
      violations.push('dist/app.js: missing AGPL-3.0-only SPDX banner');
    }
    if (rootMeta.ok && !rootJs.includes(`/tree/${rootMeta.sha}`)) {
      violations.push(`dist/app.js: missing commit-pinned /tree/${rootMeta.sha} Corresponding Source URL`);
    }
  }
  if (previewJs !== null) {
    if (!previewJs.includes('SPDX-License-Identifier: AGPL-3.0-only')) {
      violations.push('preview/dist/app.js: missing AGPL-3.0-only SPDX banner');
    }
    if (previewMeta.ok && !previewJs.includes(`/tree/${previewMeta.sha}`)) {
      violations.push(`preview/dist/app.js: missing commit-pinned /tree/${previewMeta.sha} Corresponding Source URL`);
    }
  }
  if (rootJs !== null && previewJs !== null && rootJs.includes(STABLE_STORAGE_KEY)) {
    if (!previewJs.includes(PREVIEW_STORAGE_KEY)) {
      violations.push('preview/dist/app.js: missing isolated preview storage key');
    }
    if (!previewJs.includes(PREVIEW_LAST_PRESET_KEY)) {
      violations.push('preview/dist/app.js: missing isolated preview last-preset key');
    }
    if (previewJs.includes(STABLE_STORAGE_KEY)) {
      violations.push('preview/dist/app.js: stable storage key leaked into preview bundle');
    }
    if (previewJs.includes(STABLE_LAST_PRESET_KEY)) {
      violations.push('preview/dist/app.js: stable last-preset key leaked into preview bundle');
    }
  }

  if (violations.length > 0) {
    throw new Error(`Pages site verification failed for ${siteDirAbs}:\n${violations.map((v) => `- ${v}`).join('\n')}`);
  }
  return {
    ok: true,
    files,
    rootSha: rootMeta.sha,
    previewSha: previewMeta.sha,
  };
}

/**
 * Stages `_site/` with the stable root `/` release and the isolated `/preview/` channel.
 */
export async function buildPagesSite(options = {}) {
  const root = options.root ? path.resolve(options.root) : REPO_ROOT;
  const outDirRaw = options.outDir ?? DEFAULT_PAGES_OUT_DIR;
  const outDirAbs = path.resolve(root, outDirRaw);
  const forbidden = new Set([
    path.resolve(root),
    path.resolve(root, 'src'),
    path.parse(path.resolve(root)).root,
  ]);
  if (forbidden.has(outDirAbs)) {
    throw new Error(`Refusing to write or delete protected Pages output directory: ${outDirAbs}`);
  }
  const entryPoint = options.entryPoint ?? 'src/ui/app.ts';
  const htmlPath = options.htmlPath ?? 'index.html';
  const buildImpl = options.esbuildBuild ?? esbuild.build;

  const head = (options.resolveHeadSha ?? defaultResolveHeadSha)(root);
  if (
    !head
    || typeof head.commitSha !== 'string'
    || typeof head.shortSha !== 'string'
    || !SHA_RE.test(head.commitSha)
    || !SHA_RE.test(head.shortSha)
  ) {
    throw new Error('resolveHeadSha must return valid commitSha and shortSha values.');
  }
  const releaseTag = (options.resolveReleaseTag ?? resolveLatestReleaseTag)(root);
  if (releaseTag !== null) {
    if (
      typeof releaseTag.tag !== 'string'
      || typeof releaseTag.commitSha !== 'string'
      || typeof releaseTag.shortSha !== 'string'
      || !SHA_RE.test(releaseTag.commitSha)
      || !SHA_RE.test(releaseTag.shortSha)
    ) {
      throw new Error('resolveReleaseTag must return { tag, commitSha, shortSha } or null.');
    }
  }

  const rootHtml = fs.readFileSync(path.resolve(root, htmlPath), 'utf8');
  const previewSha = head.shortSha;

  fs.rmSync(outDirAbs, { recursive: true, force: true });
  fs.mkdirSync(outDirAbs, { recursive: true });
  fs.writeFileSync(path.join(outDirAbs, '.nojekyll'), '');

  const previewOutfile = path.join(outDirAbs, 'preview', 'dist', 'app.js');
  fs.mkdirSync(path.dirname(previewOutfile), { recursive: true });
  await buildImpl({
    absWorkingDir: root,
    entryPoints: [entryPoint],
    bundle: true,
    format: 'esm',
    minify: true,
    target: 'es2022',
    banner: { js: buildAgplBanner(previewSha) },
    plugins: [createPreviewStoragePlugin()],
    outfile: previewOutfile,
  });
  const previewHtml = injectPagesHtml(rootHtml, { sha: previewSha, preview: true });
  fs.mkdirSync(path.join(outDirAbs, 'preview'), { recursive: true });
  fs.writeFileSync(path.join(outDirAbs, 'preview', 'index.html'), previewHtml, 'utf8');

  const writeRootChannel = async (buildDir, sha, templateHtml) => {
    const outfile = path.join(outDirAbs, 'dist', 'app.js');
    fs.mkdirSync(path.dirname(outfile), { recursive: true });
    await buildImpl({
      absWorkingDir: buildDir,
      entryPoints: [entryPoint],
      bundle: true,
      format: 'esm',
      minify: true,
      target: 'es2022',
      banner: { js: buildAgplBanner(sha) },
      outfile,
    });
    const releaseHtml = injectPagesHtml(templateHtml, { sha, preview: false });
    fs.writeFileSync(path.join(outDirAbs, 'index.html'), releaseHtml, 'utf8');
  };

  let rootSource;
  let rootSha;
  if (releaseTag === null) {
    rootSource = 'HEAD';
    rootSha = head.shortSha;
    await writeRootChannel(root, rootSha, rootHtml);
  } else if (releaseTag.commitSha === head.commitSha) {
    rootSource = releaseTag.tag;
    rootSha = head.shortSha;
    await writeRootChannel(root, rootSha, rootHtml);
  } else {
    rootSource = releaseTag.tag;
    rootSha = releaseTag.shortSha;
    const wt = (options.checkoutTagWorktree ?? defaultCheckoutTagWorktree)(root, releaseTag.commitSha);
    try {
      const tagHtml = fs.readFileSync(path.resolve(wt.dir, htmlPath), 'utf8');
      await writeRootChannel(wt.dir, rootSha, tagHtml);
    } finally {
      wt.cleanup();
    }
  }

  const verified = verifyPagesSite(outDirAbs);
  const relOut = path.relative(root, outDirAbs).split(path.sep).join('/');
  const outDirDisplay = relOut && relOut !== '..' && !relOut.startsWith('../') && !path.isAbsolute(relOut)
    ? relOut
    : outDirAbs;
  return {
    ok: true,
    outDir: outDirDisplay,
    rootSource,
    rootSha: verified.rootSha,
    previewSha: verified.previewSha,
    files: verified.files,
  };
}

/**
 * CLI entry point for `npm run build:pages`.
 */
export async function runCli(argv = process.argv.slice(2), options = {}) {
  const stdout = options.stdout ?? ((line) => console.log(line));
  const stderr = options.stderr ?? ((line) => console.error(line));
  try {
    const parsed = parseBuildPagesArgs(argv);
    const root = options.root ? path.resolve(options.root) : REPO_ROOT;
    if (parsed.check) {
      const result = verifyPagesSite(path.resolve(root, parsed.outDir));
      stdout(JSON.stringify(result));
      return 0;
    }
    const { stdout: _stdout, stderr: _stderr, ...buildOptions } = options;
    const result = await buildPagesSite({ ...buildOptions, outDir: parsed.outDir });
    stdout(JSON.stringify(result));
    return 0;
  } catch (err) {
    stderr(`[build:pages] ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(THIS_FILE);
if (isMain) {
  process.exitCode = await runCli(process.argv.slice(2));
}
