#!/usr/bin/env node
/**
 * @module scripts/graph-semantic.mjs — `npm run graph:semantic` gate: semantic (LLM) Graphify refresh for Antigravity, with a deterministic zero-token fallback so a keyless OAuth shell never fails the gate.
 * @scope Owns the guard order (Claude Code firewall, mutation-lock pause), backend selection (Gemini API key, then `GRAPHIFY_OLLAMA_MODEL`, then the AST + WGSL fallback) and the step sequence `graph:docs` → `graphify extract` → `pruneGeneratedSemantic` → `graphify update .` → `graphify label --missing-only`.
 * @anti-scope Must never run inside Claude Code, never run while `.mutation-lock.json` exists, never pass `--force` (the shrink guard stays armed), and never pass `--no-viz` to `graphify update` (it rejects the option with exit 2; `extract` ignores it).
 * @invariants
 * - WHEN `CLAUDECODE` or `CLAUDE_CODE_ENTRYPOINT` is set, THE gate SHALL print the BLOCKED message and exit 1 before running anything.
 * - WHEN `.mutation-lock.json` exists, THE gate SHALL print the PAUSED message and exit 0 without touching `graphify-out/`.
 * - WHEN `GEMINI_API_KEY` or `GOOGLE_API_KEY` is set, THE gate SHALL extract with `--backend gemini`; otherwise WHEN `GRAPHIFY_OLLAMA_MODEL` is set, with `--backend ollama --model <it>`; and SHALL exit with the first non-zero step status.
 * - WHEN no backend is configured, THE gate SHALL run only the deterministic `graph:docs` + `graphify update .` sync, print how to get full semantic extraction, and exit with the `graphify update` status.
 * - THE gate SHALL keep `docs/generated/*.md` on the AST tier by running `pruneGeneratedSemantic`, and SHALL drop records of files `.graphifyignore` excludes with `pruneIgnoredSources`, before every `graphify update`.
 * @see ./graphify-daemon.mjs
 * @see ./export-graph-docs.ts
 * @see ../AGENTS.md
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { pruneGeneratedSemantic, pruneIgnoredSources } from './graphify-daemon.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TAG = '[graph:semantic]';
const ENV = { ...process.env, PATH: `${path.join(os.homedir(), '.local', 'bin')}:${process.env.PATH ?? ''}` };
const TSX = path.join(ROOT, 'node_modules', 'tsx', 'dist', 'cli.mjs');
// GRAPHIFY_BIN overrides the graphify executable (tests use a recording stub).
const GRAPHIFY = process.env.GRAPHIFY_BIN || 'graphify';

function step(label, cmd, args) {
  console.log(`${TAG} ${label}: ${cmd === process.execPath ? 'node' : path.basename(cmd)} ${args.join(' ')}`);
  const res = spawnSync(cmd, args, { cwd: ROOT, env: ENV, stdio: 'inherit' });
  if (res.error) {
    console.error(`${TAG} ${label} could not start: ${res.error.message}`);
    return 127;
  }
  return res.status ?? 1;
}

/** WGSL / lesson / DOM / module-contract indexes, then keep them on the AST tier. */
function syncGeneratedIndexes() {
  const status = step('generated indexes (WGSL, lessons, DOM, contracts)', process.execPath, [TSX, 'scripts/export-graph-docs.ts']);
  if (status !== 0) return status;
  const graphJson = path.join(ROOT, 'graphify-out', 'graph.json');
  if (fs.existsSync(graphJson)) {
    console.log(`${TAG} pruned ${pruneGeneratedSemantic(graphJson)} semantic node(s) from docs/generated/*.md`);
    const { nodes, edges } = pruneIgnoredSources(graphJson);
    if (nodes > 0 || edges > 0) console.log(`${TAG} pruned ${nodes} node(s) and ${edges} edge(s) from files .graphifyignore excludes`);
  }
  return 0;
}

function main() {
  if (process.env.CLAUDECODE || process.env.CLAUDE_CODE_ENTRYPOINT) {
    console.error(`${TAG} BLOCKED: LLM semantic extraction is forbidden inside Claude Code. Delegate to Antigravity (agy).`);
    return 1;
  }
  if (fs.existsSync(path.join(ROOT, '.mutation-lock.json'))) {
    console.log(`${TAG} PAUSED: .mutation-lock.json is present. Skipping graph update during active mutation run.`);
    return 0;
  }
  if (spawnSync(GRAPHIFY, ['--version'], { env: ENV, stdio: 'ignore' }).status !== 0) {
    console.error(`${TAG} graphify is not on PATH (install: uv tool install graphifyy).`);
    return 127;
  }

  const ollamaModel = process.env.GRAPHIFY_OLLAMA_MODEL;
  let backend = null;
  if (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY) backend = { name: 'gemini', model: process.env.GRAPHIFY_SEMANTIC_MODEL };
  else if (ollamaModel) backend = { name: 'ollama', model: ollamaModel };

  if (!backend) {
    console.log(`${TAG} No raw GEMINI_API_KEY / GOOGLE_API_KEY or GRAPHIFY_OLLAMA_MODEL is exported in this shell.`);
    console.log(`${TAG} Running the deterministic AST + WGSL sync instead, so graphify-out/ stays valid (zero LLM tokens).`);
    const docs = syncGeneratedIndexes();
    if (docs !== 0) return docs;
    const status = step('AST rebuild', GRAPHIFY, ['update', '.']);
    console.log(`${TAG} Tip: for full LLM semantic extraction (INFERRED edges, community labels, doc/ADR descriptions) inside an`);
    console.log(`${TAG}      Antigravity OAuth session, run /graphify --update (one-time setup: graphify antigravity install),`);
    console.log(`${TAG}      or export GEMINI_API_KEY (or GRAPHIFY_OLLAMA_MODEL for a local Ollama model) and rerun npm run graph:semantic.`);
    return status;
  }

  const modelArgs = backend.model ? ['--model', backend.model] : [];
  const labelModelArgs = backend.model ? [`--model=${backend.model}`] : [];
  console.log(`${TAG} Semantic extraction with backend ${backend.name}${backend.model ? ` (model ${backend.model})` : ''}.`);
  const steps = [
    () => syncGeneratedIndexes(),
    // Incremental: only changed docs are re-sent to the LLM.
    () => step('semantic extract', GRAPHIFY, ['extract', '.', '--backend', backend.name, ...modelArgs]),
    () => syncGeneratedIndexes(),
    () => step('AST rebuild', GRAPHIFY, ['update', '.']),
    () => step('community labels', GRAPHIFY, ['label', '.', '--missing-only', `--backend=${backend.name}`, ...labelModelArgs]),
  ];
  for (const run of steps) {
    const status = run();
    if (status !== 0) return status;
  }
  console.log(`${TAG} done. Commit graphify-out/GRAPH_REPORT.md (the pre-commit hook restamps it).`);
  return 0;
}

process.exit(main());
