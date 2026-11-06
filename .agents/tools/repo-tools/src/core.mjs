/**
 * @module .agents/tools/repo-tools/src/core.mjs — Logic of the `repo-tools` MCP server: ladder queries, Goldfish and Worker handoffs to the Antigravity Desktop Hub, the model router and the dispatch ledger.
 * @scope Owns `createRepoTools`, `parseGoldfishReport`, `selectModel`, `redactSecret`, `quotaFromUserStatus`, `MODEL_ALLOWLIST` and the state files `.agent/tmp/goldfish-lock.json`, `phase-<ID>-goldfish-gate.json`, `phase-<ID>-goldfish-resolution.json` and `agy-usage-ledger.json`. Ladder state changes go through `scripts/ladder.ts`.
 * @anti-scope Must never import the MCP SDK, hold a TypeScript program in memory, change file modes, or bypass the `CLAUDECODE` firewall in `scripts/graph-semantic.mjs`: semantic refreshes run inside an Antigravity conversation.
 * @invariants
 * - THE repo tools SHALL read the Hub's `csrfToken` only into a child environment or request header, and SHALL redact it from every value they return or log.
 * - WHEN a model is requested, THE repo tools SHALL accept only `MODEL_ALLOWLIST`, so every `claude-*` id is refused.
 * - WHEN the Hub is unreachable or `mode` is `prompt_only`, THE repo tools SHALL return the exact prompt or command for the operator instead of failing.
 * - THE repo tools SHALL refuse `dispatch_worker` unless `complete_goldfish` recorded a clean audit, every Blocker and Major is resolved, any REJECT or DEFER carries operator approval, and `git status --porcelain -- src/` is empty.
 * - IF the audit log is missing or holds a denial, or a report heading has no recognised severity, THEN `complete_goldfish` SHALL fail closed.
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
const ID_PATTERN = /^[A-Za-z0-9._-]+$/;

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

/** Parses `### G<stage>-<n> <severity> — <title>` headings. A heading with no recognised severity counts as unparsed. */
export function parseGoldfishReport(text) {
  const findings = [];
  let unparsed = 0;
  for (const [, id, rest] of text.matchAll(/^### (G[1-5]-\d+)\b(.*)$/gm)) {
    const head = rest.split('—')[0];
    const severity = /🔴|\bBlocker\b/.test(head) ? 'Blocker' : /🟡|\bMajor\b/.test(head) ? 'Major' : /🟢|\bNit\b/.test(head) ? 'Nit' : null;
    if (severity) findings.push({ id, severity });
    else unparsed++;
  }
  const count = (severity) => findings.filter((f) => f.severity === severity).length;
  return { findings, unparsed, counts: { Blocker: count('Blocker'), Major: count('Major'), Nit: count('Nit') } };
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

  const dispatchGoldfish = async ({ phaseId, model, mode }) => {
    const id = requirePhase(phaseId);
    if (fs.existsSync(LOCK)) throw new Error('A Goldfish lock is already active; finish it with complete_goldfish or clear it with restore_locks.');
    ladder('export-slice', id);
    const chosen = selectModel(fs.readFileSync(tmp(`phase-${id}-slice.md`), 'utf8'), model);
    writeJson(LOCK, { phaseId: id, createdAt: new Date().toISOString(), model: chosen });
    fs.rmSync(tmp(`phase-${id}-goldfish-audit.jsonl`), { force: true });
    const prompt = `Review phase ${id}. Read .agent/tmp/phase-${id}-goldfish-prompt.md and follow it exactly. Write your report where it says.`;
    return { lockActive: true, ...(await handoff({ role: 'goldfish', phaseId: id, model: chosen, prompt, title: `Goldfish ${id}`, mode })) };
  };

  const newestReport = (id, sinceMs) => {
    const dir = path.dirname(LOCK);
    const pattern = new RegExp(`^phase-${id.replace(/[.]/g, '\\.')}-goldfish(?:-\\d+)?\\.md$`);
    const reports = fs.readdirSync(dir).filter((f) => pattern.test(f)).map((f) => ({ file: path.join(dir, f), mtimeMs: fs.statSync(path.join(dir, f)).mtimeMs }));
    return reports.filter((r) => r.mtimeMs >= sinceMs).sort((a, b) => b.mtimeMs - a.mtimeMs)[0] ?? null;
  };

  const completeGoldfish = ({ phaseId }) => {
    const id = requirePhase(phaseId);
    const lock = readJson(LOCK);
    if (!lock || lock.phaseId !== id) throw new Error(`No Goldfish lock is active for ${id}.`);
    const since = Date.parse(lock.createdAt);
    const report = newestReport(id, since);
    if (!report) return { status: 'not_ready', phaseId: id, lockActive: true, detail: 'No report newer than the dispatch exists yet.' };

    const auditFile = tmp(`phase-${id}-goldfish-audit.jsonl`);
    const auditLines = fs.existsSync(auditFile) ? fs.readFileSync(auditFile, 'utf8').split('\n').filter(Boolean) : [];
    const violations = auditLines.map((l) => JSON.parse(l)).filter((e) => e.decision !== 'allow');
    const logFile = path.join(root, 'docs', 'logs', 'GOLDFISH-LOG.md');
    const logUpdated = fs.existsSync(logFile) && fs.statSync(logFile).mtimeMs >= since && fs.readFileSync(logFile, 'utf8').includes(id);
    const parsed = parseGoldfishReport(fs.readFileSync(report.file, 'utf8'));
    const auditClean = auditLines.length > 0 && violations.length === 0;
    const gate = {
      phaseId: id,
      report: path.relative(root, report.file),
      auditClean,
      auditEntries: auditLines.length,
      violations: violations.map((v) => ({ tool: v.tool, rule: v.rule, args: v.args })),
      logUpdated,
      findings: parsed.findings,
      unparsed: parsed.unparsed,
      counts: parsed.counts,
      passed: auditClean && logUpdated && parsed.unparsed === 0,
      requiresOperatorApproval: !auditClean || parsed.unparsed > 0 || parsed.counts.Blocker + parsed.counts.Major > 0,
    };
    writeJson(tmp(`phase-${id}-goldfish-gate.json`), gate);
    fs.rmSync(LOCK, { force: true });
    fs.rmSync(tmp(`phase-${id}-goldfish-resolution.json`), { force: true });
    return { status: 'complete', lockActive: false, ...gate };
  };

  const resolveGoldfish = ({ phaseId, resolutions, operatorApproved = false }) => {
    const id = requirePhase(phaseId);
    const gate = readJson(tmp(`phase-${id}-goldfish-gate.json`));
    if (!gate) throw new Error(`Run complete_goldfish for ${id} first.`);
    if (!Array.isArray(resolutions) || resolutions.length === 0) throw new Error('resolutions must list at least one finding.');
    const known = new Set(gate.findings.map((f) => f.id));
    for (const r of resolutions) {
      if (!known.has(r?.finding)) throw new Error(`${r?.finding} is not a finding in the report.`);
      if (!['FIX', 'DEFER', 'REJECT'].includes(r.decision)) throw new Error(`${r.finding}: decision must be FIX, DEFER or REJECT.`);
      if (typeof r.note !== 'string' || !r.note.trim()) throw new Error(`${r.finding}: a note is required.`);
    }
    for (const r of resolutions) {
      const severity = gate.findings.find((f) => f.id === r.finding).severity;
      ladder('note', id, `Goldfish ${r.finding} ${severity} ${r.decision}: ${r.note}`);
    }
    const requiresOperatorApproval = resolutions.some((r) => r.decision !== 'FIX');
    const record = { phaseId: id, resolutions, requiresOperatorApproval, operatorApproved: Boolean(operatorApproved) };
    writeJson(tmp(`phase-${id}-goldfish-resolution.json`), record);
    return record;
  };

  const workerBlockers = (id) => {
    const reasons = [];
    const gate = readJson(tmp(`phase-${id}-goldfish-gate.json`));
    if (fs.existsSync(LOCK)) reasons.push('A Goldfish lock is active.');
    if (!gate) return [...reasons, `complete_goldfish has not run for ${id}.`];
    if (!gate.auditClean) reasons.push('The Goldfish audit is missing or holds a violation.');
    if (!gate.logUpdated) reasons.push('GOLDFISH-LOG.md has no entry from this review.');
    if (gate.unparsed > 0) reasons.push(`${gate.unparsed} report heading(s) have no recognised severity.`);
    const resolution = readJson(tmp(`phase-${id}-goldfish-resolution.json`));
    const resolved = new Set((resolution?.resolutions ?? []).map((r) => r.finding));
    const open = gate.findings.filter((f) => f.severity !== 'Nit' && !resolved.has(f.id)).map((f) => f.id);
    if (open.length > 0) reasons.push(`Unresolved Blocker or Major findings: ${open.join(', ')}.`);
    if (resolution?.requiresOperatorApproval && !resolution.operatorApproved) reasons.push('A REJECT or DEFER needs operator approval.');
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
    return { passed: gates.every((g) => g.ok), phaseId: id, gates };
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
