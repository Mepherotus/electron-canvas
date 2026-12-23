# Graph Report - Electron Canvas  (2026-12-23)

## Corpus Check
- 240 files · ~497,472 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 3096 nodes · 8969 edges · 156 communities (123 shown, 33 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 1005 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `44ee34b8`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Ladder Configuration Constants
- Browser Session Management
- sessionController.test.ts
- GPU Diagnostics Staging
- Brush Painting Tools
- Lesson Physics Verification
- renderer.ts
- Chrome Process Locking
- Agent Repo Tools Registry
- Camera Viewport Navigation
- layout.ts
- Ladder CLI And Parsing
- Mutation Runner Config
- Graph Docs Exporter
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- FieldStage
- Canvas Stroke Undo Redo
- Mutation Runner
- WGSL Compilation Checker
- 4. Subsystem Invariants & Core Constraints
- Module Contracts Index (generated)
- GpuState
- Browser Performance Measurement
- Semantic Graph Update Script
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- Module `src/ui/probes.ts`
- Server Process Info
- Ladder Debt Ledger CLI
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- GPU Physics Test Scenes
- Browser Process & Lifecycle
- GPU Conservation Evaluators
- SimulationSession
- Singlefile HTML Build
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- WGSL Index Exporter
- MaterialCode
- LAN Serving Protocol ADR
- initApp
- Experiment Preset Scene Builder
- Curriculum Circuit Geometries
- Fixed-Point Charge Deposition
- Mur ABC Boundary Sponge
- Known Inconsistencies and ADRs
- Scene
- Workspace State Serialization
- WGSL Bond Shader Index
- Simulation Goals and Principles
- Module Header Auditing
- wgsl-tools
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- Browser & CDP Session Types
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
- Materials And RNG Setup
- Lesson Authoring And Settings
- Lesson Contract Collector
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- Field Grid Indexing
- BROWSER_SESSION_FILE
- BondStage
- Module `src/sim/diagnostics.ts`
- Workspace Event Handling
- browser.ts
- Electrode Boundary Drive
- System Architecture Overview
- tier1-bonds.test.ts
- CONFIG
- Particle Buffers & Metrics
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- Canvas Overlay Rendering
- Elephant Pack Generator
- WGSL Index Exporter
- World And Terminal Sync
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- tier1-fermi.test.ts
- Callout And Teacher Overlay
- post-commit
- Ladder Debt Ledger Management
- Architecture Decisions and Docs
- CDP Session Transport
- Single-File Build Tooling
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Lesson Manifest Definitions
- Architecture Decision Records
- Fake DOM Test Helpers
- WGSL Bond Helper Shaders
- Scope Legend and Colors
- Experiment Lessons & UI
- Charge Deposit WGSL Shader
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Diagnostic Staging and Voltmeter
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Mock DOM Authoring Tests
- app.test.ts
- DEFAULT_VIEWPORTS
- Grid Indexing And Buffers
- .create
- DEFAULT_CONTROL_TIMEOUT_MS
- Interactive Didactic Instruments
- GPU Diagnostics and Tests
- Classroom LAN Serving and Offline Sharing
- Ladder Audit And Temp Files
- World Settings Modal Tests
- l04-capacitor-12k.test.ts
- Consequences & Invariants
- WGSL Fields Stage
- AUDIT_LAYOUT_VIEWPORTS
- DEFAULT_AUDIT_PRESETS
- WGSL Bond Stage Shaders

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 157 edges
2. `MaterialCode` - 103 edges
3. `vitest` - 100 edges
4. `initApp()` - 94 edges
5. `createScene()` - 83 edges
6. `WebGPUEngine` - 82 edges
7. `paintRect()` - 81 edges
8. `SimulationController` - 78 edges
9. `Module Contracts Index (generated)` - 65 edges
10. `BrowserApp` - 62 edges

## Surprising Connections (you probably didn't know these)
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts
- `Module `src/ui/format.ts`` --references--> `formatAcFrequencyLabel()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/format.ts
- `Module `scripts/export-lessons.ts`` --references--> `exportAllLessonsToDirectory()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/lessonExport.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **Curriculum Block B and RC Filter Geometries** — docs_curriculum_geometries_f10_rc_lowpass_lp_zsym_l16_d8w12, docs_curriculum_geometries_f11_rc_highpass_hp_w2_l12_d14h10, docs_curriculum_geometries_f7_silicon_temperature, docs_curriculum_geometries_f7b_extrinsic_doping, docs_curriculum_geometries_f8_pn_diode [EXTRACTED 1.00]
- **First-Principles 4-Phase Refactoring Pillars** — docs_first_principles_roadmap_langevin_thermostat, docs_first_principles_roadmap_contact_core_continuity, docs_first_principles_roadmap_gaussian_ammeter_band, docs_first_principles_roadmap_material_table_model, docs_first_principles_roadmap_canonical_lesson_world [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]
- **Dawn Multi-Fork and RTX Verification Architecture** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_packed_readback, docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_chrome_backend, docs_architecture_verification_harness [INFERRED 0.95]

## Communities (156 total, 33 thin omitted)

### Community 0 - "Ladder Configuration Constants"
Cohesion: 0.06
Nodes (61): Module `scripts/elephant-pack.ts`, ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), applyCustomStatus(), applyDoneStatus() (+53 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (19): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+11 more)

### Community 2 - "sessionController.test.ts"
Cohesion: 0.17
Nodes (7): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), ADR-0012, FakeDiagnosticsResult, FakeGpuEngine, FakeGpuEngineOptions

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (59): Module `src/webgpu/layout.ts`, BondTopology, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+51 more)

### Community 4 - "Brush Painting Tools"
Cohesion: 0.21
Nodes (22): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+14 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.03
Nodes (112): BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, configureL04Drive(), countActiveInsulatorSlots(), createRcSession(), DEFAULT_PRESET_WARM_STEPS, dftAmplitude() (+104 more)

### Community 6 - "renderer.ts"
Cohesion: 0.18
Nodes (21): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, BrushTool, TooltipExplanation, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription (+13 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (37): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+29 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (12): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+4 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (54): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+46 more)

### Community 11 - "Ladder CLI And Parsing"
Cohesion: 0.10
Nodes (36): Module `scripts/ladder.ts`, buildBootstrapPromptSection(), ALLOWED_EFFORTS, checkHandoff(), DebtMutationResult, DebtRow, DebtRowInput, exportPhaseSlice() (+28 more)

### Community 12 - "Mutation Runner Config"
Cohesion: 0.10
Nodes (29): activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), excerptAround(), firstMatch(), GPU_LOCK_TIMEOUT_S, HOME_DIR_POSIX (+21 more)

### Community 13 - "Graph Docs Exporter"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.14
Nodes (31): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), SimulationController, runRcPlumbingSmoke(), runSmoke(), makeController(), runFrames() (+23 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (19): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+11 more)

### Community 16 - "FieldStage"
Cohesion: 0.11
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/push.ts`, FieldStage, PushStage

### Community 17 - "Canvas Stroke Undo Redo"
Cohesion: 0.12
Nodes (25): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+17 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.14
Nodes (22): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+14 more)

### Community 19 - "WGSL Compilation Checker"
Cohesion: 0.17
Nodes (16): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl() (+8 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (54): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+46 more)

### Community 21 - "Module Contracts Index (generated)"
Cohesion: 0.18
Nodes (17): Module `bench/browser.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/sim/materials.ts`, Module `src/ui/format.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/rngRef.ts` (+9 more)

### Community 22 - "GpuState"
Cohesion: 0.06
Nodes (17): Module `src/webgpu/engine.ts`, Module `src/webgpu/renderer.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/thermostat.ts`, Module `src/webgpu/state.ts`, SimState, GpuWarmupHookContext, SimulationControllerOptions (+9 more)

### Community 23 - "Browser Performance Measurement"
Cohesion: 0.19
Nodes (26): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions (+18 more)

### Community 24 - "Semantic Graph Update Script"
Cohesion: 0.05
Nodes (68): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+60 more)

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Particle Canvas Rendering"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 28 - "Module `src/ui/probes.ts`"
Cohesion: 0.18
Nodes (18): acquireGpuLock(), cleanupLockAndBackup(), finishAndExit(), gitHead(), isAlive(), killGroup(), main(), readJson() (+10 more)

### Community 29 - "Server Process Info"
Cohesion: 0.14
Nodes (16): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+8 more)

### Community 30 - "Ladder Debt Ledger CLI"
Cohesion: 0.13
Nodes (10): createVitestConfigResolver(), isPositiveFinite(), parseArgs(), resolveControlTimeoutMs(), resolveMutantTimeoutMs(), usage(), FIXTURE, MUTANTS (+2 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.15
Nodes (30): buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+22 more)

### Community 33 - "GPU Physics Test Scenes"
Cohesion: 0.10
Nodes (34): CrossingCounter, createScene(), paintRect(), buildF1LoopScene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene(), buildF7bScene() (+26 more)

### Community 35 - "GPU Conservation Evaluators"
Cohesion: 0.12
Nodes (39): Module `src/webgpu/evaluators.ts`, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), evaluatorContext, fermiEnergy(), fermiSiteDeficitTs() (+31 more)

### Community 36 - "SimulationSession"
Cohesion: 0.06
Nodes (6): Module `src/ui/history.ts`, Module `src/ui/sessionController.ts`, Scene, SceneHistoryStack, resizeSceneNonDestructive(), SimulationSession

### Community 37 - "Singlefile HTML Build"
Cohesion: 0.27
Nodes (14): esbuild, assertSelfContainedHtml(), buildSingleFile(), DEFAULT_SHARE_OUT_DIR, escapeInlineScript(), inlineAppBundle(), parseBuildSingleArgs(), REPO_ROOT (+6 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.10
Nodes (22): name, runs-on, steps, timeout-minutes, name, runs-on, steps, timeout-minutes (+14 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.08
Nodes (25): Lesson `f10-rc-lowpass` — 11. RC Low-Pass Filter, Lesson `f11-rc-highpass` — 12. RC High-Pass Filter & Edge Detector, Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick (+17 more)

### Community 41 - "WGSL Index Exporter"
Cohesion: 0.20
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

### Community 42 - "MaterialCode"
Cohesion: 0.10
Nodes (19): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+11 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "initApp"
Cohesion: 0.06
Nodes (14): advanceClock(), initApp(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues(), resizeCanvas() (+6 more)

### Community 45 - "Experiment Preset Scene Builder"
Cohesion: 0.11
Nodes (27): Material, ElectrodeConfig, hasInsulatedGate(), syncWorldParams(), computeMinStableTemperature(), DEFAULT_FERMI_PRESSURE, resolveWorldSettings(), ExperimentPreset (+19 more)

### Community 47 - "Fixed-Point Charge Deposition"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "Known Inconsistencies and ADRs"
Cohesion: 0.08
Nodes (30): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Dunkel-Hanggi Optical-Phonon Thermostat Bath, SIM_FLAG_HAS_AC_ELECTRODE AC Voltmeter Option A1, Known Inconsistencies & Post-Reset Backlog (+22 more)

### Community 50 - "Scene"
Cohesion: 0.17
Nodes (21): Module `src/sim/psu.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode, discoverElectrodes() (+13 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (38): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, DEFAULT_MATERIALS, MaterialPatch, MATERIALS, resolveLoadedSession(), resolveStartupSession() (+30 more)

### Community 52 - "WGSL Bond Shader Index"
Cohesion: 0.14
Nodes (13): Bindings of `WGSL_GROUP0`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_FIELD_SAMPLE` — `src/webgpu/wgsl/common.ts:199` (+5 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.07
Nodes (29): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+21 more)

### Community 54 - "Module Header Auditing"
Cohesion: 0.33
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 55 - "wgsl-tools"
Cohesion: 0.19
Nodes (8): DEFAULT_RTX_WORKERS, DEFAULT_WORKER_POLL_MS, MAX_RTX_WORKERS, ContractJob, ContractJobResult, planPresetSteps(), buildFakeContractJobResult(), TabSimState

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event & Element Helpers"
Cohesion: 0.08
Nodes (17): Module `src/ui/tooltips.ts`, hasClosest(), HOVER_TOOLTIP_DELAY_MS, HoverTooltipController, initHoverTooltips(), destroy(), hideTooltip(), onDismiss() (+9 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.20
Nodes (23): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+15 more)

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
Cohesion: 0.11
Nodes (18): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Canonical Lesson World Baseline, Contact-to-Wire Core Interaction Continuity (+10 more)

### Community 64 - "Browser & CDP Session Types"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.16
Nodes (17): Module `src/webgpu/compile.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0 (+9 more)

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
Cohesion: 0.12
Nodes (38): Module `src/ui/experiments.ts`, buildF10RcLowPassScene(), buildF11RcHighPassScene(), buildF1Scene(), buildF9MosfetScene(), buildRcAcOverrides(), buildRcDcOverrides(), CellPatch (+30 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "Materials And RNG Setup"
Cohesion: 0.15
Nodes (30): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/rng.ts`, Module `src/sim/scene.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon() (+22 more)

### Community 79 - "Lesson Authoring And Settings"
Cohesion: 0.08
Nodes (33): Module `src/sim/world.ts`, Module `src/ui/modals.ts`, checkStability(), StabilityReport, CanvasDiffState, markAppReady(), mountApp, PredictionCardElement (+25 more)

### Community 80 - "Lesson Contract Collector"
Cohesion: 0.21
Nodes (13): getAdapterInfo(), getAdapterString(), mean(), resolveMeasureContext(), runAppMeasurement(), assertObjectIsEqual(), collectLessonContracts(), countMultiplesOf40In() (+5 more)

### Community 82 - "Vector Field Rendering"
Cohesion: 0.20
Nodes (9): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:442`, WGSL_RENDER_PARTICLES (+1 more)

### Community 83 - "Field Grid Indexing"
Cohesion: 0.31
Nodes (11): parseCoords(), parseMaterial(), parseMaterialName(), parseMeasureArgs(), parseNumber(), parseNumberList(), parsePaint(), parseSeeds() (+3 more)

### Community 86 - "Module `src/sim/diagnostics.ts`"
Cohesion: 0.22
Nodes (8): isUnder(), quarantineErrors(), validateSpec(), Classification, ControlTimeoutOptions, MutantStatus, ParsedRunnerArgs, VitestRunResult

### Community 87 - "Workspace Event Handling"
Cohesion: 0.12
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 88 - "browser.ts"
Cohesion: 0.11
Nodes (26): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+18 more)

### Community 89 - "Electrode Boundary Drive"
Cohesion: 0.20
Nodes (15): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, ArbiterMode, attachWorkspaceEvents(), cancelActiveStroke() (+7 more)

### Community 90 - "System Architecture Overview"
Cohesion: 0.07
Nodes (29): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Packed Single-Buffer Readback and Multi-Fork Dawn, Rejected Alternatives (Do Not Repeat), Pad-Buffered Continuous Thevenin Boundary Closure (+21 more)

### Community 91 - "tier1-bonds.test.ts"
Cohesion: 0.20
Nodes (5): anchorOf(), BOND_WORLD, boundAt(), F8DriftMetrics, ADR-0021

### Community 93 - "Particle Buffers & Metrics"
Cohesion: 0.28
Nodes (3): Module `src/sim/particles.ts`, Electrons, Nuclei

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

### Community 98 - "Canvas Overlay Rendering"
Cohesion: 0.13
Nodes (27): Module `src/ui/overlay.ts`, frame(), getProbeRing(), snapshotCurrentScopeForGhost(), syncScopeLegend(), clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache() (+19 more)

### Community 99 - "Elephant Pack Generator"
Cohesion: 0.11
Nodes (24): AUDIT_CALLOUT_PRESETS, AUDIT_LAYOUT_VIEWPORTS, clearOriginStorageOnAboutBlank(), DEFAULT_AUDIT_PRESETS, DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), evaluateAuditExpression() (+16 more)

### Community 100 - "WGSL Index Exporter"
Cohesion: 0.40
Nodes (5): Building & Testing, Installation & Setup, Prerequisites, Quickstart, Running the Application

### Community 101 - "World And Terminal Sync"
Cohesion: 0.14
Nodes (18): Decision, Module `src/sim/poisson.ts`, Module `src/sim/pump.ts`, Module `src/sim/simState.ts`, depositCharge(), gaussError(), PoissonResult, relaxDirichletPhi() (+10 more)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 111 - "tier1-fermi.test.ts"
Cohesion: 0.36
Nodes (8): WGSL_PUSH, addPushSnappedOwnWeight(), buildWalkableAreas(), cpuSnappedFreeWeights(), measureGaussian(), roundHalfEven(), ADR-0021, walkableSite()

### Community 112 - "Callout And Teacher Overlay"
Cohesion: 0.14
Nodes (15): Module `src/ui/storyboard.ts`, GridRect, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene() (+7 more)

### Community 115 - "Ladder Debt Ledger Management"
Cohesion: 0.19
Nodes (19): addDebtRow(), checkOpenDebtGate(), closeDebtRow(), escapeDebtPipes(), findDebtSection(), findPhaseOrExit(), gitSrcStatus(), healMutationLock() (+11 more)

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 118 - "CDP Session Transport"
Cohesion: 0.09
Nodes (13): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, LayoutAuditCheck, LayoutAuditResult, OnDemandServerHandle, ParsedCliArgs (+5 more)

### Community 119 - "Single-File Build Tooling"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, Workgroup memory of `WGSL_FIELDS`

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.13
Nodes (14): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0004: 16-Ribbon Sheet Current Battery Transfer, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order (+6 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:19`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:14`

### Community 123 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 126 - "WGSL Bond Helper Shaders"
Cohesion: 0.50
Nodes (4): Constants of `WGSL_BOND_HELPERS`, Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:27`, WGSL_BOND_HELPERS

### Community 128 - "Experiment Lessons & UI"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 129 - "Charge Deposit WGSL Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 130 - "WGSL Deposit Shader"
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

### Community 137 - "Mock DOM Authoring Tests"
Cohesion: 0.40
Nodes (4): BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions

### Community 138 - "app.test.ts"
Cohesion: 0.07
Nodes (28): Module `src/ui/app.ts`, getGateVoltage(), setSource(), setSurroundingsTemperature(), setSwitchOpen(), applyTemperatureSliderInput(), applyGridResize(), syncGpuParams() (+20 more)

### Community 140 - "Grid Indexing And Buffers"
Cohesion: 0.05
Nodes (56): Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/setupGrid.ts`, Module `src/ui/bandProfile.ts`, Module `src/ui/probes.ts`, Module `src/webgpu/wgsl/common.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent() (+48 more)

### Community 141 - ".create"
Cohesion: 0.22
Nodes (15): GpuStage, measureVarianceY(), stepDrained(), meanFarVx(), runF3EnergyThroughFieldSeed(), runTier1BondsF4Seed(), runTier1BondsF7Job(), runTier1BondsV14Job() (+7 more)

### Community 144 - "GPU Diagnostics and Tests"
Cohesion: 0.11
Nodes (32): vitest, buildSimState(), CANONICAL_LESSON_WORLD, FULL_STEP, WebGPUEngine, snapshotTotalCharge(), unpackSimParams(), FIELDS_WGSL (+24 more)

### Community 146 - "Ladder Audit And Temp Files"
Cohesion: 0.13
Nodes (14): ForbiddenImportRule, LADDER_INDEX_REL, LADDER_PHASES_REL, ALL, setup(), childEnv(), makeTmpRepo(), REPO_ROOT (+6 more)

### Community 147 - "World Settings Modal Tests"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 148 - "l04-capacitor-12k.test.ts"
Cohesion: 0.25
Nodes (7): AdapterInfoSummary, parseRtxWorkers(), CollectLessonContractsOptions, L04MatrixSummary, LessonContractsArtifact, SummarizeLessonContractsMeta, L04_MATRIX_OPTIONS

### Community 153 - "WGSL Fields Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:20`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 157 - "WGSL Bond Stage Shaders"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:612`, WGSL_BONDS

## Knowledge Gaps
- **88 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+83 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1124 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `Ladder Configuration Constants`, `GPU Diagnostics Staging`, `Brush Painting Tools`, `renderer.ts`, `Camera Viewport Navigation`, `app.test.ts`, `Ladder CLI And Parsing`, `Grid Indexing And Buffers`, `Graph Docs Exporter`, `FieldStage`, `Canvas Stroke Undo Redo`, `WGSL Compilation Checker`, `GpuState`, `Browser Performance Measurement`, `GPU Conservation Evaluators`, `SimulationSession`, `WGSL Index Exporter`, `Fixed-Point Charge Deposition`, `Scene`, `Workspace State Serialization`, `Module Header Auditing`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `Materials And RNG Setup`, `Lesson Authoring And Settings`, `browser.ts`, `Electrode Boundary Drive`, `Particle Buffers & Metrics`, `Canvas Overlay Rendering`, `World And Terminal Sync`, `Callout And Teacher Overlay`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.155) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _88 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder Configuration Constants` be split into smaller, more focused modules?**
  _Cohesion score 0.0625 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `GPU Diagnostics and Tests` to `Browser Session Management`, `sessionController.test.ts`, `GPU Diagnostics Staging`, `Brush Painting Tools`, `Lesson Physics Verification`, `renderer.ts`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Camera Viewport Navigation`, `app.test.ts`, `Ladder CLI And Parsing`, `Grid Indexing And Buffers`, `Graph Docs Exporter`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Ladder Audit And Temp Files`, `WGSL Compilation Checker`, `l04-capacitor-12k.test.ts`, `Mutation Runner`, `appWorldSettings.test.ts`, `Module Contracts Index (generated)`, `Semantic Graph Update Script`, `Server Process Info`, `Ladder Debt Ledger CLI`, `GPU Physics Test Scenes`, `GPU Conservation Evaluators`, `Singlefile HTML Build`, `MaterialCode`, `Experiment Preset Scene Builder`, `Scene`, `Workspace State Serialization`, `Module Header Auditing`, `wgsl-tools`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `Materials And RNG Setup`, `Lesson Contract Collector`, `browser.ts`, `Electrode Boundary Drive`, `tier1-bonds.test.ts`, `Canvas Overlay Rendering`, `Elephant Pack Generator`, `World And Terminal Sync`, `tier1-fermi.test.ts`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.1028225806451613 - nodes in this community are weakly interconnected._