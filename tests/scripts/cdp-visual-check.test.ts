/**
 * @module tests/scripts/cdp-visual-check.test.ts — Unit tests for the reusable CDP visual check helper (`scripts/cdp-visual-check.mjs`).
 * @scope Covers the CDP step sequence (`PUT /json/new?about:blank` -> `GET /json/activate/<id>` -> `Storage.clearDataForOrigin` -> `Page.navigate` -> readiness poll -> dual-viewport `Emulation.setDeviceMetricsOverride` + `Page.captureScreenshot` -> `GET /json/close/<id>`), readiness polling and timeout, `#webgpu-fallback` overlay rejection, `127.0.0.1` hostname enforcement, `finally` tab cleanup on errors, non-zero exit on page errors (`Runtime.exceptionThrown`, `console.error`, `Log.entryAdded` error), warning tolerance, CLI flag parsing, and `@module` header compliance.
 * @anti-scope Does not open a real browser or network socket; all CDP and HTTP calls run against an in-memory fake transport.
 * @invariants
 * - THE tests SHALL fail if any request is sent when `--url` or `--cdp` hostname is not `127.0.0.1`.
 * - THE tests SHALL fail if `Storage.clearDataForOrigin` is not called on `about:blank` before `Page.navigate`.
 * - THE tests SHALL fail if `GET /json/close/<id>` is skipped after any post-creation failure.
 * - THE tests SHALL fail if `Runtime.exceptionThrown`, `console.error`, or `Log.entryAdded` (`level: 'error'`) does not produce a non-zero exit code.
 * @see ../../scripts/cdp-visual-check.mjs
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import {
  assertLoopback127,
  AUDIT_LAYOUT_VIEWPORTS,
  createDefaultTransport,
  DEFAULT_AUDIT_PRESETS,
  DEFAULT_VIEWPORTS,
  parseArgs,
  runCli,
  runVisualCheck,
  type CdpEventListener,
  type CdpSession,
  type ReadinessState,
  type VisualCheckTransport,
} from '../../scripts/cdp-visual-check.mjs';

interface FakeHarnessOptions {
  targetId?: string;
  wsUrl?: string;
  readinessSequence?: ReadinessState[];
  failOnHttp?: 'PUT /json/new' | 'GET /json/activate';
  failOnCdpMethod?: string;
  navigateErrorText?: string;
  onNavigate?: (emit: (method: string, params: Record<string, unknown>) => void) => void;
  clockStepMs?: number;
  evaluateHandler?: (
    expression: string,
    params: Record<string, unknown>,
    ctx: {
      currentUrl: string;
      setCurrentUrl: (url: string) => void;
      viewport?: { width: number; height: number };
    },
  ) => unknown;
}

function createFakeTransport(opts: FakeHarnessOptions = {}) {
  const targetId = opts.targetId ?? 'TAB-42';
  const wsUrl = opts.wsUrl ?? `ws://127.0.0.1:9222/devtools/page/${targetId}`;
  const readiness = [...(opts.readinessSequence ?? [{ optionCount: 12, selectedPreset: 'f2-field-before-flow', fallbackDisplay: 'none', appReady: true }])];
  const steps: string[] = [];
  const sleepCalls: number[] = [];
  const writtenFiles = new Map<string, Buffer>();
  const listeners: CdpEventListener[] = [];
  let nowMs = 1000;
  const clockStep = opts.clockStepMs ?? 100;
  let currentUrl = 'about:blank';
  const viewport = { width: 1920, height: 1080 };
  const evaluateCtx = {
    get currentUrl() {
      return currentUrl;
    },
    setCurrentUrl(url: string) {
      currentUrl = url;
    },
    get viewport() {
      return viewport;
    },
  };

  const emit = (method: string, params: Record<string, unknown>): void => {
    for (const fn of listeners) fn(method, params);
  };

  const session: CdpSession = {
    onEvent(listener: CdpEventListener): void {
      listeners.push(listener);
    },
    async send(method: string, params: Record<string, unknown> = {}): Promise<unknown> {
      if (method === 'Storage.clearDataForOrigin') {
        steps.push(`CDP Storage.clearDataForOrigin ${String(params.origin)} (${String(params.storageTypes)})`);
      } else if (method === 'Page.navigate') {
        steps.push(`CDP Page.navigate ${String(params.url)}`);
      } else if (method === 'Page.reload') {
        steps.push('CDP Page.reload');
      } else if (method === 'Runtime.evaluate') {
        steps.push('CDP Runtime.evaluate');
      } else if (method === 'Emulation.setDeviceMetricsOverride') {
        viewport.width = Number(params.width) || 1920;
        viewport.height = Number(params.height) || 1080;
        steps.push(`CDP Emulation.setDeviceMetricsOverride ${String(params.width)}x${String(params.height)}`);
      } else if (method === 'Page.captureScreenshot') {
        steps.push(`CDP Page.captureScreenshot ${String(params.format ?? 'png')}`);
      } else {
        steps.push(`CDP ${method}`);
      }

      if (opts.failOnCdpMethod === method) {
        throw new Error(`Simulated CDP failure on ${method}`);
      }

      if (method === 'Page.navigate') {
        if (opts.navigateErrorText) return { frameId: 'F1', errorText: opts.navigateErrorText };
        currentUrl = String(params.url);
        opts.onNavigate?.(emit);
        return { frameId: 'F1' };
      }

      if (method === 'Runtime.evaluate') {
        if (opts.evaluateHandler) {
          const handled = opts.evaluateHandler(String(params.expression ?? ''), params, evaluateCtx);
          if (handled !== undefined) {
            return { result: { type: 'object', value: handled } };
          }
        }
        const next = readiness.length > 1 ? readiness.shift()! : readiness[0];
        return { result: { type: 'object', value: next } };
      }

      if (method === 'Page.captureScreenshot') {
        return { data: Buffer.from('fake-png-bytes').toString('base64') };
      }

      return {};
    },
    async close(): Promise<void> {
      steps.push('WS close');
    },
  };

  const transport: VisualCheckTransport = {
    async httpRequest(method: 'PUT' | 'GET', url: string) {
      const parsed = new URL(url);
      const label = `${method} ${parsed.pathname}${parsed.search}`;
      steps.push(`HTTP ${label}`);
      if (opts.failOnHttp && label.startsWith(opts.failOnHttp)) {
        throw new Error(`Simulated HTTP failure on ${label}`);
      }
      if (method === 'PUT' && parsed.pathname === '/json/new') {
        return {
          status: 200,
          text: JSON.stringify({ id: targetId, webSocketDebuggerUrl: wsUrl }),
          json: { id: targetId, webSocketDebuggerUrl: wsUrl },
        };
      }
      return { status: 200, text: 'OK' };
    },
    async connectWebSocket(url: string): Promise<CdpSession> {
      steps.push(`WS connect ${url}`);
      return session;
    },
    async writeFile(filePath: string, data: Buffer): Promise<void> {
      const normalized = filePath.replace(/\\/g, '/');
      steps.push(`WRITE ${normalized}`);
      writtenFiles.set(normalized, data);
    },
    async sleep(ms: number): Promise<void> {
      sleepCalls.push(ms);
      steps.push(`SLEEP ${ms}`);
      nowMs += Math.max(ms, clockStep);
    },
    now(): number {
      return nowMs;
    },
  };

  return { transport, steps, sleepCalls, writtenFiles, emit };
}

describe('cdp-visual-check: contract header & CLI parsing', () => {
  it('has a valid @module contract header with zero audit findings', () => {
    const src = readFileSync(resolve('scripts/cdp-visual-check.mjs'), 'utf8');
    const findings = auditHeaderSource('scripts/cdp-visual-check.mjs', src);
    expect(findings).toEqual([]);
  });

  it('parses CLI flags and falls back to documented defaults', () => {
    expect(parseArgs([])).toEqual({
      url: 'http://127.0.0.1:8124/',
      cdp: 'http://127.0.0.1:9222',
      out: 'artifacts/visual',
      label: 'visual',
      timeoutMs: 20000,
      settleMs: 0,
      session: 'intel',
      auditLayout: false,
      auditFallback: false,
      presets: [...DEFAULT_AUDIT_PRESETS],
    });

    expect(
      parseArgs([
        '--url',
        'http://127.0.0.1:8124/?step=2',
        '--cdp=http://127.0.0.1:9222',
        '--out',
        'artifacts/ux2',
        '--label',
        'ux2-before',
        '--timeout-ms',
        '15000',
        '--settle-ms',
        '1200',
        '--session',
        'intel',
      ]),
    ).toEqual({
      url: 'http://127.0.0.1:8124/?step=2',
      cdp: 'http://127.0.0.1:9222',
      out: 'artifacts/ux2',
      label: 'ux2-before',
      timeoutMs: 15000,
      settleMs: 1200,
      session: 'intel',
      auditLayout: false,
      auditFallback: false,
      presets: [...DEFAULT_AUDIT_PRESETS],
    });

    expect(parseArgs(['--audit-fallback'])).toMatchObject({ auditFallback: true });
    expect(parseArgs(['--audit-fallback=false'])).toMatchObject({ auditFallback: false });

    expect(
      parseArgs(['--audit-layout', '--presets', 'f2-field-before-flow, f4-capacitor']),
    ).toMatchObject({
      auditLayout: true,
      presets: ['f2-field-before-flow', 'f4-capacitor'],
    });
    expect(parseArgs(['--audit-layout=false'])).toMatchObject({ auditLayout: false });

    expect(() => parseArgs(['--session', 'bogus'])).toThrow(/expected nvidia or intel/);
    expect(() => parseArgs(['--settle-ms', '-1'])).toThrow(/Invalid --settle-ms/);
    expect(() => parseArgs(['--settle-ms', 'abc'])).toThrow(/Invalid --settle-ms/);
    expect(() => parseArgs(['--audit-layout=maybe'])).toThrow(/Invalid --audit-layout/);
    expect(() => parseArgs(['--presets', ' , '])).toThrow(/Invalid --presets/);
  });
});

describe('cdp-visual-check: 127.0.0.1 safety guard', () => {
  it('refuses any --url or --cdp whose hostname is not 127.0.0.1 before sending any request', async () => {
    const badInputs = [
      { url: 'http://localhost:8124/', cdp: 'http://127.0.0.1:9222' },
      { url: 'http://127.0.0.1:8124/', cdp: 'http://localhost:9222' },
      { url: 'http://[::1]:8124/', cdp: 'http://127.0.0.1:9222' },
      { url: 'http://127.0.0.2:8124/', cdp: 'http://127.0.0.1:9222' },
      { url: 'file:///tmp/index.html', cdp: 'http://127.0.0.1:9222' },
      { url: 'not-a-url', cdp: 'http://127.0.0.1:9222' },
    ];

    for (const input of badInputs) {
      const { transport, steps } = createFakeTransport();
      await expect(runVisualCheck(input, transport)).rejects.toThrow(/127\.0\.0\.1/);
      expect(steps).toEqual([]);
    }
  });

  it('assertLoopback127 accepts 127.0.0.1 and rejects localhost', () => {
    expect(assertLoopback127('http://127.0.0.1:8124/path?x=1', '--url').origin).toBe('http://127.0.0.1:8124');
    expect(() => assertLoopback127('http://localhost:8124/', '--url')).toThrow(/127\.0\.0\.1/);
  });
});

describe('cdp-visual-check: step order & readiness polling', () => {
  it('executes the exact CDP visual check sequence and tolerates non-error warnings', async () => {
    const { transport, steps, writtenFiles } = createFakeTransport({
      readinessSequence: [
        { optionCount: 0, selectedPreset: '', fallbackDisplay: 'none', appReady: false },
        { optionCount: 0, selectedPreset: '', fallbackDisplay: 'none', appReady: false },
        { optionCount: 12, selectedPreset: 'f2-field-before-flow', fallbackDisplay: 'none', appReady: true },
      ],
      onNavigate(emit) {
        emit('Log.entryAdded', {
          entry: { level: 'warning', text: 'powerPreference option is currently ignored on Windows' },
        });
      },
    });

    const result = await runVisualCheck(
      {
        url: 'http://127.0.0.1:8124/?probe=1#test',
        cdp: 'http://127.0.0.1:9222',
        out: 'artifacts/visual',
        label: 'clean',
        timeoutMs: 5000,
      },
      transport,
    );

    expect(result.ok).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(result.origin).toBe('http://127.0.0.1:8124');
    expect(result.optionCount).toBe(12);
    expect(result.selectedPreset).toBe('f2-field-before-flow');
    expect(result.errors).toEqual([]);
    expect(result.warnings).toEqual(['[Log.warning] powerPreference option is currently ignored on Windows']);
    expect(result.screenshots).toEqual([
      'artifacts/visual/clean-1920x1080.png',
      'artifacts/visual/clean-390x844.png',
    ]);
    expect(DEFAULT_VIEWPORTS).toEqual([
      { width: 1920, height: 1080 },
      { width: 390, height: 844 },
    ]);
    expect(writtenFiles.size).toBe(2);

    expect(steps).toEqual([
      'HTTP PUT /json/new?about:blank',
      'HTTP GET /json/activate/TAB-42',
      'WS connect ws://127.0.0.1:9222/devtools/page/TAB-42',
      'CDP Storage.clearDataForOrigin http://127.0.0.1:8124 (all)',
      'CDP Runtime.enable',
      'CDP Log.enable',
      'CDP Page.enable',
      'CDP Page.navigate http://127.0.0.1:8124/?probe=1#test',
      'CDP Runtime.evaluate',
      'SLEEP 50',
      'CDP Runtime.evaluate',
      'SLEEP 50',
      'CDP Runtime.evaluate',
      'CDP Emulation.setDeviceMetricsOverride 1920x1080',
      'CDP Page.captureScreenshot png',
      'WRITE artifacts/visual/clean-1920x1080.png',
      'CDP Emulation.setDeviceMetricsOverride 390x844',
      'CDP Page.captureScreenshot png',
      'WRITE artifacts/visual/clean-390x844.png',
      'WS close',
      'HTTP GET /json/close/TAB-42',
    ]);
  });

  it('waits for dataset.appReady === true after optionCount becomes non-zero', async () => {
    const { transport, steps, writtenFiles } = createFakeTransport({
      readinessSequence: [
        { optionCount: 12, selectedPreset: 'f2-field-before-flow', fallbackDisplay: 'none', appReady: false },
        { optionCount: 12, selectedPreset: 'f2-field-before-flow', fallbackDisplay: 'none', appReady: true },
      ],
    });
    const result = await runVisualCheck({ timeoutMs: 5000 }, transport);
    expect(result.ok).toBe(true);
    expect(steps.filter((s) => s === 'CDP Runtime.evaluate')).toHaveLength(2);
    expect(steps).toContain('SLEEP 50');
    expect(writtenFiles.size).toBe(2);
  });

  it('fails on readiness poll timeout and still closes the tab in finally', async () => {
    const { transport, steps } = createFakeTransport({
      readinessSequence: [{ optionCount: 0, selectedPreset: '', fallbackDisplay: 'none', appReady: true }],
      clockStepMs: 250,
    });

    await expect(
      runVisualCheck({ timeoutMs: 600, pollIntervalMs: 250 }, transport),
    ).rejects.toThrow(/Timed out after 600 ms/i);

    expect(steps.at(-2)).toBe('WS close');
    expect(steps.at(-1)).toBe('HTTP GET /json/close/TAB-42');
  });

  it('fails immediately if #webgpu-fallback is visible (display !== "none") and closes the tab', async () => {
    const { transport, steps, writtenFiles } = createFakeTransport({
      readinessSequence: [{ optionCount: 0, selectedPreset: '', fallbackDisplay: 'flex', appReady: false }],
    });

    await expect(runVisualCheck({}, transport)).rejects.toThrow(/#webgpu-fallback/i);
    expect(writtenFiles.size).toBe(0);
    expect(steps.at(-2)).toBe('WS close');
    expect(steps.at(-1)).toBe('HTTP GET /json/close/TAB-42');
  });

  it('waits settleMs after waitForAppReady and before capturing viewports when settleMs > 0', async () => {
    const { transport, steps, sleepCalls } = createFakeTransport();
    const res = await runVisualCheck({ settleMs: 1200 }, transport);
    expect(res.ok).toBe(true);
    expect(sleepCalls).toEqual([1200]);
    const evalIdx = steps.indexOf('CDP Runtime.evaluate');
    const settleIdx = steps.indexOf('SLEEP 1200');
    const metricsIdx = steps.indexOf('CDP Emulation.setDeviceMetricsOverride 1920x1080');
    expect(evalIdx).toBeGreaterThan(-1);
    expect(settleIdx).toBe(evalIdx + 1);
    expect(metricsIdx).toBe(settleIdx + 1);
  });
});

describe('cdp-visual-check: tab cleanup & page error handling', () => {
  it('closes the target tab even when an intermediate step throws', async () => {
    const { transport, steps } = createFakeTransport({
      failOnCdpMethod: 'Page.captureScreenshot',
    });

    await expect(runVisualCheck({}, transport)).rejects.toThrow(/Simulated CDP failure on Page\.captureScreenshot/);
    expect(steps.at(-2)).toBe('WS close');
    expect(steps.at(-1)).toBe('HTTP GET /json/close/TAB-42');
  });

  it('closes the target tab when GET /json/activate/<id> fails', async () => {
    const { transport, steps } = createFakeTransport({
      failOnHttp: 'GET /json/activate',
    });

    await expect(runVisualCheck({}, transport)).rejects.toThrow(/Simulated HTTP failure/);
    expect(steps).toEqual([
      'HTTP PUT /json/new?about:blank',
      'HTTP GET /json/activate/TAB-42',
      'HTTP GET /json/close/TAB-42',
    ]);
  });

  it('collects Runtime.exceptionThrown, console.error, and Log.entryAdded errors and exits non-zero', async () => {
    const errorCases: Array<{
      name: string;
      trigger: (emit: (method: string, params: Record<string, unknown>) => void) => void;
      expectedSubstring: string;
    }> = [
      {
        name: 'Runtime.exceptionThrown',
        trigger: (emit) =>
          emit('Runtime.exceptionThrown', {
            exceptionDetails: {
              text: 'Uncaught TypeError: Cannot read properties of null',
              exception: { description: 'TypeError: Cannot read properties of null' },
            },
          }),
        expectedSubstring: 'TypeError: Cannot read properties of null',
      },
      {
        name: 'console.error',
        trigger: (emit) =>
          emit('Runtime.consoleAPICalled', {
            type: 'error',
            args: [{ type: 'string', value: 'Shader compilation failed' }],
          }),
        expectedSubstring: 'Shader compilation failed',
      },
      {
        name: 'Log.entryAdded error',
        trigger: (emit) =>
          emit('Log.entryAdded', {
            entry: { level: 'error', text: 'GPUDevice lost during dispatch' },
          }),
        expectedSubstring: 'GPUDevice lost during dispatch',
      },
    ];

    for (const tc of errorCases) {
      const { transport, steps } = createFakeTransport({
        onNavigate: tc.trigger,
      });
      const outLines: string[] = [];
      const errLines: string[] = [];
      const code = await runCli(['--label', tc.name.replace(/\W+/g, '-')], {
        transport,
        stdout: (line) => outLines.push(line),
        stderr: (line) => errLines.push(line),
      });

      expect(code, `Expected non-zero exit code for ${tc.name}`).toBe(1);
      expect(errLines.join('\n')).toContain(tc.expectedSubstring);
      expect(steps.at(-1)).toBe('HTTP GET /json/close/TAB-42');
    }
  });
});

describe('cdp-visual-check: on-demand session and server management in runCli', () => {
  it('reuses an already-answering server without starting serve.js, while launching Chrome via withChromeSession', async () => {
    const lifecycle: string[] = [];
    const { transport, steps } = createFakeTransport({
      wsUrl: 'ws://127.0.0.1:9333/devtools/page/TAB-42',
    });

    const code = await runCli(['--label', 'reuse-test'], {
      transport,
      stdout: () => {},
      stderr: () => {},
      withChromeSession: async (opts, fn) => {
        lifecycle.push(`session:start:${opts.adapter}`);
        try {
          return await fn('http://127.0.0.1:9333');
        } finally {
          lifecycle.push('session:stop');
        }
      },
      probeUrl: async (url) => {
        lifecycle.push(`probe:${url}`);
        return true;
      },
      startServer: async () => {
        lifecycle.push('server:start');
        return {
          url: 'http://127.0.0.1:8125/',
          pid: 12345,
          stop: async () => {
            lifecycle.push('server:stop');
          },
        };
      },
    });

    expect(code).toBe(0);
    expect(lifecycle).toEqual([
      'session:start:intel',
      'probe:http://127.0.0.1:8124/',
      'session:stop',
    ]);
    expect(steps).toContain('CDP Page.navigate http://127.0.0.1:8124/');
  });

  it('starts an on-demand server when 8124 does not answer and stops it before tearing down Chrome', async () => {
    const lifecycle: string[] = [];
    const { transport, steps } = createFakeTransport({
      wsUrl: 'ws://127.0.0.1:9333/devtools/page/TAB-42',
    });

    const code = await runCli(['--session', 'intel', '--label', 'cold-start'], {
      transport,
      stdout: () => {},
      stderr: () => {},
      withChromeSession: async (opts, fn) => {
        lifecycle.push(`session:start:${opts.adapter}`);
        try {
          return await fn('http://127.0.0.1:9333');
        } finally {
          lifecycle.push('session:stop');
        }
      },
      probeUrl: async (url) => {
        lifecycle.push(`probe:${url}`);
        return false;
      },
      startServer: async () => {
        lifecycle.push('server:start');
        return {
          url: 'http://127.0.0.1:8125/',
          pid: 54321,
          stop: async () => {
            lifecycle.push('server:stop');
          },
        };
      },
    });

    expect(code).toBe(0);
    expect(lifecycle).toEqual([
      'session:start:intel',
      'probe:http://127.0.0.1:8124/',
      'server:start',
      'server:stop',
      'session:stop',
    ]);
    expect(steps).toContain('CDP Storage.clearDataForOrigin http://127.0.0.1:8125 (all)');
    expect(steps).toContain('CDP Page.navigate http://127.0.0.1:8125/');
  });

  it('stops the on-demand server and tears down Chrome when runVisualCheck throws', async () => {
    const lifecycle: string[] = [];
    const errLines: string[] = [];
    const { transport } = createFakeTransport({
      wsUrl: 'ws://127.0.0.1:9333/devtools/page/TAB-42',
      failOnCdpMethod: 'Page.captureScreenshot',
    });

    const code = await runCli(['--label', 'fail-cleanup'], {
      transport,
      stdout: () => {},
      stderr: (line) => errLines.push(line),
      withChromeSession: async (opts, fn) => {
        lifecycle.push(`session:start:${opts.adapter}`);
        try {
          return await fn('http://127.0.0.1:9333');
        } finally {
          lifecycle.push('session:stop');
        }
      },
      probeUrl: async () => {
        lifecycle.push('probe');
        return false;
      },
      startServer: async () => {
        lifecycle.push('server:start');
        return {
          url: 'http://127.0.0.1:8126/',
          pid: 99999,
          stop: async () => {
            lifecycle.push('server:stop');
          },
        };
      },
    });

    expect(code).toBe(1);
    expect(errLines.join('\n')).toContain('Simulated CDP failure on Page.captureScreenshot');
    expect(lifecycle).toEqual([
      'session:start:intel',
      'probe',
      'server:start',
      'server:stop',
      'session:stop',
    ]);
  });

  it('attaches to an existing Chrome without calling withChromeSession when --cdp is passed, and skips server management when --url is passed', async () => {
    const lifecycle: string[] = [];
    const { transport } = createFakeTransport({
      wsUrl: 'ws://127.0.0.1:9222/devtools/page/TAB-42',
    });

    const code = await runCli(
      ['--cdp', 'http://127.0.0.1:9222', '--url', 'http://127.0.0.1:8129/', '--label', 'attach-only'],
      {
        transport,
        stdout: () => {},
        stderr: () => {},
        withChromeSession: async (_opts, fn) => {
          lifecycle.push('session:start');
          return fn('http://127.0.0.1:9333');
        },
        probeUrl: async () => {
          lifecycle.push('probe');
          return false;
        },
        startServer: async () => {
          lifecycle.push('server:start');
          return { url: 'http://127.0.0.1:8125/', pid: 1, stop: async () => {} };
        },
      },
    );

    expect(code).toBe(0);
    expect(lifecycle).toEqual([]);
  });
});


describe('cdp-visual-check: --audit-layout checks and JSON output', () => {
  function createAuditEvaluateHandler(
    opts: { failBandT1?: boolean; failVisibleHidden?: boolean } = {},
  ) {
    const presetHashes: Record<string, string> = {
      'f2-field-before-flow': 'a1b2c3d4',
      'f4-capacitor': 'a1b2c3d5',
      'f8-pn-diode': 'a1b2c3d6',
      'f9-mosfet-transistor': 'a1b2c3d9',
      'f10-rc-lowpass': 'a1b2c3d7',
      'f11-rc-highpass': 'a1b2c3d8',
    };
    let currentPreset = 'f2-field-before-flow';
    let diffState = 'pristine';
    let stepIndex = 0;

    const handler = (
      expression: string,
      ctx?: { viewport?: { width: number; height: number } },
    ): unknown => {
      const vpWidth = ctx?.viewport?.width ?? 1920;
      if (expression.includes('const optionCount')) return undefined;
      if (expression.includes('readyState: document.readyState')) return undefined;
      if (expression === "document.documentElement.dataset.presetHash || ''") {
        return presetHashes[currentPreset];
      }
      if (expression.includes('select.dispatchEvent')) {
        const m = expression.match(/select\.value = ("(?:[^"\\]|\\.)*")/);
        if (m) currentPreset = JSON.parse(m[1]);
        return true;
      }
      if (expression.includes("preset: select && typeof select.value === 'string'")) {
        return { preset: currentPreset, hash: presetHashes[currentPreset] };
      }
      if (expression.includes("fetch('/lessons/f2-field-before-flow.json')")) {
        return {
          v: 1,
          presetId: 'f2-field-before-flow',
          title: '1. Field Before Flow (First Lesson)',
          scene: {},
          layers: 0,
          probes: [],
        };
      }
      if (expression.includes('localStorage.setItem("electron-canvas:experiment-state:v2"')) {
        const m = expression.match(
          /localStorage\.setItem\("electron-canvas:experiment-state:v2",\s*("(?:\\.|[^"\\])*")\)/,
        );
        if (m) {
          const payload = JSON.parse(JSON.parse(m[1]));
          if (payload.presetHash === presetHashes['f2-field-before-flow']) diffState = 'edited';
          else if (payload.presetHash === '00000000') diffState = 'outdated';
          else diffState = 'unknown';
        }
        return true;
      }
      if (expression.includes('localStorage.removeItem("electron-canvas:experiment-state:v2"')) {
        diffState = 'pristine';
        return true;
      }
      if (expression.includes("localStorage.getItem('electron-canvas:experiment-state:v2')")) {
        return { zoom: '184%', ax: 36.3, ay: 19.5, hasV1: true };
      }
      const clickMatch = /const el = document\.getElementById\("([^"]+)"\);/.exec(expression);
      if (clickMatch && expression.includes('el.click();')) {
        if (clickMatch[1] === 'btn-mobile-step-next') stepIndex = Math.min(3, stepIndex + 1);
        if (clickMatch[1] === 'btn-mobile-step-prev') stepIndex = Math.max(0, stepIndex - 1);
        return true;
      }
      if (expression.includes("bar.querySelectorAll('button, select')")) {
        const barHeight = vpWidth <= 768 ? 48 : 44;
        const visible = diffState !== 'pristine';
        return {
          diffState,
          badgeHidden: diffState === 'pristine',
          badgeVisible: visible,
          badgeWidth: visible ? (vpWidth <= 768 ? 64 : 60) : 0,
          badgeHeight: visible ? (vpWidth <= 768 ? 48 : 28) : 0,
          selectWidth: vpWidth <= 768 ? 98 : 250,
          barHeight,
          childCount: visible ? 13 : 12,
          controlCount: visible ? 13 : 12,
          smallControlCount: 0,
          smallControls: [],
          overlaps: [],
          contained: true,
        };
      }
      if (expression.includes('boot-loading-overlay')) return { appReady: true, bootHidden: true };
      if (expression.includes("getElementById('band-t1')")) {
        return {
          present: true,
          height: opts.failBandT1 ? 40 : 34,
          top: 48,
          bottom: opts.failBandT1 ? 88 : 82,
        };
      }
      if (expression.includes("querySelectorAll('#teacher-drawer .drawer-tab')")) {
        return {
          barHeight: 48,
          checked: 20,
          offenders: [],
          teacherOpen: true,
          drawerTabs: [
            { width: 64, height: 48 },
            { width: 60, height: 48 },
            { width: 52, height: 48 },
          ],
          closeDrawer: { width: 48, height: 48 },
        };
      }
      if (expression.includes('visibleRows')) {
        return { checked: 10, visibleRows: 10, offenders: [] };
      }
      if (expression.includes("const btnLeft = document.getElementById('btn-toggle-left-sidebar')")) {
        return {
          present: true,
          centerWidth: 1024,
          leftVisible: true,
          rightVisible: true,
          selectWidth: 142,
          leftOpen: true,
          leftCenterWidth: 1024,
          leftScrim: true,
          leftClosed: true,
          leftScrimClosed: true,
          rightOpen: true,
          rightCenterWidth: 1024,
          rightScrim: true,
          rightClosed: true,
          rightScrimClosed: true,
          teacherOpen: true,
          teacherPosition: 'fixed',
          teacherCenterWidth: 1024,
          teacherScrim: true,
          teacherClosed: true,
          teacherScrimClosed: true,
          relocked: true,
        };
      }
      if (expression.includes("const rightBtn = document.getElementById('btn-toggle-right-sidebar')")) {
        return {
          selectWidth: 150,
          leftVisible: true,
          rightVisible: true,
          rightContained: true,
          overflowVisible: true,
          overflowContained: true,
        };
      }
      if (
        expression.includes("const btn = document.getElementById('btn-teacher-toggle');") &&
        expression.includes("const center = document.getElementById('center-column');")
      ) {
        return { present: true, open: true, centerWidth: 736, closed: true };
      }
      if (expression.includes("getElementById('btn-dock-band')")) {
        return {
          present: true,
          height: 169,
          bandHidden: true,
          bandDisplayNone: true,
          bandLabelsHidden: true,
          labelsCount: 2,
          restoredHidden: true,
          labelsRestored: true,
        };
      }
      if (expression.includes("const selector = 'button, select, a[href]")) {
        return { checked: 13, offenders: [] };
      }
      if (expression.includes("getElementById('entry-banner')")) {
        return {
          present: true,
          visibleBefore: true,
          heightBefore: 32,
          scrollW: 1200,
          clientW: 1200,
          scopeBottom: 719,
          tabBarBottom: 0,
          vh: 720,
          storageBefore: null,
          dismissedVal: '1',
          storageAfter: null,
          hiddenAfter: true,
        };
      }
      if (expression.includes("const tabBar = document.getElementById('mobile-tab-bar');")) {
        return {
          canvasWidth: 390,
          canvasHeight: 686,
          tabBarHeight: 56,
          tabCount: 5,
          brushesHidden: true,
          stepBarVisible: true,
          stepBarScrollWidth: 372,
          stepBarClientWidth: 372,
          stepLabel: '1/4 · 1. Thermal vs. Drift',
          scopeCollapsed: true,
          scopeHeaderScrollWidth: 390,
          scopeHeaderClientWidth: 390,
          innerHeight: 844,
        };
      }
      if (expression.includes("const bar = document.getElementById('mobile-step-bar');")) {
        return {
          label:
            stepIndex === 1
              ? '2/4 · 2. Surface Charges'
              : '1/4 · 1. Thermal vs. Drift',
          scrollWidth: 372,
          clientWidth: 372,
        };
      }
      if (expression.includes("const header = document.getElementById('scope-header');")) {
        return { collapsed: false, scrollWidth: 390, clientWidth: 390, height: 110 };
      }
      if (expression.includes('mobileOpen: Boolean(sheet') && expression.includes('scrimHidden: Boolean')) {
        return { visible: false, mobileOpen: false, scrimHidden: true, ariaExpanded: 'false' };
      }
      const sheetTabMatch = /const tab = "(guide|params|layers|probes)";/.exec(expression);
      if (sheetTabMatch) {
        const tab = sheetTabMatch[1];
        return {
          height: 300,
          width: 390,
          display: 'flex',
          overflowY: 'auto',
          mobileOpen: true,
          section: tab === 'guide' ? null : tab,
          active: true,
          ariaExpanded: 'true',
          probesNoteVisible: tab === 'probes',
          innerHeight: 844,
        };
      }
      if (
        expression.includes("const menu = document.getElementById('mobile-overflow-menu');") &&
        expression.includes('smallItems')
      ) {
        return { visible: true, height: 300, itemCount: 6, smallCount: 0, smallItems: [] };
      }
      if (
        expression.includes("const teacher = document.getElementById('teacher-drawer');") &&
        expression.includes('teacherVisible')
      ) {
        return {
          canvasWidth: 390,
          canvasHeight: 686,
          teacherVisible: true,
          teacherPosition: 'fixed',
          teacherHeight: 448,
          teacherOverflowY: 'auto',
          innerHeight: 844,
          scrimVisible: true,
        };
      }
      if (expression.includes('teacherHidden: Boolean')) {
        return { teacherHidden: true, scrimHidden: true };
      }
      if (expression.includes("const tab = document.getElementById('tab-brushes');")) {
        return { visible: true };
      }
      if (expression.includes("const panel = document.getElementById('panel-brushes');")) {
        return {
          height: 490,
          width: 390,
          display: 'flex',
          overflowY: 'auto',
          mobileOpen: true,
          innerHeight: 844,
        };
      }
      if (expression.includes('const wx = 23.5;')) {
        return {
          startX: 91,
          startY: 398,
          rect: { left: 0, top: 48, width: 390, height: 686 },
          fitZoom: 9.05,
        };
      }
      if (expression.includes("const pop = document.getElementById('psu-electrode-popover');")) {
        return {
          visible: true,
          rect: { left: 8, top: 475, right: 382, bottom: 782, width: 374, height: 307 },
          controlCount: 4,
          small: [],
        };
      }
      if (expression.includes('cx: rect.left + rect.width * 0.5')) {
        return { cx: 195, cy: 391, zoom: '184%', diffState: 'pristine' };
      }
      if (expression.includes('(32.5 - 35)')) {
        return { startX: 172, startY: 393, zoom: '184%' };
      }
      if (expression.includes("const zoomEl = document.getElementById('hud-zoom');")) {
        return { zoom: '461%', diffState: 'pristine' };
      }
      if (expression.includes("querySelectorAll('[hidden]')")) {
        return {
          visibleHiddenCount: opts.failVisibleHidden ? 1 : 0,
          offenders: opts.failVisibleHidden ? ['#btn-edit-lesson'] : [],
        };
      }
      if (expression.includes("const params = document.getElementById('panel-params');")) {
        return {
          panelParams: { scrollWidth: 200, clientWidth: 200 },
          panelBrushes: { scrollWidth: 200, clientWidth: 200 },
        };
      }
      if (expression.includes("querySelectorAll('.step-pill')")) {
        return { visibleCount: 4, maxOverflow: 0, offenders: [] };
      }
      if (expression.includes("text.includes('φ = — V')")) {
        return {
          present: true,
          text: 'Grid 70×40 · Cell (—, —) · —',
          hasPhi: false,
          hasE: false,
        };
      }
      if (expression.includes("getElementById('guidance-banner')")) {
        return { present: true, overlapsProtect: '0' };
      }
      if (expression.includes('const selectors = ')) {
        return { checked: 4, offenders: [] };
      }
      if (expression.includes("getElementById('scope-avg-select')")) {
        return {
          present: true,
          labelText: 'Smooth (512 steps)',
          width: 170,
          requiredWidth: 152,
          textWidth: 108,
          padL: 14,
          padR: 32,
          pass: true,
        };
      }
      return undefined;
    };
    return { handler, presetIds: Object.keys(presetHashes) };
  }

  it('runs the 5-viewport audit matrix, writes <label>-audit.json, and reports ok', async () => {
    const { handler, presetIds } = createAuditEvaluateHandler();
    const { transport, writtenFiles } = createFakeTransport({
      evaluateHandler: (expression, _params, ctx) => {
        if (expression.includes('readyState: document.readyState')) {
          return { href: ctx.currentUrl, readyState: 'complete' };
        }
        return handler(expression, ctx);
      },
    });

    const result = await runVisualCheck(
      {
        auditLayout: true,
        presets: presetIds,
        out: 'artifacts/visual/ux3',
        label: 'ux3-test',
        timeoutMs: 5000,
      },
      transport,
    );
    expect(result.ok).toBe(true);
    expect(result.exitCode).toBe(0);
    expect(result.audit).toBeDefined();
    expect(result.audit!.ok).toBe(true);
    expect(AUDIT_LAYOUT_VIEWPORTS).toEqual([
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]);
    expect(result.audit!.viewports).toEqual([
      { width: 1920, height: 1080 },
      { width: 1366, height: 768 },
      { width: 1280, height: 720 },
      { width: 1024, height: 768 },
      { width: 390, height: 844 },
    ]);
    const ids = new Set(result.audit!.checks.map((c) => c.id));
    for (const id of [
      'app-ready',
      'no-visible-hidden',
      'no-sidebar-overflow',
      'no-clipped-step-pills',
      'band-t1-inside-safe-rect',
      'scope-dock-geometry',
      'top-bar-height-and-diff-states',
      'mid-desktop-teacher-overlay',
      'callout-no-circuit-overlap',
      'no-gpu-status-placeholder',
      'no-text-clipping',
      'entry-banner-and-viewport-fit',
      'scope-avg-select-unclipped',
      'tablet-overlay-drawers',
      'phone-layout-and-touch',
      'mobile-touch-gestures',
    ]) {
      expect(ids.has(id), id).toBe(true);
    }
    expect(
      result.audit!.checks.some(
        (c) => c.id === 'phone-layout-and-touch' && c.preset === 'f2-field-before-flow',
      ),
    ).toBe(true);
    expect(
      result.audit!.checks.some(
        (c) => c.id === 'phone-layout-and-touch' && c.preset === 'f4-capacitor',
      ),
    ).toBe(true);
    expect(
      result.audit!.checks.some(
        (c) => c.id === 'mobile-touch-gestures' && c.preset === 'f4-capacitor',
      ),
    ).toBe(true);
    expect(result.audit!.checks.every((c) => c.pass)).toBe(true);
    expect(result.screenshots).toEqual([
      'artifacts/visual/ux3/ux3-test-1920x1080.png',
      'artifacts/visual/ux3/ux3-test-1366x768.png',
      'artifacts/visual/ux3/ux3-test-1280x720.png',
      'artifacts/visual/ux3/ux3-test-1024x768.png',
      'artifacts/visual/ux3/ux3-test-390x844.png',
    ]);
    expect(writtenFiles.has('artifacts/visual/ux3/ux3-test-audit.json')).toBe(true);
    const writtenAudit = JSON.parse(
      writtenFiles.get('artifacts/visual/ux3/ux3-test-audit.json')!.toString('utf8'),
    );
    expect(writtenAudit.ok).toBe(true);
    expect(writtenAudit.checks.length).toBe(result.audit!.checks.length);
  });

  it('reports ok: false and exits non-zero when any audit check fails', async () => {
    const { handler, presetIds } = createAuditEvaluateHandler({
      failBandT1: true,
      failVisibleHidden: true,
    });
    const { transport } = createFakeTransport({
      evaluateHandler: (expression, _params, ctx) => {
        if (expression.includes('readyState: document.readyState')) {
          return { href: ctx.currentUrl, readyState: 'complete' };
        }
        return handler(expression, ctx);
      },
    });
    const result = await runVisualCheck(
      { auditLayout: true, presets: presetIds, timeoutMs: 5000 },
      transport,
    );
    expect(result.ok).toBe(false);
    expect(result.exitCode).toBe(1);
    expect(result.audit?.ok).toBe(false);
    const failedIds = result.audit!.checks.filter((c) => !c.pass).map((c) => c.id);
    expect(failedIds).toContain('band-t1-inside-safe-rect');
    expect(failedIds).toContain('no-visible-hidden');
  });
});

describe('C3: createDefaultTransport.connectWebSocket bounded pre-open startup retries', () => {
  it('retries pre-open handshake error+close (1 attempt per socket) with [50, 100, 200] ms backoff and does 0 post-open retries', async () => {
    const delays: number[] = [];
    const sleepImpl = async (ms: number): Promise<void> => {
      delays.push(ms);
    };

    const makeMockWsClass = (behaviors: Array<'error+close' | 'close' | 'open'>) => {
      let idx = 0;
      const constructed = { count: 0 };
      class MockWS {
        static OPEN = 1;
        static CONNECTING = 0;
        readyState = 0;
        private map = new Map<string, Set<(ev?: unknown) => void>>();
        constructor(_url: string) {
          constructed.count += 1;
          const mode = behaviors[Math.min(idx++, behaviors.length - 1)];
          queueMicrotask(() => {
            if (mode === 'error+close') {
              this.emit('error', { message: 'ECONNREFUSED' });
              this.emit('close');
            } else if (mode === 'close') {
              this.emit('close');
            } else {
              this.readyState = 1;
              this.emit('open');
            }
          });
        }
        addEventListener(type: string, fn: (ev?: unknown) => void): void {
          if (!this.map.has(type)) this.map.set(type, new Set());
          this.map.get(type)!.add(fn);
        }
        removeEventListener(type: string, fn: (ev?: unknown) => void): void {
          this.map.get(type)?.delete(fn);
        }
        emit(type: string, ev?: unknown): void {
          for (const fn of [...(this.map.get(type) ?? [])]) fn(ev);
        }
        send(raw: string): void {
          const parsed = JSON.parse(raw) as { id: number };
          queueMicrotask(() => this.emit('message', { data: JSON.stringify({ id: parsed.id, result: { ok: true } }) }));
        }
        close(): void {
          this.readyState = 3;
          this.emit('close');
        }
      }
      return { MockWS, constructed };
    };

    const { MockWS: FlakyWS, constructed: flakyCount } = makeMockWsClass(['error+close', 'close', 'open']);
    const transport = createDefaultTransport({ WebSocketImpl: FlakyWS, sleepImpl });
    const session = await transport.connectWebSocket('ws://127.0.0.1:9333/devtools/page/1');
    expect(flakyCount.count).toBe(3);
    expect(delays).toEqual([50, 100]);
    expect(await session.send('Page.enable')).toEqual({ ok: true });
    await session.close();

    delays.length = 0;
    const { MockWS: AlwaysFailWS, constructed: failCount } = makeMockWsClass(['close', 'close', 'close', 'close']);
    const failTransport = createDefaultTransport({ WebSocketImpl: AlwaysFailWS, sleepImpl });
    await expect(failTransport.connectWebSocket('ws://127.0.0.1:9333/devtools/page/1')).rejects.toThrow(/closed before opening/);
    expect(failCount.count).toBe(4);
    expect(delays).toEqual([50, 100, 200]);
  });
});
