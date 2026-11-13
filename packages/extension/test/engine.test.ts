// @vitest-environment node
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ENGINE, engineBytes, loadEngine } from '../src/engine.ts';

const engineFile = (name: string): URL => new URL(`../engine/${name}`, import.meta.url);

describe('the pinned engine', { timeout: 120_000 }, () => {
  it('is the file its digest file, its SOURCE note and the code name', () => {
    const digest = createHash('sha256')
      .update(readFileSync(engineFile('kn-js-engine.wasm')))
      .digest('hex');
    expect(digest).toBe(ENGINE.sha256);
    expect(readFileSync(engineFile('kn-js-engine.wasm.sha256'), 'utf8').trim()).toBe(ENGINE.sha256);
    const note = readFileSync(engineFile('SOURCE.md'), 'utf8');
    expect(note).toContain(`\`${ENGINE.sha256}\``);
    expect(note).toContain(`\`${ENGINE.tag}\``);
    expect(note).toContain(`\`${ENGINE.source}\``);
    expect(note).toContain(`\`${ENGINE.world}\``);
  });

  it('refuses a file with another digest', () => {
    expect(() => engineBytes(engineFile('SOURCE.md'))).toThrow(/not the pinned ea8a2578/);
    expect(engineBytes().length).toBeGreaterThan(1 << 20);
  });

  it('gives a fresh instance per call, with the exports of kn:extension/javascript', async () => {
    const engine = await loadEngine();
    expect(await loadEngine()).toBe(engine);
    const host = { log: () => {}, get: () => undefined, find: () => [] };
    const [first, second] = [await engine.instantiate(host), await engine.instantiate(host)];
    expect(first).not.toBe(second);
    const source = 'globalThis.calls = (globalThis.calls ?? 0) + 1; export const validate = () => [];';
    const { bytecode, exports } = first.compile(source);
    expect(exports).toEqual(['validate']);
    // The same source gives the same bytecode.
    expect(second.compile(source).bytecode).toEqual(bytecode);
  });
});
