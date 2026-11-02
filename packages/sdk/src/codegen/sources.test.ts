import { createHash } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createApiClient } from '../http/client.ts';
import vectors from '../schemas/canonical-vectors.json' with { type: 'json' };
import { canonicalJson } from './canonical.ts';
import { main } from './cli.ts';
import { schemasFromApi, schemasFromDir } from './sources.ts';

const directories: string[] = [];
async function directory() {
  const path = await mkdtemp(join(tmpdir(), 'kn-sdk-types-'));
  directories.push(path);
  return path;
}
afterEach(async () => {
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
  vi.restoreAllMocks();
});

describe('canonical schema hashes', () => {
  it.each(vectors.vectors)('$name', ({ input, compact }) => {
    expect(canonicalJson(input)).toBe(compact);
  });
  it('preserves literal backslash-u text and negative zero', () => {
    expect(canonicalJson('{"text":"\\\\u001f","zero":-0}')).toBe('{"text":"\\\\u001f","zero":-0.0}');
    expect(() => canonicalJson('1e999')).toThrow('non-finite');
    expect(() => canonicalJson('"\\ud800"')).toThrow('Unicode');
  });
});

describe('schema sources', () => {
  it('reads every schema in a directory by its declared name with a canonical hash', async () => {
    const path = await directory();
    const source = '{"x-kn-type":"orders","properties":{"amount":{"minimum":100.0}},"type":"object"}';
    await writeFile(join(path, 'unrelated.schema.json'), source);
    await writeFile(join(path, 'ignore.txt'), 'not JSON');
    const schemas = await schemasFromDir(path);
    expect(schemas).toHaveLength(1);
    expect(schemas[0]?.name).toBe('orders');
    expect(schemas[0]?.schemaHash).toBe(createHash('sha256').update(canonicalJson(source)).digest('hex'));
    expect(await readFile(join(path, 'unrelated.schema.json'), 'utf8')).toBe(source);
    await writeFile(join(path, 'bad.schema.json'), '{}');
    await expect(schemasFromDir(path)).rejects.toThrow('x-kn-type');
  });
  it('follows every API page and requests only schema source attributes', async () => {
    const calls: string[] = [];
    const fetch = vi.fn(async (url: RequestInfo | URL) => {
      calls.push(String(url));
      const name = calls.length === 1 ? 'orders' : 'accounts';
      return new Response(
        JSON.stringify({
          data: [
            {
              type: 'collection-definitions',
              id: name,
              attributes: { name, schema: { type: 'object' }, schemaHash: `hash-${name}` },
            },
          ],
          links: { next: calls.length === 1 ? '/acme/api/collection-definitions?page[number]=2' : null },
        }),
        { headers: { 'Content-Type': 'application/vnd.api+json' } },
      );
    });
    const client = createApiClient({ origin: 'https://app.example', slug: 'acme', timeoutMs: () => 1000, fetch });
    expect((await schemasFromApi(client)).map((input) => input.schemaHash)).toEqual(['hash-orders', 'hash-accounts']);
    expect(new URL(calls[0] ?? '').searchParams.get('fields[collection-definitions]')).toBe('name,schema,schemaHash');
    expect(calls).toHaveLength(2);
  });
});

describe('generator CLI', () => {
  it('writes types and checks freshness without modifying stale output', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const path = await directory();
    await writeFile(join(path, 'orders.schema.json'), '{"x-kn-type":"orders","properties":{"name":{"type":"string"}}}');
    const output = join(path, 'types.ts');
    const args = ['--schemas', path, '--out', output];
    expect(await main(args, {})).toBe(0);
    expect(await readFile(output, 'utf8')).toContain('OrdersRecord');
    expect(await main([...args, '--check'], {})).toBe(0);
    await writeFile(output, 'stale');
    expect(await main([...args, '--check'], {})).toBe(1);
    expect(await readFile(output, 'utf8')).toBe('stale');
    await rm(output);
    expect(await main([...args, '--check'], {})).toBe(1);
    await expect(readFile(output)).rejects.toMatchObject({ code: 'ENOENT' });
  });
  it('refuses missing tokens and usage errors before any request', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const fetch = vi.spyOn(globalThis, 'fetch');
    expect(await main(['--base-url', 'https://app.example/acme', '--out', 'unused.ts'], {})).toBe(2);
    expect(await main(['--schemas', 'dir', '--base-url', 'https://app.example/acme', '--out', 'unused.ts'], {})).toBe(
      2,
    );
    expect(await main(['--token', 'secret', '--out', 'unused.ts'], {})).toBe(2);
    expect(await main(['--schemas', 'dir', '--out', 'unused.ts', '--check', '--check'], {})).toBe(2);
    expect(await main(['--base-url', 'http://remote.example/acme', '--out', 'unused.ts'], { KN_TOKEN: 'secret' })).toBe(
      2,
    );
    expect(fetch).not.toHaveBeenCalled();
  });
  it('redacts a token even if a schema name echoes it in a success summary', async () => {
    const logged = vi.spyOn(console, 'log').mockImplementation(() => {});
    const token = 'test-only-echo-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: [{ attributes: { name: token, schema: {}, schemaHash: 'x' } }] }), {
        headers: { 'Content-Type': 'application/vnd.api+json' },
      }),
    );
    const path = await directory();
    expect(
      await main(['--base-url', 'https://app.example/acme', '--out', join(path, 'types.ts')], { KN_TOKEN: token }),
    ).toBe(0);
    expect(logged.mock.calls.flat().join(' ')).not.toContain(token);
    expect(logged.mock.calls.flat().join(' ')).toContain('[redacted]');
  });

  it('classifies generation errors and never logs a PAT echoed by the server', async () => {
    vi.spyOn(console, 'log').mockImplementation(() => {});
    const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
    const token = 'test-only-cli-token';
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(
      new Response(JSON.stringify({ data: [{ attributes: { name: `${token}!`, schema: {}, schemaHash: 'x' } }] }), {
        headers: { 'Content-Type': 'application/vnd.api+json' },
      }),
    );
    const path = await directory();
    expect(
      await main(
        ['--base-url', 'https://app.example/acme', '--token-env', 'CUSTOM_TOKEN', '--out', join(path, 'types.ts')],
        { CUSTOM_TOKEN: token },
      ),
    ).toBe(1);
    expect(logged.mock.calls.flat().join(' ')).not.toContain(token);
    expect(logged.mock.calls.flat().join(' ')).toContain('[redacted]');
  });
});
