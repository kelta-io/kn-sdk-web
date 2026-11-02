import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.live-region`: Announces a message to screen readers without moving focus. */
export const liveRegionDescriptor: ComponentDescriptor = {
  key: 'kn.live-region',
  displayName: 'Live region',
  description: 'Announces a message to screen readers without moving focus.',
  category: 'primitives',
  icon: 'info',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'LiveRegion',
  },
  propsSchema: {
    type: 'object',
    properties: {
      message: {
        type: 'string',
        title: 'Message',
        'x-kn-order': 0,
      },
      politeness: {
        enum: ['assertive', 'polite'],
        title: 'Politeness',
        default: 'polite',
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['message'],
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'status',
    keyboard: [],
    notes: 'role="status" (polite) or an assertive live region.',
  },
};
