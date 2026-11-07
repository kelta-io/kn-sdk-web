/** The view selector of a record list (spec p2/28 → View selector): shared views, then "My views". */
import { Button, Icon, Popover, useT } from '@kn/ui';
import { type KeyboardEvent, type ReactNode, useRef, useState } from 'react';
import type { ListView } from './views.ts';

export interface ViewSelectorProps {
  readonly shared: readonly ListView[];
  readonly personal: readonly ListView[];
  /** The view the list shows; null for none. */
  readonly current: ListView | null;
  /** A view, or null for the list without one. */
  readonly onSelect: (view: ListView | null) => void;
}

/**
 * A button that opens a listbox. Keyboard: Up and Down move between the views, Enter or Space
 * picks one, Escape closes. ARIA: `role="listbox"`, `role="option"` with `aria-selected`, a group
 * per kind.
 */
export function ViewSelector({ shared, personal, current, onSelect }: ViewSelectorProps): ReactNode {
  const t = useT();
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLDivElement | null>(null);
  function pick(view: ListView | null): void {
    setOpen(false);
    onSelect(view);
  }
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    const options = [...(list.current?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];
    const at = options.indexOf(document.activeElement as HTMLElement);
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const next = event.key === 'ArrowDown' ? Math.min(at + 1, options.length - 1) : Math.max(at - 1, 0);
      options[next]?.focus();
    }
  }
  const option = (view: ListView | null, label: string): ReactNode => {
    const selected = (current?.id ?? null) === (view?.id ?? null);
    return (
      <div
        key={view?.id ?? ''}
        role="option"
        tabIndex={selected ? 0 : -1}
        aria-selected={selected}
        data-testid={`view-option-${view?.id ?? 'none'}`}
        onClick={() => pick(view)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            pick(view);
          }
        }}
        className="flex cursor-default select-none items-center gap-2 rounded-sm px-2 py-1.5 text-sm outline-none hover:bg-accent focus:bg-accent aria-selected:font-medium"
      >
        <Icon name="check" className={selected ? 'size-3.5' : 'size-3.5 opacity-0'} />
        <span className="truncate">{label}</span>
        {view?.isDefault === true ? <Icon name="star" className="ml-auto size-3 text-muted-fg" /> : null}
      </div>
    );
  };
  return (
    <Popover
      open={open}
      onOpenChange={setOpen}
      className="w-72"
      trigger={
        <Button
          variant="secondary"
          size="sm"
          testId="view-selector"
          aria-haspopup="listbox"
          aria-label={t('blocks.views.selector', { view: current?.displayName ?? t('blocks.views.none') })}
        >
          <Icon name="layers" />
          <span className="max-w-48 truncate">{current?.displayName ?? t('blocks.views.none')}</span>
          <Icon name="chevron-down" />
        </Button>
      }
    >
      <div
        ref={list}
        role="listbox"
        aria-label={t('blocks.views.label')}
        onKeyDown={onKeyDown}
        className="flex max-h-96 flex-col gap-1 overflow-auto"
      >
        {option(null, t('blocks.views.none'))}
        {shared.length === 0 ? null : (
          // biome-ignore lint/a11y/useSemanticElements: a listbox's group of options
          <div role="group" aria-label={t('blocks.views.shared')}>
            <p aria-hidden className="m-0 px-2 py-1 text-muted-fg text-xs">
              {t('blocks.views.shared')}
            </p>
            {shared.map((view) => option(view, view.displayName))}
          </div>
        )}
        {personal.length === 0 ? null : (
          // biome-ignore lint/a11y/useSemanticElements: a listbox's group of options
          <div role="group" aria-label={t('blocks.views.mine')}>
            <p aria-hidden className="m-0 px-2 py-1 text-muted-fg text-xs">
              {t('blocks.views.mine')}
            </p>
            {personal.map((view) => option(view, view.displayName))}
          </div>
        )}
      </div>
    </Popover>
  );
}
