> **Mirror of [kelta-io/kn-dev](https://github.com/kelta-io/kn-dev) `kn-sdk-web/`.** Every commit
> here is `mirror: kn-dev@<sha>`, written by kn-dev's `scripts/monorepo/export.sh`. Open issues
> and pull requests on kn-dev; this repository takes none.

# kn-sdk-web

Kelta Next web SDK, catalog v0 (spec kn-dev `specs/p1/11-catalog-shell.md`): `@kn/ui`
(tokens, primitives, layout), `@kn/blocks` (the record blocks) and `@kn/sdk` (the JSON:API
client and React Query hooks). MIT.

The SDK speaks JSON:API 1.1 exactly (kn-dev `specs/p2/40-jsonapi-conformance.md`): it sends and
accepts only `application/vnd.api+json`, reads reference fields from `relationships`
(`fieldValue`) and writes them there (`recordWrite`), reads paging from `meta.page`, and calls
the resource forms of `/api/me`, `collection-definitions`, `setting-values` and `_revert`.

Agent guide and commands: [`CLAUDE.md`](CLAUDE.md).

### Node SDK candidate

Run `pnpm run build:sdk-node` to build the SDK's JavaScript, declarations and `kn-sdk-types`
command under `build/sdk-node`. `npm pack ./build/sdk-node` creates a local installable archive.
The core entry works without React; hooks require the optional React/TanStack peers. The
package includes source provenance and is private: this command does not publish or release.
Use clean source commits for candidate integration. Phase 2 tags/releases remain on hold.
