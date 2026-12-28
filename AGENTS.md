# AGENTS.md — Electron Canvas

Rules for every agent on every turn. Role rules: `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,goldfish,worker}-contract.md`. Other commands: `docs/AGENT-COMMANDS.md`. Doc index: `docs/llms.txt`. Where a doc conflicts with the code, check `docs/KNOWN-INCONSISTENCIES.md`; code and passing tests win. Keep chat and handoffs telegraphic (`file:line -> change -> verification`), never code comments, `@invariants`, ADRs or lesson text.

## 1. Commands
- **Verify:** `npm run typecheck && npm test` after every step. Add `bash scripts/test-gpu.sh` when `src/sim/` or `src/webgpu/` changes, `npm run headers:audit` when `@module` headers change, `npm run export:lessons` when lessons change, `npm run build` when entry points change. One test: `npx vitest run <file>`. Log test runs to a file, never through `tail`, so a failure keeps its name.
- **Local-only suites:** Full `npm run test:gpu`, `npm run test:long` (~18–22 min GPU-only storyboard suite on Dawn `llvmpipe`) and `npm run test:long:rtx` (the 123-job default suite on RTX Chrome, ~17–18 min / ~1,003–1,087 s measured at `EC_RTX_WORKERS=8`, gate `<= 1,100 s`; named subsets such as `test:long:rtx:rc` ~6.7–7.3 min / ~402–435 s, gate `<= 450 s`, `test:long:rtx:mosfet` ~2.5 min / ~151–158 s, gate `<= 380 s`, and `test:long:rtx:l04` run separately) remain local-only. No gate run exceeds 20 minutes: phase gates use `timeout 20m npm run test:long:rtx` or a named subset, never the full `llvmpipe` `test:long`. `PERF-1` measured gate timings on an idle 4c/8t host (report host `loadavg` alongside gate timings): `npm test` ~36 s (gate `<= 44 s`), `npm run test:gpu:ci` ~88 s (gate `<= 100 s`), `bash scripts/test-gpu.sh` ~230 s (gate `<= 240 s`). CI (`.github/workflows/ci.yml`) runs typecheck, `npm test`, `ladder:validate`, `graph:docs -- --check`, `roadmap -- --check`, the `lessons/` diff, `build`, and `npm run test:gpu:ci` via headless Dawn + Mesa `llvmpipe` (`gpu-smoke`).
- **Measure:** `npm run measure -- --preset <id> [--engine gpu] [--backend dawn|chrome] [--step <n>]`; `--help` lists options. GPU-only (`--engine gpu` is the default and remains accepted as a no-op; `--backend dawn` is the default).
- **Browser (Intel 9222):** `npm run browser:up` | `browser:down` | `browser:status` manage the detached Intel Chrome on `127.0.0.1:9222` (`C:\temp\ec-browser-intel`, lock key `browser-intel`) and on-demand `serve.js --local-only` on `127.0.0.1:8124` (reusing an active `8124` server; `scripts/headless_chrome_debug.sh` stays as a manual fallback). Both `browser:*` and host checks need `BypassSandbox: true`.
- **Ladder:** `npm run ladder status|ready|validate`, `npx tsx scripts/ladder.ts --help`; add `--no-clip` to any command that copies. Change phase state only through the CLI.
- **Git (WSL2):** read-only commands use `git --no-optional-locks` (or `GIT_OPTIONAL_LOCKS=0`), so `.git/index.lock` never fails on read-only mounts.
- **Antigravity sandbox:** no host network, PIDs or `~/.local` (so no `~/.local/bin/agy`), and `.git/` is read-only. Host servers, CDP, `graphify`, `agy`, `git add`, `commit` and `stash` need `BypassSandbox: true`.

## 2. Repo Map
- Read `src/sim/AGENTS.md` or `src/webgpu/AGENTS.md` before editing those directories.
- Imports point inward only: `src/ui/ -> src/webgpu/ -> src/sim/`. `src/sim/` never imports `src/webgpu/`, `src/ui/`, DOM APIs or `webgpu`; `src/webgpu/` never imports `src/ui/` (shared render types and `packRenderUniforms`: `src/webgpu/renderContracts.ts`).
- `src/webgpu/`: the only time-stepping engine (ADR-0021): WGSL compute stages, zero-readback render passes.
- `src/sim/`: shared schema and setup (no time-stepping solver; ADR-0021).
- `src/ui/`: browser shell, session controller, probes, HUD. Keep `SimulationSession`, `flipBatteryPolarity` and `mountApp` exported from `src/ui/app.ts`.
- `lessons/`: generated from `src/ui/experiments.ts`; edit the TypeScript, never the JSON.
- `tests/`: Vitest (`sim`, `ui`, `webgpu`, `gpu`, `scripts`, `long`). `bench/`: throughput runners. `scripts/`: tooling. `docs/`: `architecture.md`, `adr/`, `UI-UX-SPEC.md`, `ladder/` (`INDEX.md` + `phases/*.md`).
- Coordinates are continuous and y-up: `j = 0` is the bottom row; cell `(i, j)` spans `[i, i+1) x [j, j+1)`.

## 3. Code Invariants
- **Headers:** every source file opens with `// SPDX-License-Identifier: AGPL-3.0-only` on line 1 (line 2 immediately after `#!...` for shebang scripts), followed by `/** @module <repo-relative path> — <description>`, `@scope`, `@anti-scope`, `@invariants` (one line each: `- WHEN … THE <module> SHALL …`), one `@see <relative path>` per line. Read it before editing. A change that alters a contract updates the header in the same step.
- **ADRs:** never rewrite; append `## Amendment (<Month YYYY>) — <topic>` and say what it supersedes. Cite the symbol and file of a tuned constant, not its value.
- **Operator locality:** `push`, `bondEvents`, `pump`, `deposit`, `advanceE` and `thermostat` read only local fields, particle state and site materials (carve-out: the 1-workgroup `solveTheveninDrive` boundary-circuit scalar reduction in `src/webgpu/stages/fields.ts` reduces collocated exterior bridge EMF in VRAM with zero CPU readback).
- **Zero readback:** no GPU-to-CPU staging readback in playback. Diagnostics reduce in VRAM and are sampled through double-buffered staging (ADR-0017).
- **WGSL layout:** `vec3`/`vec4` align to 16 bytes; every struct field carries an offset and size comment; uniform dynamic offsets align to `minUniformBufferOffsetAlignment` (256); uniform array stride is a multiple of 16.
- **Dawn limits (ADR-0020):** at most 256 invocations per workgroup, 16 KB `var<workgroup>`, 8 storage buffers per shader stage.
- **Fixed point:** deposition uses `atomic<i32>` with `CHARGE_SCALE` and `FORCE_SCALE` (ADR-0007). Divide by the same scale on read.
- **Hot paths:** cache typed-array references in locals; no per-step heap allocation or material-table branching in `relaxDirichletPhi` or per-particle loops.
- **Assets:** relative `./` paths only; persistence is URL hash, `localStorage` and `IndexedDB`, so `file://` works offline.

## 4. Physics
- **Verification (ADR-0021):** discrete conservation, then closed-form or manufactured solutions, then GPU self-convergence. Tier 1 tests are geometry-minimal micro-scenarios with no lesson presets. Tier 2 contracts cover only lessons on the new architecture in trusted regimes; others get smoke checks or a deferred contract.
- **Stability (`checkStability`, `src/sim/world.ts`):** check before changing grid or `dt`: `1/dx` integer `>= 2`, `dt < dx / v_max`, `dx <= lambda_D`, `omega_p * dt <= 0.2`, and for FDTD `c * dt * sqrt(2) / dx <= 1`.
- **Fields:** `Ex`, `Ey`, `Bz` evolve by 2D Maxwell FDTD with 1st-order Mur ABC + 4-Yee-cell open-boundary `Bz` sponge on open edges and a parameter-free pad-buffered continuous Thevenin boundary closure (`solveTheveninDrive` / `applyBridgeDrive` in `src/webgpu/stages/fields.ts` + post-`halfB` `PadReservoirStage` in `src/webgpu/stages/pump.ts`). `phi` relaxes as a read-only diagnostic 4-color 9-point Mehrstellen gauge solve over `rho_total` (pure-Neumann mirror edges with `phi[0] = 0` on open boundaries, homogeneous Dirichlet `0` on conducting boundaries, zero interior `nodeElectrodeId` pins, zero feedback into `E`).
- **Emergent behaviour:** holes are empty valence slots (`slotOccupant == -1`, ADR-0005). Inductance comes from the coil's own `Bz` flux; resistance and Joule heat rejection come from electron-lattice dipole scattering together with the single global `WorldSettings.heatExchangeRate` Dunkel–Hänggi optical-phonon/Umklapp bath (`ADR-0010` November 2026 amendment). Back-EMF may exceed the source voltage.
- **Fermi pressure:** `DEFAULT_WORLD.fermiPressure = DEFAULT_FERMI_PRESSURE` (free-electron pair energy normalized by walkable dual area `A_g`); tests whose premise is no Fermi force set `fermiPressure: 0` in their own scene.
- Details: `pic-semiconductor-physics` skill.

## 5. UI
- Clamp canvas DPR to 2.0. Touch targets are at least 48 × 48 px (unconditional on coarse pointers and `<= 768 px` phone viewports; fine-pointer desktop carve-out per `docs/UI-UX-SPEC.md` §3.1). Layout contract: `docs/UI-UX-SPEC.md`. View the app on `http://127.0.0.1:8124/` with cleared storage; never clear `localhost:8124`, which holds the owner's canvases.

## 6. Headless Dawn & Tests
- Pin the `GPU` from `create([])` in module scope until after `device.destroy()` (ADR-0012). Standalone Node entry points call `Object.assign(globalThis, globals)` first; ad-hoc Dawn scripts use `getTestDevice()` / `releaseTestDevice()`, drain `await device.queue.onSubmittedWorkDone()` every `<= 100–200` steps, end with `process.exit(0)`, and run under `timeout` inside `flock /tmp/electron-canvas-gpu.lock` (prefer the RTX Chrome bundle for `> 500`-step sweeps).
- Run Dawn through `scripts/test-gpu.sh` (holds an exclusive `flock`); `scripts/mutation-runner.mjs` holds the same lock once around its Dawn pool. `vitest.gpu.config.ts` keeps `reporters: ['basic']`.
- Headless Dawn here is `llvmpipe`, a CPU renderer; never quote its timings as GPU performance.
- Tests assert behaviour, not prose; when a test must read a comment, it matches key phrases only.

## 8. Never
- Bypass a failing test, linter or typecheck by weakening config, or delete conservation assertions (`totalCharge()`, energy, momentum, Gauss's law). No `any` in production code.
- Violate a module's `@anti-scope`, or rewrite a pattern tagged `@see docs/adr/...` without reading that ADR.
- Add a CPU/GPU parity requirement, reintroduce a CPU time-stepping solver, or close a physics gap because its CPU comparison was retired (ADR-0021).
- Commit Empirical / Golden-Value Output Snapshots of Coupled Simulations in a file, test constant or gate; deterministic initial-buffer bytes during a setup refactor are allowed.
- Damp total `E` toward `-grad(phi)`, clamp `phi` to rails or `rho` to ranges, or truncate continuous potential kernels with hard cutoffs.
- Snap or teleport particle coordinates, or apply ad-hoc velocity kicks, during bond freeing, hopping or interface release.
- Model holes as particles; use lumped `V = L dI/dt`; add ad-hoc or per-material Drude collision-rate knobs (the single global `WorldSettings.heatExchangeRate` Dunkel–Hänggi bath in `ADR-0010` is the sole permitted thermal coupling).
- Sniff global topology (`hasDiode`, `isReverseBias`, P/N centroids) or use wire-snatching replenishment (`markLeadReachable`) in a microscopic stage.
- Place Dirichlet PSU contacts over an inductor's core; coil cores stay hollow `Vacuum`.
- Let a Dawn `GPU` be collected while a `GPUDevice` lives, enqueue `> 200` headless Dawn steps without `await device.queue.onSubmittedWorkDone()`, leave an ad-hoc Dawn script without `releaseTestDevice(); process.exit(0);` + `timeout` inside `flock`, or run `staging.mapAsync` in parallel (`Promise.all`).
- Write wall-clock assertions tighter than 0.15 ms; give timing tests 3x–5x headroom.
- Count an `INVALID` mutant as killed, or mark a phase with `docs/audits/<ID>-mutants.json` DONE without a passing hardened report.
- Run LLM Graphify extraction from Claude (`npm run graph:semantic`, `graphify extract`, `graphify label`, `/graphify --update`, `/graphify-update`); Antigravity owns it. Never pass `--force` to `graphify update`.

## 9. Navigation
- **Orient:** before any search, read `graphify-out/GRAPH_REPORT.md`, then `graphify query "<topic>" --budget <N>`, `explain`, `path`, `affected`. No broad `grep` / `rg` / `find` across `src/`. `docs/generated/` indexes WGSL, lessons, DOM ids and module contracts.
- **Read code:** `codegraph_explore` before opening `.ts` files. Pass `projectPath` in Antigravity. Without the MCP server: `npx codegraph explore "<symbol>"`.
- **WGSL:** shaders live in template literals. Use `wgsl-tools` (`validate_and_reflect_wgsl`, `describe_buffer_layout`, `compile_wgsl_dawn`) or `npx tsx scripts/wgsl-check.ts`.
- **Graphify scope:** the ladder, `docs/audits/`, `docs/logs/`, agent instructions and skills are excluded; read them directly.
- **Daemon:** at session start run `npm run graph:daemon:status` and start it if `STOPPED`. Read-only sessions skip the start.
