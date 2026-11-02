import { describe, expect, it } from 'vitest';
import { apiUrl, linkUrl } from './destination.ts';
import { ApiError } from './errors.ts';

const destination = { origin: 'https://app.example.com', slug: 'acme' };

describe('apiUrl', () => {
  it('keeps every value of a repeated parameter, in order', () => {
    const url = apiUrl(destination, '/api/accounts', [
      ['sort', 'name'],
      ['filter[id][in]', 'a,b'],
      ['sort', '-createdAt'],
    ]);
    expect(url.searchParams.getAll('sort')).toEqual(['name', '-createdAt']);
    expect(url.pathname).toBe('/acme/api/accounts');
  });

  it('serializes booleans and numbers', () => {
    const url = apiUrl(destination, '/api/accounts', { 'filter[active][eq]': true, 'page[number]': 2 });
    expect(url.search).toBe('?filter%5Bactive%5D%5Beq%5D=true&page%5Bnumber%5D=2');
  });
});

describe('linkUrl', () => {
  it('adds extra query parameters to the link query', () => {
    const url = linkUrl(destination, '/acme/api/accounts?page[number]=2', { 'page[size]': 5 });
    expect(url.toString()).toBe('https://app.example.com/acme/api/accounts?page%5Bnumber%5D=2&page%5Bsize%5D=5');
  });

  it('throws a refused ApiError', () => {
    expect(() => linkUrl(destination, 'https://evil.example.com/api/x')).toThrow(ApiError);
  });

  it('refuses a link without the workspace slug (spec p2/40 D8)', () => {
    expect(() => linkUrl(destination, '/api/accounts')).toThrow(ApiError);
    expect(() => linkUrl(destination, 'https://app.example.com/api/accounts')).toThrow(ApiError);
  });
});
