#!/usr/bin/env node
/**
 * @module scripts/export-audit-artifacts.mjs — Writes Markdown bundles for an external reviewer: a review digest that fits its retrieval window, the governance rules and, with `--full`, the code snapshot and generated indexes.
 * @scope Owns `CONFIG`, the `npm run audit:export` entry point and its `--review <path>`, `--phase <ID>` and `--full` options.
 * @anti-scope Must never write outside the output directory, read untracked files for the codebase snapshot, change repository state, or pick up a review that does not belong to the active phase.
 * @invariants
 * - THE exporter SHALL write `process.env.EC_AUDIT_EXPORT_DIR`, resolved against the repository root, or `CONFIG.defaultOutDir`, and SHALL accept an existing mounted directory or symlink there.
 * - THE review digest SHALL stay within `CONFIG.reviewLimitBytes` and SHALL put the phase, gate, review brief, findings, mutant table and slice in that order, marking anything it truncates or omits.
 * - THE exporter SHALL include a review only from `--review` or a file named for the active phase, never the newest review on disk.
 * - WITHOUT `--full`, THE exporter SHALL delete the heavy bundles from the output directory, because they crowd the review out of the reviewer's search index.
 * - THE exporter SHALL write every bundle it owns even when an optional input is missing, and SHALL name each missing input.
 * - WHEN `--review` names a missing file, THE exporter SHALL exit non-zero and write nothing.
 * - THE codebase snapshot SHALL hold tracked text files only, each under a `# FILE: <path>` heading, with its lines unchanged so citations stay checkable.
 * @see ../.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const REFERENCES = '.agents/plugins/electron-canvas/skills/external-elephant-ladder/references';

const CONFIG = {
  outDirEnv: 'EC_AUDIT_EXPORT_DIR',
  defaultOutDir: 'artifacts/audit',
  tmpDir: '.agent/tmp',
  sliceFile: /^phase-(.+)-slice\.md$/,
  reviewLimitBytes: 14_000,
  phaseReviews: (id) => [`.agent/tmp/${id.toLowerCase()}-external-review.md`, `.agent/tmp/phase-${id}-review.md`],
  phaseReports: (id) => [`.agent/tmp/phase-${id}-goldfish-2.md`, `.agent/tmp/phase-${id}-goldfish.md`],
  phaseGate: (id) => `.agent/tmp/phase-${id}-goldfish-gate.json`,
  phaseSlice: (id) => `.agent/tmp/phase-${id}-slice.md`,
  phaseMutants: (id) => `docs/audits/${id}-mutants.json`,
  findingLine: /^(?:#{2,4} |[-*] \*\*)G[1-5]-\d+\b/,
  findingEnd: /^(?:#{1,4} |---$|\d+ 🔴)/,
  governanceFiles: [
    'AGENTS.md',
    `${REFERENCES}/elephant-contract.md`,
    `${REFERENCES}/goldfish-contract.md`,
    `${REFERENCES}/worker-contract.md`,
    'docs/IMPLEMENTATION-LADDER.md',
    'docs/KNOWN-INCONSISTENCIES.md',
  ],
  logFiles: ['docs/logs/ELEPHANT-LOG.md', 'docs/logs/GOLDFISH-LOG.md', 'docs/logs/WORKER-LOG.md'],
  logTailLines: 50,
  snapshotRoots: ['src/', 'scripts/', 'docs/adr/', 'tests/'],
  graphFiles: [
    'graphify-out/GRAPH_REPORT.md',
    'docs/generated/MODULE-CONTRACTS.md',
    'docs/generated/WGSL-INDEX.md',
    'docs/generated/LESSON-INDEX.md',
    'docs/generated/DOM-INDEX.md',
  ],
  bundles: {
    review: 'AUDIT-REVIEW-LATEST.md',
    governance: 'AUDIT-GOVERNANCE-AND-LADDER.md',
    snapshot: 'AUDIT-CODEBASE-SNAPSHOT.md',
    graph: 'AUDIT-GRAPH-AND-CONTRACTS.md',
  },
  fullOnly: ['snapshot', 'graph'],
};

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const absolute = (rel) => path.resolve(ROOT, rel);

function optionValue(argv, name) {
  const at = argv.indexOf(name);
  return at >= 0 ? argv[at + 1] : undefined;
}

function git(...args) {
  try {
    return execFileSync('git', ['--no-optional-locks', ...args], { cwd: ROOT, encoding: 'utf8', maxBuffer: 256 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
  } catch {
    return '';
  }
}

function newestInTmp(pattern) {
  const dir = absolute(CONFIG.tmpDir);
  if (!fs.existsSync(dir)) return null;
  const candidates = fs.readdirSync(dir).filter((name) => pattern.test(name)).map((name) => ({ name, mtimeMs: fs.statSync(path.join(dir, name)).mtimeMs }));
  candidates.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return candidates[0]?.name ?? null;
}

/** One file under a `# FILE:` heading. Code goes in a tilde fence, so backtick fences inside it stay literal. */
function section(rel, text) {
  if (rel.endsWith('.md')) return `# FILE: ${rel}\n\n${text}\n`;
  return `# FILE: ${rel}\n\n~~~~~~\n${text}\n~~~~~~\n`;
}

function fileSection(rel) {
  const file = absolute(rel);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return `# FILE: ${rel}\n\n(missing when this bundle was exported)\n`;
  return section(rel, fs.readFileSync(file, 'utf8').replace(/\n$/, ''));
}

function tailSection(rel, lines) {
  const file = absolute(rel);
  if (!fs.existsSync(file)) return `# FILE: ${rel}\n\n(missing when this bundle was exported)\n`;
  const all = fs.readFileSync(file, 'utf8').replace(/\n$/, '').split('\n');
  return `# FILE: ${rel} (last ${Math.min(lines, all.length)} of ${all.length} lines)\n\n${all.slice(-lines).join('\n')}\n`;
}

function readIfPresent(rel) {
  const file = absolute(rel);
  return fs.existsSync(file) && fs.statSync(file).isFile() ? fs.readFileSync(file, 'utf8') : null;
}

/** The `### G1-1 …` blocks of a report, without the stage narrative around them. */
function findingBlocks(report) {
  const blocks = [];
  let current = null;
  for (const line of report.split('\n')) {
    if (CONFIG.findingLine.test(line)) {
      current = [line];
      blocks.push(current);
    } else if (CONFIG.findingEnd.test(line)) {
      current = null;
    } else if (current) {
      current.push(line);
    }
  }
  return blocks.map((block) => block.join('\n').trimEnd());
}

function gateSummary(gateText) {
  try {
    const gate = JSON.parse(gateText);
    const { passed, requiresOperatorApproval, auditClean, auditEntries, stages, counts, countsMatch, unparsed, missingSnippets } = gate;
    return JSON.stringify({ passed, requiresOperatorApproval, auditClean, auditEntries, denials: gate.violations?.length ?? null, breaches: gate.breaches?.length ?? null, stages, counts, countsMatch, unparsed, missingSnippets });
  } catch {
    return '(the gate file could not be read as JSON)';
  }
}

function mutantTable(specText) {
  try {
    const spec = JSON.parse(specText);
    const mutants = Array.isArray(spec) ? spec : (spec.mutants ?? []);
    return ['| id | targetFile | targetTest | archetype |', '| :--- | :--- | :--- | :--- |', ...mutants.map((m) => `| ${m.id} | ${m.targetFile} | ${m.targetTest} | ${m.archetype} |`)].join('\n');
  } catch {
    return '(the mutant spec could not be read as JSON)';
  }
}

/** Cuts text to `limit` UTF-8 bytes on a line boundary and says what was lost. */
function fit(text, limit, source) {
  const size = Buffer.byteLength(text);
  if (size <= limit) return text;
  const marker = `\n\n(truncated: ${size} bytes in full; see ${source})\n`;
  const room = limit - Buffer.byteLength(marker);
  if (room <= 0) return '';
  const cut = Buffer.from(text).subarray(0, room).toString('utf8').replace(/�+$/, '');
  const lastLine = cut.lastIndexOf('\n');
  return `${lastLine > 0 ? cut.slice(0, lastLine) : cut}${marker}`;
}

/** Highest signal first, so a retrieval window that keeps only the top of the file still holds the decision. */
function reviewDigest(reviewPath, phaseId, head) {
  const review = reviewPath ?? (phaseId ? CONFIG.phaseReviews(phaseId).find((rel) => fs.existsSync(absolute(rel))) : undefined);
  const reportPath = phaseId ? CONFIG.phaseReports(phaseId).find((rel) => fs.existsSync(absolute(rel))) : undefined;
  const gateText = phaseId ? readIfPresent(CONFIG.phaseGate(phaseId)) : null;
  const specText = phaseId ? readIfPresent(CONFIG.phaseMutants(phaseId)) : null;
  const sliceText = phaseId ? readIfPresent(CONFIG.phaseSlice(phaseId)) : null;
  const findings = reportPath ? findingBlocks(readIfPresent(reportPath)) : [];

  const sections = [
    { text: `# Review digest\n\nPhase: ${phaseId ?? '(no phase slice found)'}\nHEAD: ${head}\nGate: ${gateText ? gateSummary(gateText) : '(no gate yet)'}\n`, source: 'the gate file' },
    { text: review ? `# Review brief: ${review}\n\n${readIfPresent(review)}\n` : '# Review brief\n\n(no review file for this phase)\n', source: review ?? 'none' },
    { text: `# Findings: ${reportPath ?? 'no report'}\n\n${findings.length > 0 ? findings.join('\n\n') : '(no findings parsed)'}\n`, source: reportPath ?? 'none' },
    { text: `# Mutants\n\n${specText ? mutantTable(specText) : '(no mutant spec)'}\n`, source: phaseId ? CONFIG.phaseMutants(phaseId) : 'none' },
    { text: `# Slice\n\n${sliceText ?? '(no slice)'}\n`, source: phaseId ? CONFIG.phaseSlice(phaseId) : 'none' },
  ];

  let remaining = CONFIG.reviewLimitBytes;
  const parts = [];
  for (const { text, source } of sections) {
    const fitted = fit(text, remaining - 2, source);
    if (fitted === '') continue;
    parts.push(fitted);
    remaining -= Buffer.byteLength(fitted) + 2;
  }
  return parts.join('\n\n');
}

function snapshotBundle() {
  const tracked = git('ls-files', '-z', '--', ...CONFIG.snapshotRoots).split('\0').filter(Boolean).sort();
  const parts = [];
  for (const rel of tracked) {
    const file = absolute(rel);
    if (!fs.existsSync(file)) continue;
    const bytes = fs.readFileSync(file);
    if (bytes.includes(0)) continue;
    parts.push(section(rel, bytes.toString('utf8').replace(/\n$/, '')));
  }
  return parts;
}

function main() {
  const argv = process.argv.slice(2);
  const reviewOption = optionValue(argv, '--review');
  if (reviewOption !== undefined && !fs.existsSync(path.resolve(process.cwd(), reviewOption))) {
    console.error(`audit:export: no such review file: ${reviewOption}`);
    process.exit(1);
  }
  const reviewPath = reviewOption === undefined ? undefined : path.relative(ROOT, path.resolve(process.cwd(), reviewOption));
  const newestSlice = newestInTmp(CONFIG.sliceFile);
  const phaseId = optionValue(argv, '--phase') ?? (newestSlice ? CONFIG.sliceFile.exec(newestSlice)[1] : null);

  const outDir = path.resolve(ROOT, process.env[CONFIG.outDirEnv] ?? CONFIG.defaultOutDir);
  fs.mkdirSync(outDir, { recursive: true });

  const head = git('rev-parse', '--short', 'HEAD').trim() || 'unknown';
  const full = argv.includes('--full');
  const stamp = (name, title, parts) => `<!-- ${name} at ${head}: ${title} -->\n\n${parts.join('\n')}`;
  const { review: reviewName, governance, snapshot, graph } = CONFIG.bundles;
  const bundles = {
    [reviewName]: reviewDigest(reviewPath, phaseId, head),
    [governance]: stamp(governance, 'governance and ladder', [...CONFIG.governanceFiles.map(fileSection), ...CONFIG.logFiles.map((rel) => tailSection(rel, CONFIG.logTailLines))]),
  };
  if (full) {
    bundles[snapshot] = stamp(snapshot, `tracked files in ${CONFIG.snapshotRoots.join(', ')}`, snapshotBundle());
    bundles[graph] = stamp(graph, 'graph report and generated indexes', CONFIG.graphFiles.map(fileSection));
  } else {
    for (const key of CONFIG.fullOnly) fs.rmSync(path.join(outDir, CONFIG.bundles[key]), { force: true });
  }

  for (const [name, text] of Object.entries(bundles)) {
    const file = path.join(outDir, name);
    fs.writeFileSync(file, text);
    console.log(`${name} ${fs.statSync(file).size} bytes`);
  }
  console.log(`audit:export: wrote ${Object.keys(bundles).length} bundles to ${outDir}`);
}

main();
