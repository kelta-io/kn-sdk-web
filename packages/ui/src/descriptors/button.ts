import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.button`: A button with the catalog's variants and sizes. */
export const buttonDescriptor: ComponentDescriptor = {
  key: 'kn.button',
  displayName: 'Button',
  description: "A button with the catalog's variants and sizes.",
  category: 'primitives',
  icon: 'square',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'Button',
  },
  propsSchema: {
    type: 'object',
    properties: {
      variant: {
        enum: ['danger', 'ghost', 'link', 'primary', 'secondary'],
        title: 'Variant',
        default: 'primary',
        'x-kn-order': 0,
      },
      size: {
        enum: ['icon', 'md', 'sm'],
        title: 'Size',
        default: 'md',
        'x-kn-order': 1,
      },
      disabled: {
        type: 'boolean',
        title: 'Disabled',
        default: false,
        'x-kn-bindable': true,
        'x-kn-order': 2,
      },
      asChild: {
        type: 'boolean',
        title: 'As child',
        description: "Renders the child element (a link) with the button's look.",
        default: false,
        'x-kn-order': 3,
      },
    },
    additionalProperties: false,
  },
  events: [
    {
      name: 'click',
      description: 'The button was activated by pointer or keyboard.',
      payloadSchema: null,
    },
  ],
  slots: [
    {
      name: 'children',
      description: 'The label, and an optional icon.',
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'button',
    keyboard: [
      {
        keys: 'Enter, Space',
        action: 'Activates the button.',
      },
    ],
    notes:
      'A native button with type="button" unless given; a disabled button is skipped by Tab. An icon-only button needs aria-label; asChild renders a link with the button\'s look.',
  },
};
