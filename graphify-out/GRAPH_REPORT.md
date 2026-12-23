# Graph Report - Electron Canvas  (2026-12-24)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 3436 nodes · 9543 edges · 174 communities (129 shown, 45 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 1014 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `76973517`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Browser Session Management
- siteMaterial
- GPU Diagnostics Staging
- Lesson & Storyboard Index
- Lesson Physics Verification
- Render Layers And Uniforms
- Chrome Process Locking
- Agent Repo Tools Registry
- Roadmap Generation Script
- layout.ts
- Ladder CLI And Parsing
- Mutation Runner Config
- Graph Docs & WGSL Export
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- FieldStage
- Module `src/ui/app.ts`
- Mutation Runner
- Module `scripts/ladder.ts`
- 4. Subsystem Invariants & Core Constraints
- Release Audit & CLA Gate
- renderer.ts
- measure.ts
- Semantic Graph Update Script
- WGSL Common Structs
- Graph Update Pipeline Steps
- Particle Canvas Rendering
- Pages Build Preview Config
- Server Process Info
- measure-core.ts
- Valence Hole Model Architecture
- Electron Pump & Electrodes
- validateLadder
- Browser Process & Lifecycle
- GPU Conservation Evaluators
- SetupGrid
- Singlefile Lesson Export
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- Module Contracts Index (generated)
- Render Layers Contracts
- LAN Serving Protocol ADR
- UI Scene And Controls
- FSFE FLA-2.0 Agreement
- Curriculum Circuit Geometries
- Fixed-Point Charge Deposition
- Mur ABC Boundary Sponge
- Known Inconsistencies and ADRs
- Scene
- Workspace State Serialization
- WGSL Bond Shader Index
- Simulation Goals and Principles
- Probe Ring Buffering
- mutation-runner.test.ts
- MockElement
- DOM Event & Element Helpers
- Architecture Specifications and Audits
- Audit Artifact Generation
- Goldfish Guard
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- run.ts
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
- experiments.ts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Materials And RNG Setup
- MockElement
- CanvasRenderer
- DEFAULT_SHARE_OUT_DIR
- Vector Field Rendering
- app.ts
- BROWSER_SESSION_FILE
- GPU Bond Compute Stage
- Header Audit Script
- Workspace Event Handling
- WebGPU Benchmarks and Device
- initApp
- System Architecture Overview
- CONFIG
- Tier 1 Bond Tests
- WGSL Push Shader
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- Canvas Brush Painter
- Elephant Pack Generator
- WGSL Index Exporter
- WGSL Charge Deposit Shader
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- PCG4D Random Number Generator
- Lesson Authoring Overlay
- post-commit
- Pages Smoke Test Types
- Architecture Decisions and Docs
- FakeElement
- CDP Session Transport
- Single-File Build Tooling
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Paint Mode DOM Mocks
- Architecture Decision Records
- Third-Party License Inventory
- Scope Legend and Colors
- Authoring Dialog DOM Mocks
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
- MaterialCode
- GitHub Pages Deploy Job
- DEFAULT_CONTROL_TIMEOUT_MS
- WebGPU Engine & Diagnostics
- vitest
- Security Vulnerability Policy
- Ladder CLI & Debt Tests
- Consequences & Invariants
- GitHub Pages Workflow Triggers
- Lesson Authoring and Editing
- GitHub Pages Build Job
- WGSL Thermostat Shader Index
- AUDIT_LAYOUT_VIEWPORTS
- Workflow Job Steps
- DEFAULT_AUDIT_PRESETS
- Pull Request Template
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
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts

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

## Communities (174 total, 45 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.06
Nodes (52): ALLOWED_STATUSES, appendHandoffNote(), applyCustomStatus(), applyDoneStatus(), canonicalizeMetadataModel(), checkForbiddenImports(), checkMutationGate(), checkMutationReport() (+44 more)

### Community 1 - "Browser Session Management"
Cohesion: 0.09
Nodes (21): BROWSER_LOCK_KEY, BROWSER_PROFILE, BROWSER_SESSION_FILE, browserDown(), browserStatus(), browserUp(), defaultDeps, formatStatusLines() (+13 more)

### Community 2 - "siteMaterial"
Cohesion: 0.14
Nodes (24): ADR-0014, Module `src/ui/workspaceEvents.ts`, discoverElectrodes(), isConductionNeighbor(), siteMaterial(), wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS (+16 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (60): Module `src/webgpu/layout.ts`, BondTopology, voltmeterSampleCount(), COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+52 more)

### Community 4 - "Lesson & Storyboard Index"
Cohesion: 0.08
Nodes (25): Lesson `f10-rc-lowpass` — 11. RC Low-Pass Filter, Lesson `f11-rc-highpass` — 12. RC High-Pass Filter & Edge Detector, Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Hollow-Core Coil Inductor & Magnetic Kick (+17 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.03
Nodes (111): AdapterInfoSummary, getAdapterString(), assertObjectIsEqual(), BOUNDED_VOLTMETER_LABELS, CANONICAL_BILATERAL_WORLD, ChannelContractSummary, collectLessonContracts(), CollectLessonContractsOptions (+103 more)

### Community 6 - "Render Layers And Uniforms"
Cohesion: 0.13
Nodes (13): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), fitZoomForRect(), GridPointResult, gridToScreen() (+5 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.08
Nodes (36): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+28 more)

### Community 8 - "Agent Repo Tools Registry"
Cohesion: 0.06
Nodes (12): clampPct(), parseResetsAt(), parseStatuslineRateLimits(), readRegistrySafe(), REPO_ROOT, runStatusline(), syncStatuslineQuota(), THIS_FILE (+4 more)

### Community 9 - "Roadmap Generation Script"
Cohesion: 0.13
Nodes (33): Module `scripts/roadmap.ts`, LadderDocument, PhaseNode, AggregateStats, collectValidationErrors(), computeStats(), countBucketBoxes(), escapeMermaidLabel() (+25 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (56): Container `#agpl-source-notice`, Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container` (+48 more)

### Community 11 - "Ladder CLI And Parsing"
Cohesion: 0.17
Nodes (22): GpuStage, yeeSubBoxInwardPoyntingPower(), runF8Drift(), measureGaussian(), measureVarianceY(), stepDrained(), measureSubBoxBalance(), stepDrained() (+14 more)

### Community 12 - "Mutation Runner Config"
Cohesion: 0.08
Nodes (51): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+43 more)

### Community 13 - "Graph Docs & WGSL Export"
Cohesion: 0.06
Nodes (54): ADR-0020, Module `scripts/export-graph-docs.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, webgpu@^0.6.2, webgpu, attr(), CONTRACT_SOURCE_DIRS (+46 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.13
Nodes (25): resetMaterialsToDefault(), evaluateProbe(), SimulationController, runRcPlumbingSmoke(), runSmoke(), makeController(), advanceDcSteps(), makeTier1Session() (+17 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (19): devDependencies, @colbymchenry/codegraph@^1.6.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74, license (+11 more)

### Community 16 - "FieldStage"
Cohesion: 0.14
Nodes (6): ADR-0001: 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Light Courant Stability Condition, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/thermostat.ts`, FieldStage, ThermostatStage

### Community 17 - "Module `src/ui/app.ts`"
Cohesion: 0.07
Nodes (20): Module `src/ui/app.ts`, Module `src/ui/modals.ts`, applyGridResize(), syncPopoverToActiveElectrode(), updateCanvasCursor(), updateUI(), markAppReady(), resolveLoadedSession() (+12 more)

### Community 18 - "Mutation Runner"
Cohesion: 0.10
Nodes (30): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+22 more)

### Community 19 - "Module `scripts/ladder.ts`"
Cohesion: 0.17
Nodes (28): Module `scripts/ladder.ts`, addDebtRow(), checkHandoff(), checkOpenDebtGate(), closeDebtRow(), DebtMutationResult, DebtRow, DebtRowInput (+20 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.03
Nodes (58): scripts, audit:export, bench:node, bench:serve, browser:down, browser:status, browser:up, build (+50 more)

### Community 21 - "Release Audit & CLA Gate"
Cohesion: 0.06
Nodes (40): ALLOWED_LOCK_LICENSES, CLA_FLA_HASHES, collectFiles(), findText(), HOME_PATH_RE, isAllowedHomePath(), lineAt(), LOCAL_USERNAME_RE (+32 more)

### Community 22 - "renderer.ts"
Cohesion: 0.35
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 23 - "measure.ts"
Cohesion: 0.10
Nodes (38): Module `scripts/measure.ts`, createDefaultTransport(), withChromeSession(), abortableSleep(), BrowserRunnerOptions, bundleBrowserEntry(), ChromeLessonContractsPoolOptions, connectAndPrepareTab() (+30 more)

### Community 24 - "Semantic Graph Update Script"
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
Cohesion: 0.05
Nodes (58): agplNoticeUrls(), ALLOWED_SITE_DIRS, ALLOWED_SITE_FILES, BUILD_SHA_META_NAME, buildAgplBanner(), buildPagesSite(), checkAssetUrls(), createPreviewStoragePlugin() (+50 more)

### Community 29 - "Server Process Info"
Cohesion: 0.14
Nodes (18): args, buildAgplBanner(), ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy() (+10 more)

### Community 30 - "measure-core.ts"
Cohesion: 0.08
Nodes (45): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, fmt() (+37 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electron Pump & Electrodes"
Cohesion: 0.14
Nodes (32): buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult (+24 more)

### Community 33 - "validateLadder"
Cohesion: 0.25
Nodes (15): Module `scripts/elephant-pack.ts`, appendDependencyToken(), appendDependencyTokenToLine(), appendDependencyTokenToMatrixRow(), checkMatrixDrift(), extractHistoricalBaselineIds(), extractReferencedPhaseIds(), findUnresolvedTokens() (+7 more)

### Community 34 - "Browser Process & Lifecycle"
Cohesion: 0.06
Nodes (6): BrowserActionResult, BrowserSessionDeps, BrowserSessionOptions, BrowserSessionRecord, HolderSpawnHandle, ParsedBrowserArgs

### Community 35 - "GPU Conservation Evaluators"
Cohesion: 0.10
Nodes (39): Module `src/webgpu/evaluators.ts`, assertSubBox(), continuityResidual(), corePairEnergy(), effectiveHostCodeTs(), evaluatorContext, fermiEnergy(), fermiSiteDeficitTs() (+31 more)

### Community 36 - "SetupGrid"
Cohesion: 0.21
Nodes (6): Module `src/sim/setupGrid.ts`, Module `src/ui/bandProfile.ts`, SetupGrid, BandProfileData, BandProfileState, DepletionSpan

### Community 37 - "Singlefile Lesson Export"
Cohesion: 0.20
Nodes (19): agplNoticeUrls(), assertSelfContainedHtml(), BUILD_SHA_META_NAME, buildAgplBanner(), buildSingleFile(), DEFAULT_SHARE_OUT_DIR, escapeInlineScript(), injectBuildShaMeta() (+11 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.07
Nodes (35): name, runs-on, steps, timeout-minutes, if, name, permissions, runs-on (+27 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.13
Nodes (25): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, computeSafeRect(), ScreenRect, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached() (+17 more)

### Community 41 - "Module Contracts Index (generated)"
Cohesion: 0.17
Nodes (11): Module `bench/browser.ts`, Module Contracts Index (generated), Module `scripts/export-lessons.ts`, Module `src/sim/deposit.ts`, Module `src/ui/format.ts`, Module `src/ui/materialEditor.ts`, Module `src/ui/strings.ts`, Module `src/webgpu/stages/bonds.ts` (+3 more)

### Community 42 - "Render Layers Contracts"
Cohesion: 0.14
Nodes (18): buildRcScene(), configureL04Drive(), countActiveInsulatorSlots(), createRcSession(), dftAmplitude(), l04BoundRightCount(), l04FreedSlotCount(), mean() (+10 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "UI Scene And Controls"
Cohesion: 0.17
Nodes (15): Section 4 FSF/OSI Free Software Sublicensing Obligation, FSFE Fiduciary License Agreement 2.0 (FLA-2.0), FSFE FLA-2.0 Contributor Signatures Registry, Known Inconsistencies & Structured Tech-Debt Ledger, ADR-0021 Tier 2 Lesson Contract Classification, Mechanical --audit-layout Visual Verification Contract, Two-Layer Pointer Arbitration & Coordinate Transform Contract, Width x Pointer Breakpoint Matrix & 48px Touch-Target Precedence (+7 more)

### Community 45 - "FSFE FLA-2.0 Agreement"
Cohesion: 0.08
Nodes (22): 0\. Preamble, 1\. Definitions, 2.1 Copyright license to Us, 2.2 Moral rights, 2.3 Copyright license back to You, 2\. License grant, 3.1 Patent license, 3.2 Revocation of patent license (+14 more)

### Community 47 - "Fixed-Point Charge Deposition"
Cohesion: 0.12
Nodes (11): ADR-0003: Discrete Charge Continuity via Esirkepov Deposition, Discrete Continuity Equation & Trajectory Subdivision, GPU Position Snapping 1/256, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Charge and Force Scaling Constants, Consequences & Invariants, Context, Decision (+3 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "Known Inconsistencies and ADRs"
Cohesion: 0.17
Nodes (12): 2DEG Fermi Degeneracy Pressure Force, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, Curated Curriculum Presets (STAGE1_EXPERIMENTS) (+4 more)

### Community 50 - "Scene"
Cohesion: 0.11
Nodes (26): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/world.ts`, BoundaryEdge, BranchDescriptorInfo, buildBranchWeights(), buildElectrodeDriveData(), computeElectrodeOverlap() (+18 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.09
Nodes (38): Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, result, resolveStartupSession(), ExperimentPreset, STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory() (+30 more)

### Community 52 - "WGSL Bond Shader Index"
Cohesion: 0.09
Nodes (22): Bindings of `WGSL_BONDS`, Bindings of `WGSL_GROUP0`, Constants of `WGSL_BOND_HELPERS`, Constants of `WGSL_RNG`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED` (+14 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.07
Nodes (28): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+20 more)

### Community 54 - "Probe Ring Buffering"
Cohesion: 0.12
Nodes (8): Module `src/ui/probes.ts`, computeLatestAveragedValue(), ProbeHost, ProbeManager, ProbeType, ThermometerProbe, TimeSeriesRing, runFrames()

### Community 55 - "mutation-runner.test.ts"
Cohesion: 0.09
Nodes (18): createVitestConfigResolver(), resolveMutantTimeoutMs(), FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), spawnedDaemonPids (+10 more)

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
Cohesion: 0.20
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

### Community 64 - "run.ts"
Cohesion: 0.31
Nodes (9): Window, main(), BenchOptions, BenchResult, BenchScene, getAdapterString(), runBenchmark(), Module `bench/node.ts` (+1 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.08
Nodes (25): Module `src/webgpu/compile.ts`, Module `src/webgpu/stages/pump.ts`, createComputePipelines(), getShaderModule(), SHADER_MODULE_CACHE, ShaderCompileError, DepositStage, FIELDS_WGSL (+17 more)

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

### Community 75 - "experiments.ts"
Cohesion: 0.07
Nodes (67): createF5SpiralScene(), createF7Scene(), Module `bench/scenes.ts`, Module `src/ui/experiments.ts`, createScene(), paintRect(), buildF10RcLowPassScene(), buildF11RcHighPassScene() (+59 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.40
Nodes (5): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "Materials And RNG Setup"
Cohesion: 0.09
Nodes (45): Decision, Module `src/sim/bonds.ts`, Module `src/sim/materials.ts`, Module `src/sim/morph.ts`, Module `src/sim/poisson.ts`, Module `src/sim/rng.ts`, Module `src/sim/scene.ts`, Module `src/sim/simState.ts` (+37 more)

### Community 79 - "MockElement"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 82 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:443`

### Community 83 - "app.ts"
Cohesion: 0.06
Nodes (45): DEFAULT_MATERIALS, MaterialPatch, syncElectrodesFromSourceVoltage(), ElectrodeConfig, advanceClock(), refreshElectrodes(), CanvasDiffState, mountApp (+37 more)

### Community 86 - "Header Audit Script"
Cohesion: 0.29
Nodes (8): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, codes()

### Community 87 - "Workspace Event Handling"
Cohesion: 0.09
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 88 - "WebGPU Benchmarks and Device"
Cohesion: 0.16
Nodes (14): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+6 more)

### Community 89 - "initApp"
Cohesion: 0.05
Nodes (38): getGateVoltage(), setSource(), setSurroundingsTemperature(), setSwitchOpen(), syncWorldParams(), applyTemperatureSliderInput(), initApp(), fitCameraToSafeRect() (+30 more)

### Community 90 - "System Architecture Overview"
Cohesion: 0.07
Nodes (28): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Packed Single-Buffer Readback and Multi-Fork Dawn, Rejected Alternatives (Do Not Repeat), Pad-Buffered Continuous Thevenin Boundary Closure (+20 more)

### Community 93 - "Tier 1 Bond Tests"
Cohesion: 0.29
Nodes (6): esbuild@^0.28.2, esbuild, BuildSingleFileOptions, BuildSingleFileResult, ParsedBuildSingleArgs, StampTitleOptions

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
Nodes (23): assertLoopback127(), AUDIT_CALLOUT_PRESETS, AUDIT_LAYOUT_VIEWPORTS, clearOriginStorageOnAboutBlank(), DEFAULT_AUDIT_PRESETS, DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep() (+15 more)

### Community 100 - "WGSL Index Exporter"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 101 - "WGSL Charge Deposit Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:19`, WGSL_DEPOSIT

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 111 - "PCG4D Random Number Generator"
Cohesion: 0.64
Nodes (6): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Functions of `WGSL_RNG`, normalPair(), pcg4d(), uniform01()

### Community 112 - "Lesson Authoring Overlay"
Cohesion: 0.11
Nodes (17): Module `src/ui/storyboard.ts`, syncPredictionPlacement(), GridRect, LessonCallout, LessonStep, populateAuthoringModal(), buildCalloutKeepOutRects(), CalloutPlacementResult (+9 more)

### Community 115 - "Pages Smoke Test Types"
Cohesion: 0.13
Nodes (11): CheckPagesRouteDomOptions, CheckPagesRouteDomResult, PagesRouteResult, ParsedSmokePagesArgs, RunPagesSmokeDeps, RunPagesSmokeOptions, RunPagesSmokeResult, SmokeDomResult (+3 more)

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 118 - "CDP Session Transport"
Cohesion: 0.09
Nodes (13): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, LayoutAuditCheck, LayoutAuditResult, OnDemandServerHandle, ParsedCliArgs (+5 more)

### Community 119 - "Single-File Build Tooling"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:23`, Workgroup memory of `WGSL_FIELDS`

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.13
Nodes (13): ADR-0004: 16-Ribbon Sheet Current Battery Transfer, ADR-0005 Non-Particle Holes as Bond Vacancies, Option S Conservative Valence-Bond Hamiltonian, ADR-0006: Non-Stalling PSU & Relaxed Potential, 4-Color 9-Point Mehrstellen Potential Relaxation, ADR-0008 Deterministic AtomicMin Bond Arbitration, BondStage Conservative Transition Pass Order, ADR-0009: Core Pseudopotential Grid Matching for Delocalization (+5 more)

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:20`, Workgroup memory of `WGSL_PUMP`

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.18
Nodes (10): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:15`, WGSL_RENDER_GRID (+2 more)

### Community 123 - "Paint Mode DOM Mocks"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 126 - "Third-Party License Inventory"
Cohesion: 0.25
Nodes (7): Dev & Tooling Dependency License Inventories, `repo-tools` (`.agents/tools/repo-tools/package-lock.json`) — 95 packages, Root (`package-lock.json`) — 131 packages, Runtime Bundle (`dist/app.js`), Third-Party Notices, Upstream FLA-2.0 Template License, `wgsl-tools` (`.agents/tools/wgsl-tools/package-lock.json`) — 99 packages

### Community 128 - "Authoring Dialog DOM Mocks"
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

### Community 140 - "MaterialCode"
Cohesion: 0.05
Nodes (44): Module `src/sim/diagnostics.ts`, Module `src/sim/particles.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, lineCurrent(), Rect, regionTemperature(), sampleJx() (+36 more)

### Community 141 - "GitHub Pages Deploy Job"
Cohesion: 0.17
Nodes (12): cancel-in-progress, group, concurrency, environment, if, name, needs, runs-on (+4 more)

### Community 143 - "WebGPU Engine & Diagnostics"
Cohesion: 0.08
Nodes (13): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, SimulationControllerOptions, StageName, WebGPUEngine, DecodedDiagnostics, applySnapshot(), GpuBuffers (+5 more)

### Community 144 - "vitest"
Cohesion: 0.08
Nodes (48): vitest, ElectronBoundState, Bound, Free, Inactive, buildSimState(), hasInsulatedGate(), setGateVoltage() (+40 more)

### Community 145 - "Security Vulnerability Policy"
Cohesion: 0.40
Nodes (4): Reporting a Vulnerability, Response Timeline, Security Policy, Supported Versions

### Community 146 - "Ladder CLI & Debt Tests"
Cohesion: 0.13
Nodes (22): ALLOWED_EFFORTS, dedentBlock(), exportPhaseSlice(), formatGoldfishPrompt(), formatSliceEnvelope(), goldfishPromptRelPath(), loadGoldfishContract(), loadLadder() (+14 more)

### Community 150 - "GitHub Pages Workflow Triggers"
Cohesion: 0.25
Nodes (7): jobs, name, on, workflow_dispatch, workflow_run, types, workflows

### Community 151 - "Lesson Authoring and Editing"
Cohesion: 0.07
Nodes (8): Module `src/ui/history.ts`, Module `src/ui/sessionController.ts`, computeMinStableTemperature(), ExperimentUIProfile, SceneHistoryStack, AuthoringAppLike, resizeSceneNonDestructive(), SimulationSession

### Community 152 - "GitHub Pages Build Job"
Cohesion: 0.25
Nodes (8): if, name, outputs, runs-on, timeout-minutes, build, deploy_allowed, pages_enabled

### Community 153 - "WGSL Thermostat Shader Index"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:21`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 155 - "Workflow Job Steps"
Cohesion: 0.38
Nodes (7): steps, steps, id, if, name, run, uses

### Community 158 - "Pull Request Template"
Cohesion: 0.50
Nodes (3): Checklist, Summary, Verification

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

## Knowledge Gaps
- **98 isolated node(s):** `WEBGPU_ERROR_PATTERNS`, `ADR-0020`, `ADR-0012`, `DEFAULT_VIEWPORTS`, `DEFAULT_CONTROL_TIMEOUT_MS` (+93 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 1291 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **45 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `ladder.ts`, `Browser Session Management`, `siteMaterial`, `GPU Diagnostics Staging`, `Lesson Physics Verification`, `Render Layers And Uniforms`, `Chrome Process Locking`, `Agent Repo Tools Registry`, `Roadmap Generation Script`, `MaterialCode`, `Graph Docs & WGSL Export`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `WebGPU Engine & Diagnostics`, `Module `src/ui/app.ts``, `Ladder CLI & Debt Tests`, `Mutation Runner`, `Release Audit & CLA Gate`, `renderer.ts`, `measure.ts`, `Pages Build Preview Config`, `Server Process Info`, `GPU Conservation Evaluators`, `Singlefile Lesson Export`, `Canvas Viewport Coordinate Transforms`, `Scene`, `Workspace State Serialization`, `mutation-runner.test.ts`, `DOM Event & Element Helpers`, `WebGPU Shader Compilation Constants`, `experiments.ts`, `Materials And RNG Setup`, `app.ts`, `Header Audit Script`, `WebGPU Benchmarks and Device`, `initApp`, `Canvas Brush Painter`, `Elephant Pack Generator`, `PCG4D Random Number Generator`, `Lesson Authoring Overlay`?**
  _High betweenness centrality (0.172) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `WEBGPU_ERROR_PATTERNS`, `ADR-0020`, `ADR-0012` to the rest of the system?**
  _98 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05779220779220779 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `siteMaterial`, `GPU Diagnostics Staging`, `Render Layers And Uniforms`, `Roadmap Generation Script`, `MaterialCode`, `Graph Docs & WGSL Export`, `WebGPU Engine & Diagnostics`, `FieldStage`, `Module `src/ui/app.ts``, `Module `scripts/ladder.ts``, `renderer.ts`, `measure.ts`, `Lesson Authoring and Editing`, `measure-core.ts`, `validateLadder`, `GPU Conservation Evaluators`, `SetupGrid`, `Canvas Viewport Coordinate Transforms`, `Fixed-Point Charge Deposition`, `Scene`, `Workspace State Serialization`, `Probe Ring Buffering`, `DOM Event & Element Helpers`, `run.ts`, `WebGPU Shader Compilation Constants`, `experiments.ts`, `Materials And RNG Setup`, `CanvasRenderer`, `Header Audit Script`, `WebGPU Benchmarks and Device`, `Canvas Brush Painter`, `PCG4D Random Number Generator`, `Lesson Authoring Overlay`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.105) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `Browser Session Management` be split into smaller, more focused modules?**
  _Cohesion score 0.09243697478991597 - nodes in this community are weakly interconnected._