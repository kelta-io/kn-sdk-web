import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.toaster`: Where toasts appear; the shell renders one. */
export const toasterDescriptor: ComponentDescriptor = {
  key: 'kn.toaster',
  displayName: 'Toaster',
  description: 'Where toasts appear; the shell renders one.',
  category: 'primitives',
  icon: 'info',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Toaster',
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
    pattern: 'status',
    keyboard: [],
    notes: 'Each toast is role="status" (polite) inside a labelled notifications region; toasts never take focus.',
  },
};
