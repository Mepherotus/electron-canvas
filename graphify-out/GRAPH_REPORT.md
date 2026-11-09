# Graph Report - Electron Canvas  (2026-11-09)

## Corpus Check
- 242 files · ~406,930 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2712 nodes · 7724 edges · 166 communities (108 shown, 58 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 829 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `faa4f8b2`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Ladder DAG Validation
- Buffer and Resource Lifecycle
- Semantic Graph Automation
- GPU Diagnostics Staging
- Graph Documentation Export
- Simulation Engine Execution
- Probe and Tool Interaction
- Stroke and History Management
- UI Canvas Painter
- Camera Viewport Navigation
- layout.ts
- ADR-0021 GPU Engine Architecture
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Elephant Context Packaging
- Simulation Session Controller
- sim/engine.ts
- Lesson Scene Builders
- UI Overlay and Probes
- Teacher Steps and Callouts
- Feasibility Benchmark Cases
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Lesson Authoring and Experiments
- Ladder DAG Orchestration
- Particle Storage and Distributions
- WGSL Common Structs
- Graph Update Pipeline Steps
- Materials and Electrode UI
- Graph Daemon Configuration
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Electrode Voltage Controller
- Agent Repo Tools Registry
- WGSL Validation Tooling
- Probe Rings and Sampling
- UI Modals and Authoring
- Graph Documentation Export Scripts
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Fake GPU Engine Testing
- LAN Serving Protocol ADR
- Ladder Workflow CLI
- Known Inconsistencies & Post-Reset Backlog
- Benchmark and Measurement Runners
- WGSL Field Evolution Stage
- Mur ABC Boundary Sponge
- GpuState
- MaterialCode
- Workspace State Serialization
- Bond Shader Bindings
- Simulation Goals and Principles
- Diagnostic Counters and Sampling
- Elephant Pack Generator
- MockElement
- DOM Event Management
- Architecture Specifications and Audits
- Audit Artifact Generation
- Workspace Controls and Configuration
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- Maxwell Field Grid Evolution
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- Lesson Experiment Definitions
- BondStage
- Bond Topology and Boundaries
- WGSL Syntax Validation
- WGSL Index Export Scripts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Lesson Guidance and Profile
- renderer.ts
- advanceClock
- Module Header Audit Scripts
- ADR-0021: GPU-Only Architecture and CPU Solver Retirement
- FieldStage
- ADR-0021 GPU-Only Architecture
- DepositStage
- Diagnostic Ring Buffer History
- Feasibility Analysis and Contracts
- `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`
- Vector Field Rendering
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- MaterialPatch
- CONFIG
- Grid Field Indexing
- Shared Schema and Setup
- Project Documentation Overview
- Graph Refresh Daemon Script
- GPU Session Process Management
- WGSL Bond Freeing Shader
- Lesson Manifest Definitions
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Verification and Oracle Hierarchy
- Architecture Decisions and Docs
- CDP Session Transport
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Poynting Vector Field Tone Mapping
- Architecture Decision Records
- Capacitive Insulated Gate
- Curated Curriculum Presets and Authoring
- Fermi Degeneracy Physics Verification
- Goldfish Review Guards
- Physical Simulation Mechanisms
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Slowed Light Speed Yee FDTD
- GPU Snapshot Evaluators
- DEFAULT_VIEWPORTS
- Two-Tier Physics Test Strategy
- Global switchOpen Gate
- Light Courant Condition
- Discrete Charge Continuity
- Voltage-Scaled Recirculation Window
- Conduction Electron Delocalization
- 4-Cell Outer Magnetic Sponge
- resolveWorldSettings Helper
- Retained TypeScript Schema and Setup Layer
- Lossless Lesson State Sharing
- WebGPU Renderer Subsystem
- Resolved Inconsistencies October 2026
- LLM Preset Catalog
- Interactive Didactic Instruments
- DOM Mocking and Modals
- Authoring DOM Mocks
- Canvas Viewport Coordinate Transforms
- WGSL Charge Deposition Stage

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 144 edges
2. `vitest` - 109 edges
3. `MaterialCode` - 106 edges
4. `Engine` - 86 edges
5. `initApp()` - 86 edges
6. `Module Contracts Index (generated)` - 85 edges
7. `createScene()` - 83 edges
8. `paintRect()` - 77 edges
9. `WebGPUEngine` - 76 edges
10. `siteMaterial()` - 59 edges

## Surprising Connections (you probably didn't know these)
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Consequences & Invariants` --references--> `Engine`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/sim/engine.ts
- `Module `src/sim/thermostat.ts`` --references--> `applyLangevinThermostat()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/thermostat.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Open Physics Gaps and Verification Targets** — docs_known_inconsistencies_sec2_4_open_issues, docs_known_inconsistencies_inductor_flyback_open_issue, docs_known_inconsistencies_dielectric_leakage_open_issue, docs_known_inconsistencies_lesson_heating_generation, docs_known_inconsistencies_temperature_stability_floor, docs_known_inconsistencies_dead_relaxcoupling, docs_known_inconsistencies_lesson_parity_known_gaps, docs_known_inconsistencies_feasibility_physics_targets, docs_known_inconsistencies_tier1_f1_width_scaling, docs_known_inconsistencies_tier1_f6_1_energy_conservation [EXTRACTED 1.00]
- **Pre-Release Publication and Portability Tasks** — docs_known_inconsistencies_3_portability_publication_backlog, docs_known_inconsistencies_d1_relative_mcp_paths, docs_known_inconsistencies_d3_agpl_compliance, docs_known_inconsistencies_d4_git_author_metadata, docs_known_inconsistencies_d5_github_prereset_residue [EXTRACTED 1.00]
- **Resolved Physics and Engine Inconsistencies** — docs_known_inconsistencies_1_resolved_inconsistencies_october_2026, docs_known_inconsistencies_uploadphi_interior_overwrite, docs_known_inconsistencies_step0_uninitialized_contactshielded, docs_known_inconsistencies_psu_wiresnatching_topology_sniffing, docs_known_inconsistencies_nonconservative_bond_capture_hopping, docs_known_inconsistencies_uncancelled_fr_reaction_forces, docs_known_inconsistencies_magic_float_coreradius_branching, docs_known_inconsistencies_duplicated_agent_rules_stale_headers, docs_known_inconsistencies_inductive_flyback_damping, docs_known_inconsistencies_lesson_cellpatches_overwriting_particles [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Zero-Readback Diagnostic Pipeline** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_amendment_october_2026 [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **GPU-Only Architecture Migration** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_adr_0021_gpu_only_architecture_and_cpu_solver_retirement, docs_architecture_single_engine_webgpu [INFERRED 0.95]
- **Simulation Verification Strategy** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_testing, docs_architecture_snapshot_evaluators [INFERRED 0.95]

## Communities (166 total, 58 thin omitted)

### Community 0 - "Ladder DAG Validation"
Cohesion: 0.08
Nodes (50): Module `scripts/elephant-pack.ts`, ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), applyCustomStatus(), applyDoneStatus() (+42 more)

### Community 1 - "Buffer and Resource Lifecycle"
Cohesion: 0.06
Nodes (24): Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/thermostat.ts`, Module `src/webgpu/state.ts`, SimState, GpuWarmupHookContext, SimulationControllerOptions, GpuStage (+16 more)

### Community 2 - "Semantic Graph Automation"
Cohesion: 0.08
Nodes (35): ADAPTERS, cdpCall(), chromeArguments(), parseSessionArgs(), profileFor(), queryVendor(), realDeps, runSession() (+27 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (58): Module `src/webgpu/layout.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+50 more)

### Community 4 - "Graph Documentation Export"
Cohesion: 0.13
Nodes (22): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+14 more)

### Community 5 - "Simulation Engine Execution"
Cohesion: 0.11
Nodes (5): Decision, Module `src/sim/engine.ts`, EnergyBreakdown, Engine, ContactSite

### Community 6 - "Probe and Tool Interaction"
Cohesion: 0.09
Nodes (19): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle() (+11 more)

### Community 7 - "Stroke and History Management"
Cohesion: 0.15
Nodes (10): Module `src/ui/history.ts`, Module `src/ui/lessonExport.ts`, ElectrodeConfig, ExperimentPreset, LessonStep, CanvasSnapshot, SceneHistoryStack, Probe (+2 more)

### Community 8 - "UI Canvas Painter"
Cohesion: 0.21
Nodes (20): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BrushFootprint, BrushId, brushToMaterial(), BrushTool (+12 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.09
Nodes (34): vitest, buildSimState(), hasInsulatedGate(), setGateVoltage(), syncElectrodes(), CANONICAL_LESSON_WORLD, unpackSimParams(), WGSL_PUSH (+26 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.05
Nodes (73): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+65 more)

### Community 13 - "Elephant Context Packaging"
Cohesion: 0.14
Nodes (30): buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+22 more)

### Community 14 - "Simulation Session Controller"
Cohesion: 0.10
Nodes (15): Module `src/ui/sessionController.ts`, replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), buildGpuWarmupHooks(), resizeSceneNonDestructive(), SimulationController (+7 more)

### Community 15 - "sim/engine.ts"
Cohesion: 0.18
Nodes (16): Module `feasibility/types.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, relaxDirichletPhi(), solvePoissonInit(), syncElectrodesFromSourceVoltage(), initSimState(), checkStability() (+8 more)

### Community 16 - "Lesson Scene Builders"
Cohesion: 0.11
Nodes (32): createScene(), paintRect(), buildF1LoopScene(), buildF1Scene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene(), buildF7bScene() (+24 more)

### Community 17 - "UI Overlay and Probes"
Cohesion: 0.16
Nodes (21): Module `src/ui/overlay.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache (+13 more)

### Community 18 - "Teacher Steps and Callouts"
Cohesion: 0.25
Nodes (4): ScreenRect, LayoutProbeBadgesOptions, CalloutPlacementInput, StoryboardUI

### Community 19 - "Feasibility Benchmark Cases"
Cohesion: 0.07
Nodes (28): Module `bench/browser.ts`, Module Contracts Index (generated), Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts`, Module `feasibility/cases/f7-silicon-temperature.ts` (+20 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (48): scripts, audit:export, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome (+40 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Lesson Authoring and Experiments"
Cohesion: 0.12
Nodes (29): ADR-0017, Module `src/ui/modals.ts`, Module `src/ui/storyboard.ts`, CanvasDiffState, mountApp, PredictionQuestion, ensureMaterialEditorDOM(), MATERIAL_EDITOR_LABELS (+21 more)

### Community 23 - "Ladder DAG Orchestration"
Cohesion: 0.17
Nodes (27): Module `scripts/ladder.ts`, checkHandoff(), exportPhaseSlice(), formatBriefEnvelope(), formatGoldfishPrompt(), formatHandoff(), formatPhaseBody(), formatPromptEnvelope() (+19 more)

### Community 24 - "Particle Storage and Distributions"
Cohesion: 0.16
Nodes (6): Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, Electrons, Nuclei, Rng, applyLangevinThermostat()

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Materials and Electrode UI"
Cohesion: 0.09
Nodes (27): Module `src/sim/materials.ts`, DEFAULT_MATERIALS, Material, updateMaterialSpec(), getGateVoltage(), setSource(), setSurroundingsTemperature(), setSwitchOpen() (+19 more)

### Community 28 - "Graph Daemon Configuration"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.09
Nodes (22): pruneGeneratedSemantic(), pruneIgnoredSources(), ForbiddenImportRule, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS (+14 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electrode Voltage Controller"
Cohesion: 0.12
Nodes (15): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, EDGE_DIRS, ElectrodeDiscoveryResult, evaluateElectrodeVoltage() (+7 more)

### Community 33 - "Agent Repo Tools Registry"
Cohesion: 0.08
Nodes (15): appendAudit(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), hookCall(), isOwnSpill(), ladderTool(), main() (+7 more)

### Community 34 - "WGSL Validation Tooling"
Cohesion: 0.18
Nodes (18): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+10 more)

### Community 35 - "Probe Rings and Sampling"
Cohesion: 0.09
Nodes (26): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, AMMETER_PALETTE, AmmeterProbe, clamp(), computeAveragedSeries() (+18 more)

### Community 37 - "Graph Documentation Export Scripts"
Cohesion: 0.14
Nodes (19): Module `scripts/wgsl-check.ts`, webgpu@^0.6.2, webgpu, collectWgslModules(), main(), WgslModule, affectedModules(), checkWgsl() (+11 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.10
Nodes (22): name, runs-on, steps, timeout-minutes, name, runs-on, steps, timeout-minutes (+14 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.14
Nodes (18): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74 (+10 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "Fake GPU Engine Testing"
Cohesion: 0.18
Nodes (8): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), ADR-0012, createFakeGpuEngine(), FakeDiagnosticsResult, FakeGpuEngine, FakeGpuEngineOptions

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Ladder Workflow CLI"
Cohesion: 0.05
Nodes (41): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, D1: Relative MCP Paths in Config, D3: Licence & AGPL-3.0 Compliance, D4: Git Author Metadata (+33 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "Benchmark and Measurement Runners"
Cohesion: 0.05
Nodes (58): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+50 more)

### Community 47 - "WGSL Field Evolution Stage"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "MaterialCode"
Cohesion: 0.10
Nodes (29): Module `src/webgpu/evaluators.ts`, BondTopology, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+21 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.10
Nodes (35): Module `src/ui/app.ts`, Module `src/ui/share.ts`, applyPatchMaterials(), resolvePatchMaterial(), applyGridResize(), resolveLoadedSession(), resolveStartupSession(), syncCanvasDiffBadge() (+27 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.11
Nodes (17): Bindings of `WGSL_BONDS`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+9 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "Diagnostic Counters and Sampling"
Cohesion: 0.17
Nodes (19): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower() (+11 more)

### Community 55 - "Elephant Pack Generator"
Cohesion: 0.19
Nodes (8): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), FakeHarnessOptions

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event Management"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.19
Nodes (22): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+14 more)

### Community 60 - "Workspace Controls and Configuration"
Cohesion: 0.08
Nodes (20): Module `bench/cpu-step.ts`, refreshElectrodes(), initApp(), fitCameraToSafeRect(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines() (+12 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "Maxwell Field Grid Evolution"
Cohesion: 0.12
Nodes (21): Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity(), scratchBarSx (+13 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.16
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, packSimParams(), packStepState(), FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

### Community 66 - "Boundary Damping and Thermostat"
Cohesion: 0.29
Nodes (7): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 67 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 68 - "measure.ts"
Cohesion: 0.40
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 69 - "High DPI Canvas Clamping"
Cohesion: 0.18
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 70 - "Mutation Precheck Runner"
Cohesion: 0.29
Nodes (6): MutationPatch, MutationPrecheckConfig, PrecheckMutant, PrecheckOptions, PrecheckReport, QuarantineRule

### Community 71 - "Lesson Experiment Definitions"
Cohesion: 0.17
Nodes (13): Module `src/ui/experiments.ts`, result, CellPatch, ElectrodeStepOverride, ExperimentDefinition, getExperimentById(), LessonCallout, STAGE1_EXPERIMENTS (+5 more)

### Community 73 - "Bond Topology and Boundaries"
Cohesion: 0.11
Nodes (46): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/scene.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, applyCapture(), applyFreeing() (+38 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "WGSL Index Export Scripts"
Cohesion: 0.21
Nodes (12): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT, SRC_DIR (+4 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.11
Nodes (13): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (November 2026) — Documentation Audit, Amendment (November 2026) — CPU Solver Retirement, Amendment (November 2026) — One Probe Estimator and Settled Diagnostics, Amendment (November 2026) — Voltmeter Branch Predicate and Sample Count, Amendment (October 2026), Consequences & Invariants, Context (+5 more)

### Community 78 - "Lesson Guidance and Profile"
Cohesion: 0.07
Nodes (5): GridRect, ExperimentUIProfile, AuthoringAppLike, populateAuthoringModal(), SimulationSession

### Community 79 - "renderer.ts"
Cohesion: 0.23
Nodes (15): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+7 more)

### Community 81 - "Module Header Audit Scripts"
Cohesion: 0.31
Nodes (9): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+1 more)

### Community 82 - "ADR-0021: GPU-Only Architecture and CPU Solver Retirement"
Cohesion: 0.33
Nodes (6): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged), Single-Engine WebGPU Architecture

### Community 86 - "Diagnostic Ring Buffer History"
Cohesion: 0.24
Nodes (20): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+12 more)

### Community 87 - "Feasibility Analysis and Contracts"
Cohesion: 0.11
Nodes (18): Module `feasibility/analysis.ts`, allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelContractSummary, InductorTransientSummary, interactivePresets, KNOWN_GAP_RESTATEMENTS, LessonContractsArtifact (+10 more)

### Community 88 - "`WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`

### Community 89 - "Vector Field Rendering"
Cohesion: 0.20
Nodes (9): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`, WGSL_RENDER_PARTICLES (+1 more)

### Community 90 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 93 - "Grid Field Indexing"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "GPU Session Process Management"
Cohesion: 0.18
Nodes (3): SessionDeps, SessionOptions, SessionVersion

### Community 98 - "WGSL Bond Freeing Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 100 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.18
Nodes (9): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter, Amendment (November 2026) — One-Shot Live-State Read Before Lesson Patch (+1 more)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.36
Nodes (3): ADR-0013: Spatial Band Ammeter Averaging, Electron Canvas System Overview, Electron Canvas LLM Context Index

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 123 - "Poynting Vector Field Tone Mapping"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 129 - "Fermi Degeneracy Physics Verification"
Cohesion: 0.50
Nodes (4): Fermi Degeneracy Oracle, Exact Discrete Charge Conservation, 2DEG Fermi Degeneracy Pressure Force, WebGPU Compute and Diagnostics Subsystem

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 173 - "DOM Mocking and Modals"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 174 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 176 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 179 - "WGSL Charge Deposition Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

## Knowledge Gaps
- **110 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+105 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 980 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **58 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Feasibility Benchmark Cases` to `Ladder DAG Validation`, `Buffer and Resource Lifecycle`, `GPU Diagnostics Staging`, `Graph Documentation Export`, `Simulation Engine Execution`, `Probe and Tool Interaction`, `Stroke and History Management`, `UI Canvas Painter`, `Camera Viewport Navigation`, `Simulation Session Controller`, `sim/engine.ts`, `UI Overlay and Probes`, `Lesson Authoring and Experiments`, `Ladder DAG Orchestration`, `Particle Storage and Distributions`, `Materials and Electrode UI`, `Electrode Voltage Controller`, `WGSL Validation Tooling`, `Probe Rings and Sampling`, `Graph Documentation Export Scripts`, `Benchmark and Measurement Runners`, `MaterialCode`, `Workspace State Serialization`, `Diagnostic Counters and Sampling`, `DOM Event Management`, `Workspace Controls and Configuration`, `Maxwell Field Grid Evolution`, `WebGPU Shader Compilation Constants`, `Lesson Experiment Definitions`, `Bond Topology and Boundaries`, `WGSL Index Export Scripts`, `renderer.ts`, `Module Header Audit Scripts`, `FieldStage`, `DepositStage`, `Diagnostic Ring Buffer History`, `Feasibility Analysis and Contracts`, `Grid Field Indexing`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.164) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _110 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder DAG Validation` be split into smaller, more focused modules?**
  _Cohesion score 0.08490566037735849 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Semantic Graph Automation`, `GPU Diagnostics Staging`, `Graph Documentation Export`, `Probe and Tool Interaction`, `Stroke and History Management`, `UI Canvas Painter`, `Camera Viewport Navigation`, `ADR-0006: Relaxed Potential & Non-Stalling PSU`, `sim/engine.ts`, `Lesson Scene Builders`, `UI Overlay and Probes`, `Ladder DAG Orchestration`, `Particle Storage and Distributions`, `Materials and Electrode UI`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Agent Repo Tools Registry`, `WGSL Validation Tooling`, `Probe Rings and Sampling`, `Graph Documentation Export Scripts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Fake GPU Engine Testing`, `Benchmark and Measurement Runners`, `MaterialCode`, `Workspace State Serialization`, `Diagnostic Counters and Sampling`, `Elephant Pack Generator`, `DOM Event Management`, `Maxwell Field Grid Evolution`, `WebGPU Shader Compilation Constants`, `Lesson Experiment Definitions`, `Bond Topology and Boundaries`, `renderer.ts`, `Module Header Audit Scripts`, `Diagnostic Ring Buffer History`, `Feasibility Analysis and Contracts`, `Grid Field Indexing`?**
  _High betweenness centrality (0.122) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Buffer and Resource Lifecycle` be split into smaller, more focused modules?**
  _Cohesion score 0.055900621118012424 - nodes in this community are weakly interconnected._