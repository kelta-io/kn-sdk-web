import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.switch`: An on/off switch on Radix Switch. */
export const switchDescriptor: ComponentDescriptor = {
  key: 'kn.switch',
  displayName: 'Switch',
  description: 'An on/off switch on Radix Switch.',
  category: 'primitives',
  icon: 'circle',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Switch',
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
    pattern: 'switch',
    keyboard: [
      {
        keys: 'Space',
        action: 'Toggles the switch.',
      },
    ],
    notes: 'role="switch" with aria-checked; give it a label.',
  },
};
