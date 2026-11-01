import { ApiError } from '@kn/sdk';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDialog } from './ConfirmDialog.tsx';
import { renderBlock } from './testing/render.tsx';

function Harness({ onConfirm, onDone }: { onConfirm: (force: boolean) => Promise<void>; onDone?: () => void }) {
  const [open, setOpen] = useState(true);
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={setOpen}
      title="Delete this record?"
      description="This cannot be undone."
      onConfirm={onConfirm}
      onDone={onDone}
    />
  );
}

function apiError(status: number, code: string, meta: Record<string, unknown> = {}) {
  return new ApiError({
    kind: 'http',
    status,
    requestId: 'req-1',
    errors: [{ status: String(status), code, detail: `${code} detail`, meta }],
  });
}

describe('ConfirmDialog', () => {
  it('runs the action once confirmed, closes and reports done', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(async () => {});
    const onDone = vi.fn();
    renderBlock(<Harness onConfirm={onConfirm} onDone={onDone} />);
    const dialog = screen.getByRole('alertdialog', { name: 'Delete this record?' });
    expect(within(dialog).getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(onConfirm).toHaveBeenCalledWith(false);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
    expect(onDone).toHaveBeenCalledOnce();
  });

  it('cancels without running the action', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(async () => {});
    renderBlock(<Harness onConfirm={onConfirm} />);
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it('asks a second time with the count after CONFIRMATION_REQUIRED, then forces', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn(async (force: boolean) => {
      if (!force) {
        throw apiError(409, 'CONFIRMATION_REQUIRED', { records: 1 });
      }
    });
    renderBlock(<Harness onConfirm={onConfirm} />);
    await user.click(screen.getByTestId('confirm-dialog-confirm'));
    const second = await screen.findByRole('alertdialog', { name: 'Delete the related records too?' });
    expect(second).toHaveTextContent('This will permanently delete 1 record.');
    await user.click(within(second).getByRole('button', { name: 'Delete' }));
    expect(onConfirm).toHaveBeenLastCalledWith(true);
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument());
  });

  it('shows error-message with the detail and request id in the dialog', async () => {
    const user = userEvent.setup();
    renderBlock(
      <Harness
        onConfirm={async () => {
          throw apiError(409, 'REFERENCED_RECORD');
        }}
      />,
    );
    await user.click(screen.getByTestId('confirm-dialog-confirm'));
    const error = await screen.findByTestId('error-message');
    expect(error).toHaveTextContent('REFERENCED_RECORD detail');
    expect(error).toHaveTextContent('req-1');
    expect(screen.getByRole('alertdialog')).toBeInTheDocument();
  });

  it('closes with a toast on READ_ONLY_COLLECTION', async () => {
    const user = userEvent.setup();
    renderBlock(
      <Harness
        onConfirm={async () => {
          throw apiError(403, 'READ_ONLY_COLLECTION');
        }}
      />,
    );
    await user.click(screen.getByTestId('confirm-dialog-confirm'));
    expect(await screen.findByText('READ_ONLY_COLLECTION detail')).toBeInTheDocument();
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument();
  });
});
