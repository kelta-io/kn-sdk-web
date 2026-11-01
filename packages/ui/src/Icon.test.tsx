import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DEFAULT_ICON, hasIcon, ICON_NAMES, Icon } from './Icon.tsx';

describe('Icon', () => {
  it('is decorative without a label and an image with one', () => {
    render(
      <>
        <Icon name="lock" testId="decorative" />
        <Icon name="lock" label="Locked" />
      </>,
    );
    expect(screen.getByTestId('decorative')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByRole('img', { name: 'Locked' })).toBeInTheDocument();
  });

  it('renders the default icon for an unknown name', () => {
    render(
      <>
        <Icon name="not-a-name" testId="unknown" />
        <Icon name={DEFAULT_ICON} testId="default" />
      </>,
    );
    expect(screen.getByTestId('unknown').outerHTML.replace('unknown', 'x')).toBe(
      screen.getByTestId('default').outerHTML.replace('default', 'x'),
    );
  });

  it('lists its names', () => {
    expect(ICON_NAMES).toContain(DEFAULT_ICON);
    expect(hasIcon('trash')).toBe(true);
    expect(hasIcon('toString')).toBe(false);
  });
});
