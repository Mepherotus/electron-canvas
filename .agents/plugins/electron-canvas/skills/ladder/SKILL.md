---
name: ladder
description: Query, inspect, scaffold, audit, pack, or execute nodes in the Electron Canvas Implementation Ladder DAG (docs/IMPLEMENTATION-LADDER.md) via scripts/ladder.ts and scripts/elephant-pack.ts. Triggered by /ladder commands or DAG phase queries.
---

# `/ladder` — Implementation Ladder DAG & External Elephant Skill

Use this harness-agnostic workflow whenever `/ladder <arguments>` is invoked or when querying, scaffolding, auditing, packing, or executing phases in `docs/IMPLEMENTATION-LADDER.md` via `scripts/ladder.ts` and `scripts/elephant-pack.ts`.

## Routing Rules

### 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`, `export-slice <ID>`)
1. Run:
   ```bash
   npx tsx scripts/ladder.ts <arguments> --no-clip
   ```
2. Output the CLI result **verbatim** and **STOP** without modifying any repository files.

### 2. Execution Command (`execute [phase] <ID>` or `implement [phase] <ID>`)
1. Mark the target phase `IN_PROGRESS` and print its full 1-hop context brief and implementation specification:
   ```bash
   npx tsx scripts/ladder.ts start <ID> && npx tsx scripts/ladder.ts get brief for phase <ID> --no-clip
   ```
2. Execute the phase implementation prompt in full compliance with `AGENTS.md` and `docs/UI-UX-SPEC.md`.
3. Run the phase's verification gate (`npm run typecheck`, `npm test`, and `npm run test:gpu` where applicable).
4. Once all verification checks pass:
   ```bash
   npx tsx scripts/ladder.ts done <ID>
   ```
   (Optionally record downstream interface notes via `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<summary>"`.)

### 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`)
1. Run:
   ```bash
   npx tsx scripts/ladder.ts <arguments>
   ```
2. Display the CLI confirmation output.

### 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`)
1. Run:
   ```bash
   npx tsx scripts/elephant-pack.ts [--phase <ID>] [--diff-only] [--smart] [--only <prefixes>] [--exclude <prefixes>] [--no-spec] [--include-tests] [--include-scripts] [--clip]
   # or: npx tsx scripts/ladder.ts pack for elephant [phase <ID>]
   ```
   (By default includes full production code `index.html` + `src/**` in inward layer order and `docs/UI-UX-SPEC.md`; reduction modes `--diff-only` and `--smart` are opt-in).
2. Print the generated artifact paths (`artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`), included file list, line count, and approximate token count.

### 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`)
1. Run the deterministic scaffolder to insert the matrix row, 9-section phase block, and upstream/downstream links:
   ```bash
   npx tsx scripts/ladder.ts scaffold <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]
   ```
2. Inspect `src/` (using `codegraph_explore` / `read_file`) to identify exact codebase hook points, struct/buffer layouts, and test files for the newly scaffolded phase, and populate its `Functional Description`, `Architectural / Design Description`, and `Prompt for the Implementation Agent` in `docs/IMPLEMENTATION-LADDER.md`.
3. Run `npx tsx scripts/ladder.ts validate` to confirm all 9 sections, backticked references, and DAG acyclicity pass.

### 6. Pre-Execution Goldfish Audit (`goldfish <ID>`)
1. Export the isolated 1-hop phase slice:
   ```bash
   npx tsx scripts/ladder.ts export-slice <ID> --no-clip
   ```
2. Read `.agent/tmp/phase-<ID>-slice.md` and audit every claimed hook point, symbol name, DOM selector, and buffer binding against `src/`, `index.html`, and `docs/UI-UX-SPEC.md` with **zero prior conversation assumptions**.
3. Log any discovered discrepancies or verified constraints directly into Phase `<ID>` via:
   ```bash
   npx tsx scripts/ladder.ts note <ID> "<Goldfish audit finding>"
   ```

### 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`)
1. Export `.agent/tmp/phase-<ID>-slice.md` (`npx tsx scripts/ladder.ts export-slice <ID> --no-clip`) and inspect `git --no-optional-locks diff --stat HEAD~1..HEAD` (plus any working tree changes).
2. Audit the completed implementation in `src/` and `tests/` against Phase `<ID>`'s specification in `docs/IMPLEMENTATION-LADDER.md` and `docs/UI-UX-SPEC.md`.
3. Report any spec-vs-code drift and log downstream handoff notes via `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<drift finding or remediation>"`.
