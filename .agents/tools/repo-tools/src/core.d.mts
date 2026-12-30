// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module .agents/tools/repo-tools/src/core.d.mts — Type declarations for `.agents/tools/repo-tools/src/core.mjs`.
 * @scope Declares `GraphProviderGate`, `CodebaseMemoryProbe`, `RepoTools`, `validateSqliteFile`, `resolveGraphProvider`, `evaluateGraphGate`, `resolveGoldfishStages`, `changedSnippetLines`, `verifyWorkerIntegrity`, `GRAPH_PROVIDERS`, `SQLITE_MAGIC_BYTES` and the options accepted by `createRepoTools`.
 * @anti-scope Must never declare runtime code or expose a `graphProvider` writer on `RepoTools`.
 * @invariants
 * - THE declarations SHALL keep `CodebaseMemoryProbe` strictly synchronous.
 * - WHEN `createRepoTools` receives options, THE declarations SHALL expose optional `codebaseMemoryProbe`.
 */

export const HOSTS: readonly string[];
export const MODEL_ALLOWLIST: readonly string[];
export const GRAPH_PROVIDERS: readonly string[];
export const SQLITE_MAGIC_BYTES: Buffer;
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export const CONFIG: Record<string, any>;

export interface GoldfishReport {
  findings: { id: string; severity: 'Blocker' | 'Major' | 'Nit' }[];
  unparsed: number;
  counts: { Blocker: number; Major: number; Nit: number };
  declared: { Blocker: number; Major: number; Nit: number } | null;
  countsMatch: boolean;
}

export interface LadderRun {
  ok: boolean;
  status: number | null;
  output: string;
}

/** Tool inputs and outputs are JSON: the MCP schemas in `index.mjs` define them. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Json = Record<string, any>;

type Role = 'elephant' | 'goldfish' | 'worker';
type QuotaState = 'normal' | 'low' | 'exhausted';

export interface RepoTools {
  ladderQuery(input: Json): Promise<Json>;
  ladderAction(input: Json): Promise<Json>;
  verifyMutantSpec(input: Json): Json;
}

export function redactSecret(value: unknown, secret: string | null | undefined): string;
export function requireAllowlisted(model: string): string;
export function defaultRegistry(): Json;
export function modelsWithOverrides(overrides?: Json): Json;
export function evaluatePoolQuota(pool: Json, model: Json, role: Role, now?: number): { window5hState: QuotaState; weeklyState: QuotaState; effectiveState: QuotaState; limitingWindows: string[]; compositeRemainingPct: number };
export function recordDispatchBurn(registry: Json, input: { dispatchId: string; modelId: string; role: Role; models?: Json; now?: number }): boolean;
export function demandFromText(input: { phaseId: string; role: Role; text: string; hasMutants?: boolean; taskHints?: string[] }): Json;
export function scoreModel(id: string, model: Json, demand: Json, role: Role, elephantFamily?: string | null): Json;
export function rankModels(input: { role: Role; demand: Json; models?: Json; preferredHost: string; elephantFamily?: string | null }): Json;
export function evaluateQuotaApprovalGate(input: { role: Role; phaseId: string; match: Json; pools: Json; models?: Json; elephantFamily?: string | null; confirmQuotaDecision?: string; approvedModel?: string; now?: number }): Json;
export function parseGoldfishReport(text: string): GoldfishReport;
export interface SqliteFileCheck {
  ok: boolean;
  sizeBytes: number;
  detail: string;
}
export function validateSqliteFile(filePath: string, label?: string): SqliteFileCheck;
export function resolveGraphProvider(input?: { env?: Record<string, string | undefined>; registry?: Json | null; config?: Json }): string;
export interface GraphProviderGate {
  ok: boolean;
  provider: string;
  detail: string;
  needsFinalizer: boolean;
}
export type CodebaseMemoryProbe = (ctx: { root: string; dbPath: string; env: Record<string, string | undefined> }) => boolean | { ok: boolean; detail?: string };
export function evaluateGraphGate(input: {
  root: string;
  env?: Record<string, string | undefined>;
  registry?: Json | null;
  config?: Json;
  codebaseMemoryProbe?: CodebaseMemoryProbe | null;
}): GraphProviderGate;
export function expandPhaseRefs(spec: string, orderedIds: readonly string[]): string[];
export function resolveGoldfishStages(promptText: string): string[];
export function changedSnippetLines(originalSnippet: string, mutatedSnippet?: string): string;
export function verifyLadderFirewall(root: string, baseHead: string, activePhaseId?: string | null): { ladderFirewallClean: boolean; ladderFirewallViolations: string[] };
export function verifyWorkerIntegrity(root: string, baseHead: string, activePhaseId?: string | null, options?: { logPath?: string }): { integrityClean: boolean; integrityViolations: string[]; logWarnings: string[] };
export function isDshWebArgv(tokens: readonly string[]): boolean;
export function detectRunningDshWeb(procDir?: string, selfPid?: number): { running: boolean; pid: number | null };
export function extractRemoteUrl(paneText: string | null | undefined): string | null;
export function capClaudeEffort(level: string, modelId: string): string;
export function resolveGoldfishEffort(input?: {
  id?: string;
  stages?: readonly string[];
  profile?: string;
  model?: string;
  goldfishEffort?: string | Record<string, string>;
}): Record<string, string>;
export function goldfishAgents(input: {
  id: string;
  stages: readonly string[];
  root: string;
  profile?: string;
  model?: string;
  goldfishEffort?: string | Record<string, string>;
}): Record<string, { description: string; prompt: string; tools: string[]; model: string; effort: string }>;
export function goldfishCoordinatorPrompt(input: { id: string; stages: readonly string[] }): string;
export function transcriptUsage(text: string): { input: number; cacheCreate: number; cacheRead: number; output: number; messages: number };
export interface ClaudeQuotaWindowUpdate {
  remainingPct: number;
  resetsAt: string | null;
  status: string | null;
}

export interface ClaudeQuotaHeadersResult {
  window5h: ClaudeQuotaWindowUpdate | null;
  weekly: ClaudeQuotaWindowUpdate | null;
}

export function quotaFromUserStatus(status: unknown): { model: string; remainingFraction: number | null; resetTime: string | null }[];
export function quotaFromClaudeHeaders(headers: Headers | Record<string, string> | null | undefined): ClaudeQuotaHeadersResult;
export function applyClaudeQuotaWindow(existingWindow: Json, update: { remainingPct: number; resetsAt?: string | null; status?: string | null }, now?: number): Json;
export function createRepoTools(options: {
  root: string;
  home?: string;
  runLadder?: (args: string[]) => LadderRun;
  spawnDetached?: (command: string, cwd: string) => void;
  conversationPollMs?: number;
  isGoldfishSessionAlive?: (id: string) => boolean;
  readGoldfishPane?: (tmuxSession: string) => string | null;
  isDshWebRunning?: () => boolean | { running: boolean; pid?: number | null };
  sleep?: (ms: number) => Promise<void>;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  goldfishDecision?: (...args: any[]) => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  readLock?: (...args: any[]) => any;
  fetchImpl?: typeof fetch;
  env?: Record<string, string | undefined>;
  codebaseMemoryProbe?: CodebaseMemoryProbe;
}): RepoTools;
