#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/goldfish-guard.mjs — `PreToolUse` and `Stop` hook for Antigravity and Claude Code that denies a Goldfish session the files its contract forbids, audits every decision, and records Claude turn completion.
 * @scope Owns `goldfishDecision`, `expandSafeBraces`, `hookCall`, `readLock`, the forbidden-path and git-inspection rules, the `.agent/tmp/phase-<ID>-goldfish-audit.jsonl` log, and the `.agent/tmp/phase-<ID>-goldfish-done.json` Stop marker. Registered by `.agents/hooks.json` and `.claude/settings.json`; active only while a live `.agent/tmp/goldfish-lock.json` exists.
 * @anti-scope Must never change file modes, never read a forbidden file itself, and never treat this as a hard lock: a shell can name a file in ways a pattern cannot see, so the audit log and `complete_goldfish` carry the guarantee.
 * @invariants
 * - WHEN no lock file exists, or the lock's `expiresAt` has passed, THE guard SHALL allow the call and write nothing.
 * - IF the lock file exists but cannot be read as JSON naming a phase, or its `expiresAt` is not a date, THEN THE guard SHALL deny the call, except the `restore_locks` action that clears it.
 * - WHEN a Claude Code call arrives (`tool_name`, `tool_input`, `session_id`), THE guard SHALL enforce only if `session_id` equals the lock's `sessionId`, so the Elephant's session is neither denied nor audited, and SHALL answer through `hookSpecificOutput.permissionDecision`; an Antigravity call keeps `{ decision, reason }` and is skipped without auditing while a Claude `sessionId` is locked.
 * - WHEN a Claude Code `Stop` event arrives (`hook_event_name === 'Stop'`) for the locked `sessionId` and its `background_tasks` lists no `running` task, THE guard SHALL atomically write `.agent/tmp/phase-<ID>-goldfish-done.json` and exit `0` with empty stdout without appending to the audit log; a `Stop` while a stage subagent still runs SHALL write nothing.
 * - WHILE a Claude lock (`sessionId`) is active, THE guard SHALL allow an `Agent` call only from the coordinator (no `agent_type`), only with `subagent_type` among the lock's `stages` as `goldfish-g<k>`, and only with the keys `description`, `prompt`, `subagent_type`, `name` and `run_in_background`, so a `model` override, `isolation`, `resume`, `mode` or a nested spawn is denied.
 * - WHILE a Claude lock is active, THE guard SHALL key stage isolation on `agent_type`: `goldfish-g<k>` may write only `phase-<ID>-goldfish-G<k>.md` and may not name another stage's file, the joined report or `GOLDFISH-LOG.md`; the coordinator may write only `GOLDFISH-LOG.md`, may read only `COORDINATOR_READS` and the Goldfish prompt and slice, and may search only via `Grep` on `COORDINATOR_READS`; any other `agent_type` is denied.
 * - WHEN `EC_GOLDFISH_LOCK_ID` is set and differs from the lock's `sessionId`, THE guard SHALL deny the call without auditing it, so a Goldfish left over from an earlier dispatch cannot act under a newer lock.
 * - WHILE a lock is active, THE guard SHALL deny forbidden paths in any tool argument except free-text fields (`FREE_TEXT_ARGS`) and `Grep`/`grep_search` content search regex fields (`pattern`, `Query`, whose searched files remain independently confined by path/glob rules), git history inspection, recursive reads of `docs/`, Claude transcripts and memory, any attempt to alter the lock, the audit log, the done marker or the model registry, and any write or shell command naming `goldfish-guard`, `hooks.json` or `.claude/settings`.
 * - WHILE a lock is active, THE guard SHALL deny every `ladder_action` except `complete_goldfish`, and every `ladder_query` except `model_capabilities`, so a review cannot read another phase or approve its own quota.
 * - WHILE a lock is active, THE guard SHALL confine Claude Code and Antigravity writes (`WRITE_TOOL`) to the phase's own stage files and report, and `docs/logs/GOLDFISH-LOG.md`.
 * - IF the guard throws, THEN it SHALL deny while a lock is live and allow otherwise, and never exit non-zero, because Claude Code treats a non-zero exit other than 2 as allow.
 * - WHILE a lock is active, THE guard SHALL allow the locked phase's own slice (confining `goldfish-g2`, `goldfish-g3`, and `goldfish-g4` to `phase-<ID>-slice-cold.md` when `lock.coldSlice === true`, denying full `phase-<ID>-slice.md` with `rule: 'stage-scope'`), Goldfish prompt, stage reports and report, and SHALL append every decision to that phase's audit log.
 * - WHILE a lock is active, THE guard SHALL deny `.claude/worktrees` and `docs/audits/*-mutation-report.json` (on Read, Grep, Glob, and shell) and bare-root recursive-star globs, while stripping validated relative `!` exclusion branches before `FORBIDDEN_STEMS` checks and confining search tools — a Glob by its `path` and `pattern` together (including `docs/audits/<ID>*`, `docs/audits/<ID>-*`, and `docs/audits/*-mutants.json`), and a Grep by its `path` and safe `glob` together (bounded single-level brace expansion supporting safe relative `!` exclusion branches with at least one positive branch at root/`Glob`/`docs/audits`, or standalone relative `!` exclusions on `Grep` strictly inside a non-root searchable root) — to `src/`, `tests/`, `scripts/`, `bench/`, `lessons/`, `docs/adr/`, `docs/generated/`, `docs/AGENT-COMMANDS.md`, `docs/UI-UX-SPEC.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/CURRICULUM-GEOMETRIES.md`, `docs/ELEPHANT-LADDER-ARCHITECTURE.md`, `docs/architecture.md`, `docs/llms.txt`, `.github/workflows/`, `artifacts/long/`, `.agents/tools/`, `.agents/hooks.json`, `.claude/settings.json`, `AGENTS.md`, `README.md`, `index.html`, `.gitignore`, `.graphifyignore`, `docs/audits/*-mutants.json`, `package.json`, `tsconfig*.json` and `vitest*.config.ts`, plus `Grep`/`grep_search` on a stage's own phase review files and coordinator `Grep` on `COORDINATOR_READS`.
 * - WHILE a lock is active, THE guard SHALL let `read_file` open only the calling session's own spilled tool output under `.system_generated/steps/` and let Claude `Read` open only the calling session's own spilled tool output under `.claude/projects/<project>/<sessionId>/tool-results/`; another session's output, memory files, and every transcript stay denied.
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md
 * @see ../.agents/tools/repo-tools/src/core.mjs
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIT_ARGS_CHARS = 4096;
const FREE_TEXT_ARGS = ['Prompt', 'Content', 'Message', 'content', 'new_string', 'old_string', 'prompt', 'description'];
const SPILLED_OUTPUT = /(?:^|\/)\.gemini\/antigravity(?:-cli)?\/brain\/([0-9a-f-]+)\/\.system_generated\/steps\/\d+\/output\.txt$/;
const CLAUDE_SPILLED_OUTPUT = /(?:^|\/)\.claude\/projects\/[^/]+\/([A-Za-z0-9_-]+)\/tool-results\/[A-Za-z0-9._-]+\.(?:txt|json|out|log)$/;

const FORBIDDEN_STEMS = [
  [/IMPLEMENTATION-?LADDER/i, 'the ladder'],
  [/(?:^|[^A-Za-z0-9_-])docs(?:\/|\\\\)ladder(?=(?:\/|\\\\|["'\s,;:]|$))/i, 'the ladder'],
  [/ELEPHANT-LOG/i, 'the Elephant log'],
  [/WORKER-LOG/i, 'the Worker log'],
  [/elephant-contract/i, 'the Elephant Contract'],
  [/worker-contract/i, 'the Worker Contract'],
  [/(?<!scripts[\\/])elephant-pack|scripts[\\/]elephant-pack(?!\.ts(?:["'\s]|$))/i, 'an elephant pack'],
  [/\.gemini\/antigravity(?:-cli)?\/brain/i, 'a conversation transcript'],
  [/\.claude\/projects/i, 'a Claude transcript or memory'],
  [/\.claude(?:\/|\\\\)worktrees(?=(?:\/|\\\\|["'\s,;:}]|$))/i, 'a Claude worktree'],
  [/-mutation-report(?:\.json)?/i, 'a mutation report'],
];

const TAMPER_ALWAYS = /goldfish-lock|goldfish-audit|goldfish-done|model-registry/;
const TAMPER_WRITE = /goldfish-guard|hooks\.json|\.claude\/settings/;
const GIT_HISTORY = /\bgit\s+(?:[\w.=-]+\s+)*(?:show|cat-file|grep|archive|bundle|fast-export|ls-tree|rev-list)\b|\bgit\s+(?:[\w.=-]+\s+)*log\b[^|;&]*(?:\s-p\b|--patch|-u\b|--unified)/;
const RECURSIVE_DOCS = /\b(?:grep|rg|ag|ack|find|tar|cp|rsync|zip)\b[^|;&]*(?:^|\s|["'])(?:\.\/)?docs\/?(?:\*|\s|["']|$)/;
const SEARCH_TOOL = /grep|search|find_by|^glob$|^ls$/i;
const GREP_TOOL = /^(?:Grep|grep_search)$/i;
const WRITE_TOOL = /^(?:Write|Edit|MultiEdit|NotebookEdit|write_to_file|replace_file_content|multi_replace_file_content|write_file)$/;
const GOLDFISH_LOG = 'docs/logs/GOLDFISH-LOG.md';
const ALL_STAGES = ['G1', 'G2', 'G3', 'G4', 'G5'];
const AGENT_TOOL = /^(?:Agent|Task)$/;
const AGENT_KEYS = new Set(['description', 'prompt', 'subagent_type', 'name', 'run_in_background']);
const STAGE_AGENT = /^goldfish-g([1-5])$/;
const COORDINATOR_READS = new Set([GOLDFISH_LOG, 'docs/logs/README.md', 'AGENTS.md', '.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md']);
const ladderTool = (name, verb) => new RegExp(`ladder_${verb}$`).test(name);
const SEARCHABLE_ROOT = /^(?:src|tests|scripts|bench|lessons|docs\/adr|docs\/generated|docs\/AGENT-COMMANDS\.md|docs\/UI-UX-SPEC\.md|docs\/KNOWN-INCONSISTENCIES\.md|docs\/CURRICULUM-GEOMETRIES\.md|docs\/ELEPHANT-LADDER-ARCHITECTURE\.md|docs\/architecture\.md|docs\/llms\.txt|\.github\/workflows|artifacts\/long|\.agents\/tools)(?:\/|$)|^(?:AGENTS\.md|README\.md|index\.html|\.gitignore|\.graphifyignore|\.claude\/settings\.json|\.agents\/hooks\.json|docs\/audits\/[A-Za-z0-9._*-]+-mutants\.json|package\.json|tsconfig(?:\*|\.[A-Za-z0-9_*-]+)?\.json|vitest(?:\*|\.[A-Za-z0-9_*-]+)?\.config\.[cm]?ts)$/;
const SEARCH_ROOT_MESSAGE = 'search inside src/, tests/, scripts/, bench/, lessons/, docs/adr/, docs/generated/, docs/AGENT-COMMANDS.md, docs/UI-UX-SPEC.md, docs/KNOWN-INCONSISTENCIES.md, docs/CURRICULUM-GEOMETRIES.md, docs/ELEPHANT-LADDER-ARCHITECTURE.md, docs/architecture.md, docs/llms.txt, .github/workflows/, artifacts/long/, .agents/tools/, .agents/hooks.json, .claude/settings.json, AGENTS.md, README.md, index.html, .gitignore, .graphifyignore, docs/audits/*-mutants.json, package.json, tsconfig*.json or vitest*.config.ts.';

function isSafeRelativeNegation(pattern) {
  if (typeof pattern !== 'string' || pattern.length === 0) return false;
  if (/\s/.test(pattern) || pattern.includes('!') || pattern.includes('{') || pattern.includes('}') || pattern.includes(',')) return false;
  if (path.isAbsolute(pattern) || /^[A-Za-z]:[\\/]/.test(pattern)) return false;
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(pattern)) return false;
  return true;
}

/**
 * Parses a Glob/Grep glob string supporting bounded single-level braces and safe relative `!`
 * exclusion branches. Returns `{ positives, negatives }` or `null` when malformed/unsafe.
 */
function parseSafeGlob(glob, maxExpansions = 32) {
  if (typeof glob !== 'string' || glob.length === 0) return null;
  if (/\s/.test(glob) || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(glob)) return null;
  if (glob.startsWith('!')) {
    const rest = glob.slice(1);
    return isSafeRelativeNegation(rest) ? { positives: [], negatives: [rest] } : null;
  }
  if (path.isAbsolute(glob) || /^[A-Za-z]:[\\/]/.test(glob)) return null;
  const pieces = [];
  let buffer = '';
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === '!' || /\s/.test(ch) || ch === '}' || ch === ',') return null;
    if (ch === '{') {
      if (buffer) {
        pieces.push(buffer);
        buffer = '';
      }
      let inner = '';
      let j = i + 1;
      while (j < glob.length && glob[j] !== '}') {
        if (glob[j] === '{') return null;
        inner += glob[j];
        j += 1;
      }
      if (j >= glob.length || inner.length === 0) return null;
      const branches = inner.split(',');
      const atStart = pieces.length === 0;
      for (const branch of branches) {
        if (branch.length === 0 || /\s/.test(branch) || branch.includes('{') || branch.includes('}')) return null;
        if (branch.startsWith('!')) {
          if (!atStart || j + 1 < glob.length) return null;
          if (!isSafeRelativeNegation(branch.slice(1))) return null;
        } else if (branch.includes('!')) {
          return null;
        }
      }
      pieces.push(branches);
      i = j;
      continue;
    }
    buffer += ch;
  }
  if (buffer) pieces.push(buffer);
  let expanded = [''];
  for (const piece of pieces) {
    const options = Array.isArray(piece) ? piece : [piece];
    if (expanded.length * options.length > maxExpansions) return null;
    const next = [];
    for (const prefix of expanded) {
      for (const option of options) next.push(prefix + option);
    }
    expanded = next;
  }
  if (expanded.length === 0 || expanded.length > maxExpansions) return null;
  const positives = [];
  const negatives = [];
  for (const candidate of expanded) {
    if (candidate.startsWith('!')) {
      const rest = candidate.slice(1);
      if (!isSafeRelativeNegation(rest)) return null;
      negatives.push(rest);
    } else {
      if (candidate.includes('!') || path.isAbsolute(candidate) || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(candidate)) return null;
      positives.push(candidate);
    }
  }
  return { positives, negatives };
}

/**
 * Expands a bounded single-level brace glob, rejecting whitespace, `!`, `..` path segments,
 * top-level commas, nested or unbalanced braces, empty branches and over `maxExpansions` results.
 */
export function expandSafeBraces(glob, maxExpansions = 32) {
  if (typeof glob !== 'string' || glob.length === 0) return null;
  if (/\s/.test(glob) || glob.includes('!')) return null;
  if (/(?:^|[\\/])\.\.(?:[\\/]|$)/.test(glob)) return null;
  const pieces = [];
  let buffer = '';
  for (let i = 0; i < glob.length; i += 1) {
    const ch = glob[i];
    if (ch === '!') return null;
    if (/\s/.test(ch)) return null;
    if (ch === '}') return null;
    if (ch === ',') return null;
    if (ch === '{') {
      if (buffer) {
        pieces.push(buffer);
        buffer = '';
      }
      let inner = '';
      let j = i + 1;
      while (j < glob.length && glob[j] !== '}') {
        if (glob[j] === '{') return null;
        inner += glob[j];
        j += 1;
      }
      if (j >= glob.length || inner.length === 0) return null;
      const branches = inner.split(',');
      if (branches.some((branch) => branch.length === 0 || /\s/.test(branch) || branch.includes('!') || branch.includes('{') || branch.includes('}'))) return null;
      pieces.push(branches);
      i = j;
      continue;
    }
    buffer += ch;
  }
  if (buffer) pieces.push(buffer);
  let expanded = [''];
  for (const piece of pieces) {
    const options = Array.isArray(piece) ? piece : [piece];
    if (expanded.length * options.length > maxExpansions) return null;
    const next = [];
    for (const prefix of expanded) {
      for (const option of options) next.push(prefix + option);
    }
    expanded = next;
  }
  if (expanded.length === 0 || expanded.length > maxExpansions) return null;
  if (expanded.some((candidate) => /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(candidate))) return null;
  return expanded;
}

const isOwnSpill = (name, value, conversationId) => {
  if (!conversationId || typeof value !== 'string' || value.includes('\\') || value.split('/').includes('..')) return false;
  if (name === 'read_file') return SPILLED_OUTPUT.exec(value)?.[1] === conversationId;
  if (name === 'Read') return CLAUDE_SPILLED_OUTPUT.exec(value)?.[1] === conversationId;
  return false;
};

/** Decides one tool call. `lock` is the parsed lock file; `agentType` is a Claude subagent's `agent_type`, null for the coordinator. Returns `{ decision, reason?, rule? }`. */
export function goldfishDecision(toolCall, lock, root = REPO_ROOT, conversationId = null, agentType = null) {
  const name = String(toolCall?.name ?? '');
  const args = { ...(toolCall?.args ?? {}) };
  for (const key of FREE_TEXT_ARGS) delete args[key];
  // Content search regexes on Grep/grep_search never select files; path/glob/Includes stay guarded below.
  if (GREP_TOOL.test(name)) {
    delete args.pattern;
    delete args.Query;
  }
  const ownAntigravitySpill = name === 'read_file' && isOwnSpill(name, args.Path, conversationId);
  const ownClaudeSpill = name === 'Read' && isOwnSpill(name, args.file_path, conversationId);
  if (ownAntigravitySpill) delete args.Path;
  if (ownClaudeSpill) delete args.file_path;

  const isGlobTool = /^glob$/i.test(name);
  const isGrepTool = GREP_TOOL.test(name);
  const rawGlobString = isGlobTool ? args.pattern : isGrepTool ? args.glob : undefined;
  const parsedGlob = (isGlobTool || isGrepTool) && typeof rawGlobString === 'string' ? parseSafeGlob(rawGlobString) : null;
  // Strip validated relative `!` exclusion branches from the args copy before FORBIDDEN_STEMS checks,
  // so `{src/**,!**/.claude/worktrees/**,!**/node_modules/**}` passes while positive forbidden paths stay denied.
  const argsForStems = { ...args };
  if (parsedGlob && parsedGlob.negatives.length > 0) {
    if (isGlobTool) argsForStems.pattern = parsedGlob.positives.join(' ');
    else if (isGrepTool) argsForStems.glob = parsedGlob.positives.join(' ');
  }
  const text = JSON.stringify(argsForStems);
  const deny = (rule, reason) => ({ decision: 'deny', rule, reason: `Goldfish lock on ${lock.phaseId}: ${reason}` });

  const command = typeof (args.CommandLine ?? args.command) === 'string' ? (args.CommandLine ?? args.command) : null;
  for (const [pattern, label] of FORBIDDEN_STEMS) {
    if (pattern.test(text)) return deny('forbidden-path', `${label} is outside this review.`);
  }
  if (TAMPER_ALWAYS.test(text)) return deny('tamper', 'the review lock and its audit are off limits.');
  if ((WRITE_TOOL.test(name) || command !== null) && (TAMPER_WRITE.test(text) || (command !== null && /\bchmod\b/.test(command)))) {
    return deny('tamper', 'the review lock and its audit are off limits.');
  }
  if (ladderTool(name, 'action') && args.action !== 'complete_goldfish') return deny('ladder-state', 'a review changes no ladder state.');
  if (ladderTool(name, 'query') && args.query !== 'model_capabilities') return deny('ladder-state', 'a review reads no ladder state.');

  // A Claude lock carries the coordinator's `sessionId`; its stages are subagents in that session, told apart by `agent_type`.
  const claudeLock = Boolean(lock.sessionId);
  const stageMatch = claudeLock && typeof agentType === 'string' ? STAGE_AGENT.exec(agentType) : null;
  if (claudeLock && typeof agentType === 'string' && !stageMatch) return deny('stage-scope', `${agentType} is not a Goldfish stage.`);
  const stage = stageMatch ? `G${stageMatch[1]}` : null;
  const coordinator = claudeLock && stage === null;

  if (claudeLock && AGENT_TOOL.test(name)) {
    if (stage) return deny('agent-spawn', 'a stage starts no subagents.');
    const raw = toolCall?.args ?? {};
    const extra = Object.keys(raw).filter((key) => !AGENT_KEYS.has(key));
    if (extra.length > 0) return deny('agent-spawn', `an Agent call takes only description, prompt, subagent_type, name and run_in_background; resend it without ${extra.join(', ')}.`);
    const allowed = (Array.isArray(lock.stages) ? lock.stages : ALL_STAGES).map((s) => `goldfish-${String(s).toLowerCase()}`);
    if (!allowed.includes(raw.subagent_type)) return deny('agent-spawn', `subagent_type must be one of ${allowed.join(', ')}.`);
    return { decision: 'allow' };
  }

  const id = lock.phaseId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const coldStageOnly = Boolean(lock.coldSlice) && (stage === 'G2' || stage === 'G3' || stage === 'G4');
  const sliceToken = coldStageOnly ? 'slice-cold\\.md' : 'slice(?:-cold)?\\.md';
  const ownReports = stage ? `goldfish-${stage}\\.md` : coordinator ? null : 'goldfish(?:-G[1-5]|-\\d+)?\\.md';
  const own = new RegExp(`^phase-${id}-(?:${sliceToken}|goldfish-prompt\\.md${ownReports ? `|${ownReports}` : ''})$`);
  for (const [file] of text.matchAll(/phase-[\w.*?-]+?\.(?:md|json)/g)) {
    if (own.test(file)) continue;
    if (coldStageOnly && file === `phase-${lock.phaseId}-slice.md`) {
      return deny('stage-scope', `${stage} must read .agent/tmp/phase-${lock.phaseId}-slice-cold.md rather than the full slice.`);
    }
    if (claudeLock && new RegExp(`^phase-${id}-goldfish`).test(file)) return deny('stage-scope', `${stage ?? 'the coordinator'} may not open another stage's file; rely on each stage's returned line.`);
    return deny('other-phase', `only ${lock.phaseId}'s own review files are in scope.`);
  }
  if (stage && /GOLDFISH-LOG/i.test(text)) return deny('stage-scope', `the coordinator writes ${GOLDFISH_LOG}; a stage returns its friction line instead.`);

  const relativeTo = (target) => path.relative(root, path.resolve(root, String(target))).split(path.sep).join('/');
  if (WRITE_TOOL.test(name)) {
    const target = relativeTo(args.file_path ?? args.notebook_path ?? args.TargetFile ?? args.Path ?? '');
    const stageFiles = new RegExp(`^\\.agent/tmp/phase-${id}-goldfish(?:-G[1-5]|-\\d+)?\\.md$`);
    if (stage && target !== `.agent/tmp/phase-${lock.phaseId}-goldfish-${stage}.md`) return deny('write-scope', `${stage} writes only .agent/tmp/phase-${lock.phaseId}-goldfish-${stage}.md.`);
    if (coordinator && target !== GOLDFISH_LOG) return deny('write-scope', `the coordinator writes only ${GOLDFISH_LOG}.`);
    if (!claudeLock && target !== GOLDFISH_LOG && !stageFiles.test(target)) return deny('write-scope', `write only ${lock.phaseId}'s stage files and ${GOLDFISH_LOG}.`);
  }
  const searchTarget = () => relativeTo(args.SearchPath ?? args.SearchDirectory ?? args.Path ?? args.DirectoryPath ?? args.path ?? '');
  if (coordinator) {
    if (SEARCH_TOOL.test(name)) {
      if (GREP_TOOL.test(name) && COORDINATOR_READS.has(searchTarget())) return { decision: 'allow' };
      return deny('coordinator-scope', 'the coordinator starts the stages and searches only COORDINATOR_READS.');
    }
    if (name === 'Read' && !ownClaudeSpill) {
      const target = relativeTo(args.file_path ?? '');
      const ownInput = new RegExp(`^\\.agent/tmp/phase-${id}-(?:slice(?:-cold)?|goldfish-prompt)\\.md$`);
      if (!COORDINATOR_READS.has(target) && !ownInput.test(target)) return deny('coordinator-scope', 'the coordinator reads only its prompt, the slice, AGENTS.md, the Goldfish Contract and the log files; the stages read the code.');
    }
  }

  if (command !== null) {
    if (GIT_HISTORY.test(command)) return deny('git-history', 'git history can reveal forbidden files.');
    if (RECURSIVE_DOCS.test(command)) return deny('recursive-docs', 'recursive reads of docs/ reach forbidden files.');
  } else if (SEARCH_TOOL.test(name)) {
    const target = args.SearchPath ?? args.SearchDirectory ?? args.Path ?? args.DirectoryPath ?? args.path ?? '';
    // A Glob's `pattern` is a path under `path`, and a Grep's `glob` narrows a repo-root or `docs/audits` `path`; a Grep's `pattern` is a regex and never widens scope.
    const baseScope = relativeTo(target);
    const isRootScope = baseScope === '' || baseScope === '.';
    const trimAuditsPrefix = (p) => (baseScope === 'docs/audits' && !path.isAbsolute(p) ? p.replace(/^(?:\.\/)?docs\/audits\//, '') : p);
    const ownAuditGlob = new RegExp(`^docs/audits/${id}(?:[-*][A-Za-z0-9._*-]*|\\*)?$`);
    const normalizeScope = (candidate) => {
      const rawScope = relativeTo(path.join(baseScope || '.', trimAuditsPrefix(candidate)));
      if (/-mutation-report/i.test(rawScope)) return rawScope;
      if (/^docs\/audits\/(?:\*\*\/)?(?:[A-Za-z0-9._*-]+|\{[A-Za-z0-9._*-]+(?:,[A-Za-z0-9._*-]+)*\})-mutants\.json$/.test(rawScope)) {
        return 'docs/audits/*-mutants.json';
      }
      if (isGlobTool && ownAuditGlob.test(rawScope)) {
        return 'docs/audits/*-mutants.json';
      }
      return rawScope;
    };
    const ownReviewFile = new RegExp(`^\\.agent/tmp/phase-${id}-(?:${sliceToken}|goldfish-prompt\\.md${ownReports ? `|${ownReports}` : ''})$`);
    const scopeAllowed = (scope) => (GREP_TOOL.test(name) && ownReviewFile.test(scope)) || SEARCHABLE_ROOT.test(scope);
    const globString = rawGlobString;
    if ((isGlobTool || isGrepTool) && typeof globString === 'string') {
      if (parsedGlob === null) {
        return deny('search-root', 'search globs must be relative, without whitespace, top-level commas, .. traversal, or malformed braces/negations.');
      }
      const { positives, negatives } = parsedGlob;
      if (isRootScope && positives.some((p) => p === '**' || p.startsWith('**/'))) {
        return deny('search-root', 'bare-root **/ patterns are disallowed; scope searches inside a searchable root.');
      }
      if (isGlobTool || isRootScope || baseScope === 'docs/audits') {
        if (positives.length === 0) {
          return deny('search-root', SEARCH_ROOT_MESSAGE);
        }
        if (!positives.every((candidate) => scopeAllowed(normalizeScope(candidate)))) {
          return deny('search-root', SEARCH_ROOT_MESSAGE);
        }
        return { decision: 'allow' };
      }
      if (positives.length === 0 && negatives.length > 0) {
        if (!scopeAllowed(normalizeScope(''))) return deny('search-root', SEARCH_ROOT_MESSAGE);
        return { decision: 'allow' };
      }
    }
    if (!scopeAllowed(normalizeScope(''))) return deny('search-root', SEARCH_ROOT_MESSAGE);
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
    if (typeof lock?.phaseId !== 'string' || !/^[A-Za-z0-9._-]+$/.test(lock.phaseId)) return { invalid: true };
    if (lock.expiresAt === undefined) return lock;
    const expiresMs = new Date(lock.expiresAt).getTime();
    if (Number.isNaN(expiresMs)) return { invalid: true };
    return Date.now() > expiresMs ? null : lock;
  } catch {
    return { invalid: true };
  }
}

/** Normalizes one hook payload from either host. */
export function hookCall(input) {
  if (typeof input?.tool_name === 'string') {
    return { host: 'claude', toolCall: { name: input.tool_name, args: input.tool_input ?? {} }, conversationId: input.session_id ?? null, agentId: input.agent_id ?? null, agentType: input.agent_type ?? null };
  }
  return { host: 'antigravity', toolCall: input?.toolCall, conversationId: input?.conversationId ?? null };
}

/** Writes the verdict in the calling host's format. `host` is null when the payload could not be parsed, so a denial carries both formats. */
function reply(host, decision, reason) {
  const antigravity = decision === 'deny' ? { decision, reason } : { decision };
  const claude = decision === 'deny' ? { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason } } : {};
  process.stdout.write(JSON.stringify(host === 'claude' ? claude : host === 'antigravity' ? antigravity : { ...antigravity, ...claude }));
}

function appendAudit(root, lock, call, verdict) {
  const entry = {
    ts: new Date().toISOString(),
    conversationId: call.conversationId,
    ...(call.agentType ? { agentId: call.agentId ?? null, agentType: call.agentType } : {}),
    tool: call.toolCall?.name ?? null,
    args: JSON.stringify(call.toolCall?.args ?? {}).slice(0, AUDIT_ARGS_CHARS),
    decision: verdict.decision,
    rule: verdict.rule ?? null,
  };
  fs.appendFileSync(path.join(root, '.agent', 'tmp', `phase-${lock.phaseId}-goldfish-audit.jsonl`), `${JSON.stringify(entry)}\n`);
}

async function main() {
  let raw = '';
  for await (const chunk of process.stdin) raw += chunk;
  let parsed = null;
  try {
    parsed = JSON.parse(raw);
  } catch {
    parsed = null;
  }
  if (parsed?.hook_event_name === 'Stop') {
    const lock = readLock();
    // A Claude subagent runs in the background: the coordinator's turn can stop while a stage is still writing.
    const stageRunning = Array.isArray(parsed.background_tasks) && parsed.background_tasks.some((task) => task?.status === 'running');
    if (lock && !lock.invalid && lock.sessionId && parsed.session_id === lock.sessionId && !stageRunning) {
      const doneFile = path.join(REPO_ROOT, '.agent', 'tmp', `phase-${lock.phaseId}-goldfish-done.json`);
      const tmpFile = `${doneFile}.tmp.${process.pid}`;
      fs.mkdirSync(path.dirname(doneFile), { recursive: true });
      fs.writeFileSync(tmpFile, `${JSON.stringify({ phaseId: lock.phaseId, sessionId: lock.sessionId, stoppedAt: new Date().toISOString() }, null, 2)}\n`);
      fs.renameSync(tmpFile, doneFile);
    }
    return;
  }
  const call = parsed !== null ? hookCall(parsed) : null;
  const host = call?.host ?? null;
  const lock = readLock();
  if (lock === null) {
    reply(host ?? 'antigravity', 'allow');
    return;
  }
  if (lock.invalid) {
    const restoring = ladderTool(String(call?.toolCall?.name ?? ''), 'action') && call?.toolCall?.args?.action === 'restore_locks';
    reply(host, restoring ? 'allow' : 'deny', 'goldfish-lock.json is unreadable; run the restore_locks action.');
    return;
  }
  if (call === null) {
    reply(null, 'deny', 'Goldfish guard could not parse the tool call.');
    return;
  }
  const token = process.env.EC_GOLDFISH_LOCK_ID;
  if (token && token !== lock.sessionId) {
    reply(host, 'deny', 'This Goldfish belongs to an earlier dispatch; its lock is gone.');
    return;
  }
  if (lock.sessionId ? host !== 'claude' || call.conversationId !== lock.sessionId : host === 'claude') {
    reply(host, 'allow');
    return;
  }
  const verdict = goldfishDecision(call.toolCall, lock, REPO_ROOT, call.conversationId, call.agentType ?? null);
  appendAudit(REPO_ROOT, lock, call, verdict);
  reply(host, verdict.decision, verdict.reason);
}

const isMain = process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch(() => {
    let live = true;
    try {
      live = readLock() !== null;
    } catch {
      live = true;
    }
    reply(null, live ? 'deny' : 'allow', 'Goldfish guard internal error.');
  });
}
