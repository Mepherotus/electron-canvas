#!/usr/bin/env node
/**
 * @module .agents/tools/repo-tools/src/index.mjs — MCP stdio server (`repo-tools`) exposing `ladder_query`, `ladder_action` and `verify_mutant_spec`.
 * @scope Owns the three tool schemas, their dispatch to `createRepoTools`, and reloading `./core.mjs` and `scripts/goldfish-guard.mjs` when either changes on disk.
 * @anti-scope Must never hold logic that belongs in `./core.mjs`, and never add a tool without an owner ruling: this server and `wgsl-tools` share a budget of six tools.
 * @invariants
 * - WHEN a tool throws, THE repo-tools server SHALL return its message as an `isError` result instead of exiting.
 * - WHEN `./core.mjs` or `scripts/goldfish-guard.mjs` changes on disk, THE repo-tools server SHALL serve the next call from the new version without a restart; a version that fails to load SHALL return an `isError` result.
 * - THE repo-tools server SHALL expose strictly its three tools (`ladder_query`, `ladder_action`, `verify_mutant_spec`) and accept optional `goldfishEffort` overrides on `ladder_action` for Claude Goldfish dispatches.
 * @see ./core.mjs
 * @see ../../../../scripts/goldfish-guard.mjs
 * @see ../../wgsl-tools/src/index.ts
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { CallToolRequestSchema, ListToolsRequestSchema } from '@modelcontextprotocol/sdk/types.js';
import { CONFIG, MODEL_ALLOWLIST } from './core.mjs';

const WORKSPACE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
const CORE_FILE = fileURLToPath(new URL('./core.mjs', import.meta.url));
const GUARD_FILE = path.join(WORKSPACE_ROOT, 'scripts', 'goldfish-guard.mjs');

const ROLES = ['elephant', 'goldfish', 'worker'];
const HOSTS = ['antigravity', 'claude'];
const DISPATCH_INPUTS = {
  preferredHost: { enum: HOSTS, description: 'Overrides roleHostPreferences for this dispatch.' },
  taskHints: { type: 'array', items: { type: 'string' }, description: 'Extra text for the demand profile.' },
  confirmQuotaDecision: { enum: ['downgrade', 'switch_provider', 'force_primary'], description: 'Set only after the operator answered QUOTA_APPROVAL_REQUIRED.' },
  approvedModel: { enum: Object.keys(CONFIG.modelCapabilities), description: 'A model the operator chose. The only input that can name a Claude model.' },
};

const TOOLS = [
  {
    name: 'ladder_query',
    description: 'Read-only ladder state, model capabilities, quota, model matches and role checkpoints.',
    inputSchema: {
      type: 'object',
      properties: {
        query: { enum: ['status', 'matrix', 'get_phase', 'validate', 'agy_models_and_quota', 'model_capabilities', 'match_model', 'elephant_checkpoint', 'worker_checkpoint'] },
        phaseId: { type: 'string', description: 'Required for get_phase, match_model and the checkpoints.' },
        role: { enum: ROLES, description: 'For match_model.' },
        preferredHost: DISPATCH_INPUTS.preferredHost,
        taskHints: DISPATCH_INPUTS.taskHints,
      },
      required: ['query'],
      additionalProperties: false,
    },
  },
  {
    name: 'ladder_action',
    description: 'Ladder state changes, role dispatches and quota updates. Dispatches return at once, or return QUOTA_APPROVAL_REQUIRED for the operator; run complete_* when the conversation has finished.',
    inputSchema: {
      type: 'object',
      properties: {
        action: {
          enum: ['export_slice', 'handoff', 'note', 'start', 'done', 'dispatch_goldfish', 'complete_goldfish', 'resolve_goldfish', 'dispatch_worker', 'complete_worker', 'dispatch_elephant', 'update_model_capabilities', 'switch_role', 'restore_locks', 'graph_semantic'],
        },
        phaseId: { type: 'string' },
        text: { type: 'string', description: 'Required for note.' },
        model: { enum: MODEL_ALLOWLIST, description: 'Overrides the router.' },
        mode: { enum: ['desktop', 'prompt_only'], default: 'desktop' },
        resolutions: {
          type: 'array',
          description: 'For resolve_goldfish.',
          items: {
            type: 'object',
            properties: { finding: { type: 'string' }, decision: { enum: ['FIX', 'DEFER', 'REJECT'] }, note: { type: 'string' }, targetPhase: { type: 'string', description: 'For a DEFER: the downstream phase that takes the note.' }, deferTo: { type: 'string', description: 'Alias of targetPhase.' } },
            required: ['finding', 'decision', 'note'],
            additionalProperties: false,
          },
        },
        ...DISPATCH_INPUTS,
        role: { enum: ROLES, description: 'For switch_role.' },
        host: { enum: HOSTS, description: 'For switch_role.' },
        quotaPools: { type: 'object', description: 'For update_model_capabilities: { <pool>: { window5h|weekly: { remainingPct, state, resetsAt, lowThresholdPct } } }.' },
        capabilityOverrides: { type: 'object', description: 'For update_model_capabilities: { <model>: { capabilities, roleSuitability, estBurn, semanticTags } }.' },
        roleHostPreferences: { type: 'object', description: 'For update_model_capabilities: { <role>: <host> }.' },
        dispatchRole: { type: 'object', description: 'For update_model_capabilities: { role, phaseId, confirmQuotaDecision, approvedModel, mode } to dispatch after the update.' },
        operatorApproved: { type: 'boolean', description: 'Set only after the operator has approved every REJECT and DEFER.' },
        waitSeconds: { type: 'integer', minimum: 0, maximum: 300, description: 'For graph_semantic: how long to poll for finalized.' },
        remoteControl: { type: 'boolean', description: 'For dispatch_goldfish on Claude: false starts it without --remote-control and skips the claude.ai/code link capture.' },
        goldfishEffort: {
          description: 'For dispatch_goldfish on Claude: effort string (low|medium|high|xhigh|max) for all stages or { coordinator?, G1?, G2?, G3?, G4?, G5? } override.',
          oneOf: [
            { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
            {
              type: 'object',
              properties: {
                coordinator: { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
                G1: { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
                G2: { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
                G3: { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
                G4: { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
                G5: { enum: ['low', 'medium', 'high', 'xhigh', 'max'] },
              },
              additionalProperties: false,
            },
          ],
        },
      },
      required: ['action'],
      additionalProperties: false,
    },
  },
  {
    name: 'verify_mutant_spec',
    description: 'Pre-flights a mutant spec in a short-lived child process, without touching src/. About 10 s cold.',
    inputSchema: {
      type: 'object',
      properties: {
        specPath: { type: 'string', pattern: '^docs/audits/[A-Za-z0-9._-]+-mutants\\.json$' },
        reference: { type: 'boolean', default: false, description: 'For a spec written before its implementation: a missing target or zero-match snippet is SKIPPED.' },
        checks: { type: 'array', items: { enum: ['snippet', 'typescript', 'wgsl'] } },
      },
      required: ['specPath'],
      additionalProperties: false,
    },
  },
];

let loaded = { coreMtimeMs: null, guardMtimeMs: null, tools: null };

/** Reloads `core.mjs` and `scripts/goldfish-guard.mjs` when either mtime moves. All tool state lives in files, so nothing is lost. The tool schemas stay as started. */
async function currentTools() {
  const coreMtimeMs = fs.statSync(CORE_FILE).mtimeMs;
  const guardMtimeMs = fs.statSync(GUARD_FILE).mtimeMs;
  if (coreMtimeMs !== loaded.coreMtimeMs || guardMtimeMs !== loaded.guardMtimeMs) {
    const [core, guard] = await Promise.all([
      import(`./core.mjs?v=${coreMtimeMs}-${guardMtimeMs}`),
      import(`../../../../scripts/goldfish-guard.mjs?v=${guardMtimeMs}`),
    ]);
    loaded = {
      coreMtimeMs,
      guardMtimeMs,
      tools: core.createRepoTools({
        root: WORKSPACE_ROOT,
        goldfishDecision: guard.goldfishDecision,
        readLock: guard.readLock,
      }),
    };
  }
  return loaded.tools;
}

const HANDLERS = { ladder_query: 'ladderQuery', ladder_action: 'ladderAction', verify_mutant_spec: 'verifyMutantSpec' };

const server = new Server({ name: 'repo-tools', version: '1.0.0' }, { capabilities: { tools: {} } });

server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: TOOLS }));

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const handler = HANDLERS[request.params.name];
  try {
    if (!handler) throw new Error(`Unknown tool ${request.params.name}.`);
    const tools = await currentTools();
    const result = await tools[handler](request.params.arguments ?? {});
    return { content: [{ type: 'text', text: JSON.stringify(result, null, 2) }] };
  } catch (err) {
    return { content: [{ type: 'text', text: err instanceof Error ? err.message : String(err) }], isError: true };
  }
});

await server.connect(new StdioServerTransport());
