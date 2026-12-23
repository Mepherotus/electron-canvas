#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/smoke-pages.mjs — Local pre-deploy Intel Chrome smoke test for the dual-channel GitHub Pages artifact (`/` and `/preview/`).
 * @scope Owns `parseSmokePagesArgs`, `startStaticSiteServer`, `checkPagesRouteDom`, `runPagesSmoke`, and `runCli`.
 * @anti-scope Must never bind a server beyond `127.0.0.1`, never use port `8124` or `scripts/serve.js`, never depend on third-party npm packages, and never leave a spawned Chrome process or static server running after a run.
 * @invariants
 * - WHEN starting the static server, THE smoke script SHALL bind strictly to `127.0.0.1` on an ephemeral port (`0`), answer `204` on `/favicon.ico`, redirect `/preview` to `/preview/`, reject raw or percent-decoded `..` traversal and backslashes with `403`, malformed escapes with `400`, and unknown files with `404`.
 * - WHEN running the route smoke, THE smoke script SHALL always call `verifyPagesSite(siteDir)` (with or without `--skip-build`) and compare both routes against the verified `rootSha` and `previewSha`.
 * - WHEN checking `/` or `/preview/`, THE smoke script SHALL assert `appReady === true`, `#webgpu-fallback` display `none`, `#top-bar` height `43..45 px`, a valid `ec-build-sha` meta value, the banner absent on `/` and visible text plus 26 px geometry above `#top-bar` on `/preview/`, and zero console/runtime/log errors.
 * - WHEN the smoke run ends, THE smoke script SHALL close the static server and Chrome session in `finally` and fail when `countChromeProcesses(profileFor(session))` is not `0`.
 * @see ./build-pages.mjs
 * @see ./cdp-visual-check.mjs
 * @see ./gpu-session.mjs
 */

import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_PAGES_OUT_DIR,
  PREVIEW_BANNER_TEXT,
  buildPagesSite,
  verifyPagesSite,
} from './build-pages.mjs';
import {
  assertLoopback127,
  createDefaultTransport,
  runVisualCheck,
  waitForAppReady,
} from './cdp-visual-check.mjs';
import { countChromeProcesses, profileFor, withChromeSession } from './gpu-session.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const DEFAULT_OUT_DIR = 'artifacts/visual/pages-smoke';
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_SESSION = 'intel';
const SESSION_ADAPTERS = new Set(['intel', 'nvidia']);
const DEFAULT_POLL_INTERVAL_MS = 50;
const SHA_RE = /^[0-9a-f]{7,40}$/i;
const TRAVERSAL_RE = /(?:^|[\\/])\.\.(?:[\\/]|$)/;
const DEFAULT_URL = 'http://127.0.0.1:8124/';
const DEFAULT_CDP = 'http://127.0.0.1:9222';
const MIME_TYPES = Object.freeze({
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
});
const DOM_MEASURE_EXPRESSION = `(() => {
  const banner = document.getElementById('ec-preview-banner');
  const bar = document.getElementById('top-bar');
  const fallback = document.getElementById('webgpu-fallback');
  const meta = document.querySelector('meta[name="ec-build-sha"]');
  const bannerStyle = banner ? window.getComputedStyle(banner) : null;
  const bannerRect = banner ? banner.getBoundingClientRect() : null;
  const topBarRect = bar ? bar.getBoundingClientRect() : null;
  return {
    bannerPresent: Boolean(banner),
    bannerVisible: Boolean(
      banner &&
      bannerRect &&
      bannerRect.width > 0 &&
      bannerRect.height > 0 &&
      bannerStyle &&
      bannerStyle.display !== 'none' &&
      bannerStyle.visibility !== 'hidden'
    ),
    bannerText: banner ? (banner.textContent || '') : '',
    bannerRect: bannerRect
      ? { top: bannerRect.top, bottom: bannerRect.bottom, height: bannerRect.height, width: bannerRect.width }
      : null,
    topBarRect: topBarRect
      ? { top: topBarRect.top, bottom: topBarRect.bottom, height: topBarRect.height, width: topBarRect.width }
      : null,
    buildSha: meta ? (meta.getAttribute('content') || '') : '',
    appReady: document.documentElement.dataset.appReady === '1',
    fallbackDisplay: fallback ? window.getComputedStyle(fallback).display : 'none',
  };
})()`;

function formatConsoleArgs(args) {
  if (!Array.isArray(args) || args.length === 0) return '';
  return args
    .map((arg) => {
      if (arg && typeof arg === 'object') {
        if (arg.value !== undefined) return String(arg.value);
        if (typeof arg.description === 'string' && arg.description.length > 0) return arg.description;
      }
      return JSON.stringify(arg);
    })
    .join(' ');
}

function sendText(res, status, text) {
  const body = Buffer.from(String(text), 'utf8');
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Content-Length': body.length,
  });
  res.end(body);
}

function isInsideSite(siteDirAbs, targetAbs) {
  if (targetAbs === siteDirAbs) return false;
  const rel = path.relative(siteDirAbs, targetAbs);
  return rel !== '' && rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/**
 * Parses CLI flags (`--site-dir`, `--out`, `--skip-build`, `--timeout-ms`, `--session`).
 */
export function parseSmokePagesArgs(argv = []) {
  const out = {
    siteDir: DEFAULT_PAGES_OUT_DIR,
    out: DEFAULT_OUT_DIR,
    skipBuild: false,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    session: DEFAULT_SESSION,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i]);
    const eqIdx = arg.indexOf('=');
    const key = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const nextValue = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${key}`);
      const value = String(argv[i + 1]);
      if (value.startsWith('--')) throw new Error(`Missing value for ${key}`);
      i += 1;
      return value;
    };
    if (key === '--site-dir') {
      const value = nextValue();
      if (!value) throw new Error('Missing value for --site-dir <dir>.');
      out.siteDir = value;
    } else if (key === '--out') {
      const value = nextValue();
      if (!value) throw new Error('Missing value for --out <dir>.');
      out.out = value;
    } else if (key === '--timeout-ms') {
      const raw = nextValue();
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --timeout-ms value: ${raw}`);
      }
      out.timeoutMs = parsed;
    } else if (key === '--session') {
      const value = nextValue();
      if (!SESSION_ADAPTERS.has(value)) {
        throw new Error(`Invalid --session value: ${value} (expected intel or nvidia)`);
      }
      out.session = value;
    } else if (key === '--skip-build') {
      if (eqIdx >= 0) {
        const value = arg.slice(eqIdx + 1);
        if (value !== 'true' && value !== 'false') {
          throw new Error(`Invalid --skip-build value: ${value}`);
        }
        out.skipBuild = value === 'true';
      } else {
        out.skipBuild = true;
      }
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  return out;
}

/**
 * Starts a throwaway static file server bound strictly to `127.0.0.1` on an ephemeral port.
 */
export async function startStaticSiteServer(siteDir) {
  const siteDirAbs = path.resolve(siteDir);
  const server = http.createServer((req, res) => {
    const rawUrl = typeof req.url === 'string' ? req.url : '/';
    const queryIdx = rawUrl.indexOf('?');
    const rawPath = queryIdx >= 0 ? rawUrl.slice(0, queryIdx) : rawUrl;
    if (rawPath.includes('\\') || TRAVERSAL_RE.test(rawPath)) {
      sendText(res, 403, 'Forbidden');
      return;
    }
    let decoded;
    try {
      decoded = decodeURIComponent(rawPath);
    } catch {
      sendText(res, 400, 'Bad Request');
      return;
    }
    if (decoded.includes('\0') || decoded.includes('\\') || TRAVERSAL_RE.test(decoded)) {
      sendText(res, 403, 'Forbidden');
      return;
    }
    if (decoded === '/favicon.ico') {
      res.writeHead(204);
      res.end();
      return;
    }
    if (decoded === '/preview') {
      res.writeHead(302, { Location: '/preview/' });
      res.end();
      return;
    }
    let rel;
    if (decoded === '/') rel = 'index.html';
    else if (decoded === '/preview/') rel = 'preview/index.html';
    else rel = decoded.replace(/^\/+/, '');
    const targetAbs = path.resolve(siteDirAbs, rel);
    if (!isInsideSite(siteDirAbs, targetAbs)) {
      sendText(res, 403, 'Forbidden');
      return;
    }
    let stat;
    try {
      stat = fs.statSync(targetAbs);
    } catch {
      sendText(res, 404, 'Not Found');
      return;
    }
    if (!stat.isFile()) {
      sendText(res, 404, 'Not Found');
      return;
    }
    const contentType = MIME_TYPES[path.extname(targetAbs).toLowerCase()];
    if (!contentType) {
      sendText(res, 404, 'Not Found');
      return;
    }
    let data;
    try {
      data = fs.readFileSync(targetAbs);
    } catch {
      sendText(res, 404, 'Not Found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Content-Length': data.length,
    });
    if (req.method === 'HEAD') res.end();
    else res.end(data);
  });

  await new Promise((resolveListen, rejectListen) => {
    const onError = (err) => rejectListen(err);
    server.once('error', onError);
    server.listen(0, '127.0.0.1', () => {
      server.removeListener('error', onError);
      resolveListen();
    });
  });
  const address = server.address();
  if (!address || typeof address === 'string' || address.address !== '127.0.0.1') {
    await new Promise((resolveClose) => server.close(() => resolveClose()));
    throw new Error(`Static site server bound to unexpected address: ${JSON.stringify(address)}`);
  }
  const port = address.port;
  let closePromise = null;
  const close = () => {
    if (!closePromise) {
      closePromise = new Promise((resolveClose, rejectClose) => {
        if (!server.listening) {
          resolveClose();
          return;
        }
        server.close((err) => {
          if (err) rejectClose(err);
          else resolveClose();
        });
        if (typeof server.closeAllConnections === 'function') server.closeAllConnections();
      });
    }
    return closePromise;
  };
  return {
    url: `http://127.0.0.1:${port}/`,
    port,
    close,
  };
}

/**
 * Validates `/` or `/preview/` DOM geometry, banner state, build SHA, and page errors over one CDP session.
 */
export async function checkPagesRouteDom(options = {}, transport = createDefaultTransport()) {
  const {
    url = DEFAULT_URL,
    cdp = DEFAULT_CDP,
    expectPreviewBanner = false,
    expectedSha = null,
    timeoutMs = DEFAULT_TIMEOUT_MS,
  } = options ?? {};
  const targetUrl = assertLoopback127(url, '--url');
  const cdpUrl = assertLoopback127(cdp, '--cdp');
  const cdpBase = cdpUrl.origin;
  const origin = targetUrl.origin;
  const effectiveTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 ? timeoutMs : DEFAULT_TIMEOUT_MS;

  const newTabRes = await transport.httpRequest('PUT', `${cdpBase}/json/new?about:blank`);
  const tabInfo = newTabRes.json ?? JSON.parse(newTabRes.text);
  const targetId = tabInfo?.id;
  const wsUrl = tabInfo?.webSocketDebuggerUrl;
  if (typeof targetId !== 'string' || !targetId || typeof wsUrl !== 'string' || !wsUrl) {
    throw new Error('Invalid /json/new response: missing id or webSocketDebuggerUrl');
  }

  let session = null;
  let metrics = null;
  const errors = [];
  const sleep = transport.sleep ?? ((ms) => new Promise((resolveSleep) => setTimeout(resolveSleep, ms)));
  const now = transport.now ?? (() => Date.now());

  try {
    assertLoopback127(wsUrl, 'webSocketDebuggerUrl', true);
    await transport.httpRequest('GET', `${cdpBase}/json/activate/${encodeURIComponent(targetId)}`);
    session = await transport.connectWebSocket(wsUrl);
    session.onEvent((method, params = {}) => {
      if (method === 'Runtime.exceptionThrown') {
        const details = params?.exceptionDetails;
        const desc = details?.exception?.description || details?.text || 'Uncaught runtime exception';
        errors.push(`[Runtime.exceptionThrown] ${String(desc).trim()}`);
      } else if (method === 'Runtime.consoleAPICalled') {
        const type = String(params?.type ?? '');
        if (type === 'error') {
          errors.push(`[console.error] ${formatConsoleArgs(params?.args)}`);
        }
      } else if (method === 'Log.entryAdded') {
        const entry = params?.entry ?? {};
        if (String(entry.level ?? '') === 'error') {
          errors.push(`[Log.error] ${String(entry.text ?? '').trim()}`);
        }
      }
    });

    await session.send('Storage.clearDataForOrigin', {
      origin,
      storageTypes: 'all',
    });
    await session.send('Runtime.enable', {});
    await session.send('Log.enable', {});
    await session.send('Page.enable', {});
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: 1280,
      height: 720,
      deviceScaleFactor: 1,
      mobile: false,
    });

    const navRes = await session.send('Page.navigate', { url: targetUrl.href });
    if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
      throw new Error(`Page.navigate failed for ${targetUrl.href}: ${navRes.errorText}`);
    }
    try {
      await waitForAppReady(session, {
        timeoutMs: effectiveTimeout,
        pollIntervalMs: DEFAULT_POLL_INTERVAL_MS,
        sleep,
        now,
      });
      const raw = await session.send('Runtime.evaluate', {
        expression: DOM_MEASURE_EXPRESSION,
        returnByValue: true,
      });
      if (raw?.exceptionDetails) {
        const details = raw.exceptionDetails;
        throw new Error(`Runtime.evaluate failed: ${details.text || details.exception?.description || 'exception'}`);
      }
      metrics = raw?.result?.value ?? null;
    } catch (err) {
      errors.push(`[dom] ${err instanceof Error ? err.message : String(err)}`);
    }
  } finally {
    if (session) {
      try {
        await session.close();
      } catch {
        // Ignore WebSocket close errors during cleanup.
      }
    }
    try {
      await transport.httpRequest('GET', `${cdpBase}/json/close/${encodeURIComponent(targetId)}`);
    } catch {
      // Ignore tab close errors during cleanup.
    }
  }

  const dom = metrics && typeof metrics === 'object' ? metrics : null;
  const bannerPresent = dom?.bannerPresent === true;
  const bannerVisible = dom?.bannerVisible === true;
  const bannerText = typeof dom?.bannerText === 'string' ? dom.bannerText : '';
  const buildSha = typeof dom?.buildSha === 'string' ? dom.buildSha : '';
  const bannerRect = dom?.bannerRect && typeof dom.bannerRect === 'object' ? dom.bannerRect : null;
  const topBarRect = dom?.topBarRect && typeof dom.topBarRect === 'object' ? dom.topBarRect : null;
  const bannerHeight = typeof bannerRect?.height === 'number' ? bannerRect.height : null;
  const topBarHeight = typeof topBarRect?.height === 'number' ? topBarRect.height : null;

  if (!dom) {
    errors.push('[dom] route DOM measurement failed');
  } else if (errors.every((entry) => !entry.startsWith('[dom]'))) {
    if (dom.appReady !== true) errors.push('[dom] appReady !== true');
    if (dom.fallbackDisplay !== 'none') {
      errors.push(`[dom] #webgpu-fallback display is ${String(dom.fallbackDisplay)}`);
    }
    if (topBarHeight === null || topBarHeight < 43 || topBarHeight > 45) {
      errors.push(`[dom] #top-bar height out of range [43,45]: ${String(topBarHeight)}`);
    }
    if (!SHA_RE.test(buildSha)) {
      errors.push(`[dom] invalid ec-build-sha meta value: ${JSON.stringify(buildSha)}`);
    }
    if (expectedSha !== null && expectedSha !== undefined && buildSha !== expectedSha) {
      errors.push(`[dom] ec-build-sha mismatch: expected ${String(expectedSha)}, got ${JSON.stringify(buildSha)}`);
    }
    if (bannerPresent !== Boolean(expectPreviewBanner)) {
      errors.push(`[dom] bannerPresent=${String(bannerPresent)} expected ${String(Boolean(expectPreviewBanner))}`);
    }
    if (expectPreviewBanner === true) {
      if (bannerVisible !== true) errors.push('[dom] preview banner is not visible');
      if (!bannerText.includes(PREVIEW_BANNER_TEXT)) {
        errors.push(`[dom] preview banner text mismatch: ${JSON.stringify(bannerText)}`);
      }
      if (bannerHeight === null || bannerHeight < 25 || bannerHeight > 27) {
        errors.push(`[dom] preview banner height out of range [25,27]: ${String(bannerHeight)}`);
      } else if (
        !topBarRect
        || typeof topBarRect.top !== 'number'
        || typeof bannerRect?.bottom !== 'number'
        || !(topBarRect.top >= bannerRect.bottom - 0.5)
      ) {
        errors.push('[dom] preview banner overlaps #top-bar');
      }
    }
  }

  return {
    ok: errors.length === 0,
    url: targetUrl.href,
    bannerPresent,
    bannerVisible,
    bannerText,
    buildSha,
    topBarHeight,
    bannerHeight,
    errors,
  };
}

/**
 * Builds/verifies `_site/`, serves it on loopback, and runs both channel smoke checks in one Chrome session.
 */
export async function runPagesSmoke(options = {}, deps = {}) {
  const siteDir = path.resolve(options.siteDir ?? DEFAULT_PAGES_OUT_DIR);
  const outDir = options.outDir ?? options.out ?? DEFAULT_OUT_DIR;
  const skipBuild = options.skipBuild === true;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const session = options.session ?? DEFAULT_SESSION;
  const build = deps.buildPagesSite ?? buildPagesSite;
  const verify = deps.verifyPagesSite ?? verifyPagesSite;
  const startServer = deps.startStaticSiteServer ?? startStaticSiteServer;
  const withSession = deps.withChromeSession ?? withChromeSession;
  const visualCheck = deps.runVisualCheck ?? runVisualCheck;
  const domCheck = deps.checkPagesRouteDom ?? checkPagesRouteDom;
  const countChrome = deps.countChromeProcesses ?? countChromeProcesses;

  const errors = [];
  const routes = [];
  let survivingChrome = null;

  if (!skipBuild) {
    await build({ outDir: siteDir });
  }
  const verified = await verify(siteDir);
  const expectedRootSha = verified?.rootSha;
  const expectedPreviewSha = verified?.previewSha;

  const server = await startServer(siteDir);
  try {
    await withSession({ adapter: session }, async (cdpBase) => {
      const routeSpecs = [
        {
          route: '/',
          label: 'pages-root',
          expectPreviewBanner: false,
          expectedSha: expectedRootSha,
        },
        {
          route: '/preview/',
          label: 'pages-preview',
          expectPreviewBanner: true,
          expectedSha: expectedPreviewSha,
        },
      ];
      for (const spec of routeSpecs) {
        const routeUrl = `${server.url}${spec.route.slice(1)}`;
        const routeErrors = [];
        let visualResult = null;
        let domResult = null;
        try {
          visualResult = await visualCheck({
            url: routeUrl,
            cdp: cdpBase,
            outDir,
            label: spec.label,
            viewports: [{ width: 1280, height: 720 }],
            timeoutMs,
            auditLayout: false,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          visualResult = { ok: false, errors: [`[visual] ${message}`] };
        }
        try {
          domResult = await domCheck({
            url: routeUrl,
            cdp: cdpBase,
            expectPreviewBanner: spec.expectPreviewBanner,
            expectedSha: spec.expectedSha,
            timeoutMs,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          domResult = { ok: false, errors: [`[dom] ${message}`] };
        }
        if (!visualResult || visualResult.ok !== true) {
          const visualErrors =
            Array.isArray(visualResult?.errors) && visualResult.errors.length > 0
              ? visualResult.errors
              : ['visual check failed'];
          for (const message of visualErrors) routeErrors.push(`[${spec.label}] ${String(message)}`);
        }
        if (!domResult || domResult.ok !== true) {
          const domErrors =
            Array.isArray(domResult?.errors) && domResult.errors.length > 0
              ? domResult.errors
              : ['DOM check failed'];
          for (const message of domErrors) routeErrors.push(`[${spec.label}] ${String(message)}`);
        }
        routes.push({
          route: spec.route,
          label: spec.label,
          expectPreviewBanner: spec.expectPreviewBanner,
          expectedSha: spec.expectedSha,
          ok: routeErrors.length === 0,
          visualCheck: visualResult,
          domCheck: domResult,
        });
        errors.push(...routeErrors);
      }
    });
    survivingChrome = await countChrome(profileFor(session));
    if (survivingChrome !== 0) {
      errors.push(`[pages-smoke] surviving Chrome processes for ${profileFor(session)}: ${String(survivingChrome)}`);
    }
  } finally {
    await server.close();
  }

  const ok = errors.length === 0
    && routes.length === 2
    && routes.every((route) => route.ok === true);
  return {
    ok,
    siteDir,
    survivingChrome,
    routes,
    errors,
  };
}

/**
 * CLI entry point for `npm run smoke:pages`.
 */
export async function runCli(argv = process.argv.slice(2), deps = {}) {
  const stdout = deps.stdout ?? ((line) => console.log(line));
  const stderr = deps.stderr ?? ((line) => console.error(line));
  try {
    const parsed = parseSmokePagesArgs(argv);
    const { stdout: _stdout, stderr: _stderr, ...smokeDeps } = deps;
    const result = await runPagesSmoke(
      {
        siteDir: parsed.siteDir,
        out: parsed.out,
        skipBuild: parsed.skipBuild,
        timeoutMs: parsed.timeoutMs,
        session: parsed.session,
      },
      smokeDeps,
    );
    stdout(JSON.stringify(result));
    return result.ok === true ? 0 : 1;
  } catch (err) {
    stderr(`[smoke:pages] ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(THIS_FILE);
if (isMain) {
  process.exitCode = await runCli(process.argv.slice(2));
}
