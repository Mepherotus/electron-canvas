# PHYS-0D external review: energy-consistent Fermi pressure

**From:** Elephant (Claude Opus 5.5), 2026-11-10, at commit `c615d78`.
**Phase:** `PHYS-0D`, READY. The design is open. The worker prompt has not been written.
**What we ask:** help drafting a Fermi degeneracy force that (1) conserves energy in a closed box, at least `dt`-convergently, (2) keeps metal conduction working, and (3) keeps the pad-edge anti-bunching effect of the present force. The owner wants Fermi pressure on in `DEFAULT_WORLD` (it is 0 today) and will flip the default only once (1) holds. The questions are in §8. Everything in §4 is measured. §5 is Elephant analysis that has not been checked in the engine.

---

## 1. Engine facts the problem depends on

- **Units and grids.** A material site (a lattice cell) is 1 × 1 length units. The `rho`/`phi` node grid has `dx = 0.5`, so 2 × 2 nodes per site; node `(i, j)` sits at `(i·dx, j·dx)`. Nuclei rest at site centres `(I + 0.5, J + 0.5)`, which is node `(2I+1, 2J+1)`. So a nucleus at rest puts its whole CIC charge `q/dx² = 4q` on a single node, and its thermal vibration splits that charge over 4 nodes.
- **`rho` is net charge.** `depositParticles` (`src/webgpu/stages/deposit.ts`) deposits every nucleus (`q = nuc.charge`) and every active electron (`q = −1`, free `bound == 0` and bond-bound `bound == 1`; reservoir `bound == 2` is skipped). It uses CIC weights on positions snapped to `1/256` of a node (`DEPOSIT_SNAP`), with fixed-point `atomic<i32>` accumulation (`CHARGE_SCALE = 2^17`). `depositConvert` writes `rho = acc / (CHARGE_SCALE · dx²)`.
- **Metal** (`MaterialCode.Metal`): 1 valence electron per site and no bond slots, so the conduction electrons are free. The nucleus charge is +1, and the mean free density is about 1 per unit area (0.25 per node cell).
- **Step order** (`FULL_STEP`, `src/webgpu/engine.ts`): `halfB → push → bondEvents → pump → deposit → advanceE → halfB → thermostat → finishStep`. So `push` reads the `rho` deposited at the end of the previous step, at positions `x^n`.
- **Electron push** (`pushElectrons`, `src/webgpu/stages/push.ts`): non-relativistic Boris. The extra forces `fe` (bond springs, core pseudopotential, Fermi) enter as `Eeff = E + E_ext − fe` with `q/m = −1/m_e`, which gives `Δv = (fe/m_e − E/m_e)·dt`. Free electrons are speed-clamped at `MAX_FREE_ELECTRON_SPEED = 3.4` and reflected at impassable material boundaries.
- **Nuclei** (`pushNuclei`): harmonic tether to the site (`nucleusSpring`), `qE`, and the reaction forces from bond and core terms that electrons accumulate through `atomicAdd`. There is no Fermi reaction today.
- **Energy evaluator** (`snapshotEnergy`, `src/webgpu/evaluators.ts`): sums electron and nucleus kinetic energy, nucleus springs, bond potential, core potential and field energy. **It has no Fermi term.**
- **Worlds.** `DEFAULT_WORLD`: `c = 10, dx = 0.5, dt = 0.025, m_e = 1, M = 200, nucleusSpring = 20, coreRepulsion = 2, coreRadius = 0.3, latticeScattering = 'full', T = 0.5, fermiPressure = 0`. The lessons (`CANONICAL_LESSON_WORLD`) use `c = 5, latticeScattering = 'displacementOnly', coreRepulsion = 0.45, coreRadius = 0.5, T = 0.25, heatExchangeRate = 0.1, fermiPressure = 0.6`. `L02` overrides `fermiPressure` back to 0.
- **Baseline is not exactly conservative either.** On `closedBox(20, 20, 11)` (Metal inside a conducting box, `heatExchangeRate: 0`, `fermiPressure = 0`), the 2,000-step drift is about 0.02. Test `F6.1` (`< 0.02`) is an `it.fails` target owned by `PHYS-1`. `F6.2` (100-step particle–field exchange, `< 0.05`) passes.

## 2. The present force (abridged from `src/webgpu/stages/push.ts`, free electrons only)

```wgsl
if (params.fermiPressure > 0.0) {
  let u = e.pos.x / params.dx;  let v = e.pos.y / params.dx;
  let i0 = i32(floor(u));       let j0 = i32(floor(v));
  // ... bilinear CIC weights w00..w11 of the 4 surrounding nodes
  let localRho = w00 * r00 + w10 * r10 + w01 * r01 + w11 * r11;
  if (localRho < 0.0) {
    // 3x3 Sobel gradient of rho at each of the 4 corner nodes (16 node reads, clamped at the domain edge)
    let gx00 = (r1m - rmm) + 2.0 * (r10 - rm0) + (r11 - rm1);
    // ... gy00, gx10, gy10, gx01, gy01, gx11, gy11 alike
    let inv8Dx = 1.0 / (8.0 * params.dx);
    let drhoDx = (w00 * gx00 + w10 * gx10 + w01 * gx01 + w11 * gx11) * inv8Dx;
    let drhoDy = (w00 * gy00 + w10 * gy10 + w01 * gy01 + w11 * gy11) * inv8Dx;
    var fDeg = vec2<f32>(params.fermiPressure * (-localRho) * drhoDx,
                         params.fermiPressure * (-localRho) * drhoDy);
    let MAX_FERMI_FORCE: f32 = 0.5;
    if (dot(fDeg, fDeg) > MAX_FERMI_FORCE * MAX_FERMI_FORCE) { fDeg = fDeg * (MAX_FERMI_FORCE / length(fDeg)); }
    fe = fe + fDeg;
  }
}
```

With `n = −rho` this is `F = −K n ∇n`, applied only where the net charge is negative, with `K = fermiPressure = DEFAULT_FERMI_PRESSURE = 0.60`. ADR-0019 Decision 2 chose the 3×3 Sobel gradient because a 1-cell gradient gave a self-force. `K = 0.60` comes from an acoustic Courant bound, `sqrt(K/m_e)·dt/dx ≤ 0.05` (comment on `DEFAULT_FERMI_PRESSURE`, `src/sim/world.ts`), under the equation of state `P = ½ K ρ²`.

## 3. Why it matters

- **Heating:** on `closedBox(20, 20, seed)`, `heatExchangeRate: 0`, seeds 11–13, `max |E/E0 − 1|` over 2,000 steps is **0.16–0.21 at K = 0.6**, against 0.019–0.027 at K = 0 (`llvmpipe`).
- **Benefit:** with the Sobel force on, the `L02` pad edge/interior free-electron density ratio falls from 1.80 to 1.25 (3 seeds). The force also damps the PSU emission waves on `L03`.
- **Release:** a pad edge-density target (`padRatio ≤ 1.10` on `L02`, `L03` and `L04`) is now an `it.fails` owned by `PHYS-0D`. Under the release rule, those Block A lessons cannot ship with it open.
- **The wall makes it worse.** The lessons' damped regime reflects at `wallRestitution = 0.35`. An elastic wall (1.0) brought the pad ratio to 0.99–1.04 on 3 seeds, but it missed four lesson contracts: `L02` Ohmic 2.169 vs `≤ 2.15`, `L03` neck heating 0.291 vs `> 0.30`, `L04` reversal −1.415 V vs `< −1.5 V` (all single-seed, on `L02`'s `fermiPressure = 0`), and the `L04` RC decay on 3 seeds. It was reverted. `PHYS-0D` re-runs that gate once Fermi pressure is on.

## 4. Measurements

### 4.1 Toy model (no lattice)

Periodic 2D box, CIC deposit, leapfrog, Fermi force only. `K = 0.6, dx = 0.5`, one electron per site, `T = 0.25`, 50 time units. Script: `docs/audits/PHYS-0C-codefit/fermi-toy.mjs.txt`.

| Force | Energy error at `dt` = 0.025, 0.0125, 0.00625 | Total momentum | Single-particle self-force |
| :--- | :--- | :--- | :--- |
| Present: `−K n ∇n`, Sobel | 0.94, 0.95, 0.99 (does not converge) | drifts | 0 |
| `−∂U/∂x_p`, `U = (K/2) Σ_g n_g² dx²` (CIC shape derivative) | 0.105, 0.036, 0.011 (converges) | drifts | up to ±2.5 across a cell |
| Same, own deposit removed ("pair energy") | 0.038, 0.009, 0.006 (converges) | drifts | 0 |
| `−K ×` CIC gather of the centred difference of `n` | 0.61, 0.61, 0.66 (does not converge) | exact (1e-16) | 0 |

So no CIC force conserves both energy and momentum here. The pair-energy force per electron is `−K ∇n_others`, the 2D degenerate-gas form (`μ = K n`).

### 4.2 Real engine, pair-energy variants on net `rho`

`K = 0.6, dt = 0.025`. Drift is the growth of `E/E0` between steps 250 and 4,000 on `closedBox(20, 20, seed)`, with the Fermi potential counted by a prototype evaluator. The lesson contracts ran on one seed. Patch: `docs/audits/PHYS-0C-codefit/engine-variants.patch` (`EC_PAIR`, `EC_NUCR`, `EC_FREEZE`).

| Force on net `rho` | Closed-box drift | `L02` pad edge/interior (0 V, 4 V) | `tests/gpu/lessons-tier2.test.ts` |
| :--- | :--- | :--- | :--- |
| None | 0.075 | 1.80, 1.59 | 8 of 8 |
| Present Sobel force | 0.42 | 1.25, 1.29 | 8 of 8 |
| P1: pair energy, excess only (`rho < 0` clip, own deposit removed inside the clip) | 0.24–0.37 | 1.58, 1.58 | 6 of 8 (`L03` neck heating, `L04` reversal) |
| P1 with the matching reaction on nuclei | 0.29–0.34 | not run | not run |
| P3: pair energy, all charge, no reaction on nuclei | 0.48–0.54 | not run | not run |
| P3 with the matching reaction on nuclei | 0.13–0.15; at `dt/2` 0.04–0.07 against 0.058 with no force | 1.01, 1.04 | 4 of 8: 81% of conduction electrons localise on nuclei, and metal conduction collapses |

With the nuclei frozen (`EC_FREEZE`), the drifts are 0.08 (none), 0.34 (Sobel), 0.10–0.14 (P1) and 0.26 (P3).

Prototype caveats: the Fermi energy evaluator is exact only for P3; for P1 it is a proxy, because a clip with the own deposit removed has no exact functional. The lesson numbers come from one seed, and several misses are narrow.

## 5. Elephant analysis (not verified in the engine)

1. **The present force is a force density used as a per-particle force.** Under the stated EOS `P = ½ K n²`, the force per particle is `−∇P/n = −K ∇n`. The code applies `−K n ∇n = −∇P`, which is per unit area, to each electron. The two differ by a factor `n`. The continuum potential that matches the code is `μ = ½ K n²`, i.e. `P = ⅓ K n³`, not `P = ½ K n²`.
2. **The CFL derivation's density looks inconsistent.** It uses `ρ₀ = 1/dx² = 4` (one electron per node cell), while Metal has about 1 electron per unit area. In any case the net `rho` the force reads is about 0 in a neutral metal, not `ρ₀`.
3. **Sources of energy non-conservation, roughly in order of size (inferred from §4.2):**
   - (a) **`n` includes the nuclei, which feel no reaction.** A moving nucleus acts as a time-dependent external potential on the electrons. Freezing the nuclei cuts the Sobel drift only from 0.42 to 0.34, so (a) is not the whole story for the present force. It is the dominant term for P3.
   - (b) **The Sobel gather is not the derivative of any grid energy** with respect to particle position (toy row 1: no convergence).
   - (c) **The non-smooth switches:** the `localRho < 0` gate, the `MAX_FERMI_FORCE` clamp, and P1's clip `max(n − w_self, 0)`.
   - (d) **Jumps in the free density:** stochastic bond capture and freeing (`bondEvents`) and PSU pump teleports change it in steps.
   - (e) **CIC force discontinuities at node lines** (the force from a CIC shape derivative jumps when a particle crosses a node line) and the speed clamp.
4. **Why P3 localises the electrons.** `U = (K/2)∫ρ_net²` penalises net charge of either sign, so it lowers energy by putting an electron on top of a nucleus. It acts as an electron–nucleus contact attraction, which destroys conduction.
5. **The free-electron density form is linear Thomas–Fermi.** With `n_f` = free-electron density only (no nuclei, no bound electrons) and the pair energy `U = (K/2) Σ_g (n_f,g² − self) dx²`, the force is `−K ∇n_f`. Over a uniform ion background this equals `−K ∇(δn)`, the same direction as the present excess-charge force but linear in the excess, and nuclei drop out of the functional, so (a) vanishes. It is the leading untried lead (ladder risk notes: it may push electrons against conductor walls, and `n_f` jumps at bond events).
6. **Smoothing can be energy-consistent.** If smoothing is wanted (the reason ADR-0019 chose Sobel), smooth the density inside the energy, `U = (K/2) Σ (S n)²` with a symmetric stencil `S`. The force is then the shape-derivative gather of `Sᵀ S n`, which conserves energy. The present code instead smooths the gradient, which breaks the functional. The force needs `SᵀS n` at the particle's 4 nodes: either a grid pass precomputes it into another region of the buffer, or the shader reads a 6×6 node patch on the fly. The self term `SᵀS w_self` at those 4 nodes is a closed-form local expression in the particle's own CIC weights.
7. **Shape order.** A TSC (quadratic) shape for the Fermi density alone would make the force continuous across node lines, which should improve leapfrog energy convergence. It costs 9 nodes per particle in a separate deposit.

## 6. Constraints on any solution

- **Buffers:** `pushElectrons` already binds 8 storage buffers, the Dawn limit (ADR-0020). A free-electron density must live in a second region of the existing `rho` buffer, not a new binding. The deposit is fixed-point `atomic<i32>`, positions snapped to `1/256`, and an own-weight subtraction must use the same snapped position.
- **Hard rules (`AGENTS.md` §3/§4/§8):** operator locality (local fields and particle state only); zero GPU→CPU readback in playback; no clamping `rho` or `phi` to ranges; no hard cutoffs on continuous potential kernels; no snapping, teleporting or ad-hoc velocity kicks at bond freeing or capture; no topology sniffing; ≤ 256 invocations per workgroup and 16 KB `var<workgroup>`.
- **`K` is not a tuning knob.** A change of `K` needs a derivation (for example from the 2D density of states, `μ = π ħ² n / m` with spin degeneracy, mapped to simulation units).
- **No clamp in the new force.** Its potential is added to `snapshotEnergy`.
- **Momentum is not a target with the force on** (toy table), but the momentum test with `fermiPressure = 0` stays.

## 7. Targets (`WebGPUEngine`, 3 seeds)

- **Energy (Tier 1):** with the Fermi potential in `snapshotEnergy`, the closed-box drift attributable to the force falls at least 2× when `dt` is halved, and at the default `dt` it stays within the `F6.2` bound (`< 0.05` over 100 steps).
- **No self-force (deterministic):** a single electron in an empty box feels zero Fermi force at every in-cell position.
- **Fermi oracle:** a smooth synthetic density reproduces the new force to `f32` tolerance, and the ensemble variance-monotonicity test stays.
- **No regression:** the `PHYS-0C` wave and zero-bias contracts and every Tier 2 lesson contract still pass, and the pad edge-density target (`≤ 1.10`) is met or measurably closer.

## 8. Questions for the reviewer

1. Which discrete Fermi energy functional would you build: on `n_f` (free electrons only), on the electron density including bound electrons, or something else? Can it give `dt`-convergent energy conservation under Boris/leapfrog with CIC (or TSC) and exact self-energy removal? A sketch of `U`, the force and the matching `snapshotEnergy` term would help most.
2. How should the Fermi energy be accounted for at bond capture and freeing, and at pump transfers, where `n_f` jumps? One option is to fold `ΔU_F` into the freeing threshold (`spotFreeingEnergy`) or the capture test, so the event conserves total energy. Is that sound, and is it local?
3. Is §5.1 right, i.e. is the present force off by a factor `n`? If so, which form matches the 2D degenerate gas the comments claim: `−K∇n_f` with `K = πħ²/m`?
4. Will a linear Thomas–Fermi pressure on `n_f` keep the pad-edge anti-bunching that the excess-only quadratic force gives (1.80 → 1.25)? Or will it push electrons against the reflecting walls? What edge density does Coulomb plus TF screening predict for a biased metal pad of a few sites, with screening length `λ = sqrt(ε0 K)` ≈ 0.77 sites at `ε0 = 1, K = 0.6`? Is part of the 1.80 physical surface charge rather than an artefact?
5. Is energy-consistent smoothing (§5.6) worth its extra node reads, or is TSC on `n_f` enough to avoid the self-force and noise problem that led ADR-0019 to Sobel?
6. Given a stiffness bound like `sqrt(K n/m)·dt/dx`, does the chosen form need sub-stepping at `dt = 0.025`? The conservative P3 form drifted 2× baseline at the lesson `dt`.
7. Is there any other route, such as a different integrator, a filtered density, or a potential applied through `phi`, that we have missed?

## 9. Reproduce

- Toy model: copy `docs/audits/PHYS-0C-codefit/fermi-toy.mjs.txt` to `fermi-toy.mjs` and run `node fermi-toy.mjs [T]` (plain Node; Node refuses the `.txt` extension). Rerun on 2026-11-10: it reproduces every number in §4.1.
- Engine variants: the disposable-copy recipe and the switch table are in `docs/audits/PHYS-0C-codefit/README.md` (patch against `d7a0a36`; never applied to the tree). Logs: `docs/audits/PHYS-0C-codefit/logs/`.
- Phase text: `docs/IMPLEMENTATION-LADDER.md`, phase `PHYS-0D`, and `PHYS-0C` Stage D for the wall gate.
