#!/usr/bin/env node
/**
 * @module scripts/goldfish-guard.mjs — Antigravity `PreToolUse` hook that denies a Goldfish session the files its contract forbids, and audits every decision.
 * @scope Owns `goldfishDecision`, the forbidden-path and git-inspection rules, and the `.agent/tmp/phase-<ID>-goldfish-audit.jsonl` log. Registered by `.agents/hooks.json`; active only while `.agent/tmp/goldfish-lock.json` exists.
 * @anti-scope Must never change file modes, never read a forbidden file itself, and never treat this as a hard lock: a shell can name a file in ways a pattern cannot see, so the audit log and `complete_goldfish` carry the guarantee.
 * @invariants
 * - WHEN no lock file exists, THE guard SHALL allow the call and write nothing.
 * - IF the lock file exists but cannot be read as JSON naming a phase, THEN THE guard SHALL deny the call.
 * - WHILE a lock is active, THE guard SHALL deny forbidden paths in any tool argument except the free text of `Prompt`, `Content` and `Message`, git history inspection, recursive reads of `docs/`, and any attempt to alter the lock, the audit log, the guard or `.agents/hooks.json`.
 * - WHILE a lock is active, THE guard SHALL allow the locked phase's own slice, Goldfish prompt, stage reports and report, and SHALL append every decision to that phase's audit log.
 * - WHILE a lock is active, THE guard SHALL confine search tools to `src/`, `tests/`, `scripts/`, `docs/adr/`, `docs/generated/` and `docs/KNOWN-INCONSISTENCIES.md`.
 * - WHILE a lock is active, THE guard SHALL let `read_file` open only the calling session's own spilled tool output under `.system_generated/steps/`; another session's output and every transcript stay denied.
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md
 * @see ../.agents/tools/repo-tools/src/core.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIT_ARGS_CHARS = 500;
const FREE_TEXT_ARGS = ['Prompt', 'Content', 'Message'];
const SPILLED_OUTPUT = /(?:^|\/)\.gemini\/antigravity(?:-cli)?\/brain\/([0-9a-f-]+)\/\.system_generated\/steps\/\d+\/output\.txt$/;

const FORBIDDEN_STEMS = [
  [/IMPLEMENTATION-?LADDER/i, 'the ladder'],
  [/ELEPHANT-LOG/i, 'the Elephant log'],
  [/WORKER-LOG/i, 'the Worker log'],
  [/elephant-contract/i, 'the Elephant Contract'],
  [/worker-contract/i, 'the Worker Contract'],
  [/elephant-pack/i, 'an elephant pack'],
  [/\.gemini\/antigravity(?:-cli)?\/brain/i, 'a conversation transcript'],
];

const TAMPER = /goldfish-lock|goldfish-audit|goldfish-guard|hooks\.json|\bchmod\b/;
const GIT_HISTORY = /\bgit\s+(?:[\w.=-]+\s+)*(?:show|cat-file|grep|archive|bundle|fast-export|ls-tree|rev-list)\b|\bgit\s+(?:[\w.=-]+\s+)*log\b[^|;&]*(?:\s-p\b|--patch|-u\b|--unified)/;
const RECURSIVE_DOCS = /\b(?:grep|rg|ag|ack|find|tar|cp|rsync|zip)\b[^|;&]*(?:^|\s|["'])(?:\.\/)?docs\/?(?:\*|\s|["']|$)/;
const SEARCH_TOOL = /grep|search|find_by/i;
const SEARCHABLE_ROOT = /^(?:src|tests|scripts|docs\/adr|docs\/generated|docs\/KNOWN-INCONSISTENCIES\.md)(?:\/|$)/;

const isOwnSpill = (name, value, conversationId) =>
  name === 'read_file' && Boolean(conversationId) && typeof value === 'string' && !value.split('/').includes('..') && SPILLED_OUTPUT.exec(value)?.[1] === conversationId;

/** Decides one tool call. `lock` is the parsed lock file. Returns `{ decision, reason?, rule? }`. */
export function goldfishDecision(toolCall, lock, root = REPO_ROOT, conversationId = null) {
  const name = String(toolCall?.name ?? '');
  const args = { ...(toolCall?.args ?? {}) };
  for (const key of FREE_TEXT_ARGS) delete args[key];
  if (isOwnSpill(name, args.Path, conversationId)) delete args.Path;
  const text = JSON.stringify(args);
  const deny = (rule, reason) => ({ decision: 'deny', rule, reason: `Goldfish lock on ${lock.phaseId}: ${reason}` });

  for (const [pattern, label] of FORBIDDEN_STEMS) {
    if (pattern.test(text)) return deny('forbidden-path', `${label} is outside this review.`);
  }
  if (TAMPER.test(text)) return deny('tamper', 'the review lock and its audit are off limits.');

  const id = lock.phaseId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const own = new RegExp(`^phase-${id}-(?:slice\\.md|goldfish-prompt\\.md|goldfish(?:-G[1-5]|-\\d+)?\\.md)$`);
  for (const [file] of text.matchAll(/phase-[\w.*?-]+?\.(?:md|json)/g)) {
    if (!own.test(file)) return deny('other-phase', `only ${lock.phaseId}'s own review files are in scope.`);
  }

  const command = typeof args.CommandLine === 'string' ? args.CommandLine : null;
  if (command !== null) {
    if (GIT_HISTORY.test(command)) return deny('git-history', 'git history can reveal forbidden files.');
    if (RECURSIVE_DOCS.test(command)) return deny('recursive-docs', 'recursive reads of docs/ reach forbidden files.');
  } else if (SEARCH_TOOL.test(name)) {
    const target = args.SearchPath ?? args.SearchDirectory ?? args.Path ?? args.DirectoryPath ?? '';
    const relative = path.relative(root, path.resolve(root, String(target))).split(path.sep).join('/');
    if (!SEARCHABLE_ROOT.test(relative)) return deny('search-root', 'search inside src/, tests/, scripts/, docs/adr/, docs/generated/ or docs/KNOWN-INCONSISTENCIES.md.');
  }
  return { decision: 'allow' };
}

/** Reads the lock. Returns null when none exists, or `{ invalid: true }` when one exists and is unusable. */
export function readLock(root = REPO_ROOT) {
  const file = path.join(root, '.agent', 'tmp', 'goldfish-lock.json');
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch (err) {
    return err.code === 'ENOENT' ? null : { invalid: true };
  }
  try {
    const lock = JSON.parse(raw);
    return typeof lock?.phaseId === 'string' && /^[A-Za-z0-9._-]+$/.test(lock.phaseId) ? lock : { invalid: true };
  } catch {
    return { invalid: true };
  }
}

function appendAudit(root, lock, input, verdict) {
  const entry = {
    ts: new Date().toISOString(),
    conversationId: input.conversationId ?? null,
    tool: input.toolCall?.name ?? null,
    args: JSON.stringify(input.toolCall?.args ?? {}).slice(0, AUDIT_ARGS_CHARS),
    decision: verdict.decision,
    rule: verdict.rule ?? null,
  };
  fs.appendFileSync(path.join(root, '.agent', 'tmp', `phase-${lock.phaseId}-goldfish-audit.jsonl`), `${JSON.stringify(entry)}\n`);
}

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  const lock = readLock();
  if (lock === null) {
    process.stdout.write(JSON.stringify({ decision: 'allow' }));
    return;
  }
  if (lock.invalid) {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: 'goldfish-lock.json is unreadable; run the restore_locks action.' }));
    return;
  }
  let input = {};
  try {
    input = JSON.parse(raw);
  } catch {
    process.stdout.write(JSON.stringify({ decision: 'deny', reason: 'Goldfish guard could not parse the tool call.' }));
    return;
  }
  const verdict = goldfishDecision(input.toolCall, lock, REPO_ROOT, input.conversationId);
  appendAudit(REPO_ROOT, lock, input, verdict);
  process.stdout.write(JSON.stringify(verdict.decision === 'deny' ? { decision: 'deny', reason: verdict.reason } : { decision: 'allow' }));
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) main();
