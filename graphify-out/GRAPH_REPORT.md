# Graph Report - Electron Canvas  (2026-10-30)

## Corpus Check
- 245 files · ~259,894 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 1495 nodes · 4509 edges · 86 communities (66 shown, 20 thin omitted)
- Extraction: 91% EXTRACTED · 9% INFERRED · 0% AMBIGUOUS · INFERRED: 386 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `a32cb7d0`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- diagnostics.ts
- layout.ts
- helpers.ts
- MockElement
- bondDynamics.ts
- app.ts
- GpuState
- probes.ts
- SceneHistoryStack
- overlay.ts
- experiments.ts
- vitest
- coreInteraction
- Electron Canvas — Design
- gpu/layout.test.ts
- browser.ts
- Didactical Physics Visualization Guide
- serve.js
- Architectural Refactoring & ADR Guardrails (October 2026)
- BrowserApp
- SimulationSession
- renderer.test.ts
- scene.ts
- SimulationController
- initApp
- ElectronPump
- scripts
- AGENTS.md — Electron Canvas
- createScene
- wgsl-tools/package.json
- compilerOptions
- report-tables.test.ts
- compilerOptions
- forces.ts
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- relaxDirichletPhi
- MaterialCode
- appBoxPaint.test.ts
- state.ts
- ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition
- appWorldSettings.test.ts
- MockElement
- Engine
- vitest
- chrome-devtools-mcp/run.sh
- server-utils.d.ts
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- headless_chrome_debug.sh
- test-gpu.sh
- Electron Canvas
- painter.ts
- feasibility/scenes.ts
- 4. Subsystem Invariants & Core Constraints
- WebGPUEngine
- .refreshElectrodes
- Engine
- Electron Canvas Architecture
- WorkspaceEventsController
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- BondStage
- ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed
- fields.ts
- ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL
- ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI
- ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- latticeSinkPairs
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- sessionController.test.ts
- webgpu-debugger.md
- ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius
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
8. `WebGPUEngine` - 52 edges
9. `siteMaterial()` - 51 edges
10. `GpuState` - 51 edges

## Surprising Connections (you probably didn't know these)
- `Decision` --references--> `applyHopping()`  [INFERRED]
  docs/adr/0005-non-particle-holes-as-bond-vacancies.md → src/sim/bondDynamics.ts
- `Consequences & Invariants` --references--> `depositSegment()`  [INFERRED]
  docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md → src/sim/deposit.ts
- `Consequences & Invariants` --references--> `depositRibbonTransfer()`  [INFERRED]
  docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md → src/sim/deposit.ts
- `Decision` --references--> `depositRibbonTransfer()`  [INFERRED]
  docs/adr/0004-16-ribbon-sheet-current-battery-transfer.md → src/sim/deposit.ts
- `Context` --references--> `transitionDelta()`  [INFERRED]
  docs/adr/0018-explicit-solver-regime-configuration.md → src/sim/forces.ts

## Import Cycles
- None detected.

## Communities (86 total, 20 thin omitted)

### Community 0 - "diagnostics.ts"
Cohesion: 0.07
Nodes (59): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), f1Case (+51 more)

### Community 1 - "layout.ts"
Cohesion: 0.09
Nodes (41): 2.1 Intentional Legacy Compatibility Branches in Code, contactBoundaryEdges(), COUNTER_LINES_SIZE, defaultRegimeOf(), ELECTRON_STRIDE, MATERIAL_TABLE_SIZE, NUCLEUS_STRIDE, packCounterLines() (+33 more)

### Community 2 - "helpers.ts"
Cohesion: 0.11
Nodes (21): Simulation Core Refactoring Guardrails (October 2026), depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity(), scratchBarSx, scratchBarSy (+13 more)

### Community 3 - "MockElement"
Cohesion: 0.06
Nodes (24): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability (+16 more)

### Community 4 - "bondDynamics.ts"
Cohesion: 0.14
Nodes (35): B. Semiconductor Devices, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, computeVacancyCentroidX(), applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc (+27 more)

### Community 5 - "app.ts"
Cohesion: 0.13
Nodes (16): ElectrodeConfig, MATERIAL_EDITOR_LABELS, mountApp, ExperimentDefinition, PredictionQuestion, CanvasSnapshot, CANONICAL_WORLD_SETTINGS_DEFAULTS, ElectrodeConfigUIFeedback (+8 more)

### Community 6 - "GpuState"
Cohesion: 0.09
Nodes (8): fieldLayout, SimParamsValues, DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage, GpuState

### Community 7 - "probes.ts"
Cohesion: 0.10
Nodes (25): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Amendment (October 2026), 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, lineCurrent(), sampleJx(), sampleJy() (+17 more)

### Community 9 - "overlay.ts"
Cohesion: 0.10
Nodes (27): ADR-0014, ElectrodeDiscoveryResult, CameraState, wheelZoomFactor(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+19 more)

### Community 10 - "experiments.ts"
Cohesion: 0.21
Nodes (12): result, regionTemperature(), Scene, ExperimentPreset, getExperimentById(), STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportAllLessonsToDirectory() (+4 more)

### Community 11 - "vitest"
Cohesion: 0.18
Nodes (9): CANONICAL_LESSON_WORLD, anchorOf(), farBound(), getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32(), mixedScene() (+1 more)

### Community 12 - "coreInteraction"
Cohesion: 0.06
Nodes (33): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026) (+25 more)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 14 - "gpu/layout.test.ts"
Cohesion: 0.19
Nodes (17): createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, WGSL_THERMOSTAT, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0 (+9 more)

### Community 15 - "browser.ts"
Cohesion: 0.14
Nodes (16): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+8 more)

### Community 16 - "Didactical Physics Visualization Guide"
Cohesion: 0.25
Nodes (7): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 17 - "serve.js"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 18 - "Architectural Refactoring & ADR Guardrails (October 2026)"
Cohesion: 0.50
Nodes (4): 1. Strict Layer Dependency Hierarchy, 2. Synchronized ADR & Module Header Amendments, 3. Mandatory Verification & Entry-Point Stability, Architectural Refactoring & ADR Guardrails (October 2026)

### Community 20 - "SimulationSession"
Cohesion: 0.11
Nodes (3): ExperimentUIProfile, BrushTool, SimulationSession

### Community 21 - "renderer.test.ts"
Cohesion: 0.06
Nodes (32): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+24 more)

### Community 22 - "scene.ts"
Cohesion: 0.19
Nodes (17): 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), Probe, base64UrlToUint8Array(), decodeExperimentHash(), decodeRleBase64Url(), deserializeScene(), encodeExperimentHash(), encodeRleBase64Url() (+9 more)

### Community 23 - "SimulationController"
Cohesion: 0.09
Nodes (3): ProbeManager, SimulationController, makeController()

### Community 24 - "initApp"
Cohesion: 0.12
Nodes (18): Amendment (October 2026), Decision, initApp(), applyElectrodeConfigPatch(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines() (+10 more)

### Community 26 - "scripts"
Cohesion: 0.06
Nodes (39): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+31 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.13
Nodes (13): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 1. Quick Verification Commands, 2. Architecture & Directory Routing, 3. Global Invariants, Memory Layout & Code Style, 4. PIC Physics & Device Modeling Rules, 5. Didactical & Mobile UX Rules, 6. Headless WebGPU (Dawn) & Test Suite Rules (+5 more)

### Community 28 - "createScene"
Cohesion: 0.17
Nodes (22): createF2Scene(), createF5HairpinScene(), createScene(), paintRect(), buildF1Scene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene() (+14 more)

### Community 29 - "wgsl-tools/package.json"
Cohesion: 0.08
Nodes (24): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+16 more)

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
Cohesion: 0.19
Nodes (16): baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), crossMaterialBoundary(), EDGE_EPS, fermiDegeneracyForce(), getSiteOffset() (+8 more)

### Community 34 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.29
Nodes (6): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.24
Nodes (10): 4. Zero-Allocation Hot-Path Engineering, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context, Decision (+2 more)

### Community 36 - "MaterialCode"
Cohesion: 0.12
Nodes (14): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+6 more)

### Community 37 - "appBoxPaint.test.ts"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 38 - "state.ts"
Cohesion: 0.11
Nodes (23): ContactSite, FULL_STEP, StageName, COUNTER_ACC_SIZE, DIAGNOSTIC_STAGING_SIZE, ElectronArrays, GpuProbeDef, MAX_PROBES (+15 more)

### Community 39 - "ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition"
Cohesion: 0.33
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "appWorldSettings.test.ts"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 41 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 42 - "Engine"
Cohesion: 0.13
Nodes (12): Engine, BoundaryEdge, DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, evaluateElectrodeVoltage(), isConductionNeighbor(), syncElectrodesFromSourceVoltage() (+4 more)

### Community 43 - "vitest"
Cohesion: 0.18
Nodes (6): vitest, PoissonResult, DEFAULT_FERMI_PRESSURE, DEFAULT_RELAX_COUPLING, DEFAULT_WORLD, meanBoundDisplacementX()

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "painter.ts"
Cohesion: 0.28
Nodes (13): ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial(), computeBrushFootprint() (+5 more)

### Community 54 - "feasibility/scenes.ts"
Cohesion: 0.24
Nodes (11): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), createF1Scene(), createF3Scene(), createF4Scene(), createF5SpiralScene() (+3 more)

### Community 55 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.29
Nodes (7): 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope, 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, 4. Subsystem Invariants & Core Constraints

### Community 56 - "WebGPUEngine"
Cohesion: 0.11
Nodes (4): 1. Resolved Inconsistencies (October 2026), GpuStage, WebGPUEngine, DecodedDiagnostics

### Community 58 - "Engine"
Cohesion: 0.11
Nodes (15): CrossingCounter, EnergyBreakdown, MAX_FREE_ELECTRON_SPEED, ElectronBoundState, Bound, Free, Inactive, Electrons (+7 more)

### Community 59 - "Electron Canvas Architecture"
Cohesion: 0.25
Nodes (8): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 5.1 Curated Curriculum Presets (`src/ui/experiments.ts`), 5.2 Teacher Lesson Authoring UI (`#dialog-author-lesson`), 5. Curated Curriculum Presets & Teacher Lesson Authoring, Electron Canvas Architecture, Module Responsibilities:

### Community 61 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.25
Nodes (7): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, A. Passive Components & Continuous Kernels, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):, Particle-in-Cell (PIC) & Semiconductor Modeling Guide

### Community 62 - "ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep"
Cohesion: 0.50
Nodes (4): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Consequences & Invariants, Context, Rejected Alternatives (Do Not Repeat)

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

### Community 73 - "ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents"
Cohesion: 0.19
Nodes (7): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), WorldSettings

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 76 - "latticeSinkPairs"
Cohesion: 0.32
Nodes (7): 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, capturePartner(), latticeSinkPairs(), nucleusOfSiteMap()

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 78 - "sessionController.test.ts"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), runFrames(), ADR-0012

### Community 82 - "ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius"
Cohesion: 0.29
Nodes (6): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Amendment (October 2026) — Regime flags on the GPU, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 83 - "materials.ts"
Cohesion: 0.38
Nodes (6): 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, DEFAULT_MATERIALS, Material, MATERIALS, resetMaterialsToDefault(), updateMaterialSpec()

### Community 84 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.33
Nodes (5): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

## Knowledge Gaps
- **17 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum`, `Metal`, `Insulator` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 459 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `diagnostics.ts`, `layout.ts`, `helpers.ts`, `MockElement`, `bondDynamics.ts`, `app.ts`, `probes.ts`, `overlay.ts`, `experiments.ts`, `vitest`, `coreInteraction`, `gpu/layout.test.ts`, `browser.ts`, `serve.js`, `renderer.test.ts`, `scene.ts`, `scripts`, `report-tables.test.ts`, `forces.ts`, `MaterialCode`, `Engine`, `painter.ts`, `feasibility/scenes.ts`, `Engine`, `fields.ts`, `sessionController.test.ts`?**
  _High betweenness centrality (0.150) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SimulationSession` (e.g. with `3. Mandatory Verification & Entry-Point Stability` and `Amendment (October 2026)`) actually correct?**
  _`SimulationSession` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `diagnostics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.07008547008547009 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `Engine` to `diagnostics.ts`, `layout.ts`, `helpers.ts`, `bondDynamics.ts`, `app.ts`, `GpuState`, `probes.ts`, `experiments.ts`, `vitest`, `coreInteraction`, `BrowserApp`, `SimulationSession`, `renderer.test.ts`, `SimulationController`, `ElectronPump`, `forces.ts`, `ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering`, `relaxDirichletPhi`, `MaterialCode`, `state.ts`, `vitest`, `.pushGpuElectrodeState`, `feasibility/scenes.ts`, `WebGPUEngine`, `.refreshElectrodes`, `Engine`, `ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform` and `Executive Audit & Critique of Initial Proposal`) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `layout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08687943262411348 - nodes in this community are weakly interconnected._