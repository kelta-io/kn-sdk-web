import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';
import { useT } from './i18n.tsx';

export interface PageProps extends ComponentPropsWithRef<'div'> {
  readonly testId?: string | undefined;
}

/** A page's content column. The shell's `main` landmark holds it. */
export function Page({ className, testId, ...rest }: PageProps): ReactNode {
  return (
    <div
      data-testid={testId}
      className={cn('flex min-w-0 w-full flex-col gap-4 p-3 sm:p-4 lg:p-5', className)}
      {...rest}
    />
  );
}

export interface PageHeaderProps {
  /** The page's one `h1`. The shell moves focus to it on navigation. */
  readonly title: string;
  readonly description?: ReactNode;
  readonly actions?: ReactNode;
  readonly titleTestId?: string;
  readonly testId?: string | undefined;
}

export function PageHeader({ title, description, actions, titleTestId, testId }: PageHeaderProps): ReactNode {
  return (
    <header
      data-testid={testId}
      className="flex flex-wrap items-center justify-between gap-3 border-border border-b pb-3"
    >
      <div className="flex min-w-0 flex-col gap-1">
        <h1
          data-testid={titleTestId}
          tabIndex={-1}
          className="font-semibold text-xl text-fg tracking-tight outline-none"
        >
          {title}
        </h1>
        {description === undefined ? null : <div className="text-muted-fg text-sm">{description}</div>}
      </div>
      {actions === undefined ? null : <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </header>
  );
}

export interface SectionProps {
  readonly title?: string;
  readonly children: ReactNode;
  readonly actions?: ReactNode;
  readonly testId?: string | undefined;
  readonly className?: string;
}

/** A titled part of a page (`h2`). ARIA: a `section` labelled by its title. */
export function Section({ title, children, actions, testId, className }: SectionProps): ReactNode {
  return (
    <section data-testid={testId} aria-label={title} className={cn('flex flex-col gap-2', className)}>
      {title === undefined && actions === undefined ? null : (
        <div className="flex items-center justify-between gap-2">
          {title === undefined ? <span /> : <h2 className="font-semibold text-fg text-base tracking-tight">{title}</h2>}
          {actions}
        </div>
      )}
      {children}
    </section>
  );
}

export interface StackProps extends ComponentPropsWithRef<'div'> {
  readonly direction?: 'row' | 'column';
  readonly gap?: 1 | 2 | 3 | 4 | 6;
  readonly testId?: string | undefined;
}

const gaps = { 1: 'gap-1', 2: 'gap-2', 3: 'gap-3', 4: 'gap-4', 6: 'gap-6' } as const;

export function Stack({ direction = 'column', gap = 3, className, testId, ...rest }: StackProps): ReactNode {
  return (
    <div
      data-testid={testId}
      className={cn('flex', direction === 'row' ? 'flex-row flex-wrap items-center' : 'flex-col', gaps[gap], className)}
      {...rest}
    />
  );
}

export interface GridProps extends ComponentPropsWithRef<'div'> {
  readonly testId?: string | undefined;
}

/** Responsive cards: one column on a phone, up to four on a wide screen. */
export function Grid({ className, testId, ...rest }: GridProps): ReactNode {
  return (
    <div
      data-testid={testId}
      className={cn('grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4', className)}
      {...rest}
    />
  );
}

export interface ToolbarProps extends ComponentPropsWithRef<'div'> {
  readonly label: string;
  readonly testId?: string | undefined;
}

/**
 * Controls above a list (search, filters). ARIA: a labelled group (`role="group"`), not a
 * `toolbar`, since its controls are form fields that keep their own Tab stops.
 */
export function Toolbar({ label, className, testId, ...rest }: ToolbarProps): ReactNode {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a fieldset would add a border and a legend; this is a labelled group of filters
    <div
      data-testid={testId}
      role="group"
      aria-label={label}
      className={cn('flex flex-wrap items-end gap-2 rounded-md border border-border bg-surface p-2.5', className)}
      {...rest}
    />
  );
}

export interface StepperStep {
  readonly label: string;
}

export interface StepperProps {
  readonly steps: readonly StepperStep[];
  /** 1-based. */
  readonly current: number;
  readonly testId?: string | undefined;
  /** The test id of step `n`'s circle is `${circleTestIdPrefix}${n}`. */
  readonly circleTestIdPrefix?: string;
}

/**
 * Where a multi-step flow is. ARIA: an ordered list labelled "Progress"; the current step's
 * circle has `aria-current="step"`; each step's text says its number and state.
 */
export function Stepper({ steps, current, testId, circleTestIdPrefix }: StepperProps): ReactNode {
  const t = useT();
  return (
    <nav aria-label={t('ui.stepper.label')} data-testid={testId}>
      <ol className="flex flex-wrap items-center gap-4">
        {steps.map((step, index) => {
          const number = index + 1;
          const state = number < current ? 'done' : number === current ? 'current' : 'todo';
          return (
            <li key={step.label} className="flex items-center gap-2">
              <span
                data-testid={circleTestIdPrefix === undefined ? undefined : `${circleTestIdPrefix}${number}`}
                {...(state === 'current' ? { 'aria-current': 'step' as const } : {})}
                className={cn(
                  'inline-flex size-7 items-center justify-center rounded-full border font-medium text-sm',
                  state === 'current' ? 'border-primary bg-primary text-primary-fg' : null,
                  state === 'done' ? 'border-primary text-primary' : null,
                  state === 'todo' ? 'border-border text-muted-fg' : null,
                )}
              >
                {state === 'done' ? <Icon name="check" label={t('ui.stepper.done')} /> : number}
              </span>
              <span className={cn('text-sm', state === 'current' ? 'font-medium text-fg' : 'text-muted-fg')}>
                <span className="sr-only">{t('ui.stepper.step', { number, total: steps.length })}</span>
                {step.label}
              </span>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

export interface BreadcrumbItem {
  readonly label: string;
  /** Absent on the current page. */
  readonly href?: string;
  readonly onNavigate?: () => void;
}

export interface BreadcrumbProps {
  readonly items: readonly BreadcrumbItem[];
  readonly testId?: string | undefined;
}

/**
 * Where a page sits (spec p1/11 → Setup chrome). ARIA: `nav` labelled "Breadcrumb", an ordered
 * list, `aria-current="page"` on the last item.
 */
export function Breadcrumb({ items, testId }: BreadcrumbProps): ReactNode {
  const t = useT();
  return (
    <nav aria-label={t('ui.breadcrumb.label')} data-testid={testId}>
      <ol className="flex flex-wrap items-center gap-1 text-muted-fg text-sm">
        {items.map((item, index) => {
          const last = index === items.length - 1;
          return (
            <li key={item.href ?? `current:${item.label}`} className="flex items-center gap-1">
              {last || item.href === undefined ? (
                <span {...(last ? { 'aria-current': 'page' as const } : {})} className={last ? 'text-fg' : undefined}>
                  {item.label}
                </span>
              ) : (
                <a
                  href={item.href}
                  className="hover:text-fg hover:underline"
                  onClick={(event) => {
                    if (item.onNavigate !== undefined) {
                      event.preventDefault();
                      item.onNavigate();
                    }
                  }}
                >
                  {item.label}
                </a>
              )}
              {last ? null : <Icon name="chevron-right" className="size-3" />}
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
