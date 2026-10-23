# AGENTS.md — WebGPU Pipeline (`src/webgpu/`)

## Local GPU Invariants
- **16-Byte Alignment**: All WGSL uniform and storage struct fields must be explicitly aligned and commented.
- **Uniform Buffer Constraints**: Dynamic offsets must align to 256 bytes; struct strides must be multiples of 16.
- **Mobile Floor Limits**: Workgroup size must not exceed 256 invocations; shared memory must not exceed 16 KB.
- **Fixed-Point Atomics**: Particle charge and current deposition into grid cells must use `atomic<i32>`.
- **Dawn Headless Stability**: The `GPU` instance from `create([])` must remain pinned until `device.destroy()`.
- **Sequential Readbacks**: Staging buffer readbacks (`mapAsync`) must be executed sequentially, never via `Promise.all`.
