# PHYS-0C code-fit prototypes (2026-11-10)

Evidence from the Elephant's code-fit pass on `PHYS-0C`, kept so the next Elephant or Worker can rerun it. The findings and decisions are in `docs/IMPLEMENTATION-LADDER.md` (phases `PHYS-0C`, `PHYS-0D`, `PHYS-2`); this folder holds only the means to reproduce them. The logs are evidence of one day's runs on `llvmpipe`. They are never a reference, a test constant or a gate (ADR-0021 Decision 6).

## Files
- `engine-variants.patch`: the disposable changes to `src/webgpu/stages/push.ts`, `src/webgpu/stages/pump.ts` and `src/sim/world.ts`, against commit `d7a0a36`. Every variant is selected by an environment variable read when the WGSL template is built, so the unpatched behaviour is the default. Never apply it to the working tree: it reads `process.env` inside `src/`.
- `proto.ts.txt`: edge/interior density on a lesson (`edges`), and closed-box or vacuum-box energy drift with a Fermi potential evaluator (`box`, `vac`).
- `waves.ts.txt`: pad fill and pump transfers per 20 steps over a long run.
- `fermi-toy.mjs.txt`: lattice-free toy integrator (periodic box, CIC, leapfrog) comparing four Fermi-force schemes. Plain Node, no GPU.
- `logs/`: trimmed output of the runs quoted in the ladder.

## Rebuild the disposable copy
```bash
W=$(mktemp -d) && git archive d7a0a36 src tests scripts package.json tsconfig.json vitest.config.ts vitest.gpu.config.ts | tar -x -C "$W" && ln -s "$PWD/node_modules" "$W/node_modules" && (cd "$W" && patch -p1 < "$OLDPWD/docs/audits/PHYS-0C-codefit/engine-variants.patch") && cp docs/audits/PHYS-0C-codefit/proto.ts.txt "$W/proto.ts" && cp docs/audits/PHYS-0C-codefit/waves.ts.txt "$W/waves.ts" && echo "$W"
```
Run from inside the copy, holding the GPU lock: `flock /tmp/electron-canvas-gpu.lock npx tsx proto.ts ...`.

## Switches (all optional)
| Variable | Effect | Default |
| :--- | :--- | :--- |
| `EC_FERMI` | WGSL condition for the present Sobel Fermi block (`false` disables it) | `(params.fermiPressure > 0.0)` |
| `EC_UNSTICK` | Gate of the four `localRho` contact-unsticking branches | `(params.sourceOn != 0u && params.fermiPressure > 0.0)` |
| `EC_REPL` | Gate of `needsInteriorReplenish` in the pump | `(params.fermiPressure > 0.0)` |
| `EC_LOW` | Expression for `maxLowAllow`; `1000000` removes the minus-pad cap (Stage B2) | reserve formula |
| `EC_HIGH` | Expression for `minHighKeep`; `highSites` is the neutral-pad rule | reserve formula |
| `EC_PAIR` | Pair-energy Fermi force: `P1` (excess only, own deposit removed inside the clip), `P2` (clip decided by the full density), `P3` (all charge, no clip). Use with `EC_FERMI=false`. | off |
| `EC_NUCR` | Reaction force on nuclei: `1` for `P3`, `P1` for `P1` | off |
| `EC_FREEZE` | `1` freezes the nuclei | off |
| `EC_REST` | `wallRestitution` of the damped regime | `0.35` |
| `WORLD`, `TAG`, `DT`, `NE` | `proto.ts` only: world overrides as JSON, a label, a time step, the electron count of `vac` | none |

## Commands used
```bash
npx tsx proto.ts edges f2-field-before-flow <V> <fermiPressure>     # 3 seeds, 800 steps, snapshot every 40 steps from 400
npx tsx proto.ts box <fermiPressure> <steps>                         # closedBox(20, 20, seed), seeds 11-13, sample every 250 steps
npx tsx waves.ts f1-wide-vs-narrow 6000 1                            # storyboard step index 1 is the 8 V step
npx vitest run --config vitest.gpu.config.ts tests/gpu/lessons-tier2.test.ts tests/gpu/pump.test.ts
node fermi-toy.mjs                                                   # optional argument: temperature
```

## Known weaknesses of these prototypes
- The Fermi potential evaluator in `proto.ts` is exact only for `P3`. For `P1` and `P2` it is a proxy, because a clip with the own deposit removed has no exact energy functional.
- The `vac` mode starts with fields that violate Gauss's law (no initial deposit or Poisson solve), so its total energy drifts even without a Fermi force. Read only its kinetic-energy trend.
- The lesson contracts ran on one seed. Several misses are narrow (`L03` neck heating 0.29 against 0.30, `L04` reversal −1.25 to −1.43 against −1.5, `L02` ratio 2.17 against 2.15); repeat on three seeds before treating them as failures.
- The wave trace and the zero-bias current used the default 600-step windows; the zero-bias window is too short to resolve its target.
