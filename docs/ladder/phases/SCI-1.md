## Phase `SCI-1`: Scientific Transparency, Lesson Language & Comment Sweep

* **Phase ID:** `SCI-1`
* **Status:** READY
* **Release:** v2.2
* **Roadmap:** Scientific language calibration, PIC scaling table, and model-boundary transparency
* **Depends On (Upstream):** `6C`, `UX-3`
* **Depended On By (Downstream):** `UX-4`, `6E`, `DOCS-4`
* **Functional Description:**
  * **Hard invariance boundary:** `0` simulation/physics stage logic changes (`src/sim/` and `src/webgpu/stages/` runtime behavior stays 100% bit-identical).
  * **7 scientific transparency & lesson-copy calibrations (`src/ui/experiments.ts`, `src/ui/strings.ts`, `index.html` `#dialog-why-world`):**
    1. `f1-materials-first-principles` subtitle (`src/ui/experiments.ts:663`): remove `"alone"` and clarify that lattice scattering, carrier density, and temperature also govern electrical conduction.
    2. Semiconductor holes (`src/ui/strings.ts`, `src/ui/experiments.ts:1639`): explain holes as legitimate collective solid-state quasiparticles represented here via empty covalent valence slots (`slotOccupant == -1`, `ADR-0005`), and fix stale `"4 covalent bond slots"` / `"+5/+3 core charge"` tooltips (`src/ui/strings.ts:537,541,545`) to describe the reduced 1-active-shell 2D model accurately.
    3. Normalized PIC scaling table (`src/ui/strings.ts` `WORLD_SETTINGS_DESCRIPTIONS` + `#dialog-why-world`): publish the dimensionless PIC units (`c = 5`, `dx = 0.5`, `dt = 0.025`, `eps0 = 1`, `T = 0.25 eV` Debye floor vs. 300 K `0.026 eV`), fix misleading SI unit tags (`dx: 'nm'`, `dt: 'fs'`, `c: 'cells/s'`), and align `coreRepulsion` `safeRange` (`0.5 – 6.0` currently excludes `defaultVal: 0.45`).
    4. Poynting energy transport (`src/ui/experiments.ts:1190`): fix `(S = E × B)` to `S = (E × B) / μ₀` flowing through exterior fields into conductor surfaces to supply interior `J · E` dissipation.
    5. Zero-bias thermal fluctuations (`src/ui/experiments.ts:911-913`): contrast instantaneous Johnson–Nyquist noise with the `Avg 512 steps` time-averaged net current `⟨I⟩ ≈ 0.00 A`.
    6. Dielectric polarization (`src/ui/experiments.ts:1236`): frame `"harmonic springs"` as the small-displacement limit of smooth saturating Option S Gaussian orbital wells (`PHYS-2A`).
    7. Model-boundary transparency (`src/ui/strings.ts` `UI_STRINGS.liberties`): update `liberties[5]` (`electron-pump`) to describe the pad-buffered continuous Thevenin boundary closure + local pad reservoir (`PHYS-1B1`) and add an explicit summary separating directly integrated laws (2D Yee Maxwell FDTD, Esirkepov continuity, relativistic Boris) from effective 2D mesoscopic closures (`F4-A` homojunction offsets, walkable-area `fermiPressure`, single-rate Dunkel–Hänggi `heatExchangeRate` bath).
  * **Stale-comment & `@module` prose sweep (`0` runtime diffs):** remove residual dual-engine / pre-`PHYS-3` prose in `src/ui/app.ts` (`:3,11,740`), `src/ui/sessionController.ts` (`:396,3036,3057-3058,3122`), `src/webgpu/engine.ts` (`:402-403` `snapshotPhi`/`couplePhiToE`), `src/webgpu/wgsl/common.ts` (`:73` `Electron.bound` missing `2`, `:92` `Spot.dir` `0..3` vs `4`, `:101` `CPU Engine.stepCount`), `src/sim/bonds.ts` (`:37` `spotDir`), and `src/ui/strings.ts` (`:367` `(Stage 2 preview)`).
* **Architectural / Design Description:**
  * Preserve all pinned test contracts: keep the exact `6` `UI_STRINGS.liberties` IDs (`tests/ui/app.test.ts`), keep `√2`, `Δx`, `λ_D`, `ω_p` formula markers (`tests/ui/strings.test.ts`), and keep `f6-metal-temperature` matching `/displacementOnly/` and `/dipole/i` while never matching `/Gaussian core potential/i` (`tests/ui/lessons.test.ts`).
  * Run `npm run export:lessons`, `npm run headers:audit`, and `npm run graph:docs` after editing `src/ui/experiments.ts` and `@module` headers. No `docs/audits/SCI-1-mutants.json` required (`0` runtime logic changes).
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 80 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase SCI-1: Scientific Transparency, Lesson Language & Comment Sweep** according to this handoff file (placeholder: Elephant rewrites after `6C` code-fit pass).

  1. Apply the 7 scientific copy calibrations across `src/ui/experiments.ts`, `src/ui/strings.ts`, and `#dialog-why-world` without altering any simulation physics or stage logic.
  2. Sweep stale dual-engine / pre-`PHYS-3` comments and `@module` headers across `src/ui/`, `src/webgpu/`, and `src/sim/`.
  3. Regenerate `lessons/*.json` and verify `npm run headers:audit && npm run typecheck && npm test && npm run test:gpu:ci && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `SCI-1-1`:** Run Elephant Code-Fit Pass after `6C` lands (including reviewing `L10` MOSFET copy) before Goldfish review.
  * **Goldfish Focus:** G1, G2, G3, G4, G5 — verify zero physics/logic regressions, test-pin compliance (`lessons.test.ts`, `strings.test.ts`, `app.test.ts`), and scientific accuracy of every updated explanation.
  * **[Handoff Note]:** 6C completed: 44 storyboard steps across 11 guided lessons including L10 f9-mosfet-transistor 70x40 G0_planar_8ion 4-step storyboard; 44 callout bodyHtml strings are sanitizeInlineHtml byte-identical; shortLabels stay <= 24 chars with no << or >>.
  * **[Handoff Note]:** UX-3 DONE: 3-tier responsive layout landed with 0 physics/lesson diffs; #dialog-why-world is opened from #mobile-overflow-menu (#mobile-menu-why-world) on phones (<=768px) and keeps 48px touch targets on #agpl-source-notice and modal controls.
