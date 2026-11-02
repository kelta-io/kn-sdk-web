import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.record-conflict-dialog`: Says the record changed since it was loaded: keep editing or reload the latest. */
export const recordConflictDialogDescriptor: ComponentDescriptor = {
  key: 'kn.record-conflict-dialog',
  displayName: 'Record conflict dialog',
  description: 'Says the record changed since it was loaded: keep editing or reload the latest.',
  category: 'data',
  icon: 'refresh',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'RecordConflictDialog',
  },
  propsSchema: {
    type: 'object',
    properties: {
      open: {
        type: 'boolean',
        title: 'Open',
        'x-kn-order': 0,
      },
      busy: {
        type: 'boolean',
        title: 'Busy',
        default: false,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['open'],
  },
  events: [
    {
      name: 'keepEditing',
      description: 'Close the prompt and keep the edits.',
      payloadSchema: null,
    },
    {
      name: 'reload',
      description: 'Discard the edits and load the latest version.',
      payloadSchema: null,
    },
  ],
  slots: [],
  testIds: {
    root: 'record-conflict-dialog',
    parts: [],
  },
  a11y: {
    pattern: 'dialog',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Cycles Close, Keep editing and Reload latest.',
      },
      {
        keys: 'Escape',
        action: 'Keeps editing.',
      },
    ],
    notes: 'Labelled by its title and described by its text.',
  },
};
