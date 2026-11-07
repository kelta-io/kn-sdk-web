import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.section`: A titled region of a page with optional actions. */
export const sectionDescriptor: ComponentDescriptor = {
  key: 'kn.section',
  displayName: 'Section',
  description: 'A titled region of a page with optional actions.',
  category: 'layout',
  icon: 'layout-grid',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'Section',
  },
  propsSchema: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        title: 'Title',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'actions',
      description: 'Buttons beside the title.',
      multiple: true,
    },
    {
      name: 'children',
      description: "The section's content.",
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'region',
    keyboard: [],
    notes: 'A section labelled by its title, which is an h2.',
  },
};
