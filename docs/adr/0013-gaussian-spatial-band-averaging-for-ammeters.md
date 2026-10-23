# ADR-0013: Average Ammeter Current across 5-Slice Gaussian Spatial Band
- **Status:** Accepted
- **Source Modules:** `src/ui/probes.ts`

## Context
When virtual ammeters evaluate electric current $I = \int \mathbf{J} \cdot \hat{n} \, dl$ across a single 1D line of Yee grid cells, individual discrete electrons stepping across cell faces generate high-frequency shot-noise spikes. Plotting single-slice current on the live oscilloscope displays noisy hash that obscures genuine physical signals like inductive rise times and capacitive decay curves.

## Decision
Evaluate current across a 5-slice Gaussian spatial band centered on the measurement cut. The ammeter samples line integrals at perpendicular offsets $\Delta s \in \{-2, -1, 0, 1, 2\}$ with normalized Gaussian weights $w = [0.1, 0.2, 0.4, 0.2, 0.1]$. This spatial filtering eliminates Yee cell-crossing noise without introducing temporal phase lag into live oscilloscope traces.

## Rejected Alternatives (Do Not Repeat)
- Single-slice current with aggressive temporal low-pass filtering: Rejected because heavy temporal averaging introduces unacceptable phase delay and distorts fast transient rise-time measurements.
- Raw unsmoothed 1-cell line current: Rejected because discrete electron crossing spikes dominate the oscilloscope trace, confusing students.

## Consequences & Invariants
- Total DC current is conserved identically across the Gaussian spatial stencil ($\sum w_i = 1.0$).
- Ammeter probe bounds must maintain at least a 2-cell margin from circuit corners and battery boundaries to avoid sampling outside conductor channels.
