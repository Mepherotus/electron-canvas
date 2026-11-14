---
name: external-elephant-ladder
description: Orchestrate multi-phase development using the External Elephant + Local DAG Ladder workflow, 1-hop context slicing, fresh-context Goldfish reviews, drift audits, and elephant context artifact generation
---

# External Elephant + Local DAG Ladder

Read only your role's contract. Do not load the others.

| Role | Runs in | Contract |
| :--- | :--- | :--- |
| **Elephant** | Claude Code (`claude-opus-5-5`) or Antigravity (`gemini-4-carbon-high`) in the repo | `references/elephant-contract.md` |
| **Goldfish** | Fresh Antigravity (`gemini-4-carbon-high`, etc.) or Claude (`tmux` coordinator + asymmetric High/Max stage subagents) | `references/goldfish-contract.md` (inlined in `.agent/tmp/phase-<ID>-goldfish-prompt.md`) |
| **Worker** | Separate fresh Antigravity (`Carbon`, `Argon`, `Hydrogen`, or `prompt_only` `Orchestrator`) or Claude session | `references/worker-contract.md` (inlined in `.agent/tmp/phase-<ID>-handoff.md`) |

The loop: spec → code-fit pass → Goldfish review → resolve findings → handoff → Worker → drift audit.

Session separation:
1. A Goldfish review is valid only in a context that has seen nothing but the slice and what it references. If no fresh context exists, skip the review.
2. The Goldfish and the Worker for a phase are never the same session.
3. The Elephant never implements a phase it will audit. Using another model family for the Goldfish is deliberate: it adds different blind spots.

Each role appends friction to its own log in `docs/logs/`. Format: `docs/logs/README.md`. CLI: `npx tsx scripts/ladder.ts --help` and the `ladder` skill.
