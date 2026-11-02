import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.icon`: An icon of the catalog's set by name; an unknown name shows the default icon. */
export const iconDescriptor: ComponentDescriptor = {
  key: 'kn.icon',
  displayName: 'Icon',
  description: "An icon of the catalog's set by name; an unknown name shows the default icon.",
  category: 'primitives',
  icon: 'star',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Icon',
  },
  propsSchema: {
    type: 'object',
    properties: {
      name: {
        type: ['string', 'null'],
        title: 'Name',
        'x-kn-order': 0,
      },
      label: {
        type: 'string',
        title: 'Label',
        description: 'An accessible name; without one the icon is decorative.',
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
    notes: 'Decorative (aria-hidden) without a label; role="img" with one. Not focusable.',
  },
};
