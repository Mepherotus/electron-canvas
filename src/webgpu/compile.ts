// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module src/webgpu/compile.ts — Compiles WGSL compute shader modules and validates asynchronous compilation diagnostics.
 * @scope Owns `ShaderCompileError` and `createComputePipelines`.
 * @anti-scope Must never import the Node-only `webgpu` npm package; must never import simulation physics or UI DOM modules; must never silently ignore WGSL compilation errors.
 * @invariants
 * - WHEN `createComputePipelines` compiles a WGSL shader module, THE compile module SHALL inspect `module.getCompilationInfo()` and throw `ShaderCompileError` if any message has `type === 'error'`.
 * - THE compile module SHALL cache each validated `GPUShaderModule` promise per `(device, code)` in a `WeakMap<GPUDevice, Map<string, Promise<GPUShaderModule>>>` and evict a rejected promise so retries recompile.
 * - IF `device.createComputePipelineAsync` rejects for any entry point, THEN THE compile module SHALL wrap and rethrow the failure as a `ShaderCompileError` prefixed with `label:entryPoint`, and SHALL build entry points concurrently via `Promise.all`.
 * @see ../../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

export class ShaderCompileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShaderCompileError';
  }
}

const SHADER_MODULE_CACHE = new WeakMap<GPUDevice, Map<string, Promise<GPUShaderModule>>>();

function getShaderModule(
  device: GPUDevice,
  label: string,
  code: string,
): Promise<GPUShaderModule> {
  let perDevice = SHADER_MODULE_CACHE.get(device);
  if (!perDevice) {
    perDevice = new Map<string, Promise<GPUShaderModule>>();
    SHADER_MODULE_CACHE.set(device, perDevice);
  }
  const cached = perDevice.get(code);
  if (cached) return cached;
  const pending = (async () => {
    const module = device.createShaderModule({ label, code });
    const compilationInfo = await module.getCompilationInfo();
    const errors = compilationInfo.messages.filter((m) => m.type === 'error');
    if (errors.length > 0) {
      const errorLines = errors.map((m) => `${label}:${m.lineNum}:${m.linePos} ${m.message}`);
      throw new ShaderCompileError(errorLines.join('\n'));
    }
    return module;
  })().catch((err) => {
    perDevice?.delete(code);
    throw err;
  });
  perDevice.set(code, pending);
  return pending;
}

export async function createComputePipelines(
  device: GPUDevice,
  label: string,
  code: string,
  layout: GPUPipelineLayout,
  entryPoints: readonly string[],
): Promise<Record<string, GPUComputePipeline>> {
  const module = await getShaderModule(device, label, code);
  const entries = await Promise.all(
    entryPoints.map(async (entryPoint) => {
      try {
        const pipeline = await device.createComputePipelineAsync({
          label: `${label}-${entryPoint}`,
          layout,
          compute: {
            module,
            entryPoint,
          },
        });
        return [entryPoint, pipeline] as const;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        throw new ShaderCompileError(`${label} (${entryPoint}): ${msg}`);
      }
    }),
  );
  const pipelines: Record<string, GPUComputePipeline> = {};
  for (const [entryPoint, pipeline] of entries) {
    pipelines[entryPoint] = pipeline;
  }
  return pipelines;
}
