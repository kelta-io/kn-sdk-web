import type { Story, StoryDefault } from '@ladle/react';
import { Button } from './Button.tsx';
import { Input } from './form.tsx';
import { Breadcrumb, Grid, Page, PageHeader, Section, Stack, Stepper, Toolbar } from './layout.tsx';

/**
 * PageHeader's title is the page's one `h1` (focusable by script, for route changes). Toolbar is a
 * labelled group. Stepper is a labelled `nav` with an ordered list and `aria-current="step"`.
 * Breadcrumb is a `nav` labelled "Breadcrumb" with `aria-current="page"` on the last item.
 */
export default {
  title: 'ui/Layout',
  meta: { a11y: 'one h1; labelled group toolbar; stepper and breadcrumb navs with aria-current' },
} satisfies StoryDefault;

export const PageWithHeader: Story = () => (
  <Page className="p-4">
    <PageHeader title="Collections" description="Every collection of this workspace." actions={<Button>New</Button>} />
    <Section title="Recent">
      <p className="m-0 text-sm">Nothing yet.</p>
    </Section>
  </Page>
);

export const StackAndGrid: Story = () => (
  <Stack className="p-4">
    <Stack direction="row" gap={2}>
      <Button variant="secondary">One</Button>
      <Button variant="secondary">Two</Button>
    </Stack>
    <Grid>
      {['A', 'B', 'C'].map((name) => (
        <div key={name} className="rounded-md border border-border p-3 text-sm">
          {name}
        </div>
      ))}
    </Grid>
  </Stack>
);

export const ToolbarWithFilters: Story = () => (
  <div className="p-4">
    <Toolbar label="Filters">
      <Input aria-label="Search" placeholder="Search" />
      <Button variant="secondary">Reset</Button>
    </Toolbar>
  </div>
);

export const StepperProgress: Story = () => (
  <div className="p-4">
    <Stepper
      steps={[{ label: 'Basics' }, { label: 'Fields' }, { label: 'Review' }]}
      current={2}
      circleTestIdPrefix="step-"
    />
  </div>
);

export const BreadcrumbTrail: Story = () => (
  <div className="p-4">
    <Breadcrumb items={[{ label: 'Setup', href: '#setup' }, { label: 'Collections' }]} />
  </div>
);
