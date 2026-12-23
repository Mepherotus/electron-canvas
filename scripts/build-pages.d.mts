// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for `scripts/build-pages.mjs`. */

import type { BuildOptions, BuildResult, Plugin } from 'esbuild';

export const DEFAULT_PAGES_OUT_DIR: string;
export const PREVIEW_BANNER_ID: string;
export const PREVIEW_BANNER_STYLE_ID: string;
export const PREVIEW_BANNER_TEXT: string;
export const BUILD_SHA_META_NAME: string;
export const STABLE_STORAGE_KEY: string;
export const STABLE_LAST_PRESET_KEY: string;
export const PREVIEW_STORAGE_KEY: string;
export const PREVIEW_LAST_PRESET_KEY: string;
export const STABLE_RELEASE_TAG_RE: RegExp;
export const ALLOWED_SITE_FILES: readonly string[];

export interface ParsedBuildPagesArgs {
  outDir: string;
  check: boolean;
}

export interface HeadShaInfo {
  commitSha: string;
  shortSha: string;
}

export interface ReleaseTagInfo {
  tag: string;
  commitSha: string;
  shortSha: string;
}

export interface TagWorktreeHandle {
  dir: string;
  cleanup(): void;
}

export interface BuildPagesSiteOptions {
  root?: string;
  outDir?: string;
  entryPoint?: string;
  htmlPath?: string;
  esbuildBuild?: (options: BuildOptions) => Promise<BuildResult>;
  resolveHeadSha?: (root: string) => HeadShaInfo;
  resolveReleaseTag?: (root: string) => ReleaseTagInfo | null;
  checkoutTagWorktree?: (root: string, commitSha: string) => TagWorktreeHandle;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export interface BuildPagesSiteResult {
  ok: true;
  outDir: string;
  rootSource: string;
  rootSha: string;
  previewSha: string;
  files: string[];
}

export interface VerifyPagesSiteResult {
  ok: true;
  files: string[];
  rootSha: string;
  previewSha: string;
}

export function buildAgplBanner(sha: string): string;
export function parseBuildPagesArgs(argv?: readonly string[]): ParsedBuildPagesArgs;
export function createPreviewStoragePlugin(): Plugin;
export function injectPagesHtml(
  templateHtml: string,
  options: { sha: string; preview: boolean },
): string;
export function selectLatestStableTag(tags: readonly string[]): string | null;
export function resolveLatestReleaseTag(root: string): ReleaseTagInfo | null;
export function verifyPagesSite(siteDir: string): VerifyPagesSiteResult;
export function buildPagesSite(options?: BuildPagesSiteOptions): Promise<BuildPagesSiteResult>;
export function runCli(argv?: readonly string[], options?: BuildPagesSiteOptions): Promise<number>;
