# Graph Report - Electron Canvas  (2026-11-06)

## Corpus Check
- 239 files · ~381,088 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2551 nodes · 7461 edges · 128 communities (108 shown, 20 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 849 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `ae3b8a85`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Brush Painting and Overlays
- Implementation Ladder Scripts
- ref_node_path
- GPU Diagnostics Staging
- bandProfile.ts
- Authoring DOM Mocks
- Engine
- WebGPU Shader Compilation Constants
- WorkspaceEventsController
- DOM Event Handling
- layout.ts
- UI Modals and Authoring
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Experiment Presets and State
- Grid Rendering Shaders
- Preset Measurement Tooling
- Material Definitions and Properties
- ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks
- Camera Viewport Navigation
- WorldSettings
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- SceneHistoryStack
- Module `src/ui/sessionController.ts`
- export-graph-docs.ts
- workspaceEvents.ts
- Graph Update Pipeline Steps
- Diagnostic Ring Buffer History
- graphify-daemon.mjs
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- WGSL Index Export Script
- export-wgsl-index.ts
- Elephant Pack Generator
- DecodedDiagnostics
- GpuSnapshot
- feasibility/scenes.ts
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- LAN Serving Protocol ADR
- psu.ts
- Known Inconsistencies & Post-Reset Backlog
- lesson-parity.test.ts
- WGSL Index Exporter
- Mur ABC Boundary Sponge
- GpuState
- appBoxPaint.test.ts
- SimulationController
- Bond Shader Bindings
- Electron Canvas — Design
- Valence Bond Architecture Decisions
- Module Contracts Index (generated)
- MockElement
- renderer.test.ts
- Architecture Specifications and Audits
- probes.ts
- browser.ts
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- headless_chrome_debug.sh
- initApp
- ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep
- materials.ts
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- gpu-parity.ts
- WGSL Common Structs
- Electrode Contact Management
- .step
- Semantic Graph Automation
- createScene
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- MODULE-CONTRACTS.md
- f2-field-before-flow.ts
- Covalent Bond Dynamics Simulation
- MaterialCode
- ref_node_url
- World Settings Modal Mock
- sessionController.ts
- Workspace State Serialization
- Canvas Viewport Coordinate Transforms
- normalPair
- MODULE-CONTRACTS.md
- tier5-adversarial.test.ts
- WebGPU Random Number Generator
- Paint Mode UI Testing
- Particle Push Compute Stage
- SimulationSession
- Teacher Callouts and Scrubbing UI
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Project Documentation Overview
- Graph Refresh Daemon Script
- parseMeasureArgs
- GpuState
- WorldSettings
- `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`
- Mutation Test Runner
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- BondStage
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- CDP Session Transport
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- Electrode Pump Compute Stage
- WebGPU Engine Stepping Pipeline
- Architecture Decision Records
- Vector Field Rendering
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- FieldStage
- DEFAULT_VIEWPORTS
- diagnostics.ts

## God Nodes (most connected - your core abstractions)
1. `Engine` - 142 edges
2. `SimulationSession` - 139 edges
3. `MaterialCode` - 104 edges
4. `vitest` - 100 edges
5. `createScene()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `initApp()` - 80 edges
8. `paintRect()` - 75 edges
9. `WebGPUEngine` - 65 edges
10. `siteMaterial()` - 62 edges

## Surprising Connections (you probably didn't know these)
- `Module `feasibility/progress.ts`` --references--> `makeProgress()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/progress.ts
- `Module `feasibility/cases/f1-ohmic-width.ts`` --references--> `createF1Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Module `feasibility/cases/f2-field-before-flow.ts`` --references--> `createF2Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **GPU-Native Diagnostic Reductions Architecture** — docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_eulerian_band_integral_ammeter [EXTRACTED 1.00]
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator [EXTRACTED 1.00]
- **Open Rule-vs-Code Contradictions Owned by PHYS Phases** — docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_global_switchopen_gate, docs_known_inconsistencies_contact_edge_localrho_threshold_split, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_0, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [EXTRACTED 1.00]
- **Phase 5 Dynamic Scene Evolution Mechanisms** — docs_ui_ux_spec_non_destructive_resizer, docs_ui_ux_spec_surgical_cell_morphing, docs_ui_ux_spec_on_rails_storyboard [EXTRACTED 1.00]
- **Phase 5 Zero-Scrollbar Shell & Safe-Frame Architecture** — docs_ui_ux_spec_zero_scrollbar_shell, docs_ui_ux_spec_teacher_drawer, docs_ui_ux_spec_hud_safe_frame [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Emergent Discrete Physical Mechanisms** — readme_no_autonomous_holes, readme_emergent_electrical_resistance, readme_emergent_self_field_inductance [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]

## Communities (128 total, 20 thin omitted)

### Community 0 - "Brush Painting and Overlays"
Cohesion: 0.21
Nodes (23): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+15 more)

### Community 1 - "Implementation Ladder Scripts"
Cohesion: 0.06
Nodes (86): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+78 more)

### Community 2 - "ref_node_path"
Cohesion: 0.12
Nodes (13): Module `src/ui/lessonExport.ts`, result, ExperimentPreset, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest, LessonManifestEntry (+5 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (56): Module `src/webgpu/layout.ts`, voltmeterSampleCount(), MATERIALS, FULL_STEP, GpuStage, StageName, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE (+48 more)

### Community 4 - "bandProfile.ts"
Cohesion: 0.19
Nodes (17): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+9 more)

### Community 5 - "Authoring DOM Mocks"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 6 - "Engine"
Cohesion: 0.11
Nodes (9): Module `src/sim/engine.ts`, Module `src/sim/rng.ts`, EnergyBreakdown, Engine, DIRS, PumpState, TEMP_E, Rng (+1 more)

### Community 7 - "WebGPU Shader Compilation Constants"
Cohesion: 0.18
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

### Community 9 - "DOM Event Handling"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (54): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+46 more)

### Community 11 - "UI Modals and Authoring"
Cohesion: 0.11
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.10
Nodes (45): ASSERTION_PATTERNS, BACKUP_DIR, buildMutatedFileContent(), classify(), cleanupLockAndBackup(), countOccurrences(), ensureBackup(), excerptAround() (+37 more)

### Community 13 - "Experiment Presets and State"
Cohesion: 0.09
Nodes (36): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, Module `src/ui/storyboard.ts`, DEFAULT_RELAX_COUPLING, StabilityReport, CanvasDiffState, mountApp (+28 more)

### Community 14 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 15 - "Preset Measurement Tooling"
Cohesion: 0.11
Nodes (35): Module `scripts/measure.ts`, Module `src/sim/materials.ts`, AppSeedRun, attachCounters(), buildChannels(), buildExtraCpuChannels(), Channel, ChannelStats (+27 more)

### Community 16 - "Material Definitions and Properties"
Cohesion: 0.15
Nodes (20): Module `src/ui/overlay.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache (+12 more)

### Community 17 - "ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks"
Cohesion: 0.09
Nodes (25): Module `bench/cpu-step.ts`, relaxDirichletPhi(), initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing() (+17 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "WorldSettings"
Cohesion: 0.15
Nodes (20): Module `feasibility/harness.ts`, Module `feasibility/types.ts`, f1Case, f2Case, f3Case, f6Case, f7Case, f8Case (+12 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.06
Nodes (36): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+28 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "SceneHistoryStack"
Cohesion: 0.09
Nodes (3): Module `src/ui/history.ts`, SceneHistoryStack, flipBatteryPolarity()

### Community 23 - "Module `src/ui/sessionController.ts`"
Cohesion: 0.11
Nodes (5): Module `src/ui/sessionController.ts`, MaterialPatch, buildGpuWarmupHooks(), GpuWarmupHookContext, resizeSceneNonDestructive()

### Community 24 - "export-graph-docs.ts"
Cohesion: 0.14
Nodes (21): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+13 more)

### Community 25 - "workspaceEvents.ts"
Cohesion: 0.17
Nodes (18): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle() (+10 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Diagnostic Ring Buffer History"
Cohesion: 0.25
Nodes (18): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+10 more)

### Community 28 - "graphify-daemon.mjs"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.23
Nodes (8): currentLans, info, isJson, getNetworkAddresses(), isPidAlive(), isServerProcessAlive(), readServerInfo(), SERVER_INFO_FILE

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.10
Nodes (18): isUnder(), validateSpec(), FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv() (+10 more)

### Community 31 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 32 - "WGSL Index Export Script"
Cohesion: 0.21
Nodes (10): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+2 more)

### Community 33 - "export-wgsl-index.ts"
Cohesion: 0.12
Nodes (23): Module `scripts/export-wgsl-index.ts`, Module `scripts/wgsl-check.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl() (+15 more)

### Community 34 - "Elephant Pack Generator"
Cohesion: 0.18
Nodes (8): assertLoopback127(), DEFAULT_VIEWPORTS, formatConsoleArgs(), parseArgs(), runCli(), runVisualCheck(), waitForAppReady(), FakeHarnessOptions

### Community 36 - "GpuSnapshot"
Cohesion: 0.17
Nodes (11): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Transition (staged), ContactSite, ElectronArrays (+3 more)

### Community 37 - "feasibility/scenes.ts"
Cohesion: 0.42
Nodes (8): Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF5HairpinScene(), createF6Scene(), createF7Scene(), createF8Scene()

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.11
Nodes (17): name, runs-on, steps, timeout-minutes, jobs, ci, name, on (+9 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.11
Nodes (13): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ribbonTransfer WorldSettings Regime Flag, ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius (+5 more)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 42 - "ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "psu.ts"
Cohesion: 0.27
Nodes (11): Module `src/sim/psu.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, ElectrodeDiscoveryResult, evaluateElectrodeVoltage() (+3 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (17): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+9 more)

### Community 46 - "lesson-parity.test.ts"
Cohesion: 0.13
Nodes (13): allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry, interactivePresets, KNOWN_GAPS, LessonParityArtifact (+5 more)

### Community 47 - "WGSL Index Exporter"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, WGSL_FIELDS

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.12
Nodes (14): ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, 4-Cell Quadratic Outer Bz Sponge, Rejected Alternatives (Do Not Repeat), ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits (+6 more)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "appBoxPaint.test.ts"
Cohesion: 0.07
Nodes (35): Capacitive Insulated Gate Detection & Exclusion, CPU Deterministic Reference Engine, Curated 12-Lesson Curriculum Presets, Data Flow & Execution Pipeline, Electron Canvas Architecture Document, Dual-Axis DSO Oscilloscope & Directed Probes, Emergent Field-Effect Gating & MOSFET Channel Inversion, Exact Discrete Charge Conservation via Esirkepov (+27 more)

### Community 51 - "SimulationController"
Cohesion: 0.15
Nodes (4): replayLessonSteps(), SimulationController, makeController(), runSingleReplay()

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.12
Nodes (15): Bindings of `WGSL_GROUP0`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES`, Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_BOND_HELPERS` — `src/webgpu/stages/bonds.ts:25` (+7 more)

### Community 53 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 55 - "Module Contracts Index (generated)"
Cohesion: 0.10
Nodes (20): Module `bench/browser.ts`, Module Contracts Index (generated), Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts`, Module `feasibility/cases/f7-silicon-temperature.ts` (+12 more)

### Community 56 - "MockElement"
Cohesion: 0.14
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 57 - "renderer.test.ts"
Cohesion: 0.14
Nodes (19): Perceptual Poynting Vector Field Tone Mapping, Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility (+11 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "probes.ts"
Cohesion: 0.10
Nodes (21): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, AMMETER_PALETTE, clamp(), computeAveragedSeries(), computeLatestAveragedValue() (+13 more)

### Community 60 - "browser.ts"
Cohesion: 0.12
Nodes (24): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+16 more)

### Community 61 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "headless_chrome_debug.sh"
Cohesion: 0.17
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 65 - "materials.ts"
Cohesion: 0.34
Nodes (11): Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, MaterialOverrides, withMaterialOverrides(), applySetArg(), CliOptions, getEngineCommit(), getEngineDirty() (+3 more)

### Community 66 - "ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping"
Cohesion: 0.29
Nodes (7): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 67 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 68 - "measure.ts"
Cohesion: 0.22
Nodes (8): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Light Courant Condition c*dt*sqrt(2)/dx <= 1, Non-Relativistic Bound v_max <= 0.1c, Rejected Alternatives (Do Not Repeat), Rejected: Electrostatic Poisson-Only Solver

### Community 69 - "High DPI Canvas Clamping"
Cohesion: 0.18
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 70 - "gpu-parity.ts"
Cohesion: 0.16
Nodes (13): Module `feasibility/gpu-parity.ts`, countFreeInRect(), getAdapterString(), GpuParityResult, main(), ParityObservable, runF1Observable(), runF7Observable() (+5 more)

### Community 71 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 72 - "Electrode Contact Management"
Cohesion: 0.08
Nodes (20): First-Principles Neutral Ohmic Contact Recirculator, Module `src/sim/pump.ts`, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Canonical Nuclear Reaction Force & Coincidence Guard (+12 more)

### Community 73 - ".step"
Cohesion: 0.18
Nodes (15): runWarmup(), runWarmup(), runWarmup(), f4Case, runCapacitor(), runWarmup(), f5Case, InductorSeedResult (+7 more)

### Community 74 - "Semantic Graph Automation"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 75 - "createScene"
Cohesion: 0.12
Nodes (39): regionTemperature(), MAX_FREE_ELECTRON_SPEED, createScene(), paintRect(), Scene, applyLangevinThermostat(), CANONICAL_LESSON_WORLD, checkStability() (+31 more)

### Community 76 - "ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "MODULE-CONTRACTS.md"
Cohesion: 0.12
Nodes (5): ADR-0005: Holes as Valence Bond Vacancies, ADR-0008: Deterministic AtomicMin Bond Arbitration, ADR-0009: Pseudopotential Grid Matching, ADR-0010: Inelastic Wall Restitution & Phonon Drag, ADR-0013: Spatial Band Ammeter Averaging

### Community 78 - "f2-field-before-flow.ts"
Cohesion: 0.44
Nodes (9): Module `feasibility/analysis.ts`, detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd() (+1 more)

### Community 79 - "Covalent Bond Dynamics Simulation"
Cohesion: 0.09
Nodes (57): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/scene.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX() (+49 more)

### Community 80 - "MaterialCode"
Cohesion: 0.07
Nodes (26): vitest, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator (+18 more)

### Community 81 - "ref_node_url"
Cohesion: 0.24
Nodes (10): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+2 more)

### Community 82 - "World Settings Modal Mock"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 83 - "sessionController.ts"
Cohesion: 0.16
Nodes (15): ElectrodeConfig, LessonStep, CanvasSnapshot, DEFAULT_SCOPE_RING_CAPACITY, Probe, baselineCache, CanvasDivergence, CanvasDivergenceResult (+7 more)

### Community 84 - "Workspace State Serialization"
Cohesion: 0.12
Nodes (29): Module `src/ui/app.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), getStepBaseline(), base64UrlToUint8Array(), clearStorageState(), computePresetHash() (+21 more)

### Community 85 - "Canvas Viewport Coordinate Transforms"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 86 - "normalPair"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 87 - "MODULE-CONTRACTS.md"
Cohesion: 0.25
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 88 - "tier5-adversarial.test.ts"
Cohesion: 0.28
Nodes (8): EDGE_EPS, AmmeterProbe, evaluateProbe(), VoltmeterProbe, evalGpuProbes(), runB1aCase(), runB1bCase(), runB2Case()

### Community 89 - "WebGPU Random Number Generator"
Cohesion: 0.35
Nodes (10): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+2 more)

### Community 90 - "Paint Mode UI Testing"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 91 - "Particle Push Compute Stage"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`, WGSL_PUSH

### Community 92 - "SimulationSession"
Cohesion: 0.09
Nodes (9): GridRect, ExperimentUIProfile, PredictionQuestion, AuthoringAppLike, populateAuthoringModal(), getCanvasDivergence(), phasesMatch(), probesMatch() (+1 more)

### Community 93 - "Teacher Callouts and Scrubbing UI"
Cohesion: 0.27
Nodes (4): ScreenRect, LayoutProbeBadgesOptions, CalloutPlacementInput, StoryboardUI

### Community 94 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 95 - "Project Documentation Overview"
Cohesion: 0.12
Nodes (17): AI Agents & Contributing Guidelines, Architecture & Documentation Map, Architecture Summary, Building & Testing, Classroom LAN Serving & Offline Sharing, CPU Reference Engine, Curated Lessons Curriculum, Electron Canvas (+9 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 97 - "parseMeasureArgs"
Cohesion: 0.33
Nodes (11): parseCoords(), parseMaterial(), parseMaterialName(), parseMeasureArgs(), parseNumber(), parseNumberList(), parsePaint(), parseSeeds() (+3 more)

### Community 98 - "GpuState"
Cohesion: 0.12
Nodes (8): 2DEG Fermi Degeneracy Pressure Force, Module `src/webgpu/stages/push.ts`, fieldLayout, SimParamsValues, DepositStage, PumpStage, PushStage, GpuState

### Community 100 - "`WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, WGSL_DEPOSIT

### Community 101 - "Mutation Test Runner"
Cohesion: 0.40
Nodes (4): Classification, MutantStatus, MutationPatch, VitestRunResult

### Community 116 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 119 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 123 - "WebGPU Engine Stepping Pipeline"
Cohesion: 0.09
Nodes (7): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, WebGPUEngine, GpuProbeDef, applySnapshot(), buildPumpAux(), GpuBuffers

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 125 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 129 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 132 - "FieldStage"
Cohesion: 0.10
Nodes (12): ADR-0017: GPU-Native Diagnostics & CPU Lockstep Retirement, Retained Roles of CPU Reference Engine, Non-Blocking Double-Buffered Staging Ring, Eulerian Band-Integral Ammeter Reduction, GPU-Native Autonomous Diagnostic Reductions, Live GPU Interior Phi Preservation via Pinned Buffer, Voltmeter Closed-Switch Branch Predicate & Sample Count, WebGPU Compute Diagnostics & Zero-Readback Engine (+4 more)

### Community 143 - "diagnostics.ts"
Cohesion: 0.08
Nodes (36): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/field.ts`, Functions of `WGSL_THERMOSTAT`, depositCharge(), depositCurrent(), depositRibbonTransfer() (+28 more)

## Knowledge Gaps
- **62 isolated node(s):** `/bin/bash`, `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum` (+57 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 841 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `Brush Painting and Overlays`, `Implementation Ladder Scripts`, `ref_node_path`, `GPU Diagnostics Staging`, `bandProfile.ts`, `FieldStage`, `Engine`, `WebGPU Shader Compilation Constants`, `DOM Event Handling`, `Experiment Presets and State`, `diagnostics.ts`, `Preset Measurement Tooling`, `ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks`, `Camera Viewport Navigation`, `WorldSettings`, `Material Definitions and Properties`, `SceneHistoryStack`, `Module `src/ui/sessionController.ts``, `export-graph-docs.ts`, `workspaceEvents.ts`, `Diagnostic Ring Buffer History`, `export-wgsl-index.ts`, `feasibility/scenes.ts`, `psu.ts`, `renderer.test.ts`, `probes.ts`, `browser.ts`, `materials.ts`, `gpu-parity.ts`, `Electrode Contact Management`, `MODULE-CONTRACTS.md`, `f2-field-before-flow.ts`, `Covalent Bond Dynamics Simulation`, `ref_node_url`, `Workspace State Serialization`, `normalPair`, `WebGPU Random Number Generator`, `GpuState`, `WorldSettings`, `WebGPU Engine Stepping Pipeline`?**
  _High betweenness centrality (0.163) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `Engine` (e.g. with `Consequences & Invariants` and `Decision`) actually correct?**
  _`Engine` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `/bin/bash`, `PATH`, `ADR-0012` to the rest of the system?**
  _62 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Implementation Ladder Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.06466916354556804 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `Engine` to `GPU Diagnostics Staging`, `bandProfile.ts`, `Experiment Presets and State`, `Preset Measurement Tooling`, `diagnostics.ts`, `WorldSettings`, `SceneHistoryStack`, `Module `src/ui/sessionController.ts``, `Diagnostic Ring Buffer History`, `DecodedDiagnostics`, `GpuSnapshot`, `appBoxPaint.test.ts`, `SimulationController`, `renderer.test.ts`, `probes.ts`, `browser.ts`, `gpu-parity.ts`, `Electrode Contact Management`, `.step`, `createScene`, `f2-field-before-flow.ts`, `Covalent Bond Dynamics Simulation`, `MaterialCode`, `sessionController.ts`, `tier5-adversarial.test.ts`, `SimulationSession`, `Project Documentation Overview`, `GpuState`, `WorldSettings`, `.getGateVoltage`, `WebGPU Engine Stepping Pipeline`?**
  _High betweenness centrality (0.127) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `ref_node_path` be split into smaller, more focused modules?**
  _Cohesion score 0.12 - nodes in this community are weakly interconnected._