/** Spec p2/09 K1–K4, K6 for this package (the suite: `scripts/descriptor-suite.tsx`). */
import { join } from 'node:path';
import { describeDescriptors } from '../../../../scripts/descriptor-suite.tsx';
import * as runtime from '../index.ts';
import { DESCRIPTORS } from './index.ts';

describeDescriptors({
  module: '@kn/blocks',
  entry: join(import.meta.dirname, '../index.ts'),
  runtime,
  descriptors: DESCRIPTORS,
  stories: import.meta.glob<Record<string, unknown>>('../*.stories.tsx', { eager: true }),
  storySources: import.meta.glob<string>('../*.stories.tsx', { eager: true, query: '?raw', import: 'default' }),
  providerSources: Object.values(
    import.meta.glob<string>('../testing/*.tsx', { eager: true, query: '?raw', import: 'default' }),
  ),
  codeOnly: {
    'kn.json-schema-form': {
      schema: 'Setup code passes the schema it generates a form from; a view has no use for one.',
      value: "The caller's state, never metadata.",
      onChange: "The caller's state, never metadata.",
      errors: "The server's diagnostics by pointer, at run time.",
      renderField: 'A function: custom controls for setup code.',
    },
    'kn.record-form': {
      controls: "A view host's submit and draft hooks: functions, never metadata.",
    },
    'kn.record-page-provider': {
      slotActions: "The shell's resolved `detail.actions` rows.",
      tabs: "The shell's `detail.tab` rows, each with its rendered content.",
    },
    'kn.record-section': {
      name: "The view node's id, from the runtime.",
      storageKey: 'Tenant, view and node id, from the runtime.',
    },
    'kn.blocks-provider': {
      navigation: "The shell's router: href and navigate by route name.",
      recordActions: 'Record action implementations by key: code the shell and its bundles register.',
      fallbacks: "The shell's access-denied and not-found pages, rendered in place.",
      userId: "The signed-in user's id, from the shell's session: never configuration.",
      realtime: "The shell's realtime registry: code the shell provides.",
      moduleRoutes: "The UI manifest's module routes for this user, from the shell's boot load.",
    },
  },
});
