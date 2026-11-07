import type { CollectionSchemaField } from '@kn/sdk';
import { useCollectionDefinition } from '@kn/sdk/react';
import { Button, Icon, Input, Label, NativeSelect, useT } from '@kn/ui';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { useBlocks } from '../context.tsx';
import { fieldLabel, isQueryable, readableFields } from '../fields.ts';
import { useRenderers } from '../hooks.ts';
import { isComplete, operatorsOf, takesList } from './query.ts';
import type { Condition } from './state.ts';

export interface FilterBuilderProps {
  /** The collection whose fields the conditions name. */
  readonly collection: string;
  /** The conditions, all ANDed; only complete ones. */
  readonly value?: readonly Condition[] | undefined;
  /** The complete conditions after a change; a row still being written is left out. */
  readonly onChange?: ((value: Condition[]) => void) | undefined;
  readonly testId?: string | undefined;
}

interface Row {
  readonly key: number;
  readonly field: string;
  readonly op: string;
  readonly text: string;
}

const NUMERIC = new Set(['integer', 'number', 'currency', 'percent']);
const NO_CONDITIONS: readonly Condition[] = [];

function textOf(condition: Condition): string {
  return Array.isArray(condition.value) ? condition.value.join(', ') : String(condition.value);
}

function same(a: readonly Condition[], b: readonly Condition[]): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/**
 * The list's filter builder (spec p2/28 → Filter builder): rows of field, operator and value, all
 * ANDed. Operators come from the field's type in the catalog. Test ids: `filter-builder`,
 * `filter-add`, `filter-row-<i>`, `filter-remove-<i>`.
 */
export function FilterBuilder({
  collection,
  value = NO_CONDITIONS,
  onChange,
  testId = 'filter-builder',
}: FilterBuilderProps): ReactNode {
  const t = useT();
  const schema = useCollectionDefinition(collection);
  const { permissions } = useBlocks();
  const { rendererOf } = useRenderers();
  const fields =
    schema.data === undefined
      ? []
      : readableFields(schema.data, permissions).filter((field) => isQueryable(field) && operatorsOf(field).length > 0);
  const next = useRef(0);
  const toRows = (conditions: readonly Condition[]): Row[] =>
    conditions.map((condition) => {
      next.current += 1;
      return { key: next.current, field: condition.field, op: condition.op, text: textOf(condition) };
    });
  const [rows, setRows] = useState<Row[]>(() => toRows(value));
  const emitted = useRef<readonly Condition[]>(value);

  // A new value from outside (another view, a link) replaces the rows.
  // biome-ignore lint/correctness/useExhaustiveDependencies: toRows only numbers the rows
  useEffect(() => {
    if (!same(value, emitted.current)) {
      emitted.current = value;
      setRows(toRows(value));
    }
  }, [value]);

  function conditionOf(row: Row): Condition | null {
    const field = fields.find((candidate) => candidate.name === row.field);
    if (field === undefined || row.op === '') {
      return null;
    }
    const text = row.text.trim();
    let operand: Condition['value'] = text;
    if (takesList(field, row.op)) {
      operand = text
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean);
    } else if (row.op === 'isnull' || rendererOf(field) === 'checkbox') {
      operand = text === 'true' ? true : text === 'false' ? false : text;
    } else if (NUMERIC.has(rendererOf(field)) && text !== '' && Number.isFinite(Number(text))) {
      operand = Number(text);
    }
    const condition = { field: field.name, op: row.op, value: operand };
    return isComplete(condition) ? condition : null;
  }

  function update(nextRows: Row[]): void {
    setRows(nextRows);
    const conditions = nextRows.flatMap((row) => {
      const condition = conditionOf(row);
      return condition === null ? [] : [condition];
    });
    if (!same(conditions, emitted.current)) {
      emitted.current = conditions;
      onChange?.(conditions);
    }
  }

  function defaultOperator(field: CollectionSchemaField | undefined): string {
    if (field === undefined) return '';
    const operators = operatorsOf(field);
    return operators.includes('eq') ? 'eq' : (operators[0] ?? '');
  }

  return (
    <fieldset data-testid={testId} className="flex min-w-0 flex-col gap-2 border-0 p-0">
      <legend className="sr-only">{t('blocks.filterBuilder.label')}</legend>
      {rows.map((row, index) => (
        <FilterRow
          key={row.key}
          index={index}
          row={row}
          fields={fields}
          booleanValue={(() => {
            const field = fields.find((candidate) => candidate.name === row.field);
            return row.op === 'isnull' || (field !== undefined && rendererOf(field) === 'checkbox');
          })()}
          onField={(name) => {
            const field = fields.find((candidate) => candidate.name === name);
            update(
              rows.map((item) => (item.key === row.key ? { ...item, field: name, op: defaultOperator(field) } : item)),
            );
          }}
          onOperator={(op) => update(rows.map((item) => (item.key === row.key ? { ...item, op } : item)))}
          onText={(text) => update(rows.map((item) => (item.key === row.key ? { ...item, text } : item)))}
          onRemove={() => update(rows.filter((item) => item.key !== row.key))}
        />
      ))}
      <div>
        <Button
          variant="secondary"
          size="sm"
          testId="filter-add"
          disabled={fields.length === 0}
          onClick={() => {
            next.current += 1;
            update([...rows, { key: next.current, field: '', op: '', text: '' }]);
          }}
        >
          <Icon name="plus" />
          {t('blocks.filterBuilder.add')}
        </Button>
      </div>
    </fieldset>
  );
}

interface FilterRowProps {
  readonly index: number;
  readonly row: Row;
  readonly fields: readonly CollectionSchemaField[];
  readonly booleanValue: boolean;
  readonly onField: (name: string) => void;
  readonly onOperator: (op: string) => void;
  readonly onText: (text: string) => void;
  readonly onRemove: () => void;
}

function FilterRow({
  index,
  row,
  fields,
  booleanValue,
  onField,
  onOperator,
  onText,
  onRemove,
}: FilterRowProps): ReactNode {
  const t = useT();
  const id = useId();
  const field = fields.find((candidate) => candidate.name === row.field);
  const options = field?.picklist?.values?.filter((option) => option.active !== false) ?? [];
  return (
    // biome-ignore lint/a11y/useSemanticElements: a group of one condition's three controls
    <div data-testid={`filter-row-${index}`} role="group" className="flex flex-wrap items-end gap-2">
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-field`}>{t('blocks.filterBuilder.field')}</Label>
        <NativeSelect id={`${id}-field`} value={row.field} onChange={(event) => onField(event.target.value)}>
          <option value="">{t('blocks.filterBuilder.chooseField')}</option>
          {fields.map((candidate) => (
            <option key={candidate.name} value={candidate.name}>
              {fieldLabel(candidate)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-op`}>{t('blocks.filterBuilder.operator')}</Label>
        <NativeSelect
          id={`${id}-op`}
          value={row.op}
          disabled={field === undefined}
          onChange={(event) => onOperator(event.target.value)}
        >
          {field === undefined ? <option value="" /> : null}
          {(field === undefined ? [] : operatorsOf(field)).map((op) => (
            <option key={op} value={op}>
              {t(`blocks.filterBuilder.op.${op}`)}
            </option>
          ))}
        </NativeSelect>
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`${id}-value`}>{t('blocks.filterBuilder.value')}</Label>
        {booleanValue ? (
          <NativeSelect id={`${id}-value`} value={row.text} onChange={(event) => onText(event.target.value)}>
            <option value="" />
            <option value="true">{t('blocks.filterBuilder.true')}</option>
            <option value="false">{t('blocks.filterBuilder.false')}</option>
          </NativeSelect>
        ) : (
          <>
            <Input
              id={`${id}-value`}
              value={row.text}
              disabled={field === undefined}
              list={options.length === 0 ? undefined : `${id}-options`}
              onChange={(event) => onText(event.target.value)}
            />
            {options.length === 0 ? null : (
              <datalist id={`${id}-options`}>
                {options.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label ?? option.value}
                  </option>
                ))}
              </datalist>
            )}
          </>
        )}
      </div>
      <Button
        variant="ghost"
        size="icon"
        testId={`filter-remove-${index}`}
        aria-label={t('blocks.filterBuilder.remove', { index: index + 1 })}
        onClick={onRemove}
      >
        <Icon name="x" />
      </Button>
    </div>
  );
}
