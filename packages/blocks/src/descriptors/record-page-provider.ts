import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-page-provider`: Gives the record blocks under a host route its route names, record actions and slot items. */
export const recordPageProviderDescriptor: ComponentDescriptor = {
  key: 'kn.record-page-provider',
  displayName: 'Record page provider',
  description: 'Gives the record blocks under a host route its route names, record actions and slot items.',
  category: 'providers',
  icon: 'box',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordPageProvider',
  },
  propsSchema: {
    type: 'object',
    properties: {
      routes: {
        type: 'object',
        title: 'Routes',
        description: 'The route names of the page: list, detail, new and edit.',
        'x-kn-order': 0,
      },
      actions: {
        type: 'array',
        title: 'Record actions',
        items: {
          type: 'string',
        },
        'x-kn-order': 1,
      },
      tab: {
        type: 'string',
        title: 'Open tab',
        description: 'The value of `?tab=`.',
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
    required: [],
  },
  events: [
    {
      name: 'tabChange',
      description: 'The user chose a tab; its name.',
      payloadSchema: {
        type: 'string',
      },
    },
  ],
  slots: [
    {
      name: 'children',
      description: 'The page.',
      multiple: true,
    },
    {
      name: 'rail',
      description: 'Slot items of the record rail.',
      multiple: true,
    },
    {
      name: 'sections',
      description: 'Slot items after the form fields.',
      multiple: true,
    },
    {
      name: 'toolbar',
      description: "Slot items of the list's toolbar.",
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
  },
};
