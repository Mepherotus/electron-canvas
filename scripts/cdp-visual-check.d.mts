// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for `scripts/cdp-visual-check.mjs`. */

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export interface ReadinessState {
  optionCount: number;
  selectedPreset: string;
  fallbackDisplay: string;
  appReady: boolean;
}

export type CdpEventListener = (method: string, params: Record<string, unknown>) => void;

export interface CdpSession {
  send(method: string, params?: Record<string, unknown>): Promise<unknown>;
  onEvent(listener: CdpEventListener): void;
  close(): Promise<void> | void;
}

export interface HttpResponsePayload {
  status: number;
  text: string;
  json?: unknown;
}

export interface VisualCheckTransport {
  httpRequest(method: 'PUT' | 'GET', url: string): Promise<HttpResponsePayload>;
  connectWebSocket(wsUrl: string): Promise<CdpSession>;
  writeFile?(filePath: string, data: Buffer): Promise<void> | void;
  sleep?(ms: number): Promise<void>;
  now?(
  ): number;
}

export interface VisualCheckOptions {
  url?: string;
  cdp?: string;
  out?: string;
  outDir?: string;
  label?: string;
  timeoutMs?: number;
  settleMs?: number;
  pollIntervalMs?: number;
  viewports?: readonly Viewport[];
  reload?: boolean;
  session?: 'nvidia' | 'intel';
  auditLayout?: boolean;
  auditFallback?: boolean;
  presets?: readonly string[];
}

export interface ParsedCliArgs {
  url: string;
  cdp: string;
  out: string;
  label: string;
  timeoutMs: number;
  settleMs: number;
  session: 'nvidia' | 'intel';
  auditLayout: boolean;
  auditFallback: boolean;
  presets: string[];
}

export interface LayoutAuditCheck {
  id: string;
  viewport: string;
  preset?: string;
  pass: boolean;
  measured: unknown;
  limit: string;
}

export interface LayoutAuditResult {
  ok: boolean;
  viewports: Viewport[];
  checks: LayoutAuditCheck[];
}

export interface VisualCheckResult {
  ok: boolean;
  exitCode: number;
  origin: string;
  url: string;
  targetId: string;
  optionCount: number;
  selectedPreset: string;
  screenshots: string[];
  errors: string[];
  warnings: string[];
  summary: string;
  audit?: LayoutAuditResult;
}

export interface OnDemandServerHandle {
  url: string;
  pid: number | undefined;
  stop(): Promise<void>;
}

export interface CliRunDependencies {
  transport?: VisualCheckTransport;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
  withChromeSession?: <T>(
    options: { adapter: string; port?: number },
    fn: (cdpBase: string) => Promise<T>,
  ) => Promise<T>;
  probeUrl?: (url: string) => Promise<boolean>;
  startServer?: () => Promise<OnDemandServerHandle>;
}

export const DEFAULT_VIEWPORTS: readonly Viewport[];
export const DEFAULT_AUDIT_PRESETS: readonly string[];
export const AUDIT_LAYOUT_VIEWPORTS: readonly Viewport[];

export function assertLoopback127(rawUrl: string, flagName?: string, allowWs?: boolean): URL;
export function parseArgs(argv?: readonly string[]): ParsedCliArgs;
export function waitForAppReady(
  session: CdpSession,
  opts: {
    timeoutMs: number;
    pollIntervalMs: number;
    sleep: (ms: number) => Promise<void>;
    now: () => number;
  },
): Promise<ReadinessState>;
export interface DefaultTransportOptions {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  WebSocketImpl?: new (url: string) => any;
  sleepImpl?: (ms: number) => Promise<void>;
  retryDelaysMs?: readonly number[];
}

export function createDefaultTransport(opts?: DefaultTransportOptions): VisualCheckTransport;
export function startOnDemandServer(): Promise<OnDemandServerHandle>;
export function runVisualCheck(
  options?: VisualCheckOptions,
  transport?: VisualCheckTransport,
): Promise<VisualCheckResult>;
export function runCli(argv?: readonly string[], deps?: CliRunDependencies): Promise<number>;
