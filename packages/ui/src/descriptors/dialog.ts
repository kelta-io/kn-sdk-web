import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.dialog`: A modal dialog with a title, a description, content and footer buttons. */
export const dialogDescriptor: ComponentDescriptor = {
  key: 'kn.dialog',
  displayName: 'Dialog',
  description: 'A modal dialog with a title, a description, content and footer buttons.',
  category: 'primitives',
  icon: 'layers',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Dialog',
  },
  propsSchema: {
    type: 'object',
    properties: {
      open: {
        type: 'boolean',
        title: 'Open',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      title: {
        type: 'string',
        title: 'Title',
        'x-kn-order': 1,
      },
      description: {
        type: 'string',
        title: 'Description',
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
    required: ['open', 'title'],
  },
  events: [
    {
      name: 'openChange',
      description: 'The dialog asks to open or close (Escape, the close button).',
      payloadSchema: {
        type: 'boolean',
      },
    },
  ],
  slots: [
    {
      name: 'children',
      description: "The dialog's content.",
      multiple: true,
    },
    {
      name: 'footer',
      description: 'Buttons at the bottom.',
      multiple: true,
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
        keys: 'Tab',
        action: 'Cycles inside the dialog.',
      },
      {
        keys: 'Escape',
        action: 'Closes it; focus returns to the opener.',
      },
    ],
    notes: 'aria-modal, labelled by the title, described by the description; focus is trapped while open.',
  },
};
