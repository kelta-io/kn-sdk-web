import { classifyError, isApiError } from '@kn/sdk';
import { ErrorMessage, useT } from '@kn/ui';
import type { ReactNode } from 'react';
import { useBlocks } from './context.tsx';

export interface BlockErrorProps {
  readonly error: unknown;
  readonly onRetry: () => void;
  /** What a `404` means here. */
  readonly what: 'record' | 'collection';
}

/**
 * A failed load, by spec p1/11 §Errors: `403` the access-denied page in place, `404` the
 * not-found page in place, busy "The service is busy. Try again.", anything else `error-message`
 * with the detail and the request id. Retry reloads.
 */
export function BlockError({ error, onRetry, what }: BlockErrorProps): ReactNode {
  const t = useT();
  const { fallbacks } = useBlocks();
  const kind = classifyError(error);
  if (kind === 'forbidden') {
    return <fallbacks.Forbidden />;
  }
  if (kind === 'not-found') {
    return <fallbacks.NotFound what={what} />;
  }
  return (
    <ErrorMessage
      title={kind === 'busy' ? t('blocks.error.busy') : t('blocks.error.title')}
      detail={kind === 'busy' ? null : isApiError(error) ? error.detail : null}
      requestId={isApiError(error) ? error.requestId : null}
      onRetry={onRetry}
    />
  );
}
