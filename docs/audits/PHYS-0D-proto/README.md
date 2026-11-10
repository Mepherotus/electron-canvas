# PHYS-0D prototype (Checkpoint PHYS-0D-1, 2026-11-10)

Evidence from the Elephant's disposable prototype of the energy-consistent Fermi force, kept so the next Elephant, Goldfish or Worker can rerun it. The decisions and targets are in `docs/IMPLEMENTATION-LADDER.md` (phase `PHYS-0D`). The logs are one day's runs (`llvmpipe` for Dawn, RTX 3070 Chrome for the long suite). They are never a reference, a test constant or a gate (ADR-0021 Decision 6).

## Files
- `external-review-brief.md`, `external-review-response.md`: the brief sent to the external physics reviewer and its answer, which proposed the walkable-dual-area (`A_g`) normalization.
- `arm-a-force.patch`: against `c615d78`. The free-electron region in `accum`/`rho`, the free deposit and the init refresh (`deposit.ts`, `engine.ts`, `state.ts`), the `A_g` pair-energy force in `pushElectrons` (`push.ts`, 2-node-per-site lookup), `U_F` in `snapshotEnergy` (`evaluators.ts`), and `L02` without its `fermiPressure: 0` override (`experiments.ts`).
- `arm-b-wall.patch`: on top of arm A, the damped-regime `wallRestitution` default `0.35 -> 1.0` at all five sites.
- `stage-c-default-dx.patch`: on top of arm B, `DEFAULT_WORLD.fermiPressure = DEFAULT_FERMI_PRESSURE`, the `checkStability` grid-commensurability violation, and the general `k = round(1/dx)` site lookup in `push.ts` and `evaluators.ts`.
- `scripts/`: the scratch tests and toy scripts, saved as `.txt` so no runner picks them up. `proto-phys0d.test.ts.txt` (self-force, density oracle, closed-box energy), `proto-spread.test.ts.txt` (single-seed windows on seeds 1-5), `proto-steady.test.ts.txt` (400 + 600 windows), `ag-toy.mjs.txt` and `ag-wall.mjs.txt` (CPU toy: reflecting box, snapping, walls), `edge-guard.mjs.txt` and `k-check.mjs.txt` (f32 index and snap checks), `long-summary.py.txt` (reads `artifacts/long/lesson-contracts.json`).
- `logs/`: trimmed output of every run quoted in the ladder.

## Rebuild the disposable copies
```bash
W=$(mktemp -d) && git archive c615d78 | tar -x -C "$W" && ln -s "$PWD/node_modules" "$W/node_modules" && (cd "$W" && patch -p1 < "$OLDPWD/docs/audits/PHYS-0D-proto/arm-a-force.patch") && echo "$W"
```
Arm B: also apply `arm-b-wall.patch`. Stage C: also apply `stage-c-default-dx.patch`. Copy a `scripts/*.test.ts.txt` file into `tests/gpu/` without the `.txt` suffix and run it with `PROTO_PART=micro|box` (`proto-phys0d`) or `PROTO_TAG=<label>` through `bash scripts/test-gpu.sh <file>`. The 3-seed contracts are `timeout 20m npm run test:long:rtx` inside the copy.

## What the runs showed (details in `logs/`)
- Single-electron self-force and `U_F`: exactly 0 in f32 on 240 runs (interior, wall, convex and concave corner, Insulator crossing, Vacuum).
- Density oracle: affine `n_f` matches `-K grad n` to 4.4e-7; a Gaussian matches the bilinear interpolant to 4.2e-7 (one-cell gradient, O(dx) against the analytic gradient).
- Closed box (`closedBox(20, 20)`, seeds 11-13, 50 time units): the drift slope due to the force falls 6.5x on average, at least 2.4x per seed, when `dt` halves; the first 100 steps stay at 1.6-1.8e-2 (`F6.2` bound 0.05).
- Arm A (wall 0.35): 3-seed long suite 29/29, but pad ratios 1.55 / 1.47 / 1.82 / 1.52. Arm B (wall 1.0): pad ratios 1.10 / 1.01 / 0.94 / 1.07, every 3-seed contract passes.
- Single-seed checks on seeds 1-5 (`logs/spread-*.log`, `logs/steady-*.log`): the 200-step `L02` zero-bias and the frame-74 `L05` `V_switch` checks fail on the base code too; the `L03` Step 0 neck temperature and the `L04` Step 1 transient `V_cap` shift for physical reasons; Step 2 / Step 1 at 400 + 600 pass on every seed; the closed-switch `V_switch` is 0.57-0.83 at steady state on every seed, base included.
- `tests/gpu/sessionController.test.ts` `f8-pn-diode` 8x rectification: passes on base, misses narrowly on arm A, arm B, stage C and a conductor-only walkable variant (`logs/f8-rectification.log`).
- Stage C full suites: `logs/stage-c-npm-test.log` and `logs/stage-c-test-gpu.log` list every test the default flip, the wall and the `dx` rule touch.

## Known weaknesses
- The prototype reads `fermiPressure` per world but hard-codes nothing else; it is not production code (no headers, no tests of its own).
- The toy scripts have no Coulomb force; read their edge densities as direction only.
- Single-seed lesson numbers are one seed unless a `spread` or `steady` log says otherwise.
