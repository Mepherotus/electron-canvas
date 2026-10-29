# Graph Report - Electron Canvas  (2026-10-29)

## Corpus Check
- 244 files · ~247,106 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 1444 nodes · 4331 edges · 88 communities (70 shown, 18 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 340 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `618470b7`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- diagnostics.ts
- layout.ts
- sim/engine.ts
- MockElement
- scene.ts
- siteMaterial
- GpuState
- probes.ts
- tier5-adversarial.test.ts
- overlay.ts
- app.test.ts
- WebGPUEngine
- Electron Canvas — Design
- gpu/rng.test.ts
- browser.ts
- state.ts
- serve.js
- SceneHistoryStack
- BrowserApp
- SimulationSession
- renderer.ts
- share.ts
- initApp
- ElectronPump
- package.json
- AGENTS.md — Electron Canvas
- createScene
- wgsl-tools/package.json
- compilerOptions
- report-tables.test.ts
- compilerOptions
- forces.ts
- MaterialCode
- relaxDirichletPhi
- BondStage
- appBoxPaint.test.ts
- ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- helpers.ts
- appWorldSettings.test.ts
- MockElement
- scripts
- Decision
- WebGPU & WGSL Engineering Guide
- chrome-devtools-mcp/run.sh
- server-utils.d.ts
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- headless_chrome_debug.sh
- test-gpu.sh
- Electron Canvas
- strings.ts
- SimulationController
- depositSegment
- .writeParams
- index.ts
- sim/pump.ts
- 4. Subsystem Invariants & Core Constraints
- WorkspaceEventsController
- requestSimDevice
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed
- ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles
- ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL
- ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks
- ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- ADR-0015: Provide 1-Second Stationary Hover Tooltips for Didactic Clarity
- ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI
- .pollDiagnostics
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- README.md
- psu.ts
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- AGENTS.md — Simulation Core (`src/sim/`)
- webgpu-debugger.md
- renderer.test.ts
- sessionController.test.ts
- initHoverTooltips
- bench/run.ts
- ElectronBoundState

## God Nodes (most connected - your core abstractions)
1. `Engine` - 113 edges
2. `SimulationSession` - 88 edges
3. `vitest` - 80 edges
4. `createScene()` - 70 edges
5. `initApp()` - 70 edges
6. `MaterialCode` - 69 edges
7. `paintRect()` - 61 edges
8. `WebGPUEngine` - 51 edges
9. `GpuState` - 50 edges
10. `WorldSettings` - 47 edges

## Surprising Connections (you probably didn't know these)
- `Decision` --references--> `applyHopping()`  [INFERRED]
  docs/adr/0005-non-particle-holes-as-bond-vacancies.md → src/sim/bondDynamics.ts
- `Consequences & Invariants` --references--> `depositSegment()`  [INFERRED]
  docs/adr/0003-esirkepov-exact-charge-conserving-current-deposition.md → src/sim/deposit.ts
- `Context` --references--> `transitionDelta()`  [INFERRED]
  docs/adr/0018-explicit-solver-regime-configuration.md → src/sim/forces.ts
- `Amendment (October 2026)` --references--> `WorldSettings`  [INFERRED]
  docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md → src/sim/world.ts
- `4.1 Numerical Stability Gate` --references--> `checkStability()`  [INFERRED]
  docs/architecture.md → src/sim/world.ts

## Import Cycles
- None detected.

## Communities (88 total, 18 thin omitted)

### Community 0 - "diagnostics.ts"
Cohesion: 0.06
Nodes (66): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), f1Case (+58 more)

### Community 1 - "layout.ts"
Cohesion: 0.11
Nodes (36): BondTopology, COUNTER_LINES_SIZE, ELECTRON_STRIDE, fieldLayout, MATERIAL_TABLE_SIZE, NUCLEUS_STRIDE, packElectrons(), packMaterialTable() (+28 more)

### Community 2 - "sim/engine.ts"
Cohesion: 0.17
Nodes (11): vitest, EnergyBreakdown, PoissonResult, solvePoissonInit(), checkStability(), DEFAULT_FERMI_PRESSURE, DEFAULT_RELAX_COUPLING, DEFAULT_WORLD (+3 more)

### Community 3 - "MockElement"
Cohesion: 0.10
Nodes (3): MockDocument, MockElement, parseHtmlIntoMockDoc()

### Community 4 - "scene.ts"
Cohesion: 0.12
Nodes (33): B. Semiconductor Devices, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc, DIRS (+25 more)

### Community 5 - "siteMaterial"
Cohesion: 0.13
Nodes (13): ADR-0014, siteMaterial(), CameraState, ViewportCamera, wheelZoomFactor(), resolveCanvasCursor(), hitTestElectrode(), hitTestSwitch() (+5 more)

### Community 6 - "GpuState"
Cohesion: 0.08
Nodes (6): DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage, GpuState

### Community 7 - "probes.ts"
Cohesion: 0.09
Nodes (25): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Amendment (October 2026), frame(), getProbeRing(), AmmeterProbe, clamp() (+17 more)

### Community 8 - "tier5-adversarial.test.ts"
Cohesion: 0.13
Nodes (19): result, CrossingCounter, lineCurrent(), regionTemperature(), sampleJx(), sampleJy(), voltageBetween(), EDGE_EPS (+11 more)

### Community 9 - "overlay.ts"
Cohesion: 0.12
Nodes (26): ElectrodeDiscoveryResult, clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache, ElectrodeCacheEntry, getCachedElectrodes (+18 more)

### Community 10 - "app.test.ts"
Cohesion: 0.40
Nodes (4): getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 11 - "WebGPUEngine"
Cohesion: 0.17
Nodes (10): WebGPUEngine, unpackSimParams(), anchorOf(), farBound(), getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32() (+2 more)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 14 - "gpu/rng.test.ts"
Cohesion: 0.19
Nodes (14): createComputePipelines(), ShaderCompileError, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0, WGSL_SITES, WGSL_SLOT_ANCHOR (+6 more)

### Community 15 - "browser.ts"
Cohesion: 0.17
Nodes (13): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+5 more)

### Community 16 - "state.ts"
Cohesion: 0.11
Nodes (24): ContactSite, FULL_STEP, StageName, COUNTER_ACC_SIZE, DIAGNOSTIC_STAGING_SIZE, ElectronArrays, GpuProbeDef, MAX_PROBES (+16 more)

### Community 17 - "serve.js"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 19 - "BrowserApp"
Cohesion: 0.08
Nodes (8): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain, BrowserApp

### Community 20 - "SimulationSession"
Cohesion: 0.15
Nodes (4): ExperimentPreset, ExperimentUIProfile, PredictionQuestion, SimulationSession

### Community 21 - "renderer.ts"
Cohesion: 0.32
Nodes (11): CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms(), RENDER_UNIFORMS_BYTES, RenderUniformValues (+3 more)

### Community 22 - "share.ts"
Cohesion: 0.12
Nodes (29): 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), ElectrodeConfig, mountApp, CanvasSnapshot, LessonManifest, Probe, applyElectrodeConfigPatch(), CANONICAL_WORLD_SETTINGS_DEFAULTS (+21 more)

### Community 24 - "initApp"
Cohesion: 0.15
Nodes (13): initApp(), applyElectrodeConfigPatch(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues(), syncGpuParams(), syncGpuProbes() (+5 more)

### Community 25 - "ElectronPump"
Cohesion: 0.06
Nodes (28): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, 4. Zero-Allocation Hot-Path Engineering, A. Passive Components & Continuous Kernels, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):, Particle-in-Cell (PIC) & Semiconductor Modeling Guide (+20 more)

### Community 26 - "package.json"
Cohesion: 0.14
Nodes (18): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, @webgpu/types@^0.1.74 (+10 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.12
Nodes (16): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 1. Quick Verification Commands, 1. Strict Layer Dependency Hierarchy, 2. Architecture & Directory Routing, 2. Synchronized ADR & Module Header Amendments, 3. Global Invariants, Memory Layout & Code Style, 3. Mandatory Verification & Entry-Point Stability (+8 more)

### Community 28 - "createScene"
Cohesion: 0.18
Nodes (23): createF2Scene(), createF5HairpinScene(), createScene(), paintRect(), buildF1Scene(), buildF2Scene(), buildF4Scene(), buildF5SpiralScene() (+15 more)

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
Cohesion: 0.20
Nodes (19): Context, Simulation Core Refactoring Guardrails (October 2026), baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+11 more)

### Community 34 - "MaterialCode"
Cohesion: 0.17
Nodes (11): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+3 more)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.36
Nodes (8): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), relaxDirichletPhi()

### Community 37 - "appBoxPaint.test.ts"
Cohesion: 0.16
Nodes (4): createPaintModeMockDoc(), getOrCreate(), MockButton, ExpectedInput

### Community 38 - "ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization"
Cohesion: 0.14
Nodes (12): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026) (+4 more)

### Community 39 - "helpers.ts"
Cohesion: 0.07
Nodes (30): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), depositCharge(), depositCurrent() (+22 more)

### Community 40 - "appWorldSettings.test.ts"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 41 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 42 - "scripts"
Cohesion: 0.11
Nodes (19): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, export:lessons (+11 more)

### Community 43 - "Decision"
Cohesion: 0.33
Nodes (8): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), Consequences & Invariants, Decision, Rejected Alternatives (Do Not Repeat), normalPair(), pcg4d(), uniform01()

### Community 44 - "WebGPU & WGSL Engineering Guide"
Cohesion: 0.13
Nodes (11): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+3 more)

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "strings.ts"
Cohesion: 0.17
Nodes (14): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability (+6 more)

### Community 54 - "SimulationController"
Cohesion: 0.27
Nodes (3): flipBatteryPolarity(), SimulationController, runFrames()

### Community 55 - "depositSegment"
Cohesion: 0.33
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 56 - ".writeParams"
Cohesion: 0.12
Nodes (3): GpuStage, packSimParams(), buildPumpAux()

### Community 57 - "index.ts"
Cohesion: 0.17
Nodes (9): dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, __dirname, server, ADR-0012, WORKSPACE_ROOT, @modelcontextprotocol/sdk (+1 more)

### Community 58 - "sim/pump.ts"
Cohesion: 0.19
Nodes (4): DIRS, PumpState, TEMP_E, Rng

### Community 59 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.12
Nodes (16): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+8 more)

### Community 61 - "requestSimDevice"
Cohesion: 0.33
Nodes (6): main(), main(), webgpu@^0.6.2, webgpu, requestSimDevice(), WebGpuUnavailableError

### Community 62 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.29
Nodes (6): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 63 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.29
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 64 - "ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging"
Cohesion: 0.29
Nodes (6): ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 65 - "ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed"
Cohesion: 0.33
Nodes (5): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 66 - "ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles"
Cohesion: 0.33
Nodes (5): ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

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

### Community 73 - ".pollDiagnostics"
Cohesion: 0.29
Nodes (6): ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), DecodedDiagnostics

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 76 - "psu.ts"
Cohesion: 0.31
Nodes (7): BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, isConductionNeighbor(), syncElectrodesFromSourceVoltage()

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 82 - "renderer.test.ts"
Cohesion: 0.22
Nodes (3): WGSL_RENDER_GRID, WGSL_RENDER_PARTICLES, WGSL_RENDER_VECTORS

### Community 83 - "sessionController.test.ts"
Cohesion: 0.25
Nodes (5): CLOSED_CIRCUIT_PRESETS, FrameMetrics, makeController(), measure(), ADR-0012

### Community 84 - "initHoverTooltips"
Cohesion: 0.67
Nodes (7): initHoverTooltips(), destroy(), hideTooltip(), onDismiss(), onKeyDown(), onPointerMove(), showTooltip()

### Community 85 - "bench/run.ts"
Cohesion: 0.47
Nodes (5): BenchOptions, BenchScene, getAdapterString(), runBenchmark(), createF5SpiralScene()

### Community 86 - "ElectronBoundState"
Cohesion: 0.50
Nodes (4): ElectronBoundState, Bound, Free, Inactive

## Knowledge Gaps
- **17 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum`, `Metal`, `Insulator` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 449 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **18 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `sim/engine.ts` to `diagnostics.ts`, `layout.ts`, `scene.ts`, `siteMaterial`, `probes.ts`, `tier5-adversarial.test.ts`, `overlay.ts`, `app.test.ts`, `WebGPUEngine`, `gpu/rng.test.ts`, `serve.js`, `renderer.ts`, `share.ts`, `package.json`, `report-tables.test.ts`, `forces.ts`, `MaterialCode`, `appBoxPaint.test.ts`, `helpers.ts`, `Decision`, `strings.ts`, `sim/pump.ts`, `requestSimDevice`, `renderer.test.ts`, `sessionController.test.ts`?**
  _High betweenness centrality (0.168) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SimulationSession` (e.g. with `3. Mandatory Verification & Entry-Point Stability` and `Amendment (October 2026)`) actually correct?**
  _`SimulationSession` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `diagnostics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.05708460754332314 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `diagnostics.ts` to `layout.ts`, `sim/engine.ts`, `scene.ts`, `GpuState`, `probes.ts`, `tier5-adversarial.test.ts`, `WebGPUEngine`, `.writeParams`, `state.ts`, `BrowserApp`, `SimulationSession`, `share.ts`, `SimulationController`, `ElectronPump`, `forces.ts`, `helpers.ts`, `SimulationController`, `sim/pump.ts`, `ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering`, `renderer.test.ts`, `bench/run.ts`?**
  _High betweenness centrality (0.098) - this node is a cross-community bridge._
- **Are the 39 inferred relationships involving `initApp()` (e.g. with `.applyAuthoringModal()` and `.applyWorldSettingsModal()`) actually correct?**
  _`initApp()` has 39 INFERRED edges - model-reasoned connections that need verification._
- **Should `layout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.10531400966183575 - nodes in this community are weakly interconnected._