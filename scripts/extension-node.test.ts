// @vitest-environment node
import { describe, expect, it, vi } from 'vitest';
import { staleNode } from './extension-node.ts';
import { staleStub } from './extension-stub.ts';

// Bundling the stub loads the engine: slow on a busy machine.
vi.setConfig({ testTimeout: 120_000 });

describe("@kn/extension's committed files", () => {
  it('node/ equals a fresh generation from src/', () => {
    expect(staleNode()).toEqual([]);
  });

  it('node/ exports what the source exports', async () => {
    // By URL: the committed JavaScript has no declarations of its own (its types are the source's).
    for (const entry of ['index', 'testing']) {
      const nodeUrl = new URL(`../packages/extension/node/${entry}.js`, import.meta.url).href;
      const sourceUrl = new URL(`../packages/extension/src/${entry}.ts`, import.meta.url).href;
      const [source, built] = (await Promise.all([import(sourceUrl), import(nodeUrl)])) as Readonly<
        Record<string, unknown>
      >[];
      expect(Object.keys(built ?? {}).sort(), entry).toEqual(Object.keys(source ?? {}).sort());
    }
  });

  it('stub/stub.js and its sha256 equal a fresh bundle of stub/stub.ts', async () => {
    expect(await staleStub()).toEqual([]);
  });
});
