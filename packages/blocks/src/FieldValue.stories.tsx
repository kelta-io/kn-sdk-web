import { fieldValue } from '@kn/sdk';
import type { Story, StoryDefault } from '@ladle/react';
import { useState } from 'react';
import { FieldValue } from './FieldValue.tsx';
import { TASK_RECORDS, TASKS, VENUE_RECORDS, VENUES } from './testing/fixtures.ts';
import { FakeBlocks, sampleServer } from './testing/harness.tsx';

/**
 * Keyboard: none, except links (a linked reference, phone, email, url). ARIA: plain text; an
 * empty value is an em dash; JSON is preformatted text; rich text is its text, never HTML; a
 * geolocation's map image is decorative (its coordinates are the text).
 */
export default {
  title: 'blocks/FieldValue',
  meta: { a11y: 'plain text; em dash when empty; linked references are links' },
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
