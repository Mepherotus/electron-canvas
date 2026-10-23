# ADR-0002: Run Dual-Engine Lockstep for Probes and Zero-Readback Rendering
- **Status:** Accepted
- **Source Modules:** `src/sim/engine.ts`, `src/webgpu/engine.ts`, `src/webgpu/renderer.ts`, `src/ui/app.ts`

## Context
Interactive classroom features require instant sampling of arbitrary line integrals (voltmeter $\Delta V = -\int \mathbf{E}\cdot d\mathbf{l}$, ammeter $\int \mathbf{J}\cdot\hat{n}\,dl$, thermometer $T$) for live oscilloscope traces. If the simulation runs exclusively on the GPU, reading back buffers on every animation frame causes severe staging pipeline stalls, collapsing frame rates below 20 FPS.

## Decision
Execute a dual-engine lockstep architecture in the browser. The CPU reference engine advances physical state in memory to serve synchronous probe line integrals and potential relaxation, while the WebGPU compute engine steps in VRAM and renders directly to the canvas swapchain texture in a single render pass without any GPU-to-CPU staging readbacks during active playback.

## Rejected Alternatives (Do Not Repeat)
- GPU-only simulation with per-frame `mapAsync` staging readbacks: Rejected because asynchronous buffer mapping introduces multi-frame latency and drops rendering throughput from 60 FPS to $<15\text{ FPS}$.
- CPU-only simulation and 2D Canvas rendering: Rejected because rendering $>3,000$ particles, bond springs, and 14,400 field cells in Canvas 2D drops laptop performance below 25 FPS.

## Consequences & Invariants
- Never insert `await staging.mapAsync()` or `readBuffer()` inside the active animation loop (`requestAnimationFrame`).
- The CPU and GPU engines must execute bit-for-bit or statistically identical compute stages in lockstep to keep diagnostic probes synchronized with the rendered visual display.
