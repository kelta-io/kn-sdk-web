// `ui-bridge.v1` (kn-dev spec p4/14 Annex B; kn-protocol `schemas/ui/ui-bridge.v1.schema.json`):
// the messages between the shell (the host side) and an isolated module frame (the frame side,
// `serve.tsx`), the handshake shapes and the protocol's limits. The frame side checks every host
// message against these shapes and drops one that does not match; the host checks the frame's.
// `serve.test.ts` runs kn-protocol's vectors (`ui-bridge-vectors.json`, vendored into
// `@kn/sdk`'s `src/schemas/`) through these checks and validates what the frame posts against
// the vendored schema. Two protocol rules shape the frame side: a `cancel` gets no reply, and
// neither does the call it cancels; and an `ArrayBuffer` is checked by its class, since the
// schema can only see an object with no own properties.
import type { UiBridgeMessageReplyCode } from '@kn/sdk';
import type { Messages } from '@kn/ui';

/** The protocol major. */
export const BRIDGE_PROTOCOL = 1;

/** Annex B → Limits: constants of the protocol, never settings (spec p4/14 C20, D8). */
export const BRIDGE_LIMITS = {
  /** From the frame element's first `load`, when no `hello` came yet. */
  handshakeTimeoutMs: 10_000,
  /** The frame side repeats `hello` this often until it takes a port. */
  helloIntervalMs: 100,
  framesPerPage: 32,
  resizePerSecond: 30,
  emitPerSecond: 20,
  /** A port message as JSON, its `body` excluded. */
  messageBytes: 262_144,
  callBodyBytes: 1_048_576,
  answerBodyBytes: 4_194_304,
  callsInFlight: 4,
  emitPayloadBytes: 65_536,
  maxHeight: 8192,
  queryPairs: 64,
  queryBytes: 2048,
  navigateParams: 16,
  navigateParamChars: 256,
  pathChars: 1024,
} as const;

/** Request ids are integers 1–2147483647, unique among a frame's open requests. */
export const MAX_REQUEST_ID = 2_147_483_647;

export const BRIDGE_ERROR_CODES = [
  'BRIDGE_INVALID',
  'BRIDGE_NOT_ALLOWED',
  'BRIDGE_BUSY',
  'BRIDGE_TOO_LARGE',
  'BRIDGE_UNSUPPORTED',
  'ROUTE_UNKNOWN',
  'SESSION_ENDED',
  'NETWORK',
] as const satisfies readonly UiBridgeMessageReplyCode[];
export type BridgeErrorCode = (typeof BRIDGE_ERROR_CODES)[number];

export const CALL_METHODS = ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE'] as const;
export type CallMethod = (typeof CALL_METHODS)[number];

/** The request headers a `call` may carry. */
export const CALL_REQUEST_HEADERS = ['content-type', 'accept', 'idempotency-key'] as const;
export type CallRequestHeader = (typeof CALL_REQUEST_HEADERS)[number];

/** The answer headers a `call`'s reply carries. */
export const CALL_ANSWER_HEADERS = ['content-type', 'content-disposition', 'content-language', 'retry-after'] as const;

export type JsonValue = null | boolean | number | string | readonly JsonValue[] | { readonly [key: string]: JsonValue };

// Handshake (window messages).

export interface HelloMessage {
  readonly kn: 'bridge';
  readonly type: 'hello';
  readonly protocol: 1;
}

export interface ConnectMessage {
  readonly kn: 'bridge';
  readonly type: 'connect';
  readonly protocol: 1;
}

export const HELLO: HelloMessage = Object.freeze({ kn: 'bridge', type: 'hello', protocol: BRIDGE_PROTOCOL });

// Port messages, host to frame.

export interface BridgeTheme {
  readonly colorScheme: 'light' | 'dark';
  /** The value of each `@kn/ui` design token, by token name (`bg`, `fg`, …). */
  readonly tokens: Readonly<Record<string, string>>;
}

export type Direction = 'ltr' | 'rtl';

export interface InitMessage {
  readonly type: 'init';
  readonly key: string;
  readonly testId: string;
  readonly props: Readonly<Record<string, unknown>>;
  readonly theme: BridgeTheme;
  readonly locale: string;
  readonly direction: Direction;
  /** The tenant's `ui-messages` under `module.<moduleId>.`, for the locale (a text or a plural map). */
  readonly messages: Messages;
}

export interface PropsMessage {
  readonly type: 'props';
  readonly props: Readonly<Record<string, unknown>>;
}

export interface ContextMessage {
  readonly type: 'context';
  readonly theme: BridgeTheme;
  readonly locale: string;
  readonly direction: Direction;
  readonly messages: Messages;
}

export interface CallResult {
  readonly status: number;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: ArrayBuffer;
}

export type ReplyMessage =
  | { readonly type: 'reply'; readonly id: number; readonly ok: true; readonly result: unknown }
  | {
      readonly type: 'reply';
      readonly id: number;
      readonly ok: false;
      readonly error: { readonly code: BridgeErrorCode; readonly detail: string };
    };

export type HostMessage = InitMessage | PropsMessage | ContextMessage | ReplyMessage;

// Port messages, frame to host.

export interface ResizeMessage {
  readonly type: 'resize';
  readonly height: number;
}

export interface EmitMessage {
  readonly type: 'emit';
  readonly event: string;
  readonly payload: JsonValue;
}

export interface NavigateMessage {
  readonly type: 'navigate';
  readonly id: number;
  readonly route: string;
  readonly params: Readonly<Record<string, string>>;
}

export interface CallMessage {
  readonly type: 'call';
  readonly id: number;
  readonly method: CallMethod;
  readonly path: string;
  readonly query: readonly (readonly [string, string])[];
  readonly headers: Readonly<Partial<Record<CallRequestHeader, string>>>;
  readonly body?: string | ArrayBuffer;
}

export interface CancelMessage {
  readonly type: 'cancel';
  readonly id: number;
}

export type FrameMessage = ResizeMessage | EmitMessage | NavigateMessage | CallMessage | CancelMessage;

// Checks of what the frame side receives.

const isPlainObject = (value: unknown): value is Readonly<Record<string, unknown>> => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
};

const hasExactly = (value: Readonly<Record<string, unknown>>, keys: readonly string[]): boolean => {
  const own = Object.keys(value);
  return own.length === keys.length && keys.every((key) => Object.hasOwn(value, key));
};

const isStringMap = (value: unknown): value is Readonly<Record<string, string>> =>
  isPlainObject(value) && Object.values(value).every((item) => typeof item === 'string');

/** The component key grammar (spec p2/09). */
const COMPONENT_KEY = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
/** `ui-message-catalog.v1` locale and key. */
const LOCALE = /^[a-z]{2,3}([_-][A-Za-z0-9]{2,8})*$/;
const MESSAGE_KEY = /^[a-z][a-zA-Z0-9]*(\.[a-zA-Z0-9-]+)+$/;
const TOKEN_NAME = /^[a-z][a-z0-9-]*$/;
const PLURAL_CATEGORIES = new Set(['zero', 'one', 'two', 'few', 'many', 'other']);

/** `ui-message-catalog.v1` text: a string, or a plural map with `other`. */
const isMessageText = (value: unknown): boolean =>
  typeof value === 'string' ||
  (isPlainObject(value) &&
    typeof value.other === 'string' &&
    Object.entries(value).every(([category, text]) => PLURAL_CATEGORIES.has(category) && typeof text === 'string'));

const isMessages = (value: unknown): value is Messages =>
  isPlainObject(value) &&
  Object.entries(value).every(([key, text]) => key.length <= 120 && MESSAGE_KEY.test(key) && isMessageText(text));

/** An `ArrayBuffer` of any realm (a structured clone arrives in the receiver's). */
export const isArrayBuffer = (value: unknown): value is ArrayBuffer =>
  value instanceof ArrayBuffer || Object.prototype.toString.call(value) === '[object ArrayBuffer]';

export const isRequestId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= MAX_REQUEST_ID;

/** Exactly `{kn: "bridge", type, protocol: 1}`. */
export function isHandshake(value: unknown, type: 'hello' | 'connect'): boolean {
  return (
    isPlainObject(value) &&
    hasExactly(value, ['kn', 'type', 'protocol']) &&
    value.kn === 'bridge' &&
    value.type === type &&
    value.protocol === BRIDGE_PROTOCOL
  );
}

function isTheme(value: unknown): value is BridgeTheme {
  return (
    isPlainObject(value) &&
    hasExactly(value, ['colorScheme', 'tokens']) &&
    (value.colorScheme === 'light' || value.colorScheme === 'dark') &&
    isPlainObject(value.tokens) &&
    Object.keys(value.tokens).length <= 500 &&
    Object.entries(value.tokens).every(
      ([name, token]) =>
        name.length <= 100 && TOKEN_NAME.test(name) && typeof token === 'string' && token.length <= 500,
    )
  );
}

const CONTEXT_KEYS = ['theme', 'locale', 'direction', 'messages'] as const;

function hasContext(value: Readonly<Record<string, unknown>>): boolean {
  return (
    isTheme(value.theme) &&
    typeof value.locale === 'string' &&
    value.locale.length <= 20 &&
    LOCALE.test(value.locale) &&
    (value.direction === 'ltr' || value.direction === 'rtl') &&
    isMessages(value.messages)
  );
}

/** A host message of `ui-bridge.v1`, or null when the value is none. */
export function hostMessage(value: unknown): HostMessage | null {
  if (!isPlainObject(value) || typeof value.type !== 'string') {
    return null;
  }
  switch (value.type) {
    case 'init':
      return hasExactly(value, ['type', 'key', 'testId', 'props', ...CONTEXT_KEYS]) &&
        typeof value.key === 'string' &&
        value.key.length <= 100 &&
        COMPONENT_KEY.test(value.key) &&
        typeof value.testId === 'string' &&
        value.testId.length >= 1 &&
        value.testId.length <= 200 &&
        isPlainObject(value.props) &&
        hasContext(value)
        ? (value as unknown as InitMessage)
        : null;
    case 'props':
      return hasExactly(value, ['type', 'props']) && isPlainObject(value.props)
        ? (value as unknown as PropsMessage)
        : null;
    case 'context':
      return hasExactly(value, ['type', ...CONTEXT_KEYS]) && hasContext(value)
        ? (value as unknown as ContextMessage)
        : null;
    case 'reply': {
      if (!isRequestId(value.id)) {
        return null;
      }
      if (value.ok === true) {
        return hasExactly(value, ['type', 'id', 'ok', 'result']) &&
          (isNavigateResult(value.result) || isCallResult(value.result))
          ? (value as unknown as ReplyMessage)
          : null;
      }
      const error = value.error;
      return value.ok === false &&
        hasExactly(value, ['type', 'id', 'ok', 'error']) &&
        isPlainObject(error) &&
        hasExactly(error, ['code', 'detail']) &&
        (BRIDGE_ERROR_CODES as readonly unknown[]).includes(error.code) &&
        typeof error.detail === 'string' &&
        error.detail.length <= 500
        ? (value as unknown as ReplyMessage)
        : null;
    }
    default:
      return null;
  }
}

/** A `navigate` reply's `result`: `{}`. */
export const isNavigateResult = (value: unknown): boolean => isPlainObject(value) && Object.keys(value).length === 0;

/** A `call` reply's `result`: `{status, headers, body}`, only the four answer headers, an `ArrayBuffer` body. */
export function isCallResult(value: unknown): value is CallResult {
  return (
    isPlainObject(value) &&
    hasExactly(value, ['status', 'headers', 'body']) &&
    typeof value.status === 'number' &&
    Number.isInteger(value.status) &&
    value.status >= 100 &&
    value.status <= 599 &&
    isStringMap(value.headers) &&
    Object.entries(value.headers).every(
      ([name, header]) => (CALL_ANSWER_HEADERS as readonly string[]).includes(name) && header.length <= 1024,
    ) &&
    isArrayBuffer(value.body)
  );
}
