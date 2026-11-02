import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.select`: A styled single-choice list on Radix Select. */
export const selectDescriptor: ComponentDescriptor = {
  key: 'kn.select',
  displayName: 'Select',
  description: 'A styled single-choice list on Radix Select.',
  category: 'primitives',
  icon: 'chevron-down',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Select',
  },
  propsSchema: {
    type: 'object',
    properties: {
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
            disabled: {
              type: 'boolean',
            },
          },
          additionalProperties: false,
          required: ['label', 'value'],
        },
        'x-kn-order': 0,
      },
      value: {
        type: 'string',
        title: 'Value',
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      defaultValue: {
        type: 'string',
        title: 'Default value',
        'x-kn-order': 2,
      },
      placeholder: {
        type: 'string',
        title: 'Placeholder',
        'x-kn-order': 3,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-order': 4,
      },
    },
    additionalProperties: false,
    required: ['options'],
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
    pattern: 'combobox',
    keyboard: [
      {
        keys: 'Space, Enter, Up, Down',
        action: 'Open the list.',
      },
      {
        keys: 'Up, Down',
        action: 'Move through the options.',
      },
      {
        keys: 'Enter',
        action: 'Selects the active option.',
      },
      {
        keys: 'Escape',
        action: 'Closes the list.',
      },
      {
        keys: 'Typing',
        action: 'Jumps to a matching option.',
      },
    ],
    notes: 'A combobox trigger with a listbox of options; label it. Pages use the native select where they can.',
  },
};
