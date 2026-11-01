import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VisuallyHidden } from './VisuallyHidden.tsx';

describe('VisuallyHidden', () => {
  it('keeps the text in the accessibility tree and hides it visually', () => {
    render(<VisuallyHidden testId="hidden">Only for screen readers</VisuallyHidden>);
    const element = screen.getByTestId('hidden');
    expect(element).toHaveTextContent('Only for screen readers');
    expect(element).toHaveClass('sr-only');
  });
});
