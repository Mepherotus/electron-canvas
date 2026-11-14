# Graph Report - Electron Canvas  (2026-11-14)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2632 nodes · 7245 edges · 149 communities (116 shown, 33 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 777 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `8e34c23c`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Ladder DAG Orchestration
- Probe and Tool Interaction
- Implementation Ladder DAG
- GPU Diagnostics Staging
- export-graph-docs.ts
- Lesson Physics Verification
- Workspace Controller Events
- Chrome Process Locking
- SimulationSession
- Camera Viewport Navigation
- layout.ts
- ADR-0021 GPU Engine Architecture
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Benchmark and Measurement Runners
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- UI Tooltips and Descriptions
- Known Inconsistencies & Post-Reset Backlog
- app.ts
- PRNG Buffer Utilities
- 4. Subsystem Invariants & Core Constraints
- probes.ts
- Module Contracts Index (generated)
- Browser Performance Measurement
- Elephant Dependency Matrix
- WGSL Common Structs
- Graph Update Pipeline Steps
- Painter and Brush Overlays
- Graph Semantic Pipeline Configuration
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- SceneHistoryStack
- Painter Brush Operations
- Electrode Boundary State
- WebGPU Physical Evaluators
- UI Modals and Authoring
- discoverElectrodes
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- ADR-0021 GPU-Only Architecture
- LAN Serving Protocol ADR
- Known Inconsistencies and Documentation
- Teacher Step Callout Renderer
- Elephant Context Packing
- tier1-fermi.test.ts
- Mur ABC Boundary Sponge
- GpuState
- Interactive Canvas Tool Controls
- Workspace State Serialization
- Bond Shader Bindings
- Simulation Goals and Principles
- Elephant Pack Generator
- Lesson Manifest Definitions
- MockElement
- DOM Event Management
- Architecture Specifications and Audits
- Audit Artifact Generation
- bandProfile.ts
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- WebGPU Simulation Compute Stages
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- GPU Pass Stage Encoding
- WGSL Random Number Generator
- Graph Documentation Export Scripts
- WGSL Syntax Validation
- Benchmark Scenes and Lessons
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- MaterialCode
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Electrode Discovery and Overlay
- ref_node_path
- Vector Field Rendering
- app.test.ts
- Canvas Interaction & Tool Handles
- GPU Engine Architecture Decisions
- Workspace Event Handling
- Bond Dynamics WGSL
- measure-core.ts
- Particle Canvas Rendering
- sessionController.ts
- experiments.ts
- CONFIG
- Command Line Argument Parsing
- Modal Dialog Element Mocking
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- Authoring DOM Mocks
- WGSL Bond Freeing Shader
- DecodedDiagnostics
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- PushStage
- Architecture Decisions and Docs
- Band Profile and Materials
- CDP Session Transport
- Module `scripts/measure.ts`
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Bond GPU Stage
- Architecture Decision Records
- diagnostics.ts
- Nuclei
- requestSimDevice
- Curated Curriculum Presets and Authoring
- gpu/bonds.test.ts
- Goldfish Review Guards
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- GPU Snapshot Evaluators
- DEFAULT_VIEWPORTS
- 3x3 Sobel Fermi Pressure Gradient
- Conduction Electron Delocalization
- 4-Cell Outer Magnetic Sponge
- WGSL Charge Deposition Stage

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 140 edges
2. `MaterialCode` - 95 edges
3. `vitest` - 92 edges
4. `initApp()` - 86 edges
5. `WebGPUEngine` - 82 edges
6. `createScene()` - 64 edges
7. `Module Contracts Index (generated)` - 64 edges
8. `paintRect()` - 62 edges
9. `BrowserApp` - 60 edges
10. `SimulationController` - 59 edges

## Surprising Connections (you probably didn't know these)
- `Sequential Staging Readbacks` --conceptually_related_to--> `GpuState`  [INFERRED]
  docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md → src/webgpu/state.ts
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Dawn Instance Lifetime Pinning` --implements--> `getTestDevice()`  [INFERRED]
  docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md → tests/gpu/helpers/device.ts
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Curriculum Presets and Lesson Authoring Flow** — docs_architecture_curriculum_presets, docs_architecture_teacher_authoring, docs_llms_curriculum_manifest [EXTRACTED 0.95]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **GPU-Only Physics Verification & Oracle Hierarchy** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_test_strategy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_fermi_degeneracy_oracle, docs_known_inconsistencies_tier2_lesson_classification [EXTRACTED 0.95]
- **2DEG Fermi Degeneracy Pressure & Pair-Energy Framework** — docs_architecture_fermi_degeneracy, docs_llms_key_architecture_features, src_webgpu_stages_push_pushstage [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_relativistic_evaluators_and_targets [EXTRACTED 0.95]
- **Single-Engine WebGPU Architecture & Runtime Pipeline** — docs_architecture_single_engine_webgpu, docs_architecture_data_flow, src_webgpu_engine_webgpuengine [EXTRACTED 0.95]
- **UI/UX Interaction & Coordinate Pipeline** — docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_canvas_hud_safe_frame, docs_ui_ux_spec_screen_to_grid [EXTRACTED 0.95]
- **Headless GPU Lifetime and Session Isolation** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_adr_0012_pin_headless_dawn_instance_lifetime_and_sequence_staging_readbacks, tests_gpu_helpers_device_gettestdevice, scripts_gpu_session_withchromesession [EXTRACTED 1.00]
- **Zero-Readback Diagnostic Pipeline** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_amendment_october_2026 [EXTRACTED 1.00]

## Communities (149 total, 33 thin omitted)

### Community 0 - "Ladder DAG Orchestration"
Cohesion: 0.09
Nodes (38): ALLOWED_STATUSES, applyCustomStatus(), applyDoneStatus(), checkForbiddenImports(), checkMutationGate(), checkMutationReport(), CONFIG, ContractRole (+30 more)

### Community 1 - "Probe and Tool Interaction"
Cohesion: 0.28
Nodes (15): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+7 more)

### Community 2 - "Implementation Ladder DAG"
Cohesion: 0.17
Nodes (26): Module `scripts/ladder.ts`, buildBootstrapPromptSection(), checkHandoff(), exportPhaseSlice(), formatBriefEnvelope(), formatCodeFitInstruction(), formatGoldfishPrompt(), formatHandoff() (+18 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (56): Module `src/webgpu/layout.ts`, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, GpuProbeDef (+48 more)

### Community 4 - "export-graph-docs.ts"
Cohesion: 0.05
Nodes (60): ADR-0020, Module `scripts/audit-headers.ts`, Module `scripts/export-graph-docs.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding (+52 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.07
Nodes (46): AdapterInfoSummary, getAdapterInfo(), getAdapterString(), assertObjectIsEqual(), BOUNDED_VOLTMETER_LABELS, ChannelContractSummary, collectLessonContracts(), CollectLessonContractsOptions (+38 more)

### Community 6 - "Workspace Controller Events"
Cohesion: 0.08
Nodes (14): initApp(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues(), resizeCanvas() (+6 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.11
Nodes (23): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+15 more)

### Community 8 - "SimulationSession"
Cohesion: 0.09
Nodes (4): Data Flow & Execution Pipeline, GridRect, populateAuthoringModal(), SimulationSession

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.14
Nodes (13): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+5 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.11
Nodes (25): vitest, buildSimState(), CANONICAL_LESSON_WORLD, FULL_STEP, WebGPUEngine, unpackSimParams(), WGSL_FIELDS, applySnapshot() (+17 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.05
Nodes (73): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+65 more)

### Community 13 - "Benchmark and Measurement Runners"
Cohesion: 0.17
Nodes (13): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+5 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.14
Nodes (13): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), advanceClock(), SimulationController, measureL03NeckCurrent(), makeController(), runContractJob() (+5 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (19): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+11 more)

### Community 16 - "UI Tooltips and Descriptions"
Cohesion: 0.16
Nodes (15): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+7 more)

### Community 17 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.12
Nodes (11): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+3 more)

### Community 18 - "app.ts"
Cohesion: 0.13
Nodes (22): ADR-0017, Module `src/ui/modals.ts`, DEFAULT_MATERIALS, MaterialPatch, MATERIALS, checkStability(), CanvasDiffState, mountApp (+14 more)

### Community 19 - "PRNG Buffer Utilities"
Cohesion: 0.16
Nodes (26): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/rng.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon() (+18 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (47): scripts, audit:export, bench:node, bench:serve, build, build:app, debug:chrome, elephant:agy (+39 more)

### Community 21 - "probes.ts"
Cohesion: 0.12
Nodes (27): Module `src/ui/probes.ts`, frame(), getProbeRing(), snapshotCurrentScopeForGhost(), syncScopeLegend(), AMMETER_PALETTE, AmmeterProbe, clamp() (+19 more)

### Community 22 - "Module Contracts Index (generated)"
Cohesion: 0.13
Nodes (13): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/sim/deposit.ts`, Module `src/sim/setupGrid.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/materialEditor.ts` (+5 more)

### Community 23 - "Browser Performance Measurement"
Cohesion: 0.14
Nodes (23): esbuild, assertLoopback127(), createDefaultTransport(), abortableSleep(), connectAndPrepareTab(), parseWithNonFinite(), DEFAULT_RTX_WORKERS, DEFAULT_WORKER_POLL_MS (+15 more)

### Community 24 - "Elephant Dependency Matrix"
Cohesion: 0.25
Nodes (15): Module `scripts/elephant-pack.ts`, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), checkMatrixDrift(), extractHistoricalBaselineIds(), extractReferencedPhaseIds() (+7 more)

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Painter and Brush Overlays"
Cohesion: 0.17
Nodes (19): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+11 more)

### Community 28 - "Graph Semantic Pipeline Configuration"
Cohesion: 0.05
Nodes (69): AGENT_KEYS, ALL_STAGES, appendAudit(), COORDINATOR_READS, FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), hookCall() (+61 more)

### Community 29 - "Server Process Info"
Cohesion: 0.14
Nodes (15): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+7 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.05
Nodes (23): ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), spawnedDaemonPids, childEnv() (+15 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 33 - "Painter Brush Operations"
Cohesion: 0.19
Nodes (24): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+16 more)

### Community 34 - "Electrode Boundary State"
Cohesion: 0.11
Nodes (23): Numerical Stability Gate & Relativistic Electron Kinematics, Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, BoundaryEdge, DiscoveredElectrode, EDGE_DIRS (+15 more)

### Community 35 - "WebGPU Physical Evaluators"
Cohesion: 0.11
Nodes (29): Module `src/webgpu/evaluators.ts`, ElectronBoundState, Bound, Free, Inactive, continuityResidual(), corePairEnergy(), evaluatorContext (+21 more)

### Community 37 - "discoverElectrodes"
Cohesion: 0.13
Nodes (3): discoverElectrodes(), isConductionNeighbor(), getStepBaseline()

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.10
Nodes (22): name, runs-on, steps, timeout-minutes, name, runs-on, steps, timeout-minutes (+14 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.16
Nodes (14): First-Principles Refactoring Roadmap, Phase 1: Free-Electron Langevin Thermostat & Contact Parity, Phase 2: Zero-Bias Ammeter Gaussian Band Flux, Phase 3: Unified Parameterized Material Model, Phase 4: Lesson Corpus Cleanup & Didactic Benchmarks, Modified-Canvas Indicator & Snapshot Versioning, Canvas HUD Safe-Frame Contract, Phase 5 UI/UX Architecture & Adversarial Parity Specification (+6 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "ADR-0021 GPU-Only Architecture"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Known Inconsistencies and Documentation"
Cohesion: 0.17
Nodes (12): Two-Tier Test Strategy, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, Legacy Compatibility and Documentation Drift (+4 more)

### Community 45 - "Teacher Step Callout Renderer"
Cohesion: 0.17
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 46 - "Elephant Context Packing"
Cohesion: 0.15
Nodes (29): buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+21 more)

### Community 47 - "tier1-fermi.test.ts"
Cohesion: 0.13
Nodes (13): GpuStage, WGSL_PUSH, vacuumBox(), evalGpuProbes(), addPushSnappedOwnWeight(), buildWalkableAreas(), cpuSnappedFreeWeights(), measureGaussian() (+5 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.14
Nodes (27): Module `src/ui/app.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), base64UrlToUint8Array(), clearStorageState(), computePresetHash(), decodeExperimentHash() (+19 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.12
Nodes (15): Bindings of `WGSL_GROUP0`, Constants of `WGSL_RNG`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`) (+7 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "Elephant Pack Generator"
Cohesion: 0.13
Nodes (17): DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli(), runVisualCheck() (+9 more)

### Community 55 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 56 - "MockElement"
Cohesion: 0.13
Nodes (10): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+2 more)

### Community 57 - "DOM Event Management"
Cohesion: 0.10
Nodes (3): MockDocument, MockElement, parseHtmlIntoMockDoc()

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.19
Nodes (22): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+14 more)

### Community 60 - "bandProfile.ts"
Cohesion: 0.20
Nodes (17): Module `src/ui/bandProfile.ts`, effectiveOffset(), BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset() (+9 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "WebGPU Simulation Compute Stages"
Cohesion: 0.12
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/thermostat.ts`, FieldStage, ThermostatStage

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.16
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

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

### Community 71 - "GPU Pass Stage Encoding"
Cohesion: 0.12
Nodes (9): Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/state.ts`, contactBoundaryEdges(), fieldLayout, SimParamsValues, PumpStage, buildPumpAux(), GpuBuffers (+1 more)

### Community 72 - "WGSL Random Number Generator"
Cohesion: 0.64
Nodes (6): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Functions of `WGSL_RNG`, normalPair(), pcg4d(), uniform01()

### Community 73 - "Graph Documentation Export Scripts"
Cohesion: 0.28
Nodes (5): Module Topology & System Boundaries, WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, Module `src/webgpu/renderer.ts`, Core Documentation Manifest, CanvasRenderer

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "Benchmark Scenes and Lessons"
Cohesion: 0.09
Nodes (34): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), createF5SpiralScene(), createF7Scene(), Module `bench/run.ts`, Module `bench/scenes.ts` (+26 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.12
Nodes (15): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (November 2026) — Documentation Audit, Amendment (November 2026) — CPU Solver Retirement, Amendment (November 2026) — One-Shot Live-State Read Before Lesson Patch, Amendment (November 2026) — One Probe Estimator and Settled Diagnostics, Amendment (November 2026) — Voltmeter Branch Predicate and Sample Count, Amendment (October 2026), Consequences & Invariants (+7 more)

### Community 78 - "MaterialCode"
Cohesion: 0.11
Nodes (23): Decision, Module `src/sim/poisson.ts`, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+15 more)

### Community 79 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:20`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 80 - "Electrode Discovery and Overlay"
Cohesion: 0.67
Nodes (7): initHoverTooltips(), destroy(), hideTooltip(), onDismiss(), onKeyDown(), onPointerMove(), showTooltip()

### Community 81 - "ref_node_path"
Cohesion: 0.23
Nodes (9): result, getExperimentById(), STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest, LessonManifestEntry (+1 more)

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 83 - "app.test.ts"
Cohesion: 0.21
Nodes (8): getGateVoltage(), setSource(), setSurroundingsTemperature(), setSwitchOpen(), syncGpuParams(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 84 - "Canvas Interaction & Tool Handles"
Cohesion: 0.50
Nodes (4): Single-Engine WebGPU Architecture, System Overview, Architecture Decision Records Manifest, Electron Canvas LLM Documentation Index

### Community 85 - "GPU Engine Architecture Decisions"
Cohesion: 0.14
Nodes (9): ADR-0018: Explicit Solver Regime Configuration, ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Energy-Consistent Fermi Degeneracy Oracle, Standalone GPU Evaluators, Verification Oracle Hierarchy, Rejected Alternatives (Do Not Repeat) (+1 more)

### Community 86 - "Workspace Event Handling"
Cohesion: 0.19
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), ArbiterMode (+9 more)

### Community 87 - "Bond Dynamics WGSL"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:366`, WGSL_BONDS

### Community 88 - "measure-core.ts"
Cohesion: 0.11
Nodes (34): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+26 more)

### Community 89 - "Particle Canvas Rendering"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 90 - "sessionController.ts"
Cohesion: 0.10
Nodes (31): Lossless Lesson State Sharing, Module `src/sim/materials.ts`, Module `src/ui/sessionController.ts`, Material, updateMaterialSpec(), ElectrodeConfig, syncWorldParams(), syncCanvasDiffBadge() (+23 more)

### Community 91 - "experiments.ts"
Cohesion: 0.18
Nodes (14): Curated Curriculum Presets, Teacher Lesson Authoring UI, Module `src/ui/experiments.ts`, Curriculum Presets Manifest, buildF1Scene(), buildF9MosfetScene(), CellPatch, ElectrodeStepOverride (+6 more)

### Community 93 - "Command Line Argument Parsing"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:26`, WGSL_BOND_HELPERS

### Community 94 - "Modal Dialog Element Mocking"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.09
Nodes (9): ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, PortBusyError, SessionDeps, SessionOptions, SessionVersion, WithChromeSessionOptions (+1 more)

### Community 98 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 99 - "WGSL Bond Freeing Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:150`, WGSL_FREEING

### Community 100 - "DecodedDiagnostics"
Cohesion: 0.15
Nodes (7): Diagnostics, Probes & Dual-Axis DSO Oscilloscope, Module `src/webgpu/engine.ts`, computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, StageName, DecodedDiagnostics

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.22
Nodes (6): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Amendment (November 2026) — On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "PushStage"
Cohesion: 0.20
Nodes (6): 2DEG Fermi Degeneracy Pressure Force, Non-Stalling Power Supply & Capacitive Insulated Gate, Key Architecture & Physics Features Manifest, Emergent Solid-State Physics, BondTopology, PushStage

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Band Profile and Materials"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:30`

### Community 118 - "CDP Session Transport"
Cohesion: 0.10
Nodes (11): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, OnDemandServerHandle, ParsedCliArgs, ReadinessState, Viewport (+3 more)

### Community 119 - "Module `scripts/measure.ts`"
Cohesion: 0.24
Nodes (11): Module `scripts/measure.ts`, BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, mean(), resolveMeasureContext(), runAppMeasurement(), stringifyWithNonFinite() (+3 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.24
Nodes (3): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0010: Boundary Damping, Wall Restitution, and Lattice Thermostat, ADR-0013: Spatial Band Ammeter Averaging

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "diagnostics.ts"
Cohesion: 0.36
Nodes (10): Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), Rect, regionTemperature(), sampleJx(), sampleJy(), voltageBetween() (+2 more)

### Community 126 - "Nuclei"
Cohesion: 0.28
Nodes (3): Module `src/sim/particles.ts`, Electrons, Nuclei

### Community 127 - "requestSimDevice"
Cohesion: 0.46
Nodes (4): main(), Module `src/webgpu/device.ts`, requestSimDevice(), WebGpuUnavailableError

### Community 130 - "gpu/bonds.test.ts"
Cohesion: 0.47
Nodes (4): vacancySlots(), anchorOf(), farBound(), sharedVacancy()

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 165 - "WGSL Charge Deposition Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:19`, WGSL_DEPOSIT

## Knowledge Gaps
- **85 isolated node(s):** `ADR-0021`, `ADR-0021`, `ADR-0021`, `ADR-0021`, `ADR-0021` (+80 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 953 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Probe and Tool Interaction`, `gpu/bonds.test.ts`, `Implementation Ladder DAG`, `export-graph-docs.ts`, `Lesson Physics Verification`, `GPU Diagnostics Staging`, `Chrome Process Locking`, `Camera Viewport Navigation`, `ADR-0006: Relaxed Potential & Non-Stalling PSU`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `UI Tooltips and Descriptions`, `PRNG Buffer Utilities`, `probes.ts`, `Browser Performance Measurement`, `Painter and Brush Overlays`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Painter Brush Operations`, `Electrode Boundary State`, `WebGPU Physical Evaluators`, `tier1-fermi.test.ts`, `Workspace State Serialization`, `Elephant Pack Generator`, `bandProfile.ts`, `WebGPU Shader Compilation Constants`, `WGSL Random Number Generator`, `Benchmark Scenes and Lessons`, `MaterialCode`, `ref_node_path`, `app.test.ts`, `Workspace Event Handling`, `Modal Dialog Element Mocking`, `Authoring DOM Mocks`, `requestSimDevice`?**
  _High betweenness centrality (0.141) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADR-0021`, `ADR-0021`, `ADR-0021` to the rest of the system?**
  _85 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder DAG Orchestration` be split into smaller, more focused modules?**
  _Cohesion score 0.09268292682926829 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `Probe and Tool Interaction`, `Implementation Ladder DAG`, `GPU Diagnostics Staging`, `export-graph-docs.ts`, `Camera Viewport Navigation`, `UI Tooltips and Descriptions`, `Known Inconsistencies & Post-Reset Backlog`, `app.ts`, `PRNG Buffer Utilities`, `probes.ts`, `Elephant Dependency Matrix`, `Painter and Brush Overlays`, `SceneHistoryStack`, `Painter Brush Operations`, `Electrode Boundary State`, `WebGPU Physical Evaluators`, `Teacher Step Callout Renderer`, `Workspace State Serialization`, `bandProfile.ts`, `WebGPU Simulation Compute Stages`, `WebGPU Shader Compilation Constants`, `GPU Pass Stage Encoding`, `WGSL Random Number Generator`, `Graph Documentation Export Scripts`, `Benchmark Scenes and Lessons`, `MaterialCode`, `Workspace Event Handling`, `measure-core.ts`, `sessionController.ts`, `experiments.ts`, `DecodedDiagnostics`, `Module `scripts/measure.ts``, `Architecture Decisions and Roadmap`, `Bond GPU Stage`, `diagnostics.ts`, `Nuclei`, `requestSimDevice`?**
  _High betweenness centrality (0.096) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `GPU Diagnostics Staging` be split into smaller, more focused modules?**
  _Cohesion score 0.07067307692307692 - nodes in this community are weakly interconnected._