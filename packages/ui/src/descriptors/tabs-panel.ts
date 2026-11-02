import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.tabs-panel`: One tab's panel. */
export const tabsPanelDescriptor: ComponentDescriptor = {
  key: 'kn.tabs-panel',
  displayName: 'Tabs panel',
  description: "One tab's panel.",
  category: 'layout',
  icon: 'folder',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'TabsPanel',
  },
  propsSchema: {
    type: 'object',
    properties: {
      value: {
        type: 'string',
        title: 'Value',
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
    required: ['value'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: "The panel's content.",
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'tabpanel',
    keyboard: [],
    notes: 'Labelled by its tab.',
  },
};
