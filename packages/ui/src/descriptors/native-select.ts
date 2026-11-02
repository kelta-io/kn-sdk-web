import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.native-select`: The browser's select element with the catalog's look. */
export const nativeSelectDescriptor: ComponentDescriptor = {
  key: 'kn.native-select',
  displayName: 'Native select',
  description: "The browser's select element with the catalog's look.",
  category: 'primitives',
  icon: 'chevron-down',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'NativeSelect',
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
      name: 'change',
      description: 'The user chose an option.',
      payloadSchema: null,
    },
  ],
  slots: [
    {
      name: 'children',
      description: 'The option elements.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'combobox',
    keyboard: [
      {
        keys: 'Up, Down',
        action: 'Change the selection.',
      },
      {
        keys: 'Space, Alt+Down',
        action: 'Open the list.',
      },
    ],
    notes: 'A native select; give it a visible label.',
  },
};
