import { Button, Icon, Label, NativeSelect, useT } from '@kn/ui';
import { type ReactNode, useEffect, useId, useRef } from 'react';

export interface PaginationProps {
  readonly page: number;
  readonly pages: number;
  readonly count: number;
  readonly clampedSize: number | null;
  readonly onPage: (page: number) => void;
  /** The "Rows per page" options (`ui.list.page-sizes`); without them no size control shows. */
  readonly sizes?: readonly number[] | undefined;
  /** The page's size, for the size control. */
  readonly size?: number | undefined;
  readonly onSize?: ((size: number) => void) | undefined;
  /**
   * The list's heading. It names the `nav` ("Pagination, Open tasks"), so two lists on one page
   * are two distinct landmarks (axe `landmark-unique`).
   */
  readonly list?: string | undefined;
}

/** `pagination`: where the list is, Previous and Next, and the rows per page. ARIA: a labelled `nav`. */
export function Pagination({
  page,
  pages,
  count,
  clampedSize,
  onPage,
  sizes,
  size,
  onSize,
  list,
}: PaginationProps): ReactNode {
  const t = useT();
  const id = useId();
  const select = useRef<HTMLSelectElement | null>(null);
  // A size that is not offered (the server's default) selects no option, rather than showing one
  // the page does not have.
  useEffect(() => {
    if (select.current !== null) {
      select.current.value = size !== undefined && sizes?.includes(size) === true ? String(size) : '';
    }
  }, [size, sizes]);
  return (
    <nav
      data-testid="pagination"
      aria-label={
        list === undefined || list === '' ? t('blocks.pagination.label') : t('blocks.pagination.labelOf', { list })
      }
      className="flex flex-wrap items-center justify-between gap-3 px-1 py-1 text-muted-fg text-sm tabular-nums"
    >
      <p className="m-0">
        {t('blocks.pagination.summary', { page, pages: Math.max(pages, 1), count })}
        {clampedSize === null ? null : ` ${t('blocks.pagination.clamped', { size: clampedSize })}`}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {sizes === undefined || onSize === undefined ? null : (
          <span className="flex items-center gap-2">
            <Label htmlFor={`${id}-size`} className="normal-case tracking-normal">
              {t('blocks.pagination.size')}
            </Label>
            <NativeSelect
              id={`${id}-size`}
              ref={select}
              testId="page-size"
              className="w-20"
              onChange={(event) => onSize(Number(event.target.value))}
            >
              {sizes.map((option) => (
                <option key={option} value={String(option)}>
                  {String(option)}
                </option>
              ))}
            </NativeSelect>
          </span>
        )}
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onPage(page - 1)}>
          <Icon name="chevron-left" />
          {t('blocks.pagination.previous')}
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onPage(page + 1)}>
          {t('blocks.pagination.next')}
          <Icon name="chevron-right" />
        </Button>
      </div>
    </nav>
  );
}
