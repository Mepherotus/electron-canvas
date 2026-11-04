# Worker Friction Log

Append-only friction log for **workers executing ladder phases**. Record friction met while implementing a phase: ambiguous prompts, missing hook points, broken commands, slow or misleading tests, environment problems, Worker Contract rules that were hard to follow.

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

### 2026-11-04 | HOTFIX-1 | minor | spec
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing absolute step material semantics in `SimulationSession.applyLessonStep` (`src/ui/sessionController.ts`).
- **Friction:** `DEFAULT_MATERIALS[MaterialCode.Silicon]` defines `freeingEnergy: 1.5` and `bindingEnergy: 0.8`, whereas `updateMaterialSpec(code, patch)` sets `mat.freeingEnergy = mat.bindingEnergy` whenever `patch.bindingEnergy !== undefined && patch.freeingEnergy === undefined`, and `LessonStep.materialOverrides` has type `Partial<{ valenceElectrons: number; bondSlots: number; bindingEnergy: number; bondStiffness: number; energyOffset: number }>` (excluding `freeingEnergy`). Naively computing `target = { ...DEFAULT_MATERIALS[c], ...step.materialOverrides?.[c] }` leaves `target.freeingEnergy = 1.5` when `step.materialOverrides?.[c]` overrides `bindingEnergy: 0.04`.
- **Impact:** 1 extra `npm run typecheck` cycle (~15 s) to align `target.freeingEnergy = Math.max(0, Number(ov.bindingEnergy))` when `ov?.bindingEnergy !== undefined`.
- **Workaround:** Set `target.freeingEnergy = Math.max(0, Number(ov.bindingEnergy))` whenever `ov?.bindingEnergy !== undefined` before diffing `MaterialPatch` fields against `MATERIALS[c]`.
- **Suspected cause:** Legacy `freeingEnergy` field in `DEFAULT_MATERIALS` (`src/sim/materials.ts:102,114,126`) differs from `bindingEnergy` (`1.5` vs `0.8`) while `updateMaterialSpec` couples them when `freeingEnergy` is omitted from a patch.
- **Proposed fix:** `src/sim/materials.ts` → Unify `DEFAULT_MATERIALS[Silicon|Donor|Acceptor].freeingEnergy` with `bindingEnergy` (`0.8`) or document the `freeingEnergy` coupling in `MaterialPatch`.
- **Status:** scheduled → `PHYS-3`

### 2026-11-04 | DOCS-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Low)
- **Task:** Implementing Phase DOCS-1 remaining review items (F-3, F-4, F-5) across `AGENTS.md`, `.agent/workflows/ladder.md`, and `.agents/plugins/electron-canvas/skills/`.
- **Friction:** None — the 2026-11-04 Elephant handoff notes specified exact targets and diffs, and `HOTFIX-1` had already restored green `npm test`.
- **Impact:** 0 retries.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `scripts/elephant-pack.ts:222` → Include `[--include-spec]` in the `--help` usage string so CLI `--help` matches `parseCliArgs` and `AGENTS.md` §1/§12.
- **Status:** open

### 2026-11-04 | CI-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Adding `.github/workflows/ci.yml` for continuous integration on push to `main` and pull requests, verifying in a clean clone, and confirming the first GitHub Actions run on `main`.
- **Friction:** None — every CI step passed on the first run in both the clean `/tmp` clone and the GitHub-hosted runner (3m34s).
- **Impact:** 0 retries.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `scripts/graph-semantic.mjs` → Include `os.homedir() + '/.local/bin'` when resolving `graphify` so `npm run graph:semantic` finds `uv tool` installs even when the sandbox strips `~/.local/bin` from `PATH`.
- **Status:** rejected: the script already adds `~/.local/bin`, and `graphify` ran; `agy` was the missing tool, fixed in `scripts/graph-semantic.mjs`


### 2026-11-04 | UI-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing Phase UI-1 (Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading) and verifying on a clean `127.0.0.1:8124` origin.
- **Friction:** None — the Goldfish-reviewed handoff spec was complete and unambiguous; in our scratch CDP verification script, clicking `#btn-diff-confirm` (`confirmDiffDialog`) awaits `rebuildEngines(true)` (`WebGPUEngine.create`) before updating `localStorage` and `#canvas-diff-badge`, which takes ~800–1000 ms on headless Chrome over Vulkan/Dawn.
- **Impact:** 1 extra run of `capture-ui1.mjs` (~45 s) after replacing a fixed `sleep(500)` with a poll for `data-diff-state === 'pristine'`.
- **Workaround:** Poll `data-diff-state === 'pristine'` after `#btn-diff-confirm` click in the CDP verification script.
- **Suspected cause:** Async `WebGPUEngine.create` inside `BrowserApp.confirmDiffDialog` (`src/ui/app.ts:967`).
- **Proposed fix:** none
- **Status:** open

### 2026-11-05 | HOTFIX-2 | blocker | spec
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Implementing Defect 2 (`SimulationSession.fromSerializedState` restoring `surroundingsTemperature` before `session.buildEngine()`).
- **Friction:** The Phase HOTFIX-2 spec instructs `fromSerializedState` to apply `surroundingsTemperature`, `activeDockTab`, `scopeMode`, and `spotlightRect` before `session.buildEngine()`. However, `new Engine(this.scene, this.world)` (`src/sim/engine.ts:154-158`) runs `checkStability(this.world, maxDensity)` where `maxDensity = 1.0` whenever the scene has Metal contacts (`dx = 0.5`, `epsilon0 = 1`), requiring `surroundingsTemperature >= 0.25` (`dx / lambda_D <= 1.0`). In `f1-materials-first-principles`, step 0 sets `temperature: 0.15` (`dx/lambda_D = 1.2910 > 1.0`) and step 2 sets `temperature: 0.05` (`dx/lambda_D = 2.2361 > 1.0`). `applyLessonStep` succeeds only because it calls `this.engine.setSurroundingsTemperature(step.temperature)` *after* `buildEngine()`. Setting `session.world.surroundingsTemperature` *before* `session.buildEngine()` causes `fromSerializedState` to throw `StabilityError: Simulation stability check failed: Debye length condition violated: dx/lambda_D = 2.2361 > 1.0` on steps 0 and 2 of `f1-materials-first-principles` (and whenever a user lowers `#slider-temp` below `0.25`, since `#slider-temp` allows `[0.05, 1.50]`), which `resolveStartupSession` catches and treats as a corrupt snapshot—clearing `STORAGE_KEY` and discarding the user's edits. Moreover, if a structural material change (e.g. `valenceElectrons` or `bondSlots`) or grid resize triggers `buildEngine()` / `rebuildEngines()` while `session.world.surroundingsTemperature < 0.25`, `new Engine` will also throw unless `buildEngine()` clamps or restores `surroundingsTemperature` after `new Engine`.
- **Impact:** Blocked Phase HOTFIX-2 per Worker Contract Rule 3; reverted working tree changes and set status to `BLOCKED`.
- **Workaround:** none — blocked for Elephant review.
- **Suspected cause:** Handoff spec (`docs/IMPLEMENTATION-LADDER.md` Phase `HOTFIX-2` Defect 2) placed `surroundingsTemperature` assignment before `session.buildEngine()` without accounting for `new Engine` running `checkStability` against `surroundingsTemperature >= 0.25` while `#slider-temp` (`[0.05, 1.50]`) and `f1-materials-first-principles` steps 0 (`0.15`) and 2 (`0.05`) use temperatures below `0.25`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (Phase `HOTFIX-2` Defect 2) → Apply `surroundingsTemperature` *after* `session.buildEngine()` in `fromSerializedState` (setting both `session.world.surroundingsTemperature` and `session.engine.setSurroundingsTemperature(T)`), or have `SimulationSession.buildEngine()` construct `new Engine` with `Math.max(0.25, this.world.surroundingsTemperature)` for the initial Debye check and then call `this.engine.setSurroundingsTemperature(this.world.surroundingsTemperature)` so `buildEngine()` / `rebuildEngines()` never throws when `surroundingsTemperature` is in the valid slider/step range `[0.05, 0.25)`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` `HOTFIX-2` Defect 5


### 2026-11-05 | HOTFIX-2 | blocker | spec
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Running full `npm test` verification gate after implementing Defects 1–5 of Phase `HOTFIX-2`.
- **Friction:** All 55 tests in `tests/ui/share.test.ts` and `tests/ui/canvas-divergence.test.ts` (including all 6 new Defect 1–5 tests) and 68/69 test files in `npm test` passed, but `tests/ui/lessons.test.ts` failed on `lessons/f1-materials-first-principles.json`. Specifically, `lessons/f1-materials-first-principles.json` is a `v: 1` state with `stepIndex: undefined`, `surroundingsTemperature: undefined`, `worldOverrides: { surroundingsTemperature: 0.25 }`, and `steps[0].temperature: 0.15`. In `SimulationSession.fromSerializedState` (`src/ui/sessionController.ts:2405-2415`), `state.stepIndex === undefined` on a preset with steps resolves `session.appliedStepIndex = 0`. Per Defect 2 spec ("If a field is absent (`v: 1`, or a `v: 2` state written before this phase), use the value of the step at `appliedStepIndex` when that step defines it, reading `step.temperature` for `surroundingsTemperature`"), `fromSerializedState` sets `session.world.surroundingsTemperature = 0.15`. That breaks `tests/ui/lessons.test.ts` in two places on `f1-materials-first-principles.json`: line 119 asserts `expect(session.world[key as keyof typeof session.world]).toBe(val)` for every key in `state.worldOverrides` (`AssertionError: expected 0.15 to be 0.25`), and line 132 constructs `const refEngine = new Engine(refScene, session.world)` directly (bypassing `session.buildEngine()`), which throws `StabilityError: Simulation stability check failed: Debye length condition violated: dx/lambda_D = 1.2910 > 1.0` when `session.world.surroundingsTemperature === 0.15`.
- **Impact:** Blocked Phase `HOTFIX-2` per Worker Contract Rule 3 (cannot modify or weaken `tests/ui/lessons.test.ts` outside phase scope); reverted working tree changes and set status to `BLOCKED`.
- **Workaround:** none — blocked for Elephant review.
- **Suspected cause:** The Defect 5 in-memory prototype verified `SimulationSession.fromSerializedState` + `session.buildEngine()`, whereas `tests/ui/lessons.test.ts:117-135` asserts `session.world` equals `state.worldOverrides` verbatim and calls `new Engine(refScene, session.world)` directly on `v: 1` `lessons/*.json` files where `stepIndex` and `surroundingsTemperature` are absent.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (Phase `HOTFIX-2`) → Either include `tests/ui/lessons.test.ts:117-135` in `HOTFIX-2` scope (accounting for `steps[0].temperature` overriding `worldOverrides.surroundingsTemperature` and constructing `refEngine` at `Math.max(session.world.surroundingsTemperature, lessonT)`), or specify that `fromSerializedState` only falls back to `appliedStep.temperature` when `state.worldOverrides?.surroundingsTemperature === undefined` (or when `state.stepIndex !== undefined`).
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` `HOTFIX-2` Defect 2 fallback rule
