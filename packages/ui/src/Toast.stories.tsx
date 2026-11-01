import type { Story, StoryDefault } from '@ladle/react';
import { useEffect } from 'react';
import { Button } from './Button.tsx';
import { toast } from './Toast.tsx';

/**
 * Keyboard: toasts never take focus. ARIA: each toast is `role="status"` (polite) inside the
 * labelled notifications region the harness's `Toaster` renders.
 */
export default {
  title: 'ui/Toast',
  meta: { a11y: 'role=status toasts; never focused' },
} satisfies StoryDefault;

export const Shown: Story = () => {
  useEffect(() => {
    toast('Record deleted', 'success');
  }, []);
  return (
    <div className="p-4">
      <Button onClick={() => toast('Saved')}>Show a toast</Button>
    </div>
  );
};

export const Failure: Story = () => {
  useEffect(() => {
    toast('This collection is read-only', 'danger');
  }, []);
  return <div className="p-4" />;
};
