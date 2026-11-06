# External Elephant + Local DAG Ladder Workflow

This document defines the **External Elephant + Local DAG Ladder** workflow used to orchestrate multi-phase engineering, WebGPU shader/UI evolution, and physics curriculum authoring in **Electron Canvas**.

The workflow follows the Elephant–Goldfish Model (EGM, `github.com/google/elephant-goldfish-model`): *design with an elephant, review with a goldfish*. An elephant holds the long project context and writes the specification; goldfish reviewers see only the specification and the source it references, so they expose the assumptions the elephant no longer notices it is making.

---

## 1. Concept & Motivation: Hybrid Elephant–Goldfish Architecture

Large-scale simulation and UI engineering requires balancing two opposing cognitive modes:
1. **Elephant Memory (Global Architectural & Pedagogical Continuity):** Remembering how Phase `5A` shell geometry, Phase `5B` `PointerArbiter` / dynamic grid resizing, Phase `5C` multi-probe color channels, Phase `5D` dual-trace oscilloscope & 1D band profiles, Phase `5E` storyboard interpolation, and Phase `6.0`–`6D` semiconductor device physics fit together as a single coherent curriculum.
2. **Goldfish Focus (Zero-Assumption Review & Local Execution):** Reviewing and executing one bounded phase at a time with strict 1-hop context isolation (`Upstream Deps -> Active Phase -> Downstream Deps`) and checking claims against the actual code in `src/` without carrying over stale conversational assumptions.

Rather than relying on a single long-lived local coding session whose context window slowly fills with trial-and-error logs, this workflow splits responsibilities into a **hybrid human-in-the-loop architecture**:

| Role | Environment | Responsibilities |
| :--- | :--- | :--- |
| **The Elephant** | **Claude Code** in the repository (since November 2026). A frontier chat (Gemini App, ChatGPT, Claude Web) fed with elephant packs remains a supported alternative. | Macro-architecture, physics pedagogy, multi-phase curriculum design, writing and revising phase specs and prompts, resolving goldfish findings, and post-execution drift audits that measure claims by running the simulation. The elephant does not implement phases. |
| **The Goldfish** | A **fresh Google Antigravity session or subagent** per review, never the worker's session | Pre-execution review of a single phase slice with zero conversation history. Produces findings only; edits neither code nor the ladder. |
| **The Worker** | A **separate, fresh Google Antigravity session** (Gemini Argon) invoking `/ladder execute phase <ID>` | 1-hop phase implementation, the verification gate, downstream handoff notes, and `ladder done`. |
| **The Living DAG Spine** | `docs/IMPLEMENTATION-LADDER.md` + `scripts/ladder.ts` | Deterministic single source of truth on disk storing the DAG status matrix, 9-section phase specs, and `[Handoff Note]` checkpoints. |
| **The Human** | You | Arbitrates trade-offs the elephant cannot settle alone, approves resolved specs before execution, and relays between sessions. |

> [!IMPORTANT]
> **Session separation rules.**
> 1. A goldfish review is only valid in a context that has seen nothing but the slice and the files it references. A review run inside the elephant's or the worker's conversation is not a goldfish review; if a fresh context cannot be created, skip the review rather than run it in place.
> 2. The goldfish session and the worker session for the same phase are never the same session. After the elephant resolves the findings, the worker starts fresh from the revised prompt.
> 3. The elephant never implements a phase it will later audit; its value is independent review.

> [!NOTE]
> **Validation history:** The pattern was first tested and validated with the Google Gemini App as the External Elephant paired with Gemini Argon inside Google Antigravity as the local execution and review agent. Since November 2026 Claude Code acts as the elephant and reads the live repository directly. Using a different model family for the goldfish than for the elephant is deliberate: it gives the review a second set of blind spots instead of the same one.

---

## 2. Elephant Context: Live Repository or Artifact Packs (`elephant-pack-latest.md`)

**Claude Code elephant (default):** reads the live repository, CodeGraph and the ladder directly, and measures behavior with `npm run measure` and the test suites. It does not need elephant packs. To keep its context clean it should still start a fresh session every few phases; durable decisions live in the ladder, not in the conversation.

**Chat elephant (alternative):** a web/app chat cannot see the repository, so it needs a curated pack. Even in frontier chats with large context windows, keeping a single conversation open across 10+ implementation phases introduces **transformer attention dilution ("ghost context")**:
- Early brainstorming drafts, superseded DOM layouts, or rejected shader bindings remain in earlier turns and subtly bias later recommendations.
- The external chat cannot see the exact code changes made by the local execution agent unless they are curated and injected explicitly.

By running `npm run elephant:pack` (or `/ladder pack for elephant`) every 1–2 phases and uploading `artifacts/elephant-pack-latest.md` into a **brand-new chat session**, you get the best of both worlds:
1. **Zero Ghost Context:** All superseded intermediate drafts disappear; only the canonical validated `docs/IMPLEMENTATION-LADDER.md` and actual committed/modified `src/` files are present.
2. **Fresh Eyes at the Macro Level:** Because the fresh chat did not write the code in Section 4, it reviews the worker's implementation adversarially before approving or refining the next phase prompt.
3. **Self-Contained Bootstrap:** Section 1 of `artifacts/elephant-pack-latest.md` automatically primes the fresh chat with Electron Canvas's non-negotiable invariants (`src/ui/ -> src/webgpu/ -> src/sim/`, `maxStorageBuffersPerShaderStage <= 8`, `@workgroup_size <= 256`, `y-up` grid coordinates where `j = 0` is the bottom row, and the ADR-0021 first-principles invariants) and output conventions.

---

## 3. The Phase Loop Diagram & Commands

```mermaid
flowchart LR
  S1["1. Elephant: spec & prompt<br/>ladder scaffold / edit"] --> S2["2. Goldfish review (fresh session)<br/>/ladder goldfish ID"]
  S2 --> S3["3. Elephant: resolve findings<br/>ladder note ID"]
  S3 -->|"Blockers changed the spec<br/>(one re-review max)"| S2
  S3 --> S4["4. Worker (new session)<br/>/ladder execute phase ID"]
  S4 --> S5["5. Elephant: drift audit<br/>/ladder drift ID"]
  S5 --> S1
```

### Step 1 — Elephant Writes or Revises the Phase Spec
The elephant scaffolds new phases (`npx tsx scripts/ladder.ts scaffold ...`) or edits an existing phase block, fills the `Functional Description`, `Architectural / Design Description`, and `Prompt for the Implementation Agent`, and runs `npx tsx scripts/ladder.ts validate`.

Before the spec goes to the Goldfish, the elephant runs a **code-fit pass** on it. `validate` checks only the phase structure and its dependencies, and a spec written from memory spends the Goldfish review on errors the elephant could have found. The pass runs in the elephant's own session and does not replace the Goldfish review. Work through each item that applies:

1. **Verify:** open every file, symbol, field and DOM id the spec names in the live tree. A claim about what a function does needs its body read, not just its name. Check `docs/KNOWN-INCONSISTENCIES.md` for the area.
2. **Measure:** run anything the spec states as fact (counts, values, current behaviour) and do not derive it. Say how it was measured.
3. **Enumerate:** when the spec defines a set (runtime controls, call sites, presets, code paths), list that set from the code, not from memory.
4. **Removed behaviour:** when the spec removes, skips or moves a call, list everything that call and its callers also did, and say what happens to each.
5. **Stale input:** for each value read from storage, a URL or a file, say what happens when it is old, missing or invalid.
6. **Round trip:** for each saved state, compare its fields with what the running session holds, and require a field-by-field test.
7. **Prototype:** when a required behaviour changes control flow, apply it in a disposable copy and run the existing test suites there, following the whole path including later callers. A custom probe alone is not enough. In a multi-stage phase, prototype every Stage, not only the first fix found.

When a spec, skill or instruction states how Antigravity or another harness behaves, and the elephant has not seen that behaviour confirmed by a worker, reviewer or log, mark the claim `unverified` in the text. Remove the mark only when someone has observed it from inside that harness.

The pass covers a phase's whole spec, not only what changed. Run it on every phase before its Goldfish review, and again when a phase written earlier becomes `READY`, because the code has moved since. Blocked phases wait: their upstream phases will change the code they cite. Record it with `npm run ladder note <ID> "Code-fit pass <YYYY-MM-DD>: <what was checked and measured>"`. The CLI enforces this: `npm run ladder handoff <ID>` refuses a phase without that note, `export-slice` warns, and `npm run ladder done` names each newly `READY` phase that still needs the pass. A phase that skips its Goldfish review still needs the pass. A later spec edit does not clear the note, so rerun the items the edit touches.

Before marking phases **In parallel** in the Recommended Execution Order, compare them by more than DAG edges: list the source files each one edits and the presets or physics each one measures. If they share either, add a dependency edge or run them in sequence. The DAG alone does not show this.

### Step 2 — Goldfish Review in a Fresh Session
Export the slice and hand it to a fresh Antigravity session (or subagents spawned from one), following the protocol in [§5](#5-goldfish-review-protocol):
```text
/ladder goldfish <ID>
```
The goldfish writes its findings to `.agent/tmp/phase-<ID>-goldfish.md` and stops. Small, mechanical phases may skip this step at the human's discretion; physics, shader and cross-layer phases should not.

Two phases that depend on each other's oracles or contracts, such as a verification phase and the fix it pins, may share one combined review: export both slices, name both in the prompt, and resolve the findings on each phase. Each phase still runs in its own worker session.

### Step 3 — Elephant Resolves the Findings
The elephant reads `.agent/tmp/phase-<ID>-goldfish.md`, verifies each finding against the code, and records a disposition for every one ([§6](#6-resolving-findings)). It then edits the phase spec and prompt. If a 🔴 Blocker changed the spec materially, one re-review with a new fresh goldfish is allowed; remaining findings after that are recorded as accepted trade-offs. The human approves the resolved spec.

### Step 4 — Worker Executes in a New Session
In a **new** Antigravity session (not the goldfish's):
```text
/ladder execute phase <ID>
```
`scripts/ladder.ts` refuses a missing or stale handoff file, marks Phase `<ID>` as `IN_PROGRESS`, and the agent reads only `.agent/tmp/phase-<ID>-handoff.md`, keeping unrelated future phases out of the working prompt (see [Worker Handoff Files](#worker-handoff-files-november-2026)). The worker is bound by the **Worker Contract** at the top of `docs/IMPLEMENTATION-LADDER.md`: `[Handoff Note]` items override the spec text above them, physics claims are measured on both engines over 3 seeds (`npm run measure`), and a target that cannot be met is recorded and the phase set to `BLOCKED` rather than softened. Once `npm run typecheck`, `npm test`, and `npm run test:gpu` pass, the worker records handoff notes and closes the phase:
```text
/ladder add note to <DOWNSTREAM_ID> "<interface or hook-point handoff note>"
/ladder mark <ID> as done
```
The worker also appends its friction to `docs/logs/WORKER-LOG.md` (Worker Contract item 9; the generated prompt repeats it), whether the phase ends `DONE` or `BLOCKED`.

Marking `<ID>` as `DONE` automatically promotes any newly unblocked downstream phases in `docs/IMPLEMENTATION-LADDER.md` from `BLOCKED` to `READY`.

### Step 5 — Elephant Drift Audit
The elephant audits the completed code against the spec (`/ladder drift <ID>`, with `HEAD~1..HEAD` for a standard phase and `HEAD~2..HEAD` for a two-commit mutation phase), runs the simulation to check physical claims rather than trusting commit messages, and feeds any remediation into the next phase.

The drift audit also covers **references** — every place that describes the code the phase changed — and the elephant updates them in the same audit rather than logging them for later:
1. **Module contract headers.** Run `npm run headers:audit` (it must report 0 errors) and read the `@scope`, `@anti-scope`, `@invariants` and `@see` of every module in the phase diff. Fix renamed or removed symbols, invariants the code no longer satisfies, and `@see` links that point at the wrong or a superseded ADR. Keep the format the contracts index parses: `@module <repo-relative path> — <description>`, one `@see` target per line, each invariant on a single line starting with `- ` and phrased in EARS (`WHEN … THE <module> SHALL …`).
2. **ADRs.** If the phase changed a decision an ADR records, append a dated `## Amendment (<Month YYYY>) — <topic>` that says which earlier text it supersedes. Never rewrite history.
3. **Docs and indexes.** Update `docs/architecture.md`, `README.md`, `docs/llms.txt` and the skills where they describe the changed behaviour; move fixed items in `docs/KNOWN-INCONSISTENCIES.md` to the resolved list and add new rule-vs-code contradictions with their owning phase. Cite symbols and files rather than copying tuned constants.
4. **Friction logs.** Triage every `open` entry in the three logs (§7), not only the phase's own, tell the owner how many stay open, and log the audit's own friction in `docs/logs/ELEPHANT-LOG.md`.
5. **Regenerate and verify.** Run `npm run graph:docs` (or let the pre-commit hook do it) so `docs/generated/MODULE-CONTRACTS.md` matches, and `npm test`, which includes the header check.
6. **Test cases and pins.** When a downstream phase names test cases, recount them against the code in the audit of the phase that wrote them. When a phase flips an `it.fails` pin, check that the test's title and comments no longer describe the old failure.
7. **Mutation reports.** An audit edit to `src/` or `tests/`, even to a comment, moves them past the report's `gitHead`. Commit the edit, run `npm run mutation:hardened` on the phase's spec again, and commit the new report.

With a chat elephant, generate a pack first:
```bash
npm run elephant:pack -- --phase <NEXT_ID>
# or via slash command:
/ladder pack for elephant phase <NEXT_ID>
```
This writes both a timestamped/phase archive (`artifacts/elephant-pack-<NEXT_ID>.md`) and `artifacts/elephant-pack-latest.md` containing:
- **Section 1:** External Elephant Bootstrap Prompt & Non-Negotiable Invariants.
- **Section 2:** Live Ladder DAG State, Implementable Nodes, and the 1-Hop Brief of `<NEXT_ID>`.
- **Section 3:** Recent Git Commits & Diff Stat (`git --no-optional-locks`).
- **Section 4:** **Production Code & Context Extract:**
  - **Default (Full Production Code):** Includes `docs/IMPLEMENTATION-LADDER.md`, `docs/UI-UX-SPEC.md`, `index.html`, full `src/` tree organized in deterministic inward layer order (`src/sim/**` -> `src/webgpu/**` -> `src/ui/**`), phase-relevant test/doc files mentioned in backticks in the target phase, and git-modified files since `sinceRef`.
  - **Opt-In Reduction & Filtering Flags:**
    - `--diff-only` (or `--changed-only`): Minimal delta mode (only ladder spec, UI/UX spec, git-modified files, and explicit `--files`).
    - `--smart` (or `--phase-only`): Includes specs, git-modified files, and any files referenced in backticks inside the target phase's 1-hop brief + upstream/downstream phases.
    - `--only <prefixes>`: Restricts code extracts to matching path prefixes (e.g. `--only src/webgpu,src/ui,index.html`).
    - `--exclude <prefixes>`: Excludes matching path prefixes (e.g. `--exclude src/sim`).
    - `--no-spec`: Omits `docs/UI-UX-SPEC.md`.
    - `--include-tests` / `--include-scripts`: Includes `tests/**/*.ts` or `scripts/**/*.ts`.
    - `--clip`: Copies the generated pack to Windows clipboard via `clip.exe`.

Upload or paste `artifacts/elephant-pack-latest.md` into a **fresh chat** with a prompt such as:
> *"Audit the completed phase code in Section 4 against our spec, check the handoff notes in Section 2, and output any refinements or ready-to-run prompt adjustments for Phase `<NEXT_ID>`."*

---

## 4. Quick Command Reference

| Workflow Action | `/ladder` Command | CLI / `npm` Equivalent |
| :--- | :--- | :--- |
| **Inspect full DAG & edges** | `/ladder get dag` | `npm run ladder status` |
| **List implementable (unblocked) nodes** | `/ladder get implementable nodes` | `npm run ladder:ready` |
| **Validate DAG schema & acyclicity** | `/ladder validate` | `npm run ladder:validate` |
| **Goldfish review of phase `<ID>`** | `/ladder goldfish <ID>` | `npx tsx scripts/ladder.ts export-slice <ID>` + [§5](#5-goldfish-review-protocol) |
| **Scaffold a new phase into the DAG** | `/ladder add phase <ID> "<Title>" --after <UP> --before <DOWN>` | `npx tsx scripts/ladder.ts scaffold <ID> "<Title>" --after <UP> --before <DOWN>` |
| **Execute phase `<ID>` end-to-end** | `/ladder execute phase <ID>` | `npx tsx scripts/ladder.ts start <ID>` |
| **Post-execution code-vs-spec audit** | `/ladder drift <ID>` | `npx tsx scripts/ladder.ts export-slice <ID>` + git diff audit + `npm run headers:audit` |
| **Append downstream handoff note** | `/ladder add note to <ID> "<text>"` | `npx tsx scripts/ladder.ts note <ID> "<text>"` |
| **Generate External Elephant artifact pack** | `/ladder pack for elephant phase <ID>` | `npm run elephant:pack -- --phase <ID>` |

---

## 5. Goldfish Review Protocol

### 5.1 Inputs and Isolation
1. Export the slice: `npx tsx scripts/ladder.ts export-slice <ID> --no-clip` writes `.agent/tmp/phase-<ID>-slice.md`.
2. Each goldfish reviewer receives only:
   - `.agent/tmp/phase-<ID>-slice.md`;
   - the files, symbols, ADRs and tests the slice references, read from the live working tree (`codegraph_explore` for code);
   - `AGENTS.md` as the project's invariant list.
3. A goldfish never receives the full `docs/IMPLEMENTATION-LADDER.md`, an elephant pack, the elephant's reasoning, or any earlier conversation. If the slice is not self-contained, that is a finding, not a reason to go and read more of the ladder.
4. A goldfish never reads Antigravity conversation transcripts (`~/.gemini/antigravity/brain/`) or an existing `.agent/tmp/phase-*-goldfish*.md`. Subagents do not inherit the parent conversation, but `read_file` can reach both, so isolation depends on this rule.
5. A read-only session does not start the Graphify daemon, which writes to the repo.

### 5.2 Review Stages
Run each stage as its own fresh reviewer: an Antigravity subagent (`invoke_subagent`) spawned from a fresh Goldfish session, otherwise a separate new chat. That session is the coordinator; it never comes from a worker or elephant session. Stages G1 and G2 matter most and should always run; G3 and G4 may be skipped for UI-only or tooling-only phases.

| Stage | Reviewer question | What it checks |
| :--- | :--- | :--- |
| **G1 — Comprehension** | *Could a newcomer implement this from the slice alone?* | Writes a short paraphrase of the phase goal, deliverables and acceptance gate, then lists every term, value or decision it had to guess. A paraphrase that differs from the spec's intent is itself a finding. |
| **G2 — Code fit** | *Does the code the slice describes actually exist as described?* | Every referenced file, symbol, signature, line range, DOM selector, buffer binding, uniform offset and test name is checked against the live tree, and against the `@scope` / `@invariants` headers of the modules the phase touches (a header that contradicts the plan is a finding). Missing hook points, renamed symbols and storage-buffer counts that would exceed 8 per stage are typical findings. |
| **G3 — Physics & invariants** | *Does the plan break a project invariant?* | The plan is checked against `AGENTS.md` §3–§4 and §8 and the ADRs it cites: operator locality, the ADR-0021 single-engine rules and oracle hierarchy (a plan may not add CPU/GPU parity, change the frozen CPU solver, close a physics gap by retiring its comparison, store Empirical / Golden-Value Output Snapshots of Coupled Simulations, or tie a Tier 1 scenario to a lesson preset), curl-preserving coupling, no snapping, no lumped-element shortcuts, the stability gate, layer direction, workgroup limits. |
| **G4 — Readiness** | *Will the worker know when it is done, and will the gate catch a wrong implementation?* | Acceptance thresholds are numeric and measurable (`npm run measure`, named tests), the gate names its commands, failure modes have a stated response, and no target has been softened to make it pass. |

### 5.3 Output Format
Each stage returns its findings to the coordinator with `send_message` and touches no shared file, so a later stage cannot read an earlier stage's findings and parallel stages cannot overwrite each other. The coordinator then writes `.agent/tmp/phase-<ID>-goldfish.md` (git-ignored) with one heading per stage, and returns only the file path to the chat. A re-review writes to `phase-<ID>-goldfish-2.md`. Without subagents, run the stages in order in separate chats. Each finding uses this shape (the example is illustrative, not a real finding):

```markdown
### G2-3 🔴 Blocker — `stageDeposit` has no `bondMask` parameter
- **Slice location:** Architectural / Design Description, bullet 4
- **Evidence:** `src/sim/stages.ts:212` — signature is `stageDeposit(world, grid)`
- **Why it matters:** The prompt tells the worker to thread the mask through a parameter that does not exist; the worker will invent a signature.
- **Suggestion:** Name the real entry point or add the parameter to the spec explicitly.
```

Severities: **🔴 Blocker** (the worker would build the wrong thing or break an invariant), **🟡 Major** (likely rework or an unmeasurable gate), **🟢 Nit** (wording, clarity). Goldfish reviewers report findings only; they do not edit code, the ladder, or notes. The one other file a goldfish writes is its friction log, `docs/logs/GOLDFISH-LOG.md` (§7).

Every report opens with the slice's Stage headings and prompt step numbers copied verbatim, and the elephant compares them with the slice before reading any finding. A numeric or symbol claim quotes the exact line of code it rests on.

### 5.4 Ready-to-Paste Goldfish Prompt
Paste into a fresh Antigravity session, replacing `<ID>` and `<STAGES>`:

```text
You are a Goldfish reviewer for Electron Canvas Phase <ID>. You have no prior context and must not look for any.
Read only .agent/tmp/phase-<ID>-slice.md, AGENTS.md, and the files, symbols, ADRs and tests the slice references
(use codegraph_explore for code). Do not open docs/IMPLEMENTATION-LADDER.md or any elephant pack.
Do not read conversation transcripts or any existing .agent/tmp/phase-*-goldfish*.md, and do not start the Graphify daemon.
Run stages <STAGES> from docs/EXTERNAL-ELEPHANT-WORKFLOW.md §5.2, each in its own fresh subagent if you can spawn one.
Each subagent returns its findings to you with send_message and writes no shared file.
Then write all findings in the §5.3 format to .agent/tmp/phase-<ID>-goldfish.md and reply with that path only.
Then append the friction you met while reviewing (not findings about the phase) to docs/logs/GOLDFISH-LOG.md
in the format from docs/logs/README.md, at least one entry (severity none if nothing went wrong).
Do not edit code, the ladder, or ladder notes. Do not start implementing the phase.
```

### 5.5 Using the EGM Plugin Instead
The upstream EGM plugin (`egm-review`) is not installed here. If it is added, it can drive the same review when the Antigravity session exposes `invoke_subagent`; it stops by design if it cannot spawn fresh subagents. If you use it: point it at `.agent/tmp/phase-<ID>-slice.md`, choose the **Consolidated report** preset, and hand the resulting report to the elephant. Do not run `egm-resolve` in Antigravity: it would edit the exported slice rather than the ladder, and resolution belongs to the elephant. EGM's generic rubrics do not know this project's physics invariants, so keep stage G3 from §5.2 even when EGM covers the others.

---

## 6. Resolving Findings

The elephant resolves every finding before the worker starts:

1. Verify the finding against the code; goldfish reviewers can be wrong too.
2. Assign a disposition:
   - **FIX** — edit the phase spec and prompt in `docs/IMPLEMENTATION-LADDER.md`.
   - **DEFER** — move the concern to a named downstream phase with `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "..."`.
   - **REJECT** — the finding is wrong or out of scope; state why.
3. Record one line per finding on the phase itself so the worker and later audits can see what was decided:
   ```bash
   npx tsx scripts/ladder.ts note <ID> "Goldfish G2-3 🔴 FIX: spec now names stageDeposit(world, grid, bondMask) and adds the parameter."
   ```
4. Allow at most one re-review by a new fresh goldfish, and only when a 🔴 Blocker changed the spec materially. Findings still open after that are recorded as accepted trade-offs.
5. A finding that shows a physics target cannot currently be met is never resolved by softening the target; schedule a fix phase instead.
6. Run `npx tsx scripts/ladder.ts validate`, then the human approves the resolved spec before Step 4.
7. Run `npx tsx scripts/ladder.ts handoff <ID>` to generate the worker's file, after rewriting any prompt step the resolution superseded.

---

## 7. Friction Logs

Each role records what made its job harder than it should have been, so the skills, `AGENTS.md`, the Worker Contract, the ladder prompts and the tools can be improved from evidence rather than memory.

| Role | Log | When it writes |
| :--- | :--- | :--- |
| Elephant | `docs/logs/ELEPHANT-LOG.md` | While writing specs and prompts, resolving goldfish findings, and running drift audits. |
| Goldfish | `docs/logs/GOLDFISH-LOG.md` | At the end of every review, plus as friction happens. |
| Worker | `docs/logs/WORKER-LOG.md` | During and at the end of every phase, including phases that end `BLOCKED`. |

All three use the same entry format, defined with its severities and categories in `docs/logs/README.md`:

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

Rules: append to your own log only; one entry per friction, written when it happens; at least one entry per task (severity `none` if nothing went wrong); facts, not blame, and no secrets; always propose a concrete fix. Only the elephant changes **Status**, during triage at each drift audit: `adopted → <commit or file § section>`, `scheduled → <phase ID>`, `rejected: <reason>`, or `duplicate of …`. Recurring friction (same category and cause) is fixed first.

## Worker Handoff Files (November 2026)

The worker no longer reads `docs/IMPLEMENTATION-LADDER.md`. After the Goldfish findings are resolved, the elephant runs `npm run ladder handoff <ID>`, which writes `.agent/tmp/phase-<ID>-handoff.md` and prints a short prompt to paste into the worker session.

- **Contents:** the Worker Contract, then the phase brief: spec, checkpoints, binding notes, agent prompt and handoff rules. Raw Goldfish reports stay out, so a worker never sees a rejected suggestion.
- **Source of truth:** the ladder. The handoff file is a generated view, and it is never edited by hand.
- **Staleness:** the file carries a fingerprint of the Worker Contract and the phase block, ignoring the `Status` line. `npm run ladder start <ID>` refuses a missing or stale file, and `npm run ladder prompt <ID>` warns about one.
- **Superseded steps:** when a resolution replaces a prompt step, rewrite the step in the phase instead of stacking a note on top of it.
