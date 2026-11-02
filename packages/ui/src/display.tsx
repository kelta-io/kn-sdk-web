import { Avatar as RadixAvatar } from 'radix-ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';
import { useT } from './i18n.tsx';

export interface CardProps extends ComponentPropsWithRef<'div'> {
  readonly testId?: string | undefined;
}

/** A bordered surface. ARIA: none; give it a heading inside when it stands for a section. */
export function Card({ className, testId, ...rest }: CardProps): ReactNode {
  return (
    <div
      data-testid={testId}
      className={cn('rounded-md border border-border bg-surface p-3 text-fg', className)}
      {...rest}
    />
  );
}

export interface BadgeProps {
  readonly children: ReactNode;
  readonly tone?: 'neutral' | 'primary' | 'success' | 'warning' | 'danger';
  readonly testId?: string | undefined;
  readonly className?: string;
}

const badgeTones = {
  neutral: 'border-border bg-muted text-muted-fg',
  primary: 'border-primary/25 bg-primary/10 text-primary',
  success: 'border-success/25 bg-success/10 text-success',
  warning: 'border-warning/25 bg-warning/10 text-warning',
  danger: 'border-danger/25 bg-danger/10 text-danger',
} as const;

/** A short status label. Its text carries the meaning; the color only repeats it. */
export function Badge({ children, tone = 'neutral', testId, className }: BadgeProps): ReactNode {
  return (
    <span
      data-testid={testId}
      className={cn(
        'inline-flex items-center rounded-md border px-2 py-0.5 font-medium text-xs',
        badgeTones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

export interface AvatarProps {
  /** The person's name: the accessible name and the initials. */
  readonly name: string;
  readonly src?: string;
  readonly testId?: string | undefined;
  readonly className?: string;
}

export function initialsOf(name: string): string {
  const words = name
    .trim()
    .split(/[\s@._-]+/)
    .filter((word) => word.length > 0);
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('');
}

/**
 * A person's picture or initials (Radix Avatar). Images load only from the app origin (CSP).
 * ARIA: `role="img"` labelled with the name.
 */
export function Avatar({ name, src, testId, className }: AvatarProps): ReactNode {
  const t = useT();
  return (
    <RadixAvatar.Root
      data-testid={testId}
      role="img"
      aria-label={name}
      className={cn(
        'inline-flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-accent',
        className,
      )}
    >
      {src === undefined ? null : <RadixAvatar.Image src={src} alt="" className="size-full object-cover" />}
      <RadixAvatar.Fallback aria-hidden className="font-medium text-fg text-xs">
        {t('ui.avatar.fallback', { initials: initialsOf(name) })}
      </RadixAvatar.Fallback>
    </RadixAvatar.Root>
  );
}

export interface SkeletonProps {
  readonly className?: string;
  readonly testId?: string | undefined;
}

/** A loading placeholder. Decorative: the busy region around it carries `aria-busy`. */
export function Skeleton({ className, testId }: SkeletonProps): ReactNode {
  return <div data-testid={testId} aria-hidden className={cn('animate-pulse rounded-md bg-muted', className)} />;
}

export interface EmptyStateProps {
  readonly title: string;
  readonly description?: string;
  readonly icon?: string;
  /** A call to action (a `Button`). */
  readonly action?: ReactNode;
  readonly testId?: string | undefined;
}

/** What a list shows with nothing in it. ARIA: plain text with a heading-free title. */
export function EmptyState({
  title,
  description,
  icon = 'folder',
  action,
  testId = 'empty-state',
}: EmptyStateProps): ReactNode {
  return (
    <div
      data-testid={testId}
      className="flex flex-col items-center gap-2 rounded-lg border border-border border-dashed p-8 text-center"
    >
      <Icon name={icon} className="size-8 text-muted-fg" />
      <p className="font-medium text-fg">{title}</p>
      {description === undefined ? null : <p className="text-muted-fg text-sm">{description}</p>}
      {action}
    </div>
  );
}

export interface LiveRegionProps {
  readonly message: string;
  readonly politeness?: 'polite' | 'assertive';
  readonly testId?: string | undefined;
}

/**
 * Announces `message` to screen readers without showing it (route titles, results counts).
 * ARIA: `role="status"` (polite) or `role="alert"` (assertive), `aria-atomic`.
 */
export function LiveRegion({ message, politeness = 'polite', testId }: LiveRegionProps): ReactNode {
  return (
    <div
      data-testid={testId}
      role={politeness === 'assertive' ? 'alert' : 'status'}
      aria-live={politeness}
      aria-atomic="true"
      className="sr-only"
    >
      {message}
    </div>
  );
}
