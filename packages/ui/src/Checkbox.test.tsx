import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Checkbox, Switch } from './Checkbox.tsx';

describe('Checkbox and Switch', () => {
  it('toggles a checkbox with Space and reports it', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Checkbox aria-label="Active" testId="active" onCheckedChange={onChange} />);
    const box = screen.getByRole('checkbox', { name: 'Active' });
    box.focus();
    await user.keyboard(' ');
    expect(onChange).toHaveBeenCalledWith(true);
    expect(box).toHaveAttribute('data-testid', 'active');
  });

  it('toggles a switch on click', async () => {
    const onChange = vi.fn();
    render(<Switch aria-label="System" onCheckedChange={onChange} />);
    await userEvent.click(screen.getByRole('switch', { name: 'System' }));
    expect(onChange).toHaveBeenCalledWith(true);
  });

  it('does not toggle when disabled', async () => {
    const onChange = vi.fn();
    render(<Checkbox aria-label="Locked" disabled onCheckedChange={onChange} />);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Locked' }));
    expect(onChange).not.toHaveBeenCalled();
  });
});
