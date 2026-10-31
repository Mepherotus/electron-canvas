# External Elephant + Local DAG Ladder Workflow

This document defines the **External Elephant + Local DAG Ladder** workflow used to orchestrate multi-phase engineering, WebGPU shader/UI evolution, and physics curriculum authoring in **Electron Canvas**.

---

## 1. Concept & Motivation: Hybrid Elephant–Goldfish Architecture

Large-scale simulation and UI engineering requires balancing two opposing cognitive modes:
1. **Elephant Memory (Global Architectural & Pedagogical Continuity):** Remembering how Phase `5A` shell geometry, Phase `5B` `PointerArbiter` / dynamic grid resizing, Phase `5C` multi-probe color channels, Phase `5D` dual-trace oscilloscope & 1D band profiles, Phase `5E` storyboard interpolation, and Phase `6.0`–`6D` semiconductor device physics fit together as a single coherent curriculum.
2. **Goldfish Focus (Zero-Assumption Local Execution & Verification):** Executing one bounded phase at a time with strict 1-hop context isolation (`Upstream Deps -> Active Phase -> Downstream Deps`) and auditing actual code in `src/` without carrying over stale conversational assumptions.

Rather than relying on a single long-lived local coding session whose context window slowly fills with trial-and-error logs, this workflow splits responsibilities into a **hybrid human-in-the-loop architecture**:

| Role | Environment | Responsibilities |
| :--- | :--- | :--- |
| **The External Elephant** | High-context frontier AI web/app chat (**Google Gemini App**, **ChatGPT**, **Claude Web**, etc.) | Macro-architecture, physics pedagogy, multi-phase curriculum design, adversarial spec refinement, cross-phase trade-off resolution, and code-vs-spec review of completed phase extracts. |
| **The Living DAG Spine** | `docs/IMPLEMENTATION-LADDER.md` + `scripts/ladder.ts` | Deterministic single source of truth on disk storing the DAG status matrix, 9-section phase specs, and `[Handoff Note]` checkpoints. |
| **The Local Execution & Goldfish Agent** | Local IDE agent (**Google Antigravity**) invoking `/ladder` | 1-hop phase execution (`/ladder execute phase <ID>`), zero-assumption pre-flight checks (`/ladder goldfish <ID>`), post-execution drift audits (`/ladder drift <ID>`), and artifact bundling (`npm run elephant:pack`). |

> [!IMPORTANT]
> **Validation & Testing Note:** While this External Elephant + Local DAG Ladder pattern is portable across frontier chat interfaces (**Google Gemini App**, **ChatGPT**, **Claude Web**, etc.) and local coding harnesses, **this workflow and artifact pipeline have been tested and validated specifically using the Google Gemini App as the External Elephant paired with Gemini Argon inside Google Antigravity as the local execution and review agent**.

---

## 2. Why Start Fresh External Elephant Chats via Artifact Packs (`elephant-pack-latest.md`)

Even in frontier web/app chats with large context windows, keeping a single conversation open across 10+ implementation phases introduces **transformer attention dilution ("ghost context")**:
- Early brainstorming drafts, superseded DOM layouts, or rejected shader bindings remain in earlier turns and subtly bias later recommendations.
- The external chat cannot see the exact code changes made by the local execution agent unless they are curated and injected explicitly.

By running `npm run elephant:pack` (or `/ladder pack for elephant`) every 1–2 phases and uploading `artifacts/elephant-pack-latest.md` into a **brand-new External Elephant chat session**, you get the best of both worlds:
1. **Zero Ghost Context:** All superseded intermediate drafts disappear; only the canonical validated `docs/IMPLEMENTATION-LADDER.md` and actual committed/modified `src/` files are present.
2. **True Goldfish Objectivity at the Macro Level:** Because the fresh External Elephant session did not write the code in Section 4, it reviews the local agent's implementation with fresh adversarial eyes before approving or refining the next phase prompt.
3. **Self-Contained Bootstrap:** Section 1 of `artifacts/elephant-pack-latest.md` automatically primes the fresh chat with Electron Canvas's non-negotiable invariants (`src/ui/ -> src/webgpu/ -> src/sim/`, `maxStorageBuffersPerShaderStage <= 8`, `@workgroup_size <= 256`, `y-up` grid coordinates where `j = 0` is the bottom row, and 100% CPU/WebGPU parity) and output conventions.

---

## 3. The 4-Step Phase Loop Diagram & Commands

```mermaid
flowchart LR
  S1["1. Execute Locally (1-Hop Context)<br/>/ladder execute phase ID"] --> S2["2. Local Goldfish Drift Check & Handoff<br/>/ladder drift ID & /ladder mark ID as done"]
  S2 --> S3["3. Pack Artifact for External Elephant<br/>npm run elephant:pack -- --phase NEXT_ID"]
  S3 --> S4["4. Consult External Elephant (Fresh Chat)<br/>Upload artifacts/elephant-pack-latest.md"]
  S4 --> S1
```

### Step 1 — Execute Locally (1-Hop Context)
In **Google Antigravity** (or your local agent harness), optionally run a pre-execution Goldfish check and then execute the target phase:
```text
/ladder goldfish <ID>
/ladder execute phase <ID>
```
Under the hood, `scripts/ladder.ts` marks Phase `<ID>` as `IN_PROGRESS` and feeds the agent only the 1-hop context envelope (`formatBriefEnvelope`), keeping unrelated future phases out of the working prompt.

### Step 2 — Local Goldfish Drift Check & Handoff Notes
Once `npm run typecheck`, `npm test`, and `npm run test:gpu` pass, audit the completed code against the spec and close out the phase:
```text
/ladder drift <ID>
/ladder add note to <DOWNSTREAM_ID> "<interface or hook-point handoff note>"
/ladder mark <ID> as done
```
Marking `<ID>` as `DONE` automatically promotes any newly unblocked downstream phases in `docs/IMPLEMENTATION-LADDER.md` from `BLOCKED` to `READY`.

### Step 3 — Pack Artifact for External Elephant
Generate the self-contained Markdown checkpoint bundle targeting the next phase:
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

### Step 4 — Consult External Elephant (Fresh Chat)
Open a **fresh chat** in the **Google Gemini App** (or ChatGPT / Claude Web) and upload or paste `artifacts/elephant-pack-latest.md` with a prompt such as:
> *"Audit the completed phase code in Section 4 against our spec, check the handoff notes in Section 2, and output any refinements or ready-to-run prompt adjustments for Phase `<NEXT_ID>`."*

Apply any returned `/ladder add note to <NEXT_ID> "..."` or `/ladder add phase ...` updates locally, and repeat from **Step 1**.

---

## 4. Quick Command Reference

| Workflow Action | `/ladder` Command | CLI / `npm` Equivalent |
| :--- | :--- | :--- |
| **Inspect full DAG & edges** | `/ladder get dag` | `npm run ladder status` |
| **List implementable (unblocked) nodes** | `/ladder get implementable nodes` | `npm run ladder:ready` |
| **Validate DAG schema & acyclicity** | `/ladder validate` | `npm run ladder:validate` |
| **Export isolated 1-hop phase slice** | `/ladder goldfish <ID>` | `npx tsx scripts/ladder.ts export-slice <ID>` |
| **Scaffold a new phase into the DAG** | `/ladder add phase <ID> "<Title>" --after <UP> --before <DOWN>` | `npx tsx scripts/ladder.ts scaffold <ID> "<Title>" --after <UP> --before <DOWN>` |
| **Execute phase `<ID>` end-to-end** | `/ladder execute phase <ID>` | `npx tsx scripts/ladder.ts start <ID>` |
| **Post-execution code-vs-spec audit** | `/ladder drift <ID>` | `npx tsx scripts/ladder.ts export-slice <ID>` + git diff audit |
| **Append downstream handoff note** | `/ladder add note to <ID> "<text>"` | `npx tsx scripts/ladder.ts note <ID> "<text>"` |
| **Generate External Elephant artifact pack** | `/ladder pack for elephant phase <ID>` | `npm run elephant:pack -- --phase <ID>` |
