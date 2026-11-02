import { fieldValue } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FieldControl } from './FieldControl.tsx';
import { type ControlValue, companionValues, toControlValue } from './fields.ts';
import { TASK_RECORDS, TASKS, VENUE_RECORDS, VENUES } from './testing/fixtures.ts';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/**
 * Keyboard: native inputs (number, date, date-time, text, textarea, tel, email, url); the
 * checkbox toggles with Space; a reference is a combobox: type to search, Down opens the list,
 * arrows move, Enter chooses, Escape closes; currency and geolocation are a group of two inputs
 * (Tab moves between them); rich text is a multi-line editor (Ctrl/Cmd+B, I, U) after a toolbar
 * of toggle buttons. ARIA: a visible label; the description and error are tied by
 * `aria-describedby`; `aria-invalid` and `aria-required` when they apply.
 */
export default {
  title: 'blocks/FieldControl',
  meta: { a11y: 'native inputs with labels; combobox pattern for references; aria-describedby errors' },
} satisfies StoryDefault;

const RENDERERS: Readonly<Record<string, Parameters<typeof toControlValue>[0]>> = {
  STRING: 'text',
  TEXT: 'textarea',
  INTEGER: 'integer',
  DOUBLE: 'number',
  BOOLEAN: 'checkbox',
  DATE: 'date',
  DATETIME: 'datetime',
  JSON: 'json',
  LOOKUP: 'reference',
  CURRENCY: 'currency',
  PERCENT: 'percent',
  PHONE: 'phone',
  EMAIL: 'email',
  URL: 'url',
  RICH_TEXT: 'rich_text',
  GEOLOCATION: 'geolocation',
};

const COMPANIONS: Readonly<Record<string, readonly string[]>> = { CURRENCY: ['currency_code'] };

function Controls({
  disabled = false,
  withErrors = false,
  schema = TASKS,
  record = TASK_RECORDS[0],
}: {
  disabled?: boolean;
  withErrors?: boolean;
  schema?: typeof TASKS;
  record?: (typeof TASK_RECORDS)[number] | undefined;
}) {
  const editable = schema.fields.filter((field) => !field.systemMaintained);
  const [values, setValues] = useState<Record<string, ControlValue>>(() =>
    Object.fromEntries(
      editable.map((field) => [
        field.name,
        toControlValue(
          RENDERERS[field.type] ?? 'text',
          record === undefined ? undefined : fieldValue(record, field.name),
          companionValues(field, COMPANIONS[field.type] ?? [], record?.attributes),
        ),
      ]),
    ),
  );
  return (
    <div className="grid max-w-xl gap-4 p-4">
      {editable.map((field) => (
        <FieldControl
          key={field.name}
          id={`story-${field.name}`}
          field={field}
          value={values[field.name] ?? null}
          onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
          disabled={disabled}
          error={withErrors ? `${field.displayName} needs another value` : null}
        />
      ))}
    </div>
  );
}

/** One control per Phase 1 renderer key (visual baseline). */
export const EveryType: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <Controls />
    </FakeBlocks>
  );
};

export const Disabled: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <Controls disabled />
    </FakeBlocks>
  );
};

export const WithErrors: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <Controls withErrors />
    </FakeBlocks>
  );
};

/** One control per Phase 2 renderer key (spec p2/05): currency, percent, phone, email, url, rich text, geolocation. */
export const ExtendedTypes: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <Controls schema={VENUES} record={VENUE_RECORDS[0]} />
    </FakeBlocks>
  );
};
