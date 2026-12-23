## Phase `GPU-ONLY-7`: Open-Phase Rescope After CPU Retirement

* **Phase ID:** `GPU-ONLY-7`
* **Status:** DONE
* **Release:** internal
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `PHYS-0C`, `PHYS-1A`, `PHYS-2A`, `HOTFIX-3`, `6.0`, `6B`, `PERF-1`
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
