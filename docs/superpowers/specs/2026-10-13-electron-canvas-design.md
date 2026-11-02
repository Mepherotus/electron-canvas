# Electron Canvas — Design

*Date: 2026-10-13 · Status: original design brief (historical)*

> This is the founding design brief. Intent, users and goals (§1–§3) still hold. Implementation details have since been decided in `docs/adr/` and `docs/architecture.md`, and current work is planned in `docs/IMPLEMENTATION-LADDER.md`; where they differ from this brief, they win.

## 1. Intent and the why

Electron Canvas is an open-source, browser-based teaching aid that shows absolute beginners **what is physically happening** inside basic electronic components: voltage, current, resistors, capacitors, inductors, and later diodes, transistors and semiconductors in general.

The teacher found existing simulation tools too costly to use in class: setup, a stiff learning curve for first-lesson students, and device friction. This tool is meant to cost nothing to start (open a link) and to make sense without a manual.

Its deeper purpose is to give students a **mental framework** they can carry forward. They should see the mechanism behind each component, not a formula standing in for it. Every visible behaviour must **emerge** from particles and fields obeying simple, explainable rules. Nothing is scripted, and no component "knows" what it is.

**Measures of success** (qualitative, as stated by the teacher): didactic value, engagement, how much it stimulates curiosity, and how far it serves as a lasting mental framework.

## 2. Users and usage

- **Students:** absolute beginners. The tool is usable with no maths; equations, if shown at all, are an optional layer.
- **Teacher:** builds ready-made experiments in the same editor students use and shares them by link.
- **In class:** the teacher leads with the tool projected. It must read well from the back of the room, with high contrast, adequately sized particles and the ability to zoom into a region.
- **At home:** students experiment alone, often on phones. Each ready-made experiment carries its own guidance (see §5.4) because nobody is there to explain.
- **Core learning loop:** edit while paused → predict → Run → compare. Being wrong should be interesting, not punished.

## 3. Goals, non-goals, anti-goals

### Goals
1. Simulate resistance, capacitance and inductance as emergent behaviour of particles and fields.
2. Make the **field at least as visible as the particles**. Students must see that the field, not the electrons, carries force and energy.
3. Show lattice vibration (phonons) and heat as a direct, watchable consequence of current flow.
4. Provide a grid-paint editor for teachers (authoring) and students (modifying and creating).
5. Run on laptops (including when projected) and phones, shared by link, with no install and no account.
6. Build the physical machinery the semiconductor stage needs **from the start**, so semiconductors are an extension, not a rewrite.

### Non-goals
- Quantitative prediction of real-world device values. The world is an analogy (§4.2), not a model of our universe.
- Accounts, logins, grading, classroom management, analytics, or any storage of user data on a server.
- A circuit-symbol (schematic) editor as the primary way to build circuits.
- Semiconductor devices in the first version (they are stage 2; see §7).

### Anti-goals (a failure even if it technically works)
- **Reinforcing "electrons carry the force/energy".** For example, electrons visibly shoving each other down a wire like marbles while the field stays invisible or secondary.
- **Hidden shortcuts that are "practically equivalent".** Holes as their own particle type, a Drude collision-rate knob producing resistance, a lumped `V = L·dI/dt` term producing inductance, or Ohm's law computed rather than emerging.
- **Scripted animations** that look like simulation.
- **A stiff learning curve or setup overhead**: installs, manuals, accounts, or a first screen full of controls.

## 4. The simulated world

### 4.1 What exists in the world (decided)
- **Nuclei** sit at fixed lattice sites on a grid, each held to its site by a spring so it can vibrate. Collective vibration is how phonons and heat appear.
- **Every electron is an explicit particle.** There are two populations, distinguished by state, not by species:
  - **Bonding electrons** occupy *bond spots* between neighbouring nuclei.
  - **Free electrons** move through the material.
- **Bond rules** (the stand-in for quantum effects): a bond spot holds at most two electrons, and freeing an electron from a bond costs a material-specific energy. A bonding electron can hop into an adjacent empty bond spot.
- **A "hole" is never a particle.** It is an empty bond spot. Its apparent motion with the field emerges from neighbouring bonding electrons hopping into it.
- **Dopant atoms** are nuclei with one electron too many or too few relative to the host lattice. They exist in the engine from the start, even if not exposed until stage 2.
- **Materials differ only in their settings** of these same parts (lattice, spring stiffness, bond capacity, freeing energy, nuclear charge, dopant content):
  - **Metal:** freeing energy ≈ 0, so electrons are abundantly free.
  - **Insulator / dielectric:** high freeing energy. Bonding electrons shift within their bonds under a field, and this *is* the polarization in a capacitor.
  - **Silicon:** intermediate freeing energy, so temperature frees some electrons.
- **Fields:** full electromagnetism with both electric and magnetic fields evolving (Maxwell's equations), driven by moving charges. In 2D this means in-plane electric field and out-of-plane magnetic field. This replaces the electrostatic-only approach in the current project rules (§8).
- **Resistance** must arise from electrons interacting with the (vibrating) nuclei through local forces or collisions that exchange energy and momentum. Energy lost by electrons appears as lattice vibration (heat). There is no free "collision rate" parameter.
- **Inductance** must arise from the coil's own magnetic field opposing changes in current. In 2D a coil is an in-plane loop or spiral; its out-of-plane magnetic field is what pushes back.

### 4.2 Allowed liberties (decided; each must be explainable to a beginner)
- A **2D world**. Consequences such as fields weakening with distance differently than in 3D are part of the explanation, not hidden.
- A **slowed-down speed of light**, so the field visibly spreads at a watchable speed while staying clearly faster than any electron. *My call:* electron speeds stay at most ~1/10 of the simulated light speed so particles never outrun the field.
- **Nuclei pinned to a grid** (on springs).
- **Scale:** a "wire" is only tens of atoms wide.
- **Simple rules standing in for quantum effects:** the bond rules above.
- **Voltage source as an electron pump.** *My call:* a pair of painted contacts (+ and −) maintains the set voltage by taking electrons that arrive at the + contact and re-injecting them at the − contact. Charge is conserved and visibly circulates. The pump is presented as a stand-in for a battery's chemistry.

Each liberty should have a one-paragraph plain-language explanation available in the app (*my call* on placement; see §5.5).

### 4.2a World settings: when an effect won't emerge (decided by the teacher)
The constants of this world are **adjustable parameters**, each with a plain explanation of what it means. Examples: the slowed light speed, magnetism strength relative to electricity, electron mass, lattice spacing, spring stiffness. If a required payoff (§4.3) doesn't emerge at a usable size and speed, the first remedy is tuning these settings, not adding hidden shortcuts. The teacher sees this as having **didactic value in itself**: "what if magnetism were stronger in this world?" is a legitimate experiment.
- World settings are authoring-level parameters. Like all controls, their visibility to students is set per experiment (§5.4).
- *My call:* if tuning alone can't make an effect emerge, the builder may propose a **new stand-in rule** of the same kind as the bond rules (e.g. "a perfectly ordered lattice doesn't deflect electrons; only displaced nuclei do"). It needs a plain-language explanation, is added to the liberties list, and is **adopted only with the teacher's approval**. A rejected rule means that experiment is postponed, never faked.
- *My call:* the build starts with a **feasibility test per payoff** (§7) so these decisions happen early.

### 4.3 Payoffs that must emerge, not be scripted
- **Wide vs narrow wire:** same voltage, more current through the wider wire.
- **Field before flow:** on Run, the field front spreads along the circuit faster than electrons drift. Electrons everywhere begin drifting almost at once while each one barely moves.
- **Energy through the field:** an optional layer shows energy flowing through the field into the parts that heat up.
- **Capacitor:** charge builds up on the plates, the dielectric's bonding electrons shift, current falls off as it charges, and a dielectric increases stored charge.
- **Inductor:** current through a coil rises gradually, and opening the circuit produces a push-back.
- **Temperature:** heating a metal raises its resistance; heating silicon frees bonding electrons so it conducts *better*. Both come from the same rules.

*My call on timing:* at the fastest speed setting, each payoff should become clearly visible within about **30 seconds of real time** on the primary target (an integrated-graphics laptop, §5.7), so it fits while a teacher is talking.

### 4.4 Numerical constraints (from project rules, still binding)
The simulation stays inside its stability limits: the existing project rules for particle and grid time-step conditions, Debye-length resolution and plasma-frequency resolution, **plus** the light-speed condition that comes with evolving electromagnetic fields. The builder picks grid size, time step and units within these limits.

## 5. The application

### 5.1 Canvas and editor (decided)
- The canvas **is** the atomic grid. Circuits are made by **painting materials** with brushes, like a paint program.
- Brushes (first version): **metal, insulator/dielectric, + contact, − contact, switch, eraser.** **Silicon, donor dopant and acceptor dopant** exist in the engine and are added to the palette in stage 2.
- **Pause to edit (decided by the teacher):** painting pauses the simulation; pressing Run resumes. This supports the predict-then-run loop.
- *My call:* **switches and the source's on/off are the exception.** Tapping a painted switch, or the source's on/off, during Run toggles it without pausing. It's an action inside the experiment, not an edit. Physically, a switch is a small patch that flips between metal and insulator. This is what lets students open a coil's circuit while current flows, or discharge a capacitor.
- **Time controls:** Run, Pause, Reset, speed and slow motion. *My call:* single-step as well.

### 5.2 Parameters (decided set; builder may refine names)
- Source voltage.
- Temperature (how hard the lattice shakes). *My call:* the slider sets the temperature of the **surroundings**. Materials start at that temperature and slowly exchange heat with the surroundings. A wire heated by current visibly rises above the slider's temperature and cools back toward it when current stops. "Heat a metal → resistance rises" can therefore be shown both with the slider and with the current itself.
- Per-material settings such as the energy needed to free a bonding electron (authoring-level; visibility controlled per experiment).

### 5.3 Layers (decided)
Separately toggleable views, so students switch on one idea at a time:
free electrons · bonding electrons · nuclei vibration · electric field · magnetic field · voltage as a colour map · energy flow.

### 5.4 Experiments and progressive disclosure (decided)
A ready-made experiment is a painted scene plus:
- **Which brushes, parameters, layers and probes students see.** A first-lesson experiment may show only Run, a voltage slider and the free-electron layer. Later experiments reveal more, up to the full editor. The physics underneath is always complete; only the *controls* are progressively revealed.
- **A few lines of teacher-written guidance:** what to try.
- **A prediction question** to answer before pressing Run. *My call:* multiple choice written by the teacher. The student's pick is shown again next to the result after Run, with an optional teacher-written explanation. Nothing is scored or stored beyond the browser.

Students can modify any experiment and create their own.

### 5.5 Probes and explanations
- **Probes (decided):** drag a voltmeter or current counter onto the canvas to measure without leaving the atomic view.
- *My call:* probes can show a running time plot (e.g. current while a capacitor charges), since capacitor and inductor behaviour is about change over time.
- *My call:* a small "why is this world different?" panel lists the liberties of §4.2 in plain language.

### 5.6 Sharing and storage (decided: no accounts, no server data)
- *My call:* the whole experiment is encoded (compressed) **into the link itself**, so sharing needs no server. Experiments can also be saved to and opened from files.
- Local state and presets persist in browser storage (`localStorage` / `IndexedDB`), per project rules.

### 5.7 Devices and presentation
- Laptops (including projected) and phones. On phones, brushes, parameters, layers and probes open as bottom sheets. Touch targets are ≥ 48 × 48 px, with one-finger painting and probe dragging and pinch-to-zoom.
- Projection readability: high contrast, adequately sized particles, zoom into a region.
- *My call:* **one link behaves the same on every device.** There is no reduced-physics mode for phones. Slower devices may run in slower motion, but never different physics.
- **Target hardware (decided by the teacher):** most students will have a **laptop**, so the primary target is an ordinary laptop with built-in (integrated) graphics, including a school laptop driving a projector. **Phones are highly desirable** for sharing lessons with a broader audience. *My call:* stage-1 experiments must run on a mid-range phone with WebGPU, possibly in slower motion. Scene size is capped so this holds. The 30-second timing target (§4.3) applies to the laptop target.

## 6. How it gets made

| Choice | Status |
|---|---|
| Browser app, WebGPU for simulation and rendering | My call, agreed by teacher |
| TypeScript | My call |
| Static hosting (e.g. GitHub Pages), relative paths only | My call, agreed |
| Experiments encoded in links, plus file save/load | My call |
| Open source, free | Decided by teacher |
| License | *My call:* MIT (teacher may change) |
| UI language | *My call:* English, with all user-facing text kept in one place so it can be translated |
| Devices without WebGPU | *My call:* a clear, friendly message naming supported browsers |

Existing project rules for WebGPU/WGSL engineering, mobile limits and touch UX remain in force (`.agents/plugins/electron-canvas/rules/AGENTS.md`), except where §8 supersedes them.

## 7. Stages

1. **Stage 1: passive components (this design's first deliverable).** The full engine of §4.1, including bond spots, bond rules and dopant support. Editor, layers, probes, progressive disclosure, world settings and sharing.
   - **Ordering (decided by the teacher: no deadline):** work is ordered by **physics risk**, not by a usable first slice. It starts with the feasibility test per payoff (§4.2a), riskiest first (likely temperature dependence of resistance and the inductor). Results are reported to the teacher along with any proposed new stand-in rules.
   - **Experiments (decided by the teacher):** the teacher writes the stage-1 experiments (guidance text and prediction questions) as a way of beta-testing the editor. *My call:* the builder ships the **painted scenes** for each payoff as starting points, with minimal placeholder text. They also double as the builder's own tests that each payoff emerges. Payoffs covered: voltage source and current, resistance (wide vs narrow wire, temperature), field before flow, energy through the field, capacitor with and without dielectric, inductor.
2. **Stage 2: semiconductors.** Expose silicon and dopant brushes. Experiments: intrinsic silicon and temperature, n- and p-type material, PN junction forming its depletion region in dynamic equilibrium, diode in forward and reverse bias.
3. **Stage 3: transistors.** Types to be decided at that time.

## 8. Changes to existing project guidance

The repository's rules and skills (`.agents/plugins/electron-canvas/`) were written as a starting point and conflict with this design in places. This design supersedes them, and updating them is part of stage 1:
- **Electrostatic-only fields** (Poisson solve, `B = 0`) → full electromagnetic fields with slowed light (§4.1). The electrostatic method may remain only where it is not hiding physics, e.g. initial conditions, if the builder needs it.
- **Inductor via lumped circuit equations** → emergent from the coil's own magnetic field.
- **Holes as a particle species** (struct comments, magenta "hole" sprites, `n, p` probe readouts) → no hole particles; empty bond spots only.
- **Drude / Monte-Carlo scattering with a collision rate** → electron–nucleus interaction with energy going into lattice vibration.
- **Fixed-voltage boundary electrodes** as the circuit drive → electron-pump contacts (§4.2).

## 9. Left to the builder
- Numerical methods: field solver, particle pusher, electron–nucleus interaction model, how bond spots and hopping are represented, grid resolution, time step and unit system. All within §4.1, §4.2 and §4.4.
- Exact visual styling, colours, iconography and layout details, consistent with the reviewed wireframe (laptop: brushes left, parameters/layers/probes right; phone: canvas plus bottom tab bar).
- Link encoding format and compression.
- Performance tuning to keep laptops and mid-range phones smooth.
- Internal architecture and file structure.
