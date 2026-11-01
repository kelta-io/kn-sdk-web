/**
 * Where the token goes (spec p1/11 → HTTP client, review finding 3). The client accepts only
 * paths under `/api/`, adds the workspace prefix `/{slug}` itself, and sends to its own origin
 * only. A `links` value from a response is reduced to its path and query after it passes the
 * same checks. Anything else is refused before `fetch`, as a `refused` `ApiError`.
 */
import { ApiError } from './errors.ts';

/** Spec p1/06 R2: 3 to 63 characters. */
export const SLUG_PATTERN = /^[a-z][a-z0-9-]{1,61}[a-z0-9]$/;

export type QueryParams =
  | ReadonlyArray<readonly [string, string]>
  | Readonly<Record<string, string | number | boolean>>;

function refused(detail: string): ApiError {
  return new ApiError({ kind: 'refused', message: detail, errors: [{ detail }] });
}

/** A dot segment (also percent-encoded), a backslash, an empty segment or a control character. */
function hasOddPathSyntax(path: string): boolean {
  if (path.includes('\\') || path.includes('//')) {
    return true;
  }
  // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are what it refuses
  if (/[\u0000-\u001f\u007f\s]/.test(path)) {
    return true;
  }
  return path.split('/').some((segment) => /^(?:\.|%2e){1,2}$/i.test(segment));
}

function appendQuery(url: URL, query: QueryParams | undefined): void {
  if (query === undefined) {
    return;
  }
  const entries: ReadonlyArray<readonly [string, string]> = Array.isArray(query)
    ? (query as ReadonlyArray<readonly [string, string]>)
    : Object.entries(query as Readonly<Record<string, string | number | boolean>>).map(
        ([key, value]) => [key, String(value)] as const,
      );
  for (const [key, value] of entries) {
    url.searchParams.append(key, value);
  }
}

export interface Destination {
  readonly origin: string;
  readonly slug: string;
}

/** `{origin}/{slug}{path}` for a path under `/api/`; refuses anything else. */
export function apiUrl(destination: Destination, path: string, query?: QueryParams): URL {
  if (typeof path !== 'string' || !path.startsWith('/api/')) {
    throw refused(`Refused: only paths under /api/ are sent (${String(path)})`);
  }
  if (path.includes('?') || path.includes('#')) {
    throw refused('Refused: pass the query through options.query, never in the path');
  }
  if (hasOddPathSyntax(path)) {
    throw refused('Refused: the path has a dot segment, an empty segment or a backslash');
  }
  const expected = `/${destination.slug}${path}`;
  const url = new URL(expected, destination.origin);
  // The URL parser must not have changed the path (normalization would move the token).
  if (url.origin !== destination.origin || url.pathname !== expected) {
    throw refused('Refused: the path does not stay under the workspace API');
  }
  appendQuery(url, query);
  return url;
}

/**
 * A `links.next` / `links.self` value: same origin, no userinfo, no fragment, a path under
 * `/{slug}/api/` or `/api/` (the record API's links are relative to the tenant's API base).
 */
export function linkUrl(destination: Destination, link: unknown, query?: QueryParams): URL {
  if (typeof link !== 'string' || link.length === 0) {
    throw refused('Refused: a link must be a non-empty string');
  }
  if (link.includes('#')) {
    throw refused('Refused: a link must not carry a fragment');
  }
  const rawPath = link.replace(/^[a-z][a-z0-9+.-]*:\/\/[^/]*/i, '').split('?')[0] ?? '';
  if (hasOddPathSyntax(rawPath) || link.startsWith('//')) {
    throw refused('Refused: the link has a dot segment, an empty segment or a backslash');
  }
  let parsed: URL;
  try {
    parsed = new URL(link, destination.origin);
  } catch {
    throw refused('Refused: the link is not a URL');
  }
  if (parsed.origin !== destination.origin || parsed.username !== '' || parsed.password !== '') {
    throw refused('Refused: a link to another origin is never fetched');
  }
  const prefix = `/${destination.slug}`;
  let path: string;
  if (parsed.pathname.startsWith(`${prefix}/api/`)) {
    path = parsed.pathname.slice(prefix.length);
  } else if (parsed.pathname.startsWith('/api/')) {
    path = parsed.pathname;
  } else {
    throw refused('Refused: a link outside this workspace API is never fetched');
  }
  const url = apiUrl(destination, path);
  url.search = parsed.search;
  appendQuery(url, query);
  return url;
}
