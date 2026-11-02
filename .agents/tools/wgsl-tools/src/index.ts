#!/usr/bin/env node
/**
 * @module .agents/tools/wgsl-tools/src/index.ts — MCP stdio server (`electron-canvas_wgsl-tools`) for static WGSL reflection, buffer-layout inspection and headless Dawn (Tint) compilation.
 * @scope Owns the `validate_and_reflect_wgsl`, `describe_buffer_layout` and `compile_wgsl_dawn` tools and the module-pinned Dawn instance (`getDawnGpu`).
 * @anti-scope Must never edit repository files or run simulations; must never let the pinned Dawn `GPU` instance be garbage-collected while a device created from it is alive.
 * @invariants
 * - WHEN a shader is reflected, THE wgsl-tools server SHALL flag any workgroup above 256 invocations and any shader declaring more than 8 storage buffers.
 * - WHEN `compile_wgsl_dawn` validates pipelines, THE wgsl-tools server SHALL request a Dawn device with the default WebGPU limits, which equal the mobile ceilings (256 invocations, 16384 bytes of workgroup storage, 8 storage buffers per stage), so over-limit pipelines fail, and SHALL report the enforced limits.
 * - THE wgsl-tools server SHALL create the Dawn `GPU` instance once (`pinnedDawnGpu`) and reuse it for every `compile_wgsl_dawn` call.
 * @see ../../../../docs/adr/0020-mobile-webgpu-baseline-ceilings.md
 * @see ../../../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
// @ts-ignore
import { WgslReflect } from 'wgsl_reflect/wgsl_reflect.module.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WORKSPACE_ROOT = path.resolve(__dirname, '../../../..');

// Pin Dawn wgpu::Instance at module scope for the process lifetime (ADR-0012)
let pinnedDawnGpu: any = null;
let dawnGlobalsInitialized = false;

async function getDawnGpu(): Promise<any> {
  if (!pinnedDawnGpu) {
    const webgpuEntry = pathToFileURL(
      path.join(WORKSPACE_ROOT, 'node_modules', 'webgpu', 'index.js')
    ).href;
    const webgpuMod: any = await import(webgpuEntry);
    if (!dawnGlobalsInitialized && webgpuMod.globals) {
      Object.assign(globalThis, webgpuMod.globals);
      dawnGlobalsInitialized = true;
    }
    pinnedDawnGpu = webgpuMod.create([]);
  }
  return pinnedDawnGpu;
}

const server = new Server(
  {
    name: 'wgsl-tools',
    version: '1.2.0',
  },
  {
    capabilities: {
      tools: {},
    },
  }
);

server.setRequestHandler(ListToolsRequestSchema, async () => {
  return {
    tools: [
      {
        name: 'validate_and_reflect_wgsl',
        description:
          'Parses and reflects a WGSL shader. Returns entry points, workgroup sizes, mobile-safety limit checks (total invocations <= 256, storage buffers <= 8), bind groups, uniforms, and storage buffers.',
        inputSchema: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'The WGSL shader source code to analyze.',
            },
          },
          required: ['code'],
        },
      },
      {
        name: 'describe_buffer_layout',
        description:
          'Analyzes struct memory layouts in WGSL code, reporting exact byte offsets, internal padding gaps, struct stride, uniform-buffer alignment warnings (e.g. 16-byte array stride, vec3 alignment traps), and generates copy-pasteable TypeScript offset maps for CPU TypedArray writing.',
        inputSchema: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'The WGSL shader source code containing struct definitions.',
            },
          },
          required: ['code'],
        },
      },
      {
        name: 'compile_wgsl_dawn',
        description:
          'Compiles a WGSL shader module using the real headless Dawn (Tint) WebGPU compiler and optionally validates compute pipeline creation under mobile hardware limits (maxComputeInvocationsPerWorkgroup=256, maxComputeWorkgroupStorageSize=16384, maxStorageBuffersPerShaderStage=8). Returns exact line/column Tint diagnostics.',
        inputSchema: {
          type: 'object',
          properties: {
            code: {
              type: 'string',
              description: 'The WGSL shader source code to compile on Dawn.',
            },
            label: {
              type: 'string',
              description: 'Optional shader module label for diagnostic messages.',
            },
            entryPoints: {
              type: 'array',
              items: { type: 'string' },
              description:
                'Optional list of compute entry point names to validate via createComputePipelineAsync (auto layout). If omitted, all @compute entry points discovered via reflection are validated.',
            },
          },
          required: ['code'],
        },
      },
    ],
  };
});

server.setRequestHandler(CallToolRequestSchema, async (request) => {
  const { name, arguments: args } = request.params;
  const code = (args?.code as string) || '';

  if (name === 'validate_and_reflect_wgsl') {
    try {
      const reflect = new WgslReflect(code);
      const entryPoints = reflect.entry
        ? {
            vertex: reflect.entry.vertex?.map((e: any) => ({ name: e.name })),
            fragment: reflect.entry.fragment?.map((e: any) => ({ name: e.name })),
            compute: reflect.entry.compute?.map((e: any) => {
              const ws = e.workgroupSize;
              const x = Array.isArray(ws) ? ws[0] : ws?.x || 1;
              const y = Array.isArray(ws) ? ws[1] : ws?.y || 1;
              const z = Array.isArray(ws) ? ws[2] : ws?.z || 1;
              const totalInvocations = x * y * z;
              return {
                name: e.name,
                workgroupSize: { x, y, z },
                totalInvocations,
                mobileSafe: totalInvocations <= 256,
                mobileWarning:
                  totalInvocations > 256
                    ? `Total workgroup invocations (${totalInvocations}) exceed the cross-platform mobile baseline ceiling (256).`
                    : null,
              };
            }),
          }
        : {};

      const uniforms =
        reflect.uniforms?.map((u: any) => ({
          name: u.name,
          group: u.group,
          binding: u.binding,
          type: u.type?.name || 'unknown',
        })) || [];

      const storage =
        reflect.storage?.map((s: any) => ({
          name: s.name,
          group: s.group,
          binding: s.binding,
          type: s.type?.name || 'unknown',
        })) || [];

      const storageBufferCount = storage.length;
      const mobileStorageSafe = storageBufferCount <= 8;
      const mobileStorageWarning = mobileStorageSafe
        ? null
        : `Shader declares ${storageBufferCount} storage buffers, exceeding the mobile WebGPU ceiling (maxStorageBuffersPerShaderStage = 8, ADR-0020).`;

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: 'success',
                entryPoints,
                uniforms,
                storage,
                storageBufferCount,
                mobileStorageSafe,
                mobileStorageWarning,
                structCount: reflect.structs?.length || 0,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (err: any) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `WGSL Parsing/Reflection Error: ${err.message || String(err)}`,
          },
        ],
      };
    }
  }

  if (name === 'compile_wgsl_dawn') {
    let device: any = null;
    try {
      const label = (args?.label as string) || 'shader';
      let entryPoints = Array.isArray(args?.entryPoints)
        ? (args.entryPoints as string[])
        : undefined;

      if (!entryPoints) {
        try {
          const reflect = new WgslReflect(code);
          entryPoints = reflect.entry?.compute?.map((e: any) => e.name) || [];
        } catch {
          entryPoints = [];
        }
      }

      const gpu = await getDawnGpu();
      const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) {
        throw new Error('Dawn WebGPU adapter unavailable on this host.');
      }
      device = await adapter.requestDevice();

      device.pushErrorScope('validation');
      const module = device.createShaderModule({ label, code });
      const compilationInfo = await module.getCompilationInfo();
      const messages = (compilationInfo?.messages || []).map((m: any) => ({
        type: m.type,
        message: m.message,
        lineNum: m.lineNum,
        linePos: m.linePos,
        offset: m.offset,
        length: m.length,
      }));
      const shaderValidationError = await device.popErrorScope();

      const pipelineResults: Record<string, { valid: boolean; error: string | null }> = {};
      const hasCompileErrors =
        messages.some((m: any) => m.type === 'error') || shaderValidationError !== null;

      if (!hasCompileErrors && entryPoints && entryPoints.length > 0) {
        for (const ep of entryPoints) {
          device.pushErrorScope('validation');
          let pipeErr: string | null = null;
          try {
            await device.createComputePipelineAsync({
              label: `${label}-${ep}`,
              layout: 'auto',
              compute: { module, entryPoint: ep },
            });
          } catch (e: any) {
            pipeErr = e?.message || String(e);
          }
          const scopeErr = await device.popErrorScope();
          const combinedErr = pipeErr || (scopeErr ? scopeErr.message : null);
          pipelineResults[ep] = {
            valid: combinedErr === null,
            error: combinedErr,
          };
        }
      }

      const allPipelinesValid = Object.values(pipelineResults).every((r) => r.valid);
      const valid = !hasCompileErrors && allPipelinesValid;

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: valid ? 'success' : 'CompileOrValidationError',
                valid,
                label,
                deviceLimitsEnforced: {
                  maxComputeInvocationsPerWorkgroup: device.limits.maxComputeInvocationsPerWorkgroup,
                  maxComputeWorkgroupStorageSize: device.limits.maxComputeWorkgroupStorageSize,
                  maxStorageBuffersPerShaderStage: device.limits.maxStorageBuffersPerShaderStage,
                },
                messages,
                shaderValidationError: shaderValidationError ? shaderValidationError.message : null,
                pipelineResults,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (err: any) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Dawn WGSL Compilation Error: ${err.message || String(err)}`,
          },
        ],
      };
    } finally {
      if (device) {
        try {
          device.destroy();
        } catch {
          // ignore
        }
      }
    }
  }

  if (name === 'describe_buffer_layout') {
    try {
      const reflect = new WgslReflect(code);
      const structs = reflect.structs || [];
      const structReports: any[] = [];

      for (const s of structs) {
        const members: any[] = [];
        const tsFields: Record<string, number> = {};
        const warnings: string[] = [];

        const memberList = s.members || [];
        for (let i = 0; i < memberList.length; i++) {
          const m = memberList[i];
          const typeName = m.type?.name || 'unknown';
          tsFields[m.name] = m.offset;

          // Check for padding gap before next member or end of struct
          let paddingGapAfter = 0;
          if (i + 1 < memberList.length) {
            const nextM = memberList[i + 1];
            paddingGapAfter = nextM.offset - (m.offset + m.size);
          } else {
            paddingGapAfter = s.size - (m.offset + m.size);
          }

          if (typeName.startsWith('vec3')) {
            warnings.push(
              `Member '${m.name}' is of type '${typeName}' (takes 12 bytes but requires 16-byte alignment). Note trailing 4-byte padding before next 16-byte boundary.`
            );
          }

          members.push({
            name: m.name,
            type: typeName,
            offset: m.offset,
            size: m.size,
            paddingGapAfter: paddingGapAfter > 0 ? paddingGapAfter : 0,
          });
        }

        const isMultipleOf16 = s.size % 16 === 0;
        if (!isMultipleOf16) {
          warnings.push(
            `Total struct stride (${s.size} bytes) is NOT a multiple of 16. If used in an array within a uniform buffer, WebGPU requires array element stride to be aligned to 16 bytes.`
          );
        }

        // Generate TypeScript code representation
        const tsLines = Object.entries(tsFields)
          .map(([k, v]) => `  ${k}: ${v},`)
          .join('\n');
        const tsSnippet = `export const ${s.name.toUpperCase()}_LAYOUT = {\n${tsLines}\n  STRIDE: ${s.size},\n} as const;`;

        structReports.push({
          structName: s.name,
          strideBytes: s.size,
          isMultipleOf16,
          members,
          warnings: warnings.length > 0 ? warnings : ['None - layout complies with WebGPU alignment rules.'],
          typeScriptOffsetMap: tsSnippet,
        });
      }

      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(
              {
                status: 'success',
                structCount: structs.length,
                structs: structReports,
              },
              null,
              2
            ),
          },
        ],
      };
    } catch (err: any) {
      return {
        isError: true,
        content: [
          {
            type: 'text',
            text: `Buffer Layout Description Error: ${err.message || String(err)}`,
          },
        ],
      };
    }
  }

  throw new Error(`Unknown tool: ${name}`);
});

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error('WGSL Tools MCP server running on stdio');
}

main().catch((error) => {
  console.error('Fatal error in WGSL Tools MCP server:', error);
  process.exit(1);
});
