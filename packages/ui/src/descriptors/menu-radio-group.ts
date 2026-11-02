import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.menu-radio-group`: A single choice inside a menu. */
export const menuRadioGroupDescriptor: ComponentDescriptor = {
  key: 'kn.menu-radio-group',
  displayName: 'Menu radio group',
  description: 'A single choice inside a menu.',
  category: 'primitives',
  icon: 'menu',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'MenuRadioGroup',
  },
  propsSchema: {
    type: 'object',
    properties: {
      value: {
        type: 'string',
        title: 'Value',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      options: {
        type: 'array',
        title: 'Options',
        items: {
          type: 'object',
          properties: {
            value: {
              type: 'string',
            },
            label: {
              type: 'string',
            },
            testId: {
              type: 'string',
            },
          },
          additionalProperties: false,
          required: ['label', 'value'],
        },
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['options', 'value'],
  },
  events: [
    {
      name: 'valueChange',
      description: 'The user chose an option.',
      payloadSchema: {
        type: 'string',
      },
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'group',
    keyboard: [
      {
        keys: 'Up, Down',
        action: 'Move through the options.',
      },
      {
        keys: 'Enter, Space',
        action: 'Chooses the option.',
      },
    ],
    notes: 'menuitemradio items with aria-checked.',
  },
};
