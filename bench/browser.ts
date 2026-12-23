// SPDX-License-Identifier: AGPL-3.0-only
/**
 * @module bench/browser.ts — Browser UI harness for running F7 and F5 WebGPU throughput benchmarks and exporting JSON results.
 * @scope
 * - Browser benchmark UI event wiring (`#run-btn`, `#copy-btn`), status updates, and HTML table rendering of `BenchResult[]`.
 * - `window.__benchLoaded` and `window.__benchResults` telemetry hooks for automated browser inspection.
 * @anti-scope
 * - Must never import Node-only modules (`fs`, `os`, `webgpu` Dawn bindings).
 * - Must never leak `GPUDevice` allocations across repeated benchmark runs.
 * @invariants
 * - WHEN a benchmark run completes or throws an error THE browser benchmark module SHALL call `device.destroy()` inside a `finally` block.
 * - IF `navigator.gpu` is unavailable in the browser THEN THE browser benchmark module SHALL report the missing WebGPU error clearly in `#status` and re-enable the run button.
 * @see ../docs/adr/0021-gpu-only-architecture-and-cpu-solver-retirement.md
 */

import { requestSimDevice } from '../src/webgpu/device.js';
import { runBenchmark, type BenchResult } from './run.js';

declare global {
  interface Window {
    __benchLoaded?: boolean;
    __benchResults?: BenchResult[];
  }
}

window.__benchLoaded = true;

const runBtn = document.getElementById('run-btn') as HTMLButtonElement | null;
const copyBtn = document.getElementById('copy-btn') as HTMLButtonElement | null;
const statusEl = document.getElementById('status') as HTMLElement | null;
const resultsCard = document.getElementById('results-card') as HTMLElement | null;
const resultsBody = document.getElementById('results-body') as HTMLElement | null;
const jsonCard = document.getElementById('json-card') as HTMLElement | null;
const jsonOutput = document.getElementById('json-output') as HTMLElement | null;

let currentResults: BenchResult[] | null = null;

function setStatus(text: string, color?: string): void {
  if (statusEl) {
    statusEl.textContent = text;
    statusEl.style.color = color ?? '';
  }
}

function updateTable(results: BenchResult[]): void {
  if (!resultsBody || !resultsCard) return;
  resultsBody.innerHTML = '';
  for (const r of results) {
    const tr = document.createElement('tr');
    tr.innerHTML = `
      <td><strong>${r.scene}</strong></td>
      <td class="number">${r.particles.toLocaleString()}</td>
      <td class="number">${r.sites.toLocaleString()}</td>
      <td class="number">${r.fieldCells.toLocaleString()}</td>
      <td class="number">${r.steps.toLocaleString()}</td>
      <td class="number"><strong>${r.stepsPerSecond.toFixed(1)}</strong></td>
    `;
    resultsBody.appendChild(tr);
  }
  resultsCard.style.display = 'block';
}

function updateJson(results: BenchResult[]): void {
  if (!jsonCard || !jsonOutput) return;
  const json = JSON.stringify(results, null, 2);
  jsonOutput.textContent = json;
  jsonCard.style.display = 'block';
}

async function run(): Promise<void> {
  if (!runBtn || !copyBtn) return;
  if (!('gpu' in navigator)) {
    setStatus('WebGPU is not supported in this browser.', '#f87171');
    return;
  }

  runBtn.disabled = true;
  copyBtn.disabled = true;
  setStatus('Requesting WebGPU device...');

  let device: GPUDevice | null = null;
  try {
    const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
    device = await requestSimDevice(navigator.gpu);
    if (adapter && (adapter as any).info && !(device as any).adapterInfo) {
      (device as any).adapterInfo = (adapter as any).info;
    }

    const results: BenchResult[] = [];

    setStatus('Running F7 benchmark (4000 steps)...');
    const f7 = await runBenchmark(device, 'F7');
    results.push(f7);
    updateTable(results);

    setStatus('Running F5 benchmark (4000 steps)...');
    const f5 = await runBenchmark(device, 'F5');
    results.push(f5);
    updateTable(results);
    updateJson(results);

    currentResults = results;
    window.__benchResults = results;
    copyBtn.disabled = false;
    setStatus(
      `Completed! F7: ${f7.stepsPerSecond.toFixed(1)} steps/s, F5: ${f5.stepsPerSecond.toFixed(1)} steps/s`,
      '#4ade80',
    );
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('Benchmark failed:', err);
    setStatus(`Benchmark failed: ${msg}`, '#f87171');
  } finally {
    if (device) {
      device.destroy();
    }
    runBtn.disabled = false;
  }
}

async function copyJson(): Promise<void> {
  if (!currentResults) return;
  try {
    await navigator.clipboard.writeText(JSON.stringify(currentResults, null, 2));
    const prevText = copyBtn?.textContent;
    if (copyBtn) copyBtn.textContent = 'Copied!';
    setTimeout(() => {
      if (copyBtn && prevText) copyBtn.textContent = prevText;
    }, 2000);
  } catch (err) {
    console.error('Failed to copy to clipboard:', err);
  }
}

if (runBtn) {
  runBtn.addEventListener('click', () => {
    run().catch(console.error);
  });
}

if (copyBtn) {
  copyBtn.addEventListener('click', () => {
    copyJson().catch(console.error);
  });
}
