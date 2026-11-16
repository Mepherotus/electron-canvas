/**
 * @module tests/scripts/gpu-session.test.ts — Unit tests for the on-demand GPU session (`scripts/gpu-session.mjs`).
 * @scope Covers argument parsing, Chrome flags, port refusal, per-profile lock re-entrancy and timeout, the vendor assertion, the command environment, and LIFO teardown after success, failure and a signal, with a fake browser.
 * @anti-scope Must never spawn Chrome or touch a real GPU; every process and CDP step is injected.
 * @invariants
 * - THE tests SHALL fail if port 9222 is accepted, if a serving port does not refuse, or if a wrong vendor reaches the command.
 * - THE tests SHALL fail if any exit path skips teardown, if LIFO signal cleanup runs out of order, or if leftover processes on the session profile are not stopped.
 * @see ../../scripts/gpu-session.mjs
 */

import { spawn } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { auditHeaderSource } from '../../scripts/audit-headers.js';
import {
  ChromeLockTimeoutError,
  PortBusyError,
  WrongAdapterError,
  acquireChromeLock,
  chromeArguments,
  countChromeProcesses,
  handleSignal,
  lockFileFor,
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
    try {
      let innerHeld: string | undefined;
      let nestedAcquired = false;
      const { deps } = fakes({
        vendor: 'nvidia',
        acquireLock: acquireChromeLock,
      });
      await withChromeSession(
        { adapter: 'nvidia', port: 9333 },
        async (cdpBase) => {
          innerHeld = process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
          expect(cdpBase).toBe('http://127.0.0.1:9333');
          const nested = await acquireChromeLock('nvidia', 1);
          nestedAcquired = nested.ok;
          await nested.release();
        },
        deps,
        noSignals,
      );
      expect(innerHeld).toBe('1');
      expect(nestedAcquired).toBe(true);
      expect(process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD).toBeUndefined();
    } finally {
      if (prev === undefined) delete process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD;
      else process.env.ELECTRON_CANVAS_CHROME_LOCK_HELD = prev;
    }
  });

  it('throws ChromeLockTimeoutError (and runSession exits 75) when the profile lock is held externally', async () => {
    const testAdapter = 'intel';
    const lockFile = lockFileFor(testAdapter);
    const holder = spawn('flock', [lockFile, 'sh', '-c', 'echo held; cat >/dev/null'], {
      stdio: ['pipe', 'pipe', 'ignore'],
    });
    const closed = new Promise<void>((resolve) => holder.on('close', () => resolve()));
    await new Promise<void>((resolve) => holder.stdout.once('data', () => resolve()));
    try {
      const { deps } = fakes({ acquireLock: acquireChromeLock });
      await expect(
        withChromeSession({ adapter: testAdapter, port: 9333, lockTimeoutS: 1 }, async () => 1, deps, noSignals),
      ).rejects.toThrow(ChromeLockTimeoutError);

      const { deps: sessionDeps } = fakes({ lockOk: false });
      await expect(runSession(session(testAdapter), sessionDeps, noSignals)).resolves.toBe(75);
    } finally {
      holder.stdin.end();
      await closed;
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
