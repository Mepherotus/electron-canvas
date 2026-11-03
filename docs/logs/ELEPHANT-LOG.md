# Elephant Friction Log

Append-only friction log for **the elephant (Claude Code)**. Record friction met while writing phase specs and prompts, resolving goldfish findings, running drift audits and updating references.

Format, categories and rules: [README.md](README.md). Copy this template for every entry and append it at the end of the file:

```markdown
### <YYYY-MM-DD> | <phase ID or —> | <blocker|major|minor|none> | <category>
- **Agent:** <role> · <harness / model>
- **Task:** <what you were doing, one sentence>
- **Friction:** <what went wrong or cost extra effort; facts, quoted errors, file:line>
- **Impact:** <what it cost: retries, minutes, tokens, wrong output, blocked>
- **Workaround:** <what you did to get past it, or "none — blocked">
- **Suspected cause:** <the skill, directive, doc section, tool or environment at fault, or "unknown">
- **Proposed fix:** `<file or section>` → <the concrete change that would have prevented it>
- **Status:** open
```

---

## Entries

### 2026-11-02 | — | minor | tooling
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Semantic `/graphify . --update` after the docs audit.
- **Friction:** `to_json` refused to write `graphify-out/graph.json` ("saved semantic node(s) are missing from the new graph") because 183 concept nodes from the 28 re-extracted docs were renamed by the new extraction.
- **Impact:** One extra verification pass and a forced write; about 5 minutes.
- **Workaround:** Confirmed every missing node came from a re-extracted file and the new graph was larger (1,263 → 1,286 nodes), then wrote with `force=True`.
- **Suspected cause:** The shrink guard treats replace-on-re-extract renames as data loss.
- **Proposed fix:** `docs/EXTERNAL-ELEPHANT-WORKFLOW.md § Step 5` → note that after a docs-heavy update the guard can refuse, and the check to run (all lost nodes from re-extracted files, node count not shrinking) before forcing.
- **Status:** open

### 2026-11-02 | — | minor | tests
- **Agent:** elephant · Claude Code (Opus 5.5)
- **Task:** Correcting the `src/ui/app.ts` header invariant about the browser CPU fallback.
- **Friction:** `tests/ui/app.test.ts` pinned the exact old header sentence, so a factual correction to a comment failed `npm test`.
- **Impact:** One failing test and an extra edit-and-rerun cycle.
- **Workaround:** Relaxed the regex to the still-true prefix and added an assertion for the corrected clause.
- **Suspected cause:** Tests that assert verbatim documentation text instead of behaviour.
- **Proposed fix:** `AGENTS.md § 6` → prefer testing behaviour; when a test must check a header, assert key phrases rather than whole sentences.
- **Status:** open

### 2026-11-02 | HOTFIX-1 | major | spec
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Resolve the fresh-context goldfish review of Phase `HOTFIX-1`.
- **Friction:** The original `HOTFIX-1` spec had three defects the goldfish caught: it expected Silicon `bindingEnergy === 1.10` after a preset load (the `DEFAULT_MATERIALS` value in `src/sim/materials.ts` is different; 1.1 is the L01 Step 4 override), it relied on cumulative step overrides that cannot restore defaults when stepping backwards (L01 Step 1 has no `materialOverrides`), and its step 0 told the worker to measure with the `PARITY-1` harness, which does not exist until the downstream phase `PARITY-1` is done.
- **Impact:** A worker would have hit an unpassable assertion or a no-op audit and been forbidden from fixing either; the phase would have gone BLOCKED.
- **Workaround:** Rewrote the spec with absolute step semantics, cited `DEFAULT_MATERIALS` instead of a number, dropped the measurement requirement for this no-physics phase, and recorded dispositions in a `HOTFIX-1` handoff note.
- **Suspected cause:** The spec quoted a value from memory instead of the symbol that holds it, and the Worker Contract step-0 short form is pasted into every phase prompt, including ones that run before `PARITY-1` (`HOTFIX-1`) and `PARITY-1` itself.
- **Proposed fix:** `docs/IMPLEMENTATION-LADDER.md` § Worker Contract → make step 0 say "measure with the `PARITY-1` harness once it is DONE; before that, CPU-only and labelled" and drop measurement from phases that change no physics; also fix the `PARITY-1` prompt's own step 0, which tells it to use the harness it builds.
- **Status:** open

### 2026-11-03 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Harden and install the candidate mutation runner, and unify the Graphify pipeline (TypeScript + WGSL + docs) behind a lock-aware watch daemon.
- **Friction:** The housekeeping brief assumed Graphify "only indexed shaders"; in fact `.graphifyignore` excluded every code type by design (commit `c25c703`), and shader nodes came only from `docs/generated/WGSL-INDEX.md`. After unifying, the `Host` code-span links in that index never resolved, because `graphify update` never AST-rescans a document that already carries semantic nodes, and the generated indexes did. The candidate runner would have misrouted every GPU test (the default `vitest.config.ts` excludes `tests/gpu/**`) and had no control run, so a pre-existing failure would have read as a 100 % kill rate.
- **Impact:** About an hour reading graphify internals (`watch.py` `semantic_doc_files`, `markdown_resolution.py`); two of eighteen WGSL modules (`WGSL_DEPOSIT`, `WGSL_BOND_HELPERS`, module-private) still link only through their headings, because graphify's TS extractor emits no node for unexported constants.
- **Workaround:** Stripped the LLM layer from `docs/generated/*.md` (`node scripts/graphify-daemon.mjs prune-generated-semantic`, also run by `npm run graph:semantic` after each extract) so the zero-token rebuild keeps re-scanning them; added control runs, config routing and a Dawn WGSL check to the runner.
- **Suspected cause:** Task briefs written without the repo's graph history, and an undocumented graphify rule (#1915) that semantic-backed docs are frozen on the AST tier.
- **Proposed fix:** `AGENTS.md` § 9 → keep generated indexes off the semantic tier (done); export the two private `WGSL_*` constants or add an exported host symbol so their `Host` spans resolve.
- **Status:** open

### 2026-11-03 | — | major | tooling
- **Agent:** elephant · Claude Code / Claude Opus 5.5
- **Task:** Exclude workflow state and agent instructions from Graphify and prune their nodes at zero LLM tokens.
- **Friction:** Three `graphify-daemon.mjs run` processes were watching the repo at once (every `rebuild:` log line appeared three times) because `start` and `stop` trusted only `.graphify-watch.pid`; once that gitignored file was lost, `start` spawned another watcher and `stop` could no longer reach the old ones. Separately, the explicit prune found nothing to remove: graphify evicts records of newly ignored files on its next rebuild, and the running daemon had already done that when `.graphifyignore` changed.
- **Impact:** Duplicate rebuilds for about two hours, and a daemon restart in the brief that would not have stopped the strays; extra investigation time.
- **Workaround:** Made the process table the source of truth (`findDaemons` scans `/proc`): `start` adopts a live watcher, `stop` terminates all of them, and a second `run` exits.
- **Suspected cause:** Daemon design that used a deletable state file as the only record of liveness, plus two agents (Claude Code, Antigravity) managing the same daemon.
- **Proposed fix:** `scripts/graphify-daemon.mjs` → done, covered by `tests/scripts/graph-pipeline.test.ts`.
- **Status:** closed
