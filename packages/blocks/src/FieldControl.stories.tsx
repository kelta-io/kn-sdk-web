import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FieldControl } from './FieldControl.tsx';
import { type ControlValue, toControlValue } from './fields.ts';
import { TASK_RECORDS, TASKS } from './testing/fixtures.ts';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/**
 * Keyboard: native inputs (number, date, date-time, text, textarea); the checkbox toggles with
 * Space; a reference is a combobox: type to search, Down opens the list, arrows move, Enter
 * chooses, Escape closes. ARIA: a visible label; the description and error are tied by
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
};

const editable = TASKS.fields.filter((field) => !field.systemMaintained);

function Controls({ disabled = false, withErrors = false }: { disabled?: boolean; withErrors?: boolean }) {
  const [values, setValues] = useState<Record<string, ControlValue>>(() =>
    Object.fromEntries(
      editable.map((field) => [
        field.name,
        toControlValue(RENDERERS[field.type] ?? 'text', TASK_RECORDS[0]?.attributes[field.name]),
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
