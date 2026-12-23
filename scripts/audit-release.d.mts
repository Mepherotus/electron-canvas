// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for the exported helpers of `scripts/audit-release.mjs`. */

export const ALLOWED_LOCK_LICENSES: readonly string[];
export const CLA_FLA_HASHES: { readonly section0: string; readonly sections1to9: string };

export interface ReleaseFinding {
  code: string;
  file: string | null;
  line: number | null;
  message: string;
}

export interface ReleaseAuditResult {
  ok: boolean;
  root: string;
  stageC: boolean;
  findings: ReleaseFinding[];
}

export interface ReleaseAuditOptions {
  root?: string;
  stageC?: boolean;
}

export function runReleaseAudit(options?: ReleaseAuditOptions): ReleaseAuditResult;
