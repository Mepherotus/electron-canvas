# Changelog

All notable changes to Electron Canvas are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.0.0] - 2026-12-24

### Added

- **Single WebGPU engine:** real-time 2D Maxwell–PIC simulation with covalent-bond dynamics on
  WebGPU (ADR-0021), including the Boris particle push, Esirkepov current deposition, Yee FDTD
  fields with a pad-buffered continuous Thevenin boundary closure, local reservoir carrier
  exchange, conservative valence-bond Hamiltonian, and zero-readback rendering.
- **Curriculum:** 14 shipped presets in `lessons/index.json` — 10 guided 4-step storyboard
  lessons (`L01` `f1-materials-first-principles`, `L02` `f2-field-before-flow`,
  `L03` `f1-wide-vs-narrow`, `L04` `f4-capacitor`, `L05` `f5-inductor`,
  `L06` `f7-silicon-temperature`, `L07` `f7b-extrinsic-doping`, `L08` `f8-pn-diode`,
  `L12` `f10-rc-lowpass`, `L13` `f11-rc-highpass`), 3 stepless interactive lessons
  (`f3-energy-through-field`, `f6-metal-temperature`, `f9-mosfet-transistor` — `f9`'s
  storyboard is scheduled for `6C` in v2.1), plus the `sandbox-editor` free authoring sandbox.
  `L09`, `L11`, `L14` and `L15` are planned for `8.1` in v3.0.
- **Open-source release packaging:** dual-channel GitHub Pages hosting at
  <https://mepherotus.github.io/electron-canvas/> (stable release) and
  <https://mepherotus.github.io/electron-canvas/preview/> (development preview with isolated
  browser storage), plus `CONTRIBUTING.md`, `CITATION.cff`, and this changelog.
- **Governance:** GNU AGPL-3.0-only licensing with FSFE Fiduciary Licence Agreement 2.0
  (`FLA-2.0`) contributor sign-off (`CLA.md`, `CLA-SIGNATURES.md`) and release-hygiene auditing.

### Changed

- Project version advanced from `0.1.0` to `2.0.0` (`package.json`, `package-lock.json`).
- Browser guidance now targets late-2026 WebGPU releases: Chrome / Edge 113+, Safari 26+, or
  Firefox with WebGPU enabled on a desktop or laptop GPU over HTTPS or `localhost`.
- The app has **0 runtime npm dependencies** (development tooling only).

### Known Limitations and Deferred Work

- `docs/KNOWN-INCONSISTENCIES.md` §2.3 is fully closed, and §3 has 0 open tech-debt rows.
- `v: 1` snapshot quirks are accepted and disclosed in `docs/KNOWN-INCONSISTENCIES.md` §2.4.
- Live GPU hover diagnostics are deferred to `UX-2`.
- The shipped in-app WebGPU fallback notice still reads `Safari 18+` / `Firefox Nightly`, while
  `README.md` specifies `Safari 26+` / `Firefox with WebGPU enabled`; syncing the 2-line fallback
  copy is deferred to `UX-2`.

[2.0.0]: https://github.com/Mepherotus/electron-canvas/releases/tag/v2.0.0
