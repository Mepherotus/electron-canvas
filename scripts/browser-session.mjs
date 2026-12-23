#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/browser-session.mjs — Manages the long-running headless Intel Chrome CDP session on `127.0.0.1:9222` and on-demand local server via `browser:up`, `browser:down`, and `browser:status`.
 * @scope Owns `BROWSER_SESSION_FILE`, `BROWSER_PROFILE`, `BROWSER_LOCK_KEY`, `parseBrowserArgs`, `readBrowserSession`, `browserUp`, `browserDown`, `browserStatus`, `runHolder`, and `runCli`.
 * @anti-scope Must never use the NVIDIA RTX adapter, never pass `--force_high_performance_gpu`, never touch or clear `localhost:8124` or foreign port-`9222` Chrome instances, and never stop a pre-existing dev server not spawned by this session.
 * @invariants
 * - WHEN `browserUp` runs, THE browser session SHALL launch headless Intel Chrome on `127.0.0.1:9222` using profile `C:\temp\ec-browser-intel` and lock key `browser-intel`, failing closed with exit `3` if the reported WebGPU vendor is not `intel`.
 * - IF `127.0.0.1:9222` is held by a foreign Chrome or non-managed listener, THEN `browserUp` SHALL refuse without spawning or touching the foreign process and return exit `2`.
 * - WHEN `.browser-session.json` names a live holder and responsive `127.0.0.1:9222` session, THEN `browserUp` SHALL report the existing session and return exit `0` idempotently.
 * - WHEN `.browser-session.json` names a dead holder, THEN `browserUp` SHALL sweep surviving `C:\temp\ec-browser-intel` Chrome processes and any `isServerProcessAlive`-verified `spawnedServerPid` before relaunching.
 * - WHEN nothing answers on `http://127.0.0.1:8124/`, THEN `runHolder` SHALL start `node scripts/serve.js --local-only` via `startOnDemandServer`; otherwise it SHALL reuse the existing server with `reusedServer: true` and `spawnedServerPid: null`.
 * - WHEN `browserDown` runs or the holder receives `SIGTERM`/`SIGINT`/`SIGHUP`, THE session SHALL tear down only its owned Chrome profile and `isServerProcessAlive`-verified `spawnedServerPid`, run pid-guarded `removeServerInfo`, and remove `.browser-session.json`.
 * - WHEN `browserStatus` runs, THE session SHALL probe `.browser-session.json`, `holderPid`, `127.0.0.1:9222/json/version`, and `appUrl` read-only and exit `0` only when all are healthy (`1` when down or degraded).
 * @see ./gpu-session.mjs
 * @see ./cdp-visual-check.mjs
 * @see ./server-utils.js
 * @see ../docs/AGENT-COMMANDS.md
 */

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { startOnDemandServer } from './cdp-visual-check.mjs';
import {
  ChromeLockTimeoutError,
  ChromeNotReadyError,
  PortBusyError,
  WrongAdapterError,
  countChromeProcesses,
  registerCleanup,
  runCleanupStack,
  stopChromeProcesses,
  withChromeSession,
} from './gpu-session.mjs';
import { SERVER_INFO_FILE, isServerProcessAlive, removeServerInfo } from './server-utils.js';

const THIS_FILE = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(THIS_FILE), '..');

export const BROWSER_SESSION_FILE = path.resolve(REPO_ROOT, '.browser-session.json');
export const BROWSER_PROFILE = 'C:\\temp\\ec-browser-intel';
export const BROWSER_LOCK_KEY = 'browser-intel';

const DEFAULT_PORT = 9222;
const DEFAULT_APP_URL = 'http://127.0.0.1:8124/';
const ADAPTER = 'intel';
const POLL_MS = 100;
const UP_TIMEOUT_MS = 45_000;
const HOLDER_STOP_TIMEOUT_MS = 10_000;
const SERVER_STOP_TIMEOUT_MS = 5_000;
const CHROME_CLOSE_WAIT_MS = 2_000;
const EXIT_REFUSED = 2;
const EXIT_NOT_READY = 4;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpFile = `${filePath}.tmp.${process.pid}.${randomUUID()}`;
  try {
    fs.writeFileSync(tmpFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    fs.rmSync(tmpFile, { force: true });
    throw err;
  }
}

function removeFileSafe(filePath) {
  fs.rmSync(filePath, { force: true });
}

function defaultIsHolderAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
  } catch (err) {
    if (err?.code !== 'EPERM') return false;
  }
  try {
    const statPath = `/proc/${pid}/stat`;
    if (fs.existsSync(statPath)) {
      const stat = fs.readFileSync(statPath, 'utf8');
      const rparen = stat.lastIndexOf(')');
      if (rparen !== -1) {
        const state = stat.slice(rparen + 2).trim().split(' ')[0];
        if (state === 'Z') return false;
      }
    }
    const cmdPath = `/proc/${pid}/cmdline`;
    if (fs.existsSync(cmdPath)) {
      const args = fs.readFileSync(cmdPath, 'utf8').split('\0').filter(Boolean);
      const isHolder = args.some((a) => /(?:^|[/\\])browser-session\.mjs$/.test(a)) && args.includes('--holder');
      if (!isHolder) return false;
    }
  } catch {
    return false;
  }
  return true;
}

async function defaultFetchVersion(port) {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(500) });
    return res.ok ? await res.json() : null;
  } catch {
    return null;
  }
}

async function defaultProbeUrl(url) {
  try {
    const parsed = new URL(String(url));
    if (parsed.hostname !== '127.0.0.1') return false;
    const res = await fetch(parsed.href, { signal: AbortSignal.timeout(1000) });
    return res.ok;
  } catch {
    return false;
  }
}

async function defaultCloseBrowser(version) {
  const wsUrl = version?.webSocketDebuggerUrl;
  if (!wsUrl) return;
  await new Promise((resolve) => {
    const ws = new WebSocket(wsUrl);
    const done = () => resolve();
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Browser.close', params: {} }));
    ws.onerror = done;
    ws.onclose = done;
    ws.onmessage = () => {
      try {
        ws.close();
      } catch {
        done();
      }
    };
  });
}

function defaultSignalPid(pid, signal) {
  try {
    process.kill(pid, signal);
    return true;
  } catch {
    return false;
  }
}

function defaultSpawnHolder({ port, appUrl, sessionFile, serverInfoFile, errorFile }) {
  const args = [
    THIS_FILE,
    '--holder',
    '--port',
    String(port),
    '--app-url',
    appUrl,
    '--session-file',
    sessionFile,
    '--server-info-file',
    serverInfoFile,
  ];
  const child = spawn(process.execPath, args, {
    cwd: REPO_ROOT,
    detached: true,
    stdio: 'ignore',
    env: { ...process.env, EC_BROWSER_ERROR_FILE: errorFile },
  });
  const exitPromise = new Promise((resolve) => {
    child.once('exit', (code, signal) => resolve({ code, signal }));
    child.once('error', () => resolve({ code: 1, signal: null }));
  });
  child.unref();
  return { pid: child.pid, exitPromise };
}

const defaultDeps = {
  readSession: (file = BROWSER_SESSION_FILE) => readBrowserSession(file),
  writeSession: writeJsonAtomic,
  removeSession: removeFileSafe,
  isHolderAlive: defaultIsHolderAlive,
  isServerProcessAlive,
  removeServerInfo,
  fetchVersion: defaultFetchVersion,
  probeUrl: defaultProbeUrl,
  closeBrowser: defaultCloseBrowser,
  countChromeProcesses,
  stopChromeProcesses,
  signalPid: defaultSignalPid,
  spawnHolder: defaultSpawnHolder,
  startOnDemandServer,
  withChromeSession,
  registerCleanup,
  runCleanupStack,
  sleep,
  now: () => Date.now(),
  pid: () => process.pid,
};

/**
 * Parses CLI arguments for `scripts/browser-session.mjs` (`up`, `down`, `status`, or internal `--holder`).
 */
export function parseBrowserArgs(argv = []) {
  let command = null;
  let json = false;
  let port = DEFAULT_PORT;
  let appUrl = DEFAULT_APP_URL;
  let sessionFile = BROWSER_SESSION_FILE;
  let serverInfoFile = SERVER_INFO_FILE;

  for (let i = 0; i < argv.length; i++) {
    const arg = String(argv[i]);
    if (arg === '--json') {
      json = true;
    } else if (arg === '--holder') {
      if (command && command !== 'holder') throw new Error(`Conflicting commands: ${command} and --holder`);
      command = 'holder';
    } else if (arg === '--port' && argv[i + 1]) {
      port = Number(argv[++i]);
    } else if (arg === '--app-url' && argv[i + 1]) {
      appUrl = String(argv[++i]);
    } else if (arg === '--session-file' && argv[i + 1]) {
      sessionFile = path.resolve(String(argv[++i]));
    } else if (arg === '--server-info-file' && argv[i + 1]) {
      serverInfoFile = path.resolve(String(argv[++i]));
    } else if (arg === 'up' || arg === 'down' || arg === 'status') {
      if (command && command !== arg) throw new Error(`Conflicting commands: ${command} and ${arg}`);
      command = arg;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  if (!command) {
    throw new Error('Usage: browser-session.mjs <up|down|status> [--json]');
  }
  if (!Number.isInteger(port) || port <= 0) {
    throw new Error(`Invalid --port value: ${String(port)}`);
  }
  let parsedUrl;
  try {
    parsedUrl = new URL(appUrl);
  } catch {
    throw new Error(`Invalid --app-url value: ${appUrl}`);
  }
  if (parsedUrl.hostname !== '127.0.0.1') {
    throw new Error(`Refusing non-127.0.0.1 --app-url: ${appUrl}`);
  }

  return { command, json, port, appUrl: parsedUrl.href, sessionFile, serverInfoFile };
}

/**
 * Reads and validates `.browser-session.json`, returning `null` if absent or unreadable.
 */
export function readBrowserSession(sessionFile = BROWSER_SESSION_FILE) {
  try {
    if (!fs.existsSync(sessionFile)) return null;
    const parsed = JSON.parse(fs.readFileSync(sessionFile, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || !Number.isInteger(parsed.holderPid)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

async function stopSpawnedServer(spawnedServerPid, serverInfoFile, d) {
  if (!Number.isInteger(spawnedServerPid) || spawnedServerPid <= 0) return false;
  if (d.isServerProcessAlive(spawnedServerPid)) {
    d.signalPid(spawnedServerPid, 'SIGTERM');
    const deadline = d.now() + SERVER_STOP_TIMEOUT_MS;
    while (d.isServerProcessAlive(spawnedServerPid) && d.now() < deadline) {
      await d.sleep(POLL_MS);
    }
    if (d.isServerProcessAlive(spawnedServerPid)) {
      d.signalPid(spawnedServerPid, 'SIGKILL');
      const killDeadline = d.now() + 500;
      while (d.isServerProcessAlive(spawnedServerPid) && d.now() < killDeadline) {
        await d.sleep(50);
      }
    }
  }
  d.removeServerInfo(serverInfoFile, spawnedServerPid);
  return true;
}

async function sweepStaleOwnedResources(session, sessionFile, serverInfoFile, d) {
  const profile = session.profile || BROWSER_PROFILE;
  if ((await d.countChromeProcesses(profile)) > 0) {
    await d.stopChromeProcesses(profile);
  }
  if (session.spawnedServerPid !== null && session.spawnedServerPid !== undefined) {
    await stopSpawnedServer(session.spawnedServerPid, serverInfoFile, d);
  }
  d.removeSession(sessionFile);
}

/**
 * Runs the long-lived holder inside `withChromeSession({ adapter: 'intel', port: 9222, ... })`
 * until signaled or stopped, writing `.browser-session.json` atomically only after Intel vendor verification.
 */
export async function runHolder(options = {}, deps = {}, onSignal) {
  const d = { ...defaultDeps, ...deps };
  const port = options.port ?? DEFAULT_PORT;
  const appUrl = options.appUrl ?? DEFAULT_APP_URL;
  const sessionFile = options.sessionFile ?? BROWSER_SESSION_FILE;
  const serverInfoFile = options.serverInfoFile ?? SERVER_INFO_FILE;
  const profile = options.profile ?? BROWSER_PROFILE;
  const lockKey = options.lockKey ?? BROWSER_LOCK_KEY;
  const holderPid = d.pid();

  if (await d.fetchVersion(port)) {
    throw new PortBusyError(port);
  }

  let unregisterSessionCleanup = d.registerCleanup(() => {
    const current = d.readSession(sessionFile);
    if (current && current.holderPid === holderPid) {
      d.removeSession(sessionFile);
    }
  });
  let unregisterServerCleanup = null;
  let spawnedServer = null;

  let resolveStop;
  const stopPromise = new Promise((resolve) => {
    resolveStop = resolve;
  });

  const wrappedOnSignal = onSignal
    ? (handler) =>
        onSignal(async (sig) => {
          const code = await handler(sig);
          resolveStop();
          return code;
        })
    : undefined;

  try {
    const alreadyUp = await d.probeUrl(appUrl);
    let resolvedAppUrl = appUrl;
    let reusedServer = true;
    let spawnedServerPid = null;
    if (!alreadyUp) {
      spawnedServer = await d.startOnDemandServer();
      unregisterServerCleanup = d.registerCleanup(() => spawnedServer.stop());
      resolvedAppUrl = spawnedServer.url;
      reusedServer = false;
      spawnedServerPid = spawnedServer.pid ?? null;
    }
    const parsedResolvedUrl = new URL(resolvedAppUrl);
    const serverPort = parsedResolvedUrl.port ? Number(parsedResolvedUrl.port) : (parsedResolvedUrl.protocol === 'https:' ? 443 : 80);

    await d.withChromeSession(
      {
        adapter: ADAPTER,
        port,
        profile,
        lockKey,
        allowOperatorPort: true,
      },
      async (cdpBase) => {
        const record = {
          holderPid,
          port,
          cdpUrl: cdpBase,
          appUrl: resolvedAppUrl,
          serverPort,
          reusedServer,
          spawnedServerPid,
          profile,
          adapter: ADAPTER,
          startedAt: new Date(d.now()).toISOString(),
        };
        d.writeSession(sessionFile, record);
        await (deps.waitForStop ? deps.waitForStop() : stopPromise);
      },
      deps.chromeDeps,
      wrappedOnSignal,
    );
  } finally {
    await d.runCleanupStack();
    if (unregisterServerCleanup) unregisterServerCleanup();
    if (unregisterSessionCleanup) unregisterSessionCleanup();
  }
  return 0;
}

/**
 * Starts the long-running headless Intel browser session on `127.0.0.1:9222` (idempotent when healthy).
 */
export async function browserUp(options = {}, deps = {}) {
  const d = { ...defaultDeps, ...deps };
  const port = options.port ?? DEFAULT_PORT;
  const appUrl = options.appUrl ?? DEFAULT_APP_URL;
  const sessionFile = options.sessionFile ?? BROWSER_SESSION_FILE;
  const serverInfoFile = options.serverInfoFile ?? SERVER_INFO_FILE;
  const timeoutMs = options.timeoutMs ?? UP_TIMEOUT_MS;

  const existing = d.readSession(sessionFile);
  if (existing) {
    const holderAlive = d.isHolderAlive(existing.holderPid);
    const cdpVersion = await d.fetchVersion(existing.port ?? port);
    if (holderAlive && cdpVersion) {
      const appAlive = await d.probeUrl(existing.appUrl ?? appUrl);
      return {
        ok: true,
        exitCode: 0,
        status: 'running',
        alreadyRunning: true,
        holderAlive: true,
        cdpAlive: true,
        appAlive,
        session: existing,
      };
    }
    if (holderAlive && !cdpVersion) {
      return {
        ok: false,
        exitCode: EXIT_REFUSED,
        status: 'degraded',
        alreadyRunning: false,
        error: `Holder PID ${existing.holderPid} is alive but CDP port ${existing.port ?? port} is not responding; run browser:down first.`,
        session: existing,
      };
    }
    await sweepStaleOwnedResources(existing, sessionFile, serverInfoFile, d);
  }

  if (await d.fetchVersion(port)) {
    return {
      ok: false,
      exitCode: EXIT_REFUSED,
      status: 'refused',
      alreadyRunning: false,
      error: `[browser-session] Port ${port} is already occupied by a foreign browser; refusing to attach or replace it.`,
    };
  }

  const errorFile = path.join(os.tmpdir(), `ec-browser-error-${process.pid}-${randomUUID()}.txt`);
  const holder = d.spawnHolder({ port, appUrl, sessionFile, serverInfoFile, errorFile });
  let exited = null;
  void holder.exitPromise.then((res) => {
    exited = res;
  });

  const readErrorDetail = () => {
    try {
      if (fs.existsSync(errorFile)) {
        return fs.readFileSync(errorFile, 'utf8').trim();
      }
    } catch {
      // ignore
    }
    return '';
  };

  try {
    const deadline = d.now() + timeoutMs;
    while (d.now() < deadline) {
      const session = d.readSession(sessionFile);
      if (session && (holder.pid === undefined || session.holderPid === holder.pid)) {
        return {
          ok: true,
          exitCode: 0,
          status: 'running',
          alreadyRunning: false,
          holderAlive: true,
          cdpAlive: true,
          appAlive: true,
          session,
        };
      }
      if (exited !== null) {
        const finalSession = d.readSession(sessionFile);
        if (exited.code === 0 && finalSession) {
          return {
            ok: true,
            exitCode: 0,
            status: 'running',
            alreadyRunning: false,
            holderAlive: true,
            cdpAlive: true,
            appAlive: true,
            session: finalSession,
          };
        }
        const detail = readErrorDetail();
        const code = typeof exited.code === 'number' && exited.code !== 0 ? exited.code : 1;
        return {
          ok: false,
          exitCode: code,
          status: 'failed',
          alreadyRunning: false,
          error: detail || `[browser-session] Browser holder exited with code ${code}.`,
        };
      }
      await d.sleep(POLL_MS);
    }

    if (holder.pid && d.isHolderAlive(holder.pid)) {
      d.signalPid(holder.pid, 'SIGTERM');
    }
    return {
      ok: false,
      exitCode: EXIT_NOT_READY,
      status: 'timeout',
      alreadyRunning: false,
      error: `[browser-session] Timed out after ${timeoutMs}ms waiting for Intel browser session on port ${port}.`,
    };
  } finally {
    removeFileSafe(errorFile);
  }
}

/**
 * Stops only what `.browser-session.json` owns, leaves foreign Chrome and pre-existing servers untouched, and removes `.browser-session.json`.
 */
export async function browserDown(options = {}, deps = {}) {
  const d = { ...defaultDeps, ...deps };
  const sessionFile = options.sessionFile ?? BROWSER_SESSION_FILE;
  const serverInfoFile = options.serverInfoFile ?? SERVER_INFO_FILE;

  const session = d.readSession(sessionFile);
  if (!session) {
    return {
      ok: true,
      exitCode: 0,
      status: 'stopped',
      stopped: false,
      message: 'No active managed browser session (.browser-session.json absent).',
    };
  }

  const profile = session.profile || BROWSER_PROFILE;
  const port = session.port ?? options.port ?? DEFAULT_PORT;
  let stoppedHolder = false;
  let stoppedChrome = false;
  let stoppedServer = false;

  if (d.isHolderAlive(session.holderPid)) {
    stoppedHolder = true;
    d.signalPid(session.holderPid, 'SIGTERM');
    const deadline = d.now() + HOLDER_STOP_TIMEOUT_MS;
    while (d.isHolderAlive(session.holderPid) && d.now() < deadline) {
      await d.sleep(POLL_MS);
    }
    if (d.isHolderAlive(session.holderPid)) {
      d.signalPid(session.holderPid, 'SIGKILL');
      const killDeadline = d.now() + 500;
      while (d.isHolderAlive(session.holderPid) && d.now() < killDeadline) {
        await d.sleep(50);
      }
    }
  }

  // Sweep only owned Chrome processes matching `profile`; never touch foreign Chrome on 9222.
  if ((await d.countChromeProcesses(profile)) > 0) {
    stoppedChrome = true;
    const version = await d.fetchVersion(port);
    if (version) {
      await Promise.race([d.closeBrowser(version), d.sleep(CHROME_CLOSE_WAIT_MS)]);
      const closeDeadline = d.now() + CHROME_CLOSE_WAIT_MS;
      while ((await d.countChromeProcesses(profile)) > 0 && d.now() < closeDeadline) {
        await d.sleep(POLL_MS);
      }
    }
    if ((await d.countChromeProcesses(profile)) > 0) {
      await d.stopChromeProcesses(profile);
    }
  }

  if (session.spawnedServerPid !== null && session.spawnedServerPid !== undefined) {
    stoppedServer = await stopSpawnedServer(session.spawnedServerPid, serverInfoFile, d);
  }

  d.removeSession(sessionFile);

  return {
    ok: true,
    exitCode: 0,
    status: 'stopped',
    stopped: true,
    stoppedHolder,
    stoppedChrome,
    stoppedServer,
    holderPid: session.holderPid,
    spawnedServerPid: session.spawnedServerPid ?? null,
    reusedServer: Boolean(session.reusedServer),
  };
}

/**
 * Read-only probe of `.browser-session.json`, `holderPid`, `127.0.0.1:9222/json/version`, and `appUrl`.
 */
export async function browserStatus(options = {}, deps = {}) {
  const d = { ...defaultDeps, ...deps };
  const sessionFile = options.sessionFile ?? BROWSER_SESSION_FILE;
  const port = options.port ?? DEFAULT_PORT;
  const defaultAppUrl = options.appUrl ?? DEFAULT_APP_URL;

  const session = d.readSession(sessionFile);
  const cdpVersion = await d.fetchVersion(session?.port ?? port);
  const cdpAlive = Boolean(cdpVersion);

  if (!session) {
    const appAlive = await d.probeUrl(defaultAppUrl);
    return {
      ok: false,
      exitCode: 1,
      status: 'down',
      holderAlive: false,
      cdpAlive,
      appAlive,
      foreignCdp: cdpAlive,
      cdpUrl: `http://127.0.0.1:${port}`,
      appUrl: defaultAppUrl,
      session: null,
    };
  }

  const holderAlive = d.isHolderAlive(session.holderPid);
  const appUrl = session.appUrl ?? defaultAppUrl;
  const appAlive = await d.probeUrl(appUrl);
  const healthy = holderAlive && cdpAlive && appAlive;

  return {
    ok: healthy,
    exitCode: healthy ? 0 : 1,
    status: healthy ? 'running' : 'degraded',
    holderAlive,
    cdpAlive,
    appAlive,
    foreignCdp: false,
    cdpUrl: session.cdpUrl ?? `http://127.0.0.1:${session.port ?? port}`,
    appUrl,
    session,
  };
}

function formatStatusLines(command, result) {
  if (command === 'down') {
    if (!result.stopped) return [`[browser-session] ${result.message}`];
    return [
      `[browser-session] Stopped managed Intel browser session (holderPid=${result.holderPid}, spawnedServerPid=${result.spawnedServerPid ?? 'none'}, reusedServer=${result.reusedServer}).`,
    ];
  }
  if (!result.ok && result.error) {
    return [result.error];
  }
  if (!result.session) {
    return [
      `[browser-session] status=down holderAlive=false cdpAlive=${result.cdpAlive} appAlive=${result.appAlive} foreignCdp=${Boolean(result.foreignCdp)} cdpUrl=${result.cdpUrl} appUrl=${result.appUrl}`,
    ];
  }
  const s = result.session;
  return [
    `[browser-session] status=${result.status}${result.alreadyRunning ? ' (already running)' : ''} adapter=${s.adapter} port=${s.port} cdpUrl=${s.cdpUrl} appUrl=${s.appUrl} holderPid=${s.holderPid} holderAlive=${Boolean(result.holderAlive)} cdpAlive=${Boolean(result.cdpAlive)} appAlive=${Boolean(result.appAlive)} reusedServer=${Boolean(s.reusedServer)} spawnedServerPid=${s.spawnedServerPid ?? 'none'} profile=${s.profile}`,
  ];
}

function holderExitCode(err) {
  if (
    err instanceof PortBusyError ||
    err instanceof WrongAdapterError ||
    err instanceof ChromeNotReadyError ||
    err instanceof ChromeLockTimeoutError
  ) {
    return err.exitCode;
  }
  return 1;
}

/**
 * CLI entry point for `browser:up`, `browser:down`, `browser:status`, and internal `--holder`.
 */
export async function runCli(argv = process.argv.slice(2), deps = {}) {
  const stdout = deps.stdout ?? ((line) => console.log(line));
  const stderr = deps.stderr ?? ((line) => console.error(line));
  let parsed;
  try {
    parsed = parseBrowserArgs(argv);
  } catch (err) {
    stderr(`[browser-session] ${err instanceof Error ? err.message : String(err)}`);
    return 1;
  }

  if (parsed.command === 'holder') {
    const errorFile = process.env.EC_BROWSER_ERROR_FILE;
    try {
      return await runHolder(parsed, deps);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (errorFile) {
        try {
          fs.writeFileSync(errorFile, `${msg}\n`, 'utf8');
        } catch {
          // ignore
        }
      }
      stderr(msg);
      return holderExitCode(err);
    }
  }

  const actions = { up: browserUp, down: browserDown, status: browserStatus };
  const result = await actions[parsed.command](parsed, deps);
  if (parsed.json) {
    stdout(JSON.stringify(result, null, 2));
  } else {
    const emit = result.ok ? stdout : stderr;
    for (const line of formatStatusLines(parsed.command, result)) emit(line);
  }
  return result.exitCode;
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(THIS_FILE);
if (isMain) {
  process.exit(await runCli(process.argv.slice(2)));
}
