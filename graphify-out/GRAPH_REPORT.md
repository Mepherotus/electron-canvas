# Graph Report - Electron Canvas  (2026-11-03)

## Corpus Check
- 249 files · ~388,664 words
- Verdict: corpus is large enough that graph structure adds value.
- Unclassified: 5 file(s) not represented in the graph (top: (none) 4, .bat 1)

## Summary
- 2722 nodes · 7308 edges · 136 communities (115 shown, 21 thin omitted)
- Extraction: 88% EXTRACTED · 12% INFERRED · 0% AMBIGUOUS · INFERRED: 861 edges (avg confidence: 0.91)
- Token cost: 0 input · 0 output

## Graph Freshness
- Built by the pre-commit hook on top of `73cf31be`; this report already includes the changes of the commit that contains it.
- It is stale only if files changed after the last commit that touched it: `git log -1 --format=%h -- graphify-out/GRAPH_REPORT.md`.
- Run `graphify update .` after code changes (no API cost).

## Community Hubs (Navigation)
- app.test.ts
- DOM Element Index (generated)
- Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)
- wgsl-tools/package.json
- Elephant-Ladder Dogfood Log
- MODULE-CONTRACTS.md
- scripts
- AGENTS.md
- Lesson & Storyboard Index (generated)
- Electron Canvas — Design
- layout.ts
- strings.ts
- 0018-explicit-solver-regime-configuration.md
- IMPLEMENTATION-LADDER.md
- EXTERNAL-ELEPHANT-WORKFLOW.md
- UI-UX-SPEC.md
- External Elephant + Local DAG Ladder Skill
- sim/engine.ts
- package.json
- AGENTS.md — Electron Canvas
- 4. Subsystem Invariants & Core Constraints
- ladder.ts
- mutation-runner.mjs
- Didactical Physics Visualization Skill
- PIC & Semiconductor Physics Skill
- WGSL Shader Index (generated)
- overlay.ts
- ADR-0003: Esirkepov Exact Charge-Conserving Deposition
- ADR-0014: High-DPI Clamping and Relative Packaging
- Phase `UI-1`: Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading
- KNOWN-INCONSISTENCIES.md
- sessionController.ts
- First-Principles Refactoring Roadmap (4-Phase Plan)
- SimulationSession
- renderer.ts
- export-graph-docs.ts
- compilerOptions
- README.md
- Engine
- 0019-isotropic-grid-operators-and-neutral-init.md
- `WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`
- `WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`
- gpu/bonds.test.ts
- siteMaterial
- WebGPU & WGSL Engineering Guide
- ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin
- graphify-daemon.mjs
- IMPLEMENTATION-LADDER.md
- Routing Rules
- GpuState
- compilerOptions
- export-wgsl-index.ts
- Particle-in-Cell (PIC) & Semiconductor Modeling Guide
- 0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md
- ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection
- .buildEngine
- 3. The 4-Step Phase Loop Diagram & Commands
- 2026-10-13-electron-canvas-design.md
- share.ts
- ADR-0010: Inelastic Wall Restitution & Phonon Drag
- sim/engine.ts
- ref_node_url
- webgpu-wgsl-engineering/SKILL.md
- initApp
- Module Contracts Index (generated)
- gpu-parity.ts
- app.ts
- wgsl-check.ts
- measure.ts
- probes.ts
- 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility
- f2-field-before-flow.ts
- state.ts
- 4. Exact Codebase Hook Points (Phases `5A` – `5E`)
- `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`
- `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`
- BrowserApp
- normalPair
- External Elephant + Local DAG Ladder Skill
- WebGPUEngine
- workspaceEvents.ts
- f3-energy-through-field.ts
- LessonStep schema
- browser.ts
- siteTransitionDelta
- gpu/layout.test.ts
- MockElement
- SimulationController
- 0016-lan-serving-protocol-and-runtime-state-cli.md
- Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0)
- `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`
- `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`
- ViewportCamera
- BondStage
- FieldStage
- MockElement
- ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge
- renderer.test.ts
- .syncMorphedState
- MODULE-CONTRACTS.md
- Phase PARITY-1: Test/App Measurement Parity
- bandProfile.ts
- `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`
- Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState)
- 5. The application
- `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`
- ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- graph-refresh.sh
- SceneHistoryStack
- chrome-devtools-mcp/run.sh
- 3.3 Canvas HUD Safe-Frame Contract
- wgsl-tools
- server-utils.js
- Field at Least as Visible as Particles
- One Link Same Physics on Every Device
- No Upward UI Imports (renderContracts.ts)
- StoryboardUI
- materials.ts
- Entries
- playwright-mcp/run.sh
- wgsl-tools/run.sh
- Friction Logs
- serve.js
- feasibility/scenes.ts
- MockButton
- `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`
- MockElement
- Phase 5B: Camera Safe-Rect, PointerArbiter, Dynamic Grid Resizer & CAD Painter

## God Nodes (most connected - your core abstractions)
1. `SimulationSession` - 131 edges
2. `Engine` - 128 edges
3. `MaterialCode` - 98 edges
4. `vitest` - 87 edges
5. `initApp()` - 83 edges
6. `Module Contracts Index (generated)` - 82 edges
7. `createScene()` - 76 edges
8. `paintRect()` - 70 edges
9. `siteMaterial()` - 62 edges
10. `WebGPUEngine` - 58 edges

## Surprising Connections (you probably didn't know these)
- `Module `feasibility/progress.ts`` --references--> `makeProgress()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → feasibility/progress.ts
- `Functions of `WGSL_RENDER_PARTICLES`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `Functions of `WGSL_SLOT_ANCHOR`` --references--> `slotAnchor()`  [INFERRED]
  docs/generated/WGSL-INDEX.md → src/sim/bonds.ts
- `2026-11-02 | HOTFIX-1 | minor | spec` --references--> `resetMaterialsToDefault()`  [INFERRED]
  docs/logs/GOLDFISH-LOG.md → src/sim/materials.ts
- `Module `src/sim/thermostat.ts`` --references--> `applyLangevinThermostat()`  [INFERRED]
  docs/generated/MODULE-CONTRACTS.md → src/sim/thermostat.ts

## Import Cycles
- 2-file cycle: `src/sim/bonds.ts -> src/sim/morph.ts -> src/sim/bonds.ts`

## Hyperedges (group relationships)
- **PHYS de-calibration chain (magic-number elimination toward first principles)** — docs_implementation_ladder_phase_phys_0, docs_implementation_ladder_phase_phys_0b, docs_implementation_ladder_phase_phys_0c_contact_edge_charge_bunching_energy_consistent_fermi_pressure, docs_implementation_ladder_phase_phys_1, docs_implementation_ladder_phase_phys_2, docs_implementation_ladder_phase_phys_3 [EXTRACTED 1.00]
- **Storyboard engine (LessonStep, morphing, callouts, camera)** — docs_ui_ux_spec_lessonstep, docs_implementation_ladder_morphscenecells, docs_implementation_ladder_protectrects, docs_implementation_ladder_safe_rect_camera [EXTRACTED 1.00]
- **Elephant-Goldfish-Worker phase loop roles** — docs_external_elephant_workflow_elephant_role, docs_external_elephant_workflow_goldfish_role, docs_external_elephant_workflow_worker_role, docs_external_elephant_workflow_human_role, docs_external_elephant_workflow_living_dag_spine [EXTRACTED 1.00]
- **Elephant -> Goldfish -> Worker -> Drift Audit Loop** — agent_skills_external_elephant_ladder_skill_elephant_role, agent_skills_external_elephant_ladder_skill_goldfish_review, agent_skills_external_elephant_ladder_skill_elephant_resolve_step, agent_skills_external_elephant_ladder_skill_worker_role, agent_skills_external_elephant_ladder_skill_drift_audit [EXTRACTED 1.00]
- **Three Append-Only Role Friction Logs** — docs_logs_elephant_log, docs_logs_goldfish_log, docs_logs_worker_log, docs_logs_readme_friction_entry_format, docs_logs_readme_elephant_triage [EXTRACTED 1.00]
- **Open Rule-vs-Code Contradictions Owned by PHYS Phases** — docs_known_inconsistencies_jalpha_one_way_replenishment, docs_known_inconsistencies_global_switchopen_gate, docs_known_inconsistencies_localrho_threshold_split, docs_known_inconsistencies_dead_relax_coupling, docs_known_inconsistencies_phase_phys_0, docs_known_inconsistencies_phase_phys_1, docs_known_inconsistencies_phase_phys_2 [EXTRACTED 1.00]
- **Phase 5 Canvas Coordinate & Input Contract** — docs_ui_ux_spec_pointerarbiter, docs_ui_ux_spec_screentogrid, docs_ui_ux_spec_gridtoscreen, docs_ui_ux_spec_hud_safe_frame, docs_ui_ux_spec_zoom_contract, docs_ui_ux_spec_y_up_grid_convention [EXTRACTED 1.00]
- **Exact Discrete Charge Conservation Mechanisms** — docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_esirkepov_deposition, docs_adr_0004_16_ribbon_sheet_current_battery_transfer_ribbon_transfer, docs_adr_0007_fixed_point_atomic_accumulation_in_wgsl_fixed_point_atomic_accumulation, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_gpu_position_snapping_1_256, docs_adr_0003_esirkepov_exact_charge_conserving_current_deposition_discrete_continuity_equation [INFERRED 0.85]
- **Sources of test-vs-app measurement divergence** — docs_implementation_ladder_hud_estimator_mismatch, docs_implementation_ladder_gpu_warmup_stale_params, docs_implementation_ladder_feasibility_regime_mismatch, docs_implementation_ladder_jalpha_split, docs_implementation_ladder_snapshot_versioning [INFERRED 0.85]
- **Emergent Circuit Physics Without Lumped Shortcuts** — docs_architecture_no_hole_particles, docs_architecture_lattice_coupled_resistance, docs_architecture_inductive_back_emf, docs_architecture_neutral_ohmic_contact_recirculator, docs_superpowers_specs_2026_10_13_electron_canvas_design_emergent_behaviour_principle [INFERRED 0.85]
- **Explicit Solver Regime Flag System (resolve, pack, legacy fallback)** — docs_adr_0018_explicit_solver_regime_configuration_explicit_solver_regime_flags, docs_adr_0018_explicit_solver_regime_configuration_resolve_world_settings, docs_adr_0018_explicit_solver_regime_configuration_sim_flags_word_packing, docs_known_inconsistencies_legacy_regime_fallback, src_sim_agents_no_float_threshold_switching, docs_adr_0010_inelastic_wall_restitution_and_optical_phonon_drag_wall_restitution_parameter [INFERRED 0.85]
- **Mobile WebGPU baseline ceilings** — agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_storage_buffer_ceiling, agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_workgroup_limits, agents_plugins_electron_canvas_skills_webgpu_wgsl_engineering_skill_struct_alignment_rules, docs_adr_0020_mobile_webgpu_baseline_ceilings [INFERRED 0.85]
- **Mobile WebGPU resource ceilings** — docs_ui_ux_spec_storage_buffer_budget_audit, src_webgpu_agents_zero_extra_buffers_fermi, docs_adr_0020_mobile_webgpu_baseline_ceilings [INFERRED 0.85]

## Communities (136 total, 21 thin omitted)

### Community 0 - "app.test.ts"
Cohesion: 0.29
Nodes (4): getInitialScopeAveragingWindow(), getProbeHitRadiusSites(), dialogWorldSettings(), getElementById()

### Community 1 - "DOM Element Index (generated)"
Cohesion: 0.04
Nodes (52): Container `#author-prediction-fields`, Container `#band-b`, Container `#band-t1`, Container `#band-t2`, Container `#btn-toggle-guidance`, Container `#callout-layer`, Container `#canvas-container`, Container `#canvas-hud` (+44 more)

### Community 2 - "Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)"
Cohesion: 0.13
Nodes (15): 0. Pass 2 Adversarial Findings (Frontend UX, Pointer State Machine, Visual Mockup), 1.1 Comprehensive Parity Matrix, 1.2 UI & E2E Test Preservation Contract, 1. Adversarial Feature-Parity Audit & Resolution Matrix, 5.1 Pointer hit-testing priority (`pointerdown` on the canvas stack), 5.2 Pointer state machine, 5.3 Keyboard map & chord arbitration, 5. Pointer, Zoom & Keyboard Arbitration (single `PointerArbiter`) (+7 more)

### Community 3 - "wgsl-tools/package.json"
Cohesion: 0.08
Nodes (24): bin, wgsl-tools, dependencies, @modelcontextprotocol/sdk@^1.6.0, wgsl_reflect@^1.6.0, description, devDependencies, @types/node@^22.0.0 (+16 more)

### Community 4 - "Elephant-Ladder Dogfood Log"
Cohesion: 0.10
Nodes (26): collectModifiedGitFiles (untracked file inclusion), Elephant-Ladder Dogfood Log, elephant-pack.ts context generator, Entry #1 — Phase `5C` Pre-Flight: Why `mode: full` Beat `HEAD~3` Diff-Only Packing, Entry #2 — Phase `5C` Live Browser Verification: CSS Grid Auto-Placement Trap & Teacher Drawer Hydration, Entry #3 — Dual `full` + `delta` Artifact Pack Architecture (~85% Turn 2+ Token Reduction), Entry #4 — Pre-5E Ergonomics: Viewport Transition Lag, Box Corner Footprint, Untracked Delta Inclusions & Modular Split, Entry #5 — `initApp()` Lexical TDZ & Class-Isolation Test Blindspots (+18 more)

### Community 5 - "MODULE-CONTRACTS.md"
Cohesion: 0.22
Nodes (8): ADR-0001: Adopt 2D Maxwell Yee-Grid FDTD with Slowed Light Speed, Consequences & Invariants, Context, Decision, Light Courant Condition c*dt*sqrt(2)/dx <= 1, Non-Relativistic Bound v_max <= 0.1c, Rejected Alternatives (Do Not Repeat), Rejected: Electrostatic Poisson-Only Solver

### Community 6 - "scripts"
Cohesion: 0.06
Nodes (35): scripts, bench:cpu, bench:node, bench:serve, build, build:app, debug:chrome, elephant:pack (+27 more)

### Community 7 - "AGENTS.md"
Cohesion: 0.08
Nodes (15): Versioned git hooks regenerating docs/generated and GRAPH_REPORT, npm run headers:audit (tests/scripts/audit-headers.test.ts), jAlpha replenishment exception (poisson.ts 0.15 / fields.ts 0.05), owned by PHYS-1/PHYS-2, Known Context Drift (docs/KNOWN-INCONSISTENCIES.md), LAN server scripts/serve.js and .server-info.json, 4-color 9-point Mehrstellen potential relaxation with Dirichlet electrodes, Module contract header format (@module/@scope/@anti-scope/EARS @invariants/@see), The Never List (hard constraints) (+7 more)

### Community 8 - "Lesson & Storyboard Index (generated)"
Cohesion: 0.10
Nodes (19): Lesson `f1-materials-first-principles` — 0. Conductors, Insulators, Semiconductors & Semimetals, Lesson `f1-wide-vs-narrow` — 2. Wide vs. Narrow Wire (Resistance & Heating), Lesson `f2-field-before-flow` — 1. Field Before Flow (First Lesson), Lesson `f3-energy-through-field` — 3. Energy Travels Through the Field (Poynting Flow), Lesson `f4-capacitor` — 4. Capacitor & Dielectric Polarization, Lesson `f5-inductor` — 5. Spiral Coil Inductor & Magnetic Kick, Lesson `f6-metal-temperature` — 6. Conductor Resistance vs. Temperature (Classical Drift vs. Quantum Metals), Lesson `f7-silicon-temperature` — 7. Intrinsic Silicon & Temperature (Thermistor) (+11 more)

### Community 9 - "Electron Canvas — Design"
Cohesion: 0.12
Nodes (17): 1. Intent and the why, 2. Users and usage, 3. Goals, non-goals, anti-goals, 4.1 What exists in the world (decided), 4.2 Allowed liberties (decided; each must be explainable to a beginner), 4.2a World settings: when an effect won't emerge (decided by the teacher), 4.3 Payoffs that must emerge, not be scripted, 4.4 Numerical constraints (from project rules, still binding) (+9 more)

### Community 10 - "layout.ts"
Cohesion: 0.10
Nodes (37): Module `src/webgpu/layout.ts`, COUNTER_LINES_SIZE, defaultRegimeOf(), DIAGNOSTIC_STAGING_SIZE, ELECTRON_STRIDE, MATERIAL_TABLE_SIZE, NUCLEUS_STRIDE, packElectrons() (+29 more)

### Community 11 - "strings.ts"
Cohesion: 0.14
Nodes (22): Module `src/ui/tooltips.ts`, TooltipExplanation, UI_STRINGS, UIStrings, WORLD_SETTINGS_DESCRIPTIONS, WorldLibertyExplanation, WorldSettingDescription, WorldSettingEffect (+14 more)

### Community 12 - "0018-explicit-solver-regime-configuration.md"
Cohesion: 0.10
Nodes (14): ADR-0004: Distribute Battery Pumping via 16-Ribbon Sheet Currents, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ribbonTransfer WorldSettings Regime Flag, ADR-0018: Explicit Solver Regime Configuration and Decoupling from Physical Core Radius (+6 more)

### Community 13 - "IMPLEMENTATION-LADDER.md"
Cohesion: 0.20
Nodes (7): ADR-0009: Pseudopotential Grid Matching, ADR-0009: Match Core Pseudopotential to Grid Coulomb Wells for Delocalization, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 14 - "EXTERNAL-ELEPHANT-WORKFLOW.md"
Cohesion: 0.11
Nodes (24): scripts/elephant-pack.ts (npm run elephant:pack), docs/logs friction logs (ELEPHANT/GOLDFISH/WORKER-LOG.md), Implementation Ladder DAG CLI (scripts/ladder.ts, /ladder), npm run measure headless multi-seed preset measurement, Elephant drift audit, EGM plugin egm-review, Elephant pack (artifacts/elephant-pack-latest.md), The Elephant (Claude Code since Nov 2026) (+16 more)

### Community 15 - "UI-UX-SPEC.md"
Cohesion: 0.16
Nodes (21): Numerical Stability Gate (CFL, plasma frequency, Debye), Adversarial Feature-Parity Audit (27 gaps), Grid Size Presets (Micro 36x20 .. XL 140x80, Custom), gridToScreen affine map, Keyboard Map & Deferred Space Chord, Pass 2 Adversarial Findings (P2-1..P2-14), Phase 5A: Single-Row Top Bar & 3-Column Shell, Phase 5B: Dynamic Grid, CAD Painter Tools & Pointer Arbitration (+13 more)

### Community 16 - "External Elephant + Local DAG Ladder Skill"
Cohesion: 0.09
Nodes (17): 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill, Phase Verification Gate (typecheck, test, test:gpu, build), Elephant Pack Command (pack for elephant / checkpoint) (+9 more)

### Community 17 - "sim/engine.ts"
Cohesion: 0.10
Nodes (36): Module `src/sim/world.ts`, CrossingCounter, createScene(), paintRect(), applyLangevinThermostat(), checkStability(), DEFAULT_FERMI_PRESSURE, DEFAULT_WORLD (+28 more)

### Community 18 - "package.json"
Cohesion: 0.13
Nodes (20): devDependencies, @colbymchenry/codegraph@^1.6.2, esbuild@^0.28.2, tsx@^4.19.0, @types/node@^22.7.0, typescript@^5.6.0, vitest@^2.1.0, webgpu@^0.6.2 (+12 more)

### Community 19 - "AGENTS.md — Electron Canvas"
Cohesion: 0.12
Nodes (17): 10. Known Context Drift, 11. On-Demand Documentation & Graph Index, 12. Living Implementation Ladder & External Elephant Workflow (Phase-Agnostic DAG Orchestrator), 1. Quick Verification Commands, 1. Strict Layer Dependency Hierarchy, 2. Architecture & Directory Routing, 2. Synchronized ADR & Module Header Amendments, 3. Global Invariants, Memory Layout & Code Style (+9 more)

### Community 20 - "4. Subsystem Invariants & Core Constraints"
Cohesion: 0.12
Nodes (17): 1. System Overview, 2. Module Topology & System Boundaries, 3. Data Flow & Execution Pipeline, 4.1 Numerical Stability Gate, 4.2 Exact Discrete Charge Conservation, 4.3 Emergent Solid-State Physics, 4.4 Non-Stalling Power Supply (PSU) & Capacitive Insulated Gate, 4.5 2DEG Fermi Degeneracy Pressure Force (+9 more)

### Community 21 - "ladder.ts"
Cohesion: 0.08
Nodes (63): Module `scripts/elephant-pack.ts`, Module `scripts/ladder.ts`, buildBootstrapPromptSection(), buildDagAndBriefSection(), buildGitActivitySection(), chooseSafeFence(), CODE_EXTENSIONS, collectModifiedGitFiles() (+55 more)

### Community 22 - "mutation-runner.mjs"
Cohesion: 0.09
Nodes (47): ASSERTION_PATTERNS, BACKUP_DIR, buildMutatedFileContent(), classify(), cleanupLockAndBackup(), countOccurrences(), ensureBackup(), excerptAround() (+39 more)

### Community 23 - "Didactical Physics Visualization Skill"
Cohesion: 0.11
Nodes (8): Didactical Physics Visualization Skill, 1. The Dual-View Educational Paradigm, 2. Visual Encoding Standards & Adaptive Gain, 3. Didactical Interaction Modes (`STAGE1_EXPERIMENTS`), 4. Free-Design Authoring Ergonomics & Teacher Mode, 5. Mobile Ergonomics, Didactical Physics Visualization Guide, Wide-Range Voltage Control & Sub-Linear Adaptive Arrow Gain

### Community 24 - "PIC & Semiconductor Physics Skill"
Cohesion: 0.11
Nodes (4): PIC & Semiconductor Physics Skill, AGENTS.md — Simulation Core (`src/sim/`), Local Physics Invariants, Simulation Core Refactoring Guardrails (October 2026)

### Community 25 - "WGSL Shader Index (generated)"
Cohesion: 0.08
Nodes (25): Bindings of `WGSL_DEPOSIT`, Bindings of `WGSL_GROUP0`, Bindings of `WGSL_PUMP`, Constants of `WGSL_PUMP`, Entry points of `WGSL_DEPOSIT`, Entry points of `WGSL_PUMP`, Functions of `WGSL_DEPOSIT`, Functions of `WGSL_FIELD_SAMPLE` (+17 more)

### Community 26 - "overlay.ts"
Cohesion: 0.16
Nodes (21): Module `src/ui/overlay.ts`, ElectrodeDiscoveryResult, clampBadgeToSafeRect(), clampPillCenter(), clearElectrodeCache(), discoverElectrodesCached(), drawPill(), drawRoundedRect() (+13 more)

### Community 27 - "ADR-0003: Esirkepov Exact Charge-Conserving Deposition"
Cohesion: 0.10
Nodes (20): ADR-0003: Esirkepov Exact Charge-Conserving Deposition, ADR-0003: Preserve Exact Discrete Charge Continuity via Esirkepov Deposition, Consequences & Invariants, Context, Decision, depositSegment Subdivision for Displacements > 0.49 dx, Discrete Continuity Equation d(rho)/dt + div J = 0, GPU 1/256-Cell Position Quantization for Integer Deposition (+12 more)

### Community 28 - "ADR-0014: High-DPI Clamping and Relative Packaging"
Cohesion: 0.17
Nodes (9): ADR-0014: High-DPI Clamping and Relative Packaging, ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), 48x48 px Minimum Touch Targets (getProbeHitRadiusSites) (+1 more)

### Community 29 - "Phase `UI-1`: Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading"
Cohesion: 0.25
Nodes (9): #canvas-diff-badge Modified-Canvas Indicator, getCanvasDivergence (structural / runtime / stale), F2: HUD EMA Estimator Differs From Test Estimator, PART IV: Open-Source Licensing & Public Release (`7A`), Phase `7A`: AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging, Phase `UI-1`: Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading, Phase `UX-1`: Guided-Lesson Chrome & Information Design (Visual Review), Phase `UX-3`: Mobile Layout & Touch Targets (Visual Review) (+1 more)

### Community 30 - "KNOWN-INCONSISTENCIES.md"
Cohesion: 0.09
Nodes (16): 1. Resolved Inconsistencies (October 2026), 2.1 Intentional Legacy Compatibility Branches in Code, 2.2 Minor Documentation & ADR Prose Drift vs. Live Code, 2. Remaining Intentional Dual-Mode / Legacy Compatibility & Documentation Drift, 3. Portability & Publication Backlog, Magic-Float coreRadius Branching Replaced by Regime Flags (A4), Inductive Flyback Damping Fix (gated longitudinal replenishment), Known Inconsistencies & Post-Reset Backlog (+8 more)

### Community 31 - "sessionController.ts"
Cohesion: 0.17
Nodes (24): Module `src/ui/painter.ts`, ALL_BRUSHES, applyBrushAtSite(), BRUSH_OVERLAY_COLORS, BRUSH_OVERLAY_STYLES, BrushFootprint, BrushId, brushToMaterial() (+16 more)

### Community 32 - "First-Principles Refactoring Roadmap (4-Phase Plan)"
Cohesion: 0.15
Nodes (13): 1.1 Free-Electron Ornstein-Uhlenbeck Langevin Thermostat, 1.2 Contact-to-Wire Core Interaction Continuity, 1.3 Preset & Lesson World Parameter Standardization, 2.1 Unify WebGPU Ammeter Reduction with 5-Slice Gaussian Band Flux, 3.1 Table-Driven Material Descriptors in CPU & 144-Byte WebGPU Uniform, 4.1 Minimal Per-Lesson Overrides, Inductor Flyback Preservation & End-to-End Didactic Benchmarks, Executive Audit & Critique of Initial Proposal, First-Principles Refactoring Roadmap (4-Phase Plan) (+5 more)

### Community 33 - "SimulationSession"
Cohesion: 0.11
Nodes (3): GridRect, populateAuthoringModal(), SimulationSession

### Community 34 - "renderer.ts"
Cohesion: 0.23
Nodes (15): Module `src/ui/layers.ts`, Module `src/webgpu/renderContracts.ts`, Module `src/webgpu/renderer.ts`, CameraTransform, DEFAULT_LAYERS, LayerBit, LayerVisibility, packLayerFlags() (+7 more)

### Community 35 - "export-graph-docs.ts"
Cohesion: 0.14
Nodes (21): ADR-0020, Module `scripts/export-graph-docs.ts`, attr(), CONTRACT_SOURCE_DIRS, corpusDrift(), DomNode, fmt(), GRAPH_DOCS (+13 more)

### Community 36 - "compilerOptions"
Cohesion: 0.17
Nodes (11): compilerOptions, esModuleInterop, isolatedModules, module, moduleResolution, noEmit, skipLibCheck, strict (+3 more)

### Community 37 - "README.md"
Cohesion: 0.08
Nodes (27): CPU Reference Engine (ground truth, not a browser fallback), Directed Ammeter Normal Convention, Dual-Axis DSO Oscilloscope (aligned zero, 128-sample averaging), Dual-Engine Architecture (WebGPU + CPU reference), Esirkepov Exact Discrete Charge Conservation, GPU-Native Diagnostics & Double-Buffered Staging Ring (ADR-0017), GPU Step Pipeline (halfB, push, bondEvents, pump, deposit, advanceE, halfB, thermostat, finishStep), Poynting Vector Power-Law Tone Mapping & PSU Pad Masking (+19 more)

### Community 38 - "Engine"
Cohesion: 0.08
Nodes (21): Module `src/sim/engine.ts`, Module `src/sim/psu.ts`, Module `src/sim/pump.ts`, Module `src/sim/rng.ts`, EnergyBreakdown, Engine, BoundaryEdge, contactBoundaryEdges() (+13 more)

### Community 39 - "0019-isotropic-grid-operators-and-neutral-init.md"
Cohesion: 0.15
Nodes (10): ADR-0019: Isotropic Grid Operators, 4-Color Mehrstellen Poisson Relaxation, and Neutral Initialization, Amendment (October 2026), distSq <= 1e-24 Coincidence Guard Parity, Consequences & Invariants, Context, Decision, Decoupled Box-Muller pcg4d Streams, Exact Neutral Initialization (donor electrons at site center) (+2 more)

### Community 40 - "`WGSL_RENDER_PARTICLES` — `src/webgpu/wgsl/renderShaders.ts:814`"
Cohesion: 0.18
Nodes (11): Bindings of `WGSL_RENDER_PARTICLES`, Entry points of `WGSL_RENDER_PARTICLES`, Functions of `WGSL_RENDER_PARTICLES`, Struct `Anchor` (in `WGSL_RENDER_PARTICLES`), Struct `Electron` (in `WGSL_RENDER_PARTICLES`), Struct `Nucleus` (in `WGSL_RENDER_PARTICLES`), Struct `RenderUniforms` (in `WGSL_RENDER_PARTICLES`), Struct `SimParams` (in `WGSL_RENDER_PARTICLES`) (+3 more)

### Community 41 - "`WGSL_STRUCTS` — `src/webgpu/wgsl/common.ts:14`"
Cohesion: 0.18
Nodes (11): Constants of `WGSL_STRUCTS`, Struct `CounterLines` (in `WGSL_STRUCTS`), Struct `Electron` (in `WGSL_STRUCTS`), Struct `MaterialTable` (in `WGSL_STRUCTS`), Struct `Nucleus` (in `WGSL_STRUCTS`), Struct `ProbeDef` (in `WGSL_STRUCTS`), Struct `ProbeDefs` (in `WGSL_STRUCTS`), Struct `SimParams` (in `WGSL_STRUCTS`) (+3 more)

### Community 42 - "gpu/bonds.test.ts"
Cohesion: 0.08
Nodes (29): vitest, MaterialCode, Acceptor, Contact, ContactMinus, ContactPlus, Donor, Insulator (+21 more)

### Community 43 - "siteMaterial"
Cohesion: 0.10
Nodes (51): Module `src/sim/bondDynamics.ts`, Module `src/sim/bonds.ts`, Module `src/sim/morph.ts`, Module `src/sim/particles.ts`, Module `src/sim/scene.ts`, Functions of `WGSL_BOND_HELPERS`, computeVacancyCentroidX(), applyCapture() (+43 more)

### Community 44 - "WebGPU & WGSL Engineering Guide"
Cohesion: 0.20
Nodes (10): 1. Browser Target Matrix & Platform Realities (MDN Baseline), 2. WGSL Buffer Struct Alignment Rules, 3. Fixed-Point Atomic Accumulation in WGSL, 4. Dual-Engine Parity & Storage Buffer Ceilings, 5. Headless WebGPU (Dawn) & Mobile GPU Checklist, Dual-Engine Shader Parity (`src/sim/` <-> `src/webgpu/stages/`), Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`), Struct Padding Best Practice: (+2 more)

### Community 45 - "ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin"
Cohesion: 0.33
Nodes (6): ADR-0008: Arbitrate Concurrent GPU Bond Claims via Deterministic AtomicMin, Amendment (October 2026), Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 46 - "graphify-daemon.mjs"
Cohesion: 0.06
Nodes (46): 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`), 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`), 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`), 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`), 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`), 6. Pre-Execution Goldfish Review (`goldfish <ID>`), 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`), `/ladder` — Implementation Ladder DAG & External Elephant Skill (+38 more)

### Community 47 - "IMPLEMENTATION-LADDER.md"
Cohesion: 0.09
Nodes (21): Local DAG Ladder (scripts/ladder.ts + IMPLEMENTATION-LADDER.md), Completed Historical Baseline (`1` – `4B`), Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification), Global Architectural Guardrails (Apply to All Phases), Master Execution Matrix, PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`), PART III: Phase PHYS — First-Principles Magic-Number Elimination & Solver De-Calibration (`PHYS-1` – `PHYS-3`), Phase `6.0`: Headless Device & Circuit Physics Feasibility Gate (`BJT`, `JFET`, `RC Filters`, `Flip-Flop`, `Astable`) (+13 more)

### Community 48 - "Routing Rules"
Cohesion: 0.22
Nodes (9): 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`), 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`), 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`), 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`), 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`), 6. Pre-Execution Goldfish Audit (`goldfish <ID>`), 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`), `/ladder` — Implementation Ladder DAG & External Elephant Workflow (+1 more)

### Community 49 - "GpuState"
Cohesion: 0.10
Nodes (10): Module `src/webgpu/stages/deposit.ts`, Module `src/webgpu/stages/pump.ts`, Module `src/webgpu/stages/thermostat.ts`, fieldLayout, SimParamsValues, DepositStage, PumpStage, PushStage (+2 more)

### Community 50 - "compilerOptions"
Cohesion: 0.15
Nodes (12): compilerOptions, esModuleInterop, forceConsistentCasingInFileNames, lib, module, moduleResolution, outDir, rootDir (+4 more)

### Community 51 - "export-wgsl-index.ts"
Cohesion: 0.18
Nodes (13): Module `scripts/export-wgsl-index.ts`, composedText(), listTsFiles(), main(), OUTPUT_PATH, parseWgsl(), renderWgslIndex(), ROOT (+5 more)

### Community 52 - "Particle-in-Cell (PIC) & Semiconductor Modeling Guide"
Cohesion: 0.22
Nodes (9): 1. The Electromagnetic PIC Algorithm Cycle (Maxwell FDTD + Curl-Preserving Relaxation), 2. Potential Relaxation & Curl-Preserving Longitudinal Coupling, 3. Physical Models for Educational Showcases, 4. Zero-Allocation Hot-Path Engineering, A. Passive Components & Continuous Kernels, B. Semiconductor Devices, Bilinear Cloud-in-Cell (CIC) & Esirkepov Deposition, Nine-Point Isotropic Mehrstellen Stencil & Iterative Relaxation (ADR-0019): (+1 more)

### Community 53 - "0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md"
Cohesion: 0.08
Nodes (14): ADR-0013: Spatial Band Ammeter Averaging, ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0017: GPU-Native Diagnostic Reductions and Retirement of Browser CPU Lockstep, Amendment (October 2026) (+6 more)

### Community 54 - "ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection"
Cohesion: 0.15
Nodes (10): ADR-0006: Relaxed Potential & Non-Stalling PSU, ADR-0006: Eliminate Space-Charge Stall via Relaxed Potential and Contact Injection, Amendment (October 2026), Amendment (October 2026) — First-Principles Neutral Ohmic Contact Recirculator, Amendment (October 2026) — GPU pump parity, Amendment (October 2026) — Steady-State High-Voltage Contact Retention & J-Gated Longitudinal Cleaning, Consequences & Invariants, Context (+2 more)

### Community 56 - "3. The 4-Step Phase Loop Diagram & Commands"
Cohesion: 0.22
Nodes (9): 1. Concept & Motivation: Hybrid Elephant–Goldfish Architecture, 2. Why Start Fresh External Elephant Chats via Artifact Packs (`elephant-pack-latest.md`), 3. The 4-Step Phase Loop Diagram & Commands, 4. Quick Command Reference, External Elephant + Local DAG Ladder Workflow, Step 1 — Execute Locally (1-Hop Context), Step 2 — Local Goldfish Drift Check & Handoff Notes, Step 3 — Pack Artifact for External Elephant (+1 more)

### Community 57 - "2026-10-13-electron-canvas-design.md"
Cohesion: 0.24
Nodes (7): Inductive Back-EMF & Symmetric Open-Switch Barrier, Lattice-Coupled Resistance (Gaussian core, vibrating nuclei), Anti-Goals (electrons-carry-energy, hidden shortcuts, scripted animation), Changes to Existing Project Guidance (full EM, no lumped inductor, no hole particles, no Drude), Payoffs That Must Emerge (wide vs narrow, field before flow, capacitor, inductor, temperature), Stages (1 passive, 2 semiconductors, 3 transistors), World Settings Tuning Before Stand-In Rules

### Community 58 - "share.ts"
Cohesion: 0.14
Nodes (25): Module `src/ui/share.ts`, result, ExportAllLessonsResult, exportAllLessonsToDirectory(), exportLessonPresetToJson(), LessonManifest, LessonManifestEntry, base64UrlToUint8Array() (+17 more)

### Community 59 - "ADR-0010: Inelastic Wall Restitution & Phonon Drag"
Cohesion: 0.18
Nodes (8): ADR-0010: Inelastic Wall Restitution & Phonon Drag, ADR-0010: Apply Inelastic Wall Restitution and Optical Phonon Drag for Boundary Damping, Amendment (October 2026), Amendment (October 2026 — Free-Electron Langevin Plasma-Wave Damping & Contact-to-Wire Core Continuity), Consequences & Invariants, Context (Historical), Current Accepted Architecture (Superseding Decision), Original Decision (Superseded)

### Community 60 - "sim/engine.ts"
Cohesion: 0.07
Nodes (43): Module `feasibility/cases/f3-energy-through-field.ts`, Module `src/sim/deposit.ts`, Module `src/sim/diagnostics.ts`, Module `src/sim/field.ts`, Module `src/sim/poisson.ts`, Module `src/webgpu/stages/push.ts`, Functions of `WGSL_THERMOSTAT`, depositCharge() (+35 more)

### Community 61 - "ref_node_url"
Cohesion: 0.24
Nodes (10): Module `scripts/audit-headers.ts`, auditHeaders(), auditHeaderSource(), HeaderFinding, KNOWN_TAGS, REQUIRED_TAGS, ROOT, listContractFiles() (+2 more)

### Community 62 - "webgpu-wgsl-engineering/SKILL.md"
Cohesion: 0.07
Nodes (21): Live Chrome DevTools / Playwright CDP inspection (port 9222), Core Workflow, electron-canvas_wgsl-tools MCP (validate_and_reflect_wgsl, describe_buffer_layout, compile_wgsl_dawn), Browser WebGPU target matrix (MDN baseline), initWebGPU defensive device acquisition (128 MB storage binding limit), ADR-0012: Dawn Headless Lifetime Pinning and Sequential Readbacks, ADR-0012: Pin Headless Dawn Instance Lifetime and Sequence Staging Readbacks, Consequences & Invariants (+13 more)

### Community 63 - "initApp"
Cohesion: 0.08
Nodes (23): Module `bench/cpu-step.ts`, initApp(), applyElectrodeConfigPatch(), applyGridResize(), fitCameraToSafeRect(), frame(), getProbeRing(), pushGpuElectrodeState() (+15 more)

### Community 64 - "Module Contracts Index (generated)"
Cohesion: 0.13
Nodes (15): Module `bench/browser.ts`, Module Contracts Index (generated), Module `feasibility/cases/f4-capacitor.ts`, Module `feasibility/cases/f5-inductor.ts`, Module `feasibility/cases/f6-resistance-vs-temperature.ts`, Module `feasibility/cases/f7-silicon-temperature.ts`, Module `feasibility/cases/f8-vacancy-drift.ts`, Module `feasibility/progress.ts` (+7 more)

### Community 65 - "gpu-parity.ts"
Cohesion: 0.15
Nodes (21): Module `feasibility/gpu-parity.ts`, runWarmup(), runWarmup(), runWarmup(), runCapacitor(), runWarmup(), runInductorSeed(), runWarmup() (+13 more)

### Community 66 - "app.ts"
Cohesion: 0.09
Nodes (37): ADR-0017, Module `src/ui/experiments.ts`, Module `src/ui/lessonExport.ts`, ElectrodeConfig, DEFAULT_RELAX_COUPLING, mountApp, CellPatch, ElectrodeStepOverride (+29 more)

### Community 67 - "wgsl-check.ts"
Cohesion: 0.27
Nodes (10): Module `scripts/wgsl-check.ts`, collectWgslModules(), WgslModule, affectedModules(), checkWgsl(), composeWgsl(), main(), ADR-0012 (+2 more)

### Community 68 - "measure.ts"
Cohesion: 0.10
Nodes (34): Module `scripts/measure.ts`, attachCounters(), buildChannels(), Channel, ChannelStats, ComboReport, fmt(), formatMeasureReport() (+26 more)

### Community 69 - "probes.ts"
Cohesion: 0.09
Nodes (27): CpuBenchResult, profileCpuPreset(), runCpuBenchmarks(), Module `src/ui/probes.ts`, AMMETER_PALETTE, clamp(), computeAveragedSeries(), computeLatestAveragedValue() (+19 more)

### Community 70 - "2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility"
Cohesion: 0.17
Nodes (12): 1. Critique of Full-Reset vs. Surgical Cell Morphing, 1. Current Initialization & Buffer Layout Audit, 2.1 Zero Compute-Stage Buffer Bloat Proof (`maxStorageBuffersPerShaderStage ≤ 8`), 2.2 Dynamic Grid Size (`nx × ny`) & Lesson Schema Compatibility, 2.3 On-Rails Storyboard (`LessonStep[]`) & Surgical Cell Morphing (`morphSceneCells`), 2. Codebase-Grounded Feasibility & Architecture Audit, 2. Numerical Stability Gate Across Grid Presets, 2. Surgical Cell Morphing Algorithm (`morphSceneCells`) (+4 more)

### Community 71 - "f2-field-before-flow.ts"
Cohesion: 0.38
Nodes (10): Module `feasibility/analysis.ts`, detectArrival(), linearSlope(), mean(), movingAverage(), netDisplacement(), riseTime(), sampleSd() (+2 more)

### Community 72 - "state.ts"
Cohesion: 0.13
Nodes (21): Module `src/webgpu/state.ts`, FULL_STEP, GpuStage, StageName, COUNTER_ACC_SIZE, ElectronArrays, GpuProbeDef, MAX_PROBES (+13 more)

### Community 73 - "4. Exact Codebase Hook Points (Phases `5A` – `5E`)"
Cohesion: 0.18
Nodes (12): 4. Exact Codebase Hook Points (Phases `5A` – `5E`), 1D Band & Potential Profile (EC, EV, EF, -q phi), Current Density Layer (LAYER_CURRENT_DENSITY = 1<<9, fieldJ binding), Hover Cell Inspector (#status-bar), Phase 5A: Single-Row Top Bar & Zero-Scrollbar 3-Column Shell, Phase 5B: Dynamic Grid Switcher, Non-Destructive Resizer, CAD Painter Tools & Pointer Arbitration, Phase 5C: Visual Hierarchy, De-Collided Probes & Overlays, Phase 5C: Canvas Visual Hierarchy, De-Collided Probes & Field/Charge Overlays (+4 more)

### Community 74 - "`WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_GRID`, Entry points of `WGSL_RENDER_GRID`, Functions of `WGSL_RENDER_GRID`, Struct `RenderUniforms` (in `WGSL_RENDER_GRID`), Struct `SimParams` (in `WGSL_RENDER_GRID`), Struct `VsOutGrid` (in `WGSL_RENDER_GRID`), `WGSL_RENDER_GRID` — `src/webgpu/wgsl/renderShaders.ts:13`

### Community 75 - "`WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`"
Cohesion: 0.29
Nodes (7): Bindings of `WGSL_RENDER_VECTORS`, Entry points of `WGSL_RENDER_VECTORS`, Functions of `WGSL_RENDER_VECTORS`, Struct `RenderUniforms` (in `WGSL_RENDER_VECTORS`), Struct `SimParams` (in `WGSL_RENDER_VECTORS`), Struct `VsOutVectors` (in `WGSL_RENDER_VECTORS`), `WGSL_RENDER_VECTORS` — `src/webgpu/wgsl/renderShaders.ts:447`

### Community 77 - "normalPair"
Cohesion: 0.44
Nodes (8): Module `src/webgpu/rngRef.ts`, Module `src/webgpu/wgsl/rng.ts`, Constants of `WGSL_RNG`, Functions of `WGSL_RNG`, `WGSL_RNG` — `src/webgpu/wgsl/rng.ts:17`, normalPair(), pcg4d(), uniform01()

### Community 78 - "External Elephant + Local DAG Ladder Skill"
Cohesion: 0.33
Nodes (6): 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`), 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`), 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`), 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`), 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`), External Elephant + Local DAG Ladder Skill

### Community 80 - "workspaceEvents.ts"
Cohesion: 0.09
Nodes (18): ADR-0014, Module `src/ui/workspaceEvents.ts`, resolveCanvasCursor(), ALL_STAMP_IDS, hitTestElectrode(), hitTestSwitch(), hitTestProbeHandle(), ArbiterMode (+10 more)

### Community 81 - "f3-energy-through-field.ts"
Cohesion: 0.19
Nodes (17): Module `feasibility/harness.ts`, Module `feasibility/types.ts`, f1Case, f3Case, f4Case, f5Case, InductorSeedResult, f6Case (+9 more)

### Community 82 - "LessonStep schema"
Cohesion: 0.24
Nodes (10): No Hole Particles (holes are empty bond slots, ADR-0005), Bond Rules & Holes as Empty Bond Spots, Callout Placement & Protect-Rect Avoidance, fitToRect / animateToRect / visibleGridRect, GridRect (y-up inclusive cell rect), Canvas HUD Safe-Frame Contract (safeRect), LessonCallout schema (cardPos, targetCell), LessonStep schema (+2 more)

### Community 83 - "browser.ts"
Cohesion: 0.12
Nodes (24): copyBtn, jsonCard, jsonOutput, resultsBody, resultsCard, run(), runBtn, setStatus() (+16 more)

### Community 84 - "siteTransitionDelta"
Cohesion: 0.22
Nodes (20): Module `src/sim/forces.ts`, Functions of `WGSL_PUSH`, baseMaterialOffset(), borisPush(), clampElectronSpeed(), computeDelta(), coreInteraction(), crossMaterialBoundary() (+12 more)

### Community 85 - "gpu/layout.test.ts"
Cohesion: 0.18
Nodes (18): Module `src/webgpu/compile.ts`, createComputePipelines(), ShaderCompileError, SIM_PARAMS_SIZE, STEP_STATE_SIZE, FIELDS_WGSL, WGSL_FIELD_SAMPLE, WGSL_FIXED (+10 more)

### Community 86 - "MockElement"
Cohesion: 0.10
Nodes (3): MockDocument, MockElement, parseHtmlIntoMockDoc()

### Community 88 - "0016-lan-serving-protocol-and-runtime-state-cli.md"
Cohesion: 0.29
Nodes (6): ADR-0016: Provide Resilient LAN Serving Protocol and Runtime State CLI, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), Runtime Metadata .server-info.json / server:info CLI

### Community 89 - "Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0)"
Cohesion: 0.25
Nodes (9): Curl-Preserving Incremental Gradient Coupling (alpha 0.55 / 0.0), 2DEG Fermi Degeneracy Pressure Force, Capacitive Insulated Gate Detection (isInsulatedGate), jAlpha Longitudinal Replenishment Exception (PHYS-1 / PHYS-2), Emergent Field-Effect Gating & MOSFET Channel Inversion, Neutral Ohmic Contact Recirculator PSU (ADR-0006), GPU Pinned Potential Synchronization (usePinnedPhi), Allowed Liberties (2D, slowed light, pinned nuclei, electron pump) (+1 more)

### Community 90 - "`WGSL_PUSH` — `src/webgpu/stages/push.ts:28`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_PUSH`, Constants of `WGSL_PUSH`, Entry points of `WGSL_PUSH`, Struct `ParticlePV` (in `WGSL_PUSH`), `WGSL_PUSH` — `src/webgpu/stages/push.ts:28`, WGSL_PUSH

### Community 91 - "`WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`"
Cohesion: 0.33
Nodes (6): Bindings of `WGSL_THERMOSTAT`, Constants of `WGSL_THERMOSTAT`, Entry points of `WGSL_THERMOSTAT`, `WGSL_THERMOSTAT` — `src/webgpu/stages/thermostat.ts:19`, Workgroup memory of `WGSL_THERMOSTAT`, WGSL_THERMOSTAT

### Community 92 - "ViewportCamera"
Cohesion: 0.14
Nodes (14): Module `src/ui/camera.ts`, CameraAnimation, CameraState, CanvasRect, clampVal(), computeSafeRect(), fitZoomForRect(), GridPointResult (+6 more)

### Community 95 - "MockElement"
Cohesion: 0.25
Nodes (3): createAuthoringMockDoc(), getOrCreate(), MockElement

### Community 96 - "ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge"
Cohesion: 0.25
Nodes (7): ADR-0011: Mur ABC with 4-Cell Magnetic Sponge, ADR-0011: Combine First-Order Mur ABC with 4-Cell Outer Magnetic Sponge, Consequences & Invariants, Context, Decision, 4-Cell Quadratic Outer Bz Sponge, Rejected Alternatives (Do Not Repeat)

### Community 97 - "renderer.test.ts"
Cohesion: 0.24
Nodes (3): WGSL_RENDER_GRID, WGSL_RENDER_PARTICLES, WGSL_RENDER_VECTORS

### Community 98 - ".syncMorphedState"
Cohesion: 0.22
Nodes (4): packMaterialFlagsAndValence(), packMaterialTable(), packSpots(), buildPumpAux()

### Community 99 - "MODULE-CONTRACTS.md"
Cohesion: 0.12
Nodes (16): ADR-0005: Holes as Valence Bond Vacancies, ADR-0005: Model Holes as Valence Bond Vacancies Rather Than Autonomous Particles, Amendment (October 2026) — Energy- and momentum-conserving capture and hopping, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat), ADR-0008: Deterministic AtomicMin Bond Arbitration (+8 more)

### Community 100 - "Phase PARITY-1: Test/App Measurement Parity"
Cohesion: 0.06
Nodes (44): AGPLv3 Section 13 Source Notice (#agpl-source-notice), Boltzmann-Derived Bound-Electron Thermostat Scaling, Dielectric Breakdown Margin V_bd >= 2.5 x V_peak, Unified Energy-Conserving Capture, Hopping & Contact Injection, Energy-Consistent CIC Fermi Degeneracy Force, F6: Feasibility Suite Uses DEFAULT_WORLD Not CANONICAL_LESSON_WORLD, H2 fermiPressure Knob Gates Pump Replenishment and Contact Unsticking, Field-Driven Neutral Ohmic Contact Reservoirs (+36 more)

### Community 101 - "bandProfile.ts"
Cohesion: 0.18
Nodes (18): Module `src/sim/materials.ts`, Module `src/ui/bandProfile.ts`, resetMaterialsToDefault(), updateMaterialSpec(), BAND_PROFILE_EMA_ALPHA, BAND_PROFILE_SAMPLE_COUNT, BandProfileData, BandProfileSample (+10 more)

### Community 102 - "`WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`"
Cohesion: 0.25
Nodes (9): Module `src/webgpu/stages/bonds.ts`, Bindings of `WGSL_BONDS`, Entry points of `WGSL_BONDS`, Functions of `WGSL_BONDS`, `WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337`, capturePartner(), latticeSinkPairs(), nucleusOfSiteMap() (+1 more)

### Community 103 - "Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState)"
Cohesion: 0.29
Nodes (8): 12 Curated Curriculum Presets (STAGE1_EXPERIMENTS), Lossless Lesson State Sharing (#e= URL & JSON, SerializedExperimentState), Teacher Lesson Authoring UI (#dialog-author-lesson), Experiment Encoded in Link (no server data), Pause-to-Edit with Switch/Source Exception, Core Learning Loop (edit, predict, Run, compare), Experiments & Progressive Disclosure, Relaxed deserializeExperimentState dimension validation

### Community 104 - "5. The application"
Cohesion: 0.25
Nodes (8): 5.1 Canvas and editor (decided), 5.2 Parameters (decided set; builder may refine names), 5.3 Layers (decided), 5.4 Experiments and progressive disclosure (decided), 5.5 Probes and explanations, 5.6 Sharing and storage (decided: no accounts, no server data), 5.7 Devices and presentation, 5. The application

### Community 105 - "`WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FREEING`, Entry points of `WGSL_FREEING`, Functions of `WGSL_FREEING`, `WGSL_FREEING` — `src/webgpu/stages/bonds.ts:122`, WGSL_FREEING

### Community 106 - "ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering"
Cohesion: 0.29
Nodes (7): ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering, Amendment (October 2026), Amendment (October 2026) — GPU-driven electrode pinning, Consequences & Invariants, Context, Decision, Rejected Alternatives (Do Not Repeat)

### Community 107 - "graph-refresh.sh"
Cohesion: 0.53
Nodes (5): daemon_running(), mutation_running(), PATH, refresh_report_freshness(), graph-refresh.sh script

### Community 108 - "SceneHistoryStack"
Cohesion: 0.09
Nodes (4): Module `src/ui/app.ts`, Module `src/ui/history.ts`, SceneHistoryStack, flipBatteryPolarity()

### Community 110 - "3.3 Canvas HUD Safe-Frame Contract"
Cohesion: 0.29
Nodes (7): 1. Fixed HUD bands (CSS px, relative to `#canvas-container`, width `W`, height `H`), 2. Safe rect and camera fit, 3.1 Pixel-Exact Height & Width Budgets, 3.2 Teacher Drawer (`#teacher-drawer`) — Fitting Teacher Controls Without Scrollbars, 3.3 Canvas HUD Safe-Frame Contract, 3. Callout placement and protect-rect avoidance, 3. Viewport & Zero-Scrollbar Shell Architecture (`1920 × 1080`)

### Community 112 - "server-utils.js"
Cohesion: 0.24
Nodes (11): startServer(), currentLans, info, isJson, getNetworkAddresses(), isPidAlive(), isServerProcessAlive(), readServerInfo() (+3 more)

### Community 123 - "StoryboardUI"
Cohesion: 0.17
Nodes (15): Module `src/ui/storyboard.ts`, ScreenRect, LayoutProbeBadgesOptions, buildCalloutKeepOutRects(), CalloutPlacementInput, CalloutPlacementResult, clipGridRectToScene(), computeDefaultProtectRects() (+7 more)

### Community 124 - "materials.ts"
Cohesion: 0.25
Nodes (14): Module `feasibility/materialOverrides.ts`, Module `feasibility/run.ts`, MaterialOverrides, withMaterialOverrides(), applySetArg(), CliOptions, getEngineCommit(), getEngineDirty() (+6 more)

### Community 125 - "Entries"
Cohesion: 0.50
Nodes (4): 2026-11-02 | — | minor | tests, 2026-11-02 | — | minor | tooling, Elephant Friction Log, Entries

### Community 128 - "Friction Logs"
Cohesion: 0.50
Nodes (4): Entry Format, Friction Logs, Rules for Every Role, Triage (Elephant Only)

### Community 129 - "serve.js"
Cohesion: 0.18
Nodes (7): args, ensureSelfSignedCert(), hostArgIdx, isLocalOnly, portArgIdx, START_PORT, startHttpsProxy()

### Community 132 - "feasibility/scenes.ts"
Cohesion: 0.32
Nodes (10): Module `feasibility/cases/f1-ohmic-width.ts`, Module `feasibility/cases/f2-field-before-flow.ts`, Module `feasibility/scenes.ts`, createF1Scene(), createF2Scene(), createF3Scene(), createF5HairpinScene(), createF6Scene() (+2 more)

### Community 133 - "MockButton"
Cohesion: 0.22
Nodes (3): createPaintModeMockDoc(), getOrCreate(), MockButton

### Community 134 - "`WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`"
Cohesion: 0.40
Nodes (5): Bindings of `WGSL_FIELDS`, Entry points of `WGSL_FIELDS`, Functions of `WGSL_FIELDS`, `WGSL_FIELDS` — `src/webgpu/stages/fields.ts:22`, WGSL_FIELDS

### Community 135 - "MockElement"
Cohesion: 0.25
Nodes (3): createWorldSettingsMockDoc(), getOrCreate(), MockElement

### Community 136 - "Phase 5B: Camera Safe-Rect, PointerArbiter, Dynamic Grid Resizer & CAD Painter"
Cohesion: 0.33
Nodes (7): HUD Safe-Frame Bands (T1, T2, B), Live Reset-Free Scalar Material Updates, Non-Destructive Grid Resizer with Even y-up Offsets, Phase 5A: Single-Row Top Bar, 4-Column Shell, #teacher-drawer, HUD Safe-Frame, Phase 5B: Camera Safe-Rect, PointerArbiter, Dynamic Grid Resizer & CAD Painter, 6-Tier PointerArbiter State Machine, Camera safeRect Fit Contract (screenToGrid / gridToScreen)

## Knowledge Gaps
- **84 isolated node(s):** `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `/bin/bash`, `PATH`, `ADR-0012` (+79 more)
  These have ≤1 connection - possible missing edges or undocumented components. (Counts symbols only; 907 node(s) total have ≤1 connection when file, concept and rationale nodes are included.)
- **21 thin communities (<3 nodes) omitted from report** — run `graphify query` to explore isolated nodes.

## Suggested Questions
_Questions this graph is uniquely positioned to answer:_

- **Why does `Module Contracts Index (generated)` connect `Module Contracts Index (generated)` to `feasibility/scenes.ts`, `layout.ts`, `strings.ts`, `sim/engine.ts`, `ladder.ts`, `overlay.ts`, `sessionController.ts`, `renderer.ts`, `export-graph-docs.ts`, `Engine`, `siteMaterial`, `graphify-daemon.mjs`, `GpuState`, `export-wgsl-index.ts`, `.buildEngine`, `share.ts`, `sim/engine.ts`, `ref_node_url`, `initApp`, `gpu-parity.ts`, `app.ts`, `wgsl-check.ts`, `measure.ts`, `probes.ts`, `f2-field-before-flow.ts`, `state.ts`, `normalPair`, `WebGPUEngine`, `workspaceEvents.ts`, `f3-energy-through-field.ts`, `browser.ts`, `siteTransitionDelta`, `gpu/layout.test.ts`, `ViewportCamera`, `FieldStage`, `MODULE-CONTRACTS.md`, `bandProfile.ts`, ``WGSL_BONDS` — `src/webgpu/stages/bonds.ts:337``, `SceneHistoryStack`, `StoryboardUI`, `materials.ts`?**
  _High betweenness centrality (0.375) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `SimulationSession` (e.g. with `Module `bench/cpu-step.ts`` and `Module `src/ui/app.ts``) actually correct?**
  _`SimulationSession` has 6 INFERRED edges - model-reasoned connections that need verification._
- **What connects `CHROME_DEVTOOLS_MCP_NO_USAGE_STATISTICS`, `ADR-0012`, `/bin/bash` to the rest of the system?**
  _84 weakly-connected nodes found - possible documentation gaps or missing edges._
- **Should `DOM Element Index (generated)` be split into smaller, more focused modules?**
  _Cohesion score 0.038461538461538464 - nodes in this community are weakly interconnected._
- **Why does `vitest` connect `gpu/bonds.test.ts` to `app.test.ts`, `feasibility/scenes.ts`, `layout.ts`, `strings.ts`, `sim/engine.ts`, `package.json`, `overlay.ts`, `sessionController.ts`, `renderer.ts`, `export-graph-docs.ts`, `Engine`, `siteMaterial`, `graphify-daemon.mjs`, `share.ts`, `sim/engine.ts`, `ref_node_url`, `probes.ts`, `f2-field-before-flow.ts`, `normalPair`, `workspaceEvents.ts`, `f3-energy-through-field.ts`, `browser.ts`, `siteTransitionDelta`, `gpu/layout.test.ts`, `ViewportCamera`, `renderer.test.ts`, `bandProfile.ts`, `server-utils.js`, `materials.ts`?**
  _High betweenness centrality (0.069) - this node is a cross-community bridge._
- **Are the 6 inferred relationships involving `Engine` (e.g. with `Module `feasibility/gpu-parity.ts`` and `Module `scripts/measure.ts``) actually correct?**
  _`Engine` has 6 INFERRED edges - model-reasoned connections that need verification._
- **Should `Electron Canvas — Phase 5 UI/UX Architecture & Adversarial Parity Specification (`v2.2`)` be split into smaller, more focused modules?**
  _Cohesion score 0.13333333333333333 - nodes in this community are weakly interconnected._