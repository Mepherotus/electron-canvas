#!/usr/bin/env tsx
/**
 * @module scripts/measure.ts — Headless multi-seed GPU-only measurement CLI and CDP browser runner for lesson presets through `SimulationController` and `WebGPUEngine`.
 * @scope Owns `BrowserRunnerOptions`, `bundleBrowserEntry`, `runInChromeTab`, `runChromeMeasurement`, `runChromeLessonContracts`, `runMainWithEngine`, `main`, and re-exports the browser-safe measurement core (`MeasureOptions`, `MeasureReport`, `MEASURE_USAGE`, `getAdapterInfo`, `getAdapterString`, `parseMeasureArgs`, `runAppMeasurement`, `formatMeasureReport`, `stringifyWithNonFinite`, `parseWithNonFinite`, and replay/report types) from `scripts/measure-core.ts`.
 * @anti-scope Must never modify files under `src/`, `tests/`, `lessons/`, or `docs/`, never start an application HTTP server for measurement or `test:long:rtx`, never touch port 9222 or `localhost:8124`, never tune physics constants on the caller's behalf, never import the retired CPU `Engine`, and never bypass `checkStability`.
 * @invariants
 * - WHEN `--backend dawn` (default) is invoked from `main()` without `ELECTRON_CANVAS_GPU_LOCK_HELD`, THE measure CLI SHALL serialize execution under `/tmp/electron-canvas-gpu.lock` via `flock` and pin the Dawn `GPU` instance for the lifetime of `GPUDevice`.
 * - WHEN `--backend chrome` is passed, THE measure CLI SHALL skip `/tmp/electron-canvas-gpu.lock` and execute `runAppMeasurement` inside a headless RTX Chrome session via `withChromeSession({ adapter: 'nvidia' })`.
 * - WHEN running in a Chrome tab (`runInChromeTab`), THE runner SHALL open `<cdpBase>/json/version` via `PUT /json/new`, poll `document.readyState === 'complete' && isSecureContext && !!navigator.gpu` (100 ms interval, 10 s cap) before injecting an in-memory esbuild IIFE bundle, poll `globalThis.__ecBrowserRun` every 1–2 s up to `3_600_000` ms while streaming `Runtime.consoleAPICalled` to stderr, revive non-finite numbers via `parseWithNonFinite`, and close the tab via `/json/close/<id>` in `finally`.
 * @see ./measure-core.ts
 * @see ./gpu-session.mjs
 * @see ./cdp-visual-check.mjs
 * @see ../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { requestSimDevice } from '../src/webgpu/device.js';
import type {
  CollectLessonContractsOptions,
  LessonContractsArtifact,
} from '../tests/long/helpers/lessonContractsCollect.js';
import {
  assertLoopback127,
  createDefaultTransport,
  type VisualCheckTransport,
} from './cdp-visual-check.mjs';
import { withChromeSession } from './gpu-session.mjs';
import {
  MEASURE_USAGE,
  formatMeasureReport,
  parseMeasureArgs,
  parseWithNonFinite,
  runAppMeasurement,
  type MeasureOptions,
  type MeasureReport,
} from './measure-core.js';

export * from './measure-core.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_READY_POLL_MS = 100;
const DEFAULT_READY_TIMEOUT_MS = 10_000;
const DEFAULT_STATUS_POLL_MS = 1_000;
const DEFAULT_RUN_TIMEOUT_MS = 3_600_000;

export interface BrowserRunnerOptions {
  transport?: VisualCheckTransport;
  readyPollMs?: number;
  readyTimeoutMs?: number;
  statusPollMs?: number;
  timeoutMs?: number;
  onConsole?: (line: string) => void;
}

function formatCdpConsoleArgs(args: unknown): string {
  if (!Array.isArray(args) || args.length === 0) return '';
  return args
    .map((a) => {
      if (a && typeof a === 'object') {
        const rec = a as Record<string, unknown>;
        if (rec.value !== undefined) return String(rec.value);
        if (typeof rec.description === 'string' && rec.description.length > 0) return rec.description;
      }
      return JSON.stringify(a);
    })
    .join(' ');
}

/**
 * Bundles TypeScript source in memory as a browser IIFE with esbuild (`write: false`).
 */
export async function bundleBrowserEntry(entrySource: string, sourcefile = 'browser-runner-entry.ts'): Promise<string> {
  const result = await esbuild.build({
    stdin: {
      contents: entrySource,
      resolveDir: REPO_ROOT,
      sourcefile,
      loader: 'ts',
    },
    bundle: true,
    platform: 'browser',
    format: 'iife',
    target: 'es2022',
    write: false,
    logLevel: 'silent',
  });
  const file = result.outputFiles?.[0];
  if (!file) {
    throw new Error('esbuild.build produced no in-memory output');
  }
  return file.text;
}

/**
 * Opens a tab on `<cdpBase>/json/version`, waits for WebGPU secure-context readiness,
 * injects `iifeBundle` without awaiting, polls `globalThis.__ecBrowserRun`, revives non-finite JSON,
 * and always closes the tab in `finally`.
 */
export async function runInChromeTab<T>(
  cdpBase: string,
  iifeBundle: string,
  opts: BrowserRunnerOptions = {},
): Promise<T> {
  const cdpUrl = assertLoopback127(cdpBase, '--cdp');
  const cdpOrigin = cdpUrl.origin;
  const pageUrl = `${cdpOrigin}/json/version`;
  const transport = opts.transport ?? createDefaultTransport();
  const sleep = transport.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = transport.now ?? (() => Date.now());
  const readyPollMs = opts.readyPollMs ?? DEFAULT_READY_POLL_MS;
  const readyTimeoutMs = opts.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
  const statusPollMs = opts.statusPollMs ?? DEFAULT_STATUS_POLL_MS;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_RUN_TIMEOUT_MS;
  const onConsole =
    opts.onConsole ??
    ((line: string) => {
      process.stderr.write(`${line}\n`);
    });

  const newTabRes = await transport.httpRequest('PUT', `${cdpOrigin}/json/new?${encodeURIComponent(pageUrl)}`);
  const tabInfo = (newTabRes.json ?? JSON.parse(newTabRes.text)) as {
    id?: string;
    webSocketDebuggerUrl?: string;
  };
  const targetId = tabInfo?.id;
  const wsUrl = tabInfo?.webSocketDebuggerUrl;
  if (typeof targetId !== 'string' || !targetId || typeof wsUrl !== 'string' || !wsUrl) {
    throw new Error('Invalid /json/new response: missing id or webSocketDebuggerUrl');
  }

  let session: Awaited<ReturnType<VisualCheckTransport['connectWebSocket']>> | null = null;
  try {
    assertLoopback127(wsUrl, 'webSocketDebuggerUrl', true);
    session = await transport.connectWebSocket(wsUrl);
    session.onEvent((method, params) => {
      if (method === 'Runtime.consoleAPICalled') {
        const type = String(params?.type ?? 'log');
        const text = formatCdpConsoleArgs(params?.args);
        if (text.length > 0) {
          onConsole(`[chrome:${type}] ${text}`);
        }
      }
    });

    await session.send('Runtime.enable', {});

    const readyStart = now();
    let pageReady = false;
    while (now() - readyStart < readyTimeoutMs) {
      const evalRes = (await session.send('Runtime.evaluate', {
        expression: 'Boolean(document.readyState === "complete" && window.isSecureContext && navigator.gpu)',
        returnByValue: true,
      })) as { result?: { value?: unknown } };
      if (evalRes?.result?.value === true) {
        pageReady = true;
        break;
      }
      await sleep(readyPollMs);
    }
    if (!pageReady) {
      throw new Error(
        `Timed out after ${readyTimeoutMs} ms waiting for document.readyState === 'complete' && isSecureContext && !!navigator.gpu on ${pageUrl}`,
      );
    }

    const injectRes = (await session.send('Runtime.evaluate', {
      expression: iifeBundle,
      awaitPromise: false,
      returnByValue: true,
    })) as { exceptionDetails?: { text?: string; exception?: { description?: string } } };
    if (injectRes?.exceptionDetails) {
      const desc =
        injectRes.exceptionDetails.exception?.description ||
        injectRes.exceptionDetails.text ||
        'Failed to evaluate injected bundle';
      throw new Error(`Browser runner injection error: ${desc}`);
    }

    const runStart = now();
    while (now() - runStart < timeoutMs) {
      const pollRes = (await session.send('Runtime.evaluate', {
        expression:
          'globalThis.__ecBrowserRun ? { status: globalThis.__ecBrowserRun.status, error: globalThis.__ecBrowserRun.error } : null',
        returnByValue: true,
      })) as { result?: { value?: { status?: string; error?: string } | null } };
      const state = pollRes?.result?.value;
      if (state?.status === 'done') {
        const jsonRes = (await session.send('Runtime.evaluate', {
          expression: 'globalThis.__ecBrowserRun.json',
          returnByValue: true,
        })) as { result?: { value?: unknown } };
        const rawJson = jsonRes?.result?.value;
        if (typeof rawJson !== 'string') {
          throw new Error('Browser runner completed without a JSON payload');
        }
        return parseWithNonFinite<T>(rawJson);
      }
      if (state?.status === 'error') {
        throw new Error(`Browser runner failed: ${state.error ?? 'unknown error'}`);
      }
      await sleep(statusPollMs);
    }

    throw new Error(`Browser runner timed out after ${timeoutMs} ms`);
  } finally {
    if (session) {
      try {
        await session.close();
      } catch {
        // Ignore WebSocket close errors during cleanup.
      }
    }
    try {
      await transport.httpRequest('GET', `${cdpOrigin}/json/close/${encodeURIComponent(targetId)}`);
    } catch {
      // Ignore tab close errors if target already closed.
    }
  }
}

/**
 * Bundles and runs `runAppMeasurement(options)` inside a Chrome session tab.
 */
export async function runChromeMeasurement(
  options: MeasureOptions,
  cdpBase: string,
  runnerOpts?: BrowserRunnerOptions,
): Promise<MeasureReport> {
  const entrySource = `
import { requestSimDevice } from './src/webgpu/device.js';
import {
  getAdapterInfo,
  getAdapterString,
  runAppMeasurement,
  stringifyWithNonFinite,
  type MeasureOptions,
} from './scripts/measure-core.js';

const OPTIONS: MeasureOptions = ${JSON.stringify(options)};
const state: { status: 'running' | 'done' | 'error'; json?: string; error?: string } = { status: 'running' };
(globalThis as Record<string, unknown>).__ecBrowserRun = state;

void (async () => {
  let device: GPUDevice | undefined;
  try {
    let adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) adapter = await navigator.gpu.requestAdapter();
    const rawInfo = adapter?.info;
    const fallbackInfo = {
      vendor: String(rawInfo?.vendor ?? ''),
      architecture: String(rawInfo?.architecture ?? ''),
      description: String(rawInfo?.description || rawInfo?.device || ''),
    };
    device = await requestSimDevice(navigator.gpu);
    const report = await runAppMeasurement(OPTIONS, { device, adapterInfo: fallbackInfo });
    report.adapter = getAdapterString(device, fallbackInfo);
    report.adapterInfo = getAdapterInfo(device, fallbackInfo);
    state.json = stringifyWithNonFinite(report);
    state.status = 'done';
  } catch (err) {
    state.error = err instanceof Error ? (err.stack || err.message) : String(err);
    state.status = 'error';
  } finally {
    device?.destroy();
  }
})();
`;
  const bundle = await bundleBrowserEntry(entrySource, 'measure-browser-entry.ts');
  return runInChromeTab<MeasureReport>(cdpBase, bundle, runnerOpts);
}

/**
 * Bundles and runs `collectLessonContracts` inside a Chrome session tab.
 */
export async function runChromeLessonContracts(
  cdpBase: string,
  collectOpts: CollectLessonContractsOptions = {},
  runnerOpts?: BrowserRunnerOptions,
): Promise<LessonContractsArtifact> {
  const entrySource = `
import { requestSimDevice } from './src/webgpu/device.js';
import { stringifyWithNonFinite } from './scripts/measure-core.js';
import {
  collectLessonContracts,
  type CollectLessonContractsOptions,
} from './tests/long/helpers/lessonContractsCollect.js';

const OPTS: CollectLessonContractsOptions = ${JSON.stringify(collectOpts)};
const state: { status: 'running' | 'done' | 'error'; json?: string; error?: string } = { status: 'running' };
(globalThis as Record<string, unknown>).__ecBrowserRun = state;

void (async () => {
  let device: GPUDevice | undefined;
  try {
    let adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) adapter = await navigator.gpu.requestAdapter();
    const rawInfo = adapter?.info;
    const fallbackInfo = {
      vendor: String(rawInfo?.vendor ?? ''),
      architecture: String(rawInfo?.architecture ?? ''),
      description: String(rawInfo?.description || rawInfo?.device || ''),
    };
    device = await requestSimDevice(navigator.gpu);
    const artifact = await collectLessonContracts(device, { ...OPTS, adapterInfo: fallbackInfo });
    state.json = stringifyWithNonFinite(artifact);
    state.status = 'done';
  } catch (err) {
    state.error = err instanceof Error ? (err.stack || err.message) : String(err);
    state.status = 'error';
  } finally {
    device?.destroy();
  }
})();
`;
  const bundle = await bundleBrowserEntry(entrySource, 'lesson-contracts-browser-entry.ts');
  return runInChromeTab<LessonContractsArtifact>(cdpBase, bundle, runnerOpts);
}

// Retain Dawn wgpu::Instance across GPUDevice lifetime (ADR-0012).
let _pinnedGpuInstance: unknown = null;

export async function runMainWithEngine(options: MeasureOptions): Promise<void> {
  if (options.backend === 'chrome') {
    const existingCdp = process.env.EC_GPU_SESSION_CDP;
    const report = existingCdp
      ? await runChromeMeasurement(options, existingCdp)
      : await withChromeSession({ adapter: 'nvidia' }, (cdpBase) => runChromeMeasurement(options, cdpBase));
    process.stdout.write(
      `${options.json ? JSON.stringify(report, null, 2) : formatMeasureReport(report)}\n`,
    );
    return;
  }

  let device: GPUDevice | undefined;
  try {
    const mod = await import('webgpu');
    Object.assign(globalThis, mod.globals);
    const gpu = mod.create([]);
    _pinnedGpuInstance = gpu;
    device = await requestSimDevice(gpu);
    const report = await runAppMeasurement(options, { device });
    process.stdout.write(
      `${options.json ? JSON.stringify(report, null, 2) : formatMeasureReport(report)}\n`,
    );
  } finally {
    if (device) {
      device.destroy();
    }
    _pinnedGpuInstance = null;
  }
}

export function main(argv: readonly string[] = process.argv.slice(2)): void {
  if (argv.includes('--help') || argv.includes('-h')) {
    process.stdout.write(MEASURE_USAGE);
    return;
  }
  let options: MeasureOptions;
  try {
    options = parseMeasureArgs(argv);
  } catch (err) {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  }
  if (options.backend === 'dawn' && process.env.ELECTRON_CANVAS_GPU_LOCK_HELD !== '1') {
    const scriptPath = fileURLToPath(import.meta.url);
    const timeout = process.env.GPU_LOCK_TIMEOUT ?? '600';
    const res = spawnSync(
      'flock',
      [
        '--timeout',
        timeout,
        '--conflict-exit-code',
        '75',
        '/tmp/electron-canvas-gpu.lock',
        process.execPath,
        ...process.execArgv,
        scriptPath,
        ...argv,
      ],
      {
        stdio: 'inherit',
        env: { ...process.env, ELECTRON_CANVAS_GPU_LOCK_HELD: '1' },
      },
    );
    if (res.error === undefined) {
      process.exit(res.status ?? 1);
    }
  }
  void runMainWithEngine(options).catch((err) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
