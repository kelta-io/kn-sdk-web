import { isApiError, type JsonApiResource, type UiMenuItems, type UiMenuItemsItem } from '@kn/sdk';
import { useRecord, useRecords, useUpdateRecord } from '@kn/sdk/react';
import { Button, Icon, Input, NativeSelect, Skeleton, Stack, toast, useT } from '@kn/ui';
import { type ReactNode, useMemo, useState } from 'react';
import { BlockError } from './BlockError.tsx';
import {
  ACTIONS,
  canIndent,
  collectionParams,
  errorPlace,
  type ItemKind,
  type ItemPath,
  indent,
  itemAt,
  kindOf,
  move,
  newItem,
  outdent,
  removeAt,
  replaceAt,
  routeParams,
  SOURCES,
} from './menuTree.ts';

export interface MenuTreeProps {
  /** The `ui-menus` row to edit. */
  readonly id: string;
  /** Called after a save. */
  readonly onSaved?: (() => void) | undefined;
  readonly testId?: string | undefined;
}

const KINDS: readonly ItemKind[] = ['link', 'group', 'source', 'action'];
const PAGE = { number: 1, size: 200 } as const;

type Errors = Readonly<Record<string, readonly string[]>>;

interface Catalog {
  readonly routes: readonly JsonApiResource[];
  readonly collections: readonly JsonApiResource[];
  readonly components: ReadonlyMap<string, { readonly propsSchema?: unknown }>;
}

function errorsOf(error: unknown): Errors {
  if (!isApiError(error)) {
    return {};
  }
  const errors: Record<string, string[]> = {};
  for (const entry of error.errors) {
    const place = errorPlace(entry.source?.pointer) ?? '';
    errors[place] = [...(errors[place] ?? []), entry.detail ?? entry.title ?? ''];
  }
  return errors;
}

function RouteFields({
  item,
  catalog,
  testId,
  onChange,
}: {
  readonly item: UiMenuItemsItem;
  readonly catalog: Catalog;
  readonly testId: string;
  readonly onChange: (item: UiMenuItemsItem) => void;
}): ReactNode {
  const t = useT();
  const row = catalog.routes.find((route) => route.attributes?.name === item.route);
  const names = routeParams(String(row?.attributes?.path ?? ''));
  const bound =
    row === undefined ? new Set<string>() : collectionParams({ target: row.attributes?.target }, catalog.components);
  const setParam = (name: string, value: string) => onChange({ ...item, params: { ...item.params, [name]: value } });
  return (
    <>
      <NativeSelect
        aria-label={t('blocks.menu.route')}
        testId={`${testId}-route`}
        value={item.route ?? ''}
        onChange={(event) => {
          const { params: _dropped, ...rest } = item;
          onChange({ ...rest, route: event.target.value });
        }}
      >
        <option value="">{t('blocks.menu.choose')}</option>
        {catalog.routes.map((route) => (
          <option key={route.id} value={String(route.attributes?.name)}>
            {String(route.attributes?.title ?? route.attributes?.name)}
          </option>
        ))}
      </NativeSelect>
      {names.map((name) =>
        bound.has(name) ? (
          <NativeSelect
            key={name}
            aria-label={name}
            testId={`${testId}-param-${name}`}
            value={item.params?.[name] ?? ''}
            onChange={(event) => setParam(name, event.target.value)}
          >
            <option value="">{t('blocks.menu.choose')}</option>
            {catalog.collections.map((collection) => (
              <option key={collection.id} value={String(collection.attributes?.name)}>
                {String(collection.attributes?.displayName ?? collection.attributes?.name)}
              </option>
            ))}
          </NativeSelect>
        ) : (
          <Input
            key={name}
            aria-label={name}
            testId={`${testId}-param-${name}`}
            value={item.params?.[name] ?? ''}
            onChange={(event) => setParam(name, event.target.value)}
          />
        ),
      )}
    </>
  );
}

function Row({
  items,
  path,
  catalog,
  errors,
  onChange,
  root,
}: {
  readonly items: UiMenuItems;
  readonly path: ItemPath;
  readonly catalog: Catalog;
  readonly errors: Errors;
  readonly onChange: (items: UiMenuItems) => void;
  readonly root: string;
}): ReactNode {
  const t = useT();
  const item = itemAt(items, path);
  if (item === undefined) {
    return null;
  }
  const kind = kindOf(item);
  const testId = `${root}-item-${item.key}`;
  const put = (next: UiMenuItemsItem) => onChange(replaceAt(items, path, next));
  const button = (name: string, icon: string, label: string, disabled: boolean, run: () => UiMenuItems): ReactNode => (
    <Button
      variant="ghost"
      size="icon"
      testId={`${testId}-${name}`}
      aria-label={t(label)}
      title={t(label)}
      disabled={disabled}
      onClick={() => onChange(run())}
    >
      <Icon name={icon} />
    </Button>
  );
  const messages = errors[path.join('.')] ?? [];
  const last = path.length === 1 ? items.length - 1 : (items[path[0]]?.children?.length ?? 0) - 1;
  const index = path[path.length - 1] as number;
  return (
    <li data-testid={testId} className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        <NativeSelect
          aria-label={t('blocks.menu.kind')}
          testId={`${testId}-kind`}
          value={kind}
          onChange={(event) => put(newItem(items, event.target.value as ItemKind, item.key))}
        >
          {KINDS.map((option) => (
            <option key={option} value={option}>
              {t(`blocks.menu.kind.${option}`)}
            </option>
          ))}
        </NativeSelect>
        {kind === 'source' ? null : (
          <Input
            aria-label={t('blocks.menu.label')}
            testId={`${testId}-label`}
            value={item.label ?? ''}
            onChange={(event) => {
              const { label: _dropped, ...rest } = item;
              put(event.target.value === '' ? rest : { ...rest, label: event.target.value });
            }}
          />
        )}
        {kind === 'link' ? <RouteFields item={item} catalog={catalog} testId={testId} onChange={put} /> : null}
        {kind === 'source' ? (
          <NativeSelect
            aria-label={t('blocks.menu.source')}
            testId={`${testId}-source`}
            value={item.source ?? ''}
            onChange={(event) => put({ ...item, source: event.target.value as (typeof SOURCES)[number] })}
          >
            {SOURCES.map((source) => (
              <option key={source} value={source}>
                {t(`blocks.menu.source.${source}`)}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        {kind === 'action' ? (
          <NativeSelect
            aria-label={t('blocks.menu.action')}
            testId={`${testId}-action`}
            value={item.action ?? ''}
            onChange={(event) => put({ ...item, action: event.target.value as (typeof ACTIONS)[number] })}
          >
            {ACTIONS.map((action) => (
              <option key={action} value={action}>
                {t(`blocks.menu.action.${action}`)}
              </option>
            ))}
          </NativeSelect>
        ) : null}
        {button('up', 'arrow-up', 'blocks.menu.up', index === 0, () => move(items, path, -1))}
        {button('down', 'arrow-down', 'blocks.menu.down', index === last, () => move(items, path, 1))}
        {button('indent', 'chevron-right', 'blocks.menu.indent', !canIndent(items, path), () => indent(items, path))}
        {button('outdent', 'chevron-left', 'blocks.menu.outdent', path.length === 1, () => outdent(items, path))}
        {button('remove', 'trash', 'blocks.menu.remove', false, () => removeAt(items, path))}
      </div>
      {messages.map((message) => (
        <p key={message} role="alert" data-testid={`${testId}-error`} className="text-danger text-sm">
          {message}
        </p>
      ))}
      {kind === 'group' ? (
        <ul className="ml-6 flex flex-col gap-2">
          {(item.children ?? []).map((child, at) => (
            <Row
              key={child.key}
              items={items}
              path={[path[0], at]}
              catalog={catalog}
              errors={errors}
              onChange={onChange}
              root={root}
            />
          ))}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * Edits one menu's `items` by keyboard (spec p2/22 → Editor): add, rename, indent, outdent, move,
 * with a route picker, an input per route parameter and a collection picker for a bound one. It
 * reads and writes `/api/ui-menus` like any record, and shows each refusal at its item.
 */
export function MenuTree({ id, onSaved, testId = 'menu-tree' }: MenuTreeProps): ReactNode {
  const t = useT();
  const menu = useRecord('ui-menus', id);
  const routes = useRecords('ui-routes', { page: PAGE, sort: ['name'] });
  const collections = useRecords('collections', { page: PAGE, sort: ['name'] });
  const components = useRecords('components', { page: PAGE });
  const save = useUpdateRecord('ui-menus');
  const [draft, setDraft] = useState<UiMenuItems | null>(null);
  const [errors, setErrors] = useState<Errors>({});

  const catalog = useMemo<Catalog>(() => {
    const rows = (components.data?.data ?? []) as unknown as readonly JsonApiResource[];
    return {
      routes: (routes.data?.data ?? []) as unknown as readonly JsonApiResource[],
      collections: (collections.data?.data ?? []) as unknown as readonly JsonApiResource[],
      components: new Map(
        rows.map((row) => [String(row.attributes?.key), { propsSchema: row.attributes?.propsSchema }] as const),
      ),
    };
  }, [routes.data, collections.data, components.data]);

  if (menu.isError) {
    return <BlockError error={menu.error} onRetry={() => void menu.refetch()} what="record" />;
  }
  if (menu.data === undefined) {
    return <Skeleton testId={`${testId}-loading`} className="h-40 w-full" />;
  }
  const items = draft ?? (menu.data.record.attributes as { items?: UiMenuItems }).items ?? [];
  const summary = errors[''] ?? [];
  return (
    <Stack data-testid={testId}>
      <ul className="flex flex-col gap-2">
        {items.map((item, at) => (
          <Row
            key={item.key}
            items={items}
            path={[at]}
            catalog={catalog}
            errors={errors}
            onChange={setDraft}
            root={testId}
          />
        ))}
      </ul>
      {summary.map((message) => (
        <p key={message} role="alert" data-testid={`${testId}-error`} className="text-danger text-sm">
          {message}
        </p>
      ))}
      <div className="flex gap-2">
        <Button
          variant="secondary"
          testId={`${testId}-add`}
          onClick={() => setDraft([...items, newItem(items, 'link')])}
        >
          <Icon name="plus" />
          {t('blocks.menu.add')}
        </Button>
        <Button
          testId={`${testId}-save`}
          disabled={draft === null || save.isPending}
          onClick={() => {
            setErrors({});
            save.mutate({ id, ifMatch: menu.data.etag, attributes: { items } } as never, {
              onSuccess: () => {
                setDraft(null);
                toast(t('blocks.menu.saved'), 'success');
                onSaved?.();
              },
              onError: (error) => setErrors(errorsOf(error)),
            });
          }}
        >
          {t('blocks.menu.save')}
        </Button>
      </div>
    </Stack>
  );
}
