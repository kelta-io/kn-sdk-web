import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { RecordConflictDialog } from './RecordConflictDialog.tsx';
import { renderBlock } from './testing/render.tsx';

describe('RecordConflictDialog', () => {
  it('offers Reload latest and Keep editing', async () => {
    const user = userEvent.setup();
    const onReload = vi.fn();
    const onKeepEditing = vi.fn();
    renderBlock(<RecordConflictDialog open onReload={onReload} onKeepEditing={onKeepEditing} />);
    const dialog = screen.getByTestId('record-conflict-dialog');
    expect(dialog).toHaveRole('dialog');
    expect(dialog).toHaveAccessibleName('This record changed');
    await user.click(screen.getByRole('button', { name: 'Reload latest' }));
    expect(onReload).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Keep editing' }));
    expect(onKeepEditing).toHaveBeenCalledOnce();
  });

  it('keeps editing on Escape', async () => {
    const user = userEvent.setup();
    const onKeepEditing = vi.fn();
    renderBlock(<RecordConflictDialog open onReload={() => {}} onKeepEditing={onKeepEditing} />);
    await user.keyboard('{Escape}');
    expect(onKeepEditing).toHaveBeenCalledOnce();
  });

  it('disables Reload latest while it reloads', () => {
    renderBlock(<RecordConflictDialog open busy onReload={() => {}} onKeepEditing={() => {}} />);
    expect(screen.getByRole('button', { name: 'Reload latest' })).toBeDisabled();
  });
});
