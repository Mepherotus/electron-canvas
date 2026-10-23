/**
 * @module src/webgpu/compile.ts — Compiles WGSL compute shader modules and validates asynchronous compilation diagnostics.
 * @scope Owns `ShaderCompileError` and `createComputePipelines`.
 * @anti-scope Must never import the Node-only `webgpu` npm package; must never import simulation physics or UI DOM modules; must never silently ignore WGSL compilation errors.
 * @invariants
 * - WHEN `createComputePipelines` compiles a WGSL shader module, THE compile module SHALL inspect `module.getCompilationInfo()` and throw `ShaderCompileError` if any message has `type === 'error'`.
 * - IF `device.createComputePipelineAsync` rejects for any entry point, THEN THE compile module SHALL wrap and rethrow the failure as a `ShaderCompileError` prefixed with `label:entryPoint`.
 * @see ../../docs/adr/0002-dual-engine-lockstep-and-zero-readback-rendering.md
 */

export class ShaderCompileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShaderCompileError';
  }
}

export async function createComputePipelines(
  device: GPUDevice,
  label: string,
  code: string,
  layout: GPUPipelineLayout,
  entryPoints: readonly string[],
): Promise<Record<string, GPUComputePipeline>> {
  const module = device.createShaderModule({ label, code });
  const compilationInfo = await module.getCompilationInfo();
  const errors = compilationInfo.messages.filter((m) => m.type === 'error');
  if (errors.length > 0) {
    const errorLines = errors.map((m) => `${label}:${m.lineNum}:${m.linePos} ${m.message}`);
    throw new ShaderCompileError(errorLines.join('\n'));
  }

  const pipelines: Record<string, GPUComputePipeline> = {};
  for (const entryPoint of entryPoints) {
    try {
      pipelines[entryPoint] = await device.createComputePipelineAsync({
        label: `${label}-${entryPoint}`,
        layout,
        compute: {
          module,
          entryPoint,
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      throw new ShaderCompileError(`${label} (${entryPoint}): ${msg}`);
    }
  }

  return pipelines;
}
