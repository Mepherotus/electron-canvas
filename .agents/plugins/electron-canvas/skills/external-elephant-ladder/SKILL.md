---
name: external-elephant-ladder
description: Orchestrate multi-phase development using the External Elephant + Local DAG Ladder workflow, 1-hop context slicing, fresh-context Goldfish reviews, drift audits, and elephant context artifact generation
---

# External Elephant + Local DAG Ladder Skill

Use this skill to orchestrate multi-phase engineering and curriculum work in **Electron Canvas** by pairing:
1. **The Elephant** (Claude Code in the repository since November 2026; a frontier chat such as Google Gemini App, ChatGPT or Claude Web fed with elephant packs remains supported) for macro-architecture, cross-phase curriculum planning, phase specs and prompts, resolving Goldfish findings, and post-execution drift audits. The elephant does not implement phases.
2. **The Goldfish** (a fresh Google Antigravity session or subagent per review) for zero-history review of one phase slice. It reports findings only.
3. **The Worker** (a separate, fresh Google Antigravity session running Gemini Argon) for 1-hop phase execution. It is never the session that ran the Goldfish review of the same phase.
4. **The Local DAG Ladder (`scripts/ladder.ts` + `docs/IMPLEMENTATION-LADDER.md`)** for deterministic 1-hop context slicing, phase execution, Goldfish reviews, code-vs-spec drift audits, and checkpoint artifact generation (`scripts/elephant-pack.ts`).

The full loop (spec → Goldfish review → resolve → execute → drift audit) and the review protocol are defined in `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`.

**Friction logging (every role).** Each role appends what made its job harder to its own log in `docs/logs/`: the elephant to `ELEPHANT-LOG.md`, goldfish reviewers to `GOLDFISH-LOG.md`, workers to `WORKER-LOG.md`. Every entry uses the standard format, `### <YYYY-MM-DD> | <phase ID> | <blocker|major|minor|none> | <category>` followed by the **Agent**, **Task**, **Friction**, **Impact**, **Workaround**, **Suspected cause**, **Proposed fix** and **Status: open** bullets (template and categories: `docs/logs/README.md`). Log each friction when it happens, close every task with at least one entry (severity `none` if nothing went wrong), and always name a concrete proposed fix. Only the elephant changes **Status** when it triages the logs.

---

## 0. Navigation & Graph Duties

- Orient with `graphify-out/GRAPH_REPORT.md` and targeted `graphify query "<topic>" --budget <N>` / `explain` / `path`; read code with `codegraph_explore`; no broad `grep` / `rg` / `find` sweeps across `src/`. Check `npm run graph:daemon:status` at session start and start the daemon if stopped (with `BypassSandbox: true` in Antigravity). Read-only sessions, such as a Goldfish review, never start it.
- `docs/IMPLEMENTATION-LADDER.md`, `docs/audits/`, `docs/logs/`, elephant packs and agent instruction files are excluded from Graphify; read them directly. Graphify maps the system (code, WGSL, stable architecture docs).
- Semantic Graphify extraction (`npm run graph:semantic`) belongs to Antigravity only. When the elephant (Claude) sees unlabeled `Community N` clusters or stale descriptions before an audit, it lists `/graphify --update` (or `npm run graph:semantic`) as an Antigravity pre-flight step and does not run it.

## 1. Querying the DAG (`get dag`, `get implementable nodes`, `get brief for phase <ID>`)

Always inspect the live DAG via `scripts/ladder.ts` rather than reading the entire `docs/IMPLEMENTATION-LADDER.md` into context:

1. **Inspect Full DAG Status & Edges:**
   ```bash
   npx tsx scripts/ladder.ts get dag --no-clip
   ```
2. **List Unblocked Implementable Nodes & Blocked Nodes:**
   ```bash
   npx tsx scripts/ladder.ts get implementable nodes --no-clip
   ```
3. **Inspect 1-Hop Context Brief for a Target Phase (`<ID>`):**
   ```bash
   npx tsx scripts/ladder.ts get brief for phase <ID> --no-clip
   ```
4. **Validate Schema, Backticked Dependency References & Acyclicity:**
   ```bash
   npx tsx scripts/ladder.ts validate --no-clip
   ```

---

## 2. Pre-Execution Goldfish Review (`export-slice <ID>` / `/ladder goldfish <ID>`)

Before executing a phase, run a zero-assumption **Goldfish Review** so stale assumptions, missing hook points and unmeasurable gates are caught before code is edited. Full protocol: `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` §5–§6.

Before exporting the slice, the elephant runs the code-fit pass in `docs/EXTERNAL-ELEPHANT-WORKFLOW.md` Step 1 and records it with `npx tsx scripts/ladder.ts note <ID> "Code-fit pass <YYYY-MM-DD>: <what was checked and measured>"`. `ladder handoff <ID>` refuses a phase without that note.

1. **Use a Fresh Context:** The review must run in a new session or subagent that has seen nothing but the slice. Never run it inside the elephant's conversation or inside the session that will implement the phase. If no fresh context is available, skip the review rather than run it in place.
2. **Export Isolated 1-Hop Slice:**
   ```bash
   npx tsx scripts/ladder.ts export-slice <ID> --no-clip
   ```
   This writes `.agent/tmp/phase-<ID>-slice.md` containing only Phase `<ID>`'s 1-hop upstream/downstream envelope, functional/architectural spec, open checkpoints, and agent prompt.
3. **Review in Stages, Each in Its Own Fresh Subagent Where Available:** using only the slice, `AGENTS.md`, and the files it references (never the full ladder or an elephant pack):
   - **G1 Comprehension:** paraphrase goal, deliverables and gate; list everything that had to be guessed.
   - **G2 Code fit:** verify every referenced file, function signature, DOM ID, buffer binding and test name against `src/`, `index.html`, and `docs/UI-UX-SPEC.md`.
   - **G3 Physics & invariants:** check `maxStorageBuffersPerShaderStage <= 8`, `@workgroup_size <= 256`, `y-up` grid coordinates (`j = 0` at bottom), `src/ui/ -> src/webgpu/ -> src/sim/` inward dependencies, operator locality, the ADR-0021 single-engine rules and oracle hierarchy (no CPU/GPU parity requirement, no change to the frozen CPU solver, no physics gap closed by retiring its comparison, no Empirical / Golden-Value Output Snapshots of Coupled Simulations, Tier 1 scenarios free of lesson presets), and the ADRs the slice cites.
   - **G4 Readiness:** acceptance thresholds are numeric and measurable, and the gate would catch a wrong implementation.
4. **Report, Don't Fix:** Each stage returns its findings to the coordinating session with `send_message` and writes no shared file; never read conversation transcripts or an existing goldfish file. The coordinator writes the findings (`G<stage>-<n>`, severity 🔴 Blocker / 🟡 Major / 🟢 Nit, slice location, `file:line` evidence, suggestion) to `.agent/tmp/phase-<ID>-goldfish.md`. The Goldfish edits neither code nor the ladder; the only file it may append to is `docs/logs/GOLDFISH-LOG.md`, where it logs the friction of doing the review (not findings about the phase) in the standard format, ending with at least one entry.
5. **Elephant Resolves:** The elephant verifies each finding, assigns FIX / DEFER / REJECT, edits the phase spec, and records one line per finding:
   ```bash
   npx tsx scripts/ladder.ts note <ID> "Goldfish G2-3 🔴 FIX: <what changed in the spec>"
   ```
   At most one re-review, and only when a 🔴 Blocker changed the spec materially. Physics targets are never softened to resolve a finding.

---

## 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`)

Run execution in a new session that did not perform the Goldfish review, after the elephant has resolved its findings.

1. **Start Phase & Load 1-Hop Brief:**
   ```bash
   npx tsx scripts/ladder.ts start <ID> && cat .agent/tmp/phase-<ID>-handoff.md
   ```
2. **Implement Strictly Within Scope:**
   - Follow the phase's `Architectural / Design Description`, `Open Checkpoints / Notes`, and `Agent Prompt`.
   - Respect all `AGENTS.md` invariants, including the ADR-0021 single-engine rules.
3. **Run Verification Gate:**
   ```bash
   npm run typecheck && npm test
   ```
   (Plus `bash scripts/test-gpu.sh` whenever `src/sim/` or `src/webgpu/` is touched, and `npm run build` for UI entry-point verification.)
   When `docs/audits/<ID>-mutants.json` exists, also run `npm run mutation:hardened -- docs/audits/<ID>-mutants.json`: `ladder done` refuses the phase unless the report has 0 INVALID, 0 SURVIVED, a matching `mutantsSha256` and a clean `src/` (`AGENTS.md` §13).
4. **Record Downstream `[Handoff Note]` Items & Mark `DONE`:**
   - Log any new contracts, helper signatures, or state invariants that downstream phases depend on:
     ```bash
     npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<concise downstream handoff note>"
     ```
   - Append the friction met during the phase to `docs/logs/WORKER-LOG.md` in the standard format (at least one entry; severity `none` if nothing went wrong), also when the phase ends `BLOCKED`.
   - Mark the completed phase `DONE` (automatically promoting newly unblocked downstream phases to `READY`):
     ```bash
     npx tsx scripts/ladder.ts done <ID>
     ```

---

## 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`)

After implementation (or before closing out a milestone), verify that the actual implementation in `src/` matches `docs/IMPLEMENTATION-LADDER.md` and `docs/UI-UX-SPEC.md`:

1. Export the phase slice (`npx tsx scripts/ladder.ts export-slice <ID> --no-clip`) and inspect the git diff (`git --no-optional-locks diff --stat HEAD~1..HEAD`, `HEAD~2..HEAD` for a two-commit mutation phase, or the working tree diff).
2. Check every deliverable in `Functional Description`, `Architectural / Design Description`, and `docs/UI-UX-SPEC.md` against the modified files in `src/` and `tests/`.
3. If any drift or deferred edge case is found, either remediate it immediately in code/tests or record an explicit handoff note on the appropriate downstream phase via `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<drift remediation note>"`.
4. **Triage the friction logs:** read every `open` entry in `docs/logs/ELEPHANT-LOG.md`, `GOLDFISH-LOG.md` and `WORKER-LOG.md`, set its **Status** (`adopted → <commit or file § section>`, `scheduled → <phase ID>`, `rejected: <reason>`, `duplicate of …`), and turn recurring friction into edits to the skills, `AGENTS.md`, the Worker Contract or the tools. Log your own friction from this audit in `ELEPHANT-LOG.md`.
5. **Update the references in the same audit** (rules: `docs/EXTERNAL-ELEPHANT-WORKFLOW.md`, Step 5): run `npm run headers:audit` (0 errors required) and correct the `@scope` / `@anti-scope` / `@invariants` / `@see` headers of every module in the diff; append a dated amendment to any ADR whose decision changed; update `docs/architecture.md`, `README.md`, `docs/llms.txt`, the skills and `docs/KNOWN-INCONSISTENCIES.md`; then run `npm run graph:docs` and `npm test`. Header format: `@module <repo-relative path> — <description>`, one `@see` target per line, each invariant on one line starting with `- ` in EARS form.

---

## 5. Generating the External Elephant Checkpoint Bundle (`npm run elephant:pack`)

At phase boundaries (every 1–2 completed phases), generate a self-contained context pack to upload into a **fresh External Elephant chat session**:

```bash
npm run elephant:pack -- --phase <NEXT_ID>
# or via the ladder CLI:
npx tsx scripts/ladder.ts pack for elephant phase <NEXT_ID>
```

- **Default Content:** Includes `docs/IMPLEMENTATION-LADDER.md`, `docs/UI-UX-SPEC.md`, `index.html`, and full `src/` tree in inward layer order (`src/sim` -> `src/webgpu` -> `src/ui`), plus any phase-referenced test/doc files mentioned in backticks and git-modified files.
- **Opt-In Reduction & Filtering Flags:**
  - `--diff-only` (or `--changed-only`): Minimal delta mode (only ladder spec, UI/UX spec, git-modified files, and explicit `--files`).
  - `--smart` (or `--phase-only`): Includes specs, git-modified files, and any files referenced in backticks inside the target phase's 1-hop brief + upstream/downstream phases.
  - `--only <prefixes>`: Restricts code extracts to matching path prefixes (e.g. `--only src/webgpu,src/ui,index.html`).
  - `--exclude <prefixes>`: Excludes matching path prefixes (e.g. `--exclude src/sim`).
  - `--no-spec`: Omits `docs/UI-UX-SPEC.md`.
  - `--include-tests` / `--include-scripts`: Includes `tests/**/*.ts` or `scripts/**/*.ts`.
  - `--since <git-ref>`: Customizes the git diff base (defaults to `HEAD~1` plus dirty working tree changes).
  - `--files <path1,path2,...>`: Explicitly includes additional files in Section 4.
  - `--clip`: Copies the full artifact to Windows clipboard via `clip.exe`.
- **Output:** Writes `artifacts/elephant-pack-<phase-or-YYYYMMDD-HHMM>.md` and `artifacts/elephant-pack-latest.md` (git-ignored). Upload `artifacts/elephant-pack-latest.md` into a fresh External Elephant chat to review the completed phase extract and refine the next phase's prompt before running `/ladder execute phase <NEXT_ID>`.
