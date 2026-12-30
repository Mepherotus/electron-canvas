/**
 * @module tests/scripts/helpers/tmpRepo.ts — Disposable git repositories for testing the repo's Node scripts in isolation.
 * @scope Owns `makeTmpRepo`, `REPO_ROOT`, `childEnv` and `waitFor`. A temp repo gets copies of the scripts under test (they resolve their root from their own location), a `node_modules` symlink to this repo's, and a first commit, so scripts that check `git status -- src/` see a clean tree.
 * @anti-scope Must never touch this repository's working tree, lock files or `graphify-out/`.
 * @invariants
 * - THE helper SHALL create every repository under `os.tmpdir()` and remove it in `cleanup()`.
 * - THE helper SHALL strip Claude Code and LLM backend variables from `childEnv()` so script behaviour does not depend on the shell that runs the tests.
 */

import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');

export interface TmpRepo {
  root: string;
  write(rel: string, content: string): void;
  commit(message?: string): void;
  cleanup(): void;
}

const DEFAULT_GITIGNORE = 'node_modules\n.mutation-lock.json\n.mutation-backup/\n.graphify-watch.*\ngraphify-out/\n';

export function makeTmpRepo(opts: { scripts?: string[]; files?: Record<string, string>; nodeModules?: boolean; gitignore?: string } = {}): TmpRepo {
  const root = mkdtempSync(join(tmpdir(), 'ec-script-test-'));
  const write = (rel: string, content: string): void => {
    mkdirSync(dirname(join(root, rel)), { recursive: true });
    writeFileSync(join(root, rel), content);
  };
  for (const s of opts.scripts ?? []) {
    mkdirSync(dirname(join(root, s)), { recursive: true });
    copyFileSync(join(REPO_ROOT, s), join(root, s));
  }
  for (const [rel, content] of Object.entries(opts.files ?? {})) write(rel, content);
  if (opts.nodeModules) symlinkSync(join(REPO_ROOT, 'node_modules'), join(root, 'node_modules'), 'dir');
  if (opts.gitignore !== undefined) {
    write('.gitignore', opts.gitignore);
  } else if (!(opts.files && '.gitignore' in opts.files)) {
    write('.gitignore', DEFAULT_GITIGNORE);
  }
  const git = (...args: string[]): void => {
    execFileSync('git', ['-c', 'user.email=test@example.invalid', '-c', 'user.name=test', '-c', 'core.hooksPath=/dev/null', ...args], { cwd: root, stdio: 'ignore' });
  };
  git('init', '-q');
  const commit = (message = 'fixture'): void => {
    git('add', '-A');
    git('commit', '-q', '--allow-empty', '-m', message);
  };
  commit('init');
  return { root, write, commit, cleanup: () => rmSync(root, { recursive: true, force: true }) };
}

const STRIPPED_ENV = ['CLAUDECODE', 'CLAUDE_CODE_ENTRYPOINT', 'GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GRAPHIFY_OLLAMA_MODEL', 'GRAPHIFY_SEMANTIC_MODEL', 'GRAPHIFY_BIN', 'EC_GOLDFISH_LOCK_ID'];

export function childEnv(extra: Record<string, string> = {}): NodeJS.ProcessEnv {
  const env: NodeJS.ProcessEnv = { ...process.env };
  for (const k of STRIPPED_ENV) delete env[k];
  return { ...env, ...extra };
}

export async function waitFor(check: () => boolean, timeoutMs: number, stepMs = 200): Promise<boolean> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (check()) return true;
    await new Promise((r) => setTimeout(r, stepMs));
  }
  return check();
}
