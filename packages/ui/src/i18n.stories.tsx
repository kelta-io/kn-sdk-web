import type { Story, StoryDefault } from '@ladle/react';
import type { ReactNode } from 'react';
import { I18nProvider, useT } from './i18n.tsx';

/** Keyboard and ARIA notes: each component's descriptor `a11y` (Ladle's descriptor panel, spec p2/09 K6). */
export default { title: 'ui/I18nProvider', meta: { components: ['kn.i18n-provider'] } } satisfies StoryDefault;

function Greeting(): ReactNode {
  const t = useT();
  return <p className="p-4 text-fg">{t('story.greeting', { count: 3 })}</p>;
}

/** A plural message chosen by `Intl.PluralRules` from `count`. */
export const PluralMessage: Story = () => (
  <I18nProvider messages={{ 'story.greeting': { one: 'One new message', other: '{count} new messages' } }}>
    <Greeting />
  </I18nProvider>
);
