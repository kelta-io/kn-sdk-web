import type { ReactNode } from 'react';
import { blocksMessages } from '../packages/blocks/src/messages.ts';
import { I18nProvider, Toaster, uiMessages } from '../packages/ui/src/index.ts';

const MESSAGES = { ...uiMessages, ...blocksMessages };

/**
 * What every story renders inside, as the shell renders pages: the merged messages and one
 * Toaster. Data stories add their own fake API (`packages/blocks/src/testing/harness.tsx`).
 */
export function HarnessProviders({ children }: { readonly children: ReactNode }): ReactNode {
  return (
    <I18nProvider messages={MESSAGES}>
      {children}
      <Toaster />
    </I18nProvider>
  );
}
