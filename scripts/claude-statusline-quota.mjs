#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/claude-statusline-quota.mjs — Passive Claude Code `statusLine` hook that syncs `rate_limits` into `.agent/tmp/model-registry.json` with zero extra API calls.
 * @scope Owns `parseStatuslineRateLimits`, `syncStatuslineQuota`, and `runStatusline`.
 * @anti-scope Must never emit stdout text, never exit non-zero on missing or malformed stdin, never overwrite sticky operator `low`/`exhausted` states before `resetsAt`, and never touch `~/.claude/.credentials.json` or make network requests.
 * @invariants
 * - WHEN stdin contains `rate_limits.five_hour` or `rate_limits.seven_day` with numeric `used_percentage`, THE hook SHALL compute `remainingPct = clamp(100 - used_percentage, 0, 100)` and epoch-second `resets_at` ISO timestamps and atomically update `quotaPools.claude_pro.{window5h,weekly}` plus `lastSyncedAt` in `.agent/tmp/model-registry.json`.
 * - WHEN updating a `claude_pro` window, THE hook SHALL preserve any sticky operator `low` or `exhausted` state via `applyClaudeQuotaWindow` until that window's `resetsAt` passes.
 * - IF stdin is empty, malformed JSON, missing `rate_limits`, or encounters a filesystem error, THEN THE hook SHALL leave `.agent/tmp/model-registry.json` intact, emit empty stdout, and exit `0`.
 * @see ../.claude/settings.json
 * @see ../.agents/tools/repo-tools/src/core.mjs
 */

import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { CONFIG, applyClaudeQuotaWindow, defaultRegistry } from '../.agents/tools/repo-tools/src/core.mjs';

const THIS_FILE = fileURLToPath(import.meta.url);
const REPO_ROOT = path.resolve(path.dirname(THIS_FILE), '..');

function parseResetsAt(raw) {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
    return new Date(raw * 1000).toISOString();
  }
  if (typeof raw === 'string' && raw.trim()) {
    const asNum = Number(raw);
    if (Number.isFinite(asNum) && asNum > 0) return new Date(asNum * 1000).toISOString();
    const parsed = Date.parse(raw);
    if (!Number.isNaN(parsed)) return new Date(parsed).toISOString();
  }
  return null;
}

function clampPct(pct) {
  return Number(Math.min(100, Math.max(0, Number(pct))).toFixed(4));
}

/**
 * Extracts normalized `window5h` / `weekly` updates from Claude Code statusLine `rate_limits`.
 */
export function parseStatuslineRateLimits(payload) {
  const limits = payload?.rate_limits;
  if (!limits || typeof limits !== 'object') return null;

  const parseWin = (win) => {
    if (!win || typeof win !== 'object') return null;
    if (typeof win.used_percentage !== 'number' || !Number.isFinite(win.used_percentage)) return null;
    return {
      remainingPct: clampPct(100 - win.used_percentage),
      resetsAt: parseResetsAt(win.resets_at),
      status: null,
    };
  };

  const window5h = parseWin(limits.five_hour);
  const weekly = parseWin(limits.seven_day);
  if (!window5h && !weekly) return null;
  return { window5h, weekly };
}

function readRegistrySafe(registryPath) {
  let stored = {};
  try {
    if (fs.existsSync(registryPath)) {
      const parsed = JSON.parse(fs.readFileSync(registryPath, 'utf8'));
      if (parsed && typeof parsed === 'object') stored = parsed;
    }
  } catch {
    stored = {};
  }
  const base = defaultRegistry();
  for (const [name, pool] of Object.entries(base.quotaPools)) {
    const storedPool = stored.quotaPools?.[name];
    for (const win of Object.keys(CONFIG.windows)) {
      pool[win] = { ...pool[win], ...storedPool?.[win] };
    }
    if (storedPool?.heliumWindow5h) pool.heliumWindow5h = { ...storedPool.heliumWindow5h };
    if (storedPool?.lastSyncedAt !== undefined) pool.lastSyncedAt = storedPool.lastSyncedAt;
  }
  return {
    ...base,
    ...stored,
    quotaPools: base.quotaPools,
    roleHostPreferences: { ...base.roleHostPreferences, ...stored.roleHostPreferences },
  };
}

function writeJsonAtomic(filePath, data) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const tmpFile = `${filePath}.tmp.${process.pid}.${randomUUID()}`;
  try {
    fs.writeFileSync(tmpFile, `${JSON.stringify(data, null, 2)}\n`, 'utf8');
    fs.renameSync(tmpFile, filePath);
  } catch (err) {
    fs.rmSync(tmpFile, { force: true });
    throw err;
  }
}

/**
 * Parses `payload` (object or JSON string) and atomically merges `rate_limits` into `.agent/tmp/model-registry.json`.
 */
export function syncStatuslineQuota(payload, { root = REPO_ROOT, now = Date.now() } = {}) {
  let parsed = payload;
  if (typeof payload === 'string') {
    const trimmed = payload.trim();
    if (!trimmed) return { updated: false };
    try {
      parsed = JSON.parse(trimmed);
    } catch {
      return { updated: false };
    }
  }
  const updates = parseStatuslineRateLimits(parsed);
  if (!updates) return { updated: false };

  const registryPath = path.join(root, CONFIG.modelRegistryPath);
  const registry = readRegistrySafe(registryPath);
  const pool = registry.quotaPools.claude_pro;
  if (updates.window5h) pool.window5h = applyClaudeQuotaWindow(pool.window5h, updates.window5h, now);
  if (updates.weekly) pool.weekly = applyClaudeQuotaWindow(pool.weekly, updates.weekly, now);
  pool.lastSyncedAt = new Date(now).toISOString();
  writeJsonAtomic(registryPath, registry);
  return { updated: true, registry };
}

/**
 * Safely processes raw statusLine stdin without ever throwing or emitting stdout.
 */
export function runStatusline(rawStdin, options = {}) {
  try {
    syncStatuslineQuota(rawStdin, options);
  } catch {
    // Always exit 0 with empty stdout on missing/malformed input or transient write errors.
  }
  return 0;
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === path.resolve(THIS_FILE);
if (isMain) {
  let raw = '';
  try {
    for await (const chunk of process.stdin) {
      raw += chunk;
    }
  } catch {
    raw = '';
  }
  process.exit(runStatusline(raw));
}
