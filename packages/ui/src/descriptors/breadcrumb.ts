import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.breadcrumb`: The trail of pages above the current one. */
export const breadcrumbDescriptor: ComponentDescriptor = {
  key: 'kn.breadcrumb',
  displayName: 'Breadcrumb',
  description: 'The trail of pages above the current one.',
  category: 'layout',
  icon: 'chevron-right',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/ui',
    name: 'Breadcrumb',
  },
  propsSchema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        title: 'Items',
        description: "Each item's onNavigate callback is code only.",
        items: {
          type: 'object',
          properties: {
            label: {
              type: 'string',
            },
            href: {
              type: 'string',
            },
          },
          additionalProperties: false,
          required: ['label'],
        },
        'x-kn-order': 0,
      },
    },
    additionalProperties: false,
    required: ['items'],
  },
  events: [],
  slots: [],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'navigation',
    keyboard: [
      {
        keys: 'Tab',
        action: 'Moves through the links.',
      },
    ],
    notes: 'A nav labelled "Breadcrumb"; aria-current="page" on the last item.',
  },
};
