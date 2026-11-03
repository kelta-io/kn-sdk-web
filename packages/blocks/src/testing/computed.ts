/** Generated descriptor/resource shapes: actual null attributes and per-resource diagnostics. */
import type { CollectionSchema, RecordResource } from '@kn/sdk';
import { field, READINGS, resource } from './fixtures.ts';
export const COMPUTED: CollectionSchema = {
  ...READINGS,
  name: 'computations',
  displayName: 'Computations',
  displayField: 'label',
  fields: [
    field('label', 'STRING'),
    field('exact', 'DERIVED', { computed: true, readOnly: true, returnType: 'NUMBER', operators: [] }),
    field('answer', 'DERIVED', { computed: true, readOnly: true, returnType: 'BOOLEAN', operators: [] }),
    field('failure', 'DERIVED', { computed: true, readOnly: true, returnType: 'NUMBER', operators: [] }),
    field('nullable', 'DERIVED', { computed: true, readOnly: true, returnType: 'TEXT', operators: [] }),
  ],
};
export const COMPUTED_RECORD: RecordResource = {
  ...resource('computations', 'sample-computed', {
    label: 'A computed record',
    exact: '9007199254740993.0000000000001',
    answer: false,
    failure: null,
    nullable: null,
  }),
  meta: { formulaErrors: { failure: { code: 'DIVISION_BY_ZERO', message: 'Division by zero' } } },
};
