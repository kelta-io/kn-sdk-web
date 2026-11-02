import type { Story, StoryDefault } from '@ladle/react';
import { Button } from './Button.tsx';
import { Avatar, Badge, Card, EmptyState, LiveRegion, Skeleton } from './display.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'ui/Display',
  meta: { components: ['kn.avatar', 'kn.badge', 'kn.card', 'kn.empty-state', 'kn.live-region', 'kn.skeleton'] },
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
