import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table-head`: A table's header row group. */
export const tableHeadDescriptor: ComponentDescriptor = {
  key: 'kn.table-head',
  displayName: 'Table head',
  description: "A table's header row group.",
  category: 'primitives',
  icon: 'table',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'TableHead',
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
      description: 'The header rows.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'rowgroup',
    keyboard: [],
    notes: 'A native thead.',
  },
};
