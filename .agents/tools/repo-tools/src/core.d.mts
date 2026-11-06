/** Type declarations for `.agents/tools/repo-tools/src/core.mjs`. */

export const MODEL_ALLOWLIST: readonly string[];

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

export interface RepoTools {
  ladderQuery(input: Json): Promise<Json>;
  ladderAction(input: Json): Promise<Json>;
  verifyMutantSpec(input: Json): Json;
}

export function redactSecret(value: unknown, secret: string | null | undefined): string;
export function selectModel(sliceText: string, override?: string | null): string;
export function parseGoldfishReport(text: string): GoldfishReport;
export function quotaFromUserStatus(status: unknown): { model: string; remainingFraction: number | null; resetTime: string | null }[];
export function createRepoTools(options: { root: string; home?: string; runLadder?: (args: string[]) => LadderRun }): RepoTools;
