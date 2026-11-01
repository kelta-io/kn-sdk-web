/**
 * The Trusted Types `default` policy the stories run under: the same rule as kn-shell's
 * `src/boot/trustedTypes.ts` (spec p1/11 → Security headers). `createHTML` passes exactly the
 * static style strings Radix assigns through `dangerouslySetInnerHTML` and throws on anything
 * else; `createScript` and `createScriptURL` always throw. A library upgrade that adds an HTML
 * sink fails the story check. Keep the list equal to kn-shell's.
 */
export const KNOWN_STYLE_HTML: readonly string[] = [
  // radix-ui Select (SelectViewport)
  '[data-radix-select-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-select-viewport]::-webkit-scrollbar{display:none}',
  // radix-ui ScrollArea (ScrollAreaViewport)
  '[data-radix-scroll-area-viewport]{scrollbar-width:none;-ms-overflow-style:none;-webkit-overflow-scrolling:touch;}[data-radix-scroll-area-viewport]::-webkit-scrollbar{display:none}',
];

interface TrustedTypePolicyFactoryLike {
  createPolicy(
    name: string,
    rules: {
      createHTML: (input: string) => string;
      createScript: (input: string) => string;
      createScriptURL: (input: string) => string;
    },
  ): unknown;
}

export function registerDefaultPolicy(): void {
  const factory = (globalThis as { trustedTypes?: TrustedTypePolicyFactoryLike }).trustedTypes;
  if (factory === undefined) {
    return;
  }
  factory.createPolicy('default', {
    createHTML: (input) => {
      if (KNOWN_STYLE_HTML.includes(input)) {
        return input;
      }
      throw new TypeError('Trusted Types: this HTML is not on the list of known static styles');
    },
    createScript: () => {
      throw new TypeError('Trusted Types: scripts are never created from strings');
    },
    createScriptURL: () => {
      throw new TypeError('Trusted Types: script URLs are never created from strings');
    },
  });
}
