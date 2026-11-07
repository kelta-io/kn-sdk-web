import { EmptyState, ErrorMessage, Page, Skeleton, useT } from '@kn/ui';
import type { ReactNode } from 'react';

/** Before a view paints: no prior definition or data behind it. */
export function ViewLoading(): ReactNode {
  const t = useT();
  return (
    <div data-testid="view-loading" role="status" aria-busy="true" aria-label={t('blocks.view.loading')}>
      <Page>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-48 w-full" />
      </Page>
    </div>
  );
}

/** A missing or denied view: both look the same, by design (spec p2/29 R2). */
export function ViewNotFound(): ReactNode {
  const t = useT();
  return (
    <Page>
      <EmptyState testId="view-not-found" title={t('blocks.view.notFound')} icon="search" />
    </Page>
  );
}

/** A view that cannot be read now. No tree stands behind it. */
export function ViewError({ onRetry }: { readonly onRetry?: (() => void) | undefined }): ReactNode {
  const t = useT();
  return (
    <Page>
      <ErrorMessage
        testId="view-error"
        title={t('blocks.view.error')}
        {...(onRetry === undefined ? {} : { onRetry, retryLabel: t('blocks.view.retry') })}
      />
    </Page>
  );
}
