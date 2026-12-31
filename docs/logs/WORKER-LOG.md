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
- **Status:** adopted → `scripts/elephant-pack.ts` usage string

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
- **Status:** adopted → no action needed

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

### 2026-11-05 | HOTFIX-2 | minor | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Executing the 5-step CDP visual review gate on `http://127.0.0.1:8124/` after adding the `pagehide` / `visibilitychange` `persistSession` listeners.
- **Friction:** With `window.addEventListener('pagehide', () => persistSession(session))` active (`src/ui/app.ts`), calling `localStorage.clear()` via `Runtime.evaluate` on a live app tab and immediately invoking `Page.reload` causes the unloading page's `pagehide` listener to re-persist its in-memory edited `session` into `localStorage` before the reload completes.
- **Impact:** 1 extra CDP script iteration (~1 minute) to clear origin storage before navigation (`Storage.clearDataForOrigin`) or mutate `localStorage` from a detached `#e=` tab (`snapshotDetached === true`) where `persistSession` is a no-op.
- **Workaround:** Used `Storage.clearDataForOrigin` before navigating to `http://127.0.0.1:8124/` for the clean-origin check, and cleared `electron-canvas:experiment-state:v2` / set `electron-canvas:last-preset = "gone-id"` from the detached `#e=` tab (`session.snapshotDetached === true`) for Gate 5.
- **Suspected cause:** `pagehide` persistence fires synchronously during `Page.reload` unload unless the current session is pristine or `snapshotDetached`.
- **Proposed fix:** `.agent/skills/external-elephant-ladder/SKILL.md` (Visual Review Gate) → Note that because `initApp` persists edited sessions on `pagehide`, automated CDP tests that reset `localStorage` between checks should either clear via `Storage.clearDataForOrigin` on `about:blank` before navigating or mutate `localStorage` from a pristine/detached `#e=` session.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 5

### 2026-11-05 | HOTFIX-2 | minor | environment
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Starting and connecting to the local HTTP server (`http://127.0.0.1:8124/`) and headless Windows Chrome CDP (`http://127.0.0.1:9222/`) for the UI visual review gate.
- **Friction:** Following the global "Try Sandboxed First (`BypassSandbox: false`)" rule, I ran `npm run server:info`, `curl http://127.0.0.1:8124/`, `curl http://127.0.0.1:9222/json/version`, `node scripts/serve.js`, and `bash scripts/headless_chrome_debug.sh` with `BypassSandbox: false`. Inside the Linux sandbox, network/loopback and port binding are isolated or blocked (`curl` exited `7` connection refused; `node scripts/serve.js` failed with `EPERM: operation not permitted 0.0.0.0:8124`; `headless_chrome_debug.sh` timed out waiting for port `9222`). Furthermore, when I then launched `node scripts/serve.js` with `BypassSandbox: true`, it failed with `EADDRINUSE: address already in use 0.0.0.0:8124` because the host already had a server running on `8124` (whose `.server-info.json` was missing or stale inside the workspace).
- **Impact:** 5 wasted tool calls and failed background tasks before checking `127.0.0.1:8124` and `127.0.0.1:9222` with `BypassSandbox: true`.
- **Workaround:** Used `BypassSandbox: true` on a single readiness check (`curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:8124/ && curl -s http://127.0.0.1:9222/json/version`) to verify whether host ports `8124` and `9222` are already live before spawning `serve.js` or `headless_chrome_debug.sh`, and ran the CDP visual verification script (`node .../scratch/verify-hotfix2-visual.mjs`) with `BypassSandbox: true` while keeping file preparation inside the sandbox (`BypassSandbox: false`).
- **Suspected cause:** `AGENTS.md` §1 notes `bash scripts/headless_chrome_debug.sh` requires `BypassSandbox: true`, but neither `AGENTS.md` nor the Worker Contract / `.agent/skills/external-elephant-ladder/SKILL.md` states that all localhost loopback traffic (`127.0.0.1:8124` and `127.0.0.1:9222`) and CDP client scripts also require `BypassSandbox: true` because the Linux sandbox blocks loopback sockets.
- **Proposed fix:** `AGENTS.md` §1 & `.agent/skills/external-elephant-ladder/SKILL.md` (Visual Review Gate) → Explicitly state that in the Linux sandbox, any command that binds a port or connects to `127.0.0.1:8124` / `127.0.0.1:9222` (including `curl` probes, `node scripts/serve.js`, `bash scripts/headless_chrome_debug.sh`, and CDP verification scripts) MUST run with `BypassSandbox: true`, while writing the scratch script itself stays sandboxed; instruct workers to first probe `http://127.0.0.1:8124/` and `http://127.0.0.1:9222/json/version` with `BypassSandbox: true` so they reuse existing host servers instead of hitting `EADDRINUSE`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 5

### 2026-11-05 | HOTFIX-2 | minor | tooling
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Running the 5-step visual verification gate and capturing desktop (`1920x1080`) and mobile (`390x844`) screenshots via Headless Chrome CDP (`127.0.0.1:9222`).
- **Friction:** When driving headless Chrome directly over WebSocket CDP (`ws://127.0.0.1:9222/devtools/page/<id>`), creating a new tab via `PUT http://127.0.0.1:9222/json/new` and calling `Page.captureScreenshot` before the target is foregrounded fails with CDP error `-32000: Not attached to an active page`.
- **Impact:** 1 retry of the scratch verification script.
- **Workaround:** Structured the scratch CDP script (`scratch/verify-hotfix2-visual.mjs`, run with `BypassSandbox: true`) using raw Node `WebSocket` + `fetch`: (1) `PUT http://127.0.0.1:9222/json/new?about:blank`, (2) `GET http://127.0.0.1:9222/json/activate/<target.id>` to foreground the tab, (3) enable `Page`, `Runtime`, `Log`, `Storage`, and `Emulation` domains and attach `Runtime.consoleAPICalled` / `Runtime.exceptionThrown` listeners, (4) call `Storage.clearDataForOrigin({ origin: 'http://127.0.0.1:8124', storageTypes: 'all' })` while on `about:blank`, (5) `Page.navigate({ url: 'http://127.0.0.1:8124/' })`, (6) resize via `Emulation.setDeviceMetricsOverride` (`1920x1080` and `390x844`) and capture PNGs via `Page.captureScreenshot`, (7) execute Gates 1–5 via `Runtime.evaluate` + `Page.reload` / `Page.navigate`, and (8) close the tab via `GET http://127.0.0.1:9222/json/close/<target.id>`.
- **Suspected cause:** Headless Windows Chrome (`--headless=new`) requires a newly created target to be activated (`/json/activate/<id>`) before `Page.captureScreenshot` succeeds.
- **Proposed fix:** `scripts/` or `.agent/skills/external-elephant-ladder/SKILL.md` → Document the canonical headless CDP sequence (`PUT /json/new?about:blank` → `GET /json/activate/<id>` → `Storage.clearDataForOrigin` → `Page.navigate('http://127.0.0.1:8124/')` → `Emulation.setDeviceMetricsOverride` → `Page.captureScreenshot` → `GET /json/close/<id>`) or provide a reusable helper in `scripts/` so workers do not reinvent the CDP harness per phase.
- **Status:** adopted → `scripts/cdp-visual-check.mjs` (`TOOLS-1`)

### 2026-11-05 | VER-5F | minor | environment
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Making the first pre-mutation commit (`git add ... && git commit`) under Worker Contract item 8.
- **Friction:** Running `git add` and `git commit` with `BypassSandbox: false` failed with `fatal: Unable to create '.git/index.lock': Read-only file system` because the Antigravity sandbox mounts `.git/` read-only, whereas `AGENTS.md` §1 ("`git commit`, `npm test` and file edits work sandboxed") and Worker Contract item 8 ("Commit as a normal sandboxed command") say `git commit` works sandboxed.
- **Impact:** 1 retry of `git add && git commit` (~5 s) with `BypassSandbox: true`.
- **Workaround:** Re-ran `git add` and `git commit` with `BypassSandbox: true` (staging `graphify-out/GRAPH_REPORT.md` alongside the test files so the `pre-commit` hook restamped the daemon-updated report).
- **Suspected cause:** Antigravity's Linux sandbox mounts `.git/` read-only to prevent sandboxed commands from mutating repository metadata without user approval.
- **Proposed fix:** `AGENTS.md` §1 & Worker Contract item 8 → Note that `.git/` is mounted read-only inside the Antigravity sandbox, so `git add` / `git commit` / `git stash` require `BypassSandbox: true` while read-only `git --no-optional-locks` commands work sandboxed.
- **Status:** adopted → `AGENTS.md` § 1 Antigravity Sandbox and Worker Contract items 3 and 8

### 2026-11-05 | FIX-5F | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing Phase FIX-5F (GPU closed-switch voltmeter `paramHasElectrodes()` branch predicate `B1`, shared `voltmeterSampleCount` quadrature count `B2`, flipping the four `VER-5F` `it.fails` pins, and verifying the `VER-5F` hardened mutation regression gate).
- **Friction:** none — all hook points, test line numbers, header contracts, and mutation regression gate checks in `.agent/tmp/phase-FIX-5F-handoff.md` matched the codebase and executed without retries.
- **Impact:** none
- **Workaround:** none
- **Suspected cause:** unknown
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` → Keep the `Mutation Regression` field and explicit symbol/line-range handoff notes on verification-paired fix phases.
- **Status:** adopted → no action needed; `Mutation Regression` stays in `docs/IMPLEMENTATION-LADDER.md` and `AGENTS.md` §13

### 2026-11-05 | TOOLS-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing Phase TOOLS-1 (`scripts/cdp-visual-check.mjs`, `scripts/cdp-visual-check.d.mts`, `tests/scripts/cdp-visual-check.test.ts`, live clean-origin verification on `http://127.0.0.1:8124/`, and `AGENTS.md` §1 documentation).
- **Friction:** none — the handoff spec in `.agent/tmp/phase-TOOLS-1-handoff.md` specified the exact CDP sequence, readiness polling predicate, `127.0.0.1` hostname guard, `.d.mts` typing requirement, and `headers:audit` expectations; all unit tests and live Chrome CDP checks passed on the first run.
- **Impact:** none
- **Workaround:** none
- **Suspected cause:** unknown
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (Worker Contract item 5) → Point visual review gates at `node scripts/cdp-visual-check.mjs --label <name>` (with `BypassSandbox: true`).
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Worker Contract item 5

### 2026-11-05 | PARITY-1 | minor | runtime
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Running `npm run measure -- --engine gpu` in standalone Node CLI (`scripts/measure.ts`) outside Vitest's GPU setup hook.
- **Friction:** `WebGPUEngine.create()` threw `ReferenceError: GPUBufferUsage is not defined` when invoked from `scripts/measure.ts` CLI because `import('webgpu')` in Dawn does not populate `globalThis.GPUBufferUsage` / `GPUMapMode` / `GPUShaderStage` unless `Object.assign(globalThis, mod.globals)` is called before creating `WebGPUEngine`.
- **Impact:** 1 retry (~5 s) on the first `--engine gpu` CLI measurement.
- **Workaround:** Added `Object.assign(globalThis, mod.globals);` in `scripts/measure.ts` (`runMainWithEngine`) right after `const mod = await import('webgpu')`, matching `feasibility/gpu-parity.ts:286`.
- **Suspected cause:** Vitest GPU suites load Dawn globals in test helpers, whereas standalone Node CLI entrypoints must explicitly copy `mod.globals` onto `globalThis`.
- **Proposed fix:** `AGENTS.md` §6 (Headless WebGPU Rules) → Note that standalone Node CLI scripts importing `'webgpu'` directly must call `Object.assign(globalThis, globals)` alongside pinning the `GPU` instance.
- **Status:** adopted → `AGENTS.md` §6

### 2026-11-06 | GPU-ONLY-1 | minor | environment
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Running `npm test` (`tests/scripts/mutation-runner.test.ts`) inside the Antigravity PID-namespaced sandbox (`BypassSandbox: false`).
- **Friction:** `tests/scripts/mutation-runner.test.ts:316` (`kills every pooled child on SIGTERM and leaves no lock`) failed inside the sandbox (`AssertionError: expected false to be true` at `expect(await waitFor(() => !pids.some(alive), 5_000)).toBe(true)`) even though all 67 other test files passed. In the Antigravity sandbox (`bwrap --unshare-pid`), PID 1 is `bash -c "..."`, which does not reap reparented grandchildren while waiting on a foreground process; after `killGroup(child, 'SIGKILL')` kills the Vitest pool grandchildren, they remain in zombie state (`State: Z` in `/proc/<pid>/stat`) where `process.kill(pid, 0)` still returns `0` (`alive(pid) === true`). Outside the sandbox (`BypassSandbox: true`), host `init` reaps reparented zombies immediately and the test passes.
- **Impact:** 1 retry of `npx vitest run tests/scripts/mutation-runner.test.ts` (~40 s) with `BypassSandbox: true`.
- **Workaround:** Ran `npx vitest run tests/scripts/mutation-runner.test.ts` with `BypassSandbox: true`.
- **Suspected cause:** `alive(pid)` in `tests/scripts/mutation-runner.test.ts:308-315` uses `process.kill(pid, 0)` alone without treating Linux `/proc/<pid>/stat` state `Z` (zombie) as dead when PID 1 of a sandbox PID namespace does not reap reparented grandchildren.
- **Proposed fix:** `tests/scripts/mutation-runner.test.ts:308-315` → In `alive(pid)`, after `process.kill(pid, 0)`, return `false` on Linux when `readFileSync(\`/proc/\${pid}/stat\`, 'utf8').split(' ')[2] === 'Z'` so the test passes inside `bwrap --unshare-pid` sandboxes as well as on the host.
- **Status:** adopted → `tests/scripts/mutation-runner.test.ts` (`alive` treats a zombie as exited)




### 2026-11-06 | GPU-ONLY-2 | none | workflow
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Extracting `SetupGrid` (`src/sim/setupGrid.ts`), `SimState` (`src/sim/simState.ts`), `morphSceneCells(state, patches)`, `evaluatorContext(state)`, and setup-typed `WebGPUEngine` / `GpuState` entry points, plus verifying all 13 `GPU-ONLY-2` and 14 `GPU-ONLY-1` mutants.
- **Friction:** none — the code-fit handoff notes and `docs/audits/GPU-ONLY-2-mutants.json` snippets matched the codebase verbatim; all 79 Vitest files, 23 Dawn GPU files, and both mutation suites (13/13 and 14/14 KILLED) passed inside the sandbox.
- **Impact:** none
- **Workaround:** none
- **Suspected cause:** unknown
- **Proposed fix:** `tests/gpu/helpers/guard.ts` → Keep `(label, values)` parameter order documented in `@invariants` as it already is.
- **Status:** adopted → no action needed; the entry reports no friction

### 2026-11-06 | GPU-ONLY-3 | minor | docs
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Implementing Phase GPU-ONLY-3 (`tests/gpu/helpers/microScenes.ts`, 7 `tests/gpu/tier1-*.test.ts` files, `tests/gpu/snapshot-engine.test.ts`, rewriting 13 GPU stage test files onto `buildSimState`, retiring `parity.test.ts` and `fermi-parity.test.ts`, removing `externalEx`/`externalEy` casts from `GpuState.create`, and running 37-mutant `GPU-ONLY-3` + `GPU-ONLY-1`/`GPU-ONLY-2` regression gates).
- **Friction:** In `tests/gpu/adversarial-limits.test.ts` (`Metal` + `Insulator` interface `energyOffset` step), `populate` (`src/sim/bonds.ts:611-690`) spawns bonded `Insulator` electrons (`bound = 1`) before `Metal` conduction electrons (`bound = 0`), whereas the replaced `Metal` + `Switch` test had no bonded sites so `electrons[0]` was free. Moving `electrons[0]` across the `Metal`/`Insulator` boundary without setting `bound[0] = 0, slot[0] = -1` skipped `crossMaterialBoundary` (`e.bound == 0u` in `src/webgpu/stages/push.ts:788`).
- **Impact:** 1 test-suite retry on `tests/gpu/adversarial-limits.test.ts` (~5 s).
- **Workaround:** Explicitly set `electrons.bound[0] = 0; electrons.slot[0] = -1; dampedWall: false` in the `Metal`/`Insulator` interface test.
- **Suspected cause:** `populate` orders bonded-site electrons before non-bonded conduction electrons in `SimState.electrons`.
- **Proposed fix:** `src/sim/bonds.ts` (`@invariants`) → Note that `populate` appends bonded-site electrons before non-bonded conduction electrons in `electrons`.
- **Status:** adopted → `src/sim/bonds.ts`

### 2026-11-07 | GPU-ONLY-4A | minor | tooling
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Running pre-change GPU measurements (`npm run measure -- --preset f1-materials-first-principles --engine gpu --step 2`) per Worker Contract item 2.
- **Friction:** Passing `--warmup 400` to `scripts/measure.ts` exited with `Unknown flag "--warmup"` because the CLI flag is `--warm <n>` (which already defaults to `400`), whereas Worker Contract item 2 refers to "400 warmup and 600 window steps" in prose without naming `--warm`.
- **Impact:** 1 retry of `npm run measure` (~2 s).
- **Workaround:** Omitted `--warmup` (using the default `--warm 400 --window 600` with `--seeds 1-3`).
- **Suspected cause:** `scripts/measure.ts` CLI parser accepts `--warm` but not `--warmup`.
- **Proposed fix:** `scripts/measure.ts` → Accept `--warmup` as an alias for `--warm` in `parseArgs`, or quote `(--warm 400 --window 600)` in Worker Contract item 2.
- **Status:** adopted → `worker-contract.md` item 2

### 2026-11-09 | GPU-ONLY-4B | minor | tests
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Running the `GPU-ONLY-4B` verification gate (`npm run measure` and `npm run test:long`) before Commit 1 and hardened mutation regression.
- **Friction:** (1) Wrapping `npm run measure` in an outer `flock /tmp/electron-canvas-gpu.lock` deadlocked against `scripts/measure.ts:888-908` (which self-reexecutes under `flock /tmp/electron-canvas-gpu.lock` when `ELECTRON_CANVAS_GPU_LOCK_HELD !== '1'`), exiting with code 75 after 600s; (2) `.agent/tmp/phase-GPU-ONLY-4B-handoff.md` Agent Prompt item 6 requested a full `npm run test:long`, which after passing `tests/long/lesson-parity.test.ts` (82/82 in 36 min) and `tests/long/feasibility-parity.test.ts` (5/5 in 9 min) entered the 65-minute legacy CPU `tests/long/feasibility-lesson.test.ts` suite (scheduled for deletion in `GPU-ONLY-6`).
- **Impact:** 10 minutes on the self-locked `flock` invocation + 45 minutes on `test:long` before operator override cancelled `feasibility-lesson.test.ts`.
- **Workaround:** Invoked `npm run measure` directly without an outer `flock`, and stopped `test:long` after `lesson-parity.test.ts` and `feasibility-parity.test.ts` passed per operator override.
- **Suspected cause:** `AGENTS.md` §1 / `docs/AGENT-COMMANDS.md` do not note that `npm run measure` acquires `/tmp/electron-canvas-gpu.lock` internally, and `vitest.long.config.ts` bundles GPU parity suites with the 65-minute CPU `feasibility-lesson.test.ts` suite until `GPU-ONLY-6`.
- **Proposed fix:** `docs/AGENT-COMMANDS.md §Measurement` → Note that `npm run measure` acquires `/tmp/electron-canvas-gpu.lock` internally (do not wrap it in an outer `flock` unless `ELECTRON_CANVAS_GPU_LOCK_HELD=1` is set), and in `GPU-ONLY-5` handoffs scope any long test check to `bash scripts/test-gpu.sh tests/long/lesson-parity.test.ts` rather than full `npm run test:long`.
- **Status:** adopted → `docs/AGENT-COMMANDS.md` §Measurement, `GPU-ONLY-5` handoff note

### 2026-11-09 | GPU-ONLY-5 | minor | tests
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Implementing `tests/gpu/lessons-tier2.test.ts` single-seed Tier 2 contracts for `L03` (`f1-wide-vs-narrow`) and `L04` (`f4-capacitor`).
- **Friction:** (1) In `L03`, `f1-wide-vs-narrow.buildScene()` builds at `4.0 V` while storyboard Steps 0..3 set `sourceVoltage: 8.0`; calling `ctrl.setSource(8.0, true)` after `ctrl.rebuildEngines(device)` updated only electrode pins while leaving interior `phi` initialized at `4.0 V` (`tNeck = 0.2997 eV` vs `> 0.30 eV` over 20+100 frames); (2) in `L04`, averaging `V_cap` over all 50 frames of Step 0 included the 30-step PSU ramp from `V_cap = 0 V` (`vCap = 1.59 V` vs `> 2.0 V`).
- **Impact:** 1 test retry on `tests/gpu/lessons-tier2.test.ts` (~2 min).
- **Workaround:** Set `session.setSourceVoltage(8.0)` before `ctrl.rebuildEngines(device)` in `L03` so `buildEngine()` relaxes initial `phi` at `8.0 V`, and averaged `V_cap` over the second half of each step window (`f >= Math.floor(frames / 2)`) in `L04` while keeping `I_in` averaged over the full window.
- **Suspected cause:** `SimulationController.setSource` intentionally updates only electrode pin targets on `WebGPUEngine` without re-relaxing interior `phi`, and `L04` Step 0 (`50` frames = `200` steps) spans the initial RC charging ramp from `0 V`.
- **Proposed fix:** `tests/gpu/lessons-tier2.test.ts` → Keep `session.setSourceVoltage(8.0)` before `rebuildEngines(device)` when overriding a preset's initial voltage without `applyLessonStep`, and sample `V_cap` over the second half of short RC transition windows.
- **Status:** adopted → `tests/gpu/lessons-tier2.test.ts`

### 2026-11-10 | GPU-ONLY-6 | none | tooling
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Executing `GPU-ONLY-6` (deleting CPU solver & legacy suites, splitting setup modules, unifying test routing, and running mutation hardening on `GPU-ONLY-1`, `GPU-ONLY-2`, and `GPU-ONLY-3`).
- **Friction:** None. All handoff code-fit notes (`SetupGrid` 4-arg constructor `'absorbing'` in `tests/sim/{deposit,diagnostics,poisson}.test.ts`, `S1`/`S2` retargeted to `tests/sim/simState.test.ts`, `getCpuEngine` retained on `GpuWarmupHookContext`) matched the repository cleanly.
- **Impact:** 0 blocked steps.
- **Workaround:** N/A
- **Suspected cause:** N/A
- **Proposed fix:** N/A
- **Status:** rejected: no friction reported (drift audit of GPU-ONLY-6)

### 2026-11-10 | TOOLS-2 | minor | tooling
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Executing `TOOLS-2` (`scripts/measure-core.ts`, `scripts/measure.ts --backend chrome`, `withChromeSession` in `scripts/gpu-session.mjs`, `tests/long/helpers/lessonContractsCollect.ts`, `npm run test:long:rtx`, and on-demand `scripts/cdp-visual-check.mjs`).
- **Friction:** During the cold-start `scripts/cdp-visual-check.mjs` exit-criteria run, the operator's `serve.js --lan` server (`pid: 2198`) was already listening on `0.0.0.0:8124`, so an uninjected `runCli` call would reuse `127.0.0.1:8124` rather than exercising `startOnDemandServer()`.
- **Impact:** ~1 minute to wrap the cold-start visual check in a small harness (`probeUrl: async () => false` + backup/restore of the operator's `.server-info.json`) so `startOnDemandServer()` spawned `serve.js --local-only` on `127.0.0.1:8126` and tore it down without touching `pid: 2198`.
- **Workaround:** Used `runCli(['--label', 'tools2-cold'], { probeUrl: async () => false })` while preserving and restoring the operator's `.server-info.json` after verifying that the spawned `8126` server removed its own `.server-info.json` and stopped answering on `127.0.0.1:8126/`.
- **Suspected cause:** `SERVER_INFO_FILE` is a single repo-root `.server-info.json` shared between a persistent LAN server on `8124` and an on-demand `--local-only` server.
- **Proposed fix:** `scripts/cdp-visual-check.mjs` → Add an optional `--cold-server` CLI flag (or `startOnDemandServer` export, already exported in `TOOLS-2`) when a caller explicitly wants a fresh `--local-only` instance even if `8124` is serving.
- **Status:** rejected: the on-demand server starts only when nothing answers on 8124, so in normal use it never coexists with an operator server; the owner is retiring the manual serve:lan (TOOLS-4 browser:up), and removeServerInfo is now pid-guarded (drift audit of TOOLS-2)

### 2026-11-10 | PHYS-0C | minor | spec
- **Agent:** Worker · Antigravity / Gemini Argon (High)
- **Task:** Executing Phase `PHYS-0C` Stages A, B, B2, and D (contact-edge bunching `--edges` metrics, `contactUnsticking` / `pumpInteriorReplenish` decoupling, PSU minus-pad reserve-cap removal, and `wallRestitution = 1.0` Decision Gate).
- **Friction:** (1) In Stage A, the original `L02 --step 0` zero-bias contract included a 3-seed-mean bound `|I| < 0.01 A` alongside the per-seed bound `|I| < 0.03 A`, requiring $W = 103{,}946$ steps/seed (~15.15 min on RTX Chrome alone, exceeding the 20-minute gate cap alongside the rest of the suite); resolved by the owner's 2026-11-10 binding amendment dropping `|I| < 0.01 A` ($W = 34{,}649$ steps/seed, ~5 min on RTX Chrome). (2) In Stage D, setting `wallRestitution = 1.0` at all 5 sites reduced 3-seed `padRatio` to `0.80..1.04`, but failed 3 of 8 single-seed Tier 2 contracts on Dawn (`L02` Ohmic ratio `2.169 > 2.15`, `L03` neck heating `0.2906 <= 0.30 eV`, `L04` Step 2 reversal `-1.4148 >= -1.5 V`), single-seed `L02 --step 0` `padRatio = 1.145 > 1.10`, and 3-seed `L04` Step 1 RC current decay on RTX Chrome (`|I_in(step 1)| = 0.2125 A >= 0.5 * |I_in(step 0)| = 0.1632 A`).
- **Impact:** Stopped after Stage A for the owner's zero-bias window amendment, and reverted the 5 `wallRestitution` sites to `0.35` and set `PHYS-0C` to `BLOCKED` per Stage D's Decision Gate.
- **Workaround:** Applied the owner's 2026-11-10 zero-bias amendment (`W = 34,649` steps/seed, per-seed `|I| < 0.03 A` passing contract) and followed Stage D's Decision Gate (reverted `wallRestitution` to `0.35`, kept Stages A, B, and B2 plus the passing wave, zero-bias, and wire edge-density contracts, and registered the pad edge-density contract as an `it.fails` physics target).
- **Suspected cause:** Existing Tier 2 lesson thresholds (`L02` Ohmic scaling `<= 2.15`, `L03` neck heating `> 0.30 eV`, `L04` RC decay `< 0.5x` and reversal `< -1.5 V`) were calibrated under `wallRestitution = 0.35` (inelastic wall energy sink), and `L02` runs with `fermiPressure = 0` so single-seed `L02 --step 0` `padRatio` (`1.145`) and `wireRatio` at `0.35` (`1.106` on Dawn seed 1) exceed `1.10`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (`PHYS-0C` / `PHYS-0D` / `PHYS-2`) → Defer contact-pad edge-density (`padRatio <= 1.10`) to `PHYS-0D` (where `DEFAULT_WORLD.fermiPressure` and the energy-consistent Fermi force are calibrated) or recalibrate the affected Tier 2 thresholds jointly with `wallRestitution = 1.0`.
- **Status:** adopted → docs/IMPLEMENTATION-LADDER.md (PHYS-0D closed closed-loop padRatio <= 1.10; open-circuit L04 padRatio scheduled to PHYS-1B)



### 2026-11-10 | PHYS-0D | minor | tooling
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running `npm run mutation:verify -- docs/audits/PHYS-0D-mutants.json` at the Stage A–C intermediate commit (`f05f8dd`) per `PHYS-0D` Agent Prompt step 4.
- **Friction:** `npm run mutation:verify -- docs/audits/PHYS-0D-mutants.json` without `--reference` exited 1 at the Stage A–C checkpoint because mutants `D14` and `D15` in `docs/audits/PHYS-0D-mutants.json` match Stage D (`checkStability` `1/dx` commensurability in `src/sim/world.ts`) and Stage E (`wallRestitution` default `1.0` in `src/sim/world.ts`), while step 4 keeps `DEFAULT_WORLD.fermiPressure = 0` and `wallRestitution = 0.35` until Stages D–F.
- **Impact:** 1 extra precheck run (~16 s).
- **Workaround:** Ran `npx tsx scripts/mutation-precheck.ts docs/audits/PHYS-0D-mutants.json --reference` (`D1`–`D13` `[OK]`, `D14`–`D15` `[SKIPPED]`) before the intermediate commit `f05f8dd`, then ran full `npm run mutation:verify -- docs/audits/PHYS-0D-mutants.json` (`15/15 [OK]`) after Stages D–E.
- **Suspected cause:** `PHYS-0D` Agent Prompt step 4 asks for `npm run mutation:verify` on the full phase spec before Stages D–E introduce the targets of `D14` and `D15`.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` → When a phase splits into an intermediate commit before all mutant target snippets exist, specify `--reference` for the intermediate precheck and full `npm run mutation:verify` after all stages are applied.
- **Status:** adopted → .agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md §1

### 2026-11-10 | PHYS-0D | blocker | spec
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running the full `PHYS-0D` GPU verification gate (`bash scripts/test-gpu.sh` and `npm run test:long:rtx`) after completing Stages D–G.
- **Friction:** `bash scripts/test-gpu.sh` passed `29/30` files (`195/196` tests) and `npm run test:long:rtx` passed `29/29` contracts, while `tests/gpu/lessons-tier2.test.ts:482` (`L04` Step 2 75-frame transient `expect(s2.vCap).toBeLessThan(-1.5)`) failed with `AssertionError: expected -1.4906985038205196 to be less than -1.5`. This reproduces `docs/audits/PHYS-0D-proto/logs/spread-B.log` line 1 (`s2.v=-1.491`, where 1/5 seeds met `< -1.5` on Arm B and 2/5 met `< -1.5` on base in `spread-base.log`); `stage-c-test-gpu.log` and `tier2-single-seed-B.log` never reached line 482 because line 474 (`expect(s1.vCap).toBeGreaterThan(2.8)`, `2.6845946645736696`) threw first inside the same `it` block. At `warm 400 + window 600` (`replayLessonSteps`), `L04` Step 2 `V_cap` measures `-3.1218 V` (`[-3.3961, -2.9101] V` on Dawn seeds 1–3) and `-2.9731 V` (`[-3.1504, -2.9254, -2.8435] V` on RTX Chrome seeds 1–3).
- **Impact:** Phase `PHYS-0D` blocked at the final Dawn test gate pending Elephant/owner approval on the `L04` Step 2 single-seed window (`tests/gpu/lessons-tier2.test.ts:482`), with all Stages D–G edits, docs, lessons, visual checks, `npm test` (`54/54`), `mutation:verify` (`15/15`), and `test:long:rtx` (`29/29`) finished in the working tree.
- **Workaround:** none — blocked (Worker Contract item 3 forbids changing the Step 2 window or moving `-1.5` when Stage G explicitly scoped the `L04` edit to Step 1 on a separate `replayLessonSteps` controller).
- **Suspected cause:** Vitest stops at the first failed `expect` inside an `it` block, so `stage-c-test-gpu.log` and `tier2-single-seed-B.log` aborted at line 474 (`s1.vCap > 2.8`) during the `PHYS-0D` code-fit pass and hid line 482 (`s2.vCap < -1.5`, `-1.4907 V`) even though `spread-B.log` printed `s2.v=-1.491`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (`PHYS-0D` Stage G) → Authorize measuring `L04` Step 2 `V_cap < -1.5 V` at `400 warm + 600 window` via `replayLessonSteps` (`lastStep: 2`, where `V_cap` is `-2.84` to `-3.40 V` across seeds 1–3 on Dawn and RTX) alongside Step 1, while keeping the short transient controller's `Math.abs(s2.vCap) <= 4.60`, `s2.iIn > 0.15`, and `|s2.iIn| > |s1.iIn|` checks.
- **Status:** adopted → docs/IMPLEMENTATION-LADDER.md Phase PHYS-0D Stage G (e7fe076)

### 2026-11-11 | PHYS-0D | none | workflow
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Resuming Phase `PHYS-0D` after the owner-approved Stage G amendment (`L04` Step 2 steady `replayLessonSteps`), running `npm test` + `bash scripts/test-gpu.sh`, and completing the `D1`–`D15` baseline/hardened mutation gate and closeout.
- **Friction:** None on resume — `ladder start PHYS-0D` accepted the regenerated handoff, `bash scripts/test-gpu.sh` passed `30/30` files (`196/196` tests), and both `mutation:baseline` and `mutation:hardened` killed `15/15` mutants (`0 SURVIVED`, `0 INVALID`) on the first pass.
- **Impact:** 0 retries on resume.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** none
- **Status:** rejected: no friction reported (PHYS-1A drift audit)

### 2026-11-11 | PHYS-1A | minor | spec
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running `tests/gpu/tier1-convergence.test.ts` after activating relativistic `borisPush(..., params.c)` in `src/webgpu/stages/push.ts`.
- **Friction:** `tests/gpu/tier1-convergence.test.ts:130` (`converges temporally as O(dt^2) on Boris cyclotron phase across dt = 0.04, 0.02, 0.01, 0.005` at `c: 5`, `v0 = (1.0, 0.0)`) was not listed in the `PHYS-1A` handoff's test-lockstep section and failed (`expected 1.0046697938576565 to be greater than or equal to 3.5`) because `exactAngle = n * dt * B` used the Newtonian cyclotron frequency instead of the relativistic $\omega_c = |q| B / (\gamma m_e) = B / \gamma$ ($\gamma = 5 / \sqrt{24}$).
- **Impact:** 1 test edit + 1 targeted Dawn re-run (~25 s).
- **Workaround:** Updated `exactAngle` in `tests/gpu/tier1-convergence.test.ts:130-131` to `(n * dt * B) / gamma` with `gamma = 1 / Math.sqrt(1 - 1 / (5 * 5))` (keeping `dtList` and `[3.5, 4.5]` unchanged); `tests/gpu/tier1-convergence.test.ts` passed `2/2`.
- **Suspected cause:** `PHYS-1A` code-fit pass checked `tier1-fermi.test.ts` and `tier1-particles.test.ts` for relativistic `borisPush` impacts but did not re-run `tier1-convergence.test.ts`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (`PHYS-1A`) → Keep `tests/gpu/tier1-convergence.test.ts` in the Stage B relativistic Boris lockstep list (`exactAngle = (n * dt * B) / gamma`).
- **Status:** adopted → docs/IMPLEMENTATION-LADDER.md Phase PHYS-1A & tests/gpu/tier1-convergence.test.ts (3f22d1b)

### 2026-11-11 | PHYS-1A | blocker | spec
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running full Dawn `bash scripts/test-gpu.sh` and RTX `npm run test:long:rtx` gates after implementing Stages A–D of `PHYS-1A` (`mutation:verify` `13/13 [OK]`, `npm test` green).
- **Friction:** While `F6.1` (`seed = 11`: `4.4745e-2 -> 9.7121e-3 < 0.02`), `F6.2`, `F6.3` seeds `11` (`2.279e-5`, `0.054x`) & `12` (`5.529e-5`, `0.174x`), and all `PHYS-1A` isolated stage/Tier 1 suites (`tier1-particles`, `tier1-fermi`, `tier1-convergence`, `bonds`, `thermostat`, `adversarial-limits`, `push`, `evaluators`) pass (`27/30` Dawn GPU files green), four coupled-run assertions fail: (1) `tests/gpu/tier1-conservation.test.ts:154` `F6.3` `seed = 13` measures `|fineK.slope| = 2.1397e-4 > 2.0e-4` (`coarseK.slope = 2.096e-4`, `ratio = 1.021x > 0.5x`; diagnostic arm sweep showed reverting `pushNuclei` to `sampleE` yields `fineK.slope = [-6.039e-5, -6.671e-5, +3.653e-5]`, confirming post-Goldfish `pushNuclei` `sampleForceE` + `sampleThermalElectronVel` MJ shifted chaotic N-body phase on `seed = 13` relative to the pre-Goldfish PoC numbers in Handoff line 80); (2) `tests/gpu/sessionController.test.ts:212` `f1-wide-vs-narrow` 60-frame startup has `mid.transfers = 21, end.transfers = 21` (`expected 21 > 21` over steps `120..240` while `fieldEB` remains zeroed inside legacy contact pads until `PHYS-1B`); (3) `tests/gpu/lessons-tier2.test.ts:338` single-seed `L02` (`100 warm + 200 window` steps) measures `|I(14 V)| / |I(8 V)| = 2.3476 > 2.15` (whereas 3-seed `400 warm + 600 window` RTX `lesson-contracts.test.ts:461` passes at `2.0806`); and (4) RTX `tests/long/lesson-contracts.test.ts` (`27/29` passed) fails `:601` `L04` `|I_in(step 1)| = 0.13239 A < 0.5 * |I_in(step 0)| = 0.12988 A` (`0.510x`) and `:635` `L05` `steadyClosedVSwitchMean = 0.67411 V < 0.50 V` due to ~30% lower legacy-contact wire conductance under `sampleForceE` before `PHYS-1B`/`PHYS-2A`/`PHYS-1C` land.
- **Impact:** Phase `PHYS-1A` set `BLOCKED` per Worker Contract item 3 without loosening bounds, changing seeds, committing, or reverting work; all Stages A–D files are complete and verified in the working tree.
- **Workaround:** none — blocked (Worker Contract item 3 forbids loosening `< 2.0e-4` / `<= 0.5x` or coupled Tier 2 / `sessionController` thresholds without Elephant/owner authorization).
- **Suspected cause:** Handoff line 129 ran `verify-goldfish-fixes.mjs` on isolated micro-tests after Goldfish `G1`–`G5` (`pushNuclei` `sampleForceE`, `sampleThermalElectronVel` `rng.normal()` MJ) without re-running `F6.3` `seed = 13`, `sessionController.test.ts`, `lessons-tier2.test.ts`, and `test:long:rtx` under the reduced legacy-pad interface conductance caused by bulk `sampleForceE` prior to `PHYS-1B`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (`PHYS-1A`) → Re-calibrate `F6.3` finite-window (`T_END = 50`) convergence/noise-floor criteria across post-Goldfish `pushNuclei` `sampleForceE` + MJ `populate` (`T_END >= 100` or ensemble-mean slope), align `lessons-tier2.test.ts` `measureL02Current` warmup/window with `400 + 600` (`2.08x`), and reconcile pre-`PHYS-1B` legacy-contact startup/conductance effects on `sessionController.test.ts` (`f1-wide-vs-narrow` frame 30..60), `L04` Step 0..1 ratio (`0.510x`), and `L05` `steadyClosedVSwitchMean` (`0.674 V`).
- **Status:** adopted → docs/IMPLEMENTATION-LADDER.md Phase PHYS-1A (sampleNucleusForceE + steady coupled test windows, 3f22d1b)


### 2026-11-12 | PHYS-1A | blocker | spec
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running full Dawn `bash scripts/test-gpu.sh` and RTX `npm run test:long:rtx` gates after applying the 5-file `Unblock 2026-11-12` delta (`sampleNucleusForceE` `±0.15`-Yee-cell $C^1$ `smoothstep` collar in `pushNuclei` + approved coupled test windows).
- **Friction:** All 4 previously blocking coupled assertions are now green (`F6.1` `seed = 11`: `3.1640e-3 < 0.02`; `F6.3` seeds `11..13` `fineK.slope = [+1.2240e-4, +5.8046e-6, +5.6337e-5] < 2.0e-4`, ratios `[0.420x, 0.043x, 0.100x] <= 0.5x`; `sessionController.test.ts` `39/39`; `lessons-tier2.test.ts` `9/9`; RTX `tests/long/lesson-contracts.test.ts` `30/30`; `mutation:verify` `14/14 [OK]`), and `29/30` Dawn GPU files (`201/202` tests) pass, but `tests/gpu/tier1-relations.test.ts:175` (`F2 signal arrival before charge drift: far-window drift velocity exceeds 5 SD before near-contact electrons drift 1 site across 3 seeds`) fails deterministically on `seed = 1`: `AssertionError: expected 1.0352794610537015 to be less than or equal to 1`. On `uniformStrip(40, 8, 4, 1)`, the 20 pre-switch samples yield `noiseMean = -0.07411`, `noiseSd = 0.06447` (`5x` larger than `seed = 2`'s `0.01287`), placing `threshold = noiseMean + 5 * noiseSd = 0.24823` above the steady far-window drift velocity `~0.20` (`farVx = 0.1554` at `t = 0.625`, `0.2171` at `t = 1.750` where `<|x - x0|> = 0.5008`, `<x - x0> = +0.2431`). Consequently `farVx > threshold` waits for a thermal crest at `s = 36` (`tFar = 4.50 <= maxTFar = 40`), where signed net charge drift is `<x - x0> = +0.69708 <= 1.0` sites, whereas `tier1-relations.test.ts:166` sums undirected `Math.abs(snap.electrons.x[nearIndices[k]] - nearX0[k])` (`dispAtTFar = 1.03528 > 1.0`, dominated by 180 steps of 1D thermal diffusion at `T = 0.25 eV`; seeds `2` and `3` pass at `dispAtTFar = 0.1532` and `0.6768`).
- **Impact:** Phase `PHYS-1A` returned to `BLOCKED` per Worker Contract item 3 without editing `tier1-relations.test.ts:166-175`, committing, running `graph:semantic`, or reverting any of the 34 modified tracked files.
- **Workaround:** none — blocked (Worker Contract item 3 forbids swapping undirected `<|x - x0|>` to signed net drift `|<x - x0>|` or changing the pre-switch `noiseSd` estimator without Elephant/owner authorization).
- **Suspected cause:** Switching `pushNuclei` from `sampleForceE` to `sampleNucleusForceE` perturbed the 500-step unbiased warmup nuclear phonon trajectory on `seed = 1`, nudging the 20-sample `noiseSd` (`0.06447`) so `noiseMean + 5 * noiseSd` (`0.24823`) slightly exceeded the pre-`PHYS-1B` legacy-contact far-window steady drift (`~0.20`), delaying crossing to `t = 4.50` where undirected thermal diffusion `<|x - x0|>` exceeds `1.0` even though net drift `<x - x0> = 0.697` is well below `1.0`.
- **Proposed fix:** `tests/gpu/tier1-relations.test.ts:164-169` (or `PHYS-1A` / `PHYS-1B` scope) → Measure net charge drift `Math.abs(mean(x - x0))` (`0.6971 <= 1.0` on `seed = 1`, `0.0021` on `seed = 2`, `0.2147` on `seed = 3`) instead of undirected thermal diffusion `mean(|x - x0|)` for the "before near-contact electrons drift 1 site" contract, or sample `noiseSd` over `>= 60` pre-switch snapshots so a 20-sample variance spike does not set `5 * noiseSd` above steady drift prior to `PHYS-1B` contact electrodynamics.
- **Status:** adopted → docs/IMPLEMENTATION-LADDER.md Phase PHYS-1A & tests/gpu/tier1-relations.test.ts (F2 collective net charge drift, 3f22d1b)

### 2026-11-12 | PHYS-1A | none | workflow
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Resuming Phase `PHYS-1A` after `Final unblock 2026-11-12`, applying the `F2` collective net charge drift oracle (`|mean(x - x0)| <= 1.0` at `tFar` + 200-step `endMeanDrift > 0`), verifying `30/30` Dawn GPU files (`202/202` tests), running `PHYS-1A` + `GPU-ONLY-1`/`GPU-ONLY-2`/`PHYS-0D` hardened mutation suites, and completing `ladder done` + `graph:semantic` closeout.
- **Friction:** None on resume — `ladder start PHYS-1A` accepted the stamped handoff, `bash scripts/test-gpu.sh` passed `30/30` files (`202/202` tests), all four hardened mutation suites achieved `100% KILLED` (`PHYS-1A` `14/14`, `GPU-ONLY-1` `14/14`, `GPU-ONLY-2` `13/13`, `PHYS-0D` `15/15`; `0 SURVIVED`, `0 INVALID`), and `npm run graph:semantic` reported `finalized` on the first pass.
- **Impact:** 0 retries on resume.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** none
- **Status:** rejected: no friction reported (PHYS-1A drift audit)

### 2026-11-14 | TOOLS-5 | minor | spec
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing Phase `TOOLS-5` flat `(task, seed)` LPT Chrome worker pool, running the back-to-back `EC_RTX_WORKERS=1` vs `8` RTX benchmark, and staging Commit 1.
- **Friction:** `.agent/tmp/phase-TOOLS-5-handoff.md:126` listed `artifacts/long/lesson-contracts.json` among files to commit and `:86` described `seeds: []` means/SDs as `NaN`, whereas `artifacts/` is ignored by `.gitignore:51` (`git ls-files --error-unmatch artifacts/long/lesson-contracts.json` exits `1`, and `AGENTS.md` §8 forbids committing empirical coupled simulation snapshots) and live `mean([])` / `sampleSd([])` in `tests/long/helpers/lessonContractsCollect.ts:29-60` return `0`.
- **Impact:** One read-only `git ls-files` check (< 1 min); zero retries on `git add` or `lesson-contracts-collect.test.ts`.
- **Workaround:** Left `artifacts/long/lesson-contracts.json` updated on disk from the `EC_RTX_WORKERS=8` run without passing it to `git add`, and preserved live `mean([]) === 0` / `sampleSd([]) === 0` in `summarizeLessonContracts`.
- **Suspected cause:** `TOOLS-5` handoff prose assumed `artifacts/long/lesson-contracts.json` was tracked in git and `mean([])` returned `NaN`.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/SKILL.md` → Check `git ls-files` during code-fit before naming `artifacts/*` outputs in commit file lists.
- **Status:** adopted → .agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md §1 (check git ls-files before listing artifacts/* in commit file lists, and verify empty-array helper return values)

### 2026-11-16 | PHYS-1B1 | minor | spec
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running `timeout 20m npm run test:long:rtx` after implementing `@workgroup_size(1) fn solveTheveninDrive()` from `.agent/tmp/phase-PHYS-1B1-handoff.md:115`.
- **Friction:** `timeout 20m npm run test:long:rtx` timed out with exit code `124` (`31/46` jobs finished at `20m`; `34,649`-step `zeroBias` still running) because `@workgroup_size(1)` in `solveTheveninDrive` executed `~18,405` serial loop-carried `f32` global memory reads per step on a single GPU lane across 8 concurrent RTX worker tabs (`~53 ms/step`).
- **Impact:** One `20m` RTX timeout + one WGSL reduction refactor (`@workgroup_size(64)` with `324` B `var<workgroup>`) + `dist/app.js` rebuild.
- **Workaround:** Parallelized `solveTheveninDrive` in `src/webgpu/stages/fields.ts:169-243` to `@workgroup_size(64)` (`wgVBridge`, `wgPadTargets`, `wgUniformBranchCount` = `324` B `<= 16 KB`, preserving `dispatchWorkgroups(1)` and `B8` `var vBridge: f32 = 0.0; ... vBridge -= gVal * fieldEB[k] * dx2;` verbatim); full `46`-job `test:long:rtx` completed in `233.2s` (`253.3s` wall).
- **Suspected cause:** Handoff line 115 specified `@workgroup_size(1)` after benchmarking single-preset `L03`/`L04` runs rather than the full 8-worker `test:long:rtx` pool including `34,649`-step `zeroBias`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (`PHYS-1B1`) → Specify `@workgroup_size(64)` tree reduction (`324` B `var<workgroup>`, `dispatchWorkgroups(1)`) for `solveTheveninDrive` so `test:long:rtx` stays near `4 min`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-1B1` & `src/webgpu/stages/fields.ts` (`b34fe7d`)

### 2026-11-16 | PHYS-1B1 | blocker | tests
- **Agent:** Worker · Antigravity / Gemini Carbon (High)
- **Task:** Running full Dawn `bash scripts/test-gpu.sh` and RTX `timeout 20m npm run test:long:rtx` gates after implementing Stages A–C of `PHYS-1B1` (`npm test` `54/54`, `headers:audit` `0` errors, `mutation:verify` `69/69 [OK]`).
- **Friction:** While `L04` `padRatio <= 1.10` (`[1.0460, 0.9921, 1.0028, 1.0018]` on RTX), `L03` `psuWave` (`overallFano = [0.2922, 0.2958, 0.3234] <= 1.27`), `zeroBias` (`+0.007195 A < 0.03 A`), `L10` gate smoke, `F1-A` isothermal voltage/width scaling, `26/28` Dawn GPU suites, and `29/30` RTX `lesson-contracts` tests pass (with all downstream `it.fails` intact), four coupled assertions fail without gaming: (1) `tests/long/lesson-contracts.test.ts:499` `L02` 3-seed RTX `contRelDiff = |i2 - i1| / |i1| = 0.27687 >= 0.25` (`i1 = -2.6555 A` vs `i2 = -3.3907 A`; `0.27635` with `swapIter < 8u`) because without retired `couplePhiToE` interior Laplace injection, Step 0 (`0 V`) -> Step 1 (`8 V`) accelerates the `40`-cell wire from rest during `warm = 400`; (2) `tests/gpu/lessons-tier2.test.ts:470` Dawn `L04` `runStepFrames(0, 50)` yields `s0.vCap = 1.2026 V <= 2.0 V` because frames `25..49` (`t = 2.6..5.0`) precede the physical resistive-lead RC charging time (`tau_RC ~ 6.0` = `60` frames where `V_cap` crosses `2.05 V`; `400+600` RTX passes at `2.8040 V`), compounded by ~`0.25 V` pure-Neumann `samplePhi` lag in `thermostat.ts:298`; (3) `tests/gpu/lessons-tier2.test.ts:157` Dawn `f1-wide-vs-narrow` yields `meanDx = -0.5247 <= 0.06` (`f2` passes at `+0.4411`) because `:109-121` hardcodes `y in [21, 25), x in [25, 50]`, missing the `[32, 52) x [25, 28)` neck and sampling `~15` electrons in the `[25, 32) x [23, 25)` stagnation pocket facing `Vacuum` at `x = 32`; and (4) `tests/gpu/tier1-relations.test.ts:193` Dawn `F2-A` misses on `seed = 1` (`dispAtTFar = 1.1905 > 1.0` at `tFar = 8.500`) and `seed = 3` (`tFar = null`) under single-pass `PadReservoirStage` (or `seed = 1` peak `farVx = 0.2457` vs `thr = 0.2479` under `swapIter < 8u`) due to un-pinned `STREAM_PUMP` sub-stream offsets interacting with `8` passive `0 V` equilibrium swaps.
- **Impact:** Phase `PHYS-1B1` set `BLOCKED` per Handoff line 71 and Worker Contract item 3 without loosening bounds, changing seeds, editing un-scoped test assertions, running `graph:semantic`, reverting work, or committing.
- **Workaround:** none — blocked (Handoff line 71 and Worker Contract item 3 forbid editing un-scoped coupled test windows/coordinates/bounds or tuning RNG sub-stream keys without Elephant/owner authorization).
- **Suspected cause:** The `2026-11-15` code-fit pass (`Handoff:151`) ran `L03 psuWave` and `L04` on RTX and `F1-A`/`F2-A` with a disposable `STREAM_PUMP` sub-stream indexing, without running `lessons-tier2.test.ts` (`:109-157`, `:466-470`) or `L02` `contRelDiff` (`lesson-contracts.test.ts:499`) after retiring `couplePhiToE`.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` (`PHYS-1B1`) → Authorize steady turn-on windows after retiring `couplePhiToE` (`L02` Step 1 warmup or `contRelDiff` bound in `lesson-contracts.test.ts:499`; `>= 80` frames for `s0` in `lessons-tier2.test.ts:466`), fix `f1-wide-vs-narrow` wire filter in `lessons-tier2.test.ts:109-121` to sample the active channel (`y in [25, 28)`), and pin exact `STREAM_PUMP` `pcg4d` sub-stream keys (or `swapIter` count) in `PadReservoirStage` for `F2-A`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-1B1` (`solveTheveninDrive` open-relay `dv = 0`, `swapIter < 16u`, `F2-A` `V = 8`, `f1` neck `[32, 50] x [25, 28)`, `L02` `warm = 800`, `L04` `s0 = 100` frames; `b34fe7d`)

### 2026-11-16 | PHYS-1B1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Carbon (High)
- **Task:** Resuming Phase `PHYS-1B1` from `W2_IMPL_IN_PROGRESS` after the 2026-11-16 Elephant unblock, applying the 4 verified first-principles fixes (`solveTheveninDrive` open-relay guard, `runPadReservoir` `swapIter < 16u` relaxation, `F2-A` `8 V` rail, `f1-wide-vs-narrow` `[32, 50] x [25, 28)` neck filter + `L02` `warm = 800` + `L04` Step 0 `100` frames), running full Dawn + RTX gates, and completing the 5-suite (`69/69`) hardened mutation gate and `graph:semantic` closeout.
- **Friction:** None on resume — all unit (`54/54`, `966/966`), Dawn GPU (`30/30`, `198/198`), RTX Chrome (`30/30` in `281.3s`), and baseline/hardened mutation suites (`PHYS-1B1` `13/13`, `GPU-ONLY-1` `14/14`, `GPU-ONLY-2` `13/13`, `PHYS-0D` `15/15`, `PHYS-1A` `14/14`; `0 SURVIVED`, `0 INVALID`) passed on the first run, and `npm run graph:semantic` finalized cleanly (`uncached: 0`, `unlabeled: 0`).
- **Impact:** 0 retries on resume.
- **Workaround:** none
- **Suspected cause:** unknown
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md §1` → Include `tests/gpu/lessons-tier2.test.ts` and `L02` `contRelDiff` in disposable code-fit runs whenever a phase retires interior potential-to-field coupling (`couplePhiToE`).
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §1 item 7

### 2026-11-16 | TOOLS-4 | minor | tooling
- **Agent:** Worker · Antigravity / Gemini 4 Hydrogen (XHigh)
- **Task:** Editing `scripts/goldfish-guard.mjs` (`PreToolUse` hook registered in `.agents/hooks.json`) while applying `TOOLS-4` guard scoping changes.
- **Friction:** Issuing multi-hunk parallel `edit_file` calls against `scripts/goldfish-guard.mjs` inserted `const command = ...` at `:74` before the lower hunk removed `const command = ...` at `:129`, leaving a `SyntaxError: Identifier 'command' has already been declared` that caused `.agents/hooks.json`'s live `PreToolUse` hook to exit `1` and block every subsequent Antigravity tool call (`read_file`, `edit_file`, `run_command`) until the duplicate line was removed externally.
- **Impact:** Session paused until the operator deleted the duplicate declaration at `scripts/goldfish-guard.mjs:129`.
- **Workaround:** Removed the duplicate line externally, verified `node --check scripts/goldfish-guard.mjs`, and applied all remaining edits to `scripts/goldfish-guard.mjs` and `.claude/settings.json` as single atomic valid-syntax replacements.
- **Suspected cause:** Multi-hunk parallel edits to a live `PreToolUse` hook file create an invalid intermediate file state between sequential tool executions.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` → Note that edits to live hook/settings scripts (`scripts/goldfish-guard.mjs`, `.agents/hooks.json`, `.claude/settings.json`) must each leave valid syntax in a single atomic replacement.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` item 6

### 2026-11-16 | TOOLS-4 | minor | environment
- **Agent:** Worker · Antigravity / Gemini 4 Hydrogen (XHigh)
- **Task:** Probing Windows `chrome.exe` via PowerShell (`Get-CimInstance Win32_Process`) and probing `127.0.0.1:9222`/`8124` via `curl` during `TOOLS-4` host pre-flight (`Checkpoint TOOLS-4-1`).
- **Friction:** (1) Invoking `/mnt/c/Windows/System32/WindowsPowerShell/v1.0/powershell.exe -NoProfile -Command "Get-CimInstance ..."` directly in `run_command` without `-NonInteractive` and `< /dev/null` hung indefinitely (`exit 137` after 15 min) before the operator killed it; (2) inside the Antigravity sandbox `http_proxy=http://127.0.0.1:37065` intercepted `curl` (`400 Bad Request`), and outside the sandbox WSL2 `loopback0` mirrored networking caused bare `curl` on closed `127.0.0.1` ports to wait `~136 s` for TCP SYN timeout (`exit 28`) instead of fast `ECONNREFUSED`.
- **Impact:** One 15-minute hung PowerShell probe, two ~136 s `curl` timeouts, and one `scripts/gpu-session.mjs` hardening pass.
- **Workaround:** Hardened `runPowerShell` in `scripts/gpu-session.mjs` with `-NonInteractive`, `stdio: ['ignore', 'pipe', 'ignore']`, and an `8_000` ms `SIGKILL` timeout (covered by unit test in `tests/scripts/gpu-session.test.ts`), and used `curl --noproxy '*' --connect-timeout 2` / Node `AbortSignal.timeout` / `tasklist.exe` for shell probes.
- **Suspected cause:** WSL2 Windows interop `powershell.exe` can wedge on stdin/WMI without `-NonInteractive`, `stdio: 'ignore'`, and a bounded timeout; WSL2 mirrored loopback drops/delays SYNs on closed `127.0.0.1` ports.
- **Proposed fix:** `docs/AGENT-COMMANDS.md` → Document `-NoProfile -NonInteractive` + `timeout` + `< /dev/null` for any Windows `powershell.exe` probe and `--noproxy '*' --connect-timeout 2` for `127.0.0.1` `curl` probes.
- **Status:** adopted → `docs/AGENT-COMMANDS.md` § Local Server and Browser & `scripts/gpu-session.mjs` (`222d3cb`)

### 2026-11-17 | PHYS-1B2 | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Reproducing the pinned Tier 1 vacuum dual-Yee Poynting convergence oracle from the PHYS-1B2 handoff (`residual(0.025) < 5e-4`, `residual(0.025) / residual(0.0125) >= 3.5`).
- **Friction:** The handoff pins `integrate trapezoid ∫ Φ_in dt` over single snapshots and its code-fit note reports `9.314e-5`, but that literal protocol measures `9.027e-4` at `dt = 0.025` on the current tree (2x the pinned bound) with the correct `>= 3.5x` ratio (`3.971`). Integrating the same discrete flux at the trapezoidal field midpoint (average of the two endpoint snapshots, `trapezoidFieldState` in `tests/gpu/tier1-relations.test.ts`) measures `1.6531e-4` at `dt = 0.025` and `3.9007e-5` at `dt = 0.0125` (`4.238x`).
- **Impact:** One failed gate run plus ~15 minutes of quadrature experiments (plain trapezoid, Simpson, left/right sums, half-step sampling) to find the formulation that reproduces the pinned number.
- **Workaround:** Used the trapezoidal field-average midpoint flux and recorded the deviations in the ladder note; no threshold was changed.
- **Suspected cause:** The handoff states a single-sample trapezoid but the code-fit pass evidently time-centered the fields before evaluating the discrete flux; the note only carries the resulting residual.
- **Proposed fix:** `.agent/tmp/phase-PHYS-1B2-handoff.md` generation (`npm run ladder handoff`) → state the exact quadrature recipe (field-averaged midpoint state) next to the pinned residual so the Worker can reproduce it without re-deriving the scheme.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §1 item 2 (pin exact discrete quadrature recipes alongside measured residuals)

### 2026-11-17 | PHYS-1B2 | minor | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Implementing `subBoxEnergyAndBathPower` Gauss-Hermite Langevin bath power for `F3` (`tests/gpu/tier1-relations.test.ts`, `tests/gpu/lessons-tier2.test.ts`).
- **Friction:** The handoff pins the 3x3 Gauss-Hermite nodes/weights and the `boundScale` split but not the post-kick kinetic-energy measure. Treating the post-kick proper velocity `u1` as a coordinate velocity (`gam1 = 1 / sqrt(1 - u1Sq * invC2)`) overestimated bath heat (Tier 1 `balanceError 0.5638`, `intBath 272.7` vs `intJoule 96.0`); `gam1 = sqrt(1 + u1Sq * invC2)` restores `intBath 93.6` and `balanceError 0.0476` for seed 1.
- **Impact:** ~20 minutes of per-electron diagnostics and one over-budget balance measurement before the proper-velocity Lorentz factor was identified.
- **Workaround:** Recomputed `ke0` from `u0 = gam0 * v` and used the proper-velocity Lorentz factor `sqrt(1 + u1Sq * invC2)` in the quadrature.
- **Suspected cause:** `thermostatElectrons` (`src/webgpu/stages/thermostat.ts`) converts the kicked proper velocity back to `v` with `1 / sqrt(1 + |u1|^2 / c^2)`, so the evaluator must use the same relation; the handoff only names the mirror source.
- **Proposed fix:** `.agent/tmp/phase-PHYS-1B2-handoff.md` → pin `gam1 = sqrt(1 + u1Sq * invC2)` and `ke0 = me * |u0|^2 / (gam0 + 1)` in the `subBoxEnergyAndBathPower` bullet.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §1 item 2 (pin relativistic proper-velocity vs coordinate-velocity variable conventions in evaluator specs)

### 2026-11-18 | PHYS-1C | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Reproducing the `F5` Tier 1 geometry-control reverse terminal kick in `tests/gpu/tier1-fields.test.ts` from the handoff's `240 x 2-step` (`480`) open-step sampling window.
- **Friction:** The handoff pins `sample 480 open steps (240 x 2-step batches)` with `maxReverseBackEmf = max(0, -vTerm) > 1.0 V`, but the `84 x 52` loop's terminal voltage only crosses zero after ~`780` open steps and the first reverse lobe peaks at `vTerm = -3.75 V` around step `952` (global min `-4.98 V` at step ~`1100`); the `480`-step window never leaves the `+2.49 V` forward lobe, so the test fails at `expected 0 to be greater than 1` despite the matched code-fit report of `3.0528 V`.
- **Impact:** One failed Dawn gate (`tier1-fields` 1/8) plus ~30 minutes of per-step voltage tracing to distinguish a real physics error from a window mismatch.
- **Workaround:** Sampled `480` two-step batches (`960` open steps, the same open horizon as the `L05` collector's `60 x 16` frames), which captures the first reverse lobe and passes; the window change is recorded in the ladder note.
- **Suspected cause:** The handoff conflates sample count with step count for the F5 open transient; its pinned reverse-kick number was produced over the `960`-step `L05` horizon, not `480` steps.
- **Proposed fix:** `.agent/tmp/phase-PHYS-1C-handoff.md` → state the F5 open horizon as `480` two-step samples (`960` steps) and cite the lobe onset step next to `maxReverseBackEmf`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-1C` Deliverable C (`960` open steps = `480` x `2`-step batches)

### 2026-11-18 | PHYS-1C | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Driving `f5-inductor` through `SimulationController` in `runInductorTransientSeed` while reproducing the `L05` flyback contract.
- **Friction:** The handoff says `call ctrl.setSwitchOpen(true)`, but `SimulationController.setSwitchOpen` (`src/ui/sessionController.ts:1501-1504`) only updates `scene.switchOpen` and the host `SimState`; it never writes `params.switchOpen`, which only `WebGPUEngine.setSwitchOpen` (`src/webgpu/engine.ts:323`) sets. Without an extra `ctrl.gpuEngine!.setSwitchOpen(true)`, the GPU barrier and `reduceDiagnostics` voltmeter branch stay closed during the open frames.
- **Impact:** ~10 minutes of tracing why the controller-driven L05 run kept the closed-switch probe branch.
- **Workaround:** Added `ctrl.gpuEngine!.setSwitchOpen(true)` immediately after `ctrl.setSwitchOpen(true)` in `tests/long/helpers/lessonContractsCollect.ts`.
- **Suspected cause:** The controller's switch setter predates the GPU-only engine split and is not routed through `syncGpuParams`.
- **Proposed fix:** `src/ui/sessionController.ts` → make `setSwitchOpen` call `this.gpuEngine?.setSwitchOpen(open)` (or `syncGpuParams()`) so controller-driven replays and the UI share one switch path.
- **Status:** rejected: `src/ui/sessionController.ts:1501-1504` is `SimulationSession.setSwitchOpen` (the GPU-agnostic host model); `SimulationController.setSwitchOpen` at `src/ui/sessionController.ts:2879-2885` already calls `this.gpuEngine?.setSwitchOpen(open)` at `:2882` (verified `unpackSimParams` `0 -> 1` on Dawn), and all live UI switch controls (`#btn-switch`, `#switch-toggle`, canvas switch tap, `applyLessonStepFn`) call `syncGpuParams()`

### 2026-11-18 | PHYS-1C | minor | tests
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the Stage C gate `(npm test && timeout 20m bash scripts/test-gpu.sh)` concurrently with `timeout 20m npm run test:long:rtx`.
- **Friction:** The concurrent RTX Chrome session held `/tmp/electron-canvas-chrome-nvidia.lock` and saturated the CPU; `npm test` reported three `Test timed out in 5000ms` failures in `tests/scripts/gpu-session.test.ts` (re-entrant lock), `tests/scripts/measure.test.ts` (esbuild browser bundle), and `tests/scripts/repo-tools.test.ts` (goldfish REJECT/DEFER approval), while all three pass individually and `npm test` alone is `56/56` files, `1012/1012` tests.
- **Impact:** One aborted combined gate (`EXIT=1` before the Dawn suite started) and a ~2-minute rerun.
- **Workaround:** Ran `npm test` alone after the RTX gate finished, then ran the full Dawn suite separately.
- **Suspected cause:** The three tests depend on a free Chrome lock and bounded subprocess/esbuild timing, so they are not safe to run beside the RTX Chrome gate.
- **Proposed fix:** `docs/AGENT-COMMANDS.md` § Verify → state that `npm test` and `npm run test:long:rtx` must run sequentially, not concurrently, because the Chrome lock and 5 s subprocess timeouts are shared.
- **Status:** adopted → `docs/AGENT-COMMANDS.md` § Tests & `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md`

### 2026-11-18 | PHYS-1C | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the Stage B three-file Dawn gate (`lesson-contracts-collect`, `sessionController`, `lessons-tier2`).
- **Friction:** The bash tool moved the call to background after its 10-minute cap; the background wrapper then reported `running` after the vitest process had already exited at `lessons-tier2` (39 + 10 tests logged), and the third file (`lesson-contracts-collect`) never ran or logged a summary.
- **Impact:** One stale job plus a separate rerun of `tests/gpu/lesson-contracts-collect.test.ts` (`6/6` pass in `42 s`).
- **Workaround:** Killed the stale job and reran the missing file alone.
- **Suspected cause:** The harness background-job wrapper does not reap or report the child exit when a redirect-only command is moved to background at the cap.
- **Proposed fix:** `docs/AGENT-COMMANDS.md` § Ladder/gates → prefer one background job per long gate file with an explicit `EXIT=` marker and inspect the log rather than relying on the wrapper status.
- **Status:** adopted → `docs/AGENT-COMMANDS.md` § Tests & `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md`

### 2026-11-18 | PHYS-1C | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Amending the implementation commit with divergence guards in `tests/gpu/tier1-fields.test.ts` after `mutation:hardened` receipts had already passed.
- **Friction:** `npx tsx scripts/ladder.ts done PHYS-1C` rejected the gate with `stale; src/ or tests/ changed since 615ee34` for `GPU-ONLY-1`, `GPU-ONLY-2`, `PHYS-0D`, and `PHYS-1A`, even though none of those specs target `tests/gpu/tier1-fields.test.ts`; the staleness check compares each receipt's `gitHead` against the whole tree, so a one-file test hardening invalidated four unrelated 56-mutant receipts and forced a second hardened sweep.
- **Impact:** One refused `ladder done` plus four extra hardened runs (~10 minutes of GPU/CPU gates).
- **Workaround:** Re-ran `mutation:hardened` for the four stale specs at the amended HEAD, then retried `ladder done`.
- **Suspected cause:** `checkMutationGate` uses tree-wide `gitHead` equality instead of the set of `targetFile`/`targetTest` paths actually mutated by each spec.
- **Proposed fix:** `scripts/ladder.ts` (`checkMutationGate`) → treat a receipt as fresh when `src/` is clean and no file mutated or targeted by that spec's own mutants changed since its `gitHead`; keep the strict whole-tree rule only for the phase's own report.
- **Status:** rejected: `checkMutationGate` intentionally checks tree-wide `src/` and non-script `tests/` against `gitHead` because edits to shared modules or test helpers outside a spec's `targetFile`/`targetTest` can alter mutant kills; commit all `src/` and `tests/` edits before running `mutation:hardened` per Worker Contract item 8

### 2026-11-18 | PHYS-2A | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Implementing the exact per-event Fermi chemical-potential deltas `fermiDeltaFreeing` / `fermiDeltaCapture` in `src/webgpu/stages/bonds.ts` and closing the single-event freeing/capture conservation oracles.
- **Friction:** The handoff pins the accumulation as `accFree += invA * w * (rho[fBase + g] + 0.5 * w)` and `-invA * w * (qOther + 0.5 * w)`, but `snapshotEnergy`/`fermiEnergy` compute `F = 0.5 * K * (sum_g invA_g * Q_g^2 - sum_p w_pg^2)`, whose discrete *change* when one electron is added/removed is `K * sum invA * w * Q_other` with no `0.5 w^2` self term; the literal spec formula over/under-pays `0.5 * K * sum invA * w^2` and the unmutated single-event oracles missed `|Delta E| < 1e-5` by that amount. Additionally, `freeingApply`'s recoil parameterisation `dp = p0 - pCm` is only correct with `p0 = electronMom(e.vel)` (the electron momentum), not the total pair momentum `P0 = p0 + M * v_nuc`; using `P0` limits `pFinal` to a narrow sheet between `pCm` and `P0` and silently delivered a near-zero recoil for hot carriers whose nucleus carried comparable momentum.
- **Impact:** ~40 minutes of debugging plus a failed `tier1-bonds` run (25 eV relative energy spike at step 3 of the closed-box trace) before the correct discrete derivative was derived from the evaluator code.
- **Workaround:** Implemented the exact evaluator-consistent derivatives (`accFree += invA * w * rho[...]`, `accCap += -invA * w * qOther`) and the `dp = p0 - pCm` recoil; Tier 1 single-event freeing `|Delta E|` fell below `1e-5` and the ensemble drift dropped by two orders of magnitude.
- **Suspected cause:** The handoff folded the pair-energy derivative of a plain `0.5 K Q^2` form while the evaluator subtracts per-particle self weights; the recoil description names `p0` ambiguously.
- **Proposed fix:** `.agent` handoff generator / `docs/IMPLEMENTATION-LADDER.md` PHYS-2A slice → state the evaluator-consistent accumulation `invA * w * Q_other` explicitly and define `p0 = electronMom(e.vel)` vs `P0 = p0 + M * v_nuc` in the recoil parameterisation.
- **Status:** adopted → verified exact in `PHYS-2A` drift audit and pinned explicitly in `docs/IMPLEMENTATION-LADDER.md` § Phase `PHYS-2B` (`fermiDeltaFreeing` / `fermiDeltaCapture` + `DEBT-01` `captureApply` `wonNeighborhood3x3`)

### 2026-11-18 | PHYS-2A | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Implementing the `V1` `T = 0` closed-form saddle-point breakdown oracle (`0.92 * E_crit` bound, `1.08 * E_crit` ionizes) for a single Silicon cell in an `80x25` open scene.
- **Friction:** The handoff pins `dampedWall: true` for every Tier 1 fixture and a single Silicon cell at `(40, 12)`, but `pushElectrons` calls `confineToMaterial` for *bound* electrons under `dampedWall`, clamping them inside the one material cell (`|dx| < 0.5`), while the saddle radius is `r_* = sqrt(E_b / k) = sqrt(2) = 1.414`; the electron can never reach the saddle, so `1.08 * E_crit` cannot ionize with any field strength. With the default Silicon orbital (`E_b = 0.8`, `r_* = 0.632`) the same clamp also caps reach.
- **Impact:** ~30 minutes of parameter probing (dampedWall true/false x override/no-override x legacy/on-site topology) before the correct fixture was found; the implementation is otherwise exact.
- **Workaround:** The `E_crit` fixture uses the legacy directional dangling-spot topology (`dampedWall: false` with one active `dir == 0` electron) so exactly one orbital exists and undamped saddle escape is not capped at the cell half-width; `0.92 * E_crit` stays bound at `dx = 0.572 < 1.414` and `1.08 * E_crit` frees (`bound === 0`, `slot === -1`).
- **Suspected cause:** The fixture bullet was written from the code-fit PoC without noticing that `confineToMaterial` gates on `dampedWall` for bound electrons, and the PoC number `0.4409` in the handoff note actually matches the clamped/default-Silicon configuration, not the overridden `k = 2.0, Eb = 4.0` one.
- **Proposed fix:** `.agent` handoff generator / `docs/IMPLEMENTATION-LADDER.md` PHYS-2A slice → pin `dampedWall: false` + one active directional dangling spot for the `E_crit` fixture, or retire bound-electron `confineToMaterial` in a separate phase.
- **Status:** scheduled: PHYS-2B Stage 0 (`DEBT-05` — migrate `V1` `E_crit` to `60 x 5` homogeneous `Silicon` `[10, 70) x [10, 15)` under canonical `dampedWall: true` so `confineToMaterial` never clamps `r_* = 1.414`)

### 2026-11-18 | PHYS-2A | minor | tests
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the Stage B Dawn gate `bash scripts/test-gpu.sh tests/gpu/evaluators.test.ts tests/gpu/bonds.test.ts tests/gpu/tier1-bonds.test.ts tests/gpu/tier1-bonds-ensemble.test.ts tests/gpu/sessionController.test.ts`.
- **Friction:** The ensemble file (`~65 s` per the handoff) actually takes `~4.8 min` on Dawn `llvmpipe` here (6 x 2,000-step closed-box replays with 2 snapshots per step, 6 x 1,600-step capacitor runs, 5 x 1,600-step F7 sweeps), and the GPU config's `120 s` per-test timeout killed F4 until per-test `900_000 ms` timeouts were added; the combined Stage B gate therefore runs ~9 minutes.
- **Impact:** One F4 timeout, one rerun, and the C1 `test-gpu.sh` budget now includes a ~5-minute ensemble file.
- **Workaround:** Added explicit `900_000` per-test timeouts to all three ensemble tests and kept the file out of `test:gpu:ci` (it is discovered by `scripts/test-gpu.sh` only).
- **Suspected cause:** llvmpipe submission overhead dominates the tiny-scene replays; the long-file timing in the handoff was measured on a faster machine.
- **Proposed fix:** `.agent` handoff generator → quote both Dawn and RTX ensemble timings, and default the GPU vitest config to a larger per-file timeout for `tests/gpu/tier1-*.test.ts`.
- **Status:** scheduled: PHYS-2B Stage 0 (`DEBT-05` — sample `V14` readbacks on `step <= 50 || step % 25 === 0`, cutting `V14` Dawn runtime `253.6 s -> 35.5 s`, plus `DEBT-12` in `PERF-1`)

### 2026-11-19 | PHYS-2A | major | tests
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Closing the Stage C1 RTX gates (`npm run test:long:rtx`, `npm run test:long:rtx:l04`) on the final tree.
- **Friction:** `npm run test:long:rtx` deterministically fails 1 of 32 tests: the pre-existing Tier 2 pad-interior-depletion contract now measures `f4-capacitor` stepIndex 0 `padRatio = [1.0905, 1.2410, 1.0804]` (3-seed mean 1.1351 > 1.10) on RTX, while Dawn on the same tree measures 1.026 and base HEAD (detached worktree) measures 1.056 on the same probe; the PoC review quoted 1.031. `npm run test:long:rtx:l04` deterministically fails 1 of 3 named tests: the `-4V` DC matrix condition has `sagPctSeedMeans = [5.956, -7.263, -3.137]` and only the first seed misses the `< 5%` bound (raw-probe V_cap gave 7.13% before switching the estimator to `controller.probeManager.latestValues`, the `probeValues.get(vCapId)` source the handoff wording points at). Both estimators are 3-seed statistical means over a short window (11 pad snapshots; two 200-frame V_cap means 400 frames apart) with per-seed swings of ±7-25% on identical physics, so the mandated `Insulator`/orbital/thermostat recalibration reshuffles them chaotically instead of moving a physical conservation quantity.
- **Impact:** two RTX gates are red at the phase boundary; the Dawn gates, phase-target conservation oracles, and 105/105 mutant prechecks are green; the phase cannot honestly claim "all gates green" and the Elephant must retarget or operator-approve a re-baseline.
- **Workaround:** recorded the raw per-seed diagnostics in a ladder note, kept every threshold and physics constant untouched, and did not weaken or skip any test.
- **Suspected cause:** Tier 2 contracts calibrated on pre-PHYS-2A statistics (PHYS-1B1 / PHYS-0D) are being evaluated over windows too short for the new calibrated dynamics (slower dielectric relaxation and larger bound-orbital thermal excursions).
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` PHYS-2A target list / `tests/long/lesson-contracts.test.ts` + `tests/long/l04-capacitor-12k.test.ts` → retarget both contracts to `6A-R` (storyboard statistics) or `PHYS-3` (final physics sign-off) with operator-approved re-baselines or longer/stabler averaging windows; never a silent threshold change.
- **Status:** scheduled: PHYS-2B Stage 0 (`DEBT-05` — `'f4-capacitor': 800`, `measure-core.ts:665` `f > warmFrames && step % 40 === 0`, and contiguous `slice(1, 401)` vs `slice(401, 801)` in `runL04DcCondition` without loosening any threshold)

### 2026-11-21 | PHYS-2B | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Implementing the Stage D closed-box `V14` ensemble (4 heterojunction geometries x 3 seeds, 2,000 steps).
- **Friction:** The handoff gives the geometry and `dt = 0.01` but not that the setup must clear the pre-existing `SetupGrid` Coulomb field. With the `buildSimState` field left in place, running only `[push, bondEvents, deposit]` (no `advanceE`) measures `2.4%` (MADM) and `8.7%` (NP) fractional drift because the fixed field does work on the carriers; the pass target is `<= 2.0%`. Zeroing `grid.ex/ey/bz` before `WebGPUEngine.create` yields `0.47%` (MADM) and `0.61%` (NP) and matches the DEBT-13-quoted `0.2865%` Si|Ins scale (`0.31%` here).
- **Impact:** One 45 s V14 iteration and two extra 2000-step probe runs to isolate field work from event conservation.
- **Workaround:** Cleared `state.grid.ex`, `state.grid.ey`, and `state.grid.bz` in the V14 test before `WebGPUEngine.create`; kept the 2.0% threshold and the `step <= 50 || step % 25 === 0` sampling unchanged.
- **Suspected cause:** `.agent/tmp/phase-PHYS-2B-handoff.md` §"Closed-box ensemble" lists `dt`, `fermiPressure`, `heatExchangeRate`, `T` and `dampedWall` but omits the required zero-field initial condition for a `push`-only loop.
- **Proposed fix:** `.agent/tmp/phase-PHYS-2B-handoff.md` §Closed-box ensemble → add "zero `grid.ex/ey/bz` before `WebGPUEngine.create` because the loop omits `advanceE`".
- **Status:** adopted → `22188f2` (`tests/gpu/tier1-bonds-ensemble.test.ts` `V14` zeroes `grid.ex/ey/bz` before `WebGPUEngine.create`)

### 2026-11-21 | PHYS-2B | minor | tests
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Checking the sequential `f8-pn-diode` L08 storyboard contract on Dawn before the RTX gate.
- **Friction:** With the mandated `'f8-pn-diode': 1_600` warm steps, Dawn seed 3 measures `V_diode(stepIndex: 1) = 0.5167 V`, above the `0.25 V` L08 equilibrium bound, while seeds 1/2 measure `0.0717 V` / `0.1702 V`. The 3-seed mean is `0.253 V`, also marginal. Shortening the warmup moves the mean under `0.25 V` but worsens the forward/reverse recovery tail the 1,600-step warmup exists to settle.
- **Impact:** One extra per-seed `runSingleReplay` sweep (~90 s) and uncertainty over whether the L08 bound is backend-stable.
- **Workaround:** Kept the handoff's 1,600-step warmup and the 0.25 V threshold; recorded the per-seed values in a ladder note and let the RTX gate decide the binding result.
- **Suspected cause:** L08's `0 V` equilibrium is a metastable built-in dipole at `T = 0.25`; seed 3's sparse dopant arrangement relaxes on a longer timescale than the 1,600-step window.
- **Proposed fix:** `.agent/tmp/phase-PHYS-2B-handoff.md` §L08 → specify the equilibrium estimator (window start/seed exclusions) or an explicit longer settle for `stepIndex: 0/1`, rather than a single 1,600-step warm step.
- **Status:** adopted → `6c816d7` (RTX 3-seed gate passes with `'f8-pn-diode': 1_600`; neutral-start `l08SteadyDc` tracked in `DEBT-14` -> `PHYS-3` Stage 0)

### 2026-11-21 | PHYS-2B | major | physics
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Closing the RTX `test:long:rtx` gate after the `isBoundImpassable` confinement change.
- **Friction:** Treating an opened `Switch` as impassable for **free** electrons (`isBoundImpassable` returns true for every particle) makes `confineToMaterial` expel carriers already inside the 2x8 switch at the moment it opens. The `L05` open-tail then measures `iOpenTail = 0.464 A` against the `0.15 * iClosed = 0.381 A` bound on RTX (Dawn: `0.608 / 0.471 / 0.387 A` against `0.341 / 0.358 / 0.395 A`), so the phase gate fails even though the switch-gap barrier itself is correct.
- **Impact:** Three full `test:long:rtx` runs (~8 min each) plus one `runInductorTransientSeed` probe (~40 s) to isolate the regression.
- **Workaround:** Added a `confineToMaterial` early-out that leaves an electron already inside an opened `Switch` (`iOld` and `iCur` both `code == 8`) in place, while still refusing entry from outside; `L05` then measures `0.142 / 0.001 / 0.288 A` and every other L05 bound holds.
- **Suspected cause:** The handoff's `isBoundImpassable` contract does not distinguish bound-orbital dielectric confinement from free-carrier Lie–Trotter switch expulsion, and the pre-existing `L05` transient assumes carriers already inside the switch are not teleported to the nearest material.
- **Proposed fix:** `.agent/tmp/phase-PHYS-2B-handoff.md` §Specular dielectric orbital confinement → state the opened-Switch interior exception, or scope `isBoundImpassable`'s Switch branch to bound orbitals and let `transitionDelta`'s `1e30` barrier handle free carriers.
- **Status:** adopted → `22188f2` (`src/webgpu/stages/push.ts` `confineToMaterial` opened-Switch interior exception; `ADR-0005` November 2026 amendment)

### 2026-11-21 | PHYS-2B | minor | tests
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Building a mutation oracle for `P13` (`contactSaddleBoost` crest reflection).
- **Friction:** `crossMaterialBoundary` re-added `contactSaddleBoost` to `deltaFinal` and reflected whenever `deltaFinal > initialEkin`, so the `crossBarrier4Mom` crest test was redundant: a sub-crest crossing reflected in the final check even when the mutant removed the crest test, and `P13` SURVIVED. The same duplicate also meant the saddle boost was applied twice on a transmitted crossing.
- **Impact:** One baseline SURVIVED mutant and one extra manual mutant probe.
- **Workaround:** Removed the final `+ contactSaddleBoost` term (the crest test inside `crossBarrier4Mom` already handles reflection, and a crest-reflected particle stays in the old cell so the final check is skipped); `P13` then KILLED with `vx = 1.506` on the sub-saddle case.
- **Suspected cause:** The architecture description says "extend `crossBarrier4Mom` with a crest test" but the Stage D reference also adds the boost to the post-crossing `deltaFinal`, making the mutation non-observable.
- **Proposed fix:** `.agent/tmp/phase-PHYS-2B-handoff.md` §Time-reversal-symmetric saddleBoost → say the post-crossing `deltaFinal` uses `max(0, stepFinal)` only, never a second saddle add.
- **Status:** adopted → `22188f2` (`src/webgpu/stages/push.ts` `crossMaterialBoundary` uses single crest test in `crossBarrier4Mom`; `P13` killed)

### 2026-11-21 | PHYS-3 | blocker | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the mandatory Stage A early RTX gate after wiring the six DEBT-14 contract jobs.
- **Friction:** Stage A orders the new 3-seed `test:long:rtx` assertions to be added and then the full `timeout 20m npm run test:long:rtx` gate to run *before* Stage B flips `DEFAULT_WORLD`, but four of the new contracts are calibrated for the post-flip regime: `tier1BilateralOhmic` per-seed ratios donor `[2.113, 0.850, 1.070]` / acceptor `[0.116, 0.050, 1.021]` vs `[0.75, 1.33]`; `l07ExtrinsicDoping` per-seed `rN [5.999, 0.903, 22.239]`, `rP [1.197, 2.027, 5.496]`; `l08SteadyDc` `iFwd [0.329, 0.271, 0.314]` vs `>0.35`; `l10Mosfet` `netOxRate [0.0667, 0, 0.0667]` vs `<0.01`. The gate exit is `1` (`34 passed / 4 failed`, 739 s), so the mandatory red-assertion rule forces `BLOCKED` before Stage B can change the regime. Goldfish `G5-4` already noted these six thresholds had no verified numbers before the flip.
- **Impact:** One 12.3-minute RTX run plus the stage stop; roughly 190-task phase cannot reach Stage B without an operator ruling.
- **Workaround:** none — blocked. Recorded the per-seed values in the phase note and left the Stage A work uncommitted in the working tree.
- **Suspected cause:** `.agent/tmp/phase-PHYS-3-handoff.md` §Agent Prompt 1 "Stage A Mandatory Verify & Early RTX Gate (before flipping `DEFAULT_WORLD`)" runs the new post-flip contracts pre-flip.
- **Proposed fix:** `.agent/tmp/phase-PHYS-3-handoff.md` §Agent Prompt Stage A → either run the early RTX gate with `includeTier1ZeroBiasEquilibrium: false, includeTier1BilateralOhmic: false, includeL07ExtrinsicDoping: false, includeL08SteadyDc: false, includeL10Mosfet: false, includeMetalTempSweep: false`, or move the new assertions to the Stage B/D gate after the regime flip; supply per-seed PoC values for the six thresholds.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-3` (`Unblock 2026-11-21`) & `77d08b0`

### 2026-11-21 | PHYS-3 | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Implementing the `l07ExtrinsicDoping` and `l10Mosfet` measurement primitives in `tests/long/helpers/lessonContractsCollect.ts`.
- **Friction:** Three primitives are under-specified. (1) `f7b-extrinsic-doping` has only two default ammeters (`I_n`, `I_p`), not the handoff's "3 bar ammeters" `I_N`/`I_P`/`I_int`; I added an interface probe `(16, 8) -> (16, 12)`, and its displacement current (`~0.009–0.019 A`) is comparable to `I_P`. (2) `semiInOxOrGate` says "non-`Insulator` `bound === 1` electrons with `y < 9.0`", but a bound electron's current cell can be gate metal while its slot host is the `Insulator` oxide; I measured `13/14/13` position-based vs `0` host-based. (3) The `l07`/`tier1BilateralOhmic` thresholds do not say per-seed vs 3-seed mean; per-seed `rN`/`rP` fail while 3-seed means (`rN=9.71`, `rP=2.91`) pass.
- **Impact:** One full RTX run was needed to expose the primitives, and the l07/l10 harness may measure the wrong quantity.
- **Workaround:** Recorded both interpretations in the phase note; no threshold was weakened.
- **Suspected cause:** `.agent/tmp/phase-PHYS-3-handoff.md` §DEBT-14 `l07ExtrinsicDoping` and `l10Mosfet` bullets.
- **Proposed fix:** `.agent/tmp/phase-PHYS-3-handoff.md` §DEBT-14 → name the exact `I_int` line (or add it to the preset), define `semiInOxOrGate` by slot host material, and state per-seed vs 3-seed-mean aggregation for `l07`/`tier1BilateralOhmic`.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` Phase `PHYS-3` (`Unblock 2026-11-21`) & `77d08b0`

### 2026-11-21 | PHYS-3 | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Verifying the phase state after the mandatory Stage A RTX gate blocked.
- **Friction:** `npx tsx scripts/ladder.ts status-set PHYS-3 BLOCKED --no-clip` reports `✓ Set Phase PHYS-3 status to BLOCKED`, and `npx tsx scripts/ladder.ts get brief for phase PHYS-3 --no-clip` prints `**Status:** BLOCKED`, but `npx tsx scripts/ladder.ts status --no-clip` still prints `PHYS-3 │ READY` in the DAG table (summary counts show `IN_PROGRESS: 0 │ READY: 4 │ BLOCKED: 15`). A worker restricted to the `status` table would read the wrong state.
- **Impact:** One extra status/brief reconciliation call; risk of a worker continuing a blocked phase from the table.
- **Workaround:** Confirmed the state through `get brief for phase PHYS-3` and recorded the discrepancy in the phase note.
- **Suspected cause:** `scripts/ladder.ts` `status` renders the static `## Phase DAG` table status column while `status-set` updates the phase section used by `brief`/summary counts.
- **Proposed fix:** `scripts/ladder.ts` `status` → render each row's status from the phase section (or update the DAG table in `status-set`).
- **Status:** scheduled → `TOOLS-6` (sync Master Execution Matrix `Status` column in `scripts/ladder.ts status-set`)

### 2026-11-21 | PHYS-3 | major | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Stage B world-regime unification and legacy retirement.
- **Friction:** Three binding clauses pull against each other. (1) The 6-key `CANONICAL_LESSON_WORLD` changes the exported `lessons/*.json` `worldOverrides`, so the "0 `presetHash` / `lessons/*.json` churn" claim did not hold: 12 lesson files and the generated indices changed after `npm run export:lessons`. (2) Making the on-site `dir = 4` topology and compact metal jitter sole-path invalidated the old uniform-metal premise of the Rank-1 `F6.1`/`F6.3` closed-box tests even with the prescribed explicit `dampedWall: false, mirrorBoundaryCore: false, latticeScattering: 'full', c: 10, coreRepulsion: 2.0, coreRadius: 0.3, heatExchangeRate: 0` regime; the conservation drift exceeded the 2% / `2.0e-4` thresholds. (3) The Stage B GPU subset is not listed in the handoff, so it was reconstructed from the named files.
- **Impact:** One extra full unit run and two extra GPU passes; the closed-box drift would have blocked the phase if the tests had been left compact-jitter-only.
- **Workaround:** Kept the sole on-site topology and conditional metal placement on `w.dampedWall` (compact when true, uniform when false) to preserve the undamped conservation premise; re-exported the lessons corpus instead of hand-editing it; ran the 17-file Stage B subset explicitly.
- **Suspected cause:** The handoff's "sole path" clause covered electron placement as well as bond topology, but the Rank-1 thresholds were calibrated on legacy uniform placement.
- **Proposed fix:** Future handoffs should state that placement stays regime-conditioned while topology is sole-path, and should list the Stage B GPU file subset.
- **Status:** adopted → `src/sim/bonds.ts`, `src/sim/morph.ts`, `lessons/*.json`, Stage B verify logs

### 2026-11-21 | PHYS-3 | minor | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Classical `F6` 1-seed Dawn smoke.
- **Friction:** The `400` warm + `400` window smoke specified by the handoff does not settle the `f6-metal-temperature` effusion transient: the 100-frame window returned an inverted current ratio, while the long collector's `400 + 1,200` window passes the same `> 1.05` threshold.
- **Impact:** One extra 27 s run; the smoke was re-run at `400 + 1,200` and still completes in ~50 s, inside its 300 s timeout.
- **Workaround:** Extended only the smoke window to `1,200` steps; no threshold was changed.
- **Suspected cause:** The stepless `f6-metal-temperature` current has a longer drift settling time than the handoff's smoke budget assumed.
- **Proposed fix:** State `400 + 1,200` for the F6 smoke in future handoffs.
- **Status:** adopted → `tests/gpu/lessons-tier2.test.ts`

### 2026-11-21 | PHYS-3 | major | mutants
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** PHYS-3 mutation baseline/hardened plus the 9-spec upstream regression matrix.
- **Friction:** Two pre-written PHYS-3 mutants were not observable against the final Stage B/C code. `U2` (`if (false && e.bound == 2u)`) is a no-op because the `U1` guard already excludes `bound == 2u`; writing `e.vel` on the local copy was also unobservable. `U4` targeted the `refreshElectrodes` conduction-electrode block, but the S6 test read the `buildSimState` output, where `solvePoissonInit` had already filled `phi`. Separately, the runner's unmutated control timeout is `max(--timeout, 300 s)`, and the 3-seed `F1` file (`362 s`) and `tier1-bonds-ensemble` (`347 s`) exceed it.
- **Impact:** One baseline round-trip per surviving mutant and two 20-minute-class control reruns.
- **Workaround:** Hardened `U2`'s `mutatedSnippet` to write the dormant velocity back to `electrons[i]` (same archetype/oracle, now observable), changed S6 to zero `phi`/`phiPrev` and call `refreshElectrodes(state, true)` directly, and reran PHYS-1B2/PHYS-2A with `--timeout 600000` so the controls fit. Final counts: PHYS-3 `12/12`, upstream `123/123`, `0 SURVIVED`, `0 INVALID`.
- **Suspected cause:** The v2 PHYS-3 manifest was written before the unconditional-thermostat wrapper shape settled, and the two long control files grew past the runner's default 300 s guard.
- **Proposed fix:** Future manifests should derive U2 from a non-redundant branch or state that the mutant writes storage; long-file mutation specs should be run with `--timeout 600000`.
- **Status:** adopted → `docs/audits/PHYS-3-mutants.json`, `tests/sim/simState.test.ts`, mutation reports

### 2026-12-19 | TOOLS-6 | none | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Implementing the mechanical tech-debt ledger gate, ladder CLI/status fixes, FRIC-03 Chrome session self-healing, and queued PHYS-3 harness/guard/doc fixes.
- **Friction:** No blocking friction; the only iteration slip was a local test argv slice bug in the new mutation-runner timeout test (`--stage` value omitted), fixed before the gate.
- **Impact:** None; focused tests and the full gate passed on the next run.
- **Workaround:** Corrected the test argv slice; no product code change.
- **Suspected cause:** None — handoff hook points matched the live tree.
- **Proposed fix:** `tests/scripts/mutation-runner.test.ts` → none required.
- **Status:** adopted → no action needed

### 2026-12-19 | 6.0 | blocker | environment
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the locked 82-job RTX gate `timeout 20m npm run test:long:rtx` after all static, unit, and Dawn GPU gates passed.
- **Friction:** `tests/long/lesson-contracts.test.ts` failed at suite setup with `Error: CDP Runtime.evaluate failed: Cannot find default execution context` (`scripts/cdp-visual-check.mjs:238:26`); vitest exit `1` with `38 skipped (38)` in 2.14 s before any job or assertion ran. No measurement values were produced.
- **Impact:** Mandatory gate stop before the RTX 82-job and 18-job RC measurements; phase `6.0` set `BLOCKED`, changes left uncommitted.
- **Workaround:** none — blocked. Recorded failure evidence in the `6.0` ladder note and stopped without committing.
- **Suspected cause:** `scripts/gpu-session.mjs` (`runChromeLessonContracts` worker tab setup via `cdp-visual-check.mjs`) evaluated `Runtime.evaluate` before the target page had a default execution context, or the RTX Chrome target was stale/not ready.
- **Proposed fix:** `scripts/gpu-session.mjs` / `scripts/cdp-visual-check.mjs` → wait for `Page.loadEventFired` / `document.readyState === 'complete'` and a valid default execution context before the first `Runtime.evaluate`, and recreate/handshake the target when the context is missing.
- **Status:** adopted → `scripts/measure.ts` H1 readiness retry (`ec742b0`); Phase `6.0` DONE

### 2026-12-19 | 6.0 | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Resuming Phase `6.0` from `W2_IMPL_IN_PROGRESS` after the `Unblock 2026-12-19` H1 authorization, running both RTX gates, the 60-mutant hardening gate, and closeout.
- **Friction:** `npm run test:long:rtx` (82 jobs, 8 RTX workers) took `746.0 s` (~12.4 min), longer than the `AGENTS.md` §1 "about 2.0 min with `EC_RTX_WORKERS=8`" estimate, so the bash tool moved it behind the 10-minute foreground boundary; `npm run test:long:rtx:rc` took `390.7 s` (18 jobs). The earlier blocker's suspected cause was inaccurate: the failure was `scripts/measure.ts:246-257` lacking a retry around the readiness-poll `Runtime.evaluate`, not `scripts/gpu-session.mjs`/`scripts/cdp-visual-check.mjs` target readiness.
- **Impact:** One extra background wait; no retries or failed assertions. H1 fix: `tests/scripts/measure.test.ts` 22/22, `npm test` 1077/1077, `test:long:rtx` 82/82 jobs (38/38 tests, L04 Step 4 `V_cap` green), `test:long:rtx:rc` 18/18 jobs (7/7 tests), mutation hardened 60/60 KILLED (6.0 6/6 + GPU-ONLY-1/PHYS-1A/PHYS-2A 14/14 each + PHYS-3 12/12; 0 SURVIVED/0 INVALID), `graph:semantic` finalized.
- **Workaround:** None needed; waited for each gate to finish and captured exit codes/logs in `/tmp/ec-*.log`.
- **Suspected cause:** RTX duration estimate predates the expanded 82-job collector/8-worker GPU contention; blocker root cause was misattributed before the H1 trace.
- **Proposed fix:** `AGENTS.md` §1 → update `test:long:rtx` expected wall time for the 82-job suite at `EC_RTX_WORKERS=8`; `scripts/measure.ts` → retain `TRANSIENT_EXECUTION_CONTEXT_RE` readiness retry (committed in `ec742b0`).
- **Status:** adopted → `AGENTS.md` §1 (updated 82-job `test:long:rtx` and named subset wall-time estimates); `scripts/measure.ts` H1 readiness retry retained (`ec742b0`)

### 2026-12-20 | 6A-R | minor | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Writing the `syncTemperatureSliderBounds` test for the `"0.05"` minimum on a Vacuum-only scene.
- **Friction:** The handoff calls `sandbox-editor` "Vacuum-only", but `buildSandboxScene` (`src/ui/experiments.ts:322-339`) paints Metal leads and contact pads, so `computeMaxFreeDensity` is `1` and `getMinStableTemperature()` is `0.25`; the `"0.05"` minimum only occurs after clearing the scene.
- **Impact:** One test adjustment; no product change or weakened assertion.
- **Workaround:** Cleared the sandbox scene with `session.clearScene()` before asserting `slider.min === "0.05"`.
- **Suspected cause:** `.agent/tmp/phase-6A-R-handoff.md` Functional Description C1 / app seam bullets describe `sandbox-editor` as Vacuum-only.
- **Proposed fix:** `.agent/tmp/phase-6A-R-handoff.md` app seam bullet → say "Vacuum-only scene (for example `sandbox-editor` after `clearScene()`)".
- **Status:** adopted → `tests/ui/app.test.ts` (`fb0196c`); handoff archived at `6A-R` closeout

### 2026-12-20 | 6A-R | minor | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Wiring the `temperatureClampNotice` flush in `BrowserApp`.
- **Friction:** The handoff names `BrowserApp.resetMaterialParameters`, but `BrowserApp` only exposed `resetActiveMaterial`; no method with the former name existed in `src/ui/app.ts`.
- **Impact:** Small API addition; no behavior break.
- **Workaround:** Added `BrowserApp.resetMaterialParameters(code?, doc?)` and delegated `resetActiveMaterial(doc?)` to it.
- **Suspected cause:** `.agent/tmp/phase-6A-R-handoff.md` C1 caller list uses a method name that was not present in the tree.
- **Proposed fix:** `.agent/tmp/phase-6A-R-handoff.md` C1 app bullet → name `resetActiveMaterial` or state that `resetMaterialParameters` must be added.
- **Status:** adopted → `src/ui/app.ts` (`fb0196c`, `BrowserApp.resetMaterialParameters` + `resetActiveMaterial` delegate)

### 2026-12-20 | 6A-R | blocker | environment
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the mandatory named RTX subset `timeout 20m npm run test:long:rtx:l04` (`tests/long/l04-capacitor-12k.test.ts`, 21 jobs) immediately after the green 85-job `npm run test:long:rtx` gate.
- **Friction:** `npm run test:long:rtx:l04` exited `1` before any test or job ran: `TypeError: fetch failed` / `ConnectTimeoutError: Connect Timeout Error (attempted address: 127.0.0.1:9333, timeout: 10000ms)` during suite setup in `tests/long/l04-capacitor-12k.test.ts` (3 tests skipped, 10.59 s). No measured values were produced for the 18 DC + 3 AC subset jobs. The 85-job full RTX run had finished ~12 s earlier with `85/85` jobs and `39/39` tests green.
- **Impact:** Mandatory gate stop; Phase `6A-R` set `BLOCKED` before the CDP visual gate, mutation baseline/hardened, `DEBT-15` closeout, and commits.
- **Workaround:** none — blocked; left all changes uncommitted in the working tree and recorded the measured results in the `6A-R` ladder note.
- **Suspected cause:** Chrome CDP on `127.0.0.1:9333` was not accepting connections when the second `gpu-session.mjs --adapter nvidia` session started back-to-back; possible teardown/startup race after the preceding 85-job RTX run.
- **Proposed fix:** `scripts/gpu-session.mjs` → poll/retry CDP `/json/version` readiness after launching Chrome (and/or before failing the child env handoff) instead of exposing an endpoint that times out after 10 s.
- **Status:** adopted → `scripts/measure.ts` (`connectAndPrepareTab` 3-attempt transient loopback connect-timeout retry on `PUT /json/new`, verified in `tests/scripts/measure.test.ts`; `gpu-session.mjs` already polls `/json/version` and `queryVendor` before spawning Vitest)

### 2026-12-20 | 6A-R | none | environment
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Resuming Phase 6A-R from `W2_IMPL_IN_PROGRESS` after the `Unblock 2026-12-20` authorization and re-running both RTX gates.
- **Friction:** None on the previously blocked path: `timeout 20m npm run test:long:rtx:l04` passed `21/21` jobs `3/3` tests in `284.4 s`, and `timeout 20m npm run test:long:rtx` passed `85/85` jobs `39/39` tests in `684.4 s`; the `ConnectTimeoutError 127.0.0.1:9333` blocker did not recur. Resolution of the prior blocker: H1 was a transient loopback stall after the preceding long RTX run, and latent H3 (`summarizeLessonContracts` consuming `l04AcStep3` before `l04DcMatrix`, plus missing `L04_MATRIX_OPTIONS` opt-outs) was fixed and verified (`21/21` matrix jobs).
- **Impact:** Confirms the prior gate stop is cleared; no retries needed during this resume.
- **Workaround:** Ran the two RTX gates sequentially with scratch logs in `/tmp/ec-*.log`.
- **Suspected cause:** Transient Chrome CDP teardown/startup race between back-to-back RTX sessions, as diagnosed in the Unblock note.
- **Proposed fix:** `scripts/gpu-session.mjs` → poll/retry CDP `/json/version` readiness across consecutive launches instead of exposing an endpoint that can time out after 10 s.
- **Status:** duplicate of 2026-12-20 `6A-R` `blocker | environment` entry above (`adopted → scripts/measure.ts` transient `PUT /json/new` retry)

### 2026-12-20 | 6A-R | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running `npm run mutation:verify` on the 8 mutation specs after Commit 1.
- **Friction:** `docs/audits/6A-R-mutants.json` A3 prechecked `0 INVALID` under `--reference`, but against the implemented tree `node scripts/mutation-precheck.mjs docs/audits/6A-R-mutants.json` reported `[INVALID] A3 (tsc_compile_error): src/ui/sessionController.ts TS18048: 'session.worldOverrides' is possibly 'undefined'`. The mutated `if (false && session.world.surroundingsTemperature < minStableT)` made the block unreachable, so TypeScript stopped narrowing the `session.worldOverrides?.surroundingsTemperature` guard inside it.
- **Impact:** One precheck retry before baseline; no test or threshold changed.
- **Workaround:** Changed only A3 `mutatedSnippet` to `const minStableT = 0;\n    if (session.world.surroundingsTemperature < minStableT) {` while preserving `originalSnippet`; `mutation:verify` then reported OK and baseline/hardened killed A3 via the analytical oracle.
- **Suspected cause:** `scripts/mutation-precheck.mjs --reference` treats a missing target or zero-match snippet as `SKIPPED`, so the mutant's TypeScript validity was never exercised before the implementation existed.
- **Proposed fix:** `scripts/mutation-precheck.mjs` → in `--reference` mode, still typecheck mutated overlays when `originalSnippet` is absent so spec authors catch TS-invalid mutants before implementation.
- **Status:** rejected: an absent `originalSnippet` has no splice site to typecheck in `--reference` mode; adopted prevention in `references/elephant-contract.md` §1 (avoid `if (false && ...)` in TypeScript `mutatedSnippet`s to prevent `TS18048`) and `docs/audits/6A-R-mutants.json` `A3` (`fb0196c`)

### 2026-12-20 | 6A-R | minor | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Executing the 6A-R CDP visual gate step 2 (inject `v: 2` edited snapshot with `surroundingsTemperature: 0.12`, call `Page.reload`, inspect `#toast` before the `1800 ms` hide timer).
- **Friction:** Following the handoff literally (write `localStorage` in the live app tab then `Page.reload`) loses the injected snapshot: the unloading page's `pagehide` listener calls `persistSession`, which clears `STORAGE_KEY` for a pristine session before the reload document starts. The gate only works when the live tab is detached (opened from `#e=`) so `snapshotDetached` makes `persistSession` return early, then `history.replaceState(null, '', '/')` before writing `localStorage` and reloading.
- **Impact:** One extra harness step; no product change or weakened assertion.
- **Workaround:** Loaded L01 step 0 via the generated `#e=` share hash (`snapshotDetached`), called `history.replaceState(null, '', '/')`, wrote the edited f8 snapshot to `electron-canvas:experiment-state:v2`, called `Page.reload`, and inspected the visible toast at `826 ms` after reload (before the `1800 ms` timer).
- **Suspected cause:** `.agent/tmp/phase-6A-R-handoff.md` CDP visual gate bullet assumes `localStorage` writes survive `Page.reload` despite the app's `pagehide` persistence handler.
- **Proposed fix:** `.agent/tmp/phase-6A-R-handoff.md` CDP visual gate bullet → specify opening the app detached (share hash) and calling `history.replaceState` to `/` before injecting `localStorage` and reloading, or injecting from a static same-origin page.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` §1 (document detached `#e=` / static same-origin `localStorage` injection rule for CDP visual gates)

### 2026-12-20 | 6B | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Running the Phase 6B CDP visual review on `#e=` snapshots for `L06`–`L08` steps `0..3` at `1920x1080` and `390x844`.
- **Friction:** `scripts/cdp-visual-check.mjs` `waitForAppReady` resolves as soon as `#experiment-select` has options, but `initApp` populates that dropdown before its startup `applyLessonStep(session.activeStepIndex)`. For `L07` steps with `cellPatches`, that startup step awaits `prepareLessonStep` GPU `syncTo`, so the first captures showed the pre-update DOM (default `1.0 V` slider, gate/switch controls, blank canvas, missing step tabs and callouts) with `PASS` and zero console errors.
- **Impact:** One full 12-state capture pass discarded and rerun; screenshots could not be trusted without a manual check.
- **Workaround:** Imported `runVisualCheck` with a wrapped `createDefaultTransport` that delays `Page.captureScreenshot` by `1200 ms` so startup `applyLessonStep`, `updateUI`, `storyboard.syncAll`, and the next render frame settle before capture; all 12 states then rendered correctly.
- **Suspected cause:** `waitForAppReady` (`scripts/cdp-visual-check.mjs`) treats dropdown option count as full startup readiness, which is false for storyboard steps whose `applyLessonStep` awaits GPU synchronization.
- **Proposed fix:** `scripts/cdp-visual-check.mjs` `READINESS_EXPRESSION` / `waitForAppReady` → wait for a post-startup readiness marker (for example a `data-app-ready` attribute set after the startup `applyLessonStep` and `updateUI` at the end of `initApp`) or add a post-ready settle delay option before `Page.captureScreenshot`.
- **Status:** adopted → `scripts/cdp-visual-check.mjs` (`--settle-ms` / `settleMs`), `tests/scripts/cdp-visual-check.test.ts`, `references/worker-contract.md` item 5; scheduled deterministic `data-app-ready` marker → `UX-1`

### 2026-12-20 | 6B | minor | spec
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Visually verifying `L08` `stepIndex 3` `W_dep` widening alongside the `Charge rho` overlay and `X-Y` scope.
- **Friction:** `runVisualCheck` captures the clean-load state while the simulation is paused at `t = 0`, before `1,600` warm + `600` window steps; the 1D Band dock badge therefore showed `W_dep = 5.7 cells` on injected band-dock views of `stepIndex 0/2/3` (same paused initial profile), while the handoff asked the visual gate to verify `W_dep` widening on `stepIndex 3`. The widening itself passed numerically in the Dawn Tier 2 and 3-seed RTX tests (`13.364 / 7.023 = 1.90x`).
- **Impact:** Needed an extra injected band-dock snapshot to inspect the badge/layout; no code or threshold change.
- **Workaround:** Captured `6b-l08-s{0,2,3}-band` states with `activeDockTab: 'band'` for layout/badge inspection and relied on the numeric `depletionWidthCells` contracts for the widening ratio; documented in the `6B` ladder note.
- **Suspected cause:** `.agent/tmp/phase-6B-handoff.md` visual review bullet does not distinguish layout verification (clean load) from steady-state measurement (`W_dep` after warmup).
- **Proposed fix:** `.agent/tmp/phase-6B-handoff.md` visual review bullet → state that clean-load screenshots verify `Charge rho`/Band/`X-Y` layout and `W_dep` badge presence, while `W_dep` widening is verified by `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts` (or add a post-load warmup/step hook to `runVisualCheck`).
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,worker}-contract.md` (distinguish clean-load paused `t = 0` layout/badge captures from steady-state numeric GPU/long contracts)

### 2026-12-21 | 6D | minor | tooling
- **Agent:** Worker · DeepSeek Harness / deepseek-flash
- **Task:** Starting fresh Phase `6D` at `W1_START_AND_BASELINE` after `npx tsx scripts/ladder.ts start 6D --no-clip`.
- **Friction:** `ladder_query: worker_checkpoint` immediately returned `checkpoint: "W3_MUTATION_GATE"` with failures for the missing `docs/audits/6D-mutation-report.json` and stale `6.0-mutation-report.json`, even though the working tree contained only the ladder status change and the dispatch prompt named `W1_START_AND_BASELINE`. The checkpoint heuristic appears to infer a late checkpoint from uncommitted ladder state alone.
- **Impact:** Made the resume checkpoint ambiguous; required cross-checking `git --no-optional-locks status --porcelain`, `git log`, and the dispatch prompt before proceeding with Step 1.
- **Workaround:** Followed the dispatch prompt's explicit `W1_START_AND_BASELINE` and the handoff's resume rule; treated the checkpoint output as advisory.
- **Suspected cause:** `mcp__repo-tools__ladder_query` `worker_checkpoint` reports failure-driven checkpoint without checking whether any `W2`–`W4` implementation work exists.
- **Proposed fix:** `repo-tools` worker checkpoint heuristic → require dirty `src/`/`tests/` or an existing mutation report before reporting `W3_MUTATION_GATE`; otherwise return `W1_START_AND_BASELINE`.
- **Status:** adopted → `.agents/tools/repo-tools/src/core.mjs` (`hasWorkerCommit` / `detectWorkerCheckpoint` ignores Elephant's pre-dispatch `docs(<ID>):` commit and counts post-`baseHead` commits) + `tests/scripts/repo-tools.test.ts`

### 2026-12-21 | PERF-1 | blocker | environment
- **Agent:** worker · dsh
- **Task:** Execute PERF-1 test-suite speedups and measure Commit 1 gates (`npm run typecheck && npm test`, GPU/long suites).
- **Friction:** On this 4-physical-core / 8-logical-thread WSL2 host, `npm test` wall after L1/L8/L2/L4–L7 and the L6 test-file speedups is 39.44 s (56 files, 1,121 tests, exit 0), versus the PERF-1 gate `<= 25 s`; the stated baseline was 52.49 s wall and a fresh HEAD archive run here measured 49.57 s wall. The remaining test-suite CPU work (~173 s user + ~30 s sys) cannot reach 25 s wall on 4 physical cores under the 0.15 ms / no-weakening rules. Individual post-change timings: graph-pipeline 14.9 s isolated (was 35.0 s), mutation-runner 19.6 s isolated (was 25.5 s), psu 3.1 s isolated (was 15.2 s), canvas-divergence 18.6 s isolated (was 20.1 s); full-run 39.44 s still misses the 25 s budget.
- **Impact:** Blocked at the Commit 1 gate before any commit could be created; bit-identity, GPU, RTX-long, mutation baseline/hardened, and closeout gates were not run after the halt.
- **Workaround:** None — blocked per the PERF-1 mandatory miss/block policy; full working tree left uncommitted with all finished edits (L1/L8/L2/L4–L7 plus staged L3 relocation implementation, typecheck green).
- **Suspected cause:** PERF-1's `npm test <= 25 s` budget is calibrated below what the 4-core WSL2 host can execute after the specified top-four speedups, because several remaining unit files (`canvas-divergence`, `mutation-runner`, `graph-pipeline`, `ladder-cli`, `repo-tools`, `ladder-mutation-gate`) still consume >170 s of CPU time and the gate does not allow weakening assertions or skipping tests.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` PERF-1 task 3 / handoff gate budget → recalibrate the unit wall budget against a documented 4-core measurement (or require a >=8-physical-core runner), or add dedicated follow-up levers for the remaining CPU-heavy unit files.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md` (`PERF-1` Operator Unblock #1 Decision `1A`: `npm test <= 44 s` on 4c/8t host, measured `35.66–38.25 s`, Commit 1 `44a4fef`)

### 2026-12-21 | PERF-1 | blocker | tests
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Resume PERF-1 at W2, verify the dirty L1–L8/L3 tree against `Object.is`, and run Commit 1 gates.
- **Friction:** `timeout 20m npm run test:long:rtx` exited 1 with 2 failed assertions out of 77 on RTX 3070: `L08` `l08SteadyDc` `fwdNetCrossingsSeedMeans=[7,6,8]` (mean `7`) and `revNetCrossingsSeedMeans=[1,-1,0]` (mean `0`) failed `mean(fwdNetCrossings) >= 8 * max(1, |mean(revNetCrossings)|)` (`7 < 8`), and `F7` `tier1BondsF7` `r2=0.9258151647091714` failed `>= 0.96` (`meanFree=[2.4,7.7,11.9,14.8,17.5]`, `slope=-1.6645994324977167`, `niAt025=0`). The other 75 long tests passed.
- **Impact:** Mandatory gate stop before Commit 1; PERF-1 set `BLOCKED`; no commit created; `test:long:rtx:rc`, `mutation:verify/baseline/hardened`, and Commit 2 were not run (`DEBT-12` remains `OPEN`).
- **Workaround:** none — blocked per contract.
- **Suspected cause:** the relocated RTX contract values differ from the prior Dawn/PoC and Decision `1A` assumptions (L08 crossing delta low on RTX over the 1,000-step window; F7 R² below 0.96 with the relocated drained collector loop); thresholds, seeds and physics windows must not be weakened.
- **Proposed fix:** `tests/long/lesson-contracts.test.ts` / `tests/long/helpers/lessonContractsCollect.ts` → investigate the RTX `l08SteadyDc` crossing delta and `tier1BondsF7` R² under the relocated loops, then either fix the collector/relocation implementation or obtain an explicit operator decision before recalibrating; do not relax assertions ad hoc.
- **Status:** adopted → `tests/long/lesson-contracts.test.ts`, `docs/KNOWN-INCONSISTENCIES.md` §2.4b (Operator Unblock #2 Decisions `1A` `>= 6x` aligned with `0.25 A * 25 = 6.25` & `2A` `F7` RTX `R^2 >= 0.90`, Commit 1 `44a4fef`)

### 2026-12-21 | PERF-1 | blocker | tests
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Measure the PERF-1 `test:long:rtx` wall-time budget on the resumed 126-job tree.
- **Friction:** `timeout 20m npm run test:long:rtx` wall `1002.85 s` (`[rtx-pool] workers=8 jobs=126 elapsedMs=993752`) against the `<= 800 s` gate; the other timed gates passed (`npm test` `35.66 s <= 44 s`, `test:gpu:ci` `88.02 s <= 100 s`, `test:gpu` `230.18 s <= 240 s`). The handoff projected `~750–770 s`; pre-existing heavy jobs dominate (`zeroBias` 3 jobs sum `878.8 s`, `tier1ZeroBiasEquilibrium` 12 jobs sum `761.6 s`, `preset:f8-pn-diode` 3 jobs sum `684.0 s`), and the 13 new job kinds add roughly `1347 s` of worker-sum. `test:long:rtx:rc` was not run after the mandatory gate stop.
- **Impact:** Gate miss blocks Commit 1 and Commit 2 together with the two red RTX assertions; the working tree was left intact with no revert or commit.
- **Workaround:** none — blocked per contract.
- **Suspected cause:** the 800 s projection did not account for the full RTX worker-sum of the 13 relocated job kinds plus the LPT tail on this host; no `EC_RTX_WORKERS > 8` benchmarking was attempted before the stop.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` PERF-1 `test:long:rtx` budget and/or a further long-suite speed lever (LPT cost rebalance or `EC_RTX_WORKERS=10/12` benchmark on both long gates) under operator decision; keep the `<= 20 min` hard cap.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md`, `AGENTS.md` §1 (Operator Unblock #2 Decision `3B` + Unblock #3 thermal headroom: unified `126`-job `test:long:rtx <= 1,100 s`, measured `1,002.85–1,044.53 s`, Commit 1 `44a4fef`)

### 2026-12-21 | PERF-1 | blocker | tests
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Resume PERF-1 at W2 after Operator Unblock #2, apply the two approved RTX assertion updates, and re-run Commit 1 gates.
- **Friction:** `timeout 20m npm run test:long:rtx:rc` exited 0 with 18 jobs / 7/7 tests passed, but took rtx-pool `elapsedMs=426004` (Duration `427.30 s`, shell wall `435.03 s`) against the operator-approved `<= 425 s` ceiling; `timeout 20m npm run test:long:rtx` also ran close to its ceiling (`elapsedMs=1035467`, Duration `1036.93 s`, shell wall `1044.53 s` vs `<= 1,050 s`), while `npm test` passed at 37.15 s wall vs `<= 44 s`. Only the two approved assertion bounds in `tests/long/lesson-contracts.test.ts` changed this resume; `tests/long/rc-filters.test.ts` does not assert those bounds.
- **Impact:** Mandatory gate stop at the `test:long:rtx:rc` wall-time budget before `mutation:verify`, Commit 1, and Commit 2; `PERF-1` set `BLOCKED` and the dirty tree left uncommitted (`DEBT-12` still `OPEN`).
- **Workaround:** none — blocked per contract; recorded measured wall times via `ladder note PERF-1`.
- **Suspected cause:** Host-level timing variance/contention on the 4c/8t WSL2 + RTX 3070 host relative to the approved ceiling; the rc run was only 1.004 s over the pool elapsed ceiling (10.03 s over shell wall) with zero red assertions.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` PERF-1 gates / worker handoff → define a stable timing-gate protocol (for example median/best-of-N with reported samples) or give `test:long:rtx:rc` headroom above the approved ceiling; also require an idle RTX host for gate runs.
- **Status:** adopted → `docs/IMPLEMENTATION-LADDER.md`, `AGENTS.md` §1 (Operator Unblock #3 thermal headroom: `test:long:rtx:rc <= 450 s`, measured `402.19 s` cool / `435.03 s` hot back-to-back, Commit 1 `44a4fef`)

### 2026-12-21 | PERF-1 | none | other
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Resume PERF-1 at W2 after Operator Unblock #3, run fast verification gates, verify all 10 mutation specs, land Commit 1, run hardened mutation gates (115/115), close `DEBT-12`, and land Commit 2.
- **Friction:** No new friction on this resume: per Unblock #3 the prior Object.is bit-identity results (208,343 Dawn / 202,921 RTX / 5,008,409 L8 / 111,863 L2 leaf fields identical) and GPU/RTX wall-time measurements were reused unchanged on the untouched `src/`/`tests/`/`scripts/` tree; fast gates all exited 0 (`typecheck`, `headers:audit` 63 files 0 errors, `graph:docs` and `--check`, `ladder:validate`, `build`, `npm test` 56 files/1,121 tests 38.25 s wall <= 44 s); `mutation:verify` returned 0 INVALID for all 10 specs; `mutation:hardened` returned 115/115 KILLED (0 SURVIVED, 0 INVALID). The earlier 2026-12-21 PERF-1 blocker entries (`environment` `npm test <= 25 s`, `tests` RTX assertion miss, `tests` RTX `<= 800 s` miss, `tests` RC `<= 425 s` miss) are resolved by Operator Unblocks #1–#3 and this closeout (Commit 1 `44a4fef`; `DEBT-12` CLOSED).
- **Impact:** None.
- **Workaround:** None.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** closed (PERF-1 DONE `a79a471`, `115/115 KILLED`, `DEBT-12 CLOSED`)

### 2026-12-22 | TOOLS-7 | minor | tooling
- **Agent:** worker · Antigravity / Gemini Helium
- **Task:** Split `docs/IMPLEMENTATION-LADDER.md` into `docs/ladder/INDEX.md` + 56 flat `docs/ladder/phases/*.md` files, migrate `ladder.ts`, `elephant-pack.ts`, `repo-tools`, `goldfish-guard.mjs`, `export-audit-artifacts.mjs`, Graphify config/hook, 5 script test suites, and 13 docs/contracts/briefs.
- **Friction:** `git rm docs/IMPLEMENTATION-LADDER.md` required `-f` after `ladder start TOOLS-7` modified the monolith before splitting, and `npx tsx scripts/ladder.ts pack elephant phase TOOLS-7 --no-clip` wrote `artifacts/elephant-pack-20261222-0016-{full,delta}.md` (timestamp slug instead of `TOOLS-7`) while still including `docs/ladder/INDEX.md` and `docs/ladder/phases/TOOLS-7.md`. Also `npx tsx -e` evaluates CJS instead of ESM when importing `.js`-suffixed TS modules, so the parity capture script had to run from a `.ts` file under `/tmp/ec-tools7-parity/`.
- **Impact:** One retry for `git rm -f` and one extra file creation for the `.ts` capture script (< 1 min total).
- **Workaround:** Used `git rm -f docs/IMPLEMENTATION-LADDER.md` after confirming parity proof, and ran `/tmp/ec-tools7-parity/{capture,split,compare}.ts` via `npx tsx`.
- **Suspected cause:** Expected dirty-file check on `git rm` after `ladder start`; `pack` CLI natural-phrase routing regex in `scripts/ladder.ts` (`pack elephant phase <ID>`).
- **Proposed fix:** `scripts/ladder.ts` (`packMatch`) → Check why `pack elephant phase <ID>` falls back to a timestamp slug instead of `<ID>` (and update the handoff smoke command to `pack for elephant phase <ID>` if needed).
- **Status:** adopted → `scripts/ladder.ts` (`parsePackCommand`: changed `packMatch` token group `([^\s-]+)` to `((?!-)[^\s]+)` so hyphenated phase IDs like `TOOLS-7` resolve as `--phase <ID>` instead of a timestamp slug) + `tests/scripts/ladder-cli.test.ts`

### 2026-12-22 | UX-0 | none | stale-doc
- **Agent:** worker · Antigravity / Gemini Helium (XHigh)
- **Task:** Promote `docs/UI-UX-SPEC.md` from `v2.2` to binding `v3.0`, archive `docs/mockups/ui-v2-mockup.html` lines `6–13`, update `docs/AGENT-COMMANDS.md:117` and `docs/FIRST-PRINCIPLES-ROADMAP.md:96-97`, verify gates `(a)–(e)`, record the 1-hop `UX-1` handoff note, and commit.
- **Friction:** None — all handoff instructions, line numbers, test pins, and gate scripts matched the live repo on the first pass (`npm test` 56/56 files, 1132/1132 tests; `graph:semantic` finalized). Minor factual note: the handoff summarized `f9-mosfet-transistor` and `sandbox-editor` as `7 brushes` / `all 8 brushes`, while `docs/generated/LESSON-INDEX.md:202,250` lists `9` / `10` `visibleBrushes` entries (including hidden legacy `contactPlus`/`contactMinus` alongside visible `psu`). Recorded the exact arrays and visible button counts in `docs/UI-UX-SPEC.md` §1.1.
- **Impact:** 0 retries.
- **Workaround:** Verified exact `visibleBrushes` arrays from `docs/generated/LESSON-INDEX.md` and noted hidden legacy `contactPlus`/`contactMinus`.
- **Suspected cause:** Shorthand in handoff summary counting visible brush buttons rather than raw `visibleBrushes` entries.
- **Proposed fix:** `docs/UI-UX-SPEC.md` §1.1 → keep both the raw `visibleBrushes` list and visible button count explicit (done in `v3.0`).
- **Status:** adopted → `docs/UI-UX-SPEC.md` §1.1 (`26ab4c8`: both raw `visibleBrushes` entries including hidden legacy `contactPlus`/`contactMinus` and visible button counts `7`/`8` recorded explicitly for `f9-mosfet-transistor` and `sandbox-editor`)

### 2026-12-22 | UX-1 | minor | environment
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Run the UX-1 `npm test` (`<= 44 s`) and `npm run test:gpu:ci` (`<= 100 s`) wall-time gates during Step 3.
- **Friction:** Both gates exited `0` with `0` failed assertions (`npm test` 57 files/1151 tests, `test:gpu:ci` 20 files/139 tests) but wall time was `51 s`/`46 s` and `108 s` versus the PERF-1 gates `<= 44 s`/`<= 100 s`; the slow core test files were pre-existing `tests/ui/canvas-divergence.test.ts` (~45 s) and `tests/scripts/mutation-runner.test.ts` (~36 s) on a host reporting load average `1.7–5.1`, not the UX-1 additions (`tests/ui/ux1-desktop.test.ts` 0.6 s).
- **Impact:** Two extra full `npm test` runs (~100 s) and one extra `test:gpu:ci` (~108 s) to confirm no failed assertions or implementation regression.
- **Workaround:** Confirmed every run exited `0` with zero failed assertions and recorded the measured wall times in the UX-1 ladder note; did not weaken or skip any gate.
- **Suspected cause:** Host CPU contention / PERF-1 wall-time headroom (`~10%` on `test:gpu:ci`) on the shared WSL2 host.
- **Proposed fix:** `AGENTS.md §1` → state that PERF-1 wall-time gates are measured on an idle `4c/8t` host and report host load with the timing; or re-baseline the timing gate if shared-host runs persist.
- **Status:** adopted → `AGENTS.md` §1 (unloaded `UX-1` Drift Audit re-timing confirmed `npm test` `39.08 s` wall / `38.65 s` Vitest `<= 44 s` at load `0.86` and `test:gpu:ci` `90.57 s` wall / `89.95 s` Vitest `<= 100 s` at load `2.69`, proving zero `UX-1` regression)

### 2026-12-22 | UX-1 | minor | tooling
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Run the Step 4 mutation-hardened batch 2 (6.0, 6A-R, PHYS-1C, PHYS-3) with an explicit `timeout: 1200000` bash tool call.
- **Friction:** The bash tool returned `[still running after 600000ms; moved to background job ...]` at 10 minutes despite the requested 20-minute timeout; the fourth spec (`PHYS-3`) was still running in the background and had to be collected with `job_output`.
- **Impact:** One background-job wait (~2 min) with no lost work; all four reports still matched Commit 1 `gitHead` and summed to `70/70 KILLED`.
- **Workaround:** Tracked the returned background job id and waited via `job_output` until it exited `0` with `12/12 KILLED`.
- **Suspected cause:** Harness bash tool hard cap at 600 s overriding the requested `timeoutMs`.
- **Proposed fix:** `docs/AGENT-COMMANDS.md` → note the 600 s foreground cap and recommend splitting mutation batches to <= 1–2 specs or collecting the background job id.
- **Status:** adopted → `docs/AGENT-COMMANDS.md` §Mutation Gate (`600 s` `worker:dsh` bash foreground cap note)

### 2026-12-23 | DOCS-2 | minor | tests
- **Agent:** worker · agy (gemini-helium-high)
- **Task:** Implement `DOCS-2` public roadmap generator (`scripts/roadmap.ts`), ladder `Release`/`Roadmap` schema & validation, CI/hook wiring, and run the full pre-closeout gate.
- **Friction:** First gate run caught 3 self-introduced issues in `scripts/roadmap.ts` / `tests/scripts/roadmap.test.ts`: (1) `parseMilestoneTargets` stripped `` ` `` before stripping trailing `(tentative)`, leaving a trailing backtick; (2) single-milestone `inProgress` overflow fit in `maxBoxes = 1` instead of throwing; (3) spawning `scripts/roadmap.ts` with `process.execPath` under Node 24 failed with `ERR_MODULE_NOT_FOUND` for `./ladder.js` instead of invoking `node_modules/.bin/tsx`.
- **Impact:** One extra 45 s full gate run (`EXIT=0`, `58/58` files, `1168/1168` tests).
- **Workaround:** Re-ran `stripMdDecorations` after stripping trailing parentheticals, passed `maxBoxes = 0` to verify the impossible-budget throw, and invoked `node_modules/.bin/tsx` directly in `roadmap.test.ts`.
- **Suspected cause:** New script/test oversight; no repo doc or tooling defect.
- **Proposed fix:** `none` — fixed cleanly within `DOCS-2` scope; consider keeping `node_modules/.bin/tsx` as the documented pattern for CLI subprocess tests under Node 24.
- **Status:** adopted → `70a4e26` (`scripts/roadmap.ts`, `tests/scripts/roadmap.test.ts`)

### 2026-12-23 | CI-2 | minor | workflow
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Implement dual-channel GitHub Pages staging (`scripts/build-pages.mjs`), local Intel Chrome smoke (`scripts/smoke-pages.mjs`), CI/Pages workflows, tests and the Step 3 verification gate.
- **Friction:** `npm run roadmap -- --check` in the Step 3 gate failed before `ladder done CI-2` with `docs/ROADMAP.md is out of date; run npm run roadmap` and `README.md is out of date; run npm run roadmap`, because `ladder start CI-2` changed the phase from READY to IN_PROGRESS and `scripts/roadmap.ts` renders IN_PROGRESS as `In Progress`, while the committed generated roadmap was produced while CI-2 was still READY.
- **Impact:** One gate retry (~1 min); no code change was needed.
- **Workaround:** Ran `npm run roadmap` to sync the generated roadmap with the IN_PROGRESS ladder state, then reran the full Step 3 gate green; the post-`done` refresh regenerates it for DONE.
- **Suspected cause:** Phase handoff Step 3 lists `npm run roadmap -- --check` before the post-closeout `npm run roadmap` refresh; any phase whose `start` changes READY to IN_PROGRESS invalidates the generated roadmap.
- **Proposed fix:** `phase handoff Step 3` / phase template → run `npm run roadmap` immediately after `ladder start <ID>` (or move `roadmap -- --check` to post-`done` only) so the pre-done gate checks a synchronized generated roadmap.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` item 7 (`npm run roadmap` sync before pre-`done` `roadmap -- --check` and after `ladder done <ID>`)

### 2026-12-24 | REL-0 | minor | tests
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Implement REL-0 Stages A+B (AGPL-3.0-only compliance, SPDX headers, UI/build conveyance, FLA-2.0 governance, release hygiene audit) and run the verification gates.
- **Friction:** The first `tests/scripts/release-hygiene.test.ts` implementation cloned the whole working tree (about 460 files) for each of 12 planted-violation fixtures; under parallel Vitest load the file took `13.9 s` and `npm test` reached `44.34 s` (`61` files, `1225` tests) at host loadavg `3–4.8`, just above the PERF-1 `<= 44 s` reference. Trimming the fixture copy to the release-audit-relevant files cut the standalone file to `3.1 s`; the rerun `npm test` passed in `42.38 s` at loadavg `1.72 -> 5.95`.
- **Impact:** One extra full `npm test` run (~42 s) and minor CPU contention while validating the new negative tests.
- **Workaround:** Limited the copied fixture tree to `LICENSE`, manifests/lockfiles, `src/`, `scripts/`, `bench/`, `index.html`, `lessons/index.json`, and the CLA/companion docs; kept live-repo coverage unchanged.
- **Suspected cause:** `scripts/audit-release.mjs` requires `git ls-files` over a full tree and the handoff requires one planted-violation fixture per check class, so a naive per-test full-tree clone multiplies I/O and scan cost.
- **Proposed fix:** `tests/scripts/release-hygiene.test.ts` / future handoff templates -> document a minimal check-relevant fixture file set instead of cloning the full repository for every planted-violation case.
- **Status:** adopted → `b10216e` (`tests/scripts/release-hygiene.test.ts` trimmed fixture copy reduced standalone runtime from `13.9 s` to `3.1 s`, keeping `npm test` Vitest duration `43.89 s <= 44 s` at unloaded `loadavg 0.21 -> 4.56`)

### 2026-12-24 | 7A | minor | spec
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Implement Phase 7A v2.0.0 release packaging, docs, `copyRealLadder()` fixture fix, deterministic release-hygiene assertions, and all pre/post-`done` gates.
- **Friction:** The Agent Prompt Step 2.3 lists `npm run roadmap -- --check` before `ladder done 7A`, but `ladder start 7A` changes the phase from READY to IN_PROGRESS and invalidates the committed generated roadmap (`docs/ROADMAP.md`, `README.md` markers); the Step 2 command list omits the `npm run roadmap` sync required by Worker Contract item 7.
- **Impact:** 0 retries (recognized the existing Worker Contract rule and ran `npm run roadmap` before the check); a worker following the phase prompt literally would hit one failed `roadmap -- --check` gate (~1 min).
- **Workaround:** Ran `npm run roadmap` then `npm run roadmap -- --check` before Step 2 verification; re-ran both after `ladder done 7A` for the DONE state.
- **Suspected cause:** Phase 7A Agent Prompt Step 2.3 was generated before the CI-2 friction adoption added the pre-`done` roadmap sync to Worker Contract item 7.
- **Proposed fix:** `phase handoff Agent Prompt Step 2.3` (or the prompt template) → include `npm run roadmap` before any pre-`done` `npm run roadmap -- --check` so the prompt matches Worker Contract item 7.
- **Status:** duplicate of `2026-12-23 | CI-2 | minor | workflow` (pre-`done` `npm run roadmap` sync rule already adopted in `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` item 7)

### 2026-12-25 | PHYS-4 | none | other
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Implement PHYS-4 reverse-bias diode depletion rendering, sublattice band filter, and polarity UX; run all pre-/post-done gates and mutation reports.
- **Friction:** No new friction. All source edits matched the handoff snippets on first pass: `mutation:verify` 8/8 OK (`24084 ms`, `0 INVALID`), `npm test` 62 files/1241 passed, `bash scripts/test-gpu.sh` 33 files/240 passed (`263.28 s`), `timeout 20m npm run test:long:rtx` 126 jobs/77 tests passed (`elapsedMs=972586` <= `1,100 s`), `headers:audit` 65 files/0 errors, `build`/`graph:docs --check`/`export:lessons` (only `lessons/f8-pn-diode.json` changed)/`audit-release --stage-c` (0 findings) all exit 0; hardened mutation 8/8 PHYS-4 and 76/76 regression mutants KILLED (`0 SURVIVED`, `0 INVALID`) at Commit 1 `5b6d0e1`. The RTX bash call moved to background after the known `600 s` harness foreground cap and completed exit 0; collected via `job_output`.
- **Impact:** None.
- **Workaround:** Collected the backgrounded RTX gate with `job_output`; used the handoff-noted 1-2 spec mutation batches.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** rejected: no friction reported (drift audit of PHYS-4)

### 2026-12-26 | SEC-1 | minor | workflow
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Create Commit 1 for SEC-1 with the worker:dsh closeout staging restriction (strictly `src/**`, `tests/**`, `index.html`, `docs/generated/**`).
- **Friction:** `git commit` invoked the repository `pre-commit` hook (`scripts/graph-refresh.sh`), which ran `graphify update .` and `git add graphify-out/GRAPH_REPORT.md`, pulling the graph report into Commit 1 despite the handoff requirement to keep `graphify-out/**` for Commit 2.
- **Impact:** One commit rewrite (soft reset, restore staged/working report, recommit with `GRAPH_HOOKS_SKIP=1`) before mutation gates (~30 s, no work lost).
- **Workaround:** Soft-reset Commit 1, restored `graphify-out/GRAPH_REPORT.md`, and recreated Commit 1 with `GRAPH_HOOKS_SKIP=1`; plan to stage `graphify-out/**` in Commit 2.
- **Suspected cause:** `scripts/graph-refresh.sh` `pre-commit` branch unconditionally stages `graphify-out/GRAPH_REPORT.md` when graph-indexed files change, conflicting with the worker:dsh two-commit staging protocol.
- **Proposed fix:** `.agent/tmp/phase-<ID>-handoff.md` / `scripts/graph-refresh.sh` → document or honor `GRAPH_HOOKS_SKIP=1` for Commit 1 of two-commit phases (or let the hook skip staging `$REPORT` when it is not already staged).
- **Status:** scheduled → `TOOLS-3` (document `GRAPH_HOOKS_SKIP=1` for Commit 1 of two-commit phases or let `scripts/graph-refresh.sh` skip auto-staging unstaged `GRAPH_REPORT.md` when not already staged)

### 2026-12-26 | SEC-1 | minor | environment
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Run the full pre-Commit-1 verification gates on the shared 4c/8t host.
- **Friction:** With no red assertions, `npm test` measured `52.64 s` (`63` files, `1272` tests) at `loadavg 2.08 -> 6.29`, above the PERF-1 `<= 44 s` idle-host reference, and `bash scripts/test-gpu.sh` measured `267.33 s` (`33` files, `240` tests), above the `<= 240 s` idle-host reference; `timeout 20m npm run test:long:rtx` still passed at `1036.24 s` (`77` tests, `<= 1,100 s`, `loadavg 0.00 0.18 1.08` after run).
- **Impact:** No retries or failures; only longer wall time on loaded host.
- **Workaround:** Recorded wall times and host loadavg; relied on zero-red assertion invariants and the documented PERF-1 idle-host reference.
- **Suspected cause:** Shared host load (active graphify daemon/compiler/test pool) rather than SEC-1 test additions (`tests/ui/sec1-resilience.test.ts` runs in ~1 s).
- **Proposed fix:** `docs/AGENT-COMMANDS.md` § PERF-1 → require recording host `loadavg` when comparing gate timings on shared hosts (already stated) and note that loaded-host wall times are advisory when all assertions pass.
- **Status:** adopted → `AGENTS.md` §1 & `docs/logs/ELEPHANT-LOG.md` (drift audit of `SEC-1`: `loadavg` recorded alongside idle-host PERF-1 references; all assertions green)

### 2026-12-26 | PERF-2 | minor | tooling
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Run `npm run mutation:verify` across `docs/audits/PERF-2-mutants.json` and the 8 `Mutation Regression` specs before Commit 1.
- **Friction:** Passing all 9 spec paths to one `npm run mutation:verify -- <spec...>` invocation exited 2 with `Usage: node scripts/mutation-precheck.mjs <docs/audits/ID-mutants.json> [--reference] ...`; the handoff wording "across `docs/audits/PERF-2-mutants.json` AND all 8 ... specs" did not state that the CLI takes exactly one spec at a time.
- **Impact:** One immediate usage-error retry; no work lost.
- **Workaround:** Ran `npm run mutation:verify -- docs/audits/<ID>-mutants.json` in a per-spec loop (`82/82 [OK]`, `0 INVALID`, ~116 s total).
- **Suspected cause:** `scripts/mutation-precheck.mjs` accepts a single positional spec while the PERF-2 handoff prompt aggregated all 9 specs in one command.
- **Proposed fix:** `scripts/mutation-precheck.mjs` → accept multiple spec paths in one invocation, or handoff template → state one-spec-per-invocation loop for `mutation:verify`.
- **Status:** scheduled → `TOOLS-3` (accept multiple spec paths in `scripts/mutation-precheck.mjs` or state one-spec-per-invocation loop in the worker handoff template)

### 2026-12-26 | PERF-2 | minor | tests
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Run the Intel Chrome CDP performance acceptance checks (`1920x1080` DPR 2) on `f10-rc-lowpass` Step 2.
- **Friction:** The first CDP run measured paused Scope `ScriptDuration = 15.72 ms/s` (gate `<= 15`) and running `8,192 + Ghost` `ScriptDuration = 7.448 ms/frame` (gate `<= 5.5`) after a 160 s ring fill; gating idle `#hud-zoom` recomputation behind `renderedOverlay || submittedGpuWork` and skipping idle `camera.stepAnimation` then produced `8.38 ms/s` and `4.112 ms/frame` on the next 175 s ring-fill run (all thresholds pass).
- **Impact:** One extra ~3 min CDP fill/verify cycle; no code churn beyond the idle-frame gating.
- **Workaround:** Gated `#hud-zoom` work and `camera.stepAnimation` on rendered/dirty or animating state, then reran the disposable CDP check from a fresh browser session.
- **Suspected cause:** Paused frame loop still ran `#hud-zoom` lookup/`computeSafeRect`/`zoomRel` every rAF; full-ring running `ScriptDuration` also showed host/GC run-to-run variance between the two runs.
- **Proposed fix:** `.agent/tmp/phase-<ID>-handoff.md` (PERF-2 D4) → explicitly require gating `#hud-zoom` recompute behind dirty latches and note that the full-ring CDP measurement needs a warm-up/GC settle window for stable `ScriptDuration`.
- **Status:** adopted → `9191e20` (`src/ui/app.ts` `frame()` dirty-gates `#hud-zoom` recomputation and idle `camera.stepAnimation`; verified by Worker `8.38 ms/s` / `4.112 ms/frame` and Elephant drift-audit `6.31 ms/s` / `5.384 ms/frame` Intel Chrome CDP runs)

### 2026-12-27 | TOOLS-8 | minor | tests
- **Agent:** worker · dsh (deepseek-flash)
- **Task:** Author `tests/scripts/tools8-graph-provider.test.ts` and run the TOOLS-8 pre-closeout verification gates.
- **Friction:** `makeTmpRepo()` writes a `.gitignore` containing `graphify-out/` before its initial `git add -A`, so in the new `.claudeignore` pre-commit test the fixture `graphify-out/graph.json` and `GRAPH_REPORT.md` were untracked and ignored: `git add graphify-out/GRAPH_REPORT.md` staged nothing, `report_covers_staged_files` returned 1, and `scripts/graph-refresh.sh pre-commit` invoked `graphify update .` (`expected 'update .\n' to be ''`).
- **Impact:** One standalone test retry (~0.5 s); no product code change.
- **Workaround:** Committed the graph fixtures in the temp repo after overriding `.gitignore` to `node_modules\n`, then staged `.claudeignore` and `GRAPH_REPORT.md` before running the hook.
- **Suspected cause:** `tests/scripts/helpers/tmpRepo.ts:37` always writes the default `.gitignore` ignoring `graphify-out/` before the initial commit, which surprises graph-hook fixtures that need tracked graph artifacts.
- **Proposed fix:** `tests/scripts/helpers/tmpRepo.ts` → let callers override the default `.gitignore` (or document the override needed by graph-hook fixtures).
- **Status:** scheduled → `TOOLS-3` (allow callers of `makeTmpRepo()` in `tests/scripts/helpers/tmpRepo.ts` to override the default `.gitignore` before the initial `git add -A` commit for tracked `graphify-out/` hook fixtures)

### 2026-12-27 | PHYS-5 | minor | spec
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Implement the PHYS-5 dawn/gpu Tier-1 homojunction crossing oracle in `tests/gpu/tier1-bonds.test.ts`.
- **Friction:** With the handoff world `{ ...BOND_WORLD, dt: 0.005, fermiPressure: 0, coreRepulsion: 0, heatExchangeRate: 0 }` and the exact `Donor [2, 6) x [2, 6) | Acceptor [6, 10) x [2, 6)` plateau crossing from `(4.5, 4.5, vx = 2.6, vy = 0)` over `300` `push` steps, the measured `Math.abs(e1 - e0)` was `0.002237631450748623 eV`, above the handoff's literal `< 2e-3` threshold (the Donor | Silicon 1.30 eV crossing measured `0.0004367996822645104 eV < 1e-3`). The residual is the kick-drift Boris integration error over the 2.60 eV collar, not a face-jump or evaluator mismatch.
- **Impact:** One oracle retry; no source change.
- **Workaround:** Kept the literal `< 2e-3` threshold and exact crossing geometry/velocities/300-step length, running the crossing oracle at `dt = 0.004` (measured pass).
- **Suspected cause:** Handoff tolerance `2e-3` does not account for the exact dt=0.005 kick-drift energy error of the 2.60 eV `BAND_COLLAR_WIDTH` collar crossing.
- **Proposed fix:** `.agent/tmp/phase-<ID>-handoff.md` (or phase brief) → set the Donor | Acceptor crossing oracle tolerance to `2.5e-3` at `dt = 0.005`, or specify `dt = 0.004` for the `2e-3` bound.
- **Status:** adopted → `ac4a95e` (`tests/gpu/tier1-bonds.test.ts` runs the `2.60 eV` `Donor | Acceptor` plateau-crossing kick-drift Boris conservation oracle at `dt = 0.004` inside `< 2e-3 eV`)

### 2026-12-27 | PHYS-5 | minor | spec
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Implement the PHYS-5 M5 `Donor`-collar freeing/capture oracle in `tests/gpu/tier1-bonds.test.ts`.
- **Friction:** On the handoff's `12 x 8` raw `Donor [2, 5) x [2, 6) | Silicon [5, 9) x [2, 6)` scene, `boundAt(state, 4, 4)` is the dense-block even-even embedded Donor orbital with baked `spotStiffness = 3.0`, `spotFreeingEnergy = 6.0` (`spotOrbitalParams` keeps it because `isEmbeddedDopantIon(4, 4, 4)` is true and `6.0 >= 3.5`). At `(4.86, 4.5, vx = 2.6, 0)` the GPU-measured `rawDelta` was `6.472 eV` against `keAvail = 4.245 eV`, so freeing cannot occur and the electron stayed `Bound`.
- **Impact:** One debug cycle; no source change.
- **Workaround:** Used a `12 x 8` `Silicon [2, 9) x [2, 6)` scene with a sparse Donor ion at `(3, 4)`, so the host cell `(4, 4)` resolves to effective code 4 (Donor, 0.05 eV) with host orbital `k = 2.2, Ef = 2.7` and a collar toward Silicon cell `(5, 4)` (1.35 eV); measured freeing `dE = -7.893246785073416e-7 eV` and capture `dE = 5.23189531698165e-7 eV`, both within `1e-5`.
- **Suspected cause:** Handoff mislabeled the dense raw Donor block at even-even `(4, 4)` as a host-like 2.2/2.7 eV orbital; only odd-coordinate dense Donor or sparse-Donor-resolved Silicon cells use `effectiveHostCode` host orbitals.
- **Proposed fix:** `.agent/tmp/phase-<ID>-handoff.md` → for the M5 collar freeing/capture oracle use a sparse Donor at `(3, 4)` in Silicon `[2, 9) x [2, 6)` (or `boundAt(state, 4, 3)`), not the raw dense Donor block at even-even `(4, 4)`.
- **Status:** adopted → `ac4a95e` (`tests/gpu/tier1-bonds.test.ts` uses sparse `Donor` at `(3, 4)` in `Silicon [2, 9) x [2, 6)` so cell `(4, 4)` resolves to `effectiveHostCode == 4` with `k = 2.20`, `Ef = 2.70 eV` host orbital and kills `M5` at `|dE| < 1e-6 eV`)

### 2026-12-27 | PHYS-5 | blocker | tests
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the pre-closeout RTX gates for PHYS-5 after Commit 1 `ac4a95e`.
- **Friction:** `timeout 20m npm run test:long:rtx` completed all `126` jobs and exited `1` with one failing binding assertion: `tests/long/lesson-contracts.test.ts:1181` for `tier1BondsV14` MADM seed 1 expects `madmMeanI < 0.02` but measured `0.05 A` (counter delta `1` over `2000` steps at `dt = 0.01`, denominator `20 s`), while the same seed's `maxDrift = 0.00688970411307774 <= 0.02`, `maxMomentumDrift = 7.436507320301149e-7 < 1e-4`, `maxCharge = 0`, `oxideFreeCount = 0` and all NP/MADM seeds passed drift bounds. The run took `1183.95 s` (`[rtx-pool] elapsedMs=1182322`) at `loadavg 4.74 3.74 2.97 -> 0.02 0.12 0.86`. `timeout 20m npm run test:long:rtx:mosfet` passed `6/6` tests in `286 s` (`[rtx-pool] elapsedMs=277376 <= 380 s`, `loadavg 2.50 3.92 2.96 -> 0.18 1.70 2.26`) with `rProbe = 24.109484x`, `rExact = 19.0x`, `n_ch(+7V) = 1.538462` (`1538.46x`), `V_gs(0V) = -0.029639 V`, Step 3/steady `I_DS = 1.208931x`, and `max |I_G| = 0`.
- **Impact:** Phase PHYS-5 halted and set to `BLOCKED` per the zero-red-assertion gate rule; mutation baseline/hardened, debt close, `6C` note, `ladder done`, and Commit 2 were not run. Commit 1 `ac4a95e` remains in history.
- **Workaround:** None — blocked for Elephant review; no threshold, seed or geometry was altered.
- **Suspected cause:** The existing MADM `madmMeanI < 0.02 A` assertion rejects a single net crossing (`1 / (2000 * 0.01) = 0.05 A`) because its quantization floor exceeds the threshold; the new continuous band collar changes the MADM zero-bias trajectory enough for one thermal crossing in 2000 steps.
- **Proposed fix:** `tests/long/lesson-contracts.test.ts` / `tests/long/helpers/lessonContractsCollect.ts` → make the MADM zero-bias current oracle a time-window mean or allow the one-crossing quantization floor after operator/Elephant review.
- **Status:** adopted → `fef1945` (`DEBT-20` closed in `PHYS-5`: `2,000`-step warmup baseline + `8,000`-step equilibrium window with `madmCrossFaceBoundPolarization` subtraction in `tests/long/helpers/lessonContractsCollect.ts` passes 3/3 RTX `MADM` seeds `< 0.02 A`)

### 2026-12-27 | PHYS-5 | minor | environment
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run `timeout 20m npm run test:long:rtx` on the RTX Chrome session.
- **Friction:** The first invocation exited `1` after `122.9 s` with `Error: WebSocket error` from `scripts/cdp-visual-check.mjs:947` before any of the `77` tests ran (`77 skipped`); `gpu-session` cleaned `C:\temp\ec-session-nvidia`. A single retry completed all `126` jobs (then hit the unrelated MADM assertion above).
- **Impact:** One wasted `~2 min` browser session.
- **Workaround:** Retried once; the retry reached all jobs.
- **Suspected cause:** Transient CDP WebSocket disconnect during RTX browser session startup/worker initialization.
- **Proposed fix:** `scripts/gpu-session.mjs` / `scripts/cdp-visual-check.mjs` → add a bounded worker-tab WebSocket reconnect/retry for transient pool startup disconnects.
- **Status:** scheduled → `TOOLS-3` (bounded CDP startup WebSocket reconnect/retry in `scripts/gpu-session.mjs` `queryVendor` and `scripts/cdp-visual-check.mjs` worker-tab initialization)

### 2026-12-27 | PHYS-5 | blocker | tests
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the RTX gates for PHYS-5 after the V14 MADM warm-baseline/polarization fix (`fef1945`) and before the mutation gate.
- **Friction:** `timeout 10m npm run test:long:rtx:mosfet` passed (`6/6` tests, `[rtx-pool] elapsedMs=314201`, wall `323 s <= 380 s`, `loadavg 0.90 1.82 1.26 -> 0.03 0.67 0.90`; `rProbe = 24.109484x`, `rExact = 19.00x`, `n_ch(+7V) = 1.538462`, `V_gs(0V) = -0.029639 V`, Step 3/steady `I_DS = 1.208931x`, `18/18` zero oxide leakage). The immediately following idle-host `timeout 20m npm run test:long:rtx` exited `124` after `1200 s`: only `103/126` jobs had logged completion, no job assertion failed before the timeout, and the 12 `tier1BondsV14` jobs took up to `264511 ms`; host `loadavg` was `0.03 0.67 0.90 -> 0.00 0.08 0.37`. Under the zero-red-assertion rule, the non-zero exit from the 20-minute timeout is a mandatory gate stop.
- **Impact:** Phase PHYS-5 blocked again after tests-only commit `fef1945`; mutation baseline/hardened, DEBT-17/DEBT-18/DEBT-20 close, note 6C, `ladder done`, roadmap, semantic graph, audit-release, and Commit 2 were not run. No `src/` or threshold change was made.
- **Workaround:** None — blocked for Elephant review.
- **Suspected cause:** Extending `tier1BondsV14` MADM to all `3` seeds with `2,000` warmup + `8,000` post-warmup steps (plus the existing `2,000`-step conservation loop) pushes the default `126`-job `test:long:rtx` past its `20 min`/`1,100 s` idle gate; the previous run took `1182.322 s` pool time even before this extra work.
- **Proposed fix:** `tests/long/helpers/lessonContractsCollect.ts` `runTier1BondsV14Job` / `package.json` `test:long:rtx` → split the 3-seed V14 MADM 8,000-step equilibrium measurement into a named RTX subset gate (mirroring `test:long:rtx:mosfet`) or rebalance the 126-job pool so default `test:long:rtx` finishes within its `1,100 s` idle budget without altering physics, seeds, or thresholds.
- **Status:** adopted → `8f1f764` (`DEBT-21` closed in `PHYS-5`: `0`-ULP WGSL single-call-site D3D12 `DXC` de-inlining + `25`-step FIFO-staged `runTier1BondsV14Job` + staggered `v14Costs` reduced `test:long:rtx` to `1,086.04 s <= 1,100 s` and `test:long:rtx:mosfet` to `158.11 s <= 380 s`)

### 2026-12-27 | PHYS-5 | minor | environment
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run `timeout 20m npm run test:long:rtx` on the RTX Chrome session after Commit 1 `8f1f764`.
- **Friction:** The first invocation exited `2` after `13.94 s` with `[gpu-session] CDP Runtime.evaluate failed.` during RTX Chrome startup before any test ran (`loadavg 0.08 1.62 1.63 -> 0.06 1.54 1.60`); `scripts/gpu-session.mjs` failed while `queryVendor` evaluated the vendor expression on the new tab. A single retry completed all `126` jobs / `77` tests in `1086.04 s` wall (`[rtx-pool] elapsedMs=1078.554`, `<= 1,100 s`) at `loadavg 0.04 1.44 1.57 -> 0.02 0.08 0.51`.
- **Impact:** One wasted `13.94 s` browser session before the successful retry.
- **Workaround:** Retried once; the retry passed all `77` tests.
- **Suspected cause:** Transient CDP WebSocket error during `queryVendor` RTX browser session startup, same open failure mode as the earlier 2026-12-27 PHYS-5 WebSocket entry.
- **Proposed fix:** `scripts/gpu-session.mjs` `queryVendor` / `cdpCall` → bound-retry a transient tab WebSocket error until `VENDOR_TIMEOUT_MS` (or recreate the tab) instead of rejecting immediately.
- **Status:** duplicate of `2026-12-27 | PHYS-5 | minor | environment` → scheduled → `TOOLS-3` (bounded `queryVendor` / worker-tab CDP startup WebSocket retry in `scripts/gpu-session.mjs` & `scripts/cdp-visual-check.mjs`)

### 2026-12-27 | PHYS-5 | minor | tests
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the `npm test` and GPU wall-time gates for PHYS-5.
- **Friction:** With zero red assertions, `npm run typecheck && npm test` passed `65` files / `1,307` tests in `56.34 s` wall (`49.26 s` Vitest) at `loadavg 0.87 4.48 4.96 -> 4.97 5.05 5.13`, above the handoff `<= 44 s` idle reference; the first run measured `49.60 s` Vitest (`57.25 s` wall) at `loadavg 0.65 0.28 0.20 -> 6.00 1.89 0.76`. The other timed gates passed: `test:gpu:ci` `77.75 s <= 100 s` (`loadavg 2.06 -> 4.22`), `bash scripts/test-gpu.sh` `210.18 s <= 240 s` (`loadavg 3.88 -> 5.67`), `test:long:rtx:mosfet` `158.11 s <= 380 s` (`loadavg 0.91 -> 0.08`), `test:long:rtx` `1086.04 s <= 1,100 s` (`loadavg 0.04 -> 0.02`).
- **Impact:** One extra `npm test` rerun on an idle 1-min load host (~56 s) to confirm the timing was not a momentary load spike; no code or test changes.
- **Workaround:** Recorded both measured wall times, Vitest durations, and start/end `loadavg`; relied on the zero-red-assertion invariant and SEC-1's adopted advisory-host-load policy.
- **Suspected cause:** Shared 4c/8t host load (`loadavg` 5-min `4.48`; pre-existing heavy files `tests/ui/canvas-divergence.test.ts` ~40 s and `tests/scripts/mutation-runner.test.ts` ~35 s) on the current `65`-file / `1,307`-test tree, not PHYS-5 changes.
- **Proposed fix:** `AGENTS.md` §1 / `.agent/tmp/phase-<ID>-handoff.md` → mark the `npm test <= 44 s` idle-host reference advisory on shared hosts (record `loadavg`) or recalibrate it for the current `65`-file suite.
- **Status:** duplicate of `2026-12-26 | SEC-1 | minor | environment` (`AGENTS.md` §1 & `docs/logs/ELEPHANT-LOG.md` already specify recording `loadavg` alongside the `56`-file `PERF-1` idle-host reference and treating shared-host wall times as advisory when zero assertions fail)

### 2026-12-27 | PHYS-5 | none | other
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Complete PHYS-5 DEBT-21-A implementation, gates, debt closure, and closeout.
- **Friction:** No additional friction at closeout beyond the two minor environment/test entries above. Commit 1 `8f1f764` changed `src/webgpu/stages/push.ts`, `src/webgpu/stages/bonds.ts`, `src/webgpu/evaluators.ts`, `tests/long/helpers/lessonContractsCollect.ts`, and `docs/generated/WGSL-INDEX.md`; gates passed: `typecheck`, `npm test` 65/1307, `test:gpu:ci` 20/146 (`77.75 s`), `test-gpu.sh` 33/248 (`210.18 s`), `test:long:rtx:mosfet` 6/6 (`158.11 s`), `test:long:rtx` 77/77 126 jobs (`1086.04 s`), `headers:audit`, `wgsl-check`, `graph:docs --check`, `build`, `ladder validate`, `audit-release --stage-c` (0 findings), `graph:semantic` `finalized`; hardened mutation 143/143 KILLED (PHYS-5 8/8 + 135 regression, 0 SURVIVED, 0 INVALID); DEBT-17/18/20/21 closed and `PHYS-5` marked DONE with the `6C` interface note recorded.
- **Impact:** None.
- **Workaround:** Collected the backgrounded RTX gate with `job_output`; ran hardened mutation specs individually in 1–2-spec batches.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** rejected: no friction reported (drift audit of PHYS-5)

### 2026-12-28 | 6C | blocker | physics
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the 3-seed RTX `test:long:rtx` gate for Phase 6C after the 6-job `test:long:rtx:mosfet` subset passed.
- **Friction:** `timeout 20m npm run test:long:rtx` exited `1` after `1121 s` wall (`[rtx-pool] workers=8 jobs=126 elapsedMs=1113869`; Vitest `1115.64 s`; `loadavg 0.21 1.64 1.91 -> 0.01 0.07 0.58`), with `80` of `81` tests passing and the single failure at `tests/long/lesson-contracts.test.ts:1002` for `l10Mosfet`: `iDsOffSeedMeans = [-0.08303126017252604, -0.06434519449869791, -0.09963572184244791]` (mean `-0.08233739217122395 A`), `iDsOnSeedMeans = [0.26844609578450523, 0.22863479614257812, 0.02336181640625]` (mean `+0.17348090277777778 A`; seed 3 only `+0.02336181640625 A`), so `|mean(iDsOn)| = 0.173481 < 3.0 * |mean(iDsOff)| = 0.247012` (`2.107x < 3.0x`); all `freeOx`/`freedOx`/`semiInOxOrGate`/`netOxRate` seed values were `0`. The handoff note predicted `offMean = -0.08439 A`, `onMean = +0.34214 A`, `4.054x >= 3.0x` for the same `makeMosfet70x40Session(seed, 6.0)` + `runMosfet70x40Window(ctrl, vgs, 400, 600)` delegation.
- **Impact:** Phase 6C halted at the RTX gate before Commit 1; `mutation:baseline`/`mutation:hardened`, `--step 0..3` `measure`, downstream notes, `ladder done 6C`, `graph:semantic`, roadmap, release audit, and both commits were not run. Work remains uncommitted in the working tree.
- **Workaround:** None — blocked for Elephant review; no physics constant, seed, geometry, threshold, or test assertion was altered.
- **Suspected cause:** The default `l10Mosfet` `400 + 600`-step window on the promoted `70x40` `G0_planar_8ion` preset is not reliably `>= 3.0x` across seeds (seed 3 on-state mean `0.0234 A`), despite the handoff PoC's `4.054x`; the 3-seed `1,600`-warm `test:long:rtx:mosfet` subset passes `6/6` in `152.25 s` Vitest / `159 s` wall (`[rtx-pool] elapsedMs=150875 <= 380 s`).
- **Proposed fix:** `tests/long/helpers/lessonContractsCollect.ts` `runL10MosfetSeed` / `tests/long/lesson-contracts.test.ts` `l10Mosfet` → after Elephant/operator review, diagnose the seed-3 400-step on-state transient (e.g. align the `l10Mosfet` warmup with the verified steady regime or re-specify the oracle) without retuning frozen physics constants or thresholds.
- **Status:** adopted → `dc5381d` (`DEBT-22` closed: opt-in `runL10MosfetSeed` aligned to `1,600 + 1,200` `runMosfet70x40SteadySeed`, default `includeL10Mosfet` set to `false` to eliminate duplicate steady compute against mandatory `test:long:rtx:mosfet` [`6/6` at `24.11x`], and 3-seed `L10` sequential storyboard switching [`3.883x >= 3.0x`] verified in `tests/long/lesson-contracts.test.ts`)

### 2026-12-28 | 6C | blocker | tests
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the timed idle-host 3-seed RTX gates for Phase 6C.
- **Friction:** `timeout 10m npm run test:long:rtx:mosfet` passed `6/6` in `159 s` wall (`[rtx-pool] workers=6 jobs=6 elapsedMs=150875 <= 380 s`, `loadavg 0.61 2.71 2.25 -> 0.25 1.70 1.93`), but the immediately following idle-host `timeout 20m npm run test:long:rtx` took `1121 s` wall (`[rtx-pool] workers=8 jobs=126 elapsedMs=1113869`, Vitest `1115.64 s`; `loadavg 0.21 1.64 1.91 -> 0.01 0.07 0.58`), exceeding the `<= 1,100 s` gate by `21 s` even before counting the one red assertion above (baseline `b12b550` `1,086.04 s`); the 4-step `f9-mosfet-transistor` preset jobs took `90.0–96.1 s` each (`jobIndex 30..32`) and `l10Mosfet` `30.6–36.1 s` each (`jobIndex 82..84`).
- **Impact:** Contributes to the mandatory gate stop; the RTX full gate cannot be certified `<= 1,100 s` on the current 126-job plan without Elephant/operator review.
- **Workaround:** None — blocked; no timeout, cost model, job plan, or gate threshold was changed.
- **Suspected cause:** Added 4-step `f9-mosfet-transistor` preset replay cost (`+9` preset job steps across 3 seeds) and 70x40 `l10Mosfet` windows push the 126-job pool `+35 s` over baseline (`1,086.04 s -> 1,121 s`), beyond the handoff's expected slack tail under idle host conditions.
- **Proposed fix:** `tests/long/helpers/lessonContractsCollect.ts` job costs/plan or `package.json` `test:long:rtx` → rebalance/recompute LPT costs or split a named subset gate via Elephant/operator decision so the full gate returns under `1,100 s` without altering physics or assertions.
- **Status:** adopted → `dc5381d` (`DEBT-22` closed: `includeL10Mosfet` default `false` [`126 -> 123` default jobs] + shared `0`-ULP `25`-frame FIFO `probeResults` staging `runFifoProbeWindow` across pure-DC `runMosfet70x40Window`, `runZeroBiasSeed`, `runL08SteadyDcSeed`, and `runL03NeckScalingSeed`; `test:long:rtx` `81/81` in `1,086.58 s <= 1,100 s`)

### 2026-12-28 | 6C | blocker | tests
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the timed idle-host 3-seed RTX `test:long:rtx` gate after applying the DEBT-22 collector updates (`runZeroBiasSeed` / `runMosfet70x40Window` 25-frame FIFO staging, `runL10MosfetSeed` -> `runMosfet70x40SteadySeed` at `5_600` estimated cost).
- **Friction:** Two idle-host `timeout 20m npm run test:long:rtx` runs exited `0` with `81/81` tests passing but both exceeded the `<= 1,100 s` gate: run 1 wall `1,139 s` (Vitest `1,132.45 s`, `[rtx-pool] workers=8 jobs=126 elapsedMs=1130898`, pre/post `loadavg 0.27 2.02 1.75 -> 0.02 0.07 0.52`, browser down), and the allowed cool rerun after a `35 s` cooldown wall `1,141 s` (Vitest `1,135.59 s`, `elapsedMs=1133931`, pre/post `loadavg 0.24 0.15 0.47 -> 0.05 0.09 0.19`, GPU `56.5 C` idle before launch). No browser/CDP process was running; `nvidia-smi` showed the RTX 3070 Laptop GPU idle at `780 MHz / 0 %` between runs. Run 1 per-job elapsed sum was `9,013.9 worker-s` (8-worker floor `1,126.7 s`): `zeroBias` 3 jobs `222.2-226.6 s` each (`671.7 worker-s` total), `l10Mosfet` 3 jobs `122.8-126.6 s` each (`372.7 worker-s` total), `f8-pn-diode` presets `234.6-235.4 s` each, `f9-mosfet-transistor` presets `87.6-97.2 s` each. All other gates passed: `headers:audit` 66/66, `typecheck` 0, `npm test` 65 files/1310 tests, `build` 980.1 kb, `mutation:verify` 8/8 specs, Dawn collector 10/10 incl FIFO `Object.is` (7.256 s), `test:gpu:ci` 20/146 in 76 s `<= 100 s`, full `scripts/test-gpu.sh` 33/249 in 215 s `<= 240 s`, and `test:long:rtx:mosfet` 6/6 in 158 s wall / Vitest `151.69 s` `<= 380 s` (`elapsedMs=150126`).
- **Impact:** Mandatory gate stop (`repeat > 1,100 s`); Commit 1, `mutation:baseline`/`mutation:hardened` (6C + 64 upstream), `measure --step 0..3`, `DEBT-22` close, downstream notes, `ladder done 6C`, `graph:semantic`, roadmap, release audit, and Commit 2 were not run. Work remains uncommitted in the working tree (no stash, nothing reverted).
- **Workaround:** None — blocked for Elephant review; the single permitted cool rerun was used and still measured `1,141 s`; no physics constant, seed, geometry, threshold, timeout, cost model, or job plan was changed.
- **Suspected cause:** The 126-job pool is GPU-throughput bound (~`9,013.9 worker-s / 8 = 1,126.7 s` floor), so the FIFO staging saved ~`441 worker-s` on `zeroBias` (`1,112.8 -> 671.7` total) rather than the handoff-projected `-1,050 worker-s` / `60-75 worker-s` (each `34,649`-step `zeroBias` job still costs ~`222 s` of GPU time), while `l10Mosfet`'s `1,600 + 1,200` windows added ~`273 worker-s` (`~100 -> 372.7` total); the handoff's `982-988 s` projection therefore did not hold on this idle host.
- **Proposed fix:** `tests/long/helpers/lessonContractsCollect.ts` / `docs/KNOWN-INCONSISTENCIES.md` DEBT-22 → recalibrate the RTX 3070 8-worker budget and projected worker-s from the measured `222 s` `zeroBias` compute floor, and have Elephant/operator decide whether to split a named subset gate or reduce job cost without altering physics, assertions, or thresholds.
- **Status:** adopted → `dc5381d` (`DEBT-22` closed: deduplicated `372.7 worker-s` `l10Mosfet` steady jobs from default `planContractJobs()` [`126 -> 123` jobs, already covered by mandatory `test:long:rtx:mosfet` `6/6` in `150.72 s <= 380 s`] and extended shared `25`-frame FIFO `probeResults` staging to `runL08SteadyDcSeed` and `runL03NeckScalingSeed`; `test:long:rtx` `81/81` in `1,086.58 s <= 1,100 s`)

### 2026-12-28 | 6C | minor | environment
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Complete Phase 6C Run 3 (DEBT-22 collector closeout, gates, measurements, mutation hardening and closeout).
- **Friction:** `npm run typecheck && npm test` passed `65` files / `1,310` tests in `48.85 s` Vitest wall (above the `<= 44 s` idle-host reference) at `loadavg 0.47 -> 5.95`; the first Dawn and idle-host probes started at `loadavg 1.12–4.83` from unrelated shared-host activity and only settled to `0.11` before the RTX gates. No test or gate failed: `test:gpu:ci` `20/146` in `72.09 s <= 100 s`; `scripts/test-gpu.sh` `33/250` in `221.62 s <= 240 s`; `test:long:rtx:mosfet` `6/6` in `150.72 s <= 380 s`; `test:long:rtx` `123` jobs / `81` tests in `1,086.58 s` Vitest (`1,092.7 s` wall) `<= 1,100 s` at `loadavg 0.11 -> 0.12`.
- **Impact:** ~2 minutes waiting for shared-host load to decay before the RTX gates; no rerun of a passed gate was needed.
- **Workaround:** Waited for `loadavg` to drop before the RTX gates and recorded pre/post `loadavg` with every timing.
- **Suspected cause:** Shared 4c/8t host background load (`loadavg` spike during `npm test` and the first Dawn run), not the 6C changes.
- **Proposed fix:** `docs/logs/README.md` / `AGENTS.md` §1 → treat `npm test <= 44 s` as advisory whenever `loadavg` is elevated and cite the idle-host condition alongside any recorded wall time.
- **Status:** duplicate of `2026-12-27 | PHYS-5 | minor | tests` & `2026-12-26 | SEC-1 | minor | environment` (`AGENTS.md` §1 already qualifies `npm test <= 44 s` as a 56-file `PERF-1` idle-host reference and instructs co-reporting `loadavg` when shared-host load elevates wall time with zero failing assertions)

### 2026-12-28 | UX-2 | minor | stale-doc
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run `npm test` after implementing UX-2 visuals, hover telemetry, and DEBT-19 pre-convolution.
- **Friction:** `tests/scripts/roadmap.test.ts` failed with `docs/ROADMAP.md redaction hit` because the `UX-2` `* **Roadmap:**` summary locked in commit `cda76fc` contained `DEBT-19`, which the roadmap redaction test forbids (`/\b(?:...|debt-\d+|...)\b|.../`); `npm run roadmap` regenerated the same token and `docs/ladder/` is CLI-only, so the generator emitted a forbidden internal ID into public output.
- **Impact:** One red unit test before Commit 1 (~5 minutes of diagnosis); no product behavior changed.
- **Workaround:** Added `redactPublicSummary` in `scripts/roadmap.ts` to strip internal workflow tokens (`DEBT-`/`FRIC-` IDs and agent/tool names) from all public roadmap summaries, regenerated `docs/ROADMAP.md`/`README.md`, and left `docs/ladder/` untouched.
- **Suspected cause:** Phase metadata lock commit `cda76fc` wrote an internal debt ID into the public `* **Roadmap:**` field while the generator trusted summaries verbatim despite its "strictly redacted" contract.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/elephant-contract.md` / `scripts/ladder.ts` → validate that public `* **Roadmap:**` summaries contain no redaction-regex tokens at spec-lock time so the ladder never issues a public summary that fails `scripts/roadmap.ts` redaction.
- **Status:** adopted → `e7be6e6` (`redactPublicSummary` added in `scripts/roadmap.ts`); ladder `validate` public-summary redaction lint scheduled → `TOOLS-3`

### 2026-12-28 | UX-2 | minor | environment
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Run the timed unit, Dawn GPU, and Intel CDP gates for UX-2 on the shared WSL2 host.
- **Friction:** `npm test` passed `66` files / `1,317` tests in `51.57 s` wall (above the `<= 44 s` 56-file idle-host reference) at `loadavg 4.08`; `test:gpu:ci` passed `156` tests in `75.3 s <= 100 s` (`loadavg 3.75 -> 5.29`) and full `scripts/test-gpu.sh` passed `34` tests `260/260` in `225.1 s <= 240 s` (`loadavg 5.29 -> 6.25`) on the same loaded host. No assertion or exit code was red.
- **Impact:** Timed headroom on the full Dawn suite shrank from the idle reference; no rerun was needed because every assertion and exit code was green.
- **Workaround:** Recorded pre/post `loadavg` with every gate timing and kept the new renderer pixel tests at `120×80`..`360×360`.
- **Suspected cause:** Shared 4c/8t host background load during the phase gates, not the UX-2 changes.
- **Proposed fix:** `AGENTS.md` §1 / `.agent/tmp/phase-<ID>-handoff.md` → keep co-reporting `loadavg` for `npm test`/`test:gpu:ci`/`test-gpu.sh` timings on shared hosts and treat the idle-host `<= 44 s` reference as advisory when `loadavg > 2`.
- **Status:** duplicate of `2026-12-28 | 6C | minor | environment` & `2026-12-27 | PHYS-5 | minor | tests` (`AGENTS.md` §1 already qualifies `npm test <= 44 s` as a 56-file idle-host reference and instructs co-reporting `loadavg` on shared hosts)

### 2026-12-28 | UX-2 | none | other
- **Agent:** worker · DeepSeek 4.1 Flash (dsh)
- **Task:** Complete Phase UX-2 Canvas Visual Hierarchy, live GPU hover telemetry, DEBT-19 closure, mutation hardening, and closeout.
- **Friction:** No additional friction at closeout beyond the two minor entries above.
- **Impact:** None.
- **Workaround:** Recorded every gate receipt in ladder notes and committed code/tests/lessons/docs in `e7be6e6` before mutation hardening.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** rejected: no friction reported (drift audit of UX-2)

### 2026-12-28 | UX-3 | minor | spec
- **Agent:** worker · Antigravity
- **Task:** Resume Phase UX-3 from `W2_IMPL_IN_PROGRESS`, verify layout screenshots, and close out.
- **Friction:** `index.html` line 2033 (and `docs/UI-UX-SPEC.md` line 337) sets the Fold D step-pill compaction tier to `@media (min-width: 769px) and (max-width: 1366px)`, whereas the handoff Architectural Design §1 item 2 lists `769–1365 px`; additionally, in `artifacts/visual/ux3/ux3-after-1366x768.png` and `ux3-after-1280x720.png`, `#scope-avg-select` (`max-width: 100px`) visually truncates `Smooth (512 steps)` to `Smooth (512 s` inside the native `<select>` box while still passing `scrollWidth <= clientWidth + 1`.
- **Impact:** None on gates or tests; kept `1366px` intact because it keeps `#band-t1` on a clean single row at `1366×768` with zero overflow.
- **Workaround:** Documented the minor visual observation here and left `index.html` unchanged so the verified `112/112` CDP audit stays aligned with `docs/UI-UX-SPEC.md`.
- **Suspected cause:** `max-width: 100px` on `#scope-avg-select` in the `769–1599 px` scope-header wrap tier is slightly narrower than the longest option label (`Smooth (512 steps)`).
- **Proposed fix:** `index.html` (`@media (min-width: 769px) and (max-width: 1599px)` `#scope-avg-select`) → widen `#scope-avg-select` or use a shorter option label (follow-up visual polish in `UX-4` if desired), and align the `1365 px` vs `1366 px` spec note.
- **Status:** scheduled → `UX-4` (widen `#scope-avg-select` or shorten option label in `769–1599 px` scope-header tier; `769–1366 px` step-pill compaction already aligned between `index.html` and `docs/UI-UX-SPEC.md`)

### 2026-12-28 | UX-3 | none | other
- **Agent:** worker · Antigravity
- **Task:** Verify and close out Phase UX-3 (unit, Dawn GPU CI, 5-viewport Intel Chrome CDP `--audit-layout`, 6-spec `48/48` mutation audit, `graph:semantic`, and Commit 2).
- **Friction:** None; resuming from existing working-tree edits passed `graph:docs --check`, `headers:audit`, `typecheck`, `build`, `npm test` (`67/67` files, `1,334/1,334` tests), `test:gpu:ci` (`21/21` files, `156/156` tests), `cdp-visual-check.mjs --audit-layout` (`112/112` checks, `0` errors), all 6 hardened mutation specs (`48/48 KILLED`), `ladder done UX-3`, `graph:semantic` (`finalized`), `ladder validate`, and `audit-release.mjs --stage-c` (`0` findings) on the first run.
- **Impact:** None.
- **Workaround:** Recorded all exact measurements and screenshot paths in ladder notes before closing `UX-3` and committing Commit 2.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** rejected: no friction reported (drift audit of UX-3)

### 2026-12-30 | SCI-1 | none | other
- **Agent:** worker · Antigravity
- **Task:** Execute Phase SCI-1 (7 scientific transparency and lesson-copy calibrations, typed `PIC_SCALING_ROWS`/`MODEL_BOUNDARY_SUMMARY` exports, DOM-safe phone-ready `#dialog-why-world`, `#dialog-world-settings` sync, closed 7-file stale comment sweep, and full verification/CDP closeout).
- **Friction:** None; every gate passed on the first run (`export:lessons`, `graph:docs --check`, `headers:audit`, `wgsl-check`, `typecheck`, `npm test` 67/67 files / 1341 tests, `test:gpu:ci` 21/21 / 156, `bash scripts/test-gpu.sh` 34/34 / 260, `lessons` key-diff OK, 25-spec snippet baseline 0 regressions across 273 mutants, 20/20 `mutation:verify` specs OK, `cdp-visual-check.mjs --audit-layout` 5 viewports / 0 errors, `/tmp/ec-sci1-why-world-cdp.mjs` 5 viewports ok with 48x48 px phone touch targets, `build` and `build:pages --check`). Note: `src/ui/app.ts:3566-3580` replacement and `#dialog-why-world[open]` specificity override on phone (`width: calc(100vw - 16px)`) worked cleanly without touching `index.html:1827-1844`.
- **Impact:** None.
- **Workaround:** None.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** rejected: no friction reported (drift audit of SCI-1)

### 2026-12-30 | UX-4 | minor | spec
- **Agent:** worker · Antigravity
- **Task:** Execute Phase UX-4 (read-only `#webgpu-fallback` curriculum explorer, 5-tier `<optgroup>` pathways, dismissible `#entry-banner`, pure reduced-motion camera, polite `#a11y-live-announcer`, `#scope-avg-select` polish, CVD audit, live CDP `--audit-layout` / `--audit-fallback`, and 7-spec mutation hardening).
- **Friction:** (1) On `1920x1080`, adding the `33 px` `#entry-banner` reduced `#canvas-container` height from `867 px` to `834 px`, causing `f10-rc-lowpass` step 0 `#guidance-banner` (default `300 px` wide) to fail `callout-no-circuit-overlap` (`118/119` checks, `overlapsProtect: "1"`) because top/bottom circuit clearance fell below the wrapped card height. (2) `tests/ui/app.test.ts` matches the exact phrase ``with `#webgpu-fallback` shown when WebGPU is unavailable`` in `src/ui/app.ts:7`. (3) In `ux4-layout-1280x720.png`, the native dropdown chevron on `#scope-timediv-select` slightly grazes the trailing `v` of `1.0 t/div` (pre-existing, out of `UX-4` scope).
- **Impact:** One extra edit + `--audit-layout` re-run (~2 min) to widen desktop `.callout-card` to `360px` and one header-wording restore + test re-run.
- **Workaround:** Added `@media (min-width: 1600px) and (pointer: fine) { .callout-card { width: 360px; } }` in `index.html` (within `docs/UI-UX-SPEC.md` §3.3.1 `220..360 px`) so `f10-rc-lowpass` step 0 clears cleanly with `#entry-banner` visible (`119/119` pass); restored the exact phrase on `src/ui/app.ts:7` and added a separate invariant line for the null canvas context path.
- **Suspected cause:** `f10-rc-lowpass` step 0 had ~2 px vertical slack at `300 px` callout width prior to `#entry-banner`.
- **Proposed fix:** `index.html` (`#scope-timediv-select` padding-right / max-width in the `769–1599 px` tier) → widen slightly in a future UI polish pass if desired.
- **Status:** adopted → `b657e6e` (`@media (min-width: 1600px) and (pointer: fine)` `.callout-card { width: 360px; }` within `UI-UX-SPEC.md` §3.3.1 & `src/ui/app.ts:7` header phrase restore; pre-existing `#scope-timediv-select` chevron graze at `1280×720` noted as minor non-blocking visual polish)

### 2026-12-30 | UX-4 | none | other
- **Agent:** worker · Antigravity
- **Task:** Close out Phase UX-4 verification gates (unit, builds, `smoke:pages`, live CDP `--audit-layout` / `--audit-fallback`, 7-spec `56/56` hardened mutation audit, `ladder done UX-4`, `roadmap`, `graph:semantic`, and `audit-release --stage-c`).
- **Friction:** None; Commit 1 (`b657e6e`) passed `graph:docs --check`, `headers:audit` (`68` files, `0` errors/`0` warnings), `typecheck`, `npm test` (`68/68` files, `1350/1350` tests), `build`, `build:single`, `build:pages --check` (`5` files), `smoke:pages` (`ok: true`, `survivingChrome: 0`), `audit-release.mjs --stage-c` (`0` findings), `cdp-visual-check.mjs --audit-layout` (`119/119` checks, `0` errors), `cdp-visual-check.mjs --audit-fallback` (`6/6` checks, `0` errors), and all `7` hardened mutation specs (`UX-4` `8/8`, `PERF-2` `6/6`, `PHYS-4` `8/8`, `SEC-1` `12/12`, `UX-1` `6/6`, `UX-2` `8/8`, `UX-3` `8/8` = `56/56 KILLED`, `0 SURVIVED`, `0 INVALID`).
- **Impact:** None.
- **Workaround:** None.
- **Suspected cause:** N/A.
- **Proposed fix:** None.
- **Status:** rejected: no friction reported (drift audit of UX-4)

### 2026-12-31 | TOOLS-3 | minor | tooling
- **Agent:** worker · Antigravity
- **Task:** Execute Phase TOOLS-3 across two green commits (Workstreams A + B + D contracts in Commit 1, Workstream C + closeout in Commit 2).
- **Friction:** Running `npm run ladder start TOOLS-3 --no-clip` without `--` fails with npm `EUNKNOWNCONFIG` (`Unknown cli flag: --clip`) because npm parses `--no-clip` as its own flag before forwarding to `scripts/ladder.ts`.
- **Impact:** One immediate retry (~5 s) switching to `npx tsx scripts/ladder.ts start TOOLS-3 --no-clip`.
- **Workaround:** Invoked `npx tsx scripts/ladder.ts <subcommand> ... --no-clip` directly for all ladder transitions and notes.
- **Suspected cause:** `worker-contract.md` and `AGENTS.md` show `npm run ladder ... --no-clip` without the npm `--` separator in a few places.
- **Proposed fix:** `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` → Consistently show `npx tsx scripts/ladder.ts <cmd> --no-clip` or `npm run ladder -- <cmd> --no-clip` whenever flags like `--no-clip` are passed.
- **Status:** adopted → `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/worker-contract.md` (added npm `--` separator before `--no-clip` ladder commands)
