// `@kn/extension`: what a JavaScript capability of the wasm runtime is written with (kn-dev spec
// p4/11 → Guest SDKs). This entry is the only one a bundle imports: it is types and
// `defineExtension`, with no dependency. `@kn/extension/testing` runs a bundle under Node.
import type { DefinedExtension, Extension, JsonObject, Kn, ReadErrorName } from './types.ts';

export type {
  Allow,
  Caller,
  CallerKind,
  Change,
  ChangeSource,
  Conflict,
  DefinedExtension,
  DeleteVerdict,
  Extension,
  Json,
  JsonObject,
  Kn,
  LogLevel,
  MaybePromise,
  Operation,
  Problem,
  ReadErrorName,
  Reject,
  SaveVerdict,
  WireRecord,
  Write,
} from './types.ts';

declare global {
  /** The host functions of the world `kn:extension`; the platform's engine defines it. */
  const kn: Kn;
}

/** The names a `kn.records` read error has. */
export const READ_ERROR_NAMES: readonly ReadErrorName[] = [
  'notDeclared',
  'forbidden',
  'limitExceeded',
  'invalidFilter',
  'unavailable',
];

/** Whether a caught value is a `kn.records` read error. */
export function isReadError(thrown: unknown): thrown is Error & { name: ReadErrorName } {
  return thrown instanceof Error && (READ_ERROR_NAMES as readonly string[]).includes(thrown.name);
}

/**
 * Types an extension and gives the three functions a bundle exports. A member the author does not
 * write allows the write (`beforeSave`, `beforeDelete`) or finds no problem (`validate`).
 *
 *     export const { beforeSave, beforeDelete, validate } = defineExtension({
 *       beforeSave(write) { … },
 *     });
 */
export function defineExtension<Settings extends JsonObject = JsonObject>(
  extension: Extension<Settings>,
): DefinedExtension<Settings> {
  return {
    beforeSave: extension.beforeSave?.bind(extension) ?? (() => undefined),
    beforeDelete: extension.beforeDelete?.bind(extension) ?? (() => undefined),
    validate: extension.validate?.bind(extension) ?? (() => []),
  };
}
