import type { JsonApiResource } from '@kn/sdk';
import { describe, expect, it } from 'vitest';
import { rowLinkParams } from './links.ts';

const LETTER: JsonApiResource = {
  type: 'tenant-module-dead-letters',
  id: 'letter-1',
  links: { self: '/api/tenant-module-dead-letters/letter-1' },
  attributes: { eventType: 'record.created' },
  relationships: { tenantModule: { data: { type: 'tenant-modules', id: 'install-1' } } },
};

describe('rowLinkParams (kn-dev spec p4/09)', () => {
  it("the field name id is the row's own id", () => {
    // A child row under its parent's route: `id` from the relationship, `letter` from the row.
    expect(rowLinkParams('tenant-module-dead-letters', LETTER, { id: 'tenantModule', letter: 'id' })).toEqual({
      collection: 'tenant-module-dead-letters',
      id: 'install-1',
      letter: 'letter-1',
    });
  });

  it('a field named id wins over the resource id', () => {
    const odd: JsonApiResource = { ...LETTER, attributes: { id: 'attribute' } };
    expect(rowLinkParams('things', odd, { letter: 'id' }).letter).toBe('attribute');
  });

  it('without rowParams the link is the collection and the row', () => {
    expect(rowLinkParams('things', LETTER, undefined)).toEqual({ collection: 'things', id: 'letter-1' });
  });
});
