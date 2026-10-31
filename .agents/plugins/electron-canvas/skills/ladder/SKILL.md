---
name: ladder
description: Query, inspect, update, or execute nodes in the Electron Canvas Implementation Ladder DAG (docs/IMPLEMENTATION-LADDER.md) via scripts/ladder.ts. Triggered by /ladder commands or DAG phase queries.
---

# `/ladder` — Implementation Ladder DAG Skill & Command

Use this harness-agnostic workflow whenever `/ladder <arguments>` is invoked or when querying, updating, or executing phases in `docs/IMPLEMENTATION-LADDER.md` via `scripts/ladder.ts`.

## Routing Rules

### 1. Read-Only Queries (`get dag`, `get implementable nodes`, `get prompt for phase <ID>`, `get brief for phase <ID>`, `status`, `ready`, `next`, `validate`)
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
   (Optionally record downstream interface notes via `npx tsx scripts/ladder.ts note <ID> "<summary>"`.)

### 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`)
1. Run:
   ```bash
   npx tsx scripts/ladder.ts <arguments>
   ```
2. Display the CLI confirmation output.
