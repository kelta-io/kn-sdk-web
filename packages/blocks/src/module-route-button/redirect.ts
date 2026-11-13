/**
 * The browser's half of a module route's redirect answer (kn-dev spec p4/12 C19, C20; a security
 * path). Core has already checked the URL against the route's declared hosts and written the
 * answer itself; this repeats the check where the navigation happens, so a block placed on a route
 * without `answer.kind: redirect` never navigates, whatever the answer holds.
 */

/** One entry of the UI manifest's `moduleRoutes` (kn-protocol `ui-manifest.v1`, spec p4/12 C34). */
export interface ModuleRouteRef {
  /** The module id. */
  readonly module: string;
  /** The route's key in the module's `module-routes.json`. */
  readonly key: string;
  /** The public path below `/{slug}/modules/{module}`: `/checkout-sessions`; `/` is the prefix itself. */
  readonly path: string;
  readonly methods: readonly string[];
  /** Present when the route declares an answer kind; `redirect` names the hosts it may send to. */
  readonly answer?: { readonly kind: string; readonly hosts: readonly string[] } | undefined;
}

/** The route of `module` with `key` that takes a `POST`, or null. */
export function findModuleRoute(routes: readonly ModuleRouteRef[], module: string, key: string): ModuleRouteRef | null {
  return routes.find((route) => route.module === module && route.key === key && route.methods.includes('POST')) ?? null;
}

/**
 * The URL to navigate to, or null. It must parse as an absolute `https` URL with no userinfo and
 * the default port, and its host must be one the route declares on a `redirect` answer. The result
 * is the parser's serialization, the string core wrote.
 */
export function redirectTarget(url: unknown, route: ModuleRouteRef): string | null {
  if (typeof url !== 'string' || route.answer === undefined || route.answer.kind !== 'redirect') {
    return null;
  }
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:' || parsed.username !== '' || parsed.password !== '' || parsed.port !== '') {
    return null;
  }
  return route.answer.hosts.includes(parsed.hostname) ? parsed.toString() : null;
}

/** The first error's `code` of a JSON:API error document, or null. */
export function firstErrorCode(document: unknown): string | null {
  if (typeof document !== 'object' || document === null) {
    return null;
  }
  const errors = (document as { errors?: unknown }).errors;
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined;
  const code = typeof first === 'object' && first !== null ? (first as { code?: unknown }).code : undefined;
  return typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,99}$/.test(code) ? code : null;
}
