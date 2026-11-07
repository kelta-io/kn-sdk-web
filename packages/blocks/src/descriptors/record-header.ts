import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-header`: The page's h1 from chosen fields, with an avatar and meta values. */
export const recordHeaderDescriptor: ComponentDescriptor = {
  key: 'kn.record-header',
  displayName: 'Record header',
  description: "The page's h1 from chosen fields, with an avatar and meta values.",
  category: 'data',
  icon: 'file',
  version: '1.0.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordHeader',
  },
  propsSchema: {
    type: 'object',
    properties: {
      titleFields: {
        type: 'array',
        title: 'Title fields',
        description: 'Joined by a space into the h1; without a value, the display value.',
        items: {
          type: 'string',
        },
        uniqueItems: true,
        'x-kn-order': 0,
      },
      avatarField: {
        type: 'string',
        title: 'Avatar field',
        description: 'A field holding an image URL.',
        'x-kn-order': 1,
      },
      metaFields: {
        type: 'array',
        title: 'Meta fields',
        description: 'Shown under the title; an empty one drops.',
        items: {
          type: 'string',
        },
        uniqueItems: true,
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
    required: [],
  },
  events: [],
  slots: [],
  testIds: {
    root: 'record-header',
    parts: [],
  },
  a11y: {
    pattern: 'none',
    keyboard: [],
    notes: 'The title is the h1; the avatar is an image named by the title.',
  },
};
