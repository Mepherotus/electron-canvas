# Graph Report - Electron Canvas  (2026-12-19)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2982 nodes · 8436 edges · 142 communities (113 shown, 29 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 891 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `ec742b0c`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Browser Session Management
- World Params And Stability
- GPU Diagnostics Staging
- measure.ts
- Lesson Physics Verification
- tier1-relations.test.ts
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
- Semantic Graph Update Script
- 4. Subsystem Invariants & Core Constraints
- probes.ts
- main
- measure-core.ts
- storyboard.ts
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- Graph Docs & WGSL Index
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- Fermi Pressure Push Tests
- Browser Process & Lifecycle
- WebGPU Physical Evaluators
- app.ts
- Singlefile HTML Build
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- Graphify Watch Daemon
- LAN Serving Protocol ADR
- Workspace Event Handling
- Particle & Bond Topology
- Module Contracts Index (generated)
- ladder-cli.test.ts
- Mur ABC Boundary Sponge
- GpuState
- GpuState
- Workspace State Serialization
- WGSL Field & Group Shaders
- Simulation Goals and Principles
- ElectronPump
- mutation-runner.test.ts
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- PushStage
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
- RC Circuit Benchmarks
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Electrode Boundary Synchronization
- esbuild
- SimulationSession
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`
- BROWSER_SESSION_FILE
- World Settings Mock Tests
- validateLadder
- Canvas Overlay & Brush
- Lesson Manifest Definitions
- CONFIG
- Elephant Pack Generator
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- GPU Bond Stage
- Interactive Canvas Tool Controls
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Architecture Decisions and Docs
- WGSL Fields Stage
- CDP Session Transport
- .applyLessonStep
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Probe Ring Sampling
- Architecture Decision Records
- WGSL Slot Anchor
- Scope Legend and Colors
- Renderer Field Transfer Tests
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Playback & UI Controls
- Maxwell And Phi Pipelines
- DEFAULT_VIEWPORTS
- Module Header Auditing
- DEFAULT_CONTROL_TIMEOUT_MS
- Thevenin Bridge And Reservoir
- Material Definitions And Codes
- Nuclei
- Dunkel-Hanggi Thermostat Bath
- Consequences & Invariants
- Browser & CDP Session Types
- WGSL Bond Helpers
- Graph Daemon Configuration

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 150 edges
2. `MaterialCode` - 102 edges
3. `vitest` - 99 edges
4. `initApp()` - 87 edges
5. `WebGPUEngine` - 82 edges
6. `paintRect()` - 79 edges
7. `createScene()` - 78 edges
8. `SimulationController` - 72 edges
9. `Module Contracts Index (generated)` - 64 edges
10. `BrowserApp` - 59 edges

## Surprising Connections (you probably didn't know these)
- `Sequential Staging Readbacks` --conceptually_related_to--> `GpuState`  [INFERRED]
  docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md → src/webgpu/state.ts
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Module `src/webgpu/stages/bonds.ts`` --references--> `BondStage`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/webgpu/stages/bonds.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Dawn Instance Lifetime Pinning` --implements--> `getTestDevice()`  [INFERRED]
  docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md → tests/gpu/helpers/device.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **UI/UX Interaction & Coordinate Pipeline** — docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_canvas_hud_safe_frame, docs_ui_ux_spec_screen_to_grid [EXTRACTED 0.95]
- **Headless GPU Lifetime and Session Isolation** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_adr_0012_pin_headless_dawn_instance_lifetime_and_sequence_staging_readbacks, tests_gpu_helpers_device_gettestdevice, scripts_gpu_session_withchromesession [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_curriculum_geometries_rc_drive_spec, docs_adr_0017_ac_voltmeter_line_integral_gauge, docs_known_inconsistencies_debt_15 [INFERRED 0.85]

## Communities (142 total, 29 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.06
Nodes (79): Module `scripts/ladder.ts`, buildBootstrapPromptSection(), addDebtRow(), ALLOWED_STATUSES, applyCustomStatus(), applyDoneStatus(), canonicalizeMetadataModel(), checkForbiddenImports() (+71 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (20): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+12 more)

### Community 2 - "World Params And Stability"
Cohesion: 0.11
Nodes (26): Decision, Module `src/sim/poisson.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, AppMeasureContext, depositCharge(), gaussError(), PoissonResult (+18 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (58): Module `src/webgpu/layout.ts`, BondTopology, voltmeterSampleCount(), COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+50 more)

### Community 4 - "measure.ts"
Cohesion: 0.11
Nodes (33): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions (+25 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.03
Nodes (99): AdapterInfoSummary, getAdapterString(), assertObjectIsEqual(), BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, collectLessonContracts(), CollectLessonContractsOptions (+91 more)

### Community 6 - "tier1-relations.test.ts"
Cohesion: 0.11
Nodes (22): GpuStage, WGSL_PUSH, uniformStripCounter(), vacuumBox(), readTexturePixels(), renderUniformEnergyFlow(), addPushSnappedOwnWeight(), buildWalkableAreas() (+14 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (36): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+28 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.14
Nodes (13): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+5 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.13
Nodes (25): vitest, buildSimState(), FULL_STEP, WebGPUEngine, WGSL_FIELDS, applySnapshot(), WGSL_RENDER_GRID, UNDAMPED_FULL_WORLD (+17 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.10
Nodes (28): activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), excerptAround(), firstMatch(), GPU_LOCK_TIMEOUT_S, HOME_DIR_POSIX (+20 more)

### Community 13 - "Benchmark and Measurement Runners"
Cohesion: 0.12
Nodes (20): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+12 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.09
Nodes (38): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), SimulationController, measureF6MetalTemperature(), measureL03NeckMetrics(), runSmoke() (+30 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.14
Nodes (18): devDependencies, @colbymchenry/codegraph@^1.6.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2, @webgpu/types@^0.1.74 (+10 more)

### Community 16 - "UI Painter & Brushes"
Cohesion: 0.19
Nodes (22): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+14 more)

### Community 17 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.10
Nodes (28): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+20 more)

### Community 19 - "Semantic Graph Update Script"
Cohesion: 0.14
Nodes (30): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+22 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (54): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+46 more)

### Community 21 - "probes.ts"
Cohesion: 0.05
Nodes (49): Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/setupGrid.ts`, Module `src/ui/bandProfile.ts`, Module `src/ui/probes.ts`, Module `src/webgpu/wgsl/common.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent() (+41 more)

### Community 22 - "main"
Cohesion: 0.17
Nodes (20): acquireGpuLock(), cleanupLockAndBackup(), finishAndExit(), gitHead(), isAlive(), main(), readJson(), readManifest() (+12 more)

### Community 23 - "measure-core.ts"
Cohesion: 0.10
Nodes (37): Module `scripts/measure-core.ts`, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt(), formatMeasureReport() (+29 more)

### Community 24 - "storyboard.ts"
Cohesion: 0.17
Nodes (14): Module `src/ui/storyboard.ts`, ScreenRect, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects(), gridRectToScreenRect() (+6 more)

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
Cohesion: 0.15
Nodes (17): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+9 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.09
Nodes (21): pruneGeneratedSemantic(), pruneIgnoredSources(), ForbiddenImportRule, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS (+13 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.14
Nodes (33): Module `scripts/elephant-pack.ts`, buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+25 more)

### Community 33 - "Fermi Pressure Push Tests"
Cohesion: 0.08
Nodes (38): getAdapterString(), runBenchmark(), createF5SpiralScene(), createF7Scene(), Module `bench/scenes.ts`, CrossingCounter, Rect, createScene() (+30 more)

### Community 35 - "WebGPU Physical Evaluators"
Cohesion: 0.08
Nodes (46): Module `src/webgpu/evaluators.ts`, ElectronBoundState, Bound, Free, Inactive, assertSubBox(), continuityResidual(), corePairEnergy() (+38 more)

### Community 36 - "app.ts"
Cohesion: 0.08
Nodes (44): Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, ElectrodeConfig, syncWorldParams(), checkStability(), CanvasDiffState, mountApp, ADR-0017 (+36 more)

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
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "Graphify Watch Daemon"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Workspace Event Handling"
Cohesion: 0.10
Nodes (4): advanceClock(), BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 45 - "Particle & Bond Topology"
Cohesion: 0.19
Nodes (24): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/rng.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon() (+16 more)

### Community 46 - "Module Contracts Index (generated)"
Cohesion: 0.18
Nodes (17): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/rngRef.ts`, Module `src/webgpu/stages/bonds.ts` (+9 more)

### Community 47 - "ladder-cli.test.ts"
Cohesion: 0.21
Nodes (9): ALLOWED_EFFORTS, DebtRow, CONTRACT_FILES, dagFixture(), DagPhase, DEBT_HEADER_LINES, firstStatusToken(), fixture() (+1 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.11
Nodes (19): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+11 more)

### Community 50 - "GpuState"
Cohesion: 0.10
Nodes (8): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, StageName, PadReservoirStage, GpuBuffers, GpuState, evalGpuProbes(), evalGpuProbes()

### Community 51 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (38): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, DEFAULT_MATERIALS, resolveLoadedSession(), resolveStartupSession(), getExperimentById(), STAGE1_EXPERIMENTS (+30 more)

### Community 52 - "WGSL Field & Group Shaders"
Cohesion: 0.12
Nodes (15): Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+7 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "ElectronPump"
Cohesion: 0.35
Nodes (3): Module `src/sim/pump.ts`, ElectronPump, PumpState

### Community 55 - "mutation-runner.test.ts"
Cohesion: 0.18
Nodes (7): parseArgs(), resolveMutantTimeoutMs(), usage(), FIXTURE, MUTANTS, Report, SCRIPTS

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
Cohesion: 0.20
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

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.14
Nodes (20): Module `src/webgpu/compile.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL (+12 more)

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

### Community 75 - "RC Circuit Benchmarks"
Cohesion: 0.15
Nodes (24): buildSmokeScene(), buildRcScene(), RcAcSummary, RcDcSummary, RcFeasibilitySummary, buildRcHighPassScene(), buildRcLowPassScene(), configureDrive() (+16 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "Electrode Boundary Synchronization"
Cohesion: 0.09
Nodes (27): Module `src/sim/psu.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode, ElectrodeDiscoveryResult (+19 more)

### Community 79 - "esbuild"
Cohesion: 0.29
Nodes (6): esbuild@^0.28.2, esbuild, BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions

### Community 80 - "SimulationSession"
Cohesion: 0.05
Nodes (12): Module `src/ui/history.ts`, discoverElectrodes(), syncElectrodesFromSourceVoltage(), Scene, GridRect, SceneHistoryStack, populateAuthoringModal(), getCanvasDivergence() (+4 more)

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:442`

### Community 83 - "`WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, Workgroup memory of `WGSL_FIELDS`

### Community 86 - "World Settings Mock Tests"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 87 - "validateLadder"
Cohesion: 0.28
Nodes (13): appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), checkMatrixDrift(), extractHistoricalBaselineIds(), findUnresolvedTokens(), matrixRowCells() (+5 more)

### Community 90 - "Canvas Overlay & Brush"
Cohesion: 0.15
Nodes (21): Module `src/ui/overlay.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache (+13 more)

### Community 91 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 93 - "Elephant Pack Generator"
Cohesion: 0.13
Nodes (15): DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli(), runVisualCheck() (+7 more)

### Community 94 - "WGSL Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:33`

### Community 95 - "Project Documentation Overview"
Cohesion: 0.05
Nodes (35): Non-Blocking Double-Buffered Diagnostic Staging Ring, ADR-0017 GPU-Native Diagnostic Reductions, Checkpoint `6.0-1`, Curriculum Geometries — RC Filters (`L12` / `L13`), Drive Contract, `f10-rc-lowpass` — `lp-zsym-L16-d8W12`, `f11-rc-highpass` — `hp-W2-L12-d14H10`, Grid and World (+27 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.06
Nodes (11): AcquireChromeLockDeps, ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, LockMeta, PortBusyError, SessionDeps, SessionOptions (+3 more)

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.25
Nodes (6): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Amendment (November 2026) — On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "WGSL Fields Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:20`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 118 - "CDP Session Transport"
Cohesion: 0.10
Nodes (11): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, OnDemandServerHandle, ParsedCliArgs, ReadinessState, Viewport (+3 more)

### Community 119 - ".applyLessonStep"
Cohesion: 0.16
Nodes (4): MaterialPatch, setSurroundingsTemperature(), applyEnergyOffsetCoUpdate(), getStepBaseline()

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.16
Nodes (13): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization (+5 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:19`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:14`

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 126 - "WGSL Slot Anchor"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:612`, WGSL_BONDS

### Community 129 - "Renderer Field Transfer Tests"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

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

### Community 137 - "Playback & UI Controls"
Cohesion: 0.05
Nodes (39): Module `src/ui/app.ts`, Module `src/ui/sessionController.ts`, getGateVoltage(), refreshElectrodes(), setSource(), setSwitchOpen(), initApp(), applyGridResize() (+31 more)

### Community 138 - "Maxwell And Phi Pipelines"
Cohesion: 0.12
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/thermostat.ts`, FieldStage, ThermostatStage

### Community 140 - "Module Header Auditing"
Cohesion: 0.33
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 144 - "Material Definitions And Codes"
Cohesion: 0.13
Nodes (24): Module `src/sim/materials.ts`, Module `src/sim/scene.ts`, vacancySlots(), Material, MaterialCode, Acceptor, Contact, ContactMinus (+16 more)

### Community 146 - "Nuclei"
Cohesion: 0.28
Nodes (3): Module `src/sim/particles.ts`, Electrons, Nuclei

### Community 147 - "Dunkel-Hanggi Thermostat Bath"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:346`

### Community 151 - "Browser & CDP Session Types"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 155 - "WGSL Bond Helpers"
Cohesion: 0.50
Nodes (4): Constants of `WGSL_BOND_HELPERS`, Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:27`, WGSL_BOND_HELPERS

### Community 157 - "Graph Daemon Configuration"
Cohesion: 0.18
Nodes (19): ADR-0014, Module `src/ui/workspaceEvents.ts`, siteMaterial(), wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch() (+11 more)

## Knowledge Gaps
- **84 isolated node(s):** `ADR-0021`, `ADR-0021`, `ADR-0021`, `ADR-0021`, `ADR-0021` (+79 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1097 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **29 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Browser Session Management`, `World Params And Stability`, `GPU Diagnostics Staging`, `measure.ts`, `Lesson Physics Verification`, `tier1-relations.test.ts`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Playback & UI Controls`, `Camera Viewport Navigation`, `Module Header Auditing`, `Benchmark and Measurement Runners`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Material Definitions And Codes`, `UI Painter & Brushes`, `probes.ts`, `measure-core.ts`, `Graph Docs & WGSL Index`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Graph Daemon Configuration`, `Fermi Pressure Push Tests`, `WebGPU Physical Evaluators`, `Singlefile HTML Build`, `Particle & Bond Topology`, `Module Contracts Index (generated)`, `ladder-cli.test.ts`, `Workspace State Serialization`, `mutation-runner.test.ts`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `RC Circuit Benchmarks`, `Electrode Boundary Synchronization`, `SimulationSession`, `World Settings Mock Tests`, `Canvas Overlay & Brush`, `Elephant Pack Generator`?**
  _High betweenness centrality (0.121) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADR-0021`, `ADR-0021`, `ADR-0021` to the rest of the system?**
  _84 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0635350797952424 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `ladder.ts`, `World Params And Stability`, `GPU Diagnostics Staging`, `measure.ts`, `Playback & UI Controls`, `Camera Viewport Navigation`, `Maxwell And Phi Pipelines`, `Module Header Auditing`, `Benchmark and Measurement Runners`, `Material Definitions And Codes`, `UI Painter & Brushes`, `Nuclei`, `Known Inconsistencies & Post-Reset Backlog`, `probes.ts`, `measure-core.ts`, `storyboard.ts`, `Graph Docs & WGSL Index`, `Graph Daemon Configuration`, `Electron Pump & Electrodes`, `Fermi Pressure Push Tests`, `WebGPU Physical Evaluators`, `app.ts`, `Particle & Bond Topology`, `GpuState`, `Workspace State Serialization`, `ElectronPump`, `DOM Event & Element Helpers`, `PushStage`, `WebGPU Shader Compilation Constants`, `Electrode Boundary Synchronization`, `SimulationSession`, `Canvas Overlay & Brush`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.119) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._