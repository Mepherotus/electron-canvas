# ADR-0007: Scale Float Accumulation into Fixed-Point Integer Atomics in WGSL
- **Status:** Accepted
- **Source Modules:** `src/webgpu/wgsl/common.ts`, `src/webgpu/stages/deposit.ts`, `src/webgpu/stages/push.ts`

## Context
When thousands of parallel GPU threads deposit particle charges onto grid vertices or calculate reaction forces onto shared lattice nuclei, concurrent writes create severe data races. WebGPU / WGSL compute shaders do not support atomic operations on 32-bit floating-point numbers (`f32`), only on signed/unsigned integers (`i32`/`u32`).

## Decision
Convert all floating-point deposits into fixed-point integer scaling on `atomic<i32>` buffers. Current and charge deposits are multiplied by `CHARGE_SCALE = 131072.0` ($2^{17}$) before `atomicAdd`, and reaction forces on nuclei are multiplied by `FORCE_SCALE = 65536.0` ($2^{16}$) before accumulation. In subsequent field update and nucleus integration stages, values are read and divided back by their respective scale factors.

## Rejected Alternatives (Do Not Repeat)
- Non-atomic floating-point writes: Rejected because concurrent thread collisions result in lost updates, leading to rapid charge loss and non-physical field divergence.
- Thread serialization via critical sections or workgroup barriers: Rejected because it severely bottlenecks GPU parallelism and cannot synchronize across different workgroups.

## Consequences & Invariants
- The fixed-point scale factor ($2^{17}$) is bounded so that maximum plausible accumulated charge per cell over one step cannot overflow the 31-bit positive signed integer range ($\sum q_{\text{fixed}} < 2^{31} - 1$).
- Any new quantity accumulated across threads (such as heat or stress) must use integer scaling on `atomic<i32>`.

## Amendment (November 2026) — Preserved trajectory-snap lattice alongside adjoint force gather
Clarifies the interaction between fixed-point integer current accumulation (`CHARGE_SCALE` and `DEPOSIT_SNAP` in `src/webgpu/wgsl/common.ts` and `src/webgpu/stages/deposit.ts`) and Lorentz force interpolation (`sampleForceE` in `src/webgpu/wgsl/common.ts` and `src/webgpu/stages/push.ts`): `DEPOSIT_SNAP` remains untouched for exact integer Esirkepov charge continuity, while `sampleForceE` evaluates $(S_0(x)S_1(y) E_x,\; S_1(x)S_0(y) E_y)$ on continuous particle coordinates and `oneUlpBelow` (`src/webgpu/stages/push.ts`) bounds upper cell/domain reflections without `EDGE_EPS` position snapping.
