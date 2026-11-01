import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Breadcrumb, Grid, Page, PageHeader, Section, Stack, Stepper, Toolbar } from './layout.tsx';

describe('layout', () => {
  it('gives the page one focusable h1', () => {
    render(
      <Page testId="page">
        <PageHeader title="Collections" titleTestId="title" actions={<button type="button">New</button>} />
        <Section title="Recent">x</Section>
      </Page>,
    );
    const heading = screen.getByRole('heading', { level: 1, name: 'Collections' });
    expect(heading).toHaveAttribute('tabindex', '-1');
    expect(heading).toHaveAttribute('data-testid', 'title');
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
  });

  it('groups the toolbar under its label and lays out stacks and grids', () => {
    render(
      <>
        <Toolbar label="Filters">
          <input aria-label="Search" />
        </Toolbar>
        <Stack direction="row" testId="stack" />
        <Grid testId="grid" />
      </>,
    );
    expect(screen.getByRole('group', { name: 'Filters' })).toContainElement(screen.getByLabelText('Search'));
    expect(screen.getByTestId('stack').className).toContain('flex-row');
    expect(screen.getByTestId('grid').className).toContain('grid');
  });

  it('marks the current step', () => {
    render(
      <Stepper
        steps={[{ label: 'Basics' }, { label: 'Fields' }, { label: 'Review' }]}
        current={2}
        circleTestIdPrefix="c-"
      />,
    );
    expect(screen.getByRole('navigation', { name: 'Progress' })).toBeInTheDocument();
    expect(screen.getByTestId('c-2')).toHaveAttribute('aria-current', 'step');
    expect(screen.getByTestId('c-1')).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('img', { name: 'done' })).toBeInTheDocument();
    expect(screen.getAllByRole('listitem')[1]).toHaveTextContent('Step 2 of 3, Fields');
  });

  it('marks the current page in the breadcrumb and navigates by callback', async () => {
    const onNavigate = vi.fn();
    render(<Breadcrumb items={[{ label: 'Setup', href: '/setup', onNavigate }, { label: 'Collections' }]} />);
    const nav = screen.getByRole('navigation', { name: 'Breadcrumb' });
    expect(within(nav).getByText('Collections')).toHaveAttribute('aria-current', 'page');
    await userEvent.click(within(nav).getByRole('link', { name: 'Setup' }));
    expect(onNavigate).toHaveBeenCalledOnce();
  });
});
