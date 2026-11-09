import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { type FormSchema, JsonSchemaForm } from './JsonSchemaForm.tsx';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/JsonSchemaForm',
  meta: { components: ['kn.json-schema-form'] },
} satisfies StoryDefault;

const SCHEMA: FormSchema = {
  type: 'object',
  required: ['title'],
  properties: {
    title: { type: 'string', title: 'Title', 'x-kn-order': 0 },
    compact: { type: 'boolean', title: 'Compact', 'x-kn-order': 1 },
    size: { enum: ['small', 'large'], title: 'Size', 'x-kn-order': 2 },
  },
};

export const Default: Story = () => {
  const [value, setValue] = useState<Readonly<Record<string, unknown>>>({ title: 'Accounts' });
  return <JsonSchemaForm schema={SCHEMA} idPrefix="story" value={value} onChange={setValue} />;
};

const FIELD_WIDGETS: FormSchema = {
  type: 'object',
  properties: {
    fields: {
      type: 'array',
      title: 'Fields',
      items: { type: 'string' },
      'x-kn-widget': 'field-names',
      'x-kn-order': 0,
    },
    collection: { type: 'string', title: 'Collection', 'x-kn-order': 1 },
    attributes: {
      type: 'object',
      title: 'Attributes',
      'x-kn-widget': 'field-map',
      'x-kn-collection-from': 'collection',
      'x-kn-order': 2,
    },
  },
};

export const FieldWidgets: Story = () => {
  const [server] = useState(() => sampleServer());
  const [value, setValue] = useState<Readonly<Record<string, unknown>>>({
    fields: ['title', 'done'],
    collection: 'tasks',
    attributes: { title: 'Call back', done: false },
  });
  return (
    <FakeBlocks server={server}>
      <JsonSchemaForm schema={FIELD_WIDGETS} idPrefix="story" collection="tasks" value={value} onChange={setValue} />
    </FakeBlocks>
  );
};
