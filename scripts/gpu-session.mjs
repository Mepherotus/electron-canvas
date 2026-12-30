#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/gpu-session.mjs — Runs a command or async callback against an on-demand GPU: llvmpipe in place, or a headless Windows Chrome bound to the Intel iGPU or the RTX 3070, serialized per profile and torn down on exit.
 * @scope Owns `PortBusyError`, `ChromeNotReadyError`, `WrongAdapterError`, `ChromeLockTimeoutError`, `profileFor`, `lockFileFor`, `metaFileFor`, `getProcessStartTime`, `isProcessAlive`, `acquireChromeLock`, `registerCleanup`, `runCleanupStack`, `signalExitCode`, `handleSignal`, `parseSessionArgs`, `chromeArguments`, `cdpCall`, `runPowerShell`, `countChromeProcesses`, `stopChromeProcesses`, `withChromeSession`, `runSession`, and the `npm run gpu:session` entry point. Passes the session to child commands through `EC_GPU_ADAPTER` and `EC_GPU_SESSION_CDP`.
 * @anti-scope Must never attach to or stop an existing Chrome on port 9222 or the manual `C:\temp\agy-webgpu-profile` profile, never use `--gpu-preference` (it has no effect), never call `process.exit` inside `withChromeSession`, and never stop a process that does not carry the session's `--user-data-dir`.
 * @invariants
 * - IF the requested port is already serving, or is 9222 without `allowOperatorPort`, THEN THE session SHALL throw `PortBusyError` (or exit 2 from `gpu:session`, which always refuses 9222) without spawning anything.
 * - BEFORE spawning or touching a profile, `withChromeSession` SHALL acquire `/tmp/electron-canvas-chrome-<lockKey>.lock` (`lockKey` defaulting to `'browser-' + adapter` when `profile` is overridden, else `<adapter>`) via a held `flock` child (re-entrant when `ELECTRON_CANVAS_CHROME_LOCK_HELD=1`), throwing `ChromeLockTimeoutError` (CLI exit 75) on timeout.
 * - THE session SHALL keep separate `C:\temp\ec-session-intel`, `C:\temp\ec-session-nvidia`, and any custom `profile` directories, so each GPU and session kind keeps its own persistent shader cache.
 * - WHEN the adapter is `nvidia`, THE session SHALL pass `--force_high_performance_gpu` alongside `--disable-background-timer-throttling`, `--disable-renderer-backgrounding`, and `--disable-backgrounding-occluded-windows`.
 * - IF the adapter Chrome reports is not the requested vendor, THEN `withChromeSession` SHALL tear down and throw `WrongAdapterError` (CLI exit 3) without running the callback or command.
 * - WHEN the callback or command finishes, throws, or a signal runs the shared LIFO cleanup stack, THE session SHALL send CDP `Browser.close` and confirm by command line that no process with its profile remains.
 * - BEFORE spawning or touching a profile, `acquireChromeLock` SHALL reap a stale `flock` holder only when the sidecar `/tmp/electron-canvas-chrome-<lockKey>.meta.json` names a dead PID (zombie-aware `/proc` liveness plus field-22 start-time guard) and the live `lockPid`'s `/proc/<pid>/cmdline` contains both `flock` and the lock file; `release()` SHALL close stdin and escalate to `SIGTERM` then `SIGKILL` on `-child.pid` after `2_000 ms` / `500 ms`.
 * - AFTER acquiring the lock, `withChromeSession` SHALL gate every sidecar read/write/remove on `Boolean(lock.metaFile)`, never reap port 9222, `C:\temp\ec-browser-intel` or `C:\temp\agy-webgpu-profile`, reap a dead-owner own-profile orphan via profile-filtered `countProcesses`/`stopProcesses` with zero CDP `Browser.close`, optionally reap a dead-owner sibling default-adapter orphan on shared port 9333 when its sidecar profile and port match, preserve a stale `.meta.json` unless recount is 0 and the port is free, and remove its own `.meta.json` only when the stored PID matches.
 * - `runSession` SHALL install signal handlers before the `llvmpipe` branch and `withChromeSession` before `acquireLock`; `runCommand` SHALL spawn its child in a detached process group and kill `-child.pid` on signal teardown or release escalation.
 * - WHEN `cdpCall` opens a CDP WebSocket, THE helper SHALL retry pre-`open` handshake `error` or `close` up to `4` total attempts (`[50, 100, 200]` ms backoff, counting `error` + `close` on the same socket as 1 attempt), SHALL perform `0` retries once `open` fires, SHALL preserve post-`open` `onclose -> resolve(null)` for `Browser.close`, and SHALL reject with the last error or `CDP <method> closed before open.` after exhausting attempts.
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ./headless_chrome_debug.sh
 */

import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const CHROME_EXE = '/mnt/c/Program Files/Google/Chrome/Application/chrome.exe';
const POWERSHELL = '/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe';
const DEFAULT_PORT = 9333;
const OPERATOR_PORT = 9222;
const OPERATOR_PROFILES = new Set(['C:\\temp\\ec-browser-intel', 'C:\\temp\\agy-webgpu-profile']);
const READY_TIMEOUT_MS = 30_000;
const CLOSE_TIMEOUT_MS = 6_000;
const VENDOR_TIMEOUT_MS = 10_000;
const POWERSHELL_TIMEOUT_MS = 8_000;
const POLL_MS = 100;
const LOCK_RELEASE_GRACE_MS = 2_000;
const LOCK_KILL_GRACE_MS = 500;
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
export const metaFileFor = (adapter) => `/tmp/electron-canvas-chrome-${adapter}.meta.json`;

function readProcStat(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return null;
  try {
    return fs.readFileSync(`/proc/${pid}/stat`, 'utf8');
  } catch {
    return null;
  }
}

/** Field 22 of `/proc/<pid>/stat` (start time in clock ticks), or null when unavailable. */
export function getProcessStartTime(pid) {
  const stat = readProcStat(pid);
  if (!stat) return null;
  const closeParen = stat.lastIndexOf(')');
  if (closeParen === -1) return null;
  const tokens = stat.slice(closeParen + 1).trim().split(/\s+/);
  const token = tokens[19];
  if (!token) return null;
  const value = Number(token);
  return Number.isFinite(value) ? value : null;
}

/** `/proc` zombie-aware liveness with optional PID-reuse start-time guard. */
export function isProcessAlive(pid, expectedStartTime = null, readStartTime = getProcessStartTime) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err.code !== 'EPERM') return false;
  }
  const stat = readProcStat(pid);
  if (!stat) return expectedStartTime == null;
  const closeParen = stat.lastIndexOf(')');
  if (closeParen === -1) return false;
  const tokens = stat.slice(closeParen + 1).trim().split(/\s+/);
  const state = tokens[0];
  if (!state || state === 'Z' || state === 'X') return false;
  if (expectedStartTime != null) {
    const actual = readStartTime(pid);
    if (actual === null || actual !== expectedStartTime) return false;
  }
  return true;
}

function readMetaFile(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writeMetaFile(file, meta) {
  const tmp = `${file}.tmp.${process.pid}`;
  fs.writeFileSync(tmp, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, file);
}

function removeMetaFile(file, expectedPid) {
  const meta = readMetaFile(file);
  if (!meta || meta.pid !== expectedPid) return false;
  try {
    fs.rmSync(file, { force: true });
    return true;
  } catch {
    return false;
  }
}

function getLockCmdline(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return '';
  try {
    return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').join(' ');
  } catch {
    return '';
  }
}

function killProcessGroup(pid, signal) {
  if (!Number.isInteger(pid) || pid <= 0) return;
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      process.kill(pid, signal);
    } catch {
      // Process already gone.
    }
  }
}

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

function installSignalHandlers(onSignal) {
  if (onSignal) {
    onSignal((signal) => handleSignal(signal));
    return;
  }
  ensureProcessSignalHandlers();
}

/**
 * Holds `/tmp/electron-canvas-chrome-<adapter>.lock` via a `flock` child until `release()`.
 * Re-entrant when `ELECTRON_CANVAS_CHROME_LOCK_HELD === '1'`. Reads the sidecar
 * `/tmp/electron-canvas-chrome-<adapter>.meta.json` first and reaps a stale `flock` holder
 * only when its dead owner's record matches a live `flock` process on the same lock file.
 */
export async function acquireChromeLock(
  adapter,
  timeoutS = Number(process.env.GPU_LOCK_TIMEOUT ?? 600),
  deps = {},
) {
  if (process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD === '1') {
    return { ok: true, release: async () => {} };
  }
  hasFlock ??= spawnSync('sh', ['-c', 'command -v flock'], { encoding: 'utf8' }).status === 0;
  if (!hasFlock) {
    return { ok: true, release: async () => {} };
  }
  const lockFile = lockFileFor(adapter);
  const metaFile = metaFileFor(adapter);
  const readMeta = deps.readMeta ?? readMetaFile;
  const readStartTime = deps.getProcessStartTime ?? getProcessStartTime;
  const readLockCmdline = deps.getLockCmdline ?? getLockCmdline;
  const alive = (pid, expectedStartTime) =>
    deps.isProcessAlive
      ? deps.isProcessAlive(pid, expectedStartTime)
      : isProcessAlive(pid, expectedStartTime, readStartTime);
  const spawnLock = deps.spawn ?? spawn;
  const meta = readMeta(metaFile);
  if (meta && Number.isInteger(meta.pid) && !alive(meta.pid, meta.pidStartTime ?? null)) {
    const lockPid = meta.lockPid;
    if (
      Number.isInteger(lockPid) &&
      lockPid !== process.pid &&
      alive(lockPid, null)
    ) {
      const cmdline = readLockCmdline(lockPid);
      if (cmdline.includes('flock') && cmdline.includes(lockFile)) {
        killProcessGroup(lockPid, 'SIGTERM');
        const deadline = Date.now() + LOCK_KILL_GRACE_MS;
        while (Date.now() < deadline && alive(lockPid, null)) await sleep(50);
        if (alive(lockPid, null)) killProcessGroup(lockPid, 'SIGKILL');
      }
    }
  }
  return new Promise((resolve) => {
    const child = spawnLock(
      'flock',
      ['--timeout', String(timeoutS), '--conflict-exit-code', '75', lockFile, 'sh', '-c', 'echo locked; cat >/dev/null'],
      {
        detached: true,
        stdio: ['pipe', 'pipe', 'ignore'],
      },
    );
    let settled = false;
    const closed = new Promise((done) => child.on('close', (code) => done(code)));
    const unregisterCleanup = registerCleanup(async () => {
      if (!child.pid) return;
      const alreadyClosed = await Promise.race([closed.then(() => true), Promise.resolve(false)]);
      if (alreadyClosed) return;
      killProcessGroup(child.pid, 'SIGTERM');
      const gone = await Promise.race([
        closed.then(() => true),
        sleep(LOCK_KILL_GRACE_MS).then(() => false),
      ]);
      if (!gone) {
        killProcessGroup(child.pid, 'SIGKILL');
        await Promise.race([closed, sleep(LOCK_KILL_GRACE_MS)]);
      }
    });
    let releasePromise = null;
    const release = () => {
      releasePromise ??= (async () => {
        try {
          child.stdin.end();
        } catch {
          // ignore
        }
        const closedOnInput = await Promise.race([
          closed.then(() => true),
          sleep(LOCK_RELEASE_GRACE_MS).then(() => false),
        ]);
        if (!closedOnInput) {
          killProcessGroup(child.pid, 'SIGTERM');
          const gone = await Promise.race([
            closed.then(() => true),
            sleep(LOCK_KILL_GRACE_MS).then(() => false),
          ]);
          if (!gone) {
            killProcessGroup(child.pid, 'SIGKILL');
            await Promise.race([closed, sleep(LOCK_KILL_GRACE_MS)]);
          }
        }
        unregisterCleanup();
      })();
      return releasePromise;
    };
    child.on('error', () => {
      if (!settled) {
        settled = true;
        unregisterCleanup();
        resolve({ ok: false, release: async () => {} });
      }
    });
    closed.then(() => {
      if (!settled) {
        settled = true;
        unregisterCleanup();
        resolve({ ok: false, release: async () => {} });
      }
    });
    child.stdout.once('data', () => {
      if (settled) return;
      settled = true;
      resolve({ ok: true, pid: child.pid, metaFile, release });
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

const CDP_RETRY_DELAYS_MS = Object.freeze([50, 100, 200]);

/**
 * Sends one CDP JSON-RPC command over WebSocket with bounded pre-`open` startup retries
 * (4 total attempts, `[50, 100, 200]` ms backoff, 1-attempt-per-socket `error`+`close` dedup,
 * 0 post-`open` retries, and preserved post-`open` `onclose -> resolve(null)` for `Browser.close`).
 */
export async function cdpCall(url, method, params = {}, opts = {}) {
  const WS = opts.WebSocketImpl ?? WebSocket;
  const wait = opts.sleepImpl ?? sleep;
  const delays = opts.retryDelaysMs ?? CDP_RETRY_DELAYS_MS;
  const maxAttempts = delays.length + 1;
  let lastError = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    let opened = false;
    try {
      return await new Promise((resolve, reject) => {
        let settled = false;
        const finishResolve = (value) => {
          if (settled) return;
          settled = true;
          resolve(value);
        };
        const finishReject = (err) => {
          if (settled) return;
          settled = true;
          reject(err);
        };
        const ws = new WS(url);
        ws.onopen = () => {
          opened = true;
          ws.send(JSON.stringify({ id: 1, method, params }));
        };
        ws.onerror = (ev) => {
          const detail = ev?.message ? `: ${String(ev.message)}` : '';
          finishReject(new Error(`CDP ${method} failed${detail}.`));
        };
        // Post-open Browser.close can drop the socket before it answers; pre-open close is a handshake failure.
        ws.onclose = () => {
          if (opened) finishResolve(null);
          else finishReject(new Error(`CDP ${method} closed before open.`));
        };
        ws.onmessage = (event) => {
          const message = JSON.parse(event.data);
          if (message.id !== 1) return;
          ws.close();
          finishResolve(message.result);
        };
      });
    } catch (err) {
      lastError = err instanceof Error ? err : new Error(String(err));
      if (opened || attempt >= maxAttempts - 1) throw lastError;
      await wait(delays[attempt]);
    }
  }
  throw lastError ?? new Error(`CDP ${method} closed before open.`);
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
  readMeta: readMetaFile,
  writeMeta: writeMetaFile,
  removeMeta: removeMetaFile,
  getProcessStartTime,
  getLockCmdline,
  fetchVersion,
  queryVendor,
  spawnChrome: (args) => spawn(CHROME_EXE, args, { stdio: 'ignore', detached: true }).unref(),
  closeBrowser: (version) => cdpCall(version.webSocketDebuggerUrl, 'Browser.close').catch(() => {}),
  countProcesses: countChromeProcesses,
  stopProcesses: stopChromeProcesses,
  runCommand: (command, env) =>
    new Promise((resolve) => {
      const child = spawn(command[0], command.slice(1), {
        stdio: 'inherit',
        env: { ...process.env, ...env },
        detached: true,
      });
      const closed = new Promise((done) => {
        child.once('close', (code, signal) => done({ code, signal }));
      });
      let unregister = null;
      const cleanup = async () => {
        if (!child.pid) return;
        if (child.exitCode !== null || child.signalCode !== null) return;
        killProcessGroup(child.pid, 'SIGTERM');
        const gone = await Promise.race([
          closed.then(() => true),
          sleep(LOCK_KILL_GRACE_MS).then(() => false),
        ]);
        if (!gone) {
          killProcessGroup(child.pid, 'SIGKILL');
          await Promise.race([closed, sleep(LOCK_KILL_GRACE_MS)]);
        }
      };
      unregister = registerCleanup(cleanup);
      child.on('error', () => {
        unregister?.();
        resolve(127);
      });
      closed.then(({ code, signal }) => {
        unregister?.();
        resolve(code ?? (signal ? 1 : 0));
      });
    }),
};

/**
 * Starts a headless Chrome session for `adapter` (`'intel' | 'nvidia'`), runs `fn(cdpBase)`,
 * and always tears down in `finally`. Never calls `process.exit`.
 */
async function withChromeSessionInternal(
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
  signalsInstalled = false,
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

  if (!signalsInstalled) installSignalHandlers(onSignal);

  const effectiveProfile = profile ?? profileFor(adapter);
  const effectiveLockKey = lockKey ?? (profile ? `browser-${adapter}` : adapter);
  const resolvedDeps = { ...realDeps, ...deps };
  const prevLockHeld = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
  const lock = await resolvedDeps.acquireLock(effectiveLockKey, lockTimeoutS);
  if (!lock.ok) {
    throw new ChromeLockTimeoutError(effectiveLockKey, lockTimeoutS);
  }
  const lockMetaFile = lock.metaFile ?? null;

  let lockReleased = null;
  const releaseLockOnce = () => {
    lockReleased ??= (async () => {
      if (prevLockHeld === undefined) {
        delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
      } else {
        process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = prevLockHeld;
      }
      if (lockMetaFile) {
        try {
          resolvedDeps.removeMeta(lockMetaFile, process.pid);
        } catch {
          // Best effort on release.
        }
      }
      await lock.release();
    })();
    return lockReleased;
  };

  const ownerAlive = (meta) => {
    if (!meta || !Number.isInteger(meta.pid) || meta.pid <= 0) return false;
    const readStartTime = resolvedDeps.getProcessStartTime ?? getProcessStartTime;
    return isProcessAlive(meta.pid, meta.pidStartTime ?? null, readStartTime);
  };

  try {
    const excludedProfile = OPERATOR_PROFILES.has(effectiveProfile);
    if (lockMetaFile && port !== OPERATOR_PORT && !excludedProfile) {
      const meta = resolvedDeps.readMeta(lockMetaFile);
      if (meta && meta.pid !== process.pid && !ownerAlive(meta) && meta.profile === effectiveProfile) {
        const initialCount = await resolvedDeps.countProcesses(effectiveProfile);
        let cleaned = false;
        if (initialCount > 0) {
          await resolvedDeps.stopProcesses(effectiveProfile);
          cleaned = true;
        }
        const remaining = await resolvedDeps.countProcesses(effectiveProfile);
        const stillServing = await resolvedDeps.fetchVersion(port);
        if (remaining === 0 && stillServing === null) {
          resolvedDeps.removeMeta(lockMetaFile, meta.pid);
          cleaned = true;
        }
        if (cleaned) {
          console.error(`[gpu-session] Reaped orphaned session (dead pid ${meta.pid}) on ${effectiveProfile}.`);
        }
      }
    }
    if (lockMetaFile && port !== OPERATOR_PORT && !profile && (await resolvedDeps.fetchVersion(port))) {
      const sibling = adapter === 'nvidia' ? 'intel' : 'nvidia';
      const siblingLock = await resolvedDeps.acquireLock(sibling, 0);
      if (siblingLock?.ok) {
        try {
          const siblingMetaFile = siblingLock.metaFile ?? null;
          const siblingMeta = siblingMetaFile ? resolvedDeps.readMeta(siblingMetaFile) : null;
          if (
            siblingMetaFile &&
            siblingMeta &&
            siblingMeta.pid !== process.pid &&
            !ownerAlive(siblingMeta) &&
            siblingMeta.profile === profileFor(sibling) &&
            siblingMeta.port === port
          ) {
            await resolvedDeps.stopProcesses(profileFor(sibling));
            const recount = await resolvedDeps.countProcesses(profileFor(sibling));
            const stillServing = await resolvedDeps.fetchVersion(port);
            if (recount === 0 && stillServing === null) {
              resolvedDeps.removeMeta(siblingMetaFile, siblingMeta.pid);
            }
          }
        } finally {
          await siblingLock.release();
        }
      }
    }
    if (await resolvedDeps.fetchVersion(port)) {
      throw new PortBusyError(port);
    }

    process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = '1';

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
    try {
      if (lockMetaFile) {
        const readStartTime = resolvedDeps.getProcessStartTime ?? getProcessStartTime;
        resolvedDeps.writeMeta(lockMetaFile, {
          pid: process.pid,
          pidStartTime: readStartTime(process.pid),
          lockPid: Number.isInteger(lock.pid) ? lock.pid : null,
          adapter,
          port,
          profile: effectiveProfile,
          lockKey: effectiveLockKey,
          startedAt: new Date().toISOString(),
        });
      }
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

export function withChromeSession(options, fn, deps = realDeps, onSignal) {
  return withChromeSessionInternal(options, fn, deps, onSignal, false);
}

/** Starts the session, runs the command, always tears down, and returns the exit code. */
export async function runSession({ adapter, port, command }, deps = realDeps, onSignal) {
  installSignalHandlers(onSignal);
  if (adapter === 'llvmpipe') return deps.runCommand(command, { EC_GPU_ADAPTER: 'llvmpipe' });
  try {
    return await withChromeSessionInternal(
      { adapter, port },
      (cdpBase) => deps.runCommand(command, { EC_GPU_ADAPTER: adapter, EC_GPU_SESSION_CDP: cdpBase }),
      deps,
      onSignal,
      true,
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
