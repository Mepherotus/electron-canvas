# Known Inconsistencies & Post-Reset Backlog

> Audited and updated 2026-11-02 against commit `a1d8b16` (previous audit: 2026-10-29, `618470b`). Open items reframed on 2026-11-06 for the CPU solver retirement (ADR-0021).
> **Code and passing tests win over prose.** Use this document to distinguish resolved legacy behavior from intentional backward-compatibility branches and minor documentation drift.

## 1. Resolved Inconsistencies (October 2026)

| Area | Historical Issue | Resolution in Live Code (CPU & WebGPU) |
|------|------------------|----------------------------------------|
| **Per-Frame `uploadPhi` Interior Overwrite** | `app.ts` called full `uploadPhi(cpuEngine.grid.phi)` every frame after `pollDiagnostics()` retired CPU lockstep, overwriting live GPU interior potentials (`phi`, `phiPrev`) with unrelaxed CPU values. | `SimulationSession` calls `cpuEngine.refreshElectrodes(false)` and `gpuEngine.uploadPhi(cpuEngine.grid.phi, true)` (`uploadElectrodePhi`), writing only `buffers.pinPhi` and setting `usePinnedPhi = 1` via full `writeParams()`. In `src/webgpu/stages/fields.ts`, `snapshotPhi` copies `phiPrev = phi` before pinning `phi[idx] = pinPhi[idx]` at electrode nodes (`id > 0`). See ADR-0002, ADR-0017. |
| **Step-0 Uninitialized `contactShielded`** | `nuclei.contactShielded` was only populated during `stagePump`, leaving step-0 `packNuclei` uploads unshielded on GPU. | `Engine.refreshElectrodes()` invokes `this.pump.syncContactShielded(this)` during construction (`src/sim/engine.ts`), ensuring `WebGPUEngine.create` / `packNuclei` uploads initialized shielding flags at `t = 0`. See ADR-0006. |
| **PSU Wire-Snatching & Global Topology Sniffing** | `ElectronPump` used `markLeadReachable` wire-snatching, `< 32`-site contact exemptions, `vMeas = qAccum / cEff` charge-imbalance pumping, and global `hasDiode` / `isReverseBias` / `isReverseBiasedDiode` topology sniffing. | Replaced in both `src/sim/pump.ts` and `src/webgpu/stages/pump.ts` by the **First-Principles Neutral Ohmic Contact Recirculator**: harvests free electrons strictly inside `highElec.sites` (recirculation window `frac = clamp(0.06 + 0.06 * deltaV, 0.10, 0.30)` at the 2026-11-02 audit) when `lowFree < lowCap`, transferring them to low-potential boundary sites via 16-ribbon Esirkepov current sheets. Reservoir (`bound == 2`) activation is restricted to single-electrode vacuum field emission (`conductionElectrodes.length === 1`). See ADR-0006. |
| **Non-Conservative Bond Capture/Hopping & `e.pos` Snapping** | Bond capture/hopping snapped electron positions (`e.pos`) across cells, damped velocities non-conservatively, or failed to conserve energy/momentum with host nuclei. | Both `src/sim/bondDynamics.ts` and `src/webgpu/stages/bonds.ts` preserve continuous `e.pos` coordinates without snapping, deposit capture binding energy into the lattice via `latticeSinkPairs` (breathing mode of opposite neighbors or `(nA, capturePartner)` fallback) + `pairKick`, set `bindingTerm = 0` for conductor-side capture (`!isBonded(mat)`) to balance P-contact hole injection, and gate vacancy hops on `uNew <= uCurr` with deterministic `atomicMin` claims on slots and nuclei. See ADR-0005, ADR-0008. |
| **Uncancelled `-fR` Nuclear Reaction Forces & Zero-Separation Guards** | In `displacementOnly` mode, nuclear reaction forces omitted `-fR` while electrons felt `+fR - fR0`, and `r2R <= 1e-24` guards mismatched between CPU and GPU. | Both `src/sim/engine.ts` (`stagePush`, `energy()`) and `src/webgpu/stages/push.ts` (`pushElectrons`) enforce the exact Hamiltonian canonical force `Fn = -dU/dR_k = -fR` in both `'full'` and `'displacementOnly'` modes and share the `distSq <= 1e-24` (`r2R <= 1e-24`) coincidence guard. See ADR-0019. |
| **Magic-Float `coreRadius > 0.3001` Stage Branching (A4)** | Physics stages branched directly on `world.coreRadius > 0.3001` as a hidden dual-mode switch. | Replaced across all CPU (`bonds.ts`, `bondDynamics.ts`, `pump.ts`, `engine.ts`, `forces.ts`) and WebGPU (`bonds.ts`, `pump.ts`, `push.ts`, `fields.ts`, `deposit.ts`, `state.ts`) stages by explicit regime flags (`dampedWall`, `mirrorBoundaryCore`, `wallRestitution`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`) resolved via `resolveWorldSettings()` and packed into `SimParams._pad0` / `SimParams.wallRestitution`. See ADR-0018. |
| **Duplicated Agent Rules (A8) & Stale `@scope` / `@invariants` Headers** | `.agents/plugins/electron-canvas/rules/AGENTS.md` duplicated root `AGENTS.md`, and several `.ts` headers listed renamed or removed symbols (`buildBonds`, `stageFinishStep`, `proposeCapture`, `ohmicContactInjection`, `clearAccum`, `finalizeDeposit`, `clearForces`, `electronForces`, `syncToCpu`, `fromEngine`, `#scene=`, `STRINGS`). | `.agents/plugins/electron-canvas/rules/AGENTS.md` delegates directly to root `AGENTS.md`, and all `@scope` / `@invariants` headers across `src/sim/`, `src/webgpu/`, and `src/ui/` are synchronized with live exports and WGSL entry points. |
| **Inductive Flyback Damping in `relaxDirichletPhi` & `couplePhiToE`** | Unconditional longitudinal deficit replenishment (`if (g2 > 1e-6 && eDotG < g2)`) in `src/sim/poisson.ts` and `src/webgpu/stages/fields.ts` overwrote opposing Faraday rotational EMFs ($\mathbf{E}_{\text{rot}}$) during coil charging and open-switch flyback, damping out `f5-inductor` magnetic flux and switch voltage spikes. | `relaxDirichletPhi` (`src/sim/poisson.ts`), `setConductingSites` (`src/sim/field.ts`), and `couplePhiToE` (`src/webgpu/stages/fields.ts`) gate longitudinal deficit replenishment on `!switchOpen` and `eDotG >= 0 && eDotG < g2 && jDotG >= 0`, replenishing forward DC Ampere drain while preserving opposing inductive Faraday EMFs and open-switch flyback spikes (`tests/sim/inductor-spike.test.ts` un-skipped and passing). |
| **Lesson `cellPatches` Overwriting Live GPU Particles (`HOTFIX-3`, folded in `GPU-ONLY-4A`)** | `applyLessonStep` ran `morphSceneCells` on the unstepped host setup state and uploaded it via `syncMorphedState`, overwriting live GPU particles outside the patched region and throwing in `applySnapshot` when ammeter counters were active (`s.counters.length !== target.crossingCounters.length`). | `SimulationController.applyLessonStep` and `BrowserApp.applyLessonStep` pull live GPU state via `gpuEngine.syncTo(session.state)` (`prepareLessonStep`) before `morphSceneCells` whenever a step has `cellPatches`, guarding stepping while `pendingLessonPreparation` is active, and `applySnapshot` checks `s.counters.length < target.crossingCounters.length`. Resolved 2 of 3 `HOTFIX-3` `KNOWN_GAPS` rows on `f1-materials-first-principles` (step 2 `V_bar`, step 3 `I_bar`). |

---

## 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift

### 2.1 Intentional Legacy Compatibility Branches in Code
1. **Default Regime Fallback (`coreRadius > 0.3001`) in `resolveWorldSettings` & `defaultRegimeOf`**:
   - In `src/sim/world.ts:96` (`resolveWorldSettings`), `src/webgpu/layout.ts:125` (`defaultRegimeOf`), and `src/webgpu/wgsl/common.ts:118` (`paramDefaultRegime`), when explicit regime booleans (`dampedWall`, `mirrorBoundaryCore`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`, `wallRestitution`) are omitted on `WorldSettings`, they default from `w?.dampedWall ?? ((w?.coreRadius ?? DEFAULT_WORLD.coreRadius) > 0.3001)`.
   - Because `DEFAULT_WORLD.coreRadius = 0.3` (`<= 0.3001`), raw `DEFAULT_WORLD` resolves to the **legacy undamped regime** (`false`, `wallRestitution: 1.0`) to preserve backward compatibility with closed-box unit tests, whereas all interactive presets (`src/ui/experiments.ts`) and `CANONICAL_WORLD_SETTINGS_DEFAULTS` set `coreRadius: 0.50` (`> 0.3001`), activating the **modern damped/PSU regime** (`true`, `wallRestitution: 0.35`).
2. **Legacy `!dampedWall` Branches in Bond Topology, Bond Dynamics, and Pump Stages**:
   - `src/sim/bonds.ts`: When `!dampedWall`, `buildBondTopology` constructs the legacy 4-valence shared/dangling bond network (`dir = 0..3`, capacity 2 on shared bonds, 1 on dangling bonds) and treats all `Donor`/`Acceptor` sites as dopant ions; when `dampedWall` is true, it constructs 1-valence on-site orbital spots (`dir = 4`, capacity 2) with a 25% sparse dopant sub-lattice (`i % 2 === 0 && j % 2 === 0`) embedded in a 75% percolating Silicon backbone.
   - `src/sim/bondDynamics.ts` & `src/webgpu/stages/bonds.ts`: Retain `!dampedWall` (`!paramDampedWall()`) legacy capture, freeing, and hopping branches (without breathing-mode `latticeSinkPairs` optical-phonon kicks or the `uNew <= uCurr` hop gate) for closed-box unit tests.
   - `src/sim/pump.ts` & `src/webgpu/stages/pump.ts`: Retain the `!dampedWall` (`!paramDampedWall()`) legacy centroid-voltage deadband pump (`vTarget - vMeas`) for legacy unit tests alongside the `dampedWall` First-Principles Neutral Ohmic Contact Recirculator.
3. **Unused Legacy Flag Bit `SIM_FLAG_PUMP_REVERSE_REGULATION`**:
   - `SIM_FLAG_PUMP_REVERSE_REGULATION` (`1 << 7` on `SimParams._pad0` in `src/webgpu/layout.ts:43`) is still packed by `packSimFlags` (`w.pumpReverseRegulation !== false`) and unpacked by `unpackSimParams` for binary layout stability, but is no longer read by either CPU `ElectronPump` or GPU `WGSL_PUMP`.
4. **Feasibility Runner `resolveWorldSettings` Helper (`feasibility/types.ts:141`)**:
   - `feasibility/types.ts` defines a local `resolveWorldSettings` that merges `DEFAULT_WORLD` and rescales `dt` when `c` is overridden before passing `WorldSettings` into `new Engine(...)` (which subsequently calls `src/sim/world.ts:resolveWorldSettings`).

### 2.2 Documentation Drift Resolved in the 2026-11-02 Audit
The following drift items were fixed in the docs themselves (dated ADR amendments, corrected prose), so they no longer need a workaround:
1. `docs/architecture.md` and ADR-0017 named a non-existent `src/webgpu/stages/diagnostics.ts`; both now point to `reduceDiagnostics` in `src/webgpu/stages/thermostat.ts`.
2. `docs/architecture.md` §3 showed a 7-stage pipeline; it now shows the 9-stage `FULL_STEP` order with `snapshotPhi` inside `advanceE`.
3. `docs/architecture.md` §5.3 described separate material and doping arrays; it now describes the unified `Scene.materials` array.
4. ADR-0005 / ADR-0008 single-`capturePartner` wording: November amendments describe `latticeSinkPairs`.
5. ADR-0006 contradictory amendments: a November amendment states which text is superseded and the current recirculation window.
6. ADR-0009 `f5` scattering mode: November amendment points to `CANONICAL_LESSON_WORLD` and per-preset overrides.
7. `AGENTS.md` fixed-point scale (now `CHARGE_SCALE = 2^17`, `FORCE_SCALE = 2^16`) and the ADR-0011 → ADR-0020 citation for mobile ceilings.
8. The README, `docs/llms.txt`, `docs/architecture.md` and ADR-0017 claimed an automatic browser CPU fallback. The app requires WebGPU; the docs now say so.
9. Preset counts said 11; there are 12 lessons (`f1-materials-first-principles` was missing from README, `docs/llms.txt`, `docs/architecture.md`, `docs/UI-UX-SPEC.md`).
10. ADR-0018 stated a +1.0 eV junction barrier and Red-Black relaxation; the code uses +6.0 eV and 4-color Mehrstellen.
11. `docs/FIRST-PRINCIPLES-ROADMAP.md` quoted ammeter weights `[0.06136, …]`; both engines use `[0.1, 0.2, 0.4, 0.2, 0.1]`.
12. Relaxation sweep counts were documented as fixed (40 cold / 6 warm); both scale with scene size (`max(40, round(40 * extent / 70))`, `max(6, round(6 * extent / 70))`).

### 2.3 Open Contradictions Between Rules and Code
These are not documentation typos: the code currently violates a stated rule, and a ladder phase owns the fix. Do not "resolve" them by editing the rule.
1. **`jAlpha` one-way longitudinal replenishment.** `AGENTS.md` §4 and §8 forbid damping total $\mathbf{E}$ toward $-\nabla\phi$ and require `alpha = 0.0` in the interior. `couplePhiToE` (`src/webgpu/stages/fields.ts`, `0.05`) partially does exactly that on current-carrying conductor edges. The frozen CPU path no longer counts (ADR-0021), so the fix is GPU-only. Owner: ladder `PHYS-1` (`relaxCoupling`) and `PHYS-2` (Helmholtz projection, retire `jAlpha`).
2. **Global `switchOpen` gate.** `couplePhiToE` changes field coupling everywhere when any switch opens, violating Strict Operator Locality. Owner: ladder `PHYS-0` (hypothesis H4).
3. **Retired 2026-11-06: CPU/GPU contact-edge threshold split.** ADR-0021 ends the parity requirement this entry reported. `localRho = 0.45` (`src/webgpu/stages/push.ts`) remains a tuned constant owned by `PHYS-1`.

### 2.4 Open Physics, Test and Lesson Issues (November 2026 Elephant Review)
Measured problems where the app or tests do not yet do what the specs and lessons claim. Each has an owning ladder phase; until it lands, describe the measured behaviour, not the target.

| Issue | Measured state | Owning phase |
|---|---|---|
| Inductor flyback | `f5-inductor` / `L05` open-switch peak is about 0.21–0.24 × V_source with no flux collapse; the spec and skills promised > 1.5 × V_source. | `PHYS-0` |
| Dielectric leakage | About 2 A DC through the `L04` capacitor at 10 V after ~2,500 steps; 4 V holds. | `PHYS-0B` |
| Lesson heating and generation | Storyboard replay was resolved by `PARITY-1`. The GPU `f7` lattice ran about 25% hotter than the CPU, and no first-principles target has settled which value is right. Measure GPU heating against a physical target. | Needs a `GPU-ONLY` target; was `PARITY-1` |
| Temperatures below the stability floor | `L01` storyboard steps run at `T = 0.15` and `0.05 eV`, below the `T ≥ 0.25 eV` Debye floor that `checkStability` enforces at `dx = 0.5`. Steps and `#slider-temp` lower a running engine past that check, and `SimulationSession.buildEngine` builds at the lesson temperature and then applies the lower value, so a rebuild does not throw. | `6A-R` |
| Older `v: 1` snapshots | A `v: 1` state has no step index. A snapshot of an untouched lesson saved after step 0 can show a false `May be outdated` badge (Reset clears it), and an edited `spotlightRect` in its `steps` is ignored on load. Because `v: 1` snapshots lack `scene.electrodes`, electrode `dcVoltage` is derived from `source.voltage` on restore, whereas `v: 2` snapshots preserve saved per-electrode `dcVoltage`. | None; accepted |
| Dead `relaxCoupling` | `WorldSettings.relaxCoupling` is accepted but discarded: the frozen CPU path has `void relaxCoupling;` (`src/sim/poisson.ts`), and `couplePhiToE` hard-codes `0.05` instead (§2.3). `PARITY-1` hid its World Settings card and removed its warning; the session field and saved values remain. | `PHYS-1` |
| Lesson replays: GPU-vs-First-Principles Physics Targets | `tests/long/lesson-parity.test.ts` `KNOWN_GAPS` holds 23 `it.fails` rows of 82 checks: 22 unattributed (after `GPU-ONLY-4A` folded `HOTFIX-3`, resolving `f1-materials-first-principles` step 2 `V_bar` and step 3 `I_bar` while leaving step 2 `I_bar` as a physics target), 1 `5F-1 ruling`. Retiring the CPU settles none of them: no CPU attribution will run (ADR-0021), and each row becomes a physics target, settled by a Tier 1 scenario, a Tier 2 contract or the owning phase. Largest: `f1-wide-vs-narrow` steps 1-3 `I_wide` about -4.6 on GPU against about -1.2 to -1.4 on CPU, so Ohmic width scaling needs a GPU check. The row-by-row numbers stay in `KNOWN_GAPS` until that test retires, and in git history afterwards. | `PHYS-0`, `PHYS-0B`, `PHYS-3`, `6A-R` own subsets (ladder notes); `GPU-ONLY` phases restate the rest |
| Feasibility: GPU-vs-First-Principles Physics Targets | CPU-measured: `tests/long/feasibility-lesson.test.ts` passes F2 and F7 only; F1, F3, F4, F5, F6 and F8 are `it.fails` under `LESSON_WORLD_OVERRIDES`. All eight `feasibility/cases/f*.ts` build the CPU `Engine` on drifted scene topologies, so F1–F8 have no GPU result. They are not ported (ADR-0021): each criterion is settled by a Tier 1 scenario or the owning `PHYS-*` phase. | F6 `PHYS-1`; F1, F3 `PHYS-2`; F4 `PHYS-0B`; F5 `PHYS-0`; F8 `PHYS-3` |
| Tier 1 `F1` width scaling (`tests/gpu/tier1-relations.test.ts`) | On `uniformStrip(20, H, 2, 1)` with `CANONICAL_LESSON_WORLD`, `I(H = 6) / I(H = 3)` measures about 1.14 (and 1.13–1.35 across 1–4 V and `L = 40`), below the `[1.6, 2.4]` linear-width bound. Marked `it.fails`. | `PHYS-2` |
| Tier 1 `F6.1` closed-box energy conservation (`tests/gpu/tier1-conservation.test.ts`) | On `closedBox(20, 20, 11)` with `heatExchangeRate: 0` over 2,000 steps, relative total energy drift `|E_1 / E_0 - 1|` measures about 0.0266, exceeding the `< 0.02` threshold. Marked `it.fails`. | `PHYS-1` |
| Live hover telemetry | In GPU mode the status bar prints `φ = — V · |E| = — V/cell`, because a live value needs a diagnostics slot that does not exist yet. | Unowned; decide with `UX-1` |

### 2.5 Lesson Classification for Tier 2 Contracts (ADR-0021)
There are 18 lessons: 12 presets in `STAGE1_EXPERIMENTS` and 6 planned. "New architecture" here means a preset with storyboard `steps`; the owner confirms that reading at the `GPU-ONLY-5` code-fit pass. That phase confirms this table from the code.

| Lesson | Preset | Storyboard | Classification | Why | Owner of the contract |
|---|---|---|---|---|---|
| `L01` | `f1-materials-first-principles` | Yes | Deferred, smoke only | Steps 1 and 3 run below the `checkStability` floor, steps 3 and 4 patch in silicon, and step 2 `I_bar` remains an open semimetal current physics target after `GPU-ONLY-4A` folded `HOTFIX-3` | `6A-R` |
| `L02` | `f2-field-before-flow` | Yes | Tier 2 eligible | Metal only; spec and copy issues belong to `6A-R` | `GPU-ONLY-5` |
| `L03` | `f1-wide-vs-narrow` | Yes | Tier 2 eligible | Metal only; a failed relation here is a physics defect to mark, not relax | `GPU-ONLY-5` |
| `L04` | `f4-capacitor` | Yes | Tier 2 eligible for ±4 V steps; step 4 deferred | Dielectric leakage is open | `GPU-ONLY-5`, `PHYS-0B` |
| `L05` | `f5-inductor` | Yes | Deferred, `it.fails` or smoke | Inductance is untrusted | `PHYS-0` |
| `L06` | `f7-silicon-temperature` | No | Deferred, `it.fails` or smoke | Semiconductor physics is untrusted | `PHYS-3` |
| `L07` | `f7b-extrinsic-doping` | No | Deferred, `it.fails` or smoke | Semiconductor physics is untrusted | `PHYS-3` |
| `L08` | `f8-pn-diode` | Yes | Deferred, `it.fails` or smoke | Semiconductor physics is untrusted | `PHYS-3` |
| `L10` | `f9-mosfet-transistor` | No | Deferred, `it.fails` or smoke | Semiconductor physics is untrusted | `PHYS-3` |
| None | `f3-energy-through-field` | No | Smoke only | Legacy layout | None |
| None | `f6-metal-temperature` | No | Smoke only | Legacy layout | None |
| None | `sandbox-editor` | No | Smoke only | No curriculum claim | None |
| `L09`, `L11`–`L15` | Not implemented | No | No test yet | 6 planned lessons | `6C`, `6D` |

---

## 3. Portability & Publication Backlog

| # | Where | Status / Action Required |
|---|-------|--------------------------|
| **D1** | `.agents/plugins/electron-canvas/mcp_config.json` | Uses relative paths (`.agents/tools/wgsl-tools/run.sh`, `./node_modules/...`). **Confirmed issue:** When the MCP host spawns `/bin/bash` from a working directory other than the workspace root, `electron-canvas_wgsl-tools` fails to start with `/bin/bash: .agents/tools/wgsl-tools/run.sh: No such file or directory`. Ensure the MCP host sets `cwd` to the workspace root. |
| **D3** | Licence & AGPL-3.0 Compliance | `LICENSE` and `package.json` use `AGPL-3.0-or-later`. **Still TODO before public release:** `SPDX-License-Identifier: AGPL-3.0-or-later` header in every source file; visible "Source code" link in the UI (AGPL §13); production dependency licence audit (`npx license-checker --production`); contribution policy (DCO vs. CLA). |
| **D4** | Git Author Metadata | Author email `pd.entropy@gmail.com` appears in commit metadata; decide whether to rewrite to a GitHub noreply address before making the repository public. |
| **D5** | GitHub Pre-Reset Residue | Keep the GitHub repository **private** until old pre-reset commits (`71f80ee3bc1458a590e534c9a3159ff0f09b66c7`, `1b7ef29c1e441c8fa09c30210c671be0fb1e9c91`) are unreachable and GC'd, and old Actions runs/releases/PRs are purged. |
