import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { Combobox, type ComboboxOption } from './Combobox.tsx';

const PEOPLE: ComboboxOption[] = [
  { value: 'p1', label: 'Sam Rivera' },
  { value: 'p2', label: 'Alex Kim' },
];

function Example({ onChange, search }: { onChange: (value: string | null) => void; search?: typeof searchPeople }) {
  const [value, setValue] = useState<string | null>(null);
  return (
    <Combobox
      aria-label="Owner"
      testId="owner"
      value={value}
      selectedLabel={PEOPLE.find((person) => person.value === value)?.label ?? null}
      onChange={(next) => {
        setValue(next);
        onChange(next);
      }}
      search={search ?? searchPeople}
      debounceMs={10}
    />
  );
}

async function searchPeople(query: string): Promise<readonly ComboboxOption[]> {
  return PEOPLE.filter((person) => person.label.toLowerCase().includes(query.toLowerCase()));
}

describe('Combobox', () => {
  it('searches as the user types and chooses with the keyboard', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Example onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Owner' });
    expect(input).toHaveAttribute('aria-expanded', 'false');
    await user.type(input, 'kim');
    await waitFor(() => expect(screen.getAllByRole('option')).toHaveLength(1));
    expect(input).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getByRole('listbox', { name: 'Owner' })).toBeInTheDocument();
    expect(input).toHaveAttribute('aria-activedescendant', `${input.id}-listbox-0`);
    await user.keyboard('{Enter}');
    expect(onChange).toHaveBeenCalledWith('p2');
    expect(input).toHaveValue('Alex Kim');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });

  it('chooses with the mouse and clears when emptied', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(<Example onChange={onChange} />);
    const input = screen.getByRole('combobox', { name: 'Owner' });
    await user.click(input);
    await user.click(await screen.findByRole('option', { name: 'Sam Rivera' }));
    expect(onChange).toHaveBeenLastCalledWith('p1');
    await user.clear(input);
    expect(onChange).toHaveBeenLastCalledWith(null);
  });

  it('says when nothing matches, outside the listbox', async () => {
    const user = userEvent.setup();
    render(<Example onChange={() => {}} />);
    await user.type(screen.getByRole('combobox', { name: 'Owner' }), 'zzz');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No results'));
    expect(screen.getByRole('listbox')).toBeEmptyDOMElement();
  });

  it('closes on Escape and survives a failing search', async () => {
    const user = userEvent.setup();
    render(<Example onChange={() => {}} search={() => Promise.reject(new Error('down'))} />);
    const input = screen.getByRole('combobox', { name: 'Owner' });
    await user.type(input, 'a');
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('No results'));
    await user.keyboard('{Escape}');
    expect(input).toHaveAttribute('aria-expanded', 'false');
  });
});
