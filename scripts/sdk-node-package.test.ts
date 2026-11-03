import { execFileSync, spawnSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { isAbsolute, join } from 'node:path';
import { expect, it } from 'vitest';

const root = process.cwd();
it('packs and installs a Node SDK/CLI with declarations and no React peers', async () => {
  const temporary = await mkdtemp(join(tmpdir(), 'kn-sdk-installed-'));
  try {
    execFileSync(process.execPath, ['scripts/sdk-node-package.ts'], { cwd: root, stdio: 'pipe' });
    const candidate = join(root, 'build/sdk-node');
    const packed = JSON.parse(
      execFileSync(
        'npm',
        ['pack', candidate, '--json', '--ignore-scripts', '--offline', '--pack-destination', temporary],
        { cwd: temporary, encoding: 'utf8' },
      ),
    ) as { filename: string }[];
    const archive = packed[0]?.filename;
    if (!archive) throw new Error('npm pack did not produce an archive');
    await writeFile(join(temporary, 'package.json'), JSON.stringify({ private: true, type: 'module' }));
    execFileSync(
      'npm',
      [
        'install',
        '--offline',
        '--ignore-scripts',
        '--no-audit',
        '--no-fund',
        '--no-package-lock',
        '--omit=optional',
        join(temporary, archive),
      ],
      { cwd: temporary, stdio: 'pipe' },
    );
    const installed = join(temporary, 'node_modules/@kn/sdk');
    await expect(readFile(join(temporary, 'node_modules/react/package.json'))).rejects.toThrow();
    await expect(readFile(join(temporary, 'node_modules/@tanstack/react-query/package.json'))).rejects.toThrow();
    expect(await readFile(join(installed, 'types/index.d.ts'), 'utf8')).toContain('records');
    const provenance = JSON.parse(await readFile(join(installed, 'PROVENANCE.json'), 'utf8')) as {
      commit: string;
      dirty: boolean;
    };
    expect(provenance.commit).toMatch(/^[a-f0-9]{40}$/);
    expect(typeof provenance.dirty).toBe('boolean');
    const consumer = `
      import assert from 'node:assert/strict';
      import { createServer } from 'node:http';
      import { registerHooks } from 'node:module';
      const server = createServer((req, res) => {
        assert.equal(req.headers.authorization, 'Bearer node-test');
        assert.equal(req.url, '/acme/api/widgets?sort=name');
        res.writeHead(200, { 'Content-Type': 'application/vnd.api+json', ETag: '"v1"' });
        res.end(JSON.stringify({ data: [{ type: 'widgets', id: 'w1', attributes: { name: 'One' }, relationships: {} }],
          links: { self: null, first: null, last: null, prev: null, next: null },
          meta: { page: { number: 1, size: 20, total: 1, totalPages: 1 } } }));
      });
      await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
      try {
        const guard = registerHooks({ resolve(specifier, context, next) {
          if (specifier.startsWith('react') || specifier.startsWith('@tanstack/') || specifier.startsWith('node:')) {
            throw new Error('Unexpected core SDK dependency: ' + specifier);
          }
          return next(specifier, context);
        }});
        const sdk = await import('@kn/sdk');
        const base = sdk.parseBaseUrl('http://127.0.0.1:' + server.address().port + '/acme');
        const client = sdk.createApiClient({ ...base, timeoutMs: () => 1000, session: sdk.tokenSession('node-test') });
        const result = await sdk.records(client, 'widgets').list({ sort: ['name'] });
        assert.equal(result.data[0].attributes.name, 'One');
        assert.equal(result.etag, '"v1"');
        guard.deregister();
        const codegen = await import('@kn/sdk/codegen');
        assert.equal(typeof codegen.generateTypes, 'function');
      } finally { await new Promise(resolve => server.close(resolve)); }
    `;
    await writeFile(join(temporary, 'consumer.mjs'), consumer);
    expect(() => execFileSync(process.execPath, ['consumer.mjs'], { cwd: temporary, stdio: 'pipe' })).not.toThrow();
    const cli = join(installed, 'dist/cli.js');
    expect((await readFile(cli, 'utf8')).startsWith('#!/usr/bin/env node')).toBe(true);
    const output = join(temporary, 'generated.ts');
    const schemas = join(temporary, 'schemas');
    await mkdir(schemas);
    await writeFile(
      join(schemas, 'widgets.schema.json'),
      JSON.stringify({
        $schema: 'https://json-schema.org/draft/2020-12/schema',
        'x-kn-type': 'widgets',
        type: 'object',
        required: ['name'],
        properties: {
          name: { type: 'string' },
          target: { $ref: 'https://schemas.kelta.io/kn-protocol/schemas/ui/ui-route-target.v1.schema.json' },
        },
      }),
    );
    const args = ['--schemas', schemas, '--out', output];
    execFileSync(process.execPath, [cli, ...args], { cwd: temporary, stdio: 'pipe' });
    expect(await readFile(output, 'utf8')).toContain('CollectionTypes');
    expect(await readFile(output, 'utf8')).toContain('UiRouteTarget');
    await writeFile(
      join(temporary, 'consumer.ts'),
      `
      import { createApiClient, records } from '@kn/sdk';
      import './generated.js';
      const client = createApiClient({ origin: 'https://example.com', slug: 'acme', timeoutMs: () => 1000 });
      const result = await records(client, 'widgets').get('w1');
      const name: string = result.data.attributes.name;
      void name;
      // @ts-expect-error Read-only generated core catalogs have no create shape.
      await records(client, 'components').create({});
    `,
    );
    // Compile a real NodeNext consumer without DOM/React globals or the workspace's tsconfig.
    execFileSync(
      process.execPath,
      [
        join(root, 'node_modules/typescript/bin/tsc'),
        '--noEmit',
        '--strict',
        '--module',
        'NodeNext',
        '--moduleResolution',
        'NodeNext',
        '--target',
        'ES2023',
        '--lib',
        'ES2023',
        '--types',
        'node',
        '--typeRoots',
        join(root, 'node_modules/@types'),
        'consumer.ts',
      ],
      { cwd: temporary, stdio: 'pipe' },
    );
    expect(spawnSync(process.execPath, [cli, ...args, '--check'], { cwd: temporary }).status).toBe(0);
    await writeFile(output, 'stale');
    expect(spawnSync(process.execPath, [cli, ...args, '--check'], { cwd: temporary }).status).toBe(1);
    expect(await readFile(output, 'utf8')).toBe('stale');
    // A trusted candidate workflow retains exactly the archive installed above, only
    // after every Node/CLI/NodeNext assertion succeeds. Ordinary test runs retain nothing.
    const retained = process.env.KN_SDK_NODE_ARCHIVE_OUTPUT;
    if (retained) {
      expect(isAbsolute(retained)).toBe(true);
      expect(process.env.KN_SDK_NODE_EXPECTED_COMMIT).toMatch(/^[a-f0-9]{40}$/);
      expect(provenance.commit).toBe(process.env.KN_SDK_NODE_EXPECTED_COMMIT);
      expect(provenance.dirty).toBe(false);
      await copyFile(join(temporary, archive), retained);
    }
  } finally {
    await rm(temporary, { recursive: true, force: true });
  }
}, 60_000);
