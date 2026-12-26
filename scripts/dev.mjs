/* Starts the API and the web app together, both reloading on changes. */
import { backend, bin, frontend, startNode } from './shared.mjs';

const running = [
  startNode([bin(backend, 'tsx/dist/cli.mjs'), 'watch', 'src/server.ts'], { cwd: backend }),
  startNode([bin(frontend, 'vite/bin/vite.js')], { cwd: frontend }),
];
let stopping = false;
const stop = (code) => {
  if (stopping) return;
  stopping = true;
  running.forEach((p) => p.kill());
  process.exitCode = code;
};
running.forEach((p) => p.on('exit', (code) => stop(code ?? 0)));
process.on('SIGINT', () => stop(0));
process.on('SIGTERM', () => stop(0));
