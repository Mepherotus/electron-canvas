#!/usr/bin/env node
/**
 * @module scripts/cdp-visual-check.mjs — Reusable Chrome DevTools Protocol (CDP) visual check helper for clean-origin dual-viewport screenshot verification with on-demand Chrome session and local dev server management.
 * @scope Owns `DEFAULT_VIEWPORTS`, `assertLoopback127`, `parseArgs`, `waitForAppReady`, `createDefaultTransport`, `startOnDemandServer`, `runVisualCheck`, and `runCli`.
 * @anti-scope Must never clear storage on `localhost` or any non-`127.0.0.1` origin, must never stop the operator's Chrome on port 9222 or a pre-existing dev server, must never add third-party npm dependencies (uses Node built-in `fetch` and `WebSocket`), and must never modify application source code.
 * @invariants
 * - WHEN `--url`, `--cdp`, or target `webSocketDebuggerUrl` does not have hostname `127.0.0.1`, THE helper SHALL refuse and throw before sending any request to that endpoint.
 * - WHEN running a visual check, THE helper SHALL open `about:blank` via `PUT /json/new?about:blank`, activate the tab via `GET /json/activate/<id>`, clear origin storage via `Storage.clearDataForOrigin` while still on `about:blank`, and only then navigate to `--url`.
 * - AFTER `Page.navigate` or `Page.reload`, THE helper SHALL poll until `#experiment-select` has options or `getComputedStyle(#webgpu-fallback).display` is not `none`, failing the run if the fallback overlay is shown or if `--timeout-ms` expires, and WHEN `--settle-ms` / `settleMs > 0` is given SHALL wait `settleMs` after readiness so async startup steps (such as `cellPatches` GPU sync) finish before `Page.captureScreenshot`.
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
  return { optionCount, selectedPreset, fallbackDisplay };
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
 * Parses CLI flags (`--url`, `--cdp`, `--out`, `--label`, `--timeout-ms`, `--settle-ms`, `--session`, `--adapter`).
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

    if (fallbackDisplay !== 'none') {
      throw new Error(
        `#webgpu-fallback overlay is visible (display: ${fallbackDisplay}); refusing to capture fallback screenshot`,
      );
    }

    if (optionCount > 0) {
      return { optionCount, selectedPreset, fallbackDisplay };
    }

    if (now() - start >= timeoutMs) {
      throw new Error(
        `Timed out after ${timeoutMs} ms waiting for #experiment-select options or #webgpu-fallback visibility`,
      );
    }

    await sleep(pollIntervalMs);
  }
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
  let readiness = { optionCount: 0, selectedPreset: '', fallbackDisplay: 'none' };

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

  const ok = errors.length === 0;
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
