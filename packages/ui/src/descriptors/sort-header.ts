import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.sort-header`: A column header whose button sorts by the column. */
export const sortHeaderDescriptor: ComponentDescriptor = {
  key: 'kn.sort-header',
  displayName: 'Sort header',
  description: 'A column header whose button sorts by the column.',
  category: 'primitives',
  icon: 'arrow-up-down',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'SortHeader',
  },
  propsSchema: {
    type: 'object',
    properties: {
      label: {
        type: 'string',
        title: 'Label',
        'x-kn-order': 0,
      },
      direction: {
        enum: ['ascending', 'descending', 'none'],
        title: 'Direction',
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['direction', 'label'],
  },
  events: [
    {
      name: 'sort',
      description: 'The user asked to sort by the column.',
      payloadSchema: null,
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'columnheader',
    keyboard: [
      {
        keys: 'Enter, Space',
        action: 'Sorts by the column.',
      },
    ],
    notes: 'The sorted header carries aria-sort.',
  },
};
