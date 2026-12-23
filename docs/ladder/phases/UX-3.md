## Phase `UX-3`: Mobile Layout & Touch Targets (Visual Review)

* **Phase ID:** `UX-3`
* **Status:** BLOCKED
* **Release:** v2.1
* **Roadmap:** Mobile phone and tablet responsive layout with 48 px touch targets and touch gestures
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
  * **[Handoff Note]:** UX-0 DONE (UI-UX-SPEC.md v3.0): 2A 3-tier tablet (769-1279 px, 1024x768 gate) and phone (<=768 px, 390x844 gate) contracts locked — #workspace-shell ID specificity fix (>=90% canvas width), 48 px #top-bar + overflow menu + non-squeezing diff badge (#experiment-select >=96 px), >=47.5 px getBoundingClientRect() touch targets (no ::after-only hacks), 1-line #mobile-step-bar, collapsible 2-row #scope-dock, and 5-tab #mobile-tab-bar with overflow-y:auto <=60vh sheets.
  * **[Handoff Note]:** UX-1 DONE (9d1b398): desktop CSS/shortLabel/bandProfile/overlay/probes/--audit-layout checks 1-8 landed; UX-3 owns 390x844 & 1024x768 breakpoints, #mobile-tab-bar 5-tab migration, 390px half of check 7, and --audit-layout checks 9-10.
