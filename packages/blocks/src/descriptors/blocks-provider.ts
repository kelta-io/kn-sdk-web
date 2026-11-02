import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.blocks-provider`: Gives the data blocks the shell's navigation, the caller's permissions, record actions, fallbacks and settings. */
export const blocksProviderDescriptor: ComponentDescriptor = {
  key: 'kn.blocks-provider',
  displayName: 'Blocks provider',
  description:
    "Gives the data blocks the shell's navigation, the caller's permissions, record actions, fallbacks and settings.",
  category: 'providers',
  icon: 'box',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'BlocksProvider',
  },
  propsSchema: {
    type: 'object',
    properties: {
      permissions: {
        type: 'object',
        title: 'Permissions',
        description: "The caller's principal-permissions attributes.",
        'x-kn-order': 0,
      },
      settings: {
        type: 'object',
        title: 'Settings',
        description: "The caller's client settings by key.",
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['permissions'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The tree with the blocks.',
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
    notes: 'Renders nothing of its own. Navigation, record actions and fallbacks are code only.',
  },
};
