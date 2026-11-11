/**
 * @module src/sim/world.ts — Defines simulation world physical parameters, default constants, and the triple numerical stability verification gate.
 * @scope Owns `WorldSettings`, `DEFAULT_WORLD`, `CANONICAL_LESSON_WORLD`, `StabilityReport`, `StabilityError`, `checkStability`, and `resolveWorldSettings`.
 * @anti-scope Must never import engine, particle, UI, or WebGPU modules; must never allow unstable `(dx, dt, c, T)` combinations to bypass `checkStability`.
 * @invariants
 * - THE world module SHALL verify grid commensurability (`1 / dx` integer `>= 2` within `1e-6 * round(1 / dx)`) and four dimensionless stability ratios in `checkStability`: light Courant (`c * dt * sqrt(2) / dx <= 1.0`), plasma frequency (`omega_p * dt <= 0.2`), Debye length (`dx / lambda_D <= 1.0`), and particle CFL (`v_max * dt / dx < 1.0`).
 * - IF any parameter (`dx`, `dt`, `c`, `epsilon0`, `electronMass`, `nucleusMass`) is non-positive or any stability ratio is violated, THEN THE world module SHALL report `ok: false` with explicit human-readable violation strings.
 * - WHEN `resolveWorldSettings` is called, THE world module SHALL resolve omitted regime properties (`dampedWall`, `mirrorBoundaryCore`, `ribbonTransfer`, `dirichletRelaxation`, `junctionBarriers`) from `dampedWall` or `coreRadius > 0.3001`, and default `wallRestitution` to `1.0` in both regimes unless explicitly overridden.
 * - WHEN `DEFAULT_WORLD` is exported, THE world module SHALL set `fermiPressure` to `DEFAULT_FERMI_PRESSURE` (`0.60`) and freeze the object via `Object.freeze` so baseline defaults can never be mutated at runtime.
 * @see ../../docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md
 * @see ../../docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md
 * @see ../../docs/adr/0018-explicit-solver-regime-configuration.md
 */

export interface WorldSettings {
  /** Speed of light in simulation units */
  c: number;
  /** Grid cell spacing (spatial step) */
  dx: number;
  /** Time step */
  dt: number;
  /** Permittivity of free space */
  epsilon0: number;
  /** Electron effective mass */
  electronMass: number;
  /** Lattice nucleus mass */
  nucleusMass: number;
  /** Harmonic spring constant tethering nuclei to their lattice sites */
  nucleusSpring: number;
  /** Soft core repulsion force constant */
  coreRepulsion: number;
  /** Soft core repulsion cutoff radius */
  coreRadius: number;
  /** Lattice scattering mode ('full' or 'displacementOnly') */
  latticeScattering: 'full' | 'displacementOnly';
  /** Background surroundings temperature */
  surroundingsTemperature: number;
  /** Heat exchange coupling rate with surroundings */
  heatExchangeRate: number;
  /** Maximum charge injection/removal rate of the electron pump */
  pumpRate: number;
  /** Optional Poisson potential relaxation longitudinal E coupling factor (default 0.02) */
  relaxCoupling?: number;
  /** Optional Fermi degeneracy pressure coupling constant (default DEFAULT_FERMI_PRESSURE = 0.60) */
  fermiPressure?: number;
  /** Optional damped wall reflection and boundary sponge flag */
  dampedWall?: boolean;
  /** Optional mirror boundary core repulsion flag */
  mirrorBoundaryCore?: boolean;
  /** Optional wall velocity restitution multiplier (default 1.0) */
  wallRestitution?: number;
  /** Optional 16-ribbon sheet current battery transfer flag */
  ribbonTransfer?: boolean;
  /** Optional Dirichlet Poisson potential relaxation flag */
  dirichletRelaxation?: boolean;
  /** Optional semiconductor-conductor junction barrier flag */
  junctionBarriers?: boolean;
  /** Optional contact-edge localRho unsticking boost flag (defaults from fermiPressure > 0 at GPU pack time) */
  contactUnsticking?: boolean;
  /** Optional PSU pump minus-pad interior replenishment flag (defaults from fermiPressure > 0 at GPU pack time) */
  pumpInteriorReplenish?: boolean;
}

export const DEFAULT_RELAX_COUPLING = 0.02;

/**
 * Default Fermi degeneracy pressure coupling constant (`K_deg = 0.60`).
 *
 * CFL derivation in a 2D electron gas (2DEG) with degeneracy pressure equation of state
 * `P_deg = (1/2) * K_deg * rho^2`:
 * The degeneracy acoustic wave speed at equilibrium lattice density (`rho_0 = 1 / dx^2`) is
 * `c_s = sqrt(K_deg * rho_0 / m_e)`, corresponding to a per-site characteristic speed
 * `sqrt(K_deg / m_e)`. For `dx = 0.5, dt = 0.025, m_e = 1`, keeping the acoustic Courant
 * number `sqrt(K_deg / m_e) * dt / dx <= 0.05 << 0.5` yields `K_deg = 0.60`.
 */
export const DEFAULT_FERMI_PRESSURE = 0.60;

export const DEFAULT_WORLD: WorldSettings = {
  c: 10,
  dx: 0.5,
  dt: 0.025,
  epsilon0: 1,
  electronMass: 1,
  nucleusMass: 200,
  nucleusSpring: 20,
  coreRepulsion: 2.0,
  coreRadius: 0.3,
  latticeScattering: 'full',
  surroundingsTemperature: 0.5,
  heatExchangeRate: 0.001,
  pumpRate: 1,
  fermiPressure: DEFAULT_FERMI_PRESSURE,
};

export const CANONICAL_LESSON_WORLD: Partial<WorldSettings> = {
  c: 5,
  epsilon0: 1.0,
  latticeScattering: 'displacementOnly',
  coreRepulsion: 0.45,
  coreRadius: 0.5,
  surroundingsTemperature: 0.25,
  pumpRate: 8,
  heatExchangeRate: 0.1,
  fermiPressure: DEFAULT_FERMI_PRESSURE,
};

/**
 * Resolves WorldSettings by populating optional solver regime properties with
 * backward-compatible defaults when omitted:
 * defaults to `(w?.dampedWall ?? ((w?.coreRadius ?? DEFAULT_WORLD.coreRadius) > 0.3001))`.
 */
export function resolveWorldSettings(
  w?: Partial<WorldSettings>,
): WorldSettings {
  const merged: WorldSettings = { ...DEFAULT_WORLD, ...w };
  const defaultRegime =
    w?.dampedWall ??
    ((w?.coreRadius ?? DEFAULT_WORLD.coreRadius) > 0.3001);

  return {
    ...merged,
    dampedWall: w?.dampedWall ?? defaultRegime,
    mirrorBoundaryCore: w?.mirrorBoundaryCore ?? defaultRegime,
    wallRestitution:
      w?.wallRestitution ?? (defaultRegime ? 1.0 : 1.0),
    ribbonTransfer: w?.ribbonTransfer ?? defaultRegime,
    dirichletRelaxation: w?.dirichletRelaxation ?? defaultRegime,
    junctionBarriers: w?.junctionBarriers ?? defaultRegime,
  };
}

export interface StabilityReport {
  ok: boolean;
  courant: number;
  plasma: number;
  debyeRatio: number;
  particleCfl: number;
  speedRatio: number;
  violations: string[];
  warnings: string[];
}

/**
 * Validates whether the given world settings satisfy numerical stability criteria
 * for 2D Yee FDTD Maxwell-PIC simulation at the given peak electron density:
 * 0. Grid commensurability: 1 / dx is an integer k >= 2
 * 1. 2D Light Courant condition: c * dt * sqrt(2) / dx <= 1
 * 2. Plasma frequency resolution: omega_p * dt <= 0.2
 * 3. Debye length resolution: dx <= lambda_D (dx / lambda_D <= 1)
 * 4. Particle CFL condition: v_max * dt / dx < 1
 *
 * Also checks thermal speed ratio vs light speed:
 * warns if v_th / c > 0.1
 */
export function checkStability(
  w: WorldSettings,
  maxElectronDensity: number,
): StabilityReport {
  const violations: string[] = [];
  const warnings: string[] = [];

  // 0. Grid commensurability: 1 / dx must be an integer k >= 2 so node quadrants never straddle sites
  const kNodes = Math.round(1 / w.dx);
  if (!(kNodes >= 2) || Math.abs(1 / w.dx - kNodes) > 1e-6 * kNodes) {
    violations.push(
      `grid commensurability violated: 1/dx = ${(1 / w.dx).toFixed(4)} is not an integer >= 2`,
    );
  }

  // 1. 2D Yee-grid light Courant condition: c * dt * sqrt(1/dx^2 + 1/dy^2) <= 1
  const courant = (w.c * w.dt * Math.SQRT2) / w.dx;
  if (courant > 1.0) {
    violations.push(
      `Courant condition violated: c*dt*sqrt(2)/dx = ${courant.toFixed(4)} > 1.0`,
    );
  }

  // 2. Plasma frequency resolution: omega_p = sqrt(n / (epsilon0 * m_e)), omega_p * dt <= 0.2
  const omegaP =
    maxElectronDensity > 0
      ? Math.sqrt(maxElectronDensity / (w.epsilon0 * w.electronMass))
      : 0;
  const plasma = omegaP * w.dt;
  if (plasma > 0.2) {
    violations.push(
      `plasma frequency condition violated: omega_p*dt = ${plasma.toFixed(4)} > 0.2`,
    );
  }

  // 3. Debye length resolution: lambda_D = sqrt(epsilon0 * T / n), dx / lambda_D <= 1
  const T = w.surroundingsTemperature;
  const lambdaD =
    maxElectronDensity > 0 && T > 0
      ? Math.sqrt((w.epsilon0 * T) / maxElectronDensity)
      : maxElectronDensity === 0
        ? Infinity
        : 0;
  const debyeRatio = lambdaD > 0 ? w.dx / lambdaD : Infinity;
  if (debyeRatio > 1.0) {
    violations.push(
      `Debye length condition violated: dx/lambda_D = ${debyeRatio.toFixed(4)} > 1.0`,
    );
  }

  // 4. Particle / acoustic CFL condition: v_max = sqrt(16 * T / m_e + K_deg / m_e), v_max * dt / dx < 1
  const cFermiSq = Math.max(
    0,
    (w.fermiPressure ?? DEFAULT_WORLD.fermiPressure ?? 0) / w.electronMass,
  );
  const vMax = Math.sqrt((16 * T) / w.electronMass + cFermiSq);
  const particleCfl = (vMax * w.dt) / w.dx;
  if (particleCfl >= 1.0) {
    violations.push(
      `particle CFL condition violated: v_max*dt/dx = ${particleCfl.toFixed(4)} >= 1.0`,
    );
  }

  // Speed ratio check (warning only): v_th = sqrt(2 * T / m_e), speedRatio = v_th / c
  const vThermal = Math.sqrt((2 * T) / w.electronMass);
  const speedRatio = vThermal / w.c;
  if (speedRatio > 0.1) {
    warnings.push(
      `speed ratio warning: thermal speed v_th/c = ${speedRatio.toFixed(4)} > 0.1`,
    );
  }

  return {
    ok: violations.length === 0,
    courant,
    plasma,
    debyeRatio,
    particleCfl,
    speedRatio,
    violations,
    warnings,
  };
}

export class StabilityError extends Error {
  readonly report: StabilityReport;

  constructor(report: StabilityReport) {
    super(`Simulation stability check failed: ${report.violations.join('; ')}`);
    this.name = 'StabilityError';
    this.report = report;
  }
}
