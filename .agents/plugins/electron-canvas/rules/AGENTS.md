# Project Guidelines: WebGPU PIC Simulation & Semiconductor Modeling

These rules apply to all engineering, shader authoring, physics modeling, and UX implementation within this repository.

---

## 1. WebGPU & WGSL Engineering Rules

### Memory Layout & Struct Alignment
- **16-Byte Vector Alignment**: In uniform and storage buffers, `vec3` and `vec4` (both float and integer) require 16-byte alignment. Structs containing them must place each vector on a 16-byte boundary and pad the struct total stride to a multiple of 16 bytes.
- **Explicit Offset Annotations**: Every struct in WGSL must include explicit comment annotations for field offsets, sizes, and stride:
  ```wgsl
  struct Particle {
    pos: vec2<f32>,       // offset 0, size 8
    vel: vec2<f32>,       // offset 8, size 8
    charge: f32,          // offset 16, size 4
    mass: f32,            // offset 20, size 4
    species: u32,         // offset 24, size 4 (0: electron, 1: nucleus)
    _pad: u32,            // offset 28, size 4 -> total stride: 32 bytes
  };
  ```
- **Uniform Buffer Constraints**: Dynamic offsets for uniform buffers must align to `minUniformBufferOffsetAlignment` (256 bytes). Array elements in uniform buffers must have a stride that is a multiple of 16 bytes.

### Workgroup Limits & Mobile Floors
- Never configure `@workgroup_size(x, y, z)` where total invocations ($x \times y \times z$) exceed **256** (the baseline cross-platform ceiling for mobile GPUs). Safe 1D dispatch is `64` or `128`.
- Workgroup shared memory (`var<workgroup>`) must not exceed **16 KB** to guarantee compatibility with mobile tile memory.
- Storage buffer bindings per shader stage must not exceed **8** (`maxStorageBuffersPerShaderStage = 8` on mobile GPUs).

### Fixed-Point Atomic Accumulation
- WGSL compute shaders do not support atomic operations on floating-point values (`f32`).
- When depositing charge from particles to grid nodes, use normalized particle-weight units with fixed-point integer scaling on `atomic<i32>` (e.g., $2^{16} = 65536$ scale factor, bounded so $\sum q_{\text{fixed}} < 2^{31}-1$). In the Poisson solver step, divide back by the scale factor.

---

## 2. PIC Physics & Device Modeling Rules

### Numerical Stability Verification Gate
Before altering grid resolution ($\Delta x, \Delta y$), simulation dimensions, or time step ($\Delta t$), verify all three stability criteria:
1. **Courant-Friedrichs-Lewy (CFL) Condition**:
   $$\Delta t < \frac{\Delta x}{v_{\max}}$$
   Particles must not skip across grid cells in a single step.
2. **Debye Length Resolution**:
   $$\Delta x \le \lambda_D = \sqrt{\frac{\epsilon_r \epsilon_0 k_B T}{q^2 n_0}}$$
   Grid cell spacing must resolve the local Debye length to eliminate non-physical numerical grid self-heating.
3. **Plasma Frequency Resolution**:
   $$\omega_p \Delta t \le 0.2, \quad \text{where } \omega_p = \sqrt{\frac{n_0 q^2}{\epsilon_r \epsilon_0 m}}$$
   The time step must resolve electron plasma oscillations.

### Maxwell FDTD, Potential Relaxation & Curl-Preserving Coupling
- **Yee-Grid Maxwell FDTD**: Electromagnetic fields (`Ex`, `Ey`, `Bz`) evolve dynamically via 2D Maxwell FDTD at a slowed speed of light $c$, subject to the Courant condition $c \cdot \Delta t \cdot \sqrt{2} / \Delta x \le 1$.
- **Non-Stalling Electron Pump & Pinned Electrode Relaxation**:
  - Circuit current recirculation is driven by an `ElectronPump` transferring free electrons between $+$ and $-$ contact terminals (`ContactPlus`, `ContactMinus`), while excluding capacitive insulated gates (`isInsulatedGate: true`, so $I_G = 0$).
  - Electrostatic potential $\phi$ satisfies $\nabla \cdot (\epsilon_r \nabla \phi) = -\rho / \epsilon_0$ with pinned electrode potentials (`nodeElectrodeId >= 0`) and Neumann boundaries ($\partial \phi / \partial n = 0$) on outer walls. It is solved via **40 Red-Black SOR sweeps** on cold start (`syncElectrodes`) and **6 warm-started Red-Black SOR / Jacobi sweeps** per dynamic step (`relaxDirichletPhi`).
- **Curl-Preserving Longitudinal Coupling & Unclamped Potential**:
  - When coupling `relaxDirichletPhi` into the Yee electric field $\mathbf{E}$, preserve the rotational Faraday component $\mathbf{E}_{\text{rot}}$ ($\nabla \times \mathbf{E}_{\text{rot}} = -\partial_t \mathbf{B}$) by coupling only the incremental gradient $-\nabla(\phi - \phi_{\text{prev}})$ (`E = (1 - alpha) * (E + grad(phiPrev)) - grad(phi)` with small $\alpha \le 0.05$, default $\alpha = 0.02$). Never damp total $\mathbf{E}$ directly toward $-\nabla \phi$ with large $\alpha$ before `advanceB`, as $\nabla \times (-\nabla \phi) \equiv 0$ erases Faraday induction.
  - Never clamp `phi` to supply rail bounds (`[V_min, V_max]`) or `rho` to artificial ranges in `relaxDirichletPhi`; inductive back-EMF spikes and junction space-charge layers naturally exceed the DC source voltage.
  - Keep inner grid-relaxation loops (`relaxDirichletPhi`) and per-particle hot paths (`stagePush`, `depositCurrent`, `applyCapture`, `pump.apply`) free of per-step heap allocations (`new Float64Array`, `.splice()`, object literals) and material-table branching.

### Physics Domain Scope & Inductor Note
- **Source of Truth**: The approved design specification (`docs/superpowers/specs/2026-10-13-electron-canvas-design.md`) and `docs/architecture.md` are the binding sources of truth for all simulation rules and architecture.
- **Inductors**: Inductance emerges from the coil's own `Bz`. Lumped $V = L \frac{dI}{dt}$ coupling is forbidden.
- **Carriers & Bonds**: Holes are empty bond slots, never particles.
- **Resistance**: Resistance emerges from electron interactions with vibrating nuclei, transferring energy into lattice vibrations (no Drude collision-rate knobs).

### Continuous Potential Kernels & Conservation Laws
- **No Discontinuous Step Cutoffs on Continuous Kernels**: Never impose hard Heaviside step cutoffs (`if (distSq >= rCutSq) continue;`) on smooth, continuous potential kernels (such as the Gaussian nuclear core potential). A sharp spatial discontinuity creates an infinite potential gradient ($\mathbf{F} = -\nabla U \to \infty$ step) that injects non-physical energy into the system, breaks symplectic energy conservation in closed conducting boxes, and diverges CPU/WebGPU statistical parity. If spatial bounding is necessary, use analytic smooth bump functions or preserve the continuous Gaussian tail across the full interaction stencil.
- **Phase-Space Continuity & Momentum-Conserving Interface Release**: Never snap particle positions (`e.x[i] = condI + 0.5`) or apply ad-hoc velocity kicks during bond release or semiconductor-metal interface transfer. Derive normal carrier injection velocity from band-offset energy conservation ($v_{\text{inject}} = \sqrt{2 \max(0, \Delta \Phi) / m_e}$) at the particle's continuous position and apply an equal-and-opposite recoil impulse ($\Delta \mathbf{p}_{\text{nuc}} = -m_e \Delta \mathbf{v}_e$) to the host nucleus.
- **2DEG Fermi Degeneracy Pressure Separation**: Sub-grid Pauli exclusion pressure ($\mathbf{F}_{\text{deg}} = +K_{\text{deg}} (-\rho) \nabla \rho$) has a maximum CFL-stable acoustic constant of `DEFAULT_FERMI_PRESSURE = 0.60`. Keep `DEFAULT_WORLD.fermiPressure = 0` as the unperturbed conservative baseline so thermal density fluctuations ($\nabla \rho \neq 0$) do not introduce energy drift in closed-box conservation tests, while defaulting to `DEFAULT_FERMI_PRESSURE` in the World Settings UI and multi-turn coil presets.
- **Hollow Cores for First-Principles Inductors**: Equipotential PSU contacts (`ContactPlus`, `ContactMinus`) enforce zeroing of internal electric and magnetic fields ($\mathbf{E} = 0, B_z = 0$) inside their multi-cell footprints. Inductor coils must feature a hollow `Vacuum` or dielectric core so that magnetic flux $B_z$ can freely build and induce Faraday back-EMF ($\nabla \times \mathbf{E} = -\partial_t \mathbf{B}$) without contact terminal interference. Contacts must connect exclusively to the coil's lead terminals.

---

## 3. Didactical & Mobile UX Rules

### Canvas Rendering & High-DPI Scaling
- On mobile devices, clamp canvas render buffer scaling to $\le 2.0\times$ viewport dimensions to prevent GPU fill-rate throttling on high-DPI displays:
  ```typescript
  const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
  canvas.width = Math.floor(canvas.clientWidth * dpr);
  canvas.height = Math.floor(canvas.clientHeight * dpr);
  ```

### Touch Accessibility & Interaction
- Interactive controls, probe points, and parameter sliders must maintain a minimum touch target size of **48 × 48 px**.
- Provide single-touch drag for virtual voltmeter/field probe placement and pinch-to-zoom for junction inspection.

### Standalone Packaging Readiness
- All application assets and scripts must use **relative paths** (`./`) so the application runs seamlessly under `file://` protocols in Electron or mobile WebViews (Capacitor/Tauri).
- Maintain simulation state and presets in browser-standard `localStorage` / `IndexedDB`.

---

## 4. Headless WebGPU (Dawn) & Test Suite Rules

### Dawn Instance Lifetime & Readback Stability
- **Retain `wgpu::Instance` (`GPU`)**: In Node/headless tests and scripts using Dawn (`webgpu` npm package), the `GPU` object returned by `create([])` **must** be pinned in a module-scoped or outer-scoped variable for the entire lifetime of any `GPUDevice` created from it, and cleared only after `device.destroy()`. Allowing V8 garbage collection to finalize the `GPU` instance while a `GPUDevice` is active causes native C++ mutex/futex crashes (`tpp.c`, `SIGSEGV`) and worker hangs.
- **Sequential `mapAsync` Readbacks**: Do not fire multiple parallel `staging.mapAsync(GPUMapMode.READ)` calls via `Promise.all` on Dawn. Perform buffer readbacks sequentially (`for ... await readBuffer(...)`) or copy into a single combined staging buffer.
- **Non-Spinner Test Reporter**: `vitest.gpu.config.ts` must use `reporters: ['basic']` so background test runs do not flood task logs with terminal spinner frames.

### Concurrency-Resilient Test Assertions & Hot Loop Caching
- **Timing Assertion Headroom in Multi-Worker Vitest Suites**: When writing unit tests verifying algorithmic performance improvements, never assert tight wall-clock thresholds below $0.15\text{ ms}$ (e.g. `expect(t).toBeLessThan(0.05)`). Under full parallel test concurrency (e.g., 8 Vitest workers pegging all CPU cores), thread scheduling latency can introduce up to $30\text{--}50\,\mu\text{s}$ of jitter per call. Assertions must provide a minimum 3x–5x headroom over nominal or compare against unoptimized relative ratios.
- **Typed Array Property Caching**: In inner hot loops (such as `applyCapture`, `depositCurrent`, and `relaxDirichletPhi`), always cache typed array buffer references in local variables (`const occ = t.slotOccupant; const cap = t.spotCapacity;`) and avoid repeated object property lookups or redundant arithmetic on each iteration.
- **Parallel Multi-Agent GPU Serialization (`scripts/test-gpu.sh`)**: In `/teamwork-preview` or parallel subagent workflows, always execute headless Dawn GPU tests via `bash scripts/test-gpu.sh` (or `npm run test:gpu`). It resolves NVM `node`/`npx` in non-interactive shells and serializes `/dev/dxg` adapter access via `flock /tmp/electron-canvas-gpu.lock` to prevent concurrent `GPUDevice` contention across agents.
- **Subagent WebGPU Tooling (`EnableMCPTools: true`)**: Whenever defining custom subagents via `define_subagent`, always set `EnableMCPTools: true` and `EnableWriteTools: true` so spawned agents can invoke `electron-canvas_wgsl-tools` (`validate_and_reflect_wgsl`, `describe_buffer_layout`, `compile_wgsl_dawn`), `electron-canvas_chrome-devtools`, and `electron-canvas_playwright-webgpu`.

---

## 5. Local Network Server & IP Querying Protocol

### Local Server Launching (`serve:lan`)
- The classroom application can be served to local network devices (tablets, phones, other computers on the LAN) using `npm run serve:lan` (or `node scripts/serve.js --lan`).
- The server binds to `0.0.0.0` (default port `8124`, or configured via `PORT`), watches files for hot rebuilding, and writes its runtime metadata to `.server-info.json` in the workspace root.

### Server IP and Port Query Protocol
- Whenever the user asks for the serving IP and port, server status, or network URL (e.g., *"what is the serving IP and port?"*, *"where is the app hosted?"*, *"server IP"*):
  1. Inspect `.server-info.json` or run `npm run server:info` (`node scripts/server-info.js`).
  2. If running, report the active process PID, port, local URL (`http://localhost:<port>/`), and all active LAN network URLs (`http://<ip>:<port>/`).
  3. If stopped or inactive, inform the user that the server is not currently running and provide the command to start it (`npm run serve:lan`) or offer to launch it.

<!-- REFACTOR-GUARDRAILS-2026-10 -->
## Architectural Refactoring & ADR Guardrails (October 2026)

### 1. Strict Layer Dependency Hierarchy
- Module imports MUST strictly point inward: `src/ui/` -> `src/webgpu/` -> `src/sim/`.
- `src/sim/` must never import from `src/webgpu/`, `src/ui/`, DOM APIs, or the Node `webgpu` package.
- `src/webgpu/` must never import from `src/ui/`. Shared camera/layer types and `packRenderUniforms` belong in `src/webgpu/renderContracts.ts`.

### 2. Synchronized ADR & Module Header Amendments
- Whenever a code change modifies behavior governed by `@invariants` / `@anti-scope` at the top of a `.ts` file or a document in `docs/adr/`, update BOTH in the same step:
  1. Update the `@invariants` comment block at the top of the modified `.ts` file so code and comments never contradict each other.
  2. Never delete historical context in `docs/adr/*.md`; append an `## Amendment (October 2026)` section at the bottom of the ADR explaining the new contract.

### 3. Mandatory Verification & Entry-Point Stability
- Run `npm run typecheck` and `npm test` after every step.
- Run `npm run test:gpu` whenever modifying `src/sim/` physics stages or `src/webgpu/` shaders.
- Preserve exports (`SimulationSession`, `flipBatteryPolarity`, `mountApp`) on `src/ui/app.ts` so `npm run build` (`esbuild src/ui/app.ts --bundle --format=esm --outfile=dist/app.js`) succeeds.
