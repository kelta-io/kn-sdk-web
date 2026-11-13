/**
 * The compiled component registry (spec p2/29 R7): a node reaches code only through this table.
 * `compiled.json` is generated from the descriptors with the placement `view`; the implementations
 * are ordinary imports. Metadata names a key and nothing else: no URL, no module, no dynamic import.
 */
import {
  Button,
  type ButtonProps,
  Grid,
  Page,
  PageHeader,
  Section,
  Stack,
  type StackProps,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@kn/ui';
import type { ComponentType, ReactNode } from 'react';
import { ActionButton, type ActionButtonProps } from '../ActionButton.tsx';
import type { RouteNames } from '../context.tsx';
import { FavoriteToggle } from '../FavoriteToggle.tsx';
import { MenuTree } from '../MenuTree.tsx';
import { ModuleRouteButton, type ModuleRouteButtonProps } from '../module-route-button/ModuleRouteButton.tsx';
import { RecordControl, type RecordControlProps } from '../RecordControl.tsx';
import { RecordDetail } from '../RecordDetail.tsx';
import { RecordField, type RecordFieldProps } from '../RecordField.tsx';
import { type FieldControlOptions, RecordForm, type RecordFormControls } from '../RecordForm.tsx';
import { RecordHeader, type RecordHeaderProps } from '../RecordHeader.tsx';
import { RecordList, type RecordListProps } from '../RecordList.tsx';
import { RecordSection, type RecordSectionProps } from '../RecordSection.tsx';
import { RelatedList, type RelatedListProps } from '../RelatedList.tsx';
import type { ViewComponentContract } from './check.ts';
import compiled from './compiled.json' with { type: 'json' };
import type { ValueSchema } from './values.ts';

/** Where a table part may stand. Anything else in a table gets the cells it needs (`Fit`). */
export type TableRole = 'section' | 'row' | 'cell';
/** What a table part expects of its children. */
export type TableContext = 'table' | 'rows' | 'cells' | null;

export interface ViewComponentProps {
  /** The node's `view-node-<id>`; a table part carries it itself, since no wrapper fits a table. */
  readonly testId: string;
  /** The node's id. */
  readonly nodeId: string;
  /** Tenant, view and node id, for what a browser keeps per node. */
  readonly storageKey: string;
  /** Resolved and checked against the component's schema. */
  readonly props: Readonly<Record<string, unknown>>;
  /** The rendered children of each slot the node fills. */
  readonly slots: Readonly<Record<string, ReactNode>>;
  /** Handlers of the events the node wires. */
  readonly on: Readonly<Record<string, () => void>>;
  /** An action of this node is running: a second activation does nothing. */
  readonly pending: boolean;
  readonly form: RecordFormControls;
}

export interface ViewRegistryEntry extends ViewComponentContract {
  /** `setup`: the code ships in the setup bundle, and resolves only under a setup route (spec p2/41). */
  readonly bundle: 'setup' | null;
  readonly role?: TableRole;
  readonly children?: TableContext;
  readonly Component: ComponentType<ViewComponentProps>;
}

export type ViewRegistry = ReadonlyMap<string, ViewRegistryEntry>;

const as = <T,>(value: unknown): T => value as T;

const IMPLEMENTATIONS: Readonly<
  Record<string, Pick<ViewRegistryEntry, 'Component'> & Partial<Pick<ViewRegistryEntry, 'role' | 'children'>>>
> = {
  'kn.page': { Component: ({ slots }) => <Page>{slots.children}</Page> },
  'kn.page-header': {
    Component: ({ props, slots }) => (
      <PageHeader
        title={as<string>(props.title)}
        {...(props.titleTestId === undefined ? {} : { titleTestId: as<string>(props.titleTestId) })}
        {...(slots.actions === undefined ? {} : { actions: slots.actions })}
        {...(slots.description === undefined ? {} : { description: slots.description })}
      />
    ),
  },
  'kn.section': {
    Component: ({ props, slots }) => (
      <Section
        {...(props.title === undefined ? {} : { title: as<string>(props.title) })}
        {...(slots.actions === undefined ? {} : { actions: slots.actions })}
      >
        {slots.children}
      </Section>
    ),
  },
  'kn.grid': { Component: ({ slots }) => <Grid>{slots.children}</Grid> },
  'kn.stack': {
    Component: ({ props, slots }) => (
      <Stack
        {...(props.direction === undefined ? {} : { direction: as<StackProps['direction'] & string>(props.direction) })}
        {...(props.gap === undefined ? {} : { gap: as<NonNullable<StackProps['gap']>>(props.gap) })}
      >
        {slots.children}
      </Stack>
    ),
  },
  'kn.table': { children: 'table', Component: ({ slots }) => <Table>{slots.children}</Table> },
  'kn.table-head': {
    role: 'section',
    children: 'rows',
    Component: ({ testId, slots }) => <TableHead data-testid={testId}>{slots.children}</TableHead>,
  },
  'kn.table-body': {
    role: 'section',
    children: 'rows',
    Component: ({ testId, slots }) => <TableBody data-testid={testId}>{slots.children}</TableBody>,
  },
  'kn.table-row': {
    role: 'row',
    children: 'cells',
    Component: ({ testId, slots }) => <TableRow testId={testId}>{slots.children}</TableRow>,
  },
  'kn.table-cell': {
    role: 'cell',
    Component: ({ testId, slots }) => <TableCell data-testid={testId}>{slots.children}</TableCell>,
  },
  'kn.table-header-cell': {
    role: 'cell',
    Component: ({ testId, slots }) => <TableHeaderCell testId={testId}>{slots.children}</TableHeaderCell>,
  },
  'kn.button': {
    Component: ({ props, slots, on, pending }) => (
      <Button
        {...(props.variant === undefined ? {} : { variant: as<ButtonProps['variant']>(props.variant) })}
        {...(props.size === undefined ? {} : { size: as<ButtonProps['size']>(props.size) })}
        disabled={props.disabled === true || pending}
        {...(on.click === undefined ? {} : { onClick: on.click })}
      >
        {slots.children}
      </Button>
    ),
  },
  'kn.favorite-toggle': {
    Component: ({ props, on }) => (
      <FavoriteToggle
        route={as<string | undefined>(props.route)}
        params={as<Readonly<Record<string, string>> | undefined>(props.params)}
        onChange={on.change}
      />
    ),
  },
  'kn.menu-tree': { Component: ({ props, on }) => <MenuTree id={as<string>(props.id)} onSaved={on.saved} /> },
  'kn.record-list': { Component: ({ props }) => <RecordList {...as<RecordListProps>(props)} /> },
  'kn.record-detail': {
    Component: ({ props, slots }) => (
      <RecordDetail
        collection={as<string>(props.collection)}
        id={as<string>(props.id)}
        routes={as<RouteNames | undefined>(props.routes)}
        actions={as<readonly string[] | undefined>(props.actions)}
        header={slots.header}
        body={slots.body}
        tabs={slots.tabs}
        rail={slots.rail}
      />
    ),
  },
  'kn.record-form': {
    Component: ({ props, slots, form }) => (
      <RecordForm
        collection={as<string>(props.collection)}
        id={as<string | undefined>(props.id)}
        routes={as<RouteNames | undefined>(props.routes)}
        fieldControls={as<FieldControlOptions | undefined>(props.fieldControls)}
        controls={form}
        sections={slots.sections}
      />
    ),
  },
  'kn.record-section': {
    Component: ({ props, slots, nodeId, storageKey }) => (
      <RecordSection {...as<RecordSectionProps>(props)} name={nodeId} storageKey={storageKey}>
        {slots.children}
      </RecordSection>
    ),
  },
  'kn.record-field': { Component: ({ props }) => <RecordField {...as<RecordFieldProps>(props)} /> },
  'kn.record-control': { Component: ({ props }) => <RecordControl {...as<RecordControlProps>(props)} /> },
  'kn.record-header': { Component: ({ props }) => <RecordHeader {...as<RecordHeaderProps>(props)} /> },
  'kn.related-list': { Component: ({ props }) => <RelatedList {...as<RelatedListProps>(props)} /> },
  'kn.action-button': { Component: ({ props }) => <ActionButton {...as<ActionButtonProps>(props)} /> },
  'kn.module-route-button': {
    Component: ({ props }) => <ModuleRouteButton {...as<ModuleRouteButtonProps>(props)} />,
  },
};

interface CompiledEntry {
  readonly key: string;
  readonly version: string;
  readonly bundle: 'setup' | null;
  readonly props: ValueSchema;
  readonly slots: readonly { readonly name: string; readonly multiple: boolean }[];
  readonly events: readonly string[];
}

const COMPILED = compiled as unknown as readonly CompiledEntry[];

/** The compiled keys. A test holds each one to an implementation. */
export const VIEW_COMPONENT_KEYS: readonly string[] = COMPILED.map((entry) => entry.key);

/** The table of this build, plus entries a host compiles in (the setup bundle's blocks). */
export function createViewRegistry(extra: readonly ViewRegistryEntry[] = []): ViewRegistry {
  const entries: ViewRegistryEntry[] = [];
  for (const entry of COMPILED) {
    const implementation = IMPLEMENTATIONS[entry.key];
    if (implementation !== undefined) {
      entries.push({ ...entry, ...implementation });
    }
  }
  return new Map([...entries, ...extra].map((entry) => [entry.key, entry]));
}
