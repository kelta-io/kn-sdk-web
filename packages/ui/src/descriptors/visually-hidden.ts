import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.visually-hidden`: Text that only screen readers read. */
export const visuallyHiddenDescriptor: ComponentDescriptor = {
  key: 'kn.visually-hidden',
  displayName: 'Visually hidden',
  description: 'Text that only screen readers read.',
  category: 'primitives',
  icon: 'square',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'VisuallyHidden',
  },
  propsSchema: {
    type: 'object',
    properties: {},
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The hidden text.',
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
    notes: 'Not focusable; screen readers read the text in place.',
  },
};
