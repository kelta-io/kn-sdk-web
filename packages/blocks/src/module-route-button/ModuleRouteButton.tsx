import { useApi } from '@kn/sdk/react';
import { Button, useMessages, useT } from '@kn/ui';
import { type ReactNode, useRef, useState } from 'react';
import { ConfirmDialog } from '../ConfirmDialog.tsx';
import { useBlocks } from '../context.tsx';
import { errorMessageKey, findModuleRoute, firstError, type ModuleRouteRef, redirectTarget } from './redirect.ts';

const JSON_API = 'application/vnd.api+json';
/** Core caps a redirect answer at 16 KiB (spec p4/12 C19); an error document is small too. */
const MAX_ANSWER_BYTES = 65_536;

export interface ModuleRouteButtonProps {
  /** The module id. */
  readonly module: string;
  /** The route's key in the module's `module-routes.json`. */
  readonly route: string;
  readonly label: string;
  /** The JSON:API `data.type` of the request. */
  readonly type: string;
  /** Sent as `data.attributes`. */
  readonly body?: Readonly<Record<string, string | number | boolean | null>> | undefined;
  /** A message key: asked before the call when set. */
  readonly confirm?: string | undefined;
  readonly testId?: string | undefined;
}

function parse(body: ArrayBuffer): unknown {
  try {
    return JSON.parse(new TextDecoder().decode(body));
  } catch {
    return null;
  }
}

function urlOf(document: unknown): unknown {
  const data = typeof document === 'object' && document !== null ? (document as { data?: unknown }).data : undefined;
  const attributes =
    typeof data === 'object' && data !== null ? (data as { attributes?: unknown }).attributes : undefined;
  return typeof attributes === 'object' && attributes !== null ? (attributes as { url?: unknown }).url : undefined;
}

/**
 * A button that calls a module route and opens the page it answers with (kn-dev spec p4/12 C20):
 * a hosted checkout, a consent page, a signing page. It shows only when the UI manifest lists the
 * route for this user. A click `POST`s `{data: {type, attributes: body}}` to the route with a fresh
 * `Idempotency-Key`; on `200` the window goes to `data.attributes.url`, only when that is an
 * `https` URL on a host the route declares. A module error shows the module's message for its
 * code (`module.<module>.error.<CODE>`, `_` as `-`), else the error's detail, else a generic one. Disabled while the call is in flight.
 */
export function ModuleRouteButton({
  module,
  route,
  label,
  type,
  body,
  confirm,
  testId = 'module-route-button',
}: ModuleRouteButtonProps): ReactNode {
  const t = useT();
  const messages = useMessages();
  const client = useApi();
  const { moduleRoutes, navigation } = useBlocks();
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // A second click before the first render with `busy` must not send a second call.
  const inFlight = useRef(false);

  const target: ModuleRouteRef | null = findModuleRoute(moduleRoutes, module, route);
  if (target === null) {
    return null;
  }
  const found = target;

  async function call(): Promise<void> {
    if (inFlight.current) {
      return;
    }
    inFlight.current = true;
    setBusy(true);
    setError(null);
    try {
      const answer = await client.moduleRoute({
        method: 'POST',
        // `/` is the module's prefix itself (spec p4/06 C1).
        path: `/${client.slug}/modules/${found.module}${found.path === '/' ? '' : found.path}`,
        headers: { 'content-type': JSON_API, accept: JSON_API, 'idempotency-key': crypto.randomUUID() },
        body: JSON.stringify({ data: { type, attributes: body ?? {} } }),
        maxBodyBytes: MAX_ANSWER_BYTES,
      });
      const document = parse(answer.body);
      if (answer.status === 200) {
        const url = redirectTarget(urlOf(document), found);
        if (url !== null) {
          // The page is leaving: the button stays disabled.
          (navigation.openUrl ?? ((href: string) => window.location.assign(href)))(url);
          return;
        }
      } else {
        // The module's message for the code, else the error's detail as plain text, else the
        // generic message (kn-protocol `module/openapi.yaml` → Routes).
        const { code, detail } = firstError(document);
        const key = code === null ? null : errorMessageKey(found.module, code);
        const shown = key !== null && Object.hasOwn(messages, key) ? t(key) : detail;
        if (shown !== null) {
          setError(shown);
          inFlight.current = false;
          setBusy(false);
          return;
        }
      }
    } catch {
      // A refused, timed-out or failed call: the generic message below.
    }
    setError(t('blocks.moduleRoute.failed'));
    inFlight.current = false;
    setBusy(false);
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <Button
        testId={testId}
        disabled={busy}
        aria-busy={busy}
        onClick={() => {
          if (confirm === undefined) {
            void call();
          } else {
            setAsking(true);
          }
        }}
      >
        {label}
      </Button>
      {error === null ? null : (
        <p role="alert" data-testid="module-route-button-error" className="text-sm text-danger">
          {error}
        </p>
      )}
      {confirm === undefined ? null : (
        <ConfirmDialog
          open={asking}
          onOpenChange={setAsking}
          title={label}
          description={t(confirm)}
          confirmLabel={label}
          onConfirm={call}
        />
      )}
    </div>
  );
}
