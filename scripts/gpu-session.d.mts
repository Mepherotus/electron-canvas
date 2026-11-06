/** Type declarations for the exported helpers of `scripts/gpu-session.mjs`. */

export interface SessionOptions {
  adapter: string;
  port: number;
  command: string[];
}

export interface SessionVersion {
  webSocketDebuggerUrl: string;
}

export interface SessionDeps {
  fetchVersion(port: number): Promise<SessionVersion | null>;
  queryVendor(port: number): Promise<string | null>;
  spawnChrome(args: string[]): void;
  closeBrowser(version: SessionVersion): Promise<unknown>;
  countProcesses(profile: string): Promise<number>;
  stopProcesses(profile: string): Promise<unknown>;
  runCommand(command: string[], env: Record<string, string>): Promise<number>;
}

export function profileFor(adapter: string): string;
export function parseSessionArgs(argv: readonly string[]): SessionOptions;
export function chromeArguments(adapter: string, port: number): string[];
export function runSession(options: SessionOptions, deps?: SessionDeps, onSignal?: (handler: (signal: string) => void) => void): Promise<number>;
