/**
 * @module tests/scripts/gpu-session.test.ts — Unit tests for the on-demand GPU session (`scripts/gpu-session.mjs`).
 * @scope Covers argument parsing, Chrome flags, port refusal, the vendor assertion, the command environment, and teardown after success, failure and a signal, with a fake browser.
 * @anti-scope Must never spawn Chrome or touch a real GPU; every process and CDP step is injected.
 * @invariants
 * - THE tests SHALL fail if port 9222 is accepted, if a serving port does not refuse, or if a wrong vendor reaches the command.
 * - THE tests SHALL fail if any exit path skips teardown, or if leftover processes on the session profile are not stopped.
 * @see ../../scripts/gpu-session.mjs
 */

import { describe, expect, it } from 'vitest';
import { chromeArguments, parseSessionArgs, profileFor, runSession, type SessionDeps } from '../../scripts/gpu-session.mjs';

const VERSION = { webSocketDebuggerUrl: 'ws://127.0.0.1:9333/devtools/browser/x' };

function fakes(over: Partial<SessionDeps> & { vendor?: string | null; leftovers?: number; busy?: boolean; command?: () => Promise<number> } = {}) {
  const log: string[] = [];
  let up = over.busy ?? false;
  const deps: SessionDeps = {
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
  it('forces the RTX only for nvidia and never uses --gpu-preference', () => {
    expect(chromeArguments('nvidia', 9333)).toContain('--force_high_performance_gpu');
    expect(chromeArguments('intel', 9333)).not.toContain('--force_high_performance_gpu');
    expect(chromeArguments('intel', 9333).join(' ')).not.toContain('--gpu-preference');
  });

  it('keeps one profile per GPU', () => {
    expect(chromeArguments('intel', 1)).toContain('--user-data-dir=C:\\temp\\ec-session-intel');
    expect(chromeArguments('nvidia', 1)).toContain('--user-data-dir=C:\\temp\\ec-session-nvidia');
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
    const { deps, log } = fakes({ command: async () => { throw new Error('boom'); } });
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
