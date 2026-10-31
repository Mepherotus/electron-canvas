---
name: external-elephant-ladder
description: Orchestrate multi-phase development using the External Elephant + Local DAG Ladder workflow, 1-hop context slicing, Goldfish drift audits, and elephant context artifact generation
---

# External Elephant + Local DAG Ladder Skill

Use this skill to orchestrate multi-phase engineering and curriculum work in **Electron Canvas** by pairing:
1. **The External Elephant** (high-context frontier chat session — tested and validated with **Google Gemini App** paired with **Gemini Argon** in **Google Antigravity**, and portable to ChatGPT / Claude Web) for macro-architecture, cross-phase curriculum planning, and adversarial code/spec review.
2. **The Local DAG Ladder (`scripts/ladder.ts` + `docs/IMPLEMENTATION-LADDER.md`)** for deterministic 1-hop context slicing, phase execution, Goldfish pre-flight checks, code-vs-spec drift audits, and checkpoint artifact generation (`scripts/elephant-pack.ts`).

---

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

## 2. Pre-Execution Goldfish Check (`export-slice <ID>` / `/ladder goldfish <ID>`)

Before executing a complex phase, run a zero-assumption **Goldfish Check** so stale assumptions or missing hook points are caught before editing code:

1. **Export Isolated 1-Hop Slice:**
   ```bash
   npx tsx scripts/ladder.ts export-slice <ID> --no-clip
   ```
   This writes `.agent/tmp/phase-<ID>-slice.md` containing only Phase `<ID>`'s 1-hop upstream/downstream envelope, functional/architectural spec, open checkpoints, and agent prompt.
2. **Audit Against Live `src/` with Zero Conversation Assumptions:**
   - Read `.agent/tmp/phase-<ID>-slice.md` and verify every referenced file, function signature, DOM ID, and buffer binding directly against `src/`, `index.html`, and `docs/UI-UX-SPEC.md`.
   - Check that no proposed change violates `maxStorageBuffersPerShaderStage <= 8`, `@workgroup_size <= 256`, `y-up` grid coordinates (`j = 0` at bottom), or `src/ui/ -> src/webgpu/ -> src/sim/` inward dependencies.
3. **Record Findings:**
   - Log any discovered hook-point adjustments or constraints into the phase's `Missing Information / TODOs` section:
     ```bash
     npx tsx scripts/ladder.ts note <ID> "<Goldfish audit finding or verified hook point>"
     ```

---

## 3. Executing a Phase with 1-Hop Context Isolation (`/ladder execute phase <ID>`)

1. **Start Phase & Load 1-Hop Brief:**
   ```bash
   npx tsx scripts/ladder.ts start <ID> && npx tsx scripts/ladder.ts get brief for phase <ID> --no-clip
   ```
2. **Implement Strictly Within Scope:**
   - Follow the phase's `Architectural / Design Description`, `Open Checkpoints / Notes`, and `Agent Prompt`.
   - Respect all `AGENTS.md` invariants and preserve 100% CPU/WebGPU physics parity.
3. **Run Verification Gate:**
   ```bash
   npm run typecheck && npm test
   ```
   (Plus `bash scripts/test-gpu.sh` whenever `src/sim/` or `src/webgpu/` is touched, and `npm run build` for UI entry-point verification.)
4. **Record Downstream `[Handoff Note]` Items & Mark `DONE`:**
   - Log any new contracts, helper signatures, or state invariants that downstream phases depend on:
     ```bash
     npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<concise downstream handoff note>"
     ```
   - Mark the completed phase `DONE` (automatically promoting newly unblocked downstream phases to `READY`):
     ```bash
     npx tsx scripts/ladder.ts done <ID>
     ```

---

## 4. Post-Execution Code-vs-Spec Drift Audit (`/ladder drift <ID>`)

After implementation (or before closing out a milestone), verify that the actual implementation in `src/` matches `docs/IMPLEMENTATION-LADDER.md` and `docs/UI-UX-SPEC.md`:

1. Export the phase slice (`npx tsx scripts/ladder.ts export-slice <ID> --no-clip`) and inspect the git diff (`git --no-optional-locks diff --stat HEAD~1..HEAD` or working tree diff).
2. Check every deliverable in `Functional Description`, `Architectural / Design Description`, and `docs/UI-UX-SPEC.md` against the modified files in `src/` and `tests/`.
3. If any drift or deferred edge case is found, either remediate it immediately in code/tests or record an explicit handoff note on the appropriate downstream phase via `npx tsx scripts/ladder.ts note <DOWNSTREAM_ID> "<drift remediation note>"`.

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
