# Graph Report - Electron Canvas  (2026-12-21)

## Corpus Check
- 238 files · ~486,537 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 3044 nodes · 8798 edges · 160 communities (129 shown, 31 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 966 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `c1479cc0`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Implementation Ladder Tooling
- Browser Session Management
- simState.ts
- GPU Diagnostics Staging
- overlay.ts
- Lesson Physics Verification
- Canvas Stroke Undo Redo
- Chrome Process Locking
- Agent Repo Tools Registry
- Camera Viewport Navigation
- layout.ts
- ADR-0021 GPU Engine Architecture
- Mutation Runner Config
- tier1-fermi.test.ts
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- Scene
- Known Inconsistencies & Post-Reset Backlog
- Mutation Runner
- Semantic Graph Update Script
- 4. Subsystem Invariants & Core Constraints
- probes.ts
- Scene Builder and Session Controls
- Browser Performance Measurement
- main
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- export-graph-docs.ts
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- MaterialCode
- Browser Process & Lifecycle
- evaluators.ts
- Module `src/ui/sessionController.ts`
- build-singlefile.mjs
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- StoryboardUI
- LAN Serving Protocol ADR
- BrowserApp
- TimeSeriesRing
- app.ts
- lesson-contracts-collect.test.ts
- Mur ABC Boundary Sponge
- graphify-daemon.mjs
- Maxwell And Phi Pipelines
- Workspace State Serialization
- WGSL Shader Index (generated)
- Simulation Goals and Principles
- Ladder CLI Formatting
- appWorldSettings.test.ts
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- DecodedDiagnostics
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
- siteMaterial
- Lesson Contracts Artifact
- SetupGrid
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- sessionController.ts
- BROWSER_SESSION_FILE
- tier1-bonds.test.ts
- WorkspaceEventsController
- Nuclei
- WebGPU Benchmarks and Device
- Graph Daemon Configuration
- Electron Canvas Architecture
- Lesson Manifest Definitions
- CONFIG
- wgsl-check.ts
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- normalPair
- cdp-visual-check.mjs
- Module `src/webgpu/engine.ts`
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- ladder-cli.test.ts
- Architecture Decisions and Docs
- WGSL Fields Stage
- CDP Session Transport
- Single-File Build Tooling
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- sessionController.test.ts
- Architecture Decision Records
- validateLadder
- Module `src/sim/diagnostics.ts`
- Scope Legend and Colors
- initApp
- export-wgsl-index.ts
- ADR-0021: GPU-Only Architecture and CPU Solver Retirement
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Diagnostic Staging and Voltmeter
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- app.test.ts
- audit-headers.ts
- DEFAULT_VIEWPORTS
- siteMaterial
- `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`
- DEFAULT_CONTROL_TIMEOUT_MS
- Thevenin Bridge And Reservoir
- hasActiveAcElectrode
- GpuState
- Module Contracts Index (generated)
- browser-session.d.mts
- BondStage
- Consequences & Invariants
- lessons.test.ts
- 4. Subsystem Invariants & Core Constraints
- Known Inconsistencies & Post-Reset Backlog
- tier1-fields.test.ts
- .pushGpuElectrodeState
- esbuild
- FULL_STEP 9-Stage WebGPU Compute Pipeline
- Quickstart
- `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:27`
- `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:123`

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
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts
- `Module `scripts/export-lessons.ts`` --references--> `exportAllLessonsToDirectory()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/lessonExport.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **UI/UX Interaction & Coordinate Pipeline** — docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_canvas_hud_safe_frame, docs_ui_ux_spec_screen_to_grid [EXTRACTED 0.95]
- **Core WebGPU Physics Spine** — docs_architecture_full_step_pipeline, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_thevenin_boundary_closure, docs_architecture_fermi_degeneracy_pressure, docs_architecture_conservative_valence_bond_hamiltonian [EXTRACTED 1.00]
- **Curriculum Block B and RC Filter Geometries** — docs_curriculum_geometries_f10_rc_lowpass_lp_zsym_l16_d8w12, docs_curriculum_geometries_f11_rc_highpass_hp_w2_l12_d14h10, docs_curriculum_geometries_f7_silicon_temperature, docs_curriculum_geometries_f7b_extrinsic_doping, docs_curriculum_geometries_f8_pn_diode [EXTRACTED 1.00]
- **Headless GPU Lifetime and Session Isolation** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_adr_0012_pin_headless_dawn_instance_lifetime_and_sequence_staging_readbacks, tests_gpu_helpers_device_gettestdevice, scripts_gpu_session_withchromesession [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]

## Communities (160 total, 31 thin omitted)

### Community 0 - "Implementation Ladder Tooling"
Cohesion: 0.09
Nodes (32): ALLOWED_STATUSES, applyCustomStatus(), applyDoneStatus(), canonicalizeMetadataModel(), checkForbiddenImports(), checkMutationGate(), checkMutationReport(), CONFIG (+24 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (20): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+12 more)

### Community 2 - "simState.ts"
Cohesion: 0.15
Nodes (14): Decision, Module `src/sim/poisson.ts`, depositCharge(), ElectronBoundState, Bound, Free, Inactive, gaussError() (+6 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (46): COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, MATERIAL_TABLE_SIZE, MAX_PROBES, NUCLEUS_STRIDE (+38 more)

### Community 4 - "overlay.ts"
Cohesion: 0.14
Nodes (21): Module `src/ui/overlay.ts`, Scene, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+13 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.02
Nodes (106): BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, DEFAULT_PRESET_WARM_STEPS, dftAmplitude(), EDGE_DENSITY_PRESET_IDS, EDGE_SNAPSHOT_STEP_WEIGHT, EdgeDensityContractSummary (+98 more)

### Community 6 - "Canvas Stroke Undo Redo"
Cohesion: 0.10
Nodes (37): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+29 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (36): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+28 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (15): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+7 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.12
Nodes (23): vitest, CANONICAL_LESSON_WORLD, FULL_STEP, WebGPUEngine, applySnapshot(), WGSL_RENDER_GRID, anchorOf(), farBound() (+15 more)

### Community 12 - "Mutation Runner Config"
Cohesion: 0.08
Nodes (53): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), createVitestConfigResolver(), excerptAround() (+45 more)

### Community 13 - "tier1-fermi.test.ts"
Cohesion: 0.26
Nodes (9): GpuStage, vacuumBox(), addPushSnappedOwnWeight(), buildWalkableAreas(), cpuSnappedFreeWeights(), measureGaussian(), roundHalfEven(), ADR-0021 (+1 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.16
Nodes (39): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), SimulationController, runRcPlumbingSmoke(), runSmoke(), makeController() (+31 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.14
Nodes (17): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74 (+9 more)

### Community 16 - "Scene"
Cohesion: 0.20
Nodes (23): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+15 more)

### Community 17 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.12
Nodes (11): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision (+3 more)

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
Cohesion: 0.12
Nodes (27): Module `src/ui/probes.ts`, frame(), getProbeRing(), snapshotCurrentScopeForGhost(), syncScopeLegend(), AMMETER_PALETTE, AmmeterProbe, clamp() (+19 more)

### Community 22 - "Scene Builder and Session Controls"
Cohesion: 0.06
Nodes (6): GridRect, ExperimentUIProfile, PredictionQuestion, AuthoringAppLike, populateAuthoringModal(), SimulationSession

### Community 23 - "Browser Performance Measurement"
Cohesion: 0.11
Nodes (33): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions (+25 more)

### Community 24 - "main"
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

### Community 28 - "export-graph-docs.ts"
Cohesion: 0.14
Nodes (21): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+13 more)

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

### Community 33 - "MaterialCode"
Cohesion: 0.08
Nodes (48): Module `src/sim/scene.ts`, CrossingCounter, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+40 more)

### Community 35 - "evaluators.ts"
Cohesion: 0.10
Nodes (52): Module `src/webgpu/evaluators.ts`, buildSimState(), assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), evaluatorContext, fermiEnergy() (+44 more)

### Community 36 - "Module `src/ui/sessionController.ts`"
Cohesion: 0.12
Nodes (5): Module `src/ui/history.ts`, Module `src/ui/sessionController.ts`, SceneHistoryStack, GpuWarmupHookContext, resizeSceneNonDestructive()

### Community 37 - "build-singlefile.mjs"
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

### Community 42 - "StoryboardUI"
Cohesion: 0.19
Nodes (12): Module `src/ui/storyboard.ts`, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects(), gridRectToScreenRect(), isActiveCircuitMaterial() (+4 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "BrowserApp"
Cohesion: 0.09
Nodes (3): MaterialPatch, BrowserApp, persistSession()

### Community 46 - "app.ts"
Cohesion: 0.09
Nodes (32): Module `src/sim/world.ts`, Module `src/ui/modals.ts`, MATERIALS, syncWorldParams(), checkStability(), computeMinStableTemperature(), DEFAULT_FERMI_PRESSURE, resolveWorldSettings() (+24 more)

### Community 47 - "lesson-contracts-collect.test.ts"
Cohesion: 0.13
Nodes (19): AdapterInfoSummary, getAdapterInfo(), getAdapterString(), assertObjectIsEqual(), collectLessonContracts(), CollectLessonContractsOptions, countMultiplesOf40In(), L04MatrixSummary (+11 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "graphify-daemon.mjs"
Cohesion: 0.11
Nodes (30): cmdlineOf(), compileIgnore(), DEBOUNCE_MS, ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE (+22 more)

### Community 50 - "Maxwell And Phi Pipelines"
Cohesion: 0.14
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/thermostat.ts`, FieldStage, ThermostatStage

### Community 51 - "Workspace State Serialization"
Cohesion: 0.13
Nodes (27): Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), base64UrlToUint8Array(), clearStorageState(), computePresetHash(), decodeExperimentHash(), decodeRleBase64Url() (+19 more)

### Community 52 - "WGSL Shader Index (generated)"
Cohesion: 0.12
Nodes (15): Bindings of `WGSL_BONDS`, Constants of `WGSL_RNG`, Entry points of `WGSL_BONDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`) (+7 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "Ladder CLI Formatting"
Cohesion: 0.15
Nodes (17): Module `scripts/ladder.ts`, DebtMutationResult, DebtRow, DebtRowInput, formatBriefEnvelope(), formatHandoff(), formatOneHopSummary(), formatOpenDebtSection() (+9 more)

### Community 55 - "appWorldSettings.test.ts"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event & Element Helpers"
Cohesion: 0.05
Nodes (42): Module `src/ui/layers.ts`, Module `src/ui/tooltips.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS (+34 more)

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

### Community 64 - "DecodedDiagnostics"
Cohesion: 0.11
Nodes (5): advanceClock(), ProbeManager, buildGpuWarmupHooks(), DecodedDiagnostics, runFrames()

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.09
Nodes (23): Module `src/webgpu/compile.ts`, Module `src/webgpu/stages/deposit.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, WGSL_BONDS, DepositStage (+15 more)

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
Nodes (37): Module `src/ui/experiments.ts`, computeMaxFreeDensity(), buildF10RcLowPassScene(), buildF11RcHighPassScene(), buildF1Scene(), buildF9MosfetScene(), buildRcAcOverrides(), buildRcDcOverrides() (+29 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "siteMaterial"
Cohesion: 0.07
Nodes (61): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/rng.ts`, Module `src/sim/simState.ts`, addProperVel2D(), buildBondTopology() (+53 more)

### Community 79 - "Lesson Contracts Artifact"
Cohesion: 0.20
Nodes (10): AI Agents & Contributing Guidelines, Architecture Summary, Electron Canvas, Emergent Solid-State Physics, Interactive Didactic Instruments, Key Features, License, Pre-Configured Experiments (+2 more)

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:442`

### Community 83 - "sessionController.ts"
Cohesion: 0.11
Nodes (24): Module `src/sim/materials.ts`, Module `src/ui/lessonExport.ts`, Material, updateMaterialSpec(), ElectrodeConfig, ScreenRect, ExperimentPreset, LessonStep (+16 more)

### Community 85 - "tier1-bonds.test.ts"
Cohesion: 0.20
Nodes (5): anchorOf(), BOND_WORLD, boundAt(), F8DriftMetrics, ADR-0021

### Community 87 - "Nuclei"
Cohesion: 0.21
Nodes (6): Module `src/sim/particles.ts`, BondTopology, Electrons, Nuclei, SimState, SimulationControllerOptions

### Community 88 - "WebGPU Benchmarks and Device"
Cohesion: 0.11
Nodes (25): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+17 more)

### Community 89 - "Graph Daemon Configuration"
Cohesion: 0.18
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode (+9 more)

### Community 90 - "Electron Canvas Architecture"
Cohesion: 0.20
Nodes (10): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 5.1 Curated Curriculum Presets (`src/ui/experiments.ts`), 5.2 Teacher Lesson Authoring UI (`#dialog-author-lesson`), 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), 5. Curated Curriculum Presets & Teacher Lesson Authoring, Electron Canvas Architecture (+2 more)

### Community 91 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 93 - "wgsl-check.ts"
Cohesion: 0.15
Nodes (17): Module `scripts/wgsl-check.ts`, webgpu@^0.6.2, webgpu, WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets() (+9 more)

### Community 94 - "WGSL Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:33`

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (13): Checkpoint `6.0-1`, Curriculum Geometries — RC Filters (`L12` / `L13`), Drive Contract, `f10-rc-lowpass` — `lp-zsym-L16-d8W12`, `f11-rc-highpass` — `hp-W2-L12-d14H10`, f7-silicon-temperature (L06, 70x40), f7b-extrinsic-doping (L07, 70x40), f8-pn-diode (L08, 70x40) (+5 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.06
Nodes (11): AcquireChromeLockDeps, ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, LockMeta, PortBusyError, SessionDeps, SessionOptions (+3 more)

### Community 98 - "normalPair"
Cohesion: 0.64
Nodes (6): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Functions of `WGSL_RNG`, normalPair(), pcg4d(), uniform01()

### Community 99 - "cdp-visual-check.mjs"
Cohesion: 0.14
Nodes (15): DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli(), runVisualCheck() (+7 more)

### Community 100 - "Module `src/webgpu/engine.ts`"
Cohesion: 0.13
Nodes (9): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, StageName, GpuProbeDef, packCounterLines(), packProbeDefs(), GpuBuffers, evalGpuProbes() (+1 more)

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.25
Nodes (6): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Amendment (November 2026) — On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "ladder-cli.test.ts"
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
Cohesion: 0.17
Nodes (12): ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization, CANONICAL_LESSON_WORLD (+4 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:19`, Workgroup memory of `WGSL_PUMP`

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:14`

### Community 123 - "sessionController.test.ts"
Cohesion: 0.18
Nodes (6): CLOSED_CIRCUIT_PRESETS, FrameMetrics, ADR-0012, FakeDiagnosticsResult, FakeGpuEngine, FakeGpuEngineOptions

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "validateLadder"
Cohesion: 0.21
Nodes (17): Module `scripts/elephant-pack.ts`, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), checkMatrixDrift(), dedentBlock(), extractHistoricalBaselineIds() (+9 more)

### Community 126 - "Module `src/sim/diagnostics.ts`"
Cohesion: 0.36
Nodes (9): Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), Rect, regionTemperature(), sampleJx(), sampleJy(), voltageBetween() (+1 more)

### Community 128 - "initApp"
Cohesion: 0.08
Nodes (9): initApp(), fitCameraToSafeRect(), rebuildEngines(), refreshProbeValues(), resizeCanvas(), showToast(), syncGpuProbes(), updateCanvasCursor() (+1 more)

### Community 129 - "export-wgsl-index.ts"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 130 - "ADR-0021: GPU-Only Architecture and CPU Solver Retirement"
Cohesion: 0.20
Nodes (8): Per-Electrode electrodeState Target Synchronization, ADR-0019 Isotropic Grid Operators & Neutral Init, 4-Color 9-Point Mehrstellen Relaxation, ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged)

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

### Community 137 - "app.test.ts"
Cohesion: 0.10
Nodes (23): Module `src/ui/app.ts`, setSource(), setSurroundingsTemperature(), setSwitchOpen(), applyTemperatureSliderInput(), formatAcFrequencyLabel(), applyGridResize(), pushGpuElectrodeState() (+15 more)

### Community 138 - "audit-headers.ts"
Cohesion: 0.27
Nodes (10): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+2 more)

### Community 140 - "siteMaterial"
Cohesion: 0.21
Nodes (16): Module `src/ui/bandProfile.ts`, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState() (+8 more)

### Community 141 - "`WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 144 - "hasActiveAcElectrode"
Cohesion: 0.29
Nodes (8): Module `src/webgpu/layout.ts`, hasActiveAcElectrode(), packElectrons(), packNuclei(), packSimFlags(), packSimParams(), packStepState(), unpackDiagnostics()

### Community 145 - "GpuState"
Cohesion: 0.13
Nodes (6): Module `src/webgpu/stages/pump.ts`, fieldLayout, packSpots(), SimParamsValues, PadReservoirStage, GpuState

### Community 146 - "Module Contracts Index (generated)"
Cohesion: 0.20
Nodes (10): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/sim/deposit.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/stages/bonds.ts` (+2 more)

### Community 147 - "browser-session.d.mts"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 150 - "lessons.test.ts"
Cohesion: 0.11
Nodes (15): result, DEFAULT_MATERIALS, getGateVoltage(), hasInsulatedGate(), getExperimentById(), STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory() (+7 more)

### Community 151 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.25
Nodes (8): 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope, 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, 4. Subsystem Invariants & Core Constraints

### Community 152 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.29
Nodes (7): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, Structured Tech-Debt, Discrete-PIC & Harness Ledger

### Community 153 - "tier1-fields.test.ts"
Cohesion: 0.33
Nodes (4): maxAbsDiff(), LoopResult, stepDrained(), ADR-0021

### Community 155 - "esbuild"
Cohesion: 0.33
Nodes (5): esbuild, BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions

### Community 156 - "FULL_STEP 9-Stage WebGPU Compute Pipeline"
Cohesion: 0.40
Nodes (4): Pad-Buffered Continuous Thevenin Boundary Closure, Conservative Valence-Bond Hamiltonian, 2DEG Fermi Degeneracy Pressure Force, FULL_STEP 9-Stage WebGPU Compute Pipeline

### Community 157 - "Quickstart"
Cohesion: 0.40
Nodes (5): Building & Testing, Installation & Setup, Prerequisites, Quickstart, Running the Application

### Community 158 - "`WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:27`"
Cohesion: 0.50
Nodes (4): Constants of `WGSL_BOND_HELPERS`, Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:27`, WGSL_BOND_HELPERS

### Community 159 - "`WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:123`"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:123`

## Knowledge Gaps
- **84 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+79 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1092 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **31 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Browser Session Management`, `simState.ts`, `GPU Diagnostics Staging`, `overlay.ts`, `Lesson Physics Verification`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `app.test.ts`, `audit-headers.ts`, `Camera Viewport Navigation`, `siteMaterial`, `tier1-fermi.test.ts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Scene`, `Mutation Runner`, `probes.ts`, `lessons.test.ts`, `Browser Performance Measurement`, `tier1-fields.test.ts`, `export-graph-docs.ts`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `MaterialCode`, `evaluators.ts`, `build-singlefile.mjs`, `app.ts`, `lesson-contracts-collect.test.ts`, `Workspace State Serialization`, `appWorldSettings.test.ts`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `tier1-bonds.test.ts`, `WebGPU Benchmarks and Device`, `Graph Daemon Configuration`, `wgsl-check.ts`, `normalPair`, `cdp-visual-check.mjs`, `ladder-cli.test.ts`, `sessionController.test.ts`?**
  _High betweenness centrality (0.145) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _84 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Implementation Ladder Tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.08571428571428572 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `export-wgsl-index.ts`, `simState.ts`, `overlay.ts`, `Canvas Stroke Undo Redo`, `app.test.ts`, `audit-headers.ts`, `Camera Viewport Navigation`, `siteMaterial`, `Scene`, `hasActiveAcElectrode`, `GpuState`, `Known Inconsistencies & Post-Reset Backlog`, `probes.ts`, `Browser Performance Measurement`, `export-graph-docs.ts`, `MaterialCode`, `evaluators.ts`, `Module `src/ui/sessionController.ts``, `StoryboardUI`, `app.ts`, `Maxwell And Phi Pipelines`, `Workspace State Serialization`, `Ladder CLI Formatting`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `siteMaterial`, `SetupGrid`, `sessionController.ts`, `Nuclei`, `WebGPU Benchmarks and Device`, `Graph Daemon Configuration`, `wgsl-check.ts`, `normalPair`, `Module `src/webgpu/engine.ts``, `Architecture Decisions and Roadmap`, `validateLadder`, `Module `src/sim/diagnostics.ts``?**
  _High betweenness centrality (0.107) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._