import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ErrorMessage } from './ErrorMessage.tsx';

describe('ErrorMessage', () => {
  it('is an alert with the detail and a Retry', async () => {
    const onRetry = vi.fn();
    render(<ErrorMessage detail="Could not load" onRetry={onRetry} />);
    const alert = screen.getByTestId('error-message');
    expect(alert).toHaveAttribute('role', 'alert');
    expect(alert).toHaveTextContent('Something went wrong');
    expect(alert).toHaveTextContent('Could not load');
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }));
    expect(onRetry).toHaveBeenCalledOnce();
  });

  it('shows the request id and copies it', async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, 'writeText').mockResolvedValue();
    render(<ErrorMessage requestId="req-42" />);
    expect(screen.getByText('Request id: req-42')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Copy request id' }));
    expect(writeText).toHaveBeenCalledWith('req-42');
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeInTheDocument());
  });

  it('has no Retry without onRetry', () => {
    render(<ErrorMessage title="The service is busy. Try again." />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
