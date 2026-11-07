import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.page-header`: The page's h1 with a description and actions. */
export const pageHeaderDescriptor: ComponentDescriptor = {
  key: 'kn.page-header',
  displayName: 'Page header',
  description: "The page's h1 with a description and actions.",
  category: 'layout',
  icon: 'layout-grid',
  version: '1.1.0',
  placements: ['view'],
  codeExport: {
    module: '@kn/ui',
    name: 'PageHeader',
  },
  propsSchema: {
    type: 'object',
    properties: {
      title: {
        type: 'string',
        title: 'Title',
        'x-kn-bindable': true,
        'x-kn-order': 0,
      },
      titleTestId: {
        type: 'string',
        title: 'Title test id',
        description: "The h1's data-testid.",
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['title'],
  },
  events: [],
  slots: [
    {
      name: 'actions',
      description: 'Buttons beside the title.',
      multiple: true,
    },
    {
      name: 'description',
      description: 'Text under the title.',
      multiple: false,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'heading',
    keyboard: [],
    notes: "The title is the page's one h1, focusable by script so the shell moves focus to it on navigation.",
  },
};
