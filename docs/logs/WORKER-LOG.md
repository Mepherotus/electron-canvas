# Worker Friction Log

Append-only friction log for **workers executing ladder phases**. Record friction met while implementing a phase: ambiguous prompts, missing hook points, broken commands, slow or misleading tests, environment problems, Worker Contract rules that were hard to follow.

Format, categories and rules: [README.md](README.md). Copy this template for every entry and append it at the end of the file:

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

---

## Entries

### 2026-11-04 | HOTFIX-1 | minor | spec
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing absolute step material semantics in `SimulationSession.applyLessonStep` (`src/ui/sessionController.ts`).
- **Friction:** `DEFAULT_MATERIALS[MaterialCode.Silicon]` defines `freeingEnergy: 1.5` and `bindingEnergy: 0.8`, whereas `updateMaterialSpec(code, patch)` sets `mat.freeingEnergy = mat.bindingEnergy` whenever `patch.bindingEnergy !== undefined && patch.freeingEnergy === undefined`, and `LessonStep.materialOverrides` has type `Partial<{ valenceElectrons: number; bondSlots: number; bindingEnergy: number; bondStiffness: number; energyOffset: number }>` (excluding `freeingEnergy`). Naively computing `target = { ...DEFAULT_MATERIALS[c], ...step.materialOverrides?.[c] }` leaves `target.freeingEnergy = 1.5` when `step.materialOverrides?.[c]` overrides `bindingEnergy: 0.04`.
- **Impact:** 1 extra `npm run typecheck` cycle (~15 s) to align `target.freeingEnergy = Math.max(0, Number(ov.bindingEnergy))` when `ov?.bindingEnergy !== undefined`.
- **Workaround:** Set `target.freeingEnergy = Math.max(0, Number(ov.bindingEnergy))` whenever `ov?.bindingEnergy !== undefined` before diffing `MaterialPatch` fields against `MATERIALS[c]`.
- **Suspected cause:** Legacy `freeingEnergy` field in `DEFAULT_MATERIALS` (`src/sim/materials.ts:102,114,126`) differs from `bindingEnergy` (`1.5` vs `0.8`) while `updateMaterialSpec` couples them when `freeingEnergy` is omitted from a patch.
- **Proposed fix:** `src/sim/materials.ts` → Unify `DEFAULT_MATERIALS[Silicon|Donor|Acceptor].freeingEnergy` with `bindingEnergy` (`0.8`) or document the `freeingEnergy` coupling in `MaterialPatch`.
- **Status:** scheduled → `PHYS-3`

### 2026-11-04 | DOCS-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Low)
- **Task:** Implementing Phase DOCS-1 remaining review items (F-3, F-4, F-5) across `AGENTS.md`, `.agent/workflows/ladder.md`, and `.agents/plugins/electron-canvas/skills/`.
- **Friction:** None — the 2026-11-04 Elephant handoff notes specified exact targets and diffs, and `HOTFIX-1` had already restored green `npm test`.
- **Impact:** 0 retries.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `scripts/elephant-pack.ts:222` → Include `[--include-spec]` in the `--help` usage string so CLI `--help` matches `parseCliArgs` and `AGENTS.md` §1/§12.
- **Status:** open

### 2026-11-04 | CI-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (Medium)
- **Task:** Adding `.github/workflows/ci.yml` for continuous integration on push to `main` and pull requests, verifying in a clean clone, and confirming the first GitHub Actions run on `main`.
- **Friction:** None — every CI step passed on the first run in both the clean `/tmp` clone and the GitHub-hosted runner (3m34s).
- **Impact:** 0 retries.
- **Workaround:** none
- **Suspected cause:** none
- **Proposed fix:** `scripts/graph-semantic.mjs` → Include `os.homedir() + '/.local/bin'` when resolving `graphify` so `npm run graph:semantic` finds `uv tool` installs even when the sandbox strips `~/.local/bin` from `PATH`.
- **Status:** rejected: the script already adds `~/.local/bin`, and `graphify` ran; `agy` was the missing tool, fixed in `scripts/graph-semantic.mjs`


### 2026-11-04 | UI-1 | none | workflow
- **Agent:** Worker · Antigravity / Gemini 4 Argon (High)
- **Task:** Implementing Phase UI-1 (Modified-Canvas Indicator, Snapshot Versioning & Pristine-Lesson Loading) and verifying on a clean `127.0.0.1:8124` origin.
- **Friction:** None — the Goldfish-reviewed handoff spec was complete and unambiguous; in our scratch CDP verification script, clicking `#btn-diff-confirm` (`confirmDiffDialog`) awaits `rebuildEngines(true)` (`WebGPUEngine.create`) before updating `localStorage` and `#canvas-diff-badge`, which takes ~800–1000 ms on headless Chrome over Vulkan/Dawn.
- **Impact:** 1 extra run of `capture-ui1.mjs` (~45 s) after replacing a fixed `sleep(500)` with a poll for `data-diff-state === 'pristine'`.
- **Workaround:** Poll `data-diff-state === 'pristine'` after `#btn-diff-confirm` click in the CDP verification script.
- **Suspected cause:** Async `WebGPUEngine.create` inside `BrowserApp.confirmDiffDialog` (`src/ui/app.ts:967`).
- **Proposed fix:** none
- **Status:** open
