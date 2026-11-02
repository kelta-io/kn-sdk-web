import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.label`: A control's visible label; says "required" in text. */
export const labelDescriptor: ComponentDescriptor = {
  key: 'kn.label',
  displayName: 'Label',
  description: 'A control\'s visible label; says "required" in text.',
  category: 'primitives',
  icon: 'pencil',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Label',
  },
  propsSchema: {
    type: 'object',
    properties: {
      htmlFor: {
        type: 'string',
        title: 'For',
        description: "The labelled control's id.",
        'x-kn-order': 0,
      },
      required: {
        type: 'boolean',
        title: 'Required',
        description: 'Adds "required" in text, not color alone.',
        default: false,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
  },
  events: [],
  slots: [
    {
      name: 'children',
      description: 'The label text.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'label',
    keyboard: [],
    notes: 'A native label tied to its control by htmlFor.',
  },
};
