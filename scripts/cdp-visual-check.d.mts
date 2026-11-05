/** Type declarations for `scripts/cdp-visual-check.mjs`. */

export interface Viewport {
  readonly width: number;
  readonly height: number;
}

export interface ReadinessState {
  optionCount: number;
  selectedPreset: string;
  fallbackDisplay: string;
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
  now?(): number;
}

export interface VisualCheckOptions {
  url?: string;
  cdp?: string;
  out?: string;
  outDir?: string;
  label?: string;
  timeoutMs?: number;
  pollIntervalMs?: number;
  viewports?: readonly Viewport[];
  reload?: boolean;
}

export interface ParsedCliArgs {
  url: string;
  cdp: string;
  out: string;
  label: string;
  timeoutMs: number;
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
}

export interface CliRunDependencies {
  transport?: VisualCheckTransport;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export const DEFAULT_VIEWPORTS: readonly Viewport[];

export function assertLoopback127(rawUrl: string, flagName?: string, allowWs?: boolean): URL;
export function parseArgs(argv: readonly string[]): ParsedCliArgs;
export function waitForAppReady(
  session: CdpSession,
  opts: {
    timeoutMs: number;
    pollIntervalMs: number;
    sleep: (ms: number) => Promise<void>;
    now: () => number;
  },
): Promise<ReadinessState>;
export function createDefaultTransport(): VisualCheckTransport;
export function runVisualCheck(
  options?: VisualCheckOptions,
  transport?: VisualCheckTransport,
): Promise<VisualCheckResult>;
export function runCli(argv?: readonly string[], deps?: CliRunDependencies): Promise<number>;
