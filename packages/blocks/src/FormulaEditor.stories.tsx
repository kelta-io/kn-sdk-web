import type { FormulaDefinition, FormulaEnvironmentFieldSchema } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FormulaEditor } from './formula/FormulaEditor.tsx';
import { createFakeServer, errorResponse, jsonResponse } from './testing/fakeServer.ts';
import { FakeBlocks } from './testing/harness.tsx';

export default {
  title: 'blocks/FormulaEditor',
  meta: { components: ['kn.formula-editor'] },
} satisfies StoryDefault;

const SCHEMA: FormulaEnvironmentFieldSchema = { Amount: { type: 'NUMBER', nullable: false } };
const SAMPLES = { Amount: '9007199254740993' };
const ENV = { now: '2026-11-03T00:30:00.123Z', tz: 'America/New_York' };
const LIMITS = { maxExpressionBytes: 65536, maxNesting: 512, maxEvaluationSteps: 1000000, maxOutputBytes: 1048576 };

function Example({
  mode = 'default',
}: {
  mode?:
    | 'default'
    | 'empty'
    | 'disabled'
    | 'existing'
    | 'invalid'
    | 'error'
    | 'loading'
    | 'runtime-error'
    | 'collection-draft';
}) {
  const [value, setValue] = useState<FormulaDefinition>({
    expression:
      mode === 'empty' ? '' : mode === 'invalid' ? 'Amount +' : mode === 'runtime-error' ? '1 / 0' : 'Amount + 1',
    returnType: 'NUMBER',
  });
  const [server] = useState(() =>
    createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: () => {
        if (mode === 'loading') return new Promise<Response>(() => {});
        if (mode === 'error') return errorResponse(503, 'DATABASE_BUSY', 'The service is busy');
        return jsonResponse(
          201,
          {
            data: {
              type: 'formula-checks',
              id: 'story-check',
              attributes: {
                valid: mode !== 'invalid',
                inferredType: 'NUMBER',
                nullable: false,
                fieldRefs: mode === 'runtime-error' ? [] : ['Amount'],
                diagnostics:
                  mode === 'invalid' ? [{ code: 'SYNTAX', message: 'Expected an operand', position: 8 }] : [],
                environment: ENV,
                limits: LIMITS,
                engineVersion: '1.0.0',
                tzdbVersion: '2026e',
                ...(mode === 'invalid'
                  ? {}
                  : {
                      preview:
                        mode === 'runtime-error'
                          ? { value: null, error: { code: 'DIVISION_BY_ZERO', message: 'Division by zero' } }
                          : { value: '9007199254740994' },
                    }),
              },
            },
          },
          { 'Cache-Control': 'no-store' },
        );
      },
    }),
  );
  return (
    <FakeBlocks server={server}>
      <FormulaEditor
        {...(mode === 'collection-draft' ? {} : { collectionId: 'story-collection' })}
        {...(mode === 'existing' ? { fieldId: 'story-field' } : {})}
        value={value}
        onChange={setValue}
        fieldSchema={SCHEMA}
        sampleValues={SAMPLES}
        disabled={mode === 'disabled'}
      />
    </FakeBlocks>
  );
}

export const Default: Story = () => <Example />;
export const Empty: Story = () => <Example mode="empty" />;
export const Disabled: Story = () => <Example mode="disabled" />;
export const Existing: Story = () => <Example mode="existing" />;
export const Invalid: Story = () => <Example mode="invalid" />;
export const ServiceError: Story = () => <Example mode="error" />;
export const Loading: Story = () => <Example mode="loading" />;

export const RuntimeError: Story = () => <Example mode="runtime-error" />;

export const CollectionDraft: Story = () => <Example mode="collection-draft" />;
