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

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Table',
  meta: {
    components: [
      'kn.sort-header',
      'kn.table',
      'kn.table-body',
      'kn.table-cell',
      'kn.table-head',
      'kn.table-header-cell',
      'kn.table-row',
    ],
  },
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

export const Scrollable: Story = () => (
  <div className="p-4">
    <Table aria-label="Collections">
      <TableHead>
        <tr>
          <TableHeaderCell>Name</TableHeaderCell>
          <TableHeaderCell>Display name</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {Array.from({ length: 40 }, (_, index) => ({
          name: `collection-${index + 1}`,
          label: `Collection ${index + 1}`,
          selected: index === 1,
        })).map((row) => (
          <TableRow key={row.name} aria-selected={row.selected}>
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
