// @kn/shell-api/isolated (kn-dev spec p4/14 C19, Annex E): the frame side of `ui-bridge.v1`, what
// an isolated module bundles. Nothing here reaches the shell's API, session or storage: the
// frame's one channel is the bridge, and its one authority is a call to its own module's routes.
export {
  BRIDGE_ERROR_CODES,
  BRIDGE_LIMITS,
  BRIDGE_PROTOCOL,
  type BridgeErrorCode,
  type BridgeTheme,
  CALL_ANSWER_HEADERS,
  CALL_METHODS,
  CALL_REQUEST_HEADERS,
  type CallMethod,
  type CallRequestHeader,
  type CallResult,
  type Direction,
  type JsonValue,
} from './protocol.ts';
export {
  type Bridge,
  type BridgeCallRequest,
  BridgeError,
  type IsolatedBlock,
  type IsolatedComponentProps,
  type ModuleContext,
  registerComponent,
  serve,
  useBridge,
  useModuleContext,
} from './serve.tsx';
