import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.menu-label`: A heading inside a menu. */
export const menuLabelDescriptor: ComponentDescriptor = {
  key: 'kn.menu-label',
  displayName: 'Menu label',
  description: 'A heading inside a menu.',
  category: 'primitives',
  icon: 'menu',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'MenuLabel',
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
      description: 'The label text.',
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
    notes: 'Text that labels the items after it; not focusable.',
  },
};
