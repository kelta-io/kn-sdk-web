import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.textarea`: A multi-line text input with the catalog's look. */
export const textareaDescriptor: ComponentDescriptor = {
  key: 'kn.textarea',
  displayName: 'Text area',
  description: "A multi-line text input with the catalog's look.",
  category: 'primitives',
  icon: 'pencil',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Textarea',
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
      rows: {
        type: 'integer',
        title: 'Rows',
        minimum: 1,
        'x-kn-order': 2,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-order': 3,
      },
      readOnly: {
        type: 'boolean',
        title: 'Read only',
        default: false,
        'x-kn-order': 4,
      },
      required: {
        type: 'boolean',
        title: 'Required',
        default: false,
        'x-kn-order': 5,
      },
      name: {
        type: 'string',
        title: 'Name',
        'x-kn-order': 6,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'blur',
      description: 'Focus left the text area.',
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
        action: 'Edits the text; Enter adds a line.',
      },
    ],
    notes: 'A native textarea (aria-multiline); give it a visible label.',
  },
};
