## Phase `GPU-ONLY-1`: Standalone GPU Evaluators & Silent-Zero Test Guard

* **Phase ID:** `GPU-ONLY-1`
* **Status:** DONE
* **Release:** internal
* **Depends On (Upstream):** `PARITY-1`
* **Depended On By (Downstream):** `GPU-ONLY-2`
* **Functional Description:**
  * **Problem:** `Engine.energy()` and `Engine.totalCharge()` are CPU-only, and `tests/gpu/` reaches them through `syncTo(cpu)`. ADR-0021 Decision 9 requires GPU evaluators before `src/sim/engine.ts` can go. WebGPU tests can also pass on an empty buffer: `pushErrorScope` appears in 2 of 19 `tests/gpu` test files, and the shared device helper does not apply it.
  * **Deliver `src/webgpu/evaluators.ts`:** pure TypeScript with `Float64` accumulation. `snapshotEnergy` (the six `Engine.energy()` terms plus `total`), `snapshotTotalCharge` and `snapshotMomentum` (electron and nuclear components kept separate) read `GpuSnapshot`. `poissonResidual` (the 9-point operator and right-hand side of `relaxPhiColor`) and `continuityResidual` (integer `rho`, `jx`, `jy` from `atomic<i32>` units) take plain arrays, because the integer values exist only in the `accum` buffer before `encodeConvert`, not in the snapshot.
  * **Deliver `tests/gpu/helpers/guard.ts`:** `withValidationScope(device, fn)` wraps `fn` in `pushErrorScope('validation')` and fails on any popped error; `expectPositiveNorm(label, values)` fails when a companion norm is not strictly positive. Signatures: `withValidationScope<T>(device: GPUDevice, fn: () => T | Promise<T>): Promise<T>`; `expectPositiveNorm(label: string, values: number | ArrayLike<number>): number`, which returns `max |v|` and fails unless it is finite and `> 0`.
  * **Rank 1 momentum target:** on a closed, neutral, undriven micro-scenario with no wall contact, `|dP_e + dP_n| <= N * dt * nActive * 9 * 2^-17 + N * sum(m|v|) * 2^-23` over `N = 100` `push`-only steps, with the budget below `0.1 * |dP_e|` so the check cannot pass on a weak reaction. The first term is the worst-case `FORCE_SCALE` rounding of nine core sites per active electron, and the second is `f32` velocity rounding. `|·|` is `Math.hypot`, and `sum(m|v|)` is taken at `t = N` over active electrons and all nuclei, the convention the recorded budget used.
  * **Rank 1 energy target:** `|e1 / e0 - 1| < 0.02` over 500 steps in a conducting box with the thermostat off, with `e0 > 0`, the budget `tests/gpu/engine.test.ts` already applies. `snapshotTotalCharge` is unchanged over the same run.
  * **Limits of `poissonResidual`:** it applies only to isolated Mehrstellen solves. Never call it on a stepped field, where incremental `phi` coupling and `jAlpha` apply (ADR-0021).
* **Architectural / Design Description:**
  * `src/webgpu/evaluators.ts` imports `slotAnchor` from `src/sim/bonds.ts`, `ElectronBoundState` from `src/sim/particles.ts` and the `GpuSnapshot` type from `src/webgpu/state.ts`. It must not import `Engine`, and it must not import `coreInteraction` from `src/sim/forces.ts`, which is deleted in `GPU-ONLY-6`: port the core term inline, including `displacementOnly` and shielded handling. Compute `isShielded` as `!!(nuclei.contactShielded && nuclei.contactShielded[k])`.
  * Widen `slotAnchor` to the parameters `t: Pick<BondTopology, 'spotA' | 'spotB' | 'spotDir'>` and `n: { x: ArrayLike<number>; y: ArrayLike<number>; vx: ArrayLike<number>; vy: ArrayLike<number> }`, so a snapshot's `NucleusArrays` and a narrowed context can reach it. This changes types only, never behaviour, and every caller compiles unchanged.
  * **Exported surface:**
    ```ts
    export interface EvaluatorContext {
      world: WorldSettings;
      width: number;
      height: number;
      bonds: Pick<BondTopology, 'spotCount' | 'spotA' | 'spotB' | 'spotDir' | 'spotStiffness' | 'spotFreeingEnergy'>;
      siteToNucleus: Int32Array;
    }
    export interface SnapshotEnergy { kineticElectrons: number; kineticNuclei: number; nucleusSprings: number; bondPotential: number; corePotential: number; field: number; total: number }
    export interface SnapshotMomentum { pxElectrons: number; pyElectrons: number; pxNuclei: number; pyNuclei: number }
    export function snapshotEnergy(snap: GpuSnapshot, ctx: EvaluatorContext): SnapshotEnergy;
    export function snapshotTotalCharge(snap: GpuSnapshot): number;
    export function snapshotMomentum(snap: GpuSnapshot, ctx: EvaluatorContext): SnapshotMomentum;
    export function poissonResidual(phi: ArrayLike<number>, rho: ArrayLike<number>, nx: number, ny: number, dx: number, eps0: number, pinned?: ArrayLike<number>): number;
    export function continuityResidual(rho0: Int32Array, rho1: Int32Array, jx: Int32Array, jy: Int32Array, nx: number, ny: number): number;
    ```
    `SnapshotEnergy` is local because `EnergyBreakdown` leaves with `src/sim/engine.ts`. Both residuals return the maximum absolute node residual. `poissonResidual` is the unnormalised `relaxPhiColor` form over interior nodes, skipping `pinned[idx] > 0`. `continuityResidual` covers every node, with missing faces as 0, as in `tests/gpu/deposit.test.ts`. `jx` is indexed `j * nx + i`; `jy` and `rho` are indexed `j * (nx + 1) + i`. `accum` holds `jx`, `jy`, then `rho`.
  * The `originalSnippet` lines of `docs/audits/GPU-ONLY-1-mutants.json` are binding reference lines for `src/webgpu/evaluators.ts`. If a line must differ, change the spec in the same commit, record why with `npm run ladder note`, and keep the mutant's failure mode.
  * Pure cases live in `tests/webgpu/evaluators.test.ts`, which runs in `npm test` without Dawn. `tests/gpu/evaluators.test.ts` holds the Dawn cases and uses the new guard. Tests may build their starting state with `Engine` as setup only, until `GPU-ONLY-3` replaces it.
  * **Temporary port check (ADR-0021 Decision 9, owner ruling R1):** `tests/webgpu/evaluators-port.test.ts` compares `snapshotEnergy` term by term and `snapshotTotalCharge` with `Engine.energy()` and `Engine.totalCharge()` on the same static state, with no CPU stepping. Build the state with `packElectrons` / `unpackElectrons` and `packNuclei` / `unpackNuclei`, and perturb positions and velocities deterministically so all six terms are non-zero. Allow a relative error of `1e-6` for `f32` packing. Use only `mixedScene`, `metalBlockScene` or `loopWithSwitchScene`, and never import `src/ui/experiments.ts`: the preset names in the handoff note describe the earlier prototype only. Name the test temporary in its header; `GPU-ONLY-6` deletes it.
  * **Momentum micro-scenario:** 24×24 all-`Metal` box, `fieldBoundary = 'conducting'`, `{ heatExchangeRate: 0, nucleusSpring: 0, fermiPressure: 0 }`. Before `WebGPUEngine.create`, electrons with `Math.min(x, y, width - x, height - y) < 4` are made `Inactive` with zero velocity and moved to the box centre; the rest have velocity scaled by 0.25, which leaves `nActive = 256`. Zero `fieldEB` with `writeBuffer`, then run `gpu.runStages(['push'])` `N` times.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-1: Standalone GPU Evaluators & Silent-Zero Test Guard** according to this handoff file.

  1. Write `src/webgpu/evaluators.ts` with its `@module` header, using the reference lines in `docs/audits/GPU-ONLY-1-mutants.json`.
  2. Write `tests/gpu/helpers/guard.ts`, then the closed-form cases, the temporary port check and the Dawn cases. Give every zero target a strictly positive companion norm.
  3. Run `npm run headers:audit`, commit, run `npm run mutation:baseline -- docs/audits/GPU-ONLY-1-mutants.json`, harden the tests, commit, then run `npm run mutation:hardened -- docs/audits/GPU-ONLY-1-mutants.json`. No mutant may stay `SURVIVED` or `INVALID`.
  4. Record the measured momentum residual and budget, and the measured energy drift, with `npm run ladder note`. Never tune a budget to pass.
  5. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `npm run ladder done GPU-ONLY-1`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `GPU-ONLY-1-1`:** Mutation report passes, and the guard exists for `GPU-ONLY-3` to backfill.
  * **Goldfish Focus:** G2: check `GpuSnapshot`, `readSnapshot`, `slotAnchor`, `ElectronBoundState`, `BondTopology`, `packElectrons`, `unpackElectrons`, `packNuclei`, `unpackNuclei`, `runStages`, `Engine.energy`, `Engine.totalCharge`, `coreInteraction`, `relaxPhiColor` and the continuity indexing in `tests/gpu/deposit.test.ts`; `src/webgpu/evaluators.ts` does not exist yet, by design. G3: recompute every closed-form oracle in `docs/audits/GPU-ONLY-1-mutants.json`. Derive the momentum budget from the push stage: is the count of nine core sites per electron right, and does the budget still catch a broken reaction force? Is `poissonResidual` the same operator and sign as `relaxPhiColor`? Does the temporary port check stay within the single exception ADR-0021 allows? G4: confirm `targetTest` routes to the right Vitest config, and that M5's oracle kills it, given that it is equivalent in `full` mode.
  * **[Handoff Note]:** Code-fit pass 2026-11-06: evaluators prototyped in a disposable file with every mutant snippet present exactly once, and M12's snippet found once in `src/webgpu/layout.ts`. Six energy terms and total charge matched `Engine` on 4 scenes (`metalBlockScene`, `loopWithSwitchScene`, `f5-inductor`, `f8-pn-diode`), worst relative term error 4.8e-7. That prototype stepped the CPU 50 steps to populate terms, so the real test must perturb state deterministically instead. `GpuSnapshot` already holds `siteX`, `siteY`, `mass`, `charge`, `contactShielded` and `spots`; only `spotCount`, `spotStiffness`, `spotFreeingEnergy`, `spotA`, `spotB` and `spotDir` come from context. Momentum was measured on `llvmpipe`: with electrons clear of walls, `|dP| = 2.9e-5` against `|dP_e| = 5.4` and budget `0.136` at `N = 100`. At `N = 500` wall contact gives `|dP| = 3.1`, and a metal block in vacuum fails even at `N = 1`, because outer walls, material barriers and fields all exchange momentum. So `N` stays at 100 and the scene stays all-`Metal`. M5 is not equivalent only with a displaced nucleus in `displacementOnly`: unguarded 0.2957 against guarded 0, and equal in `full` mode.
  * **[Handoff Note]:** `M14` (stale `EvaluatorContext` after a cell morph) is deferred to `docs/audits/GPU-ONLY-2-mutants.json`, because plain-state morph arrives there. In this phase, `snapshotEnergy` throws when a bound electron's slot is at or above `2 * bonds.spotCount`.
  * **[Handoff Note]:** `schemaVersion: 2` in `docs/audits/GPU-ONLY-1-mutants.json` mirrors the mutation report's field. The runner reads `mutants` and ignores the rest of the spec file.
  * **[Handoff Note]:** Goldfish G1-1 Major FIX: added the exported surface; the residuals take plain arrays because integer values live in `accum`, not `GpuSnapshot`.
  * **[Handoff Note]:** Goldfish G2-1 Major FIX: `slotAnchor` widened to structural parameters, types only; all callers compile unchanged.
  * **[Handoff Note]:** Goldfish G1-2 Nit FIX: `|·|` is `Math.hypot`, `sum(m|v|)` is at `t = N`, and the margin test matches the recorded measurement.
  * **[Handoff Note]:** Goldfish G1-3 Nit FIX: guard signatures stated.
  * **[Handoff Note]:** Goldfish G2-2 Nit FIX: `isShielded` form stated.
  * **[Handoff Note]:** Goldfish G2-3 Nit REJECT: duplicate of G1-1.
  * **[Handoff Note]:** Goldfish G3-1 Nit FIX: port check limited to geometry-minimal scenes, with no `src/ui/experiments.ts` import.
  * **[Handoff Note]:** Goldfish G4-1 Nit FIX: `npm run headers:audit` added to step 3, before the commit that `mutation:hardened` pins.
  * **[Handoff Note]:** Goldfish G4-2 Nit REJECT: duplicate of G1-2.
  * **[Handoff Note]:** Goldfish G5-1 Nit REJECT: the pre-commit hook regenerates and stages `docs/generated/`.
  * **[Handoff Note]:** Code-fit pass 2026-11-06, after Goldfish: compiled the exported surface and widened `slotAnchor` in a disposable tree, whole project `tsc` clean, and `mutation-precheck` without `--reference` reported all 14 mutants `OK`. Budget inputs recovered from the original script: `nActive = 256`, `sum(m|v|) = 7684.3` at `t = N`, giving 0.1356.
  * **[Handoff Note]:** Worker 2026-11-06: Delivered src/webgpu/evaluators.ts (snapshotEnergy, snapshotTotalCharge, snapshotMomentum, poissonResidual, continuityResidual), widened slotAnchor structural types in src/sim/bonds.ts, added tests/gpu/helpers/guard.ts (withValidationScope, expectPositiveNorm), and added tests/webgpu/evaluators.test.ts, tests/webgpu/evaluators-port.test.ts, and tests/gpu/evaluators.test.ts. Measured Rank 1 momentum on 24x24 Metal box (N=100 push-only steps, nActive=256): |dP_total| = 0.000028695208752493883 <= budget = 0.13554906204637424 (sumMV = 7684.279462747114, |dP_e| = 5.434911808367993, budget < 0.1 * |dP_e| = 0.5434911808367993). Measured Rank 1 closed-box energy over 500 steps on metalBlockScene: e0 = 171.69745485878002, e1 = 171.21512626711495, |e1/e0 - 1| = 0.0028091772942224758 < 0.02, q0 = q1 = 0. Mutation audit (baseline & hardened): 14/14 KILLED, 0 SURVIVED, 0 INVALID.
  * **[Handoff Note]:** Elephant drift audit (2026-11-06): PASS. `complete_worker` passed all 4 gates. Every deliverable and threshold matches the spec, and `corePairEnergy` matches `Engine.energy()` branch by branch. Rerun here: typecheck, `headers:audit` (0 errors), `npm test` (1198 passed, 2 skipped), `bash scripts/test-gpu.sh` (173 passed), reproducing momentum 2.87e-5 <= 0.1355 and energy drift 0.0028 exactly. Remarks: a dead `depStage` in `tests/gpu/evaluators.test.ts` and a `4` material literal in the port test, both left because later phases rewrite or delete those files. `tests/` changed in the audit, so `mutation:hardened` was rerun.
