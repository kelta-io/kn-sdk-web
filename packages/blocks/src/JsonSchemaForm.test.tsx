import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { type ReactNode, useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { type FormSchema, JsonSchemaForm, type JsonSchemaFormProps } from './JsonSchemaForm.tsx';
import { renderBlock } from './testing/render.tsx';

const SCHEMA: FormSchema = {
  type: 'object',
  required: ['title'],
  properties: {
    zeta: { type: 'string', title: 'Zeta', 'x-kn-order': 2 },
    title: { type: 'string', title: 'Title', 'x-kn-order': 0 },
    size: { enum: ['sm', 'md'], title: 'Size', default: 'md', 'x-kn-order': 1 },
    gap: { type: 'number', title: 'Gap', default: 4 },
    open: { type: 'boolean', title: 'Open' },
    notes: { type: 'string', title: 'Notes', 'x-kn-widget': 'textarea' },
    nested: { type: 'object', title: 'Nested', properties: { label: { type: 'string', title: 'Label' } } },
    tags: { type: 'array', title: 'Tags', items: { type: 'string' } },
    free: { title: 'Free' },
  },
};

function Harness({
  initial = {},
  onValue,
  ...rest
}: {
  readonly initial?: Readonly<Record<string, unknown>>;
  readonly onValue: (value: Readonly<Record<string, unknown>>) => void;
} & Partial<JsonSchemaFormProps>): ReactNode {
  const [value, setValue] = useState(initial);
  return (
    <JsonSchemaForm
      schema={SCHEMA}
      idPrefix="form"
      value={value}
      onChange={(next) => {
        setValue(next);
        onValue(next);
      }}
      {...rest}
    />
  );
}

describe('JsonSchemaForm', () => {
  it('edits a formula.boolean value in the formula editor, with BOOLEAN fixed', async () => {
    const onValue = vi.fn();
    const schema: FormSchema = {
      type: 'object',
      properties: { condition: { type: 'string', title: 'Condition', 'x-kn-widget': 'formula.boolean' } },
    };
    renderBlock(<Harness schema={schema} initial={{ condition: 'a' }} onValue={onValue} />);
    expect(screen.getByTestId('formula-editor')).toBeInTheDocument();
    const select = screen.getByRole('combobox');
    expect(select).toHaveValue('BOOLEAN');
    expect(select).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox'), 'b');
    expect(onValue).toHaveBeenLastCalledWith({ condition: 'ab' });
  });

  it('orders fields by x-kn-order and marks a required one', () => {
    renderBlock(<Harness onValue={() => {}} />);
    const labels = screen.getAllByRole('textbox').map((box) => box.getAttribute('id'));
    expect(labels.slice(0, 2)).toEqual(['form-title', 'form-zeta']);
    expect(screen.getByLabelText(/Title/)).toHaveAttribute('aria-required', 'true');
  });

  it('shows a default without writing it, and an emptied value removes its key', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    renderBlock(<Harness onValue={onValue} />);
    expect(screen.getByLabelText('Gap')).toHaveAttribute('placeholder', '4');
    expect(onValue).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText('Gap'), '8');
    expect(onValue).toHaveBeenLastCalledWith({ gap: 8 });
    await user.clear(screen.getByLabelText('Gap'));
    expect(onValue).toHaveBeenLastCalledWith({});
  });

  it('edits enums, booleans, nested objects and lists', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    renderBlock(<Harness onValue={onValue} />);
    await user.selectOptions(screen.getByLabelText('Size'), 'sm');
    await user.click(screen.getByLabelText('Open'));
    await user.type(screen.getByLabelText('Label'), 'x');
    await user.click(screen.getByRole('button', { name: 'Add Tags' }));
    await user.type(screen.getByLabelText('Tags 1'), 'y');
    expect(onValue).toHaveBeenLastCalledWith({ size: 'sm', open: true, nested: { label: 'x' }, tags: ['y'] });
    await user.click(screen.getByRole('button', { name: 'Remove Tags 1' }));
    expect(onValue).toHaveBeenLastCalledWith({ size: 'sm', open: true, nested: { label: 'x' } });
  });

  it('keeps JSON text that does not parse, with an error, and writes nothing', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    renderBlock(<Harness onValue={onValue} />);
    await user.type(screen.getByLabelText('Free'), '[[1');
    expect(screen.getByRole('alert')).toHaveTextContent('valid JSON');
    expect(onValue).not.toHaveBeenCalled();
  });

  it('shows errors at their pointers and lets a host wrap a field', () => {
    renderBlock(
      <Harness
        onValue={() => {}}
        errors={{ '/title': 'Too short' }}
        renderField={(field) => (
          <div key={field.name} data-testid={`wrapped${field.pointer.replaceAll('/', '-')}`}>
            {field.control}
          </div>
        )}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Too short');
    expect(screen.getByTestId('wrapped-nested-label')).toBeInTheDocument();
  });
});
