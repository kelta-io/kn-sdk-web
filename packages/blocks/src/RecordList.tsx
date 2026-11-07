import {
  type CollectionQuery,
  type CollectionSchema,
  type CollectionSchemaField,
  type FilterOperator,
  fieldValue,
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
  SortHeader,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Toolbar,
  toast,
  useT,
  VisuallyHidden,
} from '@kn/ui';
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { BlockError } from './BlockError.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { RouteLink, type RouteNames, useBlocks } from './context.tsx';
import { FavoriteToggle } from './FavoriteToggle.tsx';
import { FieldValue } from './FieldValue.tsx';
import { collectionLabel, displayValue, isQueryable, isSortable, listColumns, objectPermission } from './fields.ts';
import { useReferenceLabels, useRenderers } from './hooks.ts';
import { useRecordPage } from './record-page.tsx';
import { SearchBox } from './SearchBox.tsx';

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

/** A filter always sent and never shown (route `params.fixedFilters`). */
export interface FixedFilter {
  readonly field: string;
  /** A spec p1/08 operator the field's type accepts. */
  readonly op: string;
  /** A list for `in`, `containsAny`, `containsAll` and a string-array operand; else a scalar. */
  readonly value: string | number | boolean | readonly string[];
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
  /** More link parameters from each row: parameter name to field name, for a route keyed by a field. */
  readonly rowParams?: Readonly<Record<string, string>> | undefined;
  /** A `sort` value of one field (`occurredAt`, `-occurredAt`), used until the user sorts. */
  readonly defaultSort?: string | undefined;
  /** The shell reads it: a route asking for its slot assignments (spec p2/34 R19). */
  readonly slots?: boolean | undefined;
  /** Sent with every request; a user's filter or search cannot replace one. */
  readonly fixedFilters?: readonly FixedFilter[] | undefined;
}

/**
 * A collection's records (spec p1/11 → Record list): server-side search, filters, sort and
 * pagination, row actions, the confirmation flow on delete. Its own `h1` is `title`, else the
 * collection's name. A fixed filter that cannot be sent shows `list-misconfigured` and requests
 * nothing: the list never widens past what the route asks for. Test ids: `record-list`, `data-table`, `row-<i>`, `header-<field>`, `filter-<field>`,
 * `search-input`, `pagination`, `empty-state`, `new-button`, `edit-button-<i>`,
 * `delete-button-<i>`, `confirm-dialog-confirm`, `list-misconfigured`.
 */
export function RecordList(props: RecordListProps): ReactNode {
  const t = useT();
  const schema = useCollectionDefinition(props.collection);
  const renderers = useRenderers();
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
  const fixed = fixedCriteria(props.fixedFilters ?? NO_FIXED_FILTERS, schema.data);
  if (fixed === null) {
    return (
      <Page testId="record-list">
        <ErrorMessage testId="list-misconfigured" title={t('blocks.list.misconfigured')} />
      </Page>
    );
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

/** The operand a fixed filter sends, or null when the operator cannot take its value. */
function fixedOperand(filter: FixedFilter, field: CollectionSchemaField | undefined): FixedFilter['value'] | null {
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
  const linkParams = (record: JsonApiResource): Readonly<Record<string, string>> => ({
    collection,
    id: record.id,
    ...Object.fromEntries(
      Object.entries(rowParams ?? {}).map(([param, field]) => [param, String(record.attributes?.[field] ?? '')]),
    ),
  });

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
            <Table testId="data-table" aria-label={label} className="min-w-[48rem]">
              <TableHead>
                <tr>
                  {shown.map((field) =>
                    !isSortable(field) ? (
                      <TableHeaderCell key={field.name} testId={`header-${field.name}`}>
                        {field.displayName ?? field.name}
                      </TableHeaderCell>
                    ) : (
                      <SortHeader
                        key={field.name}
                        testId={`header-${field.name}`}
                        label={field.displayName ?? field.name}
                        direction={sort?.field === field.name ? (sort.desc ? 'descending' : 'ascending') : 'none'}
                        onSort={() => onSort(field.name)}
                      />
                    ),
                  )}
                  {hasActions ? (
                    <TableHeaderCell>
                      <VisuallyHidden>{t('blocks.list.actions')}</VisuallyHidden>
                    </TableHeaderCell>
                  ) : null}
                </tr>
              </TableHead>
              <TableBody>
                {records.map((record, index) => {
                  const name = displayValue(record, schema);
                  return (
                    // The first cell's link is the keyboard path to the record; the row click is a mouse shortcut.
                    <TableRow
                      key={record.id}
                      testId={`row-${index}`}
                      className="cursor-pointer"
                      onClick={(event) => openRecord(event, record)}
                    >
                      {shown.map((field, column) => {
                        const value = fieldValue(record, field.name);
                        const target = typeof value === 'string' ? references.get(field.name)?.get(value) : undefined;
                        const cell = (
                          <FieldValue
                            field={field}
                            value={value}
                            reference={target}
                            linkReference={column !== 0}
                            attributes={record.attributes}
                            diagnostic={record.meta?.formulaErrors?.[field.name]}
                            className="inline-block max-w-80 truncate whitespace-nowrap align-middle"
                          />
                        );
                        return (
                          <TableCell
                            key={field.name}
                            title={
                              target?.label ??
                              (value === null || value === undefined
                                ? undefined
                                : typeof value === 'object'
                                  ? JSON.stringify(value)
                                  : String(value))
                            }
                          >
                            {column === 0 ? (
                              <RouteLink
                                route={routes.detail}
                                params={linkParams(record)}
                                className="font-medium text-primary underline-offset-4 hover:underline"
                              >
                                {cell}
                              </RouteLink>
                            ) : (
                              cell
                            )}
                          </TableCell>
                        );
                      })}
                      {hasActions ? (
                        <TableCell className="whitespace-nowrap py-0 text-right">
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
                        </TableCell>
                      ) : null}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
          {meta === undefined ? null : (
            <Pagination
              page={meta.number}
              pages={meta.totalPages}
              count={meta.total}
              clampedSize={meta.clamped === true ? meta.size : null}
              onPage={setPage}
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

interface PaginationProps {
  readonly page: number;
  readonly pages: number;
  readonly count: number;
  readonly clampedSize: number | null;
  readonly onPage: (page: number) => void;
}

/** `pagination`: where the list is, Previous and Next. ARIA: a labelled `nav`. */
function Pagination({ page, pages, count, clampedSize, onPage }: PaginationProps): ReactNode {
  const t = useT();
  return (
    <nav
      data-testid="pagination"
      aria-label={t('blocks.pagination.label')}
      className="flex flex-wrap items-center justify-between gap-3 px-1 py-1 text-muted-fg text-sm tabular-nums"
    >
      <p className="m-0">
        {t('blocks.pagination.summary', { page, pages: Math.max(pages, 1), count })}
        {clampedSize === null ? null : ` ${t('blocks.pagination.clamped', { size: clampedSize })}`}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <Icon name="chevron-left" />
          {t('blocks.pagination.previous')}
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          {t('blocks.pagination.next')}
          <Icon name="chevron-right" />
        </Button>
      </div>
    </nav>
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
