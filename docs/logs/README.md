# Friction Logs

Three append-only logs record the friction ("attrition") each role meets while doing its job: unclear or contradictory instructions, missing context, stale docs, broken tools, flaky tests, environment problems, and workflow steps that cost more than they should. The elephant reviews them and turns recurring friction into changes to the skills, `AGENTS.md`, the Worker Contract, the ladder prompts and the tools.

| Log | Written by | Read by |
| :--- | :--- | :--- |
| [ELEPHANT-LOG.md](ELEPHANT-LOG.md) | The elephant (Claude Code): spec writing, resolving goldfish findings, drift audits | The elephant, the owner |
| [GOLDFISH-LOG.md](GOLDFISH-LOG.md) | Goldfish reviewers (fresh Antigravity sessions or subagents) | The elephant |
| [WORKER-LOG.md](WORKER-LOG.md) | Workers (Antigravity sessions executing a phase) | The elephant |

The logs are about the **process**, not the product. A defect in a phase spec found by a goldfish belongs in its findings report (`.agent/tmp/phase-<ID>-goldfish.md`); a phase result belongs in a ladder note. What goes here is what made the job harder than it should have been.

## Entry Format

Every entry uses exactly this shape, so entries can be counted, grouped and traced to a fix:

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

**Severity**

| Value | Meaning |
| :--- | :--- |
| `blocker` | The task could not be finished, or finished wrong, because of this. |
| `major` | Finished, but with substantial rework, retries or guessing. |
| `minor` | A small detour or annoyance. |
| `none` | The task ran without friction (one entry per task, so silence is never ambiguous). |

**Category**

| Value | Use for |
| :--- | :--- |
| `spec` | Ambiguous, contradictory or unmeasurable instructions in a phase, prompt or skill. |
| `context` | Information the role needed but was not given or could not find. |
| `stale-doc` | A doc, header, ADR or skill that disagreed with the code. |
| `tooling` | A CLI, script, MCP server or test helper that failed or misled. |
| `environment` | WSL, GPU, browser, network, permissions, sandbox. |
| `tests` | Slow, flaky, misleading or missing tests and gates. |
| `workflow` | Handoffs between roles, session rules, ladder mechanics. |
| `physics` | Simulation behaviour that blocked a target and is not yet owned by a ladder phase. |
| `other` | Anything else; say why in **Friction**. |

## Rules for Every Role

1. Append to the end of **your own** log only. Never edit or delete another entry.
2. Write one entry per distinct friction, when it happens, not only at the end. Close every task with at least one entry; use severity `none` if nothing went wrong.
3. State facts: the command, the error text, the file and line, the instruction you could not follow. No blame, no secrets, no tokens or credentials.
4. Always fill **Proposed fix** with a concrete target (`file` or `file § section`) and change, even if you are unsure; that is what makes the log usable.
5. Leave **Status** as `open`. Only the elephant changes it.

## Triage (Elephant Only)

During each drift audit, and at least once per completed phase, the elephant reads every `open` entry in all three logs and sets **Status** to one of:

- `adopted → <commit or file § section>`: the fix was made.
- `scheduled → <ladder phase ID>`: the fix needs its own phase.
- `rejected: <reason>`.
- `duplicate of <date | phase | category>`.

Friction that recurs across entries (same category and cause) is fixed first. The historical observations in [../ELEPHANT-LADDER-DOGFOOD-LOG.md](../ELEPHANT-LADDER-DOGFOOD-LOG.md) predate these logs and are kept as they are.
