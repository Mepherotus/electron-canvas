# Graph Report - Electron Canvas  (2026-11-11)

## Corpus Check
- 222 files · ~374,242 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2587 nodes · 7127 edges · 141 communities (104 shown, 37 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 772 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `bed40870`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Probe and Tool Interaction
- measure.ts
- GPU Diagnostics Staging
- export-graph-docs.ts
- Lesson Physics Verification
- Workspace Controller Events
- Chrome Process Locking
- Canvas Interaction & Tool Handles
- Camera Viewport Navigation
- layout.ts
- vitest
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- simState.ts
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- mutation-precheck.mjs
- graph-semantic.mjs
- app.ts
- Bond Topology and Boundaries
- 4. Subsystem Invariants & Core Constraints
- probes.ts
- repo-tools.test.ts
- normalPair
- SimulationSession
- WGSL Common Structs
- Graph Update Pipeline Steps
- UI Canvas Painter
- Graphify Environment Constants
- Server Process Info
- repo-tools.test.ts
- Valence Hole Model Architecture
- MaterialCode
- SetupGrid
- Electrode Overlay Rendering
- evaluators.ts
- UI Modals and Authoring
- diagnostics.ts
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- LAN Serving Protocol ADR
- ADR-0021: GPU-Only Architecture and CPU Solver Retirement
- Known Inconsistencies & Post-Reset Backlog
- browser.ts
- SimState
- Mur ABC Boundary Sponge
- GpuState
- ElectronPump
- Workspace State Serialization
- Bond Shader Bindings
- Simulation Goals and Principles
- Elephant Pack Generator
- Lesson Manifest Definitions
- MockElement
- DOM Event Management
- Architecture Specifications and Audits
- Audit Artifact Generation
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- GpuState
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- Graph Documentation Export Scripts
- Deposit GPU Stage
- goldfish-guard.mjs
- WGSL Syntax Validation
- scene.ts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- WebGPUEngine
- discoverElectrodes
- Vector Field Rendering
- Authoring DOM Mocks
- measure-core.ts
- renderer.ts
- camera.ts
- CONFIG
- .create
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- WGSL Bond Freeing Shader
- Bond Dynamics WGSL
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Nuclei
- Architecture Decisions and Docs
- Teacher Steps and Callouts
- CDP Session Transport
- Module Contracts Index (generated)
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Bond GPU Stage
- Architecture Decision Records
- Capacitive Insulated Gate
- Curated Curriculum Presets and Authoring
- Goldfish Review Guards
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- GPU Snapshot Evaluators
- DEFAULT_VIEWPORTS
- Common WGSL Bindings
- 3x3 Sobel Fermi Pressure Gradient
- Light Courant Condition
- Discrete Charge Continuity
- Conduction Electron Delocalization
- 4-Cell Outer Magnetic Sponge
- WGSL Charge Deposition Stage

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 140 edges
2. `MaterialCode` - 95 edges
3. `vitest` - 92 edges
4. `initApp()` - 86 edges
5. `WebGPUEngine` - 79 edges
6. `createScene()` - 64 edges
7. `Module Contracts Index (generated)` - 64 edges
8. `paintRect()` - 62 edges
9. `SimulationController` - 60 edges
10. `BrowserApp` - 59 edges

## Surprising Connections (you probably didn't know these)
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_PUSH`` --references--> `effectiveOffset()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/scene.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **2DEG Fermi Degeneracy Pressure & Pair-Energy Framework** — docs_architecture_fermi_degeneracy, docs_adr_0019_isotropic_grid_operators_and_neutral_init_fermi_pair_energy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy [EXTRACTED 0.85]
- **GPU Solver Architecture & Physics Pipeline Evolution** — docs_adr_0006_full_domain_potential_relaxation_and_non_stalling_psu_adr_0006_eliminate_space_charge_stall_via_relaxed_potential_and_contact_injection, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_adr, docs_adr_0018_explicit_solver_regime_configuration_adr, docs_adr_0019_isotropic_grid_operators_and_neutral_init_adr, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_adr_0021_gpu_only_architecture_and_cpu_solver_retirement [EXTRACTED 0.95]
- **UI/UX Interaction & Coordinate Pipeline** — docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_canvas_hud_safe_frame, docs_ui_ux_spec_screen_to_grid [EXTRACTED 0.95]
- **Headless GPU Lifetime and Session Isolation** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_adr_0012_pin_headless_dawn_instance_lifetime_and_sequence_staging_readbacks, tests_gpu_helpers_device_gettestdevice, scripts_gpu_session_withchromesession [EXTRACTED 1.00]
- **Zero-Readback Diagnostic Pipeline** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_amendment_october_2026 [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (141 total, 37 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.05
Nodes (107): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+99 more)

### Community 1 - "Probe and Tool Interaction"
Cohesion: 0.18
Nodes (15): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestProbeHandle(), ArbiterMode, attachWorkspaceEvents(), cancelActiveStroke() (+7 more)

### Community 2 - "measure.ts"
Cohesion: 0.15
Nodes (18): Amendment (November 2026) — On-Demand Chrome Session Backend, Module `scripts/measure.ts`, createDefaultTransport(), BrowserRunnerOptions, bundleBrowserEntry(), fmt(), formatMeasureReport(), MEASURE_USAGE (+10 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (52): voltmeterSampleCount(), FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+44 more)

### Community 4 - "export-graph-docs.ts"
Cohesion: 0.05
Nodes (62): ADR-0020, Module `scripts/audit-headers.ts`, Module `scripts/export-graph-docs.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, webgpu@^0.6.2, webgpu, auditHeaders() (+54 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.09
Nodes (34): AdapterInfoSummary, BOUNDED_VOLTMETER_LABELS, ChannelContractSummary, collectLessonContracts(), CollectLessonContractsOptions, EDGE_DENSITY_PRESET_IDS, EdgeDensityContractSummary, InductorTransientSummary (+26 more)

### Community 6 - "Workspace Controller Events"
Cohesion: 0.06
Nodes (26): Module `src/ui/app.ts`, getGateVoltage(), setSource(), setSurroundingsTemperature(), setSwitchOpen(), syncWorldParams(), initApp(), applyGridResize() (+18 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.11
Nodes (23): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+15 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.20
Nodes (5): Module `src/ui/camera.ts`, clampVal(), computeSafeRect(), fitZoomForRect(), ViewportCamera

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "vitest"
Cohesion: 0.11
Nodes (21): vitest, buildSimState(), CANONICAL_LESSON_WORLD, WebGPUEngine, unpackSimParams(), WGSL_RENDER_GRID, getTestDevice(), releaseTestDevice() (+13 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "simState.ts"
Cohesion: 0.13
Nodes (24): Decision, Module `src/sim/psu.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, relaxDirichletPhi(), solvePoissonInit(), BoundaryEdge, DiscoveredElectrode (+16 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.10
Nodes (16): Module `src/ui/sessionController.ts`, replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), advanceClock(), evaluateProbe(), buildGpuWarmupHooks(), GpuWarmupHookContext (+8 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.14
Nodes (18): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74 (+10 more)

### Community 16 - "mutation-precheck.mjs"
Cohesion: 0.11
Nodes (28): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+20 more)

### Community 17 - "graph-semantic.mjs"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 18 - "app.ts"
Cohesion: 0.08
Nodes (48): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, Material, ElectrodeConfig, Scene, DEFAULT_FERMI_PRESSURE, CanvasDiffState (+40 more)

### Community 19 - "Bond Topology and Boundaries"
Cohesion: 0.14
Nodes (23): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/rng.ts`, buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon(), populate() (+15 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (47): scripts, audit:export, bench:node, bench:serve, build, build:app, debug:chrome, elephant:agy (+39 more)

### Community 21 - "probes.ts"
Cohesion: 0.07
Nodes (38): Module `src/sim/diagnostics.ts`, Module `src/ui/probes.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), regionTemperature(), sampleJx(), sampleJy(), voltageBetween() (+30 more)

### Community 22 - "repo-tools.test.ts"
Cohesion: 0.08
Nodes (4): Env, gate(), goldfishMatch(), pools()

### Community 23 - "normalPair"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 24 - "SimulationSession"
Cohesion: 0.08
Nodes (5): GridRect, getCanvasDivergence(), phasesMatch(), probesMatch(), SimulationSession

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "UI Canvas Painter"
Cohesion: 0.20
Nodes (22): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BrushFootprint, BrushId, brushToMaterial(), BrushTool (+14 more)

### Community 28 - "Graphify Environment Constants"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.15
Nodes (17): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+9 more)

### Community 30 - "repo-tools.test.ts"
Cohesion: 0.09
Nodes (22): ForbiddenImportRule, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), spawnedDaemonPids (+14 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "MaterialCode"
Cohesion: 0.10
Nodes (30): Module `src/sim/scene.ts`, Module `src/ui/bandProfile.ts`, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+22 more)

### Community 33 - "SetupGrid"
Cohesion: 0.21
Nodes (6): Module `src/sim/deposit.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, gaussError(), PoissonResult, SetupGrid

### Community 34 - "Electrode Overlay Rendering"
Cohesion: 0.15
Nodes (24): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, siteMaterial(), clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill() (+16 more)

### Community 35 - "evaluators.ts"
Cohesion: 0.13
Nodes (25): Module `src/webgpu/evaluators.ts`, ElectronBoundState, Bound, Free, Inactive, continuityResidual(), corePairEnergy(), evaluatorContext (+17 more)

### Community 36 - "UI Modals and Authoring"
Cohesion: 0.07
Nodes (5): MaterialPatch, BrowserApp, syncCanvasDiffBadge(), persistSession(), GpuStage

### Community 37 - "diagnostics.ts"
Cohesion: 0.20
Nodes (10): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), createF5SpiralScene(), createF7Scene(), Module `bench/run.ts`, Module `bench/scenes.ts` (+2 more)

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

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "ADR-0021: GPU-Only Architecture and CPU Solver Retirement"
Cohesion: 0.08
Nodes (19): ADR-0018: Explicit Solver Regime Configuration, ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged), 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code (+11 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "browser.ts"
Cohesion: 0.14
Nodes (17): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+9 more)

### Community 47 - "SimState"
Cohesion: 0.12
Nodes (13): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, BondTopology, SimState, SimulationControllerOptions, StageName, applySnapshot(), GpuBuffers (+5 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.08
Nodes (24): ADR-0019: Isotropic Grid Operators, Mehrstellen Relaxation & Neutral Init, 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate (+16 more)

### Community 50 - "ElectronPump"
Cohesion: 0.29
Nodes (3): Module `src/sim/pump.ts`, ElectronPump, PumpState

### Community 51 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (39): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, DEFAULT_MATERIALS, applyPatchMaterials(), resolvePatchMaterial(), resolveLoadedSession(), resolveStartupSession() (+31 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.11
Nodes (17): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIELDS`, Functions of `WGSL_FIXED`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR` (+9 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "Elephant Pack Generator"
Cohesion: 0.13
Nodes (16): assertLoopback127(), DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli() (+8 more)

### Community 55 - "Lesson Manifest Definitions"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 56 - "MockElement"
Cohesion: 0.18
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event Management"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.19
Nodes (22): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+14 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "GpuState"
Cohesion: 0.09
Nodes (7): Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, SimParamsValues, PumpStage, PushStage, ThermostatStage, GpuState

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

### Community 71 - "Graph Documentation Export Scripts"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 73 - "goldfish-guard.mjs"
Cohesion: 0.19
Nodes (14): AGENT_KEYS, ALL_STAGES, appendAudit(), COORDINATOR_READS, FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), hookCall() (+6 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "scene.ts"
Cohesion: 0.14
Nodes (27): createScene(), paintRect(), buildF1LoopScene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene(), buildF7bScene(), buildF7Scene() (+19 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.12
Nodes (15): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (November 2026) — Documentation Audit, Amendment (November 2026) — CPU Solver Retirement, Amendment (November 2026) — One-Shot Live-State Read Before Lesson Patch, Amendment (November 2026) — One Probe Estimator and Settled Diagnostics, Amendment (November 2026) — Voltmeter Branch Predicate and Sample Count, Amendment (October 2026), Consequences & Invariants (+7 more)

### Community 79 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 80 - "WebGPUEngine"
Cohesion: 0.27
Nodes (10): WGSL_PUSH, vacuumBox(), addPushSnappedOwnWeight(), buildWalkableAreas(), cpuSnappedFreeWeights(), measureGaussian(), measureVarianceY(), roundHalfEven() (+2 more)

### Community 81 - "discoverElectrodes"
Cohesion: 0.10
Nodes (4): Module `src/ui/history.ts`, discoverElectrodes(), SceneHistoryStack, flipBatteryPolarity()

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 83 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 88 - "measure-core.ts"
Cohesion: 0.10
Nodes (38): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, getAdapterInfo() (+30 more)

### Community 89 - "renderer.ts"
Cohesion: 0.12
Nodes (28): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`) (+20 more)

### Community 90 - "camera.ts"
Cohesion: 0.18
Nodes (11): CameraAnimation, CameraState, CanvasRect, GridPointResult, gridToScreen(), MAX_ZOOM, MIN_ZOOM, screenToGrid() (+3 more)

### Community 93 - ".create"
Cohesion: 0.16
Nodes (13): Module `src/webgpu/layout.ts`, contactBoundaryEdges(), isConductionNeighbor(), defaultRegimeOf(), packElectrons(), packMaterialFlagsAndValence(), packMaterialTable(), packNuclei() (+5 more)

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.09
Nodes (9): ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, PortBusyError, SessionDeps, SessionOptions, SessionVersion, WithChromeSessionOptions (+1 more)

### Community 98 - "WGSL Bond Freeing Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 99 - "Bond Dynamics WGSL"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.29
Nodes (5): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "Nuclei"
Cohesion: 0.28
Nodes (3): Module `src/sim/particles.ts`, Electrons, Nuclei

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Teacher Steps and Callouts"
Cohesion: 0.17
Nodes (14): Module `src/ui/storyboard.ts`, ScreenRect, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects(), gridRectToScreenRect() (+6 more)

### Community 118 - "CDP Session Transport"
Cohesion: 0.10
Nodes (11): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, OnDemandServerHandle, ParsedCliArgs, ReadinessState, Viewport (+3 more)

### Community 119 - "Module Contracts Index (generated)"
Cohesion: 0.12
Nodes (13): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/sim/materials.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/stages/bonds.ts` (+5 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 127 - "Capacitive Insulated Gate"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 143 - "Common WGSL Bindings"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`

### Community 165 - "WGSL Charge Deposition Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:19`, WGSL_DEPOSIT

## Knowledge Gaps
- **77 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+72 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 947 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **37 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `ladder.ts`, `Probe and Tool Interaction`, `measure.ts`, `export-graph-docs.ts`, `Workspace Controller Events`, `Camera Viewport Navigation`, `simState.ts`, `Simulation Session Runtime`, `app.ts`, `Bond Topology and Boundaries`, `probes.ts`, `normalPair`, `UI Canvas Painter`, `MaterialCode`, `SetupGrid`, `Electrode Overlay Rendering`, `evaluators.ts`, `diagnostics.ts`, `browser.ts`, `SimState`, `ElectronPump`, `Workspace State Serialization`, `DOM Event Management`, `GpuState`, `WebGPU Shader Compilation Constants`, `Deposit GPU Stage`, `discoverElectrodes`, `measure-core.ts`, `renderer.ts`, `.create`, `Nuclei`, `Teacher Steps and Callouts`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.143) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _77 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05230720606826802 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `ladder.ts`, `Probe and Tool Interaction`, `measure.ts`, `GPU Diagnostics Staging`, `export-graph-docs.ts`, `Lesson Physics Verification`, `Workspace Controller Events`, `Chrome Process Locking`, `simState.ts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `mutation-precheck.mjs`, `app.ts`, `Bond Topology and Boundaries`, `probes.ts`, `repo-tools.test.ts`, `normalPair`, `UI Canvas Painter`, `Server Process Info`, `repo-tools.test.ts`, `MaterialCode`, `Electrode Overlay Rendering`, `evaluators.ts`, `browser.ts`, `SimState`, `Workspace State Serialization`, `Elephant Pack Generator`, `DOM Event Management`, `WebGPU Shader Compilation Constants`, `Graph Documentation Export Scripts`, `scene.ts`, `WebGPUEngine`, `renderer.ts`, `camera.ts`?**
  _High betweenness centrality (0.124) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `measure.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.14666666666666667 - nodes in this community are weakly interconnected._