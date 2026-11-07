import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.action-button`: A button that opens a route by name and does nothing else. In a record page's actions slot it joins More actions. */
export const actionButtonDescriptor: ComponentDescriptor = {
  key: 'kn.action-button',
  displayName: 'Action button',
  description:
    "A button that opens a route by name and does nothing else. In a record page's actions slot it joins More actions.",
  category: 'actions',
  icon: 'link',
  version: '1.0.0',
  placements: ['view', 'slot'],
  codeExport: {
    module: '@kn/blocks',
    name: 'ActionButton',
  },
  propsSchema: {
    type: 'object',
    properties: {
      label: {
        type: 'string',
        title: 'Label',
        maxLength: 200,
        'x-kn-order': 0,
      },
      icon: {
        type: 'string',
        title: 'Icon',
        'x-kn-order': 1,
      },
      route: {
        type: 'string',
        title: 'Route',
        'x-kn-ref': {
          type: 'ui-routes',
          by: 'key',
          scope: 'tenant',
          onDelete: 'restrict',
        },
        'x-kn-order': 2,
      },
      params: {
        type: 'object',
        title: 'Route parameters',
        additionalProperties: {
          type: 'string',
          'x-kn-bindable': true,
        },
        'x-kn-order': 3,
      },
    },
    additionalProperties: false,
    required: ['label', 'route'],
  },
  events: [],
  slots: [],
  testIds: {
    root: 'action-button',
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
    notes: 'A native link with a real href, styled as a button.',
  },
};
