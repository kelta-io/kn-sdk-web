import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.column-chooser`: Show, hide and order a list's columns; never fewer than one. */
export const columnChooserDescriptor: ComponentDescriptor = {
  key: 'kn.column-chooser',
  displayName: 'Column chooser',
  description:
    "Shows, hides and orders a list's columns by pointer or keyboard; the last shown column cannot be hidden. Controlled: it calls no record API.",
  category: 'data',
  icon: 'list',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'ColumnChooser',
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
      value: {
        type: 'array',
        title: 'Columns',
        description: "The shown field names, in order; default the list's default columns.",
        items: { type: 'string' },
        uniqueItems: true,
        minItems: 1,
        maxItems: 50,
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['collection'],
  },
  events: [
    {
      name: 'change',
      description: 'The shown field names after a change, in order; at least one.',
      payloadSchema: { type: 'array', items: { type: 'string' }, minItems: 1 },
    },
  ],
  slots: [],
  testIds: {
    root: 'column-chooser',
    parts: [
      {
        id: 'column-down-{field}',
        description: 'Moves a shown column one place later.',
      },
      {
        id: 'column-toggle-{field}',
        description: 'A checkbox that shows or hides a column; disabled on the last shown one.',
      },
      {
        id: 'column-up-{field}',
        description: 'Moves a shown column one place earlier.',
      },
    ],
  },
  a11y: {
    pattern: 'dialog',
    keyboard: [
      {
        keys: 'Enter, Space',
        action: 'On the Columns button, opens the chooser; on a checkbox, shows or hides; on Up or Down, moves.',
      },
      {
        keys: 'Escape',
        action: 'Closes the chooser and returns the focus to its button.',
      },
    ],
    notes:
      'A non-modal popover; each column is a labelled checkbox and two buttons named "Move <field> up" and "Move <field> down". A moved column keeps the focus on its button.',
  },
};
