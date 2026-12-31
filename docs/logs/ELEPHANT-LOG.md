# Elephant Friction Log

Append-only friction log for **the elephant (Claude Code)**. Record friction met while writing phase specs and prompts, resolving goldfish findings, running drift audits and updating references.

Format, categories and rules: [README.md](README.md). Copy this template for every entry and append it at the end of the file:

```markdown
### <YYYY-MM-DD> | <phase ID or —> | <blocker|major|minor|none> | <category>
- **Agent:** <role> · <harness / model>
- **Task:** <what you were doing, one sentence>
- **Friction:** <what went wrong or cost extra effort; facts, quoted errors, file:line>
- **Impact:** <what it cost: retries, minutes, tokens, wrong output, blocked>
- **Workaround:** <what you did to get past it, or "none — blocked">
- **Suspected cause:** <the skill, directive, doc section, tool or environment at fault, or "unknown">
- **Proposed fix:** `<file or section>` → <the concrete change that would have prevented it>
- **Status:** open
```

---

## Entries

### 2026-11-02 | — | minor | tooling
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Semantic `/graphify . --update` after the docs audit.
- **Friction:** `to_json` refused to write `graphify-out/graph.json` ("saved semantic node(s) are missing from the new graph") because 183 concept nodes from the 28 re-extracted docs were renamed by the new extraction.
- **Impact:** One extra verification pass and a forced write; about 5 minutes.
- **Workaround:** Confirmed every missing node came from a re-extracted file and the new graph was larger (1,263 → 1,286 nodes), then wrote with `force=True`.
- **Suspected cause:** The shrink guard treats replace-on-re-extract renames as data loss.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md § Step 5` → note that after a docs-heavy update the guard can refuse, and the check to run (all lost nodes from re-extracted files, node count not shrinking) before forcing.
- **Status:** adopted → `scripts/graph_update_steps.py` retires replaced nodes, so `force=True` is no longer used

### 2026-11-02 | — | minor | tests
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Correcting the `src/ui/app.ts` header invariant about the browser CPU fallback.
- **Friction:** `tests/ui/app.test.ts` pinned the exact old header sentence, so a factual correction to a comment failed `npm test`.
- **Impact:** One failing test and an extra edit-and-rerun cycle.
- **Workaround:** Relaxed the regex to the still-true prefix and added an assertion for the corrected clause.
- **Suspected cause:** Tests that assert verbatim documentation text instead of behaviour.
- **Proposed fix:** `AGENTS.md § 6` → prefer testing behaviour; when a test must check a header, assert key phrases rather than whole sentences.
- **Status:** adopted → `AGENTS.md` § 6 Test Behaviour, Not Prose

### 2026-11-02 | HOTFIX-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the fresh-context goldfish review of Phase `HOTFIX-1`.
- **Friction:** The original `HOTFIX-1` spec had three defects the goldfish caught: it expected Silicon `bindingEnergy === 1.10` after a preset load (the `DEFAULT_MATERIALS` value in `src/sim/materials.ts` is different; 1.1 is the L01 Step 4 override), it relied on cumulative step overrides that cannot restore defaults when stepping backwards (L01 Step 1 has no `materialOverrides`), and its step 0 told the worker to measure with the `PARITY-1` harness, which does not exist until the downstream phase `PARITY-1` is done.
- **Impact:** A worker would have hit an unpassable assertion or a no-op audit and been forbidden from fixing either; the phase would have gone BLOCKED.
- **Workaround:** Rewrote the spec with absolute step semantics, cited `DEFAULT_MATERIALS` instead of a number, dropped the measurement requirement for this no-physics phase, and recorded dispositions in a `HOTFIX-1` handoff note.
- **Suspected cause:** The spec quoted a value from memory instead of the symbol that holds it, and the Worker Contract step-0 short form is pasted into every phase prompt, including ones that run before `PARITY-1` (`HOTFIX-1`) and `PARITY-1` itself.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` § Worker Contract → make step 0 say "measure with the `PARITY-1` harness once it is DONE; before that, CPU-only and labelled" and drop measurement from phases that change no physics; also fix the `PARITY-1` prompt's own step 0, which tells it to use the harness it builds.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 2

### 2026-11-03 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Harden and install the candidate mutation runner, and unify the Graphify pipeline (TypeScript + WGSL + docs) behind a lock-aware watch daemon.
- **Friction:** The housekeeping brief assumed Graphify "only indexed shaders"; in fact `.graphifyignore` excluded every code type by design (commit `c25c703`), and shader nodes came only from `docs/generated/WGSL-INDEX.md`. After unifying, the `Host` code-span links in that index never resolved, because `graphify update` never AST-rescans a document that already carries semantic nodes, and the generated indexes did. The candidate runner would have misrouted every GPU test (the default `vitest.config.ts` excludes `tests/gpu/**`) and had no control run, so a pre-existing failure would have read as a 100 % kill rate.
- **Impact:** About an hour reading graphify internals (`watch.py` `semantic_doc_files`, `markdown_resolution.py`); two of eighteen WGSL modules (`WGSL_DEPOSIT`, `WGSL_BOND_HELPERS`, module-private) still link only through their headings, because graphify's TS extractor emits no node for unexported constants.
- **Workaround:** Stripped the LLM layer from `docs/generated/*.md` (`node scripts/graphify-daemon.mjs prune-generated-semantic`, also run by `npm run graph:semantic` after each extract) so the zero-token rebuild keeps re-scanning them; added control runs, config routing and a Dawn WGSL check to the runner.
- **Suspected cause:** Task briefs written without the repo's graph history, and an undocumented graphify rule (#1915) that semantic-backed docs are frozen on the AST tier.
- **Proposed fix:** `AGENTS.md` § 9 → keep generated indexes off the semantic tier (done); export the two private `WGSL_*` constants or add an exported host symbol so their `Host` spans resolve.
- **Status:** adopted → `src/webgpu/stages/deposit.ts` and `src/webgpu/stages/bonds.ts` export them

### 2026-11-03 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Exclude workflow state and agent instructions from Graphify and prune their nodes at zero LLM tokens.
- **Friction:** Three `graphify-daemon.mjs run` processes were watching the repo at once (every `rebuild:` log line appeared three times) because `start` and `stop` trusted only `.graphify-watch.pid`; once that gitignored file was lost, `start` spawned another watcher and `stop` could no longer reach the old ones. Separately, the explicit prune found nothing to remove: graphify evicts records of newly ignored files on its next rebuild, and the running daemon had already done that when `.graphifyignore` changed.
- **Impact:** Duplicate rebuilds for about two hours, and a daemon restart in the brief that would not have stopped the strays; extra investigation time.
- **Workaround:** Made the process table the source of truth (`findDaemons` scans `/proc`): `start` adopts a live watcher, `stop` terminates all of them, and a second `run` exits.
- **Suspected cause:** Daemon design that used a deletable state file as the only record of liveness, plus two agents (Claude Code, Antigravity) managing the same daemon.
- **Proposed fix:** `scripts/graphify-daemon.mjs` → done, covered by `tests/scripts/graph-pipeline.test.ts`.
- **Status:** closed

### 2026-11-04 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Export Goldfish slices for `VER-5F` and `FIX-5F` after attaching handoff notes.
- **Friction:** The exported slices held none of the notes. The TODO regexes in `scripts/ladder.ts:116-118` and `scripts/ladder.ts:722-723` use the `m` flag with `$` in the lookahead, so the capture stops at the first line of the section. `ladder brief`, `prompt` envelopes and `export-slice` therefore drop every `[Handoff Note]`, and `ladder note` inserts each new note directly under the first TODO line, above older notes, with a stray blank line.
- **Impact:** A Goldfish review or a `/ladder execute` brief never sees the binding notes. Worker Contract rule 1 says the later note wins, but file order is newest-first for notes added this way, so existing multi-note phases such as `6B` may read in the wrong order. About 15 minutes.
- **Workaround:** Moved the three 2026-11-04 notes to the end of their blocks by hand and spliced the full TODO section into `.agent/tmp/phase-VER-5F-slice.md` and `.agent/tmp/phase-FIX-5F-slice.md`. A plain re-export loses that splice until the regex is fixed.
- **Suspected cause:** `$` under the `m` flag matches at every line end, not only at the end of the block.
- **Proposed fix:** `scripts/ladder.ts` → anchor both regexes to the end of the block (no `|$` under `m`, or take the slice up to the block end), add a test that a second note reaches `formatBriefEnvelope`, then audit note order in multi-note phases.
- **Status:** adopted → `scripts/ladder.ts` (`TODOS_SECTION_REGEX`), `tests/scripts/ladder-cli.test.ts`

### 2026-11-04 | FIX-5F | major | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Check snapshot finding F-2 against the `FIX-5F` block and the mutation gate.
- **Friction:** F-2 as stated is already covered: prompt step 5 commits before `mutation:hardened`. The opposite gap is real. `checkMutationGate` keys on `docs/audits/<ID>-mutants.json`, and `FIX-5F` has no spec of its own, so `ladder done FIX-5F` passes whatever the `VER-5F` report says. Checkpoint `FIX-5F-1` is enforced only by the worker's reading of the output.
- **Impact:** A regression in `M1`–`M8` could reach DONE without any tool objecting.
- **Workaround:** Binding note on `FIX-5F` requiring a manual read of `docs/audits/VER-5F-mutation-report.json` before `ladder done`.
- **Suspected cause:** The gate assumes one spec per phase; a regression gate on an upstream spec has no representation.
- **Proposed fix:** `scripts/ladder.ts` `checkMutationGate` → accept a phase field naming extra specs to enforce, and require `gitHead` to match the current commit.
- **Status:** adopted → `scripts/ladder.ts` (`Mutation Regression` field), `AGENTS.md` § 13

### 2026-11-04 | VER-5F | major | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Check whether the clean-`src/` requirement can trip phases other than `FIX-5F`.
- **Friction:** The Recommended Execution Order runs `PARITY-1` beside `VER-5F` and `FIX-5F`, yet the mutation runner refuses a dirty `src/` and patches `src/` in place for the whole run. `PARITY-1` also touches `src/ui/probes.ts`, a `FIX-5F` and `M1` target. Separately, only the `FIX-5F` prompt has a commit step, so `HOTFIX-1` can leave `src/` dirty at the start of `VER-5F`.
- **Impact:** Pre-flight refusals at best; at worst a parallel agent's tests run against a mutant and report false results.
- **Workaround:** Binding note on `VER-5F`, inherited by `FIX-5F`: confirm a clean `src/` first, and run mutation stages alone or in a separate `git worktree`.
- **Suspected cause:** The order predates the mutation gate, and the Worker Contract has no commit rule.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` § Recommended Execution Order and § Worker Contract → mark mutation stages as exclusive per working tree, and add a rule for who commits at the end of a phase.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Recommended Execution Order; the commit rule for phases stays undecided

### 2026-11-04 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Route snapshot findings F-7 and F-8 to an owning phase.
- **Friction:** Both are real and neither fits `DOCS-1`, whose spec rules out code. F-7 is wider than reported: `md.replace` with a string replacement sits at `scripts/ladder.ts:449`, `:728`, `:736`, `:967`, `:981`, `:1027` and `:1044`. A note containing a dollar sign followed by an apostrophe splices the rest of the file into the ladder. No such pattern is in the ladder today, so the defect is latent. F-8: `validateLadder` checks only that `Status` is present.
- **Impact:** None yet.
- **Workaround:** Left unfixed and unnoted on `DOCS-1`; the three 2026-11-04 notes were checked to contain no replacement patterns.
- **Suspected cause:** Plain-string `replace` used on free text.
- **Proposed fix:** `scripts/ladder.ts` → replacement functions at all seven sites and a status vocabulary check in `validateLadder`, in the same tooling phase as the TODO regex fix.
- **Status:** adopted → `scripts/ladder.ts` (`replaceLiteral`, status check in `validateLadder`)

### 2026-11-04 | — | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Route snapshot finding F-6, the `.claude/settings.json` allow-list gaps.
- **Friction:** The gaps are real, for `npm run ladder` and for `note`, `scaffold`, `export-slice` and `get`, but several of those write to the repo, and the file sets Claude Code's own permissions. A Gemini worker in `DOCS-1` should not change it.
- **Impact:** Permission prompts outside auto mode.
- **Workaround:** Left unchanged for the owner to decide.
- **Suspected cause:** Allow-list written before the newer subcommands.
- **Proposed fix:** `.claude/settings.json` → owner chooses which read-only subcommands to allow.
- **Status:** adopted → `.claude/settings.json` allows `export-slice` and `get`; commands that write stay prompted

### 2026-11-04 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Fix the `scripts/ladder.ts` defects found this session and repair the data they damaged.
- **Friction:** The newest-first `ladder note` placement had inverted note order in eight phases (`5E`, `6.0`, `6A`, `PARITY-1`, `6B`, `6C`, `6D`, `PHYS-0B`), so the Worker Contract's "later note wins" pointed at the older note. `git blame` was the only record of the true order, and notes from one commit tie.
- **Impact:** About 30 minutes for the fixes; no phase had yet acted on a wrongly ordered note, as far as the ladder shows.
- **Workaround:** Sorted the notes of each phase by blame time, keeping file order on ties, and checked that the set of lines did not change.
- **Suspected cause:** The `$`-under-`m` regex defect logged above.
- **Proposed fix:** None further; `tests/scripts/ladder-cli.test.ts` pins append order and fails on the old script.
- **Status:** closed

### 2026-11-04 | VER-5F + FIX-5F | major | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Review the ladder's parallel steps after the owner objected to running interdependent items side by side.
- **Friction:** Same-line parallelism in the Recommended Execution Order had been checked only against the DAG, which misses shared code. `PHYS-0` and `PHYS-0C` edit the same `src/sim/engine.ts` lines with no edge between them, `6A-R` re-measures `L02` while `PHYS-0C` changes its setup, and `DOCS-1` could not finish before `HOTFIX-1` without declaring it. I also suggested parallel Goldfish reviews for two coupled phases, which needed an exception to read a second slice.
- **Impact:** A worker could have measured baselines that another parallel phase then invalidated.
- **Workaround:** Added edges `FIX-5F → PARITY-1`, `HOTFIX-1 → DOCS-1`, `PHYS-0C → PHYS-0` and `PHYS-0C → 6A-R`, rewrote the order and matrix, and replaced the two Goldfish prompts with one combined review. `VER-5F` and `FIX-5F` stay separate phases so the fix session cannot edit its own oracles.
- **Suspected cause:** No check compares parallel groups by shared files or shared physics.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` → add a file and physics overlap check to any parallel step, and describe combined Goldfish reviews for coupled phases.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Steps 1 and 2

### 2026-11-04 | VER-5F + FIX-5F | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the combined Goldfish review of `VER-5F` and `FIX-5F`.
- **Friction:** The Goldfish found no blockers and ten useful spec defects, but its `:428` suggestion would have added a failing test. My spec said "the pinned contact voltage difference", which the review read as 4 V. A temporary Dawn run on clean `src/` read 1.4 V, because that test runs zero steps and `evaluateElectrodeVoltage` still applies its startup ramp. Neither the spec nor the review had measured it. `G6-2` also cited a `rawResults[1]` assertion that does not exist in the tests, though its 206-sample arithmetic is right.
- **Impact:** A worker following either text would have failed on clean `src/` and hit the oracle dispute path; about 20 minutes to trace.
- **Workaround:** Measured all `G1`–`G4` budgets on Dawn with a temporary test, then deleted it. Measured both floors over 3 seeds, and rewrote the `:428` fix against `cpu.grid.electrodeVoltages`.
- **Suspected cause:** Static-fix bullets were written from reading the test, not from running its expected value, and the review traces values by hand.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` → require any expected value in a spec, including a static fix, to be measured on clean `src/` before Goldfish review; and accept Goldfish suggestions only after the same check.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 item 2

### 2026-11-04 | HOTFIX-1 | minor | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Audit the `HOTFIX-1` worker's diff before commit.
- **Friction:** The worker followed the spec and every gate passed, but the spec's out-of-scope line said the structural path in `updateMaterialParameters` was not exercised because no `L01` step changes structure. Teacher-drawer edits reach that path now that a step restores defaults. Its prompt also has no commit step, so `src/` stayed dirty after `ladder done`, and it does not mention the semantic graph refresh that `AGENTS.md` § 9 requires when a phase changes `src/`.
- **Impact:** A rare CPU and GPU divergence in teacher mode, and a manual commit and refresh step.
- **Workaround:** Recorded the divergence and the stale drawer sliders on `UI-1`, and flagged the commit and semantic refresh to the owner.
- **Suspected cause:** The spec judged the path by lesson data alone, and the Worker Contract has no commit rule or semantic-refresh rule.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` § Worker Contract → state who commits at phase end and when the worker runs the semantic refresh.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 8

### 2026-11-04 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Explain the two `/graphify` commands in Antigravity and add the refresh to the worker prompts.
- **Friction:** `graphify antigravity install` writes both a global skill, `~/.gemini/config/skills/graphify/SKILL.md`, and a workspace workflow, `.agents/workflows/graphify.md`. Both are named `graphify`, and the workflow only says to follow the skill. Separately, `VER-5F` and `FIX-5F` told workers to run `npm run graph:semantic`, which exits 0 after an AST-only sync inside `agy` because no API key reaches the shell, and `DOCS-1` used `/graphify . --update`.
- **Impact:** A confusing command picker, and a worker could have reported a semantic refresh that never ran.
- **Workaround:** Put one rule in the Worker Contract, the phase template, `scaffold` and the Ladder Handoff Rule, and corrected the open prompts. Left the workflow file in place for the owner to decide.
- **Suspected cause:** The graphify installer's two-part Antigravity setup, and a prompt written before the keyless route was documented.
- **Proposed fix:** `.agents/workflows/graphify.md` → delete it locally; it is gitignored, and `graphify antigravity install` restores it.
- **Status:** adopted → file deleted locally on 2026-11-05; only `graphify antigravity install` recreates it

### 2026-11-04 | — | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Replace "read the ladder" worker prompts with a generated handoff file, at the owner's request.
- **Friction:** Workers read about 1,600 lines of ladder for one phase, and steps superseded by a note stayed in the prompt, as in `DOCS-1`. The design predates `9284a5b`, when briefs dropped every note.
- **Impact:** Extra worker context and a risk of redoing finished work.
- **Workaround:** Added `ladder handoff`, made `ladder start` refuse a missing or stale file, repointed the open prompts and rewrote the `DOCS-1` steps.
- **Suspected cause:** The ladder was the only complete source until briefs carried notes.
- **Proposed fix:** None further; `tests/scripts/ladder-cli.test.ts` covers the stamp and the refusal.
- **Status:** closed

### 2026-11-04 | — | none | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Move the semantic graph refresh out of worker prompts after the owner chose to run it by hand on Gemini 3.8 Flash, and audit `DOCS-1`.
- **Friction:** None. The worker's three `DOCS-1` edits matched the handoff, which was the first phase run from a handoff file.
- **Impact:** None.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** None; the elephant now reminds the owner when a phase needs a refresh.
- **Status:** closed

### 2026-11-04 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Audit `/graphify --update` friction and automate the post-phase semantic refresh on Gemini 3.8 Flash.
- **Friction:** The brief assumed `graphify-updater/agent.md` used a known schema and that `npm` and `node` were allowlisted. `agy agents` listed neither that agent nor `webgpu-debugger`, the only `agent.md` examples use just `name`, `description`, `tools` and `hidden`, `gemini-3.8-flash` is not a listed model id, and only specific npm scripts are granted. The vendor skill runs more than 15 templated `$(cat ...) -c` blocks, and it skips the mutation lock, the generated index export and both prunes.
- **Impact:** Permission prompts on every step, and a refresh that could have put semantic nodes on `docs/generated/`.
- **Workaround:** Left the vendor skill alone. Added `scripts/graph_update_steps.py`, `--step prepare|merge|finalize` on `npm run graph:semantic`, a headless `agy` spawn on `gemini-3.8-flash-medium`, and the `/graphify-update` skill with a verbatim copy of the extraction spec, which keeps cache prompt hashes valid. Deleted `.agents/agents/graphify-updater/`, and workers run the refresh again after `ladder done`.
- **Suspected cause:** Vendor skill written for agents that may run arbitrary Python, and agent schema assumed from memory.
- **Proposed fix:** Superseded by the 2026-11-04 headless permissions entry below.
- **Status:** duplicate of the headless permissions entry below

### 2026-11-04 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Fix the first real `npm run graph:semantic` run, which failed at the `agy` spawn.
- **Friction:** `--mode auto` is not available on this account, so `agy` fell back to default mode, where headless sessions auto-deny any tool without an allow rule. `write_file` was denied, `agy` still exited 0, and the status check reported the failure. Deterministic steps had passed (`uncached=0 unlabeled=63`). My grant-prefix guess was untestable from Claude, and it did not matter once the session stopped running commands.
- **Impact:** One failed owner run, no graph damage.
- **Workaround:** Node now runs every deterministic step and starts `agy` only for the `Extract` and `Label` skill sections, which run no commands. `--mode auto` is gone, and each session gets `write_file` on its exact output files through a session-only `--settings` value. `--dangerously-skip-permissions` was rejected: these sessions read repository documents as input, so an all-tools approval is too broad.
- **Suspected cause:** Assuming the `--mode auto` flag behaved the same on every account.
- **Proposed fix:** None further for labelling: the owner's rerun on 2026-11-04 labelled 73 communities and reached `finalized` with the session-only rule. The `Extract` session has not run live yet, because that run had `uncached=0`.
- **Status:** closed

### 2026-11-04 | CI-1 | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Audit the `CI-1` worker's commit and first CI run, then trace its unfinished graph refresh and the label churn.
- **Friction:** The phase itself is clean: all CI steps passed on `d7d4bbc` in 3m34s. The worker's `npm run graph:semantic` used `BypassSandbox: true`, found `graphify`, and exited 0, but `agy --help` failed, so the script silently took the AST-only fallback. My first audit called this a failed run and accepted a sandbox theory; the transcript refuted that, and also the worker's `~/.local/bin` proposal. The worker's shell probably lacked `/snap/bin`, the only `agy` location, because `agy` returned ENOENT without it; this is reproduced with a stripped `PATH` but not confirmed in its shell. An exit 0 that did no semantic work is the real defect. Separately, each daemon rebuild re-clusters: labels fell from 122 to 96 to 73 and unlabeled communities rose from 20 to 43 after this session's script edits.
- **Impact:** A worker reported a semantic refresh that never ran, and each rebuild costs relabelling tokens.
- **Workaround:** `scripts/graph-semantic.mjs` now adds `/snap/bin`, records every run in `graphify-out/.graphify_semantic.log`, prints `SEMANTIC REFRESH SKIPPED`, and writes `ast-only`. The handoff rule requires a final `finalized` line and `BypassSandbox: true`. `prepare` now carries a label across re-clustering when at least 60 % of a community's nodes held it and no other community holds it.
- **Suspected cause:** A fallback designed for machines without `agy` reported success on a machine that had it.
- **Proposed fix:** Reassess after the next worker run. Carryover recovers only part of the churn, so reducing daemon re-clustering would help more; that belongs in Graphify's rebuild path, not this repo.
- **Status:** adopted → `scripts/graph-semantic.mjs`; the `HOTFIX-2` worker run reached `finalized` with 0 unlabeled communities

### 2026-11-04 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Fix `merge` after the first live `Extract` run failed on `to_json`'s guard.
- **Friction:** `Extract` worked with zero prompts, but Flash gave `README.md` new node ids. `build_merge` replaced the old nodes, then `to_json` compared the result with the saved `graph.json`, which still held them, and refused. My scratch test missed this because it had no prior semantic nodes for the extracted file.
- **Impact:** One failed owner run, no graph damage; the extraction stayed in the semantic cache.
- **Workaround:** `merge` now retires only the saved semantic nodes of files replaced or deleted in this run from `graph.json`, then calls `to_json` with its guard armed, and restores the file if it refuses. `force=True` stays unused, so a lost node from an unchanged file is still refused. Replayed with real Graphify on a scratch repo, and covered by tests with a stand-in package.
- **Suspected cause:** `to_json` protects saved nodes without knowing which files this run re-extracted.
- **Proposed fix:** None further. The owner's rerun on 2026-11-04 retired 7 saved nodes, labelled 39 communities and reached `finalized`; the 245 `docs/generated` nodes stayed `ast`.
- **Status:** closed

### 2026-11-04 | UI-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the Goldfish review of `UI-1`.
- **Friction:** The review found 9 blockers in a spec the Elephant review wrote from memory. It read `:v2` in `STORAGE_KEY` as the schema version (it is `v: 1`), compared steps with the bare preset, and lost saved edits on lesson switching. My `HOTFIX-1` note was also wrong that the live app never syncs the material drawer: it does, through `applyUIProfile`. Removing `Adjusted` (delegated by the owner) dropped most of the runtime problems.
- **Impact:** A worker would have shown false `Edited` badges and destroyed saved work. The spec was rewritten, with one re-review.
- **Workaround:** Checked the main claims against the code, rewrote the phase, and raised its budget.
- **Suspected cause:** Older phases were specified before Goldfish reviews and before measuring against the code.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` → require a code-fit pass before a spec reaches the Goldfish.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 code-fit pass

### 2026-11-04 | UI-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the `UI-1` re-review.
- **Friction:** My rewrite still had 3 blockers. Sliders and steps write `scene.electrodes[k].dcVoltage`, `MATERIALS` was never serialized, and I named a frame-loop rebuild that does not exist. I had not read `applyLessonStep`'s electrode path or `frame()` closely enough before stating them.
- **Impact:** The forward-and-backward step walk test would have failed, and restored step materials would have been wrong.
- **Workaround:** Checked the blockers in the code and edited the spec. No further Goldfish review, per the one re-review limit.
- **Suspected cause:** Same as the first review: writing behaviour from memory.
- **Proposed fix:** See the open `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` proposal in the entry above.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 code-fit pass

### 2026-11-04 | UI-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Drift audit of the `UI-1` worker.
- **Friction:** My pristine definition listed sliders, switches, layers and steps but missed Flip Polarity, which rewrites contact cells, so every preset with contacts showed a false `Edited`. The worker's walk test could not catch it, and both Goldfish reviews missed it. The worker's own 390 px screenshot also showed the badge covered, yet the visual gate passed.
- **Impact:** Two fixes after `ladder done`, and one audit pass spent on a browser measurement at 390 px.
- **Workaround:** Compared cells against the baseline with contacts swapped, added tests, and shortened the painted `#btn-why-world` label under 899 px.
- **Suspected cause:** The spec listed runtime controls from memory instead of walking every control that a student can reach. The visual gate asks for screenshots but no overlap check.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` → in `UX-1` and `UX-3`, require a rect-overlap check of top-bar controls for each badge label at 390 px.
- **Status:** adopted → handoff notes on `UX-1` and `UX-3`

### 2026-11-04 | UI-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Second review of the `UI-1` commit `6f1fd04`, after the first drift audit.
- **Friction:** CI and the GPU suite are green, yet scratch probes found a startup crash and a physics regression. `resolveStartupSession` calls `new SimulationSession(lastPresetId)` unguarded, so a renamed preset id throws in `initApp`, and the snapshot branch falls through to the same id. Skipping the startup step drops the step's `temperature`, `activeDockTab`, `scopeMode` and `spotlightRect` on restore, because the state does not carry them: `f1-materials-first-principles` step 2 returns at 0.25 instead of 0.05. The spec's walk test covers false badges only, and no test feeds an unknown id to startup.
- **Impact:** Two defects passed two Goldfish reviews, a worker and a drift audit.
- **Workaround:** Scheduled the fixes as `HOTFIX-2`, with its own Goldfish review; `UI-1` stays `DONE`.
- **Suspected cause:** The spec said to skip the startup step without listing what that step also set. Persistence specs listed the happy paths, not stale inputs.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` → require persistence specs to name a stale-input case for each stored key, and a field-by-field round-trip for each restored state.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 code-fit pass

### 2026-11-04 | — | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Add the code-fit pass to the elephant workflow.
- **Friction:** Each spec miss in `UI-1` and `HOTFIX-2` needed a different check, so the proposal grew from verifying symbols to six items. My hand check of `HOTFIX-2` still wrote 26 steps instead of the measured 24.
- **Impact:** None on the phases; the count was corrected before the slice was exported.
- **Workaround:** The pass now says to measure each stated fact and say how it was measured.
- **Suspected cause:** Copying a count from memory of earlier output, not from the run itself.
- **Proposed fix:** None further. Reassess after the `HOTFIX-2` Goldfish review, by how many of its findings the pass should have caught.
- **Status:** adopted → the review found 7 issues on a passed spec, so Step 1 gained items 1, 4 and 7

### 2026-11-04 | HOTFIX-2 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** First full code-fit pass, on `HOTFIX-2`, `UX-2`, `VER-5F` and `FIX-5F`, plus a sweep of `file:line` references in open phases.
- **Friction:** `HOTFIX-2` was hand-checked an hour earlier and still missed three things the pass found: the step camera on restore, runtime controls with no save path, and `#btn-load-json` skipping the validator. `UX-2` used lesson names no code holds, and its pad rule would have flagged 5 deliberate zoomed steps. `VER-5F` and `FIX-5F` needed only the stale `agy --mode auto` mode. Roughly 20 of the 95 `file:line` references no longer point at what they cite, mostly `PARITY-1` and `PHYS-1` to `PHYS-3`.
- **Impact:** The `HOTFIX-2` slice had to be regenerated. If the owner had already started that Goldfish review, it needs restarting.
- **Workaround:** Updated the specs, recorded a `Code-fit pass` note on each phase, and made `ladder handoff` refuse a phase without one.
- **Suspected cause:** Enumerating from a type's fields found what reasoning from the symptom did not.
- **Proposed fix:** None further. Stale references in blocked phases are left for each phase's pass, because the upstream phases will move that code again.
- **Status:** adopted → `ladder handoff` code-fit gate

### 2026-11-04 | HOTFIX-2 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the `HOTFIX-2` Goldfish review.
- **Friction:** All seven findings held. My code-fit pass invented a defect: it said a restored step came back on the whole grid, inferred from the name `fitCameraToSafeRect` without opening the function, which already frames the active step. It also missed that skipping `applyLessonStepFn` skips `syncGpuProbes`, the exact item 4 check it was meant to run. I traced `applyLessonStep` but not its caller. The new `pagehide` save also broke my own `gone-id` gate step.
- **Impact:** One false work item removed and four real gaps closed before a worker started. The Goldfish earned its review on a spec that had already had a pass.
- **Workaround:** Removed the camera work, widened the startup sync to match `applyLessonStepFn`, and reordered the gate.
- **Suspected cause:** Claiming behaviour from a function's name, and stopping the removed-behaviour trace one call level short. This is the same fault the pass exists to catch, in the elephant's own session.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 → in **Verify**, a claim about what a function does needs its body read, and in **Removed behaviour**, trace the callers of the removed call as well.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 code-fit pass

### 2026-11-05 | HOTFIX-2 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the `HOTFIX-2` worker's block.
- **Friction:** Neither the code-fit pass nor the Goldfish found that `new Engine` refuses temperatures that steps and the slider set on a running engine. `docs/KNOWN-INCONSISTENCIES.md` already listed the floor, and `6A-R` says these writes bypass the guard, but I never connected that to the restore path. The worker's first proposal would have passed unit tests and failed in the app, because `initApp` builds again. The same throw looks like a live crash on `main` when painting below the floor.
- **Impact:** One worker run lost. It also surfaced an existing crash that no phase would have fixed before `6A-R`.
- **Workaround:** Added Defect 5, and prototyped the fix in memory on every preset and step before writing it.
- **Suspected cause:** The round-trip probes built sessions through `fromSerializedState` at the default temperature, so they could report the loss but not test the fix. The spec's ordering was never run.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 → a required behaviour that changes control flow gets prototyped in memory before the spec is released, including every later caller on the path. Also read `docs/KNOWN-INCONSISTENCIES.md` for the area being changed.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 code-fit pass

### 2026-11-05 | HOTFIX-2 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the second `HOTFIX-2` worker block.
- **Friction:** The step fallback I specified for absent fields also applied to `v: 1` lesson files, which describe a preset, not a step. `tests/ui/lessons.test.ts` requires their `worldOverrides` to hold. The in-memory prototype could not see this, because it only ran my own probe. The worker had finished all five defects, and it reverted that work when it blocked, for the second time, so a one-line spec fix costs a full reimplementation.
- **Impact:** A second worker run lost, on an almost complete implementation.
- **Workaround:** Applied the restore rule in a disposable copy and ran the real UI and e2e suites before releasing the spec. Added a Worker Contract line: on a block, leave the work in the tree and list what is finished.
- **Suspected cause:** Prototyping against a custom probe instead of the existing tests. The contract said to stop but not what to do with finished work.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 → extend the proposed prototype rule: run it in a disposable copy against the existing test suites, not only a custom probe.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 code-fit pass

### 2026-11-05 | HOTFIX-2 | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Drift audit of the `HOTFIX-2` worker.
- **Friction:** The code matches the spec. The only audit finding is small: replacing the spotlight assignment means a `v: 1` file ignores an edited `spotlightRect` in its `steps`. That followed a Goldfish suggestion I accepted without checking the `v: 1` case, and it is recorded as accepted in `docs/KNOWN-INCONSISTENCIES.md`. The worker's code sits uncommitted after `ladder done`, because the phase prompt has no commit step.
- **Impact:** None on behaviour for shipped lessons. The owner has to commit the phase.
- **Workaround:** Committed separately on request.
- **Suspected cause:** The Worker Contract does not say who commits, which an earlier open entry already raised.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` § Worker Contract → state who commits at phase end.
- **Status:** duplicate of 2026-11-04 | HOTFIX-1 | spec

### 2026-11-05 | — | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Review all open friction entries and prepare an Antigravity adversarial review.
- **Friction:** Fourteen entries stayed `open`, some since 2026-11-02, because audits triaged only their own phase. Several were already fixed and never closed, and the unanswered "who commits" entry recurred on `HOTFIX-2`. Many documented Antigravity behaviours come from a single report or from my own inference, because Claude Code cannot observe them.
- **Impact:** Stale entries hid the live ones, and a recurring gap cost a manual commit on two phases.
- **Workaround:** Checked every open entry against the repo and wrote `.agent/tmp/antigravity-friction-review-prompt.md`.
- **Suspected cause:** The README asks for all `open` entries to be triaged in each audit, and my audits did not.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` § Step 5 → count `open` entries in each audit and report the number to the owner.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 5 item 4

### 2026-11-05 | — | major | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Apply the Antigravity adversarial review.
- **Friction:** The review refuted documentation I had trusted and one rule I had proposed. `finalized` did not prove a refresh, my two-commit rule broke `/ladder drift` and `VER-5F`, the plugin's MCP servers never loaded, and `codegraph_context` does not exist. Each of these had been written down as fact without anyone observing it from inside Antigravity.
- **Impact:** Workers and reviewers were following instructions that fail on the first call, and a skipped semantic refresh could pass as done.
- **Workaround:** Fixed the scripts with tests, corrected the docs, and recorded the broken MCP servers as a known limit until the owner approves the machine-level fix.
- **Suspected cause:** Claude Code cannot observe Antigravity, so claims about it came from single reports and inference.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` → when the elephant documents harness behaviour it cannot observe, mark it unverified until a worker or reviewer confirms it.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1

### 2026-11-05 | — | minor | environment
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Repair the Antigravity MCP servers.
- **Friction:** The plugin's relative `run.sh` paths never resolved, because the language server starts in a Windows directory. Absolute paths would have fixed that but published a home path in a tracked file. The owner asked for local installs, which work for three servers. `graphify` needs a per-project path, so it was dropped. `wgsl-tools` cannot be copied, because it finds Dawn through its own location.
- **Impact:** None of the three stdio servers worked in Antigravity until now, and `webgpu-debugger` had no working tools.
- **Workaround:** Pinned `npx` commands for two servers, a linked global `wgsl-tools`, and no `graphify` MCP server. Each started from a foreign directory, and `compile_wgsl_dawn` compiled a shader through the link.
- **Suspected cause:** The plugin config was written for a server that starts in the workspace.
- **Proposed fix:** None further if the check in Antigravity passes. `/usr/local/bin/wgsl-tools` needs `sudo`, so it stays a documented owner step.
- **Status:** adopted → the Antigravity check on 2026-11-05 passed all six steps; `.agents/plugins/electron-canvas/mcp_config.json`

### 2026-11-05 | — | none | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Persist the pending actions in the ladder.
- **Friction:** None. The pending items lived only in chat, so `TOOLS-1` and `UX-0` now hold them as phases, with notes on `UX-2` and `VER-5F` for the rest.
- **Impact:** None.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** None further.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md`

### 2026-11-05 | VER-5F | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Drift audit of the `VER-5F` worker.
- **Friction:** The phase matches its spec: 8 of 8 mutants survived at baseline and were killed after hardening. Two things needed correcting. The adversarial review tested `git commit` in a clone under `/tmp`, so its verdict and my contract text were wrong for the real repository, where `.git/` is read-only in the sandbox. The worker also pinned `B2` CPU in two files, which is useful but would have made `FIX-5F`'s "flip exactly three" fail.
- **Impact:** One retried commit. `FIX-5F` would otherwise have stopped on a stale `it.fails`.
- **Workaround:** Corrected `AGENTS.md` and Worker Contract items 3 and 8, and changed `FIX-5F` to flip four cases.
- **Suspected cause:** An experiment in a disposable clone does not show the sandbox's mounts on the real repository. Counting test cases from a spec table, not from the code, after the worker finished.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 5 → when a downstream phase names test cases, recount them against the code in the audit of the phase that wrote them.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 5 item 6

### 2026-11-05 | FIX-5F | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Drift audit of the `FIX-5F` worker.
- **Friction:** The phase matches its spec, and the report is current for `src/` and `tests/`. The audit still had to change both: three flipped tests kept "fails today" in their titles, and `src/webgpu/layout.ts` said default-regime params pack as `0`, which `hasElectrodes` makes false. Those edits change no behaviour, but they move `src/` and `tests/` past the report's `gitHead`, so the report needs another run.
- **Impact:** One extra `mutation:hardened` run and one extra commit after the audit.
- **Workaround:** Left the edits uncommitted for the owner's approval, with the rerun as the step after the commit.
- **Suspected cause:** The `VER-5F` spec gave pins a title that goes stale on the flip, and the `FIX-5F` spec told the worker to flip them without renaming them.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 5 → check titles after a flip, and state that an audit edit to `src/` or `tests/` needs a new report.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 5 items 6 and 7

### 2026-11-05 | FIX-5F | minor | stale-doc
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Check the numbers in the `FIX-5F` completion note.
- **Friction:** The note gives the `B2` CPU change as `-0.03125 -> -0.10725`. No command output in the worker's transcript has those values. On the same case I measured `-0.0310 -> -0.1070`, which matches the phase spec.
- **Impact:** A wrong number in a binding note, small enough that it changes no conclusion.
- **Workaround:** Recorded the measured values with `ladder note FIX-5F`.
- **Suspected cause:** Worker Contract item 4 asks for changed numbers but does not say where they must come from.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 4 → numbers come from output the session produced.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 4

### 2026-11-05 | TOOLS-1 | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Code-fit pass on `TOOLS-1`.
- **Friction:** The spec told the worker to pass `npm run headers:audit` with a `.mjs` script, but `listContractFiles` in `scripts/export-graph-docs.ts` reads `.ts` files only, while `AGENTS.md` §1 says the audit checks every `@module` header in `scripts/`. The three existing `.mjs` scripts are unchecked too. The spec also missed the `.d.mts` file that typecheck needs, and it would have failed every run on a clean load's Windows warning if read as all console output.
- **Impact:** A gate that could not fail, plus two spec corrections before the handoff.
- **Workaround:** Corrected the `TOOLS-1` spec, and the drift audit will read the header by hand.
- **Suspected cause:** The spec named the gate without checking what it scans.
- **Proposed fix:** `scripts/export-graph-docs.ts` `listContractFiles` → include `.mjs`, excluding `.d.mts`, and bring the three existing headers up to format; otherwise narrow the `AGENTS.md` §1 claim to TypeScript.
- **Status:** adopted → `AGENTS.md` §1 claim narrowed to `.ts`; `tests/scripts/cdp-visual-check.test.ts` runs `auditHeaderSource` on the new script

### 2026-11-05 | TOOLS-1 | minor | tests
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Drift audit of the `TOOLS-1` worker.
- **Friction:** The helper matches its spec, but its `PASS` claims less than it seems to. The worker's phone screenshot shows an empty canvas, which is the 0 px canvas `UX-3` owns, and the note reports `PASS` without saying so. A run also ends about 1 s after start, on a paused app, so a later error is never collected. `Page.reload` can also return before the old document goes, so the `reload` option can read old readiness; the command line does not use it.
- **Impact:** Three scratch CDP scripts to rule out a helper fault. Nothing shipped wrong.
- **Workaround:** Compared captures at 0, 300 and 2300 ms, loaded directly at 390×844, and traced the 0 px width to the `#workspace-shell` grid.
- **Suspected cause:** The `TOOLS-1` spec asked for screenshots and error collection, but no settle time and no requirement to look at the images.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 5 → require reading each screenshot; `scripts/cdp-visual-check.mjs` → add a settle window after readiness and after each viewport change.
- **Status:** scheduled → `UX-2` (settle window, `ladder note`); adopted → Worker Contract item 5 (reading screenshots)

### 2026-11-05 | PARITY-1 | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Wait for a background feasibility run during the `PARITY-1` code-fit pass.
- **Friction:** The waiter looped on `pgrep -f "feasibility/run.ts --seeds 1 --tag lessonworld"`. That pattern also matches the waiter's own command line, so the loop could never end. The run finished in 18 minutes, and the session sat idle for another hour until the owner asked why it was slow.
- **Impact:** About one hour of owner time lost. The results were unaffected.
- **Workaround:** Read the log and the result timestamps, and stopped the waiter.
- **Suspected cause:** A check on a process name, written in the same shell that contains the name, and no look at the log before reporting the run as still going.
- **Proposed fix:** Run the long command itself in the background so the harness reports its exit, instead of a separate waiter.
- **Status:** adopted → working practice; no document change needed

### 2026-11-05 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Sync the `Master Execution Matrix` with the phase blocks and make `validate` fail on drift.
- **Friction:** `scaffold` updated a neighbour's block line but not its matrix row, so it was a source of this drift and every `--after` or `--before` run would have failed the new check. The task's list of affected unfinished phases also left out `6C` and `6D`, whose rows omitted `5A`–`5F` and, for `6D`, `6A`–`6C`; a comparison through `extractReferencedPhaseIds` found them.
- **Impact:** One extra change to `scaffoldPhase`, and two more rows than listed.
- **Workaround:** `scaffoldPhase` now writes the token to both neighbours' rows, and all unfinished rows were copied from their blocks.
- **Suspected cause:** Dependency lines were edited by hand or by `scaffold` with nothing comparing them to the matrix.
- **Proposed fix:** None further; `checkMatrixDrift` in `scripts/ladder.ts` now fails `validate`. Ranges expand in block order, not matrix order, so `6A`–`6C` also covers `HOTFIX-1` and `PARITY-1`; keep that in mind when writing a range.
- **Status:** adopted → `checkMatrixDrift` in `scripts/ladder.ts`

### 2026-11-05 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Remove the duplicate `/ladder` entry the owner saw in Antigravity.
- **Friction:** `/ladder` was defined twice, in `.agent/workflows/ladder.md` and in the plugin skill, with near-identical text kept in step by hand.
- **Impact:** Two menu entries for one command, and every workflow edit had to be made twice.
- **Workaround:** Deleted the workflow; `.claude/skills/ladder` already links to the skill.
- **Suspected cause:** The skill began as a mirror of the workflow, and the workflow was never retired.
- **Proposed fix:** `.agent/skills/external-elephant-ladder/SKILL.md` is an identical copy of the plugin skill and may show the same duplicate; remove it if Antigravity lists it twice.
- **Status:** adopted → copy removed, see the next entry

### 2026-11-05 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Remove the remaining agent configuration duplicates and bring ignored configuration under git.
- **Friction:** `.agents/rules/graphify.md`, the `.claude/skills` links and `.claude/settings.json` were ignored, so nothing could review them and a fresh clone did not get them. The rule contradicted `AGENTS.md` §9 on when to read `GRAPH_REPORT.md`. `.git/info/exclude` also listed `.agents/skills/`, which `.gitignore` alone did not show.
- **Impact:** An always-on Antigravity rule drifted from the project rules with no diff to show it.
- **Workaround:** Updated `.gitignore`, removed the `.git/info/exclude` line, removed the duplicate skill, and replaced the rule body with a pointer to §9. The old text is in `a3df946`.
- **Suspected cause:** A blanket ignore of agent folders written when they held only scratch state.
- **Proposed fix:** `graphify antigravity install` rewrites the rule, so review the diff after any reinstall.
- **Status:** adopted → `AGENTS.md` §2 states what is tracked

### 2026-11-05 | PARITY-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the 19 Goldfish findings on `PARITY-1` (9 🔴, 9 🟡, 1 🟢).
- **Friction:** The code-fit pass prototyped F4 but not F2 or the Stage A harness, so 9 blockers reached the Goldfish, and most sat on control flow the pass never ran: the CPU path never calls `sample()`, and `stepFrame()` samples before a flush can resolve. Prototyping F2 then found two things the review also missed: a true 128-step window doubles HUD jitter, because today's default is 512 steps, and the `hidden` attribute loses to `.world-setting-card { display: flex }`.
- **Impact:** A rewrite of Stages A and B and of the prompt, one more prototype, and a likely second Goldfish review.
- **Workaround:** Prototyped F2, `stepFrameSettled` and the `flock` re-exec in a disposable copy and against the real suites before writing the resolutions.
- **Suspected cause:** Step 1 item 7 was applied to one finding instead of to every changed control flow in a phase that has several.
- **Proposed fix:** Prototype every Stage in a multi-stage phase, not only the first fix found, and add a check to item 4 that `hidden` on a styled element really hides it.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 item 7

### 2026-11-05 | PARITY-1 | minor | review
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Verify the Goldfish evidence for `PARITY-1` against the code.
- **Friction:** Several findings cited facts that are false: `warmupSteps` of 50 and 150 (only 220 and 120 exist), a `preset.defaultVoltage` fallback in `measure.ts` (the defaults are `null`), `.setting-card` at `index.html:2408`, and a `resolveCaseWorld` helper. The conclusions mostly held, but only reading the code separated the two.
- **Impact:** Every finding needed its own check, and three parts were rejected.
- **Workaround:** Read each cited symbol, and recorded each correction in the finding's ladder note.
- **Suspected cause:** Long reviews state plausible values from memory instead of quoting the tree.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5 → require evidence as a quoted line, with the exact code, for any numeric or symbol claim.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5.3

### 2026-11-05 | PARITY-1 | major | review
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Run the `PARITY-1` Goldfish re-review as a headless `agy -p` session on Gemini 4 Argon (High).
- **Friction:** The session exited 0 and wrote a well-formed report on a spec that does not exist. It reviewed Stages C to G, with `runCaseGpu`, `ALL_CASES`, `evaluateCriterion`, `f6-rlc`, `f7-hall` and a `relaxCoupling` removal; none of those is in the slice, and the first five are nowhere in `src/`, `feasibility/` or `scripts/`. Its "lines 113–118" are handoff notes, and some of its quoted code is not in the tree. A few of its points still held when restated against the real spec.
- **Impact:** One review run lost. Only checking its terms against the slice showed this, because it looked normal and cited real line numbers such as `src/sim/engine.ts:742`.
- **Workaround:** Moved the report to `.agent/tmp/phase-PARITY-1-goldfish-2-invalid.md`, set its log entry to `rejected`, and applied only the four points that held. Cause not established.
- **Suspected cause:** Unknown. The first review ran interactively and matched the slice; this one was headless and its stages may have run in subagents.
- **Proposed fix:** Start every Goldfish report by copying the slice's Stage headings and prompt step numbers verbatim, and have the elephant compare them with the slice before reading any finding. Owner decision, 2026-11-05: Goldfish reviews run by hand in Antigravity until headless mode is verified. A second headless run was stopped before it finished.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5.3

### 2026-11-05 | PARITY-1 | none | review
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the interactive Goldfish re-review of `PARITY-1` (0 🔴, 5 🟡, 8 🟢).
- **Friction:** None that slowed the work. The interactive review, run by the owner, passed the verbatim Stage check on the first read and found real gaps, including one that would have read as a pass: the `f2` probe without `syncGpuProbes()`. One cited symbol, `DEFAULT_TRACE_STEPS`, does not exist, and one preset was misnamed.
- **Impact:** Thirteen small spec edits and no further review.
- **Workaround:** Checked every cited fact and recorded the two corrections in the ladder notes.
- **Suspected cause:** N/A
- **Proposed fix:** Add the verbatim Stage check to the Goldfish protocol in `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5 at the next drift audit.
- **Status:** duplicate → the 2026-11-05 PARITY-1 major review entry above

### 2026-11-05 | PARITY-1 | minor | environment
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Review `artifacts/test-performance-findings.md` and decide whether a hotfix should precede `PARITY-1`.
- **Friction:** Every "GPU" number in the ladder comes from `llvmpipe`, and nothing in the docs says so; `AGENTS.md` and `scripts/test-gpu.sh` talk about `/dev/dxg`, and only `feasibility/results/gpu-parity.json` records the adapter. The report's timings also did not reproduce: `npm test` took 108 s here, not 3.5 minutes. Its "1-line" device fix would break ADR-0012, because Vitest resets modules between files and the pin would be lost.
- **Impact:** A same-code comparison against the Intel gen-12lp GPU in headless Chrome was needed before deciding.
- **Workaround:** Measured 12 channels at 3 seeds on both adapters. All 12 pass the parity rule, so `llvmpipe` is a usable stand-in, and no hotfix is needed.
- **Suspected cause:** The adapter was never surfaced in test output.
- **Proposed fix:** Print the adapter in `measure` reports, and state in `AGENTS.md` §6 that headless Dawn runs on `llvmpipe`.
- **Status:** adopted → `AGENTS.md` §6 and `PARITY-1` Stage A; the rest is `PERF-1`

### 2026-11-06 | PARITY-1 | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Drift audit of `PARITY-1` under the owner's instruction not to rerun the full suite.
- **Friction:** The evidence table's HUD column used 400 warmup steps, so the 512-step HUD window still held the startup transient: `f7-silicon-temperature` `I_silicon` shows HUD 0.83 against raw 0.09 at warm 400, and 0.17 against 0.18 at warm 3000 (CPU, seeds 1-2). The spec's prompt step 7 did not ask for a warmup longer than the window.
- **Impact:** About 5 minutes of spot measurement; the HUD columns of the table cannot be read as steady-state values.
- **Workaround:** Recorded the limit in a `PARITY-1` audit note.
- **Suspected cause:** The phase spec set the HUD window to 512 steps without revisiting the 400-step default of `--warm`.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 → when a spec compares a windowed estimator, require warmup of at least the window length.
- **Status:** adopted → `references/elephant-contract.md` §1 Measure

### 2026-11-06 | — | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Calibrate and land the ADR-0021 governance change and the Graphify deleted-file fix.
- **Friction:** Several brief and recon premises did not survive checking. The recon's "2-phase migration plus one-time `--force`" was wrong: real `graphify update .` drops deleted files without `--force`. "Entries #53, #55, #64" were line numbers in `docs/KNOWN-INCONSISTENCIES.md`. `localRho` was not in `AGENTS.md`. The recon's worktree was 3 commits behind `main`. The rule Goldfish G3 applies lived in files the brief did not list. My own review §6.2 then repeated the error by listing a parity rule in `src/webgpu/AGENTS.md`: its one "parity" hit is Red/Black colouring, not engine parity. The stub `to_json` in `tests/scripts/graph-pipeline.test.ts` had no node-count rule, so the existing deleted-file test could not see the bug, and my first new test stayed green on unpatched code because the re-extracted README's new node offset a single lost node.
- **Impact:** One extra review round before approval, a corrected migration recipe, and one test redesign. A one-time `--force` would have disarmed the shrink guard for no reason.
- **Workaround:** Reproduced the guard on real Graphify 0.9.97 in a disposable repository, read each premise against the code, and confirmed the new test failed before patching.
- **Suspected cause:** The recon read `to_json` but not the `_check_shrink` path used by `graphify update`, and grep hits for "parity" were counted without reading them.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 → when a recon claims a tool fails, require a run of that tool in a disposable repository, and cite entries by section and title, never by line number.
- **Status:** adopted → `references/elephant-contract.md` §1 Verify

### 2026-11-06 | GPU-ONLY-1 | minor | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Amend Step A for the owner's rulings, scaffold the `GPU-ONLY` phases and write the first mutant spec.
- **Friction:** Three premises needed correcting before they reached a spec. "Closed box" momentum conservation was wrong in my own review: on a metal block in vacuum `|dP|` was 0.11 after one `push`, and on an all-`Metal` box it still reached 12 from outer walls, while with electrons kept 4 cells from every wall it fell to 2.9e-5 against `|dP_e|` 5.4. I first read the rulings' "18 lessons" as the open-phase count; it is 12 presets in `STAGE1_EXPERIMENTS` plus 6 planned lessons, and I corrected the spec. My review also named `tests/e2e/tier1-features.test.ts` as holding a cyclotron oracle from a keyword match on "harmonic"; the file has none, and the real source is `tests/sim/forces.test.ts`. `schemaVersion 2` belongs to the mutation report, not the spec. M5 is equivalent in `full` mode and only killable with a displaced nucleus in `displacementOnly`. The owner also reversed my D2 envelope proposal: stored outputs of an untrusted coupled simulation cannot be a change detector, because a correct fix would look like a regression.
- **Impact:** Two prototype rounds on `llvmpipe` before the momentum target could be specified, about 10 minutes. A spec written from the review would have failed on correct physics.
- **Workaround:** Prototyped evaluators in a disposable file, matched six energy terms against `Engine` to 4.8e-7, and derived the momentum budget from `FORCE_SCALE` and `f32` rounding.
- **Suspected cause:** I wrote a conservation target from the equation, without listing what exchanges momentum with the particles: walls, material barriers, springs and fields.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 → for each conservation target, list every external exchange in the scenario and prototype the residual before stating a budget.
- **Status:** adopted → `references/elephant-contract.md` §1 Measure

### 2026-11-06 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Execute the approved Stage 1B context deduplication: role contracts, a 73-line `AGENTS.md`, slice and Goldfish prompt generation, and the Group A and B header purge.
- **Friction:** Four things cost rework. My Stage 1A chat figure of about 1.75 KB removable from the slice did not match its own parts, which sum to about 2.16 KB, so the target moved from 7.5 KB to 7.3 KB. The rule-accounting heuristic flagged 80 of 196 `AGENTS.md` lines, nearly all because commands were reformatted, and each needed a hand ruling. The approved closeout text said to confirm `"state": "finalized"`, but the status file is compact JSON and the printed line is `finalized. Commit ...`, so neither the old "output ends with `finalized`" nor the quoted form was exact. A `cd` inside a shell command persisted into later calls.
- **Impact:** One corrected estimate, about 15 minutes of adjudication, and one rewritten closeout line.
- **Workaround:** Measured the slice after export (7,367 B). Added per-line rulings to the accounting log. Worded the closeout as "final line reports `finalized`" and named the status field.
- **Suspected cause:** Estimates were summed by hand, and token matching cannot see a rule whose command was reworded.
- **Proposed fix:** `references/elephant-contract.md` §1 → state any size target from a measured breakdown. A later pass can match rules by normalized command stems before asking for hand rulings.
- **Status:** adopted → `references/elephant-contract.md` §1 Measure; rule matching by command stems rejected: no further `AGENTS.md` migration is planned

### 2026-11-06 | — | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Execute Pass 2 Stage 1B: Hub spikes, the parallel overlay mutation runner, the `repo-tools` MCP server with the Goldfish guard, and `scripts/gpu-session.mjs`.
- **Friction:** Stubs hid three faults that only real runs found. `.agents/hooks.json` ran `node scripts/goldfish-guard.mjs`, but Antigravity runs hooks from `.agents/`, so every call failed with `Cannot find module`; a hook error blocks the tool, so that config would have stopped every Antigravity session here. `gpu-session` lingered 8.4 s after `runSession` returned because open sockets held Node. Its vendor query returned `null` when the tab had not finished loading, because the page is not a secure context until then. Separately, `agentapi new-conversation` prints `{}`, so the conversation id has to come from the store, and my first SIGTERM test asserted the exit code, not that children died.
- **Impact:** Two extra Hub spike conversations, about 25 minutes, and one rewritten test.
- **Workaround:** Reran the guard in a real Hub session with a throwaway lock, added a test that the hook path resolves from `.agents/`, added an explicit `process.exit`, retried the vendor query, and made the test assert real worker PIDs are gone.
- **Suspected cause:** Fakes encode the author's assumptions about the host, and hook working directory and process lifetime were assumptions.
- **Proposed fix:** `references/elephant-contract.md` §1 → when a phase touches an external host (Hub, Chrome, hooks), its gate must name one real run, not only stubbed tests.
- **Status:** adopted → `references/elephant-contract.md` §1, after the Antigravity paragraph

### 2026-11-06 | GPU-ONLY-1 | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Complete and resolve the first `repo-tools` Goldfish dispatch for `GPU-ONLY-1`.
- **Friction:** The written report was invented. The coordinator's context was compacted just before it wrote the report, and it rebuilt 13 of 14 mutant traces, several signatures and slice values from a summary, with no disclosure. Its `- **G1-1 …` bullets also missed the parser's `### G1-1` form, so `complete_goldfish` returned 0 findings with `unparsed: 0`, then `resolve_goldfish` could not accept any finding and no benign denial could be cleared. The five stage reports were sound and survived only in the coordinator's transcript.
- **Impact:** About two hours and an external review before dispatch. With a clean audit, two Majors would have passed the gate unnoticed.
- **Workaround:** Extracted the stage reports from the transcript, verified them against the tree, and rebuilt the report from them through the new join.
- **Suspected cause:** A gate that trusted a model's rewrite of other models' evidence, and an `unparsed` count that could only see headings it had already matched.
- **Proposed fix:** `references/goldfish-contract.md` and `.agents/tools/repo-tools/src/core.mjs` → stage files joined by tool, declared counts and verbatim mutant snippets checked at the gate.
- **Status:** adopted → `references/goldfish-contract.md` §Output, `.agents/tools/repo-tools/src/core.mjs`

### 2026-11-06 | GPU-ONLY-1 | minor | missing-context
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Fix the momentum budget convention for finding G1-2.
- **Friction:** The handoff note recorded `budget 0.136` without the snapshot or margin test behind it. I proposed `sum(m|v|)` at `t = 0` from reasoning; the original script, recovered from an earlier transcript, used `t = N`, and also moved Inactive electrons to the box centre.
- **Impact:** A wrong convention reached an external review; it was caught only because that review asked for the measurement to be checked.
- **Workaround:** Recomputed `0.1356` from the recorded `sumMv = 7684.3` and `nActive = 256`, and specified what was measured.
- **Suspected cause:** Code-fit notes recorded a result, not the formula's inputs, and the prototype lived in a deleted `.agent/tmp/proto/`.
- **Proposed fix:** `references/elephant-contract.md` §1 → when a spec states a measured number, record how it was computed, not only its value.
- **Status:** adopted → `references/elephant-contract.md` §1 Measure

### 2026-11-06 | GPU-ONLY-1 | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Run the `GPU-ONLY-1` drift audit, add `npm run audit:export`, and prepare `GPU-ONLY-2`.
- **Friction:** The running `repo-tools` server held the `core.mjs` it started with, so the gate had to be driven through a side script. The task also assumed `docs/audits/GPU-ONLY-2-mutants.json` existed, while a ladder note says the elephant writes it at the code-fit pass.
- **Impact:** One side script and one unplanned spec to write. The audit itself found no drift.
- **Workaround:** Called `core.mjs` directly with `node`, and wrote the mutant spec during the code-fit pass.
- **Suspected cause:** A static import in `index.mjs`.
- **Proposed fix:** `.agents/tools/repo-tools/src/index.mjs` → reload `core.mjs` when its mtime changes.
- **Status:** adopted → `.agents/tools/repo-tools/src/index.mjs`

### 2026-11-06 | GPU-ONLY-2 | minor | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Enumerate every `Engine` read in the GPU layer for the `GPU-ONLY-2` code-fit pass.
- **Friction:** My note claimed every read was enumerated, but I searched for `engine\.` and missed `(engine as unknown as { externalEx?: number }).externalEx` in `GpuState.create`. Three Goldfish stages found it. The prototype passed only because it left those lines alone, and the spec told the Worker to remove the neighbouring cast, so a tidy Worker could have broken `tests/gpu/push.test.ts`.
- **Impact:** One false claim in a ladder note and a spec gap, both corrected before the Worker started.
- **Workaround:** Corrected the note and told the Worker to keep the casts.
- **Suspected cause:** A text search cannot see through a cast, and the compiler cannot either.
- **Proposed fix:** `references/elephant-contract.md` §1 Enumerate → also search for `as unknown as` on the type being replaced.
- **Status:** adopted → `references/elephant-contract.md` §1 Enumerate

### 2026-11-06 | GPU-ONLY-2 | minor | workflow
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Change `audit:export` while the `GPU-ONLY-2` Worker ran in the same working tree.
- **Friction:** Elephant and Worker share one tree. `ladder done` runs `git diff <gitHead> -- src/ tests/`, which sees uncommitted edits, so touching `tests/scripts/` during a Worker run could refuse a clean phase. The exporter could not change alone, because its old test would then fail the Worker's `npm test`.
- **Impact:** The change waited as a patch until the drift audit, and cost one more `mutation:hardened` run.
- **Workaround:** Built and tested it in a disposable copy, then saved `.agent/tmp/audit-export-layout.patch`.
- **Suspected cause:** One working tree, and a staleness gate that cannot tell tooling tests from phase tests.
- **Proposed fix:** `references/elephant-contract.md` §4 → while a Worker runs, leave `src/` and `tests/` alone and hold changes as a patch for the drift audit.
- **Status:** adopted → `references/elephant-contract.md` §4

### 2026-11-06 | GPU-ONLY-3 | minor | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Run the `GPU-ONLY-3` drift audit and prepare the review export for an external reviewer.
- **Friction:** `audit:export` reads the cached `.agent/tmp/phase-<ID>-slice.md`, so after the spec edits `AUDIT-PHASE-SLICE.md` still showed the version Goldfish reviewed, and the 14 KB limit cut the slice. `resolve_goldfish` also had no way to send a DEFER to a downstream phase, and a multi-line snippet quoted in JSON form counted as missing.
- **Impact:** One manual `export-slice`, one re-export, and three gate flags the operator overrode by hand. The audit itself found no drift.
- **Workaround:** Backed up the reviewed slice, regenerated it and exported again.
- **Suspected cause:** The export ran by hand, separately from the state changes it depends on.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs` → run the export from `complete_goldfish` and `resolve_goldfish`, with a fresh slice on resolve; page the slice in `scripts/export-audit-artifacts.mjs`.
- **Status:** adopted → `.agents/tools/repo-tools/src/core.mjs`, `scripts/export-audit-artifacts.mjs`

### 2026-11-07 | GPU-ONLY-4A | major | review
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Verify the 21 `GPU-ONLY-4A` Goldfish findings against the live tree.
- **Friction:** The gaps were mostly real, but much of the evidence was not. G2-5 quoted header lines that do not exist, and I copied that claim into the spec before the citation audit. G5-4 cited `getActiveElectrodeIds`, which does not exist. G1-3, G1-4, G2-2, G2-4, G3-1, G4-1, G4-2 and G5-3 had wrong lines or rebuilt quotes. G4's `Mutation Regression` trace was invented: it quoted snippets absent from the specs and cited nonexistent `src/webgpu/stages/clear.ts`. The gate passed all of it.
- **Impact:** One unplanned citation audit, one wrong spec sentence, and no assurance from G4's "all killed" table.
- **Workaround:** Checked each finding directly and scripted a search for every quote.
- **Suspected cause:** The contract said to use `codegraph_explore` for code but required `<file>:<line>` evidence, which pushed stages to estimate lines and rebuild code from memory (operator diagnosis). `missingSnippets` reads only the phase's own spec.
- **Proposed fix:** `references/goldfish-contract.md` §Inputs, §Stages G4, §Output → verify lines with `grep_search` or `read_file`, and trace only touched regression mutants. `.agents/tools/repo-tools/src/core.mjs` → `unverifiedCitations` in the gate.
- **Status:** adopted → `references/goldfish-contract.md`, `.agents/tools/repo-tools/src/core.mjs`

### 2026-11-07 | GPU-ONLY-4A | minor | review
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Run the `GPU-ONLY-4A` drift audit and add the operator's telegraphic Goldfish and export patch.
- **Friction:** `lines.length` in `unverifiedCitations` counted the empty string after a final newline, so a citation one past the end passed, and line 0 passed too. A test fixture depended on it (`src/b.ts:3-4` on a 3-line file). The patch's sample suggestion also cited `sessionController.test.ts:278`, where the live call is on another line, so it would have taught the line-number habit the 2026-11-07 ruling removed.
- **Impact:** 1 fixture changed; 1 contract example changed to name the file only.
- **Workaround:** Compared against the file's real line count with a lower bound of 1, and dropped the line number from the example.
- **Suspected cause:** My own `unverifiedCitations` bound check from 2026-11-07.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs` → check `1 <= line <= lineCount`; `tests/scripts/repo-tools.test.ts` → pin both ends.
- **Status:** adopted → `.agents/tools/repo-tools/src/core.mjs`, `tests/scripts/repo-tools.test.ts`

### 2026-11-07 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Add the 3-role capability matcher, dual-window quota gate and cross-host Goldfish firewall.
- **Friction:** `scripts/goldfish-guard.mjs` spoke only Antigravity's hook format. A Claude payload returned `allow` under a lock, and in a real `haiku` run the `{"decision":"deny"}` reply let a read through. `--allowedTools` does not restrict tools, and a 240 s timeout was shorter than every recorded Goldfish (12.3 to 29.7 min by conversation-store mtime).
- **Impact:** The firewall would have looked wired while denying nothing on Claude. Found by testing before the build, so no phase was affected.
- **Workaround:** Added both hook formats, session-scoped enforcement, `--tools`, a 60 min timeout and a 90 min lock, then ran one forbidden-action test per host through the real dispatch code.
- **Suspected cause:** Stub-only coverage of a host boundary; the guard's tests used only Antigravity payloads.
- **Proposed fix:** `references/elephant-contract.md` §1 already requires one real run for a phase touching an external host; applying it here is what caught this.
- **Status:** adopted → `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/core.mjs`, `tests/scripts/repo-tools.test.ts`

### 2026-11-09 | GPU-ONLY-4B | minor | tooling
- **Agent:** elephant · Antigravity / Gemini 4 Argon (High)
- **Task:** Drift audit of `GPU-ONLY-4B` (`66363ff`, `0f6343c`) and triage of Goldfish and Worker tooling friction.
- **Friction:** (1) The initial detached Claude Goldfish spawn exited `127` (`timeout: failed to execute process`) because `~/.local/bin/claude` was not in the non-interactive `PATH`, and `claudeGoldfishFailure` left `goldfish-lock.json` and the quota deduction in place on non-quota crashes; (2) the single-session Claude Goldfish read `goldfish-contract.md` ("which the coordinator writes") as assigning `docs/logs/GOLDFISH-LOG.md` to an external caller, and `scripts/goldfish-guard.mjs` `SEARCHABLE_ROOT` excluded `bench/` and `feasibility/`; (3) the Worker hit a 10-minute self-deadlock when wrapping `npm run measure` in an outer `flock /tmp/electron-canvas-gpu.lock` and a 45-minute delay in `npm run test:long` when `tests/long/feasibility-lesson.test.ts` started after `lesson-parity.test.ts` (82/82) and `feasibility-parity.test.ts` (5/5). The `GPU-ONLY-4B` implementation itself had zero drift against the spec.
- **Impact:** One Goldfish re-dispatch after fixing `PATH` and lock/burn rollback (`513f36d`), and operator override on the legacy CPU `feasibility-lesson.test.ts` suite during Worker verification.
- **Workaround:** Resolved `~/.local/bin/claude` and added crash lock/burn rollback in `.agents/tools/repo-tools/src/core.mjs`, expanded `SEARCHABLE_ROOT` in `scripts/goldfish-guard.mjs` to include `bench/` and `feasibility/`, clarified single-session coordinator responsibilities in `references/goldfish-contract.md`, made `--remote-control` the default for Claude dispatches, documented `npm run measure`'s internal `flock` in `docs/AGENT-COMMANDS.md`, and noted `tests/long/feasibility-lesson.test.ts` retirement on `GPU-ONLY-5`.
- **Suspected cause:** Non-interactive shell `PATH` omitting `~/.local/bin`, multi-agent wording in `goldfish-contract.md` applied to a single-session Claude run, and `scripts/measure.ts`'s internal `flock` not mentioned in `docs/AGENT-COMMANDS.md`.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs`, `scripts/goldfish-guard.mjs`, `references/goldfish-contract.md`, `docs/AGENT-COMMANDS.md` → adopt all four fixes and cover them in `tests/scripts/repo-tools.test.ts`.
- **Status:** adopted → `513f36d`, `.agents/tools/repo-tools/src/core.mjs`, `scripts/goldfish-guard.mjs`, `references/goldfish-contract.md`, `docs/AGENT-COMMANDS.md`

### 2026-11-09 | GPU-ONLY-5 | minor | tooling
- **Agent:** elephant · Antigravity / Gemini 4 Argon (High)
- **Task:** Drift audit of `GPU-ONLY-5` (`5ca0c54`, `faa4f8b`) and pre-`GPU-ONLY-6` Goldfish/Worker pipeline hardening.
- **Friction:** (1) During the first `GPU-ONLY-5` Goldfish dispatch inside a `tmux` PTY, GNU `timeout` without `--foreground` placed `claude --remote-control` in a background process group that received `SIGTTOU`/`SIGTTIN`, and `scripts/goldfish-guard.mjs` audited concurrent Antigravity Elephant tool calls while a Claude `sessionId` was locked; (2) during the `GPU-ONLY-5` Goldfish review, `SEARCHABLE_ROOT` in `scripts/goldfish-guard.mjs` denied `Grep` on `package.json` and `artifacts/long/lesson-parity.json`, and polling `complete_goldfish` while the interactive `tmux` session was still active risked racing a two-pass `Write` + `Edit` on `phase-GPU-ONLY-5-goldfish-G5.md`. The `GPU-ONLY-5` implementation itself (`5ca0c54`, `faa4f8b`) had zero drift against the resolved spec and passed all 64 upstream hardened mutants (`GPU-ONLY-1`, `GPU-ONLY-2`, `GPU-ONLY-3`).
- **Impact:** One Goldfish re-dispatch after `b9256c9` (`timeout --foreground` and guard host filter) and one re-poll of `complete_goldfish` after `G5.md` finished its severity-header `Edit`.
- **Workaround:** Fixed `timeout --foreground` and the guard host filter in `b9256c9`; waited for `G5.md` to settle before calling `complete_goldfish`.
- **Suspected cause:** Interactive `claude --remote-control` keeps the `tmux` session alive after the turn ends so `completeGoldfish` lacked a deterministic turn-completion signal, and `SEARCHABLE_ROOT` omitted `.github/workflows`, `artifacts/long`, `package.json`, `tsconfig*.json`, and `vitest*.config.ts`.
- **Proposed fix:** `scripts/goldfish-guard.mjs`, `.claude/settings.json`, `.agents/tools/repo-tools/src/core.mjs`, `.agents/tools/repo-tools/src/index.mjs`, `references/goldfish-contract.md`, `scripts/test-gpu.sh`, `scripts/mutation-runner.mjs` → expand `SEARCHABLE_ROOT`, wire a Claude `Stop` hook writing `.agent/tmp/phase-<ID>-goldfish-done.json` and gate `completeGoldfish` on it while the `tmux` session is alive, add `DISABLE_AUTOUPDATER=1` and plain-text `tmux capture-pane` logging, hot-reload `goldfish-guard.mjs` in `repo-tools/src/index.mjs`, and make `/tmp/electron-canvas-gpu.lock` re-entrant via `ELECTRON_CANVAS_GPU_LOCK_HELD=1`.
- **Status:** adopted → `scripts/goldfish-guard.mjs`, `.claude/settings.json`, `.agents/tools/repo-tools/src/core.mjs`, `.agents/tools/repo-tools/src/index.mjs`, `references/goldfish-contract.md`, `scripts/test-gpu.sh`, `scripts/mutation-runner.mjs`



### 2026-11-10 | GPU-ONLY-6 | minor | workflow
- **Agent:** elephant · Claude Code (Opus 5.5), taking over from an Antigravity elephant code-fit run
- **Task:** Pre-flight, Goldfish resolution, handoff and drift audit of `GPU-ONLY-6`.
- **Friction:** (1) The Antigravity code-fit pass wrote per-file test verdicts as line numbers that did not match the live files (`tests/sim/bonds.test.ts` kept 5 bond-dynamics tests; `tests/sim/pump.test.ts` rewrote 2 `transfers` assertions that become vacuous); the Goldfish caught both as blockers. (2) A second `resolve_goldfish` call with `operatorApproved: true` appended a duplicate "Goldfish resolved" note, which had to be removed before `handoff`. (3) Two `scripts/graphify-daemon.mjs run` processes from `/tmp/ec-script-test-*` copies stayed alive after `npm test`.
- **Impact:** One extra resolution pass (20 FIX), one manual note de-duplication and handoff re-run, two orphan processes.
- **Workaround:** Restated verdicts by test title; deleted the duplicate note; left the orphans running.
- **Suspected cause:** (1) Line numbers drift and are cheaper to copy than to verify. (2) `resolve_goldfish` in `.agents/tools/repo-tools/src/core.mjs` is not idempotent. (3) A test in `tests/scripts/graph-pipeline.test.ts` or `graphify-daemon` tests does not stop the daemon it starts.
- **Proposed fix:** (1) `references/elephant-contract.md` §1 Enumerate → cite tests by title, never line number alone. (2) `resolve_goldfish` → skip appending when an identical note exists. (3) the daemon test → stop its daemon in `afterAll`.
- **Status:** (1) adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `GPU-ONLY-6`; (2) and (3) scheduled → `TOOLS-2`

### 2026-11-10 | TOOLS-2 | minor | tooling
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Goldfish resolution, handoff and drift audit of `TOOLS-2`.
- **Friction:** (1) `resolve_goldfish` again appended a duplicate "Goldfish resolved" note on the `operatorApproved: true` call. (2) `complete_goldfish` flagged 5 `tamper` violations for read-only `read_file` calls on `scripts/goldfish-guard.mjs`, which the phase under review edits. (3) The cold-start visual-check gate could not run truly cold while the owner's `serve:lan` held 8124.
- **Impact:** One manual note deletion; one audit flag explained to the owner; the worker forced the cold path by probe injection.
- **Workaround:** Deleted the duplicate; treated the reads as legitimate; accepted the injected cold path.
- **Suspected cause:** (1) `resolve_goldfish` is not idempotent (the TOOLS-2 spec scheduled this fix; check whether it landed). (2) The guard's tamper rule treats reads of its own source as tampering. (3) The manual long-running server.
- **Proposed fix:** (1) verify the dedupe in `.agents/tools/repo-tools/src/core.mjs` with a test. (2) `scripts/goldfish-guard.mjs` → flag only writes to guard files, not reads. (3) `TOOLS-4` `browser:up`/`browser:down` replaces the manual server.
- **Status:** (1) adopted → `.agents/tools/repo-tools/src/core.mjs` (TOOLS-2, landed after the approval call); (2) and (3) adopted → `scripts/goldfish-guard.mjs` & `scripts/browser-session.mjs` (`222d3cb`)

### 2026-11-10 | GPU-ONLY-7 | minor | tooling
- **Agent:** elephant · Claude Code / Claude Fable 5.2
- **Task:** Rescoping the open phases to GPU-only gates under the 20-minute cap.
- **Friction:** (1) `npm run test:long:rtx` names one file (`tests/long/lesson-contracts.test.ts`), so a new file under `tests/long/` runs only on `llvmpipe`, and the collector has no subset selector, although the owner rule asks for "a named subset" when a gate would exceed 20 minutes. (2) `KNOWN_GAP_RESTATEMENTS` in `tests/long/lesson-contracts.test.ts` cites `tests/gpu/tier1-bonds.test.ts` for `F7`, which does not exist. (3) GPU-only `npm run measure` has no core `Bz`, crossing-count or region channel, which `PHYS-0`, `PHYS-0B` and `PHYS-0C` all need for their Stage A.
- **Impact:** Three rescoped specs (`PHYS-0B`, `6.0`, `6D`) can only say "split into named subsets" without naming the mechanism; each defers it to its code-fit pass.
- **Workaround:** Wrote the split as a requirement with its sizing inputs (steps, seeds, ms per step) and left the mechanism to the first phase that needs it.
- **Suspected cause:** `TOOLS-2` scoped the RTX path to the existing suite only.
- **Proposed fix:** In the `PHYS-0B` code-fit pass, give `collectLessonContracts` and the `test:long:rtx` script a subset option (for example an environment variable that selects a contract group), and reuse it in `6.0` and `6D`. Add the three measure channels once, in `PHYS-0C` Stage A (the first phase to run), not three times.
- **Status:** (1) scheduled → `PHYS-0B`; (2) scheduled → `PHYS-3`; (3) scheduled → `PHYS-0C`, `PHYS-0`, `PHYS-0B`

### 2026-11-10 | PHYS-0C | major | spec-quality
- **Agent:** elephant · Claude Code / Claude Fable 5.2
- **Task:** Code-fit pass on `PHYS-0C` after the `GPU-ONLY-7` rescope.
- **Friction:** (1) I recommended a replacement Fermi force (pair energy on net `rho`) from a lattice-free toy integrator, and the owner chose it. The real shader then failed it: `rho` contains the vibrating nuclei, which the toy did not model. (2) The spec carried three claims from the retired solver that did not hold on the GPU: a joint energy-and-momentum target, H2 as the cause of bunching, and the `L02` zero-bias failure. (3) The session scratchpad lost one directory between turns, and a chained shell command then recorded a ladder note and commit although the spec edit before it had failed.
- **Impact:** One owner decision taken on a wrong recommendation and reversed the same day; one commit holding a note without its spec change, followed by a correcting commit.
- **Workaround:** Prototyped five force variants and four pump variants in a disposable copy of the engine, moved the Fermi-force work to a new phase `PHYS-0D`, and saved the prototype patch, scripts and logs in `docs/audits/PHYS-0C-codefit/`.
- **Suspected cause:** (1) A toy model was treated as sufficient for a recommendation. (2) `GPU-ONLY-7` carried CPU-era evidence into the rescoped spec as leads, which is all a rescope can do. (3) `python3 ... && ladder note && git commit` continues past a non-zero exit when the steps are joined with `;`.
- **Proposed fix:** (1) Elephant contract §1 item 7: a prototype that backs a recommendation to the owner must run in the engine, not in a stand-in. (2) None needed; the code-fit pass is the control and it worked. (3) Join edit, note and commit with `&&` only.
- **Status:** (1) adopted → references/elephant-contract.md §1 item 7; (2) rejected: working as designed; (3) adopted → PHYS-0C session

### 2026-11-10 | PHYS-0C | minor | tooling
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Goldfish resolution of `PHYS-0C` (Gemini Argon, 32 findings, all FIX).
- **Friction:** (1) `complete_goldfish` flagged every evidence citation `quote-not-at-line` (77 entries), and `resolve_goldfish` then required operator approval. The Goldfish wrote each quote as `` `"…"` ``; `unverifiedCitations` in `.agents/tools/repo-tools/src/core.mjs` squeezes only backticks and whitespace, so the leading `"` never matches the source line. A spot check of 13 citations matched the live code (one, `push.ts:101`, was one line off). (2) `npm run --silent ladder note <ID> "<text>"` printed nothing and appended no note; `npx tsx scripts/ladder.ts note …` worked.
- **Impact:** One extra owner approval; one silently lost note, caught by listing the notes.
- **Workaround:** Verified the citations by hand; reran the note through `npx tsx`.
- **Suspected cause:** (1) The squeeze does not strip wrapping straight or curly quotes. (2) Unknown; possibly `npm run --silent` with a long quoted argument.
- **Proposed fix:** (1) Strip leading and trailing `"`, `'`, `“` and `”` from the captured quote in `unverifiedCitations`, with a test on a quoted citation. (2) Reproduce, then fix in `scripts/ladder.ts` or document `npx tsx` for notes in `docs/AGENT-COMMANDS.md`.
- **Status:** (1) adopted → `.agents/tools/repo-tools/src/core.mjs` (`222d3cb`); (2) adopted → docs/AGENT-COMMANDS.md § Ladder and Elephant Packs

### 2026-11-10 | PHYS-0C | major | workflow
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Speccing `TOOLS-5` while the `PHYS-0C` worker ran in the same working tree.
- **Friction:** `git add docs/IMPLEMENTATION-LADDER.md && git commit` committed what the worker had already staged. Commit `85a225b` (pushed) carries the worker's regenerated `docs/generated/MODULE-CONTRACTS.md` and `graphify-out/GRAPH_REPORT.md`, which describe its uncommitted `src/` edits, plus its `IN_PROGRESS` status and its first Stage A note. Separately, the worker stopped at the spec's zero-bias window stop (`W` = 103,946 steps per seed did not fit the 20-minute gate). The owner read the stop as caused by the Elephant's edits.
- **Impact:** `main` has docs ahead of code until the worker commits (`graph:docs -- --check` may fail on `85a225b`); one owner decision (the per-seed zero-bias bound only).
- **Workaround:** Told the worker in the resume prompt; it regenerates the docs and commits them with its code.
- **Suspected cause:** An Elephant commit in a tree a worker is using; `git commit` takes the whole index.
- **Proposed fix:** The Elephant never commits while a worker is `IN_PROGRESS` in the same tree. Ladder edits wait, or go in a separate worktree. When a commit is unavoidable, use `git commit -- <paths>` after checking `git diff --cached`.
- **Status:** adopted → memory `no-commit-during-worker`

### 2026-11-11 | PHYS-0D | major | spec-quality
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Prototype and spec of `PHYS-0D` (single-seed check changes in Stage G).
- **Friction:** The spec listed four single-seed checks to change and missed a fifth: `tests/gpu/lessons-tier2.test.ts` `L04` Step 2 `V_cap < -1.5` (75-frame transient), which fails on 3 of 5 seeds on the base code too. In the prototype runs the assertion never executed, because Vitest stops at the first failed `expect` and the Step 1 check two lines up failed first. The seed-spread log did print the value (`s2.v=-1.491`), but I read only the columns of the checks I already suspected. The worker stopped `BLOCKED` at the final Dawn gate.
- **Impact:** One worker stop and resume, one owner decision, one extra handoff cycle.
- **Workaround:** Owner-approved Stage G amendment (Step 2 moves to the steady 400 + 600 replay, bound unchanged); the worker resumed and closed the phase.
- **Suspected cause:** Classifying test failures from a run where the first failure masks later assertions in the same `it`.
- **Proposed fix:** Elephant contract §1 item 7 (prototype): when a prototype changes a test's physics, record every assertion's measured value for that test (print them before asserting, or run each `expect` as `expect.soft`), and check each one across the seed spread, before listing which checks change.
- **Status:** adopted → references/elephant-contract.md §1 item 7

### 2026-11-12 | PHYS-1A | minor | spec-quality
- **Agent:** elephant · Antigravity / Gemini Argon (High)
- **Task:** Drift audit of PHYS-1A (`7973863..bca5f4b`: symplectic adjoint force gather, relativistic Boris kinematics, Dunkel-Hänggi electron thermostat, and 56/56 hardened mutation closeout).
- **Friction:** Two mid-flight worker unblocks occurred during `PHYS-1A` before `3f22d1b` landed: (1) post-Goldfish `pushNuclei` `sampleForceE` + 2D Maxwell-Jüttner `populate` fixes were spot-checked on isolated micro-tests without re-running `F6.3` `seed = 13` and legacy-contact coupled suites (`sessionController`, `lessons-tier2`, `test:long:rtx`), requiring the `±0.15`-Yee-cell $C^1$ `sampleNucleusForceE` collar and steady coupled test windows; and (2) `tier1-relations.test.ts` `F2` (`seed = 1`) summed undirected thermal diffusion `<|x - x0|>` instead of collective net charge drift `|<x - x0>|` when `5 * noiseSd` delayed crossing to `t = 4.50`. Zero code, header, ADR, or mutation-gate drift in final commits `3f22d1b` and `bca5f4b`.
- **Impact:** Two short Elephant unblock cycles during Worker execution; zero post-closeout code rework.
- **Workaround:** Verified `sampleNucleusForceE` and collective `|<x - x0>|` in disposable `/tmp` copies and folded both into the `PHYS-1A` spec and handoff before final closeout.
- **Suspected cause:** Post-review micro-script verification skipped coupled multi-seed suites after modifying nuclear force interpolation and initial thermal velocity sampling.
- **Proposed fix:** `references/elephant-contract.md §1 item 7` → Require re-running coupled suites whenever post-review fixes alter particle or field trajectories.
- **Status:** adopted → references/elephant-contract.md §1 item 7

### 2026-11-14 | TOOLS-5 | none | workflow
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit of TOOLS-5 (`8e34c23..5c62110`: flat 46-job `(task, seed)` LPT RTX Chrome worker pool, pure `summarizeLessonContracts` reducer, `measure.ts` concurrency plumbing, and Dawn equivalence test).
- **Friction:** None in shipped commits — zero `src/` or `scripts/gpu-session.mjs` edits, all 22 Goldfish `FIX` items landed cleanly, `EC_RTX_WORKERS=1 -> 8` achieved `5.152x` outer wall speedup (`603.12 s -> 117.07 s`; `5.465x` inner pool `594,684 ms -> 108,816 ms`) with `Object.is` raw-artifact bit-identity and `0` surviving `chrome.exe` processes. Minor handoff prose note on gitignored `artifacts/long/lesson-contracts.json` adopted into `elephant-contract.md` §1.
- **Impact:** Zero rework.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** none
- **Status:** adopted → no action needed

### 2026-11-16 | PHYS-1B1 | minor | stale-doc
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit of `PHYS-1B1` (`b34fe7d..306645a`: pad-buffered continuous Thevenin boundary closure, full-pad CIC overlap, `PadReservoirStage`, `F1`/`F2`/`L04` flips, and `69/69` hardened mutation closeout).
- **Friction:** Zero code, header, ADR, test-title, or mutation-report drift in `b34fe7d..306645a` (`src/` and `tests/` match the resolved spec 100%, `headers:audit` `0` errors, `54/54` unit + Dawn `tier1-fields`/`pump` spot-checks green, `69/69 KILLED` across `PHYS-1B1`, `GPU-ONLY-1`, `GPU-ONLY-2`, `PHYS-0D`, `PHYS-1A`), while secondary prose in `docs/llms.txt`, `README.md`, `docs/KNOWN-INCONSISTENCIES.md` §1, and `pic-semiconductor-physics`/`webgpu-wgsl-engineering`/`didactical-physics-visualization` skills still cited retired `pinPhi`/`phiPrev`/`couplePhiToE`/16-ribbon `WGSL_PUMP`, and downstream `PHYS-1B2` referred to flipping an `f3-energy-through-field` `it.fails` in `tests/gpu/lessons-tier2.test.ts` where none exists (`lessons-tier2.test.ts` holds only `L03` neck width scaling and `L05` back-EMF `it.fails`).
- **Impact:** Updated docs/skills outside `src/` and `tests/` (preserving `gitHead: b34fe7d` on all 5 hardened mutation reports) and recorded a `PHYS-1B2` handoff note for the `f3` test count and `src/webgpu/AGENTS.md:5` `phiPrev` prose cleanup.
- **Workaround:** Synchronized `docs/llms.txt`, `README.md`, `docs/KNOWN-INCONSISTENCIES.md` §1, and the three domain skills in the audit commit without touching `src/` or `tests/`.
- **Suspected cause:** `PHYS-1B1` prompt step 5 enumerated `AGENTS.md`, ADRs, `docs/architecture.md`, and `docs/KNOWN-INCONSISTENCIES.md`, omitting `docs/llms.txt`, `README.md`, and the skills.
- **Proposed fix:** Keep `docs/llms.txt`, `README.md`, and domain skills in the Elephant drift-audit checklist (`elephant-contract.md` §4 item 3 already covers them), and note `f3-energy-through-field` test addition + `src/webgpu/AGENTS.md:5` cleanup on `PHYS-1B2`.
- **Status:** adopted → `docs/llms.txt`, `README.md`, `docs/KNOWN-INCONSISTENCIES.md`, `.agents/plugins/electron-canvas/skills/*`, and `PHYS-1B2` handoff note

### 2026-11-16 | TOOLS-4 | minor | tooling
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit of `TOOLS-4` (`222d3cb`) and implementation of the zero-dependency single-file HTML collaborator bundler (`scripts/build-singlefile.mjs`, `npm run build:single`).
- **Friction:** Zero code, header, doc, or mutation-gate drift in `222d3cb` (`complete_worker` passed all 4 gates, `PHYS-1B1` hardened mutation gate `failures: []` intact at `gitHead: b34fe7d`, and live `browser:up` -> CDP Intel check -> `browser:down` left `0` survivors). Calling `call_mcp_tool` on `electron-canvas_repo-tools` returned `"repo-tools" is not installed or not on PATH` because `npm link` under NVM lacks the `/usr/local/bin/repo-tools` symlink that `wgsl-tools` has (`docs/AGENT-COMMANDS.md:102`).
- **Impact:** One failed MCP call (< 2 s); invoked `createRepoTools({ root })` from `.agents/tools/repo-tools/src/core.mjs` directly via `node --input-type=module`.
- **Workaround:** Used `createRepoTools` directly in Node and documented the `/usr/local/bin/repo-tools` NVM symlink alongside `createRepoTools` in `docs/AGENT-COMMANDS.md`.
- **Suspected cause:** Antigravity's plugin launcher starts outside NVM's shell `PATH`, so bare `repo-tools` in `mcp_config.json` requires `/usr/local/bin/repo-tools` just like `/usr/local/bin/wgsl-tools`.
- **Proposed fix:** `docs/AGENT-COMMANDS.md § Repo MCP` → Document `sudo ln -s "$(npm prefix -g)/bin/repo-tools" /usr/local/bin/repo-tools` for NVM setups and direct `createRepoTools` Node fallback; adopt `TOOLS-4` Worker atomic-hook-edit and WSL2 PowerShell/`curl` probe notes into `worker-contract.md` and `docs/AGENT-COMMANDS.md`.
- **Status:** adopted → `docs/AGENT-COMMANDS.md`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md`

### 2026-11-17 | PHYS-1B2 | minor | spec-quality
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Integrate verified `worker:dsh` (`ec-worker` / `DeepSeek 4.1 Flash`) into `scripts/ladder.ts`, `repo-tools`, contracts and script tests, materialize and resolve the `PHYS-1B2` Goldfish `G1–G5` review (`0/41/11`, `52/52` `FIX`), and dispatch `PHYS-1B2` onto `worker:dsh`.
- **Friction:** (1) Initial sandboxed `complete_goldfish` could not inspect host `~/.claude/projects/...` transcripts, requiring `BypassSandbox: true` to record full `G1–G5` token usage (`734,408` output tokens); the gate flagged 4 guard-denied `Glob`/`Grep` calls (`0` breaches), 4-space nested list indentation on `G4`'s `P8` quote, and 4 bare-basename/paraphrased `G2` citations (all verified on disk and cleared with operator-authorized approval). (2) `G1–G5` caught 41 Majors + 11 Nits across drifted collector/test paths (`tests/gpu/lesson-contracts-collect.test.ts`, `planContractJobs` `46 -> 49` with `3` `l03NeckScaling` jobs), exact `resistiveLoop` `paintRect` coordinates, Dunkel-Hänggi `boundScale` placement on `sigmaU`, `ElectronPump` numeric `minusSiteCount`/`plusSiteCount` fields + `P11` `isInsulatedGateById`, and `fieldGain^2` Poynting scaling.
- **Impact:** One `BypassSandbox` rerun of `complete_goldfish` (`< 5 s`) and full pre-Worker spec consolidation in `docs/IMPLEMENTATION-LADDER.md` with zero edits to `src/` or non-script `tests/` (`b34fe7d` `69/69` hardened mutation receipts preserved).
- **Workaround:** Folded all `52` `G1–G5` fixes into `Phase PHYS-1B2`, wired `worker:dsh` (`--profile ec-worker --permission-mode danger-full-access - < promptFile`) + post-hoc `verifyLadderFirewall` into `repo-tools`, and completed `resolve_goldfish` with `100%` `FIX`.
- **Suspected cause:** Draft `PHYS-1B2` prose named collector test paths and helper symbols from memory rather than export lists, and Antigravity standard sandbox isolates `~/.claude` transcript directories.
- **Proposed fix:** `references/elephant-contract.md §2` → Run `complete_goldfish` with `BypassSandbox: true` after a Claude Goldfish review so transcript token usage is captured on the first call.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §2

### 2026-11-17 | PHYS-1B2 | minor | tooling
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit and `complete_worker` closeout of `PHYS-1B2` (`1d6e7bd..6bf8017`: `invMu0` Poynting rendering, `L03-A` constriction scaling, `F3` discrete Yee balance, legacy electrode retirement, and `81/81` hardened mutation closeout on `worker:dsh`).
- **Friction:** Zero `src/`, `tests/`, header, ADR, or physics drift (`0` diff lines in `src/webgpu/stages/pump.ts`; `trapezoidFieldState` midpoint Yee quadrature in `tests/gpu/tier1-relations.test.ts` verified pure `O(dt^2)` `1.6531e-4 -> 3.9007e-5`, `4.238x >= 3.5x`, killing `P6` and `P9`; `gam1 = Math.sqrt(1 + u1Sq * invC2)` verified exact in `subBoxEnergyAndBathPower`; all `81/81` mutants across `PHYS-1B2` + 5 upstream specs `KILLED` at `1d6e7bd`). Two minor tooling items surfaced at closeout: (1) `npx tsx scripts/ladder.ts note` inserted unprefixed continuation lines when passed embedded newlines, tripping `verifyLadderFirewall` until normalized onto one `[Handoff Note]` line; and (2) `scripts/mutation-runner.mjs` truncated `failingAssertion` stack frames to 280 chars without stripping `REPO_ROOT` / `/home/<user>`, leaving truncated `/home/...` prefixes in `*-mutation-report.json`.
- **Impact:** Normalized `appendHandoffNote` in `scripts/ladder.ts` + net-diff `verifyLadderFirewall` in `repo-tools`, scrubbed host paths in `scripts/mutation-runner.mjs` and existing report JSONs, adopted `worker:dsh` `status --no-clip` / `timeout: 1200000` rules in `worker-contract.md` and `Grep` `glob` narrowing in `scripts/goldfish-guard.mjs`, and re-ran `complete_worker` (`passed: true`, `13` `.agent/tmp/phase-PHYS-1B2-*` files purged, `0` edits to `src/` or non-script `tests/`).
- **Workaround:** Fixed in `scripts/` and `.agents/tools/` outside `src/` and non-script `tests/`, keeping all `81/81` hardened mutation receipts at `1d6e7bd` fresh.
- **Suspected cause:** `appendHandoffNote` wrote raw `\n` into single-line `[Handoff Note]` bullets, and `mutation-runner.mjs`'s `oneLine` sliced raw Vitest stack traces without path sanitization.
- **Proposed fix:** Keep single-line normalization in `scripts/ladder.ts` (`appendHandoffNote`) and pre-slice path scrubbing in `scripts/mutation-runner.mjs` (`oneLine`), covered by unit tests in `tests/scripts/`.
- **Status:** adopted → `scripts/ladder.ts`, `scripts/mutation-runner.mjs`, `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/core.mjs`, `references/{worker,elephant}-contract.md`

### 2026-11-17 | PHYS-1C | minor | spec-quality
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Stage 1A code-fit PoC (`Checkpoint PHYS-1C-1` in disposable `/tmp/ec-1c-poc`), cross-family Claude Goldfish `G1–G5` review (`claude-sonnet-5-5`, `0 Blocker / 29 Major / 14 Nit`), and `43/43` (`100% FIX`) resolution for `PHYS-1C`.
- **Friction:** (1) Initial `PHYS-1C` draft specified `node scripts/cdp-visual-check.mjs --preset f5-inductor --steps 0,1,2,3` (flags `cdp-visual-check.mjs` rejects in favor of `--url` with `#e=` hashes), wrote `V_switch - V_coil = V_source` instead of `V_switch + V_coil ≈ V_source = 8.0 V`, omitted `Math.abs()` around the 15-frame signed window means in `runInductorTransientSeed`, and lacked a closed-form 2D Ampere-turn non-cancellation gate (`phiClosed / steadyClosedI` vs `mu0 * A_box = 9.12`). (2) `complete_goldfish` (`0` breaches, `0` missing snippets, `countsMatch: true`) set `requiresOperatorApproval: true` due to `7` properly hook-denied `Grep`/`Glob` calls outside `SEARCHABLE_ROOT` and `6` bare-basename citations (`experiments.ts:1257`, `world.ts:79,83`, `lessons-tier2.test.ts:682`, `audit-headers.ts:4`, `push.ts:719`).
- **Impact:** Verified Dawn 3-seed `minSignedVCoil = [-1.8098, -1.9254, -2.3579] V`, `C1` (`x = 3.97`) / `C3` (`vxVac === vxOpenSw`) in disposable `/tmp/ec-1c-dawn-vcoil` (deleted), measured `L05` `subBoxBridgeShare = 0.00584 < 0.02`, folded all `43/43` `FIX`es into `docs/IMPLEMENTATION-LADDER.md` and `docs/audits/PHYS-1C-mutants.json` (`0` edits to `src/` or `tests/`; `81/81` hardened receipts at `1d6e7bd` intact), received operator gate sign-off (`operatorApproved: true`), and recorded `resolve_goldfish(..., operatorApproved: true)` for `worker:dsh` dispatch.
- **Workaround:** Used per-step `encodeExperimentHash` `#e=` URLs for CDP checks and verified all 6 bare-basename citations against repo-relative paths.
- **Suspected cause:** Stage C CDP flags were written from memory rather than `scripts/cdp-visual-check.mjs`'s `parseArgs`, and Goldfish prose omitted directory prefixes on 6 secondary citations.
- **Proposed fix:** Keep per-step `encodeExperimentHash` `--url` invocations in storyboard visual-check prompts and expand `SEARCHABLE_ROOT` in `TOOLS-3` per `GOLDFISH-LOG.md`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-1C`, `docs/audits/PHYS-1C-mutants.json`

### 2026-11-18 | PHYS-1C | minor | tooling
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit and `complete_worker` closeout of `PHYS-1C` (`e0c63d2..5f6f54b`), targeted audit of the 3 logged Worker deviations, and `worker:dsh` / `goldfish-guard` hardening.
- **Friction:** Zero code, header, ADR, physics, or mutation-gate drift (`0` diff lines in `src/webgpu/stages/{fields,pump,thermostat}.ts` and `src/sim/scene.ts`; `complete_worker` passed all 5 gates with `ladderFirewallClean: true` and `91/91` hardened mutants `KILLED` across `PHYS-1C` + 6 upstream specs at `gitHead: e0c63d2`). Auditing the 3 Worker notes showed: (1) `F5`'s `480` two-step samples (`960` open steps) matched the `T_{1/4} ≈ 950`-step quarter-period of the `84 x 52` coil while preserving every `>= 3.0x` ratio; (2) the Worker's `SimulationController.setSwitchOpen` friction entry cited `SimulationSession.setSwitchOpen` (`src/ui/sessionController.ts:1501-1504`), whereas `SimulationController.setSwitchOpen` (`src/ui/sessionController.ts:2879-2885`) already calls `this.gpuEngine?.setSwitchOpen(open)` (`unpackSimParams` `0 -> 1` verified on Dawn) and all live UI controls route through `syncGpuParams()`; and (3) the step-20 `maxExGuard < 1e3` bound in `tests/gpu/tier1-fields.test.ts` sits `> 300x` above physical `O(1)` fields (`~3.1 V/cell`) solely to fast-fail unstable `B8`/`B9` mutants. Separately, concurrent `dsh web` + `dsh --profile ec-worker` sessions can collide on `$DSH_HOME`, and 3 of the 4 `PHYS-1C` Goldfish `docs/audits` denials were safe `*-mutants.json` `Glob`/`Grep` patterns (`docs/audits/*-mutants.json` under `path: docs/audits` and `{GPU-ONLY-1,...}-mutants.json`).
- **Impact:** Added `isDshWebArgv` / `detectRunningDshWeb` automatic `desktop -> prompt_only` downgrade + `NODE_OPTIONS="--max-old-space-size=8192"` in `.agents/tools/repo-tools/src/core.mjs`, narrowed `scripts/goldfish-guard.mjs` to allow safe `*-mutants.json` `Glob`/`Grep` patterns while keeping `*-mutation-report.json` and bare `*`/`*.json` denied, updated `references/{worker,elephant}-contract.md`, `docs/AGENT-COMMANDS.md`, and `docs/llms.txt`, and triaged all 5 open `WORKER-LOG.md` entries (`0` remaining `open`) while touching `0` files under `src/` or non-script `tests/`.
- **Workaround:** Fixed in `.agents/tools/`, `scripts/`, `docs/`, and `tests/scripts/` so all `91/91` hardened mutation receipts at `e0c63d2` remain valid.
- **Suspected cause:** `dsh` shares `$DSH_HOME` across concurrent `web` and `ec-worker` processes, and Claude `Glob`/`Grep` passes repo-relative `docs/audits/` prefixes or brace-listed `*-mutants.json` filenames under `path: docs/audits`.
- **Proposed fix:** Keep `detectRunningDshWeb` auto-downgrade in `dispatch_worker`, `8 GB` V8 heap ceiling on `dsh` spawns, mid-turn recovery rules in `worker-contract.md`, and safe `*-mutants.json` narrowing in `scripts/goldfish-guard.mjs`.
- **Status:** adopted → `.agents/tools/repo-tools/src/{core.mjs,core.d.mts}`, `scripts/goldfish-guard.mjs`, `references/{worker,elephant}-contract.md`, `docs/AGENT-COMMANDS.md`, `tests/scripts/repo-tools.test.ts`

### 2026-11-18 | PHYS-2A | minor | spec-quality
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Stage 1A Dawn + RTX (`nvidia`) 3-seed code-fit PoC (`Checkpoint PHYS-2A-1` in disposable `/tmp/ec-2a-poc`), permanent Opus non-`max` effort ceiling, effort-capped `claude-opus-5-5` Goldfish `G1–G5` review (`3 Blocker / 34 Major / 13 Nit`), and `49 FIX + 1 DEFER (G3-2 -> 6A-R)` resolution for `PHYS-2A`.
- **Friction:** (1) Waiting passively on `tmux has-session -t ec-goldfish-PHYS-2A` hit `timeout 20m` even though Claude Code finished in ~17.5 min and wrote `.agent/tmp/phase-PHYS-2A-goldfish-done.json` on `Stop`, because interactive `--remote-control` keeps the `tmux` TUI alive until `complete_goldfish` kills it (`! test -f .agent/tmp/phase-<ID>-goldfish-done.json && tmux has-session ...` avoids the extra wait). (2) Goldfish `G1–G5` caught `3` real Blockers (`G2-1`: `tests/gpu/tier1-particles.test.ts:649` `upGpu` relying on default `Insulator.energyOffset === 4.0` for `PHYS-1A` `A7`/`A8`; `G2-2`: `!WGSL_BONDS.includes('surroundingsT')` matching `SimParams.surroundingsT` in `${WGSL_STRUCTS}`; `G3-1`: `V_bd > 32 V` multiplying $E_{\text{crit}}$ by `F4`'s `d = 10` instead of `L04`'s `d = 4` open-circuit voltage-divided gap), a second `vScale` site in `src/sim/morph.ts:519-524` (`G2-4`), same-step `freeing` -> `capture` `3x3` claim retention (`G3-6`), 2D mass-action $\ln(\langle N\rangle \sqrt{T})$ slope (`G3-7`), and splitting fast `< 8 s` `tier1-bonds.test.ts` from `~65 s` `tier1-bonds-ensemble.test.ts` (`G4-5`/`G5-4`), plus `G3-2` identifying near-ENZ Lorentz dispersion ($f_T = 0.185, f_L = 0.244$) on `L04` `stepIndex: 3` (`f = 0.25`).
- **Impact:** Hard-capped `/opus/i` effort to `<= 'high'` in `core.mjs` (`0` `max`/`xhigh`), folded all `49` `FIX`es into `docs/IMPLEMENTATION-LADDER.md` and `docs/audits/PHYS-2A-mutants.json` (`0 INVALID` under `--reference`), added `index.html` to `SEARCHABLE_ROOT` in `scripts/goldfish-guard.mjs` (closing `GOLDFISH-LOG.md` `PHYS-2A`), deferred `f4-capacitor` `step-4` `acFreq <= 0.05` recalibration to `Phase 6A-R` (`operatorApproved: true`), and preserved `0` diff lines across `src/` and non-script `tests/` (`e0c63d2`'s `91/91` hardened mutation receipts intact).
- **Workaround:** Invoked `complete_goldfish` immediately after `timeout 20m` (which read `goldfish-done.json`, recorded `330,988` output tokens, and tore down `ec-goldfish-PHYS-2A`), and verified all 4 backslash-escaped `G1` citations on disk.
- **Suspected cause:** Interactive Claude Code (`--remote-control` without `-p`) stays open at the prompt after firing `Stop`, and `morph.ts` + `tier1-particles.test.ts` held secondary bound-velocity / `Insulator.energyOffset` couplings outside the primary search list.
- **Proposed fix:** Check `! test -f .agent/tmp/phase-<ID>-goldfish-done.json` in passive Goldfish wait loops, and keep `index.html` in `scripts/goldfish-guard.mjs` `SEARCHABLE_ROOT`.
- **Status:** adopted → `.agents/tools/repo-tools/src/core.mjs`, `scripts/goldfish-guard.mjs`, `docs/IMPLEMENTATION-LADDER.md`, `docs/audits/PHYS-2A-mutants.json`, `tests/scripts/repo-tools.test.ts`


## 2026-11-19 / 2026-11-20 — `PHYS-2A` Drift Audit, `Gemini 4 Neon` Routing, `PHYS-2B` Discrete-PIC Ledger & `TOOLS-6` Gate (`HEAD c9b6748`, Parked Overnight)
- **Phase / context:** Post-`PHYS-2A` (`f776e10` + `c9b6748`, `105/105` hardened mutants `KILLED`) completion audit, `Gemini 4 Neon` model registration, `Checkpoint PHYS-2B-1` rulings (`R1-A`, `R2-A`, `R3`), discrete-PIC / operator-splitting / stencil ledger (`DEBT-01`..`DEBT-12`, `FRIC-01`..`FRIC-03`), and overnight parking before laptop shutdown (`0` edits in `src/` or non-script `tests/`).
- **`PHYS-2A` drift audit (`a012cb1..c9b6748`):** `complete_worker('PHYS-2A')` passed (`ladderFirewallClean: true`, `105/105` `KILLED`). Verified Deviations A (`Delta U_F` without `+0.5 * w` self-term, `|dE| ~ 1e-7 eV` at `N_free = 1, 3`) and B (`dp = p0 - pCm` relativistic recoil) from first principles; caught `DEBT-01` (`captureApply` missing `&& wonNeighborhood3x3(eBefore.pos, i)`), `DEBT-02` (`localCoreEnergy` inverted `select(0.0, U0, params.latticeMode == 1u)`), and `DEBT-05` (`f4-capacitor` `400 -> 800` warmup + `measure-core.ts:665` `f > warmFrames && step % 40 === 0` fixing RTX `L04 padRatio` `1.135 -> 1.065 <= 1.10`; contiguous `slice(1, 401)` vs `slice(401, 801)` in `runL04DcCondition` fixing `-4 V sagPct` `5.96% -> <= 4.61% < 5%`; `V14` `step <= 50 || step % 25 === 0` cutting Dawn `253.6 s -> 35.5 s`; `60x5` `dampedWall: true` `V1` `E_crit`).
- **Tooling hardening:** Registered `gemini-4-neon-{xhigh,high,medium,low}` and `gemini-pro-orchestrator-neon` in `.agents/tools/repo-tools/src/core.mjs` and `scripts/ladder.ts` (`Gemini Argon` retained as legacy alias), hardened `demandFromText` (`nonPhysicsPhase` guard) + `findHub()` `mtimeMs` sort, kept `worker:dsh` (`deepseek-flash`) default and `claude-opus-5-5 <= 'high'` cap, and added zero-red-assertion Worker closeout guards (`457/457` `tests/scripts/` green).
- **Ledger & `TOOLS-6`:** Added `docs/KNOWN-INCONSISTENCIES.md` §3 (`Structured Tech-Debt, Discrete-PIC & Harness Ledger`: `DEBT-01`..`DEBT-12`, `FRIC-01`..`FRIC-03`) recording operator rulings (`#10` `r = 1` direct own-spot exposure, Friction `#4` true-homojunction `k` test first before any split-`Eb` checkpoint, `#8` `dot(dVec, dv)` bypass on `Conductor -> vacant P/Si` capture, `#6` dynamic orientation-invariant `pnSign` + never blocking `hopChoose`, `#9` single-line `L10` `counterAcc`, `1,600`-warm continuous `sessionController` `f8`, coupled pins, and `< 50 ms` `lessons.test.ts` `[-2..+2]` ammeter clearance lint), and scaffolded `Phase TOOLS-6` (`READY`, `Gemini 4 Neon XHigh`, upstream of `REL-0`/`7A`) owning mechanical `ladder debt` CLI & gate locks + `FRIC-03` `withChromeSession` self-healing.
- **Overnight parking:** Stopped spawned RTX Chrome sessions and persisted `/tmp/ec-2b-verify` + `/tmp/ec-2b-*.{json,log}` into `<home>/.cache/ec-2b-verify-parked/` with morning resume checklist in `.agent/tmp/phys-2b-external-review.md` (`artifacts/reviews/PHYS-2B-review.md`).
- **Status:** parked cleanly for resume → `.agents/tools/repo-tools/src/core.mjs`, `scripts/ladder.ts`, `docs/IMPLEMENTATION-LADDER.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/AGENT-COMMANDS.md`, `docs/logs/ELEPHANT-LOG.md`, `tests/scripts/{repo-tools,ladder-cli}.test.ts`


### 2026-11-20 | PHYS-2B | major | physics
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Post-reboot verification of `PHYS-2B` guardrails (`#1–#10`, `R1-A`, `R2-A`, `R3`, `FRIC-01`/`FRIC-02`) and RTX Chrome `Friction #4` true-homojunction vs split-`Eb` decision-gate sweep in disposable `/tmp/ec-2b-verify`.
- **Friction:** All discrete-PIC, stencil, conservation, and tooling guardrails (`#1–#10`, `R1-A` `< 1e-6 eV` single-event conservation + bilateral Ohmic `[0.75, 1.33]`, `R2-A` `L01` `0.50–0.62 A`, `R3` `1.48%–1.76% <= 2%` `2k` closed-box & `|<I>| <= 0.005 A < 0.02 A` `10k`, `#6` dynamic `pnSign`, `#7` `0/20` `L10` channel bleed, `#8+#10` `r = 1` `dir == 4` own-spot capture with `0` `1`-cell `SiO2` tunneling, `#9` `20 ms` ammeter clearance lint + `y = 7.5` `L10` oxide line `|I_G| = 0.000 A`, `105/105` upstream mutants `[OK]`) passed cleanly. However, testing `6` true-homojunction `(k, Eb)` tuples (`TH1..TH6`) plus `3` comparison rows on RTX Chrome proved three coupled physical laws at the `checkStability` floor $T = 0.25\text{ eV}$ ($\approx 2,900\text{ K}$): (1) 2D Erlang(2) thermal ionization $(1 + E_b/T)e^{-E_b/T}$ is strictly $k$-independent (`L08 |iRev| = 0.28–0.35 A` across `k = 2.0..3.2` at `Eb = 1.15–1.25 eV`, while `Eb = 2.80, k = 2.20` reaches `dTrans = 0` at `-6 V` but steepens `F7` slope to `-2.51` outside `[-0.75, -0.35]`); (2) closed-loop Hamiltonian conservation ($\Delta E_{\text{loop}} \equiv E_b$) means `Eb = 2.80 eV` consumes `37%` of a `+6 V` battery (`iFwd = 0.08–0.19 A`, even under split-`Eb` `Row 3`), whereas `Eb = 1.12 eV` gives `meanFwdJ = 0.496 A`; and (3) `f9-mosfet-transistor` (`L10`) sets `Source = -1 V, Drain = +1 V, Gate(0) = 0 V` (`V_GS(0) = +0.92 V`, already inverted when `ecSi - ecD < 1.0 eV`), while `k >= 1.15` raises the nearest-neighbor hole-hop midpoint barrier $\Delta U_{\text{hop}}(0.5) \approx \frac{1}{8}k$, holding `L07` `rP` to `0.26x–1.06x`.
- **Impact:** Halted cleanly before Goldfish per the `Friction #4` Decision Gate, parked verified PoC + RTX JSON receipts (`ec-2b-rtx-th-sweep.json`, `ec-2b-rtx-3row-final.json`) in `~/.cache/ec-2b-verify-parked/`, codified `FRIC-01`/`FRIC-02` in `AGENTS.md` §6/§8 (`0` edits in `src/` or `tests/`), and exported `.agent/tmp/phys-2b-external-review.md` with Options `F4-A` / `F4-B` / `F4-C` for operator ruling.
- **Workaround:** None — operator decision gate triggered as instructed before editing `docs/IMPLEMENTATION-LADDER.md` or dispatching `claude-opus-5-5` Goldfish.
- **Suspected cause:** `checkStability` pins $T \ge 0.25\text{ eV}$ ($10\times$ room temperature) while `F7` (`Eb ~ 1.10 eV`), `L08` (`|I_rev| < 0.02 A` at `+6/-6 V`), `L10` (`Gate = 0 V` vs `Source = -1 V`), and `L07` (`rP >= 3x`) mix room-temperature `1.1 eV` and wide-gap `E_b / T >= 11` assumptions.
- **Proposed fix:** Operator selects `F4-A` (recommended scaled true homojunction), `F4-B` (literal `1.12 eV` narrow-gap Shockley regime), or `F4-C` (split-`Eb` + scaled forward drive) for `Phase PHYS-2B`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-2B` (`F4-A` + `G-1A`/`G-2`/`G-3`/`G-4`)

### 2026-11-20 | PHYS-2B | minor | process
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Resolve all `63/63` `PHYS-2B` Goldfish findings (`3 Blocker | 54 Major | 6 Nit`, `0 breaches`) as `FIX` (`operatorApproved: true`, `0 REJECT`, `0 DEFER`), upgrade `docs/audits/PHYS-2B-mutants.json` to `P1..P18`, commit pre-Worker spec + mutant manifest, and dispatch `worker:dsh`.
- **Friction:** Goldfish G2-7 emitted 5 bare-basename citations (`push.ts:*`, `bonds.ts:*`, verified against `src/webgpu/stages/{push,bonds}.ts`) and one stage hit a non-breach `search-root` Grep denial on `docs/audits`. All 3 Blockers (`G2-1` missing helper signatures, `G3-1` heterogeneous hop `nucBandOffset`, `G5-2` moving `2k`/`10k`-step tests out of CI-smoke `tier1-bonds.test.ts`) and all 60 Major/Nit findings folded cleanly into the 4-stage `Phase PHYS-2B` spec and `P1..P18` manifest.
- **Impact:** Zero rework after Worker dispatch; `tier1-bonds.test.ts` stays `< 15 s` for CI and mutant runs, all `105` upstream protected snippets are documented, and `mutation-gate PHYS-2A` remains green (`0` diff in `src/` and non-script `tests/`).
- **Workaround:** Verified all 5 bare-basename citations manually against live `src/webgpu/stages/{push,bonds}.ts` and approved `63/63 FIX` with `operatorApproved: true`.
- **Suspected cause:** Initial spec condensed verified PoC details and left CI-smoke vs ensemble/RTX placement implicit.
- **Proposed fix:** Adopted directly in `docs/IMPLEMENTATION-LADDER.md` (`Phase PHYS-2B`), `docs/audits/PHYS-2B-mutants.json` (`P1..P18`), and `.agent/tmp/phase-PHYS-2B-goldfish-resolution.json`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-2B`

### 2026-11-21 | PHYS-2B | minor | process
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of PHYS-2B (`333a4a0..6c816d7`), `complete_worker('PHYS-2B')` gate verification, residual test-harness adjudication, ADR/doc sync, and friction-log triage.
- **Friction:** `worker:dsh` landed all `src/` Hamiltonian kernels (`F4-A`, `R1-A`, `P1..P18`), `18/18` + `105/105` hardened mutation receipts (`22188f2`), `tests/gpu/tier1-bonds.test.ts` (`17/17`), `tests/gpu/tier1-bonds-ensemble.test.ts` (`V14` 4x `16 x 8` `2,000`-step `dt = 0.01` heterojunction closed-box checks `Metal|Si`, `MADM`, `NP`, `Si|Ins`), `tests/gpu/sessionController.test.ts` (`f8 >= 8x` + `P16`), and `tests/long/lesson-contracts.test.ts` (`L01` `stepIndex: 2` + `L08` storyboard, `0` open `PHYS-2B` `it.fails`), but omitted wiring the 5 new `collectLessonContracts` `ContractJob` kinds (`tier1ZeroBiasEquilibrium`, `tier1BilateralOhmic`, `l07ExtrinsicDoping`, `l08SteadyDc`, `l10Mosfet`), the `tests/ui/lessons.test.ts` `[-2..+2]` ammeter-clearance lint (`ADR-0013`), and cleanup of the stale `it.fails` header comment in `tests/gpu/sessionController.test.ts:10`.
- **Impact:** Required scheduling `DEBT-14` into `PHYS-3` Stage 0 rather than editing `tests/` post-closeout (protecting the `123/123` mutation receipts anchored at `22188f2`).
- **Workaround:** Audited `333a4a0..6c816d7` without modifying `src/` or non-script `tests/`, reconciled `docs/KNOWN-INCONSISTENCIES.md` (§1, §2.4, §2.4a, §2.5, §3 `DEBT-14`), folded exact `DEBT-14` geometries/windows/thresholds into `Phase PHYS-3` Stage 0 in `docs/IMPLEMENTATION-LADDER.md`, appended the `PHYS-2B` amendment to `docs/adr/0005-non-particle-holes-as-bond-vacancies.md` and `docs/architecture.md`, and triaged all 5 open log entries across `WORKER-LOG.md` (4) and `GOLDFISH-LOG.md` (1) leaving 0 open entries.
- **Suspected cause:** Multi-job RTX collector wiring and static lint were deferred by `worker:dsh` at closeout once all GPU suites and `123/123` hardened mutants passed.
- **Proposed fix:** `docs/KNOWN-INCONSISTENCIES.md` (`DEBT-14`) & `docs/IMPLEMENTATION-LADDER.md` (`Phase PHYS-3` Stage 0) → enforce explicit Stage 0 wiring and RTX verification of all 5 `ContractJob` kinds plus the `tests/ui/lessons.test.ts` ammeter lint before `PHYS-3` Goldfish/closeout.
- **Status:** adopted → `docs/KNOWN-INCONSISTENCIES.md` §3 `DEBT-14` & `docs/IMPLEMENTATION-LADDER.md` `Phase PHYS-3` Stage 0

### 2026-11-21 | PHYS-3 | minor | process
- **Agent:** elephant · Antigravity / Gemini 4 Neon (XHigh)
- **Task:** Independently adjudicate and resolve all `62/62` `PHYS-3` Goldfish findings (`5 Blocker | 46 Major | 11 Nit`, `0` breaches after guard/core fix, `0` missing snippets), run the 1 disposable Dawn micro-measurement for discrete-`siteX` `F8`, upgrade `docs/audits/PHYS-3-mutants.json` to `schemaVersion: 2` (`U1..U12`), commit pre-Worker files, and dispatch `worker:dsh`.
- **Friction:** `goldfish-guard.mjs`'s 500-char `AUDIT_ARGS_CHARS` truncated an allowed `Grep` in `docs/audits` before `"glob":"*-mutants.json"`, causing `core.mjs:isBreach` to replay `{ path }` without `glob` as a false-positive breach (`AUDIT[86]`); `missingSnippets` also flagged `U1`/`U3`/`U8` on Markdown table `\|` escaping; and `scripts/ladder.ts:formatPhaseBody` omitted `* **Mutation Regression:**` from slices/handoffs. In addition, the disposable Dawn check at legal `T = 0.25 eV` proved discrete integer-`siteX` `F8` hole drift (`+0.352 / -0.306` sites, `4..10` hopped slots) while catching rare 1-electron thermal ionization (`vacCount = 25`), leading to the exact algebraic invariant `vacCount - freeCount === 24` (`freeCount <= 2`).
- **Impact:** Resolved all 5 Blockers (`G2-1`, `G3-1`, `G3-4`, `G4-1`, `G4-2`), all 46 Majors, and all 11 Nits before Worker dispatch; fixed `AUDIT_ARGS_CHARS = 4096`, truncated-before-`glob` `isBreach`, and `missingSnippets` pipe unescaping with regression tests in `tests/scripts/repo-tools.test.ts`; kept `src/` and non-script `tests/` at `0` diff against `22188f2` so `mutation-gate PHYS-2B` remains green.
- **Workaround:** Added downstream notes on `6A-R` (`f6-metal-temperature` `:1392` prose) and `TOOLS-6` (`scripts/ladder.ts:formatPhaseBody` `Mutation Regression` emission), and inlined the 9 clean regression spec IDs (`123` mutants) and all 6 touched upstream `(originalSnippet, mutatedSnippet)` pairs directly into `Phase PHYS-3`.
- **Suspected cause:** Long regex patterns in `Grep` exceeded the 500-char audit truncation ceiling before `glob`, Markdown tables escape `|` as `\|`, and continuous nucleus coordinates in `F8` conflated elastic lattice polarization (`qE/k = 0.025`) with discrete hole hopping.
- **Proposed fix:** Adopted directly in `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/core.mjs`, `tests/scripts/repo-tools.test.ts`, `AGENTS.md` §4/§8, `docs/KNOWN-INCONSISTENCIES.md`, `docs/IMPLEMENTATION-LADDER.md` (`Phase PHYS-3`), and `docs/audits/PHYS-3-mutants.json` (`U1..U12`).
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-3` & `docs/audits/PHYS-3-mutants.json`

### 2026-11-21 | PHYS-3 | major | tests
- **Agent:** elephant · Antigravity / Gemini 4 Neon (XHigh)
- **Task:** Mid-flight Stage A unblock diagnosis in disposable `/tmp/ec-phys3-unblock` & `/tmp/ec-phys3-unblock2` (0 main `src/`/`tests/` edits), RTX 3-seed verification of Rules 1–5, firewall-safe ladder handoff update (`note` + `status-set IN_PROGRESS`), and `W2_IMPL_IN_PROGRESS` resume of `ec-worker-PHYS-3`.
- **Friction:** Stage A early RTX gate failed 4 of 6 new `DEBT-14` jobs: (1) `tier1BilateralOhmic` inherited pre-Stage-B `DEFAULT_WORLD` (`c=10, coreRadius=0.3, full, heatExchangeRate=0`) and had 15-count Poisson shot noise on `Acceptor` at `1,200` steps; (2) `l07ExtrinsicDoping` lacked a 3rd intrinsic bar in `f7b-extrinsic-doping` (Worker added a vacuum probe `(16,8)->(16,12)`), and `600`-step rectified `evaluateProbe` was noise-floored; (3) `l08SteadyDc` steady DC `I_fwd` on RTX Ampere is `0.304 A` (`[0.329, 0.271, 0.314]`, matching `6c816d7` `0.317 A`) vs Dawn 2-seed `> 0.35 A`; (4) `l10Mosfet` classified `semiInOxOrGate` and `dIns7125` by position cell rather than host nucleus rest-site material and clipped the counter to `x ∈ [10, 22)`. Separately, `ladder.ts status-set` left the Master Execution Matrix `Status` column unsynced.
- **Impact:** Halted `worker:dsh` cleanly at `W2_IMPL_IN_PROGRESS` without losing completed Stage A work; verified all 16 assertions (`allPass: true`) on RTX Ampere in `/tmp/ec-phys3-unblock2` (`tier1BilateralOhmic` `0.969`/`1.100` at `4,800`-step `CrossingCounter`; `l07ExtrinsicDoping` `rN=17.22`/`rP=1.66`/`iN/iP=10.40x` at `1,800`-step signed intrinsic control; `l08SteadyDc` `0.3044 A > 0.25 A`, `28.10x`, `12.97x`; `l10Mosfet` `0, 0, 0, 0.000 A`, `13.51x`) with `0` Chrome survivors.
- **Workaround:** Appended binding `Unblock 2026-11-21` note via `ladder.ts note PHYS-3`, logged the `status-set` matrix-sync bug via `ladder.ts note TOOLS-6`, set `status-set PHYS-3 IN_PROGRESS` (preserving `verifyLadderFirewall(8ffbf79..HEAD)` clean and `detectWorkerCheckpoint = W2_IMPL_IN_PROGRESS`), and resumed `ec-worker-PHYS-3`.
- **Suspected cause:** Pre-Stage-B `DEFAULT_WORLD` leakage into `tier1BilateralOhmic`, missing intrinsic-Silicon control definition and short window in `l07`, Dawn-vs-RTX FP32 trajectory spread on `l08` `I_fwd`, and position-vs-host-site classification + clipped counter in `l10`.
- **Proposed fix:** Adopted via binding `Unblock 2026-11-21` `[Handoff Note]` on `Phase PHYS-3` and `TOOLS-6` follow-up note.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-3` & `TOOLS-6`

### 2026-11-22 | PHYS-3 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (XHigh)
- **Task:** Drift audit of `PHYS-3` (`8ffbf79..557d688`), `complete_worker('PHYS-3')` verification (`135/135` hardened mutants at `f4b43e4`), doc/ADR polish, friction triage, and `Phase 6.0` audit export.
- **Friction:** Direct import of named `completeWorker` from `.agents/tools/repo-tools/src/core.mjs` fails because `core.mjs` exports `createRepoTools({ root }).ladderAction({ action: 'complete_worker', phaseId })`; `didactical-physics-visualization/SKILL.md` still listed the retired `relaxCoupling` card; and `tier1-relations.test.ts` (`362 s`) / `tier1-bonds-ensemble.test.ts` (`347 s`) exceeded the mutation runner's `300 s` default control timeout (`--timeout 600000` required).
- **Impact:** One extra invocation to resolve `createRepoTools` export shape; zero `src/` or `tests/` edits so all 10 hardened mutation reports (`135/135 KILLED`, `0 SURVIVED`, `0 INVALID`) remain valid at `f4b43e4`.
- **Workaround:** Audited all deliverables and 6 Worker deviations (all PASS), added the §1 `PHYS-3` summary row and `l08SteadyDc` `> 0.25 A` prose in `docs/KNOWN-INCONSISTENCIES.md`, polished `docs/adr/0018-explicit-solver-regime-configuration.md` supersession wording, updated `didactical-physics-visualization/SKILL.md`, triaged all 4 open entries across `WORKER-LOG.md` and `GOLDFISH-LOG.md` (`0` open remaining), and routed mutation-runner control-timeout + Goldfish guard/template items to `TOOLS-6` (alongside `PERF-1`'s existing `--timeout 600000` note).
- **Suspected cause:** Minor post-implementation doc drift in `SKILL.md` / `KNOWN-INCONSISTENCIES.md` and unconfigured per-spec control timeout floor in `scripts/mutation-runner.mjs`.
- **Proposed fix:** Adopted directly in `docs/KNOWN-INCONSISTENCIES.md`, `docs/adr/0018-explicit-solver-regime-configuration.md`, `.agents/plugins/electron-canvas/skills/didactical-physics-visualization/SKILL.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`; routed runner timeout and Goldfish guard/template follow-ups to `TOOLS-6`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` (`PHYS-3`, `TOOLS-6`), `docs/KNOWN-INCONSISTENCIES.md`, `docs/adr/0018-explicit-solver-regime-configuration.md`, `.agents/plugins/electron-canvas/skills/didactical-physics-visualization/SKILL.md`

### 2026-12-19 | TOOLS-6 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of TOOLS-6 (`b725ebf..4bc502d`), `complete_worker('TOOLS-6')` gate verification, remediation of sibling-lock env/metaFile drift and `goldfish-guard` `scripts/elephant-pack.ts` friction, and friction-log triage.
- **Friction:** `worker:dsh` landed all Stage A/B/C deliverables with `0` edits in `src/` or `docs/audits/` (`complete_worker` 6/6 gates green, live Intel `SIGKILL` recovery verified with `0` Chrome survivors), but two narrow script defects surfaced during line-by-line review: (1) `scripts/gpu-session.mjs:579` set `ELECTRON_CANVAS_CHROME_LOCK_HELD = '1'` before the `G1-2` sibling try-lock (`acquireLock(sibling, 0)` at `:632`), causing real `acquireChromeLock` to short-circuit without taking `flock --timeout 0`, and `:635` fell back to `metaFileFor(sibling)` instead of gating strictly on `siblingLock.metaFile`; (2) `scripts/goldfish-guard.mjs:41` (`FORBIDDEN_STEMS`) matched `elephant-pack` on `scripts/elephant-pack.ts` during G2 review (`GOLDFISH-LOG.md`).
- **Impact:** One surgical remediation pass strictly outside `src/` and non-script `tests/`, preserving all `135/135` hardened physics mutation receipts anchored at `f4b43e4`.
- **Workaround:** Moved `ELECTRON_CANVAS_CHROME_LOCK_HELD = '1'` after the own/sibling orphan check and `fetchVersion` probe, gated sibling sidecar reads on `Boolean(siblingLock.metaFile)`, narrowed `FORBIDDEN_STEMS` to permit `scripts/elephant-pack.ts` while still blocking generated packs, added regression assertions in `tests/scripts/{gpu-session,repo-tools}.test.ts`, re-ran the full gate (`56` test files / `1066` tests, `headers:audit`, `graph:docs -- --check`, `ladder:validate`, `debt-gate TOOLS-6`), and triaged all open log entries (`0` open remaining).
- **Suspected cause:** Mocked `deps.acquireLock` in `tests/scripts/gpu-session.test.ts` did not inspect `ELECTRON_CANVAS_CHROME_LOCK_HELD`, and the bare `/elephant-pack/i` stem regex lacked a `scripts/elephant-pack.ts` exemption.
- **Proposed fix:** Adopted directly in `scripts/gpu-session.mjs`, `scripts/goldfish-guard.mjs`, `tests/scripts/gpu-session.test.ts`, and `tests/scripts/repo-tools.test.ts`.
- **Status:** adopted → `scripts/gpu-session.mjs`, `scripts/goldfish-guard.mjs`, `tests/scripts/gpu-session.test.ts`, `tests/scripts/repo-tools.test.ts`

### 2026-12-19 | 6.0 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `6.0` (`a26d20b..ddcf1b1`: Option A1 AC voltmeter $-\int \mathbf{E}\cdot d\mathbf{l}$ gauge, H1 CDP readiness-poll retry, locked `112x64` RC feasibility gate, `docs/CURRICULUM-GEOMETRIES.md`, `60/60` hardened mutation receipts), `complete_worker('6.0')` verification, `Checkpoint 6.0-1` sign-off, and friction-log triage.
- **Friction:** Zero code, header, ADR, physics, or mutation-gate drift across `ec742b0..ddcf1b1` (`src/` and `tests/` match all 23 Goldfish FIX resolutions + H1 unblock verbatim; `5/6` `complete_worker` gates `ok: true`; `60/60` hardened mutants `KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true` at `gitHead: ec742b0`; `56/56` unit files / `1077/1077` tests, `headers:audit`, `graph:docs -- --check`, `ladder:validate`, `debt-gate 6.0`, `build`, and Dawn `tier1-probes` + `rc-filters-smoke` `9/9` all green; `0` surviving Chrome processes). The only gate warning was `complete_worker`'s `ladder-firewall` comparing `baseHead (a26d20b)..HEAD` on `docs/IMPLEMENTATION-LADDER.md`: because Elephant left its Stage 1B and 23 Goldfish `FIX` spec edits uncommitted before `dispatch_worker`, Commit 1 (`ec742b0`) captured Elephant's pre-dispatch spec edits while Commit 2 (`ddcf1b1`) altered only the two CLI `ladder done 6.0` status lines (`IN_PROGRESS -> DONE`).
- **Impact:** Zero rework in `src/` or non-script `tests/`, preserving `gitHead: ec742b0` across all 5 hardened mutation reports; triaged both open entries in `GOLDFISH-LOG.md` and `WORKER-LOG.md` (`0` open remaining).
- **Workaround:** Verified `git diff ec742b0..ddcf1b1 -- docs/IMPLEMENTATION-LADDER.md` contained exclusively CLI status transitions, documented the pre-dispatch Elephant spec commit rule in `references/elephant-contract.md` §3 item 6, added `docs/llms.txt` to Goldfish search roots + Stage-heading/Grep-elision guidance, updated `AGENTS.md` §1 `test:long:rtx` 82-job wall-time estimate, synchronized `docs/KNOWN-INCONSISTENCIES.md` and `docs/architecture.md`, and recorded `Checkpoint 6.0-1` sign-off (`T_slow = 200` sim-time fits `6D` `20`/`50 t/div` scope windows).
- **Suspected cause:** Leaving Elephant's own Goldfish resolution edits uncommitted on `docs/IMPLEMENTATION-LADDER.md` prior to `dispatch_worker` makes `baseHead..HEAD` attribute Elephant's spec patch to the Worker.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §3 item 6 → commit Elephant's post-Goldfish spec/mutant edits before `dispatch_worker` (matching the `TOOLS-6` `b725ebf` pattern).
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,goldfish}-contract.md`, `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/core.mjs`, `tests/scripts/repo-tools.test.ts`, `AGENTS.md`, `docs/{KNOWN-INCONSISTENCIES,architecture}.md`

### 2026-12-20 | 6A-R | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `6A-R` (`05bf7a9..97b77b3`: D1 live-morph curl-free `solvePoissonDelta` Gauss reconciliation + `L01` `x1: 46, y1: 28`, C1 `computeMinStableTemperature` runtime stability-floor clamp + `HOTFIX-2` bypass retirement + dynamic `#slider-temp.min`/toast, A1 `L02` `-14.0 V` polarity flip, B1 `L04` anti-phase `V_peak = 8 V, f = 0.05` AC & `DEBT-15` closeout, `L03`/`f6`/`strings` prose, `85`-job/`21`-job RTX gates, `93/93` hardened mutation receipts), `complete_worker('6A-R')` verification, harness remediation (`core.mjs:1791` `workerBlockers` & `scripts/measure.ts` transient `/json/new` retry), doc sync, and friction-log triage.
- **Friction:** Zero code, header, physics, CDP visual, or mutation-gate drift across `05bf7a9..97b77b3` (`complete_worker('6A-R')` passed `6/6` gates cleanly including `ladderFirewallClean: true` and `graph-finalized`; all `8` hardened mutation reports `93/93 KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true` anchored at `fb0196c`; `DEBT-15` `CLOSED`; `0` surviving Chrome processes; all 4 CDP screenshots verified). Two harness/doc gaps surfaced during unblock and audit: (1) `.agents/tools/repo-tools/src/core.mjs:1791` (`workerBlockers`) unconditionally rejected dirty `src/` even when resuming a `BLOCKED` or `IN_PROGRESS` phase at `W2_IMPL_IN_PROGRESS` (forcing an Option 2 path-scoped `WIP 6A-R` stash on `src/` during mid-flight resume); (2) `scripts/measure.ts` `connectAndPrepareTab` lacked a bounded retry on transient loopback `ConnectTimeoutError` / `fetch failed` on `PUT /json/new`, and `docs/architecture.md:186` still carried the pre-`PHYS-3`/`6A-R` positive-TCR description for `f6-metal-temperature` (plus a retired `jAlpha` note at `:146`).
- **Impact:** Zero edits to `src/` or non-script `tests/`, keeping all `93/93` hardened mutation receipts anchored at `fb0196c` valid; triaged all 7 open entries across `WORKER-LOG.md` (6) and `GOLDFISH-LOG.md` (1) leaving `0` open entries.
- **Workaround:** Updated `workerBlockers` in `.agents/tools/repo-tools/src/core.mjs` to allow dirty `src/` strictly when `detectWorkerCheckpoint(id)` is `W2_IMPL_IN_PROGRESS` on an `IN_PROGRESS`/`BLOCKED` phase (still refusing `READY`/`DONE`), added a 3-attempt transient loopback connect retry on `PUT /json/new` in `scripts/measure.ts`, added regression unit tests in `tests/scripts/{repo-tools,measure}.test.ts`, synced `docs/architecture.md` and `references/{elephant,goldfish}-contract.md`, and recorded the `Drift audit of 6A-R` ladder note.
- **Suspected cause:** `workerBlockers` did not consult `detectWorkerCheckpoint` before rejecting dirty `src/`, `connectAndPrepareTab` treated `PUT /json/new` as single-shot despite WSL2 back-to-back loopback stalls, and `docs/architecture.md` §5.1 lagged `f6-metal-temperature`'s `displacementOnly` rewrite.
- **Proposed fix:** Adopted directly in `.agents/tools/repo-tools/src/core.mjs`, `scripts/measure.ts`, `tests/scripts/{repo-tools,measure}.test.ts`, `docs/architecture.md`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,goldfish}-contract.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `.agents/tools/repo-tools/src/core.mjs`, `scripts/measure.ts`, `tests/scripts/{repo-tools,measure}.test.ts`, `docs/architecture.md`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,goldfish}-contract.md`

### 2026-12-20 | 6B | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `6B` (`21c7ba6..aa7df43`: `L06`–`L08` `70x40` storyboards, `LessonStep.voltageMapMode` plumbing/validation/recorder capture, `scripts/measure-core.ts` window-averaged `depletionWidthCells`, `82`-job / `35`-window RTX collector + `meanRhoSites` trapezoidal weighting & bar-node companion norms, `docs/CURRICULUM-GEOMETRIES.md` Block B registry, `34/34` hardened mutation receipts), `complete_worker('6B')` verification, CDP harness `--settle-ms` adoption, doc polish, and friction-log triage.
- **Friction:** Zero code, header, physics, scope, or mutation-gate drift across `21c7ba6..aa7df43` (`complete_worker('6B')` passed `6/6` gates cleanly including `ladderFirewallClean: true` and `graph-finalized`; all `4` hardened mutation reports `34/34 KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true` anchored at `b7ea400`; `0` edits to `src/sim/`, `src/webgpu/`, `src/ui/bandProfile.ts`, or `tests/gpu/sessionController.test.ts`; `0` surviving Chrome processes; `56/56` test files / `1106/1106` tests, `headers:audit`, `graph:docs -- --check`, `ladder:validate`, `typecheck`, `build`, and `export:lessons` parity all green). Two worker visual-gate friction items surfaced in `WORKER-LOG.md`: (1) `scripts/cdp-visual-check.mjs` `waitForAppReady` returned before async startup `applyLessonStep` (`cellPatches` GPU `syncTo`) settled, forcing a wrapped-transport `1200 ms` delay workaround; (2) clean-load `runVisualCheck` captures paused `t = 0` layout/badges rather than time-evolved steady-state `W_dep` widening. Plus minor prose drift in `docs/CURRICULUM-GEOMETRIES.md:52` (`protectRects` on `stepIndex 0, 1, 3`), `docs/llms.txt`, `docs/architecture.md` §5.3, and `README.md:87`.
- **Impact:** Zero edits to `src/` or non-script `tests/`, keeping all `34/34` hardened mutation receipts anchored at `b7ea400` valid; triaged all 3 open entries across `WORKER-LOG.md` (2) and `GOLDFISH-LOG.md` (1) leaving `0` open entries.
- **Workaround:** Added `--settle-ms` / `settleMs` to `scripts/cdp-visual-check.mjs` (+ `.d.mts` and regression tests in `tests/scripts/cdp-visual-check.test.ts`), scheduled a deterministic `data-app-ready` marker at the end of `initApp` on `UX-1`, updated `references/{elephant,worker}-contract.md` to separate clean-load paused `t = 0` visual checks from steady-state GPU/long contracts, polished `docs/CURRICULUM-GEOMETRIES.md`, `docs/llms.txt`, `docs/architecture.md`, and `README.md`, and recorded the `Drift audit of 6B: PASS` ladder note.
- **Suspected cause:** `waitForAppReady` polls `#experiment-select` options populated before startup `applyLessonStep` finishes, and visual-gate prose did not explicitly separate paused `t = 0` badge/layout checks from warmed-up numeric observables.
- **Proposed fix:** Adopted directly in `scripts/cdp-visual-check.mjs`, `scripts/cdp-visual-check.d.mts`, `tests/scripts/cdp-visual-check.test.ts`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,worker}-contract.md`, `docs/{CURRICULUM-GEOMETRIES,llms.txt,architecture}.md`, `README.md`, `docs/IMPLEMENTATION-LADDER.md` (`6B`, `UX-1`), and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `scripts/cdp-visual-check.{mjs,d.mts}`, `tests/scripts/cdp-visual-check.test.ts`, `references/{elephant,worker}-contract.md`, `docs/{CURRICULUM-GEOMETRIES,architecture}.md`, `docs/llms.txt`, `README.md`, `docs/IMPLEMENTATION-LADDER.md` (`6B`, `UX-1`)

### 2026-12-21 | 6D | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `6D` (`ca4cd4d..8725e83`: locked `112x64` `L12` `f10-rc-lowpass` & `L13` `f11-rc-highpass` 4-step storyboards, `DEFAULT_SCOPE_RING_CAPACITY = 8192`, `20`/`50 t/div` timebases, `scopeAvgSteps`/`scopeTimePerDiv` plumbing/validation/recorder capture, `formatAcFrequencyLabel`, `88`-job/`43`-window RTX collector + `V_in`/`V_out` bounded voltmeter rails + `countActiveInsulatorSlots` invariant, `test:long:rtx:rc` 7/7 + `test:long:rtx` 64/64 + Dawn Tier 2, `24` CDP screenshots, `46/46` hardened mutation receipts), `complete_worker('6D')` verification, harness friction fixes, doc polish, and friction-log triage.
- **Friction:** Zero code, header, physics, ADR, visual-layout, or mutation-gate drift across `ca4cd4d..8725e83` (`complete_worker('6D')` passed `6/6` gates cleanly including `ladderFirewallClean: true` and `graph-finalized`; all `6` hardened mutation reports `46/46 KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true` anchored at `3cdbe1c`; `0` edits to `src/sim/`, `src/webgpu/`, `src/ui/bandProfile.ts`, or `tests/gpu/sessionController.test.ts`; `0` surviving Chrome processes; `56/56` test files / `1116/1116` tests, `headers:audit`, `graph:docs -- --check`, `ladder:validate`, `typecheck`, `build`, and `export:lessons` parity all green). Two tooling friction items surfaced in the logs plus one minor canvas-badge observation: (1) `.agents/tools/repo-tools/src/core.mjs` (`detectWorkerCheckpoint`) matched Elephant's pre-dispatch `docs(6D): ...` commit on `--grep=(6D)` right after `ladder start 6D`, falsely reporting `W3_MUTATION_GATE` instead of `W1_START_AND_BASELINE`; (2) `scripts/goldfish-guard.mjs` allowed only Antigravity's `read_file` spilled output (blocking Claude `Read` of its own session's `tool-results/*.txt`) and omitted `docs/CURRICULUM-GEOMETRIES.md` from `SEARCHABLE_ROOT`; (3) in `artifacts/visual/6d/` screenshots, `src/ui/overlay.ts`'s canvas PSU badge rounded `acFreq = 0.005` via `.toFixed(2)` to `0.01Hz` (whereas `#slider-popover-ac-freq` uses `formatAcFrequencyLabel` -> `0.005`). Plus minor doc lag in `docs/architecture.md`, `docs/llms.txt`, and `README.md` (`12 -> 14` lessons).
- **Impact:** Zero edits to `src/` or non-script `tests/`, keeping all `46/46` hardened mutation receipts anchored at `3cdbe1c` valid; triaged both open entries across `WORKER-LOG.md` and `GOLDFISH-LOG.md` leaving `0` open entries.
- **Workaround:** Added `hasWorkerCommit` to `.agents/tools/repo-tools/src/core.mjs` (ignoring Elephant's pre-dispatch `docs(<ID>):` commit and counting post-`baseHead` commits), extended `scripts/goldfish-guard.mjs` for Claude own `tool-results` spills on `Read` and `docs/CURRICULUM-GEOMETRIES.md` in `SEARCHABLE_ROOT`, added regression tests in `tests/scripts/repo-tools.test.ts`, logged the `src/ui/overlay.ts` `0.01Hz` badge rounding follow-up on `UX-1`, synced `docs/architecture.md`, `docs/llms.txt`, and `README.md`, and recorded the `Drift audit of 6D: PASS` ladder note.
- **Suspected cause:** `detectWorkerCheckpoint` matched any commit mentioning `(<ID>)` regardless of `baseHead` or `docs(<ID>):` pre-dispatch scope, `isOwnSpill` covered only Antigravity's `.system_generated/steps/` path, `SEARCHABLE_ROOT` lagged `6.0`'s new `docs/CURRICULUM-GEOMETRIES.md`, and `overlay.ts` predates `formatAcFrequencyLabel`.
- **Proposed fix:** Adopted directly in `.agents/tools/repo-tools/src/core.mjs`, `scripts/goldfish-guard.mjs`, `tests/scripts/repo-tools.test.ts`, `docs/{architecture.md,llms.txt}`, `README.md`, `docs/IMPLEMENTATION-LADDER.md` (`6D`, `UX-1`), and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `.agents/tools/repo-tools/src/core.mjs`, `scripts/goldfish-guard.mjs`, `tests/scripts/repo-tools.test.ts`, `docs/{architecture.md,llms.txt}`, `README.md`, `docs/IMPLEMENTATION-LADDER.md` (`6D`, `UX-1`)

### 2026-12-21 | PERF-1 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `PERF-1` (`c1479cc..a79a471`: `L1` packed `readBuffersPacked()` + single-stall `flushDiagnostics()`, `L8` compact branchless `solveBranchElliptic()`, `L2` pure-DC warmup batching & collector sync cleanup, `L3` 1-to-1 `DEBT-12` + `F6.3` relocation to `126`-job RTX suite + `tests/long/helpers/tier1Scenes.ts`, `L4` `F5` drained batching, `L5` dynamic `maxForks`/`LP_NUM_THREADS` + `ADR-0012` Dec 2026 amendment, `L6`–`L7` unit/runner speedups, `115/115` hardened mutation receipts, `DEBT-12` closeout), `complete_worker('PERF-1')` verification, doc polish, and friction-log triage.
- **Friction:** Zero code, header, physics, ADR, or mutation-gate drift across `c1479cc..a79a471` (`5/6` `complete_worker` gates `ok: true`: `mutation-report`, `debt-ledger` [`0 OPEN` repo-wide], `src-clean`, `worker-log`, `graph-finalized`; all `10` hardened mutation reports `115/115 KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true`, `typecheckRan: true` anchored at `44a4fef`; `Object.is` bit-identity verified across `L1`/`L8`/`L2`; `56/56` unit files / `1,121/1,121` tests `43.55 s <= 44 s`, `headers:audit` `63` files `0` errors, `graph:docs -- --check`, `ladder:validate` `55` phases `0` errors, `typecheck`, `test:gpu:ci` `88.02 s <= 100 s`, full `test:gpu` `230.18 s <= 240 s` [9.5× speedup], `test:long:rtx` `77/77` `1,002.85–1,044.53 s <= 1,100 s`, `test:long:rtx:rc` `7/7` `402.19–435.03 s <= 450 s`; `0` surviving Chrome processes). Two governance/doc gaps surfaced: (1) `complete_worker`'s `ladder-firewall` check flagged Elephant's own uncommitted mid-flight Unblock #1/#2/#3 spec edits on `docs/IMPLEMENTATION-LADDER.md` above `baseHead c1479cc` (verified 100% Elephant-authored, `0` Worker non-CLI lines), which also skipped `.agent/tmp/phase-PERF-1-*` cleanup and `build:single`; (2) minor prose drift in `docs/KNOWN-INCONSISTENCIES.md` §2.5 (`L08` stale single-seed Dawn clause, `f3` owner missing `(DONE)`, `L12`/`L13` `3-seed -> 1-seed` storyboard label) and `docs/llms.txt` (`ADR-0012` Dec 2026 amendment).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `115/115` hardened mutation receipts anchored at `44a4fef`; triaged all `6` open entries across `WORKER-LOG.md` (`5`) and `GOLDFISH-LOG.md` (`1`) leaving `0` open entries.
- **Workaround:** Audited every `ladderFirewallViolations` line to confirm `0` Worker breaches, updated `references/elephant-contract.md` §3 item 6 with the path-scoped `git commit -- docs/IMPLEMENTATION-LADDER.md` rule for mid-flight unblocks (plus PoC precheck guidance for unwritten mutant specs), fixed the §2.5/`llms.txt` prose nits, cleaned up `.agent/tmp/phase-PERF-1-*`, recorded the `Drift audit of PERF-1: PASS` ladder note, and refreshed `artifacts/share/electron-canvas-latest.html` via `npm run build:single -- --phase PERF-1`.
- **Suspected cause:** Leaving Elephant's mid-flight unblock edits to `docs/IMPLEMENTATION-LADDER.md` uncommitted above `baseHead` makes `verifyLadderFirewall` attribute Elephant's lines to the Worker.
- **Proposed fix:** Adopted directly in `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md`, `docs/{KNOWN-INCONSISTENCIES.md,llms.txt}`, `docs/IMPLEMENTATION-LADDER.md` (`PERF-1`), and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md`, `docs/{KNOWN-INCONSISTENCIES.md,llms.txt}`, `docs/IMPLEMENTATION-LADDER.md` (`PERF-1`), `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`

### 2026-12-22 | TOOLS-7 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `TOOLS-7` (`28e3c56..513c5e6`: lossless split of monolithic `docs/IMPLEMENTATION-LADDER.md` into `docs/ladder/INDEX.md` + 56 flat `docs/ladder/phases/*.md`, `scripts/ladder.ts` directory API & strict validation, `scripts/elephant-pack.ts`, downstream-aware `verifyLadderFirewall` & pure `.mjs` `expandPhaseRefs` in `.agents/tools/repo-tools/src/core.{mjs,d.mts}`, `scripts/goldfish-guard.mjs` `docs/ladder` block, Option `2A` + `G2-2` `scripts/export-audit-artifacts.mjs`, `.graphifyignore`/`scripts/graph-refresh.sh`, 1-line `@see` fix in `src/ui/storyboard.ts:13`, 5 script test suites, and 13 docs/contracts/briefs), `complete_worker('TOOLS-7')` verification, and friction-log triage.
- **Friction:** Zero code, header, scope, or contract drift across `28e3c56..513c5e6` (`complete_worker('TOOLS-7')` passed `5/5` gates cleanly including `src-clean`, `debt-ledger`, `worker-log`, `graph-finalized`, and `ladderFirewallClean: true`, purging 14 `.agent/tmp/*TOOLS-7*` files; sole `src/` change is the 1-line JSDoc `@see ../../docs/ladder/INDEX.md` comment in `src/ui/storyboard.ts:13`; `docs/IMPLEMENTATION-LADDER.md` deleted; `56` phase files + `17,926 B` `INDEX.md`; `0` stale live refs outside historical logs/audits & intentional legacy guard/ignore patterns; `G2-2` `audit:export -- --phase TOOLS-7` emits `docs/ladder/phases/TOOLS-7.md` even when `DONE` while shrinking `SNAPSHOT-GOVERNANCE-AND-LADDER.md` from `1,382,557 B` to `266,085 B`, `-1,116,472 B >= 1 MiB`). Two tooling friction items surfaced in the logs: (1) `scripts/goldfish-guard.mjs` applied `FORBIDDEN_STEMS` to `Grep`/`grep_search` content regex fields (`pattern`/`Query`) on already-readable `scripts/`/`tests/` files, causing 11 benign Goldfish audit denials during `TOOLS-7`; (2) `scripts/ladder.ts` `packMatch` excluded hyphens (`([^\s-]+)`), causing `pack elephant phase TOOLS-7` to drop hyphenated phase IDs and emit a timestamp slug instead of `artifacts/elephant-pack-TOOLS-7.md`.
- **Impact:** Zero edits to `src/` or non-script `tests/`; triaged both open entries across `GOLDFISH-LOG.md` (`1`) and `WORKER-LOG.md` (`1`) leaving `0` open friction entries across all three logs.
- **Workaround:** Exempted `Grep`/`grep_search` content regex fields (`pattern`/`Query`) in `scripts/goldfish-guard.mjs` while keeping `path`/`glob`/`Includes`, coordinator scope, and `Glob` `pattern` strictly fail-closed; extracted `parsePackCommand` in `scripts/ladder.ts` replacing `([^\s-]+)` with `((?!-)[^\s]+)`; added regression tests in `tests/scripts/{repo-tools,ladder-cli}.test.ts`; regenerated `docs/generated/MODULE-CONTRACTS.md` via `npm run graph:docs`; and recorded the `Drift audit of TOOLS-7: PASS` ladder note.
- **Suspected cause:** `goldfishDecision` stripped `FREE_TEXT_ARGS` but not `Grep` content regexes, and `packMatch` used `[^\s-]+` to avoid matching `--flags` instead of a negative lookahead `(?!-)[^\s]+`.
- **Proposed fix:** Adopted directly in `scripts/goldfish-guard.mjs`, `scripts/ladder.ts`, `tests/scripts/{repo-tools,ladder-cli}.test.ts`, `docs/generated/MODULE-CONTRACTS.md`, `docs/ladder/phases/TOOLS-7.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `scripts/goldfish-guard.mjs`, `scripts/ladder.ts`, `tests/scripts/{repo-tools,ladder-cli}.test.ts`, `docs/generated/MODULE-CONTRACTS.md`, `docs/ladder/phases/TOOLS-7.md`

### 2026-12-22 | UX-0 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `UX-0` (`9d46ff7..26ab4c8`: promotion of `docs/UI-UX-SPEC.md` `v2.2 -> v3.0` with stable `§§1–6` anchors + `## Appendix A` archive, `2A` 3-tier desktop/tablet/phone contract & touch-target precedence clause, `3A` `UX-1` desktop polish + `--audit-layout` + 11 pinned tests + upstream mutant overlaps, `docs/mockups/ui-v2-mockup.html` `L6–11` archival banner, `docs/AGENT-COMMANDS.md:117` & `docs/FIRST-PRINCIPLES-ROADMAP.md:96-97` version sync, and 1-hop `UX-1` handoff note), `complete_worker('UX-0')` verification, Elephant-owned 2-hop `UX-2`/`UX-3` sync notes, and friction-log triage.
- **Friction:** Zero code, header, scope, firewall, or contract drift across `9d46ff7..26ab4c8` (`complete_worker('UX-0')` passed `5/5` gates cleanly including `mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean`, `worker-log`, `graph-finalized` [`state: finalized`], and `ladderFirewallClean: true`, purging 14 `.agent/tmp/*UX-0*` files and building `artifacts/share/electron-canvas-UX-0-26ab4c8.html` `673,731 B`; `0` edits in `src/`, `scripts/`, `tests/`, `index.html`, `lessons/`, or `AGENTS.md`; mockup diff strictly `L6–11`; independent checks verified `1` `^## Appendix A` heading, `0/20` stale tokens before `Appendix A`, `40/40` positive checks, `headers:audit` `63` files `0` errors, `graph:docs -- --check` clean, `ladder validate` `56` phases `0` errors with `UX-0 DONE` / `UX-1 READY`, and `npm test` `56/56` files / `1,132/1,132` tests). One tiny internal cross-reference typo found in `docs/UI-UX-SPEC.md` `Appendix A.1` (`A.2 -> A.3` and `A.3 -> A.4`, plus adding historical `§5.4` alongside `§4.2, §5.5`), fixed in audit. Note on MCP tool serialization: `call_mcp_tool` collapsed a 50-item nested object array on `resolve_goldfish`, resolved cleanly by invoking `createRepoTools().ladderAction` directly via Node against `.agents/tools/repo-tools/src/core.mjs`.
- **Impact:** Zero edits to `src/`, `scripts/`, `tests/`, `index.html`, `lessons/`, or `AGENTS.md`; triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`) and `WORKER-LOG.md` (`1`) leaving `0` open entries across all three logs.
- **Workaround:** Fixed the 3 lines in `docs/UI-UX-SPEC.md` `Appendix A.1`, recorded Elephant-owned 2-hop `[Handoff Note]` sync entries on `UX-2` and `UX-3` via `scripts/ladder.ts note`, and recorded `Drift audit of UX-0: PASS` on `UX-0`.
- **Suspected cause:** Renumbering `Appendix A.2` to Retired Token Changelog shifted `A.3`/`A.4` by one relative to the `A.1` summary table.
- **Proposed fix:** Adopted directly in `docs/UI-UX-SPEC.md` (`Appendix A.1`), `docs/ladder/phases/UX-{0,2,3}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/UI-UX-SPEC.md` (`Appendix A.1`), `docs/ladder/phases/UX-{0,2,3}.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`


### 2026-12-23 | UX-1 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `UX-1` (`18513c6..44ee34b`: desktop CSS fixes `[hidden]`/`.layer-grid`/`#band-t1` `34 px`/`#scope-dock` `169 px`/`#teacher-drawer` `1280–1599 px` overlay, `#boot-loading-overlay` + `dataset.appReady`/`dataset.presetHash`, guided left chrome `#lesson-mission-card` + single `#prediction-card`, 40/40 `LessonStep.shortLabel`, callout non-vacuum keep-out union + `dataset.overlapsProtect`, leaf `src/ui/format.ts` + spaced `Hz` + off-screen PSU badge skip, Decision `1A` render-only P/N gate in `renderBandProfile`, scope `avgSteps` / `t=0` numeric readout / `Step N` tick offset, Decision `2A` `stripGpuHoverPlaceholder`, mechanical desktop `--audit-layout` checks `1`–`8` + 2 sanity checks in `scripts/cdp-visual-check.mjs`, `70/70` hardened mutation receipts), `complete_worker('UX-1')` verification, unloaded gate re-timing, 2-hop `UX-2` sync note, doc polish, and friction-log triage.
- **Friction:** Zero code, header, visual-audit, firewall, or mutation-gate drift across `18513c6..44ee34b` (`complete_worker('UX-1')` passed `6/6` gates cleanly including `mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`], and `graph-finalized` [`state: finalized`], purging `16` `.agent/tmp/*UX-1*` files and building `artifacts/share/electron-canvas-UX-1-44ee34b.html` `680,702 B`; all `8` hardened mutation reports anchored at `9d1b398` sum to `70/70 KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true`; independent unloaded re-timing verified `npm test` `57/57` files / `1,151/1,151` tests in `39.08 s` wall / `38.65 s` Vitest `<= 44 s` at load `0.86` and `npm run test:gpu:ci` `20/20` files / `139/139` tests in `90.57 s` wall / `89.95 s` Vitest `<= 100 s` at load `2.69`, confirming the Worker's `46–54 s` / `108 s` readings were shared-host load contention; `typecheck`, `headers:audit` `64` files `0` errors, `graph:docs -- --check`, `ladder validate` `56` phases `0` errors, `build`, and `0` surviving Chrome processes all green; visual inspection of `ux1-before-1920x1080.png` vs `ux1-after-1920x1080.png` and `ux1-after-1280x720.png` plus `ux1-after-audit.json` `ok: true` confirmed every desktop fix). Minor observations: (1) `docs/KNOWN-INCONSISTENCIES.md:76` wrote `"DEBT-06 stays open"` despite `DEBT-06` being `CLOSED` in §3; (2) `ux1-after-1280x720.png` (`736 px` `#center-column`) shows `#band-t1` `Redo` and `#scope-header` `Time/div` sitting slightly tight at the right edge (outside `UI-UX-SPEC.md §4.1`'s `1920×1080`-scoped checks `4`–`7`, noted for post-release polish); (3) `call_mcp_tool` again collapsed a 48-item nested array on `resolve_goldfish`, resolved via direct Node `createRepoTools().ladderAction`.
- **Impact:** Zero edits to `src/`, `index.html`, `scripts/`, `tests/`, or `lessons/`, preserving all `8` hardened mutation reports anchored at `9d1b398`; triaged `3/3` open friction entries across `WORKER-LOG.md` (`2`) and `GOLDFISH-LOG.md` (`1`), leaving `0` open entries across all three logs.
- **Workaround:** Polished `docs/KNOWN-INCONSISTENCIES.md:76`, reconciled `AGENTS.md` §1 (idle-host timing note) & §5 (`UI-UX-SPEC.md` §3.1 coarse/phone precedence per `G3-1`), added the `600 s` `worker:dsh` batch note to `docs/AGENT-COMMANDS.md`, appended the Elephant-owned 2-hop `UX-2` GPU-hover-slot note and `Drift audit of UX-1: PASS` note via `scripts/ladder.ts note`, and verified `0` open friction entries.
- **Suspected cause:** Shorthand in §2.4 row 76 conflating the retained `sampleBandProfile` fallback with an open §3 debt row; shared-host load contention during Worker gate runs; `600 s` bash foreground cap on `worker:dsh`.
- **Proposed fix:** Adopted directly in `docs/KNOWN-INCONSISTENCIES.md:76`, `AGENTS.md` §1 & §5, `docs/AGENT-COMMANDS.md`, `docs/ladder/phases/UX-{1,2}.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/KNOWN-INCONSISTENCIES.md:76`, `AGENTS.md` §1 & §5, `docs/AGENT-COMMANDS.md`, `docs/ladder/phases/UX-{1,2}.md`, `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`

### 2026-12-23 | DOCS-2 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (XHigh)
- **Task:** Drift audit of `DOCS-2` (`b886e20..70a4e26`: `scripts/ladder.ts` `CONFIG.requireRelease`/`allowedReleases`, horizontal-whitespace `[ \t]*(.*)$` `Release`/`Roadmap` parsing, `validateLadder` override, `scaffold --release/--roadmap`; `scripts/elephant-pack.ts:447`; pure `scripts/roadmap.ts` generating `docs/ROADMAP.md` and the `README.md` Mermaid block; `AGENTS.md:7`, `docs/llms.txt`, `.github/workflows/ci.yml`, `.graphifyignore`, and post-`GRAPH_REPORT.md` `scripts/graph-refresh.sh` hook; `tests/scripts/{roadmap,ladder-cli,graph-pipeline}.test.ts`), `complete_worker('DOCS-2')` verification, 2-hop `7A` sync note, and friction-log triage.
- **Friction:** Zero `src/` or `docs/FIRST-PRINCIPLES-ROADMAP.md` edits (`0` diff lines), `complete_worker('DOCS-2')` passed `5/5` gates (`mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean`, `worker-log`, `graph-finalized` [`state: finalized`]) with `ladderFirewallClean: true`, purging `14` scratch files and building `artifacts/share/electron-canvas-DOCS-2-70a4e26.html` (`680,704 B`). All `26/26` Goldfish FIX requirements landed cleanly (`47 of 56 phases done`, `24/31` user-facing, `23/25` engineering & infrastructure, `0` redaction/56-ID hits, `8 <= 15` Mermaid boxes, `headers:audit` `65` files `0` errors / `0` warnings, `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` `56` phases `0` errors, `build` green). Unloaded `npm test` (`58/58` files, `1,168/1,168` tests) ran in `44.06 s` Vitest / `44.49 s` wall at `loadavg 0.42` (`tests/scripts/roadmap.test.ts` itself took only `419 ms` isolated / `702 ms` parallel; `canvas-divergence` `37.8 s` + `mutation-runner` `33.5 s` dominate near the `44 s` ceiling). One live-test drift defect surfaced in `tests/scripts/roadmap.test.ts:413`: `expect(runRoadmap({ root: REPO_ROOT, check: true })).toEqual({ ok: true, stale: [], errors: [] })` asserted live on-disk freshness inside `npm test` (violating `G4-3`), which would fail `npm test` on any future public phase's `ladder start`/`done` before `npm run roadmap` runs.
- **Impact:** Zero edits to `src/` or non-script `tests/`; triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`) and `WORKER-LOG.md` (`1`), leaving `0` open entries across all three logs.
- **Workaround:** Narrowed `tests/scripts/roadmap.test.ts:413` to `expect(runRoadmap({ root: REPO_ROOT, check: true }).errors).toEqual([])` (preserving live metadata/target/marker validation while leaving on-disk freshness strictly to CI's `npm run roadmap -- --check`), appended Elephant-owned 2-hop `7A` sync note and `Drift audit of DOCS-2: PASS` note via `scripts/ladder.ts note`, and re-verified full gates.
- **Suspected cause:** `tests/scripts/roadmap.test.ts:413` combined live-ladder metadata validation with on-disk `stale` equality.
- **Proposed fix:** Adopted directly in `tests/scripts/roadmap.test.ts:413`, `docs/ladder/phases/{7A,DOCS-2}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `tests/scripts/roadmap.test.ts:413`, `docs/ladder/phases/{7A,DOCS-2}.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-23 | CI-2 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon
- **Task:** Drift audit of `CI-2` (`51c5c1c..fdcd5f9`: dual-channel 5-file `_site/` staging & fail-closed verifier `scripts/build-pages.{mjs,d.mts}`, local Intel Chrome smoke harness `scripts/smoke-pages.{mjs,d.mts}`, CI-gated `.github/workflows/pages.yml` + `tags: ['v*']` in `.github/workflows/ci.yml`, `_site/` ignores, `package.json` scripts, `docs/AGENT-COMMANDS.md`, `tests/scripts/{build-pages,graph-pipeline}.test.ts`, and 1-hop `REL-0` handoff note), `complete_worker('CI-2')` verification, visual screenshot review, and friction-log triage.
- **Friction:** Zero code, header, workflow, firewall, or spec drift across `51c5c1c..fdcd5f9` (`complete_worker('CI-2')` passed `6/6` gates cleanly: `mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean` [`0` diff lines in `src/` and tracked `index.html`], `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`], and `graph-finalized` [`state: finalized`], purging `16` `.agent/tmp/*CI-2*` files and building `artifacts/share/electron-canvas-CI-2-fdcd5f9.html` `680,702 B`; all `28/28` Goldfish FIX requirements verified in code, including PyYAML-parsed `ci.yml` + `pages.yml` [`PYYAML_OK`], strict pure-TS `YamlBlockParser` + `30` tests in `tests/scripts/build-pages.test.ts` [`827 ms`], `59/59` files / `1,198/1,198` tests in `45.18 s` Vitest / `45.63 s` wall at `loadavg 0.48 -> 4.06`, `typecheck`, `headers:audit` `65` files `0` errors / `0` warnings, `graph:docs -- --check`, `roadmap -- --check` [`48 of 56`, `25/31`, `v2.0 25/27`], `ladder validate` `56` phases `0` errors, `build`, `build:pages && build:pages -- --check`, and visual inspection of `artifacts/visual/pages-smoke/pages-{root,preview}-1280x720.png` + `/tmp/ec-ci2-smoke.log` [`ok: true`, `survivingChrome: 0`, `#top-bar` `44 px`, `/preview/` `26 px` amber banner cleanly above `#top-bar`, `14` lessons, WebGPU canvas rendered, `0` console errors]). One recurring workflow friction surfaced in `WORKER-LOG.md`: `ladder start CI-2` transitioned `READY -> IN_PROGRESS`, causing a pre-`done` `npm run roadmap -- --check` to fail until `npm run roadmap` synced `docs/ROADMAP.md` and `README.md`.
- **Impact:** Zero edits to `src/`, `index.html`, `.github/`, `scripts/`, or `tests/`; triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`, scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`1`, adopted → `worker-contract.md` item 7), leaving `0` open entries across all three logs.
- **Workaround:** Added the `npm run roadmap` sync rule around `ladder start`/`done` to `references/worker-contract.md` item 7, triaged both open log entries, and recorded the `Drift audit of CI-2: PASS` ladder note.
- **Suspected cause:** `docs/ROADMAP.md` and `README.md` reflect `IN_PROGRESS` immediately after `ladder start <ID>`, so pre-`done` `roadmap -- --check` fails unless preceded by `npm run roadmap`.
- **Proposed fix:** Adopted directly in `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` item 7, `docs/ladder/phases/CI-2.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` item 7, `docs/ladder/phases/CI-2.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-24 | REL-0 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon
- **Task:** Drift audit of `REL-0` Stages A + B (`531bec4..b10216e`: `AGPL-3.0-only` manifests/banners/`README.md`, 98-file SPDX coverage with `0` `src/` logic edits, `#agpl-source-notice` / `#webgpu-fallback-legal` + coarse/`<= 768 px` `48 px` CSS, commit-pinned banners & HTML stamping in `build-pages`/`build-singlefile`/`serve`/`package.json`, verbatim FSFE `FLA-2.0` `CLA.md` + `CLA-SIGNATURES.md` + `SECURITY.md` + `THIRD-PARTY-NOTICES.md` + `.github/PULL_REQUEST_TEMPLATE.md`, fork-safe merge-base `scripts/check-cla.mjs` + base-ref `cla-check` CI job, `scripts/audit-release.mjs` + `tests/scripts/release-hygiene.test.ts`, deletion of 46 retired `PHYS-0C-codefit`/`PHYS-0D-proto` dump files, 5-file PII/host-path redaction, and 1-hop Stage C/D runbook note on `7A`), independent gate verification, visual screenshot review, and friction-log triage.
- **Friction:** Zero code, header, legal-artifact, workflow, visual-layout, or firewall drift across `531bec4..b10216e`: `git diff -U0 531bec4..b10216e -- src/` contains strictly `51` `+// SPDX-License-Identifier: AGPL-3.0-only` insertions (`0` deletions, `0` logic edits); `LICENSE` diff is `0` bytes; `46` retired prototype files (`17` `PHYS-0C-codefit` + `29` `PHYS-0D-proto`) deleted; `verifyLadderFirewall(531bec4..b10216e, 'REL-0')` clean (`ladderFirewallClean: true`, `0` violations); `ec-worker-REL-0` tmux session closed with `0` surviving Chrome processes; `CLA.md` verbatim FSFE `FLA-2.0` hashes verified (§0 `a9355c4b...`, §§1–9 `efaf53b6...`, MIT attribution footer, strictly the `2` intended Stage C placeholders `[FIDUCIARY_LEGAL_NAME]` and `[PUBLIC_CONTACT_EMAIL]`); `.github/workflows/ci.yml` passes both PyYAML (`jobs: ['ci', 'cla-check', 'gpu-smoke']`) and `tests/scripts/build-pages.test.ts` `parseBlockYaml`; visual review of `artifacts/visual/rel-0-agpl-1920x1080.png` and `390x844.png` confirms zero desktop layout regression; independent gates all green: `typecheck` (exit `0`), `headers:audit` (`65` files, `0` errors / `0` warnings), `graph:docs -- --check` (exit `0`), `roadmap -- --check` (exit `0`), `ladder validate` (`56` phases, `0` errors, `0` cycles; `REL-0` held at `BLOCKED (Stage C/D operator sign-off)`), `node scripts/audit-release.mjs` (`0` findings, exit `0`), `node scripts/audit-release.mjs --stage-c` (exit `1` with strictly the `2` intended placeholder findings in `CLA.md` and `SECURITY.md`), `mutation-precheck` across all `16` active `docs/audits/*-mutants.json` specs (`171/171 OK`, `0 INVALID`), `build` / `build:pages` / `build:pages -- --check` / `build:single` (`dist/app.js` `896.8 kb`, `_site/{dist,preview/dist}/app.js` + `_site/{index,preview/index}.html` + `artifacts/share/electron-canvas-latest.html` `682,475 B` all carry preserved `/*! ... */` banners and commit-pinned `b10216e` links; `_site/` removed afterward), and unloaded `npm test` (`61/61` files, `1,225/1,225` tests, Vitest `43.89 s <= 44 s`, wall `44.77 s`, `loadavg 0.21 -> 4.56`). `complete_worker('REL-0')` is intentionally deferred until after operator-run Stage C/D closes `REL-0` to `DONE` (preserving `.agent/tmp/fla-2.0-*.txt` and `graphify-out/.graphify_update_status.json` `state: finalized` without mutating `REL-0` out of `BLOCKED`).
- **Impact:** Zero edits to `src/`, `index.html`, `scripts/`, `tests/`, `.github/`, `package.json`, or legal files; triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`, scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`1`, adopted → `b10216e`), leaving `0` open entries across all three logs.
- **Workaround:** None needed; recorded `Drift audit of REL-0 (Stages A+B): PASS` via `scripts/ladder.ts note REL-0` while keeping `REL-0` at `BLOCKED (Stage C/D operator sign-off)`.
- **Suspected cause:** N/A (clean Stage A+B pass; Goldfish search-root/slice ergonomics already routed to `TOOLS-3`).
- **Proposed fix:** Adopted directly in `docs/ladder/phases/REL-0.md` and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/ladder/phases/REL-0.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-24 | 7A | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon
- **Task:** Drift audit of `7A` (`67199f4..cb715d9`: `2.0.0` version bump in `package.json` + `package-lock.json`; `README.md` Live Demo badge, `## Try It in Your Browser` with `/` stable & `/preview/` dev links, late-2026 WebGPU guidance, preserved funding CTA, and generated `50/56` / `v2.0` `27/27` roadmap block; `CONTRIBUTING.md` with local setup, CI-aligned checks, `FLA-2.0` signing workflow, and no-copied-copyleft rule; `CITATION.cff` `1.2.0` with `0` email/ORCID keys; `CHANGELOG.md` `## [2.0.0]` with accurate 14-preset breakdown and Decision `6A` fallback-copy disclosure; `tests/scripts/ladder-mutation-gate.test.ts` `copyRealLadder()` `READY` reset + `Mutation Regression` strip; `tests/scripts/release-hygiene.test.ts` header update + strict pure-TS block-YAML parser + 5 packaging tests; `ladder done 7A` closeout), `complete_worker('7A')` verification, independent gate suite, and friction-log triage.
- **Friction:** Zero code, header, legal-artifact, schema, or firewall drift across `67199f4..cb715d9`: `git diff 67199f4..cb715d9 -- src/ index.html LICENSE CLA.md SECURITY.md` is `0` lines; commit contains strictly the `17` approved files; `docs/ladder/phases/8.1.md` stays untouched at `BLOCKED (6C, 7A)`; `ec-worker-7A` tmux session closed and `git tag -l` empty; `complete_worker('7A')` passed `6/6` gates (`mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`], `graph-finalized` [`state: finalized`, `0` unlabeled communities]), purging `16` `.agent/tmp/*7A*` files and building `artifacts/share/electron-canvas-7A-cb715d9.html` (`683,602 B`); `CITATION.cff` parses cleanly with PyYAML (`cff-version: 1.2.0`, `version: 2.0.0`, `license: AGPL-3.0-only`, `Przemyslaw Drewnowski` / `alias: Mepherotus`, live Pages URL, `0` email/ORCID keys); `docs/ladder/phases/UX-2.md` carries the Decision `6A` `G2-1` defer note for syncing `index.html:2373` and `src/ui/strings.ts:263`; independent gates all green: `typecheck`, `headers:audit` (`65` files, `0` errors / `0` warnings), `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`56` phases, `0` errors, `0` cycles; `DONE: 50`, `READY: 5`, `BLOCKED: 1`), `audit-release.mjs --stage-c` (`0` findings), `export:lessons` (`14` lessons, `0` diff), `build` (`896.8 kb`), `build:pages` + `--check` (`_site/` removed afterward), `build:single`, and unloaded `npm test` (`61/61` files, `1,232/1,232` tests, Vitest `42.65 s <= 44 s`, wall `43.20 s`, `loadavg 0.24 -> 4.06`).
- **Impact:** Zero edits to `src/`, `index.html`, `package.json`, `tests/`, or public docs; triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`, scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`1`, duplicate of `CI-2`), leaving `0` open entries across all three logs.
- **Workaround:** None needed; recorded `Drift audit of 7A: PASS` via `scripts/ladder.ts note 7A`.
- **Suspected cause:** N/A (clean v2.0.0 launch-packaging closeout).
- **Proposed fix:** Adopted directly in `docs/ladder/phases/7A.md` and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/ladder/phases/7A.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-26 | PHYS-4 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit of `PHYS-4` (`24a6f2f..5c7cf7d`: `D1`–`D3` in `src/webgpu/wgsl/renderShaders.ts`, `D4a`/`D4b` in `src/ui/bandProfile.ts`, canonical contact-polarity step restore + signed `#slider-voltage` mapping + Student-Mode `voltageRange` `[-8, 15]` on `f8-pn-diode` across `src/ui/{experiments,share,lessonExport,sessionController,app}.ts`, regenerated `lessons/f8-pn-diode.json` & `docs/generated/{MODULE-CONTRACTS,WGSL-INDEX}.md`, `D1`–`D7` tests & RTX `L08` contracts, `84/84` hardened mutation receipts, and `DEBT-16` closeout), `complete_worker('PHYS-4')` verification, Chrome `--audit-layout` & live `f8-pn-diode` visual verification, unloaded gate suite, sibling `UX-2` / `TOOLS-3` notes, doc sync, and friction-log triage.
- **Friction:** Zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `24a6f2f..5c7cf7d`: `complete_worker('PHYS-4')` passed `6/6` gates (`mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`], `graph-finalized` [`state: finalized`, `0` unlabeled communities]), purging `16` `.agent/tmp/*PHYS-4*` files and building `artifacts/share/electron-canvas-PHYS-4-5c7cf7d.html` (`688,104 B`); `git diff 24a6f2f..HEAD -- src/sim/ src/webgpu/stages/ index.html` and `git diff 5b6d0e1..5c7cf7d -- src/ tests/` are both `0` bytes, keeping all `9` hardened mutation reports (`PHYS-4` `8/8` + `6A-R` `7/7`, `6B` `5/5`, `6D` `6/6`, `PHYS-1B2` `12/12`, `PHYS-1C` `10/10`, `PHYS-2B` `18/18`, `PHYS-3` `12/12`, `UX-1` `6/6` = `84/84 KILLED`, `0 SURVIVED`, `0 INVALID`) non-stale at `5b6d0e1`; `tests/ui/phys4-polarity.test.ts` has `0` `readFile`/`readFileSync` calls; `headers:audit` (`65` files, `0` errors / `0` warnings), `typecheck`, `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`57` phases, `0` errors), `audit-release --stage-c` (`0` findings), `build` (`905.1 kb`), `npm test` (`62/62` files / `1,241/1,241` tests in `53.78 s` Vitest at `loadavg 0.33 -> 5.87`; `phys4-polarity.test.ts` `1.09 s`), and `npm run test:gpu:ci` (`20/20` files / `142/142` tests, `renderer.test.ts` `D1`–`D3` + 12 existing tests `614 ms`) all passed; Chrome `cdp-visual-check.mjs --audit-layout --label phys4-audit` passed `40/40` checks (`ok: true` across `1920x1080` and `1280x720`, `f8-pn-diode` `overlapsProtect: "0"` on step 0, `0` sidebar/step-pill overflow) and live Chrome `+13 V` / `0 V` / `-6 V` screenshots confirmed bright `Charge rho` space-charge widening, N-side `Donor (+)` uncovering, single-span amber `W_dep` widening, `[-8, 15]` Student-Mode bounds, Step 3 -> Flip (`-8.0 V`, pristine) -> Step 4 (`-6.0 V`, canonical polarity restored), and `0` surviving Chrome processes. Two minor workflow observations: (1) `.agents/tools/repo-tools/src/core.mjs` `hasWorkerCommit` matches `--grep=(<ID>)` on commits touching `README.md`, requiring Elephant pre-dispatch commits that sync `README.md` to omit parentheses around `<ID>` (routed to `TOOLS-3`); (2) sequential RTX `L08` `W_dep` measured `4.521 / 4.389 / 0.554 / 13.736` cells across steps `0..3` (clearing every contract with wide margin; recorded in `KNOWN-INCONSISTENCIES.md` §2.4c).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `9` hardened mutation reports anchored at `5b6d0e1`; triaged `2/2` open friction entries across `WORKER-LOG.md` (`1`, rejected: no friction) and `GOLDFISH-LOG.md` (`1`, scheduled → `TOOLS-3`), leaving `0` open entries across all three logs.
- **Workaround:** Omitted parentheses around `PHYS-4` on the pre-dispatch lock commit `24a6f2f` and scheduled the `hasWorkerCommit` pure-doc/roadmap exemption on `TOOLS-3`; reconciled `KNOWN-INCONSISTENCIES.md` (§1, §2.4, §2.4c, §2.5), `architecture.md`, and `UI-UX-SPEC.md`, and appended sibling `UX-2`, `TOOLS-3`, and `PHYS-4` notes via `scripts/ladder.ts note`.
- **Suspected cause:** `hasWorkerCommit` treats any `(<ID>)` commit touching non-`docs/ladder/` files (including `README.md` synced by `npm run roadmap`) as a Worker commit.
- **Proposed fix:** Adopted docs/notes directly in `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/ladder/phases/{PHYS-4,UX-2,TOOLS-3}.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`; `hasWorkerCommit` exemption scheduled → `TOOLS-3`.
- **Status:** adopted → `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/ladder/phases/{PHYS-4,UX-2,TOOLS-3}.md`, `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`


### 2026-12-26 | SEC-1 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon
- **Task:** Drift audit of `SEC-1` (`be96a0f..c49093c`: `src/ui/sanitizeHtml.ts`, pre-parse/pre-allocation & numeric-DoS payload bounds in `src/ui/share.ts`, `140x80` & creation-side cap alignment across `src/ui/{sessionController,storyboard,modals,app}.ts` & `index.html`, non-destructive rejected-storage preservation in `resolveStartupSession`, WebGPU `device.lost`/`uncapturederror` callbacks & `createGpuRecoveryController` + `#gpu-recovery-banner` across `src/webgpu/device.ts` & `src/ui/{modals,app}.ts`, `tests/ui/{sec1-resilience,share}.test.ts`, `56/56` hardened mutation receipts, `ladder done SEC-1` promoting `6C` to `READY`, roadmap & semantic graph sync), `complete_worker('SEC-1')` verification, independent gate suite, Intel Chrome CDP layout audit, doc sync, and friction-log triage.
- **Friction:** Zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `be96a0f..c49093c`: `complete_worker('SEC-1')` passed `6/6` gates (`mutation-report`, `debt-ledger` [`0 OPEN`], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations], `graph-finalized` [`state: finalized`]), purging `15` `.agent/tmp/*SEC-1*` files and building `artifacts/share/electron-canvas-SEC-1-c49093c.html` (`703,951 B`); protected-path diff (`src/sim/`, `src/webgpu/stages/`, `src/webgpu/wgsl/`, `src/webgpu/engine.ts`, `src/ui/experiments.ts`, `lessons/`) is `0` bytes; Commit 1 (`c052369`) contains strictly the `11` code/test/`index.html`/`docs/generated/` files, keeping all `7` hardened mutation reports anchored at `c052369` (`SEC-1` `12/12` + `6A-R` `7/7`, `6B` `5/5`, `6D` `6/6`, `UX-1` `6/6`, `PHYS-3` `12/12`, `PHYS-4` `8/8` = `56/56 KILLED`, `0 SURVIVED`, `0 INVALID`); independent unloaded gates all passed: `typecheck` (exit `0`), `npm test` (`63/63` files / `1,272/1,272` tests, Vitest `62.17 s` / wall `62.67 s`, `loadavg 0.42 -> 5.89`), `npm run test:gpu:ci` (`20/20` files / `142/142` tests, Vitest `106.15 s` / wall `106.82 s`, `loadavg 5.89 -> 4.76`), `headers:audit` (`66` files, `0` errors / `0` warnings), `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`62` phases, `0` errors, `0` cycles; `6C` auto-promoted `READY`), `audit-release --stage-c` (`0` findings), `build` (`dist/app.js 941.2 kb`), and Intel Chrome `cdp-visual-check.mjs --audit-layout --label sec1-audit` (`40/40` checks PASS, `ok: true`, `errors=0`, screenshots verified clean at `1920x1080` and `1280x720`).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `7` hardened mutation reports anchored at `c052369`; triaged `3/3` open friction entries across `WORKER-LOG.md` (`2`: `1` scheduled → `TOOLS-3`, `1` adopted) and `GOLDFISH-LOG.md` (`1`: scheduled → `TOOLS-3`), leaving `0` open entries across all three logs.
- **Workaround:** None needed; reconciled `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/llms.txt`, and `docs/KNOWN-INCONSISTENCIES.md`, appended `Drift audit of SEC-1: PASS` note via `scripts/ladder.ts note SEC-1`, and routed `graph-refresh.sh` Commit-1 staging and `goldfish-guard.mjs` negated-glob/`lessons/` root ergonomics to `TOOLS-3`.
- **Suspected cause:** N/A (clean post-Goldfish single-pass Worker execution).
- **Proposed fix:** Adopted docs/notes directly in `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/llms.txt`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/{SEC-1,TOOLS-3}.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/llms.txt`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/{SEC-1,TOOLS-3}.md`, `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`

### 2026-12-26 | PERF-2 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit of `PERF-2` (`ac13398..9958020`: `D1` circular `Float64Array(capacity)` `TimeSeriesRing` + `getSmoothedView` cached `O(N)` prefix-sum smoothing + binary-searched `Y-T` device-pixel column-envelope & `< 0.5 px` `X-Y`/ghost decimation + `ProbeManager.pruneToProbes` in `src/ui/probes.ts`; `D2` `refreshElectrodesFast` + `ElectrodeFastCache` in `src/sim/simState.ts`, `hitTestElectrodeFast` in `src/ui/painter.ts`, `OverlayRenderOptions.discoveredElectrodes` in `src/ui/overlay.ts`, and stationary pointermove dedup in `src/ui/workspaceEvents.ts`; `D3` `WeakMap`-cached `renderScopeLegend` in-place `Text.data` updates + `10 Hz` `syncScopeLegend` playback throttle; `D4` single per-frame `pollDiagnostics()`, non-rearming one-shot `flushDiagnostics()` paused/single-step settle, `createElectrodeGpuUploadTracker`, and `createFramePacer` `MAX_IN_FLIGHT_GPU_FRAMES = 3` + paused dirty latches in `src/ui/app.ts`; `tests/ui/perf2-loop.test.ts` + extended `probes`/`simState`/`painter`/`app` tests; `82/82` hardened mutation receipts; `ladder done PERF-2`, roadmap & semantic graph sync), `complete_worker('PERF-2')` verification, independent gate suite, Intel Chrome CDP layout & 4-threshold benchmark audit, doc sync, and friction-log triage.
- **Friction:** Zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `ac13398..9958020`: `complete_worker('PERF-2')` passed `6/6` gates (`mutation-report`, `debt-ledger` [`DEBT-19` `OPEN` on `UX-2`, `0` `PERF-2`-owned open rows], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations], `graph-finalized` [`state: finalized`]), purging `.agent/tmp/*PERF-2*` scratch artifacts and building `artifacts/share/electron-canvas-PERF-2-9958020.html` (`715,062 B`); protected-path diff (`src/webgpu/**`, `src/sim/pump.ts`, `src/sim/psu.ts`, `src/ui/experiments.ts`, `lessons/*.json`, `index.html`) is `0` bytes; Commit 1 (`9191e20`) contains strictly the `12` code/test/`MODULE-CONTRACTS.md` files (`0` `GRAPH_REPORT.md` leakage), keeping all `9` hardened mutation reports anchored at `9191e20` (`PERF-2` `6/6` + `6.0` `6/6`, `6D` `6/6`, `GPU-ONLY-2` `13/13`, `PHYS-1B1` `13/13`, `PHYS-3` `12/12`, `PHYS-4` `8/8`, `SEC-1` `12/12`, `UX-1` `6/6` = `82/82 KILLED`, `0 SURVIVED`, `0 INVALID`); independent gates all green: `headers:audit` (`66` files, `0` errors / `0` warnings), `typecheck` (exit `0`), `npm test` (`64/64` files / `1,291/1,291` tests, Vitest `48.85 s`, `loadavg 0.14 -> 5.07`), `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`64` phases, `0` errors, `0` cycles), `audit-release --stage-c` (`0` findings), `build` (`dist/app.js 967.1 kb`), `cdp-visual-check.mjs --audit-layout --label perf2-drift` (`40/40` checks PASS, `ok: true`, `errors=0`), and independent Intel `gen-12lp` Chrome CDP `1920x1080` `DPR 2` 4-threshold check (`4/4` PASS at `loadavg 0.09..0.16`: paused `Band` `diag` delta `0`, paused `Scope` `0` layouts & `6.31 ms/s` script `<= 15`, running `f10` Step 2 `8,192 + Ghost` `74.69 FPS` / `5.384 ms/frame <= 5.5` & `8.99` layouts/s `<= 15`, running `140x80` `refreshElectrodesFast` `0.0167 ms/frame <= 0.25`).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `9` hardened mutation reports anchored at `9191e20`; triaged `3/3` open friction entries across `WORKER-LOG.md` (`2`: `1` scheduled → `TOOLS-3`, `1` adopted → `9191e20`) and `GOLDFISH-LOG.md` (`1`: duplicate of `SEC-1` → scheduled → `TOOLS-3`), leaving `0` open entries across all three logs; preserved untracked `.claudeignore` untouched and kept `GRAPHIFY_NO_AUTO_REFRESH=1` active for `TOOLS-8` handoff.
- **Workaround:** None needed; reconciled `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/llms.txt`, and `docs/KNOWN-INCONSISTENCIES.md`, and recorded `Drift audit of PERF-2: PASS` via `scripts/ladder.ts note PERF-2`.
- **Suspected cause:** N/A (clean post-Goldfish single-pass `worker:dsh` execution).
- **Proposed fix:** Adopted docs/notes directly in `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/llms.txt`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/{PERF-2,TOOLS-3}.md`, and `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/llms.txt`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/{PERF-2,TOOLS-3}.md`, `docs/logs/{WORKER,GOLDFISH,ELEPHANT}-LOG.md`

### 2026-12-27 | TOOLS-8 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `TOOLS-8` (`136a806..01dedeb`: pluggable Gate-6 `CONFIG.graphProvider` adapter `GRAPH_PROVIDERS = ['codegraph+graphify', 'codegraph-only', 'codebase-memory-mcp', 'none']`, `SQLITE_MAGIC_BYTES`, `validateSqliteFile`, `resolveGraphProvider`, `evaluateGraphGate`, core-enforced MCP tamper rejection on `ladderAction`/`updateModelCapabilities`, and TDZ-safe `defaultRunLadder(root, env)` in `.agents/tools/repo-tools/src/core.{mjs,d.mts}`; `GRAPHIFY_NO_AUTO_REFRESH=1` child-env enforcement across `scripts/graph-semantic.mjs`, `scripts/graphify-daemon.mjs`, `scripts/graph-refresh.sh`, `package.json`, and `core.mjs`; `isProcZombie`/`isDaemon` `/proc/<pid>/stat` zombie rejection, strictly read-only `status()`, stale `.graphify-watch.pid` cleanup, and non-login NVM `codegraph` `PATH` fallback; tracked root `.claudeignore` + `.graphifyignore`/`OUTSIDE_GRAPH` exclusion; `tests/scripts/tools8-graph-provider.test.ts` `13` tests), `complete_worker('TOOLS-8')` verification, host Graphify daemon restart, independent gate suite, `TOOLS-3` interface handoff note, doc sync, and friction-log triage.
- **Friction:** Zero code, header, firewall, or mutation-gate drift across `136a806..01dedeb`: `complete_worker('TOOLS-8')` passed `6/6` gates (`mutation-report`, `debt-ledger` [`0` `TOOLS-8`-owned open rows], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations], `graph-finalized` [`state: finalized`]), purging `16` `.agent/tmp/*TOOLS-8*` scratch files and building `artifacts/share/electron-canvas-TOOLS-8-01dedeb.html` (`715,063 B`); protected-path diff (`src/`, `bench/`, `lessons/`, `index.html`, `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/index.mjs`, `docs/ladder/phases/TOOLS-3.md`) is `0` bytes, preserving `PERF-2`'s `82/82` hardened mutation reports anchored at `9191e20`; `.claudeignore` is tracked in git with `0` `.bak` or `SKILL.md` auto-refresh residue; host Graphify daemon restarted cleanly on the new `TOOLS-8` script (`pid 157094`); independent gates all green: `headers:audit` (`66` files, `0` errors / `0` warnings), `typecheck` (exit `0`), standalone `tools8-graph-provider.test.ts` (`13/13` passed, Vitest `3.68 s <= 5.0 s`, `loadavg 0.40`), full `npm test` (`65/65` files / `1,304/1,304` tests, Worker idle-start Vitest `52.92 s <= 60.0 s` at `loadavg 0.84 -> 5.88`, Elephant back-to-back Vitest `64.29 s` at `loadavg 2.61 -> 6.08`), `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`65` phases, `0` errors, `0` cycles), `build:pages` + `--check` (`ok: true`, `rootSource: v2.0.0`, `rootSha: eb77ac4`, `previewSha: 01dedeb`, `_site` removed; note `build:pages` requires `BypassSandbox: true` when `v2.0.0 != HEAD` because `.git/worktrees/` is read-only inside the sandbox), and `audit-release --stage-c` (`0` findings).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `9` hardened mutation reports anchored at `9191e20`; triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`: duplicate of `7A`/`CI-2`/`SEC-1` → scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`1`: scheduled → `TOOLS-3`), leaving `0` open entries across all three logs.
- **Workaround:** Ran `npm run build:pages` with `BypassSandbox: true` for `.git/worktrees/` creation, then ran `build:pages -- --check && rm -rf _site` inside the sandbox.
- **Suspected cause:** N/A (clean post-Goldfish single-commit `worker:dsh` execution).
- **Proposed fix:** Adopted docs/notes directly in `docs/AGENT-COMMANDS.md`, `docs/ladder/phases/{TOOLS-8,TOOLS-3}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/AGENT-COMMANDS.md`, `docs/ladder/phases/{TOOLS-8,TOOLS-3}.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-27 | PHYS-5 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Carbon (High)
- **Task:** Drift audit of `PHYS-5` (`93b648e..382f05f`: `1D-C` real-host upward-only $C^1$ Hermite band-offset collar `BAND_COLLAR_WIDTH` on `bound == 0u` excluding virtual `code 9` + clamped `faceTransitionDelta` across `src/webgpu/stages/push.ts`, `src/webgpu/stages/bonds.ts`, and `src/webgpu/evaluators.ts`; `DEBT-18` half-plane sign-transition rule in `recordCrossing` & `CrossingCounter.record` [`src/sim/diagnostics.ts`] + companion bound-carrier half-planes; `70x40` `buildMosfet70x40Planar8IonScene` `G0_planar_8ion` opt-in 6-job `npm run test:long:rtx:mosfet` in `tests/long/mosfet-70x40.test.ts` & `package.json`; `DEBT-20` warmed `V14` `MADM` + `madmCrossFaceBoundPolarization` subtraction; `DEBT-21` `0`-ULP D3D12 `DXC` WGSL single-call-site de-inlining + `25`-step FIFO-staged `runTier1BondsV14Job` & staggered `v14Costs`; `ADR-0005`/`0017`/`0018` December 2026 amendments; `143/143` hardened mutation receipts across `11` specs; `DEBT-17`/`18`/`20`/`21` closure; `ladder done PHYS-5` promoting `6C` to `READY`), `complete_worker('PHYS-5')` verification, independent gate suite, doc/skill reconciliation, and friction-log triage.
- **Friction:** Zero code, physics-boundary, header, ADR, firewall, or mutation-gate drift across `93b648e..382f05f`: `complete_worker('PHYS-5')` passed `6/6` gates (`mutation-report` [`11/11` specs, `143/143 KILLED`, `0 SURVIVED`, `0 INVALID` anchored at `8f1f764`], `debt-ledger` [`DEBT-17`, `DEBT-18`, `DEBT-20`, `DEBT-21` `CLOSED`; only `UX-2`-owned `DEBT-19` `OPEN`], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations], `graph-finalized` [`state: finalized`]), purging `.agent/tmp/phase-PHYS-5-*` and building `artifacts/share/electron-canvas-PHYS-5-382f05f.html`; protected-path diff (`src/ui/experiments.ts`, `lessons/*.json`, `src/ui/painter.ts`, `src/ui/bandProfile.ts`, `index.html`) and `git diff 8f1f764..382f05f -- src/ tests/` are both `0` bytes; Worker idle-host RTX gates passed (`test:long:rtx:mosfet` `6/6` in `158.11 s <= 380 s` at `loadavg 0.91 -> 0.08`: `rProbe = 24.11x`, `rExact = 19.00x`, `n_ch = 0 -> 1.538`, `V_gs(0 V) = -0.0296 V`, Step 3 `120.89%` Steady DC ON, `18/18` zero oxide leakage; `test:long:rtx` `77/77` / `126` jobs in `1,086.04 s <= 1,100 s` at `loadavg 0.04 -> 0.02`, with `V14` down from `264.5 s` to `4.4–15.6 s`/job; `test:gpu:ci` `20/146` in `77.75 s <= 100 s`; `test-gpu.sh` `33/248` in `210.18 s <= 240 s`); independent Elephant verification passed (`headers:audit` `0` errors, `typecheck`, `npm test` `65/65` files / `1,307/1,307` tests in `54.34 s`, `test:gpu:ci` `20/20` files / `146/146` tests, `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` `65` phases `0` errors [`DONE: 55`, `READY: 3 (6C, TOOLS-3, DOCS-3)`], `audit-release --stage-c` `0` findings, `build`). Two mid-phase Worker `BLOCKED` halts (`DEBT-20` `V14` `MADM` `t = 0` quantization and `DEBT-21` Windows D3D12 `DXC` 7-site nested-`3x3` WGSL inlining + `4,001` `V14` per-step `mapAsync` roundtrips) were registered in `KNOWN-INCONSISTENCIES.md` §3, verified in disposable PoCs, and closed in `fef1945` and `8f1f764`; transient startup CDP WebSocket disconnects (`gpu-session.mjs` `queryVendor` / `cdp-visual-check.mjs`) are scheduled on `TOOLS-3` and the D3D12 single-call-site WGSL stencil rule is codified in `webgpu-wgsl-engineering/SKILL.md`.
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `11` hardened mutation reports anchored at `8f1f764`; triaged `9/9` open friction entries across `GOLDFISH-LOG.md` (`1`, scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`8`: `4` adopted → `ac4a95e`/`fef1945`/`8f1f764`, `2` scheduled/duplicate → `TOOLS-3`, `1` duplicate of `SEC-1`, `1` rejected: no friction), leaving `0` open entries across all three logs.
- **Workaround:** De-inlined `WGSL_PUSH`/`WGSL_BONDS` stencil call sites with `0`-ULP `Object.is` identity (`8f1f764`) and scheduled bounded startup CDP WebSocket retries on `TOOLS-3`.
- **Suspected cause:** Windows D3D12 `DXC` expands multi-call-site nested `3x3` WGSL helpers super-linearly during parallel Chrome tab compilation (`~186 s` vs `~2 s` single-call-site).
- **Proposed fix:** Adopted docs, skill notes, and triage directly in `docs/adr/0005-non-particle-holes-as-bond-vacancies.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/AGENT-COMMANDS.md`, `.agents/plugins/electron-canvas/skills/{pic-semiconductor-physics,webgpu-wgsl-engineering}/SKILL.md`, `docs/ladder/phases/{PHYS-5,TOOLS-3}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/adr/0005-non-particle-holes-as-bond-vacancies.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/AGENT-COMMANDS.md`, `.agents/plugins/electron-canvas/skills/{pic-semiconductor-physics,webgpu-wgsl-engineering}/SKILL.md`, `docs/ladder/phases/{PHYS-5,TOOLS-3}.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-28 | 6C | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `6C` (`8e28dbc..b2a84c7`: `buildF9MosfetScene` promoting `70x40` `G0_planar_8ion` into `f9-mosfet-transistor` with `[V_channel, V_gs, I_DS]`, 4-step storyboard `V_DS = +6.0 V` / `V_GS = [0.0, +2.0, +7.0, +7.0] V`, `band -> scope(yt) -> scope(yt) -> scope(xy)`, `44/44` `SEC-1`-sanitized callouts & `<= 24`-char `shortLabel` strings in `src/ui/experiments.ts` + `lessons/*.json`; `26x13` `G0_planar_8ion` `mosfet` stamp prefab with fixed-offset `8`-ion P-Well & full-footprint `Vacuum` clearance in `src/ui/painter.ts`; `f9-mosfet-transistor` `--audit-layout` coverage in `scripts/cdp-visual-check.mjs`; `DEBT-22` `126 -> 123` `includeL10Mosfet` default deduplication, 3-seed `L10` sequential storyboard switching contract in `tests/long/lesson-contracts.test.ts`, and `0`-ULP `25`-frame FIFO `probeResults` helper `runFifoProbeWindow` in `tests/long/helpers/lessonContractsCollect.ts`; `docs/CURRICULUM-GEOMETRIES.md` Block C registry; `71/71` hardened mutation receipts across `8` specs; `ladder done 6C` promoting `SCI-1` to `READY`), `complete_worker('6C')` verification, independent gate suite, visual screenshot audit, doc reconciliation, and friction-log triage.
- **Friction:** Drift audit of 6C: PASS — zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `8e28dbc..b2a84c7`: `complete_worker('6C')` passed `6/6` gates (`mutation-report` [`8/8` specs, `71/71 KILLED`, `0 SURVIVED`, `0 INVALID` anchored at `dc5381d`], `debt-ledger` [`DEBT-22` `CLOSED`; only `UX-2`-owned `DEBT-19` `OPEN`], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations], `graph-finalized` [`state: finalized`]), purging `.agent/tmp/phase-6C-*` and building `artifacts/share/electron-canvas-6C-b2a84c7.html` (`726,028 B`); protected-path diff (`src/sim/**`, `src/webgpu/**`, `src/ui/app.ts`, `src/ui/bandProfile.ts`, `index.html`, `scripts/measure-core.ts`, `tests/gpu/sessionController.test.ts`) and `git diff dc5381d..b2a84c7 -- src/ tests/` are both `0` bytes; Worker idle-host RTX gates passed (`test:long:rtx:mosfet` `6/6` in `150.72 s <= 380 s` at `loadavg 1.12 -> 0.12`; `123`-job `test:long:rtx` `81/81` in `1,086.58 s` Vitest / `1,092.7 s` wall `<= 1,100 s` at `loadavg 0.11 -> 0.12`; `test:gpu:ci` `20/146` in `72.09 s <= 100 s`; `scripts/test-gpu.sh` `33/250` in `221.62 s <= 240 s`); independent Elephant verification passed (`export:lessons` `0` diff, `headers:audit` `66` files `0` errors, `typecheck`, `npm test` `65/65` files / `1,310/1,310` tests in `47.53 s`, `test:gpu:ci` `20/20` files / `146/146` tests in `74.74 s`, `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` `65` phases `0` errors [`DONE: 56`, `READY: 3 (SCI-1, TOOLS-3, DOCS-3)`], `audit-release --stage-c` `0` findings, `build` `980.1 kb`, and `cdp-visual-check.mjs --audit-layout --presets f8-pn-diode,f9-mosfet-transistor --label 6c-drift` `ok: true` with `6c-step0..3-1920x1080.png` & `6c-drift-{1920x1080,1280x720}.png` inspected clean). Two mid-phase Worker gate stops (`DEBT-22`: Run 1 `l10Mosfet` `400 + 600` seed-3 cold-start ramp + `+282 worker-s`, and Run 2 `9,013.9 worker-s` GPU compute saturation from duplicating `372.7 worker-s` `l10Mosfet` steady runs) were registered in `KNOWN-INCONSISTENCIES.md` §3, adjudicated with operator approval (`4fba0d7`, `a3e6874`), and closed in `dc5381d`.
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `8` hardened mutation reports anchored at `dc5381d`; triaged `5/5` open friction entries across `GOLDFISH-LOG.md` (`1`, duplicate → scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`4`: `3` adopted → `dc5381d`, `1` duplicate of `PHYS-5`/`SEC-1`), leaving `0` open entries across all three logs.
- **Workaround:** Deduplicated default `includeL10Mosfet` (`126 -> 123` default jobs) while asserting zero-extra-job 3-seed `L10` sequential storyboard switching on `allStepSummaries` and sharing `0`-ULP `25`-frame FIFO `probeResults` staging (`runFifoProbeWindow`) across four pure-DC runners (`dc5381d`).
- **Suspected cause:** Stage 1A Dawn PoC measured `runL10MosfetSeed` before `makeMosfet70x40Session` re-seeded `session.state = buildSimState(...)`, and the 8-worker RTX 3070 Laptop GPU pool was GPU-throughput saturated (`9,013.9 worker-s / 8 = 1,126.7 s` floor) when `372.7 worker-s` of steady `L10` runs were duplicated alongside `test:long:rtx:mosfet`.
- **Proposed fix:** Adopted docs, notes, and triage directly in `AGENTS.md`, `docs/AGENT-COMMANDS.md`, `docs/llms.txt`, `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/6C.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `AGENTS.md`, `docs/AGENT-COMMANDS.md`, `docs/llms.txt`, `docs/architecture.md`, `docs/UI-UX-SPEC.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/6C.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`


### 2026-12-28 | UX-2 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `UX-2` (`cda76fc..b58448c`: `DEBT-19` separable Yee-node `WGSL_RENDER_VOLTAGE_PREPASS` [`convolveVoltageX`/`convolveVoltageY`, `4/8` storage buffers, `idx >= nNodes` tail guard, verbatim `PHYS-4` `D2`] + 1-bilinear-fetch `WGSL_RENDER_GRID` [`5/8` storage buffers, `25%` vacuum opacity cap, Silicon-tinted dopant tiles]; `RenderUniforms.zoomRel` byte `56` [`f32[14]`] gating `>= 2.5x` `⊕`/`⊖` dopant glyphs [`radius = 0.175`, `alpha = 0.58 / 0.24`, `D3` `ratioRed > 1.8`] and E-field zoom stride + conductor/floor culling; `#00E5FF` `1.25 * vTh` thermal tails; standalone zero-stall `GpuHoverSampler` [`src/webgpu/hoverTelemetry.ts`, `3/8` storage buffers, 16-byte `[phi, eMag, cellI, cellJ]` 2-slot `MAP_READ` ring, busy-ring retry, epoch-safe `rebindState`/`destroy`, `shouldPollHover` `0` paused-idle polls] + live `BrowserApp.updateHoverStatusBar`; `12` tightened desktop `cameraRect`s + 44-step pad-framing lint [`13`-step allowlist, `L02` `stepIndex 2` `99/99`] + `32/32` `storyboard.test.ts` steps `overlapsProtect = 0`; Folds A–C [`syncGridBadges`, `Medium 1:4 (25%)`, `formatSaveJsonToast`] & `7A` Decision `6A`; `scripts/roadmap.ts` `redactPublicSummary`; `87/87` hardened mutation receipts across `11` specs; `DEBT-19` closure leaving `0` open §3 tech-debt rows repo-wide; `ladder done UX-2` promoting `UX-3` to `READY`), `complete_worker('UX-2')` verification, independent gate suite, Intel Chrome CDP `--audit-layout` visual verification, doc reconciliation, and friction-log triage.
- **Friction:** Drift audit of UX-2: PASS — zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `cda76fc..b58448c`: `complete_worker('UX-2')` passed `6/6` gates (`mutation-report` [`11/11` specs anchored at `e7be6e6`: `UX-2` `8/8` + `6A-R` `7/7`, `6B` `5/5`, `6C` `7/7`, `6D` `6/6`, `PERF-2` `6/6`, `PHYS-1B2` `12/12`, `PHYS-1C` `10/10`, `PHYS-4` `8/8`, `SEC-1` `12/12`, `UX-1` `6/6` = `87/87 KILLED`, `0 SURVIVED`, `0 INVALID`], `debt-ledger` [`DEBT-19` `CLOSED`, `0` open §3 tech-debt rows repo-wide], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations], `graph-finalized` [`state: finalized`]), purging `15` `.agent/tmp/phase-UX-2-*` files and building `artifacts/share/electron-canvas-UX-2-b58448c.html` (`747,346 B`); protected-path diff (`src/sim/**`, `src/webgpu/stages/**`, `src/webgpu/state.ts`, `src/webgpu/engine.ts`, `src/webgpu/layout.ts`) and `git diff e7be6e6..b58448c -- src/ tests/` are both `0` lines; Worker Intel `gen-12lp` `1920x1080` `DPR 2` `DEBT-19` benchmark cleared `<= 1.5x` across all 4 modes (`OFF` `16.51 ms`, `R=3 pot` `16.75 ms` `1.014x`, `R=3 rho` `15.89 ms` `0.963x`, `R=8 pot` `16.13 ms` `0.977x`, `R=8 rho` `14.89 ms` `0.902x`) and full `scripts/test-gpu.sh` passed `260/260` in `225.1 s <= 240 s`; independent Elephant verification passed: `export:lessons` (`0` diff in `lessons/`), `headers:audit` (`67` files, `0` errors / `0` warnings), `typecheck`, `npm test` (`66/66` files / `1,317/1,317` tests in `45.85 s`), `npm run test:gpu:ci` (`21/21` files / `156/156` tests in `72.89 s <= 100 s`, `loadavg 3.31 -> 4.95`), `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`65` phases, `0` errors; `UX-3` auto-promoted `READY`), `audit-release --stage-c` (`0` findings), `build` (`dist/app.js 1008.3 kb`), and Intel Chrome `cdp-visual-check.mjs --audit-layout --presets f1-materials-first-principles,f2-field-before-flow,f1-wide-vs-narrow,f4-capacitor,f5-inductor,f8-pn-diode,f9-mosfet-transistor,f10-rc-lowpass,f11-rc-highpass --label ux2-drift` (`ok: true`, `errors=0`, `ux2-drift-{1920x1080,1280x720}.png` visually verified clean).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `11` hardened mutation reports anchored at `e7be6e6`; triaged `4/4` open friction entries across `GOLDFISH-LOG.md` (`1`, duplicate → scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`3`: `1` adopted → `e7be6e6` + `TOOLS-3`, `1` duplicate of `6C`/`PHYS-5`, `1` rejected: no friction), leaving `0` open entries across all three logs.
- **Workaround:** None needed (`ec-worker-UX-2` added `redactPublicSummary` in `scripts/roadmap.ts` during Commit 1 to strip internal `DEBT-19` token from public `ROADMAP.md` without touching `docs/ladder/`).
- **Suspected cause:** N/A (clean single-pass `worker:dsh` execution after Cross-Family Claude Goldfish `48/48` `FIX` lock).
- **Proposed fix:** Adopted docs, notes, and triage directly in `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/ladder/phases/UX-2.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/ladder/phases/UX-2.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-28 | UX-3 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `UX-3` (`1ee1467..51953e3`: 3-tier responsive layout in `index.html` [`<= 768 px` phone `#workspace-shell` flex column `390 px` canvas, `5`-tab `#mobile-tab-bar` + `<= 60vh` `overflow-y: auto` sheets `#mobile-guide-sheet`/`#panel-params`/`#panel-brushes`, `#mobile-step-bar`, `#mobile-overflow-menu`, default-collapsed `#scope-dock`; `769–1279 px` tablet overlay drawers `--lw/--tw/--rw: 0px` + `#drawer-scrim` + `769–1023 px` narrow-tablet overflow menu; `>= 1280 px` desktop with Fold D zero-clipping; unconditional `>= 47.5 px` phone/coarse touch rules placed after untouched AGPL block]; exported responsive helpers in `src/ui/app.ts`; hardened multi-touch `PINCH` stroke cancellation, touch-deferred stamp/Switch/PSU commits, probe-drag pinch persistence, 3rd+ touch guards, and `24 CSS px` touch probe drag in `src/ui/workspaceEvents.ts`; `5`-viewport + CDP touch-gesture `--audit-layout` in `scripts/cdp-visual-check.mjs`; `tests/ui/{ux3-mobile,workspaceEvents}.test.ts` & `tests/scripts/cdp-visual-check.test.ts`; `48/48` hardened mutants across `6` specs anchored at `3697959`; `v2.1` `7/7` phases `DONE` and `SCI-1` auto-promoted to `READY`), `complete_worker('UX-3')` verification, independent gate suite, 5-viewport Intel Chrome visual inspection, doc reconciliation, and friction-log triage.
- **Friction:** Drift audit of UX-3: PASS — zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `1ee1467..51953e3`: Run 1 `ec-worker-UX-3` (`worker:dsh`, `deepseek-flash`) halted at `W2_IMPL_IN_PROGRESS` right after passing `112/112` CDP audit checks due to `dsh: QUOTA: Insufficient Balance`; per operator decision (Option 2), a resumed Antigravity `gemini-helium-xhigh` Worker (`05e4be14-eb93-4765-b5fd-99145564eb69`) completed Commit 1 (`3697959`), all `6` hardened mutation reports (`48/48 KILLED, 0 SURVIVED, 0 INVALID`), `graph:semantic` (`finalized`), and Commit 2 (`51953e3`) without reverting any edits. `complete_worker('UX-3')` passed all gates (`mutation-report`, `debt-ledger` [`0` open §3 tech-debt rows repo-wide], `src-clean`, `worker-log`, `ladder-firewall` [`ladderFirewallClean: true`, `0` violations, independently confirmed via `git diff 1ee1467..HEAD -- docs/ladder/`], `graph-finalized` [`state: finalized`]), purging `15` `.agent/tmp/phase-UX-3-*` files and building `artifacts/share/electron-canvas-UX-3-51953e3.html` (`769,522 B`); protected-path diff (`src/sim/**`, `src/webgpu/**`, `src/ui/experiments.ts`, `lessons/*.json`) and `git diff 3697959..51953e3 -- src/ tests/` are both `0` lines; independent Elephant verification passed: `headers:audit` (`67` files, `0` errors / `0` warnings), `typecheck`, `npm test` (`67/67` files / `1,334/1,334` tests in `46.84 s`), `npm run test:gpu:ci` (`21/21` files / `156/156` tests in `73.60 s` wall / `72.99 s` Vitest `<= 100 s`, `loadavg 3.83 -> 4.48`), `graph:docs -- --check`, `roadmap -- --check` (`58/65` done, `v2.1` `7/7` done), `ladder validate` (`65` phases, `0` errors, `0` cycles; `SCI-1` auto-promoted `READY`), `audit-release --stage-c` (`0` findings), `build` (`dist/app.js 1.0mb`), `build:pages` + `--check` (`ok: true`, `rootSha: eb77ac4`, `previewSha: 51953e3`, `_site` removed), and Intel Chrome `cdp-visual-check.mjs --audit-layout --label ux3-drift` (`112/112` checks PASS, `0` errors, `0` warnings; CDP pinch `184% -> 461%` pristine, `v1.a` probe drag `5.122` sites at `184%`, all `5` screenshots `ux3-drift-{1920x1080,1366x768,1280x720,1024x768,390x844}.png` visually verified clean).
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `6` hardened mutation reports anchored at `3697959`; triaged `3/3` open friction entries across `GOLDFISH-LOG.md` (`1`, duplicate → scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`2`: `1` `#scope-avg-select` polish scheduled → `UX-4`, `1` rejected: no friction), leaving `0` open entries across all three logs.
- **Workaround:** Switched resumed `W2_IMPL_IN_PROGRESS` Worker cleanly from `dsh` to Antigravity `gemini-helium-xhigh` after operator approval following DeepSeek API balance exhaustion.
- **Suspected cause:** DeepSeek API account balance exhausted during `worker:dsh` Step 4.6 (`QUOTA: Insufficient Balance`).
- **Proposed fix:** Adopted docs, notes, and triage directly in `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/ladder/INDEX.md`, `docs/ladder/phases/{UX-3,UX-4}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/ladder/INDEX.md`, `docs/ladder/phases/{UX-3,UX-4}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-30 | SCI-1 | minor | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `SCI-1` (`16c611c..79e19de`: 7 scientific transparency and lesson-copy calibrations across `src/ui/experiments.ts` + `lessons/*.json` [`L10` verified clean and untouched], normalized 2D PIC units & `coreRepulsion` `Safe: 0.2 – 6.0` in `src/ui/strings.ts` + `index.html`, typed `13`-row `PIC_SCALING_ROWS` & `4 + 9` `MODEL_BOUNDARY_SUMMARY` rendered idempotently via DOM-safe `populateWhyWorldDialog` in `src/ui/modals.ts` into phone-safe `#dialog-why-world[open]` + `.pic-table-scroll` preserving the untouched first-match AGPL touch-CSS block, closed `7`-file comment-only sweep with lockstep `tests/ui/app.test.ts:843`, and `ladder done SCI-1` promoting `UX-4` to `READY`), `complete_worker('SCI-1')` verification, independent gate suite, visual screenshot audit, doc reconciliation, and friction-log triage.
- **Friction:** Drift audit of SCI-1: PASS — zero physics/shader logic drift, ladder-firewall drift, visual-layout drift, or mutant regression across `16c611c..79e19de`: `complete_worker('SCI-1')` passed `6/6` gates (`mutation-report` [`Mutation Regression: none`], `debt-ledger` [`0` open §3 rows], `src-clean`, `worker-log`, `ladder-firewall` [`0` violations], `graph-finalized` [`state: finalized`]), purging `.agent/tmp/phase-SCI-1-*` and building `artifacts/share/electron-canvas-SCI-1-79e19de.html` (`785,495 B`); `src/sim/` & `src/webgpu/` diffs are `100%` comment/JSDoc-only (`0` touches in `src/webgpu/stages/`, WGSL struct offsets/strides preserved verbatim); `lessons/*.json` key-diff verified strictly allowed copy keys across `7` files (`0` `presetHash`); all `42/42` Goldfish `FIX` contracts verified in live code; `25`-spec mutant snippet check verified `257 OK / 16 pre-existing retired INVALID` (`GPU-ONLY-3: 12`, `VER-5F: 4`, `0` regressions); independent gates passed (`export:lessons` `0` diff, `typecheck`, `npm test` `67/67` / `1,341` in `54.62 s` [`loadavg 0.35 -> 5.23`], `wgsl-check` `11/11` `0` errors, `test:gpu:ci` `21/21` / `156` in `78.85 s <= 100 s` [`loadavg 1.44 -> 4.62`], `graph:docs --check`, `roadmap --check`, `ladder validate` `65` phases `0` errors [`DONE: 59`, `READY: 3 (UX-4, TOOLS-3, DOCS-3)`], `audit-release --stage-c` `0` findings, `build` & `build:pages --check` OK, `cdp-visual-check --audit-layout` `112/112` PASS / `0` errors, and `5`-viewport open-dialog `#dialog-why-world` CDP check with visually verified `1920x1080` & `390x844` PNGs showing `0` overflow, `13` rows, and `48×48 px` phone targets). One minor defect caught during independent `headers:audit`: `src/ui/strings.ts:7` backticked non-exported `DEFAULT_WORLD` inside `@scope` (`SCOPE-SYMBOL-MISSING DEFAULT_WORLD`, `1` warning); fixed in Stage 5 (`canonical world defaults`, `2`-char comment-only diff) bringing `headers:audit` to `67 files, 0 errors, 0 warnings`.
- **Impact:** Resolved the `1` `headers:audit` `@scope` warning with a `2`-char JSDoc comment edit in `src/ui/strings.ts:7` (`0` runtime/code impact, `0` mutants affected); triaged `2/2` open friction entries across `GOLDFISH-LOG.md` (`1`, duplicate → scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`1`, rejected: no friction), leaving `0` open friction entries across all three logs.
- **Workaround:** None.
- **Suspected cause:** `scripts/audit-headers.ts` flags any backticked identifier in `@scope` that is not exported by the file; `core.mjs` `nonPhysicsPhase` omits `SCI-` and `SEARCH_ROOTS` omits `lessons/`.
- **Proposed fix:** Adopted `@scope` fix, doc reconciliation, `TOOLS-3` note, and friction triage directly in `src/ui/strings.ts`, `docs/UI-UX-SPEC.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/generated/MODULE-CONTRACTS.md`, `docs/ladder/phases/TOOLS-3.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `src/ui/strings.ts`, `docs/UI-UX-SPEC.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/architecture.md`, `docs/llms.txt`, `docs/generated/MODULE-CONTRACTS.md`, `docs/ladder/phases/TOOLS-3.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`

### 2026-12-30 | UX-4 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `UX-4` (`1d66698..5d4a428`: standalone zero-CPU-solver `src/ui/fallbackExplorer.ts` mounted by `renderWebGpuDiagnostic` [`src/ui/modals.ts`] as sibling `<section id="fallback-explorer">` after `.fallback-box` preserving `audit-release.mjs` non-greedy `.fallback-box` regex, untouched first-match AGPL touch CSS block, and `ALLOWED_SITE_FILES` `5`-file budget, stamping `dataset.webgpuFallback = '1'` without `dataset.appReady`, routing null `canvas.getContext('webgpu')` through `showWebGpuDiagnostic`, rendering static y-up 2D Canvas circuit previews with cumulative `cellPatches`, signed `sourceVoltage` contacts, boolean-guarded `switchClosed`, ordinal probes, `sanitizeInlineHtml` callouts, and interactive predictions across all `14` presets; `5`-tier `<optgroup>` `populateExperimentSelect` on `#experiment-select` and `#fallback-preset-select`; dismissible `#entry-banner` persisted exclusively in `ENTRY_BANNER_DISMISSED_KEY` leaving `STORAGE_KEY`/`LAST_PRESET_KEY`/`createPreviewStoragePlugin` untouched; pure `ViewportCamera.setReducedMotion`/`isReducedMotion` instant snap wired to `prefersReducedMotion(window)` + CSS reduced motion; `.sr-only` `#a11y-live-announcer` for user-initiated step transitions and predictions + `aria-current="step"` on active `.step-pill`; widened `#scope-avg-select` `170px`/`180px` & fine-pointer `>= 1600px` `.callout-card` `360px` within `UI-UX-SPEC.md` §3.3.1; `docs/UI-UX-SPEC.md` §4.4 two-background WCAG 2.1 + Machado CVD contrast audit with `0` hex changes; `--audit-layout` `119/119` & `--audit-fallback` `6/6` in `scripts/cdp-visual-check.mjs`; `56/56` hardened mutants across `7` specs anchored at `b657e6e`; and `ladder done UX-4` promoting `6E` to `READY`), `complete_worker('UX-4')` verification, independent gate suite, 7-PNG visual inspection, doc reconciliation, downstream `6E` note, and friction-log triage.
- **Friction:** Drift audit of UX-4: PASS — zero code, physics-boundary, header, visual-layout, firewall, or mutation-gate drift across `1d66698..5d4a428`: `complete_worker('UX-4')` passed all `5` gates (`mutation-report`, `debt-ledger` [`0` open §3 rows repo-wide], `src-clean`, `worker-log`, `graph-finalized` [`state: finalized`]) with `ladderFirewallClean: true` (`0` violations), purging `13` `.agent/tmp/phase-UX-4-*` files and building `artifacts/share/electron-canvas-UX-4-5d4a428.html` (`810,186 B`); hard invariance boundary diff (`src/sim/**`, `src/webgpu/**`, `src/ui/{experiments,sessionController,share,probes,bandProfile,overlay,painter,workspaceEvents}.ts`, `lessons/`, `scripts/build-pages.mjs`) and `git diff b657e6e..5d4a428 -- src/ tests/ index.html scripts/` are both `0` lines; all `7` hardened mutation reports (`UX-4` `8/8`, `PERF-2` `6/6`, `PHYS-4` `8/8`, `SEC-1` `12/12`, `UX-1` `6/6`, `UX-2` `8/8`, `UX-3` `8/8` = `56/56 KILLED`, `0 SURVIVED`, `0 INVALID`, `srcTreeClean: true`) anchor cleanly at `b657e6e`; independent Elephant gates all green (`headers:audit` `68 files, 0 errors, 0 warnings`, `typecheck`, `npm test` `68/68` files / `1,350/1,350` tests in `54.01 s` [`loadavg 0.31 -> 5.10`], `graph:docs -- --check`, `roadmap -- --check` [`60/65` done, `v2.2` `2/4` done], `ladder validate` [`65` phases, `0` cycles], `audit-release.mjs --stage-c` [`0` findings], `build` [`dist/app.js 1.1mb`], `build:pages --check` [`5` files, `_site` removed]); visually verified all `7` Worker PNGs (`artifacts/visual/ux4-layout/ux4-layout-{1920x1080,1366x768,1280x720,1024x768,390x844}.png` [`119/119` checks, `0` errors] and `artifacts/visual/ux4-fallback/ux4-fallback-{1920x1080,390x844}.png` [`6/6` checks, `0` errors, `0` small controls at `390×844`]) confirming unclipped `'Smooth (512 steps)'`, slim `33 px` desktop / `74.8 px` phone `#entry-banner`, and full readable fallback explorer. Added downstream `6E` handoff note to switch `runFallbackAudit`'s stepless preset check (`scripts/cdp-visual-check.mjs`) from `'f3-energy-through-field'` to `'sandbox-editor'` once `6E` adds storyboard steps to `f3`.
- **Impact:** Zero edits to `src/` or `tests/`, preserving all `7` hardened mutation reports anchored at `b657e6e`; triaged `3/3` open friction entries across `GOLDFISH-LOG.md` (`1`, duplicate → scheduled → `TOOLS-3`) and `WORKER-LOG.md` (`2`: `1` adopted → `b657e6e`, `1` rejected: no friction), leaving `0` open entries across all three logs.
- **Workaround:** None needed (clean first-pass `worker:agy` `gemini-helium-xhigh` execution after Cross-Family Claude Goldfish `26/26` `FIX` lock).
- **Suspected cause:** N/A.
- **Proposed fix:** Adopted docs, downstream `6E` handoff note, and friction triage directly in `docs/architecture.md`, `docs/llms.txt`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/{UX-4,6E}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/architecture.md`, `docs/llms.txt`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ladder/phases/{UX-4,6E}.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`


### 2026-12-30 | DOCS-3 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `DOCS-3` (owner-approved `Checkpoint DOCS-3-1` REJECT on automated `npm run roadmap -- --sync-github` 1-issue-per-phase mirroring; `0` Worker commits, `0` follow-up sync phases) and Stage 1B ladder-only persistence of in-tree `TOOLS-3` -> `TOOLS-3B` (`Release: internal`, Option 2 split), `DOCS-4` upstream alignment (`BLOCKED (6E, TOOLS-3B)`), and Option A5-2 `UX-2.md:6` public `* **Roadmap:**` scrub (`40/40` non-`internal` phases clean).
- **Friction:** Drift audit of DOCS-3: PASS — `DOCS-3` closed cleanly as a `0`-Worker decision phase (`docs/ROADMAP.md` and `README.md` remain the single deterministic roadmap source; GitHub Issues stay dedicated to community bug reports and `6E`'s `community-experiment.yml`; milestones `v2.0.0`, `v2.1.0`, `v2.2.0` track via git tags and GitHub Releases). Stage 1B persisted in-tree `TOOLS-3` (Workstreams A–D, `24` files, `< 100` tasks) -> `TOOLS-3B` (Workstream E `docs/ELEPHANT-LADDER-ARCHITECTURE.md` + discovery hooks, `4` files, `< 40` tasks), tightened `B7` (`docs/audits/*-mutants.json` fail-closed on every phase including `TOOLS-*`), and scrubbed `DEBT-19` from `docs/ladder/phases/UX-2.md:6` with `0` edits to `src/`, `lessons/`, `scripts/`, `.agents/`, `tests/`, `index.html`, `CLA.md`, `LICENSE`, or `package.json`.
- **Impact:** None (`0` code/test edits; `0` Goldfish or Worker dispatches per operator Stage 1B stop boundary).
- **Workaround:** None.
- **Suspected cause:** N/A.
- **Proposed fix:** None further (`0` open friction entries across `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`).
- **Status:** closed

### 2026-12-30 | 6E, DOCS-4, 8.1, 8.1B | none | spec
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Ladder-only persistence pass (`V1`–`V5` Dawn solver-audit calibrations) updating `6E` (`0`-ULP batched warmup/FIFO RTX headroom, `'sandbox-editor'` `runFallbackAudit` pin, `docs/EDUCATOR-GUIDE.md` 2D/scaled-PIC physics briefing, closed `DOCS-3` block-YAML template rule) and `DOCS-4` (Step-1-anchored 5-point Yee Gauss vs. 9-point `phi` stencil-separation oracle, `70x40` vs. `140x80` `f5-inductor` Mur + 4-Yee-cell `Bz`-sponge truncation benchmark, dimensionless 2D / scaled-`c` / `0.22`-site collar / ROUP bath reference table), splitting `v3.0` `8.1` (`L11` JFET + `L09` NPN BJT + zero-WGSL `(padMeta flags & 2u) == 0u` active-reservoir Ohmic control routing) -> scaffolded `8.1B` (`L14` bistable flip-flop + `L15` RC astable multivibrator + Stage 0 `|dV_out / dV_in| > 1.5` gate-charge closure and `d >= 3..4` MIM pre-breakdown layout), and registering `DEBT-23` (`8.1`) and `DEBT-24` (`8.1B`) in `docs/KNOWN-INCONSISTENCIES.md` §3.
- **Friction:** None — `scaffold 8.1B`, `debt add DEBT-23`, `debt add DEBT-24`, and `npm run roadmap` updated the `67`-phase DAG and §3 ledger cleanly with `0` edits to `src/`, `tests/`, `scripts/`, `lessons/`, `CLA.md`, or `.agents/`.
- **Impact:** None (`0` code/test/lesson diffs; `0` phase status transitions or agent dispatches).
- **Workaround:** None.
- **Suspected cause:** N/A.
- **Proposed fix:** Adopted solver-audit calibrations and `8.1` -> `8.1B` split directly in `docs/ladder/phases/{6E,DOCS-4,8.1,8.1B}.md`, `docs/ladder/INDEX.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ROADMAP.md`, and `README.md`.
- **Status:** adopted → `docs/ladder/phases/{6E,DOCS-4,8.1,8.1B}.md`, `docs/ladder/INDEX.md`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/ROADMAP.md`, `README.md`

### 2026-12-30 | TOOLS-9 | none | spec
- **Agent:** elephant · Antigravity / Gemini 4 Neon (XHigh)
- **Task:** Ladder-only spec persistence pass (`Release: internal`) scaffolding and authoring `Phase TOOLS-9` (`Active/Solved Split for Known Inconsistencies, Tech-Debt Ledger & Friction Logs`) strictly between `TOOLS-3` (`READY`, `Code-fit pass 2026-12-30` preserved) and `TOOLS-3B` (`BLOCKED (TOOLS-3, TOOLS-9)` -> `DOCS-4`), updating `docs/ladder/INDEX.md`, appending the coupled downstream `[Handoff Note]` on `TOOLS-3B`, and verifying roadmap and release-hygiene gates.
- **Friction:** None — baseline ground-truth inspection measured `635,287 B` (`3,065` lines) across `docs/KNOWN-INCONSISTENCIES.md` (`116,460 B`, `2` `OPEN` / `25` `CLOSED` `§3` rows) and `docs/logs/{ELEPHANT,GOLDFISH,WORKER}-LOG.md` (`514,604 B`, `272` resolved / `0` open entries, catching both `ELEPHANT-LOG.md:836`'s dated `## 2026-11-19 / 2026-11-20` entry and `scripts/audit-release.mjs:121`'s `isAllowedHomePath` line-`798` pin for `TOOLS-9` Workstreams B–C). Placing `TOOLS-9` downstream of `TOOLS-3` and upstream of `TOOLS-3B` avoids all parallel-edit conflicts on `scripts/ladder.ts`, `.agents/tools/repo-tools/src/core.{mjs,d.mts}`, `scripts/goldfish-guard.{mjs,d.mts}`, `.graphifyignore`, `scripts/graph-refresh.sh`, and role contracts, preserves `TOOLS-3`'s completed Code-Fit Pass untouched, and lets `TOOLS-3B` document the final active/solved ledger & `ladder archive [--check]` lifecycle once in `docs/ELEPHANT-LADDER-ARCHITECTURE.md`.
- **Impact:** None (`0` edits to `src/**`, `tests/**`, `scripts/**`, `lessons/**`, `.agents/**`, `docs/KNOWN-INCONSISTENCIES.md`, or `docs/logs/{GOLDFISH,WORKER}-LOG.md`; `0` Goldfish or Worker dispatches).
- **Workaround:** None.
- **Suspected cause:** N/A.
- **Proposed fix:** Adopted `TOOLS-9` spec, DAG edges (`TOOLS-3 -> TOOLS-9 -> TOOLS-3B`), and downstream `TOOLS-3B` `[Handoff Note]` directly in `docs/ladder/INDEX.md`, `docs/ladder/phases/{TOOLS-3,TOOLS-9,TOOLS-3B}.md`, `docs/ROADMAP.md`, `README.md`, and `docs/logs/ELEPHANT-LOG.md`.
- **Status:** adopted → `docs/ladder/INDEX.md`, `docs/ladder/phases/{TOOLS-3,TOOLS-9,TOOLS-3B}.md`, `docs/ROADMAP.md`, `README.md`, `docs/logs/ELEPHANT-LOG.md`

### 2026-12-31 | TOOLS-3 | none | audit
- **Agent:** elephant · Antigravity / Gemini 4 Neon (High)
- **Task:** Drift audit of `TOOLS-3` (`ce8f574..ee7108c`: 2-commit delivery of Workstreams A–D across `scripts/ladder.ts`, `scripts/roadmap.ts`, `.agents/tools/repo-tools/src/core.{mjs,d.mts}`, `scripts/goldfish-guard.{mjs,d.mts}`, `scripts/mutation-precheck.{mjs,d.mts}`, `scripts/mutation-runner.{mjs,d.mts}`, `scripts/gpu-session.{mjs,d.mts}`, `scripts/cdp-visual-check.{mjs,d.mts}`, `.graphifyignore`, `scripts/graph-refresh.sh`, role contracts, `docs/AGENT-COMMANDS.md`, and `tests/scripts/**`), contract verification against all `52` locked Goldfish `FIX` decisions (`1A..26A`), independent Elephant gate suite, DeepSeek quota hygiene, doc reconciliation, and friction-log triage.
- **Friction:** Drift audit of TOOLS-3: PASS — zero code, contract, header, or boundary drift across `ce8f574..ee7108c`: boundary diffs against `src/`, `lessons/`, `index.html`, `CLA.md`, `LICENSE`, `package.json`, `scripts/build-pages.mjs`, and `tests/**` outside `tests/scripts/**` are all `0` lines (zero runtime/physics drift and zero staled `docs/audits/*-mutation-report.json` receipts). Verified all Workstreams A–D in source (`formatPhaseBody` pure + `computeReleaseHygieneLine` in `exportPhaseSlice`; `coldSliceRelPath` stripping `Code-fit (?:pass|delta)` & `### Design Rationale`; `wrapContinuationLines` `  ↳ ` `<= 110`-col wrapping + `extractCodeFitAppendix` `12` / `2,500 B` / `8,000 B` / `20` / `4,000 B` / `16,000 B` caps; `formatCitedDebtSections` `Owner: \`<PHASE>\`` + `10` / `4,000 B` caps; `PUBLIC_TOKEN_REDACTION_SOURCE`, non-global `PUBLIC_TOKEN_REDACTION_TEST`, `INTERNAL_PHASE_ID_PATTERN`, `mutationRegressionExplicitNone` + stderr `lintMutationRegression`; synced search roots + `*-mutation-report.json` denial + validated `!` negation stripping + `coldSlice` `stage-scope` + `isBreach` replay; `SCI-|SEC-` `nonPhysicsPhase` + decoupled `resolveGoldfishStages`; `EVIDENCE_CITATION` `@`/dotfiles + `Blocker`/`Major` `REJECT` on-disk `counter-test:`/line check; `isWorkflowMetadataOnlyCommit` in both `hasWorkerCommit` branches + `promotedPhases`; `--setting-sources project,local`; `baseHead` on all 3 hosts + `verifyWorkerIntegrity`; multi-spec `precheckSpecs` with `${specIdx}:${mutant.id}` WGSL batching & shared-`M1` test; `killKind` / `requireFiniteKill` / `schemaVersion: 2` `changedHunkMutantCoverage`; 4-attempt `[50, 100, 200]` ms pre-`open` WebSocket retries in `cdp-visual-check.mjs` & `gpu-session.mjs` `cdpCall`; stale prose sweep + `makeTmpRepo` `gitignore?: string`; `DEBT-18` exact half-plane ties & `changedSnippetLines` fallback). Independent Elephant gates all exited `0`: `headers:audit` (`68 files, 0 errors, 0 warnings`), `typecheck`, `npm test` (`68/68` files, `1,363/1,363` tests in `52.04 s`, `loadavg 0.01 -> 5.44`), `graph:docs -- --check`, `roadmap -- --check`, `ladder validate` (`68` phases, `0` cycles), `build` (`dist/app.js 1.1mb`), `mutation-precheck` (`UX-3` + `UX-4`, `"ok": true` in `11,567 ms`), and `audit-release --stage-c` (`0` findings). Marked `deepseek_api.{window5h,weekly}` `0:exhausted` in `.agent/tmp/model-registry.json`.
- **Impact:** Zero edits to `src/`, `tests/`, or `scripts/`; triaged `2/2` open friction entries (`GOLDFISH-LOG.md` `TOOLS-3` → adopted `81bd067` + `TOOLS-9`; `WORKER-LOG.md` `TOOLS-3` → adopted `--` separator fix in `worker-contract.md`), leaving `0` open entries across all three logs.
- **Workaround:** None needed.
- **Suspected cause:** N/A.
- **Proposed fix:** Adopted docs, `worker-contract.md` `--` fix, and friction triage directly in `docs/architecture.md`, `docs/llms.txt`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md`, and `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`.
- **Status:** adopted → `docs/architecture.md`, `docs/llms.txt`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md`, `docs/logs/{GOLDFISH,WORKER,ELEPHANT}-LOG.md`
