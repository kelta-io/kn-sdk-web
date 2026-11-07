/**
 * Formula bindings on the shared `@kn/formula` engine (spec p2/29 R11, p2/16): explicit named
 * inputs only, no ambient globals. The engine loads once, on the first formula a view evaluates;
 * a view without one never fetches WASM.
 */
import type {
  CompiledFormula,
  FormulaEngine,
  FormulaEnvironment,
  FormulaFieldSchema,
  FormulaValues,
} from '@kn/formula';
import type { ValueSchema } from './values.ts';

export type FormulaLoader = () => Promise<FormulaEngine>;

let shared: Promise<FormulaEngine> | null = null;

/** The page's one engine. The import is a literal: metadata never names a module. */
export const loadSharedFormula: FormulaLoader = () => {
  shared ??= import('@kn/formula').then((formula) => formula.initializeFormula());
  shared.catch(() => {
    shared = null;
  });
  return shared;
};

type FieldType = FormulaFieldSchema[string]['type'];

/** The compiled handles of one mounted view are bounded by this many distinct typed forms. */
const MAX_COMPILED = 256;

/** The formula type of a named input: its state schema when it has one, else its value's. */
export function fieldTypeOf(schema: ValueSchema | undefined, value: unknown): FieldType | null {
  const annotated = schema as (ValueSchema & { readonly format?: string; 'x-kn-formula-type'?: string }) | undefined;
  if (annotated?.['x-kn-formula-type'] === 'NUMBER') {
    return 'NUMBER';
  }
  if (annotated?.format === 'date') {
    return 'DATE';
  }
  if (annotated?.format === 'date-time') {
    return 'DATETIME';
  }
  switch (typeof value) {
    case 'boolean':
      return 'BOOLEAN';
    case 'number':
      return 'NUMBER';
    case 'string':
      return 'TEXT';
    default:
      return value !== null && typeof value === 'object' ? 'JSON' : null;
  }
}

export type FormulaOutcome =
  | { readonly kind: 'value'; readonly value: unknown }
  | { readonly kind: 'pending' }
  | { readonly kind: 'error' };

/** One mounted view's handle on the engine. */
export class FormulaHost {
  private engine: FormulaEngine | null = null;
  private loading = false;
  private failed = false;
  private readonly compiled = new Map<string, CompiledFormula>();

  constructor(
    private readonly load: FormulaLoader,
    private readonly environment: FormulaEnvironment,
    private readonly changed: () => void,
  ) {}

  evaluate(expression: string, schema: FormulaFieldSchema, values: FormulaValues): FormulaOutcome {
    if (this.failed) {
      return { kind: 'error' };
    }
    if (this.engine === null) {
      this.start();
      return { kind: 'pending' };
    }
    try {
      return { kind: 'value', value: this.engine.evaluate(this.compile(expression, schema), values, this.environment) };
    } catch {
      return { kind: 'error' };
    }
  }

  private compile(expression: string, schema: FormulaFieldSchema): CompiledFormula {
    const signature = `${expression}\u0000${Object.entries(schema)
      .map(([name, field]) => `${name}:${field.type}`)
      .sort()
      .join(',')}`;
    const known = this.compiled.get(signature);
    if (known !== undefined) {
      return known;
    }
    if (this.compiled.size >= MAX_COMPILED) {
      this.release();
    }
    const compiled = (this.engine as FormulaEngine).compile(expression, schema);
    this.compiled.set(signature, compiled);
    return compiled;
  }

  private start(): void {
    if (this.loading) {
      return;
    }
    this.loading = true;
    this.load().then(
      (engine) => {
        this.engine = engine;
        this.changed();
      },
      () => {
        this.failed = true;
        this.changed();
      },
    );
  }

  /** Frees every compiled handle. The shared engine stays for the next view. */
  release(): void {
    for (const compiled of this.compiled.values()) {
      compiled.dispose();
    }
    this.compiled.clear();
  }
}
