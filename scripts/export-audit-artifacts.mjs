#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module scripts/export-audit-artifacts.mjs — Writes Markdown for an external reviewer: `review/` files that each fit its retrieval window, and large reference bundles in `snapshots/`.
 * @scope Owns `CONFIG`, the `npm run audit:export` entry point and its `--review <path>` and `--phase <ID>` options.
 * @anti-scope Must never write outside the output directory, read untracked files for the codebase snapshot, change repository state, or pick up a review that does not belong to the active phase.
 * @invariants
 * - THE exporter SHALL write `process.env.EC_AUDIT_EXPORT_DIR`, resolved against the repository root, or `CONFIG.defaultOutDir`, and SHALL accept an existing mounted directory or symlink there.
 * - THE exporter SHALL keep every file in `review/` within `CONFIG.reviewLimitBytes`, and SHALL put the phase, gate, review brief, findings and mutant table in that order, with the slice in its own files.
 * - WHEN a slice or the digest exceeds `CONFIG.reviewLimitBytes`, THE exporter SHALL page it on section, finding or top-level bullet boundaries, then line boundaries, into `<NAME>.md`, `<NAME>-2.md` and so on, losing no text, SHALL delete stale parts, and SHALL list every slice part on the digest's `Slice:` line.
 * - WHEN the digest copies a finding, THE exporter SHALL shorten only a line's leading `CONFIG.findingLabels` label (`- **Loc:**`, `- **Ev:**`, `- **Why:**`, `- **Fix:**`) and SHALL keep the text after that label byte-for-byte.
 * - THE exporter SHALL include a review only from `--review` or `.agent/tmp/<id-lower>-external-review.md`, never the newest review on disk.
 * - THE exporter SHALL write every `review/` and `snapshots/` file on every run, even when an optional input is missing, naming each missing input, and SHALL delete flat `AUDIT-*.md` files left at the output root.
 * - WHEN `--review` names a missing file, THE exporter SHALL exit non-zero and write nothing.
 * - THE codebase snapshot SHALL hold tracked text files only, each under a `# FILE: <path>` heading, with its lines unchanged so citations stay checkable.
 * - WHEN a file is fenced, THE exporter SHALL make `// FILE: <path>`, or `# FILE: <path>` for a `CONFIG.hashCommentFile` path, the first line inside the fence, so a retrieved code chunk names its file; the file's own lines follow it, one line lower.
 * - THE governance snapshot SHALL include `docs/ladder/INDEX.md`, every non-`DONE` `docs/ladder/phases/*.md` file, plus `docs/ladder/phases/<phaseId>.md` when `--phase` names a `DONE` phase, and a 1-line comment tallying omitted `DONE` phase files.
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
  phaseReview: (id) => `.agent/tmp/${id.toLowerCase()}-external-review.md`,
  phaseReports: (id) => [`.agent/tmp/phase-${id}-goldfish-2.md`, `.agent/tmp/phase-${id}-goldfish.md`],
  phaseGate: (id) => `.agent/tmp/phase-${id}-goldfish-gate.json`,
  phaseSlice: (id) => `.agent/tmp/phase-${id}-slice.md`,
  phaseMutants: (id) => `docs/audits/${id}-mutants.json`,
  findingLine: /^(?:#{2,4} |[-*] \*\*)G[1-5]-\d+\b/,
  findingEnd: /^(?:#{1,4} |---$|\d+ 🔴)/,
  findingLabels: [
    ['- **Slice location:**', '- **Loc:**'],
    ['- **Evidence:**', '- **Ev:**'],
    ['- **Why it matters:**', '- **Why:**'],
    ['- **Suggestion:**', '- **Fix:**'],
  ],
  governanceFiles: [
    'AGENTS.md',
    `${REFERENCES}/elephant-contract.md`,
    `${REFERENCES}/goldfish-contract.md`,
    `${REFERENCES}/worker-contract.md`,
    'docs/KNOWN-INCONSISTENCIES.md',
  ],
  logFiles: ['docs/logs/ELEPHANT-LOG.md', 'docs/logs/GOLDFISH-LOG.md', 'docs/logs/WORKER-LOG.md'],
  logTailLines: 50,
  snapshotRoots: ['src/', 'scripts/', '.agents/tools/', 'docs/adr/', 'tests/'],
  graphFiles: [
    'graphify-out/GRAPH_REPORT.md',
    'docs/generated/MODULE-CONTRACTS.md',
    'docs/generated/WGSL-INDEX.md',
    'docs/generated/LESSON-INDEX.md',
    'docs/generated/DOM-INDEX.md',
  ],
  reviewDir: 'review',
  snapshotDir: 'snapshots',
  reviewFiles: { digest: 'AUDIT-REVIEW-LATEST.md', slice: 'AUDIT-PHASE-SLICE.md' },
  reviewPart: /^AUDIT-(?:PHASE-SLICE|REVIEW-LATEST)-\d+\.md$/,
  sliceBoundary: /(?<=\n)(?=## |### |\* \*\*)/,
  digestBoundary: /(?<=\n)(?=# |## |### )/,
  snapshotFiles: { governance: 'SNAPSHOT-GOVERNANCE-AND-LADDER.md', codebase: 'SNAPSHOT-CODEBASE.md', graph: 'SNAPSHOT-GRAPH-AND-CONTRACTS.md' },
  flatRootFile: /^AUDIT-.*\.md$/,
  hashCommentFile: /\.(sh|py|ya?ml|toml)$/,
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

/** One file under a `# FILE:` heading. Code goes in a tilde fence, so backtick fences inside it stay literal, and the fence repeats the path because a chunker can split the heading off. */
function section(rel, text) {
  if (rel.endsWith('.md')) return `# FILE: ${rel}\n\n${text}\n`;
  const marker = CONFIG.hashCommentFile.test(rel) ? '#' : '//';
  return `# FILE: ${rel}\n\n~~~~~~\n${marker} FILE: ${rel}\n${text}\n~~~~~~\n`;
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
  return blocks.map((block) => block.map(compactFieldLabel).join('\n').trimEnd());
}

/** Shortens a leading field label only; everything after it stays byte-for-byte. */
function compactFieldLabel(line) {
  const label = CONFIG.findingLabels.find(([full]) => line.startsWith(full));
  return label ? label[1] + line.slice(label[0].length) : line;
}

function gateSummary(gateText) {
  try {
    const gate = JSON.parse(gateText);
    const { passed, requiresOperatorApproval, auditClean, auditEntries, stages, counts, countsMatch, unparsed, missingSnippets } = gate;
    return JSON.stringify({ passed, requiresOperatorApproval, auditClean, auditEntries, denials: gate.violations?.length ?? null, breaches: gate.breaches?.length ?? null, stages, counts, countsMatch, unparsed, missingSnippets, unverifiedCitations: gate.unverifiedCitations?.length ?? null });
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

/** Highest signal first, so a retrieval window that keeps only the top of the file still holds the decision. */
function reviewDigest(reviewPath, phaseId, head, sliceNames) {
  const phaseReview = phaseId ? CONFIG.phaseReview(phaseId) : null;
  const review = reviewPath ?? (phaseReview && fs.existsSync(absolute(phaseReview)) ? phaseReview : undefined);
  const reportPath = phaseId ? CONFIG.phaseReports(phaseId).find((rel) => fs.existsSync(absolute(rel))) : undefined;
  const gateText = phaseId ? readIfPresent(CONFIG.phaseGate(phaseId)) : null;
  const specText = phaseId ? readIfPresent(CONFIG.phaseMutants(phaseId)) : null;
  const findings = reportPath ? findingBlocks(readIfPresent(reportPath)) : [];

  const sections = [
    `# Review digest\n\nPhase: ${phaseId ?? '(no phase slice found)'}\nHEAD: ${head}\nGate: ${gateText ? gateSummary(gateText) : '(no gate yet)'}\nSlice: ${sliceNames.join(', ')}\n`,
    review ? `# Review brief: ${review}\n\n${readIfPresent(review)}\n` : '# Review brief\n\n(no review file for this phase)\n',
    `# Findings: ${reportPath ?? 'no report'}\n\n${findings.length > 0 ? findings.join('\n\n') : '(no findings parsed)'}\n`,
    `# Mutants\n\n${specText ? mutantTable(specText) : '(no mutant spec)'}\n`,
  ];

  return sections.join('\n\n');
}

/** Cuts one over-long line into pieces of at most `limit` UTF-8 bytes, never inside a character. */
function cutLine(line, limit) {
  const bytes = Buffer.from(line);
  const pieces = [];
  let start = 0;
  while (start < bytes.length) {
    let end = Math.min(start + limit, bytes.length);
    while (end < bytes.length && (bytes[end] & 0xc0) === 0x80) end--;
    pieces.push(bytes.subarray(start, end).toString('utf8'));
    start = end;
  }
  return pieces;
}

/** Packs text into pages of at most `limit` UTF-8 bytes, on the widest boundary that fits. The pages joined give the text back. */
function paginate(text, limit, boundary) {
  const pages = [];
  let page = '';
  const add = (piece) => {
    if (page && Buffer.byteLength(page) + Buffer.byteLength(piece) > limit) {
      pages.push(page);
      page = '';
    }
    page += piece;
  };
  for (const block of text.split(boundary)) {
    if (Buffer.byteLength(block) <= limit) {
      add(block);
      continue;
    }
    for (const line of block.split(/(?<=\n)/)) {
      if (Buffer.byteLength(line) <= limit) add(line);
      else cutLine(line, limit).forEach(add);
    }
  }
  return page ? [...pages, page] : pages;
}

/** `base.md` when `body` fits, with `plainHeader` on top; otherwise `base.md`, `base-2.md` and so on, each naming its part. */
function pagedFiles(base, body, plainHeader, boundary, phaseId, head) {
  const whole = `${plainHeader}${body}`;
  if (Buffer.byteLength(whole) <= CONFIG.reviewLimitBytes) return [{ name: base, text: whole }];
  const partName = (k) => (k === 1 ? base : base.replace(/\.md$/, `-${k}.md`));
  const header = (k, n) => `<!-- ${partName(k)} at ${head}: phase ${phaseId ?? 'none'} (part ${k} of ${n}) -->\n\n`;
  const pages = paginate(body, CONFIG.reviewLimitBytes - Buffer.byteLength(header(999, 999)), boundary);
  return pages.map((page, i) => ({ name: partName(i + 1), text: `${header(i + 1, pages.length)}${page}` }));
}

/** The slice in its own files, so a long findings section never pushes it out of the retrieval window. */
function sliceFiles(phaseId, head) {
  const body = (phaseId ? readIfPresent(CONFIG.phaseSlice(phaseId)) : null) ?? '(no phase slice found)\n';
  return pagedFiles(CONFIG.reviewFiles.slice, body, `<!-- ${CONFIG.reviewFiles.slice} at ${head}: phase ${phaseId ?? 'none'} -->\n\n`, CONFIG.sliceBoundary, phaseId, head);
}

/** Emits `docs/ladder/INDEX.md`, every non-`DONE` phase file, plus `--phase <DONE_ID>` when requested, and tallies omitted `DONE` files. */
function ladderGovernanceSections(phaseId) {
  const indexRel = 'docs/ladder/INDEX.md';
  const phasesRel = 'docs/ladder/phases';
  const sections = [fileSection(indexRel)];
  const phasesDir = absolute(phasesRel);
  if (!fs.existsSync(phasesDir) || !fs.statSync(phasesDir).isDirectory()) return sections;

  const files = fs.readdirSync(phasesDir).filter((name) => name.endsWith('.md')).sort();
  const byId = new Map(files.map((name) => [name.slice(0, -3), name]));
  const orderedIds = [];
  const seen = new Set();

  const indexText = readIfPresent(indexRel);
  if (indexText) {
    const matrixBlock = indexText.match(
      /^## Master Execution Matrix\r?\n[\s\S]*?\r?\n\|?\s*:?---+:?\s*\|[^\r\n]*\r?\n((?:\|[^\r\n]*\r?\n)+)/m,
    )?.[1];
    if (matrixBlock) {
      for (const line of matrixBlock.trimEnd().split(/\r?\n/)) {
        const id = line.match(/^\|\s*\*\*\d+\*\*\s*\|\s*\*\*`([^`]+)`\*\*/)?.[1]?.trim();
        if (id && byId.has(id) && !seen.has(id)) {
          orderedIds.push(id);
          seen.add(id);
        }
      }
    }
  }
  for (const id of byId.keys()) {
    if (!seen.has(id)) orderedIds.push(id);
  }

  let omittedDone = 0;
  const requestedLower = phaseId ? phaseId.toLowerCase() : null;
  for (const id of orderedIds) {
    const rel = `${phasesRel}/${byId.get(id)}`;
    const text = fs.readFileSync(absolute(rel), 'utf8').replace(/\n$/, '');
    const isDone = /^\* \*\*Status:\*\*\s*DONE\b/im.test(text);
    if (!isDone || (requestedLower && id.toLowerCase() === requestedLower)) {
      sections.push(section(rel, text));
    } else {
      omittedDone += 1;
    }
  }
  if (omittedDone > 0) {
    sections.push(`<!-- omitted ${omittedDone} DONE phase file(s) from ${phasesRel}/ -->\n`);
  }
  return sections;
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
  const reviewDir = path.join(outDir, CONFIG.reviewDir);
  const snapshotDir = path.join(outDir, CONFIG.snapshotDir);
  fs.mkdirSync(reviewDir, { recursive: true });
  fs.mkdirSync(snapshotDir, { recursive: true });
  for (const name of fs.readdirSync(outDir)) {
    if (CONFIG.flatRootFile.test(name)) fs.rmSync(path.join(outDir, name), { force: true });
  }

  const head = git('rev-parse', '--short', 'HEAD').trim() || 'unknown';
  const stamp = (name, title, parts) => `<!-- ${name} at ${head}: ${title} -->\n\n${parts.join('\n')}`;
  const slices = sliceFiles(phaseId, head);
  const digests = pagedFiles(CONFIG.reviewFiles.digest, reviewDigest(reviewPath, phaseId, head, slices.map((s) => s.name)), '', CONFIG.digestBoundary, phaseId, head);
  for (const name of fs.readdirSync(reviewDir)) {
    if (CONFIG.reviewPart.test(name)) fs.rmSync(path.join(reviewDir, name), { force: true });
  }
  const { governance, codebase, graph } = CONFIG.snapshotFiles;
  const files = [
    ...[...digests, ...slices].map((f) => [path.join(reviewDir, f.name), f.text]),
    [path.join(snapshotDir, governance), stamp(governance, 'governance and ladder', [...CONFIG.governanceFiles.map(fileSection), ...ladderGovernanceSections(phaseId), ...CONFIG.logFiles.map((rel) => tailSection(rel, CONFIG.logTailLines))])],
    [path.join(snapshotDir, codebase), stamp(codebase, `tracked files in ${CONFIG.snapshotRoots.join(', ')}`, snapshotBundle())],
    [path.join(snapshotDir, graph), stamp(graph, 'graph report and generated indexes', CONFIG.graphFiles.map(fileSection))],
  ];

  for (const [file, text] of files) {
    fs.writeFileSync(file, text);
    console.log(`${path.relative(outDir, file)} ${fs.statSync(file).size} bytes`);
  }
  console.log(`audit:export: wrote ${files.length} files to ${outDir}`);
}

main();
