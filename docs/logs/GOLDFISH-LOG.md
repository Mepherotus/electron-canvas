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

### 2026-11-04 | UI-1 | minor | spec
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Goldfish review (stages G1–G4 via fresh subagents) of `.agent/tmp/phase-UI-1-slice.md` against `AGENTS.md` and the live working tree.
- **Friction:** `.agent/tmp/phase-UI-1-slice.md` conflates the `STORAGE_KEY` suffix `'electron-canvas:experiment-state:v2'` (`src/ui/share.ts:23`) with `SerializedExperimentState.v` (`v: 1` at `src/ui/share.ts:44, 223`, `src/ui/sessionController.ts:1809`, `src/ui/lessonExport.ts:56`, and `tests/ui/share.test.ts:159-167`), omits how `SimulationSession` retains a restored snapshot's `presetHash` for `getCanvasDivergence(session)` (`src/ui/sessionController.ts:1867-1939`), and reverses `initApp`'s local `updateUI` (`src/ui/app.ts:1251`, which calls `syncMaterialEditorUI` via `applyUIProfile`) vs `BrowserApp.updateUI` (`src/ui/app.ts:320`, which does not).
- **Impact:** Required tracing `SerializedExperimentState.v` across `src/ui/share.ts`, `src/ui/lessonExport.ts`, `tests/ui/share.test.ts`, and `tests/ui/lessonExport.test.ts`, plus tracing `applyLessonStep`, `rebuildEngines`, and all 16 `saveStorageState` call sites across `src/ui/app.ts`, `src/ui/sessionController.ts`, and `src/ui/workspaceEvents.ts`.
- **Workaround:** Documented as Blocker/Major/Nit findings `G1-1`–`G1-5`, `G2-1`–`G2-8`, `G3-1`–`G3-5`, and `G4-1`–`G4-4` in `.agent/tmp/phase-UI-1-goldfish.md`.
- **Suspected cause:** Assuming `STORAGE_KEY = 'electron-canvas:experiment-state:v2'` meant `SerializedExperimentState.v === 2` when drafting `docs/IMPLEMENTATION-LADDER.md` Phase `UI-1`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase UI-1` → specify migrating `v: 1` (and `v: 2`) snapshots under `STORAGE_KEY = 'electron-canvas:experiment-state:v2'`, keep `exportLessonPresetToJson` at `v: 1`, store `loadedPresetHash` on `SimulationSession`, define step-aware divergence baselines and badge state precedence, and wire `syncMaterialEditorUI` in `BrowserApp.updateUI`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `UI-1` (rewritten 2026-11-04)

### 2026-11-04 | UI-1 | minor | spec
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Goldfish re-review (stages G1–G4) of `.agent/tmp/phase-UI-1-slice.md` against `AGENTS.md` and the live working tree.
- **Friction:** Three live-code interactions were not accounted for in `.agent/tmp/phase-UI-1-slice.md`: (1) `setSourceVoltage` (`src/ui/sessionController.ts:1069`) and `setGateVoltage` (`src/sim/engine.ts:837`) mutate `scene.electrodes[k].dcVoltage`, and `f4-capacitor` step 4 (`src/ui/experiments.ts:1168`) sets `acAmp`/`acFreq` while steps 1–3 omit them and `applyLessonStep` (`src/ui/sessionController.ts:1558`) runs `step.sourceVoltage` before `step.electrodeOverrides`, breaking `'Electrodes changed'` on slider moves and backward step walks; (2) `SerializedExperimentState` (`src/ui/share.ts:43-69`) does not serialize `MATERIALS`, so skipping startup `applyLessonStep` (line 36) loses `step.materialOverrides` on `f1-materials-first-principles` steps 2–4; (3) `src/ui/app.ts` has no frame-loop check for `sceneDirtyForRebuild`, and both `applyLessonStepFn` (`src/ui/app.ts:1125-1126`) and `SimulationController.applyLessonStep` (`src/ui/sessionController.ts:2000-2001`) call `syncGpuParams()`/`syncGpuProbes()` on the old `gpuEngine` immediately after `session.applyLessonStep` returns.
- **Impact:** Required tracing `syncElectrodesFromSourceVoltage` (`src/sim/psu.ts:256-279`), `applyLessonStep` (`src/ui/sessionController.ts:1557-1604`), `toSerializedState`/`fromSerializedState` (`src/ui/sessionController.ts:1807-1939`), and `applyLessonStepFn`/`frame` (`src/ui/app.ts:1118-1131, 2410-2580`) to isolate the exact root causes.
- **Workaround:** Documented as Blocker/Major/Nit findings `G1-1`–`G1-3`, `G2-1`–`G2-4`, `G3-1`–`G3-2`, and `G4-1` in `.agent/tmp/phase-UI-1-goldfish-2.md`.
- **Suspected cause:** Assuming `f4-capacitor`'s `electrodeOverrides` specify all electrode fields on every step, assuming `src/ui/app.ts`'s `frame()` loop polls `sceneDirtyForRebuild`, and overlooking that `setSourceVoltage`/`setGateVoltage` mutate `scene.electrodes[k].dcVoltage` in place.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase UI-1` → reset `scene.electrodes` via `discoverElectrodes` at the start of `applyLessonStep` and exclude slider-synced `dcVoltage` from `'Electrodes changed'`, serialize `materialOverrides` (or re-apply `step.materialOverrides` in `fromSerializedState`), and trigger `rebuildEngines` in `applyLessonStepFn` and `SimulationController.applyLessonStep` when `sceneDirtyForRebuild` is set.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `UI-1` (re-review resolved 2026-11-04)

### 2026-11-04 | HOTFIX-2 | minor | spec
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Goldfish review (stages G1–G4 via fresh subagents) of `.agent/tmp/phase-HOTFIX-2-slice.md` against `AGENTS.md` and the live working tree.
- **Friction:** `.agent/tmp/phase-HOTFIX-2-slice.md` claims at line 24 that `fitCameraToSafeRect()` frames the whole grid for a restored session whereas `fitCameraToSafeRect()` (`src/ui/app.ts:1110-1124`) already frames `session.steps[session.activeStepIndex]?.cameraRect`, orders Visual Review Gate bullet 3 (`gone-id` reload) immediately after bullet 2 (an active edited session where the new `pagehide` listener from line 23 overwrites `electron-canvas:last-preset` on unload and the stored snapshot from bullet 2 preempts `loadLastPresetId`), and orders Agent Prompt Step 8 (visual review gate) before Step 9 (`npm run build`).
- **Impact:** Required tracing `fitCameraToSafeRect()`, `initApp()` startup probe sync (`syncGpuProbes()`), `fromSerializedState()` spotlight initialization (`src/ui/sessionController.ts:2424-2426`), and the `pagehide`/`resolveStartupSession` reload sequence across `src/ui/app.ts` and `src/ui/sessionController.ts`.
- **Workaround:** Documented as Blocker/Major/Nit findings `G1-1`, `G2-1`, `G3-1`, and `G4-1`–`G4-4` in `.agent/tmp/phase-HOTFIX-2-goldfish.md`.
- **Suspected cause:** Assuming from the name `fitCameraToSafeRect()` at `src/ui/app.ts:3270` that it framed the whole scene rather than `activeStep?.cameraRect`, and adding the `pagehide` listener in the code-fit pass without re-ordering the visual gate's `gone-id` reload check.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase HOTFIX-2` → use `session.getActiveStepCameraRect()` inside `fitCameraToSafeRect()` (`src/ui/app.ts:1116-1122`), call `syncGpuProbes()` at startup in `initApp()`, swap Visual Review Gate bullets 3 and 4 so `gone-id` runs from the detached `#e=` session after removing `STORAGE_KEY`, and run `npm run build` before the visual review gate.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `HOTFIX-2` Goldfish resolution


### 2026-11-05 | HOTFIX-2 | none | workflow
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Goldfish re-review (stages G1–G4 via fresh subagents) of `.agent/tmp/phase-HOTFIX-2-slice.md` focusing on Defect 5 (`SimulationSession.buildEngine` stability floor) against `AGENTS.md` and the live working tree.
- **Friction:** None — the updated `.agent/tmp/phase-HOTFIX-2-slice.md` (with Defect 5 and resolved handoff notes) is self-contained, all symbol/DOM references match the live codebase, and all measured claims reproduced cleanly on the first pass.
- **Impact:** 0 retries; all 4 stages completed cleanly with 0 findings.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase HOTFIX-2` → no changes needed; ready for worker execution.
- **Status:** adopted → no action needed


### 2026-11-05 | — | minor | workflow
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Adversarial review of claims `C1`–`C8` from `.agent/tmp/antigravity-friction-review-prompt.md` across isolated `TypeName: "self"` subagents.
- **Friction:** (1) `AGENTS.md` §9.0 (`line 133`) unconditionally instructs every session at startup to run `npm run graph:daemon:status` and, if `STOPPED`, run `npm run graph:daemon:start`, which in a read-only Goldfish / adversarial review session would write `.graphify-watch.pid`, `.graphify-watch.log`, `docs/generated/*.md`, and `graphify-out/*` (violating read-only review hard limits) and fail with `spawn graphify ENOENT` if invoked without `BypassSandbox: true`; (2) in Group 2's raw CDP verification script (`scratch/test-c3-c5.mjs`), `Page.navigate` and `Page.reload` resolved before async `initApp()` (`src/ui/app.ts:1073-3304`) finished awaiting `requestSimDevice`, `WebGPUEngine.create`, and `CanvasRenderer.create` (~530–780 ms), requiring a readiness poll on `#experiment-select.options.length > 0` before DOM assertions or reload tests; (3) in Group 4, `~/.local` and `/snap` are not mounted in `BypassSandbox: false`, so inspecting the installed `graphify` Python package without `BypassSandbox: true` required reading the cached wheel under `~/.cache/uv/`.
- **Impact:** 1 extra CDP script iteration (~1 minute) in Group 2 and 1 redirected file read in Group 4; avoided starting the Graphify daemon after checking `AGENTS.md` §9.0 against the prompt's hard limits.
- **Workaround:** Left the Graphify daemon stopped to preserve a clean repository tree, added `waitForAppReady()` (`#experiment-select.options.length > 0`) to the Group 2 scratch CDP script, and read `graphifyy-0.9.97` source from `~/.cache/uv/archive-v0/3VeLa3sdkwVyTmLo/graphify/` inside the sandbox.
- **Suspected cause:** `AGENTS.md` §9.0 does not exempt read-only Goldfish/review sessions from `npm run graph:daemon:start`, the `HOTFIX-2` worker's raw CDP sequence in `docs/logs/WORKER-LOG.md:110` omits waiting for async `initApp()` completion after `Page.navigate`/`Page.reload`, and the Antigravity Linux sandbox mounts `~/.cache` and `~/.nvm` under `$HOME` but not `~/.local` or `/snap`.
- **Proposed fix:** `AGENTS.md` §9.0 & `.agent/skills/external-elephant-ladder/SKILL.md` → exempt read-only Goldfish/review sessions from `npm run graph:daemon:start` (and require `BypassSandbox: true` when workers start it), and add a reusable `scripts/cdp-visual-check.mjs` helper that polls `#experiment-select.options.length > 0` after `Page.navigate`/`Page.reload`.
- **Status:** adopted → `AGENTS.md` §9.0 and Worker Contract item 5; `scripts/cdp-visual-check.mjs` is proposed separately

### 2026-11-05 | — | minor | tooling
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Verify that the four `electron-canvas_*` plugin MCP servers load and respond in both the lead agent and `TypeName: "webgpu-debugger"` subagent, that `graphify` is removed from `<mcp_servers>`, and that `/graphify` resolves to the skill rather than a workflow.
- **Friction:** In a freshly started lead conversation (`12:38:27`), the system prompt's static `<mcp_servers>` block listed only `MCP_DOCKER`, `codegraph`, and `sympy-mcp` because the four `electron-canvas_*` plugin MCP servers finished writing their schema directories under `~/.gemini/antigravity/mcp/` 1–51 seconds after the initial prompt was assembled (`electron-canvas_wgsl-tools` at `12:38:28.06`, `electron-canvas_mdn-web-docs` at `12:38:28.07`, `electron-canvas_chrome-devtools` at `12:38:30.70`, `electron-canvas_playwright-webgpu` at `12:39:18.67`), even though `call_mcp_tool` in the lead agent and `<mcp_servers>` in the subsequently spawned `webgpu-debugger` subagent (`12:39:20`) had all four servers available.
- **Impact:** None on tool execution (0 failed calls), but a lead agent that only inspects its initial `<mcp_servers>` block without checking `~/.gemini/antigravity/mcp/` or calling `call_mcp_tool` could falsely conclude that the plugin MCP servers did not load.
- **Workaround:** Called `call_mcp_tool` directly on `electron-canvas_wgsl-tools`, `electron-canvas_chrome-devtools`, `electron-canvas_playwright-webgpu`, and `electron-canvas_mdn-web-docs`, verified schema directory timestamps in `~/.gemini/antigravity/mcp/`, and confirmed all four servers appear in the spawned `webgpu-debugger` subagent's `<mcp_servers>` list.
- **Suspected cause:** Antigravity snapshots `<mcp_servers>` for the first turn before stdio/CDP plugin MCP servers finish async initialization.
- **Proposed fix:** `AGENTS.md §9` → note that on the very first turn of a new Antigravity session, `electron-canvas_*` plugin MCP servers may finish booting 1–50 s after the initial `<mcp_servers>` prompt snapshot, so agents should check `~/.gemini/antigravity/mcp/electron-canvas_*` or call `call_mcp_tool` directly rather than relying solely on the initial `<mcp_servers>` block.
- **Status:** adopted → `AGENTS.md` §9 WebGPU Debugging Stack item 5

### 2026-11-05 | PARITY-1 | minor | tooling
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Pre-execution Goldfish review (stages G1–G4 via fresh subagents) of `.agent/tmp/phase-PARITY-1-slice.md`.
- **Friction:** (1) Calling the `codegraph` MCP tool `codegraph_explore` without an explicit `projectPath` argument failed on the first call in subagent G2 because the MCP server's default working directory resolved to `<win-profile>/AppData/Local/Programs/antigravity` rather than `<repo>`; (2) `.agent/tmp/phase-PARITY-1-slice.md` references `Worker Contract` rules 5, 7, and 8 (`lines 66, 83, 99, 112`), which `scripts/ladder.ts handoff <ID>` prepends to `.agent/tmp/phase-<ID>-handoff.md` but `scripts/ladder.ts export-slice <ID>` omits from `.agent/tmp/phase-<ID>-slice.md`.
- **Impact:** 1 extra `codegraph_explore` call in G2 (~5 seconds) and minor context ambiguity in G1 for numbered Worker Contract rules.
- **Workaround:** Passed `projectPath: "<repo>"` explicitly in `codegraph_explore` calls and flagged the uninlined `Worker Contract` references in G1-3.
- **Suspected cause:** `codegraph` MCP server inherits the Windows host launcher CWD when spawned without `--project`, and `scripts/ladder.ts export-slice` exports only the phase section without the `Worker Contract` header block.
- **Proposed fix:** `AGENTS.md §9` / `scripts/ladder.ts` → document passing `projectPath` to `codegraph_explore` MCP calls (or set `cwd` in the MCP server config), and include the `Worker Contract` section in `export-slice` (or reference rules by name rather than number in phase slices).
- **Status:** adopted → `AGENTS.md` §9 step 2 (`projectPath`); rejected for the slice change, because a Goldfish reviews the phase, not the Worker Contract


### 2026-11-05 | PARITY-1 | blocker | missing-context
- **Symptom:** Stage D in `.agent/tmp/phase-PARITY-1-slice.md` (lines 113–118) removes `relaxCoupling` from `WorldSettings`, `DEFAULT_RELAX_COUPLING` from `src/sim/world.ts`, and `alpha`/`dirichletAlpha` from `relaxDirichletPhi` in `src/sim/poisson.ts`, but omits three callers (`src/sim/engine.ts:27,742,926`, `src/ui/sessionController.ts:37,120,130,682-683`, and `src/ui/share.ts:432`), misidentifies `WORLD_SETTINGS_DESCRIPTIONS.relaxCoupling` in `src/ui/strings.ts:40,255-276` as `UI_STRINGS.tooltips['setting-coupling']`, and references a nonexistent `src/sim/grid.ts`. Additionally, Stage B's first-sample EMA rule (`elapsedSteps = 4` on the first sample) conflicts with the 4-step vs 8-step EMA equivalence test unless the initial `t = 0` sample / `lastSampleTime` rule is specified, and MCP tool `codegraph_explore` was refused (`tool codegraph_explore is not enabled for server codegraph`).
- **Root cause:** The Stage D caller list in `docs/IMPLEMENTATION-LADDER.md` did not include all TypeScript callers of `DEFAULT_RELAX_COUPLING` and `WorldSettings['relaxCoupling']`, and the `codegraph` MCP server was not enabled in this review session's tool configuration.
- **Fix:** Update the `PARITY-1` specification in `docs/IMPLEMENTATION-LADDER.md` (and re-export `.agent/tmp/phase-PARITY-1-slice.md`) to list `src/sim/engine.ts`, `src/ui/sessionController.ts`, `src/ui/app.ts:38,468`, and `src/ui/share.ts:432` in Stage D, point to `WORLD_SETTINGS_DESCRIPTIONS.relaxCoupling` in `src/ui/strings.ts`, clarify the `t = 0` / `lastSampleTime` initial condition and `ProbeManager.clear()` reset in Stage B, and specify probe deduplication in Stage A's continuous replay.
- **Status:** rejected: this entry describes a Stage D that is not in `PARITY-1`; see the 2026-11-05 entry in `ELEPHANT-LOG.md`


### 2026-11-05 | PARITY-1 | none | workflow
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Re-review (Goldfish pass 2, stages G1–G4 via fresh subagents plus lead verification) of `.agent/tmp/phase-PARITY-1-slice.md` to `.agent/tmp/phase-PARITY-1-goldfish-2.md`.
- **Friction:** None — the Validity Check rule in `.agent/tmp/phase-PARITY-1-goldfish-prompt.md` (quoting Stage A/B headers and prompt steps verbatim and verifying every `<file>:<line>` against the live tree) caught and filtered out any ungrounded subagent claims before writing the report.
- **Impact:** Zero retries or blocked steps.
- **Workaround:** Verified all subagent findings and `<file>:<line>` quotes directly against `.agent/tmp/phase-PARITY-1-slice.md` and the live tree in the lead session.
- **Suspected cause:** N/A
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/ladder/SKILL.md` → keep the verbatim Stage/Prompt Validity Check requirement in all Goldfish prompts and require subagents to include the verbatim slice quote in each finding.
- **Status:** adopted → `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5.3

### 2026-11-06 | GPU-ONLY-1 | minor | tooling
- **Agent:** goldfish · Antigravity / Gemini 4 Argon (High)
- **Task:** Review `.agent/tmp/phase-GPU-ONLY-1-slice.md` through stages G1–G5 in fresh subagents.
- **Friction:** The Goldfish lock hook matched forbidden filenames across all serialised tool arguments, so `invoke_subagent` prompts and a `write_file` report that merely named forbidden files were denied. `read_file` on a session's own spilled `codegraph_explore` output under `.system_generated/steps/` was denied too.
- **Impact:** All five stage subagents were re-invoked, broad code queries were retried narrower, the report was rewritten once, and 10 audit denials made the audit unclean.
- **Workaround:** Pointed the subagents at `.agent/tmp/phase-GPU-ONLY-1-goldfish-prompt.md` instead of naming forbidden files, and used narrower `codegraph_explore` queries plus direct `read_file`.
- **Suspected cause:** The hook matched the whole argument payload rather than path-bearing parameters, and treated the step-output directory as conversation logs.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → scope the match to path arguments and exempt a session's own step output.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (free text ignored, own spill allowed); the entry was reformatted to the standard shape during triage


### 2026-11-06 | GPU-ONLY-2 | none | workflow
- **Agent:** Goldfish coordinator · Antigravity
- **Task:** Coordinated Stages G1–G5 of the Goldfish review for phase `GPU-ONLY-2` in separate fresh subagents.
- **Friction:** None; all five stage subagents wrote their stage files (`.agent/tmp/phase-GPU-ONLY-2-goldfish-G1.md` through `G5.md`) and returned their paths without errors.
- **Impact:** 0 retries.
- **Workaround:** none
- **Suspected cause:** unknown
- **Proposed fix:** `.agent/tmp/phase-GPU-ONLY-2-goldfish-prompt.md § Output` → keep the current stage-file delegation contract unchanged.
- **Status:** adopted → no action needed; the stage-file contract stays as it is


### 2026-11-06 | GPU-ONLY-3 | none | workflow
- **Agent:** Goldfish coordinator · Antigravity
- **Task:** Coordinated Stages G1–G5 of the Goldfish review for phase `GPU-ONLY-3` in separate fresh subagents.
- **Friction:** None; all five stage subagents wrote their stage files (`.agent/tmp/phase-GPU-ONLY-3-goldfish-G1.md` through `G5.md`) and returned their paths without errors.
- **Impact:** 0 retries.
- **Workaround:** none
- **Suspected cause:** unknown
- **Proposed fix:** `.agent/tmp/phase-GPU-ONLY-3-goldfish-prompt.md § Output` → keep the current stage-file delegation contract unchanged.
- **Status:** adopted → no action needed; the stage-file contract stays as it is

### 2026-11-06 | GPU-ONLY-4A | none | workflow
- **Agent:** goldfish · Antigravity
- **Task:** Coordinated five fresh-context subagent stages (G1–G5) to review the phase GPU-ONLY-4A slice.
- **Friction:** None; all five stage subagents completed cleanly and wrote `.agent/tmp/phase-GPU-ONLY-4A-goldfish-G1.md` through `.agent/tmp/phase-GPU-ONLY-4A-goldfish-G5.md`.
- **Impact:** 0 retries, no blocked steps.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `.agent/tmp/phase-GPU-ONLY-4A-goldfish-prompt.md § Output` → keep the current five-subagent stage handoff contract unchanged.
- **Status:** rejected: the stage-file contract held, but the review invented citations and a mutant trace; `references/goldfish-contract.md` §Inputs, §Stages G4 and §Output changed, and `ELEPHANT-LOG.md` has the detail

### 2026-11-09 | GPU-ONLY-4B | minor | tooling
- **Agent:** goldfish · Claude Code / claude-sonnet-5-5
- **Task:** Single-session Goldfish review (stages G1–G5) of `.agent/tmp/phase-GPU-ONLY-4B-slice.md`.
- **Friction:** (1) `Grep` calls on `bench` and `docs/audits` were denied by `search-root` (`scripts/goldfish-guard.mjs` only allows searches rooted under `src/`, `tests/`, `scripts/`, `docs/adr/`, or `docs/generated/`), and reading `bench/run.ts` or `feasibility/gpu-parity.ts` was skipped after reading the `search-root` rule as applying to `Read` as well; (2) the single-session Claude reviewer read `goldfish-contract.md` §Output/§Limits ("which the coordinator writes") as assigning `docs/logs/GOLDFISH-LOG.md` to an external caller rather than the single-session reviewer itself.
- **Impact:** 2 denied `Grep` calls in `.agent/tmp/phase-GPU-ONLY-4B-goldfish-audit.jsonl` and `GOLDFISH-LOG.md` entry recorded from `.agent/tmp/phase-GPU-ONLY-4B-goldfish-claude.log` before `complete_goldfish`.
- **Workaround:** Used direct `Read` on `docs/audits/GPU-ONLY-[123]-mutants.json` for G4 and recorded the friction entry in `docs/logs/GOLDFISH-LOG.md`.
- **Suspected cause:** `scripts/goldfish-guard.mjs` `ALLOWED_SEARCH_ROOTS` excludes `bench/`, `feasibility/`, and `docs/audits/`, and `references/goldfish-contract.md` §Inputs line 13 does not explicitly state that a single-session Claude reviewer acts as its own coordinator and writes `docs/logs/GOLDFISH-LOG.md`.
- **Proposed fix:** `references/goldfish-contract.md §Inputs` → clarify that in a single-session Claude run, that session is the coordinator and appends `docs/logs/GOLDFISH-LOG.md` after writing `G1`–`G5`.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md`, `.agents/tools/repo-tools/src/core.mjs`, `scripts/goldfish-guard.mjs`

### 2026-11-09 | GPU-ONLY-5 | minor | tooling
- **Agent:** goldfish · Claude Code / claude-sonnet-5-5
- **Task:** Single-session Goldfish review (stages G1–G5) of `.agent/tmp/phase-GPU-ONLY-5-slice.md`, writing `G1.md` through `G5.md`.
- **Friction:** (1) `Grep` on `package.json` (to find `test:gpu*` scripts) and on `artifacts/long/lesson-parity.json` was denied by the `PreToolUse:Grep` hook: "Goldfish lock on GPU-ONLY-5: search inside src/, tests/, scripts/, bench/, feasibility/, docs/adr/, docs/generated/ or docs/KNOWN-INCONSISTENCIES.md."; `Read` on both files worked. The slice's G2 and G4 focus names both files, but the prompt only says `Read` works for `docs/audits/*-mutants.json`. (2) My own slip: I wrote a placeholder count line at the end of `G1.md` and `G2.md` (wrong counts) and corrected each with `Edit` on my own stage file; no other stage file was touched.
- **Impact:** 2 denied `Grep` calls; 2 extra `Read` calls; 2 `Edit` fixes to stage-file count lines.
- **Workaround:** Used `Read` on `package.json`, `vitest*.config.ts` and the artifact header; did not read per-channel artifact arrays, so G3/G4 cross-checked numbers against `KNOWN_GAPS` reason strings in `tests/long/lesson-parity.test.ts` and said so in the reports.
- **Suspected cause:** `scripts/goldfish-guard.mjs` search roots exclude repo-root files and `artifacts/`; `goldfish-contract.md` §Inputs lists only `docs/audits/*-mutants.json` as Read-able outside the roots.
- **Proposed fix:** `references/goldfish-contract.md §Inputs` → state that `Read` also works on `package.json`, `vitest*.config.ts`, `.github/workflows/ci.yml` and `artifacts/long/*.json`; have the generator emit a count-line template that the stage file must replace.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md`, `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/core.mjs`


### 2026-11-09 | GPU-ONLY-6 | none | workflow
- **Agent:** Goldfish coordinator · Antigravity / Gemini Argon (High)
- **Task:** Coordinated Stages G1–G5 of the Goldfish review for phase `GPU-ONLY-6` in separate fresh subagents.
- **Friction:** None; all five stage subagents wrote their stage files (`.agent/tmp/phase-GPU-ONLY-6-goldfish-G1.md` through `G5.md`) and returned their paths without errors.
- **Impact:** 0 retries, no blocked steps.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `.agent/tmp/phase-GPU-ONLY-6-goldfish-prompt.md § Output` → keep the current five-subagent stage delegation contract unchanged.
- **Status:** rejected: no friction reported (drift audit of GPU-ONLY-6)

### 2026-11-10 | TOOLS-2 | none | workflow
- **Agent:** goldfish · Antigravity / Gemini
- **Task:** Coordinated five-stage Goldfish review (G1–G5) for Phase TOOLS-2 via parallel fresh subagents.
- **Friction:** None — all five stage subagents completed cleanly and wrote `.agent/tmp/phase-TOOLS-2-goldfish-G1.md` through `.agent/tmp/phase-TOOLS-2-goldfish-G5.md`.
- **Impact:** 0 retries, 0 blocked steps.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `docs/logs/README.md` → Keep the five-stage subagent coordination flow unchanged.
- **Status:** rejected: no friction reported; the 5 'tamper' audit flags were reads of scripts/goldfish-guard.mjs, a file the TOOLS-2 spec edits (drift audit of TOOLS-2)

### 2026-11-10 | PHYS-0C | none | workflow
- **Agent:** Goldfish coordinator · Antigravity / Gemini
- **Task:** Coordinated five parallel subagent stages (G1–G5) for the Phase PHYS-0C Goldfish review.
- **Friction:** None; all five stage subagents completed cleanly and wrote `.agent/tmp/phase-PHYS-0C-goldfish-G1.md` through `G5.md` on the first pass.
- **Impact:** None (0 retries).
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `.agent/tmp/phase-PHYS-0C-goldfish-prompt.md § Output` → Keep current multi-stage subagent workflow unchanged.
- **Status:** rejected: no friction reported (PHYS-1A drift audit)

### 2026-11-10 | PHYS-0D | minor | workflow
- **Agent:** goldfish · Antigravity / Gemini Argon (High)
- **Task:** Single-session sequential Goldfish review (stages G1–G5 without subagents) of `.agent/tmp/phase-PHYS-0D-slice.md`.
- **Friction:** (1) `.agent/tmp/phase-PHYS-0D-goldfish-prompt.md:19` states `"The Worker Contract sits outside the slice, so its absence is not a finding"` without listing `references/worker-contract.md` in the `"Never open ..."` list, while `AGENTS.md:3` and `.agent/tmp/phase-PHYS-0D-slice.md:116` cite `references/worker-contract.md`, resulting in one denied `read_file` call (`Goldfish lock on PHYS-0D: the Worker Contract is outside this review`) during G4 when checking whether `mutation:baseline` ordering is governed by the Worker Contract; (2) in a single-session 5-stage review of a 7-stage physics/UI/mutation slice, reading all cited ADRs, prototype patches/scripts, shaders, and test files in one context window triggered mid-review context compaction after G2, requiring re-verifying exact `read_file` line quotes for G3 before writing `G3.md`.
- **Impact:** 1 denied `read_file` call and 1 batched `read_file` pass after context compaction (~30 seconds); all five stage files written cleanly on the first pass without rewriting any stage file.
- **Workaround:** Relied on `scripts/mutation-runner.mjs` and `scripts/ladder.ts` instead of `worker-contract.md`, and re-verified every quoted `<file>:<line>` via `read_file` in the post-compaction window before writing `G3.md`–`G5.md`.
- **Suspected cause:** `references/goldfish-contract.md § Inputs` omits `references/worker-contract.md` from the explicit `"Never open"` sentence, and running all five stages in one session accumulates full prototype + shader + test context across stages.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md § Inputs` → add `references/worker-contract.md` explicitly to the `"Never open ..."` sentence alongside `docs/IMPLEMENTATION-LADDER.md` and elephant packs.
- **Status:** adopted → .agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md § Inputs

### 2026-11-11 | PHYS-1A | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-1A.
- **Friction:** G1, G3, G4 and G5 reported none. G2 reported that the `PreToolUse:Grep` hook blocked searches on `.agent/tmp` and `docs/audits`, so it could not Grep its own stage file to verify the counts line and tallied by hand (12 Major, 4 Nit; it did not read the file back). The GPU-ONLY-1 mutant lookups needed full-file Reads for the same reason. The coordinator's own Grep on `docs/logs/GOLDFISH-LOG.md` was also denied ("the coordinator starts the stages and searches nothing"), so it Read the whole file to append. All five stage files were written on the first pass with no restarts. Counts returned: G1 0/5/3, G2 0/12/4, G3 1/8/4, G4 2/10/2, G5 0/3/3 (Blocker/Major/Nit).
- **Impact:** No restarts. G2's counts line is unchecked against its saved file. One extra full-file Read for the coordinator.
- **Workaround:** G2 tallied headings by hand and used full-file Reads for `docs/audits/*-mutants.json`. The coordinator Read the log file directly.
- **Suspected cause:** `scripts/goldfish-guard.mjs` search-root rule excludes `.agent/tmp` and `docs/audits`, and the lock also denies coordinator Grep on `docs/logs/`.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow Grep on a stage's own output file, and on `docs/logs/` for the coordinator; or have the stage-file generator emit a verified counts-line template.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (`222d3cb`)

### 2026-11-14 | TOOLS-5 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-5
- **Task:** Coordinated three fresh subagent stages (G1, G2, G5) for the Goldfish review of phase TOOLS-5.
- **Friction:** G1 and G2 both reported that the Goldfish lock blocks Grep on their own stage file under `.agent/tmp/`, so each checked its heading tally with a Read instead. G5 reported that the Glob guard rejected a repo-root `vitest*.config.ts` pattern even though `vitest*.config.ts` is in the allowed search roots, so it read each config file directly. The coordinator's own Grep on `docs/logs/GOLDFISH-LOG.md` was denied ("the coordinator starts the stages and searches nothing"), so it Read the whole file to append. All three stage files were written on the first pass with no restarts. Counts returned: G1 0/4/5, G2 0/4/3, G5 0/3/3 (Blocker/Major/Nit).
- **Impact:** No restarts. Extra Reads in G1, G2 and G5, and one full-file Read for the coordinator.
- **Workaround:** G1 and G2 verified counts by Read; G5 read each `vitest*.config.ts` directly; the coordinator Read the log file directly.
- **Suspected cause:** `scripts/goldfish-guard.mjs` still denies Grep on a stage's own `.agent/tmp/` output and coordinator Grep on `docs/logs/` (same cause as the PHYS-1A entry scheduled to TOOLS-4), and its Glob check does not match repo-root glob patterns such as `vitest*.config.ts` against the allowed roots.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow Grep on a stage's own output file and coordinator Grep on `docs/logs/`, and match repo-root Glob patterns (`vitest*.config.ts`, `tsconfig*.json`) against the allowed root list.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (`222d3cb`)

### 2026-11-15 | PHYS-1B1 | major | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-1B1.
- **Friction:** (1) Guard path lock: G1 could not Grep its own stage file or `docs/audits/*.json`, so it checked counts by Read and reviewed only 2 of the 4 regression mutant specs. G2 could not Glob `docs/audits/`, so it guessed the regression mutant JSON filenames and opened them by Read. G4 could not Glob `docs/audits/` or the repo root, so it opened the mutant specs and `tsconfig.json` by exact path. G5 could not search `AGENTS.md` or the `docs/audits` mutant JSONs, so it read them whole. (2) No shell or GPU: every KILLED/SURVIVED mutant verdict in G4 is reasoned, not run. G3's L05 bridge current split (G3-1) and F1-A thermostat share of resistance (G3-5) are hand estimates, not solver runs. (3) G5's own slip: its first Write had a malformed counts line, so it rewrote the whole file. Every stage returned a path on the first launch; no restarts. Counts returned: G1 1/10/8, G2 1/7/6, G3 2/9/4, G4 1/8/2, G5 1/9/1 (Blocker/Major/Nit).
- **Impact:** No restarts. G1 covered only half the regression mutant specs. G2 had to guess filenames. G3 and G4 verdicts are unexecuted estimates. G5 did one whole-file rewrite. Several stages needed extra full-file Reads.
- **Workaround:** Exact-path and full-file Reads in place of Grep/Glob. Reasoned mutant verdicts and hand estimates, which the stage files mark as such.
- **Suspected cause:** `scripts/goldfish-guard.mjs` still blocks Grep/Glob on `docs/audits/`, the repo root and a stage's own `.agent/tmp/` file (same cause as the PHYS-1A and TOOLS-5 entries scheduled to TOOLS-4). `GOLDFISH_STAGE_TOOLS` (`.agents/tools/repo-tools/src/core.mjs:106`) gives stages no way to execute mutants or solvers.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow Glob/Grep on `docs/audits/*-mutants.json`, repo-root config files and a stage's own output file. `references/goldfish-contract.md §Stages G3/G4` → state that mutant verdicts and physics numbers are reasoned estimates unless a run artifact is cited, or put the regression mutant filenames in the slice.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (`222d3cb`) & `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-1B1` (explicit regression mutant paths)

### 2026-11-17 | PHYS-1B2 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-1B2.
- **Friction:** G1 and G5 reported none (G1 skipped the post-Write re-read after tallying headings beforehand). G2 reported that the `Grep` path hook rejects bare `docs/audits` and a repo-root `path` with a `glob`, so it named each mutants file. G4 reported that a `Glob` on `docs/audits` was rejected (only `docs/audits/*-mutants.json` is allowed), so it read the five upstream manifests directly. G3 reported that the slice's line anchors drifted from the live tree and cite symbols that do not exist (`l03WideNeck`, `buildContractJobPlan`), and that `resistiveLoop` is not in the tree, so the F3 halo geometry was derived from slice numbers only. All five stage files were written on the first pass with no restarts. Counts returned: G1 0/9/5, G2 0/11/2, G3 0/5/1, G4 0/9/2, G5 0/7/1 (Blocker/Major/Nit).
- **Impact:** No restarts. Extra full-file Reads in G2 and G4. G3's F3 halo geometry is derived, not checked against code.
- **Workaround:** G2 and G4 used exact-path Reads of the mutants files. G3 used the slice numbers for F3.
- **Suspected cause:** `scripts/goldfish-guard.mjs` still rejects Glob/Grep on the bare `docs/audits` directory and a repo-root `path` with a `glob`; the PHYS-1B2 slice carries stale line anchors and nonexistent symbols.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → accept Glob/Grep on `docs/audits` when the pattern is `*-mutants.json`, and a repo-root `path` with a `glob` inside the allowed roots. `docs/IMPLEMENTATION-LADDER.md § Phase PHYS-1B2` → re-anchor the line numbers and replace `l03WideNeck`, `buildContractJobPlan` and `resistiveLoop` with live symbols.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (`safeGrepGlob` narrows `docs/audits` + `*-mutants.json` and repo-root `path` + `glob`) & `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-1B2` (`3e1b2dc` Goldfish resolution)

### 2026-11-17 | PHYS-1C | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-1C.
- **Friction:** G5 reported none. G1 reported that Grep on `docs/audits` was hook-blocked, so it could not search the upstream mutant snippets and counted mutants per file (81). G2 reported that Glob/Grep outside the allowed roots was blocked, so it could not check the `docs/architecture.md` heading or `lessons/*.json`, and it left the `L_center = 116` and Dawn `minSignedVCoil` numbers to G3 and G4. G3 reported that slice lines 20–21 and 71–72 are very long LaTeX/backtick-dense lines, which makes verbatim snippet quoting error-prone, and that the allowlist excluded `docs/architecture.md` and skill files, so those stayed unread. G4 reported no shell, so mutant match counts and kill traces were hand-derived, and Glob on `docs/audits` was hook-blocked. All five stage files were written on the first pass with no restarts. Counts returned: G1 0/6/2, G2 0/6/2, G3 0/4/4, G4 0/5/4, G5 0/8/2 (Blocker/Major/Nit).
- **Impact:** No restarts. G1 and G4 mutant counts and kill verdicts are reasoned, not run. G2's two unchecked numbers rest on G3 and G4. `docs/architecture.md` and `lessons/*.json` went unchecked.
- **Workaround:** G1 and G4 counted and traced by hand from Reads. G2 deferred the two numbers to G3 and G4. G3 quoted the long slice lines as best it could.
- **Suspected cause:** `scripts/goldfish-guard.mjs` still blocks Glob/Grep on `docs/audits`, `docs/architecture.md` and `lessons/`, and `GOLDFISH_STAGE_TOOLS` (`.agents/tools/repo-tools/src/core.mjs:111`) gives stages no way to run mutants. The PHYS-1C slice has very long LaTeX-dense lines at 20–21 and 71–72.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → accept Glob/Grep on `docs/audits` when the pattern is `*-mutants.json`, and allow Read/Grep on `docs/architecture.md` and `lessons/`. `docs/IMPLEMENTATION-LADDER.md § Phase PHYS-1C` → split the LaTeX-dense lines into shorter bullets.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-1C` (LaTeX-dense bullets split); scheduled → `TOOLS-3` (`SEARCHABLE_ROOT` expansion for `docs/architecture.md`, `lessons/` and domain skills)

### 2026-11-18 | PHYS-2A | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-2A.
- **Friction:** G1 checked its counts line with Grep, not a full Read, and reported that the slice mixes 0-based and 1-based step numbers, so it had to check every step reference against `tests/gpu/lessons-tier2.test.ts` and `src/ui/experiments.ts`. G2 reported that `index.html` is outside the Grep allowlist, so it checked the slider lines by Read at a guessed offset. G3 reported no shell or GPU, so it could not re-run the handoff's proof-of-concept numbers, and its Lorentz dispersion and plate-penetration corrections are hand estimates. G4 reported that the slice says "M14" is a GPU-ONLY-1 mutant when it is in GPU-ONLY-2, and that it traced 49 touched regression snippets one Grep at a time with no shell to count matches. G5 reported no shell, so it could not measure wall times for `tier1-bonds`, the full Dawn GPU suite or Dawn `test:long`, and its runtime findings rest on the cited config limits. All five stage files were written on the first launch with no restarts. Counts returned: G1 0/10/4, G2 2/4/6, G3 1/7/0, G4 0/8/1, G5 0/5/2 (Blocker/Major/Nit).
- **Impact:** No restarts. G3's physics corrections and G5's runtime findings are estimates, not runs. G4 needed about 49 serial Greps. G1 spent extra effort cross-checking step indices.
- **Workaround:** Hand estimates and cited config limits, marked as such in the stage files. G2 used an offset Read of `index.html`. G4 traced the snippets one by one.
- **Suspected cause:** `GOLDFISH_STAGE_TOOLS` (`.agents/tools/repo-tools/src/core.mjs:113`) gives stages no shell. `scripts/goldfish-guard.mjs` leaves `index.html` out of the search roots. The PHYS-2A slice mixes step-index bases and gives the wrong phase for mutant M14.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase PHYS-2A` → use one step-index base throughout and cite M14 as a GPU-ONLY-2 mutant. `scripts/goldfish-guard.mjs` → add `index.html` to the allowed search roots. `references/goldfish-contract.md §Stages G3–G5` → put recorded run artifacts (proof-of-concept numbers, suite wall times, mutant match counts) in the slice so stages can cite them.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-2A` (0-based `stepIndex` throughout, `GPU-ONLY-2` `M14` cited, PoC/timing artifacts recorded) & `scripts/goldfish-guard.mjs` (`index.html` added to `SEARCHABLE_ROOT`)

### 2026-11-20 | PHYS-2B | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-2B.
- **Friction:** G1 reported that the Goldfish lock hook blocked a count Grep on the `docs/audits/` directory, so it could not total the 105-mutant upstream set across all files. G2 and G3 reported that root `index.html` is still outside the allowed Grep/Read paths, although PHYS-2A triage says it was added to `SEARCHABLE_ROOT`. G2 relied on the `tests/ui/app.test.ts:589` pin for the gate slider, and G3 could not check the L10 slider-bound and `setGateVoltage` clamp claims. G4 reported no shell, so no mutant could be run: it checked the 68 touched upstream mutants (of 105) statically against live lines, and it could not read the PoC at `/tmp/ec-2b-ref`. G5 reported no shell, so it could not measure Dawn or RTX wall time; its runtime findings G5-2 and G5-3 rest on step counts against the configured timeouts. All five stage files were written on the first launch with no restarts. Counts returned: G1 0/16/2, G2 1/14/2, G3 1/7/0, G4 0/11/2, G5 1/6/0 (Blocker/Major/Nit).
- **Impact:** No restarts. G3 left the L10 clamp claims unverified. G4's mutant trace and G5's runtime findings are static estimates, not runs. G1 has no total for the upstream mutant set.
- **Workaround:** G2 used a test pin as a stand-in for `index.html`. G4 traced the mutants statically. G5 compared step counts with the timeouts.
- **Suspected cause:** `scripts/goldfish-guard.mjs` (`index.html` still not reachable, and `docs/audits/` directory Grep blocked). `GOLDFISH_STAGE_TOOLS` (`.agents/tools/repo-tools/src/core.mjs:124`) gives stages no shell. The PoC sits in `/tmp`, outside the repo.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → check that `index.html` is really reachable by Read/Grep, and allow count-mode Grep over `docs/audits/*-mutants.json`. `docs/IMPLEMENTATION-LADDER.md § Phase PHYS-2B` → record the PoC numbers, suite wall times and the per-file upstream mutant counts in the slice, and move the PoC from `/tmp/ec-2b-ref` into the repo (`artifacts/`).
- **Status:** scheduled → `TOOLS-6` (goldfish-guard `index.html` & `docs/audits/*-mutants.json` count-mode Grep)

### 2026-11-21 | PHYS-3 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-3.
- **Friction:** G1 had no shell, so it could not check the RTX/Dawn numbers in Checkpoint PHYS-3-1, the 24-vacancy F8 precondition or the `/tmp` PoC, and marked them unverified. G2 reported that the Grep path guard rejects a repo-root `path` with a `glob`, so it ran one search per allowed directory; `index.html` was allowed but not listed in the dispatch. G3's Why/Suggestion lines went over the 160-character cap on its first Write, so it rewrote the whole file once. G4 reported that the slice never names the 9 Mutation Regression specs, so it inferred the list from the PHYS-1C note; with no shell, its tsc verdict on U13 comes from reading the code, not a `mutation:verify` run. G5 had no shell, so it could not measure Dawn/RTX wall times or confirm the predicted test failures, and it checked the `index.html` DOM only through `docs/generated/DOM-INDEX.md`. All five stage files were written on the first launch with no restarts. Counts returned: G1 0/12/3, G2 1/10/5, G3 2/5/1, G4 2/11/1, G5 0/8/1 (Blocker/Major/Nit).
- **Impact:** No restarts. G1 and G5 runtime and PoC claims are unverified. G4's regression spec list is inferred and its U13 verdict is static. G2 needed many per-directory Greps. G3 did one whole-file rewrite.
- **Workaround:** Stages marked the unverified claims, searched one directory at a time, inferred the regression list, and used `DOM-INDEX.md` in place of `index.html`.
- **Suspected cause:** `GOLDFISH_STAGE_TOOLS` (`.agents/tools/repo-tools/src/core.mjs:124`) gives stages no shell. `scripts/goldfish-guard.mjs` still rejects a repo-root `path` + `glob` (TOOLS-6 not yet landed). The PHYS-3 slice omits the regression mutant spec paths and keeps its PoC in `/tmp`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase PHYS-3` → list the 9 Mutation Regression spec paths, record the Checkpoint PHYS-3-1 run artifacts and suite wall times, and move the PoC into `artifacts/`. `scripts/goldfish-guard.mjs` → accept a repo-root `path` with a `glob` (TOOLS-6). `references/goldfish-contract.md` → state the 160-character line cap in the stage template.
- **Status:** adopted → `8ffbf79` (`Phase PHYS-3` inline 9 regression specs) & scheduled → `TOOLS-6` (`goldfish-guard` repo-root `path`+`glob`, `formatPhaseBody` `Mutation Regression` emission, `goldfish-contract.md` 160-char line cap)

### 2026-12-19 | TOOLS-6 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-5
- **Task:** Coordinated three fresh subagent stages (G1, G2, G5) for the Goldfish review of phase TOOLS-6.
- **Friction:** G1 reported that `elephant-contract.md` and the ladder are out of scope, so it could not check the §1/§3/§4 edit targets or live matrix `Status` parity. G2 reported that the guard denied Read on `scripts/elephant-pack.ts` (stem `elephant-pack`) although `scripts/` is an allowed root. G5 reported that Grep hid long table rows and header lines as "[Omitted long matching line]". All three stages returned a stage file path on the first launch with no restarts. Counts returned: G1 1/8/1, G2 1/5/4, G5 0/6/2 (Blocker/Major/Nit).
- **Impact:** No restarts. G1's edit targets and `Status` parity are unverified. G2 checked the `formatBriefEnvelope` caller in `scripts/elephant-pack.ts` only from search lines. G5 needed an extra Read for the §3 debt rows.
- **Workaround:** G2 used Grep output in place of the denied Read. G5 read the debt rows directly. G1: none, the checks were left undone.
- **Suspected cause:** The Goldfish read guard (`scripts/goldfish-guard.mjs`) probably matches the `elephant-pack` stem before the allowed `scripts/` root. The firewall excludes files that TOOLS-6 itself edits. Grep omits long matching lines.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow Read on `scripts/elephant-pack.ts` while still blocking generated elephant packs. `docs/IMPLEMENTATION-LADDER.md § Phase TOOLS-6` → quote the current text of the `elephant-contract.md` edit targets, the relevant matrix `Status` values and the §3 debt rows in the slice.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (allow `scripts/elephant-pack.ts`), `tests/scripts/repo-tools.test.ts`; `0/55` matrix `Status` parity verified in `TOOLS-6`

### 2026-12-19 | 6.0 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase 6.0.
- **Friction:** G1 reported that the contract asks for the slice's Stage headings verbatim, but slice 6.0 has none. G2 reported that the slice cites `docs/llms.txt`, which is outside the permitted search roots. G4 reported that Grep elided long lines (`package.json:9`, module headers). G3 and G5 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/3/4, G2 0/2/2, G3 0/2/0, G4 0/3/4, G5 0/3/0 (Blocker/Major/Nit).
- **Impact:** No restarts. G1 used only the G1 definition and the four prompt step titles. G2 left the `docs/llms.txt` citation unverified. G4 needed an extra Read to quote elided lines.
- **Workaround:** As under Impact; G4 used Read after Grep.
- **Suspected cause:** The stage contract assumes every slice has Stage headings. The stage search roots omit `docs/llms.txt`. Grep omits long matching lines (also reported under TOOLS-6).
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md` → say what G1 does when the slice has no Stage headings, and to Read any line Grep elides. `.agents/tools/repo-tools/src/core.mjs § SEARCH_ROOTS` → add `docs/llms.txt`.
- **Status:** adopted → `scripts/goldfish-guard.mjs`, `.agents/tools/repo-tools/src/core.mjs`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md`, `tests/scripts/repo-tools.test.ts`

### 2026-12-20 | 6A-R | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase 6A-R.
- **Friction:** G1 reported "Grep omitted several long matching lines (prose strings and `@invariants`), so some needed separate Reads or stayed unread." G2 reported "no shell, so the G2-1 job counts and the G2-3 Undo crash are traced from source, not run." G4 reported "the guard denied one Glob for docs/audits/*-mutation-report.json, so I did not check the PHYS-2B receipt." G3 and G5 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/3/7, G2 0/3/2, G3 1/1/2, G4 0/4/2, G5 0/1/2 (Blocker/Major/Nit).
- **Impact:** No restarts. Some of G1's elided lines stayed unread. G2's job counts and Undo crash are unexecuted. G4 did not check the PHYS-2B receipt.
- **Workaround:** G1 used separate Reads for some lines. G2 traced both from source. G4: none, the check was left undone.
- **Suspected cause:** Grep omits long matching lines (also reported under TOOLS-6 and 6.0). Stage subagents have only Read, Grep, Glob and Write. The guard's allowed audit paths cover `docs/audits/*-mutants.json` but apparently not `*-mutation-report.json`.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md` → require a Read of every line Grep elides, and have stages label untested runtime claims as traced from source. `scripts/goldfish-guard.mjs` and `.agents/tools/repo-tools/src/core.mjs § SEARCH_ROOTS` → allow `docs/audits/*-mutation-report.json` if stages are meant to check receipts.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md` (require `Read` on elided Grep lines, label unexecuted runtime traces, and clarify `*-mutation-report.json` is intentionally outside Goldfish search roots per `tests/scripts/repo-tools.test.ts`)

### 2026-12-20 | 6B | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase 6B.
- **Friction:** G3 reported "several Grep hits on long header and ledger lines came back as \"[Omitted long matching line]\", so I had to Read those files to see them." G1, G2, G4 and G5 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/2/4, G2 0/5/3, G3 0/4/4, G4 0/6/1, G5 0/1/1 (Blocker/Major/Nit).
- **Impact:** No restarts. G3 needed extra Reads.
- **Workaround:** G3 Read the affected files.
- **Suspected cause:** Grep omits long matching lines (also reported under TOOLS-6, 6.0 and 6A-R). The 6A-R fix (Read every elided line) covers the workaround, not the omission.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` and `@module` headers → wrap or split very long ledger and header lines where the format allows, so Grep returns them; otherwise accept the extra Read and close as covered by the 6A-R adoption.
- **Status:** duplicate of `2026-12-20 | 6A-R | minor | tooling` (covered by `references/goldfish-contract.md` `Read` rule for elided Grep lines; `@invariants` format keeps one line per invariant)

### 2026-12-21 | 6D | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase 6D.
- **Friction:** G5 reported "the slice has no Stage headings, so I copied the Agent Prompt step titles instead" and that `scripts/cdp-visual-check.mjs` cannot select a preset or step, so it traced Checkpoint 6D-1 from source and ran nothing. G4 reported that Grep elides long matching lines (module headers, mutants JSON), which forced extra full Reads. G2 reported that a hook blocked a Read of its own spilled tool-result file and denied Grep on `docs/CURRICULUM-GEOMETRIES.md`, so it could not quote that doc's drive-contract wording. G1 and G3 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/7/2, G2 0/3/4, G3 0/6/1, G4 0/3/4, G5 0/7/3 (Blocker/Major/Nit).
- **Impact:** No restarts. G5's Checkpoint 6D-1 trace is unexecuted. G4 needed extra Reads. G2 left the drive-contract wording unchecked.
- **Workaround:** G5 copied the Agent Prompt step titles and traced from source. G4 used full Reads. G2: none, the check was left undone.
- **Suspected cause:** The slice has no Stage headings (also reported under 6.0). Grep omits long matching lines (also reported under TOOLS-6, 6.0, 6A-R and 6B). The guard denies a stage's own spilled tool output (also reported under GPU-ONLY-1) and `docs/CURRICULUM-GEOMETRIES.md`. `scripts/cdp-visual-check.mjs` has no preset or step option.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow a session's own spilled tool output and Read/Grep on `docs/CURRICULUM-GEOMETRIES.md` if stages are meant to check it. `docs/IMPLEMENTATION-LADDER.md § Phase 6D` → add Stage headings or say the Agent Prompt steps are the stages. `scripts/cdp-visual-check.mjs` → add `--preset` and `--step` options.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (Claude own `tool-results` spill on `Read` + `docs/CURRICULUM-GEOMETRIES.md` in `SEARCHABLE_ROOT`) + `tests/scripts/repo-tools.test.ts`; duplicate of `6A-R` / `6.0` (Grep elided lines + Stage-heading fallback already covered by `references/goldfish-contract.md`); wontfix (`cdp-visual-check.mjs` `--preset`/`--step` — `#e=` share URLs + `--settle-ms` already cover preset/step visual captures cleanly across 24/24 `6D` views)

### 2026-12-21 | PERF-1 | minor | spec
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PERF-1.
- **Friction:** G2 reported that "the `L3` matrix says \"already enforced\" without listing which assertions move, so each retired replay needed a hand comparison of `tests/gpu/` against `tests/long/`". G3 reported "slice has no Stage headings, so I used the Agent Prompt step titles as headings". G4 reported "P1-P6 snippets pin unwritten code and the PoC is deleted, so G4 could not check match-once or compile them; kill verdicts are source traces only." G1 and G5 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/7/3, G2 2/2/4, G3 5/3/1, G4 0/5/0, G5 0/2/4 (Blocker/Major/Nit).
- **Impact:** No restarts. G2 compared test trees by hand. G4 could not check that the P1–P6 snippets match once or compile, so its kill verdicts are unexecuted.
- **Workaround:** G2 compared `tests/gpu/` against `tests/long/`. G3 used the Agent Prompt step titles. G4 traced from source.
- **Suspected cause:** The PERF-1 spec does not list the moved assertions behind "already enforced", has no Stage headings, and pins snippets from a deleted PoC.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md § Phase PERF-1` → for each "already enforced" row in the `L3` matrix, name the assertion and the `tests/gpu/` file that holds it; keep the PoC, or a patch of it, under `.agent/tmp/` until review so P1–P6 can be checked for match-once and compiled; add Stage headings or say the Agent Prompt steps are the stages.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` (explicit `PERF-1` 1-to-1 relocation table & `P1–P6` PoC precheck receipt folded in Goldfish resolution), `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §3 item 6 (keep PoC patch or precheck receipt for unwritten mutant specs); duplicate of `6.0`/`6A-R`/`6D` (Stage-heading fallback already covered in `references/goldfish-contract.md`)

### 2026-12-22 | TOOLS-7 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase TOOLS-7.
- **Friction:** G1 reported "the goldfish-guard hook denied my first Greps because the pattern text contained the forbidden stem (`IMPLEMENTATION-LADDER`), so I re-ran them with `-LADDER\.md`", and that the ladder edits' line numbers and the 56-file count could not be verified. G2, G4 and G5 reported the same guard denial for patterns naming the ladder file or `elephant-pack`, and each searched on `LADDER\.md` instead; G5 could not sweep for stale ladder references. G4 also reported that the Elephant and Worker contract files were unreadable. G3 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/6/1, G2 0/3/1, G3 0/0/0, G4 0/4/4, G5 0/4/2 (Blocker/Major/Nit).
- **Impact:** No restarts. Retried Greps in G1, G2, G4 and G5. G1's line numbers and file count are unverified, and G5's stale-reference sweep is incomplete.
- **Workaround:** Searched on the fragment `LADDER\.md` instead of the full file name.
- **Suspected cause:** `scripts/goldfish-guard.mjs` matches forbidden file-name stems in Grep and Glob pattern text, not only in path arguments (same family as the GPU-ONLY-1 and TOOLS-6 entries).
- **Proposed fix:** `scripts/goldfish-guard.mjs` → match forbidden stems against path arguments only, not Grep/Glob pattern text. `references/goldfish-contract.md §Inputs` → say that a `LADDER\.md` fragment search is allowed, or put the ladder line anchors and file counts in the slice.
- **Status:** adopted → `scripts/goldfish-guard.mjs` (exempt `Grep`/`grep_search` content regex fields `pattern`/`Query` from stem check while keeping `path`/`glob`/`Includes`, coordinator scope, and `Glob` `pattern` strictly guarded) + `tests/scripts/repo-tools.test.ts`

### 2026-12-22 | UX-0 | minor | spec
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase UX-0.
- **Friction:** G1 reported "Grep was blocked for docs/UI-UX-SPEC.md, the mockup, AGENT-COMMANDS.md and the roadmap, so I used Read only", and that the mockup `#selftest` count (70/70) and the spec text after line 388 stayed unverified. G2 reported "the slice has no Stage headings and uses L-codes it never defines", and that `docs/ladder/` is out of bounds, so it could not check the 1-hop set or whether 6A-R is DONE. G3, G4 and G5 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/12/1, G2 0/14/3, G3 0/0/0, G4 0/9/3, G5 0/6/2 (Blocker/Major/Nit).
- **Impact:** No restarts. G1 had to use Read only, and the `#selftest` count and the spec text after line 388 are unverified. G2 could not check the 1-hop set or the 6A-R status.
- **Workaround:** G1 used Read instead of Grep on the blocked files. G2 reviewed without the ladder files.
- **Suspected cause:** The goldfish-guard blocks Grep on spec and doc files that the review needs. The UX-0 slice has no Stage headings, uses undefined L-codes, and `docs/ladder/` is out of bounds for stages.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow Grep on `docs/UI-UX-SPEC.md`, `docs/AGENT-COMMANDS.md` and the mockup, or put their anchors in the slice. `references/goldfish-contract.md §Inputs` → define the L-codes and Stage headings in the slice, and include the 1-hop set and the 6A-R status.
- **Status:** adopted → `docs/ladder/phases/UX-0.md` (`9d46ff7`, canonical 14-preset `L`-code map); scheduled → `TOOLS-3` (non-ladder doc `SEARCHABLE_ROOT` expansion, matching `PHYS-1C` triage; `Read` already works); duplicate of `6.0`/`6A-R`/`6D` (Stage-heading fallback already in `references/goldfish-contract.md`); wontfix (`docs/ladder/` stays off-limits to Goldfish by design)

### 2026-12-22 | UX-1 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-5
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase UX-1.
- **Friction:** G1 reported "Grep was denied on `lessons/` and `docs/ladder/`", so it confirmed the `v: 1` base JSON by a direct Read of `lessons/f2-field-before-flow.json`. G2 reported that the slice has no Stage headings (it used the step titles) and that the Grep hook blocked `lessons/` and `docs/UI-UX-SPEC.md`, so it used Read. G3 reported that the phase focus says to skip G3 for this UI-only phase, but the dispatch ran it, and that the slice has no Stage headings. G4 reported that `lessons/*.json` and `docs/UI-UX-SPEC.md` are outside the Grep roots, so it inferred the lesson JSON shape from `lessonExport.ts` and read the spec with Read. G5 reported that `docs/UI-UX-SPEC.md` and `lessons/*.json` sit outside the Grep roots, so it could only Read the spec and could not check the lesson JSON shape. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 1/7/2, G2 0/7/3, G3 0/3/2, G4 0/5/6, G5 0/8/4 (Blocker/Major/Nit).
- **Impact:** No restarts. Extra Reads in G1, G2, G4 and G5. G4's lesson JSON shape is inferred and G5's is unchecked. G3 ran a stage the phase focus says to skip.
- **Workaround:** G1, G2, G4 and G5 used Read in place of Grep. G3 copied the prompt step titles as headings.
- **Suspected cause:** `scripts/goldfish-guard.mjs` search roots omit `lessons/` and `docs/UI-UX-SPEC.md` (same family as the UX-0 and PHYS-1C entries). The slice has no Stage headings (also reported under 6.0, 6D and PERF-1). The dispatch does not apply the phase focus's G3 skip.
- **Proposed fix:** `scripts/goldfish-guard.mjs` and `.agents/tools/repo-tools/src/core.mjs § SEARCH_ROOTS` → add `lessons/` and `docs/UI-UX-SPEC.md` to the searchable roots. `.agents/tools/repo-tools/src/core.mjs` → make the Goldfish dispatch honour a "skip G3" phase focus, or drop that wording from the focus. `docs/ladder/phases/UX-1.md` → add Stage headings or say the Agent Prompt steps are the stages.
- **Status:** scheduled → `TOOLS-3` (`SEARCHABLE_ROOT` expansion for `lessons/` & `docs/UI-UX-SPEC.md` matching `UX-0`/`PHYS-1C` triage, plus optional non-physics G3 stage filter in `dispatch_goldfish`); duplicate of `6.0`/`6A-R`/`6D` (Stage-heading fallback already covered in `references/goldfish-contract.md`)

### 2026-12-23 | DOCS-2 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase DOCS-2.
- **Friction:** G1 reported that the contract asks for the slice's "Stage headings", but the slice only has prompt step titles. G2 reported that the Grep glob `!ladder.ts` was denied and needed one retry, and that `docs/ladder/` is closed to it, so it could not check the `INDEX.md` milestone table or phase statuses. G3 reported that a Glob on `docs/audits` for `DOCS-2*` was denied, so it could not check for a `DOCS-2` mutants spec by listing. G4 reported that `README.md` is a phase target but sits outside the allowed Grep roots. G5 reported the same for `README.md` and `.graphifyignore`, both edited by this phase. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/3/3, G2 0/4/3, G3 0/1/1, G4 0/7/1, G5 0/2/1 (Blocker/Major/Nit).
- **Impact:** No restarts. One retried Grep in G2. Full Reads in G4 (`README.md`) and G5 (`README.md`, `.graphifyignore`), with G4's blocklist check done by eye. The `INDEX.md` milestone table and phase statuses (G2) and the presence of a mutants spec by listing (G3) are unverified by those stages.
- **Workaround:** G1 copied the prompt step titles as headings. G2 retried the Grep. G4 and G5 used Read in place of Grep.
- **Suspected cause:** The Goldfish guard's search roots omit root files this phase edits (same family as the UX-0 and UX-1 entries), and it denies the `!ladder.ts` glob and the `docs/audits` listing. The slice has no Stage headings (also reported under 6.0, 6D, PERF-1 and UX-1).
- **Proposed fix:** `scripts/goldfish-guard.mjs` and `.agents/tools/repo-tools/src/core.mjs § SEARCH_ROOTS` → add `README.md` and `.graphifyignore` to the searchable roots, and allow a Glob for `<ID>-mutants.json` under `docs/audits`. `scripts/goldfish-guard.mjs` → do not deny negated globs such as `!ladder.ts`. `docs/ladder/phases/DOCS-2.md` → state the milestone and dependency statuses in the slice, and whether a mutants spec exists.
- **Status:** adopted → `docs/ladder/phases/DOCS-2.md` (`b886e20`, verbatim live `INDEX.md` milestone table and `Mutation Regression: none`); scheduled → `TOOLS-3` (`SEARCHABLE_ROOT` expansion for `README.md`/`.graphifyignore`, `docs/audits` `<ID>-mutants.json` Glob, and negated glob handling in `scripts/goldfish-guard.mjs`); duplicate of `6.0`/`6A-R`/`6D` (Stage-heading fallback already in `references/goldfish-contract.md`)

### 2026-12-23 | CI-2 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase CI-2.
- **Friction:** G2 reported that the search guard blocked a Grep on `.graphifyignore` and a Glob for `CI-2*` under `docs/audits/`. G4 reported the same `docs/audits` Glob denial. G5 reported a denied Grep on `.gitignore`, which the slice references, and the same Glob denial. G1 and G3 reported none. All five stages returned a stage file path on the first launch with no restarts. Counts returned: G1 0/1/5, G2 0/2/5, G3 0/2/0, G4 1/7/2, G5 0/2/1 (Blocker/Major/Nit).
- **Impact:** No restarts. G2 and G5 used Read in place of the denied Grep, and G4 used an exact-filename Glob.
- **Workaround:** Read `.graphifyignore` and `.gitignore` directly; Glob the exact mutants-spec filename.
- **Suspected cause:** The Goldfish guard's search roots omit `.gitignore` and `.graphifyignore`, and it denies a `<ID>*` Glob under `docs/audits` (same family as the DOCS-2 entry, scheduled to `TOOLS-3`).
- **Proposed fix:** `scripts/goldfish-guard.mjs` and `.agents/tools/repo-tools/src/core.mjs § SEARCH_ROOTS` → add `.gitignore` and `.graphifyignore` to the searchable roots, and allow a `<ID>*` Glob under `docs/audits`.
- **Status:** scheduled → `TOOLS-3` (`SEARCHABLE_ROOT` expansion for `.gitignore`/`.graphifyignore` and `<ID>*` Glob under `docs/audits` in `scripts/goldfish-guard.mjs` and `.agents/tools/repo-tools/src/core.mjs`, matching `DOCS-2` triage)

### 2026-12-23 | REL-0 | major | context
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase REL-0.
- **Friction:** G1, G2 and G4 could not verify some claims: G1 the PII-scrub claims (`docs/logs/` and mutation reports outside search roots; one `docs/audits/` Grep denied); G2 the PHYS-0C/0D dump claims and most PII hit files (outside roots or forbidden; guard also denied two globs); G4 tracked/ignored state and the mutation precheck (no shell or git), plus scanner hits in `docs/ladder/`, mutation-report receipts and `docs/logs/`. G5 reported that the slice omits REL-0's `Release` field and `docs/ladder/` is off limits. G3 reported little to check on a licensing and tooling phase (no `src/` logic, ADRs or physics oracles) that was not marked skippable. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 1/6/4, G2 1/3/5, G3 0/3/0, G4 1/9/1, G5 1/2/0.
- **Impact:** No restarts. Claims listed above remain unverified by the stages; G5 inferred from the README that the phase is public (finding G5-2).
- **Workaround:** G5 inferred the release status from the README; none reported for the unverified claims.
- **Suspected cause:** Goldfish search roots and tool set (Read, Grep, Glob, Write) do not cover a phase whose claims concern logs, audit receipts and git tracked state; the slice omits the `Release` field; the dispatch has no skip marking for G3.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs § SEARCH_ROOTS` and the phase slice builder → include the `Release` field in the slice, attach precomputed tracked/ignored and PII-scan results for release or licensing phases, and let the dispatch mark G3 skippable when no `src/` logic, ADR or oracle is touched.
- **Status:** scheduled → `TOOLS-3` (include `Release` field in phase slice, attach precomputed tracked/PII scans for release/licensing phases, and support non-physics G3 skip flag in `.agents/tools/repo-tools/src/core.mjs`, aligned with `UX-1`/`DOCS-2`/`CI-2` triage)

### 2026-12-24 | 7A | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase 7A.
- **Friction:** The search guard denied a Glob under `docs/audits/`: G1 and G5 reported a Glob rooted at `docs/audits`, G2 and G3 a `7A*` Glob. G4 reported that `docs/ladder/` is closed to its stage, so which downstream phases `done 7A` promotes could not be verified. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/2/3, G2 0/1/4, G3 0/0/3, G4 1/1/3, G5 0/0/1.
- **Impact:** No restarts. One claim (downstream promotion by `done 7A`) remains unverified by the stages; G2 and G3 reported no effect on coverage or findings.
- **Workaround:** G1, G2 and G5 used the root pattern `docs/audits/*-mutants.json`; none reported for the G4 claim.
- **Suspected cause:** The guard allows only the `docs/audits/*-mutants.json` pattern form under `docs/audits` (recurs from `CI-2`, `DOCS-2`); G4 has no view of ladder dependencies.
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow a `<ID>*` Glob and a `path`-rooted mutants Glob under `docs/audits`, or state the permitted form in the stage prompt; phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → list the phases that `done <ID>` promotes.
- **Status:** scheduled → `TOOLS-3` (allow `<ID>*` and path-rooted mutants Glob under `docs/audits` in `scripts/goldfish-guard.mjs` and list `done <ID>`-promoted phases in `.agents/tools/repo-tools/src/core.mjs`, aligned with `DOCS-2`/`CI-2`/`REL-0` triage)

### 2026-12-25 | PHYS-4 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-4.
- **Friction:** Stages have no shell: G1, G2 and G5 rested their untracked-mutant-spec evidence on the session-start git status snapshot; G3 hand-computed pixel and band-filter oracles and left Dawn/RTX measured values unverified. G4 hit context compaction mid-run and re-read the mutant specs to quote 8 own and 26 touched regression snippets verbatim. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/3/2, G2 0/1/5, G3 0/1/2, G4 0/3/3, G5 0/2/1.
- **Impact:** No restarts. Git tracking state was not freshly checked and measured values remain unverified; G4 spent extra reads (run took about 17 min).
- **Workaround:** G1, G2, G5 cited the session-start snapshot; G3 computed oracles by hand; G4 re-read the specs. The coordinator did not use the injected source.
- **Suspected cause:** `GOLDFISH_STAGE_TOOLS` (`.agents/tools/repo-tools/src/core.mjs:126`) gives stages no shell (recurs from `PHYS-1B1`, `PHYS-2A`, `PHYS-3`); the CodeGraph prompt hook does not exempt coordinator sessions.
- **Proposed fix:** phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → record file tracking state, measured run artifacts and the regression mutant snippets in the slice; CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** scheduled → `TOOLS-3` (summarize git tracking state and touched regression mutant snippets in `.agents/tools/repo-tools/src/core.mjs` slice builder, and exempt Goldfish coordinator sessions from the `UserPromptSubmit` CodeGraph prompt hook)

### 2026-12-26 | SEC-1 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase SEC-1.
- **Friction:** G1 and G5 reported that the guard denied a `Grep` with a `!` exclusion glob. G2 reported that with no shell and `lessons/` outside the search roots it could not check the slice's hash sizes, test counts or lesson JSON claims. G3 reported that `node_modules` is outside its read scope, so it could not check that Dawn 0.6 supports `GPUDevice.addEventListener`. G4 reported that with no shell it ran neither the mutants nor the `audit-release --stage-c` baseline. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 1/5/7, G2 1/2/4, G3 1/5/1, G4 1/7/2, G5 0/0/1.
- **Impact:** No restarts. One rerun `Grep` each in G1 and G5. The claims named by G2 and G3 remain unverified, and G4's verdicts are source traces only (run took about 23 min).
- **Workaround:** G1 and G5 searched without the negated glob; G4 traced from source; none reported for the G2 and G3 claims. The coordinator did not use the injected source.
- **Suspected cause:** `scripts/goldfish-guard.mjs` denies negated globs (recurs from `DOCS-2`) and omits `lessons/` from the search roots (recurs from `UX-1`, `PHYS-1C`); stages have no shell (recurs from `PHYS-4`); the CodeGraph prompt hook does not exempt coordinator sessions (recurs from `PHYS-4`).
- **Proposed fix:** `scripts/goldfish-guard.mjs` → allow negated globs and add `lessons/` to the searchable roots. Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → record measured hash sizes, test counts, the `audit-release --stage-c` baseline and the relevant Dawn API support in the slice. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** scheduled → `TOOLS-3` (allow negated globs and `lessons/` search root in `scripts/goldfish-guard.mjs`, record slice telemetry in `.agents/tools/repo-tools/src/core.mjs`, and exempt Goldfish coordinator sessions from the `UserPromptSubmit` CodeGraph hook)

### 2026-12-26 | PERF-2 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PERF-2.
- **Friction:** G2 reported that the Goldfish lock denied a search in `lessons/`, so it could not check the slice's `14`-file `lessons/*.json` count. G5 reported that with no shell or git, the dirty-tree claim in finding G5-2 rests on the session-start git status snapshot. G1, G3 and G4 reported none. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 1/4/2, G2 2/3/3, G3 1/4/1, G4 1/3/2, G5 1/3/1.
- **Impact:** No restarts. The `lessons/*.json` count is unverified, and G5-2 rests on a snapshot.
- **Workaround:** None reported for the `lessons/` count; G5 used the session-start git status. The coordinator did not use the injected source.
- **Suspected cause:** The Goldfish guard omits `lessons/` from the search roots (recurs from `SEC-1`, `UX-1`, `PHYS-1C`); stages have no shell or git (recurs from `SEC-1`, `PHYS-4`); the CodeGraph prompt hook does not exempt coordinator sessions (recurs from `SEC-1`, `PHYS-4`).
- **Proposed fix:** `scripts/goldfish-guard.mjs` → add `lessons/` to the searchable roots. Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → record file counts and working-tree status in the slice. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-26 | SEC-1 | minor | tooling` → scheduled → `TOOLS-3`

### 2026-12-27 | TOOLS-8 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase TOOLS-8.
- **Friction:** G2 reported that the citation checker's path pattern excludes `@`, so the MCP SDK evidence for finding G2-3 (under `node_modules/@modelcontextprotocol`) could only be cited in prose. G3 reported that the guard bars `node_modules/`, so it could not check the MCP SDK's argument validation for G3-1, and that the slice has no Stage headings (it used the prompt step titles). G4 reported that with no shell and `node_modules` outside the search roots, test timings and MCP SDK argument validation could only be traced from source. G5 reported that the guard denied a `Glob` on `docs/audits` (pattern `TOOLS-8*`), so it could not check whether TOOLS-8 has audit specs. G1 reported none. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 2/4/2, G2 3/2/2, G3 2/1/1, G4 3/3/2, G5 1/3/0.
- **Impact:** No restarts. The claims that depend on MCP SDK argument validation (G3, G4), test timings (G4) and the presence of TOOLS-8 audit specs (G5) were not fully checked by those stages.
- **Workaround:** G2 cited the SDK evidence in prose; G3 used the prompt step titles as headings; G4 traced from source; none reported for G5. The coordinator did not use the injected source.
- **Suspected cause:** `EVIDENCE_CITATION` (`.agents/tools/repo-tools/src/core.mjs:118`) has no `@` in its path class. The Goldfish guard excludes `node_modules/` and the `<ID>*` Glob under `docs/audits` (the Glob recurs from `7A`, `CI-2`, `DOCS-2`). Stages have no shell (recurs from `PERF-2`, `SEC-1`, `PHYS-4`). The slice has no Stage headings (recurs from `6.0`, `6D`, `DOCS-2`). The CodeGraph prompt hook does not exempt coordinator sessions (recurs from `PERF-2`, `SEC-1`, `PHYS-4`).
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs § EVIDENCE_CITATION` → accept `@` in cited paths. `scripts/goldfish-guard.mjs` → allow Read/Grep on installed SDK packages named by the slice (or have the slice quote the relevant SDK validation code), and allow a `<ID>*` Glob under `docs/audits`. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-24 | 7A | minor | tooling`, `2026-12-22 | CI-2 | minor | tooling` & `2026-12-26 | SEC-1 | minor | tooling` → scheduled → `TOOLS-3` (allow `<ID>*` `Glob` under `docs/audits` in `scripts/goldfish-guard.mjs`, accept `@` in `EVIDENCE_CITATION` in `.agents/tools/repo-tools/src/core.mjs`, and exempt Goldfish coordinator sessions from the `UserPromptSubmit` CodeGraph hook)

### 2026-12-27 | PHYS-5 | minor | spec
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase PHYS-5.
- **Friction:** G1 reported that Grep elides the long `@scope`/`@invariants` header lines, so header checks needed extra full `Read` calls. G2 reported that the slice's oracle scenes omit row extents and ion layouts, so G2-1 and G2-2 had to be hand-traced through the sparse-dopant recoding rule; it also rewrote its report once after read-back to add G2-5. G3 reported that the slice omits `dt` and sampling points for its Tier 1 energy oracles, and that with no shell it integrated the collar-crossing energy errors by hand. G4 reported that with no shell, kill verdicts and wall times are traced from source, and that ten long regression specs and very long slice lines forced large reads. G5 reported that one vitest-config `Glob` without a `path` also listed `.claude/worktrees` copies (none opened), and that the full read of `docs/KNOWN-INCONSISTENCIES.md` was very large. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/7/4, G2 0/5/2, G3 0/5/2, G4 0/8/1, G5 0/5/2.
- **Impact:** No restarts. Extra large reads (G1, G4, G5) and one report rewrite (G2). The numeric results in G2 and G3 are hand-derived, and G4's kill verdicts and wall times were not measured.
- **Workaround:** G1 used full reads; G2 and G3 worked by hand; G4 traced from source; G5 did not open the worktree copies. The coordinator did not use the injected source.
- **Suspected cause:** The PHYS-5 oracle descriptions leave out scene geometry, ion layout, `dt` and sampling points. Stages have no shell (recurs from `TOOLS-8`, `PERF-2`, `SEC-1`, `PHYS-4`). Grep elides long lines, and an unscoped `Glob` includes `.claude/worktrees`. The CodeGraph prompt hook does not exempt coordinator sessions (recurs from `TOOLS-8`, `PERF-2`, `SEC-1`, `PHYS-4`).
- **Proposed fix:** `docs/ladder/phases/PHYS-5.md` → state row extents, ion layout, `dt` and sampling points for every oracle scene. Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → quote the full module headers and relevant `docs/KNOWN-INCONSISTENCIES.md` entries, and wrap very long lines. `scripts/goldfish-guard.mjs` → exclude `.claude/worktrees` from `Glob` results or require a `path`. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** scheduled → `TOOLS-3` (`PHYS-5` oracle row extents, ion layouts, `dt`, and sampling points adopted in `93b648e`; slice header/ledger quoting in `.agents/tools/repo-tools/src/core.mjs`, `.claude/worktrees` `Glob` exclusion in `scripts/goldfish-guard.mjs`, and `UserPromptSubmit` CodeGraph hook coordinator exemption scheduled to `TOOLS-3`)

### 2026-12-27 | 6C | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase 6C.
- **Friction:** G1 and G2 reported that `Grep` elided or omitted long matching lines (module headers, tables, `docs/KNOWN-INCONSISTENCIES.md`), so exact quotes needed extra `Read` calls. G4 reported no post-change RTX or mutation wall times within the search roots, so gate time budgets could only be traced from source. G5 reported that one `Grep` was denied for a `!` glob (its own slip against a documented rule). G3 reported none. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/1/4, G2 0/1/3, G3 0/1/2, G4 0/2/2, G5 0/1/1.
- **Impact:** No restarts. Extra `Read` calls (G1, G2) and one denied `Grep` (G5). G4's gate time budgets were not checked.
- **Workaround:** G1 and G2 used `Read` for exact lines; G4 traced from source; none reported for G5. The coordinator did not use the injected source.
- **Suspected cause:** `Grep` elides long lines (recurs from `PHYS-5`). No measured post-change RTX or mutation timings are available to stages. The CodeGraph prompt hook does not exempt coordinator sessions (recurs from `PHYS-5`, `TOOLS-8`, `PERF-2`).
- **Proposed fix:** Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → quote the full module headers and relevant `docs/KNOWN-INCONSISTENCIES.md` entries, and wrap very long lines. `docs/ladder/phases/6C.md` → record measured RTX and mutation wall times, or state that they are unmeasured. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-27 | PHYS-5 | minor | spec` & `2026-12-26 | SEC-1 | minor | tooling` → scheduled → `TOOLS-3` (measured RTX and Dawn wall times recorded in `docs/ladder/phases/6C.md` [`a3e6874`/`b2a84c7`]; slice header/ledger quoting in `.agents/tools/repo-tools/src/core.mjs` and `UserPromptSubmit` CodeGraph hook coordinator exemption scheduled to `TOOLS-3`)

### 2026-12-28 | UX-2 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase UX-2.
- **Friction:** G1 reported none. G2 reported that the audit-spec `targetFile` `Grep` overflowed into a spilled tool-output file that needed a separate `Read`, and that the guard rejected one `!` exclude glob. G3 reported that the slice has no Stage headings and its Agent Prompt steps have no clean titles, so the stage-file opening uses shortened step text. G4 reported that "the rule to quote every touched mutant meant copying 40 snippets (8 new, 32 regression), most of them unaffected by the phase." G5 reported that `Grep` elided long lines in `docs/KNOWN-INCONSISTENCIES.md` and `AGENTS.md`, so follow-up `Read` calls were needed to quote them. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/8/4, G2 1/4/7, G3 0/5/1, G4 1/9/5, G5 0/3/0.
- **Impact:** No restarts. Extra `Read` calls (G2, G5), one rejected glob (G2), shortened headings (G3), and 40 quoted snippets in G4 (run took about 11 min).
- **Workaround:** G2 read the spilled file; G3 shortened the step text; G4 copied all 40 snippets; G5 used `Read` for elided lines. The coordinator did not use the injected source.
- **Suspected cause:** `Grep` elides long lines, the guard denies negated globs, the slice has no Stage headings and the CodeGraph prompt hook does not exempt coordinator sessions (all recurring). The G4 stage rule requires quoting every touched mutant, affected or not.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md §Stages G4` → require verbatim quotes only for mutants whose target lines the phase changes, and list the rest by ID. `docs/ladder/phases/UX-2.md` → give the Agent Prompt steps short titles. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-27 | PHYS-5 | minor | spec` & `2026-12-26 | SEC-1 | minor | tooling` → scheduled → `TOOLS-3` (scope G4 verbatim mutant quotes to changed target lines in `references/goldfish-contract.md`, allow negated globs in `scripts/goldfish-guard.mjs`, quote long headers/ledger lines in slice builder, and exempt Goldfish coordinator sessions from the `UserPromptSubmit` CodeGraph hook)

### 2026-12-28 | UX-3 | minor | context
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase UX-3.
- **Friction:** `docs/UI-UX-SPEC.md` is outside the Goldfish search roots, although the slice relies on it (G1 cited §3.1, §4.1, §5.2; G3 §3.1, §5.2; G4 Checks 9 and 10). G1 and G3 reported those claims as unchecked. G2 and G4 paged through the file with `Read`; G2 reported it is over the `Read` cap. G2 also had one negated `Grep` glob denied by the guard. G5 reported that `docs/KNOWN-INCONSISTENCIES.md` exceeds one `Read` (about 51k tokens) and needed a second paged read. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/4/4, G2 1/4/4, G3 0/6/1, G4 0/5/1, G5 0/0/2.
- **Impact:** No restarts. `UI-UX-SPEC.md` claims unchecked in G1 and G3, extra paged reads (G2, G4, G5), and one denied `Grep` (G2). G4 ran about 11 min.
- **Workaround:** G2 and G4 used paged `Read` on `UI-UX-SPEC.md`; G5 paged the ledger; none for G1 and G3. The coordinator did not use the injected source.
- **Suspected cause:** `SEARCH_ROOTS` in `.agents/tools/repo-tools/src/core.mjs` omits `docs/UI-UX-SPEC.md` (seen in the hook-injected source). The negated-glob denial and the hook injection recur from `UX-2`.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs §SEARCH_ROOTS` → add `docs/UI-UX-SPEC.md`, or quote the cited sections in the phase slice. `scripts/goldfish-guard.mjs` → allow negated globs. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-28 | UX-2 | minor | tooling` & `2026-12-27 | PHYS-5 | minor | spec` → scheduled → `TOOLS-3` (add `docs/UI-UX-SPEC.md` to `SEARCH_ROOTS` in `.agents/tools/repo-tools/src/core.mjs`, allow negated globs in `scripts/goldfish-guard.mjs`, quote relevant `docs/KNOWN-INCONSISTENCIES.md` entries in slice builder, and exempt Goldfish coordinator sessions from the `UserPromptSubmit` CodeGraph hook)

### 2026-12-30 | SCI-1 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase SCI-1.
- **Friction:** `lessons/` is outside the Goldfish `Grep` roots although the phase's Stage 4 JSON gate depends on it (G1; G4 reported `Grep` denied there). `docs/KNOWN-INCONSISTENCIES.md` exceeds one `Read` (G1 was cut at 145 of 183 lines; G3 and G5 needed two pages). G3 reported that `Grep` elides long `@invariants` lines. With no shell, G2 could not run the lessons key-diff script or `mutation:verify`, G4 could only trace the `mutation:verify` failure from source, and G5 traced the gate failures in G5-1 and G5-2 the same way. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/3/7, G2 0/2/6, G3 0/8/5, G4 0/4/1, G5 0/4/2.
- **Impact:** No restarts. Extra `Read` calls (G1, G3, G5). The gate failures reported by G4 and G5 are source-traced, not confirmed by a run.
- **Workaround:** G1 opened `lessons/index.json` with `Read`, which also worked for G4; G3 and G5 paged the ledger; G2, G4 and G5 traced scripts from source. The coordinator did not use the injected source.
- **Suspected cause:** `SEARCH_ROOTS` in `.agents/tools/repo-tools/src/core.mjs` omits `lessons/` (seen in the hook-injected source). Stages have no shell by design. The ledger size, `Grep` elision and hook injection recur from `UX-3` and `UX-2`.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs §SEARCH_ROOTS` → add `lessons/`, and allow it in the guard. Phase slice builder in the same file → quote relevant `docs/KNOWN-INCONSISTENCIES.md` entries and module headers. `docs/ladder/phases/SCI-1.md` → record the pre-phase output of `mutation:verify` and the lessons key-diff script. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-28 | UX-3 | minor | tooling` & `2026-12-26 | SEC-1 | minor | tooling` → scheduled → `TOOLS-3` (add `lessons/` and `docs/UI-UX-SPEC.md` to `SEARCH_ROOTS` and `SCI-` to `nonPhysicsPhase` in `.agents/tools/repo-tools/src/core.mjs`, quote relevant `docs/KNOWN-INCONSISTENCIES.md` entries/headers in slice, and exempt Goldfish coordinator sessions from the `UserPromptSubmit` CodeGraph hook)

### 2026-12-30 | UX-4 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-sonnet-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase UX-4.
- **Friction:** G1 reported none. `docs/KNOWN-INCONSISTENCIES.md` exceeds one `Read` (G3, about 56k tokens, read only lines 1-142 of 189; G5 needed two paged reads). G2 reported that `Grep` shows long header and ledger lines as "[Omitted long matching line]", so checking `app.ts` invariants and the ledger needed large extra `Read` calls. G4 reported that "verbatim re-quoting of 16 unchanged regression snippets was most of the report's length and produced no finding." The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/3/6, G2 0/4/4, G3 0/2/1, G4 0/4/1, G5 0/1/0.
- **Impact:** No restarts. Lines 143-189 of the ledger went unread in G3. Extra `Read` calls (G2, G5) and a longer G4 report.
- **Workaround:** G5 paged the ledger; G2 used large extra `Read` calls; G3 and G4 reported none. The coordinator did not use the injected source.
- **Suspected cause:** Ledger size, `Grep` elision, the G4 verbatim-quote rule and the CodeGraph hook (all recur from `SCI-1`, `UX-3` or `UX-2`).
- **Proposed fix:** Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → quote the relevant `docs/KNOWN-INCONSISTENCIES.md` entries and module headers. `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/goldfish-contract.md §Stages G4` → require verbatim quotes only for mutants whose target lines the phase changes. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** duplicate of `2026-12-30 | SCI-1 | minor | tooling` & `2026-12-28 | UX-2 | minor | tooling` → scheduled → `TOOLS-3` (slice ledger/header quoting in `.agents/tools/repo-tools/src/core.mjs`, G4 changed-lines-only mutant quote scope in `references/goldfish-contract.md`, and `UserPromptSubmit` CodeGraph hook coordinator exemption)

### 2026-12-30 | TOOLS-3 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-6
- **Task:** Coordinated five fresh subagent stages (G1–G5) for the Goldfish review of phase TOOLS-3.
- **Friction:** G1 reported stale slice line anchors for `core.mjs` and `repo-tools.test.ts`. One `Grep` each was denied on files the slice cites but the search roots exclude: `docs/AGENT-COMMANDS.md` (G2) and `.graphifyignore` (G3). `docs/KNOWN-INCONSISTENCIES.md` rows are so long that G4 read the whole ledger to check two `OPEN` rows, and G5 reported that `Grep` elides them. With no shell, G4 could only trace gate commands and timings from source. The coordinator's `UserPromptSubmit` CodeGraph hook injected `.agents/tools/repo-tools/src/core.mjs` source although the prompt forbids reading code. All five stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/10/4, G2 0/7/5, G3 0/5/3, G4 0/9/3, G5 0/2/4.
- **Impact:** No restarts. The prose of `docs/AGENT-COMMANDS.md` (G2) and line 47 of `.graphifyignore` (G3) went unchecked by those stages. Gate commands and timings are source-traced, not confirmed by a run (G4). Extra `Grep` calls (G1) and large `Read` calls (G4, G5).
- **Workaround:** G1 re-located each symbol by `Grep`; G4 and G5 used large `Read` calls on the ledger; G2 and G3 left the denied files unchecked. The coordinator did not use the injected source.
- **Suspected cause:** `SEARCH_ROOTS` in `.agents/tools/repo-tools/src/core.mjs` omits both denied files (seen in the hook-injected source). Slice anchors are line numbers that drift. Stages have no shell by design. The ledger row length, `Grep` elision and hook injection recur from `UX-4` and `SCI-1`.
- **Proposed fix:** `.agents/tools/repo-tools/src/core.mjs §SEARCH_ROOTS` → add `docs/AGENT-COMMANDS.md` and `.graphifyignore`, and allow them in the guard. `docs/ladder/phases/TOOLS-3.md` → refresh the line anchors or cite symbols instead. Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → quote the relevant `docs/KNOWN-INCONSISTENCIES.md` entries. CodeGraph `UserPromptSubmit` hook → skip injection for Goldfish coordinator sessions.
- **Status:** adopted → `81bd067` (added `docs/AGENT-COMMANDS.md` and `.graphifyignore` to `SEARCH_ROOTS` + `scripts/goldfish-guard.mjs`, wrapped cited §3 debt rows via `formatCitedDebtSections` in `scripts/ladder.ts`, and isolated Claude Goldfish via `--setting-sources project,local` in `core.mjs`; active/solved ledger split scheduled → `TOOLS-9`)

### 2026-12-31 | TOOLS-9 | minor | tooling
- **Agent:** Goldfish coordinator · Claude Code / claude-opus-5-6
- **Task:** Coordinated four fresh subagent stages (G1, G2, G4, G5) for the Goldfish review of phase TOOLS-9.
- **Friction:** G1, G2 and G4 could not open the friction logs under `docs/logs/` that the slice makes claims about: G1 reported them outside its search roots, G2 reported that the review lock blocks `docs/logs/*`, and G4 reported ELEPHANT-LOG and WORKER-LOG as guard-denied and GOLDFISH-LOG as off limits to stages. G2 and G5 reported that `Grep` elides long lines (G5: in `docs/KNOWN-INCONSISTENCIES.md`). All four stages returned a stage file path on the first launch. Counts returned (Blocker/Major/Nit): G1 0/4/2, G2 0/2/5, G4 0/6/1, G5 0/2/2.
- **Impact:** No restarts. The slice's log entry counts (including the 276-entry total), `Status` forms and `ELEPHANT-LOG.md:798`/`:836` citations went unchecked by the stages that reported them. Extra `Read` calls (G2) and large full-text `Read` calls to check the §2–§3 row counts (G5).
- **Workaround:** G2 and G5 used extra `Read` calls; none reported for the log claims, which stay unchecked.
- **Suspected cause:** The Goldfish search roots and guard exclude `docs/logs/`, while the TOOLS-9 slice relies on facts from those logs. Ledger row length and `Grep` elision recur from `TOOLS-3` and `UX-4`.
- **Proposed fix:** Phase slice builder in `.agents/tools/repo-tools/src/core.mjs` → when a phase cites `docs/logs/*-LOG.md`, quote the cited lines and include computed entry and `Status` counts in the slice, so the guard can stay closed. `docs/KNOWN-INCONSISTENCIES.md` → shorten rows or split active from solved entries so `Grep` can show them.
- **Status:** open
