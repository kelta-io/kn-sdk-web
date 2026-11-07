/** The pure half of `kn.menu-tree` (spec p2/22 → Editor): moves in the tree, route params, errors. */
import type { UiMenuItems, UiMenuItemsItem } from '@kn/sdk';

/** An item's place: `[i]` at the top, `[i, j]` in a group. Groups hold one level. */
export type ItemPath = readonly [number] | readonly [number, number];

export type ItemKind = 'link' | 'group' | 'source' | 'action';

export const SOURCES = ['collections', 'setup-categories'] as const;

export const ACTIONS = [
  'shell.sign-out',
  'shell.switch-workspace',
  'shell.theme-mode',
  'shell.density',
  'shell.api-tokens',
] as const;

export function kindOf(item: UiMenuItemsItem): ItemKind {
  if (item.children !== undefined) return 'group';
  if (item.source !== undefined) return 'source';
  if (item.action !== undefined) return 'action';
  return 'link';
}

function freeKey(items: UiMenuItems): string {
  const keys = new Set(items.flatMap((item) => [item.key, ...(item.children ?? []).map((child) => child.key)]));
  let next = keys.size + 1;
  while (keys.has(`item-${next}`)) {
    next += 1;
  }
  return `item-${next}`;
}

/** A new item of a kind: keys stay unique in the menu. */
export function newItem(items: UiMenuItems, kind: ItemKind, key = freeKey(items)): UiMenuItemsItem {
  switch (kind) {
    case 'group':
      return { key, label: key, children: [] };
    case 'source':
      return { key, source: 'collections' };
    case 'action':
      return { key, action: 'shell.sign-out' };
    case 'link':
      return { key, route: '' };
  }
}

export function itemAt(items: UiMenuItems, path: ItemPath): UiMenuItemsItem | undefined {
  const top = items[path[0]];
  return path.length === 1 ? top : top?.children?.[path[1]];
}

/** The list that holds the item, replaced by `change`. */
function withSiblings(
  items: UiMenuItems,
  path: ItemPath,
  change: (siblings: UiMenuItems, index: number) => UiMenuItems,
): UiMenuItems {
  if (path.length === 1) {
    return change(items, path[0]);
  }
  return items.map((item, index) =>
    index === path[0] ? { ...item, children: change(item.children ?? [], path[1]) } : item,
  );
}

export function replaceAt(items: UiMenuItems, path: ItemPath, item: UiMenuItemsItem): UiMenuItems {
  return withSiblings(items, path, (siblings, index) => siblings.map((old, at) => (at === index ? item : old)));
}

export function removeAt(items: UiMenuItems, path: ItemPath): UiMenuItems {
  return withSiblings(items, path, (siblings, index) => siblings.filter((_, at) => at !== index));
}

/** Moves the item one place among its siblings; at either end nothing changes. */
export function move(items: UiMenuItems, path: ItemPath, by: -1 | 1): UiMenuItems {
  return withSiblings(items, path, (siblings, index) => {
    const target = index + by;
    const item = siblings[index];
    const other = siblings[target];
    if (item === undefined || other === undefined) {
      return siblings;
    }
    return siblings.map((old, at) => (at === index ? other : at === target ? item : old));
  });
}

/** True when the item can go into the group just above it. */
export function canIndent(items: UiMenuItems, path: ItemPath): boolean {
  if (path.length !== 1) return false;
  const item = items[path[0]];
  const above = items[path[0] - 1];
  return item !== undefined && above !== undefined && kindOf(above) === 'group' && kindOf(item) !== 'group';
}

/** The item joins the end of the group above it. */
export function indent(items: UiMenuItems, path: ItemPath): UiMenuItems {
  if (!canIndent(items, path)) {
    return items;
  }
  const item = items[path[0]] as UiMenuItemsItem;
  const without = items.filter((_, at) => at !== path[0]);
  return without.map((old, at) => (at === path[0] - 1 ? { ...old, children: [...(old.children ?? []), item] } : old));
}

/** The item leaves its group and stands right after it. */
export function outdent(items: UiMenuItems, path: ItemPath): UiMenuItems {
  if (path.length !== 2) {
    return items;
  }
  const item = itemAt(items, path);
  if (item === undefined) {
    return items;
  }
  const without = removeAt(items, path);
  return [...without.slice(0, path[0] + 1), item, ...without.slice(path[0] + 1)];
}

/** A route path's `:parameters`, in order. */
export function routeParams(path: string): readonly string[] {
  return path
    .split('/')
    .filter((segment) => segment.startsWith(':'))
    .map((segment) => segment.slice(1));
}

interface RouteRow {
  readonly target?: unknown;
}

interface ComponentRow {
  readonly propsSchema?: unknown;
}

/**
 * The route's parameters bound to a prop whose descriptor references `collections` (spec p2/22 →
 * Manifest, rule 1): the catalog says which they are, so no name is hardcoded here.
 */
export function collectionParams(route: RouteRow, components: ReadonlyMap<string, ComponentRow>): ReadonlySet<string> {
  const target = route.target as
    | { readonly ref?: string; readonly params?: Readonly<Record<string, unknown>> }
    | undefined;
  const schema = components.get(target?.ref ?? '')?.propsSchema as
    | { readonly properties?: Readonly<Record<string, { readonly 'x-kn-ref'?: { readonly type?: string } }>> }
    | undefined;
  const bound = new Set<string>();
  for (const [prop, value] of Object.entries(target?.params ?? {})) {
    const name = (value as { readonly $route?: unknown } | null)?.$route;
    if (typeof name === 'string' && schema?.properties?.[prop]?.['x-kn-ref']?.type === 'collections') {
      bound.add(name);
    }
  }
  return bound;
}

const POINTER = /^\/data\/attributes\/items(?:\/(\d+)(?:\/children\/(\d+))?)?/;

/** The place an error belongs to: `3`, `3.1`, or the empty string for the whole tree. */
export function errorPlace(pointer: string | undefined): string | null {
  const match = POINTER.exec(pointer ?? '');
  if (match === null) {
    return null;
  }
  return [match[1], match[2]].filter((part) => part !== undefined).join('.');
}
