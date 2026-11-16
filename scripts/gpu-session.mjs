#!/usr/bin/env node
/**
 * @module scripts/gpu-session.mjs — Runs a command or async callback against an on-demand GPU: llvmpipe in place, or a headless Windows Chrome bound to the Intel iGPU or the RTX 3070, serialized per profile and torn down on exit.
 * @scope Owns `PortBusyError`, `ChromeNotReadyError`, `WrongAdapterError`, `ChromeLockTimeoutError`, `profileFor`, `lockFileFor`, `acquireChromeLock`, `registerCleanup`, `runCleanupStack`, `signalExitCode`, `handleSignal`, `parseSessionArgs`, `chromeArguments`, `runPowerShell`, `countChromeProcesses`, `stopChromeProcesses`, `withChromeSession`, `runSession`, and the `npm run gpu:session` entry point. Passes the session to child commands through `EC_GPU_ADAPTER` and `EC_GPU_SESSION_CDP`.
 * @anti-scope Must never attach to or stop an existing Chrome on port 9222 or the manual `C:\temp\agy-webgpu-profile` profile, never use `--gpu-preference` (it has no effect), never call `process.exit` inside `withChromeSession`, and never stop a process that does not carry the session's `--user-data-dir`.
 * @invariants
 * - IF the requested port is already serving, or is 9222 without `allowOperatorPort`, THEN THE session SHALL throw `PortBusyError` (or exit 2 from `gpu:session`, which always refuses 9222) without spawning anything.
 * - BEFORE spawning or touching a profile, `withChromeSession` SHALL acquire `/tmp/electron-canvas-chrome-<lockKey>.lock` (`lockKey` defaulting to `'browser-' + adapter` when `profile` is overridden, else `<adapter>`) via a held `flock` child (re-entrant when `ELECTRON_CANVAS_CHROME_LOCK_HELD=1`), throwing `ChromeLockTimeoutError` (CLI exit 75) on timeout.
 * - THE session SHALL keep separate `C:\temp\ec-session-intel`, `C:\temp\ec-session-nvidia`, and any custom `profile` directories, so each GPU and session kind keeps its own persistent shader cache.
 * - WHEN the adapter is `nvidia`, THE session SHALL pass `--force_high_performance_gpu` alongside `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, and `--disable-backgrounding-occluded-windows`.
 * - IF the adapter Chrome reports is not the requested vendor, THEN `withChromeSession` SHALL tear down and throw `WrongAdapterError` (CLI exit 3) without running the callback or command.
 * - WHEN the callback or command finishes, throws, or a signal runs the shared LIFO cleanup stack, THE session SHALL send CDP `Browser.close` and confirm by command line that no process with its profile remains.
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ./headless_chrome_debug.sh
 */

import { spawn, spawnSync } from 'node:child_process';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const CHROME_EXE = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe';
const POWERSHELL = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const DEFAULT_PORT = 9333;
const OPERATOR_PORT = 9222;
const READY_TIMEOUT_MS = 30_000;
const CLOSE_TIMEOUT_MS = 6_000;
const VENDOR_TIMEOUT_MS = 10_000;
const POWERSHELL_TIMEOUT_MS = 8_000;
const POLL_MS = 100;
const EXIT_REFUSED = 2;
const EXIT_WRONG_ADAPTER = 3;
const EXIT_NOT_READY = 4;
const EXIT_LOCK_TIMEOUT = 75;
const ADAPTERS = ['llvmpipe', 'intel', 'nvidia'];
const CHROME_ADAPTERS = ['intel', 'nvidia'];

let hasFlock = null;
const cleanupStack = [];
let defaultSignalsRegistered = false;

export class PortBusyError extends Error {
  constructor(port, message = `[gpu-session] Port ${port} is already serving; refusing to share it.`) {
    super(message);
    this.name = 'PortBusyError';
    this.port = port;
    this.exitCode = EXIT_REFUSED;
  }
}

export class ChromeNotReadyError extends Error {
  constructor(port, message = `[gpu-session] Chrome did not answer on port ${port}.`) {
    super(message);
    this.name = 'ChromeNotReadyError';
    this.port = port;
    this.exitCode = EXIT_NOT_READY;
  }
}

export class WrongAdapterError extends Error {
  constructor(expected, actual, message = `[gpu-session] Asked for ${expected}, but Chrome reports ${actual}.`) {
    super(message);
    this.name = 'WrongAdapterError';
    this.expected = expected;
    this.actual = actual;
    this.exitCode = EXIT_WRONG_ADAPTER;
  }
}

export class ChromeLockTimeoutError extends Error {
  constructor(
    adapter,
    timeoutS,
    message = `[gpu-session] Timed out after ${timeoutS}s waiting for /tmp/electron-canvas-chrome-${adapter}.lock.`,
  ) {
    super(message);
    this.name = 'ChromeLockTimeoutError';
    this.adapter = adapter;
    this.timeoutS = timeoutS;
    this.exitCode = EXIT_LOCK_TIMEOUT;
  }
}

export const profileFor = (adapter) => `C:\\temp\\ec-session-${adapter}`;
export const lockFileFor = (adapter) => `/tmp/electron-canvas-chrome-${adapter}.lock`;

export function signalExitCode(signal) {
  if (signal === 'SIGINT') return 130;
  if (signal === 'SIGTERM') return 143;
  if (signal === 'SIGHUP') return 129;
  return 1;
}

/**
 * Pushes an async cleanup callback onto the shared LIFO cleanup stack and returns an unregister function.
 */
export function registerCleanup(fn) {
  cleanupStack.push(fn);
  return () => {
    const idx = cleanupStack.lastIndexOf(fn);
    if (idx !== -1) cleanupStack.splice(idx, 1);
  };
}

/**
 * Runs all registered cleanup callbacks in LIFO order (most recently registered first).
 */
export async function runCleanupStack() {
  const fns = cleanupStack.splice(0, cleanupStack.length).reverse();
  for (const fn of fns) {
    try {
      await fn();
    } catch {
      // Keep running remaining cleanups even if one fails.
    }
  }
}

/**
 * Runs the shared LIFO cleanup stack for a signal and returns its exit code (`130` SIGINT, `143` SIGTERM, `129` SIGHUP).
 * Calls `exitFn(code)` only when provided.
 */
export async function handleSignal(signal, exitFn) {
  await runCleanupStack();
  const code = signalExitCode(signal);
  if (exitFn) exitFn(code);
  return code;
}

function ensureProcessSignalHandlers() {
  if (defaultSignalsRegistered) return;
  defaultSignalsRegistered = true;
  for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
    process.once(sig, () => {
      void handleSignal(sig, (code) => process.exit(code));
    });
  }
}

/**
 * Holds `/tmp/electron-canvas-chrome-<adapter>.lock` via a `flock` child until `release()`.
 * Re-entrant when `ELECTRON_CANVAS_CHROME_LOCK_HELD === '1'`.
 */
export function acquireChromeLock(adapter, timeoutS = Number(process.env.GPU_LOCK_TIMEOUT ?? 600)) {
  if (process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD === '1') {
    return Promise.resolve({ ok: true, release: async () => {} });
  }
  hasFlock ??= spawnSync('sh', ['-c', 'command -v flock'], { encoding: 'utf8' }).status === 0;
  if (!hasFlock) {
    return Promise.resolve({ ok: true, release: async () => {} });
  }
  const lockFile = lockFileFor(adapter);
  return new Promise((resolve) => {
    const child = spawn(
      'flock',
      ['--timeout', String(timeoutS), '--conflict-exit-code', '75', lockFile, 'sh', '-c', 'echo locked; cat >/dev/null'],
      {
        detached: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    );
    let settled = false;
    const closed = new Promise((done) => child.on('close', (code) => done(code)));
    child.on('error', () => {
      if (!settled) {
        settled = true;
        resolve({ ok: false, release: async () => {} });
      }
    });
    closed.then(() => {
      if (!settled) {
        settled = true;
        resolve({ ok: false, release: async () => {} });
      }
    });
    child.stdout.once('data', () => {
      if (settled) return;
      settled = true;
      resolve({
        ok: true,
        release: async () => {
          try {
            child.stdin.end();
          } catch {
            // ignore
          }
          await closed;
        },
      });
    });
  });
}

export function parseSessionArgs(argv) {
  const split = argv.indexOf('--');
  const flags = split === -1 ? argv : argv.slice(0, split);
  const command = split === -1 ? [] : argv.slice(split + 1);
  let adapter = 'llvmpipe';
  let port = DEFAULT_PORT;
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] === '--adapter' && flags[i + 1]) adapter = flags[++i];
    else if (flags[i] === '--port' && flags[i + 1]) port = Number(flags[++i]);
    else throw new Error(`Unknown option ${flags[i]}.`);
  }
  if (!ADAPTERS.includes(adapter)) throw new Error(`--adapter must be one of ${ADAPTERS.join(', ')}.`);
  if (!Number.isInteger(port) || port <= 0) throw new Error('--port must be a port number.');
  if (port === OPERATOR_PORT) throw new Error("Port 9222 belongs to the operator's Chrome.");
  if (command.length === 0) throw new Error('Pass the command to run after --.');
  return { adapter, port, command };
}

export function chromeArguments(adapter, port, profile = profileFor(adapter)) {
  return [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profile}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
    '--disable-background-timer-throttling',
    '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows',
    ...(adapter === 'nvidia' ? ['--force_high_performance_gpu'] : []),
    'about:blank',
  ];
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function fetchVersion(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(500) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

function cdpCall(url, method, params = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(url);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method, params }));
    ws.onerror = () => reject(new Error(`CDP ${method} failed.`));
    // Browser.close can drop the socket before it answers.
    ws.onclose = () => resolve(null);
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data);
      if (message.id !== 1) return;
      ws.close();
      resolve(message.result);
    };
  });
}

/** Asks a page in the session which vendor `navigator.gpu` reports. 127.0.0.1 is a secure context. */
async function queryVendor(port) {
  const base = `http://127.0.0.1:${port}`;
  const tab = await (await fetch(`${base}/json/new?${encodeURIComponent(`${base}/json/version`)}`, { method: 'PUT' })).json();
  // The tab is not a secure context until it finishes loading, so a null vendor can mean "not yet".
  const deadline = Date.now() + VENDOR_TIMEOUT_MS;
  let vendor = null;
  while (vendor === null && Date.now() < deadline) {
    const result = await cdpCall(tab.webSocketDebuggerUrl, 'Runtime.evaluate', {
      expression: '(async () => (await navigator.gpu?.requestAdapter())?.info?.vendor ?? null)()',
      awaitPromise: true,
      returnByValue: true,
    });
    vendor = result?.result?.value ?? null;
    if (vendor === null) await sleep(POLL_MS);
  }
  await fetch(`${base}/json/close/${tab.id}`).catch(() => {});
  return vendor;
}

export function runPowerShell(script, timeoutMs = POWERSHELL_TIMEOUT_MS, spawnFn = spawn) {
  return new Promise((resolve) => {
    const child = spawnFn(POWERSHELL, ['-NoProfile', '-NonInteractive', '-Command', script], {
      stdio: ['ignore', 'pipe', 'ignore'],
    });
    let out = '';
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        // ignore
      }
      finish('');
    }, timeoutMs);
    timer.unref?.();
    child.stdout?.on('data', (d) => (out += d));
    child.on('error', () => finish(''));
    child.on('close', () => finish(out));
  });
}

const processFilter = (profile) => {
  if (typeof profile !== 'string' || !profile || /['"`$]/.test(profile)) {
    throw new Error(`Invalid Chrome profile path: ${String(profile)}`);
  }
  return `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${profile}*' }`;
};

export async function countChromeProcesses(profile) {
  return Number((await runPowerShell(`(${processFilter(profile)} | Measure-Object).Count`)).trim()) || 0;
}

export function stopChromeProcesses(profile) {
  return runPowerShell(`${processFilter(profile)} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`);
}

const realDeps = {
  acquireLock: acquireChromeLock,
  fetchVersion,
  queryVendor,
  spawnChrome: (args) => spawn(CHROME_EXE, args, { stdio: 'ignore', detached: true }).unref(),
  closeBrowser: (version) => cdpCall(version.webSocketDebuggerUrl, 'Browser.close').catch(() => {}),
  countProcesses: countChromeProcesses,
  stopProcesses: stopChromeProcesses,
  runCommand: (command, env) =>
    new Promise((resolve) => {
      const child = spawn(command[0], command.slice(1), { stdio: 'inherit', env: { ...process.env, ...env } });
      child.on('error', () => resolve(127));
      child.on('close', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
    }),
};

/**
 * Starts a headless Chrome session for `adapter` (`'intel' | 'nvidia'`), runs `fn(cdpBase)`,
 * and always tears down in `finally`. Never calls `process.exit`.
 */
export async function withChromeSession(
  {
    adapter,
    port = DEFAULT_PORT,
    lockTimeoutS = Number(process.env.GPU_LOCK_TIMEOUT ?? 600),
    profile,
    lockKey,
    allowOperatorPort = false,
  },
  fn,
  deps = realDeps,
  onSignal,
) {
  if (!CHROME_ADAPTERS.includes(adapter)) {
    throw new Error(`withChromeSession requires adapter "intel" or "nvidia", got "${adapter}".`);
  }
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error('--port must be a port number.');
  }
  if (port === OPERATOR_PORT && !allowOperatorPort) {
    throw new PortBusyError(port, "Port 9222 belongs to the operator's Chrome.");
  }

  const effectiveProfile = profile ?? profileFor(adapter);
  const effectiveLockKey = lockKey ?? (profile ? `browser-${adapter}` : adapter);

  const resolvedDeps = { ...realDeps, ...deps };
  const prevLockHeld = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
  const lock = await resolvedDeps.acquireLock(effectiveLockKey, lockTimeoutS);
  if (!lock.ok) {
    throw new ChromeLockTimeoutError(effectiveLockKey, lockTimeoutS);
  }
  process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = '1';

  let lockReleased = null;
  const releaseLockOnce = () => {
    lockReleased ??= (async () => {
      if (prevLockHeld === undefined) {
        delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
      } else {
        process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = prevLockHeld;
      }
      await lock.release();
    })();
    return lockReleased;
  };

  try {
    if (await resolvedDeps.fetchVersion(port)) {
      throw new PortBusyError(port);
    }

    let tornDown = null;
    let version = null;
    const teardown = () => {
      tornDown ??= (async () => {
        try {
          if (version) await Promise.race([resolvedDeps.closeBrowser(version), sleep(CLOSE_TIMEOUT_MS)]);
          const deadline = Date.now() + CLOSE_TIMEOUT_MS;
          while ((await resolvedDeps.fetchVersion(port)) && Date.now() < deadline) await sleep(POLL_MS);
          if ((await resolvedDeps.countProcesses(effectiveProfile)) > 0) {
            await resolvedDeps.stopProcesses(effectiveProfile);
            console.error(`[gpu-session] Stopped processes left on ${effectiveProfile}.`);
          }
        } finally {
          await releaseLockOnce();
        }
      })();
      return tornDown;
    };

    const unregisterCleanup = registerCleanup(teardown);
    if (onSignal) {
      onSignal((signal) => handleSignal(signal));
    } else {
      ensureProcessSignalHandlers();
    }

    try {
      resolvedDeps.spawnChrome(chromeArguments(adapter, port, effectiveProfile));
      const deadline = Date.now() + READY_TIMEOUT_MS;
      while (!version && Date.now() < deadline) {
        version = await resolvedDeps.fetchVersion(port);
        if (!version) await sleep(POLL_MS);
      }
      if (!version) {
        throw new ChromeNotReadyError(port);
      }
      const vendor = await resolvedDeps.queryVendor(port);
      if (vendor !== adapter) {
        throw new WrongAdapterError(adapter, vendor);
      }
      return await fn(`http://127.0.0.1:${port}`);
    } finally {
      unregisterCleanup();
      await teardown();
    }
  } finally {
    await releaseLockOnce();
  }
}

/** Starts the session, runs the command, always tears down, and returns the exit code. */
export async function runSession({ adapter, port, command }, deps = realDeps, onSignal) {
  if (adapter === 'llvmpipe') return deps.runCommand(command, { EC_GPU_ADAPTER: 'llvmpipe' });
  try {
    return await withChromeSession(
      { adapter, port },
      (cdpBase) => deps.runCommand(command, { EC_GPU_ADAPTER: adapter, EC_GPU_SESSION_CDP: cdpBase }),
      deps,
      onSignal,
    );
  } catch (err) {
    if (
      err instanceof PortBusyError ||
      err instanceof ChromeNotReadyError ||
      err instanceof WrongAdapterError ||
      err instanceof ChromeLockTimeoutError
    ) {
      console.error(err.message);
      return err.exitCode;
    }
    throw err;
  }
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  try {
    process.exit(await runSession(parseSessionArgs(process.argv.slice(2))));
  } catch (err) {
    console.error(`[gpu-session] ${err instanceof Error ? err.message : String(err)}`);
    process.exit(EXIT_REFUSED);
  }
}
