#!/usr/bin/env tsx
/**
 * @module scripts/elephant-pack.ts — External Elephant context artifact generator for Electron Canvas.
 * @scope Assembles a self-contained Markdown artifact (`artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`) containing the External Elephant bootstrap prompt, live DAG state, 1-hop phase brief(s), recent git activity (`--no-optional-locks`), and production code / context extracts.
 * @anti-scope Must never modify source files under `src/` or `tests/` or invoke git operations without `--no-optional-locks`.
 * @invariants
 * - THE generator SHALL import `parseLadder`, `validateLadder`, `extractReferencedPhaseIds`, and `formatBriefEnvelope` from `./ladder.js` with zero external npm dependencies and zero `any`.
 * - THE generator SHALL include full production code (`index.html` + `src/**` in inward layer order `src/sim` -> `src/webgpu` -> `src/ui`) and `docs/UI-UX-SPEC.md` by default unless opt-in reduction flags (`--diff-only`, `--smart`, `--no-spec`, `--only`, `--exclude`) are passed.
 * - THE generator SHALL always execute read-only git commands with `--no-optional-locks` (and `GIT_OPTIONAL_LOCKS=0`) so `.git/index.lock` never fails in sandboxed WSL2 environments.
 * - THE generator SHALL write both `artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`, print file/line/token telemetry to stdout, and optionally copy to Windows clipboard when `--clip` is passed.
 */

import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  LADDER_PATH,
  type PhaseNode,
  extractReferencedPhaseIds,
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

export type PackMode = 'full' | 'smart' | 'diff';

export interface ElephantPackOptions {
  phaseId?: string;
  sinceRef?: string;
  explicitFiles: string[];
  includeSpec: boolean;
  clip: boolean;
  clipDelta?: boolean;
  mode: PackMode;
  onlyPrefixes: string[];
  excludePrefixes: string[];
  includeTests: boolean;
  includeScripts: boolean;
}

export interface ElephantPackResult {
  archivePath: string;
  latestPath: string;
  fullArchivePath: string;
  fullLatestPath: string;
  deltaArchivePath: string;
  deltaLatestPath: string;
  includedFiles: string[];
  deltaIncludedFiles: string[];
  lineCount: number;
  charCount: number;
  approxTokens: number;
  deltaLineCount: number;
  deltaCharCount: number;
  deltaApproxTokens: number;
  mode: PackMode;
}

const CODE_EXTENSIONS = new Set<string>(['.ts', '.wgsl']);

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
  let includeSpec = true;
  let clip = false;
  let clipDelta = false;
  let mode: PackMode = 'full';
  const onlyPrefixes: string[] = [];
  const excludePrefixes: string[] = [];
  let includeTests = false;
  let includeScripts = false;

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
    if (arg === '--no-spec') {
      includeSpec = false;
      i++;
      continue;
    }
    if (arg === '--diff-only' || arg === '--changed-only') {
      mode = 'diff';
      i++;
      continue;
    }
    if (arg === '--smart' || arg === '--phase-only') {
      mode = 'smart';
      i++;
      continue;
    }
    if (arg === '--only' && i + 1 < argv.length) {
      for (const part of argv[i + 1]!.split(',')) {
        const trimmed = part.trim();
        if (trimmed) onlyPrefixes.push(trimmed);
      }
      i += 2;
      continue;
    }
    if (arg.startsWith('--only=')) {
      for (const part of arg.slice('--only='.length).split(',')) {
        const trimmed = part.trim();
        if (trimmed) onlyPrefixes.push(trimmed);
      }
      i++;
      continue;
    }
    if (arg === '--exclude' && i + 1 < argv.length) {
      for (const part of argv[i + 1]!.split(',')) {
        const trimmed = part.trim();
        if (trimmed) excludePrefixes.push(trimmed);
      }
      i += 2;
      continue;
    }
    if (arg.startsWith('--exclude=')) {
      for (const part of arg.slice('--exclude='.length).split(',')) {
        const trimmed = part.trim();
        if (trimmed) excludePrefixes.push(trimmed);
      }
      i++;
      continue;
    }
    if (arg === '--include-tests') {
      includeTests = true;
      i++;
      continue;
    }
    if (arg === '--include-scripts') {
      includeScripts = true;
      i++;
      continue;
    }
    if (arg === '--clip') {
      clip = true;
      i++;
      continue;
    }
    if (arg === '--clip-delta') {
      clipDelta = true;
      i++;
      continue;
    }
    if (arg === '--no-clip') {
      clip = false;
      clipDelta = false;
      i++;
      continue;
    }
    if (arg === '--help' || arg === '-h') {
      console.log(
        'Usage: npx tsx scripts/elephant-pack.ts [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--diff-only] [--smart] [--only <prefixes>] [--exclude <prefixes>] [--include-spec] [--no-spec] [--include-tests] [--include-scripts] [--clip] [--clip-delta]',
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
    clipDelta,
    mode,
    onlyPrefixes,
    excludePrefixes,
    includeTests,
    includeScripts,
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

function isEligibleExtractedFile(relPath: string): boolean {
  const norm = relPath.replace(/\\/g, '/');
  if (
    norm === 'package-lock.json' ||
    norm.startsWith('dist/') ||
    norm.startsWith('node_modules/') ||
    norm.startsWith('lessons/') ||
    norm.startsWith('artifacts/') ||
    norm.startsWith('.agent/') ||
    norm.startsWith('.git/') ||
    norm.startsWith('.codegraph/') ||
    norm.startsWith('.graphify')
  ) {
    return false;
  }
  return true;
}

function isAutoExtractEligibleForGit(relPath: string): boolean {
  if (!isEligibleExtractedFile(relPath)) return false;
  const norm = relPath.replace(/\\/g, '/');
  return (
    norm === 'index.html' ||
    norm.startsWith('src/') ||
    norm.startsWith('scripts/') ||
    norm.startsWith('tests/') ||
    norm.startsWith('docs/')
  );
}

function collectModifiedGitFiles(sinceRef: string): string[] {
  const committedOut = runGitReadOnly([
    'diff',
    '--name-only',
    `${sinceRef}..HEAD`,
  ]);
  const workingTreeOut = runGitReadOnly(['diff', '--name-only', 'HEAD']);
  const untrackedOut = runGitReadOnly(['ls-files', '--others', '--exclude-standard']);

  const combined = new Set<string>();
  for (const raw of [
    ...committedOut.split(/\r?\n/),
    ...workingTreeOut.split(/\r?\n/),
    ...untrackedOut.split(/\r?\n/),
  ]) {
    const trimmed = raw.trim();
    if (trimmed && isAutoExtractEligibleForGit(trimmed)) {
      combined.add(trimmed);
    }
  }
  return Array.from(combined);
}

function walkFilesRecursively(dir: string, validExts: Set<string>): string[] {
  const absDir = resolve(process.cwd(), dir);
  if (!existsSync(absDir)) return [];
  const entries = readdirSync(absDir, { withFileTypes: true });
  const files: string[] = [];
  for (const entry of entries) {
    const fullPath = resolve(absDir, entry.name);
    const rel = relative(process.cwd(), fullPath).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      files.push(...walkFilesRecursively(rel, validExts));
    } else if (entry.isFile()) {
      const ext = extname(entry.name).toLowerCase();
      if (validExts.has(ext)) {
        files.push(rel);
      }
    }
  }
  return files;
}

function extractBacktickedFilePaths(text: string): string[] {
  const matches = new Set<string>();
  const regex = /`([0-9A-Za-z_.\-\/]+(?::[0-9\-]+)?)`/g;
  for (const m of text.matchAll(regex)) {
    const raw = m[1];
    if (!raw) continue;
    const cleanPath = raw.split(':')[0]!.trim();
    if (!cleanPath || cleanPath.startsWith('-') || cleanPath.startsWith('.')) {
      continue;
    }
    if (
      cleanPath === 'index.html' ||
      cleanPath.includes('/') ||
      cleanPath.endsWith('.ts') ||
      cleanPath.endsWith('.js') ||
      cleanPath.endsWith('.json') ||
      cleanPath.endsWith('.html') ||
      cleanPath.endsWith('.md') ||
      cleanPath.endsWith('.wgsl')
    ) {
      const abs = resolve(process.cwd(), cleanPath);
      if (existsSync(abs)) {
        try {
          if (statSync(abs).isFile()) {
            const rel = relative(process.cwd(), abs).replace(/\\/g, '/');
            if (isEligibleExtractedFile(rel)) {
              matches.add(rel);
            }
          }
        } catch {
          // ignore stat errors
        }
      }
    }
  }
  return Array.from(matches).sort();
}

function matchesPrefix(filePath: string, prefixes: readonly string[]): boolean {
  const norm = filePath.replace(/\\/g, '/');
  return prefixes.some((p) => {
    const clean = p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/$/, '');
    return norm === clean || norm.startsWith(`${clean}/`);
  });
}

function resolveTargetPhase(
  phases: readonly PhaseNode[],
  requestedPhaseId: string | undefined,
): PhaseNode | undefined {
  if (requestedPhaseId) {
    return phases.find(
      (p) => p.id.toLowerCase() === requestedPhaseId.toLowerCase(),
    );
  }
  return (
    phases.find((p) => isPhaseInProgress(p)) ??
    phases.find((p) => isPhaseUnblocked(p, phases)) ??
    phases.find((p) => !isPhaseDone(p)) ??
    phases[phases.length - 1]
  );
}

function buildBootstrapPromptSection(): string {
  return [
    '## Section 1 — External Elephant Bootstrap Prompt',
    '',
    'You are acting as the **External Elephant** (macro-architect, cross-phase curriculum & systems planner, and adversarial code/spec reviewer) for **Electron Canvas** — a real-time 2D Particle-in-Cell (PIC) electrodynamics and semiconductor physics simulator in TypeScript and WebGPU.',
    '',
    '### Non-Negotiable Architectural Invariants',
    '1. **Strict Inward Layer Dependency Hierarchy:** `src/ui/ -> src/webgpu/ -> src/sim/`, where `src/sim/` is the shared schema and setup layer and its CPU time-stepping solver is frozen (ADR-0021). Lower layers must never import from higher layers (`src/sim/` never imports from `src/webgpu/`, `src/ui/`, or DOM APIs; `src/webgpu/` never imports from `src/ui/`).',
    '2. **WebGPU Storage Buffer Ceiling:** `maxStorageBuffersPerShaderStage <= 8` (`src/webgpu/stages/push.ts`, `fields.ts`, and `bonds.ts` capture are already at `8/8`).',
    '3. **WebGPU Workgroup Ceiling:** `@workgroup_size(x, y, z)` product `<= 256` and workgroup shared memory `var<workgroup> <= 16 KB`.',
    '4. **Continuous `y-up` Coordinate System:** World/grid coordinates are continuous and `y`-up (`j = 0` is the **bottom** row on screen; cell `(i, j)` spans `[i, i+1) x [j, j+1)`).',
    '5. **WebGPU First-Principles Invariants & Strict Operator Locality (ADR-0021):** Every physics stage in `src/webgpu/stages/` must preserve conservation laws, curl-preserving incremental field coupling (`alpha = 0.55` at electrode faces, `0.0` in interior), and zero global topology sniffing. Physics claims are verified by the ADR-0021 oracle hierarchy, never by CPU/GPU comparison or stored outputs of coupled simulations.',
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
  const targetPhase = resolveTargetPhase(phases, options.phaseId);

  const section1 = buildBootstrapPromptSection();
  const { sectionText: section2, resolvedSlug } = buildDagAndBriefSection(
    ladderMd,
    phases,
    options.phaseId,
  );
  const section3 = buildGitActivitySection(sinceRef);

  // Ordered candidate file collector
  const candidates: string[] = [];

  // 1. Always include docs/IMPLEMENTATION-LADDER.md
  candidates.push('docs/IMPLEMENTATION-LADDER.md');

  // 2. Include docs/UI-UX-SPEC.md (default true unless --no-spec)
  if (options.includeSpec) {
    candidates.push('docs/UI-UX-SPEC.md');
  }

  // 3. Mode-specific code extraction
  if (options.mode === 'full') {
    // Include index.html
    candidates.push('index.html');

    // Inward-layer production code: src/sim/** -> src/webgpu/** -> src/ui/** -> other src/**
    const simFiles = walkFilesRecursively('src/sim', CODE_EXTENSIONS).sort();
    const webgpuFiles = walkFilesRecursively('src/webgpu', CODE_EXTENSIONS).sort();
    const uiFiles = walkFilesRecursively('src/ui', CODE_EXTENSIONS).sort();
    const otherSrcFiles = walkFilesRecursively('src', CODE_EXTENSIONS)
      .filter(
        (f) =>
          !f.startsWith('src/sim/') &&
          !f.startsWith('src/webgpu/') &&
          !f.startsWith('src/ui/'),
      )
      .sort();
    candidates.push(...simFiles, ...webgpuFiles, ...uiFiles, ...otherSrcFiles);

    // Auto-extract phase-referenced files mentioned in backticks in the target phase
    if (targetPhase) {
      candidates.push(...extractBacktickedFilePaths(targetPhase.rawBlock));
    }
  } else if (options.mode === 'smart') {
    // Smart mode: Extract files referenced in target phase + its 1-hop upstream and downstream phases
    if (targetPhase) {
      const upstreamIds = extractReferencedPhaseIds(targetPhase.dependsOn, phases);
      const downstreamIds = extractReferencedPhaseIds(targetPhase.dependedOnBy, phases);
      const byId = new Map<string, PhaseNode>(
        phases.map((p) => [p.id.toUpperCase(), p]),
      );

      const relevantTexts: string[] = [targetPhase.rawBlock];
      for (const uid of upstreamIds) {
        const node = byId.get(uid.toUpperCase());
        if (node) relevantTexts.push(node.rawBlock);
      }
      for (const did of downstreamIds) {
        const node = byId.get(did.toUpperCase());
        if (node) relevantTexts.push(node.rawBlock);
      }

      candidates.push(
        ...extractBacktickedFilePaths(relevantTexts.join('\n\n')),
      );
    }
  }

  // 4. In all modes, include modified git files since sinceRef
  candidates.push(...collectModifiedGitFiles(sinceRef));

  // 5. Opt-in tests and scripts flags
  if (options.includeTests) {
    candidates.push(
      ...walkFilesRecursively('tests', new Set(['.ts'])).sort(),
    );
  }
  if (options.includeScripts) {
    candidates.push(
      ...walkFilesRecursively('scripts', new Set(['.ts'])).sort(),
    );
  }

  // 6. Explicitly passed files (--files or positional)
  candidates.push(...options.explicitFiles);

  // Filter, validate existence, deduplicate while preserving inward order
  const orderedRelPaths: string[] = [];
  const seenPaths = new Set<string>();

  for (const rawPath of candidates) {
    const abs = resolve(process.cwd(), rawPath);
    if (!existsSync(abs)) continue;
    let isFile = false;
    try {
      isFile = statSync(abs).isFile();
    } catch {
      continue;
    }
    if (!isFile) continue;

    const rel = relative(process.cwd(), abs).replace(/\\/g, '/');
    if (!isEligibleExtractedFile(rel)) continue;

    // Apply --exclude prefix filter (excludes matching files)
    if (options.excludePrefixes.length > 0 && matchesPrefix(rel, options.excludePrefixes)) {
      continue;
    }

    // Apply --only prefix filter to code files (preserving ladder spec unless explicitly excluded)
    const isSpecDoc =
      rel === 'docs/IMPLEMENTATION-LADDER.md' || rel === 'docs/UI-UX-SPEC.md';
    if (
      options.onlyPrefixes.length > 0 &&
      !isSpecDoc &&
      !matchesPrefix(rel, options.onlyPrefixes)
    ) {
      continue;
    }

    if (!seenPaths.has(rel)) {
      seenPaths.add(rel);
      orderedRelPaths.push(rel);
    }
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
    '## Section 4 — Production Code & Context Extract',
    '',
    `Included files (${orderedRelPaths.length}, mode: \`${options.mode}\`): ${orderedRelPaths.map((p) => `\`${p}\``).join(', ')}`,
    '',
    fileBlocks.join('\n\n'),
  ].join('\n');

  const nowIso = new Date().toISOString();
  const fullArtifact = [
    `# Electron Canvas — External Elephant Context Pack (${options.phaseId ? `Phase ${options.phaseId}` : resolvedSlug}) [FULL]`,
    '',
    `> Generated: \`${nowIso}\` | Mode: \`${options.mode}\` | Git Base: \`${sinceRef}\` | Included Files: \`${orderedRelPaths.length}\``,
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

  // Build Delta + 1-Hop Pack (Sections 1-3 + unified git diff + Section 4 with only docs/IMPLEMENTATION-LADDER.md, git-modified production files, and target-phase backticked production files)
  const deltaCandidates: string[] = ['docs/IMPLEMENTATION-LADDER.md'];
  deltaCandidates.push(...collectModifiedGitFiles(sinceRef));
  if (targetPhase) {
    deltaCandidates.push(...extractBacktickedFilePaths(targetPhase.rawBlock));
  } else {
    deltaCandidates.push(...extractBacktickedFilePaths(section2));
  }
  deltaCandidates.push(...options.explicitFiles);

  const deltaOrderedRelPaths: string[] = [];
  const deltaSeenPaths = new Set<string>();
  for (const rawPath of deltaCandidates) {
    const abs = resolve(process.cwd(), rawPath);
    if (!existsSync(abs)) continue;
    let isFile = false;
    try {
      isFile = statSync(abs).isFile();
    } catch {
      continue;
    }
    if (!isFile) continue;
    const rel = relative(process.cwd(), abs).replace(/\\/g, '/');
    if (!isEligibleExtractedFile(rel)) continue;
    // Omit docs/UI-UX-SPEC.md, docs/mockups/**, and tests/** from lightweight delta pack unless explicitly requested
    if (
      (rel === 'docs/UI-UX-SPEC.md' ||
        rel.startsWith('docs/mockups/') ||
        (!options.includeTests && rel.startsWith('tests/'))) &&
      !options.explicitFiles.includes(rel)
    ) {
      continue;
    }
    if (!deltaSeenPaths.has(rel)) {
      deltaSeenPaths.add(rel);
      deltaOrderedRelPaths.push(rel);
    }
  }

  const unifiedGitDiff =
    runGitReadOnly(['diff', sinceRef]) ||
    runGitReadOnly(['diff', `${sinceRef}..HEAD`]) ||
    '(No unified diff changes since ' + sinceRef + ')';
  const diffFence = chooseSafeFence(unifiedGitDiff);
  const deltaDiffSection = [
    `### Unified Git Diff (\`git --no-optional-locks diff ${sinceRef}\`)`,
    `${diffFence}diff`,
    unifiedGitDiff,
    diffFence,
  ].join('\n');

  const deltaFileBlocks: string[] = [];
  for (const relPath of deltaOrderedRelPaths) {
    const absPath = resolve(process.cwd(), relPath);
    const content = readFileSync(absPath, 'utf8');
    const fence = chooseSafeFence(content);
    const lang = inferCodeFenceLanguage(relPath);
    const lines = content.split(/\r?\n/).length;
    deltaFileBlocks.push(
      [
        `### File: \`${relPath}\` (${lines} lines)`,
        `${fence}${lang}`,
        content.trimEnd(),
        fence,
      ].join('\n'),
    );
  }

  const deltaSection4 = [
    '## Section 4 — Delta & 1-Hop Context Extract',
    '',
    `Included files (${deltaOrderedRelPaths.length}, mode: \`delta+1-hop\`): ${deltaOrderedRelPaths.map((p) => `\`${p}\``).join(', ')}`,
    '',
    deltaFileBlocks.join('\n\n'),
  ].join('\n');

  const deltaArtifact = [
    `# Electron Canvas — External Elephant Context Pack (${options.phaseId ? `Phase ${options.phaseId}` : resolvedSlug}) [DELTA + 1-HOP]`,
    '',
    `> Generated: \`${nowIso}\` | Mode: \`delta+1-hop\` | Git Base: \`${sinceRef}\` | Included Files: \`${deltaOrderedRelPaths.length}\``,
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
    deltaDiffSection,
    '',
    '---',
    '',
    deltaSection4,
    '',
  ].join('\n');

  const artifactsDir = resolve(process.cwd(), 'artifacts');
  mkdirSync(artifactsDir, { recursive: true });

  const fullArchivePath = resolve(
    artifactsDir,
    `elephant-pack-${resolvedSlug}-full.md`,
  );
  const archivePath = resolve(
    artifactsDir,
    `elephant-pack-${resolvedSlug}.md`,
  );
  const fullLatestPath = resolve(artifactsDir, 'elephant-pack-latest-full.md');
  const latestPath = resolve(artifactsDir, 'elephant-pack-latest.md');

  const deltaArchivePath = resolve(
    artifactsDir,
    `elephant-pack-${resolvedSlug}-delta.md`,
  );
  const deltaLatestPath = resolve(artifactsDir, 'elephant-pack-latest-delta.md');

  writeFileSync(fullArchivePath, fullArtifact, 'utf8');
  writeFileSync(archivePath, fullArtifact, 'utf8');
  writeFileSync(fullLatestPath, fullArtifact, 'utf8');
  writeFileSync(latestPath, fullArtifact, 'utf8');

  writeFileSync(deltaArchivePath, deltaArtifact, 'utf8');
  writeFileSync(deltaLatestPath, deltaArtifact, 'utf8');

  const lineCount = fullArtifact.split(/\r?\n/).length;
  const charCount = fullArtifact.length;
  const approxTokens = Math.round(charCount / 4);

  const deltaLineCount = deltaArtifact.split(/\r?\n/).length;
  const deltaCharCount = deltaArtifact.length;
  const deltaApproxTokens = Math.round(deltaCharCount / 4);

  const relFullArchive = relative(process.cwd(), fullArchivePath).replace(/\\/g, '/');
  const relFullLatest = relative(process.cwd(), fullLatestPath).replace(/\\/g, '/');
  const relLatest = relative(process.cwd(), latestPath).replace(/\\/g, '/');
  const relDeltaArchive = relative(process.cwd(), deltaArchivePath).replace(/\\/g, '/');
  const relDeltaLatest = relative(process.cwd(), deltaLatestPath).replace(/\\/g, '/');

  console.log('\n🐘 EXTERNAL ELEPHANT CONTEXT ARTIFACTS GENERATED (FULL + DELTA)');
  console.log(`  - Full Archive:   ${relFullArchive}`);
  console.log(`  - Full Latest:    ${relFullLatest} (and ${relLatest})`);
  console.log(
    `  - Full Files (${orderedRelPaths.length}): ${orderedRelPaths.join(', ')}`,
  );
  console.log(
    `  - Full Metrics:   ${lineCount} lines │ ${charCount} chars │ ~${approxTokens} tokens`,
  );
  console.log(`  - Delta Archive:  ${relDeltaArchive}`);
  console.log(`  - Delta Latest:   ${relDeltaLatest}`);
  console.log(
    `  - Delta Files (${deltaOrderedRelPaths.length}): ${deltaOrderedRelPaths.join(', ')}`,
  );
  console.log(
    `  - Delta Metrics:  ${deltaLineCount} lines │ ${deltaCharCount} chars │ ~${deltaApproxTokens} tokens`,
  );

  if (options.clipDelta) {
    tryCopyToClipboard(
      deltaArtifact,
      `External Elephant Delta Pack (${relDeltaLatest})`,
      false,
    );
  } else if (options.clip) {
    tryCopyToClipboard(
      fullArtifact,
      `External Elephant Full Pack (${relLatest})`,
      false,
    );
  }

  return {
    archivePath,
    latestPath,
    fullArchivePath,
    fullLatestPath,
    deltaArchivePath,
    deltaLatestPath,
    includedFiles: orderedRelPaths,
    deltaIncludedFiles: deltaOrderedRelPaths,
    lineCount,
    charCount,
    approxTokens,
    deltaLineCount,
    deltaCharCount,
    deltaApproxTokens,
    mode: options.mode,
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
