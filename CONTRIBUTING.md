# Contributing to Electron Canvas

Thank you for helping improve Electron Canvas — an interactive, first-principles WebGPU
semiconductor and electrodynamics laboratory. This guide covers local setup, verification,
contributor discipline (human and AI), and the contributor license workflow.

## Local Setup

Requirements: Node.js 20 or newer and a WebGPU-capable desktop browser.

```bash
git clone https://github.com/Mepherotus/electron-canvas.git
cd electron-canvas
npm install

# Serve locally and on the LAN (rebuilds dist/app.js on every source change)
npm run serve:lan

# Or serve on localhost only
npm run serve

# Inspect the active server PID, port and network URLs
npm run server:info
```

Open `http://localhost:8124/` in a WebGPU-capable browser. See [README.md](README.md) for the
hosted demo links and late-2026 browser compatibility guidance.

## Verification

Run the same checks as CI (`.github/workflows/ci.yml`) before opening a pull request:

```bash
npm run typecheck
npm test
npm run build
npm run headers:audit
npm run export:lessons          # regenerate lessons/*.json; never hand-edit lessons/
npm run graph:docs -- --check   # or `npm run graph:docs` to regenerate docs/generated/
npm run roadmap -- --check      # or `npm run roadmap` to regenerate docs/ROADMAP.md
npm run ladder:validate
```

Whenever you change `src/sim/` or `src/webgpu/`, also run the serialized headless-Dawn GPU
suite (`bash scripts/test-gpu.sh` or `npm run test:gpu`). The full `llvmpipe` long suite
(`npm run test:long`) and the RTX suite (`npm run test:long:rtx`) are local-only and remain
mandatory for phases that touch the simulation; see [AGENTS.md](AGENTS.md) §1 for commands,
timeouts and gates. Check [docs/KNOWN-INCONSISTENCIES.md](docs/KNOWN-INCONSISTENCIES.md)
whenever prose and code appear to disagree — code and passing tests win.

## Human and AI Contributor Guidelines

Read [AGENTS.md](AGENTS.md) before editing and [docs/architecture.md](docs/architecture.md) for
the system topology. The project keeps a strict, first-principles engineering discipline:

- **Layering:** imports point inward only: `src/ui/` → `src/webgpu/` → `src/sim/`. `src/sim/`
  never imports `src/webgpu/`, DOM APIs or WebGPU; `src/webgpu/` never imports `src/ui/`.
- **Single engine:** WebGPU is the only time-stepping engine (ADR-0021). There is no CPU
  time-stepping fallback and no CPU/GPU parity requirement.
- **Headers:** every source file opens with its SPDX line and a structured `@module` header
  documenting `@scope`, `@anti-scope`, EARS `@invariants`, and `@see` links. Update the header
  in the same step as any contract change.
- **ADRs:** never rewrite an ADR; append `## Amendment (<Month YYYY>) — <topic>` and state what
  it supersedes.
- **Tests:** assert behaviour, not prose. Never weaken a threshold, skip or delete a test,
  loosen a conservation assertion, or weaken typecheck/config to make a change pass. Every gate
  stays green (`0` failed assertions, `0` skipped tests).
- **Physics discipline:** preserve discrete conservation and first-principles mechanisms; never
  add ad-hoc velocity kicks, coordinate snapping, lumped-element shortcuts, topology sniffing,
  or per-material collision-rate knobs. See [AGENTS.md](AGENTS.md) §4 and §8.
- **Worker Contract:** changes that go through the implementation ladder follow the concise
  Worker Contract and the elephant–goldfish review loop described in
  [AGENTS.md](AGENTS.md) and the ladder workflow skill.
- **Generated files:** never edit `lessons/*.json`, `docs/generated/`, or `docs/ROADMAP.md` by
  hand; regenerate them with their `npm run` scripts.

**No copied external copyleft snippets:** do not copy code, prose, or assets from external
copyleft projects into this repository. Every contribution must be compatible with
AGPL-3.0-only so future relicensing under FSFE FLA-2.0 Section 4 (OSI/FSF-approved licenses)
stays clean.

## Contributor License Agreement (FSFE FLA-2.0)

Electron Canvas uses the FSFE Fiduciary Licence Agreement 2.0 (`FLA-2.0`) for contributor
governance:

1. Read [CLA.md](CLA.md).
2. Append one row to [CLA-SIGNATURES.md](CLA-SIGNATURES.md) with your GitHub handle,
   `FLA-2.0`, and today's ISO date (`YYYY-MM-DD`) in your pull request. Do not alter `CLA.md`
   or existing signature rows.
3. Complete the CLA checkboxes in
   [.github/PULL_REQUEST_TEMPLATE.md](.github/PULL_REQUEST_TEMPLATE.md).
4. CI runs the fork-safe `cla-check` job (using the base-branch checker) to verify the pull
   request author has signed.

Contributions are accepted under AGPL-3.0-only; the CLA allows the project steward to accept
and relicense contributions under OSI/FSF-approved free and open-source licenses.
