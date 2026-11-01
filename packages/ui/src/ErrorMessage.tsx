import { type ReactNode, useState } from 'react';
import { Button } from './Button.tsx';
import { Icon } from './Icon.tsx';
import { useT } from './i18n.tsx';

export interface ErrorMessageProps {
  /** The headline. */
  readonly title?: string;
  /** The server's detail, or a message. */
  readonly detail?: string | null;
  /** The response's `X-Request-Id`, shown and copyable (spec p1/11 C18). */
  readonly requestId?: string | null;
  readonly onRetry?: () => void;
  readonly retryLabel?: string;
  readonly testId?: string | undefined;
  readonly children?: ReactNode;
}

/**
 * An error panel (spec p1/11 → Errors). ARIA: `role="alert"`. Keyboard: Retry and Copy are
 * buttons. The request id lets a report reach the server's logs.
 */
export function ErrorMessage({
  title,
  detail,
  requestId,
  onRetry,
  retryLabel,
  testId = 'error-message',
  children,
}: ErrorMessageProps): ReactNode {
  const t = useT();
  const [copied, setCopied] = useState(false);
  return (
    <div
      data-testid={testId}
      role="alert"
      className="flex flex-col gap-2 rounded-lg border border-danger bg-bg p-4 text-fg"
    >
      <p className="flex items-center gap-2 font-medium">
        <Icon name="circle-alert" className="text-danger" />
        {title ?? t('ui.error.title')}
      </p>
      {detail ? <p className="text-sm">{detail}</p> : null}
      {children}
      {requestId ? (
        <p className="flex items-center gap-2 text-muted-fg text-xs">
          <span className="font-mono">{t('ui.error.requestId', { id: requestId })}</span>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              void navigator.clipboard?.writeText(requestId).then(
                () => setCopied(true),
                () => setCopied(false),
              );
            }}
          >
            <Icon name="copy" />
            {copied ? t('ui.error.copied') : t('ui.error.copyRequestId')}
          </Button>
        </p>
      ) : null}
      {onRetry === undefined ? null : (
        <div>
          <Button variant="secondary" size="sm" onClick={onRetry}>
            <Icon name="refresh" />
            {retryLabel ?? t('ui.error.retry')}
          </Button>
        </div>
      )}
    </div>
  );
}
