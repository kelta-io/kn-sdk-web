import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.menu-tree`: Edits one menu's item tree. */
export const menuTreeDescriptor: ComponentDescriptor = {
  key: 'kn.menu-tree',
  displayName: 'Menu tree',
  description: "Edits one menu's item tree by keyboard, with a visible error at each item.",
  category: 'data',
  icon: 'list',
  version: '1.0.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/blocks',
    name: 'MenuTree',
  },
  propsSchema: {
    type: 'object',
    properties: {
      id: {
        type: 'string',
        title: 'Menu',
        description: 'The ui-menus row to edit.',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
    required: ['id'],
  },
  events: [
    {
      name: 'saved',
      description: 'The tree was saved.',
      payloadSchema: null,
    },
  ],
  slots: [],
  testIds: {
    root: 'menu-tree',
    parts: [
      { id: 'menu-tree-add', description: 'Adds a link.' },
      { id: 'menu-tree-add-group', description: 'Adds a group.' },
      { id: 'menu-tree-item-{key}', description: 'One item.' },
      { id: 'menu-tree-save', description: 'Saves the tree.' },
    ],
  },
  a11y: {
    pattern: 'tree',
    keyboard: [
      {
        keys: 'Tab',
        action: "Moves through each item's fields and its move, indent, outdent and remove buttons.",
      },
      {
        keys: 'Enter, Space',
        action: 'Runs the focused button.',
      },
    ],
    notes: 'Each control is named; a refusal shows at its item as an alert.',
  },
};
