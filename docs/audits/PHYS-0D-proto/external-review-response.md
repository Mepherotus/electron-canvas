# PHYS-0D External Review Response: Passable-Area-Normalized 2D Thomas-Fermi Pressure

**To:** Elephant (Claude Opus 5.5) & Project Owner  
**Re:** `phys-0d-external-review.md` at commit `c615d78`  
**Subject:** Energy-consistent discrete Fermi degeneracy pressure (`PHYS-0D`)

---

## Executive Summary

The cleanest route to $\Delta t$-convergent energy conservation, healthy metal conduction, and pad-edge anti-bunching is a **passable-dual-area ($A_g$) normalized CIC pair-energy functional on free-electron density $n_f$** (`bound == 0` only), representing linear 2D Thomas-Fermi degeneracy pressure:

$$u_F(n_f) = \frac{1}{2} K n_f^2, \qquad \mu_F(n_f) = K n_f, \qquad \mathbf{F} = -\nabla \mu_F = -K \nabla n_f$$

While §5.5 of the review memo rightly identifies linear Thomas-Fermi on $n_f$ as the leading physical candidate, there is a **critical boundary normalization trap** in standard CIC deposition that would make a naive $n_f$ implementation fail on bounded pads:

* Material boundaries sit along even grid lines $(2I\,\Delta x, 2J\,\Delta x)$, while `depositConvert` divides every node's accumulated weight by the full interior cell area $\Delta x^2$.
* For a **uniform** free-electron gas $n_f = n_0$ inside a Metal pad bounded by impassable Vacuum or Insulator, an edge node receives charge from only $2$ of its $4$ surrounding quadrants ($Q_{f,\text{edge}} = \frac{1}{2} n_0 \Delta x^2$), and a convex corner node from only $1$ quadrant ($Q_{f,\text{corner}} = \frac{1}{4} n_0 \Delta x^2$).
* Dividing uniformly by $\Delta x^2$ sets $n_{f,\text{edge}} = 0.5\,n_0$ and $n_{f,\text{corner}} = 0.25\,n_0$. The resulting gradient $-K \nabla n_f$ creates a permanent, unphysical **outward force** $F_\perp = -K n_0 / (2\Delta x)$ that drives conduction electrons *into* reflecting walls and corners—worsening `padRatio` rather than reducing it.

Normalizing each node $g$ by its **local passable dual area** $A_g = \frac{m_g}{4} \Delta x^2$, where $m_g \in \{1, 2, 3, 4\}$ counts how many of the $4$ material quadrants touching node $g$ are passable to free electrons, enforces the homogeneous Neumann boundary condition ($\partial_n n_f = 0$) identically on straight edges, convex corners, and concave constrictions (`L03`), yields $\mathbf{F}_p \equiv \mathbf{0}$ for any uniform electron gas, guarantees bit-exact zero single-particle self-force, cuts `pushElectrons` memory reads from $16$ to $4$, and fits inside the $8$-storage-buffer Dawn limit.

---

## 1. Discrete Functional, Force & `snapshotEnergy` Specification

### 1.1 Passable Dual-Area Geometry ($A_g$)
On the $\Delta x = 0.5$ node grid, node $g = (i, j)$ sits at $(i\,\Delta x, j\,\Delta x)$ while material site $(I, J)$ occupies $[I, I+1) \times [J, J+1) = [2I\,\Delta x, (2I+2)\Delta x) \times [2J\,\Delta x, (2J+2)\Delta x)$. Consequently, every $\Delta x \times \Delta x$ quadrant around any node $(i, j)$ (whether $i, j$ are even site boundaries or odd site centers) lies **entirely within a single material site**.

Integrating the bilinear CIC tent function $\Lambda_g(\mathbf{x})$ over the passable domain $\Omega_{\text{pass}}$ gives an exact geometric identity on arbitrary union-of-sites geometries:

$$A_g \equiv \iint_{\Omega_{\text{pass}}} \Lambda_g(\mathbf{x})\,d^2x = \frac{m_g}{4} \Delta x^2, \qquad m_g \in \{0, 1, 2, 3, 4\}$$

where $m_g$ is the count of passable quadrants adjacent to node $g$:
* Interior Metal node: $m_g = 4 \implies A_g = \Delta x^2$
* Straight Metal wall node: $m_g = 2 \implies A_g = \frac{1}{2}\Delta x^2$
* Convex pad corner node: $m_g = 1 \implies A_g = \frac{1}{4}\Delta x^2$
* Re-entrant concave corner node (`L03` neck): $m_g = 3 \implies A_g = \frac{3}{4}\Delta x^2$

For a uniform continuum density $n_f(\mathbf{x}) = n_0$ on $\Omega_{\text{pass}}$, every reachable node $g$ ($m_g \gt 0$) satisfies $Q_{f,g} / A_g = n_0$. Because $\sum_{g \in \mathcal{N}_4(p)} w_{p,g} \equiv 1$, the force $-K \sum_g (Q_{f,g}/A_g)\nabla_{\mathbf{x}_p} w_{p,g} = -K n_0 \nabla_{\mathbf{x}_p}(1) \equiv \mathbf{0}$ everywhere up to the wall.

### 1.2 Discrete Pair-Energy Functional $U_F$
Let $w_{p,g} = w_{\text{snap}}(\mathbf{x}_p - \mathbf{x}_g)$ denote the $1/256$-snapped bilinear CIC weight of free electron $p$ (`bound == 0`) on node $g$, matching `depositParticles`. Let $Q_{f,g} = \sum_{p \in \text{free}} w_{p,g}$ be the dimensionless raw free-electron weight sum on node $g$.

Define the discrete Fermi pair potential energy over all nodes with $m_g \gt 0$:

$$U_F(\{\mathbf{x}_p\}) = \frac{K}{2} \sum_{g : m_g \gt 0} \frac{Q_{f,g}^2 - \sum_{p \in \text{free}} w_{p,g}^2}{A_g} = \frac{K}{2} \sum_{p \neq q \in \text{free}} \sum_{g : m_g \gt 0} \frac{w_{p,g}\,w_{q,g}}{A_g}$$

Differentiating $-U_F$ with respect to $\mathbf{x}_p$ gives the per-particle conservative force:

$$\mathbf{F}_p = -\nabla_{\mathbf{x}_p} U_F = -K \sum_{g \in \mathcal{N}_4(p)} \left(\frac{Q_{f,g} - w_{p,g}}{A_g}\right) \nabla_{\mathbf{x}_p} w_{p,g}$$

**Why self-force is bit-exact zero in `f32`:** With `DEPOSIT_SNAP = 256` per axis and `CHARGE_SCALE = 2^17`, each snapped bilinear weight $w_{p,g}$ is an integer multiple of $2^{-16}$, so $w_{p,g} \cdot 2^{17}$ is an exact integer in `atomicAdd`. If `depositConvert` writes the **raw dimensionless weight sum** $Q_{f,g} = \text{f32}(\text{acc}_f[g]) \cdot 2^{-17}$ (without dividing by $\Delta x^2$ or $m_g$ yet), then for a single electron in an empty box, $Q_{f,g}$ and $w_{p,g}$ are identical dyadic floats (`k * 2^{-16}`). Subtracting `qF - ws` *before* dividing by $A_g$ guarantees `qF - ws == 0.0` with $0\text{ ULP}$ rounding error—even at concave corners where $m_g = 3$ is non-dyadic.

### 1.3 Buffer Packing Under the 8-Buffer Dawn Limit
No new storage buffer bindings are added to `pushElectrons`:
1. **`acc` buffer (`depositParticles`):** Double the fixed-point accumulation buffer to `2 * numNodes` `atomic<i32>` entries. Accumulate net charge in `acc[0 .. numNodes - 1]` as today, and accumulate `bound == 0` weights (`+1` per free electron) in `acc[numNodes .. 2 * numNodes - 1]` using the exact same snapped weights.
2. **`rho` buffer (`depositConvert` -> `pushElectrons`):** Double `rho` to `2 * numNodes` `f32` entries. Keep net charge density $\rho_g$ in `rho[0 .. numNodes - 1]`, and store raw dimensionless $Q_{f,g} = \text{f32}(\text{acc}[numNodes + g]) / \text{CHARGE\_SCALE}$ in `rho[numNodes .. 2 * numNodes - 1]`.

### 1.4 WGSL Force Sketch (`pushElectrons`, `bound == 0`)
Using explicit `i <= 0` guards to avoid WGSL signed integer truncation toward zero (`-1 / 2 == 0`):

```wgsl
fn passableQuadrants(i: i32, j: i32, nxSites: i32, nySites: i32) -> i32 {
  let ixL = select((i - 1) / 2, -1, i <= 0);
  let ixR = i / 2;
  let jyB = select((j - 1) / 2, -1, j <= 0);
  let jyT = j / 2;
  return isPassableSite(ixL, jyB, nxSites, nySites)
       + isPassableSite(ixR, jyB, nxSites, nySites)
       + isPassableSite(ixL, jyT, nxSites, nySites)
       + isPassableSite(ixR, jyT, nxSites, nySites);
}
```

Here `isPassableSite` returns `1` if site `(I, J)` is within `[0, nxSites) x [0, nySites)` and admits free electrons (matching the wall-reflection passability rule in `pushElectrons`), and `0` otherwise. Because `e.pos` lies inside a passable site, all $4$ surrounding nodes touch at least that site's quadrant, so $m_{00}, m_{10}, m_{01}, m_{11} \in \{1, 2, 3, 4\}$ strictly (`m == 0` cannot occur).

Inside `pushElectrons` for `e.bound == 0`:

```wgsl
if (params.fermiPressure > 0.0) {
  let u = e.pos.x / params.dx;
  let v = e.pos.y / params.dx;
  let i0 = i32(floor(u));
  let j0 = i32(floor(v));
  let fx = u - f32(i0);
  let fy = v - f32(j0);

  // Exact DEPOSIT_SNAP weights matching depositParticles (0-ULP self-cancellation)
  let sfx = snapUnit(fx);
  let sfy = snapUnit(fy);
  let ws00 = (1.0 - sfx) * (1.0 - sfy);
  let ws10 = sfx * (1.0 - sfy);
  let ws01 = (1.0 - sfx) * sfy;
  let ws11 = sfx * sfy;

  let qF00 = rho[numNodes + idx(i0,     j0    )];
  let qF10 = rho[numNodes + idx(i0 + 1, j0    )];
  let qF01 = rho[numNodes + idx(i0,     j0 + 1)];
  let qF11 = rho[numNodes + idx(i0 + 1, j0 + 1)];

  let m00 = passableQuadrants(i0,     j0,     nxSites, nySites);
  let m10 = passableQuadrants(i0 + 1, j0,     nxSites, nySites);
  let m01 = passableQuadrants(i0,     j0 + 1, nxSites, nySites);
  let m11 = passableQuadrants(i0 + 1, j0 + 1, nxSites, nySites);

  let invQuarterDx2 = 4.0 / (params.dx * params.dx);
  let n00 = (qF00 - ws00) * invQuarterDx2 / f32(m00);
  let n10 = (qF10 - ws10) * invQuarterDx2 / f32(m10);
  let n01 = (qF01 - ws01) * invQuarterDx2 / f32(m01);
  let n11 = (qF11 - ws11) * invQuarterDx2 / f32(m11);

  let dnx = ((1.0 - fy) * (n10 - n00) + fy * (n11 - n01)) / params.dx;
  let dny = ((1.0 - fx) * (n01 - n00) + fx * (n11 - n10)) / params.dx;
  fe = fe - params.fermiPressure * vec2<f32>(dnx, dny);
}
```

There is no `localRho < 0` gate, no $3 \times 3$ Sobel stencil, and no `MAX_FERMI_FORCE` clamp.

### 1.5 Exact `snapshotEnergy` Term
In `src/webgpu/evaluators.ts`, split $U_F$ across the existing grid-node reduction and electron reduction passes:

$$U_F = \underbrace{\frac{K}{2} \sum_{g : m_g \gt 0} \frac{Q_{f,g}^2}{A_g}}_{\text{node reduction pass}} \;-\; \underbrace{\frac{K}{2} \sum_{p \in \text{free}} \sum_{g \in \mathcal{N}_4(p)} \frac{w_{\text{snap},p,g}^2}{A_g}}_{\text{electron reduction pass}}$$

If the electron reduction shader in `evaluators.ts` does not bind the material buffer (and is already at the $8$-buffer limit), the self-square sum $\sum_{p \in \text{free}} w_{\text{snap},p,g}^2$ can alternatively be accumulated on the grid or evaluated by binding the material map in `evaluators.ts`.

---

## 2. Answers to the Questions in §8

### Q1. Choice of Functional (`n_f` vs `n_f + n_b`) & $\Delta t$-Convergence
Use **`n_f` (free conduction electrons `bound == 0` only)** with $A_g$ dual-area normalization:
* **Why `bound == 1` electrons must be excluded:** Covalent bond electrons occupy localized Wannier/bond states, not delocalized conduction-band states. Including `bound == 1` in $U_F$ creates a permanent spatial corrugation potential around occupied bonds, shifts bond spring equilibria, and leaks repulsive forces across Metal-Insulator boundaries along shared even nodes.
* **Why $\Delta t$-convergence holds:** ADR-0019 originally adopted the $3 \times 3$ Sobel stencil only because a $1$-cell gradient of total $n$ produced a $\pm 2.5$ single-particle self-force (Table 4.1 Row 2). Removing `ws` eliminates that self-force identically while preserving an exact discrete potential $U_F$. In Table 4.1 Row 3, halving $\Delta t$ from $0.025$ to $0.0125$ cut the $50$-time-unit ($2{,}000$-step) error by $4.2\times$ ($0.038 \to 0.009$), comfortably beating the $2\times$ Tier-1 gate and staying an order of magnitude inside `F6.2` ($< 0.05$ over $100$ steps).
* **Subtle check on `DEPOSIT_SNAP = 256`:** Using snapped weights `ws` in `qF` while differentiating continuous `(fx, fy)` leaves a bounded $|\delta w| \le 2^{-8} \approx 3.9 \times 10^{-3}$ quantization discrepancy across $1/256$ sub-cell lines (the exact same approximation already present in electrostatic `rho`). At `dt = 0.025 -> 0.0125`, leapfrog truncation plus CIC cell-line crossing dominates so convergence should remain clean, though at ultra-small $\Delta t$ (`<= 0.00625`) `1/256` snapping can introduce a tiny random-walk floor; test `DEPOSIT_SNAP = 256` directly in `fermi-toy.mjs` to confirm the exact ratio before coding shaders.

### Q2. Energy Accounting at `bondEvents` and `pump` Transfers
When an electron $p$ at position $\mathbf{x}_p$ flips between `bound == 1` and `bound == 0`, the discrete change in $U_F$ is **algebraically exact and strictly local** ($4$ node reads):

* **Freeing (`bound: 1 -> 0`):** Using $(Q_{f,g} + w_{p,g})^2 - Q_{f,g}^2 - w_{p,g}^2 = 2 w_{p,g} Q_{f,g}$,
  $$\Delta U_F^{(\text{free})}(\mathbf{x}_p) = +K \sum_{g \in \mathcal{N}_4(p)} w_{p,g}\,\frac{Q_{f,g}}{A_g} = +\mu_F(\mathbf{x}_p) \ge 0$$
  Physically, this is **Pauli blocking (the Moss-Burstein shift)**: promoting a valence electron into a degenerate conduction gas requires extra energy $\mu_F(\mathbf{x}_p)$ to reach the local Fermi surface.
* **Capture (`bound: 0 -> 1`):** Using $(Q_{f,g} - w_{p,g})^2 - Q_{f,g}^2 + w_{p,g}^2 = -2 w_{p,g}(Q_{f,g} - w_{p,g})$,
  $$\Delta U_F^{(\text{capt})}(\mathbf{x}_p) = -K \sum_{g \in \mathcal{N}_4(p)} w_{p,g}\,\frac{Q_{f,g} - w_{p,g}}{A_g} = -\mu_F^{(-p)}(\mathbf{x}_p) \le 0$$

**Two critical implementation subtleties to check in `bondEvents.ts` and `engine.ts`:**
1. **No-velocity-kick constraint:** Because `AGENTS.md` forbids velocity kicks or position snapping at bond events, kinetic energy $K_e$ and Maxwell field energy $U_{\text{field}}$ cannot change when `bound` flips. Thus total energy $U_{\text{bond}} + U_F$ is conserved across a transition **if and only if** the transition occurs at the potential level crossing $U_{\text{bond}}(\mathbf{x}_p) = +\mu_F(\mathbf{x}_p)$ (with dissociated bond potential referenced to $0$). If `spotFreeingEnergy` instead triggers when *kinetic plus spring* energy exceeds a threshold while abruptly zeroing $U_{\text{bond}} \neq \mu_F$, shifting the threshold changes transition rates without removing the potential jump $(\mu_F - U_{\text{bond}})$. (Note: in pure `Metal` closed-box tests, there are no bond slots, so `bondEvents` never fires.)
2. **Pipeline step order (`push -> bondEvents -> pump -> deposit`):** In `FULL_STEP`, `push` reads `rho`/`qF` deposited at the end of the previous step, when particles sit at $\mathbf{x}^n$—so `qF - ws` inside `pushElectrons` is **exact** (assuming `thermostat` only modifies velocities). However, `bondEvents` runs *after* `push` has already advanced positions to $\mathbf{x}^{n+1}$, *before* `deposit` updates `qF`! Consequently, inside `bondEvents`, `qF` on the grid lags by one step ($\mathbf{x}^n$ vs $\mathbf{x}^{n+1}$), giving an $O(v\,\Delta t)$ approximation to $\mu_F$ (and requiring `max(qF - ws, 0.0)` for capture).
3. **PSU `pump` transfers:** Closed-box energy tests have no active pump. In driven lessons, an ideal voltage source maintains an electrochemical potential jump $\Delta\tilde{\mu} = -e\Delta\phi + \Delta\mu_F$; if external PSU work is ever tracked in energy audits, adding $\mu_F(\mathbf{x}_{\text{dst}}) - \mu_F^{(-p)}(\mathbf{x}_{\text{src}})$ per pumped electron closes the open-system First Law locally.

### Q3. Verification of §5.1, §5.2 & First-Principles Derivation of $K = 0.60$
Elephant's analysis in §5.1 and §5.2 is completely right:
* **Continuum 2D spin-$1/2$ Fermi gas ($g_s = 2$):** With $n_f = \frac{g_s}{(2\pi)^2} \pi k_F^2 = \frac{k_F^2}{2\pi}$, the 2D density of states is constant, $g(\varepsilon) = \frac{m_e}{\pi \hbar^2}$. Hence at $T = 0$:
  $$\mu_F(n_f) = \varepsilon_F = \frac{\pi \hbar^2}{m_e} n_f \equiv K n_f, \qquad u_F(n_f) = \frac{1}{2} K n_f^2, \qquad P(n_f) = n_f \mu_F - u_F = \frac{1}{2} K n_f^2$$
* **Force per particle vs force density:** Euler's momentum equation divides pressure gradient by density, giving force per electron $\mathbf{F} = -\frac{1}{n_f}\nabla P = -\nabla \mu_F = -K \nabla n_f$. The present shader's $-K n \nabla n = -\nabla P$ applies a *force per unit area* to each particle (matching $\mu = \frac{1}{2} K n^2, P = \frac{1}{3} K n^3$, a 1D gas), and gating on `localRho < 0` makes acoustic restoring stiffness vanish linearly as $\delta n \to 0$.
* **Simulation units & CFL:** Because `depositConvert` already divides by $\Delta x^2$, bulk Metal has $n_0 = 1.0\text{ site}^{-2}$ (not $4.0$). Setting $K = \frac{\pi \hbar_{\text{eff}}^2}{m_e} = 0.60$ at $m_e = 1$ corresponds to $\hbar_{\text{eff}} = \sqrt{0.60/\pi} \approx 0.437$, Fermi energy $\varepsilon_F = 0.60$ ($T/\varepsilon_F \approx 0.42$ at lesson $T = 0.25$), Fermi speed $v_F = \sqrt{2 K n_0 / m_e} \approx 1.095 \ll 3.4$, and 2D zero-sound / hydrodynamic sound speed $c_F = \sqrt{K n_0 / m_e} \approx 0.775$. At $\Delta t = 0.025, \Delta x = 0.5$, the acoustic Courant number is:
  $$\text{CFL}_F = \frac{c_F\,\Delta t}{\Delta x} \approx 0.0387 \le 0.05$$
  satisfying the exact bound documented in `src/sim/world.ts` without changing $K = 0.60$.

### Q4. Pad-Edge Anti-Bunching (`L02`) & Thomas-Fermi Screening Physics
* **Why `padRatio` is $1.80$ at $0\text{ V}$ without Fermi pressure:** Notice in Table 4.2 that `padRatio` with `fermiPressure = 0` is **$1.80$ at $0\text{ V}$** (worse than $1.59$ at $4\text{ V}$), and setting `wallRestitution = 1.0` immediately drops `padRatio` to $0.99\text{--}1.04$. On an unbiased neutral pad at $0\text{ V}$, physical capacitive surface charge is identically zero. The $+80\%$ edge spike is an **inelastic-wall cold-trapping boundary layer**: `wallRestitution = 0.35` removes $1 - 0.35^2 = 87.75\%$ of wall-normal kinetic energy on every collision. Electrons bouncing at the pad wall stall with low $T_{\perp,\text{eff}}$ while hot interior electrons ($T = 0.25$) continually stream outward; mechanical balance $\partial_x(n_f T_{\perp,\text{eff}}) \approx -e n_f E_x$ then requires a large edge density spike until electrostatic self-repulsion balances the thermal momentum flux.
* **Physical surface charge on a biased pad:** Linearizing Poisson's equation $\nabla^2 \phi = e(n_f - n_0)/\varepsilon_0$ with $\mu_{\text{tot}} = -e\phi + (K + T/n_0)\delta n_f = \text{const}$ yields the 2D Thomas-Fermi-Debye screening length:
  $$\lambda_{\text{TF}} = \sqrt{\frac{\varepsilon_0 K}{e^2}} \approx 0.775\text{ sites} \quad (T = 0), \qquad \lambda_{\text{eff}} = \sqrt{\frac{\varepsilon_0 (K + T/n_0)}{e^2}} \approx 0.92\text{ sites} \quad (T = 0.25, \varepsilon_0 = 1)$$
  Under a $4\text{ V}$ bias across a gap of $6\text{--}10$ sites ($E_{\text{ext}} \sim 0.4\text{--}0.6$), Gauss's law induces surface charge $\sigma = \varepsilon_0 E_{\text{ext}}$ decaying as $\delta n_f(x) \approx (\sigma / \lambda_{\text{eff}}) e^{-x/\lambda_{\text{eff}}}$, adding $\sim 20\text{--}30\%$ on the *negative* pad's facing edge while *depleting* the positive pad's facing edge by the same amount (cancelling to first order in a symmetric pad-perimeter ratio).
* **Why $A_g$-normalized linear TF beats the old Sobel force:** Near the target $\delta n_f \le 0.10$, the old quadratic excess force $-K(\delta n)\nabla(\delta n)$ lost $80\text{--}90\%$ of its stiffness ($\propto \delta n$), stalling at `1.25`. Linear TF $-K \nabla n_f$ keeps **full stiffness $K = 0.60$** all the way to $\delta n_f = 0$, directly opposing inelastic cold-trapping at $0\text{ V}$ and $4\text{ V}$ alike—provided $A_g$ normalization is used so boundaries do not push electrons outward.

### Q5. Energy-Consistent Smoothing ($S^T S$) vs TSC vs 4-Node CIC
Use **un-smoothed $4$-node CIC with $A_g$ normalization** first; avoid both $S^T S$ and naive TSC:
* **Why $S^T S$ (§5.6) has poor cost/benefit:** Smoothing grid values via $U = \frac{K}{2}\sum (S n)^2$ still uses bilinear particle weights $w_{p,g}(\mathbf{x}_p)$, so $\nabla_{\mathbf{x}_p} U$ remains **$C^{-1}$ discontinuous across every grid line** while expanding memory reads to a $6 \times 6$ patch (or an extra dispatch) and complicating $A_g$ self-adjointness near irregular walls.
* **Why naive $A_g$-normalized TSC (§5.7) blows up on `L03`:** Quadratic TSC ($W_2$) spans $3 \times 3$ nodes (radius $1.5\,\Delta x$). At a **concave re-entrant corner** (`L03` constriction, where $3$ quadrants are Metal and $1$ quadrant $(-,-)$ is Insulator), an electron near the corner deposits nonzero weight onto node $(-1, -1)$ *inside* the Insulator, whose total passable overlap with the Metal domain is $A_g = \left(\frac{1}{48}\Delta x\right)^2 = \frac{1}{2304}\Delta x^2$. Dividing by $A_g$ amplifies single-particle density fluctuations by $2304\times$, and concave 2D corners cannot be folded separably by 1D ghost reflection.
* **Fallback if ever needed:** Only if $4{,}000$-step CIC line-crossing heating exceeds budget in engine tests, a single passable-edge Neumann diffusion step $(S n)_g = n_g + \sigma A_g^{-1} \sum_{h \sim g} c_{gh}(n_h - n_g)$ (where $c_{gh} = 1$ only if the grid edge $(g, h)$ touches a passable quadrant) is strictly self-adjoint in the $A_g$ inner product and preserves $S\mathbf{1} = \mathbf{1}$ on arbitrary geometries. Based on Table 4.1 Row 3 (`0.038`), un-smoothed $4$-node CIC should already pass.

### Q6. Acoustic Stiffness & Sub-Stepping at `dt = 0.025`
No sub-stepping is needed:
* For discrete CIC acoustics on $\Delta x = 0.5$ at $K = 0.6, n_0 = 1, m_e = 1$, the maximum grid eigenfrequency satisfies $\omega_{\max} \le \frac{2}{\Delta x}\sqrt{K n_0 / m_e} \approx 3.10\text{ rad/time}$, giving $\omega_{\max}\,\Delta t \approx 0.078 \ll 2$ (well inside standard leapfrog accuracy $\omega\,\Delta t \le 0.2$).
* `P3` drifted $2\times$ baseline at `dt = 0.025` not from acoustic stiffness, but because $U = \frac{K}{2}\int \rho_{\text{net}}^2$ turned every $+1$ nucleus ($+4.0$ charge density on a single odd node) into a steep attractive V-cusp with a $\Delta F = 2 K (4.0) / \Delta x = 9.6$ force discontinuity right at the nuclear position, trapping $81\%$ of electrons into unresolved cusp oscillations. Excluding nuclei eliminates those cusps completely.

### Q7. Alternative Routes (`phi`, Boris $B$-Field Coupling, Evaluator Staggering)
* **Do not route through `phi`:** Adding $-\mu_F/e$ to `phi` would pull $+Z$ nuclei and `bound == 1` valence electrons into high-$n_f$ regions (recreating `P3` collapse) and, because interior `E` and `B` evolve via Maxwell FDTD (`advanceE`), injecting $\mu_F$ into $\mathbf{E}$ would radiate spurious electromagnetic waves and violate Gauss's law.
* **Boris magnetic rotation (`L04` inductor) is exact:** Because `fe` enters `Eeff` symmetrically in both half-accelerations around the norm-preserving magnetic rotation ($|\mathbf{v}^+| = |\mathbf{v}^-|$), $\mathbf{v}^+ + \mathbf{v}^- \equiv \mathbf{v}^{n+1/2} + \mathbf{v}^{n-1/2}$ holds identically for any $B_z$, preserving the exact leapfrog work identity $\Delta K_e = \mathbf{F}_{\text{tot}}^n \cdot \frac{\mathbf{v}^{n+1/2} + \mathbf{v}^{n-1/2}}{2}\,\Delta t$.
* **Velocity half-step staggering in `snapshotEnergy`:** If `snapshotEnergy` at `finishStep` reads positions $\mathbf{x}^{n+1}$ and deposits $Q_f^{n+1}$ alongside leapfrog velocities $\mathbf{v}^{n+1/2}$ (`halfB` updates $\mathbf{B}$, not $\mathbf{v}$), the evaluated total energy includes a bounded, non-secular $O(\Delta t)$ phase term $\frac{\Delta t}{2}\sum_p \mathbf{v}_p \cdot \mathbf{F}_p$ ($\sim 3 \times 10^{-4}$ relative oscillation). Distinguish this bounded $O(\Delta t)$ ripple from secular multi-thousand-step heating when measuring $\Delta t$-halving ratios.

---

## 3. Codebase Assumptions Requiring Verification Before Implementation

Before writing the `PHYS-0D` worker prompt, verify these seven codebase assumptions against commit `c615d78`:

| ID | Assumption | Primary Files to Check |
| :--- | :--- | :--- |
| **A1** | Node $(i, j)$ sits at $(0.5\,i, 0.5\,j)$ and every material boundary lies on even node indices $(2I, 2J)$; check exact `nxNodes`/`nyNodes` (`2*N` vs `2*N + 1`). | `src/webgpu/stages/deposit.ts`, `src/webgpu/stages/push.ts` |
| **A2** | A local site-passability helper in `push.ts` defines where `bound == 0` electrons can move (including around PSU/electrode pads), ensuring $m_g \in \{1, 2, 3, 4\}$ on all reachable nodes. | `src/webgpu/stages/push.ts`, `src/sim/world.ts` |
| **A3** | Doubling `acc` and `rho` to `2 * numNodes` fits within storage-buffer binding limits across `deposit`, `push`, `evaluators`, and does not break any shader/host code relying on `arrayLength(&rho)` or buffer byte size. | `src/webgpu/engine.ts`, `src/webgpu/stages/deposit.ts`, `src/webgpu/evaluators.ts` |
| **A4** | Exact `DEPOSIT_SNAP` (`floor` vs `round`, upper-edge clamp) and `CHARGE_SCALE` integer math in `deposit.ts` can be shared verbatim so `qF - ws == 0.0` in `f32`, and `1/256` snapping does not stall `dt -> dt/2` convergence. | `src/webgpu/stages/deposit.ts`, `fermi-toy.mjs` |
| **A5** | In `FULL_STEP`, `thermostat` modifies only velocities (not positions), so `push` sees exact $\mathbf{x}^n$ deposits, whereas `bondEvents` runs after `push` at $\mathbf{x}^{n+1}$. | `src/webgpu/engine.ts`, `src/webgpu/stages/thermostat.ts`, `src/webgpu/stages/bondEvents.ts` |
| **A6** | Check how `spotFreeingEnergy` and capture tests in `bondEvents.ts` treat potential energy jumps without velocity kicks, and whether `bondEvents` has a free binding slot (or already binds `rho`) if $\mu_F$ is folded in. | `src/webgpu/stages/bondEvents.ts` |
| **A7** | Check the exact definition of `padRatio`, $\varepsilon_0$ in `advanceE`, and `L02`'s `fermiPressure: 0` override when re-running Tier-2 lesson gates. | `tests/gpu/lessons-tier2.test.ts`, `src/webgpu/stages/advanceE.ts` |

---

## 4. Recommended Prototype Validation Plan

1. **Extend `fermi-toy.mjs` (15 minutes, CPU/Node):** Add a non-periodic reflecting Metal box ($[0, L_x] \times [0, L_y]$ surrounded by Vacuum) with `DEPOSIT_SNAP = 256` and `wallRestitution` toggle ($1.0$ vs $0.35$). Verify:
   * Uniform initialization gives $|\mathbf{F}_p| = 0$ up to walls under $A_g$ normalization (versus outward wall-slamming without $A_g$).
   * Single electron gives exact $0$ force at arbitrary sub-cell coordinates.
   * Halving $\Delta t$ ($0.025 \to 0.0125$) with `wallRestitution = 1.0` and `DEPOSIT_SNAP = 256` drops energy drift by $\ge 2\times$.
2. **Disposable `WebGPUEngine` branch (`closedBox` + Tier-2 gates):** Implement `acc_f` / `qF` in `deposit.ts`, $A_g$-normalized `-K grad n_f` in `push.ts`, and $U_F$ in `evaluators.ts`. Measure $2{,}000$-step and $4{,}000$-step drift on `closedBox(20, 20, 11..13)` at `dt = 0.025` and `dt = 0.0125`, `F6.2`, and `padRatio` on `L02` (with the `fermiPressure: 0` override removed), `L03`, and `L04`.
3. **Re-test the `PHYS-0C` Stage D elastic-wall gate (optional follow-up):** Once linear TF pressure is active on `L02`--`L04`, check whether `padRatio <= 1.10` already passes at `wallRestitution = 0.35` or together with `wallRestitution` adjustments.