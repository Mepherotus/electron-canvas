/**
 * @module feasibility/progress.ts — Heartbeat progress reporter for long simulation loops.
 * @scope Owns `makeProgress`, which prints `[label] step s/total (pct%) | elapsed Xs | <extra>` lines.
 * @anti-scope Must never write to `stdout` faster than the heartbeat interval or change simulation state.
 * @invariants
 * - THE progress module SHALL log at most once every 5 s of wall time and SHALL always log the final step.
 */

export function makeProgress(
  label: string,
  total: number,
  extra?: () => string,
): (step: number) => void {
  const t0 = performance.now();
  let lastLogged = t0;

  return (step: number): void => {
    const now = performance.now();
    const isLast = step >= total;
    if (now - lastLogged >= 5000 || isLast) {
      lastLogged = now;
      const pct = total > 0 ? Math.round((step / total) * 100) : 100;
      const elapsed = Math.round((now - t0) / 1000);
      const extraStr = extra ? ` | ${extra()}` : '';
      console.log(`[${label}] step ${step}/${total} (${pct}%) | elapsed ${elapsed}s${extraStr}`);
    }
  };
}
