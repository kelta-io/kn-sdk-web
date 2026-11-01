import type { ComponentPropsWithRef, ReactNode } from 'react';
import { cn } from './cn.ts';
import { Icon } from './Icon.tsx';

export interface TableProps extends ComponentPropsWithRef<'table'> {
  readonly testId?: string | undefined;
}

/**
 * A data table with `<table>` semantics (spec p1/11 → Accessibility → Tables): `scope="col"`
 * headers, sort buttons in the header cells, `aria-sort` on the `th`.
 */
export function Table({ className, testId, ...rest }: TableProps): ReactNode {
  return (
    <div className="w-full overflow-x-auto rounded-lg border border-border">
      <table
        data-testid={testId}
        className={cn('w-full caption-bottom border-collapse text-sm', className)}
        {...rest}
      />
    </div>
  );
}

export const TableHead = ({ className, ...rest }: ComponentPropsWithRef<'thead'>): ReactNode => (
  <thead className={cn('bg-surface', className)} {...rest} />
);

export const TableBody = (props: ComponentPropsWithRef<'tbody'>): ReactNode => <tbody {...props} />;

export interface TableRowProps extends ComponentPropsWithRef<'tr'> {
  readonly testId?: string | undefined;
}

export function TableRow({ className, testId, ...rest }: TableRowProps): ReactNode {
  return <tr data-testid={testId} className={cn('border-border border-b last:border-b-0', className)} {...rest} />;
}

export interface TableHeaderCellProps extends ComponentPropsWithRef<'th'> {
  readonly testId?: string | undefined;
}

export function TableHeaderCell({ className, testId, ...rest }: TableHeaderCellProps): ReactNode {
  return (
    <th
      data-testid={testId}
      scope="col"
      className={cn('px-3 py-2 text-left font-medium text-muted-fg text-xs uppercase tracking-wide', className)}
      {...rest}
    />
  );
}

export const TableCell = ({ className, ...rest }: ComponentPropsWithRef<'td'>): ReactNode => (
  <td className={cn('px-3 py-2 align-top text-fg', className)} {...rest} />
);

export type SortDirection = 'ascending' | 'descending' | 'none';

export interface SortHeaderProps {
  readonly label: string;
  readonly direction: SortDirection;
  readonly onSort: () => void;
  readonly testId?: string | undefined;
}

/**
 * A sortable column header: a `th` with `aria-sort` holding a button. Keyboard: the button
 * sorts (Enter, Space). ARIA: `aria-sort` on the header cell; the button's name is the label.
 */
export function SortHeader({ label, direction, onSort, testId }: SortHeaderProps): ReactNode {
  const icon = direction === 'ascending' ? 'arrow-up' : direction === 'descending' ? 'arrow-down' : 'arrow-up-down';
  return (
    <TableHeaderCell testId={testId} aria-sort={direction}>
      <button type="button" onClick={onSort} className="inline-flex min-h-6 items-center gap-1 uppercase hover:text-fg">
        {label}
        <Icon name={icon} className="size-3" />
      </button>
    </TableHeaderCell>
  );
}
