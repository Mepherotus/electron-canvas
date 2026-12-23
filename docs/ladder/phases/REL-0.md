## Phase `REL-0`: Pre-Release AGPL Compliance & Public Hosting

* **Phase ID:** `REL-0`
* **Status:** READY
* **Release:** v2.0
* **Roadmap:** AGPL-3.0 licensing, source disclosure notice, pre-release privacy audit, and public hosting
* **Depends On (Upstream):** `CI-2`, `DOCS-2`, `6B`, `6D`, `6A-R`, `PHYS-3`, `HOTFIX-3`, `TOOLS-6`
* **Depended On By (Downstream):** `7A`
* **Functional Description:**
  * **Goal:** nothing becomes public before it is legally and hygienically clean; then the repository and the hosted app go public together.
  * **Stage A, AGPLv3 compliance & FSFE `FLA-2.0` contributor governance (absorbs the licensing items formerly in `7A`):** full GNU AGPLv3 compliance (Sections 0, 1, 4, 5, 6, 13): canonical AGPLv3 text in `LICENSE`; verified `"license"` field in `package.json`; `SPDX-License-Identifier` coverage across source/script/entry files; `THIRD-PARTY-NOTICES.md` listing every dependency that ships in `dist/app.js` (confirming `0` bundled runtime npm deps, with dev-only tools listed separately); the interactive/deployed §6 & §13 notice (`#agpl-source-notice` / build-script banners in `scripts/build-pages.mjs` and `scripts/build-singlefile.mjs`) linking to `https://github.com/Mepherotus/electron-canvas` and naming the commit SHA of the deployed build (from `CI-2`); and **FSFE Fiduciary Licence Agreement 2.0 (`FLA-2.0`)** contributor governance (`CLA.md`, git-backed `CLA-SIGNATURES.md`, and a fork-safe read-only `cla-check` job in `.github/workflows/ci.yml`; see `docs/KNOWN-INCONSISTENCIES.md` §4 `D3`).
  * **Stage B, leak check:** no tracked file or `_site/` file contains `.agent/`, `artifacts/`, `.graphify_*`, `graphify-out/` caches, personal paths (`/home/<user>`, `C:\\Users\\<user>`), e-mail addresses or tokens; scan the full git history for secrets (e.g. `gitleaks` run in a disposable clone); confirm `.gitignore` covers agent scratch. Findings are fixed (or history rewritten only with the owner's explicit decision) before Stage C.
  * **Stage C, go public (owner action, stop and ask first):** make `Mepherotus/electron-canvas` public (`TOOLS-3` is deferred behind `7A`, so no standalone pipeline repository is published or cross-linked here).
  * **Stage D, enable Pages (owner approval, stop and ask first):** `gh api -X POST repos/Mepherotus/electron-canvas/pages -f build_type=workflow`; run the `CI-2` workflow once; verify the site root and `/preview/` load in a WebGPU browser (`scripts/cdp-visual-check.mjs` cannot target a non-`127.0.0.1` host, so the owner or a manual Chrome check confirms the live URLs).
  * **Exit criteria:** Stage A tests pass; Stage B report is empty; the repo is public; both Pages URLs load the app with no fallback overlay; `npm run ladder note REL-0` records the URLs.
* **Architectural / Design Description:**
  * Stage A adds a release-readiness test in `tests/ui/` (`LICENSE` holds the AGPLv3 text, `package.json` has the license field, `#dialog-why-world` contains `#agpl-source-notice` with the repository link).
  * The release rule for `7A` (shipped lessons pass their Tier-2 contracts with no `it.fails`) is checked here once, so a failing lesson is held back before the repository goes public, not after.
  * Stages C and D are outward-facing and irreversible in practice (a public repository can be cloned immediately): the worker stops at each and waits for explicit owner approval in the session.
* **Prompt Metadata:**
  * **Model:** `Claude Opus 5.6` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Run **Phase REL-0: Pre-Release AGPL Compliance & Public Hosting** according to this handoff file.

  1. Stage A: AGPLv3 licensing files, SPDX headers, `THIRD-PARTY-NOTICES.md`, §6/§13 interactive notice and build-script banners with commit SHA, FSFE `FLA-2.0` governance (`CLA.md`, `CLA-SIGNATURES.md`, fork-safe `cla-check` in `ci.yml`), and the release-readiness test.
  2. Stage B: leak and secret scan of the tree, `_site/` and git history; fix findings; record the report with `npm run ladder note REL-0`.
  3. Verify the `7A` release rule: list every lesson in `lessons/index.json` and its Tier-2 contract status; any lesson with an `it.fails` contract is reported to the owner for a hold-back decision.
  4. Stage C: STOP. Ask the owner to make the repository public (or to approve doing it). Continue only after the answer.
  5. Stage D: STOP. Ask the owner to approve enabling Pages; then enable it, run the Pages workflow, and have the owner confirm both URLs.
  6. Run `npm run typecheck && npm test && npm run build && npm run ladder:validate`; commit; `npm run ladder done REL-0`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `REL-0-1`:** Owner decision on any lesson whose Tier-2 contract still has an `it.fails` (fix phase or hold back from v2.0).
  * **[Handoff Note]:** PHYS-3 DONE interface: retired world keys (relaxCoupling, ribbonTransfer, dirichletRelaxation, junctionBarriers, contactUnsticking, pumpInteriorReplenish) are stripped from v:1/v:2 snapshots by KNOWN_LEGACY_WORLD_KEYS; DEFAULT_WORLD and CANONICAL_LESSON_WORLD are frozen. No host user-home paths or environment-specific literals were added.
  * **[Handoff Note]:** TOOLS-6 landed the mechanical tech-debt ledger gate: docs/KNOWN-INCONSISTENCIES.md §3 validation, ladder debt list|add|close, debt-gate <ID>, done/status-set DONE/complete_worker debt-ledger refusal while OPEN rows are owned by the phase, and open-debt injection into slices, handoffs and elephant packs; keep §3 rows CLOSED before marking REL-0 DONE.
  * **[Handoff Note]:** 6A-R DONE (fb0196c): AGENTS.md §1 now documents the 85-job test:long:rtx suite; docs/generated regenerated; lessons/*.json re-exported; docs/audits/6A-R-mutation-report.json + 7 refreshed regression mutation reports committed in Commit 2; no new external dependencies.
  * **[Handoff Note]:** 6B closeout: regenerated lessons/f7-silicon-temperature.json, f7b-extrinsic-doping.json, f8-pn-diode.json, lessons/index.json, docs/generated/LESSON-INDEX.md and MODULE-CONTRACTS.md; AGENTS.md updated 85-job -> 82-job; docs/KNOWN-INCONSISTENCIES.md sections 2.4/2.5 updated; 34/34 mutation hardened receipts (6B 5/5 + 6A-R 7/7 + PHYS-1C 10/10 + PHYS-3 12/12); no new dependencies, network code, or host-home path literals; RTX long suite 82 jobs/47 tests green.
  * **[Handoff Note]:** 6D shipped Block D: 14 lesson JSON files + index.json under lessons/ (f10-rc-lowpass, f11-rc-highpass added), docs/CURRICULUM-GEOMETRIES.md and docs/KNOWN-INCONSISTENCIES.md §2.5 updated, AGENTS §1 now documents the 88-job RTX suite, and 6D+upstream hardened mutation receipts (46/46 KILLED) are recorded in docs/audits/.
  * **[Handoff Note]:** CI-2 DONE: scripts/build-pages.mjs stages 5-file _site/ (.nojekyll, index.html, dist/app.js, preview/index.html, preview/dist/app.js) with <meta name="ec-build-sha" content="<sha>" /> (readable by REL-0 #agpl-source-notice), build-staged #ec-preview-banner + fixed-overlay offset CSS strictly on /preview/, and bundle-isolated electron-canvas-preview:* localStorage keys on /preview/ (0 src/ or tracked index.html edits). .github/workflows/pages.yml gates on CI workflow_run (main + v* tags) + workflow_dispatch with check-freshness and 3-branch check-pages (200 deploy / 404 notice skip / other error). Post-push workflow_dispatch verification checklist (after pushing main): (1) build job green; (2) artifact 'github-pages' uploaded; (3) check-pages notice logs HTTP 404; (4) deploy job skipped cleanly. Deferred README 'Try it in your browser' copy for REL-0 Stage D: Live app https://mepherotus.github.io/electron-canvas/ (stable) and https://mepherotus.github.io/electron-canvas/preview/ (dev preview) — requires WebGPU browser (Chrome/Edge 113+, Safari 18+, Firefox Nightly).
