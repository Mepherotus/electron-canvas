# Graph Report - Electron Canvas  (2026-10-30)

## Corpus Check
- 246 files · ~273,319 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 1520 nodes · 4556 edges · 81 communities (62 shown, 19 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 406 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `ae8f366f`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- diagnostics.ts
- layout.ts
- helpers.ts
- MockElement
- bondDynamics.ts
- app.test.ts
- GpuState
- probes.ts
- SceneHistoryStack
- overlay.ts
- vitest
- vitest
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- Electron Canvas — Design
- gpu/layout.test.ts
- browser.ts
- Didactical Physics Visualization Guide
- serve.js
- index.ts
- BrowserApp
- SimulationSession
- renderer.test.ts
- app.ts
- SimulationController
- initApp
- ElectronPump
- scripts
- AGENTS.md — Electron Canvas
- MaterialCode
- wgsl-tools/package.json
- compilerOptions
- report-tables.test.ts
- compilerOptions
- forces.ts
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- relaxDirichletPhi
- 4. Exact Codebase Hook Points (Phases `5A` – `5E`)
- appBoxPaint.test.ts
- state.ts
- Decision
- appWorldSettings.test.ts
- MockElement
- Engine
- 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility
- chrome-devtools-mcp/run.sh
- server-utils.d.ts
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- headless_chrome_debug.sh
- test-gpu.sh
- Electron Canvas
- ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- .pollDiagnostics
- WebGPUEngine
- ElectronBoundState
- Engine
- 4. Subsystem Invariants & Core Constraints
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed
- ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL
- ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI
- gpu/deposit.test.ts
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- README.md
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- sessionController.test.ts
- webgpu-debugger.md
- materials.ts
- ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- AGENTS.md — Simulation Core (`src/sim/`)

## God Nodes (most connected - your core abstractions)
1. `Engine` - 114 edges
2. `SimulationSession` - 94 edges
3. `vitest` - 80 edges
4. `MaterialCode` - 78 edges
5. `initApp()` - 73 edges
6. `createScene()` - 70 edges
7. `paintRect()` - 61 edges
8. `GpuState` - 53 edges
9. `siteMaterial()` - 52 edges
10. `WebGPUEngine` - 52 edges

## Surprising Connections (you probably didn't know these)
- `Decision` --references--> `applyHopping()`  [INFERRED]
  docs/adr/0005-non-particle-holes-as-bond-vacancies.md → src/sim/bondDynamics.ts
- `3. Non-Destructive Anchor Resize (`resizeSceneNonDestructive`)` --references--> `isDopantIon()`  [INFERRED]
  docs/UI-UX-SPEC.md → src/sim/bonds.ts
- `Context` --references--> `transitionDelta()`  [INFERRED]
  docs/adr/0018-explicit-solver-regime-configuration.md → src/sim/forces.ts
- `Amendment (October 2026)` --references--> `WorldSettings`  [INFERRED]
  docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md → src/sim/world.ts
- `4.1 Numerical Stability Gate` --references--> `checkStability()`  [INFERRED]
  docs/architecture.md → src/sim/world.ts

## Import Cycles
- None detected.

## Communities (81 total, 19 thin omitted)

### Community 0 - "diagnostics.ts"
Cohesion: 0.07
Nodes (62): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), f1Case (+54 more)

### Community 1 - "layout.ts"
Cohesion: 0.08
Nodes (40): COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, fieldLayout, MATERIAL_TABLE_SIZE, NUCLEUS_STRIDE, packElectrons(), packMaterialFlagsAndValence(), packMaterialTable() (+32 more)

### Community 2 - "helpers.ts"
Cohesion: 0.11
Nodes (14): depositCharge(), FieldGrid, gaussError(), PoissonResult, DEFAULT_RELAX_COUPLING, chargeOf(), fillLinear(), loopWithSwitchScene() (+6 more)

### Community 3 - "MockElement"
Cohesion: 0.06
Nodes (23): TooltipExplanation, UI_STRINGS, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability, hasClosest() (+15 more)

### Community 4 - "bondDynamics.ts"
Cohesion: 0.16
Nodes (32): B. Semiconductor Devices, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc, DIRS (+24 more)

### Community 5 - "app.test.ts"
Cohesion: 0.29
Nodes (4): getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 6 - "GpuState"
Cohesion: 0.08
Nodes (7): BondStage, DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage, GpuState

### Community 7 - "probes.ts"
Cohesion: 0.07
Nodes (35): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Amendment (October 2026), 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux (+27 more)

### Community 9 - "overlay.ts"
Cohesion: 0.06
Nodes (40): ADR-0014, ElectrodeDiscoveryResult, CameraState, ViewportCamera, wheelZoomFactor(), clearElectrodeCache(), discoverElectrodesCached(), drawPill() (+32 more)

### Community 10 - "vitest"
Cohesion: 0.15
Nodes (19): vitest, CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower(), poyntingFluxIn(), regionTemperature() (+11 more)

### Community 11 - "vitest"
Cohesion: 0.25
Nodes (6): unpackSimParams(), FIELDS_WGSL, getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32()

### Community 12 - "ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping"
Cohesion: 0.14
Nodes (12): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity) (+4 more)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 14 - "gpu/layout.test.ts"
Cohesion: 0.17
Nodes (19): createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, WGSL_BONDS, WGSL_FREEING, WGSL_THERMOSTAT, WGSL_FIELD_SAMPLE (+11 more)

### Community 15 - "browser.ts"
Cohesion: 0.12
Nodes (21): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+13 more)

### Community 16 - "Didactical Physics Visualization Guide"
Cohesion: 0.25
Nodes (7): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 17 - "serve.js"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 18 - "index.ts"
Cohesion: 0.17
Nodes (9): dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, __dirname, server, ADR-0012, WORKSPACE_ROOT, @modelcontextprotocol/sdk (+1 more)

### Community 20 - "SimulationSession"
Cohesion: 0.12
Nodes (6): ExperimentUIProfile, PredictionQuestion, BrushTool, SimulationSession, UIStrings, LayerVisibility

### Community 21 - "renderer.test.ts"
Cohesion: 0.09
Nodes (23): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+15 more)

### Community 22 - "app.ts"
Cohesion: 0.09
Nodes (36): 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), 3. Backward-Compatible `LessonStep` Schema Extension, result, ElectrodeConfig, MATERIAL_EDITOR_LABELS, mountApp, ExperimentPreset, CanvasSnapshot (+28 more)

### Community 24 - "initApp"
Cohesion: 0.09
Nodes (16): initApp(), applyElectrodeConfigPatch(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues() (+8 more)

### Community 25 - "ElectronPump"
Cohesion: 0.06
Nodes (31): Amendment (October 2026) — GPU pump parity, ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 1. Resolved Inconsistencies (October 2026) (+23 more)

### Community 26 - "scripts"
Cohesion: 0.06
Nodes (39): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+31 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.11
Nodes (17): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 1. Quick Verification Commands, 1. Strict Layer Dependency Hierarchy, 2. Architecture & Directory Routing, 2. Synchronized ADR & Module Header Amendments, 3. Global Invariants, Memory Layout & Code Style, 3. Mandatory Verification & Entry-Point Stability (+9 more)

### Community 28 - "MaterialCode"
Cohesion: 0.10
Nodes (38): createF2Scene(), createF5HairpinScene(), MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+30 more)

### Community 29 - "wgsl-tools/package.json"
Cohesion: 0.14
Nodes (15): bin, wgsl-tools, description, devDependencies, @types/node@^22.0.0, typescript@^5.7.0, @types/node, typescript (+7 more)

### Community 30 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 31 - "report-tables.test.ts"
Cohesion: 0.27
Nodes (9): emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult, validateEngineState() (+1 more)

### Community 32 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 33 - "forces.ts"
Cohesion: 0.26
Nodes (15): baseMaterialOffset(), borisPush(), computeDelta(), crossMaterialBoundary(), EDGE_EPS, fermiDegeneracyForce(), getSiteOffset(), handleXCrossing() (+7 more)

### Community 34 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.25
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.20
Nodes (12): 4. Zero-Allocation Hot-Path Engineering, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+4 more)

### Community 36 - "4. Exact Codebase Hook Points (Phases `5A` – `5E`)"
Cohesion: 0.15
Nodes (12): 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 3.1 Pixel-Exact Height & Width Budgets, 3. Viewport & Zero-Scrollbar Shell Architecture (`1920 × 1080`), 4. Exact Codebase Hook Points (Phases `5A` – `5E`), Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.1`), Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell (+4 more)

### Community 37 - "appBoxPaint.test.ts"
Cohesion: 0.16
Nodes (4): createPaintModeMockDoc(), getOrCreate(), MockButton, ExpectedInput

### Community 38 - "state.ts"
Cohesion: 0.13
Nodes (21): FULL_STEP, StageName, COUNTER_ACC_SIZE, ELECTRON_STRIDE, ElectronArrays, GpuProbeDef, MAX_PROBES, NucleusArrays (+13 more)

### Community 39 - "Decision"
Cohesion: 0.33
Nodes (8): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Decision, Rejected Alternatives (Do Not Repeat), normalPair(), pcg4d(), uniform01()

### Community 40 - "appWorldSettings.test.ts"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 41 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 42 - "Engine"
Cohesion: 0.13
Nodes (9): Amendment (October 2026), Context, Simulation Core Refactoring Guardrails (October 2026), Engine, clampElectronSpeed(), coreInteraction(), solvePoissonInit(), StabilityReport (+1 more)

### Community 43 - "2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility"
Cohesion: 0.25
Nodes (8): 1. Current Initialization & Buffer Layout Audit, 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`), 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility, 2. Codebase-Grounded Feasibility & Architecture Audit, 2. Numerical Stability Gate Across Grid Presets, 3. Non-Destructive Anchor Resize (`resizeSceneNonDestructive`), 4. Backward-Compatible Lesson & URL Schema (`SerializedExperimentState`), How Each New Phase 5 Feature Operates with Zero Compute Buffer Additions:

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging"
Cohesion: 0.29
Nodes (6): ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 57 - "ElectronBoundState"
Cohesion: 0.50
Nodes (4): ElectronBoundState, Bound, Free, Inactive

### Community 58 - "Engine"
Cohesion: 0.15
Nodes (10): 1. Critique of Full-Reset vs. Surgical Cell Morphing, 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`), 2. Surgical Cell Morphing Algorithm (`morphSceneCells`), BondTopology, EnergyBreakdown, MAX_FREE_ELECTRON_SPEED, Electrons, Nuclei (+2 more)

### Community 59 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.12
Nodes (16): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+8 more)

### Community 61 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.25
Nodes (7): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, A. Passive Components & Continuous Kernels, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):, Particle-in-Cell (PIC) & Semiconductor Modeling Guide

### Community 63 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.29
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 65 - "ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed"
Cohesion: 0.33
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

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

### Community 73 - "gpu/deposit.test.ts"
Cohesion: 0.10
Nodes (21): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants (+13 more)

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 75 - "README.md"
Cohesion: 0.33
Nodes (4): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat)

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 78 - "sessionController.test.ts"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), runFrames(), ADR-0012

### Community 83 - "materials.ts"
Cohesion: 0.31
Nodes (7): 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, DEFAULT_MATERIALS, Material, resetMaterialsToDefault(), updateMaterialSpec(), anchorOf(), farBound()

### Community 84 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.33
Nodes (5): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

## Knowledge Gaps
- **17 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum`, `Metal`, `Insulator` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 466 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **19 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `diagnostics.ts`, `layout.ts`, `helpers.ts`, `MockElement`, `bondDynamics.ts`, `app.test.ts`, `probes.ts`, `overlay.ts`, `vitest`, `gpu/layout.test.ts`, `browser.ts`, `serve.js`, `renderer.test.ts`, `app.ts`, `scripts`, `MaterialCode`, `report-tables.test.ts`, `forces.ts`, `appBoxPaint.test.ts`, `Decision`, `Engine`, `Engine`, `gpu/deposit.test.ts`, `sessionController.test.ts`, `materials.ts`?**
  _High betweenness centrality (0.155) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SimulationSession` (e.g. with `3. Mandatory Verification & Entry-Point Stability` and `Amendment (October 2026)`) actually correct?**
  _`SimulationSession` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `diagnostics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06578947368421052 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `Engine` to `diagnostics.ts`, `layout.ts`, `helpers.ts`, `bondDynamics.ts`, `GpuState`, `probes.ts`, `vitest`, `vitest`, `browser.ts`, `BrowserApp`, `SimulationSession`, `renderer.test.ts`, `app.ts`, `SimulationController`, `initApp`, `ElectronPump`, `MaterialCode`, `forces.ts`, `ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering`, `relaxDirichletPhi`, `state.ts`, `.pushGpuElectrodeState`, `.syncElectrodes`, `Engine`, `gpu/deposit.test.ts`, `materials.ts`?**
  _High betweenness centrality (0.099) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform` and `Executive Audit & Critique of Initial Proposal`) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `layout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08163265306122448 - nodes in this community are weakly interconnected._