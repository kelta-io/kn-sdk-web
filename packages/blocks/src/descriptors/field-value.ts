import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.field-value`: Shows one field's value by its field type's formatter. */
export const fieldValueDescriptor: ComponentDescriptor = {
  key: 'kn.field-value',
  displayName: 'Field value',
  description: "Shows one field's value by its field type's formatter.",
  category: 'data',
  icon: 'file',
  version: '1.1.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'FieldValue',
  },
  propsSchema: {
    type: 'object',
    properties: {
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
        description: 'The attribute as the record API serves it.',
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      reference: {
        type: 'object',
        title: 'Reference',
        description: "A reference's target and its display value; without it a reference shows its id.",
        properties: {
          collection: {
            type: 'string',
          },
          id: {
            type: 'string',
          },
          label: {
            type: 'string',
          },
        },
        required: ['collection', 'id', 'label'],
        additionalProperties: false,
        'x-kn-order': 2,
      },
      linkReference: {
        type: 'boolean',
        title: 'Link reference',
        description: 'False inside another control: the reference is not a link.',
        default: true,
        'x-kn-order': 3,
      },
      attributes: {
        type: 'object',
        title: 'Attributes',
        description: "The record's attributes, for a value's companions.",
        'x-kn-order': 4,
      },
      map: {
        type: 'boolean',
        title: 'Map',
        description: 'A geolocation shows the static map when the map settings allow.',
        default: false,
        'x-kn-order': 5,
      },
    },
    additionalProperties: false,
    required: ['field', 'value'],
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'none',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Reaches a link (a linked reference, phone, email, url).',
      },
    ],
    notes:
      'Plain text; an empty value is an em dash; JSON is preformatted text; rich text is its text, never HTML; a map image is decorative.',
  },
};
