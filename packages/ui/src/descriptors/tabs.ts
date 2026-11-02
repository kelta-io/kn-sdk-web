import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.tabs`: A tab list that switches between panels. */
export const tabsDescriptor: ComponentDescriptor = {
  key: 'kn.tabs',
  displayName: 'Tabs',
  description: 'A tab list that switches between panels.',
  category: 'layout',
  icon: 'folder',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Tabs',
  },
  propsSchema: {
    type: 'object',
    properties: {
      value: {
        type: 'string',
        title: 'Value',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      label: {
        type: 'string',
        title: 'Label',
        'x-kn-order': 1,
      },
      tabs: {
        type: 'array',
        title: 'Tabs',
        items: {
          type: 'object',
          properties: {
            value: {
              type: 'string',
            },
            label: {
              type: 'string',
            },
            testId: {
              type: 'string',
            },
          },
          additionalProperties: false,
          required: ['label', 'value'],
        },
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
    required: ['label', 'tabs', 'value'],
  },
  events: [
    {
      name: 'valueChange',
      description: 'The user selected a tab.',
      payloadSchema: {
        type: 'string',
      },
    },
  ],
  slots: [
    {
      name: 'children',
      description: 'The tab panels.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'tabs',
    keyboard: [
      {
        keys: 'Left, Right',
        action: 'Move and select.',
      },
      {
        keys: 'Home, End',
        action: 'Jump to the first or last tab.',
      },
    ],
    notes: 'A labelled tablist of tabs controlling tabpanels.',
  },
};
