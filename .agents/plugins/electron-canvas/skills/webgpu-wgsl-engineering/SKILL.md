---
name: webgpu-wgsl-engineering
description: Best practices and engineering workflows for WebGPU compute and render pipelines in TypeScript and WGSL, optimized for cross-platform execution on laptops and mobile devices.
---

# WebGPU & WGSL Engineering Guide

Use this skill when designing, authoring, optimizing, or debugging WebGPU pipelines, WGSL compute shaders, storage buffers, and mobile compatibility layers.

## 1. Browser Target Matrix & Platform Realities (MDN Baseline)

Before designing pipelines, ground your architecture in authoritative MDN browser compatibility data:

| Platform / Browser | Support Status | Notes |
| :--- | :--- | :--- |
| **Chrome / Edge (Desktop)** | Supported (v113+) | Full WebGPU compute & render. On **Linux**, supported natively on Chrome 144+ for Intel Gen12+ GPUs; other Linux GPUs require Vulkan flags. |
| **Chrome Android & Android WebView** | Supported (v121+) | Supported on modern Android devices with Vulkan hardware. |
| **Safari / iOS & iOS WebView** | Supported (v26+) | Available in Safari 26 / iOS 26+ and its corresponding WebViews. |
| **Firefox (Desktop)** | Partial (v141+ Windows, v145+ macOS Apple Silicon) | Linux not currently supported in release. |
| **Firefox Android** | Not supported | Must feature-detect and warn user. |

### WebGPU Feature Detection & Device Acquisition
Always initialize WebGPU defensively, respecting mobile ceilings:

```typescript
export async function initWebGPU(): Promise<{ device: GPUDevice; adapter: GPUAdapter }> {
  if (!navigator.gpu) {
    throw new Error('WebGPU is not supported by your browser or platform.');
  }

  const adapter = await navigator.gpu.requestAdapter({
    powerPreference: 'high-performance',
  });

  if (!adapter) {
    throw new Error('No appropriate GPUAdapter found.');
  }

  // Baseline cross-platform limits (compatible with mobile ceilings)
  const requiredLimits: Record<string, number> = {};
  if (adapter.limits.maxStorageBufferBindingSize) {
    requiredLimits.maxStorageBufferBindingSize = Math.min(
      adapter.limits.maxStorageBufferBindingSize,
      128 * 1024 * 1024 // 128 MB baseline limit
    );
  }

  const device = await adapter.requestDevice({ requiredLimits });

  device.lost.then((info) => {
    console.error(`WebGPU device lost: ${info.message}`, info.reason);
  });

  return { device, adapter };
}
```

## 2. WGSL Buffer Struct Alignment Rules
WebGPU strictly enforces std140 / std430 memory layout constraints:

| Type | Size (bytes) | Alignment (bytes) | Notes |
| :--- | :--- | :--- | :--- |
| `f32`, `i32`, `u32` | 4 | 4 | Scalar types |
| `vec2<f32>` | 8 | 8 | Align to 8-byte boundary |
| `vec3<f32>` | 12 | 16 | **Trapping Hazard**: Takes 12 bytes but requires 16-byte alignment! Trailing 4 bytes must be accounted for. |
| `vec4<f32>` | 16 | 16 | Aligns to 16 bytes |
| `mat2x2<f32>` | 16 | 8 | 2 column vectors of `vec2` |
| `mat4x4<f32>` | 64 | 16 | 4 column vectors of `vec4` |

### Struct Padding Best Practice:
Always pad structs so that their total stride is a multiple of 16 bytes:
```wgsl
struct GridConfig {
  grid_dim: vec2<u32>,        // offset 0, size 8
  cell_size: vec2<f32>,       // offset 8, size 8
  inv_cell_size: vec2<f32>,   // offset 16, size 8
  eps0: f32,                  // offset 24, size 4
  dt: f32,                    // offset 28, size 4 -> total stride: 32 bytes (multiple of 16)
};
```

## 3. Fixed-Point Atomic Accumulation in WGSL
WGSL compute shaders cannot execute `atomicAdd` on `f32`. For particle charge/current deposition and reaction forces on grid nodes:

1. Define the grid accumulation buffer as `array<atomic<i32>>`.
2. Normalize quantities into simulation units and scale by a fixed-point power-of-two factor (e.g., $S = 2^{16} = 65536$ or $2^{17} = 131072$ for snapped Esirkepov current deposition).
3. Ensure the total accumulated integer value per node cannot overflow 32-bit signed integers:
   $$\sum q_{\text{fixed}} < 2^{31} - 1 \approx 2.14 \times 10^9$$
4. In the compute shader:
```wgsl
@group(0) @binding(0) var<storage, read_write> grid_charge: array<atomic<i32>>;

fn deposit_charge(node_idx: u32, charge_norm: f32) {
  let SCALE = 65536.0;
  let charge_fixed = i32(charge_norm * SCALE);
  atomicAdd(&grid_charge[node_idx], charge_fixed);
}
```
5. In the subsequent field/solver compute pass, convert back to `f32` and divide by $S$.

## 4. Binding Layout & WGSL Stage Notes

Limits: `AGENTS.md` §3. Verification: `AGENTS.md` §4.

- **`FieldStage` (`src/webgpu/stages/fields.ts`):** Group 1 binds exactly 8 storage buffers (`fieldEB`, `fieldJ`, `murPrev`, `rho`, `phi`, `electrodeDrive`, `electrodeState`, `stepState`) alongside Group 0's uniform `SimParams`. `push.ts`, `fields.ts` and `bonds.ts` are all at the 8/8 ceiling (`PadReservoirStage` in `src/webgpu/stages/pump.ts` binds 5/8 and uses `788` B of `var<workgroup>`). `BondStage` uses one bind group: `@binding(0)` `electrons` (storage), `(1)` `nuclei` (storage), `(2)` `spots` (read-only), `(3)` `slotOccupant` (storage), `(4)` `claims` (storage), `(5)` `bondChoice` (storage), `(6)` `sites` (read-only), `(7)` `rho` (read-only, `[rho_total | Q_f | rho_pad]`); the retired `WGSL_FREEING` / `freeingGroup1` second bind group must not return. Add state by packing into existing multi-slice arrays (`rho[0 .. 3 * nRho)`), interleaved structs (`FieldCell`), or bit-packed `u32` words (`SiteCell`), never a 9th buffer.
- **`WGSL_FIELDS`:** `encodeAdvanceE` runs `murSnapshot` (open boundary) -> `updateE` -> 1-workgroup `@workgroup_size(64)` `solveTheveninDrive` (`324` B `var<workgroup>`, reading `electrodeState[0..16)` when `paramUsePinnedPhi()` or waveform descriptors from `electrodeDrive`) -> CSR `applyBridgeDrive` (updating `fieldEB`, `rho[2 * nRho .. 3 * nRho)` and `rho[0 .. nRho)`) -> `boundaryE` -> read-only diagnostic 4-color 9-point Mehrstellen sweeps (`relaxPhiColor0..3`, ADR-0019, pure-Neumann mirror edges + `phi[0] = 0.0` on open boundaries, `0.0` on conducting boundaries, zero interior electrode pins, zero feedback into `E`, and zero internal `E`/`Bz` clamping).
- **`WGSL_PUSH`:** uses `sampleForceE` (`src/webgpu/wgsl/common.ts`, Esirkepov-adjoint $S_0 S_1$ / $S_1 S_0$ gather) for bulk electrons, `sampleNucleusForceE` (`C^1` `smoothstep` cell-face collar) for nuclei, subluminal relativistic `borisPush(..., params.c)` and 4-momentum potential-step crossings (`crossBarrier4Mom`), 1-ULP specular bounce (`oneUlpBelow` / `reflectIntoCell`), the upward-only $C^1$ Hermite band-offset collar (`BAND_COLLAR_WIDTH`, `bandOffsetInCell`, `bandForceAt`, and clamped `faceTransitionDelta`) on `bound == 0u` free electrons across real `isSemiconductorCode` hosts (excluding virtual `code 9`), `transitionDelta` for the strictly local open-switch unit-cell barrier (`switchOpen != 0u && (mFrom == 8 || mTo == 8)` returns `1e30` **before** the `mFrom == mTo` early-out, so internal `Switch | Switch` faces are impassable too), exact half-plane `recordCrossing`, and smooth 3x3 Gaussian core evaluation without hard cutoffs. To avoid Windows D3D12 `DXC` AST-inlining blowups (`DEBT-21`), `effectiveHostCode` uses a flat 1D `k = 0..8` loop, `bandOffsetInCell`/`bandForceAt` early-exit on the interior plateau and call `semiNeighborOffset` at a single loop site, and `crossMaterialBoundary` routes all axis and diagonal checks through a single `faceTransitionDelta` call site (just as `WGSL_BONDS` hoists loop-invariant `eCaptureFreeBase` above `captureChoose`'s `3x3` loop). Bound electrons use the shared `spotOrbitalParams(sp)` helper (live `matBondStiffness`/`matBindingEnergy` for intrinsic `dir == 4u` host orbitals, baked dopant spot values otherwise) and the saturating force `fBond = -(k * exp(-springU / Ef)) * d` with equal-and-opposite `FORCE_SCALE` host/nucleus reaction; no harmonic wall, no `springU < Ef` cutoff.
- **`WGSL_BONDS`:** seven entry points (`resetClaims`, `freeingChoose`, `freeingApply`, `captureChoose`, `captureApply`, `hopChoose`, `hopApply`) encoded in the order `resetClaims -> freeingChoose -> freeingApply -> captureChoose -> captureApply -> resetClaims -> hopChoose -> hopApply`; the middle `resetClaims` is deliberately omitted so freeing's slot/nucleus/`3x3` claims survive capture arbitration. Helpers mirror `push.ts` (`spotOrbitalParams`), `evaluators.ts` (`localCoreEnergy` 3x3 Gaussian core, `fermiSitePass`/`fermiNodeInvA` walkable dual area, `snapSelfWeight`) and add `orbitalPotential` (Option S), `fermiDeltaFreeing`/`fermiDeltaCapture` (snapped-CIC `rho[nRho .. 2 * nRho)` chemical potentials with capture self-weight subtraction), `claimNeighborhood3x3`/`wonNeighborhood3x3`, `solveCmVel` (4-step relativistic CM solve) and `velFromMom`/`electronMom`/`electronKe`. Freeing leaves the slot vacant and sets `bondChoice = -2`; it must never read `params.surroundingsT`, `fieldPhi`, or `fieldEB`. Replacement snippets pinned by `docs/audits/PHYS-2A-mutants.json` (`V7`–`V13`) rely on the exact `accFree`/`qOther`/`dErelease`/`dEhop`/`pFinal`/`wonNeighborhood3x3`/`localCoreEnergy` identifier spellings and must match exactly once.

## 5. Checks
- Run `validate_and_reflect_wgsl`, `describe_buffer_layout` and `compile_wgsl_dawn` (`wgsl-tools`) for AST, struct layout and real Dawn/Tint pipeline compilation before the full GPU suite.
- Run `bash scripts/test-gpu.sh [test-file]` in the standard sandbox. It resolves NVM Node and serializes Dawn access with `flock`.
- Render directly from GPU storage buffers in `CanvasRenderer`, with no `mapAsync` during animation frames.
