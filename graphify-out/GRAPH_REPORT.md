# Graph Report - Electron Canvas  (2026-11-02)

## Corpus Check
- 281 files · ~392,012 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 2119 nodes · 5941 edges · 125 communities (103 shown, 22 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 530 edges (avg confidence: 0.9)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `f99fe818`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- diagnostics.ts
- layout.ts
- vitest
- MockElement
- siteMaterial
- psu.ts
- GpuState
- probes.ts
- SceneHistoryStack
- overlay.ts
- Engine
- vitest
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- Electron Canvas — Design
- gpu/layout.test.ts
- browser.ts
- Didactical Physics Visualization Guide
- serve.js
- DOM Element Index (generated)
- BrowserApp
- SimulationSession
- renderer.test.ts
- share.ts
- SimulationController
- initApp
- ElectronPump
- scripts
- AGENTS.md — Electron Canvas
- scene.ts
- wgsl-tools/package.json
- compilerOptions
- report-tables.test.ts
- compilerOptions
- forces.ts
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- relaxDirichletPhi
- Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)
- appBoxPaint.test.ts
- state.ts
- Decision
- appWorldSettings.test.ts
- MockElement
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility
- ladder.ts
- chrome-devtools-mcp/run.sh
- server-utils.d.ts
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- headless_chrome_debug.sh
- test-gpu.sh
- Electron Canvas
- ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- WebGPUEngine
- ViewportCamera
- .refreshElectrodes
- strings.ts
- sim/engine.ts
- app.ts
- painter.ts
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- scripts
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- storyboard.test.ts
- ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed
- measure.ts
- ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL
- ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI
- ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- siteMaterial
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- Lesson & Storyboard Index (generated)
- webgpu-debugger.md
- .create
- MaterialCode
- Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification)
- WorkspaceEventsController
- IMPLEMENTATION-LADDER.md
- storyboard.ts
- 2.1 Intentional Legacy Compatibility Branches in Code
- serve.js
- WGSL Shader Index (generated)
- PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`)
- export-wgsl-index.ts
- Routing Rules
- Routing Rules
- First-Principles Refactoring Roadmap (4-Phase Plan)
- Architectural Refactoring & ADR Guardrails (October 2026)
- BondStage
- External Elephant + Local DAG Ladder Skill
- External Elephant + Local DAG Ladder Skill
- ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition
- ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep
- 3.3 Canvas HUD Safe-Frame Contract
- wgsl-tools
- export-graph-docs.ts
- latticeSinkPairs
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- app.test.ts
- ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`
- `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`
- `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`
- 6. Coordinate Transform Contract (`screenToGrid` / `gridToScreen`)
- `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`
- `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`
- PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`)
- `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`
- graph-refresh.sh
- AGENTS.md — Simulation Core (`src/sim/`)

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 129 edges
2. `Engine` - 124 edges
3. `MaterialCode` - 99 edges
4. `vitest` - 86 edges
5. `initApp()` - 85 edges
6. `createScene()` - 75 edges
7. `paintRect()` - 69 edges
8. `siteMaterial()` - 61 edges
9. `WebGPUEngine` - 54 edges
10. `GpuState` - 54 edges

## Surprising Connections (you probably didn't know these)
- `12. Living Implementation Ladder & External Elephant Workflow (Phase-Agnostic DAG Orchestrator)` --references--> `validateLadder()`  [INFERRED]
  AGENTS.md → scripts/ladder.ts
- `Decision` --references--> `applyHopping()`  [INFERRED]
  docs/adr/0005-non-particle-holes-as-bond-vacancies.md → src/sim/bondDynamics.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Consequences & Invariants` --references--> `depositSegment()`  [INFERRED]
  docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md → src/sim/deposit.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Communities (125 total, 22 thin omitted)

### Community 0 - "diagnostics.ts"
Cohesion: 0.07
Nodes (64): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), f1Case (+56 more)

### Community 1 - "layout.ts"
Cohesion: 0.09
Nodes (41): 2.1 Intentional Legacy Compatibility Branches in Code, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, fieldLayout, MATERIAL_TABLE_SIZE, NUCLEUS_STRIDE (+33 more)

### Community 2 - "vitest"
Cohesion: 0.07
Nodes (17): Context, Executive Audit & Critique of Initial Proposal, Phase `PHYS-0C`: Contact-Edge Charge Bunching & Energy-Consistent Fermi Pressure, Simulation Core Refactoring Guardrails (October 2026), depositCharge(), depositCurrent(), depositSegment(), ensureDepositScratchCapacity() (+9 more)

### Community 3 - "MockElement"
Cohesion: 0.10
Nodes (3): MockDocument, MockElement, parseHtmlIntoMockDoc()

### Community 4 - "siteMaterial"
Cohesion: 0.10
Nodes (48): B. Semiconductor Devices, Functions of `WGSL_BOND_HELPERS`, Phase `5E`: "On-Rails" Multi-Step Storyboard Player, Surgical Cell Morphing & Teacher Keyframe Recorder, Phase `PHYS-0B`: Dielectric Integrity — Energy-Based Insulator Ionization & L04 Leak-Free Capacitor, 1. Critique of Full-Reset vs. Surgical Cell Morphing, 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`), 2. Surgical Cell Morphing Algorithm (`morphSceneCells`), computeVacancyCentroidX() (+40 more)

### Community 5 - "psu.ts"
Cohesion: 0.20
Nodes (9): BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, isConductionNeighbor(), syncElectrodesFromSourceVoltage(), ElectrodeConfig (+1 more)

### Community 6 - "GpuState"
Cohesion: 0.08
Nodes (6): DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage, GpuState

### Community 7 - "probes.ts"
Cohesion: 0.09
Nodes (31): BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample, BandProfileState, computeLocalDopingOffset(), createBandProfileState(), DEPLETION_FIELD_THRESHOLD (+23 more)

### Community 9 - "overlay.ts"
Cohesion: 0.16
Nodes (22): ElectrodeDiscoveryResult, computeSafeRect(), clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+14 more)

### Community 10 - "Engine"
Cohesion: 0.13
Nodes (20): fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower(), lineCurrent(), poyntingFluxIn(), regionCharge(), regionTemperature() (+12 more)

### Community 11 - "vitest"
Cohesion: 0.20
Nodes (8): ADR-0020, vitest, PoissonResult, solvePoissonInit(), DEFAULT_FERMI_PRESSURE, DEFAULT_WORLD, getExperimentById(), STAGE1_EXPERIMENTS

### Community 12 - "ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping"
Cohesion: 0.25
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 14 - "gpu/layout.test.ts"
Cohesion: 0.17
Nodes (18): createComputePipelines(), ShaderCompileError, WGSL_BONDS, WGSL_FREEING, FIELDS_WGSL, WGSL_FIELDS, WGSL_THERMOSTAT, WGSL_FIELD_SAMPLE (+10 more)

### Community 15 - "browser.ts"
Cohesion: 0.12
Nodes (21): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+13 more)

### Community 16 - "Didactical Physics Visualization Guide"
Cohesion: 0.29
Nodes (6): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 17 - "serve.js"
Cohesion: 0.24
Nodes (11): startServer(), currentLans, info, isJson, getNetworkAddresses(), isPidAlive(), isServerProcessAlive(), readServerInfo() (+3 more)

### Community 18 - "DOM Element Index (generated)"
Cohesion: 0.04
Nodes (52): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-hud` (+44 more)

### Community 19 - "BrowserApp"
Cohesion: 0.06
Nodes (3): 4. Free-Design Authoring Ergonomics & Teacher Mode, MaterialPatch, BrowserApp

### Community 20 - "SimulationSession"
Cohesion: 0.08
Nodes (7): GridRect, ExperimentUIProfile, LessonCallout, LessonStep, AuthoringAppLike, NonDestructiveResizeResult, SimulationSession

### Community 21 - "renderer.test.ts"
Cohesion: 0.09
Nodes (26): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+18 more)

### Community 22 - "share.ts"
Cohesion: 0.15
Nodes (21): 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), Phase `UI-1`: Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading, Probe, applyElectrodeConfigPatch(), base64UrlToUint8Array(), decodeExperimentHash(), decodeRleBase64Url(), deserializeExperimentState (+13 more)

### Community 23 - "SimulationController"
Cohesion: 0.13
Nodes (3): materialCounts(), SimulationController, makeController()

### Community 24 - "initApp"
Cohesion: 0.07
Nodes (22): Entry #5 — `initApp()` Lexical TDZ & Class-Isolation Test Blindspots, Phase `UX-3`: Mobile Layout & Touch Targets (Visual Review), initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), getProbeRing(), pushGpuElectrodeState() (+14 more)

### Community 25 - "ElectronPump"
Cohesion: 0.08
Nodes (18): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+10 more)

### Community 26 - "scripts"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.14
Nodes (12): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 12. Living Implementation Ladder & External Elephant Workflow (Phase-Agnostic DAG Orchestrator), 1. Quick Verification Commands, 2. Architecture & Directory Routing, 3. Global Invariants, Memory Layout & Code Style, 5. Didactical & Mobile UX Rules, 7. Local Network Server & IP Querying Protocol (+4 more)

### Community 28 - "scene.ts"
Cohesion: 0.08
Nodes (38): createScene(), paintRect(), buildF1LoopScene(), buildF1Scene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene(), buildF7bScene() (+30 more)

### Community 29 - "wgsl-tools/package.json"
Cohesion: 0.08
Nodes (24): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+16 more)

### Community 30 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 31 - "report-tables.test.ts"
Cohesion: 0.19
Nodes (10): emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult, validateEngineState() (+2 more)

### Community 32 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 33 - "forces.ts"
Cohesion: 0.35
Nodes (12): Functions of `WGSL_PUSH`, baseMaterialOffset(), computeDelta(), crossMaterialBoundary(), getSiteOffset(), handleXCrossing(), handleYCrossing(), isConductorMaterial() (+4 more)

### Community 34 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.29
Nodes (6): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.18
Nodes (13): 4. PIC Physics & Device Modeling Rules, 6. Headless WebGPU (Dawn) & Test Suite Rules, 4. Zero-Allocation Hot-Path Engineering, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning (+5 more)

### Community 36 - "Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)"
Cohesion: 0.22
Nodes (9): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 5.1 Pointer hit-testing priority (`pointerdown` on the canvas stack), 5.2 Pointer state machine, 5.3 Keyboard map & chord arbitration, 5. Pointer, Zoom & Keyboard Arbitration (single `PointerArbiter`) (+1 more)

### Community 37 - "appBoxPaint.test.ts"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 38 - "state.ts"
Cohesion: 0.13
Nodes (21): ContactSite, FULL_STEP, StageName, COUNTER_ACC_SIZE, ElectronArrays, GpuProbeDef, MAX_PROBES, NucleusArrays (+13 more)

### Community 39 - "Decision"
Cohesion: 0.29
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Consequences & Invariants, Decision, Rejected Alternatives (Do Not Repeat), Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair() (+2 more)

### Community 40 - "appWorldSettings.test.ts"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 41 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 42 - "ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping"
Cohesion: 0.29
Nodes (7): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 43 - "2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility"
Cohesion: 0.29
Nodes (7): 1. Current Initialization & Buffer Layout Audit, 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`), 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility, 2. Codebase-Grounded Feasibility & Architecture Audit, 2. Numerical Stability Gate Across Grid Presets, 4. Backward-Compatible Lesson & URL Schema (`SerializedExperimentState`), How Each New Phase 5 Feature Operates with Zero Compute Buffer Additions:

### Community 44 - "ladder.ts"
Cohesion: 0.06
Nodes (70): Elephant-Ladder Dogfood Log, Entry #1 — Phase `5C` Pre-Flight: Why `mode: full` Beat `HEAD~3` Diff-Only Packing, Entry #2 — Phase `5C` Live Browser Verification: CSS Grid Auto-Placement Trap & Teacher Drawer Hydration, Entry #3 — Dual `full` + `delta` Artifact Pack Architecture (~85% Turn 2+ Token Reduction), 1. Concept & Motivation: Hybrid Elephant–Goldfish Architecture, 2. Why Start Fresh External Elephant Chats via Artifact Packs (`elephant-pack-latest.md`), 3. The 4-Step Phase Loop Diagram & Commands, 4. Quick Command Reference (+62 more)

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging"
Cohesion: 0.29
Nodes (6): ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 54 - "WebGPUEngine"
Cohesion: 0.09
Nodes (15): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Amendment (October 2026), Decision, Phase `PARITY-1`: Test/App Measurement Parity — Storyboard Replay Harness, GPU Warmup Sync, HUD Readout Fixes & Lesson-Regime Feasibility, frame(), computeLatestAveragedValue() (+7 more)

### Community 55 - "ViewportCamera"
Cohesion: 0.11
Nodes (13): Entry #4 — Pre-5E Ergonomics: Viewport Transition Lag, Box Corner Footprint, Untracked Delta Inclusions & Modular Split, CameraAnimation, CameraState, CanvasRect, clampVal(), fitZoomForRect(), GridPointResult, gridToScreen() (+5 more)

### Community 57 - "strings.ts"
Cohesion: 0.14
Nodes (21): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability (+13 more)

### Community 58 - "sim/engine.ts"
Cohesion: 0.11
Nodes (20): Amendment (October 2026), Phase `6B`: Curriculum Block B — Semiconductors, Extrinsic Doping & The PN Diode (`Lessons L06 – L08`), CrossingCounter, EnergyBreakdown, borisPush(), coreInteraction(), EDGE_EPS, MAX_FERMI_FORCE (+12 more)

### Community 59 - "app.ts"
Cohesion: 0.14
Nodes (21): DEFAULT_RELAX_COUPLING, StabilityReport, mountApp, ExperimentDefinition, PredictionQuestion, ensureMaterialEditorDOM(), MATERIAL_EDITOR_LABELS, MaterialEditorAppLike (+13 more)

### Community 60 - "painter.ts"
Cohesion: 0.12
Nodes (27): OverlayRenderState, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+19 more)

### Community 61 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.25
Nodes (7): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, A. Passive Components & Continuous Kernels, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):, Particle-in-Cell (PIC) & Semiconductor Modeling Guide

### Community 62 - "scripts"
Cohesion: 0.07
Nodes (27): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+19 more)

### Community 63 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.29
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 64 - "storyboard.test.ts"
Cohesion: 0.21
Nodes (8): 3. Backward-Compatible `LessonStep` Schema Extension, result, ExperimentPreset, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest, LessonManifestEntry

### Community 65 - "ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed"
Cohesion: 0.33
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 66 - "measure.ts"
Cohesion: 0.07
Nodes (41): 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, Phase `PHYS-0`: Inductive Flyback Fidelity — Physical Switch Gap, Inner-Contact Flux Leak & Transit-Aware Flyback Metric, attachCounters(), buildChannels(), Channel, ChannelStats, ComboReport, fmt() (+33 more)

### Community 67 - "ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL"
Cohesion: 0.33
Nodes (5): ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 68 - "ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge"
Cohesion: 0.33
Nodes (5): ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 69 - "ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks"
Cohesion: 0.33
Nodes (5): ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 70 - "ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band"
Cohesion: 0.33
Nodes (5): ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 71 - "ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity"
Cohesion: 0.33
Nodes (5): ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 72 - "ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI"
Cohesion: 0.33
Nodes (5): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 73 - "ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents"
Cohesion: 0.32
Nodes (7): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), depositRibbonTransfer()

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 76 - "siteMaterial"
Cohesion: 0.17
Nodes (16): ADR-0014, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode, attachWorkspaceEvents() (+8 more)

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 78 - "Lesson & Storyboard Index (generated)"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 82 - ".create"
Cohesion: 0.21
Nodes (7): Phase `5A`: Single-Row Top Bar, Zero-Scrollbar 4-Column Shell, `#teacher-drawer`, HUD Safe-Frame & Live Material/Cell Telemetry, packElectrons(), packMaterialFlagsAndValence(), packMaterialTable(), packNuclei(), packSpots(), buildPumpAux()

### Community 83 - "MaterialCode"
Cohesion: 0.17
Nodes (12): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+4 more)

### Community 84 - "Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification)"
Cohesion: 0.33
Nodes (6): Completed Historical Baseline (`1` – `4B`), Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification), Global Architectural Guardrails (Apply to All Phases), Master Execution Matrix, Phase Template (Copy-Paste for Future Phases `7A+`, `8.1`, `PERF-1`, etc.), Worker Contract (applies to every phase; added by the Elephant review, November 2026)

### Community 86 - "IMPLEMENTATION-LADDER.md"
Cohesion: 0.20
Nodes (8): PART III: Phase PHYS — First-Principles Magic-Number Elimination & Solver De-Calibration (`PHYS-1` – `PHYS-3`), PART IV: Open-Source Licensing & Public Release (`7A`), Phase `7A`: AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging, Phase `PHYS-1`: Tier 1 Magic-Number Elimination — Relativistic Boris Push, Unified `relaxCoupling` & Contact/Turn-On De-Tuning, Phase `PHYS-2`: Tier 2 Field & Contact De-Calibration — Helmholtz Longitudinal Projection, Field-Driven Ohmic Contacts & Boltzmann Bound Scaling, Phase `PHYS-3`: Tier 3 Semiconductor Bond & Interface De-Calibration — Continuous Orbital Potential & Energy-Conserving Band Transitions, Phase `UX-1`: Guided-Lesson Chrome & Information Design (Visual Review), Phase `UX-2`: Canvas Visual Hierarchy (Visual Review)

### Community 87 - "storyboard.ts"
Cohesion: 0.16
Nodes (14): ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects(), gridRectToScreenRect() (+6 more)

### Community 88 - "2.1 Intentional Legacy Compatibility Branches in Code"
Cohesion: 0.29
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 89 - "serve.js"
Cohesion: 0.18
Nodes (7): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy()

### Community 90 - "WGSL Shader Index (generated)"
Cohesion: 0.11
Nodes (18): Bindings of `WGSL_FIELDS`, Bindings of `WGSL_GROUP0`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELD_SAMPLE`, Functions of `WGSL_FIELDS`, Functions of `WGSL_FIXED`, Functions of `WGSL_GROUP0`, Functions of `WGSL_SITES` (+10 more)

### Community 91 - "PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`)"
Cohesion: 0.17
Nodes (12): PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`), Phase `5B`: Camera Safe-Rect Controller, Unified `PointerArbiter`, Dynamic Grid Resizer & CAD Painter Tools, Phase `5C`: Canvas Visual Hierarchy, De-Collided Multi-Probes & WebGPU Field/Charge Overlays, Phase `5D`: Hardware-Style Oscilloscope (`Y-T` / `X-Y` Curve Tracer, Multi-Trace) & Live `1D Band & Potential Profile` Dock, Phase `5F`: Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration, 3. Non-Destructive Anchor Resize (`resizeSceneNonDestructive`), 4. Exact Codebase Hook Points (Phases `5A` – `5E`), Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell (+4 more)

### Community 92 - "export-wgsl-index.ts"
Cohesion: 0.17
Nodes (14): collectWgslModules(), composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+6 more)

### Community 93 - "Routing Rules"
Cohesion: 0.20
Nodes (9): 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`), 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`), 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`), 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`), 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`), 6. Pre-Execution Goldfish Audit (`goldfish <ID>`), 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`), `/ladder` — Implementation Ladder DAG & External Elephant Workflow (+1 more)

### Community 94 - "Routing Rules"
Cohesion: 0.20
Nodes (9): 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`), 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`), 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`), 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`), 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`), 6. Pre-Execution Goldfish Audit (`goldfish <ID>`), 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`), `/ladder` — Implementation Ladder DAG & External Elephant Skill (+1 more)

### Community 95 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.17
Nodes (11): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, First-Principles Refactoring Roadmap (4-Phase Plan), Next Stage: Phase 5 UI/UX & Phase 6 Interactive Curriculum Ladder, Phase 1: Langevin Plasma-Wave Damping, Contact-to-Wire Equilibrium & Canonical Preset Defaults (Implemented) (+3 more)

### Community 96 - "Architectural Refactoring & ADR Guardrails (October 2026)"
Cohesion: 0.50
Nodes (4): 1. Strict Layer Dependency Hierarchy, 2. Synchronized ADR & Module Header Amendments, 3. Mandatory Verification & Entry-Point Stability, Architectural Refactoring & ADR Guardrails (October 2026)

### Community 98 - "External Elephant + Local DAG Ladder Skill"
Cohesion: 0.29
Nodes (6): 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill

### Community 99 - "External Elephant + Local DAG Ladder Skill"
Cohesion: 0.29
Nodes (6): 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill

### Community 100 - "ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition"
Cohesion: 0.33
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 101 - "ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep"
Cohesion: 0.17
Nodes (13): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026), Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat), Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT` (+5 more)

### Community 102 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.29
Nodes (7): 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2. Safe rect and camera fit, 3.1 Pixel-Exact Height & Width Budgets, 3.2 Teacher Drawer (`#teacher-drawer`) — Fitting Teacher Controls Without Scrollbars, 3.3 Canvas HUD Safe-Frame Contract, 3. Callout placement and protect-rect avoidance, 3. Viewport & Zero-Scrollbar Shell Architecture (`1920 × 1080`)

### Community 104 - "export-graph-docs.ts"
Cohesion: 0.20
Nodes (13): attr(), corpusDrift(), DomNode, fmt(), GRAPH_DOCS, HEADER(), OUT_DIR, parseDomIds() (+5 more)

### Community 105 - "latticeSinkPairs"
Cohesion: 0.20
Nodes (11): Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog (+3 more)

### Community 106 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 107 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 108 - "app.test.ts"
Cohesion: 0.29
Nodes (4): getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 109 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.29
Nodes (6): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 110 - "`WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 111 - "`WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 112 - "`WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_PUMP`, Functions of `WGSL_PUMP`, `WGSL_PUMP` — `src/webgpu/stages/pump.ts:25`, Workgroup memory of `WGSL_PUMP`

### Community 113 - "6. Coordinate Transform Contract (`screenToGrid` / `gridToScreen`)"
Cohesion: 0.33
Nodes (6): 6.1 Conventions, 6.2 Forward and inverse affine maps, 6.3 Pixel-lock rules (brushes, probes, tooltips, leader lines), 6.4 Zoom contract, 6.5 Safe-rect fitting, step animation, resize invariants, 6. Coordinate Transform Contract (`screenToGrid` / `gridToScreen`)

### Community 114 - "`WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_DEPOSIT`, Entry points of `WGSL_DEPOSIT`, Functions of `WGSL_DEPOSIT`, `WGSL_DEPOSIT` — `src/webgpu/stages/deposit.ts:18`, shape1D()

### Community 115 - "`WGSL_PUSH` — `src/webgpu/stages/push.ts:28`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`

### Community 116 - "PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`)"
Cohesion: 0.40
Nodes (5): PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`), Phase `6.0`: Headless Device & Circuit Physics Feasibility Gate (`BJT`, `JFET`, `RC Filters`, `Flip-Flop`, `Astable`), Phase `6A`: Curriculum Block A — Foundations of Electrodynamics (`Lessons L01 – L05`), Phase `6C`: Curriculum Block C — Three-Terminal Transistors: `BJT`, `MOSFET` & `JFET` (`Lessons L09 – L11`), Phase `6D`: Curriculum Block D — Analog Filters, Flip-Flops & Multivibrators (`Lessons L12 – L15`)

### Community 117 - "`WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`"
Cohesion: 0.50
Nodes (4): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`

### Community 118 - "graph-refresh.sh"
Cohesion: 0.67
Nodes (3): PATH, refresh_report_freshness(), graph-refresh.sh script

## Knowledge Gaps
- **20 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `/bin/bash`, `PATH`, `Vacuum` (+15 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 727 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **22 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `diagnostics.ts`, `layout.ts`, `siteMaterial`, `probes.ts`, `overlay.ts`, `Engine`, `gpu/layout.test.ts`, `browser.ts`, `serve.js`, `renderer.test.ts`, `share.ts`, `scripts`, `scene.ts`, `report-tables.test.ts`, `Decision`, `ViewportCamera`, `strings.ts`, `sim/engine.ts`, `painter.ts`, `storyboard.test.ts`, `siteMaterial`, `app.test.ts`?**
  _High betweenness centrality (0.103) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SimulationSession` (e.g. with `3. Mandatory Verification & Entry-Point Stability` and `Amendment (October 2026)`) actually correct?**
  _`SimulationSession` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `/bin/bash` to the rest of the system?**
  _20 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `diagnostics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06505050505050505 - nodes in this community are weakly interconnected._
- **Why does `SimulationSession` connect `SimulationSession` to `diagnostics.ts`, `siteMaterial`, `psu.ts`, `probes.ts`, `SceneHistoryStack`, `Engine`, `vitest`, `BrowserApp`, `renderer.test.ts`, `share.ts`, `SimulationController`, `initApp`, `scene.ts`, `report-tables.test.ts`, `WebGPUEngine`, `.refreshElectrodes`, `sim/engine.ts`, `app.ts`, `painter.ts`, `storyboard.test.ts`, `siteMaterial`, `MaterialCode`, `storyboard.ts`, `Architectural Refactoring & ADR Guardrails (October 2026)`, `app.test.ts`?**
  _High betweenness centrality (0.089) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `Engine` (e.g. with `Amendment (October 2026) — GPU-driven electrode pinning` and `Phase `PARITY-1`: Test/App Measurement Parity — Storyboard Replay Harness, GPU Warmup Sync, HUD Readout Fixes & Lesson-Regime Feasibility`) actually correct?**
  _`Engine` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `layout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.0851063829787234 - nodes in this community are weakly interconnected._