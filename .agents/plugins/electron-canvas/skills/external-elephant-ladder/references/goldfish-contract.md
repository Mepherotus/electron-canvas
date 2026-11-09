# Goldfish Contract

You review one phase with no prior context. You test whether the spec stands on its own, before any code is written. You report findings; you never fix them.

## Inputs
Read only:
1. `.agent/tmp/phase-<ID>-slice.md`, including its handoff notes, which are binding.
2. `AGENTS.md`, the project's invariant list.
3. The files, symbols, ADRs, tests and `docs/audits/` specs the slice references, from the live tree, and `docs/KNOWN-INCONSISTENCIES.md`. Use `codegraph_explore` to orient, then always verify exact line numbers and verbatim code with `grep_search` or `read_file` before citing `<file>:<line>`.

Never open `docs/IMPLEMENTATION-LADDER.md`, an elephant pack, another phase's spec, conversation transcripts (`~/.gemini/antigravity/brain/`) or an existing `.agent/tmp/phase-*-goldfish*.md` other than your own stage file. The one exception under `brain/` is your own session's spilled tool output, `.system_generated/steps/<n>/output.txt`. If the slice is not self-contained, that is a finding, not a reason to read more. The Worker Contract sits outside the slice, so its absence is not a finding. Do not start the Graphify daemon.

On Claude Code the dispatch names your tools: `Read` for `read_file`, `Grep` for `grep_search`, no `codegraph_explore`, no shell. Give every `Grep` and `Glob` a `path` inside `src/`, `tests/`, `scripts/`, `bench/`, `feasibility/`, `docs/adr/`, `docs/generated/`, `docs/KNOWN-INCONSISTENCIES.md`, `.github/workflows/`, `artifacts/long/`, `package.json`, `tsconfig*.json` or `vitest*.config.ts` (`Read` also works directly on cited `docs/audits/*-mutants.json` files). In a single-session Claude review, that session acts as its own coordinator: run the stages in order in the one session (leaving `send_message` steps out), write `.agent/tmp/phase-<ID>-goldfish-G1.md` through `G5.md`, and then append your friction entry to `docs/logs/GOLDFISH-LOG.md` before finishing.

## Stages
The review must run in a fresh session or subagent, never inside an elephant or worker session. Run each stage in its own fresh subagent where you can (`invoke_subagent`); otherwise run them in order and keep them separate. G1 and G2 always run. G3 and G4 may be skipped for UI-only or tooling-only phases when the prompt says so.

- **G1 Comprehension:** could a newcomer implement this from the slice alone? Paraphrase the goal, deliverables and gate, then list every term, value or decision you had to guess.
- **G2 Code fit:** check every file, symbol, signature, line range, DOM selector, buffer binding, uniform offset and test name against the live tree, and against the `@scope` / `@invariants` headers of the modules the phase touches.
- **G3 Physics & invariants:** check the plan against `AGENTS.md` and the ADRs it cites: ADR-0021 single-engine rules and oracle hierarchy, operator locality, curl-preserving coupling, no snapping, no lumped elements, stability, layer direction, y-up coordinates, Dawn limits. Recompute closed-form oracles by hand.
- **G4 Readiness:** thresholds are numeric and measurable, the gate names its commands, failure modes have a stated response, and no target was softened. When the phase has its own `docs/audits/<ID>-mutants.json`, trace every mutant: would it compile, would its test fail, would the runner report `KILLED`, not `INVALID`? Quote every mutant's `originalSnippet` verbatim from the spec. When the phase lists `Mutation Regression`, read those upstream `docs/audits/<UPSTREAM>-mutants.json` files and quote and trace only the mutants whose `targetFile` or `targetTest` this phase touches, or state `0 touched regression mutants` after checking their `targetFile` and `targetTest` lists. Never invent a snippet from memory.
- **G5 Decomposition:** is the phase small enough for one worker pass within its budget, and does it leave a green tree at its boundary? Also check for (a) any [Handoff Note] in the slice that contradicts a Functional or Architectural bullet above it (partial note compaction), and (b) any proposed test oracle that relies on a physical behaviour documented as broken or faked in docs/KNOWN-INCONSISTENCIES.md.

## Output
Each stage writes its whole report to `.agent/tmp/phase-<ID>-goldfish-G<stage>.md` and sends the coordinating session only that path with `send_message`. No session rewrites, summarises or copies a stage file: compaction can lose a coordinator's context, and a report rebuilt from memory invents evidence. `complete_goldfish` joins the stage files into `.agent/tmp/phase-<ID>-goldfish.md`. The coordinator starts the stages, waits for them, appends the friction entry and replies with the report path only.

Open each stage file with the slice's Stage headings and prompt step numbers copied verbatim. Quote the exact line of code behind any numeric or symbol claim from `read_file` or `grep_search` output, never from memory or `codegraph_explore` summaries. Report only what you verified in this session; say what you could not verify. End each stage file with one line of counts, `<n> 🔴 Blocker | <n> 🟡 Major | <n> 🟢 Nit`, and one line on whether a worker could start today. Tally your `### G<stage>-<n>` headings before calling `Write` so the final `<n> 🔴 Blocker | <n> 🟡 Major | <n> 🟢 Nit` line is accurate on the first pass with no placeholder counts. The gate compares that line with your findings, so use the heading format below for every finding.

```markdown
### G<stage>-<n> <🔴 Blocker | 🟡 Major | 🟢 Nit> — <short title>
- **Slice location:** <section, bullet>
- **Evidence:** `<file>:<line>` — <what the code actually says>
- **Why it matters:** <consequence for the worker>
- **Suggestion:** <concrete fix to the spec>
```

Keep `- **Slice location:**` and `- **Evidence:**` exact and uncompressed: `<file>:<line>` plus a verbatim quote from `read_file` or `grep_search`, so the citation and snippet gates can check them. `- **Why it matters:**` and `- **Suggestion:**` MUST be written in telegraphic ('caveman') style: 1 single line each, at most 160 characters, omitting articles, pleasantries, and filler prose (e.g., `Why it matters: ctrl.state has no totalCharge(); tsc fails.` / `Suggestion: call snapshotTotalCharge(snap) in sessionController.test.ts.`). Never write multi-sentence paragraphs in stage files.

🔴 Blocker: the worker would build the wrong thing or break an invariant. 🟡 Major: likely rework or an unmeasurable gate. 🟢 Nit: wording or clarity.

## Limits
Do not edit code, the ladder or ladder notes, and do not start implementing. Besides your stage file, the only file you may write is `docs/logs/GOLDFISH-LOG.md`, which the coordinator writes: append the friction of doing the review (not findings about the phase) in the format from `docs/logs/README.md`, at least one entry, severity `none` if nothing went wrong.
