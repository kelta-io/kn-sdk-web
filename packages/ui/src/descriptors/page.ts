import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.page`: A page's frame: width, padding and spacing. */
export const pageDescriptor: ComponentDescriptor = {
  key: 'kn.page',
  displayName: 'Page',
  description: "A page's frame: width, padding and spacing.",
  category: 'layout',
  icon: 'layout-grid',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'Page',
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
      description: "The page's content.",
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
    notes: 'A plain container; the page header holds the h1.',
  },
};
