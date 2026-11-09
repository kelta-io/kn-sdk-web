import type { CollectionSchemaField, FormulaEnvironmentFieldSchema } from '@kn/sdk';
import { type FieldTypeEntry, useApi, useCollectionDefinition } from '@kn/sdk/react';
import {
  Button,
  Checkbox,
  Combobox,
  type ComboboxOption,
  Field,
  type FieldAria,
  Input,
  Label,
  NativeSelect,
  Skeleton,
  Textarea,
  useT,
} from '@kn/ui';
import { type ReactNode, useState } from 'react';
import { useBlocks } from './context.tsx';
import { fieldLabel, type Renderer } from './fields.ts';
import { FormulaEditor } from './formula/FormulaEditor.tsx';
import { useRenderers } from './hooks.ts';
import { useTemplateKeys } from './templates.ts';

/** The part of JSON Schema and spec p2/08's `x-kn-*` vocabulary a generated form reads. */
export interface FormSchema {
  readonly type?: string | readonly string[];
  readonly title?: string;
  readonly description?: string;
  readonly enum?: readonly unknown[];
  readonly default?: unknown;
  readonly properties?: Readonly<Record<string, FormSchema>>;
  readonly required?: readonly string[];
  readonly items?: FormSchema;
  readonly 'x-kn-order'?: number;
  readonly 'x-kn-widget'?: string;
  readonly 'x-kn-ref'?: { readonly type: string };
  /** A `field-names` or `field-map` widget lists the fields of the collection this sibling member names. */
  readonly 'x-kn-collection-from'?: string;
  /** A `template-variables` widget lists the variables of the template this sibling member names. */
  readonly 'x-kn-template-from'?: string;
  readonly [keyword: string]: unknown;
}

/** One rendered field, for a host that wraps it (a binding toggle, an inline diagnostic). */
export interface FormField {
  /** The prop's name. */
  readonly name: string;
  /** The JSON pointer of the value, from the form's root. */
  readonly pointer: string;
  readonly schema: FormSchema;
  readonly label: string;
  readonly required: boolean;
  readonly value: unknown;
  /** Sets the value; `undefined` removes the key. */
  onChange(value: unknown): void;
  /** The generated control, with its label, description and error. */
  readonly control: ReactNode;
}

export interface JsonSchemaFormProps {
  readonly schema: FormSchema;
  readonly value: Readonly<Record<string, unknown>>;
  readonly onChange: (value: Readonly<Record<string, unknown>>) => void;
  /** Field errors by JSON pointer. */
  readonly errors?: Readonly<Record<string, string>> | undefined;
  /** Prefixes every control id, so two forms can share a page. */
  readonly idPrefix: string;
  readonly disabled?: boolean | undefined;
  readonly renderField?: ((field: FormField) => ReactNode) | undefined;
  /** What a `formula.boolean` widget checks against: the collection the formula runs on. */
  readonly formula?: FormulaContext | undefined;
  /**
   * The collection whose fields a `field-names` or `field-map` widget lists (a trigger config
   * form: the trigger's collection). A widget with `x-kn-collection-from` reads its sibling instead.
   */
  readonly collection?: string | undefined;
}

export interface FormulaContext {
  readonly collectionId?: string | undefined;
  readonly fieldSchema: FormulaEnvironmentFieldSchema;
}

const NO_FIELDS: FormulaContext = { fieldSchema: {} };

interface Context
  extends Pick<JsonSchemaFormProps, 'errors' | 'idPrefix' | 'disabled' | 'renderField' | 'formula' | 'collection'> {
  /** The template key a `template-variables` widget reads: its `x-kn-template-from` sibling's plain value. */
  readonly template?: string | undefined;
}

const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const typeOf = (schema: FormSchema): string | undefined =>
  Array.isArray(schema.type) ? schema.type.find((type) => type !== 'null') : (schema.type as string | undefined);

const escaped = (name: string): string => name.replaceAll('~', '~0').replaceAll('/', '~1');

/** `x-kn-order` first, then by name: a stable order that needs no order on every prop. */
function ordered(schema: FormSchema): readonly (readonly [string, FormSchema])[] {
  return Object.entries(schema.properties ?? {}).sort(
    ([a, left], [b, right]) =>
      (left['x-kn-order'] ?? Number.MAX_SAFE_INTEGER) - (right['x-kn-order'] ?? Number.MAX_SAFE_INTEGER) ||
      (a < b ? -1 : 1),
  );
}

/** The default as a hint: shown, never written (spec p2/35 R5). */
const hint = (schema: FormSchema): string | undefined =>
  schema.default === undefined || isRecord(schema.default) ? undefined : String(schema.default);

function RefControl({
  schema,
  value,
  onChange,
  aria,
  disabled,
}: {
  readonly schema: FormSchema;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly aria: FieldAria;
  readonly disabled: boolean;
}): ReactNode {
  const api = useApi();
  const type = schema['x-kn-ref']?.type ?? '';
  const search = async (query: string, signal: AbortSignal): Promise<readonly ComboboxOption[]> => {
    const reply = await api.get<{ data: { attributes: Record<string, unknown> }[] }>(
      `/api/${encodeURIComponent(type)}?page[size]=50`,
      { signal },
    );
    const needle = query.toLowerCase();
    return reply.data.data
      .map(({ attributes }) => String(attributes.name ?? attributes.key ?? ''))
      .filter((key) => key !== '' && key.toLowerCase().includes(needle))
      .map((key) => ({ value: key, label: key }));
  };
  return (
    <Combobox
      {...aria}
      value={typeof value === 'string' ? value : null}
      selectedLabel={typeof value === 'string' ? value : null}
      search={search}
      onChange={(next) => onChange(next ?? undefined)}
      disabled={disabled}
    />
  );
}

/** A value with no form of its own, as JSON text. Text that does not parse stays, with an error. */
function JsonControl({
  value,
  onChange,
  aria,
  disabled,
  invalid,
}: {
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly aria: FieldAria;
  readonly disabled: boolean;
  readonly invalid: (bad: boolean) => void;
}): ReactNode {
  const [text, setText] = useState(value === undefined ? '' : JSON.stringify(value, null, 2));
  return (
    <Textarea
      {...aria}
      value={text}
      disabled={disabled}
      onChange={(event) => {
        const next = event.target.value;
        setText(next);
        if (next.trim() === '') {
          invalid(false);
          onChange(undefined);
          return;
        }
        try {
          const parsed: unknown = JSON.parse(next);
          invalid(false);
          onChange(parsed);
        } catch {
          invalid(true);
        }
      }}
    />
  );
}

function ScalarControl({
  schema,
  value,
  onChange,
  aria,
  disabled,
  invalid,
  formula,
}: {
  readonly schema: FormSchema;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly aria: FieldAria;
  readonly disabled: boolean;
  readonly invalid: (bad: boolean) => void;
  readonly formula: FormulaContext | undefined;
}): ReactNode {
  const t = useT();
  const type = typeOf(schema);
  if (schema['x-kn-widget'] === 'formula.boolean') {
    const { collectionId, fieldSchema } = formula ?? NO_FIELDS;
    return (
      <FormulaEditor
        {...(collectionId === undefined ? {} : { collectionId })}
        value={{ expression: typeof value === 'string' ? value : '', returnType: 'BOOLEAN' }}
        onChange={(next) => onChange(next.expression === '' ? undefined : next.expression)}
        fieldSchema={fieldSchema}
        returnTypeFixed
        disabled={disabled}
      />
    );
  }
  if (schema['x-kn-ref'] !== undefined) {
    return <RefControl schema={schema} value={value} onChange={onChange} aria={aria} disabled={disabled} />;
  }
  if (schema.enum !== undefined) {
    return (
      <NativeSelect
        {...aria}
        value={value === undefined ? '' : String(value)}
        disabled={disabled}
        onChange={(event) => {
          const chosen = schema.enum?.find((option) => String(option) === event.target.value);
          onChange(chosen);
        }}
      >
        <option value="">{hint(schema) ?? t('blocks.schemaForm.none')}</option>
        {schema.enum.map((option) => (
          <option key={String(option)} value={String(option)}>
            {String(option)}
          </option>
        ))}
      </NativeSelect>
    );
  }
  if (type === 'boolean') {
    return (
      <Checkbox
        {...aria}
        checked={value === true}
        disabled={disabled}
        onCheckedChange={(checked) => onChange(checked === true)}
      />
    );
  }
  if (type === 'number' || type === 'integer') {
    return (
      <Input
        {...aria}
        type="number"
        value={typeof value === 'number' ? String(value) : ''}
        placeholder={hint(schema)}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value === '' ? undefined : Number(event.target.value))}
      />
    );
  }
  if (type === 'string') {
    const shared = {
      ...aria,
      value: typeof value === 'string' ? value : '',
      placeholder: hint(schema),
      disabled,
    };
    return schema['x-kn-widget'] === 'textarea' ? (
      <Textarea
        {...shared}
        onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
      />
    ) : (
      <Input {...shared} onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)} />
    );
  }
  return <JsonControl value={value} onChange={onChange} aria={aria} disabled={disabled} invalid={invalid} />;
}

/** The widgets that list the context collection's fields (spec p3/13 C10). */
type FieldsWidget = 'field-names' | 'field-map';

const isFieldsWidget = (widget: unknown): widget is FieldsWidget => widget === 'field-names' || widget === 'field-map';

/** The name a sibling holds: only a plain, non-empty string; a dynamic `.$` value names none. */
function siblingName(siblings: Readonly<Record<string, unknown>>, from: string): string | undefined {
  const named = Object.hasOwn(siblings, from) ? siblings[from] : undefined;
  return typeof named === 'string' && named !== '' ? named : undefined;
}

/** Fields a `field-map` may write: none the server maintains, computes or keeps read-only. */
const writable = (field: CollectionSchemaField): boolean =>
  !field.systemMaintained && field.computed !== true && field.readOnly !== true;

/** The generated control of one `field-map` entry, by the field type's renderer. */
function entrySchema(
  field: CollectionSchemaField,
  renderer: Renderer,
  storage: FieldTypeEntry['storageType'],
): FormSchema {
  switch (renderer) {
    case 'checkbox':
      return { type: 'boolean' };
    case 'integer':
      return { type: 'integer' };
    case 'number':
    case 'percent':
      return storage === 'decimal' ? { type: 'string' } : { type: 'number' };
    case 'picklist': {
      const values = field.picklist?.values?.map((option) => option.value);
      return values === undefined || field.picklist?.restricted === false
        ? { type: 'string' }
        : { type: 'string', enum: values };
    }
    case 'textarea':
    case 'rich_text':
      return { type: 'string', 'x-kn-widget': 'textarea' };
    case 'multi_picklist':
    case 'json':
    case 'currency':
    case 'geolocation':
      return {};
    default:
      return { type: 'string' };
  }
}

/** A group of controls labelled by its `Field`'s label. */
function groupAria(aria: FieldAria): Readonly<Record<string, string | true>> {
  return {
    id: aria.id,
    'aria-labelledby': `${aria.id}-label`,
    ...(aria['aria-describedby'] === undefined ? {} : { 'aria-describedby': aria['aria-describedby'] }),
    ...(aria['aria-invalid'] === undefined ? {} : { 'aria-invalid': true }),
  };
}

/** `field-names`: a checkbox per field, in definition order; a chosen name the collection lacks stays, to be removed. */
function FieldNamesControl({
  fields,
  value,
  onChange,
  aria,
  disabled,
}: {
  readonly fields: readonly CollectionSchemaField[];
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly aria: FieldAria;
  readonly disabled: boolean;
}): ReactNode {
  const chosen = Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : [];
  const options = [
    ...fields.map((field) => ({ name: field.name, label: fieldLabel(field) })),
    ...chosen.filter((name) => !fields.some((field) => field.name === name)).map((name) => ({ name, label: name })),
  ];
  const toggle = (name: string, on: boolean) => {
    const next = options
      .map((option) => option.name)
      .filter((option) => (option === name ? on : chosen.includes(option)));
    onChange(next.length === 0 ? undefined : next);
  };
  return (
    <fieldset {...groupAria(aria)} className="m-0 grid min-w-0 gap-1 border-0 p-0">
      {options.map((option) => {
        const id = `${aria.id}-${option.name}`;
        return (
          <div key={option.name} className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={chosen.includes(option.name)}
              disabled={disabled}
              onCheckedChange={(checked) => toggle(option.name, checked === true)}
            />
            <Label htmlFor={id} className="font-normal">
              {option.label}
            </Label>
          </div>
        );
      })}
    </fieldset>
  );
}

/** One `field-map` entry: its field's control, and remove. Emptying the value keeps the key, as `null`. */
function FieldMapEntry({
  id,
  label,
  schema,
  value,
  onChange,
  onRemove,
  disabled,
}: {
  readonly id: string;
  readonly label: string;
  readonly schema: FormSchema;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly onRemove: () => void;
  readonly disabled: boolean;
}): ReactNode {
  const t = useT();
  const [unparsed, setUnparsed] = useState(false);
  return (
    <div className="flex items-end gap-2">
      <Field
        id={id}
        label={label}
        error={unparsed ? t('blocks.schemaForm.invalidJson') : undefined}
        className="min-w-0 flex-1"
      >
        {(aria) => (
          <ScalarControl
            schema={schema}
            value={value}
            onChange={(next) => onChange(next === undefined ? null : next)}
            aria={aria}
            disabled={disabled}
            invalid={setUnparsed}
            formula={undefined}
          />
        )}
      </Field>
      <Button variant="secondary" size="sm" disabled={disabled} onClick={onRemove}>
        {t('blocks.schemaForm.remove', { label })}
      </Button>
    </div>
  );
}

/** `field-map`: an object keyed by field names; add a field the map lacks, edit or remove an entry. */
function FieldMapControl({
  label,
  fields,
  value,
  onChange,
  aria,
  disabled,
}: {
  readonly label: string;
  readonly fields: readonly CollectionSchemaField[];
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly aria: FieldAria;
  readonly disabled: boolean;
}): ReactNode {
  const t = useT();
  const { rendererOf, storageTypeOf } = useRenderers();
  const entries = isRecord(value) ? value : {};
  const set = (next: Readonly<Record<string, unknown>>) => onChange(Object.keys(next).length === 0 ? undefined : next);
  const absent = fields.filter((field) => writable(field) && !Object.hasOwn(entries, field.name));
  return (
    <fieldset {...groupAria(aria)} className="m-0 grid min-w-0 gap-2 border-0 p-0">
      {Object.entries(entries).map(([name, entry]) => {
        const field = fields.find((candidate) => candidate.name === name);
        const entryLabel = field === undefined ? name : fieldLabel(field);
        return (
          <FieldMapEntry
            key={name}
            id={`${aria.id}-${name}`}
            label={entryLabel}
            schema={field === undefined ? {} : entrySchema(field, rendererOf(field), storageTypeOf(field))}
            value={entry}
            disabled={disabled}
            onChange={(next) => set({ ...entries, [name]: next })}
            onRemove={() => {
              const { [name]: _removed, ...rest } = entries;
              set(rest);
            }}
          />
        );
      })}
      {absent.length === 0 ? null : (
        <NativeSelect
          aria-label={t('blocks.schemaForm.addField', { label })}
          value=""
          disabled={disabled}
          onChange={(event) => {
            const field = absent.find((candidate) => candidate.name === event.target.value);
            if (field !== undefined) {
              set({ ...entries, [field.name]: rendererOf(field) === 'checkbox' ? false : null });
            }
          }}
        >
          <option value="">{t('blocks.schemaForm.chooseField')}</option>
          {absent.map((field) => (
            <option key={field.name} value={field.name}>
              {fieldLabel(field)}
            </option>
          ))}
        </NativeSelect>
      )}
    </fieldset>
  );
}

/**
 * A `field-names` or `field-map` value over the context collection's fields. Without a collection,
 * or when its definition cannot be read, the value is JSON text and the field says why.
 */
function CollectionFieldsField({
  widget,
  id,
  label,
  schema,
  required,
  error,
  value,
  onChange,
  collection,
  disabled,
}: {
  readonly widget: FieldsWidget;
  readonly id: string;
  readonly label: string;
  readonly schema: FormSchema;
  readonly required: boolean;
  readonly error: string | undefined;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly collection: string | undefined;
  readonly disabled: boolean;
}): ReactNode {
  const t = useT();
  const [unparsed, setUnparsed] = useState(false);
  const definition = useCollectionDefinition(collection ?? '', { enabled: collection !== undefined });
  const { ready } = useRenderers();
  const fields = collection === undefined ? undefined : definition.data?.fields;
  const note =
    collection === undefined
      ? t('blocks.schemaForm.noCollection')
      : definition.isError
        ? t('blocks.schemaForm.fieldsUnavailable', { collection })
        : undefined;
  const description = [schema.description, note].filter((part) => part !== undefined && part !== '').join(' ');
  const loading = collection !== undefined && (definition.isPending || (widget === 'field-map' && !ready));
  return (
    <Field
      id={id}
      label={label}
      description={description === '' ? undefined : description}
      required={required}
      error={unparsed ? t('blocks.schemaForm.invalidJson') : error}
    >
      {(aria) =>
        loading ? (
          <Skeleton className="h-9 w-full" />
        ) : fields === undefined ? (
          <JsonControl value={value} onChange={onChange} aria={aria} disabled={disabled} invalid={setUnparsed} />
        ) : widget === 'field-names' ? (
          <FieldNamesControl fields={fields} value={value} onChange={onChange} aria={aria} disabled={disabled} />
        ) : (
          <FieldMapControl
            label={label}
            fields={fields}
            value={value}
            onChange={onChange}
            aria={aria}
            disabled={disabled}
          />
        )
      }
    </Field>
  );
}

/** The message-templates config collection the template widgets read (kn-dev spec p2/07). */
const TEMPLATES = 'message-templates';

/**
 * `template-key` (kn-dev spec p3/10 C15): one option per template key, labelled with the name of
 * the variant the tenant's default locale chooses, and a link that opens a new template in a new
 * tab; the keys are read again when the window is focused. A key the tenant lacks stays, so the
 * author sees it. When the templates cannot be read, the key is plain text and the field says why.
 */
function TemplateKeyField({
  id,
  label,
  schema,
  required,
  error,
  value,
  onChange,
  disabled,
}: {
  readonly id: string;
  readonly label: string;
  readonly schema: FormSchema;
  readonly required: boolean;
  readonly error: string | undefined;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly disabled: boolean;
}): ReactNode {
  const t = useT();
  const { navigation } = useBlocks();
  const templates = useTemplateKeys(true);
  const keys = templates.data;
  const chosen = typeof value === 'string' ? value : '';
  const note = templates.isError ? t('blocks.schemaForm.templateKeysUnavailable') : undefined;
  const description = [schema.description, note].filter((part) => part !== undefined && part !== '').join(' ');
  return (
    <Field
      id={id}
      label={label}
      description={description === '' ? undefined : description}
      required={required}
      error={error}
    >
      {(aria) =>
        templates.isPending ? (
          <Skeleton className="h-9 w-full" />
        ) : keys === undefined ? (
          <Input
            {...aria}
            value={chosen}
            disabled={disabled}
            onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
          />
        ) : (
          <div className="flex items-center gap-2">
            <NativeSelect
              {...aria}
              className="min-w-0 flex-1"
              value={chosen}
              disabled={disabled}
              onChange={(event) => onChange(event.target.value === '' ? undefined : event.target.value)}
            >
              <option value="">{t('blocks.schemaForm.chooseTemplate')}</option>
              {chosen !== '' && !keys.has(chosen) ? <option value={chosen}>{chosen}</option> : null}
              {[...keys].map(([key, variant]) => (
                <option key={key} value={key}>
                  {variant === undefined || variant.name === '' ? key : variant.name}
                </option>
              ))}
            </NativeSelect>
            <Button asChild variant="secondary" size="sm">
              <a
                href={navigation.href('core.config.new', { collection: TEMPLATES })}
                target="_blank"
                rel="noopener noreferrer"
              >
                {t('blocks.schemaForm.newTemplate')}
              </a>
            </Button>
          </div>
        )
      }
    </Field>
  );
}

/**
 * `template-variables` (kn-dev spec p3/10 C15): one generated field per variable of the variant the
 * default locale chooses for the key its `x-kn-template-from` sibling names, with that variant's
 * schema and `required`; a host's `renderField` wraps each. A dynamic or absent key, a key without
 * such a variant, or templates that cannot be read leave the variables as a JSON object editor,
 * and the field says why.
 */
function TemplateVariablesField({
  label,
  schema,
  required,
  value,
  onChange,
  pointer,
  context,
}: {
  readonly label: string;
  readonly schema: FormSchema;
  readonly required: boolean;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly pointer: string;
  readonly context: Context;
}): ReactNode {
  const t = useT();
  const [unparsed, setUnparsed] = useState(false);
  const key = context.template;
  const templates = useTemplateKeys(key !== undefined);
  const variables = key === undefined ? undefined : templates.data?.get(key)?.variables;
  const id = `${context.idPrefix}${pointer.replaceAll('/', '-')}`;
  if (isRecord(variables)) {
    const variant = variables as FormSchema;
    return (
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{label}</legend>
        {Object.keys(variant.properties ?? {}).length === 0 ? (
          <p className="text-sm text-muted-fg">{t('blocks.schemaForm.noVariables', { key: key ?? '' })}</p>
        ) : (
          <Fields
            schema={variant}
            value={isRecord(value) ? value : {}}
            pointer={pointer}
            context={{ ...context, template: undefined }}
            onChange={(next) => onChange(Object.keys(next).length === 0 ? undefined : next)}
          />
        )}
      </fieldset>
    );
  }
  const note =
    key === undefined
      ? t('blocks.schemaForm.noTemplate')
      : templates.isError
        ? t('blocks.schemaForm.templateVariablesUnavailable')
        : templates.isPending
          ? undefined
          : t('blocks.schemaForm.noVariant', { key });
  const description = [schema.description, note].filter((part) => part !== undefined && part !== '').join(' ');
  return (
    <Field
      id={id}
      label={label}
      description={description === '' ? undefined : description}
      required={required}
      error={unparsed ? t('blocks.schemaForm.invalidJson') : context.errors?.[pointer]}
    >
      {(aria) =>
        key !== undefined && templates.isPending ? (
          <Skeleton className="h-9 w-full" />
        ) : (
          <JsonControl
            value={value}
            onChange={onChange}
            aria={aria}
            disabled={context.disabled === true}
            invalid={setUnparsed}
          />
        )
      }
    </Field>
  );
}

function ArrayControl({
  label,
  schema,
  value,
  onChange,
  pointer,
  context,
}: {
  readonly label: string;
  readonly schema: FormSchema;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly pointer: string;
  readonly context: Context;
}): ReactNode {
  const t = useT();
  const items = Array.isArray(value) ? (value as readonly unknown[]) : [];
  const item = schema.items ?? {};
  const set = (next: readonly unknown[]) => onChange(next.length === 0 ? undefined : next);
  return (
    <fieldset className="grid gap-2">
      <legend className="text-sm font-medium">{label}</legend>
      {items.map((entry, index) => {
        const at = `${pointer}/${index}`;
        const itemLabel = `${label} ${index + 1}`;
        return (
          // Items have no identity of their own; a row's place is what the error pointer names.
          // biome-ignore lint/suspicious/noArrayIndexKey: see above.
          <div key={index} className="grid gap-1">
            <ValueField
              name={String(index)}
              label={itemLabel}
              schema={item}
              required={false}
              value={entry}
              pointer={at}
              context={{ ...context, renderField: undefined }}
              onChange={(next) => set(items.map((old, place) => (place === index ? next : old)))}
            />
            <Button
              variant="secondary"
              size="sm"
              disabled={context.disabled}
              onClick={() => set(items.filter((_, place) => place !== index))}
            >
              {t('blocks.schemaForm.remove', { label: itemLabel })}
            </Button>
          </div>
        );
      })}
      <Button
        variant="secondary"
        size="sm"
        disabled={context.disabled}
        onClick={() => set([...items, typeOf(item) === 'object' ? {} : ''])}
      >
        {t('blocks.schemaForm.add', { label })}
      </Button>
    </fieldset>
  );
}

function ValueField({
  name,
  label,
  schema,
  required,
  value,
  onChange,
  pointer,
  context,
}: {
  readonly name: string;
  readonly label: string;
  readonly schema: FormSchema;
  readonly required: boolean;
  readonly value: unknown;
  readonly onChange: (value: unknown) => void;
  readonly pointer: string;
  readonly context: Context;
}): ReactNode {
  const t = useT();
  const [unparsed, setUnparsed] = useState(false);
  const type = typeOf(schema);
  const disabled = context.disabled === true;
  const widget = schema['x-kn-widget'];
  let control: ReactNode;
  if (widget === 'template-key') {
    control = (
      <TemplateKeyField
        id={`${context.idPrefix}${pointer.replaceAll('/', '-')}`}
        label={label}
        schema={schema}
        required={required}
        error={context.errors?.[pointer]}
        value={value}
        onChange={onChange}
        disabled={disabled}
      />
    );
  } else if (widget === 'template-variables') {
    control = (
      <TemplateVariablesField
        label={label}
        schema={schema}
        required={required}
        value={value}
        onChange={onChange}
        pointer={pointer}
        context={context}
      />
    );
  } else if (isFieldsWidget(widget)) {
    control = (
      <CollectionFieldsField
        widget={widget}
        id={`${context.idPrefix}${pointer.replaceAll('/', '-')}`}
        label={label}
        schema={schema}
        required={required}
        error={context.errors?.[pointer]}
        value={value}
        onChange={onChange}
        collection={context.collection}
        disabled={disabled}
      />
    );
  } else if (type === 'object' && schema.properties !== undefined) {
    control = (
      <fieldset className="grid gap-2">
        <legend className="text-sm font-medium">{label}</legend>
        <Fields
          schema={schema}
          value={isRecord(value) ? value : {}}
          pointer={pointer}
          context={context}
          onChange={(next) => onChange(Object.keys(next).length === 0 ? undefined : next)}
        />
      </fieldset>
    );
  } else if (type === 'array') {
    control = (
      <ArrayControl
        label={label}
        schema={schema}
        value={value}
        onChange={onChange}
        pointer={pointer}
        context={context}
      />
    );
  } else {
    control = (
      <Field
        id={`${context.idPrefix}${pointer.replaceAll('/', '-')}`}
        label={label}
        description={schema.description}
        required={required}
        error={unparsed ? t('blocks.schemaForm.invalidJson') : context.errors?.[pointer]}
      >
        {(aria) => (
          <ScalarControl
            schema={schema}
            value={value}
            onChange={onChange}
            aria={aria}
            disabled={disabled}
            invalid={setUnparsed}
            formula={context.formula}
          />
        )}
      </Field>
    );
  }
  return context.renderField === undefined
    ? control
    : context.renderField({ name, pointer, schema, label, required, value, onChange, control });
}

/** A property's context: the collection and template its `x-kn-*-from` siblings name. */
function withSiblings(context: Context, property: FormSchema, siblings: Readonly<Record<string, unknown>>): Context {
  const collection = property['x-kn-collection-from'];
  const template = property['x-kn-template-from'];
  return {
    ...context,
    ...(typeof collection === 'string' ? { collection: siblingName(siblings, collection) } : {}),
    ...(typeof template === 'string' ? { template: siblingName(siblings, template) } : {}),
  };
}

function Fields({
  schema,
  value,
  onChange,
  pointer,
  context,
}: {
  readonly schema: FormSchema;
  readonly value: Readonly<Record<string, unknown>>;
  readonly onChange: (value: Readonly<Record<string, unknown>>) => void;
  readonly pointer: string;
  readonly context: Context;
}): ReactNode {
  return ordered(schema).map(([name, property]) => {
    return (
      <ValueField
        key={name}
        name={name}
        label={property.title ?? name}
        schema={property}
        required={schema.required?.includes(name) === true}
        value={Object.hasOwn(value, name) ? value[name] : undefined}
        pointer={`${pointer}/${escaped(name)}`}
        context={withSiblings(context, property, value)}
        onChange={(next) => {
          const { [name]: _old, ...rest } = value;
          onChange(next === undefined ? rest : { ...rest, [name]: next });
        }}
      />
    );
  });
}

/**
 * A form generated from a JSON Schema and p2/08's `x-kn-*` vocabulary (spec p2/19 R3, p2/35 R5):
 * `x-kn-order`, `x-kn-widget` (`textarea`, `formula.boolean`, and spec p3/13 C10's `field-names`, a
 * string array of the context collection's field names, and `field-map`, an object keyed by them
 * with one generated control per field), spec p3/10 C15's `template-key`, a select of the tenant's
 * template keys, and `template-variables`, one field per variable of the template its
 * `x-kn-template-from` sibling names), `x-kn-ref` pickers by natural key, nested objects and
 * lists. The context collection is `collection`, or the plain string value of the sibling member a
 * widget's `x-kn-collection-from` names; without one the widget is JSON text. A
 * required value is marked; a default is shown, not written; an emptied value removes its key.
 * The server's validator stays the authority: the form holds no rule of its own, and shows
 * `errors` at their pointers.
 */
export function JsonSchemaForm({
  schema,
  value,
  onChange,
  errors,
  idPrefix,
  disabled,
  renderField,
  formula,
  collection,
}: JsonSchemaFormProps): ReactNode {
  return (
    <div className="grid gap-3">
      <Fields
        schema={schema}
        value={value}
        onChange={onChange}
        pointer=""
        context={{ errors, idPrefix, disabled, renderField, formula, collection }}
      />
    </div>
  );
}
