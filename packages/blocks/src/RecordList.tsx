import {
  type CollectionQuery,
  type CollectionSchema,
  type CollectionSchemaField,
  type FilterOperator,
  isFilterOperator,
  type JsonApiResource,
} from '@kn/sdk';
import { useCollectionDefinition, useDeleteRecord, useRecords } from '@kn/sdk/react';
import {
  Button,
  EmptyState,
  ErrorMessage,
  Icon,
  Input,
  Label,
  NativeSelect,
  Page,
  PageHeader,
  Skeleton,
  Switch,
  Toolbar,
  toast,
  useT,
  VisuallyHidden,
} from '@kn/ui';
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { BlockError } from './BlockError.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { RouteLink, type RouteNames, useBlocks, useHeldCollection } from './context.tsx';
import { FavoriteToggle } from './FavoriteToggle.tsx';
import { collectionLabel, displayValue, isQueryable, isSortable, listColumns, objectPermission } from './fields.ts';
import { useReferenceLabels, useRenderers } from './hooks.ts';
import { rowLinkParams } from './list/links.ts';
import { Pagination } from './list/Pagination.tsx';
import { RecordListViews } from './list/RecordListViews.tsx';
import { RecordTable } from './list/RecordTable.tsx';
import { useRecordPage } from './record-page.tsx';
import { SearchBox } from './SearchBox.tsx';
import { isUserToken, type UserToken, withUser } from './userToken.ts';

export interface FilterOption {
  readonly value: string;
  readonly label: string;
  /** The filter's value; an option without one adds no filter ("All"). */
  readonly filterValue?: string | undefined;
}

/** One list filter (route `params.filters`; spec p1/11 → Record list). Labels are route data. */
export interface FilterSpec {
  readonly field: string;
  readonly control: 'text' | 'select' | 'toggle';
  /** A spec p1/08 operator the field's type accepts. */
  readonly op: string;
  readonly label: string;
  /** A select's options; the first is the default. */
  readonly options?: readonly FilterOption[] | undefined;
  /** A toggle's value when off (`systemCollection` off means `eq false`); on adds no filter. */
  readonly whenOff?: string | undefined;
}

/** The token `{"$route": "<param>"}`: a fixed filter's value read from the current route's parameters. */
export interface RouteToken {
  readonly $route: string;
}

/** Exactly `{"$route": "<name>"}`: one own member, a non-empty string. */
function isRouteToken(value: unknown): value is RouteToken {
  return (
    value !== null &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === 1 &&
    Object.hasOwn(value, '$route') &&
    typeof (value as { readonly $route: unknown }).$route === 'string' &&
    (value as { readonly $route: string }).$route !== ''
  );
}

/** A filter always sent and never shown (route `params.fixedFilters`). */
export interface FixedFilter {
  readonly field: string;
  /** A spec p1/08 operator the field's type accepts. */
  readonly op: string;
  /**
   * A list for `in`, `containsAny`, `containsAll` and a string-array operand; else a scalar, or
   * `{"$user": "id"}`, the signed-in user's id (kn-dev spec p3/12 C11), or `{"$route": "<param>"}`,
   * the current route's parameter (kn-dev spec p4/09 C13). A view resolves the route token before
   * the list sees it, and one without its parameter arrives as no value at all.
   */
  readonly value: string | number | boolean | readonly string[] | UserToken | RouteToken | undefined;
}

export interface RecordListProps {
  readonly collection: string;
  readonly routes: RouteNames;
  /** The `h1`; default the collection's name. For two lists of one collection. */
  readonly title?: string | undefined;
  /** Field names; default the display field, then up to seven others without the audit fields. */
  readonly columns?: readonly string[] | undefined;
  readonly filters?: readonly FilterSpec[] | undefined;
  readonly rowActions?: ReadonlyArray<'edit' | 'delete'> | undefined;
  /**
   * More link parameters from each row: parameter name to field name, for a route keyed by a field.
   * A field may be a to-one relationship (its related id), and `collection` and `id` may be filled
   * too, for rows that point at another record.
   */
  readonly rowParams?: Readonly<Record<string, string>> | undefined;
  /** A `sort` value of one field (`occurredAt`, `-occurredAt`), used until the user sorts. */
  readonly defaultSort?: string | undefined;
  /** The shell reads it: a route asking for its slot assignments (spec p2/34 R19). */
  readonly slots?: boolean | undefined;
  /** Sent with every request; a user's filter or search cannot replace one. */
  readonly fixedFilters?: readonly FixedFilter[] | undefined;
  /**
   * Saved views and list modes (spec p2/28): the view selector, the filter builder (in place of
   * `filters`), multi-sort, the column chooser, grouping and the board, calendar and gallery
   * modes, with the list's state in the URL. Default false: the toolbar of a setup list.
   */
  readonly views?: boolean | undefined;
  /** With `views`: the `name` of the view a page pins, used when the URL names none. */
  readonly view?: string | undefined;
}

/**
 * A collection's records (spec p1/11 → Record list): server-side search, filters, sort and
 * pagination, row actions, the confirmation flow on delete. Its own `h1` is `title`, else the
 * collection's name. A fixed filter that cannot be sent shows `list-misconfigured` and requests
 * nothing: the list never widens past what the route asks for. A `{"$user": "id"}` fixed value is
 * the signed-in user's id; with nobody signed in the list shows empty and reads nothing. Wherever it
 * renders (a route, a view or a slot) it holds its collection's realtime subscription, so it
 * follows the collection live (kn-dev spec p3/12 C11). Test ids: `record-list`, `data-table`, `row-<i>`, `header-<field>`, `filter-<field>`,
 * `search-input`, `pagination`, `empty-state`, `new-button`, `edit-button-<i>`,
 * `delete-button-<i>`, `confirm-dialog-confirm`, `list-misconfigured`.
 */
export function RecordList(props: RecordListProps): ReactNode {
  const t = useT();
  const { userId, navigation } = useBlocks();
  const schema = useCollectionDefinition(props.collection);
  const renderers = useRenderers();
  useHeldCollection(props.collection);
  const routed = routeFilters(props.fixedFilters ?? NO_FIXED_FILTERS, navigation.current?.()?.params);
  const fixedFilters = userFilters(routed, userId);
  if (fixedFilters === null) {
    // A filter on the signed-in user, and nobody is signed in: nothing to read.
    return (
      <Page testId="record-list">
        <PageHeader title={props.title ?? (schema.data === undefined ? '' : collectionLabel(schema.data))} />
        <EmptyState title={t('blocks.list.empty')} />
      </Page>
    );
  }
  if (schema.isError) {
    return (
      <Page testId="record-list">
        <BlockError error={schema.error} onRetry={() => void schema.refetch()} what="collection" />
      </Page>
    );
  }
  if (schema.data === undefined || !renderers.ready) {
    return (
      <Page testId="record-list" aria-busy="true">
        <VisuallyHidden>{t('blocks.list.loading')}</VisuallyHidden>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full" />
      </Page>
    );
  }
  const fixed = fixedCriteria(fixedFilters, schema.data);
  if (fixed === null) {
    return (
      <Page testId="record-list">
        <ErrorMessage testId="list-misconfigured" title={t('blocks.list.misconfigured')} />
      </Page>
    );
  }
  if (props.views === true) {
    return <RecordListViews key={props.collection} {...props} schema={schema.data} fixed={fixed} />;
  }
  return <RecordListBody key={props.collection} {...props} schema={schema.data} fixed={fixed} />;
}

type FilterState = Readonly<Record<string, string | boolean>>;

function initialFilters(filters: readonly FilterSpec[]): FilterState {
  const state: Record<string, string | boolean> = {};
  for (const filter of filters) {
    state[filter.field] =
      filter.control === 'toggle' ? false : filter.control === 'select' ? (filter.options?.[0]?.value ?? '') : '';
  }
  return state;
}

const warnedOperators = new Set<string>();

/** The filter's operator; an unknown one leaves the filter out, with a console warning. */
function operatorOf(filter: FilterSpec): FilterOperator | null {
  if (isFilterOperator(filter.op)) {
    return filter.op;
  }
  if (!warnedOperators.has(filter.op)) {
    warnedOperators.add(filter.op);
    console.warn(`@kn/blocks: unknown filter operator '${filter.op}'; the filter is left out`);
  }
  return null;
}

/** The query pairs of the filters' current values. */
function filterCriteria(
  filters: readonly FilterSpec[],
  state: FilterState,
  text: Readonly<Record<string, string>>,
  schema: CollectionSchema,
): NonNullable<CollectionQuery['filter']> {
  const found: NonNullable<CollectionQuery['filter']> = {};
  for (const filter of filters) {
    const op = operatorOf(filter);
    if (
      !isQueryable(
        schema.fields.find((field) => field.name === filter.field),
        op ?? undefined,
      )
    )
      continue;
    if (op === null) continue;
    let value: string | number | boolean | undefined;
    switch (filter.control) {
      case 'text': {
        value = text[filter.field] || undefined;
        break;
      }
      case 'select': {
        const chosen = filter.options?.find((option) => option.value === state[filter.field]);
        value = chosen?.filterValue;
        break;
      }
      case 'toggle':
        value = state[filter.field] === true ? undefined : filter.whenOff;
        break;
      default:
        break;
    }
    if (value !== undefined) {
      const stringArray =
        schema.fields.find((field) => field.name === filter.field)?.operators?.find((operator) => operator.name === op)
          ?.operand === 'string-array';
      if (stringArray) {
        const parsed = stringArrayOperand(String(value));
        if (parsed !== null) found[filter.field] = { ...found[filter.field], [op]: parsed };
        continue;
      }
      const previous = found[filter.field];
      found[filter.field] = {
        ...previous,
        [op]:
          op === 'in'
            ? [
                ...(previous?.in ?? []),
                ...String(value)
                  .split(',')
                  .map((item) => item.trim())
                  .filter(Boolean),
              ]
            : value,
      };
    }
  }
  return found;
}

type Criteria = NonNullable<CollectionQuery['filter']>;

/**
 * The fixed filters with each route token replaced by the current route's parameter. One whose
 * parameter the route does not have keeps no value, so the list shows `list-misconfigured`.
 */
function routeFilters(
  filters: readonly FixedFilter[],
  params: Readonly<Record<string, unknown>> | undefined,
): readonly FixedFilter[] {
  if (!filters.some((filter) => isRouteToken(filter.value))) {
    return filters;
  }
  return filters.map((filter) => {
    if (!isRouteToken(filter.value)) {
      return filter;
    }
    const param =
      params !== undefined && Object.hasOwn(params, filter.value.$route) ? params[filter.value.$route] : undefined;
    return { ...filter, value: typeof param === 'string' && param !== '' ? param : undefined };
  });
}

/** The fixed filters with each user token replaced by `userId`; null when one needs a user and there is none. */
function userFilters(filters: readonly FixedFilter[], userId: string | null): readonly FixedFilter[] | null {
  if (!filters.some((filter) => isUserToken(filter.value))) {
    return filters;
  }
  const filled: FixedFilter[] = [];
  for (const filter of filters) {
    const value = withUser(filter.value, userId);
    if (value === undefined) {
      return null;
    }
    filled.push({ ...filter, value });
  }
  return filled;
}

/** The operand a fixed filter sends, or null when the operator cannot take its value. */
function fixedOperand(
  filter: FixedFilter,
  field: CollectionSchemaField | undefined,
): Exclude<FixedFilter['value'], UserToken | RouteToken | undefined> | null {
  if (filter.value === undefined || isUserToken(filter.value) || isRouteToken(filter.value)) {
    return null;
  }
  const operand = field?.operators?.find((operator) => operator.name === filter.op)?.operand;
  const list = ['in', 'containsAny', 'containsAll'].includes(filter.op) || operand === 'string-array';
  if (typeof filter.value === 'string' || typeof filter.value === 'number' || typeof filter.value === 'boolean') {
    return list ? null : filter.value;
  }
  const usable =
    list && filter.value.length > 0 && (filter.op !== 'in' || filter.value.every((item) => !item.includes(',')));
  return usable ? filter.value : null;
}

/** The query pairs of the fixed filters; null when one cannot be sent as the route wrote it. */
function fixedCriteria(filters: readonly FixedFilter[], schema: CollectionSchema): Criteria | null {
  const found: Criteria = {};
  for (const filter of filters) {
    const field = schema.fields.find((candidate) => candidate.name === filter.field);
    const operand = isFilterOperator(filter.op) && isQueryable(field, filter.op) ? fixedOperand(filter, field) : null;
    if (operand === null) {
      console.warn(`@kn/blocks: fixed filter on '${filter.field}' cannot be sent; the list stays empty`);
      return null;
    }
    found[filter.field] = { ...found[filter.field], [filter.op]: operand };
  }
  return found;
}

interface Sort {
  readonly field: string;
  readonly desc: boolean;
}

/** A `sort` value as the list's sort state. */
function parseSort(value: string | undefined): Sort | null {
  if (value === undefined) {
    return null;
  }
  return value.startsWith('-') ? { field: value.slice(1), desc: true } : { field: value, desc: false };
}

const NO_FILTERS: readonly FilterSpec[] = [];
const NO_FIXED_FILTERS: readonly FixedFilter[] = [];
const NO_ACTIONS: ReadonlyArray<'edit' | 'delete'> = [];

interface Deleting {
  readonly record: JsonApiResource;
}

function RecordListBody({
  collection,
  routes,
  title,
  columns,
  filters = NO_FILTERS,
  rowActions = NO_ACTIONS,
  rowParams,
  defaultSort,
  schema,
  fixed,
}: RecordListProps & { readonly schema: CollectionSchema; readonly fixed: Criteria }): ReactNode {
  const t = useT();
  const { navigation, permissions } = useBlocks();
  const { rendererOf } = useRenderers();
  const allowed = objectPermission(permissions, collection);
  const writable = !schema.readOnly;
  const newRoute = routes.new;
  const editRoute = routes.edit;
  const canCreate = writable && allowed.canCreate && newRoute !== undefined;
  const canEdit = writable && allowed.canEdit && rowActions.includes('edit') && editRoute !== undefined;
  const canDelete = writable && allowed.canDelete && rowActions.includes('delete');
  const shown = useMemo(() => listColumns(schema, permissions, columns), [schema, permissions, columns]);
  const label = collectionLabel(schema);
  const linkParams = (record: JsonApiResource): Readonly<Record<string, string>> =>
    rowLinkParams(collection, record, rowParams);

  // Search: the display field by `icontains` when it is text, `id` by `eq` without one, else none.
  const displayField = schema.fields.find((field) => field.name === schema.displayField);
  const search: { readonly field: string; readonly op: 'icontains' | 'eq' } | null = useMemo(
    () =>
      schema.displayField === null
        ? { field: 'id', op: 'eq' }
        : isQueryable(displayField, 'icontains') &&
            displayField !== undefined &&
            ['text', 'textarea'].includes(rendererOf(displayField))
          ? { field: displayField.name, op: 'icontains' }
          : null,
    [schema.displayField, displayField, rendererOf],
  );

  const { toolbar } = useRecordPage();
  const [searchText, setSearchText] = useState('');
  const activeFilters = filters.filter((filter) =>
    isQueryable(
      schema.fields.find((field) => field.name === filter.field),
      filter.op,
    ),
  );
  const [filterState, setFilterState] = useState<FilterState>(() => initialFilters(filters));
  const [filterText, setFilterText] = useState<Readonly<Record<string, string>>>({});
  const [sort, setSort] = useState<Sort | null>(() => parseSort(defaultSort));
  const [page, setPage] = useState(1);
  const [deleting, setDeleting] = useState<Deleting | null>(null);

  const query = useMemo<CollectionQuery>(() => {
    const filter: NonNullable<CollectionQuery['filter']> = {};
    if (search !== null && searchText !== '') {
      filter[search.field] = { [search.op]: searchText };
    }
    for (const [field, operations] of Object.entries(filterCriteria(filters, filterState, filterText, schema))) {
      filter[field] = { ...filter[field], ...operations };
    }
    // Last: a fixed filter wins over the user's on the same field and operator.
    for (const [field, operations] of Object.entries(fixed)) {
      filter[field] = { ...filter[field], ...operations };
    }
    return {
      filter,
      ...(sort === null || !isSortable(schema.fields.find((field) => field.name === sort.field))
        ? {}
        : { sort: [sort.desc ? `-${sort.field}` : sort.field] }),
      page: { number: page },
    };
  }, [search, searchText, filters, filterState, filterText, fixed, sort, page, schema]);

  const list = useRecords(collection, query, { keepPrevious: true });
  const records = list.data?.data ?? [];
  const meta = list.data?.meta.page;
  const references = useReferenceLabels(shown, records);
  const remove = useDeleteRecord(collection);

  // A page past the end (after a delete) moves back to the last page.
  useEffect(() => {
    if (meta !== undefined && meta.totalPages > 0 && page > meta.totalPages) {
      setPage(meta.totalPages);
    }
  }, [meta, page]);

  function changed<T>(set: (value: T) => void): (value: T) => void {
    return (value) => {
      set(value);
      setPage(1);
    };
  }

  function onSort(field: string): void {
    setSort((current) => (current?.field === field ? { field, desc: !current.desc } : { field, desc: false }));
    setPage(1);
  }

  function openRecord(event: MouseEvent<HTMLTableRowElement>, record: JsonApiResource): void {
    if ((event.target as Element).closest('a, button, input, select, textarea') !== null) {
      return;
    }
    navigation.navigate(routes.detail, linkParams(record));
  }

  const filtered =
    searchText !== '' || Object.keys(filterCriteria(filters, filterState, filterText, schema)).length > 0;
  const hasActions = canEdit || canDelete;

  return (
    <Page testId="record-list">
      <PageHeader
        title={title ?? label}
        actions={
          <>
            <FavoriteToggle />
            {canCreate && newRoute !== undefined ? (
              <Button asChild testId="new-button">
                <RouteLink route={newRoute} params={{ collection }}>
                  <Icon name="plus" />
                  {t('blocks.list.new')}
                </RouteLink>
              </Button>
            ) : null}
          </>
        }
      />
      {search === null && activeFilters.length === 0 && toolbar === undefined ? null : (
        <Toolbar label={t('blocks.list.filters')} className="flex flex-wrap items-end gap-3">
          {search === null ? null : (
            <SearchBox
              label={t('blocks.list.search', { collection: label })}
              placeholder={t('blocks.list.searchPlaceholder')}
              onSearch={changed(setSearchText)}
            />
          )}
          {activeFilters.map((filter) => (
            <FilterControl
              key={filter.field}
              filter={filter}
              stringArray={
                schema.fields
                  .find((field) => field.name === filter.field)
                  ?.operators?.find((operator) => operator.name === filter.op)?.operand === 'string-array'
              }
              value={filterState[filter.field] ?? ''}
              onChange={(value) => {
                setFilterState((state) => ({ ...state, [filter.field]: value }));
                setPage(1);
              }}
              onText={(value) => {
                setFilterText((state) => ({ ...state, [filter.field]: value }));
                setPage(1);
              }}
            />
          ))}
          {toolbar === undefined ? null : <div className="ml-auto flex flex-wrap items-center gap-2">{toolbar}</div>}
        </Toolbar>
      )}
      {list.isError ? (
        <BlockError error={list.error} onRetry={() => void list.refetch()} what="collection" />
      ) : list.data === undefined ? (
        <div aria-busy="true" className="flex flex-col gap-2">
          <VisuallyHidden>{t('blocks.list.loading')}</VisuallyHidden>
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
          <Skeleton className="h-9 w-full" />
        </div>
      ) : records.length === 0 ? (
        <EmptyState title={filtered ? t('blocks.list.emptyFiltered') : t('blocks.list.empty')} />
      ) : (
        <div aria-busy={list.isFetching ? 'true' : undefined} className="flex flex-col gap-2">
          <div className="min-w-0">
            <RecordTable
              label={label}
              shown={shown}
              records={records}
              references={references}
              detailRoute={routes.detail}
              linkParams={linkParams}
              sort={sort === null ? [] : [{ field: sort.field, direction: sort.desc ? 'desc' : 'asc' }]}
              onSort={(field) => onSort(field)}
              onOpen={openRecord}
              {...(hasActions
                ? {
                    actionsLabel: t('blocks.list.actions'),
                    actions: (record: JsonApiResource, index: number) => {
                      const name = displayValue(record, schema);
                      return (
                        <>
                          {canEdit && editRoute !== undefined ? (
                            <Button asChild variant="ghost" size="icon" testId={`edit-button-${index}`}>
                              <RouteLink
                                route={editRoute}
                                params={linkParams(record)}
                                aria-label={t('blocks.list.edit', { name })}
                              >
                                <Icon name="pencil" />
                              </RouteLink>
                            </Button>
                          ) : null}
                          {canDelete ? (
                            <Button
                              variant="ghost"
                              size="icon"
                              testId={`delete-button-${index}`}
                              aria-label={t('blocks.list.delete', { name })}
                              onClick={() => setDeleting({ record })}
                            >
                              <Icon name="trash" />
                            </Button>
                          ) : null}
                        </>
                      );
                    },
                  }
                : {})}
            />
          </div>
          {meta === undefined ? null : (
            <Pagination
              page={meta.number}
              pages={meta.totalPages}
              count={meta.total}
              clampedSize={meta.clamped === true ? meta.size : null}
              onPage={setPage}
              list={title ?? label}
            />
          )}
        </div>
      )}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleting(null);
          }
        }}
        title={t('blocks.delete.title')}
        description={t('blocks.delete.description')}
        onConfirm={async (force) => {
          if (deleting !== null) {
            await remove.mutateAsync({ id: deleting.record.id, confirmDestructive: force });
          }
        }}
        onDone={() => toast(t('blocks.delete.done'), 'success')}
      />
    </Page>
  );
}

interface FilterControlProps {
  readonly stringArray: boolean;
  readonly filter: FilterSpec;
  readonly value: string | boolean;
  readonly onChange: (value: string | boolean) => void;
  readonly onText: (value: string) => void;
}

/** A list filter: a debounced text input, a native select or a switch, with test id `filter-<field>`. */
function FilterControl({ filter, value, onChange, onText, stringArray }: FilterControlProps): ReactNode {
  const id = `filter-control-${filter.field}`;
  const testId = `filter-${filter.field}`;
  switch (filter.control) {
    case 'text':
      return <TextFilter stringArray={stringArray} id={id} testId={testId} label={filter.label} onText={onText} />;
    case 'select':
      return (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={id}>{filter.label}</Label>
          <NativeSelect
            id={id}
            testId={testId}
            value={typeof value === 'string' ? value : ''}
            onChange={(event) => onChange(event.target.value)}
          >
            {(filter.options ?? []).map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </NativeSelect>
        </div>
      );
    case 'toggle':
      return (
        <div className="flex h-[var(--kn-control-height)] items-center gap-2">
          <Switch id={id} testId={testId} checked={value === true} onCheckedChange={(checked) => onChange(checked)} />
          <Label htmlFor={id} className="normal-case tracking-normal">
            {filter.label}
          </Label>
        </div>
      );
    default:
      return null;
  }
}

function TextFilter({
  stringArray,
  id,
  testId,
  label,
  onText,
}: {
  readonly stringArray: boolean;
  readonly id: string;
  readonly testId: string;
  readonly label: string;
  readonly onText: (value: string) => void;
}): ReactNode {
  const t = useT();
  const [text, setText] = useState('');
  const invalid = stringArray && text.trim() !== '' && stringArrayOperand(text) === null;
  const reported = useRef('');
  const callback = useRef(onText);
  callback.current = onText;
  useEffect(() => {
    const trimmed = text.trim();
    if (invalid || trimmed === reported.current) {
      return;
    }
    const timer = setTimeout(() => {
      reported.current = trimmed;
      callback.current(trimmed);
    }, 300);
    return () => clearTimeout(timer);
  }, [text, invalid]);
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        testId={testId}
        value={text}
        aria-invalid={invalid || undefined}
        aria-describedby={invalid ? `${id}-error` : undefined}
        onChange={(event) => setText(event.target.value)}
      />
      {invalid ? (
        <span id={`${id}-error`} role="alert">
          {t('blocks.filter.stringArray')}
        </span>
      ) : null}
    </div>
  );
}

/** JSON preserves exact machine values, including commas and Unicode. */
function stringArrayOperand(text: string): readonly string[] | null {
  try {
    const value: unknown = JSON.parse(text);
    return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : null;
  } catch {
    return null;
  }
}
