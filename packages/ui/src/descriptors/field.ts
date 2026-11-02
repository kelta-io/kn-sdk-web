import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.field`: A labelled form control with its description and error tied to it. */
export const fieldDescriptor: ComponentDescriptor = {
  key: 'kn.field',
  displayName: 'Field',
  description: 'A labelled form control with its description and error tied to it.',
  category: 'primitives',
  icon: 'pencil',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Field',
  },
  propsSchema: {
    type: 'object',
    properties: {
      id: {
        type: 'string',
        title: 'Control id',
        description: "The control's id; the label, description and error point at it.",
        'x-kn-order': 0,
      },
      label: {
        type: 'string',
        title: 'Label',
        'x-kn-order': 1,
      },
      description: {
        type: ['string', 'null'],
        title: 'Description',
        'x-kn-order': 2,
      },
      error: {
        type: ['string', 'null'],
        title: 'Error',
        'x-kn-order': 3,
      },
      required: {
        type: 'boolean',
        title: 'Required',
        default: false,
        'x-kn-order': 4,
      },
    },
    additionalProperties: false,
    required: ['id', 'label'],
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'A render function: the control, given the ids and aria attributes it must carry.',
      multiple: false,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'group',
    keyboard: [],
    notes:
      'Every control has a visible label; the description and error are tied by aria-describedby, aria-invalid marks an error, and "required" is said in text.',
  },
};
