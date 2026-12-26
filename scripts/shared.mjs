import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const root = path.resolve(import.meta.dirname, '..');
export const backend = path.join(root, 'backend');
export const frontend = path.join(root, 'frontend');

/** Runs Node with a script. Starting .cmd files such as npm fails on Windows, so nothing here needs them. */
export const startNode = (args, options = {}) => spawn(process.execPath, args, { stdio: 'inherit', ...options });

export const runNode = (args, options) =>
  new Promise((resolve, reject) => {
    startNode(args, options)
      .on('error', reject)
      .on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`"${args.map((a) => path.basename(a)).join(' ')}" ended with code ${code}`))));
  });

export function npm(args, options) {
  const cli = process.env.npm_execpath;
  if (!cli) throw new Error('Start this through npm, for example with "npm run demo".');
  return runNode([cli, ...args], options);
}

/** The file behind a command of an installed package. */
export const bin = (project, file) => path.join(project, 'node_modules', file);

export async function installMissing() {
  for (const project of [backend, frontend]) {
    if (existsSync(path.join(project, 'node_modules', '.package-lock.json'))) continue;
    console.log(`Installing packages in ${path.basename(project)}/ ...`);
    await npm(['ci', '--no-audit', '--no-fund'], { cwd: project });
  }
}
