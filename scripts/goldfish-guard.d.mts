/** Type declarations for the exported helpers of `scripts/goldfish-guard.mjs`. */

export interface GoldfishLock {
  phaseId: string;
  sessionId?: string;
  expiresAt?: string;
}

export interface GoldfishVerdict {
  decision: 'allow' | 'deny';
  reason?: string;
  rule?: string;
}

export function goldfishDecision(toolCall: { name?: string; args?: Record<string, unknown> } | undefined, lock: GoldfishLock, root?: string, conversationId?: string | null): GoldfishVerdict;
export function readLock(root?: string): GoldfishLock | { invalid: true } | null;
export function hookCall(input: unknown): { host: 'claude' | 'antigravity'; toolCall: { name?: string; args?: Record<string, unknown> } | undefined; conversationId: string | null };
