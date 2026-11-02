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
