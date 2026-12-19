# Graph Report - Electron Canvas  (2026-12-19)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2989 nodes · 8444 edges · 165 communities (132 shown, 33 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 893 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `ddcf1b11`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Implementation Ladder Tooling
- Browser Session Management
- World Params And Stability
- GPU Diagnostics Staging
- measure.ts
- Lesson Physics Verification
- Canvas Stroke Undo Redo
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
- graph-semantic.mjs
- 4. Subsystem Invariants & Core Constraints
- Probe Ring Buffers
- Scene Serialization And UI
- measure-core.ts
- bandProfile.ts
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
- renderer.ts
- LAN Serving Protocol ADR
- Workspace Event Handling
- Particle & Bond Topology
- browser.ts
- Module `scripts/ladder.ts`
- Mur ABC Boundary Sponge
- GpuState
- GPU Compute Stage Encoding
- Workspace State Serialization
- WGSL Field & Group Shaders
- Simulation Goals and Principles
- Debt Ledger & Handoffs
- Experiments And Lesson Export
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- overlay.ts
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
- Scene
- Lesson Contracts Artifact
- Session & Lesson Telemetry
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- sessionController.test.ts
- BROWSER_SESSION_FILE
- Band Profile Analysis
- World Settings Mock Tests
- sessionController.ts
- ref_node_path
- tier1-bonds.test.ts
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
- Session Controller Stepping
- Dawn Headless Instance Management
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
- Probe Ring Sampling
- Architecture Decision Records
- Ladder Mutation Gate Checks
- WGSL Slot Anchor
- Scope Legend and Colors
- WebGPU Device Initialization
- Renderer Field Transfer Tests
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Lesson Classification for Tier 2 Contracts
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Playback & UI Controls
- Maxwell And Phi Pipelines
- DEFAULT_VIEWPORTS
- Module Header Auditing
- Module Contracts Index (generated)
- DEFAULT_CONTROL_TIMEOUT_MS
- Thevenin Bridge And Reservoir
- Material Definitions And Codes
- World Settings Modal Tests
- Nuclei
- lesson-contracts-collect.test.ts
- claude-statusline-quota.mjs
- Consequences & Invariants
- WorkspaceEventsController
- Browser & CDP Session Types
- advanceClock
- BondStage
- .buildEngine
- WGSL Bond Helpers
- app.test.ts
- Graph Daemon Configuration
- diagnostics.ts
- materials.ts
- frame
- build-singlefile.d.mts
- `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:346`
- Env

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
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_curriculum_geometries_rc_drive_spec, docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]
- **GPU-Only First-Principles Physics Pipeline** — docs_architecture_full_step_pipeline, docs_architecture_esirkepov_deposition, docs_architecture_conservative_valence_bond, docs_architecture_fermi_degeneracy_pressure, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_thevenin_boundary_closure [INFERRED 0.85]

## Communities (165 total, 33 thin omitted)

### Community 0 - "Implementation Ladder Tooling"
Cohesion: 0.07
Nodes (45): ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), applyCustomStatus(), applyDoneStatus(), canonicalizeMetadataModel() (+37 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (20): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+12 more)

### Community 2 - "World Params And Stability"
Cohesion: 0.12
Nodes (26): Decision, Module `src/sim/poisson.ts`, Module `src/sim/simState.ts`, depositCharge(), ElectronBoundState, Bound, Free, Inactive (+18 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (58): Module `src/webgpu/layout.ts`, BondTopology, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, GpuProbeDef (+50 more)

### Community 4 - "measure.ts"
Cohesion: 0.11
Nodes (33): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions (+25 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.03
Nodes (92): BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, configureL04Drive(), DEFAULT_PRESET_WARM_STEPS, dftAmplitude(), EDGE_DENSITY_PRESET_IDS, EDGE_SNAPSHOT_STEP_WEIGHT (+84 more)

### Community 6 - "Canvas Stroke Undo Redo"
Cohesion: 0.09
Nodes (3): Module `src/ui/history.ts`, SceneHistoryStack, flipBatteryPolarity()

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (36): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+28 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.07
Nodes (3): gate(), goldfishMatch(), pools()

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.08
Nodes (28): Module `src/ui/camera.ts`, Module `src/ui/storyboard.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect() (+20 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.10
Nodes (30): vitest, buildSimState(), FULL_STEP, WebGPUEngine, snapshotTotalCharge(), WGSL_FIELDS, applySnapshot(), WGSL_RENDER_GRID (+22 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.10
Nodes (26): activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), excerptAround(), firstMatch(), GPU_LOCK_TIMEOUT_S, HOME_DIR_POSIX (+18 more)

### Community 13 - "Benchmark and Measurement Runners"
Cohesion: 0.17
Nodes (16): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl() (+8 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.16
Nodes (28): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), SimulationController, measureF6MetalTemperature(), measureL03NeckMetrics(), runSmoke(), makeController() (+20 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (19): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+11 more)

### Community 16 - "UI Painter & Brushes"
Cohesion: 0.19
Nodes (23): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+15 more)

### Community 17 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.14
Nodes (22): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+14 more)

### Community 19 - "graph-semantic.mjs"
Cohesion: 0.06
Nodes (65): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+57 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (54): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+46 more)

### Community 21 - "Probe Ring Buffers"
Cohesion: 0.09
Nodes (30): Module `src/ui/probes.ts`, voltageBetween(), clearElectrodeCache(), AMMETER_PALETTE, AmmeterProbe, clamp(), computeAveragedSeries(), computeLatestAveragedValue() (+22 more)

### Community 22 - "Scene Serialization And UI"
Cohesion: 0.18
Nodes (18): acquireGpuLock(), cleanupLockAndBackup(), finishAndExit(), gitHead(), isAlive(), killGroup(), main(), readJson() (+10 more)

### Community 23 - "measure-core.ts"
Cohesion: 0.10
Nodes (37): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+29 more)

### Community 24 - "bandProfile.ts"
Cohesion: 0.11
Nodes (20): Module `src/sim/deposit.ts`, Module `src/sim/setupGrid.ts`, Module `src/ui/bandProfile.ts`, Module `src/webgpu/wgsl/common.ts`, effectiveOffset(), SetupGrid, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT (+12 more)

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
Cohesion: 0.12
Nodes (15): ForbiddenImportRule, ALL, setup(), childEnv(), makeTmpRepo(), REPO_ROOT, STRIPPED_ENV, TmpRepo (+7 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.12
Nodes (35): buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+27 more)

### Community 33 - "Fermi Pressure Push Tests"
Cohesion: 0.14
Nodes (29): Module `src/sim/scene.ts`, createScene(), materialAt(), paintRect(), buildF1LoopScene(), buildF1Scene(), buildF2Scene(), buildF4Scene() (+21 more)

### Community 35 - "WebGPU Physical Evaluators"
Cohesion: 0.07
Nodes (49): Module `src/webgpu/evaluators.ts`, CrossingCounter, GpuStage, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), fermiEnergy() (+41 more)

### Community 36 - "app.ts"
Cohesion: 0.11
Nodes (28): Module `src/sim/world.ts`, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, checkStability(), StabilityReport, CanvasDiffState, mountApp, ADR-0017 (+20 more)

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
Cohesion: 0.18
Nodes (13): Contact-to-Wire Core Interaction Continuity, First-Principles Refactoring Roadmap, Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, Unified Parameterized Material Model, Modified-Canvas Indicator & Snapshot Versioning, Canvas HUD Safe-Frame Contract, Phase 5 UI/UX Architecture & Adversarial Parity Specification, Non-Destructive Dynamic Grid Resizer (+5 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "renderer.ts"
Cohesion: 0.20
Nodes (17): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+9 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Workspace Event Handling"
Cohesion: 0.08
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 45 - "Particle & Bond Topology"
Cohesion: 0.15
Nodes (30): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/rng.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon() (+22 more)

### Community 46 - "browser.ts"
Cohesion: 0.11
Nodes (26): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+18 more)

### Community 47 - "Module `scripts/ladder.ts`"
Cohesion: 0.27
Nodes (12): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, checkMatrixDrift(), DebtMutationResult, DebtRow, DebtRowInput, extractHistoricalBaselineIds(), extractReferencedPhaseIds() (+4 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.25
Nodes (8): 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope, 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, 4. Subsystem Invariants & Core Constraints

### Community 50 - "GPU Compute Stage Encoding"
Cohesion: 0.09
Nodes (9): Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/state.ts`, StageName, fieldLayout, SimParamsValues, PadReservoirStage, GpuBuffers (+1 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.14
Nodes (26): Module `src/ui/app.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), base64UrlToUint8Array(), clearStorageState(), decodeExperimentHash(), decodeRleBase64Url() (+18 more)

### Community 52 - "WGSL Field & Group Shaders"
Cohesion: 0.12
Nodes (15): Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+7 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "Debt Ledger & Handoffs"
Cohesion: 0.23
Nodes (20): addDebtRow(), checkHandoff(), checkOpenDebtGate(), closeDebtRow(), escapeDebtPipes(), findDebtSection(), formatPromptEnvelope(), gitSrcStatus() (+12 more)

### Community 55 - "Experiments And Lesson Export"
Cohesion: 0.20
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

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

### Community 64 - "overlay.ts"
Cohesion: 0.15
Nodes (21): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, CanvasSnapshot, clampBadgeToSafeRect(), clampPillCenter(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+13 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.17
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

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
Cohesion: 0.14
Nodes (26): computeMaxFreeDensity(), buildSmokeScene(), buildRcScene(), RC_FEASIBILITY_OPTIONS, RcAcSummary, RcDcSummary, RcFeasibilitySummary, buildRcHighPassScene() (+18 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "Scene"
Cohesion: 0.08
Nodes (31): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode (+23 more)

### Community 79 - "Lesson Contracts Artifact"
Cohesion: 0.17
Nodes (12): AI Agents & Contributing Guidelines, Architecture Summary, Curated Lessons (STAGE1_EXPERIMENTS), Electron Canvas, Emergent Electrical Resistance, Emergent Self-Field Inductance, Key Features, License (+4 more)

### Community 80 - "Session & Lesson Telemetry"
Cohesion: 0.09
Nodes (8): Module `src/ui/sessionController.ts`, GridRect, ExperimentUIProfile, LessonStep, AuthoringAppLike, BrushTool, buildGpuWarmupHooks(), SimulationSession

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:442`

### Community 83 - "sessionController.test.ts"
Cohesion: 0.20
Nodes (8): CLOSED_CIRCUIT_PRESETS, F8RectificationRun, FrameMetrics, ADR-0012, createFakeGpuEngine(), FakeDiagnosticsResult, FakeGpuEngine, FakeGpuEngineOptions

### Community 85 - "Band Profile Analysis"
Cohesion: 0.22
Nodes (11): Pad-Buffered Continuous Thevenin Boundary Closure, Conservative Valence-Bond Hamiltonian, Esirkepov Charge Deposition & Adjoint Force Gather, 2DEG Fermi Degeneracy Pressure Force, 9-Stage FULL_STEP Compute Pipeline, 1. Resolved Inconsistencies (October 2026), 3. Portability & Publication Backlog, AC Voltmeter Option A1 (SIM_FLAG_HAS_AC_ELECTRODE) (+3 more)

### Community 86 - "World Settings Mock Tests"
Cohesion: 0.13
Nodes (4): session(), createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 87 - "sessionController.ts"
Cohesion: 0.12
Nodes (17): DEFAULT_MATERIALS, MaterialPatch, ExperimentPreset, applyEnergyOffsetCoUpdate(), baselineCache, CanvasDivergence, CanvasDivergenceResult, ElectrodeConfigUIFeedback (+9 more)

### Community 88 - "ref_node_path"
Cohesion: 0.20
Nodes (11): Module `src/ui/lessonExport.ts`, result, getExperimentById(), STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest (+3 more)

### Community 89 - "tier1-bonds.test.ts"
Cohesion: 0.10
Nodes (17): WorldSettings, evaluatorContext, snapshotMomentum, anchorOf(), boundAt(), closedBoxState(), ENSEMBLE_WORLD, Geometry (+9 more)

### Community 90 - "Canvas Overlay & Brush"
Cohesion: 0.20
Nodes (10): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, Capacitive Insulated Gate Detection (isInsulatedGate), Electron Canvas Architecture, Lossless Lesson State Sharing (#e= URL & JSON), Module Responsibilities:, Poynting Vector Field Tone Mapping (+2 more)

### Community 91 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 93 - "Elephant Pack Generator"
Cohesion: 0.14
Nodes (15): DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli(), runVisualCheck() (+7 more)

### Community 94 - "WGSL Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:33`

### Community 95 - "Project Documentation Overview"
Cohesion: 0.17
Nodes (10): Non-Blocking Double-Buffered Diagnostic Staging Ring, ADR-0017 GPU-Native Diagnostic Reductions, Checkpoint `6.0-1`, Curriculum Geometries — RC Filters (`L12` / `L13`), Drive Contract, `f10-rc-lowpass` — `lp-zsym-L16-d8W12`, `f11-rc-highpass` — `hp-W2-L12-d14H10`, Grid and World (+2 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.06
Nodes (11): AcquireChromeLockDeps, ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, LockMeta, PortBusyError, SessionDeps, SessionOptions (+3 more)

### Community 98 - "GPU Bond Stage"
Cohesion: 0.22
Nodes (8): isUnder(), quarantineErrors(), validateSpec(), Classification, ControlTimeoutOptions, MutantStatus, ParsedRunnerArgs, VitestRunResult

### Community 100 - "Session Controller Stepping"
Cohesion: 0.33
Nodes (7): resolveVitestConfig(), run(), runPrecheck(), runTmp(), runVitest(), vitestWrapper(), writeVitestWrapper()

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.25
Nodes (6): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Amendment (November 2026) — On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "Render Layers & Contracts"
Cohesion: 0.13
Nodes (22): ALLOWED_EFFORTS, exportPhaseSlice(), formatBriefEnvelope(), formatCodeFitInstruction(), formatGoldfishPrompt(), formatHandoff(), formatSliceEnvelope(), formatWorkerCloseout() (+14 more)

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
Cohesion: 0.18
Nodes (12): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0005 Non-Particle Holes as Bond Vacancies, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization, CANONICAL_LESSON_WORLD (+4 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:19`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:14`

### Community 123 - "Probe Ring Sampling"
Cohesion: 0.40
Nodes (5): Building & Testing, Installation & Setup, Prerequisites, Quickstart, Running the Application

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "Ladder Mutation Gate Checks"
Cohesion: 0.50
Nodes (4): 5.1 Curated Curriculum Presets (`src/ui/experiments.ts`), 5.2 Teacher Lesson Authoring UI (`#dialog-author-lesson`), 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), 5. Curated Curriculum Presets & Teacher Lesson Authoring

### Community 126 - "WGSL Slot Anchor"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:612`, WGSL_BONDS

### Community 128 - "WebGPU Device Initialization"
Cohesion: 0.67
Nodes (3): 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift

### Community 129 - "Renderer Field Transfer Tests"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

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

### Community 137 - "Playback & UI Controls"
Cohesion: 0.08
Nodes (15): setSurroundingsTemperature(), initApp(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues() (+7 more)

### Community 138 - "Maxwell And Phi Pipelines"
Cohesion: 0.13
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, PushStage, ThermostatStage

### Community 140 - "Module Header Auditing"
Cohesion: 0.33
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 141 - "Module Contracts Index (generated)"
Cohesion: 0.19
Nodes (16): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/rngRef.ts`, Module `src/webgpu/stages/bonds.ts` (+8 more)

### Community 144 - "Material Definitions And Codes"
Cohesion: 0.17
Nodes (12): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+4 more)

### Community 146 - "Nuclei"
Cohesion: 0.28
Nodes (3): Module `src/sim/particles.ts`, Electrons, Nuclei

### Community 147 - "lesson-contracts-collect.test.ts"
Cohesion: 0.17
Nodes (14): AdapterInfoSummary, getAdapterInfo(), getAdapterString(), assertObjectIsEqual(), collectLessonContracts(), CollectLessonContractsOptions, countMultiplesOf40In(), L04MatrixSummary (+6 more)

### Community 148 - "claude-statusline-quota.mjs"
Cohesion: 0.21
Nodes (9): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+1 more)

### Community 151 - "Browser & CDP Session Types"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 152 - "advanceClock"
Cohesion: 0.23
Nodes (5): advanceClock(), measure(), runF8Bias(), runFrames(), snapshot()

### Community 155 - "WGSL Bond Helpers"
Cohesion: 0.50
Nodes (4): Constants of `WGSL_BOND_HELPERS`, Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:27`, WGSL_BOND_HELPERS

### Community 156 - "app.test.ts"
Cohesion: 0.24
Nodes (6): applyElectrodeConfigPatch(), computeEffectivePSUVoltage(), getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 157 - "Graph Daemon Configuration"
Cohesion: 0.18
Nodes (16): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestProbeHandle(), ArbiterMode, attachWorkspaceEvents() (+8 more)

### Community 158 - "diagnostics.ts"
Cohesion: 0.39
Nodes (8): Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), Rect, regionTemperature(), sampleJx(), sampleJy(), voltmeterSampleCount()

### Community 159 - "materials.ts"
Cohesion: 0.39
Nodes (6): Module `src/sim/materials.ts`, Material, MATERIALS, updateMaterialSpec(), DEFAULT_FERMI_PRESSURE, StepBaseline

### Community 161 - "frame"
Cohesion: 0.53
Nodes (6): frame(), getProbeRing(), snapshotCurrentScopeForGhost(), syncScopeLegend(), resolveProbeColor(), resolveProbeColors()

### Community 162 - "build-singlefile.d.mts"
Cohesion: 0.40
Nodes (4): BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions

### Community 163 - "`WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:346`"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:346`

## Knowledge Gaps
- **86 isolated node(s):** `ADR-0021`, `ADR-0021`, `ADR-0021`, `ADR-0021`, `WEBGPU_ERROR_PATTERNS` (+81 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1098 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **33 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Browser Session Management`, `World Params And Stability`, `GPU Diagnostics Staging`, `measure.ts`, `Lesson Physics Verification`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Camera Viewport Navigation`, `Module Header Auditing`, `Benchmark and Measurement Runners`, `Module Contracts Index (generated)`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `UI Painter & Brushes`, `Mutation Runner`, `lesson-contracts-collect.test.ts`, `graph-semantic.mjs`, `Probe Ring Buffers`, `bandProfile.ts`, `Graph Docs & WGSL Index`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `materials.ts`, `app.test.ts`, `Fermi Pressure Push Tests`, `Graph Daemon Configuration`, `WebGPU Physical Evaluators`, `Singlefile HTML Build`, `renderer.ts`, `Particle & Bond Topology`, `browser.ts`, `Workspace State Serialization`, `DOM Event & Element Helpers`, `overlay.ts`, `WebGPU Shader Compilation Constants`, `RC Circuit Benchmarks`, `Scene`, `sessionController.test.ts`, `World Settings Mock Tests`, `ref_node_path`, `tier1-bonds.test.ts`, `Elephant Pack Generator`, `Render Layers & Contracts`?**
  _High betweenness centrality (0.138) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADR-0021`, `ADR-0021`, `ADR-0021` to the rest of the system?**
  _86 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Implementation Ladder Tooling` be split into smaller, more focused modules?**
  _Cohesion score 0.07180851063829788 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `World Params And Stability`, `GPU Diagnostics Staging`, `measure.ts`, `Canvas Stroke Undo Redo`, `Camera Viewport Navigation`, `Maxwell And Phi Pipelines`, `Module Header Auditing`, `Benchmark and Measurement Runners`, `UI Painter & Brushes`, `Known Inconsistencies & Post-Reset Backlog`, `Nuclei`, `Probe Ring Buffers`, `measure-core.ts`, `bandProfile.ts`, `Graph Docs & WGSL Index`, `Graph Daemon Configuration`, `diagnostics.ts`, `materials.ts`, `Fermi Pressure Push Tests`, `WebGPU Physical Evaluators`, `app.ts`, `renderer.ts`, `Particle & Bond Topology`, `browser.ts`, `Module `scripts/ladder.ts``, `GPU Compute Stage Encoding`, `Workspace State Serialization`, `Experiments And Lesson Export`, `DOM Event & Element Helpers`, `overlay.ts`, `WebGPU Shader Compilation Constants`, `Scene`, `Session & Lesson Telemetry`, `ref_node_path`, `Interactive Canvas Tool Controls`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.123) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._