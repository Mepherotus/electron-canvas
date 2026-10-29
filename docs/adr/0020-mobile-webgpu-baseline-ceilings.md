# ADR-0020: Enforce WebGPU Mobile Hardware Ceilings and Workgroup Limits
- **Status:** Accepted
- **Source Modules:** `src/webgpu/device.ts`, `src/webgpu/layout.ts`, `src/webgpu/stages/`, `src/webgpu/renderer.ts`, `.agents/tools/wgsl-tools/src/index.ts`

## Context
Deploying real-time Particle-in-Cell physics simulations and zero-readback rendering on mobile web platforms (smartphones, tablets, and lightweight laptops running Chrome Android, Safari iOS, or integrated GPUs) requires adhering to mobile WebGPU hardware ceilings. Mobile GPU architectures (e.g. ARM Mali, Qualcomm Adreno, Apple Silicon) impose strict hardware resource limits that are significantly lower than desktop discrete GPUs. Attempting to allocate desktop-scale workgroups or binding counts causes pipeline creation failure (`GPUDevice.createComputePipeline`), shader compiler rejections, or runtime `device.lost` events.

## Decision
Enforce universal cross-platform mobile baseline limits across all WGSL compute shaders, render pipelines, and buffer layouts:
1. **Workgroup Invocations Ceiling**: Total invocations per workgroup ($x \times y \times z$) must never exceed **256** (`maxComputeInvocationsPerWorkgroup = 256`). Safe 1D dispatches use `@workgroup_size(64)` or `@workgroup_size(128)`; 2D dispatches use `@workgroup_size(8, 8, 1)` or `@workgroup_size(16, 16, 1)`.
2. **Workgroup Shared Memory Ceiling**: Workgroup shared memory (`var<workgroup>`) must never exceed **16 KB** (`16384` bytes) (`maxComputeWorkgroupStorageSize = 16384`) to guarantee safe execution on mobile tile memory.
3. **Storage Buffer Binding Ceiling**: Storage buffer bindings per shader stage must never exceed **8** (`maxStorageBuffersPerShaderStage = 8`). When additional field or state buffers are required, fields must be interleaved into unified storage structs or bit-packed representations rather than adding a 9th storage buffer binding.
4. **16-Byte std430 Alignment & Explicit Annotations**: Every struct in WGSL must strictly honor std140/std430 alignment (`vec3` and `vec4` require 16-byte alignment) with explicit byte offset, size, and stride comment annotations. Dynamic uniform buffer offsets must align to `minUniformBufferOffsetAlignment` (256 bytes).

## Rejected Alternatives (Do Not Repeat)
- Relying on desktop WebGPU limits (e.g. 1024 invocations/workgroup, 32 KB shared memory, 16 storage buffers): Rejected because compute pipelines fail to compile on mobile Android and iOS devices, breaking offline classroom access on student tablets.
- Multiple unbonded storage buffers per physical field: Rejected because allocating individual storage buffers for $E_x, E_y, B_z, J_x, J_y$ exhausts the 8-buffer mobile ceiling immediately.

## Consequences & Invariants
- `src/webgpu/device.ts` requests device limits compatible with standard mobile baselines (`maxStorageBuffersPerShaderStage = 8`, `maxComputeInvocationsPerWorkgroup = 256`).
- Pre-compilation static linting (`electron-canvas_wgsl-tools` MCP `compile_wgsl_dawn` and `validate_and_reflect_wgsl`) enforces these ceilings before test and render execution.
- NEVER exceed 256 invocations per workgroup, 16 KB workgroup memory, or 8 storage buffers per shader stage in WGSL.
