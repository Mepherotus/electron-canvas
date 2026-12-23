## Phase `HOTFIX-3`: GPU State Preservation Across Lesson Cell Patches

* **Phase ID:** `HOTFIX-3`
* **Status:** DONE
* **Release:** v2.0
* **Roadmap:** Continuous live simulation state across guided lesson circuit patches
* **Depends On (Upstream):** `PARITY-1`, `GPU-ONLY-7`
* **Depended On By (Downstream):** `7A`, `REL-0`
* **Functional Description:**
  * **Closed by `GPU-ONLY-7` (2026-11-10): delivered in `GPU-ONLY-4A`.** A lesson step with `cellPatches` keeps the live particle state. `SimulationSession.prepareLessonStep` (`src/ui/sessionController.ts`) pulls the live GPU state into `session.state` with `gpuEngine.syncTo` before `morphSceneCells`, and stepping is skipped while `pendingLessonPreparation` is active.
  * No work remains, so this phase never gets a worker.
* **Architectural / Design Description:**
  * **Acceptance evidence:** `tests/gpu/sessionController.test.ts`, "f1-materials-first-principles applyLessonStep preserves live outside electron and nucleus (x, y, vx, vy) multisets across cellPatches", which passed on 2026-11-10 at `d7a0a36`; the `prepareLessonStep` line in the `@invariants` of `src/ui/sessionController.ts`; the resolved row in `docs/KNOWN-INCONSISTENCIES.md` §1.
  * **What it did not close:** `f1-materials-first-principles` step 3 (`stepIndex: 2`) `I_bar` stayed an open target after the fix. It is a physics target in the untrusted Silicon regime, deferred with the Silicon steps of `L01` to `PHYS-3`; `6A-R` owns the `L01` storyboard.
* **Prompt Metadata:**
  * **Model:** `None (closed without a worker)` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `0 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  No worker prompt. `GPU-ONLY-7` closed this phase on 2026-11-10: the work shipped in `GPU-ONLY-4A`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `HOTFIX-3-1`:** Resolved; see the acceptance evidence.
  * **[Handoff Note]:** GPU-ONLY-7 2026-11-10: closed without a worker. GPU-ONLY-4A delivered the fix (prepareLessonStep pulls live GPU state before morphSceneCells). Verified today at d7a0a36: bash scripts/test-gpu.sh tests/gpu/sessionController.test.ts -t "preserves live outside" passed 1 of 1 on llvmpipe. The one row that stayed open, f1-materials-first-principles stepIndex 2 I_bar, is a Silicon-regime target deferred to PHYS-3.
