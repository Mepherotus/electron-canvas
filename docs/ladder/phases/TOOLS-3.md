## Phase `TOOLS-3`: Extract the Elephant Ladder Pipeline into a Separate MIT Repository

* **Phase ID:** `TOOLS-3`
* **Status:** READY
* **Release:** internal
* **Depends On (Upstream):** `TOOLS-2`, `DOCS-2`, `TOOLS-7`, `7A`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Goal (owner decision, 2026-11-10; paused behind `7A` on 2026-12-23):** publish the Elephant / Goldfish / Worker ladder pipeline as its own MIT-licensed repository after Electron Canvas v2.0 ships (`7A`). Electron Canvas then consumes it as a dependency instead of carrying its own copy.
  * **Deliver:**
    * A new repository (working name `Mepherotus/elephant-ladder`; owner confirms the name) containing the generic pipeline, an MIT `LICENSE`, a README with a quickstart on a toy project, and its own CI (typecheck, tests).
    * Electron Canvas wired to it (npm package from the git URL or a tagged release; git submodule only if packaging fails) with its project rules supplied as configuration, and every existing command (`npm run ladder`, `elephant:pack`, `mutation:*`, `models:*`, `goldfish:*`, `worker:*`, `elephant:*`) still working.
  * **Exit criteria:** both repositories pass their own CI; Electron Canvas `npm test` (including `tests/scripts/`) passes against the extracted package; a toy project in the new repository runs `scaffold` → `validate` → `export-slice` → `handoff` → `done` end to end; no Electron Canvas physics, lesson or path-specific content remains in the new repository.
* **Architectural / Design Description:**
  * **Candidate contents (classify each at the code-fit pass as generic, project-specific, or split):**
    * Generic core: `scripts/ladder.ts` (its `CONFIG` object is already the project seam: "Everything below this object is generic ladder machinery"), `scripts/elephant-pack.ts`, `scripts/mutation-runner.mjs`, `scripts/mutation-precheck.mjs`, `scripts/goldfish-guard.mjs`, `scripts/export-audit-artifacts.mjs`, `.agents/tools/repo-tools/` (MCP server, model registry, quota gate, dispatchers), the role contracts and skills under `.agents/plugins/electron-canvas/skills/external-elephant-ladder/` and `.../ladder/` (and their `.claude/skills/` mirrors), `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`, the generic parts of `docs/AGENT-COMMANDS.md`, the log templates in `docs/logs/`.
    * Their tests: `tests/scripts/{ladder-cli,ladder-mutation-gate,mutation-runner,mutation-precheck,repo-tools,export-audit-artifacts}.test.ts` and `tests/scripts/helpers/`.
    * Project-specific (stay in Electron Canvas, supplied as config): `forbiddenImportRules`, `stalenessExcludeGlobs`, `typecheckInputs`, the GPU lock path and Dawn pool routing (`/tmp/electron-canvas-gpu.lock`, `vitest.gpu.config.ts`), the model registry contents and quota pools, search roots in the Goldfish guard, physics-specific phase-demand tags, `docs/ladder/` itself, the logs' contents. `scripts/gpu-session.mjs`, `scripts/cdp-visual-check.mjs`, Graphify and CodeGraph tooling stay in Electron Canvas unless the code-fit pass shows they are generic.
  * **Licensing:** the owner is the sole copyright holder, so the extracted files can be relicensed MIT in the new repository while their copies in Electron Canvas history stay AGPL. Confirm at the code-fit pass that no file to be extracted contains third-party code under a copyleft license, and record each dependency's license in the new repository.
  * **History:** extract with `git filter-repo --path ...` in a disposable clone so the new repository keeps the pipeline's history; run the same secret and personal-path scan as `REL-0` Stage B on the extracted history before anything is pushed. If the scan cannot be made clean, start the new repository from a single squashed commit instead.
  * **Genericization:** strip hard-coded Electron Canvas names, paths (`/home/...`, `C:\\temp\\...`), the `electron-canvas` plugin namespace and physics vocabulary from the extracted code and docs; replace them with config keys and neutral examples. Electron Canvas keeps a thin config file (e.g. `ladder.config.ts`) holding its rules.
  * **Sequenced after `TOOLS-2`, `DOCS-2`, `TOOLS-7`, and `7A`** (paused behind `7A` on 2026-12-23 so v2.0 ships directly via `REL-0` → `7A`). Creating the GitHub repository is outward-facing: the worker stops and asks the owner before `gh repo create` and before the first push.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 120 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase TOOLS-3: Extract the Elephant Ladder Pipeline into a Separate MIT Repository** according to this handoff file.

  1. Classify every candidate file (generic / project-specific / split) and record the table with `npm run ladder note TOOLS-3 "<table>"`.
  2. In a disposable clone, extract the generic files with history (`git filter-repo`), genericize them, add MIT `LICENSE`, README quickstart, toy example project and CI; run the secret and personal-path scan on the result.
  3. STOP and ask the owner to confirm the repository name and approve `gh repo create --private`; push only after approval.
  4. In Electron Canvas, replace the extracted files with the dependency plus `ladder.config.ts`; keep every npm script name working; run `npm run typecheck && npm test && npm run ladder:validate && npm run build`.
  5. Run the toy project end to end in the new repository and record the result with `npm run ladder note TOOLS-3`.
  6. Commit both repositories, then `npm run ladder done TOOLS-3`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `TOOLS-3-1`:** Owner confirms the new repository name and that the shared ladder tooling (the Hub, Antigravity and Claude dispatch) may be documented publicly; any part the owner wants private stays in Electron Canvas.
  * **[Handoff Note]:** DOCS-2 DONE: scripts/ladder.ts adds CONFIG.requireRelease (true) & CONFIG.allowedReleases, PhaseNode.release/roadmap, validateLadder options override, and scaffold --release/--roadmap; keep scripts/roadmap.ts project-specific or optional.
  * **[Handoff Note]:** Paused by operator decision (2026-12-23): deferred behind 7A so Electron Canvas ships v2.0.0 directly via REL-0 -> 7A without blocking on standalone Elephant-Ladder extraction.
  * **[Handoff Note]:** PHYS-4 triage (2026-12-26): (1) in .agents/tools/repo-tools/src/core.mjs hasWorkerCommit (--grep=(<ID>)), exempt pure-doc/roadmap commits (e.g. README.md + docs/** with 0 src/ or tests/ paths) so Elephant pre-dispatch commits using (<ID>) are not misclassified as Worker commits; (2) in core.mjs buildPhaseSlice / goldfish setup, summarize tracked-file git status and touched Mutation Regression snippets in the slice, and exempt Goldfish coordinator sessions from the UserPromptSubmit CodeGraph prompt hook.
  * **[Handoff Note]:** From SEC-1 drift audit (2026-12-26): (1) allow two-commit Commit 1 staging without pre-commit scripts/graph-refresh.sh auto-adding unstaged graphify-out/GRAPH_REPORT.md (or document GRAPH_HOOKS_SKIP=1 in worker-contract.md); (2) allow negated globs and lessons/ search root in scripts/goldfish-guard.mjs, enrich slice telemetry in core.mjs, and exempt Goldfish coordinator sessions from CodeGraph UserPromptSubmit hook.
  * **[Handoff Note]:** From PERF-2 drift audit (2026-12-26): allow scripts/mutation-precheck.mjs to accept multiple spec paths in a single CLI invocation (or state the one-spec-per-invocation loop in worker-contract.md).
  * **[Handoff Note]:** TOOLS-8 landed: Gate 6 graph-finalized in .agents/tools/repo-tools/src/core.mjs now routes through pluggable CONFIG.graphProvider (GRAPH_PROVIDERS: codegraph+graphify | codegraph-only | codebase-memory-mcp | none; exports SQLITE_MAGIC_BYTES, validateSqliteFile, resolveGraphProvider, evaluateGraphGate; 3-tier EC_GRAPH_PROVIDER > model-registry.json graphProvider > CONFIG.graphProvider; core-enforced MCP tamper rejection on ladderAction/updateModelCapabilities), GRAPHIFY_NO_AUTO_REFRESH=1 is enforced across all graphify spawns, zombie/stale-PID + read-only status() + NVM codegraph PATH guards landed in graphify-daemon.mjs & graph-refresh.sh, and root .claudeignore is tracked.
  * **[Handoff Note]:** From PHYS-5 drift audit (2026-12-27): (1) add bounded startup CDP WebSocket retry in scripts/gpu-session.mjs queryVendor/cdpCall and scripts/cdp-visual-check.mjs worker-tab initialization; (2) in core.mjs buildPhaseSlice quote touched module headers and relevant KNOWN-INCONSISTENCIES rows with wrapped lines, and exclude .claude/worktrees from unscoped Glob in scripts/goldfish-guard.mjs.
  * **[Handoff Note]:** From SCI-1 drift audit (2026-12-30): add SCI- to nonPhysicsPhase regex alongside lessons/ and docs/UI-UX-SPEC.md in SEARCH_ROOTS in .agents/tools/repo-tools/src/core.mjs so non-physics SCI phases default to standard Goldfish efforts and Goldfish Grep can inspect lessons/ directly.
