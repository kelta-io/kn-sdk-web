/** Ladle: the catalog's docs (spec p1/11, Catalog v0). `pnpm ladle` serves it. */
export default {
  stories: 'packages/*/src/**/*.stories.tsx',
  viteConfig: './.ladle/vite.config.ts',
  outDir: 'build/ladle',
  addons: { a11y: { enabled: true }, theme: { enabled: true, defaultState: 'light' }, rtl: { enabled: false } },
};
