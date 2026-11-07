/**
 * @module .agents/tools/repo-tools/src/core.mjs — Logic of the `repo-tools` MCP server: ladder queries, Goldfish and Worker handoffs to the Antigravity Desktop Hub, the model router and the dispatch ledger.
 * @scope Owns `createRepoTools`, `parseGoldfishReport`, `selectModel`, `redactSecret`, `quotaFromUserStatus`, `MODEL_ALLOWLIST` and the state files `.agent/tmp/goldfish-lock.json`, `phase-<ID>-goldfish-gate.json`, `phase-<ID>-goldfish-resolution.json` and `agy-usage-ledger.json`. Ladder state changes go through `scripts/ladder.ts`.
 * @anti-scope Must never import the MCP SDK, hold a TypeScript program in memory, change file modes, or bypass the `CLAUDECODE` firewall in `scripts/graph-semantic.mjs`: semantic refreshes run inside an Antigravity conversation.
 * @invariants
 * - THE repo tools SHALL read the Hub's `csrfToken` only into a child environment or request header, and SHALL redact it from every value they return or log.
 * - WHEN a model is requested, THE repo tools SHALL accept only `MODEL_ALLOWLIST`, so every `claude-*` id is refused.
 * - WHEN the Hub is unreachable or `mode` is `prompt_only`, THE repo tools SHALL return the exact prompt or command for the operator instead of failing.
 * - THE repo tools SHALL refuse `dispatch_worker` unless `complete_goldfish` recorded an audit with no breach and counts that match the report, every Blocker and Major is resolved, any REJECT, DEFER, denied call or missing mutant snippet carries operator approval, and `git status --porcelain -- src/` is empty.
 * - IF the audit log is missing or holds a denial or breach, a finding has no recognised severity, the declared counts disagree with the parsed findings or are absent, or a mutant's `originalSnippet` is not quoted verbatim, THEN `complete_goldfish` SHALL fail closed.
 * - WHEN `complete_goldfish` finds an Evidence citation whose file is missing, whose line is past the file's end, or whose quoted code is not at that line, THE repo tools SHALL list it in `unverifiedCitations`, and the Worker SHALL need operator approval, as for a missing mutant snippet.
 * - WHEN stage files `phase-<ID>-goldfish-G<n>.md` exist, THE repo tools SHALL join them byte for byte into the report, so no model rewrites a stage's evidence.
 * - WHEN `resolve_goldfish` records findings, THE repo tools SHALL append one consolidated ladder note carrying every REJECT reason, plus one note per DEFER, and keep the per-finding table in `phase-<ID>-goldfish-resolution.json`.
 * - WHEN `resolve_goldfish` records a DEFER that names `targetPhase` or `deferTo`, THE repo tools SHALL append its note to that phase, and SHALL refuse a phase the ladder does not hold before writing any note.
 * - WHEN `complete_worker` passes and the ladder marks the phase `DONE`, THE repo tools SHALL delete that phase's `.agent/tmp/` files, so finished phases cannot reach a later review.
 * - WHEN `dispatch_goldfish` starts a review, or `complete_worker` deletes a finished phase's files, THE repo tools SHALL also delete every other phase's `phase-<ID>-*` files, except a phase with a live Goldfish lock, a phase `IN_PROGRESS`, or an unfinished phase holding a gate file.
 * - WHEN `complete_goldfish` or `resolve_goldfish` finishes and `scripts/export-audit-artifacts.mjs` exists, THE repo tools SHALL run it for that phase, and `resolve_goldfish` SHALL regenerate the slice first, so the reviewer's files carry the resolved spec; an export failure SHALL be reported and SHALL NOT change the gate.
 * @see ../../../../scripts/ladder.ts
 * @see ../../../../scripts/goldfish-guard.mjs
 * @see ../../../../scripts/mutation-precheck.mjs
 * @see ../../../plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { goldfishDecision } from '../../../../scripts/goldfish-guard.mjs';

export const MODEL_ALLOWLIST = ['gemini-4-argon-high', 'gemini-3.8-flash-high', 'gemini-3.8-flash-medium'];
const ARGON = 'gemini-4-argon-high';
const FLASH = 'gemini-3.8-flash-high';
const SEMANTIC_MODEL = 'gemini-3.8-flash-medium';
const SEMANTIC_COMMAND = 'npm run graph:semantic';
const LS_RPC = 'exa.language_server_pb.LanguageServerService';
const PHYSICS_SLICE = /src\/sim\/|src\/webgpu\/|\bWGSL\b|\bG3\b/;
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
const EVIDENCE_CITATION = /([\w./-]+\.[A-Za-z]+):(\d+)(?:-(\d+))?((?:, ?\d+)*)`?(?:\s+—\s+`([^`]+)`)?/g;
const CITATION_SLACK_LINES = 2;
const CITATION_QUOTE_CHARS = 80;
const AUDITED_PATH_ARG = /"(Path|TargetFile|SearchPath|SearchDirectory|DirectoryPath|CommandLine)":"((?:[^"\\]|\\.)*)/g;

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

/** Picks a model: an allowlisted override, or Argon for physics and shader phases, Flash otherwise. Throws on any other id. */
export function selectModel(sliceText, override) {
  if (override !== undefined && override !== null) {
    if (!MODEL_ALLOWLIST.includes(override)) throw new Error(`Model ${override} is not allowlisted (${MODEL_ALLOWLIST.join(', ')}).`);
    return override;
  }
  return PHYSICS_SLICE.test(sliceText) ? ARGON : FLASH;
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
  const byId = new Map(MODEL_ALLOWLIST.map((id) => [id, id.replace(/^gemini-/, '').replace(/-(high|medium|low)$/, ' ($1)').replace(/-/g, ' ').toLowerCase()]));
  const result = [];
  for (const config of configs) {
    const label = String(config?.label ?? '').toLowerCase();
    for (const [id, wanted] of byId) {
      if (label === `gemini ${wanted}`) result.push({ model: id, remainingFraction: config.quotaInfo?.remainingFraction ?? null, resetTime: config.quotaInfo?.resetTime ?? null });
    }
  }
  return result;
}

function defaultRunLadder(root) {
  return (args) => {
    const tsx = path.join(root, 'node_modules', 'tsx', 'dist', 'cli.mjs');
    const res = spawnSync(process.execPath, [tsx, 'scripts/ladder.ts', ...args, '--no-clip'], { cwd: root, encoding: 'utf8', timeout: LADDER_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 });
    return { ok: res.status === 0, status: res.status, output: `${res.stdout ?? ''}${res.stderr ?? ''}`.trim() };
  };
}

export function createRepoTools({ root, home = os.homedir(), runLadder = defaultRunLadder(root) }) {
  const tmp = (name) => path.join(root, '.agent', 'tmp', name);
  const LOCK = tmp('goldfish-lock.json');
  const LEDGER = tmp('agy-usage-ledger.json');
  const STATUS_FILE = path.join(root, 'graphify-out', '.graphify_update_status.json');
  const conversationsDir = path.join(home, '.gemini', 'antigravity', 'conversations');

  const requirePhase = (phaseId) => {
    if (typeof phaseId !== 'string' || !ID_PATTERN.test(phaseId)) throw new Error('phaseId is required.');
    return phaseId;
  };
  const writeJson = (file, data) => {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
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
      files = fs.readdirSync(dir).filter((f) => /^hub_\d+\.json$/.test(f));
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
    const deadline = Date.now() + CONVERSATION_POLL_MS;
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
    if (mode !== 'prompt_only') {
      const started = await startConversation(title, model, prompt);
      if (started.started) {
        recordDispatch({ phaseId, role, model, conversationId: started.conversationId, mode: 'desktop' });
        return { mode: 'desktop', phaseId, model, conversationId: started.conversationId, prompt };
      }
      recordDispatch({ phaseId, role, model, conversationId: null, mode: 'prompt_only' });
      return { mode: 'prompt_only', phaseId, model, conversationId: null, prompt, hubError: started.error };
    }
    recordDispatch({ phaseId, role, model, conversationId: null, mode: 'prompt_only' });
    return { mode: 'prompt_only', phaseId, model, conversationId: null, prompt };
  };

  const fetchQuota = async () => {
    const hub = findHub();
    if (!hub) return { quota: null, quotaError: 'No live Antigravity Hub was found.' };
    try {
      const res = await fetch(`http://127.0.0.1:${hub.httpPort}/${LS_RPC}/GetUserStatus`, {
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

  const ladderQuery = async ({ query, phaseId }) => {
    if (query === 'status') return { output: ladder('status') };
    if (query === 'matrix') return { output: ladder('ready') };
    if (query === 'get_phase') return { output: ladder('brief', requirePhase(phaseId)) };
    if (query === 'validate') return { output: ladder('validate') };
    if (query === 'agy_models_and_quota') {
      const ledger = readJson(LEDGER);
      return { allowedModels: MODEL_ALLOWLIST, dispatches: ledger?.entries?.length ?? 0, ledger: path.relative(root, LEDGER), ...(await fetchQuota()) };
    }
    throw new Error(`Unknown query ${query}.`);
  };

  /** Every phase block of the ladder, as `{ id, status }`. */
  const ladderPhases = () => {
    const file = path.join(root, 'docs', 'IMPLEMENTATION-LADDER.md');
    if (!fs.existsSync(file)) return [];
    const blocks = fs.readFileSync(file, 'utf8').split(/^(?=## Phase `)/m).filter((block) => block.startsWith('## Phase `'));
    return blocks.map((block) => ({ id: /^## Phase `([^`]+)`/.exec(block)[1], status: /^\* \*\*Status:\*\* (\S+)/m.exec(block)?.[1] ?? null }));
  };
  const phaseIsDone = (id) => ladderPhases().find((p) => p.id === id)?.status === 'DONE';
  /** Without a ladder file there is nothing to check against, so `ladder note` reports the error. */
  const phaseExists = (id) => !fs.existsSync(path.join(root, 'docs', 'IMPLEMENTATION-LADDER.md')) || ladderPhases().some((p) => p.id === id);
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
    const res = spawnSync(process.execPath, args, { cwd: root, encoding: 'utf8', timeout: EXPORT_TIMEOUT_MS, maxBuffer: 16 * 1024 * 1024 });
    return { auditExport: { ok: res.status === 0, output: `${res.stdout ?? ''}${res.stderr ?? ''}`.trim().split('\n').at(-1) } };
  };

  const dispatchGoldfish = async ({ phaseId, model, mode }) => {
    const id = requirePhase(phaseId);
    if (fs.existsSync(LOCK)) throw new Error('A Goldfish lock is already active; finish it with complete_goldfish or clear it with restore_locks.');
    ladder('export-slice', id);
    const chosen = selectModel(fs.readFileSync(tmp(`phase-${id}-slice.md`), 'utf8'), model);
    writeJson(LOCK, { phaseId: id, createdAt: new Date().toISOString(), model: chosen });
    const purged = purgeOtherPhases(id);
    fs.rmSync(tmp(`phase-${id}-goldfish-audit.jsonl`), { force: true });
    for (const stage of STAGES) fs.rmSync(tmp(`phase-${id}-goldfish-${stage}.md`), { force: true });
    const prompt = `Review phase ${id}. Read .agent/tmp/phase-${id}-goldfish-prompt.md and follow it exactly. Write your report where it says.`;
    return { lockActive: true, purged, ...(await handoff({ role: 'goldfish', phaseId: id, model: chosen, prompt, title: `Goldfish ${id}`, mode })) };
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

  /** Joins stage files byte for byte, so compaction in any session cannot rewrite a stage's evidence. */
  const assembleStages = (id, sinceMs) => {
    const stages = STAGES.map((stage) => ({ stage, file: tmp(`phase-${id}-goldfish-${stage}.md`) }))
      .filter((s) => fs.existsSync(s.file) && fs.statSync(s.file).mtimeMs >= sinceMs)
      .map((s) => ({ ...s, text: fs.readFileSync(s.file, 'utf8').trim() }));
    if (stages.length === 0) return null;
    if (!stages.some((s) => s.stage === 'G1') || !stages.some((s) => s.stage === 'G2')) return { incomplete: true };
    const parsed = stages.map((s) => parseGoldfishReport(s.text));
    const total = (severity) => parsed.reduce((sum, p) => sum + p.counts[severity], 0);
    const body = `${stages.map((s) => s.text).join('\n\n---\n\n')}\n\n---\n\nStage reports joined by \`complete_goldfish\`. Total: ${total('Blocker')} 🔴 Blocker | ${total('Major')} 🟡 Major | ${total('Nit')} 🟢 Nit\n`;
    const first = tmp(`phase-${id}-goldfish.md`);
    const file = fs.existsSync(first) && fs.statSync(first).mtimeMs < sinceMs ? tmp(`phase-${id}-goldfish-2.md`) : first;
    fs.writeFileSync(file, body);
    return { file, text: body, stages: stages.map((s) => s.stage), countsMatch: parsed.every((p) => p.countsMatch) };
  };

  /** Mutants whose `originalSnippet` the report does not quote verbatim, raw or JSON-escaped: a rebuilt-from-memory report misses them. */
  const missingSnippets = (id, text) => {
    const spec = readJson(path.join(root, 'docs', 'audits', `${id}-mutants.json`));
    const mutants = Array.isArray(spec) ? spec : (spec?.mutants ?? []);
    const quoted = (s) => text.includes(s) || (typeof s === 'string' && text.includes(s.replace(/\r?\n/g, '\\n')));
    return mutants.filter((m) => !quoted(m.originalSnippet)).map((m) => m.id);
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
      for (const [, rel, first, last, more, quote] of line.matchAll(EVIDENCE_CITATION)) {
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
        const key = quote ? squeeze(quote.split('...')[0]).slice(0, CITATION_QUOTE_CHARS) : '';
        const near = lines.slice(Math.max(0, Number(first) - 1 - CITATION_SLACK_LINES), Number(last ?? first) + CITATION_SLACK_LINES);
        if (key && !squeeze(near.join('')).includes(key)) flag('quote-not-at-line');
      }
    }
    return flagged;
  };

  /** A breach is an audit line that cannot be read, has no known decision, or was allowed although its path is forbidden. A denial is the guard working. */
  const isBreach = (entry, id) => {
    if (entry === null) return true;
    if (entry.decision === 'deny') return false;
    if (entry.decision !== 'allow') return true;
    return [...String(entry.args ?? '').matchAll(AUDITED_PATH_ARG)].some(([, key, value]) =>
      goldfishDecision({ name: entry.tool, args: { [key]: value } }, { phaseId: id }, root, entry.conversationId).decision === 'deny');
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

  const completeGoldfish = ({ phaseId }) => {
    const id = requirePhase(phaseId);
    const lock = readJson(LOCK);
    if (lock && lock.phaseId !== id) throw new Error(`The active Goldfish lock is for ${lock.phaseId}, not ${id}.`);
    const dispatchedAt = lock ? Date.parse(lock.createdAt) : lastDispatchMs(id);
    if (dispatchedAt === null) throw new Error(`No Goldfish dispatch is recorded for ${id}.`);
    // File times come from a coarse kernel clock that can read a few ms behind `Date.now()`.
    const since = dispatchedAt - MTIME_SLACK_MS;
    const notReady = (detail) => ({ status: 'not_ready', phaseId: id, lockActive: Boolean(lock), detail });
    const assembled = assembleStages(id, since);
    if (assembled?.incomplete) return notReady('G1 and G2 stage reports are required.');
    const single = assembled ? null : newestReport(id, since);
    if (!assembled && !single) return notReady('No report newer than the dispatch exists yet.');
    const reportFile = assembled?.file ?? single.file;
    const reportText = assembled?.text ?? fs.readFileSync(single.file, 'utf8');

    const audit = readAudit(tmp(`phase-${id}-goldfish-audit.jsonl`));
    const violations = audit.filter((e) => e?.decision !== 'allow');
    const breaches = audit.filter((e) => isBreach(e, id));
    const logFile = path.join(root, 'docs', 'logs', 'GOLDFISH-LOG.md');
    const logUpdated = fs.existsSync(logFile) && fs.statSync(logFile).mtimeMs >= since && fs.readFileSync(logFile, 'utf8').includes(id);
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
    writeJson(tmp(`phase-${id}-goldfish-gate.json`), gate);
    fs.rmSync(LOCK, { force: true });
    fs.rmSync(tmp(`phase-${id}-goldfish-resolution.json`), { force: true });
    return { status: 'complete', lockActive: false, ...gate, ...autoExport(id) };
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
    }
    const table = resolutions.map((r) => ({ ...r, severity: gate.findings.find((f) => f.id === r.finding).severity }));
    const ids = (decision) => table.filter((r) => r.decision === decision);
    for (const r of ids('DEFER')) {
      const target = deferTarget(r, id);
      ladder('note', target, `Goldfish ${r.finding} ${r.severity} DEFER${target === id ? '' : ` from ${id}`}: ${r.note}`);
    }
    const summary = [
      ids('FIX').length > 0 ? `FIX ${ids('FIX').map((r) => r.finding).join(', ')}` : null,
      ...ids('REJECT').map((r) => `REJECT ${r.finding}: ${r.note}`),
    ].filter(Boolean);
    if (summary.length > 0) ladder('note', id, `Goldfish resolved: ${summary.join('; ')}`);
    const requiresOperatorApproval = resolutions.some((r) => r.decision !== 'FIX') || !gate.auditClean || gate.missingSnippets?.length > 0 || gate.unverifiedCitations?.length > 0;
    const record = { phaseId: id, resolutions: table, requiresOperatorApproval, operatorApproved: Boolean(operatorApproved) };
    writeJson(tmp(`phase-${id}-goldfish-resolution.json`), record);
    return { ...record, ...autoExport(id, { refreshSlice: true }) };
  };

  const workerBlockers = (id) => {
    const reasons = [];
    const gate = readJson(tmp(`phase-${id}-goldfish-gate.json`));
    if (fs.existsSync(LOCK)) reasons.push('A Goldfish lock is active.');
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
    if (resolution?.requiresOperatorApproval && !approved) reasons.push('A REJECT or DEFER needs operator approval.');
    const dirty = srcStatus();
    if (dirty) reasons.push(`src/ is not clean:\n${dirty}`);
    return reasons;
  };

  const dispatchWorker = async ({ phaseId, model, mode }) => {
    const id = requirePhase(phaseId);
    const blockers = workerBlockers(id);
    if (blockers.length > 0) return { dispatched: false, phaseId: id, blockers };
    ladder('handoff', id);
    const chosen = selectModel(fs.readFileSync(tmp(`phase-${id}-handoff.md`), 'utf8'), model);
    const prompt = `Execute phase ${id}. Read .agent/tmp/phase-${id}-handoff.md and follow it exactly.`;
    return { dispatched: true, ...(await handoff({ role: 'worker', phaseId: id, model: chosen, prompt, title: `Worker ${id}`, mode })) };
  };


  /** Finished phases must not reach a later review: `audit:export` reads this directory. */
  const purgePhaseFiles = (id) => {
    const prefix = `phase-${id}-`;
    const brief = `${id.toLowerCase()}-external-review.md`;
    const names = fs.readdirSync(path.dirname(LOCK)).filter((f) => f.startsWith(prefix) || f === brief);
    for (const name of names) fs.rmSync(tmp(name), { force: true });
    return names;
  };

  const completeWorker = ({ phaseId }) => {
    const id = requirePhase(phaseId);
    const gates = [];
    const add = (name, ok, detail = '') => gates.push({ name, ok, detail });
    const gateRun = runLadder(['mutation-gate', id]);
    let mutation = null;
    try {
      mutation = JSON.parse(gateRun.output.split('\n').reverse().find((l) => l.trim().startsWith('{')) ?? 'null');
    } catch {
      mutation = null;
    }
    add('mutation-report', mutation !== null && mutation.failures.length === 0, mutation ? mutation.failures.join('\n') : gateRun.output.slice(-500));
    const dirty = srcStatus();
    add('src-clean', dirty === '', dirty);
    const log = path.join(root, 'docs', 'logs', 'WORKER-LOG.md');
    add('worker-log', fs.existsSync(log) && fs.readFileSync(log, 'utf8').includes(id));
    const state = readJson(STATUS_FILE)?.state ?? null;
    add('graph-finalized', state === 'finalized', `state: ${state}`);
    const passed = gates.every((g) => g.ok);
    return { passed, phaseId: id, gates, cleaned: passed && phaseIsDone(id) ? [...purgePhaseFiles(id), ...purgeOtherPhases(id)] : [] };
  };

  const restoreLocks = () => {
    const existed = fs.existsSync(LOCK);
    fs.rmSync(LOCK, { force: true });
    return { restored: existed ? [path.relative(root, LOCK)] : [] };
  };

  const graphSemantic = async ({ mode, waitSeconds = 0 }) => {
    const prompt = `Run \`${SEMANTIC_COMMAND}\` once from the repository root with BypassSandbox: true, then reply with its final output line. Do nothing else.`;
    const startedMs = Date.now();
    if (mode === 'prompt_only') return { mode: 'prompt_only', command: SEMANTIC_COMMAND, prompt };
    const started = await startConversation('Semantic graph refresh', SEMANTIC_MODEL, prompt);
    if (!started.started) return { mode: 'prompt_only', command: SEMANTIC_COMMAND, prompt, hubError: started.error };
    recordDispatch({ phaseId: null, role: 'graph-semantic', model: SEMANTIC_MODEL, conversationId: started.conversationId, mode: 'desktop' });
    const finished = () => fs.existsSync(STATUS_FILE) && fs.statSync(STATUS_FILE).mtimeMs >= startedMs && readJson(STATUS_FILE)?.state === 'finalized';
    const deadline = startedMs + Math.min(waitSeconds, 300) * 1000;
    while (!finished() && Date.now() < deadline) await sleep(1000);
    return { mode: 'desktop', conversationId: started.conversationId, model: SEMANTIC_MODEL, finalized: finished(), state: readJson(STATUS_FILE)?.state ?? null, command: SEMANTIC_COMMAND };
  };

  const ladderAction = async (input) => {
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
      case 'done':
        return { output: ladder('done', requirePhase(phaseId)) };
      case 'dispatch_goldfish':
        return dispatchGoldfish({ phaseId, model, mode });
      case 'complete_goldfish':
        return completeGoldfish({ phaseId });
      case 'resolve_goldfish':
        return resolveGoldfish(input);
      case 'dispatch_worker':
        return dispatchWorker({ phaseId, model, mode });
      case 'complete_worker':
        return completeWorker({ phaseId });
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
