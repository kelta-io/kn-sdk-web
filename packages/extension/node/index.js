// Generated from src/index.ts by scripts/extension-node.ts. Do not edit: change the source, then run it with --write.
/** The names a `kn.records` read error has. */
export const READ_ERROR_NAMES = [
    'notDeclared',
    'forbidden',
    'limitExceeded',
    'invalidFilter',
    'unavailable',
];
/** Whether a caught value is a `kn.records` read error. */
export function isReadError(thrown) {
    return thrown instanceof Error && READ_ERROR_NAMES.includes(thrown.name);
}
/**
 * Types an extension and gives the three functions a bundle exports. A member the author does not
 * write allows the write (`beforeSave`, `beforeDelete`) or finds no problem (`validate`).
 *
 *     export const { beforeSave, beforeDelete, validate } = defineExtension({
 *       beforeSave(write) { … },
 *     });
 */
export function defineExtension(extension) {
    return {
        beforeSave: extension.beforeSave?.bind(extension) ?? (() => undefined),
        beforeDelete: extension.beforeDelete?.bind(extension) ?? (() => undefined),
        validate: extension.validate?.bind(extension) ?? (() => []),
    };
}
