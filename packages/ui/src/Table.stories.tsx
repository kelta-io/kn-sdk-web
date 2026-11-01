import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import {
  type SortDirection,
  SortHeader,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from './Table.tsx';

/**
 * Keyboard: a sortable header holds a button (Enter or Space sorts). ARIA: a native table;
 * header cells have `scope="col"`; the sorted one has `aria-sort`.
 */
export default {
  title: 'ui/Table',
  meta: { a11y: 'native table; scope=col; aria-sort on the sorted header' },
} satisfies StoryDefault;

const ROWS = [
  { name: 'tasks', label: 'Tasks' },
  { name: 'people', label: 'People' },
];

export const Default: Story = () => (
  <div className="p-4">
    <Table aria-label="Collections">
      <TableHead>
        <tr>
          <TableHeaderCell>Name</TableHeaderCell>
          <TableHeaderCell>Display name</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {ROWS.map((row) => (
          <TableRow key={row.name}>
            <TableCell>{row.name}</TableCell>
            <TableCell>{row.label}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  </div>
);

export const Sortable: Story = () => {
  const [direction, setDirection] = useState<SortDirection>('ascending');
  const rows = direction === 'descending' ? [...ROWS].reverse() : ROWS;
  return (
    <div className="p-4">
      <Table aria-label="Collections">
        <TableHead>
          <tr>
            <SortHeader
              label="Name"
              direction={direction}
              onSort={() => setDirection(direction === 'ascending' ? 'descending' : 'ascending')}
            />
            <TableHeaderCell>Display name</TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          {rows.map((row) => (
            <TableRow key={row.name}>
              <TableCell>{row.name}</TableCell>
              <TableCell>{row.label}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
};
