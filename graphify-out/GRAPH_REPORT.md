# Graph Report - Electron Canvas  (2026-11-02)

## Corpus Check
- 68 files · ~92,046 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 746 nodes · 737 edges · 78 communities (62 shown, 16 thin omitted)
- Extraction: 100% EXTRACTED · 0% INFERRED · 0% AMBIGUOUS
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `82c7979f`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Module Contracts Index (generated)
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:20`
- `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:121`
- `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:330`
- ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- Electron Canvas — Design
- Didactical Physics Visualization Guide
- DOM Element Index (generated)
- WebGPU & WGSL Engineering Guide
- Elephant-Ladder Dogfood Log
- 4. Subsystem Invariants & Core Constraints
- scripts
- AGENTS.md — Electron Canvas
- wgsl-tools/package.json
- compilerOptions
- compilerOptions
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- relaxDirichletPhi
- Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)
- ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization
- 3. The 4-Step Phase Loop Diagram & Commands
- chrome-devtools-mcp/run.sh
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- headless_chrome_debug.sh
- test-gpu.sh
- Electron Canvas
- ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- scripts
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed
- ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL
- ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI
- ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- Lesson & Storyboard Index (generated)
- webgpu-debugger.md
- IMPLEMENTATION-LADDER.md
- 2.1 Intentional Legacy Compatibility Branches in Code
- WGSL Shader Index (generated)
- Routing Rules
- Routing Rules
- First-Principles Refactoring Roadmap (4-Phase Plan)
- External Elephant + Local DAG Ladder Skill
- External Elephant + Local DAG Ladder Skill
- ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition
- `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`
- wgsl-tools
- Known Inconsistencies & Post-Reset Backlog
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`
- `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`
- `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`
- `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`
- graph-refresh.sh
- AGENTS.md — Simulation Core (`src/sim/`)

## God Nodes (most connected - your core abstractions)
1. `Module Contracts Index (generated)` - 59 edges
2. `DOM Element Index (generated)` - 52 edges
3. `scripts` - 27 edges
4. `WGSL Shader Index (generated)` - 19 edges
5. `AGENTS.md — Electron Canvas` - 14 edges
6. `Lesson & Storyboard Index (generated)` - 13 edges
7. `compilerOptions` - 11 edges
8. ``WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`` - 11 edges
9. ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`` - 11 edges
10. `compilerOptions` - 10 edges

## Surprising Connections (you probably didn't know these)
- None detected - all connections are within the same source files.

## Import Cycles
- None detected.

## Communities (78 total, 16 thin omitted)

### Community 0 - "Module Contracts Index (generated)"
Cohesion: 0.03
Nodes (59): Module Contracts Index (generated), Module `scripts/elephant-pack.ts`, Module `scripts/export-graph-docs.ts`, Module `scripts/export-lessons.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/ladder.ts`, Module `scripts/measure.ts`, Module `src/sim/bondDynamics.ts` (+51 more)

### Community 1 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`

### Community 2 - "`WGSL_FIELDS` — `src/webgpu/stages/fields.ts:20`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:20`

### Community 3 - "`WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:121`"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:121`

### Community 4 - "`WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:330`"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:330`

### Community 5 - "ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 12 - "ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping"
Cohesion: 0.29
Nodes (7): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 16 - "Didactical Physics Visualization Guide"
Cohesion: 0.25
Nodes (7): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 18 - "DOM Element Index (generated)"
Cohesion: 0.04
Nodes (52): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-hud` (+44 more)

### Community 21 - "WebGPU & WGSL Engineering Guide"
Cohesion: 0.18
Nodes (10): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+2 more)

### Community 24 - "Elephant-Ladder Dogfood Log"
Cohesion: 0.29
Nodes (6): Elephant-Ladder Dogfood Log, Entry #1 — Phase `5C` Pre-Flight: Why `mode: full` Beat `HEAD~3` Diff-Only Packing, Entry #2 — Phase `5C` Live Browser Verification: CSS Grid Auto-Placement Trap & Teacher Drawer Hydration, Entry #3 — Dual `full` + `delta` Artifact Pack Architecture (~85% Turn 2+ Token Reduction), Entry #4 — Pre-5E Ergonomics: Viewport Transition Lag, Box Corner Footprint, Untracked Delta Inclusions & Modular Split, Entry #5 — `initApp()` Lexical TDZ & Class-Isolation Test Blindspots

### Community 25 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 26 - "scripts"
Cohesion: 0.13
Nodes (21): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+13 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.10
Nodes (18): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 12. Living Implementation Ladder & External Elephant Workflow (Phase-Agnostic DAG Orchestrator), 1. Quick Verification Commands, 1. Strict Layer Dependency Hierarchy, 2. Architecture & Directory Routing, 2. Synchronized ADR & Module Header Amendments, 3. Global Invariants, Memory Layout & Code Style (+10 more)

### Community 29 - "wgsl-tools/package.json"
Cohesion: 0.11
Nodes (20): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+12 more)

### Community 30 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 32 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 34 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 36 - "Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 39 - "ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 44 - "3. The 4-Step Phase Loop Diagram & Commands"
Cohesion: 0.20
Nodes (9): 1. Concept & Motivation: Hybrid Elephant–Goldfish Architecture, 2. Why Start Fresh External Elephant Chats via Artifact Packs (`elephant-pack-latest.md`), 3. The 4-Step Phase Loop Diagram & Commands, 4. Quick Command Reference, External Elephant + Local DAG Ladder Workflow, Step 1 — Execute Locally (1-Hop Context), Step 2 — Local Goldfish Drift Check & Handoff Notes, Step 3 — Pack Artifact for External Elephant (+1 more)

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging"
Cohesion: 0.33
Nodes (6): ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 54 - "ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 61 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.20
Nodes (9): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, 4. Zero-Allocation Hot-Path Engineering, A. Passive Components & Continuous Kernels, B. Semiconductor Devices, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019): (+1 more)

### Community 62 - "scripts"
Cohesion: 0.07
Nodes (27): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+19 more)

### Community 63 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.29
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 65 - "ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed"
Cohesion: 0.33
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 67 - "ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL"
Cohesion: 0.33
Nodes (5): ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 68 - "ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge"
Cohesion: 0.33
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 69 - "ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks"
Cohesion: 0.33
Nodes (5): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 70 - "ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band"
Cohesion: 0.33
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 71 - "ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity"
Cohesion: 0.33
Nodes (5): ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 72 - "ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI"
Cohesion: 0.33
Nodes (5): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 73 - "ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents"
Cohesion: 0.29
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 78 - "Lesson & Storyboard Index (generated)"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 86 - "IMPLEMENTATION-LADDER.md"
Cohesion: 0.06
Nodes (33): Completed Historical Baseline (`1` – `4B`), Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification), Global Architectural Guardrails (Apply to All Phases), Master Execution Matrix, PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`), PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`), PART III: Phase PHYS — First-Principles Magic-Number Elimination & Solver De-Calibration (`PHYS-1` – `PHYS-3`), PART IV: Open-Source Licensing & Public Release (`7A`) (+25 more)

### Community 88 - "2.1 Intentional Legacy Compatibility Branches in Code"
Cohesion: 0.29
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 90 - "WGSL Shader Index (generated)"
Cohesion: 0.15
Nodes (12): Constants of `WGSL_RNG`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_RNG`, Functions of `WGSL_SITES`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25`, `WGSL_FIELD_SAMPLE` — `src/webgpu/wgsl/common.ts:207` (+4 more)

### Community 93 - "Routing Rules"
Cohesion: 0.20
Nodes (9): 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`), 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`), 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`), 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`), 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`), 6. Pre-Execution Goldfish Audit (`goldfish <ID>`), 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`), `/ladder` — Implementation Ladder DAG & External Elephant Workflow (+1 more)

### Community 94 - "Routing Rules"
Cohesion: 0.20
Nodes (9): 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`), 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`), 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`), 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`), 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`), 6. Pre-Execution Goldfish Audit (`goldfish <ID>`), 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`), `/ladder` — Implementation Ladder DAG & External Elephant Skill (+1 more)

### Community 95 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 98 - "External Elephant + Local DAG Ladder Skill"
Cohesion: 0.29
Nodes (6): 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill

### Community 99 - "External Elephant + Local DAG Ladder Skill"
Cohesion: 0.29
Nodes (6): 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill

### Community 100 - "ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition"
Cohesion: 0.33
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 101 - "`WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, Functions of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`

### Community 105 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.29
Nodes (6): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog

### Community 106 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 107 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 109 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.29
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 110 - "`WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 111 - "`WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 112 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`

### Community 114 - "`WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`

### Community 115 - "`WGSL_PUSH` — `src/webgpu/stages/push.ts:28`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 117 - "`WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`

### Community 118 - "graph-refresh.sh"
Cohesion: 0.67
Nodes (3): PATH, refresh_report_freshness(), graph-refresh.sh script

### Community 119 - "AGENTS.md — Simulation Core (`src/sim/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — Simulation Core (`src/sim/`), Local Physics Invariants, Simulation Core Refactoring Guardrails (October 2026)

## Knowledge Gaps
- **3 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `/bin/bash`, `PATH`
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 574 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **16 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `MODULE-CONTRACTS.md`?**
  _High betweenness centrality (0.062) - this node is a cross-community bridge._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `/bin/bash`, `PATH` to the rest of the system?**
  _3 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Module Contracts Index (generated)` be split into smaller, more focused modules?**
  _Cohesion score 0.03389830508474576 - nodes in this community are weakly interconnected._
- **Why does `Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)` connect `Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)` to `IMPLEMENTATION-LADDER.md`?**
  _High betweenness centrality (0.043) - this node is a cross-community bridge._
- **Should `Electron Canvas — Design` be split into smaller, more focused modules?**
  _Cohesion score 0.07692307692307693 - nodes in this community are weakly interconnected._
- **Should `DOM Element Index (generated)` be split into smaller, more focused modules?**
  _Cohesion score 0.03773584905660377 - nodes in this community are weakly interconnected._
- **Should `4. Subsystem Invariants & Core Constraints` be split into smaller, more focused modules?**
  _Cohesion score 0.11764705882352941 - nodes in this community are weakly interconnected._