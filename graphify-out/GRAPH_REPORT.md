# Graph Report - Electron Canvas  (2026-12-27)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 3810 nodes · 10263 edges · 196 communities (140 shown, 56 thin omitted)
- Extraction: 90% EXTRACTED · 10% INFERRED · 0% AMBIGUOUS · INFERRED: 1057 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `136a8065`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Ladder & Debt Tracking
- Browser Session Management
- World Settings Modal
- GPU Diagnostics Staging
- Experiment Presets and RC Scenes
- Lesson Physics Verification
- Materials and Electrode Config
- Chrome Process Locking
- Agent Repo Tools Registry
- Roadmap Generation Script
- layout.ts
- Session Voltage and GPU Warmup
- Mutation Runner Config
- WGSL Index and Validation
- Tier 1 and Lesson Seed Runners
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- Electrode Configuration and Sync
- Lesson & Storyboard Index
- Mutation Runner
- Workspace Events and Overlay
- 4. Subsystem Invariants & Core Constraints
- Release Audit & CLA Gate
- Measurement Script Core Types
- Smoothed Time Series Buffer
- Graphify Update Runner
- Camera Viewport Controls
- Graph Update Pipeline Steps
- Materials & Cell Telemetry
- Pages Build Preview Config
- Server Process Info
- Probe & Diagnostic Ring Buffers
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- Lesson Callout & Step Editor
- Browser Process & Lifecycle
- Particle State Containers
- Experiment Presets and Scenes
- Render Layers and Camera
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Debt Ledger Validation
- UI Scene Controls DOM
- Ladder DAG and Debt Fixtures
- LAN Serving Protocol ADR
- GPU Stage Execution Harness
- FSFE FLA-2.0 Agreement
- Header & Doc Exporters
- Fixed-Point Deposit Stage
- Mur ABC Boundary Sponge
- Session Playback and Presets
- Benchmark Scenes & Device
- Workspace State Serialization
- WGSL Shader Bindings and Entries
- Simulation Goals and Principles
- Singlefile Lesson Export
- Script Test Fixtures and Rules
- MockElement
- DOM Event Handling
- Architecture Specifications and Audits
- Audit Artifact Generation
- Session Controller Tests
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- WGSL Common Structs
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- GPU Engine Architecture Decisions
- High DPI Canvas Clamping
- Mutation Precheck Runner
- Claude Statusline Quota
- BROWSER_LOCK_KEY
- BROWSER_PROFILE
- WGSL Syntax Validation
- WebGPU Evaluators & Push
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Canvas Editing and Undo
- Lesson Presets and Export
- System Architecture Specification
- DEFAULT_SHARE_OUT_DIR
- UI/UX Layout Specification
- Ladder DAG and Packing
- BROWSER_SESSION_FILE
- Module Header Audit
- HTML Sanitization and GPU Recovery
- Workspace Event Handling
- Lesson Contract Collection
- CLA Verification Tooling
- Field Grid Indexing Sampling
- Canvas Brush Painter
- CONFIG
- Graphify Daemon Configuration
- DOM Element Helpers
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- WGSL PCG4D RNG Module
- Elephant Pack Generator
- Project Documentation and Debt
- DOM Mock Elements
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- World Settings Modal Tests
- RTX Chrome Contract Runner
- post-commit
- Pages Smoke Test Types
- Architecture Decisions and Docs
- DOM Event & Element Helpers
- CDP Session Transport
- WGSL Vector Render Shader
- Architecture Decisions and Roadmap
- Ladder Metadata and Dependencies
- Pages Build Script Types
- Hover Tooltip Controller
- Architecture Decision Records
- Frame Dirty Flags and Throttling
- Third-Party License Inventory
- Scope Legend and Colors
- GPU Particle Push Stage
- YAML Block Parser
- WGSL Deposit Shader
- Goldfish Review Guards
- Frame Scheduling and Dirty Flags
- Diagnostic Staging and Voltmeter
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- CLA Check Type Declarations
- Fake Legend DOM Nodes
- DEFAULT_VIEWPORTS
- GPU Bond Compute Stage
- GitHub Pages Deploy Job
- DEFAULT_CONTROL_TIMEOUT_MS
- Mutation Runner Types
- GPU Diagnostics and Tests
- Security Vulnerability Policy
- Paint Mode Mock DOM
- Governance, Security & UI Specs
- WebGPU Buffer and Pass Encoding
- Consequences & Invariants
- GitHub Pages Workflow Triggers
- WebGPU Pipeline and Diagnostics
- GitHub Pages Build Job
- Authoring Dialog DOM Mocks
- AUDIT_LAYOUT_VIEWPORTS
- Workflow Job Steps
- DEFAULT_AUDIT_PRESETS
- Release Changelog (v2.0.0)
- WebGPU Canvas Renderer
- Release Audit Type Declarations
- Workflow Permissions Config
- Workflow Action Checkout Inputs
- Dawn Instance Lifetime ADR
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
- ADR-0001 Yee-Grid FDTD
- Thevenin Bridge and Pad Reservoir
- Electrons Particle Buffer
- GPU Recovery Controller
- Classroom LAN Serving and Offline Sharing
- v2.0.0 Release Summary
- Interactive Didactic Instruments
- Field & Phi Pipeline
- Setup and Build Documentation
- Fake Element Test Helpers
- Curated Lesson Presets (README)
- GPU Buffers and Diagnostics
- Package Repository Metadata
- In-Memory Storage Helper
- In-Memory Storage Helper
- Tier 1 Bond Charge Seed

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 166 edges
2. `vitest` - 108 edges
3. `initApp()` - 105 edges
4. `MaterialCode` - 104 edges
5. `WebGPUEngine` - 85 edges
6. `createScene()` - 85 edges
7. `paintRect()` - 82 edges
8. `SimulationController` - 78 edges
9. `BrowserApp` - 66 edges
10. `buildSimState()` - 60 edges

## Surprising Connections (you probably didn't know these)
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Module `src/webgpu/stages/bonds.ts`` --references--> `BondStage`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/webgpu/stages/bonds.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Module `scripts/measure.ts`` --references--> `BrowserRunnerOptions`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → scripts/measure.ts
- `Module `scripts/measure.ts`` --references--> `ChromeLessonContractsPoolOptions`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → scripts/measure.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **Curriculum Block B and RC Filter Geometries** — docs_curriculum_geometries_f10_rc_lowpass_lp_zsym_l16_d8w12, docs_curriculum_geometries_f11_rc_highpass_hp_w2_l12_d14h10, docs_curriculum_geometries_f7_silicon_temperature, docs_curriculum_geometries_f7b_extrinsic_doping, docs_curriculum_geometries_f8_pn_diode [EXTRACTED 1.00]
- **First-Principles 4-Phase Refactoring Pillars** — docs_first_principles_roadmap_langevin_thermostat, docs_first_principles_roadmap_contact_core_continuity, docs_first_principles_roadmap_gaussian_ammeter_band, docs_first_principles_roadmap_material_table_model, docs_first_principles_roadmap_canonical_lesson_world [EXTRACTED 1.00]
- **REL-0 AGPL-3.0-only and FSFE FLA-2.0 Governance Suite** — cla_fsfe_fla_2_0, cla_signatures_registry, github_pull_request_template_pr_checklist, third_party_notices_license_inventory, security_vulnerability_policy [EXTRACTED 1.00]
- **UI/UX v3.0 Responsive and Input Contract** — docs_ui_ux_spec_responsive_shell, docs_ui_ux_spec_pointer_arbiter, docs_ui_ux_spec_coordinate_contract, docs_ui_ux_spec_audit_layout [EXTRACTED 1.00]
- **WebGPU PIC Physics Spine** — docs_architecture_full_step_pipeline, docs_architecture_esirkepov_adjoint_gather, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_thevenin_boundary_closure, docs_architecture_fermi_degeneracy_pressure, docs_architecture_valence_bond_hamiltonian [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]

## Communities (196 total, 56 thin omitted)

### Community 0 - "Ladder & Debt Tracking"
Cohesion: 0.08
Nodes (29): ALLOWED_STATUSES, canonicalizeMetadataModel(), checkForbiddenImports(), ContractRole, DEBT_HEADER, DEBT_STATUSES, formatOneHopSummary(), formatOpenDebtSection() (+21 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.09
Nodes (21): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+13 more)

### Community 2 - "World Settings Modal"
Cohesion: 0.04
Nodes (51): Module `src/ui/modals.ts`, CanvasDiffState, createGpuRecoveryController(), flushStartupLoss(), notifyDeviceLost(), notifyUncapturedError(), recover(), runRecovery() (+43 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (60): Module `src/webgpu/layout.ts`, BondTopology, voltmeterSampleCount(), COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+52 more)

### Community 4 - "Experiment Presets and RC Scenes"
Cohesion: 0.12
Nodes (38): Module `src/ui/experiments.ts`, computeMaxFreeDensity(), buildF10RcLowPassScene(), buildF11RcHighPassScene(), buildF1Scene(), buildF9MosfetScene(), buildRcAcOverrides(), buildRcDcOverrides() (+30 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.03
Nodes (101): BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, DEFAULT_PRESET_WARM_STEPS, EDGE_DENSITY_PRESET_IDS, EDGE_SNAPSHOT_STEP_WEIGHT, EdgeDensityContractSummary, ENSEMBLE_WORLD (+93 more)

### Community 6 - "Materials and Electrode Config"
Cohesion: 0.11
Nodes (25): Module `src/sim/materials.ts`, Module `src/sim/world.ts`, DEFAULT_MATERIALS, Material, MATERIALS, updateMaterialSpec(), getGateVoltage(), hasInsulatedGate() (+17 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (37): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+29 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Roadmap Generation Script"
Cohesion: 0.13
Nodes (32): Module `scripts/roadmap.ts`, CONFIG, AggregateStats, collectValidationErrors(), computeStats(), countBucketBoxes(), escapeMermaidLabel(), escapeTableCell() (+24 more)

### Community 10 - "layout.ts"
Cohesion: 0.03
Nodes (58): Container `#agpl-source-notice`, Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container` (+50 more)

### Community 11 - "Session Voltage and GPU Warmup"
Cohesion: 0.47
Nodes (4): resizeSceneNonDestructive(), clampCellX(), clampCellY(), shiftCellRect()

### Community 12 - "Mutation Runner Config"
Cohesion: 0.08
Nodes (51): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+43 more)

### Community 13 - "WGSL Index and Validation"
Cohesion: 0.10
Nodes (32): ADR-0020, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, webgpu@^0.6.2, webgpu, collectWgslModules(), composedText(), listTsFiles() (+24 more)

### Community 14 - "Tier 1 and Lesson Seed Runners"
Cohesion: 0.15
Nodes (26): buildDagAndBriefSection(), resolveTargetPhase(), applyCustomStatus(), applyDoneStatus(), checkMutationGate(), checkMutationReport(), findPhaseOrExit(), formatDagStatusTable() (+18 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.14
Nodes (17): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74 (+9 more)

### Community 16 - "Electrode Configuration and Sync"
Cohesion: 0.07
Nodes (32): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode (+24 more)

### Community 17 - "Lesson & Storyboard Index"
Cohesion: 0.08
Nodes (25): Lesson `f10-rc-lowpass` — 11. RC Low-Pass Filter, Lesson `f11-rc-highpass` — 12. RC High-Pass Filter & Edge Detector, Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick (+17 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.10
Nodes (30): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+22 more)

### Community 19 - "Workspace Events and Overlay"
Cohesion: 0.17
Nodes (24): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), discoverElectrodesCached(), resolveCanvasCursor(), hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle() (+16 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.03
Nodes (58): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+50 more)

### Community 21 - "Release Audit & CLA Gate"
Cohesion: 0.08
Nodes (26): ALLOWED_LOCK_LICENSES, CLA_FLA_HASHES, collectFiles(), findText(), HOME_PATH_RE, isAllowedHomePath(), lineAt(), LOCAL_USERNAME_RE (+18 more)

### Community 22 - "Measurement Script Core Types"
Cohesion: 0.08
Nodes (45): Module `scripts/measure-core.ts`, Module `scripts/measure.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken (+37 more)

### Community 23 - "Smoothed Time Series Buffer"
Cohesion: 0.07
Nodes (28): Module `src/ui/probes.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), sampleJx(), sampleJy(), AMMETER_PALETTE, AmmeterProbe, clamp() (+20 more)

### Community 24 - "Graphify Update Runner"
Cohesion: 0.13
Nodes (32): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+24 more)

### Community 25 - "Camera Viewport Controls"
Cohesion: 0.14
Nodes (13): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+5 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Materials & Cell Telemetry"
Cohesion: 0.10
Nodes (37): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon() (+29 more)

### Community 28 - "Pages Build Preview Config"
Cohesion: 0.06
Nodes (46): agplNoticeUrls(), ALLOWED_SITE_DIRS, ALLOWED_SITE_FILES, BUILD_SHA_META_NAME, buildAgplBanner(), buildPagesSite(), checkAssetUrls(), createPreviewStoragePlugin() (+38 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (20): defaultSleep(), startOnDemandServer(), args, buildAgplBanner(), ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx (+12 more)

### Community 30 - "Probe & Diagnostic Ring Buffers"
Cohesion: 0.17
Nodes (17): Module `src/ui/bandProfile.ts`, BAND_FIELD_FILTER_RADIUS_CELLS, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState() (+9 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.15
Nodes (21): buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths(), formatUtcTimestampSlug() (+13 more)

### Community 33 - "Lesson Callout & Step Editor"
Cohesion: 0.06
Nodes (37): Module `src/ui/sanitizeHtml.ts`, Module `src/ui/storyboard.ts`, GpuRecoveryControllerDeps, syncPredictionPlacement(), GridRect, ScreenRect, LessonStep, populateAuthoringModal() (+29 more)

### Community 34 - "Browser Process & Lifecycle"
Cohesion: 0.06
Nodes (6): BrowserActionResult, BrowserSessionDeps, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 35 - "Particle State Containers"
Cohesion: 0.16
Nodes (15): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+7 more)

### Community 36 - "Experiment Presets and Scenes"
Cohesion: 0.08
Nodes (42): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), createF5SpiralScene(), createF7Scene(), Module `bench/node.ts`, Module `bench/run.ts` (+34 more)

### Community 37 - "Render Layers and Camera"
Cohesion: 0.32
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.07
Nodes (35): name, runs-on, steps, timeout-minutes, if, name, permissions, runs-on (+27 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Debt Ledger Validation"
Cohesion: 0.30
Nodes (12): addDebtRow(), checkOpenDebtGate(), closeDebtRow(), escapeDebtPipes(), findDebtSection(), isDebtSeparatorRow(), normalizeDebtText(), openDebtForPhase() (+4 more)

### Community 41 - "UI Scene Controls DOM"
Cohesion: 0.05
Nodes (49): Module `src/ui/app.ts`, setSource(), setSurroundingsTemperature(), setSwitchOpen(), applyTemperatureSliderInput(), clearDomContainer(), createElectrodeGpuUploadTracker(), DomElementLike (+41 more)

### Community 42 - "Ladder DAG and Debt Fixtures"
Cohesion: 0.11
Nodes (28): buildBootstrapPromptSection(), ALLOWED_EFFORTS, checkHandoff(), exportPhaseSlice(), formatCodeFitInstruction(), formatGoldfishPrompt(), formatHandoff(), formatPromptEnvelope() (+20 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "GPU Stage Execution Harness"
Cohesion: 0.07
Nodes (53): Module `src/webgpu/evaluators.ts`, GpuStage, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), EvaluatorContext, evaluatorContext() (+45 more)

### Community 45 - "FSFE FLA-2.0 Agreement"
Cohesion: 0.06
Nodes (30): 0\. Preamble, 1\. Definitions, 2.1 Copyright license to Us, 2.2 Moral rights, 2.3 Copyright license back to You, 2\. License grant, 3.1 Patent license, 3.2 Revocation of patent license (+22 more)

### Community 46 - "Header & Doc Exporters"
Cohesion: 0.13
Nodes (21): Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS, HEADER() (+13 more)

### Community 47 - "Fixed-Point Deposit Stage"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "Session Playback and Presets"
Cohesion: 0.07
Nodes (51): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), SimulationController, runRcPlumbingSmoke(), runSmoke(), makeController() (+43 more)

### Community 50 - "Benchmark Scenes & Device"
Cohesion: 0.14
Nodes (17): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+9 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.07
Nodes (51): Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), base64UrlToUint8Array(), clearStorageState(), computePresetHash(), decodeExperimentHash(), decodeRleBase64Url() (+43 more)

### Community 52 - "WGSL Shader Bindings and Entries"
Cohesion: 0.04
Nodes (56): Bindings of `WGSL_BONDS`, Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_FIELDS`, Bindings of `WGSL_GROUP0`, Bindings of `WGSL_PUMP`, Bindings of `WGSL_PUSH`, Bindings of `WGSL_RENDER_GRID`, Bindings of `WGSL_THERMOSTAT` (+48 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.07
Nodes (28): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+20 more)

### Community 54 - "Singlefile Lesson Export"
Cohesion: 0.14
Nodes (24): esbuild, agplNoticeUrls(), assertSelfContainedHtml(), BUILD_SHA_META_NAME, buildAgplBanner(), buildSingleFile(), BuildSingleFileOptions, BuildSingleFileResult (+16 more)

### Community 55 - "Script Test Fixtures and Rules"
Cohesion: 0.07
Nodes (26): ForbiddenImportRule, createVitestConfigResolver(), resolveMutantTimeoutMs(), ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS (+18 more)

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event Handling"
Cohesion: 0.10
Nodes (3): MockDocument, MockElement, parseHtmlIntoMockDoc()

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.21
Nodes (22): absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary(), git() (+14 more)

### Community 60 - "Session Controller Tests"
Cohesion: 0.40
Nodes (4): CI Verification Suite, FSFE Fiduciary Licence Agreement 2.0 (FLA-2.0), Contributing Guide, Architecture Summary

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.11
Nodes (18): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Canonical Lesson World Baseline, Contact-to-Wire Core Interaction Continuity (+10 more)

### Community 64 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.17
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

### Community 66 - "Boundary Damping and Thermostat"
Cohesion: 0.29
Nodes (7): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 67 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 68 - "GPU Engine Architecture Decisions"
Cohesion: 0.67
Nodes (3): ADR-0018 Explicit Solver Regime Configuration, resolveWorldSettings, SimParams._pad0 Absolute Regime Bitfield

### Community 69 - "High DPI Canvas Clamping"
Cohesion: 0.18
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 70 - "Mutation Precheck Runner"
Cohesion: 0.29
Nodes (6): MutationPatch, MutationPrecheckConfig, PrecheckMutant, PrecheckOptions, PrecheckReport, QuarantineRule

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "WebGPU Evaluators & Push"
Cohesion: 0.12
Nodes (22): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), drawPill(), drawRoundedRect(), electrodeCache (+14 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "Canvas Editing and Undo"
Cohesion: 0.06
Nodes (21): Module `src/ui/history.ts`, Module `src/ui/sessionController.ts`, discoverElectrodes(), syncElectrodesFromSourceVoltage(), ElectrodeConfig, refreshElectrodes(), refreshElectrodesFast(), applyVoltageSliderInput() (+13 more)

### Community 79 - "Lesson Presets and Export"
Cohesion: 0.18
Nodes (11): Module `src/ui/lessonExport.ts`, materialCounts(), result, ExperimentPreset, getExperimentById(), STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory() (+3 more)

### Community 80 - "System Architecture Specification"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 82 - "UI/UX Layout Specification"
Cohesion: 0.08
Nodes (13): advanceClock(), ProbeManager, DecodedDiagnostics, runFrames(), stepDrained(), advanceDcSteps(), meanFarVx(), runTier1BondsF7Job() (+5 more)

### Community 83 - "Ladder DAG and Packing"
Cohesion: 0.18
Nodes (16): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, checkMatrixDrift(), DebtMutationResult, DebtRow, DebtRowInput, extractHistoricalBaselineIds(), extractReferencedPhaseIds() (+8 more)

### Community 85 - "Module Header Audit"
Cohesion: 0.09
Nodes (15): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes() (+7 more)

### Community 86 - "HTML Sanitization and GPU Recovery"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 87 - "Workspace Event Handling"
Cohesion: 0.07
Nodes (4): MaterialPatch, BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 88 - "Lesson Contract Collection"
Cohesion: 0.24
Nodes (7): mean(), planPresetSteps(), runPsuWaveSeed(), sampleFano(), sampleSd(), summarizeLessonContracts(), buildFakeContractJobResult()

### Community 89 - "CLA Verification Tooling"
Cohesion: 0.20
Nodes (17): allowlistArray(), DEFAULT_ALLOWLIST, defaultGit(), isValidIsoDate(), normalizeHandle(), parseCliArgs(), parseSignaturesTable(), PROTECTED_PATHS (+9 more)

### Community 90 - "Field Grid Indexing Sampling"
Cohesion: 0.10
Nodes (27): Decision, Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, Module `src/sim/simState.ts`, depositCharge(), Rect (+19 more)

### Community 91 - "Canvas Brush Painter"
Cohesion: 0.14
Nodes (29): Module `src/ui/painter.ts`, ALL_BRUSHES, ALL_STAMP_IDS, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId (+21 more)

### Community 93 - "Graphify Daemon Configuration"
Cohesion: 0.11
Nodes (30): compileIgnore(), DEBOUNCE_MS, ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+22 more)

### Community 94 - "DOM Element Helpers"
Cohesion: 0.16
Nodes (7): MAX_IN_FLIGHT_GPU_FRAMES, SCOPE_LEGEND_SYNC_INTERVAL_MS, BAND_PROFILE_EMA_ALPHA, FakeLegendDocument, FakeTextElement, FakeTextNode, Slot

### Community 95 - "Project Documentation Overview"
Cohesion: 0.20
Nodes (11): Checkpoint `6.0-1`, Curriculum Geometries — RC Filters (`L12` / `L13`), Drive Contract, `f10-rc-lowpass` — `lp-zsym-L16-d8W12`, `f11-rc-highpass` — `hp-W2-L12-d14H10`, f7-silicon-temperature (L06, 70x40), f7b-extrinsic-doping (L07, 70x40), f8-pn-diode (L08, 70x40) (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "Chrome Browser Runner"
Cohesion: 0.06
Nodes (11): AcquireChromeLockDeps, ChromeLockTimeoutError, ChromeNotReadyError, LockHandle, LockMeta, PortBusyError, SessionDeps, SessionOptions (+3 more)

### Community 98 - "WGSL PCG4D RNG Module"
Cohesion: 0.18
Nodes (17): Module `bench/browser.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/ui/format.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/rngRef.ts`, Module `src/webgpu/stages/bonds.ts` (+9 more)

### Community 99 - "Elephant Pack Generator"
Cohesion: 0.09
Nodes (35): DEFAULT_PAGES_OUT_DIR, PREVIEW_BANNER_TEXT, assertLoopback127(), AUDIT_CALLOUT_PRESETS, AUDIT_LAYOUT_VIEWPORTS, clearOriginStorageOnAboutBlank(), DEFAULT_AUDIT_PRESETS, DEFAULT_VIEWPORTS (+27 more)

### Community 100 - "Project Documentation and Debt"
Cohesion: 0.10
Nodes (22): Pad-Buffered Continuous Thevenin Boundary Closure, Esirkepov Deposition and Adjoint Lorentz Force Gather, 2DEG Fermi Degeneracy Pressure Force, Nine-Stage FULL_STEP WebGPU Compute Pipeline, Electron Canvas Architecture Overview, Conservative Valence-Bond Hamiltonian, ADR-0001 to ADR-0021 Registry, docs/llms.txt Documentation and ADR Index (+14 more)

### Community 101 - "DOM Mock Elements"
Cohesion: 0.11
Nodes (3): FakeDocument, FakeElement, makeControllerDeps()

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 111 - "World Settings Modal Tests"
Cohesion: 0.13
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 112 - "RTX Chrome Contract Runner"
Cohesion: 0.08
Nodes (44): createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, connectAndPrepareTab(), AdapterInfoSummary (+36 more)

### Community 115 - "Pages Smoke Test Types"
Cohesion: 0.13
Nodes (11): CheckPagesRouteDomOptions, CheckPagesRouteDomResult, PagesRouteResult, ParsedSmokePagesArgs, RunPagesSmokeDeps, RunPagesSmokeOptions, RunPagesSmokeResult, SmokeDomResult (+3 more)

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "DOM Event & Element Helpers"
Cohesion: 0.20
Nodes (15): AGENT_KEYS, ALL_STAGES, appendAudit(), COORDINATOR_READS, expandSafeBraces(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision() (+7 more)

### Community 118 - "CDP Session Transport"
Cohesion: 0.09
Nodes (13): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, LayoutAuditCheck, LayoutAuditResult, OnDemandServerHandle, ParsedCliArgs (+5 more)

### Community 119 - "WGSL Vector Render Shader"
Cohesion: 0.20
Nodes (9): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:449`, WGSL_RENDER_PARTICLES (+1 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.16
Nodes (13): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization (+5 more)

### Community 121 - "Ladder Metadata and Dependencies"
Cohesion: 0.17
Nodes (17): appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), appendHandoffNote(), dedentBlock(), isValidPhaseId(), loadLadder(), matrixRowCells() (+9 more)

### Community 122 - "Pages Build Script Types"
Cohesion: 0.22
Nodes (7): BuildPagesSiteOptions, BuildPagesSiteResult, HeadShaInfo, ParsedBuildPagesArgs, ReleaseTagInfo, TagWorktreeHandle, VerifyPagesSiteResult

### Community 123 - "Hover Tooltip Controller"
Cohesion: 0.44
Nodes (7): initHoverTooltips(), destroy(), hideTooltip(), onDismiss(), onKeyDown(), onPointerMove(), showTooltip()

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 126 - "Third-Party License Inventory"
Cohesion: 0.25
Nodes (7): Dev & Tooling Dependency License Inventories, `repo-tools` (`.agents/tools/repo-tools/package-lock.json`) — 95 packages, Root (`package-lock.json`) — 131 packages, Runtime Bundle (`dist/app.js`), Third-Party Notices, Upstream FLA-2.0 Template License, `wgsl-tools` (`.agents/tools/wgsl-tools/package-lock.json`) — 99 packages

### Community 129 - "YAML Block Parser"
Cohesion: 0.30
Nodes (3): parseBlockYaml(), YamlBlockParser, addEntry()

### Community 130 - "WGSL Deposit Shader"
Cohesion: 0.20
Nodes (8): Per-Electrode electrodeState Target Synchronization, ADR-0019 Isotropic Grid Operators & Neutral Init, 4-Color 9-Point Mehrstellen Relaxation, ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged)

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 137 - "CLA Check Type Declarations"
Cohesion: 0.29
Nodes (6): CheckClaCliOptions, ClaCheckResult, ClaSignatureRow, GitResult, SignaturesTable, VerifyClaCheckOptions

### Community 141 - "GitHub Pages Deploy Job"
Cohesion: 0.17
Nodes (12): cancel-in-progress, group, concurrency, environment, if, name, needs, runs-on (+4 more)

### Community 144 - "GPU Diagnostics and Tests"
Cohesion: 0.08
Nodes (43): vitest, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator (+35 more)

### Community 145 - "Security Vulnerability Policy"
Cohesion: 0.40
Nodes (4): Reporting a Vulnerability, Response Timeline, Security Policy, Supported Versions

### Community 146 - "Paint Mode Mock DOM"
Cohesion: 0.14
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 147 - "Governance, Security & UI Specs"
Cohesion: 0.40
Nodes (6): Section 4 FSF/OSI Free Software Sublicensing Obligation, FSFE Fiduciary License Agreement 2.0 (FLA-2.0), FSFE FLA-2.0 Contributor Signatures Registry, Pull Request Verification & CLA Checklist, Electron Canvas Security Vulnerability Reporting Policy, Third-Party Notices & Zero-Runtime-Dependency Lockfile Audit

### Community 148 - "WebGPU Buffer and Pass Encoding"
Cohesion: 0.12
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/thermostat.ts`, FieldStage, ThermostatStage

### Community 150 - "GitHub Pages Workflow Triggers"
Cohesion: 0.25
Nodes (7): jobs, name, on, workflow_dispatch, workflow_run, types, workflows

### Community 151 - "WebGPU Pipeline and Diagnostics"
Cohesion: 0.21
Nodes (12): WGSL_PUSH, vacuumBox(), readTexturePixels(), renderUniformEnergyFlow(), addPushSnappedOwnWeight(), buildWalkableAreas(), pass(), cpuSnappedFreeWeights() (+4 more)

### Community 152 - "GitHub Pages Build Job"
Cohesion: 0.25
Nodes (8): if, name, outputs, runs-on, timeout-minutes, build, deploy_allowed, pages_enabled

### Community 153 - "Authoring Dialog DOM Mocks"
Cohesion: 0.22
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 155 - "Workflow Job Steps"
Cohesion: 0.38
Nodes (7): steps, steps, id, if, name, run, uses

### Community 157 - "Release Changelog (v2.0.0)"
Cohesion: 0.33
Nodes (5): [2.0.0] - 2026-12-24, Added, Changed, Changelog, Known Limitations and Deferred Work

### Community 159 - "Release Audit Type Declarations"
Cohesion: 0.50
Nodes (3): ReleaseAuditOptions, ReleaseAuditResult, ReleaseFinding

### Community 160 - "Workflow Permissions Config"
Cohesion: 0.33
Nodes (6): permissions, permissions, permissions, contents, id-token, pages

### Community 161 - "Workflow Action Checkout Inputs"
Cohesion: 0.33
Nodes (6): with, cache, fetch-depth, node-version, path, ref

### Community 162 - "Dawn Instance Lifetime ADR"
Cohesion: 0.29
Nodes (7): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Packed Single-Buffer Readback and Multi-Fork Dawn, Rejected Alternatives (Do Not Repeat)

### Community 164 - "Workflow Environment Variables"
Cohesion: 0.40
Nodes (5): EVENT_NAME, GH_TOKEN, HEAD_BRANCH, HEAD_SHA, env

### Community 180 - "ADR-0001 Yee-Grid FDTD"
Cohesion: 0.40
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 185 - "v2.0.0 Release Summary"
Cohesion: 0.50
Nodes (3): 14 Shipped Curriculum Presets, Single WebGPU Engine (ADR-0021), Electron Canvas v2.0.0 Release

### Community 187 - "Field & Phi Pipeline"
Cohesion: 0.17
Nodes (12): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, DEBT-17 MOSFET Channel Barrier and Depletion Droop, DEBT-18 CrossingCounter Endpoint Double-Count, DEBT-19 VoltageMap Per-Fragment Fill Rate (+4 more)

### Community 188 - "Setup and Build Documentation"
Cohesion: 0.40
Nodes (5): Building & Testing, Installation & Setup, Prerequisites, Quickstart, Running the Application

### Community 194 - "GPU Buffers and Diagnostics"
Cohesion: 0.09
Nodes (10): Module `src/webgpu/engine.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/state.ts`, StageName, FieldLayout, PadReservoirStage, GpuBuffers, GpuState (+2 more)

### Community 195 - "Package Repository Metadata"
Cohesion: 0.67
Nodes (3): repository, type, url

### Community 205 - "Tier 1 Bond Charge Seed"
Cohesion: 1.00
Nodes (3): runTier1BondsF4Seed(), leftAssemblyCharge(), meanAbsLeftCharge()

## Knowledge Gaps
- **113 isolated node(s):** `ADR-0012`, `WEBGPU_ERROR_PATTERNS`, `ADR-0020`, `ADR-0012`, `DEFAULT_VIEWPORTS` (+108 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1483 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **56 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `GPU Diagnostics and Tests` to `Browser Session Management`, `World Settings Modal`, `GPU Diagnostics Staging`, `Experiment Presets and RC Scenes`, `Lesson Physics Verification`, `Materials and Electrode Config`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Roadmap Generation Script`, `WGSL Index and Validation`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Electrode Configuration and Sync`, `Mutation Runner`, `Release Audit & CLA Gate`, `Smoothed Time Series Buffer`, `Camera Viewport Controls`, `Materials & Cell Telemetry`, `Pages Build Preview Config`, `Server Process Info`, `Lesson Callout & Step Editor`, `Particle State Containers`, `Render Layers and Camera`, `UI Scene Controls DOM`, `Ladder DAG and Debt Fixtures`, `GPU Stage Execution Harness`, `Benchmark Scenes & Device`, `Workspace State Serialization`, `Singlefile Lesson Export`, `Script Test Fixtures and Rules`, `WebGPU Shader Compilation Constants`, `WebGPU Evaluators & Push`, `Canvas Editing and Undo`, `Lesson Presets and Export`, `Module Header Audit`, `CLA Verification Tooling`, `Field Grid Indexing Sampling`, `Canvas Brush Painter`, `DOM Element Helpers`, `WGSL PCG4D RNG Module`, `Elephant Pack Generator`, `World Settings Modal Tests`, `RTX Chrome Contract Runner`, `WebGPU Pipeline and Diagnostics`?**
  _High betweenness centrality (0.159) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADR-0012`, `WEBGPU_ERROR_PATTERNS`, `ADR-0020` to the rest of the system?**
  _113 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder & Debt Tracking` be split into smaller, more focused modules?**
  _Cohesion score 0.08064516129032258 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `WGSL PCG4D RNG Module` to `World Settings Modal`, `GPU Diagnostics Staging`, `Experiment Presets and RC Scenes`, `Materials and Electrode Config`, `Roadmap Generation Script`, `WGSL Index and Validation`, `Electrode Configuration and Sync`, `Workspace Events and Overlay`, `Measurement Script Core Types`, `Smoothed Time Series Buffer`, `Camera Viewport Controls`, `Materials & Cell Telemetry`, `Probe & Diagnostic Ring Buffers`, `Lesson Callout & Step Editor`, `Particle State Containers`, `Experiment Presets and Scenes`, `Render Layers and Camera`, `UI Scene Controls DOM`, `GPU Stage Execution Harness`, `Header & Doc Exporters`, `Fixed-Point Deposit Stage`, `Benchmark Scenes & Device`, `Workspace State Serialization`, `WebGPU Shader Compilation Constants`, `WebGPU Evaluators & Push`, `Canvas Editing and Undo`, `Lesson Presets and Export`, `Ladder DAG and Packing`, `Module Header Audit`, `Field Grid Indexing Sampling`, `Canvas Brush Painter`, `Architecture Decisions and Roadmap`, `GPU Particle Push Stage`, `WebGPU Buffer and Pass Encoding`, `WebGPU Canvas Renderer`, `GPU Buffers and Diagnostics`?**
  _High betweenness centrality (0.102) - this node is a cross-community bridge._
- **Are the 37 inferred relationships involving `initApp()` (e.g. with `Context` and `Module `src/ui/app.ts``) actually correct?**
  _`initApp()` has 37 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.09243697478991597 - nodes in this community are weakly interconnected._