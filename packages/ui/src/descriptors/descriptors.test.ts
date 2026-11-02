/** Spec p2/09 K1–K4, K6 for this package (the suite: `scripts/descriptor-suite.tsx`). */
import { join } from 'node:path';
import { describeDescriptors } from '../../../../scripts/descriptor-suite.tsx';
import * as runtime from '../index.ts';
import { DESCRIPTORS } from './index.ts';

describeDescriptors({
  module: '@kn/ui',
  entry: join(import.meta.dirname, '../index.ts'),
  runtime,
  descriptors: DESCRIPTORS,
  stories: import.meta.glob<Record<string, unknown>>('../*.stories.tsx', { eager: true }),
  storySources: import.meta.glob<string>('../*.stories.tsx', { eager: true, query: '?raw', import: 'default' }),
  providerSources: [],
  codeOnly: {
    'kn.combobox': { search: 'The options for a query: a data source, set by the code that renders it.' },
  },
});
