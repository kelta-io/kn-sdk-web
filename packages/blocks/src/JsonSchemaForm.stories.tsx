import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { type FormSchema, JsonSchemaForm } from './JsonSchemaForm.tsx';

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
