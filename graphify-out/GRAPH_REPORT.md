# Graph Report - Electron Canvas  (2026-12-24)

## Corpus Check
- 259 files · ~528,721 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 3447 nodes · 9558 edges · 180 communities (135 shown, 45 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 1015 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `531bec4c`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Browser Session Management
- Electrode Boundary Drive
- GPU Diagnostics Staging
- Module `scripts/ladder.ts`
- Lesson Physics Verification
- Render Layers And Uniforms
- Chrome Process Locking
- Agent Repo Tools Registry
- Roadmap Generation Script
- layout.ts
- Ladder CLI And Parsing
- Mutation Runner Config
- Graph Docs Exporter
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- Field And Phi Pipelines
- Canvas Stroke Undo Redo
- Mutation Runner
- WGSL Compilation Checker
- 4. Subsystem Invariants & Core Constraints
- audit-release.mjs
- Lesson & Storyboard Index (generated)
- measure.ts
- graphify-daemon.mjs
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- Pages Build Preview Config
- Server Process Info
- bandProfile.ts
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- GPU Physics Test Scenes
- Browser Process & Lifecycle
- GPU Conservation Evaluators
- SetupGrid
- build-singlefile.mjs
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- WGSL Index Exporter
- LayerVisibility
- LAN Serving Protocol ADR
- initApp
- (including the Traditional Patent License OPTION)
- Curriculum Circuit Geometries
- Fixed-Point Charge Deposition
- Mur ABC Boundary Sponge
- Known Inconsistencies and ADRs
- Scene
- Workspace State Serialization
- WGSL Shader Index (generated)
- Simulation Goals and Principles
- DecodedDiagnostics
- ref_node_child_process
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- check-cla.mjs
- GpuState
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
- simState.ts
- Lesson Authoring And Settings
- StoryboardUI
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- World Settings Modal Tests
- BROWSER_SESSION_FILE
- GPU Bond Compute Stage
- audit-headers.ts
- Workspace Event Handling
- browser.ts
- lesson-contracts-collect.test.ts
- System Architecture Overview
- smoke-pages.mjs
- CONFIG
- normalPair
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- Canvas Brush Painter
- Elephant Pack Generator
- WGSL Index Exporter
- tier1-bonds.test.ts
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- Module Contracts Index (generated)
- storyboard.test.ts
- post-commit
- Pages Smoke Test Types
- Architecture Decisions and Docs
- ladder-mutation-gate.test.ts
- CDP Session Transport
- Single-File Build Tooling
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- ref_node_path
- Architecture Decision Records
- discoverElectrodes
- Dev & Tooling Dependency License Inventories
- Scope Legend and Colors
- Authoring Mock DOM
- YAML Block Parser
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Diagnostic Staging and Voltmeter
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- check-cla.d.mts
- Pages Build Script Types
- DEFAULT_VIEWPORTS
- Grid Indexing And Buffers
- GitHub Pages Deploy Job
- DEFAULT_CONTROL_TIMEOUT_MS
- CanvasRenderer
- GPU Diagnostics and Tests
- Security Policy
- ladder-cli.test.ts
- renderer.ts
- `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`
- Consequences & Invariants
- GitHub Pages Workflow Triggers
- Lesson Authoring and Editing
- GitHub Pages Build Job
- lineCurrent
- AUDIT_LAYOUT_VIEWPORTS
- Workflow Job Steps
- DEFAULT_AUDIT_PRESETS
- `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:28`
- PULL_REQUEST_TEMPLATE.md
- audit-release.d.mts
- Workflow Permissions Config
- Workflow Action Checkout Inputs
- repository
- ALLOWED_LOCK_LICENSES
- Workflow Environment Variables
- CLA_FLA_HASHES
- BUILD_SHA_META_NAME
- ALLOWED_SITE_FILES
- BUILD_SHA_META_NAME
- DEFAULT_PAGES_OUT_DIR
- PREVIEW_BANNER_ID
- PREVIEW_BANNER_STYLE_ID
- PREVIEW_BANNER_TEXT
- PREVIEW_LAST_PRESET_KEY
- PREVIEW_STORAGE_KEY
- STABLE_LAST_PRESET_KEY
- STABLE_RELEASE_TAG_RE
- STABLE_STORAGE_KEY
- DEFAULT_ALLOWLIST
- PROTECTED_PATHS

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 157 edges
2. `vitest` - 104 edges
3. `MaterialCode` - 103 edges
4. `initApp()` - 94 edges
5. `createScene()` - 83 edges
6. `WebGPUEngine` - 82 edges
7. `paintRect()` - 81 edges
8. `SimulationController` - 78 edges
9. `Module Contracts Index (generated)` - 66 edges
10. `BrowserApp` - 62 edges

## Surprising Connections (you probably didn't know these)
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts
- `Module `src/ui/format.ts`` --references--> `formatAcFrequencyLabel()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/format.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **Curriculum Block B and RC Filter Geometries** — docs_curriculum_geometries_f10_rc_lowpass_lp_zsym_l16_d8w12, docs_curriculum_geometries_f11_rc_highpass_hp_w2_l12_d14h10, docs_curriculum_geometries_f7_silicon_temperature, docs_curriculum_geometries_f7b_extrinsic_doping, docs_curriculum_geometries_f8_pn_diode [EXTRACTED 1.00]
- **Emergent Solid-State Physics Pillars** — readme_non_particle_holes, readme_emergent_resistance, readme_emergent_inductance [EXTRACTED 1.00]
- **First-Principles 4-Phase Refactoring Pillars** — docs_first_principles_roadmap_langevin_thermostat, docs_first_principles_roadmap_contact_core_continuity, docs_first_principles_roadmap_gaussian_ammeter_band, docs_first_principles_roadmap_material_table_model, docs_first_principles_roadmap_canonical_lesson_world [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]
- **Dawn Multi-Fork and RTX Verification Architecture** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_packed_readback, docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_chrome_backend, docs_architecture_verification_harness [INFERRED 0.95]

## Communities (180 total, 45 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.07
Nodes (49): ALLOWED_STATUSES, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), applyCustomStatus(), applyDoneStatus(), canonicalizeMetadataModel() (+41 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.10
Nodes (20): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+12 more)

### Community 2 - "Electrode Boundary Drive"
Cohesion: 0.16
Nodes (18): ADR-0014, Module `src/ui/workspaceEvents.ts`, siteMaterial(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode (+10 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (65): Module `src/webgpu/layout.ts`, BondTopology, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+57 more)

### Community 4 - "Module `scripts/ladder.ts`"
Cohesion: 0.15
Nodes (31): Module `scripts/ladder.ts`, addDebtRow(), checkHandoff(), checkOpenDebtGate(), closeDebtRow(), DebtMutationResult, DebtRow, DebtRowInput (+23 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.02
Nodes (107): BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, DEFAULT_PRESET_WARM_STEPS, dftAmplitude(), EDGE_DENSITY_PRESET_IDS, EDGE_SNAPSHOT_STEP_WEIGHT, EdgeDensityContractSummary (+99 more)

### Community 6 - "Render Layers And Uniforms"
Cohesion: 0.13
Nodes (15): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+7 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (37): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+29 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Roadmap Generation Script"
Cohesion: 0.12
Nodes (34): Module `scripts/roadmap.ts`, CONFIG, LadderDocument, PhaseNode, AggregateStats, collectValidationErrors(), computeStats(), countBucketBoxes() (+26 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (56): Container `#agpl-source-notice`, Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container` (+48 more)

### Community 11 - "Ladder CLI And Parsing"
Cohesion: 0.15
Nodes (29): buildSimState(), GpuStage, evaluatorContext, WGSL_PUSH, vacuumBox(), readTexturePixels(), renderUniformEnergyFlow(), runF8Drift() (+21 more)

### Community 12 - "Mutation Runner Config"
Cohesion: 0.08
Nodes (51): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+43 more)

### Community 13 - "Graph Docs Exporter"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.10
Nodes (42): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), SimulationController, hasActiveAcElectrode(), runRcPlumbingSmoke(), runSmoke() (+34 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.14
Nodes (17): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74 (+9 more)

### Community 16 - "Field And Phi Pipelines"
Cohesion: 0.24
Nodes (4): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/thermostat.ts`, ThermostatStage

### Community 17 - "Canvas Stroke Undo Redo"
Cohesion: 0.10
Nodes (37): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+29 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.10
Nodes (30): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+22 more)

### Community 19 - "WGSL Compilation Checker"
Cohesion: 0.15
Nodes (17): Module `scripts/wgsl-check.ts`, webgpu@^0.6.2, webgpu, WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets() (+9 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.03
Nodes (58): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+50 more)

### Community 21 - "audit-release.mjs"
Cohesion: 0.10
Nodes (20): ALLOWED_LOCK_LICENSES, CLA_FLA_HASHES, collectFiles(), findText(), HOME_PATH_RE, isAllowedHomePath(), lineAt(), LOCAL_USERNAME_RE (+12 more)

### Community 22 - "Lesson & Storyboard Index (generated)"
Cohesion: 0.08
Nodes (25): Lesson `f10-rc-lowpass` — 11. RC Low-Pass Filter, Lesson `f11-rc-highpass` — 12. RC High-Pass Filter & Edge Detector, Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick (+17 more)

### Community 23 - "measure.ts"
Cohesion: 0.11
Nodes (36): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, connectAndPrepareTab() (+28 more)

### Community 24 - "graphify-daemon.mjs"
Cohesion: 0.06
Nodes (62): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+54 more)

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Particle Canvas Rendering"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 28 - "Pages Build Preview Config"
Cohesion: 0.06
Nodes (45): agplNoticeUrls(), ALLOWED_SITE_DIRS, ALLOWED_SITE_FILES, BUILD_SHA_META_NAME, buildAgplBanner(), buildPagesSite(), checkAssetUrls(), createPreviewStoragePlugin() (+37 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (17): args, buildAgplBanner(), ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy() (+9 more)

### Community 30 - "bandProfile.ts"
Cohesion: 0.22
Nodes (16): Module `src/ui/bandProfile.ts`, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState() (+8 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.12
Nodes (38): Module `scripts/elephant-pack.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions (+30 more)

### Community 33 - "GPU Physics Test Scenes"
Cohesion: 0.10
Nodes (40): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), createF5SpiralScene(), createF7Scene(), Module `bench/run.ts`, Module `bench/scenes.ts` (+32 more)

### Community 34 - "Browser Process & Lifecycle"
Cohesion: 0.06
Nodes (6): BrowserActionResult, BrowserSessionDeps, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 35 - "GPU Conservation Evaluators"
Cohesion: 0.13
Nodes (33): Module `src/webgpu/evaluators.ts`, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), fermiEnergy(), fermiSiteDeficitTs(), fermiSitePassTs() (+25 more)

### Community 36 - "SetupGrid"
Cohesion: 0.23
Nodes (5): Module `src/sim/diagnostics.ts`, Module `src/sim/setupGrid.ts`, regionTemperature(), voltageBetween(), SetupGrid

### Community 37 - "build-singlefile.mjs"
Cohesion: 0.14
Nodes (24): esbuild, agplNoticeUrls(), assertSelfContainedHtml(), BUILD_SHA_META_NAME, buildAgplBanner(), buildSingleFile(), BuildSingleFileOptions, BuildSingleFileResult (+16 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.07
Nodes (35): name, runs-on, steps, timeout-minutes, if, name, permissions, runs-on (+27 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.14
Nodes (24): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+16 more)

### Community 41 - "WGSL Index Exporter"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 42 - "LayerVisibility"
Cohesion: 0.43
Nodes (11): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms(), RENDER_UNIFORMS_BYTES (+3 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "initApp"
Cohesion: 0.05
Nodes (39): Module `src/sim/simState.ts`, syncElectrodesFromSourceVoltage(), computeMaxFreeDensity(), advanceClock(), initSimState(), refreshElectrodes(), setGateVoltage(), setSource() (+31 more)

### Community 45 - "(including the Traditional Patent License OPTION)"
Cohesion: 0.08
Nodes (22): 0\. Preamble, 1\. Definitions, 2.1 Copyright license to Us, 2.2 Moral rights, 2.3 Copyright license back to You, 2\. License grant, 3.1 Patent license, 3.2 Revocation of patent license (+14 more)

### Community 47 - "Fixed-Point Charge Deposition"
Cohesion: 0.12
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "Known Inconsistencies and ADRs"
Cohesion: 0.12
Nodes (17): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, AC Voltmeter Option A1 & RC Filter Feasibility (6.0), Pad-Buffered Continuous Thevenin Boundary Closure (PHYS-1B1) (+9 more)

### Community 50 - "Scene"
Cohesion: 0.13
Nodes (23): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode (+15 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.07
Nodes (53): Module `src/sim/materials.ts`, Module `src/sim/world.ts`, Module `src/ui/share.ts`, DEFAULT_MATERIALS, Material, updateMaterialSpec(), getGateVoltage(), hasInsulatedGate() (+45 more)

### Community 52 - "WGSL Shader Index (generated)"
Cohesion: 0.11
Nodes (18): Bindings of `WGSL_BONDS`, Bindings of `WGSL_GROUP0`, Constants of `WGSL_RNG`, Entry points of `WGSL_BONDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+10 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.07
Nodes (28): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+20 more)

### Community 54 - "DecodedDiagnostics"
Cohesion: 0.18
Nodes (4): computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, DecodedDiagnostics

### Community 55 - "ref_node_child_process"
Cohesion: 0.09
Nodes (18): createVitestConfigResolver(), resolveMutantTimeoutMs(), ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup() (+10 more)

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
Cohesion: 0.07
Nodes (28): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Canonical Lesson World Baseline, Contact-to-Wire Core Interaction Continuity (+20 more)

### Community 64 - "check-cla.mjs"
Cohesion: 0.20
Nodes (17): allowlistArray(), DEFAULT_ALLOWLIST, defaultGit(), isValidIsoDate(), normalizeHandle(), parseCliArgs(), parseSignaturesTable(), PROTECTED_PATHS (+9 more)

### Community 65 - "GpuState"
Cohesion: 0.05
Nodes (31): Module `src/webgpu/compile.ts`, Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/state.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE (+23 more)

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
Cohesion: 0.14
Nodes (35): Module `src/ui/experiments.ts`, buildF10RcLowPassScene(), buildF11RcHighPassScene(), buildF1Scene(), buildF9MosfetScene(), buildRcAcOverrides(), buildRcDcOverrides(), CellPatch (+27 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "simState.ts"
Cohesion: 0.07
Nodes (47): Decision, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8() (+39 more)

### Community 79 - "Lesson Authoring And Settings"
Cohesion: 0.09
Nodes (28): Module `src/ui/modals.ts`, checkStability(), StabilityReport, CanvasDiffState, markAppReady(), mountApp, PredictionCardElement, PredictionContainerElement (+20 more)

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:443`

### Community 83 - "World Settings Modal Tests"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 86 - "audit-headers.ts"
Cohesion: 0.33
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 87 - "Workspace Event Handling"
Cohesion: 0.06
Nodes (18): Module `src/ui/app.ts`, MaterialPatch, applyTemperatureSliderInput(), BrowserApp, syncPopoverToActiveElectrode(), updateUI(), stripGpuHoverPlaceholder(), syncCanvasDiffBadge() (+10 more)

### Community 88 - "browser.ts"
Cohesion: 0.14
Nodes (17): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+9 more)

### Community 89 - "lesson-contracts-collect.test.ts"
Cohesion: 0.15
Nodes (15): AdapterInfoSummary, getAdapterInfo(), getAdapterString(), assertObjectIsEqual(), collectLessonContracts(), CollectLessonContractsOptions, countMultiplesOf40In(), L04MatrixSummary (+7 more)

### Community 90 - "System Architecture Overview"
Cohesion: 0.07
Nodes (28): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Packed Single-Buffer Readback and Multi-Fork Dawn, Rejected Alternatives (Do Not Repeat), 1. System Overview (+20 more)

### Community 91 - "smoke-pages.mjs"
Cohesion: 0.17
Nodes (14): DEFAULT_PAGES_OUT_DIR, PREVIEW_BANNER_TEXT, waitForAppReady(), checkPagesRouteDom(), formatConsoleArgs(), isInsideSite(), MIME_TYPES, parseSmokePagesArgs() (+6 more)

### Community 93 - "normalPair"
Cohesion: 0.64
Nodes (6): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Functions of `WGSL_RNG`, normalPair(), pcg4d(), uniform01()

### Community 94 - "WGSL Push Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Struct `Barrier4MomResult` (in `WGSL_PUSH`), Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:34`

### Community 95 - "Project Documentation Overview"
Cohesion: 0.20
Nodes (11): Checkpoint `6.0-1`, Curriculum Geometries — RC Filters (`L12` / `L13`), Drive Contract, `f10-rc-lowpass` — `lp-zsym-L16-d8W12`, `f11-rc-highpass` — `hp-W2-L12-d14H10`, f7-silicon-temperature (L06, 70x40), f7b-extrinsic-doping (L07, 70x40), f8-pn-diode (L08, 70x40) (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.06
Nodes (11): AcquireChromeLockDeps, ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, LockMeta, PortBusyError, SessionDeps, SessionOptions (+3 more)

### Community 98 - "Canvas Brush Painter"
Cohesion: 0.21
Nodes (22): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BrushFootprint, BrushId, brushToMaterial(), BrushTool (+14 more)

### Community 99 - "Elephant Pack Generator"
Cohesion: 0.12
Nodes (23): AUDIT_CALLOUT_PRESETS, AUDIT_LAYOUT_VIEWPORTS, clearOriginStorageOnAboutBlank(), DEFAULT_AUDIT_PRESETS, DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), evaluateAuditExpression() (+15 more)

### Community 100 - "WGSL Index Exporter"
Cohesion: 0.10
Nodes (22): AGPL-3.0-or-later License, AI Agents & Contributing Guidelines, Three-Layer Architecture (ui -> webgpu -> sim), Architecture Summary, Building & Testing, Curated Lessons (STAGE1_EXPERIMENTS), Interactive Didactic Instruments, Electron Canvas (+14 more)

### Community 101 - "tier1-bonds.test.ts"
Cohesion: 0.14
Nodes (7): WorldSettings, anchorOf(), BOND_WORLD, boundAt(), energyOf(), F8DriftMetrics, ADR-0021

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 111 - "Module Contracts Index (generated)"
Cohesion: 0.13
Nodes (14): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/sim/deposit.ts`, Module `src/sim/poisson.ts`, Module `src/ui/format.ts`, Module `src/ui/materialEditor.ts` (+6 more)

### Community 112 - "storyboard.test.ts"
Cohesion: 0.12
Nodes (16): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+8 more)

### Community 115 - "Pages Smoke Test Types"
Cohesion: 0.14
Nodes (11): CheckPagesRouteDomOptions, CheckPagesRouteDomResult, PagesRouteResult, ParsedSmokePagesArgs, RunPagesSmokeDeps, RunPagesSmokeOptions, RunPagesSmokeResult, SmokeDomResult (+3 more)

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "ladder-mutation-gate.test.ts"
Cohesion: 0.18
Nodes (10): checkMutationGate(), checkMutationReport(), ForbiddenImportRule, LADDER_INDEX_REL, LADDER_PHASES_REL, typecheckCoveredByReport(), REPO_ROOT, passing (+2 more)

### Community 118 - "CDP Session Transport"
Cohesion: 0.09
Nodes (13): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, LayoutAuditCheck, LayoutAuditResult, OnDemandServerHandle, ParsedCliArgs (+5 more)

### Community 119 - "Single-File Build Tooling"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:23`, Workgroup memory of `WGSL_FIELDS`

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.12
Nodes (15): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0004: 16-Ribbon Sheet Current Battery Transfer, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order (+7 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:20`, Workgroup memory of `WGSL_PUMP`

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:15`

### Community 123 - "ref_node_path"
Cohesion: 0.12
Nodes (10): result, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest, LessonManifestEntry, createPaintModeMockDoc(), getOrCreate() (+2 more)

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "discoverElectrodes"
Cohesion: 0.27
Nodes (5): discoverElectrodes(), isConductionNeighbor(), ElectrodeConfig, applyEnergyOffsetCoUpdate(), getStepBaseline()

### Community 126 - "Dev & Tooling Dependency License Inventories"
Cohesion: 0.25
Nodes (7): Dev & Tooling Dependency License Inventories, `repo-tools` (`.agents/tools/repo-tools/package-lock.json`) — 95 packages, Root (`package-lock.json`) — 131 packages, Runtime Bundle (`dist/app.js`), Third-Party Notices, Upstream FLA-2.0 Template License, `wgsl-tools` (`.agents/tools/wgsl-tools/package-lock.json`) — 99 packages

### Community 128 - "Authoring Mock DOM"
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

### Community 137 - "check-cla.d.mts"
Cohesion: 0.29
Nodes (6): CheckClaCliOptions, ClaCheckResult, ClaSignatureRow, GitResult, SignaturesTable, VerifyClaCheckOptions

### Community 138 - "Pages Build Script Types"
Cohesion: 0.22
Nodes (7): BuildPagesSiteOptions, BuildPagesSiteResult, HeadShaInfo, ParsedBuildPagesArgs, ReleaseTagInfo, TagWorktreeHandle, VerifyPagesSiteResult

### Community 140 - "Grid Indexing And Buffers"
Cohesion: 0.16
Nodes (19): Module `src/ui/probes.ts`, AMMETER_PALETTE, AmmeterProbe, clamp(), computeAveragedSeries(), DEFAULT_MIN_SPAN, DEFAULT_UNIT_MIN_SPANS, formatDivScale() (+11 more)

### Community 141 - "GitHub Pages Deploy Job"
Cohesion: 0.17
Nodes (12): cancel-in-progress, group, concurrency, environment, if, name, needs, runs-on (+4 more)

### Community 144 - "GPU Diagnostics and Tests"
Cohesion: 0.09
Nodes (41): vitest, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator (+33 more)

### Community 145 - "Security Policy"
Cohesion: 0.40
Nodes (4): Reporting a Vulnerability, Response Timeline, Security Policy, Supported Versions

### Community 146 - "ladder-cli.test.ts"
Cohesion: 0.13
Nodes (22): ALLOWED_EFFORTS, dedentBlock(), exportPhaseSlice(), formatGoldfishPrompt(), formatSliceEnvelope(), goldfishPromptRelPath(), loadGoldfishContract(), loadLadder() (+14 more)

### Community 147 - "renderer.ts"
Cohesion: 0.53
Nodes (4): ALPHA_BLEND, WGSL_RENDER_GRID, WGSL_RENDER_PARTICLES, WGSL_RENDER_VECTORS

### Community 148 - "`WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:19`, WGSL_DEPOSIT

### Community 150 - "GitHub Pages Workflow Triggers"
Cohesion: 0.25
Nodes (7): jobs, name, on, workflow_dispatch, workflow_run, types, workflows

### Community 151 - "Lesson Authoring and Editing"
Cohesion: 0.05
Nodes (17): Module `src/ui/history.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/sessionController.ts`, ExperimentPreset, ExperimentUIProfile, LessonStep, PredictionQuestion, CanvasSnapshot (+9 more)

### Community 152 - "GitHub Pages Build Job"
Cohesion: 0.25
Nodes (8): if, name, outputs, runs-on, timeout-minutes, build, deploy_allowed, pages_enabled

### Community 153 - "lineCurrent"
Cohesion: 0.22
Nodes (10): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, Functions of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:21`, Workgroup memory of `WGSL_THERMOSTAT`, lineCurrent(), sampleJx() (+2 more)

### Community 155 - "Workflow Job Steps"
Cohesion: 0.38
Nodes (7): steps, steps, id, if, name, run, uses

### Community 157 - "`WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:28`"
Cohesion: 0.50
Nodes (4): Constants of `WGSL_BOND_HELPERS`, Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:28`, WGSL_BOND_HELPERS

### Community 158 - "PULL_REQUEST_TEMPLATE.md"
Cohesion: 0.50
Nodes (3): Checklist, Summary, Verification

### Community 159 - "audit-release.d.mts"
Cohesion: 0.50
Nodes (3): ReleaseAuditOptions, ReleaseAuditResult, ReleaseFinding

### Community 160 - "Workflow Permissions Config"
Cohesion: 0.33
Nodes (6): permissions, permissions, permissions, contents, id-token, pages

### Community 161 - "Workflow Action Checkout Inputs"
Cohesion: 0.33
Nodes (6): with, cache, fetch-depth, node-version, path, ref

### Community 162 - "repository"
Cohesion: 0.67
Nodes (3): repository, type, url

### Community 164 - "Workflow Environment Variables"
Cohesion: 0.40
Nodes (5): EVENT_NAME, GH_TOKEN, HEAD_BRANCH, HEAD_SHA, env

## Knowledge Gaps
- **113 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+108 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1305 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **45 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `GPU Diagnostics and Tests` to `Browser Session Management`, `Electrode Boundary Drive`, `GPU Diagnostics Staging`, `Lesson Physics Verification`, `Render Layers And Uniforms`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Roadmap Generation Script`, `Ladder CLI And Parsing`, `Grid Indexing And Buffers`, `Graph Docs Exporter`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `ladder-cli.test.ts`, `WGSL Compilation Checker`, `Mutation Runner`, `audit-release.mjs`, `measure.ts`, `Pages Build Preview Config`, `Server Process Info`, `bandProfile.ts`, `GPU Physics Test Scenes`, `GPU Conservation Evaluators`, `build-singlefile.mjs`, `Canvas Viewport Coordinate Transforms`, `LayerVisibility`, `initApp`, `Workspace State Serialization`, `ref_node_child_process`, `DOM Event & Element Helpers`, `check-cla.mjs`, `GpuState`, `World Settings and Experiments`, `simState.ts`, `Lesson Authoring And Settings`, `World Settings Modal Tests`, `audit-headers.ts`, `Workspace Event Handling`, `browser.ts`, `lesson-contracts-collect.test.ts`, `normalPair`, `Canvas Brush Painter`, `Elephant Pack Generator`, `tier1-bonds.test.ts`, `storyboard.test.ts`, `ladder-mutation-gate.test.ts`, `ref_node_path`?**
  _High betweenness centrality (0.152) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _113 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0693815987933635 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `Electrode Boundary Drive`, `GPU Diagnostics Staging`, `Module `scripts/ladder.ts``, `Render Layers And Uniforms`, `Roadmap Generation Script`, `Grid Indexing And Buffers`, `Graph Docs Exporter`, `CanvasRenderer`, `Field And Phi Pipelines`, `Canvas Stroke Undo Redo`, `WGSL Compilation Checker`, `measure.ts`, `Lesson Authoring and Editing`, `bandProfile.ts`, `Electron Pump & Electrodes`, `GPU Physics Test Scenes`, `GPU Conservation Evaluators`, `SetupGrid`, `Canvas Viewport Coordinate Transforms`, `WGSL Index Exporter`, `LayerVisibility`, `initApp`, `Fixed-Point Charge Deposition`, `Scene`, `Workspace State Serialization`, `DOM Event & Element Helpers`, `GpuState`, `World Settings and Experiments`, `simState.ts`, `Lesson Authoring And Settings`, `audit-headers.ts`, `Workspace Event Handling`, `browser.ts`, `normalPair`, `Canvas Brush Painter`, `storyboard.test.ts`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.101) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.0962566844919786 - nodes in this community are weakly interconnected._