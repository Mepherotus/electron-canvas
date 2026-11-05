# AGENTS.md — Electron Canvas

## 1. Quick Verification Commands
- **Install / Setup:** `npm install`
- **Build:** `npm run build`
- **Typecheck / Lint:** `npm run typecheck`
- **Run Full Test Suite:** `npm test`
- **Run Single Test:** `npx vitest run tests/sim/engine.test.ts`
- **Run Headless GPU Tests (Parallel-Safe + NVM Auto-Resolved):** `bash scripts/test-gpu.sh` (or `npm run test:gpu`; local-only — not run in GitHub Actions CI because hosted runners lack a WebGPU adapter)
- **Run Long-Horizon Multi-Seed Suite (created by `PARITY-1`):** `npm run test:long` (local-only — not run in GitHub Actions CI because multi-seed sweeps take hours on CPU; mandatory with `test:gpu` in each phase's local verification gate)
- **Continuous Integration (`.github/workflows/ci.yml`):** Runs on push to `main` and pull requests (Node `24.x`, `npm ci`): `npm run typecheck`, `npm test`, `npm run ladder:validate`, `npm run graph:docs -- --check`, `npm run export:lessons && git diff --exit-code lessons/`, `npm run build`
- **Launch Headless Windows Chrome for Live WebGPU CDP (Port 9222):** `bash scripts/headless_chrome_debug.sh` (requires `BypassSandbox: true` if launched by an agent)
- **Reusable CDP Visual Check Helper:** `node scripts/cdp-visual-check.mjs [--url http://127.0.0.1:8124/] [--cdp http://127.0.0.1:9222] [--out artifacts/visual] [--label <name>] [--timeout-ms 20000]` (clears `127.0.0.1` origin storage while on `about:blank`, navigates, polls until `#experiment-select` has options or fails if `#webgpu-fallback` is visible, captures `1920×1080` and `390×844` screenshots to `<out>/<label>-<width>x<height>.png`, fails on runtime/console/log errors, and closes the tab; also importable as `runVisualCheck(options, transport)`; requires `BypassSandbox: true` in Antigravity)
- **Antigravity Sandbox:** each sandboxed `run_command` has its own network and PID namespace, and neither `~/.local` nor `/snap` is mounted. Anything that reaches a host server or process, or needs `graphify` or `agy`, takes `BypassSandbox: true`. That covers `npm run serve:lan`, `npm run server:info`, `npm run graph:daemon:start`, `npm run graph:semantic` (including `--step`), `node scripts/cdp-visual-check.mjs`, and `curl` or CDP scripts on ports 8124 and 9222. `.git/` is read-only in the sandbox, so `git add`, `git commit` and `git stash` need it too. `npm test`, file edits and read-only `git --no-optional-locks` commands work sandboxed.
- **Export Lesson JSON Corpus:** `npm run export:lessons`
- **Headless Multi-Seed Preset Measurement:** `npm run measure -- --preset <id> [--engine cpu|gpu] [--step <n>] [--dwell <steps>] [--V 6,8] [--T 0.25,0.65] [--seeds 1-3] [--warm 400] [--window 600] [--probes <labels>] [--voltmeter L:ax,ay,bx,by] [--ammeter L:x0,y0,x1,y1] [--counter L:x0,y0,x1,y1] [--bz x,y] [--world k=v] [--material M.key=v] [--paint M:x0,y0,x1,y1] [--open-switch --post <n> --trace <steps>] [--json]` (read-only; reports seed-mean probe statistics and open-switch transients; without `--engine` it measures the direct CPU `Engine`, not the app path, and with `--engine` it steps `SimulationController` in whole frames and adds the HUD estimator as a column; `--help` for details)
- **Implementation Ladder DAG CLI (Phase-Agnostic):** `npm run ladder` (`status | ready | next | validate | brief <ID> | prompt <ID> | copy <ID> | export-slice <ID> | handoff <ID> | pack for elephant [phase <ID>] | scaffold <ID> "<Title>" | start <ID> | done <ID> | status-set <ID> <STATUS> | note <ID> "<text>"`) or `/ladder` slash command (`/ladder get dag`, `/ladder get implementable nodes`, `/ladder get prompt for phase <ID>`, `/ladder execute phase <ID>`, `/ladder pack for elephant [phase <ID>]`, `/ladder goldfish <ID>`, `/ladder drift <ID>`, `/ladder add phase <ID> ...`)
- **External Elephant Context Pack Generator:** `npm run elephant:pack -- [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--diff-only] [--smart] [--only <prefixes>] [--exclude <prefixes>] [--include-spec] [--no-spec] [--include-tests] [--include-scripts] [--clip] [--clip-delta]` (writes `artifacts/elephant-pack-latest.md`)
- **WSL2 Git Sandbox Guardrail:** Always use `git --no-optional-locks` (or `GIT_OPTIONAL_LOCKS=0`) for read-only git commands (`status`, `log`, `diff`) so `.git/index.lock` never fails on sandboxed or read-only mounts.
- **Launch Local/LAN Server:** `npm run serve:lan`
- **Query Server Info/IP:** `npm run server:info`
- **Sync CodeGraph & Graphify Knowledge Graphs:** `npm run graph:sync`
- **Regenerate Graph Docs (WGSL / Lesson / DOM / Module-Contract indexes):** `npm run graph:docs` (writes `docs/generated/WGSL-INDEX.md`, `LESSON-INDEX.md`, `DOM-INDEX.md`, `MODULE-CONTRACTS.md` — the layers no AST parser sees (WGSL in template literals, lesson data, DOM ids, EARS contracts), which Graphify ingests; the pre-commit hook and the watch daemon run it)
- **Install Versioned Git Hooks:** `npm run hooks:install` (sets `core.hooksPath = scripts/git-hooks`). `pre-commit` regenerates `docs/generated/*.md` and `graphify-out/GRAPH_REPORT.md` from the working tree and stages them, so the committed report matches the commit; `post-checkout` / `post-merge` / `post-rewrite` refresh the local CodeGraph and Graphify indexes in the background and restore the committed report so the tree stays clean (they leave Graphify to the watch daemon when it runs). Every Graphify hook step is skipped while `.mutation-lock.json` exists. Bypass with `GRAPH_HOOKS_SKIP=1`. Semantic (LLM) extraction is Antigravity's job: `npm run graph:semantic` (§9).
- **Query Native CodeGraph Index Status:** `npm run graph:status`
- **Graphify Watch Daemon (zero LLM tokens):** `npm run graph:daemon:start | graph:daemon:stop | graph:daemon:status` (`scripts/graphify-daemon.mjs`; pid in `.graphify-watch.pid`, log in `.graphify-watch.log`). Rebuilds `graphify-out/graph.json` and `GRAPH_REPORT.md` (`graph:docs` + `graphify update .`) 3 s after a change to a path `.graphifyignore` does not exclude (so `ladder done`, notes and audit receipts never trigger it); pauses while `.mutation-lock.json` exists. `start` / `status` / `stop` find watchers in the process table, so a lost pid file cannot lead to duplicate watchers. `node scripts/graphify-daemon.mjs prune-ignored` drops graph records of newly excluded files at zero tokens. Check `graph:daemon:status` at session start and start it if stopped, unless the session is read-only: a Goldfish or review session never starts it, because it writes to the repo.
- **Semantic Graphify Refresh (Antigravity only):** `npm run graph:semantic` (`scripts/graph-semantic.mjs`, `scripts/graph_update_steps.py`). Exits 1 inside Claude Code (`CLAUDECODE`); exits 0 without work while `.mutation-lock.json` exists. With `GEMINI_API_KEY` / `GOOGLE_API_KEY` or `GRAPHIFY_OLLAMA_MODEL` it runs incremental `graphify extract` + `graphify label --missing-only`. Otherwise, when `agy` is available, it runs the deterministic prepare step, finishes with zero LLM tokens if no file needs extraction and no community needs a name, and otherwise runs merge and finalize itself around headless `agy -p ... --model gemini-3.8-flash-medium` sessions for the `Extract` and `Label` sections of the repo-owned `/graphify-update` skill. Those sessions run no commands and may write only their exact output files, granted for that session through `--settings`. The gate exits 1 if a session writes nothing. Without a working `agy` it prints `SEMANTIC REFRESH SKIPPED`, falls back to the zero-token `graph:docs` + `graphify update .` sync, writes `ast-only` to the status file and exits 0, so only a final `finalized` line proves a semantic refresh. Each run appends paths, exit codes and stderr to `graphify-out/.graphify_semantic.log`. Workers pass `BypassSandbox: true`. `npm run graph:semantic -- --step prepare|merge|finalize` runs one deterministic step.
- **Mutation Gate (3-state):** `npm run mutation:baseline -- docs/audits/<ID>-mutants.json`, `npm run mutation:hardened -- docs/audits/<ID>-mutants.json`, `npm run mutation:recover` (`scripts/mutation-runner.mjs`; contract in §13)
- **Audit Module Contract Headers:** `npm run headers:audit` (checks the `@module` header of every `.ts` file in `src/`, `scripts/`, `feasibility/`, `bench/`; `.mjs` scripts are outside it: format, required tags, `@see` targets, EARS invariants, stale `@scope` symbols; also enforced by `tests/scripts/audit-headers.test.ts`)

## 2. Architecture & Directory Routing
- `src/sim/`: 2D PIC plasma & semiconductor physics simulation core (Yee-grid Maxwell FDTD, particles, covalent bonds, Poisson solver).
- `src/webgpu/`: WebGPU compute pipelines and zero-readback particle/field rendering passes.
- `src/ui/`: Didactic browser interface, session controller, workspace events, camera controls, HUD overlay, ammeter/voltmeter probes, and RLE URL sharing.
- `lessons/`: JSON curriculum presets (`lessons/*.json`) and manifest (`lessons/index.json`), **generated** from `STAGE1_EXPERIMENTS` in `src/ui/experiments.ts` by `npm run export:lessons` and checked byte-for-byte by `tests/ui/lessons.test.ts`. Edit the TypeScript, never the JSON.
- `scripts/`: Local and LAN HTTP server (`serve.js`), process liveness checker (`server-info.js`), and network utilities.
- `tests/`: Unit and integration test suites using Vitest (`tests/sim/`, `tests/ui/`, `tests/webgpu/`, `tests/feasibility/`, `tests/gpu/`, `tests/e2e/`).
- `docs/`: Architectural specifications (`architecture.md`), Architecture Decision Records (`docs/adr/`), and LLM context manifests.
- `feasibility/`: Automated physical validity test suite validating macroscopic semiconductor and circuit benchmarks.
- `bench/`: WebGPU throughput benchmarking suite for Node (Dawn) and browser environments.
- `.agents/`, `.agent/skills/`, `.claude/skills/`, `.claude/settings.json`: agent configuration, tracked in git. Only scratch state is ignored (`.agent/tmp/`, `.agents/scratch/`, `.agents/teamwork/`, `.claude/worktrees/`, `.claude/settings.local.json`). Define each skill or command in one place: `.claude/skills/` links to the plugin's skills and never copies them.

## 3. Global Invariants, Memory Layout & Code Style
- Every source file header defines `@scope`, `@anti-scope`, and EARS `@invariants`. Read a file's header before editing it. Header format (parsed by `scripts/export-graph-docs.ts` into `docs/generated/MODULE-CONTRACTS.md`): first block comment in the file; `@module <repo-relative path> — <description>`; `@scope`, `@anti-scope`, then `@invariants` with each invariant on ONE line starting with `- ` (`WHEN … THE <module> SHALL …`); one `@see <relative path>` per line. A wrapped invariant line becomes a separate broken bullet in the index.
- **Strict TypeScript & Hygiene**: Zero `any` in production code.
- **Dual-Engine Parity**: CPU (`src/sim/`) and WebGPU (`src/webgpu/`) must maintain macroscopic statistical parity across all physics stages.
- **Strict Operator Locality**: Microscopic physics stages (`stagePush`, `stageBondEvents`, `stagePump`, `stageDeposit`, `stageAdvanceE`, `stageThermostat`) must depend strictly on local fields, local particle state, and local site materials. Global topology sniffing (`hasDiode`, `isReverseBias`, P/N centroid scanning) and wire-snatching lead replenishment (`markLeadReachable`) are forbidden.
- **Zero-Readback Rendering & GPU-Native Diagnostics**: WebGPU compute advances VRAM state and feeds direct render passes without GPU-to-CPU staging readbacks during active playback. Oscilloscope observables are reduced in VRAM via workgroup-shared memory and sampled asynchronously via double-buffered staging (ADR-0017).
- **Offline-First Portability**: All assets use relative paths (`./`); state persistence operates offline via URL hashes and browser-standard `localStorage` / `IndexedDB`.
- **16-Byte Vector Alignment & Explicit Struct Offsets**: In uniform and storage buffers, `vec3` and `vec4` (both float and integer) require 16-byte alignment. Every struct in WGSL must include explicit comment annotations for field offsets, sizes, and stride:
  ```wgsl
  struct Particle {
    pos: vec2<f32>,       // offset 0, size 8
    vel: vec2<f32>,       // offset 8, size 8
    charge: f32,          // offset 16, size 4
    mass: f32,            // offset 20, size 4
    species: u32,         // offset 24, size 4 (0: electron, 1: nucleus)
    _pad: u32,            // offset 28, size 4 -> total stride: 32 bytes
  };
  ```
- **Uniform Buffer Constraints**: Dynamic offsets for uniform buffers must align to `minUniformBufferOffsetAlignment` (256 bytes). Array elements in uniform buffers must have a stride that is a multiple of 16 bytes.
- **Workgroup Limits & Mobile Floors**:
  - Never configure `@workgroup_size(x, y, z)` where total invocations ($x \times y \times z$) exceed **256** (mobile GPU baseline ceiling). Safe 1D dispatch is `64` or `128`.
  - Workgroup shared memory (`var<workgroup>`) must not exceed **16 KB** to guarantee compatibility with mobile tile memory.
  - Storage buffer bindings per shader stage must not exceed **8** (`maxStorageBuffersPerShaderStage = 8`).
- **Fixed-Point Atomic Accumulation**: WGSL compute shaders do not support atomic floating-point operations. When depositing charge/current to grid nodes, use normalized particle-weight units with fixed-point integer scaling on `atomic<i32>` (`CHARGE_SCALE = 131072` ($2^{17}$) for charge/current, `FORCE_SCALE = 65536` ($2^{16}$) for nuclear reaction forces; bounded so $\sum q_{\text{fixed}} < 2^{31}-1$, ADR-0007). Divide back by the same scale factor when reading.

## 4. PIC Physics & Device Modeling Rules
- **Numerical Stability Verification Gate**: Before altering grid resolution ($\Delta x, \Delta y$), simulation dimensions, or time step ($\Delta t$), verify all three stability criteria (`checkStability` in `src/sim/world.ts`):
  1. **Courant-Friedrichs-Lewy (CFL) Condition**: $\Delta t < \frac{\Delta x}{v_{\max}}$
  2. **Debye Length Resolution**: $\Delta x \le \lambda_D = \sqrt{\frac{\epsilon_r \epsilon_0 k_B T}{q^2 n_0}}$
  3. **Plasma Frequency Resolution**: $\omega_p \Delta t \le 0.2$, where $\omega_p = \sqrt{\frac{n_0 q^2}{\epsilon_r \epsilon_0 m}}$
- **Maxwell FDTD, Potential Relaxation & Curl-Preserving Coupling**:
  - Electromagnetic fields (`Ex`, `Ey`, `Bz`) evolve dynamically via 2D Maxwell FDTD at a slowed speed of light $c$, subject to the Courant condition $c \cdot \Delta t \cdot \sqrt{2} / \Delta x \le 1$.
  - Canonical electrostatic potential relaxation uses the 4-color 9-point isotropic Mehrstellen stencil with Dirichlet-pinned electrodes (`nodeElectrodeId > 0`) and Dirichlet outer boundaries (`phi = 0`).
  - Preserve the rotational Faraday component $\mathbf{E}_{\text{rot}}$ ($\nabla \times \mathbf{E}_{\text{rot}} = -\partial_t \mathbf{B}$) by coupling only the incremental gradient $-\nabla(\phi - \phi_{\text{prev}})$ (`alpha = 0.55` at electrode faces, `alpha = 0.0` in interior). Never damp total $\mathbf{E}$ directly toward $-\nabla \phi$ with large $\alpha$.
  - Known exception, scheduled for removal: the one-way `jAlpha` replenishment on current-carrying conductor edges (`src/sim/poisson.ts` 0.15, `src/webgpu/stages/fields.ts` 0.05) partially damps $\mathbf{E}$ toward $-\nabla\phi$ and is gated globally on `switchOpen`. Ladder phases `PHYS-1` (unify) and `PHYS-2` (retire via Helmholtz projection) own it. Do not copy the pattern elsewhere or tune it as a knob.
  - Never clamp `phi` to supply rail bounds (`[V_min, V_max]`) or `rho` to artificial ranges; inductive back-EMF spikes naturally exceed the DC source voltage.
  - Keep inner grid-relaxation loops (`relaxDirichletPhi`) and per-particle hot paths free of per-step heap allocations (`new Float64Array`, `.splice()`, object literals) and material-table branching.
- **Continuous Potential Kernels & Conservation Laws**:
  - Never impose hard step cutoffs on smooth, continuous potential kernels (such as the Gaussian nuclear core potential). A spatial step discontinuity creates an infinite force step that injects non-physical energy.
  - Preserve phase-space continuity: never snap particle positions (`e.x[i] = condI + 0.5`) or apply ad-hoc velocity kicks during bond release or semiconductor-metal interface transfer.
  - Holes are empty valence bond slots (`slotOccupant == -1`), never autonomous particles (ADR-0005).
  - Inductance emerges from the coil's own $B_z$ flux; lumped $V = L \frac{dI}{dt}$ equations are forbidden.
  - Resistance emerges naturally from electron-lattice interactions with vibrating nuclei (no Drude collision-rate knobs).
  - 2DEG Fermi degeneracy pressure separation: Keep `DEFAULT_WORLD.fermiPressure = 0` as the conservative baseline so thermal density fluctuations do not introduce energy drift in closed-box conservation tests; use `DEFAULT_FERMI_PRESSURE = 0.60` in interactive UI defaults and presets.
  - Hollow cores for first-principles inductors: Equipotential PSU contacts (`ContactPlus`, `ContactMinus`) enforce zeroing of internal fields ($\mathbf{E} = 0, B_z = 0$). Inductor coils must feature a hollow `Vacuum` or dielectric core so that magnetic flux $B_z$ can freely build and induce Faraday back-EMF without contact terminal interference.

## 5. Didactical & Mobile UX Rules
- **Canvas Rendering & High-DPI Scaling**: On mobile devices, clamp canvas render buffer scaling to $\le 2.0\times$ viewport dimensions to prevent GPU fill-rate throttling on high-DPI displays:
  ```typescript
  const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ```
- **Touch Accessibility & Interaction**: Interactive controls, probe points, and parameter sliders must maintain a minimum touch target size of **48 × 48 px**. Provide single-touch drag for virtual voltmeter/field probe placement and pinch-to-zoom for junction inspection.
- **Standalone Packaging Readiness**: All application assets and scripts must use relative paths (`./`) so the application runs seamlessly under `file://` protocols in Electron or mobile WebViews (Capacitor/Tauri).

## 6. Headless WebGPU (Dawn) & Test Suite Rules
- **Retain `wgpu::Instance` (`GPU`)**: In Node/headless tests using Dawn (`webgpu` npm package), the `GPU` object returned by `create([])` must be pinned in a module-scoped variable for the lifetime of any `GPUDevice`, and cleared only after `device.destroy()`. Allowing GC to finalize `GPU` causes native C++ crashes (ADR-0012).
- **Dawn Globals in Standalone Scripts**: A Node entry point that imports `webgpu` outside Vitest must call `Object.assign(globalThis, globals)` before creating a `WebGPUEngine`, or `GPUBufferUsage` is undefined; `scripts/measure.ts` and `feasibility/gpu-parity.ts` show the pattern.
- **Sequential `mapAsync` Readbacks**: Do not fire parallel `staging.mapAsync(GPUMapMode.READ)` calls via `Promise.all` on Dawn; perform buffer readbacks sequentially.
- **Non-Spinner Test Reporter**: `vitest.gpu.config.ts` must use `reporters: ['basic']` to prevent task log flooding.
- **Concurrency-Resilient Test Assertions**: In unit tests verifying performance, never assert tight wall-clock thresholds below $0.15\text{ ms}$. Multi-worker CPU scheduling introduces $30\text{--}50\,\mu\text{s}$ of jitter per call. Assertions must provide a minimum 3x–5x headroom over nominal or compare relative ratios.
- **Test Behaviour, Not Prose**: Assert what the code does. When a test must read a header or comment, assert key phrases, never whole sentences, so a factual correction to a comment cannot fail `npm test`.
- **Typed Array Property Caching**: In inner hot loops (`applyCapture`, `depositCurrent`, `relaxDirichletPhi`), always cache typed array buffer references in local variables (`const occ = t.slotOccupant; const cap = t.spotCapacity;`).
- **Headless Dawn Is `llvmpipe`**: on this machine `npm run test:gpu`, `npm run test:long` and `--engine gpu` run on Mesa's `llvmpipe`, a CPU software renderer, not on a GPU; it is the only adapter Dawn finds. Headless Chrome uses a real GPU. Same-code runs on `llvmpipe` and an integrated GPU agreed on 12 channels at 3 seeds (`PERF-1`), but never quote a headless timing as GPU performance.
- **Parallel Multi-Agent GPU Serialization (`scripts/test-gpu.sh`)**: In parallel subagent workflows, always execute headless Dawn GPU tests via `bash scripts/test-gpu.sh` (or `npm run test:gpu`). It acquires an exclusive `flock` mutex (`/tmp/electron-canvas-gpu.lock`) so parallel agents do not run Dawn at the same time.
- **Subagent WebGPU Tooling (`EnableMCPTools: true`)**: When defining custom subagents, set `EnableMCPTools: true` and `EnableWriteTools: true` so spawned agents can invoke `electron-canvas_wgsl-tools`, Chrome DevTools, and Playwright.

## 7. Local Network Server & IP Querying Protocol
- The application can be served to local network devices using `npm run serve:lan` (or `node scripts/serve.js --lan`). It binds to `0.0.0.0` (default port `8124`) and writes runtime metadata to `.server-info.json`.
- When asked for server IP/port or status, inspect `.server-info.json` or run `npm run server:info` (`node scripts/server-info.js`, with `BypassSandbox: true` in Antigravity) and report the active process PID, port, local URL (`http://localhost:<port>/`), and active LAN URLs.

## 8. The "Never" List (Hard Constraints)
- NEVER bypass failing tests, linters, or typechecks by weakening config rules or deleting physical conservation assertions (`totalCharge()`, energy/momentum conservation, Gauss's law).
- NEVER violate a module's `@anti-scope` or rewrite a pattern tagged with `@see docs/adr/...` without reading the linked ADR first.
- NEVER model holes as moving particles; holes are empty valence bond slots (`src/sim/bonds.ts`, ADR-0005).
- NEVER allow a headless Dawn `GPU` instance to be garbage-collected while `GPUDevice` is active (ADR-0012).
- NEVER issue parallel `staging.mapAsync(GPUMapMode.READ)` calls on Dawn; readbacks must be sequential (ADR-0012).
- NEVER exceed 256 invocations per workgroup, 16 KB workgroup memory, or 8 storage buffers per shader stage in WGSL (ADR-0020).
- NEVER damp total electric field $\mathbf{E}$ directly toward $-\nabla\phi$; always couple the curl-preserving incremental gradient $-\nabla(\phi - \phi_{\text{prev}})$ (`alpha = 0.55` at electrode faces, `alpha = 0.0` in interior).
- NEVER truncate continuous potential kernels with hard step cutoffs.
- NEVER snap or teleport particle coordinates (`e.x`, `e.y`) across grid cells during bond freeing, hopping, or interface release.
- NEVER set `DEFAULT_WORLD.fermiPressure` to a non-zero value globally; use `DEFAULT_FERMI_PRESSURE = 0.60` for interactive UI defaults and presets.
- NEVER place Dirichlet PSU contact terminals over an inductor's magnetic core; coil cores must remain hollow `Vacuum`.
- NEVER write wall-clock unit test assertions tighter than $0.15\text{ ms}$.
- NEVER run LLM semantic Graphify extraction (`npm run graph:semantic`, `graphify extract`, `graphify label`, `/graphify --update`, `/graphify-update`) from Claude; Antigravity owns it (§9).
- NEVER count an `INVALID` mutant as killed, or mark a phase with `docs/audits/<ID>-mutants.json` DONE without a passing hardened mutation report (§13).

## 9. Multi-Agent & WebGPU Debugging Protocol
- **Telegraphic Output Protocol (Chat & Subagent Reports Only)**: Keep chat responses, tool summaries, and subagent handoffs terse and telegraphic (omit pleasantries and filler; report <file>:<line> -> <change> -> <verification>). Never use telegraphic compression inside code comments, EARS @invariants, docs/adr/*.md, or lessons/*.json.
- **Subagent Tool & MCP Inheritance**:
  - Prefer `invoke_subagent` with `TypeName: "self"` for implementation and GPU debugging tasks so the subagent inherits all MCP servers, write tools, `run_command`, and project rules automatically.
  - `TypeName: "webgpu-debugger"` is **read-only + MCP**: it can call `electron-canvas_wgsl-tools`, Chrome DevTools, and Playwright, but has **no `run_command` or file-edit tools**.
- **Tri-Layer Context Routing Protocol** (mandatory for both lead agents and `TypeName: "self"` subagents):
  Since November 2026 Graphify indexes the system: TypeScript modules (`src/`, `tests/`, `scripts/`, `feasibility/`, `bench/`), the embedded WGSL shaders (through `docs/generated/WGSL-INDEX.md`, whose `Host` lines resolve to the host `WGSL_*` constants), stable architecture docs (ADRs, `architecture.md`, `UI-UX-SPEC.md`, `KNOWN-INCONSISTENCIES.md`, the roadmap and design spec, `docs/generated/`), configs and shell scripts. **Workflow state and agent instructions are excluded from both the AST watch and the semantic scan:** `docs/IMPLEMENTATION-LADDER.md`, `docs/audits/`, `docs/logs/`, `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`, `docs/ELEPHANT-LADDER-DOGFOOD-LOG.md`, `elephant-pack-*.md` / `artifacts/`, `AGENTS.md`, `CLAUDE.md`, `GEMINI.md`, `.agent/`, `.agents/` and `.claude/`. They change on every phase transition and cite almost every module, so indexing them made the ladder a super-hub that distorted community clustering and re-sent large files to the LLM on each `ladder done`. Read them directly; query Graphify for the system they describe. This supersedes the earlier split in which Graphify held only the non-code delta (commit `c25c703`). The roles: **Graphify orients** (where does a topic live, which modules, docs and shaders connect); **CodeGraph reads and edits code** (verbatim, line-numbered source with callers and blast radius, real time). `.graphifyignore` defines Graphify's scope.
  0. **Session start:** run `npm run graph:daemon:status`; if it reports `STOPPED`, run `npm run graph:daemon:start` (with `BypassSandbox: true` in Antigravity). The daemon keeps the AST layer current at zero LLM cost. Read-only sessions, such as a Goldfish review, skip the start.
  1. **Orientation (`Graphify`) — first, before any search:** never start a task with broad `grep` / `rg` / `find` sweeps across `src/`. Read `graphify-out/GRAPH_REPORT.md`, then isolate the subgraph with targeted commands: `graphify query "<topic>" --budget <N>`, `graphify explain "<node>"`, `graphify path "<A>" "<B>"`, `graphify affected "<node>"`. The generated indexes in `docs/generated/` carry what no AST parser sees: `MODULE-CONTRACTS.md` (every module's `@scope` / `@anti-scope` / `@invariants` with links to the ADRs it cites), `LESSON-INDEX.md` (presets and storyboard steps as applied), `WGSL-INDEX.md` and `DOM-INDEX.md`.
  2. **Code (`CodeGraph` MCP) — for every read or edit of a code file:** call `codegraph_explore` on the paths and symbols Graphify surfaced before reading whole `.ts` files, to get current source, callers, callees and test blast radius across `src/ui/` -> `src/webgpu/` -> `src/sim/` and `tests/`. In Antigravity, pass `projectPath` as this repository's absolute path, because the server does not start in the workspace. Graphify may lag the working tree by a few seconds (daemon) or more (daemon stopped), so it is never the source of truth for code. In cloud/CI environments without the `codegraph` MCP server (e.g., Google Jules), run `npx codegraph init && npx codegraph explore "<symbol>"` via CLI.
  3. **Embedded WGSL Shader Inspection (`electron-canvas_wgsl-tools` MCP)**: Neither Graphify's nor CodeGraph's Tree-sitter parser parses WGSL inside TypeScript template literals (`WGSL_STRUCTS`, `WGSL_FIELDS`, `WGSL_PUSH`, `WGSL_PUMP`, `WGSL_BONDS`). `docs/generated/WGSL-INDEX.md` gives the graph each module's host constant, composition, entry points, bind-group layout, structs with offset comments, constants and composed storage-buffer count; for compilation and exact struct / binding layouts always use `validate_and_reflect_wgsl`, `describe_buffer_layout`, and `compile_wgsl_dawn`. If those tools are unavailable, `npx tsx scripts/wgsl-check.ts` compiles the embedded modules with Dawn.
  4. **Graph refresh tiers:**
     - **Structural (AST, `EXTRACTED` edges, zero LLM tokens):** the watch daemon, the `pre-commit` hook, and `npm run graph:sync` by hand. The generated indexes stay on this tier: `graph:semantic` strips their LLM layer so `graphify update` keeps re-scanning them. Never pass `--force` to `graphify update`; its shrink guard protects semantic labels and `INFERRED` edges.
     - **Semantic (LLM: `INFERRED` edges, community labels, doc / ADR / shader descriptions):** **Claude must never run semantic extraction** (`npm run graph:semantic`, `graphify extract`, `graphify label`, `/graphify --update`, `/graphify-update`); Claude's quota is reserved for elephant work. **Antigravity runs semantic extraction on Gemini 3.8 Flash** when: (1) `GRAPH_REPORT.md` shows unlabeled `Community N` clusters or nodes without descriptions; (2) a ladder phase ends that changed `src/`, `tests/`, WGSL shaders, or stable architecture docs (ADRs, `architecture.md`, specs); changes confined to the ladder, `docs/audits/`, `docs/logs/` or agent instruction files never trigger a semantic run, because those files are not in the graph; (3) an External Elephant verification or architecture audit follows structural changes. When Claude finds stale semantic labels during an audit, it flags `npm run graph:semantic` as a pre-flight step for Antigravity and continues with the AST layer.
       There are two routes:
       1. **Worker or scripted (canonical):** `npm run graph:semantic`. A worker runs it after `npm run ladder done <ID>` with `BypassSandbox: true`, because it uses tools outside the workspace and starts a nested `agy` session. Deterministic work happens in the script; a headless Gemini 3.8 Flash session does only the LLM steps. The worker's own context and quota are not used.
       2. **Interactive fast path:** `/graphify-update` (`.agent/skills/graphify-update/SKILL.md`). Skip the §9.0 and §9.1 orientation for this command. It reads and writes only inside the repo and uses no inline Python or subshells. Its `npm run graph:semantic -- --step` commands still need `BypassSandbox: true`, because Graphify's Python lives under `~/.local`. The vendor `/graphify` skill skips the `docs/generated/` and mutation-lock protections, so do not use it for refreshes.
- **WebGPU Debugging Stack for Spawned Agents**:
  1. Fast WGSL Static & Dawn/Tint Compilation (`electron-canvas_wgsl-tools` MCP): `validate_and_reflect_wgsl`, `describe_buffer_layout`, `compile_wgsl_dawn`.
  2. Headless Dawn Compute & Render Verification (`bash scripts/test-gpu.sh`).
  3. Live Browser WebGPU Inspection (`electron-canvas_chrome-devtools` & `electron-canvas_playwright-webgpu` MCP).
  4. `electron-canvas_*` are the Antigravity plugin names (`.agents/plugins/electron-canvas/mcp_config.json`); Claude Code sees only `wgsl-tools`, as `mcp__wgsl-tools__*` (`.mcp.json`), and `chrome-devtools` and `playwright-webgpu` are not configured for Claude Code.
  5. Antigravity's language server does not start in the workspace, so the plugin config never uses repo-relative paths. `chrome-devtools` and `playwright-webgpu` run through pinned `npx` packages. `wgsl-tools` is a global command linked to `.agents/tools/wgsl-tools`, and must stay linked, not copied, because `compile_wgsl_dawn` finds Dawn through its own location. They can finish starting up to a minute after a new session's first prompt, so a server missing from the initial `<mcp_servers>` block may still be loading: call it with `call_mcp_tool` before treating it as unavailable. If a server really is unavailable, use `scripts/wgsl-check.ts`, `scripts/test-gpu.sh` or a raw CDP script with `BypassSandbox: true`.
  6. **`wgsl-tools` setup on a new machine:** run `npm install && npm run build && npm link` in `.agents/tools/wgsl-tools`, then link the command into a directory on the language server's `PATH`: `sudo ln -s "$(npm prefix -g)/bin/wgsl-tools" /usr/local/bin/wgsl-tools`.
  7. There is no `graphify` MCP server, because it needs a per-project path. Use the `graphify` CLI, with `BypassSandbox: true` in Antigravity.

## 10. Known Context Drift
Some ADRs, file headers, comments and rules may have historical context drift. Before trusting any doc claim that conflicts with the code, check `docs/KNOWN-INCONSISTENCIES.md`. The code and passing tests win over prose.

## 11. On-Demand Documentation & Graph Index
<!-- CODEGRAPH:START -->
- **Native Symbol & Call Graph (`CodeGraph`)**: Use `codegraph_explore` (or `npx codegraph init && npx codegraph explore "<query>"` in cloud/CI environments) to trace live TypeScript callers, callees, and symbol source across `src/` and `tests/`.
<!-- CODEGRAPH:END -->
- **Knowledge Graph Report (`Graphify`, whole project)**: `graphify-out/GRAPH_REPORT.md` for the code, shader, ADR / spec / ladder / lesson / DOM / module-contract communities and the links between them; read it first, then `graphify query` / `explain` / `path` to narrow down (§9). Open the code it names through CodeGraph.
- **Technical Specs & ADRs**: Do not guess architectural behavior. Read `docs/llms.txt` for a complete index of technical specifications and Architecture Decision Records (`docs/adr/`).

<!-- REFACTOR-GUARDRAILS-2026-10 -->
## Architectural Refactoring & ADR Guardrails (October 2026)

### 1. Strict Layer Dependency Hierarchy
- Module imports MUST strictly point inward: `src/ui/` -> `src/webgpu/` -> `src/sim/`.
- `src/sim/` must never import from `src/webgpu/`, `src/ui/`, DOM APIs, or the Node `webgpu` package.
- `src/webgpu/` must never import from `src/ui/`. Shared camera/layer types and `packRenderUniforms` belong in `src/webgpu/renderContracts.ts`.

### 2. Synchronized ADR & Module Header Amendments
- Whenever a code change modifies behavior governed by `@invariants` / `@anti-scope` at the top of a `.ts` file or a document in `docs/adr/`, update BOTH in the same step:
  1. Update the `@invariants` comment block at the top of the modified `.ts` file so code and comments never contradict each other.
  2. Never delete historical context in `docs/adr/*.md`; append an `## Amendment (<Month YYYY>) — <topic>` section at the bottom of the ADR explaining the new contract. If the amendment contradicts an earlier one, say which earlier text it supersedes.
  3. In ADRs and docs, cite the symbol and file that holds a tuned constant (`ElectronPump` window in `src/sim/pump.ts`) rather than copying the number; copied constants are the main source of drift recorded in `docs/KNOWN-INCONSISTENCIES.md`.

### 3. Mandatory Verification & Entry-Point Stability
- Run `npm run typecheck` and `npm test` after every step.
- Run `npm run test:gpu` whenever modifying `src/sim/` physics stages or `src/webgpu/` shaders.
- Preserve exports (`SimulationSession`, `flipBatteryPolarity`, `mountApp`) on `src/ui/app.ts` so `npm run build` (`esbuild src/ui/app.ts --bundle --format=esm --outfile=dist/app.js`) succeeds.

## 12. Living Implementation Ladder & External Elephant Workflow (Phase-Agnostic DAG Orchestrator)
- **Canonical Specs, Workflow & Mockup**:
  - `docs/IMPLEMENTATION-LADDER.md`: Permanent, phase-agnostic living DAG specification for all past (`1`–`4B`), active (`5A`–`6D`), and future (`7A+`, `8.1`, `PERF-1`, etc.) phases with functional specs, architectural hook points, and agent prompts.
  - `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`: Hybrid human-in-the-loop **Elephant–Goldfish + Local DAG Ladder** architecture (first validated with the **Google Gemini App** as the External Elephant and **Gemini Argon** inside **Google Antigravity**; since November 2026 **Claude Code** is the elephant). Loop: elephant spec → fresh-context Goldfish review → elephant resolves findings → worker executes → elephant drift audit.
- **Elephant–Goldfish Session Separation**:
  - A Goldfish review (`/ladder goldfish <ID>`) runs only in a fresh session or subagent that sees the exported slice, `AGENTS.md`, and the files the slice references; never in the elephant's conversation or in the session that implements the phase. Without a fresh context, skip the review rather than run it in place.
  - Goldfish reviewers write findings to `.agent/tmp/phase-<ID>-goldfish.md` and edit nothing. The elephant resolves each finding (FIX / DEFER / REJECT) via `ladder note`, rewrites any prompt step the resolution supersedes, runs `npm run ladder handoff <ID>`, and the worker then starts in a new session from that file.
  - `docs/UI-UX-SPEC.md` (`v2.2`): Pixel-exact `1920x1080` shell layout, `#teacher-drawer`, HUD `safeRect`, 6-tier `PointerArbiter`, and `screenToGrid` / `gridToScreen` affine contracts.
  - `docs/logs/` (`ELEPHANT-LOG.md`, `GOLDFISH-LOG.md`, `WORKER-LOG.md`, format in `README.md`): append-only friction logs. Every agent appends the friction it meets to its role's log in the standard entry format, at least one entry per task; the elephant triages them into skill, directive and tool fixes (`docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §7).
  - `docs/mockups/ui-v2-mockup.html`: Interactive reference mockup with `#selftest` (70 synthetic-event assertions).
- **WSL2 Git Sandbox Guardrail**:
  - Always pass `--no-optional-locks` (or `GIT_OPTIONAL_LOCKS=0`) on read-only git commands (`git --no-optional-locks status`, `git --no-optional-locks log`, `git --no-optional-locks diff`) so `.git/index.lock` never fails in sandboxed WSL2 environments.
- **DAG CLI (`scripts/ladder.ts`) & Elephant Context Generator (`scripts/elephant-pack.ts`)**:
  - `npm run ladder status` (or `npm run ladder -- get dag`): Print the dynamically sized DAG status table (`ID`, `Status`, `Upstream Deps`, `Downstream`, `Title`), status counts, and ASCII dependency edges.
  - `npm run ladder:ready` (or `npm run ladder -- get implementable nodes`): List all unblocked non-`DONE` phases ready for execution and all blocked phases with their unresolved upstream IDs.
  - `npm run ladder:validate` (or `npm run ladder validate`): Validate that every phase block has all required sections, all dependency references resolve cleanly, the graph has zero dependency cycles, and each unfinished phase's `Master Execution Matrix` row resolves, with ranges expanded, to the same phases as its `Depends On (Upstream)` / `Depended On By (Downstream)` lines (the blocks are the DAG; rows of `DONE` phases may abbreviate).
  - `npm run ladder:next` (or `npm run ladder next`): Identify the active `IN_PROGRESS` or first unblocked `READY` phase and print its full 1-hop context brief and prompt.
  - `npm run ladder brief <ID>` / `npm run ladder prompt <ID>` / `npm run ladder copy <ID>`: Print the 1-hop context brief + specification + agent prompt (or standalone prompt) and copy to clipboard via `clip.exe` on WSL2 (pass `--no-clip` to skip clipboard copy).
  - `npm run ladder -- export-slice <ID>`: Write isolated 1-hop phase slice to `.agent/tmp/phase-<ID>-slice.md` for zero-assumption Goldfish review. Warns when the phase has no `Code-fit pass` handoff note.
  - `npm run ladder handoff <ID>`: After Goldfish findings are resolved, write `.agent/tmp/phase-<ID>-handoff.md` (Worker Contract, phase spec, binding notes, prompt and handoff rules, stamped with a fingerprint) and print the short worker prompt. Workers read this file instead of the ladder. Refuses a phase without a `Code-fit pass` handoff note (`docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1).
  - `npm run ladder -- scaffold <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]`: Deterministically insert a new phase into the `## Master Execution Matrix` and body of `docs/IMPLEMENTATION-LADDER.md`, update upstream/downstream links, and run `validateLadder()`.
  - `npm run elephant:pack -- [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--diff-only] [--smart] [--only <prefixes>] [--exclude <prefixes>] [--include-spec] [--no-spec] [--include-tests] [--include-scripts] [--clip] [--clip-delta]` (or `npm run ladder -- pack for elephant [phase <ID>]`): Generate self-contained External Elephant context artifact at `artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`.
  - `npm run ladder start <ID>`: Mark phase `<ID>` as `IN_PROGRESS` in `docs/IMPLEMENTATION-LADDER.md`. Refuses if the handoff file is missing, or if the Worker Contract or the phase block (ignoring its `Status` line) changed since it was generated.
  - `npm run ladder done <ID>`: Mark phase `<ID>` as `DONE` in `docs/IMPLEMENTATION-LADDER.md`, promote newly unblocked downstream phases to `READY`, and name each one that still needs its code-fit pass. In Antigravity, the worker then runs `npm run graph:semantic` with `BypassSandbox: true` and checks for `finalized`.
  - `npm run ladder status-set <ID> <READY|IN_PROGRESS|BLOCKED|DONE>`: Explicitly set phase `<ID>` status.
  - `npm run ladder note <ID> "<text>"`: Append `* **[Handoff Note]:** <text>` under `Missing Information / TODOs` of phase `<ID>` in `docs/IMPLEMENTATION-LADDER.md`.
- **Harness-Agnostic `/ladder` Command & Skills (`.agents/plugins/electron-canvas/skills/ladder/SKILL.md`, `.agents/plugins/electron-canvas/skills/external-elephant-ladder/SKILL.md`)**:
  Whenever the user invokes `/ladder <arguments>` in any agent harness:
  1. **Read-Only Queries** (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`): Run `npx tsx scripts/ladder.ts <arguments> --no-clip`, output the CLI result **verbatim**, and **STOP** without modifying any repository files.
  2. **Execution Command** (`execute [phase] <ID>` or `implement [phase] <ID>`): Run `npx tsx scripts/ladder.ts start <ID> && cat .agent/tmp/phase-<ID>-handoff.md`, execute the phase implementation prompt, run its verification gate, and upon passing run `npx tsx scripts/ladder.ts done <ID>`.
  3. **State Updates** (`mark [phase] <ID> [as] <STATUS>`, `done <ID>`, `start <ID>`, `add note [to] [phase] <ID> "<text>"`): Run `npx tsx scripts/ladder.ts <arguments>` and display the confirmation output.
  4. **Artifact Pack, Scaffolding & Goldfish/Drift Audits** (`pack for elephant [phase <ID>]`, `add phase <ID> ...`, `goldfish <ID>`, `drift <ID>`): Follow `.agents/plugins/electron-canvas/skills/ladder/SKILL.md` and `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`.

## 13. Mutation Gate Contract (`scripts/mutation-runner.mjs`)
- **Spec:** `docs/audits/<PHASE_ID>-mutants.json`, an array (or `{ "mutants": [...] }`) of `{ "id", "targetFile": "src/...", "targetTest": "tests/...", "archetype", "originalSnippet", "mutatedSnippet" }`. `originalSnippet` must match the target file exactly once; ids are unique `[A-Za-z0-9._-]+`.
- **Commands:** `npm run mutation:baseline -- <spec>` (before hardening tests), `npm run mutation:hardened -- <spec>` (after), `npm run mutation:recover` (restore an interrupted run). Each stage writes `docs/audits/<PHASE_ID>-mutation-report.json` with `srcTreeClean`, `mutantsSha256`, `gitHead` and per-stage `counts` / `results`.
- **Three states:** `KILLED` = a test assertion failed. `SURVIVED` = every test passed. `INVALID` = the mutant never reached a verdict: snippet mismatch, `tsc` error, WGSL compile / pipeline error (`scripts/wgsl-check.ts`, Dawn), a WebGPU validation error the unmutated control run did not show, a timeout, a module-load error, or any non-assertion failure. An INVALID mutant is a broken mutant, never a kill; fix it, do not count it.
- **Rules:** the runner refuses a dirty `src/`; first runs every target test on the unmutated tree (a failing control aborts the stage); routes tests to `vitest.config.ts` or `vitest.gpu.config.ts` (GPU runs hold `/tmp/electron-canvas-gpu.lock`); keeps `.mutation-lock.json` on disk for the whole run, which pauses the Graphify daemon and hooks; kills each child's whole process group on timeout or signal. `baseline` exits non-zero on any INVALID; `hardened` also on any SURVIVED.
- **Regression tests:** `tests/scripts/mutation-runner.test.ts`, `tests/scripts/ladder-mutation-gate.test.ts`, `tests/scripts/ladder-cli.test.ts`, `tests/scripts/graph-pipeline.test.ts` and `tests/scripts/wgsl-check.test.ts` run in `npm test` (disposable git repos, a recording `graphify` stub via `GRAPHIFY_BIN`); `tests/gpu/wgsl-check.test.ts` runs in `npm run test:gpu`. Change these scripts only with their tests green.
- **Ladder gate:** when `docs/audits/<ID>-mutants.json` exists, `npm run ladder done <ID>` (and `status-set` / `mark ... DONE`) refuses unless the report exists, `srcTreeClean === true`, `stages.hardened.counts.INVALID === 0`, `stages.hardened.counts.SURVIVED === 0`, `mutantsSha256` matches the current spec, and `git status --porcelain -- src/` is empty. A phase with a `* **Mutation Regression:** `<ID>`` line in its TODO section gets the same report checks on `docs/audits/<ID>-*`, and `done` also refuses if `src/` or `tests/` differ from that report's `gitHead`. `npm run ladder:validate` first runs `mutation:recover` when a stale `.mutation-lock.json` exists, and fails while a live run holds it.
