// The module surface (kn-dev spec p4/08 C12, C20): kn-protocol's `ui/module-surface.json`, symlinked
// into `@kn/mfe-vite`, is the contract of what a module bundle may import from the shell. Each
// package of this workspace must export every name it lists, and `@kn/shell-api`'s root exactly
// those names, so a first-party member never leaks onto the surface.
import { describe, expect, it } from 'vitest';
import surface from '../../mfe-vite/src/module-surface.json' with { type: 'json' };

const LOADERS: Readonly<Record<string, () => Promise<Readonly<Record<string, unknown>>>>> = {
  react: () => import('react'),
  'react/jsx-runtime': () => import('react/jsx-runtime'),
  '@tanstack/react-query': () => import('@tanstack/react-query'),
  '@kn/ui': () => import('@kn/ui'),
  '@kn/blocks': () => import('@kn/blocks'),
  '@kn/sdk': () => import('@kn/sdk'),
  '@kn/sdk/react': () => import('@kn/sdk/react'),
  '@kn/shell-api': () => import('@kn/shell-api'),
};

const specifiers = Object.entries(surface.specifiers);

describe('the module surface', () => {
  it('names only specifiers this test can load', () => {
    expect(Object.keys(surface.specifiers).filter((specifier) => LOADERS[specifier] === undefined)).toEqual([]);
  });

  it.each(specifiers)('every surface name is exported by its package: %s', async (specifier, { exports }) => {
    const load = LOADERS[specifier];
    if (load === undefined) {
      throw new Error(`no loader for ${specifier}`);
    }
    const module = await load();
    expect(exports.filter((name) => !(name in module) || module[name] === undefined)).toEqual([]);
  });

  it("@kn/shell-api's root exports exactly the surface's names", async () => {
    const root = await import('@kn/shell-api');
    const names = Object.keys(root).sort();
    expect(names).toEqual([...(surface.specifiers['@kn/shell-api']?.exports ?? [])].sort());
    expect(names).not.toContain('useMessages');
    expect(names).not.toContain('useIssuer');
    expect(names).not.toContain('ShellApiProvider');
  });

  it('holds no first-party specifier', () => {
    for (const specifier of [
      '@kn/shell-api/setup',
      '@kn/blocks/view-runtime',
      '@kn/formula',
      'react-dom',
      'react-router',
    ]) {
      expect(Object.keys(surface.specifiers)).not.toContain(specifier);
    }
  });
});
