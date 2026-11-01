import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Select } from './Select.tsx';

const OPTIONS = [
  { value: 'light', label: 'Light' },
  { value: 'dark', label: 'Dark' },
];

describe('Select', () => {
  it('shows the placeholder, opens and selects an option', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Select aria-label="Theme" options={OPTIONS} onValueChange={onChange} testId="theme" />);
    const trigger = screen.getByRole('combobox', { name: 'Theme' });
    expect(trigger).toHaveTextContent('Select…');
    await user.click(trigger);
    await user.click(await screen.findByRole('option', { name: 'Dark' }));
    expect(onChange).toHaveBeenCalledWith('dark');
  });

  it('shows the chosen value and can be disabled', () => {
    render(<Select aria-label="Theme" options={OPTIONS} defaultValue="light" disabled />);
    const trigger = screen.getByRole('combobox', { name: 'Theme' });
    expect(trigger).toHaveTextContent('Light');
    expect(trigger).toBeDisabled();
  });
});
