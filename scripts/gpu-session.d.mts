// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for the exported helpers of `scripts/gpu-session.mjs`. */

export interface SessionOptions {
  adapter: string;
  port: number;
  command: string[];
}

export interface WithChromeSessionOptions {
  adapter: string;
  port?: number;
  lockTimeoutS?: number;
  profile?: string;
  lockKey?: string;
  allowOperatorPort?: boolean;
}

export interface SessionVersion {
  webSocketDebuggerUrl: string;
}

export interface LockHandle {
  ok: boolean;
  pid?: number;
  metaFile?: string | null;
  release(): Promise<void>;
}

export interface LockMeta {
  pid: number;
  pidStartTime: number | null;
  lockPid: number | null;
  adapter: string;
  port: number;
  profile: string;
  lockKey: string;
  startedAt: string;
}

export interface AcquireChromeLockDeps {
  readMeta?(metaFile: string): Partial<LockMeta> | null;
  getProcessStartTime?(pid: number): number | null;
  getLockCmdline?(pid: number): string;
  isProcessAlive?(pid: number, expectedStartTime?: number | null): boolean;
  spawn?(...args: unknown[]): unknown;
}

export interface SessionDeps {
  acquireLock?(adapter: string, timeoutS: number): Promise<LockHandle>;
  readMeta?(metaFile: string): Partial<LockMeta> | null;
  writeMeta?(metaFile: string, meta: LockMeta): void;
  removeMeta?(metaFile: string, expectedPid: number): void;
  getProcessStartTime?(pid: number): number | null;
  getLockCmdline?(pid: number): string;
  fetchVersion(port: number): Promise<SessionVersion | null>;
  queryVendor(port: number): Promise<string | null>;
  spawnChrome(args: string[]): void;
  closeBrowser(version: SessionVersion): Promise<unknown>;
  countProcesses(profile: string): Promise<number>;
  stopProcesses(profile: string): Promise<unknown>;
  runCommand(command: string[], env: Record<string, string>): Promise<number>;
}

export class PortBusyError extends Error {
  port: number;
  exitCode: number;
  constructor(port: number, message?: string);
}

export class ChromeNotReadyError extends Error {
  port: number;
  exitCode: number;
  constructor(port: number, message?: string);
}

export class WrongAdapterError extends Error {
  expected: string;
  actual: string | null;
  exitCode: number;
  constructor(expected: string, actual: string | null, message?: string);
}

export class ChromeLockTimeoutError extends Error {
  adapter: string;
  timeoutS: number;
  exitCode: number;
  constructor(adapter: string, timeoutS: number, message?: string);
}

export function profileFor(adapter: string): string;
export function lockFileFor(adapter: string): string;
export function metaFileFor(adapter: string): string;
export function getProcessStartTime(pid: number): number | null;
export function isProcessAlive(pid: number, expectedStartTime?: number | null, readStartTime?: (pid: number) => number | null): boolean;
export function signalExitCode(signal: string): number;
export function registerCleanup(fn: () => Promise<unknown> | unknown): () => void;
export function runCleanupStack(): Promise<void>;
export function handleSignal(signal: string, exitFn?: (code: number) => void): Promise<number>;
export function acquireChromeLock(adapter: string, timeoutS?: number, deps?: AcquireChromeLockDeps): Promise<LockHandle>;
export function parseSessionArgs(argv: readonly string[]): SessionOptions;
export function chromeArguments(adapter: string, port: number, profile?: string): string[];
export interface CdpCallOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  WebSocketImpl?: new (url: string) => any;
  sleepImpl?: (ms: number) => Promise<void>;
  retryDelaysMs?: readonly number[];
}

export function cdpCall(
  url: string,
  method: string,
  params?: Record<string, unknown>,
  opts?: CdpCallOptions,
): Promise<unknown>;
export function runPowerShell(script: string, timeoutMs?: number, spawnFn?: (...args: unknown[]) => unknown): Promise<string>;
export function countChromeProcesses(profile: string): Promise<number>;
export function stopChromeProcesses(profile: string): Promise<string>;
export function withChromeSession<T>(
  options: WithChromeSessionOptions,
  fn: (cdpBase: string) => Promise<T>,
  deps?: Partial<SessionDeps>,
  onSignal?: (handler: (signal: string) => Promise<number>) => void,
): Promise<T>;
export function runSession(
  options: SessionOptions,
  deps?: Partial<SessionDeps>,
  onSignal?: (handler: (signal: string) => Promise<number>) => void,
): Promise<number>;
