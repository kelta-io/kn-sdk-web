import type { ApiClient } from '@kn/sdk';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sampleServer } from '../testing/harness.tsx';
import { MESSAGES } from '../testing/render.tsx';
import type { ModuleRouteButtonProps } from './ModuleRouteButton.tsx';
import { Mounted } from './mount.tsx';
import { errorMessageKey, findModuleRoute, firstError, type ModuleRouteRef, redirectTarget } from './redirect.ts';

const ROUTE: ModuleRouteRef = {
  module: 'acc-billing',
  key: 'checkout-sessions',
  path: '/checkout-sessions',
  methods: ['POST'],
  answer: { kind: 'redirect', hosts: ['pay.example.com'] },
};
const PROPS: ModuleRouteButtonProps = {
  module: 'acc-billing',
  route: 'checkout-sessions',
  label: 'Subscribe',
  type: 'checkout-sessions',
  body: { plan: 'p1' },
};

type Call = Parameters<ApiClient['moduleRoute']>[0];
type Answer = Awaited<ReturnType<ApiClient['moduleRoute']>>;

function answer(status: number, document: unknown): Answer {
  const bytes = new TextEncoder().encode(JSON.stringify(document));
  return { status, headers: new Headers(), body: bytes.buffer as ArrayBuffer, requestId: null };
}

const redirect = (url: unknown): Answer => answer(200, { data: { type: 'redirects', id: 's1', attributes: { url } } });

function mount(
  options: {
    readonly routes?: readonly ModuleRouteRef[];
    readonly props?: Partial<ModuleRouteButtonProps>;
    readonly moduleRoute?: (call: Call) => Promise<Answer>;
    readonly messages?: Readonly<Record<string, string>>;
  } = {},
) {
  const server = sampleServer();
  const moduleRoute = vi.fn(options.moduleRoute ?? (() => Promise.resolve(redirect('https://pay.example.com/c/1'))));
  const openUrl = vi.fn<(url: string) => void>();
  const client: ApiClient = { ...server.client, slug: server.client.slug, moduleRoute };
  render(
    createElement(Mounted, {
      server,
      client,
      messages: { ...MESSAGES, ...options.messages },
      routes: options.routes ?? [ROUTE],
      openUrl,
      props: { ...PROPS, ...options.props },
    }),
  );
  return { moduleRoute, openUrl, slug: client.slug };
}

afterEach(cleanup);

describe('kn.module-route-button (kn-dev spec p4/12 C20)', () => {
  it('posts_jsonapi_with_idempotency_key', async () => {
    const { moduleRoute, openUrl, slug } = mount();
    fireEvent.click(screen.getByTestId('module-route-button'));
    await waitFor(() => expect(openUrl).toHaveBeenCalledTimes(1));
    const first = moduleRoute.mock.calls[0]?.[0];
    expect(first?.method).toBe('POST');
    expect(first?.path).toBe(`/${slug}/modules/acc-billing/checkout-sessions`);
    expect(first?.headers?.['content-type']).toBe('application/vnd.api+json');
    expect(first?.headers?.['idempotency-key']).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/,
    );
    expect(JSON.parse(first?.body as string)).toEqual({
      data: { type: 'checkout-sessions', attributes: { plan: 'p1' } },
    });
    // The block sets no credential: the client's `moduleRoute` adds the user's token.
    expect(Object.keys(first?.headers ?? {}).map((name) => name.toLowerCase())).not.toContain('authorization');
    cleanup();

    // Each click is a new key.
    const failing = mount({ moduleRoute: () => Promise.resolve(answer(422, { errors: [{ code: 'X' }] })) });
    fireEvent.click(screen.getByTestId('module-route-button'));
    await screen.findByTestId('module-route-button-error');
    fireEvent.click(screen.getByTestId('module-route-button'));
    await waitFor(() => expect(failing.moduleRoute).toHaveBeenCalledTimes(2));
    const keys = failing.moduleRoute.mock.calls.map(([call]) => call.headers?.['idempotency-key']);
    expect(new Set(keys).size).toBe(2);
  });

  it('navigates_only_to_declared_https_hosts', async () => {
    const allowed = mount();
    fireEvent.click(screen.getByTestId('module-route-button'));
    await waitFor(() => expect(allowed.openUrl).toHaveBeenCalledWith('https://pay.example.com/c/1'));
    expect(screen.queryByTestId('module-route-button-error')).toBeNull();
    cleanup();

    const refusedUrls: unknown[] = [
      'https://evil.example.net/c/1',
      'http://pay.example.com/c/1',
      'https://user:pw@pay.example.com/c/1',
      'https://pay.example.com:8443/c/1',
      'https://pay.example.com.evil.example.net/',
      'javascript:alert(1)',
      '/relative',
      42,
      undefined,
    ];
    for (const url of refusedUrls) {
      const { openUrl } = mount({ moduleRoute: () => Promise.resolve(redirect(url)) });
      fireEvent.click(screen.getByTestId('module-route-button'));
      expect((await screen.findByTestId('module-route-button-error')).textContent).toBe(
        MESSAGES['blocks.moduleRoute.failed'],
      );
      expect(openUrl, String(url)).not.toHaveBeenCalled();
      cleanup();
    }

    // A route without a redirect answer never navigates, whatever the module answers.
    const { answer: _dropped, ...plain } = ROUTE;
    for (const route of [plain, { ...ROUTE, answer: { kind: 'other', hosts: ['pay.example.com'] } }]) {
      const { openUrl } = mount({ routes: [route] });
      fireEvent.click(screen.getByTestId('module-route-button'));
      await screen.findByTestId('module-route-button-error');
      expect(openUrl).not.toHaveBeenCalled();
      cleanup();
    }

    // A status other than 200 never navigates either, even with a good URL in its body.
    const created = mount({
      moduleRoute: () =>
        Promise.resolve(answer(201, { data: { type: 'redirects', attributes: { url: 'https://pay.example.com/' } } })),
    });
    fireEvent.click(screen.getByTestId('module-route-button'));
    await screen.findByTestId('module-route-button-error');
    expect(created.openUrl).not.toHaveBeenCalled();

    expect(redirectTarget('https://PAY.example.com/a b', ROUTE)).toBe('https://pay.example.com/a%20b');
    expect(redirectTarget('https://pay.example.com:443/x', ROUTE)).toBe('https://pay.example.com/x');
  });

  it('hidden_without_route_or_permission', () => {
    // The manifest lists only the routes whose permission the user holds (spec p4/12 C34).
    for (const routes of [
      [],
      [{ ...ROUTE, module: 'other-module' }],
      [{ ...ROUTE, key: 'portal-sessions' }],
      [{ ...ROUTE, methods: ['GET'] }],
    ]) {
      const { moduleRoute } = mount({ routes });
      expect(screen.queryByTestId('module-route-button')).toBeNull();
      expect(moduleRoute).not.toHaveBeenCalled();
      cleanup();
    }
    expect(findModuleRoute([ROUTE], 'acc-billing', 'checkout-sessions')).toBe(ROUTE);
  });

  it('disabled_while_in_flight', async () => {
    let settle: (value: Answer) => void = () => {};
    const { moduleRoute } = mount({
      moduleRoute: () =>
        new Promise<Answer>((resolve) => {
          settle = resolve;
        }),
    });
    const button = screen.getByTestId('module-route-button');
    fireEvent.click(button);
    fireEvent.click(button);
    await waitFor(() => expect(button).toBeDisabled());
    expect(button).toHaveAttribute('aria-busy', 'true');
    expect(moduleRoute).toHaveBeenCalledTimes(1);
    await act(async () => {
      settle(answer(409, { errors: [{ code: 'BILLING_ALREADY_SUBSCRIBED', detail: 'raw module text' }] }));
    });
    await waitFor(() => expect(button).not.toBeDisabled());
    expect(moduleRoute).toHaveBeenCalledTimes(1);
  });

  it("shows the module's message for an error code, else the error's detail, else the generic one", async () => {
    // A `ui-messages` key holds no underscore: the code's `_` is `-` in the key.
    expect(errorMessageKey('acc-billing', 'BILLING_ALREADY_SUBSCRIBED')).toBe(
      'module.acc-billing.error.BILLING-ALREADY-SUBSCRIBED',
    );
    const known = mount({
      messages: {
        'module.acc-billing.error.BILLING-ALREADY-SUBSCRIBED': 'You already have a plan.',
        'module.acc-billing.error.BILLING_ALREADY_SUBSCRIBED': 'never read',
      },
      moduleRoute: () =>
        Promise.resolve(answer(409, { errors: [{ code: 'BILLING_ALREADY_SUBSCRIBED', detail: 'raw module text' }] })),
    });
    fireEvent.click(screen.getByTestId('module-route-button'));
    expect((await screen.findByTestId('module-route-button-error')).textContent).toBe('You already have a plan.');
    expect(known.openUrl).not.toHaveBeenCalled();
    cleanup();

    // No message for the code: the error's detail, as plain text.
    mount({
      moduleRoute: () =>
        Promise.resolve(answer(409, { errors: [{ code: 'UNLISTED', detail: '<b>The plan</b> is gone' }] })),
    });
    fireEvent.click(screen.getByTestId('module-route-button'));
    const detail = await screen.findByTestId('module-route-button-error');
    expect(detail.textContent).toBe('<b>The plan</b> is gone');
    expect(detail.querySelector('b')).toBeNull();
    cleanup();

    // No message and no detail, an answer that is no document, or no answer: the generic message.
    for (const moduleRoute of [
      () => Promise.resolve(answer(502, { errors: [{ code: 'MODULE_ERROR' }] })),
      () => Promise.resolve(answer(409, { errors: [{ code: 'UNLISTED', detail: '   ' }] })),
      () => Promise.resolve(answer(500, 'not a document')),
      () => Promise.reject(new Error('network')),
    ]) {
      mount({ moduleRoute });
      fireEvent.click(screen.getByTestId('module-route-button'));
      expect((await screen.findByTestId('module-route-button-error')).textContent).toBe(
        MESSAGES['blocks.moduleRoute.failed'],
      );
      cleanup();
    }
    expect(firstError({ errors: [{ code: 'lower', detail: 7 }] })).toEqual({ code: null, detail: null });
    expect(firstError('nope')).toEqual({ code: null, detail: null });
  });

  it('asks first when a confirmation is set', async () => {
    const { moduleRoute, openUrl } = mount({
      props: { confirm: 'module.acc-billing.confirm' },
      messages: { 'module.acc-billing.confirm': 'Open the checkout?' },
    });
    fireEvent.click(screen.getByTestId('module-route-button'));
    expect(await screen.findByText('Open the checkout?')).toBeInTheDocument();
    expect(moduleRoute).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId('confirm-dialog-confirm'));
    await waitFor(() => expect(openUrl).toHaveBeenCalledTimes(1));
    expect(moduleRoute).toHaveBeenCalledTimes(1);
  });
});
