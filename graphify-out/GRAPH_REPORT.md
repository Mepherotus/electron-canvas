# Graph Report - Electron Canvas  (2026-10-29)

## Corpus Check
- 246 files · ~245,593 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 4 file(s) not represented in the graph (top: (none) 3, .bat 1)

## Summary
- 1339 nodes · 4098 edges · 106 communities (41 shown, 65 thin omitted)
- Extraction: 94% EXTRACTED · 6% INFERRED · 0% AMBIGUOUS · INFERRED: 247 edges (avg confidence: 0.85)
- Token cost: 0 input · 0 output

## Community Hubs (Navigation)
- GPU Scene Setup & Testing
- Feasibility Benchmarks & Reporting
- WebGPU Buffer Memory Layout
- Didactic Strings & Tooltips
- Physics Engine Materials & State
- Covalent Bond Dynamics
- CPU Performance Benchmarks
- WebGPU Compute Pipelines
- Project Build Dependencies
- Esirkepov Charge & Current Deposition
- Scene Builder & Lesson Authoring
- Power Supply & Electrode Contacts
- Viewport Camera & Render Contracts
- Project Build Dependencies
- Browser Benchmarks & Results UI
- Macroscopic Circuit Case Studies
- Scene Builder & Lesson Authoring
- Node Runtime & CLI Server
- WebGPU WGSL Shader Modules
- Power Supply & Electrode Contacts
- Headless Simulation Controller
- Power Supply & Electrode Contacts
- Diagnostic Crossing Counters
- Simulation Engine Core
- Lattice Thermostat & Phonons
- Diagnostic Crossing Counters
- Gpu Parity Module
- Boris Particle Pusher
- History Module
- Painter Module
- Architectural Decision Records
- Camera Module
- Node Runtime & CLI Server
- Pump Module
- WGSL MCP DevTools Pipeline
- Lattice Thermostat & Phonons
- Analysis Module
- Power Supply & Electrode Contacts
- Tsconfig Module
- Workspaceevents Module
- Diagnostic Probes & Measurement
- Diagnostic Probes & Measurement
- Esirkepov Charge & Current Deposition
- Bonds Module
- Appworldsettings.Test Module
- Esirkepov Charge & Current Deposition
- Agents Module
- Power Supply & Electrode Contacts
- Headless Simulation Controller
- Deterministic Random Number Generator
- 2026 10 13 Electron Canvas Design Module
- Skill Module
- Layout Module
- Skill Module
- Run Module
- Architectural Decision Records
- Architectural Decision Records
- Architectural Decision Records
- Server Utils.D Module
- Skill Module
- Skill Module
- Run Module
- WGSL MCP DevTools Pipeline
- Index Module
- Didactic Strings & Tooltips
- Architectural Decision Records
- Headless Chrome Debug Module
- Test Gpu Module
- Webgpu Debugger Module
- Webgpu Debugger Module
- Skill Module
- Skill Module
- Skill Module
- Skill Module
- Agents Module
- Architecture Module
- Architecture Module
- Architecture Module
- Llms Module
- Llms Module
- Llms Module
- 2026 10 13 Electron Canvas Design Module
- Readme Module
- Readme Module
- Readme Module
- Readme Module

## God Nodes (most connected - your core abstractions)
1. `Engine` - 112 edges
2. `SimulationSession` - 84 edges
3. `vitest` - 80 edges
4. `createScene()` - 70 edges
5. `initApp()` - 70 edges
6. `MaterialCode` - 69 edges
7. `paintRect()` - 61 edges
8. `WebGPUEngine` - 51 edges
9. `GpuState` - 50 edges
10. `siteMaterial()` - 46 edges

## Surprising Connections (you probably didn't know these)
- `Adaptive E-Field Arrow Scaling` --semantically_similar_to--> `Perceptual Poynting Vector Field Tone Mapping`  [INFERRED] [semantically similar]
  .agents/plugins/electron-canvas/skills/didactical-physics-visualization/SKILL.md → docs/architecture.md
- `Esirkepov Current Deposition` --semantically_similar_to--> `Local Physics Invariants`  [INFERRED] [semantically similar]
  .agents/plugins/electron-canvas/skills/pic-semiconductor-physics/SKILL.md → src/sim/AGENTS.md
- `WebGPU Simulation Benchmark` --semantically_similar_to--> `High-Performance WebGPU Compute & Zero-Readback Rendering`  [INFERRED] [semantically similar]
  bench/index.html → README.md
- `InductorSeedResult` --references--> `Engine`  [EXTRACTED]
  feasibility/cases/f5-inductor.ts → src/sim/engine.ts
- `measure()` --calls--> `siteMaterial()`  [EXTRACTED]
  tests/gpu/sessionController.test.ts → src/sim/scene.ts

## Import Cycles
- None detected.

## Hyperedges (group relationships)
- **Dual Canvas and Popover Viewport Stack** — index_stage, index_sim_canvas, index_overlay_canvas, index_psu_electrode_popover [INFERRED 0.95]
- **Educational and Authoring Dialog System** — index_dialog_why_world, index_dialog_world_settings, index_dialog_author_lesson [INFERRED 0.85]
- **Physical Constants and Stability Framework** — index_dialog_world_settings, index_stability_gate_banner, index_pic_numerical_stability_criteria, index_world_physical_constants [INFERRED 0.95]
- **Zero-Readback Rendering & Diagnostics Pipeline** — docs_adr_0002_dual_engine_lockstep_and_zero_readback_rendering_zero_readback_rendering, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_gpu_native_diagnostics, docs_adr_0017_gpu_native_diagnostics_and_cpu_lockstep_retirement_double_buffered_staging_ring [INFERRED 0.95]
- **Discrete Charge & Current Conservation** — docs_adr_0001_slowed_light_speed_yee_maxwell_fdtd_slowed_light_speed_fdtd, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_current_deposition, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0006_full_domain_potential_relaxation_and_non_stalling_psu_neutral_ohmic_contact_recirculator [INFERRED 0.95]
- **Isotropic Field & Potential Mechanics** — docs_adr_0006_full_domain_potential_relaxation_and_non_stalling_psu_non_stalling_psu, docs_adr_0012_isotropic_grid_operators_and_neutral_init_four_color_mehrstellen_stencil, docs_adr_0012_isotropic_grid_operators_and_neutral_init_sobel_fermi_gradient, docs_adr_0009_pseudopotential_grid_matching_for_conductor_delocalization_grid_matched_pseudopotential [INFERRED 0.85]
- **Emergent Solid-State Physics Formulation (Holes as Vacancies & No Drude Knobs)** — agents_plugins_electron_canvas_skills_pic_semiconductor_physics_skill_bond_vacancy_holes, docs_architecture_emergent_solid_state_physics, docs_superpowers_specs_2026_10_13_electron_canvas_design_anti_goals, readme_emergent_solid_state_physics [EXTRACTED 1.00]
- **4-Color Mehrstellen Poisson Relaxation & Curl-Preserving Coupling** — agents_mehrstellen_poisson_solver, src_sim_agents_simulation_core_refactoring_guardrails, src_webgpu_agents_webgpu_refactoring_guardrails, agents_plugins_electron_canvas_skills_pic_semiconductor_physics_skill_curl_preserving_coupling [EXTRACTED 1.00]
- **Headless Dawn WebGPU Lifetime Pinning & Sequential Readbacks** — agents_plugins_electron_canvas_agents_webgpu_debugger_dawn_invariants, agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_headless_dawn_invariants, src_webgpu_agents_local_gpu_invariants [EXTRACTED 1.00]

## Communities (106 total, 65 thin omitted)

### Community 0 - "GPU Scene Setup & Testing"
Cohesion: 0.06
Nodes (46): computeVacancyCentroidX(), createF5HairpinScene(), vacancySlots(), createScene(), paintRect(), buildF1Scene(), buildF2Scene(), buildF4Scene() (+38 more)

### Community 1 - "Feasibility Benchmarks & Reporting"
Cohesion: 0.06
Nodes (37): emergedStatus, EmergedStatusResult, loadResults(), renderBudgetTable(), renderSummaryTable(), runReportTablesCli(), TaggedResult, validateEngineState() (+29 more)

### Community 2 - "WebGPU Buffer Memory Layout"
Cohesion: 0.09
Nodes (52): ContactSite, COUNTER_ACC_SIZE, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, fieldLayout, GpuProbeDef (+44 more)

### Community 3 - "Didactic Strings & Tooltips"
Cohesion: 0.06
Nodes (26): TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect, WorldSettingStability (+18 more)

### Community 4 - "Physics Engine Materials & State"
Cohesion: 0.13
Nodes (25): vitest, EnergyBreakdown, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor (+17 more)

### Community 5 - "Covalent Bond Dynamics"
Cohesion: 0.13
Nodes (30): applyCapture(), applyFreeing(), applyHopping(), bondForces(), captureAnc, capturePartner(), DIRS, ensureVacantSpotCapacity() (+22 more)

### Community 6 - "CPU Performance Benchmarks"
Cohesion: 0.10
Nodes (22): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), AmmeterProbe, clamp(), computeAveragedSeries(), computeLatestAveragedValue(), DEFAULT_MIN_SPAN (+14 more)

### Community 7 - "WebGPU Compute Pipelines"
Cohesion: 0.09
Nodes (8): createComputePipelines(), ShaderCompileError, DepositStage, FieldStage, PumpStage, PushStage, ThermostatStage, GpuState

### Community 8 - "Project Build Dependencies"
Cohesion: 0.07
Nodes (35): devDependencies, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2, @webgpu/types@^0.1.74 (+27 more)

### Community 9 - "Esirkepov Charge & Current Deposition"
Cohesion: 0.11
Nodes (19): depositCharge(), depositCurrent(), depositRibbonTransfer(), depositSegment(), ensureDepositScratchCapacity(), scratchBarSx, scratchBarSy, scratchDSx (+11 more)

### Community 11 - "Power Supply & Electrode Contacts"
Cohesion: 0.12
Nodes (23): BoundaryEdge, contactBoundaryEdges(), DiscoveredElectrode, discoverElectrodes(), EDGE_DIRS, isConductionNeighbor(), syncElectrodesFromSourceVoltage(), ElectrodeConfig (+15 more)

### Community 12 - "Viewport Camera & Render Contracts"
Cohesion: 0.14
Nodes (15): CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags(), packRenderUniforms(), RENDER_UNIFORMS_BYTES, RenderUniformValues (+7 more)

### Community 13 - "Project Build Dependencies"
Cohesion: 0.08
Nodes (24): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+16 more)

### Community 14 - "Browser Benchmarks & Results UI"
Cohesion: 0.12
Nodes (21): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+13 more)

### Community 15 - "Macroscopic Circuit Case Studies"
Cohesion: 0.19
Nodes (16): f1Case, f2Case, f3Case, f5Case, InductorSeedResult, f6Case, f7Case, f8Case (+8 more)

### Community 17 - "Node Runtime & CLI Server"
Cohesion: 0.13
Nodes (18): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy(), startServer() (+10 more)

### Community 18 - "WebGPU WGSL Shader Modules"
Cohesion: 0.18
Nodes (14): FIELDS_WGSL, WGSL_FIELDS, WGSL_FIELD_SAMPLE, WGSL_FIXED, WGSL_GROUP0, WGSL_SITES, WGSL_SLOT_ANCHOR, WGSL_STRUCTS (+6 more)

### Community 19 - "Power Supply & Electrode Contacts"
Cohesion: 0.15
Nodes (18): relaxDirichletPhi(), initApp(), applyElectrodeConfigPatch(), frame(), getProbeRing(), pushGpuElectrodeState(), rebuildEngines(), refreshGpuElectrodes() (+10 more)

### Community 20 - "Headless Simulation Controller"
Cohesion: 0.15
Nodes (3): SimulationController, DecodedDiagnostics, makeController()

### Community 21 - "Power Supply & Electrode Contacts"
Cohesion: 0.11
Nodes (23): Application Header Bar, Application Script Module Entry, Visualization Layers Card, Circuit Parameters Card, Measurement Probes Card, Curl-Preserving Electrostatic Coupling, Teacher Lesson Authoring Dialog, Why World Modal Dialog (+15 more)

### Community 22 - "Diagnostic Crossing Counters"
Cohesion: 0.16
Nodes (15): CrossingCounter, fieldEnergyIn(), gridJoulePower(), inwardFraction(), joulePower(), lineCurrent(), poyntingFluxIn(), regionTemperature() (+7 more)

### Community 25 - "Lattice Thermostat & Phonons"
Cohesion: 0.17
Nodes (9): ElectronBoundState, Bound, Free, Inactive, Electrons, Nuclei, applyLangevinThermostat(), StabilityError (+1 more)

### Community 26 - "Diagnostic Crossing Counters"
Cohesion: 0.18
Nodes (14): runWarmup(), runWarmup(), runWarmup(), f4Case, runCapacitor(), runWarmup(), runInductorSeed(), runWarmup() (+6 more)

### Community 27 - "Gpu Parity Module"
Cohesion: 0.18
Nodes (16): countFreeInRect(), getAdapterString(), GpuParityResult, main(), ParityObservable, runF1Observable(), runF7Observable(), runGpuParity() (+8 more)

### Community 28 - "Boris Particle Pusher"
Cohesion: 0.25
Nodes (17): baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary(), fermiDegeneracyForce(), getSiteOffset() (+9 more)

### Community 30 - "Painter Module"
Cohesion: 0.23
Nodes (14): OverlayRenderState, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial(), BrushTool (+6 more)

### Community 31 - "Architectural Decision Records"
Cohesion: 0.27
Nodes (11): ADR-0014, siteMaterial(), renderCanvasOverlay(), resolveCanvasCursor(), hitTestElectrode(), hitTestSwitch(), attachWorkspaceEvents(), updateCanvasCursor() (+3 more)

### Community 32 - "Camera Module"
Cohesion: 0.17
Nodes (4): CameraState, ViewportCamera, wheelZoomFactor(), worldToCanvas()

### Community 33 - "Node Runtime & CLI Server"
Cohesion: 0.32
Nodes (9): MaterialOverrides, withMaterialOverrides(), applySetArg(), CliOptions, parseArgs(), resultPath(), runFeasibilityCli(), Material (+1 more)

### Community 35 - "WGSL MCP DevTools Pipeline"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 36 - "Lattice Thermostat & Phonons"
Cohesion: 0.21
Nodes (7): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Ornstein-Uhlenbeck Lattice Thermostat, ADR-0011: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius, WebGPU SimParams Flag Packing, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge

### Community 37 - "Analysis Module"
Cohesion: 0.42
Nodes (8): detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd(), analyzeInductorGeometry()

### Community 38 - "Power Supply & Electrode Contacts"
Cohesion: 0.23
Nodes (9): ElectrodeDiscoveryResult, clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect(), electrodeCache, ElectrodeCacheEntry, getCachedElectrodes (+1 more)

### Community 39 - "Tsconfig Module"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 41 - "Diagnostic Probes & Measurement"
Cohesion: 0.20
Nodes (8): FULL_STEP, StageName, ElectronArrays, NucleusArrays, PROBE_KIND_AMMETER, applySnapshot(), DiagnosticStagingSlot, GpuSnapshot

### Community 42 - "Diagnostic Probes & Measurement"
Cohesion: 0.31
Nodes (6): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Zero-Readback Rendering, ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Double-Buffered Asynchronous Staging Ring, Headless Simulation Controller

### Community 43 - "Esirkepov Charge & Current Deposition"
Cohesion: 0.24
Nodes (6): ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Deposit Segment Subdivision, ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Optical Phonon Energy-Momentum Pair Kick, ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL, ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin

### Community 45 - "Appworldsettings.Test Module"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 49 - "Power Supply & Electrode Contacts"
Cohesion: 0.43
Nodes (5): ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, First-Principles Neutral Ohmic Contact Recirculator, ADR-0012: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Exact Neutral Lattice Initialization, Sobel-Smoothed Fermi Degeneracy Gradient

### Community 51 - "Deterministic Random Number Generator"
Cohesion: 0.90
Nodes (3): normalPair(), pcg4d(), uniform01()

### Community 53 - "Skill Module"
Cohesion: 0.50
Nodes (4): Sparse Dopant Brush, Teacher Lesson Authoring, Curated Curriculum Presets & Teacher Lesson Authoring, Progressive Disclosure & Prediction Challenge Loop

## Knowledge Gaps
- **64 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum`, `Metal`, `Insulator` (+59 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 378 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **65 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `vitest` connect `Physics Engine Materials & State` to `GPU Scene Setup & Testing`, `Feasibility Benchmarks & Reporting`, `WebGPU Buffer Memory Layout`, `Didactic Strings & Tooltips`, `Covalent Bond Dynamics`, `CPU Performance Benchmarks`, `Project Build Dependencies`, `Esirkepov Charge & Current Deposition`, `Viewport Camera & Render Contracts`, `Browser Benchmarks & Results UI`, `Macroscopic Circuit Case Studies`, `Node Runtime & CLI Server`, `WebGPU WGSL Shader Modules`, `Diagnostic Crossing Counters`, `Simulation Engine Core`, `Lattice Thermostat & Phonons`, `Gpu Parity Module`, `Boris Particle Pusher`, `Painter Module`, `Architectural Decision Records`, `Camera Module`, `Node Runtime & CLI Server`, `Analysis Module`, `Power Supply & Electrode Contacts`, `Appworldsettings.Test Module`, `Deterministic Random Number Generator`, `Layout Module`?**
  _High betweenness centrality (0.146) - this node is a cross-community bridge._
- **Are the 39 inferred relationships involving `initApp()` (e.g. with `.applyAuthoringModal()` and `.applyWorldSettingsModal()`) actually correct?**
  _`initApp()` has 39 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `Vacuum` to the rest of the system?**
  _64 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `GPU Scene Setup & Testing` be split into smaller, more focused modules?**
  _Cohesion score 0.05925925925925926 - nodes in this community are weakly interconnected._
- **Why does `Engine` connect `Simulation Engine Core` to `GPU Scene Setup & Testing`, `Feasibility Benchmarks & Reporting`, `WebGPU Buffer Memory Layout`, `Physics Engine Materials & State`, `Covalent Bond Dynamics`, `CPU Performance Benchmarks`, `WebGPU Compute Pipelines`, `Esirkepov Charge & Current Deposition`, `Scene Builder & Lesson Authoring`, `Power Supply & Electrode Contacts`, `Viewport Camera & Render Contracts`, `Browser Benchmarks & Results UI`, `Macroscopic Circuit Case Studies`, `Scene Builder & Lesson Authoring`, `Power Supply & Electrode Contacts`, `Headless Simulation Controller`, `Diagnostic Crossing Counters`, `Headless Simulation Controller`, `Lattice Thermostat & Phonons`, `Diagnostic Crossing Counters`, `Gpu Parity Module`, `Boris Particle Pusher`, `Pump Module`, `Analysis Module`, `Diagnostic Probes & Measurement`, `Headless Simulation Controller`, `Layout Module`?**
  _High betweenness centrality (0.097) - this node is a cross-community bridge._
- **Should `Feasibility Benchmarks & Reporting` be split into smaller, more focused modules?**
  _Cohesion score 0.05789235639981909 - nodes in this community are weakly interconnected._
- **Why does `SimulationSession` connect `Scene Builder & Lesson Authoring` to `GPU Scene Setup & Testing`, `Feasibility Benchmarks & Reporting`, `Didactic Strings & Tooltips`, `Physics Engine Materials & State`, `Covalent Bond Dynamics`, `CPU Performance Benchmarks`, `Power Supply & Electrode Contacts`, `Viewport Camera & Render Contracts`, `Appworldsettings.Test Module`, `Scene Builder & Lesson Authoring`, `Headless Simulation Controller`, `Power Supply & Electrode Contacts`, `Headless Simulation Controller`, `Simulation Engine Core`, `Headless Simulation Controller`, `History Module`, `Painter Module`, `Architectural Decision Records`?**
  _High betweenness centrality (0.057) - this node is a cross-community bridge._