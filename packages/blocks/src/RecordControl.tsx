import { type CollectionSchemaField, fieldValue } from '@kn/sdk';
import { cn, ErrorMessage, useT } from '@kn/ui';
import { type ReactNode, useContext } from 'react';
import { FieldValue } from './FieldValue.tsx';
import { fieldLabel } from './fields.ts';
import { RecordFormContext, spanClass } from './record-page.tsx';

export interface RecordControlProps {
  /** The field's name in the form's collection. */
  readonly field: string;
  /** Replaces the field's name on the form. */
  readonly label?: string | undefined;
  /** A line under the control. */
  readonly help?: string | undefined;
  /** Columns of its section. */
  readonly span?: number | undefined;
  /** Shows the value without a control, whatever the caller may do. */
  readonly readOnly?: boolean | undefined;
  /** Adds a client check; the server's rules still apply. */
  readonly required?: boolean | undefined;
  readonly testId?: string | undefined;
}

/**
 * One field of `kn.record-form` in a view (spec p2/34 R11): the control the flat form shows, with
 * its checks and server errors. A field the caller may not read renders nothing; one the caller
 * may not change shows its value on an existing record and nothing on a new one (R7).
 */
export function RecordControl({
  field: name,
  label,
  help,
  span,
  readOnly,
  required,
  testId,
}: RecordControlProps): ReactNode {
  const t = useT();
  const form = useContext(RecordFormContext);
  const field = form?.visible.find((candidate) => candidate.name === name);
  if (form === null || field === undefined) {
    return form?.schema.fields.some((candidate) => candidate.name === name) === true ? null : (
      <ErrorMessage testId="record-control-unknown" title={t('blocks.record.unknownField')} />
    );
  }
  const shown: CollectionSchemaField = {
    ...field,
    ...(label === undefined ? {} : { displayName: label }),
    ...(help === undefined ? {} : { description: help }),
    ...(required === true ? { required: true } : {}),
  };
  const id = testId ?? `record-control-${name}`;
  if (readOnly !== true && form.editable.some((candidate) => candidate.name === name)) {
    return (
      <div data-testid={id} className={cn('min-w-0', spanClass(span))}>
        {form.control(shown)}
      </div>
    );
  }
  if (form.record === null) {
    return null;
  }
  return (
    <dl data-testid={id} className={cn('m-0 flex min-w-0 flex-col gap-1', spanClass(span))}>
      <dt className="font-medium text-muted-fg text-xs">{fieldLabel(shown)}</dt>
      <dd className="m-0 min-w-0 text-fg">
        <FieldValue field={shown} value={fieldValue(form.record, name)} attributes={form.record.attributes} />
      </dd>
    </dl>
  );
}
