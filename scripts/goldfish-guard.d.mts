/** Type declarations for the exported helpers of `scripts/goldfish-guard.mjs`. */

export interface GoldfishLock {
  phaseId: string;
}

export interface GoldfishVerdict {
  decision: 'allow' | 'deny';
  reason?: string;
  rule?: string;
}

export function goldfishDecision(toolCall: { name?: string; args?: Record<string, unknown> } | undefined, lock: GoldfishLock, root?: string, conversationId?: string | null): GoldfishVerdict;
export function readLock(root?: string): GoldfishLock | { invalid: true } | null;
