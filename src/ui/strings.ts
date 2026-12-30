// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/ui/strings.ts — Centralized English didactic copy, UI labels, layer descriptions, brush tooltips, WebGPU fallback messaging, and plain-language physics explanations.
 * @scope
 * - `UI_STRINGS` constant dictionary containing all user-facing labels, layer descriptions, brush descriptions, probe descriptions, tooltip entries (`UI_STRINGS.tooltips`), and "Under the Hood" simulation disclosures (`UI_STRINGS.liberties`).
 * - `WORLD_SETTINGS_DESCRIPTIONS` dictionary containing structured educational descriptions, effect summaries, and numerical stability bounds for all physical constants.
 * - `PIC_SCALING_ROWS` (`PicScalingRow[]`) normalized 2D PIC parameter scaling table matching canonical `DEFAULT_WORLD` defaults.
 * - `MODEL_BOUNDARY_SUMMARY` (`ModelBoundarySummary`, `ModelBoundaryItem`) separating directly integrated physical laws from effective 2D mesoscopic closures.
 * @anti-scope
 * - Must never import DOM, WebGPU, or simulation state modules (strictly a pure, zero-dependency static data dictionary).
 * - Must never perform runtime string mutation or stateful side effects.
 * @invariants
 * - THE strings module SHALL expose all user-facing UI copy, tooltip definitions, `PIC_SCALING_ROWS`, and `MODEL_BOUNDARY_SUMMARY` as pure, immutable static constants.
 * - THE strings module SHALL document deliberate 2D PIC physical approximations (such as slowed speed of light and scaled carrier densities) transparently inside `UI_STRINGS.liberties` and `MODEL_BOUNDARY_SUMMARY`, using normalized 2D PIC units (`sites / t_sim`, `sites / Yee cell`, `t_sim`) rather than misleading SI units.
 * - THE strings module SHALL keep `PIC_SCALING_ROWS` (`13` rows) aligned with canonical `DEFAULT_WORLD` defaults and `coreRepulsion.stability.safeRange` (`0.2 – 6.0`) covering `DEFAULT_WORLD.coreRepulsion`.
 * - THE strings module SHALL keep student-facing copy free of internal phase IDs, ADR numbers, and internal code/shader identifiers.
 * - WHEN a UI control defines a `data-tooltip` attribute key THE strings module SHALL provide a corresponding `{ title, body }` entry in `UI_STRINGS.tooltips`, and the `slider-temp` tooltip SHALL describe lattice thermal vibrations (covalent-bond breaking in semiconductors, classical thermal speed in metals) and the dynamic Debye stability-floor minimum.
 * @see ../../docs/adr/0015-stationary-hover-tooltips-for-didactic-clarity.md
 */

import type { LayerVisibility } from './layers.js';
import type { BrushTool } from './painter.js';

export interface WorldLibertyExplanation {
  id: string;
  title: string;
  summary: string;
  detail: string;
}

export interface WorldSettingEffect {
  readonly increase: string;
  readonly decrease: string;
}

export interface WorldSettingStability {
  readonly formula: string;
  readonly boundary: string;
  readonly safeRange: string;
  readonly violationSymptoms: string;
}

export interface WorldSettingDescription {
  readonly id: string;
  readonly key: 'c' | 'heatExchangeRate' | 'fermiPressure' | 'dx' | 'dt' | 'coreRepulsion';
  readonly name: string;
  readonly symbol: string;
  readonly description: string;
  readonly effect: WorldSettingEffect;
  readonly stability: WorldSettingStability;
  readonly defaultVal: number;
  readonly unit?: string;
}

export interface TooltipExplanation {
  title: string;
  body: string;
}

export interface PicScalingRow {
  readonly id: string;
  readonly symbol: string;
  readonly label: string;
  readonly numericValue: number;
  readonly displayValue: string;
  readonly unit: string;
  readonly note: string;
}

export interface ModelBoundaryItem {
  readonly id: string;
  readonly title: string;
  readonly detail: string;
}

export interface ModelBoundarySummary {
  readonly directlyIntegrated: readonly ModelBoundaryItem[];
  readonly mesoscopicClosures: readonly ModelBoundaryItem[];
}

export const PIC_SCALING_ROWS: readonly PicScalingRow[] = Object.freeze([
  Object.freeze({
    id: 'c',
    symbol: 'c',
    label: 'Speed of light',
    numericValue: 5,
    displayValue: '5',
    unit: 'sites / t_sim',
    note: 'Slowed so electromagnetic wave fronts propagate visibly across tens-of-atoms wires while keeping v_th / c ≪ 1.',
  }),
  Object.freeze({
    id: 'dx',
    symbol: 'Δx',
    label: 'Yee grid spacing',
    numericValue: 0.5,
    displayValue: '0.5',
    unit: 'sites / Yee cell',
    note: 'Commensurable 2×2 Yee sub-cells per atomic site (1 / Δx = 2) resolving screening layers and boundaries.',
  }),
  Object.freeze({
    id: 'dt',
    symbol: 'Δt',
    label: 'Time step',
    numericValue: 0.025,
    displayValue: '0.025',
    unit: 't_sim',
    note: 'Satisfies 2D Yee Courant (c·Δt·√2 / Δx ≈ 0.354 ≤ 1.0), plasma frequency (ω_p·Δt ≤ 0.2), and particle CFL.',
  }),
  Object.freeze({
    id: 'epsilon0',
    symbol: 'ε₀',
    label: 'Vacuum permittivity',
    numericValue: 1,
    displayValue: '1',
    unit: 'q_e²·t_sim² / (m_e·sites²)',
    note: 'Normalized 2D electrostatic unit setting the field–charge coupling scale.',
  }),
  Object.freeze({
    id: 'mu0',
    symbol: 'μ₀',
    label: 'Vacuum permeability',
    numericValue: 0.04,
    displayValue: '0.04',
    unit: '1 / (ε₀·c²)',
    note: 'Derived from c and ε₀ (1 / μ₀ = ε₀·c² = 25); enters Ampère’s law and Poynting flux S = (E × B) / μ₀.',
  }),
  Object.freeze({
    id: 'electronMass',
    symbol: 'm_e',
    label: 'Electron mass',
    numericValue: 1,
    displayValue: '1',
    unit: 'm_e',
    note: 'Unit inertial mass defining the simulation mass scale for mobile and bound electrons.',
  }),
  Object.freeze({
    id: 'nucleusMass',
    symbol: 'M_n',
    label: 'Nucleus mass',
    numericValue: 200,
    displayValue: '200',
    unit: 'm_e',
    note: 'Compressed ion-to-electron mass ratio (vs. ~10⁴–10⁵ in real solids) so lattice recoil and heating respond visibly.',
  }),
  Object.freeze({
    id: 'elementaryCharge',
    symbol: 'q_e',
    label: 'Elementary charge',
    numericValue: 1,
    displayValue: '1',
    unit: 'q_e',
    note: 'Unit magnitude for electrons (−q_e), active metal/Si cores (+q_e), and fixed-point current deposition.',
  }),
  Object.freeze({
    id: 'surroundingsTemperature',
    symbol: 'T',
    label: 'Ambient temperature floor',
    numericValue: 0.25,
    displayValue: '0.25',
    unit: 'eV (sim)',
    note: 'Debye stability floor T_min = Δx²·n_max / ε₀ = 0.25 at n_max = 1 (vs. ~0.026 eV at 300 K) preventing grid self-heating.',
  }),
  Object.freeze({
    id: 'fermiPressure',
    symbol: 'K_deg',
    label: 'Fermi degeneracy pressure',
    numericValue: 0.6,
    displayValue: '0.6',
    unit: 'E_sim·sites² / q_e²',
    note: 'Free-electron pair energy normalized by walkable dual area A_g standing in for 2D Pauli exclusion.',
  }),
  Object.freeze({
    id: 'heatExchangeRate',
    symbol: 'γ',
    label: 'Heat exchange rate',
    numericValue: 0.1,
    displayValue: '0.1',
    unit: '1 / t_sim',
    note: 'Global carrier-and-lattice optical-phonon/Umklapp thermal bath coupling rate (γ·Δt = 0.0025 ≪ 1.0).',
  }),
  Object.freeze({
    id: 'coreRepulsion',
    symbol: 'k_core',
    label: 'Nuclear core repulsion',
    numericValue: 0.45,
    displayValue: '0.45',
    unit: 'E_sim',
    note: 'Amplitude of the short-range soft-core Gaussian nuclear potential driving electron–lattice dipole scattering.',
  }),
  Object.freeze({
    id: 'coreRadius',
    symbol: 'r_core',
    label: 'Nuclear core radius',
    numericValue: 0.5,
    displayValue: '0.5',
    unit: 'sites',
    note: 'Gaussian width of the soft-core nuclear potential matched to the lattice spacing.',
  }),
]);

export const MODEL_BOUNDARY_SUMMARY: ModelBoundarySummary = Object.freeze({
  directlyIntegrated: Object.freeze([
    Object.freeze({
      id: 'yee-maxwell-fdtd',
      title: '2D staggered Yee Maxwell FDTD',
      detail: 'Evolves Ex, Ey, and out-of-plane Bz directly from Faraday’s and Ampère–Maxwell’s curl equations on the staggered Yee grid with no electrostatic override.',
    }),
    Object.freeze({
      id: 'esirkepov-continuity',
      title: 'Charge-conserving current deposition & adjoint gather',
      detail: 'Uses fixed-point Esirkepov current deposition so discrete charge continuity holds identically alongside symmetric force gather onto electrons and nuclei.',
    }),
    Object.freeze({
      id: 'relativistic-boris',
      title: 'Relativistic Boris particle push',
      detail: 'Integrates particle velocity and position under local electric, magnetic, and nuclear fields using relativistic 4-momentum updates and sub-cell crossing steps.',
    }),
    Object.freeze({
      id: 'conservative-event-recoil',
      title: 'Conservative bond & scattering recoil bookkeeping',
      detail: 'Balances kinetic and binding energy plus momentum recoil locally during bond ionization, capture, orbital hopping, and lattice scattering events.',
    }),
  ]),
  mesoscopicClosures: Object.freeze([
    Object.freeze({
      id: 'slowed-light',
      title: 'Slowed speed of light (c = 5)',
      detail: 'Compresses the ratio of light speed to electron drift speed so electromagnetic wave fronts and retardation remain directly watchable in real time.',
    }),
    Object.freeze({
      id: 'debye-temperature-floor',
      title: 'Elevated Debye temperature floor (0.25 eV)',
      detail: 'Raises the baseline thermal energy scale relative to 300 K (0.026 eV) so the Yee mesh resolves the Debye length and avoids numerical grid self-heating.',
    }),
    Object.freeze({
      id: 'one-active-shell-bands',
      title: 'Reduced 1-active-shell homojunction bands',
      detail: 'Represents semiconductors with 1 active-shell valence electron and 1 orbital slot per site plus smooth C¹ Hermite interface collars for band offsets.',
    }),
    Object.freeze({
      id: 'gaussian-orbital-vacancies',
      title: 'Gaussian orbital wells & vacancy-slot holes',
      detail: 'Models covalent bonds as smooth saturating Gaussian orbital wells with discrete slot arbitration; holes emerge as empty valence slots rather than separate particles.',
    }),
    Object.freeze({
      id: 'displacement-only-lattice',
      title: 'Displacement-only lattice dipole scattering',
      detail: 'Anchors positive nuclei on harmonic springs and scatters electrons via the thermal-displacement difference of the soft-core Gaussian nuclear potential.',
    }),
    Object.freeze({
      id: 'fermi-degeneracy-pressure',
      title: 'Walkable-dual-area Fermi degeneracy pressure',
      detail: 'Applies a local polytropic exclusion pressure normalized by walkable dual area to represent quantum Pauli repulsion and prevent unphysical carrier collapse.',
    }),
    Object.freeze({
      id: 'global-thermal-bath',
      title: 'Single-rate global thermal bath',
      detail: 'Uses one global carrier-and-lattice optical-phonon/Umklapp coupling rate to reject Joule heat and equilibrate temperatures alongside dipole scattering.',
    }),
    Object.freeze({
      id: 'thevenin-pad-boundary',
      title: 'Pad-buffered continuous Thevenin boundary closure',
      detail: 'Drives exterior terminal voltage continuously at the + and − contact pads with local zero-jump pad carrier reservoirs rather than interior fixed-voltage pins.',
    }),
    Object.freeze({
      id: 'mur-abc-sponge',
      title: 'Mur open-edge ABC with 4-cell Bz sponge',
      detail: 'Truncates the finite simulation box using a 1st-order Mur absorbing boundary condition combined with a 4-Yee-cell magnetic damping sponge on open edges.',
    }),
  ]),
});

export interface UIStrings {
  appName: string;
  tagline: string;
  webgpuUnavailable: string;
  liberties: readonly WorldLibertyExplanation[];
  layers: Record<keyof LayerVisibility, { label: string; description: string }>;
  brushes: Record<BrushTool, { label: string; tooltip: string }>;
  tooltips: Record<string, TooltipExplanation>;
  controls: {
    run: string;
    pause: string;
    step: string;
    reset: string;
    speed: string;
    speedSlow: string;
    speedNormal: string;
    speedFast: string;
    teacherUnlock: string;
    teacherLock: string;
    whyThisWorld: string;
    shareLink: string;
    saveJson: string;
    loadJson: string;
    copied: string;
    copyFailed: string;
    brushSize: string;
    fitCamera: string;
    editLesson: string;
    undo: string;
    redo: string;
  };
  parameters: {
    voltage: string;
    gateVoltage: string;
    temperature: string;
    switch: string;
    switchOpen: string;
    switchClosed: string;
    source: string;
    sourceOn: string;
    sourceOff: string;
    worldSettings: string;
  };
  predictions: {
    title: string;
    prompt: string;
    revealExplanation: string;
    correct: string;
    incorrect: string;
    yourAnswer: string;
    explanation: string;
  };
  modals: {
    whyThisWorldTitle: string;
    whyThisWorldSubtitle: string;
    worldSettingsTitle: string;
    authorLessonTitle: string;
    authorLessonSubtitle: string;
    applyLesson: string;
    close: string;
  };
  worldSettingsDescriptions: Readonly<Record<string, WorldSettingDescription>>;
}

export const WORLD_SETTINGS_DESCRIPTIONS: Readonly<Record<string, WorldSettingDescription>> = Object.freeze({
  c: {
    id: 'setting-c',
    key: 'c',
    name: 'Speed of Light',
    symbol: 'c',
    description:
      'Numerical speed of light on the Yee FDTD grid. Slowed down relative to carrier drift velocity so electromagnetic wave propagation and retardation can be visually observed in real time.',
    effect: {
      increase:
        'Electromagnetic waves propagate faster; high-frequency inductive transients settle sooner; raises the required computational stability ceiling.',
      decrease:
        'Electromagnetic wave propagation slows down; signal retardation delays become prominent; increases numerical stability headroom.',
    },
    stability: {
      formula: 'c · Δt · √2 / Δx ≤ 1.0',
      boundary: '2D Yee-grid Maxwell Courant-Friedrichs-Lewy (CFL) condition.',
      safeRange: '1.0 – 14.14',
      violationSymptoms:
        'Catastrophic exponential divergence of electric and magnetic fields to NaN or Infinity within a few time steps.',
    },
    defaultVal: 5,
    unit: 'sites / t_sim',
  },
  heatExchangeRate: {
    id: 'setting-heat',
    key: 'heatExchangeRate',
    name: 'Heat Exchange Rate',
    symbol: 'γ',
    description:
      'Global carrier-and-lattice optical-phonon/Umklapp thermal bath coupling rate transferring kinetic energy between electrons, spring-tethered lattice nuclei, and the ambient surroundings alongside electron–lattice dipole scattering.',
    effect: {
      increase:
        'Accelerates thermal equilibration and Joule heat dissipation into the substrate lattice; strongly damps thermal carrier velocity excursions.',
      decrease:
        'Slows thermalization; carriers retain thermal kinetic energy longer, creating localized thermal hotspots.',
    },
    stability: {
      formula: 'γ · Δt ≪ 1.0',
      boundary: 'Thermostat temporal integration stability limit (γ · Δt ≤ 0.10).',
      safeRange: '0.0 – 0.20',
      violationSymptoms:
        'Thermostat velocity overcorrection leading to artificial kinetic energy oscillations or spurious lattice heating.',
    },
    defaultVal: 0.1,
  },
  fermiPressure: {
    id: 'setting-fermi',
    key: 'fermiPressure',
    name: 'Fermi Degeneracy Pressure',
    symbol: 'K_deg',
    description:
      'Polytropic degeneracy pressure constant stand-in representing quantum Pauli exclusion to prevent unphysical carrier collapse into single grid cells.',
    effect: {
      increase:
        'Enhances degeneracy repulsion in dense carrier regions; broadens space-charge zones and counteracts carrier clumping.',
      decrease:
        'Weakens exclusion resistance, allowing higher carrier concentration peaks at contacts and junctions.',
    },
    stability: {
      formula: '√(K_deg / m_e) · Δt / Δx ≤ 0.5',
      boundary: 'Degeneracy acoustic sound speed Courant condition.',
      safeRange: '0.0 – 1.50',
      violationSymptoms:
        'High-frequency acoustic shockwaves, carrier blow-off from electrodes, and numerical density checkerboarding.',
    },
    defaultVal: 0.6,
  },
  dx: {
    id: 'setting-dx',
    key: 'dx',
    name: 'Grid Cell Size',
    symbol: 'Δx',
    description:
      'Spatial discretization pitch of the Yee electromagnetic grid and electrostatic Poisson solver mesh.',
    effect: {
      increase:
        'Coarser spatial grid; speeds up computation and widens the Courant time-step limit, but reduces resolution of thin Debye screening layers.',
      decrease:
        'Finer spatial grid; sharpens resolution of pn junctions and Debye lengths, but severely constrains the maximum stable time step dt.',
    },
    stability: {
      formula: '1/Δx ∈ ℤ≥2, Δx ≤ λ_D and Δx ≥ c · Δt · √2',
      boundary: 'Grid commensurability (1/Δx integer ≥ 2), Debye length resolution (Δx / λ_D ≤ 1.0), and 2D Maxwell CFL limit.',
      safeRange: '0.1, 0.2, 0.25, 0.5',
      violationSymptoms:
        'Unphysical numerical grid self-heating and carrier thermal runaway if Δx > λ_D; Maxwell field explosion if Δx < c · Δt · √2.',
    },
    defaultVal: 0.5,
    unit: 'sites / Yee cell',
  },
  dt: {
    id: 'setting-dt',
    key: 'dt',
    name: 'Time Step',
    symbol: 'Δt',
    description:
      'Temporal discretization increment for Maxwell FDTD field integration, Poisson potential relaxation, and Boris particle advancement.',
    effect: {
      increase:
        'Faster simulation throughput in real time, but tightens proximity to Courant, plasma, and CFL instability thresholds.',
      decrease:
        'Higher physical accuracy and energy conservation across field and particle dynamics, at the cost of more simulation steps per second.',
    },
    stability: {
      formula: 'c · Δt · √2 / Δx ≤ 1.0 and ω_p · Δt ≤ 0.2 and v_max · Δt / Δx < 1.0',
      boundary: 'Triple stability gate: 2D Yee Courant, plasma frequency resolution (ω_p · Δt ≤ 0.2), and particle CFL.',
      safeRange: '0.005 – 0.035',
      violationSymptoms:
        'Immediate NaN or infinite field divergence, electron tunneling through insulating barriers, and unphysical charge non-conservation.',
    },
    defaultVal: 0.025,
    unit: 't_sim',
  },
  coreRepulsion: {
    id: 'setting-repulsion',
    key: 'coreRepulsion',
    name: 'Nuclear Core Repulsion',
    symbol: 'k_core',
    description:
      'Amplitude of the short-range soft-core Gaussian nuclear potential whose thermal-displacement difference (default displacement-only mode) produces electron–lattice dipole scattering.',
    effect: {
      increase:
        'Stiffens the repulsive core; widens electron scattering angles off lattice nuclei and increases macroscopic electrical resistivity.',
      decrease:
        'Softens the nuclear core; electrons penetrate closer to lattice ions, decreasing scattering cross-section and lowering resistivity.',
    },
    stability: {
      formula: 'k_core · Δt² / (m_e · r_core) < 1.0',
      boundary: 'Collision impulse integration threshold for the Boris pusher.',
      safeRange: '0.2 – 6.0',
      violationSymptoms:
        'Excessive pinball scattering, spurious carrier acceleration, and breakdown of symplectic energy conservation.',
    },
    defaultVal: 0.45,
  },
});

export const UI_STRINGS: UIStrings = {
  appName: 'Electron Canvas',
  tagline: 'Interactive atomic Particle-in-Cell semiconductor & circuit simulator',

  webgpuUnavailable:
    'WebGPU is not available in your browser. Electron Canvas requires WebGPU to simulate and render physical atomic grids in real time. Please use a WebGPU-capable desktop/laptop browser: Chrome / Edge 113+, Safari 26+, or Firefox with WebGPU enabled.',

  liberties: [
    {
      id: '2d-world',
      title: '1. A Two-Dimensional World',
      summary: 'Charges and fields live in a flat 2D plane instead of 3D space.',
      detail:
        'In this simulation, space is strictly two-dimensional. Physical consequences of this 2D geometry include electric fields that decay inversely with distance (1/r) rather than following a 3D inverse-square law (1/r²), and magnetic fields that point perpendicularly out of the screen (Bz). These differences are physical consequences of 2D geometry rather than artificial shortcuts.',
    },
    {
      id: 'slow-light',
      title: '2. Slowed Speed of Light',
      summary: 'The speed of light is slowed down so electromagnetic waves travel at a visible pace.',
      detail:
        'Real light travels at 300,000 kilometers per second—far too fast to see spreading across a desk or chip. Here, light is tuned to a watchable speed (~10× the typical electron drift velocity). This lets you directly observe the electromagnetic field front propagating along a wire before electrons begin to drift, while ensuring particles never outrun the speed of light.',
    },
    {
      id: 'spring-nuclei',
      title: '3. Nuclei Pinned on Springs',
      summary: 'Atomic nuclei stay anchored to lattice sites on harmonic springs.',
      detail:
        'Instead of flying apart or wandering through the material, positive atomic nuclei are tethered to equilibrium positions by harmonic springs. They oscillate in response to collisions and temperature, producing electron–lattice dipole scattering that works together with a single global carrier-and-lattice optical-phonon/Umklapp thermal bath (heat exchange rate) to reject Joule heat and equilibrate temperatures without ad-hoc collision probabilities.',
    },
    {
      id: 'atomic-scale',
      title: '4. Tens-of-Atoms Wire Scale',
      summary: 'Components and wires are only dozens of atoms across.',
      detail:
        'Real-world wires contain trillions upon trillions of atoms across millimeters. In this classroom world, a wire is just tens of atoms wide. This tiny scale lets us simulate and render every single atom, electron, and field vector in real time without sacrificing physical fidelity.',
    },
    {
      id: 'quantum-stand-ins',
      title: '5. Discrete Bond Rules as Quantum Stand-ins',
      summary: 'Simple rules for bond slots and valence electrons stand in for quantum mechanics.',
      detail:
        'In quantum electrodynamics, electrons obey the Pauli exclusion principle, orbital wavefunctions, and Fermi-Dirac statistics. In this reduced 1-active-shell 2D model, each host Silicon or Insulator atom carries 1 active-shell valence electron and 1 on-site covalent orbital slot (standing in for full 4-bond valence shells), Donors supply 1 bound plus 1 donated free electron, and Acceptors start empty to capture a neighbor electron. Empty orbital slots propagate as collective hole quasiparticles, capturing semiconductor physics without solving the many-body Schrödinger equation.',
    },
    {
      id: 'electron-pump',
      title: '6. Pad-Buffered Continuous Voltage Source',
      summary: 'The battery drives the circuit through a continuous Thevenin boundary closure and local pad carrier reservoirs.',
      detail:
        'Rather than pinning interior circuit nodes to artificial fixed voltages, the source enforces a pad-buffered continuous Thevenin boundary closure between the + and − contact pads. Local zero-jump pad carrier reservoirs supply and absorb electrons smoothly as charge crosses each terminal interface, keeping total electric charge conserved across the circuit without teleporting particles through interior wires.',
    },
  ],

  layers: {
    freeElectrons: {
      label: 'Free Electrons',
      description: 'Mobile conduction electrons drifting through the conductor lattice',
    },
    bondingElectrons: {
      label: 'Bonding Electrons',
      description: 'Valence electrons occupying on-site covalent orbital slots',
    },
    vacancies: {
      label: 'Bond Vacancies ("Holes")',
      description: 'Empty on-site covalent orbital slots whose collective propagation behaves as mobile positive hole quasiparticles',
    },
    nucleiVibration: {
      label: 'Nuclei & Heat (Lattice)',
      description: 'Positive atomic nuclei oscillating on springs, dissipating heat',
    },
    electricField: {
      label: 'Electric Field (E)',
      description: 'In-plane vector field driving charge acceleration',
    },
    magneticField: {
      label: 'Magnetic Field (Bz)',
      description: 'Out-of-plane magnetic field generated by moving electric charges',
    },
    voltageMap: {
      label: 'Voltage Map (Potential)',
      description: 'Color map representing local electrostatic potential',
    },
    energyFlow: {
      label: 'Energy Flow (Poynting S)',
      description: 'Poynting vector S = (E × B) / μ₀ showing electromagnetic energy flux through space',
    },
    surfaceCharge: {
      label: 'Surface Charge (+/-)',
      description: 'Boundary surface charge density (σ) along conductor and dielectric edges that shapes internal and fringing electric fields',
    },
    currentDensity: {
      label: 'Current Density (J)',
      description: 'Macroscopic current density streamlines (J) flowing through conductors and semiconductor channels',
    },
  },

  brushes: {
    metal: {
      label: 'Metal',
      tooltip: 'Conductor material with free conduction electrons',
    },
    insulator: {
      label: 'Insulator',
      tooltip: 'Dielectric material with tightly bound valence electrons',
    },
    contactPlus: {
      label: '+ Contact',
      tooltip: 'Positive battery terminal (pad-buffered continuous Thevenin contact and local carrier reservoir)',
    },
    contactMinus: {
      label: '- Contact',
      tooltip: 'Negative battery terminal (pad-buffered continuous Thevenin contact and local carrier reservoir)',
    },
    psu: {
      label: '⚡ PSU Electrode',
      tooltip: 'Power Supply Unit electrode with configurable DC/AC voltage waveform',
    },
    switch: {
      label: 'Switch',
      tooltip: 'Toggable conductive bridge to open or close current path',
    },
    eraser: {
      label: 'Eraser',
      tooltip: 'Erases material back to vacuum',
    },
    silicon: {
      label: 'Silicon',
      tooltip: 'Intrinsic semiconductor with reduced 1-active-shell covalent orbital slots',
    },
    donor: {
      label: 'N-Dopant',
      tooltip: 'Donor impurity adding extra conduction electrons',
    },
    acceptor: {
      label: 'P-Dopant',
      tooltip: 'Acceptor impurity creating mobile bond vacancies',
    },
  },

  controls: {
    run: 'Run',
    pause: 'Pause',
    step: 'Step',
    reset: 'Reset',
    speed: 'Simulation Speed',
    speedSlow: 'Slow (2×)',
    speedNormal: 'Normal (12×)',
    speedFast: 'Fast (36×)',
    teacherUnlock: 'Teacher Unlock',
    teacherLock: 'Student Mode',
    whyThisWorld: 'Why is this world different?',
    shareLink: 'Share Link',
    saveJson: 'Save JSON',
    loadJson: 'Load JSON',
    copied: 'Link copied to clipboard! (circuit, probe, step, and world configuration; re-seeded at t = 0, not mid-flight particle positions)',
    copyFailed: 'Failed to copy link to clipboard.',
    brushSize: 'Brush Size',
    fitCamera: 'Fit View',
    editLesson: '✏️ Edit Lesson',
    undo: '↶ Undo',
    redo: '↷ Redo',
  },

  parameters: {
    voltage: 'Source Voltage',
    gateVoltage: 'Gate Voltage',
    temperature: 'Surroundings Temp',
    switch: 'Switch State',
    switchOpen: 'Open (Disconnected)',
    switchClosed: 'Closed (Connected)',
    source: 'Battery Power',
    sourceOn: 'Power ON',
    sourceOff: 'Power OFF',
    worldSettings: 'World Settings...',
  },

  predictions: {
    title: 'Prediction Question',
    prompt: 'Make a prediction before pressing Run:',
    revealExplanation: 'Show Explanation',
    correct: 'Correct!',
    incorrect: 'Not quite.',
    yourAnswer: 'Your Prediction:',
    explanation: 'Physical Explanation:',
  },

  modals: {
    whyThisWorldTitle: 'Why Is This World Different?',
    whyThisWorldSubtitle: 'Understanding the 6 physical liberties of our simulated classroom world',
    worldSettingsTitle: 'World Settings (Physical Constants)',
    authorLessonTitle: 'Edit Lesson (Teacher Authoring)',
    authorLessonSubtitle: 'Customize lesson title, guidance, prediction prompt, and student controls',
    applyLesson: 'Apply Lesson',
    close: 'Close',
  },

  worldSettingsDescriptions: WORLD_SETTINGS_DESCRIPTIONS,

  tooltips: {
    // Top bar
    'experiment-select': {
      title: 'Experiment Selector',
      body: 'Switch between guided classroom experiments (with step-by-step missions and prediction questions) or the open Sandbox Editor.',
    },
    'btn-play': {
      title: 'Run / Pause Simulation',
      body: 'Start or pause continuous time integration of electrons, atomic nuclei, and electromagnetic fields.',
    },
    'btn-step': {
      title: 'Single Step',
      body: 'Advance the physics engine by one discrete frame while paused to inspect fast transients and wave propagation.',
    },
    'btn-reset': {
      title: 'Reset Experiment',
      body: 'Restore the current circuit, particle distribution, and electromagnetic fields to their initial starting state.',
    },
    'speed-select': {
      title: 'Simulation Speed',
      body: 'Control how many physics sub-steps run per screen frame, from Slow (0.25×) for watching field fronts to Turbo (9×) for steady-state heating.',
    },
    'btn-share': {
      title: 'Share Link',
      body: 'Encode the current circuit, probe, step, and world configuration into a shareable #e= URL copied to your clipboard (re-seeded at t = 0, not mid-flight particle positions).',
    },
    'btn-save-json': {
      title: 'Save JSON',
      body: 'Download the current circuit, probe, step, and world configuration as a portable electron-canvas-<preset>.json file (re-seeded at t = 0, not mid-flight particle positions).',
    },
    'btn-load-json': {
      title: 'Load JSON',
      body: 'Load a previously saved experiment JSON file from your device.',
    },
    'btn-why-world': {
      title: 'Why Is This World Different?',
      body: 'Read how our 2D classroom universe scales the speed of light, wire thickness, and atomic springs to make microscopic physics directly visible.',
    },
    'btn-teacher-toggle': {
      title: 'Teacher Unlock / Student Mode',
      body: 'Unlock all material brushes, visualization layers, measurement probes, and world constants in any guided lesson.',
    },
    'btn-edit-lesson': {
      title: 'Edit Lesson',
      body: 'Customize lesson title, guidance, prediction prompt, and student controls for classroom authoring.',
    },
    'btn-toggle-guidance': {
      title: 'Toggle Mission Card',
      body: 'Expand or collapse the floating experiment guidance and prediction card.',
    },

    // Material Brushes (brush:<BrushTool>)
    'brush:metal': {
      title: 'Metal Brush',
      body: 'Paint conducting metal sites containing +1 positive nuclei on springs and mobile conduction electrons that drift under electric fields.',
    },
    'brush:insulator': {
      title: 'Insulator (Dielectric) Brush',
      body: 'Paint insulating dielectric sites whose electrons are tightly bound in covalent slots. Blocks DC current while polarizing to store electric field energy.',
    },
    'brush:contactPlus': {
      title: '+ Contact Brush',
      body: 'Paint positive battery terminal sites. Uses the pad-buffered continuous Thevenin boundary closure and a local zero-jump carrier reservoir to absorb arriving electrons smoothly and maintain Source Voltage.',
    },
    'brush:contactMinus': {
      title: '− Contact Brush',
      body: 'Paint negative battery terminal sites. Uses the pad-buffered continuous Thevenin boundary closure and a local zero-jump carrier reservoir to supply electrons smoothly into the circuit.',
    },
    'brush:psu': {
      title: '⚡ PSU Electrode Brush',
      body: 'Paint Power Supply Unit electrode sites with independently configurable DC or AC voltage waveforms.',
    },
    'brush:switch': {
      title: 'Switch Brush',
      body: 'Paint toggleable switch sites. Acts as conducting metal when Switch Closed is checked, or as a vacuum barrier when open.',
    },
    'brush:eraser': {
      title: 'Eraser Brush',
      body: 'Erase material sites back to empty vacuum.',
    },
    'brush:silicon': {
      title: 'Silicon Brush',
      body: 'Paint intrinsic semiconductor sites. In this reduced 1-active-shell 2D model, each host Silicon atom carries 1 active-shell valence electron and 1 on-site covalent orbital slot (standing in for 4 covalent bonds); thermal excitation can free bonding electrons and leave mobile hole vacancies.',
    },
    'brush:donor': {
      title: 'N-Dopant (Donor) Brush',
      body: 'Paint N-type donor impurity sites. Each active dopant ion represents a pentavalent Group-V atom in the reduced 1-active-shell model (active core +2, 1 bound + 1 donated free electron per active ion). In contiguous dense regions, active dopant ions populate a 1-in-4 sublattice surrounded by host Silicon.',
    },
    'brush:acceptor': {
      title: 'P-Dopant (Acceptor) Brush',
      body: 'Paint P-type acceptor impurity sites. Each active dopant ion represents a trivalent Group-III atom in the reduced 1-active-shell model (active core 0, pre-capturing 1 valence electron from an adjacent host Silicon site into a −1 ion plus mobile hole per active ion). In contiguous dense regions, active dopant ions populate a 1-in-4 sublattice and require adjacent host Silicon.',
    },
    'brush-size-select': {
      title: 'Brush Size',
      body: 'Choose the NxN lattice block footprint (1×1 to 8×8 sites) painted or erased on the canvas.',
    },
    'btn-undo': {
      title: 'Undo (Ctrl+Z)',
      body: 'Revert the last paint stroke or canvas modification.',
    },
    'btn-redo': {
      title: 'Redo (Ctrl+Y)',
      body: 'Reapply the last undone canvas modification.',
    },
    'btn-clear-canvas': {
      title: 'Clear Canvas',
      body: 'Wipe all materials on the canvas back to vacuum (can be undone with Undo).',
    },
    'btn-fit-camera': {
      title: 'Fit View',
      body: 'Reset camera pan and zoom to center the entire lattice grid in the viewport.',
    },

    // Circuit Parameters & World Settings
    'toggle-source': {
      title: 'Battery Power Toggle',
      body: 'Turn the battery source ON or OFF. When OFF, the pad-buffered continuous Thevenin drive drops to zero and existing fields decay.',
    },
    'slider-voltage': {
      title: 'Source Voltage (V)',
      body: 'Set the target potential difference maintained between the + and − battery contact pads by the continuous Thevenin boundary closure.',
    },
    'slider-gate-voltage': {
      title: 'Gate Voltage (VG)',
      body: 'Set the electrostatic potential of the insulated Gate electrode to attract or repel mobile carriers in the field-effect transistor channel.',
    },
    'btn-flip-polarity': {
      title: 'Flip Battery Polarity (+ / −)',
      body: 'Swaps the positive (+) and negative (−) battery terminals in-place so you can immediately observe reverse bias or current reversal without resetting the oscilloscope.',
    },
    'slider-temp': {
      title: 'Surroundings Temperature (T)',
      body: 'Set the ambient heat-bath temperature coupled to the lattice. Raising T strengthens lattice thermal vibrations (breaking covalent bonds in semiconductors and raising classical thermal speed in metals), and the slider minimum tracks the dynamic Debye stability floor for the current scene.',
    },
    'toggle-switch': {
      title: 'Switch Closed Toggle',
      body: 'Close or open all Switch blocks in the circuit. Closing connects the conducting path; opening turns Switch blocks into an insulating barrier.',
    },
    'btn-open-world-settings': {
      title: 'World Settings',
      body: 'Open the physical constants dialog to adjust the slowed speed of light (c) and ambient heat exchange rate.',
    },
    'setting-c': {
      title: 'Slowed Light Speed (c)',
      body: 'Set the propagation speed of electromagnetic waves (Ex, Ey, Bz) in Maxwell FDTD updates.',
    },
    'setting-heat': {
      title: 'Heat Exchange Rate',
      body: 'Set the coupling rate of the single global carrier-and-lattice optical-phonon/Umklapp thermal bath that works alongside electron–lattice dipole scattering to equilibrate temperatures and reject Joule heat.',
    },
    'btn-apply-world-settings': {
      title: 'Apply World Settings',
      body: 'Apply the updated physical constants and rebuild the simulation engine.',
    },
    'btn-reset-world-settings': {
      title: 'Reset All Settings',
      body: 'Reset all physical constants back to standard classroom defaults.',
    },
    'btn-reset-setting': {
      title: 'Reset Setting',
      body: 'Reset this parameter back to its default value.',
    },

    // Visualization Layers (layer:<keyof LayerVisibility>)
    'layer:freeElectrons': {
      title: 'Free Electrons Layer',
      body: 'Show or hide mobile conduction electrons (cyan dots with velocity tails when drifting rapidly).',
    },
    'layer:bondingElectrons': {
      title: 'Bonding Electrons Layer',
      body: 'Show or hide valence electrons tethered to covalent bond slots (with amber dipole tethers when polarized by an electric field).',
    },
    'layer:vacancies': {
      title: 'Bond Vacancies ("Holes") Layer',
      body: 'Show or hide empty on-site covalent orbital slots (rose rings) that propagate collectively as positive hole quasiparticles in semiconductors.',
    },
    'layer:nucleiVibration': {
      title: 'Nuclei Vibration (Heat) Layer',
      body: 'Show or hide positive atomic nuclei oscillating on harmonic springs, colored by their local thermal kinetic energy.',
    },
    'layer:electricField': {
      title: 'Electric Field (E) Layer',
      body: 'Show or hide in-plane electric field arrows (E) in gaps, insulators, semiconductors, and surrounding space; conductors are culled so electrons and current-density (J) streamlines show the wire response.',
    },
    'layer:magneticField': {
      title: 'Magnetic Field (Bz) Layer',
      body: 'Show or hide the out-of-plane magnetic field (Bz) generated by electric currents and changing electric fields.',
    },
    'layer:voltageMap': {
      title: 'Voltage Map Layer',
      body: 'Show or hide a smooth color heatmap of electrostatic potential (φ) across the simulation grid.',
    },
    'layer:energyFlow': {
      title: 'Energy Flow (Poynting S) Layer',
      body: 'Show or hide Poynting vector arrows (S = (E × B) / μ₀) illustrating how electromagnetic energy flows through exterior fields from battery to load.',
    },
    'layer:surfaceCharge': {
      title: 'Surface Charge (+/-) Layer',
      body: 'Show or hide boundary surface charge rings (+ coral / - cyan) along wire walls and capacitor plates that steer internal electric fields.',
    },
    'layer:currentDensity': {
      title: 'Current Density (J) Layer',
      body: 'Show or hide macroscopic current density streamlines (J) tracing net charge flow through wires, junctions, and channels.',
    },

    // Measurement Probes
    'btn-add-voltmeter': {
      title: 'Add Voltmeter Probe',
      body: 'Place a two-terminal voltmeter (draggable + and − pins on the canvas) to measure potential difference ΔV and plot it on the oscilloscope.',
    },
    'btn-add-ammeter': {
      title: 'Add Ammeter Probe',
      body: 'Place a current-counting gate segment on the canvas to measure net electron flow (current I) crossing the wire.',
    },
    'btn-add-thermometer': {
      title: 'Add Thermometer Probe',
      body: 'Place a local temperature sampling box on the canvas to measure lattice kinetic heat in a wire region.',
    },
    'btn-clear-probes': {
      title: 'Clear Probes',
      body: 'Remove all active measurement probes from the canvas and clear the oscilloscope traces.',
    },

    // Oscilloscope, sidebars & collapsible cards
    'scope-avg-select': {
      title: 'Oscilloscope Averaging',
      body: 'Smooths rapid thermal and particle-crossing fluctuations using a trailing moving average over 1, 64, 256, 512, or 1024 steps for both the trace and digital readouts.',
    },
    'scope-timediv-select': {
      title: 'Oscilloscope Time / Division',
      body: 'Sets the horizontal time scale per grid division across the 10-division oscilloscope graticule, just like a bench oscilloscope.',
    },
    'btn-toggle-scope': {
      title: 'Show / Hide Oscilloscope',
      body: 'Collapses or expands the bottom oscilloscope strip to give more vertical space to the simulation canvas.',
    },
    'btn-toggle-left-sidebar': {
      title: 'Show / Hide Left Panel',
      body: 'Hides or restores the left Material Brushes sidebar to maximize the simulation canvas.',
    },
    'btn-toggle-right-sidebar': {
      title: 'Show / Hide Right Panel',
      body: 'Hides or restores the right Parameters, Layers, and Probes sidebar to maximize the simulation canvas.',
    },
    'collapse-card': {
      title: 'Collapse / Expand Block',
      body: 'Hides or reveals the controls inside this block while keeping its header visible.',
    },
  },
};

