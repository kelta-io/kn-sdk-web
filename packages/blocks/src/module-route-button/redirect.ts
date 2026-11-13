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

/** The first error's `code` and `detail` of a JSON:API error document. */
export function firstError(document: unknown): { readonly code: string | null; readonly detail: string | null } {
  const errors = typeof document === 'object' && document !== null ? (document as { errors?: unknown }).errors : null;
  const first: unknown = Array.isArray(errors) ? errors[0] : undefined;
  if (typeof first !== 'object' || first === null) {
    return { code: null, detail: null };
  }
  const { code, detail } = first as { code?: unknown; detail?: unknown };
  return {
    code: typeof code === 'string' && /^[A-Z][A-Z0-9_]{0,99}$/.test(code) ? code : null,
    detail: typeof detail === 'string' && detail.trim() !== '' ? detail.slice(0, 500) : null,
  };
}

/**
 * The message key of a module's error code: `module.<module>.error.<CODE>` with each `_` of the
 * code as `-`, since a `ui-messages` key holds no underscore (kn-protocol `module/openapi.yaml` →
 * Routes).
 */
export function errorMessageKey(module: string, code: string): string {
  return `module.${module}.error.${code.replaceAll('_', '-')}`;
}
