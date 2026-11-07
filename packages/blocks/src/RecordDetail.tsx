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
import { Button, Icon, Menu, type MenuItem, Page, PageHeader, Skeleton, toast, useT, VisuallyHidden } from '@kn/ui';
import { type KeyboardEvent, type ReactNode, useMemo, useRef, useState } from 'react';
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
  toControlValue,
  visibleFields,
} from './fields.ts';
import { type ReferenceLabels, useReferenceLabels, useRenderers } from './hooks.ts';
import { RecordConflictDialog } from './RecordConflictDialog.tsx';

export interface RecordDetailProps {
  readonly collection: string;
  readonly id: string;
  readonly routes: RouteNames;
  /** Registry keys of record actions shown in "More actions" (finding 19). */
  readonly actions?: readonly string[] | undefined;
}

/**
 * One record (spec p1/11 → Record detail): its display value as the `h1`, every field the caller
 * may see (`field-values`, audit fields last), inline edit (`inline-field-<name>`: Enter or blur
 * saves one field with `If-Match`, Escape cancels), Edit (`edit-button`) and "More actions" with
 * Delete (`delete-button`) and the route's record actions.
 */
export function RecordDetail({ collection, id, routes, actions = [] }: RecordDetailProps): ReactNode {
  const t = useT();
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
      routes={routes}
      actions={actions}
      schema={schema.data}
      record={record.data.record}
      etag={record.data.etag}
      reload={async () => {
        await record.refetch();
      }}
    />
  );
}

interface BodyProps {
  readonly collection: string;
  readonly routes: RouteNames;
  readonly actions: readonly string[];
  readonly schema: CollectionSchema;
  readonly record: JsonApiResource;
  readonly etag: string | null;
  readonly reload: () => Promise<void>;
}

function RecordDetailBody({ collection, routes, actions, schema, record, etag, reload }: BodyProps): ReactNode {
  const t = useT();
  const { navigation, permissions, recordActions } = useBlocks();
  const allowed = objectPermission(permissions, collection);
  const fields = useMemo(() => visibleFields(schema, permissions), [schema, permissions]);
  const records = useMemo(() => [record], [record]);
  const references = useReferenceLabels(fields, records);
  const remove = useDeleteRecord(collection);
  const [confirming, setConfirming] = useState(false);
  const [openAction, setOpenAction] = useState<RecordAction | null>(null);
  const canEdit = !schema.readOnly && allowed.canEdit;
  const editRoute = routes.edit;
  const canDelete = !schema.readOnly && allowed.canDelete;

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
  ];

  const ActionDialog = openAction?.Dialog;
  return (
    <Page testId="record-detail">
      <PageHeader
        title={displayValue(record, schema)}
        actions={
          <>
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
        }
      />
      <dl
        data-testid="field-values"
        className="m-0 grid gap-x-4 gap-y-1 min-[480px]:grid-cols-[minmax(10rem,12rem)_1fr]"
      >
        {fields.map((field) => (
          <div key={field.name} className="contents">
            <dt className="font-medium text-muted-fg text-xs min-[480px]:pt-1">{fieldLabel(field)}</dt>
            <dd className="m-0 min-w-0 text-fg">
              {canEdit && isEditable(field, schema, permissions, 'update') ? (
                <InlineField
                  collection={collection}
                  field={field}
                  record={record}
                  etag={etag}
                  references={references}
                  reload={reload}
                />
              ) : (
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
              )}
            </dd>
          </div>
        ))}
      </dl>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t('blocks.delete.title')}
        description={t('blocks.delete.description')}
        onConfirm={async (force) => {
          await remove.mutateAsync({ id: record.id, ifMatch: etag, confirmDestructive: force });
        }}
        onDone={() => {
          navigation.navigate(routes.list, { collection });
          toast(t('blocks.delete.done'), 'success');
        }}
      />
      {ActionDialog === undefined ? null : (
        <ActionDialog collection={collection} record={record} close={() => setOpenAction(null)} />
      )}
    </Page>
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
