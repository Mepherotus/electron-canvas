#!/usr/bin/env tsx
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/measure.ts — Headless multi-seed GPU-only measurement CLI and CDP browser runner (single-tab and persistent LPT worker-tab pool) for lesson presets through `SimulationController` and `WebGPUEngine`.
 * @scope Owns `DEFAULT_RTX_WORKERS`, `MAX_RTX_WORKERS`, `DEFAULT_WORKER_POLL_MS`, `BrowserRunnerOptions`, `ChromeLessonContractsPoolOptions`, `parseRtxWorkers`, `bundleBrowserEntry`, `runInChromeTab`, `runChromeMeasurement`, `runChromeLessonContracts`, `runMainWithEngine`, `main`, and re-exports the browser-safe measurement core (`MeasureOptions`, `MeasureReport`, `MEASURE_USAGE`, `getAdapterInfo`, `getAdapterString`, `parseMeasureArgs`, `runAppMeasurement`, `formatMeasureReport`, `stringifyWithNonFinite`, `parseWithNonFinite`, and replay/report types) from `scripts/measure-core.ts`.
 * @anti-scope Must never modify files under `src/`, `tests/`, `lessons/`, or `docs/`, never start an application HTTP server for measurement or `test:long:rtx`, never touch port 9222 or `localhost:8124`, never tune physics constants on the caller's behalf, never import the retired CPU `Engine`, and never bypass `checkStability`.
 * @invariants
 * - WHEN `--backend dawn` (default) is invoked from `main()` without `ELECTRON_CANVAS_GPU_LOCK_HELD`, THE measure CLI SHALL serialize execution under `/tmp/electron-canvas-gpu.lock` via `flock` and pin the Dawn `GPU` instance for the lifetime of `GPUDevice`.
 * - WHEN `--backend chrome` is passed, THE measure CLI SHALL skip `/tmp/electron-canvas-gpu.lock` and execute `runAppMeasurement` inside a headless RTX Chrome session via `withChromeSession({ adapter: 'nvidia' })`.
 * - WHEN running in a Chrome tab (`runInChromeTab`), THE runner SHALL honor `opts.signal` (`AbortSignal`) before opening a tab, during readiness/status polling (via abortable sleep), and before bundle evaluation, retry transient loopback connect errors on `PUT /json/new` up to `DEFAULT_TAB_OPEN_MAX_ATTEMPTS` (`3`), poll `document.readyState === 'complete' && isSecureContext && !!navigator.gpu` (retrying transient missing/destroyed execution-context errors until `readyTimeoutMs`) before injecting an in-memory esbuild IIFE bundle, poll `globalThis.__ecBrowserRun` while streaming `Runtime.consoleAPICalled`, revive non-finite numbers via `parseWithNonFinite`, and close the WebSocket and tab via `/json/close/<id>` in `finally`.
 * - WHEN running lesson contracts on Chrome (`runChromeLessonContracts`), THE runner SHALL validate `workers` (`1..MAX_RTX_WORKERS`, default `DEFAULT_RTX_WORKERS`), use the single-tab path when `workers <= 1 || jobs.length <= 1`, and otherwise open `Math.min(workers, jobs.length)` persistent tabs (`__ecWorker` protocol), verify non-empty matching `adapterInfo.vendor` across workers, dynamically dispatch `orderJobsLongestFirst(jobs)`, merge via `summarizeLessonContracts`, log `[rtx-pool]` and per-job elapsed times, and dispose/close every opened tab in `finally` on completion, error, timeout, or abort.
 * @see ./measure-core.ts
 * @see ./gpu-session.mjs
 * @see ./cdp-visual-check.mjs
 * @see ../tests/long/helpers/lessonContractsCollect.ts
 * @see ../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { spawnSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import { requestSimDevice } from '../src/webgpu/device.js';
import {
  orderJobsLongestFirst,
  planContractJobs,
  summarizeLessonContracts,
  type CollectLessonContractsOptions,
  type ContractJobResult,
  type LessonContractsArtifact,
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
  stringifyWithNonFinite,
  type AdapterInfoSummary,
  type MeasureOptions,
  type MeasureReport,
} from './measure-core.js';

export * from './measure-core.js';

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const DEFAULT_READY_POLL_MS = 100;
const DEFAULT_READY_TIMEOUT_MS = 10_000;
const DEFAULT_STATUS_POLL_MS = 1_000;
const DEFAULT_RUN_TIMEOUT_MS = 3_600_000;
const DEFAULT_TEARDOWN_TIMEOUT_MS = 2_000;
const DEFAULT_TAB_OPEN_MAX_ATTEMPTS = 3;
const TRANSIENT_EXECUTION_CONTEXT_RE =
  /Cannot find default execution context|Execution context was destroyed/i;
const TRANSIENT_CDP_CONNECT_RE =
  /fetch failed|ConnectTimeoutError|UND_ERR_CONNECT_TIMEOUT|ECONNREFUSED|ECONNRESET|ETIMEDOUT/i;

function isTransientExecutionContextError(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err);
  return TRANSIENT_EXECUTION_CONTEXT_RE.test(message);
}

function isTransientCdpConnectError(err: unknown): boolean {
  const parts: string[] = [];
  let cur: unknown = err;
  for (let depth = 0; depth < 4 && cur !== undefined && cur !== null; depth++) {
    if (cur instanceof Error) {
      parts.push(cur.name, cur.message);
      const code = (cur as { code?: unknown }).code;
      if (typeof code === 'string') parts.push(code);
      cur = (cur as { cause?: unknown }).cause;
    } else {
      parts.push(String(cur));
      break;
    }
  }
  return TRANSIENT_CDP_CONNECT_RE.test(parts.join(' '));
}

export const DEFAULT_RTX_WORKERS = 8;
export const MAX_RTX_WORKERS = 16;
export const DEFAULT_WORKER_POLL_MS = 100;

export interface BrowserRunnerOptions {
  transport?: VisualCheckTransport;
  readyPollMs?: number;
  readyTimeoutMs?: number;
  statusPollMs?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  onConsole?: (line: string) => void;
}

export interface ChromeLessonContractsPoolOptions {
  workers?: number;
}

/**
 * Parses `EC_RTX_WORKERS` (`undefined` or empty => `DEFAULT_RTX_WORKERS = 8`, else integer `1..MAX_RTX_WORKERS`).
 */
export function parseRtxWorkers(raw: string | undefined): number {
  if (raw === undefined) return DEFAULT_RTX_WORKERS;
  const trimmed = raw.trim();
  if (trimmed === '') return DEFAULT_RTX_WORKERS;
  if (!/^-?\d+$/.test(trimmed)) {
    throw new Error(`EC_RTX_WORKERS: "${raw}" must be an integer between 1 and ${MAX_RTX_WORKERS}`);
  }
  const parsed = Number.parseInt(trimmed, 10);
  if (!Number.isSafeInteger(parsed) || parsed < 1 || parsed > MAX_RTX_WORKERS) {
    throw new Error(`EC_RTX_WORKERS: "${raw}" must be an integer between 1 and ${MAX_RTX_WORKERS}`);
  }
  return parsed;
}

function validateWorkerCount(workers: number | undefined): number {
  if (workers === undefined) return DEFAULT_RTX_WORKERS;
  if (typeof workers !== 'number' || !Number.isInteger(workers) || workers < 1 || workers > MAX_RTX_WORKERS) {
    throw new Error(
      `Invalid worker count: ${String(workers)} (must be an integer between 1 and ${MAX_RTX_WORKERS})`,
    );
  }
  return workers;
}

function toAbortError(signal?: AbortSignal): Error {
  const reason = signal?.reason;
  if (reason instanceof Error) return reason;
  if (reason !== undefined) return new Error(`Aborted: ${String(reason)}`);
  return new Error('Operation aborted');
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw toAbortError(signal);
  }
}

async function abortableSleep(
  sleep: (ms: number) => Promise<void>,
  ms: number,
  signal?: AbortSignal,
): Promise<void> {
  if (!signal) {
    await sleep(ms);
    return;
  }
  throwIfAborted(signal);
  await new Promise<void>((resolveSleep, rejectSleep) => {
    let settled = false;
    const onAbort = (): void => {
      if (settled) return;
      settled = true;
      rejectSleep(toAbortError(signal));
    };
    signal.addEventListener('abort', onAbort, { once: true });
    void sleep(ms).then(
      () => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        resolveSleep();
      },
      (err) => {
        if (settled) return;
        settled = true;
        signal.removeEventListener('abort', onAbort);
        rejectSleep(err);
      },
    );
  });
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

async function connectAndPrepareTab(
  cdpOrigin: string,
  pageUrl: string,
  bundle: string,
  ctx: {
    transport: VisualCheckTransport;
    sleep: (ms: number) => Promise<void>;
    now: () => number;
    readyPollMs: number;
    readyTimeoutMs: number;
    signal?: AbortSignal;
    onConsole: (line: string) => void;
    onTabOpened: (targetId: string) => void;
    onSessionConnected: (session: Awaited<ReturnType<VisualCheckTransport['connectWebSocket']>>) => void;
  },
): Promise<{
  targetId: string;
  session: Awaited<ReturnType<VisualCheckTransport['connectWebSocket']>>;
}> {
  throwIfAborted(ctx.signal);

  let newTabRes: Awaited<ReturnType<VisualCheckTransport['httpRequest']>> | undefined;
  for (let attempt = 1; attempt <= DEFAULT_TAB_OPEN_MAX_ATTEMPTS; attempt++) {
    throwIfAborted(ctx.signal);
    try {
      newTabRes = await ctx.transport.httpRequest(
        'PUT',
        `${cdpOrigin}/json/new?${encodeURIComponent(pageUrl)}`,
      );
      break;
    } catch (err) {
      if (attempt >= DEFAULT_TAB_OPEN_MAX_ATTEMPTS || !isTransientCdpConnectError(err)) {
        throw err;
      }
      await abortableSleep(ctx.sleep, ctx.readyPollMs, ctx.signal);
    }
  }
  const tabInfo = (newTabRes!.json ?? JSON.parse(newTabRes!.text)) as {
    id?: string;
    webSocketDebuggerUrl?: string;
  };
  const targetId = tabInfo?.id;
  const wsUrl = tabInfo?.webSocketDebuggerUrl;
  if (typeof targetId !== 'string' || !targetId || typeof wsUrl !== 'string' || !wsUrl) {
    throw new Error('Invalid /json/new response: missing id or webSocketDebuggerUrl');
  }
  ctx.onTabOpened(targetId);

  throwIfAborted(ctx.signal);
  assertLoopback127(wsUrl, 'webSocketDebuggerUrl', true);
  const session = await ctx.transport.connectWebSocket(wsUrl);
  ctx.onSessionConnected(session);
  session.onEvent((method, params) => {
    if (method === 'Runtime.consoleAPICalled') {
      const type = String(params?.type ?? 'log');
      const text = formatCdpConsoleArgs(params?.args);
      if (text.length > 0) {
        ctx.onConsole(`[chrome:${type}] ${text}`);
      }
    }
  });

  throwIfAborted(ctx.signal);
  await session.send('Runtime.enable', {});

  const readyStart = ctx.now();
  let pageReady = false;
  while (ctx.now() - readyStart < ctx.readyTimeoutMs) {
    throwIfAborted(ctx.signal);
    try {
      const evalRes = (await session.send('Runtime.evaluate', {
        expression: 'Boolean(document.readyState === "complete" && window.isSecureContext && navigator.gpu)',
        returnByValue: true,
      })) as { result?: { value?: unknown } };
      if (evalRes?.result?.value === true) {
        pageReady = true;
        break;
      }
    } catch (err) {
      if (!isTransientExecutionContextError(err)) {
        throw err;
      }
    }
    await abortableSleep(ctx.sleep, ctx.readyPollMs, ctx.signal);
  }
  if (!pageReady) {
    throw new Error(
      `Timed out after ${ctx.readyTimeoutMs} ms waiting for document.readyState === 'complete' && isSecureContext && !!navigator.gpu on ${pageUrl}`,
    );
  }

  throwIfAborted(ctx.signal);
  const injectRes = (await session.send('Runtime.evaluate', {
    expression: bundle,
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

  return { targetId, session };
}

async function runBoundedTeardown(op: () => Promise<unknown>): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | null = null;
  try {
    await Promise.race([
      op().then(
        () => undefined,
        () => undefined,
      ),
      new Promise<void>((resolveRace) => {
        timer = setTimeout(resolveRace, DEFAULT_TEARDOWN_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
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

  let targetId: string | null = null;
  let session: Awaited<ReturnType<VisualCheckTransport['connectWebSocket']>> | null = null;
  try {
    await connectAndPrepareTab(cdpOrigin, pageUrl, iifeBundle, {
      transport,
      sleep,
      now,
      readyPollMs,
      readyTimeoutMs,
      signal: opts.signal,
      onConsole,
      onTabOpened: (id) => {
        targetId = id;
      },
      onSessionConnected: (s) => {
        session = s;
      },
    });

    const activeSession = session!;
    const runStart = now();
    while (now() - runStart < timeoutMs) {
      throwIfAborted(opts.signal);
      const pollRes = (await activeSession.send('Runtime.evaluate', {
        expression:
          'globalThis.__ecBrowserRun ? { status: globalThis.__ecBrowserRun.status, error: globalThis.__ecBrowserRun.error } : null',
        returnByValue: true,
      })) as { result?: { value?: { status?: string; error?: string } | null } };
      const state = pollRes?.result?.value;
      if (state?.status === 'done') {
        const jsonRes = (await activeSession.send('Runtime.evaluate', {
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
      await abortableSleep(sleep, statusPollMs, opts.signal);
    }

    throw new Error(`Browser runner timed out after ${timeoutMs} ms`);
  } finally {
    if (session) {
      try {
        await (session as Awaited<ReturnType<VisualCheckTransport['connectWebSocket']>>).close();
      } catch {
        // Ignore WebSocket close errors during cleanup.
      }
    }
    if (targetId) {
      try {
        await transport.httpRequest('GET', `${cdpOrigin}/json/close/${encodeURIComponent(targetId)}`);
      } catch {
        // Ignore tab close errors if target already closed.
      }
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
 * Bundles and runs `collectLessonContracts` across either a single Chrome tab or a persistent LPT worker-tab pool.
 */
export async function runChromeLessonContracts(
  cdpBase: string,
  collectOpts: CollectLessonContractsOptions = {},
  runnerOpts?: BrowserRunnerOptions,
  poolOpts?: ChromeLessonContractsPoolOptions,
): Promise<LessonContractsArtifact> {
  const cdpUrl = assertLoopback127(cdpBase, '--cdp');
  const cdpOrigin = cdpUrl.origin;
  const pageUrl = `${cdpOrigin}/json/version`;
  const workers = validateWorkerCount(poolOpts?.workers);
  throwIfAborted(runnerOpts?.signal);

  const jobs = planContractJobs(collectOpts);
  const transport = runnerOpts?.transport ?? createDefaultTransport();
  const sleep = transport.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const now = transport.now ?? (() => Date.now());
  const readyPollMs = runnerOpts?.readyPollMs ?? DEFAULT_READY_POLL_MS;
  const readyTimeoutMs = runnerOpts?.readyTimeoutMs ?? DEFAULT_READY_TIMEOUT_MS;
  const statusPollMs = runnerOpts?.statusPollMs ?? DEFAULT_WORKER_POLL_MS;
  const timeoutMs = runnerOpts?.timeoutMs ?? DEFAULT_RUN_TIMEOUT_MS;
  const emitLog =
    runnerOpts?.onConsole ??
    ((line: string) => {
      process.stderr.write(`${line}\n`);
    });

  const poolStartMs = now();

  if (workers <= 1 || jobs.length <= 1) {
    const singleTabEntry = `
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
    const overrideInfo = OPTS.adapterInfo ?? {};
    const mergedFallback = {
      vendor: overrideInfo.vendor || fallbackInfo.vendor,
      architecture: overrideInfo.architecture || fallbackInfo.architecture,
      description: overrideInfo.description || fallbackInfo.description,
    };
    device = await requestSimDevice(navigator.gpu);
    const artifact = await collectLessonContracts(device, { ...OPTS, adapterInfo: mergedFallback });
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
    const bundle = await bundleBrowserEntry(singleTabEntry, 'lesson-contracts-browser-entry.ts');
    const artifact = await runInChromeTab<LessonContractsArtifact>(cdpBase, bundle, runnerOpts);
    if (!artifact.adapterInfo?.vendor?.trim()) {
      throw new Error('WebGPU adapterInfo.vendor is empty on Chrome runner');
    }
    emitLog(
      `[rtx-pool] workers=1 jobs=${jobs.length} elapsedMs=${Math.max(0, now() - poolStartMs)}`,
    );
    return artifact;
  }

  const poolSize = Math.min(workers, jobs.length);
  const orderedJobs = orderJobsLongestFirst(jobs);
  const workerEntry = `
import { requestSimDevice } from './src/webgpu/device.js';
import {
  getAdapterInfo,
  getAdapterString,
  parseWithNonFinite,
  stringifyWithNonFinite,
  type AdapterInfoSummary,
} from './scripts/measure-core.js';
import {
  runContractJob,
  type ContractJob,
} from './tests/long/helpers/lessonContractsCollect.js';

const FALLBACK_OVERRIDE: Partial<AdapterInfoSummary> = ${JSON.stringify(collectOpts.adapterInfo ?? {})};

type InitState =
  | { status: 'initializing' }
  | { status: 'ready'; adapter: string; adapterInfo: AdapterInfoSummary }
  | { status: 'error'; error: string };

type JobState = {
  status: 'idle' | 'running' | 'done' | 'error';
  json?: string;
  error?: string;
};

let device: GPUDevice | undefined;
let disposed = false;
let initState: InitState = { status: 'initializing' };
const jobState: JobState = { status: 'idle' };

const api = {
  get initState(): InitState {
    return initState;
  },
  startJob(jobJson: string): void {
    if (disposed) {
      jobState.json = undefined;
      jobState.error = 'Worker disposed';
      jobState.status = 'error';
      return;
    }
    if (initState.status !== 'ready' || !device) {
      jobState.json = undefined;
      jobState.error = 'Worker not ready';
      jobState.status = 'error';
      return;
    }
    if (jobState.status === 'running') {
      jobState.json = undefined;
      jobState.error = 'Worker already running a job';
      jobState.status = 'error';
      return;
    }
    let parsedJob: ContractJob;
    try {
      parsedJob = parseWithNonFinite<ContractJob>(jobJson);
    } catch (err) {
      jobState.json = undefined;
      jobState.error = err instanceof Error ? (err.stack || err.message) : String(err);
      jobState.status = 'error';
      return;
    }
    jobState.json = undefined;
    jobState.error = undefined;
    jobState.status = 'running';
    const activeDevice = device;
    void runContractJob(activeDevice, parsedJob).then(
      (result) => {
        if (disposed) return;
        jobState.json = stringifyWithNonFinite(result);
        jobState.status = 'done';
      },
      (err) => {
        if (disposed) return;
        jobState.error = err instanceof Error ? (err.stack || err.message) : String(err);
        jobState.status = 'error';
      },
    );
  },
  poll(): { status: 'idle' | 'running' | 'done' | 'error'; error?: string } {
    return { status: jobState.status, error: jobState.error };
  },
  takeJson(): string | null {
    if (jobState.status !== 'done' || typeof jobState.json !== 'string') {
      return null;
    }
    const out = jobState.json;
    jobState.json = undefined;
    jobState.error = undefined;
    jobState.status = 'idle';
    return out;
  },
  dispose(): void {
    if (disposed) return;
    disposed = true;
    if (device) {
      try {
        device.destroy();
      } finally {
        device = undefined;
      }
    }
  },
};

(globalThis as Record<string, unknown>).__ecWorker = api;

void (async () => {
  try {
    let adapterObj = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapterObj) adapterObj = await navigator.gpu.requestAdapter();
    const rawInfo = adapterObj?.info;
    const fallbackInfo: AdapterInfoSummary = {
      vendor: String(rawInfo?.vendor ?? ''),
      architecture: String(rawInfo?.architecture ?? ''),
      description: String(rawInfo?.description || rawInfo?.device || ''),
    };
    const mergedFallback: AdapterInfoSummary = {
      vendor: FALLBACK_OVERRIDE.vendor || fallbackInfo.vendor,
      architecture: FALLBACK_OVERRIDE.architecture || fallbackInfo.architecture,
      description: FALLBACK_OVERRIDE.description || fallbackInfo.description,
    };
    const createdDevice = await requestSimDevice(navigator.gpu);
    if (disposed) {
      createdDevice.destroy();
      return;
    }
    device = createdDevice;
    initState = {
      status: 'ready',
      adapter: getAdapterString(device, mergedFallback),
      adapterInfo: getAdapterInfo(device, mergedFallback),
    };
  } catch (err) {
    initState = {
      status: 'error',
      error: err instanceof Error ? (err.stack || err.message) : String(err),
    };
  }
})();
`;

  const workerBundle = await bundleBrowserEntry(workerEntry, 'lesson-contracts-worker-entry.ts');

  interface WorkerHandle {
    workerId: number;
    targetId: string;
    session: Awaited<ReturnType<VisualCheckTransport['connectWebSocket']>> | null;
    adapter: string;
    adapterInfo: AdapterInfoSummary;
  }

  const poolAbort = new AbortController();
  let firstErr: Error | null = null;
  const recordAndAbort = (err: unknown): Error => {
    const normalized = err instanceof Error ? err : new Error(String(err));
    if (!firstErr) {
      firstErr = normalized;
    }
    if (!poolAbort.signal.aborted) {
      poolAbort.abort(firstErr);
    }
    return firstErr;
  };
  const onExternalAbort = (): void => {
    recordAndAbort(toAbortError(runnerOpts?.signal));
  };
  if (runnerOpts?.signal) {
    if (runnerOpts.signal.aborted) {
      throw toAbortError(runnerOpts.signal);
    }
    runnerOpts.signal.addEventListener('abort', onExternalAbort, { once: true });
  }

  const checkPoolDeadline = (): void => {
    if (now() - poolStartMs >= timeoutMs) {
      throw recordAndAbort(new Error(`Browser worker pool timed out after ${timeoutMs} ms`));
    }
  };
  const poolTimer =
    Number.isFinite(timeoutMs) && timeoutMs > 0
      ? setTimeout(() => {
          recordAndAbort(new Error(`Browser worker pool timed out after ${timeoutMs} ms`));
        }, timeoutMs)
      : null;

  const openedWorkers: WorkerHandle[] = [];

  const initWorker = async (workerId: number): Promise<WorkerHandle> => {
    const handle: WorkerHandle = {
      workerId,
      targetId: '',
      session: null,
      adapter: '',
      adapterInfo: { vendor: '', architecture: '', description: '' },
    };
    try {
      checkPoolDeadline();
      await connectAndPrepareTab(cdpOrigin, pageUrl, workerBundle, {
        transport,
        sleep,
        now,
        readyPollMs,
        readyTimeoutMs,
        signal: poolAbort.signal,
        onConsole: emitLog,
        onTabOpened: (id) => {
          handle.targetId = id;
          openedWorkers.push(handle);
        },
        onSessionConnected: (s) => {
          handle.session = s;
        },
      });

      const session = handle.session!;
      while (true) {
        throwIfAborted(poolAbort.signal);
        checkPoolDeadline();
        const initRes = (await session.send('Runtime.evaluate', {
          expression: 'globalThis.__ecWorker ? globalThis.__ecWorker.initState : null',
          returnByValue: true,
        })) as {
          result?: {
            value?: {
              status?: string;
              adapter?: string;
              adapterInfo?: AdapterInfoSummary;
              error?: string;
            } | null;
          };
        };
        const initState = initRes?.result?.value;
        if (initState?.status === 'ready') {
          if (typeof initState.adapter !== 'string' || !initState.adapterInfo) {
            throw new Error(`Worker ${workerId} became ready without adapter metadata`);
          }
          if (!initState.adapterInfo.vendor?.trim()) {
            throw new Error(`Worker ${workerId} reported empty adapterInfo.vendor`);
          }
          handle.adapter = initState.adapter;
          handle.adapterInfo = initState.adapterInfo;
          return handle;
        }
        if (initState?.status === 'error') {
          throw new Error(`Worker ${workerId} init failed: ${initState.error ?? 'unknown error'}`);
        }
        await abortableSleep(sleep, readyPollMs, poolAbort.signal);
      }
    } catch (err) {
      throw recordAndAbort(err);
    }
  };

  try {
    const initPromises = Array.from({ length: poolSize }, (_, i) => initWorker(i));
    const initSettled = await Promise.allSettled(initPromises);
    if (firstErr) {
      throw firstErr;
    }
    const workersList: WorkerHandle[] = [];
    for (const outcome of initSettled) {
      if (outcome.status === 'rejected') {
        throw recordAndAbort(outcome.reason);
      }
      workersList.push(outcome.value);
    }

    workersList.sort((a, b) => a.workerId - b.workerId);
    const worker0 = workersList[0]!;
    const expectedVendor = worker0.adapterInfo.vendor;
    for (const w of workersList) {
      if (w.adapterInfo.vendor !== expectedVendor) {
        throw recordAndAbort(
          new Error(
            `Worker ${w.workerId} reported mismatched adapterInfo.vendor "${w.adapterInfo.vendor}" (expected "${expectedVendor}")`,
          ),
        );
      }
    }

    let nextJobCursor = 0;
    const collectedResults: ContractJobResult[] = [];

    const runWorkerLoop = async (w: WorkerHandle): Promise<void> => {
      try {
        while (!poolAbort.signal.aborted) {
          checkPoolDeadline();
          if (nextJobCursor >= orderedJobs.length) {
            return;
          }
          const job = orderedJobs[nextJobCursor++]!;
          const jobStartMs = now();
          const startExpr = `globalThis.__ecWorker.startJob(${JSON.stringify(stringifyWithNonFinite(job))})`;
          const startRes = (await w.session!.send('Runtime.evaluate', {
            expression: startExpr,
            awaitPromise: false,
            returnByValue: true,
          })) as { exceptionDetails?: { text?: string; exception?: { description?: string } } };
          if (startRes?.exceptionDetails) {
            const desc =
              startRes.exceptionDetails.exception?.description ||
              startRes.exceptionDetails.text ||
              'Failed to evaluate __ecWorker.startJob';
            throw new Error(`Worker ${w.workerId} job ${job.jobIndex} start failed: ${desc}`);
          }

          while (true) {
            throwIfAborted(poolAbort.signal);
            checkPoolDeadline();
            const pollRes = (await w.session!.send('Runtime.evaluate', {
              expression: 'globalThis.__ecWorker.poll()',
              returnByValue: true,
            })) as { result?: { value?: { status?: string; error?: string } | null } };
            const state = pollRes?.result?.value;
            if (state?.status === 'done') {
              const jsonRes = (await w.session!.send('Runtime.evaluate', {
                expression: 'globalThis.__ecWorker.takeJson()',
                returnByValue: true,
              })) as { result?: { value?: unknown } };
              const rawJson = jsonRes?.result?.value;
              if (typeof rawJson !== 'string') {
                throw new Error(
                  `Worker ${w.workerId} completed job ${job.jobIndex} without a JSON payload`,
                );
              }
              collectedResults.push(parseWithNonFinite<ContractJobResult>(rawJson));
              const elapsedMs = Math.max(0, now() - jobStartMs);
              const presetPart = 'presetId' in job ? ` presetId=${job.presetId}` : '';
              const seedPart = 'seed' in job ? ` seed=${job.seed}` : '';
              emitLog(
                `[rtx-pool:job] worker=${w.workerId} jobIndex=${job.jobIndex} kind=${job.kind}${presetPart}${seedPart} elapsedMs=${elapsedMs}`,
              );
              break;
            }
            if (state?.status === 'error') {
              throw new Error(
                `Worker ${w.workerId} job ${job.jobIndex} (${job.kind}) failed: ${state.error ?? 'unknown error'}`,
              );
            }
            if (state?.status === 'idle') {
              throw new Error(
                `Worker ${w.workerId} unexpectedly returned idle for job ${job.jobIndex} (${job.kind})`,
              );
            }
            await abortableSleep(sleep, statusPollMs, poolAbort.signal);
          }
        }
      } catch (err) {
        throw recordAndAbort(err);
      }
    };

    const loopSettled = await Promise.allSettled(workersList.map((w) => runWorkerLoop(w)));
    if (firstErr) {
      throw firstErr;
    }
    for (const outcome of loopSettled) {
      if (outcome.status === 'rejected') {
        throw recordAndAbort(outcome.reason);
      }
    }

    const artifact = summarizeLessonContracts(collectedResults, {
      jobs,
      opts: collectOpts,
      adapter: worker0.adapter,
      adapterInfo: worker0.adapterInfo,
    });
    emitLog(
      `[rtx-pool] workers=${poolSize} jobs=${jobs.length} elapsedMs=${Math.max(0, now() - poolStartMs)}`,
    );
    return artifact;
  } finally {
    runnerOpts?.signal?.removeEventListener('abort', onExternalAbort);
    if (poolTimer !== null) {
      clearTimeout(poolTimer);
    }
    await Promise.allSettled(
      openedWorkers.map(async (w) => {
        if (w.session) {
          await runBoundedTeardown(() =>
            w.session!.send('Runtime.evaluate', {
              expression: 'globalThis.__ecWorker?.dispose?.()',
              returnByValue: true,
            }),
          );
          await runBoundedTeardown(() => Promise.resolve(w.session!.close()));
        }
        if (w.targetId) {
          await runBoundedTeardown(() =>
            transport.httpRequest('GET', `${cdpOrigin}/json/close/${encodeURIComponent(w.targetId)}`),
          );
        }
      }),
    );
  }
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
