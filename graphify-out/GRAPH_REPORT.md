# Graph Report - Electron Canvas  (2026-11-04)

## Corpus Check
- 227 files · ~345,411 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 2361 nodes · 6837 edges · 127 communities (103 shown, 24 thin omitted)
- Extraction: 89% EXTRACTED · 11% INFERRED · 0% AMBIGUOUS · INFERRED: 782 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `8ba9a30e`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- probes.ts
- DOM Element Index (generated)
- Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)
- elephant-pack.ts
- storyboard.ts
- 0001-slowed-light-speed-yee-maxwell-fdtd.md
- scripts
- MaterialCode
- Lesson & Storyboard Index (generated)
- Electron Canvas — Design
- layout.ts
- FieldGrid
- ADR-0006: Relaxed Potential & Non-Stalling PSU
- WorldSettings
- ref_node_path
- UI-UX-SPEC.md
- 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility
- ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks
- package.json
- 0020-mobile-webgpu-baseline-ceilings.md
- 4. Subsystem Invariants & Core Constraints
- ladder.ts
- mutation-runner.mjs
- 4. Exact Codebase Hook Points (Phases `5A` – `5E`)
- ADR-0005: Holes as Valence Bond Vacancies
- WGSL Shader Index (generated)
- ADR-0009: Pseudopotential Grid Matching
- ADR-0003: Esirkepov Exact Charge-Conserving Deposition
- graphify-daemon.mjs
- bandProfile.ts
- Open Physics, Test & Lesson Issues (Nov 2026)
- painter.ts
- First-Principles Refactoring Roadmap (4-Phase Plan)
- 2026-10-13-electron-canvas-design.md
- renderer.test.ts
- export-graph-docs.ts
- compilerOptions
- app.test.ts
- sim/pump.ts
- Neutral Ohmic Contact Recirculator PSU (ADR-0006)
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- adversarial-limits.test.ts
- bondDynamics.ts
- FieldStage
- Known Inconsistencies & Post-Reset Backlog
- Scene
- wgsl-check.ts
- 5. The application
- GpuState
- appBoxPaint.test.ts
- export-wgsl-index.ts
- ADR Index (ADR-0001..0020)
- `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`
- ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection
- graph-semantic.mjs
- MockElement
- Engine
- share.ts
- ADR-0010: Inelastic Wall Restitution & Phonon Drag
- BondStage
- audit-headers.ts
- headless_chrome_debug.sh
- initApp
- mutation-runner.test.ts
- ladder-cli.test.ts
- app.ts
- 3.3 Canvas HUD Safe-Frame Contract
- measure.ts
- materials.ts
- WorkspaceEventsController
- Module Contracts Index (generated)
- ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- psu.ts
- `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`
- `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`
- BrowserApp
- test-gpu.sh
- normalPair
- WebGPUEngine
- Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState)
- f2-field-before-flow.ts
- gpu-parity.ts
- Module Contracts Index (generated)
- workspaceEvents.ts
- gpu/rng.test.ts
- MockElement
- SimulationController
- Electron Canvas
- MaterialCode
- sim/engine.ts
- `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`
- ViewportCamera
- .step
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- ProbeManager
- TimeSeriesRing
- MockElement
- feasibility/scenes.ts
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- Rng
- DecodedDiagnostics
- sessionController.test.ts
- 0019-isotropic-grid-operators-and-neutral-init.md
- Module `src/sim/field.ts`
- `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`
- graph-refresh.sh
- SimulationSession
- CASES
- wgsl-tools
- server-utils.js
- Field at Least as Visible as Particles
- One Link Same Physics on Every Device
- serve.js
- README.md
- `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- mutation-runner.d.mts
- graphify-daemon.d.mts
- WEBGPU_ERROR_PATTERNS

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 131 edges
2. `Engine` - 128 edges
3. `MaterialCode` - 99 edges
4. `vitest` - 93 edges
5. `initApp()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `createScene()` - 76 edges
8. `paintRect()` - 70 edges
9. `siteMaterial()` - 62 edges
10. `WebGPUEngine` - 59 edges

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
- **Open Rule-vs-Code Contradictions Owned by PHYS Phases** — docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_global_switchopen_gate, docs_known_inconsistencies_localrho_threshold_split, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_0, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator, docs_superpowers_specs_2026_10_13_electron_canvas_design_emergent_behaviour_principle [INFERRED 0.85]

## Communities (127 total, 24 thin omitted)

### Community 0 - "probes.ts"
Cohesion: 0.11
Nodes (37): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/diagnostics.ts`, Module `src/ui/probes.ts`, Functions of `WGSL_THERMOSTAT`, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction() (+29 more)

### Community 1 - "DOM Element Index (generated)"
Cohesion: 0.04
Nodes (52): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-hud` (+44 more)

### Community 2 - "Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)"
Cohesion: 0.13
Nodes (15): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 5.1 Pointer hit-testing priority (`pointerdown` on the canvas stack), 5.2 Pointer state machine, 5.3 Keyboard map & chord arbitration, 5. Pointer, Zoom & Keyboard Arbitration (single `PointerArbiter`) (+7 more)

### Community 3 - "elephant-pack.ts"
Cohesion: 0.19
Nodes (19): buildBootstrapPromptSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles(), ElephantPackOptions, ElephantPackResult, extractBacktickedFilePaths() (+11 more)

### Community 4 - "storyboard.ts"
Cohesion: 0.17
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 5 - "0001-slowed-light-speed-yee-maxwell-fdtd.md"
Cohesion: 0.22
Nodes (8): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Light Courant Condition c*dt*sqrt(2)/dx <= 1, Non-Relativistic Bound v_max <= 0.1c, Rejected Alternatives (Do Not Repeat), Rejected: Electrostatic Poisson-Only Solver

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (35): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+27 more)

### Community 7 - "MaterialCode"
Cohesion: 0.11
Nodes (32): Module `src/ui/experiments.ts`, createScene(), paintRect(), buildF1LoopScene(), buildF1Scene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene() (+24 more)

### Community 8 - "Lesson & Storyboard Index (generated)"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 9 - "Electron Canvas — Design"
Cohesion: 0.12
Nodes (17): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+9 more)

### Community 10 - "layout.ts"
Cohesion: 0.08
Nodes (55): Module `src/webgpu/layout.ts`, FULL_STEP, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, ElectronArrays (+47 more)

### Community 11 - "FieldGrid"
Cohesion: 0.09
Nodes (34): Module `src/sim/deposit.ts`, Module `src/sim/poisson.ts`, depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity(), scratchBarSx (+26 more)

### Community 12 - "ADR-0006: Relaxed Potential & Non-Stalling PSU"
Cohesion: 0.11
Nodes (14): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ribbonTransfer WorldSettings Regime Flag, ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius (+6 more)

### Community 13 - "WorldSettings"
Cohesion: 0.21
Nodes (14): Module `feasibility/harness.ts`, Module `feasibility/types.ts`, f1Case, f3Case, f4Case, f5Case, f6Case, f7Case (+6 more)

### Community 14 - "ref_node_path"
Cohesion: 0.35
Nodes (10): Module `feasibility/report-tables.ts`, emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult (+2 more)

### Community 15 - "UI-UX-SPEC.md"
Cohesion: 0.12
Nodes (29): Numerical Stability Gate (CFL, plasma frequency, Debye), Callout Placement & Protect-Rect Avoidance, Adversarial Feature-Parity Audit (27 gaps), fitToRect / animateToRect / visibleGridRect, Grid Size Presets (Micro 36x20 .. XL 140x80, Custom), GridRect (y-up inclusive cell rect), gridToScreen affine map, Canvas HUD Safe-Frame Contract (safeRect) (+21 more)

### Community 16 - "2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility"
Cohesion: 0.17
Nodes (12): 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`), 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility, 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`), 2. Codebase-Grounded Feasibility & Architecture Audit, 2. Numerical Stability Gate Across Grid Presets, 2. Surgical Cell Morphing Algorithm (`morphSceneCells`) (+4 more)

### Community 17 - "ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks"
Cohesion: 0.20
Nodes (7): ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), vitest.gpu.config singleFork + basic reporter

### Community 18 - "package.json"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 19 - "0020-mobile-webgpu-baseline-ceilings.md"
Cohesion: 0.12
Nodes (14): ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, 4-Cell Quadratic Outer Bz Sponge, Rejected Alternatives (Do Not Repeat), ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits (+6 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 21 - "ladder.ts"
Cohesion: 0.13
Nodes (36): buildDagAndBriefSection(), formatUtcTimestampSlug(), resolveTargetPhase(), ALLOWED_STATUSES, appendDependencyTokenToLine(), appendHandoffNote(), applyCustomStatus(), applyDoneStatus() (+28 more)

### Community 22 - "mutation-runner.mjs"
Cohesion: 0.09
Nodes (47): ASSERTION_PATTERNS, BACKUP_DIR, buildMutatedFileContent(), classify(), cleanupLockAndBackup(), countOccurrences(), ensureBackup(), excerptAround() (+39 more)

### Community 23 - "4. Exact Codebase Hook Points (Phases `5A` – `5E`)"
Cohesion: 0.18
Nodes (12): 4. Exact Codebase Hook Points (Phases `5A` – `5E`), 1D Band & Potential Profile (EC, EV, EF, -q phi), Current Density Layer (LAYER_CURRENT_DENSITY = 1<<9, fieldJ binding), Hover Cell Inspector (#status-bar), Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell, Phase 5B: Dynamic Grid Switcher, Non-Destructive Resizer, CAD Painter Tools & Pointer Arbitration, Phase 5C: Visual Hierarchy, De-Collided Probes & Overlays, Phase 5C: Canvas Visual Hierarchy, De-Collided Probes & Field/Charge Overlays (+4 more)

### Community 24 - "ADR-0005: Holes as Valence Bond Vacancies"
Cohesion: 0.11
Nodes (14): ADR-0005: Holes as Valence Bond Vacancies, ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0008: Deterministic AtomicMin Bond Arbitration (+6 more)

### Community 25 - "WGSL Shader Index (generated)"
Cohesion: 0.11
Nodes (18): Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+10 more)

### Community 26 - "ADR-0009: Pseudopotential Grid Matching"
Cohesion: 0.10
Nodes (13): ADR-0009: Pseudopotential Grid Matching, ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0013: Spatial Band Ammeter Averaging (+5 more)

### Community 27 - "ADR-0003: Esirkepov Exact Charge-Conserving Deposition"
Cohesion: 0.13
Nodes (17): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+9 more)

### Community 28 - "graphify-daemon.mjs"
Cohesion: 0.12
Nodes (28): cmdlineOf(), compileIgnore(), ENV, findDaemons(), globToRegex(), GRAPH_JSON, IGNORE_FILE, IGNORED_SEGMENTS (+20 more)

### Community 29 - "bandProfile.ts"
Cohesion: 0.22
Nodes (15): Module `src/ui/bandProfile.ts`, BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState() (+7 more)

### Community 30 - "Open Physics, Test & Lesson Issues (Nov 2026)"
Cohesion: 0.14
Nodes (10): Magic-Float coreRadius Branching Replaced by Regime Flags (A4), Inductive Flyback Damping Fix (gated longitudinal replenishment), Ladder Phase 6A-R (L01 temperatures below stability floor), Ladder Phase HOTFIX-1 (PSU test sign), Ladder Phase PARITY-1 (test/app CPU-GPU parity), Ladder Phase PHYS-0 (inductor flyback fix), Ladder Phase PHYS-0B (dielectric leakage), Ladder Phase PHYS-1 (unify jAlpha onto relaxCoupling) (+2 more)

### Community 31 - "painter.ts"
Cohesion: 0.11
Nodes (44): Module `src/ui/overlay.ts`, Module `src/ui/painter.ts`, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+36 more)

### Community 32 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 33 - "2026-10-13-electron-canvas-design.md"
Cohesion: 0.24
Nodes (9): Inductive Back-EMF & Symmetric Open-Switch Barrier, Lattice-Coupled Resistance (Gaussian core, vibrating nuclei), No Hole Particles (holes are empty bond slots, ADR-0005), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Bond Rules & Holes as Empty Bond Spots, Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude), Payoffs That Must Emerge (wide vs narrow, field before flow, capacitor, inductor, temperature), Stages (1 passive, 2 semiconductors, 3 transistors) (+1 more)

### Community 34 - "renderer.test.ts"
Cohesion: 0.15
Nodes (18): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+10 more)

### Community 35 - "export-graph-docs.ts"
Cohesion: 0.14
Nodes (21): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+13 more)

### Community 36 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 37 - "app.test.ts"
Cohesion: 0.13
Nodes (8): Module `src/sim/materials.ts`, Module `src/ui/sessionController.ts`, resetMaterialsToDefault(), getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), resizeSceneNonDestructive(), dialogWorldSettings(), getElementById()

### Community 38 - "sim/pump.ts"
Cohesion: 0.18
Nodes (7): Module `src/sim/pump.ts`, evaluateElectrodeVoltage(), ContactSite, DIRS, ElectronPump, PumpState, TEMP_E

### Community 39 - "Neutral Ohmic Contact Recirculator PSU (ADR-0006)"
Cohesion: 0.25
Nodes (9): Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0), 2DEG Fermi Degeneracy Pressure Force, Capacitive Insulated Gate Detection (isInsulatedGate), jAlpha Longitudinal Replenishment Exception (PHYS-1 / PHYS-2), Emergent Field-Effect Gating & MOSFET Channel Inversion, Neutral Ohmic Contact Recirculator PSU (ADR-0006), GPU Pinned Potential Synchronization (usePinnedPhi), Allowed Liberties (2D, slowed light, pinned nuclei, electron pump) (+1 more)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 42 - "adversarial-limits.test.ts"
Cohesion: 0.18
Nodes (9): unpackSimParams(), FIELDS_WGSL, WGSL_FIELDS, WGSL_PUSH, getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32() (+1 more)

### Community 43 - "bondDynamics.ts"
Cohesion: 0.08
Nodes (53): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/webgpu/stages/bonds.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX(), applyCapture() (+45 more)

### Community 45 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.33
Nodes (6): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog

### Community 46 - "Scene"
Cohesion: 0.13
Nodes (7): Module `src/ui/history.ts`, Scene, CanvasSnapshot, SceneHistoryStack, Probe, flipBatteryPolarity(), NonDestructiveResizeResult

### Community 47 - "wgsl-check.ts"
Cohesion: 0.21
Nodes (9): Module `scripts/wgsl-check.ts`, WgslModule, affectedModules(), checkWgsl(), composeWgsl(), main(), ADR-0012, WgslCheckError (+1 more)

### Community 48 - "5. The application"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 49 - "GpuState"
Cohesion: 0.08
Nodes (15): Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/push.ts`, Module `src/webgpu/stages/thermostat.ts`, Module `src/webgpu/state.ts`, fieldLayout, SimParamsValues, DepositStage (+7 more)

### Community 50 - "appBoxPaint.test.ts"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 51 - "export-wgsl-index.ts"
Cohesion: 0.20
Nodes (14): Module `scripts/export-wgsl-index.ts`, collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex() (+6 more)

### Community 52 - "ADR Index (ADR-0001..0020)"
Cohesion: 0.13
Nodes (14): ADR-0015: 1-Second Stationary Hover Tooltips, ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Centralized UI_STRINGS Tooltip Dictionary, ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI (+6 more)

### Community 53 - "`WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 54 - "ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection"
Cohesion: 0.14
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 55 - "graph-semantic.mjs"
Cohesion: 0.27
Nodes (8): ENV, main(), ROOT, step(), syncGeneratedIndexes(), TSX, pruneGeneratedSemantic(), pruneIgnoredSources()

### Community 56 - "MockElement"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 57 - "Engine"
Cohesion: 0.10
Nodes (8): Module `src/sim/engine.ts`, InductorSeedResult, attachCounters(), buildChannels(), Channel, runSeed(), EnergyBreakdown, Engine

### Community 58 - "share.ts"
Cohesion: 0.10
Nodes (33): Module `src/sim/scene.ts`, Module `src/ui/lessonExport.ts`, Module `src/ui/share.ts`, vitest, result, effectiveOffset(), materialAt(), siteMaterial() (+25 more)

### Community 59 - "ADR-0010: Inelastic Wall Restitution & Phonon Drag"
Cohesion: 0.18
Nodes (8): ADR-0010: Inelastic Wall Restitution & Phonon Drag, ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 61 - "audit-headers.ts"
Cohesion: 0.27
Nodes (10): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+2 more)

### Community 63 - "initApp"
Cohesion: 0.08
Nodes (24): initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines() (+16 more)

### Community 64 - "mutation-runner.test.ts"
Cohesion: 0.13
Nodes (14): GRAPH, SCRIPTS, setup(), childEnv(), makeTmpRepo(), REPO_ROOT, STRIPPED_ENV, TmpRepo (+6 more)

### Community 65 - "ladder-cli.test.ts"
Cohesion: 0.19
Nodes (20): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, checkHandoff(), exportPhaseSlice(), extractHistoricalBaselineIds(), extractReferencedPhaseIds(), extractWorkerContract(), formatBriefEnvelope() (+12 more)

### Community 66 - "app.ts"
Cohesion: 0.09
Nodes (33): ADR-0017, Module `src/sim/world.ts`, Module `src/ui/modals.ts`, StabilityReport, mountApp, CellPatch, ExperimentUIProfile, LessonCallout (+25 more)

### Community 67 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.29
Nodes (7): 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2. Safe rect and camera fit, 3.1 Pixel-Exact Height & Width Budgets, 3.2 Teacher Drawer (`#teacher-drawer`) — Fitting Teacher Controls Without Scrollbars, 3.3 Canvas HUD Safe-Frame Contract, 3. Callout placement and protect-rect avoidance, 3. Viewport & Zero-Scrollbar Shell Architecture (`1920 × 1080`)

### Community 68 - "measure.ts"
Cohesion: 0.12
Nodes (30): Module `scripts/measure.ts`, ChannelStats, ComboReport, fmt(), formatMeasureReport(), main(), MATERIAL_BY_NAME, MaterialOverride (+22 more)

### Community 69 - "materials.ts"
Cohesion: 0.25
Nodes (14): Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, MaterialOverrides, withMaterialOverrides(), applySetArg(), CliOptions, getEngineCommit(), getEngineDirty() (+6 more)

### Community 71 - "Module Contracts Index (generated)"
Cohesion: 0.11
Nodes (18): Module `bench/browser.ts`, Module `bench/cpu-step.ts`, Module Contracts Index (generated), Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts` (+10 more)

### Community 72 - "ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging"
Cohesion: 0.18
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 73 - "psu.ts"
Cohesion: 0.20
Nodes (11): Module `src/sim/psu.ts`, BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, ElectrodeDiscoveryResult, isConductionNeighbor() (+3 more)

### Community 74 - "`WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 75 - "`WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 78 - "normalPair"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 80 - "Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState)"
Cohesion: 0.29
Nodes (8): 12 Curated Curriculum Presets (STAGE1_EXPERIMENTS), Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState), Teacher Lesson Authoring UI (#dialog-author-lesson), Experiment Encoded in Link (no server data), Pause-to-Edit with Switch/Source Exception, Core Learning Loop (edit, predict, Run, compare), Experiments & Progressive Disclosure, Relaxed deserializeExperimentState dimension validation

### Community 81 - "f2-field-before-flow.ts"
Cohesion: 0.38
Nodes (10): Module `feasibility/analysis.ts`, detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd() (+2 more)

### Community 82 - "gpu-parity.ts"
Cohesion: 0.24
Nodes (10): Module `feasibility/gpu-parity.ts`, countFreeInRect(), getAdapterString(), GpuParityResult, main(), ParityObservable, runF1Observable(), runF7Observable() (+2 more)

### Community 83 - "Module Contracts Index (generated)"
Cohesion: 0.12
Nodes (24): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+16 more)

### Community 84 - "workspaceEvents.ts"
Cohesion: 0.18
Nodes (14): ADR-0014, Module `src/ui/workspaceEvents.ts`, wheelZoomFactor(), ALL_STAMP_IDS, hitTestProbeHandle(), ArbiterMode, attachWorkspaceEvents(), cancelActiveStroke() (+6 more)

### Community 85 - "gpu/rng.test.ts"
Cohesion: 0.19
Nodes (17): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0 (+9 more)

### Community 86 - "MockElement"
Cohesion: 0.06
Nodes (25): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+17 more)

### Community 88 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 89 - "MaterialCode"
Cohesion: 0.14
Nodes (11): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+3 more)

### Community 90 - "sim/engine.ts"
Cohesion: 0.22
Nodes (19): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 91 - "`WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 92 - "ViewportCamera"
Cohesion: 0.14
Nodes (13): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+5 more)

### Community 93 - ".step"
Cohesion: 0.33
Nodes (11): runWarmup(), runWarmup(), runWarmup(), runCapacitor(), runWarmup(), runInductorSeed(), runWarmup(), runWarmup() (+3 more)

### Community 94 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`, WGSL_PUMP

### Community 96 - "TimeSeriesRing"
Cohesion: 0.22
Nodes (4): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), TimeSeriesRing

### Community 97 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 98 - "feasibility/scenes.ts"
Cohesion: 0.38
Nodes (9): Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF4Scene(), createF5HairpinScene(), createF6Scene(), createF7Scene() (+1 more)

### Community 99 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.09
Nodes (13): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep (+5 more)

### Community 102 - "DecodedDiagnostics"
Cohesion: 0.43
Nodes (3): Module `src/webgpu/engine.ts`, StageName, DecodedDiagnostics

### Community 103 - "sessionController.test.ts"
Cohesion: 0.29
Nodes (4): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), ADR-0012

### Community 104 - "0019-isotropic-grid-operators-and-neutral-init.md"
Cohesion: 0.17
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 106 - "`WGSL_PUSH` — `src/webgpu/stages/push.ts:28`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 107 - "graph-refresh.sh"
Cohesion: 0.53
Nodes (5): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), graph-refresh.sh script

### Community 108 - "SimulationSession"
Cohesion: 0.11
Nodes (3): GridRect, LessonStep, SimulationSession

### Community 112 - "server-utils.js"
Cohesion: 0.24
Nodes (11): startServer(), currentLans, info, isJson, getNetworkAddresses(), isPidAlive(), isServerProcessAlive(), readServerInfo() (+3 more)

### Community 129 - "serve.js"
Cohesion: 0.18
Nodes (7): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy()

### Community 130 - "README.md"
Cohesion: 0.13
Nodes (19): CPU Reference Engine (ground truth, not a browser fallback), Directed Ammeter Normal Convention, Dual-Axis DSO Oscilloscope (aligned zero, 128-sample averaging), Dual-Engine Architecture (WebGPU + CPU reference), Esirkepov Exact Discrete Charge Conservation, GPU-Native Diagnostics & Double-Buffered Staging Ring (ADR-0017), GPU Step Pipeline (halfB, push, bondEvents, pump, deposit, advanceE, halfB, thermostat, finishStep), Poynting Vector Power-Law Tone Mapping & PSU Pad Masking (+11 more)

### Community 138 - "`WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`

### Community 145 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, WGSL_BONDS

### Community 149 - "mutation-runner.d.mts"
Cohesion: 0.40
Nodes (4): Classification, MutantStatus, MutationPatch, VitestRunResult

## Knowledge Gaps
- **61 isolated node(s):** `/bin/bash`, `PATH`, `ADR-0012`, `Vacuum`, `Metal` (+56 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 759 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **24 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `probes.ts`, `storyboard.ts`, `MaterialCode`, `layout.ts`, `FieldGrid`, `WorldSettings`, `ref_node_path`, `ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks`, `bandProfile.ts`, `painter.ts`, `renderer.test.ts`, `export-graph-docs.ts`, `app.test.ts`, `sim/pump.ts`, `bondDynamics.ts`, `FieldStage`, `Scene`, `wgsl-check.ts`, `GpuState`, `export-wgsl-index.ts`, `Engine`, `share.ts`, `audit-headers.ts`, `ladder-cli.test.ts`, `app.ts`, `measure.ts`, `materials.ts`, `psu.ts`, `normalPair`, `f2-field-before-flow.ts`, `gpu-parity.ts`, `Module Contracts Index (generated)`, `workspaceEvents.ts`, `gpu/rng.test.ts`, `MockElement`, `sim/engine.ts`, `ViewportCamera`, `feasibility/scenes.ts`, `Rng`, `DecodedDiagnostics`, `Module `src/sim/field.ts``?**
  _High betweenness centrality (0.280) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `/bin/bash`, `PATH`, `ADR-0012` to the rest of the system?**
  _61 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `probes.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10884353741496598 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `share.ts` to `probes.ts`, `MaterialCode`, `layout.ts`, `FieldGrid`, `ref_node_path`, `package.json`, `bandProfile.ts`, `painter.ts`, `renderer.test.ts`, `export-graph-docs.ts`, `app.test.ts`, `adversarial-limits.test.ts`, `bondDynamics.ts`, `Scene`, `wgsl-check.ts`, `audit-headers.ts`, `mutation-runner.test.ts`, `ladder-cli.test.ts`, `materials.ts`, `normalPair`, `f2-field-before-flow.ts`, `Module Contracts Index (generated)`, `workspaceEvents.ts`, `gpu/rng.test.ts`, `MockElement`, `sim/engine.ts`, `ViewportCamera`, `feasibility/scenes.ts`, `sessionController.test.ts`, `CASES`, `server-utils.js`?**
  _High betweenness centrality (0.138) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `Engine` (e.g. with `Module `feasibility/gpu-parity.ts`` and `Module `scripts/measure.ts``) actually correct?**
  _`Engine` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `DOM Element Index (generated)` be split into smaller, more focused modules?**
  _Cohesion score 0.038461538461538464 - nodes in this community are weakly interconnected._