import { readFileSync } from 'node:fs';
import path from 'node:path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

/** Builds the browser demo: the web app and the API in one HTML file, with an in-page database. */
const here = (...p: string[]) => path.resolve(import.meta.dirname, ...p);
const api = (file: string) => here('../backend/src', file);
const STUBS: Record<string, string> = {
  [api('config/env.ts')]: 'env.ts',
  [api('config/db.ts')]: 'db.ts',
  [api('utils/ids.ts')]: 'ids.ts',
  [api('utils/crypto.ts')]: 'crypto.ts',
  [api('utils/password.ts')]: 'crypto.ts',
  [api('utils/jwt.ts')]: 'crypto.ts',
  [api('utils/logger.ts')]: 'logger.ts',
  [api('utils/health.ts')]: 'health.ts',
  [api('services/billing/stripe.gateway.ts')]: 'stripe.ts',
};
const PACKAGES: Record<string, string> = {
  mongoose: here('demo/database.ts'),
  nodemailer: here('demo/stubs/mail.ts'),
  pdfkit: here('../backend/node_modules/pdfkit/js/pdfkit.standalone.js'),
};

const inPage: Plugin = {
  name: 'tessaly-demo',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (PACKAGES[source]) return PACKAGES[source];
    if (!importer?.includes('/backend/src/') || !source.startsWith('.')) return null;
    const found = await this.resolve(source, importer, { ...options, skipSelf: true });
    const stub = found && STUBS[found.id];
    return stub ? here('demo/stubs', stub) : null;
  },
  transformIndexHtml: (html) => html.replace('<!-- before -->', () => `<script>${readFileSync(here('demo/before.js'), 'utf8')}${readFileSync(here('public/theme.js'), 'utf8')}</script>`),
};

export default defineConfig({
  root: here('demo'),
  publicDir: false,
  plugins: [inPage, react(), tailwindcss(), viteSingleFile()],
  resolve: { alias: { '@': here('src') } },
  define: { 'process.env.NODE_ENV': '"production"' },
  build: { outDir: here('dist-demo'), emptyOutDir: true, assetsInlineLimit: 100_000_000, chunkSizeWarningLimit: 20_000 },
});
