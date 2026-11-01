import type { ReactNode } from 'react';

/** What every story renders inside. The catalog's providers join here as they land. */
export function HarnessProviders({ children }: { readonly children: ReactNode }): ReactNode {
  return children;
}
