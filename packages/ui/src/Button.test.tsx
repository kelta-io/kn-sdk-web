import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Button } from './Button.tsx';

describe('Button', () => {
  it('is a type=button by default and takes a test id', async () => {
    const onClick = vi.fn();
    render(
      <Button testId="save" onClick={onClick}>
        Save
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Save' });
    expect(button).toHaveAttribute('type', 'button');
    expect(button).toHaveAttribute('data-testid', 'save');
    await userEvent.click(button);
    expect(onClick).toHaveBeenCalledOnce();
  });

  it('keeps an explicit type and ignores clicks when disabled', async () => {
    const onClick = vi.fn();
    render(
      <Button type="submit" disabled onClick={onClick}>
        Go
      </Button>,
    );
    const button = screen.getByRole('button', { name: 'Go' });
    expect(button).toHaveAttribute('type', 'submit');
    await userEvent.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it('renders its child with the button look (asChild)', () => {
    render(
      <Button asChild testId="new" variant="secondary">
        <a href="#new">New</a>
      </Button>,
    );
    const link = screen.getByRole('link', { name: 'New' });
    expect(link).toHaveAttribute('data-testid', 'new');
    expect(link.className).toContain('border-border');
  });
});
