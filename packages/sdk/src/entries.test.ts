import { execFileSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

// Exercise Node's real module loader: React/TanStack and Node built-ins are unavailable to
// the core entry, even though the monorepo installs them for its browser packages.
describe('SDK entry points', () => {
  it('runs the core record client in Node without React, TanStack or Node built-ins', () => {
    const script = `
      import { registerHooks } from 'node:module';
      import { pathToFileURL } from 'node:url';
      import assert from 'node:assert/strict';
      const entry = pathToFileURL(process.cwd() + '/packages/sdk/src/index.ts').href;
      registerHooks({ resolve(specifier, context, next) {
        if (specifier.startsWith('react') || specifier.startsWith('@tanstack/') || specifier.startsWith('node:')) {
          throw new Error('Core SDK imported forbidden dependency: ' + specifier);
        }
        return next(specifier, context);
      }});
      const sdk = await import(entry);
      assert.equal('ApiProvider' in sdk, false);
      assert.equal('useRecords' in sdk, false);
      const { origin, slug } = sdk.parseBaseUrl('https://example.com/acme');
      const client = sdk.createApiClient({ origin, slug, timeoutMs: () => 1000,
        session: sdk.tokenSession('test-pat'), fetch: async (url, init) => {
          assert.equal(String(url), 'https://example.com/acme/api/widgets');
          assert.equal(new Headers(init.headers).get('Authorization'), 'Bearer test-pat');
          return new Response(JSON.stringify({ data: [], links: { next: null } }), {
            headers: { 'Content-Type': 'application/vnd.api+json' }
          });
        }
      });
      assert.deepEqual((await sdk.records(client, 'widgets').list()).data, []);
      process.stdout.write('ok');
    `;
    expect(execFileSync(process.execPath, ['--input-type=module'], { input: script, encoding: 'utf8' })).toBe('ok');
  });
});
