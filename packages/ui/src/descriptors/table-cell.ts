import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table-cell`: A table data cell. */
export const tableCellDescriptor: ComponentDescriptor = {
  key: 'kn.table-cell',
  displayName: 'Table cell',
  description: 'A table data cell.',
  category: 'primitives',
  icon: 'table',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'TableCell',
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
      description: "The cell's content.",
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'cell',
    keyboard: [],
    notes: 'A native td.',
  },
};
