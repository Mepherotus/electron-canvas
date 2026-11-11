/**
 * @module src/ui/strings.ts — Centralized English didactic copy, UI labels, layer descriptions, brush tooltips, WebGPU fallback messaging, and plain-language physics explanations.
 * @scope
 * - `UI_STRINGS` constant dictionary containing all user-facing labels, layer descriptions, brush descriptions, probe descriptions, tooltip entries (`UI_STRINGS.tooltips`), and "Under the Hood" simulation disclosures (`UI_STRINGS.liberties`).
 * - `WORLD_SETTINGS_DESCRIPTIONS` dictionary containing structured educational descriptions, effect summaries, and numerical stability bounds for all physical constants.
 * @anti-scope
 * - Must never import DOM, WebGPU, or simulation state modules (strictly a pure, zero-dependency static data dictionary).
 * - Must never perform runtime string mutation or stateful side effects.
 * @invariants
 * - THE strings module SHALL expose all user-facing UI copy and tooltip definitions as pure, immutable static constants.
 * - THE strings module SHALL document deliberate 2D PIC physical approximations (such as slowed speed of light and scaled carrier densities) transparently inside `UI_STRINGS.liberties`.
 * - WHEN a UI control defines a `data-tooltip` attribute key THE strings module SHALL provide a corresponding `{ title, body }` entry in `UI_STRINGS.tooltips`.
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
  readonly key: 'c' | 'heatExchangeRate' | 'fermiPressure' | 'dx' | 'dt' | 'coreRepulsion' | 'relaxCoupling';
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
    defaultVal: 10,
    unit: 'cells/s',
  },
  heatExchangeRate: {
    id: 'setting-heat',
    key: 'heatExchangeRate',
    name: 'Heat Exchange Rate',
    symbol: 'γ',
    description:
      'Coupling coefficient of the Langevin thermostat transferring kinetic energy between the electron gas and the substrate lattice thermal reservoir.',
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
    defaultVal: 0.01,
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
    unit: 'nm',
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
    unit: 'fs',
  },
  coreRepulsion: {
    id: 'setting-repulsion',
    key: 'coreRepulsion',
    name: 'Nuclear Core Repulsion',
    symbol: 'k_core',
    description:
      'Short-range soft-core repulsive barrier preventing conduction electrons from falling directly into fixed atomic nuclei and donor ions.',
    effect: {
      increase:
        'Stiffens the repulsive core; widens electron scattering angles off lattice nuclei and increases macroscopic electrical resistivity.',
      decrease:
        'Softens the nuclear core; electrons penetrate closer to lattice ions, decreasing scattering cross-section and lowering resistivity.',
    },
    stability: {
      formula: 'k_core · Δt² / (m_e · r_core) < 1.0',
      boundary: 'Collision impulse integration threshold for the Boris pusher.',
      safeRange: '0.5 – 6.0',
      violationSymptoms:
        'Excessive pinball scattering, spurious carrier acceleration, and breakdown of symplectic energy conservation.',
    },
    defaultVal: 2.0,
  },
  relaxCoupling: {
    id: 'setting-coupling',
    key: 'relaxCoupling',
    name: 'Poisson Longitudinal Coupling',
    symbol: 'α',
    description:
      'Coupling fraction injecting incremental electrostatic potential gradients into the Yee electric field while strictly preserving curl-induced Faraday induction.',
    effect: {
      increase:
        'Accelerates electrostatic space-charge neutrality relaxation; if α > 0.05, damps and destroys rotational Faraday induction fields.',
      decrease:
        'Maximizes fidelity of electromagnetic wave propagation and inductive back-EMF; slower electrostatic charge convergence.',
    },
    stability: {
      formula: 'α ≤ 0.05 (curl-preserving: E = (1 - α)(E + ∇φ_prev) - ∇φ)',
      boundary: 'Faraday curl preservation boundary (α ≤ 0.05).',
      safeRange: '0.01 – 0.05',
      violationSymptoms:
        'Erasure of rotational Faraday induction (∇ × E = -∂B/∂t), loss of inductive back-EMF, and artificial electromagnetic damping.',
    },
    defaultVal: 0.02,
  },
});

export const UI_STRINGS: UIStrings = {
  appName: 'Electron Canvas',
  tagline: 'Interactive atomic Particle-in-Cell semiconductor & circuit simulator',

  webgpuUnavailable:
    'WebGPU is not available in your browser. Electron Canvas requires WebGPU to simulate and render physical atomic grids in real time. Please use a modern browser such as Google Chrome (113+), Microsoft Edge (113+), Apple Safari (18+), or Mozilla Firefox (with WebGPU enabled).',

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
        'Instead of flying apart or wandering through the material, positive atomic nuclei are tethered to equilibrium positions by harmonic springs. They oscillate in response to collisions and temperature, transferring kinetic energy to and from drifting electrons. This provides a natural microscopic origin for electrical resistance and Joule heating without needing arbitrary collision probabilities.',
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
        'In quantum electrodynamics, electrons obey the Pauli exclusion principle, orbital wavefunctions, and Fermi-Dirac statistics. We model these phenomena using discrete bond slots between lattice nuclei: electrons can occupy bond slots, jump between adjacent vacant spots (holes), or be thermally knocked free by lattice vibrations. This captures semiconductor physics without solving the many-body Schrödinger equation.',
    },
    {
      id: 'electron-pump',
      title: '6. Voltage Source as an Electron Pump',
      summary: 'The battery acts as an electron intake and pump rather than infinite fixed-voltage plates.',
      detail:
        'Rather than holding boundary grids at artificial fixed voltages, the battery is modeled as a pair of physical contacts (+ and −). It absorbs electrons arriving at the positive contact and re-injects them at the negative contact to maintain the set potential difference. Total electric charge is strictly conserved and visibly circulates through the entire circuit, representing the electrochemical work of a real battery.',
    },
  ],

  layers: {
    freeElectrons: {
      label: 'Free Electrons',
      description: 'Mobile conduction electrons drifting through the conductor lattice',
    },
    bondingElectrons: {
      label: 'Bonding Electrons',
      description: 'Valence electrons occupying covalent bond slots between nuclei',
    },
    vacancies: {
      label: 'Bond Vacancies ("Holes")',
      description: 'Empty bond slots that behave as mobile positive charge carriers',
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
      tooltip: 'Positive battery terminal (electron intake pump)',
    },
    contactMinus: {
      label: '- Contact',
      tooltip: 'Negative battery terminal (electron injector)',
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
      tooltip: 'Semiconductor with covalent bond slots (Stage 2 preview)',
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
    copied: 'Link copied to clipboard!',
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
      body: 'Encode the current circuit layout, parameters, and probes into a shareable URL copied to your clipboard.',
    },
    'btn-save-json': {
      title: 'Save JSON',
      body: 'Download the current circuit scene, parameters, and probe setup as a portable JSON file.',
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
      body: 'Paint positive battery terminal sites. Absorbs arriving conduction electrons and pumps them to the − Contact to maintain Source Voltage.',
    },
    'brush:contactMinus': {
      title: '− Contact Brush',
      body: 'Paint negative battery terminal sites. Injects electrons pumped from the + Contact back into the circuit.',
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
      body: 'Paint intrinsic semiconductor sites with 4 covalent bond slots per atom. Heat can free bonding electrons, leaving mobile holes.',
    },
    'brush:donor': {
      title: 'N-Dopant (Donor) Brush',
      body: 'Paint pentavalent donor impurity sites (+5 core charge) that contribute an extra mobile conduction electron beyond the 4 covalent bonds.',
    },
    'brush:acceptor': {
      title: 'P-Dopant (Acceptor) Brush',
      body: 'Paint trivalent acceptor impurity sites (+3 core charge) that leave an empty bond vacancy (hole) ready to carry positive current.',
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
      body: 'Turn the battery electron pump ON or OFF. When OFF, no new electrons are pumped between + and − contacts and existing fields decay.',
    },
    'slider-voltage': {
      title: 'Source Voltage (V)',
      body: 'Set the target electrostatic potential difference maintained between the + and − battery contacts by the electron pump.',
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
      body: 'Set the ambient heat-bath temperature coupled to the lattice. Higher temperature increases nucleus vibrations, electron scattering, and electrical resistance.',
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
      body: 'Set how strongly the Langevin thermostat couples vibrating lattice nuclei to the surroundings temperature.',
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
      body: 'Show or hide empty covalent bond slots (rose rings) that act as mobile positive charge carriers in semiconductors.',
    },
    'layer:nucleiVibration': {
      title: 'Nuclei Vibration (Heat) Layer',
      body: 'Show or hide positive atomic nuclei oscillating on harmonic springs, colored by their local thermal kinetic energy.',
    },
    'layer:electricField': {
      title: 'Electric Field (E) Layer',
      body: 'Show or hide in-plane electric field arrows (E) that exert electrostatic forces on charges and propagate along wires.',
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
      body: 'Show or hide Poynting vector arrows (S = E × B) illustrating how electromagnetic energy flows through space from battery to load.',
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
      body: 'Smooths rapid thermal and particle-crossing fluctuations using a trailing moving average over 1, 4, 16, or 64 samples for both the trace and digital readouts.',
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

