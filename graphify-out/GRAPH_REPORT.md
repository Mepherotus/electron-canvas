# Graph Report - Electron Canvas  (2026-11-06)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2616 nodes · 7526 edges · 171 communities (119 shown, 52 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 855 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `7f13b47c`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Chrome GPU Session Harness
- Ladder Workflow CLI
- Diagnostic Ring Buffer History
- GPU Diagnostics Staging
- Graph Documentation Export Scripts
- Simulation World Presets
- Lesson Authoring State
- WebGPU Shader Compilation Constants
- Brush Painting and Overlays
- DOM Event Handling
- layout.ts
- UI Modals and Authoring
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Teacher Callouts and Scrubbing UI
- Canvas History and Strokes
- Preset Measurement Tooling
- Material Definitions and Properties
- Thermostat and Energy Diagnostics
- Camera Viewport Navigation
- Feasibility Cases and Benchmarks
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Mutation Testing Framework
- UI Settings and Diagnostics
- WGSL Validation Tooling
- Workspace Event Handling
- Graph Update Pipeline Steps
- Feasibility Simulation Warmups
- Graphify Daemon Environment
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Workspace Pointer Interaction Events
- Paint Mode UI Testing
- Semantic Graph Automation
- Elephant Context Packer
- Header Comment Audit Tooling
- UI Tooltips and Explanations
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- WGSL Index Exporter
- LAN Serving Protocol ADR
- Feasibility Case Runner
- Known Inconsistencies & Post-Reset Backlog
- Lesson Parity Verification
- GPU Buffers and Pipelines
- Mur ABC Boundary Sponge
- GpuState
- Canvas Viewport Coordinate Transforms
- Application Session Engine Lifecycle
- Bond Shader Bindings
- Simulation Goals and Principles
- Valence Bond Architecture Decisions
- WebGPU Random Number Generator
- MockElement
- Poynting Vector Field Power-Law Tone Mapping
- Architecture Specifications and Audits
- WebGPU Parity Benchmarks
- ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks
- Dual-Engine Lockstep ADR
- headless_chrome_debug.sh
- initApp
- Authoring DOM Mocks
- WGSL Index Export Script
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- WGSL Common Structs
- Electrode Contact Management
- Electrode Pumping and Contacts
- WGSL Syntax Validation
- Lesson Experiments and Scenes
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Measurement Argument Parsing
- Bond Topology and Boundaries
- GPU Simulation Tests
- Elephant Pack Generator
- Band Profile Analytics
- Vector Field Rendering
- Workspace State Serialization
- Eulerian Band Integral Ammeter
- Covalent Bond Dynamics Simulation
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- WGSL Random Number Generation
- Feasibility Metric Analysis
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- GPU-Only Transition ADR
- ADR-0010: Inelastic Wall Restitution & Phonon Drag
- Maxwell Field FDTD Solver
- GPU Feasibility Parity Testing
- Project Documentation Overview
- Graph Refresh Daemon Script
- GPU Session Process Management
- Stage and Buffer Factories
- Grid Rendering Shaders
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Session Controller Management
- Architecture Decisions and Docs
- Feasibility Lesson Test Cases
- CDP Session Transport
- UI State Synchronization
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Physical Simulation Principles
- WebGPU Engine Stepping Pipeline
- Architecture Decision Records
- Application Specification Design
- Oscilloscope Probes and Instrumentation
- World Simulation Specification
- WebGPU Field Solvers
- WGSL Shader Index (generated)
- Goldfish Review Guards
- appBoxPaint.test.ts
- Physical Simulation Mechanisms
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- WGSL Field Shaders
- WGSL Particle Push Shaders
- DEFAULT_VIEWPORTS
- World Settings Modal Mock
- Esirkepov Deposition Scheme
- 3x3 Sobel Fermi Pressure Gradient
- Two-Tier Physics Test Strategy
- Global switchOpen Gate
- Light Courant Condition
- Discrete Charge Continuity
- Voltage-Scaled Recirculation Window
- Conduction Electron Delocalization
- 4-Cell Outer Magnetic Sponge
- resolveWorldSettings Helper
- Retained TypeScript Schema and Setup Layer
- Curated Curriculum Presets
- Teacher Lesson Authoring UI
- Dead relaxCoupling Setting
- Resolved Inconsistencies October 2026
- LLM Preset Catalog
- Interactive Didactic Instruments

## God Nodes (most connected - your core abstractions)
1. `Engine` - 140 edges
2. `SimulationSession` - 137 edges
3. `MaterialCode` - 104 edges
4. `vitest` - 103 edges
5. `createScene()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `initApp()` - 80 edges
8. `paintRect()` - 75 edges
9. `WebGPUEngine` - 62 edges
10. `siteMaterial()` - 62 edges

## Surprising Connections (you probably didn't know these)
- `Consequences & Invariants` --references--> `Engine`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/sim/engine.ts
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Module `feasibility/progress.ts`` --references--> `makeProgress()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/progress.ts
- `Module `src/webgpu/wgsl/common.ts`` --references--> `packSimFlags()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/webgpu/layout.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **ADR-0021 Verification and Solver Transition** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_single_time_stepping_engine, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_cpu_solver_retirement, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_test_strategy [EXTRACTED 1.00]
- **Emergent Solid State Physics Mechanisms** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (171 total, 52 thin omitted)

### Community 0 - "Chrome GPU Session Harness"
Cohesion: 0.18
Nodes (10): ADAPTERS, cdpCall(), chromeArguments(), parseSessionArgs(), profileFor(), queryVendor(), realDeps, runSession() (+2 more)

### Community 1 - "Ladder Workflow CLI"
Cohesion: 0.08
Nodes (66): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote() (+58 more)

### Community 2 - "Diagnostic Ring Buffer History"
Cohesion: 0.23
Nodes (20): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+12 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (57): Module `src/webgpu/layout.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+49 more)

### Community 4 - "Graph Documentation Export Scripts"
Cohesion: 0.14
Nodes (21): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+13 more)

### Community 5 - "Simulation World Presets"
Cohesion: 0.11
Nodes (29): Module `src/ui/experiments.ts`, vitest, result, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus (+21 more)

### Community 6 - "Lesson Authoring State"
Cohesion: 0.07
Nodes (13): GridRect, ExperimentUIProfile, LessonStep, PredictionQuestion, AuthoringAppLike, populateAuthoringModal(), BrushTool, getCanvasDivergence() (+5 more)

### Community 7 - "WebGPU Shader Compilation Constants"
Cohesion: 0.19
Nodes (17): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0 (+9 more)

### Community 8 - "Brush Painting and Overlays"
Cohesion: 0.22
Nodes (21): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+13 more)

### Community 9 - "DOM Event Handling"
Cohesion: 0.10
Nodes (3): MockDocument, MockElement, parseHtmlIntoMockDoc()

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (54): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+46 more)

### Community 11 - "UI Modals and Authoring"
Cohesion: 0.10
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "Teacher Callouts and Scrubbing UI"
Cohesion: 0.17
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 14 - "Canvas History and Strokes"
Cohesion: 0.08
Nodes (7): Module `src/ui/history.ts`, ElectrodeConfig, CanvasSnapshot, SceneHistoryStack, Probe, flipBatteryPolarity(), resizeSceneNonDestructive()

### Community 15 - "Preset Measurement Tooling"
Cohesion: 0.12
Nodes (32): Module `scripts/measure.ts`, AppSeedRun, attachCounters(), buildChannels(), buildExtraCpuChannels(), Channel, ChannelStats, ComboReport (+24 more)

### Community 16 - "Material Definitions and Properties"
Cohesion: 0.13
Nodes (26): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, frame(), syncScopeLegend(), clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached() (+18 more)

### Community 17 - "Thermostat and Energy Diagnostics"
Cohesion: 0.08
Nodes (50): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Module `src/ui/probes.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction() (+42 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "Feasibility Cases and Benchmarks"
Cohesion: 0.11
Nodes (18): Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts` (+10 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.05
Nodes (38): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+30 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Mutation Testing Framework"
Cohesion: 0.11
Nodes (25): ALL_CHECKS, buildMutatedFileContent(), countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S, isUnder() (+17 more)

### Community 23 - "UI Settings and Diagnostics"
Cohesion: 0.07
Nodes (42): ADR-0017, Module `src/ui/modals.ts`, DEFAULT_MATERIALS, Material, MaterialPatch, MATERIALS, relaxDirichletPhi(), DEFAULT_RELAX_COUPLING (+34 more)

### Community 24 - "WGSL Validation Tooling"
Cohesion: 0.17
Nodes (16): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl() (+8 more)

### Community 25 - "Workspace Event Handling"
Cohesion: 0.18
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode (+9 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Feasibility Simulation Warmups"
Cohesion: 0.31
Nodes (11): runWarmup(), runWarmup(), runWarmup(), runCapacitor(), runWarmup(), runInductorSeed(), runWarmup(), runWarmup() (+3 more)

### Community 28 - "Graphify Daemon Environment"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.23
Nodes (8): currentLans, info, isJson, getNetworkAddresses(), isPidAlive(), isServerProcessAlive(), readServerInfo(), SERVER_INFO_FILE

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.07
Nodes (24): FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv(), makeTmpRepo(), REPO_ROOT (+16 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 33 - "Paint Mode UI Testing"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 34 - "Semantic Graph Automation"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 35 - "Elephant Context Packer"
Cohesion: 0.15
Nodes (29): buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+21 more)

### Community 36 - "Header Comment Audit Tooling"
Cohesion: 0.27
Nodes (10): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+2 more)

### Community 37 - "UI Tooltips and Explanations"
Cohesion: 0.15
Nodes (21): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability (+13 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.11
Nodes (17): name, runs-on, steps, timeout-minutes, jobs, ci, name, on (+9 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "WGSL Index Exporter"
Cohesion: 0.20
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Feasibility Case Runner"
Cohesion: 0.28
Nodes (12): Module `feasibility/harness.ts`, Module `feasibility/types.ts`, f1Case, f3Case, f4Case, f6Case, f7Case, f8Case (+4 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "Lesson Parity Verification"
Cohesion: 0.13
Nodes (13): allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry, interactivePresets, KNOWN_GAPS, LessonParityArtifact (+5 more)

### Community 47 - "GPU Buffers and Pipelines"
Cohesion: 0.34
Nodes (11): Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, MaterialOverrides, withMaterialOverrides(), applySetArg(), CliOptions, getEngineCommit(), getEngineDirty() (+3 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 51 - "Application Session Engine Lifecycle"
Cohesion: 0.16
Nodes (3): SimulationController, makeController(), runSingleReplay()

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.10
Nodes (20): Bindings of `WGSL_BONDS`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+12 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.18
Nodes (11): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 6. How it gets made, 7. Stages, 8. Changes to existing project guidance, 9. Left to the builder, Anti-goals (a failure even if it technically works) (+3 more)

### Community 55 - "WebGPU Random Number Generator"
Cohesion: 0.35
Nodes (10): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+2 more)

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "Poynting Vector Field Power-Law Tone Mapping"
Cohesion: 0.23
Nodes (15): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+7 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "WebGPU Parity Benchmarks"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), runFrames(), ADR-0012

### Community 60 - "ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks"
Cohesion: 0.11
Nodes (8): initApp(), getProbeRing(), pushGpuElectrodeState(), refreshGpuElectrodes(), resizeCanvas(), snapshotCurrentScopeForGhost(), syncGpuParams(), _workspaceEventContracts()

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.25
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "headless_chrome_debug.sh"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 65 - "WGSL Index Export Script"
Cohesion: 0.21
Nodes (10): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+2 more)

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
Cohesion: 0.40
Nodes (4): MutationPatch, PrecheckMutant, PrecheckOptions, PrecheckReport

### Community 71 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 72 - "Electrode Contact Management"
Cohesion: 0.33
Nodes (6): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog

### Community 73 - "Electrode Pumping and Contacts"
Cohesion: 0.09
Nodes (18): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/rng.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS (+10 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "Lesson Experiments and Scenes"
Cohesion: 0.11
Nodes (37): getAdapterString(), runBenchmark(), Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF4Scene(), createF5HairpinScene() (+29 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "Measurement Argument Parsing"
Cohesion: 0.33
Nodes (11): parseCoords(), parseMaterial(), parseMaterialName(), parseMeasureArgs(), parseNumber(), parseNumberList(), parsePaint(), parseSeeds() (+3 more)

### Community 79 - "Bond Topology and Boundaries"
Cohesion: 0.09
Nodes (56): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/scene.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX() (+48 more)

### Community 80 - "GPU Simulation Tests"
Cohesion: 0.11
Nodes (11): unpackSimParams(), FIELDS_WGSL, anchorOf(), farBound(), sharedVacancy(), getTestDevice(), releaseTestDevice(), maxAbsDiff() (+3 more)

### Community 81 - "Elephant Pack Generator"
Cohesion: 0.12
Nodes (14): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), appendAudit() (+6 more)

### Community 82 - "Band Profile Analytics"
Cohesion: 0.17
Nodes (17): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+9 more)

### Community 83 - "Vector Field Rendering"
Cohesion: 0.18
Nodes (10): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`, WGSL_RENDER_GRID (+2 more)

### Community 84 - "Workspace State Serialization"
Cohesion: 0.10
Nodes (32): Module `src/ui/app.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), ExperimentPreset, exportLessonPresetToJson(), getStepBaseline() (+24 more)

### Community 86 - "Covalent Bond Dynamics Simulation"
Cohesion: 0.13
Nodes (9): Decision, Module `src/sim/engine.ts`, Module `src/sim/world.ts`, EnergyBreakdown, Engine, StabilityReport, WorldSettings, WorldSettingsAppLike (+1 more)

### Community 87 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 88 - "WGSL Random Number Generation"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 89 - "Feasibility Metric Analysis"
Cohesion: 0.31
Nodes (12): Module `feasibility/analysis.ts`, detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd() (+4 more)

### Community 90 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 91 - "GPU-Only Transition ADR"
Cohesion: 0.40
Nodes (5): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged)

### Community 92 - "ADR-0010: Inelastic Wall Restitution & Phonon Drag"
Cohesion: 0.12
Nodes (20): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+12 more)

### Community 93 - "Maxwell Field FDTD Solver"
Cohesion: 0.08
Nodes (24): Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts`, Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, depositCharge() (+16 more)

### Community 94 - "GPU Feasibility Parity Testing"
Cohesion: 0.17
Nodes (12): Module `feasibility/gpu-parity.ts`, countFreeInRect(), getAdapterString(), GpuParityResult, main(), ParityObservable, runF1Observable(), runF7Observable() (+4 more)

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "GPU Session Process Management"
Cohesion: 0.18
Nodes (3): SessionDeps, SessionOptions, SessionVersion

### Community 98 - "Stage and Buffer Factories"
Cohesion: 0.08
Nodes (12): Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, fieldLayout, SimParamsValues, BondStage, DepositStage (+4 more)

### Community 100 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.20
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "Session Controller Management"
Cohesion: 0.19
Nodes (5): Module `src/sim/materials.ts`, Module `src/ui/sessionController.ts`, resetMaterialsToDefault(), buildGpuWarmupHooks(), GpuWarmupHookContext

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Feasibility Lesson Test Cases"
Cohesion: 0.18
Nodes (7): CASES, LESSON_WORLD_OVERRIDES, KEYS, allResults, FeasibilityLessonGap, KNOWN_GAPS, resultsById

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 119 - "UI State Synchronization"
Cohesion: 0.27
Nodes (10): applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), rebuildEngines(), refreshProbeValues(), syncGpuProbes(), syncPopoverToActiveElectrode(), updateCanvasCursor() (+2 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Physical Simulation Principles"
Cohesion: 0.27
Nodes (8): Allowed Liberties (2D, slowed light, pinned nuclei, electron pump), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Bond Rules & Holes as Empty Bond Spots, Voltage Source as Electron Pump, Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude), Payoffs That Must Emerge (wide vs narrow, field before flow, capacitor, inductor, temperature), Stages (1 passive, 2 semiconductors, 3 transistors), World Settings Tuning Before Stand-In Rules

### Community 123 - "WebGPU Engine Stepping Pipeline"
Cohesion: 0.09
Nodes (8): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, GpuStage, StageName, WebGPUEngine, applySnapshot(), buildPumpAux(), GpuBuffers

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "Application Specification Design"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 126 - "Oscilloscope Probes and Instrumentation"
Cohesion: 0.11
Nodes (7): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, DecodedDiagnostics

### Community 128 - "World Simulation Specification"
Cohesion: 0.33
Nodes (6): 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding), 4. The simulated world

### Community 130 - "WGSL Shader Index (generated)"
Cohesion: 0.50
Nodes (4): Experiment Encoded in Link (no server data), Pause-to-Edit with Switch/Source Exception, Core Learning Loop (edit, predict, Run, compare), Experiments & Progressive Disclosure

### Community 132 - "appBoxPaint.test.ts"
Cohesion: 0.20
Nodes (4): Inductive Back-EMF in Hollow Coil Core, Electron Canvas System Architecture, Electron Canvas LLM Context Index, Emergent Self-Field Inductance

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 137 - "WGSL Field Shaders"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, WGSL_FIELDS

### Community 138 - "WGSL Particle Push Shaders"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 143 - "World Settings Modal Mock"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

## Knowledge Gaps
- **62 isolated node(s):** `WEBGPU_ERROR_PATTERNS`, `DEFAULT_VIEWPORTS`, `ADR-0012`, `ADR-0017`, `ADR-0012` (+57 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 913 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **52 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Feasibility Cases and Benchmarks` to `Ladder Workflow CLI`, `Diagnostic Ring Buffer History`, `GPU Diagnostics Staging`, `Graph Documentation Export Scripts`, `Simulation World Presets`, `WebGPU Field Solvers`, `WebGPU Shader Compilation Constants`, `Brush Painting and Overlays`, `Teacher Callouts and Scrubbing UI`, `Canvas History and Strokes`, `Preset Measurement Tooling`, `Material Definitions and Properties`, `Thermostat and Energy Diagnostics`, `Camera Viewport Navigation`, `UI Settings and Diagnostics`, `WGSL Validation Tooling`, `Workspace Event Handling`, `Header Comment Audit Tooling`, `UI Tooltips and Explanations`, `WGSL Index Exporter`, `Feasibility Case Runner`, `GPU Buffers and Pipelines`, `WebGPU Random Number Generator`, `Poynting Vector Field Power-Law Tone Mapping`, `Electrode Pumping and Contacts`, `Lesson Experiments and Scenes`, `Bond Topology and Boundaries`, `Band Profile Analytics`, `Workspace State Serialization`, `Covalent Bond Dynamics Simulation`, `WGSL Random Number Generation`, `Feasibility Metric Analysis`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `Maxwell Field FDTD Solver`, `GPU Feasibility Parity Testing`, `Stage and Buffer Factories`, `Session Controller Management`, `Architecture Decisions and Roadmap`, `WebGPU Engine Stepping Pipeline`?**
  _High betweenness centrality (0.127) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `Engine` (e.g. with `Consequences & Invariants` and `Decision`) actually correct?**
  _`Engine` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `WEBGPU_ERROR_PATTERNS`, `DEFAULT_VIEWPORTS`, `ADR-0012` to the rest of the system?**
  _62 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder Workflow CLI` be split into smaller, more focused modules?**
  _Cohesion score 0.08077260755048288 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `Simulation World Presets` to `Chrome GPU Session Harness`, `Diagnostic Ring Buffer History`, `GPU Diagnostics Staging`, `Graph Documentation Export Scripts`, `WebGPU Shader Compilation Constants`, `Brush Painting and Overlays`, `Preset Measurement Tooling`, `Material Definitions and Properties`, `Thermostat and Energy Diagnostics`, `Camera Viewport Navigation`, `Mutation Testing Framework`, `UI Settings and Diagnostics`, `WGSL Validation Tooling`, `Workspace Event Handling`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Header Comment Audit Tooling`, `UI Tooltips and Explanations`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Lesson Parity Verification`, `GPU Buffers and Pipelines`, `WebGPU Random Number Generator`, `Poynting Vector Field Power-Law Tone Mapping`, `WebGPU Parity Benchmarks`, `Electrode Pumping and Contacts`, `Lesson Experiments and Scenes`, `Bond Topology and Boundaries`, `GPU Simulation Tests`, `Elephant Pack Generator`, `Workspace State Serialization`, `WGSL Random Number Generation`, `Feasibility Metric Analysis`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `Maxwell Field FDTD Solver`, `GPU Feasibility Parity Testing`, `Feasibility Lesson Test Cases`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `GPU Diagnostics Staging` be split into smaller, more focused modules?**
  _Cohesion score 0.07726075504828797 - nodes in this community are weakly interconnected._