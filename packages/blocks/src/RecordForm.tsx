import {
  type CollectionSchema,
  type CollectionSchemaField,
  classifyError,
  fieldErrors,
  fieldValue,
  isApiError,
  type RecordWrite,
  recordWrite,
} from '@kn/sdk';
import {
  type RecordWithEtag,
  useCollectionDefinition,
  useCreateRecord,
  useRecord,
  useUpdateRecord,
  validationWarnings,
} from '@kn/sdk/react';
import { Button, ErrorMessage, Page, PageHeader, Skeleton, toast, useT, VisuallyHidden } from '@kn/ui';
import { type MouseEvent, type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { BlockError } from './BlockError.tsx';
import { failedClientRules } from './clientRules.ts';
import { RouteLink, type RouteNames, useBlocks } from './context.tsx';
import { FieldControl, KeepsWhenBlank } from './FieldControl.tsx';
import {
  type ControlValue,
  collectionLabel,
  companionValues,
  displayValue,
  fieldLabel,
  fromControlValue,
  isEditable,
  type Renderer,
  toControlValue,
  visibleFields,
} from './fields.ts';
import { useRenderers } from './hooks.ts';
import { RecordConflictDialog } from './RecordConflictDialog.tsx';
import { RecordFormContext, RecordPageChildren, useRecordPage } from './record-page.tsx';

/** Per field, options for its control (Phase 1: a reference's `filter`; spec p1/11, finding 20). */
export type FieldControlOptions = Readonly<
  Record<string, { readonly filter?: Readonly<Record<string, string>> | undefined }>
>;

/** What a view host may do with a form (spec p2/29 `submitForm`, p2/41 drafts). Code only. */
export interface RecordFormControls {
  /** Takes the form's submit, resolved `true` once saved; returns its removal. */
  readonly bindSubmit?: ((submit: () => Promise<boolean>) => () => void) | undefined;
  /** Values typed before a close, shown again over the record's. */
  readonly draft?: Readonly<Record<string, unknown>> | undefined;
  readonly onDraft?: ((values: Readonly<Record<string, unknown>>) => void) | undefined;
}

export interface RecordFormProps {
  readonly collection: string;
  /** The record to edit; without it the form creates one. */
  readonly id?: string | undefined;
  /** The sibling routes; default the host route's (`RecordPageProvider`). */
  readonly routes?: RouteNames | undefined;
  readonly fieldControls?: FieldControlOptions | undefined;
  readonly controls?: RecordFormControls | undefined;
  /** The shell reads it: a route asking for its slot assignments (spec p2/34 R19). */
  readonly slots?: boolean | undefined;
  /** Replaces the flat fields: `kn.record-section` and `kn.record-control` (spec p2/34 R11). */
  readonly sections?: ReactNode;
}

/**
 * Create or edit a record (spec p1/11 → Record form): one `FieldControl` per editable field
 * (`form-fields`, `field-<name>`), client checks from the field definition, server errors at
 * their fields and the rest in a summary (`role="alert"`, linking to the fields), `save-button`
 * and `cancel-button`. Create `POST`s, edit `PATCH`es the changed fields with `If-Match`; `409`
 * `STALE_WRITE` opens `record-conflict-dialog`. A field the `sections` leave out keeps its value.
 * The definition's client rules (spec p2/26) are checked on submit: an `ERROR` shows at its field
 * or in the summary and sends nothing; a `WARNING`, also the server's, shows as a toast.
 */
export function RecordForm({ collection, id, routes, fieldControls, controls, sections }: RecordFormProps): ReactNode {
  const t = useT();
  const page = useRecordPage();
  const schema = useCollectionDefinition(collection);
  const record = useRecord(collection, id ?? '', { enabled: id !== undefined });
  const renderers = useRenderers();
  if (schema.isError || record.isError) {
    return (
      <Page testId="record-form">
        {schema.isError ? (
          <BlockError error={schema.error} onRetry={() => void schema.refetch()} what="collection" />
        ) : (
          <BlockError error={record.error} onRetry={() => void record.refetch()} what="record" />
        )}
      </Page>
    );
  }
  if (schema.data === undefined || (id !== undefined && record.data === undefined) || !renderers.ready) {
    return (
      <Page testId="record-form" aria-busy="true">
        <VisuallyHidden>{t('blocks.form.loading')}</VisuallyHidden>
        <Skeleton className="h-8 w-64" />
        <Skeleton className="h-64 w-full" />
      </Page>
    );
  }
  return (
    <RecordFormBody
      key={`${collection}:${id ?? ''}`}
      collection={collection}
      routes={routes ?? page.routes ?? NO_ROUTES}
      fieldControls={fieldControls ?? {}}
      controls={controls}
      sections={sections}
      schema={schema.data}
      loaded={id === undefined ? null : (record.data ?? null)}
      reload={async () => (await record.refetch()).data ?? null}
    />
  );
}

type FormValues = Record<string, ControlValue>;

const NO_ROUTES: Partial<RouteNames> = {};

interface BodyProps {
  readonly collection: string;
  readonly routes: Partial<RouteNames>;
  readonly fieldControls: FieldControlOptions;
  readonly controls: RecordFormControls | undefined;
  readonly sections: ReactNode;
  readonly schema: CollectionSchema;
  /** The record being edited, with its `ETag`; null on create. */
  readonly loaded: RecordWithEtag | null;
  readonly reload: () => Promise<RecordWithEtag | null>;
}

/** A field's entry of `dirtyFields`: `true`, or per part for a control with several inputs. */
function isDirty(entry: unknown): boolean {
  return entry === true || (typeof entry === 'object' && entry !== null && Object.values(entry).some(isDirty));
}

function controlId(name: string): string {
  return `record-field-${name}`;
}

function RecordFormBody({
  collection,
  routes,
  fieldControls,
  controls,
  sections,
  schema,
  loaded,
  reload,
}: BodyProps): ReactNode {
  const t = useT();
  const page = useRecordPage();
  const { navigation, permissions } = useBlocks();
  const { rendererOf, companionsOf, storageTypeOf } = useRenderers();
  const mode = loaded === null ? 'create' : 'update';
  const visible = useMemo(() => visibleFields(schema, permissions), [schema, permissions]);
  const fields = useMemo(
    () => visible.filter((field) => isEditable(field, schema, permissions, mode)),
    [visible, schema, permissions, mode],
  );
  const valuesOf = (current: RecordWithEtag | null): FormValues =>
    Object.fromEntries(
      fields.map((field) => [
        field.name,
        toControlValue(
          rendererOf(field),
          current === null ? field.default : fieldValue(current.record, field.name),
          companionValues(field, companionsOf(field), current?.record.attributes),
        ),
      ]),
    );
  const form = useForm<FormValues>({ defaultValues: valuesOf(loaded) });
  // A host's draft: what the user typed before a close, offered back on mount.
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per mounted form; the draft is only a starting point
  useEffect(() => {
    for (const field of fields) {
      const value = controls?.draft?.[field.name];
      if (value !== undefined) {
        form.setValue(field.name, value as ControlValue, { shouldDirty: true });
      }
    }
    if (controls?.onDraft === undefined) {
      return;
    }
    const subscription = form.watch((values) => {
      controls.onDraft?.(values);
    });
    return () => subscription.unsubscribe();
  }, []);
  const defaults = useMemo(
    () => Object.fromEntries(schema.fields.map((field) => [field.name, field.default])),
    [schema],
  );
  const recordValues = { ...defaults, ...loaded?.record.attributes, ...form.watch() };
  const create = useCreateRecord(collection);
  const update = useUpdateRecord(collection);
  const [summary, setSummary] = useState<readonly string[]>([]);
  const [failure, setFailure] = useState<unknown>(null);
  const [conflict, setConflict] = useState(false);
  const [reloading, setReloading] = useState(false);

  function check(field: CollectionSchemaField, renderer: Renderer, value: ControlValue): true | string {
    if (keepsBlank(field, value)) {
      return true;
    }
    const converted = fromControlValue(field, renderer, value, t, storageTypeOf(field));
    return converted.ok ? true : converted.error;
  }

  /** On an edit a blank write-only field keeps its stored value: it is neither checked nor sent. */
  function keepsBlank(field: CollectionSchemaField, value: ControlValue | undefined): boolean {
    return mode !== 'create' && field.writeOnly === true && (value === null || value === undefined || value === '');
  }

  /** The write of the form's values: references as relationships (`recordWrite`). */
  function writeOf(values: FormValues): RecordWrite {
    const dirty = form.formState.dirtyFields;
    const attributes: Record<string, unknown> = {};
    for (const field of fields) {
      const converted = fromControlValue(field, rendererOf(field), values[field.name] ?? null, t, storageTypeOf(field));
      if (!converted.ok) {
        continue;
      }
      // Create: an empty field is left out (the server applies its default). Edit: changed fields only.
      if (mode === 'create') {
        if (converted.value !== null) {
          attributes[field.name] = converted.value;
        }
        for (const [name, value] of Object.entries(converted.companions ?? {})) {
          if (value !== null) {
            attributes[name] = value;
          }
        }
      } else if (isDirty(dirty[field.name]) && !keepsBlank(field, values[field.name])) {
        attributes[field.name] = converted.value;
        Object.assign(attributes, converted.companions);
      }
    }
    return recordWrite(fields, attributes);
  }

  function showErrors(error: unknown): void {
    const kind = classifyError(error);
    if (kind === 'stale-write') {
      setConflict(true);
      return;
    }
    if (kind === 'read-only') {
      toast(isApiError(error) && error.detail !== null ? error.detail : t('blocks.error.title'), 'danger');
      return;
    }
    if ((kind === 'field-errors' || kind === 'unique-violation') && isApiError(error)) {
      const found = fieldErrors(error);
      const rest = [...found.summary];
      for (const [name, messages] of Object.entries(found.fields)) {
        if (fields.some((field) => field.name === name)) {
          form.setError(name, { type: 'server', message: messages.join(' ') });
        } else {
          rest.push(...messages);
        }
      }
      // A unique violation without a pointer names its field in `meta.field`.
      const named = error.errors[0]?.meta?.field;
      if (kind === 'unique-violation' && Object.keys(found.fields).length === 0 && typeof named === 'string') {
        if (fields.some((field) => field.name === named)) {
          form.setError(named, { type: 'server', message: error.detail ?? '' });
          rest.length = 0;
        }
      }
      setSummary(rest);
      return;
    }
    setFailure(error);
  }

  function afterSave(id: string): void {
    if (routes.detail !== undefined) {
      navigation.navigate(routes.detail, { collection, id });
    } else {
      toast(t('blocks.form.saved'), 'success');
    }
  }

  /** The record stage 8a will see: the loaded record merged with the form (spec p2/26). */
  function ruleValues(values: FormValues): Record<string, unknown> {
    const merged: Record<string, unknown> = {};
    for (const field of schema.fields) {
      merged[field.name] = loaded === null ? (field.default ?? null) : fieldValue(loaded.record, field.name);
    }
    for (const field of fields) {
      const converted = fromControlValue(field, rendererOf(field), values[field.name] ?? null, t, storageTypeOf(field));
      if (converted.ok) {
        merged[field.name] = converted.value;
      }
    }
    return merged;
  }

  /** Reports the client rules that fail: `null` when an `ERROR` holds the request, else the rules shown. */
  async function refusedByRules(values: FormValues): Promise<ReadonlySet<string> | null> {
    const failures = await failedClientRules({
      schema,
      values: ruleValues(values),
      create: loaded === null,
      storageTypeOf,
    });
    const refusals = failures.filter((failure) => failure.severity === 'ERROR');
    if (refusals.length > 0) {
      const rest: string[] = [];
      for (const { field, message } of refusals) {
        if (field !== null && fields.some((editable) => editable.name === field)) {
          form.setError(field, { type: 'rule', message });
        } else {
          rest.push(message);
        }
      }
      setSummary(rest);
      return null;
    }
    for (const { message } of failures) {
      toast(message);
    }
    return new Set(failures.map((failure) => failure.rule));
  }

  /** The server's warnings, but for those the client has shown. */
  function showWarnings(warnings: readonly { rule: string; message: string }[], shown: ReadonlySet<string>): void {
    for (const { rule, message } of warnings) {
      if (!shown.has(rule)) {
        toast(message);
      }
    }
  }

  const saved = useRef(false);
  const onSubmit = form.handleSubmit(async (values) => {
    setSummary([]);
    setFailure(null);
    const shown = await refusedByRules(values);
    if (shown === null) {
      return;
    }
    try {
      if (loaded === null) {
        const created = await create.mutateAsync(writeOf(values));
        saved.current = true;
        showWarnings(validationWarnings(created.data), shown);
        afterSave(created.data.data.id);
        return;
      }
      const write = writeOf(values);
      if (Object.keys(write.attributes).length > 0 || Object.keys(write.relationships ?? {}).length > 0) {
        const updated = await update.mutateAsync({ id: loaded.record.id, ...write, ifMatch: loaded.etag });
        showWarnings(updated.warnings ?? [], shown);
      }
      saved.current = true;
      afterSave(loaded.record.id);
    } catch (error) {
      showErrors(error);
    }
  });

  const submit = useRef(onSubmit);
  submit.current = onSubmit;
  const bindSubmit = controls?.bindSubmit;
  useEffect(
    () =>
      bindSubmit?.(async () => {
        saved.current = false;
        await submit.current();
        return saved.current;
      }),
    [bindSubmit],
  );

  async function reloadLatest(): Promise<void> {
    setReloading(true);
    try {
      const latest = await reload();
      form.reset(valuesOf(latest));
      setSummary([]);
      setFailure(null);
      setConflict(false);
    } finally {
      setReloading(false);
    }
  }

  const errors = form.formState.errors;
  const fieldProblems = fields.flatMap((field) => {
    const error = errors[field.name];
    const message = error?.message;
    if (typeof message !== 'string' || message === '') {
      return [];
    }
    // A client check names its field; a server detail may not.
    return [{ field, message: error?.type === 'server' ? `${fieldLabel(field)}: ${message}` : message }];
  });
  const showSummary = form.formState.submitCount > 0 && (fieldProblems.length > 0 || summary.length > 0);

  function focusField(event: MouseEvent<HTMLAnchorElement>, name: string): void {
    event.preventDefault();
    document.getElementById(controlId(name))?.focus();
  }

  function control(field: CollectionSchemaField): ReactNode {
    const renderer = rendererOf(field);
    return (
      <Controller
        key={field.name}
        control={form.control}
        name={field.name}
        rules={{ validate: (value) => check(field, renderer, value) }}
        render={({ field: input, fieldState }) => (
          <KeepsWhenBlank.Provider value={mode !== 'create'}>
            <FieldControl
              id={controlId(field.name)}
              field={field}
              recordValues={recordValues}
              value={input.value ?? null}
              onChange={input.onChange}
              onBlur={input.onBlur}
              error={fieldState.error?.message}
              filter={fieldControls[field.name]?.filter}
              disabled={form.formState.isSubmitting}
            />
          </KeepsWhenBlank.Provider>
        )}
      />
    );
  }

  const cancelRoute = loaded === null ? routes.list : routes.detail;
  return (
    <Page testId="record-form">
      <PageHeader
        title={
          loaded === null
            ? t('blocks.form.newTitle', { collection: collectionLabel(schema) })
            : t('blocks.form.editTitle', { name: displayValue(loaded.record, schema) })
        }
      />
      {failure === null ? null : (
        <ErrorMessage
          title={classifyError(failure) === 'busy' ? t('blocks.error.busy') : t('blocks.error.title')}
          detail={isApiError(failure) ? failure.detail : null}
          requestId={isApiError(failure) ? failure.requestId : null}
        />
      )}
      {showSummary ? (
        <div role="alert" className="flex flex-col gap-2 rounded-lg border border-danger p-4 text-fg text-sm">
          <p className="m-0 font-medium">{t('blocks.form.summary')}</p>
          <ul className="m-0 flex list-disc flex-col gap-1 pl-5">
            {fieldProblems.map(({ field, message }) => (
              <li key={field.name}>
                <a
                  href={`#${controlId(field.name)}`}
                  onClick={(event) => focusField(event, field.name)}
                  className="text-danger underline"
                >
                  {message}
                </a>
              </li>
            ))}
            {summary.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
        </div>
      ) : null}
      <form noValidate onSubmit={(event) => void onSubmit(event)} className="flex flex-col gap-4">
        <RecordFormContext.Provider
          value={{ schema, visible, editable: fields, record: loaded?.record ?? null, control }}
        >
          <RecordPageChildren>
            {sections === undefined ? (
              <div data-testid="form-fields" className="grid gap-3 sm:max-w-3xl">
                {fields.map(control)}
              </div>
            ) : (
              <div data-testid="form-fields" className="flex flex-col gap-4">
                {sections}
              </div>
            )}
            {page.sections}
          </RecordPageChildren>
        </RecordFormContext.Provider>
        <div className="flex gap-2">
          {schema.readOnly ? null : (
            <Button
              type="submit"
              testId="save-button"
              disabled={form.formState.isSubmitting}
              aria-busy={form.formState.isSubmitting || undefined}
            >
              {t('blocks.form.save')}
            </Button>
          )}
          {cancelRoute === undefined ? null : (
            <Button asChild variant="secondary" testId="cancel-button">
              <RouteLink
                route={cancelRoute}
                params={loaded === null ? { collection } : { collection, id: loaded.record.id }}
              >
                {t('blocks.form.cancel')}
              </RouteLink>
            </Button>
          )}
        </div>
      </form>
      <RecordConflictDialog
        open={conflict}
        busy={reloading}
        onKeepEditing={() => setConflict(false)}
        onReload={() => void reloadLatest()}
      />
    </Page>
  );
}
