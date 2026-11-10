# Graph Report - Electron Canvas  (2026-11-10)

## Corpus Check
- 222 files · ~369,960 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2593 nodes · 7100 edges · 157 communities (107 shown, 50 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 772 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `b3a294c2`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- ladder.ts
- Probe and Tool Interaction
- experiments.ts
- layout.ts
- export-graph-docs.ts
- Lesson Physics Verification
- initApp
- Chrome Process Locking
- WorkspaceEventsController
- Camera Viewport Navigation
- layout.ts
- vitest
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- renderer.ts
- Simulation Session Runtime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- MaterialCode
- mutation-precheck.mjs
- app.ts
- scene.ts
- 4. Subsystem Invariants & Core Constraints
- Scene
- measure.ts
- WebGPU Physical Evaluators
- SimulationSession
- WGSL Common Structs
- Graph Update Pipeline Steps
- UI Canvas Painter
- Graphify Environment Constants
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Valence Hole Model Architecture
- strings.ts
- Agent Repo Tools Registry
- Electrode Overlay Rendering
- probes.ts
- UI Modals and Authoring
- advanceClock
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- Canvas Viewport Coordinate Transforms
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- MaterialCode
- LAN Serving Protocol ADR
- Ladder Workflow CLI
- Known Inconsistencies & Post-Reset Backlog
- browser.ts
- Module `src/webgpu/engine.ts`
- Mur ABC Boundary Sponge
- GpuState
- psu.ts
- sessionController.ts
- Bond Shader Bindings
- Simulation Goals and Principles
- Elephant Pack Generator
- MockButton
- MockElement
- MockElement
- Architecture Specifications and Audits
- Audit Artifact Generation
- graph-semantic.mjs
- Dual-Engine Lockstep ADR
- ADR-0019 Poisson Relaxation Architecture
- initApp
- GpuState
- createComputePipelines
- Boundary Damping and Thermostat
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- Mutation Precheck Runner
- experiments.ts
- Authoring DOM Mocks
- tier1-fermi.test.ts
- WGSL Syntax Validation
- Rng
- Gaussian Band Ammeter ADR
- GPU Diagnostic Reductions ADR
- materials.ts
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- BondStage
- .buildEngine
- `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`
- sessionController.ts
- camera.ts
- `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25`
- measure.test.ts
- Emergent Solid-State Physics
- measure-core.ts
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- CONFIG
- runAppMeasurement
- Project Documentation Overview
- Graph Refresh Daemon Script
- Chrome Browser Runner
- WGSL Bond Freeing Shader
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- FieldStage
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
- StoryboardUI
- CDP Session Transport
- Architecture Decisions and Roadmap
- Electrode Pump Compute Stage
- Grid Rendering Shaders
- Architecture Decision Records
- Legacy Damped Wall & Core Radius Regime Fallback
- Portability & Publication Backlog
- Capacitive Insulated Gate
- Curated Curriculum Presets and Authoring
- `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`
- Goldfish Review Guards
- Solver Regime Configuration ADR
- Esirkepov Charge Deposition ADR
- Absorbing Boundary Conditions ADR
- GPU Snapshot Evaluators
- DEFAULT_VIEWPORTS
- Light Courant Condition
- Discrete Charge Continuity
- Voltage-Scaled Recirculation Window
- Conduction Electron Delocalization
- 4-Cell Outer Magnetic Sponge
- resolveWorldSettings Helper
- WGSL Charge Deposition Stage
- LLM Preset Catalog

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
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Context` --references--> `initApp()`  [INFERRED]
  docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md → src/ui/app.ts
- `Module `src/ui/camera.ts`` --references--> `CameraState`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/camera.ts
- `Module `src/ui/camera.ts`` --references--> `GridPointResult`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/camera.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`
- 3-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/simState.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Emergent Physics Simulation Pipeline** — docs_architecture_webgpu_compute_pipeline, docs_architecture_esirkepov_deposition, docs_architecture_neutral_ohmic_recirculator [EXTRACTED 1.00]
- **GPU-Only Architecture Migration** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_adr_0021_gpu_only_architecture_and_cpu_solver_retirement, docs_architecture_system_overview, readme_single_webgpu_engine [EXTRACTED 1.00]
- **Headless GPU Lifetime and Session Isolation** — docs_adr_0012_dawn_headless_webgpu_lifetime_pinning_and_sequential_readbacks_adr_0012_pin_headless_dawn_instance_lifetime_and_sequence_staging_readbacks, tests_gpu_helpers_device_gettestdevice, scripts_gpu_session_withchromesession [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Simulation Verification Strategy** — docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_verification_oracle_hierarchy, docs_adr_0021_gpu_only_architecture_and_cpu_solver_retirement_two_tier_testing, docs_architecture_snapshot_evaluators [EXTRACTED 1.00]
- **Zero-Readback Diagnostic Pipeline** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_amendment_october_2026 [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Architecture** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (157 total, 50 thin omitted)

### Community 0 - "ladder.ts"
Cohesion: 0.05
Nodes (107): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+99 more)

### Community 1 - "Probe and Tool Interaction"
Cohesion: 0.17
Nodes (18): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle() (+10 more)

### Community 2 - "experiments.ts"
Cohesion: 0.13
Nodes (11): result, STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifestEntry, session(), createWorldSettingsMockDoc() (+3 more)

### Community 3 - "layout.ts"
Cohesion: 0.07
Nodes (53): BondTopology, voltmeterSampleCount(), COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, fieldLayout (+45 more)

### Community 4 - "export-graph-docs.ts"
Cohesion: 0.05
Nodes (60): ADR-0020, Module `scripts/audit-headers.ts`, Module `scripts/export-graph-docs.ts`, Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding (+52 more)

### Community 5 - "Lesson Physics Verification"
Cohesion: 0.09
Nodes (29): AdapterInfoSummary, BOUNDED_VOLTMETER_LABELS, ChannelContractSummary, CollectLessonContractsOptions, EDGE_DENSITY_PRESET_IDS, EdgeDensityContractSummary, InductorTransientSummary, LessonContractsArtifact (+21 more)

### Community 6 - "initApp"
Cohesion: 0.07
Nodes (15): Module `src/ui/sessionController.ts`, initApp(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues() (+7 more)

### Community 7 - "Chrome Process Locking"
Cohesion: 0.10
Nodes (23): acquireChromeLock(), ADAPTERS, cdpCall(), CHROME_ADAPTERS, chromeArguments(), ChromeLockTimeoutError, ChromeNotReadyError, cleanupStack (+15 more)

### Community 9 - "Camera Viewport Navigation"
Cohesion: 0.19
Nodes (6): Module `src/ui/camera.ts`, clampVal(), computeSafeRect(), fitZoomForRect(), ViewportCamera, StoryboardCallbacks

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (53): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+45 more)

### Community 11 - "vitest"
Cohesion: 0.12
Nodes (21): vitest, buildSimState(), CANONICAL_LESSON_WORLD, FULL_STEP, WebGPUEngine, WGSL_FIELDS, WGSL_RENDER_GRID, getTestDevice() (+13 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "renderer.ts"
Cohesion: 0.35
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 14 - "Simulation Session Runtime"
Cohesion: 0.13
Nodes (18): replayLessonSteps(), runAppSeed(), resetMaterialsToDefault(), evaluateProbe(), SimulationController, measureL02Current(), measureL03NeckCurrent(), ADR-0021 (+10 more)

### Community 15 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 16 - "MaterialCode"
Cohesion: 0.08
Nodes (44): Module `src/sim/diagnostics.ts`, Module `src/sim/scene.ts`, CrossingCounter, Rect, regionTemperature(), voltageBetween(), MaterialCode, Acceptor (+36 more)

### Community 17 - "mutation-precheck.mjs"
Cohesion: 0.12
Nodes (25): ALL_CHECKS, buildMutatedFileContent(), countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S, isUnder() (+17 more)

### Community 18 - "app.ts"
Cohesion: 0.12
Nodes (28): ADR-0017, Module `src/ui/modals.ts`, Module `src/ui/storyboard.ts`, CanvasDiffState, mountApp, applyAuthoringModal(), applyWorldSettingsModal(), closeAuthoringModal() (+20 more)

### Community 19 - "scene.ts"
Cohesion: 0.16
Nodes (26): Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon(), populate() (+18 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.04
Nodes (47): scripts, audit:export, bench:node, bench:serve, build, build:app, debug:chrome, elephant:agy (+39 more)

### Community 22 - "measure.ts"
Cohesion: 0.20
Nodes (18): Module `scripts/measure.ts`, createDefaultTransport(), BrowserRunnerOptions, bundleBrowserEntry(), fmt(), formatMeasureReport(), MEASURE_USAGE, MeasureOptions (+10 more)

### Community 23 - "WebGPU Physical Evaluators"
Cohesion: 0.11
Nodes (29): Module `src/webgpu/evaluators.ts`, ElectronBoundState, Bound, Free, Inactive, continuityResidual(), corePairEnergy(), evaluatorContext (+21 more)

### Community 24 - "SimulationSession"
Cohesion: 0.07
Nodes (6): GridRect, populateAuthoringModal(), getCanvasDivergence(), phasesMatch(), probesMatch(), SimulationSession

### Community 25 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "UI Canvas Painter"
Cohesion: 0.17
Nodes (26): Module `src/ui/painter.ts`, OverlayRenderState, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId (+18 more)

### Community 28 - "Graphify Environment Constants"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.14
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.08
Nodes (24): ForbiddenImportRule, CONFIG, ALL, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup() (+16 more)

### Community 31 - "Valence Hole Model Architecture"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "strings.ts"
Cohesion: 0.25
Nodes (7): TooltipExplanation, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability

### Community 33 - "Agent Repo Tools Registry"
Cohesion: 0.08
Nodes (15): appendAudit(), FORBIDDEN_STEMS, FREE_TEXT_ARGS, goldfishDecision(), hookCall(), isOwnSpill(), ladderTool(), main() (+7 more)

### Community 34 - "Electrode Overlay Rendering"
Cohesion: 0.18
Nodes (17): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+9 more)

### Community 35 - "probes.ts"
Cohesion: 0.05
Nodes (59): Module `src/ui/bandProfile.ts`, Module `src/ui/probes.ts`, Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Functions of `WGSL_PUSH`, Functions of `WGSL_THERMOSTAT`, Struct `ParticlePV` (in `WGSL_PUSH`) (+51 more)

### Community 36 - "UI Modals and Authoring"
Cohesion: 0.08
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 37 - "advanceClock"
Cohesion: 0.23
Nodes (3): advanceClock(), evalGpuProbes(), evalGpuProbes()

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.10
Nodes (22): name, runs-on, steps, timeout-minutes, name, runs-on, steps, timeout-minutes (+14 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.33
Nodes (6): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "MaterialCode"
Cohesion: 0.11
Nodes (25): Decision, Module `src/sim/deposit.ts`, Module `src/sim/poisson.ts`, Module `src/sim/setupGrid.ts`, Module `src/sim/simState.ts`, Module `src/sim/world.ts`, depositCharge(), gaussError() (+17 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "Ladder Workflow CLI"
Cohesion: 0.17
Nodes (11): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Transition (staged), 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code (+3 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.28
Nodes (8): ADR-0007: Fixed-Point Integer Atomics in WGSL, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, CHARGE_SCALE = 2^17, Consequences & Invariants, Context, Decision, FORCE_SCALE = 2^16, Rejected Alternatives (Do Not Repeat)

### Community 46 - "browser.ts"
Cohesion: 0.08
Nodes (40): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+32 more)

### Community 47 - "Module `src/webgpu/engine.ts`"
Cohesion: 0.11
Nodes (14): Module `src/webgpu/engine.ts`, Module `src/webgpu/layout.ts`, Module `src/webgpu/state.ts`, contactBoundaryEdges(), StageName, defaultRegimeOf(), packElectrons(), packNuclei() (+6 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "psu.ts"
Cohesion: 0.13
Nodes (16): Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, BoundaryEdge, DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, evaluateElectrodeVoltage(), isConductionNeighbor() (+8 more)

### Community 51 - "sessionController.ts"
Cohesion: 0.13
Nodes (28): Module `src/ui/app.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), getExperimentById(), base64UrlToUint8Array(), clearStorageState(), computePresetHash() (+20 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.12
Nodes (16): Bindings of `WGSL_FIELDS`, Constants of `WGSL_RNG`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIELDS`, Functions of `WGSL_FIXED`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR` (+8 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.06
Nodes (37): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+29 more)

### Community 54 - "Elephant Pack Generator"
Cohesion: 0.14
Nodes (15): assertLoopback127(), DEFAULT_VIEWPORTS, defaultProbeUrl(), defaultSleep(), formatConsoleArgs(), parseArgs(), REPO_ROOT, runCli() (+7 more)

### Community 55 - "MockButton"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 56 - "MockElement"
Cohesion: 0.22
Nodes (9): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+1 more)

### Community 57 - "MockElement"
Cohesion: 0.08
Nodes (17): Module `src/ui/tooltips.ts`, hasClosest(), HOVER_TOOLTIP_DELAY_MS, HoverTooltipController, initHoverTooltips(), destroy(), hideTooltip(), onDismiss() (+9 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "Audit Artifact Generation"
Cohesion: 0.19
Nodes (22): Container `#center-column`, absolute(), compactFieldLabel(), CONFIG, cutLine(), fileSection(), findingBlocks(), gateSummary() (+14 more)

### Community 60 - "graph-semantic.mjs"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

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
Cohesion: 0.08
Nodes (11): Module `src/webgpu/renderer.ts`, Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, CanvasRenderer, DepositStage, PumpStage (+3 more)

### Community 65 - "createComputePipelines"
Cohesion: 0.17
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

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

### Community 71 - "experiments.ts"
Cohesion: 0.24
Nodes (12): Module `src/ui/experiments.ts`, Module `src/ui/lessonExport.ts`, buildF1Scene(), buildF9MosfetScene(), CellPatch, ElectrodeStepOverride, ExperimentDefinition, ExperimentPreset (+4 more)

### Community 72 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 73 - "tier1-fermi.test.ts"
Cohesion: 0.14
Nodes (12): GpuStage, WGSL_PUSH, applySnapshot(), vacuumBox(), addPushSnappedOwnWeight(), buildWalkableAreas(), cpuSnappedFreeWeights(), measureGaussian() (+4 more)

### Community 74 - "WGSL Syntax Validation"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 76 - "Gaussian Band Ammeter ADR"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "GPU Diagnostic Reductions ADR"
Cohesion: 0.12
Nodes (15): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (November 2026) — Documentation Audit, Amendment (November 2026) — CPU Solver Retirement, Amendment (November 2026) — One-Shot Live-State Read Before Lesson Patch, Amendment (November 2026) — One Probe Estimator and Settled Diagnostics, Amendment (November 2026) — Voltmeter Branch Predicate and Sample Count, Amendment (October 2026), Consequences & Invariants (+7 more)

### Community 78 - "materials.ts"
Cohesion: 0.27
Nodes (7): DEFAULT_MATERIALS, MATERIALS, LessonManifest, ensureMaterialEditorDOM(), MATERIAL_EDITOR_LABELS, MaterialEditorAppLike, syncMaterialEditorUI()

### Community 79 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 82 - "`WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`"
Cohesion: 0.20
Nodes (9): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`, WGSL_RENDER_PARTICLES (+1 more)

### Community 83 - "sessionController.ts"
Cohesion: 0.11
Nodes (27): Material, MaterialPatch, ElectrodeConfig, Scene, getGateVoltage(), setSource(), setSurroundingsTemperature(), setSwitchOpen() (+19 more)

### Community 84 - "camera.ts"
Cohesion: 0.19
Nodes (9): CameraAnimation, CameraState, CanvasRect, GridPointResult, gridToScreen(), MAX_ZOOM, MIN_ZOOM, screenToGrid() (+1 more)

### Community 85 - "`WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25`"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_BOND_HELPERS`, `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25`, WGSL_BOND_HELPERS

### Community 86 - "measure.test.ts"
Cohesion: 0.25
Nodes (3): isConductorMaterialCode(), isSemiconductorMaterialCode(), stringifyWithNonFinite()

### Community 87 - "Emergent Solid-State Physics"
Cohesion: 0.67
Nodes (3): Emergent Solid-State & Semiconductor Physics, Conservative Bond Capture & Hopping Dynamics, Emergent Solid-State Physics

### Community 88 - "measure-core.ts"
Cohesion: 0.14
Nodes (28): Module `scripts/measure-core.ts`, AppMeasureContext, AppSeedRun, ChannelStats, ComboReport, EdgeStats, EncodedNonFiniteToken, MATERIAL_BY_NAME (+20 more)

### Community 89 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 93 - "runAppMeasurement"
Cohesion: 0.40
Nodes (5): getAdapterInfo(), getAdapterString(), mean(), resolveMeasureContext(), runAppMeasurement()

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

### Community 99 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 101 - "Dawn Headless Instance Management"
Cohesion: 0.22
Nodes (6): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Amendment (November 2026) — On-Demand Chrome Session Backend, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 102 - "WGSL Tools MCP Config"
Cohesion: 0.67
Nodes (3): /bin/bash, repo-tools, wgsl-tools

### Community 115 - "Verification and Oracle Hierarchy"
Cohesion: 0.50
Nodes (3): Two-Tier Test Strategy, Open Physics Gaps & Verification Targets, Tier 2 Lesson Classification

### Community 116 - "Architecture Decisions and Docs"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "StoryboardUI"
Cohesion: 0.27
Nodes (4): ScreenRect, LayoutProbeBadgesOptions, CalloutPlacementInput, StoryboardUI

### Community 118 - "CDP Session Transport"
Cohesion: 0.10
Nodes (11): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, OnDemandServerHandle, ParsedCliArgs, ReadinessState, Viewport (+3 more)

### Community 120 - "Architecture Decisions and Roadmap"
Cohesion: 0.39
Nodes (3): ADR-0013: Spatial Band Ammeter Averaging, Electron Canvas System Architecture, Electron Canvas LLM Context Index

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 122 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 130 - "`WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`"
Cohesion: 0.67
Nodes (3): Bindings of `WGSL_GROUP0`, Functions of `WGSL_GROUP0`, `WGSL_GROUP0` — `src/webgpu/wgsl/common.ts:122`

### Community 134 - "Solver Regime Configuration ADR"
Cohesion: 0.33
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 135 - "Esirkepov Charge Deposition ADR"
Cohesion: 0.40
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 136 - "Absorbing Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 138 - "GPU Snapshot Evaluators"
Cohesion: 0.11
Nodes (14): Fermi Degeneracy Oracle, GPU Snapshot Evaluators, Retained TypeScript Schema and Setup Layer, Curated Curriculum Presets & Lesson Authoring, Dual-Axis DSO Oscilloscope & Diagnostics, Exact Discrete Esirkepov Charge Conservation, 2DEG Fermi Degeneracy Pressure Force, Module Topology & System Boundaries (+6 more)

### Community 165 - "WGSL Charge Deposition Stage"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:19`, WGSL_DEPOSIT

## Knowledge Gaps
- **80 isolated node(s):** `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum`, `Metal` (+75 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 937 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **50 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `ladder.ts`, `Probe and Tool Interaction`, `experiments.ts`, `layout.ts`, `export-graph-docs.ts`, `Lesson Physics Verification`, `Chrome Process Locking`, `renderer.ts`, `Simulation Session Runtime`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `MaterialCode`, `scene.ts`, `WebGPU Physical Evaluators`, `UI Canvas Painter`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `strings.ts`, `Agent Repo Tools Registry`, `Electrode Overlay Rendering`, `probes.ts`, `MaterialCode`, `browser.ts`, `psu.ts`, `sessionController.ts`, `Elephant Pack Generator`, `MockElement`, `createComputePipelines`, `tier1-fermi.test.ts`, `Rng`, `materials.ts`, `sessionController.ts`, `camera.ts`, `measure.test.ts`?**
  _High betweenness centrality (0.120) - this node is a cross-community bridge._
- **Are the 5 inferred relationships involving `SimulationSession` (e.g. with `Module `src/ui/app.ts`` and `Module `src/ui/materialEditor.ts``) actually correct?**
  _`SimulationSession` has 5 INFERRED edges - model-reasoned connections that need verification._
- **What connects `PATH`, `ADR-0012`, `ADR-0012` to the rest of the system?**
  _80 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05292792792792793 - nodes in this community are weakly interconnected._
- **Why does `Module Contracts Index (generated)` connect `browser.ts` to `ladder.ts`, `Probe and Tool Interaction`, `export-graph-docs.ts`, `initApp`, `Camera Viewport Navigation`, `renderer.ts`, `MaterialCode`, `app.ts`, `scene.ts`, `Scene`, `measure.ts`, `WebGPU Physical Evaluators`, `UI Canvas Painter`, `Electrode Overlay Rendering`, `probes.ts`, `MaterialCode`, `Module `src/webgpu/engine.ts``, `psu.ts`, `sessionController.ts`, `MockElement`, `GpuState`, `createComputePipelines`, `experiments.ts`, `Rng`, `BondStage`, `measure-core.ts`, `FieldStage`, `Architecture Decisions and Roadmap`?**
  _High betweenness centrality (0.115) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `Module `src/sim/materials.ts`` and `Module `src/ui/sessionController.ts``) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `experiments.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.13230769230769232 - nodes in this community are weakly interconnected._