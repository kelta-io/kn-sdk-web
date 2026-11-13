// @vitest-environment node
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { build } from 'vite';
import { afterAll, describe, expect, it } from 'vitest';
import { type BundleManifest, type ExposeSpec, entryName, knMfe, sharedImports } from './mfe.ts';
import { caretRange, facadeName, installedVersion, packageOf } from './shared.ts';

const FIXTURE = resolve(import.meta.dirname, '../test/fixture');
const out = mkdtempSync(join(tmpdir(), 'kn-mfe-'));

afterAll(() => rmSync(out, { recursive: true, force: true }));

async function buildFixture(exposes: Record<string, ExposeSpec>, outDir: string): Promise<BundleManifest> {
  await build({
    configFile: false,
    logLevel: 'silent',
    plugins: [knMfe({ name: 'fixture', version: '1.2.3', exposes, root: FIXTURE, outDir })],
  });
  return JSON.parse(readFileSync(join(outDir, 'ui-manifest.json'), 'utf8')) as BundleManifest;
}

describe('knMfe', () => {
  it('writes the manifest: shared names and ranges, each expose with its closure, every file hashed', async () => {
    const dir = join(out, 'ok');
    const manifest = await buildFixture(
      {
        'core.page': { kind: 'page', entry: 'src/page.ts', export: 'Page' },
        'core.action': { kind: 'action', entry: 'src/action.ts', export: 'action' },
      },
      dir,
    );
    expect(manifest.name).toBe('fixture');
    expect(manifest.version).toBe('1.2.3');
    expect(manifest.shared).toEqual({
      '@kn/sdk/react': { range: caretRange(installedVersion('@kn/sdk', FIXTURE)), imports: ['useApi'] },
      react: { range: caretRange(installedVersion('react', FIXTURE)), imports: ['useState'] },
    });
    const page = manifest.exposes['core.page'];
    expect(page?.file).toMatch(/^assets\/core-page-[A-Za-z0-9_-]+\.js$/);
    expect(page?.export).toBe('Page');
    // The helper is shared by both entries, so it is its own chunk in each closure.
    expect(page?.imports).toHaveLength(1);
    expect(manifest.exposes['core.action']?.imports).toEqual(page?.imports);
    for (const [file, hash] of Object.entries(manifest.files)) {
      const bytes = readFileSync(join(dir, file));
      expect(hash).toBe(`sha256-${createHash('sha256').update(bytes).digest('base64')}`);
    }
    expect(Object.keys(manifest.files)).toHaveLength(3);
    // react is external: the page imports it, and no chunk carries it.
    expect(readFileSync(join(dir, page?.file ?? ''), 'utf8')).toContain('from "react"');
  });

  it('fails the build on a dynamic import() (B8)', async () => {
    await expect(
      buildFixture({ 'core.page': { kind: 'page', entry: 'src/dynamic.ts', export: 'Page' } }, join(out, 'dynamic')),
    ).rejects.toThrow(/dynamic import/);
  });

  it('replaces process.env.NODE_ENV with the build mode', async () => {
    const dir = join(out, 'mode');
    const manifest = await buildFixture({ 'core.page': { kind: 'page', entry: 'src/mode.ts', export: 'mode' } }, dir);
    const file = manifest.exposes['core.page']?.file ?? '';
    const code = readFileSync(join(dir, file), 'utf8');
    expect(code).not.toContain('process.env');
    expect(code).toContain('"production"');
  });

  it('fails the build when an entry lacks its export', async () => {
    await expect(
      buildFixture({ 'core.page': { kind: 'page', entry: 'src/page.ts', export: 'Missing' } }, join(out, 'missing')),
    ).rejects.toThrow(/does not export Missing/);
  });
});

describe('sharedImports', () => {
  const shared = new Set(['react', '@kn/ui']);

  it('collects named, default and re-exported names of shared specifiers only', () => {
    const { imports, problems } = sharedImports(
      `import React, { useState as s } from 'react'; import './local.js'; export { Button } from '@kn/ui'; import 'zod';`,
      shared,
    );
    expect(problems).toEqual([]);
    expect(Object.fromEntries([...imports].map(([key, names]) => [key, [...names].sort()]))).toEqual({
      react: ['default', 'useState'],
      '@kn/ui': ['Button'],
    });
  });

  it('refuses a namespace import, export * and import()', () => {
    const { problems } = sharedImports(
      `import * as R from 'react'; export * from '@kn/ui'; const x = () => import('./a.js');`,
      shared,
    );
    expect(problems).toHaveLength(3);
  });
});

describe('names', () => {
  it('maps keys and specifiers to file-safe names', () => {
    expect(entryName('core.setup-hub')).toBe('core-setup-hub');
    expect(facadeName('react/jsx-runtime')).toBe('shared-react-jsx-runtime');
    expect(facadeName('@kn/ui')).toBe('shared-kn-ui');
    expect(packageOf('react-dom/client')).toBe('react-dom');
    expect(packageOf('@kn/shell-api')).toBe('@kn/shell-api');
    expect(caretRange('19.2.9')).toBe('^19.2');
  });
});
