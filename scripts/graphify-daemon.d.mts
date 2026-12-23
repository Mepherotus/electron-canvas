// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for the exported helpers of `scripts/graphify-daemon.mjs`. */

export type IgnoreMatcher = (relPosixPath: string) => boolean;

export function compileIgnore(text: string): IgnoreMatcher;
export function isRelevant(relPath: string, ignored?: IgnoreMatcher): boolean;
export function pruneGeneratedSemantic(graphPath?: string): number;
export function pruneIgnoredSources(graphPath?: string, ignored?: IgnoreMatcher): { nodes: number; edges: number };
