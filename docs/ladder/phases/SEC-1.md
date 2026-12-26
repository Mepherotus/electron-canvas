## Phase `SEC-1`: Runtime Resilience, HTML Sanitization & Payload Bounds

* **Phase ID:** `SEC-1`
* **Status:** READY
* **Release:** v2.1
* **Roadmap:** WebGPU device-loss recovery, sanitized lesson imports, and share payload bounds
* **Depends On (Upstream):** `PHYS-4`
* **Depended On By (Downstream):** `6C`, `UX-2`, `UX-4`, `6E`
* **Functional Description:**
  * Deliver the user-visible behavior and physics/UX requirements for Phase `SEC-1` (Runtime Resilience, HTML Sanitization & Payload Bounds).
* **Architectural / Design Description:**
  * Populate the exact module hook points, struct/buffer layouts and invariants for Phase `SEC-1`.
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 140 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase SEC-1: Runtime Resilience, HTML Sanitization & Payload Bounds** according to this handoff file and `docs/UI-UX-SPEC.md`.

  1. Inspect all architectural hook points for Phase `SEC-1` and preserve existing WebGPU physics and DOM contracts.
  2. Add unit/integration tests covering the new behavior.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `SEC-1-1`:** Populate concrete file/line hook points and verification assertions prior to execution.
