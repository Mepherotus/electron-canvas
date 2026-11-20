# Graph Report - Electron Canvas  (2026-11-20)

## Corpus Check
- 233 files · ~425,494 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2820 nodes · 7858 edges · 147 communities (112 shown, 35 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 826 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `c9b6748a`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Browser Session Management
- SimulationSession
- GPU Diagnostics Staging
- WGSL Validation Tooling
- Lesson Physics Verification
- MaterialCode
- Chrome Process Locking
- Agent Repo Tools Registry
- Camera Viewport Navigation
- layout.ts
- ADR-0021 GPU Engine Architecture
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Benchmark and Measurement Runners
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- UI Painter & Brushes
- Known Inconsistencies & Post-Reset Backlog
- Mutation Runner
- Graph Semantic Pipeline Configuration
- 4. Subsystem Invariants & Core Constraints
- Probe History Ring Buffer
- Fermi Pressure Push Tests
- Browser Performance Measurement
- Storyboard Callout Interactions
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- Graph Docs & WGSL Index
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- FDTD & Phi Relaxation
- sessionController.ts
- Browser Process & Lifecycle
- WebGPU Physical Evaluators
- UI Modals and Authoring
- Singlefile HTML Build
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Canvas Overlay & Brush
- LAN Serving Protocol ADR
- bandProfile.ts
- Render Layers & Uniforms
- Interactive Canvas Tool Controls
- Workspace Event Handling
- Mur ABC Boundary Sponge
- GpuState
- Lesson Manifest Definitions
- Workspace State Serialization
- Bond Shader Bindings
- Simulation Goals and Principles
- WGSL Deposit Shader
- experiments.ts
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- Probe Ring & Telemetry
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- Claude Statusline Quota
- BROWSER_LOCK_KEY
- BROWSER_PROFILE
- WGSL Syntax Validation
- Scene Builders & Crossing Counter
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Random & Buffer Utilities
- authoring.test.ts
- getExperimentById
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- WGSL Bonds Shader
- BROWSER_SESSION_FILE
- UI Modals & Settings
- Simulation Stage Execution
- measure-core.ts
- 9-Stage WebGPU FULL_STEP Compute Pipeline
- Lesson Contract Measurement
- Community Label Carryover
- CONFIG
- Elephant Pack Generator
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- LessonStep
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Bond GPU Stage
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Standalone GPU Evaluators
- Architecture Decisions and Docs
- Charge Deposit Stage
- CDP Session Transport
- WGSL Index Exporter
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- .buildEngine
- Architecture Decision Records
- ADR-0021 GPU-Only Architecture
- elephant-pack.ts
- PHYS-1A Adjoint Lorentz Gather & Relativistic Kinematics
- measure.test.ts
- PHYS-1C Open-Switch Barrier & L05 Flyback
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- SimState
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Simulation Session Controls
- GPU Buffer & Pass Encoding
- DEFAULT_VIEWPORTS
- ladder-cli.test.ts
- Diagnostics Staging Ring
- World Settings Modal Tests
- Thevenin Bridge & Reservoir
- Solver Regime Flags
- GPU Stage Runner
- Browser & CDP Session Types
- Walkable-Area Free-Electron Pair-Energy Fermi Force

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 141 edges
2. `MaterialCode` - 99 edges
3. `vitest` - 97 edges
4. `initApp()` - 86 edges
5. `WebGPUEngine` - 81 edges
6. `paintRect()` - 72 edges
7. `createScene()` - 71 edges
8. `Module Contracts Index (generated)` - 64 edges
9. `SimulationController` - 61 edges
10. `BrowserApp` - 59 edges

## Surprising Connections (you probably didn't know these)
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts
- `Module `scripts/export-lessons.ts`` --references--> `exportAllLessonsToDirectory()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/lessonExport.ts
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **UI/UX Interaction & Coordinate Pipeline** — docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_canvas_hud_safe_frame, docs_ui_ux_spec_screen_to_grid [EXTRACTED 0.95]
- **Headless GPU Lifetime and Session Isolation** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_adr_0012_pin_headless_dawn_instance_lifetime_and_sequence_staging_readbacks, tests_gpu_helpers_device_gettestdevice, scripts_gpu_session_withchromesession [EXTRACTED 1.00]
- **PHYS-2A Conservative Valence-Bond Architecture** — docs_known_inconsistencies_phys_2a_valence_bond_hamiltonian, docs_adr_0005_non_particle_holes_as_bond_vacancies_option_s_potential, docs_adr_0005_non_particle_holes_as_bond_vacancies_saturating_gaussian_orbital_force, docs_adr_0008_deterministic_atomic_min_arbitration_for_bond_events_bond_stage_pass_order [EXTRACTED 1.00]
- **Zero-Readback Diagnostic Pipeline** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_amendment_october_2026 [EXTRACTED 1.00]

## Communities (147 total, 35 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.07
Nodes (72): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildDagAndBriefSection(), resolveTargetPhase(), ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow() (+64 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (20): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+12 more)

### Community 2 - "SimulationSession"
Cohesion: 0.05
Nodes (5): Module `src/ui/history.ts`, ExperimentUIProfile, SceneHistoryStack, AuthoringAppLike, SimulationSession

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (62): Module `src/webgpu/layout.ts`, voltmeterSampleCount(), MAX_ELECTRODES, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE (+54 more)

### Community 4 - "WGSL Validation Tooling"
Cohesion: 0.17
Nodes (19): Decision, Module `src/sim/poisson.ts`, Module `src/sim/world.ts`, depositCharge(), gaussError(), PoissonResult, relaxDirichletPhi(), solvePoissonInit() (+11 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.05
Nodes (57): AdapterInfoSummary, BOUNDED_VOLTMETER_LABELS, ChannelContractSummary, CollectLessonContractsOptions, configureL04Drive(), DEFAULT_PRESET_WARM_STEPS, EDGE_DENSITY_PRESET_IDS, EDGE_SNAPSHOT_STEP_WEIGHT (+49 more)

### Community 6 - "MaterialCode"
Cohesion: 0.14
Nodes (14): Module `src/sim/materials.ts`, Material, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+6 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.11
Nodes (26): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+18 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.10
Nodes (32): vitest, buildSimState(), CANONICAL_LESSON_WORLD, FULL_STEP, WebGPUEngine, snapshotTotalCharge(), WGSL_FIELDS, anchorOf() (+24 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (48): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+40 more)

### Community 13 - "Benchmark and Measurement Runners"
Cohesion: 0.12
Nodes (23): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+15 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.15
Nodes (16): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), SimulationController, measureL03NeckMetrics(), makeController(), runContractJob() (+8 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (19): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+11 more)

### Community 16 - "UI Painter & Brushes"
Cohesion: 0.20
Nodes (22): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BrushFootprint, BrushId, brushToMaterial(), BrushTool (+14 more)

### Community 17 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.10
Nodes (29): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+21 more)

### Community 19 - "Graph Semantic Pipeline Configuration"
Cohesion: 0.07
Nodes (60): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+52 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (53): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+45 more)

### Community 21 - "Probe History Ring Buffer"
Cohesion: 0.08
Nodes (29): Module `src/sim/diagnostics.ts`, Module `src/ui/probes.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), regionTemperature(), sampleJx(), sampleJy(), voltageBetween() (+21 more)

### Community 22 - "Fermi Pressure Push Tests"
Cohesion: 0.29
Nodes (10): WGSL_PUSH, vacuumBox(), addPushSnappedOwnWeight(), buildWalkableAreas(), cpuSnappedFreeWeights(), measureGaussian(), measureVarianceY(), roundHalfEven() (+2 more)

### Community 23 - "Browser Performance Measurement"
Cohesion: 0.18
Nodes (25): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, connectAndPrepareTab() (+17 more)

### Community 24 - "Storyboard Callout Interactions"
Cohesion: 0.25
Nodes (4): ScreenRect, LayoutProbeBadgesOptions, CalloutPlacementInput, StoryboardUI

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Particle Canvas Rendering"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 28 - "Graph Docs & WGSL Index"
Cohesion: 0.06
Nodes (52): ADR-0020, Module `scripts/export-graph-docs.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode (+44 more)

### Community 29 - "Server Process Info"
Cohesion: 0.14
Nodes (15): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+7 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.09
Nodes (21): ForbiddenImportRule, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), spawnedDaemonPids (+13 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "FDTD & Phi Relaxation"
Cohesion: 0.08
Nodes (13): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `bench/browser.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/stages/bonds.ts` (+5 more)

### Community 33 - "sessionController.ts"
Cohesion: 0.11
Nodes (22): MaterialPatch, ElectrodeConfig, setSource(), setSwitchOpen(), CanvasSnapshot, DEFAULT_SCOPE_RING_CAPACITY, Probe, applyElectrodeConfigPatch() (+14 more)

### Community 35 - "WebGPU Physical Evaluators"
Cohesion: 0.11
Nodes (36): Module `src/webgpu/evaluators.ts`, assertSubBox(), continuityResidual(), corePairEnergy(), evaluatorContext, fermiEnergy(), fermiSitePassTs(), poissonResidual() (+28 more)

### Community 37 - "Singlefile HTML Build"
Cohesion: 0.18
Nodes (18): esbuild, assertSelfContainedHtml(), buildSingleFile(), BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions, DEFAULT_SHARE_OUT_DIR (+10 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.10
Nodes (22): name, runs-on, steps, timeout-minutes, name, runs-on, steps, timeout-minutes (+14 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (13): Contact-to-Wire Core Interaction Continuity, First-Principles Refactoring Roadmap, Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, Unified Parameterized Material Model, Modified-Canvas Indicator & Snapshot Versioning, Canvas HUD Safe-Frame Contract, Phase 5 UI/UX Architecture & Adversarial Parity Specification, Non-Destructive Dynamic Grid Resizer (+5 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "Canvas Overlay & Brush"
Cohesion: 0.14
Nodes (22): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+14 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "bandProfile.ts"
Cohesion: 0.11
Nodes (20): Module `src/sim/deposit.ts`, Module `src/sim/setupGrid.ts`, Module `src/ui/bandProfile.ts`, Module `src/webgpu/wgsl/common.ts`, SetupGrid, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData (+12 more)

### Community 45 - "Render Layers & Uniforms"
Cohesion: 0.35
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 47 - "Workspace Event Handling"
Cohesion: 0.17
Nodes (18): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle() (+10 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.09
Nodes (23): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+15 more)

### Community 50 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 51 - "Workspace State Serialization"
Cohesion: 0.13
Nodes (24): Module `src/ui/share.ts`, resolveStartupSession(), persistSession(), base64UrlToUint8Array(), clearStorageState(), decodeExperimentHash(), decodeRleBase64Url(), deserializeExperimentState (+16 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.11
Nodes (17): Bindings of `WGSL_GROUP0`, Constants of `WGSL_BOND_HELPERS`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR` (+9 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "WGSL Deposit Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 55 - "experiments.ts"
Cohesion: 0.14
Nodes (20): Module `src/ui/experiments.ts`, Module `src/ui/lessonExport.ts`, result, DEFAULT_MATERIALS, getGateVoltage(), DEFAULT_FERMI_PRESSURE, buildF1Scene(), buildF9MosfetScene() (+12 more)

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event & Element Helpers"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.19
Nodes (22): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+14 more)

### Community 60 - "Goldfish Guard"
Cohesion: 0.12
Nodes (22): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, AGENT_KEYS (+14 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "Probe Ring & Telemetry"
Cohesion: 0.21
Nodes (4): Module `src/ui/sessionController.ts`, advanceClock(), buildGpuWarmupHooks(), DecodedDiagnostics

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.18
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

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "Scene Builders & Crossing Counter"
Cohesion: 0.10
Nodes (33): createF5SpiralScene(), createF7Scene(), Module `bench/scenes.ts`, Module `src/sim/scene.ts`, CrossingCounter, Rect, createScene(), effectiveOffset() (+25 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.12
Nodes (15): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (November 2026) — Documentation Audit, Amendment (November 2026) — CPU Solver Retirement, Amendment (November 2026) — One-Shot Live-State Read Before Lesson Patch, Amendment (November 2026) — One Probe Estimator and Settled Diagnostics, Amendment (November 2026) — Voltmeter Branch Predicate and Sample Count, Amendment (October 2026), Consequences & Invariants (+7 more)

### Community 78 - "Random & Buffer Utilities"
Cohesion: 0.10
Nodes (34): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, addProperVel2D(), BondTopology, buildBondTopology(), hasHostSiliconNeighbor8() (+26 more)

### Community 79 - "authoring.test.ts"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 80 - "getExperimentById"
Cohesion: 0.40
Nodes (5): Module `src/ui/app.ts`, resolveLoadedSession(), syncCanvasDiffBadge(), getExperimentById(), flipBatteryPolarity()

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 83 - "WGSL Bonds Shader"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:457`, WGSL_BONDS

### Community 86 - "UI Modals & Settings"
Cohesion: 0.12
Nodes (29): ADR-0017, Module `src/ui/modals.ts`, Module `src/ui/storyboard.ts`, MATERIALS, CanvasDiffState, mountApp, ensureMaterialEditorDOM(), MATERIAL_EDITOR_LABELS (+21 more)

### Community 87 - "Simulation Stage Execution"
Cohesion: 0.11
Nodes (8): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, GpuStage, StageName, applySnapshot(), GpuBuffers, evalGpuProbes(), evalGpuProbes()

### Community 88 - "measure-core.ts"
Cohesion: 0.11
Nodes (36): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+28 more)

### Community 90 - "Lesson Contract Measurement"
Cohesion: 0.21
Nodes (13): getAdapterInfo(), getAdapterString(), mean(), resolveMeasureContext(), runAppMeasurement(), assertObjectIsEqual(), collectLessonContracts(), countMultiplesOf40In() (+5 more)

### Community 93 - "Elephant Pack Generator"
Cohesion: 0.13
Nodes (17): DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli(), runVisualCheck() (+9 more)

### Community 94 - "WGSL Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:32`

### Community 95 - "Project Documentation Overview"
Cohesion: 0.12
Nodes (17): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Curated Lessons (STAGE1_EXPERIMENTS), Electron Canvas, Emergent Electrical Resistance, Emergent Self-Field Inductance, Installation & Setup (+9 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.09
Nodes (9): ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, PortBusyError, SessionDeps, SessionOptions, SessionVersion, WithChromeSessionOptions (+1 more)

### Community 98 - "LessonStep"
Cohesion: 0.15
Nodes (9): GridRect, LessonStep, populateAuthoringModal(), getCanvasDivergence(), getStepBaseline(), phasesMatch(), probesMatch(), computePresetHash() (+1 more)

### Community 99 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:20`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.22
Nodes (6): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Amendment (November 2026) — On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 118 - "CDP Session Transport"
Cohesion: 0.10
Nodes (11): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, OnDemandServerHandle, ParsedCliArgs, ReadinessState, Viewport (+3 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.19
Nodes (12): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0005 Holes as Valence Bond Vacancies, Option S Slot-Referenced Positive-Definite Potential, Saturating Gaussian Orbital Force, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0009: Core Pseudopotential Grid Matching for Delocalization, CANONICAL_LESSON_WORLD (+4 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:19`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.18
Nodes (10): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:14`, WGSL_RENDER_GRID (+2 more)

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "ADR-0021 GPU-Only Architecture"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:21`, Workgroup memory of `WGSL_FIELDS`

### Community 126 - "elephant-pack.ts"
Cohesion: 0.16
Nodes (21): buildBootstrapPromptSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+13 more)

### Community 128 - "measure.test.ts"
Cohesion: 0.20
Nodes (6): DEFAULT_RTX_WORKERS, DEFAULT_WORKER_POLL_MS, MAX_RTX_WORKERS, ContractJob, ContractJobResult, TabSimState

### Community 130 - "WGSL Deposit Shader"
Cohesion: 0.29
Nodes (7): ADR-0002 Dual-Engine Lockstep & Zero-Readback Rendering, ADR-0019 Isotropic Grid Operators, 4-Color Mehrstellen & Neutral Init, ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged)

### Community 132 - "GPU Engine Architecture Decisions"
Cohesion: 0.18
Nodes (11): latticeSinkPairs Optical-Phonon Deposition, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog (+3 more)

### Community 133 - "SimState"
Cohesion: 0.11
Nodes (30): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/simState.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap() (+22 more)

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 137 - "Simulation Session Controls"
Cohesion: 0.08
Nodes (22): setSurroundingsTemperature(), initApp(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines() (+14 more)

### Community 138 - "GPU Buffer & Pass Encoding"
Cohesion: 0.10
Nodes (7): Module `src/webgpu/renderer.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, CanvasRenderer, PadReservoirStage, PushStage, GpuState

### Community 140 - "ladder-cli.test.ts"
Cohesion: 0.20
Nodes (17): ALLOWED_EFFORTS, exportPhaseSlice(), formatGoldfishPrompt(), formatSliceEnvelope(), goldfishPromptRelPath(), loadGoldfishContract(), loadRoleContract(), loadWorkerContract() (+9 more)

### Community 143 - "Diagnostics Staging Ring"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 145 - "World Settings Modal Tests"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 149 - "GPU Stage Runner"
Cohesion: 0.17
Nodes (12): CLOSED_CIRCUIT_PRESETS, F8RectificationRun, FrameMetrics, measure(), runF8RectificationForSeed(), runFrames(), snapshot(), ADR-0012 (+4 more)

### Community 151 - "Browser & CDP Session Types"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

## Knowledge Gaps
- **99 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+94 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1040 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **35 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `FDTD & Phi Relaxation` to `ladder.ts`, `SimulationSession`, `GPU Diagnostics Staging`, `WGSL Validation Tooling`, `SimState`, `MaterialCode`, `Camera Viewport Navigation`, `GPU Buffer & Pass Encoding`, `Benchmark and Measurement Runners`, `Diagnostics Staging Ring`, `UI Painter & Brushes`, `Known Inconsistencies & Post-Reset Backlog`, `Probe History Ring Buffer`, `Browser Performance Measurement`, `Graph Docs & WGSL Index`, `WebGPU Physical Evaluators`, `Canvas Overlay & Brush`, `bandProfile.ts`, `Render Layers & Uniforms`, `Workspace Event Handling`, `Workspace State Serialization`, `experiments.ts`, `DOM Event & Element Helpers`, `Goldfish Guard`, `Probe Ring & Telemetry`, `WebGPU Shader Compilation Constants`, `Scene Builders & Crossing Counter`, `Random & Buffer Utilities`, `getExperimentById`, `UI Modals & Settings`, `Simulation Stage Execution`, `measure-core.ts`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.165) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _99 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07423423423423424 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `measure.test.ts`, `Browser Session Management`, `GPU Diagnostics Staging`, `WGSL Validation Tooling`, `Lesson Physics Verification`, `SimState`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Camera Viewport Navigation`, `ladder-cli.test.ts`, `Benchmark and Measurement Runners`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `UI Painter & Brushes`, `World Settings Modal Tests`, `Mutation Runner`, `Diagnostics Staging Ring`, `GPU Stage Runner`, `Fermi Pressure Push Tests`, `Browser Performance Measurement`, `Probe History Ring Buffer`, `Graph Docs & WGSL Index`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `sessionController.ts`, `WebGPU Physical Evaluators`, `Singlefile HTML Build`, `Canvas Overlay & Brush`, `bandProfile.ts`, `Render Layers & Uniforms`, `Workspace Event Handling`, `Workspace State Serialization`, `experiments.ts`, `DOM Event & Element Helpers`, `Goldfish Guard`, `WebGPU Shader Compilation Constants`, `Scene Builders & Crossing Counter`, `Random & Buffer Utilities`, `authoring.test.ts`, `UI Modals & Settings`, `Lesson Contract Measurement`, `Elephant Pack Generator`?**
  _High betweenness centrality (0.130) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._