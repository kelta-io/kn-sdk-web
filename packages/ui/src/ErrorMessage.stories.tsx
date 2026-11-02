import type { Story, StoryDefault } from '@ladle/react';
import { ErrorMessage } from './ErrorMessage.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/ErrorMessage',
  meta: { components: ['kn.error-message'] },
} satisfies StoryDefault;

export const Default: Story = () => (
  <div className="max-w-lg p-4">
    <ErrorMessage title="Something went wrong" detail="The record could not be loaded." onRetry={() => {}} />
  </div>
);

export const WithRequestId: Story = () => (
  <div className="max-w-lg p-4">
    <ErrorMessage
      title="Something went wrong"
      detail="Internal Server Error"
      requestId="0190a000-0000-7000-8000-000000000042"
      onRetry={() => {}}
    />
  </div>
);

export const WithoutRetry: Story = () => (
  <div className="max-w-lg p-4">
    <ErrorMessage title="The service is busy. Try again." />
  </div>
);
