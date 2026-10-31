#!/usr/bin/env tsx
/**
 * @module scripts/ladder.ts — Phase-agnostic DAG parser, validator, natural-phrase router, and handoff CLI for `docs/IMPLEMENTATION-LADDER.md`.
 * @scope Owns `PhaseNode`, `parseLadder`, `extractHistoricalBaselineIds`, `extractReferencedPhaseIds`, `getUnresolvedUpstreamIds`, `validateLadder`, `formatBriefEnvelope`, `formatPromptEnvelope`, and CLI / natural-phrase subcommands (`status`/`get dag`, `ready`/`get implementable nodes`, `next`, `validate`, `brief`/`get brief`, `prompt`/`get prompt`, `copy`, `start`, `done`, `status-set`/`mark`, `note`/`add note`).
 * @anti-scope Must never modify source files under `src/` or `tests/`; must never assume fixed phase ID lengths or hardcoded phase counts.
 * @invariants
 * - THE ladder CLI SHALL parse arbitrary alphanumeric/dotted/hyphenated phase blocks (`5A`, `6.0`, `7A`, `8.1`, `PERF-1`, etc.) from `docs/IMPLEMENTATION-LADDER.md` while ignoring fenced template placeholders (`<ID>`).
 * - WHEN `validate` is invoked, THE ladder CLI SHALL verify that every phase block contains all 9 required sections, all backticked dependency tokens resolve to a known phase node or historical baseline ID (`1`–`4B`), and the phase dependency graph is a DAG with zero cycles.
 * - WHEN `--no-clip` is passed on `process.argv`, THE ladder CLI SHALL suppress `clip.exe` clipboard spawning while still printing full envelopes to stdout.
 * - WHEN `start <ID>`, `done <ID>`, `status-set <ID> <STATUS>`, `mark ...`, or `note <ID> "<text>"` is invoked, THE ladder CLI SHALL deterministically update `docs/IMPLEMENTATION-LADDER.md`.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const LADDER_PATH = resolve(process.cwd(), 'docs/IMPLEMENTATION-LADDER.md');

const HISTORICAL_BASELINE_IDS = new Set<string>([
  '1',
  '2',
  '3',
  '4',
  '4A',
  '4B',
  '1–4B',
  '1-4B',
  'UI-UX-SPEC V2.2',
  'RELEASE V2.0',
]);

const ALLOWED_STATUSES = new Set<string>([
  'READY',
  'IN_PROGRESS',
  'BLOCKED',
  'DONE',
]);

export interface PhaseNode {
  id: string;
  declaredId: string;
  title: string;
  status: string;
  dependsOn: string;
  dependedOnBy: string;
  functionalDesc: string;
  architecturalDesc: string;
  modelMeta: string;
  todos: string;
  prompt: string;
  rawBlock: string;
  hasStatusField: boolean;
  hasDependsOnField: boolean;
  hasDependedOnByField: boolean;
}

function dedentBlock(text: string, spaces: number = 2): string {
  const prefix = new RegExp(`^ {1,${spaces}}`, 'gm');
  return text.replace(prefix, '').trim();
}

export function extractHistoricalBaselineIds(md: string): Set<string> {
  const set = new Set<string>(HISTORICAL_BASELINE_IDS);
  const baselineSection = md.match(
    /^## Completed Historical Baseline[\s\S]*?(?=^## |\n---|$)/m,
  );
  if (baselineSection?.[0]) {
    for (const m of baselineSection[0].matchAll(/\|\s*\*\*`([^`]+)`\*\*\s*\|\s*`DONE`/g)) {
      if (m[1]) set.add(m[1].trim().toUpperCase());
    }
  }
  return set;
}

export function parseLadder(md: string): PhaseNode[] {
  const blocks = md
    .split(/(?=^## Phase `[^`]+`:)/m)
    .filter(
      (b) =>
        b.startsWith('## Phase `') &&
        !b.startsWith('## Phase `<'),
    );

  return blocks.map((rawBlock) => {
    const header = rawBlock.match(/^## Phase `([^`]+)`:\s*(.+)$/m);
    const id = header?.[1]?.trim() ?? '?';
    const title = header?.[2]?.trim() ?? '';
    const declaredId =
      rawBlock.match(/^\* \*\*Phase ID:\*\*\s*`([^`]+)`/m)?.[1]?.trim() ?? '';
    const statusMatch = rawBlock.match(/^\* \*\*Status:\*\*\s*(.+)$/m);
    const dependsOnMatch = rawBlock.match(
      /^\* \*\*Depends On \(Upstream\):\*\*\s*(.+)$/m,
    );
    const dependedOnByMatch = rawBlock.match(
      /^\* \*\*Depended On By \(Downstream\):\*\*\s*(.+)$/m,
    );

    const functionalMatch = rawBlock.match(
      /^\* \*\*Functional Description[^:]*:\*\*\r?\n([\s\S]*?)(?=\r?\n\* \*\*Architectural \/ Design Description)/m,
    );
    const architecturalMatch = rawBlock.match(
      /^\* \*\*Architectural \/ Design Description[^:]*:\*\*\r?\n([\s\S]*?)(?=\r?\n\* \*\*Prompt Metadata)/m,
    );
    const modelMeta =
      rawBlock.match(/^\* \*\*Prompt Metadata[^:]*:\*\*\r?\n\s+\* (.+)$/m)?.[1]?.trim() ?? '';
    const promptMatch = rawBlock.match(
      /^\* \*\*Prompt for the Implementation Agent[^:]*:\*\*\s*```markdown\r?\n([\s\S]*?)^\s*```\s*(?=\r?\n\* \*\*Missing Information \/ TODOs|\r?\n---|\r?\n#|$)/m,
    );
    const todosMatch = rawBlock.match(
      /^\* \*\*Missing Information \/ TODOs[^:]*:\*\*\r?\n([\s\S]*?)(?=\r?\n---|\r?\n# |\r?\n## Phase `|$)/m,
    );

    return {
      id,
      declaredId,
      title,
      status: statusMatch?.[1]?.trim() ?? 'READY',
      dependsOn: dependsOnMatch?.[1]?.trim() ?? '—',
      dependedOnBy: dependedOnByMatch?.[1]?.trim() ?? '—',
      functionalDesc: functionalMatch?.[1] ? dedentBlock(functionalMatch[1], 2) : '',
      architecturalDesc: architecturalMatch?.[1] ? dedentBlock(architecturalMatch[1], 2) : '',
      modelMeta,
      todos: todosMatch?.[1] ? dedentBlock(todosMatch[1], 2) : '',
      prompt: promptMatch?.[1] ? dedentBlock(promptMatch[1], 2) : '',
      rawBlock,
      hasStatusField: Boolean(statusMatch),
      hasDependsOnField: Boolean(dependsOnMatch),
      hasDependedOnByField: Boolean(dependedOnByMatch),
    };
  });
}

/**
 * Resolves arbitrary Phase IDs (`5A`, `6.0`, `7A`, `8.1`, `PERF-1`) and range expressions
 * (e.g. `` `5A`–`5E` ``, `` `6A`–`6D` ``) against the ordered ladder phases.
 */
export function extractReferencedPhaseIds(
  spec: string,
  phases: readonly PhaseNode[],
): string[] {
  const orderedIds = phases.map((p) => p.id);
  const idLookup = new Map<string, number>();
  orderedIds.forEach((id, idx) => idLookup.set(id.toUpperCase(), idx));

  const matchedIndices = new Set<number>();

  // 1. Expand ranges between two backticked or bare phase tokens (`A`–`B`, `A`..`B`, `A`-`B`)
  const rangeRegex =
    /`([0-9A-Za-z._-]+)`\s*(?:–|—|-|\.\.)\s*`([0-9A-Za-z._-]+)`|([0-9A-Za-z._-]+)\s*(?:–|—|\.\.)\s*([0-9A-Za-z._-]+)/g;
  for (const match of spec.matchAll(rangeRegex)) {
    const left = (match[1] ?? match[3] ?? '').toUpperCase();
    const right = (match[2] ?? match[4] ?? '').toUpperCase();
    const startIdx = idLookup.get(left);
    const endIdx = idLookup.get(right);
    if (startIdx !== undefined && endIdx !== undefined && startIdx <= endIdx) {
      for (let i = startIdx; i <= endIdx; i++) {
        matchedIndices.add(i);
      }
    }
  }

  // 2. Match backticked or standalone tokens that correspond to known phase IDs
  const tokenRegex = /`([^`]+)`|([0-9A-Za-z._-]+)/g;
  for (const match of spec.matchAll(tokenRegex)) {
    const token = (match[1] ?? match[2] ?? '').trim().toUpperCase();
    const idx = idLookup.get(token);
    if (idx !== undefined) {
      matchedIndices.add(idx);
    }
  }

  return Array.from(matchedIndices)
    .sort((a, b) => a - b)
    .map((idx) => orderedIds[idx]!);
}

function isPhaseDone(phase: PhaseNode): boolean {
  return phase.status.toUpperCase().startsWith('DONE');
}

function isPhaseInProgress(phase: PhaseNode): boolean {
  return phase.status.toUpperCase().startsWith('IN_PROGRESS');
}

/**
 * Returns the list of upstream Phase IDs for `phase` that are not yet marked `DONE`.
 */
export function getUnresolvedUpstreamIds(
  phase: PhaseNode,
  phases: readonly PhaseNode[],
): string[] {
  const byId = new Map<string, PhaseNode>(
    phases.map((p) => [p.id.toUpperCase(), p]),
  );
  const upstreamIds = extractReferencedPhaseIds(phase.dependsOn, phases);
  return upstreamIds.filter((uid) => {
    const node = byId.get(uid.toUpperCase());
    return node ? !isPhaseDone(node) : false;
  });
}

function isPhaseUnblocked(phase: PhaseNode, phases: readonly PhaseNode[]): boolean {
  if (isPhaseDone(phase)) return false;
  return getUnresolvedUpstreamIds(phase, phases).length === 0;
}

export interface ValidationResult {
  valid: boolean;
  errors: string[];
}

export function validateLadder(
  md: string,
  phases: readonly PhaseNode[],
): ValidationResult {
  const errors: string[] = [];
  if (phases.length === 0) {
    errors.push('No phase blocks (`## Phase `<ID>`: <Title>`) found in document.');
    return { valid: false, errors };
  }

  const baselineIds = extractHistoricalBaselineIds(md);
  const phaseMap = new Map<string, PhaseNode>();

  for (const p of phases) {
    const upperId = p.id.toUpperCase();
    if (phaseMap.has(upperId)) {
      errors.push(`Duplicate Phase ID "${p.id}".`);
    }
    phaseMap.set(upperId, p);

    if (!p.declaredId) {
      errors.push(`Phase ${p.id}: missing "* **Phase ID:** \`${p.id}\`".`);
    } else if (p.declaredId !== p.id) {
      errors.push(
        `Phase ${p.id}: header ID "${p.id}" does not match "* **Phase ID:** \`${p.declaredId}\`".`,
      );
    }
    if (!p.hasStatusField || !p.status) {
      errors.push(`Phase ${p.id}: missing "* **Status:**" section.`);
    }
    if (!p.hasDependsOnField || !p.dependsOn) {
      errors.push(`Phase ${p.id}: missing "* **Depends On (Upstream):**" section.`);
    }
    if (!p.hasDependedOnByField || !p.dependedOnBy) {
      errors.push(`Phase ${p.id}: missing "* **Depended On By (Downstream):**" section.`);
    }
    if (!p.functionalDesc) {
      errors.push(`Phase ${p.id}: missing or empty "* **Functional Description:**" section.`);
    }
    if (!p.architecturalDesc) {
      errors.push(
        `Phase ${p.id}: missing or empty "* **Architectural / Design Description:**" section.`,
      );
    }
    if (!p.modelMeta) {
      errors.push(`Phase ${p.id}: missing or empty "* **Prompt Metadata:**" section.`);
    }
    if (!p.prompt) {
      errors.push(
        `Phase ${p.id}: missing or empty "* **Prompt for the Implementation Agent:**" markdown block.`,
      );
    }
    if (!p.todos) {
      errors.push(
        `Phase ${p.id}: missing or empty "* **Missing Information / TODOs:**" section.`,
      );
    }
  }

  // Verify every backticked dependency token in Depends On / Depended On By resolves
  for (const p of phases) {
    for (const [label, spec] of [
      ['Depends On (Upstream)', p.dependsOn],
      ['Depended On By (Downstream)', p.dependedOnBy],
    ] as const) {
      for (const m of spec.matchAll(/`([^`]+)`/g)) {
        const rawToken = (m[1] ?? '').trim();
        const upper = rawToken.toUpperCase();
        if (phaseMap.has(upper) || baselineIds.has(upper)) {
          continue;
        }
        const rangeParts = rawToken.split(/\s*(?:–|—|-|\.\.)\s*/);
        if (
          rangeParts.length === 2 &&
          rangeParts.every(
            (part) =>
              phaseMap.has(part.toUpperCase()) ||
              baselineIds.has(part.toUpperCase()),
          )
        ) {
          continue;
        }
        errors.push(
          `Phase ${p.id}: unresolved reference \`${rawToken}\` in "${label}".`,
        );
      }
    }
  }

  // Detect dependency cycles via DFS coloring (0 = unvisited, 1 = visiting, 2 = visited)
  const state = new Map<string, number>();
  const adj = new Map<string, string[]>();
  for (const p of phases) {
    adj.set(
      p.id.toUpperCase(),
      extractReferencedPhaseIds(p.dependsOn, phases).map((id) => id.toUpperCase()),
    );
  }

  const stack: string[] = [];
  const dfs = (u: string): void => {
    state.set(u, 1);
    stack.push(u);
    for (const v of adj.get(u) ?? []) {
      const st = state.get(v) ?? 0;
      if (st === 1) {
        const cycleStart = stack.indexOf(v);
        const cyclePath = [...stack.slice(cycleStart), v].join(' -> ');
        errors.push(`Dependency cycle detected: ${cyclePath}`);
      } else if (st === 0) {
        dfs(v);
      }
    }
    stack.pop();
    state.set(u, 2);
  };

  for (const p of phases) {
    const u = p.id.toUpperCase();
    if ((state.get(u) ?? 0) === 0) {
      dfs(u);
    }
  }

  return { valid: errors.length === 0, errors };
}

function formatOneHopSummary(
  ids: readonly string[],
  fallbackRaw: string,
  phases: readonly PhaseNode[],
): string {
  if (ids.length === 0) {
    return `  - ${fallbackRaw}`;
  }
  const byId = new Map<string, PhaseNode>(phases.map((p) => [p.id.toUpperCase(), p]));
  return ids
    .map((id) => {
      const node = byId.get(id.toUpperCase());
      if (!node) return `  - \`${id}\``;
      return `  - \`${node.id}\` [${node.status}] — ${node.title}`;
    })
    .join('\n');
}

export function formatPromptEnvelope(target: PhaseNode): string {
  return [
    `# Phase ${target.id}: ${target.title}`,
    `- **Metadata:** ${target.modelMeta}`,
    `\n${target.prompt}`,
    `\n## Ladder Handoff Rule\n1. Run \`npm run ladder done ${target.id}\` when verification passes.\n2. Record downstream handoff notes via \`npm run ladder note <DOWNSTREAM_ID> "<note>"\` (downstream: ${target.dependedOnBy}).`,
  ].join('\n');
}

export function formatBriefEnvelope(
  target: PhaseNode,
  phases: readonly PhaseNode[],
): string {
  const upstreamIds = extractReferencedPhaseIds(target.dependsOn, phases);
  const downstreamIds = extractReferencedPhaseIds(target.dependedOnBy, phases);

  return [
    `# Phase ${target.id}: ${target.title}`,
    `- **Status:** ${target.status}`,
    `- **Metadata:** ${target.modelMeta}`,
    `- **Upstream (${target.dependsOn}):**\n${formatOneHopSummary(upstreamIds, target.dependsOn, phases)}`,
    `- **Downstream — Keep Compatible With (${target.dependedOnBy}):**\n${formatOneHopSummary(downstreamIds, target.dependedOnBy, phases)}`,
    target.functionalDesc
      ? `\n## Functional Description\n\n${target.functionalDesc}`
      : '',
    target.architecturalDesc
      ? `\n## Architectural / Design Description\n\n${target.architecturalDesc}`
      : '',
    target.todos
      ? `\n## Open Checkpoints / Notes\n\n${target.todos}`
      : '',
    `\n## Agent Prompt\n\n${target.prompt}`,
    `\n## Ladder Handoff Rule\nWhen verification passes:\n1. Run \`npm run ladder done ${target.id}\` to mark \`## Phase \`${target.id}\`\` as \`DONE\` in \`docs/IMPLEMENTATION-LADDER.md\`.\n2. Record any downstream interface notes via \`npm run ladder note <DOWNSTREAM_ID> "<note>"\` (downstream: ${target.dependedOnBy}).`,
  ]
    .filter(Boolean)
    .join('\n');
}

function findPhaseOrExit(
  argId: string | undefined,
  phases: readonly PhaseNode[],
): PhaseNode {
  const cleaned = (argId ?? '').replace(/^`|`$/g, '').trim();
  const target = phases.find(
    (p) => p.id.toLowerCase() === cleaned.toLowerCase(),
  );
  if (!target) {
    console.error(
      `Phase "${cleaned}" not found. Available: ${phases.map((p) => p.id).join(', ')}`,
    );
    process.exit(1);
  }
  return target;
}

function updateMatrixStatus(md: string, phaseId: string, newStatus: string): string {
  const escapedId = phaseId.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const rowRegex = new RegExp(
    `^(\\|\\s*\\*\\*\\d+\\*\\*\\s*\\|\\s*\\*\\*\`${escapedId}\`\\*\\*\\s*\\|\\s*)\`[^\`]+\`(\\s*\\|)`,
    'm',
  );
  return md.replace(rowRegex, `$1\`${newStatus}\`$2`);
}

function setPhaseStatusInMarkdown(
  md: string,
  target: PhaseNode,
  newStatus: string,
  matrixStatus: string = newStatus,
): string {
  const updatedBlock = target.rawBlock.includes('* **Status:**')
    ? target.rawBlock.replace(/^\* \*\*Status:\*\*\s*.+$/m, `* **Status:** ${newStatus}`)
    : target.rawBlock.replace(
        `* **Phase ID:** \`${target.id}\``,
        `* **Phase ID:** \`${target.id}\`\n* **Status:** ${newStatus}`,
      );
  const nextMd = md.replace(target.rawBlock, updatedBlock);
  return updateMatrixStatus(nextMd, target.id, matrixStatus);
}

function tryCopyToClipboard(text: string, label: string, noClip: boolean): void {
  if (noClip) return;
  const clip = spawnSync('clip.exe', [], { input: text });
  if (!clip.error && clip.status === 0) {
    console.log(`\n✓ Copied ${label} to Windows clipboard via clip.exe!`);
  } else {
    console.log(
      `\nℹ clip.exe unavailable in this environment; ${label} printed to stdout above.`,
    );
  }
}

function printDagStatus(phases: readonly PhaseNode[]): void {
  let doneCount = 0;
  let inProgressCount = 0;
  let readyCount = 0;
  let blockedCount = 0;

  const rows = phases.map((p) => {
    const done = isPhaseDone(p);
    const inProg = isPhaseInProgress(p);
    const unblocked = isPhaseUnblocked(p, phases);
    let effectiveStatus = p.status;
    if (done) {
      doneCount++;
    } else if (inProg) {
      inProgressCount++;
    } else if (unblocked) {
      effectiveStatus = 'READY';
      readyCount++;
    } else {
      blockedCount++;
    }
    return {
      id: p.id,
      status: effectiveStatus,
      upstream: p.dependsOn,
      downstream: p.dependedOnBy,
      title: p.title,
    };
  });

  const idWidth = Math.max(4, ...rows.map((r) => r.id.length));
  const statusWidth = Math.min(
    18,
    Math.max(11, ...rows.map((r) => r.status.length)),
  );
  const upWidth = Math.min(
    22,
    Math.max(13, ...rows.map((r) => r.upstream.length)),
  );
  const downWidth = Math.min(
    22,
    Math.max(12, ...rows.map((r) => r.downstream.length)),
  );

  console.log('\n⚡ ELECTRON CANVAS — IMPLEMENTATION LADDER DAG\n');
  console.log(
    `Summary: ${phases.length} Phases │ DONE: ${doneCount} │ IN_PROGRESS: ${inProgressCount} │ READY: ${readyCount} │ BLOCKED: ${blockedCount}\n`,
  );
  console.log(
    `${'ID'.padEnd(idWidth)} │ ${'Status'.padEnd(statusWidth)} │ ${'Upstream Deps'.padEnd(upWidth)} │ ${'Downstream'.padEnd(downWidth)} │ Title`,
  );
  console.log(
    `${'─'.repeat(idWidth)}─┼─${'─'.repeat(statusWidth)}─┼─${'─'.repeat(upWidth)}─┼─${'─'.repeat(downWidth)}─┼────────────────────────────────────────`,
  );
  for (const r of rows) {
    console.log(
      `${r.id.padEnd(idWidth)} │ ${r.status.slice(0, statusWidth).padEnd(statusWidth)} │ ${r.upstream.slice(0, upWidth).padEnd(upWidth)} │ ${r.downstream.slice(0, downWidth).padEnd(downWidth)} │ ${r.title}`,
    );
  }

  console.log('\nASCII Dependency Edges (Upstream -> Downstream):');
  for (const p of phases) {
    const downIds = extractReferencedPhaseIds(p.dependedOnBy, phases);
    const downLabel = downIds.length > 0 ? downIds.join(', ') : p.dependedOnBy;
    const tag = !isPhaseDone(p) && !isPhaseInProgress(p) && isPhaseUnblocked(p, phases)
      ? 'READY'
      : p.status.split(/\s+/)[0] ?? p.status;
    console.log(`  ${p.id.padEnd(idWidth)} [${tag.padEnd(11)}] -> ${downLabel}`);
  }

  console.log(
    '\nCommands: npm run ladder status | get dag | get implementable nodes | get prompt for phase <ID> | get brief for phase <ID> | next | validate | start <ID> | done <ID> | mark <ID> as <STATUS> | note <ID> "<text>"\n',
  );
}

function printImplementableNodes(phases: readonly PhaseNode[]): void {
  const implementable = phases.filter(
    (p) => !isPhaseDone(p) && getUnresolvedUpstreamIds(p, phases).length === 0,
  );
  const blocked = phases.filter(
    (p) => !isPhaseDone(p) && getUnresolvedUpstreamIds(p, phases).length > 0,
  );

  console.log('\n⚡ IMPLEMENTABLE LADDER NODES (All Upstream Dependencies DONE)\n');
  if (implementable.length === 0) {
    console.log('  (None — all phases are either DONE or waiting on upstream dependencies.)');
  } else {
    for (const p of implementable) {
      const effectiveStatus = isPhaseInProgress(p) ? p.status : 'READY';
      console.log(`  ● Phase \`${p.id}\` [${effectiveStatus}] — ${p.title}`);
      console.log(`    - Metadata:   ${p.modelMeta}`);
      console.log(`    - Downstream: ${p.dependedOnBy}`);
    }
  }

  if (blocked.length > 0) {
    console.log('\n⏳ BLOCKED NODES (Waiting on Unresolved Upstream Phases):\n');
    for (const p of blocked) {
      const unresolved = getUnresolvedUpstreamIds(p, phases);
      console.log(
        `  ○ Phase \`${p.id}\` — waiting on: ${unresolved.map((id) => `\`${id}\``).join(', ')} (${p.title})`,
      );
    }
  }
  console.log('');
}

function applyDoneStatus(md: string, target: PhaseNode): void {
  let nextMd = setPhaseStatusInMarkdown(md, target, 'DONE');
  const refreshedPhases = parseLadder(nextMd);
  const promoted: string[] = [];
  for (const p of refreshedPhases) {
    if (
      !isPhaseDone(p) &&
      !isPhaseInProgress(p) &&
      !p.status.toUpperCase().startsWith('READY') &&
      isPhaseUnblocked(p, refreshedPhases)
    ) {
      nextMd = setPhaseStatusInMarkdown(nextMd, p, 'READY');
      promoted.push(p.id);
    }
  }

  writeFileSync(LADDER_PATH, nextMd, 'utf8');
  console.log(
    `✓ Marked Phase ${target.id} as DONE in docs/IMPLEMENTATION-LADDER.md` +
      (promoted.length > 0 ? ` (newly unblocked READY: ${promoted.join(', ')})` : ''),
  );
}

function applyCustomStatus(md: string, target: PhaseNode, rawStatus: string): void {
  const statusToken = (rawStatus.split(/\s+/)[0] ?? '').toUpperCase();
  if (!ALLOWED_STATUSES.has(statusToken)) {
    console.error(
      `Invalid status "${rawStatus}". Allowed: ${Array.from(ALLOWED_STATUSES).join(' | ')}`,
    );
    process.exit(1);
  }
  if (statusToken === 'DONE') {
    applyDoneStatus(md, target);
    return;
  }
  const formattedStatus =
    statusToken === 'BLOCKED' && rawStatus.length > statusToken.length
      ? `BLOCKED ${rawStatus.slice(statusToken.length).trim()}`
      : statusToken;
  const nextMd = setPhaseStatusInMarkdown(
    md,
    target,
    formattedStatus,
    statusToken,
  );
  writeFileSync(LADDER_PATH, nextMd, 'utf8');
  console.log(
    `✓ Set Phase ${target.id} status to ${formattedStatus} in docs/IMPLEMENTATION-LADDER.md`,
  );
}

function appendHandoffNote(md: string, target: PhaseNode, noteText: string): void {
  if (!noteText) {
    console.error('Usage: npm run ladder note <ID> "<handoff note text>"');
    process.exit(1);
  }
  const bullet = `  * **[Handoff Note]:** ${noteText}`;
  const todosHeaderRegex =
    /^(\* \*\*Missing Information \/ TODOs[^:]*:\*\*\r?\n[\s\S]*?)(?=\r?\n---|\r?\n# |\r?\n## Phase `|$)/m;
  const match = target.rawBlock.match(todosHeaderRegex);
  let updatedBlock: string;
  if (match?.[1]) {
    const existingSection = match[1].replace(/\s+$/, '');
    updatedBlock = target.rawBlock.replace(
      match[1],
      `${existingSection}\n${bullet}\n`,
    );
  } else {
    updatedBlock = `${target.rawBlock.trimEnd()}\n* **Missing Information / TODOs:**\n${bullet}\n`;
  }

  writeFileSync(LADDER_PATH, md.replace(target.rawBlock, updatedBlock), 'utf8');
  console.log(
    `✓ Appended handoff note to Phase ${target.id} in docs/IMPLEMENTATION-LADDER.md`,
  );
}

function main(): void {
  const rawArgs = process.argv.slice(2);
  const noClip = rawArgs.includes('--no-clip');
  const args = rawArgs.filter((a) => a !== '--no-clip');
  const joined = args.join(' ').trim();
  const lower = joined.toLowerCase();

  const md = readFileSync(LADDER_PATH, 'utf8');
  const phases = parseLadder(md);

  // 1. DAG / Status queries: `status`, `dag`, `get dag`
  if (!lower || lower === 'status' || lower === 'dag' || lower === 'get dag') {
    printDagStatus(phases);
    return;
  }

  // 2. Implementable / Ready queries: `get implementable nodes`, `get implementable`, `implementable`, `ready`
  if (
    lower === 'ready' ||
    lower === 'implementable' ||
    lower === 'get implementable' ||
    lower === 'get implementable nodes'
  ) {
    printImplementableNodes(phases);
    return;
  }

  // 3. Validate DAG
  if (lower === 'validate' || lower === 'validate dag') {
    const result = validateLadder(md, phases);
    if (!result.valid) {
      console.error('\n✗ Ladder validation failed:');
      for (const err of result.errors) {
        console.error(`  - ${err}`);
      }
      process.exit(1);
    }
    console.log(
      `✓ Ladder DAG validated cleanly: ${phases.length} phases (${phases.map((p) => p.id).join(', ')}), all required sections present, all references resolved, 0 dependency cycles.`,
    );
    return;
  }

  // 4. Next unblocked phase
  if (lower === 'next' || lower === 'get next') {
    const nextPhase =
      phases.find((p) => isPhaseInProgress(p)) ??
      phases.find((p) => isPhaseUnblocked(p, phases)) ??
      phases.find((p) => !isPhaseDone(p));
    if (!nextPhase) {
      console.log(
        `✓ All ${phases.length} implementation ladder phases (${phases.map((p) => p.id).join(', ')}) are DONE!`,
      );
      return;
    }
    console.log(
      `\n▶ NEXT UNBLOCKED PHASE: ${nextPhase.id} — ${nextPhase.title}\n`,
    );
    console.log(formatBriefEnvelope(nextPhase, phases));
    return;
  }

  // 5. Prompt queries: `get prompt [for] [phase] <ID>` | `prompt <ID>`
  const promptPhraseMatch = joined.match(
    /^(?:get\s+prompt(?:\s+for)?(?:\s+phase)?|prompt(?:\s+for)?(?:\s+phase)?)\s+([^\s]+)$/i,
  );
  if (promptPhraseMatch?.[1]) {
    const target = findPhaseOrExit(promptPhraseMatch[1], phases);
    const envelope = formatPromptEnvelope(target);
    console.log(envelope);
    tryCopyToClipboard(envelope, `Phase ${target.id} prompt`, noClip);
    return;
  }

  // 6. Brief queries: `get brief [for] [phase] <ID>` | `brief <ID>`
  const briefPhraseMatch = joined.match(
    /^(?:get\s+brief(?:\s+for)?(?:\s+phase)?|brief(?:\s+for)?(?:\s+phase)?)\s+([^\s]+)$/i,
  );
  if (briefPhraseMatch?.[1]) {
    const target = findPhaseOrExit(briefPhraseMatch[1], phases);
    const envelope = formatBriefEnvelope(target, phases);
    console.log(envelope);
    return;
  }

  // 7. Copy queries: `copy [brief|prompt] [for] [phase] <ID>` | `copy <ID>`
  const copyPhraseMatch = joined.match(
    /^copy(?:\s+(brief|prompt))?(?:\s+for)?(?:\s+phase)?\s+([^\s]+)$/i,
  );
  if (copyPhraseMatch?.[2]) {
    const mode = (copyPhraseMatch[1] ?? 'brief').toLowerCase();
    const target = findPhaseOrExit(copyPhraseMatch[2], phases);
    const envelope =
      mode === 'prompt'
        ? formatPromptEnvelope(target)
        : formatBriefEnvelope(target, phases);
    console.log(envelope);
    tryCopyToClipboard(
      envelope,
      `Phase ${target.id} ${mode === 'prompt' ? 'prompt' : 'brief + prompt'}`,
      noClip,
    );
    return;
  }

  // 8. Start phase: `start [phase] <ID>`
  const startMatch = joined.match(/^start(?:\s+phase)?\s+([^\s]+)$/i);
  if (startMatch?.[1]) {
    const target = findPhaseOrExit(startMatch[1], phases);
    applyCustomStatus(md, target, 'IN_PROGRESS');
    return;
  }

  // 9. Done phase: `done [phase] <ID>`
  const doneMatch = joined.match(/^done(?:\s+phase)?\s+([^\s]+)$/i);
  if (doneMatch?.[1]) {
    const target = findPhaseOrExit(doneMatch[1], phases);
    applyDoneStatus(md, target);
    return;
  }

  // 10. Status-set / Mark phase: `mark [phase] <ID> [as] <STATUS>` | `status-set <ID> <STATUS>`
  const markMatch = joined.match(
    /^(?:mark(?:\s+phase)?|status-set)\s+([^\s]+)\s+(?:as\s+)?(.+)$/i,
  );
  if (markMatch?.[1] && markMatch?.[2]) {
    const target = findPhaseOrExit(markMatch[1], phases);
    applyCustomStatus(md, target, markMatch[2].trim());
    return;
  }

  // 11. Note / Add note: `add note [to] [phase] <ID> <text>` | `note <ID> <text>`
  const addNotePhraseMatch = joined.match(
    /^add\s+note(?:\s+to)?(?:\s+phase)?\s+([^\s]+)\s+([\s\S]+)$/i,
  );
  if (addNotePhraseMatch?.[1] && addNotePhraseMatch?.[2]) {
    const target = findPhaseOrExit(addNotePhraseMatch[1], phases);
    appendHandoffNote(md, target, addNotePhraseMatch[2].trim());
    return;
  }

  if (args[0]?.toLowerCase() === 'note') {
    const target = findPhaseOrExit(args[1], phases);
    const noteText = args.slice(2).join(' ').trim();
    appendHandoffNote(md, target, noteText);
    return;
  }

  console.error(
    `Unknown command "${joined}". Valid commands: status | get dag | get implementable nodes | get prompt for phase <ID> | get brief for phase <ID> | copy <ID> | next | validate | start <ID> | done <ID> | mark <ID> as <STATUS> | note <ID> "<text>"`,
  );
  process.exit(1);
}

main();
