import { fieldValue } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FieldValue } from './FieldValue.tsx';
import { COMPUTED, COMPUTED_RECORD } from './testing/computed.ts';
import { createFakeServer } from './testing/fakeServer.ts';
import { FIELD_TYPES, field, TASK_RECORDS, TASKS, VENUE_RECORDS, VENUES } from './testing/fixtures.ts';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default {
  title: 'blocks/FieldValue',
  meta: { components: ['kn.field-value'] },
} satisfies StoryDefault;

const record = TASK_RECORDS[0];

/** One value per Phase 1 renderer key (visual baseline). */
export const EveryType: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks
      server={server}
      navigation={{
        href: (route, params) => `#${route}/${params?.id ?? ''}`,
        navigate: () => {},
        recordRoute: (collection, recordId) => ({ route: 'app.record', params: { collection, id: recordId } }),
      }}
    >
      <dl className="grid grid-cols-[12rem_1fr] gap-x-6 gap-y-3 p-4 text-fg">
        {TASKS.fields.map((field) => (
          <div key={field.name} className="contents">
            <dt className="text-muted-fg text-xs uppercase">{field.displayName}</dt>
            <dd className="m-0">
              <FieldValue
                field={field}
                value={record === undefined ? undefined : fieldValue(record, field.name)}
                reference={field.name === 'owner' ? { label: 'Sam Rivera', collection: 'people', id: 'p1' } : undefined}
              />
            </dd>
          </div>
        ))}
      </dl>
    </FakeBlocks>
  );
};

/** Every type with no value: an em dash. */
export const Empty: Story = () => {
  const [server] = useState(() => sampleServer());
  return (
    <FakeBlocks server={server}>
      <ul className="flex flex-col gap-2 p-4 text-fg">
        {TASKS.fields.map((field) => (
          <li key={field.name}>
            <FieldValue field={field} value={null} />
          </li>
        ))}
      </ul>
    </FakeBlocks>
  );
};

/**
 * One value per Phase 2 renderer key (spec p2/05). No map: the harness CSP allows no other image
 * origin, which is what an unlisted map origin meets in the shell (the display then shows the
 * coordinates only).
 */
export const ExtendedTypes: Story = () => {
  const [server] = useState(() => sampleServer());
  const venue = VENUE_RECORDS[0];
  return (
    <FakeBlocks server={server}>
      <dl className="grid grid-cols-[12rem_1fr] gap-x-6 gap-y-3 p-4 text-fg">
        {VENUES.fields
          .filter((field) => !field.systemMaintained)
          .map((field) => (
            <div key={field.name} className="contents">
              <dt className="text-muted-fg text-xs uppercase">{field.displayName}</dt>
              <dd className="m-0">
                <FieldValue field={field} value={venue?.attributes[field.name]} attributes={venue?.attributes} map />
              </dd>
            </div>
          ))}
      </dl>
    </FakeBlocks>
  );
};

export const ComputedValues: Story = () => {
  const [server] = useState(() =>
    createFakeServer({ collections: [{ schema: COMPUTED, records: [COMPUTED_RECORD] }], fieldTypes: FIELD_TYPES }),
  );
  return (
    <FakeBlocks server={server}>
      <div className="flex flex-col gap-4 p-4">
        {COMPUTED.fields
          .filter((field) => field.computed)
          .map((field) => (
            <div key={field.name}>
              <FieldValue
                field={field}
                value={COMPUTED_RECORD.attributes[field.name]}
                diagnostic={COMPUTED_RECORD.meta?.formulaErrors?.[field.name]}
              />
            </div>
          ))}
      </div>
    </FakeBlocks>
  );
};

/** An exact DECIMAL wire string (spec p2/05 D9), including pennies beyond Number precision. */
export const PreciseCurrency: Story = () => {
  const [server] = useState(() =>
    sampleServer({
      fieldTypes: [
        ...FIELD_TYPES,
        {
          key: 'TENANT_DECIMAL',
          displayName: 'Decimal',
          storageType: 'decimal',
          renderer: 'text',
          formatter: 'number',
        },
        {
          key: 'TENANT_PERCENT',
          displayName: 'Percent',
          storageType: 'decimal',
          renderer: 'text',
          formatter: 'percent',
        },
      ],
    }),
  );
  const fee = VENUES.fields.find((field) => field.name === 'fee');
  return (
    <FakeBlocks server={server}>
      <div className="p-4">
        <FieldValue field={field('amount', 'TENANT_DECIMAL')} value="1234567890123456.12" testId="precise-number" />
        <FieldValue field={field('rate', 'TENANT_PERCENT')} value="1234567890123456.12" testId="precise-percent" />
        {fee && (
          <FieldValue
            field={fee}
            value="1234567890123456.12"
            attributes={{ fee_currency_code: 'USD' }}
            testId="precise-currency"
          />
        )}
      </div>
    </FakeBlocks>
  );
};
