/**
 * @module tests/scripts/gpu-session.test.ts — Unit tests for the on-demand GPU session (`scripts/gpu-session.mjs`).
 * @scope Covers argument parsing, Chrome flags, port refusal, per-profile lock re-entrancy and timeout, sidecar metadata/start-time liveness, stale flock reaping, dead-owner own/sibling orphan Chrome reaping, PID-guarded cleanup and release escalation, the vendor assertion, the command environment, llvmpipe signal teardown and LIFO cleanup, with fake browser/profile hooks.
 * @anti-scope Must never spawn Chrome, touch a real GPU or port 9222, or write the default `/tmp/electron-canvas-chrome-<adapter>.meta.json`; every process, CDP step and sidecar path is injected or uniquely keyed.
 * @invariants
 * - THE tests SHALL fail if port 9222 is accepted, if a serving port does not refuse, or if a wrong vendor reaches the command.
 * - THE tests SHALL fail if any exit path skips teardown, if LIFO signal cleanup runs out of order, or if leftover processes on the session profile are not stopped.
 * - THE tests SHALL fail if a dead-owner sidecar is not reaped by profile-filtered stopProcesses only, if a live/foreign/operator-profile lock is touched, if stale meta is dropped while a port survives, or if PID-guarded cleanup/escalation or llvmpipe signal teardown regresses.
 * @see ../../scripts/gpu-session.mjs
 */

import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { EventEmitter } from 'node:events';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import {
  ChromeLockTimeoutError,
  PortBusyError,
  WrongAdapterError,
  acquireChromeLock,
  cdpCall,
  chromeArguments,
  countChromeProcesses,
  getProcessStartTime,
  handleSignal,
  isProcessAlive,
  lockFileFor,
  metaFileFor,
  parseSessionArgs,
  profileFor,
  registerCleanup,
  runPowerShell,
  runSession,
  signalExitCode,
  stopChromeProcesses,
  withChromeSession,
  type SessionDeps,
} from '../../scripts/gpu-session.mjs';

const VERSION = { webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/browser/x' };

function fakes(
  over: Partial<SessionDeps> & {
    vendor?: string | null;
    leftovers?: number;
    busy?: boolean;
    lockOk?: boolean;
    command?: () => Promise<number>;
  } = {},
) {
  const log: string[] = [];
  let up = over.busy ?? false;
  const deps: SessionDeps = {
    acquireLock:
      over.acquireLock ??
      (async (adapter, timeoutS) => {
        if (over.lockOk === false) {
          log.push(`lock-fail ${adapter} ${timeoutS}`);
          return { ok: false, release: async () => {} };
        }
        return {
          ok: true,
          release: async () => {},
        };
      }),
    fetchVersion: async () => (up ? VERSION : null),
    queryVendor: async () => (over.vendor === undefined ? 'intel' : over.vendor),
    spawnChrome: (args) => {
      log.push(`spawn ${args.join(' ')}`);
      up = true;
    },
    closeBrowser: async () => {
      log.push('close');
      up = false;
    },
    countProcesses: async (profile) => {
      log.push(`count ${profile}`);
      return over.leftovers ?? 0;
    },
    stopProcesses: async (profile) => {
      log.push(`stop ${profile}`);
    },
    runCommand: async (command, env) => {
      log.push(`run ${command.join(' ')} ${JSON.stringify(env)}`);
      return over.command ? over.command() : 0;
    },
  };
  return { deps, log };
}
const noSignals = (): void => {};
const session = (adapter: string) => ({ adapter, port: 9333, command: ['npm', 'run', 'x'] });

describe('parseSessionArgs', () => {
  it('defaults to llvmpipe on 9333', () => {
    expect(parseSessionArgs(['--', 'pwd'])).toEqual({ adapter: 'llvmpipe', port: 9333, command: ['pwd'] });
  });

  it('refuses port 9222, an unknown adapter and an empty command', () => {
    expect(() => parseSessionArgs(['--port', '9222', '--', 'x'])).toThrow(/operator/);
    expect(() => parseSessionArgs(['--adapter', 'dzn', '--', 'x'])).toThrow(/must be one of/);
    expect(() => parseSessionArgs(['--adapter', 'intel'])).toThrow(/command/);
  });
});

describe('chromeArguments', () => {
  it('forces the RTX only for nvidia, disables background throttling, and never uses --gpu-preference', () => {
    const nvArgs = chromeArguments('nvidia', 9333);
    expect(nvArgs).toContain('--force_high_performance_gpu');
    expect(nvArgs).toContain('--disable-background-timer-throttling');
    expect(nvArgs).toContain('--disable-renderer-backgrounding');
    expect(nvArgs).toContain('--disable-backgrounding-occluded-windows');
    expect(chromeArguments('intel', 9333)).not.toContain('--force_high_performance_gpu');
    expect(chromeArguments('intel', 9333).join(' ')).not.toContain('--gpu-preference');
  });

  it('keeps one profile per GPU and accepts custom profiles', () => {
    expect(chromeArguments('intel', 1)).toContain('--user-data-dir=C:\\temp\\ec-session-intel');
    expect(chromeArguments('nvidia', 1)).toContain('--user-data-dir=C:\\temp\\ec-session-nvidia');
    expect(chromeArguments('intel', 9222, 'C:\\temp\\ec-browser-intel')).toContain('--user-data-dir=C:\\temp\\ec-browser-intel');
  });
});

describe('gpu-session contract header & custom profile/lockKey overrides', () => {
  it('passes auditHeaderSource with zero findings', () => {
    expect(auditHeaderSource('scripts/gpu-session.mjs', readFileSync(resolve('scripts/gpu-session.mjs'), 'utf8'))).toEqual([]);
  });

  it('rejects invalid Chrome profile strings in countChromeProcesses/stopChromeProcesses', async () => {
    await expect(countChromeProcesses('')).rejects.toThrow(/Invalid Chrome profile/);
    expect(() => stopChromeProcesses("C:\\temp\\bad'")).toThrow(/Invalid Chrome profile/);
  });

  it('runPowerShell passes -NonInteractive, ignores stdin, returns stdout, and SIGKILLs wedged children on timeout', async () => {
    let seenArgs: string[] = [];
    let seenStdio: unknown;
    const okFakeSpawn = ((_cmd: string, args: string[], opts: { stdio: unknown }) => {
      seenArgs = args;
      seenStdio = opts.stdio;
      const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter; kill: (sig?: string) => boolean };
      child.stdout = new EventEmitter();
      child.kill = () => true;
      queueMicrotask(() => {
        child.stdout.emit('data', '3\r\n');
        child.emit('close', 0);
      });
      return child;
    }) as unknown as typeof spawn;
    const okOut = await runPowerShell('Write-Output 3', 500, okFakeSpawn as never);
    expect(okOut.trim()).toBe('3');
    expect(seenArgs).toEqual(['-NoProfile', '-NonInteractive', '-Command', 'Write-Output 3']);
    expect(seenStdio).toEqual(['ignore', 'pipe', 'ignore']);

    let killedSig: string | undefined;
    const hungFakeSpawn = (() => {
      const child = new EventEmitter() as EventEmitter & { stdout: EventEmitter; kill: (sig?: string) => boolean };
      child.stdout = new EventEmitter();
      child.kill = (sig?: string) => {
        killedSig = sig;
        return true;
      };
      return child;
    }) as unknown as typeof spawn;
    const timedOut = await runPowerShell('Get-CimInstance', 25, hungFakeSpawn as never);
    expect(timedOut).toBe('');
    expect(killedSig).toBe('SIGKILL');
  });

  it('supports profile, default browser-<adapter> lockKey, explicit lockKey, and allowOperatorPort while parseSessionArgs still refuses 9222', async () => {
    expect(() => parseSessionArgs(['--port', '9222', '--', 'x'])).toThrow(/operator/);

    const acquiredKeys: string[] = [];
    const { deps, log } = fakes({
      vendor: 'intel',
      acquireLock: async (key) => {
        acquiredKeys.push(key);
        return { ok: true, release: async () => {} };
      },
    });

    await withChromeSession(
      { adapter: 'intel', port: 9222, profile: 'C:\\temp\\ec-browser-intel', allowOperatorPort: true },
      async (cdpBase) => {
        expect(cdpBase).toBe('http://127.0.0.1:9222');
        return 'ok';
      },
      deps,
      noSignals,
    );
    expect(acquiredKeys).toEqual(['browser-intel']);
    expect(log[0]).toContain('--user-data-dir=C:\\temp\\ec-browser-intel');
    expect(log[0]).toContain('--remote-debugging-port=9222');
    expect(log).toContain('count C:\\temp\\ec-browser-intel');

    await withChromeSession(
      { adapter: 'intel', port: 9222, profile: 'C:\\temp\\ec-browser-intel', lockKey: 'custom-lock', allowOperatorPort: true },
      async () => 'ok',
      deps,
      noSignals,
    );
    expect(acquiredKeys).toEqual(['browser-intel', 'custom-lock']);
  });

  it('refuses port 9222 even with allowOperatorPort when something is already serving on 9222', async () => {
    const { deps, log } = fakes({ busy: true });
    await expect(
      withChromeSession(
        { adapter: 'intel', port: 9222, profile: 'C:\\temp\\ec-browser-intel', allowOperatorPort: true },
        async () => 'unreachable',
        deps,
        noSignals,
      ),
    ).rejects.toThrow(PortBusyError);
    expect(log).toEqual([]);
  });
});

describe('withChromeSession and LIFO cleanup', () => {
  it('refuses port 9222 with PortBusyError without spawning', async () => {
    const { deps, log } = fakes();
    await expect(
      withChromeSession({ adapter: 'nvidia', port: 9222 }, async () => 'unreachable', deps, noSignals),
    ).rejects.toThrow(PortBusyError);
    expect(log).toEqual([]);
  });

  it('is re-entrant when ELECTRON_CANVAS_CHROME_LOCK_HELD=1 and restores env on exit', async () => {
    const prev = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
    delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
    const lockKey = `test-reentrant-${randomUUID()}`;
    const dir = mkdtempSync(join(tmpdir(), 'ec-gpu-meta-'));
    const metaPath = join(dir, 'meta.json');
    try {
      let innerHeld: string | undefined;
      let nestedAcquired = false;
      const { deps } = fakes({
        vendor: 'nvidia',
        acquireLock: async (key, timeoutS) => {
          const lock = await acquireChromeLock(key, timeoutS);
          return lock.metaFile ? { ...lock, metaFile: metaPath } : lock;
        },
      });
      await withChromeSession(
        { adapter: 'nvidia', port: 9333, lockKey },
        async (cdpBase) => {
          innerHeld = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
          expect(cdpBase).toBe('http://127.0.0.1:9333');
          const nested = await acquireChromeLock(lockKey, 1);
          nestedAcquired = nested.ok;
          await nested.release();
        },
        deps,
        noSignals,
      );
      expect(innerHeld).toBe('1');
      expect(nestedAcquired).toBe(true);
      expect(process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD).toBeUndefined();
      expect(existsSync(metaPath)).toBe(false);
    } finally {
      if (prev === undefined) delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
      else process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = prev;
      rmSync(dir, { recursive: true, force: true });
      rmSync(lockFileFor(lockKey), { force: true });
      rmSync(metaFileFor(lockKey), { force: true });
    }
  });

  it('throws ChromeLockTimeoutError (and runSession exits 75) when the profile lock is held externally', async () => {
    const testAdapter = 'intel';
    const lockKey = `test-timeout-${randomUUID()}`;
    const lockFile = lockFileFor(lockKey);
    const holder = spawn('flock', [lockFile, 'sh', '-c', 'echo held; cat >/dev/null'], {
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const closed = new Promise<void>((resolve) => holder.on('close', () => resolve()));
    await new Promise<void>((resolve) => holder.stdout.once('data', () => resolve()));
    try {
      const { deps } = fakes({ acquireLock: acquireChromeLock });
      await expect(
        withChromeSession({ adapter: testAdapter, port: 9333, lockKey, lockTimeoutS: 1 }, async () => 1, deps, noSignals),
      ).rejects.toThrow(ChromeLockTimeoutError);

      const { deps: sessionDeps } = fakes({ lockOk: false });
      await expect(runSession(session(testAdapter), sessionDeps, noSignals)).resolves.toBe(75);
    } finally {
      holder.stdin.end();
      await closed;
      rmSync(lockFile, { force: true });
      rmSync(metaFileFor(lockKey), { force: true });
    }
  });

  it('tears down in LIFO order (inner server first, then Chrome) on injected signal without process.exit', async () => {
    const { deps, log } = fakes({ vendor: 'nvidia' });
    let capturedSignalHandler: ((signal: string) => Promise<number>) | undefined;
    await withChromeSession(
      { adapter: 'nvidia', port: 9333 },
      async () => {
        const unregisterServer = registerCleanup(async () => {
          log.push('stop-visual-server');
        });
        try {
          expect(capturedSignalHandler).toBeDefined();
          const code = await capturedSignalHandler!('SIGINT');
          expect(code).toBe(130);
        } finally {
          unregisterServer();
        }
      },
      deps,
      (h) => {
        capturedSignalHandler = h;
      },
    );
    expect(log).toEqual([
      `spawn ${chromeArguments('nvidia', 9333).join(' ')}`,
      'stop-visual-server',
      'close',
      `count ${profileFor('nvidia')}`,
    ]);
    expect(signalExitCode('SIGINT')).toBe(130);
    expect(signalExitCode('SIGTERM')).toBe(143);
    expect(signalExitCode('SIGHUP')).toBe(129);
    const recordedExits: number[] = [];
    await handleSignal('SIGTERM', (c) => recordedExits.push(c));
    expect(recordedExits).toEqual([143]);
  });

  it('throws WrongAdapterError and tears down when Chrome reports another vendor', async () => {
    const { deps, log } = fakes({ vendor: 'intel' });
    await expect(
      withChromeSession({ adapter: 'nvidia', port: 9333 }, async () => 'x', deps, noSignals),
    ).rejects.toThrow(WrongAdapterError);
    expect(log).toContain('close');
  });
});

describe('runSession', () => {
  it('runs llvmpipe in place, with no browser', async () => {
    const { deps, log } = fakes();
    await expect(runSession(session('llvmpipe'), deps, noSignals)).resolves.toBe(0);
    expect(log).toEqual(['run npm run x {"EC_GPU_ADAPTER":"llvmpipe"}']);
  });

  it('refuses a serving port without spawning', async () => {
    const { deps, log } = fakes({ busy: true });
    await expect(runSession(session('intel'), deps, noSignals)).resolves.toBe(2);
    expect(log).toEqual([]);
  });

  it('runs the command with the session env, then closes the browser', async () => {
    const { deps, log } = fakes({ command: async () => 7 });
    await expect(runSession(session('intel'), deps, noSignals)).resolves.toBe(7);
    expect(log[1]).toBe('run npm run x {"EC_GPU_ADAPTER":"intel","EC_GPU_SESSION_CDP":"http://127.0.0.1:9333"}');
    expect(log.slice(2)).toEqual(['close', `count ${profileFor('intel')}`]);
  });

  it('never runs the command on the wrong vendor, and still tears down', async () => {
    const { deps, log } = fakes({ vendor: 'intel' });
    await expect(runSession(session('nvidia'), deps, noSignals)).resolves.toBe(3);
    expect(log.some((l) => l.startsWith('run'))).toBe(false);
    expect(log).toContain('close');
  });

  it('tears down when the command throws', async () => {
    const { deps, log } = fakes({
      command: async () => {
        throw new Error('boom');
      },
    });
    await expect(runSession(session('intel'), deps, noSignals)).rejects.toThrow('boom');
    expect(log).toContain('close');
  });

  it('stops only processes left on its own profile', async () => {
    const { deps, log } = fakes({ leftovers: 2 });
    await runSession(session('intel'), deps, noSignals);
    expect(log).toContain(`stop ${profileFor('intel')}`);
    expect(log.some((l) => /agy-webgpu-profile|9222/.test(l))).toBe(false);
  });
});

const makeSidecar = () => {
  const dir = mkdtempSync(join(tmpdir(), 'ec-gpu-meta-'));
  return {
    dir,
    metaFile: join(dir, 'meta.json'),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
};

const deadMeta = (over: Record<string, unknown> = {}) => ({
  pid: 999999,
  pidStartTime: 1,
  lockPid: null,
  adapter: 'intel',
  port: 9333,
  profile: profileFor('intel'),
  lockKey: 'intel',
  startedAt: '2020-01-01T00:00:00.000Z',
  ...over,
});

describe('FRIC-03 Chrome lock and orphan self-healing', () => {
  it('reaps a dead-owner own-profile orphan via profile-filtered stopProcesses with zero CDP close during reap', async () => {
    const sidecar = makeSidecar();
    writeFileSync(sidecar.metaFile, JSON.stringify(deadMeta()));
    const log: string[] = [];
    const state = { serving: false };
    const counts = [1, 0, 0];
    let countIndex = 0;
    const deps: SessionDeps = {
      acquireLock: async () => {
        log.push('acquire');
        return { ok: true, pid: 424242, metaFile: sidecar.metaFile, release: async () => { log.push('release'); } };
      },
      fetchVersion: async () => {
        log.push('fetch');
        return state.serving ? VERSION : null;
      },
      queryVendor: async () => 'intel',
      spawnChrome: () => {
        log.push('spawn');
        state.serving = true;
      },
      closeBrowser: async () => {
        log.push('close');
        state.serving = false;
      },
      countProcesses: async (profile) => {
        log.push(`count ${profile}`);
        return counts[countIndex++] ?? 0;
      },
      stopProcesses: async (profile) => {
        log.push(`stop ${profile}`);
      },
      runCommand: async () => 0,
    };
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const res = await withChromeSession(
        { adapter: 'intel', port: 9333, lockKey: 'test-fric-a' },
        async () => 'ok',
        deps,
        noSignals,
      );
      expect(res).toBe('ok');
      expect(log.filter((line) => line === `stop ${profileFor('intel')}`)).toHaveLength(1);
      expect(log.filter((line) => line === 'close')).toHaveLength(1);
      expect(log.indexOf('close')).toBeGreaterThan(log.indexOf('spawn'));
      expect(existsSync(sidecar.metaFile)).toBe(false);
      expect(errSpy.mock.calls.flat().join(' ')).toContain(
        `[gpu-session] Reaped orphaned session (dead pid 999999) on ${profileFor('intel')}.`,
      );
    } finally {
      errSpy.mockRestore();
      sidecar.cleanup();
    }
  }, 30_000);

  it('keeps a live foreign listener on 9333, fails with PortBusyError, never calls closeBrowser, and preserves stale meta', async () => {
    const sidecar = makeSidecar();
    writeFileSync(sidecar.metaFile, JSON.stringify(deadMeta()));
    const log: string[] = [];
    const deps: SessionDeps = {
      acquireLock: async (key) => {
        log.push(`lock ${key}`);
        if (key === 'test-fric-b') {
          return { ok: true, pid: 424242, metaFile: sidecar.metaFile, release: async () => { log.push('release-own'); } };
        }
        log.push(`sibling-lock-fail ${key}`);
        return { ok: false, release: async () => {} };
      },
      fetchVersion: async () => {
        log.push('fetch');
        return VERSION;
      },
      queryVendor: async () => 'intel',
      spawnChrome: () => {
        log.push('spawn');
      },
      closeBrowser: async () => {
        log.push('close');
      },
      countProcesses: async (profile) => {
        log.push(`count ${profile}`);
        return 0;
      },
      stopProcesses: async (profile) => {
        log.push(`stop ${profile}`);
      },
      runCommand: async () => 0,
    };
    try {
      await expect(
        withChromeSession({ adapter: 'intel', port: 9333, lockKey: 'test-fric-b' }, async () => 'nope', deps, noSignals),
      ).rejects.toThrow(PortBusyError);
      expect(log).not.toContain('close');
      expect(log.some((line) => line.startsWith('stop '))).toBe(false);
      expect(log.some((line) => line.startsWith('spawn '))).toBe(false);
      expect(log).toContain('sibling-lock-fail nvidia');
      expect(existsSync(sidecar.metaFile)).toBe(true);
    } finally {
      sidecar.cleanup();
    }
  }, 30_000);

  it('reaps a sibling default-adapter dead orphan on shared port 9333 without CDP close during reap', async () => {
    const prevHeld = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
    delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
    const own = makeSidecar();
    const sibling = makeSidecar();
    writeFileSync(
      sibling.metaFile,
      JSON.stringify(deadMeta({ pid: 999998, profile: profileFor('intel'), lockKey: 'intel' })),
    );
    const log: string[] = [];
    const state = { serving: true };
    let siblingLockHeldEnv: string | undefined = 'unset-sentinel';
    let fnLockHeldEnv: string | undefined;
    const deps: SessionDeps = {
      acquireLock: async (key) => {
        log.push(`lock ${key}`);
        if (key === 'test-fric-c') {
          return { ok: true, pid: 424242, metaFile: own.metaFile, release: async () => { log.push('release-own'); } };
        }
        if (key === 'intel') {
          siblingLockHeldEnv = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
          return { ok: true, pid: 424243, metaFile: sibling.metaFile, release: async () => { log.push('release-sibling'); } };
        }
        return { ok: false, release: async () => {} };
      },
      fetchVersion: async () => {
        log.push(`fetch ${state.serving ? 'up' : 'down'}`);
        return state.serving ? VERSION : null;
      },
      queryVendor: async () => 'nvidia',
      spawnChrome: () => {
        log.push('spawn');
        state.serving = true;
      },
      closeBrowser: async () => {
        log.push('close');
        state.serving = false;
      },
      countProcesses: async (profile) => {
        log.push(`count ${profile}`);
        return 0;
      },
      stopProcesses: async (profile) => {
        log.push(`stop ${profile}`);
        if (profile === profileFor('intel')) state.serving = false;
      },
      runCommand: async () => 0,
    };
    try {
      const res = await withChromeSession(
        { adapter: 'nvidia', port: 9333, lockKey: 'test-fric-c' },
        async () => {
          fnLockHeldEnv = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
          return 'ok';
        },
        deps,
        noSignals,
      );
      expect(res).toBe('ok');
      expect(siblingLockHeldEnv).toBeUndefined();
      expect(fnLockHeldEnv).toBe('1');
      expect(process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD).toBeUndefined();
      expect(log).toContain(`stop ${profileFor('intel')}`);
      expect(log).toContain('release-sibling');
      expect(log.indexOf('close')).toBeGreaterThan(log.indexOf('spawn'));
      expect(existsSync(sibling.metaFile)).toBe(false);
      expect(existsSync(own.metaFile)).toBe(false);

      const readMetaCalls: string[] = [];
      const noMetaDeps: SessionDeps = {
        ...deps,
        acquireLock: async (key) =>
          key === 'test-fric-c2'
            ? { ok: true, pid: 424242, metaFile: own.metaFile, release: async () => {} }
            : { ok: true, release: async () => {} },
        readMeta: (file) => {
          readMetaCalls.push(file);
          return null;
        },
        fetchVersion: async () => VERSION,
      };
      await expect(
        withChromeSession({ adapter: 'nvidia', port: 9333, lockKey: 'test-fric-c2' }, async () => 'nope', noMetaDeps, noSignals),
      ).rejects.toThrow(PortBusyError);
      expect(readMetaCalls).toEqual([own.metaFile]);
    } finally {
      if (prevHeld === undefined) delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
      else process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = prevHeld;
      own.cleanup();
      sibling.cleanup();
    }
  }, 30_000);

  it('reaps a dead-owner flock holder only when its cmdline matches flock and the lock file', async () => {
    const key = `test-fric-d-${randomUUID()}`;
    const lockFile = lockFileFor(key);
    const metaFile = metaFileFor(key);
    const holder = spawn('flock', [lockFile, 'sh', '-c', 'echo held; cat >/dev/null'], {
      detached: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const holderClosed = new Promise<boolean>((done) => holder.on('close', () => done(true)));
    await new Promise<void>((done) => holder.stdout.once('data', () => done()));
    writeFileSync(
      metaFile,
      JSON.stringify(deadMeta({ pid: 2 ** 22 + 12345, lockPid: holder.pid, lockKey: key })),
    );
    try {
      const lock = await acquireChromeLock(key, 0);
      expect(lock.ok).toBe(true);
      const closed = await Promise.race([
        holderClosed,
        new Promise<boolean>((done) => setTimeout(() => done(false), 3000)),
      ]);
      expect(closed).toBe(true);
      await lock.release();
    } finally {
      if (isProcessAlive(holder.pid ?? -1)) {
        try {
          process.kill(-(holder.pid!), 'SIGKILL');
        } catch {
          holder.kill('SIGKILL');
        }
      }
      rmSync(metaFile, { force: true });
      rmSync(lockFile, { force: true });
    }

    const key2 = `test-fric-d2-${randomUUID()}`;
    const lockFile2 = lockFileFor(key2);
    const metaFile2 = metaFileFor(key2);
    const holder2 = spawn('flock', [lockFile2, 'sh', '-c', 'echo held; cat >/dev/null'], {
      detached: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    await new Promise<void>((done) => holder2.stdout.once('data', () => done()));
    const unrelated = spawn('sleep', ['5'], { stdio: 'ignore' });
    writeFileSync(
      metaFile2,
      JSON.stringify(deadMeta({ pid: 2 ** 22 + 12346, lockPid: unrelated.pid, lockKey: key2 })),
    );
    try {
      const blocked = await acquireChromeLock(key2, 0);
      expect(blocked.ok).toBe(false);
      expect(isProcessAlive(unrelated.pid!)).toBe(true);
      expect(isProcessAlive(holder2.pid!)).toBe(true);
    } finally {
      try {
        unrelated.kill('SIGKILL');
      } catch {
        // already gone
      }
      holder2.stdin.end();
      await new Promise<void>((done) => holder2.on('close', () => done()));
      rmSync(metaFile2, { force: true });
      rmSync(lockFile2, { force: true });
    }
  }, 30_000);

  it('treats recycled PIDs as dead via start-time mismatch and recognizes a live self PID', () => {
    const start = getProcessStartTime(process.pid);
    expect(typeof start).toBe('number');
    expect(isProcessAlive(process.pid, start)).toBe(true);
    expect(isProcessAlive(process.pid, (start ?? 0) + 1)).toBe(false);
    expect(isProcessAlive(process.pid, 777, () => 777)).toBe(true);
    expect(isProcessAlive(process.pid, 777, () => 778)).toBe(false);
    expect(isProcessAlive(2 ** 22 + 12345)).toBe(false);
  });

  it('leaves a live-PID lock with matching pidStartTime untouched', async () => {
    const key = `test-fric-f-${randomUUID()}`;
    const lockFile = lockFileFor(key);
    const metaFile = metaFileFor(key);
    const holder = spawn('flock', [lockFile, 'sh', '-c', 'echo held; cat >/dev/null'], {
      detached: true,
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    await new Promise<void>((done) => holder.stdout.once('data', () => done()));
    writeFileSync(
      metaFile,
      JSON.stringify(
        deadMeta({
          pid: process.pid,
          pidStartTime: getProcessStartTime(process.pid),
          lockPid: holder.pid,
          lockKey: key,
        }),
      ),
    );
    try {
      const blocked = await acquireChromeLock(key, 0);
      expect(blocked.ok).toBe(false);
      expect(isProcessAlive(holder.pid!)).toBe(true);
    } finally {
      holder.stdin.end();
      await new Promise<void>((done) => holder.on('close', () => done()));
      rmSync(metaFile, { force: true });
      rmSync(lockFile, { force: true });
    }

    const live = spawn('sleep', ['5'], { stdio: 'ignore' });
    const sidecar = makeSidecar();
    writeFileSync(
      sidecar.metaFile,
      JSON.stringify(
        deadMeta({
          pid: live.pid,
          pidStartTime: getProcessStartTime(live.pid!),
          lockKey: 'test-fric-f-session',
        }),
      ),
    );
    const log: string[] = [];
    const state = { serving: false };
    const deps: SessionDeps = {
      acquireLock: async () => ({
        ok: true,
        pid: 424242,
        metaFile: sidecar.metaFile,
        release: async () => { log.push('release'); },
      }),
      fetchVersion: async () => (state.serving ? VERSION : null),
      queryVendor: async () => 'intel',
      spawnChrome: () => {
        state.serving = true;
      },
      closeBrowser: async () => {
        state.serving = false;
      },
      countProcesses: async (profile) => {
        log.push(`count ${profile}`);
        return 0;
      },
      stopProcesses: async (profile) => {
        log.push(`stop ${profile}`);
      },
      runCommand: async () => 0,
    };
    try {
      await withChromeSession(
        { adapter: 'intel', port: 9333, lockKey: 'test-fric-f-session' },
        async () => 'ok',
        deps,
        noSignals,
      );
      expect(log.some((line) => line.startsWith('stop '))).toBe(false);
      expect(log.filter((line) => line.startsWith('count '))).toHaveLength(1);
    } finally {
      try {
        live.kill('SIGKILL');
      } catch {
        // already gone
      }
      sidecar.cleanup();
    }
  }, 30_000);

  it.each([
    ['port 9222', { port: 9222, allowOperatorPort: true }],
    ['the operator intel profile', { port: 9333, profile: 'C:\\temp\\ec-browser-intel' }],
    ['the agy debug profile', { port: 9333, profile: 'C:\\temp\\agy-webgpu-profile' }],
  ])('never reaps %s', async (_label, overrides) => {
    const sidecar = makeSidecar();
    writeFileSync(
      sidecar.metaFile,
      JSON.stringify(deadMeta({ pid: 999997, profile: profileFor('intel') })),
    );
    const log: string[] = [];
    const state = { serving: false };
    const deps: SessionDeps = {
      acquireLock: async () => ({
        ok: true,
        pid: 424242,
        metaFile: sidecar.metaFile,
        release: async () => { log.push('release'); },
      }),
      readMeta: (file) => {
        log.push('readMeta');
        try {
          return JSON.parse(readFileSync(file, 'utf8'));
        } catch {
          return null;
        }
      },
      writeMeta: (file, meta) => {
        log.push('writeMeta');
        writeFileSync(file, JSON.stringify(meta));
      },
      removeMeta: (file, pid) => {
        log.push(`removeMeta ${pid}`);
        try {
          const meta = JSON.parse(readFileSync(file, 'utf8')) as { pid?: number };
          if (meta.pid === pid) rmSync(file, { force: true });
        } catch {
          // ignore
        }
      },
      fetchVersion: async () => (state.serving ? VERSION : null),
      queryVendor: async () => 'intel',
      spawnChrome: () => {
        log.push('spawn');
        state.serving = true;
      },
      closeBrowser: async () => {
        state.serving = false;
      },
      countProcesses: async (profile) => {
        log.push(`count ${profile}`);
        return 0;
      },
      stopProcesses: async (profile) => {
        log.push(`stop ${profile}`);
      },
      runCommand: async () => 0,
    };
    try {
      const res = await withChromeSession(
        { adapter: 'intel', lockKey: `test-fric-g-${randomUUID()}`, ...overrides },
        async () => 'ok',
        deps,
        noSignals,
      );
      expect(res).toBe('ok');
      expect(log).not.toContain('readMeta');
      expect(log).not.toContain('removeMeta 999997');
      expect(log.some((line) => line.startsWith('stop '))).toBe(false);
    } finally {
      sidecar.cleanup();
    }
  }, 30_000);

  it('preserves stale meta when profile processes survive or the port keeps serving', async () => {
    for (const counts of [
      [2, 1],
      [0],
    ]) {
      const sidecar = makeSidecar();
      writeFileSync(sidecar.metaFile, JSON.stringify(deadMeta({ pid: 999996 })));
      const log: string[] = [];
      let countIndex = 0;
      const deps: SessionDeps = {
        acquireLock: async (key) => {
          log.push(`lock ${key}`);
          if (key === 'test-fric-h') {
            return { ok: true, pid: 424242, metaFile: sidecar.metaFile, release: async () => { log.push('release'); } };
          }
          return { ok: false, release: async () => {} };
        },
        fetchVersion: async () => VERSION,
        queryVendor: async () => 'intel',
        spawnChrome: () => {
          log.push('spawn');
        },
        closeBrowser: async () => {
          log.push('close');
        },
        countProcesses: async (profile) => {
          log.push(`count ${profile}`);
          return counts[countIndex++] ?? 0;
        },
        stopProcesses: async (profile) => {
          log.push(`stop ${profile}`);
        },
        runCommand: async () => 0,
      };
      try {
        await expect(
          withChromeSession({ adapter: 'intel', port: 9333, lockKey: 'test-fric-h' }, async () => 'nope', deps, noSignals),
        ).rejects.toThrow(PortBusyError);
        if (counts[0] === 2) expect(log).toContain(`stop ${profileFor('intel')}`);
        expect(log).not.toContain('spawn');
        expect(log).not.toContain('close');
        expect(existsSync(sidecar.metaFile)).toBe(true);
      } finally {
        sidecar.cleanup();
      }
    }
  }, 30_000);

  it('removes its own sidecar on release only when the stored PID matches', async () => {
    const sidecar = makeSidecar();
    const state = { serving: false };
    const baseDeps = (spawnChrome: () => void): SessionDeps => ({
      acquireLock: async () => ({
        ok: true,
        pid: 424242,
        metaFile: sidecar.metaFile,
        release: async () => {},
      }),
      fetchVersion: async () => (state.serving ? VERSION : null),
      queryVendor: async () => 'intel',
      spawnChrome,
      closeBrowser: async () => {
        state.serving = false;
      },
      countProcesses: async () => 0,
      stopProcesses: async () => {},
      runCommand: async () => 0,
    });
    try {
      await withChromeSession(
        { adapter: 'intel', port: 9333, lockKey: 'test-fric-i' },
        async () => 'ok',
        baseDeps(() => {
          state.serving = true;
        }),
        noSignals,
      );
      expect(existsSync(sidecar.metaFile)).toBe(false);

      await withChromeSession(
        { adapter: 'intel', port: 9333, lockKey: 'test-fric-i' },
        async () => 'ok',
        baseDeps(() => {
          state.serving = true;
          writeFileSync(sidecar.metaFile, JSON.stringify(deadMeta({ pid: 777777, profile: 'other' })));
        }),
        noSignals,
      );
      expect(existsSync(sidecar.metaFile)).toBe(true);
      expect(JSON.parse(readFileSync(sidecar.metaFile, 'utf8'))).toMatchObject({ pid: 777777 });
    } finally {
      sidecar.cleanup();
    }
  }, 30_000);

  it('release() escalates to SIGKILL on a wedged child after stdin EOF and SIGTERM', async () => {
    const key = `test-fric-j-${randomUUID()}`;
    const wedged = spawn('sh', ['-c', 'trap "" TERM INT HUP; while true; do sleep 1; done'], {
      detached: true,
      stdio: 'ignore',
    });
    await new Promise((done) => setTimeout(done, 150));
    const fakeChild = new EventEmitter() as EventEmitter & {
      pid: number;
      stdout: EventEmitter;
      stdin: { end: () => void };
    };
    fakeChild.pid = wedged.pid!;
    fakeChild.stdout = new EventEmitter();
    fakeChild.stdin = { end: () => {} };
    const started = Date.now();
    try {
      const lock = await acquireChromeLock(key, 0, {
        spawn: () => {
          setTimeout(() => fakeChild.stdout.emit('data', 'locked\n'), 0);
          return fakeChild;
        },
        readMeta: () => null,
        isProcessAlive: (pid, expectedStartTime) => isProcessAlive(pid, expectedStartTime ?? null),
      });
      expect(lock.ok).toBe(true);
      expect(lock.pid).toBe(wedged.pid);
      await lock.release();
      expect(Date.now() - started).toBeGreaterThanOrEqual(2300);
      expect(isProcessAlive(wedged.pid!)).toBe(false);
    } finally {
      if (wedged.pid && isProcessAlive(wedged.pid)) {
        try {
          process.kill(-wedged.pid, 'SIGKILL');
        } catch {
          wedged.kill('SIGKILL');
        }
      }
      rmSync(metaFileFor(key), { force: true });
      rmSync(lockFileFor(key), { force: true });
    }
  }, 30_000);

  it('llvmpipe runSession installs signal handlers early and tears down the detached command group', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'ec-gpu-llvmpipe-'));
    const pidFile = join(dir, 'pid');
    try {
      let handler: ((signal: string) => Promise<number>) | undefined;
      const script = `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(process.pid)); setInterval(() => {}, 1000);`;
      const pending = runSession(
        { adapter: 'llvmpipe', port: 9333, command: [process.execPath, '-e', script] },
        undefined,
        (h) => {
          handler = h;
        },
      );
      expect(handler).toBeDefined();
      const deadline = Date.now() + 5000;
      while (!existsSync(pidFile) && Date.now() < deadline) {
        await new Promise((done) => setTimeout(done, 50));
      }
      expect(existsSync(pidFile)).toBe(true);
      const childPid = Number(readFileSync(pidFile, 'utf8'));
      await new Promise((done) => setTimeout(done, 50));
      const code = await handler!('SIGTERM');
      expect(code).toBe(143);
      expect(isProcessAlive(childPid)).toBe(false);
      await pending;
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }, 30_000);
});

describe('C3: cdpCall bounded pre-open WebSocket startup retries', () => {
  it('retries up to 4 attempts with [50, 100, 200] ms backoff, deduplicates error+close on one socket, preserves post-open close -> null, and does 0 post-open retries', async () => {
    const delays: number[] = [];
    const sleepImpl = async (ms: number): Promise<void> => {
      delays.push(ms);
    };

    // 1. Two pre-open failures (attempt 0 emits BOTH error+close, attempt 1 emits close), attempt 2 opens & responds
    let calls = 0;
    class SucceedOnThirdWS {
      onopen?: () => void;
      onerror?: (ev?: { message?: string }) => void;
      onclose?: () => void;
      onmessage?: (ev: { data: string }) => void;
      constructor(_url: string) {
        const idx = calls++;
        queueMicrotask(() => {
          if (idx === 0) {
            this.onerror?.({ message: 'ECONNREFUSED' });
            this.onclose?.();
          } else if (idx === 1) {
            this.onclose?.();
          } else {
            this.onopen?.();
          }
        });
      }
      send(_data: string): void {
        queueMicrotask(() => this.onmessage?.({ data: JSON.stringify({ id: 1, result: { ok: true } }) }));
      }
      close(): void {}
    }
    const res = await cdpCall('ws://127.0.0.1:9333/devtools/browser/1', 'Runtime.evaluate', {}, { WebSocketImpl: SucceedOnThirdWS, sleepImpl });
    expect(res).toEqual({ ok: true });
    expect(calls).toBe(3);
    expect(delays).toEqual([50, 100]);

    // 2. Four pre-open close failures exhaust retries and reject with `CDP <method> closed before open.`
    delays.length = 0;
    let closeCalls = 0;
    class AlwaysCloseBeforeOpenWS {
      onclose?: () => void;
      constructor(_url: string) {
        closeCalls++;
        queueMicrotask(() => this.onclose?.());
      }
    }
    await expect(
      cdpCall('ws://127.0.0.1:9333/devtools/browser/1', 'Runtime.evaluate', {}, { WebSocketImpl: AlwaysCloseBeforeOpenWS, sleepImpl }),
    ).rejects.toThrow('CDP Runtime.evaluate closed before open.');
    expect(closeCalls).toBe(4);
    expect(delays).toEqual([50, 100, 200]);

    // 3. Post-open close resolves null (Browser.close semantics) with 0 retries
    delays.length = 0;
    let postOpenCloseCalls = 0;
    class PostOpenCloseWS {
      onopen?: () => void;
      onclose?: () => void;
      constructor(_url: string) {
        postOpenCloseCalls++;
        queueMicrotask(() => this.onopen?.());
      }
      send(): void {
        queueMicrotask(() => this.onclose?.());
      }
    }
    await expect(
      cdpCall('ws://127.0.0.1:9333/devtools/browser/1', 'Browser.close', {}, { WebSocketImpl: PostOpenCloseWS, sleepImpl }),
    ).resolves.toBeNull();
    expect(postOpenCloseCalls).toBe(1);
    expect(delays).toEqual([]);

    // 4. Post-open error rejects immediately with 0 retries
    delays.length = 0;
    let postOpenErrCalls = 0;
    class PostOpenErrorWS {
      onopen?: () => void;
      onerror?: (ev?: { message?: string }) => void;
      constructor(_url: string) {
        postOpenErrCalls++;
        queueMicrotask(() => this.onopen?.());
      }
      send(): void {
        queueMicrotask(() => this.onerror?.({ message: 'socket reset' }));
      }
    }
    await expect(
      cdpCall('ws://127.0.0.1:9333/devtools/browser/1', 'Runtime.evaluate', {}, { WebSocketImpl: PostOpenErrorWS, sleepImpl }),
    ).rejects.toThrow(/CDP Runtime\.evaluate failed/);
    expect(postOpenErrCalls).toBe(1);
    expect(delays).toEqual([]);
  });
});
