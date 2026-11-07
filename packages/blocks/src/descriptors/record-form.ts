import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-form`: Creates a record, or edits one with an id, from the collection's schema with client checks and server errors per field. */
export const recordFormDescriptor: ComponentDescriptor = {
  key: 'kn.record-form',
  displayName: 'Record form',
  description:
    "Creates a record, or edits one with an id, from the collection's schema with client checks and server errors per field.",
  category: 'data',
  icon: 'pencil',
  version: '1.2.0',
  placements: ['route', 'view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordForm',
  },
  propsSchema: {
    type: 'object',
    properties: {
      collection: {
        type: 'string',
        title: 'Collection',
        'x-kn-ref': {
          type: 'collections',
          by: 'key',
          scope: 'tenant',
          onDelete: 'restrict',
        },
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      id: {
        type: 'string',
        title: 'Record id',
        description: 'The record to edit; without it the form creates one.',
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      routes: {
        type: 'object',
        title: 'Routes',
        description:
          'The names of the sibling list, detail, new and edit routes; the shell fills their `collection` and `id` parameters.',
        properties: {
          detail: {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
          edit: {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
          list: {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
          'new': {
            type: 'string',
            'x-kn-ref': {
              type: 'ui-routes',
              by: 'key',
              scope: 'tenant',
              onDelete: 'restrict',
            },
          },
        },
        required: ['list'],
        additionalProperties: false,
        'x-kn-order': 2,
      },
      fieldControls: {
        type: 'object',
        title: 'Field controls',
        description:
          "Per field name: options of its control. `filter` narrows a reference's choices (field name to value, `eq`).",
        additionalProperties: {
          type: 'object',
          properties: {
            filter: {
              type: 'object',
              additionalProperties: {
                type: 'string',
                'x-kn-bindable': true,
              },
            },
          },
          additionalProperties: false,
        },
        'x-kn-order': 3,
      },
      slots: {
        type: 'boolean',
        title: 'Slot assignments',
        description: "A route asks for its area's slot assignments (the shell reads it); default false.",
        'x-kn-order': 4,
      },
    },
    additionalProperties: false,
    required: ['collection'],
  },
  events: [],
  slots: [
    {
      name: 'sections',
      description: 'Replaces the flat fields: record sections holding record controls.',
      multiple: true,
    },
  ],
  testIds: {
    root: 'record-form',
    parts: [
      {
        id: 'cancel-button',
        description: 'Leaves without saving.',
      },
      {
        id: 'error-message',
        description: 'The load error, with Retry.',
      },
      {
        id: 'field-{field}',
        description: "A field's control.",
      },
      {
        id: 'form-fields',
        description: 'The controls.',
      },
      {
        id: 'save-button',
        description: 'Saves the record.',
      },
    ],
  },
  a11y: {
    pattern: 'form',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves through the controls in field order, then Save and Cancel.',
      },
      {
        keys: 'Enter',
        action: 'In a single-line input, submits.',
      },
    ],
    notes:
      'Every control has a visible label; its description and error are tied by aria-describedby and aria-invalid marks an error; the error summary is role="alert" with links to the fields.',
  },
};
