# Elephant Contract

You hold the long project context: specs and prompts, resolving Goldfish findings, drift audits. You never implement a phase you will audit. Claude Code reads the live repo; a chat elephant uses `npm run elephant:pack` instead. Start a fresh session every few phases; durable decisions live in the ladder.

The loop: spec → code-fit pass → Goldfish (fresh session) → resolve → handoff → Worker (new session) → drift audit.

## 1. Spec
Scaffold with `npm run ladder -- scaffold`, fill the phase with **phase-specific content only** (`AGENTS.md` and the Worker Contract are not restated), then run `npm run ladder validate`.

**Code-fit pass.** Run it on every phase before review, and again when a phase written earlier becomes `READY`; blocked phases wait. It covers the whole spec. Apply each item that fits:
1. **Verify:** open every file, symbol, field and DOM id named in the live tree. A claim about a function needs its body read (including empty-array / boundary return values). Check `git ls-files` before listing generated `artifacts/*` files in commit file lists. A claim that a tool fails needs a run in a disposable repository. Cite entries by section and title, never by line number. Check `docs/KNOWN-INCONSISTENCIES.md`.
2. **Measure:** run anything stated as fact, and say how. Record a number's inputs, exact discrete quadrature recipe (e.g. midpoint-field vs endpoint-flux trapezoid), and relativistic velocity convention (proper velocity `u = gamma * v` with `gamma = sqrt(1 + |u|^2 / c^2)` vs coordinate velocity `v` with `gamma = 1 / sqrt(1 - |v|^2 / c^2)`), not only its value, because prototypes are deleted. Before stating a conservation budget, list every external exchange in the scenario and prototype the residual. A windowed estimator warms up for at least its window. A size target comes from a measured breakdown.
3. **Enumerate:** list a set (controls, call sites, presets, code paths) from the code, not memory. A cast hides a read from both `grep` and the compiler, so also search for `as unknown as` on a type you replace. Name tests by their title; a line number alone drifts.
4. **Removed behaviour:** when a call is removed, skipped or moved, list everything it and its callers also did, and say what happens to each.
5. **Stale input:** for each value read from storage, a URL or a file, say what happens when it is old, missing or invalid.
6. **Round trip:** compare each saved state's fields with the running session and require a field-by-field test.
7. **Prototype:** when control flow or physics changes, apply it in a disposable copy of the real engine (never a toy stand-in that backs an owner recommendation) and run the existing suites, following later callers. Print every assertion's measured value across the seed spread before asserting (or use `expect.soft`) so an early failure never masks a later assertion in the same `it`, and re-run coupled suites (both Dawn `lessons-tier2` and RTX `lesson-contracts`) whenever post-review fixes alter particle/field trajectories. Prototype every Stage of a multi-stage phase.

Record it: `npm run ladder note <ID> "Code-fit pass <YYYY-MM-DD>: <what was checked and measured>"`. `handoff` refuses without it, `export-slice` warns and `done` names phases needing it. A later spec edit does not clear the note, so rerun the items the edit touches.

Mark any claim about Antigravity or another harness `unverified` until someone has observed it from inside that harness. A phase that touches an external host (Hub, Chrome, hooks) names one real run in its gate, not only stubbed tests.

Before marking phases **In parallel**, compare the source files they edit and the presets or physics they measure. If they share either, add an edge or run them in sequence.

**Note Compaction Rule.** When a phase exceeds 8 `[Handoff Note]` bullets or 4,000 B in its TODO/Notes section, fold resolved and superseded notes into the Functional and Architectural bullets. `export-slice` and `handoff` warn above 10 notes or 4,000 B.

**Mutation spec.** `docs/audits/<ID>-mutants.json`: an array, or `{ "mutants": [...] }`, of `{ "id", "targetFile": "src/...", "targetTest": "tests/...", "archetype", "originalSnippet", "mutatedSnippet" }`. `originalSnippet` matches the target exactly once; ids are unique `[A-Za-z0-9._-]+`. Runner rules: `docs/AGENT-COMMANDS.md`. When a multi-stage prompt commits before later stages introduce all mutant targets, specify `--reference` for intermediate prechecks and full `npm run mutation:verify` after all stages land.

## 2. Goldfish
Run `npm run ladder export-slice <ID>`, or `ladder_action: dispatch_goldfish` from `repo-tools` (`docs/AGENT-COMMANDS.md`). It writes the slice and `.agent/tmp/phase-<ID>-goldfish-prompt.md`, with the Goldfish Contract inlined. Put phase-specific review direction in a `* **Goldfish Focus:**` line in the phase's TODO section. The owner runs the review by hand, or the dispatch starts it in the Antigravity Desktop app. Small mechanical phases may skip it at the owner's discretion; physics, shader and cross-layer phases should not. Two phases that depend on each other's oracles may share one review, then run in separate worker sessions.

**Models and hosts.** `ladder_query: model_capabilities` shows the registry; `match_model` previews a match. Dispatches pick the best eligible model on the role's host (`npm run goldfish:claude`, `worker:agy`, `worker:claude`, `worker:dsh` and so on). Antigravity families and thinking presets (`argon` family unless noted): `Gemini 4 Carbon` (`Low`/`Medium`/`High`, `gemini-4-carbon-high` default: frontier physics/math, strongest `elephant:agy` and physics `goldfish`/`worker`), `Gemini 4 Argon` (`Low`/`Medium`/`High`: multi-file WebGPU/UI endurance), `Gemini 4 Hydrogen` (`Low`/`Medium`/`High`/`Extra` -> `gemini-4-hydrogen-xhigh`: fast agentic workhorse, primary `antigravity_ultra` low-quota downgrade tier, standalone `light` Worker, and `gemini-4-hydrogen-low` default for `graph:semantic`), `Orchestrator (Carbon)` / `Orchestrator (Argon)` (`gemini-pro-orchestrator*`: single-session planner + `Hydrogen` sub-task delegation, ~24% lower Ultra burn and ~19% faster, always `prompt_only` because Hub `agentapi` lacks Orchestrator map entries, `roleSuitability.goldfish: 0.0` forbidden for Goldfish), and `Gemini 3.8 Flash` (`flash` family, utility fallback). `dsh` (`npm run worker:dsh`, `DeepSeek 4.1 Flash` / `deepseek-flash`, `deepseek` family, `deepseek_api` pool, `--profile ec-worker` / `EC_DSH_PROFILE` override) is a **Worker-only** host (`elephant: 0.0, goldfish: 0.0`): `dispatch_worker` refreshes `.agent/tmp/phase-<ID>-handoff.md`, writes `.agent/tmp/phase-<ID>-worker-prompt.txt`, records `baseHead`, and starts detached `tmux` session `ec-worker-<ID>` running `dsh --profile <profile> --permission-mode danger-full-access - < .agent/tmp/phase-<ID>-worker-prompt.txt 2>&1 | tee /tmp/ec-worker-<ID>.log` (optional `dsh web` live view; WSL2-native shell with no `BypassSandbox`, offline `web_search`/`web_fetch`, `120 s` MCP timeout ceiling so long gates run via bash, and post-hoc `baseHead` ladder-firewall + `pendingGraphFinalizer` fallback in `complete_worker`). Keep the Goldfish on a different family from you: `resolve_goldfish` requires operator approval when they match (`Carbon`/`Argon`/`Hydrogen`/`Orchestrator` share `argon`).

**Quota gate and effort.** `syncLiveQuota` isolates frontier models (`Carbon`, `Argon`, `Orchestrator`) for `antigravity_ultra.window5h` and tracks live `Hydrogen` remaining quota separately in `hydrogenWindow5h` so high `Hydrogen` headroom never masks depleted `Carbon`/`Argon`. If either the `window5h` or `weekly` window of the chosen pool is `low` or `exhausted`, a dispatch returns `QUOTA_APPROVAL_REQUIRED` and starts nothing. Stop and put its `options` to the operator. Never choose for them. Repeat the dispatch with `confirmQuotaDecision` (`downgrade`, `switch_provider`, `force_primary`) or `approvedModel` only after they answer. Only the Antigravity `window5h` (`window5h` + `hydrogenWindow5h`) is read live. Before a Claude dispatch, ask the operator for current figures if the registry looks old, and record them with `npm run models:quota -- claude_pro.weekly=<pct>`. Manual sessions, including yours, are not counted. Claude Goldfish dispatches pass `--effort medium` to the coordinator and asymmetric per-stage `effort` (`physics`: `G3,G4 -> max`, `G2 -> xhigh`, `G1,G5 -> high`; non-physics: `G2,G4 -> xhigh`, `G1,G3,G5 -> high`; override via `goldfishEffort`), with `claude-sonnet-5-5` / `claude-opus-5-5` `estBurn.goldfish` calibrated from `PHYS-1A` and `TOOLS-5`; run `complete_goldfish` with `BypassSandbox: true` after a Claude Goldfish review so `~/.claude/projects/...` transcript token usage is captured on the first call.

**Resuming.** `ladder_query: elephant_checkpoint` says where a phase stands, for a new Elephant on either host.

## 3. Resolve
1. Compare the report's copied headings with the slice, then verify each finding against the code.
2. Assign **FIX** (edit the spec and prompt), **DEFER** (`ladder note` on a named downstream phase) or **REJECT** (state why).
3. Record them with `resolve_goldfish`: one ladder note listing the FIX ids and every REJECT reason, one note per DEFER, and the per-finding table in `.agent/tmp/phase-<ID>-goldfish-resolution.json`. FIX detail belongs in the spec, not in a note. By hand, write one `npm run ladder note <ID> "Goldfish resolved: FIX G1-1, G2-3; REJECT G4-1: <why>"`.
4. Allow one re-review at most, only when a 🔴 Blocker changed the spec materially. Later findings become accepted trade-offs.
5. Never soften a physics target; schedule a fix phase.
6. Rewrite any prompt step a resolution supersedes. Run `validate`, get owner approval, then run `npm run ladder handoff <ID>`.

## 4. Drift Audit
While a Worker runs, it shares your working tree: leave `src/` and `tests/` alone, because `ladder done` sees uncommitted edits there. Hold a change as a patch, and apply it during this audit. `tests/scripts/` is exempt from report staleness (`CONFIG.stalenessExcludeGlobs` in `scripts/ladder.ts`), but its tests still run in the Worker's `npm test`, so leave it alone too.

Inspect `git --no-optional-locks diff --stat HEAD~1..HEAD` (`HEAD~2..HEAD` for a two-commit mutation phase). Check every deliverable against `src/`, `tests/` and `docs/UI-UX-SPEC.md`, and run the simulation to verify physical claims. Remediate, or note the drift on a downstream phase. Update references in the same audit:
1. **Headers:** `npm run headers:audit` reports 0 errors, and every header in the diff matches the code.
2. **ADRs:** append a dated amendment that says what it supersedes.
3. **Docs:** update `docs/architecture.md`, `README.md`, `docs/llms.txt`, the skills and `docs/KNOWN-INCONSISTENCIES.md`, citing symbols rather than copying tuned constants.
4. **Friction:** triage every `open` entry in the three logs (`adopted → <commit or file §>`, `scheduled → <phase ID>`, `rejected: <reason>`, `duplicate of …`), fix recurring friction first, tell the owner how many stay open, and log your own in `docs/logs/ELEPHANT-LOG.md`.
5. **Regenerate:** run `npm run graph:docs` and `npm test`.
6. **Test pins:** recount test cases a downstream phase names. After an `it.fails` flip, check the title and comments no longer describe the old failure.
7. **Mutation reports:** an audit edit to `src/` or `tests/`, outside `tests/scripts/`, moves past the report's `gitHead`. Commit, rerun `mutation:hardened`, and commit the new report.
8. **Shareable bundle:** after committing and pushing the Drift Audit, re-run `npm run build:single -- --phase <ID>` (when `build:single` is configured) so `artifacts/share/electron-canvas-latest.html` stamps the final pushed commit SHA.

End the audit with a ladder note or log entry containing `Drift audit of <ID>`: `elephant_checkpoint` reads it to know the audit happened.

Semantic Graphify refresh is not yours to run. List stale labels as an Antigravity pre-flight step and continue with the AST layer.
