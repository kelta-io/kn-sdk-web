import type { Story, StoryDefault } from '@ladle/react';
import { Field, Input, Label, NativeSelect, Textarea } from './form.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Form',
  meta: { components: ['kn.field', 'kn.input', 'kn.label', 'kn.native-select', 'kn.textarea'] },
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
