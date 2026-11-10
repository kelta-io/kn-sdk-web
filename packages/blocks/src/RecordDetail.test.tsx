import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';
import type { RecordAction, RecordActionProps } from './context.tsx';
import { RecordDetail } from './RecordDetail.tsx';
import { createFakeServer } from './testing/fakeServer.ts';
import { etagOfFixture, FIELD_TYPES, id, READINGS, resource, TASK_RECORDS, TASKS } from './testing/fixtures.ts';
import { ROUTES, sampleServer } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

function ActionDialog({ record, close }: RecordActionProps) {
  return (
    <div role="dialog" aria-label="Action">
      {record.id}
      <button type="button" onClick={close}>
        Done
      </button>
    </div>
  );
}

function requests(server: ReturnType<typeof sampleServer>, method: string) {
  return server.requests.filter((request) => request.method === method);
}

describe('RecordDetail', () => {
  it('shows the display value as the h1 and every visible field, audit fields last', async () => {
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />);
    expect(await screen.findByRole('heading', { level: 1, name: 'Write the release notes' })).toBeInTheDocument();
    const values = screen.getByTestId('field-values');
    const labels = within(values)
      .getAllByRole('term')
      .map((term) => term.textContent);
    expect(labels.slice(0, 2)).toEqual(['Title', 'Notes']);
    expect(labels.slice(-4)).toEqual(['Created at', 'Created by', 'Updated at', 'Updated by']);
    expect(screen.getByTestId('edit-button')).toHaveAttribute('href', `/app.record-edit/tasks/${id(1)}`);
    expect(screen.getByRole('button', { name: /more actions/i })).toBeInTheDocument();
    // System-maintained fields are not editable inline.
    expect(screen.getByTestId('inline-field-title')).toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-createdAt')).not.toBeInTheDocument();
  });

  it('keeps inline edit but shows no Edit button when the routes name no edit page', async () => {
    const routes = { list: ROUTES.list, detail: ROUTES.detail };
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={routes} />);
    await screen.findByRole('heading', { level: 1, name: 'Write the release notes' });
    expect(screen.queryByTestId('edit-button')).not.toBeInTheDocument();
    expect(screen.getByTestId('inline-field-title')).toBeInTheDocument();
  });

  it('uses the record id as the display value without a display field', async () => {
    const server = createFakeServer({
      collections: [{ schema: READINGS, records: [resource('readings', id(50), { value: 2.5 })] }],
      fieldTypes: FIELD_TYPES,
    });
    renderBlock(<RecordDetail collection="readings" id={id(50)} routes={ROUTES} />, { server });
    expect(await screen.findByRole('heading', { level: 1, name: id(50) })).toBeInTheDocument();
  });

  it('commits an inline edit of one field with If-Match on Enter and stays', async () => {
    const user = userEvent.setup();
    const { server, navigate } = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />);
    await user.click(await screen.findByRole('button', { name: /edit title/i }));
    const input = screen.getByRole('textbox', { name: /title/i });
    expect(input).toHaveFocus();
    await user.clear(input);
    await user.type(input, 'Release notes, final{Enter}');

    await waitFor(() => expect(screen.getByTestId('inline-field-title')).toHaveTextContent('Release notes, final'));
    const [patch] = requests(server, 'PATCH');
    expect(patch?.headers.get('If-Match')).toBe(etagOfFixture(TASK_RECORDS, id(1)));
    expect(patch?.body).toEqual({ data: { type: 'tasks', id: id(1), attributes: { title: 'Release notes, final' } } });
    expect(navigate).not.toHaveBeenCalled();
  });

  it('commits on blur and cancels on Escape', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />);
    await user.click(await screen.findByRole('button', { name: /edit estimate/i }));
    await user.clear(screen.getByRole('spinbutton', { name: /estimate/i }));
    await user.type(screen.getByRole('spinbutton', { name: /estimate/i }), '5');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(requests(server, 'PATCH')).toHaveLength(0);

    await user.click(screen.getByRole('button', { name: /edit estimate/i }));
    await user.clear(screen.getByRole('spinbutton', { name: /estimate/i }));
    await user.type(screen.getByRole('spinbutton', { name: /estimate/i }), '5');
    await user.tab();
    await waitFor(() => expect(requests(server, 'PATCH')).toHaveLength(1));
    expect(requests(server, 'PATCH')[0]?.body).toMatchObject({ data: { attributes: { estimate: 5 } } });
  });

  it('checks the field before saving', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />);
    await user.click(await screen.findByRole('button', { name: /edit title/i }));
    await user.clear(screen.getByRole('textbox', { name: /title/i }));
    await user.keyboard('{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('Title is required');
    expect(screen.getByRole('textbox', { name: /title/i })).toHaveAttribute('aria-invalid', 'true');
    expect(requests(server, 'PATCH')).toHaveLength(0);
  });

  it('opens the conflict prompt when someone else saved first', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />);
    await user.click(await screen.findByRole('button', { name: /edit title/i }));
    server.touch('tasks', id(1), { title: 'Theirs' });
    await user.type(screen.getByRole('textbox', { name: /title/i }), ' (mine){Enter}');

    const prompt = await screen.findByTestId('record-conflict-dialog');
    await user.click(within(prompt).getByRole('button', { name: 'Reload latest' }));
    await waitFor(() => expect(screen.getByTestId('inline-field-title')).toHaveTextContent('Theirs'));
  });

  it('deletes with If-Match after the confirmation, then opens the list with a toast', async () => {
    const user = userEvent.setup();
    const { server, navigate } = renderBlock(<RecordDetail collection="tasks" id={id(2)} routes={ROUTES} />);
    await user.click(await screen.findByRole('button', { name: /more actions/i }));
    await user.click(await screen.findByTestId('delete-button'));
    const confirm = await screen.findByRole('alertdialog');
    await user.click(within(confirm).getByRole('button', { name: 'Delete' }));

    await waitFor(() => expect(navigate).toHaveBeenCalledWith('app.records', { collection: 'tasks' }));
    expect(requests(server, 'DELETE')[0]?.headers.get('If-Match')).toBe(etagOfFixture(TASK_RECORDS, id(2)));
    expect(await screen.findByText('Record deleted')).toBeInTheDocument();
  });

  it('offers the route record actions in More actions', async () => {
    const user = userEvent.setup();
    const action: RecordAction = {
      key: 'demo.greet',
      labelKey: 'blocks.detail.edit',
      visible: ({ record }) => record.attributes.done === false,
      Dialog: ActionDialog,
    };
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} actions={['demo.greet', 'missing']} />, {
      recordActions: { 'demo.greet': action },
    });
    await user.click(await screen.findByRole('button', { name: /more actions/i }));
    await user.click(await screen.findByRole('menuitem', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog', { name: 'Action' });
    expect(dialog).toHaveTextContent(id(1));
    await user.click(within(dialog).getByRole('button', { name: 'Done' }));
    expect(screen.queryByRole('dialog', { name: 'Action' })).not.toBeInTheDocument();
  });

  it('hides an action whose visible() says no', async () => {
    const user = userEvent.setup();
    const action: RecordAction = {
      key: 'demo.greet',
      labelKey: 'blocks.detail.edit',
      visible: () => false,
      Dialog: ActionDialog,
    };
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} actions={['demo.greet']} />, {
      recordActions: { 'demo.greet': action },
    });
    await user.click(await screen.findByRole('button', { name: /more actions/i }));
    expect(await screen.findAllByRole('menuitem')).toHaveLength(1);
  });

  it('has no edit, inline edit or delete when the caller may not', async () => {
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, {
      permissions: {
        systemPermissions: {},
        objectPermissions: { tasks: { canCreate: false, canRead: true, canEdit: false, canDelete: false } },
        fieldPermissions: {},
      },
    });
    await screen.findByTestId('field-values');
    expect(screen.queryByTestId('edit-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-title')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more actions/i })).not.toBeInTheDocument();
  });

  it('shows the not-found page in place for a missing record', async () => {
    renderBlock(<RecordDetail collection="tasks" id={id(404)} routes={ROUTES} />);
    expect(await screen.findByTestId('fallback-not-found-record')).toBeInTheDocument();
  });

  it('shows a reference by its display value, linked when the shell gives record routes', async () => {
    const first = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, {
      recordRoute: (collection, recordId) => ({ route: 'app.record', params: { collection, id: recordId } }),
    });
    // An inline-editable field shows its value in a button: the reference is plain text there.
    expect(await within(await screen.findByTestId('inline-field-owner')).findByText('Sam Rivera')).toBeInTheDocument();
    first.unmount();

    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, {
      permissions: {
        systemPermissions: {},
        objectPermissions: { tasks: { canCreate: true, canRead: true, canEdit: false, canDelete: true } },
        fieldPermissions: {},
      },
      recordRoute: (collection, recordId) => ({ route: 'app.record', params: { collection, id: recordId } }),
    });
    expect(await screen.findByRole('link', { name: 'Sam Rivera' })).toHaveAttribute(
      'href',
      `/app.record/people/${id(101)}`,
    );
  });

  it('edits a currency inline as one control and shows the map from the settings (spec p2/05)', async () => {
    const user = userEvent.setup();
    const { server } = renderBlock(<RecordDetail collection="venues" id={id(201)} routes={ROUTES} />, {
      settings: { 'ui.map.image-url': 'https://maps.example.test/{lat},{lng},{zoom}/{width}x{height}' },
    });
    await screen.findByRole('button', { name: /edit location/i });
    const map = within(screen.getByTestId('inline-field-location')).getByRole('presentation');
    expect(map).toHaveAttribute('src', 'https://maps.example.test/52.37,4.89,14/600x300');
    await user.click(screen.getByRole('button', { name: /edit fee/i }));
    expect(screen.getByTestId('field-fee')).toHaveFocus();
    // Moving to the code input stays in the control: no save yet.
    await user.tab();
    expect(screen.getByTestId('field-fee-currency_code')).toHaveFocus();
    expect(requests(server, 'PATCH')).toHaveLength(0);
    await user.clear(screen.getByTestId('field-fee-currency_code'));
    await user.type(screen.getByTestId('field-fee-currency_code'), 'GBP{Enter}');
    await waitFor(() => expect(requests(server, 'PATCH')).toHaveLength(1));
    expect(requests(server, 'PATCH')[0]?.body).toEqual({
      data: { type: 'venues', id: id(201), attributes: { fee: 1234.5, fee_currency_code: 'GBP' } },
    });
  });
  it('shows the approval badge and hides edit and delete when locked', async () => {
    const user = userEvent.setup();
    const served = (pending: unknown) =>
      sampleServer({
        collections: [
          {
            schema: TASKS,
            records: TASK_RECORDS.map((task) =>
              task.id === id(1) ? { ...task, meta: { approval: { submittable: false, pending } } } : task,
            ),
          },
        ],
      });
    const pending = {
      request: 'req-1',
      submittedBy: 'user-1',
      currentStep: 'Review',
      recallable: true,
      cancellable: false,
      locked: { update: true, delete: true },
    };

    // Locked on both: the badge with its lock, no Edit, no inline edit, no Delete.
    const locked = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, {
      server: served(pending),
    });
    const badge = await screen.findByTestId('record-approval-badge');
    expect(badge).toHaveTextContent('Pending approval');
    expect(badge).toHaveTextContent('(locked while pending)');
    expect(badge.querySelector('svg')).not.toBeNull();
    expect(screen.queryByTestId('edit-button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-title')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /more actions/i })).not.toBeInTheDocument();
    locked.unmount();

    // Locked on update only: Delete stays in the menu.
    const updateOnly = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, {
      server: served({ ...pending, locked: { update: true, delete: false } }),
    });
    await screen.findByTestId('record-approval-badge');
    expect(screen.queryByTestId('edit-button')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /more actions/i }));
    expect(await screen.findByTestId('delete-button')).toBeInTheDocument();
    updateOnly.unmount();

    // Pending but not locked (an owner-exempt editor): the badge without a lock, and Edit.
    const open = renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, {
      server: served({ ...pending, locked: { update: false, delete: false } }),
    });
    const plain = await screen.findByTestId('record-approval-badge');
    expect(plain).toHaveTextContent('Pending approval');
    expect(plain).not.toHaveTextContent('locked');
    expect(plain.querySelector('svg')).toBeNull();
    expect(screen.getByTestId('edit-button')).toBeInTheDocument();
    expect(screen.getByTestId('inline-field-title')).toBeInTheDocument();
    open.unmount();

    // Nothing pending: no badge.
    renderBlock(<RecordDetail collection="tasks" id={id(1)} routes={ROUTES} />, { server: served(null) });
    await screen.findByTestId('edit-button');
    expect(screen.queryByTestId('record-approval-badge')).not.toBeInTheDocument();
  });
});
