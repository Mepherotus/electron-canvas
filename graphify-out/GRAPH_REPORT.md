# Graph Report - Electron Canvas  (2026-11-06)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2627 nodes · 7495 edges · 174 communities (118 shown, 56 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 817 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `f926011f`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Chrome GPU Session Harness
- Ladder Workflow CLI
- Maxwell Field FDTD Solver
- GPU Diagnostics Staging
- Graph Documentation Export
- Electromagnetic Field Advance
- Canvas Renderer and Layers
- Workspace State Serialization
- Brush Painting and Overlays
- GPU-Only Transition ADR
- layout.ts
- UI Modals and Authoring
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Stroke and History Management
- Grid Setup and Poisson
- Material Definitions and Codes
- Mutation Testing and Verification
- Graph Documentation Export Scripts
- Camera Viewport Navigation
- WGSL Charge Deposition Stage
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Bond Topology and Boundaries
- Feasibility Test Cases
- Lesson Step Management
- WGSL Common Structs
- Graph Update Pipeline Steps
- Crossing Counter Buffers
- File Watcher and Daemon Environment
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Ammeter Probe Ring Buffers
- Material Parameters Configuration
- Vector Field Rendering
- Poynting Vector Field Tone Mapping
- Lesson Parity Verification
- Field Grid Solvers
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Simulation Playback Controller
- LAN Serving Protocol ADR
- Feasibility Material Overrides
- Known Inconsistencies & Post-Reset Backlog
- Benchmark Measurement Reports
- Browser Benchmark UI
- Mur ABC Boundary Sponge
- GpuState
- WebGPU Engine Pipeline Stages
- UI Settings and Diagnostics
- Bond Shader Bindings
- Simulation Goals and Principles
- Valence Bond Architecture Decisions
- Probe and Tool Interaction
- MockElement
- DOM Element Lifecycle Events
- Architecture Specifications and Audits
- Audit Artifact Generation
- Workspace Controls and Configuration
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- WebGPU Compute Pass Pipeline
- Buffer and Resource Allocation
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- WebGPU Device Initialization
- Electrode Contact Management
- WGSL Validation Tooling
- WGSL Syntax Validation
- WGSL Index Export Scripts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- GPU Physical Evaluators
- Simulation Scenes and Experiments
- Elephant Pack Generator
- Teacher Steps and Callouts
- Benchmark Runner and Scenes
- Probe Badges and Electrodes
- Eulerian Band Integral Ammeter
- Electrode Voltage and Pumping
- Canvas Viewport Coordinate Transforms
- Tool Mode and Stroke Interaction
- GPU Feasibility Parity Testing
- Goldfish Guard and Audit
- Module Header Audit Scripts
- WebGPU Engine Diagnostics
- WGSL Bonds Shader Stage
- Session Controller Physical Tests
- Project Documentation Overview
- Graph Refresh Daemon Script
- GPU Session Process Management
- WebGPU Shader Compilation Constants
- WebGPU Parity Benchmarks
- World Settings Modal Mocks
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
- Paint Mode DOM Mocks
- CDP Session Transport
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- ADR-0021 GPU-Only Architecture
- Architecture Decision Records
- Diagnostic Ring Buffer History
- Authoring DOM Mocks
- Capacitive Insulated Gate
- Curated Curriculum Presets and Authoring
- Fermi Degeneracy Physics Verification
- WGSL Shader Index (generated)
- Goldfish Review Guards
- Physical Simulation Mechanisms
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Slowed Light Speed Yee FDTD
- GPU Snapshot Evaluators
- DEFAULT_VIEWPORTS
- WGSL Common Bindings Group0
- WGSL Bond Freeing Shader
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
- Dead relaxCoupling Setting
- Resolved Inconsistencies October 2026
- LLM Preset Catalog
- Interactive Didactic Instruments
- Portability and Publication Backlog
- WGSL Field Evolution Stage

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 136 edges
2. `vitest` - 110 edges
3. `Engine` - 105 edges
4. `MaterialCode` - 104 edges
5. `Module Contracts Index (generated)` - 85 edges
6. `createScene()` - 82 edges
7. `initApp()` - 80 edges
8. `paintRect()` - 75 edges
9. `WebGPUEngine` - 69 edges
10. `siteMaterial()` - 60 edges

## Surprising Connections (you probably didn't know these)
- `Consequences & Invariants` --references--> `Engine`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/sim/engine.ts
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Module `feasibility/harness.ts`` --references--> `resolveWorldSettings()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/world.ts
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **GPU-Only Architecture Migration** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_adr_0021_gpu_only_architecture_and_cpu_solver_retirement, docs_architecture_single_engine_webgpu, docs_known_inconsistencies_open_physics_targets [INFERRED 0.95]
- **Simulation Verification Strategy** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_testing, docs_architecture_snapshot_evaluators [INFERRED 0.95]

## Communities (174 total, 56 thin omitted)

### Community 0 - "Chrome GPU Session Harness"
Cohesion: 0.16
Nodes (10): ADAPTERS, cdpCall(), chromeArguments(), parseSessionArgs(), profileFor(), queryVendor(), realDeps, runSession() (+2 more)

### Community 1 - "Ladder Workflow CLI"
Cohesion: 0.06
Nodes (101): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+93 more)

### Community 2 - "Maxwell Field FDTD Solver"
Cohesion: 0.11
Nodes (25): Module `feasibility/types.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, depositCharge(), applyPatchMaterials(), DIRS_8, PreservedElectron, PreservedNucleus (+17 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (61): Module `src/webgpu/layout.ts`, voltmeterSampleCount(), COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+53 more)

### Community 4 - "Graph Documentation Export"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 5 - "Electromagnetic Field Advance"
Cohesion: 0.18
Nodes (4): Decision, Module `src/sim/engine.ts`, EnergyBreakdown, Engine

### Community 6 - "Canvas Renderer and Layers"
Cohesion: 0.13
Nodes (24): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, TooltipExplanation, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription (+16 more)

### Community 7 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (38): Module `src/ui/app.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, resolveLoadedSession(), resolveStartupSession(), getExperimentById(), STAGE1_EXPERIMENTS (+30 more)

### Community 8 - "Brush Painting and Overlays"
Cohesion: 0.19
Nodes (24): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+16 more)

### Community 9 - "GPU-Only Transition ADR"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "UI Modals and Authoring"
Cohesion: 0.09
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "Stroke and History Management"
Cohesion: 0.06
Nodes (4): Module `src/ui/history.ts`, SceneHistoryStack, resizeSceneNonDestructive(), SimulationSession

### Community 14 - "Grid Setup and Poisson"
Cohesion: 0.23
Nodes (6): Module `feasibility/gpu-parity.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, gaussError(), PoissonResult, SetupGrid

### Community 15 - "Material Definitions and Codes"
Cohesion: 0.17
Nodes (11): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+3 more)

### Community 16 - "Mutation Testing and Verification"
Cohesion: 0.11
Nodes (25): ALL_CHECKS, buildMutatedFileContent(), countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S, isUnder() (+17 more)

### Community 17 - "Graph Documentation Export Scripts"
Cohesion: 0.17
Nodes (15): Module `scripts/wgsl-check.ts`, WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl(), computeTargets() (+7 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "WGSL Charge Deposition Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.05
Nodes (39): scripts, audit:export, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome (+31 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Bond Topology and Boundaries"
Cohesion: 0.12
Nodes (43): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/scene.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, applyCapture(), applyFreeing() (+35 more)

### Community 23 - "Feasibility Test Cases"
Cohesion: 0.09
Nodes (23): Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module Contracts Index (generated), Module `feasibility/analysis.ts`, Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts` (+15 more)

### Community 24 - "Lesson Step Management"
Cohesion: 0.08
Nodes (23): Module `src/ui/sessionController.ts`, ElectrodeConfig, GridRect, LessonStep, CanvasSnapshot, DEFAULT_SCOPE_RING_CAPACITY, Probe, baselineCache (+15 more)

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Crossing Counter Buffers"
Cohesion: 0.14
Nodes (14): Module `src/sim/particles.ts`, CrossingCounter, regionTemperature(), MAX_FREE_ELECTRON_SPEED, ElectronBoundState, Bound, Free, Inactive (+6 more)

### Community 28 - "File Watcher and Daemon Environment"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.08
Nodes (19): ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv(), makeTmpRepo() (+11 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Ammeter Probe Ring Buffers"
Cohesion: 0.10
Nodes (25): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, AMMETER_PALETTE, AmmeterProbe, clamp(), computeAveragedSeries() (+17 more)

### Community 33 - "Material Parameters Configuration"
Cohesion: 0.18
Nodes (10): Module `src/sim/materials.ts`, DEFAULT_MATERIALS, Material, MaterialPatch, resetMaterialsToDefault(), updateMaterialSpec(), LessonManifest, getProbeHitRadiusSites() (+2 more)

### Community 34 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 35 - "Poynting Vector Field Tone Mapping"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 36 - "Lesson Parity Verification"
Cohesion: 0.09
Nodes (14): ExperimentPreset, allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry, interactivePresets, KNOWN_GAPS (+6 more)

### Community 37 - "Field Grid Solvers"
Cohesion: 0.08
Nodes (36): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/field.ts`, Module `src/webgpu/stages/push.ts`, Functions of `WGSL_THERMOSTAT`, depositCurrent(), depositRibbonTransfer() (+28 more)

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

### Community 42 - "Simulation Playback Controller"
Cohesion: 0.12
Nodes (5): replayLessonSteps(), runAppSeed(), SimulationController, makeController(), runSingleReplay()

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Feasibility Material Overrides"
Cohesion: 0.15
Nodes (4): allResults, FeasibilityLessonGap, KNOWN_GAPS, resultsById

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "Benchmark Measurement Reports"
Cohesion: 0.10
Nodes (40): Module `scripts/measure.ts`, AppSeedRun, attachCounters(), buildChannels(), buildExtraCpuChannels(), Channel, ChannelStats, ComboReport (+32 more)

### Community 47 - "Browser Benchmark UI"
Cohesion: 0.19
Nodes (11): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+3 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "WebGPU Engine Pipeline Stages"
Cohesion: 0.11
Nodes (24): vitest, buildSimState(), CANONICAL_LESSON_WORLD, WebGPUEngine, WGSL_PUSH, WGSL_RENDER_GRID, getTestDevice(), releaseTestDevice() (+16 more)

### Community 51 - "UI Settings and Diagnostics"
Cohesion: 0.10
Nodes (28): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, CanvasDiffState, mountApp, CellPatch, ElectrodeStepOverride, ExperimentDefinition (+20 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.13
Nodes (14): Constants of `WGSL_RNG`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25`, `WGSL_FIELD_SAMPLE` — `src/webgpu/wgsl/common.ts:211` (+6 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 55 - "Probe and Tool Interaction"
Cohesion: 0.18
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode (+9 more)

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Element Lifecycle Events"
Cohesion: 0.08
Nodes (17): Module `src/ui/tooltips.ts`, hasClosest(), HOVER_TOOLTIP_DELAY_MS, HoverTooltipController, initHoverTooltips(), destroy(), hideTooltip(), onDismiss() (+9 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.23
Nodes (19): Container `#center-column`, absolute(), CONFIG, fileSection(), findingBlocks(), fit(), gateSummary(), git() (+11 more)

### Community 60 - "Workspace Controls and Configuration"
Cohesion: 0.06
Nodes (25): initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines() (+17 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "WebGPU Compute Pass Pipeline"
Cohesion: 0.24
Nodes (3): GpuStage, evalGpuProbes(), evalGpuProbes()

### Community 65 - "Buffer and Resource Allocation"
Cohesion: 0.05
Nodes (14): Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/thermostat.ts`, Module `src/webgpu/state.ts`, BondStage, DepositStage, FieldStage (+6 more)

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

### Community 71 - "WebGPU Device Initialization"
Cohesion: 0.46
Nodes (4): main(), Module `src/webgpu/device.ts`, requestSimDevice(), WebGpuUnavailableError

### Community 72 - "Electrode Contact Management"
Cohesion: 0.33
Nodes (6): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog

### Community 73 - "WGSL Validation Tooling"
Cohesion: 0.18
Nodes (18): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+10 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "WGSL Index Export Scripts"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 79 - "GPU Physical Evaluators"
Cohesion: 0.18
Nodes (18): Module `src/webgpu/evaluators.ts`, continuityResidual(), corePairEnergy(), evaluatorContext, poissonResidual(), snapshotEnergy, snapshotMomentum, snapshotTotalCharge() (+10 more)

### Community 80 - "Simulation Scenes and Experiments"
Cohesion: 0.12
Nodes (33): createScene(), paintRect(), buildF1LoopScene(), buildF1Scene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene(), buildF7bScene() (+25 more)

### Community 81 - "Elephant Pack Generator"
Cohesion: 0.19
Nodes (8): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), FakeHarnessOptions

### Community 82 - "Teacher Steps and Callouts"
Cohesion: 0.17
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 83 - "Benchmark Runner and Scenes"
Cohesion: 0.23
Nodes (8): Window, BenchOptions, BenchResult, BenchScene, getAdapterString(), runBenchmark(), Module `bench/node.ts`, Module `bench/run.ts`

### Community 84 - "Probe Badges and Electrodes"
Cohesion: 0.15
Nodes (20): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+12 more)

### Community 86 - "Electrode Voltage and Pumping"
Cohesion: 0.14
Nodes (14): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, evaluateElectrodeVoltage() (+6 more)

### Community 87 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 89 - "GPU Feasibility Parity Testing"
Cohesion: 0.25
Nodes (3): FeasibilityParityGap, KNOWN_GAPS, OBSERVABLE_NAMES

### Community 90 - "Goldfish Guard and Audit"
Cohesion: 0.33
Nodes (8): appendAudit(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), isOwnSpill(), main(), readLock(), REPO_ROOT

### Community 91 - "Module Header Audit Scripts"
Cohesion: 0.29
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 92 - "WebGPU Engine Diagnostics"
Cohesion: 0.33
Nodes (3): Module `src/webgpu/engine.ts`, StageName, DecodedDiagnostics

### Community 93 - "WGSL Bonds Shader Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 94 - "Session Controller Physical Tests"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), runFrames(), ADR-0012

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "GPU Session Process Management"
Cohesion: 0.18
Nodes (3): SessionDeps, SessionOptions, SessionVersion

### Community 98 - "WebGPU Shader Compilation Constants"
Cohesion: 0.16
Nodes (19): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, FULL_STEP, FIELDS_WGSL, WGSL_FIELDS, DiagnosticStagingSlot, WGSL_FIELD_SAMPLE (+11 more)

### Community 99 - "WebGPU Parity Benchmarks"
Cohesion: 0.64
Nodes (6): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Functions of `WGSL_RNG`, normalPair(), pcg4d(), uniform01()

### Community 100 - "World Settings Modal Mocks"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.20
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "Verification and Oracle Hierarchy"
Cohesion: 0.50
Nodes (3): Verification Oracle Hierarchy, Two-Tier Test Strategy, Lesson Classification for Tier 2 Contracts

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Paint Mode DOM Mocks"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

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

### Community 123 - "ADR-0021 GPU-Only Architecture"
Cohesion: 0.25
Nodes (8): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged), Single-Engine WebGPU Architecture, Numerical Stability Gate, Open Physics and Lesson Targets

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "Diagnostic Ring Buffer History"
Cohesion: 0.25
Nodes (19): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 126 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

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

### Community 143 - "WGSL Common Bindings Group0"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`

### Community 144 - "WGSL Bond Freeing Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 173 - "WGSL Field Evolution Stage"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

## Knowledge Gaps
- **74 isolated node(s):** `WEBGPU_ERROR_PATTERNS`, `DEFAULT_VIEWPORTS`, `Acceptor`, `Contact`, `ContactMinus` (+69 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 946 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **56 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `WebGPU Engine Pipeline Stages` to `Chrome GPU Session Harness`, `Ladder Workflow CLI`, `Maxwell Field FDTD Solver`, `GPU Diagnostics Staging`, `Graph Documentation Export`, `Electromagnetic Field Advance`, `Canvas Renderer and Layers`, `Workspace State Serialization`, `Brush Painting and Overlays`, `Mutation Testing and Verification`, `Graph Documentation Export Scripts`, `Camera Viewport Navigation`, `Bond Topology and Boundaries`, `Crossing Counter Buffers`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Ammeter Probe Ring Buffers`, `Material Parameters Configuration`, `Lesson Parity Verification`, `Field Grid Solvers`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Feasibility Material Overrides`, `Valence Bond Architecture Decisions`, `Probe and Tool Interaction`, `DOM Element Lifecycle Events`, `Workspace Controls and Configuration`, `WebGPU Device Initialization`, `WGSL Validation Tooling`, `GPU Physical Evaluators`, `Simulation Scenes and Experiments`, `Elephant Pack Generator`, `Probe Badges and Electrodes`, `Electrode Voltage and Pumping`, `GPU Feasibility Parity Testing`, `Module Header Audit Scripts`, `Session Controller Physical Tests`, `WebGPU Shader Compilation Constants`, `WebGPU Parity Benchmarks`, `Diagnostic Ring Buffer History`?**
  _High betweenness centrality (0.158) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `WEBGPU_ERROR_PATTERNS`, `DEFAULT_VIEWPORTS`, `Acceptor` to the rest of the system?**
  _74 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder Workflow CLI` be split into smaller, more focused modules?**
  _Cohesion score 0.057509157509157506 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Feasibility Test Cases` to `Ladder Workflow CLI`, `Maxwell Field FDTD Solver`, `GPU Diagnostics Staging`, `Graph Documentation Export`, `Electromagnetic Field Advance`, `Canvas Renderer and Layers`, `Workspace State Serialization`, `Brush Painting and Overlays`, `Stroke and History Management`, `Grid Setup and Poisson`, `Graph Documentation Export Scripts`, `Camera Viewport Navigation`, `Bond Topology and Boundaries`, `Lesson Step Management`, `Crossing Counter Buffers`, `Ammeter Probe Ring Buffers`, `Material Parameters Configuration`, `Field Grid Solvers`, `Benchmark Measurement Reports`, `UI Settings and Diagnostics`, `Valence Bond Architecture Decisions`, `Probe and Tool Interaction`, `DOM Element Lifecycle Events`, `Buffer and Resource Allocation`, `WebGPU Device Initialization`, `WGSL Validation Tooling`, `WGSL Index Export Scripts`, `GPU Physical Evaluators`, `Teacher Steps and Callouts`, `Benchmark Runner and Scenes`, `Probe Badges and Electrodes`, `Electrode Voltage and Pumping`, `Module Header Audit Scripts`, `WebGPU Engine Diagnostics`, `WebGPU Shader Compilation Constants`, `WebGPU Parity Benchmarks`, `Architecture Decisions and Roadmap`, `Diagnostic Ring Buffer History`?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Are the 11 inferred relationships involving `Engine` (e.g. with `Consequences & Invariants` and `Decision`) actually correct?**
  _`Engine` has 11 INFERRED edges - model-reasoned connections that need verification._
- **Should `Maxwell Field FDTD Solver` be split into smaller, more focused modules?**
  _Cohesion score 0.11265969802555169 - nodes in this community are weakly interconnected._