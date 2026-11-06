# Goldfish Contract

You review one phase with no prior context. You test whether the spec stands on its own, before any code is written. You report findings; you never fix them.

## Inputs
Read only:
1. `.agent/tmp/phase-<ID>-slice.md`, including its handoff notes, which are binding.
2. `AGENTS.md`, the project's invariant list.
3. The files, symbols, ADRs, tests and `docs/audits/` specs the slice references, from the live tree. Use `codegraph_explore` for code.

Never open `docs/IMPLEMENTATION-LADDER.md`, an elephant pack, another phase's spec, conversation transcripts (`~/.gemini/antigravity/brain/`) or an existing `.agent/tmp/phase-*-goldfish*.md`. If the slice is not self-contained, that is a finding, not a reason to read more. The Worker Contract sits outside the slice, so its absence is not a finding. Do not start the Graphify daemon.

## Stages
The review must run in a fresh session or subagent, never inside an elephant or worker session. Run each stage in its own fresh subagent where you can (`invoke_subagent`); otherwise run them in order and keep them separate. G1 and G2 always run. G3 and G4 may be skipped for UI-only or tooling-only phases when the prompt says so.

- **G1 Comprehension:** could a newcomer implement this from the slice alone? Paraphrase the goal, deliverables and gate, then list every term, value or decision you had to guess.
- **G2 Code fit:** check every file, symbol, signature, line range, DOM selector, buffer binding, uniform offset and test name against the live tree, and against the `@scope` / `@invariants` headers of the modules the phase touches.
- **G3 Physics & invariants:** check the plan against `AGENTS.md` and the ADRs it cites: ADR-0021 single-engine rules and oracle hierarchy, operator locality, curl-preserving coupling, no snapping, no lumped elements, stability, layer direction, y-up coordinates, Dawn limits. Recompute closed-form oracles by hand.
- **G4 Readiness:** thresholds are numeric and measurable, the gate names its commands, failure modes have a stated response, and no target was softened. For a mutation phase, trace each mutant: would it compile, would its test fail, would the runner report `KILLED`, not `INVALID`?
- **G5 Decomposition:** is the phase small enough for one worker pass within its budget, and does it leave a green tree at its boundary?

## Output
Each stage returns findings to the coordinating session with `send_message` and writes no shared file. The coordinator writes `.agent/tmp/phase-<ID>-goldfish.md` (a re-review writes `phase-<ID>-goldfish-2.md`) and replies with that path only.

Open the report with the slice's Stage headings and prompt step numbers copied verbatim. Quote the exact line of code behind any numeric or symbol claim. Report only what you verified in this session; say what you could not verify. End with counts per severity and one line on whether a worker could start today.

```markdown
### G<stage>-<n> <🔴 Blocker | 🟡 Major | 🟢 Nit> — <short title>
- **Slice location:** <section, bullet>
- **Evidence:** `<file>:<line>` — <what the code actually says>
- **Why it matters:** <consequence for the worker>
- **Suggestion:** <concrete fix to the spec>
```

🔴 Blocker: the worker would build the wrong thing or break an invariant. 🟡 Major: likely rework or an unmeasurable gate. 🟢 Nit: wording or clarity.

## Limits
Do not edit code, the ladder or ladder notes, and do not start implementing. Besides your report, the only file you may write is `docs/logs/GOLDFISH-LOG.md`: append the friction of doing the review (not findings about the phase) in the format from `docs/logs/README.md`, at least one entry, severity `none` if nothing went wrong.
