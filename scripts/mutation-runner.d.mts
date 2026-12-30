// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for the exported, side-effect-free helpers of `scripts/mutation-runner.mjs`. */

export type MutantStatus = 'INVALID' | 'SURVIVED' | 'KILLED';

export interface VitestRunResult {
  code: number | null;
  timedOut: boolean;
  stdout?: string;
  stderr: string;
  json: { success?: boolean } | null;
  failureMessages: string[];
  fileMessages: string[];
  gpuSignals: Set<string>;
}

export type KillKind = 'finite_assertion' | 'nonfinite_assertion';

export interface Classification {
  status: MutantStatus;
  reason: string;
  killKind?: KillKind;
  excerpt?: string;
  failingAssertion?: string;
}

export interface ChangedHunkMutantCoverage {
  baseRef: string;
  changedHunks: number;
  coveredHunks: number;
  fraction: number | null;
}

export interface ParsedRunnerArgs {
  recoverOnly: boolean;
  mutantsPath?: string;
  stage?: string;
  timeoutMs?: number;
  controlTimeoutMs?: number;
  skipTypecheck?: boolean;
  nodePool?: number;
  dawnPool?: number;
}

export interface ControlTimeoutOptions {
  timeoutMs: number;
  controlTimeoutMs?: number;
}

export function classify(
  res: VitestRunResult,
  control: Pick<VitestRunResult, 'gpuSignals'>,
  mutant?: { requireFiniteKill?: boolean } | null,
): Classification;
export function computeChangedHunkMutantCoverage(options?: {
  root?: string;
  phaseId?: string | null;
  mutants?: readonly { targetFile?: string; originalSnippet?: string }[];
  auditsDir?: string;
}): ChangedHunkMutantCoverage | null;
export const DEFAULT_CONTROL_TIMEOUT_MS: number;
export function resolveControlTimeoutMs(rawJson: unknown, opts: ControlTimeoutOptions): number;
export function resolveMutantTimeoutMs(opts: Pick<ControlTimeoutOptions, 'timeoutMs'>, durationMs: number, pool: number): number;
export function parseArgs(argv: readonly string[]): ParsedRunnerArgs;
export function createVitestConfigResolver(
  listFiles: (config: string) => Promise<string[]> | string[],
): (targetTest: string) => Promise<string | null>;
export const WEBGPU_ERROR_PATTERNS: readonly RegExp[];
export { buildMutatedFileContent, isUnder, validateSpec, type MutationPatch } from './mutation-precheck.mjs';
