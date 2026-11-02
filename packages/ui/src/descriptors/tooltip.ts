import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.tooltip`: A short hint shown on hover and focus of its child. */
export const tooltipDescriptor: ComponentDescriptor = {
  key: 'kn.tooltip',
  displayName: 'Tooltip',
  description: 'A short hint shown on hover and focus of its child.',
  category: 'primitives',
  icon: 'info',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Tooltip',
  },
  propsSchema: {
    type: 'object',
    properties: {
      content: {
        type: 'string',
        title: 'Content',
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
    required: ['content'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The element the tooltip describes.',
      multiple: false,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'tooltip',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Focusing the child shows the tooltip.',
      },
      {
        keys: 'Escape',
        action: 'Hides it.',
      },
    ],
    notes: 'Tied by aria-describedby; never the only label.',
  },
};
