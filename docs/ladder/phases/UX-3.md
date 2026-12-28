## Phase `UX-3`: Mobile Layout & Touch Targets (Visual Review)

* **Phase ID:** `UX-3`
* **Status:** READY
* **Release:** v2.1
* **Roadmap:** Mobile phone and tablet responsive layout with 48 px touch targets and touch gestures
* **Depends On (Upstream):** `UX-1`, `7A`, `UX-2`
* **Depended On By (Downstream):** `SCI-1`, `UX-4`
* **Mutation Regression:** `SEC-1`, `UX-1`, `UX-2`
* **Functional Description:**
  * **Source:** Elephant visual review, 2026-11-02 (390×780 viewport via iframe, and 1920×855 desktop) plus post-`v2.0.0` Fold D laptop clipping review. These are hard violations of `AGENTS.md` §5.
    1. **The simulation canvas is 0 px wide on phones.** At 390 px the main region starts at `x = 248` with width 0 (`canvas` 0×516); a hidden column still reserves 248 px. The app is unusable on a phone.
    2. **Top-bar overlap:** at 390 px, "Why this world?" is drawn over "Reset".
    3. **Touch targets:** 61 of 68 visible controls at desktop and 9 of 13 at 390 px are smaller than 48 × 48 px (buttons are 28 px tall).
    4. **Missing touch-gesture tests:** pinch-zoom and single-touch probe dragging have no automated mobile coverage.
    5. **Fold D — Intermediate Classroom Laptop Viewport (`1280×720` / `1366×768`) Clipping Audit:** `.layer-grid` (`2` columns inside the `248 px` rail in `index.html:1105-1140,2474-2505`) uses `white-space: nowrap; overflow: hidden; text-overflow: ellipsis` on `.layer-info`, clipping long layer labels (`Bond Vacancies ("Holes")`, `Nuclei Vibration (Heat)`), while `#band-t1` and `#scope-header` lack zero-clipping checks across classroom laptop and tablet viewports.
  * **Proposal:**
    * On widths ≤ 768 px, the canvas takes the full width (`>= 90%`) and the existing 5-tab `#mobile-tab-bar` (Brushes / Params / Layers / Probes / Guide) hosts side panels as `overflow-y: auto <= 60vh` sheets.
    * The top bar condenses to Run / Step / Reset plus an overflow menu with non-squeezing `#canvas-diff-badge` (`#experiment-select >= 96 px`).
    * Every interactive element gets a `getBoundingClientRect()` hit area of at least `48 × 48 px` (`>= 47.5 px` tolerance, no `::after`-only hacks) unconditionally on coarse pointers and `<= 768 px` phone viewports (preserving fine-pointer desktop carve-out per `docs/UI-UX-SPEC.md` §3.1).
    * Eliminate text clipping (`scrollWidth <= clientWidth + 1`) on `.layer-grid .layer-info`, `#band-t1` pills, and `#scope-header` controls across `1280×720`, `1366×768`, `1024×768`, and `390×844` in `scripts/cdp-visual-check.mjs --audit-layout`.
* **Architectural / Design Description:**
  * Hook points: `index.html` layout/media queries (`.layer-grid`, `#workspace-shell`, `#top-bar`, `#band-t1`, `#scope-header`, `#mobile-tab-bar`), canvas resize logic in `src/ui/app.ts` (`resizeCanvas`; keep `devicePixelRatio <= 2.0`), `src/ui/workspaceEvents.ts` (touch arbitration), and `scripts/cdp-visual-check.mjs` (`AUDIT_LAYOUT_VIEWPORTS` expanded with `1366×768`, `1024×768`, `390×844` plus checks 9–10 and zero-text-clipping assertions).
  * Add a layout test asserting canvas width `>= 90%` of viewport at `390 px`, a touch-target audit (`0` controls under `47.5 px` at `<= 768 px`), and a Playwright mobile-emulation test (via `playwright-webgpu` MCP / CDP) for pinch-zoom and single-touch probe dragging.
  * Update `docs/UI-UX-SPEC.md` (mobile & laptop clipping contract) and headers.
  * Visual review gate: run `scripts/cdp-visual-check.mjs --audit-layout` on clean `http://127.0.0.1:8124/` (never clear `localhost:8124`), capture before/after screenshots across `1920×1080`, `1366×768`, `1280×720`, `1024×768`, and `390×844`, and verify all `#canvas-diff-badge` states (`Edited`, `Outdated copy`, `May be outdated`) at `390 px` have zero overlap/clipping. Record paths via `npm run ladder note UX-3`.
  * **Out of scope:** new simulation features.
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Read this handoff file (Phase UX-3: items 1–5 and every `[Handoff Note]`) and implement **Phase UX-3: Mobile Layout & Touch Targets**.

  1. Reproduce the 0 px canvas at 390 px and `.layer-grid` clipping at 1280×720 / 1366×768 on clean `http://127.0.0.1:8124/`.
  2. Implement the ≤ 768 px & 769–1279 px breakpoints (full-width canvas, 5-tab `#mobile-tab-bar` sheets, condensed 48 px top bar with overflow menu, 1-line `#mobile-step-bar`, collapsible 2-row `#scope-dock`), unconditional 48 × 48 px touch targets on phones/coarse pointers, and unclipped `.layer-grid` / `#band-t1` / `#scope-header` styling across laptop viewports.
  3. Extend `scripts/cdp-visual-check.mjs` (`--audit-layout` checks 9–10, 390 px half of check 7, and `scrollWidth <= clientWidth + 1` clipping assertions across 1280×720, 1366×768, 1024×768, 390×844) plus mobile gesture tests.
  4. Update `docs/UI-UX-SPEC.md` and headers; record before/after screenshot paths via `npm run ladder note UX-3`.
  5. Run `npm run typecheck && npm test && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `UX-3-1`:** Check on a real phone over LAN (`npm run serve:lan`, HTTPS URL for WebGPU secure context) after emulated tests pass.
  * **Goldfish Focus:** G1, G2, G3, G4, G5 — verify 48×48 px touch-target bounding rects at 390 px, `#top-bar` diff-badge non-overlap at 390 px, `scrollWidth <= clientWidth + 1` zero-clipping across 1280×720/1366×768/1024×768/390×844, and `UX-1` / `UX-2` desktop preservation.
  * **[Handoff Note]:** From UI-1 Goldfish G2-7: `#top-bar` is 44 px tall with `overflow: hidden` and buttons are 28 px high. `#canvas-diff-badge` fills the bar height for now; bring it to 48 px with the rest of the top bar on phone/coarse viewports.
  * **[Handoff Note]:** Add to the visual review gate: at a 390 px viewport, for each #canvas-diff-badge state (Edited, Outdated copy, May be outdated), read getBoundingClientRect of every visible #top-bar control and assert no two overlap and none is clipped by #top-bar.
  * **[Handoff Note]:** UX-0 DONE (UI-UX-SPEC.md v3.0): 2A 3-tier tablet (769-1279 px, 1024x768 gate) and phone (<=768 px, 390x844 gate) contracts locked — #workspace-shell ID specificity fix (>=90% canvas width), 48 px #top-bar + overflow menu + non-squeezing diff badge (#experiment-select >=96 px), >=47.5 px getBoundingClientRect() touch targets (no ::after-only hacks), 1-line #mobile-step-bar, collapsible 2-row #scope-dock, and 5-tab #mobile-tab-bar with overflow-y:auto <=60vh sheets.
  * **[Handoff Note]:** UX-1 DONE (9d1b398): desktop CSS/shortLabel/bandProfile/overlay/probes/--audit-layout checks 1-8 landed; UX-3 owns 390x844 & 1024x768 breakpoints, #mobile-tab-bar 5-tab migration, 390px half of check 7, and --audit-layout checks 9-10.
  * **[Handoff Note]:** UX-2 DONE: syncGridBadges updates #top-grid-badge/#grid-badge-label to 70x40/live dims; GpuHoverSampler populates live phi/|E| in #status-bar; 12 desktop cameraRects tightened with overlapsProtect=0.
