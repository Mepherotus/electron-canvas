// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for `scripts/browser-session.mjs`. */

import type { OnDemandServerHandle } from './cdp-visual-check.mjs';
import type { SessionDeps, SessionVersion, WithChromeSessionOptions } from './gpu-session.mjs';

export interface BrowserSessionRecord {
  holderPid: number;
  port: number;
  cdpUrl: string;
  appUrl: string;
  serverPort: number;
  reusedServer: boolean;
  spawnedServerPid: number | null;
  profile: string;
  adapter: 'intel';
  startedAt: string;
}

export interface ParsedBrowserArgs {
  command: 'up' | 'down' | 'status' | 'holder';
  json: boolean;
  port: number;
  appUrl: string;
  sessionFile: string;
  serverInfoFile: string;
}

export interface BrowserSessionOptions {
  port?: number;
  appUrl?: string;
  sessionFile?: string;
  serverInfoFile?: string;
  timeoutMs?: number;
  profile?: string;
  lockKey?: string;
}

export interface HolderSpawnHandle {
  pid: number | undefined;
  exitPromise: Promise<{ code: number | null; signal: string | null }>;
}

export interface BrowserSessionDeps {
  readSession(sessionFile?: string): BrowserSessionRecord | null;
  writeSession(sessionFile: string, data: BrowserSessionRecord): void;
  removeSession(sessionFile: string): void;
  isHolderAlive(pid: number): boolean;
  isServerProcessAlive(pid: number): boolean;
  removeServerInfo(filePath?: string, expectedPid?: number): boolean | void;
  fetchVersion(port: number): Promise<SessionVersion | null>;
  probeUrl(url: string): Promise<boolean>;
  closeBrowser(version: SessionVersion): Promise<unknown>;
  countChromeProcesses(profile: string): Promise<number>;
  stopChromeProcesses(profile: string): Promise<unknown>;
  signalPid(pid: number, signal: NodeJS.Signals): boolean;
  spawnHolder(opts: { port: number; appUrl: string; sessionFile: string; serverInfoFile: string; errorFile: string }): HolderSpawnHandle;
  startOnDemandServer(): Promise<OnDemandServerHandle>;
  withChromeSession<T>(
    options: WithChromeSessionOptions,
    fn: (cdpBase: string) => Promise<T>,
    deps?: Partial<SessionDeps>,
    onSignal?: (handler: (signal: string) => Promise<number>) => void,
  ): Promise<T>;
  registerCleanup(fn: () => Promise<unknown> | unknown): () => void;
  runCleanupStack(): Promise<void>;
  sleep(ms: number): Promise<void>;
  now(): number;
  pid(): number;
  waitForStop?(): Promise<void>;
  chromeDeps?: Partial<SessionDeps>;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export interface BrowserActionResult {
  ok: boolean;
  exitCode: number;
  status: string;
  alreadyRunning?: boolean;
  stopped?: boolean;
  stoppedHolder?: boolean;
  stoppedChrome?: boolean;
  stoppedServer?: boolean;
  holderAlive?: boolean;
  cdpAlive?: boolean;
  appAlive?: boolean;
  foreignCdp?: boolean;
  cdpUrl?: string;
  appUrl?: string;
  holderPid?: number;
  spawnedServerPid?: number | null;
  reusedServer?: boolean;
  message?: string;
  error?: string;
  session?: BrowserSessionRecord | null;
}

export const BROWSER_SESSION_FILE: string;
export const BROWSER_PROFILE: string;
export const BROWSER_LOCK_KEY: string;

export function parseBrowserArgs(argv?: readonly string[]): ParsedBrowserArgs;
export function readBrowserSession(sessionFile?: string): BrowserSessionRecord | null;
export function runHolder(
  options?: BrowserSessionOptions,
  deps?: Partial<BrowserSessionDeps>,
  onSignal?: (handler: (signal: string) => Promise<number>) => void,
): Promise<number>;
export function browserUp(options?: BrowserSessionOptions, deps?: Partial<BrowserSessionDeps>): Promise<BrowserActionResult>;
export function browserDown(options?: BrowserSessionOptions, deps?: Partial<BrowserSessionDeps>): Promise<BrowserActionResult>;
export function browserStatus(options?: BrowserSessionOptions, deps?: Partial<BrowserSessionDeps>): Promise<BrowserActionResult>;
export function runCli(argv?: readonly string[], deps?: Partial<BrowserSessionDeps>): Promise<number>;
