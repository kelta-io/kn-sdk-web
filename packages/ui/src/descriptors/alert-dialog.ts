import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.alert-dialog`: A confirmation that interrupts: confirm or cancel. */
export const alertDialogDescriptor: ComponentDescriptor = {
  key: 'kn.alert-dialog',
  displayName: 'Alert dialog',
  description: 'A confirmation that interrupts: confirm or cancel.',
  category: 'primitives',
  icon: 'triangle-alert',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'AlertDialog',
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
      confirmLabel: {
        type: 'string',
        title: 'Confirm label',
        'x-kn-order': 3,
      },
      cancelLabel: {
        type: 'string',
        title: 'Cancel label',
        'x-kn-order': 4,
      },
      tone: {
        enum: ['danger', 'primary'],
        title: 'Tone',
        description: 'danger for a destructive action.',
        'x-kn-order': 5,
      },
      busy: {
        type: 'boolean',
        title: 'Busy',
        default: false,
        'x-kn-order': 6,
      },
      confirmTestId: {
        type: 'string',
        title: 'Confirm test id',
        description: "The confirm button's data-testid.",
        'x-kn-order': 7,
      },
    },
    additionalProperties: false,
    required: ['confirmLabel', 'description', 'open', 'title'],
  },
  events: [
    {
      name: 'confirm',
      description: 'The user confirmed.',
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
  slots: [
    {
      name: 'children',
      description: 'Extra content under the description.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'alertdialog',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Cycles between Cancel and confirm; focus starts on Cancel.',
      },
      {
        keys: 'Escape',
        action: 'Cancels.',
      },
    ],
    notes: 'Labelled by the title and described by the description.',
  },
};
