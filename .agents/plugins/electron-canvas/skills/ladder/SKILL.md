---
name: ladder
description: Query, inspect, scaffold, audit, pack, or execute nodes in the Electron Canvas Implementation Ladder DAG (docs/ladder/) via scripts/ladder.ts and scripts/elephant-pack.ts. Triggered by /ladder commands or DAG phase queries.
---

# `/ladder` — Implementation Ladder CLI

Use the CLI instead of reading `docs/ladder/`: the phase files under `docs/ladder/phases/` ordered by `docs/ladder/INDEX.md` are the DAG, and `npx tsx scripts/ladder.ts --help` lists every subcommand. Role rules live in `external-elephant-ladder/references/`.

## Routing

1. **Read-only queries** (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`): run `npx tsx scripts/ladder.ts <arguments> --no-clip`, output the result **verbatim**, and **STOP** without changing repository files. The one exception is that `export-slice` writes its files to `.agent/tmp/`.
2. **Execution** (`execute [phase] <ID>`, `implement [phase] <ID>`): run `npx tsx scripts/ladder.ts start <ID> && cat .agent/tmp/phase-<ID>-handoff.md`, then follow that file. It holds the Worker Contract and its closeout checklist. A new session that did not run the Goldfish review does this, after the elephant resolved the findings.
3. **State updates** (`mark [phase] <ID> [as] <STATUS>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`): run `npx tsx scripts/ladder.ts <arguments>` and display the confirmation.
4. **Elephant pack** (`pack [for] elephant [phase <ID>]`, `checkpoint [<ID>]`): run `npx tsx scripts/ladder.ts pack for elephant [phase <ID>]`. Flags: `docs/AGENT-COMMANDS.md`. Print the artifact paths, included files, line count and approximate token count. By default it includes `index.html`, `src/**` in inward layer order and `docs/UI-UX-SPEC.md`; `--diff-only` and `--smart` reduce it.
5. **Scaffold** (`add phase <ID> "<Title>" [--after <UP>] [--before <DOWN>] [--model "<Model>"]`, `scaffold <ID> ...`): run the scaffolder, fill the phase with phase-specific hook points, layouts and tests (orient with Graphify, read with `codegraph_explore`), then run `validate`.
6. **Goldfish** (`goldfish <ID>`): run `export-slice <ID> --no-clip` and give the owner `.agent/tmp/phase-<ID>-goldfish-prompt.md` to run in a fresh session. Never review inside the elephant's or the worker's session; if no fresh context exists, stop and say so.
7. **Drift** (`drift <ID>`): `references/elephant-contract.md` §4.

## Commands Worth Knowing

- `validate` checks the 9 required sections, dependency references, acyclicity, and that each unfinished phase's `Master Execution Matrix` row resolves to the same phases as its block.
- `handoff <ID>` writes the stamped worker file and refuses a phase without a `Code-fit pass` note. `start <ID>` refuses a missing or stale handoff; the fingerprint covers the Worker Contract and the phase block, ignoring `Status`.
- `done <ID>` promotes newly unblocked phases and names each that needs its code-fit pass. In Antigravity the worker then runs `npm run graph:semantic`.
- `export-slice <ID>` writes the slice and the Goldfish prompt, warns without a code-fit pass, and warns on note growth.
- `note <ID> "<text>"` appends `* **[Handoff Note]:** <text>` to the phase's TODO section.
