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

export interface Classification {
  status: MutantStatus;
  reason: string;
  excerpt?: string;
  failingAssertion?: string;
}

export function classify(res: VitestRunResult, control: Pick<VitestRunResult, 'gpuSignals'>): Classification;
export const WEBGPU_ERROR_PATTERNS: readonly RegExp[];
export { buildMutatedFileContent, isUnder, validateSpec, type MutationPatch } from './mutation-precheck.mjs';
