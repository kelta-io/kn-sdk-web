import type { CollectionSchemaField } from '@kn/sdk';
import { Button, type FieldAria, Input, NativeSelect, useT } from '@kn/ui';
import { type ReactNode, useState } from 'react';
import { type ControlValue, fieldLabel } from './fields.ts';

interface Props {
  readonly field: CollectionSchemaField;
  readonly aria: FieldAria;
  readonly value: ControlValue;
  readonly many: boolean;
  readonly onChange: (value: ControlValue) => void;
  readonly onBlur: (() => void) | undefined;
  readonly disabled: boolean;
  readonly recordValues: Readonly<Record<string, unknown>>;
}

/** Options stay in server order. Historical selections can be removed but never newly offered. */
export function PicklistControl({
  field,
  aria,
  value,
  many,
  onChange,
  onBlur,
  disabled,
  recordValues,
}: Props): ReactNode {
  const t = useT();
  const [draft, setDraft] = useState('');
  const source = field.picklist;
  const options = source?.values ?? [];
  const selected: readonly string[] = many
    ? Array.isArray(value)
      ? value
      : []
    : typeof value === 'string' && value !== ''
      ? [value]
      : [];
  const dependency = source?.dependency;
  const controller = dependency === undefined ? undefined : recordValues[dependency.field];
  const allowed =
    dependency === undefined ? undefined : typeof controller === 'string' ? (dependency.mapping[controller] ?? []) : [];
  const permits = (option: string): boolean => allowed === undefined || allowed.includes(option);
  const offered = options.filter(
    (option) => (option.active !== false && permits(option.value)) || selected.includes(option.value),
  );
  const label = (value: string): string => options.find((option) => option.value === value)?.label ?? value;
  const unrestricted = source?.restricted === false;
  if (!many) {
    if (unrestricted) {
      return (
        <>
          <Input
            {...aria}
            data-testid={`field-${field.name}`}
            list={`${aria.id}-options`}
            value={selected[0] ?? ''}
            onChange={(event) => onChange(event.target.value)}
            onBlur={onBlur}
            disabled={disabled}
          />
          <datalist id={`${aria.id}-options`}>
            {offered
              .filter((option) => option.active !== false && permits(option.value))
              .map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label ?? option.value}
                </option>
              ))}
          </datalist>
        </>
      );
    }
    const unknown = selected.filter((value) => !options.some((option) => option.value === value));
    return (
      <NativeSelect
        {...aria}
        data-testid={`field-${field.name}`}
        className="h-8 w-full rounded border border-input bg-background px-2 text-sm"
        value={selected[0] ?? ''}
        disabled={disabled}
        onBlur={onBlur}
        onChange={(event) => onChange(event.target.value === '' ? null : event.target.value)}
      >
        <option value="">{t('blocks.picklist.empty')}</option>
        {offered.map((option) => (
          <option key={option.value} value={option.value} disabled={option.active === false || !permits(option.value)}>
            {option.label ?? option.value}
          </option>
        ))}
        {unknown.map((value) => (
          <option key={value} value={value} disabled>
            {value}
          </option>
        ))}
      </NativeSelect>
    );
  }
  const values = [
    ...offered.map((option) => option.value),
    ...selected.filter((value) => !options.some((option) => option.value === value)),
  ];
  const add = (): void => {
    if (draft !== '' && !selected.includes(draft) && permits(draft)) {
      onChange([...selected, draft]);
      setDraft('');
    }
  };
  return (
    <fieldset
      {...aria}
      aria-label={fieldLabel(field)}
      data-testid={`field-${field.name}`}
      tabIndex={-1}
      onBlur={onBlur}
      className="flex flex-col gap-2"
    >
      {values.map((option) => (
        <label key={option} className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={selected.includes(option)}
            disabled={disabled}
            onChange={(event) =>
              onChange(event.target.checked ? [...selected, option] : selected.filter((value) => value !== option))
            }
          />
          {label(option)}
        </label>
      ))}
      {unrestricted ? (
        <div className="flex gap-2">
          <Input
            aria-label={t('blocks.picklist.freeValue')}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={disabled}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                add();
              }
            }}
          />
          <Button
            type="button"
            variant="secondary"
            onClick={add}
            disabled={disabled || draft === '' || selected.includes(draft) || !permits(draft)}
          >
            {t('blocks.picklist.add')}
          </Button>
        </div>
      ) : null}
    </fieldset>
  );
}
