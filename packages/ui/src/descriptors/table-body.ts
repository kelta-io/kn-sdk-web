import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table-body`: A table's body row group. */
export const tableBodyDescriptor: ComponentDescriptor = {
  key: 'kn.table-body',
  displayName: 'Table body',
  description: "A table's body row group.",
  category: 'primitives',
  icon: 'table',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'TableBody',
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
      description: 'The rows.',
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
    notes: 'A native tbody.',
  },
};
