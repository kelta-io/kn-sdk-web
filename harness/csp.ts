/**
 * The `shell` response-header profile's CSP (kn-protocol, kn-edge package, setting
 * `edge.response-headers`; spec p1/11 → Security headers), with `{issuerOrigin}` as `'self'`.
 * The story harness serves every story under it, so a component that needs `eval`, an inline
 * script, another origin or an unlisted Trusted Types sink fails before it ships. Keep it equal
 * to the profile.
 */
export const SHELL_CSP = [
  "default-src 'self'",
  "script-src 'self' 'wasm-unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  "connect-src 'self' 'self'",
  "form-action 'self' 'self'",
  "frame-ancestors 'none'",
  "base-uri 'none'",
  "object-src 'none'",
  "require-trusted-types-for 'script'",
  'trusted-types default',
].join('; ');
