import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.menu-separator`: A line between groups of menu items. */
export const menuSeparatorDescriptor: ComponentDescriptor = {
  key: 'kn.menu-separator',
  displayName: 'Menu separator',
  description: 'A line between groups of menu items.',
  category: 'primitives',
  icon: 'menu',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'MenuSeparator',
  },
  propsSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'separator',
    keyboard: [],
    notes: 'Not focusable.',
  },
};
