import { fireEvent, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { FieldValue, formatCurrency } from './FieldValue.tsx';
import { createFakeServer } from './testing/fakeServer.ts';
import { FIELD_TYPES, field, TASKS, VENUES } from './testing/fixtures.ts';
import { renderBlock } from './testing/render.tsx';

function fieldOf(name: string) {
  const found = [...TASKS.fields, ...VENUES.fields].find((candidate) => candidate.name === name);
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

  it('currency shows the code', async () => {
    renderBlock(
      <>
        <FieldValue
          field={fieldOf('fee')}
          value={1234.567}
          attributes={{ fee: 1234.567, fee_currency_code: 'EUR' }}
          testId="coded"
        />
        <FieldValue field={fieldOf('fee')} value={1234.5} attributes={{ fee_currency_code: null }} testId="plain" />
        <FieldValue field={field('price', 'MONEY')} value={5} attributes={{ price_unit: 'JPY' }} testId="suffix" />
      </>,
    );
    const twoDecimals = { minimumFractionDigits: 2, maximumFractionDigits: 2 };
    await vi.waitFor(() =>
      expect(screen.getByTestId('coded')).toHaveTextContent(
        new Intl.NumberFormat(undefined, { style: 'currency', currency: 'EUR', ...twoDecimals }).format(1234.567),
      ),
    );
    expect(screen.getByTestId('coded').textContent).toMatch(/1.?234.57/);
    expect(screen.getByTestId('plain')).toHaveTextContent(new Intl.NumberFormat(undefined, twoDecimals).format(1234.5));
    // The code comes from the entry's companion suffix, whatever the type.
    expect(screen.getByTestId('suffix')).toHaveTextContent(
      new Intl.NumberFormat(undefined, { style: 'currency', currency: 'JPY', ...twoDecimals }).format(5),
    );
  });

  it('percent', async () => {
    renderBlock(<FieldValue field={fieldOf('occupancy')} value={87.5} testId="value" />);
    await vi.waitFor(() =>
      expect(screen.getByTestId('value')).toHaveTextContent(
        `${new Intl.NumberFormat(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(87.5)}%`,
      ),
    );
  });

  it('phone, email and url are links', async () => {
    renderBlock(
      <>
        <FieldValue field={fieldOf('phone')} value="+1 555 0100" testId="phone" />
        <FieldValue field={fieldOf('email')} value="someone@example.com" testId="email" />
        <FieldValue field={fieldOf('website')} value="https://example.com/a" testId="url" />
        <FieldValue field={fieldOf('website')} value="javascript:alert(1)" testId="unsafe" />
        <FieldValue field={field('contact', 'CONTACT')} value="team@example.com" testId="formatted" />
      </>,
    );
    await vi.waitFor(() => expect(screen.getByTestId('phone')).toHaveAttribute('href', 'tel:+1 555 0100'));
    expect(screen.getByTestId('email')).toHaveAttribute('href', 'mailto:someone@example.com');
    const url = screen.getByTestId('url');
    expect(url).toHaveAttribute('href', 'https://example.com/a');
    expect(url).toHaveAttribute('target', '_blank');
    expect(url).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByTestId('phone')).not.toHaveAttribute('target');
    // Only http(s) and ftp are linked.
    expect(screen.getByTestId('unsafe').tagName).toBe('SPAN');
    expect(screen.getByTestId('unsafe')).toHaveTextContent('javascript:alert(1)');
    // A formatter is the display's key: a text type shown as an email.
    expect(screen.getByTestId('formatted')).toHaveAttribute('href', 'mailto:team@example.com');
  });

  it('rich_text shows text, never HTML', async () => {
    const html =
      '<p>A <b>bright</b> hall &amp; garden</p><script>alert(1)</script><img src="x" onerror="alert(1)"><ul><li>200&nbsp;seats</li><li>Step-free</li></ul><!-- note -->';
    renderBlock(<FieldValue field={fieldOf('about')} value={html} testId="value" />);
    const value = await screen.findByTestId('value');
    await vi.waitFor(() => expect(value.textContent).toBe('A bright hall & garden\n200\u00a0seats\nStep-free'));
    expect(value.children).toHaveLength(0);
    expect(value).toHaveClass('whitespace-pre-line');
    expect(document.querySelector('img, script')).toBeNull();
  });

  it('geolocation shows a map only with a token', async () => {
    const point = { latitude: 52.37, longitude: 4.89 };
    const template = 'https://maps.example.test/{style}/{lng},{lat},{zoom}/{width}x{height}.png?access={token}';
    const { unmount } = renderBlock(<FieldValue field={fieldOf('location')} value={point} map testId="value" />, {
      settings: { 'ui.map.image-url': template, 'ui.map.style': 'light' },
    });
    const value = await screen.findByTestId('value');
    expect(value).toHaveTextContent('52.37, 4.89');
    expect(value.querySelector('svg')).not.toBeNull();
    expect(screen.queryByTestId('value-map')).toBeNull();
    unmount();

    renderBlock(
      <>
        <FieldValue field={fieldOf('location')} value={point} map testId="detail" />
        <FieldValue field={fieldOf('location')} value={point} testId="list" />
      </>,
      { settings: { 'ui.map.image-url': template, 'ui.map.style': 'light', 'ui.map.access-token': 'pk.public' } },
    );
    expect(await screen.findByTestId('detail-map')).toBeInTheDocument();
    // Only a record's detail shows the map.
    expect(screen.queryByTestId('list-map')).toBeNull();
    expect(screen.getByTestId('list')).toHaveTextContent('52.37, 4.89');
  });

  it('geolocation fills the map template and falls back on error', async () => {
    renderBlock(
      <FieldValue field={fieldOf('location')} value={{ latitude: -33.5, longitude: 151 }} map testId="value" />,
      {
        settings: {
          'ui.map.image-url':
            'https://maps.example.test/styles/{style}/static/{lng},{lat},{zoom}/{width}x{height}?token={token}',
          'ui.map.style': 'team/dark mode',
          'ui.map.access-token': 'pk.a&b',
        },
      },
    );
    const image = await screen.findByTestId('value-map');
    expect(image).toHaveAttribute(
      'src',
      'https://maps.example.test/styles/team%2Fdark%20mode/static/151,-33.5,14/600x300?token=pk.a%26b',
    );
    expect(image).toHaveAttribute('alt', '');
    fireEvent.error(image);
    await vi.waitFor(() => expect(screen.queryByTestId('value-map')).toBeNull());
    expect(screen.getByTestId('value')).toHaveTextContent('-33.5, 151');
  });
});

it('formats exact decimal currency strings without rounding pennies', () => {
  expect(formatCurrency('1234567890123456.12', 'USD', 'en-US')).toBe('$1,234,567,890,123,456.12');
  expect(formatCurrency('-1234567890123456.12', null, 'en-US')).toBe('-1,234,567,890,123,456.12');
  expect(formatCurrency('1234567890123456.12', 'invalid', 'en-US')).toBe('1,234,567,890,123,456.12 invalid');
});

it('keeps noncomputed tenant decimal strings exact with number and percent formatters', async () => {
  const server = createFakeServer({
    collections: [],
    fieldTypes: [
      {
        key: 'TENANT_NUMBER',
        displayName: 'Exact number',
        storageType: 'decimal',
        renderer: 'text',
        formatter: 'number',
      },
      {
        key: 'TENANT_PERCENT',
        displayName: 'Exact percent',
        storageType: 'decimal',
        renderer: 'text',
        formatter: 'percent',
      },
    ],
  });
  renderBlock(
    <>
      <FieldValue field={field('amount', 'TENANT_NUMBER')} value="1234567890123456.12" testId="exact-number" />
      <FieldValue field={field('rate', 'TENANT_PERCENT')} value="1234567890123456.12" testId="exact-percent" />
    </>,
    { server },
  );
  await vi.waitFor(() => expect(screen.getByTestId('exact-number')).toHaveTextContent('1,234,567,890,123,456.12'));
  expect(screen.getByTestId('exact-percent')).toHaveTextContent('1,234,567,890,123,456.12%');
});
