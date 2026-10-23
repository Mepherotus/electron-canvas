/**
 * Heartbeat progress reporter for simulation loops.
 * Prints `[label] step s/total (pct%) | elapsed Xs | <extra>` when at least 5 s
 * of wall time have passed since the last line, and always at the last step.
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
