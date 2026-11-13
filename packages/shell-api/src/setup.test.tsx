import type { AdmittedView } from '@kn/blocks/view-runtime';
import { render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import * as root from './index.ts';
import * as setup from './setup.tsx';

const VIEW = {} as unknown as AdmittedView;

const FIRST_PARTY = [
  'Brand',
  'ChromeSlots',
  'CommandPalette',
  'Main',
  'MenuItems',
  'SetupHost',
  'SetupOutlet',
  'ShellApiProvider',
  'SkipLinks',
  'UserMenu',
  'ViewBlocks',
  'useIssuer',
  'useLocalStorage',
  'useMessages',
  'useRegionItems',
];

describe('@kn/shell-api/setup', () => {
  it('holds the first-party members, and none of the root', () => {
    expect(Object.keys(setup).sort()).toEqual(FIRST_PARTY);
    for (const name of Object.keys(root)) {
      expect(setup).not.toHaveProperty(name);
    }
  });
});

describe('every hook throws outside a ShellApiProvider', () => {
  it.each([
    ['useWorkspace', () => root.useWorkspace()],
    ['usePermissions', () => root.usePermissions()],
    ['useRouteTable', () => root.useRouteTable()],
    ['useNavigation', () => root.useNavigation()],
    ['useCollections', () => root.useCollections('app')],
    ['useIssuer', () => setup.useIssuer()],
    ['useMessages', () => setup.useMessages({})],
    ['useLocalStorage', () => setup.useLocalStorage()],
    ['useRegionItems', () => setup.useRegionItems('app', 'app')],
  ])('%s', (name, hook) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => renderHook(hook)).toThrow(`${name}: no ShellApiProvider above this component`);
  });

  it.each([
    ['Brand', () => <setup.Brand />],
    ['Main', () => <setup.Main />],
    ['SkipLinks', () => <setup.SkipLinks navigation />],
    ['UserMenu', () => <setup.UserMenu area="app" />],
    ['MenuItems', () => <setup.MenuItems items={[]} area="app" layout="bar" />],
    ['CommandPalette', () => <setup.CommandPalette items={[]} />],
    ['ChromeSlots', () => <setup.ChromeSlots slot="shell.header" area="app" />],
    ['SetupHost', () => <setup.SetupHost />],
    ['SetupOutlet', () => <setup.SetupOutlet />],
    ['ViewBlocks', () => <setup.ViewBlocks view={VIEW}>{() => null}</setup.ViewBlocks>],
  ])('the chrome part %s', (name, element) => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(() => render(element())).toThrow(`${name}: no ShellApiProvider above this component`);
  });
});

describe('root helpers', () => {
  it('mayOpen is any-of, and an empty list is open', () => {
    expect(root.mayOpen({ permissions: [] }, {})).toBe(true);
    expect(root.mayOpen({ permissions: ['A', 'B'] }, { B: true })).toBe(true);
    expect(root.mayOpen({ permissions: ['A'] }, { A: false })).toBe(false);
  });

  it('byOrderThenName sorts by order, then name', () => {
    const rows = [
      { sortOrder: 2, name: 'a' },
      { sortOrder: 1, name: 'c' },
      { sortOrder: 1, name: 'b' },
    ];
    expect(rows.sort(root.byOrderThenName).map((row) => row.name)).toEqual(['b', 'c', 'a']);
  });
});

describe('a provided value reaches the hooks', () => {
  it('useWorkspace reads the provider', () => {
    const value = { workspace: { slug: 'acme', name: 'Acme' } } as unknown as setup.ShellApi;
    const { result } = renderHook(() => root.useWorkspace(), {
      wrapper: ({ children }) => <setup.ShellApiProvider value={value}>{children}</setup.ShellApiProvider>,
    });
    expect(result.current).toEqual({ slug: 'acme', name: 'Acme' });
  });
});
