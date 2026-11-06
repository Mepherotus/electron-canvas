# Graph Report - Electron Canvas  (2026-11-06)

## Corpus Check
- 242 files · ~386,099 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2602 nodes · 7587 edges · 123 communities (104 shown, 19 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 855 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `d66a8b32`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- sessionController.ts
- ladder.ts
- forces.ts
- GPU Diagnostics Staging
- export-graph-docs.ts
- mutation-precheck.mjs
- sessionController.ts
- WebGPU Shader Compilation Constants
- painter.ts
- MockElement
- layout.ts
- UI Modals and Authoring
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- app.ts
- MaterialCode
- measure.ts
- overlay.ts
- diagnostics.ts
- ViewportCamera
- feasibility/scenes.ts
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- world.ts
- app.ts
- export-wgsl-index.ts
- workspaceEvents.ts
- Graph Update Pipeline Steps
- Scene
- graphify-daemon.mjs
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- WorkspaceEventsController
- appBoxPaint.test.ts
- graph-semantic.mjs
- sim/engine.ts
- probes.ts
- `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- export-wgsl-index.ts
- LAN Serving Protocol ADR
- harness.ts
- Known Inconsistencies & Post-Reset Backlog
- lesson-parity.test.ts
- BondStage
- Mur ABC Boundary Sponge
- GpuState
- Canvas HUD Safe-Frame
- SimulationController
- WGSL Shader Index (generated)
- Electron Canvas — Design
- Valence Bond Architecture Decisions
- measure.test.ts
- MockElement
- LayerVisibility
- Architecture Specifications and Audits
- sessionController.test.ts
- initApp
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- headless_chrome_debug.sh
- initApp
- MockElement
- gpu-parity.ts
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- mutation-precheck.d.mts
- WGSL Common Structs
- Electrode Contact Management
- Engine
- ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- createScene
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep
- feasibility-lesson.test.ts
- siteMaterial
- vitest
- cdp-visual-check.test.ts
- bandProfile.ts
- runSeed
- Workspace State Serialization
- ADR-0017: GPU-Native Diagnostics & CPU Lockstep Retirement
- `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`
- Channel
- report-tables.test.ts
- SimulationSession
- sim/engine.ts
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Project Documentation Overview
- Graph Refresh Daemon Script
- GpuState
- `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`
- Mutation Test Runner
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`
- CDP Session Transport
- MODULE-CONTRACTS.md
- Electrode Pump Compute Stage
- WebGPUEngine
- Architecture Decision Records
- `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- Electron Canvas Architecture Document
- DEFAULT_VIEWPORTS
- ref_node_path

## God Nodes (most connected - your core abstractions)
1. `Engine` - 142 edges
2. `SimulationSession` - 139 edges
3. `MaterialCode` - 104 edges
4. `vitest` - 101 edges
5. `createScene()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `initApp()` - 80 edges
8. `paintRect()` - 75 edges
9. `WebGPUEngine` - 65 edges
10. `siteMaterial()` - 62 edges

## Surprising Connections (you probably didn't know these)
- `Module `feasibility/cases/f1-ohmic-width.ts`` --references--> `createF1Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Module `feasibility/cases/f2-field-before-flow.ts`` --references--> `createF2Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Functions of `WGSL_BONDS`` --references--> `latticeSinkPairs()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bondDynamics.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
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

## Communities (123 total, 19 thin omitted)

### Community 0 - "sessionController.ts"
Cohesion: 0.07
Nodes (31): Module `src/sim/materials.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/sessionController.ts`, DEFAULT_MATERIALS, Material, resetMaterialsToDefault(), updateMaterialSpec(), ExperimentPreset (+23 more)

### Community 1 - "ladder.ts"
Cohesion: 0.06
Nodes (100): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+92 more)

### Community 2 - "forces.ts"
Cohesion: 0.20
Nodes (19): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.08
Nodes (58): Module `src/webgpu/layout.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+50 more)

### Community 4 - "export-graph-docs.ts"
Cohesion: 0.13
Nodes (23): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+15 more)

### Community 5 - "mutation-precheck.mjs"
Cohesion: 0.13
Nodes (22): ALL_CHECKS, buildMutatedFileContent(), countOccurrences(), createTypeChecker(), escapeRegExp(), firstWgslError(), GPU_LOCK_TIMEOUT_S, isUnder() (+14 more)

### Community 6 - "sessionController.ts"
Cohesion: 0.09
Nodes (4): Module `src/ui/history.ts`, SceneHistoryStack, flipBatteryPolarity(), resizeSceneNonDestructive()

### Community 7 - "WebGPU Shader Compilation Constants"
Cohesion: 0.18
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

### Community 8 - "painter.ts"
Cohesion: 0.21
Nodes (22): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+14 more)

### Community 9 - "MockElement"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (54): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-diff-dialog` (+46 more)

### Community 11 - "UI Modals and Authoring"
Cohesion: 0.09
Nodes (3): BrowserApp, syncCanvasDiffBadge(), persistSession()

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (45): acquireGpuLock(), activeChildren, ASSERTION_PATTERNS, BACKUP_DIR, classify(), cleanupLockAndBackup(), excerptAround(), finishAndExit() (+37 more)

### Community 13 - "app.ts"
Cohesion: 0.17
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 14 - "MaterialCode"
Cohesion: 0.11
Nodes (28): Module `src/sim/psu.ts`, Module `src/sim/scene.ts`, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+20 more)

### Community 15 - "measure.ts"
Cohesion: 0.14
Nodes (27): Module `scripts/measure.ts`, AppSeedRun, ChannelStats, ComboReport, MATERIAL_BY_NAME, MaterialOverride, MeasureOptions, MeasureReport (+19 more)

### Community 16 - "overlay.ts"
Cohesion: 0.14
Nodes (21): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+13 more)

### Community 17 - "diagnostics.ts"
Cohesion: 0.20
Nodes (18): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, f3Case, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction() (+10 more)

### Community 18 - "ViewportCamera"
Cohesion: 0.13
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "feasibility/scenes.ts"
Cohesion: 0.06
Nodes (44): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+36 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.05
Nodes (37): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+29 more)

### Community 21 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 22 - "world.ts"
Cohesion: 0.17
Nodes (9): Module `src/sim/poisson.ts`, Module `src/sim/world.ts`, PoissonResult, solvePoissonInit(), checkStability(), DEFAULT_FERMI_PRESSURE, DEFAULT_WORLD, StabilityError (+1 more)

### Community 23 - "app.ts"
Cohesion: 0.09
Nodes (30): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, DEFAULT_RELAX_COUPLING, StabilityReport, CanvasDiffState, mountApp, CellPatch (+22 more)

### Community 24 - "export-wgsl-index.ts"
Cohesion: 0.19
Nodes (16): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), checkWgslBatch(), compileTargets(), composeWgsl() (+8 more)

### Community 25 - "workspaceEvents.ts"
Cohesion: 0.20
Nodes (16): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), ArbiterMode, attachWorkspaceEvents() (+8 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (21): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+13 more)

### Community 27 - "Scene"
Cohesion: 0.19
Nodes (4): Module `src/sim/pump.ts`, ElectronPump, PumpState, Scene

### Community 28 - "graphify-daemon.mjs"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.11
Nodes (17): FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv(), makeTmpRepo(), REPO_ROOT (+9 more)

### Community 31 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 33 - "appBoxPaint.test.ts"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 34 - "graph-semantic.mjs"
Cohesion: 0.15
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 35 - "sim/engine.ts"
Cohesion: 0.15
Nodes (11): Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, MAX_FREE_ELECTRON_SPEED, ElectronBoundState, Bound, Free, Inactive, Electrons (+3 more)

### Community 36 - "probes.ts"
Cohesion: 0.07
Nodes (45): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `bench/cpu-step.ts`, Module `src/ui/probes.ts`, voltageBetween(), CANONICAL_LESSON_WORLD, frame() (+37 more)

### Community 37 - "`WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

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

### Community 42 - "export-wgsl-index.ts"
Cohesion: 0.20
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

### Community 43 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 44 - "harness.ts"
Cohesion: 0.20
Nodes (22): Module `feasibility/analysis.ts`, Module `feasibility/harness.ts`, Module `feasibility/types.ts`, detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement() (+14 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (17): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+9 more)

### Community 46 - "lesson-parity.test.ts"
Cohesion: 0.12
Nodes (14): StepWindow, allStepSummaries, BOUNDED_VOLTMETER_LABELS, ChannelParitySummary, GapCheck, GapEntry, interactivePresets, KNOWN_GAPS (+6 more)

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.12
Nodes (14): ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, 4-Cell Quadratic Outer Bz Sponge, Rejected Alternatives (Do Not Repeat), ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits (+6 more)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "Canvas HUD Safe-Frame"
Cohesion: 0.18
Nodes (12): Canvas Diff & Staleness Tracking, gridToScreen Affine Projection, Canvas HUD Safe-Frame, Non-Destructive Grid Resizer, On-Rails Lesson Storyboard, Pointer Arbiter State Machine, screenToGrid Quantization Contract, Surgical Cell Morphing (+4 more)

### Community 51 - "SimulationController"
Cohesion: 0.12
Nodes (5): replayLessonSteps(), runAppSeed(), SimulationController, makeController(), runSingleReplay()

### Community 52 - "WGSL Shader Index (generated)"
Cohesion: 0.11
Nodes (18): Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_GROUP0`, Constants of `WGSL_RNG`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+10 more)

### Community 53 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 55 - "measure.test.ts"
Cohesion: 0.39
Nodes (7): fmt(), formatMeasureReport(), main(), mean(), runAppMeasurement(), runMainWithEngine(), runMeasurement()

### Community 56 - "MockElement"
Cohesion: 0.14
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 57 - "LayerVisibility"
Cohesion: 0.35
Nodes (13): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms() (+5 more)

### Community 58 - "Architecture Specifications and Audits"
Cohesion: 0.05
Nodes (40): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`) (+32 more)

### Community 59 - "sessionController.test.ts"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), runFrames(), ADR-0012

### Community 60 - "initApp"
Cohesion: 0.09
Nodes (17): relaxDirichletPhi(), initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes() (+9 more)

### Community 61 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.18
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 62 - "headless_chrome_debug.sh"
Cohesion: 0.17
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 65 - "gpu-parity.ts"
Cohesion: 0.13
Nodes (23): Module `feasibility/gpu-parity.ts`, Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, countFreeInRect(), getAdapterString(), GpuParityResult, main(), ParityObservable (+15 more)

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

### Community 70 - "mutation-precheck.d.mts"
Cohesion: 0.40
Nodes (4): MutationPatch, PrecheckMutant, PrecheckOptions, PrecheckReport

### Community 71 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 72 - "Electrode Contact Management"
Cohesion: 0.11
Nodes (18): First-Principles Neutral Ohmic Contact Recirculator, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Canonical Nuclear Reaction Force & Coincidence Guard, Conservative Bond Capture & Hopping Without Snapping (+10 more)

### Community 73 - "Engine"
Cohesion: 0.10
Nodes (26): ADR-0021: GPU-Only Architecture and CPU Solver Retirement, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Transition (staged), Module `feasibility/progress.ts`, Module `src/sim/engine.ts` (+18 more)

### Community 74 - "ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization"
Cohesion: 0.33
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "createScene"
Cohesion: 0.13
Nodes (35): Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF4Scene(), createF5HairpinScene(), createF5SpiralScene(), createF6Scene() (+27 more)

### Community 76 - "ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band"
Cohesion: 0.40
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep"
Cohesion: 0.33
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 78 - "feasibility-lesson.test.ts"
Cohesion: 0.18
Nodes (7): CASES, LESSON_WORLD_OVERRIDES, KEYS, allResults, FeasibilityLessonGap, KNOWN_GAPS, resultsById

### Community 79 - "siteMaterial"
Cohesion: 0.12
Nodes (45): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX(), applyCapture(), applyFreeing() (+37 more)

### Community 80 - "vitest"
Cohesion: 0.10
Nodes (13): vitest, unpackSimParams(), WGSL_RENDER_GRID, anchorOf(), farBound(), sharedVacancy(), getTestDevice(), releaseTestDevice() (+5 more)

### Community 81 - "cdp-visual-check.test.ts"
Cohesion: 0.11
Nodes (16): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, assertLoopback127() (+8 more)

### Community 82 - "bandProfile.ts"
Cohesion: 0.19
Nodes (17): Module `src/ui/bandProfile.ts`, Bottom Dock Tabbed Analytics, Zero Compute Buffer Bloat Policy, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState (+9 more)

### Community 83 - "runSeed"
Cohesion: 0.50
Nodes (4): attachCounters(), buildChannels(), buildExtraCpuChannels(), runSeed()

### Community 84 - "Workspace State Serialization"
Cohesion: 0.12
Nodes (29): Module `src/ui/app.ts`, Module `src/ui/share.ts`, resolveLoadedSession(), resolveStartupSession(), getExperimentById(), exportLessonPresetToJson(), base64UrlToUint8Array(), clearStorageState() (+21 more)

### Community 85 - "ADR-0017: GPU-Native Diagnostics & CPU Lockstep Retirement"
Cohesion: 0.10
Nodes (18): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter, ADR-0017: GPU-Native Diagnostics & CPU Lockstep Retirement (+10 more)

### Community 86 - "`WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`"
Cohesion: 0.67
Nodes (3): Functions of `WGSL_SLOT_ANCHOR`, Struct `Anchor` (in `WGSL_SLOT_ANCHOR`), `WGSL_SLOT_ANCHOR` — `src/webgpu/wgsl/common.ts:334`

### Community 89 - "report-tables.test.ts"
Cohesion: 0.35
Nodes (10): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+2 more)

### Community 92 - "SimulationSession"
Cohesion: 0.09
Nodes (5): MaterialPatch, GridRect, LessonStep, BrushTool, SimulationSession

### Community 93 - "sim/engine.ts"
Cohesion: 0.09
Nodes (22): Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, Functions of `WGSL_DEPOSIT`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity() (+14 more)

### Community 94 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 95 - "Project Documentation Overview"
Cohesion: 0.12
Nodes (17): AI Agents & Contributing Guidelines, Architecture & Documentation Map, Architecture Summary, Building & Testing, Classroom LAN Serving & Offline Sharing, CPU Reference Engine, Curated Lessons Curriculum, Electron Canvas (+9 more)

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.48
Nodes (6): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), report_covers_staged_files(), graph-refresh.sh script

### Community 98 - "GpuState"
Cohesion: 0.07
Nodes (16): GPU-Native Autonomous Diagnostic Reductions, Exact Discrete Charge Conservation via Esirkepov, 2DEG Fermi Degeneracy Pressure Force, Perceptual Poynting Vector Field Tone Mapping, Module `src/webgpu/renderer.ts`, Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/fields.ts`, Module `src/webgpu/stages/pump.ts` (+8 more)

### Community 100 - "`WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 101 - "Mutation Test Runner"
Cohesion: 0.40
Nodes (4): Classification, MutantStatus, MutationPatch, VitestRunResult

### Community 116 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 117 - "`WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`"
Cohesion: 0.20
Nodes (9): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`, WGSL_RENDER_PARTICLES (+1 more)

### Community 118 - "CDP Session Transport"
Cohesion: 0.11
Nodes (10): CdpEventListener, CdpSession, CliRunDependencies, HttpResponsePayload, ParsedCliArgs, ReadinessState, Viewport, VisualCheckOptions (+2 more)

### Community 120 - "MODULE-CONTRACTS.md"
Cohesion: 0.15
Nodes (5): ADR-0005: Holes as Valence Bond Vacancies, ADR-0008: Deterministic AtomicMin Bond Arbitration, ADR-0009: Pseudopotential Grid Matching, ADR-0010: Inelastic Wall Restitution & Phonon Drag, ADR-0013: Spatial Band Ammeter Averaging

### Community 121 - "Electrode Pump Compute Stage"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 123 - "WebGPUEngine"
Cohesion: 0.09
Nodes (8): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, GpuStage, StageName, WebGPUEngine, applySnapshot(), buildPumpAux(), GpuBuffers

### Community 124 - "Architecture Decision Records"
Cohesion: 0.29
Nodes (7): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary

### Community 127 - "`WGSL_PUSH` — `src/webgpu/stages/push.ts:28`"
Cohesion: 0.16
Nodes (11): Bindings of `WGSL_FIELDS`, Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_FIELDS`, Entry points of `WGSL_PUSH`, Functions of `WGSL_FIELDS`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22` (+3 more)

### Community 129 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 132 - "Electron Canvas Architecture Document"
Cohesion: 0.08
Nodes (30): Capacitive Insulated Gate Detection & Exclusion, CPU Deterministic Reference Engine, Curated 12-Lesson Curriculum Presets, Data Flow & Execution Pipeline, Electron Canvas Architecture Document, Dual-Axis DSO Oscilloscope & Directed Probes, Emergent Field-Effect Gating & MOSFET Channel Inversion, Extrinsic Doping & Valence Electron Hopping (+22 more)

### Community 143 - "ref_node_path"
Cohesion: 0.14
Nodes (10): result, STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory(), LessonManifest, LessonManifestEntry, createWorldSettingsMockDoc(), getOrCreate() (+2 more)

## Knowledge Gaps
- **62 isolated node(s):** `/bin/bash`, `PATH`, `ADR-0012`, `ADR-0012`, `Vacuum` (+57 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 863 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `feasibility/scenes.ts` to `sessionController.ts`, `ladder.ts`, `forces.ts`, `GPU Diagnostics Staging`, `export-graph-docs.ts`, `sessionController.ts`, `WebGPU Shader Compilation Constants`, `painter.ts`, `MockElement`, `app.ts`, `MaterialCode`, `measure.ts`, `overlay.ts`, `diagnostics.ts`, `ViewportCamera`, `world.ts`, `app.ts`, `export-wgsl-index.ts`, `workspaceEvents.ts`, `Scene`, `sim/engine.ts`, `probes.ts`, `export-wgsl-index.ts`, `harness.ts`, `LayerVisibility`, `gpu-parity.ts`, `Engine`, `createScene`, `siteMaterial`, `cdp-visual-check.test.ts`, `bandProfile.ts`, `Workspace State Serialization`, `report-tables.test.ts`, `sim/engine.ts`, `GpuState`, `MODULE-CONTRACTS.md`, `WebGPUEngine`?**
  _High betweenness centrality (0.184) - this node is a cross-community bridge._
- **Are the 9 inferred relationships involving `Engine` (e.g. with `Consequences & Invariants` and `Decision`) actually correct?**
  _`Engine` has 9 INFERRED edges - model-reasoned connections that need verification._
- **What connects `/bin/bash`, `PATH`, `ADR-0012` to the rest of the system?**
  _62 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `sessionController.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07446808510638298 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `vitest` to `sessionController.ts`, `ladder.ts`, `forces.ts`, `GPU Diagnostics Staging`, `export-graph-docs.ts`, `mutation-precheck.mjs`, `WebGPU Shader Compilation Constants`, `painter.ts`, `MockElement`, `MaterialCode`, `ref_node_path`, `overlay.ts`, `diagnostics.ts`, `ViewportCamera`, `feasibility/scenes.ts`, `world.ts`, `export-wgsl-index.ts`, `workspaceEvents.ts`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `appBoxPaint.test.ts`, `sim/engine.ts`, `probes.ts`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `harness.ts`, `lesson-parity.test.ts`, `measure.test.ts`, `LayerVisibility`, `sessionController.test.ts`, `gpu-parity.ts`, `createScene`, `feasibility-lesson.test.ts`, `siteMaterial`, `cdp-visual-check.test.ts`, `bandProfile.ts`, `Workspace State Serialization`, `report-tables.test.ts`, `sim/engine.ts`?**
  _High betweenness centrality (0.130) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `ladder.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.057326007326007324 - nodes in this community are weakly interconnected._