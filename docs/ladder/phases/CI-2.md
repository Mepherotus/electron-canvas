## Phase `CI-2`: GitHub Pages Deployment Workflow & Preview Channel

* **Phase ID:** `CI-2`
* **Status:** DONE
* **Release:** v2.0
* **Roadmap:** Hosted GitHub Pages web app with stable release and live preview channels
* **Depends On (Upstream):** `TOOLS-2`
* **Depended On By (Downstream):** `REL-0`
* **Functional Description:**
  * **Goal (operator-approved `1A` [no `lessons/`], `2B`, `3A`, `4B + 4C`, 2026-12-23):** Provide a CI-gated, static GitHub Pages deployment pipeline assembling a dual-channel `_site/` artifact (stable release at `/`, development preview at `/preview/` with a build-staged banner, isolated preview `localStorage` keys, and commit SHA metadata), verified locally against `127.0.0.1` via on-demand Intel Chrome CDP smoke testing, with **zero edits to `src/` or tracked `index.html`** (`Mutation Regression: none`, zero Dawn/RTX GPU test runs).
  * **Nothing is published by this phase:** GitHub Pages remains disabled until `REL-0` Stage D (the repository is private, and the free plan refused Pages with HTTP 422 on 2026-11-10). Do NOT enable Pages, change repository visibility, push commits, or create/push `v*` tags in this phase.
  * **Deliverables (`1A` + `2B` + `3A`):**
    1. **Dual-channel `_site/` staging & static verification script (`scripts/build-pages.mjs` + `scripts/build-pages.d.mts`, wired as `npm run build:pages`):** Assembles a strictly allowlisted 5-file `_site/` tree (`.nojekyll`, `index.html`, `dist/app.js`, `preview/index.html`, `preview/dist/app.js` — zero `lessons/*.json`, zero `dist/app.js.map`, zero internal/dev directories) using minified ES2022 ESM esbuild output (`src/ui/app.ts` -> `dist/app.js`), isolating `/preview/` `localStorage` keys at bundle time (`electron-canvas-preview:*`, zero `src/` edits), stamping `<meta name="ec-build-sha" content="<sha>" />` and `<link rel="icon" href="data:," />` in `<head>` of both channels and `<div id="ec-preview-banner">Development build — may be unstable</div>` (plus fixed-overlay top-offset preview `<style>`) strictly in `preview/index.html`, plus a fail-closed `--check` static verifier (`verifyPagesSite`).
    2. **CI-gated GitHub Actions Pages workflow (`.github/workflows/pages.yml` + `tags: ['v*']` addition to `.github/workflows/ci.yml`):** Triggers on `workflow_run` after `CI` (`ci` + `gpu-smoke`) succeeds on `push` to `main` or `v*` tags (and on `workflow_dispatch`), checks out `workflow_run.head_sha` (or `github.sha` on `workflow_dispatch`) with `fetch-depth: 0`, guards against superseded `main` runs, runs `npm run build:pages && npm run build:pages -- --check`, uploads `_site/` via `actions/upload-pages-artifact@v3`, probes `GET /repos/${{ github.repository }}/pages` with `pages: read` (`200` -> deploy; `404` -> `::notice::` clean skip; any other status -> `::error::` fail), and runs job-level `concurrency` on `deploy` (`pages: write`, `id-token: write`, `configure-pages@v5`, `deploy-pages@v4`).
    3. **Local pre-deploy Intel Chrome smoke script (`scripts/smoke-pages.mjs` + `scripts/smoke-pages.d.mts`, wired as `npm run smoke:pages`):** Builds into `siteDir`, serves it from a throwaway Node `http.createServer` bound strictly to `127.0.0.1:0` (ephemeral port; never `scripts/serve.js`, never `localhost:8124`, `204` on `/favicon.ico`, `403` on raw or percent-decoded `..` traversal), runs `scripts/cdp-visual-check.mjs` (`runVisualCheck` + `withChromeSession({ adapter: 'intel' })`) and DOM/layout assertions against both `/` (no preview banner, `#top-bar` 44 px, valid `ec-build-sha`) and `/preview/` (visible 26 px `"Development build — may be unstable"` banner above `#top-bar`, `#top-bar` 44 px, valid `ec-build-sha`), tears down both server and Chrome cleanly in `finally`, and asserts `countChromeProcesses(profileFor(session)) === 0`.
    4. **Ignore hygiene & deterministic tests:** Add `_site/` to `.gitignore` and `.graphifyignore`; update `.github/workflows/ci.yml:1` and `docs/AGENT-COMMANDS.md` (`:13` trigger sentence + `build:pages`/`smoke:pages`); add comprehensive unit/contract tests in `tests/scripts/build-pages.test.ts` (including strict pure-TS block-YAML structural validation with zero new npm dependencies) plus `'_site/probe.md'` in `tests/scripts/graph-pipeline.test.ts`; defer the `README.md` `"Try it in your browser"` section and Pages badge to `REL-0` Stage D (`3A`), recording the exact copy and post-push `workflow_dispatch` pass checklist in a 1-hop `ladder note REL-0`.
  * **Exit criteria:** `npm run typecheck`, `npm run headers:audit`, `npm run graph:docs -- --check`, `npm run roadmap -- --check`, `npx tsx scripts/ladder.ts validate --no-clip`, `npm test`, `npm run build`, `npm run build:pages && npm run build:pages -- --check`, local PyYAML parse check on `ci.yml` + `pages.yml`, `npm run smoke:pages` (against `_site/` on `127.0.0.1` via Intel Chrome with `0` surviving Chrome processes), and post-closeout `npm test` all pass with `0` diff lines in `src/` and tracked `index.html`. Live GitHub `workflow_dispatch` verification runs post-push after the operator pushes `main` (pass criteria recorded in the `REL-0` note, since GitHub Actions only allows `workflow_dispatch` once `.github/workflows/pages.yml` exists on the default branch).
* **Architectural / Design Description:**
  * **Live static-asset & security invariants (verified at `HEAD 7496a17`):**
    * Tracked `index.html` (`99,885 B`, 2,901 lines) has `<head>` (`L3`), `html, body` flex-column layout (`L36-45`), fixed `#teacher-drawer:not([hidden]) { top: 44px; }` at `1280..1599 px` (`L339-346`), `.canvas-diff-popover { top: 48px; }` (`L191`), one inline `data:image/svg+xml` select chevron (`L288`), `</head>` (`L1943`), `<body>` (`L1944`), and exactly one external asset reference: `<script type="module" src="./dist/app.js"></script>` (`L2899`). `src/` has zero `fetch()`, zero `SharedArrayBuffer`/`Atomics` (COOP/COEP headers are not needed; GitHub Pages HTTPS satisfies `navigator.gpu`), zero root-absolute `/...` asset paths, subpath-safe share URLs (`src/ui/app.ts:2551`), and `electron-canvas:`-prefixed `localStorage` keys (`src/ui/share.ts:27-28`: `STORAGE_KEY = 'electron-canvas:experiment-state:v2'`, `LAST_PRESET_KEY = 'electron-canvas:last-preset'`).
    * `STAGE1_EXPERIMENTS` is compiled statically into `dist/app.js`; `lessons/*.json` are NOT fetched at runtime and are **excluded** from `_site/` (`1A`). Tracked `package.json` has zero runtime `dependencies`, so `esbuild.build` with `absWorkingDir: worktreeDir` bundles any historical `v*` tag without a separate `npm ci` inside the temporary worktree.
    * `npm run build` (`package.json:19`) stays unchanged. Neither `src/` nor tracked `index.html` is modified (`0` edits, `0` overlap with `docs/audits/UX-1-mutants.json` `X6` in `src/ui/app.ts`, `0` `DOM-INDEX.md` or `tests/ui/*` churn).
  * **`scripts/build-pages.mjs` + `scripts/build-pages.d.mts` contract:**
    * Leading `@module scripts/build-pages.mjs — ...`, `@scope`, `@anti-scope`, `@invariants` (EARS `- ... SHALL ...`), `@see ../index.html`, `@see ../src/ui/app.ts`, `@see ./build-singlefile.mjs` header verified in Step 1 via `auditHeaderSource('scripts/build-pages.mjs', ...)`; **add `@see ../.github/workflows/pages.yml` in Step 2** alongside creating `.github/workflows/pages.yml` so Step 1 Check never hits `SEE-BROKEN`.
    * Exported constants & pure helpers:
      * `DEFAULT_PAGES_OUT_DIR = '_site'`, `PREVIEW_BANNER_ID = 'ec-preview-banner'`, `PREVIEW_BANNER_STYLE_ID = 'ec-preview-banner-style'`, `PREVIEW_BANNER_TEXT = 'Development build — may be unstable'`, `BUILD_SHA_META_NAME = 'ec-build-sha'`, `STABLE_STORAGE_KEY = 'electron-canvas:experiment-state:v2'`, `STABLE_LAST_PRESET_KEY = 'electron-canvas:last-preset'`, `PREVIEW_STORAGE_KEY = 'electron-canvas-preview:experiment-state:v2'`, `PREVIEW_LAST_PRESET_KEY = 'electron-canvas-preview:last-preset'`, `STABLE_RELEASE_TAG_RE = /^v(\d+)\.(\d+)\.(\d+)$/`, `ALLOWED_SITE_FILES = Object.freeze(['.nojekyll', 'index.html', 'dist/app.js', 'preview/index.html', 'preview/dist/app.js'])`.
      * `parseBuildPagesArgs(argv = [])`: supports `--out-dir <dir>` (default `DEFAULT_PAGES_OUT_DIR`) and `--check` (verify existing site dir without rebuilding); throws on unknown flags or missing `--out-dir` value.
      * `createPreviewStoragePlugin()`: esbuild plugin for the `/preview/` channel ONLY (never applied to the stable root `/` channel) with `onLoad({ filter: /[\\/]src[\\/]ui[\\/]share\.ts$/ })` that reads `args.path`, verifies `STABLE_STORAGE_KEY` and `STABLE_LAST_PRESET_KEY` each occur **exactly once** (throwing an `Error` otherwise — fail-closed), replaces them in memory with `PREVIEW_STORAGE_KEY` and `PREVIEW_LAST_PRESET_KEY`, and returns `{ contents, loader: 'ts' }`. Zero edits to `src/` on disk; completely isolates `/preview/` browser `localStorage` from stable `/` on the shared `mepherotus.github.io` origin.
      * `injectPagesHtml(templateHtml, { sha, preview })`:
        * Validates `sha` matches `/^[0-9a-f]{7,40}$/i`; throws otherwise.
        * Validates `templateHtml` contains exactly one `</head>` (case-insensitive), one `<body>` (case-insensitive), and one `<script type="module" src="./dist/app.js"></script>` (case-insensitive); throws if missing/duplicated or if `name="ec-build-sha"`, `id="ec-preview-banner"`, or `id="ec-preview-banner-style"` is already present.
        * Uses function replacers (`() => ...`, never raw string replacement with `$` hazards) to inject immediately before `</head>`:
          ```html
            <meta name="ec-build-sha" content="<sha>" />
            <link rel="icon" href="data:," />
          ```
          and when `preview === true`, also injects immediately before `</head>`:
          ```html
            <style id="ec-preview-banner-style">#ec-preview-banner{height:26px;line-height:26px;padding:0 12px;flex-shrink:0;background:#92400E;color:#FEF3C7;border-bottom:1px solid #F59E0B;font-size:0.78rem;font-weight:600;text-align:center;z-index:25;}.canvas-diff-popover{top:74px;}@media (min-width:1280px) and (max-width:1599px){#teacher-drawer:not([hidden]){top:70px;}}</style>
          ```
          and immediately after `<body>`:
          ```html
            <div id="ec-preview-banner" role="status">Development build — may be unstable</div>
          ```
          (`index.html:36-45` uses `html, body { height: 100vh; display: flex; flex-direction: column; overflow: hidden; }` with `#top-bar { height: 44px; flex-shrink: 0; }` and `#workspace-shell { flex: 1; min-height: 0; }`, while the injected style offsets fixed overlays `#teacher-drawer` [`44 + 26 = 70px`] and `.canvas-diff-popover` [`48 + 26 = 74px`] so neither overlaps `#top-bar`, `#boot-loading-overlay` `z-index: 90`, or `#webgpu-fallback` `z-index: 100`.)
      * `selectLatestStableTag(tags)`: pure helper filtering `tags` strictly to `STABLE_RELEASE_TAG_RE` (`/^v(\d+)\.(\d+)\.(\d+)$/`, rejecting pre-releases such as `v10.0.1-rc1` and stray `v*` tags) and sorting numerically by `(major, minor, patch)` descending, returning the highest tag string or `null`.
      * `resolveLatestReleaseTag(root)`: lists tags via `git --no-optional-locks tag -l 'v*'`, picks `tag = selectLatestStableTag(lines)`, and when non-null dereferences annotated or lightweight tags via `git --no-optional-locks rev-parse --verify "${tag}^{commit}"` and `--short=7 "${tag}^{commit}"`, returning `{ tag, commitSha, shortSha }` (or `null` when no stable tag exists).
      * `buildPagesSite(options = {})`: accepts injectable seams with explicit contracts:
        * `root?: string` (default `REPO_ROOT`), `outDir?: string` (default `DEFAULT_PAGES_OUT_DIR`), `entryPoint?: string` (default `'src/ui/app.ts'`, resolved relative to each channel's build dir), `htmlPath?: string` (default `'index.html'`, resolved relative to each channel's build dir).
        * `esbuildBuild?: (opts: BuildOptions) => Promise<BuildResult>` (default `esbuild.build`).
        * `resolveHeadSha?: (root: string) => { commitSha: string; shortSha: string }` (default `git --no-optional-locks rev-parse HEAD` / `--short=7 HEAD`).
        * `resolveReleaseTag?: (root: string) => { tag: string; commitSha: string; shortSha: string } | null` (default `resolveLatestReleaseTag`).
        * `checkoutTagWorktree?: (root: string, commitSha: string) => { dir: string; cleanup(): void }` (default creates `mkdtempSync(path.join(os.tmpdir(), 'ec-pages-tag-'))`, runs `git --no-optional-locks -c core.hooksPath=/dev/null worktree add --detach <dir> <commitSha>` so `post-checkout` never spawns a background graphify rebuild, and `cleanup()` runs `git --no-optional-locks worktree remove --force <dir>` + `fs.rmSync(tmpBase, { recursive: true, force: true })`).
        * Safety guard: refuses to delete/write if resolved `outDirAbs` equals `root`, filesystem root `/`, or `path.resolve(root, 'src')`.
        * Cleans `outDirAbs` and writes `.nojekyll` (`''`).
        * **Preview channel (`_site/preview/`):** bundles `entryPoint` from `root` via `esbuildBuild({ absWorkingDir: root, entryPoints: [entryPoint], bundle: true, format: 'esm', minify: true, target: 'es2022', plugins: [createPreviewStoragePlugin()], outfile: path.join(outDirAbs, 'preview', 'dist', 'app.js') })` and writes `preview/index.html` via `injectPagesHtml(rootHtml, { sha: head.shortSha, preview: true })`.
        * **Release root channel (`_site/`):**
          * When `releaseTag === null` (`0` stable tags exist before `7A` tags `v2.0.0`) OR `releaseTag.commitSha === head.commitSha`: bundles `entryPoint` from `root` **without** `createPreviewStoragePlugin()` into `dist/app.js` (no worktree needed) and writes `index.html` via `injectPagesHtml(rootHtml, { sha: head.shortSha, preview: false })` (`rootSource: releaseTag ? releaseTag.tag : 'HEAD'`).
          * When `releaseTag !== null && releaseTag.commitSha !== head.commitSha`: acquires `const wt = checkoutTagWorktree(root, releaseTag.commitSha)` inside `try { ... } finally { wt.cleanup(); }`, bundles `entryPoint` from `wt.dir` **without** `createPreviewStoragePlugin()` into `dist/app.js`, reads `path.resolve(wt.dir, htmlPath)`, and writes `index.html` via `injectPagesHtml(tagHtml, { sha: releaseTag.shortSha, preview: false })` (`rootSource: releaseTag.tag`).
        * Runs `verifyPagesSite(outDirAbs)` before returning `{ ok: true, outDir, rootSource, rootSha, previewSha, files }`.
      * `verifyPagesSite(siteDir)`: fail-closed static validator checking:
        1. Recursive file list (POSIX-normalized) matches `ALLOWED_SITE_FILES` **exact set** — fails on any missing file OR any extra file/directory (`lessons/`, `dist/app.js.map`, `.agent/`, `docs/`, `scripts/`, `src/`, `tests/`, `.server-info.json`, etc.).
        2. Every file except `.nojekyll` has byte size `> 0`.
        3. For both `index.html` (root) and `preview/index.html` (preview): strip inline `<script\b(?![^>]*\bsrc\s*=)[^>]*>[\s\S]*?<\/script>` and `<style\b[^>]*>[\s\S]*?<\/style>` before scanning tags; assert every `<script ... src="...">`, `<link ... href="...">`, `<img ... src="...">`, `<a ... href="...">` whose value is not `#...`, `data:...`, `http://...`, `https://...`, or `mailto:...`: (a) does NOT start with `/` (zero root-absolute asset URLs), and (b) resolves inside `siteDir` to an existing file on disk.
        4. Assert both HTML files contain `<link rel="icon" href="data:," />` (or `href="data:,"`) and `<meta name="ec-build-sha" content="<hex-sha>"` matching `/^[0-9a-f]{7,40}$/i`.
        5. Assert root `index.html` contains **none** of `id="ec-preview-banner"`, `id="ec-preview-banner-style"`, or `PREVIEW_BANNER_TEXT`.
        6. Assert `preview/index.html` contains **all three** of `id="ec-preview-banner"`, `id="ec-preview-banner-style"`, and `PREVIEW_BANNER_TEXT`.
        7. Storage-namespace parity check: when `dist/app.js` contains `STABLE_STORAGE_KEY`, assert `preview/dist/app.js` contains `PREVIEW_STORAGE_KEY` and `PREVIEW_LAST_PRESET_KEY` and does **not** contain `STABLE_STORAGE_KEY` or `STABLE_LAST_PRESET_KEY`.
        * Returns `{ ok: true, files, rootSha, previewSha }` on pass, or throws an `Error` listing every violation on fail.
      * `runCli(argv = process.argv.slice(2), options = {})`: runs `verifyPagesSite` when `--check`, else `buildPagesSite`; prints single-line JSON to `stdout` and returns `0` (or prints `[build:pages] ...` to `stderr` and returns `1`). Guarded by `isMain`.
  * **`.github/workflows/ci.yml` & `.github/workflows/pages.yml` contract (`2B`):**
    * **`.github/workflows/ci.yml`:** update line 1 comment to `# Continuous Integration on push to main, release tags (v*), and pull requests.`; keep `name: CI` unchanged; under `on.push` (`L10-11`), add `tags: ['v*']` alongside `branches: [main]`. Keep every job, step, and `pull_request:` unchanged.
    * **`.github/workflows/pages.yml` (exact block-style YAML — NEVER use unquoted `${{ }}` inside flow mappings `{ ... }`):**
      ```yaml
      name: Deploy GitHub Pages

      on:
        workflow_run:
          workflows:
            - CI
          types:
            - completed
        workflow_dispatch:

      permissions:
        contents: read

      jobs:
        build:
          name: Build & Verify GitHub Pages Artifact
          runs-on: ubuntu-latest
          timeout-minutes: 15
          permissions:
            contents: read
            pages: read
          if: >-
            github.event_name == 'workflow_dispatch' ||
            (github.event_name == 'workflow_run' &&
             github.event.workflow_run.conclusion == 'success' &&
             github.event.workflow_run.event == 'push' &&
             github.event.workflow_run.head_repository.full_name == github.repository &&
             (github.event.workflow_run.head_branch == 'main' ||
              startsWith(github.event.workflow_run.head_branch, 'v')))
          outputs:
            pages_enabled: ${{ steps.check-pages.outputs.enabled }}
            deploy_allowed: ${{ steps.check-freshness.outputs.allowed }}
          steps:
            - name: Checkout repository
              uses: actions/checkout@v4
              with:
                ref: ${{ github.event_name == 'workflow_run' && github.event.workflow_run.head_sha || github.sha }}
                fetch-depth: 0

            - name: Check branch freshness (prevent superseded preview overwrite)
              id: check-freshness
              env:
                EVENT_NAME: ${{ github.event_name }}
                HEAD_BRANCH: ${{ github.event.workflow_run.head_branch }}
                HEAD_SHA: ${{ github.event.workflow_run.head_sha }}
              run: |
                if [ "$EVENT_NAME" = "workflow_run" ] && [ "$HEAD_BRANCH" = "main" ]; then
                  MAIN_TIP="$(git --no-optional-locks rev-parse refs/remotes/origin/main)"
                  if [ "$HEAD_SHA" != "$MAIN_TIP" ]; then
                    echo "::notice::Superseded by newer origin/main (${MAIN_TIP} != ${HEAD_SHA}); skipping stale preview build and deploy."
                    echo "allowed=false" >> "$GITHUB_OUTPUT"
                    exit 0
                  fi
                fi
                echo "allowed=true" >> "$GITHUB_OUTPUT"

            - name: Setup Node.js 24.x
              if: steps.check-freshness.outputs.allowed == 'true'
              uses: actions/setup-node@v4
              with:
                node-version: 24.x
                cache: npm

            - name: Install dependencies
              if: steps.check-freshness.outputs.allowed == 'true'
              run: npm ci

            - name: Build & verify Pages site (_site/)
              if: steps.check-freshness.outputs.allowed == 'true'
              run: npm run build:pages && npm run build:pages -- --check

            - name: Check whether GitHub Pages is enabled
              id: check-pages
              if: steps.check-freshness.outputs.allowed == 'true'
              env:
                GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}
              run: |
                CODE="$(curl -sS -o /dev/null -w '%{http_code}' \
                  -H 'Accept: application/vnd.github+json' \
                  -H "Authorization: Bearer $GH_TOKEN" \
                  -H 'X-GitHub-Api-Version: 2022-11-28' \
                  "https://api.github.com/repos/${GITHUB_REPOSITORY}/pages")"
                if [ "$CODE" = "200" ]; then
                  echo "enabled=true" >> "$GITHUB_OUTPUT"
                elif [ "$CODE" = "404" ]; then
                  echo "::notice::GitHub Pages is not enabled for ${GITHUB_REPOSITORY} (HTTP 404); skipping deploy (expected until REL-0)."
                  echo "enabled=false" >> "$GITHUB_OUTPUT"
                else
                  echo "::error::Unexpected GitHub Pages API status HTTP ${CODE} for ${GITHUB_REPOSITORY}"
                  exit 1
                fi

            - name: Upload Pages artifact
              if: steps.check-freshness.outputs.allowed == 'true'
              uses: actions/upload-pages-artifact@v3
              with:
                path: _site

        deploy:
          name: Deploy to GitHub Pages
          needs: build
          if: needs.build.outputs.pages_enabled == 'true' && needs.build.outputs.deploy_allowed == 'true'
          runs-on: ubuntu-latest
          timeout-minutes: 10
          concurrency:
            group: pages
            cancel-in-progress: false
          permissions:
            pages: write
            id-token: write
          environment:
            name: github-pages
            url: ${{ steps.deployment.outputs.page_url }}
          steps:
            - name: Setup Pages
              uses: actions/configure-pages@v5

            - name: Deploy to GitHub Pages
              id: deployment
              uses: actions/deploy-pages@v4
      ```
      *(Notes: `concurrency` lives on `deploy` so skipped PR-triggered `workflow_run` invocations never join the `pages` group or evict a queued real deploy; `on.workflow_run` intentionally omits `branches:` so `v*` tag pushes are never dropped; `check-freshness` prevents late `main` CI runs from overwriting `/preview/` with an older commit; tagging `vX.Y.Z` on `main` keeps `/` and `/preview/` synced on the CI-verified commit.)*
  * **`scripts/smoke-pages.mjs` + `scripts/smoke-pages.d.mts` contract (`npm run smoke:pages`):**
    * Leading `@module scripts/smoke-pages.mjs — ...`, `@scope`, `@anti-scope`, `@invariants`, `@see ./build-pages.mjs`, `@see ./cdp-visual-check.mjs`, `@see ./gpu-session.mjs` header verified via `auditHeaderSource`.
    * Exported helpers & exact return shapes:
      * `parseSmokePagesArgs(argv = [])`: supports `--site-dir <dir>` (default `_site`), `--out <dir>` (default `artifacts/visual/pages-smoke`), `--skip-build`, `--timeout-ms <ms>` (default `20000`), `--session <intel|nvidia>` (default `intel`).
      * `startStaticSiteServer(siteDir)`: creates a Node `http.createServer` listening strictly on `127.0.0.1`, port `0` (never `scripts/serve.js`, never `8124`). Checks raw `req.url` pathname BEFORE URL normalization: splits off `?query`, decodes percent-encoding (rejecting malformed `%` escapes with `400`), rejects any raw or decoded `..` path segment (`/(?:^|[\\/])\.\.(?:[\\/]|$)/`) or backslash or resolved path outside `path.resolve(siteDir)` with `403`. Returns `204 No Content` on `/favicon.ico`, maps `/` -> `index.html`, `/preview` -> `302` (`Location: /preview/`), `/preview/` -> `preview/index.html`, serves `.html` (`text/html; charset=utf-8`), `.js`/`.mjs` (`application/javascript; charset=utf-8`), `.json` (`application/json; charset=utf-8`), and `404` otherwise. Returns `{ url, port, close() }` where `url` strictly ends with `'/'` (`http://127.0.0.1:${port}/`).
      * `checkPagesRouteDom({ url, cdp, expectPreviewBanner, expectedSha, timeoutMs }, transport = createDefaultTransport())`: validates `assertLoopback127`, opens `PUT ${cdpBase}/json/new?about:blank`, activates tab, clears origin storage on `about:blank`, enables `Runtime`/`Log`/`Page`, sets desktop viewport (`1280x720`), navigates to `url`, awaits `waitForAppReady`, evaluates `{ bannerPresent, bannerVisible, bannerText, bannerRect, topBarRect, buildSha, appReady, fallbackDisplay }`, collects console/runtime/log errors, checks `appReady === true`, `fallbackDisplay === 'none'`, `topBarRect.height` in `[43, 45]`, `buildSha` matching `/^[0-9a-f]{7,40}$/i` (and `expectedSha` when provided), and `bannerPresent === expectPreviewBanner` (plus when `expectPreviewBanner === true`: `bannerVisible === true`, `bannerText.includes(PREVIEW_BANNER_TEXT)`, `bannerRect.height` in `[25, 27]`, and `topBarRect.top >= bannerRect.bottom - 0.5`), always closes session + tab in `finally`, and returns `{ ok, url, bannerPresent, bannerVisible, bannerText, buildSha, topBarHeight, bannerHeight, errors }`.
      * `runPagesSmoke(options = {}, deps = {})`: resolves `siteDir` (default `_site`); unless `skipBuild`, calls `buildPagesSite({ outDir: siteDir })` (injectable via `deps.buildPagesSite`); ALWAYS calls `const verified = verifyPagesSite(siteDir)` (injectable via `deps.verifyPagesSite`) and reads `expectedSha` from `verified.rootSha` and `verified.previewSha` (works identically with and without `--skip-build`!); starts `startStaticSiteServer(siteDir)`, runs inside `withChromeSession({ adapter: session })` (injectable via `deps.withChromeSession`):
        * For both `{ route: '/', label: 'pages-root', expectPreviewBanner: false, expectedSha: verified.rootSha }` and `{ route: '/preview/', label: 'pages-preview', expectPreviewBanner: true, expectedSha: verified.previewSha }`: runs `runVisualCheck({ url: `${server.url}${route.slice(1)}`, cdp: cdpBase, outDir, label, viewports: [{ width: 1280, height: 720 }], timeoutMs, auditLayout: false })` AND `checkPagesRouteDom(...)`.
        * Closes static server in `finally`; AFTER `withChromeSession` returns, calls `const survivingChrome = await countChromeProcesses(profileFor(session))` (injectable via `deps.countChromeProcesses`, default `countChromeProcesses` from `./gpu-session.mjs`) and adds an error if `survivingChrome > 0`.
        * Returns `{ ok, siteDir, survivingChrome, routes, errors }`.
      * `runCli(argv = process.argv.slice(2), deps = {})` guarded by `isMain` (exits `0` iff `result.ok === true`, printing JSON summary).
  * **Wiring, Ignores & Tests (`package.json`, `.gitignore`, `.graphifyignore`, `docs/AGENT-COMMANDS.md`, `tests/scripts/`):**
    * `package.json`: add `"build:pages": "node scripts/build-pages.mjs"` and `"smoke:pages": "node scripts/smoke-pages.mjs"`; keep `devDependencies` unchanged (`0` new npm packages).
    * `.gitignore`: add `_site/` under `# Build output` (`L7-11`).
    * `.graphifyignore`: add `_site/` under `# Build output, caches and local state` (`L32-44`).
    * `docs/AGENT-COMMANDS.md`: update `:13` CI trigger sentence (`on push to main, v* release tags, and pull requests`) and document `npm run build:pages [-- --check]` and `npm run smoke:pages` alongside `build:single`.
    * `tests/scripts/graph-pipeline.test.ts`: add `'_site/probe.md'` (which is NOT ignored by `*.html`/`*.js`/`dist/`, so the test genuinely fails if `_site/` is absent from `.graphifyignore`) alongside `'_site/index.html'` to `skipped` in `isRelevant` (`L868-874`).
    * `tests/scripts/build-pages.test.ts` (new, pure Node / zero real Chrome / zero new npm dependencies):
      1. Header audits via `auditHeaderSource` for `scripts/build-pages.mjs` (Step 1: 3 existing `@see` targets; Step 2: adds `@see ../.github/workflows/pages.yml`) and `scripts/smoke-pages.mjs` (`0` findings).
      2. `parseBuildPagesArgs`, `parseSmokePagesArgs`, and `selectLatestStableTag` tests (`['v2.0.0', 'v10.0.0', 'v10.0.1-rc1', 'v-scratch']` -> `'v10.0.0'`; empty -> `null`).
      3. `injectPagesHtml` tests: valid root (`ec-build-sha` + `data:,` favicon, NO `#ec-preview-banner` or `#ec-preview-banner-style`) vs preview (adds `#ec-preview-banner-style` + `#ec-preview-banner` with `PREVIEW_BANNER_TEXT`), `$&`/`$$` function-replacer safety, fail-closed on missing `</head>`/`<body>`/`./dist/app.js`, invalid SHA, or double-injection.
      4. `buildPagesSite` & `verifyPagesSite` in disposable temp git repos reusing `makeTmpRepo` (`tests/scripts/helpers/tmpRepo.ts`) with explicit `-c user.email=test@example.invalid -c user.name=test -c core.hooksPath=/dev/null` on every `git commit` and `git tag -a`:
         * **Case A (`0` `v*` tags):** falls back cleanly to `HEAD` for root `/` (no banner, stable `STORAGE_KEY`) and `/preview/` (banner + isolated `PREVIEW_STORAGE_KEY`); exact 5-file allowlist passes `verifyPagesSite`.
         * **Case B (latest stable `v*` tag == `HEAD`):** reuses `HEAD` without creating a worktree (`checkoutTagWorktree` not invoked); `rootSource === 'v2.0.0'`, `rootSha === previewSha`, distinct storage keys across `/` and `/preview/`.
         * **Case C (annotated tag `git tag -a v1.0.0 -m "v1"` != `HEAD`, plus `v2.0.0-rc1` ignored):** builds `v1.0.0` in a detached `-c core.hooksPath=/dev/null` worktree for `/` and `HEAD` for `/preview/`, stamps distinct `rootSha !== previewSha`, and verifies `git worktree list --porcelain` has only 1 worktree (zero leaked temp worktrees).
         * **Fail-closed `verifyPagesSite` rejections:** extra leaked file (`lessons/index.json`, `dist/app.js.map`, `.agent/leak.txt`), missing file (`dist/app.js`), root-absolute `/dist/app.js` or `/lessons/x.json`, missing `ec-build-sha` or favicon, preview banner/style leaked into root `index.html`, preview banner/style missing from `preview/index.html`, or un-namespaced `STABLE_STORAGE_KEY` leaked into `preview/dist/app.js`.
      5. `startStaticSiteServer` + mocked `checkPagesRouteDom` / `runPagesSmoke`: real `127.0.0.1:0` HTTP checks (`200` on `/`, `/dist/app.js`, `/preview/`, `/preview/dist/app.js`; `302` on `/preview`; `204` on `/favicon.ico`; `403` on raw `http.request({ host: '127.0.0.1', port, path: '/..%2f..%2fpackage.json' })`; `404` on unknown path) + mocked CDP transport verifying `/` banner-absent & `#top-bar` 44 px, `/preview/` banner-visible 26 px & `#top-bar` 44 px, `--skip-build` reading SHAs from `verifyPagesSite(siteDir)`, `countChromeProcesses` > 0 failure, and fail-closed on wrong/missing banner.
      6. Strict pure-TS workflow YAML parser + contract test on `.github/workflows/ci.yml` and `.github/workflows/pages.yml` (zero new npm dependencies): includes a strict block-YAML parser/validator inside `tests/scripts/build-pages.test.ts` that parses mappings, sequences, inline arrays, and `|`/`>-` block scalars while failing closed on tabs, bad indentation, duplicate mapping keys, or ANY flow-mapping `{` containing `${{` (verified with a negative test rejecting `outputs: { pages_enabled: ${{ steps.x.outputs.y }} }`). Asserts on parsed ASTs: `ci.yml` (`name === 'CI'`, `on.push.branches` includes `'main'`, `on.push.tags` includes `'v*'`); `pages.yml` (`on.workflow_run.workflows` includes `'CI'`, `on.workflow_run.types` includes `'completed'`, `'branches' in on.workflow_run === false`, `'workflow_dispatch' in on === true`, `jobs.build.permissions` equals `{ contents: 'read', pages: 'read' }`, `jobs.build.if` enforces `head_repository.full_name == github.repository`, `event == 'push'`, and `main`/`v*`, `jobs.build.steps` includes `fetch-depth: 0`, `check-freshness`, `check-pages` with all 3 HTTP branches `200`, `404` notice, and `else` `::error::` + `exit 1`, and `actions/upload-pages-artifact@v3` targeting `_site`; `jobs.deploy.needs === 'build'`, `jobs.deploy.concurrency` equals `{ group: 'pages', 'cancel-in-progress': false }`, `jobs.deploy.permissions` equals `{ pages: 'write', 'id-token': 'write' }`, `jobs.deploy.environment.name === 'github-pages'`, `actions/configure-pages@v5`, `actions/deploy-pages@v4`).
* **Prompt Metadata:**
  * **Model:** `DeepSeek 4.1 Flash` | **Mode:** `Normal` | **Effort:** `Max` | **Budget:** `< 90 tasks`
* **Prompt for the Implementation Agent:**
  ```markdown
  Using this handoff file, implement **Phase CI-2: GitHub Pages Deployment Workflow & Preview Channel**.

  **Scope & Firewall Rules:** Zero edits to `src/` or tracked `index.html` (`Mutation Regression: none`, zero Dawn/RTX GPU test runs, zero new npm dependencies). Do NOT enable GitHub Pages, change repository visibility, push to remote, or create/push `v*` tags (those belong to `REL-0` / `7A`). Do NOT edit any file under `docs/ladder/` directly — change ladder state strictly via `npx tsx scripts/ladder.ts note REL-0 ...` (1-hop dependent) and `npx tsx scripts/ladder.ts done CI-2 --no-clip`. Do NOT edit `README.md` hand prose (`3A` defers the `"Try it in your browser"` section to `REL-0`; only `npm run roadmap` updates the `<!-- roadmap:start -->` block after `done CI-2`). Write all scratch logs strictly to `/tmp/ec-ci2-*` and never pipe test output through `| tail`.

  1. **Step 1 — Staging Script (`scripts/build-pages.mjs`), Ignores, `package.json` & Unit Tests:**
     - Implement `scripts/build-pages.mjs` + companion TypeScript declarations `scripts/build-pages.d.mts` per Architectural (`DEFAULT_PAGES_OUT_DIR`, `PREVIEW_BANNER_ID`, `PREVIEW_BANNER_STYLE_ID`, `PREVIEW_BANNER_TEXT`, `BUILD_SHA_META_NAME`, `STABLE_STORAGE_KEY`, `STABLE_LAST_PRESET_KEY`, `PREVIEW_STORAGE_KEY`, `PREVIEW_LAST_PRESET_KEY`, `STABLE_RELEASE_TAG_RE`, `ALLOWED_SITE_FILES`, `parseBuildPagesArgs`, `createPreviewStoragePlugin`, `injectPagesHtml`, `selectLatestStableTag`, `resolveLatestReleaseTag` dereferencing `${tag}^{commit}`, `buildPagesSite` with `0`-tag fallback + `HEAD`-reuse + `-c core.hooksPath=/dev/null` detached temporary `git worktree` teardown in `finally`, fail-closed `verifyPagesSite`, and `runCli` supporting `--check`). Keep `@see` in Step 1 limited to existing files (`../index.html`, `../src/ui/app.ts`, `./build-singlefile.mjs`); add `@see ../.github/workflows/pages.yml` in Step 2.
     - Wire `"build:pages": "node scripts/build-pages.mjs"` and `"smoke:pages": "node scripts/smoke-pages.mjs"` in `package.json` (keeping `"build"` and `"devDependencies"` unchanged).
     - Add `_site/` to `.gitignore` and `.graphifyignore`; add `'_site/probe.md'` and `'_site/index.html'` to `skipped` in `tests/scripts/graph-pipeline.test.ts`.
     - Create `tests/scripts/build-pages.test.ts` covering `@module` header audit (`auditHeaderSource`), CLI parsing, `selectLatestStableTag` (`v2.0.0`, `v10.0.0`, `v10.0.1-rc1`, `v-scratch`), `injectPagesHtml`, disposable temp git repo tests reusing `makeTmpRepo` (`tests/scripts/helpers/tmpRepo.ts`) with explicit `-c user.email`/`user.name`/`core.hooksPath=/dev/null` for all 3 tag states (`0` tags, tag == `HEAD`, annotated tag != `HEAD` with zero leaked worktrees + preview `localStorage` isolation), and all fail-closed `verifyPagesSite` checks.
     - **Step 1 Check:** `npm run typecheck && npm test` (log to `/tmp/ec-ci2-step1.log`).

  2. **Step 2 — CI/Pages Workflows, Local Smoke Script (`scripts/smoke-pages.mjs`), Docs & Workflow Tests:**
     - Update `.github/workflows/ci.yml`: update line 1 comment for `v*` release tags and add `tags: ['v*']` under `on.push` alongside `branches: [main]` (keeping all jobs and steps unchanged).
     - Create `.github/workflows/pages.yml` matching the exact block-style YAML in Architectural (zero flow-mapping `${{ }}`, `workflow_run` on `CI` `completed` with NO `branches:` filter + `workflow_dispatch`, fork-safe guard, `fetch-depth: 0`, `check-freshness`, 3-branch `check-pages` `200`/`404`/`else exit 1`, `actions/upload-pages-artifact@v3` on `_site`, job-level `concurrency` + `pages: write`/`id-token: write` + `configure-pages@v5` + `deploy-pages@v4` on `deploy`), and add `@see ../.github/workflows/pages.yml` to `scripts/build-pages.mjs`.
     - Implement `scripts/smoke-pages.mjs` + companion `scripts/smoke-pages.d.mts` per Architectural (`parseSmokePagesArgs`, `startStaticSiteServer` on `127.0.0.1:0` with `204` on `/favicon.ico` and `403` on raw/percent-decoded `..` traversal, `checkPagesRouteDom` asserting `#top-bar` 44 px and `/preview/` 26 px banner geometry, `runPagesSmoke` building into `siteDir`, reading SHAs from `verifyPagesSite(siteDir)`, running `withChromeSession({ adapter: 'intel' })` + `runVisualCheck`, and asserting `countChromeProcesses(profileFor(session)) === 0`, plus `runCli`).
     - Extend `tests/scripts/build-pages.test.ts` with `scripts/smoke-pages.mjs` header audit, real `127.0.0.1:0` static-server tests (including raw `http.request({ path: '/..%2f..%2fpackage.json' })` -> `403`), mocked CDP `checkPagesRouteDom`/`runPagesSmoke` tests (including `--skip-build` and `survivingChrome > 0` failure), and the strict pure-TS block-YAML parser + AST contract assertions on `.github/workflows/ci.yml` and `.github/workflows/pages.yml` (plus negative test rejecting `{ pages_enabled: ${{ ... }} }`).
     - Update `docs/AGENT-COMMANDS.md` (`:13` CI trigger sentence + `npm run build:pages [-- --check]` and `npm run smoke:pages` docs).
     - **Step 2 Check:** `npm run typecheck && npm test` (log to `/tmp/ec-ci2-step2.log`).

  3. **Step 3 — Full Verification Gate, Live Local Intel Chrome Smoke & Closeout Commit:**
     - Run full static, unit, and PyYAML verification gate (log to `/tmp/ec-ci2-gate.log`):
       `npm run typecheck && npm run headers:audit && npm run graph:docs -- --check && npm run roadmap -- --check && npx tsx scripts/ladder.ts validate --no-clip && npm test && npm run build && npm run build:pages && npm run build:pages -- --check && python3 -c "import yaml; yaml.safe_load(open('.github/workflows/ci.yml')); yaml.safe_load(open('.github/workflows/pages.yml')); print('PYYAML_OK')"`.
     - Run live local pre-deploy smoke on Intel Chrome (log to `/tmp/ec-ci2-smoke.log`):
       `npm run smoke:pages` — verify exit `0`, both `/` (no banner, `#top-bar` 44 px, valid `ec-build-sha`, `dataset.appReady === '1'`, `#webgpu-fallback` hidden, `0` console errors) and `/preview/` (visible 26 px `"Development build — may be unstable"` banner, `#top-bar` 44 px, valid `ec-build-sha`, `dataset.appReady === '1'`, `#webgpu-fallback` hidden, `0` console errors) pass, and `survivingChrome === 0` (`countChromeProcesses(profileFor('intel')) === 0`).
     - Confirm `git --no-optional-locks diff HEAD -- src/ index.html` is completely empty (`0` lines).
     - **Miss Policy:** If ANY test, build, static check, YAML parse check, Intel Chrome smoke check, or header audit fails, or if `src/` or tracked `index.html` has any diff -> record the exact failure via `npx tsx scripts/ladder.ts note CI-2 "..." --no-clip`, append friction to `docs/logs/WORKER-LOG.md`, run `npx tsx scripts/ladder.ts status-set CI-2 BLOCKED --no-clip`, and STOP without committing.
     - On 100% green gate:
       1. Append 1-hop downstream handoff note to `REL-0`: `npx tsx scripts/ladder.ts note REL-0 "CI-2 DONE: scripts/build-pages.mjs stages 5-file _site/ (.nojekyll, index.html, dist/app.js, preview/index.html, preview/dist/app.js) with <meta name=\"ec-build-sha\" content=\"<sha>\" /> (readable by REL-0 #agpl-source-notice), build-staged #ec-preview-banner + fixed-overlay offset CSS strictly on /preview/, and bundle-isolated electron-canvas-preview:* localStorage keys on /preview/ (0 src/ or tracked index.html edits). .github/workflows/pages.yml gates on CI workflow_run (main + v* tags) + workflow_dispatch with check-freshness and 3-branch check-pages (200 deploy / 404 notice skip / other error). Post-push workflow_dispatch verification checklist (after pushing main): (1) build job green; (2) artifact 'github-pages' uploaded; (3) check-pages notice logs HTTP 404; (4) deploy job skipped cleanly. Deferred README 'Try it in your browser' copy for REL-0 Stage D: Live app https://mepherotus.github.io/electron-canvas/ (stable) and https://mepherotus.github.io/electron-canvas/preview/ (dev preview) — requires WebGPU browser (Chrome/Edge 113+, Safari 18+, Firefox Nightly)." --no-clip`.
       2. Append friction entry to `docs/logs/WORKER-LOG.md`.
       3. Mark `CI-2` `DONE`: `npx tsx scripts/ladder.ts done CI-2 --no-clip`.
       4. Refresh generated roadmap & run post-closeout verification (re-running `npm test` after ladder edits since `tests/scripts/repo-tools.test.ts` reads `docs/ladder/phases/REL-0.md`, log to `/tmp/ec-ci2-post-test.log`): `npm run roadmap && npm run roadmap -- --check && npm run graph:docs -- --check && npx tsx scripts/ladder.ts validate --no-clip && npm test` (confirming `48 of 56 phases done`, `25/31` user-facing features, `v2.0: 25/27 done`; apply Miss Policy on any failure).
       5. Run `npm run graph:semantic` (confirm `finalized` or `ast-only` for Antigravity finalizer), verify `git --no-optional-locks status --porcelain` contains zero untracked `_site/` or scratch files, and make one clean commit (`feat(CI-2): ...`).
  ```
* **Missing Information / TODOs:**
  * **Mutation Regression:** none
  * **Goldfish Focus:** Full `G1–G5` review: `G1` (Comprehension), `G2` (Code fit — `scripts/build-pages.mjs` / `smoke-pages.mjs` `.d.mts` exports, `${tag}^{commit}` dereferencing, `index.html` `L3/L36-45/L191/L339-346/L1943/L1944/L2899` anchors, `cdp-visual-check.mjs` + `gpu-session.mjs` reuse, `tests/scripts/graph-pipeline.test.ts` `.graphifyignore` interaction), `G3` (confirm zero `src/`, physics, WGSL, or tracked `index.html` touchpoints, storage isolation between `/` and `/preview/`, and zero ADR-0014/0020/0021 invariant regressions), `G4` (Readiness — block-style `.github/workflows/pages.yml` `workflow_run` tag-push semantics without a `branches:` filter, fork-PR security guard `head_repository.full_name == github.repository && event == 'push'`, `check-freshness`, 3-branch `check-pages`, job-level `concurrency` + `pages: write`/`id-token: write` on `deploy`, `fetch-depth: 0` + `head_sha` checkout, post-push `workflow_dispatch` pass criteria, and `REL-0` 1-hop firewall compliance), and `G5` (Decomposition, step ordering, and post-closeout `npm test` rerun).
  * **Checkpoint `CI-2-1` (RESOLVED 2026-12-23):** Operator & External Audit approved `1A` (`lessons/*.json` excluded), `2B`, `3A`, `4B + 4C`: 5-file `_site/` staged by `scripts/build-pages.mjs` with build-staged `<meta name="ec-build-sha">`, `<link rel="icon" href="data:,">`, `/preview/` `#ec-preview-banner` + fixed-overlay offset style, and bundle-isolated `/preview/` `localStorage` keys (`0` `src/` or tracked `index.html` edits, `Mutation Regression: none`), `.github/workflows/pages.yml` gated on `CI` `workflow_run` + `workflow_dispatch` with `tags: ['v*']` added to `ci.yml`, `README.md` demo link deferred to `REL-0` Stage D, full `G1–G5` Goldfish on `claude-sonnet-5-6`, and Worker on `worker:dsh` (`deepseek-flash`).
  * **[Handoff Note]:** Code-fit pass 2026-12-23: verified clean HEAD 7496a17 (47/56 DONE, 0 open §3 debts, 0 v* tags); audited index.html (L3 <head>, L36-45 html/body flex-column, L191 .canvas-diff-popover top:48px, L288 inline svg, L339-346 fixed #teacher-drawer top:44px, L1943 </head>, L1944 <body>, L2899 sole external script ./dist/app.js), package.json (L19 build, 0 runtime dependencies, build outputs 918,105 B ESM dist/app.js), src/ (0 fetch/SharedArrayBuffer/Atomics/root-absolute paths, subpath-safe shareUrl at src/ui/app.ts:2551, electron-canvas: localStorage keys at src/ui/share.ts:27-28), scripts/build-singlefile.{mjs,d.mts}, scripts/cdp-visual-check.{mjs,d.mts} (runVisualCheck, waitForAppReady, createDefaultTransport, assertLoopback127; plain auditLayout:false does 0 /lessons/ fetches), scripts/gpu-session.{mjs,d.mts} (withChromeSession, countChromeProcesses, profileFor), scripts/audit-headers.ts (.ts-only CLI, auditHeaderSource testable on .mjs), .github/workflows/ci.yml (name: CI, push branches:[main], Node 24.x, checkout@v4, setup-node@v4), .gitignore/.graphifyignore/scripts/graph-refresh.sh/tests/scripts/graph-pipeline.test.ts:865-875 (isRelevant), tests/scripts/helpers/tmpRepo.ts:39, tests/scripts/repo-tools.test.ts:1757, REL-0 1-hop dependent firewall compliance, and PyYAML 6.0.3 validation of verbatim pages.yml block YAML.
  * **[Handoff Note]:** Goldfish resolved: FIX G1-1, G1-2, G1-3, G1-4, G1-5, G1-6, G2-1, G2-2, G2-3, G2-4, G2-5, G2-6, G2-7, G3-1, G3-2, G4-1, G4-2, G4-3, G4-4, G4-5, G4-6, G4-7, G4-8, G4-9, G4-10, G5-1, G5-2, G5-3
  * **[Handoff Note]:** Drift audit of CI-2: PASS (51c5c1c..fdcd5f9). complete_worker 6/6 OK (mutation-report, debt-ledger 0 OPEN, src-clean 0 lines in src/ and index.html, worker-log, ladder-firewall clean, graph-finalized state:finalized). Independent checks: typecheck, headers:audit 65 files 0 errors, graph:docs --check, roadmap --check (48/56, 25/31, v2.0 25/27), ladder validate 56 phases 0 errors, build, build:pages + --check (5 files, HEAD fdcd5f9), PyYAML PYYAML_OK on ci.yml+pages.yml, npm test 59/59 files 1198/1198 tests (build-pages.test.ts 30 tests 827ms), visual review of pages-root/pages-preview 1280x720 screenshots + 0 surviving Chrome. Friction triaged 2/2 (GOLDFISH-LOG -> TOOLS-3, WORKER-LOG -> worker-contract.md item 7), 0 open remaining.
