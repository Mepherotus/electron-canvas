#!/usr/bin/env tsx
/**
 * @module scripts/elephant-pack.ts — External Elephant context artifact generator for Electron Canvas.
 * @scope Assembles a self-contained Markdown artifact (`artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`) containing the External Elephant bootstrap prompt, live DAG state, 1-hop phase brief(s), recent git activity (`--no-optional-locks`), and targeted source extracts.
 * @anti-scope Must never modify source files under `src/` or `tests/` or invoke git operations without `--no-optional-locks`.
 * @invariants
 * - THE generator SHALL import `parseLadder`, `validateLadder`, and `formatBriefEnvelope` from `./ladder.js` with zero external npm dependencies and zero `any`.
 * - THE generator SHALL always execute read-only git commands with `--no-optional-locks` (and `GIT_OPTIONAL_LOCKS=0`) so `.git/index.lock` never fails in sandboxed WSL2 environments.
 * - THE generator SHALL write both `artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`, print file/line/token telemetry to stdout, and optionally copy to Windows clipboard when `--clip` is passed.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LADDER_PATH,
  type PhaseNode,
  formatBriefEnvelope,
  formatDagStatusTable,
  formatImplementableNodesReport,
  isPhaseDone,
  isPhaseInProgress,
  isPhaseUnblocked,
  parseLadder,
  tryCopyToClipboard,
  validateLadder,
} from './ladder.js';

export interface ElephantPackOptions {
  phaseId?: string;
  sinceRef?: string;
  explicitFiles: string[];
  includeSpec: boolean;
  clip: boolean;
}

export interface ElephantPackResult {
  archivePath: string;
  latestPath: string;
  includedFiles: string[];
  lineCount: number;
  charCount: number;
  approxTokens: number;
}

function runGitReadOnly(gitArgs: readonly string[]): string {
  const res = spawnSync('git', ['--no-optional-locks', ...gitArgs], {
    cwd: process.cwd(),
    encoding: 'utf8',
    env: { ...process.env, GIT_OPTIONAL_LOCKS: '0' },
  });
  if (res.error || res.status !== 0) {
    return '';
  }
  return (res.stdout ?? '').trimEnd();
}

function formatUtcTimestampSlug(date: Date = new Date()): string {
  const pad = (n: number): string => String(n).padStart(2, '0');
  const yyyy = date.getFullYear();
  const mm = pad(date.getMonth() + 1);
  const dd = pad(date.getDate());
  const hh = pad(date.getHours());
  const min = pad(date.getMinutes());
  return `${yyyy}${mm}${dd}-${hh}${min}`;
}

function parseCliArgs(argv: readonly string[]): ElephantPackOptions {
  let phaseId: string | undefined;
  let sinceRef: string | undefined;
  const explicitFiles: string[] = [];
  let includeSpec = false;
  let clip = false;

  let i = 0;
  while (i < argv.length) {
    const arg = argv[i]!;
    if (arg === '--phase' && i + 1 < argv.length) {
      phaseId = argv[i + 1]!.replace(/^`|`$/g, '').trim();
      i += 2;
      continue;
    }
    if (arg.startsWith('--phase=')) {
      phaseId = arg.slice('--phase='.length).replace(/^`|`$/g, '').trim();
      i++;
      continue;
    }
    if (arg === '--since' && i + 1 < argv.length) {
      sinceRef = argv[i + 1]!.trim();
      i += 2;
      continue;
    }
    if (arg.startsWith('--since=')) {
      sinceRef = arg.slice('--since='.length).trim();
      i++;
      continue;
    }
    if (arg === '--files' && i + 1 < argv.length) {
      for (const part of argv[i + 1]!.split(',')) {
        const trimmed = part.trim();
        if (trimmed) explicitFiles.push(trimmed);
      }
      i += 2;
      continue;
    }
    if (arg.startsWith('--files=')) {
      for (const part of arg.slice('--files='.length).split(',')) {
        const trimmed = part.trim();
        if (trimmed) explicitFiles.push(trimmed);
      }
      i++;
      continue;
    }
    if (arg === '--include-spec') {
      includeSpec = true;
      i++;
      continue;
    }
    if (arg === '--clip') {
      clip = true;
      i++;
      continue;
    }
    if (arg === '--no-clip') {
      clip = false;
      i++;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: npx tsx scripts/elephant-pack.ts [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--include-spec] [--clip]',
      );
      process.exit(0);
    }
    if (!arg.startsWith('-')) {
      for (const part of arg.split(',')) {
        const trimmed = part.trim();
        if (trimmed) explicitFiles.push(trimmed);
      }
    }
    i++;
  }

  return {
    phaseId,
    sinceRef,
    explicitFiles,
    includeSpec,
    clip,
  };
}

function inferCodeFenceLanguage(filePath: string): string {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case '.ts':
    case '.tsx':
      return 'ts';
    case '.js':
    case '.mjs':
    case '.cjs':
      return 'js';
    case '.html':
      return 'html';
    case '.css':
      return 'css';
    case '.json':
      return 'json';
    case '.md':
      return 'markdown';
    case '.wgsl':
      return 'wgsl';
    case '.sh':
      return 'bash';
    default:
      return 'text';
  }
}

function chooseSafeFence(content: string): string {
  let maxBackticks = 2;
  for (const match of content.matchAll(/`+/g)) {
    if (match[0].length > maxBackticks) {
      maxBackticks = match[0].length;
    }
  }
  return '`'.repeat(Math.max(3, maxBackticks + 1));
}

function isAutoExtractEligible(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/');
  if (
    norm === 'package-lock.json' ||
    norm.startsWith('dist/') ||
    norm.startsWith('node_modules/') ||
    norm.startsWith('lessons/') ||
    norm.startsWith('artifacts/') ||
    norm.startsWith('.agent/')
  ) {
    return false;
  }
  return (
    norm === 'index.html' ||
    norm.startsWith('src/') ||
    norm.startsWith('scripts/')
  );
}

function collectModifiedGitFiles(sinceRef: string): string[] {
  const committedOut = runGitReadOnly([
    'diff',
    '--name-only',
    `${sinceRef}..HEAD`,
  ]);
  const workingTreeOut = runGitReadOnly(['diff', '--name-only', 'HEAD']);

  const combined = new Set<string>();
  for (const raw of [
    ...committedOut.split(/\r?\n/),
    ...workingTreeOut.split(/\r?\n/),
  ]) {
    const trimmed = raw.trim();
    if (trimmed && isAutoExtractEligible(trimmed)) {
      combined.add(trimmed);
    }
  }
  return Array.from(combined);
}

function buildBootstrapPromptSection(): string {
  return [
    '## Section 1 — External Elephant Bootstrap Prompt',
    '',
    'You are acting as the **External Elephant** (macro-architect, cross-phase curriculum & systems planner, and adversarial code/spec reviewer) for **Electron Canvas** — a real-time 2D Particle-in-Cell (PIC) electrodynamics and semiconductor physics simulator in TypeScript and WebGPU.',
    '',
    '### Non-Negotiable Architectural Invariants',
    '1. **Strict Inward Layer Dependency Hierarchy:** `src/ui/ -> src/webgpu/ -> src/sim/`. Lower layers must never import from higher layers (`src/sim/` never imports from `src/webgpu/`, `src/ui/`, or DOM APIs; `src/webgpu/` never imports from `src/ui/`).',
    '2. **WebGPU Storage Buffer Ceiling:** `maxStorageBuffersPerShaderStage <= 8` (`src/webgpu/stages/push.ts`, `fields.ts`, and `bonds.ts` capture are already at `8/8`).',
    '3. **WebGPU Workgroup Ceiling:** `@workgroup_size(x, y, z)` product `<= 256` and workgroup shared memory `var<workgroup> <= 16 KB`.',
    '4. **Continuous `y-up` Coordinate System:** World/grid coordinates are continuous and `y`-up (`j = 0` is the **bottom** row on screen; cell `(i, j)` spans `[i, i+1) x [j, j+1)`).',
    '5. **100% CPU/WebGPU Parity & Strict Operator Locality:** Every physics stage in `src/sim/` and `src/webgpu/stages/` must preserve macroscopic statistical parity, conservation laws, curl-preserving incremental field coupling (`alpha = 0.55` at electrode faces, `0.0` in interior), and zero global topology sniffing.',
    '',
    '### How to Output Updates Back to the Local Execution Agent',
    'When responding to this artifact pack, structure your output in one or more of the following actionable formats:',
    '- **Ready-to-Run Local Agent Execution Prompt:** Self-contained implementation or remediation instructions ready to paste into the local agent (`/ladder execute phase <ID>`).',
    '- **Downstream Handoff Notes:** Exact CLI commands to log cross-phase constraints into `docs/IMPLEMENTATION-LADDER.md`:',
    '  - `/ladder add note to <ID> "<concise architectural or interface handoff note>"` (or `npm run ladder -- note <ID> "<note>"`)',
    '- **Validated 9-Section Phase Blocks:** Complete `## Phase `<ID>`: <Title>` Markdown blocks (containing `* **Phase ID:**`, `* **Status:**`, `* **Depends On (Upstream):**`, `* **Depended On By (Downstream):**`, `* **Functional Description:**`, `* **Architectural / Design Description:**`, `* **Prompt Metadata:**`, `* **Prompt for the Implementation Agent:**`, and `* **Missing Information / TODOs:**`) compatible with `npx tsx scripts/ladder.ts validate` or `/ladder add phase <ID> "<Title>" --after <UPSTREAM> --before <DOWNSTREAM>`.',
  ].join('\n');
}

function buildDagAndBriefSection(
  md: string,
  phases: readonly PhaseNode[],
  requestedPhaseId: string | undefined,
): { sectionText: string; resolvedSlug: string } {
  const validation = validateLadder(md, phases);
  const validationBadge = validation.valid
    ? `✓ VALID (${phases.length} phases, 0 unresolved refs, 0 cycles)`
    : `✗ INVALID (${validation.errors.join('; ')})`;

  const briefBlocks: string[] = [];
  let resolvedSlug = formatUtcTimestampSlug();

  if (requestedPhaseId) {
    const target = phases.find(
      (p) => p.id.toLowerCase() === requestedPhaseId.toLowerCase(),
    );
    if (!target) {
      console.error(
        `Phase "${requestedPhaseId}" not found in docs/IMPLEMENTATION-LADDER.md. Available: ${phases.map((p) => p.id).join(', ')}`,
      );
      process.exit(1);
    }
    resolvedSlug = target.id.replace(/[^0-9A-Za-z._-]/g, '_');
    briefBlocks.push(
      `### Selected Phase 1-Hop Context Brief (\`${target.id}\`)\n\n${formatBriefEnvelope(target, phases)}`,
    );
  } else {
    const donePhases = phases.filter((p) => isPhaseDone(p));
    const latestDone = donePhases[donePhases.length - 1];
    const nextReady =
      phases.find((p) => isPhaseInProgress(p)) ??
      phases.find((p) => isPhaseUnblocked(p, phases)) ??
      phases.find((p) => !isPhaseDone(p));

    if (latestDone) {
      briefBlocks.push(
        `### Most Recently Completed Phase (\`${latestDone.id}\`)\n\n${formatBriefEnvelope(latestDone, phases)}`,
      );
    }
    if (nextReady && (!latestDone || nextReady.id !== latestDone.id)) {
      briefBlocks.push(
        `### Next Unblocked / Active Phase (\`${nextReady.id}\`)\n\n${formatBriefEnvelope(nextReady, phases)}`,
      );
    }
  }

  const sectionText = [
    '## Section 2 — Live Ladder DAG State & Handoff Checkpoints',
    '',
    `- **Schema & DAG Validation:** ${validationBadge}`,
    '',
    '### DAG Status Table & Dependency Edges',
    '```text',
    formatDagStatusTable(phases),
    '```',
    '',
    '### Currently Implementable & Blocked Nodes',
    '```text',
    formatImplementableNodesReport(phases),
    '```',
    '',
    briefBlocks.join('\n\n---\n\n'),
  ].join('\n');

  return { sectionText, resolvedSlug };
}

function buildGitActivitySection(sinceRef: string): string {
  const recentCommits =
    runGitReadOnly(['log', '-n', '8', '--oneline']) ||
    '(No git commits found)';
  const committedDiffStat =
    runGitReadOnly(['diff', '--stat', `${sinceRef}..HEAD`]) ||
    `(No committed changes between ${sinceRef} and HEAD)`;
  const workingTreeStatus = runGitReadOnly(['status', '-s']);
  const workingTreeDiffStat = runGitReadOnly(['diff', '--stat', 'HEAD']);

  const parts: string[] = [
    '## Section 3 — Recent Git Activity & Changed Files (`--no-optional-locks`)',
    '',
    '### Recent Commits (`git --no-optional-locks log -n 8 --oneline`)',
    '```text',
    recentCommits,
    '```',
    '',
    `### Committed Diff Summary (\`git --no-optional-locks diff --stat ${sinceRef}..HEAD\`)`,
    '```text',
    committedDiffStat,
    '```',
  ];

  if (workingTreeStatus) {
    parts.push(
      '',
      '### Dirty Working Tree Status & Diff (`git --no-optional-locks diff --stat HEAD`)',
      '```text',
      workingTreeStatus,
      '',
      workingTreeDiffStat || '(Working tree diff stat empty)',
      '```',
    );
  }

  return parts.join('\n');
}

export function generateElephantPack(
  options: ElephantPackOptions,
): ElephantPackResult {
  const sinceRef = options.sinceRef || 'HEAD~1';
  const ladderMd = readFileSync(LADDER_PATH, 'utf8');
  const phases = parseLadder(ladderMd);

  const section1 = buildBootstrapPromptSection();
  const { sectionText: section2, resolvedSlug } = buildDagAndBriefSection(
    ladderMd,
    phases,
    options.phaseId,
  );
  const section3 = buildGitActivitySection(sinceRef);

  // Assemble ordered list of unique relative file paths for Section 4
  const orderedRelPaths: string[] = [];
  const seenPaths = new Set<string>();

  const addFileCandidate = (rawPath: string): void => {
    const abs = resolve(process.cwd(), rawPath);
    if (!existsSync(abs)) {
      return;
    }
    const rel = relative(process.cwd(), abs).replace(/\\/g, '/');
    if (!seenPaths.has(rel)) {
      seenPaths.add(rel);
      orderedRelPaths.push(rel);
    }
  };

  // Always include docs/IMPLEMENTATION-LADDER.md first (and docs/UI-UX-SPEC.md if --include-spec)
  addFileCandidate('docs/IMPLEMENTATION-LADDER.md');
  if (options.includeSpec) {
    addFileCandidate('docs/UI-UX-SPEC.md');
  }

  // Add explicitly requested files (--files or positional args)
  for (const explicit of options.explicitFiles) {
    addFileCandidate(explicit);
  }

  // Add modified files in src/, scripts/, or index.html from git diff
  for (const modFile of collectModifiedGitFiles(sinceRef)) {
    addFileCandidate(modFile);
  }

  const fileBlocks: string[] = [];
  for (const relPath of orderedRelPaths) {
    const absPath = resolve(process.cwd(), relPath);
    const content = readFileSync(absPath, 'utf8');
    const fence = chooseSafeFence(content);
    const lang = inferCodeFenceLanguage(relPath);
    const lines = content.split(/\r?\n/).length;
    fileBlocks.push(
      [
        `### File: \`${relPath}\` (${lines} lines)`,
        `${fence}${lang}`,
        content.trimEnd(),
        fence,
      ].join('\n'),
    );
  }

  const section4 = [
    '## Section 4 — Targeted Code Extract',
    '',
    `Included files (${orderedRelPaths.length}): ${orderedRelPaths.map((p) => `\`${p}\``).join(', ')}`,
    '',
    fileBlocks.join('\n\n'),
  ].join('\n');

  const fullArtifact = [
    `# Electron Canvas — External Elephant Context Pack (${options.phaseId ? `Phase ${options.phaseId}` : resolvedSlug})`,
    '',
    `> Generated: \`${new Date().toISOString()}\` | Git Base: \`${sinceRef}\` | Included Files: \`${orderedRelPaths.length}\``,
    '',
    section1,
    '',
    '---',
    '',
    section2,
    '',
    '---',
    '',
    section3,
    '',
    '---',
    '',
    section4,
    '',
  ].join('\n');

  const artifactsDir = resolve(process.cwd(), 'artifacts');
  mkdirSync(artifactsDir, { recursive: true });

  const archivePath = resolve(
    artifactsDir,
    `elephant-pack-${resolvedSlug}.md`,
  );
  const latestPath = resolve(artifactsDir, 'elephant-pack-latest.md');

  writeFileSync(archivePath, fullArtifact, 'utf8');
  writeFileSync(latestPath, fullArtifact, 'utf8');

  const lineCount = fullArtifact.split(/\r?\n/).length;
  const charCount = fullArtifact.length;
  const approxTokens = Math.round(charCount / 4);

  const relArchive = relative(process.cwd(), archivePath).replace(/\\/g, '/');
  const relLatest = relative(process.cwd(), latestPath).replace(/\\/g, '/');

  console.log('\n🐘 EXTERNAL ELEPHANT CONTEXT ARTIFACT GENERATED');
  console.log(`  - Archive Path:   ${relArchive}`);
  console.log(`  - Latest Pointer: ${relLatest}`);
  console.log(
    `  - Included Files (${orderedRelPaths.length}): ${orderedRelPaths.join(', ')}`,
  );
  console.log(
    `  - Size Metrics:   ${lineCount} lines │ ${charCount} chars │ ~${approxTokens} tokens`,
  );

  if (options.clip) {
    tryCopyToClipboard(
      fullArtifact,
      `External Elephant Pack (${relLatest})`,
      false,
    );
  }

  return {
    archivePath,
    latestPath,
    includedFiles: orderedRelPaths,
    lineCount,
    charCount,
    approxTokens,
  };
}

export function main(argv: readonly string[] = process.argv.slice(2)): void {
  const options = parseCliArgs(argv);
  generateElephantPack(options);
}

const isMainModule =
  process.argv[1] !== undefined &&
  resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  main();
}
