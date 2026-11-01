#!/usr/bin/env bash
# Refreshes packages/sdk/src/protocol.ts from kn-protocol's generated @kn/protocol types
# (packages/protocol/src/index.ts; spec p1/11 §7). They are a copy: kn-protocol is the source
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
# The repo's Biome style (single quotes, wrapping), so `biome ci` accepts the copy.
pnpm exec biome format --write "$dest" > /dev/null
echo "vendored $dest from kn-protocol $commit"
