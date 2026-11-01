import {
  type CollectionSchemaField,
  filterParam,
  type QueryPair,
  type RecordListDocument,
  recordPath,
  useApi,
  useCollectionSchema,
  useRecord,
} from '@kn/sdk';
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
import { type ReactNode, useCallback, useEffect } from 'react';
import { type ControlValue, collectionLabel, displayValue, fieldLabel, type Renderer } from './fields.ts';
import { useRenderers } from './hooks.ts';

export interface FieldControlProps {
  readonly field: CollectionSchemaField;
  /** The control's value (`toControlValue`): text, a boolean for a checkbox, an id or null for a reference. */
  readonly value: ControlValue;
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
 * A field's control, by its type's renderer key (spec p1/11 → Field controls and values), with
 * its visible label, its description and its error tied by `aria-describedby`. The control
 * carries the test id `field-<name>`. Keyboard: native inputs; a reference is a combobox (arrows,
 * Enter, Escape).
 */
export function FieldControl({
  field,
  value,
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
  useEffect(() => {
    if (focusOnMount && ready) {
      document.getElementById(id)?.focus();
    }
  }, [focusOnMount, ready, id]);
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
      required={field.required && renderer !== 'checkbox'}
    >
      {(aria) => (
        <Control
          aria={aria}
          renderer={renderer}
          field={field}
          value={value}
          onChange={onChange}
          onBlur={onBlur}
          filter={filter}
          disabled={disabled}
        />
      )}
    </Field>
  );
}

interface ControlProps {
  readonly aria: FieldAria;
  readonly renderer: Renderer;
  readonly field: CollectionSchemaField;
  readonly value: ControlValue;
  readonly onChange: (value: ControlValue) => void;
  readonly onBlur: (() => void) | undefined;
  readonly filter: Readonly<Record<string, string>> | undefined;
  readonly disabled: boolean;
}

function Control({ aria, renderer, field, value, onChange, onBlur, filter, disabled }: ControlProps): ReactNode {
  const testId = `field-${field.name}`;
  const text = typeof value === 'string' ? value : '';
  const blur = onBlur === undefined ? {} : { onBlur };
  switch (renderer) {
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
          {...inputType(renderer)}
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
      return { type: 'number', step: 'any', inputMode: 'decimal' };
    case 'date':
      return { type: 'date' };
    case 'datetime':
      return { type: 'datetime-local' };
    default:
      return { type: 'text' };
  }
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
  const schema = useCollectionSchema(target, { enabled: target !== '' });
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
      const response = await client.get<RecordListDocument>(recordPath(target), { query: pairs, signal });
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
