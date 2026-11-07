/**
 * A list's state and its URL (spec p2/28 → URL state): `?view=<id>&filter=<json>&sort=a,-b&page=<n>
 * &pageSize=<n>&group=<field>&mode=<mode>&cols=a,b`. Pure: parsing, writing and the precedence
 * of the URL over a view over the block's own defaults.
 */

export const LIST_MODES = ['table', 'kanban', 'calendar', 'gallery'] as const;
export type ListMode = (typeof LIST_MODES)[number];

export function isListMode(value: unknown): value is ListMode {
  return typeof value === 'string' && (LIST_MODES as readonly string[]).includes(value);
}

/** One filter condition, as a view's `filters` and the URL's `filter` hold it. */
export interface Condition {
  readonly field: string;
  readonly op: string;
  readonly value: string | number | boolean | readonly string[];
}

export interface SortLevel {
  readonly field: string;
  readonly direction: 'asc' | 'desc';
}

/** `list-view-modes.v1`: only the section of the view's `mode` is read. */
export interface ModeConfig {
  readonly kanban?: { readonly laneField?: string; readonly cardFields?: readonly string[] } | undefined;
  readonly calendar?: { readonly dateField?: string } | undefined;
  readonly gallery?:
    | { readonly imageField?: string; readonly titleField?: string; readonly cardFields?: readonly string[] }
    | undefined;
}

/** The query parameters a list owns; any of them makes the URL "not clean". */
export const LIST_PARAMS = ['view', 'filter', 'sort', 'page', 'pageSize', 'group', 'mode', 'cols'] as const;
export type ListParam = (typeof LIST_PARAMS)[number];

/**
 * What the URL says. A member is absent when its parameter is; `view: null` and `group: null`
 * are an explicit "none" (`view=`, `group=`). `filter: 'invalid'` is a `filter` the list cannot
 * read, which reads nothing (spec p2/28 → Views that cannot apply).
 */
export interface UrlState {
  readonly view?: string | null;
  readonly filter?: readonly Condition[] | 'invalid';
  readonly sort?: readonly SortLevel[];
  readonly page?: number;
  readonly pageSize?: number;
  readonly group?: string | null;
  readonly mode?: ListMode;
  readonly cols?: readonly string[];
}

const NAME = /^[a-zA-Z][a-zA-Z0-9_]*$/;

function positive(text: string | null): number | undefined {
  if (text === null || !/^[1-9][0-9]{0,8}$/.test(text)) {
    return undefined;
  }
  return Number(text);
}

function isScalar(value: unknown): value is string | number | boolean {
  return typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean';
}

/** A JSON value as a list of conditions, or null when one is not a condition. */
export function conditionsOf(value: unknown): Condition[] | null {
  if (!Array.isArray(value)) {
    return null;
  }
  const found: Condition[] = [];
  for (const item of value) {
    if (typeof item !== 'object' || item === null) {
      return null;
    }
    const { field, op, value: operand } = item as Record<string, unknown>;
    const list = Array.isArray(operand) && operand.every((entry) => typeof entry === 'string');
    if (typeof field !== 'string' || typeof op !== 'string' || !(isScalar(operand) || list)) {
      return null;
    }
    found.push({ field, op, value: operand as Condition['value'] });
  }
  return found;
}

/** `a,-b` as sort levels; a malformed or repeated field is left out. */
export function parseSort(text: string): SortLevel[] {
  const levels: SortLevel[] = [];
  for (const part of text.split(',')) {
    const desc = part.startsWith('-');
    const field = desc ? part.slice(1) : part;
    if (NAME.test(field) && !levels.some((level) => level.field === field)) {
      levels.push({ field, direction: desc ? 'desc' : 'asc' });
    }
  }
  return levels;
}

export function writeSort(levels: readonly SortLevel[]): string {
  return levels.map((level) => (level.direction === 'desc' ? `-${level.field}` : level.field)).join(',');
}

/** The list's parameters of the page's query, read through `read` (the shell's `query`). */
export function parseUrl(read: (name: string) => string | null): UrlState {
  const state: {
    -readonly [K in keyof UrlState]: UrlState[K];
  } = {};
  const view = read('view');
  if (view !== null) {
    state.view = view === '' ? null : view;
  }
  const filter = read('filter');
  if (filter !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(filter);
    } catch {
      parsed = undefined;
    }
    state.filter = conditionsOf(parsed) ?? 'invalid';
  }
  const sort = read('sort');
  if (sort !== null) {
    state.sort = parseSort(sort);
  }
  const page = positive(read('page'));
  if (page !== undefined) {
    state.page = page;
  }
  const pageSize = positive(read('pageSize'));
  if (pageSize !== undefined) {
    state.pageSize = pageSize;
  }
  const group = read('group');
  if (group !== null) {
    state.group = NAME.test(group) ? group : null;
  }
  const mode = read('mode');
  if (isListMode(mode)) {
    state.mode = mode;
  }
  const cols = read('cols');
  if (cols !== null) {
    const names = cols.split(',').filter((name, index, all) => NAME.test(name) && all.indexOf(name) === index);
    if (names.length > 0) {
      state.cols = names;
    }
  }
  return state;
}

/** True when the URL holds none of the list's parameters: the list resolves its default view. */
export function isClean(state: UrlState): boolean {
  return Object.keys(state).length === 0;
}

/** The query string of a state; members left out are not written. */
export function writeUrl(state: UrlState): Record<string, string> {
  const query: Record<string, string> = {};
  if (state.view !== undefined) {
    query.view = state.view ?? '';
  }
  if (state.filter !== undefined && state.filter !== 'invalid') {
    query.filter = JSON.stringify(state.filter);
  }
  if (state.sort !== undefined) {
    query.sort = writeSort(state.sort);
  }
  if (state.page !== undefined && state.page > 1) {
    query.page = String(state.page);
  }
  if (state.pageSize !== undefined) {
    query.pageSize = String(state.pageSize);
  }
  if (state.group !== undefined) {
    query.group = state.group ?? '';
  }
  if (state.mode !== undefined) {
    query.mode = state.mode;
  }
  if (state.cols !== undefined) {
    query.cols = state.cols.join(',');
  }
  return query;
}

/** A saved view's state, as `list-views` attributes hold it. */
export interface ViewState {
  readonly columns: readonly string[];
  readonly filters: readonly Condition[];
  readonly sort: readonly SortLevel[];
  readonly pageSize?: number | null | undefined;
  readonly groupBy?: string | null | undefined;
  readonly mode?: string | undefined;
  readonly modeConfig?: ModeConfig | null | undefined;
}

/** The list as it shows: the URL over the view over the block's defaults. */
export interface Effective {
  readonly columns: readonly string[] | undefined;
  readonly filters: readonly Condition[] | 'invalid';
  readonly sort: readonly SortLevel[];
  readonly page: number;
  /** Undefined: the server's `query.page-size.default`. */
  readonly pageSize: number | undefined;
  readonly group: string | null;
  readonly mode: ListMode;
  readonly modeConfig: ModeConfig;
}

export interface Defaults {
  readonly columns?: readonly string[] | undefined;
  readonly sort?: readonly SortLevel[] | undefined;
}

/**
 * Spec p2/28 → URL state, R5 and R7: each member from the URL, else the view, else the block's
 * defaults; the mode from the URL, else the user's switch for this view (`ui.list.mode-choices`),
 * else the view's, else the table.
 */
export function effectiveState(
  url: UrlState,
  view: ViewState | null,
  defaults: Defaults,
  choice: ListMode | undefined,
): Effective {
  const viewMode = isListMode(view?.mode) ? view.mode : undefined;
  return {
    columns: url.cols ?? (view !== null && view.columns.length > 0 ? view.columns : defaults.columns),
    filters: url.filter ?? view?.filters ?? [],
    sort: url.sort ?? (view !== null && view.sort.length > 0 ? view.sort : (defaults.sort ?? [])),
    page: url.page ?? 1,
    pageSize: url.pageSize ?? view?.pageSize ?? undefined,
    group: url.group !== undefined ? url.group : (view?.groupBy ?? null),
    mode: url.mode ?? choice ?? viewMode ?? 'table',
    modeConfig: view?.modeConfig ?? {},
  };
}

/** A sort after a header click: alone it replaces the sort, `add` (Shift) adds or flips a level. */
export function nextSort(current: readonly SortLevel[], field: string, add: boolean, max = 5): SortLevel[] {
  const found = current.find((level) => level.field === field);
  const flipped = (level: SortLevel): SortLevel => ({
    field: level.field,
    direction: level.direction === 'asc' ? 'desc' : 'asc',
  });
  if (!add) {
    return [found !== undefined && current[0]?.field === field ? flipped(found) : { field, direction: 'asc' }];
  }
  if (found !== undefined) {
    return current.map((level) => (level.field === field ? flipped(level) : level));
  }
  return current.length >= max ? [...current] : [...current, { field, direction: 'asc' }];
}

/** A view `name` from its display name: `^[a-z][a-z0-9-]*$`, at most 100, not one of `taken`. */
export function viewName(displayName: string, taken: readonly string[]): string {
  const slug = displayName
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const base = (/^[a-z]/.test(slug) ? slug : `view-${slug}`).replace(/-+$/, '').slice(0, 90) || 'view';
  let name = base;
  for (let n = 2; taken.includes(name); n += 1) {
    name = `${base}-${n}`;
  }
  return name;
}
