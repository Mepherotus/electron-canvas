## Phase `DOCS-2`: Public Roadmap Generated from the Ladder

* **Phase ID:** `DOCS-2`
* **Status:** READY
* **Depends On (Upstream):** `TOOLS-2`, `TOOLS-7`
* **Depended On By (Downstream):** `REL-0`, `TOOLS-3`
* **Functional Description:**
  * **Goal:** GitHub visitors see what ships in each release and when, generated from `docs/ladder/` via `loadLadder`, never hand-edited.
  * **Deliver:** a `* **Release:**` field on every phase (`v2.0`, `v2.1`, `v3.0` or `internal`), enforced by `npm run ladder validate`; `npm run roadmap`, which writes a Mermaid roadmap between `<!-- roadmap:start -->` and `<!-- roadmap:end -->` in `README.md` and a full `docs/ROADMAP.md`; a CI check (`npm run roadmap -- --check`, like `graph:docs -- --check`).
  * **Content:** user-facing items only (a lesson, a physics fix as students experience it), grouped by milestone, each with status and, when DONE, the commit that closed it; per-milestone progress ("v2.0: n of m done"); one target month per milestone, labelled "estimate", no per-item dates. `internal` phases count toward progress but are not shown as features.
* **Architectural / Design Description:**
  * **Release assignment (owner decision, 2026-11-10):** `v2.0` = phases upstream of `7A` that change what users get (Block A fixes `PHYS-0C`, `6A-R`, `PHYS-0`, `PHYS-0B`; `6B`; `6D` RC filters; `HOTFIX-3` if still open; the `UX-0`/`UX-1`/`UX-3` track if the owner keeps it pre-release; `CI-2`; `REL-0`; `7A`). `v2.1` = `PHYS-1`, `PHYS-2`, `PHYS-3`, `6C` (MOSFET), `UX-2`, `PERF-1`. `v3.0` = `8.1`. `internal` = tooling and audit phases (`TOOLS-*`, `GPU-ONLY-*`, `DOCS-*`, `CI-1`, `VER-5F`, `FIX-5F`). DONE historical phases may be listed once as "Completed".
  * Each phase gets a one-line `* **Roadmap:**` user-facing summary used as the item label (the phase title is internal jargon). Target months live in one place (a small table in the Recommended Execution Order section) so a re-estimate is a single edit.
  * `scripts/roadmap.ts` reuses `loadLadder` from `scripts/ladder.ts`; Mermaid `flowchart` with one `subgraph` per milestone and `classDef` per status (renders natively on GitHub). The README block must stay small (about 15 boxes); details go to `docs/ROADMAP.md`.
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
