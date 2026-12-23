// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for `scripts/build-singlefile.mjs`. */

import type { BuildOptions, BuildResult } from 'esbuild';

export const DEFAULT_SHARE_OUT_DIR: string;
export const BUILD_SHA_META_NAME: string;
export function buildAgplBanner(sha: string): string;

export interface ParsedBuildSingleArgs {
  phase: string | null;
  outDir: string;
}

export interface StampTitleOptions {
  phase?: string | null;
  shortSha: string;
}

export interface BuildSingleFileOptions {
  root?: string;
  env?: Record<string, string | undefined>;
  phase?: string | null;
  outDir?: string;
  entryPoint?: string;
  htmlPath?: string;
  shortSha?: string;
  esbuildBuild?: (options: BuildOptions & { write: false }) => Promise<BuildResult<{ write: false }>>;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export interface BuildSingleFileResult {
  ok: true;
  phase: string | null;
  shortSha: string;
  latestPath: string;
  phasePath: string | null;
  bytes: number;
}

export function parseBuildSingleArgs(
  argv?: readonly string[],
  env?: Record<string, string | undefined>,
): ParsedBuildSingleArgs;
export function escapeInlineScript(js: string): string;
export function stampHtmlTitle(html: string, options: StampTitleOptions): string;
export function assertSelfContainedHtml(html: string): void;
export function inlineAppBundle(templateHtml: string, bundledJs: string, options: StampTitleOptions): string;
export function buildSingleFile(options?: BuildSingleFileOptions): Promise<BuildSingleFileResult>;
export function runCli(argv?: readonly string[], options?: BuildSingleFileOptions): Promise<number>;
