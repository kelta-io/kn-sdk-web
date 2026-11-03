import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.field-control`: The input for one field, picked by its field type's renderer. */
export const fieldControlDescriptor: ComponentDescriptor = {
  key: 'kn.field-control',
  displayName: 'Field control',
  description: "The input for one field, picked by its field type's renderer.",
  category: 'data',
  icon: 'pencil',
  version: '1.2.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'FieldControl',
  },
  propsSchema: {
    type: 'object',
    properties: {
      recordValues: {
        type: 'object',
        title: 'Current record values',
        description: 'Values used by picklist dependency whitelists.',
        'x-kn-order': 7,
      },
      diagnostic: {
        type: 'object',
        title: 'Formula diagnostic',
        description: 'The generated resource meta.formulaErrors entry for this field, only when its value is present.',
        'x-kn-order': 8,
      },
      field: {
        type: 'object',
        title: 'Field',
        description: 'The field as the collection schema serves it (`GET /api/collection-definitions/{name}`).',
        'x-kn-order': 0,
      },
      value: {
        title: 'Value',
        description: "The control's value: text, a boolean, a reference's id or null, string arrays, or parts.",
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      id: {
        type: 'string',
        title: 'Control id',
        'x-kn-order': 2,
      },
      error: {
        type: ['string', 'null'],
        title: 'Error',
        'x-kn-order': 3,
      },
      filter: {
        type: 'object',
        title: 'Filter',
        description: "A reference's filter on the target (field name to value, `eq`).",
        additionalProperties: {
          type: 'string',
        },
        'x-kn-order': 4,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-order': 5,
      },
      focusOnMount: {
        type: 'boolean',
        title: 'Focus on mount',
        default: false,
        'x-kn-order': 6,
      },
    },
    additionalProperties: false,
    required: ['field', 'id', 'value'],
  },
  events: [
    {
      name: 'blur',
      description: 'Focus left the control.',
      payloadSchema: null,
    },
    {
      name: 'change',
      description: 'The value changed.',
      payloadSchema: null,
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [
      {
        id: 'field-{field}',
        description: 'The control; a control of several inputs adds `-<part>` for each companion input.',
      },
    ],
  },
  a11y: {
    pattern: 'none',
    keyboard: [
      {
        keys: 'Typing',
        action: 'Edits a native input.',
      },
      {
        keys: 'Space',
        action: 'Toggles a checkbox.',
      },
      {
        keys: 'Down, Enter, Escape',
        action: "Open, choose and close a reference's combobox.",
      },
      {
        keys: 'Ctrl/Cmd+B, I, U',
        action: 'Bold, italic and underline in rich text.',
      },
    ],
    notes:
      'Native inputs with a visible label; description and error by aria-describedby; aria-invalid and aria-required when they apply; a reference is the combobox pattern.',
  },
};
