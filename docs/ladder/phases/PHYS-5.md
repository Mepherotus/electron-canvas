## Phase `PHYS-5`: MOSFET Surface-Channel Barrier Coupling, Depletion Balance & Telescoping Crossing Counters

* **Phase ID:** `PHYS-5`
* **Status:** DONE
* **Release:** v2.1
* **Roadmap:** Smooth semiconductor homojunction barrier coupling and exact telescoping crossing counters for MOSFET channel inversion
* **Depends On (Upstream):** `PHYS-4`, `SEC-1`
* **Depended On By (Downstream):** `6C`, `8.1`
* **Mutation Regression:** `GPU-ONLY-1`, `GPU-ONLY-2`, `PHYS-0D`, `PHYS-1A`, `PHYS-1B1`, `PHYS-1B2`, `PHYS-1C`, `PHYS-2A`, `PHYS-2B`, `PHYS-3`
* **Functional Description:**
  * **Operator-approved scope (`1D-C` + `DEBT-18` + `G0_planar_8ion` + `Option 1G-A` + `DEBT-20` + `Option DEBT-21-A`, locked 2026-12-27; closes `DEBT-17`, `DEBT-18`, `DEBT-20`, and `DEBT-21`):**
    * **Hard scope boundaries:** **`0` diff lines** in `src/ui/experiments.ts`, `lessons/*.json`, `src/ui/painter.ts`, `src/ui/bandProfile.ts`, and `index.html` (Phase `6C` owns authoring the `L10` `f9-mosfet-transistor` storyboard and `mosfet` stamp prefab); `DEFAULT_MATERIALS`, `DEFAULT_WORLD`, and `CANONICAL_LESSON_WORLD` remain frozen; `WGSL_PUSH` and `WGSL_BONDS` stay at **`8 / 8` storage buffers** (`0` added bindings); diagnostic Mehrstellen `phi` keeps **zero feedback** into `push.ts`, `bonds.ts`, or `E`; and zero global topology sniffing (`hasDiode`, `isReverseBias`, P/N centroids) or material-ID (`3`/`4`/`5`) branching is permitted.
    * **Root Cause 1 (`DEBT-17` Part 1 — Discontinuous cell-face homojunction barrier):** previously, `transitionDelta` (`src/webgpu/stages/push.ts`) treated the `+1.30 eV` (`5.2 k_B T` at `T = 0.25 eV`) `Donor <-> Silicon` and `Silicon <-> Acceptor` conduction-band steps as a zero-width impulse in `crossBarrier4Mom` at integer cell faces, reflecting `99.45%` of thermal `Donor` electrons before lateral Gate-induced electric fields inside the channel could lower the saddle. Replace discrete `Semiconductor <-> Semiconductor` face jumps for **`bound == 0u` free conduction electrons** with a strictly local, species-agnostic, upward-only $C^1$ polynomial Hermite band-offset potential $U_{\text{band}}(x, y)$ (`BAND_COLLAR_WIDTH = 0.22`) strictly over uncompensated real semiconductor host codes `isSemiconductorCode(hc)` (`0 < hc <= 8`, `bondSlots > 0 && bondStiffness > 0 && bindingEnergy < 3.5`, reading live `matEnergyOffset(u32(hc))`), while **excluding virtual compensated `hc == 9`** (`nSparse == pSparse > 0`, e.g. junction column `i = 35` in `L08` `f8-pn-diode`), where $U_{\text{band}}$ remains flat at `1.35 eV` with $\mathbf{F}_{\text{band}} = (0, 0)$ so `L08` `5 | 9 | 4` stays `0`-ULP unperturbed (`iFwdMean = +0.30445 A`, `iRevMean = -0.01083 A < 0.020 A`, `currRatio = 28.10x`, `condRatio = 12.97x`, `crossRatio = 7.00x`). Keep `bound == 1u` valence electrons on `nucBandOffset(nA)` / `siteStepOffset` and preserve `PHYS-2B`'s `blocksCrossInterfaceValence` (`src/webgpu/stages/bonds.ts:265`, `P3`) verbatim.
    * **Root Cause 2 (`DEBT-17` Part 2 — Sequential P-body depletion balance & buried-apron isolation):** on `G0_ExactA_y25`, dense `stride = 1` `Acceptor` accumulated $Q_{\text{dep}} = -16 e$ (drooping sequential `I_DS` to `-0.0257 A`), while buried `[24, 30) x [19, 21)` and `[40, 46) x [19, 21)` semiconductor aprons shunted `+0.070 A` around the closed `0 V` channel and sank `+7 V` Drain electrons. Lock **`G0_planar_8ion`** (`70x40`, `V_DS = +6.0 V`, `V_GS,ON = +7.0 V` inside existing `#slider-gate-voltage` `[-4, +8] V`, `warmSteps = 1_600` matching `f8-pn-diode`), placing a planar `10 x 4` P-Well `[30, 40) x [19, 23)` (`Silicon` host with `8` sparse `Acceptor` ions at `j in {19, 21} x i in {31, 34, 37, 39}` so `40 / 40` P-Well cells resolve via `effectiveHostCode` to `code 5` = `2.65 eV`, `20 / 20` channel cells `[30, 40) x [23, 25)` stay `code 3` = `1.35 eV`, and $|Q_{\text{dep,max}}| \le 8 e$) flanked by `Vacuum` at `[24, 30) x [19, 21)` and `[40, 46) x [19, 21)` with `Source Metal` Ohmic P-body tie `[24, 35) x [17, 19)` and Source-pad-centered `V_gs (10, 21) -> (35, 28.5)`.
    * **Root Cause 3 (`DEBT-18` — Exact telescoping particle-crossing counters):** `recordCrossing` (`src/webgpu/stages/push.ts:618`) and `CrossingCounter.record` (`src/sim/diagnostics.ts:122`) tested closed `t >= 0.0 && t <= 1.0`, double-counting pass-throughs landing on `d == 0` in `f32` (`+2` instead of `+1`) and miscounting touch-and-reverse bounces. Replace both with the exact half-plane sign-transition rule (`+1` iff `dOld < 0 && dNew >= 0`, `-1` iff `dOld >= 0 && dNew < 0`, `u in [0, 1]`) and align all bound-electron companion half-plane indicators in `tests/long/helpers/lessonContractsCollect.ts` (`insulatorHostedCount` `y >= 7.125`, `l04BoundRightCount` `x > 35`, `rcHpBoundRightCount` `x > 48`, plus `mosfet70x40` `y >= 25.125` and `y >= 26.9375`).
    * **Measured Stage 1C, Stage 1D & Stage 1G Calibration Summary (`HEAD 0036b95` PoC, `nvidia` `ampere`):**
      * *Dawn Tier 1 (`tests/gpu/tier1-bonds.test.ts` `18/18` green in `33.84 s`):* single-event `Donor`-collar freeing (`x = 4.86`, `|dE| = 1.26e-6 eV < 1e-5`), `Donor`-collar capture (`x = 4.84`, `|dE| = 8.13e-7 eV < 1e-5`), `Acceptor | code 9 | Donor` zero-double-smoothing (`maxSpeed === 0` at `x = 6.08` inside `Donor` next to `code 9` column `i = 5`), `Metal | Donor | Silicon` T-junction crossing (`relDe = 1.41e-7`), `DEBT-18` 4-case exact-on-line GPU/CPU pass-bounce (`+1, -1, 0, 0`, `maxTeleErr === 0`), and 3-seed closed `Donor | Silicon | Acceptor` trilayer (`2,000` steps, `maxRelDrift = [0.0181, 0.0176, 0.0186] <= 0.02`).
      * *Coupled RTX regression (Stage 1C & Stage 1D):* `l08SteadyDc` `iFwdMean = +0.30445 A`, `iRevMean = -0.01083 A`, `currRatio = 28.10x`, `condRatio = 12.97x`, `crossRatio = 7.00x`, `vac = 0`; `L08` storyboard `W_dep = [4.521, 4.389, 0.554, 13.736]`; `V14` direct `2.60 eV` `NP` (`Donor | Acceptor`) & `MADM` (`Metal | Acceptor | Donor | Metal`) closed-box `maxDrift <= 0.0086 <= 0.02`; `l04DcStep1` `iInExactMean = +2.40e-4 A`, `condCrossPerStep = [0, 0, 0]`, `freedSlots = 0`; shipped `32x20` `l10Mosfet` `4.005x`, `netOxRate = [0, 0, 0]`.
      * *Stage 1G `G0_planar_8ion` (`6` parallel RTX jobs in **`338.27 s <= 380 s`**, `loadavg [0.28, 0.10, 0.05] -> [0.14, 0.11, 0.07]`):*
        * Steady (`1,600` warm + `1,200` window steps, `dtWin = 30.0`, seeds `1..3`): `I_DS(0 V) = [-0.0283, +0.0612, -0.0066] A` (mean **`+0.0088 A`**) vs `I_DS(+7 V) = [+0.1408, +0.2545, +0.2389] A` (mean **`+0.2114 A`**, **`rProbe = 24.11x`**); `iDsExact(0 V) = [0.0000, +0.0333, -0.0667] A` (mean **`-0.0111 A`**) vs `iDsExact(+7 V) = [+0.2000, +0.2000, +0.2333] A` (mean **`+0.2111 A`**, **`rExact = 19.00x`**, `3/3 > 0.18 A`); `iCh(0 V) = [0.0000, -0.1000, 0.0000] A` (mean `-0.0333 A`) vs `iCh(+7 V) = [+0.1333, +0.2333, +0.0667] A` (mean **`+0.1444 A`**, swing **`+0.1778 A`**, `3/3 ON > OFF`); `n_ch(0 V) = [0, 0, 0]` vs `n_ch(+7 V) = [0.385, 2.692, 1.538]` (mean **`1.538`**, **`1,538x`**); `V_gs(0 V) = [+0.0661, -0.0120, -0.1431] V` (mean **`-0.0296 V`**).
        * Sequential 4-step (`0.0, +2.0, +7.0, +7.0 V`, `1,600` warm + `600` window steps/step, `dtWin = 15.0`): `mean(I_DS)` = `[+0.0617, +0.0719, +0.4350, +0.2556] A` (Step 3 = **`1.209x` Steady DC ON `+0.2114 A`**, **`29.15x` Steady `0 V`**, combined ON `(S2 + S3)/2 / S0 =` **`5.60x`**); `mean(iDsExact)` = `[+0.0667, +0.1333, +0.5111, +0.2889] A` (Step 3 = **`1.368x` Steady DC ON**); `mean(iCh)` = `[-0.0667, -0.0889, +0.2667, +0.2444] A` (Step 3 = **`0.917x` Step 2**); `mean(n_ch)` = `[0.000, 0.429, 2.095, 1.429]` (Step 3 = **`0.929x` Steady DC ON**); `18/18` windows `freeOx = freedOx = semiInOxOrGate = 0`, `|iGate25125| = |iGate269375| = 0`.
* **Architectural / Design Description:**
  * **1. `1D-C` Real-Host Upward Hermite Band-Offset Potential $U_{\text{band}}(x, y)$ (`src/webgpu/stages/push.ts`, `src/webgpu/stages/bonds.ts`, `src/webgpu/evaluators.ts`):**
    * **Constants & neighbor clamp:** define `const BAND_COLLAR_WIDTH: f32 = 0.22;` (`const BAND_COLLAR_WIDTH = 0.22;` in TypeScript). Define `semiNeighborOffset(i: i32, j: i32) -> f32` (and `semiNeighborOffsetTs` in `evaluators.ts`):
      ```wgsl
      fn semiNeighborOffset(i: i32, j: i32) -> f32 {
        if (i < 0 || i >= i32(params.sceneW) || j < 0 || j >= i32(params.sceneH)) {
          return -1e30;
        }
        let hc = effectiveHostCode(i, j);
        if (!isSemiconductorCode(hc)) {
          return -1e30;
        }
        return matEnergyOffset(u32(hc));
      }
      ```
      Because `isSemiconductorCode(hc)` (`push.ts:126`, `bonds.ts:37`, `isSemiconductorCodeTs` in `evaluators.ts:722`) already requires `hc > 0 && hc <= 8` with `bondSlots > 0 && bondStiffness > 0 && bindingEnergy < 3.5`, out-of-bounds cells, `Vacuum` (`0`), `Conductor` (`Metal`, `Contact*`, closed `Switch`), `Insulator` (`Eb = 22.0 >= 3.5`), open `Switch`, **and virtual compensated `hc == 9`** all return `-1e30` (`max(eSelf, -1e30) == eSelf`, zero collar bleed).
    * **In-cell potential `bandOffsetInCell(ci, cj, pos)` (`push.ts`), `posBandOffset(pos)` (`bonds.ts`), and `posBandOffsetTs(materials, width, height, x, y, switchOpen)` (`evaluators.ts`):**
      * For `posBandOffset(pos)` / `posBandOffsetTs`, let `ci = floor(pos.x)`, `cj = floor(pos.y)`. If out-of-bounds or `!isSemiconductorCode(hc)` where `hc = effectiveHostCode(ci, cj)`, delegate to `effectiveSiteOffset(ci, cj)` in `push.ts` (`siteStepOffset(ci, cj)` in `bonds.ts`; `siteStepOffsetTs(materials, width, height, ci, cj, switchOpen)` in `evaluators.ts`).
      * Inside a real semiconductor cell (`isSemiconductorCode(hc) == true`), clamp local coordinates relative to `(ci, cj)` (`fx = clamp(pos.x - f32(ci), 0.0, 1.0)`, `fy = clamp(pos.y - f32(cj), 0.0, 1.0)` so exact cell-face coordinates `facePos` in `faceTransitionDelta` stay inside `(ci, cj)` without `floor()` jumping into the neighbor cell):
        $$s_x = \operatorname{select}(-1, 1, f_x \ge 0.5),\quad d_x = \min(f_x, 1 - f_x),\quad u_x = \operatorname{clamp}\!\left(\frac{\delta - d_x}{\delta}, 0, 1\right),\quad a_x = u_x^2(3 - 2 u_x)$$
        (and identically $s_y, d_y, u_y, a_y$ with $\delta = \text{BAND\_COLLAR\_WIDTH} = 0.22$). With $m_{00} = E_{\text{self}} = \text{matEnergyOffset}(hc)$,
        $$m_{10} = \max(E_{\text{self}}, E_{\text{semi}}(c_i + s_x, c_j)),\quad m_{01} = \max(E_{\text{self}}, E_{\text{semi}}(c_i, c_j + s_y)),\quad m_{11} = \max(\max(m_{10}, m_{01}), E_{\text{semi}}(c_i + s_x, c_j + s_y)),$$
        return `m00` if `m10 == m00 && m01 == m00 && m11 == m00`, else $(1 - a_x)(1 - a_y)m_{00} + a_x(1 - a_y)m_{10} + (1 - a_x)a_y m_{01} + a_x a_y m_{11}$. Note: `bandOffsetInCell` contains **only** `matEnergyOffset` band offsets — **never** `fermiSiteDeficit`, which is already integrated continuously as `-params.fermiPressure * grad(fermiSiteDeficit)` in `pushElectrons` and accounted via `defNode` in `evaluators.ts`.
      * **Smoothness, stability & T-junction continuity:** every cell holds a flat `[0.22, 0.78]^2` `0`-ULP plateau around `(ci + 0.5, cj + 0.5)` where $u_x = u_y = 0$ (so the $s_x, s_y$ quadrant switch at $0.5$ occurs where $a = a' \equiv 0$). Across any shared `Semiconductor <-> Semiconductor` face, $a_{\perp} = 1$, $a'_{\perp} = 0$, and commutativity/associativity of $\max$ make $U_{\text{from}}(\mathbf{r}_{\text{face}}) \equiv U_{\text{to}}(\mathbf{r}_{\text{face}})$ identically even at 4-way T-junction corners. Peak collar force is $1.5 \times 1.30 / 0.22 = 8.86\text{ eV/cell}$ ($\Delta v_{\max} = 0.222 \ll c = 5$, $\ge 5$ steps across $\delta$) across `1.30 eV` `Donor | Silicon` / `Silicon | Acceptor` steps and $1.5 \times 2.60 / 0.22 = 17.73\text{ eV/cell}$ ($\Delta v_{\max} = 0.443 \ll c = 5$, $\sim 4$ steps across $\delta$) across direct `2.60 eV` `Donor | Acceptor` steps (`V14` `NP`/`MADM` closed-box drift `<= 0.0086 <= 0.02`).
    * **Exact force `bandForceAt(pos)` & boundary-crossing seam (`src/webgpu/stages/push.ts`):**
      * Differentiate $U_{\text{band}}$ analytically: `dax = f32(sx) * (6.0 * ux * (1.0 - ux)) / BAND_COLLAR_WIDTH`, `day = f32(sy) * (6.0 * uy * (1.0 - uy)) / BAND_COLLAR_WIDTH`, `dUdx = dax * ((1.0 - ay) * (m10 - m00) + ay * (m11 - m01))`, `dUdy = day * ((1.0 - ax) * (m01 - m00) + ax * (m11 - m10))`, returning `vec2<f32>(-dUdx, -dUdy)` (`(0, 0)` when out-of-bounds, `!isSemiconductorCode(hc)`, or `m10 == m00 && m01 == m00 && m11 == m00`).
      * In `pushElectrons`, inside the `else if (e.bound == 0u)` free-electron block immediately after the Fermi-pressure block, add `fe = fe + bandForceAt(e.pos);` (`M2`). Never apply `bandForceAt` to `e.bound == 1u`.
      * In `transitionDelta(iFrom, jFrom, iTo, jTo)`: keep the open-`Switch` `1e30` guard and `if (mFrom == mTo) { return 0.0; }` (`PHYS-1C` `C1`) **verbatim**, then add `if (isSemiconductorCode(mFrom) && isSemiconductorCode(mTo)) { return 0.0; }` (`M1`) right before `if (paramDampedWall() && mFrom > 0 && mTo <= 0) { return 1e30; }`.
      * Add `faceTransitionDelta(iFrom, jFrom, iTo, jTo, facePos: vec2<f32>) -> f32`: call `let base = transitionDelta(iFrom, jFrom, iTo, jTo); if (base >= 1e20) { return base; }` (preserving `1e30` `Vacuum` and open-`Switch` walls); when both cells are in-bounds and `isSemiconductorCode(mFrom) != isSemiconductorCode(mTo)` (`M4`, covering `Conductor <-> Semiconductor`, `Insulator <-> Semiconductor`, and `code 9 <-> Semiconductor`), return `computeDelta(bandOffsetInCell(iTo, jTo, facePos), bandOffsetInCell(iFrom, jFrom, facePos))` (pure `matEnergyOffset` difference — never `fermiSiteDeficit`), else return `base`.
      * Thread `yCross` into `handleXCrossing(..., xEdge, yCross, pv, m)` (`facePos = vec2<f32>(xEdge, yCross)`) and `xCross` into `handleYCrossing(..., yEdge, xCross, pv, m)` (`facePos = vec2<f32>(xCross, yEdge)`), keeping `contactSaddleBoost` untouched. In `crossMaterialBoundary`, compute `tx = select(0.0, clamp((xEdge - xOld) / dx, 0.0, 1.0), dx != 0.0)`, `ty = select(0.0, clamp((yEdge - yOld) / dy, 0.0, 1.0), dy != 0.0)`, `yAtX = yOld + tx * dy`, `xAtY = xOld + ty * dx`; on two-axis crossings (`crossedX && crossedY`), mirror the second crossing coordinate across the reflected face when the first axis reflects (`xAtY2 = select(xAtY, clamp(2.0 * xEdge - xAtY, f32(iOld), oneUlpBelow(f32(iOld + 1))), iInter == iOld)` and symmetrically `yAtX2`); restrict the diagonal corner check strictly to `if (iFinal != iOld && jFinal != jOld)` evaluating `let stepFinal = faceTransitionDelta(iOld, jOld, iFinal, jFinal, vec2<f32>(xEdge, yEdge));`, keeping `let deltaFinal = max(0.0, stepFinal); if (deltaFinal > initialEkin)` with `pv.vel.x = -pvIn.vel.x; pv.vel.y = -pvIn.vel.y;` and both `pv.pos.x = reflectIntoCell(pv.pos.x, iOld); pv.pos.y = reflectIntoCell(pv.pos.y, jOld);` clamps.
    * **Valence-bond & evaluator seams (`src/webgpu/stages/bonds.ts`, `src/webgpu/evaluators.ts`):**
      * In `bonds.ts`, replace the 1-line body of `posBandOffset(pos: vec2<f32>)` (`:246`) with the `1D-C` Hermite collar (`M5`), while keeping `nucBandOffset(nA)` on `siteStepOffset` and leaving `blocksCrossInterfaceValence` (`:265`, `PHYS-2B` `P3`) **100% untouched**.
      * In `evaluators.ts`, replace `siteStepOffsetTs(ctx.materials, width, height, Math.floor(ex), Math.floor(ey), !!ctx.switchOpen)` for free electrons in **both** `snapshotEnergy` (`:211`) and `subBoxEnergyAndBathPower` (`:605`) with `posBandOffsetTs(ctx.materials, width, height, ex, ey, !!ctx.switchOpen)` (`M6`), keeping active vacant-slot `hostOff` on `siteStepOffsetTs`.
  * **2. `DEBT-18` Exact Telescoping Half-Plane Crossing Rule (`src/webgpu/stages/push.ts`, `src/sim/diagnostics.ts`, `tests/long/helpers/lessonContractsCollect.ts`):**
    * For directed counter segment $\mathbf{a} = (x_0, y_0) \to \mathbf{b} = (x_1, y_1)$ with $\mathbf{ab} = \mathbf{b} - \mathbf{a}$ (`abLenSq = abx * abx + aby * aby`; skip if `!(abLenSq > 0)`), define signed cross products:
      $$d_{\text{old}} = ab_x (y_{\text{old}} - a_y) - ab_y (x_{\text{old}} - a_x),\qquad d_{\text{new}} = ab_x (y_{\text{new}} - a_y) - ab_y (x_{\text{new}} - a_x).$$
      Partition $\mathbb{R}^2$ into $H_- = \{d < 0\}$ and $H_+ = \{d \ge 0\}$:
      * `crossPos = dOld < 0.0 && dNew >= 0.0` (`+1`), `crossNeg = dOld >= 0.0 && dNew < 0.0` (`-1`) (`M7` in `push.ts:618`, `M8` in `src/sim/diagnostics.ts:122`).
      * Only when `crossPos || crossNeg` (where `denom = dNew - dOld` is strictly non-zero!), compute `t = clamp(-dOld / denom, 0.0, 1.0)`, intersection offset `ix = xOld + t * (xNew - xOld) - ax`, `iy = yOld + t * (yNew - yOld) - ay`, and `u = (ix * abx + iy * aby) / abLenSq`; record `+1` (`crossPos`) or `-1` (`crossNeg`) iff `u >= 0.0 && u <= 1.0`.
    * **Companion half-plane alignment (`tests/long/helpers/lessonContractsCollect.ts`):**
      * `insulatorHostedCount` (`:2557`, line `(0, 7.125) -> (32, 7.125)`, $d = 32(y - 7.125) \ge 0 \iff y \ge 7.125$): change `<= 7.125` to `< 7.125` (`if (snap.electrons.y[i]! < 7.125) continue;`).
      * `l04BoundRightCount` (`:2188`, line `(35, 15) -> (35, 25)`, $d = -10(x - 35) < 0 \iff x > 35$): change `>= 35` to `> 35` (`snap.electrons.x[i]! > 35`).
      * `rcHpBoundRightCount` (`:3126`, line `(48, 27) -> (48, 37)`, $d = -10(x - 48) < 0 \iff x > 48$): change `x >= 48` to `x > 48` (`rcLpBoundAboveCount` at `:3115` already uses `y >= 32` matching $d \ge 0$).
  * **3. Locked `G0_planar_8ion` `70x40` MOSFET Contract & Opt-In `test:long:rtx:mosfet` Suite (`package.json`, `tests/long/helpers/lessonContractsCollect.ts`, `tests/long/mosfet-70x40.test.ts`, `tests/gpu/lesson-contracts-collect.test.ts`, `tests/gpu/lessons-tier2.test.ts`):**
    * **`export function buildMosfet70x40Planar8IonScene(seed: number, vDs = 6.0): Scene`** (`70x40`, `CANONICAL_LESSON_WORLD`, `DEFAULT_MATERIALS`, setting `scene.source = { voltage: vDs, on: true }`; Gate voltage `vgs` is applied separately on the controller via `session.lastGateVoltage = 0.0` + `ctrl.setGateVoltage(vgs)`):
      * `Source ContactMinus [6, 14) x [17, 25)` (electrode `#1`), `Source Metal [14, 24) x [17, 25)` + Ohmic P-body tie `[24, 35) x [17, 19)`,
      * `Vacuum` flanks at `[24, 30) x [19, 21)` and `[40, 46) x [19, 21)`,
      * Planar `10 x 4` P-Well `[30, 40) x [19, 23)`: `paintRect(scene, 30, 19, 40, 23, MaterialCode.Silicon)` then set `scene.materials[j * 70 + i] = MaterialCode.Acceptor` at **`j in {19, 21}` and `i in {31, 34, 37, 39}`** (`8` sparse `Acceptor` ions -> `40/40` P-Well cells `effectiveHostCode == 5`, `0` orthogonal `Acceptor` pairs, `20/20` channel cells `effectiveHostCode == 3`),
      * `N+ Source Donor [24, 30) x [21, 25)`, `N+ Drain Donor [40, 46) x [21, 25)`, surface `Silicon` channel `[30, 40) x [23, 25)`,
      * `Drain Metal [46, 56) x [21, 25)`, `Drain ContactPlus [56, 64) x [17, 25)` (electrode `#2`),
      * `Gate Oxide Insulator [28, 42) x [25, 27)` (`2` cells thick), `Insulated Gate ContactPlus [29, 41) x [27, 30)` (electrode `#3`, `isInsulatedGate === true`).
    * **Probes, Summary Types & Unambiguous Sign Conventions (`stepsPerFrame = 4`, `dtWin = windowFrames * 4 * world.dt`):**
      * `V_channel`: voltmeter `(26, 24) -> (44, 24)`; `V_gs`: voltmeter `(10, 21) -> (35, 28.5)`;
      * `I_DS` (`id: 'i-ds'`): ammeter `(51, 25) -> (51, 21)` (`y1 < y0 => sign = -1` in `lineCurrent`, mapping `+x` Source-to-Drain electron flow $J_x < 0$ to **`+A`**);
      * `iDsExact` (`id: 'i-ds'`, `CrossingCounter(51, 25, 51, 21)`, $d = +4(x - 51)$): **`iDsExact = +(cIdsEnd - cIdsStart) / dtWin`** (`+x` electron crossings give `dOld < 0 -> dNew >= 0` => `+1` => **`+A`**);
      * `iCh` (`id: 'ch-35'`, ammeter/counter `(35, 23) -> (35, 25)`, $d = 2(35 - x)$): **`iCh = -(cChEnd - cChStart) / dtWin`** (`+x` electron crossings give `dOld >= 0 -> dNew < 0` => `-1`, negated to **`+A`**);
      * Mid-oxide horizontal counters `ox-lo` `(0, 25.125) -> (70, 25.125)` and `ox-hi` `(0, 26.9375) -> (70, 26.9375)` ($d = 70(y - y_{\text{line}}) \ge 0 \iff y \ge y_{\text{line}}$): **`iGate = Math.abs((cEnd - cStart) - (insHostedEnd - insHostedStart)) / dtWin`** where `insHosted` counts `Bound` electrons with `y >= yLine` and `hostMaterialOfSlot === MaterialCode.Insulator`.
      * `channelFreeMean` (`n_ch`): mean count of `Free` electrons in `x in [30, 40) && y in [23, 25)` across `startSnap` plus mid-window snapshots sampled every `25` frames (`(f + 1) % 25 === 0`); `freeOx` (in `[28, 42) x [25, 27)`), `freedOx` (vacant active `Insulator` slots in `[28, 42) x [25, 27)`), and `semiInOxOrGate` (`Bound` non-`Insulator`-hosted electrons at `y >= 25.0 && x in [27, 43)`) take `Math.max` across `startSnap`, `25`-frame snapshots, and `endSnap`.
      * Export `Mosfet70x40WindowSummary` (`{ vgs, warmSteps, windowSteps, iDsProbe, iDsExact, iCh, chCrossDelta, vChannel, vGs, freeOx, freedOx, semiInOxOrGate, iGate25125, iGate269375, pBodyHolesEnd, channelFreeMean }`) and `Mosfet70x40Summary` (`{ seeds: number[]; steady: Array<{ seed: number; off: Mosfet70x40WindowSummary; on: Mosfet70x40WindowSummary }>; sequential: Array<{ seed: number; steps: Mosfet70x40WindowSummary[] }> }`).
    * **Opt-in collector wiring & timing/failure policy (`PERF-1` timing protection — `0` added jobs in default `test:long:rtx`):**
      * Add `includeMosfet70x40?: boolean` (default **`false`** in `resolveCollectorConfig`), `mosfet70x40?: Mosfet70x40Summary | null` on `LessonContractsArtifact` (`null` when disabled), `MOSFET_70X40_OPTIONS` (all non-MOSFET switches `false`, `presetIds: []`, `includeMosfet70x40: true`), and `2` `ContractJob` kinds (`mosfet70x40Steady` across seeds `1..3` at `estimatedCostSteps = 5_600` running `0.0 V` and `+7.0 V` from fresh neutral start at `1_600` warm + `1_200` window steps, and `mosfet70x40Sequential` across seeds `1..3` at `estimatedCostSteps = 8_800` running `0.0, +2.0, +7.0, +7.0 V` sequentially on one controller at `1_600` warm + `600` window steps/step; **`6` flat jobs total**, keeping default `planContractJobs()` at **`126` jobs** and `RC_FEASIBILITY_OPTIONS` at **`18` jobs**).
      * Add `"test:long:rtx:mosfet": "node scripts/gpu-session.mjs --adapter nvidia -- npx vitest run --config vitest.long.config.ts tests/long/mosfet-70x40.test.ts"` to `package.json`. In `tests/long/mosfet-70x40.test.ts`, guard with `describe.skipIf(!process.env.EC_GPU_SESSION_CDP && process.env.EC_RUN_MOSFET_70X40_DAWN !== '1')` (matching `tests/long/rc-filters.test.ts`), run `runChromeLessonContracts(cdpBase, MOSFET_70X40_OPTIONS, undefined, { workers })` once in `beforeAll`, write `artifacts/long/mosfet-70x40.json`, and assert **Option `1G-A` Gates `(a)`–`(d)`**:
        * **Gate `(a)` (3-seed steady ensemble):** `mean(I_DS,+7V) / Math.max(Math.abs(mean(I_DS,0V)), 1e-3) >= 5.0`, `mean(iDsExact,+7V) / Math.max(Math.abs(mean(iDsExact,0V)), 1e-3) >= 5.0`, `mean(n_ch,0V) < 0.05`, `mean(n_ch,+7V) >= 0.50`, `mean(n_ch,+7V) / Math.max(mean(n_ch,0V), 1e-3) >= 10.0`, `mean(iCh,+7V) > 0.12`, `mean(iCh,+7V) - mean(iCh,0V) > 0.12`, `Math.abs(mean(V_gs,0V)) < 0.15`, and `3/3` `Math.abs(V_gs,0V(s)) < 0.25`.
        * **Gate `(b)` (`3/3` per-seed steady floors & dominance):** for every seed `s in {1, 2, 3}`, `iDsExact,+7V(s) > 0.18`, `iDsExact,+7V(s) > iDsExact,0V(s)`, `I_DS,+7V(s) > 0.12`, `I_DS,+7V(s) > I_DS,0V(s)`, `n_ch,+7V(s) > 0.25`, and `iCh,+7V(s) > iCh,0V(s)`.
        * **Gate `(c)` (4-step sequential `0.0, +2.0, +7.0, +7.0 V` Steady-DC-anchored non-droop):** `mean(I_DS,step3) >= 0.85 * mean(I_DS,steady +7V)`, `mean(iDsExact,step3) >= 0.85 * mean(iDsExact,steady +7V)`, `mean(iCh,step3) >= 0.80 * mean(iCh,step2)`, `mean(n_ch,step0) < 0.05`, `mean(n_ch,step2) >= 0.50`, `mean(n_ch,step3) >= Math.max(0.50, 0.80 * mean(n_ch,steady +7V))`, `mean(I_DS,step3) / Math.max(Math.abs(mean(I_DS,steady 0V)), 1e-3) >= 5.0`, and `(0.5 * (mean(I_DS,step2) + mean(I_DS,step3))) / Math.max(Math.abs(mean(I_DS,step0)), 1e-3) >= 5.0`.
        * **Gate `(d)` (Zero oxide leakage across all `18/18` steady & sequential windows):** `freeOx === 0`, `freedOx === 0`, `semiInOxOrGate === 0`, `iGate25125 < 0.01`, `iGate269375 < 0.01`.
      * **Timing & red-gate policy:** `test:gpu:ci <= 100 s`, `test-gpu.sh <= 240 s`, `test:long:rtx <= 1,100 s`, and `test:long:rtx:mosfet <= 380 s` are idle-host (`loadavg < 1.0`) performance gates (if host load spiked during a run, rerun once on an idle host and record elapsed wall time + `loadavg`). Every assertion in `test:long:rtx` and `test:long:rtx:mosfet` is binding: on any red assertion or persistent idle-host timeout, never alter seeds, geometry, or thresholds — record measured values via `ladder note PHYS-5`, set `ladder status-set PHYS-5 BLOCKED`, and stop.
      * Update `tests/gpu/lesson-contracts-collect.test.ts` (live path) to assert `expect(directArtifact.mosfet70x40).toBeNull();` on disabled runs and add a unit test pinning `planContractJobs(MOSFET_70X40_OPTIONS)` (`6` jobs: `3` `mosfet70x40Steady` + `3` `mosfet70x40Sequential`, keeping default `planContractJobs()` at `126` jobs). Add a fast 1-seed Dawn `G0_planar_8ion` plumbing/oxide/host-code smoke (`seed = 1, vDs = 6.0, V_GS = 0.0 V, 20` frames = `80` steps: finite `V_channel`/`V_gs`/`I_DS`, `freeOx = freedOx = semiInOxOrGate = 0`, `iGate25125 = iGate269375 = 0`, `40/40` P-Well `effectiveHostCode == 5`, `20/20` channel `effectiveHostCode == 3`; settled `1,600`-step `|V_gs(0 V)| < 0.25 V` is enforced by `mosfet-70x40.test.ts` Gate `(a)`) in `tests/gpu/lessons-tier2.test.ts`.
  * **4. Pre-Authored `docs/audits/PHYS-5-mutants.json` (`M1`–`M8`) & ADR Amendments:**
    * Pre-authored on disk by Elephant (`8/8 OK` verified in disposable PoC across snippet, TypeScript, and Dawn WGSL compilation alongside all `10` `Mutation Regression` specs; `0` `target_test_reads_source`).
    * Append dated `## Amendment (December 2026) — ...` sections to `docs/adr/0005-non-particle-holes-as-bond-vacancies.md` (documenting `1D-C` `BAND_COLLAR_WIDTH` by symbol & file path without quoting raw tuned numeric literals, `isSemiconductorCode` exclusion of virtual compensated `code 9`, `bound == 0u` restriction, universal clamped `faceTransitionDelta`, and `G0_planar_8ion` `effectiveHostCode == 5` P-Well vs `L08` `code 9` junction column), `docs/adr/0018-explicit-solver-regime-configuration.md` (superseding `ADR-0018`'s `PHYS-2B` discrete `Semiconductor <-> Semiconductor` `transitionDelta` clause in favor of `1D-C` continuous $U_{\text{band}}$ + `faceTransitionDelta`), and `docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md` (documenting `DEBT-18` half-plane `recordCrossing` / `CrossingCounter.record` telescoping and companion `d >= 0` / `d < 0` bound-carrier indicators).
  * **5. `DEBT-20` (Landed in `fef1945`) & `Option DEBT-21-A` `0`-ULP D3D12 `DXC` WGSL De-Inlining + `25`-Step FIFO `V14` Staging:**
    * **`DEBT-20` (`fef1945`, keep intact):** `runTier1BondsV14Job` keeps `0..2,000`-step conservation untouched across all `12` `V14` jobs, and on all `3` `MADM` seeds runs `stepDrained(smokeGpu, 2000, 100)` -> `(cWarm, polWarm)` + `stepDrained(smokeGpu, 8000, 200)` -> `(cEnd, polEnd)` with `madmCrossFaceBoundPolarization(smokeState, snap, 8.0)` (`(bound === Bound && hostSiteX >= 8.0 && x <= 8.0) - (bound === Bound && hostSiteX < 8.0 && x > 8.0)`), asserting `madmMeanI < 0.02 A` across all `3` `MADM` seeds (`[0, 0, 0] A` measured on RTX).
    * **`DEBT-21` Part A — `0`-ULP `Object.is`-Identical WGSL De-Inlining (`src/webgpu/stages/push.ts`, `src/webgpu/stages/bonds.ts`, `src/webgpu/evaluators.ts`; `11/11` mutant specs `0 INVALID`, Dawn cold create `9.2 s -> 1.1 s` [`8.08x`], `20/20` scalars `Object.is` identical to `ac4a95e`):**
      1. **1D `effectiveHostCode` loop (`push.ts` & `bonds.ts`):** replace the nested 2D `for (var dj = -1..1) { for (var di = -1..1) { ... } }` loop inside `effectiveHostCode` with:
         ```wgsl
         for (var k: i32 = 0; k < 9; k = k + 1) {
           if (k == 4) { continue; }
           let di = (k % 3) - 1;
           let dj = (k / 3) - 1;
           let sd = isSparseDopantIon(i + di, j + dj);
           if (sd > 0) { nSparse = nSparse + 1; }
           else if (sd < 0) { pSparse = pSparse + 1; }
         }
         ```
      2. **Interior `[0.22, 0.78]^2` plateau early exit & single-call-site neighbor loop (`push.ts`, `bonds.ts`, `evaluators.ts`):**
         * In `posBandOffset` (`src/webgpu/stages/bonds.ts`), add `if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) { return eSelf; }` immediately after `let dy = min(fy, 1.0 - fy);`, keeping **`M5`** (`let m10 = max(eSelf, semiNeighborOffset(ci + sx, cj));\n  let m01 = max(eSelf, semiNeighborOffset(ci, cj + sy));`) single-match verbatim.
         * In `posBandOffsetTs` (`src/webgpu/evaluators.ts`), add `if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) return eSelf;` immediately after `const dy = Math.min(fy, 1 - fy);`, keeping **`M6`** single-match verbatim.
         * In `bandOffsetInCell` and `bandForceAt` (`src/webgpu/stages/push.ts`), check bounds first, early-exit `if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH)` (`return eSelf;` / `return vec2<f32>(0.0, 0.0);` — checking `dx`/`dy` even before `effectiveHostCode(ci, cj)` in `bandForceAt`!), avoid calling `effectiveSiteOffset` a second time when `!isSemiconductorCode(hc)` in `bandOffsetInCell`, and fold the 3 neighbor lookups into `1` `semiNeighborOffset` call site (`M3` preserved verbatim):
           ```wgsl
           var m10 = eSelf;
           var m01 = eSelf;
           var m11 = eSelf;
           for (var nb: i32 = 0; nb < 3; nb = nb + 1) {
             if (nb == 0 && ux == 0.0) { continue; }
             if (nb == 1 && uy == 0.0) { continue; }
             if (nb == 2 && (ux == 0.0 || uy == 0.0)) { continue; }
             let ni = select(ci, ci + sx, nb != 1);
             let nj = select(cj, cj + sy, nb != 0);
             let eNbr = semiNeighborOffset(ni, nj);
             if (nb == 0) { m10 = max(eSelf, eNbr); }
             else if (nb == 1) { m01 = max(eSelf, eNbr); }
             else { m11 = max(max(m10, m01), eNbr); }
           }
           if (ux == 0.0 || uy == 0.0) {
             m11 = max(m10, m01);
           }
           ```
      3. **Single-call-site `faceTransitionDelta` in `crossMaterialBoundary` (`src/webgpu/stages/push.ts`, `7 -> 1` sites):** remove `handleXCrossing` and `handleYCrossing`, and replace the `if (crossedX && !crossedY) ...` + post-branch `stepFinal` blocks in `crossMaterialBoundary` with `1` `for (var passIdx: i32 = 0; passIdx < 3; passIdx = passIdx + 1)` loop calling `faceTransitionDelta` once (`M1`, `M2`, `M4`, `M7`, and all `PHYS-1A`/`1C`/`2A`/`2B` snippets stay single-match):
         ```wgsl
         let xFirst = crossedX && (!crossedY || tx <= ty);
         let stepCount = select(1, 2, crossedX && crossedY);
         for (var passIdx: i32 = 0; passIdx < 3; passIdx = passIdx + 1) {
           if (passIdx >= stepCount && passIdx < 2) { continue; }
           var doX = false;
           var iFrom = iOld;
           var jFrom = jOld;
           var iTo = iNew;
           var jTo = jNew;
           var facePos = vec2<f32>(xEdge, yEdge);
           if (passIdx == 2) {
             let iFinal = i32(floor(pv.pos.x));
             let jFinal = i32(floor(pv.pos.y));
             if (iFinal == iOld || jFinal == jOld) { continue; }
             iTo = iFinal;
             jTo = jFinal;
           } else {
             doX = select(!xFirst, xFirst, passIdx == 0);
             if (doX) {
               jTo = jFrom;
               facePos = vec2<f32>(xEdge, yAtX);
               if (passIdx == 1) {
                 let jInter = i32(floor(pv.pos.y));
                 jFrom = jInter;
                 jTo = jInter;
                 let yAtX2 = select(yAtX, clamp(2.0 * yEdge - yAtX, f32(jOld), oneUlpBelow(f32(jOld + 1))), jInter == jOld);
                 facePos = vec2<f32>(xEdge, yAtX2);
               }
             } else {
               iTo = iFrom;
               facePos = vec2<f32>(xAtY, yEdge);
               if (passIdx == 1) {
                 let iInter = i32(floor(pv.pos.x));
                 iFrom = iInter;
                 iTo = iInter;
                 let xAtY2 = select(xAtY, clamp(2.0 * xEdge - xAtY, f32(iOld), oneUlpBelow(f32(iOld + 1))), iInter == iOld);
                 facePos = vec2<f32>(xAtY2, yEdge);
               }
             }
           }
           let delta = faceTransitionDelta(iFrom, jFrom, iTo, jTo, facePos);
           if (passIdx == 2) {
             let deltaFinal = max(0.0, delta);
             if (deltaFinal > initialEkin) {
               pv.vel.x = -pvIn.vel.x;
               pv.vel.y = -pvIn.vel.y;
               pv.pos.x = reflectIntoCell(pv.pos.x, iOld);
               pv.pos.y = reflectIntoCell(pv.pos.y, jOld);
             }
           } else {
             let saddle = contactSaddleBoost(iFrom, jFrom, iTo, jTo);
             if (delta != 0.0 || saddle != 0.0) {
               let nHat = select(vec2<f32>(0.0, select(-1.0, 1.0, pv.vel.y >= 0.0)), vec2<f32>(select(-1.0, 1.0, pv.vel.x >= 0.0), 0.0), doX);
               let step = crossBarrier4Mom(pv.vel, nHat, delta, saddle, m);
               pv.vel = step.vel;
               if (step.reflected != 0u) {
                 if (doX) { pv.pos.x = reflectIntoCell(2.0 * xEdge - pv.pos.x, iFrom); }
                 else { pv.pos.y = reflectIntoCell(2.0 * yEdge - pv.pos.y, jFrom); }
               }
             }
           }
         }
         ```
      4. **Hoist loop-invariant `eCaptureFreeBase` in `captureChoose` (`src/webgpu/stages/bonds.ts`):** immediately after `let siteI = i32(floor(e.pos.x));\n  let siteJ = i32(floor(e.pos.y));\n  let r = 1;` (keeping `PHYS-2B:P17` and `PHYS-3:U9` exact single-match!), compute `let eCaptureFreeBase = posBandOffset(e.pos) + localCoreEnergy(e.pos) - fermiDeltaCapture(e.pos, e.oldPos);`, and inside the `(sj, si, dir, sub)` loop replace `let uFreeCand = (posBandOffset(e.pos) - nucBandOffset(nA)) + localCoreEnergy(e.pos) - fermiDeltaCapture(e.pos, e.oldPos);` with `let uFreeCand = eCaptureFreeBase - nucBandOffset(nA);`.
    * **`DEBT-21` Part B — `25`-Step FIFO Staging & Staggered `V14` LPT Costs (`tests/long/helpers/lessonContractsCollect.ts`, `8`-worker RTX `12`-job `V14` `2,004.9 -> 427.4` worker-s / `63.9 s` pool):**
      1. Import `unpackElectrons, unpackNuclei, type ElectronArrays, type NucleusArrays` from `'../../../src/webgpu/layout.js'`.
      2. In `planContractJobs()` under `if (cfg.includeTier1BondsV14)`, set per-(geometry, seedIndex) `estimatedCostSteps` via:
         `const v14Costs: Record<Tier1BondsGeometry, readonly [number, number, number]> = { 'Metal|Si': [42_000, 9_600, 7_000], MADM: [18_000, 14_500, 10_800], NP: [8_200, 6_000, 5_000], 'Si|Ins': [4_500, 4_100, 3_700] };`
         (`Metal|Si` seed 1 stays `42_000` so `tests/gpu/lesson-contracts-collect.test.ts` lines `144` and `430` pass `9/9` with `0` edits!).
      3. In `runTier1BondsV14Job`, allocate **1** persistent `GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ` `staging` buffer of size `Math.max(4, 25 * stepStride)` (**always calling `staging.destroy()` in a `finally` block**), where each of the `V14_BATCH_STEPS = 25` step slots packs 4-byte-aligned `(beforeE, beforeN, afterE, afterN, afterSlotOcc, afterFieldEB, afterRho)`. Across `baseStep = 0, 25, ..., 1975`, submit `25` iterations of `gpu.runStages(['push'])` -> copy `(electrons, nuclei)` -> `gpu.runStages(['bondEvents'])` -> copy `(electrons, nuclei)` (+ `(slotOccupant, fieldEB, rho)` when `step <= 50 || step % 25 === 0`) -> `gpu.runStages(['deposit'])`, then perform **1** sequential `await staging.mapAsync(GPUMapMode.READ)` (`staging.unmap()` in `finally`), unpack and evaluate `momentumOf` on all `2,000` steps, `snapshotEnergy` + `snapshotTotalCharge` on all `step <= 50 || step % 25 === 0`, and `Si|Ins` `oxideFreeCount` at `step === 2000`, followed by the `DEBT-20` `MADM` `smokeGpu` block.
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase PHYS-5, including every `[Handoff Note]`) and complete **Phase PHYS-5: MOSFET Surface-Channel Barrier Coupling, Depletion Balance & Telescoping Crossing Counters** from current `HEAD` (`fef1945`, implementing Operator-approved **Option `DEBT-21-A`** and closing `DEBT-17`, `DEBT-18`, `DEBT-20`, and `DEBT-21`).

  Hard boundaries:
  - **Do NOT revert `ac4a95e` or `fef1945`!** Preserve all landed `1D-C`, `DEBT-18`, `G0_planar_8ion` (`test:long:rtx:mosfet`), `DEBT-20` (`MADM` warm-baseline + cross-face bound polarization), ADR amendments, and unit/Dawn tests already in `HEAD`.
  - **`0` diff lines** in `src/ui/experiments.ts`, `lessons/*.json`, `src/ui/painter.ts`, `src/ui/bandProfile.ts`, `index.html`, `docs/audits/PHYS-5-mutants.json` (`M1`–`M8`), and `tests/gpu/lesson-contracts-collect.test.ts`; keep `DEFAULT_MATERIALS`, `DEFAULT_WORLD`, `CANONICAL_LESSON_WORLD`, Dawn `8 / 8` storage-buffer limits, `PHYS-1C` `C1`, and `PHYS-2B` `P3` (`blocksCrossInterfaceValence`) untouched.
  - **`0` hand edits** to `docs/ladder/**` or `docs/KNOWN-INCONSISTENCIES.md` (use CLI `ladder start`, `ladder debt close`, `ladder note`, and `ladder done PHYS-5` only; note downstream `6C` only — never `8.1`).
  - Log test/gate runs to `/tmp/ec-phys5-*.log` (never pipe through `| tail`). Run `npx tsx scripts/ladder.ts start PHYS-5 --no-clip` first.

  **Step 1 — `DEBT-21` `0`-ULP WGSL D3D12 De-Inlining & `25`-Step FIFO `V14` Staging (Commit 1 on Top of `fef1945`)**
  1. Read module headers of `src/webgpu/stages/push.ts`, `src/webgpu/stages/bonds.ts`, `src/webgpu/evaluators.ts`, and `tests/long/helpers/lessonContractsCollect.ts`, and verify Architectural §5 above.
  2. In `src/webgpu/stages/push.ts` (`0` physics or mutant-snippet changes):
     - Flatten `effectiveHostCode`'s nested `dj`/`di` loop into `for (var k: i32 = 0; k < 9; k = k + 1)` (`if (k == 4) { continue; }`, `let di = (k % 3) - 1;`, `let dj = (k / 3) - 1;`).
     - In `bandOffsetInCell` and `bandForceAt`, add the interior `[0.22, 0.78]^2` plateau early exit (`if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH)`) before neighbor `effectiveHostCode` lookups (and before `effectiveHostCode(ci, cj)` in `bandForceAt`), inline the non-semiconductor fallback in `bandOffsetInCell` without re-calling `effectiveSiteOffset(ci, cj)`, and fold the 3 neighbor lookups into `for (var nb: i32 = 0; nb < 3; nb = nb + 1)` calling `semiNeighborOffset` at `1` call site (keeping `M3` verbatim).
     - Remove `handleXCrossing` and `handleYCrossing`, and fold `crossMaterialBoundary`'s axis crossings and diagonal `iFinal != iOld && jFinal != jOld` corner check into `for (var passIdx: i32 = 0; passIdx < 3; passIdx = passIdx + 1)` with **`1` `faceTransitionDelta` call site** (preserving `yAtX2`/`xAtY2` reflected-axis clamping, `let deltaFinal = max(0.0, delta); if (deltaFinal > initialEkin)` with `pv.vel = -pvIn.vel` + `reflectIntoCell` on both axes, and `M1`, `M2`, `M4`, `M7` single-match).
  3. In `src/webgpu/stages/bonds.ts`:
     - Flatten `effectiveHostCode`'s `3x3` loop into `for (var k: i32 = 0; k < 9; k = k + 1)` (`if (k == 4) { continue; }`).
     - In `posBandOffset`, add `if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) { return eSelf; }` right after `let dy = min(fy, 1.0 - fy);` (keeping `M5` verbatim).
     - In `captureChoose`, keep `let siteI = i32(floor(e.pos.x));\n  let siteJ = i32(floor(e.pos.y));\n  let r = 1;` verbatim (`PHYS-2B:P17`, `PHYS-3:U9`), hoist `let eCaptureFreeBase = posBandOffset(e.pos) + localCoreEnergy(e.pos) - fermiDeltaCapture(e.pos, e.oldPos);` immediately below `let r = 1;`, and replace the inner-loop `uFreeCand` expression with `let uFreeCand = eCaptureFreeBase - nucBandOffset(nA);`.
  4. In `src/webgpu/evaluators.ts`:
     - In `posBandOffsetTs`, add `if (dx >= BAND_COLLAR_WIDTH && dy >= BAND_COLLAR_WIDTH) return eSelf;` right after `const dy = Math.min(fy, 1 - fy);` (keeping `M6` verbatim).
  5. In `tests/long/helpers/lessonContractsCollect.ts` (preserving `DEBT-20`'s `madmCrossFaceBoundPolarization` and 3-seed `MADM` `smokeGpu` block intact):
     - Import `unpackElectrons, unpackNuclei, type ElectronArrays, type NucleusArrays` from `'../../../src/webgpu/layout.js'`.
     - In `planContractJobs()` under `if (cfg.includeTier1BondsV14)`, stagger `estimatedCostSteps` via `v14Costs` (`'Metal|Si': [42_000, 9_600, 7_000]`, `MADM: [18_000, 14_500, 10_800]`, `NP: [8_200, 6_000, 5_000]`, `'Si|Ins': [4_500, 4_100, 3_700]`).
     - In `runTier1BondsV14Job`, batch `V14_BATCH_STEPS = 25` `(before, after)` step copies per `await staging.mapAsync(GPUMapMode.READ)` on `1` persistent `COPY_DST | MAP_READ` buffer (`staging.unmap()` in inner `finally` and **`staging.destroy()` in outer `finally`**), checking `momentumOf` across all `2,000` steps, `snapshotEnergy` + `snapshotTotalCharge` on `step <= 50 || step % 25 === 0`, and `Si|Ins` `oxideFreeCount` at `step === 2000`.
  6. Run pre-commit verification & refresh shifted `docs/generated/` line anchors (CRITICAL before RTX & mutation gates; report wall times + `loadavg`):
     - `npx tsx scripts/wgsl-check.ts`
     - `npm run headers:audit`
     - `npm run graph:docs && npm run graph:docs -- --check`
     - `npm run typecheck && npm test` (`<= 44 s` idle)
     - `npm run build`
     - `npm run test:gpu:ci` (`<= 100 s` idle)
     - `bash scripts/test-gpu.sh` (`<= 240 s` idle)
     - `for s in PHYS-5 GPU-ONLY-1 GPU-ONLY-2 PHYS-0D PHYS-1A PHYS-1B1 PHYS-1B2 PHYS-1C PHYS-2A PHYS-2B PHYS-3; do npm run mutation:verify -- "docs/audits/${s}-mutants.json" || exit 1; done`
  7. Stage ONLY `src/ tests/ docs/generated/` (`0` `graphify-out/GRAPH_REPORT.md` or `docs/ladder/` files!) and commit **before** RTX & mutation gates so `gitHead` on all 11 hardened reports matches the final `src/` + `tests/` tree:
     `git add src/ tests/ docs/generated/`
     `GRAPH_HOOKS_SKIP=1 git commit -m "perf(PHYS-5): de-inline band-collar WGSL for D3D12 DXC and batch V14 staging"`

  **Step 2 — Idle-Host Dual RTX Suites, `11`-Spec Hardened Mutation Gate & 4-Debt Closeout (Commit 2)**
  1. Wait until host 1-min `loadavg < 1.0`, then run **both** RTX gates sequentially (record elapsed wall times and start/end `loadavg`):
     - `timeout 10m npm run test:long:rtx:mosfet` (`6/6` tests, `6` jobs, `<= 380 s` idle gate)
     - `timeout 20m npm run test:long:rtx` (`77/77` tests, `126` jobs, `<= 1,100 s` idle gate)
     On any red assertion or persistent idle-host timeout, do NOT alter seeds, geometry, or thresholds — record measured values via `npx tsx scripts/ladder.ts note PHYS-5 "..." --no-clip`, run `npx tsx scripts/ladder.ts status-set PHYS-5 BLOCKED --no-clip`, and stop.
  2. Run `npm run mutation:baseline -- docs/audits/PHYS-5-mutants.json` then `npm run mutation:hardened -- docs/audits/PHYS-5-mutants.json` (`8/8 KILLED`, `0 SURVIVED`, `0 INVALID`).
  3. Run `npm run mutation:hardened` across all `10` `Mutation Regression` specs in `1–2`-spec batches (`< 600 s`/batch):
     `GPU-ONLY-1`, `GPU-ONLY-2`, `PHYS-0D`, `PHYS-1A`, `PHYS-1B1`, `PHYS-1B2`, `PHYS-1C`, `PHYS-2A`, `PHYS-2B`, `PHYS-3` (`0 SURVIVED`, `0 INVALID`).
  4. Close **all four** `PHYS-5`-owned debts (filling `<rProbe>`, `<rExact>`, `<s3OverSteady>`, `<mosfetWallS>`, and `<longWallS>` from live runs), record 1-hop `6C` interface note + `PHYS-5` timing summary note, mark `PHYS-5` DONE, refresh roadmap & semantic graph, verify Stage C audit, update `docs/logs/WORKER-LOG.md`, and create Commit 2:
     - `npx tsx scripts/ladder.ts debt close DEBT-17 --verification "Closed in PHYS-5: 1D-C real-host upward Hermite band collar (BAND_COLLAR_WIDTH=0.22, code 9 excluded) + planar 8-ion P-Well G0_planar_8ion passing 3-seed RTX test:long:rtx:mosfet Gates (a)-(d) (<rProbe>x probe, <rExact>x exact, <s3OverSteady>% Steady-DC Step 3 non-droop, 0 oxide leakage in <mosfetWallS> s <= 380 s), coupled test:long:rtx (<longWallS> s <= 1100 s), and 8/8 hardened PHYS-5 mutants" --no-clip`
     - `npx tsx scripts/ladder.ts debt close DEBT-18 --verification "Closed in PHYS-5: exact half-plane sign-transition rule in recordCrossing (src/webgpu/stages/push.ts) and CrossingCounter.record (src/sim/diagnostics.ts) + companion half-plane alignment in lessonContractsCollect.ts + 4-case GPU/CPU pass-bounce oracles and hardened mutants M7/M8" --no-clip`
     - `npx tsx scripts/ladder.ts debt close DEBT-20 --verification "Closed in PHYS-5: V14 MADM 2,000-step warmup baseline + 8,000-step window with madmCrossFaceBoundPolarization subtraction passing 3/3 RTX seeds (< 0.02 A) while preserving 0..2,000-step closed-box conservation across all 12 V14 jobs" --no-clip`
     - `npx tsx scripts/ladder.ts debt close DEBT-21 --verification "Closed in PHYS-5: 0-ULP Object.is-verified single-call-site WGSL de-inlining, 1D k=0..8 effectiveHostCode loop, interior-plateau early exit, and hoisted captureChoose eCaptureFreeBase + 25-step FIFO-staged runTier1BondsV14Job and staggered V14 LPT costs; test:long:rtx 77/77 in <longWallS> s <= 1100 s, test:long:rtx:mosfet 6/6 in <mosfetWallS> s <= 380 s, 11/11 hardened mutant specs 100% KILLED" --no-clip`
     - `npx tsx scripts/ladder.ts note 6C "PHYS-5 DONE interface: buildMosfet70x40Planar8IonScene(seed, vDs = 6.0): Scene & MOSFET_70X40_OPTIONS (test:long:rtx:mosfet) verified on 70x40 G0_planar_8ion (planar P-Well [30,40)x[19,23) with 8 Acceptor ions at j in {19,21} x i in {31,34,37,39}, Vacuum flanks [24,30)x[19,21) & [40,46)x[19,21), Source Metal tie [24,35)x[17,19), 2-cell Gate Oxide [28,42)x[25,27), V_gs (10,21)->(35,28.5), V_DS=+6.0 V, V_GS=0/+2/+7/+7 V, warmSteps=1600); promote into f9-mosfet-transistor, lessons/f9-mosfet-transistor.json, and painter.ts mosfet prefab in 6C." --no-clip`
     - `npx tsx scripts/ladder.ts note PHYS-5 "Closeout gate ledger: npm test / test:gpu:ci / test-gpu.sh / test:long:rtx:mosfet (<mosfetWallS> s) / test:long:rtx (<longWallS> s) + loadavg + 11/11 hardened mutation specs KILLED (0 SURVIVED, 0 INVALID)." --no-clip`
     - `npx tsx scripts/ladder.ts done PHYS-5 --no-clip`
     - `npm run roadmap && npm run roadmap -- --check`
     - `GRAPHIFY_NO_AUTO_REFRESH=1 npm run graph:semantic`
     - `npx tsx scripts/ladder.ts validate --no-clip && node scripts/audit-release.mjs --stage-c`
     - Append closeout summary to `docs/logs/WORKER-LOG.md` (keeping existing friction notes intact), stage `docs/audits/*-mutation-report.json docs/ladder/ docs/KNOWN-INCONSISTENCIES.md docs/ROADMAP.md README.md docs/logs/WORKER-LOG.md graphify-out/` (never `artifacts/long/*` or `.agent/tmp/*`), and commit `git commit -m "chore(PHYS-5): record hardened mutation reports, debt closure, and closeout"`.
  ```
* **Missing Information / TODOs:**
  * **Goldfish Focus:** `G1, G2, G3, G4, G5` — Audit `1D-C` continuous $U_{\text{band}}(x, y)$ / $-\nabla U_{\text{band}}$ conservativity across `Semiconductor <-> Semiconductor` faces, 4-way T-junction corners, `Conductor <-> Semiconductor` `faceTransitionDelta`, and virtual `code 9` exclusion (`L08` `5 | 9 | 4` invariance); `bound == 0u`-only scope & `Donor`-collar freeing/capture energy conservation; `DEBT-18` half-plane telescoping & all `lessonContractsCollect.ts` companion indicators; `G0_planar_8ion` Option `1G-A` sign conventions & opt-in `test:long:rtx:mosfet` isolation from default `126`-job `test:long:rtx`; and `M1`–`M8` kill strength. Inspect mutant specs via `Read("docs/audits/PHYS-5-mutants.json")` or `Glob("docs/audits/*-mutants.json")` — NEVER `Glob("docs/audits/PHYS-5*")`.
  * **[Handoff Note]:** Code-fit pass 2026-12-27: Verified push.ts/bonds.ts/evaluators.ts/diagnostics.ts headers & hook points, 8/8 Dawn storage-buffer limits (wgsl-check 9/9), 11/11 mutant prechecks (PHYS-5 M1-M8 + 10 regression specs, 0 INVALID), Dawn Tier 1 collar freeing (1.26e-6 eV)/capture (8.13e-7 eV)/code-9 zero-bleed/T-junction (1.41e-7)/DEBT-18 4-case, coupled RTX L08 (iFwd=+0.3044 A, iRev=-0.0108 A, 28.10x)/V14-NP-MADM/L04/L10-32x20/trilayer, 6-job RTX G0_planar_8ion (338.27 s <= 380 s, rProbe=24.11x, rExact=19.00x, Step 3 1.21x Steady DC ON, 18/18 zero oxide leakage), DEBT-20 3-seed RTX MADM warm-baseline + cross-face polarization ([0, 0, 0] A < 0.02 A), and DEBT-21 0-ULP Object.is WGSL de-inlining + 25-step FIFO V14 staging (Dawn cold create 9.2 s -> 1.1 s, 20/20 Object.is identical to ac4a95e, 8-worker RTX 12-job V14 2,004.9 -> 427.4 worker-s / 63.9 s pool).
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G1-6, G1-7, G1-8, G1-9, G1-10, G1-11, G2-1, G2-2, G2-3, G2-4, G2-5, G2-6, G2-7, G3-1, G3-2, G3-3, G3-4, G3-5, G3-6, G3-7, G4-1, G4-2, G4-3, G4-4, G4-5, G4-6, G4-7, G4-8, G4-9, G5-1, G5-2, G5-3, G5-4, G5-5, G5-6, G5-7
  * **[Handoff Note]:** Landed commits on main (DO NOT REVERT): ac4a95e (1D-C collar, DEBT-18 counters, ADRs, unit/Dawn M1-M8 tests, mosfet-70x40; test:long:rtx:mosfet 6/6 PASS 286 s; blocked on V14 MADM s1 0.05 A) and fef1945 (DEBT-20 V14 MADM warm-baseline + cross-face bound polarization; test:long:rtx:mosfet 6/6 PASS 314.2 s <= 380 s; blocked on idle test:long:rtx EXIT=124 at 1200 s, 103/126 jobs, 0 red assertions due to ~186 s cold D3D12 DXC shader compile + 4,001 V14 readSnapshot mapAsync loops).
  * **[Handoff Note]:** UNBLOCK 2026-12-27 (Operator Approved Option DEBT-21-A from HEAD fef1945): Apply Architectural §5 / Prompt Step 1 (0-ULP WGSL de-inlining in push.ts, bonds.ts, evaluators.ts + 25-step FIFO staging with staging.destroy() in finally & staggered v14Costs in lessonContractsCollect.ts; 0 edits to experiments.ts, lessons/*.json, painter.ts, bandProfile.ts, index.html, PHYS-5-mutants.json, or lesson-contracts-collect.test.ts), run wgsl-check, headers:audit, graph:docs + graph:docs --check, typecheck + npm test, build, test:gpu:ci (<=100 s), test-gpu.sh (<=240 s), and 11/11 mutation:verify, commit src/ + tests/ + docs/generated/ with GRAPH_HOOKS_SKIP=1 ("perf(PHYS-5): de-inline band-collar WGSL for D3D12 DXC and batch V14 staging"), then on idle host (loadavg < 1.0) run test:long:rtx:mosfet (<=380 s) + test:long:rtx (<=1100 s), PHYS-5 mutation:baseline + 11-spec mutation:hardened, close ALL FOUR debts (DEBT-17, DEBT-18, DEBT-20, DEBT-21), note 6C + PHYS-5, ladder done PHYS-5, roadmap --check, GRAPHIFY_NO_AUTO_REFRESH=1 npm run graph:semantic, ladder validate, audit-release --stage-c, WORKER-LOG.md, and Commit 2 ("chore(PHYS-5): record hardened mutation reports, debt closure, and closeout").
  * **[Handoff Note]:** Closeout gate ledger: npm test 65 files/1307 tests pass (49.26 s Vitest, 56.34 s wall incl typecheck; loadavg 0.87 4.48 4.96 -> 4.97 5.05 5.13; <=44 s idle reference advisory on shared host), test:gpu:ci 20 files/146 tests pass 77.75 s (loadavg 2.06 -> 4.22; <=100 s), test-gpu.sh 33 files/248 tests pass 210.18 s (loadavg 3.88 -> 5.67; <=240 s), test:long:rtx:mosfet 6/6 tests 6 jobs 158.11 s wall (pool 150.13 s; loadavg 0.91 -> 0.08; <=380 s), test:long:rtx 77/77 tests 126 jobs 1086.04 s wall (pool 1078.55 s; loadavg 0.04 -> 0.02; <=1100 s; V14 jobs 4.4-15.6 s each vs prior 264.5 s max; first attempt transient gpu-session CDP Runtime.evaluate exit 2 at 13.94 s retried once); typecheck/build/headers:audit/wgsl-check/graph:docs --check pass; 11/11 hardened mutation specs KILLED (PHYS-5 8/8 + 135 regression mutants = 143/143, 0 SURVIVED, 0 INVALID) at commit 8f1f764.
  * **[Handoff Note]:** Drift audit of PHYS-5: PASS (93b648e..382f05f) — complete_worker 6/6 gates PASS, 0 diff in experiments/lessons/painter/bandProfile/index.html, 143/143 hardened mutants KILLED across 11 specs anchored at 8f1f764, DEBT-17/18/20/21 CLOSED, ADRs/docs/skills reconciled, 9/9 friction entries triaged (0 open).
