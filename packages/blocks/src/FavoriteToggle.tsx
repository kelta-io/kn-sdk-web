import { Button, Icon, toast, useT } from '@kn/ui';
import type { ReactNode } from 'react';
import { type RouteParams, useBlocks } from './context.tsx';
import { type FavoriteLink, hasFavorite, useFavorites } from './favorites.ts';

export interface FavoriteToggleProps {
  /** The route to favorite. Absent: the page the shell is on. */
  readonly route?: string | undefined;
  /** The route's parameters, exactly. */
  readonly params?: RouteParams | undefined;
  /** Called after the change was saved. */
  readonly onChange?: (() => void) | undefined;
  readonly testId?: string | undefined;
}

function Toggle({
  link,
  onChange,
  testId,
}: {
  readonly link: FavoriteLink;
  readonly onChange: FavoriteToggleProps['onChange'];
  readonly testId: string;
}): ReactNode {
  const t = useT();
  const favorites = useFavorites();
  const active = favorites.row !== null && hasFavorite(favorites.row.items, link);
  const label = t(active ? 'blocks.favorite.remove' : 'blocks.favorite.add');
  return (
    <Button
      variant="ghost"
      size="icon"
      testId={testId}
      aria-pressed={active}
      aria-label={label}
      title={label}
      disabled={!favorites.ready || favorites.pending}
      onClick={() => {
        favorites.toggle(link).then(
          () => onChange?.(),
          () => toast(t('blocks.favorite.failed'), 'danger'),
        );
      }}
    >
      <Icon name="star" {...(active ? { className: 'fill-current' } : {})} />
    </Button>
  );
}

/**
 * Adds a link to the caller's personal menu, or removes it (spec p2/22 → Favorites). The first one
 * creates the menu. It renders nothing when it has no route and the shell names no current page.
 */
export function FavoriteToggle({
  route,
  params,
  onChange,
  testId = 'favorite-toggle',
}: FavoriteToggleProps): ReactNode {
  const { navigation } = useBlocks();
  const link = route === undefined ? (navigation.current?.() ?? null) : { route, params };
  if (link === null) {
    return null;
  }
  return <Toggle link={link as FavoriteLink} onChange={onChange} testId={testId} />;
}
