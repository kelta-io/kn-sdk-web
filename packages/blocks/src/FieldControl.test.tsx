import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { FieldControl } from './FieldControl.tsx';
import type { ControlValue } from './fields.ts';
import { id, TASKS } from './testing/fixtures.ts';
import { renderBlock } from './testing/render.tsx';

function fieldOf(name: string) {
  const found = TASKS.fields.find((candidate) => candidate.name === name);
  if (found === undefined) {
    throw new Error(name);
  }
  return found;
}

function Controlled({
  name,
  initial,
  onChange,
}: {
  name: string;
  initial: ControlValue;
  onChange?: (value: ControlValue) => void;
}) {
  const [value, setValue] = useState<ControlValue>(initial);
  return (
    <FieldControl
      id={`c-${name}`}
      field={fieldOf(name)}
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
});
