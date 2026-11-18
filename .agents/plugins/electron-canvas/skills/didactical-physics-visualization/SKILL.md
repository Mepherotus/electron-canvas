---
name: didactical-physics-visualization
description: Educational design patterns and UI/UX conventions for interactive physical simulations, dual macroscopic/microscopic views, and responsive mobile touch interactions.
---

# Didactical Physics Visualization Guide

Use this skill when designing the user interface, visual aesthetics, educational analogies, authoring tools, and interactive controls for the physics simulation.

## 1. The Dual-View Educational Paradigm

Students grasp semiconductor and component physics fastest when microscopic phenomena are directly synchronized with macroscopic instrumentation:

```
+-------------------------------------------------------------+
| TOP: Microscopic View (WebGPU Particle & Field Canvas)      |
|  - Free electrons, bonding electrons and vacancies          |
|  - Fixed background dopants (subtle + / - lattice dots)     |
|  - Dynamic electrostatic potential contour / heatmap        |
|  - E-field arrows with sub-linear adaptive voltage scaling  |
+-------------------------------------------------------------+
| BOTTOM: Macroscopic Circuit View (HUD & Oscilloscope)       |
|  - Interactive voltmeter, ammeter, and thermometer probes   |
|  - Real-time oscilloscope traces: V(t), I(t), T(t)          |
|  - Guided prediction challenges & lesson guidance banners   |
+-------------------------------------------------------------+
```

## 2. Visual Encoding Standards & Adaptive Gain

| Physical Entity | Visual Representation | Color Scheme |
| :--- | :--- | :--- |
| **Electron ($e^-$)** | Small glowing circular sprite with velocity tail | Cyan / Bright Blue (`#00E5FF`) |
| **Vacancy (empty bond slot)** | Outlined empty slot ring, never a particle | Subtle outlined ring / dashed border |
| **Donor Core ($+5$)** | Fixed nucleus with core charge 5 | Soft Light Blue (`#7CD4FD`) |
| **Acceptor Core ($+3$)** | Fixed nucleus with core charge 3 | Soft Light Red (`#FD7C8F`) |
| **Potential ($\phi$)** | Smooth gradient colormap or equipotential contours | Viridis / Cool-Warm |
| **Electric Field ($\mathbf{E}$)** | Vector arrow field with sub-linear adaptive gain | Directional arrows (`#FFD600`) |
| **Magnetic Flux ($B_z$)** | Out-of-plane scalar field overlay inside coils/wires | Diverging Blue–Red heatmap |

### Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain
- **Source Voltage Range**: Both `#slider-voltage` and `#slider-popover-dc` support a **`[-20 V, +20 V]`** range (`setSourceVoltage` clamps to `[-20, 20]`, sanitizes `NaN` to `0`, and normalizes `-0` to `0`).
- **Adaptive E-Field Arrow Scaling (`src/webgpu/renderer.ts`)**: To ensure electric field arrows remain clearly visible at low bias ($1\text{ V}$) without saturating or blowing out the viewport at high bias ($20\text{ V}$) or during inductive voltage spikes, scale the arrow gain sub-linearly with the reference source voltage:
  $$v_{\text{ref}} = \max\bigl(1.0, |V_{\text{source}}|\bigr), \quad \text{adaptiveGain} = \frac{\text{baseGain}}{v_{\text{ref}}^{0.35}}$$

## 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`)
Provide guided preset scenarios (`src/ui/experiments.ts`) that let users explore core physical principles:
1. **Resistor & Lattice Heating (`f1-wide-vs-narrow`, `f6-metal-temperature`)**:
   - Sliders: Adjust lattice temperature (increases nuclear vibration and scattering) and applied voltage ($\pm 20\text{ V}$).
   - Output: Visual verification of Ohm's law ($R \propto L/A$) and positive temperature coefficient of resistance in metals.
2. **Capacitor Charging & Polarization (`f4-capacitor`)**:
   - Observe surface charge buildup on plates, dielectric bound-electron polarization inside the `Insulator` gap, and displacement current transients.
3. **Inductor Magnetic Storage & Inductive Kick (`f5-inductor`)**:
   - 1-turn, 8-site-wide, $45^\circ$-chamfered C-loop around a 258-site hollow `Vacuum` core at $8.0\text{ V}$ ($c = 5$), with both `ContactMinus`/`ContactPlus` pads outside the core and `I_coil` ammeter plus `V_switch` voltmeter across the `6.0`-site switch span.
   - Allow steady current and magnetic flux $B_z$ to build in the hollow core, then click `#btn-switch` (`SimulationSession.setSwitchOpen(true)`) to open the circuit and observe the transient Faraday flyback: the collapsing core flux reverses the coil polarity and drives `V_switch` above the $8.0\text{ V}$ supply, which the `L05` Tier 2 contract asserts (`maxOpenVSwitch > 8.0 V`, `minSignedVCoil < -0.50 V`) alongside the closed-state `steadyClosedVSwitch < 1.20 V` span.
4. **PN Junction & Diode Rectification (`f7b-extrinsic-doping`, `f8-pn-diode`)**:
   - Compare N-type majority electron drift against P-type valence vacancy hopping.
   - Sweep forward and reverse bias across `[-20 V, +20 V]` or apply AC sine excitation to observe depletion-layer modulation and half-wave rectification.
5. **N-Channel MOSFET Gate Modulation (`f9-mosfet-transistor`)**:
   - Adjust the independent Gate Voltage slider ($V_G$) on the capacitive insulated Gate electrode (`isInsulatedGate: true`).
   - Watch the transverse oxide electric field attract an electron inversion channel across the P-body between N+ Source and Drain while Gate current remains identically zero ($I_G = 0$).

## 4. Free-Design Authoring Ergonomics & Teacher Mode
When designing or extending free-hand circuit and device painting (`src/ui/painter.ts`, `src/ui/app.ts`):
- **Sparse Dopant Brush (`dopantStride: 1 | 2 | 3`)**: Painting `donor` or `acceptor` with `dopantStride > 1` (default `2` in UI via `#select-dopant-stride`) places dopant atoms only at `(i % stride === 0 && j % stride === 0)` and automatically backfills intermediate `Vacuum` cells with host `Silicon`, enabling one-stroke authoring of functional PN junctions and transistors. Calling `paintStroke` without `options` defaults to `dopantStride = 1` for backward compatibility.
- **Auto-Insulated Wire Routing (`autoInsulate: boolean`)**: When `#chk-auto-insulate` is enabled while painting with the `metal` brush, adjacent orthogonal `Vacuum` cells are automatically wrapped with `Insulator` without overwriting existing `Metal`, `ContactPlus`, or `ContactMinus` cells.
- **Box Paint Mode (`paintBox` in `src/ui/painter.ts`, `paintMode: 'pen' | 'box'`)**: Dragging in `'box'` mode renders a live dashed bounding-box preview with a site-dimension pill badge on `#overlay-canvas` (`src/ui/overlay.ts`) while suppressing the single-cell hover ring. On release, `paintBox` fills the interior rectangle (respecting `dopantStride`) and, if `autoInsulate` is active on `metal`, wraps only the 1-cell outer `Vacuum` perimeter ring with `Insulator`.
- **World Settings Parameter Laboratory (`#dialog-world-settings`)**: Exposes `c`, `heatExchangeRate`, `fermiPressure`, `dx`, `dt`, `coreRepulsion`, and `relaxCoupling` (card hidden since `PARITY-1`; `couplePhiToE` retired on GPU in `PHYS-1B1`, field retirement owned by `PHYS-3`) as educational cards backed by `WORLD_SETTINGS_DESCRIPTIONS` in `src/ui/strings.ts` (which must remain a pure, zero-dependency static dictionary with zero runtime imports from `src/sim/`). `BrowserApp.updateWorldSettingsLiveStatus` evaluates `checkStability` on `'input'` events to display live dimensionless ratios (`#metric-courant`, `#metric-debye`, `#metric-plasma`, `#metric-cfl`).
- **Teacher Lesson Authoring (`#dialog-author-lesson`)**: Unlocked via `#btn-teacher-unlock`, allowing educators to author custom titles, markdown guidance, 3-option prediction prompts, and student UI visibility profiles (`uiProfile`), exported losslessly via `#e=` Base64Url hashes or `.json` files (`src/ui/share.ts`).
- **Standalone Lesson JSON Corpus (`lessons/*.json` & `src/ui/lessonExport.ts`)**: Every curriculum preset in `STAGE1_EXPERIMENTS` (count: see `lessons/index.json`) is exported to `lessons/` with `lessons/index.json` via `npm run export:lessons`. `SerializedExperimentState` preserves `subtitle`, `worldOverrides`, and `defaultGateVoltage` for lossless round-trip engine reconstruction.

## 5. Mobile Ergonomics
- Maintain a minimum touch target size of **48 × 48 px** for all interactive controls, probe handles, and sliders.
- Support single-touch drag for voltmeter/ammeter probe placement and pinch-to-zoom for junction inspection.
- Clamp canvas render resolution to $\le 2.0\times$ viewport scaling on mobile devices (`Math.min(window.devicePixelRatio || 1, 2.0)`) to prevent GPU fill-rate throttling.
