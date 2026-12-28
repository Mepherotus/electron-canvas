#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/cdp-visual-check.mjs — Reusable Chrome DevTools Protocol (CDP) visual check helper for clean-origin dual-viewport screenshot verification with on-demand Chrome session and local dev server management.
 * @scope Owns `DEFAULT_VIEWPORTS`, `DEFAULT_AUDIT_PRESETS`, `AUDIT_LAYOUT_VIEWPORTS`, `assertLoopback127`, `parseArgs`, `waitForAppReady`, `createDefaultTransport`, `startOnDemandServer`, `runVisualCheck`, and `runCli`.
 * @anti-scope Must never clear storage on `localhost` or any non-`127.0.0.1` origin, must never stop the operator's Chrome on port 9222 or a pre-existing dev server, must never add third-party npm dependencies (uses Node built-in `fetch` and `WebSocket`), and must never modify application source code.
 * @invariants
 * - WHEN `--url`, `--cdp`, or target `webSocketDebuggerUrl` does not have hostname `127.0.0.1`, THE helper SHALL refuse and throw before sending any request to that endpoint.
 * - WHEN running a visual check, THE helper SHALL open `about:blank` via `PUT /json/new?about:blank`, activate the tab via `GET /json/activate/<id>`, clear origin storage via `Storage.clearDataForOrigin` while still on `about:blank`, and only then navigate to `--url`.
 * - AFTER `Page.navigate` or `Page.reload`, THE helper SHALL poll until `#experiment-select` has options AND `document.documentElement.dataset.appReady === '1'` or `getComputedStyle(#webgpu-fallback).display` is not `none`, failing the run if the fallback overlay is shown or if `--timeout-ms` expires, and WHEN `--settle-ms` / `settleMs > 0` is given SHALL wait `settleMs` after readiness so async startup steps (such as `cellPatches` GPU sync) finish before `Page.captureScreenshot`.
 * - WHEN `--audit-layout` is enabled, THE helper SHALL audit desktop viewports `1920x1080` and `1280x720` across the requested `--presets` with the desktop check matrix, write `${outDir}/${label}-audit.json`, print `{ ok, viewports, checks }` JSON to stdout, and exit non-zero if any check fails or any console error occurs.
 * - WHEN `--audit-layout` drives Check 7, THE helper SHALL read `dataset.presetHash`, fetch `/lessons/f2-field-before-flow.json`, inject `STORAGE_KEY` `v: 2` edited/outdated and `v: 1` unknown payloads from the lesson JSON page, reload `/` with `waitForAppReady` per state, and clear origin storage on `about:blank` afterward.
 * - WHILE the session is active, THE helper SHALL collect `Runtime.exceptionThrown`, `console.error`, and `Log.entryAdded` (`level: 'error'`) events and exit non-zero if any occurred, while listing warnings without failing the run.
 * - WHEN the check finishes or throws after tab creation, THE helper SHALL always close the CDP session and invoke `GET /json/close/<id>` in `finally`.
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
  Object.freeze({ width: 1280, height: 720 }),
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
 * Parses CLI flags (`--url`, `--cdp`, `--out`, `--label`, `--timeout-ms`, `--settle-ms`, `--session`, `--adapter`, `--audit-layout`, `--presets`).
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

const CHECK7_MEASURE_EXPRESSION = `(() => {
  const bar = document.getElementById('top-bar');
  const badge = document.getElementById('canvas-diff-badge');
  const select = document.getElementById('experiment-select');
  const barRect = bar ? bar.getBoundingClientRect() : null;
  const selectRect = select ? select.getBoundingClientRect() : null;
  const kids = [];
  if (bar) {
    for (const el of Array.from(bar.children)) {
      const r = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (r.width > 0 && r.height > 0 && style.display !== 'none' && style.visibility !== 'hidden') {
        kids.push({ tag: el.tagName, id: el.id || null, left: r.left, top: r.top, right: r.right, bottom: r.bottom });
      }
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
  return {
    diffState: badge ? (badge.dataset.diffState || '') : '',
    badgeHidden: badge ? badge.hidden === true : false,
    selectWidth: selectRect ? selectRect.width : 0,
    barHeight: barRect ? barRect.height : 0,
    childCount: kids.length,
    overlaps,
    contained,
  };
})()`;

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

  for (const vp of AUDIT_LAYOUT_VIEWPORTS) {
    await session.send('Emulation.setDeviceMetricsOverride', {
      width: vp.width,
      height: vp.height,
      deviceScaleFactor: 1,
      mobile: vp.width < 600,
    });
    if (currentPreset !== DEFAULT_AUDIT_PRESET) {
      await switchPreset(DEFAULT_AUDIT_PRESET);
    }
    if (settleMs > 0) await sleep(settleMs);
    await captureScreenshot(vp);

    // 1. app-ready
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

    // 5. band-t1-inside-safe-rect (1920x1080 only)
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

    // 6. scope-dock-geometry (1920x1080 only)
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

    // 8. mid-desktop-teacher-overlay (1280x720 only)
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

    // 7. top-bar-height-and-diff-states (1920x1080 only)
    if (vp.width === 1920) {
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

      const heightValid = (v) =>
        typeof v?.barHeight === 'number' && v.barHeight >= 43 && v.barHeight <= 45;
      const liveHashValid = /^[0-9a-f]{8}$/.test(liveHash);
      const pristine = statesMeasured.pristine;
      const pristinePass =
        pristine?.diffState === 'pristine' &&
        pristine?.badgeHidden === true &&
        typeof pristine?.selectWidth === 'number' &&
        pristine.selectWidth >= 96;
      const visiblePass = (stateName) => {
        const m = statesMeasured[stateName];
        return (
          m?.diffState === stateName &&
          m?.badgeHidden === false &&
          typeof m?.selectWidth === 'number' &&
          m.selectWidth >= 96 &&
          m?.contained === true &&
          Array.isArray(m?.overlaps) &&
          m.overlaps.length === 0 &&
          typeof m?.childCount === 'number' &&
          m.childCount > 0
        );
      };
      const statesPass =
        Boolean(base) &&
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
          baseFetched: Boolean(base),
        },
        '#top-bar height in [43, 45]; pristine hidden with select >= 96 px; edited/outdated/unknown non-overlapping, contained, select >= 96 px',
      );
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
        // 2. no-visible-hidden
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

        // 3. no-sidebar-overflow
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

        if (vp.width === 1920) {
          // 4. no-clipped-step-pills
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

          // 10. no-gpu-status-placeholder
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
      }
      if (vp.width === 1920 && AUDIT_CALLOUT_PRESETS.includes(preset)) {
        // 9. callout-no-circuit-overlap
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

/**
 * Creates the default transport backed by Node's built-in `fetch`, `WebSocket`, and `fs`.
 */
export function createDefaultTransport() {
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
      const ws = new WebSocket(wsUrl);
      const listeners = [];
      const pending = new Map();
      let nextId = 1;

      await new Promise((resolve, reject) => {
        const onOpen = () => {
          cleanup();
          resolve();
        };
        const onError = (ev) => {
          cleanup();
          reject(new Error(`WebSocket connection error for ${wsUrl}: ${String(ev?.message ?? 'error')}`));
        };
        const onClose = () => {
          cleanup();
          reject(new Error(`WebSocket closed before opening for ${wsUrl}`));
        };
        const cleanup = () => {
          ws.removeEventListener('open', onOpen);
          ws.removeEventListener('error', onError);
          ws.removeEventListener('close', onClose);
        };
        ws.addEventListener('open', onOpen);
        ws.addEventListener('error', onError);
        ws.addEventListener('close', onClose);
      });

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
          if (ws.readyState !== WebSocket.OPEN) {
            return Promise.reject(new Error(`Cannot send ${method}: WebSocket is not open`));
          }
          const id = nextId++;
          return new Promise((resolve, reject) => {
            pending.set(id, { method, resolve, reject });
            ws.send(JSON.stringify({ id, method, params }));
          });
        },
        async close() {
          if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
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

    const navRes = await session.send('Page.navigate', { url: targetUrl.href });
    if (navRes && typeof navRes.errorText === 'string' && navRes.errorText.length > 0) {
      throw new Error(`Page.navigate failed: ${navRes.errorText}`);
    }

    readiness = await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });

    if (options.reload) {
      await session.send('Page.reload', {});
      readiness = await waitForAppReady(session, { timeoutMs, pollIntervalMs, sleep, now });
    }

    if (settleMs > 0) {
      await sleep(settleMs);
    }

    if (auditLayout) {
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

  if (auditLayout && audit) {
    const auditPath = path.posix.join(outDir.replace(/\\/g, '/'), `${label}-audit.json`);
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
