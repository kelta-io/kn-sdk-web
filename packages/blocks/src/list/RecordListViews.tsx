/**
 * `kn.record-list` with `views` on (spec p2/28 → `kn.record-list`): saved views, the filter
 * builder, multi-sort, the column chooser, grouping and the board, calendar and gallery modes,
 * with the URL as the list's state. The renderers of the other modes load on first use.
 */
import {
  type CollectionQuery,
  type CollectionSchema,
  type CollectionSchemaField,
  fieldValue,
  isApiError,
  type JsonApiResource,
} from '@kn/sdk';
import { useApi, useDeleteRecord, useRecords } from '@kn/sdk/react';
import {
  Button,
  Checkbox,
  Dialog,
  EmptyState,
  ErrorMessage,
  Icon,
  Input,
  Label,
  Menu,
  NativeSelect,
  Page,
  PageHeader,
  Skeleton,
  Toolbar,
  toast,
  useT,
  VisuallyHidden,
} from '@kn/ui';
import {
  lazy,
  type MouseEvent,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
} from 'react';
import { BlockError } from '../BlockError.tsx';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { RouteLink, useBlocks } from '../context.tsx';
import { FavoriteToggle } from '../FavoriteToggle.tsx';
import {
  collectionLabel,
  displayValue,
  fieldLabel,
  isEditable,
  isQueryable,
  isSortable,
  listColumns,
  objectPermission,
  readableFields,
} from '../fields.ts';
import { useReferenceLabels, useRenderers } from '../hooks.ts';
import type { RecordListProps } from '../RecordList.tsx';
import { useRecordPage } from '../record-page.tsx';
import { SearchBox } from '../SearchBox.tsx';
import { ColumnChooser } from './ColumnChooser.tsx';
import { FilterBuilder } from './FilterBuilder.tsx';
import { ListModePicker } from './ListModePicker.tsx';
import { rowLinkParams } from './links.ts';
import { Pagination } from './Pagination.tsx';
import { type Criteria, conditionCriteria, groupKey, useAggregate } from './query.ts';
import { RecordTable, type TableGroup } from './RecordTable.tsx';
import { defaultPageSize, maxPageSize, pageSizes, useModeChoices } from './settings.ts';
import {
  type Condition,
  effectiveState,
  isClean,
  type ListMode,
  type ModeConfig,
  nextSort,
  parseSort,
  parseUrl,
  type SortLevel,
  type UrlState,
  viewName,
  writeUrl,
} from './state.ts';
import { ViewSelector } from './ViewSelector.tsx';
import {
  createListView,
  deleteListView,
  type ListView,
  type ListViewAttributes,
  updateListView,
  useListViews,
  type ViewKind,
} from './views.ts';

const KanbanBoard = lazy(() => import('./KanbanBoard.tsx').then((module) => ({ default: module.KanbanBoard })));
const CalendarMonth = lazy(() => import('./CalendarMonth.tsx').then((module) => ({ default: module.CalendarMonth })));
const GalleryGrid = lazy(() => import('./GalleryGrid.tsx').then((module) => ({ default: module.GalleryGrid })));

const NUMERIC = new Set(['integer', 'number', 'currency', 'percent']);
const MAX_COLUMNS = 50;

function stateKey(state: UrlState): string {
  return JSON.stringify([writeUrl(state), state.filter === 'invalid']);
}

/**
 * The list's URL state: read through the shell's `query`, written with `navigate` on the current
 * route (`replace`). Without a shell route (a story) it stays in this block.
 */
function useUrlState(): readonly [UrlState, (next: UrlState) => void] {
  const { navigation } = useBlocks();
  const read = navigation.query;
  const external = parseUrl((name) => read?.(name) ?? null);
  const externalKey = stateKey(external);
  const [local, setLocal] = useState<UrlState>(external);
  const written = useRef(externalKey);
  const latest = useRef(external);
  latest.current = external;
  // A link or the back button moved the URL: it wins.
  useEffect(() => {
    if (externalKey !== written.current) {
      written.current = externalKey;
      setLocal(latest.current);
    }
  }, [externalKey]);
  const write = useCallback(
    (next: UrlState) => {
      setLocal(next);
      written.current = stateKey(next);
      const page = navigation.current?.() ?? null;
      if (page !== null) {
        navigation.navigate(page.route, page.params, { replace: true, query: writeUrl(next) });
      }
    },
    [navigation],
  );
  return [local, write] as const;
}

type Dialogs =
  | { readonly kind: 'save' }
  | { readonly kind: 'publish' }
  | { readonly kind: 'rename'; readonly view: ListView }
  | { readonly kind: 'delete'; readonly view: ListView }
  | null;

interface ModeFields {
  readonly kanban?: string;
  readonly calendar?: string;
  readonly gallery?: string;
}

const NEEDS: Readonly<Record<Exclude<ListMode, 'table'>, readonly string[]>> = {
  kanban: ['picklist'],
  calendar: ['date', 'datetime'],
  gallery: ['url'],
};

export function RecordListViews({
  collection,
  routes,
  title,
  columns,
  rowActions = [],
  rowParams,
  defaultSort,
  view: pinned,
  schema,
  fixed,
}: RecordListProps & { readonly schema: CollectionSchema; readonly fixed: Criteria }): ReactNode {
  const t = useT();
  const client = useApi();
  const { navigation, permissions, settings } = useBlocks();
  const { rendererOf } = useRenderers();
  const { toolbar } = useRecordPage();
  const views = useListViews(collection, true);
  const { choices, choose } = useModeChoices(settings);
  const [url, setUrl] = useUrlState();
  const [searchText, setSearchText] = useState('');
  const [modeFields, setModeFields] = useState<ModeFields>({});
  // A mode switched before the views answered (see `onMode`).
  const [queuedMode, setQueuedMode] = useState<ListMode | null>(null);
  const [dialog, setDialog] = useState<Dialogs>(null);
  const [deleting, setDeleting] = useState<JsonApiResource | null>(null);
  const remove = useDeleteRecord(collection);

  const allowed = objectPermission(permissions, collection);
  const writable = !schema.readOnly;
  const canCreate = writable && allowed.canCreate && routes.new !== undefined;
  const canEdit = writable && allowed.canEdit && rowActions.includes('edit') && routes.edit !== undefined;
  const canDelete = writable && allowed.canDelete && rowActions.includes('delete');
  const viewsAccess = objectPermission(permissions, 'list-views');
  const label = collectionLabel(schema);
  const readable = useMemo(() => readableFields(schema, permissions), [schema, permissions]);

  // The view the list starts from (spec p2/28 → URL state, R5).
  const shared = views.shared ?? [];
  const personal = views.personal ?? [];
  const all = [...shared, ...personal];
  let base: ListView | null | 'missing' = null;
  if (url.view === null) {
    base = null;
  } else if (url.view !== undefined) {
    base = all.find((candidate) => candidate.id === url.view) ?? 'missing';
  } else if (pinned !== undefined) {
    base =
      shared.find((candidate) => candidate.name === pinned) ??
      personal.find((candidate) => candidate.name === pinned) ??
      'missing';
  } else if (isClean(url)) {
    base = personal.find((candidate) => candidate.isDefault) ?? shared.find((candidate) => candidate.isDefault) ?? null;
  }
  const view = base === 'missing' ? null : base;
  const defaults = useMemo(
    () => ({ columns, sort: defaultSort === undefined ? undefined : parseSort(defaultSort) }),
    [columns, defaultSort],
  );
  const state = effectiveState(url, view, defaults, view === null ? undefined : choices[view.id]);

  // Columns: a hidden or missing one is left out; none left is the block's default.
  const picked = listColumns(schema, permissions, state.columns);
  const shown = picked.length > 0 ? picked : listColumns(schema, permissions, columns);
  const byName = (name: string | null | undefined): CollectionSchemaField | undefined =>
    name === null || name === undefined ? undefined : readable.find((field) => field.name === name);

  // Filters: one that cannot be sent stops the list (C4).
  const search = byName(schema.displayField);
  const searchCriteria: Criteria =
    searchText === ''
      ? {}
      : schema.displayField === null
        ? { id: { eq: searchText } }
        : search !== undefined && isQueryable(search, 'icontains') && ['text', 'textarea'].includes(rendererOf(search))
          ? { [search.name]: { icontains: searchText } }
          : {};
  const withFixed = useMemo(() => {
    const merged: Record<string, NonNullable<Criteria[string]>> = {};
    for (const source of [searchCriteria, fixed]) {
      for (const [name, operations] of Object.entries(source)) merged[name] = { ...merged[name], ...operations };
    }
    return merged as Criteria;
  }, [searchCriteria, fixed]);
  const criteria = state.filters === 'invalid' ? null : conditionCriteria(state.filters, readable, withFixed);
  const unavailable = base === 'missing' || criteria === null;
  const searchable = schema.displayField === null || (search !== undefined && isQueryable(search, 'icontains'));

  // Sort and group: a field the list cannot sort on is left out.
  const sort = state.sort.filter((level) => isSortable(byName(level.field)));
  const group = isSortable(byName(state.group)) ? state.group : null;
  const querySort = useMemo(() => {
    const levels: SortLevel[] =
      group === null
        ? [...sort]
        : [
            sort.find((level) => level.field === group) ?? { field: group, direction: 'asc' },
            ...sort.filter((level) => level.field !== group),
          ];
    return levels.map((level) => (level.direction === 'desc' ? `-${level.field}` : level.field));
  }, [sort, group]);

  // Page size: the URL, else the view, else the server's default; never past the HTTP limit.
  const limit = maxPageSize(settings);
  const sizes = pageSizes(settings).filter((size) => size <= limit);
  const pageSize = state.pageSize === undefined ? undefined : Math.min(Math.max(state.pageSize, 1), limit);

  // The mode and the field it needs.
  const candidates = (mode: Exclude<ListMode, 'table'>): CollectionSchemaField[] =>
    readable.filter((field) => NEEDS[mode].includes(rendererOf(field)) && !field.computed);
  const configured = (mode: Exclude<ListMode, 'table'>, config: ModeConfig): string | undefined =>
    mode === 'kanban'
      ? config.kanban?.laneField
      : mode === 'calendar'
        ? config.calendar?.dateField
        : config.gallery?.imageField;
  let mode = state.mode;
  let fallback = false;
  let modeField: CollectionSchemaField | undefined;
  if (mode !== 'table') {
    const usable = candidates(mode);
    const wanted = modeFields[mode] ?? configured(mode, state.modeConfig);
    modeField = wanted === undefined ? usable[0] : usable.find((field) => field.name === wanted);
    if (wanted !== undefined && modeField === undefined) {
      // A view's field that is gone, hidden or of another type: the table, with a notice.
      fallback = true;
      mode = 'table';
    }
  }

  const readsRecords =
    views.ready &&
    !unavailable &&
    mode !== 'calendar' &&
    (mode === 'table' || mode === 'gallery' || modeField !== undefined);
  const query = useMemo<CollectionQuery>(
    () => ({
      filter: criteria ?? {},
      ...(querySort.length === 0 ? {} : { sort: querySort }),
      page: { number: state.page, ...(pageSize === undefined ? {} : { size: pageSize }) },
    }),
    [criteria, querySort, state.page, pageSize],
  );
  const list = useRecords(collection, query, { keepPrevious: true, enabled: readsRecords });
  const records = list.data?.data ?? [];
  const meta = list.data?.meta.page;
  const references = useReferenceLabels(shown, records);

  const sums = shown.filter((field) => NUMERIC.has(rendererOf(field)) && !field.computed).map((field) => field.name);
  const tableGroups = useAggregate(
    collection,
    readsRecords && mode === 'table' && group !== null ? criteria : null,
    group,
    sums,
  );
  const lanes = useAggregate(
    collection,
    readsRecords && mode === 'kanban' && modeField !== undefined ? criteria : null,
    modeField?.name ?? null,
    [],
  );

  const linkParams = (record: JsonApiResource): Readonly<Record<string, string>> =>
    rowLinkParams(collection, record, rowParams);

  // A page past the end (after a delete) moves back to the last page.
  useEffect(() => {
    if (meta !== undefined && meta.totalPages > 0 && state.page > meta.totalPages) {
      setUrl({ ...url, ...(view === null ? {} : { view: view.id }), page: meta.totalPages });
    }
  }, [meta, state.page, setUrl, url, view]);

  /** Writes a change to the URL, keeping the view it started from; a change of the result goes to page 1. */
  function change(patch: UrlState, keepPage = false): void {
    const next: { -readonly [K in keyof UrlState]: UrlState[K] } = { ...url, ...patch };
    if (view !== null) next.view = view.id;
    if (!keepPage) delete next.page;
    setUrl(next);
  }

  function selectView(selected: ListView | null): void {
    setModeFields({});
    setUrl(selected === null ? { view: null } : { view: selected.id });
  }

  /**
   * A switch is the user's choice for the view (spec p2/28 R7). Before the views answer, the view
   * it belongs to is not known yet, so the switch waits for them; it is never written to the URL
   * alone, which would also drop a default view the clean URL was about to open.
   */
  function onMode(next: ListMode): void {
    if (!views.ready) {
      setQueuedMode(next);
      return;
    }
    change({ mode: next }, true);
    if (view !== null) choose(view.id, next);
  }
  const switchMode = useRef(onMode);
  switchMode.current = onMode;
  useEffect(() => {
    if (queuedMode === null || !views.ready) return;
    setQueuedMode(null);
    switchMode.current(queuedMode);
  }, [queuedMode, views.ready]);

  function openRecord(event: MouseEvent<HTMLTableRowElement>, record: JsonApiResource): void {
    if ((event.target as Element).closest('a, button, input, select, textarea') !== null) return;
    navigation.navigate(routes.detail, linkParams(record));
  }

  /** The current state as a view's attributes. */
  function attributesNow(displayName: string, kind: ViewKind, isDefault: boolean): ListViewAttributes {
    const taken = (kind === 'personal' ? personal : shared).map((candidate) => candidate.name);
    const modeConfig: ModeConfig | null =
      mode === 'table' || modeField === undefined
        ? null
        : mode === 'kanban'
          ? { kanban: { laneField: modeField.name } }
          : mode === 'calendar'
            ? { calendar: { dateField: modeField.name } }
            : { gallery: { imageField: modeField.name } };
    return {
      name: viewName(displayName, taken),
      displayName,
      isDefault,
      columns: shown.slice(0, MAX_COLUMNS).map((field) => field.name),
      filters: state.filters === 'invalid' ? [] : state.filters,
      sort,
      ...(pageSize === undefined ? {} : { pageSize }),
      ...(group === null ? {} : { groupBy: group }),
      mode,
      ...(modeConfig === null ? {} : { modeConfig }),
    };
  }

  async function saved(next: ListView): Promise<void> {
    await views.refresh();
    setModeFields({});
    setUrl({ view: next.id });
  }

  async function updateView(target: ListView): Promise<void> {
    const {
      name: _name,
      displayName: _displayName,
      isDefault: _isDefault,
      ...rest
    } = attributesNow(target.displayName, target.kind, target.isDefault);
    try {
      const next = await updateListView(client, target, {
        ...rest,
        pageSize: pageSize ?? null,
        groupBy: group,
        modeConfig: rest.modeConfig ?? null,
      });
      toast(t('blocks.views.updated'), 'success');
      await saved(next);
    } catch (error) {
      toast(viewError(error), 'danger');
    }
  }

  async function toggleDefault(target: ListView): Promise<void> {
    try {
      await updateListView(client, target, { isDefault: !target.isDefault });
      await views.refresh();
    } catch (error) {
      toast(viewError(error), 'danger');
    }
  }

  function viewError(error: unknown): string {
    if (isApiError(error) && error.code === 'DEFAULT_VIEW_EXISTS') {
      const existing = JSON.stringify(error.errors[0]?.meta ?? {});
      const first = all.find((candidate) => existing.includes(candidate.id));
      return t('blocks.views.defaultExists', { view: first?.displayName ?? '' });
    }
    return isApiError(error) && error.detail !== null ? error.detail : t('blocks.views.failed');
  }

  const editable = (target: ListView): boolean => target.kind === 'personal' || viewsAccess.canEdit;
  const removable = (target: ListView): boolean => target.kind === 'personal' || viewsAccess.canDelete;
  const viewActions =
    view === null || !(editable(view) || removable(view))
      ? []
      : [
          ...(editable(view)
            ? [
                {
                  key: 'update',
                  label: t('blocks.views.update'),
                  testId: 'view-update',
                  onSelect: () => void updateView(view),
                },
                {
                  key: 'rename',
                  label: t('blocks.views.rename'),
                  testId: 'view-rename',
                  onSelect: () => setDialog({ kind: 'rename', view }),
                },
                {
                  key: 'default',
                  label: view.isDefault ? t('blocks.views.unsetDefault') : t('blocks.views.setDefault'),
                  testId: 'view-default',
                  onSelect: () => void toggleDefault(view),
                },
              ]
            : []),
          ...(removable(view)
            ? [
                {
                  key: 'delete',
                  label: t('blocks.views.delete'),
                  testId: 'view-delete',
                  tone: 'danger' as const,
                  onSelect: () => setDialog({ kind: 'delete', view }),
                },
              ]
            : []),
        ];

  const hasActions = canEdit || canDelete;
  const filtered = searchText !== '' || (state.filters !== 'invalid' && state.filters.length > 0);
  const titleField = byName(state.modeConfig.gallery?.titleField);
  const cardNames = (names: readonly string[] | undefined, max: number, skip: readonly string[]) =>
    (names === undefined ? shown : names.flatMap((name) => readable.filter((field) => field.name === name)))
      .filter((field) => !skip.includes(field.name))
      .slice(0, max);

  let body: ReactNode;
  if (!views.ready) {
    body = <Busy />;
  } else if (unavailable) {
    body = (
      <EmptyState
        testId="view-unavailable"
        icon="triangle-alert"
        title={base === 'missing' ? t('blocks.views.missing') : t('blocks.views.unavailable')}
      />
    );
  } else if (mode !== 'table' && modeField === undefined && mode !== 'gallery') {
    body = <EmptyState testId="mode-empty" icon="info" title={t(`blocks.mode.${mode}.needs`)} />;
  } else if (mode === 'calendar' && modeField !== undefined && criteria !== null) {
    body = (
      <Suspense fallback={<Busy />}>
        <CalendarMonth
          collection={collection}
          schema={schema}
          dateField={modeField}
          zoned={rendererOf(modeField) === 'datetime'}
          criteria={criteria}
          sort={querySort}
          pageSize={limit}
          detailRoute={routes.detail}
          linkParams={linkParams}
        />
      </Suspense>
    );
  } else if (list.isError) {
    body = <BlockError error={list.error} onRetry={() => void list.refetch()} what="collection" />;
  } else if (list.data === undefined) {
    body = <Busy />;
  } else if (records.length === 0) {
    body = <EmptyState title={filtered ? t('blocks.list.emptyFiltered') : t('blocks.list.empty')} />;
  } else {
    let content: ReactNode;
    if (mode === 'kanban' && modeField !== undefined) {
      content = (
        <Suspense fallback={<Busy />}>
          <KanbanBoard
            collection={collection}
            schema={schema}
            laneField={modeField}
            cardFields={cardNames(state.modeConfig.kanban?.cardFields, 3, [modeField.name, schema.displayField ?? ''])}
            records={records}
            references={references}
            aggregate={lanes.data}
            canMove={writable && allowed.canEdit && isEditable(modeField, schema, permissions, 'update')}
            detailRoute={routes.detail}
            linkParams={linkParams}
            onRefresh={() => {
              void list.refetch();
              void lanes.refetch();
            }}
          />
        </Suspense>
      );
    } else if (mode === 'gallery') {
      content = (
        <Suspense fallback={<Busy />}>
          <GalleryGrid
            schema={schema}
            records={records}
            imageField={modeField}
            titleField={titleField}
            cardFields={cardNames(state.modeConfig.gallery?.cardFields, 4, [
              modeField?.name ?? '',
              titleField?.name ?? schema.displayField ?? '',
            ])}
            references={references}
            detailRoute={routes.detail}
            linkParams={linkParams}
          />
        </Suspense>
      );
    } else {
      content = (
        <div className="min-w-0">
          {group !== null && tableGroups.data?.status === 'too-large' ? (
            <p data-testid="group-totals-unavailable" className="m-0 mb-1 text-muted-fg text-sm">
              {t('blocks.list.groupTooLarge')}
            </p>
          ) : null}
          <RecordTable
            label={label}
            shown={shown}
            records={records}
            references={references}
            detailRoute={routes.detail}
            linkParams={linkParams}
            sort={sort}
            numbered
            onSort={(field, add) => change({ sort: nextSort(sort, field, add) })}
            onOpen={openRecord}
            groups={group === null ? undefined : groupsOf(byName(group), records, tableGroups.data, sums)}
            {...(hasActions
              ? {
                  actionsLabel: t('blocks.list.actions'),
                  actions: (record: JsonApiResource, index: number) => (
                    <RowActions
                      record={record}
                      index={index}
                      schema={schema}
                      editRoute={canEdit ? routes.edit : undefined}
                      canDelete={canDelete}
                      params={linkParams(record)}
                      onDelete={() => setDeleting(record)}
                    />
                  ),
                }
              : {})}
          />
        </div>
      );
    }
    body = (
      <div aria-busy={list.isFetching ? 'true' : undefined} className="flex flex-col gap-2">
        {content}
        {meta === undefined ? null : (
          <Pagination
            page={meta.number}
            pages={meta.totalPages}
            count={meta.total}
            clampedSize={meta.clamped === true ? meta.size : null}
            onPage={(page) => change({ page }, true)}
            sizes={sizes}
            size={pageSize ?? meta.size ?? defaultPageSize(settings)}
            onSize={(size) => change({ pageSize: size })}
            list={title ?? label}
          />
        )}
      </div>
    );
  }

  /** The label of a group's value, for its header. */
  function groupsOf(
    field: CollectionSchemaField | undefined,
    rows: readonly JsonApiResource[],
    aggregate: (typeof tableGroups)['data'],
    summed: readonly string[],
  ): TableGroup[] {
    if (field === undefined) return [];
    const found: TableGroup[] = [];
    for (const record of rows) {
      const value = fieldValue(record, field.name);
      const key = groupKey(value);
      const last = found[found.length - 1];
      if (last !== undefined && last.key === key) {
        found[found.length - 1] = { ...last, records: [...last.records, record] };
        continue;
      }
      const totals =
        aggregate?.status === 'ok'
          ? aggregate.groups.find((candidate) => groupKey(candidate.key[field.name]) === key)
          : undefined;
      const target = typeof value === 'string' ? references.get(field.name)?.get(value) : undefined;
      const option = field.picklist?.values?.find((candidate) => candidate.value === key);
      found.push({
        key,
        label: key === null ? t('blocks.list.noValue') : (target?.label ?? option?.label ?? key),
        records: [record],
        count: totals?.count,
        sums:
          totals === undefined
            ? undefined
            : summed.flatMap((name) => {
                const sum = totals.sum?.[name];
                const summedField = byName(name);
                return sum === undefined || sum === null || summedField === undefined
                  ? []
                  : [{ label: fieldLabel(summedField), value: new Intl.NumberFormat().format(Number(sum)) }];
              }),
      });
    }
    return found;
  }

  const groupable = readable.filter((field) => isSortable(field));
  const modeCandidates = mode === 'table' ? [] : candidates(mode);
  const groupId = useId();
  const modeId = useId();

  return (
    <Page testId="record-list">
      <PageHeader
        title={title ?? label}
        actions={
          <>
            <FavoriteToggle />
            {canCreate && routes.new !== undefined ? (
              <Button asChild testId="new-button">
                <RouteLink route={routes.new} params={{ collection }}>
                  <Icon name="plus" />
                  {t('blocks.list.new')}
                </RouteLink>
              </Button>
            ) : null}
          </>
        }
      />
      <Toolbar label={t('blocks.views.toolbar')} className="flex flex-wrap items-end gap-2">
        <ViewSelector shared={shared} personal={personal} current={view} onSelect={selectView} />
        {viewActions.length === 0 ? null : (
          <Menu
            items={viewActions}
            trigger={
              <Button variant="ghost" size="icon" testId="view-actions" aria-label={t('blocks.views.actions')}>
                <Icon name="ellipsis" />
              </Button>
            }
          />
        )}
        {views.collectionId === undefined || views.failed ? null : (
          <Button variant="secondary" size="sm" testId="save-view-button" onClick={() => setDialog({ kind: 'save' })}>
            <Icon name="star" />
            {t('blocks.views.saveAs')}
          </Button>
        )}
        {views.collectionId === undefined || views.failed || !viewsAccess.canCreate ? null : (
          <Button
            variant="secondary"
            size="sm"
            testId="publish-view-button"
            onClick={() => setDialog({ kind: 'publish' })}
          >
            <Icon name="globe" />
            {t('blocks.views.publish')}
          </Button>
        )}
        <div className="ml-auto flex flex-wrap items-end gap-2">
          {mode === 'table' ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={groupId}>{t('blocks.list.groupBy')}</Label>
              <NativeSelect
                id={groupId}
                testId="group-by"
                value={group ?? ''}
                onChange={(event) => change({ group: event.target.value === '' ? null : event.target.value })}
              >
                <option value="">{t('blocks.list.noGroup')}</option>
                {groupable.map((field) => (
                  <option key={field.name} value={field.name}>
                    {fieldLabel(field)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : modeCandidates.length > 1 ? (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor={modeId}>{t(`blocks.mode.${mode}.field`)}</Label>
              <NativeSelect
                id={modeId}
                testId="mode-field"
                value={modeField?.name ?? ''}
                onChange={(event) => setModeFields((current) => ({ ...current, [mode]: event.target.value }))}
              >
                {modeCandidates.map((field) => (
                  <option key={field.name} value={field.name}>
                    {fieldLabel(field)}
                  </option>
                ))}
              </NativeSelect>
            </div>
          ) : null}
          <ListModePicker value={queuedMode ?? mode} onChange={onMode} />
          <ColumnChooser
            collection={collection}
            value={shown.map((field) => field.name)}
            onChange={(next) => change({ cols: next }, true)}
          />
          {toolbar}
        </div>
      </Toolbar>
      <div className="flex flex-wrap items-start gap-3">
        {searchable ? (
          <SearchBox
            label={t('blocks.list.search', { collection: label })}
            placeholder={t('blocks.list.searchPlaceholder')}
            onSearch={(text) => {
              setSearchText(text);
              change({});
            }}
          />
        ) : null}
        <DebouncedFilters
          collection={collection}
          value={state.filters === 'invalid' ? [] : state.filters}
          onChange={(filters) => change({ filter: filters })}
        />
      </div>
      {views.failed ? (
        <p data-testid="views-error" className="m-0 text-muted-fg text-sm">
          {t('blocks.views.loadFailed')}
        </p>
      ) : null}
      {fallback ? (
        <p data-testid="view-unavailable" className="m-0 text-muted-fg text-sm">
          {t(`blocks.mode.${state.mode}.fallback`)}
        </p>
      ) : null}
      {body}
      <ViewDialogs
        dialog={dialog}
        onClose={() => setDialog(null)}
        onSave={async (displayName, isDefault) => {
          const kind: ViewKind = dialog?.kind === 'publish' ? 'shared' : 'personal';
          const next = await createListView(
            client,
            kind,
            views.collectionId ?? '',
            attributesNow(displayName, kind, isDefault),
          );
          toast(t('blocks.views.saved'), 'success');
          setDialog(null);
          await saved(next);
        }}
        onRename={async (target, displayName) => {
          await updateListView(client, target, { displayName });
          setDialog(null);
          await views.refresh();
        }}
        onDelete={async (target) => {
          await deleteListView(client, target);
          await views.refresh();
          setUrl({});
        }}
        errorOf={viewError}
      />
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t('blocks.delete.title')}
        description={t('blocks.delete.description')}
        onConfirm={async (force) => {
          if (deleting !== null) await remove.mutateAsync({ id: deleting.id, confirmDestructive: force });
        }}
        onDone={() => toast(t('blocks.delete.done'), 'success')}
      />
    </Page>
  );
}

function Busy(): ReactNode {
  const t = useT();
  return (
    <div aria-busy="true" className="flex flex-col gap-2">
      <VisuallyHidden>{t('blocks.list.loading')}</VisuallyHidden>
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
      <Skeleton className="h-9 w-full" />
    </div>
  );
}

/** The filter builder, writing the URL 300 ms after the last change, as the search does. */
function DebouncedFilters({
  collection,
  value,
  onChange,
}: {
  readonly collection: string;
  readonly value: readonly Condition[];
  readonly onChange: (value: Condition[]) => void;
}): ReactNode {
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const callback = useRef(onChange);
  callback.current = onChange;
  useEffect(
    () => () => {
      if (timer.current !== null) clearTimeout(timer.current);
    },
    [],
  );
  return (
    <FilterBuilder
      collection={collection}
      value={value}
      onChange={(next) => {
        if (timer.current !== null) clearTimeout(timer.current);
        timer.current = setTimeout(() => callback.current(next), 300);
      }}
    />
  );
}

function RowActions({
  record,
  index,
  schema,
  editRoute,
  canDelete,
  params,
  onDelete,
}: {
  readonly record: JsonApiResource;
  readonly index: number;
  readonly schema: CollectionSchema;
  readonly editRoute: string | undefined;
  readonly canDelete: boolean;
  readonly params: Readonly<Record<string, string>>;
  readonly onDelete: () => void;
}): ReactNode {
  const t = useT();
  const name = displayValue(record, schema);
  return (
    <>
      {editRoute === undefined ? null : (
        <Button asChild variant="ghost" size="icon" testId={`edit-button-${index}`}>
          <RouteLink route={editRoute} params={params} aria-label={t('blocks.list.edit', { name })}>
            <Icon name="pencil" />
          </RouteLink>
        </Button>
      )}
      {canDelete ? (
        <Button
          variant="ghost"
          size="icon"
          testId={`delete-button-${index}`}
          aria-label={t('blocks.list.delete', { name })}
          onClick={onDelete}
        >
          <Icon name="trash" />
        </Button>
      ) : null}
    </>
  );
}

interface ViewDialogsProps {
  readonly dialog: Dialogs;
  readonly onClose: () => void;
  readonly onSave: (displayName: string, isDefault: boolean) => Promise<void>;
  readonly onRename: (view: ListView, displayName: string) => Promise<void>;
  readonly onDelete: (view: ListView) => Promise<void>;
  readonly errorOf: (error: unknown) => string;
}

/** Save as, Publish, Rename and Delete of a view. */
function ViewDialogs({ dialog, onClose, onSave, onRename, onDelete, errorOf }: ViewDialogsProps): ReactNode {
  const t = useT();
  const id = useId();
  const [name, setName] = useState('');
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const kind = dialog?.kind;
  useEffect(() => {
    setName(dialog?.kind === 'rename' ? dialog.view.displayName : '');
    setIsDefault(false);
    setError(null);
  }, [dialog]);
  if (dialog?.kind === 'delete') {
    return (
      <ConfirmDialog
        open
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={t('blocks.views.deleteTitle', { view: dialog.view.displayName })}
        description={t('blocks.views.deleteDescription')}
        onConfirm={() => onDelete(dialog.view)}
        onDone={() => toast(t('blocks.views.deleted'), 'success')}
      />
    );
  }
  const trimmed = name.trim();
  async function submit(): Promise<void> {
    if (trimmed === '' || dialog === null || dialog.kind === 'delete') return;
    setBusy(true);
    setError(null);
    try {
      if (dialog.kind === 'rename') await onRename(dialog.view, trimmed);
      else await onSave(trimmed, isDefault);
    } catch (failure) {
      setError(errorOf(failure));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog
      open={dialog !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
      title={
        kind === 'publish'
          ? t('blocks.views.publishTitle')
          : kind === 'rename'
            ? t('blocks.views.renameTitle')
            : t('blocks.views.saveTitle')
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            {t('blocks.views.cancel')}
          </Button>
          <Button testId="view-dialog-submit" disabled={trimmed === '' || busy} onClick={() => void submit()}>
            {kind === 'publish'
              ? t('blocks.views.publishSubmit')
              : kind === 'rename'
                ? t('blocks.views.renameSubmit')
                : t('blocks.views.saveSubmit')}
          </Button>
        </>
      }
    >
      <form
        className="flex flex-col gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor={`${id}-name`}>{t('blocks.views.name')}</Label>
          <Input id={`${id}-name`} value={name} maxLength={100} onChange={(event) => setName(event.target.value)} />
        </div>
        {kind === 'rename' ? null : (
          <div className="flex items-center gap-2">
            <Checkbox
              id={`${id}-default`}
              checked={isDefault}
              onCheckedChange={(checked) => setIsDefault(checked === true)}
            />
            <Label htmlFor={`${id}-default`} className="normal-case tracking-normal">
              {kind === 'publish' ? t('blocks.views.defaultShared') : t('blocks.views.defaultMine')}
            </Label>
          </div>
        )}
        {error === null ? null : <ErrorMessage title={t('blocks.views.failed')} detail={error} />}
      </form>
    </Dialog>
  );
}
