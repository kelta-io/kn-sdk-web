import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { FieldControl } from './FieldControl.tsx';
import { FieldValue } from './FieldValue.tsx';
import { toControlValue } from './fields.ts';
import { RecordDetail } from './RecordDetail.tsx';
import { RecordForm } from './RecordForm.tsx';
import { RecordList } from './RecordList.tsx';
import { COMPUTED, COMPUTED_RECORD } from './testing/computed.ts';
import { createFakeServer } from './testing/fakeServer.ts';
import { FIELD_TYPES, field } from './testing/fixtures.ts';
import { ROUTES } from './testing/harness.tsx';
import { renderBlock } from './testing/render.tsx';

function computedField(name: string) {
  const found = COMPUTED.fields.find((field) => field.name === name);
  if (!found) throw new Error('Missing fixture field');
  return found;
}
const exact = computedField('exact');
const failure = computedField('failure');
function server() {
  return createFakeServer({ collections: [{ schema: COMPUTED, records: [COMPUTED_RECORD] }], fieldTypes: FIELD_TYPES });
}
describe('metadata computed fields', () => {
  it('preserves exact decimal strings, false and ordinary null without evaluating a formula', async () => {
    renderBlock(
      <>
        <FieldValue field={exact} value={COMPUTED_RECORD.attributes.exact} testId="exact" />
        <FieldValue field={computedField('answer')} value={false} testId="false" />
        <FieldValue field={failure} value={null} testId="null" />
      </>,
    );
    expect(screen.getByTestId('exact')).toHaveTextContent('9007199254740993.0000000000001');
    expect(screen.getByTestId('false')).toHaveTextContent('No');
    expect(screen.getByTestId('null')).toHaveTextContent('—');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
  it('shows accessible typed-null diagnostics and suppresses orphan diagnostics for absent attributes', () => {
    renderBlock(
      <>
        <FieldValue field={failure} value={null} diagnostic={COMPUTED_RECORD.meta?.formulaErrors?.failure} />
        <FieldValue
          field={failure}
          value={undefined}
          diagnostic={{ code: 'DEPENDENCY_ERROR', message: 'Hidden error must not appear' }}
        />
      </>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Failure: Division by zero (DIVISION_BY_ZERO)');
    expect(screen.getByText('No value (null)')).toBeInTheDocument();
    expect(screen.queryByText('Hidden error must not appear')).not.toBeInTheDocument();
    expect(document.body).not.toHaveTextContent('#ERROR');
  });
  it('renders a standalone computed control as labelled static text and never changes it', () => {
    const change = vi.fn();
    renderBlock(<FieldControl field={exact} value="9007199254740993" onChange={change} id="computed-control" />);
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument();
    expect(screen.queryByRole('spinbutton')).not.toBeInTheDocument();
    expect(screen.getByTestId('field-exact')).toHaveTextContent('9007199254740993');
    expect(change).not.toHaveBeenCalled();
  });
  it('passes per-resource diagnostics into list cells and offers no computed filter or sort', async () => {
    const source = server();
    renderBlock(
      <RecordList
        collection="computations"
        routes={ROUTES}
        filters={[{ field: 'exact', label: 'Computed filter', op: 'eq', control: 'text' }]}
      />,
      { server: source },
    );
    await screen.findByTestId('data-table');
    expect(screen.getByTestId('row-0')).toHaveTextContent('9007199254740993.0000000000001');
    expect(screen.getByRole('status')).toHaveTextContent('Division by zero');
    expect(within(screen.getByTestId('header-exact')).queryByRole('button')).not.toBeInTheDocument();
    expect(screen.queryByTestId('filter-exact')).not.toBeInTheDocument();
    for (const request of source.requests.filter((request) => request.path === '/api/computations')) {
      expect(request.url.searchParams.has('sort')).toBe(false);
      expect([...request.url.searchParams.keys()].some((key) => key.includes('exact'))).toBe(false);
    }
  });
  it('detail has no inline computed editor while preserving diagnostics', async () => {
    renderBlock(<RecordDetail collection="computations" id="sample-computed" routes={ROUTES} />, { server: server() });
    await screen.findByTestId('field-values');
    expect(screen.queryByTestId('inline-field-exact')).not.toBeInTheDocument();
    expect(screen.queryByTestId('inline-field-failure')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Division by zero');
  });
  it('computed values never enter an editable form or its PATCH payload', async () => {
    const user = userEvent.setup();
    const source = server();
    renderBlock(<RecordForm collection="computations" id="sample-computed" routes={ROUTES} />, { server: source });
    const label = await screen.findByTestId('field-label');
    expect(screen.queryByTestId('field-exact')).not.toBeInTheDocument();
    await user.clear(label);
    await user.type(label, 'Changed label');
    await user.click(screen.getByTestId('save-button'));
    await waitFor(() => expect(source.requests.some((request) => request.method === 'PATCH')).toBe(true));
    expect(source.requests.find((request) => request.method === 'PATCH')?.body).toEqual({
      data: { type: 'computations', id: 'sample-computed', attributes: { label: 'Changed label' } },
    });
  });
});

it('ordinary read-only currency and geolocation retain disabled composite control semantics', async () => {
  const changed = vi.fn();
  renderBlock(
    <>
      <FieldControl
        field={field('fee', 'CURRENCY', { readOnly: true })}
        value={toControlValue('currency', '1234567890123456.12', { currency_code: 'USD' })}
        onChange={changed}
        id="readonly-fee"
      />
      <FieldControl
        field={field('location', 'GEOLOCATION', { readOnly: true })}
        value={toControlValue('geolocation', { latitude: 1.25, longitude: -2.5 })}
        onChange={changed}
        id="readonly-location"
      />
    </>,
  );
  const fee = await screen.findByTestId('field-fee');
  expect(fee).toHaveValue('1234567890123456.12');
  expect(fee).toBeDisabled();
  expect(screen.getByTestId('field-fee-currency_code')).toHaveValue('USD');
  expect(screen.getByTestId('field-fee-currency_code')).toBeDisabled();
  expect(screen.getByTestId('field-location-latitude')).toHaveValue(1.25);
  expect(screen.getByTestId('field-location-longitude')).toHaveValue(-2.5);
  expect(screen.getByTestId('field-location-latitude')).toBeDisabled();
  const user = userEvent.setup();
  await user.type(fee, '99');
  expect(changed).not.toHaveBeenCalled();
  expect(document.body).not.toHaveTextContent('[object Object]');
});
