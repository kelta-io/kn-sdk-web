import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SearchBox } from './SearchBox.tsx';

describe('SearchBox', () => {
  it('reports the trimmed text once typing pauses', async () => {
    const user = userEvent.setup();
    const onSearch = vi.fn();
    render(<SearchBox label="Search tasks" onSearch={onSearch} debounceMs={50} />);
    const input = screen.getByRole('searchbox', { name: 'Search tasks' });
    expect(input).toHaveAttribute('data-testid', 'search-input');
    await user.type(input, '  abc ');
    await waitFor(() => expect(onSearch).toHaveBeenCalledWith('abc'));
    expect(onSearch).toHaveBeenCalledOnce();
  });

  it('does not report the initial value', async () => {
    const onSearch = vi.fn();
    render(<SearchBox label="Search" initialValue="x" onSearch={onSearch} debounceMs={10} />);
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByRole('searchbox')).toHaveValue('x');
  });
});
