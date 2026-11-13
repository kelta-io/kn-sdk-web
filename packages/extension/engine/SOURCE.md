# `kn-js-engine.wasm`

The platform's JavaScript engine: a WebAssembly component of the world
`kn:extension/js-engine@1.0.0`, on javy's QuickJS (kn-dev spec p4/11 → JavaScript).

| | |
|---|---|
| Source | `kelta-io/kn-sdk-rust`, `crates/kn-js-engine` |
| Tag | `v0.34.0` |
| File | the release asset `kn-js-engine.wasm` of that tag, byte for byte |
| `sha256` | `ea8a2578f26a714da72ae9e158790db539e729096cece397087665b583840235` |

`kn-js-engine.wasm.sha256` is the release's own digest file. `src/engine.ts` (`ENGINE`) pins the same
tag and digest and refuses to load a file with another; `test/engine.test.ts` holds the three
together. The build is reproducible: kn-sdk-rust's `crates/kn-js-engine/BUILD.md` pins its inputs.

## A new engine

When kn-core vendors a new engine, take the same one here, so an author's tests run on what the
platform runs:

```bash
gh release download <tag> --repo kelta-io/kn-sdk-rust \
  -p kn-js-engine.wasm -p kn-js-engine.wasm.sha256 -D packages/extension/engine --clobber
```

Then set `ENGINE` in `src/engine.ts` and the table above, run `node scripts/extension-node.ts --write`
and `node scripts/extension-stub.ts --write`, and run the tests. Never edit the binary.
