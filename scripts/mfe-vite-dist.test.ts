// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { staleDist } from './mfe-vite-dist.ts';

describe("@kn/mfe-vite's committed JavaScript", () => {
  it('equals a fresh generation from src/', () => {
    expect(staleDist()).toEqual([]);
  });

  it('exports what the source exports', async () => {
    // By URL: the committed JavaScript has no declarations of its own (its types are the source's).
    const distUrl = new URL('../packages/mfe-vite/dist/index.js', import.meta.url).href;
    const [source, dist] = await Promise.all([
      import('../packages/mfe-vite/src/index.ts'),
      import(distUrl) as Promise<Readonly<Record<string, unknown>>>,
    ]);
    expect(Object.keys(dist).sort()).toEqual(Object.keys(source).sort());
    expect(dist.SHARED_SPECIFIERS).toEqual(source.SHARED_SPECIFIERS);
  });
});
