# Graph Report - Electron Canvas  (2026-10-30)

## Corpus Check
- 245 files · ~250,891 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 1462 nodes · 4376 edges · 87 communities (66 shown, 21 thin omitted)
- Extraction: 92% EXTRACTED · 8% INFERRED · 0% AMBIGUOUS · INFERRED: 360 edges (avg confidence: 0.89)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `2e959963`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- diagnostics.ts
- layout.ts
- helpers.ts
- MockElement
- scene.ts
- app.ts
- GpuState
- probes.ts
- SceneHistoryStack
- overlay.ts
- Engine
- helpers/device.ts
- First-Principles Refactoring Roadmap (4-Phase Plan)
- Electron Canvas — Design
- gpu/layout.test.ts
- browser.ts
- Didactical Physics Visualization Guide
- serve.js
- 1. Resolved Inconsistencies (October 2026)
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
- state.ts
- compilerOptions
- forces.ts
- scene.ts
- relaxDirichletPhi
- workspaceEvents.ts
- appBoxPaint.test.ts
- ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition
- appWorldSettings.test.ts
- MockElement
- TimeSeriesRing
- Decision
- chrome-devtools-mcp/run.sh
- server-utils.d.ts
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- headless_chrome_debug.sh
- test-gpu.sh
- Electron Canvas
- painter.ts
- ViewportCamera
- WebGPUEngine
- BondStage
- tier5-adversarial.test.ts
- Electron Canvas Architecture
- WorkspaceEventsController
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- frame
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
- ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping
- webgpu-debugger.md
- cpu-step.ts
- sessionController.test.ts
- .pollDiagnostics
- ElectronBoundState
- AGENTS.md — Simulation Core (`src/sim/`)

## God Nodes (most connected - your core abstractions)
1. `Engine` - 113 edges
2. `SimulationSession` - 88 edges
3. `vitest` - 80 edges
4. `MaterialCode` - 71 edges
5. `createScene()` - 70 edges
6. `initApp()` - 69 edges
7. `paintRect()` - 61 edges
8. `WebGPUEngine` - 51 edges
9. `GpuState` - 50 edges
10. `WorldSettings` - 47 edges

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

## Communities (87 total, 21 thin omitted)

### Community 0 - "diagnostics.ts"
Cohesion: 0.06
Nodes (62): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), f1Case (+54 more)

### Community 1 - "layout.ts"
Cohesion: 0.09
Nodes (36): 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, withMaterialOverrides(), Material, MATERIALS, COUNTER_LINES_SIZE, DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, MATERIAL_TABLE_SIZE (+28 more)

### Community 2 - "helpers.ts"
Cohesion: 0.07
Nodes (29): 6. Headless WebGPU (Dawn) & Test Suite Rules, Amendment (October 2026), depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity(), scratchBarSx (+21 more)

### Community 3 - "MockElement"
Cohesion: 0.06
Nodes (24): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability (+16 more)

### Community 4 - "scene.ts"
Cohesion: 0.12
Nodes (28): B. Semiconductor Devices, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc, DIRS (+20 more)

### Community 5 - "app.ts"
Cohesion: 0.13
Nodes (18): ElectrodeConfig, applyElectrodeConfigPatch(), mountApp, ExperimentPreset, CanvasSnapshot, Probe, applyElectrodeConfigPatch(), computeEffectivePSUVoltage() (+10 more)

### Community 6 - "GpuState"
Cohesion: 0.09
Nodes (9): createComputePipelines(), fieldLayout, SimParamsValues, DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage (+1 more)

### Community 7 - "probes.ts"
Cohesion: 0.18
Nodes (15): AmmeterProbe, clamp(), computeAveragedSeries(), DEFAULT_MIN_SPAN, DEFAULT_SCOPE_RING_CAPACITY, DEFAULT_UNIT_MIN_SPANS, formatDivScale(), hitTestProbeHandle() (+7 more)

### Community 8 - "SceneHistoryStack"
Cohesion: 0.10
Nodes (6): 1. Strict Layer Dependency Hierarchy, 2. Synchronized ADR & Module Header Amendments, 3. Mandatory Verification & Entry-Point Stability, Architectural Refactoring & ADR Guardrails (October 2026), SceneHistoryStack, flipBatteryPolarity()

### Community 9 - "overlay.ts"
Cohesion: 0.17
Nodes (14): ElectrodeDiscoveryResult, clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache, ElectrodeCacheEntry, getCachedElectrodes (+6 more)

### Community 10 - "Engine"
Cohesion: 0.17
Nodes (9): vitest, EnergyBreakdown, Engine, PoissonResult, DEFAULT_FERMI_PRESSURE, DEFAULT_RELAX_COUPLING, DEFAULT_WORLD, StabilityError (+1 more)

### Community 11 - "helpers/device.ts"
Cohesion: 0.17
Nodes (8): ShaderCompileError, unpackSimParams(), FIELDS_WGSL, WGSL_FIELDS, getTestDevice(), releaseTestDevice(), maxAbsDiff(), roundEngineToF32()

### Community 12 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.20
Nodes (9): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 4.1 Minimal Per-Lesson Overrides & End-to-End Didactic Benchmarks, First-Principles Refactoring Roadmap (4-Phase Plan), Phase 1: Langevin Plasma-Wave Damping, Contact-to-Wire Equilibrium & Canonical Preset Defaults (Implemented), Phase 2: Zero-Bias Ammeter Noise Elimination & CPU/WebGPU Flux Parity, Phase 3: Unified Parameterized Material Model (`valenceElectrons`, `bondSlots`, `bindingEnergy`) (+1 more)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 14 - "gpu/layout.test.ts"
Cohesion: 0.19
Nodes (16): packStepState(), SIM_PARAMS_SIZE, STEP_STATE_SIZE, WGSL_THERMOSTAT, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0, WGSL_SITES (+8 more)

### Community 15 - "browser.ts"
Cohesion: 0.13
Nodes (20): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+12 more)

### Community 16 - "Didactical Physics Visualization Guide"
Cohesion: 0.25
Nodes (7): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 17 - "serve.js"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 18 - "1. Resolved Inconsistencies (October 2026)"
Cohesion: 0.22
Nodes (12): Amendment (October 2026) — Regime flags on the GPU, 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Known Inconsistencies & Post-Reset Backlog, capturePartner() (+4 more)

### Community 20 - "SimulationSession"
Cohesion: 0.14
Nodes (4): ExperimentUIProfile, PredictionQuestion, BrushTool, SimulationSession

### Community 21 - "renderer.test.ts"
Cohesion: 0.09
Nodes (24): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+16 more)

### Community 22 - "scene.ts"
Cohesion: 0.13
Nodes (24): 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), result, STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportLessonPresetToJson(), LessonManifest, LessonManifestEntry, base64UrlToUint8Array() (+16 more)

### Community 24 - "initApp"
Cohesion: 0.13
Nodes (11): initApp(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues(), syncGpuParams(), syncGpuProbes(), syncPopoverToActiveElectrode() (+3 more)

### Community 25 - "ElectronPump"
Cohesion: 0.15
Nodes (4): Amendment (October 2026) — GPU pump parity, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, evaluateElectrodeVoltage(), ElectronPump

### Community 26 - "scripts"
Cohesion: 0.06
Nodes (39): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+31 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.14
Nodes (12): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 1. Quick Verification Commands, 2. Architecture & Directory Routing, 3. Global Invariants, Memory Layout & Code Style, 4. PIC Physics & Device Modeling Rules, 5. Didactical & Mobile UX Rules, 7. Local Network Server & IP Querying Protocol (+4 more)

### Community 28 - "createScene"
Cohesion: 0.09
Nodes (40): computeVacancyCentroidX(), createF1Scene(), createF2Scene(), createF3Scene(), createF4Scene(), createF5HairpinScene(), createF5SpiralScene(), createF6Scene() (+32 more)

### Community 29 - "wgsl-tools/package.json"
Cohesion: 0.08
Nodes (24): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+16 more)

### Community 30 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 31 - "state.ts"
Cohesion: 0.12
Nodes (22): ContactSite, FULL_STEP, StageName, COUNTER_ACC_SIZE, ElectronArrays, GpuProbeDef, MAX_PROBES, NucleusArrays (+14 more)

### Community 32 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 33 - "forces.ts"
Cohesion: 0.14
Nodes (24): Amendment (October 2026), Amendment (October 2026), Context, Executive Audit & Critique of Initial Proposal, Simulation Core Refactoring Guardrails (October 2026), baseMaterialOffset(), borisPush(), clampElectronSpeed() (+16 more)

### Community 34 - "scene.ts"
Cohesion: 0.11
Nodes (23): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+15 more)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.25
Nodes (9): 4. Zero-Allocation Hot-Path Engineering, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat) (+1 more)

### Community 36 - "workspaceEvents.ts"
Cohesion: 0.23
Nodes (11): ADR-0014, CameraState, wheelZoomFactor(), resolveCanvasCursor(), hitTestElectrode(), hitTestSwitch(), attachWorkspaceEvents(), updateCanvasCursor() (+3 more)

### Community 37 - "appBoxPaint.test.ts"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 38 - "ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization"
Cohesion: 0.25
Nodes (6): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 39 - "ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition"
Cohesion: 0.33
Nodes (5): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 40 - "appWorldSettings.test.ts"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 41 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 42 - "TimeSeriesRing"
Cohesion: 0.18
Nodes (4): computeLatestAveragedValue(), ProbeManager, TimeSeriesRing, runFrames()

### Community 43 - "Decision"
Cohesion: 0.39
Nodes (7): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Consequences & Invariants, Decision, Rejected Alternatives (Do Not Repeat), normalPair(), pcg4d(), uniform01()

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "painter.ts"
Cohesion: 0.28
Nodes (13): ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial(), computeBrushFootprint() (+5 more)

### Community 58 - "tier5-adversarial.test.ts"
Cohesion: 0.16
Nodes (18): Amendment (October 2026), 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, CrossingCounter, lineCurrent(), regionTemperature(), sampleJx(), sampleJy(), voltageBetween() (+10 more)

### Community 59 - "Electron Canvas Architecture"
Cohesion: 0.13
Nodes (15): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope (+7 more)

### Community 61 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.25
Nodes (7): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, A. Passive Components & Continuous Kernels, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):, Particle-in-Cell (PIC) & Semiconductor Modeling Guide

### Community 62 - "frame"
Cohesion: 0.13
Nodes (14): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep (+6 more)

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

### Community 73 - "ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents"
Cohesion: 0.33
Nodes (5): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 76 - "ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius"
Cohesion: 0.33
Nodes (5): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

### Community 78 - "ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping"
Cohesion: 0.33
Nodes (6): ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 82 - "cpu-step.ts"
Cohesion: 0.50
Nodes (3): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks()

### Community 83 - "sessionController.test.ts"
Cohesion: 0.29
Nodes (4): CLOSED_CIRCUIT_PRESETS, FrameMetrics, measure(), ADR-0012

### Community 85 - "ElectronBoundState"
Cohesion: 0.50
Nodes (4): ElectronBoundState, Bound, Free, Inactive

## Knowledge Gaps
- **17 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum`, `Metal`, `Insulator` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 453 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Engine` to `diagnostics.ts`, `layout.ts`, `helpers.ts`, `MockElement`, `scene.ts`, `app.ts`, `probes.ts`, `overlay.ts`, `helpers/device.ts`, `gpu/layout.test.ts`, `browser.ts`, `serve.js`, `BrowserApp`, `renderer.test.ts`, `scene.ts`, `scripts`, `createScene`, `forces.ts`, `scene.ts`, `workspaceEvents.ts`, `Decision`, `painter.ts`, `tier5-adversarial.test.ts`, `sessionController.test.ts`?**
  _High betweenness centrality (0.147) - this node is a cross-community bridge._
- **Are the 4 inferred relationships involving `SimulationSession` (e.g. with `3. Mandatory Verification & Entry-Point Stability` and `Amendment (October 2026)`) actually correct?**
  _`SimulationSession` has 4 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `diagnostics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06314344543582705 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `Engine` to `diagnostics.ts`, `layout.ts`, `helpers.ts`, `scene.ts`, `app.ts`, `GpuState`, `probes.ts`, `helpers/device.ts`, `browser.ts`, `BrowserApp`, `SimulationSession`, `renderer.test.ts`, `scene.ts`, `SimulationController`, `ElectronPump`, `createScene`, `state.ts`, `forces.ts`, `scene.ts`, `relaxDirichletPhi`, `TimeSeriesRing`, `.pushGpuElectrodeState`, `.buildEngine`, `tier5-adversarial.test.ts`, `frame`?**
  _High betweenness centrality (0.105) - this node is a cross-community bridge._
- **Are the 2 inferred relationships involving `MaterialCode` (e.g. with `3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform` and `Executive Audit & Critique of Initial Proposal`) actually correct?**
  _`MaterialCode` has 2 INFERRED edges - model-reasoned connections that need verification._
- **Should `layout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.09178743961352658 - nodes in this community are weakly interconnected._