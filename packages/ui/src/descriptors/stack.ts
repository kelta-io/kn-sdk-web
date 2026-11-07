import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.stack`: Lays its children out in a row or a column with a gap. */
export const stackDescriptor: ComponentDescriptor = {
  key: 'kn.stack',
  displayName: 'Stack',
  description: 'Lays its children out in a row or a column with a gap.',
  category: 'layout',
  icon: 'layers',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'Stack',
  },
  propsSchema: {
    type: 'object',
    properties: {
      direction: {
        enum: ['column', 'row'],
        title: 'Direction',
        default: 'column',
        'x-kn-order': 0,
      },
      gap: {
        type: 'integer',
        enum: [1, 2, 3, 4, 6],
        title: 'Gap',
        default: 3,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The items.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'none',
    keyboard: [],
    notes: 'A pure layout.',
  },
};
