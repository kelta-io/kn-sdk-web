import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { RecordForm } from './RecordForm.tsx';
import { jsonResponse } from './testing/fakeServer.ts';
import { TASKS } from './testing/fixtures.ts';
import { ROUTES, sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

const engine = vi.hoisted(() => ({
  compile: vi.fn(),
  evaluate: vi.fn(),
}));

vi.mock('@kn/formula', () => ({
  initializeFormula: async () => engine,
}));

const RULE = {
  name: 'needs_estimate',
  errorConditionFormula: 'ISBLANK(estimate)',
  errorMessage: 'Estimate the task',
  errorField: 'title',
  evaluateOn: 'CREATE_AND_UPDATE',
  severity: 'ERROR',
} as const;

function server(rule: Record<string, unknown>) {
  return sampleServer({
    intercept: (request) =>
      request.method === 'GET' && request.path === '/api/collection-definitions/tasks'
        ? jsonResponse(200, {
            data: {
              type: 'collection-definitions',
              id: 'tasks',
              attributes: { ...TASKS, validationRules: [rule], formulaTimeZone: 'UTC' },
              relationships: {},
              links: { self: '/api/collection-definitions/tasks' },
            },
          })
        : undefined,
  });
}

async function save(rule: Record<string, unknown>) {
  const user = userEvent.setup();
  const rendered = renderBlock(<RecordForm collection="tasks" routes={ROUTES} />, { server: server(rule) });
  await screen.findByTestId('form-fields');
  await user.type(screen.getByTestId('field-title'), 'Write');
  await user.click(screen.getByTestId('save-button'));
  return rendered;
}

function posts(rendered: Awaited<ReturnType<typeof save>>) {
  return rendered.server.requests.filter((request) => request.method === 'POST');
}

describe('RecordForm client rules', () => {
  beforeEach(() => {
    engine.compile.mockReset();
    engine.evaluate.mockReset();
    engine.compile.mockReturnValue({ dispose: vi.fn() });
  });

  it('a failed ERROR rule shows at its field and sends nothing', async () => {
    engine.evaluate.mockReturnValue(true);
    const rendered = await save(RULE);
    expect(await screen.findAllByText('Estimate the task')).not.toHaveLength(0);
    expect(posts(rendered)).toHaveLength(0);
  });

  it('a failed WARNING rule shows and the record is sent', async () => {
    engine.evaluate.mockReturnValue(true);
    const rendered = await save({ ...RULE, severity: 'WARNING' });
    expect(await screen.findByText('Estimate the task')).toBeInTheDocument();
    await waitFor(() => expect(posts(rendered)).toHaveLength(1));
  });

  it('a rule that does not compile leaves the decision to the server', async () => {
    engine.compile.mockImplementation(() => {
      throw new Error('does not compile');
    });
    const rendered = await save(RULE);
    await waitFor(() => expect(posts(rendered)).toHaveLength(1));
  });

  it('a rule that fails at run time leaves the decision to the server', async () => {
    engine.evaluate.mockImplementation(() => {
      throw new Error('division by zero');
    });
    const rendered = await save(RULE);
    await waitFor(() => expect(posts(rendered)).toHaveLength(1));
  });

  it('a rule of the other event does not run', async () => {
    const rendered = await save({ ...RULE, evaluateOn: 'UPDATE' });
    await waitFor(() => expect(posts(rendered)).toHaveLength(1));
    expect(engine.compile).not.toHaveBeenCalled();
  });
});
