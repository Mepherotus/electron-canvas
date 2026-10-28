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
- **Launch Local/LAN Server:** `npm run serve:lan`
- **Query Server Info/IP:** `npm run server:info`

## 2. Architecture & Directory Routing
- `src/sim/`: 2D PIC plasma & semiconductor physics simulation core (Yee-grid Maxwell FDTD, particles, covalent bonds, Poisson solver).
  - **Poisson / Potential Relaxation**: The canonical solver is the **4-color 9-point isotropic Mehrstellen stencil** (2-color Red-Black is forbidden for 9-point stencils on GPU), with Dirichlet-pinned electrodes (`nodeElectrodeId > 0`), Dirichlet outer boundaries (`phi = 0`), and curl-preserving incremental coupling `-grad(phi - phiPrev)` (`alpha = 0.55` at electrode faces, `alpha = 0.0` in interior).
- `src/webgpu/`: WebGPU compute pipelines and zero-readback particle/field rendering passes.
- `src/ui/`: Didactic browser interface, camera controls, HUD overlay, ammeter/voltmeter probes, and RLE URL sharing.
- `lessons/`: Standalone JSON curriculum presets (`lessons/*.json`) and master registry manifest (`lessons/index.json`).
- `scripts/`: Local and LAN HTTP server (`serve.js`), process liveness checker (`server-info.js`), and network utilities.
- `tests/`: Unit and integration test suites using Vitest (`tests/sim/`, `tests/ui/`, `tests/webgpu/`, `tests/feasibility/`).
- `docs/`: Architectural specifications (`architecture.md`), 16 ADRs (`docs/adr/`), and LLM context manifests.
- `feasibility/`: Automated physical validity test suite validating macroscopic semiconductor and circuit benchmarks.
- `bench/`: WebGPU throughput benchmarking suite for Node (Dawn) and browser environments.

## 3. Global Invariants & Code Style
- Every source file header defines `@scope`, `@anti-scope`, and EARS `@invariants`. Read a file's header before editing it.
- **Strict TypeScript & Alignment**: Zero `any` in production code; all WGSL structs must include explicit 16-byte alignment comments.
- **Dual-Engine Parity**: CPU (`src/sim/`) and WebGPU (`src/webgpu/`) must maintain macroscopic statistical parity across all physics stages.
- **Strict Operator Locality**: Microscopic physics stages (`stagePush`, `stageBondEvents`, `stagePump`, `stageDeposit`, `stageAdvanceE`, `stageThermostat`) must depend strictly on local fields, local particle state, and local site materials. Global topology sniffing (`hasDiode`, `isReverseBias`, P/N centroid scanning) and wire-snatching lead replenishment (`markLeadReachable`) are forbidden.
- **Zero-Readback Rendering**: WebGPU render passes sample VBO/SSBO storage buffers directly without readbacks; CPU `World` steps in lockstep for probes.
- **Offline-First Portability**: All assets use relative paths (`./`); state persistence operates offline via URL hashes and `localStorage`.

## 4. The "Never" List (Hard Constraints)
- NEVER bypass failing tests, linters, or typechecks by weakening config rules or deleting physical conservation assertions (`totalCharge()`, energy/momentum conservation, Gauss's law). However, agents are explicitly authorized to replace obsolete heuristic assertions (`coreRadius <= 0.3001` branching, `qAccum / cEff`, `markLeadReachable` wire-snatching, `hasDiode`, and shader-text regex checks).
- NEVER violate a module's `@anti-scope` or rewrite a pattern tagged with `@see docs/adr/...` without reading the linked ADR first.
- NEVER model holes as moving particles; holes are empty valence bond slots (`src/sim/bonds.ts`, ADR-0005).
- NEVER allow a headless Dawn `GPU` instance to be garbage-collected while `GPUDevice` is active (ADR-0012).
- NEVER issue parallel `staging.mapAsync(GPUMapMode.READ)` calls on Dawn; readbacks must be sequential (ADR-0012).
- NEVER exceed 256 invocations per workgroup, 16 KB workgroup memory, or 8 storage buffers per shader stage in WGSL (mobile GPU ceiling, ADR-0011).
- NEVER damp total electric field $\mathbf{E}$ directly toward $-\nabla\phi$; always couple the curl-preserving incremental gradient $-\nabla(\phi - \phi_{\text{prev}})$ (`alpha = 0.55` at electrode faces, `alpha = 0.0` in interior) so Faraday induction ($\nabla \times \mathbf{E}_{\text{rot}} = -\partial_t \mathbf{B}$) is preserved.
- NEVER truncate continuous potential kernels (e.g. Gaussian nuclear cores) with hard step cutoffs; step discontinuities inject non-physical energy and break closed-box conservation.
- NEVER snap or teleport particle coordinates (`e.x`, `e.y`) across grid cells during bond freeing, hopping, or interface release; coordinate jumps violate discrete Esirkepov charge conservation ($\partial_t \rho + \nabla \cdot \mathbf{J} = 0$).
- NEVER set `DEFAULT_WORLD.fermiPressure` to a non-zero value globally (must remain `0` to preserve closed-box symplectic energy conservation in baseline tests); use `DEFAULT_FERMI_PRESSURE = 0.60` for interactive UI defaults and presets.
- NEVER place Dirichlet PSU contact terminals over an inductor's magnetic core; coil cores must remain hollow `Vacuum` for emergent $B_z$ flux evolution.
- NEVER write wall-clock unit test assertions tighter than $0.15\text{ ms}$ without accounting for multi-worker CPU scheduling latency.

## 5. Multi-Agent (`/teamwork-preview`) & WebGPU Debugging Protocol
- **Subagent Tool & MCP Inheritance**:
  - Prefer `invoke_subagent` with `TypeName: "self"` for implementation and GPU debugging tasks so the subagent inherits all MCP servers, write tools, `run_command`, and project rules automatically.
  - `TypeName: "webgpu-debugger"` is **read-only + MCP**: it can call `electron-canvas_wgsl-tools`, Chrome DevTools, and Playwright, but has **no `run_command` or file-edit tools**. Use it for shader analysis and live-browser inspection only; use `self` when tests must run or files must change.
  - Whenever calling `define_subagent` to create a custom subagent dynamically, set `EnableMCPTools: true` and `EnableWriteTools: true` so the spawned agent has access to WebGPU MCP servers and `run_command`.
- **WebGPU Debugging Stack for Spawned Agents**:
  1. **Fast WGSL Static & Dawn/Tint Compilation (`electron-canvas_wgsl-tools` MCP)**:
     - Call `validate_and_reflect_wgsl` to check entry points, `@workgroup_size <= 256`, and `storageBufferCount <= 8`.
     - Call `describe_buffer_layout` to verify 16-byte struct alignment, `vec3` padding traps, and TypeScript byte offset maps.
     - Call `compile_wgsl_dawn` to compile WGSL through the real headless Dawn (Tint) compiler and validate `createComputePipelineAsync` against mobile hardware ceilings (`256` invocations, `16 KB` shared memory, `8` storage buffers) with exact line/column diagnostics.
  2. **Headless Dawn Compute & Render Verification (`bash scripts/test-gpu.sh`)**:
     - Always run `bash scripts/test-gpu.sh [test-file]` (e.g. `bash scripts/test-gpu.sh tests/gpu/fields.test.ts`) inside the standard sandbox (`BypassSandbox: false`).
     - `scripts/test-gpu.sh` automatically resolves NVM's `node`/`npx` in non-interactive shells and acquires an exclusive `flock` mutex (`/tmp/electron-canvas-gpu.lock`) so parallel `/teamwork-preview` agents never collide on WSL2's `/dev/dxg` Dawn adapter.
  3. **Live Browser WebGPU Inspection (`electron-canvas_chrome-devtools` & `electron-canvas_playwright-webgpu` MCP)**:
     - Both MCP servers connect to Chrome on `http://127.0.0.1:9222`, which the **user** starts on the host via `scripts/headless_chrome_debug.sh` (agents cannot reach `/mnt/c` from the sandbox). If `list_pages` fails, ask the user to start it rather than retrying.
     - Agents may serve the app themselves inside the sandbox: `npm run serve` with `IsDaemon: true` (starts at port `8124` and auto-increments if busy; Windows Chrome reaches it at `http://localhost:<port>/`). With several agents serving at once, read the actual port from that daemon's own startup output, not from the shared `.server-info.json`. Stop the daemon when done.
     - Shader dumping is off by default. Only relaunch Chrome with `DUMP_SHADERS=1` when you need Tint HLSL/DXIL output, because it adds megabytes to `list_console_messages`. With it on, always filter by message type or page through results.

## 6. Known Context Drift (READ FIRST)
Some ADRs, file headers, comments and rules are known to be stale or contradicted by code. Before trusting any doc claim that conflicts with the code, check `docs/KNOWN-INCONSISTENCIES.md`. The code and passing tests win over prose.

## 7. On-Demand Documentation Index
Do not guess architectural behavior. Read `docs/llms.txt` for a complete index of technical specifications and Architecture Decision Records (`docs/adr/`).

<!-- REFACTOR-GUARDRAILS-2026-10 -->
## Architectural Refactoring & ADR Guardrails (October 2026)

### 1. Strict Layer Dependency Hierarchy
- Module imports MUST strictly point inward: `src/ui/` -> `src/webgpu/` -> `src/sim/`.
- `src/sim/` must never import from `src/webgpu/`, `src/ui/`, DOM APIs, or the Node `webgpu` package.
- `src/webgpu/` must never import from `src/ui/`. Shared camera/layer types and `packRenderUniforms` belong in `src/webgpu/renderContracts.ts`.

### 2. Synchronized ADR & Module Header Amendments
- Whenever a code change modifies behavior governed by `@invariants` / `@anti-scope` at the top of a `.ts` file or a document in `docs/adr/`, update BOTH in the same step:
  1. Update the `@invariants` comment block at the top of the modified `.ts` file so code and comments never contradict each other.
  2. Never delete historical context in `docs/adr/*.md`; append an `## Amendment (October 2026)` section at the bottom of the ADR explaining the new contract.

### 3. Mandatory Verification & Entry-Point Stability
- Run `npm run typecheck` and `npm test` after every step.
- Run `npm run test:gpu` whenever modifying `src/sim/` physics stages or `src/webgpu/` shaders.
- Preserve exports (`SimulationSession`, `flipBatteryPolarity`, `mountApp`) on `src/ui/app.ts` so `npm run build` (`esbuild src/ui/app.ts --bundle --format=esm --outfile=dist/app.js`) succeeds.
