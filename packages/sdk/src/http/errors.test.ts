import { describe, expect, it } from 'vitest';
import { ApiError, classifyError, fieldErrors } from './errors.ts';

function http(status: number, code: string, extra: Partial<{ pointer: string; parameter: string }> = {}) {
  return new ApiError({
    kind: 'http',
    status,
    errors: [{ status: String(status), code, detail: `${code}!`, source: { ...extra } }],
  });
}

describe('classifyError (spec p1/11 → Errors)', () => {
  it.each([
    [http(400, 'nullable', { pointer: '/data/attributes/name' }), 'field-errors'],
    [http(400, 'INVALID_QUERY', { parameter: 'filter[x][eq]', pointer: '/data/attributes/x' }), 'invalid-query'],
    [http(400, 'INVALID_PAYLOAD'), 'other'],
    [http(400, 'ARBITRARY_CODE', { parameter: 'sort' }), 'invalid-query'],
    [
      new ApiError({ kind: 'http', status: 400, errors: [{ code: 'INVALID_QUERY', source: { header: 'Accept' } }] }),
      'other',
    ],
    [http(403, 'CLIENT_ID_UNSUPPORTED'), 'other'],
    [http(409, 'TYPE_CONFLICT'), 'other'],
    [http(409, 'ID_CONFLICT'), 'other'],
    [http(406, 'NOT_ACCEPTABLE'), 'other'],
    [http(415, 'UNSUPPORTED_MEDIA_TYPE'), 'other'],
    [http(401, 'UNAUTHORIZED'), 'unauthorized'],
    [http(403, 'FORBIDDEN'), 'forbidden'],
    [http(403, 'READ_ONLY_COLLECTION'), 'read-only'],
    [http(404, 'TENANT_NOT_FOUND'), 'tenant-not-found'],
    [http(404, 'NOT_FOUND'), 'not-found'],
    [http(409, 'STALE_WRITE'), 'stale-write'],
    [http(409, 'CONFIRMATION_REQUIRED'), 'confirmation-required'],
    [http(409, 'UNIQUE_VIOLATION', { pointer: '/data/attributes/code' }), 'unique-violation'],
    [http(409, 'COLLECTION_REFERENCED'), 'other'],
    [http(409, 'REFERENCED_RECORD'), 'other'],
    [http(409, 'CASCADE_TOO_LARGE'), 'other'],
    [http(503, 'QUERY_TIMEOUT'), 'busy'],
    [http(503, 'DATABASE_BUSY'), 'busy'],
    [new ApiError({ kind: 'timeout' }), 'busy'],
    [new ApiError({ kind: 'network' }), 'busy'],
    [new ApiError({ kind: 'refused' }), 'other'],
    [http(500, 'INTERNAL_ERROR'), 'other'],
    [new Error('x'), 'other'],
    [undefined, 'other'],
  ])('%s → %s', (error, expected) => {
    expect(classifyError(error)).toBe(expected);
  });
});

describe('fieldErrors', () => {
  it('maps /data/attributes/<f> to its field and the rest to the summary', () => {
    const error = new ApiError({
      kind: 'http',
      status: 400,
      errors: [
        { code: 'nullable', detail: 'Name is required', source: { pointer: '/data/attributes/name' } },
        { code: 'pattern', detail: 'Bad name', source: { pointer: '/data/attributes/name' } },
        { code: 'VALIDATION_FAILED', detail: 'Something else' },
        { code: 'x', title: 'Only a title', source: { pointer: '/data' } },
      ],
    });
    expect(fieldErrors(error)).toEqual({
      fields: { name: ['Name is required', 'Bad name'] },
      summary: ['Something else', 'Only a title'],
    });
  });

  it('maps /data/relationships/<f>/data (a reference) to its field', () => {
    const error = new ApiError({
      kind: 'http',
      status: 400,
      errors: [{ code: 'reference', detail: 'No such owner', source: { pointer: '/data/relationships/owner/data' } }],
    });
    expect(classifyError(error)).toBe('field-errors');
    expect(fieldErrors(error)).toEqual({ fields: { owner: ['No such owner'] }, summary: [] });
  });

  it('describes itself', () => {
    expect(http(409, 'STALE_WRITE').message).toBe('409 STALE_WRITE STALE_WRITE!');
    expect(new ApiError({ kind: 'timeout' }).message).toBe('The request timed out');
  });
});
