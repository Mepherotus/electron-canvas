# Graph Report - Electron Canvas  (2026-11-07)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2667 nodes · 7611 edges · 169 communities (110 shown, 59 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 810 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `ff3447a7`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Chrome GPU Session Harness
- mutation-precheck.mjs
- renderer.ts
- GPU Diagnostics Staging
- Graph Documentation Export
- Simulation Engine Execution
- Probe and Tool Interaction
- Workspace State Serialization
- UI Canvas Painter
- Camera Viewport Navigation
- layout.ts
- vitest
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- gpu-session.mjs
- Lesson Parity Verification
- Benchmark Runner and Scenes
- Field Grid Solvers
- Diagnostic Ring Buffer History
- StoryboardUI
- Feasibility Test Cases
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Bond Topology and Boundaries
- tooltips.test.ts
- SimulationSession
- WGSL Common Structs
- Graph Update Pipeline Steps
- WebGPU Physical Evaluators
- Graph Daemon Configuration
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Ammeter Probe Ring Buffers
- WorkspaceEventsController
- Vector Field Rendering
- UI Overlay and Probes
- UI Modals and Authoring
- Grid Field Indexing
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Simulation Playback Controller
- LAN Serving Protocol ADR
- Ladder DAG Validation
- Known Inconsistencies & Post-Reset Backlog
- Benchmark Measurement Reports
- Browser Benchmark UI
- Mur ABC Boundary Sponge
- GpuState
- measure.test.ts
- UI Settings and Diagnostics
- WGSL Shader Index (generated)
- Simulation Goals and Principles
- LessonStep
- Graph Documentation Export Scripts
- MockElement
- MockElement
- Architecture Specifications and Audits
- Audit Artifact Generation
- Workspace Controls and Configuration
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- WebGPUEngine
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- Authoring DOM Mocks
- Electrode Contact Management
- WGSL Validation Tooling
- WGSL Syntax Validation
- materials.ts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- strings.ts
- Probe Smoothing Buffer
- MaterialCode
- Elephant Pack Generator
- ADR-0021: GPU-Only Architecture and CPU Solver Retirement
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- ADR-0021 GPU-Only Architecture
- Eulerian Band Integral Ammeter
- Electrode Voltage Controller
- GpuState
- `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`
- WGSL Index Export Scripts
- `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`
- CONFIG
- Crossing Counter Buffers
- Project Documentation Overview
- Graph Refresh Daemon Script
- GPU Session Process Management
- WebGPU Parity Benchmarks
- GPU Feasibility Parity Testing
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
- Feasibility Material Overrides
- CDP Session Transport
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Architecture Decision Records
- WGSL Bond Freeing Shader
- WGSL Field Evolution Stage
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
- World Settings Modal Mocks
- Canvas Viewport Coordinate Transforms
- WorldSettings
- WGSL Charge Deposition Stage

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 139 edges
2. `vitest` - 111 edges
3. `MaterialCode` - 104 edges
4. `Engine` - 96 edges
5. `Module Contracts Index (generated)` - 85 edges
6. `initApp()` - 82 edges
7. `createScene()` - 82 edges
8. `paintRect()` - 75 edges
9. `WebGPUEngine` - 73 edges
10. `siteMaterial()` - 60 edges

## Surprising Connections (you probably didn't know these)
- `Consequences & Invariants` --references--> `Engine`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/sim/engine.ts
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Dual-Mode and Legacy Compatibility Group** — docs_known_inconsistencies_default_regime_fallback, docs_known_inconsistencies_legacy_undamped_branches, docs_known_inconsistencies_explicit_regime_flags [EXTRACTED 1.00]
- **Resolved Architecture and Physics Inconsistencies** — docs_known_inconsistencies_uploadphi_interior_overwrite, docs_known_inconsistencies_neutral_ohmic_contact_recirculator, docs_known_inconsistencies_conservative_bond_capture_hopping, docs_known_inconsistencies_canonical_nuclear_reaction_forces, docs_known_inconsistencies_explicit_regime_flags, docs_known_inconsistencies_inductive_flyback_damping, docs_known_inconsistencies_lesson_cellpatches_gpu_sync [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **GPU-Only Architecture Migration** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_adr_0021_gpu_only_architecture_and_cpu_solver_retirement, docs_architecture_single_engine_webgpu [INFERRED 0.95]
- **Simulation Verification Strategy** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_testing, docs_architecture_snapshot_evaluators [INFERRED 0.95]

## Communities (169 total, 59 thin omitted)

### Community 0 - "Chrome GPU Session Harness"
Cohesion: 0.16
Nodes (25): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+17 more)

### Community 1 - "mutation-precheck.mjs"
Cohesion: 0.12
Nodes (25): ALL_CHECKS, buildMutatedFileContent(), countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S, isUnder() (+17 more)

### Community 2 - "renderer.ts"
Cohesion: 0.35
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (57): Module `src/webgpu/layout.ts`, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+49 more)

### Community 4 - "Graph Documentation Export"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 5 - "Simulation Engine Execution"
Cohesion: 0.11
Nodes (6): Decision, Module `bench/cpu-step.ts`, Module `src/sim/engine.ts`, EnergyBreakdown, Engine, ContactSite

### Community 6 - "Probe and Tool Interaction"
Cohesion: 0.17
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), ArbiterMode (+9 more)

### Community 7 - "Workspace State Serialization"
Cohesion: 0.08
Nodes (44): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, ElectrodeConfig, resolveLoadedSession(), resolveStartupSession(), ExperimentPreset, CanvasSnapshot, Probe (+36 more)

### Community 8 - "UI Canvas Painter"
Cohesion: 0.19
Nodes (24): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+16 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.14
Nodes (13): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+5 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "vitest"
Cohesion: 0.08
Nodes (40): vitest, buildSimState(), CANONICAL_LESSON_WORLD, FULL_STEP, WGSL_FIELDS, WGSL_PUSH, DiagnosticStagingSlot, WGSL_RENDER_GRID (+32 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "gpu-session.mjs"
Cohesion: 0.18
Nodes (10): ADAPTERS, cdpCall(), chromeArguments(), parseSessionArgs(), profileFor(), queryVendor(), realDeps, runSession() (+2 more)

### Community 14 - "Lesson Parity Verification"
Cohesion: 0.11
Nodes (13): allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry, interactivePresets, KNOWN_GAPS, LessonParityArtifact (+5 more)

### Community 15 - "Benchmark Runner and Scenes"
Cohesion: 0.29
Nodes (8): appendAudit(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), isOwnSpill(), main(), readLock(), REPO_ROOT

### Community 16 - "Field Grid Solvers"
Cohesion: 0.20
Nodes (15): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower() (+7 more)

### Community 17 - "Diagnostic Ring Buffer History"
Cohesion: 0.17
Nodes (21): Module `src/sim/field.ts`, Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, FieldGrid, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta() (+13 more)

### Community 19 - "Feasibility Test Cases"
Cohesion: 0.09
Nodes (22): Module `bench/browser.ts`, Module Contracts Index (generated), Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts`, Module `feasibility/cases/f7-silicon-temperature.ts` (+14 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.05
Nodes (39): scripts, audit:export, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome (+31 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Bond Topology and Boundaries"
Cohesion: 0.12
Nodes (45): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, applyCapture(), applyFreeing(), applyHopping() (+37 more)

### Community 23 - "tooltips.test.ts"
Cohesion: 0.24
Nodes (15): Module `src/ui/tooltips.ts`, hasClosest(), HOVER_TOOLTIP_DELAY_MS, HoverTooltipController, initHoverTooltips(), destroy(), hideTooltip(), onDismiss() (+7 more)

### Community 24 - "SimulationSession"
Cohesion: 0.06
Nodes (5): Module `src/ui/history.ts`, SceneHistoryStack, BrushTool, flipBatteryPolarity(), SimulationSession

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "WebGPU Physical Evaluators"
Cohesion: 0.17
Nodes (18): Module `src/webgpu/evaluators.ts`, ElectronBoundState, Bound, Free, Inactive, continuityResidual(), corePairEnergy(), evaluatorContext (+10 more)

### Community 28 - "Graph Daemon Configuration"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.07
Nodes (26): pruneGeneratedSemantic(), pruneIgnoredSources(), ForbiddenImportRule, CONFIG, ALL, FAKE_GRAPHIFY, GRAPH, Node (+18 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Ammeter Probe Ring Buffers"
Cohesion: 0.29
Nodes (4): getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 34 - "Vector Field Rendering"
Cohesion: 0.20
Nodes (9): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`, WGSL_RENDER_PARTICLES (+1 more)

### Community 35 - "UI Overlay and Probes"
Cohesion: 0.17
Nodes (17): Module `src/ui/overlay.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache (+9 more)

### Community 36 - "UI Modals and Authoring"
Cohesion: 0.11
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 37 - "Grid Field Indexing"
Cohesion: 0.08
Nodes (39): Module `src/sim/deposit.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, Module `src/sim/simState.ts`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment() (+31 more)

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
Cohesion: 0.08
Nodes (11): Module `src/ui/sessionController.ts`, Module `src/webgpu/engine.ts`, MaterialPatch, setSurroundingsTemperature(), buildGpuWarmupHooks(), resizeSceneNonDestructive(), SimulationController, StageName (+3 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Ladder DAG Validation"
Cohesion: 0.05
Nodes (107): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+99 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "Benchmark Measurement Reports"
Cohesion: 0.12
Nodes (30): Module `scripts/measure.ts`, AppSeedRun, Channel, ChannelStats, ComboReport, MATERIAL_BY_NAME, MaterialOverride, MeasureOptions (+22 more)

### Community 47 - "Browser Benchmark UI"
Cohesion: 0.10
Nodes (23): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+15 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "measure.test.ts"
Cohesion: 0.23
Nodes (9): Module `feasibility/analysis.ts`, fmt(), formatMeasureReport(), main(), mean(), runAppMeasurement(), runMainWithEngine(), runMeasurement() (+1 more)

### Community 51 - "UI Settings and Diagnostics"
Cohesion: 0.08
Nodes (40): ADR-0017, Module `src/ui/modals.ts`, Module `src/ui/storyboard.ts`, CanvasDiffState, mountApp, ScreenRect, ExperimentUIProfile, LessonCallout (+32 more)

### Community 52 - "WGSL Shader Index (generated)"
Cohesion: 0.13
Nodes (14): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_SITES`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25` (+6 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 55 - "Graph Documentation Export Scripts"
Cohesion: 0.17
Nodes (15): Module `scripts/wgsl-check.ts`, WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl(), computeTargets() (+7 more)

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.20
Nodes (21): Container `#center-column`, absolute(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary(), git() (+13 more)

### Community 60 - "Workspace Controls and Configuration"
Cohesion: 0.08
Nodes (19): Module `src/ui/app.ts`, initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes() (+11 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "WebGPUEngine"
Cohesion: 0.06
Nodes (18): Module `src/webgpu/state.ts`, SimState, GpuWarmupHookContext, GpuStage, WebGPUEngine, applySnapshot(), GpuBuffers, CLOSED_CIRCUIT_PRESETS (+10 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.19
Nodes (16): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0, WGSL_SITES (+8 more)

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

### Community 71 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 72 - "Electrode Contact Management"
Cohesion: 0.11
Nodes (15): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Canonical Nuclear Reaction Forces, Conservative Bond Capture and Hopping, Default Regime Fallback (coreRadius > 0.3001) (+7 more)

### Community 73 - "WGSL Validation Tooling"
Cohesion: 0.19
Nodes (17): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+9 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "materials.ts"
Cohesion: 0.24
Nodes (9): Module `src/sim/materials.ts`, attachCounters(), buildChannels(), buildExtraCpuChannels(), runAppSeed(), runSeed(), Material, resetMaterialsToDefault() (+1 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "strings.ts"
Cohesion: 0.24
Nodes (8): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability

### Community 79 - "Probe Smoothing Buffer"
Cohesion: 0.08
Nodes (34): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, frame(), getProbeRing(), snapshotCurrentScopeForGhost(), syncScopeLegend() (+26 more)

### Community 80 - "MaterialCode"
Cohesion: 0.09
Nodes (46): Module `src/sim/scene.ts`, Module `src/ui/experiments.ts`, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+38 more)

### Community 81 - "Elephant Pack Generator"
Cohesion: 0.12
Nodes (16): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, assertLoopback127() (+8 more)

### Community 82 - "ADR-0021: GPU-Only Architecture and CPU Solver Retirement"
Cohesion: 0.33
Nodes (6): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged), Single-Engine WebGPU Architecture

### Community 83 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 86 - "Electrode Voltage Controller"
Cohesion: 0.09
Nodes (19): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/rng.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS (+11 more)

### Community 87 - "GpuState"
Cohesion: 0.06
Nodes (14): Module `src/webgpu/renderer.ts`, Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, CanvasRenderer, BondStage (+6 more)

### Community 88 - "`WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`

### Community 89 - "WGSL Index Export Scripts"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 90 - "`WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`

### Community 94 - "Crossing Counter Buffers"
Cohesion: 0.12
Nodes (22): Module `src/sim/particles.ts`, Module `src/sim/thermostat.ts`, Module `src/sim/world.ts`, result, regionTemperature(), voltageBetween(), MAX_FREE_ELECTRON_SPEED, Electrons (+14 more)

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "GPU Session Process Management"
Cohesion: 0.18
Nodes (3): SessionDeps, SessionOptions, SessionVersion

### Community 99 - "WebGPU Parity Benchmarks"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 100 - "GPU Feasibility Parity Testing"
Cohesion: 0.25
Nodes (3): FeasibilityParityGap, KNOWN_GAPS, OBSERVABLE_NAMES

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.20
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Feasibility Material Overrides"
Cohesion: 0.10
Nodes (7): allResults, FeasibilityLessonGap, KNOWN_GAPS, resultsById, createPaintModeMockDoc(), getOrCreate(), MockButton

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

### Community 123 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "WGSL Bond Freeing Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 126 - "WGSL Field Evolution Stage"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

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

### Community 174 - "World Settings Modal Mocks"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 176 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 179 - "WGSL Charge Deposition Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, shape1D(), WGSL_DEPOSIT

## Knowledge Gaps
- **79 isolated node(s):** `ADR-0021`, `WEBGPU_ERROR_PATTERNS`, `DEFAULT_VIEWPORTS`, `Acceptor`, `Contact` (+74 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 958 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **59 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `renderer.ts`, `GPU Diagnostics Staging`, `Graph Documentation Export`, `Simulation Engine Execution`, `Probe and Tool Interaction`, `Workspace State Serialization`, `UI Canvas Painter`, `Camera Viewport Navigation`, `gpu-session.mjs`, `Lesson Parity Verification`, `Field Grid Solvers`, `Diagnostic Ring Buffer History`, `Bond Topology and Boundaries`, `tooltips.test.ts`, `SimulationSession`, `WebGPU Physical Evaluators`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Ammeter Probe Ring Buffers`, `UI Overlay and Probes`, `Grid Field Indexing`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Ladder DAG Validation`, `Browser Benchmark UI`, `measure.test.ts`, `Graph Documentation Export Scripts`, `WebGPUEngine`, `WebGPU Shader Compilation Constants`, `WGSL Validation Tooling`, `strings.ts`, `Probe Smoothing Buffer`, `MaterialCode`, `Elephant Pack Generator`, `Electrode Voltage Controller`, `Crossing Counter Buffers`, `WebGPU Parity Benchmarks`, `GPU Feasibility Parity Testing`, `Feasibility Material Overrides`?**
  _High betweenness centrality (0.154) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADR-0021`, `WEBGPU_ERROR_PATTERNS`, `DEFAULT_VIEWPORTS` to the rest of the system?**
  _79 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `mutation-precheck.mjs` be split into smaller, more focused modules?**
  _Cohesion score 0.11822660098522167 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Feasibility Test Cases` to `renderer.ts`, `GPU Diagnostics Staging`, `Graph Documentation Export`, `Simulation Engine Execution`, `Probe and Tool Interaction`, `Workspace State Serialization`, `UI Canvas Painter`, `Camera Viewport Navigation`, `Field Grid Solvers`, `Diagnostic Ring Buffer History`, `Bond Topology and Boundaries`, `tooltips.test.ts`, `SimulationSession`, `WebGPU Physical Evaluators`, `UI Overlay and Probes`, `Grid Field Indexing`, `Simulation Playback Controller`, `Ladder DAG Validation`, `Benchmark Measurement Reports`, `Browser Benchmark UI`, `measure.test.ts`, `UI Settings and Diagnostics`, `Graph Documentation Export Scripts`, `Workspace Controls and Configuration`, `WebGPUEngine`, `WebGPU Shader Compilation Constants`, `WGSL Validation Tooling`, `materials.ts`, `Probe Smoothing Buffer`, `MaterialCode`, `Elephant Pack Generator`, `Electrode Voltage Controller`, `GpuState`, `WGSL Index Export Scripts`, `Crossing Counter Buffers`, `WebGPU Parity Benchmarks`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.124) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `GPU Diagnostics Staging` be split into smaller, more focused modules?**
  _Cohesion score 0.0773405698778833 - nodes in this community are weakly interconnected._