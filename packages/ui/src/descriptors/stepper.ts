import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.stepper`: The steps of a flow with the current one marked. */
export const stepperDescriptor: ComponentDescriptor = {
  key: 'kn.stepper',
  displayName: 'Stepper',
  description: 'The steps of a flow with the current one marked.',
  category: 'layout',
  icon: 'list-ordered',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Stepper',
  },
  propsSchema: {
    type: 'object',
    properties: {
      steps: {
        type: 'array',
        title: 'Steps',
        items: {
          type: 'object',
          properties: {
            label: {
              type: 'string',
            },
          },
          additionalProperties: false,
          required: ['label'],
        },
        'x-kn-order': 0,
      },
      current: {
        type: 'integer',
        title: 'Current',
        description: '1-based.',
        minimum: 1,
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
      circleTestIdPrefix: {
        type: 'string',
        title: 'Circle test id prefix',
        description: "Step n's circle gets the data-testid <prefix>n.",
        'x-kn-order': 2,
      },
    },
    additionalProperties: false,
    required: ['current', 'steps'],
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'navigation',
    keyboard: [],
    notes: 'A labelled nav with an ordered list; aria-current="step" on the current step.',
  },
};
