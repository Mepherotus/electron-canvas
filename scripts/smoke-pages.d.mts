// SPDX-License-Identifier: AGPL-3.0-only
/** Type declarations for `scripts/smoke-pages.mjs`. */

import type { VisualCheckResult, VisualCheckTransport } from './cdp-visual-check.mjs';

export interface ParsedSmokePagesArgs {
  siteDir: string;
  out: string;
  skipBuild: boolean;
  timeoutMs: number;
  session: 'intel' | 'nvidia';
}

export interface StaticSiteServerHandle {
  url: string;
  port: number;
  close(): Promise<void>;
}

export interface SmokeVisualResult {
  ok: boolean;
  errors?: string[];
  [key: string]: unknown;
}

export interface SmokeDomResult {
  ok: boolean;
  errors?: string[];
  [key: string]: unknown;
}

export interface CheckPagesRouteDomOptions {
  url?: string;
  cdp?: string;
  expectPreviewBanner?: boolean;
  expectedSha?: string | null;
  timeoutMs?: number;
}

export interface CheckPagesRouteDomResult {
  ok: boolean;
  url: string;
  bannerPresent: boolean;
  bannerVisible: boolean;
  bannerText: string;
  buildSha: string;
  topBarHeight: number | null;
  bannerHeight: number | null;
  errors: string[];
}

export interface VerifiedPagesSite {
  ok: boolean;
  files?: string[];
  rootSha: string;
  previewSha: string;
}

export interface PagesRouteResult {
  route: string;
  label: string;
  expectPreviewBanner: boolean;
  expectedSha?: string | null;
  ok: boolean;
  visualCheck: SmokeVisualResult | null;
  domCheck: SmokeDomResult | null;
}

export interface RunPagesSmokeOptions {
  siteDir?: string;
  out?: string;
  outDir?: string;
  skipBuild?: boolean;
  timeoutMs?: number;
  session?: 'intel' | 'nvidia';
}

export interface RunPagesSmokeDeps {
  buildPagesSite?: (options: { outDir: string }) => Promise<unknown>;
  verifyPagesSite?: (siteDir: string) => VerifiedPagesSite | Promise<VerifiedPagesSite>;
  startStaticSiteServer?: (siteDir: string) => Promise<StaticSiteServerHandle>;
  withChromeSession?: <T>(
    options: { adapter: string },
    fn: (cdpBase: string) => Promise<T>,
  ) => Promise<T>;
  runVisualCheck?: (
    options: Record<string, unknown>,
    transport?: VisualCheckTransport,
  ) => Promise<VisualCheckResult | SmokeVisualResult>;
  checkPagesRouteDom?: (
    options: CheckPagesRouteDomOptions,
    transport?: VisualCheckTransport,
  ) => Promise<CheckPagesRouteDomResult | SmokeDomResult>;
  countChromeProcesses?: (profile: string) => Promise<number>;
  stdout?: (line: string) => void;
  stderr?: (line: string) => void;
}

export interface RunPagesSmokeResult {
  ok: boolean;
  siteDir: string;
  survivingChrome: number | null;
  routes: PagesRouteResult[];
  errors: string[];
}

export function parseSmokePagesArgs(argv?: readonly string[]): ParsedSmokePagesArgs;
export function startStaticSiteServer(siteDir: string): Promise<StaticSiteServerHandle>;
export function checkPagesRouteDom(
  options?: CheckPagesRouteDomOptions,
  transport?: VisualCheckTransport,
): Promise<CheckPagesRouteDomResult>;
export function runPagesSmoke(
  options?: RunPagesSmokeOptions,
  deps?: RunPagesSmokeDeps,
): Promise<RunPagesSmokeResult>;
export function runCli(argv?: readonly string[], deps?: RunPagesSmokeDeps): Promise<number>;
