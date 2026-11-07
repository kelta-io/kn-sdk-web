import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.related-list`: The child records that reference the page's record, under the child's own authorization. It links to the full list when more rows exist. */
export const relatedListDescriptor: ComponentDescriptor = {
  key: 'kn.related-list',
  displayName: 'Related list',
  description:
    "The child records that reference the page's record, under the child's own authorization. It links to the full list when more rows exist.",
  category: 'data',
  icon: 'list',
  version: '1.0.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'RelatedList',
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
        'x-kn-order': 0,
      },
      field: {
        type: 'string',
        title: 'Reference field',
        description: "The child's reference to this record's collection.",
        'x-kn-order': 1,
      },
      columns: {
        type: 'array',
        title: 'Columns',
        description: 'Field names; default the display field and up to seven others.',
        items: {
          type: 'string',
        },
        uniqueItems: true,
        'x-kn-order': 2,
      },
      sortField: {
        type: 'string',
        title: 'Sort field',
        'x-kn-order': 3,
      },
      sortDirection: {
        type: 'string',
        title: 'Sort direction',
        enum: ['asc', 'desc'],
        default: 'asc',
        'x-kn-order': 4,
      },
      limit: {
        type: 'integer',
        title: 'Rows',
        minimum: 1,
        maximum: 200,
        default: 5,
        'x-kn-order': 5,
      },
      title: {
        type: 'string',
        title: 'Title',
        description: "Default the child collection's name.",
        maxLength: 200,
        'x-kn-order': 6,
      },
    },
    additionalProperties: false,
    required: ['collection', 'field'],
  },
  events: [],
  slots: [],
  testIds: {
    root: 'related-list',
    parts: [
      {
        id: 'error-message',
        description: 'The load error, with Retry.',
      },
      {
        id: 'related-more',
        description: 'Opens the full list when more rows exist.',
      },
      {
        id: 'related-row-{index}',
        description: 'One child record.',
      },
    ],
  },
  a11y: {
    pattern: 'none',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves to each record link and the full list link.',
      },
    ],
    notes: 'A section labelled by its h2 with a native table.',
  },
};
