/**
 * @module tests/scripts/browser-session.test.ts — Unit tests for the long-running Intel browser session manager (`scripts/browser-session.mjs`).
 * @scope Covers `@module` EARS header compliance, CLI argument parsing, idempotent `browserUp`, stale `.browser-session.json` recovery, foreign `9222` refusal (`exit 2`), wrong-adapter (`exit 3`) / readiness (`exit 4`) / lock-timeout (`exit 75`) propagation, `browserDown` owned-only teardown (`isServerProcessAlive`-guarded `spawnedServerPid` and `C:\temp\ec-browser-intel` sweep), `browserStatus` health states, and `runHolder` LIFO signal/failure cleanup with fake dependencies.
 * @anti-scope Must never launch a real Windows Chrome, touch port `9222`, or start a real `serve.js` process; all process, HTTP, and CDP calls run against in-memory fakes and temp directories.
 * @invariants
 * - THE tests SHALL fail if `browserUp` attaches to or replaces a foreign Chrome on port `9222`, or if `browserDown` stops a foreign Chrome or pre-existing server (`reusedServer: true`).
 * - THE tests SHALL fail if `runHolder` writes `.browser-session.json` before `intel` vendor verification passes, or skips LIFO cleanup on signal or failure.
 * @see ../../scripts/browser-session.mjs
 * @see ../../scripts/gpu-session.mjs
 */

import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import {
  BROWSER_LOCK_KEY,
  BROWSER_PROFILE,
  browserDown,
  browserStatus,
  browserUp,
  parseBrowserArgs,
  readBrowserSession,
  runCli,
  runHolder,
  type BrowserSessionDeps,
  type BrowserSessionRecord,
} from '../../scripts/browser-session.mjs';
import { WrongAdapterError } from '../../scripts/gpu-session.mjs';

const VERSION_9222 = { webSocketDebuggerUrl: 'ws://127.0.0.1:9222/devtools/browser/intel-1' };

function makeRecord(overrides: Partial<BrowserSessionRecord> = {}): BrowserSessionRecord {
  return {
    holderPid: 4242,
    port: 9222,
    cdpUrl: 'http://127.0.0.1:9222',
    appUrl: 'http://127.0.0.1:8124/',
    serverPort: 8124,
    reusedServer: false,
    spawnedServerPid: 5252,
    profile: BROWSER_PROFILE,
    adapter: 'intel',
    startedAt: '2026-11-16T12:00:00.000Z',
    ...overrides,
  };
}

describe('browser-session contract header & CLI parsing', () => {
  it('passes auditHeaderSource with zero findings', () => {
    const src = readFileSync(resolve('scripts/browser-session.mjs'), 'utf8');
    expect(auditHeaderSource('scripts/browser-session.mjs', src)).toEqual([]);
  });

  it('parses up, down, status, --holder and --json, and refuses non-127.0.0.1 or unknown flags', () => {
    expect(parseBrowserArgs(['up'])).toMatchObject({ command: 'up', json: false, port: 9222, appUrl: 'http://127.0.0.1:8124/' });
    expect(parseBrowserArgs(['down', '--json'])).toMatchObject({ command: 'down', json: true });
    expect(parseBrowserArgs(['status'])).toMatchObject({ command: 'status', json: false });
    expect(parseBrowserArgs(['--holder', '--port', '9222'])).toMatchObject({ command: 'holder', port: 9222 });
    expect(() => parseBrowserArgs([])).toThrow(/Usage/);
    expect(() => parseBrowserArgs(['restart'])).toThrow(/Unknown argument/);
    expect(() => parseBrowserArgs(['up', '--app-url', 'http://localhost:8124/'])).toThrow(/127\.0\.0\.1/);
  });
});

describe('browserUp, browserDown, browserStatus and runHolder', () => {
  const temps: string[] = [];
  afterEach(() => {
    while (temps.length > 0) {
      rmSync(temps.pop()!, { recursive: true, force: true });
    }
  });

  const makeTempPaths = () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-browser-session-test-'));
    temps.push(dir);
    return {
      dir,
      sessionFile: join(dir, '.browser-session.json'),
      serverInfoFile: join(dir, '.server-info.json'),
    };
  };

  it('readBrowserSession returns null when missing or invalid and parses valid JSON', () => {
    const { sessionFile } = makeTempPaths();
    expect(readBrowserSession(sessionFile)).toBeNull();
    writeFileSync(sessionFile, '{bad json');
    expect(readBrowserSession(sessionFile)).toBeNull();
    writeFileSync(sessionFile, JSON.stringify({ port: 9222 }));
    expect(readBrowserSession(sessionFile)).toBeNull();
    const rec = makeRecord();
    writeFileSync(sessionFile, JSON.stringify(rec));
    expect(readBrowserSession(sessionFile)).toEqual(rec);
  });

  it('browserUp spawns holder on cold start, writes session, and is idempotent on repeat call', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    let spawnCount = 0;
    let fakeNow = 1000;
    const rec = makeRecord({ holderPid: 7777 });

    const deps: Partial<BrowserSessionDeps> = {
      isHolderAlive: (pid) => pid === 7777 && existsSync(sessionFile),
      fetchVersion: async () => (existsSync(sessionFile) ? VERSION_9222 : null),
      probeUrl: async () => true,
      spawnHolder: () => {
        spawnCount += 1;
        writeFileSync(sessionFile, JSON.stringify(rec));
        return { pid: 7777, exitPromise: new Promise(() => {}) };
      },
      sleep: async (ms) => {
        fakeNow += ms;
      },
      now: () => fakeNow,
    };

    const first = await browserUp({ sessionFile, serverInfoFile }, deps);
    expect(first).toMatchObject({ ok: true, exitCode: 0, status: 'running', alreadyRunning: false, session: rec });
    expect(spawnCount).toBe(1);

    const second = await browserUp({ sessionFile, serverInfoFile }, deps);
    expect(second).toMatchObject({ ok: true, exitCode: 0, status: 'running', alreadyRunning: true, session: rec });
    expect(spawnCount).toBe(1);
  });

  it('browserUp refuses a foreign Chrome on port 9222 with exit 2 without spawning', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    let spawned = false;
    const res = await browserUp(
      { sessionFile, serverInfoFile },
      {
        fetchVersion: async () => VERSION_9222,
        spawnHolder: () => {
          spawned = true;
          return { pid: 1, exitPromise: new Promise(() => {}) };
        },
      },
    );
    expect(res).toMatchObject({ ok: false, exitCode: 2, status: 'refused' });
    expect(spawned).toBe(false);
    expect(existsSync(sessionFile)).toBe(false);
  });

  it('browserUp recovers stale .browser-session.json by sweeping ec-browser-intel Chrome and isServerProcessAlive-verified server', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    const stale = makeRecord({ holderPid: 1111, spawnedServerPid: 2222 });
    writeFileSync(sessionFile, JSON.stringify(stale));
    writeFileSync(serverInfoFile, JSON.stringify({ pid: 2222, port: 8124, status: 'running' }));

    const log: string[] = [];
    let chromeLeftovers = 2;
    let serverAlive = true;
    const fresh = makeRecord({ holderPid: 3333, spawnedServerPid: null, reusedServer: true });

    const res = await browserUp(
      { sessionFile, serverInfoFile },
      {
        isHolderAlive: () => false,
        countChromeProcesses: async (profile) => {
          log.push(`countChrome:${profile}`);
          return chromeLeftovers;
        },
        stopChromeProcesses: async (profile) => {
          log.push(`stopChrome:${profile}`);
          chromeLeftovers = 0;
        },
        isServerProcessAlive: (pid) => pid === 2222 && serverAlive,
        signalPid: (pid, sig) => {
          log.push(`signal:${pid}:${sig}`);
          if (pid === 2222 && sig === 'SIGTERM') serverAlive = false;
          return true;
        },
        removeServerInfo: (file, expectedPid) => {
          log.push(`removeServerInfo:${expectedPid}`);
          if (expectedPid === 2222 && existsSync(file!)) rmSync(file!);
          return true;
        },
        fetchVersion: async () => null,
        spawnHolder: () => {
          log.push('spawnHolder');
          writeFileSync(sessionFile, JSON.stringify(fresh));
          return { pid: 3333, exitPromise: new Promise(() => {}) };
        },
      },
    );

    expect(res).toMatchObject({ ok: true, exitCode: 0, session: fresh });
    expect(log).toEqual([
      `countChrome:${BROWSER_PROFILE}`,
      `stopChrome:${BROWSER_PROFILE}`,
      'signal:2222:SIGTERM',
      'removeServerInfo:2222',
      'spawnHolder',
    ]);
    expect(existsSync(serverInfoFile)).toBe(false);
  });

  it('browserUp propagates holder exit codes 2, 3, 4, and 75 on startup failure', async () => {
    for (const code of [2, 3, 4, 75]) {
      const { sessionFile, serverInfoFile } = makeTempPaths();
      const res = await browserUp(
        { sessionFile, serverInfoFile },
        {
          fetchVersion: async () => null,
          spawnHolder: () => ({
            pid: 9000 + code,
            exitPromise: Promise.resolve({ code, signal: null }),
          }),
          sleep: async () => {},
        },
      );
      expect(res.ok).toBe(false);
      expect(res.exitCode).toBe(code);
    }
  });

  it('browserDown is idempotent when absent and leaves foreign Chrome and pre-existing servers untouched', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    const empty = await browserDown({ sessionFile, serverInfoFile }, {});
    expect(empty).toMatchObject({ ok: true, exitCode: 0, status: 'stopped', stopped: false });

    // Dead holder + reusedServer: true + foreign Chrome on 9222 (0 ec-browser-intel processes).
    writeFileSync(sessionFile, JSON.stringify(makeRecord({ holderPid: 4444, reusedServer: true, spawnedServerPid: null })));
    writeFileSync(serverInfoFile, JSON.stringify({ pid: 9999, port: 8124, status: 'running' }));
    const actions: string[] = [];

    const res = await browserDown(
      { sessionFile, serverInfoFile },
      {
        isHolderAlive: () => false,
        countChromeProcesses: async () => 0,
        stopChromeProcesses: async () => {
          actions.push('stopChrome');
        },
        closeBrowser: async () => {
          actions.push('closeBrowser');
        },
        fetchVersion: async () => VERSION_9222,
        isServerProcessAlive: () => true,
        signalPid: (pid, sig) => {
          actions.push(`signal:${pid}:${sig}`);
          return true;
        },
        removeServerInfo: () => {
          actions.push('removeServerInfo');
          return true;
        },
      },
    );

    expect(res).toMatchObject({ ok: true, exitCode: 0, stopped: true, stoppedHolder: false, stoppedChrome: false, stoppedServer: false });
    expect(actions).toEqual([]);
    expect(existsSync(sessionFile)).toBe(false);
    expect(existsSync(serverInfoFile)).toBe(true);
  });

  it('browserDown stops owned holder, sweeps orphaned ec-browser-intel Chrome, and SIGTERMs/SIGKILLs verified spawnedServerPid', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    writeFileSync(sessionFile, JSON.stringify(makeRecord({ holderPid: 5555, spawnedServerPid: 6666 })));
    writeFileSync(serverInfoFile, JSON.stringify({ pid: 6666, port: 8124, status: 'running' }));

    let fakeNow = 0;
    let holderAlive = true;
    let chromeCount = 1;
    let serverAlive = true;
    const actions: string[] = [];

    const res = await browserDown(
      { sessionFile, serverInfoFile },
      {
        now: () => fakeNow,
        sleep: async (ms) => {
          fakeNow += ms;
        },
        isHolderAlive: (pid) => pid === 5555 && holderAlive,
        countChromeProcesses: async (profile) => {
          actions.push(`count:${profile}`);
          return chromeCount;
        },
        fetchVersion: async () => (chromeCount > 0 ? VERSION_9222 : null),
        closeBrowser: async () => {
          actions.push('closeBrowser');
        },
        stopChromeProcesses: async (profile) => {
          actions.push(`stopChrome:${profile}`);
          chromeCount = 0;
        },
        isServerProcessAlive: (pid) => pid === 6666 && serverAlive,
        signalPid: (pid, sig) => {
          actions.push(`signal:${pid}:${sig}`);
          if (pid === 5555 && sig === 'SIGTERM') holderAlive = false;
          if (pid === 6666 && sig === 'SIGKILL') serverAlive = false;
          return true;
        },
        removeServerInfo: (file, expectedPid) => {
          actions.push(`removeServerInfo:${expectedPid}`);
          if (expectedPid === 6666 && existsSync(file!)) rmSync(file!);
          return true;
        },
      },
    );

    expect(res).toMatchObject({
      ok: true,
      exitCode: 0,
      stopped: true,
      stoppedHolder: true,
      stoppedChrome: true,
      stoppedServer: true,
    });
    expect(actions).toContain('signal:5555:SIGTERM');
    expect(actions).toContain('closeBrowser');
    expect(actions).toContain(`stopChrome:${BROWSER_PROFILE}`);
    expect(actions).toContain('signal:6666:SIGTERM');
    expect(actions).toContain('signal:6666:SIGKILL');
    expect(actions).toContain('removeServerInfo:6666');
    expect(existsSync(sessionFile)).toBe(false);
    expect(existsSync(serverInfoFile)).toBe(false);
  });

  it('browserStatus reports 0 when healthy and 1 when down or degraded without mutating files', async () => {
    const { sessionFile } = makeTempPaths();
    const downRes = await browserStatus(
      { sessionFile },
      {
        fetchVersion: async () => VERSION_9222,
        probeUrl: async () => true,
      },
    );
    expect(downRes).toMatchObject({ ok: false, exitCode: 1, status: 'down', foreignCdp: true, cdpAlive: true });

    const rec = makeRecord({ holderPid: 8888 });
    writeFileSync(sessionFile, JSON.stringify(rec));

    const healthyRes = await browserStatus(
      { sessionFile },
      {
        isHolderAlive: (pid) => pid === 8888,
        fetchVersion: async () => VERSION_9222,
        probeUrl: async () => true,
      },
    );
    expect(healthyRes).toMatchObject({ ok: true, exitCode: 0, status: 'running', holderAlive: true, cdpAlive: true, appAlive: true });

    const degradedRes = await browserStatus(
      { sessionFile },
      {
        isHolderAlive: (pid) => pid === 8888,
        fetchVersion: async () => null,
        probeUrl: async () => true,
      },
    );
    expect(degradedRes).toMatchObject({ ok: false, exitCode: 1, status: 'degraded', holderAlive: true, cdpAlive: false, appAlive: true });
    expect(existsSync(sessionFile)).toBe(true);
  });

  it('runHolder binds Intel on 9222 with browser-intel lockKey, spawns server on cold start, and runs LIFO cleanup on SIGTERM', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    const events: string[] = [];
    let capturedHandler: ((sig: string) => Promise<number>) | undefined;
    let writtenBeforeVendor = false;
    let chromeUp = false;

    const code = await runHolder(
      { sessionFile, serverInfoFile },
      {
        pid: () => 31337,
        now: () => Date.parse('2026-11-16T20:00:00.000Z'),
        fetchVersion: async () => null,
        probeUrl: async () => false,
        startOnDemandServer: async () => {
          events.push('server:start');
          return {
            url: 'http://127.0.0.1:8125/',
            pid: 9191,
            stop: async () => {
              events.push('server:stop');
            },
          };
        },
        chromeDeps: {
          acquireLock: async (key) => {
            events.push(`lock:acquire:${key}`);
            return {
              ok: true,
              release: async () => {
                events.push(`lock:release:${key}`);
              },
            };
          },
          fetchVersion: async (port) => (chromeUp ? { webSocketDebuggerUrl: `ws://127.0.0.1:${port}/x` } : null),
          spawnChrome: (args) => {
            writtenBeforeVendor = existsSync(sessionFile);
            chromeUp = true;
            events.push(`chrome:spawn:${args.join(' ')}`);
          },
          queryVendor: async () => {
            writtenBeforeVendor = writtenBeforeVendor || existsSync(sessionFile);
            events.push('chrome:vendor:intel');
            return 'intel';
          },
          closeBrowser: async () => {
            chromeUp = false;
            events.push('chrome:close');
          },
          countProcesses: async () => 0,
          stopProcesses: async () => {},
          runCommand: async () => 0,
        },
        waitForStop: async () => {
          expect(existsSync(sessionFile)).toBe(true);
          const stored = readBrowserSession(sessionFile);
          expect(stored).toEqual({
            holderPid: 31337,
            port: 9222,
            cdpUrl: 'http://127.0.0.1:9222',
            appUrl: 'http://127.0.0.1:8125/',
            serverPort: 8125,
            reusedServer: false,
            spawnedServerPid: 9191,
            profile: BROWSER_PROFILE,
            adapter: 'intel',
            startedAt: '2026-11-16T20:00:00.000Z',
          });
          await capturedHandler!('SIGTERM');
        },
      },
      (handler) => {
        capturedHandler = handler;
      },
    );

    expect(code).toBe(0);
    expect(writtenBeforeVendor).toBe(false);
    expect(existsSync(sessionFile)).toBe(false);
    expect(events[0]).toBe('server:start');
    expect(events[1]).toBe(`lock:acquire:${BROWSER_LOCK_KEY}`);
    expect(events[2]).toContain('--user-data-dir=C:\\temp\\ec-browser-intel');
    expect(events[2]).not.toContain('--force_high_performance_gpu');
    expect(events[3]).toBe('chrome:vendor:intel');
    expect(events.slice(4)).toEqual(['chrome:close', `lock:release:${BROWSER_LOCK_KEY}`, 'server:stop']);
  });

  it('runHolder reuses an existing 8124 server without claiming ownership and tears down spawned server on WrongAdapterError', async () => {
    const { sessionFile, serverInfoFile } = makeTempPaths();
    let serverStopped = false;
    let startedServer = false;
    let chromeUp = false;

    await expect(
      runHolder(
        { sessionFile, serverInfoFile },
        {
          fetchVersion: async () => null,
          probeUrl: async () => false,
          startOnDemandServer: async () => {
            startedServer = true;
            return {
              url: 'http://127.0.0.1:8124/',
              pid: 5001,
              stop: async () => {
                serverStopped = true;
              },
            };
          },
          chromeDeps: {
            acquireLock: async () => ({ ok: true, release: async () => {} }),
            fetchVersion: async () => (chromeUp ? { webSocketDebuggerUrl: 'ws://127.0.0.1:9222/x' } : null),
            spawnChrome: () => {
              chromeUp = true;
            },
            queryVendor: async () => 'nvidia',
            closeBrowser: async () => {
              chromeUp = false;
            },
            countProcesses: async () => 0,
            stopProcesses: async () => {},
            runCommand: async () => 0,
          },
        },
        () => {},
      ),
    ).rejects.toThrow(WrongAdapterError);

    expect(startedServer).toBe(true);
    expect(serverStopped).toBe(true);
    expect(existsSync(sessionFile)).toBe(false);

    let serverStartedOnReuse = false;
    await runHolder(
      { sessionFile, serverInfoFile },
      {
        pid: () => 4040,
        fetchVersion: async () => null,
        probeUrl: async () => true,
        startOnDemandServer: async () => {
          serverStartedOnReuse = true;
          return { url: 'http://127.0.0.1:8124/', pid: 1, stop: async () => {} };
        },
        withChromeSession: async (_opts, fn) => fn('http://127.0.0.1:9222'),
        waitForStop: async () => {
          expect(readBrowserSession(sessionFile)).toMatchObject({
            reusedServer: true,
            spawnedServerPid: null,
            serverPort: 8124,
            appUrl: 'http://127.0.0.1:8124/',
          });
        },
      },
      () => {},
    );
    expect(serverStartedOnReuse).toBe(false);
  });

  it('runCli outputs JSON and propagates WrongAdapterError exit 3 from --holder', async () => {
    const out: string[] = [];
    const err: string[] = [];
    const statusCode = await runCli(['status', '--json'], {
      readSession: () => null,
      fetchVersion: async () => null,
      probeUrl: async () => false,
      stdout: (l) => out.push(l),
      stderr: (l) => err.push(l),
    });
    expect(statusCode).toBe(1);
    expect(JSON.parse(out.join('\n'))).toMatchObject({ ok: false, status: 'down' });

    const holderErr: string[] = [];
    const holderCode = await runCli(['--holder'], {
      fetchVersion: async () => null,
      probeUrl: async () => true,
      withChromeSession: async () => {
        throw new WrongAdapterError('intel', 'nvidia');
      },
      stderr: (l) => holderErr.push(l),
    });
    expect(holderCode).toBe(3);
    expect(holderErr.join('\n')).toMatch(/Asked for intel, but Chrome reports nvidia/);
  });
});
