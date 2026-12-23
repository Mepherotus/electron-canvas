## Phase `DOCS-1`: Agent-Facing Docs Reconciliation — Skills, AGENTS.md, Known Inconsistencies & Elephant Workflow

* **Phase ID:** `DOCS-1`
* **Status:** DONE
* **Release:** internal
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
