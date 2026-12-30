## Phase `DOCS-3`: Decide on GitHub Milestones & Issues Sync (Post-Release)

* **Phase ID:** `DOCS-3`
* **Status:** DONE
* **Release:** internal
* **Depends On (Upstream):** `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Decision phase, no worker (owner decision, 2026-11-10: deferred until after the release).** Decide whether to mirror the `DOCS-2` roadmap into GitHub milestones (`v2.1`, `v2.2`, `v3.0`) and one issue per user-facing item, synced from the ladder by `npm run roadmap -- --sync-github`, so users can subscribe and comment.
  * Inputs: post-release traffic and feedback (stars, issues opened by users, questions), and the maintenance cost of keeping issues in sync.
* **Architectural / Design Description:**
  * If adopted: a follow-up phase specifies the sync (idempotent, creates and closes issues by phase status, never deletes user comments, runs only on explicit owner command since it publishes to GitHub).
* **Prompt Metadata:**
  * **Model:** `Claude Opus 5.6` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 20 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Run **Phase DOCS-3** as the elephant: gather the inputs above, present the owner with adopt / defer / reject, record the decision with `npm run ladder note DOCS-3`, scaffold a follow-up phase if adopted, then `npm run ladder done DOCS-3`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `DOCS-3-1`:** Owner decision recorded.
  * **[Handoff Note]:** Checkpoint DOCS-3-1 & Drift audit of DOCS-3 (2026-12-30, owner-approved): REJECT automated npm run roadmap -- --sync-github 1-issue-per-phase mirroring. docs/ROADMAP.md and README.md remain the single deterministic roadmap source; GitHub Issues stay dedicated to community bug reports and 6E community-experiment submissions; shipped milestones (v2.0.0, v2.1.0, v2.2.0) track via git tags and GitHub Releases. 0 Worker commits, 0 follow-up sync phases scaffolded.
