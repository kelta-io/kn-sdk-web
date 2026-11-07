import { fieldValue } from '@kn/sdk';
import { Avatar, PageHeader } from '@kn/ui';
import { type ReactNode, useContext } from 'react';
import { FieldValue } from './FieldValue.tsx';
import { displayValue } from './fields.ts';
import { RecordContext } from './record-page.tsx';

export interface RecordHeaderProps {
  /** Joined by a space into the `h1`; without a value, the display value. */
  readonly titleFields?: readonly string[] | undefined;
  /** A field holding an image URL. */
  readonly avatarField?: string | undefined;
  /** Shown under the title; an empty one drops. */
  readonly metaFields?: readonly string[] | undefined;
  readonly testId?: string | undefined;
}

const NO_FIELDS: readonly string[] = [];

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
}

/**
 * The top of a record page (spec p2/34 R8): an `h1` from `titleFields`, an avatar and meta values.
 * Only fields the caller may see appear (R7). Edit and More actions stay `kn.record-detail`'s.
 */
export function RecordHeader({
  titleFields = NO_FIELDS,
  avatarField,
  metaFields = NO_FIELDS,
  testId = 'record-header',
}: RecordHeaderProps): ReactNode {
  const context = useContext(RecordContext);
  if (context === null) {
    return null;
  }
  const { fields, record, references, schema } = context;
  const pick = (names: readonly string[]) =>
    names.flatMap((name) => fields.filter((field) => field.name === name && !isEmpty(fieldValue(record, name))));
  const title =
    pick(titleFields)
      .map((field) => String(fieldValue(record, field.name)))
      .join(' ') || displayValue(record, schema);
  const avatar = avatarField === undefined ? [] : pick([avatarField]);
  const meta = pick(metaFields);
  return (
    <div data-testid={testId} className="flex min-w-0 items-center gap-3">
      {avatar.map((field) => (
        <Avatar key={field.name} name={title} src={String(fieldValue(record, field.name))} className="size-12" />
      ))}
      <div className="flex min-w-0 flex-col gap-1">
        <PageHeader title={title} />
        {meta.length === 0 ? null : (
          <ul className="m-0 flex list-none flex-wrap gap-x-4 gap-y-1 p-0 text-muted-fg text-sm">
            {meta.map((field) => {
              const value = fieldValue(record, field.name);
              return (
                <li key={field.name}>
                  <FieldValue
                    field={field}
                    value={value}
                    reference={typeof value === 'string' ? references.get(field.name)?.get(value) : undefined}
                    attributes={record.attributes}
                  />
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </div>
  );
}
