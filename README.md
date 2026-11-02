# kn-sdk-web

Kelta Next web SDK, catalog v0 (spec kn-dev `specs/p1/11-catalog-shell.md`): `@kn/ui`
(tokens, primitives, layout), `@kn/blocks` (the record blocks) and `@kn/sdk` (the JSON:API
client and React Query hooks). MIT.

The SDK speaks JSON:API 1.1 exactly (kn-dev `specs/p2/40-jsonapi-conformance.md`): it sends and
accepts only `application/vnd.api+json`, reads reference fields from `relationships`
(`fieldValue`) and writes them there (`recordWrite`), reads paging from `meta.page`, and calls
the resource forms of `/api/me`, `collection-definitions`, `setting-values` and `_revert`.

Agent guide and commands: [`CLAUDE.md`](CLAUDE.md).
