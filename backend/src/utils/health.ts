import { monitorEventLoopDelay } from 'node:perf_hooks';

/** Real measurements of this server process, for the administrators' health panel. */
const loop = monitorEventLoopDelay({ resolution: 20 });
loop.enable();

const WINDOW = 15 * 60_000;
let requests: { at: number; ms: number; failed: boolean }[] = [];

export function recordRequest(ms: number, status: number) {
  const now = Date.now();
  requests.push({ at: now, ms, failed: status >= 500 });
  if (requests.length > 5000) requests = requests.filter((r) => r.at > now - WINDOW).slice(-4000);
}

export function processHealth() {
  const recent = requests.filter((r) => r.at > Date.now() - WINDOW);
  const times = recent.map((r) => r.ms).sort((a, b) => a - b);
  return {
    uptimeSeconds: Math.round(process.uptime()),
    memoryBytes: process.memoryUsage().rss,
    eventLoopDelayMs: Math.round(loop.mean / 1e5) / 10 || 0,
    requests: recent.length,
    serverErrors: recent.filter((r) => r.failed).length,
    p95Ms: times.length ? Math.round(times[Math.min(times.length - 1, Math.floor(times.length * 0.95))]!) : null,
  };
}
