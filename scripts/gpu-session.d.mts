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
  release(): Promise<void>;
}

export interface SessionDeps {
  acquireLock?(adapter: string, timeoutS: number): Promise<LockHandle>;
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
export function signalExitCode(signal: string): number;
export function registerCleanup(fn: () => Promise<unknown> | unknown): () => void;
export function runCleanupStack(): Promise<void>;
export function handleSignal(signal: string, exitFn?: (code: number) => void): Promise<number>;
export function acquireChromeLock(adapter: string, timeoutS?: number): Promise<LockHandle>;
export function parseSessionArgs(argv: readonly string[]): SessionOptions;
export function chromeArguments(adapter: string, port: number, profile?: string): string[];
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
