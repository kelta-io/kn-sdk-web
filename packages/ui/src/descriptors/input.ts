import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.input`: A single-line text input with the catalog's look. */
export const inputDescriptor: ComponentDescriptor = {
  key: 'kn.input',
  displayName: 'Input',
  description: "A single-line text input with the catalog's look.",
  category: 'primitives',
  icon: 'pencil',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Input',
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
      placeholder: {
        type: 'string',
        title: 'Placeholder',
        'x-kn-order': 1,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-order': 2,
      },
      readOnly: {
        type: 'boolean',
        title: 'Read only',
        default: false,
        'x-kn-order': 3,
      },
      required: {
        type: 'boolean',
        title: 'Required',
        default: false,
        'x-kn-order': 4,
      },
      name: {
        type: 'string',
        title: 'Name',
        'x-kn-order': 5,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'blur',
      description: 'Focus left the input.',
      payloadSchema: null,
    },
    {
      name: 'change',
      description: 'The text changed.',
      payloadSchema: null,
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'textbox',
    keyboard: [
      {
        keys: 'Typing',
        action: 'Edits the text.',
      },
    ],
    notes: 'A native input; give it a visible label (Field does).',
  },
};
