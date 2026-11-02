# Graph Report - Electron Canvas  (2026-11-02)

## Corpus Check
- 68 files · ~103,098 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 1309 nodes · 2039 edges · 113 communities (95 shown, 18 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 184 edges (avg confidence: 0.86)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `b7ff0ae2`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- WGSL Index & GPU Buffers
- DOM Containers
- Package Dependencies
- UI/UX Spec Contracts
- ADR-0014: High-DPI Clamping and Relative Packaging
- UI Spec Audit Findings
- Phase 5 UI Features
- Lesson Presets
- Ladder Doc & Release Phases
- Founding Design Brief
- Diagnostics & Core Potential
- wgsl-tools Package
- AGENTS.md Invariants
- Esirkepov & Ribbon Deposition
- Wall Damping & Thermostat
- AGENTS.md Sections
- Elephant-Goldfish Workflow
- Architecture Sections
- DOM Index Dialogs
- PIC Physics Skill Concepts
- PSU Contact Recirculator
- Shared WGSL Modules
- Device Feasibility Gate
- Dual-Engine Architecture
- Didactical Visualization Skill
- wgsl-tools tsconfig
- Elephant Dogfood Log
- First-Principles Roadmap
- Contact & Field De-Calibration
- Maxwell FDTD & Boundaries
- Top-Bar Buttons
- Root tsconfig
- Module Contracts Index (generated)
- Particle Render Shader
- Core WGSL Structs
- README Sections
- External Elephant Ladder Skill (.agent)
- Coupling & Gate Physics
- WebGPU Skill Sections
- Bond Claims & Holes
- ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- Isotropic Grid Operators
- package.json
- 0002-dual-engine-lockstep-and-zero-readback-rendering.md
- WebGPU Debugger Agent
- Dawn Headless Stability
- The Never List (hard constraints)
- PIC Skill Sections
- ADR-0006 Amendments
- Workflow Doc Sections
- HUD Bands & Status
- Block A Lesson Fixes
- Block B Semiconductor Lessons
- 4. Exact Codebase Hook Points (Phases `5A` – `5E`)
- WebGPU Engineering Skill
- Zero Compute-Stage Buffer Bloat Proof (<=8 storage buffers)
- Sim Core AGENTS
- LAN Serving ADR
- Scope Dock & Fallback
- Didactical Skill Sections
- ADR-0002 Sections
- ADR-0010 Sections
- README.md
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Brush Panel Controls
- Parameter Controls
- Canvas Overlay Layers
- Grid Render Shader
- Vector Render Shader
- Dielectric Integrity
- f5-inductor Flyback Target vs Measured Peak
- ADR-0004 Sections
- ADR-0005 Sections
- ADR-0008 Sections
- ADR-0009 Sections
- ADR-0017 Sections
- ADR-0018 Sections
- ADR-0019 Sections
- World Settings Metrics
- Pump Shader
- Push Shader
- Thermostat Shader
- Ladder Structure
- PHYS Phase Chain
- Inconsistencies Sections
- ADR-0001 Sections
- ADR-0003 Sections
- ADR-0007 Sections
- ADR-0011 Sections
- ADR-0012 Sections
- ADR-0013 Sections
- ADR-0020 Sections
- Probe Controls
- Bonds Shader
- Deposit Shader
- Fields Shader
- Freeing Shader
- Graph Refresh Script
- Chrome DevTools MCP
- Slot Anchor Shader
- MCP Config
- playwright-mcp/run.sh
- 16-Byte Vector Alignment & Explicit Stru
- Telegraphic Output Protocol
- Field at Least as Visible as Particles
- One Link Same Physics on Every Device

## God Nodes (most connected - your core abstractions)
1. `Module Contracts Index (generated)` - 81 edges
2. `DOM Element Index (generated)` - 52 edges
3. `docs/llms.txt` - 30 edges
4. `scripts` - 28 edges
5. `Phase `6A`: Curriculum Block A — Foundations of Electrodynamics (`Lessons L01 – L05`)` - 23 edges
6. `ADR-0005: Holes as Valence Bond Vacancies` - 21 edges
7. `Phase PARITY-1: Test/App Measurement Parity — Storyboard Replay Harness` - 21 edges
8. `ADR-0006: Relaxed Potential & Non-Stalling PSU` - 20 edges
9. `Phase 7A: AGPL-3.0 Public Release & Section 13 Source Disclosure` - 20 edges
10. `WGSL Shader Index (generated)` - 19 edges

## Surprising Connections (you probably didn't know these)
- `GPU-Native Diagnostics & Double-Buffered Staging Ring (ADR-0017)` --semantically_similar_to--> `Zero-Readback Rendering & GPU-Native Diagnostics`  [INFERRED] [semantically similar]
  docs/architecture.md → AGENTS.md
- `Isotropic Stencils (3x3 Fermi gradient, Mehrstellen)` --semantically_similar_to--> `4-Color 9-Point Mehrstellen Relaxation (size-scaled sweeps)`  [INFERRED] [semantically similar]
  src/sim/AGENTS.md → .agents/plugins/electron-canvas/skills/pic-semiconductor-physics/SKILL.md
- `Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0)` --semantically_similar_to--> `Curl-Preserving Coupling Rule (never damp total E)`  [INFERRED] [semantically similar]
  docs/architecture.md → AGENTS.md
- `Fixed-point atomic<i32> accumulation (2^16 / 2^17 scale)` --references--> `ADR-0007: Fixed-Point Integer Atomics in WGSL`  [INFERRED]
  .agents/plugins/electron-canvas/skills/webgpu-wgsl-engineering/SKILL.md → docs/adr/0007-fixed-point-atomic-accumulation-in-wgsl.md
- `Explicit Solver Regime Flags (dampedWall, mirrorBoundaryCore, ...)` --semantically_similar_to--> `No Float-Threshold Feature Switching`  [INFERRED] [semantically similar]
  docs/adr/0018-explicit-solver-regime-configuration.md → src/sim/AGENTS.md

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **CPU/WebGPU dual-engine stage parity pairs** — docs_generated_module_contracts_module_src_sim_engine_ts, docs_generated_module_contracts_module_src_webgpu_engine_ts, docs_generated_module_contracts_module_src_webgpu_stages_push_ts, docs_generated_module_contracts_module_src_webgpu_stages_bonds_ts, docs_generated_module_contracts_module_src_webgpu_stages_deposit_ts, docs_generated_module_contracts_module_src_webgpu_stages_fields_ts, docs_generated_module_contracts_module_src_webgpu_stages_pump_ts, docs_generated_module_contracts_module_src_webgpu_stages_thermostat_ts [EXTRACTED 1.00]
- **Curriculum Blocks A-D (L01-L15) gated by 6.0 feasibility** — docs_implementation_ladder_phase_6a_curriculum_block_a_foundations_of_electrodynamics_lessons_l01_l05, docs_implementation_ladder_phase_6b, docs_implementation_ladder_phase_6c, docs_implementation_ladder_phase_6d, docs_implementation_ladder_phase_6_0 [EXTRACTED 1.00]
- **PHYS magic-number elimination chain (PHYS-0/0B/0C -> PHYS-1 -> PHYS-2 -> PHYS-3)** — docs_implementation_ladder_phase_phys_0, docs_implementation_ladder_phase_phys_0b, docs_implementation_ladder_phase_phys_0c_contact_edge_charge_bunching_energy_consistent_fermi_pressure, docs_implementation_ladder_phase_phys_1, docs_implementation_ladder_phase_phys_2, docs_implementation_ladder_phase_phys_3 [EXTRACTED 1.00]
- **Elephant 2026-11-02 visual review phases** — docs_implementation_ladder_phase_ui_1_modified_canvas_indicator_snapshot_versioning_pristine_lesson_loading, docs_implementation_ladder_phase_ux_1, docs_implementation_ladder_phase_ux_2_canvas_visual_hierarchy_visual_review, docs_implementation_ladder_phase_ux_3, docs_implementation_ladder_visual_review_protocol [EXTRACTED 1.00]
- **Elephant-Goldfish-Worker Phase Loop (spec, review, resolve, execute, drift)** — agent_skills_external_elephant_ladder_skill_elephant_role, agent_skills_external_elephant_ladder_skill_goldfish_review, agent_skills_external_elephant_ladder_skill_elephant_resolve_step, agent_skills_external_elephant_ladder_skill_worker_role, agent_skills_external_elephant_ladder_skill_drift_audit, agent_skills_external_elephant_ladder_skill_one_hop_phase_slice [EXTRACTED 1.00]
- **Elephant / Goldfish / Worker Phase Loop** — docs_external_elephant_workflow_elephant_role, docs_external_elephant_workflow_goldfish_role, docs_external_elephant_workflow_worker_role, docs_external_elephant_workflow_living_dag_spine, docs_external_elephant_workflow_phase_loop [EXTRACTED 1.00]
- **Fixed-point atomic accumulation in WGSL (ADR-0007)** — docs_generated_module_contracts_module_src_webgpu_stages_deposit_ts, docs_generated_module_contracts_module_src_webgpu_stages_push_ts, docs_generated_module_contracts_module_src_webgpu_wgsl_common_ts, docs_generated_module_contracts_module_src_webgpu_layout_ts [EXTRACTED 1.00]
- **Graph docs generation pipeline (npm run graph:docs)** — docs_generated_module_contracts_module_scripts_export_graph_docs_ts, docs_generated_module_contracts_module_scripts_export_wgsl_index_ts, docs_generated_lesson_index_lesson_storyboard_index_generated, docs_generated_module_contracts_module_contracts_index_generated [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **World settings stability metrics** — docs_generated_dom_index_metric_courant, docs_generated_dom_index_metric_debye, docs_generated_dom_index_metric_plasma, docs_generated_dom_index_metric_cfl [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator, docs_superpowers_specs_2026_10_13_electron_canvas_design_emergent_behaviour_principle [INFERRED 0.85]
- **Explicit Solver Regime Flag System (resolve, pack, legacy fallback)** — docs_adr_0018_explicit_solver_regime_configuration_explicit_solver_regime_flags, docs_adr_0018_explicit_solver_regime_configuration_resolve_world_settings, docs_adr_0018_explicit_solver_regime_configuration_sim_flags_word_packing, docs_known_inconsistencies_legacy_regime_fallback, src_sim_agents_no_float_threshold_switching, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_wall_restitution_parameter [INFERRED 0.85]
- **GPU simulation step compute pipeline** — docs_generated_wgsl_index_wgsl_push, docs_generated_wgsl_index_wgsl_deposit, docs_generated_wgsl_index_wgsl_fields, docs_generated_wgsl_index_wgsl_bonds, docs_generated_wgsl_index_wgsl_freeing, docs_generated_wgsl_index_wgsl_pump, docs_generated_wgsl_index_wgsl_thermostat [INFERRED 0.85]
- **Longitudinal E Coupling Rules vs jAlpha Contradiction** — agents_plugins_electron_canvas_skills_pic_semiconductor_physics_skill_curl_preserving_coupling, docs_adr_0006_full_domain_potential_relaxation_and_non_stalling_psu_j_gated_longitudinal_cleaning, docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [INFERRED 0.85]
- **Mobile WebGPU baseline ceilings** — agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_storage_buffer_ceiling, agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_workgroup_limits, agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_struct_alignment_rules, docs_adr_0020_mobile_webgpu_baseline_ceilings [INFERRED 0.85]
- **Mobile WebGPU resource ceilings** — docs_ui_ux_spec_storage_buffer_budget_audit, src_webgpu_agents_zero_extra_buffers_fermi, docs_adr_0020_mobile_webgpu_baseline_ceilings [INFERRED 0.85]
- **Zero-readback render shader passes** — docs_generated_wgsl_index_wgsl_render_grid, docs_generated_wgsl_index_wgsl_render_vectors, docs_generated_wgsl_index_wgsl_render_particles, docs_generated_wgsl_index_struct_renderuniforms [INFERRED 0.85]

## Communities (113 total, 18 thin omitted)

### Community 0 - "WGSL Index & GPU Buffers"
Cohesion: 0.06
Nodes (73): borisPush particle integrator, GPU buffer accum, GPU buffer claims, GPU buffer electrons, GPU buffer fieldEB, GPU buffer fieldJ, GPU buffer nuclei, GPU buffer nucleusForce (+65 more)

### Community 1 - "DOM Containers"
Cohesion: 0.04
Nodes (52): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-hud` (+44 more)

### Community 2 - "Package Dependencies"
Cohesion: 0.07
Nodes (28): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+20 more)

### Community 3 - "UI/UX Spec Contracts"
Cohesion: 0.08
Nodes (42): High-DPI Canvas Clamp (DPR <= 2.0), Mandatory Verification & Entry-Point Stability (app.ts exports), 48x48 px Touch Targets, 12 Curated Curriculum Presets (STAGE1_EXPERIMENTS), Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState), Teacher Lesson Authoring UI (#dialog-author-lesson), Elephant Context Pack (artifacts/elephant-pack-latest.md), Ghost Context (transformer attention dilution) (+34 more)

### Community 4 - "ADR-0014: High-DPI Clamping and Relative Packaging"
Cohesion: 0.12
Nodes (17): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+9 more)

### Community 5 - "UI Spec Audit Findings"
Cohesion: 0.06
Nodes (34): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+26 more)

### Community 6 - "Phase 5 UI Features"
Cohesion: 0.10
Nodes (26): Live 1D Band & Potential Profile (bandProfile.ts), Non-destructive dynamic grid resizer (36x20..140x80), HUD Safe-Frame bands T1/T2/B & safeRect, LessonStep storyboard schema, Live reset-free material slider updates (E_b, k_spring, W_f), morphSceneCells surgical charge-neutral cell morphing, Multi-trace oscilloscope (Y-T / X-Y curve tracer, ghost trace, peak/min), PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`) (+18 more)

### Community 7 - "Lesson Presets"
Cohesion: 0.13
Nodes (29): Lesson f1-materials-first-principles: 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson f1-wide-vs-narrow: 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson f2-field-before-flow: 1. Field Before Flow (First Lesson), Lesson f3-energy-through-field: 3. Energy Travels Through the Field (Poynting Flow), Lesson f4-capacitor: 4. Capacitor & Dielectric Polarization, Lesson f5-inductor: 5. Spiral Coil Inductor & Magnetic Kick, Lesson f6-metal-temperature: 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson f7-silicon-temperature: 7. Intrinsic Silicon & Temperature (Thermistor) (+21 more)

### Community 8 - "Ladder Doc & Release Phases"
Cohesion: 0.12
Nodes (26): AGPL-3.0-or-later LICENSE/SPDX/THIRD-PARTY-NOTICES packaging, AGPLv3 Section 13 #agpl-source-notice, #canvas-diff-badge top-bar indicator, getCanvasDivergence (structural/runtime/stale), Dopant ion visual salience reduction, Elephant context pack (npm run elephant:pack), Guided-lesson panel hiding authoring tools, /ladder command & scripts/ladder.ts DAG CLI (+18 more)

### Community 9 - "Founding Design Brief"
Cohesion: 0.06
Nodes (36): Strict Operator Locality (no global topology sniffing), Lattice-Coupled Resistance (Gaussian core, vibrating nuclei), No Hole Particles (holes are empty bond slots, ADR-0005), 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner) (+28 more)

### Community 10 - "Diagnostics & Core Potential"
Cohesion: 0.12
Nodes (8): ADR-0013: Spatial Band Ammeter Averaging, Module `src/sim/thermostat.ts`, Module `src/ui/probes.ts`, Module `src/ui/sessionController.ts`, Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/thermostat.ts`, Phases 1-4B Historical Foundational Baseline, Non-Blocking Diagnostic Readbacks

### Community 11 - "wgsl-tools Package"
Cohesion: 0.11
Nodes (20): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+12 more)

### Community 12 - "AGENTS.md Invariants"
Cohesion: 0.16
Nodes (10): Synchronized ADR & Header Amendments (append Amendment section), Fixed-Point Atomic Accumulation (atomic<i32>, 2^16 scale), Versioned Git Hooks Regenerating Graph Docs, Known Context Drift (code and tests win over prose), Strict Layer Dependency Hierarchy (ui -> webgpu -> sim), Project Guidelines: WebGPU PIC Simulation & Semiconductor Modeling, Numerical Stability Verification Gate (checkStability), Tri-Layer Context Routing (CodeGraph / Graphify / wgsl-tools) (+2 more)

### Community 13 - "Esirkepov & Ribbon Deposition"
Cohesion: 0.24
Nodes (10): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition, ribbonTransfer WorldSettings Regime Flag, ADR-0007: Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, FORCE_SCALE = 2^16 (+2 more)

### Community 14 - "Wall Damping & Thermostat"
Cohesion: 0.22
Nodes (4): ADR-0009: Pseudopotential Grid Matching, ADR-0010: Inelastic Wall Restitution & Phonon Drag, Module `src/sim/forces.ts`, Module `src/webgpu/stages/push.ts`

### Community 15 - "AGENTS.md Sections"
Cohesion: 0.12
Nodes (17): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 12. Living Implementation Ladder & External Elephant Workflow (Phase-Agnostic DAG Orchestrator), 1. Quick Verification Commands, 1. Strict Layer Dependency Hierarchy, 2. Architecture & Directory Routing, 2. Synchronized ADR & Module Header Amendments, 3. Global Invariants, Memory Layout & Code Style (+9 more)

### Community 16 - "Elephant-Goldfish Workflow"
Cohesion: 0.21
Nodes (13): /ladder Command Protocol & DAG CLI, Elephant Drift Audit, Elephant-Goldfish Model (EGM), The Elephant (Claude Code since Nov 2026), The Goldfish (fresh Antigravity reviewer), Living DAG Spine (IMPLEMENTATION-LADDER.md + scripts/ladder.ts), Phase Loop (spec, goldfish, resolve, execute, drift audit), Resolving Findings (FIX / DEFER / REJECT) (+5 more)

### Community 17 - "Architecture Sections"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 18 - "DOM Index Dialogs"
Cohesion: 0.16
Nodes (15): #author-prediction-fields, #btn-open-author-dialog, #card-grid-size, #card-layers, #dialog-author-lesson, #dialog-why-world, #liberties-list, #material-editor-drawer (+7 more)

### Community 21 - "Shared WGSL Modules"
Cohesion: 0.13
Nodes (15): Bindings of `WGSL_GROUP0`, Constants of `WGSL_RNG`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_RNG`, Functions of `WGSL_SITES` (+7 more)

### Community 22 - "Device Feasibility Gate"
Cohesion: 0.17
Nodes (15): Breakdown margin V_bd >= 2.5 x V_peak, CANONICAL_LESSON_WORLD vs DEFAULT_WORLD regime split, tests/feasibility/curriculum-devices.test.ts device suite, docs/CURRICULUM-GEOMETRIES.md (to be created by 6.0), Lesson L09: NPN BJT, Lesson L10: MOSFET, Lesson L11: JFET, Lesson L12: RC Low-Pass Filter (+7 more)

### Community 23 - "Dual-Engine Architecture"
Cohesion: 0.22
Nodes (9): Dual-Engine Parity (CPU/WebGPU statistical parity), Zero-Readback Rendering & GPU-Native Diagnostics, CPU Reference Engine (ground truth, not a browser fallback), Directed Ammeter Normal Convention, Dual-Axis DSO Oscilloscope (aligned zero, 128-sample averaging), Dual-Engine Architecture (WebGPU + CPU reference), GPU-Native Diagnostics & Double-Buffered Staging Ring (ADR-0017), GPU Step Pipeline (halfB, push, bondEvents, pump, deposit, advanceE, halfB, thermostat, finishStep) (+1 more)

### Community 25 - "wgsl-tools tsconfig"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 26 - "Elephant Dogfood Log"
Cohesion: 0.22
Nodes (11): collectModifiedGitFiles (untracked file inclusion), Elephant-Ladder Dogfood Log, elephant-pack.ts context generator, Entry #1 — Phase `5C` Pre-Flight: Why `mode: full` Beat `HEAD~3` Diff-Only Packing, Entry #2 — Phase `5C` Live Browser Verification: CSS Grid Auto-Placement Trap & Teacher Drawer Hydration, Entry #3 — Dual `full` + `delta` Artifact Pack Architecture (~85% Turn 2+ Token Reduction), Entry #4 — Pre-5E Ergonomics: Viewport Transition Lag, Box Corner Footprint, Untracked Delta Inclusions & Modular Split, Entry #5 — `initApp()` Lexical TDZ & Class-Isolation Test Blindspots (+3 more)

### Community 27 - "First-Principles Roadmap"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 28 - "Contact & Field De-Calibration"
Cohesion: 0.13
Nodes (17): Bifilar hairpin causality control, Boltzmann-derived bound-electron thermostat scaling, Contact-pad edge charge bunching, fermiDegeneracyForce (energy-consistent CIC potential), Field-driven neutral ohmic contact reservoirs, Flyback targets: interruption, flux collapse, >=2x kick, causality control, Open Switch as finite 6.0 eV offset (H1) vs physical insulating gap, Lesson L05: Inductance & Flyback Kick (f5-inductor) (+9 more)

### Community 29 - "Maxwell FDTD & Boundaries"
Cohesion: 0.20
Nodes (10): Light Courant Condition c*dt*sqrt(2)/dx <= 1, Non-Relativistic Bound v_max <= 0.1c, Rejected: Electrostatic Poisson-Only Solver, ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, 4-Cell Quadratic Outer Bz Sponge, Module `src/sim/engine.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts` (+2 more)

### Community 30 - "Top-Bar Buttons"
Cohesion: 0.17
Nodes (12): #btn-edit-lesson, #btn-load-json, #btn-play, #btn-reset, #btn-save-json, #btn-share, #btn-step, #btn-teacher-toggle (+4 more)

### Community 31 - "Root tsconfig"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 32 - "Module Contracts Index (generated)"
Cohesion: 0.06
Nodes (38): Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module `bench/node.ts`, Module `bench/run.ts`, Module Contracts Index (generated), Module `feasibility/analysis.ts`, Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts` (+30 more)

### Community 33 - "Particle Render Shader"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 34 - "Core WGSL Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 35 - "README Sections"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 36 - "External Elephant Ladder Skill (.agent)"
Cohesion: 0.06
Nodes (32): External Elephant Ladder Skill (.agent), 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill, 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`) (+24 more)

### Community 37 - "Coupling & Gate Physics"
Cohesion: 0.25
Nodes (9): Curl-Preserving Coupling Rule (never damp total E), Fermi Pressure Baseline (DEFAULT_WORLD 0, UI default 0.60), Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0), 2DEG Fermi Degeneracy Pressure Force, Capacitive Insulated Gate Detection (isInsulatedGate), jAlpha Longitudinal Replenishment Exception (PHYS-1 / PHYS-2), Emergent Field-Effect Gating & MOSFET Channel Inversion, Neutral Ohmic Contact Recirculator PSU (ADR-0006) (+1 more)

### Community 38 - "WebGPU Skill Sections"
Cohesion: 0.20
Nodes (10): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+2 more)

### Community 39 - "Bond Claims & Holes"
Cohesion: 0.24
Nodes (9): ADR-0005: Holes as Valence Bond Vacancies, ADR-0008: Deterministic AtomicMin Bond Arbitration, Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/materials.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/ui/app.ts` (+1 more)

### Community 40 - "ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity"
Cohesion: 0.40
Nodes (5): ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 41 - "Isotropic Grid Operators"
Cohesion: 0.29
Nodes (4): distSq <= 1e-24 Coincidence Guard Parity, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center), No Hard Step Cutoffs on Gaussian Core Potential

### Community 42 - "package.json"
Cohesion: 0.13
Nodes (21): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+13 more)

### Community 43 - "0002-dual-engine-lockstep-and-zero-readback-rendering.md"
Cohesion: 0.18
Nodes (9): Module `src/sim/diagnostics.ts`, Module `src/sim/psu.ts`, Module `src/sim/rng.ts`, Module `src/ui/layers.ts`, Module `src/webgpu/compile.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/rngRef.ts`, Module `src/webgpu/state.ts` (+1 more)

### Community 44 - "WebGPU Debugger Agent"
Cohesion: 0.22
Nodes (6): Live Chrome DevTools / Playwright CDP inspection (port 9222), Core Workflow, electron-canvas_wgsl-tools MCP (validate_and_reflect_wgsl, describe_buffer_layout, compile_wgsl_dawn), run.sh script, headless_chrome_debug.sh script, test-gpu.sh script

### Community 45 - "Dawn Headless Stability"
Cohesion: 0.19
Nodes (6): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, vitest.gpu.config singleFork + basic reporter, Module `src/webgpu/device.ts`, AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 46 - "The Never List (hard constraints)"
Cohesion: 0.25
Nodes (8): Continuous Potential Kernels & No Particle Snapping, Retain Dawn GPU Instance & Sequential mapAsync (ADR-0012), Hollow Inductor Cores (no PSU contacts over coil core), The Never List (hard constraints), Inductive Back-EMF & Symmetric Open-Switch Barrier, EGM Plugin (egm-review), Goldfish Finding Format & Severities (Blocker/Major/Nit), Goldfish Review Stages G1-G4

### Community 47 - "PIC Skill Sections"
Cohesion: 0.22
Nodes (9): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, 4. Zero-Allocation Hot-Path Engineering, A. Passive Components & Continuous Kernels, B. Semiconductor Devices, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019): (+1 more)

### Community 48 - "ADR-0006 Amendments"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 49 - "Workflow Doc Sections"
Cohesion: 0.22
Nodes (9): 1. Concept & Motivation: Hybrid Elephant–Goldfish Architecture, 2. Why Start Fresh External Elephant Chats via Artifact Packs (`elephant-pack-latest.md`), 3. The 4-Step Phase Loop Diagram & Commands, 4. Quick Command Reference, External Elephant + Local DAG Ladder Workflow, Step 1 — Execute Locally (1-Hop Context), Step 2 — Local Goldfish Drift Check & Handoff Notes, Step 3 — Pack Artifact for External Elephant (+1 more)

### Community 50 - "HUD Bands & Status"
Cohesion: 0.22
Nodes (9): #backend-badge, #band-b, #band-t1, #band-t2, #canvas-hud, #history-pills, #status-bar, #step-scrubber-bar (+1 more)

### Community 51 - "Block A Lesson Fixes"
Cohesion: 0.29
Nodes (5): Lesson L01: Conductors, Insulators, Semiconductors & Semimetals, Lesson L02: Field Before Flow (f2-field-before-flow), Cross-lesson MATERIALS table leak (resetMaterialsToDefault), Phase 6A-R: Block A Storyboard Corrections, Runtime temperature guard (slider min & applyLessonStep clamp)

### Community 52 - "Block B Semiconductor Lessons"
Cohesion: 0.16
Nodes (13): Hover telemetry wrong phi stride & frozen CPU values (F5), GitHub Actions ci.yml (typecheck, test, ladder:validate, graph:docs --check, export:lessons diff, build), GPU warmup with stale params (F4), HUD EMA estimator (ProbeManager, alpha 0.15, 128-sample window), Lesson L06: Intrinsic Semiconductors & Thermal Activation (NTC), Lesson L07: Extrinsic Doping, Lesson L08: PN Junction & Diode Rectification (f8-pn-diode), tests/parity/lesson-parity.test.ts dual-engine replay test (+5 more)

### Community 53 - "4. Exact Codebase Hook Points (Phases `5A` – `5E`)"
Cohesion: 0.29
Nodes (7): 4. Exact Codebase Hook Points (Phases `5A` – `5E`), 1D Band & Potential Profile (EC, EV, EF, -q phi), Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell, Phase 5B: Dynamic Grid Switcher, Non-Destructive Resizer, CAD Painter Tools & Pointer Arbitration, Phase 5C: Canvas Visual Hierarchy, De-Collided Probes & Field/Charge Overlays, Phase 5D: Bottom Dock Tabs (`📈 Oscilloscope` & `⚡ 1D Band & Potential Profile`), Phase 5E: "On-Rails" Multi-Step Lesson Player & Teacher Keyframe Recorder

### Community 54 - "WebGPU Engineering Skill"
Cohesion: 0.20
Nodes (4): Browser WebGPU target matrix (MDN baseline), initWebGPU defensive device acquisition (128 MB storage binding limit), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 55 - "Zero Compute-Stage Buffer Bloat Proof (<=8 storage buffers)"
Cohesion: 0.40
Nodes (6): Workgroup & Storage Buffer Limits (<=256 invocations, <=16KB, <=8 buffers, ADR-0011), Current Density Layer (LAYER_CURRENT_DENSITY = 1<<9, fieldJ binding), Hover Cell Inspector (#status-bar), Phase 5C: Visual Hierarchy, De-Collided Probes & Overlays, Zero Compute-Stage Buffer Bloat Proof (<=8 storage buffers), Surface Charge Layer (LAYER_SURFACE_CHARGE = 1<<8)

### Community 56 - "Sim Core AGENTS"
Cohesion: 0.18
Nodes (3): AGENTS.md — Simulation Core (`src/sim/`), Local Physics Invariants, Simulation Core Refactoring Guardrails (October 2026)

### Community 57 - "LAN Serving ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 58 - "Scope Dock & Fallback"
Cohesion: 0.25
Nodes (7): #btn-scope-ghost, #btn-scope-xy, #center-column, #scope-canvas, #scope-dock, #webgpu-fallback, WGSL_THERMOSTAT::reduceDiagnostics

### Community 59 - "Didactical Skill Sections"
Cohesion: 0.29
Nodes (7): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 60 - "ADR-0002 Sections"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 61 - "ADR-0010 Sections"
Cohesion: 0.29
Nodes (7): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 62 - "README.md"
Cohesion: 0.22
Nodes (8): ADR-0015: 1-Second Stationary Hover Tooltips, Centralized UI_STRINGS Tooltip Dictionary, Esirkepov Exact Discrete Charge Conservation, Poynting Vector Power-Law Tone Mapping & PSU Pad Masking, AGPL-3.0-or-later License, Classroom LAN Serving (serve:lan, .server-info.json, ADR-0016), Documentation Map, File Header Contracts (@scope, @anti-scope, EARS @invariants)

### Community 63 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.47
Nodes (3): ADR-0006: Relaxed Potential & Non-Stalling PSU, Module `src/sim/pump.ts`, Module `src/webgpu/stages/pump.ts`

### Community 64 - "Brush Panel Controls"
Cohesion: 0.33
Nodes (7): #btn-edit-material, #btn-paint-box, #btn-paint-loop, #btn-paint-pen, #btn-paint-wire, #card-brushes, #stamp-select

### Community 65 - "Parameter Controls"
Cohesion: 0.29
Nodes (7): #btn-flip-polarity, #btn-open-world-settings, #btn-switch, #card-params, #slider-gate-voltage, #slider-temp, #slider-voltage

### Community 66 - "Canvas Overlay Layers"
Cohesion: 0.29
Nodes (7): #callout-layer, #canvas-container, #guidance-banner, #overlay-canvas, #prediction-card, #psu-electrode-popover, #sim-canvas

### Community 67 - "Grid Render Shader"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 68 - "Vector Render Shader"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 69 - "Dielectric Integrity"
Cohesion: 0.52
Nodes (6): Dielectric leak mechanism (capture -> free -> drift -> pump), Energy-conserving band transition criterion (dE_band + dU + q dphi <= E_kin), Harmonic freeing radius field-assisted ionization (D1), Lesson L04: Capacitance, Dielectrics & Displacement Current (f4-capacitor), Phase PHYS-0B: Dielectric Integrity — Energy-Based Insulator Ionization, Phase PHYS-3: Tier 3 Semiconductor Bond De-Calibration — Continuous Orbital Well

### Community 73 - "ADR-0004 Sections"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 74 - "ADR-0005 Sections"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "ADR-0008 Sections"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 76 - "ADR-0009 Sections"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "ADR-0017 Sections"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 79 - "ADR-0018 Sections"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 80 - "ADR-0019 Sections"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 81 - "World Settings Metrics"
Cohesion: 0.33
Nodes (6): #dialog-world-settings, #metric-cfl, #metric-courant, #metric-debye, #metric-plasma, #world-settings-live-status

### Community 82 - "Pump Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`

### Community 83 - "Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 84 - "Thermostat Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, Functions of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`

### Community 85 - "Ladder Structure"
Cohesion: 0.33
Nodes (6): Completed Historical Baseline (`1` – `4B`), Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification), Global Architectural Guardrails (Apply to All Phases), Master Execution Matrix, Phase Template (Copy-Paste for Future Phases `7A+`, `8.1`, `PERF-1`, etc.), Worker Contract (applies to every phase; added by the Elephant review, November 2026)

### Community 86 - "PHYS Phase Chain"
Cohesion: 0.33
Nodes (6): PART III: Phase PHYS — First-Principles Magic-Number Elimination & Solver De-Calibration (`PHYS-1` – `PHYS-3`), Phase `PHYS-0`: Inductive Flyback Fidelity — Physical Switch Gap, Inner-Contact Flux Leak & Transit-Aware Flyback Metric, Phase `PHYS-0B`: Dielectric Integrity — Energy-Based Insulator Ionization & L04 Leak-Free Capacitor, Phase `PHYS-1`: Tier 1 Magic-Number Elimination — Relativistic Boris Push, Unified `relaxCoupling` & Contact/Turn-On De-Tuning, Phase `PHYS-2`: Tier 2 Field & Contact De-Calibration — Helmholtz Longitudinal Projection, Field-Driven Ohmic Contacts & Boltzmann Bound Scaling, Phase `PHYS-3`: Tier 3 Semiconductor Bond & Interface De-Calibration — Continuous Orbital Potential & Energy-Conserving Band Transitions

### Community 87 - "Inconsistencies Sections"
Cohesion: 0.33
Nodes (6): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog

### Community 88 - "ADR-0001 Sections"
Cohesion: 0.40
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 89 - "ADR-0003 Sections"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 90 - "ADR-0007 Sections"
Cohesion: 0.40
Nodes (5): ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 91 - "ADR-0011 Sections"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 92 - "ADR-0012 Sections"
Cohesion: 0.40
Nodes (5): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 93 - "ADR-0013 Sections"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 94 - "ADR-0020 Sections"
Cohesion: 0.40
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 95 - "Probe Controls"
Cohesion: 0.60
Nodes (5): #btn-add-ammeter, #btn-add-thermometer, #btn-add-voltmeter, #card-probes, Probe types (None/Voltmeter/Ammeter/Thermometer)

### Community 98 - "Bonds Shader"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`

### Community 99 - "Deposit Shader"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`

### Community 100 - "Fields Shader"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:20`

### Community 101 - "Freeing Shader"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`

### Community 102 - "Graph Refresh Script"
Cohesion: 0.67
Nodes (3): PATH, refresh_report_freshness(), graph-refresh.sh script

### Community 105 - "Slot Anchor Shader"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:330`

## Knowledge Gaps
- **151 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `/bin/bash`, `PATH`, `WGSL_BONDS::captureApply`, `WGSL_BONDS::captureChoose` (+146 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 671 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `docs/llms.txt` connect `Elephant-Goldfish Workflow` to `UI/UX Spec Contracts`, `ADR-0014: High-DPI Clamping and Relative Packaging`, `Bond Claims & Holes`, `Ladder Doc & Release Phases`, `Isotropic Grid Operators`, `Diagnostics & Core Potential`, `0002-dual-engine-lockstep-and-zero-readback-rendering.md`, `AGENTS.md Invariants`, `Esirkepov & Ribbon Deposition`, `Wall Damping & Thermostat`, `Dawn Headless Stability`, `PSU Contact Recirculator`, `WebGPU Engineering Skill`, `Didactical Visualization Skill`, `LAN Serving ADR`, `Maxwell FDTD & Boundaries`, `README.md`, `ADR-0006: Relaxed Potential & Non-Stalling PSU`?**
  _High betweenness centrality (0.111) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `Phase `6A`: Curriculum Block A — Foundations of Electrodynamics (`Lessons L01 – L05`)` (e.g. with `Lesson f1-materials-first-principles: 0. Conductors, Insulators, Semiconductors & Semimetals` and `Lesson f1-wide-vs-narrow: 2. Wide vs. Narrow Wire (Resistance & Heating)`) actually correct?**
  _`Phase `6A`: Curriculum Block A — Foundations of Electrodynamics (`Lessons L01 – L05`)` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `/bin/bash`, `PATH` to the rest of the system?**
  _151 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `WGSL Index & GPU Buffers` be split into smaller, more focused modules?**
  _Cohesion score 0.05760905760905761 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `ADR-0014: High-DPI Clamping and Relative Packaging`, `Bond Claims & Holes`, `Lesson Presets`, `Diagnostics & Core Potential`, `0002-dual-engine-lockstep-and-zero-readback-rendering.md`, `Esirkepov & Ribbon Deposition`, `Wall Damping & Thermostat`, `Dawn Headless Stability`, `Maxwell FDTD & Boundaries`, `ADR-0006: Relaxed Potential & Non-Stalling PSU`?**
  _High betweenness centrality (0.054) - this node is a cross-community bridge._
- **Should `DOM Containers` be split into smaller, more focused modules?**
  _Cohesion score 0.038461538461538464 - nodes in this community are weakly interconnected._
- **Why does `Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)` connect `UI Spec Audit Findings` to `UI/UX Spec Contracts`, `4. Exact Codebase Hook Points (Phases `5A` – `5E`)`?**
  _High betweenness centrality (0.031) - this node is a cross-community bridge._