import {
  type CollectionSchemaField,
  type FormulaDiagnostic,
  filterParam,
  type JsonApiListDocument,
  type QueryPair,
  recordPath,
} from '@kn/sdk';
import { useApi, useCollectionDefinition, useRecord } from '@kn/sdk/react';
import {
  Checkbox,
  Combobox,
  type ComboboxOption,
  Field,
  type FieldAria,
  Input,
  Skeleton,
  Textarea,
  useT,
} from '@kn/ui';
import {
  createContext,
  type FocusEvent,
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useContext,
  useEffect,
} from 'react';
import { FieldValue } from './FieldValue.tsx';
import {
  AMOUNT,
  type ControlParts,
  type ControlValue,
  collectionLabel,
  displayValue,
  fieldLabel,
  isControlParts,
  type Renderer,
  toControlValue,
} from './fields.ts';
import { useRenderers } from './hooks.ts';
import { PicklistControl } from './PicklistControl.tsx';

// Lexical loads only where a rich-text field is edited.
const RichTextEditor = lazy(async () => ({ default: (await import('./RichTextEditor.tsx')).RichTextEditor }));

/** Set by an edit form: a blank `writeOnly` field keeps its stored value (spec p2/21 R12). */
export const KeepsWhenBlank = createContext(false);

export interface FieldControlProps {
  /** Current record values, used by metadata dependency whitelists. */
  readonly recordValues?: Readonly<Record<string, unknown>> | undefined;
  readonly field: CollectionSchemaField;
  /**
   * The control's value (`toControlValue`): text, a boolean for a checkbox, an id or null for a
   * reference, parts for `currency` (the amount and each companion) and `geolocation`.
   */
  readonly value: ControlValue;
  readonly diagnostic?: FormulaDiagnostic | undefined;
  readonly onChange: (value: ControlValue) => void;
  readonly onBlur?: (() => void) | undefined;
  /** The control's id; the label, description and error point at it. */
  readonly id: string;
  readonly error?: string | null | undefined;
  /** A reference's `fieldControls.<field>.filter`: `eq` filters on the target (spec p1/11, finding 20). */
  readonly filter?: Readonly<Record<string, string>> | undefined;
  readonly disabled?: boolean | undefined;
  /** Moves focus to the control when it mounts (inline edit). */
  readonly focusOnMount?: boolean | undefined;
}

/** How many options a reference search asks for. */
const REFERENCE_OPTIONS = 10;

/**
 * A field's control, by its type's renderer key (spec p1/11 → Field controls and values; spec
 * p2/05 → UI contract), with its visible label, its description and its error tied by
 * `aria-describedby`. The control carries the test id `field-<name>`; a control with several
 * inputs gives the others `field-<name>-<part>` (a currency's companion suffix, a geolocation's
 * `latitude` and `longitude`). Keyboard: native inputs; a reference is a combobox (arrows, Enter,
 * Escape); rich text is a multi-line editor with a toolbar.
 */
export function FieldControl({
  field,
  recordValues = {},
  value,
  diagnostic,
  onChange,
  onBlur,
  id,
  error,
  filter,
  disabled = false,
  focusOnMount = false,
}: FieldControlProps): ReactNode {
  const { ready, rendererOf } = useRenderers();
  const renderer = rendererOf(field);
  const keepsWhenBlank = useContext(KeepsWhenBlank) && field.writeOnly === true;
  useEffect(() => {
    if (focusOnMount && ready && !field.computed && !field.readOnly) {
      document.getElementById(id)?.focus();
    }
  }, [focusOnMount, ready, id, field.computed, field.readOnly]);
  if (field.computed) {
    return (
      <Field id={id} label={fieldLabel(field)} description={field.description} error={error}>
        {(aria) => (
          <fieldset
            className="m-0 min-w-0 border-0 p-0"
            id={aria.id}
            aria-describedby={aria['aria-describedby']}
            aria-labelledby={`${aria.id}-label`}
          >
            <FieldValue field={field} value={value} diagnostic={diagnostic} testId={`field-${field.name}`} />
          </fieldset>
        )}
      </Field>
    );
  }
  if (!ready) {
    // The control's kind comes from the field-types catalog; no wrong control flashes first.
    return <Skeleton className="h-9 w-full" />;
  }
  return (
    <Field
      id={id}
      label={fieldLabel(field)}
      description={field.description}
      error={error}
      required={field.required && renderer !== 'checkbox' && !keepsWhenBlank}
    >
      {(aria) => (
        <Control
          aria={aria}
          keepsWhenBlank={keepsWhenBlank}
          recordValues={recordValues}
          renderer={renderer}
          field={field}
          value={value}
          onChange={(next) => {
            if (!field.readOnly) onChange(next);
          }}
          onBlur={onBlur}
          filter={filter}
          disabled={disabled || field.readOnly === true}
        />
      )}
    </Field>
  );
}

interface ControlProps {
  readonly recordValues: Readonly<Record<string, unknown>>;
  readonly aria: FieldAria;
  readonly renderer: Renderer;
  readonly field: CollectionSchemaField;
  readonly value: ControlValue;
  readonly onChange: (value: ControlValue) => void;
  readonly onBlur: (() => void) | undefined;
  readonly filter: Readonly<Record<string, string>> | undefined;
  readonly disabled: boolean;
  readonly keepsWhenBlank: boolean;
}

/** The renderers whose value is text, so a `writeOnly` field of one takes a masked input. */
const MASKABLE: readonly Renderer[] = [
  'text',
  'textarea',
  'json',
  'email',
  'phone',
  'url',
  'integer',
  'number',
  'percent',
  'date',
  'datetime',
];

function Control({
  aria,
  keepsWhenBlank,
  renderer,
  field,
  recordValues,
  value,
  onChange,
  onBlur,
  filter,
  disabled,
}: ControlProps): ReactNode {
  const testId = `field-${field.name}`;
  const t = useT();
  const { storageTypeOf } = useRenderers();
  const decimal = storageTypeOf(field) === 'decimal';
  const text = typeof value === 'string' ? value : '';
  const blur = onBlur === undefined ? {} : { onBlur };
  if (field.writeOnly === true && MASKABLE.includes(renderer)) {
    return (
      <Input
        {...aria}
        {...blur}
        testId={testId}
        type="password"
        autoComplete="new-password"
        placeholder={keepsWhenBlank ? t('blocks.form.keepBlank') : undefined}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        disabled={disabled}
      />
    );
  }
  switch (renderer) {
    case 'picklist':
    case 'multi_picklist':
      return (
        <PicklistControl
          field={field}
          aria={aria}
          value={value}
          many={renderer === 'multi_picklist'}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
          recordValues={recordValues}
        />
      );
    case 'currency':
    case 'geolocation':
      return (
        <PartsControl
          aria={aria}
          renderer={renderer}
          field={field}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          disabled={disabled}
        />
      );
    case 'rich_text':
      return (
        <Suspense fallback={<Skeleton className="h-32 w-full" />}>
          <RichTextEditor
            aria={aria}
            value={text}
            onChange={onChange}
            onBlur={onBlur}
            disabled={disabled}
            testId={testId}
          />
        </Suspense>
      );
    case 'checkbox':
      return (
        <Checkbox
          {...aria}
          {...blur}
          testId={testId}
          checked={value === true}
          onCheckedChange={(checked) => onChange(checked === true)}
          disabled={disabled}
        />
      );
    case 'textarea':
    case 'json':
      return (
        <Textarea
          {...aria}
          {...blur}
          testId={testId}
          rows={renderer === 'json' ? 6 : 4}
          spellCheck={renderer !== 'json'}
          className={renderer === 'json' ? 'font-mono text-xs' : undefined}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
      );
    case 'reference':
      return (
        <ReferenceControl
          aria={aria}
          field={field}
          value={typeof value === 'string' ? value : null}
          onChange={onChange}
          onBlur={onBlur}
          filter={filter}
          disabled={disabled}
        />
      );
    default:
      return (
        <Input
          {...aria}
          {...blur}
          testId={testId}
          {...(decimal && ['number', 'percent', 'integer'].includes(renderer)
            ? { type: 'text', inputMode: 'decimal' as const }
            : inputType(renderer))}
          value={text}
          onChange={(event) => onChange(event.target.value)}
          disabled={disabled}
        />
      );
  }
}

function inputType(renderer: Renderer): { type: string; step?: string; inputMode?: 'numeric' | 'decimal' } {
  switch (renderer) {
    case 'integer':
      return { type: 'number', step: '1', inputMode: 'numeric' };
    case 'number':
    case 'percent':
      return { type: 'number', step: 'any', inputMode: 'decimal' };
    case 'phone':
      return { type: 'tel' };
    case 'email':
      return { type: 'email' };
    case 'url':
      return { type: 'url' };
    case 'date':
      return { type: 'date' };
    case 'datetime':
      return { type: 'datetime-local' };
    default:
      return { type: 'text' };
  }
}

interface PartsControlProps {
  readonly aria: FieldAria;
  readonly renderer: 'currency' | 'geolocation';
  readonly field: CollectionSchemaField;
  readonly value: ControlValue;
  readonly onChange: (value: ControlValue) => void;
  readonly onBlur: (() => void) | undefined;
  readonly disabled: boolean;
}

interface Part {
  readonly key: string;
  readonly labelKey: string;
  readonly input: {
    type: string;
    step?: string;
    inputMode?: 'decimal';
    maxLength?: number;
    min?: string;
    max?: string;
  };
  readonly className: string;
  readonly inputClassName?: string;
}

/**
 * A control with several inputs. `currency`: the amount (step 0.01) and, per companion of the
 * entry, a 3-letter code input, upper-cased (spec p2/05: its attribute is `<field>_<suffix>`,
 * never derived from the type key). `geolocation`: latitude (−90 to 90) and longitude (−180 to
 * 180). The first input takes the field's id and label; blur reports leaving the group.
 */
function PartsControl({ aria, renderer, field, value, onChange, onBlur, disabled }: PartsControlProps): ReactNode {
  const t = useT();
  const { companionsOf, storageTypeOf } = useRenderers();
  const parts: ControlParts = isControlParts(value)
    ? value
    : (toControlValue(
        renderer,
        null,
        Object.fromEntries(companionsOf(field).map((suffix) => [suffix, null])),
      ) as ControlParts);
  const list: Part[] =
    renderer === 'currency'
      ? [
          {
            key: AMOUNT,
            labelKey: 'blocks.currency.amount',
            input:
              storageTypeOf(field) === 'decimal'
                ? { type: 'text', inputMode: 'decimal' }
                : { type: 'number', step: '0.01', inputMode: 'decimal' },
            className: 'min-w-0 flex-1',
          },
          ...Object.keys(parts)
            .filter((key) => key !== AMOUNT)
            .map((key) => ({
              key,
              labelKey: 'blocks.currency.code',
              input: { type: 'text', maxLength: 3 },
              className: 'w-24',
              inputClassName: 'uppercase',
            })),
        ]
      : [
          {
            key: 'latitude',
            labelKey: 'blocks.geolocation.latitude',
            input: { type: 'number', step: 'any', inputMode: 'decimal', min: '-90', max: '90' },
            className: 'min-w-0 flex-1',
          },
          {
            key: 'longitude',
            labelKey: 'blocks.geolocation.longitude',
            input: { type: 'number', step: 'any', inputMode: 'decimal', min: '-180', max: '180' },
            className: 'min-w-0 flex-1',
          },
        ];

  function leave(event: FocusEvent<HTMLElement>): void {
    if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
      onBlur?.();
    }
  }

  return (
    <fieldset
      aria-labelledby={`${aria.id}-label`}
      data-testid={renderer === 'geolocation' ? `field-${field.name}` : undefined}
      onBlur={leave}
      className="m-0 flex min-w-0 items-end gap-2 border-0 p-0"
    >
      {list.map((part, index) => {
        const id = index === 0 ? aria.id : `${aria.id}-${part.key}`;
        const partId = `${aria.id}-${part.key}-label`;
        const first = index === 0 && renderer === 'currency';
        return (
          <div key={part.key} className={`flex flex-col gap-1 ${part.className}`}>
            <span id={partId} className="text-muted-fg text-xs">
              {t(part.labelKey)}
            </span>
            <Input
              {...aria}
              id={id}
              aria-labelledby={`${aria.id}-label ${partId}`}
              testId={first ? `field-${field.name}` : `field-${field.name}-${part.key}`}
              {...part.input}
              className={part.inputClassName}
              value={parts[part.key] ?? ''}
              onChange={(event) => {
                const next =
                  renderer === 'currency' && part.key !== AMOUNT
                    ? event.target.value.toUpperCase()
                    : event.target.value;
                onChange({ ...parts, [part.key]: next });
              }}
              disabled={disabled}
            />
          </div>
        );
      })}
    </fieldset>
  );
}

interface ReferenceControlProps {
  readonly aria: FieldAria;
  readonly field: CollectionSchemaField;
  readonly value: string | null;
  readonly onChange: (value: ControlValue) => void;
  readonly onBlur: (() => void) | undefined;
  readonly filter: Readonly<Record<string, string>> | undefined;
  readonly disabled: boolean;
}

/**
 * A reference: a combobox over the target, searching its display field (`icontains` on a text
 * field, else `eq`; the record `id` by `eq` when the target has none), narrowed by the field's
 * `filter` (spec p1/11 → Field controls and values).
 */
function ReferenceControl({
  aria,
  field,
  value,
  onChange,
  onBlur,
  filter,
  disabled,
}: ReferenceControlProps): ReactNode {
  const t = useT();
  const client = useApi();
  const { rendererOf } = useRenderers();
  const target = field.reference?.target ?? '';
  const schema = useCollectionDefinition(target, { enabled: target !== '' });
  const selected = useRecord(target, value ?? '', { enabled: target !== '' && value !== null });
  const targetSchema = schema.data;
  const selectedLabel =
    value === null ? null : selected.data === undefined ? value : displayValue(selected.data.record, targetSchema);

  const search = useCallback(
    async (query: string, signal: AbortSignal): Promise<readonly ComboboxOption[]> => {
      if (target === '') {
        return [];
      }
      const pairs: QueryPair[] = [];
      const text = query.trim();
      if (text !== '') {
        const display = targetSchema?.fields.find((candidate) => candidate.name === targetSchema.displayField);
        if (display === undefined) {
          pairs.push(filterParam('id', 'eq', text));
        } else {
          const textual = ['text', 'textarea'].includes(rendererOf(display));
          pairs.push(filterParam(display.name, textual ? 'icontains' : 'eq', text));
        }
      }
      for (const [name, wanted] of Object.entries(filter ?? {})) {
        pairs.push(filterParam(name, 'eq', wanted));
      }
      pairs.push(['page[size]', String(REFERENCE_OPTIONS)]);
      const response = await client.get<JsonApiListDocument>(recordPath(target), { query: pairs, signal });
      return response.data.data.map((record) => ({ value: record.id, label: displayValue(record, targetSchema) }));
    },
    [client, target, targetSchema, filter, rendererOf],
  );

  return (
    <Combobox
      {...aria}
      {...(onBlur === undefined ? {} : { onBlur })}
      testId={`field-${field.name}`}
      value={value}
      selectedLabel={selectedLabel}
      onChange={(next) => onChange(next)}
      search={search}
      disabled={disabled}
      placeholder={t('blocks.reference.search', {
        collection: targetSchema === undefined ? target : collectionLabel(targetSchema),
      })}
    />
  );
}
