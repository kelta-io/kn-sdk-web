# Playbooks

## Add a primitive to @kn/ui
1. Wrap the Radix part the shadcn way in `packages/ui/src/<Name>.tsx`; take `testId`; strings
   through `useT()`, colors through tokens (Biome refuses raw JSX text and hex colors).
2. Export it from `packages/ui/src/index.ts`.
3. Add `<Name>.stories.tsx` (one story per state; keyboard and ARIA notes in the doc comment)
   and `<Name>.test.tsx`.
4. `scripts/browser.sh`: if a CSP or Trusted Types violation appears, the primitive uses an HTML
   sink. Add its static string to `harness/trustedTypes.ts` **and** kn-shell's
   `src/boot/trustedTypes.ts` in the same release (a security PR in kn-shell), or pick another
   implementation.

## Add a field renderer
1. The renderer key is data (kn-core `field-types` records). Add the key to `RENDERERS`
   (`packages/blocks/src/fields.ts`), its control in `FieldControl.tsx` and its display in
   `FieldValue.tsx`, and its `toControlValue` / `fromControlValue` cases when its control value
   is not text (`ControlParts` for several inputs; companions are written as
   `Converted.companions`).
2. List it in `packages/blocks/README.md`.
3. Add the type to the stories (`EveryType` for Phase 1's keys, `ExtendedTypes` for Phase 2's)
   and, for `EveryType`, refresh the two baselines.

## Refresh the protocol types
`scripts/vendor-protocol.sh` (needs a kn-protocol checkout at `../kn-protocol` or `KN_PROTOCOL_DIR`),
then `pnpm run typecheck`; commit `packages/sdk/src/protocol.ts` with the SHA line it writes.

## Release
1. Bump `version` in the three `package.json` files (a security PR: manifests).
2. After it merges, tag `vX.Y.Z` on the merge commit (`git ls-remote --tags origin` first; never
   move a tag).
3. kn-shell bumps its three git dependencies to the tag (a reviewed PR: its manifest is a
   security path).
