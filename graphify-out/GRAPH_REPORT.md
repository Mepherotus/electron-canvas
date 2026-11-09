# Graph Report - Electron Canvas  (2026-11-09)

## Corpus Check
- 243 files · ~404,046 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2698 nodes · 7675 edges · 165 communities (110 shown, 55 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 815 edges (avg confidence: 0.92)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `0f6343c3`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Ladder DAG Validation
- GPU State Buffer Management
- Semantic Graph Automation
- GPU Diagnostics Staging
- export-graph-docs.ts
- Simulation Engine Execution
- Probe and Tool Interaction
- Stroke and History Management
- UI Canvas Painter
- Camera Viewport Navigation
- layout.ts
- ADR-0021 GPU Engine Architecture
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- gpu-session.mjs
- Simulation Playback Controller
- ref_node_path
- createScene
- UI Overlay and Probes
- Teacher Steps and Callouts
- Feasibility Benchmark Cases
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- Lesson Authoring and Experiments
- mutation-precheck.mjs
- Benchmark Scenes and Runner
- WGSL Common Structs
- Graph Update Pipeline Steps
- diagnostics.ts
- Graph Daemon Configuration
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- Electrode Voltage Controller
- repo-tools.test.ts
- WGSL Validation Tooling
- Lesson Parity Verification
- UI Modals and Authoring
- wgsl-check.ts
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- psu.ts
- LAN Serving Protocol ADR
- Ladder Workflow CLI
- Known Inconsistencies & Post-Reset Backlog
- Benchmark Measurement Reports
- Browser Benchmark UI
- Mur ABC Boundary Sponge
- GpuState
- WebGPU Physical Evaluators
- Workspace State Serialization
- Bond Shader Bindings
- Simulation Goals and Principles
- WorkspaceEventsController
- cdp-visual-check.test.ts
- MockElement
- DOM Event Management
- Architecture Specifications and Audits
- Audit Artifact Generation
- Workspace Controls and Configuration
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- Maxwell Field Grid Evolution
- WebGPU Shader Compilation Constants
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- Authoring DOM Mocks
- Electrode Contact Management
- Bond Topology and Boundaries
- WGSL Syntax Validation
- export-wgsl-index.ts
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- Lesson Guidance and Profile
- Probe Smoothing Buffer
- WebGPUEngine
- audit-headers.ts
- ADR-0021: GPU-Only Architecture and CPU Solver Retirement
- WebGPU Device Initialization
- ADR-0021 GPU-Only Architecture
- normalPair
- Diagnostic Ring Buffer History
- .buildEngine
- WGSL Charge Deposition Stage
- Vector Field Rendering
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- sessionController.ts
- CONFIG
- WGSL Bond Dynamics
- BondStage
- Project Documentation Overview
- Graph Refresh Daemon Script
- GPU Session Process Management
- WGSL Bond Freeing Shader
- Dawn Headless Instance Management
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- Verification and Oracle Hierarchy
- Architecture Decisions and Docs
- Feasibility Material Overrides
- CDP Session Transport
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Poynting Vector Field Tone Mapping
- Architecture Decision Records
- WGSL Field Evolution Stage
- Capacitive Insulated Gate
- Curated Curriculum Presets and Authoring
- Fermi Degeneracy Physics Verification
- Goldfish Review Guards
- Physical Simulation Mechanisms
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- Slowed Light Speed Yee FDTD
- GPU Snapshot Evaluators
- DEFAULT_VIEWPORTS
- Two-Tier Physics Test Strategy
- Global switchOpen Gate
- Light Courant Condition
- Discrete Charge Continuity
- Voltage-Scaled Recirculation Window
- Conduction Electron Delocalization
- 4-Cell Outer Magnetic Sponge
- resolveWorldSettings Helper
- Retained TypeScript Schema and Setup Layer
- Lossless Lesson State Sharing
- WebGPU Renderer Subsystem
- Resolved Inconsistencies October 2026
- LLM Preset Catalog
- Interactive Didactic Instruments
- Canvas Viewport Coordinate Transforms

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 139 edges
2. `vitest` - 110 edges
3. `MaterialCode` - 105 edges
4. `Engine` - 88 edges
5. `initApp()` - 86 edges
6. `Module Contracts Index (generated)` - 85 edges
7. `createScene()` - 83 edges
8. `paintRect()` - 76 edges
9. `WebGPUEngine` - 76 edges
10. `siteMaterial()` - 60 edges

## Surprising Connections (you probably didn't know these)
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Consequences & Invariants` --references--> `Engine`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/sim/engine.ts
- `Module `src/sim/thermostat.ts`` --references--> `applyLangevinThermostat()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/thermostat.ts
- `Module `feasibility/harness.ts`` --references--> `resolveWorldSettings()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/world.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Dual-Mode and Legacy Compatibility Group** — docs_known_inconsistencies_default_regime_fallback, docs_known_inconsistencies_legacy_undamped_branches, docs_known_inconsistencies_explicit_regime_flags [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Resolved Architecture and Physics Inconsistencies** — docs_known_inconsistencies_uploadphi_interior_overwrite, docs_known_inconsistencies_neutral_ohmic_contact_recirculator, docs_known_inconsistencies_conservative_bond_capture_hopping, docs_known_inconsistencies_canonical_nuclear_reaction_forces, docs_known_inconsistencies_explicit_regime_flags, docs_known_inconsistencies_inductive_flyback_damping, docs_known_inconsistencies_lesson_cellpatches_gpu_sync [EXTRACTED 1.00]
- **Zero-Readback Diagnostic Pipeline** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_amendment_october_2026 [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **GPU-Only Architecture Migration** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_adr_0021_gpu_only_architecture_and_cpu_solver_retirement, docs_architecture_single_engine_webgpu [INFERRED 0.95]
- **Simulation Verification Strategy** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_testing, docs_architecture_snapshot_evaluators [INFERRED 0.95]

## Communities (165 total, 55 thin omitted)

### Community 0 - "Ladder DAG Validation"
Cohesion: 0.05
Nodes (107): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+99 more)

### Community 1 - "GPU State Buffer Management"
Cohesion: 0.07
Nodes (11): Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/thermostat.ts`, FULL_STEP, StageName, DepositStage, FieldStage, PumpStage, PushStage (+3 more)

### Community 2 - "Semantic Graph Automation"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.07
Nodes (60): Module `src/webgpu/layout.ts`, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+52 more)

### Community 4 - "export-graph-docs.ts"
Cohesion: 0.13
Nodes (22): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+14 more)

### Community 5 - "Simulation Engine Execution"
Cohesion: 0.11
Nodes (5): Decision, Module `src/sim/engine.ts`, EnergyBreakdown, Engine, ContactSite

### Community 6 - "Probe and Tool Interaction"
Cohesion: 0.17
Nodes (19): ADR-0014, Module `src/ui/overlay.ts`, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch() (+11 more)

### Community 7 - "Stroke and History Management"
Cohesion: 0.11
Nodes (6): Module `src/ui/history.ts`, Scene, CanvasSnapshot, SceneHistoryStack, Probe, NonDestructiveResizeResult

### Community 8 - "UI Canvas Painter"
Cohesion: 0.15
Nodes (27): Module `src/ui/painter.ts`, OverlayRenderState, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId (+19 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.14
Nodes (12): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), fitZoomForRect(), GridPointResult, gridToScreen() (+4 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "ADR-0021 GPU Engine Architecture"
Cohesion: 0.09
Nodes (35): vitest, buildSimState(), setGateVoltage(), syncElectrodes(), CANONICAL_LESSON_WORLD, WGSL_FIELDS, WGSL_PUSH, WGSL_RENDER_GRID (+27 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "gpu-session.mjs"
Cohesion: 0.16
Nodes (10): ADAPTERS, cdpCall(), chromeArguments(), parseSessionArgs(), profileFor(), queryVendor(), realDeps, runSession() (+2 more)

### Community 14 - "Simulation Playback Controller"
Cohesion: 0.11
Nodes (9): Module `src/sim/materials.ts`, replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), updateMaterialSpec(), SimulationController, makeController(), runFrames() (+1 more)

### Community 15 - "ref_node_path"
Cohesion: 0.09
Nodes (14): result, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest, LessonManifestEntry, session(), createPaintModeMockDoc() (+6 more)

### Community 16 - "createScene"
Cohesion: 0.09
Nodes (51): Module `src/sim/scene.ts`, regionTemperature(), voltageBetween(), MAX_FREE_ELECTRON_SPEED, MaterialCode, Acceptor, Contact, ContactMinus (+43 more)

### Community 17 - "UI Overlay and Probes"
Cohesion: 0.17
Nodes (21): frame(), getProbeRing(), snapshotCurrentScopeForGhost(), syncScopeLegend(), computeSafeRect(), clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache() (+13 more)

### Community 18 - "Teacher Steps and Callouts"
Cohesion: 0.16
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 19 - "Feasibility Benchmark Cases"
Cohesion: 0.07
Nodes (28): Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module Contracts Index (generated), Module `feasibility/analysis.ts`, Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts` (+20 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (47): scripts, audit:export, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome (+39 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "Lesson Authoring and Experiments"
Cohesion: 0.09
Nodes (28): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, CanvasDiffState, mountApp, CellPatch, ElectrodeStepOverride, ExperimentDefinition (+20 more)

### Community 23 - "mutation-precheck.mjs"
Cohesion: 0.11
Nodes (28): ALL_CHECKS, buildMutatedFileContent(), CONFIG, countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S (+20 more)

### Community 24 - "Benchmark Scenes and Runner"
Cohesion: 0.25
Nodes (7): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), Module `bench/node.ts`, Module `bench/run.ts`, setSource()

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "diagnostics.ts"
Cohesion: 0.11
Nodes (21): Module `feasibility/cases/f3-energy-through-field.ts`, Module `feasibility/gpu-parity.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, fieldEnergyIn() (+13 more)

### Community 28 - "Graph Daemon Configuration"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.10
Nodes (20): ForbiddenImportRule, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv() (+12 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "Electrode Voltage Controller"
Cohesion: 0.11
Nodes (10): Module `src/sim/pump.ts`, Module `src/sim/rng.ts`, evaluateElectrodeVoltage(), DIRS, ElectronPump, PumpState, TEMP_E, Rng (+2 more)

### Community 33 - "repo-tools.test.ts"
Cohesion: 0.08
Nodes (15): appendAudit(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), hookCall(), isOwnSpill(), ladderTool(), main() (+7 more)

### Community 34 - "WGSL Validation Tooling"
Cohesion: 0.17
Nodes (19): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, effectiveOffset(), BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample (+11 more)

### Community 35 - "Lesson Parity Verification"
Cohesion: 0.08
Nodes (15): FeasibilityParityGap, KNOWN_GAPS, OBSERVABLE_NAMES, allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry (+7 more)

### Community 36 - "UI Modals and Authoring"
Cohesion: 0.08
Nodes (4): MaterialPatch, BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 37 - "wgsl-check.ts"
Cohesion: 0.16
Nodes (16): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl() (+8 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.11
Nodes (17): name, runs-on, steps, timeout-minutes, jobs, ci, name, on (+9 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "psu.ts"
Cohesion: 0.20
Nodes (12): Module `src/sim/psu.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, ElectrodeDiscoveryResult, isConductionNeighbor() (+4 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Ladder Workflow CLI"
Cohesion: 0.18
Nodes (11): 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, Default Regime Fallback (coreRadius > 0.3001), 2.2 Documentation Drift Resolved in the 2026-11-02 Audit, Feasibility Runner resolveWorldSettings Helper, Legacy Undamped Branches in Bond Dynamics and Pump, 2.3 Open Contradictions Between Rules and Code (+3 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "Benchmark Measurement Reports"
Cohesion: 0.12
Nodes (34): Module `scripts/measure.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, fmt(), formatMeasureReport(), main() (+26 more)

### Community 47 - "Browser Benchmark UI"
Cohesion: 0.17
Nodes (13): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+5 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "WebGPU Physical Evaluators"
Cohesion: 0.14
Nodes (20): Module `src/webgpu/evaluators.ts`, ElectronBoundState, Bound, Free, Inactive, syncWorldParams(), continuityResidual(), corePairEnergy() (+12 more)

### Community 51 - "Workspace State Serialization"
Cohesion: 0.12
Nodes (29): Module `src/ui/app.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), getStepBaseline(), base64UrlToUint8Array(), clearStorageState(), computePresetHash() (+21 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.12
Nodes (16): Bindings of `WGSL_GROUP0`, Functions of `WGSL_BOND_HELPERS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`) (+8 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 55 - "cdp-visual-check.test.ts"
Cohesion: 0.19
Nodes (8): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), FakeHarnessOptions

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "DOM Event Management"
Cohesion: 0.05
Nodes (42): Module `src/ui/layers.ts`, Module `src/ui/tooltips.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS (+34 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.19
Nodes (22): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+14 more)

### Community 60 - "Workspace Controls and Configuration"
Cohesion: 0.07
Nodes (21): getGateVoltage(), setSurroundingsTemperature(), setSwitchOpen(), initApp(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines() (+13 more)

### Community 61 - "Dual-Engine Lockstep ADR"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "ADR-0019 Poisson Relaxation Architecture"
Cohesion: 0.33
Nodes (6): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "Maxwell Field Grid Evolution"
Cohesion: 0.08
Nodes (34): Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment() (+26 more)

### Community 65 - "WebGPU Shader Compilation Constants"
Cohesion: 0.17
Nodes (17): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, FIELDS_WGSL, WGSL_PUMP, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0 (+9 more)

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

### Community 71 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 72 - "Electrode Contact Management"
Cohesion: 0.20
Nodes (10): 1. Resolved Inconsistencies (October 2026), 3. Portability & Publication Backlog, Canonical Nuclear Reaction Forces, Conservative Bond Capture and Hopping, Step-0 Uninitialized contactShielded, Explicit Regime Flags, Inductive Flyback Damping Resolution, Known Inconsistencies & Post-Reset Backlog (+2 more)

### Community 73 - "Bond Topology and Boundaries"
Cohesion: 0.11
Nodes (46): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, applyCapture(), applyFreeing(), applyHopping(), bondForces() (+38 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "export-wgsl-index.ts"
Cohesion: 0.20
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.11
Nodes (14): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (November 2026) — Documentation Audit, Amendment (November 2026) — CPU Solver Retirement, Amendment (November 2026) — One Probe Estimator and Settled Diagnostics, Amendment (November 2026) — Voltmeter Branch Predicate and Sample Count, Amendment (October 2026), Consequences & Invariants, Context (+6 more)

### Community 78 - "Lesson Guidance and Profile"
Cohesion: 0.10
Nodes (3): GridRect, LessonStep, SimulationSession

### Community 79 - "Probe Smoothing Buffer"
Cohesion: 0.08
Nodes (26): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, AMMETER_PALETTE, AmmeterProbe, clamp(), computeAveragedSeries() (+18 more)

### Community 80 - "WebGPUEngine"
Cohesion: 0.08
Nodes (16): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, SimState, GpuWarmupHookContext, SimulationControllerOptions, GpuStage, WebGPUEngine, DecodedDiagnostics (+8 more)

### Community 81 - "audit-headers.ts"
Cohesion: 0.31
Nodes (9): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+1 more)

### Community 82 - "ADR-0021: GPU-Only Architecture and CPU Solver Retirement"
Cohesion: 0.33
Nodes (6): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged), Single-Engine WebGPU Architecture

### Community 83 - "WebGPU Device Initialization"
Cohesion: 0.46
Nodes (4): main(), Module `src/webgpu/device.ts`, requestSimDevice(), WebGpuUnavailableError

### Community 85 - "normalPair"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 86 - "Diagnostic Ring Buffer History"
Cohesion: 0.27
Nodes (19): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 88 - "WGSL Charge Deposition Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 89 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 90 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 91 - "sessionController.ts"
Cohesion: 0.11
Nodes (19): Module `src/ui/sessionController.ts`, Canvas Diff & Staleness Tracking, Material, hasInsulatedGate(), baselineCache, buildGpuWarmupHooks(), CanvasDivergence, CanvasDivergenceResult (+11 more)

### Community 93 - "WGSL Bond Dynamics"
Cohesion: 0.25
Nodes (9): Module `src/webgpu/stages/bonds.ts`, Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, capturePartner(), latticeSinkPairs(), nucleusOfSiteMap() (+1 more)

### Community 95 - "Project Documentation Overview"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "GPU Session Process Management"
Cohesion: 0.18
Nodes (3): SessionDeps, SessionOptions, SessionVersion

### Community 98 - "WGSL Bond Freeing Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.17
Nodes (10): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter, Amendment (November 2026) — One-Shot Live-State Read Before Lesson Patch (+2 more)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "Feasibility Material Overrides"
Cohesion: 0.14
Nodes (6): DEFAULT_MATERIALS, MATERIALS, allResults, FeasibilityLessonGap, KNOWN_GAPS, resultsById

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.26
Nodes (5): ADR-0013: Spatial Band Ammeter Averaging, Retained TypeScript Schema and Setup, Shared Schema and Setup Layer, Electron Canvas System Overview, Electron Canvas LLM Context Index

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 123 - "Poynting Vector Field Tone Mapping"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "WGSL Field Evolution Stage"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

### Community 129 - "Fermi Degeneracy Physics Verification"
Cohesion: 0.50
Nodes (4): Fermi Degeneracy Oracle, Exact Discrete Charge Conservation, 2DEG Fermi Degeneracy Pressure Force, WebGPU Compute and Diagnostics Subsystem

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 176 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.20
Nodes (11): gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing, Teacher Drawer Column (+3 more)

## Knowledge Gaps
- **94 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+89 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 978 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **55 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `ADR-0021 GPU Engine Architecture` to `Ladder DAG Validation`, `GPU Diagnostics Staging`, `export-graph-docs.ts`, `Probe and Tool Interaction`, `UI Canvas Painter`, `Camera Viewport Navigation`, `gpu-session.mjs`, `ref_node_path`, `createScene`, `UI Overlay and Probes`, `Lesson Authoring and Experiments`, `mutation-precheck.mjs`, `diagnostics.ts`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Electrode Voltage Controller`, `repo-tools.test.ts`, `WGSL Validation Tooling`, `Lesson Parity Verification`, `wgsl-check.ts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `WebGPU Physical Evaluators`, `Workspace State Serialization`, `cdp-visual-check.test.ts`, `DOM Event Management`, `Workspace Controls and Configuration`, `Maxwell Field Grid Evolution`, `WebGPU Shader Compilation Constants`, `Bond Topology and Boundaries`, `Probe Smoothing Buffer`, `WebGPUEngine`, `audit-headers.ts`, `WebGPU Device Initialization`, `normalPair`, `Diagnostic Ring Buffer History`, `Feasibility Material Overrides`?**
  _High betweenness centrality (0.145) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _94 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Ladder DAG Validation` be split into smaller, more focused modules?**
  _Cohesion score 0.05292792792792793 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `Feasibility Benchmark Cases` to `Ladder DAG Validation`, `GPU State Buffer Management`, `GPU Diagnostics Staging`, `export-graph-docs.ts`, `Simulation Engine Execution`, `Probe and Tool Interaction`, `Stroke and History Management`, `UI Canvas Painter`, `Camera Viewport Navigation`, `Simulation Playback Controller`, `createScene`, `Teacher Steps and Callouts`, `Lesson Authoring and Experiments`, `Benchmark Scenes and Runner`, `diagnostics.ts`, `Electrode Voltage Controller`, `WGSL Validation Tooling`, `wgsl-check.ts`, `psu.ts`, `Benchmark Measurement Reports`, `WebGPU Physical Evaluators`, `Workspace State Serialization`, `DOM Event Management`, `Maxwell Field Grid Evolution`, `WebGPU Shader Compilation Constants`, `Bond Topology and Boundaries`, `export-wgsl-index.ts`, `Probe Smoothing Buffer`, `WebGPUEngine`, `audit-headers.ts`, `WebGPU Device Initialization`, `normalPair`, `Diagnostic Ring Buffer History`, `sessionController.ts`, `WGSL Bond Dynamics`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.141) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `GPU State Buffer Management` be split into smaller, more focused modules?**
  _Cohesion score 0.07373737373737374 - nodes in this community are weakly interconnected._