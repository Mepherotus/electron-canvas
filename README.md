# Electron Canvas

[![CI](https://github.com/Mepherotus/electron-canvas/actions/workflows/ci.yml/badge.svg)](https://github.com/Mepherotus/electron-canvas/actions/workflows/ci.yml)
[![Live Demo](https://img.shields.io/badge/Live%20Demo-electron--canvas-0969da)](https://mepherotus.github.io/electron-canvas/)
[![Buy Me a Coffee](https://img.shields.io/badge/Buy%20Me%20a%20Coffee-support-FFDD00?logo=buy-me-a-coffee&logoColor=black)](https://buymeacoffee.com/mepherotus)
[![Patreon](https://img.shields.io/badge/Patreon-support-F96854?logo=patreon&logoColor=white)](https://www.patreon.com/c/PrzemyslawDrewnowski)

> An interactive real-time 2D Particle-in-Cell (PIC) semiconductor and electrodynamics laboratory that runs on WebGPU.

Electron Canvas lets students, educators, and engineers explore circuit theory and solid-state device physics from first principles. Unlike lumped SPICE circuit simulators that assume equations like $V = IR$ or $I = C \frac{dV}{dt}$, Electron Canvas simulates electrons moving through continuous electromagnetic fields and crystalline semiconductor lattices. Resistance, inductance, capacitance, PN junction depletion zones, and transistor action are meant to emerge from discrete physical laws rather than be scripted.

---

## Key Features

- **Emergent Solid-State Physics**:
  - **No Autonomous Hole Particles**: Holes are modeled strictly as empty covalent bond slots in a silicon lattice ([ADR-0005](docs/adr/0005-non-particle-holes-as-bond-vacancies.md)).
  - **Emergent Electrical Resistance**: Conduction electrons delocalize across grid-matched nuclear pseudopotentials and scatter off vibrating lattice nuclei coupled to an Ornstein-Uhlenbeck thermostat; there are no Drude collision-rate knobs ([ADR-0009](docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md), [ADR-0010](docs/adr/0010-inelastic-wall-restitution-and-optical-phonon-drag.md)).
  - **Emergent Self-Field Inductance**: Inductive back-EMF emerges from Yee-grid Maxwell-Ampère and Faraday evolution of the coil's own magnetic flux ($\partial B_z / \partial t$) ([ADR-0001](docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md)).
- **WebGPU Compute & Zero-Readback Rendering**:
  - Compute shaders handle Boris particle pushing, Esirkepov current deposition, Yee Maxwell field integration with pad-buffered continuous Thevenin boundary closure, local reservoir carrier swaps (`PadReservoirStage`), read-only diagnostic 4-color Mehrstellen potential relaxation, and covalent bonding ([ADR-0006](docs/adr/0006-full-domain-potential-relaxation-and-non-stalling-psu.md), [ADR-0019](docs/adr/0019-isotropic-grid-operators-and-neutral-init.md)).
  - Particle and field storage buffers bind directly into the render passes; there are no GPU-to-CPU readbacks for drawing.
  - Voltmeter, ammeter, and thermometer readings are reduced in VRAM and read back asynchronously through a double-buffered staging ring ([ADR-0017](docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md)).
- **Single WebGPU Engine**:
  - WebGPU is the only time-stepping engine ([ADR-0021](docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md)). `src/sim/` holds the shared TypeScript schema and setup code (it never advances simulated time). There is no browser fallback: without WebGPU the app shows a "WebGPU required" notice.
- **Interactive Didactic Instruments**:
  - Voltmeter, ammeter with Gaussian spatial band averaging ([ADR-0013](docs/adr/0013-gaussian-spatial-band-averaging-for-ammeters.md)), thermometer, dual-axis oscilloscope, and a live 1D band/potential profile.
  - Grid-paint brushes (conductors, insulators, intrinsic silicon, N/P dopants, contacts, switches) with stroke interpolation, box and stamp modes.
  - Multi-step lesson storyboards with prediction questions, and a teacher authoring mode.
  - Stationary hover tooltips that explain the physics without covering the canvas ([ADR-0015](docs/adr/0015-stationary-hover-tooltips-for-didactic-clarity.md)).
- **Classroom LAN Serving & Offline Sharing**:
  - A built-in HTTP server (`npm run serve:lan`) writes runtime metadata to `.server-info.json` so tablets and phones on the classroom Wi-Fi can connect ([ADR-0016](docs/adr/0016-lan-serving-protocol-and-runtime-state-cli.md)).
  - Experiments serialize into `#e=` URL hash fragments (RLE + Base64Url) and JSON files for offline sharing (`src/ui/share.ts`).

---

## Try It in Your Browser

- **Stable release:** [https://mepherotus.github.io/electron-canvas/](https://mepherotus.github.io/electron-canvas/) — the latest tagged release.
- **Development preview:** [https://mepherotus.github.io/electron-canvas/preview/](https://mepherotus.github.io/electron-canvas/preview/) — the latest `main` build with isolated browser storage (so preview experiments never overwrite your saved canvases).

**Browser compatibility (late 2026):** Electron Canvas needs WebGPU on a desktop or laptop GPU, served over HTTPS or `localhost`. Use Chrome / Edge 113+, Safari 26+, or Firefox with WebGPU enabled. A phone/tablet layout is scheduled for v2.1, so use a desktop or laptop browser for now.

---

## Quickstart

### Prerequisites
- **Node.js**: v20 or higher.
- **Web Browser**: a WebGPU-capable desktop/laptop browser over HTTPS or `localhost`: Chrome / Edge 113+, Safari 26+, or Firefox with WebGPU enabled (mobile/tablet layout scheduled for v2.1). On plain-HTTP LAN addresses WebGPU needs a browser flag (the in-app notice explains how).

### Installation & Setup

```bash
git clone https://github.com/Mepherotus/electron-canvas.git
cd electron-canvas
npm install
npm run hooks:install   # optional: versioned git hooks that keep generated docs in sync
```

### Running the Application

```bash
# Serve locally and on the LAN (rebuilds dist/app.js on every source change)
npm run serve:lan

# Inspect the active server PID, port, and network URLs
npm run server:info
```

Open `http://localhost:8124/` in your browser.

### Building & Testing

```bash
npm run typecheck   # TypeScript, no emit
npm run build       # esbuild bundle -> dist/app.js
npm test            # Vitest: setup, UI, WebGPU contract and script suites
npm run test:gpu    # Headless Dawn WebGPU suites (serialized with a lock)
npm run test:all    # all of the above
```

Physics claims can be measured headlessly across seeds with `npm run measure -- --preset <id>` (`--help` for options).

---

## Lessons

The app ships the curated lessons below (the authoritative list and count is `lessons/index.json`). Their single source of truth is `STAGE1_EXPERIMENTS` in `src/ui/experiments.ts`; `lessons/*.json` and `lessons/index.json` are generated from it by `npm run export:lessons` and checked byte-for-byte by `tests/ui/lessons.test.ts`, so never edit the JSON by hand.

| # | Preset ID | Lesson |
| :-- | :--- | :--- |
| 0 | `f1-materials-first-principles` | Conductors, insulators, semiconductors and semimetals from bond slots and binding energy alone. |
| 1 | `f2-field-before-flow` | The field arrives long before electrons drift ([ADR-0001](docs/adr/0001-slowed-light-speed-yee-maxwell-fdtd.md)). |
| 2 | `f1-wide-vs-narrow` | Wire cross-section, drift velocity, lattice scattering and heating. |
| 3 | `f3-energy-through-field` | Energy flows through the surrounding field ($\mathbf{S} = \mathbf{E} \times \mathbf{B}/\mu_0$), not the wire bulk. |
| 4 | `f4-capacitor` | Charge on parallel plates, displacement current and dielectric polarization. |
| 5 | `f5-inductor` | Coil flux build-up and the Faraday kick when the switch opens. |
| 6 | `f6-metal-temperature` | Classical lattice-vibration effusion vs. quantum metallic resistance with temperature. |
| 7 | `f7-silicon-temperature` | Thermal bond ionization in intrinsic silicon (thermistor behaviour). |
| 8 | `f7b-extrinsic-doping` | Donor electron conduction versus acceptor vacancy hopping ([ADR-0005](docs/adr/0005-non-particle-holes-as-bond-vacancies.md)). |
| 9 | `f8-pn-diode` | Depletion, built-in barrier, forward/reverse bias and rectification. |
| 10 | `f9-mosfet-transistor` | An insulated gate field induces a channel between source and drain with zero gate current. |
| 11 | `f10-rc-lowpass` | Series resistor and shunt capacitor pass DC and slow AC while shunting fast AC through displacement current. |
| 12 | `f11-rc-highpass` | Series capacitor blocks steady DC and transmits fast AC across the dielectric gap to the load. |
| 13 | `sandbox-editor` | Open sandbox with every brush, probes, world settings and lesson authoring. |

Which lessons currently meet their physics targets, and which are being fixed, is tracked phase by phase in [docs/ladder/INDEX.md](docs/ladder/INDEX.md).

---

## Roadmap

See [docs/ROADMAP.md](docs/ROADMAP.md) for the full public milestone list. This summary is generated automatically from the ladder by `npm run roadmap` — do not edit between the markers by hand.

<!-- roadmap:start -->
Overall progress: **52 of 64 phases done** (29/39 user-facing features, 23/25 engineering & infrastructure) · Full details in [docs/ROADMAP.md](docs/ROADMAP.md).

```mermaid
flowchart TD
  classDef done fill:#1a7f37,stroke:#116329,color:#ffffff
  classDef in_progress fill:#9a6700,stroke:#7d4e00,color:#ffffff
  classDef planned fill:#0969da,stroke:#0550ae,color:#ffffff
  subgraph v2_0["v2.0 — Target: Shipped 2026-12-24 (estimate) · 27/27 done"]
    v2_0_done["Completed: 27 user-facing features"]:::done
  end
  subgraph v2_1["v2.1 — Target: TBD (estimate) · 2/11 done"]
    v2_1_done["Completed: 2 user-facing features"]:::done
    v2_1_1["Scientific language calibration, PIC scaling table,…"]:::planned
    v2_1_2["Zero-allocation 8,192-sample oscilloscope…"]:::planned
    v2_1_3["Canvas visual hierarchy polish for dopants, voltage…"]:::planned
    v2_1_4["Smooth semiconductor homojunction barrier coupling…"]:::planned
    v2_1_5["MOSFET transistor curriculum (L10) with…"]:::planned
    v2_1_6["Mobile phone and tablet responsive layout with 48…"]:::planned
    v2_1_7["Read-only WebGPU fallback explorer, progressive…"]:::planned
    v2_1_8["Guided storyboards for Poynting flow and conductor…"]:::planned
    v2_1_9["Reproducible validation benchmarks, accessible…"]:::planned
  end
  subgraph v3_0["v3.0 — Target: TBD (estimate) · 0/1 done"]
    v3_0_1["Advanced semiconductor and digital curriculum: BJT,…"]:::planned
  end
  v2_0 --> v2_1
  v2_1 --> v3_0
```

| Milestone | Target (estimate) | Progress |
| :--- | :--- | :--- |
| v2.0 | Shipped 2026-12-24 | 27/27 done |
| v2.1 | TBD | 2/11 done |
| v3.0 | TBD | 0/1 done |
<!-- roadmap:end -->

---

## Architecture Summary

Imports point strictly inward: `src/ui/` → `src/webgpu/` → `src/sim/`.

```
src/
├── sim/                 # Shared schema and setup (no time-stepping solver, no DOM or WebGPU imports)
│   ├── simState.ts, setupGrid.ts  # SimState assembly, clock/electrode sync, staggered setup grid
│   ├── poisson.ts       # 4-color 9-point Mehrstellen cold-start potential relaxation
│   ├── deposit.ts       # Bilinear vertex charge deposition for initial setup
│   ├── bonds.ts, particles.ts  # Bond topology, initial lattice population, particle arrays
│   ├── psu.ts, pump.ts  # Electrode discovery, waveforms, CIC pad overlaps & Thevenin bridge fields
│   ├── morph.ts, rng.ts # Live cell morphing and deterministic Mulberry32 PRNG
│   ├── materials.ts, scene.ts, world.ts  # Material table, grid scene, WorldSettings + stability gate
│   └── diagnostics.ts   # Static probe line-integral and sample-count helpers
├── webgpu/              # WebGPU compute and zero-readback rendering
│   ├── engine.ts        # WebGPUEngine: FULL_STEP dispatch, diagnostics polling, syncTo
│   ├── evaluators.ts    # Snapshot conservation and residual evaluators (energy, charge, momentum)
│   ├── stages/          # push, bonds, deposit, fields (Thevenin drive + diagnostic phi), pump (pad reservoir), thermostat
│   ├── layout.ts, state.ts  # Byte layouts, SimParams packing, GPU buffers
│   ├── renderer.ts, renderContracts.ts  # Render passes and shared camera/uniform contracts
│   └── wgsl/            # Shared WGSL (structs, RNG, render shaders)
└── ui/                  # Didactic shell
    ├── app.ts           # Composition root and animation loop (exports mountApp, SimulationSession)
    ├── sessionController.ts  # DOM-free simulation session and controller
    ├── experiments.ts   # Lesson presets (source of lessons/*.json)
    ├── storyboard.ts    # Multi-step lesson storyboards
    ├── workspaceEvents.ts, camera.ts, painter.ts  # Gestures, viewport, brushes
    ├── probes.ts, overlay.ts, bandProfile.ts      # Instruments, HUD, band profile
    └── share.ts         # #e= URL and JSON serialization
```

For module boundaries and data-flow diagrams see [docs/architecture.md](docs/architecture.md).

---

## Documentation Map

| Document | What it is for |
| :--- | :--- |
| [AGENTS.md](AGENTS.md) | Build/test commands, invariants and the hard "Never" list. Read first. |
| [docs/architecture.md](docs/architecture.md) | System topology, stage pipeline and subsystem constraints. |
| [docs/adr/](docs/adr/) | Architecture Decision Records; [docs/llms.txt](docs/llms.txt) indexes them. |
| [docs/KNOWN-INCONSISTENCIES.md](docs/KNOWN-INCONSISTENCIES.md) | Where prose and code are known to disagree. Code and passing tests win. |
| [docs/ROADMAP.md](docs/ROADMAP.md) | Generated public release roadmap (milestones, targets, and user-facing feature status). Do not edit; `npm run roadmap` rewrites it. |
| [docs/ladder/](docs/ladder/INDEX.md) | The living phase DAG: what is done, ready, blocked, and per-phase specs (`docs/ladder/phases/*.md`). |
| [Ladder workflow skill](.agents/plugins/electron-canvas/skills/external-elephant-ladder/SKILL.md) | How phases are specified, goldfish-reviewed, executed and audited. |
| [docs/logs/](docs/logs/README.md) | Elephant, goldfish and worker friction logs used to improve the skills and directives. |
| [docs/UI-UX-SPEC.md](docs/UI-UX-SPEC.md) | UI shell layout, pointer arbitration and coordinate contracts. |
| [docs/generated/](docs/generated/) | Generated indexes (module contracts, WGSL, lessons, DOM). Do not edit; `npm run graph:docs` rewrites them. |

---

## AI Agents & Contributing Guidelines

This repository is set up for work by human developers and AI agents (Claude Code, Google Antigravity, Codex, Cursor).

- **Locality of Context**: Every primary source file begins with a structured header documenting `@scope`, `@anti-scope`, EARS `@invariants`, and `@see` ADR links. Read a file's header before modifying it.
- **Architecture Decision Records**: Non-obvious engineering decisions live in [docs/adr/](docs/adr/). ADRs are never rewritten; changes are appended as dated amendments.
- **Phase Workflow**: Larger changes go through the ladder (`npm run ladder status`) and the elephant–goldfish review loop described in the [ladder workflow skill](.agents/plugins/electron-canvas/skills/external-elephant-ladder/SKILL.md).

---

## Support Electron Canvas

Electron Canvas is an independent, self-financed, ad-free, open-source educational project with no corporate sponsors, grants, or paywalls.

- **One-time tip:** [Buy Me a Coffee](https://buymeacoffee.com/mepherotus)
- **Monthly support:** [Patreon](https://www.patreon.com/c/PrzemyslawDrewnowski) — supports upcoming physics modules (MOSFETs, op-amps) and mobile/tablet support.

Contributions support independent open-source development (not a tax-deductible charitable donation). Starring the repository, reporting bugs, and sharing Electron Canvas with educators and students help just as much.

---

## License

Electron Canvas is licensed under the [GNU Affero General Public License v3.0](LICENSE) (`AGPL-3.0-only`).
Copyright (c) 2026 Electron Canvas Contributors. If you run a modified version as a network service, AGPL section 13 requires you to offer its source code to users.
