import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { SHELL_CSP } from './csp.ts';

const root = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  root,
  base: '/',
  plugins: [react(), tailwindcss()],
  build: {
    outDir: fileURLToPath(new URL('../build/harness', import.meta.url)),
    emptyOutDir: true,
    rolldownOptions: {
      input: { catalog: `${root}index.html`, formula: `${root}formula.html` },
      // The standalone proof must never execute the catalog app while loading a shared
      // lazy dependency. Strict entry signatures give each HTML entry its own facade.
      preserveEntrySignatures: 'strict',
    },
    // No inline modulepreload polyfill or data: assets: everything is a file under 'self'.
    modulePreload: { polyfill: false },
    assetsInlineLimit: 0,
  },
  preview: {
    port: 4400,
    strictPort: true,
    headers: { 'Content-Security-Policy': SHELL_CSP },
  },
});
