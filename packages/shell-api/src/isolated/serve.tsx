// The frame side of `ui-bridge.v1` (kn-dev spec p4/14 C13, C19, Annex B, Annex E): what an
// isolated module's entry runs in its sandboxed frame. `serve` posts `hello` to `parent` and
// repeats it every 100 ms until it takes a port; it takes a window message as `connect` only from
// `window.parent`, in the exact shape, with exactly one port, once (a sibling frame can post to
// `parent.frames[i]`, so anything else could hand this frame a port that is not the shell's).
// Then it mounts the component `init` names into `#kn-module-root`, re-renders on `props` and
// `context`, reports its height, and answers the component's `useBridge()` calls over the port.
// It reads no storage and no cookie, and touches nothing of `parent` but `postMessage`.
import {
  applyTokens,
  createTranslate,
  I18nProvider,
  type Messages,
  type TokenMap,
  type Translate,
  uiMessages,
} from '@kn/ui';
import { type ComponentType, createContext, createElement, type ReactNode, useContext } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { registerComponent as registerAny } from '../register.ts';
import {
  BRIDGE_LIMITS,
  type BridgeErrorCode,
  type BridgeTheme,
  type CallMethod,
  type CallRequestHeader,
  type CallResult,
  type ContextMessage,
  type Direction,
  type FrameMessage,
  HELLO,
  hostMessage,
  type InitMessage,
  isCallResult,
  isHandshake,
  type JsonValue,
  MAX_REQUEST_ID,
} from './protocol.ts';

/** What an isolated block renders with: no slot, storage key or record form control. */
export interface IsolatedComponentProps<P extends object = Readonly<Record<string, unknown>>> {
  /** The node's `view-node-<id>`. */
  readonly testId: string;
  /** Resolved and checked against the component's contract by the shell. */
  readonly props: Readonly<P>;
  /** Emits one of the events the component's contract declares. */
  readonly emit: (event: string, payload?: JsonValue) => void;
}

/** One block of an isolated bundle: `registerComponent`'s value. */
export interface IsolatedBlock {
  readonly key: string;
  readonly kind: 'block';
  readonly value: ComponentType<IsolatedComponentProps>;
}

/**
 * Registers one isolated block under `key` (a frozen `{key, kind: "block", value}`). An isolated
 * bundle exposes blocks only (spec p4/14 I1): a `RecordAction` throws.
 */
export function registerComponent<P extends object>(
  key: string,
  value: ComponentType<IsolatedComponentProps<P>>,
): IsolatedBlock {
  const registered = registerAny(key, value as unknown as Parameters<typeof registerAny>[1]);
  if (registered.kind !== 'block') {
    throw new TypeError(`registerComponent: ${key} is a record action; an isolated bundle exposes blocks only`);
  }
  return registered as unknown as IsolatedBlock;
}

/** A failed bridge request: the reply's `code` and `detail`. */
export class BridgeError extends Error {
  override readonly name = 'BridgeError';
  readonly code: BridgeErrorCode;
  readonly detail: string;
  constructor(code: BridgeErrorCode, detail: string) {
    super(`${code}: ${detail}`);
    this.code = code;
    this.detail = detail;
  }
}

export interface BridgeCallRequest {
  readonly method: CallMethod;
  /** Relative to the module's route prefix: `/` or `/`-led segments (Annex B's path grammar). */
  readonly path: string;
  readonly query?: readonly (readonly [string, string])[];
  readonly headers?: Readonly<Partial<Record<CallRequestHeader, string>>>;
  /** Only with `POST`, `PUT`, `PATCH` and `DELETE`. */
  readonly body?: string | ArrayBuffer;
  /** Aborting sends `cancel` and rejects with the signal's reason. */
  readonly signal?: AbortSignal;
}

export interface Bridge {
  /** Calls one of this module's own routes as the person using the page. */
  call(request: BridgeCallRequest): Promise<CallResult>;
  /** Opens one of this module's own pages by route name; needs the person's focus in the frame. */
  navigate(route: string, params?: Readonly<Record<string, string>>): Promise<void>;
  /** Emits a contract event to the node's `on` handler. */
  emit(event: string, payload?: JsonValue): void;
}

export interface ModuleContext {
  readonly theme: BridgeTheme;
  readonly locale: string;
  readonly direction: Direction;
  /** The module's own copy (`module.<moduleId>.…`), then `@kn/ui`'s. */
  readonly t: Translate;
}

const BridgeContext = createContext<Bridge | null>(null);
const ModuleContextContext = createContext<ModuleContext | null>(null);

export function useBridge(): Bridge {
  const bridge = useContext(BridgeContext);
  if (bridge === null) {
    throw new Error('useBridge: only inside a component that serve() mounted');
  }
  return bridge;
}

export function useModuleContext(): ModuleContext {
  const context = useContext(ModuleContextContext);
  if (context === null) {
    throw new Error('useModuleContext: only inside a component that serve() mounted');
  }
  return context;
}

/** The port end the frame keeps: the parts of `MessagePort` `serve` uses. */
export interface BridgePort {
  postMessage(message: unknown): void;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  start(): void;
  close(): void;
}

/** The window `serve` runs in: the parts it uses, so a test can script the host. */
export interface FrameScope {
  readonly parent: { postMessage(message: unknown, targetOrigin: string): void };
  readonly document: Document;
  addEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  removeEventListener(type: 'message', listener: (event: MessageEvent) => void): void;
  setInterval(handler: () => void, ms: number): number;
  clearInterval(id: number): void;
  readonly ResizeObserver?: typeof ResizeObserver;
}

interface Pending {
  readonly kind: 'call' | 'navigate';
  resolve(value: unknown): void;
  reject(error: unknown): void;
}

const clampHeight = (height: number): number => Math.min(BRIDGE_LIMITS.maxHeight, Math.max(0, Math.ceil(height)));

/** Applies the theme's tokens as CSS custom properties, the color scheme, `lang` and `dir`. */
function applyContext(root: HTMLElement, context: Pick<ContextMessage, 'theme' | 'locale' | 'direction'>): void {
  applyTokens(context.theme.tokens as Partial<TokenMap>, root);
  root.dataset.theme = context.theme.colorScheme;
  root.style.colorScheme = context.theme.colorScheme;
  root.lang = context.locale;
  root.dir = context.direction;
}

/** Serves `components` in `scope` (the frame's window). `serve` is this on `window`. */
export function serveIn(scope: FrameScope, components: readonly IsolatedBlock[]): void {
  const byKey = new Map(components.map((component) => [component.key, component] as const));
  // Read once: the handshake compares `event.source` with this window and nothing else.
  const parent = scope.parent;
  const document = scope.document;
  let port: BridgePort | null = null;
  let root: Root | null = null;
  let component: IsolatedBlock | null = null;
  let testId = '';
  let props: Readonly<Record<string, unknown>> = {};
  let context: ModuleContext | null = null;
  let copy: Messages = {};
  let lastHeight = -1;
  let nextId = 1;
  const pending = new Map<number, Pending>();

  const send = (message: FrameMessage): void => {
    port?.postMessage(message);
  };

  const allocateId = (): number => {
    for (;;) {
      const id = nextId;
      nextId = nextId >= MAX_REQUEST_ID ? 1 : nextId + 1;
      if (!pending.has(id)) {
        return id;
      }
    }
  };

  const request = (
    kind: Pending['kind'],
    build: (id: number) => FrameMessage,
    signal: AbortSignal | undefined,
  ): Promise<unknown> =>
    new Promise((resolve, reject) => {
      if (port === null) {
        reject(new BridgeError('SESSION_ENDED', 'The bridge is not connected'));
        return;
      }
      if (signal?.aborted === true) {
        reject(signal.reason);
        return;
      }
      const id = allocateId();
      const onAbort = (): void => {
        if (pending.delete(id)) {
          send({ type: 'cancel', id });
          reject(signal?.reason);
        }
      };
      pending.set(id, {
        kind,
        resolve: (value) => {
          signal?.removeEventListener('abort', onAbort);
          resolve(value);
        },
        reject: (error) => {
          signal?.removeEventListener('abort', onAbort);
          reject(error);
        },
      });
      signal?.addEventListener('abort', onAbort, { once: true });
      send(build(id));
    });

  const emit = (event: string, payload: JsonValue = null): void => {
    send({ type: 'emit', event, payload });
  };

  const bridge: Bridge = Object.freeze({
    call: async (call: BridgeCallRequest): Promise<CallResult> => {
      const result = await request(
        'call',
        (id) => ({
          type: 'call',
          id,
          method: call.method,
          path: call.path,
          query: (call.query ?? []).map(([name, value]) => [name, value] as const),
          headers: { ...(call.headers ?? {}) },
          ...(call.body === undefined ? {} : { body: call.body }),
        }),
        call.signal,
      );
      return result as CallResult;
    },
    navigate: async (route: string, params: Readonly<Record<string, string>> = {}): Promise<void> => {
      await request('navigate', (id) => ({ type: 'navigate', id, route, params: { ...params } }), undefined);
    },
    emit,
  });

  const reportHeight = (): void => {
    const mount = document.getElementById('kn-module-root');
    if (mount === null || port === null) {
      return;
    }
    const height = clampHeight(mount.getBoundingClientRect().height);
    if (height !== lastHeight) {
      lastHeight = height;
      send({ type: 'resize', height });
    }
  };

  const render = (): void => {
    if (root === null || context === null) {
      return;
    }
    let tree: ReactNode = null;
    if (component !== null) {
      tree = createElement(component.value, { testId, props, emit });
    }
    const messages: Messages = { ...uiMessages, ...copy };
    root.render(
      <BridgeContext.Provider value={bridge}>
        <ModuleContextContext.Provider value={context}>
          <I18nProvider messages={messages} locale={context.locale}>
            {tree}
          </I18nProvider>
        </ModuleContextContext.Provider>
      </BridgeContext.Provider>,
    );
  };

  const takeContext = (message: Pick<ContextMessage, 'theme' | 'locale' | 'direction' | 'messages'>): void => {
    applyContext(document.documentElement, message);
    copy = message.messages;
    context = Object.freeze({
      theme: message.theme,
      locale: message.locale,
      direction: message.direction,
      t: createTranslate({ ...uiMessages, ...copy }, message.locale),
    });
  };

  const onInit = (message: InitMessage): void => {
    const mount = document.getElementById('kn-module-root');
    if (mount === null) {
      console.error('serve: the frame document has no #kn-module-root');
      return;
    }
    component = byKey.get(message.key) ?? null;
    if (component === null) {
      console.error('serve: init names a component this entry does not serve');
    }
    testId = message.testId;
    props = message.props;
    takeContext(message);
    document.body.style.margin = '0';
    root = createRoot(mount);
    render();
    // A ResizeObserver reports once when it starts observing, then on every change of size.
    const Observer = scope.ResizeObserver;
    if (Observer !== undefined) {
      new Observer(reportHeight).observe(mount);
    }
  };

  const onReply = (id: number, ok: boolean, result: unknown, code?: BridgeErrorCode, detail?: string): void => {
    const open = pending.get(id);
    if (open === undefined) {
      return;
    }
    pending.delete(id);
    if (!ok) {
      open.reject(new BridgeError(code ?? 'BRIDGE_INVALID', detail ?? ''));
    } else if (open.kind === 'call' && !isCallResult(result)) {
      open.reject(new BridgeError('BRIDGE_INVALID', 'The reply is not a call result'));
    } else {
      open.resolve(open.kind === 'call' ? result : undefined);
    }
  };

  const onPortMessage = (event: MessageEvent): void => {
    const message = hostMessage(event.data);
    if (message === null) {
      return;
    }
    switch (message.type) {
      case 'init':
        if (root === null) {
          onInit(message);
        }
        return;
      case 'props':
        if (root !== null) {
          props = message.props;
          render();
        }
        return;
      case 'context':
        if (root !== null) {
          takeContext(message);
          render();
        }
        return;
      case 'reply':
        if (message.ok) {
          onReply(message.id, true, message.result);
        } else {
          onReply(message.id, false, undefined, message.error.code, message.error.detail);
        }
        return;
    }
  };

  const hello = (): void => {
    parent.postMessage(HELLO, '*');
  };
  const timer = scope.setInterval(hello, BRIDGE_LIMITS.helloIntervalMs);

  const onWindowMessage = (event: MessageEvent): void => {
    if (
      port !== null ||
      event.source !== parent ||
      !isHandshake(event.data, 'connect') ||
      event.ports.length !== 1 ||
      event.ports[0] === undefined
    ) {
      return;
    }
    port = event.ports[0] as unknown as BridgePort;
    scope.clearInterval(timer);
    scope.removeEventListener('message', onWindowMessage);
    port.addEventListener('message', onPortMessage);
    port.start();
  };

  scope.addEventListener('message', onWindowMessage);
  hello();
}

/**
 * The frame side of an isolated module's entry (spec p4/14 C19): `serve(chart)` once, with the
 * `registerComponent` value of the component this entry exposes.
 */
export function serve(...components: IsolatedBlock[]): void {
  serveIn(globalThis.window as unknown as FrameScope, components);
}
