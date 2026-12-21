# Graph Report - Electron Canvas  (2026-12-21)

## Corpus Check
- 238 files · ~486,584 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 3043 nodes · 8792 edges · 156 communities (126 shown, 30 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 962 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `ee1c6e10`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Implementation Ladder Tooling
- Browser Session Management
- Grid Field Indexing
- GPU Diagnostics Staging
- World Settings and Canvas Diff
- Lesson Physics Verification
- Canvas Stroke Undo Redo
- Chrome Process Locking
- Agent Repo Tools Registry
- Camera Viewport Navigation
- layout.ts
- ADR-0021 GPU Engine Architecture
- Mutation Runner Config
- WebGPU Stage Pipeline
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- UI Painter & Brushes
- Known Inconsistencies & Post-Reset Backlog
- Mutation Runner
- Semantic Graph Update Script
- 4. Subsystem Invariants & Core Constraints
- probes.ts
- Scene Builder and Session Controls
- Browser Performance Measurement
- Debt Ledger & Handoffs
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- Graph Docs & WGSL Index
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- GPU Physics Test Scenes
- Browser Process & Lifecycle
- GPU Conservation Evaluators
- Undo Redo Paint History
- Singlefile HTML Build
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- getExperimentById
- LAN Serving Protocol ADR
- Workspace Event Handling
- Scene
- graphify-daemon.mjs
- RC Contract Test Helpers
- Mur ABC Boundary Sponge
- Module `scripts/ladder.ts`
- Maxwell And Phi Pipelines
- Workspace State Serialization
- WGSL Bond Shader Index
- Simulation Goals and Principles
- countChromeProcesses
- World Settings Mock Tests
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- LayerVisibility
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
- World Settings and Experiments
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- scene.ts
- Electron Canvas
- DecodedDiagnostics
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- Callout And Teacher Overlay
- BROWSER_SESSION_FILE
- tier1-bonds.test.ts
- Curriculum Circuit Geometries
- initApp
- WebGPU Benchmarks and Device
- Graph Daemon Configuration
- Electron Canvas Architecture
- Lesson Manifest Definitions
- CONFIG
- WGSL Shader Checker
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- Module Contracts And RNG
- Elephant Pack Generator
- GPU Compute Pipeline Encoder
- SetupGrid
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Render Layers & Contracts
- Architecture Decisions and Docs
- WGSL Fields Stage
- CDP Session Transport
- Single-File Build Tooling
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- camera.ts
- Architecture Decision Records
- Elephant Pack Drift
- evaluateProbe
- Scope Legend and Colors
- Nuclei
- WGSL Index Exporter
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Diagnostic Staging and Voltmeter
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- sessionController.ts
- Module Header Auditing
- DEFAULT_VIEWPORTS
- bandProfile.ts
- WebGPU Device Initialization
- DEFAULT_CONTROL_TIMEOUT_MS
- Thevenin Bridge And Reservoir
- SimulationController
- frame
- CanvasRenderer
- Browser & CDP Session Types
- GPU Bond Compute Stage
- Consequences & Invariants
- Mock DOM Authoring Tests
- renderer.ts
- measure.test.ts
- runF3EnergyThroughFieldSeed
- Single-File Build Script
- runRcAcJob

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 156 edges
2. `MaterialCode` - 103 edges
3. `vitest` - 99 edges
4. `initApp()` - 91 edges
5. `createScene()` - 83 edges
6. `WebGPUEngine` - 82 edges
7. `paintRect()` - 81 edges
8. `SimulationController` - 78 edges
9. `Module Contracts Index (generated)` - 64 edges
10. `BrowserApp` - 61 edges

## Surprising Connections (you probably didn't know these)
- `Module `scripts/measure.ts`` --references--> `BrowserRunnerOptions`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → scripts/measure.ts
- `Module `scripts/measure.ts`` --references--> `ChromeLessonContractsPoolOptions`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → scripts/measure.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **UI/UX Interaction & Coordinate Pipeline** — docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_canvas_hud_safe_frame, docs_ui_ux_spec_screen_to_grid [EXTRACTED 0.95]
- **Curriculum Block B and RC Filter Geometries** — docs_curriculum_geometries_f10_rc_lowpass_lp_zsym_l16_d8w12, docs_curriculum_geometries_f11_rc_highpass_hp_w2_l12_d14h10, docs_curriculum_geometries_f7_silicon_temperature, docs_curriculum_geometries_f7b_extrinsic_doping, docs_curriculum_geometries_f8_pn_diode [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]
- **Dawn Multi-Fork and RTX Verification Architecture** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_packed_readback, docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_chrome_backend, docs_architecture_verification_harness, docs_known_inconsistencies_debt_12 [INFERRED 0.95]

## Communities (156 total, 30 thin omitted)

### Community 0 - "Implementation Ladder Tooling"
Cohesion: 0.09
Nodes (32): ALLOWED_STATUSES, applyCustomStatus(), applyDoneStatus(), canonicalizeMetadataModel(), checkForbiddenImports(), checkMutationGate(), checkMutationReport(), CONFIG (+24 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (20): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+12 more)

### Community 2 - "Grid Field Indexing"
Cohesion: 0.15
Nodes (21): Decision, Module `src/sim/poisson.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, depositCharge(), gaussError(), PoissonResult, relaxDirichletPhi() (+13 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (59): Module `src/webgpu/layout.ts`, MAX_ELECTRODES, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+51 more)

### Community 4 - "World Settings and Canvas Diff"
Cohesion: 0.13
Nodes (24): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+16 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.03
Nodes (98): BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, countMultiplesOf40In(), DEFAULT_PRESET_WARM_STEPS, EDGE_DENSITY_PRESET_IDS, EDGE_SNAPSHOT_STEP_WEIGHT, EdgeDensityContractSummary (+90 more)

### Community 6 - "Canvas Stroke Undo Redo"
Cohesion: 0.11
Nodes (40): Module `scripts/measure-core.ts`, Module `scripts/measure.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken (+32 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.09
Nodes (32): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+24 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.19
Nodes (5): Module `src/ui/camera.ts`, clampVal(), computeSafeRect(), fitZoomForRect(), ViewportCamera

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.09
Nodes (38): vitest, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator (+30 more)

### Community 12 - "Mutation Runner Config"
Cohesion: 0.08
Nodes (53): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), createVitestConfigResolver(), excerptAround() (+45 more)

### Community 13 - "WebGPU Stage Pipeline"
Cohesion: 0.09
Nodes (32): buildSimState(), SimulationControllerOptions, GpuStage, WebGPUEngine, WGSL_PUSH, applySnapshot(), vacuumBox(), readTexturePixels() (+24 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.21
Nodes (25): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), runRcPlumbingSmoke(), runSmoke(), meanRhoSites(), rcDftFundAmp(), rcSampleMean() (+17 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.12
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 16 - "UI Painter & Brushes"
Cohesion: 0.23
Nodes (20): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BrushFootprint, BrushId, brushToMaterial(), computeHollowCoilCells() (+12 more)

### Community 17 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.09
Nodes (31): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+23 more)

### Community 19 - "Semantic Graph Update Script"
Cohesion: 0.13
Nodes (32): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+24 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (54): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+46 more)

### Community 21 - "probes.ts"
Cohesion: 0.14
Nodes (21): Module `src/ui/probes.ts`, AMMETER_PALETTE, AmmeterProbe, clamp(), computeAveragedSeries(), DEFAULT_MIN_SPAN, DEFAULT_SCOPE_RING_CAPACITY, DEFAULT_UNIT_MIN_SPANS (+13 more)

### Community 22 - "Scene Builder and Session Controls"
Cohesion: 0.08
Nodes (12): GridRect, ExperimentUIProfile, LessonStep, PredictionQuestion, AuthoringAppLike, BrushTool, applyEnergyOffsetCoUpdate(), getCanvasDivergence() (+4 more)

### Community 23 - "Browser Performance Measurement"
Cohesion: 0.18
Nodes (23): assertLoopback127(), createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, connectAndPrepareTab() (+15 more)

### Community 24 - "Debt Ledger & Handoffs"
Cohesion: 0.26
Nodes (18): addDebtRow(), checkHandoff(), checkOpenDebtGate(), closeDebtRow(), escapeDebtPipes(), findDebtSection(), formatPromptEnvelope(), handoffRelPath() (+10 more)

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
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 29 - "Server Process Info"
Cohesion: 0.15
Nodes (17): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+9 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.09
Nodes (20): ForbiddenImportRule, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), spawnedDaemonPids (+12 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.14
Nodes (32): buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+24 more)

### Community 33 - "GPU Physics Test Scenes"
Cohesion: 0.10
Nodes (33): CrossingCounter, createScene(), paintRect(), buildF1LoopScene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene(), buildF7bScene() (+25 more)

### Community 35 - "GPU Conservation Evaluators"
Cohesion: 0.11
Nodes (41): Module `src/webgpu/evaluators.ts`, CANONICAL_LESSON_WORLD, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), evaluatorContext, fermiEnergy() (+33 more)

### Community 36 - "Undo Redo Paint History"
Cohesion: 0.10
Nodes (5): Module `src/ui/history.ts`, Module `src/ui/sessionController.ts`, SceneHistoryStack, flipBatteryPolarity(), resizeSceneNonDestructive()

### Community 37 - "Singlefile HTML Build"
Cohesion: 0.29
Nodes (13): assertSelfContainedHtml(), buildSingleFile(), DEFAULT_SHARE_OUT_DIR, escapeInlineScript(), inlineAppBundle(), parseBuildSingleArgs(), REPO_ROOT, resolveGitShortSha() (+5 more)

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
Cohesion: 0.08
Nodes (25): Lesson `f10-rc-lowpass` — 11. RC Low-Pass Filter, Lesson `f11-rc-highpass` — 12. RC High-Pass Filter & Edge Detector, Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick (+17 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Workspace Event Handling"
Cohesion: 0.09
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 45 - "Scene"
Cohesion: 0.14
Nodes (25): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode (+17 more)

### Community 46 - "graphify-daemon.mjs"
Cohesion: 0.11
Nodes (30): cmdlineOf(), compileIgnore(), DEBOUNCE_MS, ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE (+22 more)

### Community 47 - "RC Contract Test Helpers"
Cohesion: 0.18
Nodes (13): configureL04Drive(), countActiveInsulatorSlots(), l04BoundRightCount(), l04FreedSlotCount(), mean(), rcHpBoundRightCount(), rcLpBoundAboveCount(), rcTau63() (+5 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "Module `scripts/ladder.ts`"
Cohesion: 0.15
Nodes (17): Module `scripts/ladder.ts`, DebtMutationResult, DebtRow, DebtRowInput, formatBriefEnvelope(), formatHandoff(), formatOneHopSummary(), formatOpenDebtSection() (+9 more)

### Community 50 - "Maxwell And Phi Pipelines"
Cohesion: 0.11
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/push.ts`, FieldStage, PushStage

### Community 51 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (38): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, resolveLoadedSession(), resolveStartupSession(), ExperimentPreset, STAGE1_EXPERIMENTS, ExportAllLessonsResult (+30 more)

### Community 52 - "WGSL Bond Shader Index"
Cohesion: 0.09
Nodes (21): Bindings of `WGSL_BONDS`, Bindings of `WGSL_GROUP0`, Constants of `WGSL_BOND_HELPERS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0` (+13 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "countChromeProcesses"
Cohesion: 0.67
Nodes (4): countChromeProcesses(), processFilter(), runPowerShell(), stopChromeProcesses()

### Community 55 - "World Settings Mock Tests"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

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
Cohesion: 0.18
Nodes (15): AGENT_KEYS, ALL_STAGES, appendAudit(), COORDINATOR_READS, expandSafeBraces(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision() (+7 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "LayerVisibility"
Cohesion: 0.37
Nodes (12): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+4 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.13
Nodes (19): Module `src/webgpu/compile.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, FIELDS_WGSL, WGSL_FIELDS, WGSL_FIELD_SAMPLE (+11 more)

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

### Community 75 - "World Settings and Experiments"
Cohesion: 0.13
Nodes (36): Module `src/ui/experiments.ts`, checkStability(), buildF10RcLowPassScene(), buildF11RcHighPassScene(), buildF1Scene(), buildF9MosfetScene(), buildRcAcOverrides(), buildRcDcOverrides() (+28 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "scene.ts"
Cohesion: 0.10
Nodes (42): Module `src/sim/bonds.ts`, Module `src/sim/materials.ts`, Module `src/sim/morph.ts`, Module `src/sim/rng.ts`, Module `src/sim/scene.ts`, addProperVel2D(), BondTopology, buildBondTopology() (+34 more)

### Community 79 - "Electron Canvas"
Cohesion: 0.09
Nodes (23): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, Architecture Decision Records Index, Electron Canvas Documentation Index (llms.txt) (+15 more)

### Community 80 - "DecodedDiagnostics"
Cohesion: 0.18
Nodes (4): computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, DecodedDiagnostics

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:442`

### Community 83 - "Callout And Teacher Overlay"
Cohesion: 0.17
Nodes (14): Module `src/ui/storyboard.ts`, ScreenRect, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects(), gridRectToScreenRect() (+6 more)

### Community 85 - "tier1-bonds.test.ts"
Cohesion: 0.20
Nodes (5): anchorOf(), BOND_WORLD, boundAt(), F8DriftMetrics, ADR-0021

### Community 87 - "initApp"
Cohesion: 0.07
Nodes (21): Module `src/ui/app.ts`, computeMinStableTemperature(), applyTemperatureSliderInput(), formatAcFrequencyLabel(), initApp(), applyGridResize(), fitCameraToSafeRect(), rebuildEngines() (+13 more)

### Community 88 - "WebGPU Benchmarks and Device"
Cohesion: 0.11
Nodes (26): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+18 more)

### Community 89 - "Graph Daemon Configuration"
Cohesion: 0.19
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), ArbiterMode (+9 more)

### Community 90 - "Electron Canvas Architecture"
Cohesion: 0.07
Nodes (29): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Packed Single-Buffer Readback and Multi-Fork Dawn, Rejected Alternatives (Do Not Repeat), 1. System Overview (+21 more)

### Community 91 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 93 - "WGSL Shader Checker"
Cohesion: 0.18
Nodes (15): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl() (+7 more)

### Community 94 - "WGSL Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:33`

### Community 95 - "Project Documentation Overview"
Cohesion: 0.20
Nodes (11): Checkpoint `6.0-1`, Curriculum Geometries — RC Filters (`L12` / `L13`), Drive Contract, `f10-rc-lowpass` — `lp-zsym-L16-d8W12`, `f11-rc-highpass` — `hp-W2-L12-d14H10`, f7-silicon-temperature (L06, 70x40), f7b-extrinsic-doping (L07, 70x40), f8-pn-diode (L08, 70x40) (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.06
Nodes (11): AcquireChromeLockDeps, ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, LockMeta, PortBusyError, SessionDeps, SessionOptions (+3 more)

### Community 98 - "Module Contracts And RNG"
Cohesion: 0.19
Nodes (16): Module `bench/browser.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/modals.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/rngRef.ts`, Module `src/webgpu/stages/bonds.ts` (+8 more)

### Community 99 - "Elephant Pack Generator"
Cohesion: 0.12
Nodes (15): DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli(), runVisualCheck() (+7 more)

### Community 100 - "GPU Compute Pipeline Encoder"
Cohesion: 0.08
Nodes (11): Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/thermostat.ts`, Module `src/webgpu/state.ts`, StageName, PadReservoirStage, ThermostatStage, GpuBuffers (+3 more)

### Community 101 - "SetupGrid"
Cohesion: 0.29
Nodes (3): Module `src/sim/deposit.ts`, Module `src/sim/setupGrid.ts`, SetupGrid

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "Render Layers & Contracts"
Cohesion: 0.15
Nodes (18): ALLOWED_EFFORTS, exportPhaseSlice(), formatCodeFitInstruction(), formatGoldfishPrompt(), formatSliceEnvelope(), goldfishPromptRelPath(), loadGoldfishContract(), loadRoleContract() (+10 more)

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "WGSL Fields Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:20`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 118 - "CDP Session Transport"
Cohesion: 0.10
Nodes (11): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, OnDemandServerHandle, ParsedCliArgs, ReadinessState, Viewport (+3 more)

### Community 119 - "Single-File Build Tooling"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, Workgroup memory of `WGSL_FIELDS`

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.15
Nodes (14): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization (+6 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:19`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:14`

### Community 123 - "camera.ts"
Cohesion: 0.27
Nodes (8): CameraAnimation, CameraState, CanvasRect, GridPointResult, gridToScreen(), MAX_ZOOM, MIN_ZOOM, screenToGrid()

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "Elephant Pack Drift"
Cohesion: 0.21
Nodes (17): Module `scripts/elephant-pack.ts`, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), checkMatrixDrift(), dedentBlock(), extractHistoricalBaselineIds() (+9 more)

### Community 126 - "evaluateProbe"
Cohesion: 0.28
Nodes (11): Module `src/sim/diagnostics.ts`, Module `src/webgpu/wgsl/common.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), Rect, regionTemperature(), sampleJx(), sampleJy() (+3 more)

### Community 128 - "Nuclei"
Cohesion: 0.28
Nodes (3): Module `src/sim/particles.ts`, Electrons, Nuclei

### Community 129 - "WGSL Index Exporter"
Cohesion: 0.20
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

### Community 130 - "WGSL Deposit Shader"
Cohesion: 0.18
Nodes (9): Per-Electrode electrodeState Target Synchronization, ADR-0019 Isotropic Grid Operators & Neutral Init, 4-Color 9-Point Mehrstellen Relaxation, ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Pad-Buffered Continuous Thevenin Boundary Closure (+1 more)

### Community 132 - "GPU Engine Architecture Decisions"
Cohesion: 0.67
Nodes (3): ADR-0018 Explicit Solver Regime Configuration, resolveWorldSettings, SimParams._pad0 Absolute Regime Bitfield

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 137 - "sessionController.ts"
Cohesion: 0.06
Nodes (47): ElectrodeConfig, setSource(), setSurroundingsTemperature(), setSwitchOpen(), syncWorldParams(), CanvasDiffState, pushGpuElectrodeState(), refreshGpuElectrodes() (+39 more)

### Community 138 - "Module Header Auditing"
Cohesion: 0.33
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 140 - "bandProfile.ts"
Cohesion: 0.20
Nodes (15): Module `src/ui/bandProfile.ts`, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), DEPLETION_FIELD_THRESHOLD (+7 more)

### Community 141 - "WebGPU Device Initialization"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 144 - "SimulationController"
Cohesion: 0.11
Nodes (4): SimulationController, makeController(), runFrames(), runSessionF2Polarity20VJob()

### Community 145 - "frame"
Cohesion: 0.43
Nodes (7): frame(), getProbeRing(), resizeCanvas(), snapshotCurrentScopeForGhost(), syncScopeLegend(), resolveProbeColor(), resolveProbeColors()

### Community 147 - "Browser & CDP Session Types"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 150 - "Mock DOM Authoring Tests"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 151 - "renderer.ts"
Cohesion: 0.53
Nodes (4): ALPHA_BLEND, WGSL_RENDER_GRID, WGSL_RENDER_PARTICLES, WGSL_RENDER_VECTORS

### Community 153 - "measure.test.ts"
Cohesion: 0.10
Nodes (22): AdapterInfoSummary, getAdapterString(), DEFAULT_RTX_WORKERS, DEFAULT_WORKER_POLL_MS, MAX_RTX_WORKERS, parseRtxWorkers(), assertObjectIsEqual(), collectLessonContracts() (+14 more)

### Community 154 - "runF3EnergyThroughFieldSeed"
Cohesion: 0.25
Nodes (8): advanceClock(), advanceDcSteps(), hostMaterialOfSlot(), insulatorHostedCount(), makeTier1Session(), oxideRegionCounts(), runL10MosfetSeed(), runTier1BilateralOhmicSeed()

### Community 155 - "Single-File Build Script"
Cohesion: 0.33
Nodes (5): esbuild, BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions

### Community 162 - "runRcAcJob"
Cohesion: 0.50
Nodes (4): createRcSession(), dftAmplitude(), runRcAcJob(), sampleRange()

## Knowledge Gaps
- **84 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+79 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1094 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **30 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Browser Session Management`, `Grid Field Indexing`, `GPU Diagnostics Staging`, `World Settings and Canvas Diff`, `Lesson Physics Verification`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `sessionController.ts`, `Module Header Auditing`, `WebGPU Stage Pipeline`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `UI Painter & Brushes`, `Mutation Runner`, `probes.ts`, `measure.test.ts`, `Graph Docs & WGSL Index`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `GPU Physics Test Scenes`, `GPU Conservation Evaluators`, `Singlefile HTML Build`, `Scene`, `Workspace State Serialization`, `DOM Event & Element Helpers`, `LayerVisibility`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `scene.ts`, `tier1-bonds.test.ts`, `initApp`, `WebGPU Benchmarks and Device`, `Graph Daemon Configuration`, `WGSL Shader Checker`, `Module Contracts And RNG`, `Elephant Pack Generator`, `Render Layers & Contracts`, `camera.ts`?**
  _High betweenness centrality (0.149) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _84 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Implementation Ladder Tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.08571428571428572 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts And RNG` to `Nuclei`, `WGSL Index Exporter`, `Grid Field Indexing`, `GPU Diagnostics Staging`, `World Settings and Canvas Diff`, `Canvas Stroke Undo Redo`, `Camera Viewport Navigation`, `Module Header Auditing`, `bandProfile.ts`, `UI Painter & Brushes`, `Known Inconsistencies & Post-Reset Backlog`, `CanvasRenderer`, `probes.ts`, `Graph Docs & WGSL Index`, `GPU Conservation Evaluators`, `Undo Redo Paint History`, `Scene`, `Module `scripts/ladder.ts``, `Maxwell And Phi Pipelines`, `Workspace State Serialization`, `DOM Event & Element Helpers`, `LayerVisibility`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `scene.ts`, `Callout And Teacher Overlay`, `initApp`, `WebGPU Benchmarks and Device`, `Graph Daemon Configuration`, `WGSL Shader Checker`, `GPU Compute Pipeline Encoder`, `SetupGrid`, `Architecture Decisions and Roadmap`, `Elephant Pack Drift`, `evaluateProbe`?**
  _High betweenness centrality (0.116) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._