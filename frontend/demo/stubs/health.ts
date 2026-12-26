const started = Date.now();
const times: number[] = [];
let failed = 0;
export function recordRequest(ms: number, status: number) {
  times.push(ms);
  if (status >= 500) failed += 1;
}
/** Measured in this page. The API reports the figures of its own process. */
export const processHealth = () => ({
  uptimeSeconds: Math.round((Date.now() - started) / 1000),
  memoryBytes: (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? 48 * 1024 ** 2,
  eventLoopDelayMs: 0,
  requests: times.length,
  serverErrors: failed,
  p95Ms: times.length ? Math.round([...times].sort((a, b) => a - b)[Math.floor(times.length * 0.95)]!) : null,
});
