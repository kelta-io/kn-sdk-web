/* tslint:disable */
/* eslint-disable */

/**
 * Private transport instance consumed by the public SDK facade.
 */
export class FormulaRuntime {
    free(): void;
    [Symbol.dispose](): void;
    /**
     * Check expressions without creating stored handles.
     */
    check(expression: string, schema_json: string, limits_json: string): string;
    /**
     * Compile with optional field definitions and explicit effective limits.
     */
    compile(expression: string, schema_json: string, limits_json: string): string;
    /**
     * Release a handle; subsequent operations return a structured type diagnostic.
     */
    dispose(handle: number): boolean;
    /**
     * Require a boolean while preserving lazy own-data reads.
     */
    evaluateBooleanObject(handle: number, values: any, environment_json: string, limits_json: string): string;
    /**
     * Require an actual boolean result without truthiness conversion.
     */
    evaluateBoolean(handle: number, values_json: string, environment_json: string, limits_json: string): string;
    /**
     * Preserve batch order and independent value/error results under one environment.
     */
    evaluateMany(handle: number, values_json: string, environment_json: string, limits_json: string): string;
    /**
     * Read only own data properties actually needed by the compiled program.
     */
    evaluateObject(handle: number, values: any, environment_json: string, limits_json: string): string;
    /**
     * Evaluate a live handle against own-property JSON values and explicit environment.
     */
    evaluate(handle: number, values_json: string, environment_json: string, limits_json: string): string;
    /**
     * Extract every syntactic reference in first-appearance order.
     */
    extractFieldRefs(expression: string, limits_json: string): string;
    /**
     * Coordinated engine and bundled time-zone versions.
     */
    metadata(): string;
    /**
     * Create an independent process-local handle registry.
     */
    constructor();
    /**
     * Callable bounded diagnostics over fixed embedded fixtures, with independent state.
     * Accepts no caller data or handles and never mutates this runtime's registry/caches.
     */
    selfTest(): string;
}

export type InitInput = RequestInfo | URL | Response | BufferSource | WebAssembly.Module;

export interface InitOutput {
    readonly memory: WebAssembly.Memory;
    readonly __wbg_formularuntime_free: (a: number, b: number) => void;
    readonly formularuntime_check: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly formularuntime_compile: (a: number, b: number, c: number, d: number, e: number, f: number, g: number) => [number, number];
    readonly formularuntime_dispose: (a: number, b: number) => number;
    readonly formularuntime_evaluate: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly formularuntime_evaluateBoolean: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly formularuntime_evaluateBooleanObject: (a: number, b: number, c: any, d: number, e: number, f: number, g: number) => [number, number];
    readonly formularuntime_evaluateMany: (a: number, b: number, c: number, d: number, e: number, f: number, g: number, h: number) => [number, number];
    readonly formularuntime_evaluateObject: (a: number, b: number, c: any, d: number, e: number, f: number, g: number) => [number, number];
    readonly formularuntime_extractFieldRefs: (a: number, b: number, c: number, d: number, e: number) => [number, number];
    readonly formularuntime_metadata: (a: number) => [number, number];
    readonly formularuntime_new: () => number;
    readonly formularuntime_selfTest: (a: number) => [number, number];
    readonly __wbindgen_malloc: (a: number, b: number) => number;
    readonly __wbindgen_realloc: (a: number, b: number, c: number, d: number) => number;
    readonly __wbindgen_free: (a: number, b: number, c: number) => void;
    readonly __wbindgen_exn_store: (a: number) => void;
    readonly __externref_table_alloc: () => number;
    readonly __wbindgen_externrefs: WebAssembly.Table;
    readonly __wbindgen_start: () => void;
}

export type SyncInitInput = BufferSource | WebAssembly.Module;

/**
 * Instantiates the given `module`, which can either be bytes or
 * a precompiled `WebAssembly.Module`.
 *
 * @param {{ module: SyncInitInput }} module - Passing `SyncInitInput` directly is deprecated.
 *
 * @returns {InitOutput}
 */
export function initSync(module: { module: SyncInitInput } | SyncInitInput): InitOutput;

/**
 * If `module_or_path` is {RequestInfo} or {URL}, makes a request and
 * for everything else, calls `WebAssembly.instantiate` directly.
 *
 * @param {{ module_or_path: InitInput | Promise<InitInput> }} module_or_path - Passing `InitInput` directly is deprecated.
 *
 * @returns {Promise<InitOutput>}
 */
export default function __wbg_init (module_or_path?: { module_or_path: InitInput | Promise<InitInput> } | InitInput | Promise<InitInput>): Promise<InitOutput>;
