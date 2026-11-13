// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { staleNode } from './mfe-vite-node.ts';

describe("@kn/mfe-vite's committed JavaScript", () => {
  it('equals a fresh generation from src/', () => {
    expect(staleNode()).toEqual([]);
  });

  it('exports what the source exports', async () => {
    // By URL: the committed JavaScript has no declarations of its own (its types are the source's).
    const nodeUrl = new URL('../packages/mfe-vite/node/index.js', import.meta.url).href;
    const [source, built] = await Promise.all([
      import('../packages/mfe-vite/src/index.ts'),
      import(nodeUrl) as Promise<Readonly<Record<string, unknown>>>,
    ]);
    expect(Object.keys(built).sort()).toEqual(Object.keys(source).sort());
    expect(built.SHARED_SPECIFIERS).toEqual(source.SHARED_SPECIFIERS);
  });
});
