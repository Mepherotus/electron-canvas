#!/usr/bin/env node
/**
 * @module scripts/export-audit-artifacts.mjs — Writes four Markdown bundles so an external reviewer can check a review, the governance rules, any line of code and the generated indexes without repository access.
 * @scope Owns `CONFIG`, the `npm run audit:export` entry point and its `--review <path>` and `--phase <ID>` options.
 * @anti-scope Must never write outside the output directory, read untracked files for the codebase snapshot, or change repository state.
 * @invariants
 * - THE exporter SHALL write `process.env.EC_AUDIT_EXPORT_DIR`, resolved against the repository root, or `CONFIG.defaultOutDir`, and SHALL accept an existing mounted directory or symlink there.
 * - THE exporter SHALL write all four bundles even when an optional input is missing, and SHALL name each missing input in its bundle.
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
  reviewFile: /review.*\.md$/i,
  sliceFile: /^phase-(.+)-slice\.md$/,
  phaseFiles: (id) => [
    `.agent/tmp/phase-${id}-slice.md`,
    `.agent/tmp/phase-${id}-goldfish.md`,
    `.agent/tmp/phase-${id}-goldfish-2.md`,
    `.agent/tmp/phase-${id}-goldfish-gate.json`,
    `docs/audits/${id}-mutants.json`,
  ],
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

function reviewBundle(reviewPath, phaseId) {
  const review = reviewPath ?? (newestInTmp(CONFIG.reviewFile) ? `${CONFIG.tmpDir}/${newestInTmp(CONFIG.reviewFile)}` : null);
  const parts = [review ? fileSection(review) : '# Review\n\n(no review file found)\n'];
  if (phaseId) parts.push(...CONFIG.phaseFiles(phaseId).filter((rel) => fs.existsSync(absolute(rel))).map(fileSection));
  else parts.push('# Phase\n\n(no phase slice found)\n');
  return { body: parts, title: `review ${review ?? 'none'}, phase ${phaseId ?? 'none'}` };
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
  const review = reviewBundle(reviewPath, phaseId);
  const bundles = {
    [CONFIG.bundles.review]: { title: review.title, parts: review.body },
    [CONFIG.bundles.governance]: {
      title: 'governance and ladder',
      parts: [...CONFIG.governanceFiles.map(fileSection), ...CONFIG.logFiles.map((rel) => tailSection(rel, CONFIG.logTailLines))],
    },
    [CONFIG.bundles.snapshot]: { title: `tracked files in ${CONFIG.snapshotRoots.join(', ')}`, parts: snapshotBundle() },
    [CONFIG.bundles.graph]: { title: 'graph report and generated indexes', parts: CONFIG.graphFiles.map(fileSection) },
  };

  for (const [name, { title, parts }] of Object.entries(bundles)) {
    const file = path.join(outDir, name);
    fs.writeFileSync(file, `<!-- ${name} at ${head}: ${title} -->\n\n${parts.join('\n')}`);
    console.log(`${name} ${fs.statSync(file).size} bytes`);
  }
  console.log(`audit:export: wrote ${Object.keys(bundles).length} bundles to ${outDir}`);
}

main();
