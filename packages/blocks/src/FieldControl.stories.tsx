import { fieldValue } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FieldControl } from './FieldControl.tsx';
import { type ControlValue, companionValues, toControlValue } from './fields.ts';
import { COMPUTED, COMPUTED_RECORD } from './testing/computed.ts';
import { createFakeServer } from './testing/fakeServer.ts';
import { FIELD_TYPES, TASK_RECORDS, TASKS, VENUE_RECORDS, VENUES } from './testing/fixtures.ts';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/FieldControl',
  meta: { components: ['kn.field-control'] },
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

function PicklistState({
  disabled = false,
  empty = false,
  error = false,
}: {
  disabled?: boolean;
  empty?: boolean;
  error?: boolean;
}) {
  const [server] = useState(() => sampleServer());
  const [scalar, setScalar] = useState<ControlValue>(empty ? null : 'old');
  const [multi, setMulti] = useState<ControlValue>(empty ? [] : ['old']);
  const values = [
    { value: 'open', label: 'Open' },
    { value: 'closed', label: 'Closed' },
    { value: 'old', label: 'Retired historical value', active: false },
  ];
  const definition = {
    name: 'state',
    displayName: 'State',
    type: 'PICKLIST',
    required: false,
    unique: false,
    immutable: false,
    isRelationship: false,
    description: null,
    systemMaintained: false,
    picklist: { values },
  };
  return (
    <FakeBlocks server={server}>
      <div className="flex max-w-lg flex-col gap-4">
        <FieldControl
          field={definition}
          id="picklist-state"
          value={scalar}
          onChange={setScalar}
          disabled={disabled}
          error={error ? 'Choose an active option' : undefined}
        />
        <FieldControl
          field={{ ...definition, name: 'tags', displayName: 'Tags', type: 'MULTI_PICKLIST' }}
          id="picklist-tags"
          value={multi}
          onChange={setMulti}
          disabled={disabled}
          error={error ? 'Check the controlling field' : undefined}
        />
      </div>
    </FakeBlocks>
  );
}
export const Picklists: Story = () => <PicklistState />;
export const PicklistEmpty: Story = () => <PicklistState empty />;
export const PicklistDisabled: Story = () => <PicklistState disabled />;
export const PicklistWithErrors: Story = () => <PicklistState error />;

export const ComputedValues: Story = () => {
  const [server] = useState(() =>
    createFakeServer({ collections: [{ schema: COMPUTED, records: [COMPUTED_RECORD] }], fieldTypes: FIELD_TYPES }),
  );
  return (
    <FakeBlocks server={server}>
      <div className="flex flex-col gap-4 p-4">
        {COMPUTED.fields
          .filter((field) => field.computed)
          .map((field) => (
            <div key={field.name}>
              <FieldControl
                field={field}
                value={
                  COMPUTED_RECORD.attributes[field.name] === false
                    ? false
                    : typeof COMPUTED_RECORD.attributes[field.name] === 'string'
                      ? String(COMPUTED_RECORD.attributes[field.name])
                      : null
                }
                diagnostic={COMPUTED_RECORD.meta?.formulaErrors?.[field.name]}
                id={`computed-${field.name}`}
                onChange={() => {}}
              />
            </div>
          ))}
      </div>
    </FakeBlocks>
  );
};
