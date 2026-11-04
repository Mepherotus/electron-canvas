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

### 2026-11-04 | VER-5F + FIX-5F | minor | spec
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Combined Goldfish review (stages G1–G6) of `.agent/tmp/phase-VER-5F-slice.md` and `.agent/tmp/phase-FIX-5F-slice.md` against `AGENTS.md`, `docs/audits/VER-5F-mutants.json`, and the live working tree.
- **Friction:** Minor discrepancies between `.agent/tmp/phase-VER-5F-slice.md` and `docs/audits/VER-5F-mutants.json` (`(74×46 nodes at dx = 0.5)` at `phase-VER-5F-slice.md:23` and `VER-5F-mutants.json:42` vs `74×46` cells / `75×47` nodes in `src/sim/field.ts:63-72`; tolerance formulas `8ε|φ|max + 2εL|∇φ|` and `8Nε scaled by the integrated value` at `phase-VER-5F-slice.md:25` vs `8*eps*4 + 2*eps*37*0.15` and unscaled `200*8*eps` in `VER-5F-mutants.json:62,72`), underspecified thresholds for three static test fixes (`phase-VER-5F-slice.md:44-46`), and omission of `unpackSimParams` from the `B1` hook points in `phase-FIX-5F-slice.md:25` for the bit-24 round-trip test (`phase-FIX-5F-slice.md:37`).
- **Impact:** Required cross-checking `src/sim/field.ts`, `src/webgpu/layout.ts`, `tests/webgpu/layout.test.ts`, and hand-evaluating both exact and ceiling tolerance formulas across `C1`–`C3`, `G1`–`G4`, and `B1`–`B2` to confirm zero blockers exist.
- **Workaround:** Documented as Major/Nit findings `G1-1`, `G1-2`, `G2-1`, `G2-2`, `G3-1`–`G3-3`, `G5-1`, `G6-1`, and `G6-2` in `.agent/tmp/phase-VER-5F-FIX-5F-goldfish.md`.
- **Suspected cause:** Shorthand upper-bound substitutions in `docs/audits/VER-5F-mutants.json` (`M4`, `M6`, `M7`) and condensed prose in the `VER-5F` / `FIX-5F` slice bullets.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase VER-5F & Phase FIX-5F` → clarify `(74×46 cells / 75×47 nodes at dx = 0.5)`, define `L`, `|φ|max`, `|∇φ|` and explicit static-fix thresholds in `VER-5F`, and include `unpackSimParams` alongside `packSimFlags` in `FIX-5F`'s `src/webgpu/layout.ts` hook point.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phases `VER-5F` and `FIX-5F` and `docs/audits/VER-5F-mutants.json` (2026-11-04)
