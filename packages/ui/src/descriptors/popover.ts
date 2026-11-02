import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.popover`: Floating content opened by a trigger. */
export const popoverDescriptor: ComponentDescriptor = {
  key: 'kn.popover',
  displayName: 'Popover',
  description: 'Floating content opened by a trigger.',
  category: 'primitives',
  icon: 'layers',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Popover',
  },
  propsSchema: {
    type: 'object',
    properties: {
      open: {
        type: 'boolean',
        title: 'Open',
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'openChange',
      description: 'The popover opened or closed.',
      payloadSchema: {
        type: 'boolean',
      },
    },
  ],
  slots: [
    {
      name: 'children',
      description: "The popover's content.",
      multiple: true,
    },
    {
      name: 'trigger',
      description: 'The element that opens it (a Button).',
      multiple: false,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'dialog',
    keyboard: [
      {
        keys: 'Enter, Space',
        action: 'On the trigger, toggles it.',
      },
      {
        keys: 'Escape',
        action: 'Closes it.',
      },
    ],
    notes: 'A non-modal dialog tied to its trigger.',
  },
};
