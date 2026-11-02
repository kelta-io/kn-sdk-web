import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.empty-state`: A message for a list or page with nothing to show, with an optional action. */
export const emptyStateDescriptor: ComponentDescriptor = {
  key: 'kn.empty-state',
  displayName: 'Empty state',
  description: 'A message for a list or page with nothing to show, with an optional action.',
  category: 'primitives',
  icon: 'info',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'EmptyState',
  },
  propsSchema: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        title: 'Title',
        'x-kn-order': 0,
      },
      description: {
        type: 'string',
        title: 'Description',
        'x-kn-order': 1,
      },
      icon: {
        type: 'string',
        title: 'Icon',
        description: 'A name of the icon set.',
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
    required: ['title'],
  },
  events: [],
  slots: [
    {
      name: 'action',
      description: 'A call to action (a Button).',
      multiple: false,
    },
  ],
  testIds: {
    root: 'empty-state',
    parts: [],
  },
  a11y: {
    pattern: 'none',
    keyboard: [],
    notes: 'Plain content; its action is a button.',
  },
};
