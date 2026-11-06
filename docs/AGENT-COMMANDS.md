# Agent Command Reference

On-demand detail behind `AGENTS.md` §1 and §9. Agent instruction file: excluded from Graphify.

## Measurement
`npm run measure -- --preset <id> [--engine cpu|gpu] [--step <n>] [--dwell <steps>] [--V 6,8] [--T 0.25,0.65] [--seeds 1-3] [--warm 400] [--window 600] [--probes <labels>] [--voltmeter L:ax,ay,bx,by] [--ammeter L:x0,y0,x1,y1] [--counter L:x0,y0,x1,y1] [--bz x,y] [--world k=v] [--material M.key=v] [--paint M:x0,y0,x1,y1] [--open-switch --post <n> --trace <steps>] [--json]`

Read-only. Reports seed-mean probe statistics and open-switch transients. With `--engine` it steps `SimulationController` in whole frames and adds the HUD estimator as a column. `--engine gpu` refuses `--counter`, `--region` and `--bz`.

## Tests
- `scripts/test-gpu.sh` holds `/tmp/electron-canvas-gpu.lock` and resolves the NVM Node; use it for every Dawn run in parallel workflows.
- `npm run test:long` is the multi-seed suite from `PARITY-1`. It stays in each phase's local gate while it exists; its engine comparisons go when the `GPU-ONLY` phases rewrite them. New multi-seed targets are GPU-only.
- Long or multi-seed runs take hours, so hosted CI never runs them. CI runs on push to `main` and pull requests on Node `24.x` with `npm ci`, and also checks `npm run export:lessons && git diff --exit-code lessons/`.
- `npm run audit:export` writes bundles for an external reviewer to `EC_AUDIT_EXPORT_DIR`, or `artifacts/audit/`. `AUDIT-REVIEW-LATEST.md` is a digest of at most 14 KB, the reviewer's retrieval window: phase, HEAD and gate, then the review brief, the finding blocks, a mutant table and the slice. It includes a review only from `--review <path>` or `.agent/tmp/<id-lower>-external-review.md` / `.agent/tmp/phase-<ID>-review.md`, for the phase of the newest slice or `--phase <ID>`. `AUDIT-GOVERNANCE-AND-LADDER.md` always follows. `--full` adds `AUDIT-CODEBASE-SNAPSHOT.md` and `AUDIT-GRAPH-AND-CONTRACTS.md`; a run without it deletes them, because they crowd the digest out of the reviewer's search index.
- `npm run headers:audit` checks the `@module` header of every `.ts` file in `src/`, `scripts/`, `feasibility/` and `bench/`: format, tags, `@see` targets, EARS invariants, stale `@scope` symbols. `.mjs` scripts are outside it. `tests/scripts/audit-headers.test.ts` enforces it. `scripts/export-graph-docs.ts` parses headers into `docs/generated/MODULE-CONTRACTS.md`, so a wrapped invariant line becomes a broken bullet.
- Typed-array caching applies to `applyCapture`, `depositCurrent` and `relaxDirichletPhi`, for example `const occ = t.slotOccupant; const cap = t.spotCapacity;`.
- Wall-clock jitter is 30–50 µs per call across workers, which is why `AGENTS.md` §8 sets the 0.15 ms floor.

## Lessons
`npm run export:lessons` regenerates `lessons/*.json` and `lessons/index.json` from `STAGE1_EXPERIMENTS` (`src/ui/experiments.ts`); `tests/ui/lessons.test.ts` compares byte for byte.

## Local Server and Browser
- `npm run serve:lan` (`node scripts/serve.js --lan`) binds `0.0.0.0:8124` and writes `.server-info.json`.
- When asked for server status, inspect `.server-info.json` or run `npm run server:info` (`node scripts/server-info.js`) and report the PID, port, local URL and LAN URLs.
- `bash scripts/headless_chrome_debug.sh` launches headless Windows Chrome on CDP port 9222.
- `node scripts/cdp-visual-check.mjs [--url http://127.0.0.1:8124/] [--cdp http://127.0.0.1:9222] [--out artifacts/visual] [--label <name>] [--timeout-ms 20000]` clears `127.0.0.1` storage on `about:blank`, navigates, polls until `#experiment-select` has options (or fails if `#webgpu-fallback` shows), captures `1920×1080` and `390×844` to `<out>/<label>-<width>x<height>.png`, fails on console errors and closes the tab. Importable as `runVisualCheck(options, transport)`.

## Ladder and Elephant Packs
`npx tsx scripts/ladder.ts --help` lists every subcommand; routing is in the `ladder` skill.

`npm run elephant:pack -- [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--diff-only] [--smart] [--only <prefixes>] [--exclude <prefixes>] [--include-spec] [--no-spec] [--include-tests] [--include-scripts] [--clip] [--clip-delta]` writes `artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`.

## Graph Tooling
Graphify orients; CodeGraph reads and edits. Graphify may lag the tree by seconds, so it is never the source of truth for code. `.graphifyignore` defines its scope. WGSL is reached through `docs/generated/WGSL-INDEX.md`, whose `Host` lines name the `WGSL_*` constants. Workflow state and agent instructions stay excluded because they cite almost every module and became super-hubs. In cloud or CI without the MCP server: `npx codegraph init && npx codegraph explore "<symbol>"`.

- `npm run graph:sync` syncs CodeGraph and Graphify. `npm run graph:status` shows the CodeGraph index.
- `npm run graph:docs` regenerates `docs/generated/WGSL-INDEX.md`, `LESSON-INDEX.md`, `DOM-INDEX.md` and `MODULE-CONTRACTS.md`.
- `npm run hooks:install` sets `core.hooksPath = scripts/git-hooks`. `pre-commit` regenerates and stages `docs/generated/*.md` and `graphify-out/GRAPH_REPORT.md`. `post-checkout`, `post-merge` and `post-rewrite` refresh local indexes in the background and restore the committed report, leaving Graphify to the daemon when it runs. Graphify hook steps skip while `.mutation-lock.json` exists. Bypass with `GRAPH_HOOKS_SKIP=1`.
- `npm run graph:daemon:start|stop|status` (`scripts/graphify-daemon.mjs`, pid `.graphify-watch.pid`, log `.graphify-watch.log`) rebuilds `graphify-out/graph.json` and `GRAPH_REPORT.md` at zero LLM tokens, 3 s after a change to a non-ignored path. It pauses during mutation runs. `start`, `status` and `stop` find watchers in the process table, so a lost pid file cannot duplicate them. `node scripts/graphify-daemon.mjs prune-ignored` drops records of newly excluded files.

**Refresh tiers.** Structural (AST, `EXTRACTED` edges, zero tokens): the daemon, `pre-commit`, `graph:sync`. Generated indexes stay on this tier. Semantic (LLM: `INFERRED` edges, community labels, descriptions): Antigravity only, on Gemini 3.8 Flash, when `GRAPH_REPORT.md` shows unlabeled `Community N` clusters, when a phase that changed `src/`, `tests/`, shaders or stable docs ends, or when an audit follows structural changes. Changes confined to excluded files never trigger it. When Claude finds stale labels it flags `npm run graph:semantic` as an Antigravity pre-flight step and continues with the AST layer.

**Semantic routes.**
1. `npm run graph:semantic` (`scripts/graph-semantic.mjs`, `scripts/graph_update_steps.py`), run with `BypassSandbox: true`. It exits 1 inside Claude Code (`CLAUDECODE`) and exits 0 without work while `.mutation-lock.json` exists. With `GEMINI_API_KEY` / `GOOGLE_API_KEY` or `GRAPHIFY_OLLAMA_MODEL` it runs incremental `graphify extract` and `graphify label --missing-only`. Otherwise, with `agy`, it runs the deterministic steps around headless `agy -p ... --model gemini-3.8-flash-medium` sessions for the `Extract` and `Label` sections of `/graphify-update`; those sessions run no commands and write only their granted files (`--settings`), and the gate exits 1 if a session writes nothing. Without a working `agy` it prints `SEMANTIC REFRESH SKIPPED`, falls back to `graph:docs` plus `graphify update .`, writes `ast-only` to the status file and exits 0, so only a final `finalized` line proves a refresh. Each run logs to `graphify-out/.graphify_semantic.log`.
2. `/graphify-update` (`.agent/skills/graphify-update/SKILL.md`), the interactive fast path. It skips orientation, uses no inline Python or subshells, and needs `BypassSandbox: true` for `npm run graph:semantic -- --step prepare|merge|finalize`. The vendor `/graphify` skill skips the `docs/generated/` and mutation-lock protections, so do not use it for refreshes.

## Mutation Gate (`scripts/mutation-runner.mjs`)
- **Commands:** `npm run mutation:verify -- [--reference] <spec>` to pre-flight a spec, `npm run mutation:baseline -- <spec>` before hardening, `npm run mutation:hardened -- <spec>` after, `npm run mutation:recover` after an interrupted run. Each writes `docs/audits/<ID>-mutation-report.json` with `srcTreeClean`, `mutantsSha256`, `gitHead` and per-stage `counts` / `results`. Spec schema: `elephant-contract.md`.
- **Pre-check (`scripts/mutation-precheck.mjs`):** a short-lived process that checks every mutant in memory, about 10 s cold. It builds one TypeScript program, checks each target file, and re-checks every file only when the target's `.d.ts` changes (`WGSL`-named string literals are masked). WGSL compiles in one batch on one Dawn device. `--reference` reports a missing target or a zero-match snippet as `SKIPPED`, for specs written before their implementation.
- **States:** `KILLED`: a test assertion failed. `SURVIVED`: every test passed. `INVALID`: no verdict, from a snippet mismatch, `tsc` error, WGSL compile or pipeline error (`scripts/wgsl-check.ts`), a target test that reads its target from disk, a target test that never loaded the target (`overlay_not_loaded`), a WebGPU validation error the control run did not show, a timeout, a module-load error, or any non-assertion failure.
- **Rules:** the runner refuses a dirty `src/`, runs every target test on the unmutated tree first (a failing control aborts), routes tests to `vitest.config.ts` or `vitest.gpu.config.ts`, keeps `.mutation-lock.json` on disk throughout, and kills every child's process group on timeout or signal. It never writes `src/`: a generated wrapper config adds a Vite `load` hook that serves mutant bytes. Node mutants run in a pool (`--node-pool`, default 4), then Dawn mutants (`--dawn-pool`, default 2) under one held GPU lock; the two pools never overlap. `baseline` exits non-zero on any `INVALID`; `hardened` also on any `SURVIVED`.
- **Regression tests:** `tests/scripts/mutation-runner.test.ts`, `mutation-precheck.test.ts`, `ladder-mutation-gate.test.ts`, `ladder-cli.test.ts`, `graph-pipeline.test.ts` and `wgsl-check.test.ts` run in `npm test` (disposable repos, a `graphify` stub via `GRAPHIFY_BIN`); `tests/gpu/wgsl-check.test.ts` runs in `npm run test:gpu`. Change these scripts only with their tests green.
- **Ladder gate:** with `docs/audits/<ID>-mutants.json`, `npm run ladder done <ID>` (and `status-set` / `mark ... DONE`) refuses unless the report exists, `srcTreeClean === true`, hardened `INVALID` and `SURVIVED` are 0, `mutantsSha256` matches, and `git status --porcelain -- src/` is empty. A `* **Mutation Regression:** `<ID>`` line gets the same report checks on `docs/audits/<ID>-*`, and `done` also refuses if `src/` or `tests/` differ from that report's `gitHead`. `npm run ladder:validate` first runs `mutation:recover` on a stale lock and fails while a live run holds it.

## Repo MCP (`repo-tools`, `.agents/tools/repo-tools/`)

Three tools; with `wgsl-tools` that is six across the repo's servers. `codegraph` has its own registration.

- **`ladder_query`:** `status`, `matrix`, `get_phase`, `validate`, `agy_models_and_quota` (allowlist, dispatch count, live `remainingFraction`).
- **`ladder_action`:** `export_slice`, `handoff`, `note`, `start`, `done`, `dispatch_goldfish`, `complete_goldfish`, `resolve_goldfish`, `dispatch_worker`, `complete_worker`, `restore_locks`, `graph_semantic`.
- **`verify_mutant_spec`:** runs `scripts/mutation-precheck.mjs` as a child, so no TypeScript program stays in the server.
- **Desktop handoff:** `dispatch_*` starts a Hub conversation through `language_server agentapi new-conversation`, which shows in the Antigravity Desktop app, and returns at once. It reads `~/.gemini/antigravity/daemon/hub_<port>.json` by live `pid`; the token never reaches a result or log. With `mode: "prompt_only"`, or when no Hub is live, it returns the prompt to paste. `new-conversation` prints no id, so `conversationId` is read from the store, best effort.
- **Handshake:** `dispatch_goldfish`, wait for the conversation, `complete_goldfish`, `resolve_goldfish`, which writes one consolidated ladder note, then `dispatch_worker`, then `complete_worker`. `complete_worker` deletes the phase's `.agent/tmp/` files once it passes and the ladder says `DONE`, so copy anything you still need first. `complete_goldfish` joins the `phase-<ID>-goldfish-G<n>.md` stage files into the report byte for byte, and returns `not_ready` until G1 and G2 exist or a report newer than the dispatch does. It can rerun after the lock is gone, dating the review from the ledger. It fails closed when a finding has no severity, when the report's counts line is absent or disagrees with its findings, and when a mutant's `originalSnippet` is not quoted verbatim. `dispatch_worker` refuses on a dirty `src/`, an audit breach, disagreeing counts or an open finding, and on a denied call, a missing snippet, a REJECT or a DEFER without `operatorApproved`; set that only after the owner says so. A denial is the guard working; a breach is an allowed call on a forbidden path or an unreadable audit line, and no approval clears it. The server reloads `core.mjs` when its mtime changes, so an edit applies on the next call; a change to `index.mjs` or the tool schemas still needs a restart.
- **Goldfish lock:** `.agents/hooks.json` runs `scripts/goldfish-guard.mjs` before every Antigravity tool call, with its working directory at `.agents/`. It does nothing unless `.agent/tmp/goldfish-lock.json` exists. It denies forbidden paths and git history reads and logs every decision to `.agent/tmp/phase-<ID>-goldfish-audit.jsonl`. It ignores the free text of `Prompt`, `Content` and `Message`, and lets `read_file` open only the calling session's own spilled output under `.system_generated/steps/`. This is deny-and-detect, not a hard lock: a shell can hide a path from a pattern. An empty audit fails closed, because it means the hook never ran. A hook that crashes blocks the tool call, so a broken guard stops every Antigravity session here; recover with `restore_locks`, or fix `.agents/hooks.json`.
- **Models:** only `gemini-4-argon-high`, `gemini-3.8-flash-high` and `gemini-3.8-flash-medium`. Argon when the slice or handoff names `src/sim/`, `src/webgpu/`, WGSL or G3; Flash otherwise. `.agent/tmp/agy-usage-ledger.json` counts this tool's dispatches only.
- **`graph_semantic`:** starts a Hub conversation on `gemini-3.8-flash-medium` that runs `npm run graph:semantic`, so the `CLAUDECODE` firewall stays intact; without a Hub it returns the command. `waitSeconds` polls for `"state":"finalized"`.
- **Install:** `.mcp.json` runs `run.sh`. Antigravity resolves bare `repo-tools`, so run `npm link` once in `.agents/tools/repo-tools/`.

## GPU Session (`scripts/gpu-session.mjs`)

`npm run gpu:session -- --adapter llvmpipe|intel|nvidia [--port 9333] -- <command>` runs a command against an on-demand GPU. `intel` and `nvidia` start a headless Windows Chrome with profile `C:\temp\ec-session-<adapter>`, assert the reported vendor, pass `EC_GPU_ADAPTER` and `EC_GPU_SESSION_CDP`, and always tear down. Chrome binds one adapter per process: only `--force_high_performance_gpu` reaches the RTX, and it ignores `powerPreference`. Port 9222 is the owner's and is refused. Overhead is about 4.7 s.

`npm test`, `test:gpu` and the mutation Dawn pool stay on llvmpipe. `tests/gpu/thermostat.test.ts` takes 2.3 to 2.9 s on llvmpipe, 5.0 s on Intel with a warm shader cache (13.5 s cold), and 1.9 s on the RTX (7.8 s cold). `dzn` is not packaged for this Ubuntu. Routing `measure` and `test:long` through a session needs a browser entry point, deferred to `GPU-ONLY-4B` / `GPU-ONLY-5`.

## WebGPU Debugging
1. Static and Dawn/Tint compilation: `wgsl-tools` (`validate_and_reflect_wgsl`, `describe_buffer_layout`, `compile_wgsl_dawn`), or `npx tsx scripts/wgsl-check.ts`.
2. Headless Dawn: `bash scripts/test-gpu.sh`.
3. Live browser: `electron-canvas_chrome-devtools` and `electron-canvas_playwright-webgpu` (Antigravity only), or a raw CDP script.

- `electron-canvas_*` are the Antigravity plugin names (`.agents/plugins/electron-canvas/mcp_config.json`). Claude Code sees only `wgsl-tools` as `mcp__wgsl-tools__*` (`.mcp.json`).
- Antigravity's language server does not start in the workspace, so the plugin config uses no repo-relative paths. `wgsl-tools` is a global command linked to `.agents/tools/wgsl-tools`; it stays linked, not copied, because `compile_wgsl_dawn` finds Dawn through its own location. Servers can take up to a minute to start, so call one with `call_mcp_tool` before treating it as unavailable.
- `wgsl-tools` on a new machine: run `npm install && npm run build && npm link` in `.agents/tools/wgsl-tools`, then `sudo ln -s "$(npm prefix -g)/bin/wgsl-tools" /usr/local/bin/wgsl-tools`.
- There is no `graphify` MCP server; use the CLI, with `BypassSandbox: true` in Antigravity.

**Subagents.** Prefer `invoke_subagent` with `TypeName: "self"` for implementation and GPU debugging: it inherits MCP servers, write tools, `run_command` and project rules. `TypeName: "webgpu-debugger"` is read-only plus MCP, with no `run_command` or edits. Custom subagents set `EnableMCPTools: true` and `EnableWriteTools: true`.

## Agent Configuration
`.agents/`, `.agent/skills/`, `.claude/skills/` and `.claude/settings.json` are tracked. Scratch state is ignored (`.agent/tmp/`, `.agents/scratch/`, `.agents/teamwork/`, `.claude/worktrees/`, `.claude/settings.local.json`). Define each skill once: `.claude/skills/` links to the plugin's skills and never copies them.

Long-lived specs: `docs/UI-UX-SPEC.md` (`v2.2`, shell layout, `#teacher-drawer`, HUD `safeRect`, `PointerArbiter`, `screenToGrid` / `gridToScreen`) and `docs/mockups/ui-v2-mockup.html` (`#selftest`).
