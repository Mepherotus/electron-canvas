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
   npx tsx scripts/ladder.ts start <ID> && cat .agent/tmp/phase-<ID>-handoff.md
   ```
2. Execute the phase implementation prompt in full compliance with `AGENTS.md` and `docs/UI-UX-SPEC.md`.
3. Run the phase's verification gate (`npm run typecheck`, `npm test`, and `npm run test:gpu` where applicable).
   If `docs/audits/<ID>-mutants.json` exists, also run `npm run mutation:hardened -- docs/audits/<ID>-mutants.json`; `ladder done` refuses the phase until that report shows 0 INVALID and 0 SURVIVED with a clean `src/` (`AGENTS.md` §13).
4. Once all verification checks pass:
   ```bash
   npx tsx scripts/ladder.ts done <ID>
   ```
   (Optionally record downstream interface notes via `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<summary>"`.)
   If the phase ended `DONE`, Antigravity runs `npm run graph:semantic` with `BypassSandbox: true` and checks that its output ends with `finalized`. It spends no LLM tokens when nothing needs extraction or naming and otherwise spawns a Gemini 3.8 Flash session; a Claude session records it as a pre-flight step instead and never runs it (`AGENTS.md` §9). The ladder, `docs/audits/`, `docs/logs/` and agent instruction files are excluded from Graphify, so a ladder-only change never needs it.
5. Append every friction met during the phase to `docs/logs/WORKER-LOG.md` in the standard format (`docs/logs/README.md`), at least one entry per phase (severity `none` if nothing went wrong). Do this even when the phase ends `BLOCKED`.

### 3. State Updates (`mark [phase] <ID> [as] <DONE|READY|IN_PROGRESS|BLOCKED>`, `done <ID>`, `start <ID>`, `status-set <ID> <STATUS>`, `add note [to] [phase] <ID> <text>`, `note <ID> <text>`)
1. Run:
   ```bash
   npx tsx scripts/ladder.ts <arguments>
   ```
2. Display the CLI confirmation output.

### 4. External Elephant Artifact Pack (`pack [for] elephant [phase <ID>]` | `checkpoint [<ID>]`)
1. Run:
   ```bash
   npx tsx scripts/elephant-pack.ts [--phase <ID>] [--since <git-ref>] [--files <path1,path2,...>] [--diff-only] [--smart] [--only <prefixes>] [--exclude <prefixes>] [--include-spec] [--no-spec] [--include-tests] [--include-scripts] [--clip] [--clip-delta]
   # or: npx tsx scripts/ladder.ts pack for elephant [phase <ID>]
   ```
   (By default includes full production code `index.html` + `src/**` in inward layer order and `docs/UI-UX-SPEC.md`; reduction modes `--diff-only` and `--smart` are opt-in).
2. Print the generated artifact paths (`artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md`), included file list, line count, and approximate token count.

### 5. Scaffold & Enrich New Phase (`add phase <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]` | `scaffold <ID> ...`)
1. Run the deterministic scaffolder to insert the matrix row, 9-section phase block, and upstream/downstream links:
   ```bash
   npx tsx scripts/ladder.ts scaffold <ID> "<Title>" [--after <UPSTREAM_ID>] [--before <DOWNSTREAM_ID>] [--model "<Model>"]
   ```
2. Inspect `src/` (orient with `graphify-out/GRAPH_REPORT.md` and `graphify query "<topic>" --budget <N>`, then read code with `codegraph_explore`; no broad `grep` sweeps) to identify exact codebase hook points, struct/buffer layouts, and test files for the newly scaffolded phase, and populate its `Functional Description`, `Architectural / Design Description`, and `Prompt for the Implementation Agent` in `docs/IMPLEMENTATION-LADDER.md`.
3. Run `npx tsx scripts/ladder.ts validate` to confirm all 9 sections, backticked references, DAG acyclicity, and the Master Execution Matrix rows of unfinished phases pass.

### 6. Pre-Execution Goldfish Review (`goldfish <ID>`)
The goldfish must run in a **fresh session or subagent** that has seen nothing but the slice and the files it references. Never run it inside the elephant's conversation or inside the session that will implement Phase `<ID>`; if no fresh context is available, stop and say so instead of reviewing in place. Full protocol: `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5.
1. Export the isolated 1-hop phase slice:
   ```bash
   npx tsx scripts/ladder.ts export-slice <ID> --no-clip
   ```
2. Review `.agent/tmp/phase-<ID>-slice.md` using only the slice, `AGENTS.md`, and the files, symbols, ADRs and tests it references (`codegraph_explore` for code). Do not open `docs/IMPLEMENTATION-LADDER.md` or an elephant pack. Run each stage in its own fresh subagent (`invoke_subagent`) where available:
   - **G1 Comprehension:** paraphrase goal, deliverables and gate; list everything that had to be guessed.
   - **G2 Code fit:** verify every file, symbol, signature, selector, buffer binding and test name against the live tree.
   - **G3 Physics & invariants:** check against `AGENTS.md` §3–§4, §8 and the cited ADRs.
   - **G4 Readiness:** numeric, measurable acceptance thresholds and a gate that would catch a wrong implementation.
3. Each stage returns its findings to the coordinating session with `send_message` and writes no shared file. The coordinator writes the findings (`G<stage>-<n>`, severity 🔴 Blocker / 🟡 Major / 🟢 Nit, slice location, `file:line` evidence, suggestion) to `.agent/tmp/phase-<ID>-goldfish.md` and replies with that path only. Never read conversation transcripts or an existing goldfish file, and do not start the Graphify daemon.
4. Append the friction you met while reviewing (an unclear slice, references you could not follow, failing tools) to `docs/logs/GOLDFISH-LOG.md` in the standard format, `### <YYYY-MM-DD> | <phase ID> | <blocker|major|minor|none> | <category>` followed by the **Agent**, **Task**, **Friction**, **Impact**, **Workaround**, **Suspected cause**, **Proposed fix** and **Status: open** bullets (template and categories: `docs/logs/README.md`); end with at least one entry, severity `none` if nothing went wrong. This log is the only file a goldfish may write besides its findings report.
5. Do **not** edit code, the ladder, or ladder notes, and do not start implementing. The elephant resolves each finding (FIX / DEFER / REJECT) and records it with `npx tsx scripts/ladder.ts note <ID> "..."`; the worker then starts Phase `<ID>` in a new session.

### 7. Post-Execution Code-vs-Spec Drift Audit (`drift <ID>`)
1. Export `.agent/tmp/phase-<ID>-slice.md` (`npx tsx scripts/ladder.ts export-slice <ID> --no-clip`) and inspect `git --no-optional-locks diff --stat HEAD~1..HEAD` (`HEAD~2..HEAD` for a two-commit mutation phase), plus any working tree changes.
2. Audit the completed implementation in `src/` and `tests/` against Phase `<ID>`'s specification in `docs/IMPLEMENTATION-LADDER.md` and `docs/UI-UX-SPEC.md`.
3. Report any spec-vs-code drift and log downstream handoff notes via `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<drift finding or remediation>"`.
4. Update the references in the same audit (full rules: `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`, Step 5):
   - Run `npm run headers:audit` (0 errors required) and correct the `@scope`, `@anti-scope`, `@invariants` and `@see` headers of every module in the diff so they match the code. Format: `@module <repo-relative path> — <description>`; one `@see` target per line; each invariant on one line starting with `- `, in EARS form.
   - Append a dated `## Amendment (<Month YYYY>) — <topic>` to any ADR whose decision the phase changed.
   - Update `docs/architecture.md`, `README.md`, `docs/llms.txt`, the skills and `docs/KNOWN-INCONSISTENCIES.md` where they describe the changed behaviour.
   - Run `npm run graph:docs` and `npm test`.
5. Triage the friction logs: set **Status** on every `open` entry in `docs/logs/ELEPHANT-LOG.md`, `GOLDFISH-LOG.md` and `WORKER-LOG.md` (`adopted → <commit or file § section>`, `scheduled → <phase ID>`, `rejected: <reason>`, `duplicate of …`) and turn recurring friction into skill, directive or tool fixes. Log this audit's own friction in `docs/logs/ELEPHANT-LOG.md` (format: `docs/logs/README.md`).
