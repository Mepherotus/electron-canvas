# Graph Report - Electron Canvas  (2026-11-06)

## Corpus Check
- 231 files · ~385,810 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2579 nodes · 7194 edges · 171 communities (114 shown, 57 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 808 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `765b4390`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Chrome GPU Session Harness
- ladder.ts
- createScene
- GPU Diagnostics Staging
- Graph Documentation Export Scripts
- experiments.ts
- SimulationSession
- WebGPU Shader Compilation Constants
- painter.ts
- Engine
- layout.ts
- UI Modals and Authoring
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Teacher Callouts and Scrubbing UI
- `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`
- measure.ts
- renderer.test.ts
- MaterialCode
- Camera Viewport Navigation
- Module Contracts Index (generated)
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Mutation Testing Framework
- sessionController.ts
- WGSL Validation Tooling
- workspaceEvents.ts
- Graph Update Pipeline Steps
- Diagnostic Ring Buffer History
- Graphify Daemon Environment
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- overlay.ts
- MockButton
- ladder-cli.test.ts
- probes.ts
- SceneHistoryStack
- psu.ts
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- elephant-pack.ts
- LAN Serving Protocol ADR
- feasibility-lesson.test.ts
- Known Inconsistencies & Post-Reset Backlog
- run.ts
- app.ts
- Mur ABC Boundary Sponge
- GpuState
- Canvas Viewport Coordinate Transforms
- SimulationController
- Bond Shader Bindings
- Simulation Goals and Principles
- Valence Bond Architecture Decisions
- diagnostics.ts
- MockElement
- DOM Element Lifecycle Events
- Architecture Specifications and Audits
- export-audit-artifacts.mjs
- Workspace Controls and Configuration
- Dual-Engine Lockstep ADR
- headless_chrome_debug.sh
- initApp
- Authoring DOM Mocks
- Module `src/ui/probes.ts`
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- WGSL Common Structs
- Electrode Contact Management
- ElectronPump
- WGSL Syntax Validation
- particles.ts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- .ensureEditableSteps
- Bond Topology and Boundaries
- vitest
- Elephant Pack Generator
- bandProfile.ts
- Vector Field Rendering
- Workspace State Serialization
- Eulerian Band Integral Ammeter
- FieldStage
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- requestSimDevice
- normalPair
- ref_node_url
- BondStage
- browser.ts
- Maxwell Field FDTD Solver
- DepositStage
- Project Documentation Overview
- Graph Refresh Daemon Script
- GPU Session Process Management
- WebGPUEngine
- Goldfish Guard and Audit
- Grid Rendering Shaders
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Architecture Decisions and Docs
- WGSL Bonds Shader Stage
- CDP Session Transport
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Physical Simulation Principles
- MockElement
- Architecture Decision Records
- Application Specification Design
- World Simulation Specification
- WGSL Charge Deposition Stage
- WGSL Shader Index (generated)
- Goldfish Review Guards
- appBoxPaint.test.ts
- Physical Simulation Mechanisms
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- WorldSettings
- `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`
- DEFAULT_VIEWPORTS
- `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`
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
- `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`
- GPU Physical Evaluators

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 136 edges
2. `Engine` - 129 edges
3. `vitest` - 101 edges
4. `MaterialCode` - 99 edges
5. `Module Contracts Index (generated)` - 83 edges
6. `initApp()` - 80 edges
7. `createScene()` - 76 edges
8. `paintRect()` - 68 edges
9. `WebGPUEngine` - 62 edges
10. `siteMaterial()` - 61 edges

## Surprising Connections (you probably didn't know these)
- `Module `feasibility/analysis.ts`` --references--> `mean()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → scripts/measure.ts
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Module `src/sim/thermostat.ts`` --references--> `applyLangevinThermostat()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/thermostat.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **ADR-0021 Verification and Solver Transition** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_single_time_stepping_engine, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_cpu_solver_retirement, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_test_strategy [EXTRACTED 1.00]
- **Emergent Solid State Physics Mechanisms** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (171 total, 57 thin omitted)

### Community 0 - "Chrome GPU Session Harness"
Cohesion: 0.18
Nodes (10): ADAPTERS, cdpCall(), chromeArguments(), parseSessionArgs(), profileFor(), queryVendor(), realDeps, runSession() (+2 more)

### Community 1 - "ladder.ts"
Cohesion: 0.10
Nodes (45): Module `scripts/elephant-pack.ts`, ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), applyCustomStatus(), applyDoneStatus() (+37 more)

### Community 2 - "createScene"
Cohesion: 0.09
Nodes (38): Module `feasibility/types.ts`, Module `src/sim/world.ts`, MAX_FREE_ELECTRON_SPEED, createScene(), paintRect(), CANONICAL_LESSON_WORLD, checkStability(), DEFAULT_FERMI_PRESSURE (+30 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (61): ADR-0021, Module `src/webgpu/layout.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE (+53 more)

### Community 4 - "Graph Documentation Export Scripts"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 5 - "experiments.ts"
Cohesion: 0.17
Nodes (18): Module `src/ui/experiments.ts`, Module `src/ui/lessonExport.ts`, result, CellPatch, ElectrodeStepOverride, ExperimentDefinition, ExperimentPreset, ExperimentUIProfile (+10 more)

### Community 7 - "WebGPU Shader Compilation Constants"
Cohesion: 0.17
Nodes (19): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, SimParamsValues, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE (+11 more)

### Community 8 - "painter.ts"
Cohesion: 0.18
Nodes (24): Module `src/ui/painter.ts`, ALL_BRUSHES, ALL_STAMP_IDS, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BrushFootprint, BrushId, brushToMaterial() (+16 more)

### Community 9 - "Engine"
Cohesion: 0.14
Nodes (12): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Transition (staged), Engine, AmmeterProbe (+4 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "Teacher Callouts and Scrubbing UI"
Cohesion: 0.25
Nodes (4): ScreenRect, LayoutProbeBadgesOptions, CalloutPlacementInput, StoryboardUI

### Community 14 - "`WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

### Community 15 - "measure.ts"
Cohesion: 0.06
Nodes (57): Module `scripts/measure.ts`, Module `src/sim/materials.ts`, AppSeedRun, attachCounters(), buildChannels(), buildExtraCpuChannels(), Channel, ChannelStats (+49 more)

### Community 16 - "renderer.test.ts"
Cohesion: 0.15
Nodes (18): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+10 more)

### Community 17 - "MaterialCode"
Cohesion: 0.11
Nodes (19): DEFAULT_MATERIALS, Material, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+11 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "Module Contracts Index (generated)"
Cohesion: 0.08
Nodes (24): Module `bench/browser.ts`, Module Contracts Index (generated), Module `feasibility/analysis.ts`, Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts` (+16 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.05
Nodes (39): scripts, audit:export, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome (+31 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Mutation Testing Framework"
Cohesion: 0.13
Nodes (23): ALL_CHECKS, buildMutatedFileContent(), countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S, isUnder() (+15 more)

### Community 23 - "sessionController.ts"
Cohesion: 0.10
Nodes (21): Module `src/ui/sessionController.ts`, DEFAULT_SCOPE_RING_CAPACITY, applyElectrodeConfigPatch(), baselineCache, buildGpuWarmupHooks(), CanvasDivergence, CanvasDivergenceResult, computeEffectivePSUVoltage() (+13 more)

### Community 24 - "WGSL Validation Tooling"
Cohesion: 0.11
Nodes (29): Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl() (+21 more)

### Community 25 - "workspaceEvents.ts"
Cohesion: 0.09
Nodes (10): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), ArbiterMode, getProbeHitRadiusSites(), materialCodeToBrushTool(), PressPendingState, WorkspaceEventsController (+2 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Diagnostic Ring Buffer History"
Cohesion: 0.25
Nodes (19): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 28 - "Graphify Daemon Environment"
Cohesion: 0.07
Nodes (55): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+47 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.07
Nodes (22): session(), FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv(), makeTmpRepo() (+14 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "overlay.ts"
Cohesion: 0.14
Nodes (26): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+18 more)

### Community 33 - "MockButton"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 34 - "ladder-cli.test.ts"
Cohesion: 0.16
Nodes (28): Module `scripts/ladder.ts`, checkHandoff(), exportPhaseSlice(), formatBriefEnvelope(), formatGoldfishPrompt(), formatHandoff(), formatOneHopSummary(), formatPhaseBody() (+20 more)

### Community 35 - "probes.ts"
Cohesion: 0.12
Nodes (24): frame(), getProbeRing(), resizeCanvas(), snapshotCurrentScopeForGhost(), syncScopeLegend(), AMMETER_PALETTE, clamp(), computeAveragedSeries() (+16 more)

### Community 36 - "SceneHistoryStack"
Cohesion: 0.16
Nodes (7): Module `src/ui/history.ts`, Scene, CanvasSnapshot, SceneHistoryStack, Probe, NonDestructiveResizeResult, StepBaseline

### Community 37 - "psu.ts"
Cohesion: 0.17
Nodes (12): Module `src/sim/psu.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, evaluateElectrodeVoltage(), isConductionNeighbor() (+4 more)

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

### Community 42 - "elephant-pack.ts"
Cohesion: 0.16
Nodes (28): buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+20 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "feasibility-lesson.test.ts"
Cohesion: 0.18
Nodes (4): allResults, FeasibilityLessonGap, KNOWN_GAPS, resultsById

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "run.ts"
Cohesion: 0.23
Nodes (8): Window, BenchOptions, BenchResult, BenchScene, getAdapterString(), runBenchmark(), Module `bench/node.ts`, Module `bench/run.ts`

### Community 47 - "app.ts"
Cohesion: 0.16
Nodes (23): ADR-0017, Module `src/ui/storyboard.ts`, CanvasDiffState, mountApp, LessonStep, applyAuthoringModal(), applyWorldSettingsModal(), closeAuthoringModal() (+15 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 51 - "SimulationController"
Cohesion: 0.11
Nodes (4): replayLessonSteps(), SimulationController, makeController(), runSingleReplay()

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.15
Nodes (12): Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25`, `WGSL_FIELD_SAMPLE` — `src/webgpu/wgsl/common.ts:211`, `WGSL_FIXED` — `src/webgpu/wgsl/common.ts:385` (+4 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.18
Nodes (11): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 6. How it gets made, 7. Stages, 8. Changes to existing project guidance, 9. Left to the builder, Anti-goals (a failure even if it technically works) (+3 more)

### Community 55 - "diagnostics.ts"
Cohesion: 0.18
Nodes (19): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower() (+11 more)

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Element Lifecycle Events"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "export-audit-artifacts.mjs"
Cohesion: 0.23
Nodes (18): Container `#center-column`, absolute(), CONFIG, fileSection(), findingBlocks(), fit(), gateSummary(), git() (+10 more)

### Community 60 - "Workspace Controls and Configuration"
Cohesion: 0.10
Nodes (14): initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues() (+6 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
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

### Community 65 - "Module `src/ui/probes.ts`"
Cohesion: 0.12
Nodes (8): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, DecodedDiagnostics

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

### Community 73 - "ElectronPump"
Cohesion: 0.14
Nodes (7): Module `bench/cpu-step.ts`, Module `src/sim/engine.ts`, Module `src/sim/pump.ts`, EnergyBreakdown, ContactSite, ElectronPump, PumpState

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "particles.ts"
Cohesion: 0.11
Nodes (10): Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, ElectronBoundState, Bound, Free, Inactive, Electrons, Nuclei (+2 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 79 - "Bond Topology and Boundaries"
Cohesion: 0.11
Nodes (49): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/scene.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, applyCapture(), applyFreeing() (+41 more)

### Community 80 - "vitest"
Cohesion: 0.08
Nodes (21): vitest, unpackSimParams(), anchorOf(), farBound(), getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32() (+13 more)

### Community 81 - "Elephant Pack Generator"
Cohesion: 0.19
Nodes (8): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), FakeHarnessOptions

### Community 82 - "bandProfile.ts"
Cohesion: 0.19
Nodes (17): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileState, computeLocalDopingOffset() (+9 more)

### Community 83 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 84 - "Workspace State Serialization"
Cohesion: 0.11
Nodes (33): Module `src/ui/app.ts`, Module `src/ui/share.ts`, MaterialPatch, resolveLoadedSession(), resolveStartupSession(), syncCanvasDiffBadge(), getCanvasDivergence(), getStepBaseline() (+25 more)

### Community 87 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 88 - "requestSimDevice"
Cohesion: 0.46
Nodes (4): main(), Module `src/webgpu/device.ts`, requestSimDevice(), WebGpuUnavailableError

### Community 89 - "normalPair"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 90 - "ref_node_url"
Cohesion: 0.29
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 92 - "browser.ts"
Cohesion: 0.19
Nodes (11): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+3 more)

### Community 93 - "Maxwell Field FDTD Solver"
Cohesion: 0.09
Nodes (27): Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts`, Functions of `WGSL_DEPOSIT`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment() (+19 more)

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "GPU Session Process Management"
Cohesion: 0.18
Nodes (3): SessionDeps, SessionOptions, SessionVersion

### Community 98 - "WebGPUEngine"
Cohesion: 0.06
Nodes (18): Module `feasibility/gpu-parity.ts`, Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, Module `src/webgpu/state.ts`, GpuWarmupHookContext, GpuStage (+10 more)

### Community 99 - "Goldfish Guard and Audit"
Cohesion: 0.29
Nodes (8): appendAudit(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), isOwnSpill(), main(), readLock(), REPO_ROOT

### Community 100 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.20
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "WGSL Bonds Shader Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Physical Simulation Principles"
Cohesion: 0.27
Nodes (8): Allowed Liberties (2D, slowed light, pinned nuclei, electron pump), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Bond Rules & Holes as Empty Bond Spots, Voltage Source as Electron Pump, Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude), Payoffs That Must Emerge (wide vs narrow, field before flow, capacitor, inductor, temperature), Stages (1 passive, 2 semiconductors, 3 transistors), World Settings Tuning Before Stand-In Rules

### Community 123 - "MockElement"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "Application Specification Design"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 128 - "World Simulation Specification"
Cohesion: 0.33
Nodes (6): 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding), 4. The simulated world

### Community 129 - "WGSL Charge Deposition Stage"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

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

### Community 138 - "`WGSL_PUSH` — `src/webgpu/stages/push.ts:28`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 143 - "`WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 171 - "`WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`

### Community 172 - "GPU Physical Evaluators"
Cohesion: 0.32
Nodes (10): Module `src/webgpu/evaluators.ts`, continuityResidual(), corePairEnergy(), EvaluatorContext, poissonResidual(), snapshotEnergy, snapshotMomentum, snapshotTotalCharge() (+2 more)

## Knowledge Gaps
- **62 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+57 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 932 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **57 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `ladder.ts`, `createScene`, `GPU Diagnostics Staging`, `Graph Documentation Export Scripts`, `experiments.ts`, `WebGPU Shader Compilation Constants`, `painter.ts`, `measure.ts`, `renderer.test.ts`, `Camera Viewport Navigation`, `sessionController.ts`, `WGSL Validation Tooling`, `workspaceEvents.ts`, `Diagnostic Ring Buffer History`, `overlay.ts`, `ladder-cli.test.ts`, `SceneHistoryStack`, `psu.ts`, `GPU Physical Evaluators`, `run.ts`, `app.ts`, `diagnostics.ts`, `DOM Element Lifecycle Events`, `Module `src/ui/probes.ts``, `ElectronPump`, `particles.ts`, `Bond Topology and Boundaries`, `bandProfile.ts`, `Workspace State Serialization`, `FieldStage`, `requestSimDevice`, `normalPair`, `ref_node_url`, `Maxwell Field FDTD Solver`, `DepositStage`, `WebGPUEngine`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.158) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _62 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0971322849213691 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `Chrome GPU Session Harness`, `createScene`, `GPU Diagnostics Staging`, `Graph Documentation Export Scripts`, `experiments.ts`, `WebGPU Shader Compilation Constants`, `painter.ts`, `Engine`, `measure.ts`, `renderer.test.ts`, `MaterialCode`, `Camera Viewport Navigation`, `sessionController.ts`, `WGSL Validation Tooling`, `Diagnostic Ring Buffer History`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `overlay.ts`, `ladder-cli.test.ts`, `probes.ts`, `SceneHistoryStack`, `psu.ts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `GPU Physical Evaluators`, `feasibility-lesson.test.ts`, `app.ts`, `diagnostics.ts`, `DOM Element Lifecycle Events`, `particles.ts`, `Bond Topology and Boundaries`, `Elephant Pack Generator`, `bandProfile.ts`, `Workspace State Serialization`, `requestSimDevice`, `normalPair`, `ref_node_url`, `Maxwell Field FDTD Solver`?**
  _High betweenness centrality (0.135) - this node is a cross-community bridge._
- **Are the 10 inferred relationships involving `Engine` (e.g. with `Consequences & Invariants` and `Decision`) actually correct?**
  _`Engine` has 10 INFERRED edges - model-reasoned connections that need verification._
- **Should `createScene` be split into smaller, more focused modules?**
  _Cohesion score 0.09176470588235294 - nodes in this community are weakly interconnected._