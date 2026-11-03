import type { CollectionSchemaField, FormulaDiagnostic } from '@kn/sdk';
import { cn, Icon, Skeleton, useT } from '@kn/ui';
import { type ReactNode, useState } from 'react';
import { RouteLink, useBlocks } from './context.tsx';
import { formatDecimal } from './decimal.ts';
import { companionAttribute, geoPoint, type Renderer } from './fields.ts';
import { type ReferenceTarget, useRenderers } from './hooks.ts';
import { htmlText } from './html.ts';
import { MAP_SIZE, mapImageUrl } from './map.ts';

export interface FieldValueProps {
  readonly field: CollectionSchemaField;
  /** The attribute as the record API serves it. */
  readonly value: unknown;
  /** Resource-level formulaErrors entry for this field; never inferred from the value. */
  readonly diagnostic?: FormulaDiagnostic | undefined;
  /** A reference's target, with its display value; without it a reference shows its id. */
  readonly reference?: ReferenceTarget | undefined;
  /** False inside another control (a button): the reference is not a link. */
  readonly linkReference?: boolean;
  readonly testId?: string | undefined;
  readonly className?: string;
  /** The record's attributes: a value's companions (`<field>_<suffix>`, a currency's code) come from them. */
  readonly attributes?: Readonly<Record<string, unknown>> | undefined;
  /** A record's detail: a geolocation shows the static map when the map settings allow (spec p2/05 D11). */
  readonly map?: boolean;
}

function isEmpty(value: unknown): boolean {
  return value === null || value === undefined || value === '';
}

function formatNumber(value: unknown): string {
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? new Intl.NumberFormat().format(number) : String(value);
}

function numberOf(value: unknown): number {
  return typeof value === 'number' ? value : Number(value);
}

const TWO_DECIMALS = { minimumFractionDigits: 2, maximumFractionDigits: 2 } as const;

/** An amount with 2 decimals; with a code, the locale's currency format for it (spec p2/05 C15). */
export function formatCurrency(value: unknown, code: unknown, locale?: string): string {
  const number =
    typeof value === 'string' && /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(value)
      ? value
      : numberOf(value);
  if (typeof number === 'number' && !Number.isFinite(number)) {
    return String(value);
  }
  if (typeof code === 'string' && code !== '') {
    try {
      return formatDecimal(
        new Intl.NumberFormat(locale, { style: 'currency', currency: code, ...TWO_DECIMALS }),
        number,
      );
    } catch {
      // An unknown code: the amount and the code as written.
      return `${formatDecimal(new Intl.NumberFormat(locale, TWO_DECIMALS), number)} ${code}`;
    }
  }
  return formatDecimal(new Intl.NumberFormat(locale, TWO_DECIMALS), number);
}

/** The value with 2 decimals and `%` (spec p2/05 R17). */
export function formatPercent(value: unknown, locale?: string): string {
  const number = numberOf(value);
  return Number.isFinite(number)
    ? `${formatDecimal(new Intl.NumberFormat(locale, TWO_DECIMALS), number)}%`
    : String(value);
}

/** A link target for a `url` value: only `http(s)` and `ftp` (the `URL` type's schemes); else none. */
function linkTarget(value: string): string | null {
  try {
    const url = new URL(value);
    return ['http:', 'https:', 'ftp:'].includes(url.protocol) ? url.href : null;
  } catch {
    return null;
  }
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
 * A field's value, by its type's `formatter ?? renderer` key (spec p1/11 → Field controls and
 * values; spec p2/05 D12): an em dash when empty, Yes/No, numbers and dates in the browser's
 * locale, JSON formatted, a reference as its target's display value (linked when the shell gives
 * record routes), currency and percent with 2 decimals, phone, email and URL as links, rich text
 * as its text (never as HTML), a geolocation as `lat, lng` with a pin, and on a record's detail a
 * static map. ARIA: plain text and links; the map is decorative (the coordinates are its text).
 */
export function FieldValue({
  field,
  value,
  diagnostic,
  reference,
  linkReference = true,
  testId,
  className,
  attributes,
  map = false,
}: FieldValueProps): ReactNode {
  const t = useT();
  const { ready, formatterOf, companionsOf } = useRenderers();
  const { navigation } = useBlocks();
  const renderer: Renderer = formatterOf(field);
  if (field.computed) {
    // Sparse/denied-source suppression removes the attribute AND its diagnostic. Never show
    // an orphan diagnostic supplied separately from an absent attribute.
    if (value === null && diagnostic) {
      return (
        <span data-testid={testId} className={cn('inline-flex flex-col', className)}>
          <span>{t('blocks.formula.null')}</span>
          <span role="status" className="block whitespace-normal text-danger">
            {t('blocks.value.computedError', {
              field: field.displayName ?? field.name,
              code: diagnostic.code,
              message: diagnostic.message,
            })}
          </span>
        </span>
      );
    }
    return (
      <span data-testid={testId} className={cn(field.returnType === 'NUMBER' && 'tabular-nums', className)}>
        {value === null || value === undefined
          ? t('blocks.value.empty')
          : field.returnType === 'BOOLEAN'
            ? value === true
              ? t('blocks.value.yes')
              : t('blocks.value.no')
            : String(value)}
      </span>
    );
  }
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
    case 'picklist':
    case 'multi_picklist': {
      const values = Array.isArray(value) ? value : [value];
      return (
        <span data-testid={testId} className={className}>
          {values
            .map((value) => field.picklist?.values?.find((option) => option.value === value)?.label ?? String(value))
            .join(', ')}
        </span>
      );
    }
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
    case 'currency': {
      const suffix = companionsOf(field)[0];
      const code = suffix === undefined ? null : attributes?.[companionAttribute(field, suffix)];
      return (
        <span data-testid={testId} className={cn('tabular-nums', className)}>
          {formatCurrency(value, code)}
        </span>
      );
    }
    case 'percent':
      return (
        <span data-testid={testId} className={cn('tabular-nums', className)}>
          {formatPercent(value)}
        </span>
      );
    case 'phone':
    case 'email':
    case 'url': {
      const text = String(value);
      const href = renderer === 'phone' ? `tel:${text}` : renderer === 'email' ? `mailto:${text}` : linkTarget(text);
      if (href === null || !linkReference) {
        return (
          <span data-testid={testId} className={cn('break-all', className)}>
            {text}
          </span>
        );
      }
      return (
        <a
          data-testid={testId}
          href={href}
          {...(renderer === 'url' ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
          className={cn('break-all text-primary underline-offset-4 hover:underline', className)}
        >
          {text}
        </a>
      );
    }
    case 'rich_text':
      return (
        <span data-testid={testId} className={cn('whitespace-pre-line', className)}>
          {htmlText(String(value))}
        </span>
      );
    case 'geolocation': {
      const point = geoPoint(value);
      if (point === null) {
        return (
          <span data-testid={testId} className={className}>
            {JSON.stringify(value)}
          </span>
        );
      }
      return <GeoValue point={point} map={map} testId={testId} className={className} />;
    }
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

interface GeoValueProps {
  readonly point: { readonly latitude: number; readonly longitude: number };
  readonly map: boolean;
  readonly testId: string | undefined;
  readonly className: string | undefined;
}

/** `lat, lng` with a pin; on a record's detail, the static map until it fails to load. */
function GeoValue({ point, map, testId, className }: GeoValueProps): ReactNode {
  const t = useT();
  const { settings } = useBlocks();
  const [failed, setFailed] = useState<string | null>(null);
  const source = map ? mapImageUrl(settings, point) : null;
  const coordinates = (
    <span className="inline-flex items-center gap-1 tabular-nums">
      <Icon name="map-pin" className="size-4 shrink-0 text-muted-fg" />
      {t('blocks.value.geolocation', { lat: String(point.latitude), lng: String(point.longitude) })}
    </span>
  );
  if (source === null || failed === source) {
    return (
      <span data-testid={testId} className={className}>
        {coordinates}
      </span>
    );
  }
  return (
    <span data-testid={testId} className={cn('inline-flex flex-col gap-2', className)}>
      {coordinates}
      <img
        data-testid={testId === undefined ? undefined : `${testId}-map`}
        src={source}
        alt=""
        width={MAP_SIZE.width}
        height={MAP_SIZE.height}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={() => setFailed(source)}
        className="h-auto max-w-full rounded-md border border-border"
      />
    </span>
  );
}
