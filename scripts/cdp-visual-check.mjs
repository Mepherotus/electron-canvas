#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/cdp-visual-check.mjs — Reusable Chrome DevTools Protocol (CDP) visual check helper for clean-origin dual-viewport screenshot verification with on-demand Chrome session and local dev server management.
 * @scope Owns `DEFAULT_VIEWPORTS`, `DEFAULT_AUDIT_PRESETS`, `AUDIT_LAYOUT_VIEWPORTS`, `assertLoopback127`, `parseArgs`, `waitForAppReady`, `createDefaultTransport`, `startOnDemandServer`, `runVisualCheck`, and `runCli`, including the 5-viewport desktop/tablet/phone `--audit-layout` matrix, CDP touch-emulation gesture checks, and `--audit-fallback` no-WebGPU explorer verification.
 * @anti-scope Must never clear storage on `localhost` or any non-`127.0.0.1` origin, must never stop the operator's Chrome on port 9222 or a pre-existing dev server, must never add third-party npm dependencies (uses Node built-in `fetch` and `WebSocket`), and must never modify application source code.
 * @invariants
 * - WHEN `--url`, `--cdp`, or target `webSocketDebuggerUrl` does not have hostname `127.0.0.1`, THE helper SHALL refuse and throw before sending any request to that endpoint.
 * - WHEN running a visual check, THE helper SHALL open `about:blank` via `PUT /json/new?about:blank`, activate the tab via `GET /json/activate/<id>`, clear origin storage via `Storage.clearDataForOrigin` while still on `about:blank`, and only then navigate to `--url`.
 * - AFTER `Page.navigate` or `Page.reload`, THE helper SHALL poll until `#experiment-select` has options AND `document.documentElement.dataset.appReady === '1'` or `getComputedStyle(#webgpu-fallback).display` is not `none`, failing the run if the fallback overlay is shown or if `--timeout-ms` expires, and WHEN `--settle-ms` / `settleMs > 0` is given SHALL wait `settleMs` after readiness so async startup steps (such as `cellPatches` GPU sync) finish before `Page.captureScreenshot`.
 * - WHEN `--audit-layout` is enabled, THE helper SHALL audit the 5 viewports `1920x1080`, `1366x768`, `1280x720`, `1024x768`, and `390x844` across the requested `--presets` with the per-viewport check matrix (including `no-text-clipping`, `entry-banner-and-viewport-fit`, `scope-avg-select-unclipped`, `tablet-overlay-drawers`, `phone-layout-and-touch`, and `mobile-touch-gestures`), write `${outDir}/${label}-audit.json`, print `{ ok, viewports, checks }` JSON to stdout, and exit non-zero if any check fails or any console error occurs.
 * - WHEN `--audit-fallback` is enabled, THE helper SHALL inject `Navigator.prototype.gpu = undefined` before navigation, wait for `dataset.webgpuFallback === '1'` without `dataset.appReady`, verify `fallback-ready`, `fallback-pathways`, `fallback-canvas-preview`, `fallback-interaction`, and `fallback-layout-and-touch` at `1920x1080` and `390x844`, write `${outDir}/${label}-fallback-audit.json` plus PNG captures, and exit non-zero on any error or failed check.
 * - WHEN `--audit-layout` drives Check 7, THE helper SHALL read `dataset.presetHash`, fetch `/lessons/f2-field-before-flow.json`, inject `STORAGE_KEY` `v: 2` edited/outdated and `v: 1` unknown payloads from the lesson JSON page, reload `/` with `waitForAppReady` per state, measure every visible descendant `button, select` in `#top-bar` for overlap, containment, and touch sizes, and clear origin storage on `about:blank` afterward.
 * - WHEN `--audit-layout` runs at phone `390x844` or coarse-pointer `1024x768`, THE helper SHALL enable CDP touch emulation, verify every visible enabled in-viewport interactive control is at least `47.5 x 47.5 px`, verify the 5-tab `#mobile-tab-bar`, 60vh sheets, overflow menu, and Teacher sheet, and verify touch pinch-zoom plus single-touch probe drag via `Input.dispatchTouchEvent` on `f4-capacitor`.
 * - WHILE the session is active, THE helper SHALL collect `Runtime.exceptionThrown`, `console.error`, and `Log.entryAdded` (`level: 'error'`) events and exit non-zero if any occurred, while listing warnings without failing the run.
 * - WHEN the check finishes or throws after tab creation, THE helper SHALL always close the CDP session and invoke `GET /json/close/<id>` in `finally`.
 * - WHEN `createDefaultTransport(opts).connectWebSocket` opens a CDP WebSocket, THE helper SHALL retry pre-`open` handshake `error` or `close` up to `4` total attempts (`[50, 100, 200]` ms backoff, counting `error` + `close` on the same socket as 1 attempt) and SHALL perform `0` retries once `open` fires.
 * - WHEN `runCli` is invoked without `--cdp`, THE CLI SHALL launch a headless Chrome session via `withChromeSession({ adapter: parsed.session })` (default `intel`: screenshots are light work, so the RTX stays parked) and, WHEN `--url` is not explicitly given and nothing answers on `http://127.0.0.1:8124/`, SHALL spawn `node scripts/serve.js --local-only` and stop only the PID it spawned in `finally` (and on signals via the shared LIFO cleanup stack).
 * @see ../AGENTS.md
 * @see ../docs/UI-UX-SPEC.md
 * @see ./gpu-session.mjs
 * @see ./server-utils.js
 */

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { registerCleanup, withChromeSession } from './gpu-session.mjs';
import { SERVER_INFO_FILE, readServerInfo, removeServerInfo } from './server-utils.js';

export const DEFAULT_VIEWPORTS = Object.freeze([
  Object.freeze({ width: 1920, height: 1080 }),
  Object.freeze({ width: 390, height: 844 }),
]);

const DEFAULT_AUDIT_PRESET = 'f2-field-before-flow';
export const DEFAULT_AUDIT_PRESETS = Object.freeze([
  'f2-field-before-flow',
  'f4-capacitor',
  'f8-pn-diode',
  'f9-mosfet-transistor',
  'f10-rc-lowpass',
  'f11-rc-highpass',
]);
export const AUDIT_LAYOUT_VIEWPORTS = Object.freeze([
  Object.freeze({ width: 1920, height: 1080 }),
  Object.freeze({ width: 1366, height: 768 }),
  Object.freeze({ width: 1280, height: 720 }),
  Object.freeze({ width: 1024, height: 768 }),
  Object.freeze({ width: 390, height: 844 }),
]);
const AUDIT_CALLOUT_PRESETS = Object.freeze([
  'f4-capacitor',
  'f8-pn-diode',
  'f9-mosfet-transistor',
  'f10-rc-lowpass',
  'f11-rc-highpass',
]);
const STORAGE_KEY = 'electron-canvas:experiment-state:v2';
const LAST_PRESET_KEY = 'electron-canvas:last-preset';
const ENTRY_BANNER_DISMISSED_KEY = 'electron-canvas:entry-banner-dismissed:v1';

const DEFAULT_URL = 'http://127.0.0.1:8124/';
const DEFAULT_CDP = 'http://127.0.0.1:9222';
const DEFAULT_OUT = 'artifacts/visual';
const DEFAULT_LABEL = 'visual';
const DEFAULT_TIMEOUT_MS = 20000;
const DEFAULT_SETTLE_MS = 0;
const DEFAULT_POLL_INTERVAL_MS = 50;
const DEFAULT_SESSION_ADAPTER = 'intel';
const SESSION_ADAPTERS = new Set(['nvidia', 'intel']);
const SERVER_READY_TIMEOUT_MS = 20_000;
const SERVER_STOP_TIMEOUT_MS = 5_000;
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SERVE_SCRIPT = path.join(REPO_ROOT, 'scripts', 'serve.js');

const READINESS_EXPRESSION = `(() => {
  const select = document.querySelector('#experiment-select');
  const fallback = document.querySelector('#webgpu-fallback');
  const fallbackDisplay = fallback ? window.getComputedStyle(fallback).display : 'none';
  const optionCount = select && select.options ? select.options.length : 0;
  const selectedPreset = select && typeof select.value === 'string' ? select.value : '';
  const appReady = document.documentElement.dataset.appReady === '1';
  return { optionCount, selectedPreset, fallbackDisplay, appReady };
})()`;

/**
 * Validates that `rawUrl` parses as a URL with hostname strictly equal to `127.0.0.1`.
 */
export function assertLoopback127(rawUrl, flagName = '--url', allowWs = false) {
  let parsed;
  try {
    parsed = new URL(String(rawUrl));
  } catch {
    throw new Error(`Invalid URL for ${flagName}: ${String(rawUrl)} (expected http://127.0.0.1:...)`);
  }
  const allowedProtocols = allowWs ? new Set(['http:', 'https:', 'ws:', 'wss:']) : new Set(['http:', 'https:']);
  if (!allowedProtocols.has(parsed.protocol) || parsed.hostname !== '127.0.0.1') {
    throw new Error(
      `Refusing non-127.0.0.1 ${flagName}: ${String(rawUrl)} (hostname must be exactly 127.0.0.1 to protect localhost storage)`,
    );
  }
  return parsed;
}

/**
 * Parses CLI flags (`--url`, `--cdp`, `--out`, `--label`, `--timeout-ms`, `--settle-ms`, `--session`, `--adapter`, `--audit-layout`, `--audit-fallback`, `--presets`).
 */
export function parseArgs(argv = []) {
  const out = {
    url: DEFAULT_URL,
    cdp: DEFAULT_CDP,
    out: DEFAULT_OUT,
    label: DEFAULT_LABEL,
    timeoutMs: DEFAULT_TIMEOUT_MS,
    settleMs: DEFAULT_SETTLE_MS,
    session: DEFAULT_SESSION_ADAPTER,
    auditLayout: false,
    auditFallback: false,
    presets: [...DEFAULT_AUDIT_PRESETS],
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i]);
    const eqIdx = arg.indexOf('=');
    const key = eqIdx >= 0 ? arg.slice(0, eqIdx) : arg;
    const nextVal = () => {
      if (eqIdx >= 0) return arg.slice(eqIdx + 1);
      if (i + 1 >= argv.length) throw new Error(`Missing value for ${key}`);
      i += 1;
      return String(argv[i]);
    };

    if (key === '--url') {
      out.url = nextVal();
    } else if (key === '--cdp') {
      out.cdp = nextVal();
    } else if (key === '--out') {
      out.out = nextVal();
    } else if (key === '--label') {
      out.label = nextVal();
    } else if (key === '--timeout-ms') {
      const parsed = Number(nextVal());
      if (!Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --timeout-ms value: ${String(parsed)}`);
      }
      out.timeoutMs = parsed;
    } else if (key === '--settle-ms') {
      const parsed = Number(nextVal());
      if (!Number.isFinite(parsed) || parsed < 0) {
        throw new Error(`Invalid --settle-ms value: ${String(parsed)}`);
      }
      out.settleMs = parsed;
    } else if (key === '--session' || key === '--adapter') {
      const val = nextVal();
      if (!SESSION_ADAPTERS.has(val)) {
        throw new Error(`Invalid ${key} value: ${val} (expected nvidia or intel)`);
      }
      out.session = val;
    } else if (key === '--audit-layout') {
      if (eqIdx >= 0) {
        const val = arg.slice(eqIdx + 1);
        if (val !== 'true' && val !== 'false') {
          throw new Error(`Invalid --audit-layout value: ${val} (expected true or false)`);
        }
        out.auditLayout = val === 'true';
      } else {
        out.auditLayout = true;
      }
    } else if (key === '--audit-fallback') {
      if (eqIdx >= 0) {
        const val = arg.slice(eqIdx + 1);
        if (val !== 'true' && val !== 'false') {
          throw new Error(`Invalid --audit-fallback value: ${val} (expected true or false)`);
        }
        out.auditFallback = val === 'true';
      } else {
        out.auditFallback = true;
      }
    } else if (key === '--presets') {
      const parsed = nextVal()
        .split(',')
        .map((v) => v.trim())
        .filter((v) => v.length > 0);
      if (parsed.length === 0) {
        throw new Error('Invalid --presets value: expected comma-separated preset IDs');
      }
      out.presets = parsed;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return out;
}

function formatConsoleArgs(args) {
  if (!Array.isArray(args) || args.length === 0) return '';
  return args
    .map((a) => {
      if (a && typeof a === 'object') {
        if (a.value !== undefined) return String(a.value);
        if (typeof a.description === 'string' && a.description.length > 0) return a.description;
      }
      return JSON.stringify(a);
    })
    .join(' ');
}

/**
 * Polls after `Page.navigate` or `Page.reload` until `#experiment-select` has options
 * or `getComputedStyle(#webgpu-fallback).display` is not `'none'`.
 */
export async function waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now }) {
  const start = now();
  while (true) {
    const raw = await session.send('Runtime.evaluate', {
      expression: READINESS_EXPRESSION,
      returnByValue: true,
    });
    const value = raw?.result?.value;
    const fallbackDisplay = typeof value?.fallbackDisplay === 'string' ? value.fallbackDisplay : 'none';
    const optionCount = typeof value?.optionCount === 'number' ? value.optionCount : 0;
    const selectedPreset = typeof value?.selectedPreset === 'string' ? value.selectedPreset : '';
    const appReady = value?.appReady === true;

    if (fallbackDisplay !== 'none') {
      throw new Error(
        `#webgpu-fallback overlay is visible (display: ${fallbackDisplay}); refusing to capture fallback screenshot`,
      );
    }

    if (optionCount > 0 && appReady === true) {
      return { optionCount, selectedPreset, fallbackDisplay, appReady };
    }

    if (now() - start >= timeoutMs) {
      throw new Error(
        `Timed out after ${timeoutMs} ms waiting for #experiment-select options and dataset.appReady or #webgpu-fallback visibility`,
      );
    }

    await sleep(pollIntervalMs);
  }
}


async function evaluateAuditExpression(session, expression, awaitPromise = false) {
  const params = { expression, returnByValue: true };
  if (awaitPromise) params.awaitPromise = true;
  const raw = await session.send('Runtime.evaluate', params);
  if (raw?.exceptionDetails) {
    const details = raw.exceptionDetails;
    throw new Error(
      `Runtime.evaluate failed: ${details.text || details.exception?.description || 'exception'}`,
    );
  }
  return raw?.result?.value;
}

async function waitForAuditHref(session, expectedHref, timing) {
  const { timeoutMs, pollIntervalMs, sleep, now } = timing;
  const start = now();
  while (true) {
    const state = await evaluateAuditExpression(
      session,
      '({ href: location.href, readyState: document.readyState })',
    );
    if (
      state &&
      typeof state === 'object' &&
      state.href === expectedHref &&
      state.readyState === 'complete'
    ) {
      return state;
    }
    if (now() - start >= timeoutMs) {
      throw new Error(
        `Timed out after ${timeoutMs} ms waiting for location.href === ${expectedHref} (got ${String(state?.href)})`,
      );
    }
    await sleep(pollIntervalMs);
  }
}

async function navigateAuditPage(session, url, timing) {
  const navRes = await session.send('Page.navigate', { url });
  if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
    throw new Error(`Page.navigate failed for ${url}: ${navRes.errorText}`);
  }
  await waitForAuditHref(session, url, timing);
}

async function clearOriginStorageOnAboutBlank(session, origin, timing) {
  await navigateAuditPage(session, 'about:blank', timing);
  await session.send('Storage.clearDataForOrigin', { origin, storageTypes: 'all' });
}

const INTERACTIVE_SCAN_SOURCE = `
  const selector = 'button, select, a[href], input:not([type="hidden"]), [role="button"], [tabindex="0"]';
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const offenders = [];
  let checked = 0;
  for (const el of document.querySelectorAll(selector)) {
    const tag = el.tagName.toLowerCase();
    const type = (el.getAttribute('type') || '').toLowerCase();
    let rectEl = el;
    if (tag === 'input' && (type === 'checkbox' || type === 'radio')) {
      const label = el.closest('label');
      if (label) rectEl = label;
    }
    if (el.disabled === true || el.getAttribute('aria-disabled') === 'true') continue;
    const r = rectEl.getBoundingClientRect();
    const s = window.getComputedStyle(rectEl);
    if (r.width <= 0 || r.height <= 0) continue;
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) continue;
    if (!(r.right > 0 && r.bottom > 0 && r.left < vw && r.top < vh)) continue;
    checked++;
    if (r.width < 47.5 || r.height < 47.5) {
      offenders.push({
        id: el.id || null,
        tag,
        width: Math.round(r.width * 10) / 10,
        height: Math.round(r.height * 10) / 10,
        text: (el.textContent || '').trim().slice(0, 40),
      });
    }
  }
`;

const INTERACTIVE_CONTROLS_EXPRESSION = `(() => {
${INTERACTIVE_SCAN_SOURCE}
  return { checked, offenders };
})()`;

const CHECK7_MEASURE_EXPRESSION = `(() => {
  const bar = document.getElementById('top-bar');
  const badge = document.getElementById('canvas-diff-badge');
  const select = document.getElementById('experiment-select');
  const barRect = bar ? bar.getBoundingClientRect() : null;
  const selectRect = select ? select.getBoundingClientRect() : null;
  const badgeRect = badge ? badge.getBoundingClientRect() : null;
  const badgeStyle = badge ? window.getComputedStyle(badge) : null;
  const badgeVisible = Boolean(
    badge && !badge.hidden && badgeRect && badgeRect.width > 0 && badgeRect.height > 0 &&
    badgeStyle && badgeStyle.display !== 'none' && badgeStyle.visibility !== 'hidden'
  );
  const kids = [];
  if (bar) {
    for (const el of Array.from(bar.querySelectorAll('button, select'))) {
      const r = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (!(r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility !== 'hidden')) continue;
      kids.push({
        tag: el.tagName,
        id: el.id || null,
        left: r.left,
        top: r.top,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      });
    }
  }
  const overlaps = [];
  for (let i = 0; i < kids.length; i++) {
    for (let j = i + 1; j < kids.length; j++) {
      const ox = Math.min(kids[i].right, kids[j].right) - Math.max(kids[i].left, kids[j].left);
      const oy = Math.min(kids[i].bottom, kids[j].bottom) - Math.max(kids[i].top, kids[j].top);
      if (ox > 1 && oy > 1) {
        overlaps.push({ a: kids[i].id || kids[i].tag, b: kids[j].id || kids[j].tag, ox, oy });
      }
    }
  }
  let contained = Boolean(barRect);
  if (barRect) {
    for (const k of kids) {
      if (k.left < barRect.left - 1 || k.right > barRect.right + 1 || k.top < barRect.top - 1 || k.bottom > barRect.bottom + 1) {
        contained = false;
      }
    }
  }
  const smallControls = kids
    .filter((k) => k.width < 47.5 || k.height < 47.5)
    .map((k) => ({ id: k.id, width: Math.round(k.width * 10) / 10, height: Math.round(k.height * 10) / 10 }));
  return {
    diffState: badge ? (badge.dataset.diffState || '') : '',
    badgeHidden: badge ? badge.hidden === true : false,
    badgeVisible,
    badgeWidth: badgeVisible && badgeRect ? badgeRect.width : 0,
    badgeHeight: badgeVisible && badgeRect ? badgeRect.height : 0,
    selectWidth: selectRect ? selectRect.width : 0,
    barHeight: barRect ? barRect.height : 0,
    childCount: kids.length,
    controlCount: kids.length,
    smallControlCount: smallControls.length,
    smallControls,
    overlaps,
    contained,
  };
})()`;

function buildTextClippingExpression(selectors) {
  return `(() => {
    const selectors = ${JSON.stringify(selectors)};
    const offenders = [];
    let checked = 0;
    for (const sel of selectors) {
      for (const el of document.querySelectorAll(sel)) {
        const r = el.getBoundingClientRect();
        const s = window.getComputedStyle(el);
        if (r.width <= 0 || r.height <= 0 || s.display === 'none' || s.visibility === 'hidden') continue;
        checked++;
        const overflow = el.scrollWidth - el.clientWidth;
        if (overflow > 1) {
          offenders.push({
            selector: sel,
            id: el.id || null,
            text: (el.textContent || '').trim().slice(0, 48),
            scrollWidth: el.scrollWidth,
            clientWidth: el.clientWidth,
            overflow,
          });
        }
      }
    }
    return { checked, offenders };
  })()`;
}

async function waitForFrames(session, frames = 2) {
  const count = Math.max(1, Math.floor(frames));
  await evaluateAuditExpression(
    session,
    `new Promise((resolve) => {
      let remaining = ${count};
      const tick = () => {
        remaining -= 1;
        if (remaining <= 0) resolve(true);
        else requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    })`,
    true,
  );
}

async function clickById(session, id) {
  return await evaluateAuditExpression(
    session,
    `(() => {
      const el = document.getElementById(${JSON.stringify(id)});
      if (!el) return false;
      el.click();
      return true;
    })()`,
  );
}

async function measureInteractiveControls(session) {
  const val = await evaluateAuditExpression(session, INTERACTIVE_CONTROLS_EXPRESSION);
  return {
    checked: typeof val?.checked === 'number' ? val.checked : 0,
    offenders: Array.isArray(val?.offenders) ? val.offenders : [],
  };
}

async function dispatchTouchPoints(session, type, touchPoints) {
  await session.send('Input.dispatchTouchEvent', { type, touchPoints });
}

function labelFraction(text) {
  const match = /^(\d+\/\d+)/.exec(String(text ?? ''));
  return match ? match[1] : '';
}

async function runLayoutAudit(session, options) {
  const {
    origin,
    targetUrl,
    presets,
    initialPreset,
    outDir,
    label,
    timeoutMs,
    pollIntervalMs,
    settleMs,
    sleep,
    now,
    writeFile,
    errors,
  } = options;
  const timing = { timeoutMs, pollIntervalMs, sleep, now };
  const checks = [];
  const screenshots = [];
  let currentPreset = initialPreset || DEFAULT_AUDIT_PRESET;

  const addCheck = (id, viewport, preset, pass, measured, limit) => {
    const entry = { id, viewport: `${viewport.width}x${viewport.height}` };
    if (preset) entry.preset = preset;
    entry.pass = Boolean(pass);
    entry.measured = measured;
    entry.limit = limit;
    checks.push(entry);
  };

  const switchPreset = async (presetId) => {
    if (currentPreset === presetId) return;
    const prevHash = await evaluateAuditExpression(
      session,
      "document.documentElement.dataset.presetHash || ''",
    );
    await evaluateAuditExpression(
      session,
      `(() => {
        const select = document.querySelector('#experiment-select');
        if (!select) return false;
        select.value = ${JSON.stringify(presetId)};
        select.dispatchEvent(new Event('change', { bubbles: true }));
        return true;
      })()`,
    );
    const start = now();
    while (true) {
      const cur = await evaluateAuditExpression(
        session,
        `(() => {
          const select = document.querySelector('#experiment-select');
          return {
            preset: select && typeof select.value === 'string' ? select.value : '',
            hash: document.documentElement.dataset.presetHash || '',
          };
        })()`,
      );
      if (
        cur &&
        cur.preset === presetId &&
        typeof cur.hash === 'string' &&
        cur.hash.length > 0 &&
        cur.hash !== prevHash
      ) {
        currentPreset = presetId;
        return;
      }
      if (now() - start >= timeoutMs) {
        throw new Error(
          `Timed out after ${timeoutMs} ms switching preset to ${presetId} (got ${String(cur?.preset)})`,
        );
      }
      await sleep(pollIntervalMs);
    }
  };

  const captureScreenshot = async (vp) => {
    const shotRes = await session.send('Page.captureScreenshot', { format: 'png' });
    const b64 = shotRes?.data;
    if (typeof b64 !== 'string' || b64.length === 0) {
      throw new Error(`Page.captureScreenshot returned empty data for ${vp.width}x${vp.height}`);
    }
    const outPath = path.posix.join(
      outDir.replace(/\\/g, '/'),
      `${label}-${vp.width}x${vp.height}.png`,
    );
    await writeFile(outPath, Buffer.from(b64, 'base64'));
    screenshots.push(outPath);
  };

  const setAuditViewport = async (vp, { touchEnabled } = {}) => {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      mobile: vp.width <= 768,
    });
    const enableTouch = touchEnabled !== undefined ? touchEnabled : vp.width <= 768;
    await session.send('Emulation.setTouchEmulationEnabled', {
      enabled: enableTouch,
      maxTouchPoints: enableTouch ? 5 : 1,
    });
    await waitForFrames(session, 3);
  };

  const measureTopBarDiffStates = async () => {
    const liveHashRaw = await evaluateAuditExpression(
      session,
      "document.documentElement.dataset.presetHash || ''",
    );
    const liveHash = typeof liveHashRaw === 'string' ? liveHashRaw : '';
    const baseRaw = await evaluateAuditExpression(
      session,
      "fetch('/lessons/f2-field-before-flow.json').then((r) => r.json())",
      true,
    );
    const base = baseRaw && typeof baseRaw === 'object' ? baseRaw : null;
    const statesMeasured = {};
    if (base) {
      const baseTitle = typeof base.title === 'string' ? base.title : '';
      const edited = {
        ...base,
        v: 2,
        presetHash: liveHash,
        title: `${baseTitle} (edited)`,
      };
      const outdated = {
        ...base,
        v: 2,
        presetHash: '00000000',
        title: `${baseTitle} (edited)`,
      };
      const unknown = {
        ...base,
        v: 1,
        title: `${baseTitle} (edited)`,
      };
      delete unknown.presetHash;
      const stateSpecs = [
        { state: 'pristine', payload: null },
        { state: 'edited', payload: edited },
        { state: 'outdated', payload: outdated },
        { state: 'unknown', payload: unknown },
      ];
      const jsonUrl = `${origin}/lessons/f2-field-before-flow.json`;
      for (const spec of stateSpecs) {
        await navigateAuditPage(session, jsonUrl, timing);
        if (spec.payload) {
          const payloadJson = JSON.stringify(spec.payload);
          await evaluateAuditExpression(
            session,
            `(() => {
              localStorage.setItem(${JSON.stringify(STORAGE_KEY)}, ${JSON.stringify(payloadJson)});
              return true;
            })()`,
          );
        } else {
          await evaluateAuditExpression(
            session,
            `(() => {
              localStorage.removeItem(${JSON.stringify(STORAGE_KEY)});
              localStorage.removeItem(${JSON.stringify(LAST_PRESET_KEY)});
              return true;
            })()`,
          );
        }
        const navRes = await session.send('Page.navigate', { url: targetUrl.href });
        if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
          throw new Error(`Page.navigate failed for ${targetUrl.href}: ${navRes.errorText}`);
        }
        await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });
        if (settleMs > 0) await sleep(settleMs);
        statesMeasured[spec.state] = await evaluateAuditExpression(
          session,
          CHECK7_MEASURE_EXPRESSION,
        );
      }
    }
    await clearOriginStorageOnAboutBlank(session, origin, timing);
    const navRes = await session.send('Page.navigate', { url: targetUrl.href });
    if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
      throw new Error(`Page.navigate failed for ${targetUrl.href}: ${navRes.errorText}`);
    }
    await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });
    if (settleMs > 0) await sleep(settleMs);
    currentPreset = DEFAULT_AUDIT_PRESET;
    return { liveHash, statesMeasured, baseFetched: Boolean(base) };
  };

  const measureTeacherAllLayersTextClipping = async () => {
    const val = await evaluateAuditExpression(
      session,
      `new Promise((resolve) => {
        const toggle = document.getElementById('btn-teacher-toggle');
        if (toggle && toggle.textContent === 'Teacher Unlock') toggle.click();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          const rows = Array.from(document.querySelectorAll('.layer-grid .layer-row'));
          const visibleRows = rows.filter((el) => {
            const r = el.getBoundingClientRect();
            const s = window.getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
          });
          const infos = Array.from(document.querySelectorAll('.layer-grid .layer-info'));
          const offenders = [];
          let checked = 0;
          for (const el of infos) {
            const r = el.getBoundingClientRect();
            const s = window.getComputedStyle(el);
            if (r.width <= 0 || r.height <= 0 || s.display === 'none' || s.visibility === 'hidden') continue;
            checked++;
            const overflow = el.scrollWidth - el.clientWidth;
            if (overflow > 1) {
              offenders.push({
                text: (el.textContent || '').trim().slice(0, 48),
                scrollWidth: el.scrollWidth,
                clientWidth: el.clientWidth,
                overflow,
              });
            }
          }
          if (toggle && toggle.textContent === 'Student Mode') toggle.click();
          requestAnimationFrame(() => resolve({
            checked,
            visibleRows: visibleRows.length,
            offenders,
          }));
        }));
      })`,
      true,
    );
    return {
      checked: typeof val?.checked === 'number' ? val.checked : 0,
      visibleRows: typeof val?.visibleRows === 'number' ? val.visibleRows : 0,
      offenders: Array.isArray(val?.offenders) ? val.offenders : [],
    };
  };

  const measureTextClipping = async (selectors) => {
    const val = await evaluateAuditExpression(session, buildTextClippingExpression(selectors));
    const offenders = Array.isArray(val?.offenders) ? val.offenders : [];
    return {
      checked: typeof val?.checked === 'number' ? val.checked : 0,
      offenders,
    };
  };

  const measureTabletOverlayDrawers = async (vp) => {
    const fineVal = await evaluateAuditExpression(
      session,
      `new Promise((resolve) => {
        const btnLeft = document.getElementById('btn-toggle-left-sidebar');
        const btnRight = document.getElementById('btn-toggle-right-sidebar');
        const center = document.getElementById('center-column');
        const select = document.getElementById('experiment-select');
        const scrim = document.getElementById('drawer-scrim');
        const leftPanel = document.getElementById('panel-brushes');
        const rightPanel = document.getElementById('panel-params');
        const teacher = document.getElementById('teacher-drawer');
        const teacherBtn = document.getElementById('btn-teacher-toggle');
        const visible = (el) => {
          if (!el) return false;
          const r = el.getBoundingClientRect();
          const s = window.getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
        };
        const centerW = () => (center ? center.getBoundingClientRect().width : 0);
        const scrimVisible = () => Boolean(scrim && scrim.hidden !== true && visible(scrim));
        const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        (async () => {
          const result = {
            present: Boolean(btnLeft && btnRight && center),
            centerWidth: centerW(),
            leftVisible: visible(btnLeft),
            rightVisible: visible(btnRight),
            selectWidth: select ? select.getBoundingClientRect().width : 0,
          };
          if (!result.present) return resolve(result);
          btnLeft.click();
          await nextFrame();
          result.leftOpen = Boolean(visible(leftPanel) && leftPanel.classList.contains('tablet-open'));
          result.leftCenterWidth = centerW();
          result.leftScrim = scrimVisible();
          if (scrim) scrim.click();
          await nextFrame();
          result.leftClosed = Boolean(!leftPanel.classList.contains('tablet-open') && !visible(leftPanel));
          result.leftScrimClosed = !scrimVisible();

          btnRight.click();
          await nextFrame();
          result.rightOpen = Boolean(visible(rightPanel) && rightPanel.classList.contains('tablet-open'));
          result.rightCenterWidth = centerW();
          result.rightScrim = scrimVisible();
          if (scrim) scrim.click();
          await nextFrame();
          result.rightClosed = Boolean(!rightPanel.classList.contains('tablet-open') && !visible(rightPanel));
          result.rightScrimClosed = !scrimVisible();

          if (teacherBtn) teacherBtn.click();
          await nextFrame();
          const teacherStyle = teacher ? window.getComputedStyle(teacher) : null;
          result.teacherOpen = Boolean(visible(teacher) && teacher.hidden === false);
          result.teacherPosition = teacherStyle ? teacherStyle.position : '';
          result.teacherCenterWidth = centerW();
          result.teacherScrim = scrimVisible();
          if (scrim) scrim.click();
          await nextFrame();
          result.teacherClosed = Boolean(teacher && teacher.hidden === true);
          result.teacherScrimClosed = !scrimVisible();
          if (teacherBtn && teacherBtn.textContent === 'Student Mode') {
            teacherBtn.click();
            await nextFrame();
          }
          result.relocked = teacherBtn ? teacherBtn.textContent === 'Teacher Unlock' : false;
          resolve(result);
        })();
      })`,
      true,
    );

    const narrowVp = { width: 820, height: 1024 };
    await setAuditViewport(narrowVp, { touchEnabled: false });
    const narrowVal = await evaluateAuditExpression(
      session,
      `(() => {
        const bar = document.getElementById('top-bar');
        const barRect = bar ? bar.getBoundingClientRect() : null;
        const select = document.getElementById('experiment-select');
        const rightBtn = document.getElementById('btn-toggle-right-sidebar');
        const leftBtn = document.getElementById('btn-toggle-left-sidebar');
        const overflowBtn = document.getElementById('btn-mobile-overflow');
        const visible = (el) => {
          if (!el) return false;
          const r = el.getBoundingClientRect();
          const s = window.getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
        };
        const contained = (el) => {
          if (!el || !barRect) return false;
          const r = el.getBoundingClientRect();
          return r.left >= barRect.left - 1 && r.right <= barRect.right + 1 && r.top >= barRect.top - 1 && r.bottom <= barRect.bottom + 1;
        };
        return {
          selectWidth: select ? select.getBoundingClientRect().width : 0,
          leftVisible: visible(leftBtn),
          rightVisible: visible(rightBtn),
          rightContained: contained(rightBtn),
          overflowVisible: visible(overflowBtn),
          overflowContained: contained(overflowBtn),
        };
      })()`,
    );

    await setAuditViewport(vp, { touchEnabled: false });
    await session.send('Emulation.setEmulatedMedia', {
      features: [
        { name: 'pointer', value: 'coarse' },
        { name: 'hover', value: 'none' },
      ],
    });
    await session.send('Emulation.setTouchEmulationEnabled', {
      enabled: true,
      maxTouchPoints: 5,
    });
    await waitForFrames(session, 3);
    const coarseVal = await evaluateAuditExpression(
      session,
      `new Promise((resolve) => {
        const teacherBtn = document.getElementById('btn-teacher-toggle');
        if (teacherBtn && teacherBtn.textContent === 'Teacher Unlock') teacherBtn.click();
        requestAnimationFrame(() => requestAnimationFrame(() => {
          ${INTERACTIVE_SCAN_SOURCE}
          const bar = document.getElementById('top-bar');
          const barRect = bar ? bar.getBoundingClientRect() : null;
          const teacher = document.getElementById('teacher-drawer');
          const visible = (el) => {
            if (!el) return false;
            const r = el.getBoundingClientRect();
            const s = window.getComputedStyle(el);
            return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
          };
          const sizeOf = (el) => {
            if (!el) return null;
            const r = el.getBoundingClientRect();
            return { width: r.width, height: r.height };
          };
          const drawerTabs = Array.from(document.querySelectorAll('#teacher-drawer .drawer-tab')).map(sizeOf);
          const closeDrawer = sizeOf(document.getElementById('btn-close-drawer'));
          resolve({
            barHeight: barRect ? barRect.height : 0,
            checked,
            offenders,
            teacherOpen: Boolean(teacher && teacher.hidden === false && visible(teacher)),
            drawerTabs,
            closeDrawer,
          });
        }));
      })`,
      true,
    );
    await evaluateAuditExpression(
      session,
      `(() => {
        const btn = document.getElementById('btn-teacher-toggle');
        if (btn && btn.textContent === 'Student Mode') btn.click();
        return true;
      })()`,
    );
    await waitForFrames(session, 2);
    await session.send('Emulation.setEmulatedMedia', { features: [] });
    await session.send('Emulation.setTouchEmulationEnabled', {
      enabled: false,
      maxTouchPoints: 1,
    });
    await waitForFrames(session, 3);

    const fineCenterTarget = 0.95 * vp.width;
    const finePass =
      fineVal?.present === true &&
      typeof fineVal.centerWidth === 'number' &&
      fineVal.centerWidth >= fineCenterTarget &&
      fineVal.leftVisible === true &&
      fineVal.rightVisible === true &&
      typeof fineVal.selectWidth === 'number' &&
      fineVal.selectWidth >= 96 &&
      fineVal.leftOpen === true &&
      typeof fineVal.leftCenterWidth === 'number' &&
      fineVal.leftCenterWidth >= fineCenterTarget &&
      fineVal.leftScrim === true &&
      fineVal.leftClosed === true &&
      fineVal.leftScrimClosed === true &&
      fineVal.rightOpen === true &&
      typeof fineVal.rightCenterWidth === 'number' &&
      fineVal.rightCenterWidth >= fineCenterTarget &&
      fineVal.rightScrim === true &&
      fineVal.rightClosed === true &&
      fineVal.rightScrimClosed === true &&
      fineVal.teacherOpen === true &&
      fineVal.teacherPosition === 'fixed' &&
      typeof fineVal.teacherCenterWidth === 'number' &&
      fineVal.teacherCenterWidth >= fineCenterTarget &&
      fineVal.teacherScrim === true &&
      fineVal.teacherClosed === true &&
      fineVal.teacherScrimClosed === true &&
      fineVal.relocked === true;
    const narrowPass =
      typeof narrowVal?.selectWidth === 'number' &&
      narrowVal.selectWidth >= 96 &&
      narrowVal.leftVisible === true &&
      narrowVal.rightVisible === true &&
      narrowVal.rightContained === true &&
      narrowVal.overflowVisible === true &&
      narrowVal.overflowContained === true;
    const drawerTabsOk =
      Array.isArray(coarseVal?.drawerTabs) &&
      coarseVal.drawerTabs.length >= 3 &&
      coarseVal.drawerTabs.every(
        (t) => t && typeof t.width === 'number' && typeof t.height === 'number' && t.width >= 47.5 && t.height >= 47.5,
      );
    const closeDrawerOk =
      coarseVal?.closeDrawer &&
      typeof coarseVal.closeDrawer.width === 'number' &&
      typeof coarseVal.closeDrawer.height === 'number' &&
      coarseVal.closeDrawer.width >= 47.5 &&
      coarseVal.closeDrawer.height >= 47.5;
    const coarsePass =
      typeof coarseVal?.barHeight === 'number' &&
      coarseVal.barHeight >= 47 &&
      coarseVal.barHeight <= 49 &&
      typeof coarseVal.checked === 'number' &&
      coarseVal.checked > 0 &&
      Array.isArray(coarseVal.offenders) &&
      coarseVal.offenders.length === 0 &&
      coarseVal.teacherOpen === true &&
      drawerTabsOk &&
      closeDrawerOk;
    addCheck(
      'tablet-overlay-drawers',
      vp,
      null,
      finePass && narrowPass && coarsePass,
      { fine: fineVal, narrow: narrowVal, coarse: coarseVal },
      'center >= 95%; left/right toggles visible; left/right/teacher fixed overlays keep center >= 95% with visible scrim and close on scrim; 820x1024 select >= 96 and right/overflow toggles contained; coarse 1024 top-bar in [47,49] with 0 controls < 47.5px',
    );
  };

  const runPhoneL02Check = async (vp) => {
    const baseVal = await evaluateAuditExpression(
      session,
      `(() => {
        const canvas = document.getElementById('sim-canvas');
        const rect = canvas ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
        const tabBar = document.getElementById('mobile-tab-bar');
        const tabBarRect = tabBar ? tabBar.getBoundingClientRect() : { height: 0 };
        const tabs = document.querySelectorAll('#mobile-tab-bar .mobile-tab');
        const tabBrushes = document.getElementById('tab-brushes');
        const tabBrushesStyle = tabBrushes ? window.getComputedStyle(tabBrushes) : null;
        const stepBar = document.getElementById('mobile-step-bar');
        const stepBarRect = stepBar ? stepBar.getBoundingClientRect() : null;
        const stepBarStyle = stepBar ? window.getComputedStyle(stepBar) : null;
        const scopeDock = document.getElementById('scope-dock');
        const scopeHeader = document.getElementById('scope-header');
        const stepLabel = document.getElementById('mobile-step-label');
        return {
          canvasWidth: rect.width,
          canvasHeight: rect.height,
          tabBarHeight: tabBarRect.height,
          tabCount: tabs.length,
          brushesHidden: Boolean(
            tabBrushes &&
              (tabBrushes.hidden === true ||
                (tabBrushesStyle && tabBrushesStyle.display === 'none'))
          ),
          stepBarVisible: Boolean(
            stepBar &&
              !stepBar.hidden &&
              stepBarRect &&
              stepBarRect.width > 0 &&
              stepBarRect.height > 0 &&
              stepBarStyle &&
              stepBarStyle.display !== 'none'
          ),
          stepBarScrollWidth: stepBar ? stepBar.scrollWidth : 0,
          stepBarClientWidth: stepBar ? stepBar.clientWidth : 0,
          stepLabel: stepLabel ? stepLabel.textContent || '' : '',
          scopeCollapsed: Boolean(scopeDock && scopeDock.classList.contains('collapsed')),
          scopeHeaderScrollWidth: scopeHeader ? scopeHeader.scrollWidth : 0,
          scopeHeaderClientWidth: scopeHeader ? scopeHeader.clientWidth : 0,
          innerHeight: window.innerHeight,
        };
      })()`,
    );
    const allOffenders = [];
    const baseInteractive = await measureInteractiveControls(session);
    allOffenders.push(...baseInteractive.offenders);

    await clickById(session, 'btn-mobile-step-next');
    await waitForFrames(session, 4);
    const afterNextVal = await evaluateAuditExpression(
      session,
      `(() => {
        const label = document.getElementById('mobile-step-label');
        const bar = document.getElementById('mobile-step-bar');
        return {
          label: label ? label.textContent || '' : '',
          scrollWidth: bar ? bar.scrollWidth : 0,
          clientWidth: bar ? bar.clientWidth : 0,
        };
      })()`,
    );
    await clickById(session, 'btn-mobile-step-prev');
    await waitForFrames(session, 4);
    const afterPrevVal = await evaluateAuditExpression(
      session,
      `(() => {
        const label = document.getElementById('mobile-step-label');
        const bar = document.getElementById('mobile-step-bar');
        return {
          label: label ? label.textContent || '' : '',
          scrollWidth: bar ? bar.scrollWidth : 0,
          clientWidth: bar ? bar.clientWidth : 0,
        };
      })()`,
    );

    await clickById(session, 'btn-toggle-scope');
    await waitForFrames(session, 3);
    const expandedScopeVal = await evaluateAuditExpression(
      session,
      `(() => {
        const dock = document.getElementById('scope-dock');
        const header = document.getElementById('scope-header');
        const r = header ? header.getBoundingClientRect() : null;
        return {
          collapsed: Boolean(dock && dock.classList.contains('collapsed')),
          scrollWidth: header ? header.scrollWidth : 0,
          clientWidth: header ? header.clientWidth : 0,
          height: r ? r.height : 0,
        };
      })()`,
    );
    const expandedInteractive = await measureInteractiveControls(session);
    allOffenders.push(...expandedInteractive.offenders);
    await clickById(session, 'btn-toggle-scope');
    await waitForFrames(session, 2);

    const sheetResults = {};
    for (const tab of ['guide', 'params', 'layers', 'probes']) {
      await clickById(session, `tab-${tab}`);
      await waitForFrames(session, 3);
      const sheetVal = await evaluateAuditExpression(
        session,
        `(() => {
          const tab = ${JSON.stringify(tab)};
          const sheet = tab === 'guide'
            ? document.getElementById('mobile-guide-sheet')
            : document.getElementById('panel-params');
          const rect = sheet ? sheet.getBoundingClientRect() : null;
          const style = sheet ? window.getComputedStyle(sheet) : null;
          const note = document.getElementById('mobile-probes-locked-note');
          const noteRect = note ? note.getBoundingClientRect() : null;
          const noteStyle = note ? window.getComputedStyle(note) : null;
          const tabBtn = document.getElementById('tab-' + tab);
          return {
            height: rect ? rect.height : 0,
            width: rect ? rect.width : 0,
            display: style ? style.display : 'none',
            overflowY: style ? style.overflowY : '',
            mobileOpen: Boolean(sheet && sheet.classList.contains('mobile-open')),
            section: sheet ? sheet.getAttribute('data-mobile-section') : null,
            active: Boolean(tabBtn && tabBtn.classList.contains('active')),
            ariaExpanded: tabBtn ? tabBtn.getAttribute('aria-expanded') : null,
            probesNoteVisible: Boolean(
              note &&
                noteRect &&
                noteRect.width > 0 &&
                noteRect.height > 0 &&
                noteStyle &&
                noteStyle.display !== 'none' &&
                noteStyle.visibility !== 'hidden'
            ),
            innerHeight: window.innerHeight,
          };
        })()`,
      );
      const sheetInteractive = await measureInteractiveControls(session);
      allOffenders.push(...sheetInteractive.offenders);
      await clickById(session, 'drawer-scrim');
      await waitForFrames(session, 2);
      const closedVal = await evaluateAuditExpression(
        session,
        `(() => {
          const tab = ${JSON.stringify(tab)};
          const sheet = tab === 'guide'
            ? document.getElementById('mobile-guide-sheet')
            : document.getElementById('panel-params');
          const rect = sheet ? sheet.getBoundingClientRect() : null;
          const style = sheet ? window.getComputedStyle(sheet) : null;
          const scrim = document.getElementById('drawer-scrim');
          const tabBtn = document.getElementById('tab-' + tab);
          return {
            visible: Boolean(
              sheet && rect && rect.width > 0 && rect.height > 0 && style &&
                style.display !== 'none' && style.visibility !== 'hidden'
            ),
            mobileOpen: Boolean(sheet && sheet.classList.contains('mobile-open')),
            scrimHidden: Boolean(scrim && scrim.hidden === true),
            ariaExpanded: tabBtn ? tabBtn.getAttribute('aria-expanded') : null,
          };
        })()`,
      );
      const sheetPass =
        sheetVal?.height > 0 &&
        sheetVal.height <= 0.60 * sheetVal.innerHeight + 2 &&
        (sheetVal.overflowY === 'auto' || sheetVal.overflowY === 'scroll') &&
        sheetVal.mobileOpen === true &&
        sheetVal.active === true &&
        sheetVal.ariaExpanded === 'true' &&
        (tab === 'guide' ? true : sheetVal.section === tab) &&
        (tab === 'probes' ? sheetVal.probesNoteVisible === true : true) &&
        closedVal?.visible === false &&
        closedVal.mobileOpen === false &&
        closedVal.scrimHidden === true &&
        closedVal.ariaExpanded === 'false';
      sheetResults[tab] = { ...sheetVal, closed: closedVal, pass: sheetPass };
    }

    await clickById(session, 'btn-mobile-overflow');
    await waitForFrames(session, 3);
    const overflowVal = await evaluateAuditExpression(
      session,
      `(() => {
        const menu = document.getElementById('mobile-overflow-menu');
        const rect = menu ? menu.getBoundingClientRect() : null;
        const style = menu ? window.getComputedStyle(menu) : null;
        const items = menu ? Array.from(menu.querySelectorAll('button, select')) : [];
        const visibleItems = items.filter((el) => {
          const r = el.getBoundingClientRect();
          const s = window.getComputedStyle(el);
          return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden' && !el.hidden;
        });
        const smallItems = visibleItems
          .filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width < 47.5 || r.height < 47.5;
          })
          .map((el) => ({
            id: el.id || null,
            width: el.getBoundingClientRect().width,
            height: el.getBoundingClientRect().height,
          }));
        return {
          visible: Boolean(menu && !menu.hidden && rect && rect.width > 0 && rect.height > 0 && style && style.display !== 'none'),
          height: rect ? rect.height : 0,
          itemCount: visibleItems.length,
          smallCount: smallItems.length,
          smallItems,
        };
      })()`,
    );
    const overflowInteractive = await measureInteractiveControls(session);
    allOffenders.push(...overflowInteractive.offenders);

    await clickById(session, 'mobile-menu-teacher');
    await waitForFrames(session, 4);
    const teacherVal = await evaluateAuditExpression(
      session,
      `(() => {
        const canvas = document.getElementById('sim-canvas');
        const cr = canvas ? canvas.getBoundingClientRect() : { width: 0, height: 0 };
        const teacher = document.getElementById('teacher-drawer');
        const tr = teacher ? teacher.getBoundingClientRect() : null;
        const ts = teacher ? window.getComputedStyle(teacher) : null;
        const scrim = document.getElementById('drawer-scrim');
        return {
          canvasWidth: cr.width,
          canvasHeight: cr.height,
          teacherVisible: Boolean(
            teacher && teacher.hidden === false && ts && ts.display !== 'none' &&
              tr && tr.width > 0 && tr.height > 0
          ),
          teacherPosition: ts ? ts.position : '',
          teacherHeight: tr ? tr.height : 0,
          teacherOverflowY: ts ? ts.overflowY : '',
          innerHeight: window.innerHeight,
          scrimVisible: Boolean(scrim && scrim.hidden !== true),
        };
      })()`,
    );
    const teacherInteractive = await measureInteractiveControls(session);
    allOffenders.push(...teacherInteractive.offenders);
    await clickById(session, 'btn-teacher-toggle');
    await waitForFrames(session, 3);
    const relockVal = await evaluateAuditExpression(
      session,
      `(() => {
        const teacher = document.getElementById('teacher-drawer');
        const scrim = document.getElementById('drawer-scrim');
        return {
          teacherHidden: Boolean(teacher && teacher.hidden === true),
          scrimHidden: Boolean(scrim && scrim.hidden === true),
        };
      })()`,
    );

    const basePass =
      baseVal?.canvasWidth >= 351 &&
      baseVal.canvasHeight > 200 &&
      baseVal.tabBarHeight >= 55 &&
      baseVal.tabBarHeight <= 57 &&
      baseVal.tabCount === 5 &&
      baseVal.brushesHidden === true &&
      baseVal.stepBarVisible === true &&
      baseVal.stepBarScrollWidth <= baseVal.stepBarClientWidth + 1 &&
      baseVal.scopeCollapsed === true &&
      baseVal.scopeHeaderScrollWidth <= baseVal.scopeHeaderClientWidth + 1 &&
      labelFraction(baseVal.stepLabel) === '1/4';
    const stepBarPass =
      labelFraction(afterNextVal?.label) === '2/4' &&
      afterNextVal.scrollWidth <= afterNextVal.clientWidth + 1 &&
      labelFraction(afterPrevVal?.label) === '1/4' &&
      afterPrevVal.scrollWidth <= afterPrevVal.clientWidth + 1;
    const expandedScopePass =
      expandedScopeVal?.collapsed === false &&
      expandedScopeVal.scrollWidth <= expandedScopeVal.clientWidth + 1;
    const sheetsPass = ['guide', 'params', 'layers', 'probes'].every((t) => sheetResults[t]?.pass === true);
    const overflowPass =
      overflowVal?.visible === true &&
      overflowVal.height > 0 &&
      overflowVal.itemCount > 0 &&
      overflowVal.smallCount === 0;
    const teacherPass =
      teacherVal?.canvasWidth >= 351 &&
      teacherVal.canvasHeight > 200 &&
      teacherVal.teacherVisible === true &&
      teacherVal.teacherPosition === 'fixed' &&
      teacherVal.teacherHeight > 0 &&
      teacherVal.teacherHeight <= 0.60 * teacherVal.innerHeight + 2 &&
      teacherVal.scrimVisible === true &&
      relockVal?.teacherHidden === true &&
      relockVal.scrimHidden === true;
    const touchTargetsPass =
      baseInteractive.checked > 0 && allOffenders.length === 0;
    const pass =
      basePass && stepBarPass && expandedScopePass && sheetsPass && overflowPass && teacherPass && touchTargetsPass;
    addCheck(
      'phone-layout-and-touch',
      vp,
      DEFAULT_AUDIT_PRESET,
      pass,
      {
        base: baseVal,
        stepBar: {
          afterNext: afterNextVal,
          afterPrev: afterPrevVal,
          pass: stepBarPass,
        },
        expandedScope: { ...expandedScopeVal, pass: expandedScopePass },
        sheets: sheetResults,
        overflowMenu: overflowVal,
        teacher: { ...teacherVal, relock: relockVal, pass: teacherPass },
        interactiveChecks: baseInteractive.checked,
        smallTouchOffenders: allOffenders,
      },
      'canvas >= 351x200; 56px 5-tab bar (brushes hidden on L02); 1-line step bar advances 1/4->2/4->1/4; scope collapsed to expanded scroll fit; four 60vh auto-overflow sheets close via scrim; overflow menu and Teacher sheet; 0 controls < 47.5px',
    );
  };

  const runPhoneF4Checks = async (vp) => {
    const tabVal = await evaluateAuditExpression(
      session,
      `(() => {
        const tab = document.getElementById('tab-brushes');
        const r = tab ? tab.getBoundingClientRect() : null;
        const s = tab ? window.getComputedStyle(tab) : null;
        return {
          visible: Boolean(tab && !tab.hidden && r && r.width > 0 && r.height > 0 && s && s.display !== 'none' && s.visibility !== 'hidden'),
        };
      })()`,
    );
    await clickById(session, 'tab-brushes');
    await waitForFrames(session, 3);
    const brushVal = await evaluateAuditExpression(
      session,
      `(() => {
        const panel = document.getElementById('panel-brushes');
        const rect = panel ? panel.getBoundingClientRect() : null;
        const style = panel ? window.getComputedStyle(panel) : null;
        return {
          height: rect ? rect.height : 0,
          width: rect ? rect.width : 0,
          display: style ? style.display : 'none',
          overflowY: style ? style.overflowY : '',
          mobileOpen: Boolean(panel && panel.classList.contains('mobile-open')),
          innerHeight: window.innerHeight,
        };
      })()`,
    );
    const brushInteractive = await measureInteractiveControls(session);
    await clickById(session, 'drawer-scrim');
    await waitForFrames(session, 2);

    await clickById(session, 'btn-fit-camera');
    await waitForFrames(session, 2);
    const tapCoords = await evaluateAuditExpression(
      session,
      `(() => {
        const canvas = document.getElementById('sim-canvas');
        const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
        const W = rect.width;
        const H = rect.height;
        const safeW = Math.max(1, W - 24);
        const safeH = Math.max(1, H - 92);
        const safeCy = 0.5 * (48 + (H - 44));
        const fitZoom = Math.min(200, Math.max(4, 0.94 * Math.min(safeW / 38, safeH / 20)));
        const wx = 23.5;
        const wy = 19.5;
        return {
          startX: Math.round(rect.left + W * 0.5 + (wx - 35) * fitZoom),
          startY: Math.round(rect.top + safeCy - (wy - 20) * fitZoom),
          rect: { left: rect.left, top: rect.top, width: W, height: H },
          fitZoom,
        };
      })()`,
    );
    const tapX = Number(tapCoords?.startX);
    const tapY = Number(tapCoords?.startY);
    let popoverVal = {
      visible: false,
      rect: null,
      controlCount: 0,
      small: [],
    };
    if (Number.isFinite(tapX) && Number.isFinite(tapY)) {
      await dispatchTouchPoints(session, 'touchStart', [{ x: tapX, y: tapY, id: 1 }]);
      await dispatchTouchPoints(session, 'touchEnd', [{ x: tapX, y: tapY, id: 1 }]);
      await waitForFrames(session, 3);
      await sleep(60);
      popoverVal = await evaluateAuditExpression(
        session,
        `(() => {
          const pop = document.getElementById('psu-electrode-popover');
          const r = pop ? pop.getBoundingClientRect() : null;
          const s = pop ? window.getComputedStyle(pop) : null;
          const visible = Boolean(pop && r && r.width > 0 && r.height > 0 && s && s.display !== 'none' && s.visibility !== 'hidden');
          const controls = pop ? Array.from(pop.querySelectorAll('button, select, input:not([type="hidden"])')) : [];
          const visibleControls = controls.filter((el) => {
            const cr = el.getBoundingClientRect();
            const cs = window.getComputedStyle(el);
            return cr.width > 0 && cr.height > 0 && cs.display !== 'none' && cs.visibility !== 'hidden';
          });
          const small = visibleControls
            .filter((el) => {
              const cr = el.getBoundingClientRect();
              return cr.width < 47.5 || cr.height < 47.5;
            })
            .map((el) => ({
              id: el.id || null,
              width: el.getBoundingClientRect().width,
              height: el.getBoundingClientRect().height,
            }));
          return {
            visible,
            rect: r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height } : null,
            controlCount: visibleControls.length,
            small,
          };
        })()`,
      );
    }
    const popInteractive = await measureInteractiveControls(session);
    const popSmallOffenders = [...popInteractive.offenders];
    await clickById(session, 'btn-close-popover');
    await waitForFrames(session, 2);

    const brushPass =
      tabVal?.visible === true &&
      brushVal?.mobileOpen === true &&
      brushVal.height > 0 &&
      brushVal.height <= 0.60 * brushVal.innerHeight + 2 &&
      (brushVal.overflowY === 'auto' || brushVal.overflowY === 'scroll') &&
      brushInteractive.offenders.length === 0;
    const popoverRect = popoverVal?.rect;
    const popoverBoundsOk = Boolean(
      popoverRect &&
        popoverRect.left >= -0.5 &&
        popoverRect.top >= -0.5 &&
        popoverRect.right <= 390.5 &&
        popoverRect.bottom <= 788.5,
    );
    const popoverPass =
      popoverVal?.visible === true &&
      popoverBoundsOk &&
      popoverVal.controlCount > 0 &&
      Array.isArray(popoverVal.small) &&
      popoverVal.small.length === 0 &&
      popSmallOffenders.length === 0;
    addCheck(
      'phone-layout-and-touch',
      vp,
      'f4-capacitor',
      brushPass && popoverPass,
      {
        tabBrushes: tabVal,
        brushesSheet: { ...brushVal, pass: brushPass },
        popover: { ...popoverVal, inBounds: popoverBoundsOk, interactiveOffenders: popSmallOffenders, pass: popoverPass },
        tapCoords,
      },
      '#tab-brushes visible; #panel-brushes 60vh auto-overflow sheet with 0 controls < 47.5px; PSU popover inside [0,390]x[0,788] with controls >= 47.5px',
    );

    // Mobile touch gestures: 2-finger pinch zoom + single-touch v1 probe drag.
    await waitForFrames(session, 2);
    const gestureInit = await evaluateAuditExpression(
      session,
      `(() => {
        const canvas = document.getElementById('sim-canvas');
        const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
        const zoomEl = document.getElementById('hud-zoom');
        const badge = document.getElementById('canvas-diff-badge');
        return {
          cx: rect.left + rect.width * 0.5,
          cy: rect.top + rect.height * 0.5,
          zoom: zoomEl ? zoomEl.textContent || '' : '',
          diffState: badge ? badge.dataset.diffState || '' : '',
        };
      })()`,
    );
    const cx = Number(gestureInit?.cx);
    const cy = Number(gestureInit?.cy);
    let zoomAfter = '';
    let diffStateAfter = '';
    if (Number.isFinite(cx) && Number.isFinite(cy)) {
      await dispatchTouchPoints(session, 'touchStart', [
        { x: Math.round(cx - 30), y: Math.round(cy), id: 1 },
        { x: Math.round(cx + 30), y: Math.round(cy), id: 2 },
      ]);
      await dispatchTouchPoints(session, 'touchMove', [
        { x: Math.round(cx - 75), y: Math.round(cy), id: 1 },
        { x: Math.round(cx + 75), y: Math.round(cy), id: 2 },
      ]);
      await waitForFrames(session, 3);
      await dispatchTouchPoints(session, 'touchEnd', [
        { x: Math.round(cx - 75), y: Math.round(cy), id: 1 },
      ]);
      await dispatchTouchPoints(session, 'touchMove', [
        { x: Math.round(cx - 70), y: Math.round(cy + 20), id: 2 },
      ]);
      await waitForFrames(session, 2);
      await dispatchTouchPoints(session, 'touchEnd', [
        { x: Math.round(cx - 70), y: Math.round(cy + 20), id: 2 },
      ]);
      await waitForFrames(session, 3);
      const afterGesture = await evaluateAuditExpression(
        session,
        `(() => {
          const zoomEl = document.getElementById('hud-zoom');
          const badge = document.getElementById('canvas-diff-badge');
          return {
            zoom: zoomEl ? zoomEl.textContent || '' : '',
            diffState: badge ? badge.dataset.diffState || '' : '',
          };
        })()`,
      );
      zoomAfter = typeof afterGesture?.zoom === 'string' ? afterGesture.zoom : '';
      diffStateAfter = typeof afterGesture?.diffState === 'string' ? afterGesture.diffState : '';
    }
    const zoomStartPct = parseFloat(gestureInit?.zoom || '0');
    const zoomEndPct = parseFloat(zoomAfter || '0');
    const pinchScale = zoomStartPct > 0 ? zoomEndPct / zoomStartPct : 0;
    const pinchPass =
      pinchScale >= 1.4 &&
      diffStateAfter === 'pristine' &&
      gestureInit?.diffState === 'pristine';

    // Probe v1 drag using handoff fit-camera projection.
    await clickById(session, 'btn-fit-camera');
    await waitForFrames(session, 3);
    const dragCoords = await evaluateAuditExpression(
      session,
      `(() => {
        const canvas = document.getElementById('sim-canvas');
        const rect = canvas ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: 0, height: 0 };
        const W = rect.width;
        const H = rect.height;
        const safeW = Math.max(1, W - 24);
        const safeH = Math.max(1, H - 92);
        const safeCy = 0.5 * (48 + (H - 44));
        const fitZoom = Math.min(200, Math.max(4, 0.94 * Math.min(safeW / 38, safeH / 20)));
        const zoomEl = document.getElementById('hud-zoom');
        return {
          startX: Math.round(rect.left + W * 0.5 + (32.5 - 35) * fitZoom),
          startY: Math.round(rect.top + safeCy),
          zoom: zoomEl ? zoomEl.textContent || '' : '',
        };
      })()`,
    );
    const dragStartX = Number(dragCoords?.startX);
    const dragStartY = Number(dragCoords?.startY);
    let dragZoomAfter = '';
    let probeDelta = 0;
    let probeMoved = false;
    if (Number.isFinite(dragStartX) && Number.isFinite(dragStartY)) {
      await dispatchTouchPoints(session, 'touchStart', [
        { x: dragStartX, y: dragStartY, id: 11 },
      ]);
      await dispatchTouchPoints(session, 'touchMove', [
        { x: dragStartX - 35, y: dragStartY - 30, id: 11 },
      ]);
      await waitForFrames(session, 2);
      await dispatchTouchPoints(session, 'touchEnd', [
        { x: dragStartX - 35, y: dragStartY - 30, id: 11 },
      ]);
      await waitForFrames(session, 3);
      await sleep(40);
      const dragResult = await evaluateAuditExpression(
        session,
        `(() => {
          const zoomEl = document.getElementById('hud-zoom');
          let state = null;
          try {
            state = JSON.parse(localStorage.getItem('electron-canvas:experiment-state:v2') || 'null');
          } catch {
            state = null;
          }
          const probes = state && Array.isArray(state.probes) ? state.probes : [];
          const v1 = probes.find((p) => p && p.id === 'v1');
          return {
            zoom: zoomEl ? zoomEl.textContent || '' : '',
            ax: v1 && typeof v1.ax === 'number' ? v1.ax : null,
            ay: v1 && typeof v1.ay === 'number' ? v1.ay : null,
            hasV1: Boolean(v1),
          };
        })()`,
      );
      dragZoomAfter = typeof dragResult?.zoom === 'string' ? dragResult.zoom : '';
      if (typeof dragResult?.ax === 'number' && typeof dragResult?.ay === 'number') {
        probeMoved = true;
        probeDelta = Math.hypot(dragResult.ax - 32.5, dragResult.ay - 20);
      }
    }
    await clearOriginStorageOnAboutBlank(session, origin, timing);
    const navRes = await session.send('Page.navigate', { url: targetUrl.href });
    if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
      throw new Error(`Page.navigate failed for ${targetUrl.href}: ${navRes.errorText}`);
    }
    await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });
    if (settleMs > 0) await sleep(settleMs);
    currentPreset = DEFAULT_AUDIT_PRESET;

    const dragPass =
      probeMoved &&
      probeDelta > 1.5 &&
      dragZoomAfter === dragCoords?.zoom;
    addCheck(
      'mobile-touch-gestures',
      vp,
      'f4-capacitor',
      pinchPass && dragPass,
      {
        pinch: {
          zoomBefore: gestureInit?.zoom ?? '',
          zoomAfter,
          scale: Math.round(pinchScale * 1000) / 1000,
          diffBefore: gestureInit?.diffState ?? '',
          diffAfter: diffStateAfter,
          pass: pinchPass,
        },
        probeDrag: {
          dragCoords,
          zoomAfter: dragZoomAfter,
          probeDelta: Math.round(probeDelta * 1000) / 1000,
          probeMoved,
          pass: dragPass,
        },
      },
      '2-finger pinch scales #hud-zoom >= 1.4x while dataset.diffState === pristine; 1-finger v1 probe drag moves > 1.5 sites at unchanged zoom',
    );
  };

  for (const vp of AUDIT_LAYOUT_VIEWPORTS) {
    await setAuditViewport(vp);
    if (currentPreset !== DEFAULT_AUDIT_PRESET) {
      await switchPreset(DEFAULT_AUDIT_PRESET);
    }
    if (settleMs > 0) await sleep(settleMs);
    await captureScreenshot(vp);
    const isPhone = vp.width <= 768;
    const isDesktopWide = vp.width === 1920;

    const appReadyVal = await evaluateAuditExpression(
      session,
      `(() => {
        const overlay = document.getElementById('boot-loading-overlay');
        return {
          appReady: document.documentElement.dataset.appReady === '1',
          bootHidden: overlay ? overlay.hidden === true : false,
        };
      })()`,
    );
    addCheck(
      'app-ready',
      vp,
      null,
      appReadyVal?.appReady === true && appReadyVal?.bootHidden === true,
      { appReady: Boolean(appReadyVal?.appReady), bootHidden: Boolean(appReadyVal?.bootHidden) },
      "dataset.appReady === '1' && #boot-loading-overlay.hidden === true",
    );

    if (vp.width === 1920) {
      const bandVal = await evaluateAuditExpression(
        session,
        `(() => {
          const el = document.getElementById('band-t1');
          if (!el) return { present: false, height: 0, top: 0, bottom: 0 };
          const r = el.getBoundingClientRect();
          return { present: true, height: r.height, top: r.top, bottom: r.bottom };
        })()`,
      );
      addCheck(
        'band-t1-inside-safe-rect',
        vp,
        null,
        bandVal?.present === true &&
          typeof bandVal.height === 'number' &&
          bandVal.height <= 36,
        {
          present: Boolean(bandVal?.present),
          height: bandVal?.height ?? null,
          top: bandVal?.top ?? null,
          bottom: bandVal?.bottom ?? null,
        },
        'height <= 36 px (expected 34 px)',
      );
    }

    if (vp.width === 1920) {
      const scopeVal = await evaluateAuditExpression(
        session,
        `(() => {
          const dock = document.getElementById('scope-dock');
          const bandBtn = document.getElementById('btn-dock-band');
          const scopeBtn = document.getElementById('btn-dock-scope');
          const height = dock ? dock.getBoundingClientRect().height : 0;
          const ids = ['btn-scope-yt', 'btn-scope-xy', 'btn-scope-ghost', 'scope-avg-select', 'scope-timediv-select'];
          const labels = Array.from(document.querySelectorAll('#scope-controls .scope-ctrl-label'));
          if (bandBtn) bandBtn.click();
          const bandEls = ids.map((id) => document.getElementById(id)).filter(Boolean);
          const bandHidden = bandEls.length === ids.length && bandEls.every((el) => el.hidden === true);
          const bandDisplayNone = bandEls.length === ids.length && [...bandEls, ...labels].every((el) => el.hidden === true && window.getComputedStyle(el).display === 'none');
          const bandLabelsHidden = labels.length > 0 && labels.every((el) => el.hidden === true);
          if (scopeBtn) scopeBtn.click();
          const scopeEls = ids.map((id) => document.getElementById(id)).filter(Boolean);
          const restoredHidden = scopeEls.length === ids.length && scopeEls.every((el) => el.hidden === false);
          const labelsRestored = labels.length > 0 && labels.every((el) => el.hidden === false);
          return { present: !!dock, height, bandHidden, bandDisplayNone, bandLabelsHidden, labelsCount: labels.length, restoredHidden, labelsRestored };
        })()`,
      );
      const scopePass =
        scopeVal?.present === true &&
        typeof scopeVal.height === 'number' &&
        scopeVal.height >= 167 &&
        scopeVal.height <= 171 &&
        scopeVal.bandHidden === true &&
        scopeVal.bandDisplayNone === true &&
        scopeVal.bandLabelsHidden === true &&
        scopeVal.restoredHidden === true &&
        scopeVal.labelsRestored === true;
      addCheck(
        'scope-dock-geometry',
        vp,
        null,
        scopePass,
        {
          height: scopeVal?.height ?? null,
          bandHidden: Boolean(scopeVal?.bandHidden),
          bandDisplayNone: Boolean(scopeVal?.bandDisplayNone),
          bandLabelsHidden: Boolean(scopeVal?.bandLabelsHidden),
          labelsCount: scopeVal?.labelsCount ?? 0,
          restoredHidden: Boolean(scopeVal?.restoredHidden),
          labelsRestored: Boolean(scopeVal?.labelsRestored),
        },
        'height in [167, 171] and scope-only controls hidden on Band then restored on Scope',
      );
    }

    if (vp.width === 1280) {
      const teacherVal = await evaluateAuditExpression(
        session,
        `(() => {
          const btn = document.getElementById('btn-teacher-toggle');
          const drawer = document.getElementById('teacher-drawer');
          const center = document.getElementById('center-column');
          if (!btn) return { present: false, open: false, centerWidth: 0, closed: false };
          btn.click();
          const open = drawer ? drawer.hidden === false : false;
          const centerWidth = center ? center.getBoundingClientRect().width : 0;
          btn.click();
          const closed = drawer ? drawer.hidden === true : false;
          return { present: true, open, centerWidth, closed };
        })()`,
      );
      addCheck(
        'mid-desktop-teacher-overlay',
        vp,
        null,
        teacherVal?.present === true &&
          teacherVal.open === true &&
          typeof teacherVal.centerWidth === 'number' &&
          teacherVal.centerWidth >= 700 &&
          teacherVal.closed === true,
        {
          open: Boolean(teacherVal?.open),
          centerWidth: teacherVal?.centerWidth ?? null,
          closed: Boolean(teacherVal?.closed),
        },
        '#teacher-drawer open && #center-column width >= 700 px',
      );
    }

    if (vp.width === 1920 || vp.width === 390) {
      const check7 = await measureTopBarDiffStates();
      const { liveHash, statesMeasured, baseFetched } = check7;
      const phone = vp.width === 390;
      const heightValid = (v) =>
        typeof v?.barHeight === 'number' &&
        (phone ? v.barHeight >= 47 && v.barHeight <= 49 : v.barHeight >= 43 && v.barHeight <= 45);
      const liveHashValid = /^[0-9a-f]{8}$/.test(liveHash);
      const pristine = statesMeasured.pristine;
      const pristinePass = phone
        ? pristine?.diffState === 'pristine' &&
          pristine?.badgeHidden === true &&
          typeof pristine?.selectWidth === 'number' &&
          pristine.selectWidth >= 96 &&
          pristine?.contained === true &&
          Array.isArray(pristine?.overlaps) &&
          pristine.overlaps.length === 0 &&
          pristine?.smallControlCount === 0 &&
          typeof pristine?.controlCount === 'number' &&
          pristine.controlCount > 0
        : pristine?.diffState === 'pristine' &&
          pristine?.badgeHidden === true &&
          typeof pristine?.selectWidth === 'number' &&
          pristine.selectWidth >= 96;
      const visiblePass = (stateName) => {
        const m = statesMeasured[stateName];
        const basePass =
          m?.diffState === stateName &&
          m?.badgeHidden === false &&
          typeof m?.selectWidth === 'number' &&
          m.selectWidth >= 96 &&
          m?.contained === true &&
          Array.isArray(m?.overlaps) &&
          m.overlaps.length === 0 &&
          typeof m?.childCount === 'number' &&
          m.childCount > 0;
        if (!phone) return basePass;
        return (
          basePass &&
          m?.badgeVisible === true &&
          typeof m.badgeWidth === 'number' &&
          m.badgeWidth >= 47.5 &&
          typeof m.badgeHeight === 'number' &&
          m.badgeHeight >= 47.5 &&
          m?.smallControlCount === 0
        );
      };
      const statesPass =
        baseFetched &&
        liveHashValid &&
        heightValid(pristine) &&
        heightValid(statesMeasured.edited) &&
        heightValid(statesMeasured.outdated) &&
        heightValid(statesMeasured.unknown) &&
        pristinePass &&
        visiblePass('edited') &&
        visiblePass('outdated') &&
        visiblePass('unknown');
      addCheck(
        'top-bar-height-and-diff-states',
        vp,
        null,
        statesPass,
        {
          liveHash,
          liveHashValid,
          topBarHeight: pristine?.barHeight ?? null,
          states: statesMeasured,
          baseFetched: Boolean(baseFetched),
        },
        phone
          ? '#top-bar height in [47, 49]; pristine hidden with select >= 96 px; edited/outdated/unknown badge >= 47.5x47.5 px, non-overlapping, contained, select >= 96 px, 0 controls < 47.5px'
          : '#top-bar height in [43, 45]; pristine hidden with select >= 96 px; edited/outdated/unknown non-overlapping, contained, select >= 96 px',
      );
    }

    if (vp.width === 1024) {
      await measureTabletOverlayDrawers(vp);
    }

    if (vp.width === 1920 || vp.width === 1366 || vp.width === 1280) {
      const teacherLayersVal = await measureTeacherAllLayersTextClipping();
      addCheck(
        'no-text-clipping',
        vp,
        DEFAULT_AUDIT_PRESET,
        teacherLayersVal.checked >= 10 &&
          teacherLayersVal.visibleRows >= 10 &&
          teacherLayersVal.offenders.length === 0,
        { teacherLayers: teacherLayersVal },
        'Teacher-unlocked all-10-layers .layer-grid .layer-info scrollWidth <= clientWidth + 1',
      );
    }

    if (isPhone) {
      await runPhoneL02Check(vp);
    }

    const presetOrder = [];
    for (const p of [
      DEFAULT_AUDIT_PRESET,
      ...presets,
      ...(vp.width === 1920 ? AUDIT_CALLOUT_PRESETS : []),
    ]) {
      if (!presetOrder.includes(p)) presetOrder.push(p);
    }
    for (const preset of presetOrder) {
      if (currentPreset !== preset) await switchPreset(preset);
      if (presets.includes(preset)) {
        const hiddenVal = await evaluateAuditExpression(
          session,
          `(() => {
            const offenders = [];
            for (const el of document.querySelectorAll('[hidden]')) {
              const r = el.getBoundingClientRect();
              if (r.width > 0 && r.height > 0) {
                offenders.push(el.id ? '#' + el.id : el.tagName.toLowerCase());
              }
            }
            return { visibleHiddenCount: offenders.length, offenders: offenders.slice(0, 10) };
          })()`,
        );
        addCheck(
          'no-visible-hidden',
          vp,
          preset,
          hiddenVal?.visibleHiddenCount === 0,
          {
            visibleHiddenCount: hiddenVal?.visibleHiddenCount ?? -1,
            offenders: hiddenVal?.offenders ?? [],
          },
          '0 elements matching [hidden] have width > 0 and height > 0',
        );

        const sidebarOverflowViewports = vp.width === 1920 || vp.width === 1366 || vp.width === 1280;
        if (sidebarOverflowViewports) {
          const overflowVal = await evaluateAuditExpression(
            session,
            `(() => {
              const params = document.getElementById('panel-params');
              const brushes = document.getElementById('panel-brushes');
              const p = params ? { scrollWidth: params.scrollWidth, clientWidth: params.clientWidth } : null;
              const b = brushes ? { scrollWidth: brushes.scrollWidth, clientWidth: brushes.clientWidth } : null;
              return { panelParams: p, panelBrushes: b };
            })()`,
          );
          const overflowPass =
            overflowVal?.panelParams &&
            overflowVal.panelParams.scrollWidth <= overflowVal.panelParams.clientWidth &&
            overflowVal?.panelBrushes &&
            overflowVal.panelBrushes.scrollWidth <= overflowVal.panelBrushes.clientWidth;
          addCheck(
            'no-sidebar-overflow',
            vp,
            preset,
            overflowPass,
            {
              panelParams: overflowVal?.panelParams ?? null,
              panelBrushes: overflowVal?.panelBrushes ?? null,
            },
            'panel-params and panel-brushes scrollWidth <= clientWidth',
          );
        }

        if (vp.width === 1920) {
          const pillsVal = await evaluateAuditExpression(
            session,
            `(() => {
              const pills = Array.from(document.querySelectorAll('.step-pill'));
              const visible = pills.filter((el) => {
                const r = el.getBoundingClientRect();
                const s = window.getComputedStyle(el);
                return r.width > 0 && r.height > 0 && s.display !== 'none' && s.visibility !== 'hidden';
              });
              const offenders = [];
              let maxOverflow = 0;
              for (const el of visible) {
                const overflow = el.scrollWidth - el.clientWidth;
                if (overflow > maxOverflow) maxOverflow = overflow;
                if (overflow > 1) {
                  offenders.push({ text: el.textContent, scrollWidth: el.scrollWidth, clientWidth: el.clientWidth });
                }
              }
              return { visibleCount: visible.length, maxOverflow, offenders };
            })()`,
          );
          const pillsPass =
            Array.isArray(pillsVal?.offenders) && pillsVal.offenders.length === 0;
          addCheck(
            'no-clipped-step-pills',
            vp,
            preset,
            pillsPass,
            {
              visibleCount: pillsVal?.visibleCount ?? 0,
              maxOverflow: pillsVal?.maxOverflow ?? null,
              offenders: pillsVal?.offenders ?? [],
            },
            'every visible .step-pill scrollWidth <= clientWidth + 1',
          );

          const statusVal = await evaluateAuditExpression(
            session,
            `(() => {
              const el = document.getElementById('status-bar');
              const text = el ? (el.textContent || '') : '';
              return {
                present: Boolean(el),
                text,
                hasPhi: text.includes('φ = — V'),
                hasE: text.includes('|E| = — V/cell'),
              };
            })()`,
          );
          addCheck(
            'no-gpu-status-placeholder',
            vp,
            preset,
            statusVal?.present === true &&
              statusVal.hasPhi !== true &&
              statusVal.hasE !== true,
            {
              present: Boolean(statusVal?.present),
              hasPhiPlaceholder: Boolean(statusVal?.hasPhi),
              hasEPlaceholder: Boolean(statusVal?.hasE),
              text: typeof statusVal?.text === 'string' ? statusVal.text : '',
            },
            "#status-bar does not contain 'φ = — V' or '|E| = — V/cell'",
          );
        }

        let clippingSelectors = null;
        if (vp.width === 1920 || vp.width === 1366 || vp.width === 1280) {
          clippingSelectors = ['.layer-grid .layer-info', '.step-pill', '#band-t1', '#scope-header'];
        } else if (vp.width === 1024) {
          clippingSelectors = ['.step-pill', '#band-t1', '#scope-header'];
        } else if (vp.width === 390) {
          clippingSelectors = ['#scope-header'];
        }
        if (clippingSelectors) {
          const clipVal = await measureTextClipping(clippingSelectors);
          addCheck(
            'no-text-clipping',
            vp,
            preset,
            clipVal.offenders.length === 0,
            {
              selectors: clippingSelectors,
              checked: clipVal.checked,
              offenders: clipVal.offenders,
            },
            `${clippingSelectors.join(', ')} visible elements satisfy scrollWidth <= clientWidth + 1`,
          );
        }
      }
      if (vp.width === 1920 && AUDIT_CALLOUT_PRESETS.includes(preset)) {
        const calloutVal = await evaluateAuditExpression(
          session,
          `(() => {
            const banner = document.getElementById('guidance-banner');
            return {
              present: Boolean(banner),
              overlapsProtect: banner && banner.dataset ? (banner.dataset.overlapsProtect ?? null) : null,
            };
          })()`,
        );
        addCheck(
          'callout-no-circuit-overlap',
          vp,
          preset,
          calloutVal?.present === true && calloutVal.overlapsProtect === '0',
          {
            present: Boolean(calloutVal?.present),
            overlapsProtect: calloutVal?.overlapsProtect ?? null,
          },
          "#guidance-banner.dataset.overlapsProtect === '0' on step 0",
        );
      }
    }

    if (vp.width === 1920 || vp.width === 1280 || vp.width === 390) {
      const maxBannerHeight = vp.width === 390 ? 104 : 36;
      const entryVal = await evaluateAuditExpression(
        session,
        `(() => {
          const banner = document.getElementById('entry-banner');
          const dismissBtn = document.getElementById('btn-entry-dismiss');
          const scopeDock = document.getElementById('scope-dock');
          const tabBar = document.getElementById('mobile-tab-bar');
          if (!banner || !dismissBtn) {
            return { present: false, visibleBefore: false };
          }
          const rectBefore = banner.getBoundingClientRect();
          const visibleBefore = banner.hidden === false && rectBefore.height > 0;
          const heightBefore = rectBefore.height;
          const scrollW = banner.scrollWidth;
          const clientW = banner.clientWidth;
          const scopeBottom = scopeDock ? scopeDock.getBoundingClientRect().bottom : 0;
          const tabBarBottom = tabBar && getComputedStyle(tabBar).display !== 'none'
            ? tabBar.getBoundingClientRect().bottom
            : 0;
          const vh = window.innerHeight;
          const storageBefore = window.localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
          dismissBtn.click();
          const dismissedVal = window.localStorage.getItem(${JSON.stringify(ENTRY_BANNER_DISMISSED_KEY)});
          const storageAfter = window.localStorage.getItem(${JSON.stringify(STORAGE_KEY)});
          const hiddenAfter = banner.hidden === true;
          window.localStorage.removeItem(${JSON.stringify(ENTRY_BANNER_DISMISSED_KEY)});
          banner.hidden = false;
          return {
            present: true,
            visibleBefore,
            heightBefore,
            scrollW,
            clientW,
            scopeBottom,
            tabBarBottom,
            vh,
            storageBefore,
            dismissedVal,
            storageAfter,
            hiddenAfter,
          };
        })()`,
      );
      const entryPass =
        entryVal?.present === true &&
        entryVal.visibleBefore === true &&
        entryVal.heightBefore <= maxBannerHeight &&
        entryVal.scrollW <= entryVal.clientW + 1 &&
        entryVal.scopeBottom <= entryVal.vh + 1 &&
        entryVal.tabBarBottom <= entryVal.vh + 1 &&
        entryVal.dismissedVal === '1' &&
        entryVal.storageAfter === null &&
        entryVal.hiddenAfter === true;
      addCheck(
        'entry-banner-and-viewport-fit',
        vp,
        undefined,
        entryPass,
        entryVal ?? null,
        `#entry-banner visible on clean load, height <= ${maxBannerHeight}px, scrollWidth <= clientWidth + 1, dock/tabBar bottom <= innerHeight + 1, dismiss sets ENTRY_BANNER_DISMISSED_KEY='1' with STORAGE_KEY===null`,
      );
    }

    if (vp.width === 1366 || vp.width === 1280 || vp.width === 1024 || vp.width === 390) {
      const avgVal = await evaluateAuditExpression(
        session,
        `(() => {
          const dock = document.getElementById('scope-dock');
          const toggle = document.getElementById('btn-toggle-scope');
          const sel = document.getElementById('scope-avg-select');
          if (!sel) return { present: false, pass: false };
          const wasCollapsed = Boolean(dock && dock.classList.contains('collapsed'));
          if (wasCollapsed && toggle) toggle.click();
          const rect = sel.getBoundingClientRect();
          const cs = getComputedStyle(sel);
          const padL = parseFloat(cs.paddingLeft) || 0;
          const padR = parseFloat(cs.paddingRight) || 0;
          const opt = sel.options && sel.selectedIndex >= 0 ? sel.options[sel.selectedIndex] : null;
          const labelText = opt ? (opt.textContent || '') : '';
          const canvas = document.createElement('canvas');
          const ctx = canvas.getContext('2d');
          let textWidth = labelText.length * 7;
          if (ctx) {
            ctx.font = cs.font || (cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily);
            textWidth = ctx.measureText(labelText).width;
          }
          const requiredWidth = textWidth + padL + padR - 2;
          if (wasCollapsed && toggle) toggle.click();
          return {
            present: true,
            labelText,
            width: rect.width,
            requiredWidth,
            textWidth,
            padL,
            padR,
            pass: rect.width >= requiredWidth,
          };
        })()`,
      );
      addCheck(
        'scope-avg-select-unclipped',
        vp,
        undefined,
        avgVal?.present === true && avgVal.pass === true,
        avgVal ?? null,
        '#scope-avg-select width >= canvasMeasureText(selectedOption) + paddingLeft + paddingRight - 2',
      );
    }

    if (isPhone) {
      if (currentPreset !== 'f4-capacitor') {
        await switchPreset('f4-capacitor');
      }
      if (settleMs > 0) await sleep(settleMs);
      await runPhoneF4Checks(vp);
    }
  }

  await clearOriginStorageOnAboutBlank(session, origin, timing);
  const ok = checks.every((c) => c.pass) && errors.length === 0;
  return {
    audit: {
      ok,
      viewports: AUDIT_LAYOUT_VIEWPORTS.map((v) => ({ width: v.width, height: v.height })),
      checks,
    },
    screenshots,
  };
}

const WS_STARTUP_RETRY_DELAYS_MS = Object.freeze([50, 100, 200]);

/**
 * Creates the default transport backed by Node's built-in `fetch`, `WebSocket`, and `fs`.
 */
export function createDefaultTransport(opts = {}) {
  const WS = opts.WebSocketImpl ?? WebSocket;
  const wait = opts.sleepImpl ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const retryDelaysMs = opts.retryDelaysMs ?? WS_STARTUP_RETRY_DELAYS_MS;
  const wsOpenState = WS.OPEN ?? 1;
  const wsConnectingState = WS.CONNECTING ?? 0;

  return {
    async httpRequest(method, url) {
      assertLoopback127(url, 'CDP HTTP URL');
      const res = await fetch(url, { method });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(`CDP HTTP ${method} ${url} failed (${res.status}): ${text.slice(0, 200)}`);
      }
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        json = undefined;
      }
      return { status: res.status, text, json };
    },

    async connectWebSocket(wsUrl) {
      assertLoopback127(wsUrl, 'webSocketDebuggerUrl', true);
      const maxAttempts = retryDelaysMs.length + 1;
      let ws = null;
      let lastError = null;
      for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const candidate = new WS(wsUrl);
        let opened = false;
        try {
          await new Promise((resolve, reject) => {
            let settled = false;
            const onOpen = () => {
              if (settled) return;
              settled = true;
              opened = true;
              cleanup();
              resolve();
            };
            const onError = (ev) => {
              if (settled) return;
              settled = true;
              cleanup();
              reject(new Error(`WebSocket connection error for ${wsUrl}: ${String(ev?.message ?? 'error')}`));
            };
            const onClose = () => {
              if (settled) return;
              settled = true;
              cleanup();
              reject(new Error(`WebSocket closed before opening for ${wsUrl}`));
            };
            const cleanup = () => {
              candidate.removeEventListener('open', onOpen);
              candidate.removeEventListener('error', onError);
              candidate.removeEventListener('close', onClose);
            };
            candidate.addEventListener('open', onOpen);
            candidate.addEventListener('error', onError);
            candidate.addEventListener('close', onClose);
          });
          ws = candidate;
          break;
        } catch (err) {
          lastError = err instanceof Error ? err : new Error(String(err));
          if (opened || attempt >= maxAttempts - 1) throw lastError;
          await wait(retryDelaysMs[attempt]);
        }
      }
      if (!ws) throw lastError ?? new Error(`WebSocket closed before opening for ${wsUrl}`);

      const listeners = [];
      const pending = new Map();
      let nextId = 1;

      ws.addEventListener('message', (ev) => {
        let msg;
        try {
          const text = typeof ev.data === 'string' ? ev.data : Buffer.from(ev.data).toString('utf8');
          msg = JSON.parse(text);
        } catch {
          return;
        }
        if (msg && typeof msg.id === 'number') {
          const entry = pending.get(msg.id);
          if (!entry) return;
          pending.delete(msg.id);
          if (msg.error) {
            entry.reject(new Error(`CDP ${entry.method} failed: ${msg.error.message || JSON.stringify(msg.error)}`));
          } else {
            entry.resolve(msg.result ?? {});
          }
        } else if (msg && typeof msg.method === 'string') {
          for (const listener of listeners) {
            listener(msg.method, msg.params ?? {});
          }
        }
      });

      const rejectAllPending = (reason) => {
        for (const [, entry] of pending) {
          entry.reject(new Error(reason));
        }
        pending.clear();
      };

      ws.addEventListener('close', () => rejectAllPending('WebSocket closed'));
      ws.addEventListener('error', () => rejectAllPending('WebSocket error'));

      return {
        onEvent(listener) {
          listeners.push(listener);
        },
        send(method, params = {}) {
          if (ws.readyState !== wsOpenState) {
            return Promise.reject(new Error(`Cannot send ${method}: WebSocket is not open`));
          }
          const id = nextId++;
          return new Promise((resolve, reject) => {
            pending.set(id, { method, resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        async close() {
          if (ws.readyState === wsOpenState || ws.readyState === wsConnectingState) {
            await new Promise((resolve) => {
              ws.addEventListener('close', () => resolve(), { once: true });
              ws.close();
            });
          }
        },
      };
    },

    async writeFile(filePath, data) {
      fs.mkdirSync(path.dirname(filePath), { recursive: true });
      fs.writeFileSync(filePath, data);
    },

    async sleep(ms) {
      await new Promise((resolve) => setTimeout(resolve, ms));
    },

    now() {
      return Date.now();
    },
  };
}

async function waitForFallbackReady(session, { timeoutMs, pollIntervalMs, sleep, now }) {
  const start = now();
  while (true) {
    const raw = await session.send('Runtime.evaluate', {
      expression: `(() => {
        const fallback = document.getElementById('webgpu-fallback');
        const boot = document.getElementById('boot-loading-overlay');
        const fallbackDisplay = fallback ? window.getComputedStyle(fallback).display : 'none';
        const bootHidden = boot ? boot.hidden === true : false;
        const webgpuFallback = document.documentElement.dataset.webgpuFallback === '1';
        const appReady = document.documentElement.dataset.appReady === '1';
        return { fallbackDisplay, bootHidden, webgpuFallback, appReady };
      })()`,
      returnByValue: true,
    });
    const value = raw?.result?.value;
    if (
      value?.webgpuFallback === true &&
      value.fallbackDisplay !== 'none' &&
      value.bootHidden === true &&
      value.appReady !== true
    ) {
      return value;
    }
    if (now() - start >= timeoutMs) {
      throw new Error(
        `Timed out after ${timeoutMs} ms waiting for dataset.webgpuFallback === '1' and #webgpu-fallback visibility`,
      );
    }
    await sleep(pollIntervalMs);
  }
}

async function runFallbackAudit(session, options) {
  const { outDir, label, viewports, settleMs, sleep, writeFile, errors } = options;
  const checks = [];
  const screenshots = [];
  const addCheck = (id, vp, pass, measured, limit) => {
    checks.push({
      id,
      viewport: `${vp.width}x${vp.height}`,
      pass: Boolean(pass),
      measured,
      limit,
    });
  };

  const desktopVp = viewports[0] ?? { width: 1920, height: 1080 };
  const phoneVp = viewports[1] ?? { width: 390, height: 844 };

  await session.send('Emulation.setTouchEmulationEnabled', { enabled: false });
  await session.send('Emulation.setDeviceMetricsOverride', {
    width: desktopVp.width,
    height: desktopVp.height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  if (settleMs > 0) await sleep(settleMs);

  const readyVal = await evaluateAuditExpression(
    session,
    `(() => {
      const fb = document.getElementById('webgpu-fallback');
      const boot = document.getElementById('boot-loading-overlay');
      const legal = document.getElementById('webgpu-fallback-legal');
      const legalRect = legal ? legal.getBoundingClientRect() : null;
      return {
        webgpuFallback: document.documentElement.dataset.webgpuFallback || null,
        appReady: document.documentElement.dataset.appReady || null,
        bootHidden: boot ? boot.hidden === true : false,
        fallbackDisplay: fb ? getComputedStyle(fb).display : 'none',
        legalVisible: Boolean(legalRect && legalRect.width > 0 && legalRect.height > 0),
      };
    })()`,
  );
  addCheck(
    'fallback-ready',
    desktopVp,
    readyVal?.webgpuFallback === '1' &&
      readyVal.appReady !== '1' &&
      readyVal.bootHidden === true &&
      readyVal.fallbackDisplay === 'flex' &&
      readyVal.legalVisible === true,
    readyVal ?? null,
    "dataset.webgpuFallback==='1', dataset.appReady!=='1', #boot-loading-overlay hidden, #webgpu-fallback flex, #webgpu-fallback-legal visible",
  );

  const pathwaysVal = await evaluateAuditExpression(
    session,
    `(() => {
      const sel = document.getElementById('fallback-preset-select');
      if (!sel) return { present: false, optgroups: 0, options: 0 };
      return {
        present: true,
        optgroups: sel.querySelectorAll('optgroup').length,
        options: sel.querySelectorAll('option').length,
      };
    })()`,
  );
  addCheck(
    'fallback-pathways',
    desktopVp,
    pathwaysVal?.present === true && pathwaysVal.optgroups === 5 && pathwaysVal.options === 14,
    pathwaysVal ?? null,
    '#fallback-preset-select has 5 <optgroup> and 14 <option> elements',
  );

  const previewVal = await evaluateAuditExpression(
    session,
    `(() => {
      const canvas = document.getElementById('fallback-preview-canvas');
      const badge = document.getElementById('fallback-preview-badge');
      if (!canvas) return { present: false, width: 0, height: 0, distinctColors: 0, badgeText: '' };
      const ctx = canvas.getContext('2d');
      const colors = new Set();
      if (ctx && canvas.width > 0 && canvas.height > 0) {
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        for (let i = 0; i < data.length; i += 16) {
          colors.add((data[i] << 24) | (data[i + 1] << 16) | (data[i + 2] << 8) | data[i + 3]);
          if (colors.size >= 8) break;
        }
      }
      return {
        present: true,
        width: canvas.width,
        height: canvas.height,
        distinctColors: colors.size,
        badgeText: badge ? (badge.textContent || '') : '',
      };
    })()`,
  );
  addCheck(
    'fallback-canvas-preview',
    desktopVp,
    previewVal?.present === true &&
      previewVal.width > 0 &&
      previewVal.height > 0 &&
      previewVal.distinctColors >= 4 &&
      String(previewVal.badgeText || '').includes('Static Circuit Preview'),
    previewVal ?? null,
    'canvas width/height > 0, >= 4 distinct RGBA colors, badge contains Static Circuit Preview',
  );

  const interactVal = await evaluateAuditExpression(
    session,
    `(() => {
      const sel = document.getElementById('fallback-preset-select');
      const canvas = document.getElementById('fallback-preview-canvas');
      const callouts = document.getElementById('fallback-callouts');
      const stepBar = document.getElementById('fallback-step-bar');
      const guidance = document.getElementById('fallback-guidance');
      if (!sel || !canvas) return { present: false };
      const hashCanvas = () => {
        const ctx = canvas.getContext('2d');
        if (!ctx || canvas.width === 0 || canvas.height === 0) return 0;
        const d = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
        let h = 2166136261;
        for (let i = 0; i < d.length; i += 8) {
          h = Math.imul(h ^ d[i], 16777619) >>> 0;
        }
        return h;
      };
      sel.value = 'f1-materials-first-principles';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const hash0 = hashCanvas();
      const callout0 = callouts ? callouts.textContent || '' : '';
      const nextBtn = document.getElementById('btn-fallback-step-next');
      if (nextBtn) nextBtn.click();
      const hash1 = hashCanvas();
      const callout1 = callouts ? callouts.textContent || '' : '';
      const scriptTags = callouts ? callouts.querySelectorAll('script').length : 0;

      sel.value = 'f3-energy-through-field';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const steplessHidden = stepBar ? stepBar.hidden === true : false;
      const steplessGuidanceLen = guidance ? (guidance.textContent || '').trim().length : 0;

      sel.value = 'f8-pn-diode';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      const predCard = document.getElementById('fallback-prediction-card');
      const predVisible = predCard ? predCard.hidden === false : false;
      const opt = document.querySelector('.fallback-prediction-opt');
      if (opt) opt.click();
      const expl = document.getElementById('fallback-prediction-explanation');
      const explRevealed = expl ? expl.hidden === false && (expl.textContent || '').trim().length > 0 : false;

      sel.value = 'f2-field-before-flow';
      sel.dispatchEvent(new Event('change', { bubbles: true }));
      return {
        present: true,
        hashChanged: hash0 !== hash1,
        calloutChanged: callout0 !== callout1,
        scriptTags,
        steplessHidden,
        steplessGuidanceLen,
        predVisible,
        explRevealed,
      };
    })()`,
  );
  addCheck(
    'fallback-interaction',
    desktopVp,
    interactVal?.present === true &&
      interactVal.hashChanged === true &&
      interactVal.calloutChanged === true &&
      interactVal.scriptTags === 0 &&
      interactVal.steplessHidden === true &&
      interactVal.steplessGuidanceLen > 0 &&
      interactVal.predVisible === true &&
      interactVal.explRevealed === true,
    interactVal ?? null,
    'f1 step next changes pixel hash and callouts with 0 <script> tags; f3 hides step bar with guidance; f8 reveals prediction explanation',
  );

  for (const vp of [desktopVp, phoneVp]) {
    const isMobile = vp.width < 769;
    await session.send('Emulation.setTouchEmulationEnabled', {
      enabled: isMobile,
      ...(isMobile ? { maxTouchPoints: 5 } : {}),
    });
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      mobile: isMobile,
    });
    await evaluateAuditExpression(session, "window.dispatchEvent(new Event('resize'));");
    if (settleMs > 0) await sleep(Math.min(settleMs, 250));

    const layoutVal = await evaluateAuditExpression(
      session,
      `(() => {
        const fb = document.getElementById('webgpu-fallback');
        const small = [];
        let controlCount = 0;
        if (fb) {
          for (const el of fb.querySelectorAll('button, select, a')) {
            if (el.disabled || el.closest('[hidden]')) continue;
            const r = el.getBoundingClientRect();
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden' || r.width === 0 || r.height === 0) continue;
            controlCount++;
            if (r.width < 47.5 || r.height < 47.5) {
              small.push({ id: el.id || el.tagName, width: r.width, height: r.height });
            }
          }
        }
        return {
          fbScrollW: fb ? fb.scrollWidth : 0,
          fbClientW: fb ? fb.clientWidth : 0,
          docScrollW: document.documentElement.scrollWidth,
          innerW: window.innerWidth,
          controlCount,
          small,
        };
      })()`,
    );
    const overflowOk =
      layoutVal &&
      layoutVal.fbScrollW <= layoutVal.fbClientW + 1 &&
      layoutVal.docScrollW <= layoutVal.innerW + 1;
    const touchOk = !isMobile || (layoutVal && layoutVal.small.length === 0 && layoutVal.controlCount > 0);
    addCheck(
      'fallback-layout-and-touch',
      vp,
      Boolean(overflowOk && touchOk),
      layoutVal ?? null,
      isMobile
        ? 'no horizontal overflow and 0 visible enabled #webgpu-fallback controls < 47.5 x 47.5 px'
        : 'no horizontal overflow on #webgpu-fallback or documentElement',
    );

    const shotRes = await session.send('Page.captureScreenshot', { format: 'png' });
    const b64 = shotRes?.data;
    if (typeof b64 !== 'string' || b64.length === 0) {
      throw new Error(`Page.captureScreenshot returned empty data for ${vp.width}x${vp.height}`);
    }
    const outPath = path.posix.join(
      outDir.replace(/\\/g, '/'),
      `${label}-${vp.width}x${vp.height}.png`,
    );
    await writeFile(outPath, Buffer.from(b64, 'base64'));
    screenshots.push(outPath);
  }

  const ok = checks.every((c) => c.pass) && errors.length === 0;
  return {
    audit: {
      ok,
      viewports: [desktopVp, phoneVp].map((v) => ({ width: v.width, height: v.height })),
      checks,
    },
    screenshots,
  };
}

/**
 * Runs the reusable CDP visual check sequence against a clean `127.0.0.1` origin.
 */
export async function runVisualCheck(options = {}, transport = createDefaultTransport()) {
  const rawUrl = options.url ?? DEFAULT_URL;
  const rawCdp = options.cdp ?? DEFAULT_CDP;
  const outDir = options.outDir ?? options.out ?? DEFAULT_OUT;
  const label = options.label ?? DEFAULT_LABEL;
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const settleMs = options.settleMs ?? DEFAULT_SETTLE_MS;
  if (!Number.isFinite(settleMs) || settleMs < 0) {
    throw new Error(`Invalid settleMs value: ${String(settleMs)}`);
  }
  const pollIntervalMs = options.pollIntervalMs ?? DEFAULT_POLL_INTERVAL_MS;
  const viewports = options.viewports ?? DEFAULT_VIEWPORTS;
  const auditLayout = Boolean(options.auditLayout);
  const auditFallback = Boolean(options.auditFallback);
  const auditPresets =
    Array.isArray(options.presets) && options.presets.length > 0
      ? options.presets.map(String)
      : [...DEFAULT_AUDIT_PRESETS];

  // Validate both hostnames strictly before touching the transport.
  const targetUrl = assertLoopback127(rawUrl, '--url');
  const cdpUrl = assertLoopback127(rawCdp, '--cdp');
  const cdpBase = cdpUrl.origin;
  const origin = targetUrl.origin;

  const writeFile = transport.writeFile
    ? (p, d) => transport.writeFile(p, d)
    : (p, d) => {
        fs.mkdirSync(path.dirname(p), { recursive: true });
        fs.writeFileSync(p, d);
      };
  const sleep = transport.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const now = transport.now ?? (() => Date.now());

  const newTabRes = await transport.httpRequest('PUT', `${cdpBase}/json/new?about:blank`);
  const tabInfo = newTabRes.json ?? JSON.parse(newTabRes.text);
  const targetId = tabInfo?.id;
  const wsUrl = tabInfo?.webSocketDebuggerUrl;
  if (typeof targetId !== 'string' || !targetId || typeof wsUrl !== 'string' || !wsUrl) {
    throw new Error(`Invalid /json/new response: missing id or webSocketDebuggerUrl`);
  }

  let session = null;
  const errors = [];
  const warnings = [];
  const screenshots = [];
  let readiness = { optionCount: 0, selectedPreset: '', fallbackDisplay: 'none', appReady: false };
  let audit = null;

  try {
    assertLoopback127(wsUrl, 'webSocketDebuggerUrl', true);
    await transport.httpRequest('GET', `${cdpBase}/json/activate/${encodeURIComponent(targetId)}`);
    session = await transport.connectWebSocket(wsUrl);

    session.onEvent((method, params) => {
      if (method === 'Runtime.exceptionThrown') {
        const details = params?.exceptionDetails;
        const desc =
          details?.exception?.description ||
          details?.text ||
          'Uncaught runtime exception';
        errors.push(`[Runtime.exceptionThrown] ${String(desc).trim()}`);
      } else if (method === 'Runtime.consoleAPICalled') {
        const type = String(params?.type ?? '');
        const text = formatConsoleArgs(params?.args);
        if (type === 'error') {
          errors.push(`[console.error] ${text}`);
        } else if (type === 'warning' || type === 'warn') {
          warnings.push(`[console.warn] ${text}`);
        }
      } else if (method === 'Log.entryAdded') {
        const entry = params?.entry ?? {};
        const level = String(entry.level ?? '');
        const text = String(entry.text ?? '').trim();
        if (level === 'error') {
          errors.push(`[Log.error] ${text}`);
        } else if (level === 'warning') {
          warnings.push(`[Log.warning] ${text}`);
        }
      }
    });

    // Clear origin storage while still on about:blank so pagehide cannot re-persist state.
    await session.send('Storage.clearDataForOrigin', {
      origin,
      storageTypes: 'all',
    });

    await session.send('Runtime.enable', {});
    await session.send('Log.enable', {});
    await session.send('Page.enable', {});

    if (auditFallback) {
      await session.send('Page.addScriptToEvaluateOnNewDocument', {
        source:
          "Object.defineProperty(Navigator.prototype, 'gpu', { configurable: true, get: () => undefined });",
      });
    }

    const navRes = await session.send('Page.navigate', { url: targetUrl.href });
    if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
      throw new Error(`Page.navigate failed: ${navRes.errorText}`);
    }

    if (auditFallback) {
      const fbState = await waitForFallbackReady(session, { timeoutMs, pollIntervalMs, sleep, now });
      readiness = {
        optionCount: 0,
        selectedPreset: '',
        fallbackDisplay: fbState.fallbackDisplay,
        appReady: false,
      };
    } else {
      readiness = await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });
    }

    if (options.reload) {
      await session.send('Page.reload', {});
      if (auditFallback) {
        await waitForFallbackReady(session, { timeoutMs, pollIntervalMs, sleep, now });
      } else {
        readiness = await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });
      }
    }

    if (settleMs > 0) {
      await sleep(settleMs);
    }

    if (auditFallback) {
      const fallbackRun = await runFallbackAudit(session, {
        outDir,
        label,
        viewports,
        settleMs,
        sleep,
        writeFile,
        errors,
      });
      audit = fallbackRun.audit;
      screenshots.push(...fallbackRun.screenshots);
    } else if (auditLayout) {
      const auditRun = await runLayoutAudit(session, {
        origin,
        targetUrl,
        presets: auditPresets,
        initialPreset: readiness.selectedPreset || DEFAULT_AUDIT_PRESET,
        outDir,
        label,
        timeoutMs,
        pollIntervalMs,
        settleMs,
        sleep,
        now,
        writeFile,
        errors,
      });
      audit = auditRun.audit;
      screenshots.push(...auditRun.screenshots);
    } else {
      for (const vp of viewports) {
        const width = Number(vp.width);
        const height = Number(vp.height);
        await session.send('Emulation.setDeviceMetricsOverride', {
          width,
          height,
          deviceScaleFactor: 1,
          mobile: width < 600,
        });
        const shotRes = await session.send('Page.captureScreenshot', { format: 'png' });
        const b64 = shotRes?.data;
        if (typeof b64 !== 'string' || b64.length === 0) {
          throw new Error(`Page.captureScreenshot returned empty data for ${width}x${height}`);
        }
        const outPath = path.posix.join(outDir.replace(/\\/g, '/'), `${label}-${width}x${height}.png`);
        await writeFile(outPath, Buffer.from(b64, 'base64'));
        screenshots.push(outPath);
      }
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
      // Ignore tab close errors if target already closed.
    }
  }

  if ((auditLayout || auditFallback) && audit) {
    const fileSuffix = auditFallback ? 'fallback-audit.json' : 'audit.json';
    const auditPath = path.posix.join(outDir.replace(/\\/g, '/'), `${label}-${fileSuffix}`);
    await writeFile(auditPath, `${JSON.stringify(audit, null, 2)}\n`);
  }
  const ok = errors.length === 0 && (!audit || audit.ok);
  const exitCode = ok ? 0 : 1;
  const summary = `${ok ? 'PASS' : 'FAIL'} url=${targetUrl.href} preset=${readiness.selectedPreset || 'unknown'} options=${readiness.optionCount} screenshots=${screenshots.length} errors=${errors.length} warnings=${warnings.length}`;

  return {
    ok,
    exitCode,
    origin,
    url: targetUrl.href,
    targetId,
    optionCount: readiness.optionCount,
    selectedPreset: readiness.selectedPreset,
    screenshots,
    errors,
    warnings,
    summary,
    ...(audit ? { audit } : {}),
  };
}

const defaultSleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function defaultProbeUrl(url) {
  try {
    assertLoopback127(url, '--url');
    const res = await fetch(url, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Spawns `node scripts/serve.js --local-only`, waits for `.server-info.json` and `/` to answer,
 * and returns `{ url, pid, stop }` where `stop()` sends `SIGTERM`, waits up to 5 s, then sends `SIGKILL`,
 * and removes `.server-info.json` only if its `pid` still matches the spawned PID.
 */
export async function startOnDemandServer() {
  const child = spawn(process.execPath, [SERVE_SCRIPT, '--local-only'], {
    cwd: REPO_ROOT,
    stdio: ['ignore', 'ignore', 'ignore'],
  });
  const spawnedPid = child.pid;
  let exited = false;
  const exitPromise = new Promise((resolve) => {
    child.on('exit', () => {
      exited = true;
      resolve();
    });
    child.on('error', () => {
      exited = true;
      resolve();
    });
  });

  let stopPromise = null;
  const stop = () => {
    stopPromise ??= (async () => {
      if (!exited && spawnedPid) {
        try {
          process.kill(spawnedPid, 'SIGTERM');
        } catch {
          // Process already gone
        }
        await Promise.race([exitPromise, defaultSleep(SERVER_STOP_TIMEOUT_MS)]);
        if (!exited) {
          try {
            process.kill(spawnedPid, 'SIGKILL');
          } catch {
            // Process already gone
          }
          await Promise.race([exitPromise, defaultSleep(500)]);
        }
      }
      if (spawnedPid) {
        removeServerInfo(SERVER_INFO_FILE, spawnedPid);
      }
    })();
    return stopPromise;
  };

  try {
    const deadline = Date.now() + SERVER_READY_TIMEOUT_MS;
    let boundUrl = null;
    while (Date.now() < deadline && !exited) {
      const info = readServerInfo(SERVER_INFO_FILE);
      if (info && info.pid === spawnedPid && info.status === 'running' && Number.isInteger(info.port)) {
        const candidate = `http://127.0.0.1:${info.port}/`;
        if (await defaultProbeUrl(candidate)) {
          boundUrl = candidate;
          break;
        }
      }
      await defaultSleep(100);
    }
    if (!boundUrl) {
      throw new Error('Timed out waiting for on-demand local server (scripts/serve.js --local-only) to answer');
    }
    return { url: boundUrl, pid: spawnedPid, stop };
  } catch (err) {
    await stop();
    throw err;
  }
}

/**
 * CLI runner that parses flags, manages on-demand Chrome (`withChromeSession`) and local server (`serve.js --local-only`),
 * runs the visual check, prints paths and summary, and returns an exit code.
 */
export async function runCli(argv = process.argv.slice(2), deps = {}) {
  const stdout = deps.stdout ?? ((line) => console.log(line));
  const stderr = deps.stderr ?? ((line) => console.error(line));
  try {
    const parsed = parseArgs(argv);
    const hasExplicitCdp = argv.some((a) => String(a) === '--cdp' || String(a).startsWith('--cdp='));
    const hasExplicitUrl = argv.some((a) => String(a) === '--url' || String(a).startsWith('--url='));

    const sessionRunner =
      deps.withChromeSession ??
      (deps.transport && !deps.probeUrl && !deps.startServer
        ? async (_opts, fn) => fn(parsed.cdp)
        : withChromeSession);
    const probeUrl =
      deps.probeUrl ??
      (deps.transport && !deps.withChromeSession && !deps.startServer ? async () => true : defaultProbeUrl);
    const startServer = deps.startServer ?? startOnDemandServer;

    const executeWithCdp = async (cdpBase) => {
      let targetUrl = parsed.url;
      let spawnedServer = null;
      let unregisterServerCleanup = null;

      try {
        if (!hasExplicitUrl) {
          const alreadyUp = await probeUrl(DEFAULT_URL);
          if (!alreadyUp) {
            spawnedServer = await startServer();
            targetUrl = spawnedServer.url;
            unregisterServerCleanup = registerCleanup(() => spawnedServer.stop());
          }
        }
        return await runVisualCheck({ ...parsed, url: targetUrl, cdp: cdpBase }, deps.transport);
      } finally {
        if (unregisterServerCleanup) {
          unregisterServerCleanup();
        }
        if (spawnedServer) {
          await spawnedServer.stop();
        }
      }
    };

    const result = hasExplicitCdp
      ? await executeWithCdp(parsed.cdp)
      : await sessionRunner({ adapter: parsed.session }, executeWithCdp);

    for (const shot of result.screenshots) {
      stdout(shot);
    }
    for (const warn of result.warnings) {
      stdout(`WARN: ${warn}`);
    }
    for (const err of result.errors) {
      stderr(`ERROR: ${err}`);
    }
    if (result.audit) {
      stdout(JSON.stringify(result.audit));
    }
    if (result.ok) {
      stdout(result.summary);
    } else {
      stderr(result.summary);
    }
    return result.exitCode;
  } catch (err) {
    stderr(`FAIL: ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  runCli().then((code) => {
    process.exitCode = code;
  });
}
