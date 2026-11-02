import { join } from 'node:path';
import { expect, test } from '@playwright/test';
import { chunksWithDescriptors } from '../../scripts/check-harness.ts';

/** K7 (spec p2/09): the built harness, the catalog's runtime code with every story, holds no descriptor. */
test('no chunk holds a descriptor', () => {
  expect(chunksWithDescriptors(join(import.meta.dirname, '../../build/harness'))).toEqual([]);
});
