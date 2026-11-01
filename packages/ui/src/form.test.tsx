import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Field, Input, Label, NativeSelect, Textarea } from './form.tsx';

describe('form controls', () => {
  it('labels a control and says required in text', () => {
    render(
      <>
        <Label htmlFor="a" required>
          Name
        </Label>
        <Input id="a" testId="name" />
      </>,
    );
    expect(screen.getByLabelText(/Name/)).toBe(screen.getByTestId('name'));
    expect(screen.getByText('(required)')).toBeInTheDocument();
  });

  it('ties the description and the error to the control', () => {
    render(
      <Field id="email" label="Email" description="Where links go" error="Not an email" required>
        {(aria) => <Input {...aria} />}
      </Field>,
    );
    const input = screen.getByRole('textbox', { name: /Email/ });
    expect(input).toHaveAccessibleDescription('Where links go Not an email');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-required', 'true');
    expect(screen.getByRole('alert')).toHaveTextContent('Not an email');
    expect(document.getElementById('email-label')).toHaveTextContent('Email');
  });

  it('leaves out aria-describedby when there is nothing to describe', () => {
    render(
      <Field id="plain" label="Plain">
        {(aria) => <Input {...aria} />}
      </Field>,
    );
    expect(screen.getByRole('textbox', { name: 'Plain' })).not.toHaveAttribute('aria-describedby');
  });

  it('renders a textarea and a native select with test ids', () => {
    render(
      <>
        <Textarea aria-label="Notes" testId="notes" />
        <NativeSelect aria-label="Status" testId="status" defaultValue="b">
          <option value="a">A</option>
          <option value="b">B</option>
        </NativeSelect>
      </>,
    );
    expect(screen.getByTestId('notes').tagName).toBe('TEXTAREA');
    expect(screen.getByRole('combobox', { name: 'Status' })).toHaveValue('b');
  });
});
