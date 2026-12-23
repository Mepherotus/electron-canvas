// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for the exported helpers of `scripts/check-cla.mjs`. */

export const DEFAULT_ALLOWLIST: readonly string[];
export const PROTECTED_PATHS: readonly string[];

export interface ClaSignatureRow {
  handle: string;
  normalizedHandle: string;
  agreement: 'FLA-2.0';
  date: string;
  line: number;
  raw: string;
}

export interface SignaturesTable {
  rows: ClaSignatureRow[];
  errors: string[];
  headerOk: boolean;
  separatorOk: boolean;
}

export interface GitResult {
  status: number;
  stdout: string;
  stderr: string;
}

export interface VerifyClaCheckOptions {
  author?: string;
  base?: string;
  head?: string;
  cwd?: string;
  claPath?: string;
  signaturesPath?: string;
  allowlist?: readonly string[] | string;
  git?: (args: string[], cwd?: string) => GitResult;
}

export interface ClaCheckResult {
  ok: boolean;
  allowed: boolean;
  mergeBase: string | null;
  author: string;
  errors: string[];
}

export interface CheckClaCliOptions {
  cwd?: string;
  allowlist?: readonly string[] | string;
  claPath?: string;
  signaturesPath?: string;
  git?: (args: string[], cwd?: string) => GitResult;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export function parseSignaturesTable(source: string): SignaturesTable;
export function verifyClaCheck(options?: VerifyClaCheckOptions): ClaCheckResult;
export function runCli(argv?: readonly string[], options?: CheckClaCliOptions): number;
