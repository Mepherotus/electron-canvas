# Worker Contract

Applies to every phase. Keep your reasoning and output concise. ADR-0021 overrides any open phase text that still asks for CPU measurement or CPU/GPU parity. UI, CAD and storyboard phases must not change electrodynamics, the Boris push or bond solver laws. All tests stay green, with none skipped, at every phase boundary.

`npm run ladder handoff <ID>` embeds this file in `.agent/tmp/phase-<ID>-handoff.md`, the worker's only input. Workers do not open the ladder and change it only through `npm run ladder`. `npm run ladder start <ID>` refuses a missing or stale handoff.

**Resuming.** The dispatch prompt names a checkpoint when work already exists (`ladder_query: worker_checkpoint`): `W1_START_AND_BASELINE`, `W2_IMPL_IN_PROGRESS`, `W3_MUTATION_GATE` or `W4_CLOSEOUT`. At `W2`, continue from the dirty tree or `WIP <ID>` stash and revert nothing (item 3). At `W3`, finish item 7's mutation steps. At `W4`, finish items 7 to 9.

**Quota.** If a run stops on a usage or rate limit, stop and report it. Never switch model or host yourself; the Elephant asks the operator (`QUOTA_APPROVAL_REQUIRED`). When running inside Antigravity Desktop on `Orchestrator (Carbon)` or `Orchestrator (Argon)`, internal planner ↔ `Hydrogen` sub-step delegation is native single-session routing (saving ~24% Ultra burn and ~19% wall time) and is not a forbidden Worker model switch.

1. **Read the whole handoff,** including every `[Handoff Note]`. Notes are binding and override the Functional Description, the Architectural Description and the prompt; when two notes conflict, the later one wins. If instructions stay ambiguous, run `npm run ladder note <ID> "QUESTION: <text>"`, then `npm run ladder status-set <ID> BLOCKED`, and stop.
2. **Measure before changing anything, on the GPU.** Use `npm run measure -- --engine gpu [--step <n>]`, 3 seeds, at least 400 warmup and 600 window steps (`--warm 400 --window 600`, the defaults) unless the phase says otherwise. Measure lesson claims by replaying the storyboard step (`--step`), not by building the preset at a hand-picked voltage.
3. **Never game the gate.**
   * No numerical output of a coupled multi-step run may be stored as a reference, even as a change detector.
   * Do not weaken a threshold, swap in an easier metric, tune a physics constant until a target passes, skip or delete a test, or loosen a conservation assertion.
   * If a target cannot be met within the phase's rules: record the measured values, set the phase `BLOCKED`, and stop for Elephant review.
   * Never revert work when you block (`git checkout`, `git restore`, `git reset --hard`). Leave changes in the working tree, and list the changed files and what is finished in the note.
   * If another phase or a `mutation:*` run needs a clean tree, stash with `BypassSandbox: true`: `git stash push -u -m "WIP <ID>: <what is finished>" -- <changed code and test paths>`. Keep the ladder and logs out of the stash, and name the stash in the note.
4. **Record every changed number** (old → new, and why) and every surprise with `npm run ladder note <ID> "<text>"`. Copy each number from output your session produced, never from memory or the spec.
5. **Visual review (any UI-visible change).**
   * Run `node scripts/cdp-visual-check.mjs --label <name>`, or import `runVisualCheck` for a multi-step gate. Do not hand-write a CDP script. Capture before and after at 1920×1080 and 390×844.
   * Its `PASS` proves a clean load, not a correct picture. Open every screenshot and say what it shows. The 390×844 canvas is empty until `UX-3` fixes it.
   * Probe ports 8124 and 9222 (or `npm run browser:status`) before starting a server or browser, so you reuse one that is running; for MCP/live browser inspection use `npm run browser:up` / `browser:down` (Intel iGPU on `9222`, on-demand `serve.js --local-only` on `8124`), or omit `--cdp` on `cdp-visual-check.mjs` so it uses an isolated `intel` session (`9333`).
   * Manual runs: the app saves on `pagehide`, so clearing storage while it is loaded does not stick. Navigate to `about:blank`, run `Storage.clearDataForOrigin`, navigate back, and poll until `#experiment-select` has options, because `Page.navigate` and `Page.reload` return before `initApp` finishes.
6. **Keep contracts in sync.** Update the `@invariants` of every touched file. Append an amendment to every ADR whose contract changes. Update `docs/UI-UX-SPEC.md` and the mockup for UI changes. When editing live hook or settings files (`scripts/goldfish-guard.mjs`, `.agents/hooks.json`, `.claude/settings.json`), apply each change as a single atomic replacement that leaves valid syntax, because a broken `PreToolUse` hook blocks subsequent tool calls.
7. **Verification gate.**
   * Always run `npm run typecheck && npm test`. Add the `AGENTS.md` §1 extras that apply, and `npm run headers:audit` when headers change.
   * Long-horizon or multi-seed targets go behind the long gate, `timeout 20m npm run test:long:rtx`, and run before `ladder done`. It runs `tests/long/lesson-contracts.test.ts` on the RTX, so a new long target goes through `collectLessonContracts` (`tests/long/helpers/lessonContractsCollect.ts`). No gate run exceeds 20 minutes: split into the named subsets the phase gives, and never use the full `llvmpipe` `npm run test:long` as a gate. `npm test` keeps a fast smoke version of each, each test file under about 30 s.
   * **Mutation phase** (it has `docs/audits/<ID>-mutants.json`): commit, run `npm run mutation:baseline -- <spec>`, harden the tests, commit, then `npm run mutation:hardened -- <spec>`. `INVALID` is a broken mutant, never a kill; fix it. `ladder done` refuses unless the report has 0 `INVALID`, 0 `SURVIVED`, a matching `mutantsSha256` and a clean `src/`.
   * Then run `npm run ladder done <ID>`, and record downstream interface notes with `npm run ladder note <DOWNSTREAM_ID> "<text>"`.
   * A Worker on Claude never runs `graph:semantic` (`AGENTS.md` §8). Leave it; `complete_worker` starts an Antigravity finalizer and reports `pendingGraphFinalizer`, and the phase's commit carries on without it.
   * If the phase ends `DONE`, finish with `npm run graph:semantic` in Antigravity, with `BypassSandbox: true`. It succeeded only if its final line reports `finalized`; exit 0 alone can mean an AST-only fallback. Otherwise paste the end of `graphify-out/.graphify_semantic.log` into `npm run ladder note`; the phase stays `DONE`. Skip it if the phase ends `BLOCKED`.
8. **Git.** Never push unless the phase prompt says to; the elephant pushes after its drift audit.
   * **Standard phase:** one commit as your last step, after `ladder done`, `graph:semantic` and your friction entry. Stage everything the phase changed, by name, including `docs/`, `lessons/` and `graphify-out/GRAPH_REPORT.md`.
   * **Mutation phase:** commit all code, tests and docs before `mutation:hardened`, so the report's `gitHead` holds your work. After `ladder done`, `graph:semantic` and your friction entry, make a second commit with the report, ladder, logs and graph report.
   * A phase that ends `BLOCKED` is not committed.
9. **Log your friction** in `docs/logs/WORKER-LOG.md` in the format from `docs/logs/README.md`: one entry per friction, written when it happens, and at least one entry per phase (severity `none` if nothing went wrong), including phases that end `BLOCKED`. Append only.
