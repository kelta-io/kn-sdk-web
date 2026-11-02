import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.avatar`: A person's picture, or their initials when there is none. */
export const avatarDescriptor: ComponentDescriptor = {
  key: 'kn.avatar',
  displayName: 'Avatar',
  description: "A person's picture, or their initials when there is none.",
  category: 'primitives',
  icon: 'user',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Avatar',
  },
  propsSchema: {
    type: 'object',
    properties: {
      name: {
        type: 'string',
        title: 'Name',
        description: 'The accessible name and the source of the initials.',
        'x-kn-order': 0,
      },
      src: {
        type: 'string',
        title: 'Image URL',
        format: 'uri',
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['name'],
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'img',
    keyboard: [],
    notes: "Named by the person's name; the initials are hidden behind it.",
  },
};
