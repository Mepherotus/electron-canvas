## Phase `DOCS-4`: Reproducible Benchmarks, Public README & FLA-2.0 Guide

* **Phase ID:** `DOCS-4`
* **Status:** BLOCKED (6E, TOOLS-3B)
* **Release:** v2.2
* **Roadmap:** Reproducible validation benchmarks, accessible README onboarding, and plain-language CLA guide
* **Depends On (Upstream):** `SCI-1`, `UX-2`, `UX-4`, `6E`, `TOOLS-3B`
* **Depended On By (Downstream):** None (post-release)
* **Functional Description:**
  * **Reproducible Physics Validation Report & SVG Plots:** add `scripts/export-validation-report.ts` generating `docs/SCIENTIFIC-VALIDATION.md` + deterministic `docs/validation/*.svg` plots (kept outside `_site/`'s 5-file GitHub Pages bundle) covering `F6.1`, `F6.3`, `F1`, `F3`, `F7`, `L08`, and `L12`/`L13` from 3-seed GPU benchmark outputs with explicit measurement parameters, 3-seed uncertainty spreads, and discretization error notes, plus an opt-in `workflow_dispatch`/release-tag CI artifact workflow.
  * **Public `README.md` Onboarding & Roadmap Polish:** upgrade `README.md` with an accessible non-specialist opening, authentic post-`UX-2`/`UX-4`/`6E` visuals, and links to `docs/SCIENTIFIC-VALIDATION.md` & `docs/EDUCATOR-GUIDE.md` while keeping `<!-- roadmap:start -->..<!-- roadmap:end -->` and funding CTAs intact. Patch `scripts/roadmap.ts:246,410` so milestone targets beginning with `Shipped` render `v2.0 — Shipped 2026-12-24 · 27/27 done` (omitting `Target:` and `(estimate)`).
  * **Plain-Language `FLA-2.0` Guide & Archival Metadata:** keep `CLA.md` 100% byte-identical (`scripts/audit-release.mjs` `CLA_FLA_HASHES`), add a non-normative plain-language `FLA-2.0` FAQ section to `CONTRIBUTING.md`, and add `.zenodo.json` synced with `CITATION.cff` (deferring JOSS `paper/paper.md` + `paper/paper.bib` to an unscaffolded opt-in `PUB-1` phase).
* **Architectural / Design Description:**
  * `0` edits to `src/**`, `CLA.md`, or `ALLOWED_SITE_FILES` (`scripts/build-pages.mjs`); `tests/scripts/release-hygiene.test.ts` and `node scripts/audit-release.mjs --stage-c` must pass with `0` findings.
  * Hook points: `scripts/export-validation-report.ts`, `scripts/roadmap.ts` (`renderMermaidRoadmap`, `renderRoadmapDoc`, `tests/scripts/roadmap.test.ts`), `docs/SCIENTIFIC-VALIDATION.md`, `docs/validation/*.svg`, `README.md`, `CONTRIBUTING.md`, `.zenodo.json`, `.github/workflows/validation-report.yml`, `tests/scripts/`.
  * No `docs/audits/DOCS-4-mutants.json` required (`0` `src/` edits).
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 100 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase DOCS-4: Reproducible Benchmarks, Public README & FLA-2.0 Guide** according to this handoff file (placeholder: Elephant rewrites at Code-Fit Pass after `6E`).

  1. Build `scripts/export-validation-report.ts` and generate `docs/SCIENTIFIC-VALIDATION.md` + `docs/validation/*.svg` plus the opt-in validation workflow.
  2. Patch `scripts/roadmap.ts` `Shipped*` label formatting, add `.zenodo.json`, add the plain-language `FLA-2.0` FAQ in `CONTRIBUTING.md` (`CLA.md` untouched), and refresh `README.md` with post-`UX-2`/`UX-4`/`6E` visuals.
  3. Run `npm run roadmap && npm run roadmap -- --check && node scripts/audit-release.mjs --stage-c && npm run typecheck && npm test && npm run build`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `DOCS-4-1`:** Confirm final `v2.2` RTX 3-seed benchmark artifact is fresh before generating `docs/SCIENTIFIC-VALIDATION.md` and `docs/validation/*.svg`.
  * **Goldfish Focus:** G1, G2, G3, G4, G5 — verify `CLA_FLA_HASHES` invariance, `ALLOWED_SITE_FILES` 5-file compliance, reproducible SVG generation, and `scripts/roadmap.ts` `Shipped*` unit tests.
  * **[Handoff Note]:** From TOOLS-3 Stage 1A (2026-12-30): once TOOLS-3B publishes docs/ELEPHANT-LADDER-ARCHITECTURE.md, add public links to docs/ELEPHANT-LADDER-ARCHITECTURE.md in README.md (strictly outside <!-- roadmap:start -->..<!-- roadmap:end -->) and CONTRIBUTING.md while keeping CLA.md byte-identical and ALLOWED_SITE_FILES at 5 files.
