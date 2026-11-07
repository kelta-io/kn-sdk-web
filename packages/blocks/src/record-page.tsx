import type { CollectionSchema, CollectionSchemaField, JsonApiResource } from '@kn/sdk';
import { createContext, type ReactNode, type RefObject, useContext, useLayoutEffect, useMemo, useState } from 'react';
import type { RouteNames, RouteParams } from './context.tsx';
import type { ReferenceLabels } from './hooks.ts';

/** An item of "More actions" that a slot assignment adds: a route to open, nothing else. */
export interface RecordSlotAction {
  readonly key: string;
  readonly label: string;
  readonly icon?: string | undefined;
  /** The route it opens; without one (a component this build lacks) the item is disabled. */
  readonly route?: string | undefined;
  readonly params?: RouteParams | undefined;
}

/** A tab that a slot assignment adds after the page's own tabs. */
export interface RecordSlotTab {
  /** The `?tab=<name>` value. */
  readonly name: string;
  readonly label: string;
  readonly content: ReactNode;
}

export interface RecordPageProviderProps {
  /** The sibling routes of the page's blocks, when a view names none. */
  readonly routes?: RouteNames | undefined;
  /** The route's record action keys, when a view names none. */
  readonly actions?: readonly string[] | undefined;
  /** `detail.actions` items, after the record actions. */
  readonly slotActions?: readonly RecordSlotAction[] | undefined;
  /** `detail.tab` items, after the view's own tabs. */
  readonly tabs?: readonly RecordSlotTab[] | undefined;
  /** The open tab (`?tab=`); without it the block keeps its own. */
  readonly tab?: string | undefined;
  readonly onTabChange?: ((name: string) => void) | undefined;
  /** `detail.rail` items, after the view's own rail. */
  readonly rail?: ReactNode;
  /** `list.toolbar` items. */
  readonly toolbar?: ReactNode;
  /** `form.section` items, after the form's fields. */
  readonly sections?: ReactNode;
  readonly children: ReactNode;
}

type RecordPageValue = Omit<RecordPageProviderProps, 'children'>;

const NO_PAGE: RecordPageValue = {};
const RecordPage = createContext<RecordPageValue>(NO_PAGE);

/**
 * What a host route gives the record blocks under it (spec p2/34 R19–R21): its route names and
 * record actions, and the slot items of its area. A block reads them from here, whether the
 * shell's default page or an assigned view renders it.
 */
export function RecordPageProvider({
  routes,
  actions,
  slotActions,
  tabs,
  tab,
  onTabChange,
  rail,
  toolbar,
  sections,
  children,
}: RecordPageProviderProps): ReactNode {
  const value = useMemo(
    () => ({ routes, actions, slotActions, tabs, tab, onTabChange, rail, toolbar, sections }),
    [routes, actions, slotActions, tabs, tab, onTabChange, rail, toolbar, sections],
  );
  return <RecordPage.Provider value={value}>{children}</RecordPage.Provider>;
}

export function useRecordPage(): RecordPageValue {
  return useContext(RecordPage);
}

/** Below a record block: the routes stay, the slot items do not, so a slot's view cannot nest itself. */
export function RecordPageChildren({ children }: { readonly children: ReactNode }): ReactNode {
  const { routes } = useRecordPage();
  const value = useMemo(() => ({ routes }), [routes]);
  return <RecordPage.Provider value={value}>{children}</RecordPage.Provider>;
}

/** The record `kn.record-detail` read, for the blocks in its slots (spec p2/34 R4): no second read. */
export interface RecordContextValue {
  readonly collection: string;
  readonly schema: CollectionSchema;
  readonly record: JsonApiResource;
  readonly etag: string | null;
  readonly reload: () => Promise<void>;
  readonly canEdit: boolean;
  /** Every field the caller may see. */
  readonly fields: readonly CollectionSchemaField[];
  readonly references: ReferenceLabels;
  readonly routes: Partial<RouteNames>;
}

export const RecordContext = createContext<RecordContextValue | null>(null);

/** What `kn.record-form` gives the controls in its slots (spec p2/34 R11). */
export interface RecordFormContextValue {
  readonly schema: CollectionSchema;
  /** Every field the caller may see. */
  readonly visible: readonly CollectionSchemaField[];
  /** The fields the caller may change here. */
  readonly editable: readonly CollectionSchemaField[];
  /** The record being edited; null on create. */
  readonly record: JsonApiResource | null;
  /** The control of an editable field; `field` may carry a view's label, help or `required`. */
  readonly control: (field: CollectionSchemaField) => ReactNode;
}

export const RecordFormContext = createContext<RecordFormContextValue | null>(null);

/** One of the view's own tabs: each `kn.record-section` of `kn.record-detail`'s `tabs` slot. */
export interface SectionTab {
  readonly name: string;
  readonly label: string;
}

/** Takes a section as a tab; returns its removal. Null outside the `tabs` slot. */
export type SectionTabRegister = (tab: SectionTab) => () => void;

export const SectionTabs = createContext<SectionTabRegister | null>(null);

/** Literal classes: Tailwind reads these from the source. */
const SECTION_GRID: Readonly<Record<number, string>> = {
  1: 'grid grid-cols-1 gap-3',
  2: 'grid grid-cols-1 gap-3 sm:grid-cols-2',
  3: 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4',
};

const SPAN: Readonly<Record<number, string>> = {
  1: '',
  2: 'sm:col-span-2',
  3: 'sm:col-span-2 lg:col-span-3',
  4: 'sm:col-span-2 lg:col-span-4',
};

export function sectionGrid(columns: number): string {
  return SECTION_GRID[columns] ?? SECTION_GRID[2] ?? '';
}

export function spanClass(span: number | undefined): string {
  return SPAN[span ?? 1] ?? '';
}

/** Text, or an element that is neither `hidden` nor only a view node's `contents` wrapper. */
function hasContent(root: Element): boolean {
  for (const child of root.childNodes) {
    if (child.nodeType === Node.TEXT_NODE && (child.textContent ?? '').trim() !== '') {
      return true;
    }
    if (child instanceof Element && !child.hasAttribute('hidden')) {
      if (!child.classList.contains('contents') || hasContent(child)) {
        return true;
      }
    }
  }
  return false;
}

/**
 * Whether anything shows under `ref`. A child decides for itself (a field the caller may not read
 * renders nothing, a related list loads later), so the answer comes from the tree it rendered.
 */
export function useHasContent(ref: RefObject<HTMLElement | null>): boolean {
  const [found, setFound] = useState(false);
  useLayoutEffect(() => {
    const root = ref.current;
    if (root === null) {
      return;
    }
    const update = (): void => setFound(hasContent(root));
    update();
    const observer = new MutationObserver(update);
    observer.observe(root, { childList: true, subtree: true, characterData: true, attributeFilter: ['hidden'] });
    return () => observer.disconnect();
  }, [ref]);
  return found;
}
