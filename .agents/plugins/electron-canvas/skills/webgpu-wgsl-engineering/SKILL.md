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

## 4. WebGPU First-Principles Invariants & Storage Buffer Ceilings

### Storage Buffer Binding Ceiling (`maxStorageBuffersPerShaderStage <= 8`)
- Baseline WebGPU mobile profiles restrict each shader stage to at most **8 storage buffers** (`maxStorageBuffersPerShaderStage = 8`).
- In `FieldStage` (`src/webgpu/stages/fields.ts`), Group 1 binds exactly **8 storage buffers** (`fieldEB`, `fieldJ`, `murPrev`, `sites`, `rho`, `phi`, `phiPrev`, `pinPhi`) alongside Group 0's uniform `SimParams`. Never add a 9th storage buffer to a single compute or render stage; pack fields into interleaved structs (`FieldCell`) or bit-packed `u32` words (`SiteCell`) when adding state.

### WGSL Stage Invariants (ADR-0021)
WebGPU is the only time-stepping engine. Verify every WGSL compute stage with the ADR-0021 oracle hierarchy in geometry-minimal Tier 1 micro-scenarios, never by comparing against `src/sim/`. Never store numerical outputs of a coupled multi-step run as a reference (ADR-0021 bans Empirical / Golden-Value Output Snapshots of Coupled Simulations):
- **`WGSL_FIELDS` (`src/webgpu/stages/fields.ts`)**:
  - `copyPhiToPrev` snapshots `phiPrev[idx] = phi[idx]` before running **6 4-color 9-point isotropic Mehrstellen sweeps** (`relaxPhiColor0`..`relaxPhiColor3`, ADR-0019), preserving pinned electrode voltages when `params._pad0 == 1u` (`usePinnedPhi`).
  - `couplePhiToE` couples the curl-preserving incremental gradient `E = (1 - alpha) * (E + grad(phiPrev)) - grad(phi)` (`alpha = 0.55` at electrode boundaries, `alpha = 0.0` in interior) and zeros internal $\mathbf{E}$ inside multi-cell PSU electrodes (`isElectrodeCell`), while `halfB` zeros internal $B_z$ inside electrode cells.
- **`WGSL_PUSH` (`src/webgpu/stages/push.ts`)**:
  - `transitionDeltaMat` enforces the symmetric **$+6.0\text{ eV}$ open-switch interface barrier** when `switchOpen != 0u && (mFrom == SWITCH || mTo == SWITCH)` and `0.0` when `mFrom == mTo`, and evaluates the smooth $3 \times 3$ Gaussian nuclear core potential without hard step cutoffs.

## 5. Headless WebGPU (Dawn) & Mobile GPU Checklist
- [ ] **MCP Shader Verification (`electron-canvas_wgsl-tools`)**: Run `validate_and_reflect_wgsl`, `describe_buffer_layout`, and `compile_wgsl_dawn` to verify AST structure, 16-byte struct layout, and real Dawn/Tint shader + compute pipeline compilation before running full GPU test suites.
- [ ] **Parallel-Safe GPU Test Execution**: Run `bash scripts/test-gpu.sh [test-file]` inside the standard sandbox (`BypassSandbox: false`), which auto-resolves NVM Node and serializes `/dev/dxg` Dawn access across parallel `/teamwork-preview` subagents via `flock`.
- [ ] **Workgroup Invocations**: Total invocations per workgroup ($x \times y \times z$) never exceed **256** (`@workgroup_size(64)` or `@workgroup_size(8, 8)`).
- [ ] **Shared Memory**: `var<workgroup>` never exceeds **16 KB**.
- [ ] **Storage Buffers**: Storage buffer bindings per shader stage never exceed **8**.
- [ ] **High-DPI Canvas Clamping**: Clamp canvas resolution to $\le 2.0 \times$ viewport scale (`Math.min(window.devicePixelRatio || 1, 2.0)`).
- [ ] **Zero-Readback Frame Loop**: Render directly from GPU storage buffers in `CanvasRenderer` without calling `mapAsync` during animation frames.
- [ ] **Dawn Instance Lifetime Pinning (`tests/gpu/`)**: In Node headless tests using Dawn (`webgpu` npm package), pin the `GPU` object returned by `create([])` in a module-scoped variable for the entire lifetime of any `GPUDevice` and clear it only after `device.destroy()`.
- [ ] **Sequential `mapAsync` Readbacks**: Never issue parallel `staging.mapAsync(GPUMapMode.READ)` calls via `Promise.all` on Dawn; perform buffer readbacks sequentially (`for ... await`).
