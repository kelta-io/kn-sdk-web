import type { CollectionSchemaField } from '@kn/sdk';
import { cn, ErrorMessage, useT } from '@kn/ui';
import { type ReactNode, useContext } from 'react';
import { fieldLabel } from './fields.ts';
import { RecordFieldBody } from './RecordDetail.tsx';
import { RecordContext, spanClass } from './record-page.tsx';

export interface RecordFieldProps {
  /** The field's name in the record's collection. */
  readonly field: string;
  /** Replaces the field's name on the page. */
  readonly label?: string | undefined;
  /** A line under the value. */
  readonly help?: string | undefined;
  /** Columns of its section. */
  readonly span?: number | undefined;
  /** No inline edit, whatever the caller may do. */
  readonly readOnly?: boolean | undefined;
  /** An inline edit may not empty it. */
  readonly required?: boolean | undefined;
  readonly testId?: string | undefined;
}

/**
 * One field of the record `kn.record-detail` read (spec p2/34 R6, R7): the field's formatter and
 * inline edit, as on the default page. Layout never widens access: a field the caller may not read
 * renders nothing, `readOnly` only narrows, `required` only adds a client check.
 */
export function RecordField({
  field: name,
  label,
  help,
  span,
  readOnly,
  required,
  testId,
}: RecordFieldProps): ReactNode {
  const t = useT();
  const record = useContext(RecordContext);
  const field = record?.fields.find((candidate) => candidate.name === name);
  if (field === undefined) {
    return record?.schema.fields.some((candidate) => candidate.name === name) === true ? null : (
      <ErrorMessage testId="record-field-unknown" title={t('blocks.record.unknownField')} />
    );
  }
  const shown: CollectionSchemaField = {
    ...field,
    ...(label === undefined ? {} : { displayName: label }),
    ...(required === true ? { required: true } : {}),
  };
  return (
    <dl
      data-testid={testId ?? `record-field-${name}`}
      className={cn('m-0 flex min-w-0 flex-col gap-1', spanClass(span))}
    >
      <dt className="font-medium text-muted-fg text-xs">{fieldLabel(shown)}</dt>
      <dd className="m-0 min-w-0 text-fg">
        <RecordFieldBody field={shown} editable={readOnly !== true} />
        {help === undefined ? null : <p className="m-0 text-muted-fg text-xs">{help}</p>}
      </dd>
    </dl>
  );
}
