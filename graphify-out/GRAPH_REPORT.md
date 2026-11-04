# Graph Report - Electron Canvas  (2026-11-04)

## Corpus Check
- cluster-only mode — file stats not available

## Summary
- 2436 nodes · 6990 edges · 126 communities (106 shown, 20 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 784 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `d7d4bbc5`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- Feasibility Case Runner
- Implementation Ladder Scripts
- Experiment State and Electrodes
- GPU Diagnostics Staging
- HUD Overlay Rendering
- 0001-slowed-light-speed-yee-maxwell-fdtd.md
- scripts
- Simulation Step Mechanics
- Browser Benchmark UI
- DOM Event Management
- layout.ts
- Lesson Step Guidance
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- Curriculum Experiment Definitions
- Feasibility Benchmark Scenes
- UI-UX-SPEC.md
- GPU Pass Execution
- ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks
- Camera Viewport Navigation
- Lesson Curriculum Export
- 4. Subsystem Invariants & Core Constraints
- ladder.ts
- Scene Preset Application
- Material Painting Tools
- Object Resource Creation
- WGSL Shader Index (generated)
- Graph Update Pipeline Steps
- Physical Parity Benchmarks
- graphify-daemon.mjs
- Server Process Info
- Open Physics, Test & Lesson Issues (Nov 2026)
- Boundary Damping and Thermostat
- First-Principles Refactoring Roadmap (4-Phase Plan)
- Graph Docs Export
- Particle Force and Push
- export-graph-docs.ts
- Dual-Engine Architecture Decisions
- Lesson State Serialization
- GitHub Actions CI Workflow
- Battery Pumping and Solver Regime
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- WebGPU Field Solver Stage
- Electrode Discovery and PSU
- Known Inconsistencies and Backlog
- Known Inconsistencies & Post-Reset Backlog
- LAN Serving Protocol ADR
- wgsl-check.ts
- Mur ABC Boundary Sponge
- GpuState
- appBoxPaint.test.ts
- Material Definitions and Types
- Bond Shader Bindings
- Simulation Goals and Principles
- 0020-mobile-webgpu-baseline-ceilings.md
- Workspace Input Event Handling
- MockElement
- Random Number Distributions
- share.ts
- Simulation Diagnostics and Probes
- WGSL Validation Tools
- Architecture Decision Records Index
- headless_chrome_debug.sh
- initApp
- Band Profile Analysis
- WGSL Shader Index Export
- Lesson Callout Card Rendering
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- High DPI Canvas Clamping
- WorkspaceEventsController
- WGSL Common Structs
- ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- Dawn Headless Instance Management
- Semantic Graph Automation
- Probe Handle Interaction
- Probe Ring Diagnostics Buffering
- ADR-0010: Inelastic Wall Restitution & Phonon Drag
- mutation-runner.test.ts
- WGSL Valence Bond Shader
- Cell Morphing Architecture
- UI Hierarchy and Inspector
- World Settings Modal Mock
- Module Contracts Index (generated)
- Elephant Pack Generator
- Storyboard Callout Placement
- MockElement
- Grid Rendering Shaders
- Vector Field Rendering
- Pseudopotential and Ammeter ADRs
- Paint Mode UI Testing
- Curriculum Progression and Sharing
- Application UI Specification
- WebGPU Buffer Packing Layout
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- Graph Refresh Daemon Script
- Canvas HUD Layout Architecture
- Architecture Inconsistencies Backlog
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- WebGPU Random Number Generator
- Mutation Test Runner
- WGSL Tools MCP Config
- graphify-daemon.d.mts
- headless_chrome_debug.sh
- test-gpu.sh
- wgsl-tools
- server-utils.js
- post-commit
- CPU Simulation Engine Core
- Local Server Script
- Lesson Player HUD Layout
- WebGPU Device Initialization
- Valence Hole Model ADR
- Particle Push Compute Shader
- Bond Arbitration ADR
- Boundary Conditions ADR
- Hover Tooltips ADR
- WGSL Electromagnetic Field Shader
- Benchmark Runner Options

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 131 edges
2. `Engine` - 129 edges
3. `MaterialCode` - 99 edges
4. `vitest` - 93 edges
5. `initApp()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `createScene()` - 76 edges
8. `paintRect()` - 70 edges
9. `siteMaterial()` - 62 edges
10. `WebGPUEngine` - 60 edges

## Surprising Connections (you probably didn't know these)
- `Module `src/ui/materialEditor.ts`` --references--> `SimulationSession`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/ui/sessionController.ts
- `Module `scripts/measure.ts`` --references--> `MeasureReport`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → scripts/measure.ts
- `Module `bench/node.ts`` --references--> `runBenchmark()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → bench/run.ts
- `Module `feasibility/cases/f1-ohmic-width.ts`` --references--> `createF1Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts
- `Module `feasibility/cases/f2-field-before-flow.ts`` --references--> `createF2Scene()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/scenes.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **Open Rule-vs-Code Contradictions Owned by PHYS Phases** — docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_global_switchopen_gate, docs_known_inconsistencies_localrho_threshold_split, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_0, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Emergent Discrete Physical Mechanisms** — readme_no_autonomous_holes, readme_emergent_electrical_resistance, readme_emergent_self_field_inductance [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator, docs_superpowers_specs_2026_10_13_electron_canvas_design_emergent_behaviour_principle [INFERRED 0.85]

## Communities (126 total, 20 thin omitted)

### Community 0 - "Feasibility Case Runner"
Cohesion: 0.06
Nodes (75): Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module `bench/node.ts`, Module Contracts Index (generated), Module `feasibility/analysis.ts`, Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts` (+67 more)

### Community 1 - "Implementation Ladder Scripts"
Cohesion: 0.11
Nodes (50): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildDagAndBriefSection(), resolveTargetPhase(), ALLOWED_STATUSES, appendDependencyTokenToLine(), appendHandoffNote(), applyCustomStatus() (+42 more)

### Community 2 - "Experiment State and Electrodes"
Cohesion: 0.20
Nodes (13): ElectrodeConfig, LessonStep, CanvasSnapshot, Probe, ElectrodeConfigUIFeedback, ElementQueryable, ElementValueContainer, getProbeHitRadiusSites() (+5 more)

### Community 3 - "GPU Diagnostics Staging"
Cohesion: 0.09
Nodes (48): FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays, GpuProbeDef, MATERIAL_TABLE_SIZE (+40 more)

### Community 4 - "HUD Overlay Rendering"
Cohesion: 0.15
Nodes (20): Module `src/ui/overlay.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache (+12 more)

### Community 5 - "0001-slowed-light-speed-yee-maxwell-fdtd.md"
Cohesion: 0.07
Nodes (28): Module `src/sim/deposit.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity() (+20 more)

### Community 6 - "scripts"
Cohesion: 0.12
Nodes (46): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX(), applyCapture(), applyFreeing(), applyHopping() (+38 more)

### Community 7 - "Simulation Step Mechanics"
Cohesion: 0.21
Nodes (3): Module `src/sim/pump.ts`, ContactSite, ElectronPump

### Community 8 - "Browser Benchmark UI"
Cohesion: 0.17
Nodes (13): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+5 more)

### Community 9 - "DOM Event Management"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 10 - "layout.ts"
Cohesion: 0.04
Nodes (52): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-hud` (+44 more)

### Community 11 - "Lesson Step Guidance"
Cohesion: 0.09
Nodes (5): GridRect, ExperimentUIProfile, AuthoringAppLike, BrushTool, SimulationSession

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.09
Nodes (47): ASSERTION_PATTERNS, BACKUP_DIR, buildMutatedFileContent(), classify(), cleanupLockAndBackup(), countOccurrences(), ensureBackup(), excerptAround() (+39 more)

### Community 13 - "Curriculum Experiment Definitions"
Cohesion: 0.10
Nodes (29): ADR-0017, Module `src/sim/world.ts`, Module `src/ui/experiments.ts`, Module `src/ui/modals.ts`, checkStability(), DEFAULT_RELAX_COUPLING, StabilityReport, mountApp (+21 more)

### Community 14 - "Feasibility Benchmark Scenes"
Cohesion: 0.12
Nodes (38): getAdapterString(), runBenchmark(), Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF4Scene(), createF5HairpinScene() (+30 more)

### Community 15 - "UI-UX-SPEC.md"
Cohesion: 0.11
Nodes (29): Channel, ChannelStats, ComboReport, fmt(), formatMeasureReport(), main(), MATERIAL_BY_NAME, MaterialOverride (+21 more)

### Community 16 - "GPU Pass Execution"
Cohesion: 0.13
Nodes (7): Module `src/webgpu/engine.ts`, Module `src/webgpu/state.ts`, GpuStage, StageName, applySnapshot(), buildPumpAux(), GpuBuffers

### Community 17 - "ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks"
Cohesion: 0.08
Nodes (25): relaxDirichletPhi(), initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing(), pushGpuElectrodeState() (+17 more)

### Community 18 - "Camera Viewport Navigation"
Cohesion: 0.14
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 19 - "Lesson Curriculum Export"
Cohesion: 0.24
Nodes (9): Module `src/ui/lessonExport.ts`, Curated Lessons Curriculum, result, ExperimentPreset, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest (+1 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.06
Nodes (35): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+27 more)

### Community 23 - "Material Painting Tools"
Cohesion: 0.20
Nodes (23): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+15 more)

### Community 24 - "Object Resource Creation"
Cohesion: 0.07
Nodes (11): Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, fieldLayout, SimParamsValues, DepositStage, PumpStage (+3 more)

### Community 25 - "WGSL Shader Index (generated)"
Cohesion: 0.13
Nodes (19): CPU Reference Engine (ground truth, not a browser fallback), Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0), Directed Ammeter Normal Convention, Dual-Axis DSO Oscilloscope (aligned zero, 128-sample averaging), Dual-Engine Architecture (WebGPU + CPU reference), Esirkepov Exact Discrete Charge Conservation, 2DEG Fermi Degeneracy Pressure Force, GPU-Native Diagnostics & Double-Buffered Staging Ring (ADR-0017) (+11 more)

### Community 26 - "Graph Update Pipeline Steps"
Cohesion: 0.16
Nodes (20): carry_labels(), chunk_paths(), community_nodes(), finalize(), is_generated(), is_hub_name(), is_placeholder(), lines_of() (+12 more)

### Community 27 - "Physical Parity Benchmarks"
Cohesion: 0.10
Nodes (16): vitest, WebGPUEngine, WGSL_RENDER_GRID, anchorOf(), farBound(), getTestDevice(), releaseTestDevice(), maxAbsDiff() (+8 more)

### Community 28 - "graphify-daemon.mjs"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "Server Process Info"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.10
Nodes (20): WORKER_FRICTION_RULE, WORKER_GRAPH_RULE, FAKE_GRAPHIFY, GRAPH, Node, SCRIPTS, setup(), childEnv() (+12 more)

### Community 31 - "Boundary Damping and Thermostat"
Cohesion: 0.18
Nodes (8): ADR-0010: Inelastic Wall Restitution & Phonon Drag, ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 32 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.19
Nodes (19): Numerical Stability Gate (CFL, plasma frequency, Debye), Adversarial Feature-Parity Audit (27 gaps), Grid Size Presets (Micro 36x20 .. XL 140x80, Custom), Keyboard Map & Deferred Space Chord, Pass 2 Adversarial Findings (P2-1..P2-14), Phase 5A: Single-Row Top Bar & 3-Column Shell, Phase 5B: Dynamic Grid, CAD Painter Tools & Pointer Arbitration, Pointer State Machine (IDLE/PINCH/PAN/STROKE/...) (+11 more)

### Community 33 - "Graph Docs Export"
Cohesion: 0.14
Nodes (21): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+13 more)

### Community 34 - "Particle Force and Push"
Cohesion: 0.27
Nodes (18): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+10 more)

### Community 35 - "export-graph-docs.ts"
Cohesion: 0.19
Nodes (16): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0, WGSL_SITES (+8 more)

### Community 36 - "Dual-Engine Architecture Decisions"
Cohesion: 0.09
Nodes (13): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep (+5 more)

### Community 37 - "Lesson State Serialization"
Cohesion: 0.20
Nodes (17): Module `src/ui/share.ts`, base64UrlToUint8Array(), decodeExperimentHash(), decodeRleBase64Url(), deserializeExperimentState, deserializeScene(), encodeExperimentHash(), encodeRleBase64Url() (+9 more)

### Community 38 - "GitHub Actions CI Workflow"
Cohesion: 0.11
Nodes (17): name, runs-on, steps, timeout-minutes, jobs, ci, name, on (+9 more)

### Community 39 - "Battery Pumping and Solver Regime"
Cohesion: 0.11
Nodes (14): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ribbonTransfer WorldSettings Regime Flag, ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius (+6 more)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 43 - "Electrode Discovery and PSU"
Cohesion: 0.30
Nodes (10): Module `src/sim/psu.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, ElectrodeDiscoveryResult, evaluateElectrodeVoltage() (+2 more)

### Community 44 - "Known Inconsistencies and Backlog"
Cohesion: 0.14
Nodes (10): Magic-Float coreRadius Branching Replaced by Regime Flags (A4), Inductive Flyback Damping Fix (gated longitudinal replenishment), Ladder Phase 6A-R (L01 temperatures below stability floor), Ladder Phase HOTFIX-1 (PSU test sign), Ladder Phase PARITY-1 (test/app CPU-GPU parity), Ladder Phase PHYS-0 (inductor flyback fix), Ladder Phase PHYS-0B (dielectric leakage), Ladder Phase PHYS-1 (unify jAlpha onto relaxCoupling) (+2 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.13
Nodes (17): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+9 more)

### Community 46 - "LAN Serving Protocol ADR"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 47 - "wgsl-check.ts"
Cohesion: 0.09
Nodes (4): Module `src/ui/app.ts`, Module `src/ui/history.ts`, SceneHistoryStack, flipBatteryPolarity()

### Community 48 - "Mur ABC Boundary Sponge"
Cohesion: 0.22
Nodes (7): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 16-Byte std430 Alignment and Offset Annotations, wgsl-tools MCP Static Linting (compile_wgsl_dawn)

### Community 49 - "GpuState"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 50 - "appBoxPaint.test.ts"
Cohesion: 0.14
Nodes (16): Inductive Back-EMF & Symmetric Open-Switch Barrier, Lattice-Coupled Resistance (Gaussian core, vibrating nuclei), No Hole Particles (holes are empty bond slots, ADR-0005), Allowed Liberties (2D, slowed light, pinned nuclei, electron pump), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Bond Rules & Holes as Empty Bond Spots, Voltage Source as Electron Pump, Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude) (+8 more)

### Community 51 - "Material Definitions and Types"
Cohesion: 0.10
Nodes (29): Module `scripts/measure.ts`, Module `src/sim/materials.ts`, Module `src/sim/scene.ts`, Module `src/ui/sessionController.ts`, runMeasurement(), runSeed(), DEFAULT_MATERIALS, Material (+21 more)

### Community 52 - "Bond Shader Bindings"
Cohesion: 0.11
Nodes (18): Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+10 more)

### Community 53 - "Simulation Goals and Principles"
Cohesion: 0.12
Nodes (17): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+9 more)

### Community 54 - "0020-mobile-webgpu-baseline-ceilings.md"
Cohesion: 0.20
Nodes (17): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+9 more)

### Community 55 - "Workspace Input Event Handling"
Cohesion: 0.17
Nodes (18): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), moveProbeHandle() (+10 more)

### Community 56 - "MockElement"
Cohesion: 0.14
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 57 - "Random Number Distributions"
Cohesion: 0.12
Nodes (15): Module `src/sim/particles.ts`, Module `src/sim/rng.ts`, Module `src/sim/thermostat.ts`, MAX_FREE_ELECTRON_SPEED, ElectronBoundState, Bound, Free, Inactive (+7 more)

### Community 58 - "share.ts"
Cohesion: 0.13
Nodes (15): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 5.1 Pointer hit-testing priority (`pointerdown` on the canvas stack), 5.2 Pointer state machine, 5.3 Keyboard map & chord arbitration, 5. Pointer, Zoom & Keyboard Arbitration (single `PointerArbiter`) (+7 more)

### Community 59 - "Simulation Diagnostics and Probes"
Cohesion: 0.10
Nodes (34): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Functions of `WGSL_THERMOSTAT`, buildChannels(), CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction() (+26 more)

### Community 60 - "WGSL Validation Tools"
Cohesion: 0.23
Nodes (9): Module `scripts/wgsl-check.ts`, WgslModule, affectedModules(), checkWgsl(), composeWgsl(), main(), ADR-0012, WgslCheckError (+1 more)

### Community 61 - "Architecture Decision Records Index"
Cohesion: 0.22
Nodes (7): ADR-0005: Holes as Valence Bond Vacancies, ADR-0008: Deterministic AtomicMin Bond Arbitration, ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, 4-Cell Quadratic Outer Bz Sponge, ADR-0015: 1-Second Stationary Hover Tooltips, Centralized UI_STRINGS Tooltip Dictionary, ADR Index (ADR-0001..0020)

### Community 62 - "headless_chrome_debug.sh"
Cohesion: 0.17
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 63 - "initApp"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 64 - "Band Profile Analysis"
Cohesion: 0.18
Nodes (15): Module `src/ui/bandProfile.ts`, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState() (+7 more)

### Community 65 - "WGSL Shader Index Export"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 67 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 68 - "measure.ts"
Cohesion: 0.22
Nodes (8): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Light Courant Condition c*dt*sqrt(2)/dx <= 1, Non-Relativistic Bound v_max <= 0.1c, Rejected Alternatives (Do Not Repeat), Rejected: Electrostatic Poisson-Only Solver

### Community 69 - "High DPI Canvas Clamping"
Cohesion: 0.18
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 70 - "WorkspaceEventsController"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 71 - "WGSL Common Structs"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 72 - "ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging"
Cohesion: 0.12
Nodes (16): AI Agents & Contributing Guidelines, Architecture & Documentation Map, Architecture Summary, Building & Testing, Classroom LAN Serving & Offline Sharing, CPU Reference Engine, Electron Canvas, Installation & Setup (+8 more)

### Community 73 - "Dawn Headless Instance Management"
Cohesion: 0.22
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 74 - "Semantic Graph Automation"
Cohesion: 0.14
Nodes (27): AGY_PROMPT(), agyProblem(), agyTask(), chunkFiles(), code, ENV, graphifyPython(), LABELS_NEW (+19 more)

### Community 76 - "Probe Ring Diagnostics Buffering"
Cohesion: 0.12
Nodes (10): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, computeLatestAveragedValue(), ProbeManager, ProbeType, TimeSeriesRing (+2 more)

### Community 77 - "ADR-0010: Inelastic Wall Restitution & Phonon Drag"
Cohesion: 0.25
Nodes (11): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+3 more)

### Community 78 - "mutation-runner.test.ts"
Cohesion: 0.27
Nodes (10): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+2 more)

### Community 79 - "WGSL Valence Bond Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 80 - "Cell Morphing Architecture"
Cohesion: 0.17
Nodes (12): 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`), 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility, 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`), 2. Codebase-Grounded Feasibility & Architecture Audit, 2. Numerical Stability Gate Across Grid Presets, 2. Surgical Cell Morphing Algorithm (`morphSceneCells`) (+4 more)

### Community 81 - "UI Hierarchy and Inspector"
Cohesion: 0.18
Nodes (12): 4. Exact Codebase Hook Points (Phases `5A` – `5E`), 1D Band & Potential Profile (EC, EV, EF, -q phi), Current Density Layer (LAYER_CURRENT_DENSITY = 1<<9, fieldJ binding), Hover Cell Inspector (#status-bar), Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell, Phase 5B: Dynamic Grid Switcher, Non-Destructive Resizer, CAD Painter Tools & Pointer Arbitration, Phase 5C: Visual Hierarchy, De-Collided Probes & Overlays, Phase 5C: Canvas Visual Hierarchy, De-Collided Probes & Field/Charge Overlays (+4 more)

### Community 82 - "World Settings Modal Mock"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 83 - "Module Contracts Index (generated)"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 84 - "Elephant Pack Generator"
Cohesion: 0.17
Nodes (21): buildBootstrapPromptSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+13 more)

### Community 85 - "Storyboard Callout Placement"
Cohesion: 0.24
Nodes (14): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+6 more)

### Community 86 - "MockElement"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 87 - "Grid Rendering Shaders"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 88 - "Vector Field Rendering"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 89 - "Pseudopotential and Ammeter ADRs"
Cohesion: 0.10
Nodes (13): ADR-0009: Pseudopotential Grid Matching, ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0013: Spatial Band Ammeter Averaging (+5 more)

### Community 90 - "Paint Mode UI Testing"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 91 - "Curriculum Progression and Sharing"
Cohesion: 0.29
Nodes (8): 12 Curated Curriculum Presets (STAGE1_EXPERIMENTS), Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState), Teacher Lesson Authoring UI (#dialog-author-lesson), Experiment Encoded in Link (no server data), Pause-to-Edit with Switch/Source Exception, Core Learning Loop (edit, predict, Run, compare), Experiments & Progressive Disclosure, Relaxed deserializeExperimentState dimension validation

### Community 92 - "Application UI Specification"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 93 - "WebGPU Buffer Packing Layout"
Cohesion: 0.21
Nodes (10): Module `src/webgpu/layout.ts`, defaultRegimeOf(), packElectrons(), packMaterialFlagsAndValence(), packMaterialTable(), packNuclei(), packSimFlags(), packSimParams() (+2 more)

### Community 94 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 96 - "Graph Refresh Daemon Script"
Cohesion: 0.53
Nodes (5): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), graph-refresh.sh script

### Community 97 - "Canvas HUD Layout Architecture"
Cohesion: 0.29
Nodes (7): 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2. Safe rect and camera fit, 3.1 Pixel-Exact Height & Width Budgets, 3.2 Teacher Drawer (`#teacher-drawer`) — Fitting Teacher Controls Without Scrollbars, 3.3 Canvas HUD Safe-Frame Contract, 3. Callout placement and protect-rect avoidance, 3. Viewport & Zero-Scrollbar Shell Architecture (`1920 × 1080`)

### Community 98 - "Architecture Inconsistencies Backlog"
Cohesion: 0.33
Nodes (6): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog

### Community 99 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 100 - "WebGPU Random Number Generator"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 101 - "Mutation Test Runner"
Cohesion: 0.40
Nodes (4): Classification, MutantStatus, MutationPatch, VitestRunResult

### Community 115 - "CPU Simulation Engine Core"
Cohesion: 0.13
Nodes (5): Module `src/sim/engine.ts`, attachCounters(), EnergyBreakdown, Engine, measureConstrictedTemp()

### Community 117 - "Lesson Player HUD Layout"
Cohesion: 0.25
Nodes (9): Callout Placement & Protect-Rect Avoidance, fitToRect / animateToRect / visibleGridRect, GridRect (y-up inclusive cell rect), gridToScreen affine map, Canvas HUD Safe-Frame Contract (safeRect), LessonCallout schema (cardPos, targetCell), LessonStep schema, Phase 5E: On-Rails Lesson Player & Teacher Keyframe Recorder (+1 more)

### Community 118 - "WebGPU Device Initialization"
Cohesion: 0.46
Nodes (4): main(), Module `src/webgpu/device.ts`, requestSimDevice(), WebGpuUnavailableError

### Community 119 - "Valence Hole Model ADR"
Cohesion: 0.33
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 120 - "Particle Push Compute Shader"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`, WGSL_PUSH

### Community 121 - "Bond Arbitration ADR"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 122 - "Boundary Conditions ADR"
Cohesion: 0.40
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 123 - "Hover Tooltips ADR"
Cohesion: 0.40
Nodes (5): ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 124 - "WGSL Electromagnetic Field Shader"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, WGSL_FIELDS

### Community 125 - "Benchmark Runner Options"
Cohesion: 0.67
Nodes (3): BenchOptions, BenchScene, Module `bench/run.ts`

## Knowledge Gaps
- **54 isolated node(s):** `/bin/bash`, `WEBGPU_ERROR_PATTERNS`, `ADR-0017`, `ADR-0012`, `ADR-0020` (+49 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 781 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Feasibility Case Runner` to `Implementation Ladder Scripts`, `HUD Overlay Rendering`, `0001-slowed-light-speed-yee-maxwell-fdtd.md`, `scripts`, `Simulation Step Mechanics`, `DOM Event Management`, `Curriculum Experiment Definitions`, `Feasibility Benchmark Scenes`, `GPU Pass Execution`, `Camera Viewport Navigation`, `Lesson Curriculum Export`, `Material Painting Tools`, `Object Resource Creation`, `Graph Docs Export`, `Particle Force and Push`, `export-graph-docs.ts`, `Lesson State Serialization`, `WebGPU Field Solver Stage`, `Electrode Discovery and PSU`, `wgsl-check.ts`, `Material Definitions and Types`, `0020-mobile-webgpu-baseline-ceilings.md`, `Workspace Input Event Handling`, `Random Number Distributions`, `Simulation Diagnostics and Probes`, `WGSL Validation Tools`, `Architecture Decision Records Index`, `Band Profile Analysis`, `WGSL Shader Index Export`, `Probe Ring Diagnostics Buffering`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `mutation-runner.test.ts`, `Storyboard Callout Placement`, `WebGPU Buffer Packing Layout`, `WebGPU Random Number Generator`, `CPU Simulation Engine Core`, `Local Server Script`, `WebGPU Device Initialization`, `Benchmark Runner Options`?**
  _High betweenness centrality (0.272) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `/bin/bash`, `WEBGPU_ERROR_PATTERNS`, `ADR-0017` to the rest of the system?**
  _54 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `Feasibility Case Runner` be split into smaller, more focused modules?**
  _Cohesion score 0.05696316262353998 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `Physical Parity Benchmarks` to `Feasibility Case Runner`, `GPU Diagnostics Staging`, `HUD Overlay Rendering`, `0001-slowed-light-speed-yee-maxwell-fdtd.md`, `scripts`, `DOM Event Management`, `Feasibility Benchmark Scenes`, `Camera Viewport Navigation`, `Lesson Curriculum Export`, `Material Painting Tools`, `Server Process Info`, `Open Physics, Test & Lesson Issues (Nov 2026)`, `Graph Docs Export`, `Particle Force and Push`, `export-graph-docs.ts`, `Lesson State Serialization`, ``WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814``, `Material Definitions and Types`, `0020-mobile-webgpu-baseline-ceilings.md`, `Workspace Input Event Handling`, `Random Number Distributions`, `Simulation Diagnostics and Probes`, `WGSL Validation Tools`, `ADR-0010: Inelastic Wall Restitution & Phonon Drag`, `mutation-runner.test.ts`, `Storyboard Callout Placement`, `Paint Mode UI Testing`, `WebGPU Random Number Generator`, `CPU Simulation Engine Core`, `WebGPU Device Initialization`?**
  _High betweenness centrality (0.118) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `Engine` (e.g. with `Module `feasibility/gpu-parity.ts`` and `Module `scripts/measure.ts``) actually correct?**
  _`Engine` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `Implementation Ladder Scripts` be split into smaller, more focused modules?**
  _Cohesion score 0.11312217194570136 - nodes in this community are weakly interconnected._