import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.json-schema-form`: A form generated from a JSON Schema, for setup code (specs p2/19, p2/35). */
export const jsonSchemaFormDescriptor: ComponentDescriptor = {
  key: 'kn.json-schema-form',
  displayName: 'JSON Schema form',
  description: 'A form generated from a JSON Schema and the x-kn vocabulary; the server stays the validator.',
  category: 'data',
  icon: 'list',
  version: '1.2.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'JsonSchemaForm',
  },
  propsSchema: {
    type: 'object',
    properties: {
      idPrefix: {
        type: 'string',
        title: 'Id prefix',
        'x-kn-order': 0,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        'x-kn-order': 1,
      },
      formula: {
        type: 'object',
        title: 'Collection a formula widget checks against',
        'x-kn-order': 2,
      },
      collection: {
        type: 'string',
        title: 'Collection whose fields the field-names and field-map widgets list',
        description: 'A widget with x-kn-collection-from lists the collection its sibling member names instead.',
        'x-kn-order': 3,
      },
    },
    required: ['idPrefix'],
    additionalProperties: false,
  },
  events: [],
  slots: [],
  testIds: { root: null, parts: [] },
  a11y: {
    pattern: 'none',
    keyboard: [],
    notes: 'Every control is labelled by its schema title; errors are tied by aria-describedby.',
  },
};
