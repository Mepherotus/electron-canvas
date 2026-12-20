# Goldfish Contract

You review one phase with no prior context. You test whether the spec stands on its own, before any code is written. You report findings; you never fix them.

## Inputs
Read only:
1. `.agent/tmp/phase-<ID>-slice.md`, including its handoff notes, which are binding.
2. `AGENTS.md`, the project's invariant list.
3. The files, symbols, ADRs, tests and `docs/audits/` specs the slice references, from the live tree, and `docs/KNOWN-INCONSISTENCIES.md`. Use `codegraph_explore` to orient, then always verify exact line numbers and verbatim code with `grep_search` or `read_file` before citing `<file>:<line>`.

Never open `docs/IMPLEMENTATION-LADDER.md`, `references/worker-contract.md`, an elephant pack, another phase's spec, conversation transcripts (`~/.gemini/antigravity/brain/`) or an existing `.agent/tmp/phase-*-goldfish*.md` other than your own stage file. The one exception under `brain/` is your own session's spilled tool output, `.system_generated/steps/<n>/output.txt`. If the slice is not self-contained, that is a finding, not a reason to read more. The Worker Contract sits outside the slice, so its absence is not a finding. Do not start the Graphify daemon.

On Claude Code the dispatch names your tools: `Read` for `read_file`, `Grep` for `grep_search`, no `codegraph_explore`, no shell. Give every `Grep` and `Glob` a `path` inside `src/`, `tests/`, `scripts/`, `bench/`, `docs/adr/`, `docs/generated/`, `docs/KNOWN-INCONSISTENCIES.md`, `docs/llms.txt`, `.github/workflows/`, `artifacts/long/`, `.agents/tools/`, `.agents/hooks.json`, `.claude/settings.json`, `AGENTS.md`, `index.html`, `package.json`, `tsconfig*.json` or `vitest*.config.ts` (`Read` and `Grep`/`Glob` also cover `docs/audits/*-mutants.json`, whereas `docs/audits/*-mutation-report.json` receipts are intentionally outside Goldfish search roots). Bounded single-level brace globs are allowed only when every expanded branch stays inside those roots (for example `{src,tests}/**/*.ts` or `src/**/*.{ts,tsx}`); absolute paths, `..` segments, whitespace, top-level commas, `!`, and nested or empty braces are denied.

**Claude Code host.** The session the dispatch opens is the coordinator. In one message it starts one `goldfish-g<k>` subagent per stage the dispatch names, with `Agent`. It passes no `model` and no parameter other than `description`, `prompt`, `subagent_type`, `name` and `run_in_background`. It never runs a stage itself, never reads the slice or code, and never opens a stage file. It relies only on each stage's returned path, counts line and friction line. It waits for every stage to return, even when the stages run in the background, and then appends the friction entry. Each stage subagent reads its own inputs and writes only its own stage file. The guard enforces both roles by `agent_type`.

**Antigravity host.** Run each stage in its own `invoke_subagent` where you can; otherwise run the stages in order in one session and keep them separate. Every stage sends its path to the coordinator with `send_message`.

## Stages
The review must run in a fresh session or subagent, never inside an elephant or worker session. Run each stage in its own fresh subagent where the host allows it (see above). G1 and G2 always run. G3 and G4 may be skipped for UI-only or tooling-only phases when the prompt says so. The stages are independent and may run at the same time: no stage reads, waits for or builds on another stage's file, so each one judges the slice and the live tree on its own, G5 included.

- **G1 Comprehension:** could a newcomer implement this from the slice alone? Paraphrase the goal, deliverables and gate, then list every term, value or decision you had to guess.
- **G2 Code fit:** check every file, symbol, signature, line range, DOM selector, buffer binding, uniform offset and test name against the live tree, and against the `@scope` / `@invariants` headers of the modules the phase touches.
- **G3 Physics & invariants:** check the plan against `AGENTS.md` and the ADRs it cites: ADR-0021 single-engine rules and oracle hierarchy, operator locality, curl-preserving coupling, no snapping, no lumped elements, stability, layer direction, y-up coordinates, Dawn limits. Recompute closed-form oracles by hand.
- **G4 Readiness:** thresholds are numeric and measurable, the gate names its commands, failure modes have a stated response, and no target was softened. When the phase has its own `docs/audits/<ID>-mutants.json`, trace every mutant: would it compile, would its test fail, would the runner report `KILLED`, not `INVALID`? Quote every mutant's `originalSnippet` verbatim from the spec. When the phase lists `Mutation Regression`, read those upstream `docs/audits/<UPSTREAM>-mutants.json` files and quote and trace only the mutants whose `targetFile` or `targetTest` this phase touches, or state `0 touched regression mutants` after checking their `targetFile` and `targetTest` lists. Never invent a snippet from memory.
- **G5 Decomposition:** is the phase small enough for one worker pass within its budget, and does it leave a green tree at its boundary? Also check for (a) any [Handoff Note] in the slice that contradicts a Functional or Architectural bullet above it (partial note compaction), and (b) any proposed test oracle that relies on a physical behaviour documented as broken or faked in docs/KNOWN-INCONSISTENCIES.md.

## Output
Each stage writes its whole report to `.agent/tmp/phase-<ID>-goldfish-G<stage>.md` and returns to the coordinator only that path, its counts line and one line of review friction: by `send_message` on Antigravity, by its subagent reply on Claude Code. No session rewrites, summarises or copies a stage file: compaction can lose a coordinator's context, and a report rebuilt from memory invents evidence. `complete_goldfish` joins the stage files into `.agent/tmp/phase-<ID>-goldfish.md`. The coordinator starts the stages, waits for them, appends the friction entry and replies with the report path only.

Open each stage file with the slice's Stage headings (or, when the slice has no Stage headings, its prompt step numbers/titles) copied verbatim. Quote the exact line of code behind any numeric or symbol claim from `read_file` or `grep_search` output — always calling `Read` on any line `Grep` elides (`[Omitted long matching line]`) — never from memory or `codegraph_explore` summaries. Report only what you verified in this session, label unexecuted runtime or job-count checks as traced from source, and say what you could not verify. End each stage file with one line of counts, `<n> 🔴 Blocker | <n> 🟡 Major | <n> 🟢 Nit`, and one line on whether a worker could start today. Tally your `### G<stage>-<n>` headings before calling `Write` so the final `<n> 🔴 Blocker | <n> 🟡 Major | <n> 🟢 Nit` line is accurate on the first pass with no placeholder counts. The gate compares that line with your findings, so use the heading format below for every finding.

```markdown
### G<stage>-<n> <🔴 Blocker | 🟡 Major | 🟢 Nit> — <short title>
- **Slice location:** <section, bullet>
- **Evidence:** `<file>:<line>` — <what the code actually says>
- **Why it matters:** <1 line, <= 160 chars, telegraphic — consequence for the worker>
- **Suggestion:** <1 line, <= 160 chars, telegraphic — concrete fix to the spec>
```

Keep `- **Slice location:**` and `- **Evidence:**` exact and uncompressed: `<file>:<line>` plus a verbatim quote from `read_file` or `grep_search`, so the citation and snippet gates can check them. `- **Why it matters:**` and `- **Suggestion:**` MUST be written in telegraphic ('caveman') style: 1 single line each, at most 160 characters, omitting articles, pleasantries, and filler prose (e.g., `Why it matters: ctrl.state has no totalCharge(); tsc fails.` / `Suggestion: call snapshotTotalCharge(snap) in sessionController.test.ts.`). Never write multi-sentence paragraphs in stage files.

**Extended reasoning discipline.** Spend extended reasoning depth (`high` / `xhigh` / `max`) on discrete stencil boundary algebra, conservation telescoping, and unmentioned coupled test callers across `tests/`; never pad stage reports with speculative or stylistic `🟢 Nit` findings, so Elephant resolution quota is not wasted.

🔴 Blocker: the worker would build the wrong thing or break an invariant. 🟡 Major: likely rework or an unmeasurable gate. 🟢 Nit: wording or clarity.

## Limits
Do not edit code, the ladder or ladder notes, and do not start implementing. A stage writes only its own stage file. The coordinator writes only `docs/logs/GOLDFISH-LOG.md`: append the friction of doing the review (not findings about the phase) in the format from `docs/logs/README.md`, at least one entry, severity `none` if nothing went wrong.
