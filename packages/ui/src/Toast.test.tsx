import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Toaster, toast } from './Toast.tsx';

describe('toast', () => {
  it('shows a role=status toast inside the labelled region', async () => {
    render(<Toaster />);
    act(() => toast('Record deleted', 'success'));
    const message = await screen.findByText('Record deleted');
    expect(message).toHaveAttribute('role', 'status');
    expect(message.className).toContain('border-success');
    expect(screen.getByRole('region', { name: /Notifications/ })).toContainElement(message);
  });
});
