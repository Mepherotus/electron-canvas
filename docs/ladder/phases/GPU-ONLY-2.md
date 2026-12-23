## Phase `GPU-ONLY-2`: TypeScript Setup Layer Extraction

* **Phase ID:** `GPU-ONLY-2`
* **Status:** DONE
* **Release:** internal
* **Depends On (Upstream):** `GPU-ONLY-1`
* **Depended On By (Downstream):** `GPU-ONLY-3`
* **Functional Description:**
  * **Problem:** `WebGPUEngine.create` and `GpuState` take a CPU `Engine`, and `morphSceneCells` mutates an `Engine`. Every GPU run therefore constructs the solver, and it cannot be deleted.
  * **Deliver a behaviour-preserving extraction:** a plain `SimState` built by `buildSimState(scene, world)`, `ElectronPump` usable without `Engine` as the electrode drive (contact geometry, `computeVoltages`, active terminals, contact shielding), a small simulation clock, `relaxDirichletPhi` and `depositCharge` on a plain `SetupGrid`, `morphSceneCells` on `SimState`, and `evaluatorContext(state)`.
  * `Engine` composes the extracted code and steps as before. `WebGPUEngine.create`, `GpuState.create`, `updatePumpContacts` and `syncMorphedState` take setup types, not `Engine`.
* **Architectural / Design Description:**
  * **`src/sim/` file and symbol split (ADR-0021 Decision 3):**
    * **Keep whole:** `materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng`.
    * **Split `deposit.ts`:** keep `depositCharge`; `depositCurrent`, `depositSegment` and `depositRibbonTransfer` go in `GPU-ONLY-6`.
    * **Split `poisson.ts`:** keep `relaxDirichletPhi` and `solvePoissonInit` as setup-only cold-start code on a plain potential grid; `gaussError` goes once nothing uses it.
    * **Split `pump.ts`:** keep `ContactSite` and the contact geometry in `ElectronPump`: `rebuild`, `syncFromScene`, `computeVoltages`, `updateActiveTerminals`, `syncContactShielded`. `apply` goes in `GPU-ONLY-6`, and `voltageBetween` is imported only for it.
    * **Split `diagnostics.ts`:** keep `voltmeterSampleCount` and the `Rect` type; every `Engine`-based sampler goes once `src/ui/probes.ts` reads GPU diagnostics.
    * **Delete whole in `GPU-ONLY-6`:** `engine`, `bondDynamics`, `forces`, `thermostat`, `field`.
  * **Hook points, prototyped at the code-fit pass:**
    * New `src/sim/setupGrid.ts`: `SetupGrid` takes the array fields, `sourceOn`, constructor sizing, `index*`, `setElectrodes` and `setConductingSites` from `FieldGrid`, because `field.ts` is deleted later. `FieldGrid extends SetupGrid` and keeps the private `prevE*` Mur buffers and everything else. `solvePoissonInit` and `relaxDirichletPhi` take `SetupGrid`; `depositCharge` takes `Pick<SetupGrid, 'dx' | 'nx' | 'ny' | 'rho' | 'indexRho'>`.
    * New `src/sim/simState.ts` exports `SimState`, `initSimState`, `buildSimState`, `syncElectrodes`, `refreshElectrodes` and `advanceClock`. The binding fields are `scene`, `world`, `rng`, `stability`, `grid`, `nuclei`, `electrons`, `bonds`, `siteToNucleus`, `pump`, `crossingCounters`, `time`, `stepCount` and `lastGateVoltage`.
    * `initSimState(scene, world, makeGrid)` holds the setup moved from the `Engine` constructor. `buildSimState` passes a `SetupGrid`; `Engine` passes a `FieldGrid`, keeps its private solver buffers and `freeThermoRng`, and declares `implements SimState`. That leaves every `WebGPUEngine.create(device, cpu)` caller compiling, so tests move to `buildSimState` in `GPU-ONLY-3`, not here. `lastGateVoltage` becomes public, and `Engine.refreshElectrodes` delegates.
    * `GpuState.create`, `uploadParticles`, `syncMorphedState`, `sourceEngine` and `WebGPUEngine.create` and `syncMorphedState` take `SimState`. `syncTo` and `applySnapshot` keep `Engine` until `GPU-ONLY-4B`. Replace the `usePinnedPhi` cast in `GpuState.create` with `false`: `Engine` has no such field, so it is always false today. Keep the `externalEx` and `externalEy` casts there unchanged: those fields do exist, `Engine` holds them privately, and `tests/gpu/push.test.ts` calls `setExternalField` before `create`. Optional fields on `SimState` would not compile against `Engine`'s private ones.
    * `ElectronPump` stays in `src/sim/pump.ts` as the electrode drive. `syncContactShielded` takes `Pick<SimState, 'nuclei' | 'world' | 'scene'>`; `apply` keeps `Engine` until `GPU-ONLY-6`. `voltmeterSampleCount` stays in `src/sim/diagnostics.ts`.
    * `morphSceneCells(state: SimState, patches)` calls `refreshElectrodes(state, false)`. UI clock writes such as `cpuEngine.time +=` stay until `GPU-ONLY-4A`.
    * `evaluatorContext(state: SimState): EvaluatorContext` goes in `src/webgpu/evaluators.ts`. Its `world` and `bonds` are getters on `state`, because a morph replaces `state.bonds`, so a context built before a morph stays correct.
  * **Tests:** `tests/sim/simState.test.ts` holds the oracles for `S3` to `S10` and `S12`, and `tests/webgpu/evaluators-morph.test.ts` holds `M14`. `S1` and `S2` rest on `tests/sim/engineStages.test.ts`, and `S11` on the existing slot check in `tests/sim/morph.test.ts`. The step-0 identity test is `tests/ui/setup-upload.test.ts`: it compares `packElectrons`, `packNuclei`, `packSpots`, `slotOccupant`, `ex`, `ey`, `bz`, `rho`, `phi` and `nodeElectrodeId` from `new Engine(preset.buildScene(), preset.worldOverrides)` and `buildSimState` with the same inputs. Both now share `initSimState`, so this test only guards the grid factory. The real regression guard is the unchanged hashes in `tests/sim/engineStages.test.ts`.
  * Give `src/sim/setupGrid.ts` and `src/sim/simState.ts` full headers, and update the headers of `src/sim/morph.ts`, `src/sim/poisson.ts`, `src/sim/field.ts` and `src/webgpu/evaluators.ts`, which name `engine` or `FieldGrid` today.
  * Keep `src/sim/` as the path; there is no `src/core/`.
  * The frozen solver's behaviour must not change. Moving code out of solver files is allowed by ADR-0021.
  * This is one phase on purpose: a half-extracted state, with `GpuState` split across `Engine` and `SimState`, is harder to verify than the whole move.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-2: TypeScript Setup Layer Extraction** according to this handoff file.

  1. Enumerate every `Engine` field read by `src/webgpu/state.ts` and `src/webgpu/engine.ts`, and map each to `SimState` or the electrode drive.
  2. Extract the setup code and make `Engine` compose it. Keep `tests/sim/engineStages.test.ts` golden hashes unchanged, and add no new golden values.
  3. Add a test that the initial GPU upload bytes from `buildSimState` equal those from the `Engine` path for every preset, at step 0 only.
  4. Move `WebGPUEngine.create` and `GpuState` onto setup types.
  5. Add `tests/sim/simState.test.ts` and `tests/webgpu/evaluators-morph.test.ts` with the oracles in `docs/audits/GPU-ONLY-2-mutants.json`, whose `originalSnippet` lines are binding reference lines. `S1`, `S2` and `S11` use existing tests.
  6. Run `npm run typecheck && npm run headers:audit && npm test && bash scripts/test-gpu.sh && npm run build`, commit, then run `npm run mutation:baseline -- docs/audits/GPU-ONLY-2-mutants.json`, harden the tests, commit, then run `npm run mutation:hardened -- docs/audits/GPU-ONLY-2-mutants.json` and `npm run mutation:hardened -- docs/audits/GPU-ONLY-1-mutants.json`. No mutant may stay `SURVIVED` or `INVALID`.
  7. Run `npm run ladder done GPU-ONLY-2`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** `GPU-ONLY-1`
  * **Checkpoint `GPU-ONLY-2-1`:** The mutation reports pass, and `Engine` composes `initSimState` with its state hashes unchanged.
  * **Goldfish Focus:** G2: check the hook points against `Engine`, `FieldGrid`, `GpuState.create`, `syncMorphedState`, `uploadParticles`, `morphSceneCells`, `ElectronPump`, `relaxDirichletPhi` and `depositCharge`; `src/sim/simState.ts` and `src/sim/setupGrid.ts` do not exist yet, by design. Is any `Engine` read in `src/webgpu/` or `src/sim/morph.ts` missing from `SimState`? G3: does the extraction change any behaviour, including RNG draw order and the `Engine` constructor's order of operations? G4: trace each mutant in `docs/audits/GPU-ONLY-2-mutants.json`; `S2` and `S1` rest on existing hashes, and `M14` must fail through an assertion, not a throw.
  * **[Handoff Note]:** `M14` is in `docs/audits/GPU-ONLY-2-mutants.json`: `evaluatorContext` keeps a context fresh after a cell morph, so evaluators never read stale spot tables. A stale context throws `RangeError` when a morph adds spots, so its test uses `expect(...).not.toThrow()`; a bare throw reports `INVALID`, not `KILLED`. Bound electrons start exactly on their anchors after a morph, so displace them before the snapshot, or `bondPotential` is 0.
  * **[Handoff Note]:** Step-0 upload byte identity is allowed by ADR-0021 Decision 6. Multi-step outputs are not.
  * **[Handoff Note]:** Upstream GPU-ONLY-1 interface: src/webgpu/evaluators.ts exports EvaluatorContext, SnapshotEnergy, SnapshotMomentum, snapshotEnergy, snapshotTotalCharge, snapshotMomentum, poissonResidual, and continuityResidual; slotAnchor in src/sim/bonds.ts accepts structural Pick<BondTopology, 'spotA' | 'spotB' | 'spotDir'> and { x, y, vx, vy } arrays; snapshotEnergy throws RangeError when a bound electron slot >= 2 * bonds.spotCount (ready for M14 stale-context morph test in GPU-ONLY-2).
  * **[Handoff Note]:** Code-fit pass 2026-11-06: prototyped the whole extraction in a disposable tree, with `Engine implements SimState`. Whole-project `tsc` clean, `vitest` passed except 2 failures from scaffolding or the `core.mjs` timestamp race fixed here, including `engineStages` hashes and step-0 identity on all 12 presets, and `bash scripts/test-gpu.sh` passed 173. The real mutation runner reported 13/13 KILLED. That run replaced an equivalent `S7` and fixed `M14`, which first reported `INVALID`. Enumerated the `engine.` reads in `src/webgpu/state.ts`, `src/webgpu/engine.ts` and `src/sim/morph.ts`, which missed the casted `externalEx` and `externalEy` reads that Goldfish G2-1 found; `refreshElectrodes` also needed `lastGateVoltage`.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G2-1, G2-2, G3-1, G3-2, G4-1, G5-1
  * **[Handoff Note]:** Elephant drift audit (2026-11-06): PASS. `complete_worker` passed all 4 gates and purged 12 tmp files. Every deliverable matches the spec; `Engine implements SimState<FieldGrid>` with a generic `SimState` is a harmless addition that keeps `Engine.grid` typed. The runtime import closure of `src/sim/simState.ts` holds no `engine`, `field`, `forces`, `bondDynamics` or `thermostat`. Golden hashes and existing tests are unchanged. Remarks: `usePinned = false` leaves dead branches in `GpuState.create`, and `GpuState` still names its parameter `engine`; both go when `GPU-ONLY-4B` removes `Engine` from `syncTo`. `tests/` changed in the audit, so `mutation:hardened` was rerun for both specs.
