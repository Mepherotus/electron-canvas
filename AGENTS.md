# AGENTS.md — Electron Canvas

## 1. Quick Verification Commands
- **Install / Setup:** `npm install`
- **Build:** `npm run build`
- **Typecheck / Lint:** `npm run typecheck`
- **Run Full Test Suite:** `npm test`
- **Run Single Test:** `npx vitest run tests/sim/engine.test.ts`
- **Run Headless GPU Tests (Parallel-Safe + NVM Auto-Resolved):** `bash scripts/test-gpu.sh` (or `npm run test:gpu`)
- **Launch Headless Windows Chrome for Live WebGPU CDP (Port 9222):** `bash scripts/headless_chrome_debug.sh` (requires `BypassSandbox: true` if launched by an agent)
- **Export Lesson JSON Corpus:** `npm run export:lessons`
- **Headless Multi-Seed Preset Measurement:** `npm run measure -- --preset <id> [--V 6,8] [--T 0.25,0.65] [--seeds 1-3] [--warm 400] [--window 600] [--probes <labels>] [--voltmeter L:ax,ay,bx,by] [--ammeter L:x0,y0,x1,y1] [--counter L:x0,y0,x1,y1] [--bz x,y] [--world k=v] [--material M.key=v] [--paint M:x0,y0,x1,y1] [--open-switch --post <n> --trace <steps>] [--json]` (read-only; reports seed-mean probe statistics and open-switch transients; `--help` for details)
- **Implementation Ladder DAG CLI (Phase-Agnostic):** `npm run ladder` (`status | ready | next | validate | brief <ID> | prompt <ID> | copy <ID> | export-slice <ID> | pack for elephant [phase <ID>] | scaffold <ID> "<Title>" | start <ID> | done <ID> | status-set <ID> <STATUS> | note <ID> "<text>"`) or `/ladder` slash command (`/ladder get dag`, `/ladder get implementable nodes`, `/ladder get prompt for phase <ID>`, `/ladder execute phase <ID>`, `/ladder pack for elephant [phase <ID>]`, `/ladder goldfish <ID>`, `/ladder drift <ID>`, `/ladder add phase <ID> ...`)
- **External Elephant Context Pack Generator:** `npm run elephant:pack -- [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--include-spec] [--clip]` (writes `artifacts/elephant-pack-latest.md`)
- **WSL2 Git Sandbox Guardrail:** Always use `git --no-optional-locks` (or `GIT_OPTIONAL_LOCKS=0`) for read-only git commands (`status`, `log`, `diff`) so `.git/index.lock` never fails on sandboxed or read-only mounts.
- **Launch Local/LAN Server:** `npm run serve:lan`
- **Query Server Info/IP:** `npm run server:info`
- **Sync CodeGraph & Graphify Knowledge Graphs:** `npm run graph:sync`
- **Regenerate Graph Docs (WGSL / Lesson / DOM / Module-Contract indexes):** `npm run graph:docs` (writes `docs/generated/WGSL-INDEX.md`, `LESSON-INDEX.md`, `DOM-INDEX.md`, `MODULE-CONTRACTS.md` — the layers CodeGraph does not index, which Graphify ingests; the pre-commit hook runs it)
- **Install Versioned Git Hooks:** `npm run hooks:install` (sets `core.hooksPath = scripts/git-hooks`). `pre-commit` regenerates `docs/generated/*.md` and `graphify-out/GRAPH_REPORT.md` from the working tree and stages them, so the committed report matches the commit; `post-checkout` / `post-merge` / `post-rewrite` refresh the local CodeGraph and Graphify indexes in the background and restore the committed report so the tree stays clean. Bypass with `GRAPH_HOOKS_SKIP=1`. Semantic (LLM) extraction of changed docs stays manual: `/graphify . --update`.
- **Query Native CodeGraph Index Status:** `npm run graph:status`
- **Audit Module Contract Headers:** `npm run headers:audit` (checks every `@module` header in `src/`, `scripts/`, `feasibility/`, `bench/`: format, required tags, `@see` targets, EARS invariants, stale `@scope` symbols; also enforced by `tests/scripts/audit-headers.test.ts`)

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
- **Sequential `mapAsync` Readbacks**: Do not fire parallel `staging.mapAsync(GPUMapMode.READ)` calls via `Promise.all` on Dawn; perform buffer readbacks sequentially.
- **Non-Spinner Test Reporter**: `vitest.gpu.config.ts` must use `reporters: ['basic']` to prevent task log flooding.
- **Concurrency-Resilient Test Assertions**: In unit tests verifying performance, never assert tight wall-clock thresholds below $0.15\text{ ms}$. Multi-worker CPU scheduling introduces $30\text{--}50\,\mu\text{s}$ of jitter per call. Assertions must provide a minimum 3x–5x headroom over nominal or compare relative ratios.
- **Typed Array Property Caching**: In inner hot loops (`applyCapture`, `depositCurrent`, `relaxDirichletPhi`), always cache typed array buffer references in local variables (`const occ = t.slotOccupant; const cap = t.spotCapacity;`).
- **Parallel Multi-Agent GPU Serialization (`scripts/test-gpu.sh`)**: In parallel subagent workflows, always execute headless Dawn GPU tests via `bash scripts/test-gpu.sh` (or `npm run test:gpu`). It acquires an exclusive `flock` mutex (`/tmp/electron-canvas-gpu.lock`) to prevent concurrent `/dev/dxg` adapter contention.
- **Subagent WebGPU Tooling (`EnableMCPTools: true`)**: When defining custom subagents, set `EnableMCPTools: true` and `EnableWriteTools: true` so spawned agents can invoke `electron-canvas_wgsl-tools`, Chrome DevTools, and Playwright.

## 7. Local Network Server & IP Querying Protocol
- The application can be served to local network devices using `npm run serve:lan` (or `node scripts/serve.js --lan`). It binds to `0.0.0.0` (default port `8124`) and writes runtime metadata to `.server-info.json`.
- When asked for server IP/port or status, inspect `.server-info.json` or run `npm run server:info` (`node scripts/server-info.js`) and report the active process PID, port, local URL (`http://localhost:<port>/`), and active LAN URLs.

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

## 9. Multi-Agent & WebGPU Debugging Protocol
- **Telegraphic Output Protocol (Chat & Subagent Reports Only)**: Keep chat responses, tool summaries, and subagent handoffs terse and telegraphic (omit pleasantries and filler; report <file>:<line> -> <change> -> <verification>). Never use telegraphic compression inside code comments, EARS @invariants, docs/adr/*.md, or lessons/*.json.
- **Subagent Tool & MCP Inheritance**:
  - Prefer `invoke_subagent` with `TypeName: "self"` for implementation and GPU debugging tasks so the subagent inherits all MCP servers, write tools, `run_command`, and project rules automatically.
  - `TypeName: "webgpu-debugger"` is **read-only + MCP**: it can call `electron-canvas_wgsl-tools`, Chrome DevTools, and Playwright, but has **no `run_command` or file-edit tools**.
- **Tri-Layer Context Routing Protocol** (mandatory for both lead agents and `TypeName: "self"` subagents):
  The two graphs are split by file type, with no overlap. **CodeGraph owns every file type it indexes** (`.ts`, `.tsx`, `.js`, `.mjs`, `.cjs`; check `npm run graph:status`) and updates in real time through its file watcher. **Graphify owns only the delta**: everything CodeGraph does not index. Graphify is refreshed only at commit time and at the end of a task, so it must never be the source of truth for code. `.graphifyignore` enforces the split; when CodeGraph gains a language, add it there.
  1. **Code (`CodeGraph` MCP) — always first for anything in a code file:** call `codegraph_explore` / `codegraph_context` before reading whole `.ts` files to trace symbols, callers, callees and test blast radius across `src/ui/` -> `src/webgpu/` -> `src/sim/` and `tests/`. Its results reflect the working tree as of about a second ago. In cloud/CI environments without the `codegraph` MCP server (e.g., Google Jules), run `npx codegraph init && npx codegraph explore "<symbol>"` via CLI.
  2. **Non-code knowledge (`Graphify`) — design intent, specs and data:** read `graphify-out/GRAPH_REPORT.md` and query `graphify-out/graph.json` for ADRs, `docs/*.md` (ladder, UI/UX spec, `KNOWN-INCONSISTENCIES.md`, architecture), `AGENTS.md`, agent skills, configs, shell scripts, and the generated indexes in `docs/generated/`: `MODULE-CONTRACTS.md` (every module's `@scope` / `@anti-scope` / `@invariants` with links to the ADRs it cites), `LESSON-INDEX.md` (presets and storyboard steps as applied), `WGSL-INDEX.md` and `DOM-INDEX.md`. These indexes name code paths; open those paths through CodeGraph, never through Graphify. Within a task Graphify may lag the working tree, so treat it as the state at the last commit.
     - **Structural refresh** (headings, links, generated indexes; free) runs automatically in the `pre-commit` hook (`npm run graph:sync` by hand).
     - **Semantic refresh** (LLM concept extraction and cross-document `INFERRED` edges) is manual. At the end of any task that changed docs, run `/graphify . --update`; it re-extracts only the changed non-code files.
  3. **Embedded WGSL Shader Inspection (`electron-canvas_wgsl-tools` MCP)**: Neither Graphify's nor CodeGraph's Tree-sitter parser indexes WGSL inside TypeScript template literals (`WGSL_STRUCTS`, `WGSL_FIELDS`, `WGSL_PUSH`, `WGSL_PUMP`, `WGSL_BONDS`). `docs/generated/WGSL-INDEX.md` (generated by `npm run graph:docs`, ingested by Graphify) gives the graph each module's composition, entry points, bind-group layout, structs with offset comments, constants and composed storage-buffer count; for compilation and exact layouts always pair graph queries on `src/webgpu/` with `validate_and_reflect_wgsl`, `describe_buffer_layout`, and `compile_wgsl_dawn`.
- **WebGPU Debugging Stack for Spawned Agents**:
  1. Fast WGSL Static & Dawn/Tint Compilation (`electron-canvas_wgsl-tools` MCP): `validate_and_reflect_wgsl`, `describe_buffer_layout`, `compile_wgsl_dawn`.
  2. Headless Dawn Compute & Render Verification (`bash scripts/test-gpu.sh`).
  3. Live Browser WebGPU Inspection (`electron-canvas_chrome-devtools` & `electron-canvas_playwright-webgpu` MCP).

## 10. Known Context Drift
Some ADRs, file headers, comments and rules may have historical context drift. Before trusting any doc claim that conflicts with the code, check `docs/KNOWN-INCONSISTENCIES.md`. The code and passing tests win over prose.

## 11. On-Demand Documentation & Graph Index
<!-- CODEGRAPH:START -->
- **Native Symbol & Call Graph (`CodeGraph`)**: Use `codegraph_explore` / `codegraph_context` (or `npx codegraph init && npx codegraph explore "<query>"` in cloud/CI environments) to trace live TypeScript callers, callees, and symbol source across `src/` and `tests/`.
<!-- CODEGRAPH:END -->
- **Knowledge Graph Report (`Graphify`, non-code only)**: `graphify-out/GRAPH_REPORT.md` for ADR / spec / ladder / lesson / shader / DOM / module-contract communities and their cross-document links, as of the last commit. Use CodeGraph, never this report, for code.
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
  - Goldfish reviewers write findings to `.agent/tmp/phase-<ID>-goldfish.md` and edit nothing. The elephant resolves each finding (FIX / DEFER / REJECT) via `ladder note`, and the worker then starts in a new session.
  - `docs/UI-UX-SPEC.md` (`v2.2`): Pixel-exact `1920x1080` shell layout, `#teacher-drawer`, HUD `safeRect`, 6-tier `PointerArbiter`, and `screenToGrid` / `gridToScreen` affine contracts.
  - `docs/logs/` (`ELEPHANT-LOG.md`, `GOLDFISH-LOG.md`, `WORKER-LOG.md`, format in `README.md`): append-only friction logs. Every agent appends the friction it meets to its role's log in the standard entry format, at least one entry per task; the elephant triages them into skill, directive and tool fixes (`docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §7).
  - `docs/mockups/ui-v2-mockup.html`: Interactive reference mockup with `#selftest` (66 synthetic-event assertions).
- **WSL2 Git Sandbox Guardrail**:
  - Always pass `--no-optional-locks` (or `GIT_OPTIONAL_LOCKS=0`) on read-only git commands (`git --no-optional-locks status`, `git --no-optional-locks log`, `git --no-optional-locks diff`) so `.git/index.lock` never fails in sandboxed WSL2 environments.
- **DAG CLI (`scripts/ladder.ts`) & Elephant Context Generator (`scripts/elephant-pack.ts`)**:
  - `npm run ladder status` (or `npm run ladder -- get dag`): Print the dynamically sized DAG status table (`ID`, `Status`, `Upstream Deps`, `Downstream`, `Title`), status counts, and ASCII dependency edges.
  - `npm run ladder:ready` (or `npm run ladder -- get implementable nodes`): List all unblocked non-`DONE` phases ready for execution and all blocked phases with their unresolved upstream IDs.
  - `npm run ladder:validate` (or `npm run ladder validate`): Validate that every phase block has all required sections, all dependency references resolve cleanly, and the graph has zero dependency cycles.
  - `npm run ladder:next` (or `npm run ladder next`): Identify the active `IN_PROGRESS` or first unblocked `READY` phase and print its full 1-hop context brief and prompt.
  - `npm run ladder brief <ID>` / `npm run ladder prompt <ID>` / `npm run ladder copy <ID>`: Print the 1-hop context brief + specification + agent prompt (or standalone prompt) and copy to clipboard via `clip.exe` on WSL2 (pass `--no-clip` to skip clipboard copy).
  - `npm run ladder -- export-slice <ID>`: Write isolated 1-hop phase slice to `.agent/tmp/phase-<ID>-slice.md` for zero-assumption Goldfish review.
  - `npm run ladder -- scaffold <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]`: Deterministically insert a new phase into the `## Master Execution Matrix` and body of `docs/IMPLEMENTATION-LADDER.md`, update upstream/downstream links, and run `validateLadder()`.
  - `npm run elephant:pack -- [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--include-spec] [--clip]` (or `npm run ladder -- pack for elephant [phase <ID>]`): Generate self-contained External Elephant context artifact at `artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`.
  - `npm run ladder start <ID>`: Mark phase `<ID>` as `IN_PROGRESS` in `docs/IMPLEMENTATION-LADDER.md`.
  - `npm run ladder done <ID>`: Mark phase `<ID>` as `DONE` in `docs/IMPLEMENTATION-LADDER.md` and promote newly unblocked downstream phases to `READY`.
  - `npm run ladder status-set <ID> <READY|IN_PROGRESS|BLOCKED|DONE>`: Explicitly set phase `<ID>` status.
  - `npm run ladder note <ID> "<text>"`: Append `* **[Handoff Note]:** <text>` under `Missing Information / TODOs` of phase `<ID>` in `docs/IMPLEMENTATION-LADDER.md`.
- **Harness-Agnostic `/ladder` Command & Skills (`.agent/workflows/ladder.md`, `.agent/skills/external-elephant-ladder/SKILL.md`, `.agents/plugins/electron-canvas/skills/ladder/SKILL.md`)**:
  Whenever the user invokes `/ladder <arguments>` in any agent harness:
  1. **Read-Only Queries** (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`): Run `npx tsx scripts/ladder.ts <arguments> --no-clip`, output the CLI result **verbatim**, and **STOP** without modifying any repository files.
  2. **Execution Command** (`execute [phase] <ID>` or `implement [phase] <ID>`): Run `npx tsx scripts/ladder.ts start <ID> && npx tsx scripts/ladder.ts get brief for phase <ID> --no-clip`, execute the phase implementation prompt, run its verification gate, and upon passing run `npx tsx scripts/ladder.ts done <ID>`.
  3. **State Updates** (`mark [phase] <ID> [as] <STATUS>`, `done <ID>`, `start <ID>`, `add note [to] [phase] <ID> "<text>"`): Run `npx tsx scripts/ladder.ts <arguments>` and display the confirmation output.
  4. **Artifact Pack, Scaffolding & Goldfish/Drift Audits** (`pack for elephant [phase <ID>]`, `add phase <ID> ...`, `goldfish <ID>`, `drift <ID>`): Follow `.agent/workflows/ladder.md` and `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`.
