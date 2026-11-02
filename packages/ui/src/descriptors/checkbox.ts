import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.checkbox`: A checkbox on Radix Checkbox. */
export const checkboxDescriptor: ComponentDescriptor = {
  key: 'kn.checkbox',
  displayName: 'Checkbox',
  description: 'A checkbox on Radix Checkbox.',
  category: 'primitives',
  icon: 'check',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Checkbox',
  },
  propsSchema: {
    type: 'object',
    properties: {
      checked: {
        type: 'boolean',
        title: 'Checked',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-order': 1,
      },
      required: {
        type: 'boolean',
        title: 'Required',
        default: false,
        'x-kn-order': 2,
      },
      name: {
        type: 'string',
        title: 'Name',
        'x-kn-order': 3,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'checkedChange',
      description: 'The user toggled the control.',
      payloadSchema: {
        type: 'boolean',
      },
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'checkbox',
    keyboard: [
      {
        keys: 'Space',
        action: 'Toggles the checkbox.',
      },
    ],
    notes: 'role="checkbox" with aria-checked; give it a label.',
  },
};
