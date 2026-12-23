## Phase `CI-1`: Continuous Integration on Push to main

* **Phase ID:** `CI-1`
* **Status:** DONE
* **Release:** internal
* **Depends On (Upstream):** `HOTFIX-1`
* **Depended On By (Downstream):** `7A`
* **Functional Description:**
  * **Problem (Elephant review, November 2026):** the repository has no CI (`.github/workflows/` does not exist), and the owner pushes straight to `main`. A red `main` (as after `6A`) goes unnoticed until the next agent's gate fails.
  * **Deliverable:** a GitHub Actions workflow, `.github/workflows/ci.yml`, that runs on every push to `main` and on pull requests. It uses Node `24.x`, matching the local `v24.21.0`, with `npm ci` and npm cache. It runs:
    * `npm run typecheck`
    * `npm test`
    * `npm run ladder:validate`
    * `npm run graph:docs -- --check`, which fails when the generated indexes are stale
    * `npm run export:lessons` followed by `git diff --exit-code lessons/`, which fails when the lesson corpus drifts from the code
    * `npm run build`
  * **Not in CI:** the GPU suite (`bash scripts/test-gpu.sh`) and the long suite (`npm run test:long`, created by `PARITY-1`), because hosted runners have no WebGPU adapter and the long suite takes hours on CPU. Document this in the workflow file and in `AGENTS.md` §1; they stay mandatory in each phase's local gate.
* **Architectural / Design Description:**
  * One job, Ubuntu latest, around 10 minutes. Fail fast in the order above.
  * Add a CI status badge to `README.md` (`7A` rewrites the README later and must keep it).
  * Make sure `npm test` does not depend on local-only state (`.codegraph/`, `graphify-out/` caches, `~/.local/bin` tools). Any test that does must be fixed or moved to the long/GPU suites, with a ladder note.
  * **Out of scope:** deployment, releases, GPU runners.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `Medium` | **Budget:** `< 40 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Keep your reasoning and output concise. Read this handoff file (the Worker Contract and Phase CI-1) and implement **Phase CI-1: Continuous Integration on Push to main**.

  0. Follow the Worker Contract at the top of this handoff file. In short: every `[Handoff Note]` in this phase is binding and overrides the text above it; this phase changes no physics, so no `npm run measure` runs are needed; never weaken a test, swap a metric, tune a constant to pass, or skip a test; if a target cannot be met, record the measured values with `npm run ladder note CI-1 "<text>"`, run `npm run ladder status-set CI-1 BLOCKED` and stop.
  1. Add `.github/workflows/ci.yml` with the steps listed in the spec, in that order, on push to `main` and on pull requests (Node 24.x, `npm ci`, npm cache).
  2. Verify locally that every step passes from a clean clone (`git clone` into a temp dir, then `npm ci` and each step). Fix or relocate any test that depends on local-only state, recording each with `npm run ladder note CI-1 "<text>"`.
  3. Document in the workflow and in `AGENTS.md` §1 that the GPU and long suites are local-only, and add the CI badge to `README.md`.
  4. Push to `main`, confirm the first run is green (`gh run list --limit 1`), then run `npm run ladder done CI-1`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `CI-1-1`:** If the repository is private, confirm GitHub Actions minutes are available on the owner's plan before relying on CI.
  * **[Handoff Note]:** From HOTFIX-1: npm run typecheck && npm test && npm run build is 100% green (68/68 test files).
  * **[Handoff Note]:** Added .github/workflows/ci.yml (Node 24.x, npm ci, typecheck, test, ladder:validate, graph:docs --check, export:lessons + git diff --exit-code lessons/, build), documented local-only GPU/long suites in workflow and AGENTS.md §1, added CI badge to README.md; verified all steps pass in a clean clone (68/68 test files, 988 passed, 0 local-state dependencies found).
  * **[Handoff Note]:** First GitHub Actions CI run on main (commit d7d4bbc, run 4188885...) succeeded in 3m34s.
