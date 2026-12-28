## Phase `UX-4`: Read-Only Fallback Explorer, Pathways & Accessibility

* **Phase ID:** `UX-4`
* **Status:** BLOCKED (SEC-1, SCI-1, UX-2, UX-3)
* **Release:** v2.2
* **Roadmap:** Read-only WebGPU fallback explorer, progressive lesson pathways, and accessibility polish
* **Depends On (Upstream):** `SEC-1`, `SCI-1`, `UX-2`, `UX-3`
* **Depended On By (Downstream):** `6E`, `DOCS-4`
* **Functional Description:**
  * **Read-Only WebGPU Fallback Explorer (`#webgpu-fallback`):** when WebGPU is unavailable, let visitors browse all `14` presets, step callouts, sanitized explanations, and interactive prediction cards alongside a procedural static 2D Canvas circuit & probe preview driven directly from `STAGE1_EXPERIMENTS` (zero CPU time-stepping solver — strict `ADR-0021` compliance).
  * **Progressive Lesson Pathways & First-Visit Entry:** organize `#experiment-select` with `<optgroup>` tiers (Foundations, Passives & Fields, Semiconductors & Devices, Filters, Open Sandbox) and show a lightweight, dismissible Guided vs. Open Lab entry banner persisted in its own dedicated `localStorage` flag (never polluting `STORAGE_KEY` or `getCanvasDivergence`).
  * **Accessibility & CVD Contrast:** honor `prefers-reduced-motion: reduce` by bypassing camera tween duration (`durationMs = 0`) in `src/ui/camera.ts`, add an `aria-live="polite"` region announcing storyboard step transitions and prediction feedback, and audit visualization-layer & probe color pairs for color-vision-deficiency (CVD) legibility in `docs/UI-UX-SPEC.md`.
* **Architectural / Design Description:**
  * **Pages & Single-File Budget:** `scripts/build-pages.mjs` locks `ALLOWED_SITE_FILES` to `5` files (`.nojekyll`, `index.html`, `dist/app.js`, `preview/index.html`, `preview/dist/app.js`); procedural 2D Canvas rendering from `STAGE1_EXPERIMENTS` adds `0` extra static assets and remains 100% compatible with `npm run build:single` and `npm run build:pages`.
  * Hook points: `index.html` (`#webgpu-fallback`, live region, entry banner), `src/ui/modals.ts` (`renderWebGpuDiagnostic` + fallback explorer controller), `src/ui/app.ts` (`#experiment-select` `<optgroup>` builder + banner wiring), `src/ui/camera.ts` (`animateToRect` reduced-motion bypass), `src/ui/storyboard.ts` (`aria-live` step announcements), `src/ui/strings.ts`, and `docs/UI-UX-SPEC.md`.
  * Pre-authored `docs/audits/UX-4-mutants.json` (`~6` behavioral mutants) + `Mutation Regression: SEC-1, UX-1`.
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase UX-4: Read-Only Fallback Explorer, Pathways & Accessibility** according to this handoff file (placeholder: Elephant rewrites at Code-Fit Pass after `UX-3`).

  1. Build the procedural Read-Only Curriculum Explorer inside `#webgpu-fallback` (`0` CPU solver, `0` extra `_site/` files).
  2. Add `#experiment-select` `<optgroup>` pathways, the dismissible Guided vs. Open Lab banner, `prefers-reduced-motion` camera bypass, `aria-live` step/prediction announcements, and CVD contrast checks.
  3. Run `npm run typecheck && npm test && npm run build && npm run build:single` plus CDP visual/fallback verification.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-4-1`:** Run Elephant Code-Fit Pass after `UX-3` lands to verify mobile fallback explorer layout and `scripts/cdp-visual-check.mjs` readiness gating (`#webgpu-fallback` detection).
  * **Goldfish Focus:** G1, G2, G3, G4, G5 — verify `ADR-0021` zero-CPU-solver boundary, `ALLOWED_SITE_FILES` 5-file preservation, `STORAGE_KEY` isolation, and sanitized fallback callout rendering.
  * **[Handoff Note]:** SEC-1 closed: inline callout sanitizer allowlists b/strong/i/em/code/sub/sup/br with zero attributes and strips embedded/rawtext content, comments, declarations, and non-allowlisted tags; escapeHtmlText handles plain-text V<Vth; recovery banner uses role=alert/aria-live=assertive and 48px button; resolveStartupSession preserves rejected non-empty STORAGE_KEY payloads with snapshotDetached=true and startupNotice. Read-only/accessibility work can reuse sanitizeInlineHtml/escapeHtmlText and these ARIA hooks.
  * **[Handoff Note]:** UX-3 DONE: 3-tier breakpoints (<=768px phone, 769-1279px tablet, >=1280px desktop), 5-tab #mobile-tab-bar + #mobile-guide-sheet + #mobile-overflow-menu + #mobile-step-bar + #drawer-scrim, exported responsive helpers in src/ui/app.ts, and 5-viewport + CDP touch-gesture --audit-layout in scripts/cdp-visual-check.mjs.
  * **[Handoff Note]:** UX-3 drift audit polish: widen #scope-avg-select (currently max-width: 100px in @media (min-width: 769px) and (max-width: 1599px) of index.html) or shorten 'Smooth (512 steps)' option copy so the native select does not visually truncate at 1280x720 / 1366x768.
