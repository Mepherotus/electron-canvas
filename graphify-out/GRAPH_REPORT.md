# Graph Report - Electron Canvas  (2026-11-05)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2554 nodes · 7444 edges · 136 communities (112 shown, 24 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 833 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `c97637cc`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Brush Painting and Overlays
- Implementation Ladder Scripts
- Band Profile Analytics
- GPU Diagnostics Staging
- Lesson Authoring State
- Authoring DOM Mocks
- Thermostat and Energy Diagnostics
- WebGPU Shader Compilation Constants
- WebGPU Benchmark Suite
- DOM Event Handling
- layout.ts
- UI Modals and Authoring
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Experiment Presets and State
- Grid Rendering Shaders
- Preset Measurement Tooling
- Material Definitions and Properties
- ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks
- Camera Viewport Navigation
- Feasibility Case Runner
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Electrode Pumping and Contacts
- Lesson Parity and Benchmarks
- WGSL Charge Deposit Stage
- WGSL Shader Index (generated)
- Graph Update Pipeline Steps
- Diagnostic Ring Buffer History
- graphify-daemon.mjs
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Architecture Decisions and Docs
- WGSL Index Export Script
- Graph Documentation Export Scripts
- Elephant Pack Generator
- Workspace Pointer Interaction Events
- Scene History and Undo
- GPU Stage Pipeline Execution
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Ammeter Ring Buffer Sampling
- LAN Serving Protocol ADR
- Electromagnetic Field Yee Grid
- Known Inconsistencies & Post-Reset Backlog
- WGSL Syntax Validation
- WGSL Index Exporter
- Mur ABC Boundary Sponge
- GpuState
- appBoxPaint.test.ts
- Application Session Engine Lifecycle
- Bond Shader Bindings
- Simulation Goals and Principles
- Valence Bond Architecture Decisions
- Module Header Auditing
- MockElement
- Poynting Vector Field Power-Law Tone Mapping
- Architecture Specifications and Audits
- Oscilloscope Probes and Instrumentation
- ADR-0010: Inelastic Wall Restitution & Phonon Drag
- Dual-Engine Lockstep ADR
- headless_chrome_debug.sh
- initApp
- Random Sampling Utilities
- World Settings and Stability
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- WGSL Validation and Indexing
- WGSL Common Structs
- Electrode Contact Management
- Dawn Headless Instance Management
- Semantic Graph Automation
- Lesson Experiments and Scenes
- Module Header Contract Auditor
- Pseudopotential and Physics Roadmap
- WGSL Deposit Pipeline
- Covalent Bond Dynamics Simulation
- WebGPU Parity Benchmarks
- Diagnostics and Probe Manager
- World Settings Modal Mock
- Workspace Probe Interaction State
- Workspace State Serialization
- Canvas Viewport Coordinate Transforms
- Feasibility Benchmark Scenes
- Simulation Material Overrides Table
- Measure CLI Argument Parsing
- WebGPU Random Number Generator
- Paint Mode UI Testing
- Particle Push Compute Stage
- Electrode Discovery and Tracking
- Teacher Callouts and Scrubbing UI
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Project Documentation Overview
- Graph Refresh Daemon Script
- Local HTTPS Development Server
- GPU Buffers and Pipelines
- Application Specification Design
- Mutation Test Runner
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Random Number Generation
- Core Physics Subsystem Constraints
- CDP Session Transport
- Physical Simulation Principles
- World Simulation Specification
- Electrode Pump Compute Stage
- Session Metrics and Snapshots
- WebGPU Engine Stepping Pipeline
- Architecture Decision Records
- Vector Field Rendering
- Workspace Input Event Handling
- GPU Diagnostic Reductions ADR
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- Gaussian Band Ammeter ADR
- Valence Slot Anchor Shaders
- Session Controller Management
- DEFAULT_VIEWPORTS
- Maxwell Field FDTD Solver
- PRNG Utilities and Collections

## God Nodes (most connected - your core abstractions)
1. `Engine` - 138 edges
2. `SimulationSession` - 137 edges
3. `MaterialCode` - 104 edges
4. `vitest` - 100 edges
5. `createScene()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `initApp()` - 79 edges
8. `paintRect()` - 75 edges
9. `WebGPUEngine` - 62 edges
10. `siteMaterial()` - 62 edges

## Surprising Connections (you probably didn't know these)
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Module `src/sim/thermostat.ts`` --references--> `applyLangevinThermostat()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/thermostat.ts
- `Module `src/webgpu/wgsl/common.ts`` --references--> `packSimFlags()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/webgpu/layout.ts
- `Module `scripts/export-lessons.ts`` --references--> `exportAllLessonsToDirectory()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/lessonExport.ts
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **GPU-Native Diagnostic Reductions Architecture** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_eulerian_band_integral_ammeter [EXTRACTED 1.00]
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator [EXTRACTED 1.00]
- **Open Rule-vs-Code Contradictions Owned by PHYS Phases** — docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_global_switchopen_gate, docs_known_inconsistencies_contact_edge_localrho_threshold_split, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_0, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Emergent Discrete Physical Mechanisms** — readme_no_autonomous_holes, readme_emergent_electrical_resistance, readme_emergent_self_field_inductance [EXTRACTED 1.00]
- **WebGPU Zero-Readback Compute and Render Pipeline** — docs_architecture_webgpu_compute_diagnostics_engine, docs_architecture_data_flow_and_execution_pipeline, docs_architecture_gpu_native_diagnostics, docs_architecture_zero_readback_rendering [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (136 total, 24 thin omitted)

### Community 0 - "Brush Painting and Overlays"
Cohesion: 0.11
Nodes (41): Module `src/ui/overlay.ts`, Module `src/ui/painter.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+33 more)

### Community 1 - "Implementation Ladder Scripts"
Cohesion: 0.06
Nodes (86): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+78 more)

### Community 2 - "Band Profile Analytics"
Cohesion: 0.18
Nodes (18): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+10 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (59): Module `src/webgpu/layout.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+51 more)

### Community 4 - "Lesson Authoring State"
Cohesion: 0.08
Nodes (9): Curated Curriculum Presets (12 Lessons), GridRect, ExperimentUIProfile, LessonStep, PredictionQuestion, AuthoringAppLike, populateAuthoringModal(), BrushTool (+1 more)

### Community 5 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 6 - "Thermostat and Energy Diagnostics"
Cohesion: 0.19
Nodes (22): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Module `src/webgpu/stages/thermostat.ts`, Functions of `WGSL_THERMOSTAT`, fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower() (+14 more)

### Community 7 - "WebGPU Shader Compilation Constants"
Cohesion: 0.17
Nodes (19): GPU-Native Autonomous Diagnostic Reductions, Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE (+11 more)

### Community 8 - "WebGPU Benchmark Suite"
Cohesion: 0.17
Nodes (13): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+5 more)

### Community 9 - "DOM Event Handling"
Cohesion: 0.05
Nodes (42): Module `src/ui/layers.ts`, Module `src/ui/tooltips.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS (+34 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (54): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+46 more)

### Community 11 - "UI Modals and Authoring"
Cohesion: 0.08
Nodes (4): MaterialPatch, BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (47): ASSERTION_PATTERNS, BACKUP_DIR, buildMutatedFileContent(), classify(), cleanupLockAndBackup(), countOccurrences(), ensureBackup(), excerptAround() (+39 more)

### Community 13 - "Experiment Presets and State"
Cohesion: 0.10
Nodes (22): ADR-0017, Module `src/ui/modals.ts`, CanvasDiffState, mountApp, ensureMaterialEditorDOM(), MATERIAL_EDITOR_LABELS, MaterialEditorAppLike, syncMaterialEditorUI() (+14 more)

### Community 14 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 15 - "Preset Measurement Tooling"
Cohesion: 0.11
Nodes (30): Module `scripts/measure.ts`, getAdapterString(), AppSeedRun, attachCounters(), buildChannels(), buildExtraCpuChannels(), Channel, ChannelStats (+22 more)

### Community 16 - "Material Definitions and Properties"
Cohesion: 0.11
Nodes (20): Module `src/sim/scene.ts`, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator (+12 more)

### Community 17 - "ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks"
Cohesion: 0.09
Nodes (19): relaxDirichletPhi(), initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines() (+11 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.14
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "Feasibility Case Runner"
Cohesion: 0.13
Nodes (29): Module `feasibility/analysis.ts`, Module `feasibility/harness.ts`, Module `feasibility/types.ts`, detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement() (+21 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.06
Nodes (36): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+28 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Electrode Pumping and Contacts"
Cohesion: 0.22
Nodes (4): Capacitive Insulated Gate Detection & Exclusion, Module `src/sim/pump.ts`, ContactSite, ElectronPump

### Community 23 - "Lesson Parity and Benchmarks"
Cohesion: 0.13
Nodes (13): allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry, interactivePresets, KNOWN_GAPS, LessonParityArtifact (+5 more)

### Community 24 - "WGSL Charge Deposit Stage"
Cohesion: 0.24
Nodes (22): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, computeVacancyCentroidX(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon(), populate() (+14 more)

### Community 25 - "WGSL Shader Index (generated)"
Cohesion: 0.40
Nodes (5): Teacher Lesson Authoring UI, Experiment Encoded in Link (no server data), Pause-to-Edit with Switch/Source Exception, Core Learning Loop (edit, predict, Run, compare), Experiments & Progressive Disclosure

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.17
Nodes (20): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+12 more)

### Community 27 - "Diagnostic Ring Buffer History"
Cohesion: 0.29
Nodes (18): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+10 more)

### Community 28 - "graphify-daemon.mjs"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.11
Nodes (16): FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv(), makeTmpRepo(), REPO_ROOT (+8 more)

### Community 31 - "Architecture Decisions and Docs"
Cohesion: 0.15
Nodes (11): ADR-0005: Holes as Valence Bond Vacancies, ADR-0008: Deterministic AtomicMin Bond Arbitration, ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, vitest.gpu.config singleFork + basic reporter, ADR-0013: Spatial Band Ammeter Averaging, ADR-0015: 1-Second Stationary Hover Tooltips, Centralized UI_STRINGS Tooltip Dictionary, Non-Blocking Double-Buffered Staging Ring (+3 more)

### Community 32 - "WGSL Index Export Script"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 33 - "Graph Documentation Export Scripts"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 34 - "Elephant Pack Generator"
Cohesion: 0.18
Nodes (8): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), FakeHarnessOptions

### Community 35 - "Workspace Pointer Interaction Events"
Cohesion: 0.09
Nodes (15): ADR-0014, Module `src/ui/workspaceEvents.ts`, ALL_STAMP_IDS, hitTestElectrode(), ArbiterMode, attachWorkspaceEvents(), cancelActiveStroke(), restoreRightClickOverrides() (+7 more)

### Community 36 - "Scene History and Undo"
Cohesion: 0.11
Nodes (3): Module `src/ui/history.ts`, SceneHistoryStack, flipBatteryPolarity()

### Community 37 - "GPU Stage Pipeline Execution"
Cohesion: 0.11
Nodes (25): Module `feasibility/gpu-parity.ts`, Module `feasibility/progress.ts`, Module `src/sim/engine.ts`, runWarmup(), runWarmup(), runWarmup(), runCapacitor(), runWarmup() (+17 more)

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

### Community 42 - "Ammeter Ring Buffer Sampling"
Cohesion: 0.33
Nodes (4): Module `src/sim/world.ts`, StabilityReport, WorldSettings, WorldSettingsAppLike

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Electromagnetic Field Yee Grid"
Cohesion: 0.33
Nodes (4): GpuParityResult, FeasibilityParityGap, KNOWN_GAPS, OBSERVABLE_NAMES

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (17): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+9 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.12
Nodes (14): ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, 4-Cell Quadratic Outer Bz Sponge, Rejected Alternatives (Do Not Repeat), ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits (+6 more)

### Community 49 - "GpuState"
Cohesion: 0.15
Nodes (13): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 5.1 Curated Curriculum Presets (`src/ui/experiments.ts`), 5.2 Teacher Lesson Authoring UI (`#dialog-author-lesson`), 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), 5. Curated Curriculum Presets & Teacher Lesson Authoring, Data Flow & Execution Pipeline (9-Stage Full Step) (+5 more)

### Community 50 - "appBoxPaint.test.ts"
Cohesion: 0.31
Nodes (9): Emergent Field-Effect Gating & MOSFET Inversion, Extrinsic Doping & Valence Hopping, Inductive Back-EMF & Symmetric Open-Switch Barrier, Lattice-Coupled Resistance (Phonon Scattering), No Hole Particles (Holes as Bond Vacancies), Emergent Electrical Resistance, Emergent Self-Field Inductance, Emergent Solid-State Physics (+1 more)

### Community 51 - "Application Session Engine Lifecycle"
Cohesion: 0.13
Nodes (5): replayLessonSteps(), runAppSeed(), SimulationController, makeController(), runSingleReplay()

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.12
Nodes (16): Bindings of `WGSL_FIELDS`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIELDS`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+8 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.18
Nodes (11): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 6. How it gets made, 7. Stages, 8. Changes to existing project guidance, 9. Left to the builder, Anti-goals (a failure even if it technically works) (+3 more)

### Community 54 - "Valence Bond Architecture Decisions"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 56 - "MockElement"
Cohesion: 0.14
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Oscilloscope Probes and Instrumentation"
Cohesion: 0.08
Nodes (33): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Closed-Switch Voltmeter Branch Predicate and Shared Quadrature, Eulerian Band Integral Ammeter Reduction, Dual-Axis DSO Oscilloscope & Probe Diagnostics, Module `src/ui/probes.ts`, frame() (+25 more)

### Community 60 - "ADR-0010: Inelastic Wall Restitution & Phonon Drag"
Cohesion: 0.10
Nodes (32): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module `bench/node.ts`, Module `bench/run.ts` (+24 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.18
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "headless_chrome_debug.sh"
Cohesion: 0.17
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 65 - "World Settings and Stability"
Cohesion: 0.14
Nodes (15): vitest, solvePoissonInit(), checkStability(), DEFAULT_FERMI_PRESSURE, DEFAULT_RELAX_COUPLING, DEFAULT_WORLD, StabilityError, chargeOf() (+7 more)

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

### Community 70 - "WGSL Validation and Indexing"
Cohesion: 0.21
Nodes (9): Module `scripts/wgsl-check.ts`, WgslModule, affectedModules(), checkWgsl(), composeWgsl(), main(), ADR-0012, WgslCheckError (+1 more)

### Community 71 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 72 - "Electrode Contact Management"
Cohesion: 0.09
Nodes (20): First-Principles Neutral Ohmic Contact Recirculator, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, CPU/GPU Contact-Edge localRho Threshold Split, Dead relaxCoupling World Setting (+12 more)

### Community 73 - "Dawn Headless Instance Management"
Cohesion: 0.40
Nodes (5): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 74 - "Semantic Graph Automation"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 75 - "Lesson Experiments and Scenes"
Cohesion: 0.09
Nodes (42): Module `src/ui/experiments.ts`, result, regionTemperature(), createScene(), paintRect(), CANONICAL_LESSON_WORLD, buildF1LoopScene(), buildF1Scene() (+34 more)

### Community 76 - "Module Header Contract Auditor"
Cohesion: 0.29
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 77 - "Pseudopotential and Physics Roadmap"
Cohesion: 0.15
Nodes (7): ADR-0009: Pseudopotential Grid Matching, ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "WGSL Deposit Pipeline"
Cohesion: 0.46
Nodes (4): main(), Module `src/webgpu/device.ts`, requestSimDevice(), WebGpuUnavailableError

### Community 79 - "Covalent Bond Dynamics Simulation"
Cohesion: 0.15
Nodes (26): Module `src/sim/bondDynamics.ts`, Module `src/webgpu/stages/push.ts`, Functions of `WGSL_BOND_HELPERS`, applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc (+18 more)

### Community 80 - "WebGPU Parity Benchmarks"
Cohesion: 0.11
Nodes (12): WebGPUEngine, unpackSimParams(), WGSL_RENDER_GRID, anchorOf(), farBound(), getTestDevice(), releaseTestDevice(), maxAbsDiff() (+4 more)

### Community 82 - "World Settings Modal Mock"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 84 - "Workspace State Serialization"
Cohesion: 0.10
Nodes (34): Module `src/ui/app.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, Curated Lessons Curriculum, resolveLoadedSession(), resolveStartupSession(), ExperimentPreset, exportLessonPresetToJson() (+26 more)

### Community 85 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.20
Nodes (11): gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing, Teacher Drawer Column (+3 more)

### Community 86 - "Feasibility Benchmark Scenes"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 87 - "Simulation Material Overrides Table"
Cohesion: 0.30
Nodes (12): Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, f7Case, MaterialOverrides, withMaterialOverrides(), applySetArg(), CliOptions, getEngineCommit() (+4 more)

### Community 88 - "Measure CLI Argument Parsing"
Cohesion: 0.33
Nodes (11): parseCoords(), parseMaterial(), parseMaterialName(), parseMeasureArgs(), parseNumber(), parseNumberList(), parsePaint(), parseSeeds() (+3 more)

### Community 89 - "WebGPU Random Number Generator"
Cohesion: 0.26
Nodes (11): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+3 more)

### Community 90 - "Paint Mode UI Testing"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 91 - "Particle Push Compute Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 92 - "Electrode Discovery and Tracking"
Cohesion: 0.09
Nodes (28): Module `src/sim/psu.ts`, Canvas Diff & Staleness Tracking, DEFAULT_MATERIALS, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS (+20 more)

### Community 93 - "Teacher Callouts and Scrubbing UI"
Cohesion: 0.15
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 94 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 95 - "Project Documentation Overview"
Cohesion: 0.13
Nodes (15): AI Agents & Contributing Guidelines, Architecture & Documentation Map, Architecture Summary, Building & Testing, Classroom LAN Serving & Offline Sharing, Electron Canvas, Installation & Setup, Interactive Didactic Instruments (+7 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Local HTTPS Development Server"
Cohesion: 0.67
Nodes (3): Module `src/sim/materials.ts`, Material, updateMaterialSpec()

### Community 98 - "GPU Buffers and Pipelines"
Cohesion: 0.07
Nodes (11): WebGPU Compute, Diagnostics & Zero-Readback Render Engine, Module `src/webgpu/stages/bonds.ts`, Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, fieldLayout, SimParamsValues, BondStage, DepositStage (+3 more)

### Community 100 - "Application Specification Design"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 101 - "Mutation Test Runner"
Cohesion: 0.40
Nodes (4): Classification, MutantStatus, MutationPatch, VitestRunResult

### Community 115 - "Random Number Generation"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 117 - "Core Physics Subsystem Constraints"
Cohesion: 0.25
Nodes (8): 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope, 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, 4. Subsystem Invariants & Core Constraints

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 119 - "Physical Simulation Principles"
Cohesion: 0.27
Nodes (8): Allowed Liberties (2D, slowed light, pinned nuclei, electron pump), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Bond Rules & Holes as Empty Bond Spots, Voltage Source as Electron Pump, Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude), Payoffs That Must Emerge (wide vs narrow, field before flow, capacitor, inductor, temperature), Stages (1 passive, 2 semiconductors, 3 transistors), World Settings Tuning Before Stand-In Rules

### Community 120 - "World Simulation Specification"
Cohesion: 0.33
Nodes (6): 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding), 4. The simulated world

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Session Metrics and Snapshots"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), runFrames(), ADR-0012

### Community 123 - "WebGPU Engine Stepping Pipeline"
Cohesion: 0.09
Nodes (6): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, GpuStage, StageName, buildPumpAux(), GpuBuffers

### Community 124 - "Architecture Decision Records"
Cohesion: 0.40
Nodes (5): ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 125 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 126 - "Workspace Input Event Handling"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 127 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 129 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 130 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Valence Slot Anchor Shaders"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`

### Community 136 - "Session Controller Management"
Cohesion: 0.18
Nodes (4): Module `src/ui/sessionController.ts`, resetMaterialsToDefault(), buildGpuWarmupHooks(), resizeSceneNonDestructive()

### Community 143 - "Maxwell Field FDTD Solver"
Cohesion: 0.07
Nodes (22): Dual-Engine Architecture, Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts`, Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18` (+14 more)

### Community 144 - "PRNG Utilities and Collections"
Cohesion: 0.10
Nodes (13): Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, CrossingCounter, EDGE_EPS, MAX_FREE_ELECTRON_SPEED, ElectronBoundState, Bound, Free (+5 more)

## Knowledge Gaps
- **68 isolated node(s):** `/bin/bash`, `WEBGPU_ERROR_PATTERNS`, `ADR-0012`, `ADR-0017`, `DEFAULT_VIEWPORTS` (+63 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 859 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `ADR-0010: Inelastic Wall Restitution & Phonon Drag` to `Brush Painting and Overlays`, `Implementation Ladder Scripts`, `Band Profile Analytics`, `GPU Diagnostics Staging`, `Thermostat and Energy Diagnostics`, `WebGPU Shader Compilation Constants`, `Session Controller Management`, `DOM Event Handling`, `Experiment Presets and State`, `Preset Measurement Tooling`, `Maxwell Field FDTD Solver`, `PRNG Utilities and Collections`, `Material Definitions and Properties`, `Feasibility Case Runner`, `Camera Viewport Navigation`, `Electrode Pumping and Contacts`, `WGSL Charge Deposit Stage`, `Diagnostic Ring Buffer History`, `Architecture Decisions and Docs`, `WGSL Index Export Script`, `Graph Documentation Export Scripts`, `Workspace Pointer Interaction Events`, `Scene History and Undo`, `GPU Stage Pipeline Execution`, `Ammeter Ring Buffer Sampling`, `Oscilloscope Probes and Instrumentation`, `Random Sampling Utilities`, `WGSL Validation and Indexing`, `Lesson Experiments and Scenes`, `Module Header Contract Auditor`, `WGSL Deposit Pipeline`, `Covalent Bond Dynamics Simulation`, `Workspace State Serialization`, `Simulation Material Overrides Table`, `WebGPU Random Number Generator`, `Electrode Discovery and Tracking`, `Teacher Callouts and Scrubbing UI`, `Local HTTPS Development Server`, `GPU Buffers and Pipelines`, `Random Number Generation`, `WebGPU Engine Stepping Pipeline`?**
  _High betweenness centrality (0.205) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `Engine` (e.g. with `Module `feasibility/gpu-parity.ts`` and `Module `scripts/measure.ts``) actually correct?**
  _`Engine` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `/bin/bash`, `WEBGPU_ERROR_PATTERNS`, `ADR-0012` to the rest of the system?**
  _68 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Brush Painting and Overlays` be split into smaller, more focused modules?**
  _Cohesion score 0.11436170212765957 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `World Settings and Stability` to `Brush Painting and Overlays`, `Implementation Ladder Scripts`, `Band Profile Analytics`, `GPU Diagnostics Staging`, `Thermostat and Energy Diagnostics`, `WebGPU Shader Compilation Constants`, `DOM Event Handling`, `Experiment Presets and State`, `Preset Measurement Tooling`, `PRNG Utilities and Collections`, `Material Definitions and Properties`, `Camera Viewport Navigation`, `Feasibility Case Runner`, `Lesson Parity and Benchmarks`, `Diagnostic Ring Buffer History`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Graph Documentation Export Scripts`, `Elephant Pack Generator`, `Workspace Pointer Interaction Events`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Electromagnetic Field Yee Grid`, `Oscilloscope Probes and Instrumentation`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `WGSL Validation and Indexing`, `Lesson Experiments and Scenes`, `Module Header Contract Auditor`, `WGSL Deposit Pipeline`, `Covalent Bond Dynamics Simulation`, `WebGPU Parity Benchmarks`, `Workspace State Serialization`, `Simulation Material Overrides Table`, `WebGPU Random Number Generator`, `Teacher Callouts and Scrubbing UI`, `Random Number Generation`, `Session Metrics and Snapshots`?**
  _High betweenness centrality (0.117) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `Implementation Ladder Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.06466916354556804 - nodes in this community are weakly interconnected._