#!/usr/bin/env bash
# Refreshes packages/sdk/src/protocol.ts from kn-protocol's generated @kn/protocol types
# (packages/protocol/src/index.ts; spec p1/11 §7), and the JSON Schemas the catalog checks
# validate descriptors with (packages/sdk/src/schemas/: component.v1 and the config type schema
# it $refs; spec p2/09 K2), ui-bridge.v1 with its vectors and the message catalog schema it
# $refs (kn-dev spec p4/14 Annex B: @kn/shell-api/isolated's serve.test.ts), and ui-theme-tokens.v1, whose contrast pairs and default maps
# @kn/ui's tokens.test.ts checks (spec p2/23), and the module surface (ui/module-surface.json,
# kn-dev spec p4/08 C12) into packages/mfe-vite/src/, which knModule checks a module bundle's
# shared imports against and @kn/shell-api's surface test reads, with the component.v1 schemas
# knModule validates descriptors with (M4); the component compat vectors (C17), which
# scripts/catalog-versions.test.ts runs K8 on; and kn-protocol's modules/ as packModule's byte
# vectors (C22) into packages/mfe-vite/test/vectors/, unformatted. They are a copy: kn-protocol is the source
# (agent guide rule 9). Run it from the repo root after a kn-protocol change, then commit the
# diff with the change that needs it.
#
#   scripts/vendor-protocol.sh [<kn-protocol checkout>] [<ref>]
#
# Defaults: ../kn-protocol and origin/main (fetched first).
set -euo pipefail

protocol="${1:-../kn-protocol}"
ref="${2:-origin/main}"
dest="packages/sdk/src/protocol.ts"

if [[ "$ref" == origin/* ]]; then
  git -C "$protocol" fetch --quiet origin
fi
commit=$(git -C "$protocol" rev-parse --short "$ref")
{
  printf '// Vendored from kelta-io/kn-protocol packages/protocol/src/index.ts at %s by\n' "$commit"
  printf '// scripts/vendor-protocol.sh. Do not edit: change kn-protocol, then run the script.\n'
  git -C "$protocol" show "$ref:packages/protocol/src/index.ts"
} > "$dest"
schemas="packages/sdk/src/schemas"
mkdir -p "$schemas"
for schema in schemas/ui/component.v1.schema.json schemas/ui/view-corpus.v1.json schemas/ui/ui-theme-tokens.v1.schema.json schemas/config/config-type-schema.v1.schema.json schemas/config/canonical-vectors.json schemas/ui/ui-bridge.v1.schema.json schemas/ui/ui-bridge-vectors.json schemas/ui/ui-message-catalog.v1.schema.json; do
  git -C "$protocol" show "$ref:$schema" > "$schemas/$(basename "$schema")"
done
mkdir -p "$schemas/core"
while IFS= read -r schema; do
  git -C "$protocol" show "$ref:$schema" > "$schemas/core/$(basename "$schema")"
done < <(git -C "$protocol" ls-tree -r --name-only "$ref" schemas/config/types/)
git -C "$protocol" show "$ref:generated/type-names.json" > "$schemas/type-names.json"
git -C "$protocol" show "$ref:ui/module-surface.json" > packages/mfe-vite/src/module-surface.json
git -C "$protocol" show "$ref:schemas/ui/component-compat-vectors.json" > "$schemas/component-compat-vectors.json"
for schema in schemas/ui/component.v1.schema.json schemas/config/config-type-schema.v1.schema.json; do
  git -C "$protocol" show "$ref:$schema" > "packages/mfe-vite/src/$(basename "$schema")"
done
# The package-document vectors stay byte for byte: Biome never formats test/vectors/.
vectors="packages/mfe-vite/test/vectors"
rm -rf "$vectors"
while IFS= read -r file; do
  mkdir -p "$vectors/$(dirname "${file#modules/}")"
  git -C "$protocol" show "$ref:$file" > "$vectors/${file#modules/}"
done < <(git -C "$protocol" ls-tree -r --name-only "$ref" modules/ | grep -v '^modules/index.json$')
printf '{\n  "kn-protocol": "%s"\n}\n' "$commit" > "$schemas/VENDORED.json"
# The repo's Biome style (single quotes, wrapping), so `biome ci` accepts the copy.
pnpm exec biome format --write "$dest" "$schemas" packages/mfe-vite/src/*.json > /dev/null
node scripts/mfe-vite-node.ts --write
node scripts/sdk-core-types.ts
echo "vendored $dest from kn-protocol $commit"
