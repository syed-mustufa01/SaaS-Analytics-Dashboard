/** Writes the API description to docs/openapi.json, for tools that read it without a running server. */
import { mkdir, writeFile } from 'node:fs/promises';
import { openApiDocument } from './openapi.js';

const target = new URL('../../../docs/openapi.json', import.meta.url);
await mkdir(new URL('.', target), { recursive: true });
await writeFile(target, `${JSON.stringify(openApiDocument(), null, 2)}\n`);
console.log(`Wrote ${target.pathname}`);
process.exit(0);
