import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table-row`: A table row. */
export const tableRowDescriptor: ComponentDescriptor = {
  key: 'kn.table-row',
  displayName: 'Table row',
  description: 'A table row.',
  category: 'primitives',
  icon: 'table',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'TableRow',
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
      description: 'The cells.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'row',
    keyboard: [],
    notes: 'A native tr.',
  },
};
