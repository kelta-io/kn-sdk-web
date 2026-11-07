import type { FormulaEngine } from '@kn/formula';
import {
  type FormulaCheckRequest,
  type FormulaCheckRequestResponse,
  type FormulaDefinition,
  type FormulaEnvironmentFieldSchema,
  type JsonValue,
  records,
} from '@kn/sdk';
import { useApi } from '@kn/sdk/react';
import { Button, ErrorMessage, Field, NativeSelect, Textarea, useT } from '@kn/ui';
import { type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { BlockError } from '../BlockError.tsx';
import { isCheck } from './check-response.ts';

type Check = FormulaCheckRequestResponse['data']['attributes'];
type Preview = NonNullable<Check['preview']>;
const EMPTY_VALUES: Readonly<Record<string, never>> = Object.freeze({});
const NO_COMPUTED: readonly string[] = Object.freeze([]);

export interface FormulaEditorProps {
  readonly collectionId?: string;
  readonly fieldId?: string;
  readonly value: FormulaDefinition;
  readonly onChange: (value: FormulaDefinition) => void;
  /** Collection metadata; keep this immutable between metadata revisions. */
  readonly fieldSchema: FormulaEnvironmentFieldSchema;
  /** Explicit caller samples only. The editor never fetches a record. */
  readonly sampleValues?: Readonly<Record<string, JsonValue>>;
  /** Computed names from collection metadata; their dependency previews belong to Core. */
  readonly computedFields?: readonly string[];
  /** The return type is the caller's: the select shows it and cannot change it. */
  readonly returnTypeFixed?: boolean;
  readonly disabled?: boolean;
  readonly testId?: string;
}

/** Server checks are authoritative; WASM is loaded only for explicit scalar preview. */
export function FormulaEditor({
  collectionId,
  fieldId,
  value,
  onChange,
  fieldSchema,
  sampleValues = EMPTY_VALUES,
  computedFields = NO_COMPUTED,
  returnTypeFixed = false,
  disabled = false,
  testId = 'formula-editor',
}: FormulaEditorProps): ReactNode {
  const api = useApi();
  const t = useT();
  const id = useId();
  const expression = useRef<HTMLTextAreaElement>(null);
  const generation = useRef(0);
  const inputs = useRef({
    api,
    collectionId,
    fieldId,
    expression: value.expression,
    returnType: value.returnType,
    fieldSchema,
    sampleValues,
    computedFields,
  });
  const [check, setCheck] = useState<Check | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [busy, setBusy] = useState<'check' | 'preview' | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [previewUnavailable, setPreviewUnavailable] = useState(false);

  useEffect(() => {
    inputs.current = {
      api,
      collectionId,
      fieldId,
      expression: value.expression,
      returnType: value.returnType,
      fieldSchema,
      sampleValues,
      computedFields,
    };
    generation.current += 1;
    setCheck(null);
    setPreview(null);
    setBusy(null);
    setError(null);
    setPreviewUnavailable(false);
    return () => {
      generation.current += 1;
    };
  }, [api, collectionId, fieldId, value.expression, value.returnType, fieldSchema, sampleValues, computedFields]);

  function edit(next: FormulaDefinition) {
    generation.current += 1;
    setCheck(null);
    setPreview(null);
    setBusy(null);
    setError(null);
    onChange(next);
  }

  async function validate() {
    if (!collectionId || disabled || busy !== null || !value.expression.trim()) return;
    const snapshot = inputs.current;
    const request = ++generation.current;
    setBusy('check');
    setCheck(null);
    setPreview(null);
    setError(null);
    setPreviewUnavailable(false);
    const body = {
      type: 'formula-checks',
      attributes: { expression: snapshot.expression, returnType: snapshot.returnType, values: snapshot.sampleValues },
      relationships: {
        collectionId: { data: { type: 'collections', id: collectionId } },
        ...(snapshot.fieldId === undefined ? {} : { fieldId: { data: { type: 'fields', id: snapshot.fieldId } } }),
      },
    } satisfies FormulaCheckRequest['data'];
    try {
      const answer = await records(snapshot.api, 'formula-checks').create({
        attributes: body.attributes,
        relationships: {
          collectionId: body.relationships.collectionId.data,
          ...(body.relationships.fieldId === undefined ? {} : { fieldId: body.relationships.fieldId.data }),
        },
      });
      if (request !== generation.current) return;
      const resource = answer.data as FormulaCheckRequestResponse['data'];
      if (
        answer.status !== 201 ||
        resource.type !== 'formula-checks' ||
        !resource.id ||
        !isCheck(resource.attributes)
      ) {
        throw new Error('Invalid formula check resource');
      }
      setCheck(resource.attributes);
    } catch (failure) {
      if (request === generation.current) setError(failure);
    } finally {
      if (request === generation.current) setBusy(null);
    }
  }

  async function evaluate() {
    if (!collectionId || disabled || busy !== null || !check?.valid) return;
    const snapshot = inputs.current;
    const request = ++generation.current;
    setBusy('preview');
    setPreview(null);
    setPreviewUnavailable(false);
    let engine: FormulaEngine | undefined;
    try {
      // Core resolves computed dependencies from metadata and ignores forged sample outputs.
      // A scalar-only client context cannot reproduce that graph authoritatively.
      if (check.fieldRefs.some((name) => snapshot.computedFields.includes(name))) {
        if (!check.preview) throw new Error('Computed preview unavailable');
        setPreview(check.preview);
        return;
      }
      const formula = await import('@kn/formula');
      if (request !== generation.current) return;
      engine = await formula.initializeFormula({ limits: check.limits });
      if (request !== generation.current) return;
      if (engine.metadata.engineVersion !== check.engineVersion || engine.metadata.tzdbVersion !== check.tzdbVersion) {
        throw new Error('Formula metadata changed');
      }
      const program = engine.compile(snapshot.expression, snapshot.fieldSchema);
      let candidate: Preview;
      try {
        const result = engine.evaluate(program, snapshot.sampleValues, check.environment);
        if (result !== null && !['string', 'number', 'boolean'].includes(typeof result)) {
          throw new Error('Formula preview must be scalar');
        }
        candidate = { value: result as Preview['value'] };
      } catch (failure) {
        if (failure instanceof formula.FormulaError && request === generation.current) {
          candidate = { value: null, error: failure.toJSON() };
        } else {
          throw failure;
        }
      } finally {
        program.dispose();
      }
      // Caller metadata can be stale or omit a computed classification. Never present a
      // local result that disagrees with Core's checked dependency graph and sample input.
      if (
        !check.preview ||
        !Object.is(candidate.value, check.preview.value) ||
        candidate.error?.code !== check.preview.error?.code ||
        candidate.error?.message !== check.preview.error?.message ||
        candidate.error?.position !== check.preview.error?.position
      ) {
        throw new Error('Formula preview disagrees with authoritative check');
      }
      if (request === generation.current) setPreview(candidate);
    } catch {
      if (request === generation.current) setPreviewUnavailable(true);
    } finally {
      engine?.dispose();
      if (request === generation.current) setBusy(null);
    }
  }

  return (
    <section data-testid={testId} className="flex flex-col gap-3" aria-busy={busy !== null}>
      <Field id={`${id}-expression`} label={t('blocks.formula.expression')} required>
        {(aria) => (
          <Textarea
            {...aria}
            ref={expression}
            testId="formula-expression"
            className="min-h-32 font-mono"
            value={value.expression}
            disabled={disabled}
            spellCheck={false}
            aria-invalid={check?.valid === false || undefined}
            aria-describedby={check?.diagnostics.length ? `${id}-diagnostics` : aria['aria-describedby']}
            onChange={(event) => edit({ ...value, expression: event.target.value })}
          />
        )}
      </Field>
      <Field id={`${id}-return`} label={t('blocks.formula.returnType')} required>
        {(aria) => (
          <NativeSelect
            {...aria}
            testId="formula-return-type"
            value={value.returnType}
            disabled={disabled || returnTypeFixed || fieldId !== undefined}
            onChange={(event) => edit({ ...value, returnType: event.target.value as FormulaDefinition['returnType'] })}
          >
            {(['TEXT', 'NUMBER', 'BOOLEAN'] as const).map((type) => (
              <option key={type} value={type}>
                {t(`blocks.formula.type.${type}`)}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      {!collectionId ? <p className="text-sm text-muted-fg">{t('blocks.formula.saveCollectionFirst')}</p> : null}
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          size="sm"
          disabled={!collectionId || disabled || busy !== null || !value.expression.trim()}
          onClick={() => void validate()}
        >
          {t(busy === 'check' ? 'blocks.formula.checking' : 'blocks.formula.check')}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={!collectionId || disabled || busy !== null || !check?.valid}
          onClick={() => void evaluate()}
        >
          {t(busy === 'preview' ? 'blocks.formula.previewing' : 'blocks.formula.preview')}
        </Button>
      </div>
      {error !== null ? (
        <fieldset disabled={disabled || busy !== null} className="min-w-0">
          <BlockError error={error} onRetry={() => void validate()} what="collection" />
        </fieldset>
      ) : null}
      {check ? (
        <div data-testid="formula-check-result" className="flex flex-col gap-2 text-sm" aria-live="polite">
          <p>{t(check.valid ? 'blocks.formula.valid' : 'blocks.formula.invalid')}</p>
          {check.diagnostics.length ? (
            <ul id={`${id}-diagnostics`} className="flex flex-col gap-1">
              {check.diagnostics.map((diagnostic, index) => (
                <li key={`${diagnostic.code}:${diagnostic.position ?? index}`}>
                  <button
                    type="button"
                    className="text-left text-danger underline-offset-2 hover:underline focus-visible:outline focus-visible:outline-ring"
                    onClick={() => {
                      expression.current?.focus();
                      if (diagnostic.position !== undefined)
                        expression.current?.setSelectionRange(diagnostic.position, diagnostic.position + 1);
                    }}
                  >
                    {diagnostic.message}
                    {diagnostic.position === undefined
                      ? null
                      : ` ${t('blocks.formula.position', { position: diagnostic.position + 1 })}`}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
          <p className="text-muted-fg">
            {t('blocks.formula.environment', { now: check.environment.now, tz: check.environment.tz })}
          </p>
        </div>
      ) : null}
      {preview ? (
        <div
          data-testid="formula-preview"
          className="rounded-md border border-border bg-surface px-3 py-2 text-sm"
          aria-live="polite"
        >
          <output className="font-mono">
            {preview.value === null ? t('blocks.formula.null') : String(preview.value)}
          </output>
          {preview.error ? <p className="text-danger">{preview.error.message}</p> : null}
        </div>
      ) : null}
      {previewUnavailable ? (
        <ErrorMessage title={t('blocks.formula.unavailable')} detail={t('blocks.formula.reload')} />
      ) : null}
    </section>
  );
}
