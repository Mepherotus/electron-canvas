/**
 * @module tests/gpu/lesson-contracts-collect.test.ts — Short Dawn GPU smoke test for `collectLessonContracts` (`tests/long/helpers/lessonContractsCollect.ts`).
 * @scope Verifies `collectLessonContracts` on a single preset (`f2-field-before-flow`), single seed (`[1]`), short warmup (`40`) and window (`60`), with all optional sweeps disabled (`includeSiliconSweep: false`, `includeInductorTransient: false`, `includeSandboxSmoke: false`, `includeEdgeDensity: false`, `includePsuWaveContract: false`, `includeZeroBiasContract: false`).
 * @anti-scope Does not run the full multi-seed long suite (`tests/long/lesson-contracts.test.ts`).
 * @invariants
 * - THE short collector test SHALL verify that every replayed step produces finite raw and HUD channel means and that disabled optional sweeps are `null` on the returned artifact.
 * @see ../long/helpers/lessonContractsCollect.ts
 * @see ../../docs/adr/0012-dawn-headless-webgpu-lifetime-pinning-and-sequential-readbacks.md
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  collectLessonContracts,
  type LessonContractsArtifact,
} from '../long/helpers/lessonContractsCollect.js';
import { getTestDevice, releaseTestDevice } from './helpers/device.js';

describe('collectLessonContracts short Dawn smoke', () => {
  let device: GPUDevice;
  let artifact: LessonContractsArtifact;

  beforeAll(async () => {
    device = await getTestDevice();
    artifact = await collectLessonContracts(device, {
      presetIds: ['f2-field-before-flow'],
      seeds: [1],
      warm: 40,
      window: 60,
      includeSiliconSweep: false,
      includeInductorTransient: false,
      includeSandboxSmoke: false,
      includeEdgeDensity: false,
      includePsuWaveContract: false,
      includeZeroBiasContract: false,
    });
  }, 120_000);

  afterAll(() => {
    releaseTestDevice();
  });

  it('returns the expected artifact shape with finite channel means and null optional sweeps', () => {
    expect(artifact.seeds).toEqual([1]);
    expect(artifact.warmSteps).toBe(40);
    expect(artifact.windowSteps).toBe(60);
    expect(artifact.sandboxSmokeFinite).toBe(false);
    expect(artifact.siliconTempSweep).toBeNull();
    expect(artifact.inductorTransient).toBeNull();
    expect(artifact.psuWaveContract).toBeNull();
    expect(artifact.zeroBiasContract).toBeNull();
    expect(typeof artifact.adapter).toBe('string');
    expect(artifact.adapter.length).toBeGreaterThan(0);
    expect(artifact.adapterInfo).toBeDefined();
    expect(typeof artifact.adapterInfo.vendor).toBe('string');
    expect(artifact.steps.length).toBe(4);

    for (const step of artifact.steps) {
      expect(step.presetId).toBe('f2-field-before-flow');
      expect(step.edges).toBeUndefined();
      const channels = Object.values(step.channels);
      expect(channels.length).toBeGreaterThan(0);
      for (const ch of channels) {
        expect(ch.gpuRawSeedMeans).toHaveLength(1);
        expect(ch.gpuHudSeedMeans).toHaveLength(1);
        expect(Number.isFinite(ch.gpuMean)).toBe(true);
        expect(Number.isFinite(ch.gpuHudMean)).toBe(true);
      }
    }
  });
});
