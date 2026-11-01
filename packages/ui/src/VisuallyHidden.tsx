import type { ComponentPropsWithoutRef, ReactNode } from 'react';

export interface VisuallyHiddenProps extends ComponentPropsWithoutRef<'span'> {
  readonly testId?: string | undefined;
}

/**
 * Text for assistive technology only (spec p1/11 → Accessibility). Keyboard: not focusable.
 * ARIA: none; the text is read in place.
 */
export function VisuallyHidden({ testId, children, ...rest }: VisuallyHiddenProps): ReactNode {
  return (
    <span data-testid={testId} className="sr-only" {...rest}>
      {children}
    </span>
  );
}
