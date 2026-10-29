# Graph Report - Electron Canvas  (2026-10-29)

## Corpus Check
- 244 files · ~246,350 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 1446 nodes · 4316 edges · 82 communities (62 shown, 20 thin omitted)
- Extraction: 93% EXTRACTED · 7% INFERRED · 0% AMBIGUOUS · INFERRED: 323 edges (avg confidence: 0.88)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built from commit: `38c6eb70`
- Run `git rev-parse HEAD` and compare to check if the graph is stale.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- diagnostics.ts
- layout.ts
- sim/engine.ts
- MockElement
- tier5-adversarial.test.ts
- sim/bonds.ts
- GpuState
- probes.ts
- Engine
- overlay.ts
- app.ts
- vitest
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
- SimulationController
- initApp
- Scene
- scripts
- AGENTS.md — Electron Canvas
- export-lessons.ts
- wgsl-tools/package.json
- compilerOptions
- report-tables.test.ts
- compilerOptions
- forces.ts
- scene.ts
- relaxDirichletPhi
- BondStage
- appBoxPaint.test.ts
- ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization
- sim/deposit.ts
- appWorldSettings.test.ts
- MockElement
- FieldGrid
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
- .flipPolarity
- depositSegment
- Didactical Physics Visualization Guide
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- depositRibbonTransfer
- Electron Canvas Architecture
- 4. Subsystem Invariants & Core Constraints
- Known Inconsistencies & Post-Reset Backlog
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
- ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius
- ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- WorldSettings
- AGENTS.md — WebGPU Pipeline (`src/webgpu/`)
- AGENTS.md — Simulation Core (`src/sim/`)
- webgpu-debugger.md

## God Nodes (most connected - your core abstractions)
1. `Engine` - 113 edges
2. `SimulationSession` - 87 edges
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
- `Context` --references--> `transitionDelta()`  [INFERRED]
  docs/adr/0018-explicit-solver-regime-configuration.md → src/sim/forces.ts
- `Amendment (October 2026)` --references--> `WorldSettings`  [INFERRED]
  docs/adr/0009-pseudopotential-grid-matching-for-conductor-delocalization.md → src/sim/world.ts
- `A. Contradicted / stale guidance (highest risk)` --references--> `WorldSettings`  [INFERRED]
  docs/KNOWN-INCONSISTENCIES.md → src/sim/world.ts
- `4.1 Numerical Stability Gate` --references--> `checkStability()`  [INFERRED]
  docs/architecture.md → src/sim/world.ts

## Import Cycles
- None detected.

## Communities (82 total, 20 thin omitted)

### Community 0 - "diagnostics.ts"
Cohesion: 0.06
Nodes (69): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), f1Case (+61 more)

### Community 1 - "layout.ts"
Cohesion: 0.09
Nodes (44): Amendment (October 2026) — Regime flags on the GPU, Amendment (October 2026), COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, fieldLayout, MATERIAL_TABLE_SIZE (+36 more)

### Community 2 - "sim/engine.ts"
Cohesion: 0.14
Nodes (17): Simulation Core Refactoring Guardrails (October 2026), depositCharge(), EnergyBreakdown, fermiDegeneracyForce(), ElectronBoundState, Bound, Free, Inactive (+9 more)

### Community 3 - "MockElement"
Cohesion: 0.08
Nodes (16): hasClosest(), HOVER_TOOLTIP_DELAY_MS, HoverTooltipController, initHoverTooltips(), destroy(), hideTooltip(), onDismiss(), onKeyDown() (+8 more)

### Community 4 - "tier5-adversarial.test.ts"
Cohesion: 0.15
Nodes (23): Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc, capturePartner(), DIRS (+15 more)

### Community 5 - "sim/bonds.ts"
Cohesion: 0.26
Nodes (9): B. Semiconductor Devices, buildBondTopology(), hasHostSiliconNeighbor8(), isDopantIon(), isHostSilicon(), populate(), isBonded(), Electrons (+1 more)

### Community 6 - "GpuState"
Cohesion: 0.08
Nodes (7): CanvasRenderer, DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage, GpuState

### Community 7 - "probes.ts"
Cohesion: 0.08
Nodes (30): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Amendment (October 2026), ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Consequences & Invariants, Context, Decision (+22 more)

### Community 8 - "Engine"
Cohesion: 0.17
Nodes (12): CrossingCounter, regionTemperature(), Engine, applyLangevinThermostat(), checkStability(), DEFAULT_FERMI_PRESSURE, DEFAULT_WORLD, StabilityError (+4 more)

### Community 9 - "overlay.ts"
Cohesion: 0.06
Nodes (40): ADR-0014, ElectrodeDiscoveryResult, CameraState, ViewportCamera, wheelZoomFactor(), clearElectrodeCache(), discoverElectrodesCached(), drawPill() (+32 more)

### Community 10 - "app.ts"
Cohesion: 0.14
Nodes (18): ElectrodeConfig, mountApp, ExperimentPreset, CanvasSnapshot, Probe, applyElectrodeConfigPatch(), CANONICAL_WORLD_SETTINGS_DEFAULTS, computeEffectivePSUVoltage() (+10 more)

### Community 11 - "vitest"
Cohesion: 0.05
Nodes (50): computeVacancyCentroidX(), createF2Scene(), createF5HairpinScene(), createF8Scene(), vitest, vacancySlots(), createScene(), paintRect() (+42 more)

### Community 13 - "Electron Canvas — Design"
Cohesion: 0.08
Nodes (25): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+17 more)

### Community 14 - "gpu/rng.test.ts"
Cohesion: 0.19
Nodes (15): createComputePipelines(), ShaderCompileError, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0, WGSL_SITES, WGSL_SLOT_ANCHOR (+7 more)

### Community 15 - "browser.ts"
Cohesion: 0.11
Nodes (22): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+14 more)

### Community 16 - "state.ts"
Cohesion: 0.13
Nodes (21): ContactSite, FULL_STEP, StageName, COUNTER_ACC_SIZE, ElectronArrays, GpuProbeDef, MAX_PROBES, NucleusArrays (+13 more)

### Community 17 - "serve.js"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 20 - "SimulationSession"
Cohesion: 0.14
Nodes (4): ExperimentUIProfile, PredictionQuestion, BrushTool, SimulationSession

### Community 21 - "renderer.ts"
Cohesion: 0.32
Nodes (11): CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms(), RENDER_UNIFORMS_BYTES, RenderUniformValues (+3 more)

### Community 22 - "share.ts"
Cohesion: 0.13
Nodes (22): 5.3 Lossless Lesson State Sharing (`#e=` URL & JSON), STAGE1_EXPERIMENTS, ExportAllLessonsResult, exportLessonPresetToJson(), LessonManifest, LessonManifestEntry, base64UrlToUint8Array(), decodeExperimentHash() (+14 more)

### Community 24 - "initApp"
Cohesion: 0.13
Nodes (13): initApp(), applyElectrodeConfigPatch(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes(), refreshProbeValues(), syncGpuParams() (+5 more)

### Community 25 - "Scene"
Cohesion: 0.11
Nodes (4): ElectronPump, Rng, Scene, resolveWorldSettings()

### Community 26 - "scripts"
Cohesion: 0.06
Nodes (39): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+31 more)

### Community 27 - "AGENTS.md — Electron Canvas"
Cohesion: 0.14
Nodes (12): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 1. Quick Verification Commands, 2. Architecture & Directory Routing, 3. Global Invariants, Memory Layout & Code Style, 4. PIC Physics & Device Modeling Rules, 5. Didactical & Mobile UX Rules, 7. Local Network Server & IP Querying Protocol (+4 more)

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
Nodes (19): Amendment (October 2026), Amendment (October 2026), Context, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction() (+11 more)

### Community 34 - "scene.ts"
Cohesion: 0.11
Nodes (25): MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator, Metal (+17 more)

### Community 35 - "relaxDirichletPhi"
Cohesion: 0.20
Nodes (10): 4. Zero-Allocation Hot-Path Engineering, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Consequences & Invariants, Context, Decision (+2 more)

### Community 37 - "appBoxPaint.test.ts"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 38 - "ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization"
Cohesion: 0.15
Nodes (11): ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Consequences & Invariants (+3 more)

### Community 39 - "sim/deposit.ts"
Cohesion: 0.21
Nodes (9): 6. Headless WebGPU (Dawn) & Test Suite Rules, depositCurrent(), ensureDepositScratchCapacity(), scratchBarSx, scratchBarSy, scratchDSx, scratchDSy, shape1D() (+1 more)

### Community 40 - "appWorldSettings.test.ts"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 41 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 43 - "Decision"
Cohesion: 0.39
Nodes (7): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Consequences & Invariants, Decision, Rejected Alternatives (Do Not Repeat), normalPair(), pcg4d(), uniform01()

### Community 44 - "WebGPU & WGSL Engineering Guide"
Cohesion: 0.18
Nodes (10): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+2 more)

### Community 52 - "Electron Canvas"
Cohesion: 0.18
Nodes (11): AI Agents & Contributing Guidelines, Architecture Summary, Building & Testing, Electron Canvas, Installation & Setup, Key Features, License, Pre-Configured Experiments (+3 more)

### Community 53 - "strings.ts"
Cohesion: 0.24
Nodes (8): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability

### Community 54 - ".flipPolarity"
Cohesion: 0.25
Nodes (5): 1. Strict Layer Dependency Hierarchy, 2. Synchronized ADR & Module Header Amendments, 3. Mandatory Verification & Entry-Point Stability, Architectural Refactoring & ADR Guardrails (October 2026), flipBatteryPolarity()

### Community 55 - "depositSegment"
Cohesion: 0.22
Nodes (6): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), depositSegment()

### Community 56 - "Didactical Physics Visualization Guide"
Cohesion: 0.25
Nodes (7): 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 57 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.25
Nodes (7): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, A. Passive Components & Continuous Kernels, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019):, Particle-in-Cell (PIC) & Semiconductor Modeling Guide

### Community 58 - "depositRibbonTransfer"
Cohesion: 0.32
Nodes (7): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), depositRibbonTransfer()

### Community 59 - "Electron Canvas Architecture"
Cohesion: 0.25
Nodes (8): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 5.1 Curated Curriculum Presets (`src/ui/experiments.ts`), 5.2 Teacher Lesson Authoring UI (`#dialog-author-lesson`), 5. Curated Curriculum Presets & Teacher Lesson Authoring, Electron Canvas Architecture, Module Responsibilities:

### Community 60 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.25
Nodes (8): 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force, 4.6 Diagnostics, Probes & Dual-Axis DSO Oscilloscope, 4.7 WebGPU Rendering Pipeline & Poynting Vector Field Tone Mapping, 4. Subsystem Invariants & Core Constraints

### Community 61 - "Known Inconsistencies & Post-Reset Backlog"
Cohesion: 0.25
Nodes (7): A. Contradicted / stale guidance (highest risk), Active First-Principles Consolidation (October 2026 — Supersedes Legacy Prose & Tests), C. Historical commit notes (history is now replaced; context for remaining audits), D. Portability / publication items, E. Not audited (assume nothing about these), F. Suggested follow-up process (cheapest first), Known Inconsistencies & Post-Reset Backlog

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

### Community 73 - "ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius"
Cohesion: 0.33
Nodes (5): ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 74 - "ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits"
Cohesion: 0.33
Nodes (5): ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 77 - "AGENTS.md — WebGPU Pipeline (`src/webgpu/`)"
Cohesion: 0.50
Nodes (3): AGENTS.md — WebGPU Pipeline (`src/webgpu/`), Local GPU Invariants, WebGPU Compute & Buffer Layout Guardrails (October 2026)

## Knowledge Gaps
- **17 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum`, `Metal`, `Insulator` (+12 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 453 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **20 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `vitest` to `diagnostics.ts`, `layout.ts`, `sim/engine.ts`, `MockElement`, `tier5-adversarial.test.ts`, `sim/bonds.ts`, `probes.ts`, `Engine`, `overlay.ts`, `app.ts`, `gpu/rng.test.ts`, `browser.ts`, `serve.js`, `renderer.ts`, `share.ts`, `Scene`, `scripts`, `report-tables.test.ts`, `forces.ts`, `scene.ts`, `appBoxPaint.test.ts`, `appWorldSettings.test.ts`, `Decision`, `strings.ts`?**
  _High betweenness centrality (0.167) - this node is a cross-community bridge._
- **Are the 3 inferred relationships involving `SimulationSession` (e.g. with `3. Mandatory Verification & Entry-Point Stability` and `Amendment (October 2026)`) actually correct?**
  _`SimulationSession` has 3 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum` to the rest of the system?**
  _17 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `diagnostics.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.06227106227106227 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `Engine` to `diagnostics.ts`, `layout.ts`, `sim/engine.ts`, `tier5-adversarial.test.ts`, `sim/bonds.ts`, `GpuState`, `probes.ts`, `app.ts`, `vitest`, `.writeParams`, `browser.ts`, `state.ts`, `SimulationSession`, `share.ts`, `SimulationController`, `Scene`, `forces.ts`, `scene.ts`, `relaxDirichletPhi`, `FieldGrid`, `depositSegment`, `ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering`, `WorldSettings`?**
  _High betweenness centrality (0.099) - this node is a cross-community bridge._
- **Are the 39 inferred relationships involving `initApp()` (e.g. with `.applyAuthoringModal()` and `.applyWorldSettingsModal()`) actually correct?**
  _`initApp()` has 39 INFERRED edges - model-reasoned connections that need verification._
- **Should `layout.ts` be split into smaller, more focused modules?**
  _Cohesion score 0.08874912648497554 - nodes in this community are weakly interconnected._