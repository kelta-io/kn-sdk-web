import type { CollectionSchemaField } from '@kn/sdk';
import { createTranslate, uiMessages } from '@kn/ui';
import { act, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { $getRoot, $getSelection, type LexicalEditor } from 'lexical';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FieldControl } from './FieldControl.tsx';
import { AMOUNT, type ControlValue, fromControlValue, toControlValue } from './fields.ts';
import { blocksMessages } from './messages.ts';
import { field, id, TASKS, VENUES } from './testing/fixtures.ts';
import { renderBlock } from './testing/render.tsx';

const t = createTranslate({ ...uiMessages, ...blocksMessages });

function fieldOf(name: string) {
  const found = [...TASKS.fields, ...VENUES.fields].find((candidate) => candidate.name === name);
  if (found === undefined) {
    throw new Error(name);
  }
  return found;
}

function Controlled({
  name,
  initial,
  onChange,
  of,
}: {
  name: string;
  initial: ControlValue;
  onChange?: (value: ControlValue) => void;
  of?: CollectionSchemaField;
}) {
  const [value, setValue] = useState<ControlValue>(initial);
  return (
    <FieldControl
      id={`c-${name}`}
      field={of ?? fieldOf(name)}
      value={value}
      onChange={(next) => {
        setValue(next);
        onChange?.(next);
      }}
    />
  );
}

describe('FieldControl', () => {
  it('picks the control by renderer key, with the test id field-<name>', async () => {
    renderBlock(
      <>
        <Controlled name="title" initial="" />
        <Controlled name="notes" initial="" />
        <Controlled name="estimate" initial="" />
        <Controlled name="budget" initial="" />
        <Controlled name="done" initial={false} />
        <Controlled name="dueOn" initial="" />
        <Controlled name="remindAt" initial="" />
        <Controlled name="details" initial="" />
        <Controlled name="owner" initial={null} />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId('field-estimate')).toHaveAttribute('type', 'number'));
    expect(screen.getByTestId('field-title')).toHaveAttribute('type', 'text');
    expect(screen.getByTestId('field-notes').tagName).toBe('TEXTAREA');
    expect(screen.getByTestId('field-estimate')).toHaveAttribute('step', '1');
    expect(screen.getByTestId('field-budget')).toHaveAttribute('step', 'any');
    expect(screen.getByTestId('field-done')).toHaveRole('checkbox');
    expect(screen.getByTestId('field-dueOn')).toHaveAttribute('type', 'date');
    expect(screen.getByTestId('field-remindAt')).toHaveAttribute('type', 'datetime-local');
    expect(screen.getByTestId('field-details')).toHaveClass('font-mono');
    expect(screen.getByTestId('field-owner')).toHaveRole('combobox');
  });

  it('labels the control and ties its description and error', async () => {
    renderBlock(
      <FieldControl id="c-title" field={fieldOf('title')} value="" onChange={() => {}} error="Title is required" />,
    );
    const input = await screen.findByLabelText(/^Title/);
    expect(input).toHaveAccessibleDescription('What needs doing Title is required');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Title is required');
  });

  it('reports typed text and a toggled checkbox', async () => {
    const user = userEvent.setup();
    const changes = vi.fn();
    renderBlock(
      <>
        <Controlled name="title" initial="" onChange={changes} />
        <Controlled name="done" initial={false} onChange={changes} />
      </>,
    );
    await user.type(await screen.findByTestId('field-title'), 'ab');
    await user.click(screen.getByTestId('field-done'));
    expect(changes).toHaveBeenLastCalledWith(true);
    expect(changes).toHaveBeenCalledWith('ab');
  });

  it('shows the label of a chosen reference and searches the target', async () => {
    const user = userEvent.setup();
    const changes = vi.fn();
    renderBlock(<Controlled name="owner" initial={id(101)} onChange={changes} />);
    await waitFor(() => expect(screen.getByTestId('field-owner')).toHaveValue('Sam Rivera'));
    const combobox = screen.getByTestId('field-owner');
    await user.clear(combobox);
    await user.type(combobox, 'kim');
    await user.click(await screen.findByRole('option', { name: 'Alex Kim' }));
    expect(changes).toHaveBeenLastCalledWith(id(102));
  });

  it('disables the control', async () => {
    renderBlock(<FieldControl id="c" field={fieldOf('title')} value="x" onChange={() => {}} disabled />);
    expect(await screen.findByTestId('field-title')).toBeDisabled();
  });

  it('picks the Phase 2 controls: percent, phone, email and url inputs', async () => {
    renderBlock(
      <>
        <Controlled name="occupancy" initial="" />
        <Controlled name="phone" initial="" />
        <Controlled name="email" initial="" />
        <Controlled name="website" initial="" />
      </>,
    );
    await waitFor(() => expect(screen.getByTestId('field-occupancy')).toHaveAttribute('type', 'number'));
    expect(screen.getByTestId('field-occupancy')).toHaveAttribute('step', 'any');
    expect(screen.getByTestId('field-phone')).toHaveAttribute('type', 'tel');
    expect(screen.getByTestId('field-email')).toHaveAttribute('type', 'email');
    expect(screen.getByTestId('field-website')).toHaveAttribute('type', 'url');
  });

  it('currency edits amount and code', async () => {
    const user = userEvent.setup();
    const changes = vi.fn();
    const fee = fieldOf('fee');
    renderBlock(
      <Controlled name="fee" initial={toControlValue('currency', 12.5, { currency_code: 'EUR' })} onChange={changes} />,
    );
    const amount = await screen.findByTestId('field-fee');
    expect(amount).toHaveAttribute('type', 'text');
    expect(amount).toHaveAttribute('inputmode', 'decimal');
    expect(amount).toHaveValue('12.5');
    expect(amount).toHaveAccessibleName(/^Fee/);
    // The code input is bound to the entry's companion suffix, not to the type key.
    const code = screen.getByTestId('field-fee-currency_code');
    expect(code).toHaveValue('EUR');
    expect(code).toHaveAttribute('maxlength', '3');
    await user.clear(amount);
    await user.type(amount, '99.95');
    await user.clear(code);
    await user.type(code, 'usd');
    const last = changes.mock.lastCall?.[0] as ControlValue;
    expect(last).toEqual({ [AMOUNT]: '99.95', currency_code: 'USD' });
    expect(fromControlValue(fee, 'currency', last, t)).toEqual({
      ok: true,
      value: 99.95,
      companions: { fee_currency_code: 'USD' },
    });
    expect(fromControlValue(fee, 'currency', { [AMOUNT]: '1', currency_code: 'EU' }, t)).toEqual({
      ok: false,
      error: 'Fee needs a 3-letter currency code, like EUR',
    });
    expect(fromControlValue(fee, 'currency', { [AMOUNT]: '', currency_code: '' }, t)).toEqual({
      ok: true,
      value: null,
      companions: { fee_currency_code: null },
    });
  });

  it('currency names its companion from the entry, never from the type key', async () => {
    renderBlock(<Controlled name="price" of={field('price', 'MONEY')} initial={null} />);
    expect(await screen.findByTestId('field-price-unit')).toHaveValue('');
    expect(screen.queryByTestId('field-price-currency_code')).toBeNull();
    expect(fromControlValue(field('price', 'MONEY'), 'currency', { [AMOUNT]: '3', unit: 'CHF' }, t)).toEqual({
      ok: true,
      value: 3,
      companions: { price_unit: 'CHF' },
    });
  });

  it('geolocation checks the ranges', async () => {
    const user = userEvent.setup();
    const changes = vi.fn();
    const location = fieldOf('location');
    renderBlock(
      <Controlled
        name="location"
        initial={toControlValue('geolocation', { latitude: 52.37, longitude: 4.89 })}
        onChange={changes}
      />,
    );
    const latitude = await screen.findByTestId('field-location-latitude');
    const longitude = screen.getByTestId('field-location-longitude');
    expect(latitude).toHaveValue(52.37);
    expect(latitude).toHaveAttribute('min', '-90');
    expect(latitude).toHaveAttribute('max', '90');
    expect(longitude).toHaveAttribute('min', '-180');
    expect(longitude).toHaveAttribute('max', '180');
    expect(latitude).toHaveAccessibleName('Location Latitude');
    expect(longitude).toHaveAccessibleName('Location Longitude');
    await user.clear(latitude);
    await user.type(latitude, '91');
    const last = changes.mock.lastCall?.[0] as ControlValue;
    expect(last).toEqual({ latitude: '91', longitude: '4.89' });
    expect(fromControlValue(location, 'geolocation', last, t)).toEqual({
      ok: false,
      error: 'Location needs a latitude from -90 to 90',
    });
    expect(fromControlValue(location, 'geolocation', { latitude: '-90', longitude: '-181' }, t)).toEqual({
      ok: false,
      error: 'Location needs a longitude from -180 to 180',
    });
    expect(fromControlValue(location, 'geolocation', { latitude: '10', longitude: '' }, t)).toEqual({
      ok: false,
      error: 'Location needs both a latitude and a longitude',
    });
    expect(fromControlValue(location, 'geolocation', { latitude: '-90', longitude: '180' }, t)).toEqual({
      ok: true,
      value: { latitude: -90, longitude: 180 },
    });
    expect(fromControlValue(location, 'geolocation', { latitude: '', longitude: '' }, t)).toEqual({
      ok: true,
      value: null,
    });
  });

  it('rich_text edits HTML', async () => {
    const changes = vi.fn();
    renderBlock(
      <Controlled
        name="about"
        initial={'<p>A <b>bright</b> hall<script>alert(1)</script></p><img src="x" onerror="alert(1)">'}
        onChange={changes}
      />,
    );
    const editor = await screen.findByTestId('field-about');
    expect(editor).toHaveRole('textbox');
    expect(editor).toHaveAttribute('contenteditable', 'true');
    expect(editor).toHaveAccessibleName('About');
    await waitFor(() => expect(editor).toHaveTextContent('A bright hall'));
    // The value is read as data: the bold text is formatted, the script and the image are not in the editor.
    expect(editor.querySelector('strong, b')).toHaveTextContent('bright');
    expect(editor.querySelector('script, img')).toBeNull();
    expect(changes).not.toHaveBeenCalled();
    const lexical = (editor as HTMLElement & { __lexicalEditor?: LexicalEditor }).__lexicalEditor;
    if (lexical === undefined) {
      throw new Error('no Lexical editor on the root');
    }
    await act(async () => {
      lexical.update(() => {
        $getRoot().selectEnd();
        $getSelection()?.insertText(' by the water');
      });
    });
    await waitFor(() => expect(changes).toHaveBeenCalled());
    const html = changes.mock.lastCall?.[0] as string;
    expect(html).toMatch(/^<p[ >]/);
    expect(html).toContain('bright');
    expect(html).toContain('hall by the water');
    expect(html).not.toContain('script');
    // Emptied, the value is the empty string.
    await act(async () => {
      lexical.update(() => {
        $getRoot().clear();
      });
    });
    await waitFor(() => expect(changes).toHaveBeenLastCalledWith(''));
  });
});
