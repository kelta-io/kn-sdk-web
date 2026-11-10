import {
  type CollectionSchema,
  type CollectionSchemaField,
  classifyError,
  fieldErrors,
  fieldValue,
  isApiError,
  type JsonApiResource,
  recordWrite,
} from '@kn/sdk';
import { useCollectionDefinition, useDeleteRecord, useRecord, useUpdateRecord } from '@kn/sdk/react';
import {
  Badge,
  Button,
  cn,
  Icon,
  Menu,
  type MenuItem,
  Page,
  PageHeader,
  Skeleton,
  Tabs,
  TabsPanel,
  toast,
  useT,
  VisuallyHidden,
} from '@kn/ui';
import { type KeyboardEvent, type ReactNode, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { approvalState } from './approval.ts';
import { BlockError } from './BlockError.tsx';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { type RecordAction, RouteLink, type RouteNames, useBlocks } from './context.tsx';
import { FavoriteToggle } from './FavoriteToggle.tsx';
import { FieldControl } from './FieldControl.tsx';
import { FieldValue } from './FieldValue.tsx';
import {
  type ControlValue,
  companionValues,
  displayValue,
  fieldLabel,
  fromControlValue,
  isEditable,
  objectPermission,
  readableFields,
  toControlValue,
} from './fields.ts';
import { type ReferenceLabels, useReferenceLabels, useRenderers } from './hooks.ts';
import { RecordActivity, RecordVersion, type RecordVersionSelection } from './RecordActivity.tsx';
import { RecordConflictDialog } from './RecordConflictDialog.tsx';
import { RecordHistory } from './RecordHistory.tsx';
import { RelatedList } from './RelatedList.tsx';
import {
  RecordContext,
  type RecordContextValue,
  RecordPageChildren,
  type RecordSlotTab,
  type SectionTab,
  type SectionTabRegister,
  SectionTabs,
  useHasContent,
  useRecordPage,
} from './record-page.tsx';

export interface RecordDetailProps {
  readonly collection: string;
  readonly id: string;
  /** The sibling routes; default the host route's (`RecordPageProvider`). */
  readonly routes?: RouteNames | undefined;
  /** Registry keys of record actions shown in "More actions" (finding 19). */
  readonly actions?: readonly string[] | undefined;
  /** The shell reads it: a route asking for its slot assignments (spec p2/34 R19). */
  readonly slots?: boolean | undefined;
  /** Replaces the title; Edit and More actions stay beside it. */
  readonly header?: ReactNode;
  /** Replaces the field list and the related lists. */
  readonly body?: ReactNode;
  /** Each `kn.record-section` in it is a tab after the body's. */
  readonly tabs?: ReactNode;
  /** A column beside the body, shown only when something in it shows. */
  readonly rail?: ReactNode;
}

/**
 * One record (spec p1/11 → Record detail): its display value as the `h1`, every field the caller
 * may see (`field-values`, audit fields last), inline edit (`inline-field-<name>`: Enter or blur
 * saves one field with `If-Match`, Escape cancels), Edit (`edit-button`) and "More actions" with
 * Delete (`delete-button`) and the route's record actions, then one related list per
 * `relatedLists` entry (`related-list`). The slots arrange the page (spec p2/34 R4): each is the
 * default while empty, and the blocks in them read this block's record, never their own.
 *
 * A record with a pending approval (`meta.approval.pending`, kn-dev spec p3/12 C3) shows the badge
 * `record-approval-badge`, with a lock icon when `locked.update`. A lock on update hides Edit and
 * turns inline editing off; a lock on delete leaves Delete out of the menu. The server enforces
 * both (`409 RECORD_LOCKED`); the page only stops offering them.
 */
export function RecordDetail({
  collection,
  id,
  routes,
  actions,
  header,
  body,
  tabs,
  rail,
}: RecordDetailProps): ReactNode {
  const t = useT();
  const page = useRecordPage();
  const schema = useCollectionDefinition(collection);
  const record = useRecord(collection, id);
  const renderers = useRenderers();
  if (schema.isError || record.isError) {
    return (
      <Page testId="record-detail">
        {schema.isError ? (
          <BlockError error={schema.error} onRetry={() => void schema.refetch()} what="collection" />
        ) : (
          <BlockError error={record.error} onRetry={() => void record.refetch()} what="record" />
        )}
      </Page>
    );
  }
  if (schema.data === undefined || record.data === undefined || !renderers.ready) {
    return (
      <Page testId="record-detail" aria-busy="true">
        <VisuallyHidden>{t('blocks.detail.loading')}</VisuallyHidden>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-48 w-full" />
      </Page>
    );
  }
  return (
    <RecordDetailBody
      collection={collection}
      routes={routes ?? page.routes ?? NO_ROUTES}
      actions={actions ?? page.actions ?? NO_ACTIONS}
      header={header}
      body={body}
      tabs={tabs}
      rail={rail}
      schema={schema.data}
      record={record.data.record}
      etag={record.data.etag}
      reload={async () => {
        await record.refetch();
      }}
    />
  );
}

const NO_ROUTES: Partial<RouteNames> = {};
const NO_ACTIONS: readonly string[] = [];
const NO_TABS: readonly RecordSlotTab[] = [];
const DETAILS_TAB = 'details';
const HISTORY_TAB = 'history';

/** `?version=N` of the page, when it names a version (spec p2/30 R20). */
function versionParam(raw: string | null | undefined): number | null {
  const version = Number(raw ?? '');
  return Number.isInteger(version) && version > 0 ? version : null;
}

interface BodyProps extends Pick<RecordDetailProps, 'header' | 'body' | 'tabs' | 'rail'> {
  readonly collection: string;
  readonly routes: Partial<RouteNames>;
  readonly actions: readonly string[];
  readonly schema: CollectionSchema;
  readonly record: JsonApiResource;
  readonly etag: string | null;
  readonly reload: () => Promise<void>;
}

function RecordDetailBody({
  collection,
  routes,
  actions,
  header,
  body,
  tabs,
  rail,
  schema,
  record,
  etag,
  reload,
}: BodyProps): ReactNode {
  const t = useT();
  const page = useRecordPage();
  const { navigation, permissions, recordActions } = useBlocks();
  const allowed = objectPermission(permissions, collection);
  const fields = useMemo(() => readableFields(schema, permissions), [schema, permissions]);
  const records = useMemo(() => [record], [record]);
  const references = useReferenceLabels(fields, records);
  const remove = useDeleteRecord(collection);
  const [confirming, setConfirming] = useState(false);
  const [openAction, setOpenAction] = useState<RecordAction | null>(null);
  const [version, setVersion] = useState(() => versionParam(navigation.query?.('version')));
  const [openedTab, setOpenedTab] = useState<string | undefined>(undefined);
  const { onTabChange } = page;
  const selection = useMemo<RecordVersionSelection>(
    () => ({
      version,
      open: (number) => {
        setVersion(number);
        setOpenedTab(HISTORY_TAB);
        onTabChange?.(HISTORY_TAB);
      },
      back: () => setVersion(null),
    }),
    [version, onTabChange],
  );
  const pending = approvalState(record)?.pending ?? null;
  const canEdit = !schema.readOnly && allowed.canEdit && pending?.locked.update !== true;
  const editRoute = routes.edit;
  const listRoute = routes.list;
  const canDelete = !schema.readOnly && allowed.canDelete && listRoute !== undefined && pending?.locked.delete !== true;

  const menu: MenuItem[] = [
    ...(canDelete
      ? [
          {
            key: 'delete',
            label: t('blocks.detail.delete'),
            icon: 'trash',
            tone: 'danger' as const,
            testId: 'delete-button',
            onSelect: () => setConfirming(true),
          },
        ]
      : []),
    ...actions.flatMap((key): MenuItem[] => {
      const action = recordActions[key];
      if (action === undefined || action.visible?.({ collection, record, permissions }) === false) {
        return [];
      }
      return [{ key, label: t(action.labelKey), onSelect: () => setOpenAction(action) }];
    }),
    ...(page.slotActions ?? []).map(
      ({ key, label, icon, route, params }): MenuItem => ({
        key,
        label,
        ...(icon === undefined ? {} : { icon }),
        ...(route === undefined ? { disabled: true } : {}),
        onSelect: () => {
          if (route !== undefined) {
            navigation.navigate(route, params);
          }
        },
      }),
    ),
  ];

  const context = useMemo<RecordContextValue>(
    () => ({ collection, schema, record, etag, reload, canEdit, fields, references, routes }),
    [collection, schema, record, etag, reload, canEdit, fields, references, routes],
  );
  const ActionDialog = openAction?.Dialog;
  const headerActions = (
    <>
      {pending === null ? null : (
        <Badge tone="warning" testId="record-approval-badge" className="gap-1">
          {pending.locked.update ? <Icon name="lock" className="size-3" /> : null}
          {t('blocks.detail.approvalPending')}
          {pending.locked.update ? <VisuallyHidden>{t('blocks.detail.approvalLocked')}</VisuallyHidden> : null}
        </Badge>
      )}
      <FavoriteToggle />
      {canEdit && editRoute !== undefined ? (
        <Button asChild variant="secondary" testId="edit-button">
          <RouteLink route={editRoute} params={{ collection, id: record.id }}>
            <Icon name="pencil" />
            {t('blocks.detail.edit')}
          </RouteLink>
        </Button>
      ) : null}
      {menu.length === 0 ? null : (
        <Menu
          items={menu}
          trigger={
            <Button variant="secondary" size="icon" aria-label={t('blocks.detail.moreActions')}>
              <Icon name="ellipsis" />
            </Button>
          }
        />
      )}
    </>
  );
  const main = body ?? (
    <>
      <dl
        data-testid="field-values"
        className="m-0 grid gap-x-4 gap-y-1 min-[480px]:grid-cols-[minmax(10rem,12rem)_1fr]"
      >
        {fields.map((field) => (
          <div key={field.name} className="contents">
            <dt className="font-medium text-muted-fg text-xs min-[480px]:pt-1">{fieldLabel(field)}</dt>
            <dd className="m-0 min-w-0 text-fg">
              <RecordFieldBody field={field} />
            </dd>
          </div>
        ))}
      </dl>
      {(schema.relatedLists ?? []).map((related) => (
        <RelatedList
          key={`${related.collection}.${related.field}`}
          collection={related.collection}
          field={related.field}
          title={related.displayName}
        />
      ))}
    </>
  );
  const slotRail = page.rail;
  const tracked = schema.trackHistory === true;
  const slotTabs = useMemo(
    () => [
      ...(page.tabs ?? NO_TABS),
      ...(tracked ? [{ name: HISTORY_TAB, label: t('blocks.history.tab'), content: <RecordHistory /> }] : []),
    ],
    [page.tabs, tracked, t],
  );
  const content =
    tabs === undefined && slotTabs.length === 0 ? (
      main
    ) : (
      <RecordTabs
        own={tabs}
        slotTabs={slotTabs}
        tab={page.tab ?? openedTab}
        onTabChange={(name) => {
          setOpenedTab(undefined);
          page.onTabChange?.(name);
        }}
      >
        {main}
      </RecordTabs>
    );
  return (
    <Page testId="record-detail">
      <RecordContext.Provider value={context}>
        <RecordPageChildren>
          <RecordVersion.Provider value={selection}>
            {header === undefined ? (
              <PageHeader title={displayValue(record, schema)} actions={headerActions} />
            ) : (
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="min-w-0 flex-1">{header}</div>
                <div className="flex flex-wrap items-center gap-2">{headerActions}</div>
              </div>
            )}
            <WithRail
              rail={
                <>
                  {rail}
                  {slotRail}
                  <RecordActivity />
                </>
              }
            >
              {content}
            </WithRail>
          </RecordVersion.Provider>
        </RecordPageChildren>
      </RecordContext.Provider>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('blocks.delete.title')}
        description={t('blocks.delete.description')}
        onConfirm={async (force) => {
          await remove.mutateAsync({ id: record.id, ifMatch: etag, confirmDestructive: force });
        }}
        onDone={() => {
          if (listRoute !== undefined) {
            navigation.navigate(listRoute, { collection });
          }
          toast(t('blocks.delete.done'), 'success');
        }}
      />
      {ActionDialog === undefined ? null : (
        <ActionDialog collection={collection} record={record} close={() => setOpenAction(null)} />
      )}
    </Page>
  );
}

/** The field's inline edit or value, as the page's record and the caller allow (spec p2/34 R6, R7). */
export function RecordFieldBody({
  field,
  editable = true,
}: {
  readonly field: CollectionSchemaField;
  /** False narrows a field the caller could edit; true never widens one. */
  readonly editable?: boolean;
}): ReactNode {
  const { permissions } = useBlocks();
  const context = useContext(RecordContext);
  if (context === null) {
    return null;
  }
  const { collection, schema, record, etag, reload, canEdit, references } = context;
  if (editable && canEdit && isEditable(field, schema, permissions, 'update')) {
    return (
      <InlineField
        collection={collection}
        field={field}
        record={record}
        etag={etag}
        references={references}
        reload={reload}
      />
    );
  }
  return (
    <div className="min-[480px]:py-1">
      <FieldValue
        field={field}
        value={fieldValue(record, field.name)}
        reference={referenceOf(references, field, record)}
        attributes={record.attributes}
        diagnostic={record.meta?.formulaErrors?.[field.name]}
        map
      />
    </div>
  );
}

/** The body as the first tab, then the view's own tabs, then the slot's (spec p2/34 R21). */
function RecordTabs({
  own,
  slotTabs,
  tab,
  onTabChange,
  children,
}: {
  readonly own: ReactNode;
  readonly slotTabs: readonly RecordSlotTab[];
  readonly tab: string | undefined;
  readonly onTabChange: ((name: string) => void) | undefined;
  readonly children: ReactNode;
}): ReactNode {
  const t = useT();
  const [ownTabs, setOwnTabs] = useState<readonly SectionTab[]>([]);
  const [localTab, setLocalTab] = useState(DETAILS_TAB);
  const register = useCallback<SectionTabRegister>((tab) => {
    setOwnTabs((current) => [...current, tab]);
    return () => setOwnTabs((current) => current.filter((candidate) => candidate.name !== tab.name));
  }, []);
  const names = [DETAILS_TAB, ...[...ownTabs, ...slotTabs].map(({ name }) => name)];
  const wanted = tab ?? localTab;
  return (
    <Tabs
      testId="record-tabs"
      label={t('blocks.detail.tabs')}
      value={names.includes(wanted) ? wanted : DETAILS_TAB}
      onValueChange={(name) => {
        setLocalTab(name);
        onTabChange?.(name);
      }}
      tabs={[
        { value: DETAILS_TAB, label: t('blocks.detail.details') },
        ...[...ownTabs, ...slotTabs].map(({ name, label }) => ({ value: name, label })),
      ]}
    >
      <TabsPanel value={DETAILS_TAB}>
        <div className="flex flex-col gap-4">{children}</div>
      </TabsPanel>
      <SectionTabs.Provider value={register}>{own}</SectionTabs.Provider>
      {slotTabs.map(({ name, content }) => (
        <TabsPanel key={name} value={name}>
          {content}
        </TabsPanel>
      ))}
    </Tabs>
  );
}

/** The body beside its rail, which takes space only once something in it shows (spec p2/34 R21). */
function WithRail({ rail, children }: { readonly rail: ReactNode; readonly children: ReactNode }): ReactNode {
  const t = useT();
  const items = useRef<HTMLDivElement>(null);
  const shown = useHasContent(items);
  return (
    <div className={cn('grid gap-4', shown && 'lg:grid-cols-[minmax(0,1fr)_20rem]')}>
      <div className="flex min-w-0 flex-col gap-4">{children}</div>
      <aside data-testid="record-rail" aria-label={t('blocks.detail.rail')} hidden={!shown}>
        <div ref={items} className="flex flex-col gap-3">
          {rail}
        </div>
      </aside>
    </div>
  );
}

function referenceOf(references: ReferenceLabels, field: CollectionSchemaField, record: JsonApiResource) {
  const value = fieldValue(record, field.name);
  return typeof value === 'string' ? references.get(field.name)?.get(value) : undefined;
}

interface InlineFieldProps {
  readonly collection: string;
  readonly field: CollectionSchemaField;
  readonly record: JsonApiResource;
  readonly etag: string | null;
  readonly references: ReferenceLabels;
  readonly reload: () => Promise<void>;
}

/**
 * One field's inline edit (spec p1/11 → Record detail, C10). Display: a button with the value.
 * Edit: the field's control with its label; Enter (Ctrl+Enter in a multi-line control) or blur
 * saves the one field with `If-Match`, Escape cancels; the page stays.
 */
function InlineField({ collection, field, record, etag, references, reload }: InlineFieldProps): ReactNode {
  const t = useT();
  const { rendererOf, companionsOf, storageTypeOf } = useRenderers();
  const renderer = rendererOf(field);
  const update = useUpdateRecord(collection);
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState<ControlValue>(null);
  const [error, setError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const saving = useRef(false);
  const original = fieldValue(record, field.name);

  function start(): void {
    setValue(toControlValue(renderer, original, companionValues(field, companionsOf(field), record.attributes)));
    setError(null);
    setEditing(true);
  }

  function cancel(): void {
    setEditing(false);
    setError(null);
  }

  async function commit(): Promise<void> {
    if (saving.current || conflict) {
      return;
    }
    const converted = fromControlValue(field, renderer, value, t, storageTypeOf(field));
    if (!converted.ok) {
      setError(converted.error);
      return;
    }
    const companions = converted.companions ?? {};
    const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b ?? null);
    if (
      same(converted.value, original) &&
      Object.entries(companions).every(([name, companion]) => same(companion, record.attributes[name]))
    ) {
      cancel();
      return;
    }
    saving.current = true;
    try {
      await update.mutateAsync({
        id: record.id,
        ...recordWrite([field], { [field.name]: converted.value, ...companions }),
        ifMatch: etag,
      });
      setEditing(false);
      setError(null);
    } catch (failure) {
      const kind = classifyError(failure);
      if (kind === 'stale-write') {
        setConflict(true);
      } else if (kind === 'field-errors' || kind === 'unique-violation') {
        const found = isApiError(failure) ? fieldErrors(failure) : { fields: {}, summary: [] };
        const messages = [...(found.fields[field.name] ?? []), ...found.summary];
        setError(messages.length > 0 ? messages.join(' ') : t('blocks.error.title'));
      } else {
        toast(isApiError(failure) && failure.detail !== null ? failure.detail : t('blocks.error.title'), 'danger');
      }
    } finally {
      saving.current = false;
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    // Keys from a portal (the conflict dialog) bubble here through React; they are not the field's.
    if (event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) {
      return;
    }
    const multiLine = renderer === 'textarea' || renderer === 'json' || renderer === 'rich_text';
    if (event.key === 'Enter' && (!multiLine || event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void commit();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      cancel();
    }
  }

  const testId = `inline-field-${field.name}`;
  if (!editing) {
    return (
      <div data-testid={testId}>
        <button
          type="button"
          onClick={start}
          className="group flex w-full items-start justify-between gap-2 rounded-md px-2 py-1 text-left hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring sm:-mx-2"
        >
          <FieldValue
            field={field}
            value={original}
            reference={referenceOf(references, field, record)}
            linkReference={false}
            attributes={record.attributes}
            diagnostic={record.meta?.formulaErrors?.[field.name]}
            map
          />
          <Icon
            name="pencil"
            className="size-4 shrink-0 text-muted-fg opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100"
          />
          <VisuallyHidden>{t('blocks.detail.editField', { field: fieldLabel(field) })}</VisuallyHidden>
        </button>
      </div>
    );
  }
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: keys bubble from the field's control
    <div data-testid={testId} onKeyDown={onKeyDown}>
      <FieldControl
        recordValues={record.attributes}
        id={`inline-${field.name}`}
        field={field}
        value={value}
        onChange={(next) => {
          setValue(next);
          setError(null);
        }}
        onBlur={() => void commit()}
        error={error}
        focusOnMount
      />
      <RecordConflictDialog
        open={conflict}
        onKeepEditing={() => setConflict(false)}
        onReload={() => {
          setConflict(false);
          cancel();
          void reload();
        }}
      />
    </div>
  );
}
