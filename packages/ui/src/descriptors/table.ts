import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table`: A native table with the catalog's look. */
export const tableDescriptor: ComponentDescriptor = {
  key: 'kn.table',
  displayName: 'Table',
  description: "A native table with the catalog's look.",
  category: 'primitives',
  icon: 'table',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Table',
  },
  propsSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The head and body.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'table',
    keyboard: [],
    notes: 'A native table; label it (aria-label or a caption).',
  },
};
