# Graph Report - Electron Canvas  (2026-11-05)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2463 nodes · 7223 edges · 116 communities (94 shown, 22 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 806 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `dde1377c`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Overlay Electrode Cache
- Implementation Ladder Scripts
- World Stability and Lessons
- GPU Diagnostics Staging
- Lesson Authoring State
- Authoring DOM Mocks
- scripts
- 0001-slowed-light-speed-yee-maxwell-fdtd.md
- WebGPU Benchmark Suite
- DOM Event Management
- layout.ts
- ladder.ts
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Engine Test Scene Helpers
- Feasibility Signal Analysis
- Preset Measurement Tooling
- Curriculum Experiment Scenes
- ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks
- Camera Viewport Navigation
- Feasibility Case Runner
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Simulation Session Controller
- Material Painting Tools
- Local Development Server
- WGSL Shader Index (generated)
- Graph Update Pipeline Steps
- WGSL Shader Index Export
- graphify-daemon.mjs
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Architecture Decisions and Docs
- First-Principles Refactoring Roadmap (4-Phase Plan)
- Graph Docs Export
- Particle Force and Push
- export-graph-docs.ts
- GPU Stage Pipeline Execution
- Teacher Step Callouts
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Workspace Input Event Handling
- LAN Serving Protocol ADR
- Known Inconsistencies and Backlog
- Known Inconsistencies & Post-Reset Backlog
- WGSL Syntax Validation
- WGSL Index Exporter
- Mur ABC Boundary Sponge
- GpuState
- appBoxPaint.test.ts
- Bond Shader Bindings
- Simulation Goals and Principles
- Valence Bond ADRs
- Module Header Auditing
- MockElement
- Poynting Vector Field Power-Law Tone Mapping
- Architecture Specifications and Audits
- Diagnostic Ring Buffer History
- Canvas History and Electrodes
- Dual-Engine Lockstep ADR
- headless_chrome_debug.sh
- initApp
- Probe Handle Interaction
- Elephant Pack Generator
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Physical Feasibility Cases
- WGSL Common Structs
- Electrode Contact Management
- Dawn Headless Instance Management
- Semantic Graph Automation
- Pseudopotential and Physics Roadmap
- ADR-0010: Inelastic Wall Restitution & Phonon Drag
- WebGPU Parity Benchmarks
- PSU Electrode Discovery
- World Settings Modal Mock
- Workspace State Serialization
- WebGPU Field Solver Stage
- MockElement
- Grid Rendering Shaders
- Vector Field Rendering
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- Paint Mode UI Testing
- Local Server Script
- WGSL Electromagnetic Field Shader
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Project Documentation Overview
- Graph Refresh Daemon Script
- WebGPU Valence Bond Stage
- Object Resource Creation
- Experiment Presets and State
- Application Specification Design
- Mutation Test Runner
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- WGSL Deposit Pipeline
- Physical Simulation Principles
- World Simulation Specification
- Spatial Ammeter ADR
- Architecture Decision Records
- Project Quickstart Guide

## God Nodes (most connected - your core abstractions)
1. `Engine` - 136 edges
2. `SimulationSession` - 135 edges
3. `MaterialCode` - 104 edges
4. `vitest` - 94 edges
5. `createScene()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `initApp()` - 79 edges
8. `paintRect()` - 74 edges
9. `siteMaterial()` - 62 edges
10. `WebGPUEngine` - 61 edges

## Surprising Connections (you probably didn't know these)
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts
- `Module `feasibility/cases/f1-ohmic-width.ts`` --references--> `createF1Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Module `feasibility/cases/f2-field-before-flow.ts`` --references--> `createF2Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Module `feasibility/progress.ts`` --references--> `makeProgress()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/progress.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator [EXTRACTED 1.00]
- **Open Rule-vs-Code Contradictions Owned by PHYS Phases** — docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_global_switchopen_gate, docs_known_inconsistencies_contact_edge_localrho_threshold_split, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_0, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Emergent Discrete Physical Mechanisms** — readme_no_autonomous_holes, readme_emergent_electrical_resistance, readme_emergent_self_field_inductance [EXTRACTED 1.00]
- **WebGPU Zero-Readback Compute and Render Pipeline** — docs_architecture_webgpu_compute_diagnostics_engine, docs_architecture_data_flow_and_execution_pipeline, docs_architecture_gpu_native_diagnostics, docs_architecture_zero_readback_rendering [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (116 total, 22 thin omitted)

### Community 0 - "Overlay Electrode Cache"
Cohesion: 0.20
Nodes (15): Module `src/ui/bandProfile.ts`, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState() (+7 more)

### Community 1 - "Implementation Ladder Scripts"
Cohesion: 0.10
Nodes (56): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildDagAndBriefSection(), resolveTargetPhase(), ALLOWED_STATUSES, appendDependencyTokenToLine(), appendHandoffNote(), applyCustomStatus() (+48 more)

### Community 2 - "World Stability and Lessons"
Cohesion: 0.17
Nodes (17): Module `scripts/export-lessons.ts`, Module `src/sim/world.ts`, vitest, result, regionTemperature(), checkStability(), DEFAULT_FERMI_PRESSURE, DEFAULT_WORLD (+9 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (61): Module `src/webgpu/layout.ts`, Module `src/webgpu/state.ts`, Module `src/webgpu/wgsl/common.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE (+53 more)

### Community 4 - "Lesson Authoring State"
Cohesion: 0.09
Nodes (11): Curated Curriculum Presets (12 Lessons), GridRect, ScreenRect, ExperimentUIProfile, LessonStep, AuthoringAppLike, populateAuthoringModal(), WorldSettingsAppLike (+3 more)

### Community 5 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 6 - "scripts"
Cohesion: 0.08
Nodes (57): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, Module `src/sim/thermostat.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX() (+49 more)

### Community 7 - "0001-slowed-light-speed-yee-maxwell-fdtd.md"
Cohesion: 0.06
Nodes (35): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/engine.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts`, Functions of `WGSL_THERMOSTAT`, depositCharge() (+27 more)

### Community 8 - "WebGPU Benchmark Suite"
Cohesion: 0.12
Nodes (20): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+12 more)

### Community 9 - "DOM Event Management"
Cohesion: 0.05
Nodes (42): Module `src/ui/layers.ts`, Module `src/ui/tooltips.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS (+34 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (54): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+46 more)

### Community 11 - "ladder.ts"
Cohesion: 0.08
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (47): ASSERTION_PATTERNS, BACKUP_DIR, buildMutatedFileContent(), classify(), cleanupLockAndBackup(), countOccurrences(), ensureBackup(), excerptAround() (+39 more)

### Community 13 - "Engine Test Scene Helpers"
Cohesion: 0.21
Nodes (9): fillLinear(), loopWithSwitchScene(), meanBoundDisplacementX(), measuredSourceVoltage(), metalBlockScene(), MID_WIRE_LINE, peakEyX(), seedGaussianPulseTravellingPlusX() (+1 more)

### Community 14 - "Feasibility Signal Analysis"
Cohesion: 0.27
Nodes (3): Module `src/ui/sessionController.ts`, resetMaterialsToDefault(), resizeSceneNonDestructive()

### Community 15 - "Preset Measurement Tooling"
Cohesion: 0.10
Nodes (35): Module `scripts/measure.ts`, attachCounters(), buildChannels(), Channel, ChannelStats, ComboReport, fmt(), formatMeasureReport() (+27 more)

### Community 16 - "Curriculum Experiment Scenes"
Cohesion: 0.08
Nodes (49): getAdapterString(), runBenchmark(), Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF4Scene(), createF5HairpinScene() (+41 more)

### Community 17 - "ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks"
Cohesion: 0.06
Nodes (41): Module `bench/cpu-step.ts`, Module `src/ui/probes.ts`, initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing() (+33 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.07
Nodes (31): Module `src/ui/camera.ts`, Module `src/ui/storyboard.ts`, Grid-to-Screen Coordinate Transform, Pass 2 Adversarial UX Findings, Screen-to-Grid Coordinate Transform, Y-Up Continuous Grid Convention, Canvas Relative Zoom Contract, CameraAnimation (+23 more)

### Community 19 - "Feasibility Case Runner"
Cohesion: 0.07
Nodes (60): Module `feasibility/analysis.ts`, Module `feasibility/gpu-parity.ts`, Module `feasibility/harness.ts`, Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, Module `feasibility/types.ts`, detectArrival(), linearSlope() (+52 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.06
Nodes (35): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+27 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 23 - "Material Painting Tools"
Cohesion: 0.07
Nodes (60): ADR-0014, Module `src/ui/overlay.ts`, Module `src/ui/painter.ts`, Module `src/ui/workspaceEvents.ts`, siteMaterial(), wheelZoomFactor(), clampBadgeToSafeRect(), clampPillCenter() (+52 more)

### Community 24 - "Local Development Server"
Cohesion: 0.21
Nodes (10): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+2 more)

### Community 25 - "WGSL Shader Index (generated)"
Cohesion: 0.40
Nodes (5): Teacher Lesson Authoring UI, Experiment Encoded in Link (no server data), Pause-to-Edit with Switch/Source Exception, Core Learning Loop (edit, predict, Run, compare), Experiments & Progressive Disclosure

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.17
Nodes (20): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+12 more)

### Community 27 - "WGSL Shader Index Export"
Cohesion: 0.40
Nodes (4): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), DEFAULT_SCOPE_RING_CAPACITY

### Community 28 - "graphify-daemon.mjs"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.23
Nodes (8): currentLans, info, isJson, getNetworkAddresses(), isPidAlive(), isServerProcessAlive(), readServerInfo(), SERVER_INFO_FILE

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.10
Nodes (19): FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv(), makeTmpRepo(), REPO_ROOT (+11 more)

### Community 31 - "Architecture Decisions and Docs"
Cohesion: 0.14
Nodes (6): ADR-0005: Holes as Valence Bond Vacancies, ADR-0008: Deterministic AtomicMin Bond Arbitration, ADR-0013: Spatial Band Ammeter Averaging, Electron Canvas llms.txt Index, ADR Index (ADR-0001..0020), WebGPU Required; CPU Engine is Test/Parity Reference Only

### Community 32 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 33 - "Graph Docs Export"
Cohesion: 0.06
Nodes (54): ADR-0020, Module `scripts/audit-headers.ts`, Module `scripts/export-graph-docs.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding (+46 more)

### Community 34 - "Particle Force and Push"
Cohesion: 0.25
Nodes (19): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 35 - "export-graph-docs.ts"
Cohesion: 0.18
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

### Community 36 - "GPU Stage Pipeline Execution"
Cohesion: 0.10
Nodes (4): Module `src/webgpu/engine.ts`, GpuStage, StageName, WebGPUEngine

### Community 37 - "Teacher Step Callouts"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`, WGSL_PUSH

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.11
Nodes (17): name, runs-on, steps, timeout-minutes, jobs, ci, name, on (+9 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.12
Nodes (13): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ribbonTransfer WorldSettings Regime Flag, ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius (+5 more)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "Workspace Input Event Handling"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Known Inconsistencies and Backlog"
Cohesion: 0.09
Nodes (19): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, CPU/GPU Contact-Edge localRho Threshold Split, Dead relaxCoupling World Setting, Global switchOpen Gate (+11 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (17): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+9 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.12
Nodes (14): ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, 4-Cell Quadratic Outer Bz Sponge, Rejected Alternatives (Do Not Repeat), ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits (+6 more)

### Community 49 - "GpuState"
Cohesion: 0.10
Nodes (21): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+13 more)

### Community 50 - "appBoxPaint.test.ts"
Cohesion: 0.31
Nodes (9): Emergent Field-Effect Gating & MOSFET Inversion, Extrinsic Doping & Valence Hopping, Inductive Back-EMF & Symmetric Open-Switch Barrier, Lattice-Coupled Resistance (Phonon Scattering), No Hole Particles (Holes as Bond Vacancies), Emergent Electrical Resistance, Emergent Self-Field Inductance, Emergent Solid-State Physics (+1 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.12
Nodes (15): Bindings of `WGSL_GROUP0`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25` (+7 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.18
Nodes (11): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 6. How it gets made, 7. Stages, 8. Changes to existing project guidance, 9. Left to the builder, Anti-goals (a failure even if it technically works) (+3 more)

### Community 54 - "Valence Bond ADRs"
Cohesion: 0.15
Nodes (12): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026) (+4 more)

### Community 56 - "MockElement"
Cohesion: 0.14
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Diagnostic Ring Buffer History"
Cohesion: 0.13
Nodes (6): Dual-Axis DSO Oscilloscope & Probe Diagnostics, computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, DecodedDiagnostics, runFrames()

### Community 60 - "Canvas History and Electrodes"
Cohesion: 0.09
Nodes (8): Module `src/ui/history.ts`, Scene, CanvasSnapshot, SceneHistoryStack, Probe, flipBatteryPolarity(), NonDestructiveResizeResult, StepBaseline

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "headless_chrome_debug.sh"
Cohesion: 0.17
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 65 - "Elephant Pack Generator"
Cohesion: 0.18
Nodes (20): buildBootstrapPromptSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+12 more)

### Community 66 - "Boundary Damping and Thermostat"
Cohesion: 0.18
Nodes (8): ADR-0010: Inelastic Wall Restitution & Phonon Drag, ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 67 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 68 - "measure.ts"
Cohesion: 0.22
Nodes (8): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Light Courant Condition c*dt*sqrt(2)/dx <= 1, Non-Relativistic Bound v_max <= 0.1c, Rejected Alternatives (Do Not Repeat), Rejected: Electrostatic Poisson-Only Solver

### Community 69 - "High DPI Canvas Clamping"
Cohesion: 0.18
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 70 - "Physical Feasibility Cases"
Cohesion: 0.13
Nodes (22): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts` (+14 more)

### Community 71 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 72 - "Electrode Contact Management"
Cohesion: 0.21
Nodes (5): Capacitive Insulated Gate Detection & Exclusion, Module `src/sim/pump.ts`, evaluateElectrodeVoltage(), ContactSite, ElectronPump

### Community 73 - "Dawn Headless Instance Management"
Cohesion: 0.22
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 74 - "Semantic Graph Automation"
Cohesion: 0.14
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 77 - "Pseudopotential and Physics Roadmap"
Cohesion: 0.14
Nodes (7): ADR-0009: Pseudopotential Grid Matching, ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 79 - "ADR-0010: Inelastic Wall Restitution & Phonon Drag"
Cohesion: 0.35
Nodes (10): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+2 more)

### Community 80 - "WebGPU Parity Benchmarks"
Cohesion: 0.10
Nodes (11): WGSL_RENDER_GRID, anchorOf(), farBound(), sharedVacancy(), getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32() (+3 more)

### Community 81 - "PSU Electrode Discovery"
Cohesion: 0.20
Nodes (13): Module `src/sim/psu.ts`, Module `src/sim/scene.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, ElectrodeDiscoveryResult (+5 more)

### Community 82 - "World Settings Modal Mock"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 84 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (40): Module `src/ui/app.ts`, Module `src/ui/share.ts`, MaterialPatch, resolveLoadedSession(), resolveStartupSession(), baselineCache, CanvasDivergenceResult, ElectrodeConfigUIFeedback (+32 more)

### Community 86 - "MockElement"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 87 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 88 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 89 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 90 - "Paint Mode UI Testing"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 91 - "Local Server Script"
Cohesion: 0.13
Nodes (20): Module `src/sim/materials.ts`, DEFAULT_MATERIALS, Material, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus (+12 more)

### Community 92 - "WGSL Electromagnetic Field Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, WGSL_FIELDS

### Community 94 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 95 - "Project Documentation Overview"
Cohesion: 0.14
Nodes (14): Dual-Engine Architecture, WebGPU Compute, Diagnostics & Zero-Readback Render Engine, AI Agents & Contributing Guidelines, Architecture & Documentation Map, Architecture Summary, Classroom LAN Serving & Offline Sharing, CPU Reference Engine, Curated Lessons Curriculum (+6 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 98 - "Object Resource Creation"
Cohesion: 0.08
Nodes (14): 2DEG Fermi Degeneracy Pressure Force, First-Principles Neutral Ohmic Contact Recirculator, Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, Feature Parity Audit & Resolution Matrix, fieldLayout (+6 more)

### Community 99 - "Experiment Presets and State"
Cohesion: 0.07
Nodes (33): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/modals.ts`, On-Rails Multi-Step Storyboard, DEFAULT_RELAX_COUPLING, CanvasDiffState, mountApp (+25 more)

### Community 100 - "Application Specification Design"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 101 - "Mutation Test Runner"
Cohesion: 0.40
Nodes (4): Classification, MutantStatus, MutationPatch, VitestRunResult

### Community 115 - "WGSL Deposit Pipeline"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 119 - "Physical Simulation Principles"
Cohesion: 0.27
Nodes (8): Allowed Liberties (2D, slowed light, pinned nuclei, electron pump), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Bond Rules & Holes as Empty Bond Spots, Voltage Source as Electron Pump, Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude), Payoffs That Must Emerge (wide vs narrow, field before flow, capacitor, inductor, temperature), Stages (1 passive, 2 semiconductors, 3 transistors), World Settings Tuning Before Stand-In Rules

### Community 120 - "World Simulation Specification"
Cohesion: 0.33
Nodes (6): 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding), 4. The simulated world

### Community 122 - "Spatial Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 126 - "Project Quickstart Guide"
Cohesion: 0.40
Nodes (5): Building & Testing, Installation & Setup, Prerequisites, Quickstart, Running the Application

## Knowledge Gaps
- **58 isolated node(s):** `/bin/bash`, `WEBGPU_ERROR_PATTERNS`, `ADR-0014`, `ADR-0020`, `ADR-0012` (+53 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 801 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Physical Feasibility Cases` to `Overlay Electrode Cache`, `Implementation Ladder Scripts`, `World Stability and Lessons`, `GPU Diagnostics Staging`, `scripts`, `0001-slowed-light-speed-yee-maxwell-fdtd.md`, `WebGPU Benchmark Suite`, `DOM Event Management`, `Feasibility Signal Analysis`, `Preset Measurement Tooling`, `Curriculum Experiment Scenes`, `ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks`, `Camera Viewport Navigation`, `Feasibility Case Runner`, `Material Painting Tools`, `Architecture Decisions and Docs`, `Graph Docs Export`, `Particle Force and Push`, `export-graph-docs.ts`, `GPU Stage Pipeline Execution`, `Canvas History and Electrodes`, `Electrode Contact Management`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `PSU Electrode Discovery`, `Workspace State Serialization`, `WebGPU Field Solver Stage`, `Local Server Script`, `WebGPU Valence Bond Stage`, `Object Resource Creation`, `Experiment Presets and State`?**
  _High betweenness centrality (0.235) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `Engine` (e.g. with `Module `feasibility/gpu-parity.ts`` and `Module `scripts/measure.ts``) actually correct?**
  _`Engine` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `/bin/bash`, `WEBGPU_ERROR_PATTERNS`, `ADR-0014` to the rest of the system?**
  _58 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Implementation Ladder Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.09679370840895342 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `World Stability and Lessons` to `GPU Diagnostics Staging`, `scripts`, `0001-slowed-light-speed-yee-maxwell-fdtd.md`, `WebGPU Benchmark Suite`, `DOM Event Management`, `Engine Test Scene Helpers`, `Curriculum Experiment Scenes`, `Camera Viewport Navigation`, `Feasibility Case Runner`, `Material Painting Tools`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Graph Docs Export`, `Particle Force and Push`, `export-graph-docs.ts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Physical Feasibility Cases`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `WebGPU Parity Benchmarks`, `Workspace State Serialization`, `Local Server Script`, `Experiment Presets and State`?**
  _High betweenness centrality (0.099) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `GPU Diagnostics Staging` be split into smaller, more focused modules?**
  _Cohesion score 0.07404426559356136 - nodes in this community are weakly interconnected._