import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.menu`: A menu button with a list of actions. */
export const menuDescriptor: ComponentDescriptor = {
  key: 'kn.menu',
  displayName: 'Menu',
  description: 'A menu button with a list of actions.',
  category: 'primitives',
  icon: 'menu',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Menu',
  },
  propsSchema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        title: 'Items',
        description: "Each item's onSelect callback is code only.",
        items: {
          type: 'object',
          properties: {
            key: {
              type: 'string',
            },
            label: {
              type: 'string',
            },
            icon: {
              type: 'string',
            },
            tone: {
              enum: ['danger'],
            },
            disabled: {
              type: 'boolean',
            },
            testId: {
              type: 'string',
            },
          },
          additionalProperties: false,
          required: ['key', 'label'],
        },
        'x-kn-order': 0,
      },
      align: {
        enum: ['end', 'start'],
        title: 'Align',
        default: 'end',
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['items'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'Extra content after the items (a radio group, a label).',
      multiple: true,
    },
    {
      name: 'trigger',
      description: 'The button that opens it; give an icon-only trigger an aria-label.',
      multiple: false,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'menu',
    keyboard: [
      {
        keys: 'Enter, Space, Down',
        action: 'On the trigger, opens the menu.',
      },
      {
        keys: 'Up, Down',
        action: 'Move through the items.',
      },
      {
        keys: 'Enter',
        action: 'Chooses the item.',
      },
      {
        keys: 'Escape',
        action: 'Closes the menu.',
      },
    ],
    notes: 'The WAI-ARIA menu button.',
  },
};
