import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.table-header-cell`: A column header cell. */
export const tableHeaderCellDescriptor: ComponentDescriptor = {
  key: 'kn.table-header-cell',
  displayName: 'Table header cell',
  description: 'A column header cell.',
  category: 'primitives',
  icon: 'table',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'TableHeaderCell',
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
      description: "The header's content.",
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'columnheader',
    keyboard: [],
    notes: 'A native th with scope="col".',
  },
};
