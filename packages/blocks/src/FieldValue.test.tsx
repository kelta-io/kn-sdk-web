import { screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FieldValue } from './FieldValue.tsx';
import { createFakeServer } from './testing/fakeServer.ts';
import { FIELD_TYPES, field, TASKS } from './testing/fixtures.ts';
import { renderBlock } from './testing/render.tsx';

function fieldOf(name: string) {
  const found = TASKS.fields.find((candidate) => candidate.name === name);
  if (found === undefined) {
    throw new Error(name);
  }
  return found;
}

async function shows(name: string, value: unknown): Promise<HTMLElement> {
  const { unmount } = renderBlock(<FieldValue field={fieldOf(name)} value={value} testId="value" />);
  const element = await screen.findByTestId('value');
  const text = element.textContent;
  unmount();
  return Object.assign(document.createElement('span'), { textContent: text });
}

describe('FieldValue', () => {
  it('shows an em dash for an empty value', async () => {
    expect(await shows('title', null)).toHaveTextContent('—');
    expect(await shows('notes', '')).toHaveTextContent('—');
  });

  it('shows Yes and No for a checkbox', async () => {
    renderBlock(
      <>
        <FieldValue field={fieldOf('done')} value={true} testId="yes" />
        <FieldValue field={fieldOf('done')} value={false} testId="no" />
      </>,
    );
    await vi.waitFor(() => expect(screen.getByTestId('yes')).toHaveTextContent('Yes'));
    expect(screen.getByTestId('no')).toHaveTextContent('No');
  });

  it('formats numbers, dates and JSON, and keeps line breaks', async () => {
    renderBlock(
      <>
        <FieldValue field={fieldOf('budget')} value={1250.5} testId="number" />
        <FieldValue field={fieldOf('dueOn')} value="2026-02-01" testId="date" />
        <FieldValue field={fieldOf('remindAt')} value="2026-01-31T09:30:00Z" testId="datetime" />
        <FieldValue field={fieldOf('details')} value={{ a: 1 }} testId="json" />
        <FieldValue field={fieldOf('notes')} value={'one\ntwo'} testId="notes" />
      </>,
    );
    await vi.waitFor(() =>
      expect(screen.getByTestId('number')).toHaveTextContent(new Intl.NumberFormat().format(1250.5)),
    );
    expect(screen.getByTestId('date')).toHaveTextContent(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeZone: 'UTC' }).format(
        new Date('2026-02-01T00:00:00Z'),
      ),
    );
    expect(screen.getByTestId('datetime')).toHaveTextContent(
      new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(
        new Date('2026-01-31T09:30:00Z'),
      ),
    );
    expect(screen.getByTestId('json').tagName).toBe('PRE');
    expect(screen.getByTestId('json').textContent).toBe(JSON.stringify({ a: 1 }, null, 2));
    expect(screen.getByTestId('notes')).toHaveClass('whitespace-pre-line');
  });

  it('shows a reference by its display value, or its id, and links it with a record route', async () => {
    renderBlock(
      <>
        <FieldValue field={fieldOf('owner')} value="p1" testId="bare" />
        <FieldValue
          field={fieldOf('owner')}
          value="p1"
          reference={{ label: 'Sam Rivera', collection: 'people', id: 'p1' }}
          testId="linked"
        />
      </>,
      { recordRoute: (collection, id) => ({ route: 'app.record', params: { collection, id } }) },
    );
    await vi.waitFor(() => expect(screen.getByTestId('linked')).toHaveAttribute('href', '/app.record/people/p1'));
    expect(screen.getByTestId('linked')).toHaveTextContent('Sam Rivera');
    expect(screen.getByTestId('bare')).toHaveTextContent('p1');
  });

  it('falls back to text with a warning for an unknown renderer key', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const server = createFakeServer({
      collections: [],
      fieldTypes: [...FIELD_TYPES, { key: 'RATING', displayName: 'Rating', renderer: 'stars' }],
    });
    renderBlock(<FieldValue field={field('score', 'RATING')} value={4} testId="value" />, { server });
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.stringContaining("'stars'")));
    expect(screen.getByTestId('value')).toHaveTextContent('4');
  });
});
