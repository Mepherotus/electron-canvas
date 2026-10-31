# Elephant-Ladder Dogfood Log

Observations, ergonomics discoveries, and failure-mode postmortems collected while dogfooding the **External Elephant + Local DAG Ladder** workflow (`scripts/ladder.ts` + `scripts/elephant-pack.ts` + `docs/IMPLEMENTATION-LADDER.md`). Used as the design backlog for extracting Elephant-Ladder into a standalone open-source orchestrator after Phase `6D`.

---

## Entry #1 — Phase `5C` Pre-Flight: Why `mode: full` Beat `HEAD~3` Diff-Only Packing

* **Date:** 2026-10-31
* **Phase:** `5C` (*Canvas Visual Hierarchy, De-Collided Multi-Probes & WebGPU Field/Charge Overlays*)
* **Symptom:**
  * Running `elephant-pack.ts` in default `HEAD~3` git-diff mode (`--since HEAD~3`) included only files touched in the previous 3 commits (`5A` and `5B`: `camera.ts`, `pointerArbiter.ts`, `teacherDrawer.ts`, `overlay.ts`), completely omitting untouched target files that Phase `5C` needed to modify or integrate with (`src/ui/strings.ts`, `src/ui/experiments.ts`, `src/webgpu/renderer.ts`, `src/webgpu/renderContracts.ts`).
  * An External Elephant reviewing only the `HEAD~3` diff + 1-hop slice had to guess the exact symbol shapes of `UI_STRINGS.layers`, `ExperimentPreset.uiProfile.visibleLayers`, and the `@group(1)` storage buffer bindings on `WGSL_RENDER_GRID` (`4/8`), `WGSL_RENDER_VECTORS` (`2/8 -> 3/8`), and `WGSL_RENDER_PARTICLES` (`4/8`).
* **Root Cause:**
  * Git recency (`HEAD~N`) correlates with *completed* upstream phases, not the *upcoming* phase's blast radius when a phase crosses into a subsystem (such as `src/webgpu/renderer.ts` or curriculum presets in `src/ui/experiments.ts`) that hasn't been touched in recent commits.
* **Fix & Takeaway for Standalone Extraction:**
  * Switched `scripts/elephant-pack.ts` to support full-codebase/phase-targeted packing (`mode: full`) that bundles the complete current source of all phase hook-point files alongside the 1-hop DAG slice.
  * Inspecting the full pack before executing Phase `5C` immediately exposed the untouched `src/ui/strings.ts` tooltip keys (`'layer:surfaceCharge'`, `'layer:currentDensity'`), the `ExperimentPreset.defaultLayers` exhaustive object literals across all presets in `src/ui/experiments.ts`, and the exact `@group(1) @binding(2)` slot for `fieldJ` in `src/webgpu/renderer.ts` while keeping every shader stage strictly `<= 4/8` storage buffers.
  * **Design Rule for Standalone Tool:** Default `elephant-pack` to resolve file paths referenced in the target phase's **Architectural Hook Points & File Touchpoints** + their 1-hop CodeGraph imports (`mode: full` for target slice), rather than relying solely on `git diff HEAD~N`.
