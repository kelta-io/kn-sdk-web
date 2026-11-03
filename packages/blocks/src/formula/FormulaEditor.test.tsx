import { FormulaError } from '@kn/formula';
import type { FormulaDefinition, FormulaEnvironmentFieldSchema } from '@kn/sdk';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createFakeServer, errorResponse, jsonResponse } from '../testing/fakeServer.ts';
import { renderBlock } from '../testing/render.tsx';
import { FormulaEditor } from './FormulaEditor.tsx';

const runtime = vi.hoisted(() => ({
  initialize: vi.fn(),
  compile: vi.fn(),
  evaluate: vi.fn(),
  dispose: vi.fn(),
  programDispose: vi.fn(),
}));
vi.mock('@kn/formula', () => ({
  initializeFormula: runtime.initialize,
  FormulaError: class extends Error {
    constructor(readonly diagnostic: { code: string; message: string; position?: number }) {
      super(diagnostic.message);
    }
    toJSON() {
      return this.diagnostic;
    }
  },
}));

const SCHEMA: FormulaEnvironmentFieldSchema = { Amount: { type: 'NUMBER', nullable: false } };
const VALUES = { Amount: '9007199254740993' };
const LIMITS = { maxExpressionBytes: 65536, maxNesting: 512, maxEvaluationSteps: 1000000, maxOutputBytes: 1048576 };
const ENV = { now: '2026-11-03T00:30:00.123Z', tz: 'America/New_York' };
const ATTRS = {
  valid: true,
  inferredType: 'NUMBER',
  nullable: false,
  fieldRefs: ['Amount'],
  diagnostics: [],
  environment: ENV,
  limits: LIMITS,
  engineVersion: '1.0.0',
  tzdbVersion: '2026e',
  preview: { value: '9007199254740994' },
};

function answer(attributes: object = ATTRS) {
  return jsonResponse(
    201,
    { data: { type: 'formula-checks', id: 'check-1', attributes } },
    { 'Cache-Control': 'no-store' },
  );
}
function Host({ fieldId, computedFields }: { fieldId?: string; computedFields?: readonly string[] }) {
  const [value, setValue] = useState<FormulaDefinition>({ expression: 'Amount + 1', returnType: 'NUMBER' });
  return (
    <FormulaEditor
      collectionId="collection-1"
      {...(fieldId === undefined ? {} : { fieldId })}
      {...(computedFields === undefined ? {} : { computedFields })}
      value={value}
      onChange={setValue}
      fieldSchema={SCHEMA}
      sampleValues={VALUES}
    />
  );
}

function Toggle() {
  const [disabled, setDisabled] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setDisabled(true)}>
        Disable editor
      </button>
      <FormulaEditor
        collectionId="collection-1"
        value={{ expression: 'Amount + 1', returnType: 'NUMBER' }}
        onChange={() => {}}
        fieldSchema={SCHEMA}
        disabled={disabled}
      />
    </>
  );
}

beforeEach(() => {
  for (const method of Object.values(runtime)) method.mockReset();
  runtime.compile.mockReturnValue({ dispose: runtime.programDispose });
  runtime.evaluate.mockReturnValue('9007199254740994');
  runtime.initialize.mockResolvedValue({
    metadata: { engineVersion: '1.0.0', tzdbVersion: '2026e' },
    compile: runtime.compile,
    evaluate: runtime.evaluate,
    dispose: runtime.dispose,
  });
});

describe('FormulaEditor', () => {
  it('uses the real transport, keeps WASM lazy and evaluates with the checked environment and budgets', async () => {
    const server = createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: (request) => (request.path === '/api/formula-checks' ? answer() : undefined),
    });
    const user = userEvent.setup();
    renderBlock(<Host />, { server });
    expect(server.requests).toHaveLength(0);
    expect(runtime.initialize).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByText('Formula is valid');
    expect(server.requests[0]?.body).toEqual({
      data: {
        type: 'formula-checks',
        attributes: {
          expression: 'Amount + 1',
          returnType: 'NUMBER',
          values: VALUES,
        },
        relationships: { collectionId: { data: { type: 'collections', id: 'collection-1' } } },
      },
    });
    expect(runtime.initialize).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByText('9007199254740994');
    expect(runtime.initialize).toHaveBeenCalledWith({ limits: LIMITS });
    expect(runtime.compile).toHaveBeenCalledWith('Amount + 1', SCHEMA);
    expect(runtime.evaluate).toHaveBeenCalledWith(expect.anything(), VALUES, ENV);
    expect(runtime.programDispose).toHaveBeenCalledOnce();
    expect(runtime.dispose).toHaveBeenCalledOnce();
  });

  it('locks an existing return type and focuses the exact UTF-16 diagnostic offset', async () => {
    const server = createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: () =>
        answer({ ...ATTRS, valid: false, diagnostics: [{ code: 'SYNTAX', message: 'Expected operand', position: 3 }] }),
    });
    const user = userEvent.setup();
    renderBlock(<Host fieldId="field-1" />, { server });
    expect(screen.getByLabelText(/result type/i)).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await user.click(await screen.findByRole('button', { name: /Expected operand/ }));
    const input = screen.getByRole('textbox', { name: /expression/i }) as HTMLTextAreaElement;
    expect(input).toHaveFocus();
    expect(input.selectionStart).toBe(3);
    expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
    expect(runtime.initialize).not.toHaveBeenCalled();
    expect(server.requests[0]?.body).toMatchObject({
      data: { relationships: { fieldId: { data: { type: 'fields', id: 'field-1' } } } },
    });
  });

  it('discards a delayed check after the user changes the expression', async () => {
    let complete: (value: Response) => void = () => {
      throw new Error('request not started');
    };
    const pending = new Promise<Response>((resolve) => {
      complete = resolve;
    });
    const server = createFakeServer({ collections: [], fieldTypes: [], intercept: () => pending });
    const user = userEvent.setup();
    renderBlock(<Host />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    const input = screen.getByRole('textbox', { name: /expression/i });
    await user.clear(input);
    await user.type(input, 'Amount + 2');
    await act(async () => {
      complete(answer());
      await pending;
    });
    await waitFor(() => expect(screen.queryByText('Formula is valid')).not.toBeInTheDocument());
    expect(input).toHaveValue('Amount + 2');
    expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
  });

  it('uses authoritative computed-dependency preview instead of trusting caller-supplied output', async () => {
    const computed = ['Amount'];
    const server = createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: () => answer({ ...ATTRS, preview: { value: 42 } }),
    });
    const user = userEvent.setup();
    renderBlock(<Host computedFields={computed} />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByText('Formula is valid');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByText('42');
    expect(runtime.initialize).not.toHaveBeenCalled();
    expect(runtime.evaluate).not.toHaveBeenCalled();
  });

  it('disposes a late engine initialization after unmount without evaluating stale input', async () => {
    let finish: (value: object) => void = () => {
      throw new Error('initialization not started');
    };
    const pending = new Promise<object>((resolve) => {
      finish = resolve;
    });
    runtime.initialize.mockReturnValue(pending);
    const server = createFakeServer({ collections: [], fieldTypes: [], intercept: () => answer() });
    const user = userEvent.setup();
    const view = renderBlock(<Host />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByText('Formula is valid');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await waitFor(() => expect(runtime.initialize).toHaveBeenCalledOnce());
    view.unmount();
    await act(async () => {
      finish({ metadata: { engineVersion: '1.0.0', tzdbVersion: '2026e' }, dispose: runtime.dispose });
      await pending;
    });
    expect(runtime.dispose).toHaveBeenCalledOnce();
    expect(runtime.compile).not.toHaveBeenCalled();
    expect(runtime.evaluate).not.toHaveBeenCalled();
  });

  it('retains edits after an unavailable check and refuses an engine-version mismatch', async () => {
    let unavailable = true;
    const server = createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: () =>
        unavailable
          ? errorResponse(503, 'UNAVAILABLE', 'Unavailable')
          : answer({ ...ATTRS, engineVersion: 'next-engine' }),
    });
    const user = userEvent.setup();
    renderBlock(<Host />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByRole('alert');
    expect(screen.getByRole('textbox', { name: /expression/i })).toHaveValue('Amount + 1');
    unavailable = false;
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByText('Formula is valid');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    await screen.findByText('Preview is unavailable');
    expect(runtime.evaluate).not.toHaveBeenCalled();
    expect(runtime.dispose).toHaveBeenCalledOnce();
  });

  it.each(['stale classification', 'missing server preview'])(
    'refuses an unauthoritative local result: %s',
    async (kind) => {
      const attrs = { ...ATTRS, preview: kind === 'stale classification' ? { value: 42 } : undefined };
      const server = createFakeServer({ collections: [], fieldTypes: [], intercept: () => answer(attrs) });
      const user = userEvent.setup();
      renderBlock(<Host />, { server });
      await user.click(screen.getByRole('button', { name: 'Check formula' }));
      await screen.findByText('Formula is valid');
      await user.click(screen.getByRole('button', { name: 'Preview' }));
      await screen.findByText('Preview is unavailable');
      expect(screen.queryByTestId('formula-preview')).not.toBeInTheDocument();
      expect(runtime.programDispose).toHaveBeenCalledOnce();
      expect(runtime.dispose).toHaveBeenCalledOnce();
    },
  );

  it('preserves typed null and its matching runtime diagnostic without displaying an error sentinel', async () => {
    const diagnostic = { code: 'DIVISION_BY_ZERO' as const, message: 'Division by zero', position: 7 };
    runtime.evaluate.mockImplementation(() => {
      throw new FormulaError(diagnostic);
    });
    const server = createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: () => answer({ ...ATTRS, preview: { value: null, error: diagnostic } }),
    });
    const user = userEvent.setup();
    renderBlock(<Host />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByText('Formula is valid');
    await user.click(screen.getByRole('button', { name: 'Preview' }));
    const preview = await screen.findByTestId('formula-preview');
    expect(preview.querySelector('output')).toHaveTextContent('null');
    expect(preview).toHaveTextContent('Division by zero');
    expect(preview).not.toHaveTextContent('#ERROR');
    expect(runtime.programDispose).toHaveBeenCalledOnce();
    expect(runtime.dispose).toHaveBeenCalledOnce();
  });

  it('disables an error retry when the editor is subsequently disabled', async () => {
    const server = createFakeServer({
      collections: [],
      fieldTypes: [],
      intercept: () => errorResponse(503, 'UNAVAILABLE', 'Unavailable'),
    });
    const user = userEvent.setup();
    renderBlock(<Toggle />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    const retry = await screen.findByRole('button', { name: /retry|try again/i });
    await user.click(screen.getByRole('button', { name: 'Disable editor' }));
    expect(retry).toBeDisabled();
    await user.click(retry);
    expect(server.requests).toHaveLength(1);
  });
  it.each([
    { ...ATTRS, valid: 'true' },
    { ...ATTRS, diagnostics: null },
    { ...ATTRS, environment: null },
    { ...ATTRS, preview: { value: { secret: 'not scalar' } } },
  ])('keeps malformed check responses out of the render and preview paths', async (attrs) => {
    const server = createFakeServer({ collections: [], fieldTypes: [], intercept: () => answer(attrs) });
    const user = userEvent.setup();
    renderBlock(<Host />, { server });
    await user.click(screen.getByRole('button', { name: 'Check formula' }));
    await screen.findByRole('alert');
    expect(screen.queryByTestId('formula-check-result')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
    expect(screen.getByRole('textbox', { name: /expression/i })).toHaveValue('Amount + 1');
    expect(runtime.initialize).not.toHaveBeenCalled();
  });
});

function Draft() {
  const [value, setValue] = useState<FormulaDefinition>({ expression: '', returnType: 'NUMBER' });
  return <FormulaEditor value={value} onChange={setValue} fieldSchema={SCHEMA} />;
}

it('edits a collection draft without dispatching checks or loading preview before collection save', async () => {
  const source = createFakeServer({ collections: [], fieldTypes: [], intercept: () => answer() });
  const user = userEvent.setup();
  renderBlock(<Draft />, { server: source });
  await user.type(screen.getByRole('textbox', { name: /expression/i }), 'Amount + 2');
  expect(screen.getByRole('textbox', { name: /expression/i })).toHaveValue('Amount + 2');
  expect(screen.getByRole('combobox', { name: /result type/i })).not.toBeDisabled();
  expect(screen.getByRole('button', { name: 'Check formula' })).toBeDisabled();
  expect(screen.getByRole('button', { name: 'Preview' })).toBeDisabled();
  expect(screen.getByText('Save the collection before checking or previewing this expression.')).toBeInTheDocument();
  expect(source.requests).toHaveLength(0);
  expect(runtime.initialize).not.toHaveBeenCalled();
});
