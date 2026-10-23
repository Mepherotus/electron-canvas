# Known Inconsistencies & Post-Reset Backlog

> Written 2026-10-24 immediately before the git history reset (baseline commit `1b7ef29`, backed up outside the repo).
> **Code and passing tests win over prose.** Items below are known drift found by scripts and a read-only commit audit. This is NOT a complete audit (see "Not audited").
> Once an item is fixed, delete its line. When the file is empty, delete the file and the pointer in AGENTS.md section 6.

## A. Contradicted / stale guidance (highest risk)
| # | Where | Problem | Suggested fix |
|---|-------|---------|---------------|
| A1 | `docs/adr/0010-*.md` | Describes `WALL_RESTITUTION=0.55`, optical phonon drag and boundary core repulsion as accepted; its "Rejected Alternatives (Do Not Repeat)" lists elastic reflection, which the engine now implements (commit 257a037). Status was set to DISPUTED at reset time. | Write a successor ADR (elastic walls, conservative lattice coupling) and mark 0010 `Superseded by`. |
| A2 | `src/sim/forces.ts` header (l.3, l.9) and `src/sim/engine.ts` header (l.8) | `@scope` / `@invariants` still require phonon drag and boundary core repulsion. | Rewrite headers to match the code. |
| A3 | `src/sim/forces.ts` | Zombie exports never used in `src/`: `WALL_RESTITUTION`, `WALL_TANGENT_TRANSFER`, `PHONON_KNEE_SPEED`, `PHONON_DRAG_RATE`, `phononDragForce`, `boundaryCoreForce`, `BOUNDARY_CORE_SCALE`. | Delete them and the tests that only keep them alive (`tests/sim/forces.test.ts`, `tests/e2e/tier1-features.test.ts`, `tests/e2e/tier2-boundaries.test.ts`). Do not weaken other assertions. |
| A4 | `dampedWall = world.coreRadius > 0.3001` | Hidden dual mode ("legacy" vs emergent core) keyed on a magic number, named after a removed concept. Spans `src/sim/{bondDynamics,bonds,engine,forces}.ts`, `src/webgpu/stages/{bonds,push}.ts`, `src/webgpu/state.ts:349,649`, `src/webgpu/renderer.ts:235`, `src/webgpu/stages/pump.ts:157` ("legacy mode" deadband). Related "legacy" comments: `src/sim/bonds.ts:104`, `src/sim/psu.ts:254`, `src/ui/probes.ts:55`. | Decide: keep a named explicit mode flag, or delete the legacy branch. Needs a physics decision. |
| A5 | `relaxCoupling` default | `engine.ts` and `ui/app.ts` use 0.02; `src/sim/poisson.ts:182,200` and `src/ui/app.ts:890,1895` still default to 0.20; `ui/experiments.ts:597` uses 0.05. Rules say alpha <= 0.05, default 0.02. | One exported constant, used everywhere. |
| A6 | Fermi pressure `0.60` | AGENTS.md and rules call it the "maximum CFL-stable acoustic constant"; no derivation exists in code or commits. CPU engine uses `kDeg * excess * drhoDx` while WGSL `src/webgpu/stages/push.ts:~487` uses `fermiPressure * (-localRho) * drhoDx`; CPU/GPU parity unverified. | Derive or relabel as an empirical choice; verify parity with a test. |
| A7 | Docs vs ADR index | `README.md` linked ADR-0008/0010 under wrong titles (links removed at reset). The README's "emergent resistance" and "emergent inductance" claims have no ADR. | Write the missing ADRs or link the design spec. |
| A8 | Rules duplicated | Root `AGENTS.md` and `.agents/plugins/electron-canvas/rules/AGENTS.md` repeat the same laws with hard-coded numbers (40/6 SOR sweeps, alpha 0.02, 0.60, 16 ribbons). | Keep one canonical file; point to constants by name. |

## B. Code-quality violations of project rules
| # | Where | Problem |
|---|-------|---------|
| B1 | `src/sim/forces.ts:229`, `src/sim/pump.ts:434,463`, `src/webgpu/layout.ts:252`, `src/webgpu/state.ts:349,649` | `(nuclei as any).contactShielded`: untyped ad-hoc property. Violates "zero any". Add a typed field to the nuclei type. |
| B2 | `src/ui/tooltips.ts:38,41` | `as any` for `closest`. |
| B3 | commit `612dcc0` | Message claims `any` was eliminated; 8 remain. (History is reset, kept here as a warning.) |

## C. Overclaiming commit history (history is now replaced; facts to distrust)
- `257a037` "remove ad-hoc energy sinks": call sites removed, symbols not; silently changed `relaxCoupling` default 0.20 to 0.02; `thermostat.ts` / `push.ts` removal not fully traced.
- "reverse deadband removed" was claimed twice (`0301a1c`, `40b9dc3`); `webgpu/stages/pump.ts:157` still has a legacy deadband mode.
- `1b7ef29` bundled thermometer probes, serve.js rewrite, lesson edits and ~1100 lines of adversarial tests in one commit.

## D. Portability / publication items
| # | Where | Problem |
|---|-------|---------|
| D1 | `.agents/plugins/electron-canvas/mcp_config.json` | Absolute `/home/<user>/...` paths replaced by paths relative to the repo root at reset. **Verify your MCP host resolves them from the workspace root**; otherwise tools fail to start. |
| D2 | `scripts/headless_chrome_debug.sh:4` | Hard-coded `/mnt/c/Program Files/Google/Chrome/Application/chrome.exe` (WSL2-specific). Allow override via env var. |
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
1. Run `knip` (dead exports) and fix A3/B1 with the type system doing the checking (`npm run typecheck`).
2. Close A4/A5/A6 with one decision session (they change physics defaults), then update ADRs and headers in the same commits.
3. For section E, audit one module at a time with a single read-only agent per module and ask it to report only mismatches, referencing this file.
4. Add a test that fails on: absolute `/home/` paths, `Accepted` ADRs naming symbols that no longer exist, and missing SPDX headers.
5. Cold-read check: have a fresh agent answer ~20 questions from the repo alone (wall behaviour, pump deposition, Joule heat path, damping terms, Poisson schedule, stage order) and compare with the code.
