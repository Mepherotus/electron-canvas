# ADR-0014: Clamp High-DPI Canvas and Enforce Viewport-Locked Relative Packaging
- **Status:** Accepted
- **Source Modules:** `src/ui/camera.ts`, `src/ui/app.ts`, `index.html`

## Context
High-resolution mobile devices and tablets with pixel ratios of $3\times$ or $4\times$ (such as Apple Retina and Samsung AMOLED displays) force huge canvas render buffer allocations (e.g. $4320 \times 2880$), quickly exhausting mobile GPU fill rates and inducing severe thermal throttling. Furthermore, absolute web asset paths (`/assets/...`) break when packaging standalone applications under `file://` protocols in Electron, Tauri, or Capacitor.

## Decision
Clamp canvas render buffer resolution to `Math.min(window.devicePixelRatio || 1, 2.0)` across all canvases (`#sim-canvas`, `#overlay-canvas`, `#scope-canvas`). Enforce a viewport-locked layout (`html, body { overflow: hidden; height: 100vh }`) with internal card body scrolling (`overflow-y: auto`), maintain a minimum touch target size of $48 \times 48\text{ px}$ for all probe handles and brush controls, and use strictly relative paths (`./`) across all script, stylesheet, and asset references.

## Rejected Alternatives (Do Not Repeat)
- Unclamped native `devicePixelRatio`: Rejected because $3\times$ and $4\times$ scaling forces $9\times$ to $16\times$ fragment shader overhead on mobile GPUs, causing immediate frame drops.
- Absolute root-relative paths (`/src/...`, `/dist/...`): Rejected because they fail to resolve when running from local disks or offline classroom bundles under `file://`.

## Consequences & Invariants
- High-DPI clamping is locked at $\le 2.0$ across all rendering and camera coordinate transforms.
- All bundle imports, assets, and shareable files must use relative URLs (`./`).
