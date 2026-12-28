// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/renderer.ts — Renders material grids, smoothed potential maps, electromagnetic vector/scalar fields, bond springs, hole rings, and cometed particles directly from GPU storage buffers with zero CPU readback.
 * @scope Re-exports `WGSL_RENDER_GRID`, `WGSL_RENDER_VOLTAGE_PREPASS`, `WGSL_RENDER_VECTORS`, and `WGSL_RENDER_PARTICLES` from `./wgsl/renderShaders.js`; owns `CanvasRenderer` (`create`, `rebindState`, `renderToView`, `getConvolvedVoltageBuffer`, `destroy`).
 * @anti-scope Must never perform GPU-to-CPU staging buffer readbacks (`mapAsync`); must never bind more than 8 storage buffers in a single shader stage; must never render holes as particle sprites.
 * @invariants
 * - THE renderer module SHALL keep storage-buffer budgets at grid `5`, voltage pre-pass `4`, and `vectorPipeline`/`nucleiPipeline`/`vacanciesPipeline`/`electronsPipeline` at most `4` (below the mobile limit of 8).
 * - WHEN `layers.voltageMap` is enabled with `kernelRadius > 0`, THE renderer module SHALL dispatch the separable `WGSL_RENDER_VOLTAGE_PREPASS` compute passes `convolveVoltageX` then `convolveVoltageY` (`ceil(nRho / 64)` workgroups) on the same command encoder before Pass A, and `sampleConvolvedVoltage` SHALL read `convolvedVoltage` through one bilinear fetch.
 * - WHEN rendering free electrons (`mode === 2u`), THE renderer module SHALL threshold thermal-scaled velocity comet tails at `speed > 1.25 * vTh` so sub-thermal jitters at rest do not produce omnidirectional tail noise.
 * - WHEN rendering valence bond slots (`mode === 1u`), THE renderer module SHALL draw vacant slots (`slotOccupant[slot] < 0` on spots with `capacity >= 1`) as hollow orbital rings at `slotAnchor(slot).pos`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 * @see ../../docs/adr/0005-non-particle-holes-as-bond-vacancies.md
 * @see ../../docs/adr/0014-high-dpi-clamping-and-viewport-locked-relative-packaging.md
 */

import type { GpuState } from './state.js';
import {
  type CameraTransform,
  type LayerVisibility,
  type VoltageMapMode,
  packLayerFlags,
  packRenderUniforms,
  RENDER_UNIFORMS_BYTES,
  type RenderUniformValues,
} from './renderContracts.js';

export {
  WGSL_RENDER_GRID,
  WGSL_RENDER_VOLTAGE_PREPASS,
  WGSL_RENDER_VECTORS,
  WGSL_RENDER_PARTICLES,
} from './wgsl/renderShaders.js';
import {
  WGSL_RENDER_GRID,
  WGSL_RENDER_VOLTAGE_PREPASS,
  WGSL_RENDER_VECTORS,
  WGSL_RENDER_PARTICLES,
} from './wgsl/renderShaders.js';

const ALPHA_BLEND: GPUBlendState = {
  color: {
    srcFactor: 'src-alpha',
    dstFactor: 'one-minus-src-alpha',
    operation: 'add',
  },
  alpha: {
    srcFactor: 'one',
    dstFactor: 'one-minus-src-alpha',
    operation: 'add',
  },
};

export class CanvasRenderer {
  static async create(
    state: GpuState,
    format: GPUTextureFormat = 'rgba8unorm',
  ): Promise<CanvasRenderer> {
    const device = state.device;

    // Render uniform buffer (64 bytes std140)
    const renderUniformBuffer = device.createBuffer({
      label: 'renderUniforms',
      size: RENDER_UNIFORMS_BYTES,
      usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST,
    });

    // Group 0 layout (SimParams + RenderUniforms)
    const renderGroup0Layout = device.createBindGroupLayout({
      label: 'renderGroup0Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT | GPUShaderStage.COMPUTE,
          buffer: { type: 'uniform' },
        },
      ],
    });

    // Pass A: Grid Group 1 layout (sites, fieldEB, rho)
    const gridGroup1Layout = device.createBindGroupLayout({
      label: 'gridGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 4,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    // Pass A pre-convolution: Voltage pre-pass Group 1 layout (rho, phi, voltageScratch, convolvedVoltage)
    const voltagePrepassGroup1Layout = device.createBindGroupLayout({
      label: 'voltagePrepassGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.COMPUTE,
          buffer: { type: 'storage' },
        },
      ],
    });

    // Pass B: Vectors Group 1 layout (fieldEB, sites, fieldJ)
    const vectorGroup1Layout = device.createBindGroupLayout({
      label: 'vectorGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    // Pass C: Particles Group 1 layout (electrons, nuclei, spots, slotOccupant)
    const particleGroup1Layout = device.createBindGroupLayout({
      label: 'particleGroup1Layout',
      entries: [
        {
          binding: 0,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 1,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 2,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
        {
          binding: 3,
          visibility: GPUShaderStage.VERTEX | GPUShaderStage.FRAGMENT,
          buffer: { type: 'read-only-storage' },
        },
      ],
    });

    // Pipeline Layouts
    const gridPipelineLayout = device.createPipelineLayout({
      label: 'gridPipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, gridGroup1Layout],
    });

    const voltagePrepassPipelineLayout = device.createPipelineLayout({
      label: 'voltagePrepassPipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, voltagePrepassGroup1Layout],
    });

    const vectorPipelineLayout = device.createPipelineLayout({
      label: 'vectorPipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, vectorGroup1Layout],
    });

    const particlePipelineLayout = device.createPipelineLayout({
      label: 'particlePipelineLayout',
      bindGroupLayouts: [renderGroup0Layout, particleGroup1Layout],
    });

    // Shader Modules
    const gridModule = device.createShaderModule({
      label: 'gridModule',
      code: WGSL_RENDER_GRID,
    });

    const voltagePrepassModule = device.createShaderModule({
      label: 'voltagePrepassModule',
      code: WGSL_RENDER_VOLTAGE_PREPASS,
    });

    const vectorModule = device.createShaderModule({
      label: 'vectorModule',
      code: WGSL_RENDER_VECTORS,
    });

    const particleModule = device.createShaderModule({
      label: 'particleModule',
      code: WGSL_RENDER_PARTICLES,
    });

    // Pipelines
    const gridPipeline = device.createRenderPipeline({
      label: 'gridPipeline',
      layout: gridPipelineLayout,
      vertex: {
        module: gridModule,
        entryPoint: 'vsGrid',
      },
      fragment: {
        module: gridModule,
        entryPoint: 'fsGrid',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const voltagePrepassXPipeline = device.createComputePipeline({
      label: 'voltagePrepassXPipeline',
      layout: voltagePrepassPipelineLayout,
      compute: {
        module: voltagePrepassModule,
        entryPoint: 'convolveVoltageX',
      },
    });

    const voltagePrepassYPipeline = device.createComputePipeline({
      label: 'voltagePrepassYPipeline',
      layout: voltagePrepassPipelineLayout,
      compute: {
        module: voltagePrepassModule,
        entryPoint: 'convolveVoltageY',
      },
    });

    const vectorPipeline = device.createRenderPipeline({
      label: 'vectorPipeline',
      layout: vectorPipelineLayout,
      vertex: {
        module: vectorModule,
        entryPoint: 'vsVectors',
      },
      fragment: {
        module: vectorModule,
        entryPoint: 'fsVectors',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const nucleiPipeline = device.createRenderPipeline({
      label: 'nucleiPipeline',
      layout: particlePipelineLayout,
      vertex: {
        module: particleModule,
        entryPoint: 'vsNuclei',
      },
      fragment: {
        module: particleModule,
        entryPoint: 'fsParticle',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const vacanciesPipeline = device.createRenderPipeline({
      label: 'vacanciesPipeline',
      layout: particlePipelineLayout,
      vertex: {
        module: particleModule,
        entryPoint: 'vsVacancies',
      },
      fragment: {
        module: particleModule,
        entryPoint: 'fsParticle',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const electronsPipeline = device.createRenderPipeline({
      label: 'electronsPipeline',
      layout: particlePipelineLayout,
      vertex: {
        module: particleModule,
        entryPoint: 'vsElectrons',
      },
      fragment: {
        module: particleModule,
        entryPoint: 'fsParticle',
        targets: [{ format, blend: ALPHA_BLEND }],
      },
      primitive: { topology: 'triangle-list' },
    });

    const renderer = new CanvasRenderer(
      device,
      state,
      renderUniformBuffer,
      renderGroup0Layout,
      gridGroup1Layout,
      voltagePrepassGroup1Layout,
      vectorGroup1Layout,
      particleGroup1Layout,
      voltagePrepassXPipeline,
      voltagePrepassYPipeline,
      gridPipeline,
      vectorPipeline,
      nucleiPipeline,
      vacanciesPipeline,
      electronsPipeline,
    );

    renderer.rebindState(state);
    return renderer;
  }

  readonly device: GPUDevice;
  state: GpuState;
  readonly renderUniformBuffer: GPUBuffer;
  readonly renderUniformArrayBuffer: ArrayBuffer;
  fieldGain: number = 1.0;

  readonly renderGroup0Layout: GPUBindGroupLayout;
  readonly gridGroup1Layout: GPUBindGroupLayout;
  readonly voltagePrepassGroup1Layout: GPUBindGroupLayout;
  readonly vectorGroup1Layout: GPUBindGroupLayout;
  readonly particleGroup1Layout: GPUBindGroupLayout;

  readonly voltagePrepassXPipeline: GPUComputePipeline;
  readonly voltagePrepassYPipeline: GPUComputePipeline;
  readonly gridPipeline: GPURenderPipeline;
  readonly vectorPipeline: GPURenderPipeline;
  readonly nucleiPipeline: GPURenderPipeline;
  readonly vacanciesPipeline: GPURenderPipeline;
  readonly electronsPipeline: GPURenderPipeline;

  renderGroup0!: GPUBindGroup;
  gridGroup1!: GPUBindGroup;
  voltagePrepassGroup1!: GPUBindGroup;
  vectorGroup1!: GPUBindGroup;
  particleGroup1!: GPUBindGroup;
  voltageScratchBuffer: GPUBuffer | null = null;
  convolvedVoltageBuffer: GPUBuffer | null = null;
  convolvedVoltageCapacity = 0;

  constructor(
    device: GPUDevice,
    state: GpuState,
    renderUniformBuffer: GPUBuffer,
    renderGroup0Layout: GPUBindGroupLayout,
    gridGroup1Layout: GPUBindGroupLayout,
    voltagePrepassGroup1Layout: GPUBindGroupLayout,
    vectorGroup1Layout: GPUBindGroupLayout,
    particleGroup1Layout: GPUBindGroupLayout,
    voltagePrepassXPipeline: GPUComputePipeline,
    voltagePrepassYPipeline: GPUComputePipeline,
    gridPipeline: GPURenderPipeline,
    vectorPipeline: GPURenderPipeline,
    nucleiPipeline: GPURenderPipeline,
    vacanciesPipeline: GPURenderPipeline,
    electronsPipeline: GPURenderPipeline,
  ) {
    this.device = device;
    this.state = state;
    this.renderUniformBuffer = renderUniformBuffer;
    this.renderUniformArrayBuffer = new ArrayBuffer(RENDER_UNIFORMS_BYTES);

    this.renderGroup0Layout = renderGroup0Layout;
    this.gridGroup1Layout = gridGroup1Layout;
    this.voltagePrepassGroup1Layout = voltagePrepassGroup1Layout;
    this.vectorGroup1Layout = vectorGroup1Layout;
    this.particleGroup1Layout = particleGroup1Layout;

    this.voltagePrepassXPipeline = voltagePrepassXPipeline;
    this.voltagePrepassYPipeline = voltagePrepassYPipeline;
    this.gridPipeline = gridPipeline;
    this.vectorPipeline = vectorPipeline;
    this.nucleiPipeline = nucleiPipeline;
    this.vacanciesPipeline = vacanciesPipeline;
    this.electronsPipeline = electronsPipeline;
  }

  rebindState(state: GpuState): void {
    this.state = state;
    if (
      state.layout.nRho > this.convolvedVoltageCapacity ||
      !this.voltageScratchBuffer ||
      !this.convolvedVoltageBuffer
    ) {
      const bytes = Math.max(16, state.layout.nRho * 4);
      this.voltageScratchBuffer?.destroy();
      this.convolvedVoltageBuffer?.destroy();
      this.voltageScratchBuffer = this.device.createBuffer({
        label: 'voltageScratch',
        size: bytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST,
      });
      this.convolvedVoltageBuffer = this.device.createBuffer({
        label: 'convolvedVoltage',
        size: bytes,
        usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC,
      });
      this.convolvedVoltageCapacity = state.layout.nRho;
    }

    this.renderGroup0 = this.device.createBindGroup({
      label: 'renderGroup0',
      layout: this.renderGroup0Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.params } },
        { binding: 1, resource: { buffer: this.renderUniformBuffer } },
      ],
    });

    this.gridGroup1 = this.device.createBindGroup({
      label: 'gridGroup1',
      layout: this.gridGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.sites } },
        { binding: 1, resource: { buffer: state.buffers.fieldEB } },
        { binding: 2, resource: { buffer: state.buffers.rho } },
        { binding: 3, resource: { buffer: state.buffers.phi } },
        { binding: 4, resource: { buffer: this.convolvedVoltageBuffer! } },
      ],
    });

    this.voltagePrepassGroup1 = this.device.createBindGroup({
      label: 'voltagePrepassGroup1',
      layout: this.voltagePrepassGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.rho } },
        { binding: 1, resource: { buffer: state.buffers.phi } },
        { binding: 2, resource: { buffer: this.voltageScratchBuffer! } },
        { binding: 3, resource: { buffer: this.convolvedVoltageBuffer! } },
      ],
    });

    this.vectorGroup1 = this.device.createBindGroup({
      label: 'vectorGroup1',
      layout: this.vectorGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.fieldEB } },
        { binding: 1, resource: { buffer: state.buffers.sites } },
        { binding: 2, resource: { buffer: state.buffers.fieldJ } },
      ],
    });

    this.particleGroup1 = this.device.createBindGroup({
      label: 'particleGroup1',
      layout: this.particleGroup1Layout,
      entries: [
        { binding: 0, resource: { buffer: state.buffers.electrons } },
        { binding: 1, resource: { buffer: state.buffers.nuclei } },
        { binding: 2, resource: { buffer: state.buffers.spots } },
        { binding: 3, resource: { buffer: state.buffers.slotOccupant } },
      ],
    });
  }

  renderToView(
    view: GPUTextureView,
    camera: CameraTransform,
    layers: LayerVisibility,
    opts?: {
      fieldGain?: number;
      pointScale?: number;
      time?: number;
      voltageKernelRadius?: number;
      voltageMapMode?: VoltageMapMode | number;
      invMu0?: number;
      zoomRel?: number;
    },
  ): void {
    const flags = packLayerFlags(layers);
    const ndc = camera.toNdcTransform();
    const bufferWidth = Math.floor(camera.viewportWidth * camera.dpr);
    const bufferHeight = Math.floor(camera.viewportHeight * camera.dpr);

    const sourceVoltage = Number.isFinite(this.state.params.sourceVoltage)
      ? this.state.params.sourceVoltage
      : 0;
    const baseGain = Number.isFinite(opts?.fieldGain ?? this.fieldGain)
      ? (opts?.fieldGain ?? this.fieldGain)
      : 1.0;
    const vRef = Math.max(1.0, Math.abs(sourceVoltage));
    const adaptiveGain = baseGain / Math.pow(vRef, 0.35);
    const eps0 = Number.isFinite(this.state.params.eps0) && this.state.params.eps0 > 0
      ? this.state.params.eps0
      : 1.0;
    const c = Number.isFinite(this.state.params.c) && this.state.params.c > 0
      ? this.state.params.c
      : 1.0;
    const invMu0 = opts?.invMu0 ?? eps0 * c * c;
    const fitZoomApprox = Math.max(1e-6, 0.94 * Math.min(Math.max(1, camera.viewportWidth) / Math.max(1, this.state.params.sceneW), Math.max(1, camera.viewportHeight) / Math.max(1, this.state.params.sceneH)));
    const zoomRel = opts?.zoomRel ?? camera.state.zoom / fitZoomApprox;
    const kernelRadius = Math.max(0, Math.min(16, Math.round(opts?.voltageKernelRadius ?? 3)));

    const uniformValues: RenderUniformValues = {
      ndcTransform: ndc,
      viewportPx: [bufferWidth, bufferHeight],
      zoom: camera.state.zoom,
      time: opts?.time ?? 0,
      layerFlags: flags,
      fieldGain: adaptiveGain,
      pointScale: opts?.pointScale ?? 1.0,
      voltageKernelRadius: kernelRadius,
      voltageMapMode:
        opts?.voltageMapMode === 'rho' || opts?.voltageMapMode === 1 ? 1 : 0,
      invMu0,
      zoomRel,
    };

    packRenderUniforms(uniformValues, this.renderUniformArrayBuffer);
    this.device.queue.writeBuffer(
      this.renderUniformBuffer,
      0,
      this.renderUniformArrayBuffer,
    );

    const commandEncoder = this.device.createCommandEncoder({
      label: 'CanvasRendererEncoder',
    });

    if (layers.voltageMap && kernelRadius > 0) {
      const workgroups = Math.ceil(this.state.layout.nRho / 64);
      if (workgroups > 0 && this.voltageScratchBuffer && this.convolvedVoltageBuffer) {
        const passX = commandEncoder.beginComputePass({ label: 'VoltagePrepassX' });
        passX.setPipeline(this.voltagePrepassXPipeline);
        passX.setBindGroup(0, this.renderGroup0);
        passX.setBindGroup(1, this.voltagePrepassGroup1);
        passX.dispatchWorkgroups(workgroups);
        passX.end();
        const passY = commandEncoder.beginComputePass({ label: 'VoltagePrepassY' });
        passY.setPipeline(this.voltagePrepassYPipeline);
        passY.setBindGroup(0, this.renderGroup0);
        passY.setBindGroup(1, this.voltagePrepassGroup1);
        passY.dispatchWorkgroups(workgroups);
        passY.end();
      }
    }

    const pass = commandEncoder.beginRenderPass({
      colorAttachments: [
        {
          view,
          clearValue: { r: 11 / 255, g: 16 / 255, b: 32 / 255, a: 1.0 },
          loadOp: 'clear',
          storeOp: 'store',
        },
      ],
    });

    // Pass A: Lattice grid, materials, and field/voltage/energy overlays
    pass.setPipeline(this.gridPipeline);
    pass.setBindGroup(0, this.renderGroup0);
    pass.setBindGroup(1, this.gridGroup1);
    pass.draw(6, 1);

    // Pass B: Vector glyphs (electric field, Poynting vector, and/or current density J: 3 instances per 2x2 cell)
    if (layers.electricField || layers.energyFlow || layers.currentDensity) {
      const cols = Math.floor((this.state.params.sceneW + 1) / 2);
      const rows = Math.floor((this.state.params.sceneH + 1) / 2);
      const instanceCount = cols * rows * 3;
      if (instanceCount > 0) {
        pass.setPipeline(this.vectorPipeline);
        pass.setBindGroup(0, this.renderGroup0);
        pass.setBindGroup(1, this.vectorGroup1);
        pass.draw(6, instanceCount);
      }
    }

    // Pass C: Particles
    let boundPassC = false;
    const ensurePassCBound = () => {
      if (!boundPassC) {
        pass.setBindGroup(0, this.renderGroup0);
        pass.setBindGroup(1, this.particleGroup1);
        boundPassC = true;
      }
    };

    // Sub-draw C1: Nuclei (2 instances per nucleus: solid core + rest-position ghost ring when displaced; also renders fixed dopant ions when carriers are visible)
    if (
      (layers.nucleiVibration || layers.freeElectrons || layers.vacancies) &&
      this.state.counts.nuclei > 0
    ) {
      ensurePassCBound();
      pass.setPipeline(this.nucleiPipeline);
      pass.draw(6, 2 * this.state.counts.nuclei);
    }

    // Sub-draw C2: Bond Vacancies ("Holes")
    if (layers.vacancies && this.state.counts.spots > 0) {
      ensurePassCBound();
      pass.setPipeline(this.vacanciesPipeline);
      pass.draw(6, 2 * this.state.counts.spots);
    }

    // Sub-draw C3: Bonding and Free Electrons
    if (
      (layers.bondingElectrons || layers.freeElectrons) &&
      this.state.counts.electrons > 0
    ) {
      ensurePassCBound();
      pass.setPipeline(this.electronsPipeline);
      pass.draw(6, this.state.counts.electrons);
    }

    pass.end();
    this.device.queue.submit([commandEncoder.finish()]);
  }

  getConvolvedVoltageBuffer(): GPUBuffer | null {
    return this.convolvedVoltageBuffer;
  }

  destroy(): void {
    this.renderUniformBuffer.destroy();
    this.voltageScratchBuffer?.destroy();
    this.convolvedVoltageBuffer?.destroy();
    this.voltageScratchBuffer = null;
    this.convolvedVoltageBuffer = null;
    this.convolvedVoltageCapacity = 0;
  }
}
