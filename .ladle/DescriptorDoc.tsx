import type { ReactNode } from 'react';
import { DESCRIPTORS as BLOCKS } from '../packages/blocks/src/descriptors/index.ts';
import type { ComponentDescriptor } from '../packages/sdk/src/protocol.ts';
import { DESCRIPTORS as UI } from '../packages/ui/src/descriptors/index.ts';

/**
 * The reference panel of a component in Ladle (spec p2/09 → kn-sdk-web, K6): its descriptor's
 * props, events, slots, test ids and accessibility notes, beside its stories. A story file names
 * its components in `meta.components`; the notes are written once, in the descriptor. Dev only:
 * the harness and the packages' runtime code never import descriptors (K7).
 */
const BY_KEY = new Map([...UI, ...BLOCKS].map((descriptor) => [descriptor.key, descriptor]));

type Prop = Readonly<Record<string, unknown>>;

function typeOf(prop: Prop): string {
  if (Array.isArray(prop.enum)) {
    return prop.enum.map((value) => JSON.stringify(value)).join(' | ');
  }
  const types = Array.isArray(prop.type)
    ? prop.type.map(String)
    : prop.type === undefined
      ? ['any']
      : [String(prop.type)];
  return types
    .map((type) =>
      type === 'array' && typeof prop.items === 'object' && prop.items !== null
        ? `${typeOf(prop.items as Prop)}[]`
        : type,
    )
    .join(' | ');
}

/** Each prop with its dotted path (`routes.list`), nested ones after their parent. */
function rows(schema: Prop, path = '', required: readonly string[] = []): [string, Prop, boolean][] {
  const properties = (schema.properties ?? {}) as Readonly<Record<string, Prop>>;
  return Object.entries(properties).flatMap(([name, prop]) => {
    const here = path === '' ? name : `${path}.${name}`;
    const nested = Array.isArray(prop.required) ? prop.required.map(String) : [];
    return [[here, prop, required.includes(name)] as [string, Prop, boolean], ...rows(prop, here, nested)];
  });
}

const cell = 'border-border border-b px-2 py-1 text-left align-top';

function Table({
  head,
  body,
}: {
  readonly head: readonly string[];
  readonly body: readonly (readonly ReactNode[])[];
}): ReactNode {
  if (body.length === 0) {
    return <p className="text-muted-fg text-sm">None</p>;
  }
  return (
    <table className="w-full border-collapse text-sm">
      <thead>
        <tr>
          {head.map((title) => (
            <th key={title} scope="col" className={cell}>
              {title}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {body.map((row, index) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: rows of a static table
          <tr key={index}>
            {row.map((value, column) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: cells of a static row
              <td key={column} className={cell}>
                {value}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Doc({ descriptor }: { readonly descriptor: ComponentDescriptor }): ReactNode {
  const props = rows(descriptor.propsSchema, '', descriptor.propsSchema.required ?? []);
  const { codeExport, testIds, a11y } = descriptor;
  return (
    <section aria-label={descriptor.displayName} className="flex flex-col gap-3 border-border border-t p-4 text-fg">
      <h2 className="font-semibold text-lg">
        {descriptor.displayName} <code className="text-muted-fg text-sm">{descriptor.key}</code>{' '}
        <span className="text-muted-fg text-sm">{descriptor.version}</span>
      </h2>
      {descriptor.description ? <p>{descriptor.description}</p> : null}
      {codeExport ? (
        <pre className="text-sm">{`import { ${codeExport.name} } from '${codeExport.module}';`}</pre>
      ) : null}
      <p className="text-sm">
        Placements: {descriptor.placements.length === 0 ? 'Code only' : descriptor.placements.join(', ')}
      </p>
      <h3 className="font-semibold">Props</h3>
      <Table
        head={['Name', 'Type', 'Required', 'Default', 'Bindable', 'Description']}
        body={props.map(([path, prop, required]) => [
          <code key="name">{path}</code>,
          typeOf(prop),
          required ? 'yes' : '',
          prop.default === undefined ? '' : JSON.stringify(prop.default),
          prop['x-kn-bindable'] === true ? 'yes' : '',
          String(prop.description ?? prop.title ?? ''),
        ])}
      />
      <h3 className="font-semibold">Events</h3>
      <Table
        head={['Name', 'Callback', 'Payload', 'Description']}
        body={descriptor.events.map((event) => [
          event.name,
          <code key="callback">{`on${event.name[0]?.toUpperCase()}${event.name.slice(1)}`}</code>,
          event.payloadSchema === null ? '' : typeOf(event.payloadSchema as Prop),
          event.description,
        ])}
      />
      <h3 className="font-semibold">Slots</h3>
      <Table
        head={['Name', 'Multiple', 'Description']}
        body={descriptor.slots.map((slot) => [slot.name, slot.multiple ? 'yes' : '', slot.description])}
      />
      <h3 className="font-semibold">Test ids</h3>
      <Table
        head={['Id', 'Description']}
        body={[
          ...(testIds.root === null
            ? []
            : [[<code key="id">{testIds.root}</code>, 'The root, without a testId prop.']]),
          ...testIds.parts.map((part) => [<code key="id">{part.id}</code>, part.description]),
        ]}
      />
      <h3 className="font-semibold">Accessibility</h3>
      <p className="text-sm">Pattern: {a11y.pattern}</p>
      <Table head={['Keys', 'Action']} body={a11y.keyboard.map((entry) => [entry.keys, entry.action])} />
      {a11y.notes ? <p className="text-sm">{a11y.notes}</p> : null}
    </section>
  );
}

/** The descriptors of `keys`, one section each; an unknown key says so. */
export function DescriptorDoc({ keys }: { readonly keys: readonly string[] }): ReactNode {
  return (
    <div data-descriptor-doc="">
      {keys.map((key) => {
        const descriptor = BY_KEY.get(key);
        return descriptor === undefined ? (
          <p key={key} className="p-4 text-danger">{`No descriptor ${key}`}</p>
        ) : (
          <Doc key={key} descriptor={descriptor} />
        );
      })}
    </div>
  );
}
