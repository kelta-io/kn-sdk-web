import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.card`: A bordered surface for a block of content. */
export const cardDescriptor: ComponentDescriptor = {
  key: 'kn.card',
  displayName: 'Card',
  description: 'A bordered surface for a block of content.',
  category: 'layout',
  icon: 'square',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Card',
  },
  propsSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: "The card's content.",
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'none',
    keyboard: [],
    notes: 'A plain region of content.',
  },
};
