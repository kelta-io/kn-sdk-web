import type {
  CompiledFormula,
  FormulaCheck,
  FormulaDiagnostic,
  FormulaDiagnosticCode,
  FormulaEngine,
  FormulaEnvironment,
  FormulaFieldSchema,
  FormulaInitialization,
  FormulaLimits,
  FormulaMetadata,
  FormulaResult,
  FormulaValue,
  FormulaValueType,
} from './types.ts';
import { opaqueCompiled } from './types.ts';

/** Structured formula failure. Runtime diagnostics contain no record values. */
export class FormulaError extends Error implements FormulaDiagnostic {
  readonly code: FormulaDiagnosticCode;
  readonly position?: number;
  constructor(diagnostic: FormulaDiagnostic) {
    super(diagnostic.message);
    this.name = 'FormulaError';
    this.code = diagnostic.code;
    if (diagnostic.position !== undefined) this.position = diagnostic.position;
  }
  toJSON(): FormulaDiagnostic {
    return {
      code: this.code,
      message: this.message,
      ...(this.position === undefined ? {} : { position: this.position }),
    };
  }
}

export interface Transport {
  compile(expression: string, schema: string, limits: string): string;
  check(expression: string, schema: string, limits: string): string;
  extractFieldRefs(expression: string, limits: string): string;
  evaluateObject(handle: number, values: unknown, environment: string, limits: string): string;
  evaluateBooleanObject(handle: number, values: unknown, environment: string, limits: string): string;
  metadata(): string;
  selfTest(): string;
  dispose(handle: number): boolean;
  free(): void;
}
const codes = new Set<FormulaDiagnosticCode>([
  'SYNTAX',
  'UNKNOWN_FIELD',
  'UNKNOWN_FUNCTION',
  'ARITY',
  'TYPE',
  'RETURN_TYPE',
  'CYCLE',
  'LIMIT',
  'DIVISION_BY_ZERO',
  'OVERFLOW',
  'INVALID_REGEX',
  'INVALID_DATE',
  'DEPENDENCY_ERROR',
]);
export function failure(message: string, code: FormulaDiagnosticCode = 'TYPE'): FormulaError {
  return new FormulaError({ code, message });
}
function response<T>(text: string): T {
  try {
    const result = JSON.parse(text);
    if (result?.ok === true) return result.value as T;
    const diagnostic = result?.error;
    if (result?.ok === false && codes.has(diagnostic?.code) && typeof diagnostic.message === 'string')
      throw new FormulaError(diagnostic);
  } catch (error) {
    if (error instanceof FormulaError) throw error;
  }
  throw failure('Invalid formula engine response');
}
function guarded<T>(operation: () => T): T {
  try {
    return operation();
  } catch (error) {
    if (error instanceof FormulaError) throw error;
    throw failure('Formula engine operation failed');
  }
}
const defaults: FormulaLimits = Object.freeze({
  maxExpressionBytes: 65536,
  maxNesting: 512,
  maxEvaluationSteps: 1000000,
  maxOutputBytes: 1048576,
});
export function effectiveLimits(options: FormulaInitialization = {}): FormulaLimits {
  const limits = { ...defaults, ...options.limits };
  const maxima: FormulaLimits = {
    maxExpressionBytes: 1048576,
    maxNesting: 512,
    maxEvaluationSteps: 10000000,
    maxOutputBytes: 16777216,
  };
  for (const [key, value] of Object.entries(limits)) {
    if (!Object.hasOwn(maxima, key)) throw failure('Unknown formula limit');
    if (!Number.isInteger(value) || value < 1 || value > maxima[key as keyof FormulaLimits])
      throw failure('Formula resource limit exceeded', 'LIMIT');
  }
  return Object.freeze(limits);
}
function explicitEnvironment(environment: FormulaEnvironment): string {
  const now = Object.getOwnPropertyDescriptor(environment, 'now');
  const tz = Object.getOwnPropertyDescriptor(environment, 'tz');
  if (
    !now ||
    !tz ||
    !Object.hasOwn(now, 'value') ||
    !Object.hasOwn(tz, 'value') ||
    typeof now.value !== 'string' ||
    typeof tz.value !== 'string'
  )
    throw failure('An explicit formula clock and time zone are required');
  return JSON.stringify({ now: now.value, tz: tz.value });
}
export function createEngine(transport: Transport, limits: FormulaLimits): FormulaEngine {
  const handles = new WeakMap<CompiledFormula, number>();
  const encodedLimits = JSON.stringify(limits);
  const metadata = Object.freeze(JSON.parse(transport.metadata()) as FormulaMetadata);
  let closed = false;
  let running = false;
  const active = () => {
    if (closed) throw failure('Formula engine is disposed');
  };
  const operation = <T>(work: () => T): T => {
    active();
    if (running) throw failure('Formula engine operation is active');
    running = true;
    try {
      return guarded(work);
    } finally {
      running = false;
    }
  };
  const handle = (compiled: CompiledFormula) => {
    active();
    const identifier = handles.get(compiled);
    if (identifier === undefined) throw failure('Invalid, foreign or disposed formula handle');
    return identifier;
  };
  const schema = (value?: FormulaFieldSchema) => JSON.stringify(value ?? null);
  const engine: FormulaEngine = {
    metadata,
    limits,
    compile(expression, fieldSchema) {
      return operation(() => {
        active();
        if (typeof expression !== 'string') throw failure('Formula expression must be text');
        const result = response<{
          handle: number;
          inferredType: FormulaValueType;
          nullable: boolean;
          fieldRefs: string[];
        }>(transport.compile(expression, schema(fieldSchema), encodedLimits));
        const compiled = opaqueCompiled({
          inferredType: result.inferredType,
          nullable: result.nullable,
          fieldRefs: Object.freeze([...result.fieldRefs]),
          dispose() {
            if (running) throw failure('Formula engine operation is active');
            const identifier = handles.get(compiled);
            if (identifier !== undefined && !closed) transport.dispose(identifier);
            handles.delete(compiled);
          },
        });
        handles.set(compiled, result.handle);
        return compiled;
      });
    },
    check(expression, fieldSchema) {
      return operation(() => {
        active();
        return response<FormulaCheck>(transport.check(expression, schema(fieldSchema), encodedLimits));
      });
    },
    extractFieldRefs(expression) {
      return operation(() => {
        active();
        return Object.freeze(response<string[]>(transport.extractFieldRefs(expression, encodedLimits)));
      });
    },
    evaluate(compiled, values, environment) {
      return operation(() =>
        response<FormulaValue>(
          transport.evaluateObject(handle(compiled), values, explicitEnvironment(environment), encodedLimits),
        ),
      );
    },
    evaluateBoolean(compiled, values, environment) {
      return operation(() =>
        response<boolean>(
          transport.evaluateBooleanObject(handle(compiled), values, explicitEnvironment(environment), encodedLimits),
        ),
      );
    },
    evaluateMany(compiled, values, environment) {
      return operation(() => {
        const identifier = handle(compiled);
        const captured = explicitEnvironment(environment);
        if (!Array.isArray(values)) throw failure('Formula batch values must be an array');
        const length = Object.getOwnPropertyDescriptor(values, 'length')?.value;
        if (!Number.isInteger(length) || length < 0) throw failure('Formula batch values must be an array');
        const results: FormulaResult[] = [];
        for (let index = 0; index < length; index += 1) {
          try {
            const descriptor = Object.getOwnPropertyDescriptor(values, String(index));
            if (!descriptor || !Object.hasOwn(descriptor, 'value'))
              throw failure('Formula batch rows must be own data properties');
            results.push({
              value: guarded(() =>
                response<FormulaValue>(transport.evaluateObject(identifier, descriptor.value, captured, encodedLimits)),
              ),
            });
          } catch (error) {
            results.push({
              value: null,
              error:
                error instanceof FormulaError ? error.toJSON() : failure('Formula engine operation failed').toJSON(),
            });
          }
        }
        return results;
      });
    },
    dispose() {
      if (running) throw failure('Formula engine operation is active');
      if (!closed) {
        closed = true;
        transport.free();
      }
    },
  };
  return Object.freeze(engine);
}
