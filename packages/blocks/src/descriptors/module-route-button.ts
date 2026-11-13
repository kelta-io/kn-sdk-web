import type { ComponentDescriptor } from '@kn/sdk';

/** `kn.module-route-button`: A button that calls a module route and opens the page it answers with. */
export const moduleRouteButtonDescriptor: ComponentDescriptor = {
  key: 'kn.module-route-button',
  displayName: 'Module route button',
  description:
    'A button that calls a module route and opens the page it answers with, such as a hosted checkout. It shows only when the user may call the route, and it opens only an https page on a host the route declares.',
  category: 'actions',
  icon: 'external-link',
  version: '1.0.1',
  placements: ['view', 'slot'],
  codeExport: {
    module: '@kn/blocks',
    name: 'ModuleRouteButton',
  },
  propsSchema: {
    type: 'object',
    properties: {
      module: {
        type: 'string',
        title: 'Module',
        description: 'The id of the installed module.',
        pattern: '^[a-z][a-z0-9-]{1,62}$',
        'x-kn-order': 0,
      },
      route: {
        type: 'string',
        title: 'Route',
        description: "The route's key in the module's routes file.",
        pattern: '^[a-z][a-z0-9-]{0,55}$',
        'x-kn-order': 1,
      },
      label: {
        type: 'string',
        title: 'Label',
        maxLength: 200,
        'x-kn-bindable': true,
        'x-kn-order': 2,
      },
      type: {
        type: 'string',
        title: 'Request type',
        description: "The JSON:API type of the request's data.",
        maxLength: 100,
        'x-kn-order': 3,
      },
      body: {
        type: 'object',
        title: 'Request attributes',
        description: "Sent as the request's data attributes.",
        additionalProperties: {
          type: ['string', 'number', 'boolean', 'null'],
          'x-kn-bindable': true,
        },
        'x-kn-order': 4,
      },
      confirm: {
        type: 'string',
        title: 'Confirmation message',
        description: 'A message key. When set, the button asks before it calls the route.',
        'x-kn-order': 5,
      },
    },
    additionalProperties: false,
    required: ['module', 'route', 'label', 'type'],
  },
  events: [],
  slots: [],
  testIds: {
    root: 'module-route-button',
    parts: [
      {
        id: 'module-route-button-error',
        description: "The module's message for its error code, or a generic message.",
      },
    ],
  },
  a11y: {
    pattern: 'button',
    keyboard: [
      {
        keys: 'Enter, Space',
        action: 'Calls the route, or opens the confirmation when one is set.',
      },
    ],
    notes:
      'A native button, disabled and `aria-busy` while the call is in flight. An error is announced with `role="alert"`. The confirmation is an alert dialog.',
  },
};
