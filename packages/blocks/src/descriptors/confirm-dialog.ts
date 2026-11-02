import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.confirm-dialog`: Confirms a destructive action, and asks again when the server wants a second confirmation. */
export const confirmDialogDescriptor: ComponentDescriptor = {
  key: 'kn.confirm-dialog',
  displayName: 'Confirm dialog',
  description: 'Confirms a destructive action, and asks again when the server wants a second confirmation.',
  category: 'data',
  icon: 'triangle-alert',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'ConfirmDialog',
  },
  propsSchema: {
    type: 'object',
    properties: {
      open: {
        type: 'boolean',
        title: 'Open',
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
      confirmLabel: {
        type: 'string',
        title: 'Confirm label',
        description: 'Default Delete.',
        'x-kn-order': 3,
      },
    },
    additionalProperties: false,
    required: ['description', 'open', 'title'],
  },
  events: [
    {
      name: 'confirm',
      description: 'Run the action; true on the second run after the server asked to confirm again.',
      payloadSchema: {
        type: 'boolean',
      },
    },
    {
      name: 'done',
      description: 'The action succeeded and the dialog closed.',
      payloadSchema: null,
    },
    {
      name: 'openChange',
      description: 'The dialog asks to open or close.',
      payloadSchema: {
        type: 'boolean',
      },
    },
  ],
  slots: [],
  testIds: {
    root: null,
    parts: [
      {
        id: 'confirm-dialog-confirm',
        description: 'The confirm button.',
      },
    ],
  },
  a11y: {
    pattern: 'alertdialog',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves between Cancel and confirm; focus starts on Cancel.',
      },
      {
        keys: 'Escape',
        action: 'Cancels.',
      },
    ],
    notes: 'Labelled by its title and described by its text; a second confirmation takes focus the same way.',
  },
};
