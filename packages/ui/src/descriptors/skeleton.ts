import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.skeleton`: A placeholder shape while content loads. */
export const skeletonDescriptor: ComponentDescriptor = {
  key: 'kn.skeleton',
  displayName: 'Skeleton',
  description: 'A placeholder shape while content loads.',
  category: 'primitives',
  icon: 'loader',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Skeleton',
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
    pattern: 'none',
    keyboard: [],
    notes: 'Decorative (aria-hidden); the busy region carries aria-busy.',
  },
};
