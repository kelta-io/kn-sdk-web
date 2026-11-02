import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.route-link`: A link to a route by name; the shell builds its href. */
export const routeLinkDescriptor: ComponentDescriptor = {
  key: 'kn.route-link',
  displayName: 'Route link',
  description: 'A link to a route by name; the shell builds its href.',
  category: 'data',
  icon: 'link',
  version: '1.0.0',
  placements: [],
  codeExport: {
    module: '@kn/blocks',
    name: 'RouteLink',
  },
  propsSchema: {
    type: 'object',
    properties: {
      route: {
        type: 'string',
        title: 'Route',
        'x-kn-ref': {
          type: 'ui-routes',
          by: 'key',
          scope: 'tenant',
          onDelete: 'restrict',
        },
        'x-kn-order': 0,
      },
      params: {
        type: 'object',
        title: 'Params',
        additionalProperties: {
          type: 'string',
        },
        'x-kn-bindable': true,
        'x-kn-order': 1,
      },
    },
    additionalProperties: false,
    required: ['route'],
  },
  events: [
    {
      name: 'click',
      description: 'The link was followed.',
      payloadSchema: null,
    },
  ],
  slots: [
    {
      name: 'children',
      description: "The link's content.",
      multiple: true,
    },
  ],
  testIds: {
    root: null,
    parts: [],
  },
  a11y: {
    pattern: 'link',
    keyboard: [
      {
        keys: 'Enter',
        action: 'Follows the link.',
      },
    ],
    notes: 'A native link with a real href.',
  },
};
