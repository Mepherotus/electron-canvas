# Graph Report - Electron Canvas  (2026-12-24)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 3460 nodes · 9573 edges · 179 communities (131 shown, 48 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 1016 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `67199f44`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Browser Session Management
- Lesson Authoring & Metadata UI
- GPU Diagnostics Staging
- Lesson & Storyboard Index
- Lesson Physics Verification
- Render Layers And Uniforms
- Chrome Process Locking
- Agent Repo Tools Registry
- Roadmap Generation Script
- layout.ts
- RTX Contract Pool Runner
- Mutation Runner Config
- Graph Docs & WGSL Export
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- WebGPUEngine
- GpuState
- Mutation Runner
- main
- 4. Subsystem Invariants & Core Constraints
- Release Audit & CLA Gate
- DecodedDiagnostics
- RTX Chrome Contract Runner
- graphify-daemon.mjs
- DepositStage
- Graph Update Pipeline Steps
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:817`
- Pages Build Preview Config
- Server Process Info
- WGSL Check Script
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- Mutation Runner Lock Cleanup
- Browser Process & Lifecycle
- WebGPU Evaluators & Push
- simState.ts
- Singlefile Lesson Export
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Painter Brush Footprint Tools
- MaterialCode
- Workspace Pointer Event Arbiter
- LAN Serving Protocol ADR
- renderer.ts
- FSFE FLA-2.0 Agreement
- Curriculum Circuit Geometries
- PushStage
- Mur ABC Boundary Sponge
- Electron Canvas Docs Index (llms.txt)
- Electrode Discovery & PSU Drive
- Workspace State Serialization
- WGSL Shader Index (generated)
- Simulation Goals and Principles
- Elephant Pack Scaffolding
- Script Test Fixtures
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- check-cla.mjs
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
- smoke-pages.mjs
- Mutation Runner Tests
- DEFAULT_SHARE_OUT_DIR
- exportPhaseSlice
- WGSL Index Exporter
- BROWSER_SESSION_FILE
- GPU Bond Compute Stage
- Header Audit Script
- Workspace Event Handling
- WebGPU Benchmarks and Device
- Session Controller & HUD
- Electron Canvas Architecture
- diagnostics.ts
- CONFIG
- Ladder Debt Ledger CLI
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- Browser Session Management
- Elephant Pack Generator
- WGSL Index Exporter
- .applyLessonStep
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- WGSL PCG4D RNG Module
- Subsystem Invariants & Physics
- post-commit
- Pages Smoke Test Types
- Architecture Decisions and Docs
- Lesson Callout & Step Editor
- CDP Session Transport
- FieldStage
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- sessionController.test.ts
- Paint Mode DOM Mocks
- Architecture Decision Records
- World Settings Mock Dialog
- Third-Party License Inventory
- Scope Legend and Colors
- MockElement
- YAML Block Parser
- WGSL Deposit Shader
- Goldfish Review Guards
- GPU Engine Architecture Decisions
- Diagnostic Staging and Voltmeter
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- CLA Check Type Declarations
- Pages Build Script Types
- DEFAULT_VIEWPORTS
- Probe & Diagnostic Ring Buffers
- GitHub Pages Deploy Job
- DEFAULT_CONTROL_TIMEOUT_MS
- GPU Diagnostics and Tests
- Security Vulnerability Policy
- Ladder Configuration Constants
- Governance, Security & UI Specs
- Consequences & Invariants
- GitHub Pages Workflow Triggers
- Lesson Authoring and Editing
- GitHub Pages Build Job
- WGSL Thermostat Shader Index
- AUDIT_LAYOUT_VIEWPORTS
- Workflow Job Steps
- DEFAULT_AUDIT_PRESETS
- Release Changelog (v2.0.0)
- Contributing & CLA Guidelines
- Release Audit Type Declarations
- Workflow Permissions Config
- Workflow Action Checkout Inputs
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
- WGSL Bond Shader Index
- Thevenin Bridge & Pad Reservoir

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
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Module `src/webgpu/stages/bonds.ts`` --references--> `BondStage`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/webgpu/stages/bonds.ts
- `Rejected Alternatives (Do Not Repeat)` --references--> `GpuSnapshot`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/webgpu/state.ts
- `Module `scripts/export-lessons.ts`` --references--> `exportAllLessonsToDirectory()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/lessonExport.ts
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomics [EXTRACTED 0.95]
- **Relativistic Kinematics and Thermodynamics Framework** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_relativistic_electron_kinematics, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_dunkel_hanggi_thermostat [EXTRACTED 0.95]
- **Curriculum Block B and RC Filter Geometries** — docs_curriculum_geometries_f10_rc_lowpass_lp_zsym_l16_d8w12, docs_curriculum_geometries_f11_rc_highpass_hp_w2_l12_d14h10, docs_curriculum_geometries_f7_silicon_temperature, docs_curriculum_geometries_f7b_extrinsic_doping, docs_curriculum_geometries_f8_pn_diode [EXTRACTED 1.00]
- **First-Principles 4-Phase Refactoring Pillars** — docs_first_principles_roadmap_langevin_thermostat, docs_first_principles_roadmap_contact_core_continuity, docs_first_principles_roadmap_gaussian_ammeter_band, docs_first_principles_roadmap_material_table_model, docs_first_principles_roadmap_canonical_lesson_world [EXTRACTED 1.00]
- **REL-0 AGPL-3.0-only and FSFE FLA-2.0 Governance Suite** — cla_fsfe_fla_2_0, cla_signatures_registry, github_pull_request_template_pr_checklist, third_party_notices_license_inventory, security_vulnerability_policy [EXTRACTED 1.00]
- **AC Drive Differential Phase and Line-Integral Voltmeter Gauge** — docs_adr_0017_ac_voltmeter_line_integral_gauge [INFERRED 0.85]
- **Dawn Multi-Fork and RTX Verification Architecture** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_packed_readback, docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_chrome_backend, docs_architecture_verification_harness [INFERRED 0.95]

## Communities (179 total, 48 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.08
Nodes (29): ALLOWED_STATUSES, canonicalizeMetadataModel(), checkForbiddenImports(), ContractRole, DEBT_HEADER, DEBT_STATUSES, formatOneHopSummary(), formatOpenDebtSection() (+21 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.09
Nodes (21): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+13 more)

### Community 2 - "Lesson Authoring & Metadata UI"
Cohesion: 0.08
Nodes (39): Module `src/ui/modals.ts`, Module `src/ui/storyboard.ts`, checkStability(), CanvasDiffState, markAppReady(), mountApp, PredictionCardElement, PredictionContainerElement (+31 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (67): Module `src/webgpu/layout.ts`, Module `src/webgpu/state.ts`, BondTopology, SimState, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE (+59 more)

### Community 4 - "Lesson & Storyboard Index"
Cohesion: 0.08
Nodes (25): Lesson `f10-rc-lowpass` — 11. RC Low-Pass Filter, Lesson `f11-rc-highpass` — 12. RC High-Pass Filter & Edge Detector, Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick (+17 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.02
Nodes (116): AdapterInfoSummary, getAdapterInfo(), getAdapterString(), assertObjectIsEqual(), BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, collectLessonContracts() (+108 more)

### Community 6 - "Render Layers And Uniforms"
Cohesion: 0.13
Nodes (15): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+7 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (38): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+30 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (13): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+5 more)

### Community 9 - "Roadmap Generation Script"
Cohesion: 0.12
Nodes (34): Module `scripts/roadmap.ts`, CONFIG, LadderDocument, PhaseNode, AggregateStats, collectValidationErrors(), computeStats(), countBucketBoxes() (+26 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (56): Container `#agpl-source-notice`, Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container` (+48 more)

### Community 11 - "RTX Contract Pool Runner"
Cohesion: 0.09
Nodes (44): Module `scripts/measure.ts`, assertLoopback127(), createDefaultTransport(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, connectAndPrepareTab() (+36 more)

### Community 12 - "Mutation Runner Config"
Cohesion: 0.08
Nodes (51): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+43 more)

### Community 13 - "Graph Docs & WGSL Export"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.10
Nodes (44): runAppSeed(), resetMaterialsToDefault(), resolveWorldSettings(), getExperimentById(), evaluateProbe(), SimulationController, runRcPlumbingSmoke(), runSmoke() (+36 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.11
Nodes (23): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+15 more)

### Community 16 - "WebGPUEngine"
Cohesion: 0.08
Nodes (27): Module `src/webgpu/engine.ts`, GpuStage, StageName, WebGPUEngine, evalGpuProbes(), runF8Drift(), measureGaussian(), measureVarianceY() (+19 more)

### Community 17 - "GpuState"
Cohesion: 0.13
Nodes (6): Module `src/webgpu/renderer.ts`, Module `src/webgpu/stages/thermostat.ts`, CanvasRenderer, PadReservoirStage, ThermostatStage, GpuState

### Community 18 - "Mutation Runner"
Cohesion: 0.10
Nodes (30): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+22 more)

### Community 19 - "main"
Cohesion: 0.14
Nodes (21): appendHandoffNote(), applyCustomStatus(), applyDoneStatus(), checkHandoff(), checkMutationGate(), checkMutationReport(), findPhaseOrExit(), gitSrcStatus() (+13 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.03
Nodes (58): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+50 more)

### Community 21 - "Release Audit & CLA Gate"
Cohesion: 0.08
Nodes (23): ALLOWED_LOCK_LICENSES, CLA_FLA_HASHES, collectFiles(), findText(), HOME_PATH_RE, isAllowedHomePath(), lineAt(), LOCAL_USERNAME_RE (+15 more)

### Community 22 - "DecodedDiagnostics"
Cohesion: 0.24
Nodes (4): advanceClock(), buildGpuWarmupHooks(), DecodedDiagnostics, runFrames()

### Community 23 - "RTX Chrome Contract Runner"
Cohesion: 0.13
Nodes (31): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, isConductorMaterialCode() (+23 more)

### Community 24 - "graphify-daemon.mjs"
Cohesion: 0.06
Nodes (62): AGY_PROMPT(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW, log() (+54 more)

### Community 25 - "DepositStage"
Cohesion: 0.13
Nodes (10): Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+2 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:817`"
Cohesion: 0.07
Nodes (28): Bindings of `WGSL_RENDER_GRID`, Bindings of `WGSL_RENDER_PARTICLES`, Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_PARTICLES` (+20 more)

### Community 28 - "Pages Build Preview Config"
Cohesion: 0.06
Nodes (45): agplNoticeUrls(), ALLOWED_SITE_DIRS, ALLOWED_SITE_FILES, BUILD_SHA_META_NAME, buildAgplBanner(), buildPagesSite(), checkAssetUrls(), createPreviewStoragePlugin() (+37 more)

### Community 29 - "Server Process Info"
Cohesion: 0.14
Nodes (18): args, buildAgplBanner(), ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy() (+10 more)

### Community 30 - "WGSL Check Script"
Cohesion: 0.17
Nodes (16): Module `scripts/wgsl-check.ts`, collectWgslModules(), main(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets() (+8 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.15
Nodes (30): buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+22 more)

### Community 33 - "Mutation Runner Lock Cleanup"
Cohesion: 0.15
Nodes (22): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+14 more)

### Community 35 - "WebGPU Evaluators & Push"
Cohesion: 0.11
Nodes (36): Module `src/webgpu/evaluators.ts`, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), evaluatorContext, fermiEnergy(), fermiSiteDeficitTs() (+28 more)

### Community 36 - "simState.ts"
Cohesion: 0.09
Nodes (31): Decision, Module `src/sim/deposit.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, Module `src/webgpu/wgsl/common.ts`, depositCharge() (+23 more)

### Community 37 - "Singlefile Lesson Export"
Cohesion: 0.14
Nodes (24): esbuild, agplNoticeUrls(), assertSelfContainedHtml(), BUILD_SHA_META_NAME, buildAgplBanner(), buildSingleFile(), BuildSingleFileOptions, BuildSingleFileResult (+16 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.07
Nodes (35): name, runs-on, steps, timeout-minutes, if, name, permissions, runs-on (+27 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Painter Brush Footprint Tools"
Cohesion: 0.19
Nodes (24): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+16 more)

### Community 41 - "MaterialCode"
Cohesion: 0.10
Nodes (21): Module `src/sim/materials.ts`, DEFAULT_MATERIALS, Material, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus (+13 more)

### Community 42 - "Workspace Pointer Event Arbiter"
Cohesion: 0.17
Nodes (17): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode (+9 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "renderer.ts"
Cohesion: 0.35
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 45 - "FSFE FLA-2.0 Agreement"
Cohesion: 0.11
Nodes (19): 0\. Preamble, 1\. Definitions, 2.1 Copyright license to Us, 2.2 Moral rights, 2.3 Copyright license back to You, 2\. License grant, 3.1 Patent license, 3.2 Revocation of patent license (+11 more)

### Community 47 - "PushStage"
Cohesion: 0.20
Nodes (4): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/push.ts`, PushStage

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "Electron Canvas Docs Index (llms.txt)"
Cohesion: 0.17
Nodes (12): 2DEG Fermi Degeneracy Pressure Force, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, Curated Curriculum Presets (STAGE1_EXPERIMENTS) (+4 more)

### Community 50 - "Electrode Discovery & PSU Drive"
Cohesion: 0.14
Nodes (23): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap(), DiscoveredElectrode (+15 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.07
Nodes (52): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, syncWorldParams(), resolveLoadedSession(), resolveStartupSession(), ExperimentPreset, STAGE1_EXPERIMENTS (+44 more)

### Community 52 - "WGSL Shader Index (generated)"
Cohesion: 0.05
Nodes (37): Bindings of `WGSL_BONDS`, Bindings of `WGSL_FIELDS`, Bindings of `WGSL_GROUP0`, Constants of `WGSL_BOND_HELPERS`, Constants of `WGSL_STRUCTS`, Entry points of `WGSL_BONDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_BOND_HELPERS` (+29 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.07
Nodes (28): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+20 more)

### Community 54 - "Elephant Pack Scaffolding"
Cohesion: 0.25
Nodes (15): Module `scripts/elephant-pack.ts`, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), checkMatrixDrift(), extractHistoricalBaselineIds(), extractReferencedPhaseIds(), findUnresolvedTokens() (+7 more)

### Community 55 - "Script Test Fixtures"
Cohesion: 0.08
Nodes (23): ForbiddenImportRule, createVitestConfigResolver(), resolveMutantTimeoutMs(), ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS (+15 more)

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
Nodes (24): Container `#center-column`, Container `#dialog-why-world`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks() (+16 more)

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

### Community 64 - "check-cla.mjs"
Cohesion: 0.20
Nodes (17): allowlistArray(), DEFAULT_ALLOWLIST, defaultGit(), isValidIsoDate(), normalizeHandle(), parseCliArgs(), parseSignaturesTable(), PROTECTED_PATHS (+9 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.16
Nodes (16): Module `src/webgpu/compile.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0 (+8 more)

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
Cohesion: 0.12
Nodes (31): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, addProperVel2D(), buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon() (+23 more)

### Community 79 - "smoke-pages.mjs"
Cohesion: 0.16
Nodes (14): DEFAULT_PAGES_OUT_DIR, PREVIEW_BANNER_TEXT, waitForAppReady(), checkPagesRouteDom(), formatConsoleArgs(), isInsideSite(), MIME_TYPES, parseSmokePagesArgs() (+6 more)

### Community 82 - "exportPhaseSlice"
Cohesion: 0.22
Nodes (14): exportPhaseSlice(), formatCodeFitInstruction(), formatGoldfishPrompt(), formatPromptEnvelope(), formatSliceEnvelope(), goldfishPromptRelPath(), handoffRelPath(), loadGoldfishContract() (+6 more)

### Community 83 - "WGSL Index Exporter"
Cohesion: 0.21
Nodes (12): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT, SRC_DIR (+4 more)

### Community 86 - "Header Audit Script"
Cohesion: 0.33
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 87 - "Workspace Event Handling"
Cohesion: 0.09
Nodes (4): MaterialPatch, BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 88 - "WebGPU Benchmarks and Device"
Cohesion: 0.12
Nodes (20): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+12 more)

### Community 89 - "Session Controller & HUD"
Cohesion: 0.05
Nodes (40): Module `src/ui/app.ts`, Module `src/ui/format.ts`, applyTemperatureSliderInput(), initApp(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing() (+32 more)

### Community 90 - "Electron Canvas Architecture"
Cohesion: 0.11
Nodes (20): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Packed Single-Buffer Readback and Multi-Fork Dawn, Rejected Alternatives (Do Not Repeat), Pad-Buffered Continuous Thevenin Boundary Closure (+12 more)

### Community 91 - "diagnostics.ts"
Cohesion: 0.17
Nodes (13): getAdapterString(), runBenchmark(), createF5SpiralScene(), createF7Scene(), Module `bench/scenes.ts`, Module `src/sim/diagnostics.ts`, CrossingCounter, Rect (+5 more)

### Community 93 - "Ladder Debt Ledger CLI"
Cohesion: 0.22
Nodes (17): Module `scripts/ladder.ts`, addDebtRow(), checkOpenDebtGate(), closeDebtRow(), DebtMutationResult, DebtRow, DebtRowInput, escapeDebtPipes() (+9 more)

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

### Community 98 - "Browser Session Management"
Cohesion: 0.20
Nodes (5): BrowserActionResult, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 99 - "Elephant Pack Generator"
Cohesion: 0.13
Nodes (20): AUDIT_CALLOUT_PRESETS, AUDIT_LAYOUT_VIEWPORTS, clearOriginStorageOnAboutBlank(), DEFAULT_AUDIT_PRESETS, DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), evaluateAuditExpression() (+12 more)

### Community 100 - "WGSL Index Exporter"
Cohesion: 0.09
Nodes (22): 14 Shipped Curriculum Presets, Single WebGPU Engine (ADR-0021), Electron Canvas v2.0.0 Release, CI Verification Suite, FSFE Fiduciary Licence Agreement 2.0 (FLA-2.0), Contributing Guide, GNU AGPL-3.0-only License, AI Agents & Contributing Guidelines (+14 more)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 111 - "WGSL PCG4D RNG Module"
Cohesion: 0.18
Nodes (17): Module `bench/browser.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/rngRef.ts`, Module `src/webgpu/stages/bonds.ts` (+9 more)

### Community 112 - "Subsystem Invariants & Physics"
Cohesion: 0.25
Nodes (8): 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope, 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, 4. Subsystem Invariants & Core Constraints

### Community 115 - "Pages Smoke Test Types"
Cohesion: 0.13
Nodes (11): CheckPagesRouteDomOptions, CheckPagesRouteDomResult, PagesRouteResult, ParsedSmokePagesArgs, RunPagesSmokeDeps, RunPagesSmokeOptions, RunPagesSmokeResult, SmokeDomResult (+3 more)

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Lesson Callout & Step Editor"
Cohesion: 0.18
Nodes (6): GridRect, ScreenRect, LessonStep, NonDestructiveResizeResult, CalloutPlacementInput, StoryboardUI

### Community 118 - "CDP Session Transport"
Cohesion: 0.09
Nodes (13): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, LayoutAuditCheck, LayoutAuditResult, OnDemandServerHandle, ParsedCliArgs (+5 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.12
Nodes (19): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization (+11 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:20`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "sessionController.test.ts"
Cohesion: 0.25
Nodes (4): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), ADR-0012

### Community 123 - "Paint Mode DOM Mocks"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "World Settings Mock Dialog"
Cohesion: 0.14
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 126 - "Third-Party License Inventory"
Cohesion: 0.25
Nodes (7): Dev & Tooling Dependency License Inventories, `repo-tools` (`.agents/tools/repo-tools/package-lock.json`) — 95 packages, Root (`package-lock.json`) — 131 packages, Runtime Bundle (`dist/app.js`), Third-Party Notices, Upstream FLA-2.0 Template License, `wgsl-tools` (`.agents/tools/wgsl-tools/package-lock.json`) — 99 packages

### Community 128 - "MockElement"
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

### Community 137 - "CLA Check Type Declarations"
Cohesion: 0.29
Nodes (6): CheckClaCliOptions, ClaCheckResult, ClaSignatureRow, GitResult, SignaturesTable, VerifyClaCheckOptions

### Community 138 - "Pages Build Script Types"
Cohesion: 0.22
Nodes (7): BuildPagesSiteOptions, BuildPagesSiteResult, HeadShaInfo, ParsedBuildPagesArgs, ReleaseTagInfo, TagWorktreeHandle, VerifyPagesSiteResult

### Community 140 - "Probe & Diagnostic Ring Buffers"
Cohesion: 0.06
Nodes (44): Module `src/ui/bandProfile.ts`, Module `src/ui/probes.ts`, Functions of `WGSL_THERMOSTAT`, lineCurrent(), sampleJx(), sampleJy(), effectiveOffset(), BAND_PROFILE_EMA_ALPHA (+36 more)

### Community 141 - "GitHub Pages Deploy Job"
Cohesion: 0.17
Nodes (12): cancel-in-progress, group, concurrency, environment, if, name, needs, runs-on (+4 more)

### Community 144 - "GPU Diagnostics and Tests"
Cohesion: 0.06
Nodes (71): Module `src/sim/scene.ts`, vitest, createScene(), materialAt(), paintRect(), buildSimState(), CANONICAL_LESSON_WORLD, buildF1LoopScene() (+63 more)

### Community 145 - "Security Vulnerability Policy"
Cohesion: 0.40
Nodes (4): Reporting a Vulnerability, Response Timeline, Security Policy, Supported Versions

### Community 146 - "Ladder Configuration Constants"
Cohesion: 0.13
Nodes (19): ALLOWED_EFFORTS, dedentBlock(), formatBriefEnvelope(), formatHandoff(), formatWorkerCloseout(), handoffFingerprint(), LADDER_INDEX_REL, LADDER_PHASES_REL (+11 more)

### Community 147 - "Governance, Security & UI Specs"
Cohesion: 0.48
Nodes (6): Section 4 FSF/OSI Free Software Sublicensing Obligation, FSFE Fiduciary License Agreement 2.0 (FLA-2.0), FSFE FLA-2.0 Contributor Signatures Registry, Pull Request Verification & CLA Checklist, Electron Canvas Security Vulnerability Reporting Policy, Third-Party Notices & Zero-Runtime-Dependency Lockfile Audit

### Community 150 - "GitHub Pages Workflow Triggers"
Cohesion: 0.25
Nodes (7): jobs, name, on, workflow_dispatch, workflow_run, types, workflows

### Community 151 - "Lesson Authoring and Editing"
Cohesion: 0.06
Nodes (9): Module `src/ui/history.ts`, Module `src/ui/sessionController.ts`, ElectrodeConfig, CanvasSnapshot, SceneHistoryStack, Probe, flipBatteryPolarity(), resizeSceneNonDestructive() (+1 more)

### Community 152 - "GitHub Pages Build Job"
Cohesion: 0.25
Nodes (8): if, name, outputs, runs-on, timeout-minutes, build, deploy_allowed, pages_enabled

### Community 153 - "WGSL Thermostat Shader Index"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:21`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 155 - "Workflow Job Steps"
Cohesion: 0.38
Nodes (7): steps, steps, id, if, name, run, uses

### Community 157 - "Release Changelog (v2.0.0)"
Cohesion: 0.33
Nodes (5): [2.0.0] - 2026-12-24, Added, Changed, Changelog, Known Limitations and Deferred Work

### Community 158 - "Contributing & CLA Guidelines"
Cohesion: 0.14
Nodes (11): Fiduciary License Agreement 2.0, Individual Contributor Exclusive License Agreement, Contributor License Agreement Signatures (FSFE FLA-2.0), Contributing to Electron Canvas, Contributor License Agreement (FSFE FLA-2.0), Human and AI Contributor Guidelines, Local Setup, Verification (+3 more)

### Community 159 - "Release Audit Type Declarations"
Cohesion: 0.50
Nodes (3): ReleaseAuditOptions, ReleaseAuditResult, ReleaseFinding

### Community 160 - "Workflow Permissions Config"
Cohesion: 0.33
Nodes (6): permissions, permissions, permissions, contents, id-token, pages

### Community 161 - "Workflow Action Checkout Inputs"
Cohesion: 0.33
Nodes (6): with, cache, fetch-depth, node-version, path, ref

### Community 164 - "Workflow Environment Variables"
Cohesion: 0.40
Nodes (5): EVENT_NAME, GH_TOKEN, HEAD_BRANCH, HEAD_SHA, env

### Community 181 - "WGSL Bond Shader Index"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:19`, WGSL_DEPOSIT

## Knowledge Gaps
- **102 isolated node(s):** `ADR-0012`, `WEBGPU_ERROR_PATTERNS`, `ADR-0020`, `DEFAULT_VIEWPORTS`, `DEFAULT_CONTROL_TIMEOUT_MS` (+97 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1305 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **48 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `GPU Diagnostics and Tests` to `Browser Session Management`, `Lesson Authoring & Metadata UI`, `GPU Diagnostics Staging`, `Lesson Physics Verification`, `Render Layers And Uniforms`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Roadmap Generation Script`, `RTX Contract Pool Runner`, `Probe & Diagnostic Ring Buffers`, `Graph Docs & WGSL Export`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Ladder Configuration Constants`, `Mutation Runner`, `Release Audit & CLA Gate`, `Pages Build Preview Config`, `Server Process Info`, `WGSL Check Script`, `Mutation Runner Lock Cleanup`, `WebGPU Evaluators & Push`, `simState.ts`, `Singlefile Lesson Export`, `Painter Brush Footprint Tools`, `MaterialCode`, `Workspace Pointer Event Arbiter`, `renderer.ts`, `Electrode Discovery & PSU Drive`, `Workspace State Serialization`, `Script Test Fixtures`, `DOM Event & Element Helpers`, `check-cla.mjs`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `Materials And RNG Setup`, `Header Audit Script`, `WebGPU Benchmarks and Device`, `Session Controller & HUD`, `diagnostics.ts`, `Elephant Pack Generator`, `WGSL PCG4D RNG Module`, `sessionController.test.ts`, `World Settings Mock Dialog`?**
  _High betweenness centrality (0.171) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `ADR-0012`, `WEBGPU_ERROR_PATTERNS`, `ADR-0020` to the rest of the system?**
  _102 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08266129032258064 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `WGSL PCG4D RNG Module` to `Lesson Authoring & Metadata UI`, `GPU Diagnostics Staging`, `Render Layers And Uniforms`, `Roadmap Generation Script`, `RTX Contract Pool Runner`, `Probe & Diagnostic Ring Buffers`, `Graph Docs & WGSL Export`, `GPU Diagnostics and Tests`, `WebGPUEngine`, `GpuState`, `RTX Chrome Contract Runner`, `Lesson Authoring and Editing`, `DepositStage`, `WGSL Check Script`, `Mutation Runner Lock Cleanup`, `WebGPU Evaluators & Push`, `simState.ts`, `Painter Brush Footprint Tools`, `MaterialCode`, `Workspace Pointer Event Arbiter`, `renderer.ts`, `PushStage`, `Electrode Discovery & PSU Drive`, `Workspace State Serialization`, `Elephant Pack Scaffolding`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `World Settings and Experiments`, `Materials And RNG Setup`, `WGSL Index Exporter`, `Header Audit Script`, `WebGPU Benchmarks and Device`, `Session Controller & HUD`, `diagnostics.ts`, `Ladder Debt Ledger CLI`, `FieldStage`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.085) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.09243697478991597 - nodes in this community are weakly interconnected._