import { Button, cn, Icon, Section, TabsPanel, useT } from '@kn/ui';
import { type ReactNode, useContext, useLayoutEffect, useRef, useState } from 'react';
import { SectionTabs, sectionGrid, useHasContent } from './record-page.tsx';

export interface RecordSectionProps {
  readonly title?: string | undefined;
  /** 1 to 4; a phone shows one. */
  readonly columns?: number | undefined;
  /** The state until the user changes it. */
  readonly collapsed?: boolean | undefined;
  readonly children?: ReactNode;
  /** The tab's name in `kn.record-detail`'s `tabs` slot: the view node's id. */
  readonly name?: string | undefined;
  /** Where the browser keeps the collapse state: tenant, view and node id. Without it, nothing is kept. */
  readonly storageKey?: string | undefined;
  readonly testId?: string | undefined;
}

const STORAGE_PREFIX = 'kn.record-section:';

function storedCollapse(key: string | undefined): boolean | null {
  if (key === undefined) {
    return null;
  }
  try {
    const stored = window.localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    return stored === null ? null : stored === 'true';
  } catch {
    return null;
  }
}

function storeCollapse(key: string | undefined, collapsed: boolean): void {
  if (key === undefined) {
    return;
  }
  try {
    window.localStorage.setItem(`${STORAGE_PREFIX}${key}`, String(collapsed));
  } catch {
    // Blocked storage only loses the preference.
  }
}

/**
 * A titled part of a record page (spec p2/34 R5): a grid of `columns` for its children, under a
 * heading that collapses it. It shows nothing when no child shows, so a section of fields the
 * caller may not read leaves no empty heading. In `kn.record-detail`'s `tabs` slot it is a tab.
 */
export function RecordSection({
  title,
  columns = 2,
  collapsed = false,
  children,
  name,
  storageKey,
  testId = 'record-section',
}: RecordSectionProps): ReactNode {
  const t = useT();
  const register = useContext(SectionTabs);
  const tabName = register === null ? undefined : name;
  const grid = useRef<HTMLDivElement>(null);
  const shown = useHasContent(grid);
  const [closed, setClosed] = useState(() => storedCollapse(storageKey) ?? collapsed);

  useLayoutEffect(() => {
    if (register !== null && tabName !== undefined) {
      return register({ name: tabName, label: title ?? tabName });
    }
  }, [register, tabName, title]);

  const content = (
    <SectionTabs.Provider value={null}>
      <div ref={grid} className={sectionGrid(columns)}>
        {children}
      </div>
    </SectionTabs.Provider>
  );
  if (tabName !== undefined) {
    return <TabsPanel value={tabName}>{content}</TabsPanel>;
  }

  function toggle(): void {
    storeCollapse(storageKey, !closed);
    setClosed(!closed);
  }

  return (
    <div hidden={!shown}>
      <Section
        testId={testId}
        {...(title === undefined ? {} : { title })}
        {...(title === undefined
          ? {}
          : {
              actions: (
                <Button
                  variant="ghost"
                  size="icon"
                  aria-expanded={!closed}
                  aria-label={t(closed ? 'blocks.section.expand' : 'blocks.section.collapse', { section: title })}
                  onClick={toggle}
                >
                  <Icon name={closed ? 'chevron-right' : 'chevron-down'} />
                </Button>
              ),
            })}
      >
        <div hidden={closed} className={cn(closed && 'hidden')}>
          {content}
        </div>
      </Section>
    </div>
  );
}
