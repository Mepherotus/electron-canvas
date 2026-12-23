## Phase `CI-2`: GitHub Pages Deployment Workflow & Preview Channel

* **Phase ID:** `CI-2`
* **Status:** READY
* **Release:** v2.0
* **Roadmap:** Hosted GitHub Pages web app with stable release and live preview channels
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `REL-0`
* **Functional Description:**
  * **Goal:** a hosted, working copy of the app on GitHub Pages: release tags deploy the stable app to the site root; every push to `main` deploys a development build to `/preview/`. Nothing is published by this phase: Pages is not enabled until `REL-0` (the repository is private, and the free plan refuses Pages for it: `gh api -X POST repos/Mepherotus/electron-canvas/pages` returned HTTP 422 on 2026-11-10).
  * **Deliver:** `.github/workflows/pages.yml`; a `_site/` assembly script; a preview banner ("Development build — may be unstable") shown only on `/preview/`; a local pre-deploy smoke test; a README "Try it in your browser" section with WebGPU browser support (shown once `REL-0` enables Pages).
  * **Exit criteria:** the workflow passes on `workflow_dispatch` with the deploy job skipped cleanly while Pages is disabled; the smoke test passes against `_site/` served on `127.0.0.1`; CI stays green.
* **Architectural / Design Description:**
  * The app is fully static: `index.html` loads only `./dist/app.js` and makes no runtime `fetch`; persistence is `localStorage`/IndexedDB with `electron-canvas:`-prefixed keys (`src/ui/share.ts`), so sharing the `mepherotus.github.io` origin with other projects is safe. Keep relative `./` asset paths (AGENTS.md §3) so the same bundle works at `/` and `/preview/`.
  * **Workflow:** jobs `build` (`npm ci && npm run build`, assemble `_site/` = `index.html` + `dist/app.js`, plus any other file `index.html` references), `smoke`, `deploy` (`actions/upload-pages-artifact` + `actions/deploy-pages`, `needs: [build, smoke]`, and only after the `ci` and `gpu-smoke` jobs of `.github/workflows/ci.yml` pass for the same commit). Triggers: `push` tags `v*` (root), `push` to `main` (`/preview/`), `workflow_dispatch`. Because one Pages artifact serves the whole site, each deploy assembles both trees: the latest `v*` tag build at `/` and `main` at `/preview/`. Skip `deploy` with a notice (not a failure) when the Pages API reports the site is not enabled.
  * **Banner:** a build-time flag (an esbuild `define`, e.g. `__EC_PREVIEW__`) shows the banner only in the `/preview/` build; the release build carries none. No runtime URL sniffing.
  * **Smoke test:** serve `_site/` on `127.0.0.1` (a throwaway esbuild/static server, never `scripts/serve.js`, never `localhost:8124`) and run `scripts/cdp-visual-check.mjs` against `/` and `/preview/` with its on-demand Chrome from `TOOLS-2`: lessons load, `#webgpu-fallback` stays hidden, zero console errors. Runs locally; CI runs only the build and a static link check (CI has no WebGPU browser).
  * **Source link:** every deployed build exposes its commit SHA (in the AGPL §13 notice `REL-0` verifies), so each hosted version names its exact Corresponding Source.
* **Prompt Metadata:**
  * **Model:** `Gemini Argon` | **Mode:** `Normal` | **Effort:** `High` | **Budget:** `< 60 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Implement **Phase CI-2: GitHub Pages Deployment Workflow & Preview Channel** according to this handoff file.

  0. Do not enable Pages, change repository visibility, or push tags. Those belong to `REL-0` and `7A`.
  1. Add the `_site/` assembly script and the `__EC_PREVIEW__` banner flag; `npm run build` output stays unchanged for the release build.
  2. Add `.github/workflows/pages.yml` per Architectural, with the deploy job skipping cleanly while Pages is disabled.
  3. Add the local smoke test using `scripts/cdp-visual-check.mjs` on-demand Chrome against `_site/` on `127.0.0.1`, for `/` and `/preview/`.
  4. Add the README "Try it in your browser" section (links marked as available from v2.0).
  5. Run `npm run typecheck && npm test && npm run build && npm run ladder:validate`, the smoke test, and one `workflow_dispatch` run (record its URL with `npm run ladder note CI-2`). Commit, then `npm run ladder done CI-2`.
  ```
* **Missing Information / TODOs:**
  * **Checkpoint `CI-2-1`:** Code-fit after `TOOLS-2`: confirm the `cdp-visual-check` on-demand Chrome API and every file `index.html` references.
