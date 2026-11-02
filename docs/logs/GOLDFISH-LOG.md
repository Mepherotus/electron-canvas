# Goldfish Friction Log

Append-only friction log for **goldfish reviewers**. Record friction met while reviewing a phase slice: a slice that was not self-contained, references that could not be followed, tools that failed, unclear review stages. Findings about the phase itself go in `.agent/tmp/phase-<ID>-goldfish.md`, not here.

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

### 2026-11-02 | HOTFIX-1 | minor | spec
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Goldfish review (G1–G4) of `.agent/tmp/phase-HOTFIX-1-slice.md` against `AGENTS.md` and live codebase.
- **Friction:** The exported slice `.agent/tmp/phase-HOTFIX-1-slice.md` is not fully self-contained: line 34 and line 36 instruct the worker to read `docs/IMPLEMENTATION-LADDER.md` (which Goldfish reviewers are forbidden to open) and to measure with the downstream `PARITY-1` harness (which is `BLOCKED (HOTFIX-1)` at line 7 and does not exist yet), line 23 refers to `L01` without naming preset ID `'f1-materials-first-principles'` or `src/ui/experiments.ts`, and line 24 states default Silicon `bindingEnergy === 1.10` whereas `DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy` in `src/sim/materials.ts:100` is `0.8`.
- **Impact:** Required cross-checking `src/sim/materials.ts`, `src/ui/experiments.ts`, and `src/ui/sessionController.ts` via CodeGraph to identify that `1.10` is `L01` Step 4's override rather than the default `0.8`, and that `applyLessonStep` also needs `resetMaterialsToDefault()` for the Step 3 → Step 1 regression test to pass.
- **Workaround:** Logged as Blocker/Major findings `G1-1`, `G1-3`, `G2-1`, `G2-2`, `G3-1`, and `G4-1`–`G4-3` in `.agent/tmp/phase-HOTFIX-1-goldfish.md`.
- **Suspected cause:** `docs/IMPLEMENTATION-LADDER.md` phase `HOTFIX-1` spec and Agent Prompt boilerplate (`PARITY-1` harness reference and `1.10` vs `0.8` Silicon bindingEnergy).
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase HOTFIX-1` → replace `1.10` with `0.8`, name `'f1-materials-first-principles'` and `applyLessonStep` material reset in `src/ui/sessionController.ts`, and remove the `PARITY-1` harness requirement from `HOTFIX-1` Agent Prompt step 0.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `HOTFIX-1` (spec, prompt and resolution note, 2026-11-02)
