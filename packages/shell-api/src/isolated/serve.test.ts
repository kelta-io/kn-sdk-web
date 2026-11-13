// `serve` (kn-dev spec p4/14 C19, §6 C19): the frame side against a scripted host. `hello` is
// repeated until `connect`; `connect` counts only from `parent`, in its exact shape, with exactly
// one port, once; `init`, `props` and `context` render; height is reported; the bridge's requests
// and replies; no storage, cookie or `parent` property is touched.
import { Ajv2020 } from 'ajv/dist/2020.js';
import { act, createElement, useEffect, useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import bridgeSchema from '../../../sdk/src/schemas/ui-bridge.v1.schema.json' with { type: 'json' };
import vectors from '../../../sdk/src/schemas/ui-bridge-vectors.json' with { type: 'json' };
import catalogSchema from '../../../sdk/src/schemas/ui-message-catalog.v1.schema.json' with { type: 'json' };
import {
  type Bridge,
  BridgeError,
  type IsolatedComponentProps,
  registerComponent,
  serve,
  useBridge,
  useModuleContext,
} from './index.ts';
import { HELLO, hostMessage, isHandshake } from './protocol.ts';
import { type FrameScope, serveIn } from './serve.tsx';

type Listener = (event: MessageEvent) => void;

/** A port end the test holds both sides of: `posted` is what the frame sent. */
class FakePort {
  readonly posted: unknown[] = [];
  readonly listeners: Listener[] = [];
  started = false;
  postMessage(message: unknown): void {
    this.posted.push(message);
  }
  addEventListener(_type: 'message', listener: Listener): void {
    this.listeners.push(listener);
  }
  start(): void {
    this.started = true;
  }
  close(): void {}
  /** The host posts `data` on its end. */
  deliver(data: unknown): void {
    for (const listener of this.listeners) {
      listener({ data } as MessageEvent);
    }
  }
}

class FakeResizeObserver {
  static last: FakeResizeObserver | null = null;
  readonly callback: () => void;
  constructor(callback: () => void) {
    this.callback = callback;
    FakeResizeObserver.last = this;
  }
  observe(): void {
    this.callback();
  }
  unobserve(): void {}
  disconnect(): void {}
}

const THEME = { colorScheme: 'dark' as const, tokens: { bg: '#111318', fg: '#eef0f7', unknown: 'red' } };
const CONTEXT = {
  theme: THEME,
  locale: 'nl',
  direction: 'ltr' as const,
  messages: { 'module.acc-example.title': 'Titel {name}' },
};
const INIT = { type: 'init', key: 'acc-example.chart', testId: 'view-node-n1', props: { label: 'A' }, ...CONTEXT };

/** A scripted host: the frame's `parent` (a proxy that records each property read) and its window. */
function host() {
  const reads: PropertyKey[] = [];
  const hellos: unknown[] = [];
  const target = {
    postMessage(message: unknown, origin: string) {
      hellos.push({ message, origin });
    },
  };
  const parent = new Proxy(target, {
    get(object, key, receiver) {
      reads.push(key);
      return Reflect.get(object, key, receiver);
    },
  });
  const listeners = new Set<Listener>();
  const scope: FrameScope = {
    parent,
    document,
    addEventListener: (_type, listener) => listeners.add(listener),
    removeEventListener: (_type, listener) => listeners.delete(listener),
    setInterval: (handler, ms) => window.setInterval(handler, ms),
    clearInterval: (id) => window.clearInterval(id),
    ResizeObserver: FakeResizeObserver as unknown as typeof ResizeObserver,
  };
  const post = (source: unknown, data: unknown, ports: unknown[] = []): void => {
    for (const listener of [...listeners]) {
      listener({ source, data, ports } as unknown as MessageEvent);
    }
  };
  const connect = (port = new FakePort()): FakePort => {
    post(parent, { kn: 'bridge', type: 'connect', protocol: 1 }, [port]);
    return port;
  };
  return { scope, parent, reads, hellos, listeners, post, connect };
}

let mount: HTMLElement;

beforeEach(() => {
  vi.useFakeTimers();
  mount = document.createElement('div');
  mount.id = 'kn-module-root';
  document.body.append(mount);
  FakeResizeObserver.last = null;
});

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
  document.documentElement.removeAttribute('lang');
  document.documentElement.removeAttribute('dir');
  document.documentElement.removeAttribute('style');
  document.documentElement.removeAttribute('data-theme');
});

function Chart({ testId, props, emit }: IsolatedComponentProps<{ label?: string }>) {
  const { t, locale, direction, theme } = useModuleContext();
  return createElement(
    'button',
    { 'data-testid': testId, type: 'button', onClick: () => emit('selected', { label: props.label ?? null }) },
    `${t('module.acc-example.title', { name: props.label ?? '' })}|${locale}|${direction}|${theme.colorScheme}`,
  );
}

const chart = registerComponent('acc-example.chart', Chart);

const NullDialog = () => null;

let grabbed: Bridge | null = null;
function Grab() {
  grabbed = useBridge();
  return null;
}

function Caller({ testId }: IsolatedComponentProps) {
  const bridge = useBridge();
  const [out, setOut] = useState('');
  useEffect(() => {
    bridge
      .call({ method: 'GET', path: '/series', query: [['a', '1']], headers: { accept: 'application/json' } })
      .then((result) => setOut(`${result.status}:${new TextDecoder().decode(result.body)}`))
      .catch((error: unknown) => setOut(error instanceof BridgeError ? error.code : 'other'));
  }, [bridge]);
  return createElement('p', { 'data-testid': testId }, out);
}
const caller = registerComponent('acc-example.chart', Caller);

async function connected(component = chart) {
  const h = host();
  serveIn(h.scope, [component]);
  const port = h.connect();
  await act(async () => port.deliver(INIT));
  return { ...h, port };
}

describe('the handshake', () => {
  it('posts hello to parent with "*" at once, then every 100 ms until a port, then stops', async () => {
    const h = host();
    serveIn(h.scope, [chart]);
    expect(h.hellos).toEqual([{ message: HELLO, origin: '*' }]);
    vi.advanceTimersByTime(350);
    expect(h.hellos).toHaveLength(4);
    const port = h.connect();
    expect(port.started).toBe(true);
    vi.advanceTimersByTime(1000);
    expect(h.hellos).toHaveLength(4);
    expect(h.listeners.size).toBe(0);
  });

  it.each([
    [
      'from a window other than parent',
      (h: ReturnType<typeof host>, port: FakePort) =>
        h.post({}, { kn: 'bridge', type: 'connect', protocol: 1 }, [port]),
    ],
    [
      'with no port',
      (h: ReturnType<typeof host>) => h.post(h.parent, { kn: 'bridge', type: 'connect', protocol: 1 }, []),
    ],
    [
      'with two ports',
      (h: ReturnType<typeof host>, port: FakePort) =>
        h.post(h.parent, { kn: 'bridge', type: 'connect', protocol: 1 }, [port, new FakePort()]),
    ],
    [
      'with another protocol',
      (h: ReturnType<typeof host>, port: FakePort) =>
        h.post(h.parent, { kn: 'bridge', type: 'connect', protocol: 2 }, [port]),
    ],
    [
      'with an extra member',
      (h: ReturnType<typeof host>, port: FakePort) =>
        h.post(h.parent, { kn: 'bridge', type: 'connect', protocol: 1, port: 1 }, [port]),
    ],
    [
      'of another type',
      (h: ReturnType<typeof host>, port: FakePort) =>
        h.post(h.parent, { kn: 'bridge', type: 'hello', protocol: 1 }, [port]),
    ],
  ])('ignores a connect %s and keeps saying hello', (_name, send) => {
    const h = host();
    serveIn(h.scope, [chart]);
    const port = new FakePort();
    send(h, port);
    expect(port.started).toBe(false);
    vi.advanceTimersByTime(100);
    expect(h.hellos).toHaveLength(2);
    expect(h.listeners.size).toBe(1);
  });

  it('takes the first connect only: a later one, even from parent, is never read', async () => {
    const { port, connect } = await connected();
    const second = connect();
    expect(second.started).toBe(false);
    expect(second.listeners).toHaveLength(0);
    expect(port.listeners).toHaveLength(1);
  });

  it('a sibling that posts first cannot take the frame: the shell still connects', async () => {
    const h = host();
    serveIn(h.scope, [chart]);
    const sibling = new FakePort();
    h.post({ name: 'sibling' }, { kn: 'bridge', type: 'connect', protocol: 1 }, [sibling]);
    const port = h.connect();
    await act(async () => port.deliver(INIT));
    expect(sibling.listeners).toHaveLength(0);
    expect(mount.textContent).toContain('Titel A');
  });
});

describe('rendering', () => {
  it('init mounts the named component into #kn-module-root with its test id, props and context', async () => {
    await connected();
    const button = mount.querySelector('[data-testid="view-node-n1"]');
    expect(button?.textContent).toBe('Titel A|nl|ltr|dark');
    const root = document.documentElement;
    expect(root.style.getPropertyValue('--kn-color-bg')).toBe('#111318');
    expect(root.style.getPropertyValue('--kn-color-fg')).toBe('#eef0f7');
    expect(root.style.getPropertyValue('--kn-color-unknown')).toBe('');
    expect(root.dataset.theme).toBe('dark');
    expect(root.lang).toBe('nl');
    expect(root.dir).toBe('ltr');
  });

  it('props re-renders with the new props; context with the new theme, locale and copy', async () => {
    const { port } = await connected();
    await act(async () => port.deliver({ type: 'props', props: { label: 'B' } }));
    expect(mount.textContent).toBe('Titel B|nl|ltr|dark');
    await act(async () =>
      port.deliver({
        type: 'context',
        theme: { colorScheme: 'light', tokens: { bg: '#ffffff' } },
        locale: 'ar',
        direction: 'rtl',
        messages: { 'module.acc-example.title': 'T {name}' },
      }),
    );
    expect(mount.textContent).toBe('T B|ar|rtl|light');
    expect(document.documentElement.dir).toBe('rtl');
    expect(document.documentElement.lang).toBe('ar');
    expect(document.documentElement.style.getPropertyValue('--kn-color-bg')).toBe('#ffffff');
  });

  it('ignores props before init, a second init, and messages off the protocol', async () => {
    const h = host();
    serveIn(h.scope, [chart]);
    const port = h.connect();
    await act(async () => port.deliver({ type: 'props', props: { label: 'early' } }));
    expect(mount.textContent).toBe('');
    await act(async () => port.deliver({ ...INIT, extra: true }));
    await act(async () => port.deliver({ ...INIT, direction: 'up' }));
    await act(async () => port.deliver({ type: 'token', value: 'x' }));
    expect(mount.textContent).toBe('');
    await act(async () => port.deliver(INIT));
    await act(async () => port.deliver({ ...INIT, props: { label: 'again' } }));
    expect(mount.textContent).toContain('Titel A');
  });

  it('an init that names another key renders nothing', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const h = host();
    serveIn(h.scope, [chart]);
    const port = h.connect();
    await act(async () => port.deliver({ ...INIT, key: 'acc-example.other' }));
    expect(mount.textContent).toBe('');
    expect(error).toHaveBeenCalledWith('serve: init names a component this entry does not serve');
  });

  it('reports its height, clamped, only when it changes', async () => {
    let height = 120.2;
    const rect = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(() => ({ height }) as DOMRect);
    const { port } = await connected();
    expect(port.posted).toEqual([{ type: 'resize', height: 121 }]);
    FakeResizeObserver.last?.callback();
    height = 9000;
    FakeResizeObserver.last?.callback();
    expect(port.posted).toEqual([
      { type: 'resize', height: 121 },
      { type: 'resize', height: 8192 },
    ]);
    rect.mockRestore();
  });
});

describe('the bridge', () => {
  it('call posts the request and resolves with the reply', async () => {
    const { port } = await connected(caller);
    expect(port.posted).toContainEqual({
      type: 'call',
      id: 1,
      method: 'GET',
      path: '/series',
      query: [['a', '1']],
      headers: { accept: 'application/json' },
    });
    const body = new TextEncoder().encode('ok').buffer;
    await act(async () => port.deliver({ type: 'reply', id: 1, ok: true, result: { status: 401, headers: {}, body } }));
    expect(mount.textContent).toBe('401:ok');
  });

  it('a failed reply rejects with its code; a reply off the protocol is dropped', async () => {
    const first = await connected(caller);
    await act(async () =>
      first.port.deliver({ type: 'reply', id: 1, ok: false, error: { code: 'SESSION_ENDED', detail: '' } }),
    );
    expect(mount.textContent).toBe('SESSION_ENDED');
    document.body.replaceChildren(mount);
    mount.replaceChildren();
    const second = await connected(caller);
    await act(async () => second.port.deliver({ type: 'reply', id: 1, ok: true, result: { status: 200 } }));
    expect(mount.textContent).toBe('');
    await act(async () =>
      second.port.deliver({
        type: 'reply',
        id: 1,
        ok: true,
        result: { status: 204, headers: {}, body: new ArrayBuffer(0) },
      }),
    );
    expect(mount.textContent).toBe('204:');
  });

  it('emit, navigate and cancel post their messages; a cancelled call rejects with the reason', async () => {
    grabbed = null;
    const { port } = await connected(registerComponent('acc-example.chart', Grab));
    const api = grabbed as unknown as Bridge;
    api.emit('selected', { n: 1 });
    api.emit('cleared');
    const navigated = api.navigate('acc-example.detail', { id: '7' });
    const controller = new AbortController();
    const call = api.call({ method: 'POST', path: '/notes', body: 'x', signal: controller.signal });
    controller.abort(new Error('stop'));
    await expect(call).rejects.toThrow('stop');
    port.deliver({ type: 'reply', id: 1, ok: true, result: {} });
    await expect(navigated).resolves.toBeUndefined();
    expect(port.posted.filter((message) => (message as { type: string }).type !== 'resize')).toEqual([
      { type: 'emit', event: 'selected', payload: { n: 1 } },
      { type: 'emit', event: 'cleared', payload: null },
      { type: 'navigate', id: 1, route: 'acc-example.detail', params: { id: '7' } },
      { type: 'call', id: 2, method: 'POST', path: '/notes', query: [], headers: {}, body: 'x' },
      { type: 'cancel', id: 2 },
    ]);
  });

  it('a component emits through its props', async () => {
    const { port } = await connected();
    await act(async () => (mount.querySelector('button') as HTMLButtonElement).click());
    expect(port.posted).toContainEqual({ type: 'emit', event: 'selected', payload: { label: 'A' } });
  });
});

describe('reach', () => {
  it('touches no storage, no cookie and nothing of parent but postMessage', async () => {
    const storage = [
      vi.spyOn(Storage.prototype, 'getItem'),
      vi.spyOn(Storage.prototype, 'setItem'),
      vi.spyOn(Storage.prototype, 'removeItem'),
      vi.spyOn(Storage.prototype, 'clear'),
      vi.spyOn(Storage.prototype, 'key'),
    ];
    const cookieGet = vi.spyOn(Document.prototype, 'cookie', 'get');
    const cookieSet = vi.spyOn(Document.prototype, 'cookie', 'set');
    const { port, reads } = await connected();
    await act(async () => port.deliver({ type: 'props', props: { label: 'B' } }));
    await act(async () => (mount.querySelector('button') as HTMLButtonElement).click());
    vi.advanceTimersByTime(1000);
    expect(new Set(reads)).toEqual(new Set(['postMessage']));
    for (const spy of storage) {
      expect(spy).not.toHaveBeenCalled();
    }
    expect(cookieGet).not.toHaveBeenCalled();
    expect(cookieSet).not.toHaveBeenCalled();
  });

  it('registerComponent refuses a record action, and hooks throw outside serve', () => {
    const action = { key: 'acc-example.resend', labelKey: 'x', Dialog: NullDialog };
    expect(() => registerComponent('acc-example.resend', action as never)).toThrow(/blocks only/);
    expect(() => useBridge()).toThrow();
    expect(typeof serve).toBe('function');
  });
});

/** kn-protocol's vectors write an `ArrayBuffer` as `{"$arrayBuffer": "<base64>"}`. */
function hydrate(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(hydrate);
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as Record<string, unknown>;
    if (Object.keys(record).length === 1 && typeof record.$arrayBuffer === 'string') {
      return Uint8Array.from(atob(record.$arrayBuffer), (char) => char.charCodeAt(0)).buffer;
    }
    return Object.fromEntries(Object.entries(record).map(([key, item]) => [key, hydrate(item)]));
  }
  return value;
}

const ajv = new Ajv2020({ allErrors: true, strict: false });
ajv.addSchema(catalogSchema);
const validateMessage = ajv.compile(bridgeSchema);

interface Vector {
  readonly name: string;
  readonly def?: string;
  readonly from?: string;
  readonly message: unknown;
}

describe('ui-bridge.v1 (kn-protocol vectors)', () => {
  const valid = (vectors.valid as Vector[]).filter((vector) => vector.from === 'host');
  it.each(valid.map((vector) => [vector.name, vector] as const))('takes the host vector %s', (_name, vector) => {
    const message = hydrate(vector.message);
    if (vector.def === 'handshake') {
      expect(isHandshake(message, 'connect')).toBe(true);
    } else {
      expect(hostMessage(message)).not.toBeNull();
    }
  });

  it.each((vectors.invalid as Vector[]).map((vector) => [vector.name, vector] as const))(
    'drops the invalid vector %s',
    (_name, vector) => {
      const message = hydrate(vector.message);
      expect(hostMessage(message)).toBeNull();
      expect(isHandshake(message, 'connect')).toBe(false);
    },
  );

  it('a reply whose body is no ArrayBuffer is dropped, though the schema sees an empty object', () => {
    const reply = { type: 'reply', id: 1, ok: true, result: { status: 200, headers: {}, body: {} } };
    expect(validateMessage(reply)).toBe(true);
    expect(hostMessage(reply)).toBeNull();
  });

  it('every message the frame posts is valid ui-bridge.v1', async () => {
    grabbed = null;
    const h = host();
    serveIn(h.scope, [registerComponent('acc-example.chart', Grab)]);
    const port = h.connect();
    await act(async () => port.deliver(INIT));
    const api = grabbed as unknown as Bridge;
    api.emit('selected', { n: [1, 'a', null] });
    void api.navigate('acc-example.detail', { id: '7' });
    void api.call({ method: 'GET', path: '/', query: [['a', 'b']], headers: { accept: 'application/json' } });
    void api.call({
      method: 'PUT',
      path: '/blob',
      body: new Uint8Array([1]).buffer,
      headers: { 'content-type': 'application/octet-stream' },
    });
    const controller = new AbortController();
    api.call({ method: 'DELETE', path: '/x', signal: controller.signal }).catch(() => {});
    controller.abort();
    const posted = [...h.hellos.map((hello) => (hello as { message: unknown }).message), ...port.posted];
    expect(posted.map((message) => (message as { type: string }).type)).toEqual([
      'hello',
      'resize',
      'emit',
      'navigate',
      'call',
      'call',
      'call',
      'cancel',
    ]);
    for (const message of posted) {
      expect(validateMessage(message), JSON.stringify(validateMessage.errors)).toBe(true);
    }
  });

  it('a cancelled call settles once, with the abort: a late reply for it is ignored', async () => {
    grabbed = null;
    const h = host();
    serveIn(h.scope, [registerComponent('acc-example.chart', Grab)]);
    const port = h.connect();
    await act(async () => port.deliver(INIT));
    const controller = new AbortController();
    const settled = vi.fn();
    const call = (grabbed as unknown as Bridge)
      .call({ method: 'GET', path: '/slow', signal: controller.signal })
      .then(settled, settled);
    controller.abort(new Error('gone'));
    port.deliver({ type: 'reply', id: 1, ok: true, result: { status: 200, headers: {}, body: new ArrayBuffer(0) } });
    await call;
    expect(settled).toHaveBeenCalledTimes(1);
    expect(settled.mock.calls[0]?.[0]).toEqual(new Error('gone'));
  });
});
