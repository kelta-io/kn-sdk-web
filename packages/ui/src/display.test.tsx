import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Avatar, Badge, Card, EmptyState, initialsOf, LiveRegion, Skeleton } from './display.tsx';

describe('display primitives', () => {
  it('shows initials behind an avatar named by the person', () => {
    expect(initialsOf('Sam Rivera')).toBe('SR');
    expect(initialsOf('alex@example.com')).toBe('AE');
    expect(initialsOf('  ')).toBe('');
    render(<Avatar name="Sam Rivera" />);
    expect(screen.getByRole('img', { name: 'Sam Rivera' })).toHaveTextContent('SR');
  });

  it('renders a card, a badge and a decorative skeleton', () => {
    render(
      <>
        <Card testId="card">Body</Card>
        <Badge tone="success" testId="badge">
          Active
        </Badge>
        <Skeleton testId="skeleton" />
      </>,
    );
    expect(screen.getByTestId('card')).toHaveTextContent('Body');
    expect(screen.getByTestId('badge').className).toContain('text-success');
    expect(screen.getByTestId('skeleton')).toHaveAttribute('aria-hidden', 'true');
  });

  it('has empty-state as its default test id', () => {
    render(<EmptyState title="No records yet" description="Add one" />);
    expect(screen.getByTestId('empty-state')).toHaveTextContent('No records yetAdd one');
  });

  it('announces politely or assertively', () => {
    render(
      <>
        <LiveRegion message="3 results" />
        <LiveRegion message="Failed" politeness="assertive" />
      </>,
    );
    expect(screen.getByRole('status')).toHaveTextContent('3 results');
    expect(screen.getByRole('alert')).toHaveTextContent('Failed');
  });
});
