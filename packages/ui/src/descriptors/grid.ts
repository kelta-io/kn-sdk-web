import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.grid`: A responsive grid of its children. */
export const gridDescriptor: ComponentDescriptor = {
  key: 'kn.grid',
  displayName: 'Grid',
  description: 'A responsive grid of its children.',
  category: 'layout',
  icon: 'layout-grid',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'Grid',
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
