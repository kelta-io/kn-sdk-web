import { screen, within } from '@testing-library/react';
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

  it("field-names offers the context collection's fields", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    const schema: FormSchema = {
      type: 'object',
      properties: {
        fields: { type: 'array', title: 'Fields', items: { type: 'string' }, 'x-kn-widget': 'field-names' },
      },
    };
    const { server } = renderBlock(<Harness schema={schema} collection="tasks" onValue={onValue} />);
    const group = await screen.findByRole('group', { name: 'Fields' });
    expect(within(group).getByRole('checkbox', { name: 'Title' })).toBeInTheDocument();
    expect(within(group).getByRole('checkbox', { name: 'Estimate (hours)' })).toBeInTheDocument();
    expect(server.requests.map((request) => request.path)).toContain('/api/collection-definitions/tasks');
    await user.click(within(group).getByRole('checkbox', { name: 'Done' }));
    await user.click(within(group).getByRole('checkbox', { name: 'Title' }));
    expect(onValue).toHaveBeenLastCalledWith({ fields: ['title', 'done'] });
    await user.click(within(group).getByRole('checkbox', { name: 'Title' }));
    await user.click(within(group).getByRole('checkbox', { name: 'Done' }));
    expect(onValue).toHaveBeenLastCalledWith({});
  });

  it("field-map keys are the context collection's fields", async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    const schema: FormSchema = {
      type: 'object',
      properties: { attributes: { type: 'object', title: 'Attributes', 'x-kn-widget': 'field-map' } },
    };
    renderBlock(<Harness schema={schema} collection="tasks" onValue={onValue} />);
    const add = await screen.findByRole('combobox', { name: 'Add a field to Attributes' });
    const offered = within(add)
      .getAllByRole('option')
      .map((option) => option.getAttribute('value'))
      .filter((name) => name !== '');
    expect(offered).toEqual(['title', 'notes', 'estimate', 'budget', 'done', 'dueOn', 'remindAt', 'details', 'owner']);
    await user.selectOptions(add, 'title');
    await user.type(await screen.findByRole('textbox', { name: 'Title' }), 'x');
    await user.selectOptions(screen.getByRole('combobox', { name: 'Add a field to Attributes' }), 'done');
    await user.click(await screen.findByRole('checkbox', { name: 'Done' }));
    await user.selectOptions(screen.getByRole('combobox', { name: 'Add a field to Attributes' }), 'estimate');
    await user.type(await screen.findByRole('spinbutton', { name: 'Estimate (hours)' }), '3');
    expect(onValue).toHaveBeenLastCalledWith({ attributes: { title: 'x', done: true, estimate: 3 } });
    expect(
      within(screen.getByRole('combobox', { name: 'Add a field to Attributes' }))
        .getAllByRole('option')
        .map((option) => option.getAttribute('value')),
    ).not.toContain('title');
    await user.click(screen.getByRole('button', { name: 'Remove Title' }));
    await user.click(screen.getByRole('button', { name: 'Remove Done' }));
    await user.click(screen.getByRole('button', { name: 'Remove Estimate (hours)' }));
    expect(onValue).toHaveBeenLastCalledWith({});
  });

  it('x-kn-collection-from lists the fields of the collection its sibling names', async () => {
    const schema: FormSchema = {
      type: 'object',
      properties: {
        collection: { type: 'string', title: 'Collection' },
        attributes: {
          type: 'object',
          title: 'Attributes',
          'x-kn-widget': 'field-map',
          'x-kn-collection-from': 'collection',
        },
      },
    };
    const { server } = renderBlock(
      <Harness schema={schema} collection="tasks" initial={{ collection: 'people' }} onValue={() => {}} />,
    );
    const add = await screen.findByRole('combobox', { name: 'Add a field to Attributes' });
    expect(within(add).getByRole('option', { name: 'Name' })).toBeInTheDocument();
    expect(within(add).queryByRole('option', { name: 'Title' })).not.toBeInTheDocument();
    expect(server.requests.map((request) => request.path)).not.toContain('/api/collection-definitions/tasks');
  });

  it('a widget whose sibling names no plain collection is JSON text, and says why', async () => {
    const user = userEvent.setup();
    const onValue = vi.fn();
    const schema: FormSchema = {
      type: 'object',
      properties: {
        attributes: {
          type: 'object',
          title: 'Attributes',
          'x-kn-widget': 'field-map',
          'x-kn-collection-from': 'collection',
        },
      },
    };
    const { server } = renderBlock(
      <Harness schema={schema} collection="tasks" initial={{ 'collection.$': '$.input.target' }} onValue={onValue} />,
    );
    const box = screen.getByRole('textbox', { name: 'Attributes' });
    expect(box).toHaveAccessibleDescription(/No collection to list fields from/);
    await user.click(box);
    await user.paste('{"title":"x"}');
    expect(onValue).toHaveBeenLastCalledWith({ 'collection.$': '$.input.target', attributes: { title: 'x' } });
    expect(server.requests.some((request) => request.path.startsWith('/api/collection-definitions'))).toBe(false);
  });

  it('a collection whose definition cannot be read leaves field-names as JSON text', async () => {
    const schema: FormSchema = {
      type: 'object',
      properties: {
        fields: { type: 'array', title: 'Fields', items: { type: 'string' }, 'x-kn-widget': 'field-names' },
      },
    };
    renderBlock(<Harness schema={schema} collection="missing" initial={{ fields: ['a'] }} onValue={() => {}} />);
    const box = await screen.findByRole('textbox', { name: 'Fields' });
    expect(box).toHaveAccessibleDescription(/The fields of missing could not be read/);
    expect(box).toHaveValue(JSON.stringify(['a'], null, 2));
  });
});
