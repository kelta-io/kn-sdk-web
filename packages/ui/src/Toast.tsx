import type { ReactNode } from 'react';
import { Toaster as SonnerToaster, toast as sonnerToast } from 'sonner';
import { cn } from './cn.ts';
import { useT } from './i18n.tsx';

/**
 * Where toasts appear (sonner). Render it once at the root. Toasts are `role="status"` (spec
 * p1/11 → Errors): sonner's own list item has no role, so each toast is our element.
 */
export function Toaster(): ReactNode {
  const t = useT();
  return <SonnerToaster position="bottom-right" containerAriaLabel={t('ui.toast.region')} />;
}

export type ToastTone = 'neutral' | 'success' | 'danger';

/** Shows a toast. ARIA: `role="status"` (polite); it never takes focus. */
export function toast(message: string, tone: ToastTone = 'neutral'): void {
  sonnerToast.custom(() => (
    <div
      role="status"
      className={cn(
        'w-80 rounded-lg border bg-bg px-4 py-3 text-fg text-sm shadow-md',
        tone === 'success' ? 'border-success' : tone === 'danger' ? 'border-danger' : 'border-border',
      )}
    >
      {message}
    </div>
  ));
}
