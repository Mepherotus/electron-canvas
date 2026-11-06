#!/usr/bin/env node
/**
 * @module scripts/gpu-session.mjs — Runs a command against an on-demand GPU: llvmpipe in place, or a headless Windows Chrome bound to the Intel iGPU or the RTX 3070, torn down on exit.
 * @scope Owns `parseSessionArgs`, `chromeArguments`, `runSession` and the `npm run gpu:session` entry point. Passes the session to the command through `EC_GPU_ADAPTER` and `EC_GPU_SESSION_CDP`.
 * @anti-scope Must never touch the operator's Chrome on port 9222 or its profile, never use `--gpu-preference` (it has no effect), and never stop a process that does not carry this session's `--user-data-dir`.
 * @invariants
 * - IF the requested port is 9222 or already serving, THEN THE session SHALL refuse without spawning anything.
 * - THE session SHALL keep separate `C:\temp\ec-session-intel` and `C:\temp\ec-session-nvidia` profiles, so each GPU keeps its own persistent shader cache.
 * - WHEN the adapter is `nvidia`, THE session SHALL pass `--force_high_performance_gpu`; Chrome binds one adapter per process and ignores `powerPreference` afterwards.
 * - IF the adapter Chrome reports is not the requested vendor, THEN THE session SHALL tear down and exit 3 without running the command.
 * - WHEN the command exits, fails, or a signal arrives, THE session SHALL send CDP `Browser.close` and confirm by command line that no process with its profile remains.
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 * @see ./headless_chrome_debug.sh
 */

import { spawn } from 'node:child_process';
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
const POLL_MS = 100;
const EXIT_WRONG_ADAPTER = 3;
const EXIT_NOT_READY = 4;
const EXIT_REFUSED = 2;
const ADAPTERS = ['llvmpipe', 'intel', 'nvidia'];

export const profileFor = (adapter) => `C:\\temp\\ec-session-${adapter}`;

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
  if (port === OPERATOR_PORT) throw new Error('Port 9222 belongs to the operator\'s Chrome.');
  if (command.length === 0) throw new Error('Pass the command to run after --.');
  return { adapter, port, command };
}

export function chromeArguments(adapter, port) {
  return [
    '--headless=new',
    `--remote-debugging-port=${port}`,
    '--remote-debugging-address=127.0.0.1',
    `--user-data-dir=${profileFor(adapter)}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--enable-unsafe-webgpu',
    '--ignore-gpu-blocklist',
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

function runPowerShell(script) {
  return new Promise((resolve) => {
    const child = spawn(POWERSHELL, ['-NoProfile', '-Command', script], { stdio: ['ignore', 'pipe', 'ignore'] });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.on('error', () => resolve(''));
    child.on('close', () => resolve(out));
  });
}

const processFilter = (profile) => `Get-CimInstance Win32_Process -Filter "Name='chrome.exe'" | Where-Object { $_.CommandLine -like '*${profile}*' }`;

const realDeps = {
  fetchVersion,
  queryVendor,
  spawnChrome: (args) => spawn(CHROME_EXE, args, { stdio: 'ignore', detached: true }).unref(),
  closeBrowser: (version) => cdpCall(version.webSocketDebuggerUrl, 'Browser.close').catch(() => {}),
  countProcesses: async (profile) => Number((await runPowerShell(`(${processFilter(profile)} | Measure-Object).Count`)).trim()) || 0,
  stopProcesses: (profile) => runPowerShell(`${processFilter(profile)} | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }`),
  runCommand: (command, env) =>
    new Promise((resolve) => {
      const child = spawn(command[0], command.slice(1), { stdio: 'inherit', env: { ...process.env, ...env } });
      child.on('error', () => resolve(127));
      child.on('close', (code, signal) => resolve(code ?? (signal ? 1 : 0)));
    }),
};

/** Starts the session, runs the command, always tears down, and returns the exit code. */
export async function runSession({ adapter, port, command }, deps = realDeps, onSignal = (handler) => ['SIGINT', 'SIGTERM', 'SIGHUP'].forEach((s) => process.once(s, () => handler(s)))) {
  if (adapter === 'llvmpipe') return deps.runCommand(command, { EC_GPU_ADAPTER: 'llvmpipe' });
  if (await deps.fetchVersion(port)) {
    console.error(`[gpu-session] Port ${port} is already serving; refusing to share it.`);
    return EXIT_REFUSED;
  }
  const profile = profileFor(adapter);
  let tornDown = null;
  let version = null;
  const teardown = () => {
    tornDown ??= (async () => {
      if (version) await Promise.race([deps.closeBrowser(version), sleep(CLOSE_TIMEOUT_MS)]);
      const deadline = Date.now() + CLOSE_TIMEOUT_MS;
      while ((await deps.fetchVersion(port)) && Date.now() < deadline) await sleep(POLL_MS);
      if ((await deps.countProcesses(profile)) > 0) {
        await deps.stopProcesses(profile);
        console.error(`[gpu-session] Stopped processes left on ${profile}.`);
      }
    })();
    return tornDown;
  };
  onSignal(async (signal) => {
    await teardown();
    process.exit(signal === 'SIGINT' ? 130 : 143);
  });
  try {
    deps.spawnChrome(chromeArguments(adapter, port));
    const deadline = Date.now() + READY_TIMEOUT_MS;
    while (!version && Date.now() < deadline) {
      version = await deps.fetchVersion(port);
      if (!version) await sleep(POLL_MS);
    }
    if (!version) {
      console.error(`[gpu-session] Chrome did not answer on port ${port}.`);
      return EXIT_NOT_READY;
    }
    const vendor = await deps.queryVendor(port);
    if (vendor !== adapter) {
      console.error(`[gpu-session] Asked for ${adapter}, but Chrome reports ${vendor}.`);
      return EXIT_WRONG_ADAPTER;
    }
    return await deps.runCommand(command, { EC_GPU_ADAPTER: adapter, EC_GPU_SESSION_CDP: `http://127.0.0.1:${port}` });
  } finally {
    await teardown();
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
