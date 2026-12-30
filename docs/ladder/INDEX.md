# Electron Canvas — Living Implementation & Curriculum Ladder (DAG Specification)

Phase state and specs for `scripts/ladder.ts`; query with `npx tsx scripts/ladder.ts --help`.
Project rules: `AGENTS.md`. Role rules: `.agents/plugins/electron-canvas/skills/external-elephant-ladder/references/{elephant,goldfish,worker}-contract.md`.
Phase blocks hold phase-specific content only; do not restate those files here.

## Completed Historical Baseline (`1` – `4B`)

| Phase ID | Status | Scope Summary | Reference Doc |
| :---: | :---: | :--- | :--- |
| **`1`** | `DONE` | Free-Electron Ornstein-Uhlenbeck Langevin Thermostat & Contact-to-Wire Core Continuity | `docs/FIRST-PRINCIPLES-ROADMAP.md` §1 |
| **`2`** | `DONE` | Zero-Bias Ammeter Noise Elimination & 5-Slice Gaussian Band Flux CPU/WebGPU Parity | `docs/FIRST-PRINCIPLES-ROADMAP.md` §2 |
| **`3`** | `DONE` | Unified Parameterized Material Model (`valenceElectrons`, `bondSlots`, `bindingEnergy`) | `docs/FIRST-PRINCIPLES-ROADMAP.md` §3 |
| **`4`** | `DONE` | Canonical Lesson World Baseline & Inductor Flyback Deficit-Gate Preservation | `docs/FIRST-PRINCIPLES-ROADMAP.md` §4 |
| **`4A`** | `DONE` | GPU-Native Diagnostics & Double-Buffered Staging Ring (`diagnosticRing`) | `docs/adr/0017-gpu-native-diagnostics-and-cpu-lockstep-retirement.md` |
| **`4B`** | `DONE` | Isotropic 9-Point Mehrstellen Relaxation & Neutral Cell-Centered Initialization | `docs/adr/0019-isotropic-grid-operators-and-neutral-init.md` |
| **`1–4B`** | `DONE` | Composite alias for all foundational physics & dual-engine parity phases (`1` through `4B`) | `docs/FIRST-PRINCIPLES-ROADMAP.md` |

## Recommended Execution Order (owner-approved Elephant defaults, November 2026)

**After the CPU retirement (`GPU-ONLY-7`, 2026-11-10):** the ADR-0021 phase gate is lifted. Every open phase now measures on `WebGPUEngine` only and states its targets through the ADR-0021 oracle hierarchy (discrete conservation, closed form, self-convergence) and test tiers: Tier 1 micro-scenarios in `tests/gpu/tier1-*.test.ts`, Tier 2 lesson contracts in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`. A rescoped phase still needs its own code-fit pass and Goldfish review before its handoff.

**Gate time (owner decision, 2026-11-10):** no run in any gate exceeds 20 minutes. The long contract gate is `timeout 20m npm run test:long:rtx` (285 s at the `TOOLS-2` exit run), never the full `npm run test:long` on `llvmpipe` (18–22 minutes). A phase whose long targets do not fit splits them into named subsets; it never cuts steps, seeds or cases to fit.

**Physics-first spine rescope (owner decision, 2026-11-11; `PHYS-1B` split into `PHYS-1B1` + `PHYS-1B2` approved 2026-11-15):** all open physics inconsistencies are pulled to the front of the ladder ahead of curriculum copy (`6A-R`), curriculum authoring (`6.0`, `6B`, `6C`, `6D`), UI/UX (`UX-0`, `UX-1`), suite speed (`PERF-1`), and release (`REL-0` → `7A`), and reorganized into a causal Hamiltonian spine: `PHYS-1A` (symplectic bulk electrodynamics, closed-box conservation & relativistic Boris) → `PHYS-1B1` (pad-buffered continuous Thevenin electrodes, exact full-pad CIC overlap, `F1`/`F2` & `L04` `padRatio`) → `PHYS-1B2` (rendered Poynting `1/mu0` + smooth temporal phase, `L03` neck conductance & `F3` Poynting energy balance, & legacy pump/Poisson scaffolding retirement) → `PHYS-1C` (physical switch gap, `L05` wide-turn inductor geometry & Mur ABC audit, folding `PHYS-0`) → `PHYS-2A` (conservative valence-bond Hamiltonian, `WGSL_BONDS` `@binding(7)` `rho`, `L04` dielectric integrity folding `PHYS-0B`, & `F7`/`L06` thermal ionization) → `PHYS-2B` (heterojunction Fermi alignment & `L01`/`L07`/`L08`/`L10` semiconductor devices) → `PHYS-3` (world regime unification, legacy `!dampedWall` retirement, `F6` metal `R(T)` & `F8` vacancy drift). Because `PHYS-3` completes upstream of `6B`, `6C`, `6D` and `7A`, v2.0 ships on the fully de-calibrated first-principles solver; post-release (`7A+`) retains `6C` (if held after `7A` or shipped after `6B`), `UX-2`, `UX-3`, `8.1`, `DOCS-3` and `TOOLS-3`.

| Milestone | Target (estimate, updated 2026-12-28) | Notes |
| :--- | :--- | :--- |
| v2.0 | Shipped 2026-12-24 | `PHYS-1A`–`PHYS-3` spine, `6A-R`, `6B`, `6D`, `UX-1`, `CI-2`, `REL-0`, `7A` |
| v2.1 | Shipped 2026-12-28 | `PHYS-4` (DONE), `SEC-1` (DONE), `PERF-2` (DONE), `PHYS-5` (DONE), `6C` (DONE), `UX-2` (DONE), `UX-3` (DONE) |
| v2.2 | TBD | `SCI-1`, `UX-4`, `6E`, `DOCS-4` |
| v3.0 | TBD | `8.1` (JFET `L11`, NPN BJT `L09`) → `8.1B` (Bistable Flip-Flop `L14`, Astable Multivibrator `L15`) |

The DAG allows many orders. This one is approved; follow it unless the owner changes it. Run the steps in order, and run the phases inside a step one at a time unless the step says **In parallel**. Parallel phases must not edit the same files. A `mutation:*` stage needs the working tree to itself (`.mutation-lock.json` pauses graph hooks and the runner requires a clean `src/` while serving mutant bytes in memory via Vite's `load()` overlay). Use `npm run ladder ready` to confirm a phase is unblocked before starting it.

Done: `HOTFIX-1` through `PARITY-1`, the migration `GPU-ONLY-1` → `GPU-ONLY-6` → `TOOLS-2` → `TOOLS-5` → `GPU-ONLY-7`, and `PHYS-0C` → `PHYS-0D` → `PHYS-1A`.

1. **`PHYS-1A` → `PHYS-1B1` → `PHYS-1B2` → `PHYS-1C` → `PHYS-2A` → `PHYS-2B` → `PHYS-3`** (critical path, one at a time): the Hamiltonian physics spine.
   **In parallel** with step 1, because they share no `src/` physics files with it (never overlap a `mutation:*` run): `TOOLS-4`, `CI-2`, and `DOCS-2`.
2. **`6A-R` → `6B` → `6.0` → `6D`**, **`UX-0` → `UX-1`**, and **`PERF-1`**: after `PHYS-3` is `DONE`, so every curriculum storyboard, UI review and suite-speed move runs once on the final physics. `6C` (`L10` MOSFET) unblocks once both `6B` and `PHYS-3` are `DONE`.
3. **`REL-0` → `7A`**: v2.0 public release (`REL-0` is `READY`; `TOOLS-3` is `BLOCKED (7A)`).
4. **`v2.1` post-release spine (`PHYS-4 (DONE) -> SEC-1 (DONE) -> PERF-2 (DONE) -> PHYS-5 (DONE) -> 6C (DONE) -> UX-2 (DONE) -> UX-3 (DONE)`)**, followed by **`v2.2` (`SCI-1 (DONE) -> UX-4 (DONE) -> 6E -> DOCS-4`)** and **`v3.0` (`8.1 -> 8.1B`)**: sequential zero-conflict execution across shared `src/ui/`, `index.html`, `lessons/`, and `README.md` files. **`TOOLS-8`** (`DONE`, strictly DAG-independent of `TOOLS-3`), **`DOCS-3`** (decision closure), and the in-tree internal harness branch **`TOOLS-3` → `TOOLS-9` → `TOOLS-3B`** (active/solved ledger & log archival before `TOOLS-3B` publishes `docs/ELEPHANT-LADDER-ARCHITECTURE.md` feeding `DOCS-4`'s public links) are disjoint from `src/**` and `lessons/**` (never overlap a `mutation:*` run).

## Master Execution Matrix

| Order | Phase ID | Status | Title & Scope | Upstream Deps | Downstream Deps | Model | Mode | Effort |
| :---: | :---: | :---: | :--- | :--- | :--- | :--- | :---: | :---: |
| **1** | **`5A`** | `DONE` | Shell, `#teacher-drawer`, HUD Safe-Frame, Live Material Sliders | `1–4B`, Spec `v2.2` | `5B`–`5F`, `6.0`–`6D` | Claude Sonnet 5.5 | `Normal` | `High` |
| **2** | **`5B`** | `DONE` | Camera `safeRect`, `PointerArbiter`, Dynamic Grid (`36x20..140x80`), CAD Tools & Undo | `5A` | `5C`–`5F`, `6.0`–`6D` | Claude Sonnet 5.5 | `Normal` | `High` |
| **3** | **`5C`** | `DONE` | Dopant vs. Ring Hole Hierarchy, De-Collided Multi-Probes, `surfaceCharge` & `currentDensity` | `5A`, `5B` | `5D`–`5F`, `6.0`–`6D` | Gemini Argon | `Normal` | `High` |
| **4** | **`5D`** | `DONE` | Multi-Trace Scope (`Y-T`/`X-Y`, Peak/Min, Ghost) & Live `1D Band & Potential Profile` | `5A`–`5C` | `5E`, `5F`, `6.0`–`6D` | Gemini Argon | `Normal` | `High` |
| **5** | **`5E`** | `DONE` | "On-Rails" Storyboard Player, `morphSceneCells`, Callouts & Teacher Keyframe Recorder | `5A`–`5D` | `5F`, `6.0`, `6A`–`6D` | Gemini Argon | `Normal` | `High` |
| **6** | **`5F`** | `DONE` | Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration | `5A`–`5E` | `6.0`, `6A`–`6D`, `PHYS-1C`, `VER-5F`, `7A` | Gemini Argon | `Normal` | `High` |
| **7** | **`6A`** | `DONE` | Curriculum Block A: Electrodynamics Foundations (`Lessons L01–L05`) | `5A`–`5F` | `6B`–`6D` | Gemini Argon | `Normal` | `High` |
| **8** | **`HOTFIX-1`** | `DONE` | Restore Green Main — PSU Test Sign & Cross-Lesson Material Reset | `6A` | `PARITY-1`, `UI-1`, `UX-2`, `CI-1`, `6B`, `VER-5F`, `DOCS-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **9** | **`DOCS-1`** | `DONE` | Agent-Facing Docs Reconciliation — Skills, AGENTS.md, Known Inconsistencies & Elephant Workflow | `6A`, `HOTFIX-1` | `7A` | Gemini Argon | `Normal` | `High` |
| **10** | **`CI-1`** | `DONE` | Continuous Integration on Push to main | `HOTFIX-1` | `7A` | Gemini Argon | `Normal` | `High` |
| **11** | **`UI-1`** | `DONE` | Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading | `6A`, `HOTFIX-1` | `UX-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **12** | **`HOTFIX-2`** | `DONE` | Snapshot Restore Safety — Unknown Preset Fallback, Step State Round-Trip & Share-Link Isolation | `UI-1` | `UX-1`, `7A` | Gemini Argon | `Normal` | `Medium` |
| **13** | **`VER-5F`** | `DONE` | Voltmeter Verification Hardening — Analytical Oracles, Result Slots & Parity Pins | `5F`, `HOTFIX-1` | `FIX-5F`, `7A` | Gemini 4 Argon or Gemini 3.1 Pro | `Normal` | `Medium` |
| **14** | **`FIX-5F`** | `DONE` | Voltmeter Branch & Quadrature Parity — Canonical Closed-Switch Predicate & Shared Sample Count | `VER-5F` | `PARITY-1`, `PHYS-1C`, `7A` | Gemini 4 Argon or Gemini 3.1 Pro | `Normal` | `High` |
| **15** | **`TOOLS-1`** | `DONE` | Reusable CDP Visual Check Helper | `HOTFIX-2` | `UX-2`, `7A` | Gemini Argon | `Normal` | `Medium` |
| **16** | **`SEC-1`** | `DONE` | Runtime Resilience, HTML Sanitization & Payload Bounds | `PHYS-4` | `6C`, `UX-2`, `UX-4`, `6E`, `PHYS-5`, `PERF-2` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **17** | **`SCI-1`** | `DONE` | Scientific Transparency, Lesson Language & Comment Sweep | `6C`, `UX-3` | `UX-4`, `6E`, `DOCS-4` | Gemini Helium | `Normal` | `XHigh` |
| **18** | **`PERF-2`** | `DONE` | Browser Frame-Loop Zero-Alloc Scope, Topology Cache & GPU Backpressure | `SEC-1` | `6C`, `UX-2` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **19** | **`UX-2`** | `DONE` | Canvas Visual Hierarchy (Visual Review) | `6A`, `HOTFIX-1`, `TOOLS-1`, `7A`, `SEC-1`, `6C`, `PERF-2` | `UX-3`, `UX-4`, `DOCS-4` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **20** | **`PARITY-1`** | `DONE` | Test/App Measurement Parity — Storyboard Replay Harness, GPU Warmup Sync, HUD Readout Fixes & Lesson-Regime Feasibility | `6A`, `HOTFIX-1`, `FIX-5F` | `6.0`, `6B`, `PHYS-1A`, `PHYS-1C`, `PHYS-2A`, `7A`, `PHYS-0C`, `UX-1`, `6A-R`, `UX-0`, `HOTFIX-3`, `PERF-1`, `GPU-ONLY-1` | Gemini Argon | `Normal` | `High` |
| **21** | **`GPU-ONLY-1`** | `DONE` | Standalone GPU Evaluators & Silent-Zero Test Guard | `PARITY-1` | `GPU-ONLY-2` | Gemini Argon | `Normal` | `High` |
| **22** | **`GPU-ONLY-2`** | `DONE` | TypeScript Setup Layer Extraction | `GPU-ONLY-1` | `GPU-ONLY-3` | Gemini Argon | `Normal` | `High` |
| **23** | **`GPU-ONLY-3`** | `DONE` | Tier-1 First-Principles Micro-Scenarios & Stage Test Rewrite | `GPU-ONLY-2` | `GPU-ONLY-4A` | Gemini Argon | `Normal` | `High` |
| **24** | **`GPU-ONLY-4A`** | `DONE` | Session Decoupling, Live-State Lesson Patches & UI Test Migration | `GPU-ONLY-3` | `GPU-ONLY-4B` | Gemini Argon | `Normal` | `High` |
| **25** | **`GPU-ONLY-4B`** | `DONE` | Browser Host, Snapshot Export & GPU-Only Measurement | `GPU-ONLY-4A` | `GPU-ONLY-5` | Gemini Argon | `Normal` | `High` |
| **26** | **`GPU-ONLY-5`** | `DONE` | Scoped Tier-2 Lesson Contracts & CI Evaluation | `GPU-ONLY-4B` | `GPU-ONLY-6` | Gemini Argon | `Normal` | `High` |
| **27** | **`GPU-ONLY-6`** | `DONE` | Delete the CPU Solver & Legacy Suites, Unify Test Routing | `GPU-ONLY-5` | `TOOLS-2` | Gemini Argon | `Normal` | `High` |
| **28** | **`TOOLS-2`** | `DONE` | On-Demand RTX Chrome Backend for measure and test:long | `GPU-ONLY-6` | `GPU-ONLY-7`, `CI-2`, `DOCS-2`, `TOOLS-3`, `TOOLS-4`, `TOOLS-5`, `TOOLS-6` | Gemini Argon | `Normal` | `High` |
| **29** | **`TOOLS-5`** | `DONE` | Flat (Task, Seed) Worker Pool in the RTX Long Suite | `TOOLS-2` | None | Gemini Argon | `Normal` | `High` |
| **30** | **`GPU-ONLY-7`** | `DONE` | Open-Phase Rescope After CPU Retirement | `TOOLS-2` | `PHYS-0C`, `PHYS-1A`, `PHYS-2A`, `HOTFIX-3`, `6.0`, `6B`, `PERF-1` | Claude Opus 5.5 | `Normal` | `High` |
| **31** | **`PHYS-0C`** | `DONE` | Contact-Edge Charge Bunching & PSU Emission Waves | `PARITY-1`, `GPU-ONLY-7` | `PHYS-1C`, `6A-R`, `PHYS-0D`, `PHYS-1A`, `7A` | Gemini Argon | `Normal` | `High` |
| **32** | **`PHYS-0D`** | `DONE` | Energy-Consistent Fermi Pressure | `PHYS-0C` | `PHYS-1A`, `7A` | Gemini Carbon | `Normal` | `High` |
| **33** | **`PHYS-1A`** | `DONE` | Symplectic Bulk Electrodynamics, Closed-Box Conservation & Relativistic Boris Kinematics | `PARITY-1`, `GPU-ONLY-7`, `PHYS-0C`, `PHYS-0D` | `PHYS-1B1` | Gemini Carbon | `Normal` | `High` |
| **34** | **`PHYS-1B1`** | `DONE` | Clean First-Principles Electrodes — Pad-Buffered Continuous Thevenin Closure, Full-Pad CIC Overlap & `F1`/`F2`/`L04` | `PHYS-1A` | `PHYS-1B2` | Gemini Carbon | `Normal` | `High` |
| **35** | **`PHYS-1B2`** | `DONE` | Poynting Rendering Fix, `L03` Constriction Conductance, `F3` Poynting Energy Balance & Legacy Electrode Retirement | `PHYS-1B1` | `PHYS-1C` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **36** | **`PHYS-1C`** | `DONE` | Physical Switches, Inductive Flyback, `L05` Wide-Turn Geometry & Open-Boundary Audit | `5F`, `6A`, `PARITY-1`, `FIX-5F`, `PHYS-0C`, `PHYS-1B2` | `PHYS-2A` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **37** | **`PHYS-2A`** | `DONE` | Conservative Valence-Bond Hamiltonian, Dielectric Integrity (`L04`) & Thermal Ionization (`F7` / `L06`) | `6A`, `PARITY-1`, `GPU-ONLY-7`, `PHYS-1C` | `PHYS-2B` | Gemini Carbon | `Normal` | `High` |
| **38** | **`PHYS-2B`** | `DONE` | Heterojunction Fermi Alignment, Ohmic Contacts & Semiconductor Devices (`L01`, `L07`, `L08`, `L10`) | `PHYS-2A` | `PHYS-3` | Gemini Carbon | `Normal` | `High` |
| **39** | **`PHYS-3`** | `DONE` | World Regime Unification, Legacy Branch Retirement, Classical `F6` Effusion & Final Physics Sign-Off | `PHYS-2B` | `6.0`, `6B`, `6C`, `6D`, `6A-R`, `UX-0`, `UX-1`, `PERF-1`, `REL-0`, `7A`, `PHYS-4` | Gemini Carbon | `Normal` | `High` |
| **40** | **`6A-R`** | `DONE` | Block A Storyboard Corrections — Stability-Floor Temperatures, L02 Claims & Runtime Temperature Guard | `PARITY-1`, `PHYS-0C`, `PHYS-3` | `UX-1`, `7A`, `REL-0` | Gemini 4 Neon | `Normal` | `Medium` |
| **41** | **`6.0`** | `DONE` | GPU RC-Filter Feasibility Check (`L12` / `L13`) | `5A`–`5F`, `PARITY-1`, `GPU-ONLY-7`, `PHYS-3` | `6D`, `7A` | Gemini 4 Neon | `Normal` | `High` |
| **42** | **`6B`** | `DONE` | Curriculum Block B: Semiconductors, Doping & PN Diode (`Lessons L06–L08`) | `5A`–`5F`, `6A`, `PARITY-1`, `HOTFIX-1`, `GPU-ONLY-7`, `PHYS-3` | `6C`, `6D`, `REL-0`, `PHYS-4` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **43** | **`PHYS-4`** | `DONE` | Reverse-Bias PN Diode Depletion Visualization, Sublattice Band Filtering & Polarity UX | `PHYS-3`, `6B`, `UX-1`, `7A` | `6C`, `8.1`, `SEC-1`, `PHYS-5` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **44** | **`PHYS-5`** | `DONE` | MOSFET Surface-Channel Barrier Coupling, Depletion Balance & Telescoping Crossing Counters | `PHYS-4`, `SEC-1` | `6C`, `8.1` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **45** | **`6C`** | `DONE` | Curriculum Block C: MOSFET (`Lesson L10`) | `5A`–`5F`, `6B`, `PHYS-3`, `PHYS-4`, `SEC-1`, `PHYS-5`, `PERF-2` | `SCI-1`, `UX-2`, `8.1` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **46** | **`6D`** | `DONE` | Curriculum Block D: RC Filters (`Lessons L12–L13`) | `5A`–`5F`, `6.0`, `6A`, `6B`, `PHYS-3` | `7A`, `REL-0` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **47** | **`TOOLS-4`** | `DONE` | Long-Running Intel Browser (`browser:up` / `browser:down`), Goldfish Guard Scope & Live Quota Sync | `TOOLS-2` | `UX-0` | Gemini 4 Hydrogen | `Normal` | `Extra` |
| **48** | **`UX-0`** | `DONE` | UI/UX Spec Design Review & Phone Layout Contract | `PARITY-1`, `TOOLS-4`, `PHYS-3` | `UX-1`, `7A` | Gemini Helium | `Normal` | `XHigh` |
| **49** | **`UX-1`** | `DONE` | Desktop UI Polish, `LessonStep.shortLabel`, `bandProfile`/`overlay` Fixes & `--audit-layout` | `PARITY-1`, `UI-1`, `6A-R`, `HOTFIX-2`, `UX-0`, `PHYS-3` | `UX-3`, `7A`, `PHYS-4` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **50** | **`UX-3`** | `DONE` | Mobile Layout & Touch Targets (Visual Review) | `UX-1`, `7A`, `UX-2` | `SCI-1`, `UX-4` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **51** | **`UX-4`** | `DONE` | Read-Only Fallback Explorer, Pathways & Accessibility | `SEC-1`, `SCI-1`, `UX-2`, `UX-3` | `6E`, `DOCS-4` | Gemini Helium | `Normal` | `XHigh` |
| **52** | **`HOTFIX-3`** | `DONE` | GPU State Preservation Across Lesson Cell Patches | `PARITY-1`, `GPU-ONLY-7` | `7A`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **53** | **`PERF-1`** | `DONE` | Test Suite Speed & `DEBT-12` Closeout | `PARITY-1`, `GPU-ONLY-7`, `PHYS-3` | `7A` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **54** | **`CI-2`** | `DONE` | GitHub Pages Deployment Workflow & Preview Channel | `TOOLS-2` | `REL-0` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **55** | **`TOOLS-7`** | `DONE` | Split Monolithic Implementation Ladder into `docs/ladder/` | `TOOLS-6` | `DOCS-2`, `TOOLS-3`, `TOOLS-8` | Gemini Helium | `Normal` | `High` |
| **56** | **`DOCS-2`** | `DONE` | Public Roadmap Generated from the Ladder | `TOOLS-2`, `TOOLS-7` | `REL-0`, `TOOLS-3` | Gemini Helium | `Normal` | `High` |
| **57** | **`TOOLS-3`** | `READY` | In-Tree Harness Hardening, Cold-Start Goldfish Slicing, Mutation & CDP Retries | `TOOLS-2`, `DOCS-2`, `TOOLS-7`, `7A` | `TOOLS-3B`, `TOOLS-9` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **58** | **`TOOLS-6`** | `DONE` | Mechanical Tech-Debt Ledger Gate & Chrome Session Lock Cleanup | `TOOLS-2` | `REL-0`, `7A`, `TOOLS-7` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **59** | **`REL-0`** | `DONE` | Pre-Release AGPL Compliance & Public Hosting | `CI-2`, `DOCS-2`, `6B`, `6D`, `6A-R`, `PHYS-3`, `HOTFIX-3`, `TOOLS-6` | `7A` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **60** | **`7A`** | `DONE` | AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging | `5A`–`5F`, `6.0`, `6A`, `6B`, `6D`, `PHYS-3`, `PHYS-0C`, `PARITY-1`, `UI-1`, `UX-1`, `CI-1`, `DOCS-1`, `HOTFIX-1`, `6A-R`, `VER-5F`, `FIX-5F`, `HOTFIX-2`, `TOOLS-1`, `UX-0`, `HOTFIX-3`, `PERF-1`, `REL-0`, `PHYS-0D`, `TOOLS-6` | `Release v2.0`, `DOCS-3`, `8.1`, `UX-2`, `UX-3`, `TOOLS-3`, `PHYS-4` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **61** | **`6E`** | `READY` | Stepless Storyboards (f3, f6), 6-Beat Cycle & Educator Kit | `SEC-1`, `SCI-1`, `UX-4` | `DOCS-4`, `8.1` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **62** | **`DOCS-4`** | `BLOCKED` | Reproducible Benchmarks, Public README & FLA-2.0 Guide | `SCI-1`, `UX-2`, `UX-4`, `6E`, `TOOLS-3B` | None (post-release) | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **63** | **`8.1`** | `BLOCKED` | Discrete Junction Transistors & Multi-Terminal Control Routing (JFET L11 & NPN BJT L09) | `6C`, `7A`, `PHYS-4`, `6E`, `PHYS-5` | `8.1B` | Gemini Argon | `Normal` | `High` |
| **64** | **`8.1B`** | `BLOCKED` | Cross-Coupled Multi-Stage Circuits: Bistable Flip-Flop (L14) & Astable Multivibrator (L15) | `8.1` | None (post-release) | Gemini Argon | `Normal` | `High` |
| **65** | **`DOCS-3`** | `DONE` | Decide on GitHub Milestones & Issues Sync (Post-Release) | `7A` | None (post-release) | Claude Opus 5.6 | `Normal` | `High` |
| **66** | **`TOOLS-8`** | `DONE` | Pluggable Graph Provider Gate, Graphify Auto-Refresh Guard & Claude Cache Hygiene | `TOOLS-7` | None (post-release) | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **67** | **`TOOLS-9`** | `BLOCKED` | Active/Solved Split for Known Inconsistencies, Tech-Debt Ledger & Friction Logs | `TOOLS-3` | `TOOLS-3B` | DeepSeek 4.1 Flash | `Normal` | `Max` |
| **68** | **`TOOLS-3B`** | `BLOCKED` | Public Elephant-Ladder Architecture Reference & Neutral Starter Kit | `TOOLS-3`, `TOOLS-9` | `DOCS-4` | DeepSeek 4.1 Flash | `Normal` | `Max` |

## Phase Template (Copy-Paste for Future Phases `7A+`, `8.1`, `PERF-1`, etc.)

````markdown
## Phase `<ID>`: <Concise Phase Title>

* **Phase ID:** `<ID>`
* **Status:** BLOCKED (<Upstream IDs>)
* **Release:** <v2.0|v2.1|v2.2|v3.0|internal>
* **Roadmap:** <One-line public summary (required unless Release is internal)>
* **Depends On (Upstream):** `<Upstream ID 1>`, `<Upstream ID 2>`
* **Depended On By (Downstream):** `<Downstream ID>`
* **Functional Description:**
  * <User-visible behavior and physics/UX deliverables.>
* **Architectural / Design Description:**
  * <Exact module hook points, struct/buffer layouts, and invariants.>
* **Prompt Metadata:**
  * **Model:** `<Model Name>` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< N tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Using this handoff file, implement **Phase <ID>: <Concise Phase Title>**.
  1. <Phase-specific steps only. The Worker Contract covers measuring, gates, notes, logging and commits.>
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `<ID>-1`:** <Verification checkpoint or downstream handoff note.>
  * **Goldfish Focus:** <Optional phase-specific review direction; only the generated Goldfish prompt shows it.>
````
