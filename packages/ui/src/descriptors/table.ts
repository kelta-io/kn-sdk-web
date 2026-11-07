import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table`: A native table with the catalog's look. */
export const tableDescriptor: ComponentDescriptor = {
  key: 'kn.table',
  displayName: 'Table',
  description: "A native table with the catalog's look.",
  category: 'primitives',
  icon: 'table',
  version: '1.1.0',
  placements: ['view'],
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
    keyboard: [
      { keys: 'Tab', action: 'Focus the scroll region, then its controls.' },
      { keys: 'Arrow keys, Page Up, Page Down', action: 'Scroll the focused region.' },
    ],
    notes: 'A native table in a keyboard-scrollable region with a sticky header; label it (aria-label or a caption).',
  },
};
