import type { Story, StoryDefault } from '@ladle/react';
import { useEffect } from 'react';
import { Button } from './Button.tsx';
import { toast } from './Toast.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Toast',
  meta: { components: ['kn.toaster'] },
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
