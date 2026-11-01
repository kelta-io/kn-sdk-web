import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { AlertDialog, Dialog } from './Dialog.tsx';

describe('Dialog', () => {
  it('is a labelled, described modal dialog that closes on Escape and with Close', async () => {
    const user = userEvent.setup();
    const onOpenChange = vi.fn();
    render(
      <Dialog open onOpenChange={onOpenChange} title="Add field" description="One value per record" testId="d">
        body
      </Dialog>,
    );
    const dialog = screen.getByRole('dialog', { name: 'Add field' });
    expect(dialog).toHaveAccessibleDescription('One value per record');
    expect(dialog).toHaveAttribute('data-testid', 'd');
    await user.keyboard('{Escape}');
    expect(onOpenChange).toHaveBeenCalledWith(false);
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(onOpenChange).toHaveBeenCalledTimes(2);
  });

  it('renders nothing when closed', () => {
    render(<Dialog open={false} onOpenChange={() => {}} title="Hidden" />);
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });
});

describe('AlertDialog', () => {
  it('starts on Cancel and confirms with its button', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    render(
      <AlertDialog
        open
        onOpenChange={() => {}}
        title="Delete?"
        description="This cannot be undone."
        confirmLabel="Delete"
        confirmTestId="confirm"
        onConfirm={onConfirm}
      />,
    );
    expect(screen.getByRole('alertdialog', { name: 'Delete?' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toHaveFocus();
    await user.click(screen.getByTestId('confirm'));
    expect(onConfirm).toHaveBeenCalledOnce();
  });

  it('disables the confirm button while busy', () => {
    render(
      <AlertDialog
        open
        onOpenChange={() => {}}
        title="T"
        description="D"
        confirmLabel="Go"
        busy
        onConfirm={() => {}}
      />,
    );
    expect(screen.getByRole('button', { name: 'Go' })).toBeDisabled();
  });
});
