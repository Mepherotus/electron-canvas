// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for `scripts/claude-statusline-quota.mjs`. */

export interface StatuslineWindowUpdate {
  remainingPct: number;
  resetsAt: string | null;
  status: null;
}

export interface StatuslineRateLimitsResult {
  window5h: StatuslineWindowUpdate | null;
  weekly: StatuslineWindowUpdate | null;
}

export function parseStatuslineRateLimits(payload: unknown): StatuslineRateLimitsResult | null;
export function syncStatuslineQuota(
  payload: unknown,
  options?: { root?: string; now?: number },
): { updated: boolean; registry?: Record<string, unknown> };
export function runStatusline(rawStdin: string, options?: { root?: string; now?: number }): number;
