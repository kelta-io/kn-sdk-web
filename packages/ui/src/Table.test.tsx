import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { SortHeader, Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from './Table.tsx';

describe('Table', () => {
  it('has column headers with scope and a sortable header with aria-sort', async () => {
    const onSort = vi.fn();
    render(
      <Table aria-label="Collections" testId="table">
        <TableHead>
          <tr>
            <SortHeader label="Name" direction="ascending" onSort={onSort} testId="header-name" />
            <TableHeaderCell>Display name</TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          <TableRow testId="row-0">
            <TableCell>tasks</TableCell>
            <TableCell>Tasks</TableCell>
          </TableRow>
        </TableBody>
      </Table>,
    );
    const table = screen.getByRole('table', { name: 'Collections' });
    expect(table).toHaveAttribute('data-testid', 'table');
    const header = screen.getByTestId('header-name');
    expect(header).toHaveAttribute('aria-sort', 'ascending');
    expect(header).toHaveAttribute('scope', 'col');
    await userEvent.tab();
    expect(screen.getByRole('region', { name: 'Collections' })).toHaveFocus();
    await userEvent.tab();
    expect(within(header).getByRole('button', { name: 'Name' })).toHaveFocus();
    await userEvent.keyboard('{Enter}');
    expect(onSort).toHaveBeenCalledOnce();
    onSort.mockClear();
    await userEvent.click(within(header).getByRole('button', { name: 'Name' }));
    expect(onSort).toHaveBeenCalledOnce();
    expect(screen.getByTestId('row-0')).toHaveTextContent('tasksTasks');
  });
});
