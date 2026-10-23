import { describe, it, expect, vi } from 'vitest';
import { requestSimDevice, WebGpuUnavailableError } from '../../src/webgpu/device.js';

describe('requestSimDevice', () => {
  it('throws WebGpuUnavailableError when no adapter exists', async () => {
    const fakeGpu = { requestAdapter: async () => null } as unknown as GPU;
    await expect(requestSimDevice(fakeGpu)).rejects.toBeInstanceOf(WebGpuUnavailableError);
  });

  it('requests adapter with high-performance power preference', async () => {
    let capturedOptions: GPURequestAdapterOptions | undefined;
    const fakeDevice = {
      lost: Promise.resolve({ reason: 'destroyed', message: 'test' }),
    } as unknown as GPUDevice;
    const fakeAdapter = {
      requestDevice: async () => fakeDevice,
    } as unknown as GPUAdapter;
    const fakeGpu = {
      requestAdapter: async (options?: GPURequestAdapterOptions) => {
        capturedOptions = options;
        return fakeAdapter;
      },
    } as unknown as GPU;

    const device = await requestSimDevice(fakeGpu);
    expect(device).toBe(fakeDevice);
    expect(capturedOptions).toEqual({ powerPreference: 'high-performance' });
  });

  it('falls back to default requestAdapter() when high-performance returns null', async () => {
    const calls: (GPURequestAdapterOptions | undefined)[] = [];
    const fakeDevice = {
      lost: Promise.resolve({ reason: 'destroyed', message: 'test' }),
    } as unknown as GPUDevice;
    const fakeAdapter = {
      requestDevice: async () => fakeDevice,
    } as unknown as GPUAdapter;
    const fakeGpu = {
      requestAdapter: async (options?: GPURequestAdapterOptions) => {
        calls.push(options);
        if (options?.powerPreference === 'high-performance') {
          return null;
        }
        return fakeAdapter;
      },
    } as unknown as GPU;

    const device = await requestSimDevice(fakeGpu);
    expect(device).toBe(fakeDevice);
    expect(calls).toEqual([{ powerPreference: 'high-performance' }, undefined]);
  });

  it('calls requestDevice without requiredLimits', async () => {
    let capturedDescriptor: GPUDeviceDescriptor | undefined = { requiredLimits: { maxComputeInvocationsPerWorkgroup: 512 } };
    const fakeDevice = {
      lost: Promise.resolve({ reason: 'destroyed', message: 'test' }),
    } as unknown as GPUDevice;
    const fakeAdapter = {
      requestDevice: async (desc?: GPUDeviceDescriptor) => {
        capturedDescriptor = desc;
        return fakeDevice;
      },
    } as unknown as GPUAdapter;
    const fakeGpu = {
      requestAdapter: async () => fakeAdapter,
    } as unknown as GPU;

    await requestSimDevice(fakeGpu);
    expect(capturedDescriptor?.requiredLimits).toBeUndefined();
  });

  it('logs when device.lost resolves', async () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    let resolveLost!: (info: { reason: string; message: string }) => void;
    const lostPromise = new Promise<{ reason: string; message: string }>((resolve) => {
      resolveLost = resolve;
    });
    const fakeDevice = {
      lost: lostPromise,
    } as unknown as GPUDevice;
    const fakeAdapter = {
      requestDevice: async () => fakeDevice,
    } as unknown as GPUAdapter;
    const fakeGpu = {
      requestAdapter: async () => fakeAdapter,
    } as unknown as GPU;

    await requestSimDevice(fakeGpu);
    expect(consoleSpy).not.toHaveBeenCalled();

    resolveLost({ reason: 'destroyed', message: 'device destroyed' });
    await lostPromise;
    await new Promise((r) => setTimeout(r, 10));

    expect(consoleSpy).toHaveBeenCalled();
    consoleSpy.mockRestore();
  });
});
