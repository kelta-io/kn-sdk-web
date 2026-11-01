import type { Story, StoryDefault } from '@ladle/react';
import { Button } from './Button.tsx';
import { Avatar, Badge, Card, EmptyState, LiveRegion, Skeleton } from './display.tsx';

/**
 * Keyboard: none of these take focus (an EmptyState's action is a button). ARIA: Card is a plain
 * region of content; Badge and Avatar are text (Avatar's initials are hidden behind its name);
 * Skeleton is decorative (the busy region carries `aria-busy`); LiveRegion is `role="status"`.
 */
export default {
  title: 'ui/Display',
  meta: { a11y: 'plain content; decorative skeleton; status live region' },
} satisfies StoryDefault;

export const CardDefault: Story = () => (
  <div className="p-4">
    <Card className="max-w-sm">
      <h2 className="m-0 font-semibold text-lg">Tasks</h2>
      <p className="m-0 text-muted-fg text-sm">12 records</p>
    </Card>
  </div>
);

export const Badges: Story = () => (
  <div className="flex gap-2 p-4">
    <Badge>Draft</Badge>
    <Badge tone="primary">New</Badge>
    <Badge tone="success">Active</Badge>
    <Badge tone="warning">Pending</Badge>
    <Badge tone="danger">Failed</Badge>
  </div>
);

export const Avatars: Story = () => (
  <div className="flex gap-2 p-4">
    <Avatar name="Sam Rivera" />
    <Avatar name="alex@example.com" />
  </div>
);

export const Loading: Story = () => (
  <div aria-busy="true" className="flex flex-col gap-2 p-4">
    <Skeleton className="h-8 w-48" />
    <Skeleton className="h-24 w-full" />
  </div>
);

export const Empty: Story = () => (
  <div className="p-4">
    <EmptyState title="No records yet" description="Records you add show here." action={<Button>New</Button>} />
  </div>
);

export const Announcement: Story = () => (
  <div className="p-4">
    <p className="m-0 text-sm">A screen reader hears "3 results" without seeing it.</p>
    <LiveRegion message="3 results" />
  </div>
);
