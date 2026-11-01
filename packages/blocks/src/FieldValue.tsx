import type { CollectionSchemaField } from '@kn/sdk';
import { cn, Skeleton, useT } from '@kn/ui';
import type { ReactNode } from 'react';
import { RouteLink, useBlocks } from './context.tsx';
import type { Renderer } from './fields.ts';
import { type ReferenceTarget, useRenderers } from './hooks.ts';

export interface FieldValueProps {
  readonly field: CollectionSchemaField;
  /** The attribute as the record API serves it. */
  readonly value: unknown;
  /** A reference's target, with its display value; without it a reference shows its id. */
  readonly reference?: ReferenceTarget | undefined;
  /** False inside another control (a button): the reference is not a link. */
  readonly linkReference?: boolean;
  readonly testId?: string | undefined;
  readonly className?: string;
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

function formatNumber(value: unknown): string {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? new Intl.NumberFormat().format(number) : String(value);
}

function formatDate(value: unknown): string {
  // A DATE is a calendar day: format it in UTC so no time zone moves it.
  const date = new Date(`${String(value)}T00:00:00Z`);
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(date);
}

function formatDateTime(value: unknown): string {
  const date = new Date(String(value));
  return Number.isNaN(date.getTime())
    ? String(value)
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

/**
 * A field's value, by its type's renderer key (spec p1/11 → Field controls and values): an em
 * dash when empty, Yes/No, numbers and dates in the browser's locale, JSON formatted, a reference
 * as its target's display value (linked when the shell gives record routes). ARIA: plain text.
 */
export function FieldValue({
  field,
  value,
  reference,
  linkReference = true,
  testId,
  className,
}: FieldValueProps): ReactNode {
  const t = useT();
  const { ready, rendererOf } = useRenderers();
  const { navigation } = useBlocks();
  const renderer: Renderer = rendererOf(field);
  if (!ready) {
    return <Skeleton className="inline-block h-4 w-24 align-middle" />;
  }
  if (isEmpty(value)) {
    return (
      <span data-testid={testId} className={cn('text-muted-fg', className)}>
        {t('blocks.value.empty')}
      </span>
    );
  }
  switch (renderer) {
    case 'checkbox':
      return (
        <span data-testid={testId} className={className}>
          {value === true ? t('blocks.value.yes') : t('blocks.value.no')}
        </span>
      );
    case 'integer':
    case 'number':
      return (
        <span data-testid={testId} className={cn('tabular-nums', className)}>
          {formatNumber(value)}
        </span>
      );
    case 'date':
      return (
        <span data-testid={testId} className={className}>
          {formatDate(value)}
        </span>
      );
    case 'datetime':
      return (
        <span data-testid={testId} className={className}>
          {formatDateTime(value)}
        </span>
      );
    case 'json':
      return (
        <pre data-testid={testId} className={cn('m-0 whitespace-pre-wrap font-mono text-xs', className)}>
          {JSON.stringify(value, null, 2)}
        </pre>
      );
    case 'textarea':
      return (
        <span data-testid={testId} className={cn('whitespace-pre-line', className)}>
          {String(value)}
        </span>
      );
    case 'reference': {
      const label = reference?.label ?? String(value);
      const route =
        linkReference && reference !== undefined ? navigation.recordRoute?.(reference.collection, reference.id) : null;
      if (route === null || route === undefined) {
        return (
          <span data-testid={testId} className={className}>
            {label}
          </span>
        );
      }
      return (
        <RouteLink
          route={route.route}
          params={route.params}
          testId={testId}
          className={cn('text-primary underline-offset-4 hover:underline', className)}
        >
          {label}
        </RouteLink>
      );
    }
    default:
      return (
        <span data-testid={testId} className={className}>
          {typeof value === 'object' ? JSON.stringify(value) : String(value)}
        </span>
      );
  }
}
