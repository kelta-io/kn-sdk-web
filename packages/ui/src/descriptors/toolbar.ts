import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.toolbar`: A labelled row of controls. */
export const toolbarDescriptor: ComponentDescriptor = {
  key: 'kn.toolbar',
  displayName: 'Toolbar',
  description: 'A labelled row of controls.',
  category: 'layout',
  icon: 'wrench',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Toolbar',
  },
  propsSchema: {
    type: 'object',
    properties: {
      label: {
        type: 'string',
        title: 'Label',
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
    required: ['label'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The controls.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'group',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves through the controls.',
      },
    ],
    notes: 'A group labelled by its label.',
  },
};
