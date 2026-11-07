/**
 * The gallery mode of a record list (spec p2/28 → Gallery): a card grid on the list's page. The
 * image is the image field's value only when it starts `https://` (C7); anything else, or an image
 * that fails to load (a CSP block), shows the title's initial. Loaded on first use only.
 */
import { type CollectionSchema, type CollectionSchemaField, fieldValue, type JsonApiResource } from '@kn/sdk';
import { Card, useT } from '@kn/ui';
import { type ReactNode, useState } from 'react';
import { RouteLink, type RouteParams } from '../context.tsx';
import { FieldValue } from '../FieldValue.tsx';
import { displayValue, fieldLabel } from '../fields.ts';
import type { ReferenceLabels } from '../hooks.ts';

export interface GalleryGridProps {
  readonly schema: CollectionSchema;
  readonly records: readonly JsonApiResource[];
  readonly imageField: CollectionSchemaField | undefined;
  /** Undefined: the display field. */
  readonly titleField: CollectionSchemaField | undefined;
  /** Up to 4. */
  readonly cardFields: readonly CollectionSchemaField[];
  readonly references: ReferenceLabels;
  readonly detailRoute: string;
  readonly linkParams: (record: JsonApiResource) => RouteParams;
}

export function imageUrl(value: unknown): string | null {
  return typeof value === 'string' && value.startsWith('https://') ? value : null;
}

export function GalleryGrid({
  schema,
  records,
  imageField,
  titleField,
  cardFields,
  references,
  detailRoute,
  linkParams,
}: GalleryGridProps): ReactNode {
  const t = useT();
  const [failed, setFailed] = useState<ReadonlySet<string>>(() => new Set());
  return (
    <ul
      data-testid="gallery-grid"
      aria-label={t('blocks.gallery.label')}
      className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(14rem,1fr))] gap-3 p-0"
    >
      {records.map((record) => {
        const titleValue = titleField === undefined ? undefined : fieldValue(record, titleField.name);
        const title =
          titleValue === null || titleValue === undefined || titleValue === ''
            ? displayValue(record, schema)
            : String(titleValue);
        const src = imageField === undefined ? null : imageUrl(fieldValue(record, imageField.name));
        const image = src !== null && !failed.has(record.id) ? src : null;
        return (
          <li key={record.id} data-testid={`gallery-card-${record.id}`}>
            <Card className="flex h-full flex-col overflow-hidden p-0">
              {image === null ? (
                <div
                  data-testid={`gallery-placeholder-${record.id}`}
                  aria-hidden
                  className="flex aspect-video items-center justify-center bg-muted font-semibold text-3xl text-muted-fg"
                >
                  {Array.from(title)[0]?.toUpperCase() ?? ''}
                </div>
              ) : (
                <img
                  src={image}
                  alt=""
                  loading="lazy"
                  referrerPolicy="no-referrer"
                  className="aspect-video w-full object-cover"
                  onError={() => setFailed((current) => new Set(current).add(record.id))}
                />
              )}
              <div className="flex flex-col gap-1 p-3">
                <RouteLink
                  route={detailRoute}
                  params={linkParams(record)}
                  className="font-medium text-primary underline-offset-4 hover:underline"
                >
                  {title}
                </RouteLink>
                <dl className="m-0 grid grid-cols-[auto_1fr] gap-x-2 gap-y-0.5 text-xs">
                  {cardFields.map((field) => {
                    const value = fieldValue(record, field.name);
                    const target = typeof value === 'string' ? references.get(field.name)?.get(value) : undefined;
                    return (
                      <div key={field.name} className="contents">
                        <dt className="text-muted-fg">{fieldLabel(field)}</dt>
                        <dd className="m-0 min-w-0 truncate">
                          <FieldValue field={field} value={value} reference={target} attributes={record.attributes} />
                        </dd>
                      </div>
                    );
                  })}
                </dl>
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
}
