# Changelog

All notable changes to Electron Canvas are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.1.0] - 2026-12-28

### Added

- **Curriculum & Semiconductor Physics (`6C`, `PHYS-4`, `PHYS-5`):**
  - Promoted the guided 4-step `Lesson L10` MOSFET (`f9-mosfet-transistor`) on the `70×40`
    planar 8-ion P-Well (`G0_planar_8ion`) geometry (bringing guided storyboards to `11`
    lessons / `44` steps) and upgraded the Sandbox `mosfet` stamp prefab to the matching
    `26×13` planar device core with full-footprint `Vacuum` clearance.
  - Added an upward-only C¹ Hermite band-offset collar for smooth MOSFET surface-channel
    coupling and exact half-plane sign-transition crossing counters (`recordCrossing` /
    `CrossingCounter.record`).
  - Upgraded reverse-bias PN diode rendering and UX: voltage-invariant `Charge rho` display,
    3σ Yee-pitch lattice-cell smoothing kernel, full-resolution `Donor (+)` free-electron
    screening, orientation-invariant semiconductor sublattice band tent filter, canonical
    step polarity restoration after polarity flip, and Student-Mode pre-Zener `voltageRange`.
- **Desktop Visual Hierarchy & Frame-Loop Performance (`UX-2`, `PERF-2`):**
  - Added separable Yee-node voltage/charge pre-convolution (`> 20×` Intel iGPU `DPR 2`
    `R=8 rho` speedup), calm Silicon-tinted dopant visual hierarchy with `>= 2.5×`
    zoom-gated `⊕`/`⊖` glyphs, `25%` vacuum potential opacity cap, thermal-scaled `#00E5FF`
    electron tails, conductor and floor E-field arrow culling, and `12` tightened desktop
    lesson `cameraRect`s.
  - Added standalone zero-stall `GpuHoverSampler` live `#status-bar` `φ` and `|E|` telemetry.
  - Added circular `Float64Array` `TimeSeriesRing` buffers with O(N) prefix-sum scope
    smoothing and viewport decimation, cached `refreshElectrodesFast` topology updates, and
    `MAX_IN_FLIGHT_GPU_FRAMES = 3` WebGPU frame pacing.
- **Mobile, Tablet & Classroom Laptop Responsive Shell (`UX-3`):**
  - Added a 3-tier responsive layout: `<= 768 px` full-width phone canvas with a 5-tab
    `#mobile-tab-bar`, dismissible `<= 60vh` bottom sheets, `#mobile-step-bar`, condensed
    `48 px` `#top-bar` + `#mobile-overflow-menu`, and default-collapsed `#scope-dock`;
    `769–1279 px` tablet slide-over drawers; and `1280×720` / `1366×768` classroom laptop
    zero-clipping layout.
  - Added unconditional `48×48 px` phone and coarse-pointer touch targets plus multi-touch
    pinch-zoom (with uncommitted stroke cancellation) and single-touch probe dragging.
- **Security & Runtime Resilience (`SEC-1`):**
  - Added zero-dependency `sanitizeInlineHtml` and `escapeHtmlText` defense across callout,
    probe, and prediction rendering; pre-parse and pre-allocation `262 KB` JSON / `65,536`-char
    `#e=` / `140×80` RLE and numeric-DoS payload bounds; non-destructive rejected-storage
    preservation; and a WebGPU `device.lost` / `uncapturederror` recovery banner
    (`#gpu-recovery-banner`).

### Changed

- Project version advanced from `2.0.0` to `2.1.0` (`package.json`, `package-lock.json`,
  `CITATION.cff`), with **0 runtime npm dependencies**.
- Synced the in-app WebGPU fallback notice to `Safari 26+` and `Firefox` with WebGPU enabled,
  resolving the `v2.0.0` fallback-copy Known Limitation.
- Resolved the `v2.0.0` mobile/tablet viewport Known Limitation and live GPU hover diagnostics
  deferral, and closed all `v2.1` tech-debt rows (`DEBT-16` through `DEBT-22`; `0` open rows
  in `docs/KNOWN-INCONSISTENCIES.md` §3).

### Known Limitations and Deferred Work

- `docs/KNOWN-INCONSISTENCIES.md` §2.3 remains fully closed and §3 has `0` open tech-debt rows.
- `v: 1` snapshot quirks remain accepted and disclosed in `docs/KNOWN-INCONSISTENCIES.md` §2.4.
- Guided storyboards for `f3-energy-through-field` and `f6-metal-temperature` plus a read-only
  WebGPU fallback explorer are scheduled for `v2.2`; `L09`, `L11`, `L14`, and `L15` remain
  planned for `v3.0`.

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

[2.1.0]: https://github.com/Mepherotus/electron-canvas/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/Mepherotus/electron-canvas/releases/tag/v2.0.0
