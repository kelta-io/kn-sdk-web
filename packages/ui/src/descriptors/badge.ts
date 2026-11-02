import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.badge`: A short status label with a tone. */
export const badgeDescriptor: ComponentDescriptor = {
  key: 'kn.badge',
  displayName: 'Badge',
  description: 'A short status label with a tone.',
  category: 'primitives',
  icon: 'star',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Badge',
  },
  propsSchema: {
    type: 'object',
    properties: {
      tone: {
        enum: ['danger', 'neutral', 'primary', 'success', 'warning'],
        title: 'Tone',
        default: 'neutral',
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The label.',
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
    notes: 'Plain text; the tone is never the only signal.',
  },
};
