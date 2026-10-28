# Known Inconsistencies & Post-Reset Backlog

> Written 2026-10-24 immediately before the git history reset (baseline commit `1b7ef29`, backed up outside the repo).
> **Code and passing tests win over prose.** Items below are known drift found by scripts and a read-only commit audit. This is NOT a complete audit (see "Not audited").
> Once an item is fixed, delete its line. When the file is empty, delete the file and the pointer in AGENTS.md section 6.

## Active First-Principles Consolidation (October 2026 — Supersedes Legacy Prose & Tests)
All references in ADRs, file headers, or tests to `coreRadius > 0.3001` regime gating, `vMeas = qAccum / cEff` charge-imbalance pumping, `markLeadReachable` wire-snatching, `hasDiode` / `isReverseBias` sniffing, legacy `e.pos` coordinate snapping in `stages/bonds.ts`, and uncancelled `-fR` nuclear reaction forces in `displacementOnly` mode are deprecated and superseded.

## A. Contradicted / stale guidance (highest risk)
| # | Where | Problem | Suggested fix |
|---|-------|---------|---------------|
| A4 | `dampedWall = world.coreRadius > 0.3001` | Hidden dual mode ("legacy" vs emergent core) keyed on a magic number, named after a removed concept. Spans `src/sim/{bondDynamics,bonds,engine,forces}.ts`, `src/webgpu/stages/{bonds,push}.ts`, `src/webgpu/state.ts:349,649`, `src/webgpu/renderer.ts:235`, `src/webgpu/stages/pump.ts:157` ("legacy mode" deadband). Related "legacy" comments: `src/sim/bonds.ts:104`, `src/sim/psu.ts:254`, `src/ui/probes.ts:55`. | Decide: keep a named explicit mode flag, or delete the legacy branch. Needs a physics decision. |
| A8 | Rules duplicated | Root `AGENTS.md` and `.agents/plugins/electron-canvas/rules/AGENTS.md` repeat the same laws with hard-coded numbers (40/6 SOR sweeps, alpha 0.02, 0.60, 16 ribbons). | Keep one canonical file; point to constants by name. |

## C. Historical commit notes (history is now replaced; context for remaining audits)
- "reverse deadband removed" was claimed twice (`0301a1c`, `40b9dc3`); `webgpu/stages/pump.ts:157` still has a legacy deadband mode (tracked under A4).

## D. Portability / publication items
| # | Where | Problem |
|---|-------|---------|
| D1 | `.agents/plugins/electron-canvas/mcp_config.json` | Absolute `/home/<user>/...` paths replaced by paths relative to the repo root at reset. **Verify your MCP host resolves them from the workspace root**; otherwise tools fail to start. |
| D3 | Licence | `LICENSE` and `package.json` switched to AGPL-3.0-or-later at reset. **Still TODO:** `SPDX-License-Identifier` header in every source file; visible "Source code" link in the UI (AGPL section 13, the app is network-served); dependency licence check (`npx license-checker --production`, root and `.agents/tools/wgsl-tools`); contribution policy (DCO vs CLA). |
| D4 | Git metadata | Author email `pd.entropy@gmail.com` is in commit metadata. Decide before going public (GitHub noreply address?). |
| D5 | GitHub-side residue | After the force-push, old commits may stay fetchable by SHA / via `refs/pull/*` until GitHub GC. Keep the repo **private** until a fresh clone cannot fetch an old SHA (old origin/main was `71f80ee3bc1458a590e534c9a3159ff0f09b66c7`; last pre-reset commit `1b7ef29c1e441c8fa09c30210c671be0fb1e9c91`). Delete Actions runs, releases, wiki, and close PRs. |

## E. Not audited (assume nothing about these)
- Line-by-line review of `src/sim`, `src/webgpu` (incl. WGSL struct offset comments vs real layout), `src/ui`, `tests/**`, `feasibility/**` for stale headers, comments, tolerances and test names encoding removed behaviour.
- `lessons/*.json` prose vs actual emergent behaviour.
- `docs/architecture.md`, `docs/llms.txt` and the three `SKILL.md` files: only link resolution was checked, not claims.
- `feasibility/results/` (29 generated files): probably stale; decide whether to track.
- Thermostat / V=0 equipartition claims of `257a037`.

## F. Suggested follow-up process (cheapest first)
1. Decide on A4 (`dampedWall = world.coreRadius > 0.3001` dual mode) and update headers/ADRs if changed.
2. Consolidate duplicated rules in A8 (`AGENTS.md` vs `.agents/plugins/electron-canvas/rules/AGENTS.md`).
3. For section E, audit one module at a time with a single read-only agent per module and ask it to report only mismatches, referencing this file.
4. Add a test that fails on: absolute `/home/` paths, `Accepted` ADRs naming symbols that no longer exist, and missing SPDX headers.
5. Cold-read check: have a fresh agent answer ~20 questions from the repo alone (wall behaviour, pump deposition, Joule heat path, damping terms, Poisson schedule, stage order) and compare with the code.

## Amendment (October 2026)
- All CPU (`src/sim/bonds.ts`, `src/sim/bondDynamics.ts`, `src/sim/pump.ts`, `src/sim/engine.ts`, `src/sim/forces.ts`) and WebGPU (`src/webgpu/stages/bonds.ts`, `src/webgpu/stages/pump.ts`, `src/webgpu/stages/push.ts`, `src/webgpu/stages/fields.ts`, `src/webgpu/stages/deposit.ts`, `src/webgpu/state.ts`) physics stages now read explicit resolved regime flags (`dampedWall`, `dirichletRelaxation`, `junctionBarriers`, `mirrorBoundaryCore`, `ribbonTransfer`, `wallRestitution`) rather than branching on raw `coreRadius > 0.3001`. Default resolution remains encapsulated in `resolveWorldSettings` (`src/sim/world.ts`) and `packSimFlags` / `unpackSimParams` (`src/webgpu/layout.ts`).
- Continuous particle phase-space coordinates (`e.pos`) are preserved without coordinate snapping in both `src/sim/bondDynamics.ts` and `src/webgpu/stages/bonds.ts`.
