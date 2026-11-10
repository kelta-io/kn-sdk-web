/** The History tab and the activity timeline (spec p2/30 R16–R24, C7, C11, C12). */
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import { RecordDetail } from './RecordDetail.tsx';
import { type FakeRequest, jsonResponse } from './testing/fakeServer.ts';
import { id, TASK_RECORDS, TASKS } from './testing/fixtures.ts';
import { ROUTES, sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

const TRACKED = { ...TASKS, trackHistory: true };
const RECORD = id(1);
const ROOT = `/api/tasks/${RECORD}/_history`;

function version(number: number, attributes: Record<string, unknown> = {}, by: string | null = null) {
  return {
    type: 'record-versions',
    id: `v${number}`,
    attributes: {
      versionNumber: number,
      changeType: number === 1 ? 'CREATED' : 'UPDATED',
      changeSource: 'API',
      changedFields: ['title'],
      snapshot: { title: `Title ${number}` },
      createdAt: `2026-01-0${number}T00:00:00Z`,
      ...attributes,
    },
    relationships: by === null ? {} : { changedBy: { data: { type: 'users', id: by } } },
  };
}

const source = (name: string, order: number, kind: string, path: string, extra = {}) => ({
  type: 'activity-sources',
  id: name,
  attributes: { name, order, kind, path, params: {}, ...extra },
});

const VERSIONS = source('record-versions', 10, 'versions', '/api/{collection}/{id}/_history');
const MAIL = source('email-messages', 20, 'entries', '/api/notify/email-messages', {
  params: { 'filter[record]': '{id}' },
  timeField: 'createdAt',
  titleField: 'subject',
});

function list(data: readonly unknown[], next = false) {
  return jsonResponse(200, { data, links: next ? { next: '/x' } : {}, meta: { page: { total: data.length } } });
}

function server(
  rows: readonly unknown[],
  answer: (request: FakeRequest) => Response | undefined,
  tracked = true,
): ReturnType<typeof sampleServer> {
  const base = sampleServer({
    collections: [{ schema: tracked ? TRACKED : TASKS, records: TASK_RECORDS }],
    intercept: (request) =>
      request.path === '/api/activity-sources' ? list(rows) : request.method === 'GET' ? answer(request) : undefined,
  });
  return base;
}

function history(request: FakeRequest): Response | undefined {
  if (request.path === ROOT) return list([version(2), version(1)]);
  if (request.path === `${ROOT}/1`) return jsonResponse(200, { data: version(1) });
  if (request.path === `${ROOT}/2`) {
    return jsonResponse(200, { data: version(2, { snapshot: { title: 'Title 2' } }) });
  }
  return undefined;
}

function reads(fake: ReturnType<typeof sampleServer>, path: string) {
  return fake.requests.filter((request) => request.path.startsWith(path));
}

describe('the History tab', () => {
  it('has no tab, and skips the versions source, without tracking (R16, R22)', async () => {
    const fake = server([VERSIONS], history, false);
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, { server: fake });
    expect(await screen.findAllByTestId('activity-entry')).not.toHaveLength(0);
    expect(screen.queryByRole('tab', { name: 'History' })).not.toBeInTheDocument();
    expect(reads(fake, ROOT)).toHaveLength(0);
  });

  it('lists versions and opens one read-only, with "Not recorded" and a way back (R18, R19)', async () => {
    const user = userEvent.setup();
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, { server: server([], history) });
    await user.click(await screen.findByRole('tab', { name: 'History' }));
    const rows = await screen.findAllByTestId('record-version-row');
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent('v2');
    await user.click(rows[0] as HTMLElement);
    const detail = await screen.findByTestId('record-version-detail');
    expect(detail).toHaveTextContent('Title 2');
    expect(within(detail).getAllByTestId('record-version-changed')).toHaveLength(1);
    expect(within(detail).getAllByText('Not recorded').length).toBeGreaterThan(0);
    await user.click(screen.getByRole('button', { name: /back/i }));
    expect(await screen.findAllByTestId('record-version-row')).toHaveLength(2);
  });

  it('opens a version from the query parameter (R20)', async () => {
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([], history),
      query: { version: '1' },
      tab: 'history',
    });
    expect(await screen.findByTestId('record-version-detail')).toHaveTextContent('Title 1');
  });

  it('says so when the list is empty or fails (R17)', async () => {
    const user = userEvent.setup();
    const empty = renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([], (request) => (request.path === ROOT ? list([]) : undefined)),
    });
    await user.click(await screen.findByRole('tab', { name: 'History' }));
    expect(await screen.findByText('No versions recorded yet.')).toBeInTheDocument();
    empty.unmount();
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([], (request) => (request.path === ROOT ? jsonResponse(500, { errors: [] }) : undefined)),
    });
    await user.click(await screen.findByRole('tab', { name: 'History' }));
    expect(await screen.findByText('Failed to load record history.')).toBeInTheDocument();
  });
});

describe('the timeline', () => {
  it('links an update to its version (R23)', async () => {
    const user = userEvent.setup();
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([VERSIONS], history),
    });
    const link = await screen.findByRole('link', { name: 'Updated 1 field: title' });
    await user.click(link);
    expect(await screen.findByTestId('record-version-detail')).toHaveTextContent('Title 2');
  });

  it('shows an untracked record its own stamps (R22)', async () => {
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([], () => undefined, false),
    });
    const entries = await screen.findAllByTestId('activity-entry');
    expect(entries.map((entry) => entry.textContent).join(' ')).toMatch(/Created/);
  });

  it('shows five, then the rest, then fetches the source holding the mark (R21, C7)', async () => {
    const user = userEvent.setup();
    const rows = (from: number, count: number) =>
      Array.from({ length: count }, (_, n) =>
        version(9 - from - n, { createdAt: `2026-01-01T00:0${9 - from - n}:00Z` }),
      );
    const fake = server([VERSIONS], (request) => {
      if (request.path !== ROOT) return undefined;
      return request.url.searchParams.get('page[number]') === '1' ? list(rows(0, 6), true) : list(rows(6, 2));
    });
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, { server: fake });
    await waitFor(() => expect(screen.getAllByTestId('activity-entry')).toHaveLength(5));
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(screen.getAllByTestId('activity-entry')).toHaveLength(6));
    expect(reads(fake, ROOT)).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Show more' }));
    await waitFor(() => expect(screen.getAllByTestId('activity-entry')).toHaveLength(8));
  });

  it('reads mail only after the record, and shows it when allowed (R24)', async () => {
    const fake = server([VERSIONS, MAIL], (request) =>
      request.path === '/api/notify/email-messages'
        ? list([
            { type: 'email-messages', id: 'm1', attributes: { subject: 'Welcome', createdAt: '2026-02-01T00:00:00Z' } },
          ])
        : history(request),
    );
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, { server: fake });
    expect(await screen.findByText('Welcome')).toBeInTheDocument();
    const paths = fake.requests.map((request) => request.path);
    expect(paths.indexOf(`/api/tasks/${RECORD}`)).toBeLessThan(paths.indexOf('/api/notify/email-messages'));
    expect(reads(fake, '/api/notify/email-messages')[0]?.url.searchParams.get('filter[record]')).toBe(RECORD);
  });

  it('titles an entry from data copy and shows its detail line (kn-dev spec p3/12 C9)', async () => {
    const decisions = source('approval-decisions', 30, 'entries', '/api/approval-assignments', {
      timeField: 'decidedAt',
      titleMessage: 'core.activity.approvalDecision',
      titleVariant: 'status',
      detailField: 'comment',
    });
    const fake = server([decisions], (request) =>
      request.path === '/api/approval-assignments'
        ? list([
            {
              type: 'approval-assignments',
              id: 'a1',
              attributes: {
                decidedAt: '2026-02-01T00:00:00Z',
                status: 'REJECTED',
                step: 'Review',
                comment: 'Over budget',
              },
            },
          ])
        : undefined,
    );
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: fake,
      messages: { 'core.activity.approvalDecision.REJECTED': 'Rejected at {step}' },
    });
    const entry = (await screen.findByText('Rejected at Review')).closest('[data-testid="activity-entry"]');
    expect(entry).not.toBeNull();
    expect(entry).toHaveTextContent('Over budget');
    expect(within(screen.getByTestId('record-activity')).getAllByTestId('activity-entry')).toContain(entry);
  });

  it('leaves a 403 out silently, and tells of a 500 beside what loaded (C11, C12)', async () => {
    const answer = (status: number) => (request: FakeRequest) =>
      request.path === '/api/notify/email-messages' ? jsonResponse(status, { errors: [] }) : history(request);
    const silent = renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([VERSIONS, MAIL], answer(403)),
    });
    expect((await screen.findAllByTestId('activity-entry')).length).toBeGreaterThan(0);
    expect(screen.queryByText('Some activity could not be loaded.')).not.toBeInTheDocument();
    silent.unmount();
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, {
      server: server([VERSIONS, MAIL], answer(500)),
    });
    expect(await screen.findByText('Some activity could not be loaded.')).toBeInTheDocument();
    expect((await screen.findAllByTestId('activity-entry')).length).toBeGreaterThan(0);
  });

  it('refetches when the record is saved (C12)', async () => {
    const user = userEvent.setup();
    const fake = server([VERSIONS], history);
    renderBlock(<RecordDetail collection="tasks" id={RECORD} routes={ROUTES} />, { server: fake });
    await screen.findAllByTestId('activity-entry');
    const before = reads(fake, ROOT).length;
    await user.click(screen.getByRole('button', { name: /edit title/i }));
    const input = screen.getByRole('textbox', { name: /title/i });
    await user.clear(input);
    await user.type(input, 'Changed{Enter}');
    await waitFor(() => expect(reads(fake, ROOT).length).toBeGreaterThan(before));
  });
});
