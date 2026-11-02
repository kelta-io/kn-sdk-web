import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.error-message`: An error with its detail, the request id to copy and an optional retry. */
export const errorMessageDescriptor: ComponentDescriptor = {
  key: 'kn.error-message',
  displayName: 'Error message',
  description: 'An error with its detail, the request id to copy and an optional retry.',
  category: 'primitives',
  icon: 'circle-alert',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'ErrorMessage',
  },
  propsSchema: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        title: 'Title',
        'x-kn-order': 0,
      },
      detail: {
        type: ['string', 'null'],
        title: 'Detail',
        'x-kn-order': 1,
      },
      requestId: {
        type: ['string', 'null'],
        title: 'Request id',
        description: "The response's X-Request-Id, shown and copyable.",
        'x-kn-order': 2,
      },
      retryLabel: {
        type: 'string',
        title: 'Retry label',
        'x-kn-order': 3,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'retry',
      description: 'The user chose Retry; without a handler there is no Retry button.',
      payloadSchema: null,
    },
  ],
  slots: [
    {
      name: 'children',
      description: 'Extra content below the detail.',
      multiple: true,
    },
  ],
  testIds: {
    root: 'error-message',
    parts: [],
  },
  a11y: {
    pattern: 'alert',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves to Copy and Retry.',
      },
    ],
    notes: 'role="alert", so it is announced when it appears.',
  },
};
