# ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- **Status:** Partially superseded (phonon drag removed; outer-wall restitution kept as an explicit regime parameter, see the November 2026 amendment and ADR-0018; CPU counterparts retired under ADR-0021)
- **Source Modules:** `src/sim/forces.ts`, `src/sim/engine.ts`, `src/sim/thermostat.ts`, `src/webgpu/stages/push.ts`, `src/webgpu/stages/thermostat.ts`

## Context (Historical)
When conduction electrons undergo specular elastic reflections at conductor-dielectric or conductor-vacuum boundaries, coherent particle wavefronts bounce perpendicularly between channel walls. Originally, this was thought to require ad-hoc boundary restitution and optical phonon drag to suppress standing plasma waves and charge pileup along conductor edges.

## Original Decision (Superseded)
Damp boundary wave resonances through a three-part dissipation mechanism:
1. Inelastic wall collisions: set normal wall restitution to `WALL_RESTITUTION = 0.55` and tangential momentum transfer to `WALL_TANGENT_TRANSFER = 0.15`.
2. Optical phonon drag: when relative electron-nucleus speed exceeds `PHONON_KNEE_SPEED = 0.95`, apply a directional drag force transferring super-thermal kinetic energy into nuclear lattice vibrations.
3. Symmetrical boundary core repulsion: apply `BOUNDARY_CORE_SCALE = 0.5` from neighboring non-conducting cells, preventing electrons from sticking to boundary faces.

## Current Accepted Architecture (Superseding Decision)
The ad-hoc dissipation mechanisms above (`WALL_RESTITUTION`, `WALL_TANGENT_TRANSFER`, `PHONON_KNEE_SPEED`, `PHONON_DRAG_RATE`, and `BOUNDARY_CORE_SCALE`) violated closed-box symplectic energy conservation and were removed from both the CPU and WebGPU engines:
1. **Elastic Specular Material Boundaries**: Conduction electrons reflect elastically ($v_n \leftarrow -v_n$, restitution $= 1.0$) at internal material-to-vacuum and conductor-to-insulator boundaries (`enforceMaterialBoundaries`), and reflect elastically at outer simulation box edges (`dampedWall` normal inversion). Zero kinetic energy is destroyed at boundaries.
2. **Conservative Gaussian Core Lattice Coupling**: Momentum and energy exchange between conduction electrons and the crystal lattice emerge strictly from conservative Newton's third-law pair forces ($\mathbf{F}_{e \to n} = -\mathbf{F}_{n \to e}$) via smooth Gaussian nuclear core pseudopotentials (`coreForce`, [ADR-0009](0009-pseudopotential-grid-matching-for-conductor-delocalization.md)) without step cutoffs or artificial `phononDragForce` knee thresholds.
3. **Ornstein-Uhlenbeck Lattice Thermostat**: Thermalization and Joule heat removal are handled exclusively by the exact discrete Ornstein-Uhlenbeck (Langevin) thermostat coupled to nuclear lattice vibrations (`applyThermostat` in `src/sim/thermostat.ts` and `src/webgpu/stages/thermostat.ts`), preserving exact closed-box symplectic energy conservation when `heatExchangeRate = 0`.

## Consequences & Invariants
- Boundary reflections in `src/sim/forces.ts`, `src/sim/engine.ts`, and `src/webgpu/stages/push.ts` must remain strictly elastic and symplectic.
- All thermal dissipation must route through conservative electron-nucleus forces into the nuclear lattice and out via the Ornstein-Uhlenbeck thermostat.
- Physics logic must remain identical across CPU (`src/sim/`) and WebGPU (`src/webgpu/`).

## Amendment (October 2026)
Wall damping and velocity restitution are now parameterized explicitly via `dampedWall?: boolean` and `wallRestitution?: number` on `WorldSettings` (resolved by `resolveWorldSettings()`).
1. In `src/sim/forces.ts`, material interface reflections remain strictly specular and elastic ($v_n \to -v_n$).
2. In `src/sim/engine.ts` `stagePush()`, when `dampedWall` is enabled, normal reflection velocities are scaled by `wallRestitution ?? (dampedWall ? 0.35 : 1.0)`.
3. In closed-box symplectic energy benchmarks (`dampedWall: false`, `wallRestitution: 1.0`), energy conservation is preserved exactly to machine precision.

## Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity)
To prevent macroscopic Langmuir plasma oscillations ($\omega_p = \sqrt{n e^2 / (m_e \epsilon_0)}$) from ringing indefinitely in conducting loops while maintaining single-particle Maxwell-Boltzmann thermal equilibrium:
1. **Free-Electron Ornstein-Uhlenbeck Langevin Coupling (`src/sim/thermostat.ts`, `src/sim/engine.ts`, `src/webgpu/stages/thermostat.ts`)**: When `heatExchangeRate > 0` and `dampFreeElectrons` (`!!this.world.dampedWall` on CPU, `paramDampedWall()` on WebGPU) is active, free conduction electrons (`bound === 0`) undergo the exact discrete Ornstein-Uhlenbeck momentum relaxation and Fluctuation-Dissipation thermal kick (`v <- exp(-gamma * dt) * v + sqrt((1 - exp(-2 * gamma * dt)) * T / m_e) * N(0, 1)`, using `STREAM_THERMO_FREE = 3u` on WebGPU). When `heatExchangeRate === 0`, the thermostat remains an exact no-op.
2. **Contact-to-Wire Core Interaction Continuity (`src/sim/engine.ts`, `src/webgpu/stages/push.ts`)**: When `mirrorBoundaryCore` (`!!this.world.mirrorBoundaryCore` on CPU, `paramMirrorBoundaryCore()` on WebGPU) is active in `'full'` lattice scattering mode, `contactShielded` electrode nuclei evaluate the static Gaussian core pseudopotential (`fR`) onto conduction electrons (and `Engine.energy()` includes the corresponding `U0 * exp(-distSq / sigma^2)` potential energy), while in `'displacementOnly'` mode equilibrium nuclei at `R_k = s_k` naturally exert zero static background repulsion (`fR - fS = 0`), eliminating step discontinuities in background core potential across `ContactPlus`/`ContactMinus` $\leftrightarrow$ `Metal` interfaces.

## Amendment (November 2026) — Documentation audit
- **Scope of "superseded":** optical phonon drag, tangential transfer and boundary core scaling were removed. Inelastic outer-wall restitution was not removed outright: it survives as the explicit regime parameter `wallRestitution` (0.35 when `dampedWall` is on, 1.0 otherwise; ADR-0018), and every interactive lesson runs with `dampedWall` on.
- **Consequences, restated precisely:** internal material-interface reflections are elastic in every regime. Outer-box reflections are elastic only when `dampedWall` is off (the closed-box conservation regime used by the symplectic tests). Free-electron Langevin damping is also a `dampedWall`-regime feature. Energy-conservation assertions therefore belong to the `dampedWall: false, heatExchangeRate: 0` configuration.

## Amendment (November 2026) — CPU solver retirement
`src/sim/forces.ts`, `src/sim/engine.ts` and `src/sim/thermostat.ts` are frozen and retired under [ADR-0021](./0021-gpu-only-architecture-and-cpu-solver-retirement.md). Elastic boundary reflections and the Ornstein-Uhlenbeck thermostat stay binding on `src/webgpu/stages/push.ts` and `src/webgpu/stages/thermostat.ts`.

## Amendment (November 2026) — Elastic wall default in the damped regime
Supersedes the damped-regime inelastic `wallRestitution` default of the October 2026 and November 2026 documentation-audit amendments: `resolveWorldSettings` (`src/sim/world.ts`), `packSimFlags` and `unpackSimParams` (`src/webgpu/layout.ts`), `paramWallRestitution` (`src/webgpu/wgsl/common.ts`), and `GpuState.create` (`src/webgpu/state.ts`) now default `wallRestitution` to elastic unity (`1.0`) in both the damped and undamped regimes so walkable-area Fermi degeneracy pressure does not cold-trap conduction electrons against contact and wire boundaries; explicit `WorldSettings.wallRestitution` overrides remain supported via `_pad0` bit 6 and bits 8–23.

## Amendment (November 2026) — Dunkel–Hänggi relativistic electron thermostat and 1-ULP / Vacuum confinement
Supersedes the Newtonian free-electron Ornstein–Uhlenbeck update formula in the October 2026 free-electron Langevin amendment: `thermostatElectrons` (`src/webgpu/stages/thermostat.ts`) now evolves proper velocity $\mathbf{u} = \gamma \mathbf{v}$ under the Dunkel–Hänggi relativistic Langevin process (`gammaEff` and `factor` scaled by `gamma0`, stationary at the 2D Maxwell–Jüttner distribution) while `thermostatNuclei` remains Newtonian. Specular reflections in `crossMaterialBoundary` and `reflectDomain` (`src/webgpu/stages/push.ts`) clamp upper cell/domain bounds via `oneUlpBelow` / `reflectIntoCell` rather than `EDGE_EPS`, and `transitionDeltaMat` / `transitionDelta` (`src/webgpu/stages/push.ts`) enforce an impassable `MaterialCode.Vacuum` barrier when `dampedWall` (`paramDampedWall()`) is enabled so un-clamped relativistic tail electrons reflect specularly instead of escaping into vacuum.

## Amendment (November 2026) — Unconditional Dunkel–Hänggi carrier bath (PHYS-3)
Supersedes the `dampedWall`-gated free-electron clause of the October 2026 free-electron Langevin amendment and the "free-electron Langevin damping is a `dampedWall`-regime feature" sentence of the November 2026 documentation audit. Symbols only; no coupled-run values.
- `thermostatElectrons` (`src/webgpu/stages/thermostat.ts`) applies the Dunkel–Hänggi relativistic Ornstein–Uhlenbeck update to every active carrier (`bound == 1u || bound == 0u`) whenever `heatExchangeRate > 0` and `dt > 0`; `bound == 2u` dormant reservoir electrons remain bit-exact immune.
- `subBoxEnergyAndBathPower` (`src/webgpu/evaluators.ts`) books the same bath power for in-box `Bound` and `Free` electrons; the tethered nuclear spring absorbs lattice momentum while the bath removes Joule power $P = \mathbf{J}\cdot\mathbf{E}$. Lab-frame carrier momentum relaxation at `WorldSettings.heatExchangeRate` is disclosed here under the narrow `AGENTS.md` §4/§8 carve-out and is not a per-material collision-rate knob.
- In `displacementOnly` mode the scatterer is the thermal nuclear-displacement dipole $-u\cdot\nabla V$ with $\langle u^2\rangle = 2T/k$, not a static Gaussian hill. The smooth-core 2D Dreicer transport cross-section $\sigma_{\text{tr}}(v)\propto v^{-4}$ implies $\nu_{\text{ep}}(v)\propto v^{-3}$ strictly in the asymptotic high-energy regime ($m v^2 \gg U_0$).
- `heatExchangeRate = 0` remains an exact no-op, so closed-box `F6.1`/`F6.3` conservation owns the undamped full-scattering regime.
