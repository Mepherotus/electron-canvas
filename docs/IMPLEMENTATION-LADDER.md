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

**Release scope (owner decisions, 2026-11-10):** v2.0 = Block A fixes (`PHYS-0C`, `PHYS-0D`, `6A-R`, `PHYS-0`, `PHYS-0B`), `6B`, `6.0` → `6D` (RC filters only), the `TOOLS-4` → `UX-0` → `UX-1` track, then `CI-2` and `DOCS-2` → `TOOLS-3` (pipeline extraction, MIT) → `REL-0` → `7A`, releasing both repositories the same day. `HOTFIX-3` is closed: `GPU-ONLY-4A` delivered it. `PHYS-0D` (energy-consistent Fermi force and Fermi pressure on in `DEFAULT_WORLD`, design still open) moved into v2.0 by the owner on 2026-11-10, as the next phase after `PHYS-0C`. After `7A`: v2.1 = `PHYS-1` → `PHYS-2` → `PHYS-3` → `6C` (MOSFET only), `UX-2`, `UX-3` (mobile layout), `PERF-1` (test speed); v3.0 = `8.1` (BJT, JFET, flip-flop, astable); `DOCS-3` decides on GitHub milestones.

| Milestone | Target (estimate, 2026-11-10) |
| :--- | :--- |
| v2.0 | week of 2026-12-07 (2026-12-02 at the earliest; about 2026-12-18 if one decision gate blocks) |
| v2.1 | not yet estimated |
| v3.0 | not yet estimated |

**Basis of the v2.0 estimate:** 16 phases remain (`PHYS-0D`, `TOOLS-5`, `6A-R`, `PHYS-0`, `PHYS-0B`, `6B`, `6.0`, `6D`, `TOOLS-4`, `UX-0`, `UX-1`, `CI-2`, `DOCS-2`, `TOOLS-3`, `REL-0`, `7A`). The 16 phases from `HOTFIX-1` to `TOOLS-2` took 7 calendar days (2026-11-04 to 2026-11-10), but they were mostly tooling and migration. The critical path is the serial physics and curriculum chain of 7 phases, each with a measure stage, a fix and a decision gate. At 2 to 3 working days each that is 14 to 21 working days from 2026-11-11, so 2026-11-30 to 2026-12-09, with the tools, UX and release-preparation tracks running alongside; `REL-0` → `7A` then adds 2 days. Not recomputed for `PHYS-0D` (2026-11-10): its force design is open and needs a prototype, an owner decision, a code-fit pass and a Goldfish review before its worker, so the dates above slip by at least that phase's length. Each decision gate that blocks (`PHYS-0D`, `PHYS-0`, `PHYS-0B`, `6.0`, or a `6B` lesson) adds about a week for a fix phase, or holds a lesson back under the `7A` release rule.

The DAG allows many orders. This one is approved; follow it unless the owner changes it. Run the steps in order, and run the phases inside a step one at a time unless the step says **In parallel**. Parallel phases must not edit the same files. A `mutation:*` stage needs the working tree to itself, because the runner patches `src/` in place. Use `npm run ladder ready` to confirm a phase is unblocked before starting it.

Done: `HOTFIX-1` through `PARITY-1` (steps 1–4 of the earlier order) and the migration `GPU-ONLY-1` → `GPU-ONLY-6` → `TOOLS-2` → `GPU-ONLY-7`.

1. **`PHYS-0C` (done) → `PHYS-0D` → `TOOLS-5` → `6A-R` → `PHYS-0` → `PHYS-0B`** (critical path): one at a time. `PHYS-0D` is next (owner decision 2026-11-10): it turns Fermi pressure on in `DEFAULT_WORLD` and removes `L02`'s override, which every later phase re-measures. `TOOLS-5` (parallel seeds in the RTX long suite) follows; it edits the long-contract collector, and it speeds every later gate, because each of these changes or re-measures shared physics and lessons. `PHYS-0C` goes first: it fixes the PSU emission waves and the pad-edge bunching that `L02` and `L03` show, and it edits the same contact logic in `pushElectrons` as `PHYS-0`. `6A-R` applies the `L02` decision (option B). `PHYS-0` is the flyback work, and `PHYS-0B` is the dielectric leak the owner reported.
   **In parallel** with step 1, because they share no source file with it: `TOOLS-4` → `UX-0`, `CI-2`, and `DOCS-2`. **`TOOLS-3`** changes the ladder tooling every worker uses, so it runs between two physics phases, never during one.
2. **`6B` → `6.0` → `6D`**: one at a time. `6B` and `6D` both edit `src/ui/experiments.ts`, and `6B` and `6.0` both extend the long-contract collector. `6.0` needs the `PHYS-0B` dielectric. **`UX-1`** runs after `6A-R` and `UX-0`; it edits lesson chrome, so not alongside `6B` or `6D`.
3. **`REL-0` → `7A`**: v2.0.
4. **`PHYS-1` → `PHYS-2` → `PHYS-3` → `6C`**: v2.1. `UX-2`, `UX-3` and `PERF-1` run any time after `7A`, when capacity allows; `PERF-1` not alongside a `PHYS-*` phase, because it moves the tests they re-measure.
5. **`8.1`**: v3.0. **`DOCS-3`** any time after `7A`.

## Master Execution Matrix

| Order | Phase ID | Status | Title & Scope | Upstream Deps | Downstream Deps | Model | Mode | Effort |
| :---: | :---: | :---: | :--- | :--- | :--- | :--- | :---: | :---: |
| **1** | **`5A`** | `DONE` | Shell, `#teacher-drawer`, HUD Safe-Frame, Live Material Sliders | `1–4B`, Spec `v2.2` | `5B`–`5F`, `6.0`–`6D` | Claude Sonnet 5.5 | `Normal` | `High` |
| **2** | **`5B`** | `DONE` | Camera `safeRect`, `PointerArbiter`, Dynamic Grid (`36x20..140x80`), CAD Tools & Undo | `5A` | `5C`–`5F`, `6.0`–`6D` | Claude Sonnet 5.5 | `Normal` | `High` |
| **3** | **`5C`** | `DONE` | Dopant vs. Ring Hole Hierarchy, De-Collided Multi-Probes, `surfaceCharge` & `currentDensity` | `5A`, `5B` | `5D`–`5F`, `6.0`–`6D` | Gemini Argon | `Normal` | `High` |
| **4** | **`5D`** | `DONE` | Multi-Trace Scope (`Y-T`/`X-Y`, Peak/Min, Ghost) & Live `1D Band & Potential Profile` | `5A`–`5C` | `5E`, `5F`, `6.0`–`6D` | Gemini Argon | `Normal` | `High` |
| **5** | **`5E`** | `DONE` | "On-Rails" Storyboard Player, `morphSceneCells`, Callouts & Teacher Keyframe Recorder | `5A`–`5D` | `5F`, `6.0`, `6A`–`6D` | Gemini Argon | `Normal` | `High` |
| **6** | **`5F`** | `DONE` | Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration | `5A`–`5E` | `6.0`, `6A`–`6D`, `PHYS-0`, `VER-5F`, `7A` | Gemini Argon | `Normal` | `High` |
| **7** | **`6A`** | `DONE` | Curriculum Block A: Electrodynamics Foundations (`Lessons L01–L05`) | `5A`–`5F` | `6B`–`6D` | Gemini Argon | `Normal` | `High` |
| **8** | **`HOTFIX-1`** | `DONE` | Restore Green Main — PSU Test Sign & Cross-Lesson Material Reset | `6A` | `PARITY-1`, `UI-1`, `UX-2`, `CI-1`, `6B`, `VER-5F`, `DOCS-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **9** | **`DOCS-1`** | `DONE` | Agent-Facing Docs Reconciliation — Skills, AGENTS.md, Known Inconsistencies & Elephant Workflow | `6A`, `HOTFIX-1` | `7A` | Gemini Argon | `Normal` | `High` |
| **10** | **`CI-1`** | `DONE` | Continuous Integration on Push to main | `HOTFIX-1` | `7A` | Gemini Argon | `Normal` | `High` |
| **11** | **`UI-1`** | `DONE` | Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading | `6A`, `HOTFIX-1` | `UX-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **12** | **`HOTFIX-2`** | `DONE` | Snapshot Restore Safety — Unknown Preset Fallback, Step State Round-Trip & Share-Link Isolation | `UI-1` | `UX-1`, `7A` | Gemini Argon | `Normal` | `Medium` |
| **13** | **`VER-5F`** | `DONE` | Voltmeter Verification Hardening — Analytical Oracles, Result Slots & Parity Pins | `5F`, `HOTFIX-1` | `FIX-5F`, `7A` | Gemini 4 Argon or Gemini 3.1 Pro | `Normal` | `Medium` |
| **14** | **`FIX-5F`** | `DONE` | Voltmeter Branch & Quadrature Parity — Canonical Closed-Switch Predicate & Shared Sample Count | `VER-5F` | `PARITY-1`, `PHYS-0`, `7A` | Gemini 4 Argon or Gemini 3.1 Pro | `Normal` | `High` |
| **15** | **`TOOLS-1`** | `DONE` | Reusable CDP Visual Check Helper | `HOTFIX-2` | `UX-2`, `7A` | Gemini Argon | `Normal` | `Medium` |
| **16** | **`UX-2`** | `BLOCKED` | Canvas Visual Hierarchy (Visual Review) | `6A`, `HOTFIX-1`, `TOOLS-1`, `7A` | None (post-release) | Gemini Argon | `Normal` | `High` |
| **17** | **`PARITY-1`** | `DONE` | Test/App Measurement Parity — Storyboard Replay Harness, GPU Warmup Sync, HUD Readout Fixes & Lesson-Regime Feasibility | `6A`, `HOTFIX-1`, `FIX-5F` | `6.0`, `6B`, `PHYS-0`, `PHYS-0B`, `7A`, `PHYS-0C`, `UX-1`, `6A-R`, `UX-0`, `HOTFIX-3`, `PERF-1`, `GPU-ONLY-1` | Gemini Argon | `Normal` | `High` |
| **18** | **`GPU-ONLY-1`** | `DONE` | Standalone GPU Evaluators & Silent-Zero Test Guard | `PARITY-1` | `GPU-ONLY-2` | Gemini Argon | `Normal` | `High` |
| **19** | **`GPU-ONLY-2`** | `DONE` | TypeScript Setup Layer Extraction | `GPU-ONLY-1` | `GPU-ONLY-3` | Gemini Argon | `Normal` | `High` |
| **20** | **`GPU-ONLY-3`** | `DONE` | Tier-1 First-Principles Micro-Scenarios & Stage Test Rewrite | `GPU-ONLY-2` | `GPU-ONLY-4A` | Gemini Argon | `Normal` | `High` |
| **21** | **`GPU-ONLY-4A`** | `DONE` | Session Decoupling, Live-State Lesson Patches & UI Test Migration | `GPU-ONLY-3` | `GPU-ONLY-4B` | Gemini Argon | `Normal` | `High` |
| **22** | **`GPU-ONLY-4B`** | `DONE` | Browser Host, Snapshot Export & GPU-Only Measurement | `GPU-ONLY-4A` | `GPU-ONLY-5` | Gemini Argon | `Normal` | `High` |
| **23** | **`GPU-ONLY-5`** | `DONE` | Scoped Tier-2 Lesson Contracts & CI Evaluation | `GPU-ONLY-4B` | `GPU-ONLY-6` | Gemini Argon | `Normal` | `High` |
| **24** | **`GPU-ONLY-6`** | `DONE` | Delete the CPU Solver & Legacy Suites, Unify Test Routing | `GPU-ONLY-5` | `TOOLS-2` | Gemini Argon | `Normal` | `High` |
| **25** | **`TOOLS-2`** | `DONE` | On-Demand RTX Chrome Backend for measure and test:long | `GPU-ONLY-6` | `GPU-ONLY-7`, `CI-2`, `DOCS-2`, `TOOLS-3`, `TOOLS-4`, `TOOLS-5` | Gemini Argon | `Normal` | `High` |
| **26** | **`TOOLS-5`** | `READY` | Parallel Seeds in the RTX Long Suite | `TOOLS-2` | None | Gemini Argon | `Normal` | `High` |
| **27** | **`GPU-ONLY-7`** | `DONE` | Open-Phase Rescope After CPU Retirement | `TOOLS-2` | `PHYS-0C`, `PHYS-0B`, `HOTFIX-3`, `6.0`, `6B`, `PERF-1` | Claude Opus 5.5 | `Normal` | `High` |
| **28** | **`PHYS-0C`** | `DONE` | Contact-Edge Charge Bunching & PSU Emission Waves | `PARITY-1`, `GPU-ONLY-7` | `PHYS-0`, `6A-R`, `PHYS-0D`, `PHYS-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **29** | **`6A-R`** | `READY` | Block A Storyboard Corrections — Stability-Floor Temperatures, L02 Claims & Runtime Temperature Guard | `PARITY-1`, `PHYS-0C` | `UX-1`, `7A`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **30** | **`PHYS-0`** | `READY` | Inductive Flyback Fidelity — Physical Switch Gap, Inner-Contact Flux Leak & Transit-Aware Flyback Metric | `5F`, `6A`, `PARITY-1`, `FIX-5F`, `PHYS-0C` | `PHYS-1`, `7A`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **31** | **`PHYS-0B`** | `READY` | Dielectric Integrity — Energy-Based Insulator Ionization & L04 Leak-Free Capacitor | `6A`, `PARITY-1`, `GPU-ONLY-7` | `PHYS-3`, `6D`, `7A`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **32** | **`6.0`** | `BLOCKED` | GPU RC-Filter Feasibility Check (`L12` / `L13`) | `5A`–`5F`, `PARITY-1`, `GPU-ONLY-7`, `PHYS-0B` | `6D`, `7A` | Gemini Argon | `Normal` | `High` |
| **33** | **`6B`** | `READY` | Curriculum Block B: Semiconductors, Doping & PN Diode (`Lessons L06–L08`) | `5A`–`5F`, `6A`, `PARITY-1`, `HOTFIX-1`, `GPU-ONLY-7` | `6C`, `6D`, `PHYS-1`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **34** | **`PHYS-0D`** | `READY` | Energy-Consistent Fermi Pressure | `PHYS-0C` | `PHYS-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **35** | **`PHYS-1`** | `BLOCKED` | Tier 1 Magic-Number Elimination: Relativistic Boris, Unified `relaxCoupling` & Contact/Ramp De-Tuning | `5A`–`5F`, `6A`, `6B`, `PHYS-0`, `PHYS-0C`, `7A`, `PHYS-0D` | `PHYS-2` | Gemini Argon | `Normal` | `High` |
| **36** | **`PHYS-2`** | `BLOCKED` | Tier 2 Field & Contact De-Calibration: Helmholtz Projection, Field-Driven Contacts & Boltzmann Scaling | `PHYS-1` | `PHYS-3` | Gemini Argon | `Normal` | `High` |
| **37** | **`PHYS-3`** | `BLOCKED` | Tier 3 Semiconductor Bond De-Calibration: Continuous Orbital Well & Energy-Conserving Transitions | `PHYS-2`, `PHYS-0B` | `6C` | Gemini Argon | `Normal` | `High` |
| **38** | **`6C`** | `BLOCKED` | Curriculum Block C: MOSFET (`Lesson L10`) | `5A`–`5F`, `6B`, `PHYS-3` | `8.1` | Gemini Argon | `Normal` | `High` |
| **39** | **`6D`** | `BLOCKED` | Curriculum Block D: RC Filters (`Lessons L12–L13`) | `5A`–`5F`, `6.0`, `6A`, `6B`, `PHYS-0B` | `7A`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **40** | **`TOOLS-4`** | `READY` | Long-Running Intel Browser for Agent Browser Tools (browser:up / browser:down) | `TOOLS-2` | `UX-0` | Gemini Argon | `Normal` | `High` |
| **41** | **`UX-0`** | `BLOCKED` | UI/UX Spec Design Review & Phone Layout Contract | `PARITY-1`, `TOOLS-4` | `UX-1`, `7A` | Gemini Argon | `Normal` | `High` |
| **42** | **`UX-1`** | `BLOCKED` | Guided-Lesson Chrome & Information Design (Visual Review) | `PARITY-1`, `UI-1`, `6A-R`, `HOTFIX-2`, `UX-0` | `UX-3`, `7A` | Gemini Argon | `Normal` | `High` |
| **43** | **`UX-3`** | `BLOCKED` | Mobile Layout & Touch Targets (Visual Review) | `UX-1`, `7A` | None (post-release) | Gemini Argon | `Normal` | `High` |
| **44** | **`HOTFIX-3`** | `DONE` | GPU State Preservation Across Lesson Cell Patches | `PARITY-1`, `GPU-ONLY-7` | `7A`, `REL-0` | Gemini Argon | `Normal` | `High` |
| **45** | **`PERF-1`** | `BLOCKED` | Test Suite Speed | `PARITY-1`, `GPU-ONLY-7`, `7A` | None (post-release) | Gemini Argon | `Normal` | `High` |
| **46** | **`CI-2`** | `READY` | GitHub Pages Deployment Workflow & Preview Channel | `TOOLS-2` | `REL-0` | Gemini Argon | `Normal` | `High` |
| **47** | **`DOCS-2`** | `READY` | Public Roadmap Generated from the Ladder | `TOOLS-2` | `REL-0`, `TOOLS-3` | Gemini Argon | `Normal` | `High` |
| **48** | **`TOOLS-3`** | `BLOCKED` | Extract the Elephant Ladder Pipeline into a Separate MIT Repository | `TOOLS-2`, `DOCS-2` | `REL-0` | Gemini Argon | `Normal` | `High` |
| **49** | **`REL-0`** | `BLOCKED` | Pre-Release AGPL Compliance & Public Hosting | `CI-2`, `DOCS-2`, `6B`, `6D`, `6A-R`, `PHYS-0`, `PHYS-0B`, `HOTFIX-3`, `TOOLS-3` | `7A` | Claude Opus 5.5 | `Normal` | `High` |
| **50** | **`7A`** | `BLOCKED` | AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging | `5A`–`5F`, `6.0`, `6A`, `6B`, `6D`, `PHYS-0`, `PHYS-0B`, `PHYS-0C`, `PARITY-1`, `UI-1`, `UX-1`, `CI-1`, `DOCS-1`, `HOTFIX-1`, `6A-R`, `VER-5F`, `FIX-5F`, `HOTFIX-2`, `TOOLS-1`, `UX-0`, `HOTFIX-3`, `REL-0`, `PHYS-0D` | `Release v2.0`, `DOCS-3`, `8.1`, `PHYS-1`, `UX-2`, `PERF-1`, `UX-3` | Gemini 3.8 Flash | `Normal` | `High` |
| **51** | **`8.1`** | `BLOCKED` | Major Update: BJT, JFET, Flip-Flop & Astable Lessons | `6C`, `7A` | None (post-release) | Gemini Argon | `Normal` | `High` |
| **52** | **`DOCS-3`** | `BLOCKED` | Decide on GitHub Milestones & Issues Sync (Post-Release) | `7A` | None (post-release) | Claude Opus 5.5 | `Normal` | `High` |

## Phase Template (Copy-Paste for Future Phases `7A+`, `8.1`, `PERF-1`, etc.)

````markdown
## Phase `<ID>`: <Concise Phase Title>

* **Phase ID:** `<ID>`
* **Status:** BLOCKED (<Upstream IDs>)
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

---

# PART I: Phase 5 UI, Metrology, CAD & Storyboard Engine (`5A` – `5E`)

## Phase `5A`: Single-Row Top Bar, Zero-Scrollbar 4-Column Shell, `#teacher-drawer`, HUD Safe-Frame & Live Material/Cell Telemetry

* **Phase ID:** `5A`
* **Status:** DONE
* **Depends On (Upstream):** `1–4B`, `UI-UX-SPEC v2.2`
* **Depended On By (Downstream):** `5B`, `5C`, `5D`, `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Consolidates `#top-bar` into a single `44px` non-wrapping row at $\ge 1280\text{ px}$ viewport width.
  * Eliminates nested vertical scrollbars in `#panel-brushes` (left) and `#panel-params` (right) on `1920x1080` screens by moving Teacher-only editors into a dedicated horizontal slide-out column (`#teacher-drawer` with `Material`, `Lesson`, and `Steps` tabs).
  * Establishes the Canvas HUD Safe-Frame bands (`T1` top scrubber/history, `T2` teacher keyframe recorder, `B` bottom hover telemetry/zoom/backend badge).
  * Automatically disables/dims `#btn-switch` when the active circuit contains zero `MaterialCode.Switch` cells.
  * Implements the deferred `Space` `keyup` Play/Pause chord so `Space + Left-drag` can pan the camera in Phase `5B` without accidentally pausing/unpausing.
  * Enables **live, reset-free updates** when dragging `#mat-binding-energy` ($E_b$), `#mat-bond-stiffness` ($k_{\text{spring}}$), or `#mat-energy-offset` ($W_f$) in the `Material` tab (essential for showcasing the transition from insulator $\to$ semiconductor $\to$ semimetal in Lessons `L01` and `L06`).
* **Architectural / Design Description:**
  * **Shell Layout (`index.html` & CSS):** 4-column CSS grid `#workspace-shell` with `grid-template-columns: var(--lw) var(--tw) minmax(0, 1fr) var(--rw)` where `--lw: 248px`, `--tw: 0px` (`264px` when `body.teacher.drawer-open`), and `--rw: 296px`.
  * **Test Contract Preservation (`docs/UI-UX-SPEC.md` Section 1.2):**
    * Pre-declares `#material-editor-drawer` inside the `Material` tab of `#teacher-drawer`.
    * Entering Teacher Mode (`#btn-teacher-toggle`) opens `#teacher-drawer` on the `Steps` tab so `#material-editor-drawer` remains collapsed (`aria-expanded="false"`, `hidden`, `display: none`) until `#btn-edit-material` or the `Material` tab is clicked (satisfying `tests/ui/app.test.ts:1284-1365`).
    * Keeps `#btn-edit-lesson` (`hidden` in Student Mode, exact label `Edit Lesson` with pencil icon) separate from `#btn-teacher-toggle` (satisfying `tests/ui/authoring.test.ts:106`).
  * **Hover Telemetry (`#status-bar`):** Reads `sites`, `phi`, and `Ex`/`Ey` at the hovered cell `(i, j)` in $O(1)$ without per-frame heap allocations.
  * **Live Reset-Free Scalar Material Updates (Codebase Audit Resolution):**
    * **CPU & Uniform Table (`src/sim/materials.ts:26-55, 168-242`, `src/webgpu/layout.ts:451-472`, `src/webgpu/wgsl/common.ts:62-64, 124, 158-178`):** `updateMaterialSpec(code, patch)` mutates `MATERIALS[code]` in-place (`energyOffset` at lines `194-196`, `bindingEnergy`/`freeingEnergy` at lines `198-209`, `bondStiffness` at lines `215-226`). `packMaterialTable()` packs `(energyOffset, bondStiffness, bindingEnergy, packedFlagsAndValence)` into the 144-byte `MaterialTable` uniform (`@group(0) @binding(2) var<uniform> materials: MaterialTable`).
    * **CPU/GPU Stage Consumption (`src/webgpu/stages/push.ts:159-214, 520-538`, `src/webgpu/stages/bonds.ts:112-119, 186-200`, `src/webgpu/state.ts:805-813`):**
      * `energyOffset` ($W_f$) is read dynamically every step via `matEnergyOffset(mat)` in `push.ts:159-164` (`effectiveOffset`) and `bonds.ts:263, 319`, and on CPU via `effectiveOffset` (`src/sim/scene.ts:118-121`) and `baseMaterialOffset` (`src/sim/forces.ts:315-318`).
      * `bindingEnergy` ($E_b$) and `bondStiffness` ($k_{\text{spring}}$) are read from `spots[spotIdx].freeingEnergy` / `spotEffectiveFreeingEnergy(sp)` (`bonds.ts:112-119`, `push.ts:523-527`) and `spots[spotIdx].stiffness` (`push.ts:522`, `bonds.ts:187`). `GpuState.updateMaterialTable()` (`src/webgpu/state.ts:805-813`) already writes **both** `packMaterialTable()` to `buffers.materials` and `packSpots(this.sourceEngine.bonds)` to `buffers.spots` via `device.queue.writeBuffer`.
      * **Required Hook Point (`src/ui/sessionController.ts:549-590`, `src/ui/app.ts:267-378`):** In `SimulationSession.updateMaterialParameters` (`src/ui/sessionController.ts:565-587`), extend the non-structural branch (`if (!structuralChange && (patch.bindingEnergy !== undefined || patch.bondStiffness !== undefined))`) so every non-dopant-ion spot belonging to `code` updates **both** `bonds.spotFreeingEnergy[s] = newMat.bindingEnergy` and `bonds.spotStiffness[s] = newMat.bindingEnergy >= 3.0 ? newMat.bondStiffness : newMat.bondStiffness * 0.75` (matching `src/sim/bonds.ts:162-179`), and wire `#mat-bond-stiffness` (`#val-mat-bond-stiffness`) and `#mat-energy-offset` (`#val-mat-energy-offset`) in `src/ui/app.ts:267-378` (`ensureMaterialEditorDOM`, `syncMaterialEditorUI`, `applyMaterialParameterPatch`).
* **Prompt Metadata:**
  * **Model:** `Claude Sonnet 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 1.2, 3.1, 3.2, 3.3, 4 Phase 5A, and 5.3) and inspect `docs/mockups/ui-v2-mockup.html`, `index.html`, `src/ui/app.ts`, and `src/ui/sessionController.ts`. Implement **Phase 5A: Single-Row Top Bar, Zero-Scrollbar 4-Column Shell with `#teacher-drawer`, HUD Safe-Frame Bands, Contextual Switch Control, Live Hover Inspector, and Live Scalar Material Updates**.

  1. **Hard Scope Guardrails:**
     - Do NOT modify physics solver logic in `src/sim/` or `src/webgpu/stages/`.
     - Preserve 100% of existing DOM IDs, `data-brush`, `data-layer`, `data-collapse-target`, `#speed-select` option values (`1, 2, 4, 12, 36`), and modal dialogs listed in `docs/UI-UX-SPEC.md` Section 1.2.
     - Keep `#btn-edit-lesson` separate from `#btn-teacher-toggle`.
     - Keep `#material-editor-drawer` collapsed by default (`aria-expanded="false"` on `#btn-edit-material`, `hidden` and `style.display = 'none'` on `#material-editor-drawer`) when entering Teacher Mode until `#btn-edit-material` or the `Material` tab is clicked.

  2. **Single-Row `#top-bar` (`44px`) & 4-Column Shell (`index.html` & CSS):**
     - Port the single-row `#top-bar` (`.transport-pill` grouping `#btn-play`, `#btn-step`, `#btn-reset`, `#speed-select`) and the 4-column CSS grid `#workspace-shell` (`--lw: 248px`, `--tw: 0px | 264px`, `--rw: 296px`) from `docs/mockups/ui-v2-mockup.html`.
     - Apply compact card padding (`6px 8px`), `16px` range slider thumbs (`24px` under `@media (pointer: coarse)`), and 2-column `.brush-grid` and `.layer-grid` so `#panel-brushes` and `#panel-params` have zero vertical scrollbars at `1920x1080`.
     - Pre-declare `#teacher-drawer` with tabs `[data-teacher-tab="material" | "lesson" | "steps"]` hosting `#material-editor-drawer` (`#mat-valence-electrons`, `#mat-bond-slots`, `#mat-binding-energy` `0..6 step 0.05`, plus `#mat-bond-stiffness` `#val-mat-bond-stiffness` and `#mat-energy-offset` `#val-mat-energy-offset`).

  3. **Live Scalar Material Updates (`src/ui/sessionController.ts:549-590`, `src/ui/app.ts:267-378`):**
     - In `SimulationSession.updateMaterialParameters` (`src/ui/sessionController.ts:565-587`), extend the non-structural branch so adjusting `bindingEnergy` or `bondStiffness` updates both `bonds.spotFreeingEnergy[s] = newMat.bindingEnergy` and `bonds.spotStiffness[s] = newMat.bindingEnergy >= 3.0 ? newMat.bondStiffness : newMat.bondStiffness * 0.75` in-place on `this.engine.bonds` for non-dopant-ion spots (matching `src/sim/bonds.ts:162-179`), while `energyOffset` updates `MATERIALS[code].energyOffset` via `updateMaterialSpec`.
     - Call `this.gpuEngine?.updateMaterialTable()` (`src/webgpu/state.ts:805-813`) so both `buffers.materials` (`packMaterialTable`) and `buffers.spots` (`packSpots`) upload live to WebGPU without resetting particles (reserving `rebuildEngines` for `valenceElectrons` and `bondSlots`).

  4. **HUD Safe-Frame Bands, Contextual Switch, Hover Inspector & Deferred `Space`:**
     - Add `#canvas-hud` bands (`T1`, `T2`, `B`) inside `#canvas-container`, moving `#btn-undo` and `#btn-redo` into `#history-pills` in band `T1`.
     - Disable `#btn-switch` (`title="No Switch tiles in this circuit"`) whenever the active scene has zero `MaterialCode.Switch` cells, and re-enable it automatically when switch cells exist.
     - Update `#status-bar` on canvas pointer hover with `Grid {nx}x{ny} | Cell ({i}, {j}) | {MaterialName} | phi = {phi} V | |E| = {eMag} V/cell`.
     - Update the global `Space` handler (`src/ui/app.ts:2457-2469`) so `keydown` sets `spaceHeld = true` (`e.preventDefault()`, ignoring `e.repeat`) and toggles Play/Pause on `keyup` only if no canvas pan gesture consumed the chord.

  5. **Verification Gate:**
     - Add/update UI unit tests in `tests/ui/` covering `#teacher-drawer`, live scalar `bindingEnergy`/`bondStiffness`/`energyOffset` updates without engine rebuild, contextual `#btn-switch`, deferred `Space` `keyup`, and `#status-bar` hover telemetry.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5A-1` (RESOLVED):** Audited `src/sim/materials.ts:185-242`, `src/webgpu/layout.ts:451-472`, `src/webgpu/wgsl/common.ts:62-64, 158-178`, `src/webgpu/stages/bonds.ts:112-119, 187`, `src/webgpu/stages/push.ts:159-164, 520-527`, `src/webgpu/state.ts:805-813`, and `src/ui/sessionController.ts:549-590`. `energyOffset` and `bindingEnergy` are read dynamically from `MaterialTable` (`@group(0) @binding(2)`) and `spots` (`@group(1)`), and `GpuState.updateMaterialTable()` (`state.ts:805-813`) already re-uploads both `packMaterialTable()` and `packSpots(this.sourceEngine.bonds)`. Updating `bonds.spotStiffness[s]` alongside `bonds.spotFreeingEnergy[s]` in `SimulationSession.updateMaterialParameters` (`sessionController.ts:565-587`) makes all three sliders (`bindingEnergy`, `bondStiffness`, `energyOffset`) 100% live and reset-free on both CPU and WebGPU.

---

## Phase `5B`: Camera Safe-Rect Controller, Unified `PointerArbiter`, Dynamic Grid Resizer & CAD Painter Tools

* **Phase ID:** `5B`
* **Status:** DONE
* **Depends On (Upstream):** `5A`
* **Depended On By (Downstream):** `5C`, `5D`, `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Upgrades `ViewportCamera` (`src/ui/camera.ts`) so all automatic fits (`Fit View`, lesson load, grid resize, storyboard step transitions) target the HUD `safeRect` rather than the raw canvas, preventing HUD bands from ever covering the top circuit branch (`y = 23..30`).
  * Raises `MAX_ZOOM` from `120` to `200 px/site` so $5.0\times$ relative zoom (`zoomRel = zoom / fitZoom`) is reachable on `36x20` micro-grids.
  * Replaces ad-hoc pointer handlers in `src/ui/workspaceEvents.ts` with the single 6-tier `PointerArbiter` state machine (`docs/UI-UX-SPEC.md` Section 5).
  * Adds the Dynamic Grid Size switcher (`36x20`, `70x40`, `112x64`, `140x80`, `Custom`) and non-destructive $y$-up anchor resizer (`center` | `top-left`) with reversible even offsets (`2 * Math.trunc(...)`) that preserve the $2 \times 2$ dopant sublattice parity.
  * Expands the painter (`src/ui/painter.ts`) with `wire` (Manhattan L-trace, `Shift` flips elbow), `loop` (hollow rectangle with `Vacuum` interior core), component `stamp` prefabs (`pn-diode`, `capacitor`, `hollow-coil`, `mosfet`, `npn-bjt`, `jfet`), and a 30-step `UndoRedoStack` (`Ctrl+Z` / `Ctrl+Y`).
* **Architectural / Design Description:**
  * **Coordinate Contract (`docs/UI-UX-SPEC.md` Section 6, `src/ui/camera.ts:23-25, 79-189`):** `MAX_ZOOM` raised from `120` to `200`. `screenToGrid` returns both `cell` (`Math.floor` for brushes, hover, switches, ghost preview) and `node` (`Math.round` for $\phi$ nodes), plus `fitToRect(worldRect: GridRect, safeRect: ScreenRect)`, `visibleGridRect(safeRect: ScreenRect)`, `zoomRel(safeRect: ScreenRect)`, and `animateToRect(worldRect: GridRect, safeRect: ScreenRect, durationMs = 380)`.
  * **Screen-Space Probe Hit Radius (`src/ui/workspaceEvents.ts:42-44, 149, 202-219`, `src/ui/probes.ts:392`):** `getProbeHitRadiusSites(pps) = 24 / pps` (`24px` screen radius at all zoom levels).
  * **Tier 3 Click-vs-Drag Demotion:** Pressing on a `Switch` or `PSU` electrode enters `PRESS_PENDING`; releasing within $< 4\text{ px}$ and $< 300\text{ ms}$ toggles the switch (both running and paused, resolving `workspaceEvents.ts:219`) or opens `#psu-electrode-popover`, whereas dragging $\ge 4\text{ px}$ demotes cleanly to a Tier 5 brush stroke starting at the initial down cell.
  * **Non-Destructive Resizer & RLE Schema (`src/ui/sessionController.ts:911`, `src/ui/share.ts:271-276`):** `resizeGrid(newW: number, newH: number, anchor: 'center' | 'top-left')` applies `resizeSceneNonDestructive` with even $y$-up offsets (`2 * Math.trunc(...)`) and calls `rebuildEngines()`. `deserializeExperimentState` (`src/ui/share.ts:271-276`) accepts `w in [16, 200]` and `h in [12, 120]`.
  * **Adaptive Poisson Budget for Larger Grids:** When resizing to `112x64` or `140x80`, scale the Dirichlet/Poisson relaxation sweep count proportionally to $\max(n_x, n_y) / 70$ so long wires settle without voltage sag, without adding any compute storage buffers (`maxStorageBuffersPerShaderStage <= 8` preserved).
* **Prompt Metadata:**
  * **Model:** `Claude Sonnet 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.2, 4 Phase 5B, 5, and 6) and implement **Phase 5B: Camera Safe-Rect Controller, Unified `PointerArbiter`, Dynamic Grid Switcher/Resizer, CAD Painter Tools (`Wire`, `Loop`, `Stamp`), and 30-Step Undo/Redo**.

  1. **Camera & Safe-Rect Contract (`src/ui/camera.ts`):**
     - Widen `MAX_ZOOM` to `200`. Implement `screenToGrid` and `gridToScreen` (Section 6.2), `fitToRect(worldRect, safeRect)`, `visibleGridRect(safeRect)`, `zoomRel(safeRect)`, `animateToRect(worldRect, safeRect, 380)` (interpolating `cx`, `cy`, and `ln z`), and the viewport-resize invariant (Section 6.5).

  2. **Unified `PointerArbiter` (`src/ui/workspaceEvents.ts`):**
     - Implement the Section 5 state machine (`IDLE`, `PINCH`, `PAN`, `DRAG_PROBE`, `PRESS_PENDING`, `STROKE`, `EYEDROPPER`).
     - Pan only on `button === 1`, `Space + Left-drag`, or Tier 4 (brush-locked lessons); reassign `Shift + drag` to orthogonal stroke/square-box lock and `Alt + click` / key `I` to Eyedropper.
     - Set probe hit radius to `24 / pps` (screen-space `24px`), unify box mode on `screenToGrid().cell` (`Math.floor`), implement `< 4px` / `< 300ms` Tier 3 Switch/PSU click with drag demotion to Tier 5 stroke, Right-click Eraser (`contextmenu` suppressed), and `Esc` stroke cancellation (restoring pre-stroke snapshot without pushing an undo entry).

  3. **Dynamic Grid Switcher & Non-Destructive Resizer (`src/ui/sessionController.ts`, `src/ui/share.ts`):**
     - Wire `#grid-size-select` (`36x20`, `70x40`, `112x64`, `140x80`, `custom`) and `#grid-anchor-select` (`center`, `top-left`) using `resizeSceneNonDestructive` with even `2 * Math.trunc(...)` y-up offsets (Section 2.2.3).
     - Shift electrodes, probes, and camera by `(di, dj)`, rebuild CPU/GPU engines cleanly, scale Poisson relaxation sweeps proportionally for grids larger than `70x40`, and relax `deserializeExperimentState` in `src/ui/share.ts` to accept `w in [16, 200]` and `h in [12, 120]`.

  4. **CAD Painter & 30-Step Undo/Redo (`src/ui/painter.ts`):**
     - Extend `PaintMode = 'pen' | 'box' | 'wire' | 'loop' | 'stamp'`.
     - Implement `computeManhattanWireCells` (`Shift` flips elbow), `computeHollowCoilCells` (keeping interior core `Vacuum`), component stamps (`pn-diode`, `capacitor`, `hollow-coil`, `mosfet`, `npn-bjt`, `jfet`), and `UndoRedoStack` (`maxDepth = 30`) wired to `#btn-undo`, `#btn-redo`, and `Ctrl+Z` / `Ctrl+Y`.

  5. **Verification Gate:**
     - Add unit tests in `tests/ui/camera.test.ts` (500-sample `screenToGrid`/`gridToScreen` round-trip and NDC agreement per Section 6.3) and `tests/ui/workspaceEvents.test.ts` (all arbiter tiers, Space chord, Shift orthogonal lock, and lossless `70x40 -> 140x80 -> 70x40` resize round-trips).
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5B-1`:** Ensure that when `P-Acceptor` or `N-Donor` brush is used with `Box`, `Wire`, or `Pen` at stride `2` (`1:4` sublattice), it fills host `Silicon` (`MaterialCode.Silicon`) on non-dopant parity sites automatically (matching existing composite doping behavior in `painter.ts`).

---

## Phase `5C`: Canvas Visual Hierarchy, De-Collided Multi-Probes & WebGPU Field/Charge Overlays

* **Phase ID:** `5C`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`
* **Depended On By (Downstream):** `5D`, `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Visually separates fixed dopant ions (`Donor` $\oplus$, `Acceptor` $\ominus$ drawn at reduced contrast `alpha = 0.42` when neutralized, brightening to `1.0` when uncovered inside a depletion zone) from mobile carriers (`Free Electrons` solid glowing `#38bdf8` circles $\bullet$, `Bond Vacancies / Holes` hollow `#fb7185` coral rings $\bigcirc$ with `2.2px` stroke).
  * Adds two new visualization layers to `#card-layers`, `LayerVisibility`, WebGPU `renderer.ts`, and Canvas2D fallback:
    1. `Surface Charge (+/-)` (`LAYER_SURFACE_CHARGE = 1 << 8`): highlights positive (`#ff6b8b`) and negative (`#38bdf8`) boundary charge accumulation along conductor/semiconductor edges adjacent to `Vacuum`/`Insulator` (essential for Lesson `L02` *Field Before Flow* and Lesson `L04` *Capacitor*).
    2. `Current Density (J)` (`LAYER_CURRENT_DENSITY = 1 << 9`): renders smooth macroscopic current streamlines/arrows from Eulerian `fieldJ`.
  * Uses log-compressed arrow sizing for `Electric Field (E)` so internal wire fields and PN depletion fields are clearly visible alongside vacuum fringes, and adds $\odot / \otimes$ polarity glyphs when `Magnetic Field (B)` is enabled.
  * De-collides on-canvas probe badges (`V`, `I`, `T`) using normal offsets + 1-pass screen-space bounding-box repulsion clamped to `safeRect`, supports multiple distinct voltmeter/ammeter badges (`V_1`, `V_2`, `I_1`, `I_2`), synchronizes canvas and scope EMA readouts, and draws the Ghost Brush preview + `[W x H cells]` dimension badge.
* **Architectural / Design Description:**
  * **Zero Compute Buffer Additions (`docs/UI-UX-SPEC.md` Section 2.1, `maxStorageBuffersPerShaderStage <= 8`):**
    * Compute stages `push.ts:32-39`, `fields.ts:24-31`, and `bonds.ts:341-348` are already at the hardware ceiling (`8/8` storage buffers) and must not be modified.
    * `LayerVisibility` and `packLayerFlags(layers: LayerVisibility)` (`src/webgpu/renderContracts.ts:13-86`, `src/ui/layers.ts`) add `surfaceCharge: boolean` (`LayerBit.SurfaceCharge = 1 << 8 = 256`) and `currentDensity: boolean` (`LayerBit.CurrentDensity = 1 << 9 = 512`).
    * `surfaceCharge` is evaluated inside `fsGrid` (`src/webgpu/renderer.ts:81-84, 210-310`), which *already* binds `sites` (`@binding(0)`) and `rho` (`@binding(2)`) ($4/8$ storage buffers).
    * `currentDensity` binds existing `state.buffers.fieldJ` at `@group(1) @binding(2)` in `vectorGroup1Layout` (`src/webgpu/renderer.ts:457-458, 1432`), bringing `vectorPipeline` from $2$ to $3/8$ read-only storage buffers.
    * `particlePipeline` (`src/webgpu/renderer.ts:773-980`, $4/8$ storage buffers) renders static dopant ions at recessed contrast (`alpha = 0.42`) and mobile vacancies as hollow `#fb7185` coral rings (`2.2px` stroke).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.1, 4 Phase 5C, and 6.3) and implement **Phase 5C: Canvas Visual Hierarchy (Recessed Dopants vs. Ring Holes), De-Collided Multi-Probe Badges, Ghost Brush Preview, and WebGPU/Canvas2D `surfaceCharge` & `currentDensity` Overlays**.

  1. **Zero Compute Buffer Bloat (Section 2.1):**
     - Do NOT add storage buffers to any compute pipeline.
     - Extend `LayerVisibility` (`src/ui/layers.ts`, `src/webgpu/renderContracts.ts`) with `surfaceCharge` (`1 << 8`) and `currentDensity` (`1 << 9`).
     - In `src/webgpu/renderer.ts`, render `surfaceCharge` inside `fsGrid` using already-bound `sites` (`@binding(0)`) and `rho` (`@binding(2)`) (`4/8` buffers), and bind `state.buffers.fieldJ` at `@group(1) @binding(2)` in `vectorGroup1Layout` (`3/8` buffers) to render `currentDensity` streamlines. Mirror both overlays in the Canvas2D fallback renderer.

  2. **Dopant Ion vs. Mobile Hole Visual Hierarchy & Field Glyphs:**
     - Render static `Donor` (+) and `Acceptor` (-) ions with recessed contrast (`alpha = 0.42` when neutralized, `1.0` when uncovered in a depletion zone) and render mobile `vacancies` (holes) as hollow `#fb7185` rings (`2.2px` stroke) distinct from solid `#38bdf8` free electrons.
     - Apply log-compressed scaling to `electricField` arrows so internal wire and PN junction fields are clearly visible, and render out-of-page / into-page polarity glyphs when `magneticField` is active.

  3. **De-Collided Multi-Probe Badges & Ghost Preview (`src/ui/overlay.ts`):**
     - Offset voltmeter badges (`V_diode` or `V_1`, `V_2`) `18px` normal to the `(+)`-`(-)` line, anchor ammeter badges (`I_1`, `I_2`) `16px` below the lower endpoint, run 1-pass screen-space AABB repulsion clamped to `safeRect`, and feed both canvas badges and `#scope-legend` from the same smoothed EMA probe buffer.
     - Draw the floor-quantized Ghost Brush preview and `[W x H cells]` dimension badge from the exact `screenToGrid().cell` footprint used by `PointerArbiter`.

  4. **Verification Gate:**
     - Validate all modified WGSL shaders with `electron-canvas_wgsl-tools` (`validate_and_reflect_wgsl`, `compile_wgsl_dawn`).
     - Add unit/GPU tests for `packLayerFlags`, badge de-collision, and render pipeline bindings.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5C-1`:** Ensure that when a circuit has 2 voltmeters (e.g., $V_{\text{in}}$ and $V_{\text{out}}$ in Lessons `L12`–`L15`) or 2 ammeters ($I_B$ and $I_C$ in Lesson `L09`), each probe gets a distinct color (`#38bdf8` cyan for `V_1`, `#34d399` emerald for `V_2`; `#fb7185` coral for `I_1`, `#f59e0b` amber for `I_2`) both on the canvas and in `#scope-legend`.

---

## Phase `5D`: Hardware-Style Oscilloscope (`Y-T` / `X-Y` Curve Tracer, Multi-Trace) & Live `1D Band & Potential Profile` Dock

* **Phase ID:** `5D`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`, `5C`
* **Depended On By (Downstream):** `5E`, `5F`, `6.0`, `6A`–`6D`
* **Functional Description:**
  * Adds the bottom-dock tab switcher in `#scope-dock`: **`Oscilloscope`** vs. **`1D Band & Potential Profile`**.
  * Upgrades `ScopeRenderer` (`src/ui/probes.ts`):
    * Left/right axis ticks (`0V`, `0A`, $\pm V_{\max}$, $\pm I_{\max}$).
    * Vertical dashed event markers (`Polarity Flip`, `Switch`, `Step`) with labels.
    * Live `V peak / min` transient readout badge (critical for measuring the $>5\times$ inductive flyback spike in `L05` and filter attenuation in `L12`/`L13`).
    * Faint dashed `Ghost Trace` of the previous step or polarity for instant visual comparison.
    * `[Y-T Time | X-Y (I-V)]` mode switch plotting live $I$ vs. $V$ (with operating-point dot) for Ohm's law (`L03`), diode rectification (`L08`), transistor output curves (`L09`–`L11`), and oscillator limit cycles (`L15`).
    * Simultaneous plotting of up to **2 Voltmeters (`V_1`, `V_2`)** and **2 Ammeters (`I_1`, `I_2`)**.
  * Implements `src/ui/bandProfile.ts`:
    * Samples 32 points along the primary voltmeter line `(+) -> (-)` to plot electrostatic potential energy $-q\phi(x)$, Conduction Band edge $E_C(x) = E_{C0}(x) - q\phi(x) - \chi(x)$, Valence Band edge $E_V(x) = E_C(x) - E_{\text{bind}}(x)$, quasi-Fermi level $E_F(x)$, and shaded depletion width $W_{\text{dep}}$.
    * Live changes to `#mat-binding-energy` ($E_b$) immediately widen or close the $E_C(x) - E_V(x)$ gap on the plot.
* **Architectural / Design Description:**
  * **Zero-Stall GPU Profile Readback (`docs/UI-UX-SPEC.md` Section 2.1, `maxStorageBuffersPerShaderStage <= 8`):**
    * Binds `state.buffers.phi` at `@group(1) @binding(7)` in `ThermostatStage` (`src/webgpu/stages/thermostat.ts:23-29, 408`, bringing `thermostat.ts` from $6$ to $7/8$ storage buffers, strictly $\le 8$; `siteMaterial(scene, i, j)` is read directly on CPU from `session.scene.materials` so an 8th buffer is not even required).
    * Expands `PROBE_RESULTS_SIZE` (`src/webgpu/layout.ts:28`) and `probeResults` (`src/webgpu/stages/thermostat.ts:27`) from `16 x vec4<f32>` (`256 B`) to `32 x vec4<f32>` (`512 B`), writing 32 interpolated spatial samples along the primary voltmeter segment `(ax, ay) -> (bx, by)` into `probeResults[16..31]` for asynchronous readback via `diagnosticRing` (`WebGPUEngine.pollDiagnostics()` in `src/webgpu/engine.ts:44-62`).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.1 and 4 Phase 5D) and implement **Phase 5D: Hardware-Style Oscilloscope (`Y-T` & `X-Y` Curve Tracer, Multi-Probe Traces, Peak/Min Badge, Ghost Trace, Event Markers) and Live `1D Band & Potential Profile` Dock**.

  1. **GPU & CPU Spatial Profile Sampling (`src/webgpu/stages/thermostat.ts`, `src/webgpu/engine.ts`):**
     - Bind `state.buffers.phi` at `@group(1) @binding(7)` in `thermostat.ts` (`7/8` storage buffers, obeying `<= 8`) and write 32 spatial profile samples (`phi`, `Ex`, `Ey`, `siteMat`) along the primary voltmeter line `(ax, ay) -> (bx, by)` into `probeResults[16..31]` via `diagnosticRing`.
     - Provide an identical 32-sample spatial reader on the CPU engine (`src/sim/`) when running in CPU fallback mode.

  2. **Oscilloscope Upgrades (`src/ui/probes.ts`):**
     - Add `[Oscilloscope]` and `[1D Band & Potential Profile]` tabs and `[Y-T Time | X-Y (I-V)]` mode buttons in `#scope-dock` header while preserving `#scope-avg-select`, `#scope-timediv-select`, and `#btn-toggle-scope`.
     - Render `0V`/`0A` axis ticks, vertical dashed event markers (`Polarity Flip`, `Switch`, `Step`), a `V peak / min` transient badge, a faint dashed `Ghost Trace` of the prior step/polarity, `X-Y` curve-tracer mode (`I` vs `V`), and simultaneous traces for up to 2 voltmeters (`V_1`, `V_2`) and 2 ammeters (`I_1`, `I_2`).

  3. **Live 1D Energy-Band & Potential Profile (`src/ui/bandProfile.ts`):**
     - Plot live $-q\phi(x)$, $E_C(x) = E_{C0}(x) - q\phi(x) - \chi(x)$, $E_V(x) = E_C(x) - E_{\text{bind}}(x)$, quasi-Fermi level $E_F(x)$, and shaded depletion width $W_{\text{dep}}$ along the primary voltmeter line.
     - Ensure live updates to `#mat-binding-energy` immediately update the $E_C - E_V$ separation in the band plot.

  4. **Verification Gate:**
     - Validate modified WGSL with `electron-canvas_wgsl-tools`.
     - Add unit and GPU tests verifying the 32-point band profile readback, `X-Y` scope mode, and multi-probe traces.
     - Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5D-1`:** Apply an exponential moving average ($\alpha \approx 0.15$) to the 32 spatial $\phi(x)$ samples in `bandProfile.ts` so single-particle thermal fluctuations do not make the $E_C(x)$ and $E_V(x)$ curves jitter at low averaging settings.
  * **[Handoff Note]:** Use resolveProbeColors(probes) from src/ui/probes.ts and #scope-legend in #scope-header for multi-trace Y-T and X-Y scope plotting.


---

## Phase `5E`: "On-Rails" Multi-Step Storyboard Player, Surgical Cell Morphing & Teacher Keyframe Recorder

* **Phase ID:** `5E`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`, `5C`, `5D`
* **Depended On By (Downstream):** `5F`, `6.0`, `6A`, `6B`, `6C`, `6D`
* **Functional Description:**
  * Implements the interactive **On-Rails Storyboard Player** (`#step-scrubber-bar` in HUD band `T1`, `[` / `]` and `ArrowLeft` / `ArrowRight` keyboard navigation) and the **Teacher Keyframe Recorder** (`#teacher-keyframe-bar` in HUD band `T2` + `Steps` tab in `#teacher-drawer`).
  * Stepping between `LessonStep` keyframes smoothly animates the camera (`animateToRect(step.cameraRect, safeRect, 380)`), updates the spotlight dimming mask (`spotlightRect`), applies surgical charge-neutral cell patches (`morphSceneCells`), updates circuit parameters (`sourceVoltage`, `gateVoltage`, `temperature`, `switchClosed`, `materialOverrides`, per-electrode AC/DC `electrodeOverrides`, `probes`), switches visualization layers, switches bottom-dock tabs (`scope` vs. `band` and `yt` vs. `xy`), snapshots the oscilloscope `Ghost Trace`, and positions glassmorphic callout cards (`LessonCallout[]`) with SVG leader arrows pinned to `targetCell`.
  * Implements the 12-slot `protectRects` avoidance scorer (`docs/UI-UX-SPEC.md` Section 3.3.3) so auto-placed callout cards never cover circuit wires, the spotlight hole, or `targetCell` pins.
* **Architectural / Design Description:**
  * **Curriculum-Complete `LessonStep` Schema (`src/ui/experiments.ts:45-58`, `src/ui/share.ts:34-68`):**
    * `ElectrodeStepOverride`: `{ electrodeIndex?, role?: 'plus' | 'minus' | 'gate', mode?: 'dc' | 'ac', dcOffset?, acAmp?, acFreq?, acPhaseDeg?, workFunction? }`.
    * `LessonStep`: `{ id, label, cameraRect?, spotlightRect?, protectRects?, sourceVoltage?, gateVoltage?, temperature?, switchClosed?, materialOverrides?, electrodeOverrides?, probes?, layers?, activeDockTab?, scopeMode?, cellPatches?, warmupSteps?, callouts, showPrediction? }`.
  * **Surgical Cell Morphing (`morphSceneCells` in `src/sim/bonds.ts` / `src/ui/sessionController.ts`, `docs/UI-UX-SPEC.md` Section 2.3):** Diffs modified cells $S_{\text{changed}}$ + 8-connected semiconductor halo $S_{\text{halo}}$ (`hasHostSiliconNeighbor8` in `src/sim/bonds.ts:556-607`), preserves all exterior particles' continuous positions/velocities, re-populates only $S_{\text{patch}}$ to exact local charge neutrality ($\rho = 0$), rebuilds `BondTopology` (`buildBondTopology` in `src/sim/bonds.ts:125`), and uploads modified `sites`, `nuclei`, `electrons`, `spots`, and `slotOccupant` buffers via `device.queue.writeBuffer` (`src/webgpu/state.ts:805-830`, zero storage buffer layout changes, `maxStorageBuffersPerShaderStage <= 8` preserved) without a reset shockwave.
  * **Storyboard Controller (`applyLessonStep(stepIndex: number)` in `src/ui/sessionController.ts` & `src/ui/app.ts`):** Coordinates `camera.animateToRect(step.cameraRect, safeRect, 380)`, `morphSceneCells`, parameter/layer/dock transitions, and 12-slot `protectRects` callout placement.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 200 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/UI-UX-SPEC.md` (Sections 2.3, 3.2, 3.3, and 4 Phase 5E) and `docs/IMPLEMENTATION-LADDER.md` (Phase 5E), and implement **Phase 5E: "On-Rails" Multi-Step Storyboard Player, Surgical Cell Morphing (`morphSceneCells`), Callout Cards with `protectRects` Avoidance, and Teacher Keyframe Recorder**.

  1. **Enriched `LessonStep` Schema (`src/ui/experiments.ts`, `src/ui/share.ts`):**
     - Add `LessonStep`, `LessonCallout`, and `ElectrodeStepOverride` supporting `cameraRect`, `spotlightRect`, `protectRects`, `sourceVoltage`, `gateVoltage`, `temperature`, `switchClosed`, `materialOverrides`, `electrodeOverrides`, `probes`, `layers`, `activeDockTab`, `scopeMode`, `cellPatches`, `warmupSteps`, `callouts`, and `showPrediction`.
     - Maintain 100% backward compatibility with 1-step lessons.

  2. **Surgical Cell Morphing (`morphSceneCells`):**
     - Implement `morphSceneCells` (Section 2.3) so `cellPatches` update only the patched region and its 8-connected halo with local charge neutrality (`rho = 0`), keeping exterior drifting electrons and nuclei intact on both CPU and WebGPU.

  3. **Callouts, Leader Arrows & `protectRects` Avoidance (Section 3.3.3):**
     - Render `#callout-layer` cards (`#guidance-banner` as card 0) inside `safeRect`, score the 12 candidate positions against `protectRects` (clipped to grid), `spotlightRect`, and `targetCell` discs when `cardPos` is omitted, and render SVG leader lines to `gridToScreen(target.x + 0.5, target.y + 0.5)`.
     - Enable Tier 1 card header drag (`cardPos`), `resize-grip` drag (`cardWidth`), and `target-pin` drag (`targetCell`) in Teacher Mode.

  4. **Teacher Keyframe Recorder & JSON Serialization:**
     - Wire `#teacher-keyframe-bar` (`Update Step from View`, `+ Record Step`, `Spotlight = View`, `Add Callout`, `Delete Step`) and the `Steps` tab in `#teacher-drawer` (10-step pagination, reorder up/down) to serialize/deserialize cleanly in `Save JSON`, `Load JSON`, URL share links, and `npm run export:lessons`.
     - Author the reference 4-step storyboard on `f8-pn-diode` (`9. PN Junction & Diode`) and verify smooth playback.

  5. **Verification Gate:**
     - Add unit/integration tests in `tests/ui/` covering `applyLessonStep`, `morphSceneCells` charge neutrality, callout `protectRects` placement, and JSON round-trip serialization.
     - Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5E-1`:** Any manual camera pan/zoom by the student must immediately cancel an in-flight `animateToRect` transition so the storyboard never fights the user.
  * **[Handoff Note]:** SimulationSession exposes activeDockTab ('scope' | 'band'), scopeMode ('yt' | 'xy'), and snapshotGhostTrace() for LessonStep transitions.

  * **[Handoff Note]:** Put surgical cell morphing (morphSceneCells) in a dedicated src/sim/morph.ts module and put storyboard/callout/protectRects/keyframe UI logic in a dedicated src/ui/storyboard.ts module so src/ui/app.ts and src/sim/bonds.ts remain compact.


---

## Phase `5F`: Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration

* **Phase ID:** `5F`
* **Status:** DONE
* **Depends On (Upstream):** `5A`, `5B`, `5C`, `5D`, `5E`
* **Depended On By (Downstream):** `6.0`, `6A`, `6B`, `6C`, `6D`, `PHYS-0`, `7A`, `VER-5F`
* **Functional Description:**
  * Eliminates the ~10x voltmeter over-voltage anomaly where discrete carrier shot-noise and longitudinal field updates ratchet `-\int E \cdot dl` far above the PSU `sourceVoltage`, while strictly preserving the >5x inductive Faraday flyback spike in `f5-inductor` when the switch opens.
* **Architectural / Design Description:**
  * Uses zero-perturbation `samplePhi(b) - samplePhi(a)` voltmeter calibration in `evaluateProbe` (`src/ui/probes.ts`) and `reduceDiagnostics` (`src/webgpu/stages/thermostat.ts`, `PROBE_TYPE_VOLTMETER`) when the circuit switch is closed (`!switchOpen`), while retaining `voltageBetween` (`-\int E \cdot dl`) when `switchOpen` is true so open-switch Faraday inductive flyback (`-\partial_t B`) is captured in full with 100% CPU/WebGPU parity and zero perturbation to the core PIC solver (`src/sim/field.ts`, `src/sim/poisson.ts`, `src/webgpu/stages/fields.ts`).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 70 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Implement and verify **Phase 5F: Voltmeter Over-Voltage & Longitudinal Field Ratchet Calibration** before starting Phase 6.0 and Phase 6A.

  1. Write a reproducer and calibration test (`tests/sim/voltmeterCalibration.test.ts` and GPU parity checks in `tests/gpu/thermostat.test.ts`) measuring `evaluateProbe` (voltmeter) on `f1-wide-vs-narrow`, `f4-capacitor`, `f8-pn-diode`, and `f5-inductor`.
  2. Calibrate `evaluateProbe` (`src/ui/probes.ts`) and `reduceDiagnostics` (`src/webgpu/stages/thermostat.ts`, `PROBE_TYPE_VOLTMETER`) to evaluate `samplePhi(b) - samplePhi(a)` when `!switchOpen` and `voltageBetween` (`-\int E \cdot dl`) when `switchOpen` is true, leaving `src/sim/field.ts`, `src/sim/poisson.ts`, and `src/webgpu/stages/fields.ts` untouched.
  3. Run `npm run ladder:validate && npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `5F-1`:** Confirm voltmeter readings in `f1-wide-vs-narrow`, `f4-capacitor`, and `f8-pn-diode` remain bounded within `<= 1.15 * |V_source|` over 1,000 steps on both CPU and WebGPU, and `V_switch` in `f5-inductor` still spikes `>= 5 * |V_source|` when the switch opens.
  * **[Handoff Note]:** Elephant review (November 2026): Checkpoint 5F-1's 'V_switch >= 5 * |V_source|' was never met. The shipped tests assert >= 5x the closed-switch drop (voltmeterCalibration.test.ts) and > 1.15 V (inductor-spike.test.ts). Measured peak is 0.21-0.24x V_source with no flux collapse after opening. Remediation is scheduled as PHYS-0.


---

# PART II: Phase 6 First-Principles Curriculum (`L01` – `L15`)

## Phase `6.0`: GPU RC-Filter Feasibility Check (`L12` / `L13`)

* **Phase ID:** `6.0`
* **Status:** BLOCKED (PHYS-0B)
* **Depends On (Upstream):** `5A`–`5F`, `PARITY-1`, `GPU-ONLY-7`, `PHYS-0B`
* **Depended On By (Downstream):** `6D`, `7A`
* **Functional Description:**
  * **Scope (owner decision, 2026-11-10; shrunk by `GPU-ONLY-7`):** this phase is the GPU feasibility check for the two RC filter lessons that `6D` authors, and nothing else. The BJT, JFET, flip-flop and astable targets and the 2D wire-crossover question are in Phase `8.1`; the `L10` MOSFET check is Stage A of `6C`. The `feasibility/` harness and `tests/feasibility/` this phase was written against were deleted in `GPU-ONLY-6`.
  * **Question:** on `WebGPUEngine`, in the lesson regime (`CANONICAL_LESSON_WORLD`) and with the `PHYS-0B` dielectric, does a series resistive neck with a parallel-plate capacitor on a `112x64` grid behave as a first-order RC filter in both the low-pass and the high-pass arrangement?
  * **Deliverables:** two scene builders (`f10-rc-lowpass`, `f11-rc-highpass`), the check below, and `docs/CURRICULUM-GEOMETRIES.md` (new) with the verified cell coordinates, world settings and drive parameters that `6D` and `6C` read.
* **Architectural / Design Description:**
  * **Scenes:** an AC sine-wave PSU electrode drives a series resistive neck and a parallel-plate `Insulator` capacitor. Left-to-right topology: `ContactMinus` (input) on the left, `ContactPlus` on the right, no return loop. `checkStability` passes. The builders live in a test helper under `tests/long/helpers/`, not in `src/ui/experiments.ts`, so this phase shares no source file with `6B`; `6D` promotes them.
  * **Targets (3 seeds, each a relation between live runs):**
    * **Frequency response (oracle rank 2, first-order RC):** peak-to-peak $|V_{\text{out}} / V_{\text{in}}|$ differs by $\ge 3\times$ between `acFreq = 0.04` and `acFreq = 0.45`, falling with frequency in the low-pass scene and rising in the high-pass scene.
    * **Corner consistency (rank 2, diagnostic):** measure the time constant $\tau$ from the DC step response of each scene and report where $1/\tau$ lies against the two drive frequencies. If the corner is not between them, change $R$ or $C$ through geometry, never through a material or world constant.
    * **DC blocking (the `PHYS-0B` criterion):** at least 6,000 steps at the storyboard voltage with `|I_DC| < 0.005 A` through the series capacitor. Dielectric leakage is a feasibility failure to report, not something to tune around.
  * **Windows:** size every AC window from the drive period (at least 2 periods of the slow drive after warmup) and state the formula in the test. The code-fit pass settles whether `acFreq` is an angular frequency.
  * **Where:** the 3-seed check runs through the browser-safe collector (`tests/long/helpers/lessonContractsCollect.ts`), so that `npm run test:long:rtx` runs it on the RTX. A short single-seed non-crash smoke goes in `tests/gpu/`. Sizing inputs: `test:long:rtx` took 285 s for roughly 10^5 steps on `70x40` presets (`TOOLS-2` exit run), and `112x64` has 2.56 times the sites. No command may run longer than 20 minutes; split into a named subset instead of shortening a window.
  * **Decision gate:** if a target cannot be met by geometry alone, record the measurements with `npm run ladder note 6.0 "<text>"`, set the phase `BLOCKED` and stop for Elephant review.
  * **Records:** coordinates and parameters go into `docs/CURRICULUM-GEOMETRIES.md`. Measured ratios go into a ladder note as evidence; they are never a test constant or a reference file (ADR-0021 Decision 6).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 80 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase 6.0, including every `[Handoff Note]`) and implement **Phase 6.0: GPU RC-Filter Feasibility Check**. Measure on `WebGPUEngine` only.

  1. Build the two scenes in the lesson regime (`CANONICAL_LESSON_WORLD`, never `DEFAULT_WORLD`) with left-to-right topology. `checkStability` must pass.
  2. Measure the Targets on 3 seeds and record the table with `npm run ladder note 6.0 "<table>"`. Follow the Decision gate; never tune a material or world constant.
  3. Add the 3-seed check through the collector and the single-seed smoke, with windows sized from the drive period.
  4. Write `docs/CURRICULUM-GEOMETRIES.md` (coordinates, world settings, drive parameters; no measured outputs) and list it in `docs/llms.txt`.
  5. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh`, then `timeout 20m npm run test:long:rtx`, then `npm run ladder done 6.0`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6.0-1`:** Before `6D` starts, the elephant reviews `docs/CURRICULUM-GEOMETRIES.md` and the measured table, and confirms that at least one period of the slow drive fits the oscilloscope window.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: shrunk to the GPU RC-filter feasibility check for L12/L13 and retitled. BJT, JFET, flip-flop, astable and the crossover question are in 8.1; the MOSFET check is Stage A of 6C. Upstream gains PHYS-0B (its capacitor needs the fixed dielectric); downstream is now 6D and 7A, so 6C and PHYS-1 no longer depend on it. Targets restated as rank-2 first-order RC relations plus the PHYS-0B DC-blocking criterion, run through the collector under timeout 20m npm run test:long:rtx. Folded 3 notes into the spec. Left for code-fit: whether acFreq is angular, the per-step cost on 112x64, and where the scene builders live. Needs its own code-fit pass and Goldfish review before handoff.


---

## Phase `6A`: Curriculum Block A — Foundations of Electrodynamics (`Lessons L01 – L05`)

* **Phase ID:** `6A`
* **Status:** DONE
* **Depends On (Upstream):** `5A`–`5F`
* **Depended On By (Downstream):** `6B`, `6C`, `6D`, `PHYS-0`, `PHYS-0B`, `PARITY-1`, `UI-1`, `UX-2`, `HOTFIX-1`, `DOCS-1`
* **Functional Description:**
  * **Lesson `L01`: Conductors, Insulators, Semiconductors & Semimetals (`f1-materials-first-principles`, Grid `70x40`)**
    * *Core Phenomenon:* How covalent bond slots (`bondSlots`) and binding energy ($E_b = E_C - E_V$) alone determine whether matter is a conductor, insulator, semiconductor, or semimetal.
    * *Step 1 (`1. Inside a Conductor (Metal)`):* `cameraRect: {x0: 20, y0: 20, x1: 50, y1: 33}` (`~2.4x` zoom), `spotlightRect: {x0: 22, y0: 24, x1: 47, y1: 29}`. Bar filled with `Metal` (`bondSlots = 0, E_b = 0.0 eV`), `V = 0.0 V`, `T = 0.15 eV`. Layers: `freeElectrons: true, bondingElectrons: true, vacancies: false, nucleiVibration: true`. Dock: `band`. Callout points to unbound cyan electrons ($\bullet$) roaming freely in a gapless conduction band.
    * *Step 2 (`2. Inside an Insulator (Wide Bandgap)`):* Morphs bar to `Insulator` (`bondSlots = 1, E_b = 4.50 eV`), sets `V = +6.0 V`, `T = 0.25 eV`. Dock: `band`. Callout highlights paired `Bond e-` locked in stiff covalent springs and the `4.50 eV` chasm between $E_V$ and $E_C$ (`I = 0.00 A`).
    * *Step 3 (`3. Semiconductor vs. Semimetal (Closing the Gap)`):* Morphs bar to `Silicon` with `E_b = 0.04 eV` (semimetal regime) at cryogenic `T = 0.05 eV`, `V = +4.0 V`. Layers: `freeElectrons: true, vacancies: true, bondingElectrons: true`. Dock: `band`. Callout shows $E_C$ and $E_V$ nearly touching ($E_b \to 0$): unlike a true metal (only free electrons, zero bond slots) or a cold semiconductor (frozen out at `T = 0.05 eV`), a **semimetal** has coexisting intrinsic pockets of both mobile `Free e-` ($\bullet$) and mobile `Holes` ($\bigcirc$) even near absolute zero.
    * *Step 4 (`4. Interactive Bandgap Explorer`):* Full view (`1.0x`), `E_b = 1.10 eV` (Silicon), `V = +6.0 V`, `T = 0.25 eV`, opens `Material` drawer tab (`showPrediction: true`). Invites the student to drag `Binding Energy E_b` live between `0.00 eV` (semimetal), `1.10 eV` (semiconductor), and `4.00 eV` (insulator).
  * **Lesson `L02`: What Are Voltage and Current? — Field Before Flow (`f2-field-before-flow`, Grid `70x40`)**
    * *Core Phenomenon:* Battery voltage establishes a spatial gradient of **surface charges** (`Surface +/-`) along wire boundaries at the speed of light ($c$), creating the interior electric field ($\mathbf{E} = -\nabla\phi$) that steers slow-drifting electrons (`Current J`).
    * *Step 1 (`1. Thermal Motion vs. Net Current (0 V)`):* `2.2x` zoom on top wire bend, `V = 0.0 V`, `T = 0.25 eV`. Layers: `freeElectrons: true, currentDensity: true, nucleiVibration: true`. Dock: `scope` (`yt`). Shows fast random thermal velocity ($v_{\text{th}}$) with net `I = 0.00 A`.
    * *Step 2 (`2. Surface Charges Steer the Interior Field`):* `1.0x` full loop, `V = +8.0 V`. Layers: `surfaceCharge: true, electricField: true, voltageMap: true, freeElectrons: false`. Dock: `band`. Highlights the red (`+`) and blue (`-`) surface-charge gradient steering $\mathbf{E}$ around wire bends.
    * *Step 3 (`3. Slow Electron Drift Inside a Fast Field`):* `1.4x` zoom, `V = +8.0 V`. Layers: `freeElectrons: true, currentDensity: true, electricField: true, energyFlow: true`. Dock: `scope` (`yt`). Contrasts Poynting energy flow at speed $c$ with slow collective electron drift $v_d$.
    * *Step 4 (`4. Scaling Voltage & Reversing Polarity`):* `1.0x`, steps `V` to `+14.0 V` with `Ghost Trace` active (`showPrediction: true`).
  * **Lesson `L03`: Resistance, Constrictions & Joule Heating (`f1-wide-vs-narrow`, Grid `70x40`)**
    * *Core Phenomenon:* Current continuity ($I_{\text{wide}} = I_{\text{narrow}}$) forces higher drift velocity and a steeper electric field inside a narrow constriction ($R \propto L/A$), concentrating voltage drop and lattice Joule heating ($\mathbf{J}\cdot\mathbf{E}$).
    * *Step 1 (`1. Current Continuity: Wide vs. Narrow`):* `1.4x` spanning wide and narrow wire segments, `V = +8.0 V`, dual ammeters `I_wide` and `I_narrow`, `freeElectrons: true, currentDensity: true`.
    * *Step 2 (`2. Concentration of Voltage Drop & Electric Field`):* `1.4x`, Voltmeter spanning constriction, `voltageMap: true, electricField: true, surfaceCharge: true`, Dock: `band`.
    * *Step 3 (`3. Microscopic Collisions & Joule Heating`):* `2.6x` zoom on narrow neck, Thermometer probe inside neck, `freeElectrons: true, nucleiVibration: true`.
    * *Step 4 (`4. Ohm's Law & Metallic Temperature Coefficient`):* `1.0x`, Dock: `scope` in **`X-Y (I-V)` mode** (`showPrediction: true`).
  * **Lesson `L04`: Capacitance, Dielectrics & Displacement Current (`f4-capacitor`, Grid `70x40`)**
    * *Core Phenomenon:* Opposing conductor plates separated by an `Insulator` dielectric store energy in $\mathbf{E}$ ($Q = CV$) and conduct AC via displacement current ($\epsilon_0 \partial_t \mathbf{E}$).
    * *Step 1 (`1. Transient Charging Surge (RC Exponential)`):* `1.3x` on capacitor loop, `V = +10.0 V`, switch closes, `V_cap` and `I_lead` probes, `freeElectrons: true, surfaceCharge: true, electricField: true`, Dock: `scope` (`yt`).
    * *Step 2 (`2. Electrostatic Energy Stored in the Gap`):* `2.5x` zoom on plates and dielectric gap, `electricField: true, voltageMap: true (rho mode), bondingElectrons: true`, Dock: `band`.
    * *Step 3 (`3. Discharging & Polarity Reversal`):* `1.3x`, flips voltage to `-10.0 V` with scope `Ghost Trace` and `Peak/Min` badge active.
    * *Step 4 (`4. AC Displacement Current Across an Insulator`):* `1.3x`, switches PSU electrode to `AC Sine Wave` (`acAmp = 8.0 V, acFreq = 0.25`), `currentDensity: true` (`showPrediction: true`).
  * **Lesson `L05`: Inductance, Magnetic Inertia & Flyback Kick (`f5-inductor`, Grid `70x40`)**
    * *Core Phenomenon:* Current circulating around a hollow vacuum-core coil builds magnetic flux $B_z$ ($\odot/\otimes$), and interrupting that current forces $-\partial_t B_z$ to induce a rotational Faraday EMF ($\nabla \times \mathbf{E} = -\partial_t \mathbf{B}$) that fires a $>5\times$ flyback voltage spike across the open switch.
    * *Step 1 (`1. Ramping Current & Building Magnetic Flux (B_z)`):* `1.2x` on coil (`V = +6.0 V`, `Switch: CLOSED`), `magneticField: true, currentDensity: true, freeElectrons: true`, Dock: `scope` (`yt`).
    * *Step 2 (`2. Steady-State Magnetic Energy Storage`):* `2.0x` zoom on coil core after warmup (`I_coil ~ 1.2 A`, `coreBz > 0.012`), `magneticField: true, energyFlow: true`.
    * *Step 3 (`3. Opening the Switch: Faraday Flyback Spike`):* `1.5x` framing coil core and switch gap (`Switch: OPEN`), Voltmeter across switch, `electricField: true, magneticField: true, voltageMap: true`, Dock: `scope` (`yt` with `Peak/Min` badge).
    * *Step 4 (`4. Prediction: Inductive Kick & Snubbing`):* `1.0x` (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L01` (`f1-materials-first-principles`), `L02` (`f2-field-before-flow`), `L03` (`f1-wide-vs-narrow`), `L04` (`f4-capacitor`), and `L05` (`f5-inductor`) on standardized `70x40` grids in `src/ui/experiments.ts` (while preserving `f3-energy-through-field`, `f6-metal-temperature`, and `sandbox-editor`) and exports `lessons/*.json` + `lessons/index.json`.
  * Quantitative targets verified in `tests/ui/lessons.test.ts`:
    * `L01`: $|I(\text{Metal}, E_b=0)| > 0.25\text{ A}$ vs. $|I(\text{Insulator}, E_b=4.5)| < 0.02\text{ A}$.
    * `L02`: zero-bias $|I(0\text{ V})| < 0.03\text{ A}$ and forward $|I(8\text{ V})| > 0.30\text{ A}$.
    * `L03`: current continuity $|I_{\text{wide}} - I_{\text{narrow}}| / |I_{\text{wide}}| < 0.20$ and neck temperature rise $\Delta T_{\text{neck}} > 0.05\text{ eV}$.
    * `L04`: DC steady-state block $|I_{\text{DC}}(t \gg RC)| < 0.05\text{ A}$ vs. AC displacement current $|I_{\text{AC,rms}}| > 0.15\text{ A}$.
    * `L05`: open-switch inductive flyback spike $|V_{\text{peak}}| \ge 5 \cdot |V_{\text{source}}|$ ($\ge 30\text{ V}$ for $6\text{ V}$ source).
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/IMPLEMENTATION-LADDER.md` (Phase 6A) and implement **Phase 6A: First-Principles Electrodynamics Storyboard Curriculum (`L01` Conductors/Insulators/Semimetals, `L02` Voltage & Current, `L03` Resistance & Heating, `L04` Capacitance, `L05` Inductance & Flyback)** in `src/ui/experiments.ts` and `lessons/*.json`.

  1. Author the complete 4-step `LessonStep[]` storyboards for `L01` through `L05` with exact `cameraRect`, `spotlightRect`, `protectRects`, `layers`, `activeDockTab`, `scopeMode`, `materialOverrides` / `electrodeOverrides`, `callouts` (with `targetCell` pins), and Step 4 prediction challenges.
  2. Run `npm run export:lessons` and add automated storyboard tests in `tests/ui/lessons.test.ts` verifying each lesson's 4 steps.
  3. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6A-1`:** Ensure `tests/ui/lessons.test.ts` and `tests/ui/tooltips.test.ts` are updated cleanly when adding new curriculum preset IDs to `#experiment-select` and `lessons/index.json`.
  * **[Handoff Note]:** Layers surfaceCharge (bit 8) and currentDensity (bit 9) are available in LayerVisibility and packLayerFlags for L02 and L04 storyboards.

  * **[Handoff Note]:** Use LessonStep[], morphSceneCells (src/sim/morph.ts), and applyLessonStep (src/ui/storyboard.ts) following the f8-pn-diode reference storyboard.

  * **[Handoff Note]:** Enforce Left-to-Right Linear Rail Topology (ContactMinus on left, ContactPlus on right, electrons moving left-to-right for V > 0, no bottom return loop) for L01, L02, L03, and L04 (only L05 inductor keeps a 2D hollow coil loop for Bz flux), and update any affected geometry assertions in tests/ui/experiments.test.ts.

  * **[Handoff Note]:** Elephant review (November 2026, corrected): the 6A spec puts L04 Steps 1 and 3 at +/-10 V, but the shipped storyboard uses +/-4 V DC and an 8 V AC Step 4. At 10 V the dielectric leaks about 2 A after about 2,500 steps (3 seeds); at 4 V it passes the DC test by a hair (0.0455 A against 0.05 A). Remediation is scheduled as PHYS-0B.

  * **[Handoff Note]:** Elephant review (November 2026): the L05 target |V_peak| >= 5 * |V_source| is unmet (measured 1.42 V at 6 V, 1.70 V at 8 V). tests/ui/lessons.test.ts checks 5x the closed-switch drop instead. Remediation is scheduled as PHYS-0, which also corrects the L05 callouts.


---

## Phase `HOTFIX-1`: Restore Green Main — PSU Test Sign & Cross-Lesson Material Reset

* **Phase ID:** `HOTFIX-1`
* **Status:** DONE
* **Depends On (Upstream):** `6A`
* **Depended On By (Downstream):** `PARITY-1`, `UI-1`, `UX-2`, `CI-1`, `6B`, `7A`, `VER-5F`, `DOCS-1`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** `main` has been red since `6A` (commit `5b5f552`), and every later phase's verification gate (`npm test`) would fail before its own work starts. There is also a user-visible bug that leaks material settings between lessons. Both fixes are small and were originally Step 0 of `6B`; they are pulled forward here so every other phase starts from a green, correct baseline.
  * **Fix 1 — PSU test sign:** `tests/sim/psu.test.ts`, "sustains non-stalling DC current and attracts free electrons into ContactPlus over 900 steps", fails every run (`avgEx = -0.01515`). 6A moved `ContactPlus` to the right end of `f1-wide-vs-narrow`, so the wire now lies to the LEFT of the pad and the field pointing out of `ContactPlus` into the wire is −x. The measured sign is physically correct; the assertion is wrong.
  * **Fix 2 — cross-lesson material leak:** `SimulationSession.loadPreset` and `reset` never reset the global `MATERIALS` table, and `SimulationSession.applyLessonStep` only ever adds overrides on top of whatever the table already holds. A storyboard step's `materialOverrides` (L01 = preset `'f1-materials-first-principles'`, Step 3 sets Silicon `bindingEnergy = 0.04`) or a Material-drawer edit therefore persists into the next lesson and into earlier steps of the same lesson, and the GPU uploads the leaked table too.
* **Architectural / Design Description:**
  * Fix 1: in `tests/sim/psu.test.ts`, change the assertion to `expect(avgEx).toBeLessThan(0)` and restore the explanatory comment with the new geometry (in `f1-wide-vs-narrow`, ContactPlus at `[58, 66) x [23, 29)`, wire to its left, sampling at `x = 57.5`, so `E_x = -dphi/dx < 0` pushes electrons rightwards into the pad). Change nothing else in the test.
  * Fix 2a — session entry points: in `src/ui/sessionController.ts`, call `resetMaterialsToDefault()` (from `src/sim/materials.ts`) at the start of the `SimulationSession` constructor, `loadPreset` and `reset`, in every case before `buildEngine()`. `buildBondTopology` copies `MATERIALS[m].bindingEnergy` into `engine.bonds.spotFreeingEnergy` when the `Engine` is built, and `WebGPUEngine` uploads that array, so a reset placed after `buildEngine()` leaves the leak in both engines. `fromSerializedState` goes through the constructor and needs no separate call.
  * Fix 2b — absolute step semantics: a storyboard step's material table is `DEFAULT_MATERIALS` plus that step's own `materialOverrides`, never the previous step's table. In `SimulationSession.applyLessonStep`, replace section 3 ("Material overrides") with a material sync that runs **before** section 2 ("Surgical cell morphing"), so `morphSceneCells` builds new spots from the step's table. For every `MaterialCode`, compute the target `{ ...DEFAULT_MATERIALS[c], ...step.materialOverrides?.[c] }` and, where any `MaterialPatch` field differs from `MATERIALS[c]`, call `this.updateMaterialParameters(c, <the differing fields>)` so the existing spot-sync path updates `engine.bonds`. Then call `options?.gpuEngine?.updateMaterialTable()` unconditionally, including for steps without `materialOverrides`. Consequence, intended: stepping to any step discards Material-drawer edits made on the previous step.
  * Do not edit `src/ui/experiments.ts`: with absolute step semantics the existing `L01` steps (Step 1 none, Step 2 Insulator, Steps 3–4 Silicon) are already correct. If you edit it anyway, run `npm run export:lessons`.
  * Regression tests in `tests/ui/lessons.test.ts` (wrap each in `try { resetMaterialsToDefault(); … } finally { resetMaterialsToDefault(); }` like the existing L01 target test). Storyboard indices are 0-based: Step 1 is `applyLessonStep(0)`, Step 3 is `applyLessonStep(2)`.
    1. `new SimulationSession('f1-materials-first-principles')`, `applyLessonStep(2)`, assert `MATERIALS[MaterialCode.Silicon].bindingEnergy === 0.04`; then `loadPreset('f7-silicon-temperature')` and assert (a) `MATERIALS[c]` deep-equals `DEFAULT_MATERIALS[c]` for every `MaterialCode`, and (b) `session.engine.bonds.spotFreeingEnergy` equals that of a reference `new Engine(preset.buildScene(), session.world)` built after a fresh `resetMaterialsToDefault()`. Check (b) catches a reset placed after `buildEngine()`.
    2. `new SimulationSession('f1-materials-first-principles')` with a mock `gpuEngine` that counts `updateMaterialTable` calls and stubs `syncMorphedState`, `setSurroundingsTemperature`, `setSwitchOpen`, `updateProbes` and `step`. Apply index 2, then index 0: assert `MATERIALS[c]` deep-equals `DEFAULT_MATERIALS[c]` for every code and that applying index 0 called `updateMaterialTable` at least once. Then apply index 1 and assert Insulator `bindingEnergy === 4.5` and Silicon `bindingEnergy === DEFAULT_MATERIALS[MaterialCode.Silicon].bindingEnergy`.
  * Update the `@invariants` header of `sessionController.ts`: one new invariant for the reset in constructor / `loadPreset` / `reset`, and one for the absolute step material table (defaults plus the step's overrides, synced before morphing, GPU table re-uploaded on every step). Each invariant is ONE unwrapped line starting with `- WHEN … THE sessionController module SHALL …`; `npm run headers:audit` must report 0 errors.
  * **Out of scope:** any other test or physics change. No current `L01` step makes a structural material change (`valenceElectrons`, `bondSlots`), so the CPU-only `buildEngine()` path inside `updateMaterialParameters` is not exercised here; leave it as is.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 30 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read `docs/IMPLEMENTATION-LADDER.md` (the Worker Contract and Phase HOTFIX-1) and implement **Phase HOTFIX-1: Restore Green Main**.

  0. Follow the Worker Contract at the top of `docs/IMPLEMENTATION-LADDER.md`. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test, swap a metric, tune a constant to pass, or skip a test; if the gate cannot be met, record what failed with `npm run ladder note HOTFIX-1 "<text>"`, run `npm run ladder status-set HOTFIX-1 BLOCKED` and stop.
  1. Fix 1: correct the sign in `tests/sim/psu.test.ts` exactly as specified, restoring the explanatory comment. Change nothing else.
  2. Fix 2a: call `resetMaterialsToDefault()` at the start of the `SimulationSession` constructor, `loadPreset` and `reset`, before `buildEngine()`.
  3. Fix 2b: in `SimulationSession.applyLessonStep`, sync the material table to `DEFAULT_MATERIALS` plus the step's `materialOverrides` before cell morphing, through `updateMaterialParameters`, and call `gpuEngine.updateMaterialTable()` on every step. Do not edit `src/ui/experiments.ts`.
  4. Add the two regression tests to `tests/ui/lessons.test.ts` exactly as specified.
  5. Add the two single-line EARS invariants to the `sessionController.ts` header and run `npm run headers:audit` (0 errors).
  6. Run `npm run typecheck && npm test && npm run build`. `npm test` must be fully green. Then run `npm run ladder done HOTFIX-1`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `HOTFIX-1-1`:** After this phase `main` must be green; `CI-1` will enforce that on every push.
  * **[Handoff Note]:** Goldfish review 2026-11-02 resolved (spec above already edited to match). FIX: G1-1/G2-2/G3-1 absolute step material semantics in applyLessonStep (defaults + own overrides, synced before morphing, GPU table every step); G1-2 preset id f1-materials-first-principles and src/ui/experiments.ts named, no edit needed; G1-3 step 0 drops the PARITY-1 measurement requirement (no physics change); G2-1 expected Silicon E_b is DEFAULT_MATERIALS value (0.8), not 1.10; G2-3 reset also in constructor; G3-2 single-line EARS reminder; G4-1 test compares engine.bonds.spotFreeingEnergy to a clean reference Engine; G4-2 numeric assertions and mock updateMaterialTable count. REJECT: G1-3 part 'inline the Worker Contract' (the worker reads the ladder by design). DEFER: G4-3 lesson JSON steps parity to PARITY-1.
  * **[Handoff Note]:** Completed HOTFIX-1: (1) tests/sim/psu.test.ts:258-264 updated avgEx assertion to toBeLessThan(0) with ContactPlus [58,66)x[23,29) explanatory comment; (2) src/ui/sessionController.ts calls resetMaterialsToDefault() before buildEngine() in constructor, loadPreset, and reset, and applyLessonStep syncs MATERIALS[0..8] to DEFAULT_MATERIALS + step.materialOverrides before morphSceneCells and calls gpuEngine.updateMaterialTable() on every step; (3) added 2 regression tests in tests/ui/lessons.test.ts and 2 EARS invariants in src/ui/sessionController.ts (headers:audit 0 errors, 68/68 test files green).


---

## Phase `PARITY-1`: Test/App Measurement Parity — Storyboard Replay Harness, GPU Warmup Sync, HUD Readout Fixes & Lesson-Regime Feasibility

* **Phase ID:** `PARITY-1`
* **Status:** DONE
* **Depends On (Upstream):** `6A`, `HOTFIX-1`, `FIX-5F`
* **Depended On By (Downstream):** `6.0`, `6B`, `PHYS-0`, `PHYS-0B`, `7A`, `PHYS-0C`, `UX-1`, `6A-R`, `UX-0`, `HOTFIX-3`, `PERF-1`, `GPU-ONLY-1`
* **Functional Description:**
  * **Problem (owner report and Elephant review, November 2026):** the numbers agents get in tests regularly differ from what the owner sees in the app. Agents test the CPU `Engine` built directly from a preset at a hand-picked voltage. The app runs `SimulationController` on the WebGPU engine, applies storyboard steps, and shows smoothed HUD values. Every phase's verification gate measures the first path, so a "passing" phase can still look wrong in the browser.
  * **Evidence (headless Dawn, seed 1, same preset / voltage / temperature / window on both paths; GPU through `new SimulationController({ presetId, device })` and `stepFrame()`, which follows the browser's frame loop but is not the same code; see F10):**

    | Preset, condition | Channel | CPU test path | GPU app path (raw mean) | Shown in HUD |
    | :--- | :--- | ---: | ---: | ---: |
    | `f7-silicon-temperature`, 6 V, T = 0.25 | `I_silicon` | 0.041 | 0.109 (2.6×) | 0.088 |
    | `f7-silicon-temperature`, 6 V, T = 0.65 | `I_silicon` / `T_silicon` | 2.25 / 0.665 | 1.99 / 0.829 (lattice 25% hotter) | 2.03 / 0.851 |
    | → L06 "NTC ratio" | I(0.65) / I(0.25) | 54 | 18 | — |
    | `f5-inductor`, 8 V | `V_switch` / `I_coil` | 0.42 / 1.29 | 0.75 / 1.19 | 0.58 / 0.85 |
    | `f4-capacitor`, 4 V, steps 500–900 | `I_in` | −0.18 | −0.45 | −0.32 |
    | `f2-field-before-flow`, 8 V | `I` at x = 35 | −2.70 | −2.48 | −1.92 |
    | `f1-wide-vs-narrow`, 8 V | `I_narrow` | −2.95 | −2.80 | −2.18 |
    | `f8-pn-diode`, ±6 V | rectification ratio | 7.2 | 7.9 | — |

  * **Findings:**
    * **F1 — CPU and GPU physics diverge** well beyond what a single seed explains for heating and semiconductor generation (the `f7` lattice runs 25% hotter on the GPU). The known structural splits are `jAlpha` 0.15 vs 0.05 and `localRho` 0.35 vs 0.45 (both `PHYS-1`). This phase re-measures with 3 seeds and does not attribute causes; `PHYS-1` does that.
    * **F2 — The HUD shows a different estimator than the tests compute.** `ProbeManager` (`src/ui/probes.ts`) shows `EMA(α = 0.15)` of a 128-sample window average, with an ammeter dead-band (`|EMA| < 0.005 → 0`).
      * On the GPU path a sample is pushed once per frame (`stepsPerFrame = 4`), so the window spans 512 steps there.
      * On the headless CPU path the window does not apply at all. `SimulationController` pushes into its own `probeRings`, while `ProbeManager.refresh` reads `probeManager.rings`, which stays empty, so it shows an EMA of the instantaneous value. The browser shares the two (`const probeRings = probeManager.rings` in `src/ui/app.ts`).
      * `refresh()` advances the EMA again on every UI refresh, so the shown value depends on how often the UI refreshes.
      * When no readback is ready, `pollDiagnostics()` returns cached diagnostics, so stale values are pushed again as new samples.
      * Net effect: shown values lag the raw means by 20–30% in the table.
    * **F3 — Lesson tests never replay the storyboard.** The app applies `sourceVoltage`, `temperature`, `materialOverrides`, `cellPatches`, `electrodeOverrides` and `warmupSteps` per step; tests skip all of that. Example: `L04` Step 4 (AC, 8 V) has a DC mean `I_in` of −1.68 A on the CPU over steps 4,000–6,000 (dielectric leakage under AC; see `PHYS-0B`), and no test covers it.
    * **F4 — GPU warmup runs with stale parameters.** `SimulationSession.applyLessonStep` runs `gpuEngine.step(warmupSteps)` in one call, but both of its callers (`SimulationController.applyLessonStep` and `browserApp.applyLessonStepFn` in `src/ui/app.ts`) only sync source and electrode state afterwards.
      * `setSourceVoltage` is CPU-only, while temperature and switch state are pushed to the GPU immediately, which is inconsistent.
      * The CPU clock is not advanced for GPU warmup steps, so the PSU ramp and AC phase are off.
      * One `step(warmupSteps)` call also skips the per-frame electrode refresh, so the PSU ramp does not advance during warmup.
      * Measured on `L08` Step 1 (V = 0, `warmupSteps: 120`, preset scene voltage 6 V): right after the step is applied the GPU shows `I_diode` = +0.29 A and `V_diode` = −0.78 at seed 1. Over the next 200 steps, seeds 1, 2 and 3 average `V_diode` = −0.74, −0.95 and −0.62 at "0 V". The prototype in the Stage B fix gives +0.09, −0.04 and +0.25, and advances the CPU clock by 120 steps instead of 0.
      * This affects `f8` Step 1, `f5` Step 2 (`warmupSteps: 220`) and every `6B` step that uses `warmupSteps`.
    * **F5 — The HUD cell telemetry reads the wrong place, and stale data.** `SimulationSession.getCellTelemetry` (`src/ui/sessionController.ts`) reads `grid.phi[cj * grid.nx + ci]`. `phi` is an `(nx + 1) × (ny + 1)` node array at `dx = 0.5` (`nx = 2 × width`), so this uses the wrong stride and treats site indices as node indices: hovering cell `(i, j)` shows φ from near world `(i/2, j/2)`. Use `grid.samplePhi(ci + 0.5, cj + 0.5)`. In GPU mode it also reads the CPU grid, which is frozen at the last rebuild: on `f1` the frozen CPU `V_wire` reads 0.79 V while the live value is 6.35 V. So the hover φ and |E| are stale for the whole session. A search of `src/ui/` found this is the only UI read of `grid` field values in GPU mode; the other `cpuEngine.grid` uses evaluate or push the electrode drive, and `refreshProbeValues` falls back to the CPU only when no diagnostics exist. Recheck that list when you edit these files.
    * **F6 — The feasibility suite measures a different physics regime.** `feasibility/cases/*` build their own scenes on `DEFAULT_WORLD`: `c = 10`; `coreRadius = 0.3`, which turns `dampedWall`, `dirichletRelaxation`, `ribbonTransfer` and `junctionBarriers` all off through `resolveWorldSettings`; `T = 0.5`; `pumpRate = 1`; `fermiPressure = 0`. On top of that, `feasibility/types.ts` `resolveWorldSettings` rewrites `dt = 0.35·dx/c` whenever `c` is overridden. Lessons run `CANONICAL_LESSON_WORLD` (`c = 5`, `coreRadius = 0.5` so all regime flags are on, `dt = 0.025`). Feasibility numbers therefore do not describe the app, yet `6.0` and the `PHYS-*` regression net rely on them.
    * **F7 — No test enforces parity or feasibility.** `tests/gpu/parity.test.ts` only checks `typeof result.passed === 'boolean'` and that values are finite. `tests/feasibility/*` check result shapes and never assert `passed === true`. The Dual-Engine Parity invariant (`AGENTS.md` §3) is untested.
    * **F8 — Skipped first-principles PN tests.** `tests/sim/pn-junction.test.ts:304` (equilibrium depletion) and `:339` (±4 V rectification) have been `it.skip` since `469d081` (2026-10-24). `L08` relies on the tuned `f8` geometry (sparse dopants, `junctionBarriers`, `fieldBoundary: 'absorbing'`) instead.
    * **F9 — The World Settings `relaxCoupling` control does nothing:** the CPU ignores it (`void relaxCoupling` in `relaxDirichletPhi`, `src/sim/poisson.ts`) and the GPU uses a hard-coded 0.05 (`couplePhiToE` in `src/webgpu/stages/fields.ts`). It is a visible control with no effect (wiring it up is `PHYS-1`; hide it until then).
    * **F10 — The browser does not run `SimulationController`.** `initApp` in `src/ui/app.ts` has its own `frame()`, `syncGpuParams` and `applyLessonStepFn`. Both paths share only `SimulationSession` and `ProbeManager`, so a fix made only in the controller passes every headless test and leaves the app unchanged.
    * **F11 — Every lesson step with `cellPatches` resets the GPU particles.** `SimulationSession.applyLessonStep` runs `syncMorphedState` for `cellPatches`, and in GPU mode that uploads the frozen CPU particles over the live GPU ones, while `E` and `phi` stay. Measured on all 4 steps of `f1-materials-first-principles`: mean `|x_gpu - x_cpu|` falls from 0.83–10.7 to about 5.8e-7. This phase does not fix it, because the fix must read GPU state back first, which makes the path async. `HOTFIX-3` owns it. List those 4 steps in `KNOWN_GAPS` with cause `HOTFIX-3` when they fail the rule.
* **Architectural / Design Description:**
  * **Stage A — One harness for both paths:**
    * Add `--engine cpu|gpu`, `--step <n>` and `--dwell <steps>` (default 200) to `scripts/measure.ts`.
      * Without `--engine`, the measurement does not change: `runMeasurement` stays synchronous and keeps the direct `Engine` path, so `tests/scripts/measure.test.ts` stays as it is. Its report header must say `direct Engine (not the app path)`. `--step` and `--dwell` without `--engine` are parse errors.
      * With `--engine`, add `export async function runAppMeasurement(options, ctx?: { device?: GPUDevice })`. Both engines go through `SimulationController`. For each seed: `new SimulationSession(preset)`; apply `--material`, `--paint` and `--world` to it; set `session.scene.seed`; `new SimulationController({ session })`; await `rebuildEngines(device or null)`; set `session.running = true`. A seed set any later does not reach the engines. In a `finally`, destroy `gpuEngine` and call `resetMaterialsToDefault()`.
      * `SimulationSession.buildEngine` builds at `max(requested, lesson T)` and then lowers the temperature without a stability check, which would break the `@anti-scope` of `measure.ts`. So for an explicit `--T`, first build a throwaway `new Engine(session.scene, { ...session.world, surroundingsTemperature: T })`; a `StabilityError` from it is reported per combination, as today. A temperature that comes from a lesson step is not checked, because the app does not check it either (`6A-R` owns that guard).
      * Steps run in whole frames at the default `session.stepsPerFrame = 4`, as in the browser. `--dwell`, `--warm`, `--window` and `--post` round up to the next frame, the report prints the rounded counts, and one frame is one sample on both engines. The raw mean is the per-frame mean of `evaluateProbe(probe, cpuEngine, diag, i)`, with `diag` null on the CPU.
      * Add `async stepFrameSettled(): Promise<DecodedDiagnostics | null>` to `SimulationController`, sharing a private `advanceGpuFrame()` with `stepFrame()`. On the GPU it awaits `flushDiagnostics()` where `stepFrame()` calls `pollDiagnostics()`, samples the returned diagnostics and returns them; on the CPU it runs `stepFrame()` and returns null. The harness and the tests always use it. Never call `stepFrame()` and then flush: `stepFrame()` samples the previous cached readback (zeros on frame 1), and the flush then polls a second slot for the same step. The browser keeps `pollDiagnostics()`.
      * Channels: the default probes, plus `--voltmeter` and `--ammeter`, which are pushed onto `session.probes` after the last `applyLessonStep`, followed by `controller.syncGpuProbes()`, because a step can replace `session.probes` and `WebGPUEngine` reduces only registered probes (`MAX_PROBES` is 16). `--probes` filters the report, not the session. `--counter`, `--region` and `--bz` read CPU state that is frozen in GPU mode, so `--engine gpu` rejects them in `parseMeasureArgs` with a message saying so; `--engine cpu` keeps them. With `--open-switch`, call `controller.setSwitchOpen(true)` and run `--post` in frames, so peaks and `--trace` have frame resolution on both engines. There, `k` and `peakStep` count simulation steps (`frame * stepsPerFrame`), and a `--trace` step rounds up to the next frame.
    * `--step <n>` applies steps `0..n` in order through `SimulationController.applyLessonStep`, as a learner does. Each step's own `warmupSteps` run inside that call. `--dwell` steps run after each earlier step, then `--warm` and `--window` after step `n`, so `--warm` adds to the step's `warmupSteps`. Without `--step`, the run uses the preset as it loads; six shipped presets have no steps, and `--step` on one of them is an error. Check `n` against `session.steps.length` before `rebuildEngines`: `applyLessonStep` clamps an out-of-range index and `getEffectiveSteps()` invents one step for a stepless preset, so neither fails by itself, and a check after the build would destroy an engine with a readback in flight. If `session.sceneDirtyForRebuild` is set after a step, await `rebuildEngines` before stepping. No shipped step sets it today.
      * `--V` and `--T` are `null` unless passed, and then the step or preset keeps its own values. When passed, they apply after step `n` and before `--warm`, through `controller.setSource(V)` and `session.world.surroundingsTemperature = T` plus `controller.syncGpuParams()`. Without `--step` they apply the same way, right after the engines are built.
      * `--material` with `--step` is a parse error, because `applyLessonStep` resets the material table to the step's own values.
    * `--engine gpu` runs headless Dawn. Import `webgpu` dynamically so `--engine cpu` keeps working where Dawn is absent, pin the `GPU` object, and destroy the device before unpinning (ADR-0012). Update the `measure.ts` header, whose import rule forbids `sessionController.ts` today.
      * Only the CLI entry point takes the lock. `flock` is not re-entrant across opens, so a `runAppMeasurement` that locked would wait on `scripts/test-gpu.sh` until it timed out. When `ELECTRON_CANVAS_GPU_LOCK_HELD` is unset, `main()` re-executes itself with that variable set, through `spawnSync('flock', ['--timeout', GPU_LOCK_TIMEOUT or 600, '--conflict-exit-code', '75', '/tmp/electron-canvas-gpu.lock', process.execPath, ...process.execArgv, script, ...argv], { stdio: 'inherit' })`, and exits with its status. Prototyped: the child holds the lock. If `flock` is missing it runs unlocked, as `scripts/test-gpu.sh` does.
      * `runAppMeasurement` never locks and never creates a device when `ctx.device` is passed. Tests pass `await getTestDevice()` from `tests/gpu/helpers/device.ts`, so one pinned Dawn instance serves the whole run.
    * Report the raw window mean and the HUD estimator side by side. `ChannelStats` gains optional `hud?: number`, the mean over seeds of each seed's window mean of `ProbeManager.latestValues`, and `seedMeans: number[]`, which the parity rule needs for its standard deviations and which `runMeasurement` sets too. Channels that are not probes have no `hud`. Print it as one more column, `-` when there is none, and include it in `--json`. With `--engine`, the report header says `<engine> engine through SimulationController`. With `--engine gpu`, the header and `MeasureReport.adapter` also name the adapter, from `getAdapterString(device)` in `feasibility/gpu-parity.ts`, and `artifacts/long/lesson-parity.json` records it. Headless Dawn on this machine is `llvmpipe`, a software renderer, and a number that says GPU should say which one.
    * Create the slow suite: `vitest.long.config.ts` with `include: ['tests/long/**/*.test.ts']`, `pool: 'forks'`, `poolOptions: { forks: { singleFork: true } }`, `testTimeout` and `hookTimeout` of `3_600_000`, `teardownTimeout: 30_000` and `reporters: ['basic']`, and `tests/long/**` added to `exclude` in `vitest.config.ts`. In `scripts/test-gpu.sh`, replace both hard-coded configs with `--config "${GPU_VITEST_CONFIG:-vitest.gpu.config.ts}"`, and add `"test:long": "GPU_VITEST_CONFIG=vitest.long.config.ts bash scripts/test-gpu.sh"` to `package.json`, so every long test holds the same lock and arguments reach Vitest. Correct the comment above the lock, which calls this hardware `/dev/dxg` access. `AGENTS.md` §1 already lists the command. Every later phase puts its multi-seed, long-horizon targets there (Worker Contract rule 7).
    * Add `tests/long/lesson-parity.test.ts`. For each preset, seed (1, 2, 3) and engine it runs one continuous replay, as a learner does: apply step 0, run 400 warmup and 600 window steps, apply step 1, and so on. A stepless preset gets one warmup and window as it loads. Export the replay from `scripts/measure.ts` so `--step` and this test share it: `replayLessonSteps(controller, { lastStep, warm, window, dwell?, afterApply? }): Promise<StepWindow[]>`, where `StepWindow` is `{ stepIndex, channels: { label, raw, hud }[] }`. It applies steps `0..lastStep` and calls `afterApply(stepIndex)` right after each one. With `lastStep` of −1 it applies no step, calls `afterApply(-1)` and runs one warmup and window as the preset loads. Without `dwell`, every step gets `warm` and `window` and returns a `StepWindow`. With `dwell`, the earlier steps run `dwell` steps and return nothing, which is how `--step` works; `--V`, `--T` and CLI probes go in `afterApply` for the last step.
      * Run each preset's replays once, in a `beforeAll`, and register one `it` per step and probe against the cached result, or `it.fails` when `(presetId, stepIndex, label, check)` is in `KNOWN_GAPS`. `check` is `parity`, `bound-cpu` or `bound-gpu`, because a voltmeter can pass parity and fail its bound. Never put several observables in one `it.fails`: it passes on the first throw and hides the rest, and repeating the simulation per probe would multiply the runtime. Probe labels are known at collection time from `step.probes`, the previous step's probes, or `defaultProbes`.
      * The rule compares raw window means: `|gpuMean - cpuMean| <= max(3 * sqrt((cpuSd² + gpuSd²) / 3), 0.1 * |cpuMean|, 0.02)`, with `sampleSd` from `feasibility/analysis.ts` over the per-seed means. This is the `runGpuParity` rule plus an absolute floor for means near zero. The `hud` values are reported, not asserted here: over one 600-step window they differ from the raw mean by noise alone (seed 1 prototype: `I_narrow` −1.69 raw against −1.92 HUD on the CPU). The F2 unit tests are the estimator's gate. The replay does not clear `ProbeManager` between steps, because the browser does not, so the 512-step HUD window still holds samples from before the step during the first 112 window steps. Raw means are not affected.
      * There are 24 steps and 6 stepless presets. `sandbox-editor` is skipped, which leaves 29 replay windows. `f2-field-before-flow` has no default probes, so inject the ammeter `{ id: 'I', type: 'ammeter', label: 'I', x0: 35, y0: 20, x1: 35, y1: 26 }`, the segment the `L02` test reads, after each step unless a probe with that `id` is already there, then call `controller.syncGpuProbes()`, because `WebGPUEngine` reduces only registered probes. `applyLessonStep` leaves `session.probes` alone when a step has no `probes`, so a plain push would add duplicates. Measured at 16 s per 1,000 Dawn steps and 3 s per 1,000 CPU steps with a flush per frame, this takes 30 to 40 minutes, which is why it is not in `npm run test:gpu`.
      * Add one more `it` per step for each voltmeter labelled `V_wire`, `V_cap` or `V_diode` when the source is nonzero, on each engine: seed-mean `|V| <= 1.15 * |V_source|` (Checkpoint `5F-1`), through `KNOWN_GAPS` with `check` set to `bound-cpu` or `bound-gpu`. The `-6 V` step of `f8-pn-diode` is the reverse-bias reading the `5F` audit note asks for.
      * Write every mean, including `hud`, to `artifacts/long/lesson-parity.json`, so the notes below copy numbers from a file.
    * Add `tests/gpu/lesson-parity-smoke.test.ts` to `npm run test:gpu`: one seed, one step of `f1-wide-vs-narrow`, finite values and a working harness. Do not put these tests under `tests/parity/`: `vitest.config.ts` includes `tests/**/*.test.ts`, so they would run in CI, which has no GPU, and `vitest.gpu.config.ts` would not see them.
    * Keep a `KNOWN_GAPS` table in the test. An observable that fails the rule at 3 seeds gets a row and runs as `it.fails`, so the test turns red the moment parity improves and the marker must be removed. Each row names its cause: `HOTFIX-3` for the 4 steps in F11, `5F-1 ruling` for a bound above 1.15×, otherwise `unattributed`. Do not run constant-equalization experiments; `PHYS-1` owns that attribution. A row does not block this phase. List all rows with both means in one `npm run ladder note PARITY-1 "<text>"`, and the elephant schedules them at the drift audit. This table is the exit report of this phase, not a way to pass a gate.
  * **Stage B — Fixes:**
    * **F4 and F10:** add two optional hooks to the options of `SimulationSession.applyLessonStep`: `gpuWarmupStart()`, called once before a nonzero GPU warmup, and `gpuWarmupFrame(steps)`, called with `Math.min(stepsPerFrame, remaining)` until exactly `warmupSteps` have run, each call doing `refreshGpuElectrodes`, `gpuEngine.step(steps)`, and advancing the clock (`simTime`, `cpuEngine.time`, `cpuEngine.stepCount`). Start syncs with `syncGpuParams`. Warmup frames do not sample. Export one builder from `src/ui/sessionController.ts` and use it in both `SimulationController.applyLessonStep` and `browserApp.applyLessonStepFn`, so the two cannot drift. Prototyped by the elephant on the controller side: `tests/ui/` (418) and `tests/gpu/sessionController.test.ts` (33) stay green.
      * Both callers keep their sync after the step (`syncGpuParams`, `syncGpuProbes`, `refreshProbeValues`), so a step without warmup still syncs.
      * On the CPU branch, `engine.run(warmupSteps)` advances `engine.time` but not `SimulationController.simTime`, so when `gpuEngine` is null, `SimulationController.applyLessonStep` adds the difference in `engine.time` to `simTime`. On the GPU, `gpuWarmupFrame` has already advanced it. Otherwise ring timestamps lag on the CPU only. The browser has no CPU branch.
    * **F5:** `getCellTelemetry` reads `grid.samplePhi(ci + 0.5, cj + 0.5)` and keeps `sampleE` as it is. `SimulationSession` has no GPU reference, so add a parameter: `formatCellTelemetry(i, j, gpuActive = false)`, with `BrowserApp.updateHoverStatusBar` passing `Boolean(this.gpuEngine)`. In GPU mode keep the cell and material, and print `φ = — V · |E| = — V/cell`, the existing placeholder form; never show frozen CPU values. The browser always runs in GPU mode, so hovering shows `—` there, and the CPU values appear only in headless tests. Decided by the elephant: a live hover needs a new diagnostics slot, which this phase does not add.
    * **F2:** one estimator on both paths. Prototyped in a disposable copy (see the note below).
      * **Window in simulation steps:** `TimeSeriesRing.latestAverage(windowSteps = 1, dt = 1)` and `computeLatestAveragedValue(ring, windowSteps, dt = 1)` walk back over at most `Math.min(count, W)` samples, with `W` the rounded `windowSteps`, always including the newest sample and then earlier samples while `t > tLatest - (windowSteps - 0.5) * dt`. The half step keeps accumulated `simTime` rounding from adding or dropping a sample. The default `dt = 1` keeps the integer timestamps in `tests/ui/probes.test.ts` valid. `ProbeManager` passes `engine.world.dt` in both `sample()` and `refresh()`. Allocate nothing in this loop.
      * **Default window of 512 steps, not 128:** the browser's default today is 128 samples, which is 512 steps at 4 steps per frame. A true 128-step window doubles what the learner sees jump (3-seed CPU, HUD standard deviation over 2,000 steps: `I_narrow` 0.63 A at 128 steps, 0.35 A at 512). So the `#scope-avg-select` options become `1` (`Off (latest sample)`), `64` (`Light (64 steps)`), `256` (`Medium (256 steps)`), `512` (`Smooth (512 steps)`, selected) and `1024` (`Ultra (1024 steps)`), and the `ProbeManager` constructor default, `SimulationController.scopeAveragingWindow`, both `initApp` fallbacks (at startup and in the `#scope-avg-select` `change` listener) and the fallback in `getInitialScopeAveragingWindow` become 512. `renderOscilloscope` still averages in samples, so pass it `Math.max(1, Math.round(scopeAveragingWindow / session.stepsPerFrame))`. Update the scope controls row in `docs/UI-UX-SPEC.md` §1 and the two tests in `tests/ui/app.test.ts` that pin the old values (`initializes scopeAveragingWindow from DOM select value with 128 fallback` and `includes #btn-flip-polarity, signed voltage slider [-20, 20], and smooth scope averaging options in index.html`). This changes a default; it does not weaken a test.
      * **No stale samples:** add `seq?: number` to `DecodedDiagnostics`. `pollDiagnostics` sets `decoded.seq = requestSeq` when a slot is decoded, and `cachedDiagnostics` starts at `seq: 0`. `ProbeManager.sample` returns without pushing when `gpuDiagnostics.seq === lastSampledSeq`, which starts at 0 and resets in `clear()`. An undefined `seq` counts as new, so the literal diagnostics in `tests/ui/probes.test.ts` stay valid. Callers need no guard.
      * **EMA:** only `sample()` advances it, and it scales by elapsed simulation time: `alpha = 1 - (1 - ammeterEmaAlpha) ** (elapsedSteps / 4)`, with `elapsedSteps = (time - lastSampleTime) / dt`, and 4 on the first sample. Compute `elapsedSteps` and set `lastSampleTime` once per `sample()` call, outside the probe loop; per probe, the second ammeter of `f1-wide-vs-narrow` would see zero elapsed steps and freeze. `clear()` also resets `lastSampleTime`, because `rebuildEngines` restarts `simTime`. The browser decodes fewer samples than it has frames, and the headless path decodes one per frame, so a per-sample EMA would differ between them and across speeds. `refresh()` never writes `emaValues`. With samples in the ring it shows the window mean, and for an ammeter the dead-banded `emaValues.get(id) ?? windowAvg`. With an empty ring it shows the evaluated value, dead-banded for an ammeter.
      * **CPU path:** `SimulationController.stepFrame` and the CPU branch of `frame()` in `src/ui/app.ts` both run their steps and then call `probeManager.sample(...)` once per frame, replacing the per-step `ring.push` and the `refresh()`. Without this the CPU EMA would never advance, because neither path calls `sample()` today. In the `SimulationController` constructor, as the browser does, build `new ProbeManager(this.scopeAveragingWindow)` and set `this.probeRings = this.probeManager.rings` and `this.latestProbeValues = this.probeManager.latestValues`.
      * **Tooltip:** in `syncScopeLegend()`, give each `.scope-legend-item` a `title` of `Average of the last <W> simulation steps`, followed by `, then smoothed` for an ammeter.
      * **Tests:** add these to `tests/ui/probes.test.ts`: the window covers `W` steps at 1, 4 and 16 steps per frame, and `W` samples at most; repeated `refresh()` changes neither `latestValues` nor `emaValues`; a repeated `seq` pushes nothing; with `averagingWindow = 1` and a common first sample at `t = 0`, the EMA reaches the same value for one input whether it is sampled every 4 or every 8 steps. Existing raw assertions in `tests/ui/lessons.test.ts` stay as they are. Lesson tests written from now on that claim a HUD-visible value assert against this estimator (`6A-R`, `6B`).
    * **F6:** add `--lesson-world` to `feasibility/run.ts`. It applies `LESSON_WORLD_OVERRIDES` as overrides, and a later `--set` wins. Export that constant from `feasibility/types.ts` as `{ ...CANONICAL_LESSON_WORLD, dt: DEFAULT_WORLD.dt }`, so the CLI and `tests/long/feasibility-lesson.test.ts` share one object. The explicit `dt` is what stops the rewrite: `resolveWorldSettings` resets `dt` to `0.35 * dx / c` when `c` is overridden alone, which gives 0.035 where lessons run 0.025. Leave `resolveWorldSettings` and `tests/sim/world.test.ts` as they are, so a plain run and the saved `feasibility/results/*-default.json` keep their meaning. `feasibility/cases/f5-inductor.ts:169` also overwrites `dt` for each `c`, and no other case does, so make it `dt: opts.world?.dt ?? (0.35 * baseWorld.dx) / cVal`. Move `CANONICAL_LESSON_WORLD` to `src/sim/world.ts`, add it to that file's `@scope`, and re-export it from `src/ui/experiments.ts`, because `feasibility/` must not import `src/ui/`. Keep each case's own geometry: the cases compare geometries the presets do not contain (F1 channel widths, F5 spiral against hairpin). Pass criteria do not change.
    * **F7:** add `tests/long/feasibility-parity.test.ts`, which runs `runGpuParity(device, { quick: false })` once in `beforeAll` and has one `it` for each entry of `observables`, one for `gpuMean` at T = 0.8 above T = 0.3, and one for `gaussGrowth < 1e-3`. Add `tests/long/feasibility-lesson.test.ts`, which runs each case once with `{ quick: false, world: LESSON_WORLD_OVERRIDES }` and asserts `passed === true` in its own `it`. Run the simulations in `beforeAll`, so a crash fails the file instead of counting as a known gap inside `it.fails`. The files write their measurements to `artifacts/long/feasibility-parity.json` and `artifacts/long/feasibility-lesson.json`, because the `basic` reporter prints no values. Expect about 55 minutes on one core: the 1-seed run took 18.
      * Leave the quick `runGpuParity` test as a smoke test: at 1 seed it returns `passed === false` from noise alone (`F1_crossings` 1 against 2, tolerance 0.1).
      * An assertion that fails at 3 seeds gets an `it.fails` marker and a `ladder note PARITY-1` with its measurements, using the `KNOWN_GAPS` rule from Stage A; never loosen a case's criteria. Expected from the 1-seed run: F2 and F7 pass; F1, F3, F4, F5, F6 and F8 fail. The elephant schedules a fix phase for each confirmed failure at the drift audit.
    * **F8:** do not un-skip in this phase. Record the two skipped tests as acceptance criteria for `PHYS-3`.
    * **F9:** add `hidden` to `<article class="world-setting-card" data-setting="relaxCoupling">` in `index.html`, until `PHYS-1` wires it, and add a `.world-setting-card[hidden] { display: none; }` rule, because `.world-setting-card { display: flex }` otherwise beats the attribute. Keep the element, its input and the session field, which `src/ui/modals.ts` and the tests read, and keep saved values round-tripping. Remove the `relaxCoupling > 0.05` warning in `src/ui/modals.ts`, because a value that has no effect cannot attenuate anything. Rewrite the test `surfaces Faraday warning when relaxCoupling exceeds 0.05` in `tests/ui/appWorldSettings.test.ts` to assert that 0.08 raises no Faraday warning, and add an assertion that the card is `hidden`. This phase removes that behaviour, so the rewrite is not a weakened test.
  * **Out of scope:** changing physics constants to close CPU/GPU gaps (`jAlpha`, `localRho` and the rest belong to `PHYS-1`), and changing lesson storyboards or claims. This phase makes the measurements trustworthy; it does not move them.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (Phase PARITY-1: Problem, Evidence table, Findings F1–F11, Stages A–B, Out of scope) and implement **Phase PARITY-1: Test/App Measurement Parity**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; measure on both engines (CPU `Engine` and `SimulationController` + WebGPU) with the `PARITY-1` harness, 3 seeds; never weaken a test, swap a metric, tune a constant to pass, or skip a test. This phase measures gaps and does not close them: a parity or feasibility observable that fails its rule at 3 seeds is a `KNOWN_GAPS` row marked `it.fails`, not a blocker, and the phase is `DONE` when `npm run test:long` passes with those rows in place. If anything else cannot be met (a harness that will not run, a red test in `npm test` or `npm run test:gpu`), record the measured values with `npm run ladder note PARITY-1 "<text>"`, run `npm run ladder status-set PARITY-1 BLOCKED` and stop, leaving your work in place; never revert it.
  1. Stage A: create the slow `npm run test:long` suite (`vitest.long.config.ts`, `tests/long/**`, the `scripts/test-gpu.sh` config variable). Add `SimulationController.stepFrameSettled()`. Extend `scripts/measure.ts` with `--engine cpu|gpu`, `--step <n>` and `--dwell <steps>` as the phase states, keeping the direct path unchanged without `--engine` and taking the lock only in `main()`, and report raw window means and the HUD estimator side by side. Add `tests/long/lesson-parity.test.ts`, with the `KNOWN_GAPS` table and the `V_wire`, `V_cap` and `V_diode` bounds, and `tests/gpu/lesson-parity-smoke.test.ts`.
  2. Stage B: fix F4 and F10 (GPU warmup sync and clock, shared by the controller and the browser), F5 (telemetry sampling and GPU-mode source), F2 (one estimator for both paths, including the 512-step default and the unit tests), F6 and F7 (as the phase states) and F9 (hide relaxCoupling). Add `expect(validated!.steps).toEqual(preset.steps)` to the lesson JSON test in `tests/ui/lessons.test.ts`; it is not in the file yet. Record F8 as a PHYS-3 acceptance criterion via `npm run ladder note PHYS-3 "<text>"`. F11 belongs to `HOTFIX-3`: do not fix it here.
  3. Do not change physics constants or lesson claims. If a fix changes a lesson's measured number, record the before/after values with `npm run ladder note <phase> "<text>"`.
  4. Update the `@invariants` headers of every touched file, then run `npm run headers:audit` and `npm run graph:docs`.
  5. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`. F2, F5 and F9 are UI-visible, so follow the visual review protocol at 1920×1080.
  6. Only after all code is finished, run the long files, because any later change to `src/` or `feasibility/` invalidates them. Run them in the background with output sent to `artifacts/long/`, and start each only after the previous one has exited, because `scripts/test-gpu.sh` gives up after waiting 600 s for the GPU lock: `npm run test:long -- tests/long/lesson-parity.test.ts`, `npm run test:long -- tests/long/feasibility-parity.test.ts` and `npm run test:long -- tests/long/feasibility-lesson.test.ts`. Do not chain them behind `&&`. The first pass finds the failing observables; add those to `KNOWN_GAPS`, then rerun each file you changed. A file that passes with its final markers counts as passed, so there is no third full run. Plan on about 95 minutes per pass.
  7. The replay runs presets at their own voltages, not the evidence table's conditions (`f7-silicon-temperature` loads at 3 V), so measure those rows directly once step 6 has finished. For each `--engine cpu` and `--engine gpu`, with `--seeds 1-3 --json`, sending output to `artifacts/long/evidence-<preset>-<engine>.json`, run `npm run -s measure --` with: `--preset f7-silicon-temperature --V 6 --T 0.25,0.65`; `--preset f5-inductor --V 8`; `--preset f4-capacitor --V 4 --warm 500 --window 400`; `--preset f2-field-before-flow --V 8 --ammeter I:35,20,35,26`; `--preset f1-wide-vs-narrow --V 8`; `--preset f8-pn-diode --V -6,6`. Include the L06 ratio I(0.65) / I(0.25) and the `f8` rectification ratio in the step 8 table.
  8. Record these with `npm run ladder note PARITY-1 "<text>"`, copying the numbers from `artifacts/long/`: the 3-seed table that replaces the evidence table, with raw and HUD values on both engines (Checkpoint `PARITY-1-1`); every `KNOWN_GAPS` row with both means; and the 3-seed two-engine `f8-pn-diode` reverse-bias reading against 1.15× (the `5F` audit note).
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PARITY-1-1`:** The evidence table is single-seed. Stage A's 3-seed parity test must replace it before any F1 cause is assigned. Record the 3-seed table with `npm run ladder note PARITY-1 "..."`.
  * **[Handoff Note]:** Elephant review (November 2026): another source of 'what I see differs from the tests' — the app restores a full saved snapshot (scene, storyboard, worldOverrides) from localStorage on startup, so the owner can be looking at an edited or outdated copy of a lesson. UI-1 fixes this (badge, snapshot versioning, no saving of pristine sessions). Until then, every app-path comparison here must run on a clean origin (Worker Contract rule 5).

  * **[Handoff Note]:** From HOTFIX-1 goldfish G4-3: tests/ui/lessons.test.ts checks lesson JSON title/scene/probes/worldOverrides/prediction but not steps, so an edit to STAGE1_EXPERIMENTS steps without npm run export:lessons stays green. Add expect(validated.steps).toEqual(preset.steps) (or a byte-for-byte export check) as part of test/app parity.

  * **[Handoff Note]:** Elephant audit of 5F (November 2026): Checkpoint 5F-1 asked for voltmeter bounds on both engines over 1,000 steps, but only CPU preset tests exist. tests/long/lesson-parity.test.ts must cover V_wire, V_cap and V_diode on the GPU. Separately, f8-pn-diode reverse bias is tested at |V_src| + 1.0 and 1.35x (tests/sim/voltmeterCalibration.test.ts:174,176), looser than the checkpoint's 1.15x, with a code comment attributing the excess to V_bi. Report the 3-seed two-engine reverse-bias value; a value above 1.15x needs an Elephant ruling, not a softer bound.

  * **Checkpoint `PARITY-1-2`:** After this phase, every downstream verification gate (`6.0`, `6B`, `PHYS-*`) must report both engines' numbers from the Stage A harness, not CPU-only numbers.
  * **[Handoff Note]:** Elephant update (2026-11-04): `FIX-5F` is now upstream of this phase. Start from its commit, and measure voltmeters after the `B1` and `B2` fixes.
  * **[Handoff Note]:** From HOTFIX-1: SimulationSession constructor/loadPreset/reset now call resetMaterialsToDefault() before buildEngine(), and applyLessonStep enforces absolute step material semantics (DEFAULT_MATERIALS + step.materialOverrides synced before morphSceneCells, gpuEngine.updateMaterialTable() called every step). npm test is 68/68 green.
  * **[Handoff Note]:** From FIX-5F: CPU and WebGPU voltmeters now share the canonical B1 closed-switch predicate (|dPhi| > 1e-12 || hasElectrodes via paramHasElectrodes() on GPU / engine.electrodes.length > 0 on CPU) and B2 midpoint sample count voltmeterSampleCount(segmentLength) = max(200, ceil(8 * segmentLength)) (exported from src/sim/diagnostics.ts). Record PARITY-1 baselines against these unified voltmeter contracts.
  * **[Handoff Note]:** Code-fit pass 2026-11-05: verified F2, F4, F5, F7, F8 and F9 against live code, and corrected the spec where it disagreed (controller and browser probe rings differ; both callers sync after warmup; refs by symbol). Prototyped F4 in a disposable copy: typecheck clean, tests/ui plus voltmeterCalibration 418 passed, tests/gpu/sessionController.test.ts 33 passed; V_diode on 3 seeds -0.74/-0.95/-0.62 before, +0.09/-0.04/+0.25 after, clock advance 0 to 120. Seed path confirmed; L08 seed 1 reproduces +0.29/-0.78. New findings: F10 (browser does not run SimulationController) and F11 (cellPatches reset GPU particles, moved to HOTFIX-3). No shipped step sets sceneDirtyForRebuild. One-seed feasibility with the F6 overrides: F2 and F7 pass; F1, F3, F4, F5, F6, F8 fail, with F1 width ratio 1.05 (target 1.6..2.4), F4 dielectric ratio 0.885 (target >= 1.3), F5 peak 1.07 (target >= 3), F6 ratio 0.82 (target >= 1.3), F8 displacement -0.13 (target >= +3). The default world at 64577e7 passes only F7, so these failures do not come from the lesson world. The HOTFIX-1 steps assertion passes when added to tests/ui/lessons.test.ts in a disposable copy; it is not in the file yet. Lesson counts: 24 steps, 6 stepless presets.
  * **[Handoff Note]:** Code-fit pass 2026-11-05, rerun after the Goldfish resolution: prototyped F2 and stepFrameSettled in a disposable copy (ring window in steps, seq dedupe, elapsed-time EMA, CPU sample per frame, shared rings, 512-step default, card hidden rule). typecheck clean; full npm test green (1,081 passed, 2 skipped) after updating only the two tests/ui/app.test.ts cases the spec names; tests/gpu/sessionController.test.ts and thermostat.test.ts 52 passed, run before the 512-step default was applied. Seed 1, 400 warmup + 600 window, raw / HUD window mean: f1 I_narrow CPU -1.69 / -1.92, GPU -2.47 / -2.52; f5 I_coil CPU 1.05 / 1.19, GPU 1.08 / 1.19; f2 step 3 I CPU -4.75 / -4.72, GPU -3.90 / -3.99. Cost 3 s per 1,000 CPU steps and 16 s per 1,000 Dawn steps. flock re-exec through spawnSync confirmed: a nonblocking flock fails while the child runs. Prototype seeds are single runs; the long suite replaces them.
  * **[Handoff Note]:** Goldfish G1-1 🔴 FIX: spec fixes frame granularity (whole frames at stepsPerFrame 4, round up), step warmups inside applyLessonStep with --warm added after, ChannelStats.hud as the seed mean of the window mean of latestValues. REJECT its part 2 evidence: --V and --T already default to null in parseMeasureArgs, so nothing overwrites a step; the precedence is still stated.
  * **[Handoff Note]:** Goldfish G1-2 🔴 FIX: one continuous replay per preset, seed and engine; parity compares raw means; f2 uses the ammeter at x = 35, y 20 to 26, from the L02 test. There is no crossing channel: the evidence row was an ammeter.
  * **[Handoff Note]:** Goldfish G1-3 🟡 FIX: note path is now tests/long/ and the line refs are tests/sim/voltmeterCalibration.test.ts:174,176. REJECT its Worker Contract part: the contract is in the handoff file by design; whether export-slice should carry it is the open GOLDFISH-LOG entry, triaged at the drift audit.
  * **[Handoff Note]:** Goldfish G1-4 🟡 FIX: refresh() fallback, the tooltip target (.scope-legend-item, not a chip) and copy, and the rule that existing lessons.test.ts raw assertions stay while new HUD claims use the estimator.
  * **[Handoff Note]:** Goldfish G2-1 🔴 FIX: both CPU frame loops call sample() once per frame; DecodedDiagnostics.seq is optional. Went further than the suggestion: the EMA scales by elapsed simulation time, because the browser decodes fewer samples than frames and a per-sample EMA would differ from the harness.
  * **[Handoff Note]:** Goldfish G2-2 🔴 FIX: new stepFrameSettled() sharing advanceGpuFrame() with stepFrame(); flushDiagnostics stays as it is, because its second poll only happens when stepFrame() ran first.
  * **[Handoff Note]:** Goldfish G2-3 🔴 FIX: runMeasurement stays sync and direct without --engine, so tests/scripts/measure.test.ts is untouched; runAppMeasurement is new and async; explicit --T is checked through a throwaway Engine; CLI probes go in after the last step with syncGpuProbes; --counter, --region and --bz are refused on --engine gpu because they read frozen CPU state.
  * **[Handoff Note]:** Goldfish G2-4 🟡 FIX: @scope in src/sim/world.ts named in F6.
  * **[Handoff Note]:** Goldfish G2-5 🟡 FIX: F9 names the test and its rewrite as a stated exception. Corrected its evidence: the card is article.world-setting-card at index.html:2592, not .setting-card. Added what it missed: .world-setting-card sets display flex, which beats the hidden attribute, so the phase adds a [hidden] rule.
  * **[Handoff Note]:** Goldfish G2-6 🟡 FIX: formatCellTelemetry(i, j, gpuActive = false), and the GPU text keeps the V/cell unit.
  * **[Handoff Note]:** Goldfish G3-1 🔴 FIX: only main() locks, through a flock re-exec guarded by ELECTRON_CANVAS_GPU_LOCK_HELD; runAppMeasurement takes a device and never locks. Tests pass getTestDevice().
  * **[Handoff Note]:** Goldfish G3-2 🟡 FIX: Math.min chunks, and the controller adds CPU warmup time to simTime. REJECT two parts: no shipped step has warmupSteps 50 or 150 (only 220 and 120, both multiples of 4), and callers keep their post-step sync, so a zero warmup still syncs.
  * **[Handoff Note]:** Goldfish G3-3 🟡 FIX: f5-inductor.ts:169 honours an explicit dt; grep shows no other case writes dt. LESSON_WORLD_OVERRIDES is shared from feasibility/types.ts.
  * **[Handoff Note]:** Goldfish G3-4 🟡 FIX: half-step margin, newest sample always kept, dt defaults to 1. Added what it missed: renderOscilloscope still averages in samples, so the frame loop converts the window, and a true 128-step window doubles HUD jitter, so the default becomes 512 steps, which is what the browser shows today.
  * **[Handoff Note]:** Goldfish G4-1 🔴 FIX: prompt step 0 now separates KNOWN_GAPS rows from blockers. Constant-equalization attribution leaves this phase for PHYS-1; no target is softened, since each row still gets a fix phase at the drift audit.
  * **[Handoff Note]:** Goldfish G4-2 🔴 FIX: vitest.long.config.ts settings are exact, with timeouts of 3,600,000 ms because the largest feasibility case may pass 30 minutes; GPU_VITEST_CONFIG in test-gpu.sh; long files run separately in the background, with a new prompt step 6 that avoids a third pass.
  * **[Handoff Note]:** Goldfish G4-3 🔴 FIX: beforeAll per preset, with one it or it.fails per observable, in lesson parity and feasibility parity. Simulations also sit in beforeAll in feasibility-lesson, so a crash is not read as a known gap.
  * **[Handoff Note]:** Goldfish G4-4 🟡 FIX: the prompt now carries the steps assertion (not yet in the file), the voltmeter bounds and the three reports; the code-fit note was corrected.
  * **[Handoff Note]:** Goldfish G4-5 🟢 FIX: headers:audit and graph:docs added to prompt step 4.
  * **[Handoff Note]:** Goldfish re-review run 1 INVALID: the report at .agent/tmp/phase-PARITY-1-goldfish-2-invalid.md reviewed Stages C to G and symbols that are not in this spec, so none of it binds the worker. Do not read it. Four points held when restated against the real spec and were checked in the code. FIX: --step validates against session.steps.length before rebuildEngines, because applyLessonStep clamps and getEffectiveSteps invents a step. FIX: the f2 probe is injected only if its id is absent. FIX: ProbeManager is not cleared between replay steps, and hud carries 112 steps from before the step. FIX: clear() resets lastSampleTime, and the EMA cadence test shares a first sample at t = 0.
  * **[Handoff Note]:** Goldfish re-review (interactive, valid: Stage headings and prompt steps match the slice): 0 🔴, 5 🟡, 8 🟢. This was the one allowed re-review, so any later finding is an accepted trade-off. Code-fit rerun for the edits below: every cited symbol and count checked in the tree; 12 presets, 24 steps, 6 stepless.
  * **[Handoff Note]:** Goldfish-2 G1-1 🟡 FIX: replayLessonSteps(controller, { lastStep, warm, window, dwell?, afterApply? }) and StepWindow are named.
  * **[Handoff Note]:** Goldfish-2 G1-2 🟢 FIX: runMeasurement also sets seedMeans; the hud placeholder and --engine header are stated.
  * **[Handoff Note]:** Goldfish-2 G1-3 🟢 FIX: k and peakStep count simulation steps and --trace rounds up to a frame. Evidence corrected: DEFAULT_TRACE_STEPS does not exist; trace defaults to [].
  * **[Handoff Note]:** Goldfish-2 G2-1 🟢 FIX: both initApp fallbacks and the exact option labels are stated.
  * **[Handoff Note]:** Goldfish-2 G2-2 🟢 FIX: the constructor builds ProbeManager from scopeAveragingWindow and aliases latestProbeValues; that map is unused today, so nothing else changes.
  * **[Handoff Note]:** Goldfish-2 G3-1 🟡 FIX: elapsedSteps and lastSampleTime update once per sample() call; both sample() and refresh() pass dt. REJECT its probes.length guard, which changes nothing.
  * **[Handoff Note]:** Goldfish-2 G3-2 🟡 FIX: the f2 injection calls syncGpuProbes.
  * **[Handoff Note]:** Goldfish-2 G3-3 🟢 FIX: latestAverage caps at W samples as well as the time cutoff, which keeps today behaviour when samples are denser than dt.
  * **[Handoff Note]:** Goldfish-2 G3-4 🟢 FIX: the simTime correction runs only when gpuEngine is null.
  * **[Handoff Note]:** Goldfish-2 G4-1 🟡 FIX: KNOWN_GAPS key gains check (parity, bound-cpu, bound-gpu), and a bound above 1.15x has cause 5F-1 ruling. Corrected: V_wire is on f1-wide-vs-narrow, not f1-materials-first-principles.
  * **[Handoff Note]:** Goldfish-2 G4-2 🟡 FIX: new prompt step 7 measures every evidence-table row directly with the harness at its own conditions; recording moves to step 8.
  * **[Handoff Note]:** Goldfish-2 G4-3 🟢 FIX: 29 replay windows after skipping sandbox-editor.
  * **[Handoff Note]:** Goldfish-2 G4-4 🟢 FIX: each long file starts after the previous exits, and both feasibility files write JSON to artifacts/long/.
  * **[Handoff Note]:** Code-fit addendum 2026-11-05: added the adapter to harness reports and the test-gpu.sh comment fix after the elephant confirmed headless Dawn is llvmpipe. getAdapterString exists in feasibility/gpu-parity.ts and already wrote llvmpipe to feasibility/results/gpu-parity.json. Comparing llvmpipe with an Intel GPU found no parity failure on 12 channels, so no spec target changes.
  * **[Handoff Note]:** 3-seed evidence table (artifacts/long/evidence-*.json, adapter=llvmpipe): (1) f7-silicon-temperature V=6: T=0.25 CPU T_silicon raw=0.2245 hud=0.2285, I_silicon raw=0.1638 hud=0.8512 | GPU T_silicon raw=0.2327 hud=0.2328, I_silicon raw=0.1815 hud=0.9328; T=0.65 CPU T_silicon raw=0.5632 hud=0.4457, I_silicon raw=1.7784 hud=1.5319 | GPU T_silicon raw=0.6088 hud=0.4856, I_silicon raw=1.5658 hud=1.5303; L06 NTC ratio I(0.65)/I(0.25) [PARITY-1-1]: CPU raw=10.86x hud=1.80x, GPU raw=8.63x hud=1.64x. (2) f5-inductor V=8: CPU I_coil raw=1.0261 hud=0.9884, V_switch raw=0.6720 hud=0.5475 | GPU I_coil raw=1.2353 hud=0.9941, V_switch raw=0.7790 hud=0.5856. (3) f4-capacitor V=4 warm=500 window=400: CPU V_cap raw=3.4428 hud=2.9066, I_in raw=-0.1991 hud=-0.5119 | GPU V_cap raw=3.5150 hud=2.9777, I_in raw=-0.3239 hud=-0.5193. (4) f2-field-before-flow V=8 I:35,20,35,26: CPU I raw=-4.2970 hud=-3.3730 | GPU I raw=-3.9244 hud=-3.0037. (5) f1-wide-vs-narrow V=8: CPU V_wire raw=5.0702 hud=5.6280, I_wide raw=-4.0537 hud=-3.0991, I_narrow raw=-3.5834 hud=-3.6160, T_wire raw=0.3245 hud=0.2776 | GPU V_wire raw=5.8990 hud=6.0966, I_wide raw=-4.3665 hud=-3.2907, I_narrow raw=-4.6420 hud=-3.7321, T_wire raw=0.3626 hud=0.3056. (6) f8-pn-diode V=-6,6: V=-6 CPU V_diode raw=6.2046 hud=4.2054, I_diode raw=-0.1831 hud=-0.1615 | GPU V_diode raw=5.7413 hud=3.9239, I_diode raw=-0.1736 hud=-0.1342; V=+6 CPU V_diode raw=-4.7135 hud=-3.3789, I_diode raw=1.6044 hud=0.8162 | GPU V_diode raw=-4.4852 hud=-3.1871, I_diode raw=1.2349 hud=0.6696; rectification |I(+6)/I(-6)| [PARITY-1-1]: CPU raw=8.76x hud=5.05x, GPU raw=7.11x hud=4.99x.
  * **[Handoff Note]:** 5F audit ruling (f8-pn-diode reverse-bias -6 V vs 1.15x = 6.9000 V): In direct preset measurement (evidence-f8-pn-diode-{cpu,gpu}.json, warm=400, window=600 from t=0), both engines stay within 1.15x: CPU V_diode=6.2046 V (1.034x, seedMeans=[6.2659, 6.1380, 6.2098]), GPU V_diode=5.7413 V (0.957x, seedMeans=[5.8065, 5.6567, 5.7606]). In continuous storyboard replay (artifacts/long/lesson-parity.json step 3, immediately following step 2 +6 V forward injection), GPU stays within 1.15x at V_diode=6.6666 V (sd=0.2011, 1.111x), whereas CPU exceeds 6.9000 V at V_diode=7.1604 V (sd=0.1497, 1.193x) and is tracked in tests/long/lesson-parity.test.ts KNOWN_GAPS (check='bound-cpu', cause='5F-1 ruling').
  * **[Handoff Note]:** KNOWN_GAPS summary (artifacts/long/): (A) tests/long/feasibility-parity.test.ts: 0 gaps (5/5 passed: F7_free_T03 cpu=6.5333 gpu=7.5250 tol=1.1043; F7_free_T08 cpu=11.4083 gpu=11.4000 tol=1.1408; F1_crossings cpu=11.3333 gpu=12.0000 tol=7.0000; gaussGrowth=4.858e-6 < 1e-3). (B) tests/long/lesson-parity.test.ts: 25 gaps out of 82 checks — 3 HOTFIX-3 (f1-materials-first-principles step 2 V_bar cpu=3.0062 gpu=2.5817, step 2 I_bar cpu=-1.4784 gpu=-2.1898, step 3 I_bar cpu=-0.4394 gpu=-0.2901), 1 5F-1 ruling (f8-pn-diode step 3 V_diode bound-cpu cpu=7.1604 gpu=6.6666), and 21 unattributed parity rows: f2-field-before-flow step 1 I (cpu=-4.7271 gpu=-3.8927), step 3 I (cpu=-4.8955 gpu=-6.9222); f1-wide-vs-narrow step 0 V_wire (5.0702 vs 5.8990) & I_narrow (-3.5834 vs -4.6420), step 1 V_wire (4.5547 vs 6.0026) & I_wide (-1.4182 vs -4.6081) & I_narrow (-1.4468 vs -4.5466), step 2 V_wire (4.1577 vs 5.8259) & I_wide (-1.1262 vs -4.6549) & I_narrow (-1.2177 vs -4.3707) & T_wire (0.4198 vs 0.5326), step 3 V_wire (3.9742 vs 5.8568) & I_wide (-1.1602 vs -4.5546) & I_narrow (-1.1352 vs -4.4490) & T_wire (0.3718 vs 0.6004); f3-energy-through-field step -1 I_wire (-1.0874 vs -0.9408); f4-capacitor step 2 V_cap (-2.2955 vs -3.0689); f5-inductor step 1 V_switch (0.7898 vs 1.0880), step 2 V_switch (2.1343 vs 4.4663), step 3 V_switch (2.5631 vs 5.2991); f8-pn-diode step 1 V_diode (0.5012 vs -0.0341). (C) tests/long/feasibility-lesson.test.ts: 2 passed (F2 tFar=0.250, F7 free_T03=0.13 free_T05=171.43 free_T08=290.82), 6 gaps in LESSON_WORLD_OVERRIDES: F1 (ratioWidth=1.0171, tempRise=-0.0105), F3 (balanceError=1.9956 > 0.3152), F4 (dielectricRatio=0.7792 < 1.3), F5 (peak_spiral=1.1309 < 3.0, rise_spiral=0.0000), F6 (ratio_disp=0.8951 < 1.3), F8 (disp_plusE=-0.0134, disp_minusE=0.0509).
  * **[Handoff Note]:** Elephant drift audit (2026-11-06): PASS WITH REMARKS. Owner instruction: close without rerunning the full long suite. Rerun here at f4ee98e: typecheck, headers:audit (0 errors), ladder validate, npm test (1,088 passed, 2 skipped), test:gpu (168 passed), build. Worker logs read: lesson-parity 82 passed, feasibility-lesson 8 passed, feasibility-parity 5 passed; long runs took 25-27, 83 and 10 min, about 2 h per pass against the 95 min planned. No src/ or feasibility/ file changed after the first long run. Read line by line: every src/, feasibility/, index.html and config diff against the spec, no drift found. Remarks: (R1) the HUD columns of the 3-seed table are not steady-state: at warm 400 the 512-step window still holds the startup transient (f7 I_silicon CPU seeds 1-2: raw 0.09 / HUD 0.83 at warm 400; raw 0.18 / HUD 0.17 at warm 3000). This is a measurement limit, not an estimator defect. Do not use the HUD NTC ratios; use raw 10.9x CPU and 8.6x GPU, which supersede 54x and 18x, and note seed means at T = 0.25 span 0.04-0.26. (R2) scripts/measure.ts was last edited 23:46, after the long runs that import replayLessonSteps from it; the worker log places the Object.assign fix in the CLI entry point, but the runs were not repeated. (R3) NOT audited line by line: scripts/measure.ts and tests/long/* internals. Not repeated: the long suite and the visual review at 1920x1080. (R4) F11 lists 4 steps; 3 rows failed the rule, which the spec allows.
  * **[Handoff Note]:** Elephant ruling on 5F-1 (2026-11-06): the 1.15x bound stands. f8-pn-diode step 3 at -6 V stays within it on the direct path on both engines and on the GPU replay (1.111x), and exceeds it on the CPU replay right after forward injection (7.16 V, 1.193x). The KNOWN_GAPS row stays as an it.fails pin; PHYS-3 owns closing it. Do not widen the bound or attribute the excess to V_bi without a measurement.

---

## Phase `6B`: Curriculum Block B — Semiconductors, Extrinsic Doping & The PN Diode (`Lessons L06 – L08`)

* **Phase ID:** `6B`
* **Status:** READY
* **Depends On (Upstream):** `5A`–`5F`, `6A`, `PARITY-1`, `HOTFIX-1`, `GPU-ONLY-7`
* **Depended On By (Downstream):** `6C`, `6D`, `PHYS-1`, `REL-0`
* **Functional Description:**
  * **Lesson `L06`: Intrinsic Semiconductors, Band Gap & Thermal Activation (`f7-silicon-temperature`, Grid `70x40`)**
    * *Core Phenomenon:* Thermal phonon excitation across a finite bandgap ($E_b = 1.10\text{ eV}$) creates equal electron-hole pairs ($n = p$), causing resistance to drop exponentially with temperature (NTC thermistor), whereas collapsing $E_b \to 0$ turns the crystal into a semimetal.
    * *Step 1 (`1. Cold Silicon: Few Free Carriers (T = 0.25 eV)`):* `2.8x` zoom on intrinsic `Silicon` bar (`E_b = 1.10 eV, V = +6.0 V, T = 0.25 eV`), `bondingElectrons: true, freeElectrons: true, vacancies: true, nucleiVibration: true`, Dock: `band`. (Amended by Elephant review, November 2026: `T = 0.25 eV` is the `checkStability` Debye floor at `dx = 0.5`; `buildSimState` throws `StabilityError` below it. The callout must say the simulation uses a compressed energy scale, so the meaningful quantity is $E_b / k_B T \approx 4.4$, not the absolute temperature.)
    * *Step 2 (`2. Thermal Bond Breaking & Electron-Hole Pairs (T = 0.45 eV)`):* `2.4x` zoom, raises `T` to `0.45 eV`, Dock: `band`.
    * *Step 3 (`3. Hot Silicon: Exponential NTC Conduction (T = 0.65 eV)`):* `1.2x` zoom, `T = 0.65 eV`, Dock: `scope` (`yt` with `Ghost Trace`).
    * *Step 4 (`4. Semiconductor vs. Semimetal Threshold`):* `2.0x` zoom, returns `T` to `0.25 eV`, switches dock to `band`, and steps Silicon `E_b` down to `0.02 eV` via `materialOverrides` (`showPrediction: true`).
  * **Lesson `L07`: Extrinsic Doping — P-Type Acceptors & N-Type Donors (`f7b-extrinsic-doping`, Grid `70x40`)**
    * *Core Phenomenon:* Substituting `1:4` lattice sites with `Donor` ($\oplus$) or `Acceptor` ($\ominus$) impurity atoms creates abundant majority carriers (`Free e-` or `Holes`) at room temperature while keeping every region macroscopically charge-neutral ($\rho = 0$).
    * *Step 1 (`1. Intrinsic Silicon Baseline`):* `2.4x` zoom on pure `Silicon` at `T = 0.25 eV` (stability floor; formerly `0.12 eV`), `V = +4.0 V`, Dock: `band`.
    * *Step 2 (`2. N-Type Doping: Donor Ions (+) & Majority Electrons`):* Surgically morphs (`cellPatches`) the bar to `Donor` (`stride = 2`), `2.6x` zoom, `freeElectrons: true, vacancies: true, bondingElectrons: true`, Dock: `band`.
    * *Step 3 (`3. P-Type Doping: Acceptor Ions (-) & Majority Holes`):* Surgically morphs the bar to `Acceptor` (`stride = 2`), `2.6x` zoom, Dock: `band`.
    * *Step 4 (`4. Macroscopic Charge Neutrality (rho = 0)`):* `1.5x` zoom, `V = 0.0 V`, enables `voltageMap` in `Charge rho` mode (`showPrediction: true`).
  * **Lesson `L08`: The PN Junction, Depletion Region & Diode Rectification (`f8-pn-diode`, Grid `70x40`)**
    * *Core Phenomenon:* Joining P-type and N-type silicon causes majority carriers to diffuse and recombine across `x = 35`, uncovering a fixed $\ominus / \oplus$ space-charge dipole (**depletion region** $W_{\text{dep}}$) whose built-in electric field bends the energy bands ($qV_{bi}$) and creates a one-way current valve.
    * *Step 1 (`1. Diffusion & Uncovering the Depletion Dipole (0 V)`):* `2.2x` zoom on `{x0: 20, y0: 19, x1: 50, y1: 34}`, `spotlightRect: {x0: 25, y0: 23, x1: 45, y1: 30}`, `V = 0.0 V`, `warmupSteps: 120`. Layers: `freeElectrons: true, vacancies: true, electricField: true, voltageMap: true (rho mode)`.
    * *Step 2 (`2. Built-In Potential Hill & Band Bending (qV_bi)`):* `2.0x` zoom on diode bar, switches dock to **`1D Band & Potential Profile`**.
    * *Step 3 (`3. Forward Bias (+6 V): Collapsing the Depletion Zone`):* `1.0x` full circuit, `V = +6.0 V`, `freeElectrons: true, vacancies: true, currentDensity: true, electricField: true`.
    * *Step 4 (`4. Reverse Bias (-6 V): Widening the Depletion Barrier`):* `1.6x` zoom on diode, `V = -6.0 V`, `freeElectrons: true, vacancies: true, electricField: true, voltageMap: true (rho mode)`, Dock: `scope` in **`X-Y (I-V)` mode** with `Ghost Trace` (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L06` (`f7-silicon-temperature`), `L07` (`f7b-extrinsic-doping`), and `L08` (`f8-pn-diode`) on `70x40` grids (with `36x20` micro-zoom camera frames on the junction core), using `morphSceneCells` in `L07` and `warmupSteps: 120` in `L08` Step 1 so the equilibrium zero-bias depletion zone is immediately visible on load.
  * **Topology:** left-to-right linear rails (`ContactMinus` on the left, `ContactPlus` on the right, no bottom return loop), so electrons drift left to right under `V > 0` and the 1D Band Profile aligns with the bar.
  * **Targets (WebGPU only; each is a relation between live runs, never a stored value):**
    * `L06`: NTC thermal activation ratio $|I(T=0.65\text{ eV})| / \max(|I(T=0.25\text{ eV})|, 10^{-3}) \ge 5.0$.
    * `L07`: local charge neutrality $|\langle\rho\rangle| < 0.02$ after N-type and P-type `morphSceneCells` patches, with doped conductivity $\ge 3\times$ intrinsic baseline at $T = 0.25\text{ eV}$, asserted separately for N-type and P-type.
    * `L08`: diode rectification ratio $|I(+6\text{ V})| / \max(|I(-6\text{ V})|, 10^{-3}) \ge 8.0$ and depletion width expansion $W_{\text{dep}}(-6\text{ V}) / W_{\text{dep}}(0\text{ V}) \ge 1.6$, with $W_{\text{dep}}$ taken from the single depletion span containing the metallurgical junction and time-averaged over at least 200 steps.
  * **Where they are asserted (ADR-0021 Decision 10):** Tier 2 contracts, single-seed in `tests/gpu/lessons-tier2.test.ts` and 3-seed through `collectLessonContracts` (`tests/long/helpers/lessonContractsCollect.ts`) in `tests/long/lesson-contracts.test.ts`, the file `npm run test:long:rtx` runs. `tests/ui/lessons.test.ts` keeps the structural storyboard checks. A lesson test that claims a HUD-visible value asserts against `ProbeManager.latestValues`.
  * **Untrusted regime until `PHYS-3`:** the semiconductor bond model is untrusted (`docs/KNOWN-INCONSISTENCIES.md` §2.5). Today `L06` holds only `|I(0.65)| > 2 × |I(0.25)|`, `L07` is smoke-only, and `L08` holds the voltmeter bound and forward-over-reverse rectification. Apply this rule to each target:
    * It holds: it becomes a binding contract.
    * It is missed but its direction holds (the ratio is above 1): it becomes `it.fails` owned by `PHYS-3`, the callout claims only the measured behaviour, and a ladder note lists the lesson as a hold-back candidate under the `7A` release rule (no lesson ships with an `it.fails` contract).
    * Its direction fails (the phenomenon is absent or inverted): stop, set the phase `BLOCKED`, and wait for Elephant review.
    * Never lower a threshold.
  * **Measurement protocol:** every current target is the 3-seed mean (`scene.seed = 1, 2, 3`) of `|I|` over a 600-step window after at least 400 warmup steps, with the storyboard replayed to the step measured: `npm run measure -- --preset <id> --step <n> --seeds 1-3` (`--backend chrome` for the RTX). Shorter windows are dominated by start-up transients.
  * **No carried baselines:** the numbers this spec used to quote came from the retired solver and are dropped. `L07` P-type conduction and the `L08` $W_{\text{dep}}$ ratio were at risk then, so measure them before authoring.
  * **`L06` wording:** `thermoScale` in `src/webgpu/stages/bonds.ts` is a programmed ramp on the bath temperature, discontinuous at the `0.25 eV` floor (see `PHYS-3`). Until `PHYS-3` lands, callouts may say "conduction rises steeply with temperature" but must not say exponential or Boltzmann-activated.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 150 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase 6B, including the Measurement protocol and every `[Handoff Note]`) and implement **Phase 6B: Solid-State & PN Junction Storyboard Curriculum** (`L06`, `L07`, `L08`) in `src/ui/experiments.ts`, `src/ui/sessionController.ts` and `lessons/*.json`. Measure on `WebGPUEngine` only.

  1. Rebuild `f7-silicon-temperature`, `f7b-extrinsic-doping` (currently `32x20`) and `f8-pn-diode` as `70x40` left-to-right rails (nothing at `y < 14`). For `f8`, keep the junction core verbatim (`[25..45) x [23..30)` Silicon, stride-2 dopants, `fieldBoundary: 'absorbing'`, `junctionBarriers: true`) and re-route only the leads. Update coordinate-dependent tests, keeping every assertion's physical sign meaningful.
  2. Measure first, replaying each storyboard step with the Measurement protocol. Every temperature must be `>= 0.25 eV`. Record the table with `npm run ladder note 6B "<table>"`; it is evidence, never a test constant.
  3. Apply the untrusted-regime rule to each target, in the order the spec gives.
  4. Author the 4-step storyboards (`cameraRect`, `spotlightRect`, `cellPatches` for the L07 doping morphs, `warmupSteps` for L08 Step 1, band-profile transitions, Step 4 predictions; `shortLabel` on every step if `UX-1` has added it). Callouts describe only measured behaviour and follow the `L06` wording rule.
  5. Add the Tier 2 contracts: single-seed in `tests/gpu/lessons-tier2.test.ts`, 3-seed through `collectLessonContracts` in `tests/long/lesson-contracts.test.ts`. Update the `L06`–`L08` rows of `docs/KNOWN-INCONSISTENCIES.md` §2.5.
  6. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`, then `npm run ladder done 6B`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6B-1`:** Verify in `L08` Step 1 (`V = 0 V`) and Step 4 (`V = -6 V`) that the shaded depletion width $W_{\text{dep}}$ in `bandProfile.ts` visibly widens by $\ge 1.6\times$ when switching from `0 V` to `-6 V`.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: measurement is WebGPU only; targets move from tests/ui/lessons.test.ts to Tier 2 contracts (tests/gpu/lessons-tier2.test.ts and the collector behind tests/long/lesson-contracts.test.ts); baselines from the retired solver are dropped; gate gains timeout 20m npm run test:long:rtx. New untrusted-regime rule until PHYS-3: a target that holds is binding; one that is missed with its direction intact becomes it.fails owned by PHYS-3 and makes the lesson a hold-back candidate under the 7A release rule; one whose direction fails stops the phase. Folded 7 notes into the spec. Left for code-fit: the W_dep estimator on a GpuSnapshot. Needs its own code-fit pass and Goldfish review before handoff.


---

## Phase `6C`: Curriculum Block C — MOSFET (`Lesson L10`)

* **Phase ID:** `6C`
* **Status:** BLOCKED (6B, PHYS-3)
* **Depends On (Upstream):** `5A`–`5F`, `6B`, `PHYS-3`
* **Depended On By (Downstream):** `8.1`
* **Functional Description:**
  * **Scope (owner decision, 2026-11-10; rescoped by `GPU-ONLY-7`):** this phase ships only `L10` (MOSFET) and is **post-release** (v2.1, after `7A`, through `PHYS-3`). `L09` (BJT) and `L11` (JFET) are in Phase `8.1`. Measure on `WebGPUEngine` only. Nothing proves the device yet: the only evidence is a plumbing check in `tests/gpu/sessionController.test.ts` (gate pins reach the GPU and stay bounded), so Stage A is a feasibility check with a decision gate.
  * **Lesson `L10`: MOSFET — Insulated-Gate Field-Effect Transistor (`f9-mosfet-transistor`, Grid `70x40`)**
    * *Core Phenomenon:* How a voltage on an insulated `Metal` Gate (`I_G = 0.00 A`) projects an electric field across a thin `Insulator` oxide that repels holes and pulls a thin **N-type inversion layer** of mobile electrons to the semiconductor surface, connecting Source and Drain.
    * *Step 1 (`1. Normally-Off Blocking State (V_GS = 0 V)`):* `2.0x` zoom on `N+ Source | P-Body | N+ Drain` beneath `Insulator` gate oxide (`V_DS = +6.0 V, V_GS = 0.0 V`), Dock: `band`.
    * *Step 2 (`2. Capacitive Field & Hole Depletion Beneath the Oxide (V_GS = +2.0 V)`):* `2.6x` zoom on Gate-Oxide-Body interface, `V_GS = +2.0 V`, `surfaceCharge: true, electricField: true, vacancies: true`.
    * *Step 3 (`3. Surface Inversion & Channel Conduction (V_GS = +4.5 V)`):* `2.2x` zoom, `V_GS = +4.5 V`, `freeElectrons: true, vacancies: true, currentDensity: true, electricField: true`, Dock: `scope` (`yt`).
    * *Step 4 (`4. MOSFET I-V Output Characteristics`):* `1.0x`, Dock: `scope` in **`X-Y (I-V)` mode** (`showPrediction: true`).
* **Architectural / Design Description:**
  * **Stage A — feasibility, before any storyboard:** on the existing `f9-mosfet-transistor` preset (`70x40`), with 3 seeds and 400 warmup + 600 window steps per gate voltage, prove $I_{DS}(V_{GS}=+4.5\text{ V}) / \max(I_{DS}(V_{GS}=0\text{ V}), 10^{-3}) \ge 5.0$ with insulated-gate leakage $|I_G| < 0.01\text{ A}$. If it fails on the post-`PHYS-3` physics, record the measurements, set the phase `BLOCKED` and stop for Elephant review. Geometry may change; material and world constants may not.
  * **Stage B — storyboard:** populate `steps: LessonStep[]` for `L10` on the verified geometry, add its row to `docs/CURRICULUM-GEOMETRIES.md` (created by `6.0`), and configure `#group-gate-voltage` (`#label-gate-voltage`, `min`, `max`, `step`) for the lesson. The range covers `0 V` to at least `+4.5 V`; the earlier spec gave both `[0, 5]` and `[0, 6]`, so the code-fit pass picks one.
  * **Topology:** Source (`ContactMinus`) on the left, Gate in the centre, Drain (`ContactPlus`) on the right.
  * **Tests:** the Stage A relation as a Tier 2 contract, single-seed in `tests/gpu/lessons-tier2.test.ts` and 3-seed through `collectLessonContracts` in `tests/long/lesson-contracts.test.ts`. It is binding, with no `it.fails`: this phase runs after `PHYS-3`, which makes the semiconductor regime trusted.
  * **Prefab:** the `mosfet` entry of `#stamp-select` (`src/ui/painter.ts`) matches the verified lesson geometry.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase 6C, including every `[Handoff Note]`) and implement **Phase 6C: MOSFET Storyboard (`L10`)** in `src/ui/experiments.ts` and `lessons/*.json`. Measure on `WebGPUEngine` only.

  1. Stage A: measure `f9-mosfet-transistor` at `V_GS = 0 V` and `+4.5 V` on 3 seeds (`npm run measure`, `--backend chrome` for long runs) and record the table with `npm run ladder note 6C "<table>"`. Follow the Stage A decision gate.
  2. Stage B: author the 4-step storyboard with left-to-right topology, the `#group-gate-voltage` bounds, the probes (`I_DS`, `I_G`), the band / scope dock transitions, the Step 4 prediction, and `shortLabel` on every step if `UX-1` has added it. Callouts claim only measured behaviour.
  3. Make the `mosfet` prefab match the lesson geometry and add the `L10` row to `docs/CURRICULUM-GEOMETRIES.md`.
  4. Add the Tier 2 contracts in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`, and update the `L10` row of `docs/KNOWN-INCONSISTENCIES.md` §2.5.
  5. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`, then `npm run ladder done 6C`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6C-1`:** When `L10` is loaded, the `mosfet` prefab in `#stamp-select` matches the lesson's verified geometry, so students can stamp further transistors in Sandbox Mode. The `npn-bjt` and `jfet` prefabs belong to `8.1`.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: prompt rewritten in full for L10 (MOSFET) only, post-release. Upstream no longer includes 6.0. Stage A is a GPU feasibility check on f9-mosfet-transistor with a decision gate; Stage B authors the storyboard; the contract is binding because the phase runs after PHYS-3. BJT and JFET prefabs and lessons are in 8.1. Folded 2 notes. Left for code-fit: how npm run measure sets V_GS, and the gate-voltage range (the old spec gave both [0, 5] and [0, 6]). Needs its own code-fit pass and Goldfish review before handoff.


---

## Phase `6D`: Curriculum Block D — RC Filters (`Lessons L12 – L13`)

* **Phase ID:** `6D`
* **Status:** BLOCKED (6.0, 6B, PHYS-0B)
* **Depends On (Upstream):** `5A`–`5F`, `6.0`, `6A`, `6B`, `PHYS-0B`
* **Depended On By (Downstream):** `7A`, `REL-0`
* **Functional Description:**
  * **Scope (owner decision, 2026-11-10; rescoped by `GPU-ONLY-7`):** this phase ships only `L12` and `L13` (passive RC filters) in v2.0, on the geometries `6.0` verified, after `PHYS-0B`. `L14` (flip-flop) and `L15` (astable multivibrator) are in Phase `8.1`. Measure on `WebGPUEngine` only.
  * **Lesson `L12`: RC Low-Pass Filter (`f10-rc-lowpass`, Grid `112x64`)**
    * *Core Phenomenon:* A series resistive constriction ($R$) followed by a shunt parallel-plate capacitor ($C$) passes slow DC / low-frequency AC signals to the output ($V_{\text{out}} \approx V_{\text{in}}$) while shunting rapid high-frequency AC fluctuations before the capacitor can charge ($V_{\text{out}} \to 0$).
    * *Step 1 (`1. Series R + Shunt C Topology & DC Pass-Through`):* `1.0x` on `112x64` (`DC mode, V = +8.0 V`), dual voltmeters `V_in` (cyan) and `V_out` (emerald), Dock: `scope` (`yt`).
    * *Step 2 (`2. Low-Frequency AC Passband (omega << 1/RC)`):* `1.0x`, sets PSU electrode via `electrodeOverrides` to slow AC sine wave (`mode: 'ac', acAmp: 8.0, acFreq: 0.04`), Dock: `scope` (`yt`).
    * *Step 3 (`3. High-Frequency AC Attenuation (omega >> 1/RC)`):* `1.4x` zoom on R-C node and capacitor, steps `acFreq` to `0.45` with `Ghost Trace` and `Peak/Min` badge active.
    * *Step 4 (`4. Interactive Corner Frequency Explorer`):* `1.0x` (`showPrediction: true`).
  * **Lesson `L13`: RC High-Pass Filter & Edge Detector (`f11-rc-highpass`, Grid `112x64`)**
    * *Core Phenomenon:* Placing the parallel-plate **capacitor in series** with the signal path and the **resistor in shunt** to the return rail blocks steady DC and slow waves while transmitting rapid voltage transitions ($dV_{\text{in}}/dt$) and high-frequency AC via displacement current.
    * *Step 1 (`1. Series Capacitor Blocks Steady DC`):* `1.0x` on `112x64` (`DC mode, V = +8.0 V, warmupSteps: 160`), dual voltmeters `V_in` (cyan) and `V_out` (emerald, across shunt resistor).
    * *Step 2 (`2. Edge Detection: Differentiating a Voltage Step`):* `1.2x` zoom, flips input polarity (`+8 V -> -8 V`) with `Ghost Trace` active.
    * *Step 3 (`3. High-Frequency AC Passband (omega >> 1/RC)`):* `1.0x`, switches source to fast AC (`mode: 'ac', acAmp: 8.0, acFreq: 0.45`).
    * *Step 4 (`4. Low-Frequency Roll-Off & Filter Comparison`):* `1.0x`, steps `acFreq` down to `0.04` with `Ghost Trace` active (`showPrediction: true`).
* **Architectural / Design Description:**
  * Populates `steps: LessonStep[]` for `L12` (`f10-rc-lowpass`) and `L13` (`f11-rc-highpass`) on `112x64`, using the dynamic grid presets from Phase `5B`, dual-voltmeter scope traces from Phase `5D`, `electrodeOverrides` from Phase `5E`, and the geometries in `docs/CURRICULUM-GEOMETRIES.md` (Phase `6.0`). The `6.0` scene builders move into `src/ui/experiments.ts`.
  * **Topology:** input / negative supply on the left, output / positive supply on the right.
  * **Targets (Tier 2 contracts; metal and dielectric are a trusted regime once `PHYS-0B` has landed, so they are binding):**
    * `L12` (`f10-rc-lowpass`): low-frequency passband gain $|V_{\text{out}}/V_{\text{in}}|_{\omega=0.04} \ge 0.70$ and high-frequency attenuation ratio $|V_{\text{out}}/V_{\text{in}}|_{\omega=0.04} / |V_{\text{out}}/V_{\text{in}}|_{\omega=0.45} \ge 3.0$.
    * `L13` (`f11-rc-highpass`): DC blocking $|V_{\text{out}}(\text{DC})| < 0.4\text{ V}$ after warmup and high-frequency transmission ratio $|V_{\text{out}}/V_{\text{in}}|_{\omega=0.45} / |V_{\text{out}}/V_{\text{in}}|_{\omega=0.04} \ge 3.0$.
    * Every capacitor meets the hardened `PHYS-0B` criteria at its storyboard voltages: at least 12,000 steps, `|I_DC| < 0.005 A`, no voltage sag, and breakdown margin `V_bd >= 2.5 x V_peak`.
  * **Where:** single-seed short versions in `tests/gpu/lessons-tier2.test.ts`, 3-seed versions through `collectLessonContracts` in `tests/long/lesson-contracts.test.ts`. Size every AC window from the drive period (at least 2 periods of the slow drive) and state the formula in the test.
  * **Gate time:** no command may run longer than 20 minutes. If the added windows push `npm run test:long:rtx` past that, split them into a named subset; never shorten a window to fit.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 180 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase 6D, including every `[Handoff Note]`) and implement **Phase 6D: RC Filter Storyboards** (`L12` RC low-pass, `L13` RC high-pass) on `112x64` grids in `src/ui/experiments.ts` and `lessons/*.json`. Measure on `WebGPUEngine` only.

  1. Start from the `6.0` geometries in `docs/CURRICULUM-GEOMETRIES.md` and move their scene builders into `src/ui/experiments.ts`. Re-measure the `6.0` relations on the registered presets (`npm run measure -- --preset <id> --step <n> --seeds 1-3 --backend chrome`) and record the table with `npm run ladder note 6D "<table>"`.
  2. Validate every capacitor with the hardened `PHYS-0B` criteria at its storyboard voltages.
  3. Author the 4-step storyboards: `electrodeOverrides` for the low/high AC sweeps, dual-voltmeter scope traces (`V_in` / `V_out`), Step 4 predictions, and `shortLabel` on every step if `UX-1` has added it. Callouts claim only measured behaviour.
  4. Add the Tier 2 contracts in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`, the structural storyboard checks in `tests/ui/experiments.test.ts`, and the `L12` / `L13` rows of `docs/KNOWN-INCONSISTENCIES.md` §2.5.
  5. Do the Checkpoint 6D-1 walkthrough at 1920×1080 on a clean `127.0.0.1` origin (`npm run browser:up` and `npm run browser:down` once `TOOLS-4` has landed, otherwise `node scripts/cdp-visual-check.mjs --session intel`), confirming callouts never cover active circuit branches. Record screenshot paths via `npm run ladder note 6D "<text>"`.
  6. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`, then `npm run ladder done 6D`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6D-1`:** After completing Phase `6D`, run a browser walkthrough of every lesson shipped in v2.0 (`L01`–`L08`, `L12`, `L13`, minus any lesson held back under the `7A` release rule) at `1920x1080` to verify that every step's callout cards obey `protectRects` avoidance and never obscure active circuit branches.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: prompt rewritten in full for L12 and L13 only. Targets are binding Tier 2 contracts (metal and dielectric are trusted after PHYS-0B); 6.0 scene builders move into src/ui/experiments.ts; AC windows are sized from the drive period; gate is timeout 20m npm run test:long:rtx, split into named subsets if the added windows exceed 20 minutes. Checkpoint 6D-1 now covers the lessons shipped in v2.0. Folded 2 notes. Needs its own code-fit pass and Goldfish review before handoff.


---

# PART III: Phase PHYS — First-Principles Magic-Number Elimination & Solver De-Calibration (`PHYS-1` – `PHYS-3`)

## Phase `VER-5F`: Voltmeter Verification Hardening — Analytical Oracles, Result Slots & Parity Pins

* **Phase ID:** `VER-5F`
* **Status:** DONE
* **Depends On (Upstream):** `5F`, `HOTFIX-1`
* **Depended On By (Downstream):** `FIX-5F`, `7A`
* **Functional Description:**
  * **Problem (Elephant audit, November 2026):** the `5F` tests cannot see which voltmeter branch runs, which lead a reading used, whether off-node leads interpolate correctly, or which result slot a reading landed in. Eight faults (`docs/audits/VER-5F-mutants.json`, `M1`–`M8`) survive them, including a wrong result slot and a loss of y interpolation in `samplePhi`.
  * **Deliverable:** analytical tests that kill all eight mutants, and target-oracle pins for two real CPU/GPU bugs (`B1`, `B2`), which `FIX-5F` then fixes. This phase changes tests only. No user-visible behavior changes.
  * **Hard scope:** `src/` is final-state read-only; `git diff -- src/` must be empty at completion. Writable: `tests/`, plus `mutatedSnippet` repairs in the spec under the repair rule below.
* **Architectural / Design Description:**
  * **Anti-reward-hacking contract:** widening a tolerance, reducing step counts, omitting a non-zero companion on a zero-valued assertion, or changing an expected value to match broken output is forbidden.
  * **`INVALID` mutant repair rule:** if `npm run mutation:baseline` flags a mutant `INVALID` because of a minor TypeScript or WGSL syntax or type mismatch in `mutatedSnippet`, you may fix only that syntax or type signature in `docs/audits/VER-5F-mutants.json`, so it still compiles as the same numerical fault.
  * **Oracle dispute / real bug escalation:** if a new analytical test fails against unmutated `src/`, do not weaken it and do not edit `src/`. Decide whether the discrepancy is a constant or stagger offset in this spec or a real solver bug, log both numerical values, mark the test `.fails` with the diagnostic in a comment, and record it with `npm run ladder note VER-5F "<text>"` for a dedicated bug-fix phase. An `it.fails` test cannot produce `KILLED`, so if that test is the only kill for one of `M1`–`M8`, also set the phase `BLOCKED` and stop.
  * **Target test files:** new tests go into the existing files `tests/sim/voltmeterCalibration.test.ts` (C cases, CPU `B` pins) and `tests/gpu/thermostat.test.ts` (G cases, GPU `B` cases). The runner marks a missing `targetTest` `INVALID`, so do not add new files for these. The runner runs only each mutant's `targetTest`, so a kill must come from that file.
  * **Shared fixture (C1–C3, G1, G2, G4):** `createScene(37, 23, 5)` (74×46 cells and 75×47 nodes at `dx = 0.5`, stride `nx + 1 = 75`, not a workgroup multiple) with `ContactMinus` at `[3, 9) × [3, 20)`, `ContactPlus` at `[28, 34) × [3, 20)`, `source = { voltage: 4, on: true }`, on `CANONICAL_LESSON_WORLD`. Fields are written directly, so runs are deterministic with zero steps. Write `φ` on every node, including `i = nx` and `j = ny`, or `C3` and `G2` fail on clean `src/`. Set `scene.source` and `scene.switchOpen` before `new Engine`, because `setSource` and `setSwitchOpen` relax `φ` again. Write `Ex`, `Ey` and `φ` after `new Engine` and before `WebGPUEngine.create`, which is the only upload of `Ex` and `Ey`. Call `gpu.uploadPhi(cpu.grid.phi)` after `WebGPUEngine.create`. `C1` keeps the relaxed `φ`.
  * **GPU readback helper:** wrap `updateProbes` + `runDiagnostics` + `flushDiagnostics` in `device.pushErrorScope('validation')` and assert `await device.popErrorScope()` is `null`.
  * **Tolerances (derive each one in an inline comment):** `ε = 2^-23`. Closed-branch GPU: `8ε|φ|max + 2εL|∇φ|` (bilinear blend error plus `f32` lead-coordinate rounding), where `|φ|max` and `|∇φ|` are the largest absolute node value and gradient magnitude on the grid, and `L` is the probe's largest lead coordinate, not its length. Open-branch GPU: `8Nε|V|`, where `N` is the sample count. `G3` uses `N = 206`, the count `voltmeterSampleCount` gives for its length in `FIX-5F`, so its budget holds in both phases. CPU algebra: `1e-12`. The `B` table uses these budgets unless a cell states its own. On clean `src/` (Dawn, 2026-11-04) `G1`–`G4` measured errors of `1e-9`–`6e-7`, each inside its budget.
  * **Closed-form oracles.** Every expected value carries a non-zero companion on the same state. `I[f](x)` is 1D linear interpolation of node values at spacing `dx`.
    | Case | File | Setup | Assertion | Kills |
    | :--- | :--- | :--- | :--- | :--- |
    | `C1` | `voltmeterCalibration` | Fixture, `Ex = 0.5`, `Ey = -0.2`, leads `(4.3, 10.2)` → `(8.1, 12.6)`, both inside `ContactMinus` | `\|V\| < 1e-12` (not exact 0; the clean tree reads `1.1e-16`), companion `\|voltageBetween\| > 1` | `M1` |
    | `C2` | `voltmeterCalibration` | Fixture, `φ = -1.25 + 0.15x - 0.07y`, leads `(3.3, 4.6)` → `(20.85, 17.35)` | `V = 0.15Δx - 0.07Δy = 1.74` within `1e-12` | `M2` |
    | `C3` | `voltmeterCalibration` | Fixture, node values `φ = X(x) + Y(y)`, `X = 0.002x²`, `Y = -0.003y²`, leads `(10.1, 9.3)` → `(36.8, 22.7)` | `V = I[X](bx) + I[Y](by) - I[X](ax) - I[Y](ay)` within `1e-12`, `\|V\| > 1`. A linear field cannot be used: extrapolation is exact on it, so `M3` survives | `M2`, `M3` |
    | `G1` | `thermostat` | Fixture, linear `φ` from `C2`, voltmeters at slots 0 and 1: `(3.3, 4.6)` → `(20.85, 17.35)` and `(30.2, 19.9)` → `(1.1, 2.7)` | Each slot equals its own closed form, both `\|V\| > 1` | `M4`, `M5` |
    | `G2` | `thermostat` | `C3` on the GPU | Closed form within budget | `M5`, `M6` |
    | `G3` | `thermostat` | `createScene(37, 23, 5)`, no contacts, source off, `switchOpen = true` on both engines, `DEFAULT_WORLD`, `Ex = 0.4`, `Ey = -0.3`, `φ = 0.1x`, leads `(5.25, 6.75)` → `(29.5, 15.25)` | `V = -0.4Δx + 0.3Δy` on both engines, `\|V - 0.1Δx\| > 1`. A zero `φ` cannot be used: the inner fallback hides `M7` | `M7` |
    | `G4` | `thermostat` | Fixture, `φ = 1e-3·x`, leads `(12.25, 8.5)` → `(16.25, 8.5)` | `V = 0.004` within `8ε·0.037` | `M8` |
  * **`B` cases pin the target physics, never `cpu === gpu`.** The canonical contracts are in Phase `FIX-5F`. The left column uses `it`; the right column uses `it.fails` and is what `FIX-5F` flips. An `it.fails` block passes on any throw, including a failed dispatch, so each row shares one setup helper between its `it` and its `it.fails`. The `it` holds the companions and the `it.fails` holds the target assertion. `B1b` GPU also asserts probe 1 before probe 0 inside the `it.fails`, so the companion stays in that block after the flip.
    | Case | Setup | Passes today (`it`) | Fails today (`it.fails`) |
    | :--- | :--- | :--- | :--- |
    | `B1a` | `createScene(30, 18, 1)`, no contacts, `source = { voltage: 2, on: true }`, `DEFAULT_WORLD`, `Ex = 0.5`, `φ = 0`, leads `(10, 10)` → `(20, 10)` | CPU reads `-5` | GPU reads `-5` |
    | `B1b` | Same size, contacts at `[2, 6) × [4, 14)` and `[24, 28) × [4, 14)`, source off, `Ex = 0.5`, `φ = 0` for `x ≤ 21` and `0.2(x - 21)` above, probe 0 `(10, 10)` → `(20, 10)`, probe 1 `(22, 10)` → `(23, 10)` | CPU probe 0 `\|V\| < 1e-12` with `\|voltageBetween\| > 1`, CPU probe 1 `0.2`, GPU probe 1 `0.2` (zero-buffer companion) | GPU probe 0 `\|V\| < 1e-6` |
    | `B2` | `createScene(30, 18, 42)`, `switchOpen = true`, `DEFAULT_WORLD`, `Ex` on row-independent sawtooth `(i odd ? 1 : -1)·0.8 + 0.05`, leads `(10.1, 9.3)` → `(13.2, 9.3)`, no explicit `samples`, reference `voltageBetween(N = 200000)` | GPU within `1e-3` of reference, `\|reference\| > 0.01` | CPU within `1e-3` of reference |
  * **Static flaw fixes (same two files plus `tests/webgpu/diagnostics.test.ts`):**
    * `voltmeterCalibration.test.ts:21,49,77` use `Math.abs`, which hides the sign. Add a signed mean assertion for each preset, with the expected sign derived in a comment from electrode polarity and lead order.
    * `voltmeterCalibration.test.ts` f4 case has no lower bound, so `V_cap ≡ 0` passes. Add `meanLateAbsV > 2.8`, which is 0.8 × the lowest 3-seed mean (`3.50`, CPU only, 2026-11-04).
    * `voltmeterCalibration.test.ts:31` floor `> 0.5` on a 4 V source: replace it with `> 1.9`, which is 0.8 × the lowest 3-seed mean (`2.39`, CPU only, 2026-11-04). Re-measure both floors with `npm run measure -- --preset <id> --V 4 --seeds 1-3 --warm 600 --window 400 --probes <label>`. If a lowest mean has moved, apply the same rule and record old → new with `npm run ladder note VER-5F "<text>"`.
    * `thermostat.test.ts:425` compares against the same `samplePhi` call, and `:428` is one-sided. Keep the test, and add a two-sided check of `probeResults[0]` against `cpu.grid.electrodeVoltages[2] - cpu.grid.electrodeVoltages[1]`, within the closed-branch budget, with the companion that this difference exceeds 1. The test runs zero steps, so the startup ramp in `evaluateElectrodeVoltage` still applies: the pins are ±0.7 V and the reading is 1.4 V. Do not assert 4 V, which fails on clean `src/`.
    * `diagnostics.test.ts:286` zero-length voltmeter: add a non-zero companion from a second probe in the same dispatch.
    * `diagnostics.test.ts:79,441` tolerance `toBeCloseTo(…, 3)` is about 500× looser than `f32` allows: replace it with a derived budget.
  * **Do not touch:** `voltmeterCalibration.test.ts:87,89` (reverse-bias bounds; see the handoff note) and `:115` (flyback metric, owned by `PHYS-0`).
  * **Runner note:** `scripts/mutation-runner.mjs` classifies a failure as `INVALID` if its message matches a WebGPU error pattern such as `WGSL.*error`. Keep those words out of custom assertion messages, or a real kill reads as `INVALID`.
* **Prompt Metadata:**
  * **Model:** `Gemini 4 Argon or Gemini 3.1 Pro` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (the Worker Contract and Phase VER-5F) and implement **Phase VER-5F: Voltmeter Verification Hardening**.

  0. Follow the Worker Contract. Every `[Handoff Note]` in this phase is binding. `src/` must end unchanged. This phase changes no physics, so no `npm run measure` runs are needed except the floor measurement named in the phase. If you block, leave your work in place; never revert it.
  1. Baseline: run `npm run mutation:baseline -- docs/audits/VER-5F-mutants.json`. Require 0 `INVALID`, using the repair rule if needed. All eight should report `SURVIVED`; a mutant reported `KILLED` here is a surprise to record with `ladder note`.
  2. Harden: add `C1`–`C3`, `G1`–`G4`, the `B` cases exactly as tabulated, and the static flaw fixes. Each tolerance gets an inline derivation comment. Follow the oracle dispute protocol for any failure on unmutated `src/`.
  3. Standard gate: run `npm run ladder:validate && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`. Then commit `tests/` and any `docs/audits/VER-5F-mutants.json` repair, so the report's `gitHead` holds them.
  4. Kill proof: run `npm run mutation:hardened -- docs/audits/VER-5F-mutants.json`. Require 8/8 `KILLED` via assertion, 0 `INVALID`, 0 `SURVIVED`, and an empty `git status --porcelain -- src/`.
  5. Run `npm run ladder done VER-5F`, then `npm run graph:semantic`. Record any handoffs with `ladder note`, log friction in `docs/logs/WORKER-LOG.md`, and make the second commit from Worker Contract item 8.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `VER-5F-1`:** 8/8 `KILLED` in `docs/audits/VER-5F-mutation-report.json`, `B` cases present in both columns, `git diff -- src/` empty.
  * **[Handoff Note]:** Elephant audit (November 2026): the spec was dry-run in memory before writing. C1–C3 and G1–G4 pass on the clean tree and each kills its mutant; the seven `B` assertions behave as tabulated. Survival of M1, M4 and M5 was confirmed against the full GPU suite, and of M1–M3 against the full CPU suite. M2, M3 and M6–M8 were checked against the two core GPU files only. Neither `tsc` nor `wgsl-check` has run on the mutants; `mutation:baseline` is the first run that does.
  * **[Handoff Note]:** `voltmeterCalibration.test.ts:87,89` are looser than Checkpoint `5F-1` (`1.15 * |V_source|`) in reverse bias. Tightening them here would fail on clean `src/`, so the ruling is recorded on `PARITY-1` instead. Leave them unchanged.
  * **[Handoff Note]:** Elephant review (2026-11-04): `scripts/mutation-runner.mjs` and `ladder done` refuse a dirty `src/`, and the runner patches `src/` in place, so two rules apply to every mutation stage here and in `FIX-5F`. (1) Start clean: the `HOTFIX-1` prompt has no commit step, so confirm `git --no-optional-locks status --porcelain -- src/` is empty before prompt step 1. If `HOTFIX-1` changes are still uncommitted, record that with `ladder note`, set the phase `BLOCKED` and stop. (2) Run alone: the Recommended Execution Order runs `PARITY-1` beside this phase and `FIX-5F`, but no other agent may edit or test `src/` in this working tree during `mutation:baseline` or `mutation:hardened`. Its edits would trip the pre-flight check and its tests would run against a mutant. Use a quiet window, or a separate `git worktree` with its own `npm install`.
  * **[Handoff Note]:** Elephant update (2026-11-04): the Recommended Execution Order now puts `VER-5F` and `FIX-5F` after `UI-1` and `UX-2` and before `PARITY-1`, so no other phase is meant to overlap their mutation stages. The "Run alone" rule stands as the check. This phase and `FIX-5F` take one combined Goldfish review; each still runs in its own worker session.
  * **[Handoff Note]:** Combined Goldfish review 2026-11-04 resolved (spec above already edited to match), 0 blockers. FIX: G1-1 one tolerance definition and `N = 206` for `G3`, with `docs/audits/VER-5F-mutants.json` oracle text aligned; G1-2 floors from 0.8 × the lowest 3-seed mean; G2-1 75×47 nodes; G2-2 field write order; G5-1 `BLOCKED` if a sole-kill oracle fails; G6-1 shared helper and `B1b` companion. REJECT: the G1-1 option of accepting either bound; the G1-2 `:428` band around 4 V, because clean `src/` reads 1.4 V at zero steps; the G6-2 `rawResults[1]` evidence, because no test asserts it. The review's 8/8 `SURVIVED` and `KILLED` results were traced by hand, so `mutation:baseline` is still the first real run.
  * **[Handoff Note]:** From HOTFIX-1: main test suite restored to 68/68 green.
  * **[Handoff Note]:** Code-fit pass 2026-11-04: all eight mutant snippets match exactly once; every cited test line matches; floors re-measured unchanged (f1-wide-vs-narrow V_wire seed-min 2.3945, f4-capacitor V_cap seed-min 3.5033, CPU only). Mode changed to Normal because agy --mode auto is not available on this account. Enumerate, removed-behaviour, stale-input and round-trip items do not apply: this phase changes tests only.
  * **[Handoff Note]:** Elephant update (2026-11-05), superseding the order in the earlier note: this phase now runs before UX-2, and HOTFIX-2 and UI-1 are DONE. The drift audit of this phase is the first live test of four things, so check each one: the two-commit rule in Worker Contract item 8, the gitHead check on a phase's own mutation report, the pre-commit restamp of graphify-out/GRAPH_REPORT.md from a sandboxed commit, and a real finalized from npm run graph:semantic, which also picks up the WGSL_DEPOSIT and WGSL_BOND_HELPERS exports.

---

## Phase `FIX-5F`: Voltmeter Branch & Quadrature Parity — Canonical Closed-Switch Predicate & Shared Sample Count

* **Phase ID:** `FIX-5F`
* **Status:** DONE
* **Depends On (Upstream):** `VER-5F`
* **Depended On By (Downstream):** `PARITY-1`, `PHYS-0`, `7A`
* **Functional Description:**
  * **Problem (Elephant audit, November 2026):** the CPU and WebGPU voltmeters disagree in two ways, measured on Dawn:
    * **`B1`, branch predicate:** when `|Δφ|` is below the `evaluateProbe` threshold with the switch closed, the CPU falls back to `-∫E·dl` based on `engine.electrodes.length`, and the GPU based on `params.sourceOn`. With no electrodes and the source on, CPU reads `-5` and GPU `0`. With electrodes and the source off, CPU reads `0` and GPU `-5`.
    * **`B2`, quadrature:** on the open-switch branch the CPU uses `max(8, ceil(2L))` samples and `packProbeDefs` defaults to 200. On a sawtooth field the CPU reads `-0.031` and the GPU `-0.107`. On real `f5-inductor` the gap is `0.0062` against a `2.44` peak (CPU only), which is small but sits in the regime `PHYS-0` measures.
  * **Deliverable:** one canonical contract on both engines for each, so `PHYS-0` starts from parity.
* **Architectural / Design Description:**
  * **Canonical `B1` contract: the CPU predicate wins; change only the GPU.** With the switch closed, a voltmeter reads `Δφ` when `|Δφ|` exceeds the threshold or the scene has electrodes; otherwise it reads `-∫E·dl`. With the switch open it always reads `-∫E·dl`. Why:
    * `φ` relaxes every step on both engines whatever the source state (`Engine.stageAdvanceE`; `pinElectrodeNode` in `src/webgpu/stages/fields.ts` pins to 0 V when the source is off), so `sourceOn` carries no information about whether `φ` is valid. Do not move the CPU to `sourceOn`.
    * With electrodes and the source off, `φ` is the grounded Dirichlet solution, so 0 V is correct. Falling back to `∫E` there restores the longitudinal ratchet `5F` removed.
    * With no electrodes and `φ = 0`, `φ` carries no potential information, so `-∫E·dl` is the only honest reading. Returning 0 hides a real field.
  * **`B1` hook points:**
    * `src/webgpu/layout.ts`: add `SIM_FLAG_HAS_ELECTRODES` as bit 24 of the `SimParams._pad0` flag word (bits 0–23 are in use), an optional `hasElectrodes` field on `SimParamsValues`, set it in `packSimFlags`, and decode it in `unpackSimParams` the way `pumpReverseRegulation` is decoded. Update the bit-layout comment. No struct offset or size changes.
    * `src/webgpu/wgsl/common.ts`: add `paramHasElectrodes()` to `WGSL_GROUP0` beside `paramUsePinnedPhi()`.
    * `src/webgpu/state.ts`: set the field from `engine.pump.electrodes.length > 0` in the params built by `GpuState.create`, and from `pump.electrodes.length > 0` in `updatePumpContacts`, which already ends in `writeParams()` and is reached from `syncMorphedState`. That covers painting, morphing and lesson steps.
    * `src/webgpu/stages/thermostat.ts`: in `reduceDiagnostics`, replace only `params.sourceOn != 0u` in the inner closed-branch condition with `paramHasElectrodes()`. Leave the outer `params.switchOpen == 0u` gate and both `select` lines alone.
  * **Canonical `B2` contract: the GPU count wins, generalized; change only where the count comes from.** Add `voltmeterSampleCount(segmentLength) = max(200, ceil(8 * segmentLength))` to `src/sim/diagnostics.ts`. Use it in `evaluateProbe` (`src/ui/probes.ts`, voltmeter fallback) and in `packProbeDefs` (`src/webgpu/layout.ts`, voltmeter branch only). An explicit `p.samples` is still honoured. Ammeter sampling is out of scope. Why:
    * The GPU count already matches a 200000-sample reference; the CPU count does not.
    * A flat 200 under-resolves the largest grid (`L ≈ 161` sites gives `h ≈ 0.8`, above `dx = 0.5`); the `8L` term keeps `h ≤ dx / 4`.
    * It lives in `src/sim/` so both layers can import it inward.
  * **Tests:**
    * Flip exactly four `VER-5F` `it.fails` cases to `it`: `B1a` GPU and `B1b` GPU in `tests/gpu/thermostat.test.ts`, and `B2` CPU in both `tests/gpu/thermostat.test.ts` and `tests/sim/voltmeterCalibration.test.ts`. `VER-5F` pinned `B2` CPU in both files, so `npm test` guards it where CI has no GPU. These are the proof of this phase, and they already assert the target values.
    * Do not change `C1`–`C3` or `G1`–`G4`. `C1` runs with the source on, so it is outside the regime `B1` changes. `G3` is on the open branch, outside the `B1` predicate.
    * `tests/ui/probes.test.ts:304-344` spies pin the old voltmeter counts (`8`, `40`). Update those to the new rule (`200`, `200`), along with the voltmeter comments and the test title, and keep every numeric assertion. The ammeter counts stay. This is the only permitted change to an existing expected value.
    * Add a bit 24 round-trip test through `unpackSimParams(packSimParams(...))` to `tests/webgpu/layout.test.ts`. Add a test that `updatePumpContacts` clears the flag when the last electrode is removed to `tests/gpu/pump.test.ts`, beside `updatePumpContacts updates centroids and contact site buffers`, because `tests/webgpu/layout.test.ts` has no GPU device.
  * **Contracts:** update the `@invariants` headers of `probes.ts`, `thermostat.ts`, `layout.ts`, `common.ts`, `state.ts` and `diagnostics.ts`. In `diagnostics.ts`, also add `voltmeterSampleCount` to `@scope` and correct the stale `max(16, ceil(2 * L / dx))` count in the `voltageBetween` invariant. Then append `## Amendment (November 2026) — voltmeter branch predicate and sample count` to ADR-0017, citing `voltmeterSampleCount` and `paramHasElectrodes` by symbol rather than copying the numbers.
  * **Out of scope:** the `switchOpen` gate itself, moving `V_switch`, flyback targets and transit windows (all `PHYS-0`), and any physics stage.
* **Prompt Metadata:**
  * **Model:** `Gemini 4 Argon or Gemini 3.1 Pro` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (the Worker Contract and Phase FIX-5F) and implement **Phase FIX-5F: Voltmeter Branch & Quadrature Parity**.

  0. Follow the Worker Contract. Every `[Handoff Note]` in this phase is binding. Both contracts are already decided: the CPU predicate wins for `B1` and the shared `voltmeterSampleCount` rule wins for `B2`. Do not reopen them. If they cannot be met, record the measured values with `npm run ladder note FIX-5F "<text>"`, set the phase `BLOCKED` and stop, leaving your work in place; never revert it.
  1. Implement `B1` on the GPU only, using the flag bit, helper and hook points in the phase.
  2. Implement `B2` through `voltmeterSampleCount`, used by `evaluateProbe` and `packProbeDefs`.
  3. Flip the four named cases to `it`, update the `probes.test.ts` spy counts, and add the flag tests. Change no other expected value.
  4. Update the `@invariants` headers and amend ADR-0017. Run `npm run headers:audit` (0 errors).
  5. Run `npm run ladder:validate && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`. Commit, then run `npm run mutation:hardened -- docs/audits/VER-5F-mutants.json`, which needs a clean `src/` and must still report 8/8 `KILLED`.
  6. Run `npm run ladder done FIX-5F`, then `npm run graph:semantic`. Log friction in `docs/logs/WORKER-LOG.md`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `FIX-5F-1`:** All four flipped cases pass as `it`, and `mutation:hardened` on the `VER-5F` spec stays at 8/8 `KILLED`. No `M1`–`M8` snippet is edited by this phase, so the spec stays valid as a regression gate.
  * **Mutation Regression:** `VER-5F`
  * **[Handoff Note]:** Elephant audit (November 2026): both contracts were decided after reading the relaxation paths. The dry run of the `B` cases confirms the CPU side is correct for `B1` and the GPU side for `B2` today, which is why each fix touches one side only.
  * **[Handoff Note]:** Elephant review (2026-11-04) of snapshot finding F-2: prompt step 5 already orders the commit before `mutation:hardened`, so that order stands. Three additions. (1) The step 5 commit holds every `src/` and `tests/` change of this phase, and the run follows the "Run alone" rule in the `VER-5F` note. (2) `npm run ladder done FIX-5F` does not enforce the regression gate: `checkMutationGate` looks for `docs/audits/FIX-5F-mutants.json`, which does not exist, so it passes whatever the `VER-5F` report says. Before `ladder done`, read `docs/audits/VER-5F-mutation-report.json` and confirm `stages.hardened.counts` is KILLED 8, SURVIVED 0, INVALID 0, `srcTreeClean` is true, and `gitHead` equals `git rev-parse HEAD`. Otherwise record the values with `ladder note`, set the phase `BLOCKED` and stop. (3) The run rewrites that report after the commit, so commit the report with the ladder status change.
  * **[Handoff Note]:** Elephant update (2026-11-04), superseding item (2) of the F-2 note above: the `Mutation Regression` field in this section now makes `ladder done FIX-5F` enforce the gate. It refuses unless `docs/audits/VER-5F-mutation-report.json` passes the usual checks and `src/` and `tests/` match the report's `gitHead`, so a pre-fix report cannot pass. The manual read is no longer required. Items (1) and (3) stand, and a change to `src/` or `tests/` after the run means running `mutation:hardened` again.
  * **[Handoff Note]:** Elephant update (2026-11-04): `PARITY-1` now depends on this phase, so its baselines record the corrected voltmeters. Keep the `B1` and `B2` contracts stable for it, and hand it any behaviour change through `ladder note PARITY-1`. This phase runs in a new worker session, not the session that did `VER-5F`.
  * **[Handoff Note]:** Combined Goldfish review 2026-11-04 resolved (spec above already edited to match), 0 blockers. FIX: G3-1 decode bit 24 in `unpackSimParams`; G3-2 flag-clearing test goes in `tests/gpu/pump.test.ts`, not the `tests/gpu/state.test.ts` the review suggested, because the existing `updatePumpContacts` test is there; G3-3 line range, test title and `diagnostics.ts` header. G6-2: `G3` moves from 200 to 206 samples here, which its budget already covers, so no `G3` edit is needed.
  * **[Handoff Note]:** Code-fit pass 2026-11-04: bit 24 is free, and packSimFlags, paramUsePinnedPhi, updatePumpContacts, the thermostat.ts source-on condition, the packProbeDefs default of 200, the probes.test.ts spy counts of 8 and 40, and the diagnostics.ts stale count all match the spec. Mode changed to Normal. Rerun if VER-5F changes anything this phase cites.
  * **[Handoff Note]:** VER-5F DONE: 8/8 mutants KILLED in docs/audits/VER-5F-mutation-report.json. Target-oracle it.fails pins are in tests/sim/voltmeterCalibration.test.ts (B2 CPU target) and tests/gpu/thermostat.test.ts (B1a GPU target, B1b GPU target with probe 1 companion asserted before probe 0, B2 CPU target).
  * **[Handoff Note]:** Elephant audit of VER-5F (2026-11-05): the spec above now flips four cases, because B2 CPU is pinned in both test files. C1-C3, G1-G4, B cases and static fixes all match the spec, and the report's gitHead is dde1377. The earlier code-fit pass stands for src/ hook points: VER-5F changed no src/ file.
  * **[Handoff Note]:** FIX-5F DONE (gitHead dd6a291): (1) B1 closed-switch GPU voltmeter predicate in src/webgpu/stages/thermostat.ts (reduceDiagnostics) changed from params.sourceOn != 0u to paramHasElectrodes() (bit 24 of SimParams._pad0 via SIM_FLAG_HAS_ELECTRODES in src/webgpu/layout.ts, set in GpuState.create and updatePumpContacts in src/webgpu/state.ts); B1a GPU reading on no-contact source-on phi=0 changed 0 -> -5.0 V (matching CPU -5.0 V), and B1b GPU probe 0 reading on contact scene with source off changed -5.0 -> 0.0 V (matching CPU 0.0 V). (2) B2 shared quadrature sample count voltmeterSampleCount(L) = max(200, ceil(8 * L)) added to src/sim/diagnostics.ts and wired into evaluateProbe (src/ui/probes.ts, replacing max(8, ceil(2 * L))) and packProbeDefs (src/webgpu/layout.ts, replacing flat 200 default when p.samples is omitted); B2 CPU open-switch sawtooth reading on L=3.1 changed -0.03125 (8 samples) -> -0.10725 (200 samples, matching GPU and N=200000 reference within 1e-3); tests/ui/probes.test.ts:304-344 voltmeter spy sample counts updated 8 -> 200 (L=2.5) and 40 -> 200 (L=20). (3) Flipped 4 VER-5F it.fails pins to it; VER-5F hardened mutation regression gate passed 8/8 KILLED (0 SURVIVED, 0 INVALID).
  * **[Handoff Note]:** Elephant drift audit (2026-11-05): PASS. The four flips, the probes.test.ts spy counts and the two new flag tests are the only test changes. Report gitHead dd6a291 matched HEAD f2d0657 for src/ and tests/ before this audit, at 8/8 KILLED. Correction to the completion note: B2 CPU moved -0.0310 -> -0.1070 against a reference of -0.1070, not -0.03125 -> -0.10725. Measured with Dawn on identical state: B2 CPU -0.10699 / GPU -0.10699; a 171.8-site probe at 1375 samples reads -8.18848 / -8.18846; real f5-inductor V_switch through flyback agrees within 7e-7. syncMorphedState and uploadPhi keep hasElectrodes correct. Comment-only audit edits to src/ and tests/ follow; they need a mutation:hardened rerun after commit. Pre-flight for Antigravity: npm run graph:semantic, because ADR-0017 changed.

---

## Phase `PHYS-0`: Inductive Flyback Fidelity — Physical Switch Gap, Inner-Contact Flux Leak & Transit-Aware Flyback Metric

* **Phase ID:** `PHYS-0`
* **Status:** READY
* **Depends On (Upstream):** `5F`, `6A`, `PARITY-1`, `FIX-5F`, `PHYS-0C`
* **Depended On By (Downstream):** `PHYS-1`, `7A`, `REL-0`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** The `L05` (`f5-inductor`) lesson and Checkpoints `5F-1` / `PHYS-2-1` promise an open-switch flyback of at least $5 \cdot |V_{\text{source}}|$. That target has never been met.
  * **State on the GPU (`docs/KNOWN-INCONSISTENCIES.md` §2.4 and §2.5):** on the `8 V` storyboard replay the open-switch peak `|V_coil|` is about `2.39 V` (`0.30 × V_source`). The `L05` Tier 2 entry is a smoke check (`maxOpenVSwitch > 0.50 V`, `steadyClosedVSwitch < 0.50 V`) plus an `it.fails` for `peak |V_coil| > |V_source|`, in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`.
  * **Leads to re-establish in Stage A.** They were observed on the retired solver and cannot be reproduced there, so treat them as leads, not evidence:
    * Opening the switch did not interrupt the coil current, and core $B_z$ did not collapse. With no flux collapse there is no $-\partial_t B_z$ and therefore no Faraday kick.
    * The peak of `V_switch` arrived hundreds of steps after the opening instant: a slow approach to the open-circuit voltage, not an inductive spike.
    * Terminal to terminal, the open switch never held the DC source voltage within 800 steps.
    * The closed-switch coil current did not scale with voltage. It looked pump-limited rather than ohmic, which caps the stored energy $\tfrac12 L I^2$ through the `PHYS-2` pump constants.
    * A crossing counter across the switch and the `I_coil` ammeter disagreed by two orders of magnitude. Establish which one represents the series current before using either as the interruption metric.
  * **Root-cause hypotheses, to be confirmed or rejected in Stage A:**
    * **H1 — Leaky switch:** an open `Switch` is a finite energy offset (`effectiveOffset` in `src/sim/scene.ts` and its WGSL counterpart in `src/webgpu/stages/push.ts`), not an insulating gap. Electrons with enough energy cross it, so the switch cannot interrupt current and the gap voltage is capped near the barrier height.
    * **H2 — Window shorter than the physics:** at `c = 5` the 3-turn coil (about 320 wire sites) takes about 2,560 steps for one end-to-end transit, and the core-crossing coupling between turns (about 20 sites) takes about 160 steps. A window shorter than one inter-turn coupling time sees a transmission line ($V \approx I Z_0$), not a lumped inductor.
    * **H3 — Inner contact removes core flux:** the inner `ContactPlus` pad `[24..27) x [19..23)` touches the hollow core `[27..45) x [18..23)`. If electrode sites zero $B_z$ (Checkpoint `PHYS-0-1`), the pad acts as a flux-excluding slug on the core edge and lowers the effective inductance.
    * **H4 — Global switch-state gate:** `SetupGrid.setConductingSites` (`src/sim/setupGrid.ts`) marks every site non-conducting while `switchOpen` is true, and `couplePhiToE` (`src/webgpu/stages/fields.ts`) gates on `params.switchOpen == 0u`. This global gate was added in `d9e305b` to stop the longitudinal replenishment erasing the Faraday EMF. It violates Strict Operator Locality: opening one switch changes field coupling everywhere, which matters as soon as a scene holds two switches.
  * **Targets** (`WebGPUEngine`, 3-seed mean, terminal-to-terminal probe):
    * **`L05` (`f5-inductor`, Tier 2):**
      * **Interruption:** within 400 steps of opening, the net electron crossing rate through the switch cross-section falls below 5% of its closed-switch value.
      * **Flux collapse:** within 800 steps of opening, $|B_z|$ at the core centre falls to at most 50% of its closed-switch mean.
      * **Kick:** peak $|V_{\text{switch}}| \ge 2 \cdot |V_{\text{source}}|$ (floor), reached before the open-circuit settling time; the stretch goal is $5 \cdot |V_{\text{source}}|$. The existing `it.fails` (`peak |V_coil| > |V_source|`) becomes a passing contract.
    * **Causality control (Tier 1, no lesson preset):** the same protocol on an equal-wire-length bifilar hairpin gives a peak of at most $1.1 \cdot |V_{\text{source}}|$, which proves the kick comes from coil flux rather than from charge pile-up. The scene was `feasibility/cases/f5-inductor.ts`, deleted in `GPU-ONLY-6`; rebuild it in `tests/gpu/helpers/microScenes.ts` (`git show a456012^:feasibility/cases/f5-inductor.ts` has the geometry).
    * **Discrete Faraday law (Tier 1, oracle rank 2; unprototyped, so the code-fit pass prototypes it before it becomes a gate):** around a closed Yee loop enclosing a hollow core, $\oint \mathbf{E}\cdot d\mathbf{l} = -\Delta\Phi_B / \Delta t$ holds to `f32` rounding in the FDTD update. A coupling term that is not curl-free breaks it, and the residual measures by how much; that is the mechanism H4 was added to hide.
* **Architectural / Design Description:**
  * **Stage A — Diagnose before changing anything:** give `npm run measure` (`scripts/measure-core.ts`, browser-safe, `GpuSnapshot` reads only) the channels the GPU-only CLI lacks: a core $B_z$ sample, a crossing count through a cross-section, and per-step resolution for `--open-switch` (4 steps today). Log crossing current at the switch, core $B_z$, the terminal-to-terminal voltage and the in-switch voltage, at 6 V and 8 V, over at least 2,560 open-switch steps, on 3 seeds (`--backend chrome`). Run with no `src/` changes, record the H1–H4 outcomes with `npm run ladder note PHYS-0 "..."`, and keep the run as the regression harness by extending the `f5-inductor` open-switch transient of `collectLessonContracts` (`tests/long/helpers/lessonContractsCollect.ts`).
  * **Stage B — Fixes, applied one at a time with the Stage A harness re-run after each:**
    * **B1 Measurement (`src/ui/probes.ts`, `PROBE_TYPE_VOLTMETER` in `src/webgpu/stages/thermostat.ts`, the `f5-inductor` probes in `src/ui/experiments.ts`):** move `V_switch` to span terminal to terminal (from the Metal lead at `x ≈ 9.0` to the coil entrance at `x ≈ 13.0`), measure coil current with the channel Stage A showed to be the series current, and size every flyback test window from the computed transit times rather than hard-coded step counts.
    * **B2 Physical gap (`effectiveOffset` in `src/sim/scene.ts`; `effectiveOffset`, `transitionDeltaMat` and `crossMaterialBoundary` in `src/webgpu/stages/push.ts`):** treat an open `Switch` as an insulating gap that free electrons cannot enter, using the same rule as the `Vacuum`/`Insulator` boundary (field emission only above `workFunction`). This replaces the hard-coded offset. Electrons already inside switch sites when it opens keep their phase-space state and drift out under the local field; never snap or teleport them.
    * **B3 Locality (`SetupGrid.setConductingSites`, `couplePhiToE`):** replace the global gate with a local rule that excludes only open `Switch` sites and keeps the existing local opposing-EMF test in `couplePhiToE`. If the local rule damps the flyback again (the reason `d9e305b` added the global gate), keep the global gate, record it in `docs/KNOWN-INCONSISTENCIES.md`, and leave its removal to `PHYS-2`.
    * **B4 Geometry (`buildF5SpiralScene` in `src/ui/experiments.ts`, only if H3 is confirmed):** keep at least one Metal site between the inner `ContactPlus` and the hollow `Vacuum` core, and shrink the pad if needed. The core must stay hollow `Vacuum`. Keep the `70x40` grid and update the `L05` storyboard `cameraRect`/`targetCell` values if coordinates move.
  * **Out of scope / forbidden:** lumped $V = L\,dI/dt$ terms; clamping `phi`; damping total $\mathbf{E}$ toward $-\nabla\phi$; raising the switch barrier, `pumpRate`, `relaxCoupling`, `c` or `dt` as tuning knobs; changing the PSU pump constants or retiring the longitudinal replenishment (both `PHYS-2`).
  * **No switch open, no change:** B2 and B3 must leave every other lesson unchanged, so their new branches are predicated on open `Switch` sites only. Verify with `npm run test:gpu` and `timeout 20m npm run test:long:rtx`; where proof is needed, compare two live same-seed runs behind a temporary world flag (nothing is stored, ADR-0021 Decision 6).
  * **Stage C — Decision gate:**
    * **If all floor targets are met:** replace the `L05` smoke check and `it.fails` in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts` with the Targets, add the Tier 1 scenarios, and update the `L05` rows of `docs/KNOWN-INCONSISTENCIES.md` §2.4 and §2.5. Rewrite the `L05` callouts with the measured ratio. Append `## Amendment (<Month YYYY>)` sections to the ADRs that describe the switch model (`docs/adr/0006`, `0018`, `0019` — check which apply), and update the `@invariants` headers of every touched file.
    * **If a floor target cannot be met within the rules above:** do not tune. Record the measured values with `npm run ladder note PHYS-0 "..."`, still correct the `L05` callouts so they claim only measured behaviour, run `npm run ladder status-set PHYS-0 BLOCKED`, and stop for Elephant review. `L05` is then a hold-back candidate under the `7A` release rule.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase PHYS-0: Problem, State, Leads, Hypotheses, Targets, Stages A–C, Out of scope) and implement **Phase PHYS-0: Inductive Flyback Fidelity** for `f5-inductor` (`L05`). Measure on `WebGPUEngine` only.

  1. Stage A: add the measurement channels and run the diagnosis with NO `src/` changes. Record the H1–H4 verdicts and measured numbers via `npm run ladder note PHYS-0 "<text>"`.
  2. Stage B: apply B1, then B2, then B3, then B4 (B4 only if H3 is confirmed), re-running the Stage A harness after each and keeping only the changes that move the Targets without breaking another lesson. WGSL keeps explicit struct offset comments; validate shaders with `npm run test:gpu`.
  3. Stage C: follow the decision gate exactly. Never weaken a threshold, swap in an easier metric, or tune a constant to pass.
  4. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-0-1`:** Confirm in `src/webgpu/stages/fields.ts` whether equipotential contact sites zero `Bz` (H3).
  * **Checkpoint `PHYS-0-2`:** Run order. `PHYS-0C` lands first, because both phases edit the contact logic of `pushElectrons`; re-measure after it. This phase must land before any lesson puts more than one `Switch` in a scene, because the global gate (H4) would couple independent switches. No v2.0 lesson does.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: the evidence block measured on the retired solver became leads for Stage A; the GPU state is the 2.39 V peak at 8 V and the L05 it.fails. Hook points moved to the GPU (effectiveOffset, transitionDeltaMat and crossMaterialBoundary in stages/push.ts; couplePhiToE; SetupGrid.setConductingSites). Stage A adds core-Bz, crossing-count and per-step channels to npm run measure, because the GPU-only CLI has none. Targets: Tier 2 L05 interruption, flux collapse and kick; Tier 1 bifilar hairpin control rebuilt from git history; a Tier 1 discrete Faraday residual, unprototyped. Bit-for-bit wording replaced by predicate-only branches plus a live same-seed comparison. Status annotation corrected to BLOCKED (PHYS-0C). Folded 6 notes. Needs its own code-fit pass and Goldfish review before handoff.
  * **[Handoff Note]:** From the PHYS-0C code-fit, 2026-11-10: PHYS-0C no longer changes the Fermi force (that is PHYS-0D, post-release). It still edits the contact logic of pushElectrons (explicit flags for the localRho unsticking branches), removes the pump's minus-pad cap, and may make the damped-regime wall elastic (Stage D, behind a decision gate), which would change L05's closed-switch current. Re-measure Stage A after it lands.

---

## Phase `GPU-ONLY-1`: Standalone GPU Evaluators & Silent-Zero Test Guard

* **Phase ID:** `GPU-ONLY-1`
* **Status:** DONE
* **Depends On (Upstream):** `PARITY-1`
* **Depended On By (Downstream):** `GPU-ONLY-2`
* **Functional Description:**
  * **Problem:** `Engine.energy()` and `Engine.totalCharge()` are CPU-only, and `tests/gpu/` reaches them through `syncTo(cpu)`. ADR-0021 Decision 9 requires GPU evaluators before `src/sim/engine.ts` can go. WebGPU tests can also pass on an empty buffer: `pushErrorScope` appears in 2 of 19 `tests/gpu` test files, and the shared device helper does not apply it.
  * **Deliver `src/webgpu/evaluators.ts`:** pure TypeScript with `Float64` accumulation. `snapshotEnergy` (the six `Engine.energy()` terms plus `total`), `snapshotTotalCharge` and `snapshotMomentum` (electron and nuclear components kept separate) read `GpuSnapshot`. `poissonResidual` (the 9-point operator and right-hand side of `relaxPhiColor`) and `continuityResidual` (integer `rho`, `jx`, `jy` from `atomic<i32>` units) take plain arrays, because the integer values exist only in the `accum` buffer before `encodeConvert`, not in the snapshot.
  * **Deliver `tests/gpu/helpers/guard.ts`:** `withValidationScope(device, fn)` wraps `fn` in `pushErrorScope('validation')` and fails on any popped error; `expectPositiveNorm(label, values)` fails when a companion norm is not strictly positive. Signatures: `withValidationScope<T>(device: GPUDevice, fn: () => T | Promise<T>): Promise<T>`; `expectPositiveNorm(label: string, values: number | ArrayLike<number>): number`, which returns `max |v|` and fails unless it is finite and `> 0`.
  * **Rank 1 momentum target:** on a closed, neutral, undriven micro-scenario with no wall contact, `|dP_e + dP_n| <= N * dt * nActive * 9 * 2^-17 + N * sum(m|v|) * 2^-23` over `N = 100` `push`-only steps, with the budget below `0.1 * |dP_e|` so the check cannot pass on a weak reaction. The first term is the worst-case `FORCE_SCALE` rounding of nine core sites per active electron, and the second is `f32` velocity rounding. `|·|` is `Math.hypot`, and `sum(m|v|)` is taken at `t = N` over active electrons and all nuclei, the convention the recorded budget used.
  * **Rank 1 energy target:** `|e1 / e0 - 1| < 0.02` over 500 steps in a conducting box with the thermostat off, with `e0 > 0`, the budget `tests/gpu/engine.test.ts` already applies. `snapshotTotalCharge` is unchanged over the same run.
  * **Limits of `poissonResidual`:** it applies only to isolated Mehrstellen solves. Never call it on a stepped field, where incremental `phi` coupling and `jAlpha` apply (ADR-0021).
* **Architectural / Design Description:**
  * `src/webgpu/evaluators.ts` imports `slotAnchor` from `src/sim/bonds.ts`, `ElectronBoundState` from `src/sim/particles.ts` and the `GpuSnapshot` type from `src/webgpu/state.ts`. It must not import `Engine`, and it must not import `coreInteraction` from `src/sim/forces.ts`, which is deleted in `GPU-ONLY-6`: port the core term inline, including `displacementOnly` and shielded handling. Compute `isShielded` as `!!(nuclei.contactShielded && nuclei.contactShielded[k])`.
  * Widen `slotAnchor` to the parameters `t: Pick<BondTopology, 'spotA' | 'spotB' | 'spotDir'>` and `n: { x: ArrayLike<number>; y: ArrayLike<number>; vx: ArrayLike<number>; vy: ArrayLike<number> }`, so a snapshot's `NucleusArrays` and a narrowed context can reach it. This changes types only, never behaviour, and every caller compiles unchanged.
  * **Exported surface:**
    ```ts
    export interface EvaluatorContext {
      world: WorldSettings;
      width: number;
      height: number;
      bonds: Pick<BondTopology, 'spotCount' | 'spotA' | 'spotB' | 'spotDir' | 'spotStiffness' | 'spotFreeingEnergy'>;
      siteToNucleus: Int32Array;
    }
    export interface SnapshotEnergy { kineticElectrons: number; kineticNuclei: number; nucleusSprings: number; bondPotential: number; corePotential: number; field: number; total: number }
    export interface SnapshotMomentum { pxElectrons: number; pyElectrons: number; pxNuclei: number; pyNuclei: number }
    export function snapshotEnergy(snap: GpuSnapshot, ctx: EvaluatorContext): SnapshotEnergy;
    export function snapshotTotalCharge(snap: GpuSnapshot): number;
    export function snapshotMomentum(snap: GpuSnapshot, ctx: EvaluatorContext): SnapshotMomentum;
    export function poissonResidual(phi: ArrayLike<number>, rho: ArrayLike<number>, nx: number, ny: number, dx: number, eps0: number, pinned?: ArrayLike<number>): number;
    export function continuityResidual(rho0: Int32Array, rho1: Int32Array, jx: Int32Array, jy: Int32Array, nx: number, ny: number): number;
    ```
    `SnapshotEnergy` is local because `EnergyBreakdown` leaves with `src/sim/engine.ts`. Both residuals return the maximum absolute node residual. `poissonResidual` is the unnormalised `relaxPhiColor` form over interior nodes, skipping `pinned[idx] > 0`. `continuityResidual` covers every node, with missing faces as 0, as in `tests/gpu/deposit.test.ts`. `jx` is indexed `j * nx + i`; `jy` and `rho` are indexed `j * (nx + 1) + i`. `accum` holds `jx`, `jy`, then `rho`.
  * The `originalSnippet` lines of `docs/audits/GPU-ONLY-1-mutants.json` are binding reference lines for `src/webgpu/evaluators.ts`. If a line must differ, change the spec in the same commit, record why with `npm run ladder note`, and keep the mutant's failure mode.
  * Pure cases live in `tests/webgpu/evaluators.test.ts`, which runs in `npm test` without Dawn. `tests/gpu/evaluators.test.ts` holds the Dawn cases and uses the new guard. Tests may build their starting state with `Engine` as setup only, until `GPU-ONLY-3` replaces it.
  * **Temporary port check (ADR-0021 Decision 9, owner ruling R1):** `tests/webgpu/evaluators-port.test.ts` compares `snapshotEnergy` term by term and `snapshotTotalCharge` with `Engine.energy()` and `Engine.totalCharge()` on the same static state, with no CPU stepping. Build the state with `packElectrons` / `unpackElectrons` and `packNuclei` / `unpackNuclei`, and perturb positions and velocities deterministically so all six terms are non-zero. Allow a relative error of `1e-6` for `f32` packing. Use only `mixedScene`, `metalBlockScene` or `loopWithSwitchScene`, and never import `src/ui/experiments.ts`: the preset names in the handoff note describe the earlier prototype only. Name the test temporary in its header; `GPU-ONLY-6` deletes it.
  * **Momentum micro-scenario:** 24×24 all-`Metal` box, `fieldBoundary = 'conducting'`, `{ heatExchangeRate: 0, nucleusSpring: 0, fermiPressure: 0 }`. Before `WebGPUEngine.create`, electrons with `Math.min(x, y, width - x, height - y) < 4` are made `Inactive` with zero velocity and moved to the box centre; the rest have velocity scaled by 0.25, which leaves `nActive = 256`. Zero `fieldEB` with `writeBuffer`, then run `gpu.runStages(['push'])` `N` times.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-1: Standalone GPU Evaluators & Silent-Zero Test Guard** according to this handoff file.

  1. Write `src/webgpu/evaluators.ts` with its `@module` header, using the reference lines in `docs/audits/GPU-ONLY-1-mutants.json`.
  2. Write `tests/gpu/helpers/guard.ts`, then the closed-form cases, the temporary port check and the Dawn cases. Give every zero target a strictly positive companion norm.
  3. Run `npm run headers:audit`, commit, run `npm run mutation:baseline -- docs/audits/GPU-ONLY-1-mutants.json`, harden the tests, commit, then run `npm run mutation:hardened -- docs/audits/GPU-ONLY-1-mutants.json`. No mutant may stay `SURVIVED` or `INVALID`.
  4. Record the measured momentum residual and budget, and the measured energy drift, with `npm run ladder note`. Never tune a budget to pass.
  5. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `npm run ladder done GPU-ONLY-1`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `GPU-ONLY-1-1`:** Mutation report passes, and the guard exists for `GPU-ONLY-3` to backfill.
  * **Goldfish Focus:** G2: check `GpuSnapshot`, `readSnapshot`, `slotAnchor`, `ElectronBoundState`, `BondTopology`, `packElectrons`, `unpackElectrons`, `packNuclei`, `unpackNuclei`, `runStages`, `Engine.energy`, `Engine.totalCharge`, `coreInteraction`, `relaxPhiColor` and the continuity indexing in `tests/gpu/deposit.test.ts`; `src/webgpu/evaluators.ts` does not exist yet, by design. G3: recompute every closed-form oracle in `docs/audits/GPU-ONLY-1-mutants.json`. Derive the momentum budget from the push stage: is the count of nine core sites per electron right, and does the budget still catch a broken reaction force? Is `poissonResidual` the same operator and sign as `relaxPhiColor`? Does the temporary port check stay within the single exception ADR-0021 allows? G4: confirm `targetTest` routes to the right Vitest config, and that M5's oracle kills it, given that it is equivalent in `full` mode.
  * **[Handoff Note]:** Code-fit pass 2026-11-06: evaluators prototyped in a disposable file with every mutant snippet present exactly once, and M12's snippet found once in `src/webgpu/layout.ts`. Six energy terms and total charge matched `Engine` on 4 scenes (`metalBlockScene`, `loopWithSwitchScene`, `f5-inductor`, `f8-pn-diode`), worst relative term error 4.8e-7. That prototype stepped the CPU 50 steps to populate terms, so the real test must perturb state deterministically instead. `GpuSnapshot` already holds `siteX`, `siteY`, `mass`, `charge`, `contactShielded` and `spots`; only `spotCount`, `spotStiffness`, `spotFreeingEnergy`, `spotA`, `spotB` and `spotDir` come from context. Momentum was measured on `llvmpipe`: with electrons clear of walls, `|dP| = 2.9e-5` against `|dP_e| = 5.4` and budget `0.136` at `N = 100`. At `N = 500` wall contact gives `|dP| = 3.1`, and a metal block in vacuum fails even at `N = 1`, because outer walls, material barriers and fields all exchange momentum. So `N` stays at 100 and the scene stays all-`Metal`. M5 is not equivalent only with a displaced nucleus in `displacementOnly`: unguarded 0.2957 against guarded 0, and equal in `full` mode.
  * **[Handoff Note]:** `M14` (stale `EvaluatorContext` after a cell morph) is deferred to `docs/audits/GPU-ONLY-2-mutants.json`, because plain-state morph arrives there. In this phase, `snapshotEnergy` throws when a bound electron's slot is at or above `2 * bonds.spotCount`.
  * **[Handoff Note]:** `schemaVersion: 2` in `docs/audits/GPU-ONLY-1-mutants.json` mirrors the mutation report's field. The runner reads `mutants` and ignores the rest of the spec file.
  * **[Handoff Note]:** Goldfish G1-1 Major FIX: added the exported surface; the residuals take plain arrays because integer values live in `accum`, not `GpuSnapshot`.
  * **[Handoff Note]:** Goldfish G2-1 Major FIX: `slotAnchor` widened to structural parameters, types only; all callers compile unchanged.
  * **[Handoff Note]:** Goldfish G1-2 Nit FIX: `|·|` is `Math.hypot`, `sum(m|v|)` is at `t = N`, and the margin test matches the recorded measurement.
  * **[Handoff Note]:** Goldfish G1-3 Nit FIX: guard signatures stated.
  * **[Handoff Note]:** Goldfish G2-2 Nit FIX: `isShielded` form stated.
  * **[Handoff Note]:** Goldfish G2-3 Nit REJECT: duplicate of G1-1.
  * **[Handoff Note]:** Goldfish G3-1 Nit FIX: port check limited to geometry-minimal scenes, with no `src/ui/experiments.ts` import.
  * **[Handoff Note]:** Goldfish G4-1 Nit FIX: `npm run headers:audit` added to step 3, before the commit that `mutation:hardened` pins.
  * **[Handoff Note]:** Goldfish G4-2 Nit REJECT: duplicate of G1-2.
  * **[Handoff Note]:** Goldfish G5-1 Nit REJECT: the pre-commit hook regenerates and stages `docs/generated/`.
  * **[Handoff Note]:** Code-fit pass 2026-11-06, after Goldfish: compiled the exported surface and widened `slotAnchor` in a disposable tree, whole project `tsc` clean, and `mutation-precheck` without `--reference` reported all 14 mutants `OK`. Budget inputs recovered from the original script: `nActive = 256`, `sum(m|v|) = 7684.3` at `t = N`, giving 0.1356.
  * **[Handoff Note]:** Worker 2026-11-06: Delivered src/webgpu/evaluators.ts (snapshotEnergy, snapshotTotalCharge, snapshotMomentum, poissonResidual, continuityResidual), widened slotAnchor structural types in src/sim/bonds.ts, added tests/gpu/helpers/guard.ts (withValidationScope, expectPositiveNorm), and added tests/webgpu/evaluators.test.ts, tests/webgpu/evaluators-port.test.ts, and tests/gpu/evaluators.test.ts. Measured Rank 1 momentum on 24x24 Metal box (N=100 push-only steps, nActive=256): |dP_total| = 0.000028695208752493883 <= budget = 0.13554906204637424 (sumMV = 7684.279462747114, |dP_e| = 5.434911808367993, budget < 0.1 * |dP_e| = 0.5434911808367993). Measured Rank 1 closed-box energy over 500 steps on metalBlockScene: e0 = 171.69745485878002, e1 = 171.21512626711495, |e1/e0 - 1| = 0.0028091772942224758 < 0.02, q0 = q1 = 0. Mutation audit (baseline & hardened): 14/14 KILLED, 0 SURVIVED, 0 INVALID.
  * **[Handoff Note]:** Elephant drift audit (2026-11-06): PASS. `complete_worker` passed all 4 gates. Every deliverable and threshold matches the spec, and `corePairEnergy` matches `Engine.energy()` branch by branch. Rerun here: typecheck, `headers:audit` (0 errors), `npm test` (1198 passed, 2 skipped), `bash scripts/test-gpu.sh` (173 passed), reproducing momentum 2.87e-5 <= 0.1355 and energy drift 0.0028 exactly. Remarks: a dead `depStage` in `tests/gpu/evaluators.test.ts` and a `4` material literal in the port test, both left because later phases rewrite or delete those files. `tests/` changed in the audit, so `mutation:hardened` was rerun.

---

## Phase `GPU-ONLY-2`: TypeScript Setup Layer Extraction

* **Phase ID:** `GPU-ONLY-2`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-1`
* **Depended On By (Downstream):** `GPU-ONLY-3`
* **Functional Description:**
  * **Problem:** `WebGPUEngine.create` and `GpuState` take a CPU `Engine`, and `morphSceneCells` mutates an `Engine`. Every GPU run therefore constructs the solver, and it cannot be deleted.
  * **Deliver a behaviour-preserving extraction:** a plain `SimState` built by `buildSimState(scene, world)`, `ElectronPump` usable without `Engine` as the electrode drive (contact geometry, `computeVoltages`, active terminals, contact shielding), a small simulation clock, `relaxDirichletPhi` and `depositCharge` on a plain `SetupGrid`, `morphSceneCells` on `SimState`, and `evaluatorContext(state)`.
  * `Engine` composes the extracted code and steps as before. `WebGPUEngine.create`, `GpuState.create`, `updatePumpContacts` and `syncMorphedState` take setup types, not `Engine`.
* **Architectural / Design Description:**
  * **`src/sim/` file and symbol split (ADR-0021 Decision 3):**
    * **Keep whole:** `materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng`.
    * **Split `deposit.ts`:** keep `depositCharge`; `depositCurrent`, `depositSegment` and `depositRibbonTransfer` go in `GPU-ONLY-6`.
    * **Split `poisson.ts`:** keep `relaxDirichletPhi` and `solvePoissonInit` as setup-only cold-start code on a plain potential grid; `gaussError` goes once nothing uses it.
    * **Split `pump.ts`:** keep `ContactSite` and the contact geometry in `ElectronPump`: `rebuild`, `syncFromScene`, `computeVoltages`, `updateActiveTerminals`, `syncContactShielded`. `apply` goes in `GPU-ONLY-6`, and `voltageBetween` is imported only for it.
    * **Split `diagnostics.ts`:** keep `voltmeterSampleCount` and the `Rect` type; every `Engine`-based sampler goes once `src/ui/probes.ts` reads GPU diagnostics.
    * **Delete whole in `GPU-ONLY-6`:** `engine`, `bondDynamics`, `forces`, `thermostat`, `field`.
  * **Hook points, prototyped at the code-fit pass:**
    * New `src/sim/setupGrid.ts`: `SetupGrid` takes the array fields, `sourceOn`, constructor sizing, `index*`, `setElectrodes` and `setConductingSites` from `FieldGrid`, because `field.ts` is deleted later. `FieldGrid extends SetupGrid` and keeps the private `prevE*` Mur buffers and everything else. `solvePoissonInit` and `relaxDirichletPhi` take `SetupGrid`; `depositCharge` takes `Pick<SetupGrid, 'dx' | 'nx' | 'ny' | 'rho' | 'indexRho'>`.
    * New `src/sim/simState.ts` exports `SimState`, `initSimState`, `buildSimState`, `syncElectrodes`, `refreshElectrodes` and `advanceClock`. The binding fields are `scene`, `world`, `rng`, `stability`, `grid`, `nuclei`, `electrons`, `bonds`, `siteToNucleus`, `pump`, `crossingCounters`, `time`, `stepCount` and `lastGateVoltage`.
    * `initSimState(scene, world, makeGrid)` holds the setup moved from the `Engine` constructor. `buildSimState` passes a `SetupGrid`; `Engine` passes a `FieldGrid`, keeps its private solver buffers and `freeThermoRng`, and declares `implements SimState`. That leaves every `WebGPUEngine.create(device, cpu)` caller compiling, so tests move to `buildSimState` in `GPU-ONLY-3`, not here. `lastGateVoltage` becomes public, and `Engine.refreshElectrodes` delegates.
    * `GpuState.create`, `uploadParticles`, `syncMorphedState`, `sourceEngine` and `WebGPUEngine.create` and `syncMorphedState` take `SimState`. `syncTo` and `applySnapshot` keep `Engine` until `GPU-ONLY-4B`. Replace the `usePinnedPhi` cast in `GpuState.create` with `false`: `Engine` has no such field, so it is always false today. Keep the `externalEx` and `externalEy` casts there unchanged: those fields do exist, `Engine` holds them privately, and `tests/gpu/push.test.ts` calls `setExternalField` before `create`. Optional fields on `SimState` would not compile against `Engine`'s private ones.
    * `ElectronPump` stays in `src/sim/pump.ts` as the electrode drive. `syncContactShielded` takes `Pick<SimState, 'nuclei' | 'world' | 'scene'>`; `apply` keeps `Engine` until `GPU-ONLY-6`. `voltmeterSampleCount` stays in `src/sim/diagnostics.ts`.
    * `morphSceneCells(state: SimState, patches)` calls `refreshElectrodes(state, false)`. UI clock writes such as `cpuEngine.time +=` stay until `GPU-ONLY-4A`.
    * `evaluatorContext(state: SimState): EvaluatorContext` goes in `src/webgpu/evaluators.ts`. Its `world` and `bonds` are getters on `state`, because a morph replaces `state.bonds`, so a context built before a morph stays correct.
  * **Tests:** `tests/sim/simState.test.ts` holds the oracles for `S3` to `S10` and `S12`, and `tests/webgpu/evaluators-morph.test.ts` holds `M14`. `S1` and `S2` rest on `tests/sim/engineStages.test.ts`, and `S11` on the existing slot check in `tests/sim/morph.test.ts`. The step-0 identity test is `tests/ui/setup-upload.test.ts`: it compares `packElectrons`, `packNuclei`, `packSpots`, `slotOccupant`, `ex`, `ey`, `bz`, `rho`, `phi` and `nodeElectrodeId` from `new Engine(preset.buildScene(), preset.worldOverrides)` and `buildSimState` with the same inputs. Both now share `initSimState`, so this test only guards the grid factory. The real regression guard is the unchanged hashes in `tests/sim/engineStages.test.ts`.
  * Give `src/sim/setupGrid.ts` and `src/sim/simState.ts` full headers, and update the headers of `src/sim/morph.ts`, `src/sim/poisson.ts`, `src/sim/field.ts` and `src/webgpu/evaluators.ts`, which name `engine` or `FieldGrid` today.
  * Keep `src/sim/` as the path; there is no `src/core/`.
  * The frozen solver's behaviour must not change. Moving code out of solver files is allowed by ADR-0021.
  * This is one phase on purpose: a half-extracted state, with `GpuState` split across `Engine` and `SimState`, is harder to verify than the whole move.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-2: TypeScript Setup Layer Extraction** according to this handoff file.

  1. Enumerate every `Engine` field read by `src/webgpu/state.ts` and `src/webgpu/engine.ts`, and map each to `SimState` or the electrode drive.
  2. Extract the setup code and make `Engine` compose it. Keep `tests/sim/engineStages.test.ts` golden hashes unchanged, and add no new golden values.
  3. Add a test that the initial GPU upload bytes from `buildSimState` equal those from the `Engine` path for every preset, at step 0 only.
  4. Move `WebGPUEngine.create` and `GpuState` onto setup types.
  5. Add `tests/sim/simState.test.ts` and `tests/webgpu/evaluators-morph.test.ts` with the oracles in `docs/audits/GPU-ONLY-2-mutants.json`, whose `originalSnippet` lines are binding reference lines. `S1`, `S2` and `S11` use existing tests.
  6. Run `npm run typecheck && npm run headers:audit && npm test && bash scripts/test-gpu.sh && npm run build`, commit, then run `npm run mutation:baseline -- docs/audits/GPU-ONLY-2-mutants.json`, harden the tests, commit, then run `npm run mutation:hardened -- docs/audits/GPU-ONLY-2-mutants.json` and `npm run mutation:hardened -- docs/audits/GPU-ONLY-1-mutants.json`. No mutant may stay `SURVIVED` or `INVALID`.
  7. Run `npm run ladder done GPU-ONLY-2`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** `GPU-ONLY-1`
  * **Checkpoint `GPU-ONLY-2-1`:** The mutation reports pass, and `Engine` composes `initSimState` with its state hashes unchanged.
  * **Goldfish Focus:** G2: check the hook points against `Engine`, `FieldGrid`, `GpuState.create`, `syncMorphedState`, `uploadParticles`, `morphSceneCells`, `ElectronPump`, `relaxDirichletPhi` and `depositCharge`; `src/sim/simState.ts` and `src/sim/setupGrid.ts` do not exist yet, by design. Is any `Engine` read in `src/webgpu/` or `src/sim/morph.ts` missing from `SimState`? G3: does the extraction change any behaviour, including RNG draw order and the `Engine` constructor's order of operations? G4: trace each mutant in `docs/audits/GPU-ONLY-2-mutants.json`; `S2` and `S1` rest on existing hashes, and `M14` must fail through an assertion, not a throw.
  * **[Handoff Note]:** `M14` is in `docs/audits/GPU-ONLY-2-mutants.json`: `evaluatorContext` keeps a context fresh after a cell morph, so evaluators never read stale spot tables. A stale context throws `RangeError` when a morph adds spots, so its test uses `expect(...).not.toThrow()`; a bare throw reports `INVALID`, not `KILLED`. Bound electrons start exactly on their anchors after a morph, so displace them before the snapshot, or `bondPotential` is 0.
  * **[Handoff Note]:** Step-0 upload byte identity is allowed by ADR-0021 Decision 6. Multi-step outputs are not.
  * **[Handoff Note]:** Upstream GPU-ONLY-1 interface: src/webgpu/evaluators.ts exports EvaluatorContext, SnapshotEnergy, SnapshotMomentum, snapshotEnergy, snapshotTotalCharge, snapshotMomentum, poissonResidual, and continuityResidual; slotAnchor in src/sim/bonds.ts accepts structural Pick<BondTopology, 'spotA' | 'spotB' | 'spotDir'> and { x, y, vx, vy } arrays; snapshotEnergy throws RangeError when a bound electron slot >= 2 * bonds.spotCount (ready for M14 stale-context morph test in GPU-ONLY-2).
  * **[Handoff Note]:** Code-fit pass 2026-11-06: prototyped the whole extraction in a disposable tree, with `Engine implements SimState`. Whole-project `tsc` clean, `vitest` passed except 2 failures from scaffolding or the `core.mjs` timestamp race fixed here, including `engineStages` hashes and step-0 identity on all 12 presets, and `bash scripts/test-gpu.sh` passed 173. The real mutation runner reported 13/13 KILLED. That run replaced an equivalent `S7` and fixed `M14`, which first reported `INVALID`. Enumerated the `engine.` reads in `src/webgpu/state.ts`, `src/webgpu/engine.ts` and `src/sim/morph.ts`, which missed the casted `externalEx` and `externalEy` reads that Goldfish G2-1 found; `refreshElectrodes` also needed `lastGateVoltage`.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G2-1, G2-2, G3-1, G3-2, G4-1, G5-1
  * **[Handoff Note]:** Elephant drift audit (2026-11-06): PASS. `complete_worker` passed all 4 gates and purged 12 tmp files. Every deliverable matches the spec; `Engine implements SimState<FieldGrid>` with a generic `SimState` is a harmless addition that keeps `Engine.grid` typed. The runtime import closure of `src/sim/simState.ts` holds no `engine`, `field`, `forces`, `bondDynamics` or `thermostat`. Golden hashes and existing tests are unchanged. Remarks: `usePinned = false` leaves dead branches in `GpuState.create`, and `GpuState` still names its parameter `engine`; both go when `GPU-ONLY-4B` removes `Engine` from `syncTo`. `tests/` changed in the audit, so `mutation:hardened` was rerun for both specs.

---

## Phase `GPU-ONLY-3`: Tier-1 First-Principles Micro-Scenarios & Stage Test Rewrite

* **Phase ID:** `GPU-ONLY-3`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-2`
* **Depended On By (Downstream):** `GPU-ONLY-4A`
* **Functional Description:**
  * **Problem:** 12 `tests/gpu` files and 3 `tests/webgpu` files import solver modules, and many compare against CPU results. Physics verification must move to the ADR-0021 Tier 1.
  * **Tier 1 scenarios, with zero dependency on lesson presets:** `vacuumBox`, `dirichletBox`, `uniformStrip` and `closedBox` in a shared `tests/gpu/helpers/microScenes.ts`.
  * **Rank 1:** energy, charge and momentum through `src/webgpu/evaluators.ts`, and integer continuity through `continuityResidual`. `F6.1` and `F6.2` port here; `F6.1` fails on the GPU (see Tests below).
  * **Rank 2:** D'Alembert wave propagation; harmonic Mehrstellen potentials through `poissonResidual`; cyclotron radius and frequency; uniform-field line integrals.
  * **Analytic sources ported onto `WebGPUEngine`:**
    * `tests/sim/voltmeterCalibration.test.ts`: `C1`, `C2`, `C3`, `B1a`, `B1b`, `B2`. Its 4 preset cases are not Tier 1: the `f1-wide-vs-narrow` and `f4-capacitor` bounds go to `GPU-ONLY-5`, and the `f8-pn-diode` and `f5-inductor` cases stay deferred.
    * `tests/sim/forces.test.ts`: `Boris gyration preserves speed and period`, `E×B drift`, `Boris pure E acceleration with zero B field`, `domain boundary always reflects regardless of velocity`. This is the cyclotron source: `tests/e2e/tier1-features.test.ts` has no cyclotron test.
    * `tests/e2e/tier1-features.test.ts`: `F1.1`, `F1.2`, `F6.1`, `F6.2`.
    * `tests/gpu/fields.test.ts`: the two Gaussian cases seed a 2D point pulse, which has no D'Alembert closed form. Restate them as a `y`-uniform plane pulse, which does.
  * **Fermi oracle (ADR-0021 Decision 7):** a deterministic stage test on a smooth synthetic `n(x, y)` and a same-seed ensemble test.
  * **Rank 3:** `2^p` self-convergence on smooth fields, stopping at the `f32` floor.
  * **Salvage from `feasibility/`, as Tier 1 relations with no stored numbers:** `F1` current scaling and `F2` arrival before charge drift, on `uniformStrip`.
  * **Retire:** `tests/gpu/parity.test.ts`, `tests/gpu/fermi-parity.test.ts` and the CPU comparison parts of the remaining stage tests. Every rewritten test uses `withValidationScope` and companion norms. The guard is in 3 of 20 `tests/gpu` files today, counting the two that call `pushErrorScope` directly.
  * **Hold `feasibility/gpu-parity.ts`.** It keeps 3 importers after `tests/gpu/parity.test.ts` goes: `scripts/measure.ts` and `tests/long/lesson-parity.test.ts` (`getAdapterString`), and `tests/long/feasibility-parity.test.ts` (`runGpuParity`). `GPU-ONLY-6` deletes it with `feasibility/**`.
* **Architectural / Design Description:**
  * **Engine imports:** no test in this phase imports `Engine` or calls `syncTo`, and starting state comes from `buildSimState`. Three named exceptions keep it:
    * `tests/webgpu/evaluators-port.test.ts` and `tests/ui/setup-upload.test.ts`, until `GPU-ONLY-6`.
    * New `tests/gpu/snapshot-engine.test.ts`, which takes the 2 `state.test.ts` cases `restores CPU engine with stateHash parity via applySnapshot round trip` and `applySnapshot throws if particle, slot, or field counts differ`. `applySnapshot` takes `Engine` until `GPU-ONLY-4B`, and `src/ui/app.ts` still calls it, so these two cases guard live code. `GPU-ONLY-4B` moves or deletes this file.
  * **`tests/gpu/helpers/microScenes.ts`, exact.** Each returns a `Scene` that the test passes to `buildSimState`, with no lesson import:
    * `vacuumBox(w, h, boundary: 'absorbing' | 'conducting' = 'conducting', seed = 1)`: `createScene(w, h, seed)` with `fieldBoundary = boundary`.
    * `dirichletBox(w, h, voltage, seed = 1)`: `ContactPlus` at `[1, 3) x [1, h - 1)`, `ContactMinus` at `[w - 3, w - 1) x [1, h - 1)`, `source = { voltage, on: true }`, `switchOpen = false`.
    * `closedBox(w, h, seed = 1)`: `Metal` at `[4, w - 4) x [4, h - 4)` with a vacuum margin, `fieldBoundary = 'conducting'`, no source. This is `makeMetalStripScene` in `tests/e2e/tier1-features.test.ts` plus the boundary `F6.1` sets; a full-box `Metal` fill changes the measured drift.
    * `uniformStrip(L, H, V, seed = 1)`: `createScene(L + 12, H + 8, seed)`, `Metal` at `[6, L + 6) x [4, H + 4)`, `ContactMinus` at `[2, 6)` and `ContactPlus` at `[L + 6, L + 10)` over the same `y` range, `source = { voltage: V, on: true }`, `switchOpen = false`. Its counter is `new CrossingCounter(6 + L / 2, 4, 6 + L / 2, 4 + H)`.
  * **`Engine` calls in the moved tests, and what replaces each:**
    * `setSource(v, on)` before `create`: set `state.scene.source`, then `syncElectrodes(state)`, which is all it does. After `create`: `gpu.setSource`. `setSwitchOpen` follows the same pattern with `scene.switchOpen`.
    * `addCrossingCounter(...)`: `state.crossingCounters.push(new CrossingCounter(...))` before `create`.
    * `setElectronOldPos`: a CPU-side buffer. Delete it, or pass old positions to `gpu.state.uploadParticles(state, old)` where the test needs a path.
    * `run`, `step`, `stageHalfB`, `stagePush`, `stageBondEvents`, `stageAdvanceE`, `stageThermostat`: delete. A test that needs a warmed state steps the GPU.
    * `energy`, `totalCharge`: `snapshotEnergy`, `snapshotTotalCharge` with `evaluatorContext(state)`.
    * `voltageBetween`: takes `FieldGrid`, so a `SetupGrid` does not compile. Use the closed form; `B2`'s reference is the exact integral of the piecewise-linear sawtooth, computed in the test.
    * `evaluateProbe`, `grid.samplePhi`, `grid.sampleE`: `src/ui/probes.ts` takes `Engine` until `GPU-ONLY-4A`, and `SetupGrid` has neither sampler. Delete the CPU side of each kept case and compare `diag.probeResults` with a closed form:
      * `voltmeter probe reduction ...`: closed branch `state.grid.electrodeVoltages[2] - state.grid.electrodeVoltages[1]`, measured 1.4 against 1.39999998, within the case's existing `closedPinBudget`; open branch `-(-1.5) * (18 - 6) = 18`, measured 18.
      * `G3`: drop `evaluateProbe(probe, cpu)`; the GPU reading against `expectedV = -7.15` stays.
      * `tests/webgpu/diagnostics.test.ts`: delete the 3 `shadow` engines. The ammeter value is covered by the prescribed-`J` case in `tests/gpu/thermostat.test.ts`; here `diag.counters[0]` compares with `snap.counters[0]` and a counted trajectory.
    * `ProbeManager.sample`, in `ammeter at 0.0 V with ProbeManager EMA smoothing`: pass `{ world: state.world } as unknown as Parameters<ProbeManager['sample']>[2]`, which imports no `Engine`. With a diagnostics frame, `sample` reads only `world.dt` and `evaluateProbe` returns `probeResults[i]` first. Prototyped: compiles, smoothed reading 0.017 under the 0.05 bound. `GPU-ONLY-4A` deletes the cast.
    * `gaussError` keeps working: it takes `SetupGrid`. Copy snapshot `ex`, `ey` and `rho` into `state.grid`, then call it. `AGENTS.md` §8 protects these Gauss assertions.
    * `GpuSnapshot.phi` is optional, so guard it before use; the prototype failed `tsc` on it.
    * `tests/gpu/helpers/round.ts`: move `roundEngineToF32` and its `import type { Engine }` into `tests/gpu/snapshot-engine.test.ts`, its only caller. `stateHash` hashes raw `f64` arrays, so deleting it fails the moved case. `maxAbsDiff` stays. `tests/gpu/thermostat.test.ts` takes `CANONICAL_LESSON_WORLD` from `src/sim/world.ts`, not `src/ui/experiments.ts`.
  * **`setExternalField`:** delete `(engine as unknown as { externalEx?: number })` and its `externalEy` twin in `GpuState.create`, leaving `externalEx: 0` and `externalEy: 0`, and call `gpu.setExternalField` after `create`. Non-test callers are clear: `src/ui/`, `scripts/`, `bench/` and `feasibility/gpu-parity.ts` never set it; only `feasibility/cases/f8-vacancy-drift.ts` does, on CPU only. The 4 `adversarial-limits` calls and 5 `push` calls with `(0, 0)` are no-ops, so delete them. The 4 `push` calls with a non-zero field need the move. Measured by removing the casts: `matches CPU push stage` fails in 3 cases, but `keeps all free electrons strictly inside conductor sites under high field and corner collisions` stays green with zero drive, so it must get `gpu.setExternalField(2.5, 2.5)` by hand.
  * **Per-file outcomes (case counts at the 2026-11-06 count):**

    | File | Cases | Outcome |
    | :--- | :--- | :--- |
    | `tests/gpu/parity.test.ts` | 1 | Retired. |
    | `tests/gpu/fermi-parity.test.ts` | 4 | The 2 static cases move to `tier1-fermi`; the 2 CPU parity cases become the Fermi oracle. File deleted. |
    | `tests/gpu/fields.test.ts` | 8 | The 2 pulse and 4 CPU-matching cases go to `tier1-fields` as oracles. The electrode-zeroing and circulation cases stay, on minimal `buildSimState` scenes. `maintains CPU-GPU parity ... across switch scene` retires with no switch-open replacement. See the oracle guardrails. |
    | `tests/gpu/push.test.ts` | 10 | The 3 `matches CPU push stage` cases and the CPU sides of the rest go. `tier1-particles` carries the oracles; edge, conductor-confinement and switch-barrier cases keep their GPU assertions. Each of the 2 `open switch reflects electrons` cases gets a comment marking it a temporary stage check owned by `PHYS-0`. |
    | `tests/gpu/engine.test.ts` | 6 | `deterministic full-step parity with CPU` retires. Charge, Gauss, energy, determinism, controls and materials stay on evaluators and live same-seed runs. |
    | `tests/gpu/deposit.test.ts` | 3 | CPU `depositCurrent` and `depositSegment` comparisons retire. Continuity stays. |
    | `tests/gpu/bonds.test.ts` | 7 | `stageBondEvents` comparisons become the assertions in the oracle guardrails. |
    | `tests/gpu/pump.test.ts` | 15 | Setup moves. `transfers one electron from ContactPlus to ContactMinus and measures voltage` seeds `state.grid.ex.fill(-0.1)` and `ey.fill(0)` before `create`, and compares `lastVMeas` with `-Ex * (plusCentroid.x - minusCentroid.x)`. On `loopWithSwitchScene(4)` the centroids are 8.5 and 12.5, so `V_meas = 0.4`, measured 0.4, below the `1 - 0.28` deadband with one transfer. A zero field reads 0 and lets `U2` survive. Harden `respects 5-step cooldown`: it checks only steps 0 and 5, so a 4-step cooldown passes. Assert no transfer after 4 `finishStep` passes and one after the 5th, which `U1` needs. |
    | `tests/gpu/thermostat.test.ts` | 19 | The CPU sides of `B1a`, `B1b` and `B2` retire. `G1`, `G2`, `B1a`, `B1b` and `B2` move to `tier1-probes`; `G3` and `G4` stay here. `ammeter ... matches CPU 5-slice` and `bandProfile matching CPU FieldGrid` use prescribed `J` and linear `phi`. |
    | `tests/gpu/adversarial-limits.test.ts` | 15 | Setup moves. `preserves open-switch symmetric +6.0 eV barrier` becomes the `energyOffset` step oracle in the oracle guardrails, and energy uses evaluators. |
    | `tests/gpu/state.test.ts` | 9 | Upload compares `SimState` arrays. 2 cases go to `snapshot-engine`. |
    | `tests/gpu/evaluators.test.ts` | 4 | Setup moves; assertions stay. |
    | `tests/gpu/renderer.test.ts` | 11 | Setup only. |
    | `tests/webgpu/diagnostics.test.ts` | 8 | `voltageBetween`, `regionTemperature` and `CrossingCounter` references become a prescribed field, prescribed zero-mean velocities with `T = sum(m |v - <v>|^2) / (2 (N - 1)) = (N / (N - 1)) m <v^2> / 2`, which is the `reduceDiagnostics` divisor, and a counted trajectory. |
    | `tests/webgpu/stages.test.ts` | 2 | Setup moves. |

    `tests/gpu/lesson-parity-smoke.test.ts` imports no solver module; it reaches `Engine` through `scripts/measure.ts --engine cpu`, and stays until that path goes.
  * **Oracle guardrails.** No new or rewritten test may lock in a heuristic a `PHYS-*` phase removes. Measured on `llvmpipe`:
    * **Barrier, `tests/gpu/adversarial-limits.test.ts`:** test the physical `energyOffset` step with `{ heatExchangeRate: 0, coreRepulsion: 0 }`, where `dampedWall` resolves to false, on `createScene(8, 6, 99)` with `Metal` at `[1, 4) x [1, 5)`, zeroed fields and one free electron at `(3.98, 3)`. Above threshold, `Metal` to `Insulator` (4.0 eV) gives `vn' = sign(vn) sqrt(vn^2 - 2 delta / m)`: `vx = 3` gives 1, and the electron crosses. Below threshold, elastic reflection: `Insulator` at `vx = 2.5` and `Vacuum` (6.0 eV) at `vx = 3` both give `-vx` and `x -> 2 xEdge - x`. Do not test transmission into `Vacuum`: it needs `v > sqrt(12)`, and `MAX_FREE_ELECTRON_SPEED` clamps to 3.4 first, so `vx = 3.6` reflects at -3.4. Never pin the conductor-to-P-doped `+6.0` in `transitionDelta` (`isPDopedSite`, `junctionBarriers`), which `PHYS-3` deletes.
    * **Bonds, `tests/gpu/bonds.test.ts`:** the 7 cases assert only what survives `PHYS-0B` and `PHYS-3`: direct `slot`, `bound` and `slotOccupant` transitions; `e.pos` unchanged to the bit across every bond event; total `P_e + P_n` from `snapshotMomentum` unchanged within `1e-4` across capture, hop and contact release; and lowest-index `atomicMin` arbitration. The companion differs by event. Capture and contact release use `expectPositiveNorm` on `|dP_e|`, measured 0.020 and 1.76, with `dP_total` 5.2e-7 and 6.5e-9. A hop changes no velocity outside the `dampedWall` saddle kick, so `dP_e = dP_n = 0` exactly: its companion is the `slot` transition plus `expectPositiveNorm` on `|P_e|`. The hop case stays on `dampedWall: false`; do not test the `vTarget` branch. Use the whole-system `snapshotMomentum`: contact release spreads recoil over several nuclei. A setup may sit well past a gate, but no assertion names or brackets `thermoScale`, the `0.25` or `0.65 * Ef` gates, the `vOut` floor, the `0.75` `hostStiffness`, the `1 + 12 * distSq^2` wall, `efScale = 0.55`, the `0.54` capture radius, `dotDv > -0.10`, the P-contact `0.01`, `0.05` and `0.08` release thresholds, or the `vTarget` saddle kick.
    * **Fields, `tests/gpu/fields.test.ts` and `tests/gpu/tier1-fields.test.ts`:** run on minimal `buildSimState` scenes, never `f5-inductor`. Test curl-free incremental coupling only: the circulation of `grad(phi - phiPrev)` is 0, so a seeded solenoidal loop keeps its circulation through `advanceE`, measured `2 = 4 dx`. Pin neither the `0.05` (`jAlpha`) replenishment, owned by `PHYS-1` and `PHYS-2`, nor the global `switchOpen` gate, owned by `PHYS-0`.
    * **Stage-bound mutants:** `U1` and `U2` guard the pre-`PHYS-2` pump, and `R1` to `R4` guard the current Sobel stencil. Both sets change in those phases, as their notes on `PHYS-2` and `PHYS-0C` say.
  * **New test files, with oracles prototyped in a disposable clone on `llvmpipe`:**
    * `tests/gpu/tier1-fields.test.ts`, 4.2 s:
      * **Plane pulse:** `vacuumBox(60, 8, 'conducting')`, `Bz = g(x)`, `Ey = sign * c * g(x)` on their own stagger, Gaussian `s = 2`, `x0 = 30`. `sign = +1` runs right. Budget: `1.2 * ct * dx^2 * 1.38 / (24 * s^3)`, the leading dispersion term, which gives 0.054 at `ct = 25` against 0.048 measured.
      * **Conducting image:** at `ct = 75`, `Bz` even and `Ey` odd by method of images, same budget, measured 0.103. Also seed `Ey = 1` on both `x` walls and assert 0 after one `advanceE`: `updateE` never writes wall edges, so a pulse alone cannot prove the wall.
      * **Mur:** the same pulse in an open box; `max |Bz| < 0.01` at `ct = 40`, measured 0.0029.
      * **Current source:** `dEx = -dt * Jx / eps0` and the `Ey` twin, to `1e-7`.
      * **Mehrstellen eigenmode:** `phi = sin(a i) sin(b j)`, `a = pi / nx`, `b = pi / ny`, `Lambda = 20 - 8 (cos a + cos b) - 4 cos a cos b`, `rho = Lambda eps0 phi / (6 dx^2)`. After 250 4-color sweeps on 8×8 sites, error below `1e-5`, measured `9.5e-7`.
      * **Harmonic box:** `dirichletBox(24, 16, 4)` with `{ coreRadius: 0.5, c: 5, dt: 0.02, coreRepulsion: 0 }` and 400 `advanceE`. After `gpu.setSource(4, true)`: pinned nodes read ±2 within `1e-6`, `poissonResidual` with `nodeElectrodeId` as `pinned` is below `1e-4`, `phi` is antisymmetric within `1e-4`, vacuum `Ex = -dphi/dx` within `1e-4` at node `(nx / 2 - 3, ny / 2)`, and one more `advanceE` at steady `phi` leaves `Ex` unchanged within `1e-5`.
    * `tests/gpu/tier1-particles.test.ts`, 1.6 s:
      * **Cyclotron:** `{ dt: 0.02, c: 5 }`, `B = 2.5`, one electron in `vacuumBox(16, 16)` with `{ coreRepulsion: 0, heatExchangeRate: 0 }`. Rotation per step `th = 2 atan(0.5 dt B)`, counter-clockwise; `v(n) = v0 (cos n th, sin n th)`; positions are `x0 + dt * sum v(k)`; at the quarter period `y - y0 = v0 / B` within `2 dt`; `| |v| - v0 | < 2e-6`.
      * **E×B:** `Ex = 0.1`, `Bz = 1`, electron at rest, 5 periods, through `gpu.setExternalField` after `create`: drift `-0.1` within `1e-3`.
      * **Pure E, `F1.1`, `F1.2`, domain wall:** exact to `f32`. Zero `ex`, `ey` and `bz` first; `solvePoissonInit` leaves fields near a block. Pure E uses `{ dt: 0.05, electronMass: 0.5 }`, `v = (1, -0.5)` and `gpu.setExternalField(2, 3)` after `create`: `v' = (0.8, -0.8)` within `1e-6`. `F1.1` and `F1.2` share one bounce on `createScene(12, 12, 2)` with `Metal` at `[4, 8) x [4, 8)` and `c: 10`: an electron at `(7.99, 6)`, `v = (1, 0.5)`, gives `vx -> -1` and `vy -> 0.5`, and `x = 2 * 8 - (7.99 + dt)` within `2e-6`. The overshoot must exceed `EDGE_EPS`, or the clamp hides `P7`, as the `F1.1` range check in `tests/e2e/tier1-features.test.ts` does.
      * **Stagger and deposit:** a linear `Ex` and `Bz` read at the off-node point `(5.3, 9.7)`, within `1e-5` and `1e-6`, and one electron at `fx = 0.25`, `fy = 0.75` depositing `sum(rho) dx^2 = -1` within `1e-5` with bilinear node weights within `1e-4`. Continuity alone misses a flipped charge sign.
    * `tests/gpu/tier1-fermi.test.ts`, 7.6 s. The WGSL force is `F = -K n grad n = +K (-rho) grad rho` toward lower `n`, with `n = -rho`, read as `dv / dt` after one `push` on 32 off-node electrons at rest. Deterministic setup: `vacuumBox(16, 16)` with `{ fermiPressure: 0.4, coreRepulsion: 0, heatExchangeRate: 0, dt: 0.01, c: 5 }`, `rho` at node `(i, j)` set to `-n(i dx, j dx)`, and electrons at `x = 3 + 10 * frac(k * 0.618034)`, `y = 3 + 10 * frac(k * 0.754877)`. Affine `n = 1.2 + 0.02 x + 0.01 y`, so `n > 1` everywhere with both gradients non-zero: below `1e-6`, measured `5.8e-8` on norm 0.014. Gaussian `n = 0.8 + 0.5 exp(-((x - 8)^2 + (y - 8)^2) / 8)`: error below `0.1 *` norm, and the `dx = 0.5` to `0.25` ratio above 3, measured 3.5. Ensemble: `vacuumBox(48, 24, 'conducting', seed)` with `{ fermiPressure: K, coreRepulsion: 0, heatExchangeRate: 0, c: 5, dt: 0.025 }`, 400 electrons at `x = 10 + 8 r`, `y = 12 + 3 (r - 0.5)` from `state.rng`, `v = (0.5, 0)`, `gpu.runStages(['deposit'])`, then 400 steps, 3 seeds: `sigma_y^2` at `K = 0.6` above `K = 0`, measured 1.65 to 1.85 against 0.82 to 0.88. Do not pin `MAX_FERMI_FORCE`: `PHYS-0C` removes that clamp.
    * `tests/gpu/tier1-probes.test.ts`: `C1` to `C3`, `B1a`, `B1b`, `B2`. `G1` is `C2` (linear `phi`) and `G2` is `C3` (separable quadratic), so those two move with `B1a`, `B1b` and `B2` from `tests/gpu/thermostat.test.ts`. `C1` has no GPU case yet: on `createVer5fCpuFixture`'s geometry, `buildSimState` with `CANONICAL_LESSON_WORLD`, `ex = 0.5` and `ey = -0.2`, leads `(4.3, 10.2)` to `(8.1, 12.6)` read below `1e-6`, measured `-6e-8`. Its companion is the same GPU probe after `gpu.setSwitchOpen(true)`, which reads `-int E.dl = -1.42`, measured -1.42, so it proves the field buffer is populated.
    * `tests/gpu/tier1-conservation.test.ts`: `F6.1` and `F6.2`, on evaluators, seeds and thresholds unchanged. `F6.1` (`closedBox(20, 20, 11)`, `heatExchangeRate: 0`, 2,000 steps, `< 0.02`) measures 0.0266, so it is `it.fails`, owner `PHYS-1` by operator ruling. Seeds 12 and 13 give 0.0192, and changing the seed to pass is forbidden. Drift is not monotonic: about -0.02 at step 250, about 0 at 1,000, then rising. `F6.2` (`closedBox(16, 16, 12)`, 100 steps, `< 0.05`) measures 0.0088, with kinetic 34.5 to 41.9 and field 7.9 to 12.4 as exchange companions.
    * `tests/gpu/tier1-convergence.test.ts`: space on the plane pulse in `vacuumBox(60, 4, 'conducting')` with `{ dx, c: 5, dt: 0.2 * dx / c }`, `s = 2`, `x0 = 15`, to `ct = 25`, at `dx = 0.5, 0.25, 0.125`: error 0.0443, 0.0108, 0.0027, ratios 4.09 and 4.02. Time on cyclotron phase with `B = 1` in `vacuumBox(16, 16)` with `{ dt, c: 5, coreRepulsion: 0, heatExchangeRate: 0 }` and `v = (1, 0)` to `T = 1`, `n = round(1 / dt)`, at `dt = 0.04` to `0.005`: ratios 3.98, 3.92, 4.05. `c: 5` is required, because `DEFAULT_WORLD.c = 10` fails `checkStability` at `dt = 0.04`. `dt = 0.0025` gives 5.5, past the `f32` floor, so stop at `0.005`. Assert each ratio in `[3.5, 4.5]`. The phase error is the closed form `|2 atan(dt / 2) n - n dt|`.
    * `tests/gpu/tier1-relations.test.ts`, about 60 s, on `uniformStrip` with `CANONICAL_LESSON_WORLD`. It stays here at 3 seeds: it runs only through `scripts/test-gpu.sh`, so the `npm test` 30 s per-file guideline in Worker Contract item 7 does not bind it:
      * **`F1`:** `uniformStrip(20, H, V, 1)` with its counter. `gpu.step(500)` with the source on, not `gpu.warmup`, then read `counters[0]`, `gpu.step(1000)`, read it again: `I = delta / 1000`. `I(4 V) / I(2 V)` at `H = 3` in `[1.6, 2.4]` passes, measured 1.84, and 2.02 on a 2,500-step run. `I(H = 6) / I(H = 3)` at `V = 2` in `[1.6, 2.4]` fails at every voltage tried (1.14 here; 1.13, 1.27, 1.35 at 1, 2, 4 V and 1.18 to 1.23 at `L = 40`, `H = 4`, `8` over 3 seeds), so it is `it.fails`, owner `PHYS-2`. `L` scaling is close: `I(40) / I(20)` is 0.58 to 0.60. This is the GPU check `docs/KNOWN-INCONSISTENCIES.md` asks for under the lesson replay row.
      * **`F2`:** `uniformStrip(40, 8, 4, seed)` with `scene.source.on = false`, seeds 1 to 3, 9 s each. `gpu.step(400)`, then take the near set: free electrons with `x` in `[6, 14)`. The far window is free electrons with `x` in `[36, 46)`. Pre-switch noise is 20 samples of mean far-window `vx`, 5 steps apart. Record near `x`, call `gpu.setSource(4, true)`, then take 40 samples 5 steps apart. Assert `tFar` (first sample above mean + 5 SD) is at most `5 L / c`, with mean near-contact displacement at most 1 site at `tFar`: the `F2` criteria. Measured `tFar` at most 0.5, 1.5, 0.5, sampling every 0.125, with displacement under 0.14. Do not assert `tFar >= L / c`: `L / c = 8`, and the full-domain potential solve in `advanceE` reaches the far end sooner.
  * Do not port the F1–F8 cases or `tests/e2e/tier*.test.ts` wholesale (ADR-0021 Decision 11). Port only analytic content.
  * A scenario that fails on real physics stays `it.fails` with an owning `PHYS-*` phase. Never adjust the oracle to match the GPU.
  * Run this phase before host decoupling: it shares no source files with `GPU-ONLY-4A`, but both edit tests widely, so they run in sequence.
  * **Mutation spec:** `docs/audits/GPU-ONLY-3-mutants.json` has 37 mutants across the 6 WGSL stages, `src/webgpu/wgsl/common.ts`, `src/webgpu/state.ts` and `src/webgpu/engine.ts`. `originalSnippet` lines are binding reference lines. In the disposable clone, the real runner against the prototype tests reported 37/37 `KILLED`, after 3 corrections: `F5` needs the seeded wall, `P7` became `specular-position` because `handleXCrossing` already reflects at the domain edge, and `U1` needs the boundary pair in the pump row.
  * The whole GPU suite with the prototypes and casts removed ran 191 tests in 196 s.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-3: Tier-1 First-Principles Micro-Scenarios & Stage Test Rewrite** according to this handoff file.

  1. List each existing assertion in the files named in the per-file outcomes, and map it to a kept, replaced or retired outcome for the Goldfish and drift audit.
  2. Build `tests/gpu/helpers/microScenes.ts`, then the new `tests/gpu/tier1-*.test.ts` files and `tests/gpu/snapshot-engine.test.ts`.
  3. Rewrite the stage tests onto `buildSimState` and evaluators, retire `tests/gpu/parity.test.ts` and `tests/gpu/fermi-parity.test.ts`, and remove the `externalEx` and `externalEy` casts from `GpuState.create`. In every touched test file, update the `@module` header, including the CPU parity clauses in `tests/webgpu/diagnostics.test.ts`, `tests/gpu/thermostat.test.ts` and `tests/gpu/evaluators.test.ts`, and remove unused solver imports such as `solvePoissonInit` in `tests/gpu/pump.test.ts`.
  4. Add the `F1` width and `F6.1` failures to `docs/KNOWN-INCONSISTENCIES.md`, each with its owning phase, and move `F1` from `PHYS-1` to `PHYS-2` in the Feasibility row so the two entries agree.
  5. Run `npm run typecheck && npm run headers:audit && npm test && bash scripts/test-gpu.sh && npm run build`, commit, then run `npm run mutation:baseline -- docs/audits/GPU-ONLY-3-mutants.json`, harden the tests, commit, then run `npm run mutation:hardened` on `docs/audits/GPU-ONLY-3-mutants.json`, `docs/audits/GPU-ONLY-1-mutants.json` and `docs/audits/GPU-ONLY-2-mutants.json`. No mutant may stay `SURVIVED` or `INVALID`.
  6. Run `npm run ladder done GPU-ONLY-3`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** `GPU-ONLY-1`, `GPU-ONLY-2`
  * **Checkpoint `GPU-ONLY-3-1`:** Every case in the per-file outcomes has its recorded outcome, no test outside the three named exceptions imports `Engine`, and the casts are gone from `GpuState.create`.
  * **Goldfish Focus:** G2: check the `Engine` replacement list and per-file outcomes against the tests; `tests/gpu/tier1-*.test.ts`, `tests/gpu/helpers/microScenes.ts` and `tests/gpu/snapshot-engine.test.ts` do not exist yet, by design. G3: are the closed forms right, including the dispersion budget, the Mehrstellen `Lambda`, Boris `th` and the Fermi force sign? Does any `it.fails` hide a test defect, not physics? Is `PHYS-1` the right owner for `F6.1`? G4: trace each mutant in `docs/audits/GPU-ONLY-3-mutants.json` to its oracle; `T1`, `T2`, `U1`, `U2`, `B1`, `D3`, `N1`, `N2`, `S1`, `S2` and `S3` target existing files that this phase rewrites, so check that the rewrite keeps the killing assertion.
  * **[Handoff Note]:** Upstream GPU-ONLY-2 interface: src/sim/setupGrid.ts exports SetupGrid; src/sim/simState.ts exports SimState, initSimState, buildSimState, syncElectrodes, refreshElectrodes, and advanceClock; Engine implements SimState<FieldGrid>; WebGPUEngine.create, GpuState.create, uploadParticles, syncMorphedState, and morphSceneCells accept SimState; src/webgpu/evaluators.ts exports evaluatorContext(state: SimState) with live world and bonds getters. `WebGPUEngine.create` already accepts `buildSimState` output, so moved tests need no adapter.
  * **[Handoff Note]:** Code-fit pass 2026-11-06: enumerated solver imports (12 tests/gpu, 3 tests/webgpu, plus the helpers/round.ts type import), Engine method use, setExternalField callers and gpu-parity.ts importers from the tree. Read every analytic source named. Prototyped every new oracle on llvmpipe in a disposable clone, with numbers and inputs recorded in Architectural; ran the real mutation runner there, 37/37 KILLED, after fixing 3 survivors. Removed the casts there and ran the whole GPU suite: 3 push parity cases fail and one case silently loses its drive, both stated above. Three findings changed the spec: 2D point pulses have no D'Alembert form, F6.1 fails at seed 11, and F1 width scaling fails. New exception: applySnapshot still takes Engine, so 2 state.test.ts cases move to snapshot-engine.
  * **[Handoff Note]:** Code-fit pass 2026-11-06, rerun after Goldfish: reused the disposable clone at d0135b6, with src/ unchanged since the first pass. Reran fields, particles and Fermi prototypes on the final microScenes signatures, 18 of 18 passing. Measured the energyOffset step, capture, hop and contact-release momentum, circulation, the pump seed, the C1 GPU companion, both voltmeter closed forms and the ProbeManager cast, which compiles under tsc. The spec carries each input and result. Guardrail corrections from measurement: transmission into Vacuum is unreachable under the 3.4 clamp, a hop has dP_e = 0 so its companion differs, and F1 width is not pump-limited (see PHYS-2).
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G1-6, G2-1, G2-3, G2-4, G2-5, G3-1, G3-2, G3-4, G4-1, G4-2, G4-3, G5-1, G5-2, G5-3; REJECT G2-2: Its voltmeterCalibration.test.ts line citations are wrong: live C2 is linear and C3 is the separable quadratic, so G1 to C2 and G2 to C3 were already right; the real ambiguity is fixed under G1-4.; REJECT G3-3: Operator ruling keeps F6.1 on PHYS-1 and F1 width on PHYS-2; measurement supports PHYS-2 for F1, the DEPOSIT_SNAP cause for F6.1 is inside seed spread and unproven, and the PHYS-1 note carries the diagnosis and a hand-off path to PHYS-2. Prompt step 4 moves F1 to PHYS-2 in the Feasibility row so the entries agree.
  * **[Handoff Note]:** Assertion mapping across 15 files: parity.test.ts (1 retired); fermi-parity.test.ts (2 static moved to tier1-fermi, 2 parity replaced by synthetic n(x,y) + 3-seed ensemble Fermi oracle in tier1-fermi, file deleted); fields.test.ts (4 CPU-matching + 2 Gaussian pulses replaced by D'Alembert plane pulse/image/Mur/current/Mehrstellen eigenmode/harmonic box in tier1-fields, 1 switch parity retired, 2 electrode-zeroing + circulation kept on buildSimState); push.test.ts (3 CPU push parity retired/replaced by tier1-particles, 7 boundary/shielding/switch cases kept on buildSimState with CPU side removed and setExternalField(2.5, 2.5) after create); engine.test.ts (1 CPU parity retired, 5 charge/Gauss/energy/determinism/controls/materials kept on buildSimState + evaluators); deposit.test.ts (CPU refGrid comparison retired, continuity + headroom + runStages kept on buildSimState); bonds.test.ts (7 cases rewritten on buildSimState asserting slot/bound/slotOccupant transitions, bit-exact e.pos, atomicMin arbitration, and snapshotMomentum conservation within 1e-4); pump.test.ts (15 cases on buildSimState, seeded ex=-0.1 for closed-form lastVMeas=0.4, 4-vs-5 step cooldown boundary pair); thermostat.test.ts (G1/G2/B1a/B1b/B2 moved to tier1-probes with CPU sides retired, 10 cases kept on buildSimState with closed-form J/phi/voltage); adversarial-limits.test.ts (15 cases on buildSimState, open-switch barrier replaced by physical energyOffset step oracle); state.test.ts (7 kept on buildSimState, 2 applySnapshot cases moved to snapshot-engine.test.ts); evaluators.test.ts (4 kept on buildSimState + evaluatorContext); renderer.test.ts (11 kept on buildSimState); diagnostics.test.ts (8 kept on buildSimState with prescribed field/velocities/trajectories and 0 shadow engines); stages.test.ts (2 kept on buildSimState).
  * **[Handoff Note]:** Elephant drift audit (2026-11-06): PASS, no drift; src/ and tests/gpu/ untouched, so all three reports stay valid. complete_worker passed all 4 gates. Hardened reports at f926011: GPU-ONLY-3 37/37, GPU-ONLY-1 14/14, GPU-ONLY-2 13/13 KILLED, 0 SURVIVED, 0 INVALID; semantic graph finalized. Reran typecheck, npm test (1227 passed, 2 skipped) and scripts/test-gpu.sh (176 passed). Ran both it.fails cases as plain tests in a disposable clone: each stops on its own assertion, F1 width 1.143 and F6.1 drift 0.02658, not on a validation error or timeout. Solver imports: only tests/gpu/snapshot-engine.test.ts and tests/webgpu/evaluators-port.test.ts; the tests/ui imports other than setup-upload belong to GPU-ONLY-4A. Case counts match the per-file table; thermostat's 19 was 11 kept plus 8 removed, since B1a, B1b and B2 each had 2 cases.

---

## Phase `GPU-ONLY-4A`: Session Decoupling, Live-State Lesson Patches & UI Test Migration

* **Phase ID:** `GPU-ONLY-4A`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-3`
* **Depended On By (Downstream):** `GPU-ONLY-4B`
* **Functional Description:**
  * **Problem:** `SimulationSession` and `SimulationController` hold a CPU `Engine` for clock, electrode drive, active terminals, morphing and probe sampling, and 5 `tests/ui` files and `tests/gpu/sessionController.test.ts` depend on that.
  * **Deliver:** the electrode drive, the clock, morphing and probe sampling in session and controller run through `SimState` and free functions. `src/ui/probes.ts`, `src/ui/bandProfile.ts`, `src/webgpu/engine.ts` and `src/webgpu/state.ts` import no `Engine`.
  * **`Engine` stays constructed in this phase.** `src/ui/app.ts` calls its methods until `GPU-ONLY-4B`, `scripts/measure.ts` likewise, and the headless CPU branch runs until `GPU-ONLY-6`. `Engine implements SimState<FieldGrid>`, so one object serves both: `buildEngine`, `session.engine` and `controller.cpuEngine` remain, and `GPU-ONLY-4B` swaps the construction. Gate: in `src/ui/sessionController.ts`, the only calls on an `Engine` method are `cpuEngine.step()` and `this.engine.run(...)` in the CPU branch.
  * **Folds `HOTFIX-3`:** a lesson step with `cellPatches` must keep the live particle state. Today `morphSceneCells` runs on the frozen setup particles and `syncMorphedState` uploads them over the GPU ones. Pull the live state into `session.state` with `gpuEngine.syncTo` first; the morph and upload stay as they are. The controller and browser paths become asynchronous for this. There is no other correct path once the CPU state is gone.
  * **Fixes a live defect on the way:** `applySnapshot` throws when `s.counters.length !== target.crossingCounters.length`, and `WebGPUEngine.updateProbes` sets `params.counterCount` from ammeter lines while `crossingCounters` stays empty. So `syncTo` throws in any session with an ammeter: measured on Dawn through the controller on `f1-materials-first-principles`, `Crossing counter count mismatch: snapshot has 1, target has 0`. `downloadCurrentJson` and the share button in `src/ui/app.ts` make the same call, so both should fail the same way; this was not run in a browser. Change the check to `s.counters.length < target.crossingCounters.length`. The restore loop already stops at the target's length.
  * **Acceptance for the fold:** after a patch, every particle outside the patched sites keeps its pre-patch position and velocity, compared between two live states. No stored numbers.
* **Architectural / Design Description:**
  * **`session.state` and `controller.state`:** add getters typed `SimState` that return `session.engine`. Session, controller and migrated tests read these; only the stated `Engine` holders keep `.engine` and `.cpuEngine`, so `GPU-ONLY-4B` changes one construction.
  * **Hook points in `src/ui/sessionController.ts`, and what replaces each. Each new function goes in `src/sim/simState.ts`, copied from the `Engine` method, and the `Engine` method delegates to it, as `refreshElectrodes` already does:**
    * `engine.setSource` and `cpuEngine.setSource`: `setSource(state, voltage, on)`, which sets `scene.source` and calls `syncElectrodes(state)`.
    * `setSwitchOpen`: `setSwitchOpen(state, open)`, same shape.
    * `setGateVoltage`: `setGateVoltage(state, volts)`, keeping all of it: `state.lastGateVoltage`, the `scene.electrodes` default, `mode = 'dc'` on the pump and scene configs, the push of a missing config, and `syncElectrodes`.
    * `getGateVoltage`, `hasInsulatedGate`: same names, reading `state.pump.electrodes`. `engine.electrodes` is `pump.electrodes`, including the `el` lookups in `applyLessonStep` step 5.
    * `syncWorldParams`: `syncWorldParams(state, world)`, which resolves the merged world and sets `grid.c`. Dropping `grid.c` would leave the host solve on the old light speed.
    * `setSurroundingsTemperature`: `state.world.surroundingsTemperature = T`.
    * `engine.refreshElectrodes(...)`: `refreshElectrodes(state, ...)`.
    * `cpuEngine.time +=` and `stepCount +=` in `advanceGpuFrame`, `singleStep` and `gpuWarmupFrame`: `advanceClock(state, steps)`.
    * `computeEffectivePSUVoltage`, `applyElectrodeConfigPatch`, `pushGpuElectrodeState`, `refreshGpuElectrodes` and the return type of `GpuWarmupHookContext.getCpuEngine`: take `SimState`. Keep the name `getCpuEngine` until `GPU-ONLY-4B`, because renaming it breaks the object literal in `src/ui/app.ts`. `src/ui/app.ts` passes its `Engine` unchanged, which compiles.
    * `updateMaterialParameters` (`bonds`, `nuclei`), `getCellTelemetry` (`grid`), `morphSceneCells(this.engine, ...)`, `syncMorphedState(this.engine)`, the `pump` lookup in `flipPolarity`, and the `time` and `evaluateProbe` read in the ghost-trace fallback of `applyLessonStep`: read `this.state`.
    * `buildEngine`: `new Engine` stays. Its `setSurroundingsTemperature` and `setGateVoltage` calls use the functions above; update the `buildEngine` line in the `src/ui/sessionController.ts` `@invariants`.
    * In the controller, `refreshProbeValues`, `rebuildEngines` (`WebGPUEngine.create`), `flipPolarity` (`refreshElectrodes`), `stepFrame`, `stepFrameSettled` and the `prevTime` read in `applyLessonStep`: read `this.state`. `this.simTime += ... world.dt` reads `this.state.world.dt`.
  * **Samplers:** move `samplePhi` and `sampleE` unchanged from `FieldGrid` in `src/sim/field.ts` to `SetupGrid` in `src/sim/setupGrid.ts`. `FieldGrid` inherits them, so the frozen solver's behaviour does not change. Widen `voltageBetween`, `lineCurrent`, `sampleJx` and `sampleJy` in `src/sim/diagnostics.ts` to `SetupGrid`. In `src/ui/probes.ts` add `type ProbeHost = Pick<SimState, 'scene' | 'world' | 'grid' | 'nuclei' | 'pump'>`, used by `evaluateProbe`, `ProbeManager.sample` and `refresh`, and read `engine.pump.electrodes.length` for `engine.electrodes.length`. `sampleBandProfile` takes `Pick<SimState, 'grid'>`. Without diagnostics these read the host state, as they do now. Prototyped in a disposable clone with `applySnapshot` and `syncTo` widened to `SimState`: `tsc` clean with `src/ui/app.ts` unchanged, 303 `tests/sim`, `tests/ui/probes`, `bandProfile` and `app` cases pass, and the `GPU-ONLY-1` to `3` spec snippets still match. `VER-5F` `M1` to `M3` target the moved samplers and report `SKIPPED` under `--reference`; no phase names that spec. `src/sim/field.ts` names both samplers in its `@scope`, so move them to the `src/sim/setupGrid.ts` `@scope`, and update the headers of `src/sim/simState.ts`, `src/sim/diagnostics.ts`, `src/ui/probes.ts` and `src/ui/bandProfile.ts` in the same step.
  * **`src/webgpu/`:** `applySnapshot` and `syncTo` take `SimState`, which removes `import type { Engine }` from `src/webgpu/engine.ts` and `src/webgpu/state.ts`. Then delete both `typeOnlyExcept` entries from `CONFIG.forbiddenImportRules` in `scripts/ladder.ts`. `tests/gpu/snapshot-engine.test.ts` and `feasibility/gpu-parity.ts` still pass an `Engine`, which compiles. In `src/webgpu/state.ts` change only `applySnapshot` and its counter check: `GpuState.create` keeps its parameter name `engine`, because `GPU-ONLY-3` mutants `S1` and `S3` quote `engine.grid`.
  * **Live-state lesson path:**
    * `SimulationSession.applyLessonStep` stays synchronous: `tests/ui/canvas-divergence.test.ts` alone calls it 21 times.
    * Add to `SimulationSession`: `pendingLessonPreparation: Promise<void> | null = null`; `lessonStepNeedsLiveState(stepIndex, gpuEngine): boolean`, true when `gpuEngine` is set and the step, resolved as `applyLessonStep` does (`getEffectiveSteps`, floor, clamp), has `cellPatches`; and `prepareLessonStep(stepIndex, gpuEngine): Promise<void>`, which stores the `gpuEngine.syncTo(this.state)` promise in `pendingLessonPreparation`, awaits it, and clears the field in `finally`. A step without patches reads nothing back.
    * `SimulationController.applyLessonStep`, `BrowserApp.applyLessonStep` including its fallback branch, and `applyLessonStepFn` in `src/ui/app.ts` become `async` with the same opening: return `null` when `pendingLessonPreparation` is set; `await prepareLessonStep(...)` only when `lessonStepNeedsLiveState(...)` is true; on a rejected preparation, log it with `console.error` and return `null`, leaving the step unapplied. An `async` function runs synchronously up to its first `await`, so a step with no patches or no GPU keeps its synchronous side effects, and `handleStepShortcut` and `tests/ui/storyboard.test.ts` need no change.
    * Callers to `await`: `controller.applyLessonStep(s)` in `replayLessonSteps` in `scripts/measure.ts`; `confirmDiffDialog` (2 calls), `handleExperimentSelectChange`, `resetSimulation` and the `initApp` startup call in `src/ui/app.ts`; `cpuCtrl` and `gpuCtrl` in `tests/ui/app.test.ts`; `ctrl` and `app` in the `sets sceneDirtyForRebuild ...` case of `tests/ui/canvas-divergence.test.ts`. `handleStepShortcut` and `onSelectStep` stay fire-and-forget. The other `src/ui/app.ts` edits are the guard and `rebuildEngines` wait below.
    * **No stepping during the read.** `readSnapshot` awaits 9 sequential `mapAsync` calls, so it spans frames, and a step between two reads gives a state mixing different steps. While `pendingLessonPreparation` is set, `stepFrame`, `stepFrameSettled`, `singleStep` and the 2 browser single-step handlers (`#btn-step`, `KeyS`) return at entry, before `session.step()`, and `frame()` skips its whole `if (session.running)` block, while its render pass still runs. Those 3 `gpuEngine.step` sites are all the browser's stepping outside warmup. Both `rebuildEngines`, in `SimulationController` and in `initApp`, await `pendingLessonPreparation` before `gpuEngine.destroy()`.
    * **What `syncTo` also does:** it overwrites `state.grid` fields, `state.time`, `state.stepCount`, pump state and `slotOccupant`. Measured on `f1-materials-first-principles`: `time` moved only from 5.999999999999995 to 6, `stepCount` already matched `stepState.step`, and all 3 patches kept `slotOccupant` consistent over 100 more steps. The electrode pins are re-evaluated by `refreshElectrodes(state, false)`, so the overwritten `phi` does not reach them.
    * **Measured, seed as in the preset, 240 steps before the first patch, patch rectangle widened by 2 sites as the exclusion:** today 0 of 170, 0 of 172 and 0 of 171 outside electrons, and 0 of 172 nuclei, survive by exact `(x, y, vx, vy)`. With `syncTo` first: 170 of 170, 172 of 172, 171 of 171, and 172 of 172 nuclei.
  * **Acceptance test, `tests/gpu/sessionController.test.ts`:** the preset above through a device-backed controller. Run frames, `readSnapshot`, `await ctrl.applyLessonStep(s, null, null, true)`, `readSnapshot` again, and compare the outside electrons and nuclei as multisets of `(x, y, vx, vy)`: patched arrays reorder, so indices do not match. A patch's `x1` and `y1` are inclusive sites, so a particle is outside when `x < x0 - 2 || x > x1 + 3 || y < y0 - 2 || y > y1 + 3`, the predicate measured above. Companion: a positive outside count, and a count of particles that moved during the frames before the patch, so a frozen run cannot pass. Also: `syncTo` on a session with an ammeter resolves, and, on the fake engine with a deferred `syncTo`, `stepFrame`, `stepFrameSettled` and `singleStep` do not step, a second `applyLessonStep` returns `null`, and a rejected `syncTo` leaves the step unapplied and the session steppable.
  * **`tests/ui` files that change:**
    * **Move to `SimState`:** `tests/ui/bandProfile.test.ts` and `tests/ui/probes.test.ts` replace `new Engine` with `buildSimState`. `tests/ui/canvas-divergence.test.ts` and `tests/ui/controls.test.ts` read `session.state`, not `session.engine`.
    * `tests/ui/app.test.ts` and `tests/ui/canvas-divergence.test.ts`: the `await` sites above.
    * `tests/ui/appWorldSettings.test.ts` and `tests/ui/workspaceEvents.test.ts` need no change. They match only on `rebuildEngines`, and name no `Engine`.
  * **CPU physics stepping in `tests/ui` stays this phase.** The `new Engine` blocks in `tests/ui/experiments.test.ts` and `tests/ui/lessons.test.ts`, and `RF1` in `tests/ui/app.test.ts`, stay untouched: `Engine` remains, and they keep working. Do not port them. Moved to the GPU they would need readback, `L05`'s `>= 5x` bound fails there (`PHYS-0`), and `L01`, `L05` and `L08` are deferred under ADR-0021 Decision 10. `GPU-ONLY-5` owns the first two files and `GPU-ONLY-4B` owns `RF1`; see their notes.
  * **Test strategy:** add `tests/ui/helpers/fakeGpuEngine.ts`, extending the `mockGpuEngine` pattern already in `tests/ui/app.test.ts`, so host plumbing tests stay fast and Dawn-free in `npm test`. It stubs `step`, `syncTo`, `syncMorphedState`, `updateMaterialTable`, `updateSiteMaterials`, `setSurroundingsTemperature`, `setSwitchOpen`, `setSource`, `uploadPhi`, `updatePumpContacts`, `setWorldParams`, `updateProbes`, `pollDiagnostics`, `flushDiagnostics`, `destroy`, `state: { params: { usePinnedPhi: 1 } }` and `device.queue.onSubmittedWorkDone`. Tests that read setup state only use `SimState` and need no fake.
  * `tests/gpu/sessionController.test.ts` has 23 `cpuEngine` references: move them to `ctrl.state`. `ctrl.cpuEngine.totalCharge()` has no `SimState` form and `AGENTS.md` §8 protects it, so replace it with `snapshotTotalCharge(snap)` from `src/webgpu/evaluators.ts` against the same `toBe(0)`; prototyped, all 33 cases pass. Delete the cast in `tests/gpu/thermostat.test.ts` and pass `state`, which satisfies `ProbeHost`.
  * `tests/long/lesson-parity.test.ts` `KNOWN_GAPS` has 3 `HOTFIX-3` rows on `f1-materials-first-principles` (step 2 `V_bar`, step 2 `I_bar`, step 3 `I_bar`). An `it.fails` row that now passes fails the suite: delete each such row. A row that still fails loses the `HOTFIX-3` cause and stays as a physics target, with its measured value in the ladder note. Never widen its bound.
  * `src/ui/sessionController.ts` keeps zero DOM dependencies. The CPU `cpuEngine.step()` branch stays until `GPU-ONLY-6` removes it.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-4A: Session Decoupling, Live-State Lesson Patches & UI Test Migration** according to this handoff file.

  1. Check the hook-point list in this handoff against `src/ui/sessionController.ts`, `src/ui/probes.ts` and `src/ui/bandProfile.ts`, and add any `Engine` use it misses, with what replaces it and what else that call did.
  2. Add the `src/sim/simState.ts` functions, move the samplers, widen `applySnapshot` and `syncTo`, fix the counter check, decouple the session, controller, probes and band profile, and update every header this changes. Then add the `src/sim/bonds.ts` `@invariants` line from the handoff notes and delete the `typeOnlyExcept` entries.
  3. Add `prepareLessonStep`, the asynchronous controller and browser paths, and the no-stepping guard.
  4. Add the fake GPU engine, change the `tests/ui` files named in this phase and `tests/gpu/sessionController.test.ts`, delete the `tests/gpu/thermostat.test.ts` cast, and add the acceptance tests. Leave the CPU stepping blocks in place.
  5. Update `docs/KNOWN-INCONSISTENCIES.md` for the fold and the 3 `KNOWN_GAPS` rows, and note the `HOTFIX-3` outcome on that phase with `npm run ladder note HOTFIX-3`.
  6. Run `npm run typecheck && npm run headers:audit && npm test && bash scripts/test-gpu.sh && npm run test:long && npm run build`, commit, then run `npm run mutation:hardened` on `docs/audits/GPU-ONLY-3-mutants.json`, `docs/audits/GPU-ONLY-2-mutants.json` and `docs/audits/GPU-ONLY-1-mutants.json`, and commit the reports. No mutant may stay `SURVIVED` or `INVALID`.
  7. Run `npm run ladder done GPU-ONLY-4A`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** `GPU-ONLY-1`, `GPU-ONLY-2`, `GPU-ONLY-3`
  * **Checkpoint `GPU-ONLY-4A-1`:** Every `Engine` call in `src/ui/sessionController.ts` is on the hook-point list or is one of the two CPU-branch calls; `src/ui/probes.ts`, `src/ui/bandProfile.ts`, `src/webgpu/engine.ts` and `src/webgpu/state.ts` import no `Engine`; `checkForbiddenImports` passes with the `typeOnlyExcept` entries gone.
  * **Goldfish Focus:** G2: check the hook-point list against `src/ui/sessionController.ts`, and the `src/ui/app.ts` call sites of the lesson path. G3: does `syncTo` before a morph leave any stale host state that a later `refreshElectrodes` or `updatePumpContacts` reads? G4: is the no-stepping guard testable on the fake engine, and does any `src/ui/app.ts` path step the GPU outside the listed ones? G5: is the split between this phase and `GPU-ONLY-4B` clean now that `Engine` stays constructed?
  * **[Handoff Note]:** Owner authorised splitting the host phase. It is split because `src/ui/app.ts` (3,337 lines, 62 `cpuEngine` references) and `src/ui/sessionController.ts` (2,906 lines, 50 references) with 9 test files exceed one worker pass, and the session layer must settle before the browser host moves.
  * **[Handoff Note]:** The freeze still applies to the `HOTFIX-3` phase itself. Its work is delivered here, and `GPU-ONLY-7` closes or rescopes it.
  * **[Handoff Note]:** GPU-ONLY-3 leaves one temporary cast in tests/gpu/thermostat.test.ts: { world: state.world } as unknown as Parameters<ProbeManager['sample']>[2], in 'ammeter at 0.0 V with ProbeManager EMA smoothing'. Delete it when ProbeManager.sample stops taking Engine.
  * **[Handoff Note]:** Upstream GPU-ONLY-3 interface: tests/gpu/helpers/microScenes.ts exports vacuumBox, dirichletBox, closedBox, uniformStrip, and uniformStripCounter; tests/gpu/tier1-{fields,particles,fermi,probes,conservation,convergence,relations}.test.ts own Tier-1 GPU verification; tests/gpu/snapshot-engine.test.ts holds roundEngineToF32 and the two applySnapshot-into-Engine tests (the only tests/gpu file besides sessionController.test.ts that still touches Engine); GpuState.create initializes externalEx = 0, externalEy = 0 without Engine casts.
  * **[Handoff Note]:** Drift audit of GPU-ONLY-3, 2026-11-06: add one @invariants line to src/sim/bonds.ts saying populate runs its bonded-site pass before its non-bonded pass, so electrons[0] is bound in a scene with both, and a Donor's free electron sits in the bonded pass. A stage test that needs a free electron must set bound and slot itself (WORKER-LOG, 2026-11-06). The edit was held here because it moves past the GPU-ONLY-3 report's gitHead.
  * **[Handoff Note]:** Code-fit pass 2026-11-06: enumerated every Engine use in sessionController, probes and bandProfile, the app.ts lesson path, and the Engine use of all 9 tests/ui files, from the tree. Read every Engine setter body. Prototyped at c7e969a in a disposable clone: the live-state path on f1-materials-first-principles through a real controller on llvmpipe, and the sampler move with Engine-free probes, bandProfile and src/webgpu typing, then tsc, the sim and ui suites and 5 GPU files including sessionController and snapshot-engine. Spec changes from measurement: Engine cannot leave the session here, because app.ts and the CPU branch still call it; syncTo throws on any ammeter session; session.applyLessonStep stays synchronous; the snapshot read needs a no-stepping guard; 3 KNOWN_GAPS rows must be resolved. Not run: test:long, the mutation regressions, or the browser paths.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G2-1, G2-2, G2-3, G2-4, G2-6, G3-1, G4-1, G4-2, G4-3, G4-4, G5-1, G5-2, G5-3, G5-4; REJECT G2-5: The quoted lines are not in src/sim/setupGrid.ts or src/sim/field.ts, and the live SetupGrid @anti-scope says nothing about sampling. The @scope update stays in the spec.; REJECT G3-2: Moot: the stepping blocks stay in tests/ui/lessons.test.ts, so its header stays true.
  * **[Handoff Note]:** Measured f1-materials-first-principles on GPU (seeds 1-3, warm 400 + window 600): via scripts/measure.ts (dwell 200), step 2 V_bar mean 2.2733 -> 2.3702 (hud 2.2481 -> 2.5396, seed-min 2.2118 -> 2.3244, seed-max 2.3862 -> 2.4040), I_bar mean -1.2922 -> -1.2995 (hud -1.1648 -> -1.3014, seed-min -1.3443 -> -1.3228, seed-max -1.2511 -> -1.2569); step 3 V_bar mean 5.5435 -> 5.5546 (hud 5.3199 -> 5.3744, seed-min 5.5381 -> 5.4533, seed-max 5.5536 -> 5.6692), I_bar mean -0.3667 -> -0.3930 (hud -0.2928 -> -0.4633, seed-min -0.4267 -> -0.4713, seed-max -0.3148 -> -0.2909). In tests/long/lesson-parity.test.ts continuous replay (400 warm + 600 window per step, seeds 1-3), pulling live GPU state via syncTo before morphSceneCells resolved 2 of 3 HOTFIX-3 KNOWN_GAPS rows: step 2 V_bar gpuMean 2.5817 -> 2.9104 (cpuMean=3.0062, diff 0.4245 -> 0.0959 <= tol 0.3006, deleted from KNOWN_GAPS) and step 3 I_bar gpuMean -0.2901 -> -0.4387 (cpuMean=-0.4394, diff 0.1493 -> 0.0007 <= tol 0.0997, deleted from KNOWN_GAPS). Step 2 I_bar gpuMean -2.1898 -> -2.2357 (cpuMean=-1.4784, diff 0.7113 -> 0.7572 > tol 0.2498) still fails and stays in KNOWN_GAPS with cause='unattributed' as a physics target.

---

## Phase `GPU-ONLY-4B`: Browser Host, Snapshot Export & GPU-Only Measurement

* **Phase ID:** `GPU-ONLY-4B`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-4A`
* **Depended On By (Downstream):** `GPU-ONLY-5`
* **Functional Description:**
  * **Problem:** `src/ui/app.ts` still imports `Engine` and maintains a `cpuEngine` reference across `BrowserApp` and `initApp`, including dead `else { cpuEngine.step(); ... }` branches and redundant `await gpuEngine.syncTo(cpuEngine)` readbacks in `downloadCurrentJson` and `#btn-share`. `SimulationSession.toSerializedState()` leaves `scene.electrodes` stale when `sceneDirtyForRebuild === true`, and `SimulationSession.fromSerializedState()` clobbers saved custom DC electrode voltages when `buildEngine()` runs `syncElectrodesFromSourceVoltage`. `scripts/measure.ts` still contains the direct CPU `Engine` path (`runMeasurement`, `--engine cpu`, `--counter`, `--region`, `--bz`), `bench/run.ts` still constructs `new Engine(s)`, and `tests/gpu/snapshot-engine.test.ts` remains as the last `except` entry in `CONFIG.forbiddenImportRules`.
  * **Deliver:**
    * `src/ui/app.ts` completely free of `Engine` and `cpuEngine` (zero occurrences), reading `session.state` (`SimState`) and free functions (`advanceClock`, `refreshElectrodes`, `setSource`, `setSwitchOpen`, `setSurroundingsTemperature`, `syncWorldParams`). (`SimulationController.cpuEngine` and its headless CPU fallback in `src/ui/sessionController.ts` remain untouched until `GPU-ONLY-6`.)
    * Zero-readback JSON export and `#e=` share links: remove `await gpuEngine.syncTo(cpuEngine)` from `downloadCurrentJson` and `#btn-share`, fix `toSerializedState()` to run `discoverElectrodes(this.scene)` when `sceneDirtyForRebuild === true`, fix `fromSerializedState()` to preserve saved per-electrode configurations across `buildEngine()`, and update `docs/KNOWN-INCONSISTENCIES.md:67`.
    * Post-`await prepareLessonStep` race guard (`session.state` and `gpuEngine` identity check) in `BrowserApp.applyLessonStep`, `applyLessonStepFn`, and `SimulationController.applyLessonStep`, plus unit tests for the `stepFrame`, `stepSingle` (`#btn-step`), and `handleKeySingleStep` (`KeyS`) guards when `pendingLessonPreparation` is active.
    * `scripts/measure.ts` GPU-only through `SimulationController` and `WebGPUEngine` (default `engine: 'gpu'`, rejecting `--engine cpu`, `--counter`, `--region`, and `--bz`, while preserving `replayLessonSteps`, `StepWindow`, and `getAdapterString` for `GPU-ONLY-5` and `GPU-ONLY-6`), with `tests/scripts/measure.test.ts` and `tests/gpu/lesson-parity-smoke.test.ts` migrated to GPU-only measurement.
    * `bench/run.ts` migrated from `new Engine(s)` to `buildSimState(s)` + `setSource(state, 1, true)`.
    * `tests/gpu/snapshot-engine.test.ts` folded into `tests/gpu/state.test.ts` on `buildSimState` and deleted; `RF1` in `tests/ui/app.test.ts` moved onto `WebGPUEngine` in `tests/gpu/sessionController.test.ts`; `CONFIG.forbiddenImportRules` in `scripts/ladder.ts` updated to remove `except: ['tests/gpu/snapshot-engine.test.ts']` and add `'src/ui/app.ts'`, `'scripts/measure.ts'`, and `'bench/run.ts'` to `in`.
* **Architectural / Design Description:**
  * **Export & Share field-by-field trace (removed behaviour, stale input, round-trip):**
    * `gpuEngine.syncTo(target)` (`src/webgpu/engine.ts:405`, delegating to `applySnapshot` at `src/webgpu/state.ts:1091-1171`) writes `electrons`, `nuclei`, `bonds.slotOccupant`, `grid.{ex,ey,bz,jx,jy,rho,phi}`, `crossingCounters`, `pump.{smoothedVoltage,hasSmoothed,lastTransferStep,transfers}`, `stepCount`, and `time`.
    * `SimulationSession.toSerializedState()` (`src/ui/sessionController.ts:2317-2430`) and `toShareHash()` read only session/scene metadata (`presetId`, `loadedPresetHash`, `appliedStepIndex`, `scene.{width,height,seed,source,switchOpen,fieldBoundary,materials,electrodes}`, `layers`, `probes`, `unlockAllControls`, `world.surroundingsTemperature`, `activeDockTab`, `scopeMode`, `activeSpotlightRect`, `MATERIALS` diff, `customTitle/Subtitle/Guidance/Prediction/UIProfile`, `worldOverrides`, `lastGateVoltage`, `steps`). The intersection with `applySnapshot`'s writes is empty (`∅`), so removing `await gpuEngine.syncTo(cpuEngine)` in `downloadCurrentJson()` (`src/ui/app.ts:1908-1911`) and `#btn-share` (`src/ui/app.ts:2178-2181`) eliminates a 9-buffer GPU-to-CPU readback with zero payload change.
    * **Stale-input fix in `SimulationSession.toSerializedState()` (`src/ui/sessionController.ts:2317`):** when `this.sceneDirtyForRebuild` is true (e.g. after painting/erasing contact cells before `rebuildEngines` runs, including `persistSession(session)` on `pointerup` at `src/ui/workspaceEvents.ts:723`), call `if (this.sceneDirtyForRebuild) { discoverElectrodes(this.scene); }` before `serializeScene(this.scene)` so `this.scene.electrodes` and contact polarity normalization reflect `this.scene.materials` without mutating `this.state.grid.phi` or `this.state.pump` prior to `rebuildEngines()`.
    * **Round-trip fix in `SimulationSession.fromSerializedState(state)` (`src/ui/sessionController.ts:2568`) and `docs/KNOWN-INCONSISTENCIES.md:67`:**
      * Before `session.buildEngine()`, capture `const savedElectrodes = session.scene.electrodes?.map((e) => ({ ...e })) ?? [];`.
      * Call `session.buildEngine()` (which runs `syncElectrodesFromSourceVoltage` and, when `session.lastGateVoltage !== undefined`, calls `setGateVoltage(this.state, gateVoltage)` at `src/ui/sessionController.ts:2309-2313`).
      * After `session.buildEngine()`, for each `saved` in `savedElectrodes`, find `target = session.scene.electrodes?.find((e) => e.id === saved.id)` and `Object.assign(target, saved)` (restoring all `ElectrodeConfig` fields: `label`, `mode`, `dcVoltage`, `acAmplitude`, `frequency`, `phase`, `workFunction`), except if `state.defaultGateVoltage !== undefined` and the corresponding pump electrode `session.state.pump.electrodes.find((el) => el.config.id === saved.id)?.isInsulatedGate` is true, keep `target.dcVoltage = state.defaultGateVoltage`.
      * If any electrode was restored, call `refreshElectrodes(session.state)` (which passes `updateFromVoltage = false` to `syncElectrodes` and relaxes `phi` without calling `syncElectrodesFromSourceVoltage`). Do NOT call `setGateVoltage` again after restoring `savedElectrodes`, because `setGateVoltage` calls `syncElectrodes(state, true)` -> `syncElectrodesFromSourceVoltage`, which would re-clobber custom conduction `dcVoltage` values.
      * Update `docs/KNOWN-INCONSISTENCIES.md:67` (`Older v: 1 snapshots`) so it states that `v: 1` snapshots (which lack `scene.electrodes`) derive electrode `dcVoltage` from `source.voltage` on restore, whereas `v: 2` snapshots preserve saved per-electrode `dcVoltage`.
  * **Complete hook-point inventory in `src/ui/app.ts`:**
    * `@module` header (`lines 2-25`): update `@invariants` line 6 so `frame()` documents `gpuEngine.step(session.stepsPerFrame)`, `gpuEngine.pollDiagnostics()`, and `advanceClock(session.state, session.stepsPerFrame)` while `session.running === true` and `session.pendingLessonPreparation` is null, with `#webgpu-fallback` shown when WebGPU is unavailable.
    * Imports (`lines 27-38`): remove `import { Engine } from '../sim/engine.js'`, `DEFAULT_RELAX_COUPLING`, and `import { relaxDirichletPhi } from '../sim/poisson.js'`; import `advanceClock`, `refreshElectrodes`, `setSource`, `setSurroundingsTemperature`, `setSwitchOpen`, and `syncWorldParams as syncSimWorldParams` from `'../sim/simState.js'`.
    * `BrowserApp` (`lines 404-595`):
      * Add `stepSingleFn?: () => Promise<boolean>` and `stepFrameFn?: () => boolean` fields, plus `async stepSingle(): Promise<boolean>`, `async handleKeySingleStep(e): Promise<boolean>`, and `stepFrame(): boolean` methods:
        * `stepFrame(): boolean`: if `this.stepFrameFn` is set, return `this.stepFrameFn()`; otherwise if `!this.session.running || this.session.pendingLessonPreparation || !this.gpuEngine` return `false`; otherwise call `this.refreshGpuElectrodes()`, `this.gpuEngine.step(this.session.stepsPerFrame)`, `advanceClock(this.session.state, this.session.stepsPerFrame)`, `this.gpuEngine.pollDiagnostics()`, and return `true`.
        * `async stepSingle(): Promise<boolean>`: if `this.stepSingleFn` is set, return `await this.stepSingleFn()`; otherwise if `this.session.pendingLessonPreparation` return `false`; if `this.session.sceneDirtyForRebuild` await `this.rebuildEngines(false)`; call `this.session.step()`; if `!this.gpuEngine` return `false`; call `this.refreshGpuElectrodes()`, `this.gpuEngine.step(1)`, `advanceClock(this.session.state, 1)`, `await this.gpuEngine.flushDiagnostics()`, `this.updateUI?.()`, and return `true`.
        * `async handleKeySingleStep(e: Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'metaKey' | 'altKey' | 'preventDefault'>): Promise<boolean>`: if `e.code !== 'KeyS' || e.ctrlKey || e.metaKey || e.altKey` return `false`; call `e.preventDefault()`; if `this.session.pendingLessonPreparation || this.session.running` return `false`; return `await this.stepSingle()`.
      * `applyLessonStep` (`lines 452-459`): capture `const stateBefore = this.session.state; const gpuBefore = this.gpuEngine;` before `await this.session.prepareLessonStep(stepIndex, gpuBefore)`, and return `null` after `await` if `this.session.state !== stateBefore || this.gpuEngine !== gpuBefore`.
      * `syncWorldParams` (`line 558`): `syncSimWorldParams(this.session.state, world);`.
      * `syncCpuEngine` (`line 571`): `await this.gpuEngine.syncTo(this.session.state);`.
      * `applyElectrodeConfigPatch` (`line 585`): pass `this.session.state`.
    * `initApp` (`lines 1208-3277`):
      * Engine creation (`lines 1208-1209`) and `rebuildEngines` (`lines 1389-1390`): `session.buildEngine(); gpuEngine = await WebGPUEngine.create(device, session.state);` (delete local `let cpuEngine`).
      * `refreshProbeValues` (`line 1285`): `probeManager.refresh(session.probes, session.state, d);`.
      * `syncGpuParams` (`lines 1405-1407`): `setSource(session.state, ...)`, `setSwitchOpen(session.state, ...)`, `setSurroundingsTemperature(session.state, ...)`.
      * `pushGpuElectrodeState` (`lines 1419-1422`): `computeEffectivePSUVoltage(session.state, ...)`, `gpuEngine.uploadPhi(session.state.grid.phi, true)`, `gpuEngine.updatePumpContacts(session.state.pump)`.
      * `refreshGpuElectrodes` (`lines 1429-1435`): read `session.state.pump.activeLowId` / `activeHighId` and call `refreshElectrodes(session.state, false)`.
      * `syncWorldParams` (`line 1440`): `syncSimWorldParams(session.state, world);`.
      * `browserApp.applyLessonStepFn` (`lines 1488-1557`): add the post-`await prepareLessonStep` race guard (`if (session.state !== stateBefore || gpuEngine !== gpuBefore) return null;`), pass `getCpuEngine: () => session.state`, and remove all `cpuEngine = session.engine` assignments and the dead `if (!gpuEngine)` branch.
      * `applyElectrodeConfigPatch` (`lines 1560-1583`): delegate to `browserApp!.applyElectrodeConfigPatch(id, patch, { voltageVal, voltageSlider })`.
      * `downloadCurrentJson` (`lines 1908-1911`) and `shareBtn` (`lines 2178-2181`): remove `if (gpuEngine) { await gpuEngine.syncTo(cpuEngine); }`.
      * `stepBtn` (`lines 2012-2036`) and `KeyS` (`lines 3253-3277`): wire `browserApp.stepSingleFn` onto the GPU-only single-step path (guard `if (session.pendingLessonPreparation) return false;`, if `session.sceneDirtyForRebuild` await `rebuildEngines(false)`, `session.step()`, `refreshGpuElectrodes()`, `gpuEngine.step(1)`, `simTime += session.state.world.dt`, `advanceClock(session.state, 1)`, `await gpuEngine.flushDiagnostics()`, `refreshProbeValues(diag)`, `recordScopeEvent`, `updateUI()`, return `true`), call `await browserApp!.stepSingle()` from `stepBtn`, and call `if (await browserApp!.handleKeySingleStep(e)) return;` from the keydown listener.
      * `gateVoltageSlider` (`lines 2493-2495`) and `flipPolarityBtn` (`lines 2506-2508`): remove `if (cpuEngine !== session.engine)` branches.
      * `frame()` (`lines 2935-2978`): remove the dead `else { for (...) cpuEngine.step(); }` branch; keep the inline `refreshElectrodes(session.state, false)` -> `gpuEngine.setSource(...)` -> `gpuEngine.uploadPhi(session.state.grid.phi, true)` -> `gpuEngine.updatePumpContacts(session.state.pump)` -> `gpuEngine.step(session.stepsPerFrame)` -> `simTime += session.stepsPerFrame * session.state.world.dt` -> `advanceClock(session.state, session.stepsPerFrame)` -> `gpuEngine.pollDiagnostics()` -> `probeManager.sample(session.probes, simTime, session.state, diag)` inside `function frame()` so the `tests/ui/app.test.ts:803-815` call-order assertion on `function frame()` remains satisfied.
      * Band profile (`line 3056`): pass `session.state` to `sampleBandProfile`.
  * **Post-`await` race guard & `createGpuEngine` hook in `SimulationController` (`src/ui/sessionController.ts:2581-2712`):**
    * In `SimulationController.applyLessonStep` (`lines 2632-2639`): capture `const stateBefore = this.session.state; const gpuBefore = this.gpuEngine;` before `await this.session.prepareLessonStep(stepIndex, gpuBefore)`, and return `null` after `await` if `this.session.state !== stateBefore || this.gpuEngine !== gpuBefore`.
    * In `SimulationControllerOptions` (`lines 2581-2585`) and `SimulationController` (`lines 2591-2621, 2691-2712`): add optional `createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine` so `rebuildEngines()` creates `this.gpuEngine = await this.createGpuEngine(this.state)` when `this.createGpuEngine` is provided, falling back to `WebGPUEngine.create(this.device, this.state)` when `this.device` is set (precedence: `createGpuEngine` over `device`). (`SimulationController.cpuEngine: Engine` and its CPU fallback in `stepFrame` / `stepSingle` stay untouched until `GPU-ONLY-6`.)
  * **`scripts/measure.ts` and callers (`tests/scripts/measure.test.ts`, `tests/gpu/lesson-parity-smoke.test.ts`, `AGENTS.md` §1, `docs/AGENT-COMMANDS.md`):**
    * In `scripts/measure.ts`:
      * Update the `@module` header (`lines 2-12`) to describe GPU-only measurement through `SimulationController` and `WebGPUEngine` (removing references to `new Engine(...)`, `--engine cpu`, `--counter`, `--region`, and `--bz`, and updating `@see` to include `../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md`).
      * Remove `import { Engine } from '../src/sim/engine.js'`, `import { ElectronBoundState } from '../src/sim/particles.js'`, `PointChannel`, `Channel`, `MeasureOptions.{counters,regions,bzPoints}`, `runMeasurement`, `runSeed`, `buildChannels`, `attachCounters`, `buildExtraCpuChannels`, `hasExtraCpu`, `extraCpuChannels`, `main()`'s `options.engine === null` branch, and the `USAGE` lines for `--counter`, `--region`, `--bz`, and `--engine cpu`; import `buildSimState` and `type SimState` from `'../src/sim/simState.js'`. Keep `replayLessonSteps`, `StepWindow`, and `getAdapterString` exported/imported for `tests/long/lesson-parity.test.ts` (`GPU-ONLY-5`) and `feasibility/gpu-parity.ts` (`GPU-ONLY-6`).
      * Set `MeasureOptions.engine: 'gpu'` (default `'gpu'`). In `parseMeasureArgs`, accept `--engine gpu` as a no-op, reject any other `--engine` value with `--engine: only "gpu" is supported (CPU Engine is retired)`, reject `--counter`, `--region`, and `--bz` with `--counter, --region, and --bz cannot be used with --engine gpu because they read CPU state that is frozen in GPU mode`, and allow `--step` and `--dwell` without requiring an explicit `--engine` flag.
      * Add `export interface AppMeasureContext { device?: GPUDevice; createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine; }` and update `runAppMeasurement(options: MeasureOptions, deviceOrCtx: GPUDevice | AppMeasureContext)` (`createGpuEngine` takes precedence over `device`; throw `Error('runAppMeasurement: GPUDevice (or createGpuEngine) is required')` if neither is provided) and `replayLessonSteps` (`opts?: { dwell?: number; device?: GPUDevice | null; createGpuEngine?: (state: SimState) => Promise<WebGPUEngine> | WebGPUEngine }`) to pass `createGpuEngine` into `new SimulationController({ session, device, createGpuEngine })`.
      * In `runAppSeed`, replace `new Engine(session.scene, { ...session.world, surroundingsTemperature: temperature })` with `buildSimState(session.scene, { ...session.world, surroundingsTemperature: temperature })` so per-combination `StabilityError` checks at `temperature` still run before `SimulationSession.buildEngine()` clamps `buildT = Math.max(requested, lessonT)`. Replace `controller.cpuEngine` with `controller.state` in `replayLessonSteps` and `runAppSeed`.
    * In `tests/scripts/measure.test.ts`: update the `@module` header (`lines 2-8`), replace `runMeasurement` imports with `runAppMeasurement` and `createFakeGpuEngine`, port all 4 `describe('runMeasurement', ...)` tests (`f2-field-before-flow`, `f7-silicon-temperature` `StabilityError`, `--step 0 --step 1` storyboard replay, and `f4-capacitor` step 1 `cellPatches`) to `runAppMeasurement(opts, { createGpuEngine: () => createFakeGpuEngine().engine })`, assert `--step` without `--engine` succeeds (`opts.engine === 'gpu'`), and assert `--engine cpu`, `--counter`, `--region`, and `--bz` throw.
    * In `tests/gpu/lesson-parity-smoke.test.ts`: remove `runMeasurement` (`lines 19, 32-33, 52-58`), keep the GPU `runAppMeasurement` calls on `f1-wide-vs-narrow` with `device`, and assert `Number.isFinite(gpuWide!.mean)`, `Number.isFinite(gpuNarrow!.mean)`, `Number.isFinite(gpuWide!.hud)`, and `Math.abs(gpuWide!.mean) > 0` (matching the existing GPU smoke oracle; width-scaling ratio is owned by `PHYS-2`, `docs/KNOWN-INCONSISTENCIES.md:71`).
    * Update `AGENTS.md` §1 and `docs/AGENT-COMMANDS.md` to note that `npm run measure` is GPU-only (`--engine gpu` is the default and remains accepted as a no-op).
  * **`bench/run.ts`, `tests/gpu/snapshot-engine.test.ts`, `tests/gpu/state.test.ts`, `tests/ui/app.test.ts`, `tests/gpu/sessionController.test.ts`, and `scripts/ladder.ts`:**
    * In `bench/run.ts`: replace `import { Engine } from '../src/sim/engine.js'` and `const cpu = new Engine(s)` with `import { buildSimState, setSource } from '../src/sim/simState.js'`, `const state = buildSimState(s)`, `setSource(state, 1, true)`, and `state.electrons.count` / `state.nuclei.count` / `state.grid.nx` / `state.grid.ny`.
    * Fold `tests/gpu/snapshot-engine.test.ts` into `tests/gpu/state.test.ts` and delete `tests/gpu/snapshot-engine.test.ts`:
      * Update `tests/gpu/state.test.ts` `@module` header (`lines 2-10`) to include `applySnapshot` and `WebGPUEngine.syncTo` on `SimState` in `@scope` and change `@anti-scope` to `Must never import the legacy CPU Engine`.
      * Add `describe('applySnapshot and WebGPUEngine.syncTo on SimState')` with 2 tests inside `withValidationScope(device, ...)`: (1) construct `srcState = buildSimState(s)` (`3x3` mixed scene), extract `snap = extractSnapshot(srcState)`, set non-zero `electrons.vx[0]`, `vy[0]`, `ex[0]`, `ey[1]`, `bz[0]`, `phi[0]`, `crossingCounters`, `pump.{smoothedVoltage,hasSmoothed,lastTransferStep,transfers}`, `stepCount = 42`, `time = 1.25`, round-trip through `GPUState.create(device, snap)` -> `await gpu.readSnapshot()` -> `applySnapshot(readback, dstState)`, and assert `snapshotTotalCharge(extractSnapshot(dstState)) === snapshotTotalCharge(snap)` plus element-by-element equality (`toBeCloseTo(..., 5)` / `toEqual`) across `electrons.{x,y,vx,vy,boundState,hostNucleus,bondSlot}`, `bonds.slotOccupant`, `grid.{ex,ey,bz,phi}`, `crossingCounters`, `pump`, `stepCount`, and `time`; (2) create `gpuEngine = await WebGPUEngine.create(device, initial)`, call `gpuEngine.step(3)` and `await gpuEngine.syncTo(target)` on a fresh `target = buildSimState(buildTestScene())`, and assert `target.stepCount === 3`, `target.time` close to `3 * initial.world.dt`, and `snapshotTotalCharge(extractSnapshot(target)) === snapshotTotalCharge(extractSnapshot(initial))`.
    * In `tests/gpu/sessionController.test.ts`: add the `RF1` GPU electron-mobility regression test inside `withValidationScope(device, ...)`: create `SimulationController` on `'f2-field-before-flow'` with `device`, call `await ctrl.rebuildEngines(device)` and `ctrl.setSource(2.0, true)`, run `ctrl.gpuEngine!.step(50)`, read back `await ctrl.gpuEngine!.readSnapshot()`, and assert mean free-electron speed `hypot(vx, vy) > 0.01`; then set `ctrl.session.world = { ...ctrl.session.world, fermiPressure: 0 }`, call `syncWorldParams(ctrl.state, ctrl.session.world)` and `ctrl.gpuEngine!.setWorldParams(ctrl.session.world)`, run `ctrl.gpuEngine!.step(50)`, read back `await ctrl.gpuEngine!.readSnapshot()`, and assert mean free-electron speed `> 0.01`.
    * In `tests/ui/app.test.ts`:
      * Replace all remaining `session.engine` / `cpuEngine` references with `session.state`.
      * Update the ADR-0017 `frame()` test (`lines 786-801`) so it asserts `function frame()` contains no `cpuEngine` and calls `advanceClock(session.state, session.stepsPerFrame)`, paired with a behavioural `BrowserApp.stepFrame()` test on `createFakeGpuEngine` asserting `fake.stepCalls` equals `[session.stepsPerFrame]` and `session.state.stepCount === session.stepsPerFrame`.
      * Replace the CPU-stepping `RF1` test (`lines 1146-1177`) with a `BrowserApp.syncWorldParams` test asserting `session.state.world.fermiPressure` and `fake.worldParamsCalls` update together.
      * Add unit tests for: (a) `stepFrame()`, `stepSingle()` (`#btn-step`), and `handleKeySingleStep()` (`KeyS`) returning `false` while `pendingLessonPreparation` is active, with `fake.stepCalls` equal to `[]`, `fake.uploadPhi` not called, and `session.state.stepCount` / `session.state.time` unchanged; (b) `BrowserApp.applyLessonStep` and `SimulationController.applyLessonStep` returning `null` without applying post-await mutations when `session.state` or `gpuEngine` is replaced during `prepareLessonStep`; and (c) `toSerializedState()` / `fromSerializedState()` round-tripping dirty painted electrodes (`sceneDirtyForRebuild === true`) and custom DC conduction electrode voltages (`dcVoltage: 3.7` on `mode: 'dc'`) without calling `gpuEngine.syncTo`.
    * In `scripts/ladder.ts`: update `CONFIG.forbiddenImportRules` to remove `except: ['tests/gpu/snapshot-engine.test.ts']` and add `'src/ui/app.ts'`, `'scripts/measure.ts'`, and `'bench/run.ts'` to `in`.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-4B: Browser Host, Snapshot Export & GPU-Only Measurement** according to this handoff file. Keep `npm run typecheck` green after each step.

  1. In `src/ui/sessionController.ts`, call `discoverElectrodes(this.scene)` when `this.sceneDirtyForRebuild` is true in `toSerializedState()`, restore saved per-electrode configs after `buildEngine()` in `fromSerializedState()` (without re-calling `setGateVoltage`), add `createGpuEngine` to `SimulationControllerOptions` / `SimulationController.rebuildEngines()`, add the post-`await prepareLessonStep` race guard (`session.state` and `gpuEngine` identity check) in `SimulationController.applyLessonStep`, and update `docs/KNOWN-INCONSISTENCIES.md:67`.
  2. Decouple `src/ui/app.ts` from `Engine` and `cpuEngine` across all hook points listed in Architectural Description, add `stepSingle`, `handleKeySingleStep`, and `stepFrame` on `BrowserApp`, remove `gpuEngine.syncTo(cpuEngine)` from `downloadCurrentJson` and `#btn-share`, and update the `@module` header.
  3. Make `scripts/measure.ts` GPU-only (default `engine: 'gpu'`, `AppMeasureContext` supporting `device` or `createGpuEngine`, `buildSimState` stability check when `temperature !== null`, rejecting `--engine cpu`, `--counter`, `--region`, and `--bz`, keeping `replayLessonSteps`, `StepWindow`, and `getAdapterString`), update `tests/scripts/measure.test.ts` and `tests/gpu/lesson-parity-smoke.test.ts`, migrate `bench/run.ts` onto `buildSimState` + `setSource`, and update `AGENTS.md` §1 and `docs/AGENT-COMMANDS.md`.
  4. Fold `tests/gpu/snapshot-engine.test.ts` into `tests/gpu/state.test.ts` (updating its `@module` header) and delete `tests/gpu/snapshot-engine.test.ts`; move `RF1` onto `WebGPUEngine` in `tests/gpu/sessionController.test.ts`; update `tests/ui/app.test.ts` and `CONFIG.forbiddenImportRules` in `scripts/ladder.ts`.
  5. Follow the visual review protocol in the Worker Contract on `http://127.0.0.1:8124/` (including live-state lesson `cellPatches` and JSON Download / Share round-trip).
  6. Run `npm run typecheck && npm run headers:audit && npm test && bash scripts/test-gpu.sh && npm run test:long && npm run build`, commit all `src/` and `tests/` changes, then run `npm run mutation:hardened` on `docs/audits/GPU-ONLY-3-mutants.json`, `docs/audits/GPU-ONLY-2-mutants.json`, and `docs/audits/GPU-ONLY-1-mutants.json`, and commit the reports. Make no `src/` or `tests/` edits after the hardened mutation run. No mutant may stay `SURVIVED` or `INVALID`.
  7. Run `npm run ladder done GPU-ONLY-4B`, then `npm run graph:semantic`.
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** `GPU-ONLY-1`, `GPU-ONLY-2`, `GPU-ONLY-3`
  * **Checkpoint `GPU-ONLY-4B-1`:** `src/ui/app.ts`, `scripts/measure.ts`, and `bench/run.ts` import no `Engine`, `tests/gpu/snapshot-engine.test.ts` is deleted, `checkForbiddenImports` passes with `except` removed and those 3 files added to `in`, and `replayLessonSteps`, `StepWindow`, and `getAdapterString` remain available in `scripts/measure.ts` for `GPU-ONLY-5` and `GPU-ONLY-6`.
  * **Goldfish Focus:** G2: verify the `src/ui/app.ts` hook-point list and `scripts/measure.ts` / `bench/run.ts` replacements against the live files. G3: verify the `toSerializedState` (`sceneDirtyForRebuild`) and `fromSerializedState` (`savedElectrodes` across `buildEngine`) round-trip fixes and the post-`await prepareLessonStep` race guard. G4: verify that the `stepFrame`, `stepSingle`, and `handleKeySingleStep` guards and `AppMeasureContext.createGpuEngine` are cleanly testable on `createFakeGpuEngine` and that `RF1` and `snapshot-engine.test.ts` keep their physical/charge assertions on GPU. G5: verify that `feasibility/gpu-parity.ts` and `tests/long/lesson-parity.test.ts` remain working for `GPU-ONLY-5` and `GPU-ONLY-6`.
  * **[Handoff Note]:** Upstream `GPU-ONLY-4A` interface & folded notes: `SimulationSession.state` and `SimulationController.state` return `SimState`; `src/sim/simState.ts` exports `setSurroundingsTemperature`, `setSource`, `setSwitchOpen`, `hasInsulatedGate`, `getGateVoltage`, `setGateVoltage`, and `syncWorldParams`; `applySnapshot` and `WebGPUEngine.syncTo` accept `SimState`; `SimulationSession` owns `pendingLessonPreparation`, `lessonStepNeedsLiveState`, and `prepareLessonStep`; `tests/ui/helpers/fakeGpuEngine.ts` exports `createFakeGpuEngine`. All prior `GPU-ONLY-3` / `GPU-ONLY-4A` handoff items (`tests/gpu/snapshot-engine.test.ts`, `CONFIG.forbiddenImportRules`, `RF1` in `tests/ui/app.test.ts`, post-`await prepareLessonStep` race guard, and `frame()`/`#btn-step`/`KeyS` guard tests) are folded into the Functional and Architectural Description above.
  * **[Handoff Note]:** Code-fit pass 2026-11-09: enumerated all 34 cpuEngine/Engine sites in src/ui/app.ts, scripts/measure.ts, bench/run.ts, tests/gpu/snapshot-engine.test.ts, tests/gpu/lesson-parity-smoke.test.ts, tests/ui/app.test.ts, and tests/scripts/measure.test.ts. Traced syncTo vs toSerializedState (empty intersection) and found 2 serialization bugs: toSerializedState leaves scene.electrodes stale when sceneDirtyForRebuild is true, and fromSerializedState clobbers saved DC electrode voltages when buildEngine runs syncElectrodesFromSourceVoltage. Prototyped in /tmp/ec-4b-proto (deleted after verification): npx tsc --noEmit (0 errors), npx tsx scripts/audit-headers.ts (84 files, 0 errors), npx tsx scripts/ladder.ts validate (42 phases valid), npx vitest run tests/ui/app.test.ts tests/scripts/measure.test.ts (95/95 passed), and flock /tmp/electron-canvas-gpu.lock npx vitest run --config vitest.gpu.config.ts tests/gpu/state.test.ts tests/gpu/lesson-parity-smoke.test.ts (8/8 passed, uncovering buildSimState temperature stability check needed in runAppSeed and Math.abs(mean) in lesson-parity-smoke). Not run: test:long, mutation:hardened, or browser 127.0.0.1 visual check.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G1-6, G2-1, G2-2, G2-3, G2-4, G2-5, G2-6, G2-7, G2-8, G2-9, G3-1, G3-2, G3-3, G3-4, G4-1, G4-2, G4-3, G4-4, G4-5, G5-2, G5-3, G5-4, G5-5; REJECT G5-1: GPU-ONLY-4 was already split into GPU-ONLY-4A and GPU-ONLY-4B; full 4B change set was prototyped and verified end-to-end, and per-step typecheck ordering (G5-2) keeps every intermediate step green without a second DAG split.
  * **[Handoff Note]:** Drift audit of GPU-ONLY-4B, 2026-11-09: verified commit 66363ff and 0f6343c against all deliverables and invariants. Zero Engine/cpuEngine in src/ui/app.ts, scripts/measure.ts, and bench/run.ts; tests/gpu/snapshot-engine.test.ts folded into tests/gpu/state.test.ts and deleted; CONFIG.forbiddenImportRules updated; headers:audit 0 errors; GPU-ONLY-1/2/3 hardened mutation reports match gitHead 66363ff (14/14, 13/13, 37/37 KILLED).

---

## Phase `GPU-ONLY-5`: Scoped Tier-2 Lesson Contracts & CI Evaluation

* **Phase ID:** `GPU-ONLY-5`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-4B`
* **Depended On By (Downstream):** `GPU-ONLY-6`
* **Functional Description:**
  * **Problem:** `tests/long/lesson-parity.test.ts` compares engines, `tests/ui/experiments.test.ts` and `tests/ui/lessons.test.ts` still run CPU `Engine` stepping loops, and behavioural contracts on untrusted lessons would lock defects in.
  * **Lesson classification (18 lessons: 12 presets in `STAGE1_EXPERIMENTS` and 6 planned, confirmed from `src/ui/experiments.ts`; kept in sync with `docs/KNOWN-INCONSISTENCIES.md` §2.5; "new architecture" means a preset with 4-step storyboard `steps`):**
    * **Tier 2 eligible, behavioural contracts (`GPU-ONLY-5`):**
      * `L02` `f2-field-before-flow` (`src/ui/experiments.ts:648-862`, 4 steps: `0 V, 8 V, 8 V, 14 V`, Metal only, `fermiPressure: 0`): zero-bias equilibrium (`|I(step 0)| < 0.25 A` in 3-seed storyboard replay ensemble mean; `|I(0 V)| < 0.03 A` in single-step 100+200 window), forward conduction (`I(step 1) < -1.0 A`, `I(step 2) < -1.0 A`, `|I(step 1)| > 10 * |I(step 0)|`, steady `+8 V` continuation `|I(step 2) - I(step 1)| / |I(step 1)| < 0.25`), Ohmic voltage scaling (`+14 V` vs `+8 V`: `I(step 3) < I(step 2) < 0` and `|I(step 3)| / |I(step 2)|` in `[1.35, 2.15]`, theoretical `14/8 = 1.75`), and `>98%` conduction electron delocalization with net wire drift `meanDx > 0.06` and transverse `stdTvy < 0.08`.
      * `L03` `f1-wide-vs-narrow` (`src/ui/experiments.ts:864-1064`, 4 steps at `8 V`, Metal only): voltmeter bound (`0 < V_wire <= 1.15 * |V_source| = 9.20 V`), series current continuity (`I_wide < -1.0 A`, `I_narrow < -1.0 A`, `|I_wide - I_narrow| / |I_wide| < 0.20` on all 4 steps), constriction Joule heating above the `0.25 eV` ambient bath (`T_wire > 0.25 + 0.05 eV` on Steps 2..3 and monotonic narrowing heating `T_wire(step 3) > T_wire(step 2) > 0.25 eV`; see `docs/KNOWN-INCONSISTENCIES.md` §2.4), and `>98%` delocalization; constriction width scaling (`|I_wide(neck=6)| / |I_wide(neck=3)| >= 1.6`, matching the Tier 1 `F1` linear-width bound `[1.6, 2.4]`, currently `~1.10` on GPU due to `couplePhiToE` / `jAlpha` potential sag) is marked `it.fails` naming `PHYS-2`.
      * `L04` `f4-capacitor` (`src/ui/experiments.ts:1126-1291`, 4 steps: `+4 V, +4 V, -4 V` DC and `8 V` AC): Tier 2 eligible for Steps 1–3 (`stepIndex: 0..2`, `±4 V` DC): voltmeter bound (`|V_cap| <= 1.15 * 4.0 = 4.60 V`), DC charging as fractions of `V_source = 4.0 V` (`V_cap(step 0) > 0.5 * 4.0 = 2.0 V`, `V_cap(step 1) > V_cap(step 0)`, and `V_cap(step 1) > 0.7 * 4.0 = 2.80 V`), RC current decay (`I_in(step 0) < -0.10 A`, `|I_in(step 1)| < 0.5 * |I_in(step 0)|`), and `-4 V` polarity reversal (`V_cap(step 2) < -1.5 V` and reversed surge `I_in(step 2) > +0.15 A` with `|I_in(step 2)| > |I_in(step 1)|` in both `lessons-tier2.test.ts` and `lesson-contracts.test.ts`).
    * **Deferred to `6A-R`, smoke + Metal-vs-Insulator (`6 V` override) & Semimetal-vs-Insulator storyboard relations:** `L01` `f1-materials-first-principles` (`src/ui/experiments.ts:470-645`, 4 steps: `stepIndex: 0` is Metal at `0 V, 0.15 eV`, `stepIndex: 1` is Insulator `E_b = 4.5 eV` at `6 V, 0.25 eV`, `stepIndex: 2` is Semimetal `E_b = 0.04 eV` at `4 V, 0.05 eV`, `stepIndex: 3` is Silicon at `6 V`; `stepIndex: 0, 2` run below the `checkStability` `0.25 eV` floor, and `stepIndex: 2` `I_bar` remains an open semimetal current target after `GPU-ONLY-4A` folded `HOTFIX-3`):
      * In 3-seed storyboard replay (`tests/long/lesson-contracts.test.ts`): non-crash finite smoke + `|V_bar| <= 1.15 * |V_source|` on nonzero-voltage Steps 1..3, `0 V` equilibrium on Step 0 (`|I_bar(step 0)| < 0.20 A`), wide-bandgap Insulator blocking on Step 1 (`|I_bar(step 1)| < 0.15 A`), and Semimetal vs Insulator conduction contrast (`|I_bar(step 2)| > 0.50 A` and `|I_bar(step 2)| > 10 * |I_bar(step 1)|`).
      * In single-seed (`tests/gpu/lessons-tier2.test.ts`): explicit `6 V` override on Step 0 (`session.setSourceVoltage(6.0)`, Metal `E_b = 0`) vs Step 1 (`6 V`, Insulator `E_b = 4.5 eV`), asserting `|I_bar(Metal, 6 V)| > 0.25 A` and `|I_bar(Metal, 6 V)| > 5 * |I_bar(Insulator, 6 V)|`.
    * **Deferred to `PHYS-0B`:** `L04` Step 4 (`stepIndex: 3`, `8 V` AC at `0.25 Hz`, non-crash smoke + `|V_cap| <= 1.15 * 8.0 = 9.20 V` + AC displacement `I_AC,rms > 0.15 A`) and hardened DC dielectric leakage (`it.fails` on `|I_in(step 1)| < 0.005 A`, with the companion norm `Number.isFinite(iStep1) && Math.abs(iStep1) > 0` verified in `beforeAll` or a passing sibling `it(...)` test outside `it.fails`, currently `-0.0667 A` over steps 1000..2000; 10 V breakdown margin stays owned by `PHYS-0B`).
    * **Deferred to `PHYS-0`, smoke + `V_switch` open-gap smoke + `it.fails` coil back-EMF:** `L05` `f5-inductor` (`src/ui/experiments.ts:1293-1467`, 4 steps, `V_source = 8.0 V`): non-crash finite smoke on Steps 0..3, switch-opening gap-voltage smoke check (`steadyClosedI > 0.20 A`, `steadyClosedVSwitch < 0.50 V`, `maxOpenVSwitch > 0.50 V`; note that gap voltage across an open switch rises toward `V_source` even without inductance), and `it.fails` on inductive coil back-EMF `peak |V_coil| > |V_source| = 8.0 V` across `(16, 17) -> (48, 17)` on switch opening (with the companion norm `Number.isFinite(maxKickVCoil) && maxKickVCoil > 0` verified in a passing sibling `it(...)` test or `beforeAll` outside `it.fails`, currently `~2.39 V` vs `> 8.0 V`, owned by `PHYS-0`).
    * **Deferred to `PHYS-3`, smoke + GPU bounds / monotonicity:** `L06` `f7-silicon-temperature` (stepless: finite smoke + thermal carrier monotonicity `|I_silicon(T = 0.65)| > 2 * |I_silicon(T = 0.25)|`), `L07` `f7b-extrinsic-doping` (stepless: finite smoke on `I_N`, `I_P`), `L08` `f8-pn-diode` (4 steps: finite smoke on Steps 0..3, unbiased equilibrium `|V_diode(step 1)| < 0.25 V`, voltmeter bounds `|V_diode(step 2..3)| <= 1.15 * 6.0 = 6.90 V`, and forward-vs-reverse rectification `|I_diode(step 2)| > 5 * |I_diode(step 3)|`), `L10` `f9-mosfet-transistor` (stepless: finite smoke on `I_drain`, `V_gs`).
    * **Legacy layouts, smoke only:** `f3-energy-through-field` and `f6-metal-temperature` (stepless, no `L` number; finite smoke on GPU; Poynting balance owned by `PHYS-2`, `displacementOnly` `R(T)` owned by `PHYS-1`).
    * **No curriculum claim, smoke only:** `sandbox-editor` (stepless; covered by the 12-preset 60-frame GPU run in `tests/gpu/sessionController.test.ts:196-218` and 1-seed smoke in `tests/long/lesson-contracts.test.ts`).
    * **Not implemented, no test yet:** `L09`, `L11`, `L12`, `L13`, `L14`, `L15`. `6C` and `6D` own them.
  * **Tier 2 contracts** apply to trusted lessons only, as relations from first principles: signs, ratios, continuity, RC decay, Joule heating delta, and the `|V| <= 1.15 * |V_source|` bound. Never compare with stored empirical output numbers (ADR-0021 Decision 6). **Critical `it.fails` isolation rule (`G3-2`):** in Vitest, any thrown AssertionError inside an `it.fails(...)` callback (including `NaN`, `0`, or a setup crash) satisfies `it.fails` and turns a broken simulation green. Therefore, every simulation run and its positive finite companion-norm assertion (`Number.isFinite(val) && Math.abs(val) > 0`) MUST execute inside a normal passing `it(...)` test (or `beforeAll`) that caches the measured scalar in a module-scoped variable, and the `it.fails(...)` block MUST only read that cached scalar and assert the failing physics threshold.
  * **Restate `KNOWN_GAPS` & retire CPU comparison suites:** restate all 23 rows of `tests/long/lesson-parity.test.ts`, all 5 checks of `tests/long/feasibility-parity.test.ts`, and all 8 cases (`F1`–`F8`) of `tests/long/feasibility-lesson.test.ts` (36 total entries) in `KNOWN_GAP_RESTATEMENTS: readonly RestatementEntry[]` onto Tier 1 scenarios (`tests/gpu/tier1-*.test.ts`), Tier 2 GPU contracts (`tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`), or named `PHYS-*` / `6A-R` targets; delete `tests/long/lesson-parity.test.ts`, `tests/long/feasibility-parity.test.ts`, and `tests/long/feasibility-lesson.test.ts`, and replace them with the GPU-only `tests/long/lesson-contracts.test.ts`.
  * **CI evaluation (ADR-0021 Decision 13):** measured locally on headless Dawn / Mesa `llvmpipe` (`Mesa 26.0.8, LLVM 21.1.8`): the 19-file stage-oracle, Tier 1 micro-scenario, and lesson-smoke subset (`device`, `layout`, `rng`, `state`, `fields`, `push`, `bonds`, `pump`, `deposit`, `thermostat`, `evaluators`, `engine`, `renderer`, `wgsl-check`, `lesson-parity-smoke`, `tier1-particles`, `tier1-fields`, `tier1-probes`, `tier1-fermi`, 107 tests) runs in **70.34 s** (`< 3 min` budget). Add `"test:gpu:ci"` to `package.json` and a `gpu-smoke` job (`ubuntu-latest`, `timeout-minutes: 15` for 3x–5x hosted runner headroom, `libvulkan1` + `mesa-vulkan-drivers`, `npm run test:gpu:ci`) to `.github/workflows/ci.yml`.
* **Architectural / Design Description:**
  * **Sever `scripts/measure.ts` from `feasibility/gpu-parity.ts` (`G5-1`):**
    * In `scripts/measure.ts`: remove `import { getAdapterString } from '../feasibility/gpu-parity.js'` (`line 19`) and implement `export function getAdapterString(device: GPUDevice): string` directly in `scripts/measure.ts` (reading `(device as unknown as { adapterInfo?: { description?: string; device?: string; vendor?: string } }).adapterInfo` and falling back to `'WebGPU Device'`). This severs `scripts/measure.ts` (and `tests/gpu/lesson-parity-smoke.test.ts` / `tests/long/lesson-contracts.test.ts`) from `feasibility/` and transitive `src/sim/engine.ts` imports.
  * **Decouple `tests/ui/experiments.test.ts` and `tests/ui/lessons.test.ts` from `Engine` (`src/sim/engine.ts`) and `lineCurrent` (`src/sim/diagnostics.ts`):**
    * Note on remaining `Engine` consumers left for `GPU-ONLY-6` (`G2-3`, `G2-4`, `G5-5`): `tests/ui/setup-upload.test.ts` (static initial-buffer comparison), `src/ui/sessionController.ts` (`session.engine`, which backs `session.state` until `GPU-ONLY-6`), `tests/sim/*`, `tests/e2e/*`, `tests/feasibility/*`, and `tests/scripts/measure.test.ts:17-18` (`parseFeasibilityArgs`, `LESSON_WORLD_OVERRIDES`) are owned and retired/rewritten by `GPU-ONLY-6`.
    * In `tests/ui/experiments.test.ts`:
      * Remove `import { Engine } from '../../src/sim/engine.js'` and `import { lineCurrent } from '../../src/sim/diagnostics.js'`; keep `import { evaluateProbe } from '../../src/ui/probes.js'` for the initial static probe finiteness check; import `buildSimState, getGateVoltage, hasInsulatedGate` from `../../src/sim/simState.js`.
      * Retire `'delocalizes >98% of conduction electrons and produces strong collective drift in f2 and f1'` (`lines 206-286`) from `tests/ui/experiments.test.ts` and port it to GPU in `tests/gpu/lessons-tier2.test.ts`.
      * In `'builds valid scenes, passes numerical stability, has valid probes, and steps cleanly for all 12 presets'` (`lines 288-360`): rename to `'builds valid scenes, passes numerical stability, has valid probes, and initializes finite SimState for all 12 presets'`, replace `new Engine(scene, preset.worldOverrides)` (`line 332`) with `const state = buildSimState(scene, preset.worldOverrides)`, assert `state.scene.width === scene.width`, `state.electrons.count > 0`, finite initial `state.grid.{bz,ex,ey}` and `state.electrons.{x,y,vx,vy}`, and finite initial `evaluateProbe(probe, state)` for every default probe, and retire the 10-step CPU loop (`lines 336-358`, covered on GPU by the 12-preset 60-frame test in `tests/gpu/sessionController.test.ts:196-218`).
      * In `'builds f5-inductor spiral coil scene with switch, hollow magnetic core, and default probes'` (`lines 362-420`): keep all static scene, material-count, hollow-core, and default-probe checks (`lines 363-399`) and retire the 20-step closed + 20-step open CPU loop (`lines 401-419`, covered on GPU by `tests/gpu/sessionController.test.ts:440-454` and `tests/gpu/lessons-tier2.test.ts`).
      * In `'builds f9-mosfet-transistor scene and discovers 3 electrodes with insulated Gate'` (`lines 512-534`): replace `const engine = new Engine(scene, preset.worldOverrides)` (`lines 521-528`) with `const state = buildSimState(scene, preset.worldOverrides)` and `hasInsulatedGate(state)`, `getGateVoltage(state)`, `state.pump.electrodes`.
      * Retire `'demonstrates unilateral rectification in f8-pn-diode preset under forward vs reverse bias with zero vacuum escape'` (`lines 567-641`, already ported to GPU in `tests/gpu/sessionController.test.ts:547-616`).
    * In `tests/ui/lessons.test.ts`:
      * Update the `@module` header (`lines 1-12`) so `@invariants` describes the static manifest, schema, `SimState` deserialization, 4-step `70x40` Block A storyboard structure, left-to-right linear rail topology, and cross-lesson material-table reset invariants, with `@see ../gpu/lessons-tier2.test.ts` and `@see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md`.
      * Remove `import { Engine } from '../../src/sim/engine.js'`, `import { lineCurrent } from '../../src/sim/diagnostics.js'`, `import { evaluateProbe } from '../../src/ui/probes.js'`, `import { paintRect }`, and `import { updateMaterialSpec }`; import `buildSimState, getGateVoltage` from `../../src/sim/simState.js`.
      * In `'deserializes every lesson JSON into SimulationSession and simulates stably'` (`lines 104-178`): rename to `'deserializes every lesson JSON into SimulationSession with matching SimState and round-trips losslessly'`, replace `session.buildEngine()` and `new Engine(refScene, session.world)` (`lines 128-160`) with `const simState = session.state` (note: `fromSerializedState` already applies `defaultGateVoltage` to `session.state`, which remains backed by `session.engine` until `GPU-ONLY-6`) and `const refState = buildSimState(refScene, session.world)`, assert `simState.scene.width === state.scene.w`, `simState.scene.height === state.scene.h`, `simState.scene.materials` equal `refScene.materials`, `simState.electrons.count === refState.electrons.count`, `simState.nuclei.count === refState.nuclei.count`, `getGateVoltage(simState) === state.defaultGateVoltage` when defined, and finite initial `simState.electrons.{x,y}[0]` and `simState.grid.{phi,ex,ey,bz}[0]` (retiring the 10-step CPU loop onto `tests/gpu/sessionController.test.ts:196-218`).
      * Move the 5 `Phase 6A` quantitative stepping tests (`L01`–`L05`, `lines 250-406`) to `tests/gpu/lessons-tier2.test.ts`.
      * In `'resets MATERIALS and spotFreeingEnergy when loading another preset after a storyboard material override'` (`lines 408-429`): replace `const refEngine = new Engine(preset.buildScene(), session.world)` and `session.engine.bonds.spotFreeingEnergy` (`lines 422-425`) with `const refState = buildSimState(preset.buildScene(), session.world)` and `expect(session.state.bonds.spotFreeingEnergy).toEqual(refState.bonds.spotFreeingEnergy)`.
    * In `scripts/ladder.ts`: add `'tests/ui/experiments.test.ts'`, `'tests/ui/lessons.test.ts'`, `'tests/gpu/lessons-tier2.test.ts'`, and `'tests/long/lesson-contracts.test.ts'` to `CONFIG.forbiddenImportRules[0].in`, and add a second entry `{ in: ['tests/ui/experiments.test.ts', 'tests/ui/lessons.test.ts'], forbid: ['src/sim/diagnostics.ts'] }` to `CONFIG.forbiddenImportRules` so `lineCurrent` / `diagnostics.ts` is also enforced by `npm run ladder validate`.
  * **Create `tests/gpu/lessons-tier2.test.ts` (single-seed GPU Tier 2 contracts, delocalization, and `L01`–`L05` checks under `vitest.gpu.config.ts`):**
    * Reuse shared `device` via `getTestDevice` / `releaseTestDevice` (`./helpers/device.js`) and wrap each test body in `withValidationScope(device, ...)`.
    * Implement 6 passing GPU tests (which also compute, verify positive finite companion norms on, and cache the scalars for the 2 `it.fails` physics targets so no simulation or companion-norm check ever runs inside `it.fails(...)`):
      1. `delocalizes >98% of conduction electrons and produces collective wire drift in f2-field-before-flow and f1-wide-vs-narrow` (75 warmup frames + 25 drift frames + 38 site-coverage frames via `SimulationController.stepFrameSettled()` and `gpuEngine.readSnapshot()`): asserts delocalized fraction `> 0.98` (tracking electrons in the horizontal wire channel `y in [21, 25)` across `25` drift frames and `38` site-coverage frames), net wire drift `meanDx > 0.06`, `stdTvy < 0.08` on `f2-field-before-flow`, and single-site stuck fraction `< 0.15`.
      2. `L01 (f1-materials-first-principles, deferred 6A-R): steps 0..3 stay finite within 1.15x voltmeter bound and Metal conducts > 5x Insulator under 6 V override`: replays Steps 0..3 (15 frames each) asserting finite `V_bar` / `I_bar` and `|V_bar| <= 1.15 * |V_source|` on nonzero-voltage steps, and then compares Step 0 with explicit `ctrl.session.setSourceVoltage(6.0)` (Metal, `E_b = 0`) vs Step 1 (`6 V`, Insulator `E_b = 4.5 eV`) over 38 warmup + 38 window frames (`|I_bar(Metal, 6 V)| > 0.25 A` and `|I_bar(Metal, 6 V)| > 5 * |I_bar(Insulator, 6 V)|`), always calling `resetMaterialsToDefault()` in `finally`.
      3. `L02 (f2-field-before-flow) Tier 2 contract: zero-bias equilibrium |I(0 V)| < 0.03 A, forward conduction |I(8 V)| > 0.30 A, and Ohmic scaling |I(14 V)| / |I(8 V)| in [1.35, 2.15]`: injects ammeter `I` at `(35, 20) -> (35, 26)` via `ctrl.session.probes` + `ctrl.probeManager.probes` + `ctrl.syncGpuProbes()` and measures `0 V`, `8 V`, and `14 V` over 25 warmup + 50 window frames.
      4. `L03 (f1-wide-vs-narrow) Tier 2 contract: series continuity |I_wide - I_narrow| / |I_wide| < 0.20, voltmeter bound <= 1.15x, neck Joule heating above 0.25 eV bath, and finite neck=3 vs neck=6 currents`: runs 20 warmup + 100 window frames at `8 V` asserting `I_wide < -1.0 A`, `relDiff < 0.20`, `0 < V_wire <= 1.15 * 8.0`, and `tNeck > 0.25 + 0.05`; also measures the default 3-cell neck (`y in [22, 25)`) vs 6-cell neck (`paintRect(scene, 27, 21, 37, 27, MaterialCode.Metal)`) over 50 warmup + 50 window frames, asserts the positive finite companion norms (`Number.isFinite(iNarrowNeck) && iNarrowNeck > 0.5 && Number.isFinite(iWideNeck) && iWideNeck > 0.5`) inside this passing `it(...)`, and caches `l03WidthScalingRatio = iWideNeck / iNarrowNeck`.
      5. `it.fails`: `L03 constriction width scaling: widening neck from 3 to 6 cells increases |I_wide| by >= 1.6x (owned by PHYS-2)`: reads the cached `l03WidthScalingRatio` verified by test 4 and asserts `expect(l03WidthScalingRatio!).toBeGreaterThanOrEqual(1.6)` (matching Tier 1 `F1` `[1.6, 2.4]`).
      6. `L04 (f4-capacitor) Tier 2 contract: Steps 0..2 (+4 V / -4 V DC) RC charging, current decay, and polarity reversal; Step 3 (8 V AC, deferred PHYS-0B) displacement current`: replays Steps 0..2 (`50, 100, 75` frames) asserting `V_cap(step 0) > 0.5 * 4.0`, `V_cap(step 0) < V_cap(step 1)`, `V_cap(step 1) > 0.7 * 4.0`, `V_cap(step 1) <= 4.60`, `I_in(step 0) < -0.10 A`, `|I_in(step 1)| < 0.5 * |I_in(step 0)|`, `V_cap(step 2) < -1.5 V`, and `I_in(step 2) > +0.15 A`; then applies Step 3 (`8 V` AC, 20 warmup + 60 window frames) asserting `|V_cap| <= 9.20 V` and `I_AC,rms > 0.15 A`.
      7. `L05 (f5-inductor, deferred PHYS-0): closed-switch conduction, V_switch open-switch gap voltage smoke check, and finite V_coil companion norm`: adds voltmeter `V_coil` (`(16, 17) -> (48, 17)`), runs 75 closed frames + 20 open frames asserting `steadyClosedI > 0.20 A`, `steadyClosedVSwitch < 0.50 V`, `maxOpenVSwitch > 0.50 V`, and the positive finite companion norm `Number.isFinite(maxKickVCoil) && maxKickVCoil > 0.1` inside this passing `it(...)`, caching `l05MaxKickVCoil = maxKickVCoil`.
      8. `it.fails`: `L05 inductor Faraday back-EMF: opening switch under load produces peak |V_coil| > |V_source| = 8.0 V across coil leads (owned by PHYS-0)`: reads the cached `l05MaxKickVCoil` verified by test 7 and asserts `expect(l05MaxKickVCoil!).toBeGreaterThan(8.0)`.
  * **Replace `tests/long/{lesson-parity,feasibility-parity,feasibility-lesson}.test.ts` with GPU-only `tests/long/lesson-contracts.test.ts`:**
    * Delete `tests/long/lesson-parity.test.ts`, `tests/long/feasibility-parity.test.ts`, and `tests/long/feasibility-lesson.test.ts`, and update line 4 of `tests/gpu/lesson-parity-smoke.test.ts` to cite `tests/long/lesson-contracts.test.ts`.
    * Create `tests/long/lesson-contracts.test.ts` with a complete `@module` header, zero `feasibility/` or `src/sim/engine.ts` imports, and export `RestatementEntry` (`{ source: 'lesson-parity' | 'feasibility-parity' | 'feasibility-lesson'; key: string; target: 'tier1' | 'tier2' | 'PHYS-0' | 'PHYS-0B' | 'PHYS-1' | 'PHYS-2' | 'PHYS-3' | '6A-R'; verification: string }`) and `KNOWN_GAP_RESTATEMENTS: readonly RestatementEntry[]` containing all 36 entries (`23` from `lesson-parity.test.ts`: `f1-materials-first-principles:2:I_bar` -> `6A-R`, `f2-field-before-flow:1:I` & `3:I` -> `tier2`, `f1-wide-vs-narrow` `0..3:V_wire` [4], `0:I_narrow` & `1..3:I_wide,I_narrow` [7], `2..3:T_wire` [2] -> `tier2`, `f3-energy-through-field:-1:I_wire` -> `PHYS-1`, `f4-capacitor:2:V_cap` -> `tier2`, `f5-inductor:1..3:V_switch` [3] -> `PHYS-0`, `f8-pn-diode:1,3:V_diode` [2] -> `PHYS-3`; `5` from `feasibility-parity.test.ts`: `F7_free_T03`, `F7_free_T08`, `F7_T08_gt_T03`, `F1_crossings`, `gaussGrowth_lt_1e-3` -> `tier1`; `8` from `feasibility-lesson.test.ts`: `F1` -> `PHYS-2`, `F2` -> `tier1`, `F3` -> `PHYS-2`, `F4` -> `PHYS-0B`, `F5` -> `PHYS-0`, `F6` -> `PHYS-1`, `F7` -> `tier1`, `F8` -> `PHYS-3`).
    * In `beforeAll` (`timeout: 3_600_000`), replay all 11 interactive presets across `SEEDS = [1, 2, 3]` on `WebGPUEngine` (`WARM_STEPS = 400`, `WINDOW_STEPS = 600`) via `SimulationController` + `replayLessonSteps`, plus a 1-seed smoke window on `sandbox-editor`, a 3-seed `T = 0.25 eV` vs `T = 0.65 eV` sweep on `f7-silicon-temperature` (`L06`), and a 3-seed open-switch transient on `f5-inductor` (`L05`, `V_coil` at `(16, 17) -> (48, 17)`), and write the report to `artifacts/long/lesson-contracts.json`. All 3-seed assertions evaluate the 3-seed ensemble mean (`mean(gpuRawSeedMeans)`).
    * Register `it` / `it.fails` tests for:
      * `KNOWN_GAP_RESTATEMENTS` completeness check (`23` `lesson-parity` + `5` `feasibility-parity` + `8` `feasibility-lesson` = `36` entries, all with non-empty `verification`).
      * Finite raw & HUD 3-seed means for every probe across all 29 step/stepless windows (plus `sandbox-editor`).
      * `1.15x` GPU voltmeter bounds (`|gpuMean| <= 1.15 * |V_source|`) on every nonzero-voltage step with `V_bar`, `V_wire`, `V_cap`, or `V_diode`.
      * `L02` 3-seed Tier 2 relational contracts (`|I(step 0)| < 0.25 A`, `I(step 1) < -1.0 A`, `I(step 2) < -1.0 A`, `|I(step 1)| > 10 * |I(step 0)|`, `|I(step 2) - I(step 1)| / |I(step 1)| < 0.25`, `I(step 3) < I(step 2) < 0`, and `|I(step 3)| / |I(step 2)|` in `[1.35, 2.15]`).
      * `L03` 3-seed Tier 2 relational contracts (`I_wide < -1.0 A`, `I_narrow < -1.0 A`, `|I_wide - I_narrow| / |I_wide| < 0.20` on Steps 0..3, `T_wire > 0.25 + 0.05 eV` on Steps 2..3, and monotonic narrowing heating `T_wire(step 3) > T_wire(step 2) > 0.25 eV`).
      * `L04` 3-seed Tier 2 relational contracts on Steps 0..2 (`V_cap(step 0) > 0.5 * 4.0`, `V_cap(step 0) < V_cap(step 1)`, `V_cap(step 1) > 0.7 * 4.0`, `I_in(step 0) < -0.10 A`, `|I_in(step 1)| < 0.5 * |I_in(step 0)|`, `V_cap(step 2) < -1.5 V`, `I_in(step 2) > +0.15 A`, `|I_in(step 2)| > |I_in(step 1)|`, and positive finite companion norm `Number.isFinite(iStep1) && Math.abs(iStep1) > 0` verified inside the passing `L04` `it(...)` test), plus a separate `it.fails` test reading the verified `iStep1` scalar and asserting the `PHYS-0B` hardened DC blocking target (`Math.abs(iStep1) < 0.005`).
      * `L01` 3-seed storyboard relations (`|I_bar(step 0)| < 0.20 A` at `0 V`, `|I_bar(step 1)| < 0.15 A` for Insulator at `6 V`, and Semimetal vs Insulator `|I_bar(step 2)| > 0.50 A` and `|I_bar(step 2)| > 10 * |I_bar(step 1)|`, deferred `6A-R`).
      * `L05` 3-seed open-switch gap voltage smoke (`steadyClosedI > 0.20 A`, `maxOpenVSwitch > 0.50 V`, and positive finite companion norm `Number.isFinite(maxKickVCoil) && maxKickVCoil > 0.1` verified inside the passing `L05` `it(...)` test) and a separate `it.fails` test reading the verified `maxKickVCoil` scalar and asserting the open-switch coil back-EMF target (`maxKickVCoil > 8.0`, owned by `PHYS-0`).
      * `L06` (`f7-silicon-temperature`) 3-seed thermal carrier monotonicity (`|I_silicon(T = 0.65)| > 2 * |I_silicon(T = 0.25)|`, deferred `PHYS-3`).
      * `L08` (`f8-pn-diode`) 3-seed unbiased equilibrium (`|V_diode(step 1)| < 0.25 V`) and forward-vs-reverse rectification (`|I_diode(step 2)| > 5 * |I_diode(step 3)|`, deferred `PHYS-3`).
  * **CI Headless Dawn / `llvmpipe` Job (`package.json`, `.github/workflows/ci.yml`, `AGENTS.md` §1, `docs/AGENT-COMMANDS.md`):**
    * In `package.json`: add `"test:gpu:ci": "bash scripts/test-gpu.sh tests/gpu/device.test.ts tests/gpu/layout.test.ts tests/gpu/rng.test.ts tests/gpu/state.test.ts tests/gpu/fields.test.ts tests/gpu/push.test.ts tests/gpu/bonds.test.ts tests/gpu/pump.test.ts tests/gpu/deposit.test.ts tests/gpu/thermostat.test.ts tests/gpu/evaluators.test.ts tests/gpu/engine.test.ts tests/gpu/renderer.test.ts tests/gpu/wgsl-check.test.ts tests/gpu/lesson-parity-smoke.test.ts tests/gpu/tier1-particles.test.ts tests/gpu/tier1-fields.test.ts tests/gpu/tier1-probes.test.ts tests/gpu/tier1-fermi.test.ts"`.
    * In `.github/workflows/ci.yml`: add a `gpu-smoke` job (`runs-on: ubuntu-latest`, `timeout-minutes: 15`) that checks out the repo, sets up Node 24.x with npm cache, installs `libvulkan1` and `mesa-vulkan-drivers` (`sudo apt-get update && sudo apt-get install -y --no-install-recommends libvulkan1 mesa-vulkan-drivers`), runs `npm ci`, and runs `npm run test:gpu:ci`. Update `.github/workflows/ci.yml:3-6`, `AGENTS.md` §1 ("Local-only suites"), and `docs/AGENT-COMMANDS.md` so all three state that `npm run test:gpu:ci` runs in CI via headless Dawn + Mesa `llvmpipe` (`gpu-smoke`), while full `npm run test:gpu` and `npm run test:long` (~18–22 min GPU-only storyboard suite) remain local-only.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-5: Scoped Tier-2 Lesson Contracts & CI Evaluation** according to this handoff file. Keep `npm run typecheck` green after each step.

  1. Inline `getAdapterString` in `scripts/measure.ts` (removing the `feasibility/gpu-parity.js` import), decouple `tests/ui/experiments.test.ts` and `tests/ui/lessons.test.ts` from `Engine` and `lineCurrent` as specified in Architectural Description (updating `tests/ui/lessons.test.ts` `@module` header and `CONFIG.forbiddenImportRules` in `scripts/ladder.ts`).
  2. Create `tests/gpu/lessons-tier2.test.ts` with the single-seed GPU delocalization test, `L01` smoke + `6 V` Metal-vs-Insulator override test, `L02`/`L03`/`L04` Tier 2 relational contracts, `L05` switch-opening gap-voltage smoke test, and the two `it.fails` targets (`L03` constriction width scaling `>= 1.6x` owned by `PHYS-2` and `L05` coil back-EMF `> 8.0 V` owned by `PHYS-0`). Verify every positive finite companion norm inside the passing sibling `it(...)` test and cache the scalar for `it.fails(...)` (never assert companion norms or run simulations inside `it.fails(...)`).
  3. Create `tests/long/lesson-contracts.test.ts` (3-seed GPU-only storyboard replay, `1.15x` voltmeter bounds, `L02`/`L03`/`L04` Tier 2 relational contracts, `L01`/`L06`/`L08` storyboard relations, `L04` `PHYS-0B` and `L05` `PHYS-0` `it.fails` targets reading scalars whose positive finite companion norms were verified in passing `it(...)` tests, and the 36-entry `KNOWN_GAP_RESTATEMENTS`), update `tests/gpu/lesson-parity-smoke.test.ts` line 4, and delete `tests/long/lesson-parity.test.ts`, `tests/long/feasibility-parity.test.ts`, and `tests/long/feasibility-lesson.test.ts`.
  4. Add `"test:gpu:ci"` to `package.json`, add the `gpu-smoke` job (`timeout-minutes: 15`, `libvulkan1` + `mesa-vulkan-drivers` + `npm run test:gpu:ci`) to `.github/workflows/ci.yml`, and update `.github/workflows/ci.yml:3-6`, `AGENTS.md` §1, and `docs/AGENT-COMMANDS.md`.
  5. Run `npm run typecheck && npm run headers:audit && npm test && npm run test:gpu:ci && bash scripts/test-gpu.sh tests/gpu/lessons-tier2.test.ts && timeout --kill-after=10s 2700s npm run test:long && npm run build`. Then execute the 2-commit closeout sequence (`checkMutationGate` in `scripts/ladder.ts` checks `git diff <gitHead> -- src/ tests/ :!tests/scripts/**` on `GPU-ONLY-1/2/3`):
     - **Commit 1:** Stage and commit all `tests/` (`tests/ui/`, `tests/gpu/`, `tests/long/`), `scripts/`, `package.json`, `.github/workflows/ci.yml`, `AGENTS.md`, and `docs/AGENT-COMMANDS.md` changes first so `src/` and `tests/` are clean at `HEAD`.
     - **Hardened Mutation Run:** Run `npm run mutation:hardened -- docs/audits/GPU-ONLY-3-mutants.json`, `npm run mutation:hardened -- docs/audits/GPU-ONLY-2-mutants.json`, and `npm run mutation:hardened -- docs/audits/GPU-ONLY-1-mutants.json` so all 3 reports record `gitHead` matching Commit 1 and `srcTreeClean: true`. Make no `src/` or non-script `tests/` edits after Commit 1. No mutant may stay `SURVIVED` or `INVALID`.
  6. Append to `docs/logs/WORKER-LOG.md`, run `npm run ladder done GPU-ONLY-5 --no-clip`, run `npm run graph:semantic` (`BypassSandbox: true`), and commit the updated `docs/audits/GPU-ONLY-{1,2,3}-mutation-report.json`, `docs/IMPLEMENTATION-LADDER.md`, `docs/logs/WORKER-LOG.md`, `artifacts/long/lesson-contracts.json`, and `graphify-out/*` in **Commit 2**.
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** `GPU-ONLY-1`, `GPU-ONLY-2`, `GPU-ONLY-3`
  * **Checkpoint `GPU-ONLY-5-1`:** `tests/ui/experiments.test.ts` and `tests/ui/lessons.test.ts` import no `Engine` or `src/sim/diagnostics.ts` (both enforced by `CONFIG.forbiddenImportRules` in `scripts/ladder.ts`), `scripts/measure.ts` imports nothing from `feasibility/`, `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts` pass on `WebGPUEngine` with zero stored empirical output snapshots, `tests/long/{lesson-parity,feasibility-parity,feasibility-lesson}.test.ts` are deleted, and `npm run test:gpu:ci` passes under 3 minutes (~70 s on `llvmpipe`).
  * **Goldfish Focus:** G2: verify all hook points in `tests/ui/experiments.test.ts`, `tests/ui/lessons.test.ts`, `scripts/measure.ts`, `scripts/ladder.ts`, `package.json`, and `.github/workflows/ci.yml` against the live files. G3: verify that every `KNOWN_GAPS` row from `lesson-parity.test.ts` (23), `feasibility-parity.test.ts` (5 checks), and `feasibility-lesson.test.ts` (8 cases) is accounted for in `KNOWN_GAP_RESTATEMENTS` (36 entries) and that no Tier 2 contract embeds empirical output snapshots (ADR-0021 Decision 6). G4: verify that the GPU relational thresholds on `L02`, `L03`, and `L04` Steps 0..2 match the 3-seed GPU measurements in `artifacts/long/lesson-parity.json` and single-seed GPU runs, and that `L03` width scaling (`>= 1.6`, `PHYS-2`), `L04` `< 0.005 A` leakage (`PHYS-0B`), and `L05` `|V_coil| > 8.0 V` flyback (`PHYS-0`) are registered with `it.fails` and positive companion-norm assertions. G5: verify that `GPU-ONLY-6` can cleanly delete `src/sim/engine.ts`, `feasibility/`, and the remaining legacy suites after `GPU-ONLY-5`.
  * **[Handoff Note]:** The classification also lives in `docs/KNOWN-INCONSISTENCIES.md` §2.5. Update both together. The count of 18 is 12 presets plus 6 planned lessons, 6 presets have storyboards, and treating a storyboard as the "new architecture" is the elephant's reading, which the owner confirms at this phase's code-fit pass.
  * **[Handoff Note]:** If a trusted lesson fails its first-principles contract, it is a physics defect, not a test to relax: mark it `it.fails`, name the owner and reclassify it.
  * **[Handoff Note]:** From GPU-ONLY-4A, 2026-11-07 (superseded in detail by the Functional and Architectural bullets above where `L01` includes `6 V` Metal-vs-Insulator and Semimetal-vs-Insulator relations and `L05` includes the `V_switch` open-gap smoke check alongside the `it.fails` `V_coil` back-EMF check): 4A leaves the CPU stepping tests in tests/ui, and this phase owns them. Reading them on the GPU needs readSnapshot or syncTo, and GPU-ONLY-6 cannot delete Engine until they are gone. tests/ui/experiments.test.ts: 'delocalizes >98%' becomes a Tier 2 contract or retires with its covering test named; 'builds valid scenes ... steps cleanly for all 12 presets' keeps its static checks and retires its stepping onto the 12-preset case in tests/gpu/sessionController.test.ts; the f5-inductor case keeps its scene checks and its stepping becomes smoke or it.fails (PHYS-0); the f8-pn-diode rectification case retires onto the f8-pn-diode case in tests/gpu/sessionController.test.ts (deferred, PHYS-3). tests/ui/lessons.test.ts: the 10-step smoke loop retires onto the same 12-preset case; L01 becomes smoke (6A-R); L02 and L03 become Tier 2 contracts; L04 becomes a Tier 2 contract for its +-4 V steps, with step 4 deferred (PHYS-0B); L05 becomes it.fails (PHYS-0). Static schema checks stay.
  * **[Handoff Note]:** Drift audit of GPU-ONLY-4B, 2026-11-09: scripts/measure.ts is now GPU-only (runAppMeasurement, replayLessonSteps, StepWindow, getAdapterString, AppMeasureContext). Retire tests/long/lesson-parity.test.ts, tests/long/feasibility-parity.test.ts, and the 65-to-88-minute CPU-only tests/long/feasibility-lesson.test.ts in GPU-ONLY-5 as planned so npm run test:long runs only GPU suites.
  * **[Handoff Note]:** Code-fit pass 2026-11-09: confirmed 18-lesson classification (12 presets in STAGE1_EXPERIMENTS, 6 with 4-step storyboards, plus 6 planned L09, L11-L15) in src/ui/experiments.ts and docs/KNOWN-INCONSISTENCIES.md §2.5. Enumerated all Engine/lineCurrent sites in tests/ui/experiments.test.ts and tests/ui/lessons.test.ts. Measured GPU observables on llvmpipe (Mesa 26.0.8, LLVM 21.1.8) via SimulationController + WebGPUEngine and 3-seed artifacts/long/lesson-parity.json: L01 6V Metal vs Insulator (1.814 A vs 0.079 A), L02 0V vs 8V (0.007 A vs 1.765 A, 100% delocalized) and 3-seed steps 0..3 (-0.105, -3.893, -4.240, -6.922 A, ratio 14V/8V = 1.633), L03 8V continuity (relDiff 0.014..0.063 < 0.20, dT +0.071..+0.350 eV > 0.05 eV) and neck=6 vs neck=3 width ratio (1.098 < 1.6 -> it.fails owned by PHYS-2), L04 steps 0..2 DC charging/decay/reversal (V_cap +3.437 -> +3.869 -> -3.069 V, I_in -0.300 -> -0.067 -> +0.586 A; step 1 |I_in| = 0.067 A > 0.005 A -> it.fails owned by PHYS-0B) and step 3 8V AC (I_AC,rms = 3.588 A), L05 switch-open V_switch gap smoke (1.402 V > 0.50 V) and coil back-EMF (peak |V_coil| = 2.388 V < 8.0 V -> it.fails owned by PHYS-0). Measured 19-file headless Dawn stage-oracle + Tier 1 micro-scenario + smoke CI subset (107 tests) in 70.34s (< 3 min budget).
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G2-1, G2-2, G2-3, G2-4, G2-5, G2-6, G3-1, G3-2, G3-3, G3-4, G3-5, G3-6, G4-1, G4-2, G4-3, G4-4, G5-1, G5-2, G5-3, G5-5; REJECT G5-4: GPU-ONLY-5 touches no src/ files and deletes the 3 CPU-vs-GPU long suites (~115 min), reducing test:long to ~18 min; splitting into 5A and 5B would force running the 64-mutant upstream hardened gate (GPU-ONLY-1/2/3) twice because both touch non-script tests/. Specified the exact Commit 1 -> mutation:hardened -> Commit 2 closeout sequence in Agent Prompt steps 5-6.
  * **[Handoff Note]:** Verified 2026-11-09: tests/gpu/lessons-tier2.test.ts (8/8 in 125.4s; L03 sets session.setSourceVoltage(8.0) before rebuildEngines, L04 samples V_cap over second half f >= floor(frames/2)), npm run test:gpu:ci (19 files, 107 tests in 85.1s), tests/long/lesson-contracts.test.ts (24/24 in 1840.7s; 3-seed L06 iT025Mean=0.089 A vs iT065Mean=0.979 A, L05 steadyClosedIMean=0.316 A, maxOpenVSwitchMean=1.567 V, maxKickVCoilMean=1.711 V), and hardened mutation regression GPU-ONLY-3 (37/37), GPU-ONLY-2 (13/13), GPU-ONLY-1 (14/14).

---

## Phase `GPU-ONLY-6`: Delete the CPU Solver & Legacy Suites, Unify Test Routing

* **Phase ID:** `GPU-ONLY-6`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-5`
* **Depended On By (Downstream):** `TOOLS-2`
* **Functional Description:**
  * **Delete whole:** `src/sim/engine.ts`, `src/sim/bondDynamics.ts`, `src/sim/forces.ts`, `src/sim/thermostat.ts`, `src/sim/field.ts`, `feasibility/**`, `bench/cpu-step.ts`.
  * **Finish the splits, keeping only:**
    * `deposit.ts`: `depositCharge`.
    * `poisson.ts`: `solvePoissonInit`, `relaxDirichletPhi`, `gaussError` (`tests/gpu/engine.test.ts` asserts Gauss with the pump on).
    * `pump.ts`: `ContactSite`, `PumpState` and `ElectronPump` with every member except `apply()` and private helpers reachable only from it (`candidateBuffer`, `ensureCandidateBuffer`, `DIRS`, `TEMP_E`); drop its `Engine`, `Rng`, and `voltageBetween` imports. `src/webgpu/state.ts` reads `getState()`, `minusCentroid` and `plusCentroid`.
    * `diagnostics.ts`: `Rect`, `regionTemperature`, `voltmeterSampleCount`, `voltageBetween`, `lineCurrent`, `CrossingCounter` (static readers used by `evaluateProbe` in `src/ui/probes.ts` and Tier-1 helpers). Delete `regionCharge`, `poyntingFluxIn`, `inwardFraction`, `joulePower`, `fieldEnergyIn`, `gridJoulePower`.
  * **Keep whole:** `materials`, `scene`, `world`, `psu`, `morph`, `bonds`, `particles`, `rng`, `simState`, `setupGrid`.
  * **Session (`src/ui/sessionController.ts`):** remove `Engine` (import, `SimulationSession.engine`, `SimulationController.cpuEngine`, and the `:2838-2840` `cpuEngine !== session.engine` branch); `buildEngine()` keeps its name and returns `buildSimState(...)` with the same temperature and gate order and the same `StabilityError` (assigning `this.state = this.buildEngine()` at `:967`); keep `getCpuEngine: () => SimState` on `GpuWarmupHookContext` (`:350, 372`) so `src/ui/app.ts:1598` is untouched. With no `gpuEngine`, `stepFrame`, `stepFrameSettled` and `singleStep` return without stepping or advancing `simTime` (removing `:2700-2702`), and lesson warmup is skipped. Rewrite the `@module` line and every header invariant that names `Engine`, `cpuEngine` or CPU warmup. Update `tests/ui/app.test.ts:1793-1800` so the no-GPU `SimulationController.applyLessonStep` branch asserts `expect(cpuCtrl.simTime).toBe(0)`.
  * **Tests, per file:** apply the verdict table in Architectural. Delete `tests/sim/{bondDynamics,engine,engineStages,fermi,field,forces,high-voltage,inductor-spike,mosfet,pn-junction,voltmeterCalibration}.test.ts`, `tests/e2e/tier*.test.ts`, `tests/feasibility/**`, `tests/webgpu/evaluators-port.test.ts`, `tests/ui/setup-upload.test.ts`. Keep and rewrite onto setup code: `tests/sim/{bonds,deposit,diagnostics,morph,poisson,psu,pump}.test.ts` and `tests/sim/helpers.ts` (same path, trimmed). Keep untouched: `tests/sim/{rng,scene,simState,world}.test.ts`, `tests/webgpu/evaluators-morph.test.ts` (with `S1`/`S2` added to `tests/sim/simState.test.ts`). Rewrite `tests/webgpu/layout.test.ts` off `withMaterialOverrides`; drop the feasibility test in `tests/scripts/measure.test.ts`; update `tests/ui/app.test.ts:1793-1800` for the no-GPU warmup no-op.
  * **Exit criteria:** 100% pass on Tier 1, setup and UI suites; every removed conservation assertion (`totalCharge`, energy, momentum, Gauss) has a named GPU counterpart in the closeout table; semiconductor and inductance targets may stay deferred or `it.fails` with a named `PHYS-*` owner.
  * Append the ADR-0021 amendment (text in Architectural), set ADR-0021 to `Accepted`, end its Transition section, and remove interim wording from `AGENTS.md`, `src/sim/AGENTS.md`, `docs/architecture.md`, `docs/AGENT-COMMANDS.md`, `docs/KNOWN-INCONSISTENCIES.md`, the README and the skills.
* **Architectural / Design Description:**
  * **Salvage before deleting `feasibility/`:** `createF7Scene` and `createF5SpiralScene` (`feasibility/scenes.ts`) → `bench/scenes.ts` for `bench/run.ts`. Nothing else outside the suite imports `feasibility/`: `mean`/`sampleSd` are already local to `tests/long/lesson-contracts.test.ts`, and `getAdapterString` is inlined in `scripts/measure.ts`.
  * **`tests/sim/helpers.ts` stays at its path** (consumers: `tests/gpu/{adversarial-limits,engine,evaluators,pump}.test.ts`, `tests/webgpu/diagnostics.test.ts`, `tests/sim/bonds.test.ts`; mutant targetTests `M12`, `N1`, `N2`, `U1`, `U2`). Keep `MID_WIRE_LINE`, `openBatteryScene`, `loopWithSwitchScene`, `metalBlockScene`, `totalCharge` and any helper a kept test still uses; delete `measuredSourceVoltage`, `meanBoundDisplacementX`, `seedGaussianPulseTravellingPlusX`, `peakEyX`, `fillLinear`, `maxContinuityResidual`, `chargeOf`, `boundCount`, `freeCount`, `meanVxOfFree`, `assertTopologyInvariants` and the `Engine`/`FieldGrid`/`depositCharge`/`slotAnchor`/`voltageBetween` imports.
  * **Test verdicts for `deposit`, `diagnostics`, `pump`, `bonds`, `psu`, `poisson`, `morph`:** keep tests of retained functions; delete tests that step, call `apply`, `depositCurrent`, `depositSegment`, `depositRibbonTransfer` or bond dynamics, or assert `pump.transfers` (which stays `0` without `apply()`). Record each removal with its GPU counterpart (`tests/gpu/evaluators.test.ts` momentum, energy, charge and residuals; `tests/gpu/engine.test.ts` Gauss with pump; `tests/gpu/bonds.test.ts`; `tests/gpu/pump.test.ts`; `tests/gpu/tier1-*.test.ts`). Retype `FieldGrid` to `SetupGrid`. Verdicts by test title (line numbers at `2857c35` in brackets; match by title, not line):
    * `deposit.test.ts`: keep 'Poisson init satisfies Gauss and 2D falloff' [32], 'depositCharge conserves total charge' [57], 'solvePoissonInit on neutral grid leaves zero E' [84]. Delete 'current deposit satisfies continuity to machine precision' [14], 'long segment deposit keeps Gauss exact' [44], 'depositCurrent with stationary particle deposits zero current' [68], 'depositCurrent repeatedly deposits without error and preserves continuity' [75].
    * `diagnostics.test.ts`: keep 'voltageBetween in a uniform field' [32], 'CrossingCounter counts signed crossings' [38], 'lineCurrent integrates J across a line' [126] and both 'lineCurrent inverts sign when endpoints are swapped…' tests [256, 271]. From 'pump supports negative target voltage (reverse polarity) and rebuild() swaps contacts' [214], keep only the static `rebuild()` centroid-swap assertions on a new `ElectronPump` and drop its stepping and `transfers` prefix. Delete the other eleven: 'pump stops at setpoint on open circuit' [46], 'pump keeps Gauss exact' [56], 'open switch blocks current, closed switch conducts' [64], 'pump operates at low voltage without deadband lockup' [80], 'survives extreme voltage' [92], 'static uniform E and B give zero net Poynting flux' [103], 'regionCharge and fieldEnergyIn diagnostics' [110], 'gridJoulePower uses fieldEnergyIn node inclusion' [119], 'Poynting theorem holds for a vacuum pulse' [135], 'depositRibbonTransfer preserves exact Gauss law…' [176], 'absorbing boundary Bz sponge damps edge Bz…' [241].
    * `pump.test.ts`: keep 'excludes insulated gate ContactPlus from active pump sites and centroids' [8], 'falls back to all contact sites when zero conduction-connected sites exist' [65], 'evaluates instantaneous voltages without startup ramp on insulated gates' [82]. Rewrite onto `buildSimState` + `refreshElectrodes(state)`, dropping `engine.step()`: 'insulated gate electrodes are strictly excluded from pump sink and source roles…' [236], 'tracks activeLowSites and activeHighSites dynamically…' [266], 'syncContactShielded shields all electrode nuclei…' [372]; each rewrite asserts active-terminal sets or shielding flags, never `transfers`. Delete, because they assert `transfers`: [124], [170], [188] 'multi-electrode scenes with 3+ terminals…', [213], [294] 'does not self-transfer when conduction electrodes have equal voltage…', [314], [343].
    * `bonds.test.ts`: keep '3×3 silicon: 12 shared + 12 dangling spots, 36 electrons, neutral' [21], 'acceptor leaves exactly one vacancy; donor adds one free electron' [33], 'metal: one free electron per site, no spots' [44], 'Phase 3 parameterized Material…' [378]; these hold the population `totalCharge` assertions. Delete 'freeing is energy-continuous' [52], 'capture conserves total energy and momentum' [93], 'hop at equidistant point is energy-continuous…' [165], 'slot invariants hold when hot' [253], 'applyCapture: <0.05ms…' [329], and the `bondDynamics.js` import (counterparts: `tests/gpu/bonds.test.ts` capture/hop momentum and invariants under load).
    * `psu.test.ts`: keep 'discovers contiguous electrodes with flood-fill…' [14], 'discovers electrodes painted with unified Contact/psu material…' [76], 'evaluates insulated gate AC and DC voltages with 1.0 ramp…' [267]. Rewrite 'evaluates AC and DC waveforms and pins Dirichlet potential on grid.phi…' [101] onto `buildSimState` + `advanceClock(state, 1); refreshElectrodes(state)` per step. Delete [163], [217], [301], [335], which step `Engine` or assert `transfers`.
    * `poisson.test.ts`: keep all seven tests (all exercise `relaxDirichletPhi`); retype `FieldGrid` → `SetupGrid`.
    * `morph.test.ts`: in both tests, replace `new Engine` with `buildSimState`, drop the `engine.step()` loops, and replace `engine.totalCharge()` with `totalCharge(state.nuclei, state.electrons)`; keep every `totalCharge === 0` assertion and the `S11` slot-occupant check.
  * **Headers:** in the same step that changes code, rewrite the `@module`/`@scope`/`@invariants` of `src/sim/deposit.ts`, `src/sim/diagnostics.ts`, `src/sim/pump.ts` and `src/ui/sessionController.ts` to list only the retained symbols and behaviour. In `sessionController.ts` that means the `@module` line plus every `@invariants` bullet that names `Engine`, `cpuEngine`, "dual-engine" or CPU warmup. Give the new `bench/scenes.ts` a full `@module` header. Moved `tests/gpu/*` files keep their headers with updated paths. Remove the now-unused `prevTime` (`SimulationController.applyLessonStep`) together with the no-GPU `simTime` increment.
  * **Routing:** move `tests/webgpu/fields.test.ts` → `tests/gpu/fields-wgsl.test.ts` (`tests/gpu/fields.test.ts` already exists), and `tests/webgpu/{stages,diagnostics}.test.ts` → `tests/gpu/`. Fix relative imports (`../gpu/helpers/` → `./helpers/`), and remove the three explicit entries from `vitest.config.ts` and `vitest.gpu.config.ts`. Keep two configs; `npm test` stays Dawn-free.
  * **Tooling in the same commit as the deletion:** `CONTRACT_SOURCE_DIRS` and its prose in `scripts/export-graph-docs.ts` (`:178, 212, 224`), the `@scope` of `scripts/audit-headers.ts` (`:4`, `listFiles` throws `ENOENT` on a missing directory), `tsconfig.json` `include` (`:13`), and the `feasibility` and `bench:cpu` scripts in `package.json` (`:20, 22`). Broaden `CONFIG.forbiddenImportRules[0].in` in `scripts/ladder.ts` to `src/**`, `tests/**`, `scripts/**`, `bench/**` (except `tests/scripts/ladder-mutation-gate.test.ts`).
  * **Mutation oracles:** `GPU-ONLY-2` `S1`/`S2` lose `tests/sim/engineStages.test.ts`. Retarget both to `tests/sim/simState.test.ts`: `S1` by replaying `populate(scene, state.world, new Rng(scene.seed))` on a metal scene and comparing initial `electrons.x` and `electrons.y` exactly (with companion `expectPositiveNorm('state.electrons.x', ...)`); `S2` on a metal scene with `DEFAULT_WORLD` (`dirichletRelaxation: false`), asserting `expectPositiveNorm('state.grid.rho', state.grid.rho)`, `expectPositiveNorm('state.grid.phi', state.grid.phi)`, `expectPositiveNorm('state.grid.ex', state.grid.ex)` and `expect(gaussError(state.grid)).toBeLessThan(1e-9)` (prototyped and confirmed `KILLED` via `mutation:baseline`: `13/13 KILLED | 0 SURVIVED | 0 INVALID`). Edit `docs/audits/GPU-ONLY-2-mutants.json` `targetTest`/`analyticalOracle` in the same commit.
  * `SimState.crossingCounters` keeps `CrossingCounter[]`: `applySnapshot` writes `electronCount` (`src/webgpu/state.ts:1156-1157`), so the `{ x0, y0, x1, y1 }` narrowing is withdrawn.
  * `docs/audits/VER-5F-mutants.json` targets `src/sim/field.ts` and `tests/sim/voltmeterCalibration.test.ts` and cannot run again; its only regression consumer, `FIX-5F`, is `DONE`. Record this in the ADR-0021 amendment and keep the audit files.
  * **ADR-0021 amendment text:** append verbatim to `docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md`:
    > `## Amendment (November 2026) — Split keep-lists after GPU-ONLY-6`
    > `Supersedes the Split row of Decision 3. poisson.ts also keeps gaussError, an isolated static Gauss residual used by Tier-1 tests. pump.ts keeps ElectronPump without apply(), because src/webgpu/state.ts reads its state and centroids. diagnostics.ts keeps Rect, regionTemperature, voltmeterSampleCount, voltageBetween, lineCurrent and CrossingCounter: they read setup arrays and never advance time, and evaluateProbe and Tier-1 helpers use them. GPU-ONLY-2 mutants S1 and S2 moved to tests/sim/simState.test.ts. docs/audits/VER-5F-mutants.json can no longer run; its regression consumer FIX-5F is DONE, and the files stay as a record. The Consequences line on --engine gpu has been obsolete since GPU-ONLY-4B: npm run measure is GPU-only. Transition ends: Status Accepted.`
  * Graphify drops deleted files without `--force`, and `merge` retires their saved nodes. Never pass `--force`.
* **Mutation Regression:** `GPU-ONLY-1`, `GPU-ONLY-2`, `GPU-ONLY-3`
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase GPU-ONLY-6: Delete the CPU Solver & Legacy Suites, Unify Test Routing** according to this handoff file.

  0. Pre-flight: `npm run graph:daemon:status`; refresh semantic graph labels only if the handoff lists stale ones. Read `src/sim/AGENTS.md` and `src/webgpu/AGENTS.md`. `BypassSandbox: true` for `git add`/`commit` and Dawn runs.
  1. Re-list the import surface (`grep` for `sim/(engine|field|forces|bondDynamics|thermostat|deposit|poisson|pump|diagnostics)`, `feasibility/`, `sim/helpers`, and `as unknown as`) and diff it against the handoff table; stop and `npm run ladder note GPU-ONLY-6` on any extra consumer. Confirm `snapshotEnergy`, `snapshotTotalCharge` and `snapshotMomentum` are covered in `tests/gpu/evaluators.test.ts`.
  2. Salvage `createF7Scene`/`createF5SpiralScene` → `bench/scenes.ts` (with a full `@module` header); rewrite `tests/webgpu/layout.test.ts` onto `updateMaterialSpec` + `resetMaterialsToDefault`; drop the feasibility test from `tests/scripts/measure.test.ts`.
  3. `src/ui/sessionController.ts`: remove `Engine` and `cpuEngine` (keeping `getCpuEngine` on `GpuWarmupHookContext`); `buildEngine()` → `buildSimState`; no-GPU `stepFrame`, `stepFrameSettled`, `singleStep` and warmup do nothing; remove the unused `prevTime`; rewrite the `@module` line and every header invariant naming `Engine`, `cpuEngine` or CPU warmup; update `tests/ui/app.test.ts:1793-1800` so the no-GPU `applyLessonStep` branch expects `cpuCtrl.simTime === 0`. Run `npx vitest run tests/ui/app.test.ts tests/ui/canvas-divergence.test.ts` (full `typecheck` runs in step 5 after the doomed files are deleted).
  4. Finish the splits exactly as listed (`deposit`, `poisson` + `gaussError`, `pump` minus `apply`, `diagnostics` six symbols); trim `tests/sim/helpers.ts` in place; rewrite the kept `tests/sim/*` files onto `SetupGrid`/`buildSimState`, recording every removed assertion with its GPU counterpart in the closeout table.
  5. Delete the listed files. In the same commit, edit `CONTRACT_SOURCE_DIRS` (`scripts/export-graph-docs.ts`), `scripts/audit-headers.ts` `@scope`, `tsconfig.json` `include`, `package.json` scripts and `CONFIG.forbiddenImportRules`. Move the three `tests/webgpu/` Dawn files (`fields` → `tests/gpu/fields-wgsl.test.ts`) and edit both Vitest configs. Run `npm run typecheck && npm test`.
  6. Retarget `S1`/`S2` in `docs/audits/GPU-ONLY-2-mutants.json` to `tests/sim/simState.test.ts` with the oracles in Architectural; run `npm run mutation:baseline -- docs/audits/GPU-ONLY-2-mutants.json` to confirm `13/13 KILLED`.
  7. Governance: append the ADR-0021 amendment (text in the handoff), set `Accepted`, end Transition; update `AGENTS.md`, `src/sim/AGENTS.md` (the singularity-guard and isotropic-stencil bullets name `Engine` and `src/sim/forces.ts`; restate them on `src/webgpu/stages/push.ts` and `snapshotEnergy`), `docs/architecture.md`, `docs/AGENT-COMMANDS.md`, `docs/KNOWN-INCONSISTENCIES.md`, README and skills. Never rewrite an ADR body.
  8. Verify, logging each run to a file: `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run test:gpu:ci && npm run test:long && npm run build && npm run headers:audit && npm run graph:docs && npm run ladder:validate`. Commit all `src/` and `tests/` changes.
  9. `npm run mutation:hardened -- docs/audits/GPU-ONLY-1-mutants.json`, `-2-`, `-3-`; require 0 `SURVIVED` and 0 `INVALID`; commit the reports; make no `src/` or `tests/` edit afterwards.
  10. `npm run ladder done GPU-ONLY-6`, then `npm run graph:semantic` (Antigravity only).
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `GPU-ONLY-6-1`:** Re-list the import surface at the code-fit pass.
  * **Goldfish Focus:** G2: verify every consumer in the import table against the live tree (`src/ui/probes.ts`, `src/webgpu/state.ts` pump reads, `tests/sim/helpers.ts` consumers, `tests/webgpu/layout.test.ts`); confirm no retained function loses a caller's behaviour. G3: the `S1`/`S2` replacement oracles are independent of the code under test and are not stored snapshots; each removed conservation assertion maps to a live GPU test. G4: the no-GPU `stepFrame`/warmup no-ops do not change any `tests/ui/` expectation (`tests/ui/canvas-divergence.test.ts` all-preset walk; `tests/ui/app.test.ts:1793-1800` updated for no-GPU warmup no-op).
  * **[Handoff Note]:** Spec repaired 2026-11-09 from opus pre-flight: GPU-ONLY-2/4B/5 handoff notes folded into Functional/Architectural; crossingCounters narrowing withdrawn (applySnapshot writes electronCount).
  * **[Handoff Note]:** Code-fit pass 2026-11-09: verified B1-B8 and M1-M6 against live tree 0bbf0a2 (import surface for engine/field/forces/bondDynamics/thermostat/deposit/poisson/pump/diagnostics/feasibility/tests-sim-helpers; as unknown as casts only WebGPUEngine fakes; @see sweep clean; listFiles ENOENT on missing feasibility/; tests/gpu/fields.test.ts collision; mutation overlap S1/S2/S11/M12/N1/N2/U1/U2/GPU-ONLY-3 S1-S3; reports fresh at 5ca0c54). Prototyped in disposable worktree /tmp/ec-proto: (a) sessionController no-GPU no-ops (keeping getCpuEngine on GpuWarmupHookContext for src/ui/app.ts:1598 and removing :967/:2700-2702/:2838-2840): tests/ui/canvas-divergence.test.ts 34/34 passed in 17.20s (:327-354 in 1463ms), full npm test uncovered tests/ui/app.test.ts:1793-1800 asserting old CPU warmup simTime (86/86 pass once updated to expect cpuCtrl.simTime === 0) and tsc order dependency on 4 doomed files; (b) S1 and S2 retargeted to tests/sim/simState.test.ts: S2 is KILLED (not equivalent) on metal scene with DEFAULT_WORLD (expectPositiveNorm rho/phi/ex + gaussError < 1e-9), mutation:baseline 13/13 KILLED | 0 SURVIVED | 0 INVALID.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G1-6, G2-1, G2-2, G2-3, G2-4, G2-5, G2-6, G2-7, G2-8, G2-9, G3-1, G3-2, G3-3, G5-1, G5-2
  * **[Handoff Note]:** Closeout (commit a456012): Deleted CPU solver modules (src/sim/{engine,bondDynamics,forces,thermostat,field}.ts), feasibility/**, bench/cpu-step.ts, and legacy CPU/e2e/feasibility/parity test suites. Salvaged createF5SpiralScene and createF7Scene into bench/scenes.ts. Finished module splits (deposit.ts: depositCharge; poisson.ts: solvePoissonInit, relaxDirichletPhi, gaussError; pump.ts: ContactSite, PumpState, ElectronPump without apply(); diagnostics.ts: Rect, regionTemperature, voltmeterSampleCount, voltageBetween, lineCurrent, CrossingCounter). Removed Engine and cpuEngine from src/ui/sessionController.ts (buildEngine -> buildSimState; no-GPU stepping and warmup are no-ops; getCpuEngine retained on GpuWarmupHookContext). Moved Dawn tests tests/webgpu/{fields->fields-wgsl,stages,diagnostics}.test.ts into tests/gpu/ and unified vitest.config.ts and vitest.gpu.config.ts. Retargeted GPU-ONLY-2 S1 and S2 to tests/sim/simState.test.ts. Closeout table of removed assertions -> GPU counterparts: (1) deposit.test.ts Esirkepov continuity & segment Gauss -> tests/gpu/deposit.test.ts, tests/gpu/evaluators.test.ts (continuityResidual), tests/gpu/tier1-fields.test.ts; (2) diagnostics.test.ts pump setpoint/Gauss/switch/low-V/extreme-V, Poynting flux/theorem, regionCharge/fieldEnergyIn/gridJoulePower, ribbon Gauss, Bz sponge -> tests/gpu/pump.test.ts, tests/gpu/engine.test.ts (Gauss with pump), tests/gpu/diagnostics.test.ts, tests/gpu/tier1-fields.test.ts (D'Alembert & Mur ABC), tests/gpu/tier1-probes.test.ts, PHYS-2 (Poynting balance); (3) pump.test.ts & psu.test.ts active transfer assertions -> tests/gpu/pump.test.ts, tests/gpu/stages.test.ts; (4) bonds.test.ts & bondDynamics.test.ts freeing/capture/hop energy & momentum conservation, slot invariants, interface release -> tests/gpu/bonds.test.ts, tests/gpu/evaluators.test.ts (snapshotEnergy, snapshotMomentum, snapshotTotalCharge); (5) engine.test.ts, engineStages.test.ts, forces.test.ts, field.test.ts, fermi.test.ts -> tests/gpu/{engine,push,fields,thermostat,tier1-particles,tier1-fields,tier1-fermi,tier1-conservation,tier1-convergence}.test.ts; (6) high-voltage.test.ts, inductor-spike.test.ts, mosfet.test.ts, pn-junction.test.ts, voltmeterCalibration.test.ts, tests/e2e/tier*.test.ts, tests/feasibility/** -> tests/gpu/{adversarial-limits,tier1-probes,tier1-relations,lessons-tier2,lesson-parity-smoke}.test.ts, tests/long/lesson-contracts.test.ts, and deferred owners PHYS-0 (inductor back-EMF), PHYS-0B (dielectric leakage), PHYS-1 (F6.1 energy & R(T)), PHYS-2 (F1 width scaling & F3 Poynting), PHYS-3 (semiconductor PN/MOSFET), 6A-R (L01); (7) evaluators-port.test.ts & setup-upload.test.ts -> retired temporary transition checks (covered by tests/webgpu/evaluators.test.ts, tests/gpu/evaluators.test.ts, tests/gpu/state.test.ts). Verification: typecheck 0 errors; npm test 54/54 files (911/911 tests); test:gpu 29/29 files (188/188 tests); test:gpu:ci 19/19 files (107/107 tests); test:long 1/1 file (24/24 tests); headers:audit 62 files, 0 errors, 0 warnings; build 818.4kb; ladder:validate clean. Mutation hardened at a456012: GPU-ONLY-1 14/14 KILLED, GPU-ONLY-2 13/13 KILLED, GPU-ONLY-3 37/37 KILLED (0 SURVIVED, 0 INVALID).
  * **[Handoff Note]:** Drift audit of GPU-ONLY-6, 2026-11-10 (a456012, c96333d): all slated files deleted; tests/webgpu/{fields,stages,diagnostics} moved to tests/gpu (fields-wgsl); mutation reports GPU-ONLY-1/2/3 at a456012 = 14/14, 13/13, 37/37 KILLED, 0 SURVIVED, 0 INVALID, srcTreeClean; mutation-gate GPU-ONLY-6 passes; complete_worker 4/4 gates; typecheck 0; headers:audit 62 files 0 errors 0 warnings; graph:docs --check clean; npm test 54 files / 911 tests in 83 s (was 70 files / 108 s); ADR-0021 Accepted with Split keep-list amendment; no src/ reference to Engine/cpuEngine. Remaining stale text: feasibility/ still listed as a search root in scripts/goldfish-guard.mjs and the repo-tools Claude Goldfish prompt (scheduled on TOOLS-2).

---

## Phase `TOOLS-2`: On-Demand RTX Chrome Backend for measure and test:long

* **Phase ID:** `TOOLS-2`
* **Status:** DONE
* **Depends On (Upstream):** `GPU-ONLY-6`
* **Depended On By (Downstream):** `GPU-ONLY-7`, `CI-2`, `DOCS-2`, `TOOLS-3`, `TOOLS-4`, `TOOLS-5`
* **Functional Description:**
  * **Problem:** `npm run measure` and `npm run test:long` run only on headless Dawn / `llvmpipe`, a CPU renderer (~18–22 min for `tests/long/lesson-contracts.test.ts`). `scripts/gpu-session.mjs` can already start a headless Windows Chrome on the RTX 3070 and tear it down, but nothing routes the measurement code through it (`docs/AGENT-COMMANDS.md`, GPU Session: deferred to `GPU-ONLY-4B`/`GPU-ONLY-5`, never delivered). `PERF-1` Stages B and C specified the same capability; this phase absorbs them.
  * **Deliver:**
    * `npm run measure -- --preset <id> --backend chrome` (default `--backend dawn`; `--engine gpu` stays a no-op), running the same `runAppMeasurement` code on the RTX.
    * `npm run test:long:rtx`: `tests/long/lesson-contracts.test.ts` on the RTX 3070 with an unchanged assertion set.
    * `scripts/gpu-session.mjs`: an exported `withChromeSession`, a per-profile lock and background-throttling flags; its port, profile, vendor and teardown invariants stay unchanged.
    * **On-demand visual checks (owner decision, 2026-11-10; completes `PERF-1` Stage B):** `scripts/cdp-visual-check.mjs` starts its own headless Chrome through `withChromeSession` (default adapter `nvidia`, `--adapter intel` optional) and, when nothing answers on `http://127.0.0.1:8124/`, its own dev server (`node scripts/serve.js --local-only`); it stops each one only if it started it. The operator's Chrome on `9222` and any already-running server are reused or left alone, never stopped.
  * **Exit criteria:** three real runs, each recorded with `npm run ladder note TOOLS-2` (adapter string, wall time, profile-scoped survivor count `0`): (1) `npm run test:long:rtx`, capped at 20 minutes; (2) the timing comparison (Architectural); (3) one cold-start `scripts/cdp-visual-check.mjs` run with no server and no session Chrome running beforehand, leaving no session Chrome, no `.server-info.json` from its own server, and nothing answering on the port it used. A contract that fails on the RTX but passes on `llvmpipe` is a finding for the elephant, never a reason to change a tolerance.
* **Architectural / Design Description:**
  * **Owner decisions (2026-11-09):** sequential between `GPU-ONLY-6` and `GPU-ONLY-7`; port `9333` (the `gpu-session` default); no app server: the page host is the session's own CDP origin; one persistent profile per GPU.
  * **Measurement core:** move every type plus `parseMeasureArgs`, `replayLessonSteps`, `runAppMeasurement`, `formatMeasureReport` and `getAdapterString` from `scripts/measure.ts` to `scripts/measure-core.ts`, with zero `node:` imports and zero `process` references (today `scripts/measure.ts` imports `node:child_process`, `node:path` and `node:url` at the top and reads `process.argv` at module scope in `isMainModule`). `scripts/measure.ts` keeps `main`, the Dawn flock and `runMainWithEngine`, and re-exports the core so `tests/long/lesson-contracts.test.ts` and `tests/scripts/measure.test.ts` imports stay valid. `--backend chrome` skips the Dawn flock and runs through `withChromeSession({ adapter: 'nvidia' })`.
  * **Collector:** move the replay half of `tests/long/lesson-contracts.test.ts` (the `beforeAll` replays, `runSingleReplay`, `runSandboxSmoke`, `runInductorTransientSeed`, `planPresetSteps`, `mean`, `sampleSd`, `SEEDS`/`WARM_STEPS`/`WINDOW_STEPS`, artifact types) to `tests/long/helpers/lessonContractsCollect.ts` as `collectLessonContracts(device): Promise<LessonContractsArtifact>`, with no `fs`, `path`, `vitest`, `webgpu` or `tests/gpu/helpers/device.ts` import. The test file keeps every assertion and the "all GPU replays in `beforeAll`" invariant. `beforeAll` collects through Dawn (`getTestDevice`) or, when `EC_GPU_SESSION_CDP` is set, through Chrome; it rebuilds the per-step `Map` from `artifact.steps`, writes `artifacts/long/lesson-contracts.json` from Node, and asserts in a passing `it(...)` that the artifact's adapter is the vendor named by `EC_GPU_ADAPTER` when that is set.
  * **Browser execution:** bundle in memory with esbuild (`platform: 'browser'`, `format: 'iife'`, `write: false`). Open a tab on `http://127.0.0.1:<cdpPort>/json/version` (a secure context, the same host `queryVendor` uses) and inject with `Runtime.evaluate`. Start without awaiting, poll a `globalThis` status object every 1–2 s, stream `Runtime.consoleAPICalled`, and cap at the `vitest.long.config.ts` timeout. `JSON.stringify` turns `NaN` into `null`, and the collector emits `NaN` for missing channels, so encode non-finite numbers explicitly and revive them in Node; a field-by-field round-trip test goes in `tests/scripts/`. Reuse `createDefaultTransport` and `assertLoopback127` from `scripts/cdp-visual-check.mjs`.
  * **Never (measurement path):** start any app server for `measure`/`test:long:rtx` (code is injected into the CDP-origin tab); touch port `9222` or `localhost:8124`; edit `src/`.
  * **Visual-check path:** the on-demand server is `node scripts/serve.js --local-only` (binds `127.0.0.1` only; verified 2026-11-10 that Windows Chrome reaches a WSL loopback-only listener under mirrored networking). Read the actual port from `.server-info.json` (serve.js auto-increments past a busy port), wait until `/` answers, and stop it with `SIGTERM` (its handlers remove `.server-info.json` and dispose esbuild). Storage is cleared only on the `127.0.0.1:<port>` origin, never `localhost`. `--url` overrides skip server management.
  * **Shared-state caveats (code-fit 2026-11-10):** `SERVER_INFO_FILE` is a single `.server-info.json` at the repo root (`scripts/server-utils.js`), and an on-demand `serve.js` rebuilds the shared `dist/app.js` from the same source. Record the PID the check spawned and stop only that PID; before stopping, re-read `.server-info.json` and leave it in place if its `pid` is not the spawned one (the operator started a server meanwhile). Never edit `scripts/serve.js` or `scripts/server-utils.js` behaviour in this phase.
  * **No run over 20 minutes (owner rule, 2026-11-10):**
    * Timing comparison: `npm run measure -- --preset f2-field-before-flow --step 3 --seeds 1 --json` once with `--backend dawn` and once with `--backend chrome`; record both wall times and the ratio. Never the full long suite on llvmpipe for timing.
    * Dawn path check: a new `tests/gpu/lesson-contracts-collect.test.ts` runs `collectLessonContracts` on one preset, one seed, short warm/window, asserting finite channels and the artifact shape; it runs in `npm run test:gpu`. This phase does not rerun the full `npm run test:long` on llvmpipe.
    * `test:long:rtx` runs under `timeout 20m`; on timeout, record the partial wall time as a finding and propose a split of `tests/long/lesson-contracts.test.ts`, do not raise the cap.
  * **Tooling fixes from the `GPU-ONLY-6` drift audit:** drop `feasibility/` from the search roots in `scripts/goldfish-guard.mjs`, the Claude Goldfish prompt in `.agents/tools/repo-tools/src/core.mjs` and `references/goldfish-contract.md`; make `resolve_goldfish` skip appending a resolution note that already exists (a second call with `operatorApproved: true` duplicated it); make the graphify-daemon tests stop the `scripts/graphify-daemon.mjs run` processes they start in `/tmp/ec-script-test-*`.
  * **Session (`scripts/gpu-session.mjs`):**
    * Keep profile `C:\temp\ec-session-nvidia`, which holds the shader cache (RTX 1.9 s warm vs 7.8 s cold for `tests/gpu/thermostat.test.ts`), and port `9333`.
    * Add an flock on `/tmp/electron-canvas-chrome-<adapter>.lock`, re-entrant through `ELECTRON_CANVAS_CHROME_LOCK_HELD=1`, timeout `GPU_LOCK_TIMEOUT`, exit `75` on conflict; copy the pattern of `scripts/test-gpu.sh`. Two sessions on one profile currently collide: Chrome hands the second launch to the first instance, then the second session's teardown stops the first's processes.
    * Chrome sessions never take `/tmp/electron-canvas-gpu.lock`.
    * Find and stop Windows processes only through the profile-filtered `Get-CimInstance Win32_Process` query. A WSL `spawn` returns the Linux PID of the interop proxy, and `tasklist` shows no command lines, so never use `taskkill` by image name, `tasklist` or `nvidia-smi`, and never `--gpu-preference`.
    * Add `--disable-background-timer-throttling`, `--disable-renderer-backgrounding` and `--disable-backgrounding-occluded-windows`.
    * Update `scripts/gpu-session.d.mts` and `tests/scripts/gpu-session.test.ts` (lock re-entrancy, teardown on throw and on signal, 9222 refused).
  * **Commands:** `"test:long:rtx": "node scripts/gpu-session.mjs --adapter nvidia -- npx vitest run --config vitest.long.config.ts tests/long/lesson-contracts.test.ts"`. It does not go through `scripts/test-gpu.sh`, because no Dawn device is created.
  * **Boundaries:** `CONFIG.forbiddenImportRules[0].in` already covers `scripts/**` and `tests/**` since `GPU-ONLY-6`, and it only checks CPU-solver imports, so it is not the browser-safety guard. Instead, add a test in `tests/scripts/` that bundles `scripts/measure-core.ts` and `tests/long/helpers/lessonContractsCollect.ts` with esbuild (`platform: 'browser'`, `write: false`) and fails on any `node:`/`fs`/`path`/`webgpu`/`vitest` import. Every new script gets a `@module` header. Update `docs/AGENT-COMMANDS.md` (GPU Session, removing the stale deferral), `AGENTS.md` §1 (`test:long:rtx`, `--backend`), and append an ADR-0012 amendment: the Chrome backend pins no Dawn instance; teardown order is page close → `Browser.close` → profile sweep.
  * **Contracts fixed by the Goldfish review (2026-11-10, binding):**
    * `withChromeSession({ adapter, port = 9333, lockTimeoutS = Number(process.env.GPU_LOCK_TIMEOUT ?? 600) }, fn: (cdpBase: string) => Promise<T>, deps?): Promise<T>`. It takes the per-profile lock first, by holding a `flock` child the way `acquireGpuLock` does in `scripts/mutation-runner.mjs` (lock file `/tmp/electron-canvas-chrome-<adapter>.lock`; skipped when `ELECTRON_CANVAS_CHROME_LOCK_HELD=1`, which it sets for children). Failures throw typed errors and never exit: `ChromeLockTimeoutError` (lock not acquired; CLI maps it to exit 75), `ChromeNotReadyError` (4), `WrongAdapterError` (3), `PortBusyError` (2). Teardown always runs in `finally`.
    * **Signals:** `withChromeSession` never calls `process.exit`. It registers its teardown on a shared LIFO cleanup stack (new helper in `scripts/gpu-session.mjs`); one SIGINT/SIGTERM/SIGHUP handler runs the whole stack (visual-check server first, then Chrome) and then exits 130/143/129. `runSession` keeps its exit codes by running on top of `withChromeSession`. Update `scripts/gpu-session.d.mts` and test signal teardown with an injected handler, never a real `process.exit`.
    * **Navigation race:** after `PUT /json/new?<cdpBase>/json/version`, poll `document.readyState === 'complete' && isSecureContext && !!navigator.gpu` (100 ms, 10 s cap) before injecting; reuse `createDefaultTransport` and `assertLoopback127`.
    * **Adapter check fails closed:** the injected runner and the Dawn path return `adapterInfo: { vendor, architecture, description }` read from `GPUAdapter.info` (Chrome) or `device.adapterInfo` (Dawn) alongside `getAdapterString`. When `EC_GPU_ADAPTER` is set, a passing `it(...)` asserts `adapterInfo.vendor === EC_GPU_ADAPTER`; a missing vendor fails the test.
    * **Non-finite encoding:** encode `NaN`, `Infinity` and `-Infinity` as `{ "$num": "NaN" | "Infinity" | "-Infinity" }` and revive them in Node; the round-trip test covers all three and `-0`. Teardown order: close the tab (`/json/close/<id>`), then `Browser.close`, then the profile sweep.
    * **Collector signature:** `collectLessonContracts(device, opts?: { presetIds?: string[]; seeds?: number[]; warm?: number; window?: number; includeSiliconSweep?: boolean; includeInductorTransient?: boolean; includeSandboxSmoke?: boolean })`, defaults equal to today's suite. The `f7-silicon-temperature` sweep and the `f5-inductor` transient run only when enabled and their preset is in `presetIds`; otherwise the artifact fields are `null`, never a crash. The short GPU test uses one preset, one seed, warm 40, window 60, all extras off.
    * **Identical assertions on both backends:** the test file rebuilds every module-level binding `beforeAll` sets today (`summaryByPresetStep`, `allStepSummaries`, `sandboxSmokeFinite`, `siliconTempSweep`, `inductorTransient`) from the artifact, whichever backend produced it; the `it`/`it.fails` blocks are untouched, and `l04Step1LeakageCurrent`/`l05MaxKickVCoil` keep being set inside their passing `it` blocks.
    * **Visual-check CLI:** `scripts/cdp-visual-check.mjs` gains `--session nvidia|intel` (default `nvidia`): it launches Chrome through `withChromeSession` and, when `--url` is not given and nothing answers on `http://127.0.0.1:8124/`, the `--local-only` server. Passing `--cdp <url>` keeps today's behaviour (attach to an existing Chrome such as `9222`, launch nothing). Session and server management live in `runCli`; `runVisualCheck` stays transport-only. Update `scripts/cdp-visual-check.d.mts`.
    * **Server stop:** SIGTERM the spawned PID, await its exit (5 s), then SIGKILL. `scripts/serve.js` currently removes `.server-info.json` unconditionally on exit; change `removeServerInfo` (`scripts/server-utils.js`) to remove the file only when its `pid` equals `process.pid`, with a test. This supersedes the "never edit serve.js/server-utils.js behaviour" caveat above for this one guard.
    * **Daemon orphans:** `tests/scripts/graph-pipeline.test.ts` already stops the daemon in `afterEach`; the leak comes from a daemon it cannot stop by pid file (the lost-pid-file case). Kill that child by its recorded PID in the test, and assert no `graphify-daemon.mjs run` process from the test repo remains.
    * **Done gate:** an RTX-only Tier-2 contract failure is a finding (ladder note with both backends' means; the elephant schedules it) and does not block `ladder done`. A `test:long:rtx` timeout at 20 minutes blocks it: split the suite (for example by `presetIds` across two Vitest invocations in `test:long:rtx`) until each part finishes under 20 minutes, without dropping any assertion.
  * **Mutation staleness:** no mutant has a `targetTest` under `tests/long/` or `scripts/`, and this phase edits no `src/`, so it carries no `Mutation Regression` field.
  * D3cold parking is not asserted, because no probe is known that reads it without waking the GPU. The gate asserts that the CDP port is closed and no profile process remains.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase TOOLS-2: On-Demand RTX Chrome Backend for measure and test:long** according to this handoff file.

  0. `BypassSandbox: true` for `/mnt/c`, PowerShell, CDP, host network and git writes. Never touch port `9222` or `localhost:8124` storage, and no `src/` edits. Port `8124`, `dist/app.js` and `.server-info.json` are touched only by the on-demand visual-check server in step 6, under the rules in Architectural (reuse an answering server; stop only the PID you spawned).
  1. Split `scripts/measure.ts` into `scripts/measure-core.ts` (no `node:` imports, no `process`) plus the CLI, which re-exports the core. Add `--backend dawn|chrome`. Run `npm run typecheck && npm test`.
  2. Extend `scripts/gpu-session.mjs`: `withChromeSession`, the per-profile flock (`ELECTRON_CANVAS_CHROME_LOCK_HELD=1`, exit 75), the throttling flags. Keep profile, port `9333`, the vendor check and the CIM profile-filtered teardown. Update `scripts/gpu-session.d.mts` and `tests/scripts/gpu-session.test.ts`.
  3. Browser runner: esbuild in-memory IIFE injected via `Runtime.evaluate` into a tab on `http://127.0.0.1:<cdpPort>/json/version`; start without awaiting, poll a `globalThis` status, stream the console, encode `NaN`/`Infinity` explicitly. Reuse `createDefaultTransport` and `assertLoopback127` from `scripts/cdp-visual-check.mjs`. Add a JSON round-trip test in `tests/scripts/`.
  4. Move the replay half of `tests/long/lesson-contracts.test.ts` to `tests/long/helpers/lessonContractsCollect.ts`; keep every assertion in the test file; `beforeAll` picks Dawn or Chrome from `EC_GPU_SESSION_CDP` and asserts the adapter vendor when `EC_GPU_ADAPTER` is set. Add `test:long:rtx` to `package.json`. Add both new files to `CONFIG.forbiddenImportRules[0].in`.
  5. Headers and docs: `@module` on every new file; `npm run headers:audit`; `docs/AGENT-COMMANDS.md` GPU Session; `AGENTS.md` §1; ADR-0012 amendment.
  6. On-demand visual checks in `scripts/cdp-visual-check.mjs` (Chrome via `withChromeSession`, server via `serve.js --local-only` only when none answers), with tests in `tests/scripts/cdp-visual-check.test.ts` for reuse, start-and-stop, and stop-on-failure. Apply the three tooling fixes from Architectural.
  7. Verify, logging to files: `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build && npm run graph:docs && npm run ladder:validate` (`test:gpu` includes the new short collector test). Do not run the full llvmpipe `npm run test:long`.
  8. Real runs: `timeout 20m npm run test:long:rtx`; the timing comparison (`--backend dawn` vs `--backend chrome`, one preset, one seed); one cold-start visual check. Record adapter strings, wall times, the dawn/chrome ratio and a profile-scoped `chrome.exe` count of 0 after exit with `npm run ladder note TOOLS-2 "<text>"`. Record an RTX-only contract failure with both backends' means; do not change any tolerance.
  9. Commit, `npm run ladder done TOOLS-2`, then `npm run graph:semantic` (Antigravity only).
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-2-1`:** Code-fit pass after `GPU-ONLY-6` lands: re-read the `src/ui/sessionController.ts` import graph (the browser bundle must not reach `src/sim/engine.ts`), the `scripts/measure.ts` split points and the `tests/long/lesson-contracts.test.ts` line ranges; prototype one injected preset step on the RTX.
  * **Goldfish Focus:** G2: no contact with `8124`, `9222`, `localhost:8124`, `dist/` or `.server-info.json`; `scripts/measure-core.ts` and the collector import nothing Node-only. G3: the assertion set is identical across `--backend dawn` and Chrome; `NaN` survives the JSON round trip; the vendor check fails closed. G4: teardown on throw, on SIGINT/SIGTERM and on a lock timeout; two concurrent sessions on one profile serialize instead of killing each other.
  * **[Handoff Note]:** Upstream GPU-ONLY-6 complete: CPU solver and legacy suites deleted; scripts/measure.ts and vitest.long.config.ts (tests/long/lesson-contracts.test.ts) are strictly GPU-only.
  * **[Handoff Note]:** Code-fit prototype 2026-11-10 (partial; full code-fit pass still owed before Goldfish): after GPU-ONLY-6, an esbuild IIFE (--platform=browser) of src/ui/sessionController.ts + src/webgpu/device.ts + src/ui/probes.ts bundles to 487 KB with 0 node: references. Injected via Runtime.evaluate into a tab on the session's own CDP origin (/json/version) under node scripts/gpu-session.mjs --adapter nvidia: adapter vendor nvidia, architecture ampere; SimulationController on f2-field-before-flow, seed 1: engine build 952 ms, 600 steps (150 frames with stepFrameSettled) in 1,616 ms, about 2.7 s per 1,000 steps vs 18 s on llvmpipe per PERF-1 (about 6.7x, unverified for long runs); whole session including Chrome start and teardown 11.3 s wall; profile-scoped chrome.exe count after exit 0. Not yet checked: measure.ts split line ranges, lesson-contracts line ranges, cdp-visual-check on-demand server path.
  * **[Handoff Note]:** Code-fit pass 2026-11-10: verified against post-GPU-ONLY-6 tree 7e6768b. scripts/measure.ts split points: node: imports lines 16-18, process use only in main/runMainWithEngine/isMainModule (865-935); everything from getAdapterString (30) to formatMeasureReport (815) is device-injected and Node-free apart from those imports. tests/long/lesson-contracts.test.ts collector half: mean/sampleSd 300-318, constants 320-323, artifact types 325-376, planPresetSteps 378, runSingleReplay 437, runSandboxSmoke 489, runInductorTransientSeed 519, beforeAll 593-698 (fs/path writes at its end stay in the test). Browser bundle of sessionController+device+probes: 487 KB, 0 node: refs (prototype in earlier note: RTX ampere, 600 steps 1.6 s, 11.3 s session, 0 survivors). scripts/gpu-session.mjs exports profileFor/parseSessionArgs/chromeArguments/runSession, 10 tests; scripts/cdp-visual-check.mjs exports runVisualCheck/runCli/createDefaultTransport/assertLoopback127, 14 tests. measure already parses --seeds/--step/--json, so the timing comparison needs only --backend. serve.js --local-only binds 127.0.0.1 and Windows Chrome reaches it (verified). Added shared-state caveat for .server-info.json/dist/app.js.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G2-1, G4-5, G5-1, G1-2, G2-3, G1-3, G2-5, G4-1, G4-2, G1-4, G2-6, G3-3, G4-4, G5-3, G1-5, G3-1, G1-6, G2-2, G4-3, G2-4, G3-5, G4-7, G5-2, G2-7, G3-2, G3-4, G4-6, G5-4; REJECT G5-5: Splitting would add a phase on the critical path; the workstreams share gpu-session.mjs and are each small, and the budget (< 100 tasks) covers them.
  * **[Handoff Note]:** Exit-criteria runs verified (2026-11-10): (1) test:long:rtx (20m cap): adapter 'nvidia (ampere)' (vendor=nvidia, architecture=ampere), wall time 285.42 s (285,417 ms; Vitest 278.37 s), 25/25 tests passed (0 RTX-only contract failures), profile-scoped chrome.exe survivor count 0, port 9333 closed after exit. (2) Timing comparison (npm run measure -- --preset f2-field-before-flow --step 3 --seeds 1 --json): --backend dawn adapter 'llvmpipe: Mesa 26.0.8-1ubuntu0.3 (LLVM 21.1.8)' (vendor=mesa, architecture=software), wall time 28.86 s (28,855 ms); --backend chrome adapter 'nvidia (ampere)' (vendor=nvidia, architecture=ampere), wall time 11.71 s (11,708 ms end-to-end; 8.35 s to device destroy), Dawn/Chrome wall ratio 2.46x (3.46x to device destroy), profile-scoped chrome.exe survivor count 0. (3) Cold-start visual check (scripts/cdp-visual-check.mjs --label tools2-cold): adapter 'nvidia (ampere)' via withChromeSession, on-demand serve.js --local-only on http://127.0.0.1:8126/, wall time 8.17 s (8,170 ms), PASS (options=12, screenshots=2, errors=0), profile-scoped chrome.exe survivor count 0, port 9333 closed, spawned .server-info.json removed, and nothing answering on http://127.0.0.1:8126/ after exit.
  * **[Handoff Note]:** Drift audit of TOOLS-2, 2026-11-10 (5c51b33): complete_worker 4/4 gates; no src/ change; typecheck 0; headers:audit 63 files 0 errors 0 warnings; graph:docs --check clean; npm test 54 files / 923 tests in 59 s. Deliverables present: scripts/measure-core.ts (Node-free, browser-bundle test in tests/scripts/measure.test.ts), --backend dawn|chrome, withChromeSession with typed errors, shared LIFO cleanup and per-profile flock, $num NaN/Infinity encoding, collector with options plus tests/gpu/lesson-contracts-collect.test.ts, pid-guarded removeServerInfo, on-demand visual checks. Real runs: test:long:rtx 285 s, 25/25 pass, 0 RTX-only failures (vs ~18-22 min on llvmpipe); timing f2 step 3 seed 1 dawn 28.9 s vs chrome 11.7 s (2.46x end-to-end, 3.46x to device destroy); cold visual check 8.2 s; 0 survivors each. Remediation: cdp-visual-check default --session intel (owner energy rule), tests and AGENT-COMMANDS updated. Caveat: the cold check ran with the owner's serve:lan up, so startOnDemandServer was forced by probe injection. Follow-ups scheduled: TOOLS-4 (browser:up/down on Intel, before UX-0); UX-3 moved post-release.

---

## Phase `TOOLS-5`: Parallel Seeds in the RTX Long Suite

* **Phase ID:** `TOOLS-5`
* **Status:** READY
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** None (tooling; see the approved order)
* **Functional Description:**
  * **Goal (owner request, 2026-11-10):** `npm run test:long:rtx` keeps the RTX at about 20–30 % utilisation, because `collectLessonContracts` (`tests/long/helpers/lessonContractsCollect.ts`) runs its seeds one after another on one device in one Chrome tab. Every per-seed loop awaits each replay: the preset replays, the `f7-silicon-temperature` `T = 0.65` sweep and the `f5-inductor` transient, plus whatever per-seed runs `PHYS-0C` adds. Each engine is small and syncs often, so the GPU idles between syncs. Run the seeds concurrently on the RTX and keep every result identical.
  * **Why now:** `PHYS-0C` adds a 6,000-step wave run and a zero-bias run of up to tens of thousands of steps per seed to the same collector, under the 20-minute gate cap. Phases `6A-R`, `PHYS-0` and `PHYS-0B` gate on the same suite.
  * **Constraint — no change to ADR-0012:** run one seed per Chrome tab. Each tab requests its own `GPUDevice` and keeps its readbacks sequential, so the rule against parallel `mapAsync` (ADR-0012, `AGENTS.md` §8) still holds inside every device. Concurrency lives in Node, across `runInChromeTab` calls. The Dawn path (`npm run test:long`, `tests/gpu/lesson-contracts-collect.test.ts`) stays sequential: `llvmpipe` is a CPU renderer, and ADR-0012 binds it.
  * **Targets:**
    * **Identical results:** each seed's raw and HUD window means, silicon-sweep means and inductor values are bit-identical (`Object.is`) between `EC_SEED_TABS=1` and `EC_SEED_TABS=3`. The artifact keeps today's shape and seed order.
    * **Speed:** the full `npm run test:long:rtx` wall time with 3 tabs is at most 0.67 of the 1-tab time (a 1.5× speed-up), both measured on the same day and the same machine.
* **Architectural / Design Description:**
  * **Stage A — Measure first (prototype in a disposable copy; commit none of it):** in one RTX session (`node scripts/gpu-session.mjs --adapter nvidia -- …`), time `collectLessonContracts` with `presetIds: ['f2-field-before-flow', 'f1-wide-vs-narrow']` and 3 seeds, in three modes:
    * (a) sequential in one tab, run twice;
    * (b) one tab with the seed loop under `Promise.all`, as a data point only;
    * (c) three tabs, one seed each, started together from Node.

    Record the wall time of each mode and the per-seed equality of (b) and (c) against (a), in `docs/audits/TOOLS-5-measure/` with a rerun recipe. If the two (a) runs are not bit-identical, stop: the engine is not run-to-run deterministic on the RTX, which is a finding in itself. Record it, set `BLOCKED` and stop for Elephant review.
  * **Decision gate:** build (c) if it is at least 1.5× faster than (a) and bit-identical. Mode (b) breaks ADR-0012 §2 inside one device, so it needs an ADR amendment and the owner's approval. If (b) is more than 1.3× faster than (c), record both and stop for an owner decision before building anything. If (c) misses 1.5×, record the measurements, set `BLOCKED` and stop for Elephant review. Do not tune step counts, windows or seeds to reach the target.
  * **Stage B — Split the collector (browser-safe; no `fs`, `path`, `vitest` or `webgpu` import, as today):**
    * `collectSeedReplay(device, seed, opts): Promise<SeedReplayResult>` runs every per-seed replay for one seed, in today's order: preset windows per `planPresetSteps`, the `f7` `T = 0.65` window, the `f5` transient, and any per-seed run `PHYS-0C` added. It returns per-seed values only.
    * `summarizeLessonContracts(results: readonly SeedReplayResult[], meta): LessonContractsArtifact` is pure. It builds `gpuRawSeedMeans`, `gpuHudSeedMeans`, `mean`, `sampleSd`, `siliconTempSweep` and `inductorTransient` exactly as the loops in `collectLessonContracts` do now, in the order of `results`.
    * `collectLessonContracts(device, opts)` becomes `for (const seed of seeds) results.push(await collectSeedReplay(...))`, then `runSandboxSmoke` once, then `summarizeLessonContracts`. Its behaviour and output on Dawn do not change.
    * Update the file's `@module` header (`@scope` and `@invariants`): the seed split, sequential per device, and the pure merge.
  * **Stage C — Tabs per seed (`scripts/measure.ts`):**
    * `runChromeLessonContracts(cdpBase, collectOpts, runnerOpts, { seedTabs })`:
      * With `seedTabs <= 1`, it runs today's single bundle.
      * Otherwise it starts up to `seedTabs` concurrent `runInChromeTab` calls. Each bundle requests its own device, runs `collectSeedReplay` for one seed and returns a `SeedReplayResult`. The tab for the first seed also runs `runSandboxSmoke`.
      * Node merges the results with `summarizeLessonContracts`, in seed order, whatever order the tabs finish in.
    * Every tab's `adapterInfo` must name the same vendor; otherwise throw.
    * Add `signal?: AbortSignal` to `BrowserRunnerOptions`. The poll loop in `runInChromeTab` checks it and throws; its `finally` already closes the tab. On the first tab failure, abort the others, wait for them to close, then rethrow the first error. No tab may outlive the call.
    * No edit to `scripts/gpu-session.mjs`: all tabs share the one session and its lock (`TOOLS-4` edits that file).
  * **Stage D — Wire and document:**
    * `tests/long/lesson-contracts.test.ts` reads `EC_SEED_TABS`: default 3, and 1 restores one tab. It passes the value to `runChromeLessonContracts` and makes no other change. Its `beforeAll`-only replay invariant still holds.
    * Note the variable and the new wall time in `docs/AGENT-COMMANDS.md`, and update the RTX duration ("about 5 min") in `AGENTS.md` §1.
  * **Tests:**
    * `tests/gpu/lesson-contracts-collect.test.ts` (Dawn): `summarizeLessonContracts` over separately collected `collectSeedReplay` results deep-equals `collectLessonContracts` on one preset with short `warm`/`window` and 2 seeds, within the existing test timeout.
    * `tests/scripts/measure.test.ts` (fake transport):
      * `seedTabs: 3` opens 3 tabs, and results merge in seed order when the tabs finish out of order.
      * One failing tab aborts and closes the others, and the error propagates.
      * Mismatched adapters throw.
      * `seedTabs: 1` opens exactly one tab.
  * **Out of scope:**
    * Parallel seeds in `npm run measure --seeds` (`scripts/measure-core.ts`): a later phase can reuse `collectSeedReplay`'s pattern.
    * Any Dawn or `llvmpipe` concurrency.
    * Several devices in one tab.
    * Changing step counts, windows, seeds or thresholds.
    * `src/` edits; no mutation spec.
  * **GPU use:** only Stage A and the exit runs use the RTX (owner request 2026-11-10). No run exceeds 20 minutes.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase TOOLS-5: Parallel Seeds in the RTX Long Suite** according to this handoff file. Do not start while `PHYS-0C` is `IN_PROGRESS`: both edit `tests/long/helpers/lessonContractsCollect.ts`.

  0. `BypassSandbox: true` for `/mnt/c`, PowerShell, CDP and git writes. Use the RTX only for Stage A and the exit runs.
  1. Stage A: measure modes (a), (b) and (c) in a disposable copy, save the logs and recipe in `docs/audits/TOOLS-5-measure/`, record them with `npm run ladder note TOOLS-5 "<text>"`, and follow the decision gate exactly.
  2. Stage B: split the collector into `collectSeedReplay` and `summarizeLessonContracts`; add the Dawn equality test; Dawn output unchanged.
  3. Stage C: tabs per seed in `runChromeLessonContracts`, `AbortSignal` in `runInChromeTab`, adapter check, fake-transport tests.
  4. Stage D: `EC_SEED_TABS` in `tests/long/lesson-contracts.test.ts`; update `docs/AGENT-COMMANDS.md`, `AGENTS.md` §1 and the `@module` headers.
  5. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run headers:audit && npm run build`. Then run `EC_SEED_TABS=1 timeout 20m npm run test:long:rtx` and `EC_SEED_TABS=3 timeout 20m npm run test:long:rtx`, keeping a copy of `artifacts/long/lesson-contracts.json` from each. Compare them per seed (bit-identical apart from `generatedAt`) and record both wall times with `npm run ladder note TOOLS-5`.
  6. Commit, then `npm run ladder done TOOLS-5`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-5-1`:** Start only after the `PHYS-0C` worker session ends (`DONE` or `BLOCKED`). Fold any per-seed runs `PHYS-0C` added into `collectSeedReplay`.
  * **Goldfish Focus:** is the merge in `summarizeLessonContracts` exactly today's arithmetic and order (including `f7:-1` and the sandbox smoke)? Does tab abort leave no tab or device alive? Is the 1.5× target and its same-day measurement sound?
  * **[Handoff Note]:** Code-fit pass 2026-11-10: verified collectLessonContracts and its sequential seed loops (preset replays, f7 T=0.65 sweep, f5 transient), runSingleReplay, runSandboxSmoke, planPresetSteps, SEEDS in tests/long/helpers/lessonContractsCollect.ts; runChromeLessonContracts (one tab, one device) and runInChromeTab (poll loop, finally closes the tab) in scripts/measure.ts; withChromeSession in scripts/gpu-session.mjs (one session, one lock; not edited, TOOLS-4 owns it); ADR-0012 sequential-readback rule (Dawn); the beforeAll replay invariant of tests/long/lesson-contracts.test.ts; tests/scripts/measure.test.ts and tests/gpu/lesson-contracts-collect.test.ts exist. Not measured: any speed-up (Stage A), and the per-seed runs PHYS-0C will add.
  * **[Handoff Note]:** 2026-11-10: order changed by the owner: PHYS-0D runs before this phase. Checkpoint TOOLS-5-1 now waits for PHYS-0D's worker as well; fold its per-seed runs into collectSeedReplay. PHYS-0C's per-seed runs (zeroBiasContract, psuWaveContract, edge contracts in tests/long/helpers/lessonContractsCollect.ts, commit 1cabfee) are in; the code-fit pass reruns against them.

---
## Phase `GPU-ONLY-7`: Open-Phase Rescope After CPU Retirement

* **Phase ID:** `GPU-ONLY-7`
* **Status:** DONE
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `PHYS-0C`, `PHYS-0B`, `HOTFIX-3`, `6.0`, `6B`, `PERF-1`
* **Functional Description:**
  * **Elephant phase, no worker.** Rescope all 18 phases that were open when this phase was written: remove CPU and parity instructions, and restate targets through the ADR-0021 oracle hierarchy and test tiers. At scaffold time those phases held 240 matches for `cpu`, `parity`, `both engines` or `src/sim`.
  * **`HOTFIX-3`:** close or rescope it against what `GPU-ONLY-4A` delivered.
  * **`6.0`:** supersede it. Its feasibility gate rests on the retired `feasibility/` harness, so restate what its downstream phases `6C`, `6D` and `PHYS-1` need.
  * **`PHYS-1`:** remove the engine-unification and attribution work. **`PERF-1`:** re-measure the test suite first, because the migration changes what it targets.
  * Lifting the block on `PHYS-0C`, `PHYS-0B`, `HOTFIX-3`, `6.0`, `6B` and `PERF-1` ends the ADR-0021 freeze. `PHYS-0`, `6A-R`, `PHYS-1`, `PHYS-2`, `PHYS-3`, `6C` and `6D` follow through their existing edges.
* **Architectural / Design Description:**
  * Each rescoped phase needs its code-fit pass and Goldfish review before its handoff, as `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 requires.
  * Update the Master Execution Matrix and the Recommended Execution Order, and remove the freeze text from `AGENTS.md` and the ladder guardrails.
* **Prompt Metadata:**
  * **Model:** `Claude Opus 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Run **Phase GPU-ONLY-7: Open-Phase Rescope After CPU Retirement** as the elephant.

  0. Read ADR-0021 and every open phase block in full.
  1. Rescope each open phase, and record what changed with `npm run ladder note`.
  2. Close or rescope `HOTFIX-3`, and supersede `6.0`.
  3. Remove the freeze text, update the matrix and the execution order, and run `npm run ladder:validate`.
  4. Run `npm run ladder done GPU-ONLY-7`, and flag `npm run graph:semantic` for Antigravity.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `GPU-ONLY-7-1`:** No open phase mentions CPU measurement or CPU/GPU parity.
  * **[Handoff Note]:** TOOLS-2 absorbs PERF-1 Stage B (Chrome lifecycle, rebased on gpu-session port 9333, never 9222) and Stage C (hw:parity, measure split, IIFE injection). Rescope PERF-1 to Stage A only, drop its tests/feasibility items (deleted in GPU-ONLY-6) and its out-of-scope bullet on running test:long in Chrome.
  * **[Handoff Note]:** Owner decisions 2026-11-10: (1) release scope per the Recommended Execution Order section (v2.0 / v2.1 / v3.0); rewrite the CPU-era prompts of 6C (MOSFET only, post-release) and 6D (RC filters only) in full, and supersede or shrink 6.0 to the RC check. (2) No gate may run longer than 20 minutes: replace every full llvmpipe npm run test:long in rescoped phases with npm run test:long:rtx (timeout 20m) or a named subset. (3) UX-0/UX-1/UX-3 stay pre-release until the owner decides whether classroom tablets are a v2.0 target.
  * **[Handoff Note]:** Owner decision 2026-11-10 (supersedes point 3 of the earlier note): UX-3 is post-release (v2.1, depends on 7A); UX-0 and UX-1 stay pre-release, and UX-0 now waits on TOOLS-4 (browser:up/down on Intel). Interactive visual-review and debugging phases start with npm run browser:up and end with npm run browser:down; scripted visual checks default to --session intel; the RTX is used only for measure --backend chrome and test:long:rtx.
  * **[Handoff Note]:** GPU-ONLY-7 done 2026-11-10 (elephant, no worker). Rescoped 13 phases with a note on each: 6.0, 6B, 6C, 6D, PHYS-0C, PHYS-0, PHYS-0B, PHYS-1, PHYS-2, PHYS-3, 6A-R, PERF-1, 7A. Closed HOTFIX-3 (delivered in GPU-ONLY-4A; acceptance test re-run and passing). Reviewed with no CPU or parity instruction and left unchanged: UX-0, UX-1, UX-3, 8.1 (UX-2 got a stale-reference note). DAG edits: 6.0 gains upstream PHYS-0B and loses downstream 6C and PHYS-1. Freeze text removed from the ladder; AGENTS.md held none and gained the 20-minute gate rule in section 1; Worker Contract rule 7, docs/llms.txt, docs/KNOWN-INCONSISTENCIES.md (lattice heating now owned by PHYS-2; planned-lesson rows) and an ADR-0021 amendment updated. Checkpoint GPU-ONLY-7-1: the only remaining matches in open phases are statements that a CPU-era file was deleted (6.0, PHYS-3) and the stale UX-2 note. Verification: typecheck 0, npm test 54 files / 923 tests, graph:docs --check clean, ladder validate clean. No rescoped phase has a code-fit pass or Goldfish review yet; none was handed off. Antigravity pre-flight: npm run graph:semantic.

---

## Phase `PHYS-0C`: Contact-Edge Charge Bunching & PSU Emission Waves

* **Phase ID:** `PHYS-0C`
* **Status:** DONE
* **Depends On (Upstream):** `PARITY-1`, `GPU-ONLY-7`
* **Depended On By (Downstream):** `PHYS-0`, `6A-R`, `PHYS-0D`, `PHYS-1`, `7A`
* **Functional Description:**
  * **Scope (owner decisions, 2026-11-10):** this phase fixes the PSU emission waves, decouples two contact mechanisms from the Fermi-pressure knob, and removes the residual pad-edge bunching. It keeps the present Fermi force. The energy-consistent Fermi force and the Fermi-on default moved to `PHYS-0D` (post-release), because every replacement force prototyped in the code-fit pass failed in the engine.
  * **Problem (owner reports and Elephant review, November 2026):** electrons visibly bunch along conductor edges, and on 2026-11-10 the owner saw the PSU of `L03` emit electrons in waves after some time.
  * **Evidence on the GPU (code-fit, 2026-11-10; `llvmpipe`; the prototype copy, its switches and the logs are in `docs/audits/PHYS-0C-codefit/`):**
    * **Edge bunching, `L02`, seeds 1–3.** Free electrons per site, edge sites against interior sites, where an edge site is a Metal or contact site with a 4-neighbour that is neither conductor nor semiconductor; 800 steps, a snapshot every 40 steps from step 400. Pad edge/interior is 1.80 at 0 V and 1.59 at 4 V with `fermiPressure = 0`, against 1.25 and 1.29 at `0.6`. Wire edge/interior is 1.04–1.10 either way. So the bunching sits on the contact pads.
    * **The inelastic wall causes the pad bunching.** With `fermiPressure = 0.6` and Stage B2 applied, the pad ratio at 4 V is 1.29 at the regime's `wallRestitution` (0.35, set in `resolveWorldSettings`, `src/sim/world.ts`), 1.12 at 0.7 and 1.00 at 1.0 (0.98 at 0 V). An electron that loses speed at a wall lingers there.
    * **PSU emission waves, `L03` (`f1-wide-vs-narrow`) Step 2, 8 V, 6,000 steps, one seed, sampled every 20 steps.** The minus pad fills to 1.27 free electrons per site and sits at the pump's reserve cap (`maxLowAllow`, from `frac` in `src/webgpu/stages/pump.ts`), while the plus pad sits at its floor (`minHighKeep`). In PSU mode the pump has no voltage regulation, so these two limits are its only regulator. Each time the pad reaches the cap the pump stops for about 80 steps and then moves 15–20 electrons within 60 steps. The electron count is fixed (312), so no GPU buffer overflows. With the Fermi force disabled the stalls last more than 500 steps and the plus pad climbs to 1.7–1.9 per site, so the present Fermi force is what keeps the waves mild.
    * **Zero-bias current, `L02` Step 1, ammeter `(35, 20)–(35, 26)`, 400 + 600 steps, seeds 1–3.** Per-seed means spread over 0.06–0.17 A in every variant (−0.002, +0.053, −0.064 at `0.6`; −0.039, −0.166, −0.109 at `0`). The earlier claim that `L02` fails its zero-bias target only with Fermi pressure on was not reproduced, and this window cannot resolve a 0.03 A bound.
  * **Hypotheses, as the code-fit pass left them:**
    * **H1 — The Fermi force is not conservative: confirmed, moved to `PHYS-0D`.**
    * **H2 — One knob drives unrelated mechanisms: true in code, not the cause of the bunching.** `params.fermiPressure > 0.0` also gates `needsInteriorReplenish` in `src/webgpu/stages/pump.ts` and the four `localRho` unsticking branches of `pushElectrons` (`src/webgpu/stages/push.ts`), both also behind `params.sourceOn`. At 0 V neither changes the pad ratio. `needsInteriorReplenish` needs the minus pad below 0.72 of its sites and the pad runs at 1.27, so it cannot fire in steady state. But with both switched off, 2 of 23 tests failed on one seed (`L04` reversal −1.25 V against −1.5 V; the collective-drift check 0.053 against 0.06), so they cannot simply be retired.
    * **H3 — Residual pad-edge accumulation: the inelastic wall, confirmed** (evidence above). The other candidates (zeroed `E` on faces next to non-conductors, pump placement on boundary sites) were not needed to explain it.
    * **H4 — Pump reserve-cap hysteresis causes the waves: confirmed.**
  * **Targets** (`WebGPUEngine`, 3 seeds):
    * **Step numbering:** "Step n" is the 1-based storyboard label (`id: 'step-n'`); `--step` and `stepIndex` are 0-based. `L03` Step 2 (8 V) is `--step 1`; `L02` Step 1 (0 V) is `--step 0`, Step 2 (4 V) is `--step 1`. Reach a step through the storyboard replay, as `npm run measure -- --step <n>` does.
    * **No emission waves (`L03`, `f1-wide-vs-narrow`, `--step 1`, 8 V, 6,000 steps):** a steady current of discrete carriers fluctuates at most like shot noise (Fano factor $F = s^2/\mu \le 1$). Let $x_i$ be the pump transfers in 20-step sample $i$, $\mu$ their mean and $s^2 = \sum (x_i - \mu)^2 / (N - 1)$. For a Poisson count the estimate $\hat F$ has standard deviation about $\sqrt{2/(N-1)}$ (normal approximation), so a bound at $F = 1$ needs that margin. On each seed: over all samples after step 1,000 ($N = 250$), $\hat F \le 1 + 3\sqrt{2/249} = 1.27$; and in every 500-step block after step 1,000 ($N = 25$), $\hat F \le 1 + 3\sqrt{2/24} = 1.87$. Companion norm: $\mu > 0$ on every block. Today a block reaches 4.1.
    * **Edge density (Tier 2 lessons only, ADR-0021):** pad edge/interior free-electron density at most 1.10 on `L02` `--step 0` and `--step 1`, `L03` `--step 1` and `L04` (`f4-capacitor`) `--step 0`; the wire ratio stays at most 1.10 on the same steps. A ratio whose interior site count is 0 (the `L04` wire) is reported as `n/a` and not asserted. Every other preset is measured and reported (Checkpoint `PHYS-0C-1`), not gated.
    * **Zero-bias equilibrium (Tier 2, `L02` `--step 0`):** every seed `|I| < 0.03 A`, on the window Stage A derives. Owner decision 2026-11-10: this contract runs only in `npm run test:long:rtx`; if Stage A finds a static bias (see Stage A), it becomes an `it.fails` physics target, not a weaker bound. **Amended by the owner, 2026-11-10, after Stage A:** the 3-seed-mean bound `|I| < 0.01 A` is dropped. Stage A found no static bias (grand mean −0.0040 A against a threshold of 0.0329 A) and $\sigma_{600} = 0.0760$ A. The 0.01 A bound needed $W = 103{,}946$ steps per seed, about 15.2 min on the RTX, which does not fit the 20-minute gate.
    * **Contracts hold:** every Tier 2 contract that passes today still passes, unchanged, both single-seed (`tests/gpu/lessons-tier2.test.ts`) and on 3 seeds (`collectLessonContracts`).
* **Architectural / Design Description:**
  * **Stage A — Measure:** add a boolean `--edges` option to `npm run measure` (in `scripts/measure-core.ts`, browser-safe). It reads `GpuSnapshot` through `readSnapshot()` on the sample cadence only; `stepFrameSettled` returns diagnostics without electrons. A measurement run is not playback, so the zero-readback rule does not apply. It adds two report fields:
    * `edges`: `padEdge`, `padInterior`, `padRatio`, `wireEdge`, `wireInterior`, `wireRatio`, averaged over snapshots every 40 steps from step 400 to step 800. An edge site is a Metal or contact site with a 4-neighbour that is neither conductor nor semiconductor. Conductor and semiconductor mean the `isConductorCode` and `isSemiconductorCode` predicates in `src/webgpu/stages/push.ts`, which read the material table, so mirror their rules in TypeScript; a closed `Switch` counts as a conductor and an open one does not. The prototype's `isCond` (`docs/audits/PHYS-0C-codefit/proto.ts.txt`) misses `Switch`, so do not copy it. A zero interior count gives `null`, not `NaN`.
    * `pumpSeries`: per 20-step sample, `step`, `transfers` (from `stepState.transfers`), and minus- and plus-pad fill (free electrons per site).
    * **Zero-bias window (owner decision 2026-11-10):** on `L02` `--step 0`, run 400 warm-up steps and then 9,600 steps per seed (`--backend chrome`), on 3 seeds. Split each run into 16 blocks of 600 steps (batch means) and take $\sigma_{600}$, the standard deviation of the block-mean ammeter current. Static-bias check: if the mean over all 48 blocks lies more than $3\sigma_{600}/\sqrt{48}$ from 0, the current is a bias, not noise. Then record it, register the zero-bias contract as an `it.fails` physics target owned by `PHYS-2` (contacts), and continue. Otherwise the contract window is $W = \lceil 600 \cdot (3\sigma_{600}/0.03)^2 \rceil$ steps per seed (per-seed bound only, owner amendment 2026-11-10; at the measured $\sigma_{600} = 0.0760$ A that is about 34,650 steps, about 5 min for 3 seeds on the RTX). Record $\sigma_{600}$, $W$ and the RTX ms per step in a ladder note. If 3 runs of $W$ steps do not fit in `timeout 20m npm run test:long:rtx` alongside the rest of the suite, do not shorten the window: record it, set the phase `BLOCKED` and stop for Elephant review.
    * Repeat the wave trace on 3 seeds. One edge configuration (3 seeds, 800 steps) took about a minute on `llvmpipe`.
  * **Stage B — Decouple (H2):** give contact unsticking and pump interior replenishment their own explicit flags, so the WGSL no longer reads `fermiPressure` for them. Behaviour must not change.
    * **Fields:** `contactUnsticking?: boolean` and `pumpInteriorReplenish?: boolean` on `WorldSettings` (`src/sim/world.ts`) and `SimParamsValues` (`src/webgpu/layout.ts`). Leave them unresolved in `resolveWorldSettings`. Where params are built (`src/webgpu/state.ts`, next to `fermiPressure`) and in `WebGPUEngine.setWorldParams` (`src/webgpu/engine.ts`, which the settings modal calls live), set each to `world.<flag> ?? ((world.fermiPressure ?? 0) > 0)`. An explicit value wins; an omitted one reproduces today's behaviour at every `fermiPressure`, including `DEFAULT_WORLD` (`fermiPressure: 0`) and `L02` (`fermiPressure: 0`). `setWorldParams` must rewrite the flag word, not only `params.fermiPressure`.
    * **Packing:** absolute bits like bit 7, not regime overrides. `SIM_FLAG_CONTACT_UNSTICKING = 1 << 25` and `SIM_FLAG_PUMP_INTERIOR_REPLENISH = 1 << 26` in `packSimFlags` / `unpackSimParams`. Params with both flags off still pack `_pad0` as 0 (`tests/webgpu/layout.test.ts`). Add both bits to the `@invariants` list of absolute bits in `src/webgpu/layout.ts`. WGSL helpers `paramContactUnsticking()` and `paramPumpInteriorReplenish()` go in `src/webgpu/wgsl/common.ts`, next to `paramDampedWall()`.
    * **Call sites:** in the four `localRho` unsticking branches of `pushElectrons` (`src/webgpu/stages/push.ts`), replace `params.fermiPressure > 0.0` with `paramContactUnsticking()` and keep `params.sourceOn != 0u` (owner decision 2026-11-10: preserving behaviour; `PHYS-1` replaces the whole branch). In `needsInteriorReplenish` (`src/webgpu/stages/pump.ts`), replace `params.fermiPressure > 0.0` with `paramPumpInteriorReplenish()`. The pump already transfers nothing when `params.sourceOn == 0u`, so that gate needs no `sourceOn` term.
    * **Tests:** (1) Pack params with the flags omitted at `fermiPressure` 0 and 0.6, and check that bits 25 and 26 equal `fermiPressure > 0`. (2) An explicit `false` at 0.6 and an explicit `true` at 0 win. (3) `unpackSimParams(packSimParams(v))` round-trips both fields. (4) Old snapshots and share links lack the fields and reproduce today's bits; `src/ui/share.ts` validates only numeric `worldOverrides` keys today, so confirm it keeps the booleans. Put the tests next to the existing world-settings tests (`tests/sim/world.test.ts`, `tests/webgpu/layout.test.ts`, `tests/ui/share.test.ts`). `PHYS-1` later replaces the tuned `localRho` threshold and `PHYS-2` the pump heuristics, so add flags here, not new constants.
  * **Stage B2 — Pump reserve cap (H4):** in `src/webgpu/stages/pump.ts`, remove the minus-pad cap (`maxLowAllow` and `availLow`) from the PSU transfer count. Keep the plus-pad floor (`minHighKeep`), the rate cap and the cooldown; they stay with `PHYS-2`. Append an amendment to ADR-0006. The PSU `@invariants` line of the file is already stale: it says interior replenishment fires when `lowFree + t < lowSites`, but the code uses `0.72 * lowSites` behind the gate. Rewrite it to state the transfer count as `min(maxSmoothRate, min(availHigh, totalCandidates))`, and interior replenishment as gated by `paramPumpInteriorReplenish()` at `0.72 * lowSites`.
    * **Prototype result (one seed):** samples with zero transfers fall from 3–14 per 25 to 0–2 per 25 over 6,000 steps, the variance-to-mean ratio falls from 0.9–4.1 to 0.55–0.75, the mean transfer rate is unchanged (2.2–2.5 per sample), and `tests/gpu/lessons-tier2.test.ts` and `tests/gpu/pump.test.ts` pass 23 of 23. The minus pad stays overfilled (about 1.3 per site), bounded by the plus-pad floor.
    * **Do not adopt the neutral-pad rule here.** Keeping the plus pad neutral (returning each electron as it arrives, no `frac` at all) also removed the waves and held both pads at 1.00 per site, but the `L04` capacitor then charged more slowly (`V_cap` 1.71 V against the `> 0.5 × 4.0 V` contract) and 5 tests in `tests/gpu/pump.test.ts` that rely on the reserve transferred nothing. That contract is not to be lowered; the rule and its measurement are noted on `PHYS-2`.
  * **Stage D — Pad bunching (H3):** replace the inelastic wall of the damped regime with an elastic one, which removes a tuned energy sink rather than adding a constant. The default restitution becomes 1.0 in both regimes; `dampedWall` keeps its confinement role. Run it after B2. The damped default `0.35` lives in five places, and all must change together, or `packSimFlags` packs the new default as an explicit override and `_pad0` stops being 0:
    * `resolveWorldSettings` (`src/sim/world.ts`).
    * `defaultRestitution` in `packSimFlags`, and the fallback in `unpackSimParams` (`src/webgpu/layout.ts`).
    * `paramWallRestitution` (`src/webgpu/wgsl/common.ts`).
    * The `wallRestitution` fallback where params are built (`src/webgpu/state.ts`).
    * The `@invariants` line of `src/webgpu/stages/push.ts`.

    Update the expectations in `tests/sim/world.test.ts` and `tests/webgpu/layout.test.ts` that assert 0.35. The restitution came from ADR-0010 (`0010-inelastic-wall-restitution-and-optical-phonon-drag.md`), and ADR-0018 states the regime default; append an amendment to both (not ADR-0009).
    * **Prototype result (one seed, with B2):** the pad ratio falls to 1.00, but 3 of 23 tests miss narrowly: the `L02` Ohmic ratio 2.17 against `<= 2.15`, `L03` neck heating 0.291 against `> 0.30`, `L04` reversal −1.41 V against `< −1.5 V`. At 0.7 the ratio is 1.12 and 4 of 23 miss.
    * **Decision gate:** keep the elastic wall only if every contract holds both single-seed (`tests/gpu/lessons-tier2.test.ts`, run by `bash scripts/test-gpu.sh`) and on the 3-seed mean (`collectLessonContracts`). Then add the edge-density contracts as passing tests, amend ADR-0010 and ADR-0018, and update the `@invariants` of `src/sim/world.ts`. If either check fails, do not change a contract and do not pick an intermediate restitution to pass. Instead:
      * Revert the five sites to `0.35`, and record both sets of measurements in a ladder note.
      * Add the edge-density pad contract as an `it.fails` physics target with its companion norm (`padRatio` finite and > 0, checked in a preceding passing `it`). The wire contract stays a passing test.
      * Run the full gate (step 6), so the tree is green, commit, set the phase `BLOCKED` and stop for Elephant review.
      * Stages A, B and B2, with their wave and zero-bias contracts, stay committed.
  * **Out of scope:** the Fermi force and `DEFAULT_WORLD.fermiPressure` (`PHYS-0D`); lumped corrections; clamping `rho`/`phi`; every pump constant other than the minus-pad cap (`PHYS-2`); snapping particle positions or ad-hoc velocity kicks.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase PHYS-0C: Scope, Evidence, Hypotheses, Targets, Stages A, B, B2, D, Out of scope) and implement **Phase PHYS-0C: Contact-Edge Charge Bunching & PSU Emission Waves**. Measure on `WebGPUEngine` only. Do not change the Fermi force.

  1. Stage A: add `--edges` (`edges`, `pumpSeries`) to `npm run measure`. Re-measure the evidence on 3 seeds (`--backend chrome` for long runs). Run the zero-bias batch-means measurement and its static-bias check. Measure every lesson step for Checkpoint `PHYS-0C-1` (`--step <n>`, 0-based, on storyboard presets; no `--step` on stepless presets, where it throws). Record the results via `npm run ladder note PHYS-0C "<text>"`.
  2. Stage B: add `contactUnsticking` and `pumpInteriorReplenish` exactly as specified: defaults derived from `fermiPressure > 0` at pack time, bits 25 and 26, `sourceOn` kept on the push branches, and the four tests. Behaviour must not change.
  3. Stage B2: remove the minus-pad cap. Add the wave contract and the zero-bias contract (or its `it.fails` target) to `collectLessonContracts` and `tests/long/lesson-contracts.test.ts` only. Each needs a run longer than the 400 + 600-step `WINDOW_STEPS` replay, so give each a scoped replay of its own, leave `WINDOW_STEPS` alone, and keep `tests/gpu/lesson-contracts-collect.test.ts` on Dawn fast (an option that skips them). Confirm both on 3 seeds.
  4. Stage D: try the elastic wall at all five sites. Add the edge-density contracts single-seed to `tests/gpu/lessons-tier2.test.ts` (800 steps each, inside the 120 s test timeout) and 3-seed to `collectLessonContracts`. Follow the decision gate exactly.
  5. Never weaken a threshold or tune a constant to pass. Update the `@invariants` headers (`src/webgpu/layout.ts`, `src/webgpu/stages/pump.ts`, `src/webgpu/stages/push.ts`, `src/sim/world.ts`, the long-suite header) and append ADR amendments (ADR-0006; ADR-0010 and ADR-0018 if the wall changes).
  6. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-0C-1`:** The evidence is from `L02` and `L03`. Re-measure every lesson step with the storyboard replay (`npm run measure -- --preset <id> --edges --step <n>`, 0-based; omit `--step` on stepless presets) before closing; report-only outside the Tier 2 lessons (prompt step 1).
  * **Checkpoint `PHYS-0C-2`:** Resolved. The owner folded the PSU emission-wave fix into this phase (2026-11-10); see Stage B2.
  * **Checkpoint `PHYS-0C-3`:** Resolved. The owner chose the pair-energy Fermi force (2026-11-10); it failed in the engine, and the owner then moved the Fermi-force work to `PHYS-0D`.
  * **Goldfish Focus:** Stage D's decision gate (is an elastic wall a removal of a tuned constant or a new tuning?), the shot-noise wave target, and whether Stage B's default-on flags really leave behaviour unchanged.
  * **[Handoff Note]:** History of this spec, 2026-11-10: GPU-ONLY-7 rescoped it to GPU-only gates; the code-fit pass then confirmed H1, H3 and H4, rejected H2 as the cause of bunching, withdrew the joint energy-and-momentum target, and tested four pump and five Fermi-force variants in a disposable copy (docs/audits/PHYS-0C-codefit/). Fermi-force work (former Stages C and E) is now PHYS-0D.
  * **[Handoff Note]:** Code-fit pass 2026-11-10 (reduced scope: Stages A, B, B2, D; present Fermi force kept): verified every named symbol in src/webgpu/stages/push.ts, src/webgpu/stages/pump.ts, src/webgpu/layout.ts, src/sim/world.ts and the L02/L03 tests. Measured on llvmpipe in a disposable copy (docs/audits/PHYS-0C-codefit/): edge metric and wave trace (Stage A), the two gates switched independently (Stage B: no effect on bunching, but 2 of 23 tests fail with both off, so the flags default on), the minus-pad cap removed (Stage B2: 23 of 23 pass, stalls gone), and wallRestitution 0.7 and 1.0 (Stage D: pad ratio 1.12 and 1.00; 4 and 3 of 23 miss narrowly on one seed). Not checked: Stage B's default-on flags as code (behaviour-preserving by construction), any stage on 3 seeds or on the RTX, and which ADR set the restitution.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G2-1, G3-1, G4-3, G5-4, G1-2, G2-2, G1-6, G2-3, G3-3, G4-7, G3-2, G4-1, G4-2, G5-1, G5-2, G3-6, G4-5, G5-3, G1-4, G2-6, G1-3, G2-5, G4-6, G3-4, G1-5, G3-5, G4-4, G5-5, G2-4, G1-7, G5-6
  * **[Handoff Note]:** Code-fit rerun 2026-11-10 after the Goldfish resolution (items the edit touches): verified packSimFlags/unpackSimParams and the absolute-bit pattern (bit 7, bit 24), free bits 25-31, paramDampedWall/paramWallRestitution in src/webgpu/wgsl/common.ts, the params build in src/webgpu/state.ts, WebGPUEngine.setWorldParams, the sourceOn==0 early exit in pump.ts, the five 0.35 restitution sites and their test expectations, isConductorCode/isSemiconductorCode in push.ts, ADR-0010 and ADR-0018, and the L02/L03/L04 storyboard step ids. Not measured: zero-bias sigma600 and RTX ms per step (Stage A).
  * **[Handoff Note]:** Stage A baseline (RTX Chrome nvidia ampere, seeds 1-3): (1) L02 f2-field-before-flow 400+400 evidence: V=0 K=0 padEdge=1.418 padInterior=0.787 padRatio=1.801 wireEdge=1.047 wireInterior=0.976 wireRatio=1.072; V=0 K=0.6 padEdge=1.151 padInterior=0.922 padRatio=1.247 wireEdge=1.030 wireInterior=0.979 wireRatio=1.052; V=4 K=0 padEdge=1.301 padInterior=0.826 padRatio=1.575 wireEdge=1.048 wireInterior=1.003 wireRatio=1.045; V=4 K=0.6 padEdge=1.173 padInterior=0.902 padRatio=1.301 wireEdge=1.048 wireInterior=0.977 wireRatio=1.073. (2) L03 f1-wide-vs-narrow --step 1 6000-step wave trace (post-1000 N=250 samples & 10x500-step N=25 blocks): seed1 overallMu=2.236 overallFano=1.866 (>1.27) blockFano=[2.021,2.083,1.761,1.908,2.457,0.978,2.333,2.991,1.403,1.591] maxBlockFano=2.991 minBlockMu=1.92; seed2 overallMu=2.224 overallFano=1.353 (>1.27) blockFano=[0.924,1.181,1.388,0.860,1.920,0.933,2.833,0.737,2.428,1.020] maxBlockFano=2.833 minBlockMu=1.76; seed3 overallMu=2.280 overallFano=1.403 (>1.27) blockFano=[1.684,1.153,1.549,1.647,1.424,0.985,0.447,2.748,2.175,0.897] maxBlockFano=2.748 minBlockMu=1.84. (3) L02 --step 0 zero-bias batch-means (400 warm + 9600 window = 16x600 blocks/seed, M=48 blocks): grandMean=-0.003982 A, seedMeans9600=[+0.003779,-0.002367,-0.013359] A, sigma600=0.075992 A, static-bias threshold 3*sigma600/sqrt(48)=0.032905 A (|grandMean|=0.003982 <= 0.032905 -> no static bias), W=ceil(600*max((3*sigma600/0.03)^2,(3*sigma600/(0.01*sqrt(3)))^2))=103946 steps/seed, RTX elapsed=87120.4 ms for 30000 steps (2.904 ms/step; 3*(400+103946)=313038 steps requires ~909 s = 15.15 min alone, exceeding 20m alongside the ~5-6 min suite).
  * **[Handoff Note]:** Checkpoint PHYS-0C-1 baseline --edges (RTX Chrome nvidia ampere, seeds 1-3, warm 400 + window 600, padRatio/wireRatio): f1-materials-first-principles s0=1.172/1.017 s1=1.328/1.063 s2=1.091/1.058 s3=1.336/1.030; f2-field-before-flow s0=1.801/1.072 (I=-0.0798) s1=1.404/0.996 (I=-3.990) s2=1.479/0.989 (I=-4.202) s3=1.445/0.911 (I=-7.217); f1-wide-vs-narrow s0=1.734/0.977 s1=1.734/0.939 s2=1.584/0.965 s3=1.574/1.010; f3-energy-through-field stepless=1.478/1.041; f4-capacitor s0=1.177/null s1=1.165/null s2=1.270/null s3=1.220/null; f5-inductor s0=1.243/1.075 s1=1.167/1.069 s2=0.988/1.059 s3=1.036/1.077; f6-metal-temperature stepless=1.457/1.052; f7-silicon-temperature stepless=1.351/1.049; f7b-extrinsic-doping stepless=1.120/0.974; f8-pn-diode s0=1.326/1.039 s1=1.276/1.053 s2=1.321/1.064 s3=1.298/1.089; f9-mosfet-transistor stepless=1.371/null; sandbox-editor stepless=1.264/1.036.
  * **[Handoff Note]:** Owner decision 2026-11-10 after the Stage A zero-bias stop (binding): drop the 3-seed-mean bound |I| < 0.01 A; keep every seed |I| < 0.03 A, window W = ceil(600*(3*sigma600/0.03)^2) = 34,649 steps per seed at sigma600 = 0.075992 A (about 5 min for 3 seeds on the RTX). No static bias, so the contract is a passing test, not it.fails. Continue with Stage B2 and the remaining stages; the phase is not BLOCKED on this.
  * **[Handoff Note]:** Stage B + B2 verified on RTX Chrome (nvidia ampere, L03 f1-wide-vs-narrow --step 1, 8V, 6000 steps, seeds 1..3, post-1000 N=250):
- Seed 1: overallMu 2.236 -> 2.272, overallFano 1.866 -> 0.674 (<= 1.27), maxBlockFano 2.991 -> 1.315 (<= 1.87), minBlockMu 1.920 -> 2.000, maxZerosPerBlock 11 -> 3.
- Seed 2: overallMu 2.224 -> 2.288, overallFano 1.353 -> 0.711 (<= 1.27), maxBlockFano 2.833 -> 1.082 (<= 1.87), minBlockMu 1.760 -> 2.040, maxZerosPerBlock 11 -> 4.
- Seed 3: overallMu 2.280 -> 2.264, overallFano 1.403 -> 0.714 (<= 1.27), maxBlockFano 2.748 -> 1.006 (<= 1.87), minBlockMu 1.840 -> 2.000, maxZerosPerBlock 10 -> 3.
Why: removing maxLowAllow and availLow from toTransferPsu in src/webgpu/stages/pump.ts eliminates the minus-pad reserve-cap hysteresis stalls.
  * **[Handoff Note]:** Stage D (wallRestitution 0.35 -> 1.0) Decision Gate results:
1. Single-seed Dawn (llvmpipe, tests/gpu/lessons-tier2.test.ts):
   - Edge ratios (400 warm + 400 window, seed 1, 0.35 -> 1.0):
     * L02 --step 0: padRatio 2.016 -> 1.145 (> 1.10 even at 1.0 because fermiPressure=0), wireRatio 1.106 -> 0.977 (at 0.35, single-seed wireRatio on seed 1 is 1.106 > 1.10; seed 2 is 1.123; seed 3 is 1.037; 3-seed mean is 1.088 <= 1.10).
     * L02 --step 1: padRatio 1.443 -> 0.883, wireRatio 0.993 -> 0.904.
     * L03 --step 1: padRatio 1.495 -> 0.982, wireRatio 0.962 -> 0.887.
     * L04 --step 0: padRatio 1.255 -> 1.097, wireRatio n/a -> n/a.
   - Tier 2 contract misses at wallRestitution = 1.0 (3 of 8 tests fail in tests/gpu/lessons-tier2.test.ts):
     * L02 Ohmic ratio |I(14V)|/|I(8V)|: 2.1690 (bound <= 2.15).
     * L03 neck Joule heating T_wire: 0.2906 eV (bound > 0.30 eV).
     * L04 Step 2 polarity reversal V_cap: -1.4148 V (bound < -1.5 V).
2. 3-seed RTX Chrome (nvidia ampere, 400 warm + 600 window, seeds 1..3, 0.35 -> 1.0):
   - Edge ratios (0.35 -> 1.0):
     * L02 --step 0: padRatio 1.801 -> 0.994, wireRatio 1.072 -> 1.000.
     * L02 --step 1: padRatio 1.404 -> 0.796, wireRatio 0.996 -> 0.936.
     * L03 --step 1: padRatio 1.734 -> 1.019, wireRatio 0.939 -> 0.921.
     * L04 --step 0: padRatio 1.177 -> 1.042, wireRatio n/a -> n/a.
   - Tier 2 3-seed contract miss at wallRestitution = 1.0:
     * L04 Step 1 RC current decay |I_in(step 1)| = 0.2125 A vs 0.5 * |I_in(step 0)| = 0.5 * 0.3264 = 0.1632 A (bound |I_in(step 1)| < 0.5 * |I_in(step 0)| fails).
Decision Gate action: reverted all 5 wallRestitution sites to 0.35; added wire edge-density contracts as passing tests and pad edge-density contracts (plus single-seed L02 step 0 wireRatio at 0.35) as it.fails physics targets with finite positive companion norms.
  * **[Handoff Note]:** Stage B2 + D final RTX Chrome gate (test:long:rtx, nvidia ampere, 29/29 tests passed in 731.17s):
- zeroBiasContract (L02 f2-field-before-flow --step 0, warm=400, window=34649, seeds 1..3): seedMeans=[-0.002977, +0.001374, -0.003437] A (every seed |I| < 0.03 A; 3-seed mean=-0.001680 A, sd=0.002655 A).
- psuWaveContract (L03 f1-wide-vs-narrow --step 1, 6000 steps, post-1000 N=250, 10x500-step blocks, seeds 1..3): seed1 overallMu=2.268 overallFano=0.671 maxBlockFano=1.023 minBlockMu=1.96; seed2 overallMu=2.284 overallFano=0.701 maxBlockFano=1.042 minBlockMu=2.00; seed3 overallMu=2.272 overallFano=0.706 maxBlockFano=0.978 minBlockMu=2.08 (all overallFano <= 1.27 and maxBlockFano <= 1.87).
- Per Stage D Decision Gate: wallRestitution reverted to 0.35 after 1.0 failed 3 single-seed Dawn Tier 2 contracts and 3-seed L04 Step 1 RC current decay; wire edge-density contracts added as passing tests, pad edge-density contracts registered as it.fails physics targets with finite positive companion norms, and phase set to BLOCKED for Elephant review.
  * **[Handoff Note]:** Elephant drift audit 2026-11-10 (commit 1cabfee): PASS with two recorded deviations. Verified against the spec: Stage B flags (WorldSettings, SimParamsValues, bits 25/26 absolute, packSimFlags defaults from fermiPressure > 0, set in state.ts and setWorldParams, sourceOn kept on the 4 push branches, needsInteriorReplenish on paramPumpInteriorReplenish); Stage B2 (maxLowAllow and availLow removed, pump.ts PSU invariant rewritten, ADR-0006 amended); Stage D gate followed (elastic wall missed L02 Ohmic 2.169, L03 neck 0.291, L04 reversal -1.415 V single-seed and L04 RC decay 3-seed; all five 0.35 sites unchanged in the diff); wave and zero-bias contracts in the long suite only, passing on 3 seeds (test:long:rtx 29/29, 731 s). Rerun here: typecheck and npm test 54 files, 927 tests pass; complete_worker gates pass. Deviation 1: the single-seed L02 step 0 wireRatio (1.106 on seed 1) sits inside the pad it.fails, because the spec's 'wire stays passing' cannot hold single-seed at 0.35; the 3-seed wire contract passes (1.088). Accepted, no threshold moved. Deviation 2: the pad it.fails names two owners ('PHYS-0C / PHYS-0D'); owner is now PHYS-0D, which relabels or retires it. Pad target unmet (3-seed 1.18-1.80): moved to PHYS-0D, which turns Fermi pressure on and re-runs the elastic-wall gate. Phase closed DONE on this basis.

---

## Phase `PHYS-0D`: Energy-Consistent Fermi Pressure

* **Phase ID:** `PHYS-0D`
* **Status:** READY
* **Depends On (Upstream):** `PHYS-0C`
* **Depended On By (Downstream):** `PHYS-1`, `7A`
* **Functional Description:**
  * **Status of the design: open.** This phase is not ready for a worker. It needs an Elephant design pass that starts from the results below, then an owner decision (Checkpoint `PHYS-0D-1`), then its own code-fit pass and Goldfish review. **Owner decision 2026-11-10 (binding):** this phase is in v2.0 and is the next phase after `PHYS-0C`, ahead of `TOOLS-5`; its goal is Fermi pressure on in `DEFAULT_WORLD`, with every rule, default and test premise that pins it to 0 removed across the repository (inventory under *Defaults*).
  * **Problem:** the Fermi degeneracy force heats a closed system, which is why `DEFAULT_WORLD.fermiPressure = 0` and `L02` runs with it off. The owner asked for Fermi pressure on by default and pre-approved that change (November 2026) once the force conserves energy.
  * **Inherited from `PHYS-0C` (closed 2026-11-10, commit `1cabfee`):** the pad edge-density target (`padRatio <= 1.10` on `L02` `--step 0`/`1`, `L03` `--step 1`, `L04` `--step 0`) is unmet at the damped wall (`wallRestitution` 0.35; 3-seed 1.18–1.80) and is registered as `it.fails` in `tests/gpu/lessons-tier2.test.ts` and `tests/long/lesson-contracts.test.ts`, labelled "owned by PHYS-0C / PHYS-0D". This phase owns it: relabel it `PHYS-0D`, and after the Fermi-on default lands, re-run the `PHYS-0C` Stage D elastic-wall gate (all five `0.35` sites, single-seed and 3-seed, same rules). The elastic wall reached pad 0.99–1.04 on 3 seeds but missed `L02` Ohmic 2.169 (`<= 2.15`), `L03` neck heating 0.291 (`> 0.30`), `L04` reversal −1.415 V (`< −1.5 V`) single-seed at `L02`'s `fermiPressure = 0`, and `L04` RC decay on 3 seeds. Under the `7A` release rule a lesson with an `it.fails` does not ship, so this target gates Block A.
  * **The present force:** the Fermi block of `pushElectrons` (`src/webgpu/stages/push.ts`) applies $F = -K\,n\,\nabla n$ to free electrons, where $n$ is minus the net charge density `rho` (nuclei and bound electrons included), only where `rho < 0`, with the 3x3 Sobel gradient of ADR-0019 Decision 2, a clamp at `MAX_FERMI_FORCE`, and no potential in `snapshotEnergy` (`src/webgpu/evaluators.ts`).
  * **What it does today (code-fit of `PHYS-0C`, 2026-11-10, `llvmpipe`; rerun recipe in `docs/audits/PHYS-0C-codefit/`):**
    * It heats: on `closedBox(20, 20, seed)`, `heatExchangeRate: 0`, seeds 11–13, `max |E / E0 - 1|` over 2,000 steps is 0.16–0.21 at `fermiPressure = 0.6` against 0.019–0.027 at `0`.
    * It is useful: it cuts `L02` pad-edge bunching from 1.80 to 1.25, and it damps the PSU emission waves on `L03`.
  * **Toy model (no lattice; periodic 2D box, CIC deposit, leapfrog, Fermi force only, `K = 0.6`, `dx = 0.5`, one electron per site, `T = 0.25`, `dt` = 0.025, 0.0125, 0.00625 over 50 time units):**

    | Force | Energy error against `dt` | Total momentum | Single-particle self-force |
    | :--- | :--- | :--- | :--- |
    | Present: $-K\,n\,\nabla n$, Sobel | 0.94, 0.95, 0.99 (does not converge) | drifts | 0 |
    | $-\partial U/\partial \mathbf{x}_p$ with $U = \tfrac{K}{2}\sum n^2\,\Delta x^2$ (CIC shape derivative) | 0.105, 0.036, 0.011 (converges) | drifts | up to ±2.5 across a cell |
    | The same with the particle's own deposit removed ("pair energy") | 0.038, 0.009, 0.006 (converges) | drifts | 0 |
    | $-K \times$ CIC gather of the centred difference of $n$ | 0.61, 0.61, 0.66 (does not converge) | exact (1e-16) | 0 |

    So no CIC force conserves both energy and momentum. The plain shape-derivative force is the 1-cell gradient ADR-0019 Decision 2 rejected for its self-force. The pair-energy force per electron is $-K\,\nabla n$, the 2D degenerate-gas form.
  * **The pair-energy force in the real engine (owner's choice of 2026-11-10; it failed).** Implemented on the net `rho`, `K = 0.6`, `dt = 0.025`. Drift is the growth of `E / E0` between steps 250 and 4,000 on `closedBox(20, 20, seed)` with the Fermi potential counted; the contracts ran on one seed:

    | Force on net `rho` | Closed-box drift | `L02` pad edge/interior (0 V, 4 V) | `tests/gpu/lessons-tier2.test.ts` |
    | :--- | :--- | :--- | :--- |
    | None | 0.075 | 1.80, 1.59 | 8 of 8 |
    | Present Sobel force | 0.42 | 1.25, 1.29 | 8 of 8 |
    | Pair energy, excess only (`rho < 0`, own deposit removed) | 0.24–0.37 | 1.58, 1.58 | 6 of 8 (`L03` neck heating, `L04` reversal) |
    | The same, with the matching reaction force on nuclei | 0.29–0.34 | not run | not run |
    | Pair energy, all charge, no reaction on nuclei | 0.48–0.54 | not run | not run |
    | Pair energy, all charge, matching reaction force on nuclei | 0.13–0.15; at `dt / 2` 0.04–0.07 against 0.058 with no force | 1.01, 1.04 | 4 of 8: 81% of conduction electrons localise on nuclei and metal conduction collapses |

    With nuclei frozen the drifts are 0.08 (none), 0.34 (Sobel), 0.10–0.14 (excess only) and 0.26 (all charge).
  * **Reading:**
    * `rho` contains the vibrating nuclei. A force built on it pumps energy unless every deposited species feels the matching force.
    * The all-charge form with a reaction on nuclei is the only conservative one (it converges with `dt`), and it removes the bunching. But it is a contact attraction between electrons and nuclei, and it localises the conduction electrons. It is also stiff: at the lesson `dt` its drift is twice the baseline.
    * The excess-only form has no exact energy functional once the own deposit is removed inside the clip. It neither conserves energy nor keeps the bunching benefit.
    * The frozen-lattice result points at a density without the lattice in it.
  * **Leads not yet tried:**
    * **Free-electron density.** Keep a second region in the existing `rho` buffer for free electrons only (no new buffer and no new binding: `pushElectrons` already binds 8 storage buffers, the Dawn limit), and apply the pair-energy force to it. It conserves energy in the toy model. Risks: it is a uniform pressure, so it may push electrons toward conductor edges, where the present excess-charge force pulls them back; and bond capture and freeing change the free density in steps, so the potential jumps at those events.
    * **All-charge form without the electron–nucleus term.** Not separable from `rho` alone; it needs the same second region.
    * **Smaller `K` or sub-stepping for the stiff conservative form.** `K` is not a tuning knob (`AGENTS.md` §8 spirit); only a derivation of `K` from the 2D density of states would justify changing it.
  * **Targets, once a design is chosen** (`WebGPUEngine`, 3 seeds):
    * **Energy (Tier 1, oracle ranks 1 and 3):** with the Fermi potential in `snapshotEnergy`, the closed-box drift attributable to the force falls at least 2 times when `dt` is halved, and at the default `dt` it stays within the bound of `F6.2` in `tests/gpu/tier1-conservation.test.ts`. "The same drift as with the force off" was the earlier wording; the prototype shows it is a `dt`-convergence statement, not an equality at one `dt`.
    * **No self-force (Tier 1, rank 2, deterministic):** a single electron in an otherwise empty box feels zero Fermi force at every in-cell position.
    * **Fermi oracle (Tier 1, rank 2, ADR-0021 Decision 7):** `tests/gpu/tier1-fermi.test.ts` asserts the new force on a smooth synthetic density and keeps the ensemble variance monotonicity test.
    * **Momentum:** not a target with Fermi pressure on (toy table). The momentum test in `tests/gpu/evaluators.test.ts` runs with `fermiPressure = 0` and stays.
    * **No regression:** the `PHYS-0C` edge-density and emission-wave targets and every Tier 2 contract still hold.
* **Architectural / Design Description:**
  * **Hook points:** the Fermi block of `pushElectrons` (`src/webgpu/stages/push.ts`); the `rho` deposit and convert in `src/webgpu/stages/deposit.ts` if a second region is added (positions are snapped to `1 / DEPOSIT_SNAP` of a cell, so an own-weight subtraction must use the same snapped position); `snapshotEnergy` in `src/webgpu/evaluators.ts`; `GpuSnapshot` in `src/webgpu/state.ts` if the buffer grows.
  * **Rules that must be amended with the change:** `src/webgpu/AGENTS.md` ("Fermi smoothing") prescribes the 3x3 gradient and names a function `electronForces` that does not exist; ADR-0019 Decision 2 (the Sobel gradient); ADR-0021 Decision 7 (the oracle wording).
  * **Tests that change:** mutants `R1`–`R4` of `docs/audits/GPU-ONLY-3-mutants.json` all target lines of the present block (sign, Sobel scale, density factor, stencil) and must be rewritten; the affine oracle in `tests/gpu/tier1-fermi.test.ts` asserts $-K\,n\,\nabla n$ today.
  * **No clamp** in the new force, and its potential goes into `snapshotEnergy`.
  * **Defaults (pre-approved by the owner, November 2026, only if the energy target holds):**
    1. Set `DEFAULT_WORLD.fermiPressure = DEFAULT_FERMI_PRESSURE` in `src/sim/world.ts` and remove `L02`'s `fermiPressure: 0` override. `checkStability` adds a Fermi term to `v_max`, so re-check every `DEFAULT_WORLD` scene. Set the `#setting-fermi` default in `index.html` to match.
    2. Re-run the suites. `tests/gpu` and `tests/webgpu` hold 129 `buildSimState` calls, few of which set `fermiPressure`. For each failure decide whether the test's premise named `fermiPressure = 0` (set it explicitly in that scene and say so in a ladder note) or the code regressed (fix the code). A threshold never moves to a measured value, and no conservation assertion is deleted or loosened.
    3. Amend `AGENTS.md` §4 (the Fermi pressure bullet) and §8 (the `DEFAULT_WORLD.fermiPressure` Never-list item), and the `@invariants` headers of `src/sim/world.ts` and `src/webgpu/stages/push.ts`.
  * **Remove every Fermi-off constraint (owner decision 2026-11-10).** Steps 1–3 are not the whole list. When the phase ends, nothing in the repository pins `DEFAULT_WORLD.fermiPressure` to 0 or states that it is 0. Elephant inventory of 2026-11-10 (line numbers drift; the code-fit pass re-checks it, and the worker searches again with `graphify query` and `codegraph_explore` before closing):
    * **Code defaults:** `DEFAULT_WORLD.fermiPressure: 0` (`src/sim/world.ts`) and the module's `@invariants`; `L02`'s `{ ...CANONICAL_LESSON_WORLD, fermiPressure: 0 }` (`src/ui/experiments.ts`); `CANONICAL_WORLD_SETTINGS_DEFAULTS.fermiPressure: 0` (`src/ui/sessionController.ts`), the Settings reset value, which steps 1–3 missed; `#setting-fermi` `value="0"` and its reset button's "Reset to default (0)" title (`index.html`).
    * **`?? 0` fallbacks:** `world.fermiPressure ?? 0` in `GpuState` params (`src/webgpu/state.ts`), `WebGPUEngine.setWorldParams` (`src/webgpu/engine.ts`), `packSimFlags` (`src/webgpu/layout.ts`) and `checkStability` (`src/sim/world.ts`). Decide in the code-fit pass whether each falls back to `DEFAULT_WORLD.fermiPressure` or stays 0 for a partial world that omits the field, and say which.
    * **The two `PHYS-0C` contact flags:** `contactUnsticking` and `pumpInteriorReplenish` default to `fermiPressure > 0` at pack time, so flipping the default also switches both on in every `DEFAULT_WORLD` scene. The spec must state the intended value for `DEFAULT_WORLD` before the handoff: either set them explicitly in `DEFAULT_WORLD`, or accept them on and measure the effect in the Tier 1 suites.
    * **Rules and docs:** `AGENTS.md` §4 and §8; `src/webgpu/AGENTS.md` ("Fermi smoothing"); `docs/KNOWN-INCONSISTENCIES.md` (row "Fermi force heats a closed system", closed by this phase); amendments to ADR-0019 Decision 2 and ADR-0021 Decision 7, and a check of the Fermi text in ADR-0006 and ADR-0009; `.agents/plugins/electron-canvas/skills/pic-semiconductor-physics/SKILL.md`; `docs/llms.txt`; `docs/generated/` through `npm run graph:docs` (`scripts/export-graph-docs.ts` reads `DEFAULT_WORLD.fermiPressure`).
    * **Tests that assert the Fermi-off default:** `tests/sim/world.test.ts` (`fermiPressure: 0` in the expected `DEFAULT_WORLD`); `tests/ui/appWorldSettings.test.ts` and `tests/ui/app.test.ts` (Settings reset and restore); `tests/ui/share.test.ts` and `tests/webgpu/layout.test.ts` (flag defaults at `fermiPressure` 0); `RF1` in `tests/gpu/sessionController.test.ts`.
    * **Premise, not constraint:** a test that needs the force off to test what it tests (the momentum test in `tests/gpu/evaluators.test.ts`, and any scene the re-run in step 2 shows) sets `fermiPressure: 0` in its own scene with a ladder note. That is allowed and is not a pin on the default.
  * **Out of scope:** lumped corrections, clamping `rho`/`phi`, raising `MAX_FERMI_FORCE` or `K` as tuning knobs.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Not ready for a worker. An Elephant design pass comes first: read the result tables in this phase and `docs/audits/PHYS-0C-codefit/README.md`, prototype the free-electron-density lead in a disposable copy, and put the outcome to the owner under Checkpoint `PHYS-0D-1`. This prompt is rewritten after that decision.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-0D-1` (owner decision, open):** which Fermi force to build, after the design pass has prototyped the free-electron-density lead. If no conservative force keeps conduction and the bunching benefit, the alternative is to keep the present force, leave the default off, and record the heating as an accepted limit in `docs/KNOWN-INCONSISTENCIES.md`. That fallback conflicts with the owner decision of 2026-11-10 (Fermi pressure on in `DEFAULT_WORLD`); if no force passes, put both options to the owner (accept the heating as a known limit with the default on, or keep it off) rather than taking either.
  * **Checkpoint `PHYS-0D-2`:** Run order. This phase and `PHYS-1` both edit `pushElectrons`, and `PHYS-1` re-baselines every lesson, so this phase runs first. Since 2026-11-10 it is also ahead of `TOOLS-5`, `6A-R`, `PHYS-0` and `PHYS-0B`, which re-measure `L02`–`L05` after the default changes.
  * **Goldfish Focus:** whether the chosen force has an exact energy functional on the density it reads, and what happens to that energy at bond capture and freeing.
  * **[Handoff Note]:** Created 2026-11-10 from the PHYS-0C code-fit pass (owner decision the same day). The Elephant's first recommendation, the pair-energy form on net rho, rested on the lattice-free toy model and was wrong for the engine; do not repeat it without a lattice in the prototype.
  * **[Handoff Note]:** Owner decision 2026-11-10 (binding): PHYS-0D moves into v2.0 as the next phase after PHYS-0C, ahead of TOOLS-5; its upstream 7A is dropped and 7A now depends on it. Scope: Fermi pressure on in DEFAULT_WORLD, and every rule, default and test that pins it to 0 removed across the repository (inventory under Defaults). It also owns the PHYS-0C pad edge-density it.fails. The design pass (prototype the free-electron-density lead in the engine, then Checkpoint PHYS-0D-1) comes before the code-fit pass and the Goldfish review.

---

## Phase `PHYS-1`: Tier 1 Magic-Number Elimination — Relativistic Boris Push, Unified `relaxCoupling` & Contact/Turn-On De-Tuning

* **Phase ID:** `PHYS-1`
* **Status:** BLOCKED (6B, PHYS-0, PHYS-0C, PHYS-0D, 7A)
* **Depends On (Upstream):** `5A`–`5F`, `6A`, `6B`, `PHYS-0`, `PHYS-0C`, `7A`, `PHYS-0D`
* **Depended On By (Downstream):** `PHYS-2`
* **Functional Description:**
  * Eliminates the Tier 1 redundant speed clamps and dead parameters accumulated during earlier calibration loops without altering macroscopic lesson behavior.
  * Retires `MAX_FREE_ELECTRON_SPEED` (`src/webgpu/stages/push.ts`) by activating the relativistic branch of `borisPush` (`u = gamma * v`), which bounds carrier speeds strictly below `world.c`.
  * Makes `WorldSettings.relaxCoupling` live: it drives the longitudinal replenishment factor, an unnamed literal in `couplePhiToE` today, and the setup solve no longer discards it with `void relaxCoupling`.
  * **No longer in this phase (`GPU-ONLY-7`):** engine unification, and the attribution of comparison rows. ADR-0021 Decision 12 turned those rows into GPU-versus-first-principles targets with their own owners (`KNOWN_GAP_RESTATEMENTS` in `tests/long/lesson-contracts.test.ts`).
  * **Targets this phase owns:**
    * **`F6.1` (Tier 1, oracle rank 1):** closed-box energy drift `< 0.02` over 2,000 steps at seed 11, `it.fails` in `tests/gpu/tier1-conservation.test.ts`. Never change its seed or bound.
    * **Relativistic push (Tier 1, rank 2):** cyclotron radius and frequency match the closed form with $\gamma$ at speeds near `c`, and no particle reaches `c`.
    * **Energy (rank 1):** `snapshotEnergy` (`src/webgpu/evaluators.ts`) uses $(\gamma - 1) m c^2$, and the conservation tests keep their bounds.
    * **Metal `R(T)` (the retired `F6` criterion, unmet when last measured):** in `displacementOnly` scattering, resistance at the hot temperature is at least 1.3 times that at the cold one. Recover the protocol from `git show a456012^:feasibility/cases/f6-resistance-vs-temperature.ts` at the code-fit pass and restate it as a Tier 1 strip scenario. No item of this phase is known to fix it; diagnose it, and if it belongs elsewhere hand it on with the measurement.
* **Architectural / Design Description:**
  * **Relativistic Boris push (`borisPush` and its call in `pushElectrons`, `src/webgpu/stages/push.ts`):** pass `params.c` instead of `0.0`, and remove the post-push `MAX_FREE_ELECTRON_SPEED` clamp. Store proper velocity `u`, or rebuild $\gamma$ from `u`: rebuilding it from coordinate velocity cancels catastrophically in `f32` as $|v| \to c$. Keep the thermostat consistent with the stored quantity.
  * **`relaxCoupling` (`couplePhiToE` in `src/webgpu/stages/fields.ts`, the `SimParams` packing in `src/webgpu/layout.ts`, `relaxDirichletPhi` in `src/sim/poisson.ts`):** drive the replenishment literal in `couplePhiToE` from `WorldSettings.relaxCoupling` and remove `void relaxCoupling;`. The setup solve holds its own `jAlpha` literal: drive it from the same setting, or delete that coupling if the code-fit pass shows the cold-start solve never reaches it. Then un-hide the World Settings control that `PARITY-1` F9 hid.
  * **Contact unsticking threshold (the `localRho` branches of `pushElectrons`):** replace the tuned threshold with one derived from the grid, behind `PHYS-0C`'s explicit flags. Never re-introduce `fermiPressure` or the global `sourceOn` as a gate.
  * **Transit-time PSU turn-on ramp (`evaluateElectrodeVoltage`, `src/sim/psu.ts`):** replace the hard-coded startup ramp with a smooth light-transit ramp parameterized by `c * time / max(width, height)`.
  * **Before and after tables:** removing the clamp removes an energy sink every lesson was tuned with. Measure every shipped lesson step before and after (`npm run measure -- --preset <id> --step <n> --seeds 1-3 --backend chrome`) and record both in ladder notes. The tables are evidence; the gate is the Tier 1 scenarios and Tier 2 contracts.
  * **`F6.1` diagnosis so far (2026-11-06, `llvmpipe`; `closedBox(20, 20, 11)`, `heatExchangeRate` 0, `fermiPressure` 0, 2,000 steps):** drift is 0.0266 at seed 11 and 0.0192 at seeds 12 and 13. It dips to about −0.02 by step 250, returns to about 0 at 1,000, then rises. The source is off and `dampedWall` and `dirichletRelaxation` are false, so the replenishment and `localRho` paths do not run, and the speed clamp never fires. Halving `dt` gives 0.0240, so it is not time-integration error. `DEPOSIT_SNAP` from 256 to 65536 stays inside the seed spread. Relativistic Boris is the only item of this phase on that path. The second candidate is the boundary: electrons reflect at the Metal/Vacuum edge of the inner block while `coreInteraction` acts across it within the 3x3 stencil. Diagnose before flipping the `it.fails`. If the drift traces to boundary core or field coupling, hand `F6.1` to `PHYS-2` with the measurement.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase PHYS-1, including every `[Handoff Note]`) and implement **Phase PHYS-1: Tier 1 Magic-Number Elimination**. Measure on `WebGPUEngine` only.

  1. **Baseline:** confirm `timeout 20m npm run test:long:rtx` is green, then record the before table of every shipped lesson step with `npm run ladder note PHYS-1 "<baseline>"`.
  2. **Relativistic Boris push:** as specified, with the Tier 1 cyclotron scenario and `(gamma - 1) m c^2` in `snapshotEnergy`.
  3. **`relaxCoupling`:** as specified, including the World Settings control.
  4. **Contact unsticking threshold:** one grid-derived threshold behind `PHYS-0C`'s flags.
  5. **PSU ramp:** the light-transit ramp.
  6. **`F6.1` and metal `R(T)`:** diagnose each. Flip an `it.fails` only when it passes unchanged; otherwise record the measurement and name the phase that should own it.
  7. **After:** record the after table and the before → after change per observable via `npm run ladder note PHYS-1 "<text>"`. Checkpoint PHYS-1-1 must hold.
  8. Validate WGSL (`npm run test:gpu`, plus the wgsl-tools MCP when available), then run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, `timeout 20m npm run test:long:rtx` and `npm run ladder done PHYS-1`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-1-1`:** Confirm that relativistic Boris integration at `c = 5` preserves every Tier 2 contract of the shipped lessons (`tests/gpu/lessons-tier2.test.ts`, `tests/long/lesson-contracts.test.ts`) with zero Courant or CFL violations.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: removed engine unification and the attribution of comparison rows (ADR-0021 Decision 12); upstream no longer includes 6.0; status annotation corrected. Hook points are GPU symbols (borisPush, MAX_FREE_ELECTRON_SPEED, couplePhiToE, localRho branches) plus the host-side setup solve and PSU ramp. Owned targets: F6.1, the relativistic cyclotron oracle, relativistic energy in snapshotEnergy, and the retired F6 metal R(T) criterion. Baseline is test:long:rtx plus before and after tables of shipped lesson steps. Folded 10 notes, keeping the F6.1 diagnosis in the spec. Left for code-fit: whether the setup solve still reaches its jAlpha coupling. Needs its own code-fit pass and Goldfish review before handoff.


---

## Phase `PHYS-2`: Tier 2 Field & Contact De-Calibration — Helmholtz Longitudinal Projection, Field-Driven Ohmic Contacts & Boltzmann Bound Scaling

* **Phase ID:** `PHYS-2`
* **Status:** BLOCKED (PHYS-1)
* **Depends On (Upstream):** `PHYS-1`
* **Depended On By (Downstream):** `PHYS-3`
* **Functional Description:**
  * Eliminates the Tier 2 field-coupling and battery-pump magic numbers that were introduced to compensate for SOR potential lag and non-local carrier teleportation.
  * Makes the longitudinal part of the Yee electric field consistent with `-grad(phi)` by construction, so `-int E · dl` and `phi(b) - phi(a)` agree without a one-way replenishment boost.
  * **Targets this phase owns (ADR-0021 Decision 12; retiring the comparison closed none of them):**
    * **Charge continuity through the pump (Tier 1, oracle rank 1):** with every pump transfer deposited as a ribbon current, `continuityResidual` (`src/webgpu/evaluators.ts`) is zero in integer units across a transfer.
    * **Line integral against potential (Tier 1 and Checkpoint `PHYS-2-1`, rank 2):** `voltageBetween` and the `samplePhi` difference agree within 10%.
    * **`F1` width scaling:** `I(H = 6) / I(H = 3)` in `[1.6, 2.4]` on `uniformStrip`, `it.fails` in `tests/gpu/tier1-relations.test.ts`, and the `L03` neck width scaling `it.fails` in `tests/gpu/lessons-tier2.test.ts`.
    * **`F3` energy balance:** Poynting flux into a resistive strip against Joule power (the retired `F3` criterion, `balanceError <= 0.32`, unmet when last measured). Recover its definition from `git show a456012^:feasibility/cases/f3-energy-through-field.ts` at the code-fit pass and restate it as a Tier 1 scenario.
    * **Lattice heating:** "Lesson heating and generation" in `docs/KNOWN-INCONSISTENCIES.md` §2.4 had no owner. It belongs with `F3`: the lattice heating rate of a driven strip equals the Joule power within the same balance.
    * **`F6.1`**, if `PHYS-1` hands it over.
* **Architectural / Design Description:**
  * **Longitudinal-field consistency (`couplePhiToE` in `src/webgpu/stages/fields.ts`; the setup solve `relaxDirichletPhi` in `src/sim/poisson.ts`).** Deposition is already Esirkepov charge-conserving (ADR-0003), so FDTD preserves $\nabla\cdot\mathbf{E} = \rho/\varepsilon$ by itself. Longitudinal error comes only from non-conserving operations: pump transfers that are not deposited as current, Dirichlet electrode pins, and the electrode-face and replenishment couplings. An earlier draft asked for a "Helmholtz projection" from `phiPrev`; that was not a Helmholtz decomposition and is withdrawn. Do this instead:
    * route every pump transfer through the ribbon deposit (`ribbonCharge` in `src/webgpu/stages/deposit.ts`, the `ribbonTransfer` regime flag), and treat electrodes as boundary conditions;
    * optionally add Marder/Boris divergence cleaning (solve $\nabla^2 \delta\phi = \nabla\cdot\mathbf{E} - \rho/\varepsilon$, then $\mathbf{E} \mathrel{-}= \nabla\delta\phi$) as a safety net;
    * retire the electrode-face factor and the replenishment in `couplePhiToE`, and their counterparts in the setup solve;
    * remove the global `switchOpen` gate if `PHYS-0` kept it, and preserve the `L05` flyback metric `PHYS-0` verified.
  * **Field-driven neutral ohmic contacts (`src/webgpu/stages/pump.ts`):** replace the pump heuristics with local charge-neutral replenishment driven by the boundary field `-grad(phi)`. The heuristics are the cooldown (`minCooldown`), the smoothed-rate cap (`maxSmoothRate`), the reserve fraction, the `0.72` interior threshold in `needsInteriorReplenish`, the `0.42` edge offset, `vDrift`, the `deadbandPassed` / `vMeasPassed` / `workFunctionPassed` gates, the interior placement `chosenSite + 0.15 + 0.7 * rng` and the position jitter. Mutants `U1` and `U2` of `docs/audits/GPU-ONLY-3-mutants.json` and `tests/gpu/pump.test.ts` guard the present pump; update them.
  * **Boltzmann-derived bound-electron scaling:** replace `boundScale` in `src/webgpu/stages/thermostat.ts` and its setup counterpart `vScale` in `src/sim/bonds.ts` (including the `bindingEnergy < 3.0` branch) with a parameterless factor derived from `T / bindingEnergy`.
  * **`F1` diagnosis so far (2026-11-06, `llvmpipe`; `uniformStrip(20, H, V, seed)`, seeds 1–2, `CANONICAL_LESSON_WORLD`, 500 warm + 1,000 window):** the ratio is 1.13–1.35 at 1, 2 and 4 V, while voltage scaling (about 2.0) and length scaling (about 0.59) hold. It is not pump-limited: transfers run at 0.044–0.116 e⁻/step against a cap of 0.40, and removing the cooldown, the rate cap or the reserve floor leaves the ratio at 1.08–1.36. The drive sags instead (mean `V_meas` falls well below the source at 2 V and 4 V), and raising the replenishment factor tenfold, as a diagnostic only, gave 1.36–1.59 with a voltage overshoot. So the sensitive term is the longitudinal replenishment, not pump supply. Separately, far-end drift starts at `t = 0.5` to `1.5` on `L = 40`, before `L / c = 8`, because the full-domain potential solve reaches the far end first.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 160 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase PHYS-2, including every `[Handoff Note]`) and implement **Phase PHYS-2: Tier 2 Field & Contact De-Calibration**. Measure on `WebGPUEngine` only.

  1. **Baseline:** confirm `timeout 20m npm run test:long:rtx` is green and record the before table of every shipped lesson step (`npm run measure -- --preset <id> --step <n> --seeds 1-3 --backend chrome`) with `npm run ladder note PHYS-2 "<baseline>"`.
  2. **Longitudinal-field consistency:** the four items of the spec, then Checkpoint PHYS-2-1.
  3. **Field-driven ohmic contacts:** replace the listed pump heuristics, and update mutants `U1` and `U2`.
  4. **Boltzmann bound scaling:** in `src/webgpu/stages/thermostat.ts` and `src/sim/bonds.ts`.
  5. **Owned targets:** add the Tier 1 scenarios for pump continuity, `F3` and lattice heating. Flip the `F1` and `L03` `it.fails` only when they pass unchanged; otherwise record the measurement and stop for Elephant review.
  6. **After:** record the after table and the before → after change via `npm run ladder note PHYS-2 "<text>"`.
  7. Validate WGSL, then run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, `timeout 20m npm run test:long:rtx` and `npm run ladder done PHYS-2`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-2-1`:** Verify that `voltageBetween` (`-int E · dl`) and `samplePhi(b) - samplePhi(a)` agree within `<= 10%` on a Tier 1 two-electrode box and strip and across the shipped lessons, and that `f5-inductor` keeps the flyback metric `PHYS-0` verified (terminal to terminal, 3 seeds, transit-aware window), not the old closed-switch-ratio test.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: hook points are GPU only (couplePhiToE, stages/pump.ts heuristics, boundScale) plus the setup counterparts in src/sim/poisson.ts and src/sim/bonds.ts; the withdrawn Helmholtz wording is replaced in the spec by the longitudinal-consistency list. Owned targets: pump continuity residual, line integral against potential, F1 width scaling and the L03 neck it.fails, the retired F3 energy balance, and lattice heating, which had no owner in docs/KNOWN-INCONSISTENCIES.md. Folded 6 notes, keeping the F1 diagnosis in the spec. Left for code-fit: the F3 definition from git history. Needs its own code-fit pass and Goldfish review before handoff.
  * **[Handoff Note]:** From the PHYS-0C code-fit, 2026-11-10 (disposable copy, llvmpipe): a neutral-pad pump rule (transfer only while the plus pad holds more free electrons than sites, no cap on the minus pad, no frac) removed the L03 emission waves, held both pads at 1.00 free electrons per site and kept the L03 transfer rate at 2.1 to 2.5 per 20 steps. It failed the L04 contract V_cap(step 0) > 0.5 x 4.0 V (1.71 V: the reserve acts as a charge reservoir that charges the capacitor faster) and left 5 tests in tests/gpu/pump.test.ts with zero transfers. PHYS-0C removes only the minus-pad cap (maxLowAllow); the plus-pad floor, frac, the rate cap and the cooldown remain for this phase.
  * **[Handoff Note]:** From PHYS-0C Stage B2: keeping the plus pad neutral (returning each electron as it arrives, no frac at all) also removed the PSU emission waves and held both pads at 1.00 free electrons per site, but the L04 capacitor then charged more slowly (V_cap 1.71 V against the > 0.5 * 4.0 V contract) and 5 tests in tests/gpu/pump.test.ts that rely on the reserve transferred nothing.


---

## Phase `PHYS-0B`: Dielectric Integrity — Energy-Based Insulator Ionization & L04 Leak-Free Capacitor

* **Phase ID:** `PHYS-0B`
* **Status:** READY
* **Depends On (Upstream):** `6A`, `PARITY-1`, `GPU-ONLY-7`
* **Depended On By (Downstream):** `PHYS-3`, `6D`, `7A`, `REL-0`
* **Functional Description:**
  * **Problem (owner report and Elephant review, November 2026):** in `L04` (`f4-capacitor`), the `Insulator` dielectric begins conducting a steady stream of electrons after a few thousand steps, so the capacitor stops blocking DC.
  * **State on the GPU:** on the `±4 V` storyboard replay the steady residual current over steps 1,000–2,000 is `-0.0667 A` against the `< 0.005 A` blocking target (`docs/KNOWN-INCONSISTENCIES.md` §2.4); it is the `it.fails` `|I_in(step 1)| < 0.005 A` in `tests/long/lesson-contracts.test.ts`. `L04` Step 4 (8 V AC) replayed through `SimulationController` showed a DC mean `I_in` of about `-0.04 A` over steps 4,000–6,000. The 10 V DC case has not been measured on the GPU (Checkpoint `PHYS-0B-1`).
  * **Leads to re-establish in Stage A.** They were observed on the retired solver, so treat them as leads, not evidence:
    * At 10 V every seed leaked amperes of DC, `V_cap` sagged and free electrons sat in the gap. Bond-freeing events began only after about 2,000 steps, balanced by captures, and the gap lattice heated once leakage started.
    * Mechanism, from classifying each crossing by bound state: (1) free electrons in the − plate are captured across the metal/insulator interface into insulator bond vacancies; (2) they are freed inside the insulator into its conduction band and drift across the gap; (3) they exit downhill into the + plate, and the PSU pump returns them to the − terminal.
  * **Root-cause hypotheses:**
    * **D1 — Harmonic freeing radius:** `Insulator` (`bondStiffness = 4.0`) fails the `k < 3.5` anharmonic test of the bond force in `pushElectrons` (`src/webgpu/stages/push.ts`), so its bond is a pure harmonic spring. It is freed in `src/webgpu/stages/bonds.ts` when the spring energy reaches $E_f$, i.e. at radius $d_b = \sqrt{2E_f/k} \approx 1.58$. A static field shifts the equilibrium by $d_0 = qE/k$, so the thermal energy still needed is only $\tfrac12 k (d_b - d_0)^2$. That drops from 5 eV toward about 2 eV at plate fields, which is far stronger field-assisted ionization than real barrier lowering (Poole–Frenkel, $\propto\sqrt{E}$).
    * **D2 — Thermal runaway:** leakage Joule-heats the gap lattice, which increases anchor jitter and makes freeing easier still.
    * **D3 — Onset delay:** no capture can happen until the first vacancy forms, which roughly matches the gap lattice warming to the bath temperature.
    * **D4 — Spec vs shipped storyboard:** the `6A` spec puts `L04` Steps 1 and 3 at ±10 V, but the shipped storyboard (`src/ui/experiments.ts`) uses +4 V / +4 V / −4 V DC and an 8 V AC Step 4 (`acAmp = 8.0` on both electrodes). The AC step's peak voltage has never been checked for leakage.
  * **Targets** (`WebGPUEngine`, 3-seed mean; `f4-capacitor` unless stated):
    * **DC blocking with margin (Tier 2, `L04`; hardened at owner request, November 2026):** at ±4 V and ±10 V, run 12,000 steps and average over steps 6,000–12,000. Require `|I_in| < 0.005 A`, mid-gap crossing rate below 0.0002 e⁻/step, and `V_cap` at step 12,000 within 5% of its step-1,000 value (no sag).
    * **Hot-lattice blocking:** the same ±4 V criteria hold with the bath at `T = 0.5`, because the leak is a thermal runaway (D2) and Joule heating from neighbouring lessons or a user's temperature slider must not trigger it.
    * **Breakdown margin:** sweep the DC source upward (4, 6, 8, 10, 12, 14, 16, 20 V; 12,000 steps each) and record the leak-onset voltage `V_bd`, the first voltage where the 12,000-step leakage exceeds 0.005 A. Require `V_bd ≥ 2.5 × V_peak`, where `V_peak` is the largest `|V+ − V−|` the harness actually measures across the plates anywhere in the `L04` storyboard (including the Step 4 AC peak, not assumed from `acAmp`). Make this a regression test, so any later lesson that raises the voltage, or any physics change that lowers `V_bd`, fails it.
    * **AC unchanged:** the `L04` displacement current `|I_AC,rms| > 0.15 A` (8 V, `acFreq = 0.25`) still holds, and the Step 4 DC mean meets the blocking bound.
    * **Breakdown still possible (Tier 1, oracle rank 2; unprototyped, so the code-fit pass prototypes it):** in the Stage B well, a single bound electron at `T = 0` in a uniform field stays bound below the closed-form critical force $qE_{\text{crit}} = \sqrt{k E_b / e}$ (the maximum of $|\nabla U|$, reached at $r = \sqrt{E_b / k}$) and is freed above it. Deterministic, no shot noise. This shows the fix is physics, not a hard block.
    * **Energy (Tier 1, rank 1):** closed-box energy drift with an `Insulator` block stays within the existing bound once `snapshotEnergy` uses the new well.
    * **Dielectric charge ratio (Tier 1, rank 2; the retired `F4` criterion, unmet when last measured):** at equal voltage a plate pair with an `Insulator` gap stores at least 1.3 times the charge of the same pair with a `Vacuum` gap.
* **Architectural / Design Description:**
  * **Stage A — Reproduce (no `src/` changes):** measure ±4 V and ±10 V DC and the Step 4 AC drive on 3 seeds (`npm run measure -- --preset f4-capacitor --V 4,10 --seeds 1-3 --warm 4000 --window 2000 --probes V_cap,I_in --ammeter mid:35,15,35,25 --backend chrome`), add a gap free-electron count read from a `GpuSnapshot`, and record the baseline with `npm run ladder note PHYS-0B "..."`. Confirm or reject the leads on the GPU.
  * **Stage B — Energy-based ionization, applied to insulator bond spots only (`spotFreeingEnergy >= 3.0`, the existing semiconductor/insulator split):**
    * Replace the harmonic spring and freeing radius with the saturating orbital well planned for `PHYS-3`: $U(r) = E_b\,(1 - e^{-k r^2 / (2E_b)})$, with force $-\nabla U$. Free an electron only when its total energy relative to the anchor ($\tfrac12 m |\mathbf v - \mathbf v_{\text{anchor}}|^2 + U(r)$) reaches $E_b$. Under an applied field the combined potential $U(r) - qEr$ then has a real saddle, so barrier lowering emerges from the shape of the well.
    * Hook points: the bond force in `pushElectrons` (`src/webgpu/stages/push.ts`), the freeing rule in `src/webgpu/stages/bonds.ts`, the spot setup in `src/sim/bonds.ts` if spot parameters change, and the bond potential term of `snapshotEnergy` (`src/webgpu/evaluators.ts`). Keep explicit WGSL struct offset comments.
    * Semiconductor spots (`< 3.0`) must stay unchanged so the `6B` measurements hold: the new branch is predicated on insulator spots only. Verify with `npm run test:gpu` and `timeout 20m npm run test:long:rtx`; where proof is needed, compare two live same-seed runs behind a temporary world flag (nothing is stored).
  * **Stage C — Tests:**
    * **Tier 2:** flip the `L04` `it.fails` and add the hardened Targets through `collectLessonContracts`, so they run on the RTX. Sizing: DC blocking, hot lattice and the breakdown sweep are 14 voltage cases × 3 seeds × 12,000 steps, about 5 × 10^5 steps, which is 25 to 37 minutes at 3 to 4.4 ms per step (`TOOLS-2` exit runs). They cannot share one command. The code-fit pass measures the per-step cost on `f4-capacitor` and splits them into named subsets of under 20 minutes each. Never cut steps, seeds or voltages to fit.
    * **`npm run test:gpu`** keeps a short single-seed smoke at ±4 V.
    * **Tier 1:** the critical-field, energy and dielectric-ratio scenarios in `tests/gpu/`, built in `tests/gpu/helpers/microScenes.ts`.
    * Update the `@invariants` headers of `src/webgpu/stages/bonds.ts` and `src/webgpu/stages/push.ts`, and append `## Amendment (<Month YYYY>)` to the ADR that governs bond events (`docs/adr/0008`, plus any ADR that defines the spring model).
  * **Out of scope / forbidden:** raising `Insulator` `bindingEnergy`, `energyOffset` or `bondStiffness` as tuning knobs; blocking conductor-to-insulator capture outright (filling insulator holes from the metal is physical, since the insulator valence band lies below the metal Fermi level); clamping `rho` or `phi`; changing the capture gates (`efScale`, `0.54`, `dotDv`) or `thermoScale` (all `PHYS-3`).
  * **Decision gate:** if the Targets cannot be met within these rules, record the measurements, set `PHYS-0B` to `BLOCKED`, and stop for Elephant review. Meanwhile the `L04` storyboard may only use voltages measured to be leak-free; do not hide the leak in the copy.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase PHYS-0B: Problem, State, Leads, Hypotheses D1–D4, Targets, Stages A–C, Out of scope, Decision gate) and implement **Phase PHYS-0B: Dielectric Integrity** for `f4-capacitor` (`L04`). Measure on `WebGPUEngine` only.

  1. Stage A: reproduce the leak with NO `src/` changes, and record the baseline via `npm run ladder note PHYS-0B "<text>"`.
  2. Stage B: implement the saturating orbital well and the energy-based freeing criterion for insulator spots (`spotFreeingEnergy >= 3.0`) in WGSL, with its potential in `snapshotEnergy`. Leave semiconductor spots untouched.
  3. Stage C: implement the Targets as Tier 1 scenarios and Tier 2 contracts, in subsets that each run under 20 minutes, and update headers and ADRs. Then restore the storyboard to the spec's ±10 V if the Targets hold there.
  4. Never weaken a threshold, swap in an easier metric, or tune a material constant to pass. Follow the Decision gate if the Targets are not met.
  5. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`, then each named subset.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-0B-1`:** The 10 V leak and its mechanism were characterised before the solver retirement. Confirm them on WebGPU in Stage A; the owner most likely saw the leak in the browser.
  * **Checkpoint `PHYS-0B-2`:** `PHYS-3` must generalise this insulator-only orbital well to semiconductor spots rather than adding a second model; `PHYS-3` lists this phase as upstream for that reason.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: the GPU state is the -0.0667 A residual at 4 V and the L04 it.fails; the 10 V leak and its mechanism are leads to confirm in Stage A. Hook points moved to the GPU (bond force in pushElectrons, freeing rule in stages/bonds.ts, snapshotEnergy). Targets keep every threshold and add Tier 1 scenarios: closed-form critical field of the saturating well (unprototyped), energy conservation, and the retired F4 dielectric charge ratio >= 1.3. Sizing: 14 voltage cases x 3 seeds x 12,000 steps is about 5e5 steps, 25 to 37 min at 3 to 4.4 ms per step, so the long targets split into named subsets under 20 minutes each. Folded 3 notes. Left for code-fit: the per-step cost on f4-capacitor and whether the GPU frees insulator bonds at the harmonic radius. Needs its own code-fit pass and Goldfish review before handoff.

---

## Phase `PHYS-3`: Tier 3 Semiconductor Bond & Interface De-Calibration — Continuous Orbital Potential & Energy-Conserving Band Transitions

* **Phase ID:** `PHYS-3`
* **Status:** BLOCKED (PHYS-2, PHYS-0B)
* **Depends On (Upstream):** `PHYS-2`, `PHYS-0B`
* **Depended On By (Downstream):** `6C`
* **Functional Description:**
  * Replaces the Tier 3 piecewise semiconductor state-machine thresholds (about 15 magic numbers in `src/webgpu/stages/bonds.ts`, `src/webgpu/stages/push.ts` and the spot setup in `src/sim/bonds.ts`) with a continuous saturating orbital potential and a unified energy-conservation law for ionization, capture, vacancy hopping, and metal-semiconductor contacts.
  * **This phase makes the semiconductor regime trusted (ADR-0021 Decision 10).** Until it lands, `L06`–`L08` and `L10` carry smoke checks and deferred contracts.
  * **Targets this phase owns:**
    * **Energy (Tier 1, oracle rank 1):** capture, freeing and hopping conserve total energy with the orbital potential counted in `snapshotEnergy` (`src/webgpu/evaluators.ts`); closed-box drift on a Silicon block stays within the existing bound.
    * **Thermal activation (Tier 1, rank 2):** free-carrier generation on a uniform Silicon block follows the Boltzmann factor of `bindingEnergy / T`, and depends on temperature only through the local lattice energy. `KNOWN_GAP_RESTATEMENTS` already cites `tests/gpu/tier1-bonds.test.ts` for this (`F7`), but that file does not exist; create it here.
    * **`L08` junction (Tier 2, binding once this phase lands):** unbiased equilibrium `|V_diode(step 1)| < 0.25 V`; the voltmeter bound `|V_diode| <= 1.15 × |V_ext|` under both biases, which is never softened; reverse leakage `I_rev < 0.02 A` with rectification `|I_fwd / I_rev| >= 20` in the lesson regime. The last two were the skipped tests of the deleted `tests/sim/pn-junction.test.ts`.
    * **`F8` vacancy drift (the retired criterion, unmet when last measured):** recover it from `git show a456012^:feasibility/cases/f8-vacancy-drift.ts` at the code-fit pass and restate it as a Tier 1 scenario.
    * **Deferred lesson contracts:** every `it.fails` that `6B` assigns to this phase, and the `L01` semimetal `I_bar` target that `6A-R` leaves deferred, flip unchanged.
* **Architectural / Design Description:**
  * **One orbital model:** generalise `PHYS-0B`'s insulator well $U(r) = E_b\,(1 - e^{-k r^2 / (2E_b)})$ to semiconductor spots; do not add a second model. It is parameterized strictly by `(bindingEnergy, bondStiffness)` and uses the local lattice energy, never the bath setpoint `params.surroundingsT`. It replaces:
    * the `hostStiffness` multiplier and its `bindingEnergy >= 3.0` branch (`src/sim/bonds.ts`);
    * the anharmonic wall and its `k < 3.5` branch (the bond force in `pushElectrons`, `src/webgpu/stages/push.ts`);
    * in the freeing rule of `src/webgpu/stages/bonds.ts`: the proximity gate `distSq < 0.36`, `thermoScale`, the `0.65` / `0.25` energy gates it selects, and the floor on the release speed.
  * **Why `thermoScale` goes:** it reads the bath setpoint, not the local lattice temperature, and the ionization gate jumps as soon as `T > 0.25`, which is also the `checkStability` floor. So the coldest legal lesson temperature sits on a discontinuity, and much of the `L06` thermal ratio is this programmed ramp rather than statistics.
  * **Unified, conservation-based transitions:** capture, hopping and contact injection obey the local two-band criterion $\Delta E_{\text{band}} + \Delta U_{\text{orbital}} + q\,\Delta\phi \le E_{\text{kin}}$, conserving energy and momentum, within 8 storage buffers per stage. It replaces, in `src/webgpu/stages/bonds.ts`, `efScale`, the `0.54` capture distance, the `dotDv` gate, the `isSemiSpot` split, the hop score (`0.18 * vRel`, `score > 0.012`) and the `vTarget` saddle kick; the interface-release field thresholds; and the conductor-to-P barrier (`transitionDeltaMat` in `src/webgpu/stages/push.ts` is the candidate). Leave the switch barrier alone; `PHYS-0` owns it.
  * **Port caveat:** this list was carried over from the retired solver's spec. On 2026-11-10 only the items named with a symbol were confirmed in the WGSL; the code-fit pass confirms the rest.
  * **`freeingEnergy`:** `DEFAULT_MATERIALS` gives Silicon, Donor and Acceptor a `freeingEnergy` that differs from `bindingEnergy`, and `updateMaterialSpec` couples the two when a patch sets only one. Decide here whether `freeingEnergy` stays a separate field.
  * **Tests:** `tests/gpu/bonds.test.ts` particle setups may change with the well; its conservation and state-transition assertions stay.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 200 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase PHYS-3, including every `[Handoff Note]`) and implement **Phase PHYS-3: Tier 3 Semiconductor Bond & Interface De-Calibration**. Measure on `WebGPUEngine` only.

  1. **Baseline:** confirm `timeout 20m npm run test:long:rtx` is green and record the before table (3 seeds) for `L04` (the `PHYS-0B` criteria), `L06`, `L07`, `L08` and `f9-mosfet-transistor` with `npm run ladder note PHYS-3 "<baseline>"`.
  2. **One orbital model:** generalise the `PHYS-0B` well to semiconductor spots and remove the listed gates.
  3. **Unified, conservation-based transitions:** in WGSL, within 8 storage buffers per stage.
  4. **Acceptance:** the owned Targets pass, Checkpoint PHYS-3-1 holds, and every `it.fails` assigned to this phase flips unchanged. If L06's temperature dependence now emerges from statistics, add a note on `6B` allowing exponential / Boltzmann wording in a follow-up.
  5. Update `docs/KNOWN-INCONSISTENCIES.md` §2.5: `L06`–`L08` and `L10` move to the trusted regime with binding contracts.
  6. Validate WGSL, then run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, `timeout 20m npm run test:long:rtx` and `npm run ladder done PHYS-3`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PHYS-3-1`:** Confirm that PN diode rectification (`L08`), `L04` dielectric blocking, the `L06` and `L07` targets and MOSFET inversion (`f9-mosfet-transistor`) emerge from the unified orbital potential without per-device threshold branches. BJT gain and JFET pinch-off are checked in `8.1`.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: hook points moved to stages/bonds.ts, stages/push.ts and the spot setup in src/sim/bonds.ts; the deleted tests/sim/pn-junction.test.ts criteria are now L08 Tier 2 targets (I_rev < 0.02 A, rectification >= 20, the 1.15x bound). Owned targets also cover Tier 1 energy conservation, Boltzmann thermal activation and the retired F8 vacancy drift. Finding: KNOWN_GAP_RESTATEMENTS cites tests/gpu/tier1-bonds.test.ts, which does not exist; this phase creates it. The gate list was ported from the retired solver spec and only the symbol-named items were confirmed in WGSL. Folded 7 notes. Needs its own code-fit pass and Goldfish review before handoff.


---

# PART IV: Open-Source Licensing & Public Release (`7A`)

## Phase `UI-1`: Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading

* **Phase ID:** `UI-1`
* **Status:** DONE
* **Depends On (Upstream):** `6A`, `HOTFIX-1`
* **Depended On By (Downstream):** `UX-1`, `7A`, `HOTFIX-2`
* **Functional Description:**
  * **Problem (owner request and Elephant review, November 2026):** the owner cannot tell whether the canvas on screen is the shipped lesson, their own edited copy, or an outdated snapshot.
    * The app saves the whole session (scene materials, electrodes, probes, storyboard steps, guidance, prediction, UI profile, `worldOverrides`) to `localStorage` key `STORAGE_KEY` (`src/ui/share.ts`) on startup, lesson selection and many other actions. It restores that snapshot on the next load, ahead of the code.
    * Verified on a clean origin: a snapshot is written right after the first load, with zero interaction.
    * Consequence: once an agent changes a preset (scene, storyboard, world settings), the restored snapshot silently masks the change for the last-opened lesson. Agents and the owner end up looking at different lessons.
  * **Pristine definition (resolves Checkpoint `UI-1-1`):** only structural edits count. Moving a slider, flipping a switch, changing visible layers or changing storyboard step is normal lesson use, so none of them shows a badge, marks the session as edited, or is saved. There is no `Adjusted` state, so students are never told that using a control changed something.
  * **Deliverable 1 — divergence detection:** a pure function `getCanvasDivergence(session): { structural: string[]; stale: boolean | 'unknown' }` in `src/ui/sessionController.ts`.
    * `structural` compares the session with the shipped lesson at its current step, using exactly these strings, in this order: `Grid size changed`, `Materials: N cell(s) changed`, `Material settings changed` (the `MATERIALS` table), `Electrodes changed` (every config field except `dcVoltage`, which the voltage and gate sliders and each step's `sourceVoltage` write), `Probes: +N`, `Probes: -N` or `Probes edited`, `Storyboard edited`, `Title edited`, `Guidance edited`, `Prediction edited`, `UI profile edited`, `World settings changed`. That last check compares effective values, `session.worldOverrides?.[k] ?? DEFAULT_WORLD[k]` against `preset.worldOverrides?.[k] ?? DEFAULT_WORLD[k]`, for every key of `DEFAULT_WORLD` except `surroundingsTemperature`, because the modal's Apply writes all its fields and the temperature slider is a runtime control. `N cell(s)` is `1 cell` or `N cells`. `unlockAllControls` never counts.
    * **Baseline:** `preset.buildScene()` normalized with `discoverElectrodes`, then, once a step has been applied, the active step's `cellPatches`, `electrodeOverrides`, `materialOverrides` and `probes`. Track `appliedStepIndex: number | null` on the session, `null` until `applyLessonStep` first runs, so a new session compares with the bare preset. Cache the baseline per preset and step, so `buildScene()` does not run on every call.
    * `stale` reads `loadedPresetHash` from the session: `undefined` gives `false`, `null` gives `'unknown'`, and a string gives `true` when it differs from the current preset's hash. When `structural` is empty, `stale` is always `false`, because nothing of the old copy remains.
  * **Deliverable 2 — snapshot versioning:** `SerializedExperimentState` is `v: 1` today; `:v2` in `STORAGE_KEY` is unrelated, and the key does not change.
    * Add optional `presetHash` and emit `v: 2` from `toSerializedState`. `validateSerializedExperimentState` accepts `v: 1` and `v: 2`, with `v: 1` meaning no hash. `exportLessonPresetToJson` keeps `v: 1`, so `lessons/*.json` stays byte-identical.
    * `computePresetHash(preset)` in `src/ui/share.ts`: 32-bit FNV-1a, 8-character lowercase hex, over JSON with recursively sorted keys of `serializeScene(preset.buildScene())` plus default probes, steps, guidance, prediction, UI profile, `worldOverrides`, title and subtitle. It must be stable across sessions; pin that with a test.
    * `SimulationSession.loadedPresetHash?: string | null`: `undefined` after the constructor and `loadPreset`; unchanged by `reset`; set by `fromSerializedState` to the state's hash, or `null` without one. `toSerializedState` keeps a stale hash, omits it when `null`, and otherwise stamps `computePresetHash`, so a save never clears staleness.
    * Add optional `stepIndex` and `materialOverrides` to the state. `toSerializedState` writes `appliedStepIndex` and the fields of `MATERIALS` that differ from `DEFAULT_MATERIALS`.
    * `fromSerializedState` sets `activeStepIndex` to `state.stepIndex ?? 0`, and `appliedStepIndex` to `state.stepIndex`, falling back to `0` for a lesson with steps and `null` otherwise. Before it builds the engine, it applies `state.materialOverrides`, or that step's `materialOverrides` when the field is absent. Today `MATERIALS` is never saved, so edits would be lost and a restored step would run with wrong materials.
    * Round-trip `showWorldSettings` in both functions; it is dropped today.
  * **Deliverable 3 — the indicator:** a badge button `#canvas-diff-badge` in the top bar next to the lesson selector, with `data-diff-state` set to `pristine`, `edited`, `outdated` or `unknown`.
    * **Precedence:** `stale === true` shows `Outdated copy` (red); `stale === 'unknown'` shows `May be outdated` (amber outline); non-empty `structural` shows `Edited` (amber); otherwise the badge is hidden with state `pristine`.
    * **Tooltip:** `[prefix, ...structural].join(' · ')`, where stale states use the prefix `Saved before this lesson changed` or `Saved by an older version`, and `Edited` has no prefix.
    * **Click:** opens `#canvas-diff-popover`, mounted outside `#top-bar` because its `overflow: hidden` clips children. It offers **Reset to the shipped lesson** and **Keep my version**.
    * **Reset** opens `<dialog id="canvas-diff-dialog">` with **Download my version (.json)** (same payload and filename as `#btn-save-json`), **Reset** and **Cancel**. Reset calls `session.loadPreset(session.preset.id)`, which clears custom text and `loadedPresetHash`, then rebuilds and applies step 0.
    * **Keep my version** sets `loadedPresetHash = computePresetHash(session.preset)`, persists and closes.
    * **Accessibility:** keyboard reachable with an `aria-label` describing the state. It fills the 44 px top bar height with a width of at least 48 px; `UX-3` owns the full 48 px height with the rest of the top bar.
    * **Narrow screens:** `#top-bar` clips its overflow, so at 390 px the badge would disappear. Under `@media (max-width: 899px)`, keep it visible by hiding the `.brand` text or compacting neighbours, in `index.html` and the mockup.
  * **Deliverable 4 — save only edits:** add `clearStorageState()` to `src/ui/share.ts` and one `persistSession(session)` helper that writes when `structural` is non-empty or `stale` is truthy, and clears storage otherwise. `saveStorageState` stays a low-level writer.
    * Replace all 16 call sites: the 14 in `src/ui/app.ts`, `src/ui/sessionController.ts:380`, and `src/ui/workspaceEvents.ts:715`.
    * Add it where nothing saves today: brush strokes in `workspaceEvents.ts`, undo, redo, clear canvas, `#btn-reset`, `KeyR`, the material editor and the world settings modal. `#btn-reset` and `KeyR` must call it after `applyLessonStep`.
    * `reset()` sets `appliedStepIndex = null`. `KeyR` does not reapply the step today, so add that, matching `#btn-reset`; otherwise it would show a false `Edited` badge.
    * **Startup:** if a restored `localStorage` snapshot has no `structural` differences, clear it and start fresh from code, including legacy ones. Otherwise restore it and skip the startup `applyLessonStep`, which would overwrite the restored edits. A fresh session, and a `#e=` link with no differences, still applies its step. A `#e=` link is never cleared from storage this way.
    * **Lesson choice:** store the selected preset id under a separate key `electron-canvas:last-preset`, and use it at startup when there is no snapshot, so a pristine lesson survives reload.
    * **Switching lessons with edits:** there is one snapshot, so `#experiment-select` must not silently replace it. If `structural` is non-empty, show the same dialog with **Download my version (.json)**, **Switch lesson** and **Cancel**. Cancel restores the selector.
* **Architectural / Design Description:**
  * Hook points: `SerializedExperimentState`, `validateSerializedExperimentState`, `saveStorageState` and `loadStorageState` (`src/ui/share.ts`); `toSerializedState` and `fromSerializedState` (`src/ui/sessionController.ts`); the startup restore and the `session.applyLessonStep` call at the end of `initApp` (`src/ui/app.ts`).
  * Absolute step semantics, extending `HOTFIX-1`: the baseline assumes each step fully defines its own overrides. Only `f1-materials-first-principles` has `cellPatches` and only `f4-capacitor` has `electrodeOverrides`, and every step of each sets them. `f4-capacitor` steps 1–3 set only `mode`, though, so stepping back from step 4 leaves its AC settings and a stuck `dcVoltage`. Fix that in `applyLessonStep`: for a step with `electrodeOverrides`, restore each electrode's config to the preset's before `setSourceVoltage` runs. Forward steps must behave as today. `this.layers` still accumulates across steps in `applyLessonStep`; that does not matter here, because layers no longer count.
  * Extract the cell-painting loop of `morphSceneCells` into an exported `applyPatchMaterials(scene, patches)` in `src/sim/morph.ts`, so the baseline and the engine paint identically. This is a refactor with no physics change.
  * Call `getCanvasDivergence` on scene edits, step changes and saves, not every frame.
  * **Structural step fix:** `applyLessonStep` restores defaults, so a teacher-drawer edit of `valenceElectrons` or `bondSlots` followed by a step reaches `updateMaterialParameters` with `structuralChange = true`. It rebuilds `session.engine` while the GPU engine keeps its old buffers. Nothing in `frame()` checks `sceneDirtyForRebuild`, so the fix belongs in the callers:
    * In `applyLessonStep`, when any material patch was structural, set `sceneDirtyForRebuild = true` and do not touch `options.gpuEngine` for the rest of the step.
    * In `applyLessonStepFn` (`src/ui/app.ts`), when the flag is set after the call: skip `syncGpuProbes` and `syncGpuParams`, pause the session, and call `void rebuildEngines(false)`, because the frame loop must not step a destroyed engine during the await.
    * In `SimulationController.applyLessonStep`, when the flag is set: skip `syncGpuParams` and `syncGpuProbes`, and call `void this.rebuildEngines(this.device)`.
    * The step's `warmupSteps` are lost in this case. It is a rare teacher-only path, so accept that.
  * Update `docs/UI-UX-SPEC.md` (top-bar section) and `docs/mockups/ui-v2-mockup.html` (the badge with `data-diff-state`, and a `#selftest` assertion for each state, then the assertion count in `docs/UI-UX-SPEC.md` and `AGENTS.md`), and the `@invariants` headers of `share.ts`, `sessionController.ts`, `app.ts`, `workspaceEvents.ts` and `morph.ts`.
  * **Tests:**
    * Divergence: pristine; one painted cell; probe added, removed and moved; step edited; each string above; voltage, gate, temperature, switch, layer and step changes stay pristine; World Settings Apply with unchanged values stays pristine.
    * **For every shipped preset, walk all steps forward and backward through `applyLessonStep` and assert `structural` stays empty.** This is the guard against false `Edited` badges.
    * Stale: hash mismatch; `v: 1` migration; a save keeps a stale hash; **Keep** clears it; reset to no differences clears it; the hash is stable across two calls.
    * Persistence: a pristine session leaves no snapshot; returning to pristine clears it; a pristine legacy snapshot is purged at startup; restored edits, including material edits and a saved step's materials, survive startup; `KeyR` on a pristine stepped lesson stays pristine; `lessons/*.json` stays byte-identical.
    * UI: badge text, `data-diff-state` and tooltip for each state, with precedence; the lesson-switch dialog; a structural step leaves the mock GPU engine untouched and triggers a rebuild in both callers; `f4-capacitor` stepped back from step 4 has default AC fields and the correct `dcVoltage`.
    * `tests/ui/share.test.ts` needs updating: `v: 2` is now valid, so assert `v: 3` is rejected instead. Keep its other assertions.
  * Visual review gate: open the app on a clean origin (`http://127.0.0.1:8124/`). `npm run server:info` prints `localhost`, so type the `127.0.0.1` address yourself. Clear only that origin's `localStorage` / IndexedDB / Cache Storage from its own page, hard-reload, and confirm the default preset loads. Never clear storage on `localhost:8124`, which holds the owner's edited canvases. Capture before/after screenshots of each badge state at 1920×1080 and 390×844, and record their paths in a ladder note.
  * **Out of scope:** changing lesson content, cloud sync, and per-lesson snapshots.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 110 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (Phase UI-1) and implement **Phase UI-1: Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test, swap a metric, tune a constant to pass, or skip a test; if a target cannot be met, record the measured values with `npm run ladder note UI-1 "<text>"`, run `npm run ladder status-set UI-1 BLOCKED` and stop.
  1. Add `applyPatchMaterials`, the baseline, `appliedStepIndex` and `getCanvasDivergence(session)` with unit tests, including the walk over every preset and step.
  2. Add `presetHash`, `v: 2`, `loadedPresetHash` and `computePresetHash`, keeping `lessons/*.json` byte-identical.
  3. Add `clearStorageState` and `persistSession`, replace all 16 `saveStorageState` call sites, add the missing ones, and change `KeyR`, startup restore and lesson switching as specified.
  4. Add the `#canvas-diff-badge` top-bar button with its popover and dialogs.
  5. Make the structural step fix, restore electrodes on steps with `electrodeOverrides`, and add `syncMaterialEditorUI` to `BrowserApp.updateUI`.
  6. Update `docs/UI-UX-SPEC.md`, the mockup and its `#selftest`, and the file headers.
  7. Follow the visual review gate in the spec (clean `127.0.0.1` origin, never clear `localhost` storage) and record screenshot paths via `npm run ladder note UI-1 "<text>"`.
  8. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UI-1-1` (RESOLVED 2026-11-04, delegated by the owner):** no `Adjusted` state. Runtime changes are normal lesson use, so they show nothing and are not saved.
  * **[Handoff Note]:** From HOTFIX-1: SimulationSession constructor/loadPreset/reset now reset MATERIALS before buildEngine(), and applyLessonStep uses absolute step material semantics. npm test is 68/68 green.
  * **[Handoff Note]:** Elephant audit of HOTFIX-1 (2026-11-04), in scope here because this phase already edits `sessionController.ts` and `app.ts`. (1) `applyLessonStep` now restores defaults, so a teacher-drawer edit of `valenceElectrons` or `bondSlots` followed by a storyboard step goes through `updateMaterialParameters` with `structuralChange = true`: `session.engine` is rebuilt, but `applyLessonStepFn` in `src/ui/app.ts` and `SimulationController.applyLessonStep` keep the old `gpuEngine`, so the engines diverge. Make a structural change during a step set `sceneDirtyForRebuild` or return a flag that triggers the existing rebuild path, and add a test. (2) `applyLessonStepFn` calls the local `updateUI()`, which never calls `syncMaterialEditorUI`, so the drawer sliders keep showing discarded edits after a step. Sync them there and add a test.
  * **[Handoff Note]:** Goldfish review 2026-11-04 resolved (spec above rewritten to match). FIX: G1-1, G2-2 `loadedPresetHash`; G1-2 exact strings; G1-3, G3-1 step-aware baseline with `appliedStepIndex`; G1-4, G4-2 precedence and Keep semantics; G1-5 full hash fields; G2-1 keep `STORAGE_KEY`, emit `v: 2`, lessons stay `v: 1`; G2-3 cached baseline; G2-4 structural step fix; G2-5 all 16 call sites plus missing ones; G2-7 popover outside `#top-bar`; G2-8 line references dropped; G3-2 skip the startup step on a restore; G3-3 last-preset key and lesson-switch dialog; G3-5 `unlockAllControls` excluded; G4-1 `share.test.ts` update and `appliedStepIndex`; G4-3 `data-diff-state`; G4-4 `127.0.0.1` reminder. REJECT: G2-3 temperature persistence and the G3-1 runtime fallback chain, because runtime changes no longer count (Checkpoint `UI-1-1`); G3-4 changing `reset()`, because the new Reset uses `loadPreset`. CORRECTION to my HOTFIX-1 note above, item (2): the live app already syncs the material editor through `applyUIProfile`; only `BrowserApp.updateUI` lacks it, so add `syncMaterialEditorUI` there. DEFER: the 48 px height of `#canvas-diff-badge` to `UX-3`.
  * **[Handoff Note]:** Goldfish re-review 2026-11-04 resolved (spec above edited to match); this was the one allowed re-review, so the worker starts next. FIX: G1-1 `reset` keeps the hash, `KeyR` reapplies the step, and `stale` is false with no differences; G1-2 `stepIndex` restored in `fromSerializedState`; G1-3 tooltip format and prompt step; G2-1 `dcVoltage` excluded from electrode comparison, and electrodes restored on steps with overrides; G2-2 `materialOverrides` saved and restored; G2-3 `showWorldSettings` round-trip; G2-4 effective world values; G3-1 callers rebuild, correcting the frame-loop claim in the first resolution; G3-2 `serializeScene` plus sorted keys; G4-1 badge stays visible at 390 px. Accepted trade-off: a teacher's direct `dcVoltage` edit does not count as `Electrodes changed`, because sliders and steps write the same field.
  * **[Handoff Note]:** Visual review gate passed on clean 127.0.0.1:8124 origin (localhost:8124 untouched; mockup #selftest 70/70). Screenshots saved at /home/mepherotus/.gemini/antigravity/brain/7edc6aaa-c682-43c5-9241-4122273af2c9/ui1-1920x1080-{pristine,edited,outdated,unknown}.png and /home/mepherotus/.gemini/antigravity/brain/7edc6aaa-c682-43c5-9241-4122273af2c9/ui1-390x844-{pristine,edited,outdated,unknown}.png. Verification: npm run typecheck, npm test (69 files, 1028 tests), bash scripts/test-gpu.sh (21 files, 156 tests), git diff --exit-code lessons/, npm run ladder:validate, npm run graph:docs -- --check, npm run headers:audit, npm run build.

---

## Phase `6A-R`: Block A Storyboard Corrections — Stability-Floor Temperatures, L02 Claims & Runtime Temperature Guard

* **Phase ID:** `6A-R`
* **Status:** READY
* **Depends On (Upstream):** `PARITY-1`, `PHYS-0C`
* **Depended On By (Downstream):** `UX-1`, `7A`, `REL-0`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** `6A` shipped Block A storyboards with issues that no other phase owns. (`L04` and `L05` copy and targets are owned by `PHYS-0B` and `PHYS-0`.)
    1. **Below the stability floor:** `L01` Step 1 runs at `T = 0.15 eV` and Step 3 at `T = 0.05 eV` (see `docs/generated/LESSON-INDEX.md`). `checkStability` requires `T ≥ 0.25 eV` at `dx = 0.5`, and `buildSimState` throws `StabilityError` below it. Storyboard steps and the temperature slider (`#slider-temp`, `min="0.05"`) set the temperature on a running engine and bypass that guard.
    2. **`L02` spec / scene mismatch:** the spec has surface charges steering the field "around wire bends", but `buildF2Scene` is a straight rail with no bends. Step 4 is titled "Scaling Voltage & Reversing Polarity" but never reverses polarity.
  * **Deliverables:**
    * **Temperatures:** raise every Block A step temperature to at least the preset's stability floor. Rework the `L01` semimetal demonstration (Step 3) so it still shows coexisting free electrons and holes at `T = 0.25 eV`, by collapsing `E_b` further rather than cooling below the floor. The callout says the simulation uses a compressed energy scale (the meaningful quantity is `E_b / k_B T`).
    * **Runtime guard:** compute the minimum stable temperature from `checkStability` for the active preset world. Apply it as the `#slider-temp` minimum and as a clamp in `SimulationSession.applyLessonStep`, with a visible one-line notice when a requested value is raised. Add a storyboard lint test asserting every step temperature of every preset passes `checkStability` for that preset's world.
    * **`L02` (owner decision B, November 2026):** keep the straight left-to-right rail and rewrite Step 2 to the physics of a straight wire (a linear surface-charge gradient along the conductor sets up the uniform interior field; no "around bends" claim). Fix Step 4 by adding a real polarity flip (a negative `sourceVoltage`, with the ghost trace showing the reversed current). Only if that cannot be shown cleanly on the GPU, rename the step and drop "Reversing Polarity".
* **Architectural / Design Description:**
  * Hook points: `src/ui/experiments.ts` (`L01` / `L02` steps), `src/ui/sessionController.ts` (`applyLessonStep` temperature path), `index.html` and `src/ui/app.ts` (the slider's dynamic `min`), and a lint test in `tests/ui/`.
  * `SimulationSession.buildEngine` builds at the higher of the requested and the lesson temperature and then applies the requested value (from `HOTFIX-2`), so a rebuild below the floor does not throw. Once the guard exists and the step temperatures are raised, check whether that fallback can go.
  * **Measure after `PHYS-0C`**, which changes the Fermi pressure setup `L02` depends on. Re-measure every changed `L01` / `L02` target on `WebGPUEngine` (`npm run measure -- --preset <id> --step <n> --seeds 1-3`) and record the table in a ladder note.
  * **Tier 2 contracts (`tests/gpu/lessons-tier2.test.ts`, `tests/long/lesson-contracts.test.ts`):** `L01` is "deferred `6A-R`" there today. Its Metal and Insulator steps become binding contracts whose thresholds come from the physical relation, never from a measured value. Its Silicon steps, including the open semimetal `I_bar` target, stay deferred to `PHYS-3`: do not lock a behavioural assertion on them. Update the `L02` contract for the Step 4 polarity flip. A test that claims a HUD-visible value asserts against `ProbeManager.latestValues`.
  * Re-export the lessons (`npm run export:lessons`), update the `L01` / `L02` rows of `docs/KNOWN-INCONSISTENCIES.md` §2.4 and §2.5, and update the `6A` spec text in the ladder to match what ships (append a note; do not delete the history).
  * **Out of scope:** `L03`–`L05`, and physics constants.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 80 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase 6A-R) and implement **Phase 6A-R: Block A Storyboard Corrections**. Measure on `WebGPUEngine` only.

  1. Add the storyboard temperature lint test (every step of every preset passes `checkStability`); it must fail on today's `L01`.
  2. Fix the `L01` temperatures and rework the semimetal step as specified, then add the runtime guard (dynamic slider minimum, clamp in `applyLessonStep`, visible notice).
  3. Apply the `L02` decision (option B), including Step 4's polarity flip.
  4. Re-measure the changed targets, update the Tier 2 contracts as specified, re-export the lessons, update `docs/KNOWN-INCONSISTENCIES.md`, and append a note to Phase 6A describing what now ships.
  5. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`, then `npm run ladder done 6A-R`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `6A-R-1`:** Resolved. The owner chose option B for `L02` (November 2026); see the Deliverables.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: measurement is WebGPU only; the L02 decision (option B) is folded into the Deliverables; L01 Metal and Insulator steps become binding Tier 2 contracts while its Silicon steps stay deferred to PHYS-3; gate gains timeout 20m npm run test:long:rtx; status annotation corrected to BLOCKED (PHYS-0C). Folded 4 notes. Needs its own code-fit pass and Goldfish review before handoff.
  * **[Handoff Note]:** 2026-11-10: PHYS-0D now runs before this phase and removes L02's fermiPressure: 0 override (Fermi pressure on in DEFAULT_WORLD). Do the code-fit pass after PHYS-0D is DONE, and re-measure L02 on the new default.


---

## Phase `HOTFIX-2`: Snapshot Restore Safety — Unknown Preset Fallback, Step State Round-Trip & Share-Link Isolation

* **Phase ID:** `HOTFIX-2`
* **Status:** DONE
* **Depends On (Upstream):** `UI-1`
* **Depended On By (Downstream):** `UX-1`, `7A`, `TOOLS-1`
* **Functional Description:**
  * **Problem (Elephant review of `UI-1`, November 2026):** `UI-1` is `DONE` and CI is green, but a second review, measured through the real `resolveStartupSession` and `persistSession`, found three defects in the snapshot paths. Each fix below keeps the `UI-1` contract: only structural edits count, and pristine lessons are not saved.
  * **Defect 1 — startup crash on an unknown preset id.** `resolveStartupSession` (`src/ui/app.ts`) calls `new SimulationSession(lastPresetId)` without a guard, and `getExperimentById` (`src/ui/experiments.ts`) throws for an unknown id, so `initApp` rejects on every load until the origin's storage is cleared. `persistSession` always writes the current preset id, so a saved snapshot and `LAST_PRESET_KEY` normally hold the same id: the snapshot branch catches its own error, clears the snapshot, then reaches the same unguarded call. Measured with `gone-id`: `LAST_PRESET_KEY` alone throws, and snapshot plus `LAST_PRESET_KEY` throws. This regresses the pre-`UI-1` startup, which fell back to the default lesson. Renamed presets are a real case: `getExperimentById` still carries the `f1-thick-thin` alias.
    * **Required behaviour:** an unknown id under `LAST_PRESET_KEY` starts `f2-field-before-flow`, and that id replaces the stored one through the existing `saveLastPresetId` call. `resolveStartupSession` must not throw for any stored value.
  * **Defect 2 — restoring an edited lesson loses step state.** `UI-1` correctly skips the startup `applyLessonStep` for an edited snapshot, but `toSerializedState` does not save everything that step set. Measured for every shipped preset and step (a walk to the step, one edited cell, `persistSession`, `resolveStartupSession`, 24 steps in total):
    * `world.surroundingsTemperature`: `f1-materials-first-principles` step index 0 returns 0.25 instead of 0.15, and step index 2 returns 0.25 instead of 0.05, in the session and in `engine.world`. The simulation then runs at a temperature the step never set.
    * `activeDockTab`: `band` returns as `scope` on 8 steps.
    * `scopeMode`: `xy` returns as `yt` on 2 steps.
    * `activeSpotlightRect`: differs on 1 step, `f8-pn-diode` step index 1. It cannot be recalculated from the active step, because a step without `spotlightRect` keeps the previous step's value.
    * Source voltage, gate voltage, switch state and layers already round-trip. Do not change them.
    * **Required behaviour:** add four optional fields to `SerializedExperimentState` (`src/ui/share.ts`): `surroundingsTemperature?: number`, `activeDockTab?: 'scope' | 'band'`, `scopeMode?: 'yt' | 'xy'` and `spotlightRect?: { x0: number; y0: number; x1: number; y1: number } | null`. `toSerializedState` always writes them, and `v` stays `2`.
    * `fromSerializedState` applies them before `session.buildEngine()`. A saved field wins, including over `state.worldOverrides.surroundingsTemperature`. A field is absent when it is `undefined`, so a saved `spotlightRect: null` wins. If a field is absent and `state.stepIndex` is a number (a `v: 2` state written before this phase), use the value of the step at `appliedStepIndex` when that step defines it, reading `step.temperature` for `surroundingsTemperature`. Otherwise keep the session's value. That includes every `v: 1` state: it has no step index, `lessons/*.json` are `v: 1` and describe the preset rather than a step, and `tests/ui/lessons.test.ts` requires `session.world` to equal their `worldOverrides`. Do not change that test. This block replaces the existing `session.activeSpotlightRect = ...` assignment in `fromSerializedState`, which would otherwise discard the constructor's value. Set the session fields directly, and do not call `applyLessonStep`.
    * **Keeping the values current:** none of the voltage, gate and temperature slider listeners, `switchBtn`, `switchToggle`, `sourceToggle`, the canvas switch tap in `src/ui/workspaceEvents.ts`, or the dock and scope buttons calls `persistSession`, so a snapshot holds their values from the last structural save. Do not add a call to each. In `initApp`, call `persistSession(session)` from one `pagehide` listener on `window` and from a `visibilitychange` listener on `document` when `document.visibilityState === 'hidden'`. Every runtime control is then covered in one place. A pristine session still saves nothing, because `persistSession` clears storage for it. Runtime changes still do not count as edits, and none of the four fields enters `getCanvasDivergence`.
    * **Engine sync at startup:** `applyLessonStepFn` also calls `syncGpuProbes()`, `syncGpuParams()` and `refreshProbeValues()`, so skipping it leaves the GPU's `probeDefs` zeroed after `WebGPUEngine.create`: a restored session runs with no GPU probes until the next rebuild or step. A preset with no steps has the same gap today. At the end of `initApp`, when the startup `applyLessonStep` does not run, call those three functions in that order.
    * **Camera:** no change needed. `fitCameraToSafeRect()` in `initApp` already frames `session.steps[session.activeStepIndex]?.cameraRect`, and `UI-1` restores `activeStepIndex`.
    * `predictionChoice`, `predictionRevealed`, `visitedSteps` and `stepPage` were not restored before `UI-1` either, and no step sets them. Leave them.
  * **Defect 3 — a share link can erase saved edits.** Measured: with an edited snapshot of one lesson stored, opening a pristine `#e=` link of another keeps the snapshot, but the first later `persistSession` sees a pristine session and clears it. Pre-`UI-1` code overwrote the snapshot at startup, so this is an existing loss that `UI-1` narrowed, not a regression. The lesson-switch dialog exists to prevent this loss, and the share path skips it.
    * **Required behaviour:** a session opened from a `#e=` link never writes or clears storage. Add `snapshotDetached: boolean` to `SimulationSession`, `false` by default and unchanged by `reset` and `loadPreset`. `resolveStartupSession` sets it to `true` on both `#e=` branches, including the fallback session for an undecodable link. `persistSession` returns immediately when it is `true`, before `saveLastPresetId`, so `LAST_PRESET_KEY` is untouched as well.
    * `#btn-load-json` replaces `session`, so `resolveLoadedSession` (Defect 4) carries the flag over from the old session to the new one.
    * **Accepted trade-off:** edits made in a share tab are not saved automatically. The link stays in the URL, so a reload reopens the link and never restored those edits anyway. `#btn-save-json` and the share link still work there.
  * **Defect 4 — `#btn-load-json` skips the validator.** The handler passes `JSON.parse` output straight to `SimulationSession.fromSerializedState`, while `loadStorageState` and `decodeExperimentHash` both validate. The new fields would be assigned to the session unchecked from a hand-edited or outdated file. The handler is a closure inside `initApp`, so no test can reach it.
    * **Required behaviour:** add `resolveLoadedSession(raw: string, current: SimulationSession): SimulationSession | null` to `src/ui/app.ts`, beside `resolveStartupSession`. It returns `null` for text that is not JSON, for a state `validateSerializedExperimentState` rejects, and for a `presetId` that `getExperimentById` does not know. Check the preset id before building, because the `SimulationSession` constructor resets the global `MATERIALS` table before it looks the preset up, so a throw there would change the running session. Otherwise it builds the session with `fromSerializedState`, copies `snapshotDetached` from `current`, and returns it.
    * The handler calls it, shows the existing `Failed to load experiment JSON.` alert on `null` and leaves `session` unchanged, and otherwise assigns `session` and `browserApp!.session` and continues as it does today.
    * `lessons/*.json` must still load: `tests/ui/lessonExport.test.ts` already validates exported lessons.
  * **Defect 5 — rebuilding an engine below the stability floor throws.** `new Engine` runs `checkStability`, which throws `StabilityError` when `surroundingsTemperature` is below the preset's Debye floor (0.25 at `dx = 0.5` with metal). Steps and `#slider-temp` (`min="0.05"`) lower the temperature on a running engine, so `session.world` then holds a value `new Engine` refuses. Measured headlessly: after `f1-materials-first-principles` step index 2 (`T = 0.05`), and after setting `T = 0.05` on `f2-field-before-flow`, `session.buildEngine()` throws. In the app, `rebuildEngines` destroys the GPU engine before `session.buildEngine()`, so painting a cell at such a temperature should leave the app without an engine (read from the code, not run in a browser). The same throw blocks Defect 2: `fromSerializedState` and the `session.buildEngine()` call in `initApp` would both refuse a restored step at 0.15 or 0.05. Applying the temperature after the build in `fromSerializedState` is not enough, because `initApp` builds again.
    * **Required behaviour:** in `SimulationSession.buildEngine()`, let `requested = this.world.surroundingsTemperature` and `lessonT = this.preset.worldOverrides?.surroundingsTemperature ?? DEFAULT_WORLD.surroundingsTemperature`. Build with `new Engine(this.scene, { ...this.world, surroundingsTemperature: Math.max(requested, lessonT) })`. If that differs from `requested`, call `this.engine.setSurroundingsTemperature(requested)` before the gate-voltage code. `Engine` copies the world, so `session.world` is untouched.
    * A temperature at or above `lessonT` builds exactly as it does today. This changes no constant and does not touch `checkStability` or `new Engine`: the scene is still checked, at the lesson's own temperature, and a Courant or plasma violation still throws. It only stops a rebuild from refusing a temperature the running engine already accepted. `6A-R` owns raising the step temperatures and the runtime guard.
  * **Cleanup found by the same review:**
    * The `KeyR` handler and the `#btn-reset` handler in `initApp` are two identical copies, while `BrowserApp.resetSimulation`, the method `tests/ui/canvas-divergence.test.ts` covers, has no caller in `src/`. Route both handlers through `browserApp.resetSimulation(document)`, keeping the `popoverEl` hide and the `refreshProbeValues()` call, so the tested path is the live path.
    * Delete `SimulationSession.applyWorldSettings`, which has no callers in `src/` or `tests/`.
    * Export `sortKeysDeep` from `src/ui/share.ts` and delete its copy `sortKeysDeepLocal` from `src/ui/sessionController.ts`.
* **Architectural / Design Description:**
  * Hook points: `resolveStartupSession`, the end of `initApp`, and the reset, `KeyR` and `#btn-load-json` handlers (`src/ui/app.ts`); `persistSession`, `toSerializedState`, `fromSerializedState` and `SimulationSession` (`src/ui/sessionController.ts`); `SerializedExperimentState`, `validateSerializedExperimentState` and `sortKeysDeep` (`src/ui/share.ts`).
  * `validateSerializedExperimentState` rejects a state whose new fields have the wrong type: a non-finite `surroundingsTemperature`, an `activeDockTab` or `scopeMode` outside its union, or a `spotlightRect` that is neither `null` nor a rectangle. Reuse the local `isRect` that checks `step.spotlightRect`, moving it up if it is out of scope.
  * `exportLessonPresetToJson` does not go through `toSerializedState`, so `lessons/*.json` must stay byte-identical. Share hashes carry the new fields because `toShareHash` uses `toSerializedState`.
  * The fix stays in `src/ui/`. It changes no physics stage and no shader. `surroundingsTemperature` reaches both engines at startup: `buildEngine` (Defect 5) leaves it on `engine.world`, and `GpuState.create` (`src/webgpu/state.ts`) sets `surroundingsT` from `engine.world.surroundingsTemperature`. The round-trip test on `engine.world.surroundingsTemperature` covers it, and the `syncGpuParams()` call at startup repeats it.
  * Update the `@invariants` headers of `src/ui/share.ts`, `src/ui/sessionController.ts` and `src/ui/app.ts`, and the **Save Only Edits** section of `docs/UI-UX-SPEC.md`. No ADR describes snapshot persistence.
  * **Tests** (extend `tests/ui/canvas-divergence.test.ts` and `tests/ui/share.test.ts`, using a memory storage through the existing `storage` parameters):
    * Unknown id: `LAST_PRESET_KEY` alone, and snapshot plus `LAST_PRESET_KEY`. Both return `f2-field-before-flow` without throwing, and `LAST_PRESET_KEY` then holds that id.
    * **For every shipped preset and step:** walk to the step, edit one cell, `persistSession`, `resolveStartupSession`, and assert equal temperature, `activeDockTab`, `scopeMode`, `activeSpotlightRect` and step index, and `engine.world.surroundingsTemperature` equal to the session value. This is the guard against a partial round-trip.
    * Absent fields: a `v: 2` state with `stepIndex` but without the new fields takes the values of the step at `appliedStepIndex`. A `v: 1` state keeps the session's values, so `f1-materials-first-principles.json` loads at its `worldOverrides` temperature of 0.25, not the 0.15 of its step 0.
    * A saved `surroundingsTemperature` wins over `worldOverrides.surroundingsTemperature`.
    * Each new field with a wrong type is rejected by the validator, and every file in `lessons/` still passes it.
    * Share link: with a stored snapshot and `LAST_PRESET_KEY`, open a pristine link and an undecodable link, call `persistSession`, edit a cell, call `persistSession` again, then `loadPreset` and `persistSession`. Both stored values stay byte-identical. A session not opened from a link still saves and clears as before.
    * `buildEngine`: for every shipped preset and step, a step walk followed by three `buildEngine()` calls does not throw and leaves `engine.world.surroundingsTemperature` equal to `session.world.surroundingsTemperature`. At or above the lesson's temperature, the engine is built at the requested value. A session with `world.dt` raised past the Courant limit still throws `StabilityError`.
    * `resolveLoadedSession`: `null` for invalid JSON, for a rejected state and for an unknown `presetId`, with `MATERIALS` and `current` unchanged in each case; a valid state returns a session with `snapshotDetached` copied from `current`.
    * `lessons/*.json` stay byte-identical.
  * **Visual review gate:** on the clean `http://127.0.0.1:8124/` origin only, never `localhost:8124`:
    * In `f1-materials-first-principles`, go to step index 2 and paint one cell. Expect the painted cell, a working canvas and no uncaught error, which is the Defect 5 case. Then reload. Expect the `Edited` badge, step index 2 selected, `#slider-temp` showing 0.05, the band dock tab active, and the camera on that step's `cameraRect`, not the whole grid.
    * In that edited session, move `#slider-temp` and reload. Expect the moved value.
    * Still in that session, press Play and confirm a voltmeter or ammeter reading updates, which proves the GPU probes were synced at startup.
    * With that edited snapshot stored, set the URL to a pristine `#e=` link and reload, because a hash change alone does not rerun `initApp`. Record `electron-canvas:experiment-state:v2`, change step, reload, and confirm it is unchanged.
    * From that `#e=` tab, where the `pagehide` save does nothing, remove `electron-canvas:experiment-state:v2`, set `electron-canvas:last-preset` to `gone-id`, and open `http://127.0.0.1:8124/`. Expect `f2-field-before-flow` to load with no uncaught error in the console. Do this from the `#e=` tab: in a normal tab the `pagehide` save writes the preset id back before the reload.
  * **Out of scope:**
    * False `May be outdated` badges from `v: 1` snapshots saved after step 0. A `v: 1` state has no step index, so nothing can tell which baseline it used. It loses no data, and Reset clears it. Measured on 4 of 30 simulated snapshots.
    * The hardcoded electrode defaults in `applyLessonStep`.
    * `docs/architecture.md` and `docs/KNOWN-INCONSISTENCIES.md`, which the elephant updates in the drift audit.
    * Any change to `getCanvasDivergence` or the badge.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (Phase HOTFIX-2) and implement **Phase HOTFIX-2: Snapshot Restore Safety — Unknown Preset Fallback, Step State Round-Trip & Share-Link Isolation**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test, swap a metric, tune a constant to pass, or skip a test; if a target cannot be met, record the measured values with `npm run ladder note HOTFIX-2 "<text>"`, run `npm run ladder status-set HOTFIX-2 BLOCKED` and stop.
  1. Write the failing tests for Defects 1 to 5 first, and confirm that each fails on the current code.
  2. Fix Defect 1 in `resolveStartupSession`.
  3. Fix Defect 5 in `buildEngine`, then Defect 2: add the four state fields, their validation and their restore order, then the `pagehide` and `visibilitychange` listeners, then the engine sync at the end of `initApp`.
  4. Fix Defect 3: add `snapshotDetached`, set it on both `#e=` branches, and return early in `persistSession`.
  5. Fix Defect 4: add `resolveLoadedSession`, including the `snapshotDetached` copy, and call it from the `#btn-load-json` handler.
  6. Do the three cleanup items.
  7. Update the three file headers, adding `sortKeysDeep` to `@scope` in `src/ui/share.ts` and `resolveLoadedSession` to `@scope` in `src/ui/app.ts`, then `docs/UI-UX-SPEC.md`.
  8. Run `npm run typecheck && npm test && npm run headers:audit && npm run graph:docs && npm run build`, then `git diff --exit-code lessons/` after `npm run export:lessons`. The build must come before the next step: the browser loads `dist/app.js`.
  9. Follow the visual review gate in the spec, in order, and record the results and screenshot paths with `npm run ladder note HOTFIX-2 "<text>"`.
  ```
* **Missing Information / TODOs:**
  * **[Handoff Note]:** Scope set by the Elephant review of `UI-1` (2026-11-04) at the owner's request: `UI-1` stays `DONE`, and these fixes go through a Goldfish review as their own phase. `tests/` must not rely on `src/ui/app.ts` running `initApp`; call `resolveStartupSession` and `BrowserApp` methods directly.
  * **[Handoff Note]:** Code-fit pass 2026-11-04: verified symbols and DOM ids; measured Defects 1-3 through resolveStartupSession and persistSession (24 steps, 96 step jumps); enumerated LessonStep and SimulationSession fields and every runtime control. The pass added the camera restore, the pagehide and visibilitychange save, and Defect 4.
  * **[Handoff Note]:** Goldfish review 2026-11-04 resolved (spec above edited to match), all seven findings verified against the code. FIX: G1-1 absent means undefined, step.temperature named, spotlight assignment replaced; G3-1 engine sync at the end of initApp, widened from syncGpuProbes alone to match applyLessonStepFn, which also closes the same gap for presets without steps; G4-1 gate order and reloads; G4-2 resolveLoadedSession, plus a preset check the review did not raise, because the constructor resets MATERIALS before it looks the preset up; G4-3 confirm-in-the-gate wording replaced; G4-4 build before the visual gate, and scope updates. FIX, narrower than suggested: G2-1 the camera claim in the code-fit pass was wrong, because fitCameraToSafeRect already frames the active step; the camera work and getActiveStepCameraRect are removed rather than moved. No re-review: the one blocker changed the gate's order, not the design.
  * **[Handoff Note]:** BLOCKER (Defect 2 spec conflict): Setting session.world.surroundingsTemperature before session.buildEngine() in SimulationSession.fromSerializedState throws StabilityError ('Debye length condition violated: dx/lambda_D = 2.2361 > 1.0') in new Engine(this.scene, this.world) (src/sim/engine.ts:154-158) whenever surroundingsTemperature < 0.25 on a scene with Metal contacts (maxDensity = 1.0, dx = 0.5, epsilon0 = 1 -> lambda_D = sqrt(T), so dx/lambda_D <= 1.0 requires T >= 0.25). This occurs on f1-materials-first-principles step 0 (temperature: 0.15 -> dx/lambda_D = 1.2910 > 1.0) and step 2 (temperature: 0.05 -> dx/lambda_D = 2.2361 > 1.0), which currently succeed in applyLessonStep only because applyLessonStep calls engine.setSurroundingsTemperature(step.temperature) AFTER buildEngine(). In resolveStartupSession, the catch block around SimulationSession.fromSerializedState catches this StabilityError, calls clearStorageState(), and falls back to a fresh unedited session (destroying saved edits on f1-materials-first-principles steps 0 and 2 and breaking two existing tests in tests/ui/canvas-divergence.test.ts:533,549). Applying surroundingsTemperature via session.setSurroundingsTemperature / after session.buildEngine() (or session.engine.setSurroundingsTemperature(T) after buildEngine() while keeping buildEngine() at preset/worldOverrides temperature) avoids the constructor StabilityError while keeping both session.world.surroundingsTemperature and session.engine.world.surroundingsTemperature at the restored step/saved value.
  * **[Handoff Note]:** Blocker resolved 2026-11-05 (spec above edited to match), supersedes the proposals in the BLOCKER note. The worker's report is correct and stopping was right. Its first option, applying the temperature after buildEngine in fromSerializedState, is rejected: initApp calls session.buildEngine() again and would throw on every load of that snapshot. Its second option is adopted in a safer form as Defect 5, using the lesson's temperature instead of a hardcoded 0.25, and keeping fromSerializedState's order. Prototyped in memory on 30 preset and step combinations with three builds each: 0 throws, engine temperature correct, Courant violation still throws.
  * **[Handoff Note]:** Goldfish re-review 2026-11-05: PASS with 0 findings; Defect 5 measurements and the 30-combination prototype were reproduced independently. This was the one allowed re-review. Status returned to READY for a new worker session; the earlier worker's code was reverted, so start from the current tree.
  * **[Handoff Note]:** BLOCKER (Defect 2 absent-field fallback conflicts with tests/ui/lessons.test.ts:119,132): All 55 tests in tests/ui/share.test.ts and tests/ui/canvas-divergence.test.ts (including all 6 new Defect 1-5 tests) pass, and 68/69 test files in npm test pass, but tests/ui/lessons.test.ts fails on lessons/f1-materials-first-principles.json. Specifically: (1) lessons/f1-materials-first-principles.json is a v: 1 payload with stepIndex: undefined, surroundingsTemperature: undefined, worldOverrides: { surroundingsTemperature: 0.25 }, and steps[0].temperature: 0.15. (2) In SimulationSession.fromSerializedState, state.stepIndex === undefined on a preset with steps sets session.appliedStepIndex = 0 (src/ui/sessionController.ts:2405-2415). (3) Per Defect 2 spec ('If a field is absent (v: 1, or a v: 2 state written before this phase), use the value of the step at appliedStepIndex when that step defines it, reading step.temperature for surroundingsTemperature'), fromSerializedState sets session.world.surroundingsTemperature = steps[0].temperature = 0.15. (4) This breaks tests/ui/lessons.test.ts in two places on f1-materials-first-principles.json: line 119 asserts expect(session.world[key]).toBe(val) for every entry in state.worldOverrides (failing with expected 0.15 to be 0.25), and line 132 calls new Engine(refScene, session.world) directly (bypassing session.buildEngine()), which throws StabilityError ('Debye length condition violated: dx/lambda_D = 1.2910 > 1.0') when session.world.surroundingsTemperature === 0.15. Either tests/ui/lessons.test.ts:117-135 needs to be in scope to account for step-0 temperature override and build via session.buildEngine(), or fromSerializedState should only fall back to appliedStep.temperature when state.worldOverrides?.surroundingsTemperature is absent (or when state.stepIndex !== undefined).
  * **[Handoff Note]:** Second blocker resolved 2026-11-05 (spec above edited to match), supersedes the proposals in the second BLOCKER note. The worker's report is correct and tests/ui/lessons.test.ts stays unchanged. The step fallback now needs a numeric state.stepIndex, so a v: 1 lesson file keeps its worldOverrides temperature. Verified this time in a disposable copy with Defect 2's restore and Defect 5 applied: typecheck clean, and tests/ui, tests/e2e and tests/sim/engine.test.ts pass (29 files, 662 tests). The previous implementation was reverted, so start from the current tree. No re-review: the one allowed re-review is used, and this narrows a fallback.
  * **[Handoff Note]:** Visual review gate PASS on clean http://127.0.0.1:8124/ origin (0 console errors, 0 uncaught exceptions): (1) f1-materials-first-principles step 2 paint cell + reload -> badge Edited, step index 2 active, #slider-temp = 0.05, band dock tab active, camera zoom 233% on step cameraRect; (2) #slider-temp moved to 0.40 + reload -> restored 0.40 via pagehide persistSession; (3) Play in restored session -> V_bar (+0.00 V -> +2.53 V) and I_bar (+0.000 A -> -1.066 A) update live via startup syncGpuProbes/syncGpuParams/refreshProbeValues; (4) pristine #e= link opened + step change + reload -> electron-canvas:experiment-state:v2 byte-identical; (5) from #e= tab, removed experiment-state:v2 and set electron-canvas:last-preset=gone-id, opened http://127.0.0.1:8124/ -> fell back to f2-field-before-flow and overwrote last-preset. Screenshots: /home/mepherotus/.gemini/antigravity/brain/561ed79d-20c4-4c7a-a10f-091b9e668dcb/hotfix2-clean-1920x1080.png, hotfix2-clean-390x844.png, hotfix2-edited-1920x1080.png, hotfix2-edited-390x844.png.

---

## Phase `TOOLS-4`: Long-Running Intel Browser for Agent Browser Tools (browser:up / browser:down)

* **Phase ID:** `TOOLS-4`
* **Status:** READY
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `UX-0`
* **Functional Description:**
  * **Goal (owner decision, 2026-11-10):** the owner stops starting headless Chrome and `serve:lan` by hand. Antigravity's Chrome DevTools and Playwright MCP servers (`.agents/plugins/electron-canvas/mcp_config.json`, `--browserUrl`/`--cdp-endpoint http://127.0.0.1:9222`) and the `webgpu-debugger` agent attach to an already-running Chrome, so a long-lived one is still needed; it must run on the Intel iGPU for energy efficiency, never the RTX.
  * **Deliver:** `npm run browser:up` and `npm run browser:down` (new `scripts/browser-session.mjs`, with `.d.mts` and tests in `tests/scripts/`).
    * `browser:up`: starts headless Chrome on `127.0.0.1:9222` with adapter `intel` (no `--force_high_performance_gpu`; the existing fail-closed vendor check must report `intel`, otherwise tear down and exit 3), profile `C:\temp\ec-browser-intel` (distinct from `ec-session-intel`, since a Chrome profile is single-instance), plus `node scripts/serve.js --local-only` when nothing answers on `http://127.0.0.1:8124/`. Idempotent: if its own browser is already up (state file present and alive), report and exit 0; if 9222 is held by anything else, refuse (exit 2). Writes a state file (`.browser-session.json`, gitignored) with the spawned server PID, the port it bound and the profile.
    * `browser:down`: stops only what the state file names (CDP `Browser.close`, then the profile-filtered CIM sweep; SIGTERM, 5 s, SIGKILL for the server PID), removes the state file, and leaves any other server or Chrome alone.
    * `docs/AGENT-COMMANDS.md`, `AGENTS.md` §1 and the worker contract's "probe ports 8124 and 9222" rule point to `browser:up`/`browser:down`; `scripts/headless_chrome_debug.sh` stays as a manual fallback.
  * **Exit criteria:** one real `browser:up` → MCP-style CDP attach (`/json/version` answers, a tab on `http://127.0.0.1:<port>/` loads the app with no fallback overlay, adapter vendor `intel`) → `browser:down` cycle with the owner's own `serve:lan` stopped, recorded with `npm run ladder note TOOLS-4` (adapter, wall times, survivor count 0, nothing answering on 9222 or the server port).
* **Architectural / Design Description:**
  * Extend `withChromeSession` / `chromeArguments` in `scripts/gpu-session.mjs` with an optional `profile` override and an explicit `allowOperatorPort` option used only by `browser-session.mjs`; `parseSessionArgs` and the `gpu:session` CLI keep refusing 9222. `browser:up` runs as a detached holder process (the session lives until `browser:down` signals it), reusing the shared cleanup stack so a crash of the holder still tears Chrome and its server down.
  * Reuse the `startOnDemandServer` helper exported by `scripts/cdp-visual-check.mjs` and the pid-guarded `removeServerInfo` from `scripts/server-utils.js`.
  * **Also (from the `TOOLS-2` drift audit):** in `scripts/goldfish-guard.mjs`, the `tamper` rule must flag only writes to guard files, not `read_file` reads (a Goldfish reviewing a phase that edits the guard has to read it); add a test.
  * No `src/` edits; no mutation spec.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 50 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase TOOLS-4: Long-Running Intel Browser for Agent Browser Tools** according to this handoff file.

  0. `BypassSandbox: true` for `/mnt/c`, PowerShell, CDP and git writes. Never use the RTX; never clear storage on `localhost:8124`.
  1. Extend `scripts/gpu-session.mjs` (profile override, `allowOperatorPort`) with tests; the `gpu:session` CLI still refuses 9222.
  2. Write `scripts/browser-session.mjs` (`up`, `down`, `status`), its `.d.mts`, `package.json` scripts and tests (idempotent up, refuse a foreign 9222, down stops only recorded PIDs, crash cleanup).
  3. Update `docs/AGENT-COMMANDS.md`, `AGENTS.md` §1, the worker contract rule and `.gitignore`.
  4. Run `npm run typecheck && npm test && npm run headers:audit && npm run graph:docs && npm run ladder:validate`, then the real cycle in Exit criteria; record it with `npm run ladder note TOOLS-4`.
  5. Commit, `npm run ladder done TOOLS-4`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-4-1`:** The owner stops their own `serve:lan` (pid in `.server-info.json`) and 9222 Chrome before the real cycle.

---

## Phase `UX-0`: UI/UX Spec Design Review & Phone Layout Contract

* **Phase ID:** `UX-0`
* **Status:** BLOCKED
* **Depends On (Upstream):** `PARITY-1`, `TOOLS-4`
* **Depended On By (Downstream):** `UX-1`, `7A`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** `docs/UI-UX-SPEC.md` had its two design reviews on 2026-10-30, while it was still a plan. Since then `5A`–`5E`, `6A`, `UI-1` and `HOTFIX-2` have landed, and later audits only fixed specific drift. `UX-1` and `UX-3` are its biggest upcoming users.
  * **Deliverables:**
    1. A section-by-section check of behaviour, not only names, against the live app. Each statement ends up matching the code, or is listed as a defect for a phase to own.
    2. A phone layout contract for widths up to 768 px. The spec targets 1920×1080 and has none, yet `UX-3` must build one. `UX-3`'s proposal is the starting point.
    3. A decision on the top bar: the spec fixes `#top-bar` at 44 px, while `AGENTS.md` §5 requires 48 × 48 px touch targets. `UI-1` deferred this to `UX-3`.
    4. A check of §5.2: it lists `DRAG_CALLOUT`, `DRAG_PIN` and `RESIZE_CALLOUT`, which do not appear in `src/` or `ArbiterMode`. State how callouts really handle dragging, and correct the state machine or the code's owner.
    5. A split between the binding contract and history. §0, §1, §2 and §4 mostly hold audit findings and hook points for finished phases.
* **Architectural / Design Description:**
  * This phase changes `docs/UI-UX-SPEC.md` and its mockup, and no `src/` code. A defect goes to a ladder note on the phase that owns it.
  * Keep existing DOM ids and contracts that tests pin. Do this after `PARITY-1`, so it reviews the code `UX-1` and `UX-3` will build on.
  * Use `scripts/cdp-visual-check.mjs` from `TOOLS-1` for browser checks, and only the `127.0.0.1:8124` origin.
  * Bump the spec version, and update its reference in `AGENTS.md`.
  * **Out of scope:** implementing the phone layout, which `UX-3` owns.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 80 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-0) and implement **Phase UX-0: UI/UX Spec Design Review & Phone Layout Contract**.

  0. This phase changes no physics, so no `npm run measure` runs are needed.
  1. Check each spec section against the live app and record every defect.
  2. Write the phone layout contract and the top-bar decision, and record the decision with `npm run ladder note UX-0 "<text>"` for the owner to confirm.
  3. Resolve the §5.2 callout states.
  4. Separate the binding contract from the history.
  5. Run `npm run typecheck && npm test && npm run headers:audit && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-0-1`:** The owner confirms the phone layout and the 44 or 48 px top bar before `UX-3` starts.
  * **Checkpoint `UX-0-2`:** When this phase becomes `READY`, the elephant runs the code-fit pass and a Goldfish review, as for any phase.
  * **[Handoff Note]:** Scheduled 2026-11-05 at the owner's request. The small cleanup of dead names is separate and sits on `UX-2`.

---

## Phase `UX-1`: Guided-Lesson Chrome & Information Design (Visual Review)

* **Phase ID:** `UX-1`
* **Status:** BLOCKED (UX-0)
* **Depends On (Upstream):** `PARITY-1`, `UI-1`, `6A-R`, `HOTFIX-2`, `UX-0`
* **Depended On By (Downstream):** `UX-3`, `7A`
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02, on a clean `127.0.0.1` origin at 1920×855, WebGPU, lessons `L02`, `L04` and `L08`. Each item below is a proposal with the evidence behind it, ordered by impact on learning.
    1. **Authoring tools appear in guided lessons.** The left column shows Grid Size, Material Brushes (Pen / Box / Wire / Loop, Stamps, Dopant Density, Auto-Insulate), Fit View and **Clear Canvas** in `L02`, whose `uiProfile.visibleBrushes` is `[]`, and in `L04` / `L08`. A destructive Clear Canvas inside a lesson invites accidental loss.
       * **Proposal:** in guided lessons (a storyboard is present and Teacher Unlock is off), turn the left column into a lesson panel (mission, prediction, step list, guidance) and hide the authoring sections. Show Clear Canvas only in the sandbox or Teacher mode.
    2. **Step tabs are clipped at both ends, mid-word:** "hermal Motion vs. Net Current (", "urface Charges Steer the Interior", "caling Voltage & Reversing Pola".
       * **Proposal:** numbered pills ("1 Thermal motion") built from a new `LessonStep.shortLabel` of at most 24 characters, with the full label in the tooltip and callout. Truncate only at the end.
    3. **Callouts cover the circuit.** The `L04` Step 1 callout covers the right lead and `ContactPlus`; the `L08` Step 1 callout covers the top-left of the P region.
       * **Proposal:** the callout placement scorer treats every non-vacuum cell in view as an obstacle by default (extend `protectRects`). When no free slot exists, dock the callout in the lesson panel instead.
    4. **The mission and prediction card is not visible** on first load of `L02` / `L04` / `L08` (it did show for `f6`). Predict-observe-explain needs the prediction before Run.
       * **Proposal:** show the prediction card at Step 1 until it is answered or dismissed. Check whether it is hidden by step application.
    5. **PSU labels confuse.** The pads read "PSU #1: −4.0 V" / "PSU #2: +4.0 V" while the slider says 8 V. In `L08` the labels float at the bottom of the canvas while the pads themselves are off-screen.
       * **Proposal:** label each pad with its polarity and potential ("− terminal · −4 V"), anchor labels to the visible pad edge, and show "8 V across" once next to the slider.
    6. **Irrelevant readout:** the band dock shows "W_dep = 0.0 cells" in metal-only lessons (`L02`).
       * **Proposal:** show the depletion badge only when a semiconductor is in the profile.
    7. **Truncated right-panel labels:** visualization layer labels are cut off or overlapped by checkboxes ("Energy Flow (Poynting", "Surface Charge (+/-)").
       * **Proposal:** a single-column list with full labels, or short labels with tooltips.
    8. **Boot flash:** on a clean load, a generic shell (blank lesson selector, "Grid 64×36", sandbox brushes) shows for about 3 s before the lesson appears.
       * **Proposal:** a loading overlay ("Preparing GPU…") until the session and the GPU engine are ready.
    9. **Scope scaling (verify):** the `L04` scope showed a ±1 V axis at 0.5 V/div while `V_cap` rises to about 3.4 V.
       * **Proposal:** confirm autoscale behaviour; if the trace clips, autoscale per channel with a visible scale label.
* **Architectural / Design Description:**
  * Hook points: `index.html` (left column sections, step strip, right panel), `src/ui/app.ts` (`updateUI`, step strip rendering, boot sequence), `src/ui/storyboard*` (callout scorer and `protectRects`), `src/ui/overlay.ts` (PSU labels), `src/ui/bandProfile.ts` (`W_dep` badge), and the scope rendering in `src/ui/app.ts`. Add `shortLabel` to `LessonStep` in `src/ui/experiments.ts` and to `lessons/*.json` via `npm run export:lessons`.
  * This phase depends on `PARITY-1`, so HUD numbers are already trustworthy, and on `UI-1`, which owns the top-bar badge.
  * Update `docs/UI-UX-SPEC.md` (append a `v2.3` change list), the mockup and its `#selftest`, and the headers.
  * Visual review gate: open the app on a clean origin (`http://127.0.0.1:8124/`), clear that origin's `localStorage` / IndexedDB / Cache Storage, hard-reload, and confirm the default preset loads. Never clear storage on `localhost:8124`, which holds the owner's edited canvases. Capture before/after screenshots at 1920×1080 and at a 390×844 viewport (an iframe of that size works when the window cannot shrink), and list them with `npm run ladder note <ID> "<what changed, screenshot paths>"`.
  * **Out of scope:** physics, and lesson claims. Copy may only shorten labels.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-1: items 1–9) and implement **Phase UX-1: Guided-Lesson Chrome & Information Design**.

  1. Reproduce each item on a clean `127.0.0.1` origin first (follow the visual review gate), and record before-screenshots via `npm run ladder note UX-1 "<text>"`.
  2. Implement items 1–8 in order; item 9 is verify-then-fix. Give every change a DOM or unit test (guided-lesson chrome hidden; step pills not clipped; callout placement never overlapping non-vacuum cells; prediction visible at Step 1; PSU label text; `W_dep` badge only with semiconductors; loading overlay lifecycle).
  3. Add `LessonStep.shortLabel` to every shipped storyboard and re-export the lessons with `npm run export:lessons`.
  4. Update `docs/UI-UX-SPEC.md` (v2.3 change list), the mockup and its `#selftest`, and the headers.
  5. Record after-screenshots via `npm run ladder note UX-1 "<text>"`.
  6. Run `npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-1-1`:** Items 4 and 9 were seen once and need confirming before any fix.
  * **[Handoff Note]:** From UI-1: #top-bar now mounts #canvas-diff-badge next to #experiment-select with #canvas-diff-popover and <dialog id="canvas-diff-dialog"> outside #top-bar; persistSession(session) in src/ui/sessionController.ts replaces direct saveStorageState calls.
  * **[Handoff Note]:** HOTFIX-2 DONE: SerializedExperimentState (v: 2) now round-trips surroundingsTemperature, activeDockTab, scopeMode, and spotlightRect; initApp persists on pagehide/visibilitychange(hidden) and runs syncGpuProbes/syncGpuParams/refreshProbeValues when startup applyLessonStep is skipped; #e= sessions set session.snapshotDetached = true so persistSession never overwrites localStorage; resolveLoadedSession validates JSON uploads before mutating MATERIALS.
  * **[Handoff Note]:** Add to the visual review gate: at a 390 px viewport, for each #canvas-diff-badge state (Edited, Outdated copy, May be outdated), read getBoundingClientRect of every visible #top-bar control and assert no two overlap and none is clipped by #top-bar. In UI-1 a screenshot passed the gate while the badge was covered.

---

## Phase `TOOLS-1`: Reusable CDP Visual Check Helper

* **Phase ID:** `TOOLS-1`
* **Status:** DONE
* **Depends On (Upstream):** `HOTFIX-2`
* **Depended On By (Downstream):** `UX-2`, `7A`
* **Functional Description:**
  * **Problem (Antigravity adversarial review, November 2026):** every visual gate hand-writes a raw CDP script. The `HOTFIX-2` worker did, and its script read app state before `initApp` had finished. `electron-canvas_chrome-devtools` and `electron-canvas_playwright-webgpu` now work, but a multi-step gate through them takes many separate tool calls, and neither exposes CDP `Storage.clearDataForOrigin`.
  * **Deliverable:** `scripts/cdp-visual-check.mjs`, usable as a command and as an importable module (`runVisualCheck(options, transport)`), so `UX-2`, `UX-0`, `UX-1` and `UX-3` share one tested sequence.
  * **Command:** `node scripts/cdp-visual-check.mjs [--url http://127.0.0.1:8124/] [--cdp http://127.0.0.1:9222] [--out artifacts/visual] [--label <name>] [--timeout-ms 20000]`. Screenshots go to `<out>/<label>-<width>x<height>.png`. `artifacts/` is gitignored. Print each path and a one-line result.
  * The sequence, each step measured in the review: `PUT /json/new?about:blank`, `GET /json/activate/<id>`, `Storage.clearDataForOrigin` for `http://127.0.0.1:8124` while on `about:blank`, `Page.navigate`, wait for the app, set each viewport with `Emulation.setDeviceMetricsOverride` (1920×1080 and 390×844), `Page.captureScreenshot`, and `GET /json/close/<id>` in a `finally`.
  * **Waiting for the app:** `Page.navigate` and `Page.reload` return before `initApp` finishes. After each, poll until `#experiment-select` has options or `getComputedStyle(#webgpu-fallback).display` is not `none`, with a stated timeout that fails the run. The overlay is always in the DOM, so its presence proves nothing. If it is shown, fail the run: a screenshot of the overlay reviews nothing.
  * **Reporting:** collect `Runtime.exceptionThrown`, `console.error` calls and `Log.entryAdded` entries at level `error`, and exit non-zero if any occurred. Warnings are listed but do not fail the run: a clean load logs one `powerPreference` warning on Windows.
  * **Safety:** refuse any `--url` or `--cdp` whose hostname is not exactly `127.0.0.1`, before any request is sent, so the helper can never clear storage on `localhost:8124`, which holds the owner's edited canvases. Clear the origin of `--url`.
* **Architectural / Design Description:**
  * Use Node's built-in `fetch` and `WebSocket`. Add no dependency.
  * Inject the transport, so tests can drive the sequence with a fake CDP endpoint. `tests/scripts/cdp-visual-check.test.ts` covers the step order, the readiness poll and its timeout, the `127.0.0.1` refusal, tab cleanup after a failure, and a non-zero exit on a page error.
  * Run it with `BypassSandbox: true` in Antigravity (Worker Contract item 5).
  * Add `scripts/cdp-visual-check.d.mts` for everything the test imports. `tsconfig.json` has no `allowJs`, so without it `npm run typecheck` cannot type the import. `scripts/mutation-runner.d.mts` is the pattern.
  * Document the command in `AGENTS.md` §1, and leave a `ladder note` for the elephant to point Worker Contract item 5 at it. Give the script a `@module` header in the format of `scripts/mutation-runner.mjs` (`AGENTS.md` §3). `npm run headers:audit` reads `.ts` files only, so it will not check this header; the drift audit reads it.
  * **Out of scope:** changing the MCP servers, and any app code.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 50 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (Phase TOOLS-1) and implement **Phase TOOLS-1: Reusable CDP Visual Check Helper**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test or skip one; if a target cannot be met, record the measured values with `npm run ladder note TOOLS-1 "<text>"`, run `npm run ladder status-set TOOLS-1 BLOCKED` and stop, leaving your work in place; never revert it.
  1. Write `tests/scripts/cdp-visual-check.test.ts` first, against an injected fake transport.
  2. Implement `scripts/cdp-visual-check.mjs` with its header and `scripts/cdp-visual-check.d.mts`.
  3. Run it for real on the clean `http://127.0.0.1:8124/` origin, at both viewports, and record the output paths with `npm run ladder note TOOLS-1 "<text>"`.
  4. Update `AGENTS.md` §1, and record the Worker Contract change for the elephant with `npm run ladder note TOOLS-1 "<text>"`.
  5. Run `npm run typecheck && npm test && npm run headers:audit && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-1-1`:** Before the handoff, the elephant runs the code-fit pass on this phase and decides whether a Goldfish review is worth it for a tooling phase this small.
  * **[Handoff Note]:** Scheduled 2026-11-05 from the `HOTFIX-2` tooling friction and claim C5 of `.agent/tmp/antigravity-friction-review.md`. `UX-2` waits for this phase so its visual gate uses the helper.
  * **[Handoff Note]:** Code-fit pass 2026-11-05: #experiment-select and #webgpu-fallback exist, app.ts fills the select after the first WebGPUEngine.create, and no top-level await follows that in initApp. Node 24 has fetch and WebSocket, tests/scripts is in the npm test include, and artifacts/ is ignored. Run live on Chrome 157 against the clean 127.0.0.1:8124 origin: PUT /json/new, /json/activate, Storage.clearDataForOrigin on about:blank, Page.navigate and /json/close all worked; the app was ready in 639 ms with 12 options, overlay hidden, 0 exceptions and 1 Log warning (powerPreference). The spec above now states the command, the fallback failure, the error levels, the .d.mts file and the headers:audit limit. Goldfish skipped: elephant decision under TOOLS-1-1, because this is a small tooling phase with no app code and its sequence was run live here.
  * **[Handoff Note]:** Live CDP visual check executed via 'node scripts/cdp-visual-check.mjs --label tools-1' against clean http://127.0.0.1:8124/ origin on Headless Chrome (127.0.0.1:9222): output paths artifacts/visual/tools-1-1920x1080.png (227 KB) and artifacts/visual/tools-1-390x844.png (8.2 KB). Result: PASS url=http://127.0.0.1:8124/ preset=f2-field-before-flow options=12 screenshots=2 errors=0 warnings=1 ([Log.warning] powerPreference ignored on Windows). Updated AGENTS.md §1 to document 'node scripts/cdp-visual-check.mjs'; for the elephant: point Worker Contract item 5 in docs/IMPLEMENTATION-LADDER.md at 'node scripts/cdp-visual-check.mjs [--url http://127.0.0.1:8124/] [--cdp http://127.0.0.1:9222] [--out artifacts/visual] [--label <name>] [--timeout-ms 20000]' (or import 'runVisualCheck(options, transport)' from 'scripts/cdp-visual-check.mjs') with BypassSandbox: true.
  * **[Handoff Note]:** Elephant drift audit (2026-11-05): PASS. Spec, tests and header match the helper. Live on Chrome 157: 3 of 3 runs PASS at about 1 s, no tab left open, and localhost, an unreachable page and an unreachable CDP port each exit 1. Both git commands and the live run used BypassSandbox: true, and the transcript has no git push. The 390x844 screenshot shows an empty canvas in every run, including a direct load at that size: that is the 0 px canvas UX-3 owns, not a helper fault.

---

## Phase `UX-2`: Canvas Visual Hierarchy (Visual Review)

* **Phase ID:** `UX-2`
* **Status:** BLOCKED
* **Depends On (Upstream):** `6A`, `HOTFIX-1`, `TOOLS-1`, `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02 (clean origin, 1920×855, WebGPU). Each item is measured against the visual-encoding standard in the `didactical-physics-visualization` skill. Lesson names map to preset ids: `L02` is `f2-field-before-flow`, `L04` is `f4-capacitor`, `L05` is `f5-inductor`, `L08` is `f8-pn-diode`. Each **Proposal** below is the requirement unless Checkpoint `UX-2-1` changes it.
    1. **Dopant ions dominate the scene.** `L08` draws acceptor and donor ions as large saturated squares (about 70% of a cell) with ⊖/⊕ glyphs, which drowns out the electrons and hole rings the lesson is about. The standard asks for subtle fixed background dots (`#FD7C8F` acceptor, `#7CD4FD` donor).
       * **Proposal:** at most 35% of cell size and 40–60% opacity, with glyphs only at zoom ≥ 2.5×. Carriers must be the most salient layer.
    2. **The voltage map floods empty space.** In `L02` Step 2 and `L08` at 0 V, large vacuum areas are tinted red/blue.
       * **Proposal:** cap the potential map's opacity at 25% on vacuum cells (`matCode == 0` in `WGSL_RENDER_GRID`). Do not add a "Show in vacuum" option: it would need a new layer bit, a control and a saved field, and the capped map still shows the field in a capacitor gap.
    3. **Battery contacts are cropped.** The `L02` step index 2 camera (`10,14,60,34`) holds 45 of each pad's 99 cells; in `L08` step index 3 no pad cell is in the frame while the pad labels are visible.
       * **Proposal:** every step with a non-zero `sourceVoltage` frames at least 2 cell columns of each pad. Add a storyboard lint test in `tests/ui/` that checks this from `buildScene()` and each `cameraRect`.
       * **Allowed exceptions:** measured on 2026-11-04, 5 of the 20 steps with a non-zero `sourceVoltage` frame no cell of at least one pad, on purpose, because they zoom into a detail: `f1-materials-first-principles` step indices 1 and 2, `f1-wide-vs-narrow` 2, `f5-inductor` 1, `f8-pn-diode` 3. List exactly these five in the lint test as an allowlist with a one-line reason each. Hide a PSU badge when its pad is outside the frame, so a detail view never shows a label without its pad. `L02` step index 2 is not on the list and must be fixed.
    4. **Wasted canvas.** In full view the `L02` circuit fills about 20% of the canvas height.
       * **Proposal:** the 6 steps with `cameraRect` `0,0,70,40` fit the scene's material bounding box plus a 2-cell margin. Expect a modest gain, not a full-height circuit: `L02` spans 62 of 70 cells, so its width limits the zoom. Report the measured circuit height before and after.
    5. **Electron tails are noisy.** At 0 V, velocity tails render as long white streaks that dominate the picture.
       * **Proposal:** cyan-tinted tails (`#00E5FF`), length capped and faded relative to thermal speed, so thermal motion reads as jitter and drift reads as direction.
    6. **E-field arrows add noise.** A dense arrow lattice covers conductors and semiconductors even at 0 V.
       * **Proposal:** in `WGSL_RENDER_VECTORS`, cull arrows that sit at the `max(0.2, lenScale)` length floor and arrows on conductor sites, and scale arrow density with zoom. Keep the sub-linear adaptive gain from the skill.
* **Architectural / Design Description:**
  * Hook points: `src/webgpu/renderer.ts` and `WGSL_RENDER_GRID`, `WGSL_RENDER_VECTORS` and `WGSL_RENDER_PARTICLES` in `src/webgpu/wgsl/renderShaders.ts` (dopant radius and alpha, vacuum opacity, tail colour and `tailLen`, arrow culling); PSU badges in `src/ui/overlay.ts`; the camera rects in `src/ui/experiments.ts`; and a new storyboard lint test in `tests/ui/`.
  * Changing a `cameraRect` changes the lesson data: run `npm run export:lessons` and commit `lessons/*.json`. It also changes `computePresetHash`, so an edited snapshot of those lessons shows `Outdated copy`. That is the intended `UI-1` behaviour, not a bug.
  * Rendering only: never read back from the GPU during playback, and keep explicit WGSL struct offset comments.
  * Update `docs/UI-UX-SPEC.md` (visual hierarchy section, v2.3), its version reference in `AGENTS.md`, and the headers.
  * Visual review gate: open the app on a clean origin (`http://127.0.0.1:8124/`), clear that origin's `localStorage` / IndexedDB / Cache Storage, hard-reload, and confirm the default preset loads. Never clear storage on `localhost:8124`, which holds the owner's edited canvases. Capture before/after screenshots at 1920×1080 and at a 390×844 viewport (an iframe of that size works when the window cannot shrink), and list them with `npm run ladder note <ID> "<what changed, screenshot paths>"`. Compare `L02`, `L04`, `L05` and `L08` at the same camera before and after.
  * **Out of scope:** physics, and HUD numbers.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-2: items 1–6) and implement **Phase UX-2: Canvas Visual Hierarchy**.

  0. This phase changes no physics, so no `npm run measure` runs are needed.
  1. Take before-screenshots of L02, L04, L05 and L08 on a clean `127.0.0.1` origin (follow the visual review gate). Apply item 1 to `L08` only, record a side-by-side screenshot with `npm run ladder note UX-2 "<text>"`, run `npm run ladder status-set UX-2 BLOCKED` and stop for Checkpoint `UX-2-1`. Continue when the owner has answered.
  2. Implement items 1–6 in the renderer and WGSL render passes, plus the storyboard camera fixes and the pad-framing lint test. Rendering changes must not alter any simulation number (`npm test` unchanged).
  3. Validate shaders with `npm run test:gpu` (and the wgsl-tools MCP when available).
  4. Update `docs/UI-UX-SPEC.md` (v2.3 visual hierarchy) and the headers, and record before/after screenshot paths via `npm run ladder note UX-2 "<text>"`.
  5. Run `npm run export:lessons`, then `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-2-1`:** Confirm the dopant styling with the owner, using a side-by-side screenshot, before applying it across all lessons.
  * **[Handoff Note]:** From HOTFIX-1: main test suite restored to 68/68 green.
  * **[Handoff Note]:** Code-fit pass 2026-11-04: verified render hook points and that WGSL_RENDER_GRID and WGSL_RENDER_VECTORS can read site materials without a new binding; measured pad framing and material bounds from buildScene for all 24 steps. Screenshots from the 2026-11-02 review were not retaken, so each visual claim is unverified until prompt step 1.
  * **[Handoff Note]:** Elephant task before this phase's Goldfish review (2026-11-05): clean up docs/UI-UX-SPEC.md. Four ids exist only in the mockup: #group-source-toggle (§1.1), #btn-close-world-settings, #why-world-list and #btn-close-why-world (§1.2). Stale names: ensureMaterialEditorDom (wrong case), ScopeRenderer, springK, and src/sim/fields.ts, which is src/sim/field.ts. Re-check each against the code first. The §5.2 callout states go to UX-0, not here. This is also the time to rerun this phase's code-fit items, because TOOLS-1 changes its visual gate: use scripts/cdp-visual-check.mjs.
  * **[Handoff Note]:** TOOLS-1 delivered scripts/cdp-visual-check.mjs (and scripts/cdp-visual-check.d.mts). Run 'node scripts/cdp-visual-check.mjs --label <name>' with BypassSandbox: true (writes artifacts/visual/<name>-1920x1080.png and artifacts/visual/<name>-390x844.png after clearing http://127.0.0.1:8124 storage on about:blank and polling for #experiment-select options), or import 'runVisualCheck(options, transport)' from 'scripts/cdp-visual-check.mjs'.
  * **[Handoff Note]:** Elephant audit of TOOLS-1 (2026-11-05): before this phase's visual gate, add a --settle-ms option to scripts/cdp-visual-check.mjs, waiting after readiness and after each viewport change and collecting errors throughout, with a test. Today a run ends about 1 s after start on a paused app, so a later error is missed. Press Run before judging the canvas, and do not use the reload option until it waits for the old document to go. The 390x844 canvas stays empty until UX-3, so review canvas changes at 1920x1080 and do not count the phone shot as evidence.
  * **[Handoff Note]:** GPU-ONLY-7 review 2026-11-10: no CPU or parity instruction here, so the spec is unchanged. Two stale items for the code-fit rerun: the 2026-11-04 code-fit note predates the solver deletion, and the UI-UX-SPEC cleanup note names src/sim/field.ts, which GPU-ONLY-6 deleted (its arrays are in src/sim/setupGrid.ts).

---

## Phase `UX-3`: Mobile Layout & Touch Targets (Visual Review)

* **Phase ID:** `UX-3`
* **Status:** BLOCKED
* **Depends On (Upstream):** `UX-1`, `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02 (390×780 viewport via iframe, and 1920×855 desktop). These are hard violations of `AGENTS.md` §5.
    1. **The simulation canvas is 0 px wide on phones.** At 390 px the main region starts at `x = 248` with width 0 (`canvas` 0×516); a hidden column still reserves 248 px. The app is unusable on a phone.
    2. **Top-bar overlap:** at 390 px, "Why this world?" is drawn over "Reset".
    3. **Touch targets:** 61 of 68 visible controls at desktop and 9 of 13 at 390 px are smaller than 48 × 48 px (buttons are 28 px tall).
    4. **Missing touch-gesture tests:** pinch-zoom and single-touch probe dragging have no automated mobile coverage.
  * **Proposal:**
    * On widths ≤ 768 px, the canvas takes the full width and the existing bottom tab bar (Brushes / Params / Layers / Probes / Guide) hosts the side panels as sheets.
    * The top bar condenses to Run / Step / Reset plus an overflow menu.
    * Every interactive element gets a hit area of at least 48 × 48 px (desktop may keep a compact look by extending hit areas with padding or a pseudo-element).
* **Architectural / Design Description:**
  * Hook points: the `index.html` layout and media queries, the shell CSS, the canvas resize logic in `src/ui/app.ts` (`resizeCanvas`; keep the `devicePixelRatio <= 2.0` clamp), and `src/ui/workspaceEvents.ts` (touch arbitration).
  * Add a layout test asserting the canvas is at least 90% of the viewport width at 390 px, and a DOM audit test that counts controls under 48 px (target: zero at ≤ 768 px).
  * Add a Playwright mobile-emulation test (when the `playwright-webgpu` MCP / CDP is available) for pinch-zoom and single-touch probe dragging.
  * Update `docs/UI-UX-SPEC.md` (mobile section, v2.3) and the headers.
  * Visual review gate: open the app on a clean origin (`http://127.0.0.1:8124/`), clear that origin's `localStorage` / IndexedDB / Cache Storage, hard-reload, and confirm the default preset loads. Never clear storage on `localhost:8124`, which holds the owner's edited canvases. Capture before/after screenshots at 1920×1080 and at a 390×844 viewport (an iframe of that size works when the window cannot shrink), and list them with `npm run ladder note <ID> "<what changed, screenshot paths>"`.
  * **Out of scope:** new features.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-3: items 1–4) and implement **Phase UX-3: Mobile Layout & Touch Targets**.

  1. Reproduce the 0 px canvas at 390 px on a clean `127.0.0.1` origin (follow the visual review gate) and find the element that reserves the 248 px.
  2. Implement the ≤ 768 px layout (full-width canvas, bottom-tab sheets, condensed top bar) and 48 × 48 px hit areas everywhere.
  3. Add the layout test (canvas ≥ 90% of viewport width at 390 px), the touch-target audit test (zero under 48 px at ≤ 768 px), and the Playwright mobile gestures test when CDP is available.
  4. Update `docs/UI-UX-SPEC.md` (mobile, v2.3) and the headers, and record before/after screenshot paths via `npm run ladder note UX-3 "<text>"`.
  5. Run `npm run typecheck && npm test && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-3-1`:** Check on a real phone over LAN (`npm run serve:lan`, using the HTTPS URL so WebGPU's secure-context requirement is met) after the emulated tests pass.
  * **[Handoff Note]:** From UI-1 Goldfish G2-7: `#top-bar` is 44 px tall with `overflow: hidden` and buttons are 28 px high. `#canvas-diff-badge` fills the bar height for now; bring it to 48 px with the rest of the top bar.
  * **[Handoff Note]:** Add to the visual review gate: at a 390 px viewport, for each #canvas-diff-badge state (Edited, Outdated copy, May be outdated), read getBoundingClientRect of every visible #top-bar control and assert no two overlap and none is clipped by #top-bar. In UI-1 a screenshot passed the gate while the badge was covered.

---

## Phase `CI-1`: Continuous Integration on Push to main

* **Phase ID:** `CI-1`
* **Status:** DONE
* **Depends On (Upstream):** `HOTFIX-1`
* **Depended On By (Downstream):** `7A`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** the repository has no CI (`.github/workflows/` does not exist), and the owner pushes straight to `main`. A red `main` (as after `6A`) goes unnoticed until the next agent's gate fails.
  * **Deliverable:** a GitHub Actions workflow, `.github/workflows/ci.yml`, that runs on every push to `main` and on pull requests. It uses Node `24.x`, matching the local `v24.21.0`, with `npm ci` and npm cache. It runs:
    * `npm run typecheck`
    * `npm test`
    * `npm run ladder:validate`
    * `npm run graph:docs -- --check`, which fails when the generated indexes are stale
    * `npm run export:lessons` followed by `git diff --exit-code lessons/`, which fails when the lesson corpus drifts from the code
    * `npm run build`
  * **Not in CI:** the GPU suite (`bash scripts/test-gpu.sh`) and the long suite (`npm run test:long`, created by `PARITY-1`), because hosted runners have no WebGPU adapter and the long suite takes hours on CPU. Document this in the workflow file and in `AGENTS.md` §1; they stay mandatory in each phase's local gate.
* **Architectural / Design Description:**
  * One job, Ubuntu latest, around 10 minutes. Fail fast in the order above.
  * Add a CI status badge to `README.md` (`7A` rewrites the README later and must keep it).
  * Make sure `npm test` does not depend on local-only state (`.codegraph/`, `graphify-out/` caches, `~/.local/bin` tools). Any test that does must be fixed or moved to the long/GPU suites, with a ladder note.
  * **Out of scope:** deployment, releases, GPU runners.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 40 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (the Worker Contract and Phase CI-1) and implement **Phase CI-1: Continuous Integration on Push to main**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test, swap a metric, tune a constant to pass, or skip a test; if a target cannot be met, record the measured values with `npm run ladder note CI-1 "<text>"`, run `npm run ladder status-set CI-1 BLOCKED` and stop.
  1. Add `.github/workflows/ci.yml` with the steps listed in the spec, in that order, on push to `main` and on pull requests (Node 24.x, `npm ci`, npm cache).
  2. Verify locally that every step passes from a clean clone (`git clone` into a temp dir, then `npm ci` and each step). Fix or relocate any test that depends on local-only state, recording each with `npm run ladder note CI-1 "<text>"`.
  3. Document in the workflow and in `AGENTS.md` §1 that the GPU and long suites are local-only, and add the CI badge to `README.md`.
  4. Push to `main`, confirm the first run is green (`gh run list --limit 1`), then run `npm run ladder done CI-1`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `CI-1-1`:** If the repository is private, confirm GitHub Actions minutes are available on the owner's plan before relying on CI.
  * **[Handoff Note]:** From HOTFIX-1: npm run typecheck && npm test && npm run build is 100% green (68/68 test files).
  * **[Handoff Note]:** Added .github/workflows/ci.yml (Node 24.x, npm ci, typecheck, test, ladder:validate, graph:docs --check, export:lessons + git diff --exit-code lessons/, build), documented local-only GPU/long suites in workflow and AGENTS.md §1, added CI badge to README.md; verified all steps pass in a clean clone (68/68 test files, 988 passed, 0 local-state dependencies found).
  * **[Handoff Note]:** First GitHub Actions CI run on main (commit d7d4bbc, run 4188885...) succeeded in 3m34s.

---

## Phase `DOCS-1`: Agent-Facing Docs Reconciliation — Skills, AGENTS.md, Known Inconsistencies & Elephant Workflow

* **Phase ID:** `DOCS-1`
* **Status:** DONE
* **Depends On (Upstream):** `6A`, `HOTFIX-1`
* **Depended On By (Downstream):** `7A`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** the documents agents load before working contain claims the code no longer supports, so workers start with wrong expectations:
    * `.agents/plugins/electron-canvas/skills/didactical-physics-visualization/SKILL.md` promises an `f5-inductor` Faraday spike "> 1.5 × V_source" (measured: 0.21–0.24 × V_source, with no flux collapse; see `PHYS-0`) and says "All 11 curriculum presets" (12 ship today).
    * `AGENTS.md` cites ADR-0011 for the 256-invocation / 16 KB / 8-storage-buffer ceilings (now ADR-0020) and states the fixed-point scale as `2^16` in general (charge and current deposition use `2^17`, per ADR-0007). Both are already listed in `docs/KNOWN-INCONSISTENCIES.md` but were never fixed.
    * `docs/llms.txt` does not list `docs/generated/*` (WGSL, lesson, DOM and module-contract indexes) or the Worker Contract.
    * `docs/KNOWN-INCONSISTENCIES.md` does not list the issues found in the November 2026 review: PSU test sign, flyback far below spec, dielectric leakage, CPU/GPU test-vs-app parity, stale localStorage snapshots, temperatures below the stability floor, and the `relaxCoupling` dead parameter.
    * `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` names only the Gemini App as a validated elephant, and does not describe the Worker Contract, `npm run measure`, or the live-repo elephant mode (Claude Code reading the repository directly instead of an elephant pack).
* **Architectural / Design Description:**
  * Correct each statement to what the code and measurements support, citing the ladder phase that owns the eventual fix (e.g., "until `PHYS-0` lands, the flyback peak is about 0.2 × V_source; see Phase `PHYS-0`").
  * Derive counts (lessons, presets) from `lessons/index.json` or `docs/generated/LESSON-INDEX.md` instead of hard-coding them.
  * For `docs/KNOWN-INCONSISTENCIES.md`, add one row per new issue with an "Owning phase" column.
  * For `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`, append a section on Claude Code as a validated elephant, the live-repo review mode, the Worker Contract and the measure CLI. Keep the existing Gemini guidance.
  * Never delete history in ADRs; add amendments only. These are docs-only changes, so the pre-commit hook refreshes the structural graph; the Worker Contract decides whether `/graphify --update` is needed.
  * **Out of scope:** code changes.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Low` | **Budget:** `< 40 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (the Worker Contract and Phase DOCS-1) and implement **Phase DOCS-1: Agent-Facing Docs Reconciliation**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test, swap a metric, tune a constant to pass, or skip a test; if a target cannot be met, record the measured values with `npm run ladder note DOCS-1 "<text>"`, run `npm run ladder status-set DOCS-1 BLOCKED` and stop.
  1. Make the three edits F-3, F-4 and F-5 in the `Elephant review (2026-11-04)` note. Do not redo the items in the Functional Description: the 2026-11-02 docs audit landed them.
  2. Run `npm run typecheck && npm test && npm run ladder:validate`, then run `npm run ladder done DOCS-1`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `DOCS-1-1`:** Re-run this reconciliation after `PHYS-0`, `PHYS-0B` and `PHYS-3` land; their measured values replace the interim numbers written here.
  * **[Handoff Note]:** Elephant docs audit (2026-11-02) landed every DOCS-1 deliverable: skill flyback/preset claims, AGENTS.md ADR-0020 + 2^17/2^16 scales + jAlpha exception, llms.txt generated indexes + Worker Contract, KNOWN-INCONSISTENCIES §2.3 rule-vs-code contradictions and §2.4 owning-phase table, Claude Code elephant + Worker Contract in the workflow doc, plus README/architecture/ADR amendments. Not marked DONE: npm test still has the pre-existing HOTFIX-1 psu.test.ts failure. Mark DONE once HOTFIX-1 is green; checkpoint DOCS-1-1 still applies after PHYS-0/0B/3.
  * **[Handoff Note]:** Elephant review (2026-11-04) of workflow snapshot findings, each checked against the live files. Three edits remain, plus marking DONE once `HOTFIX-1` is green. (1) F-3: `scripts/elephant-pack.ts` accepts every flag either doc lists, but each list is partial. `AGENTS.md` §1 and §12 omit `--diff-only`, `--smart`, `--only`, `--exclude`, `--no-spec`, `--include-tests`, `--include-scripts` and `--clip-delta`; `.agent/workflows/ladder.md` and its mirror `.agents/plugins/electron-canvas/skills/ladder/SKILL.md` omit `--since`, `--files`, `--include-spec` and `--clip-delta`. Give all four places the same full list, taken from `parseCliArgs`, because the `--help` usage line omits `--include-spec`. (2) F-4: `.agents/plugins/electron-canvas/skills/external-elephant-ladder/SKILL.md`, which `.claude/skills/` symlinks to, lacks the `## 0. Navigation & Graph Duties` section and the `mutation:hardened` paragraph present in `.agent/skills/external-elephant-ladder/SKILL.md`. Port both so `diff` between the two files is empty. Leave `.agents/plugins/electron-canvas/rules/AGENTS.md` alone: it is a correct pointer to the root file. (3) F-5: add one line to `AGENTS.md` §9 stating that `electron-canvas_*` are the Antigravity plugin names (`.agents/plugins/electron-canvas/mcp_config.json`), that Claude Code sees only `wgsl-tools`, as `mcp__wgsl-tools__*` (`.mcp.json`), and that `chrome-devtools` and `playwright-webgpu` are not configured for Claude Code. These three edits touch only files excluded from Graphify, so they add no semantic-refresh trigger. Not for this phase: F-6 (`.claude/settings.json`, an owner permission decision) and F-7/F-8 (`scripts/ladder.ts`, code, out of scope here).
  * **[Handoff Note]:** From HOTFIX-1: sessionController.ts header invariants updated and headers:audit passes with 0 errors.


---

## Phase `HOTFIX-3`: GPU State Preservation Across Lesson Cell Patches

* **Phase ID:** `HOTFIX-3`
* **Status:** DONE
* **Depends On (Upstream):** `PARITY-1`, `GPU-ONLY-7`
* **Depended On By (Downstream):** `7A`, `REL-0`
* **Functional Description:**
  * **Closed by `GPU-ONLY-7` (2026-11-10): delivered in `GPU-ONLY-4A`.** A lesson step with `cellPatches` keeps the live particle state. `SimulationSession.prepareLessonStep` (`src/ui/sessionController.ts`) pulls the live GPU state into `session.state` with `gpuEngine.syncTo` before `morphSceneCells`, and stepping is skipped while `pendingLessonPreparation` is active.
  * No work remains, so this phase never gets a worker.
* **Architectural / Design Description:**
  * **Acceptance evidence:** `tests/gpu/sessionController.test.ts`, "f1-materials-first-principles applyLessonStep preserves live outside electron and nucleus (x, y, vx, vy) multisets across cellPatches", which passed on 2026-11-10 at `d7a0a36`; the `prepareLessonStep` line in the `@invariants` of `src/ui/sessionController.ts`; the resolved row in `docs/KNOWN-INCONSISTENCIES.md` §1.
  * **What it did not close:** `f1-materials-first-principles` step 3 (`stepIndex: 2`) `I_bar` stayed an open target after the fix. It is a physics target in the untrusted Silicon regime, deferred with the Silicon steps of `L01` to `PHYS-3`; `6A-R` owns the `L01` storyboard.
* **Prompt Metadata:**
  * **Model:** `None (closed without a worker)` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `0 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  No worker prompt. `GPU-ONLY-7` closed this phase on 2026-11-10: the work shipped in `GPU-ONLY-4A`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `HOTFIX-3-1`:** Resolved; see the acceptance evidence.
  * **[Handoff Note]:** GPU-ONLY-7 2026-11-10: closed without a worker. GPU-ONLY-4A delivered the fix (prepareLessonStep pulls live GPU state before morphSceneCells). Verified today at d7a0a36: bash scripts/test-gpu.sh tests/gpu/sessionController.test.ts -t "preserves live outside" passed 1 of 1 on llvmpipe. The one row that stayed open, f1-materials-first-principles stepIndex 2 I_bar, is a Silicon-regime target deferred to PHYS-3.

---

## Phase `PERF-1`: Test Suite Speed

* **Phase ID:** `PERF-1`
* **Status:** BLOCKED (7A)
* **Depends On (Upstream):** `PARITY-1`, `GPU-ONLY-7`, `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Scope (rescoped by `GPU-ONLY-7`, 2026-11-10; post-release, v2.1):** only the former Stage A remains. `TOOLS-2` delivered the on-demand Chrome lifecycle (former Stage B) and the adapter comparison and measure split (former Stage C).
  * **Problem:** a few test files dominate the local suites.
  * **The measurements are stale.** The 2026-11-05 numbers (at `c5db850`) predate the solver deletion. `npm test` was 108 s over 70 files; it was 59 s over 54 files and 923 tests at the `TOOLS-2` drift audit. `npm run test:gpu` was 219 s over 21 files, of which `tests/gpu/sessionController.test.ts` took 170 s; it has not been re-measured. Measure both before changing anything.
  * **Deliverable:** a faster `npm run test:gpu` and `npm test`, with no assertion weakened or lost.
* **Architectural / Design Description:**
  * **Move slow tests, weaken none:**
    * In `tests/gpu/sessionController.test.ts`, reduce frame counts in tests that check controller plumbing, and move the runs of 1,500 steps or more that check physics behind the long gate. Every moved assertion stays, unchanged, and a short smoke version stays in `npm run test:gpu` (Worker Contract rule 7). A moved run goes through `collectLessonContracts` (`tests/long/helpers/lessonContractsCollect.ts`) so that it runs on the RTX; a plain new file under `tests/long/` would run only on `llvmpipe`.
    * In `tests/scripts/mutation-runner.test.ts` and `tests/scripts/graph-pipeline.test.ts`, keep one real end-to-end run and use a stub for the rest. Their regression coverage in `docs/AGENT-COMMANDS.md` (Mutation Gate) must stay.
    * If a file named here is no longer among the slowest when re-measured, leave it and take the slowest three instead.
  * **Gate time:** `npm run test:long:rtx` stays under 20 minutes after the moves (285 s at the `TOOLS-2` exit run).
  * **Out of scope, each with a reason:**
    * Keeping one GPU device across test files: Vitest resets modules between files in `singleFork`, so the pinned `GPU` in `tests/gpu/helpers/device.ts` would be lost while the device lives, which ADR-0012 forbids.
    * Batching `readSnapshot()`: it is not on the frame path, and it changes `src/webgpu/` for a small gain.
    * Installing `dzn`: it is not in the installed package, and Dawn on it is unverified.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file and implement **Phase PERF-1: Test Suite Speed**.

  1. Measure `npm test` and `npm run test:gpu` per file and record the table with `npm run ladder note PERF-1 "<text>"`.
  2. Before moving anything, list every assertion in the tests you will change. Afterwards, show that each one still runs in `npm test`, `npm run test:gpu` or `npm run test:long:rtx`.
  3. Record the new wall times with `npm run ladder note PERF-1 "<text>"`.
  4. Update the `@invariants` headers of every touched file, then run `npm run headers:audit` and `npm run graph:docs`.
  5. Run `npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `PERF-1-1`:** Run the code-fit pass when this phase becomes `READY` (after `7A`) and re-measure the timings then, because every phase before it changes the suites.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: reduced to the former Stage A and retitled Test Suite Speed; Stages B and C shipped in TOOLS-2. Dropped the tests/feasibility and tests/sim/inductor-spike items (files deleted in GPU-ONLY-6), the hardware comparison table and the out-of-scope bullet on running test:long in Chrome. Timings are stale and are re-measured first. Folded 2 notes. Needs its own code-fit pass and Goldfish review before handoff.

---

## Phase `CI-2`: GitHub Pages Deployment Workflow & Preview Channel

* **Phase ID:** `CI-2`
* **Status:** READY
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `REL-0`
* **Functional Description:**
  * **Goal:** a hosted, working copy of the app on GitHub Pages: release tags deploy the stable app to the site root; every push to `main` deploys a development build to `/preview/`. Nothing is published by this phase: Pages is not enabled until `REL-0` (the repository is private, and the free plan refuses Pages for it: `gh api -X POST repos/Mepherotus/electron-canvas/pages` returned HTTP 422 on 2026-11-10).
  * **Deliver:** `.github/workflows/pages.yml`; a `_site/` assembly script; a preview banner ("Development build — may be unstable") shown only on `/preview/`; a local pre-deploy smoke test; a README "Try it in your browser" section with WebGPU browser support (shown once `REL-0` enables Pages).
  * **Exit criteria:** the workflow passes on `workflow_dispatch` with the deploy job skipped cleanly while Pages is disabled; the smoke test passes against `_site/` served on `127.0.0.1`; CI stays green.
* **Architectural / Design Description:**
  * The app is fully static: `index.html` loads only `./dist/app.js` and makes no runtime `fetch`; persistence is `localStorage`/IndexedDB with `electron-canvas:`-prefixed keys (`src/ui/share.ts`), so sharing the `mepherotus.github.io` origin with other projects is safe. Keep relative `./` asset paths (AGENTS.md §3) so the same bundle works at `/` and `/preview/`.
  * **Workflow:** jobs `build` (`npm ci && npm run build`, assemble `_site/` = `index.html` + `dist/app.js`, plus any other file `index.html` references), `smoke`, `deploy` (`actions/upload-pages-artifact` + `actions/deploy-pages`, `needs: [build, smoke]`, and only after the `ci` and `gpu-smoke` jobs of `.github/workflows/ci.yml` pass for the same commit). Triggers: `push` tags `v*` (root), `push` to `main` (`/preview/`), `workflow_dispatch`. Because one Pages artifact serves the whole site, each deploy assembles both trees: the latest `v*` tag build at `/` and `main` at `/preview/`. Skip `deploy` with a notice (not a failure) when the Pages API reports the site is not enabled.
  * **Banner:** a build-time flag (an esbuild `define`, e.g. `__EC_PREVIEW__`) shows the banner only in the `/preview/` build; the release build carries none. No runtime URL sniffing.
  * **Smoke test:** serve `_site/` on `127.0.0.1` (a throwaway esbuild/static server, never `scripts/serve.js`, never `localhost:8124`) and run `scripts/cdp-visual-check.mjs` against `/` and `/preview/` with its on-demand Chrome from `TOOLS-2`: lessons load, `#webgpu-fallback` stays hidden, zero console errors. Runs locally; CI runs only the build and a static link check (CI has no WebGPU browser).
  * **Source link:** every deployed build exposes its commit SHA (in the AGPL §13 notice `REL-0` verifies), so each hosted version names its exact Corresponding Source.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase CI-2: GitHub Pages Deployment Workflow & Preview Channel** according to this handoff file.

  0. Do not enable Pages, change repository visibility, or push tags. Those belong to `REL-0` and `7A`.
  1. Add the `_site/` assembly script and the `__EC_PREVIEW__` banner flag; `npm run build` output stays unchanged for the release build.
  2. Add `.github/workflows/pages.yml` per Architectural, with the deploy job skipping cleanly while Pages is disabled.
  3. Add the local smoke test using `scripts/cdp-visual-check.mjs` on-demand Chrome against `_site/` on `127.0.0.1`, for `/` and `/preview/`.
  4. Add the README "Try it in your browser" section (links marked as available from v2.0).
  5. Run `npm run typecheck && npm test && npm run build && npm run ladder:validate`, the smoke test, and one `workflow_dispatch` run (record its URL with `npm run ladder note CI-2`). Commit, then `npm run ladder done CI-2`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `CI-2-1`:** Code-fit after `TOOLS-2`: confirm the `cdp-visual-check` on-demand Chrome API and every file `index.html` references.

---

## Phase `DOCS-2`: Public Roadmap Generated from the Ladder

* **Phase ID:** `DOCS-2`
* **Status:** READY
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `REL-0`, `TOOLS-3`
* **Functional Description:**
  * **Goal:** GitHub visitors see what ships in each release and when, generated from `docs/IMPLEMENTATION-LADDER.md`, never hand-edited.
  * **Deliver:** a `* **Release:**` field on every phase (`v2.0`, `v2.1`, `v3.0` or `internal`), enforced by `npm run ladder validate`; `npm run roadmap`, which writes a Mermaid roadmap between `<!-- roadmap:start -->` and `<!-- roadmap:end -->` in `README.md` and a full `docs/ROADMAP.md`; a CI check (`npm run roadmap -- --check`, like `graph:docs -- --check`).
  * **Content:** user-facing items only (a lesson, a physics fix as students experience it), grouped by milestone, each with status and, when DONE, the commit that closed it; per-milestone progress ("v2.0: n of m done"); one target month per milestone, labelled "estimate", no per-item dates. `internal` phases count toward progress but are not shown as features.
* **Architectural / Design Description:**
  * **Release assignment (owner decision, 2026-11-10):** `v2.0` = phases upstream of `7A` that change what users get (Block A fixes `PHYS-0C`, `6A-R`, `PHYS-0`, `PHYS-0B`; `6B`; `6D` RC filters; `HOTFIX-3` if still open; the `UX-0`/`UX-1`/`UX-3` track if the owner keeps it pre-release; `CI-2`; `REL-0`; `7A`). `v2.1` = `PHYS-1`, `PHYS-2`, `PHYS-3`, `6C` (MOSFET), `UX-2`, `PERF-1`. `v3.0` = `8.1`. `internal` = tooling and audit phases (`TOOLS-*`, `GPU-ONLY-*`, `DOCS-*`, `CI-1`, `VER-5F`, `FIX-5F`). DONE historical phases may be listed once as "Completed".
  * Each phase gets a one-line `* **Roadmap:**` user-facing summary used as the item label (the phase title is internal jargon). Target months live in one place (a small table in the Recommended Execution Order section) so a re-estimate is a single edit.
  * `scripts/roadmap.ts` reuses `parseLadder` from `scripts/ladder.ts`; Mermaid `flowchart` with one `subgraph` per milestone and `classDef` per status (renders natively on GitHub). The README block must stay small (about 15 boxes); details go to `docs/ROADMAP.md`.
  * Sequenced after `TOOLS-2` because both edit `scripts/ladder.ts`.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 50 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase DOCS-2: Public Roadmap Generated from the Ladder** according to this handoff file.

  1. Add the `Release` and `Roadmap` fields to every phase per Architectural, and make `npm run ladder validate` require `Release`.
  2. Write `scripts/roadmap.ts` (`npm run roadmap`, `--check`) with tests in `tests/scripts/`, generating the README block and `docs/ROADMAP.md`.
  3. Add `npm run roadmap -- --check` to `.github/workflows/ci.yml`.
  4. Run `npm run typecheck && npm test && npm run ladder:validate && npm run roadmap -- --check && npm run build`; commit; `npm run ladder done DOCS-2`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `DOCS-2-1`:** Owner confirms the milestone target months before the first generated README is committed.

---

## Phase `TOOLS-3`: Extract the Elephant Ladder Pipeline into a Separate MIT Repository

* **Phase ID:** `TOOLS-3`
* **Status:** BLOCKED (TOOLS-2, DOCS-2)
* **Depends On (Upstream):** `TOOLS-2`, `DOCS-2`
* **Depended On By (Downstream):** `REL-0`
* **Functional Description:**
  * **Goal (owner decision, 2026-11-10):** publish the Elephant / Goldfish / Worker ladder pipeline as its own MIT-licensed repository, released on the same day as Electron Canvas v2.0. Electron Canvas then consumes it as a dependency instead of carrying its own copy.
  * **Deliver:**
    * A new repository (working name `Mepherotus/elephant-ladder`; owner confirms the name) containing the generic pipeline, an MIT `LICENSE`, a README with a quickstart on a toy project, and its own CI (typecheck, tests).
    * Electron Canvas wired to it (npm package from the git URL or a tagged release; git submodule only if packaging fails) with its project rules supplied as configuration, and every existing command (`npm run ladder`, `elephant:pack`, `mutation:*`, `models:*`, `goldfish:*`, `worker:*`, `elephant:*`) still working.
  * **Exit criteria:** both repositories pass their own CI; Electron Canvas `npm test` (including `tests/scripts/`) passes against the extracted package; a toy project in the new repository runs `scaffold` → `validate` → `export-slice` → `handoff` → `done` end to end; no Electron Canvas physics, lesson or path-specific content remains in the new repository.
* **Architectural / Design Description:**
  * **Candidate contents (classify each at the code-fit pass as generic, project-specific, or split):**
    * Generic core: `scripts/ladder.ts` (its `CONFIG` object is already the project seam: "Everything below this object is generic ladder machinery"), `scripts/elephant-pack.ts`, `scripts/mutation-runner.mjs`, `scripts/mutation-precheck.mjs`, `scripts/goldfish-guard.mjs`, `scripts/export-audit-artifacts.mjs`, `.agents/tools/repo-tools/` (MCP server, model registry, quota gate, dispatchers), the role contracts and skills under `.agents/plugins/electron-canvas/skills/external-elephant-ladder/` and `.../ladder/` (and their `.claude/skills/` mirrors), `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`, the generic parts of `docs/AGENT-COMMANDS.md`, the log templates in `docs/logs/`.
    * Their tests: `tests/scripts/{ladder-cli,ladder-mutation-gate,mutation-runner,mutation-precheck,repo-tools,export-audit-artifacts}.test.ts` and `tests/scripts/helpers/`.
    * Project-specific (stay in Electron Canvas, supplied as config): `forbiddenImportRules`, `stalenessExcludeGlobs`, `typecheckInputs`, the GPU lock path and Dawn pool routing (`/tmp/electron-canvas-gpu.lock`, `vitest.gpu.config.ts`), the model registry contents and quota pools, search roots in the Goldfish guard, physics-specific phase-demand tags, `docs/IMPLEMENTATION-LADDER.md` itself, the logs' contents. `scripts/gpu-session.mjs`, `scripts/cdp-visual-check.mjs`, Graphify and CodeGraph tooling stay in Electron Canvas unless the code-fit pass shows they are generic.
  * **Licensing:** the owner is the sole copyright holder, so the extracted files can be relicensed MIT in the new repository while their copies in Electron Canvas history stay AGPL. Confirm at the code-fit pass that no file to be extracted contains third-party code under a copyleft license, and record each dependency's license in the new repository.
  * **History:** extract with `git filter-repo --path ...` in a disposable clone so the new repository keeps the pipeline's history; run the same secret and personal-path scan as `REL-0` Stage B on the extracted history before anything is pushed. If the scan cannot be made clean, start the new repository from a single squashed commit instead.
  * **Genericization:** strip hard-coded Electron Canvas names, paths (`/home/...`, `C:\\temp\\...`), the `electron-canvas` plugin namespace and physics vocabulary from the extracted code and docs; replace them with config keys and neutral examples. Electron Canvas keeps a thin config file (e.g. `ladder.config.ts`) holding its rules.
  * **Sequenced after `TOOLS-2` and `DOCS-2`** because both edit `scripts/ladder.ts`, and before `REL-0`, which checks and publishes both repositories together. Creating the GitHub repository is outward-facing: the worker stops and asks the owner before `gh repo create` and before the first push, and the new repository stays private until `REL-0` Stage C.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase TOOLS-3: Extract the Elephant Ladder Pipeline into a Separate MIT Repository** according to this handoff file.

  1. Classify every candidate file (generic / project-specific / split) and record the table with `npm run ladder note TOOLS-3 "<table>"`.
  2. In a disposable clone, extract the generic files with history (`git filter-repo`), genericize them, add MIT `LICENSE`, README quickstart, toy example project and CI; run the secret and personal-path scan on the result.
  3. STOP and ask the owner to confirm the repository name and approve `gh repo create --private`; push only after approval.
  4. In Electron Canvas, replace the extracted files with the dependency plus `ladder.config.ts`; keep every npm script name working; run `npm run typecheck && npm test && npm run ladder:validate && npm run build`.
  5. Run the toy project end to end in the new repository and record the result with `npm run ladder note TOOLS-3`.
  6. Commit both repositories, then `npm run ladder done TOOLS-3`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-3-1`:** Owner confirms the new repository name and that the shared ladder tooling (the Hub, Antigravity and Claude dispatch) may be documented publicly; any part the owner wants private stays in Electron Canvas.

---

## Phase `REL-0`: Pre-Release AGPL Compliance & Public Hosting

* **Phase ID:** `REL-0`
* **Status:** BLOCKED (CI-2, DOCS-2)
* **Depends On (Upstream):** `CI-2`, `DOCS-2`, `6B`, `6D`, `6A-R`, `PHYS-0`, `PHYS-0B`, `HOTFIX-3`, `TOOLS-3`
* **Depended On By (Downstream):** `7A`
* **Functional Description:**
  * **Goal:** nothing becomes public before it is legally and hygienically clean; then the repository and the hosted app go public together.
  * **Stage A, AGPL-3.0 compliance (absorbs the licensing items formerly in `7A`):** canonical AGPLv3 text in `LICENSE`; `"license": "AGPL-3.0-or-later"` in `package.json`; `SPDX-License-Identifier: AGPL-3.0-or-later` in the entry points (`src/webgpu/engine.ts`, `src/ui/app.ts`, `index.html`); `THIRD-PARTY-NOTICES.md` listing every dependency that ships in `dist/app.js`, with its license verified compatible (dev-only tools listed separately); the §13 notice `#agpl-source-notice` inside `#dialog-why-world` linking to `https://github.com/Mepherotus/electron-canvas` and naming the commit SHA of the deployed build (from `CI-2`).
  * **Stage B, leak check:** no tracked file or `_site/` file contains `.agent/`, `artifacts/`, `.graphify_*`, `graphify-out/` caches, personal paths (`/home/<user>`, `C:\\Users\\<user>`), e-mail addresses or tokens; scan the full git history for secrets (e.g. `gitleaks` run in a disposable clone); confirm `.gitignore` covers agent scratch. Findings are fixed (or history rewritten only with the owner's explicit decision) before Stage C.
  * **Stage C, go public (owner action, stop and ask first):** make `Mepherotus/electron-canvas` public, and on the same day the pipeline repository from `TOOLS-3`. Stages A and B also run on the pipeline repository, with MIT in place of AGPL (MIT `LICENSE`, dependency licenses, leak and secret scan of its history).
  * **Stage D, enable Pages (owner approval, stop and ask first):** `gh api -X POST repos/Mepherotus/electron-canvas/pages -f build_type=workflow`; run the `CI-2` workflow once; verify the site root and `/preview/` load in a WebGPU browser (`scripts/cdp-visual-check.mjs` cannot target a non-`127.0.0.1` host, so the owner or a manual Chrome check confirms the live URLs).
  * **Exit criteria:** Stage A tests pass; Stage B report is empty; the repo is public; both Pages URLs load the app with no fallback overlay; `npm run ladder note REL-0` records the URLs.
* **Architectural / Design Description:**
  * Stage A adds a release-readiness test in `tests/ui/` (`LICENSE` holds the AGPLv3 text, `package.json` has the license field, `#dialog-why-world` contains `#agpl-source-notice` with the repository link).
  * The release rule for `7A` (shipped lessons pass their Tier-2 contracts with no `it.fails`) is checked here once, so a failing lesson is held back before the repository goes public, not after.
  * Stages C and D are outward-facing and irreversible in practice (a public repository can be cloned immediately): the worker stops at each and waits for explicit owner approval in the session.
* **Prompt Metadata:**
  * **Model:** `Claude Opus 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Run **Phase REL-0: Pre-Release AGPL Compliance & Public Hosting** according to this handoff file.

  1. Stage A: licensing files, SPDX headers, `THIRD-PARTY-NOTICES.md`, the §13 notice with commit SHA, and the release-readiness test.
  2. Stage B: leak and secret scan of the tree, `_site/` and git history; fix findings; record the report with `npm run ladder note REL-0`.
  3. Verify the `7A` release rule: list every lesson in `lessons/index.json` and its Tier-2 contract status; any lesson with an `it.fails` contract is reported to the owner for a hold-back decision.
  4. Stage C: STOP. Ask the owner to make the repository public (or to approve doing it). Continue only after the answer.
  5. Stage D: STOP. Ask the owner to approve enabling Pages; then enable it, run the Pages workflow, and have the owner confirm both URLs.
  6. Run `npm run typecheck && npm test && npm run build && npm run ladder:validate`; commit; `npm run ladder done REL-0`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `REL-0-1`:** Owner decision on any lesson whose Tier-2 contract still has an `it.fails` (fix phase or hold back from v2.0).

---

## Phase `7A`: AGPL-3.0 Public Release, Section 13 Source Disclosure & Open-Source Packaging

* **Phase ID:** `7A`
* **Status:** BLOCKED
* **Depends On (Upstream):** `5A`–`5F`, `6.0`, `6A`, `6B`, `6D`, `PHYS-0`, `PHYS-0B`, `PHYS-0C`, `PARITY-1`, `UI-1`, `UX-1`, `CI-1`, `DOCS-1`, `HOTFIX-1`, `6A-R`, `VER-5F`, `FIX-5F`, `HOTFIX-2`, `TOOLS-1`, `UX-0`, `HOTFIX-3`, `REL-0`, `PHYS-0D`
* **Depended On By (Downstream):** `Release v2.0`, `DOCS-3`, `8.1`, `PHYS-1`, `UX-2`, `PERF-1`, `UX-3`
* **Functional Description:**
  * **Scope (owner decisions, 2026-11-10; tidied by `GPU-ONLY-7`):**
    * **Release rule:** v2.0 ships only lessons whose Tier-2 contracts pass on `WebGPUEngine` with no `it.fails`; a lesson that fails is fixed by a scheduled phase or held back from `lessons/index.json`, never shipped with a weakened contract. Known tuned constants that remain (owned by `PHYS-1`–`PHYS-3`, see `docs/KNOWN-INCONSISTENCIES.md`) are listed in the release notes.
    * **`REL-0` owns** `LICENSE`, SPDX headers, the §13 notice, third-party notices, the leak audit, making the repository public and enabling Pages. Do not redo them here.
    * **This phase** writes the public docs (`README.md`, `CONTRIBUTING.md`, `CITATION.cff`), states the lessons actually shipped (v2.0: Block A, Block B, RC filters; not `L01`–`L15`), and tags `v2.0.0`, which deploys the release site through `CI-2`. On the same day the pipeline repository from `TOOLS-3` gets its first release tag, and each README links to the other.
    * **Post-release (v2.1):** `PHYS-1`–`PHYS-3`, `6C` (MOSFET), `UX-2`, `UX-3`, `PERF-1`; **v3.0:** `8.1`; **decision:** `DOCS-3`.
* **Architectural / Design Description:**
  * **Public docs:** `README.md` (mission, the 2D Maxwell-PIC and covalent-bond architecture on a single WebGPU engine, the lessons listed in `lessons/index.json` rather than an assumed count, controls, build and test commands), `CONTRIBUTING.md` (including the Worker Contract rules) and `CITATION.cff`. Keep the CI badge that `CI-1` put at the top of `README.md`.
  * **Clean static bundle:** `dist/app.js` bundles zero external runtime dependencies, and the tree passes a clean check (`git status`, plus the `REL-0` path and PII scan run again).
  * **Release notes:** the tuned constants that remain and their owning phases (`docs/KNOWN-INCONSISTENCIES.md` §2.3 and §2.4), and any lesson held back.
  * **Tag:** `v2.0.0` is an outward action; the worker stops and asks the owner first.
* **Prompt Metadata:**
  * **Model:** `Gemini 3.8 Flash` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (the Worker Contract and Phase 7A, including every `[Handoff Note]`) and implement **Phase 7A: Public Release Docs & the `v2.0.0` Tag**.

  1. Confirm `REL-0` is `DONE` (license, SPDX, §13 notice, leak audit, public repository, Pages). Do not redo its work.
  2. **Public docs:** `README.md`, `CONTRIBUTING.md` and `CITATION.cff` as specified, with the repository URL confirmed in Checkpoint 7A-1. Audit `.gitignore` and tracked files for `artifacts/`, logs and absolute local paths (`/home/...`).
  3. **Release notes** from `docs/KNOWN-INCONSISTENCIES.md` and the hold-back list `REL-0` recorded.
  4. Run `npm run ladder:validate && npm run export:lessons && npm run typecheck && npm test && bash scripts/test-gpu.sh && npm run build`, then `timeout 20m npm run test:long:rtx`.
  5. STOP and ask the owner before tagging `v2.0.0`. After approval, tag, confirm the `CI-2` release deployment, then run `npm run ladder done 7A`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `7A-1`:** Confirm the canonical public Git repository URL for `package.json` and `CITATION.cff` before tagging `v2.0.0`. The origin remote is `git@github.com:Mepherotus/electron-canvas.git`, so the URL is presumably `https://github.com/Mepherotus/electron-canvas`; the owner confirms it.
  * **[Handoff Note]:** GPU-ONLY-7 rescope 2026-11-10: removed the text that named src/sim/engine.ts and a 15-lesson curriculum, and the license, SPDX and Section 13 steps that REL-0 owns. The phase is now public docs, release notes and the v2.0.0 tag, with a stop for owner approval before tagging; gate gains timeout 20m npm run test:long:rtx. Folded 8 notes. Needs its own code-fit pass and Goldfish review before handoff.

---

## Phase `8.1`: Major Update: BJT, JFET, Flip-Flop & Astable Lessons

* **Phase ID:** `8.1`
* **Status:** BLOCKED (6C, 7A)
* **Depends On (Upstream):** `6C`, `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Origin (owner decision, 2026-11-10):** these four lessons were cut from v2.0 (`6C` keeps only `L10` MOSFET, `6D` keeps only `L12`–`L13` RC filters) and ship as a later major update. The lesson text below is moved verbatim from `6C` and `6D`; restate it through the ADR-0021 oracle hierarchy at this phase's code-fit pass.
  * **Feasibility first:** before any storyboard, a GPU feasibility check per device (the former `6.0` targets: BJT `I_C` gain `>= 4x` and `beta > 2.5`; JFET pinch-off `>= 6x`; flip-flop `|V_Q - V_Qbar| >= 3.0 V` retained `>= 200` steps; astable `>= 2` self-sustained zero-crossings) and a solution to the 2D planar wire-crossover constraint for the cross-coupled circuits.
  * **Lesson `L09`: Bipolar Junction Transistor — NPN BJT (`f9a-bjt-transistor`, Grid `70x40`)**
    * *Core Phenomenon:* How a small forward Base-Emitter bias ($V_{BE}$) lowers the Emitter-Base potential barrier of an `N+ | thin P-Base | N` sandwich, injecting minority electrons across the narrow P-Base into the reverse-biased Base-Collector depletion waterfall ($I_C = \beta I_B$).
    * *Step 1 (`1. Back-to-Back Depletion Zones in Cutoff (V_BE = 0 V)`):* `2.0x` zoom on `N+ Emitter | thin P-Base (3 cells) | N-Collector` (`V_CE = +8.0 V, V_BE = 0.0 V`), Voltmeter spanning Emitter $\to$ Base $\to$ Collector, Ammeters `I_B` and `I_C`, Dock: `band`.
    * *Step 2 (`2. Forward-Biasing the Base (V_BE = +1.8 V): Minority Injection`):* `2.4x` zoom on junctions, sets `gateVoltage` ($V_{BE}$) to `+1.8 V`, Dock: `band`.
    * *Step 3 (`3. Swept Down the Collector Waterfall (Current Amplification)`):* `1.4x` zoom showing Base and Collector leads (`I_B` vs. `I_C`), `currentDensity: true`, Dock: `scope` (`yt`).
    * *Step 4 (`4. Active Control vs. Cutoff Explorer`):* `1.0x` full circuit, `#group-gate-voltage` labeled `Base V_BE` (`showPrediction: true`).
  * **Lesson `L11`: JFET — Depletion-Mode Junction Field-Effect Transistor (`f9b-jfet-transistor`, Grid `70x40`)**
    * *Core Phenomenon:* How a normally-conducting N-type semiconductor channel is throttled and pinched off by applying a **reverse bias** ($V_{GS} < 0$) to top and bottom P+ Gate regions, expanding their **depletion zones** inward until they merge and close the channel.
    * *Step 1 (`1. Normally-On Open Channel (V_GS = 0 V)`):* `2.0x` zoom on N-channel flanked by top and bottom P+ Gate bars (`V_DS = +6.0 V, V_GS = 0.0 V`), `freeElectrons: true, currentDensity: true, voltageMap: true (rho mode)`, Dock: `scope` (`yt`).
    * *Step 2 (`2. Squeezing the Channel with Reverse Gate Bias (V_GS = -3.5 V)`):* `2.2x` zoom, `V_GS = -3.5 V`, `freeElectrons: true, electricField: true, voltageMap: true (rho mode)`.
    * *Step 3 (`3. Complete Depletion Pinch-Off (V_GS = -7.5 V)`):* `2.4x` zoom on channel center, `V_GS = -7.5 V`, vertical Voltmeter (`Top Gate -> Channel -> Bottom Gate`), Dock: `band`.
    * *Step 4 (`4. Comparing All Three Transistor Families`):* `1.0x` (`showPrediction: true`).
  * **Lesson `L14`: Bistable Flip-Flop / Latch — 1-Bit Electronic Memory (`f12-bistable-flipflop`, Grid `140x80`)**
    * *Core Phenomenon:* Cross-coupling two active switching stages creates positive feedback with two stable equilibrium states (`State 0: Q = LOW, Q_bar = HIGH` and `State 1: Q = HIGH, Q_bar = LOW`) that store 1 bit of digital memory indefinitely after a trigger pulse ends.
    * *Step 1 (`1. Cross-Coupled Equilibrium: Storing State 0`):* `1.0x` on `140x80` showing Stage A and Stage B with dual voltmeters `V_Q` (cyan) and `V_Qbar` (emerald).
    * *Step 2 (`2. Triggering a Set Pulse: Regenerative Flip`):* `1.4x` zoom on cross-coupling paths, applies Set trigger bias.
    * *Step 3 (`3. Non-Volatile Static Memory After Trigger Removal`):* `1.0x`, removes trigger input (`gateVoltage = 0.0 V`), Dock: `scope` (`yt` with `Ghost Trace`).
    * *Step 4 (`4. Interactive Set / Reset Memory Toggle`):* `1.0x` (`showPrediction: true`).
  * **Lesson `L15`: Astable Multivibrator — Self-Sustained Oscillator (`f13-astable-multivibrator`, Grid `140x80`)**
    * *Core Phenomenon:* Replacing static coupling with $RC$ capacitive timing networks removes any stable DC equilibrium, causing a DC-powered circuit to perpetually flip back and forth and generate its own periodic clock wave.
    * *Step 1 (`1. Pure DC Battery In, Periodic Clock Wave Out`):* `1.0x` on `140x80` powered by constant DC supply (`V = +10.0 V`), dual voltmeters `V_out1` (cyan) and `V_out2` (emerald), Dock: `scope` (`yt`).
    * *Step 2 (`2. Half-Cycle A: RC Capacitive Timing Ramp`):* `1.8x` zoom on coupling capacitor and charging resistor, `surfaceCharge: true, electricField: true, freeElectrons: true`.
    * *Step 3 (`3. Half-Cycle B: Regenerative Snap & Recharge`):* `1.4x` zoom on active switching stage during turnover, `currentDensity: true, voltageMap: true`.
    * *Step 4 (`4. Nonlinear Limit Cycle in X-Y Phase Space`):* `1.0x`, switches dock to **`X-Y` mode** (`showPrediction: true`).
* **Architectural / Design Description:**
  * Quantitative targets moved from `6C` and `6D` (re-verify on `WebGPUEngine` only):
    * `L09` (`f9a-bjt-transistor`, `70x40`): $I_C(V_{BE}=+1.8\text{ V}) / \max(I_C(V_{BE}=0\text{ V}), 10^{-3}) \ge 4.0$ and $\beta = I_C / I_B > 2.5$.
    * `L11` (`f9b-jfet-transistor`, `70x40`): depletion pinch-off ratio $I_{DS}(V_{GS}=0\text{ V}) / \max(I_{DS}(V_{GS}=-7.5\text{ V}), 10^{-3}) \ge 6.0$.
    * `L14` (`f12-bistable-flipflop`, `140x80`): bistable state separation $|V_Q - V_{\bar{Q}}| \ge 3.0\text{ V}$ retained across $\ge 200$ steps after Set/Reset trigger removal.
    * `L15` (`f13-astable-multivibrator`, `140x80`): self-sustained periodic oscillation from constant DC input ($V_{\text{supply}} = +10.0\text{ V}$) with $\ge 2$ zero-crossings of $V_{\text{out1}} - V_{\text{out2}}$ and peak-to-peak swing $\ge 3.0\text{ V}$.
  * May split into `8.1a` (transistors) and `8.1b` (flip-flop and astable) at its code-fit pass if the budget requires.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase 8.1: Major Update: BJT, JFET, Flip-Flop & Astable Lessons** according to this handoff file. This prompt is a placeholder: the elephant rewrites it at the code-fit pass after `6C` and `7A`, starting with the GPU feasibility checks named in Functional.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `8.1-1`:** Code-fit pass after `6C` lands; decide whether to split into `8.1a`/`8.1b`.

---
## Phase `DOCS-3`: Decide on GitHub Milestones & Issues Sync (Post-Release)

* **Phase ID:** `DOCS-3`
* **Status:** BLOCKED (7A)
* **Depends On (Upstream):** `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Decision phase, no worker (owner decision, 2026-11-10: deferred until after the release).** Decide whether to mirror the `DOCS-2` roadmap into GitHub milestones (`v2.1`, `v3.0`) and one issue per user-facing item, synced from the ladder by `npm run roadmap -- --sync-github`, so users can subscribe and comment.
  * Inputs: post-release traffic and feedback (stars, issues opened by users, questions), and the maintenance cost of keeping issues in sync.
* **Architectural / Design Description:**
  * If adopted: a follow-up phase specifies the sync (idempotent, creates and closes issues by phase status, never deletes user comments, runs only on explicit owner command since it publishes to GitHub).
* **Prompt Metadata:**
  * **Model:** `Claude Opus 5.5` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 20 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Run **Phase DOCS-3** as the elephant: gather the inputs above, present the owner with adopt / defer / reject, record the decision with `npm run ladder note DOCS-3`, scaffold a follow-up phase if adopted, then `npm run ladder done DOCS-3`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `DOCS-3-1`:** Owner decision recorded.
