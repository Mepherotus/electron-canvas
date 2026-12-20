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
}

function createFakeTransport(opts: FakeHarnessOptions = {}) {
  const targetId = opts.targetId ?? 'TAB-42';
  const wsUrl = opts.wsUrl ?? `ws://127.0.0.1:9222/devtools/page/${targetId}`;
  const readiness = [...(opts.readinessSequence ?? [{ optionCount: 12, selectedPreset: 'f2-field-before-flow', fallbackDisplay: 'none' }])];
  const steps: string[] = [];
  const sleepCalls: number[] = [];
  const writtenFiles = new Map<string, Buffer>();
  const listeners: CdpEventListener[] = [];
  let nowMs = 1000;
  const clockStep = opts.clockStepMs ?? 100;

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
        opts.onNavigate?.(emit);
        return { frameId: 'F1' };
      }

      if (method === 'Runtime.evaluate') {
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
    });

    expect(() => parseArgs(['--session', 'bogus'])).toThrow(/expected nvidia or intel/);
    expect(() => parseArgs(['--settle-ms', '-1'])).toThrow(/Invalid --settle-ms/);
    expect(() => parseArgs(['--settle-ms', 'abc'])).toThrow(/Invalid --settle-ms/);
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
        { optionCount: 0, selectedPreset: '', fallbackDisplay: 'none' },
        { optionCount: 0, selectedPreset: '', fallbackDisplay: 'none' },
        { optionCount: 12, selectedPreset: 'f2-field-before-flow', fallbackDisplay: 'none' },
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

  it('fails on readiness poll timeout and still closes the tab in finally', async () => {
    const { transport, steps } = createFakeTransport({
      readinessSequence: [{ optionCount: 0, selectedPreset: '', fallbackDisplay: 'none' }],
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
      readinessSequence: [{ optionCount: 0, selectedPreset: '', fallbackDisplay: 'flex' }],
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
