import type { Story, StoryDefault } from '@ladle/react';
import { Field, Input, Label, NativeSelect, Textarea } from './form.tsx';

/**
 * Keyboard: native controls. ARIA: every control has a visible `label`; `Field` ties the
 * description and the error with `aria-describedby`, marks errors with `aria-invalid` and says
 * "required" in text.
 */
export default {
  title: 'ui/Form',
  meta: { a11y: 'visible labels; aria-describedby description and error; aria-invalid; required in text' },
} satisfies StoryDefault;

export const TextInput: Story = () => (
  <div className="flex max-w-sm flex-col gap-1.5 p-4">
    <Label htmlFor="s-name">Name</Label>
    <Input id="s-name" placeholder="A name" />
  </div>
);

export const DisabledInput: Story = () => (
  <div className="flex max-w-sm flex-col gap-1.5 p-4">
    <Label htmlFor="s-locked">Locked</Label>
    <Input id="s-locked" value="Cannot change" disabled readOnly />
  </div>
);

export const TextArea: Story = () => (
  <div className="flex max-w-sm flex-col gap-1.5 p-4">
    <Label htmlFor="s-notes">Notes</Label>
    <Textarea id="s-notes" rows={4} />
  </div>
);

export const Select: Story = () => (
  <div className="flex max-w-sm flex-col gap-1.5 p-4">
    <Label htmlFor="s-status">Status</Label>
    <NativeSelect id="s-status" defaultValue="active">
      <option value="all">All</option>
      <option value="active">Active</option>
      <option value="inactive">Inactive</option>
    </NativeSelect>
  </div>
);

export const FieldWithDescription: Story = () => (
  <div className="max-w-sm p-4">
    <Field id="s-email" label="Email" description="Where sign-in links go" required>
      {(aria) => <Input {...aria} type="email" />}
    </Field>
  </div>
);

export const FieldWithError: Story = () => (
  <div className="max-w-sm p-4">
    <Field id="s-title" label="Title" error="Title is required" required>
      {(aria) => <Input {...aria} />}
    </Field>
  </div>
);
