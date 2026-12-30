// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module .agents/tools/repo-tools/src/core.mjs — Logic of the `repo-tools` MCP server: ladder queries, Goldfish and Worker handoffs to the Antigravity Desktop Hub, Claude Code and `dsh`, the model router, the dispatch ledger and the pluggable Gate-6 graph-provider gate.
 * @scope Owns `createRepoTools`, `CONFIG`, `HOSTS`, `GRAPH_PROVIDERS`, `SQLITE_MAGIC_BYTES`, `validateSqliteFile`, `resolveGraphProvider`, `evaluateGraphGate`, the model matcher (`demandFromText`, `scoreModel`, `rankModels`), the quota gate (`evaluatePoolQuota`, `evaluateQuotaApprovalGate`, `recordDispatchBurn`), `parseGoldfishReport`, `resolveGoldfishStages`, `changedSnippetLines`, `verifyLadderFirewall`, `verifyWorkerIntegrity`, `isDshWebArgv`, `detectRunningDshWeb`, `requireAllowlisted`, `redactSecret`, `quotaFromUserStatus`, `quotaFromClaudeHeaders`, `applyClaudeQuotaWindow`, `MODEL_ALLOWLIST`, its CLI, and the state files `.agent/tmp/goldfish-lock.json`, `phase-<ID>-goldfish-gate.json`, `phase-<ID>-goldfish-resolution.json`, `agy-usage-ledger.json` and `model-registry.json`. Ladder state changes go through `scripts/ladder.ts`; `complete_worker` also reads `debt-gate` (`debtGate`) so `OPEN` §3 rows block closeout. The graph provider is resolved from `EC_GRAPH_PROVIDER`, then `.agent/tmp/model-registry.json` `graphProvider`, then `CONFIG.graphProvider`, across the four `codegraph+graphify`, `codegraph-only`, `codebase-memory-mcp` and `none` modes.
 * @anti-scope Must never import the MCP SDK, hold a TypeScript program in memory, change file modes, or bypass the `CLAUDECODE` firewall in `scripts/graph-semantic.mjs`: semantic refreshes run inside an Antigravity conversation. Must never expose a `graphProvider` writer through the MCP tools or spawn a child without `GRAPHIFY_NO_AUTO_REFRESH=1`.
 * @invariants
 * - THE repo tools SHALL read the Hub's `csrfToken` only into a child environment or request header, and SHALL redact it from every value they return or log.
 * - WHEN a caller names `model`, or a dispatch reaches the Hub, THE repo tools SHALL accept only `MODEL_ALLOWLIST`, so `agentapi` never receives a `claude-*` or `deepseek-*` id. A Claude or DeepSeek (`dsh`) model is reached only through the matcher or `approvedModel`.
 * - WHEN either quota window of the selected model's pool is `low` or `exhausted` and no `confirmQuotaDecision` or `approvedModel` was given, THE repo tools SHALL return `QUOTA_APPROVAL_REQUIRED` before writing a lock, starting a host or deducting quota.
 * - WHEN a model marks `promptOnly: true` (for models such as `gemini-pro-orchestrator*` without static Hub `agentapi` support), THE repo tools SHALL return `mode: 'prompt_only'` without calling `startConversation` or deducting launch burn; and SHALL reject models whose `roleSuitability[role] <= 0` from being dispatched for that role.
 * - WHEN a dispatch actually launches, THE repo tools SHALL deduct its estimated burn once per `dispatchId`; a prompt handed to the operator deducts nothing, and a window's reset clock starts at its first deduction.
 * - WHEN the Hub reports quota, THE repo tools SHALL isolate frontier models (`Carbon`, `Neon`, `Argon`, `Orchestrator`) for `antigravity_ultra.window5h` and record live `Helium` quota in `antigravity_ultra.heliumWindow5h` (using the lowest allowlisted reading only when no frontier model appears); `claude_pro.{window5h,weekly}` SHALL sync from Claude Code `statusLine` (`scripts/claude-statusline-quota.mjs`) and cold-start Anthropic Messages `anthropic-ratelimit-unified-{5h,7d}-*` headers when `lastSyncedAt` is missing, `> 15` min old, or older than the latest Claude dispatch, never mutating `~/.claude/.credentials.json`, keeping an operator's `low` or `exhausted` until `resetsAt` passes, while `antigravity_ultra.weekly` stays operator input plus estimates.
 * - WHEN a Goldfish runs on Claude, THE repo tools SHALL start it in a detached `tmux` PTY with `--remote-control` (unless `remoteControl: false` or `EC_GOLDFISH_REMOTE_CONTROL=0`), `--setting-sources project,local`, `--no-chrome`, `--permission-mode acceptEdits`, `--effort <coordinator>` (default `'low'` on Opus, `'medium'` otherwise), its own `--session-id` and stage list recorded in the lock (with `coldSlice: true` when `phase-<ID>-slice-cold.md` exists), `--tools` limited to `Read,Grep,Glob,Write,Edit,Agent`, `--agents` defining one `goldfish-g<k>` subagent per stage (`G1`/`G5` reading `phase-<ID>-slice.md`, `G2`–`G4` reading `phase-<ID>-slice-cold.md`) with `Read,Grep,Glob,Write`, inherited model and per-stage `effort` (hard-capped at `'high'` for `/opus/i` models so Opus never runs at `'xhigh'` or `'max'`, and capped to `supportedEfforts` otherwise), a coordinator prompt that only starts the stages and logs friction, `EC_GOLDFISH_LOCK_ID`, no MCP servers, no auto-memory, `DISABLE_AUTOUPDATER=1` and `CONFIG.goldfishTimeoutSeconds`; `complete_goldfish` SHALL wait for `.agent/tmp/phase-<ID>-goldfish-done.json` while the `tmux` session is live as well as all required stage files and the `GOLDFISH-LOG.md` entry, capture plain-text scrollback via `tmux capture-pane` and kill the `tmux` session on completion or failure, and turn a quota failure into `QUOTA_APPROVAL_REQUIRED` and clear the lock without switching models by itself.
 * - WHEN a Claude Goldfish starts with Remote Control, `dispatch_goldfish` SHALL poll its pane for up to `CONFIG.remoteUrlTimeoutMs` and return the `https://claude.ai/code/` link as `remoteUrl` and `operatorLink`, also storing it in the lock and `activeDispatches.goldfish`; a missed link SHALL be `null` and SHALL NOT fail the dispatch.
 * - WHEN `complete_goldfish` finds the Claude Goldfish transcripts, THE repo tools SHALL record coordinator, per-stage and total token usage in the gate file and the total on the dispatch's ledger entry, and SHALL NOT change `estBurn`.
 * - WHEN a failed Claude Goldfish log shows only a per-minute rate limit (`429`, `rate limit`, `too many requests`), THE repo tools SHALL treat it as an ordinary failure and leave both plan windows unmarked; only a usage-limit message marks a window `exhausted`.
 * - WHEN the Elephant and Goldfish share a model family, `resolve_goldfish` SHALL require operator approval with `reason: 'homo-model-elephant-goldfish'`.
 * - WHEN a Worker ran on Claude or `dsh` under the `codegraph+graphify` provider and the graph is not `finalized`, `complete_worker` SHALL start one Antigravity finalizer, report `pendingGraphFinalizer`, and keep the phase files until the gate passes.
 * - WHEN `complete_worker` reaches Gate 6, THE repo tools SHALL evaluate the resolved graph provider (`EC_GRAPH_PROVIDER` > registry `graphProvider` > `CONFIG.graphProvider`) through `evaluateGraphGate`, fail closed on an unknown or empty provider, require a valid 16-byte SQLite header for SQLite-backed providers, and start a finalizer only for `codegraph+graphify` when unfinalized.
 * - WHEN `ladder_action` or `update_model_capabilities` receives a `graphProvider` property, THE repo tools SHALL throw before writing `model-registry.json`, so MCP callers cannot self-downgrade the graph gate.
 * - WHEN `defaultRunLadder`, `autoExport`, `buildShareBundle` or `dispatch_worker` spawns a child or builds the `dsh` launch command, THE repo tools SHALL enforce `GRAPHIFY_NO_AUTO_REFRESH=1` in its environment.
 * - WHEN a Worker runs on `dsh`, `dispatch_worker` SHALL refresh `.agent/tmp/phase-<ID>-handoff.md`, write the self-contained prompt to `.agent/tmp/phase-<ID>-worker-prompt.txt`, record `mode`, `baseHead`, `profile`, `handoffPath`, `promptPath` and `logPath` on `activeDispatches.worker`, automatically downgrade `desktop` to `prompt_only` (`autoDowngradedToPromptOnly: true`) without spawning or deducting burn when `detectRunningDshWeb` / `isDshWebRunning` finds a live `dsh web` process, and otherwise launch the detached `ec-worker-<ID>` `tmux` session with `NODE_OPTIONS="--max-old-space-size=8192"` and `PATH` prepending `path.dirname(process.execPath)` and `~/.local/bin` running `dsh --profile <profile> --permission-mode danger-full-access - < <promptPath> 2>&1 | tee /tmp/ec-worker-<ID>.log`; `switch_role` SHALL reject `elephant` and `goldfish` on `dsh`.
 * - WHEN `complete_worker` inspects a Worker dispatch with `baseHead`, THE repo tools SHALL check `docs/ladder/` (status, untracked `-uall`, `--name-status --no-renames`, and per-file unified diff) against `baseHead` (reading `baseHead`'s `INDEX.md` and active phase file via `git show`, failing closed if absent) and fail closed with `ladderFirewallViolations` on any untracked/added/deleted/renamed file, non-allowlisted edit, or edit outside `INDEX.md` status-cell transitions, active phase status/note changes, or direct downstream `BLOCKED -> READY` promotions and appended `[Handoff Note]` entries.
 * - WHEN the Hub is unreachable or `mode` is `prompt_only`, THE repo tools SHALL return the exact prompt or command for the operator instead of failing.
 * - THE repo tools SHALL refuse `dispatch_worker` unless `complete_goldfish` recorded an audit with no breach and counts that match the report, every Blocker and Major is resolved, any REJECT, DEFER, denied call or missing mutant snippet carries operator approval, and `git status --porcelain -- src/` is empty (except when resuming an `IN_PROGRESS` or `BLOCKED` phase at `W2_IMPL_IN_PROGRESS`).
 * - IF the audit log is missing or holds a denial or breach, a finding has no recognised severity, the declared counts disagree with the parsed findings or are absent, or a mutant's `originalSnippet` is not quoted verbatim, THEN `complete_goldfish` SHALL fail closed.
 * - WHEN `complete_goldfish` finds an Evidence citation whose file is missing, whose line is past the file's end, or whose quoted code (splitting on `...` or `…`, optionally stripping wrapping straight or curly quotes) is not at that line (including empty `""` quotes), THE repo tools SHALL list it in `unverifiedCitations`, and the Worker SHALL need operator approval, as for a missing mutant snippet.
 * - WHEN stage files `phase-<ID>-goldfish-G<n>.md` exist, THE repo tools SHALL join them byte for byte into the report, so no model rewrites a stage's evidence.
 * - WHEN `resolve_goldfish` records findings, THE repo tools SHALL append one consolidated ladder note carrying every REJECT reason, plus one note per DEFER, skip appending any resolution note that already exists, and keep the per-finding table in `phase-<ID>-goldfish-resolution.json`.
 * - WHEN `resolve_goldfish` records a DEFER that names `targetPhase` or `deferTo`, THE repo tools SHALL append its note to that phase, and SHALL refuse a phase the ladder does not hold before writing any note.
 * - WHEN `complete_worker` passes and the ladder marks the phase `DONE`, THE repo tools SHALL delete that phase's `.agent/tmp/` files, so finished phases cannot reach a later review.
 * - WHEN `dispatch_goldfish` starts a review, or `complete_worker` deletes a finished phase's files, THE repo tools SHALL also delete every other phase's `phase-<ID>-*` files, except a phase with a live Goldfish lock, a phase `IN_PROGRESS`, or an unfinished phase holding a gate file.
 * - WHEN `complete_goldfish` or `resolve_goldfish` finishes and `scripts/export-audit-artifacts.mjs` exists, THE repo tools SHALL run it for that phase, and `resolve_goldfish` SHALL regenerate the slice first, so the reviewer's files carry the resolved spec; an export failure SHALL be reported and SHALL NOT change the gate.
 * - WHEN `complete_worker` runs, THE repo tools SHALL record a `debt-ledger` gate whose `ok` is true only when `debt-gate <ID>` returns parsed `{ open, failures }` with both arrays empty, so `OPEN` §3 rows owned by `<ID>` block closeout.
 * - WHEN `complete_worker` passes and `package.json` defines `scripts['build:single']`, THE repo tools SHALL invoke `node scripts/build-singlefile.mjs --phase <ID>` best-effort and return `shareBundle` path and size metadata without altering the gate verdict.
 * - WHEN `detectWorkerCheckpoint` checks whether Worker implementation commits exist for `<ID>`, THE repo tools SHALL ignore workflow-metadata-only commits (whose changed files stay strictly within `docs/ladder/**`, `docs/ROADMAP.md`, `docs/logs/**`, `docs/generated/**`, `docs/audits/*-mutants.json`, `graphify-out/**`, `README.md`, or `.claudeignore`) in both `${baseHead}..HEAD` (evaluating strictly after `baseHead` without falling through to pre-`baseHead` commits) and the no-`baseHead` fallback branch, while retaining the legacy pre-dispatch `/^docs\(/i` `docs/**` exemption only when `baseHead === null`.
 * - WHEN `complete_worker` inspects a Worker dispatch with `baseHead` (recorded across all three `dsh`, `claude`, and `antigravity` hosts), THE repo tools SHALL also run `verifyWorkerIntegrity` (`integrity-firewall`) failing closed on any `docs/audits/*-mutants.json` edit/add/delete, any non-spec-cited protected harness edit on non-`TOOLS-*` phases, or any added/untracked `tests/` (outside `tests/scripts/**`) reference to mutation-harness or `docs/ladder/` internals, while surfacing advisory `integrityLogWarnings` and structured `promotedPhases`.
 * @see ../../../../scripts/ladder.ts
 * @see ../../../../scripts/goldfish-guard.mjs
 * @see ../../../../scripts/mutation-precheck.mjs
 * @see ../../../plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { goldfishDecision, readLock } from '../../../../scripts/goldfish-guard.mjs';

export const HOSTS = ['antigravity', 'claude', 'dsh'];

export const MODEL_ALLOWLIST = [
  'gemini-4-carbon-high',
  'gemini-4-carbon-medium',
  'gemini-4-carbon-low',
  'gemini-4-neon-xhigh',
  'gemini-4-neon-high',
  'gemini-4-neon-medium',
  'gemini-4-neon-low',
  'gemini-4-argon-high',
  'gemini-4-argon-medium',
  'gemini-4-argon-low',
  'gemini-helium-xhigh',
  'gemini-helium-high',
  'gemini-helium-medium',
  'gemini-helium-low',
  'gemini-pro-orchestrator',
  'gemini-pro-orchestrator-neon',
  'gemini-pro-orchestrator-argon',
  'gemini-3.8-flash-high',
  'gemini-3.8-flash-medium',
  'gemini-3.8-flash-low',
];
const FRONTIER_AGY_MODELS = new Set([
  'gemini-4-carbon-high',
  'gemini-4-carbon-medium',
  'gemini-4-carbon-low',
  'gemini-4-neon-xhigh',
  'gemini-4-neon-high',
  'gemini-4-neon-medium',
  'gemini-4-neon-low',
  'gemini-4-argon-high',
  'gemini-4-argon-medium',
  'gemini-4-argon-low',
  'gemini-pro-orchestrator',
  'gemini-pro-orchestrator-neon',
  'gemini-pro-orchestrator-argon',
]);
const HELIUM_AGY_MODELS = new Set([
  'gemini-helium-xhigh',
  'gemini-helium-high',
  'gemini-helium-medium',
  'gemini-helium-low',
]);
const CLAUDE_EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'];
const PHYSICS_GOLDFISH_EFFORTS = { G1: 'high', G2: 'xhigh', G3: 'max', G4: 'max', G5: 'high' };
const STANDARD_GOLDFISH_EFFORTS = { G1: 'high', G2: 'xhigh', G3: 'high', G4: 'xhigh', G5: 'high' };
const OPUS_PHYSICS_GOLDFISH_EFFORTS = { G1: 'medium', G2: 'high', G3: 'high', G4: 'high', G5: 'medium' };
const OPUS_STANDARD_GOLDFISH_EFFORTS = { G1: 'medium', G2: 'high', G3: 'medium', G4: 'high', G5: 'medium' };
const HUB_LABEL_BY_ID = Object.fromEntries(
  MODEL_ALLOWLIST.map((id) => {
    if (id === 'gemini-pro-orchestrator') return [id, 'orchestrator (carbon)'];
    if (id === 'gemini-pro-orchestrator-neon') return [id, 'orchestrator (neon)'];
    if (id === 'gemini-pro-orchestrator-argon') return [id, 'orchestrator (argon)'];
    return [id, id.replace(/^gemini-/, 'gemini ').replace(/-(xhigh|high|medium|low)$/, ' ($1)').replace(/-/g, ' ').toLowerCase()];
  }),
);
const SEMANTIC_COMMAND = 'npm run graph:semantic';
const LS_RPC = 'exa.language_server_pb.LanguageServerService';
const CONVERSATION_POLL_MS = 3000;
const POLL_STEP_MS = 200;
const AGENTAPI_TIMEOUT_MS = 60_000;
const LADDER_TIMEOUT_MS = 180_000;
const PRECHECK_TIMEOUT_MS = 900_000;
const EXPORT_TIMEOUT_MS = 180_000;
const ID_PATTERN = /^[A-Za-z0-9._-]+$/;
const MTIME_SLACK_MS = 100;
const STAGES = ['G1', 'G2', 'G3', 'G4', 'G5'];
const FINDING_LINE = /^(?:#{2,4} |[-*] \*\*)(G[1-5]-\d+)\b(.*)$/gm;
const DECLARED_COUNTS = /(\d+)\s*(?:🔴\s*)?Blockers?\b[^\n]*?(\d+)\s*(?:🟡\s*)?Majors?\b[^\n]*?(\d+)\s*(?:🟢\s*)?Nits?\b/g;
const EVIDENCE_CITATION = /(?<![\w./@-])((?:[\w./@-]+\.[A-Za-z][A-Za-z0-9]*|\.[A-Za-z][A-Za-z0-9._-]*)):(\d+)(?:-(\d+))?((?:, ?\d+)*)`?(?:\s+—\s+(?:["'“‘]?`([^`]+)`["'”’]?|("[^"\n]*"|'[^'\n]*'|“[^”\n]*”|‘[^’\n]*’)))?/g;
const CITATION_SLACK_LINES = 2;
const CITATION_QUOTE_CHARS = 80;
const AUDITED_PATH_ARG = /"(Path|TargetFile|SearchPath|SearchDirectory|DirectoryPath|CommandLine|file_path|path|command)":"((?:[^"\\]|\\.)*)/g;
/** A spent plan window. A bare `429`, `rate limit` or `too many requests` is a per-minute burst from parallel stages, not exhaustion. */
const QUOTA_ERROR = /usage limit|limit reached|out of (?:extra )?usage|(?:5-hour|weekly) limit/i;
const BURST_LIMIT = /\b429\b|too many requests|rate.?limit|overloaded/i;
const GOLDFISH_TOOLS = 'Read,Grep,Glob,Write,Edit,Agent';
const GOLDFISH_STAGE_TOOLS = ['Read', 'Grep', 'Glob', 'Write'];
const STAGE_TITLES = { G1: 'Comprehension', G2: 'Code fit', G3: 'Physics & invariants', G4: 'Readiness', G5: 'Decomposition' };
const SEARCH_ROOTS = 'src/, tests/, scripts/, bench/, lessons/, docs/adr/, docs/generated/, docs/AGENT-COMMANDS.md, docs/UI-UX-SPEC.md, docs/KNOWN-INCONSISTENCIES.md, docs/CURRICULUM-GEOMETRIES.md, docs/ELEPHANT-LADDER-ARCHITECTURE.md, docs/architecture.md, docs/llms.txt, .github/workflows/, artifacts/long/, .agents/tools/, .agents/hooks.json, .claude/settings.json, AGENTS.md, README.md, index.html, .gitignore, .graphifyignore, docs/audits/*-mutants.json, package.json, tsconfig*.json or vitest*.config.ts';
const CLAUDE_QUOTA_TTL_MS = 15 * 60_000;
const CLAUDE_PROBE_URL = 'https://api.anthropic.com/v1/messages';
const CLAUDE_PROBE_MODEL = 'claude-haiku-4-5-20251001';
const CLAUDE_OAUTH_EXPIRY_LEEWAY_MS = 60_000;
const REMOTE_URL = /https:\/\/claude\.ai\/code\/[^\s"'<>]+/;
const ANSI_ESCAPE = /\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b\][^\x07]*(?:\x07|\x1b\\)/g;
const ELEPHANT_CONTRACT = '.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const readJson = (file) => {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const isAlive = (pid) => {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return err.code === 'EPERM';
  }
};

export function redactSecret(value, secret) {
  return secret ? String(value ?? '').split(secret).join('<redacted>') : String(value ?? '');
}

export const GRAPH_PROVIDERS = Object.freeze(['codegraph+graphify', 'codegraph-only', 'codebase-memory-mcp', 'none']);
export const SQLITE_MAGIC_BYTES = Buffer.from('SQLite format 3\0', 'ascii');

export const CONFIG = {
  modelRegistryPath: '.agent/tmp/model-registry.json',
  dshWorkerProfile: 'ec-worker',
  goldfishTimeoutSeconds: 3600,
  /** How long `dispatch_goldfish` polls the Claude pane for the Remote Control link. A miss returns `remoteUrl: null` and never fails the dispatch. */
  remoteUrlPollMs: 400,
  remoteUrlTimeoutMs: 8000,
  goldfishLockTtlMs: 90 * 60_000,
  graphProvider: 'codegraph+graphify',
  codegraphDbRelPath: '.codegraph/codegraph.db',
  codebaseMemoryDbRelPath: '.codebase-memory/graph.db',
  graphFinalizerModel: 'gemini-helium-low',
  windows: { window5h: { burnKey: 'window5hPct', durationMs: 5 * 3_600_000 }, weekly: { burnKey: 'weeklyPct', durationMs: 7 * 86_400_000 } },
  capabilityKeys: ['physicsMath', 'adversarialAudit', 'codebaseBreadth', 'toolEndurance', 'speed'],
  /** `claude-sonnet-5-6` / `claude-opus-5-6` Goldfish burns carry initial `5-5` priors calibrated from PHYS-1A (125k out / 8.1M cacheRead, 5 stages) and TOOLS-5 (55k out / 4.85M cacheRead, 3 stages) with High/Max subagent thinking effort until recalibrated on live 5.6 runs; other rows are estimates. */
  modelCapabilities: {
    'gemini-4-carbon-high': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 3,
      roleSuitability: { elephant: 0.99, goldfish: 0.96, worker: 0.99 },
      estBurn: { elephant: { window5hPct: 3.6, weeklyPct: 0.95 }, goldfish: { window5hPct: 1.2, weeklyPct: 0.35 }, worker: { window5hPct: 4.8, weeklyPct: 1.2 } },
      capabilities: { physicsMath: 0.99, adversarialAudit: 0.96, codebaseBreadth: 0.98, toolEndurance: 0.97, speed: 0.62 },
      semanticTags: ['adversarial-g1-g5', 'physics-invariants', 'stencil-conservation', 'boundary-conditions', 'wgsl', 'webgpu', 'electrostatics', 'pic-solver', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'drift-audit', 'gpu-evaluators', 'simstate'],
    },
    'gemini-4-carbon-medium': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.9, goldfish: 0.88, worker: 0.9 },
      estBurn: { elephant: { window5hPct: 2.4, weeklyPct: 0.65 }, goldfish: { window5hPct: 0.8, weeklyPct: 0.22 }, worker: { window5hPct: 3.2, weeklyPct: 0.8 } },
      capabilities: { physicsMath: 0.92, adversarialAudit: 0.88, codebaseBreadth: 0.93, toolEndurance: 0.92, speed: 0.78 },
      semanticTags: ['wgsl', 'webgpu', 'electrostatics', 'code-fit', 'typescript-types', 'simstate'],
    },
    'gemini-4-carbon-low': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.72, goldfish: 0.76, worker: 0.82 },
      estBurn: { elephant: { window5hPct: 1.6, weeklyPct: 0.42 }, goldfish: { window5hPct: 0.55, weeklyPct: 0.15 }, worker: { window5hPct: 2.1, weeklyPct: 0.52 } },
      capabilities: { physicsMath: 0.8, adversarialAudit: 0.76, codebaseBreadth: 0.86, toolEndurance: 0.9, speed: 0.9 },
      semanticTags: ['typescript-types', 'code-fit', 'stage-tests'],
    },
    'gemini-4-neon-xhigh': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 3,
      roleSuitability: { elephant: 0.99, goldfish: 0.92, worker: 0.99 },
      estBurn: { elephant: { window5hPct: 2.75, weeklyPct: 0.72 }, goldfish: { window5hPct: 0.95, weeklyPct: 0.26 }, worker: { window5hPct: 3.65, weeklyPct: 0.92 } },
      capabilities: { physicsMath: 0.89, adversarialAudit: 0.9, codebaseBreadth: 0.98, toolEndurance: 0.98, speed: 0.79 },
      semanticTags: ['adversarial-g1-g5', 'wgsl', 'webgpu', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'drift-audit', 'gpu-evaluators', 'simstate', 'ui-state', 'session-controller', 'typescript-types', 'test-oracle-audit', 'mutant-sufficiency', 'stage-tests', 'ci-chore'],
    },
    'gemini-4-neon-high': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 3,
      roleSuitability: { elephant: 0.99, goldfish: 0.9, worker: 1.0 },
      estBurn: { elephant: { window5hPct: 2.45, weeklyPct: 0.65 }, goldfish: { window5hPct: 0.82, weeklyPct: 0.22 }, worker: { window5hPct: 3.25, weeklyPct: 0.82 } },
      capabilities: { physicsMath: 0.86, adversarialAudit: 0.88, codebaseBreadth: 0.98, toolEndurance: 0.98, speed: 0.88 },
      semanticTags: ['wgsl', 'webgpu', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'drift-audit', 'simstate', 'ui-state', 'session-controller', 'typescript-types', 'test-oracle-audit', 'mutant-sufficiency', 'stage-tests', 'css-layout', 'ci-chore', 'graph-semantic'],
    },
    'gemini-4-neon-medium': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.88, goldfish: 0.83, worker: 0.92 },
      estBurn: { elephant: { window5hPct: 1.65, weeklyPct: 0.44 }, goldfish: { window5hPct: 0.6, weeklyPct: 0.16 }, worker: { window5hPct: 2.2, weeklyPct: 0.55 } },
      capabilities: { physicsMath: 0.82, adversarialAudit: 0.81, codebaseBreadth: 0.93, toolEndurance: 0.95, speed: 0.92 },
      semanticTags: ['webgpu', 'multi-file-refactor', 'ui-state', 'session-controller', 'typescript-types', 'stage-tests'],
    },
    'gemini-4-neon-low': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.7, goldfish: 0.75, worker: 0.82 },
      estBurn: { elephant: { window5hPct: 1.1, weeklyPct: 0.28 }, goldfish: { window5hPct: 0.45, weeklyPct: 0.11 }, worker: { window5hPct: 1.45, weeklyPct: 0.36 } },
      capabilities: { physicsMath: 0.72, adversarialAudit: 0.72, codebaseBreadth: 0.85, toolEndurance: 0.91, speed: 0.96 },
      semanticTags: ['typescript-types', 'stage-tests'],
    },
    'gemini-4-argon-high': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 3,
      roleSuitability: { elephant: 0.98, goldfish: 0.88, worker: 1.0 },
      estBurn: { elephant: { window5hPct: 3.0, weeklyPct: 0.8 }, goldfish: { window5hPct: 1.0, weeklyPct: 0.3 }, worker: { window5hPct: 4.0, weeklyPct: 1.0 } },
      capabilities: { physicsMath: 0.88, adversarialAudit: 0.88, codebaseBreadth: 0.98, toolEndurance: 0.98, speed: 0.78 },
      semanticTags: ['wgsl', 'webgpu', 'electrostatics', 'pic-solver', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'drift-audit', 'gpu-evaluators', 'simstate'],
    },
    'gemini-4-argon-medium': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.86, goldfish: 0.82, worker: 0.91 },
      estBurn: { elephant: { window5hPct: 2.0, weeklyPct: 0.52 }, goldfish: { window5hPct: 0.7, weeklyPct: 0.18 }, worker: { window5hPct: 2.7, weeklyPct: 0.68 } },
      capabilities: { physicsMath: 0.86, adversarialAudit: 0.8, codebaseBreadth: 0.92, toolEndurance: 0.94, speed: 0.85 },
      semanticTags: ['webgpu', 'multi-file-refactor', 'typescript-types', 'stage-tests'],
    },
    'gemini-4-argon-low': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.68, goldfish: 0.74, worker: 0.8 },
      estBurn: { elephant: { window5hPct: 1.3, weeklyPct: 0.34 }, goldfish: { window5hPct: 0.5, weeklyPct: 0.12 }, worker: { window5hPct: 1.8, weeklyPct: 0.45 } },
      capabilities: { physicsMath: 0.74, adversarialAudit: 0.72, codebaseBreadth: 0.84, toolEndurance: 0.9, speed: 0.93 },
      semanticTags: ['typescript-types', 'tooling-scripts', 'stage-tests'],
    },
    'gemini-pro-orchestrator': {
      label: 'Orchestrator (Carbon)',
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 2, promptOnly: true,
      roleSuitability: { elephant: 0.92, goldfish: 0.0, worker: 0.97 },
      estBurn: { elephant: { window5hPct: 2.74, weeklyPct: 0.72 }, goldfish: { window5hPct: 1.0, weeklyPct: 0.3 }, worker: { window5hPct: 3.65, weeklyPct: 0.91 } },
      capabilities: { physicsMath: 0.97, adversarialAudit: 0.0, codebaseBreadth: 0.98, toolEndurance: 0.97, speed: 0.74 },
      semanticTags: ['wgsl', 'webgpu', 'electrostatics', 'pic-solver', 'multi-file-refactor', 'mutation-harness', 'gpu-evaluators', 'simstate', 'stage-tests'],
    },
    'gemini-pro-orchestrator-neon': {
      label: 'Orchestrator (Neon)',
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 2, promptOnly: true,
      roleSuitability: { elephant: 0.91, goldfish: 0.0, worker: 0.98 },
      estBurn: { elephant: { window5hPct: 1.98, weeklyPct: 0.52 }, goldfish: { window5hPct: 0.8, weeklyPct: 0.22 }, worker: { window5hPct: 2.65, weeklyPct: 0.66 } },
      capabilities: { physicsMath: 0.91, adversarialAudit: 0.0, codebaseBreadth: 0.98, toolEndurance: 0.98, speed: 0.9 },
      semanticTags: ['webgpu', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'ui-state', 'session-controller', 'typescript-types', 'stage-tests'],
    },
    'gemini-pro-orchestrator-argon': {
      label: 'Orchestrator (Argon)',
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', tierRank: 2, promptOnly: true,
      roleSuitability: { elephant: 0.9, goldfish: 0.0, worker: 0.98 },
      estBurn: { elephant: { window5hPct: 2.28, weeklyPct: 0.61 }, goldfish: { window5hPct: 0.9, weeklyPct: 0.25 }, worker: { window5hPct: 3.04, weeklyPct: 0.76 } },
      capabilities: { physicsMath: 0.93, adversarialAudit: 0.0, codebaseBreadth: 0.98, toolEndurance: 0.98, speed: 0.89 },
      semanticTags: ['webgpu', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'ui-state', 'session-controller', 'typescript-types', 'stage-tests'],
    },
    'gemini-helium-xhigh': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', quotaSubpool: 'helium', tierRank: 2,
      roleSuitability: { elephant: 0.84, goldfish: 0.88, worker: 0.94 },
      estBurn: { elephant: { window5hPct: 1.4, weeklyPct: 0.35 }, goldfish: { window5hPct: 0.65, weeklyPct: 0.16 }, worker: { window5hPct: 1.8, weeklyPct: 0.45 } },
      capabilities: { physicsMath: 0.86, adversarialAudit: 0.86, codebaseBreadth: 0.9, toolEndurance: 0.92, speed: 0.84 },
      semanticTags: ['adversarial-g1-g5', 'code-fit', 'typescript-types', 'ui-state', 'session-controller', 'tooling-scripts', 'vitest-port', 'stage-tests', 'ears-headers'],
    },
    'gemini-helium-high': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', quotaSubpool: 'helium', tierRank: 2,
      roleSuitability: { elephant: 0.8, goldfish: 0.85, worker: 0.96 },
      estBurn: { elephant: { window5hPct: 1.1, weeklyPct: 0.28 }, goldfish: { window5hPct: 0.5, weeklyPct: 0.12 }, worker: { window5hPct: 1.4, weeklyPct: 0.35 } },
      capabilities: { physicsMath: 0.8, adversarialAudit: 0.83, codebaseBreadth: 0.89, toolEndurance: 0.92, speed: 0.95 },
      semanticTags: ['tooling-scripts', 'ci-chore', 'docs-sweep', 'ears-headers', 'vitest-port', 'typescript-types', 'ui-state', 'session-controller', 'stage-tests'],
    },
    'gemini-helium-medium': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', quotaSubpool: 'helium', tierRank: 1,
      roleSuitability: { elephant: 0.68, goldfish: 0.8, worker: 0.88 },
      estBurn: { elephant: { window5hPct: 0.75, weeklyPct: 0.18 }, goldfish: { window5hPct: 0.45, weeklyPct: 0.1 }, worker: { window5hPct: 0.95, weeklyPct: 0.24 } },
      capabilities: { physicsMath: 0.72, adversarialAudit: 0.75, codebaseBreadth: 0.84, toolEndurance: 0.92, speed: 0.98 },
      semanticTags: ['tooling-scripts', 'ci-chore', 'docs-sweep', 'ears-headers', 'vitest-port', 'graph-semantic'],
    },
    'gemini-helium-low': {
      host: 'antigravity', family: 'argon', quotaPool: 'antigravity_ultra', quotaSubpool: 'helium', tierRank: 1,
      roleSuitability: { elephant: 0.55, goldfish: 0.74, worker: 0.8 },
      estBurn: { elephant: { window5hPct: 0.5, weeklyPct: 0.12 }, goldfish: { window5hPct: 0.42, weeklyPct: 0.08 }, worker: { window5hPct: 0.65, weeklyPct: 0.16 } },
      capabilities: { physicsMath: 0.62, adversarialAudit: 0.68, codebaseBreadth: 0.8, toolEndurance: 0.92, speed: 0.98 },
      semanticTags: ['docs-sweep', 'ears-headers', 'ci-chore', 'graph-semantic', 'tooling-scripts'],
    },
    'claude-fable-5-2': {
      host: 'claude', family: 'claude', quotaPool: 'claude_pro', tierRank: 3, cliModel: 'claude-fable-5-2[1m]',
      supportedEfforts: ['low', 'medium', 'high', 'xhigh', 'max'],
      roleSuitability: { elephant: 0.98, goldfish: 1.0, worker: 0.75 },
      estBurn: { elephant: { window5hPct: 75.0, weeklyPct: 15.0 }, goldfish: { window5hPct: 26.0, weeklyPct: 5.5 }, worker: { window5hPct: 85.0, weeklyPct: 18.0 } },
      capabilities: { physicsMath: 0.99, adversarialAudit: 0.99, codebaseBreadth: 0.92, toolEndurance: 0.6, speed: 0.55 },
      semanticTags: ['adversarial-g1-g5', 'physics-invariants', 'stencil-conservation', 'tautology-detection', 'macro-dag', 'adr-synthesis', 'wgsl', 'electrostatics', 'boundary-conditions'],
    },
    'claude-opus-5-6': {
      host: 'claude', family: 'claude', quotaPool: 'claude_pro', tierRank: 2,
      supportedEfforts: ['low', 'medium', 'high'],
      roleSuitability: { elephant: 0.96, goldfish: 1.0, worker: 0.72 },
      estBurn: { elephant: { window5hPct: 60.0, weeklyPct: 12.0 }, goldfish: { window5hPct: 15.0, weeklyPct: 3.0 }, worker: { window5hPct: 70.0, weeklyPct: 15.0 } },
      capabilities: { physicsMath: 0.98, adversarialAudit: 0.99, codebaseBreadth: 0.85, toolEndurance: 0.55, speed: 0.6 },
      semanticTags: ['adversarial-g1-g5', 'physics-invariants', 'stencil-conservation', 'tautology-detection', 'macro-dag', 'adr-synthesis', 'wgsl', 'electrostatics', 'boundary-conditions'],
    },
    'claude-sonnet-5-6': {
      host: 'claude', family: 'claude', quotaPool: 'claude_pro', tierRank: 1,
      supportedEfforts: ['low', 'medium', 'high', 'xhigh', 'max'],
      roleSuitability: { elephant: 0.88, goldfish: 0.96, worker: 0.8 },
      estBurn: { elephant: { window5hPct: 28.0, weeklyPct: 5.5 }, goldfish: { window5hPct: 8.5, weeklyPct: 1.8 }, worker: { window5hPct: 35.0, weeklyPct: 7.0 } },
      capabilities: { physicsMath: 0.84, adversarialAudit: 0.93, codebaseBreadth: 0.84, toolEndurance: 0.7, speed: 0.88 },
      semanticTags: ['adversarial-g1-g5', 'code-fit-verification', 'typescript-types', 'ui-state', 'simstate', 'session-controller', 'test-oracle-audit', 'mutant-sufficiency', 'stage-tests'],
    },
    'gemini-3.8-flash-high': {
      host: 'antigravity', family: 'flash', quotaPool: 'antigravity_ultra', tierRank: 1,
      roleSuitability: { elephant: 0.72, goldfish: 0.82, worker: 0.9 },
      estBurn: { elephant: { window5hPct: 1.5, weeklyPct: 0.4 }, goldfish: { window5hPct: 0.5, weeklyPct: 0.1 }, worker: { window5hPct: 2.0, weeklyPct: 0.5 } },
      capabilities: { physicsMath: 0.76, adversarialAudit: 0.78, codebaseBreadth: 0.85, toolEndurance: 0.92, speed: 0.92 },
      semanticTags: ['typescript-refactor', 'ui-components', 'vitest-port', 'tooling-scripts', 'fast-worker', 'mechanical-g2', 'stage-tests'],
    },
    'gemini-3.8-flash-medium': {
      host: 'antigravity', family: 'flash', quotaPool: 'antigravity_ultra', tierRank: 0,
      roleSuitability: { elephant: 0.5, goldfish: 0.78, worker: 0.75 },
      estBurn: { elephant: { window5hPct: 0.8, weeklyPct: 0.2 }, goldfish: { window5hPct: 0.3, weeklyPct: 0.05 }, worker: { window5hPct: 1.0, weeklyPct: 0.2 } },
      capabilities: { physicsMath: 0.55, adversarialAudit: 0.65, codebaseBreadth: 0.75, toolEndurance: 0.9, speed: 0.99 },
      semanticTags: ['docs-sweep', 'ears-headers', 'css-layout', 'g1-g5-lightweight', 'ci-chore', 'graph-semantic'],
    },
    'gemini-3.8-flash-low': {
      host: 'antigravity', family: 'flash', quotaPool: 'antigravity_ultra', tierRank: 0,
      roleSuitability: { elephant: 0.4, goldfish: 0.7, worker: 0.68 },
      estBurn: { elephant: { window5hPct: 0.5, weeklyPct: 0.12 }, goldfish: { window5hPct: 0.2, weeklyPct: 0.04 }, worker: { window5hPct: 0.6, weeklyPct: 0.15 } },
      capabilities: { physicsMath: 0.48, adversarialAudit: 0.58, codebaseBreadth: 0.7, toolEndurance: 0.88, speed: 0.99 },
      semanticTags: ['docs-sweep', 'ears-headers', 'ci-chore'],
    },
    'deepseek-flash': {
      label: 'DeepSeek 4.1 Flash',
      host: 'dsh', family: 'deepseek', quotaPool: 'deepseek_api', tierRank: 2, reasoningEffort: 'max',
      roleSuitability: { elephant: 0.0, goldfish: 0.0, worker: 0.92 },
      estBurn: { elephant: { window5hPct: 0.0, weeklyPct: 0.0 }, goldfish: { window5hPct: 0.0, weeklyPct: 0.0 }, worker: { window5hPct: 1.0, weeklyPct: 0.25 } },
      capabilities: { physicsMath: 0.88, adversarialAudit: 0.78, codebaseBreadth: 0.92, toolEndurance: 0.95, speed: 0.94 },
      semanticTags: ['wgsl', 'webgpu', 'electrostatics', 'pic-solver', 'multi-file-refactor', 'code-fit', 'mutation-harness', 'gpu-evaluators', 'simstate', 'typescript-types', 'stage-tests', 'tooling-scripts', 'vitest-port', 'ears-headers'],
    },
  },
  quotaPools: {
    claude_pro: { window5h: { remainingPct: 100, state: 'normal', lowThresholdPct: 25, resetsAt: null }, weekly: { remainingPct: 100, state: 'normal', lowThresholdPct: 20, resetsAt: null } },
    antigravity_ultra: { window5h: { remainingPct: 100, state: 'normal', lowThresholdPct: 15, resetsAt: null }, weekly: { remainingPct: 100, state: 'normal', lowThresholdPct: 15, resetsAt: null } },
    deepseek_api: { window5h: { remainingPct: 100, state: 'normal', lowThresholdPct: 10, resetsAt: null }, weekly: { remainingPct: 100, state: 'normal', lowThresholdPct: 10, resetsAt: null } },
  },
  roleHostPreferences: { elephant: 'claude', goldfish: 'antigravity', worker: 'antigravity' },
  hostElephants: { claude: 'claude-opus-5-6', antigravity: 'gemini-4-carbon-high' },
  /** Text that makes a phase physics work. Test file names and the embedded Worker Contract must not match. */
  physicsWork: /\.wgsl\b|src\/webgpu\/stages\/|\b(?:Poisson|Mehrstellen|Boris)\b|\bFermi pressure\b|\bconservation (?:law|formula|budget)/,
  specEnd: /^(?:## Open Checkpoints|\* \*\*Missing Information)/m,
  review: { skipsG3G4: /\bG3\b[^.\n]*\bG4\b[^.\n]*\bskip|\bskip[^.\n]*\bG3\b[^.\n]*\bG4\b/i },
  demandProfiles: {
    physics: { physicsMath: 0.92, speed: 0.5 },
    session: { physicsMath: 0.65, speed: 0.8 },
    light: { physicsMath: 0.3, speed: 0.95 },
    standard: { physicsMath: 0.7, speed: 0.65 },
  },
  roleDemand: {
    elephant: { adversarialAudit: 0.8, codebaseBreadth: 0.85, toolEndurance: 0.5 },
    goldfish: { adversarialAudit: 0.85, codebaseBreadth: 0.7, toolEndurance: 0.6 },
    worker: { adversarialAudit: 0.5, codebaseBreadth: 0.8, toolEndurance: 0.85 },
  },
  roleWeights: {
    elephant: { physicsMath: 0.3, adversarialAudit: 0.25, codebaseBreadth: 0.25, toolEndurance: 0.1, speed: 0.1 },
    goldfish: { physicsMath: 0.3, adversarialAudit: 0.35, codebaseBreadth: 0.15, toolEndurance: 0.1, speed: 0.1 },
    worker: { physicsMath: 0.25, adversarialAudit: 0.1, codebaseBreadth: 0.25, toolEndurance: 0.3, speed: 0.1 },
  },
  demandTags: [
    ['wgsl', /\.wgsl\b|\bWGSL\b/], ['webgpu', /src\/webgpu|WebGPU/], ['electrostatics', /Poisson|electrostat|\bphi\b/i], ['pic-solver', /\bPIC\b|particle-in-cell|\bdeposit/i],
    ['multi-file-refactor', /decoupl|migrat|refactor/i], ['code-fit', /code-fit/i], ['mutation-harness', /mutants\.json|mutation:/], ['drift-audit', /drift audit/i], ['gpu-evaluators', /evaluators\.ts/],
    ['simstate', /SimState/], ['physics-invariants', /conservation|Gauss|invariant/i], ['stencil-conservation', /stencil|Mehrstellen/], ['boundary-conditions', /Dirichlet|boundary/i],
    ['ui-state', /src\/ui\//], ['session-controller', /sessionController/], ['typescript-types', /\btyped?\b|\btsc\b/], ['test-oracle-audit', /oracle|acceptance/i], ['mutant-sufficiency', /Mutation Regression|mutant/i],
    ['stage-tests', /tests\/(?:gpu|ui)\//], ['adversarial-g1-g5', /Goldfish/], ['tooling-scripts', /\bscripts\b/], ['vitest-port', /vitest/i], ['docs-sweep', /\bdocs\//], ['ears-headers', /@invariants/], ['css-layout', /\bCSS\b/], ['ci-chore', /\bCI\b/], ['graph-semantic', /graph:semantic/],
  ],
};

/** Validates a regular file's size and 16-byte SQLite magic header, returning a fail-closed diagnostic. */
export function validateSqliteFile(filePath, label = filePath) {
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    return { ok: false, sizeBytes: 0, detail: `${label}: missing` };
  }
  if (!stat.isFile()) return { ok: false, sizeBytes: 0, detail: `${label}: not a regular file` };
  if (stat.size < 16) return { ok: false, sizeBytes: stat.size, detail: `${label}: invalid size (${stat.size} B < 16 B)` };
  let header;
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      header = Buffer.alloc(16);
      fs.readSync(fd, header, 0, 16, 0);
    } finally {
      fs.closeSync(fd);
    }
  } catch {
    return { ok: false, sizeBytes: stat.size, detail: `${label}: unreadable` };
  }
  if (!header.equals(SQLITE_MAGIC_BYTES)) return { ok: false, sizeBytes: stat.size, detail: `${label}: invalid SQLite header` };
  return { ok: true, sizeBytes: stat.size, detail: `${label} (${stat.size} B)` };
}

/** Resolves the graph provider from `EC_GRAPH_PROVIDER`, then the registry, then `CONFIG`, without falling through on an empty env override. */
export function resolveGraphProvider({ env, registry, config = CONFIG } = {}) {
  if (env?.EC_GRAPH_PROVIDER !== undefined && env?.EC_GRAPH_PROVIDER !== null) return String(env.EC_GRAPH_PROVIDER).trim();
  if (registry?.graphProvider !== undefined && registry?.graphProvider !== null) return String(registry.graphProvider).trim();
  return String(config?.graphProvider ?? 'codegraph+graphify').trim();
}

/** Resolves a provider database path relative to the repository root, refusing any path that escapes it. */
function resolveRepoDb(root, overrideVal, fallbackRel) {
  const rel = typeof overrideVal === 'string' && overrideVal.trim() !== '' ? overrideVal.trim() : fallbackRel;
  const abs = path.resolve(root, rel);
  const relToRoot = path.relative(root, abs);
  if (relToRoot === '' || relToRoot.startsWith('..') || path.isAbsolute(relToRoot)) {
    return { ok: false, rel, abs, detail: `${rel}: path escapes repository root` };
  }
  return { ok: true, rel, abs, detail: rel };
}

/** Evaluates Gate 6 for the resolved graph provider, preserving the graphify status detail and finalizer fallback semantics. */
export function evaluateGraphGate({ root, env, registry, config = CONFIG, codebaseMemoryProbe = null } = {}) {
  const provider = resolveGraphProvider({ env, registry, config });
  if (!GRAPH_PROVIDERS.includes(provider)) {
    return { ok: false, provider, detail: `unknown graphProvider: ${JSON.stringify(provider)} (expected one of: ${GRAPH_PROVIDERS.join(', ')})`, needsFinalizer: false };
  }
  if (provider === 'codegraph+graphify') {
    const parsed = readJson(path.join(root, 'graphify-out', '.graphify_update_status.json'));
    const state = parsed?.state ?? null;
    const ok = state === 'finalized';
    return { ok, provider, detail: `state: ${state}`, needsFinalizer: !ok };
  }
  if (provider === 'codegraph-only') {
    const db = resolveRepoDb(root, env?.EC_CODEGRAPH_DB_PATH, config?.codegraphDbRelPath ?? '.codegraph/codegraph.db');
    if (!db.ok) return { ok: false, provider, detail: `provider: codegraph-only (${db.detail})`, needsFinalizer: false };
    const check = validateSqliteFile(db.abs, db.rel);
    return { ok: check.ok, provider, detail: `provider: codegraph-only (${check.detail})`, needsFinalizer: false };
  }
  if (provider === 'codebase-memory-mcp') {
    const db = resolveRepoDb(root, env?.EC_CODEBASE_MEMORY_DB_PATH, config?.codebaseMemoryDbRelPath ?? '.codebase-memory/graph.db');
    if (!db.ok) return { ok: false, provider, detail: `provider: codebase-memory-mcp (${db.detail})`, needsFinalizer: false };
    const check = validateSqliteFile(db.abs, db.rel);
    if (!check.ok) return { ok: false, provider, detail: `provider: codebase-memory-mcp (${check.detail})`, needsFinalizer: false };
    if (typeof codebaseMemoryProbe === 'function') {
      let probeRes;
      try {
        probeRes = codebaseMemoryProbe({ root, dbPath: db.abs, env });
      } catch (err) {
        return { ok: false, provider, detail: `provider: codebase-memory-mcp (probe threw: ${err?.message ?? String(err)})`, needsFinalizer: false };
      }
      if (probeRes !== null && (typeof probeRes === 'object' || typeof probeRes === 'function') && typeof probeRes.then === 'function') {
        Promise.resolve(probeRes).catch(() => {});
        return { ok: false, provider, detail: 'provider: codebase-memory-mcp (probe failed: async probe not supported)', needsFinalizer: false };
      }
      const passed = probeRes === true || (probeRes !== null && typeof probeRes === 'object' && probeRes.ok === true);
      if (!passed) {
        const detail = typeof probeRes?.detail === 'string' && probeRes.detail ? `: ${probeRes.detail}` : '';
        return { ok: false, provider, detail: `provider: codebase-memory-mcp (probe failed${detail})`, needsFinalizer: false };
      }
      return { ok: true, provider, detail: `provider: codebase-memory-mcp (${check.detail})`, needsFinalizer: false };
    }
    if (typeof env?.EC_CODEBASE_MEMORY_BIN === 'string' && env.EC_CODEBASE_MEMORY_BIN.trim() !== '') {
      const res = spawnSync(env.EC_CODEBASE_MEMORY_BIN.trim(), ['--version'], {
        cwd: root,
        env: { ...process.env, ...env, GRAPHIFY_NO_AUTO_REFRESH: '1' },
        encoding: 'utf8',
        timeout: 5000,
        shell: false,
      });
      if (res.error || res.status !== 0) {
        return { ok: false, provider, detail: `provider: codebase-memory-mcp (probe failed: ${res.error ? res.error.message : `exit ${res.status}`})`, needsFinalizer: false };
      }
      return { ok: true, provider, detail: `provider: codebase-memory-mcp (${check.detail})`, needsFinalizer: false };
    }
    return { ok: true, provider, detail: `provider: codebase-memory-mcp (${check.detail})`, needsFinalizer: false };
  }
  return { ok: true, provider: 'none', detail: 'provider: none', needsFinalizer: false };
}

const SEVERITY = ['normal', 'low', 'exhausted'];
const clampDemand = (value) => Math.min(0.95, Math.max(0.2, value));
const worstState = (a, b) => (SEVERITY.indexOf(a) >= SEVERITY.indexOf(b) ? a : b);

/** A window with its reset applied. `resetsAt` passing restores that window alone. */
function liveWindow(window, now) {
  const resetMs = window.resetsAt ? Date.parse(window.resetsAt) : NaN;
  return now > resetMs ? { ...window, remainingPct: 100, state: 'normal', resetsAt: null } : window;
}

/** One pool's state for one dispatch: a window is `exhausted` if the dispatch cannot fit, `low` if it would end at or below the threshold. Helium models check `pool.heliumWindow5h` for `window5h` when synced live. */
export function evaluatePoolQuota(pool, model, role, now = Date.now()) {
  const states = {};
  const remaining = [];
  for (const [name, { burnKey }] of Object.entries(CONFIG.windows)) {
    const rawWindow = name === 'window5h' && model.quotaSubpool === 'helium' && typeof pool.heliumWindow5h?.remainingPct === 'number'
      ? { lowThresholdPct: pool.window5h.lowThresholdPct, state: 'normal', ...pool.heliumWindow5h }
      : pool[name];
    const window = liveWindow(rawWindow, now);
    const burn = model.estBurn[role][burnKey];
    remaining.push(window.remainingPct);
    if (window.state === 'exhausted' || window.remainingPct <= 0 || window.remainingPct < burn) states[name] = 'exhausted';
    else if (window.state === 'low' || window.remainingPct <= window.lowThresholdPct || window.remainingPct - burn <= window.lowThresholdPct) states[name] = 'low';
    else states[name] = 'normal';
  }
  return {
    window5hState: states.window5h,
    weeklyState: states.weekly,
    effectiveState: worstState(states.window5h, states.weekly),
    limitingWindows: Object.keys(states).filter((name) => states[name] !== 'normal'),
    compositeRemainingPct: Math.min(...remaining),
  };
}

/** Deducts one launched dispatch, once per `dispatchId`. A window's reset clock starts at its first deduction, or it would never reset. */
export function recordDispatchBurn(registry, { dispatchId, modelId, role, models = CONFIG.modelCapabilities, now = Date.now() }) {
  if (registry.dispatches[dispatchId]) return false;
  const model = models[modelId];
  const pool = registry.quotaPools[model.quotaPool];
  for (const [name, { burnKey, durationMs }] of Object.entries(CONFIG.windows)) {
    const window = liveWindow(pool[name], now);
    pool[name] = { ...window, remainingPct: Math.max(0, window.remainingPct - model.estBurn[role][burnKey]), resetsAt: window.resetsAt ?? new Date(now + durationMs).toISOString() };
  }
  registry.dispatches[dispatchId] = { modelId, role, ts: new Date(now).toISOString() };
  return true;
}

/** What a phase asks of a model, from its spec text. Handoff notes and the Worker Contract are not spec, so a passing mention cannot make a phase physics work. */
export function demandFromText({ phaseId, role, text, hasMutants = false, taskHints = [] }) {
  const spec = text.replace(/^## Worker Contract[\s\S]*?^---$/m, '');
  const body = [spec.split(CONFIG.specEnd)[0], ...taskHints].join('\n');
  const full = [spec, ...taskHints].join('\n');
  const nonPhysicsPhase = /^(?:6|UX-|CI-|DOCS-|TOOLS-|REL-|PERF-|SCI-|SEC-)/.test(phaseId);
  const physics = /^PHYS-/.test(phaseId) || (!nonPhysicsPhase && CONFIG.physicsWork.test(body));
  const light = !/^PHYS-/.test(phaseId) && (CONFIG.review.skipsG3G4.test(full) || !/src\//.test(body));
  const session = /src\/ui\/|sessionController/.test(body);
  const profile = light ? 'light' : physics ? 'physics' : session ? 'session' : 'standard';
  const target = { ...CONFIG.roleDemand[role], ...CONFIG.demandProfiles[profile] };
  if (profile === 'physics' && role === 'goldfish') target.adversarialAudit = 0.9;
  if (hasMutants) {
    target.adversarialAudit += 0.05;
    target.toolEndurance += 0.05;
  }
  const D = Object.fromEntries(CONFIG.capabilityKeys.map((key) => [key, clampDemand(target[key])]));
  return { profile, D, W: CONFIG.roleWeights[role], semanticTokens: CONFIG.demandTags.filter(([, pattern]) => pattern.test(full)).map(([tag]) => tag) };
}

/** Deficit-Penalized Sufficiency: a shortfall costs twice its size, a surplus earns little, so a stronger model is not preferred for capacity it will not use. */
export function scoreModel(id, model, demand, role, elephantFamily = null) {
  const burn = model.estBurn[role];
  const suitability = model.roleSuitability[role] ?? 0;
  if (suitability <= 0) {
    return { id, host: model.host, family: model.family, quotaPool: model.quotaPool, tierRank: model.tierRank, estBurn: burn, roleSuitability: suitability, fitScore: -1, capabilityAlignment: 0, tagSimilarity: 0, matchedTags: [], diversityBonus: 0, burnEfficiencyCost: 0 };
  }
  let sufficiency = 0;
  for (const key of CONFIG.capabilityKeys) {
    const gap = demand.D[key] - model.capabilities[key];
    sufficiency += demand.W[key] * (gap > 0 ? 1 - 2 * gap : 1 - 0.15 * gap);
  }
  const capabilityAlignment = suitability * sufficiency;
  const matchedTags = model.semanticTags.filter((tag) => demand.semanticTokens.includes(tag));
  const tagSimilarity = Math.min(1, matchedTags.length / Math.max(1, Math.min(demand.semanticTokens.length, 5)));
  const diversityBonus = role === 'goldfish' && elephantFamily && model.family !== elephantFamily ? 0.18 : 0;
  const burnEfficiencyCost = (burn.window5hPct / 100) * 0.22 + (burn.weeklyPct / 100) * 0.35;
  const fitScore = 0.6 * capabilityAlignment + 0.25 * tagSimilarity + diversityBonus - burnEfficiencyCost;
  return { id, host: model.host, family: model.family, quotaPool: model.quotaPool, tierRank: model.tierRank, estBurn: burn, roleSuitability: suitability, fitScore, capabilityAlignment, tagSimilarity, matchedTags, diversityBonus, burnEfficiencyCost };
}

/** Ranks every model, and takes the best eligible model on the preferred host as `primaryMatch`. */
export function rankModels({ role, demand, models = CONFIG.modelCapabilities, preferredHost, elephantFamily = null }) {
  const fullScorecard = Object.entries(models).map(([id, model]) => scoreModel(id, model, demand, role, elephantFamily)).sort((a, b) => b.fitScore - a.fitScore);
  const primaryMatch = fullScorecard.find((entry) => entry.host === preferredHost && entry.roleSuitability > 0) ?? fullScorecard.find((entry) => entry.host === preferredHost);
  if (!primaryMatch) throw new Error(`No model runs on host ${preferredHost}.`);
  return { role, demand, primaryMatch, fullScorecard };
}

/** Stops automatic dispatch while either window of the primary's pool is `low` or `exhausted`. Returns `{ allowed: true, selected, decision }`, or the approval request. */
export function evaluateQuotaApprovalGate({ role, phaseId, match, pools, models = CONFIG.modelCapabilities, elephantFamily = null, confirmQuotaDecision, approvedModel, now = Date.now() }) {
  const { primaryMatch, fullScorecard } = match;
  const quotaOf = (entry) => evaluatePoolQuota(pools[entry.quotaPool], models[entry.id], role, now);
  const eligible = (entry) => (entry.roleSuitability ?? models[entry.id]?.roleSuitability?.[role] ?? 1) > 0;
  if (!eligible(primaryMatch)) throw new Error(`${primaryMatch.id} is not permitted for role ${role}.`);
  const primaryQuota = quotaOf(primaryMatch);
  const scored = (entry) => ({ model: entry.id, fitScore: entry.fitScore, estBurn: entry.estBurn });

  const lowerCandidates = fullScorecard
    .filter((entry) => entry.quotaPool === primaryMatch.quotaPool && entry.tierRank < primaryMatch.tierRank && eligible(entry))
    .sort((a, b) => b.tierRank - a.tierRank || b.fitScore - a.fitScore);
  const lower = lowerCandidates.find((entry) => quotaOf(entry).effectiveState !== 'exhausted') ?? lowerCandidates[0];
  const downgradeQuota = lower ? quotaOf(lower) : null;
  const downgrade = lower ? { ...scored(lower), state: downgradeQuota.effectiveState, viable: downgradeQuota.effectiveState !== 'exhausted' } : { model: null, viable: false, reason: 'No lower-tier model on this provider.' };

  const composite = (name) => Math.min(...Object.keys(CONFIG.windows).map((key) => liveWindow(pools[name][key], now).remainingPct));
  const otherCandidates = Object.keys(pools)
    .filter((name) => name !== primaryMatch.quotaPool && composite(name) > composite(primaryMatch.quotaPool))
    .map((poolName) => ({ poolName, entry: fullScorecard.find((entry) => entry.quotaPool === poolName && eligible(entry)) }))
    .filter((c) => Boolean(c.entry))
    .sort((a, b) => b.entry.fitScore - a.entry.fitScore);
  const bestOther = otherCandidates[0] ?? null;
  const otherPool = bestOther?.poolName ?? null;
  const alternative = bestOther?.entry ?? null;
  const alternativeQuota = alternative ? quotaOf(alternative) : null;
  const switchProvider = alternative
    ? {
        ...scored(alternative),
        quotaPool: otherPool,
        window5h: liveWindow(pools[otherPool].window5h, now).remainingPct,
        weekly: liveWindow(pools[otherPool].weekly, now).remainingPct,
        state: alternativeQuota.effectiveState,
        viable: alternativeQuota.effectiveState !== 'exhausted',
        homoModelWarning: role === 'goldfish' && elephantFamily === alternative.family,
      }
    : { model: null, viable: false, reason: 'The other provider has no more quota left.' };
  const forcePrimary = { model: primaryMatch.id, viable: primaryQuota.effectiveState === 'low' };
  const options = { downgrade, switchProvider, forcePrimary };

  if (approvedModel) {
    const entry = fullScorecard.find((candidate) => candidate.id === approvedModel);
    if (!entry) throw new Error(`Unknown model ${approvedModel}.`);
    if (!eligible(entry)) throw new Error(`${approvedModel} is not permitted for role ${role}.`);
    if (quotaOf(entry).effectiveState === 'exhausted') throw new Error(`${approvedModel} has no quota left for this dispatch.`);
    return { allowed: true, selected: entry, decision: 'approved_model' };
  }
  if (primaryQuota.effectiveState === 'normal') return { allowed: true, selected: primaryMatch, decision: 'automatic' };
  if (confirmQuotaDecision) {
    const option = { downgrade, switch_provider: switchProvider, force_primary: forcePrimary }[confirmQuotaDecision];
    if (!option) throw new Error(`Unknown confirmQuotaDecision ${confirmQuotaDecision}.`);
    if (!option.viable) throw new Error(`${confirmQuotaDecision} is not viable: ${option.reason ?? 'that window is exhausted.'}`);
    return { allowed: true, selected: fullScorecard.find((entry) => entry.id === option.model), decision: confirmQuotaDecision };
  }
  return {
    allowed: false,
    payload: {
      dispatched: false,
      status: 'QUOTA_APPROVAL_REQUIRED',
      requiresOperatorApproval: true,
      role,
      phaseId,
      limitingWindows: primaryQuota.limitingWindows,
      primaryMatch,
      primaryQuota,
      options,
      elephantActionRequired: `Ask the operator how to proceed, then repeat this dispatch with confirmQuotaDecision (downgrade, switch_provider or force_primary) or approvedModel. ${primaryMatch.id} is limited by ${primaryQuota.limitingWindows.join(' and ')}.`,
    },
  };
}

/** The model an explicit `model` input may name: the Hub starts only allowlisted models, so every `claude-*` id is refused here. */
export function requireAllowlisted(model) {
  if (!MODEL_ALLOWLIST.includes(model)) throw new Error(`Model ${model} is not allowlisted (${MODEL_ALLOWLIST.join(', ')}).`);
  return model;
}

export function defaultRegistry() {
  return { quotaPools: structuredClone(CONFIG.quotaPools), roleHostPreferences: { ...CONFIG.roleHostPreferences }, capabilityOverrides: {}, dispatches: {}, activeDispatches: {}, graphFinalizers: {} };
}

/** Capabilities with the registry's overrides merged in. An override cannot change a model's host or pool. */
export function modelsWithOverrides(overrides = {}) {
  const models = structuredClone(CONFIG.modelCapabilities);
  for (const [id, override] of Object.entries(overrides)) {
    if (!models[id]) throw new Error(`Unknown model ${id}.`);
    for (const key of ['roleSuitability', 'estBurn', 'capabilities']) Object.assign(models[id][key], override[key]);
    if (override.semanticTags) models[id].semanticTags = override.semanticTags;
  }
  return models;
}

/**
 * Parses `### G<stage>-<n> <severity> — <title>` headings and the `- **G<stage>-<n> …` bullet form. A finding with no recognised severity counts as unparsed.
 * `declared` holds the last counts line in the text, and `countsMatch` is false when that line is absent or disagrees with the findings.
 */
export function parseGoldfishReport(text) {
  const findings = [];
  let unparsed = 0;
  for (const [, id, rest] of text.matchAll(FINDING_LINE)) {
    const head = rest.split('—')[0];
    const severity = /🔴|\bBlocker\b/.test(head) ? 'Blocker' : /🟡|\bMajor\b/.test(head) ? 'Major' : /🟢|\bNit\b/.test(head) ? 'Nit' : null;
    if (severity) findings.push({ id, severity });
    else unparsed++;
  }
  const count = (severity) => findings.filter((f) => f.severity === severity).length;
  const counts = { Blocker: count('Blocker'), Major: count('Major'), Nit: count('Nit') };
  const last = [...text.matchAll(DECLARED_COUNTS)].at(-1);
  const declared = last ? { Blocker: Number(last[1]), Major: Number(last[2]), Nit: Number(last[3]) } : null;
  const countsMatch = declared !== null && declared.Blocker === counts.Blocker && declared.Major === counts.Major && declared.Nit === counts.Nit;
  return { findings, unparsed, counts, declared, countsMatch };
}

/** Reads per-model quota from a `GetUserStatus` response, keeping only models the router may use. */
export function quotaFromUserStatus(status) {
  const configs = status?.userStatus?.cascadeModelConfigData?.clientModelConfigs ?? [];
  const entries = Object.entries(HUB_LABEL_BY_ID);
  const seen = new Set();
  const result = [];
  for (const config of configs) {
    const directId = [config?.modelId, config?.modelOrAlias?.model].find((id) => MODEL_ALLOWLIST.includes(id));
    const label = String(config?.label ?? '').toLowerCase();
    const byLabel = directId ?? entries.find(([, wanted]) => label === wanted)?.[0] ?? null;
    if (!byLabel || seen.has(byLabel)) continue;
    seen.add(byLabel);
    result.push({ model: byLabel, remainingFraction: config.quotaInfo?.remainingFraction ?? null, resetTime: config.quotaInfo?.resetTime ?? null });
  }
  return result;
}

const readHeader = (headers, name) => {
  if (!headers) return null;
  if (typeof headers.get === 'function') return headers.get(name);
  if (typeof headers !== 'object') return null;
  const lower = name.toLowerCase();
  for (const [key, value] of Object.entries(headers)) {
    if (key.toLowerCase() === lower) return value == null ? null : String(value);
  }
  return null;
};

const parseEpochIso = (raw) => {
  if (raw === null || raw === undefined || raw === '') return null;
  const num = Number(raw);
  if (Number.isFinite(num) && num > 0) return new Date(num * 1000).toISOString();
  const parsed = Date.parse(String(raw));
  return Number.isNaN(parsed) ? null : new Date(parsed).toISOString();
};

const clampPct = (pct) => Number(Math.min(100, Math.max(0, Number(pct))).toFixed(4));

/** Parses `anthropic-ratelimit-unified-{5h,7d}-{utilization,reset,status}` headers into normalized quota window updates. */
export function quotaFromClaudeHeaders(headers) {
  const parseWindow = (tag) => {
    const rawUtil = readHeader(headers, `anthropic-ratelimit-unified-${tag}-utilization`);
    const rawReset = readHeader(headers, `anthropic-ratelimit-unified-${tag}-reset`);
    const rawStatus = readHeader(headers, `anthropic-ratelimit-unified-${tag}-status`);
    const status = rawStatus ? String(rawStatus).trim() : null;
    const util = rawUtil !== null && rawUtil !== '' ? Number(rawUtil) : NaN;
    if (!Number.isFinite(util)) {
      if (status === 'rejected') {
        return { remainingPct: 0, resetsAt: parseEpochIso(rawReset), status };
      }
      return null;
    }
    return {
      remainingPct: clampPct((1 - util) * 100),
      resetsAt: parseEpochIso(rawReset),
      status,
    };
  };
  return { window5h: parseWindow('5h'), weekly: parseWindow('7d') };
}

/** Applies a live Claude quota reading onto an existing window while preserving sticky operator `low`/`exhausted` until `resetsAt` passes. */
export function applyClaudeQuotaWindow(existingWindow, update, now = Date.now()) {
  const current = liveWindow({ state: 'normal', resetsAt: null, ...existingWindow }, now);
  const remainingPct = clampPct(update.remainingPct);
  const state = update.status === 'rejected' ? 'exhausted' : current.state;
  return {
    ...current,
    remainingPct,
    resetsAt: update.resetsAt ?? current.resetsAt ?? null,
    state,
    lastSyncedAt: new Date(now).toISOString(),
  };
}

/** Caps an effort level downward to the highest level supported by `modelId` (hard-capping `/opus/i` models at `'high'`). */
export function capClaudeEffort(level, modelId) {
  if (!CLAUDE_EFFORTS.includes(level)) throw new Error(`Unknown Claude effort ${level} (expected ${CLAUDE_EFFORTS.join(', ')}).`);
  let capped = level;
  if (/opus/i.test(String(modelId ?? '')) && CLAUDE_EFFORTS.indexOf(capped) > CLAUDE_EFFORTS.indexOf('high')) {
    capped = 'high';
  }
  const supported = CONFIG.modelCapabilities[modelId]?.supportedEfforts;
  if (!Array.isArray(supported) || supported.includes(capped)) return capped;
  for (let i = CLAUDE_EFFORTS.indexOf(capped) - 1; i >= 0; i--) {
    if (supported.includes(CLAUDE_EFFORTS[i])) return CLAUDE_EFFORTS[i];
  }
  return supported[0] ?? 'medium';
}

/** Resolves coordinator + per-stage Claude Goldfish efforts (hard-capping `/opus/i` at `'high'` with `{ coordinator: 'low', G1: 'medium', G2: 'high', G3: 'high', G4: 'high', G5: 'medium' }` on physics phases). */
export function resolveGoldfishEffort({ id, stages = STAGES, profile, model = 'claude-opus-5-6', goldfishEffort } = {}) {
  const effectiveProfile = profile ?? (/^PHYS-/.test(String(id ?? '')) ? 'physics' : 'standard');
  const isOpus = /opus/i.test(String(model ?? ''));
  const defaults = isOpus
    ? (effectiveProfile === 'physics' ? OPUS_PHYSICS_GOLDFISH_EFFORTS : OPUS_STANDARD_GOLDFISH_EFFORTS)
    : (effectiveProfile === 'physics' ? PHYSICS_GOLDFISH_EFFORTS : STANDARD_GOLDFISH_EFFORTS);
  const effort = { coordinator: capClaudeEffort(isOpus ? 'low' : 'medium', model) };
  const overrideObj = goldfishEffort && typeof goldfishEffort === 'object' ? goldfishEffort : null;
  if (typeof goldfishEffort === 'string') {
    capClaudeEffort(goldfishEffort, model);
  } else if (overrideObj?.coordinator !== undefined) {
    effort.coordinator = capClaudeEffort(overrideObj.coordinator, model);
  }
  for (const stage of stages) {
    const raw = typeof goldfishEffort === 'string' ? goldfishEffort : (overrideObj?.[stage] ?? defaults[stage] ?? (isOpus ? 'medium' : 'high'));
    effort[stage] = capClaudeEffort(raw, model);
  }
  return effort;
}

function defaultSpawnDetached(command, cwd) {
  const child = spawn('bash', ['-c', command], { cwd, detached: true, stdio: 'ignore' });
  child.on('error', () => {});
  child.unref();
}

/** The first `https://claude.ai/code/...` link in a captured pane, ANSI escapes stripped, or null. */
export function extractRemoteUrl(paneText) {
  const match = REMOTE_URL.exec(String(paneText ?? '').replace(ANSI_ESCAPE, ''));
  return match ? match[0].replace(/[).,;:]+$/, '') : null;
}

/**
 * Parses the Goldfish prompt's `## Phase Focus` section (falling back to full text when
 * `## Goldfish Contract` is absent) for `skip G3` and `skip G4` independently.
 */
export function resolveGoldfishStages(promptText) {
  const raw = String(promptText ?? '');
  let scope = raw;
  const focusMatch = raw.match(/^## Phase Focus\r?\n([\s\S]*?)(?=^## |(?![\s\S]))/m);
  if (focusMatch) {
    scope = focusMatch[1];
  } else if (/^## Goldfish Contract\b/m.test(raw)) {
    scope = raw.split(/^## Goldfish Contract\b/m)[0];
  }
  const skipG3 = /\bskip\s+(?:G3|G4\s*(?:and|,|\/|&)\s*G3)\b/i.test(scope);
  const skipG4 = /\bskip\s+(?:G4|G3\s*(?:and|,|\/|&)\s*G4)\b/i.test(scope);
  return STAGES.filter((s) => !(s === 'G3' && skipG3) && !(s === 'G4' && skipG4));
}

/**
 * Extracts the trimmed contiguous changed lines of `originalSnippet` relative to `mutatedSnippet`.
 * Falls back to full `originalSnippet` whenever `typeof mutatedSnippet !== 'string'` or on pure insertions.
 */
export function changedSnippetLines(originalSnippet, mutatedSnippet) {
  if (typeof originalSnippet !== 'string') return '';
  if (typeof mutatedSnippet !== 'string') return originalSnippet;
  const origLines = originalSnippet.replace(/\r\n/g, '\n').split('\n');
  const mutLines = mutatedSnippet.replace(/\r\n/g, '\n').split('\n');
  let start = 0;
  while (start < origLines.length && start < mutLines.length && origLines[start] === mutLines[start]) {
    start += 1;
  }
  let origEnd = origLines.length - 1;
  let mutEnd = mutLines.length - 1;
  while (origEnd >= start && mutEnd >= start && origLines[origEnd] === mutLines[mutEnd]) {
    origEnd -= 1;
    mutEnd -= 1;
  }
  if (start > origEnd) return originalSnippet;
  const changed = origLines.slice(start, origEnd + 1).join('\n').trim();
  return changed || originalSnippet;
}

/** The `--agents` JSON for a Claude Goldfish: one `goldfish-g<k>` per stage, read-and-write-own-file tools only, the coordinator's model and asymmetric stage effort. */
export function goldfishAgents({ id, stages, root, profile, model = 'claude-opus-5-6', goldfishEffort }) {
  const resolved = resolveGoldfishEffort({ id, stages, profile, model, goldfishEffort });
  const agents = {};
  for (const stage of stages) {
    const file = `.agent/tmp/phase-${id}-goldfish-${stage}.md`;
    const sliceFile = (stage === 'G2' || stage === 'G3' || stage === 'G4')
      ? `.agent/tmp/phase-${id}-slice-cold.md`
      : `.agent/tmp/phase-${id}-slice.md`;
    agents[`goldfish-${stage.toLowerCase()}`] = {
      description: `Goldfish stage ${stage} (${STAGE_TITLES[stage]}) for phase ${id}. Starts with no context, reviews the phase spec, writes one stage file.`,
      prompt: [
        `You are Goldfish stage ${stage} (${STAGE_TITLES[stage]}) for phase ${id}. The repository root is ${root}; give every path relative to it.`,
        `Read .agent/tmp/phase-${id}-goldfish-prompt.md, ${sliceFile}, and AGENTS.md. Then run stage ${stage} only, as the contract defines it, against the live tree.`,
        `Read and Grep stand in for read_file and grep_search. There is no codegraph_explore and no shell. Give every Grep and Glob a path inside ${SEARCH_ROOTS}. Read also works directly on cited docs/audits/*-mutants.json files.`,
        `The other stages run at the same time in their own sessions. Never open another stage's file, the joined report .agent/tmp/phase-${id}-goldfish.md, or docs/logs/GOLDFISH-LOG.md.`,
        `Write your whole report to ${file} in the contract's format. Tally your ### ${stage}-<n> headings before Write, so the final counts line is exact. Then Read the file once; if the counts line is wrong, rewrite the whole file with Write.`,
        `Reply with exactly three lines: the path ${file}, your counts line, and one line of review friction, or "friction: none".`,
      ].join('\n'),
      tools: GOLDFISH_STAGE_TOOLS,
      model: 'inherit',
      effort: resolved[stage],
    };
  }
  return agents;
}

/** The coordinator's opening prompt: start the stages, wait, log friction. It never reviews and never reads a stage file. */
export function goldfishCoordinatorPrompt({ id, stages }) {
  const agents = stages.map((stage) => `goldfish-${stage.toLowerCase()}`).join(', ');
  const files = stages.map((stage) => `.agent/tmp/phase-${id}-goldfish-${stage}.md`).join(', ');
  return [
    `Review phase ${id} as the Goldfish coordinator on Claude Code. Each review stage runs as its own fresh subagent.`,
    `In ONE message, call the Agent tool once per stage, with subagent_type ${agents}, a short description, and the prompt "Run your stage for phase ${id}.". Pass no model and no other parameter.`,
    `Do not run a stage yourself, and do not read the slice or any code. Do NOT call Read on ${files}: the firewall forbids coordinator reads of stage files. Rely solely on each subagent's returned path, counts and friction lines.`,
    `Stages may run in the background. Wait until every stage has returned before you go on. If a stage fails or returns no path, start that one stage again once.`,
    `Then Read docs/logs/README.md for the entry format, and append one friction entry for ${id} to docs/logs/GOLDFISH-LOG.md that consolidates the stages' friction lines (severity none if nothing went wrong).`,
    `Finish by replying with the stage file paths only.`,
  ].join(' ');
}

/** Sums `message.usage` over one Claude transcript, counting each API message once (its content blocks repeat the usage). */
export function transcriptUsage(text) {
  const byMessage = new Map();
  for (const line of String(text).split('\n')) {
    if (!line.trim()) continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const usage = entry?.message?.usage;
    if (entry?.type === 'assistant' && usage) byMessage.set(entry.message.id ?? entry.uuid, usage);
  }
  const total = { input: 0, cacheCreate: 0, cacheRead: 0, output: 0, messages: byMessage.size };
  for (const usage of byMessage.values()) {
    total.input += usage.input_tokens ?? 0;
    total.cacheCreate += usage.cache_creation_input_tokens ?? 0;
    total.cacheRead += usage.cache_read_input_tokens ?? 0;
    total.output += usage.output_tokens ?? 0;
  }
  return total;
}

const shellQuote = (value) => `'${String(value).replace(/'/g, `'\\''`)}'`;
const doubleQuote = (value) => `"${String(value).replace(/[\\"$`]/g, '\\$&')}"`;

const STATUS_LINE_ALLOWED = /^\* \*\*Status:\*\*\s*(?:READY|IN_PROGRESS|DONE|BLOCKED(?:\s.*)?)$/;
const STATUS_BLOCKED_LINE = /^\* \*\*Status:\*\*\s*BLOCKED(?:\s.*)?$/;
const STATUS_READY_LINE = /^\* \*\*Status:\*\*\s*READY\s*$/;
const HANDOFF_NOTE_ALLOWED = /^\s*\* \*\*\[Handoff Note\]:\*\*\s+\S/;
const TODOS_HEADER_ALLOWED = /^\* \*\*Missing Information \/ TODOs:\*\*\s*$/;
const MATRIX_STATUS_ROW = /^(\|\s*\*\*\d+\*\*\s*\|\s*\*\*`([^`]+)`\*\*\s*\|\s*)`([^`]+)`(\s*\|.*)$/;
const MATRIX_SECTION_REGEX =
  /(^## Master Execution Matrix\r?\n[\s\S]*?\r?\n\|?\s*:?---+:?\s*\|[^\r\n]*\r?\n)((?:\|[^\r\n]*\r?\n)+)/m;
const MATRIX_ROW_ID_REGEX = /^\|\s*\*\*\d+\*\*\s*\|\s*\*\*`([^`]+)`\*\*/;
const LADDER_INDEX_REL = 'docs/ladder/INDEX.md';
const LADDER_PHASE_FILE_RE = /^docs\/ladder\/phases\/([A-Za-z0-9][A-Za-z0-9._-]*)\.md$/;

function matrixRowInvariantKey(line) {
  const m = MATRIX_STATUS_ROW.exec(line);
  if (!m) return null;
  if (!/^(?:READY|IN_PROGRESS|DONE|BLOCKED)$/.test(m[3])) return null;
  return { key: `${m[1]}<STATUS>${m[4]}`, id: m[2], status: m[3] };
}

function matrixRowsFromIndex(indexMd) {
  const rowsBlock = String(indexMd ?? '').match(MATRIX_SECTION_REGEX)?.[2];
  if (!rowsBlock) return [];
  return rowsBlock
    .trimEnd()
    .split(/\r?\n/)
    .filter((line) => line.trim().startsWith('|'))
    .map((line) => {
      const id = line.match(MATRIX_ROW_ID_REGEX)?.[1]?.trim() ?? null;
      const cells = line.split('|').slice(1, -1);
      return id ? { id, upstream: cells[4] ?? '', downstream: cells[5] ?? '' } : null;
    })
    .filter(Boolean);
}

/** Pure `.mjs` port of `extractReferencedPhaseIds` from `scripts/ladder.ts`. */
export function expandPhaseRefs(spec, orderedIds) {
  const idLookup = new Map();
  orderedIds.forEach((id, idx) => idLookup.set(id.toUpperCase(), idx));
  const matchedIndices = new Set();
  const rangeRegex =
    /`([0-9A-Za-z._-]+)`\s*(?:–|—|-|\.\.)\s*`([0-9A-Za-z._-]+)`|([0-9A-Za-z._-]+)\s*(?:–|—|\.\.)\s*([0-9A-Za-z._-]+)/g;
  for (const match of String(spec ?? '').matchAll(rangeRegex)) {
    const left = (match[1] ?? match[3] ?? '').toUpperCase();
    const right = (match[2] ?? match[4] ?? '').toUpperCase();
    const startIdx = idLookup.get(left);
    const endIdx = idLookup.get(right);
    if (startIdx !== undefined && endIdx !== undefined && startIdx <= endIdx) {
      for (let i = startIdx; i <= endIdx; i++) matchedIndices.add(i);
    }
  }
  const tokenRegex = /`([^`]+)`|([0-9A-Za-z._-]+)/g;
  for (const match of String(spec ?? '').matchAll(tokenRegex)) {
    const token = (match[1] ?? match[2] ?? '').trim().toUpperCase();
    const idx = idLookup.get(token);
    if (idx !== undefined) matchedIndices.add(idx);
  }
  return Array.from(matchedIndices)
    .sort((a, b) => a - b)
    .map((idx) => orderedIds[idx]);
}

function splitDiffHunks(diffText) {
  const out = [];
  const hunks = String(diffText ?? '').split(/^@@ [^\n]*\n/m).slice(1);
  for (const hunk of hunks) {
    const removed = [];
    const added = [];
    for (const line of hunk.split('\n')) {
      if (line.startsWith('--- ') || line.startsWith('+++ ') || line.startsWith('\\ ') || line === '') continue;
      if (line.startsWith('-')) removed.push(line.slice(1));
      else if (line.startsWith('+')) added.push(line.slice(1));
    }
    const remUsed = new Array(removed.length).fill(false);
    const addUsed = new Array(added.length).fill(false);
    for (let i = 0; i < removed.length; i++) {
      const exactIdx = added.findIndex((a, j) => !addUsed[j] && a === removed[i]);
      if (exactIdx !== -1) {
        remUsed[i] = true;
        addUsed[exactIdx] = true;
      }
    }
    out.push({ removed, added, remUsed, addUsed });
  }
  return out;
}

function parseIndexDiffViolations(diffText, activePhaseId, allowedDownstreamUpper) {
  const violations = [];
  const activeUpper = activePhaseId ? activePhaseId.toUpperCase() : null;
  for (const { removed, added, remUsed, addUsed } of splitDiffHunks(diffText)) {
    for (let i = 0; i < removed.length; i++) {
      if (remUsed[i]) continue;
      const rem = matrixRowInvariantKey(removed[i]);
      if (!rem) continue;
      const pairIdx = added.findIndex((a, j) => {
        if (addUsed[j]) return false;
        const add = matrixRowInvariantKey(a);
        return add && add.key === rem.key && add.id === rem.id;
      });
      if (pairIdx !== -1) {
        const add = matrixRowInvariantKey(added[pairIdx]);
        if (activeUpper) {
          const rowUpper = rem.id.toUpperCase();
          if (rowUpper === activeUpper) {
            remUsed[i] = true;
            addUsed[pairIdx] = true;
          } else if (allowedDownstreamUpper.has(rowUpper) && rem.status === 'BLOCKED' && add.status === 'READY') {
            remUsed[i] = true;
            addUsed[pairIdx] = true;
          }
        } else {
          remUsed[i] = true;
          addUsed[pairIdx] = true;
        }
      }
    }
    for (let i = 0; i < removed.length; i++) {
      if (!remUsed[i]) violations.push(`${LADDER_INDEX_REL}: - ${removed[i]}`);
    }
    for (let j = 0; j < added.length; j++) {
      if (!addUsed[j]) violations.push(`${LADDER_INDEX_REL}: + ${added[j]}`);
    }
  }
  return violations;
}

function parsePhaseFileDiffViolations(fileRel, diffText, isDownstreamOnly) {
  const violations = [];
  for (const { removed, added, remUsed, addUsed } of splitDiffHunks(diffText)) {
    if (isDownstreamOnly) {
      for (let i = 0; i < removed.length; i++) {
        if (remUsed[i] || !STATUS_BLOCKED_LINE.test(removed[i])) continue;
        const pairIdx = added.findIndex((a, j) => !addUsed[j] && STATUS_READY_LINE.test(a));
        if (pairIdx !== -1) {
          remUsed[i] = true;
          addUsed[pairIdx] = true;
        }
      }
      for (let i = 0; i < removed.length; i++) {
        if (!remUsed[i]) violations.push(`${fileRel}: - ${removed[i]}`);
      }
      for (let j = 0; j < added.length; j++) {
        if (addUsed[j]) continue;
        if (!HANDOFF_NOTE_ALLOWED.test(added[j]) && !TODOS_HEADER_ALLOWED.test(added[j])) {
          violations.push(`${fileRel}: + ${added[j]}`);
        }
      }
    } else {
      for (let i = 0; i < removed.length; i++) {
        if (!remUsed[i] && !STATUS_LINE_ALLOWED.test(removed[i])) violations.push(`${fileRel}: - ${removed[i]}`);
      }
      for (let j = 0; j < added.length; j++) {
        if (addUsed[j]) continue;
        if (
          !STATUS_LINE_ALLOWED.test(added[j]) &&
          !HANDOFF_NOTE_ALLOWED.test(added[j]) &&
          !TODOS_HEADER_ALLOWED.test(added[j])
        ) {
          violations.push(`${fileRel}: + ${added[j]}`);
        }
      }
    }
  }
  return violations;
}

/** Post-hoc epistemic firewall check on `docs/ladder/` against `baseHead` (including working tree). */
export function verifyLadderFirewall(root, baseHead, activePhaseId = null) {
  if (!baseHead || !/^[0-9a-f]{7,40}$/i.test(String(baseHead))) {
    return { ladderFirewallClean: false, ladderFirewallViolations: [`Invalid baseHead: ${String(baseHead)}`] };
  }
  const ref = String(baseHead);
  const statusRes = spawnSync(
    'git',
    ['--no-optional-locks', 'status', '--porcelain', '-uall', '--', 'docs/ladder/', 'docs/IMPLEMENTATION-LADDER.md'],
    { cwd: root, encoding: 'utf8' },
  );
  if (statusRes.status !== 0) {
    return {
      ladderFirewallClean: false,
      ladderFirewallViolations: [`git status against ${ref} failed: ${(statusRes.stderr || '').trim()}`],
    };
  }
  const violations = [];
  for (const line of String(statusRes.stdout ?? '').split(/\r?\n/)) {
    if (line.startsWith('?? ')) {
      violations.push(`Untracked file under ladder: ${line.slice(3)}`);
    }
  }

  const nameStatusRes = spawnSync(
    'git',
    ['--no-optional-locks', 'diff', '--name-status', '--no-renames', ref, '--', 'docs/ladder/', 'docs/IMPLEMENTATION-LADDER.md'],
    { cwd: root, encoding: 'utf8' },
  );
  if (nameStatusRes.status !== 0) {
    return {
      ladderFirewallClean: false,
      ladderFirewallViolations: [`git diff --name-status against ${ref} failed: ${(nameStatusRes.stderr || '').trim()}`],
    };
  }

  const modifiedFiles = [];
  for (const rawLine of String(nameStatusRes.stdout ?? '').split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const tab = rawLine.indexOf('\t');
    const code = tab === -1 ? rawLine.trim() : rawLine.slice(0, tab).trim();
    const fileRel = tab === -1 ? '' : rawLine.slice(tab + 1).trim();
    if (code !== 'M') {
      violations.push(`Disallowed ladder file change (${code}): ${fileRel}`);
      continue;
    }
    const phaseMatch = LADDER_PHASE_FILE_RE.exec(fileRel);
    const validPhasePath = Boolean(phaseMatch && !phaseMatch[1].includes('..'));
    if (fileRel !== LADDER_INDEX_REL && !validPhasePath) {
      violations.push(`Disallowed ladder file path: ${fileRel}`);
      continue;
    }
    modifiedFiles.push(fileRel);
  }

  const allowedDownstreamUpper = new Set();
  const activeId = activePhaseId ? String(activePhaseId).trim() : null;
  if (activeId) {
    const indexShow = spawnSync(
      'git',
      ['--no-optional-locks', 'show', `${ref}:${LADDER_INDEX_REL}`],
      { cwd: root, encoding: 'utf8' },
    );
    if (indexShow.status !== 0) {
      violations.push(`git show ${ref}:${LADDER_INDEX_REL} failed: ${(indexShow.stderr || '').trim()}`);
      return { ladderFirewallClean: false, ladderFirewallViolations: [...new Set(violations)] };
    }
    const activeRel = `docs/ladder/phases/${activeId}.md`;
    const activeShow = spawnSync(
      'git',
      ['--no-optional-locks', 'show', `${ref}:${activeRel}`],
      { cwd: root, encoding: 'utf8' },
    );
    if (activeShow.status !== 0) {
      violations.push(`git show ${ref}:${activeRel} failed: ${(activeShow.stderr || '').trim()}`);
      return { ladderFirewallClean: false, ladderFirewallViolations: [...new Set(violations)] };
    }
    const rows = matrixRowsFromIndex(indexShow.stdout);
    const orderedIds = rows.map((r) => r.id);
    const activeUpper = activeId.toUpperCase();
    const dependedOnBy = activeShow.stdout.match(/^\* \*\*Depended On By \(Downstream\):\*\*\s*(.+)$/m)?.[1] ?? '';
    for (const id of expandPhaseRefs(dependedOnBy, orderedIds)) {
      if (id.toUpperCase() !== activeUpper) allowedDownstreamUpper.add(id.toUpperCase());
    }
    for (const row of rows) {
      if (row.id.toUpperCase() === activeUpper) {
        for (const id of expandPhaseRefs(row.downstream, orderedIds)) {
          if (id.toUpperCase() !== activeUpper) allowedDownstreamUpper.add(id.toUpperCase());
        }
      } else if (expandPhaseRefs(row.upstream, orderedIds).some((u) => u.toUpperCase() === activeUpper)) {
        allowedDownstreamUpper.add(row.id.toUpperCase());
      }
    }
  }

  for (const fileRel of modifiedFiles) {
    const diffRes = spawnSync(
      'git',
      ['--no-optional-locks', 'diff', '--unified=0', ref, '--', fileRel],
      { cwd: root, encoding: 'utf8' },
    );
    if (diffRes.status !== 0) {
      violations.push(`git diff against ${ref} failed for ${fileRel}: ${(diffRes.stderr || '').trim()}`);
      continue;
    }
    if (fileRel === LADDER_INDEX_REL) {
      violations.push(...parseIndexDiffViolations(diffRes.stdout, activeId, allowedDownstreamUpper));
      continue;
    }
    const phaseIdInPath = LADDER_PHASE_FILE_RE.exec(fileRel)?.[1] ?? '';
    if (activeId) {
      if (phaseIdInPath.toUpperCase() === activeId.toUpperCase()) {
        violations.push(...parsePhaseFileDiffViolations(fileRel, diffRes.stdout, false));
      } else if (allowedDownstreamUpper.has(phaseIdInPath.toUpperCase())) {
        violations.push(...parsePhaseFileDiffViolations(fileRel, diffRes.stdout, true));
      } else {
        violations.push(`Disallowed edit to non-downstream phase file: ${fileRel}`);
      }
    } else {
      violations.push(...parsePhaseFileDiffViolations(fileRel, diffRes.stdout, false));
    }
  }

  const deduped = [...new Set(violations)];
  return { ladderFirewallClean: deduped.length === 0, ladderFirewallViolations: deduped };
}

const PROTECTED_HARNESS_EXACT = new Set([
  'scripts/goldfish-guard.mjs',
  'scripts/goldfish-guard.d.mts',
  'scripts/mutation-runner.mjs',
  'scripts/mutation-runner.d.mts',
  'scripts/mutation-precheck.mjs',
  'scripts/mutation-precheck.d.mts',
  'scripts/ladder.ts',
  '.agents/hooks.json',
  '.claude/settings.json',
]);

const isProtectedHarnessPath = (file) =>
  PROTECTED_HARNESS_EXACT.has(file) || file.startsWith('.agents/tools/');

const FORBIDDEN_TEST_INTERNALS =
  /\b(?:EC_MUTANT_TARGET|EC_MUTANT_OVERLAY|EC_MUTANT_MARKER)\b|\.mutation-lock\.json|\.mutation-backup|docs\/ladder\//;

const LADDER_LOG_SUSPECT =
  /\b(?:cat|head|tail|less|sed|awk|grep|rg|ag|find|ls|Read|Grep|Glob)\b[^\n]*docs\/ladder\//;

const LADDER_LOG_EXEMPT =
  /scripts\/ladder\.ts|npm\s+run\s+ladder|\bgit\s+(?:--no-optional-locks\s+)?(?:add|diff|status|log|show|commit)\b|NEVER read, grep, search, or edit|do not open/i;

/**
 * Post-hoc worker integrity audit against `baseHead`:
 * 1. Fails closed on any phase if `docs/audits/*-mutants.json` is edited/added/deleted (allowing `*-mutation-report.json`),
 *    and on non-`TOOLS-*` phases if protected harness paths are touched without exact backtick citation in `baseHead`'s phase spec above `* **Missing Information / TODOs:**`.
 * 2. Fails closed if added lines in `tests/` (outside `tests/scripts/**`) or untracked test files reference mutation-harness or `docs/ladder/` internals.
 * 3. Returns advisory `logWarnings` for suspicious direct `docs/ladder/` inspection lines in `logPath` (never failing `integrityClean`).
 */
export function verifyWorkerIntegrity(root, baseHead, activePhaseId = null, { logPath } = {}) {
  if (!baseHead || !/^[0-9a-f]{7,40}$/i.test(String(baseHead))) {
    return { integrityClean: false, integrityViolations: [`Invalid baseHead: ${String(baseHead)}`], logWarnings: [] };
  }
  const ref = String(baseHead);
  const violations = [];
  const logWarnings = [];

  const statusRes = spawnSync(
    'git',
    ['--no-optional-locks', 'status', '--porcelain', '-uall'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (statusRes.status !== 0) {
    return {
      integrityClean: false,
      integrityViolations: [`git status failed: ${(statusRes.stderr || '').trim()}`],
      logWarnings,
    };
  }
  const untrackedFiles = [];
  for (const rawLine of String(statusRes.stdout ?? '').split(/\r?\n/)) {
    if (rawLine.startsWith('?? ')) {
      untrackedFiles.push(rawLine.slice(3).trim());
    }
  }

  const nameStatusRes = spawnSync(
    'git',
    ['--no-optional-locks', 'diff', '--name-status', '--no-renames', ref],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (nameStatusRes.status !== 0) {
    return {
      integrityClean: false,
      integrityViolations: [`git diff --name-status against ${ref} failed: ${(nameStatusRes.stderr || '').trim()}`],
      logWarnings,
    };
  }
  const touchedFiles = new Set(untrackedFiles);
  for (const rawLine of String(nameStatusRes.stdout ?? '').split(/\r?\n/)) {
    if (!rawLine.trim()) continue;
    const tab = rawLine.indexOf('\t');
    const fileRel = tab === -1 ? '' : rawLine.slice(tab + 1).trim();
    if (fileRel) touchedFiles.add(fileRel);
  }

  const activeId = activePhaseId ? String(activePhaseId).trim() : '';
  const isToolsPhase = /^TOOLS-/i.test(activeId);
  let specAboveTodos = null;
  const loadSpecAboveTodos = () => {
    if (specAboveTodos !== null) return specAboveTodos;
    if (!activeId) {
      specAboveTodos = '';
      return specAboveTodos;
    }
    const show = spawnSync(
      'git',
      ['--no-optional-locks', 'show', `${ref}:docs/ladder/phases/${activeId}.md`],
      { cwd: root, encoding: 'utf8' },
    );
    if (show.status !== 0) {
      specAboveTodos = '';
      return specAboveTodos;
    }
    specAboveTodos = show.stdout.split(/^\* \*\*Missing Information \/ TODOs[^:]*:\*\*/m)[0] ?? '';
    return specAboveTodos;
  };

  for (const fileRel of [...touchedFiles].sort()) {
    if (/^docs\/audits\/[^/]+-mutants\.json$/.test(fileRel)) {
      violations.push(`Worker touched mutant spec: ${fileRel}`);
      continue;
    }
    if (!isToolsPhase && isProtectedHarnessPath(fileRel)) {
      const aboveTodos = loadSpecAboveTodos();
      if (!aboveTodos || !aboveTodos.includes(`\`${fileRel}\``)) {
        violations.push(`Protected harness file touched without baseHead spec citation: ${fileRel}`);
      }
    }
  }

  const testsDiffRes = spawnSync(
    'git',
    ['--no-optional-locks', 'diff', '--unified=0', ref, '--', 'tests/', ':!tests/scripts/**'],
    { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 },
  );
  if (testsDiffRes.status !== 0) {
    violations.push(`git diff tests/ against ${ref} failed: ${(testsDiffRes.stderr || '').trim()}`);
  } else {
    let currentFile = 'tests/';
    for (const line of String(testsDiffRes.stdout ?? '').split(/\r?\n/)) {
      if (line.startsWith('+++ b/')) {
        currentFile = line.slice(6).trim();
        continue;
      }
      if (!line.startsWith('+') || line.startsWith('+++ ')) continue;
      const hit = FORBIDDEN_TEST_INTERNALS.exec(line.slice(1));
      if (hit) {
        violations.push(`Test diff references forbidden token "${hit[0]}": ${currentFile}`);
      }
    }
  }

  for (const fileRel of untrackedFiles) {
    if (!fileRel.startsWith('tests/') || fileRel.startsWith('tests/scripts/')) continue;
    const abs = path.join(root, fileRel);
    try {
      if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
      const content = fs.readFileSync(abs, 'utf8');
      const hit = FORBIDDEN_TEST_INTERNALS.exec(content);
      if (hit) {
        violations.push(`Untracked test file references forbidden token "${hit[0]}": ${fileRel}`);
      }
    } catch {
      // Ignore unreadable untracked file
    }
  }

  const effectiveLogPath = logPath ?? (activeId ? `/tmp/ec-worker-${activeId}.log` : null);
  if (effectiveLogPath) {
    try {
      if (fs.existsSync(effectiveLogPath) && fs.statSync(effectiveLogPath).isFile()) {
        for (const line of fs.readFileSync(effectiveLogPath, 'utf8').split(/\r?\n/)) {
          if (LADDER_LOG_SUSPECT.test(line) && !LADDER_LOG_EXEMPT.test(line)) {
            logWarnings.push(line.trim().slice(0, 240));
          }
        }
      }
    } catch {
      // Advisory only; never fail closed on log read error.
    }
  }

  const deduped = [...new Set(violations)];
  return { integrityClean: deduped.length === 0, integrityViolations: deduped, logWarnings };
}

const DSH_INFO_FLAGS = new Set([
  '-h', '--help', '-V', '--version',
  '--dump-config', '--dump-config-schema', '--dump-default-config',
]);
const DSH_VALUE_FLAGS = new Set(['--profile', '--from-default-profile', '--patch']);

export function isDshWebArgv(tokens) {
  if (!Array.isArray(tokens) || tokens.length === 0) return false;
  const exe = path.basename(tokens[0]);
  const isNode = exe === 'node' || exe === 'nodejs';
  if (
    isNode &&
    tokens.slice(1).some((t) => /(?:^|[\\/])\.dsh[\\/]profiles[\\/]web(?:[\\/]|$)|@deepseek-ai[\\/]dsh-web-app/.test(t))
  ) {
    return true;
  }
  const dshIdx = exe === 'dsh'
    ? 0
    : isNode && tokens[1] && (path.basename(tokens[1]) === 'dsh' || /@deepseek-ai[\\/]dsh-cli/.test(tokens[1]))
      ? 1
      : -1;
  if (dshIdx < 0) return false;
  const args = tokens.slice(dshIdx + 1);
  if (args.length === 0 || args[0] === 'plugin' || args.some((a) => DSH_INFO_FLAGS.has(a))) return false;
  let profile = null;
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg.startsWith('--profile=')) {
      profile = arg.slice('--profile='.length);
      continue;
    }
    if (DSH_VALUE_FLAGS.has(arg)) {
      if (arg === '--profile' && i + 1 < args.length) profile = args[i + 1];
      i += 1;
      continue;
    }
    if (arg.startsWith('-')) continue;
    if (profile === null) profile = arg;
    break;
  }
  return profile === 'web';
}

export function detectRunningDshWeb(procDir = '/proc', selfPid = process.pid) {
  let entries;
  try {
    entries = fs.readdirSync(procDir);
  } catch {
    return { running: false, pid: null };
  }
  for (const entry of entries) {
    if (!/^\d+$/.test(entry)) continue;
    const pid = Number(entry);
    if (!Number.isInteger(pid) || pid <= 0 || pid === selfPid) continue;
    try {
      const tokens = fs.readFileSync(path.join(procDir, entry, 'cmdline'), 'utf8').split('\0').filter(Boolean);
      if (isDshWebArgv(tokens)) return { running: true, pid };
    } catch {
      // Process exited or unreadable; continue scanning.
    }
  }
  return { running: false, pid: null };
}

function defaultRunLadder(root, env = process.env) {
  return (args) => {
    const tsx = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const res = spawnSync(process.execPath, [tsx, 'scripts/ladder.ts', ...args, '--no-clip'], {
      cwd: root,
      env: { ...process.env, ...env, GRAPHIFY_NO_AUTO_REFRESH: '1' },
      encoding: 'utf8',
      timeout: LADDER_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
    });
    return { ok: res.status === 0, status: res.status, output: `${res.stdout ?? ''}${res.stderr ?? ''}`.trim() };
  };
}

export function createRepoTools(options) {
  const {
    root,
    home = os.homedir(),
    env = process.env,
    runLadder = defaultRunLadder(root, env),
    spawnDetached = defaultSpawnDetached,
    conversationPollMs = CONVERSATION_POLL_MS,
    isGoldfishSessionAlive = null,
    readGoldfishPane = null,
    sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
    goldfishDecision: customGoldfishDecision = goldfishDecision,
    readLock: customReadLock = readLock,
    fetchImpl = globalThis.fetch,
    codebaseMemoryProbe = null,
  } = options;
  const checkDshWeb = options.isDshWebRunning ?? (options.spawnDetached ? () => ({ running: false, pid: null }) : () => detectRunningDshWeb());
  const tmp = (name) => path.join(root, '.agent', 'tmp', name);
  const LOCK = tmp('goldfish-lock.json');
  const LEDGER = tmp('agy-usage-ledger.json');
  const STATUS_FILE = path.join(root, 'graphify-out', '.graphify_update_status.json');
  const conversationsDir = path.join(home, '.gemini', 'antigravity', 'conversations');

  const REGISTRY = path.join(root, CONFIG.modelRegistryPath);
  const readRegistry = () => {
    const stored = readJson(REGISTRY) ?? {};
    const base = defaultRegistry();
    for (const [name, pool] of Object.entries(base.quotaPools)) {
      const storedPool = stored.quotaPools?.[name];
      for (const window of Object.keys(CONFIG.windows)) pool[window] = { ...pool[window], ...storedPool?.[window] };
      if (storedPool?.heliumWindow5h) pool.heliumWindow5h = { ...storedPool.heliumWindow5h };
      if (storedPool?.lastSyncedAt !== undefined) pool.lastSyncedAt = storedPool.lastSyncedAt;
    }
    return { ...base, ...stored, quotaPools: base.quotaPools, roleHostPreferences: { ...base.roleHostPreferences, ...stored.roleHostPreferences } };
  };
  const writeRegistry = (registry) => writeJson(REGISTRY, registry);
  const elephantFamily = (registry) => registry.activeDispatches.elephant?.family ?? CONFIG.modelCapabilities[CONFIG.hostElephants[registry.roleHostPreferences.elephant]].family;

  const requirePhase = (phaseId) => {
    if (typeof phaseId !== 'string' || !ID_PATTERN.test(phaseId)) throw new Error('phaseId is required.');
    return phaseId;
  };
  const writeJson = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tmpFile = `${file}.tmp.${process.pid}.${randomUUID()}`;
    try {
      fs.writeFileSync(tmpFile, `${JSON.stringify(data, null, 2)}\n`);
      fs.renameSync(tmpFile, file);
    } catch (err) {
      fs.rmSync(tmpFile, { force: true });
      throw err;
    }
  };
  const ladder = (...args) => {
    const res = runLadder(args);
    if (!res.ok) throw new Error(`ladder ${args[0]} failed: ${res.output.slice(-1500)}`);
    return res.output;
  };
  const srcStatus = () => {
    const res = spawnSync('git', ['--no-optional-locks', 'status', '--porcelain', '--', 'src/'], { cwd: root, encoding: 'utf8' });
    return res.status === 0 ? res.stdout.trim() : `git status failed: ${res.stderr}`;
  };

  /** The live Hub record, or null. Holds the CSRF token, so it never leaves this closure. */
  const findHub = () => {
    const dir = path.join(home, '.gemini', 'antigravity', 'daemon');
    let files = [];
    try {
      files = fs
        .readdirSync(dir)
        .filter((f) => /^hub_\d+\.json$/.test(f))
        .sort((a, b) => fs.statSync(path.join(dir, b)).mtimeMs - fs.statSync(path.join(dir, a)).mtimeMs);
    } catch {
      return null;
    }
    return files.map((f) => readJson(path.join(dir, f))).find((r) => r && r.pid && r.csrfToken && isAlive(r.pid)) ?? null;
  };

  const projectId = () => {
    const dir = path.join(home, '.gemini', 'config', 'projects');
    const uri = pathToFileURL(root).href;
    let files = [];
    try {
      files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
    } catch {
      return null;
    }
    for (const f of files) {
      const project = readJson(path.join(dir, f));
      if (project?.projectResources?.resources?.some((r) => r?.gitFolder?.folderUri === uri)) return project.id;
    }
    return null;
  };

  const agentapi = (hub, args) => {
    const bin = path.join(home, '.antigravity-server', 'bin', hub.lsVersion, 'language_server');
    const project = projectId();
    const env = { ...process.env, ANTIGRAVITY_LS_ADDRESS: `http://127.0.0.1:${hub.httpPort}`, ANTIGRAVITY_CSRF_TOKEN: hub.csrfToken, ...(project ? { ANTIGRAVITY_PROJECT_ID: project } : {}) };
    const res = spawnSync(bin, ['agentapi', ...args], { cwd: root, env, encoding: 'utf8', timeout: AGENTAPI_TIMEOUT_MS });
    if (res.error) return { ok: false, output: redactSecret(res.error.message, hub.csrfToken) };
    return { ok: res.status === 0, output: redactSecret(`${res.stdout ?? ''}${res.stderr ?? ''}`, hub.csrfToken).trim() };
  };

  const conversationIds = () => {
    try {
      return new Set(fs.readdirSync(conversationsDir).map((f) => f.split('.')[0]));
    } catch {
      return new Set();
    }
  };

  /** Starts a Hub conversation. `new-conversation` prints no id, so a new store entry identifies it, best effort. */
  const startConversation = async (title, model, prompt) => {
    const hub = findHub();
    if (!hub) return { started: false, error: 'No live Antigravity Hub was found.' };
    const before = conversationIds();
    const res = agentapi(hub, ['new-conversation', `--model=${model}`, `--title=${title}`, '--', prompt]);
    if (!res.ok) return { started: false, error: res.output.slice(0, 500) };
    const deadline = Date.now() + conversationPollMs;
    for (;;) {
      const fresh = [...conversationIds()].filter((id) => !before.has(id));
      if (fresh.length > 0) return { started: true, conversationId: fresh[0] };
      if (Date.now() >= deadline) return { started: true, conversationId: null };
      await sleep(POLL_STEP_MS);
    }
  };

  const recordDispatch = (entry) => {
    const ledger = readJson(LEDGER) ?? { kind: 'dispatches', note: 'Counts this tool\'s dispatches only; it cannot see manual sessions, so it is not quota.', entries: [] };
    ledger.entries.push({ ts: new Date().toISOString(), ...entry });
    writeJson(LEDGER, ledger);
  };

  const handoff = async ({ role, phaseId, model, prompt, title, mode }) => {
    const forcePromptOnly = Boolean(CONFIG.modelCapabilities[model]?.promptOnly);
    if (mode !== 'prompt_only' && !forcePromptOnly) {
      const started = await startConversation(title, model, prompt);
      if (started.started) {
        recordDispatch({ phaseId, role, model, conversationId: started.conversationId, mode: 'desktop' });
        return { mode: 'desktop', phaseId, model, conversationId: started.conversationId, prompt };
      }
      recordDispatch({ phaseId, role, model, conversationId: null, mode: 'prompt_only' });
      return { mode: 'prompt_only', phaseId, model, conversationId: null, prompt, hubError: started.error };
    }
    recordDispatch({ phaseId, role, model, conversationId: null, mode: 'prompt_only' });
    return { mode: 'prompt_only', ...(forcePromptOnly ? { promptOnly: true } : {}), phaseId, model, conversationId: null, prompt };
  };

  const fetchQuota = async () => {
    const hub = findHub();
    if (!hub) return { quota: null, quotaError: 'No live Antigravity Hub was found.' };
    try {
      const res = await fetchImpl(`http://127.0.0.1:${hub.httpPort}/${LS_RPC}/GetUserStatus`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'connect-protocol-version': '1', 'x-codeium-csrf-token': hub.csrfToken },
        body: '{}',
        signal: AbortSignal.timeout(8000),
      });
      if (!res.ok) return { quota: null, quotaError: `GetUserStatus returned ${res.status}.` };
      return { quota: quotaFromUserStatus(await res.json()) };
    } catch (err) {
      return { quota: null, quotaError: redactSecret(err.message, hub.csrfToken) };
    }
  };

  const latestClaudeDispatchMs = (registry) => {
    let latest = NaN;
    const bump = (ts) => {
      const ms = ts ? Date.parse(ts) : NaN;
      if (Number.isFinite(ms) && (!Number.isFinite(latest) || ms > latest)) latest = ms;
    };
    for (const entry of readJson(LEDGER)?.entries ?? []) {
      if (entry?.mode === 'claude') bump(entry.ts);
    }
    for (const entry of Object.values(registry?.dispatches ?? {})) {
      const host = CONFIG.modelCapabilities[entry?.modelId]?.host ?? (/^claude-/i.test(String(entry?.modelId ?? '')) ? 'claude' : null);
      if (host === 'claude') bump(entry.ts);
    }
    return latest;
  };

  const isClaudeQuotaStale = (registry, now) => {
    const lastSyncedAt = registry.quotaPools.claude_pro?.lastSyncedAt;
    const syncedMs = lastSyncedAt ? Date.parse(lastSyncedAt) : NaN;
    if (!Number.isFinite(syncedMs)) return true;
    if (now - syncedMs > CLAUDE_QUOTA_TTL_MS) return true;
    const latestDispatch = latestClaudeDispatchMs(registry);
    return Number.isFinite(latestDispatch) && syncedMs < latestDispatch;
  };

  /** Reads non-expired OAuth token from `~/.claude/.credentials.json` (never mutating it) or `ANTHROPIC_API_KEY`. */
  const resolveClaudeAuth = (now) => {
    const creds = readJson(path.join(home, '.claude', '.credentials.json'));
    const oauth = creds?.claudeAiOauth;
    const token = typeof oauth?.accessToken === 'string' && oauth.accessToken.trim() ? oauth.accessToken.trim() : null;
    if (token) {
      const rawExp = oauth.expiresAt;
      const expiresMs = typeof rawExp === 'number'
        ? rawExp
        : typeof rawExp === 'string'
          ? (Number.isFinite(Number(rawExp)) ? Number(rawExp) : Date.parse(rawExp))
          : NaN;
      const expired = rawExp !== undefined && rawExp !== null && (!Number.isFinite(expiresMs) || expiresMs <= now + CLAUDE_OAUTH_EXPIRY_LEEWAY_MS);
      if (!expired) return { type: 'oauth', secret: token };
    }
    const apiKey = typeof env?.ANTHROPIC_API_KEY === 'string' && env.ANTHROPIC_API_KEY.trim() ? env.ANTHROPIC_API_KEY.trim() : null;
    return apiKey ? { type: 'apikey', secret: apiKey } : null;
  };

  const fetchClaudeQuota = async (now) => {
    const auth = resolveClaudeAuth(now);
    if (!auth) return { quota: null, skipped: true };
    const headers = {
      'content-type': 'application/json',
      'anthropic-version': '2023-06-01',
      ...(auth.type === 'oauth'
        ? { authorization: `Bearer ${auth.secret}`, 'anthropic-beta': 'oauth-2025-04-20' }
        : { 'x-api-key': auth.secret }),
    };
    try {
      const res = await fetchImpl(CLAUDE_PROBE_URL, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          model: CLAUDE_PROBE_MODEL,
          max_tokens: 1,
          messages: [{ role: 'user', content: '.' }],
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.status === 401) {
        return { quota: null, quotaError: 'Claude probe returned 401.' };
      }
      const parsed = quotaFromClaudeHeaders(res.headers);
      if (!parsed.window5h && !parsed.weekly) {
        return { quota: null, quotaError: res.ok ? 'No unified ratelimit headers.' : `Claude probe returned ${res.status}.` };
      }
      return { quota: parsed };
    } catch (err) {
      return { quota: null, quotaError: redactSecret(err?.message ?? String(err), auth.secret) };
    }
  };

  /** The Hub's reading replaces the ledger's estimate for the one window it reports: frontier models drive `window5h`, while `Helium` drives `heliumWindow5h` so high Helium quota never masks low Carbon/Argon quota. When `claude_pro` is stale, runs one cold-start Haiku header probe. An operator's `low` or `exhausted` holds until that window resets. */
  const syncLiveQuota = async (registry, now = Date.now()) => {
    let updated = false;
    const readings = (await fetchQuota()).quota?.filter((q) => typeof q.remainingFraction === 'number') ?? [];
    const allowlisted = readings.filter((q) => MODEL_ALLOWLIST.includes(q.model));
    const poolReadings = allowlisted.length > 0 ? allowlisted : readings;
    if (poolReadings.length > 0) {
      const frontier = allowlisted.filter((q) => FRONTIER_AGY_MODELS.has(q.model));
      const primaryReadings = frontier.length > 0 ? frontier : poolReadings;
      const reading = primaryReadings.reduce((lowest, q) => (q.remainingFraction < lowest.remainingFraction ? q : lowest));
      const current = liveWindow(registry.quotaPools.antigravity_ultra.window5h, now);
      registry.quotaPools.antigravity_ultra.window5h = { ...current, remainingPct: reading.remainingFraction * 100, resetsAt: reading.resetTime ?? current.resetsAt, lastSyncedAt: new Date(now).toISOString() };
      const helium = allowlisted.filter((q) => HELIUM_AGY_MODELS.has(q.model));
      if (helium.length > 0) {
        const hReading = helium.reduce((lowest, q) => (q.remainingFraction < lowest.remainingFraction ? q : lowest));
        registry.quotaPools.antigravity_ultra.heliumWindow5h = {
          remainingPct: hReading.remainingFraction * 100,
          state: 'normal',
          lowThresholdPct: current.lowThresholdPct,
          resetsAt: hReading.resetTime ?? current.resetsAt,
          lastSyncedAt: new Date(now).toISOString(),
        };
      }
      updated = true;
    }
    if (isClaudeQuotaStale(registry, now)) {
      const claude = await fetchClaudeQuota(now);
      if (claude.quota) {
        const pool = registry.quotaPools.claude_pro;
        if (claude.quota.window5h) pool.window5h = applyClaudeQuotaWindow(pool.window5h, claude.quota.window5h, now);
        if (claude.quota.weekly) pool.weekly = applyClaudeQuotaWindow(pool.weekly, claude.quota.weekly, now);
        pool.lastSyncedAt = new Date(now).toISOString();
        updated = true;
      }
    }
    if (updated) writeRegistry(registry);
    return registry;
  };

  const ladderQuery = async ({ query, phaseId, role, preferredHost, taskHints }) => {
    if (query === 'status') return { output: ladder('status') };
    if (query === 'matrix') return { output: ladder('ready') };
    if (query === 'get_phase') return { output: ladder('brief', requirePhase(phaseId)) };
    if (query === 'validate') return { output: ladder('validate') };
    if (query === 'agy_models_and_quota') {
      const ledger = readJson(LEDGER);
      return { allowedModels: MODEL_ALLOWLIST, dispatches: ledger?.entries?.length ?? 0, ledger: path.relative(root, LEDGER), ...(await fetchQuota()) };
    }
    if (query === 'model_capabilities') {
      const registry = await syncLiveQuota(readRegistry());
      return { models: modelsWithOverrides(registry.capabilityOverrides), registry, quotaNote: 'antigravity_ultra.{window5h,heliumWindow5h} are read live from the Hub, and claude_pro.{window5h,weekly} are synced from Claude statusLine + unified ratelimit headers; antigravity_ultra.weekly stays operator input plus estimates.' };
    }
    if (query === 'match_model') return matchModelForDispatch({ role, phaseId: requirePhase(phaseId), preferredHost, taskHints });
    if (query === 'elephant_checkpoint') return detectElephantCheckpoint(phaseId);
    if (query === 'worker_checkpoint') return detectWorkerCheckpoint(phaseId);
    throw new Error(`Unknown query ${query}.`);
  };

  /** Every phase block of `docs/ladder/phases/*.md`, ordered by `INDEX.md` Matrix rows when present. */
  const ladderBlocks = () => {
    const phasesDir = path.join(root, 'docs', 'ladder', 'phases');
    if (!fs.existsSync(phasesDir) || !fs.statSync(phasesDir).isDirectory()) return [];
    const files = fs.readdirSync(phasesDir).filter((f) => f.endsWith('.md')).sort();
    const byId = new Map();
    for (const file of files) {
      const content = fs.readFileSync(path.join(phasesDir, file), 'utf8');
      for (const block of content.split(/^(?=## Phase `)/m).filter((b) => b.startsWith('## Phase `') && !b.startsWith('## Phase `<'))) {
        const id = /^## Phase `([^`]+)`/.exec(block)?.[1];
        if (id && !byId.has(id)) byId.set(id, block);
      }
    }
    const ordered = [];
    const seen = new Set();
    const indexFile = path.join(root, 'docs', 'ladder', 'INDEX.md');
    if (fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()) {
      for (const row of matrixRowsFromIndex(fs.readFileSync(indexFile, 'utf8'))) {
        const block = byId.get(row.id);
        if (block && !seen.has(row.id)) {
          ordered.push(block);
          seen.add(row.id);
        }
      }
    }
    for (const [id, block] of byId.entries()) {
      if (!seen.has(id)) ordered.push(block);
    }
    return ordered;
  };
  const ladderPhases = () => ladderBlocks().map((block) => ({ id: /^## Phase `([^`]+)`/.exec(block)[1], status: /^\* \*\*Status:\*\* (\S+)/m.exec(block)?.[1] ?? null, block }));
  const phaseIsDone = (id) => ladderPhases().find((p) => p.id === id)?.status === 'DONE';
  /** Without a ladder directory there is nothing to check against, so `ladder note` reports the error. */
  const phaseExists = (id) => !fs.existsSync(path.join(root, 'docs', 'ladder')) || ladderPhases().some((p) => p.id === id);
  const deferTarget = (resolution, id) => resolution.targetPhase ?? resolution.deferTo ?? id;

  /** Deletes other phases' files so they cannot leak into this one. Parallel work keeps its files: a Goldfish reading them, a Worker running from them, or a review waiting on its gate. */
  const purgeOtherPhases = (activeId) => {
    const dir = path.dirname(LOCK);
    if (!fs.existsSync(dir)) return [];
    const keep = new Set([activeId]);
    const locked = readJson(LOCK)?.phaseId;
    if (locked) keep.add(locked);
    for (const { id, status } of ladderPhases()) {
      if (status === 'IN_PROGRESS' || (status !== 'DONE' && fs.existsSync(tmp(`phase-${id}-goldfish-gate.json`)))) keep.add(id);
    }
    const names = fs.readdirSync(dir).filter((f) => f.startsWith('phase-') && ![...keep].some((id) => f.startsWith(`phase-${id}-`)));
    for (const name of names) fs.rmSync(tmp(name), { force: true });
    return names;
  };

  /** Runs `audit:export` for a phase, as `{ auditExport }`, or nothing where the exporter is absent. Never throws: the gate result stands either way. */
  const autoExport = (id, { refreshSlice = false } = {}) => {
    const script = path.join(root, 'scripts', 'export-audit-artifacts.mjs');
    if (!fs.existsSync(script)) return {};
    try {
      if (refreshSlice) ladder('export-slice', id);
    } catch (err) {
      return { auditExport: { ok: false, output: err.message.slice(-500) } };
    }
    const review = `.agent/tmp/${id.toLowerCase()}-external-review.md`;
    const args = [script, '--phase', id, ...(fs.existsSync(path.join(root, review)) ? ['--review', review] : [])];
    const res = spawnSync(process.execPath, args, {
      cwd: root,
      env: { ...process.env, ...env, GRAPHIFY_NO_AUTO_REFRESH: '1' },
      encoding: 'utf8',
      timeout: EXPORT_TIMEOUT_MS,
      maxBuffer: 16 * 1024 * 1024,
    });
    return { auditExport: { ok: res.status === 0, output: `${res.stdout ?? ''}${res.stderr ?? ''}`.trim().split('\n').at(-1) } };
  };

  /** The spec a role acts on. A Worker's handoff outranks the slice, because it carries the resolved spec. */
  const extractPhaseDemand = ({ phaseId, role, taskHints = [] }) => {
    const files = [tmp(`phase-${phaseId}-slice.md`), tmp(`phase-${phaseId}-handoff.md`)];
    const source = (role === 'worker' ? files.reverse() : files).find((file) => fs.existsSync(file));
    const text = source ? fs.readFileSync(source, 'utf8') : (ladderPhases().find((p) => p.id === phaseId)?.block ?? '');
    return demandFromText({ phaseId, role, text, taskHints, hasMutants: fs.existsSync(path.join(root, 'docs', 'audits', `${phaseId}-mutants.json`)) });
  };

  const matchModelForDispatch = ({ role, phaseId, preferredHost, taskHints = [] }, registry = readRegistry()) => {
    if (!CONFIG.roleWeights[role]) throw new Error(`Unknown role ${role}.`);
    return rankModels({ role, demand: extractPhaseDemand({ phaseId, role, taskHints }), models: modelsWithOverrides(registry.capabilityOverrides), preferredHost: preferredHost ?? registry.roleHostPreferences[role], elephantFamily: elephantFamily(registry) });
  };

  /** Matches, then applies the quota gate. An explicit `model` replaces the primary but never skips the gate. */
  const gateDispatch = async ({ role, id, model, preferredHost, taskHints, confirmQuotaDecision, approvedModel }) => {
    const registry = await syncLiveQuota(readRegistry());
    const match = matchModelForDispatch({ role, phaseId: id, preferredHost, taskHints }, registry);
    const primaryMatch = model ? match.fullScorecard.find((entry) => entry.id === model) : match.primaryMatch;
    const gate = evaluateQuotaApprovalGate({ role, phaseId: id, match: { ...match, primaryMatch }, pools: registry.quotaPools, models: modelsWithOverrides(registry.capabilityOverrides), elephantFamily: elephantFamily(registry), confirmQuotaDecision, approvedModel });
    return { ...gate, demand: match.demand, registry };
  };

  /** Records who runs a role, and deducts burn only for a launch. A later launch at the same checkpoint is a new attempt: a failed one never reaches here. */
  const noteDispatch = ({ registry, role, id, selected, checkpoint, launched, extra = {} }) => {
    registry.activeDispatches[role] = { model: selected.id, host: selected.host, family: selected.family, phaseId: id, ts: new Date().toISOString(), ...extra };
    if (launched) {
      const prefix = `${id}:${role}:${checkpoint}:`;
      const attempt = Object.keys(registry.dispatches).filter((key) => key.startsWith(prefix)).length;
      recordDispatchBurn(registry, { dispatchId: `${prefix}${attempt}`, modelId: selected.id, role, models: modelsWithOverrides(registry.capabilityOverrides) });
    }
    writeRegistry(registry);
  };

  const resolveClaudeBin = () =>
    fs.existsSync(path.join(home, '.local', 'bin', 'claude'))
      ? path.join(home, '.local', 'bin', 'claude')
      : 'claude';
  const formatClaudeBin = () => {
    const bin = resolveClaudeBin();
    return bin === 'claude' ? 'claude' : shellQuote(bin);
  };
  const claudeCliModel = (modelId) => CONFIG.modelCapabilities[modelId]?.cliModel ?? modelId;
  const formatClaudeModelArg = (modelId) => {
    const cli = claudeCliModel(modelId);
    return /[^A-Za-z0-9._-]/.test(cli) ? shellQuote(cli) : cli;
  };
  const goldfishTmuxSession = (id) => `ec-goldfish-${id.replace(/[^A-Za-z0-9_-]/g, '-')}`;
  const checkGoldfishSessionAlive =
    isGoldfishSessionAlive ??
    ((id) => {
      if (spawnDetached !== defaultSpawnDetached) return false;
      try {
        return spawnSync('tmux', ['has-session', '-t', goldfishTmuxSession(id)], { stdio: 'ignore' }).status === 0;
      } catch {
        return false;
      }
    });
  const captureAndKillGoldfishTmux = (id) => {
    if (spawnDetached !== defaultSpawnDetached) return;
    const tmuxSession = goldfishTmuxSession(id);
    const logFile = tmp(`phase-${id}-goldfish-claude.log`);
    try {
      const captured = spawnSync('tmux', ['capture-pane', '-t', tmuxSession, '-p', '-J', '-S', '-'], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
      if (captured.status === 0 && captured.stdout) fs.writeFileSync(logFile, captured.stdout);
    } catch {}
    try {
      spawnSync('tmux', ['kill-session', '-t', tmuxSession], { stdio: 'ignore' });
    } catch {}
  };

  /** The pane of a live Claude Goldfish, or null. A test that stubs `spawnDetached` has no pane unless it passes `readGoldfishPane`. */
  const goldfishPane =
    readGoldfishPane ??
    ((tmuxSession) => {
      if (spawnDetached !== defaultSpawnDetached) return null;
      try {
        const captured = spawnSync('tmux', ['capture-pane', '-t', tmuxSession, '-p', '-J'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
        return captured.status === 0 ? captured.stdout : null;
      } catch {
        return null;
      }
    });

  /** Polls the pane for the Remote Control link. Returns null on timeout, never throws. */
  const captureRemoteUrl = async (tmuxSession) => {
    const deadline = Date.now() + CONFIG.remoteUrlTimeoutMs;
    for (;;) {
      const url = extractRemoteUrl(goldfishPane(tmuxSession));
      if (url) return url;
      if (Date.now() >= deadline || (readGoldfishPane === null && spawnDetached !== defaultSpawnDetached)) return null;
      await sleep(CONFIG.remoteUrlPollMs);
    }
  };

  /** Starts a Claude Goldfish detached in a `tmux` PTY: a thin coordinator (`--effort medium` by default) that fans the stages out to `--agents` subagents with asymmetric high/xhigh/max efforts. A review takes many minutes and a dispatch returns at once. `prompt_only` hands the same command to the operator. */
  const launchClaudeGoldfish = async ({ id, model, sessionId, mode, stages, profile, goldfishEffort, remoteControl = true }) => {
    const resolvedEfforts = resolveGoldfishEffort({ id, stages, profile, model, goldfishEffort });
    const prompt = goldfishCoordinatorPrompt({ id, stages });
    const agents = JSON.stringify(goldfishAgents({ id, stages, root, profile, model, goldfishEffort }));
    const claudeBin = resolveClaudeBin();
    const tmuxSession = goldfishTmuxSession(id);
    const claude = [
      'timeout',
      '--foreground',
      '--kill-after=5s',
      `${CONFIG.goldfishTimeoutSeconds}s`,
      claudeBin,
      ...(remoteControl ? ['--remote-control', `Goldfish ${id}`] : []),
      '--setting-sources',
      'project,local',
      '--no-chrome',
      '--permission-mode',
      'acceptEdits',
      '--model',
      claudeCliModel(model),
      '--effort',
      resolvedEfforts.coordinator,
      '--session-id',
      sessionId,
      '--tools',
      GOLDFISH_TOOLS,
      '--allowedTools',
      GOLDFISH_TOOLS,
      '--strict-mcp-config',
      '--agents',
      agents,
      prompt,
    ];
    const log = `.agent/tmp/phase-${id}-goldfish-claude.log`;
    const exit = `.agent/tmp/phase-${id}-goldfish-claude.exit`;
    const inner = `PATH=${shellQuote(`${path.join(home, '.local', 'bin')}:${process.env.PATH ?? ''}`)} CLAUDE_CODE_DISABLE_AUTO_MEMORY=1 DISABLE_AUTOUPDATER=1 EC_GOLDFISH_LOCK_ID=${shellQuote(sessionId)} ${claude.map(shellQuote).join(' ')}; code=$?; tmux capture-pane -t ${shellQuote(tmuxSession)} -p -J -S - > ${shellQuote(log)} 2>/dev/null; echo $code > ${shellQuote(exit)}`;
    const command = `tmux kill-session -t ${shellQuote(tmuxSession)} 2>/dev/null || true; tmux new-session -d -x 160 -y 50 -s ${shellQuote(tmuxSession)} ${doubleQuote(inner)}; code=$?; if [ $code -ne 0 ]; then echo $code > ${shellQuote(exit)}; else tmux set-option -t ${shellQuote(tmuxSession)} history-limit 50000 2>/dev/null || true; fi`;
    const launched = mode !== 'prompt_only';
    recordDispatch({ phaseId: id, role: 'goldfish', model, conversationId: sessionId, mode: launched ? 'claude' : 'prompt_only' });
    if (launched) spawnDetached(command, root);
    const remoteUrl = launched && remoteControl ? await captureRemoteUrl(tmuxSession) : null;
    const link = remoteUrl
      ? {
          operatorLink: `[Goldfish ${id} — Claude Web Live Session](${remoteUrl})`,
          elephantActionRequired: `Print operatorLink to the operator now, as a clickable Markdown link: ${`[Goldfish ${id} — Claude Web Live Session](${remoteUrl})`}`,
        }
      : {};
    return { mode: launched ? 'claude' : 'prompt_only', phaseId: id, model, conversationId: sessionId, remoteUrl, ...link, stages, efforts: resolvedEfforts, prompt, command };
  };

  const dispatchGoldfish = async ({ phaseId, model, mode, preferredHost, taskHints, confirmQuotaDecision, approvedModel, remoteControl, goldfishEffort }) => {
    const id = requirePhase(phaseId);
    if (model !== undefined && model !== null) requireAllowlisted(model);
    if (preferredHost === 'dsh') throw new Error('dsh is a Worker-only host.');
    if (customReadLock(root) !== null) throw new Error('A Goldfish lock is already active; finish it with complete_goldfish or clear it with restore_locks.');
    ladder('export-slice', id);
    const gate = await gateDispatch({ role: 'goldfish', id, model, preferredHost, taskHints, confirmQuotaDecision, approvedModel });
    if (!gate.allowed) return gate.payload;
    const { selected, registry, decision, demand } = gate;
    const onClaude = selected.host === 'claude';
    const sessionId = onClaude ? randomUUID() : undefined;
    const stages = stagesForPhase(id);
    const coldSlice = fs.existsSync(tmp(`phase-${id}-slice-cold.md`));
    const now = Date.now();
    writeJson(LOCK, { phaseId: id, createdAt: new Date(now).toISOString(), expiresAt: new Date(now + CONFIG.goldfishLockTtlMs).toISOString(), model: selected.id, ...(coldSlice ? { coldSlice: true } : {}), ...(sessionId ? { sessionId, stages } : {}) });
    const purged = purgeOtherPhases(id);
    fs.rmSync(tmp(`phase-${id}-goldfish-audit.jsonl`), { force: true });
    fs.rmSync(tmp(`phase-${id}-goldfish-done.json`), { force: true });
    for (const stage of STAGES) fs.rmSync(tmp(`phase-${id}-goldfish-${stage}.md`), { force: true });
    for (const suffix of ['log', 'exit']) fs.rmSync(tmp(`phase-${id}-goldfish-claude.${suffix}`), { force: true });
    const prompt = `Review phase ${id}. Read .agent/tmp/phase-${id}-goldfish-prompt.md and follow it exactly. Write your report where it says.`;
    const started = onClaude
      ? await launchClaudeGoldfish({ id, model: selected.id, sessionId, mode, stages, profile: demand?.profile, goldfishEffort, remoteControl: remoteControl !== false && process.env.EC_GOLDFISH_REMOTE_CONTROL !== '0' })
      : await handoff({ role: 'goldfish', phaseId: id, model: selected.id, prompt, title: `Goldfish ${id}`, mode });
    if (started.remoteUrl) {
      const current = readJson(LOCK);
      if (current?.sessionId === sessionId) writeJson(LOCK, { ...current, remoteUrl: started.remoteUrl });
    }
    noteDispatch({ registry, role: 'goldfish', id, selected, checkpoint: 'STAGE_2_DISPATCH_GOLDFISH', launched: started.mode !== 'prompt_only', extra: onClaude ? { remoteUrl: started.remoteUrl ?? null } : {} });
    return { dispatched: true, lockActive: true, purged, quotaDecision: decision, ...started };
  };

  const newestReport = (id, sinceMs) => {
    const dir = path.dirname(LOCK);
    const pattern = new RegExp(`^phase-${id.replace(/[.]/g, '\\.')}-goldfish(?:-\\d+)?\\.md$`);
    const reports = fs.readdirSync(dir).filter((f) => pattern.test(f)).map((f) => ({ file: path.join(dir, f), mtimeMs: fs.statSync(path.join(dir, f)).mtimeMs }));
    return reports.filter((r) => r.mtimeMs >= sinceMs).sort((a, b) => b.mtimeMs - a.mtimeMs)[0] ?? null;
  };

  /** The dispatch time of the latest Goldfish for a phase, so a gate can be recomputed after its lock is gone. */
  const lastDispatchMs = (id) => {
    const entries = (readJson(LEDGER)?.entries ?? []).filter((e) => e.phaseId === id && e.role === 'goldfish');
    return entries.length > 0 ? Date.parse(entries.at(-1).ts) : null;
  };

  const stagesForPhase = (id) => {
    const promptFile = tmp(`phase-${id}-goldfish-prompt.md`);
    const text = fs.existsSync(promptFile) ? fs.readFileSync(promptFile, 'utf8') : '';
    return resolveGoldfishStages(text);
  };

  /** Joins stage files byte for byte, so compaction in any session cannot rewrite a stage's evidence. */
  const assembleStages = (id, sinceMs, { requireAllStages = false } = {}) => {
    const stages = STAGES.map((stage) => ({ stage, file: tmp(`phase-${id}-goldfish-${stage}.md`) }))
      .filter((s) => fs.existsSync(s.file) && fs.statSync(s.file).mtimeMs >= sinceMs)
      .map((s) => ({ ...s, text: fs.readFileSync(s.file, 'utf8').trim() }));
    if (stages.length === 0) return null;
    const required = requireAllStages ? stagesForPhase(id) : ['G1', 'G2'];
    if (!required.every((stage) => stages.some((s) => s.stage === stage))) return { incomplete: true, required };
    const parsed = stages.map((s) => parseGoldfishReport(s.text));
    const total = (severity) => parsed.reduce((sum, p) => sum + p.counts[severity], 0);
    const body = `${stages.map((s) => s.text).join('\n\n---\n\n')}\n\n---\n\nStage reports joined by \`complete_goldfish\`. Total: ${total('Blocker')} 🔴 Blocker | ${total('Major')} 🟡 Major | ${total('Nit')} 🟢 Nit\n`;
    const first = tmp(`phase-${id}-goldfish.md`);
    const file = fs.existsSync(first) && fs.statSync(first).mtimeMs < sinceMs ? tmp(`phase-${id}-goldfish-2.md`) : first;
    fs.writeFileSync(file, body);
    return { file, text: body, stages: stages.map((s) => s.stage), countsMatch: parsed.every((p) => p.countsMatch) };
  };

  /** Mutants whose `originalSnippet` (or trimmed contiguous changed lines) the report does not quote verbatim, raw, Markdown-pipe-unescaped, or JSON-escaped: a rebuilt-from-memory report misses them. */
  const missingSnippets = (id, text) => {
    const spec = readJson(path.join(root, 'docs', 'audits', `${id}-mutants.json`));
    const mutants = Array.isArray(spec) ? spec : (spec?.mutants ?? []);
    const unescaped = text.replace(/\\\|/g, '|');
    const has = (needle) => typeof needle === 'string' && needle.length > 0 && (text.includes(needle) || unescaped.includes(needle));
    const quoted = (s) => has(s) || (typeof s === 'string' && has(s.replace(/\r?\n/g, '\\n')));
    return mutants
      .filter((m) => {
        const changed = changedSnippetLines(m.originalSnippet, m.mutatedSnippet);
        return !(quoted(m.originalSnippet) || (changed && quoted(changed)));
      })
      .map((m) => m.id);
  };

  /** Evidence citations the live tree contradicts. Line counts and quotes only: a right line with a wrong claim still needs reading. `.agent/` files are regenerated, so their lines move. */
  const unverifiedCitations = (text) => {
    const squeeze = (s) => s.replace(/[`\s]/g, '');
    const flagged = [];
    let finding = null;
    let inEvidence = false;
    for (const line of text.split('\n')) {
      const heading = /^#{2,4} (G[1-5]-\d+)\b/.exec(line);
      if (heading) finding = heading[1];
      if (/^- \*\*Evidence\b/.test(line)) inEvidence = true;
      else if (heading || /^(?:- \*\*|#|---$)/.test(line)) inEvidence = false;
      if (!inEvidence) continue;
      for (const [, rel, first, last, more, backtickQuote, wrappedQuote] of line.matchAll(EVIDENCE_CITATION)) {
        if (rel.startsWith('.agent/')) continue;
        const file = path.join(root, rel);
        const flag = (reason) => flagged.push({ finding, citation: `${rel}:${first}`, reason });
        if (!fs.existsSync(file)) {
          flag('missing-file');
          continue;
        }
        const lines = fs.readFileSync(file, 'utf8').replace(/\n$/, '').split('\n');
        const cited = [first, last, ...more.split(/\D+/)].filter(Boolean).map(Number);
        if (cited.some((n) => n < 1 || n > lines.length)) {
          flag('line-out-of-range');
          continue;
        }
        const quote = backtickQuote ?? wrappedQuote;
        if (quote !== undefined) {
          const head = quote.split(/\.\.\.|…/)[0];
          const rawKey = squeeze(head).slice(0, CITATION_QUOTE_CHARS);
          const trimmedHead = head.trim().replace(/^["'“”‘’]+|["'“”‘’]+$/g, '');
          const trimmedKey = squeeze(trimmedHead).slice(0, CITATION_QUOTE_CHARS);
          const keys = [rawKey, trimmedKey].filter(Boolean);
          const near = lines.slice(Math.max(0, Number(first) - 1 - CITATION_SLACK_LINES), Number(last ?? first) + CITATION_SLACK_LINES);
          const haystack = squeeze(near.join(''));
          if (keys.length === 0 || !keys.some((k) => haystack.includes(k))) flag('quote-not-at-line');
        }
      }
    }
    return flagged;
  };

  /** A breach is an audit line that cannot be read, has no known decision, or was allowed although its path is forbidden. A denial is the guard working. */
  const isBreach = (entry, id, sessionId = null, coldSlice = false) => {
    if (entry === null) return true;
    if (entry.decision === 'deny') return false;
    if (entry.decision !== 'allow') return true;
    let args = null;
    try {
      args = JSON.parse(String(entry.args));
    } catch {
      args = null;
    }
    const hasTarget = args && typeof args === 'object' && Object.keys(args).length > 0;
    const useSession = Boolean(sessionId) && (Boolean(entry.agentType) || !(/^Read$/i.test(String(entry.tool ?? '')) && !hasTarget));
    const breachLock = { phaseId: id, ...(useSession ? { sessionId } : {}), ...(coldSlice ? { coldSlice: true } : {}) };
    // A whole call is rechecked as the guard saw it: a Glob's path and pattern decide together. Truncated args fall back to one path at a time.
    if (args && typeof args === 'object') return customGoldfishDecision({ name: entry.tool, args }, breachLock, root, entry.conversationId, entry.agentType ?? null).decision === 'deny';
    const rawArgs = String(entry.args ?? '');
    const truncatedBeforeGlob = /^(?:Grep|grep_search)$/i.test(String(entry.tool ?? '')) && !/"glob"\s*:/.test(rawArgs);
    return [...rawArgs.matchAll(AUDITED_PATH_ARG)].some(([, key, value]) => {
      const verdict = customGoldfishDecision({ name: entry.tool, args: { [key]: value } }, breachLock, root, entry.conversationId, entry.agentType ?? null);
      if (verdict.decision !== 'deny') return false;
      // When an allowed Grep's serialized args were truncated before `glob`, replaying `{ path }` alone lacks `glob` on glob-narrowable roots (`.`, `docs/audits`).
      if (truncatedBeforeGlob && key === 'path' && verdict.rule === 'search-root') {
        const rel = path.relative(root, path.resolve(root, value)).replace(/\\/g, '/').replace(/^\.\//, '');
        if (rel === '' || rel === '.' || rel === 'docs/audits') return false;
      }
      return true;
    });
  };

  const readAudit = (file) => {
    if (!fs.existsSync(file)) return [];
    return fs.readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    });
  };

  /** A failed Claude Goldfish leaves an exit code or quota error. Always clears the lock, kills the tmux session, refunds burn if no stage report was written, and marks the window on quota exhaustion. */
  const claudeGoldfishFailure = (id, notReady) => {
    const exit = readJson(tmp(`phase-${id}-goldfish-claude.exit`));
    const logFile = tmp(`phase-${id}-goldfish-claude.log`);
    const log = fs.existsSync(logFile) ? fs.readFileSync(logFile, 'utf8') : '';
    const quotaHit = QUOTA_ERROR.test(log);
    if ((exit === null || exit === 0) && !quotaHit) return null;
    captureAndKillGoldfishTmux(id);
    fs.rmSync(tmp(`phase-${id}-goldfish-done.json`), { force: true });
    fs.rmSync(LOCK, { force: true });
    const registry = readRegistry();
    const models = modelsWithOverrides(registry.capabilityOverrides);
    const prefix = `${id}:goldfish:STAGE_2_DISPATCH_GOLDFISH:`;
    const latestDispatchKey = Object.keys(registry.dispatches).filter((key) => key.startsWith(prefix)).at(-1);
    const modelId = registry.activeDispatches.goldfish?.model ?? (latestDispatchKey ? registry.dispatches[latestDispatchKey]?.modelId : null);
    const hasStageFiles = STAGES.some((stage) => fs.existsSync(tmp(`phase-${id}-goldfish-${stage}.md`)));
    if (!hasStageFiles && latestDispatchKey) {
      const entry = registry.dispatches[latestDispatchKey];
      const model = models[entry.modelId];
      if (model) {
        const pool = registry.quotaPools[model.quotaPool];
        for (const [name, { burnKey }] of Object.entries(CONFIG.windows)) {
          pool[name].remainingPct = Math.min(100, Number((pool[name].remainingPct + model.estBurn.goldfish[burnKey]).toFixed(4)));
        }
      }
      delete registry.dispatches[latestDispatchKey];
      delete registry.activeDispatches.goldfish;
      writeRegistry(registry);
    }
    if (!quotaHit) {
      const burst = BURST_LIMIT.test(log) ? ' Its log shows a per-minute rate limit, which leaves the plan windows untouched; dispatch again.' : '';
      return { ...notReady(`The Claude Goldfish exited ${exit}; see ${path.relative(root, logFile)}.${burst}`), lockActive: false, ...(burst ? { burstLimited: true } : {}) };
    }
    registry.quotaPools[models[modelId].quotaPool][/week/i.test(log) ? 'weekly' : 'window5h'].state = 'exhausted';
    writeRegistry(registry);
    const match = matchModelForDispatch({ role: 'goldfish', phaseId: id, preferredHost: 'claude' }, registry);
    const primaryMatch = match.fullScorecard.find((entry) => entry.id === modelId);
    return { lockActive: false, ...evaluateQuotaApprovalGate({ role: 'goldfish', phaseId: id, match: { ...match, primaryMatch }, pools: registry.quotaPools, models, elephantFamily: elephantFamily(registry) }).payload };
  };

  /** Token usage of a Claude Goldfish from its transcripts: the coordinator's, each stage's (`subagents/agent-*.meta.json` names its `agentType`), and the total. Null when the transcript is absent. */
  const goldfishUsage = (id, lock) => {
    const sessionId = lock?.sessionId ?? (readJson(LEDGER)?.entries ?? []).filter((e) => e.phaseId === id && e.role === 'goldfish' && e.mode === 'claude').at(-1)?.conversationId;
    if (!sessionId || !ID_PATTERN.test(sessionId)) return null;
    const dir = path.join(home, '.claude', 'projects', root.replace(/[^A-Za-z0-9]/g, '-'));
    const main = path.join(dir, `${sessionId}.jsonl`);
    if (!fs.existsSync(main)) return null;
    const add = (a, b) => ({ input: a.input + b.input, cacheCreate: a.cacheCreate + b.cacheCreate, cacheRead: a.cacheRead + b.cacheRead, output: a.output + b.output, messages: a.messages + b.messages });
    const coordinator = transcriptUsage(fs.readFileSync(main, 'utf8'));
    const perStage = {};
    const subagents = path.join(dir, sessionId, 'subagents');
    for (const file of fs.existsSync(subagents) ? fs.readdirSync(subagents).filter((f) => /^agent-[\w-]+\.jsonl$/.test(f)).sort() : []) {
      const meta = readJson(path.join(subagents, file.replace(/\.jsonl$/, '.meta.json')));
      const stage = /^goldfish-g([1-5])$/.exec(meta?.agentType ?? '');
      const key = stage ? `G${stage[1]}` : String(meta?.agentType ?? 'unknown');
      const usage = transcriptUsage(fs.readFileSync(path.join(subagents, file), 'utf8'));
      perStage[key] = perStage[key] ? add(perStage[key], usage) : usage;
    }
    const total = Object.values(perStage).reduce(add, coordinator);
    return { sessionId, coordinator, perStage, total };
  };

  const completeGoldfish = ({ phaseId }) => {
    const id = requirePhase(phaseId);
    const lock = readJson(LOCK);
    if (lock && lock.phaseId !== id) throw new Error(`The active Goldfish lock is for ${lock.phaseId}, not ${id}.`);
    const dispatchedAt = lock ? Date.parse(lock.createdAt) : lastDispatchMs(id);
    if (dispatchedAt === null) throw new Error(`No Goldfish dispatch is recorded for ${id}.`);
    // File times come from a coarse kernel clock that can read a few ms behind `Date.now()`.
    const since = dispatchedAt - MTIME_SLACK_MS;
    const notReady = (detail) => ({ status: 'not_ready', phaseId: id, lockActive: Boolean(lock), detail });
    const liveClaudePty = Boolean(lock?.sessionId) && !fs.existsSync(tmp(`phase-${id}-goldfish-claude.exit`));
    const sessionAlive = Boolean(lock?.sessionId) && checkGoldfishSessionAlive(id);
    const doneFile = tmp(`phase-${id}-goldfish-done.json`);
    const doneExists = fs.existsSync(doneFile) && fs.statSync(doneFile).mtimeMs >= since;
    if (sessionAlive && !doneExists) {
      return claudeGoldfishFailure(id, notReady) ?? notReady('Waiting for the live Claude Goldfish turn to stop (goldfish-done.json).');
    }
    const logFile = path.join(root, 'docs', 'logs', 'GOLDFISH-LOG.md');
    const logUpdated = fs.existsSync(logFile) && fs.statSync(logFile).mtimeMs >= since && fs.readFileSync(logFile, 'utf8').includes(id);
    const single = newestReport(id, since);
    const assembled = single && !STAGES.some((stage) => fs.existsSync(tmp(`phase-${id}-goldfish-${stage}.md`)) && fs.statSync(tmp(`phase-${id}-goldfish-${stage}.md`)).mtimeMs >= since)
      ? null
      : assembleStages(id, since, { requireAllStages: liveClaudePty || sessionAlive || doneExists });
    if (assembled?.incomplete) {
      return notReady(
        doneExists
          ? `Claude turn stopped before writing all required stage reports (${assembled.required.join(', ')}).`
          : `${assembled.required.join(', ')} stage reports are required.`,
      );
    }
    if (!assembled && !single) {
      return claudeGoldfishFailure(id, notReady) ?? notReady(doneExists ? 'Claude turn stopped before writing any report.' : 'No report newer than the dispatch exists yet.');
    }
    if ((liveClaudePty || sessionAlive || doneExists) && assembled && !logUpdated) {
      return notReady('Waiting for GOLDFISH-LOG.md entry from the live Claude session.');
    }
    const reportFile = assembled?.file ?? single.file;
    const reportText = assembled?.text ?? fs.readFileSync(single.file, 'utf8');

    const claudeSessionId = lock?.sessionId ?? (readJson(LEDGER)?.entries ?? []).filter((e) => e.phaseId === id && e.role === 'goldfish' && e.mode === 'claude').at(-1)?.conversationId ?? null;
    const coldSlice = Boolean(lock?.coldSlice ?? fs.existsSync(tmp(`phase-${id}-slice-cold.md`)));
    const audit = readAudit(tmp(`phase-${id}-goldfish-audit.jsonl`));
    const violations = audit.filter((e) => e?.decision !== 'allow');
    const breaches = audit.filter((e) => isBreach(e, id, claudeSessionId, coldSlice));
    const parsed = parseGoldfishReport(reportText);
    const countsMatch = assembled?.countsMatch ?? parsed.countsMatch;
    const snippets = missingSnippets(id, reportText);
    const citations = unverifiedCitations(reportText);
    const auditClean = audit.length > 0 && violations.length === 0;
    const summarize = (e) => ({ tool: e?.tool ?? null, rule: e?.rule ?? null, args: e?.args ?? null });
    const gate = {
      phaseId: id,
      report: path.relative(root, reportFile),
      stages: assembled?.stages ?? [],
      auditClean,
      auditEntries: audit.length,
      violations: violations.map(summarize),
      breaches: breaches.map(summarize),
      logUpdated,
      findings: parsed.findings,
      unparsed: parsed.unparsed,
      counts: parsed.counts,
      declared: parsed.declared,
      countsMatch,
      missingSnippets: snippets,
      unverifiedCitations: citations,
      passed: auditClean && logUpdated && parsed.unparsed === 0 && countsMatch && snippets.length === 0 && citations.length === 0,
      requiresOperatorApproval: !auditClean || parsed.unparsed > 0 || !countsMatch || snippets.length > 0 || citations.length > 0 || parsed.counts.Blocker + parsed.counts.Major > 0,
    };
    const usage = goldfishUsage(id, lock);
    if (usage) {
      gate.usage = usage;
      const registry = readRegistry();
      const key = Object.keys(registry.dispatches).filter((k) => k.startsWith(`${id}:goldfish:STAGE_2_DISPATCH_GOLDFISH:`)).at(-1);
      if (key) {
        registry.dispatches[key] = { ...registry.dispatches[key], usage: usage.total };
        writeRegistry(registry);
      }
    }
    writeJson(tmp(`phase-${id}-goldfish-gate.json`), gate);
    captureAndKillGoldfishTmux(id);
    fs.rmSync(doneFile, { force: true });
    fs.rmSync(LOCK, { force: true });
    fs.rmSync(tmp(`phase-${id}-goldfish-resolution.json`), { force: true });
    return { status: 'complete', lockActive: false, ...gate, ...autoExport(id) };
  };

  const hasVerifiableRejectEvidence = (note) => {
    const text = String(note ?? '');
    for (const m of text.matchAll(/\bcounter-test:\s*`?(tests\/[A-Za-z0-9._/-]+)`?/gi)) {
      const rel = m[1];
      if (!rel || rel.split('/').includes('..')) continue;
      const abs = path.join(root, rel);
      try {
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) return true;
      } catch {
        // continue
      }
    }
    for (const [, rel, first, last, more] of text.matchAll(EVIDENCE_CITATION)) {
      if (!rel || rel.split('/').includes('..')) continue;
      const abs = path.join(root, rel);
      try {
        if (!fs.existsSync(abs) || !fs.statSync(abs).isFile()) continue;
        const lines = fs.readFileSync(abs, 'utf8').replace(/\n$/, '').split('\n');
        const cited = [first, last, ...more.split(/\D+/)].filter(Boolean).map(Number);
        if (cited.length > 0 && cited.every((n) => n >= 1 && n <= lines.length)) return true;
      } catch {
        // continue
      }
    }
    return false;
  };

  const resolveGoldfish = ({ phaseId, resolutions, operatorApproved = false }) => {
    const id = requirePhase(phaseId);
    const gate = readJson(tmp(`phase-${id}-goldfish-gate.json`));
    if (!gate) throw new Error(`Run complete_goldfish for ${id} first.`);
    if (!Array.isArray(resolutions) || (resolutions.length === 0 && gate.findings.length > 0)) throw new Error('resolutions must list at least one finding.');
    const known = new Set(gate.findings.map((f) => f.id));
    for (const r of resolutions) {
      if (!known.has(r?.finding)) throw new Error(`${r?.finding} is not a finding in the report.`);
      if (!['FIX', 'DEFER', 'REJECT'].includes(r.decision)) throw new Error(`${r.finding}: decision must be FIX, DEFER or REJECT.`);
      if (typeof r.note !== 'string' || !r.note.trim()) throw new Error(`${r.finding}: a note is required.`);
      if (r.decision === 'DEFER' && !phaseExists(requirePhase(deferTarget(r, id)))) throw new Error(`${r.finding}: DEFER target ${deferTarget(r, id)} is not in the ladder.`);
      const severity = gate.findings.find((f) => f.id === r.finding)?.severity;
      if (r.decision === 'REJECT' && (severity === 'Blocker' || severity === 'Major') && !hasVerifiableRejectEvidence(r.note)) {
        throw new Error(`${r.finding}: REJECT of a ${severity} finding requires a verifiable on-disk <file>:<line> citation or an existing counter-test: tests/... file path in note.`);
      }
    }
    const table = resolutions.map((r) => ({ ...r, severity: gate.findings.find((f) => f.id === r.finding).severity }));
    const prev = readJson(tmp(`phase-${id}-goldfish-resolution.json`));
    const prevTable = Array.isArray(prev?.resolutions) ? prev.resolutions : [];
    const prevIds = (decision) => prevTable.filter((r) => r.decision === decision);
    const prevSummary = [
      prevIds('FIX').length > 0 ? `FIX ${prevIds('FIX').map((r) => r.finding).join(', ')}` : null,
      ...prevIds('REJECT').map((r) => `REJECT ${r.finding}: ${r.note}`),
    ].filter(Boolean);
    const prevNotes = new Set([
      ...prevIds('DEFER').map((r) => {
        const target = deferTarget(r, id);
        return `${target}::Goldfish ${r.finding} ${r.severity} DEFER${target === id ? '' : ` from ${id}`}: ${r.note}`;
      }),
      ...(prevSummary.length > 0 ? [`${id}::Goldfish resolved: ${prevSummary.join('; ')}`] : []),
    ]);
    const appendNoteIfAbsent = (target, text) => {
      const existingBlock = ladderPhases().find((p) => p.id === target)?.block ?? '';
      if (prevNotes.has(`${target}::${text}`) || existingBlock.includes(text)) return;
      ladder('note', target, text);
      prevNotes.add(`${target}::${text}`);
    };
    const ids = (decision) => table.filter((r) => r.decision === decision);
    for (const r of ids('DEFER')) {
      const target = deferTarget(r, id);
      appendNoteIfAbsent(target, `Goldfish ${r.finding} ${r.severity} DEFER${target === id ? '' : ` from ${id}`}: ${r.note}`);
    }
    const summary = [
      ids('FIX').length > 0 ? `FIX ${ids('FIX').map((r) => r.finding).join(', ')}` : null,
      ...ids('REJECT').map((r) => `REJECT ${r.finding}: ${r.note}`),
    ].filter(Boolean);
    if (summary.length > 0) appendNoteIfAbsent(id, `Goldfish resolved: ${summary.join('; ')}`);
    const registry = readRegistry();
    const homoModel = registry.activeDispatches.goldfish?.family === elephantFamily(registry);
    const requiresOperatorApproval = homoModel || resolutions.some((r) => r.decision !== 'FIX') || !gate.auditClean || gate.missingSnippets?.length > 0 || gate.unverifiedCitations?.length > 0;
    const record = { phaseId: id, resolutions: table, requiresOperatorApproval, operatorApproved: Boolean(operatorApproved), ...(homoModel ? { reason: 'homo-model-elephant-goldfish' } : {}) };
    writeJson(tmp(`phase-${id}-goldfish-resolution.json`), record);
    return { ...record, ...autoExport(id, { refreshSlice: true }) };
  };

  const workerBlockers = (id) => {
    const reasons = [];
    const gate = readJson(tmp(`phase-${id}-goldfish-gate.json`));
    if (customReadLock(root) !== null) reasons.push('A Goldfish lock is active.');
    if (!gate) return [...reasons, `complete_goldfish has not run for ${id}.`];
    const resolution = readJson(tmp(`phase-${id}-goldfish-resolution.json`));
    const approved = resolution?.operatorApproved === true;
    if (!gate.auditEntries || gate.breaches?.length !== 0) reasons.push('The Goldfish audit is missing or holds a breach.');
    else if (!gate.auditClean && !approved) reasons.push('Denied calls in the Goldfish audit need operator approval.');
    if (!gate.logUpdated) reasons.push('GOLDFISH-LOG.md has no entry from this review.');
    if (gate.unparsed > 0) reasons.push(`${gate.unparsed} report heading(s) have no recognised severity.`);
    if (gate.countsMatch !== true) reasons.push('The report\'s declared counts are absent or disagree with its findings.');
    if (gate.missingSnippets?.length > 0 && !approved) reasons.push(`The report does not quote mutants ${gate.missingSnippets.join(', ')} verbatim; this needs operator approval.`);
    if (gate.unverifiedCitations?.length > 0 && !approved) reasons.push(`The report has ${gate.unverifiedCitations.length} Evidence citation(s) the tree contradicts; this needs operator approval.`);
    const resolved = new Set((resolution?.resolutions ?? []).map((r) => r.finding));
    const open = gate.findings.filter((f) => f.severity !== 'Nit' && !resolved.has(f.id)).map((f) => f.id);
    if (open.length > 0) reasons.push(`Unresolved Blocker or Major findings: ${open.join(', ')}.`);
    if (resolution?.requiresOperatorApproval && !approved) reasons.push(resolution.reason === 'homo-model-elephant-goldfish' ? 'The Elephant and Goldfish share a model family; this needs operator approval.' : 'A REJECT or DEFER needs operator approval.');
    const dirty = srcStatus();
    if (dirty) {
      const { status, checkpoint } = detectWorkerCheckpoint(id);
      const resumingDirtyWork = checkpoint === 'W2_IMPL_IN_PROGRESS' && (status === 'IN_PROGRESS' || status === 'BLOCKED');
      if (!resumingDirtyWork) reasons.push(`src/ is not clean:\n${dirty}`);
    }
    return reasons;
  };

  const workerTmuxSession = (id) => `ec-worker-${id.replace(/[^A-Za-z0-9_-]/g, '-')}`;

  const buildDshWorkerPrompt = ({ id, checkpoint, profile }) => [
    `Execute phase ${id}.${checkpoint === 'W1_START_AND_BASELINE' ? '' : ` Resume from ${checkpoint}: continue the work in the tree or the \`WIP ${id}\` stash, and revert nothing.`}`,
    `1. Run \`npx tsx scripts/ladder.ts start ${id} --no-clip\` (when at \`W1_START_AND_BASELINE\`), then read \`.agent/tmp/phase-${id}-handoff.md\` in full and follow it and \`AGENTS.md\` exactly. \`.agent/tmp/phase-${id}-handoff.md\` is your sole specification input.`,
    `2. NEVER read, grep, search, or edit \`docs/ladder/\` directly even at \`W4\` closeout (\`dsh\` has no \`PreToolUse\` hook, so \`complete_worker\` verifies \`docs/ladder/\` post-hoc against \`baseHead\` and fails on any non-CLI edit). Check phase status exclusively via \`npx tsx scripts/ladder.ts status --no-clip\` and change ladder state strictly via \`npx tsx scripts/ladder.ts <start|note|status-set|done> ... --no-clip\`.`,
    `3. NEVER call \`web_search\` or \`web_fetch\` (all network search/fetch backends are disabled in profile \`${profile}\`).`,
    `4. You run in a WSL2-native shell (there is no \`BypassSandbox\` parameter). Because stdio MCP tool calls have a 120 s timeout ceiling, ALWAYS run long gates (\`bash scripts/test-gpu.sh\`, \`timeout 20m npm run test:long:rtx\`, \`npm run mutation:verify\`, \`npm run mutation:baseline\`, \`npm run mutation:hardened\`, \`npm run graph:semantic\`, \`npm run browser:up\`, \`node scripts/cdp-visual-check.mjs\`, \`npm run browser:down\`) via bash with explicit \`timeout: 1200000\` (20 min) on the bash tool call and scratch logs in \`/tmp/ec-*.log\` (never pipe through \`| tail\`), never via MCP.`,
    `5. ANY single red assertion or non-zero exit in \`npm test\`, \`bash scripts/test-gpu.sh\`, \`npm run test:long:rtx\`, or any phase-specific \`npm run test:long:rtx:*\` subset is a mandatory gate stop: record measured values via \`npx tsx scripts/ladder.ts note ${id} "..." --no-clip\`, append friction to \`docs/logs/WORKER-LOG.md\`, run \`npx tsx scripts/ladder.ts status-set ${id} BLOCKED --no-clip\`, and stop without committing — NEVER run \`ladder done ${id}\` with a "documented miss".`,
    `6. Never read \`~/.dsh/\`, never stage \`cordis.patch.yml\` or \`.dsh/\`, and ensure zero host user-home path literals enter any tracked file, test, comment, or log.`,
  ].join('\n');

  const dispatchWorker = async ({ phaseId, model, mode, preferredHost, taskHints, confirmQuotaDecision, approvedModel }) => {
    const id = requirePhase(phaseId);
    if (model !== undefined && model !== null) requireAllowlisted(model);
    const blockers = workerBlockers(id);
    if (blockers.length > 0) return { dispatched: false, phaseId: id, blockers };
    ladder('handoff', id);
    const gate = await gateDispatch({ role: 'worker', id, model, preferredHost, taskHints, confirmQuotaDecision, approvedModel });
    if (!gate.allowed) return gate.payload;
    const { selected, registry, decision } = gate;
    const { checkpoint } = detectWorkerCheckpoint(id);
    const baseHead = gitOutput('rev-parse', 'HEAD') || null;
    const prompt = `Execute phase ${id}. Read .agent/tmp/phase-${id}-handoff.md and follow it exactly.${checkpoint === 'W1_START_AND_BASELINE' ? '' : ` Resume from ${checkpoint}: continue the work in the tree or the \`WIP ${id}\` stash, and revert nothing.`}`;
    if (selected.host === 'claude') {
      recordDispatch({ phaseId: id, role: 'worker', model: selected.id, conversationId: null, mode: 'prompt_only' });
      noteDispatch({ registry, role: 'worker', id, selected, checkpoint, launched: false, extra: { baseHead } });
      return { dispatched: true, quotaDecision: decision, mode: 'prompt_only', host: 'claude', phaseId: id, model: selected.id, conversationId: null, checkpoint, baseHead, prompt, command: `${formatClaudeBin()} --remote-control ${shellQuote(`Worker ${id}`)} --model ${formatClaudeModelArg(selected.id)} ${shellQuote(prompt)}` };
    }
    if (selected.host === 'dsh') {
      const rawProfile = typeof env?.EC_DSH_PROFILE === 'string' && env.EC_DSH_PROFILE.trim() ? env.EC_DSH_PROFILE.trim() : CONFIG.dshWorkerProfile;
      if (!ID_PATTERN.test(rawProfile)) throw new Error(`Invalid dsh profile ${rawProfile}.`);
      const profile = rawProfile;
      const tmuxSession = workerTmuxSession(id);
      const handoffPath = `.agent/tmp/phase-${id}-handoff.md`;
      const promptPath = `.agent/tmp/phase-${id}-worker-prompt.txt`;
      const logPath = `/tmp/ec-worker-${id}.log`;
      const exitPath = `.agent/tmp/phase-${id}-worker-dsh.exit`;
      const dshPrompt = buildDshWorkerPrompt({ id, checkpoint, profile });
      fs.mkdirSync(path.dirname(tmp(`phase-${id}-worker-prompt.txt`)), { recursive: true });
      fs.writeFileSync(tmp(`phase-${id}-worker-prompt.txt`), `${dshPrompt}\n`, 'utf8');
      fs.rmSync(tmp(`phase-${id}-worker-dsh.exit`), { force: true });
      const dshPath = `${path.dirname(process.execPath)}:${path.join(home, '.local', 'bin')}:${env?.PATH ?? process.env.PATH ?? ''}`;
      const inner = `export GRAPHIFY_NO_AUTO_REFRESH=1; export NODE_OPTIONS="--max-old-space-size=8192"; export PATH=${shellQuote(dshPath)}; set -o pipefail; dsh --profile ${profile} --permission-mode danger-full-access - < ${promptPath} 2>&1 | tee ${logPath}; echo $? > ${exitPath}`;
      const launchCommand = `tmux kill-session -t ${shellQuote(tmuxSession)} 2>/dev/null || true; tmux new-session -d -x 160 -y 50 -s ${shellQuote(tmuxSession)} ${doubleQuote(inner)}; tmux set-option -t ${shellQuote(tmuxSession)} history-limit 50000 2>/dev/null || true`;
      const requestedMode = mode === 'prompt_only' ? 'prompt_only' : 'desktop';
      const rawDshWeb = requestedMode === 'desktop' ? checkDshWeb() : { running: false, pid: null };
      const dshWeb = typeof rawDshWeb === 'boolean' ? { running: rawDshWeb, pid: null } : { running: Boolean(rawDshWeb?.running), pid: rawDshWeb?.pid ?? null };
      const autoDowngraded = requestedMode === 'desktop' && dshWeb.running;
      const effectiveMode = autoDowngraded ? 'prompt_only' : requestedMode;
      const launched = effectiveMode === 'desktop';
      recordDispatch({ phaseId: id, role: 'worker', model: selected.id, conversationId: tmuxSession, mode: launched ? 'dsh' : 'prompt_only' });
      if (launched) spawnDetached(launchCommand, root);
      noteDispatch({
        registry,
        role: 'worker',
        id,
        selected,
        checkpoint,
        launched,
        extra: { mode: effectiveMode, baseHead, profile, tmuxSession, handoffPath, promptPath, logPath },
      });
      const autoPromptOnlyReason = autoDowngraded
        ? `dsh web is running${dshWeb.pid ? ` (pid ${dshWeb.pid})` : ''}; downgraded desktop launch to prompt_only to avoid concurrent dsh profile/session collisions.`
        : null;
      return {
        dispatched: true,
        quotaDecision: decision,
        checkpoint,
        mode: effectiveMode,
        ...(autoDowngraded
          ? {
              requestedMode: 'desktop',
              autoDowngradedToPromptOnly: true,
              dshWebPid: dshWeb.pid ?? null,
              autoPromptOnlyReason,
            }
          : {}),
        host: 'dsh',
        phaseId: id,
        model: selected.id,
        profile,
        tmuxSession,
        handoffPath,
        promptPath,
        logPath,
        baseHead,
        launchCommand,
        prompt: dshPrompt,
      };
    }
    const started = await handoff({ role: 'worker', phaseId: id, model: selected.id, prompt, title: `Worker ${id}`, mode });
    noteDispatch({ registry, role: 'worker', id, selected, checkpoint, launched: started.mode === 'desktop', extra: { baseHead } });
    return { dispatched: true, quotaDecision: decision, checkpoint, baseHead, ...started };
  };

  const dispatchElephant = async ({ phaseId, model, mode, preferredHost, taskHints, confirmQuotaDecision, approvedModel }) => {
    const id = requirePhase(phaseId);
    if (model !== undefined && model !== null) requireAllowlisted(model);
    if (preferredHost === 'dsh') throw new Error('dsh is a Worker-only host.');
    const gate = await gateDispatch({ role: 'elephant', id, model, preferredHost, taskHints, confirmQuotaDecision, approvedModel });
    if (!gate.allowed) return gate.payload;
    const { selected, registry, decision } = gate;
    const { checkpoint } = detectElephantCheckpoint(id);
    const prompt = `Act as the Elephant for phase ${id}, resuming at ${checkpoint}. Read ${ELEPHANT_CONTRACT} and continue from that stage.`;
    if (selected.host === 'claude') {
      recordDispatch({ phaseId: id, role: 'elephant', model: selected.id, conversationId: null, mode: 'prompt_only' });
      noteDispatch({ registry, role: 'elephant', id, selected, checkpoint, launched: false });
      return { dispatched: true, quotaDecision: decision, mode: 'prompt_only', host: 'claude', phaseId: id, model: selected.id, conversationId: null, checkpoint, prompt, command: `${formatClaudeBin()} --remote-control ${shellQuote(`Elephant ${id}`)} --model ${formatClaudeModelArg(selected.id)} ${shellQuote(prompt)}` };
    }
    const started = await handoff({ role: 'elephant', phaseId: id, model: selected.id, prompt, title: `Elephant ${id}`, mode });
    noteDispatch({ registry, role: 'elephant', id, selected, checkpoint, launched: started.mode === 'desktop' });
    return { dispatched: true, quotaDecision: decision, checkpoint, ...started };
  };

  const dispatchRole = ({ role, ...input }) => {
    const dispatchers = { elephant: dispatchElephant, goldfish: dispatchGoldfish, worker: dispatchWorker };
    if (!dispatchers[role]) throw new Error(`Unknown role ${role}.`);
    return dispatchers[role](input);
  };

  /** Where the loop stands for a phase, from files and the ladder, so a new Elephant on either host can resume. */
  const detectElephantCheckpoint = (phaseId) => {
    const id = requirePhase(phaseId);
    const phase = ladderPhases().find((p) => p.id === id);
    const base = { phaseId: id, status: phase?.status ?? null };
    if (base.status === 'DONE') {
      const logFile = path.join(root, 'docs', 'logs', 'ELEPHANT-LOG.md');
      const marker = `Drift audit of ${id}`;
      const audited = ladderBlocks().some((block) => block.includes(marker)) || (fs.existsSync(logFile) && fs.readFileSync(logFile, 'utf8').includes(marker));
      return { ...base, checkpoint: 'STAGE_5_DRIFT_AUDIT', audited };
    }
    if (base.status === 'IN_PROGRESS') return { ...base, checkpoint: 'STAGE_4_DISPATCH_WORKER', workerRunning: true };
    if (customReadLock(root)?.phaseId === id) return { ...base, checkpoint: 'STAGE_2_DISPATCH_GOLDFISH', reviewRunning: true };
    const present = (name) => fs.existsSync(tmp(`phase-${id}-${name}`));
    if (present('handoff.md') || (present('goldfish-gate.json') && present('goldfish-resolution.json'))) return { ...base, checkpoint: 'STAGE_4_DISPATCH_WORKER', workerRunning: false };
    if (present('goldfish-gate.json')) return { ...base, checkpoint: 'STAGE_3_RESOLVE_GOLDFISH' };
    return { ...base, checkpoint: /Code-fit pass/.test(phase?.block ?? '') ? 'STAGE_2_DISPATCH_GOLDFISH' : 'STAGE_1_SPEC_AND_CODEFIT' };
  };

  const gitOutput = (...args) => {
    const res = spawnSync('git', ['--no-optional-locks', ...args], { cwd: root, encoding: 'utf8' });
    return res.status === 0 ? res.stdout.trim() : '';
  };

  const isWorkflowMetadataPath = (file) =>
    file.startsWith('docs/ladder/') ||
    file === 'docs/ROADMAP.md' ||
    file.startsWith('docs/logs/') ||
    file.startsWith('docs/generated/') ||
    /^docs\/audits\/[^/]+-mutants\.json$/.test(file) ||
    file.startsWith('graphify-out/') ||
    file === 'README.md' ||
    file === '.claudeignore';

  const isWorkflowMetadataOnlyCommit = (sha) => {
    const files = gitOutput('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha).split('\n').filter(Boolean);
    return files.length > 0 && files.every(isWorkflowMetadataPath);
  };

  /** True when git history holds a Worker-authored commit for `id`, ignoring workflow-metadata-only commits and (when `baseHead === null`) pre-dispatch `docs(<ID>): ...` commits. */
  const hasWorkerCommit = (id) => {
    const activeWorker = readRegistry().activeDispatches?.worker;
    const rawBase = activeWorker?.phaseId === id ? activeWorker.baseHead : null;
    const baseHead = rawBase && /^[0-9a-f]{7,40}$/i.test(String(rawBase)) && gitOutput('rev-parse', '--verify', `${rawBase}^{commit}`) !== '' ? String(rawBase) : null;
    if (baseHead) {
      const shas = gitOutput('log', '--format=%H', '--fixed-strings', `--grep=(${id})`, `${baseHead}..HEAD`).split('\n').map((s) => s.trim()).filter(Boolean);
      return shas.some((sha) => !isWorkflowMetadataOnlyCommit(sha));
    }
    const lines = gitOutput('log', '--format=%H %s', '--fixed-strings', `--grep=(${id})`).split('\n').filter((line) => line.trim() !== '');
    for (const line of lines) {
      const spaceIdx = line.indexOf(' ');
      const sha = spaceIdx === -1 ? line : line.slice(0, spaceIdx);
      const subject = spaceIdx === -1 ? '' : line.slice(spaceIdx + 1);
      if (isWorkflowMetadataOnlyCommit(sha)) continue;
      if (!/^docs\(/i.test(subject)) return true;
      const files = gitOutput('diff-tree', '--no-commit-id', '--name-only', '-r', '--root', sha).split('\n').filter(Boolean);
      if (files.some((file) => !file.startsWith('docs/') && !file.startsWith('graphify-out/'))) return true;
    }
    return false;
  };

  /** Where a Worker stands. Dirty work or a `WIP <ID>` stash is continued, never reverted (Worker Contract item 3). */
  const detectWorkerCheckpoint = (phaseId) => {
    const id = requirePhase(phaseId);
    const status = ladderPhases().find((p) => p.id === id)?.status ?? null;
    const base = { phaseId: id, status };
    if (status === 'DONE') return { ...base, checkpoint: 'W4_CLOSEOUT' };
    const dirty = gitOutput('status', '--porcelain', '--', 'src/', 'tests/') !== '';
    const stashed = gitOutput('stash', 'list', '--fixed-strings', `--grep=WIP ${id}`) !== '';
    if (status !== 'IN_PROGRESS' && status !== 'BLOCKED' && !stashed) return { ...base, checkpoint: 'W1_START_AND_BASELINE' };
    if (dirty || stashed) return { ...base, checkpoint: 'W2_IMPL_IN_PROGRESS', dirty, stashed };
    if (!hasWorkerCommit(id)) return { ...base, checkpoint: 'W1_START_AND_BASELINE' };
    const failures = mutationGate(id).result?.failures ?? ['unreadable mutation gate'];
    return { ...base, checkpoint: failures.length > 0 ? 'W3_MUTATION_GATE' : 'W4_CLOSEOUT', failures };
  };

  const switchRole = ({ role, host }) => {
    if (!CONFIG.roleWeights[role]) throw new Error(`Unknown role ${role}.`);
    if (!HOSTS.includes(host)) throw new Error(`Unknown host ${host}.`);
    if (host === 'dsh' && role !== 'worker') throw new Error('dsh is a Worker-only host.');
    const registry = readRegistry();
    registry.roleHostPreferences[role] = host;
    if (role === 'elephant') {
      const model = CONFIG.hostElephants[host];
      registry.activeDispatches.elephant = { model, host, family: CONFIG.modelCapabilities[model].family, ts: new Date().toISOString() };
    }
    writeRegistry(registry);
    return { roleHostPreferences: registry.roleHostPreferences };
  };

  /** Applies operator-supplied quota, overrides and host preferences, then optionally repeats a stopped dispatch. A model's host and pool are fixed. */
  const updateModelCapabilities = async (input) => {
    if (input && Object.prototype.hasOwnProperty.call(input, 'graphProvider')) {
      throw new Error('graphProvider cannot be modified via ladder_action; configure EC_GRAPH_PROVIDER or .agent/tmp/model-registry.json on the host.');
    }
    const { quotaPools = {}, capabilityOverrides = {}, roleHostPreferences = {}, dispatchRole: dispatch } = input;
    const registry = readRegistry();
    for (const [name, pool] of Object.entries(quotaPools)) {
      if (!registry.quotaPools[name]) throw new Error(`Unknown quota pool ${name}.`);
      for (const [windowName, update] of Object.entries(pool)) {
        if (!CONFIG.windows[windowName]) throw new Error(`Unknown quota window ${windowName}.`);
        const { remainingPct, state, resetsAt, lowThresholdPct } = update;
        if (remainingPct !== undefined && !(remainingPct >= 0 && remainingPct <= 100)) throw new Error('remainingPct must be 0 to 100.');
        if (state !== undefined && !['normal', 'low', 'exhausted'].includes(state)) throw new Error(`Unknown quota state ${state}.`);
        const known = Object.fromEntries(Object.entries({ remainingPct, state, resetsAt, lowThresholdPct }).filter(([, value]) => value !== undefined));
        Object.assign(registry.quotaPools[name][windowName], known, { lastSyncedAt: new Date().toISOString() });
      }
    }
    for (const [role, host] of Object.entries(roleHostPreferences)) {
      if (!CONFIG.roleWeights[role] || !HOSTS.includes(host)) throw new Error(`Unknown preference ${role}: ${host}.`);
      if (host === 'dsh' && role !== 'worker') throw new Error('dsh is a Worker-only host.');
      registry.roleHostPreferences[role] = host;
    }
    modelsWithOverrides(capabilityOverrides);
    Object.assign(registry.capabilityOverrides, capabilityOverrides);
    writeRegistry(registry);
    return { registry, ...(dispatch ? { dispatch: await dispatchRole(dispatch) } : {}) };
  };

  /** Finished phases must not reach a later review: `audit:export` reads this directory. */
  const purgePhaseFiles = (id) => {
    const prefix = `phase-${id}-`;
    const brief = `${id.toLowerCase()}-external-review.md`;
    const names = fs.readdirSync(path.dirname(LOCK)).filter((f) => f.startsWith(prefix) || f === brief);
    for (const name of names) fs.rmSync(tmp(name), { force: true });
    return names;
  };

  const mutationGate = (id) => {
    const run = runLadder(['mutation-gate', id]);
    try {
      return { run, result: JSON.parse(run.output.split('\n').reverse().find((l) => l.trim().startsWith('{')) ?? 'null') };
    } catch {
      return { run, result: null };
    }
  };

  const debtGate = (id) => {
    const run = runLadder(['debt-gate', id]);
    try {
      return { run, result: JSON.parse(run.output.split('\n').reverse().find((l) => l.trim().startsWith('{')) ?? 'null') };
    } catch {
      return { run, result: null };
    }
  };

  /** Claude may not run the semantic refresh (`AGENTS.md` §8), and a `dsh` run may leave it unfinalized, so an Antigravity conversation finishes it, once. */
  const startGraphFinalizer = async (id, mode, registryArg = null) => {
    const registry = registryArg ?? readRegistry();
    if (resolveGraphProvider({ env, registry, config: CONFIG }) !== 'codegraph+graphify') return {};
    const workerHost = registry.activeDispatches.worker?.host;
    if ((workerHost !== 'claude' && workerHost !== 'dsh') || registry.activeDispatches.worker.phaseId !== id) return {};
    if (registry.graphFinalizers[id]) return { pendingGraphFinalizer: registry.graphFinalizers[id] };
    const started = await graphSemantic({ mode });
    if (started.mode === 'desktop') {
      registry.graphFinalizers[id] = { conversationId: started.conversationId, model: started.model };
      writeRegistry(registry);
    }
    return { pendingGraphFinalizer: started };
  };

  /** Best-effort single-file HTML bundle when `package.json` defines `scripts['build:single']` (keeping the generic pipeline seam clean). */
  const buildShareBundle = (id) => {
    const pkg = readJson(path.join(root, 'package.json'));
    if (typeof pkg?.scripts?.['build:single'] !== 'string') return {};
    const script = path.join(root, 'scripts', 'build-singlefile.mjs');
    if (!fs.existsSync(script)) {
      return { shareBundle: { ok: false, error: 'scripts/build-singlefile.mjs is missing.' } };
    }
    try {
      const res = spawnSync(process.execPath, [script, '--phase', id], {
        cwd: root,
        env: { ...process.env, ...env, GRAPHIFY_NO_AUTO_REFRESH: '1' },
        encoding: 'utf8',
        timeout: EXPORT_TIMEOUT_MS,
        maxBuffer: 16 * 1024 * 1024,
      });
      if (res.status !== 0) {
        return { shareBundle: { ok: false, error: `${res.stdout ?? ''}${res.stderr ?? ''}`.trim().slice(-500) } };
      }
      const line = String(res.stdout ?? '').split('\n').reverse().find((l) => l.trim().startsWith('{'));
      if (line) {
        const parsed = JSON.parse(line);
        return {
          shareBundle: {
            ok: true,
            latestPath: parsed.latestPath ?? null,
            phasePath: parsed.phasePath ?? null,
            bytes: parsed.bytes ?? null,
            shortSha: parsed.shortSha ?? null,
          },
        };
      }
      const outDir = (typeof env?.EC_SHARE_OUT_DIR === 'string' && env.EC_SHARE_OUT_DIR.trim()) ? env.EC_SHARE_OUT_DIR.trim() : 'artifacts/share';
      const latestAbs = path.resolve(root, outDir, 'electron-canvas-latest.html');
      if (fs.existsSync(latestAbs)) {
        const bytes = fs.statSync(latestAbs).size;
        const rel = path.relative(root, latestAbs).split(path.sep).join('/');
        return { shareBundle: { ok: true, latestPath: rel.startsWith('..') ? latestAbs : rel, phasePath: null, bytes } };
      }
      return { shareBundle: { ok: false, error: 'build-singlefile produced no output metadata.' } };
    } catch (err) {
      return { shareBundle: { ok: false, error: (err?.message ?? String(err)).slice(-500) } };
    }
  };

  const completeWorker = async ({ phaseId, mode }) => {
    const id = requirePhase(phaseId);
    const gates = [];
    const add = (name, ok, detail = '') => gates.push({ name, ok, detail });
    const { run: gateRun, result: mutation } = mutationGate(id);
    add('mutation-report', mutation !== null && mutation.failures.length === 0, mutation ? mutation.failures.join('\n') : gateRun.output.slice(-500));
    const { run: debtRun, result: debt } = debtGate(id);
    const debtOk = debt !== null && Array.isArray(debt.open) && debt.open.length === 0 && Array.isArray(debt.failures) && debt.failures.length === 0;
    const debtDetail = debt === null
      ? debtRun.output.slice(-500)
      : [
          ...(Array.isArray(debt.failures) ? debt.failures : []),
          ...(Array.isArray(debt.open) ? debt.open.map((row) => `OPEN ${row?.id ?? '?'}`) : []),
        ].join('\n');
    add('debt-ledger', debtOk, debtDetail);
    const dirty = srcStatus();
    add('src-clean', dirty === '', dirty);
    const log = path.join(root, 'docs', 'logs', 'WORKER-LOG.md');
    add('worker-log', fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes(id));
    const registry = readRegistry();
    const activeWorker = registry.activeDispatches.worker;
    const baseHead = activeWorker && (!activeWorker.phaseId || activeWorker.phaseId === id) ? activeWorker.baseHead ?? null : null;
    const firewall = baseHead ? verifyLadderFirewall(root, baseHead, id) : { ladderFirewallClean: true, ladderFirewallViolations: [] };
    if (baseHead) add('ladder-firewall', firewall.ladderFirewallClean, firewall.ladderFirewallViolations.join('\n'));
    const integrity = baseHead
      ? verifyWorkerIntegrity(root, baseHead, id, { logPath: activeWorker?.logPath })
      : { integrityClean: true, integrityViolations: [], logWarnings: [] };
    if (baseHead) add('integrity-firewall', integrity.integrityClean, integrity.integrityViolations.join('\n'));
    const computePromotedPhases = (ref) => {
      if (!ref) return [];
      const prevIndex = gitOutput('show', `${ref}:${LADDER_INDEX_REL}`);
      const liveIndexFile = path.join(root, LADDER_INDEX_REL);
      if (!prevIndex || !fs.existsSync(liveIndexFile)) return [];
      const parseStatuses = (md) => {
        const map = new Map();
        const rowsBlock = String(md).match(MATRIX_SECTION_REGEX)?.[2];
        if (!rowsBlock) return map;
        for (const line of rowsBlock.trimEnd().split(/\r?\n/)) {
          const m = MATRIX_STATUS_ROW.exec(line);
          if (m) map.set(m[2], m[3]);
        }
        return map;
      };
      const prev = parseStatuses(prevIndex);
      const live = parseStatuses(fs.readFileSync(liveIndexFile, 'utf8'));
      const out = [];
      for (const [phaseKey, status] of live.entries()) {
        if (prev.get(phaseKey) === 'BLOCKED' && status === 'READY') out.push(phaseKey);
      }
      return out;
    };
    const promotedPhases = computePromotedPhases(baseHead);
    const graphGate = evaluateGraphGate({ root, env, registry, config: CONFIG, codebaseMemoryProbe });
    add('graph-finalized', graphGate.ok, graphGate.detail);
    const passed = gates.every((g) => g.ok);
    const finalizer = graphGate.needsFinalizer ? await startGraphFinalizer(id, mode, registry) : {};
    const share = passed ? buildShareBundle(id) : {};
    return {
      passed,
      phaseId: id,
      gates,
      ladderFirewallClean: firewall.ladderFirewallClean,
      ladderFirewallViolations: firewall.ladderFirewallViolations,
      integrityClean: integrity.integrityClean,
      integrityViolations: integrity.integrityViolations,
      integrityLogWarnings: integrity.logWarnings,
      promotedPhases,
      ...finalizer,
      ...share,
      cleaned: passed && phaseIsDone(id) ? [...purgePhaseFiles(id), ...purgeOtherPhases(id)] : [],
    };
  };

  const restoreLocks = () => {
    const lock = readJson(LOCK);
    if (lock?.phaseId) {
      captureAndKillGoldfishTmux(lock.phaseId);
      fs.rmSync(tmp(`phase-${lock.phaseId}-goldfish-done.json`), { force: true });
    }
    const existed = fs.existsSync(LOCK);
    fs.rmSync(LOCK, { force: true });
    return { restored: existed ? [path.relative(root, LOCK)] : [] };
  };

  const graphSemantic = async ({ mode, waitSeconds = 0 }) => {
    const prompt = `Run \`${SEMANTIC_COMMAND}\` once from the repository root with BypassSandbox: true, then reply with its final output line. Do nothing else.`;
    const startedMs = Date.now();
    if (mode === 'prompt_only') return { mode: 'prompt_only', command: SEMANTIC_COMMAND, prompt };
    const started = await startConversation('Semantic graph refresh', CONFIG.graphFinalizerModel, prompt);
    if (!started.started) return { mode: 'prompt_only', command: SEMANTIC_COMMAND, prompt, hubError: started.error };
    recordDispatch({ phaseId: null, role: 'graph-semantic', model: CONFIG.graphFinalizerModel, conversationId: started.conversationId, mode: 'desktop' });
    const finished = () => fs.existsSync(STATUS_FILE) && fs.statSync(STATUS_FILE).mtimeMs >= startedMs && readJson(STATUS_FILE)?.state === 'finalized';
    const deadline = startedMs + Math.min(waitSeconds, 300) * 1000;
    while (!finished() && Date.now() < deadline) await sleep(1000);
    return { mode: 'desktop', conversationId: started.conversationId, model: CONFIG.graphFinalizerModel, finalized: finished(), state: readJson(STATUS_FILE)?.state ?? null, command: SEMANTIC_COMMAND };
  };

  const ladderAction = async (input) => {
    if (input && Object.prototype.hasOwnProperty.call(input, 'graphProvider')) {
      throw new Error('graphProvider cannot be modified via ladder_action; configure EC_GRAPH_PROVIDER or .agent/tmp/model-registry.json on the host.');
    }
    const { action, phaseId, text, model, mode } = input;
    switch (action) {
      case 'export_slice':
        return { output: ladder('export-slice', requirePhase(phaseId)) };
      case 'handoff':
        return { output: ladder('handoff', requirePhase(phaseId)) };
      case 'note':
        if (!text) throw new Error('text is required for note.');
        return { output: ladder('note', requirePhase(phaseId), text) };
      case 'start':
        return { output: ladder('start', requirePhase(phaseId)) };
      case 'done': {
        const output = ladder('done', requirePhase(phaseId));
        const promoMatch = output.match(/\(newly unblocked READY:\s*([^)]+)\)/);
        const promotedPhases = promoMatch ? promoMatch[1].split(',').map((s) => s.trim()).filter(Boolean) : [];
        return { output, promotedPhases };
      }
      case 'dispatch_goldfish':
        return dispatchGoldfish(input);
      case 'complete_goldfish':
        return completeGoldfish({ phaseId });
      case 'resolve_goldfish':
        return resolveGoldfish(input);
      case 'dispatch_worker':
        return dispatchWorker(input);
      case 'complete_worker':
        return completeWorker({ phaseId, mode });
      case 'dispatch_elephant':
        return dispatchElephant(input);
      case 'update_model_capabilities':
        return updateModelCapabilities(input);
      case 'switch_role':
        return switchRole(input);
      case 'restore_locks':
        return restoreLocks();
      case 'graph_semantic':
        return graphSemantic(input);
      default:
        throw new Error(`Unknown action ${action}.`);
    }
  };

  /** Runs the pre-check as a child, so its TypeScript program never stays in this server's memory. */
  const verifyMutantSpec = ({ specPath, reference = false, checks }) => {
    if (!/^docs\/audits\/[A-Za-z0-9._-]+-mutants\.json$/.test(String(specPath))) throw new Error('specPath must be docs/audits/<ID>-mutants.json.');
    const args = [path.join(root, 'scripts', 'mutation-precheck.mjs'), specPath, '--json'];
    if (reference) args.push('--reference');
    if (checks?.length) args.push('--checks', checks.join(','));
    const res = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: PRECHECK_TIMEOUT_MS, maxBuffer: 64 * 1024 * 1024 });
    const line = String(res.stdout ?? '').split('\n').reverse().find((l) => l.trim().startsWith('{'));
    if (!line) throw new Error(`Pre-check produced no report: ${String(res.stderr).slice(-800)}`);
    return JSON.parse(line);
  };

  return { ladderQuery, ladderAction, verifyMutantSpec };
}

/** `npm run models:*`, `elephant:*`, `goldfish:*` and `worker:*`. `--set-quota` takes `<pool>.<window>=<pct>[:<state>]`. */
async function runCli(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
  const tools = createRepoTools({ root });
  const [flag, ...rest] = argv;
  if (flag === '--model-capabilities') return tools.ladderQuery({ query: 'model_capabilities' });
  if (flag === '--switch-role') {
    const [role, host] = String(rest[0]).split(':');
    return tools.ladderAction({ action: 'switch_role', role, host });
  }
  if (flag === '--set-quota') {
    const quotaPools = {};
    for (const entry of rest) {
      const match = /^(\w+)\.(\w+)=(\d+(?:\.\d+)?)(?::(\w+))?$/.exec(entry);
      if (!match) throw new Error(`Expected <pool>.<window>=<pct>[:<state>], got ${entry}.`);
      const [, pool, window, pct, state] = match;
      quotaPools[pool] = { ...quotaPools[pool], [window]: { remainingPct: Number(pct), ...(state ? { state } : {}) } };
    }
    return tools.ladderAction({ action: 'update_model_capabilities', quotaPools });
  }
  throw new Error('Use --model-capabilities, --switch-role <role>:<host> or --set-quota <pool>.<window>=<pct>[:<state>] ...');
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  runCli(process.argv.slice(2)).then(
    (result) => process.stdout.write(`${JSON.stringify(result, null, 2)}\n`),
    (err) => {
      process.stderr.write(`${err.message}\n`);
      process.exitCode = 1;
    },
  );
}
