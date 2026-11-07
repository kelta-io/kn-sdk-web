import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-control`: One field's control in a record form view, with the form's checks and server errors. */
export const recordControlDescriptor: ComponentDescriptor = {
  key: 'kn.record-control',
  displayName: 'Record control',
  description: "One field's control in a record form view, with the form's checks and server errors.",
  category: 'data',
  icon: 'pencil',
  version: '1.0.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordControl',
  },
  propsSchema: {
    type: 'object',
    properties: {
      field: {
        type: 'string',
        title: 'Field',
        description: "The field's name in the form's collection.",
        'x-kn-order': 0,
      },
      label: {
        type: 'string',
        title: 'Label',
        description: "Replaces the field's name on this page.",
        maxLength: 200,
        'x-kn-order': 1,
      },
      help: {
        type: 'string',
        title: 'Help',
        maxLength: 500,
        'x-kn-order': 2,
      },
      span: {
        type: 'integer',
        title: 'Span',
        description: 'Columns of its section the field takes; never more than the section has.',
        minimum: 1,
        maximum: 4,
        default: 1,
        'x-kn-order': 3,
      },
      readOnly: {
        type: 'boolean',
        title: 'Read only',
        description: 'Shows the value without a control. It can only narrow what the caller may do.',
        'x-kn-order': 4,
      },
      required: {
        type: 'boolean',
        title: 'Required',
        description: 'Adds a client check; the server keeps its own rules.',
        'x-kn-order': 5,
      },
    },
    additionalProperties: false,
    required: ['field'],
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [
      {
        id: 'field-{field}',
        description: "The field's control.",
      },
      {
        id: 'record-control-unknown',
        description: 'The placeholder of a field the collection does not have.',
      },
      {
        id: 'record-control-{field}',
        description: 'The control or read-only value.',
      },
    ],
  },
  a11y: {
    pattern: 'form',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves to the control.',
      },
    ],
    notes: "The field's control keeps its visible label, description and error.",
  },
};
