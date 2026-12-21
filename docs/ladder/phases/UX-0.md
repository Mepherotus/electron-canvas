## Phase `UX-0`: UI/UX Spec Design Review & Phone Layout Contract

* **Phase ID:** `UX-0`
* **Status:** READY
* **Depends On (Upstream):** `PARITY-1`, `TOOLS-4`, `PHYS-3`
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
  * **[Handoff Note]:** Upstream TOOLS-4 DONE: long-running Intel Chrome (127.0.0.1:9222, profile C:\temp\ec-browser-intel, lockKey browser-intel) + on-demand serve.js --local-only (127.0.0.1:8124) available via npm run browser:up / browser:down / browser:status without blocking cdp-visual-check.mjs (browser-intel vs intel lock) or touching localhost:8124.
  * **[Handoff Note]:** PHYS-3 DONE interface: World Settings now has six cards (c=5, heatExchangeRate=0.1, fermiPressure=0.6, dx=0.5, dt=0.025, coreRepulsion=0.45); #setting-coupling and the hidden relaxCoupling card are retired. Live status shows the c=5 thermal-speed advisory as status-warning.
