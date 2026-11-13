// The platform route policies (spec p1/10 → Route check). kn migrate stores this set in core's
// edge_route_policy table and emits kn.config.edge-route-policies.changed; the edge loads it from
// GET /internal/edge-route-policies. Cedar denies by default.

// A route that names a permission needs it. (Strict validation tracks `has` through
// if-then-else, not through `||`, so the condition is written this way.)
@id("route-permission")
permit (principal, action == Action::"route", resource)
when { if resource has permission then principal.permissions.contains(resource.permission) else true };

// Portal users never reach admin routes.
@id("portal-not-admin")
forbid (principal, action == Action::"route", resource)
when { resource.tags.contains("admin") && principal.userType == "PORTAL" };

// Nor do guests (spec p2/25), a second line behind the route validator.
@id("guest-not-admin")
forbid (principal, action == Action::"route", resource)
when { resource.tags.contains("admin") && principal.userType == "GUEST" };

// Only a signed-in session issues credentials: minting a PAT or a sign-in link needs one (spec
// p2/01 C2). A personal access token, a service principal's token (kn-dev spec p4/02 C18) and any
// credential the edge does not name `oidc` are refused, so an unknown `amr` fails closed. Routes
// that issue credentials carry the tag.
@id("pat-no-credential-issuance")
forbid (principal, action == Action::"route", resource)
when { resource.tags.contains("credential-issuance") && context.amr != "oidc" };

// A session-only route needs a signed-in session: a personal access token, a service principal's
// token (kn-dev spec p4/02 C23), a guest and any credential the edge does not name `oidc` are refused, so a missing or unknown `amr` fails closed
// (kn-dev spec p3/05 C11: the platform credentials). Core checks again.
@id("pat-no-session-only")
forbid (principal, action == Action::"route", resource)
when { resource.tags.contains("session-only") && context.amr != "oidc" };
