/**
 * Messages (spec p1/11 → C15, Catalog v0): every user-visible string is a key with an English
 * message. `t(key, vars)` fills `{name}` placeholders; a plural message is chosen with
 * `Intl.PluralRules` from `vars.count`. No i18next: this small function is the whole runtime.
 * Tenant overlays and other languages come later (`shell.i18n-bundles`).
 */
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { uiMessages } from './messages.ts';

export type PluralMessage = Readonly<Partial<Record<Intl.LDMLPluralRule, string>>> & { readonly other: string };
export type Message = string | PluralMessage;
export type Messages = Readonly<Record<string, Message>>;
export type TranslateVars = Readonly<Record<string, string | number>>;
export type Translate = (key: string, vars?: TranslateVars) => string;

function fill(template: string, vars: TranslateVars | undefined, numberFormat: Intl.NumberFormat): string {
  if (vars === undefined) {
    return template;
  }
  return template.replace(/\{(\w+)\}/g, (match, name: string) => {
    const value = vars[name];
    if (value === undefined) {
      return match;
    }
    return typeof value === 'number' ? numberFormat.format(value) : value;
  });
}

export function createTranslate(messages: Messages, locale = 'en'): Translate {
  const plurals = new Intl.PluralRules(locale);
  const numbers = new Intl.NumberFormat(locale);
  return (key, vars) => {
    const message = messages[key];
    if (message === undefined) {
      console.warn(`i18n: no message for '${key}'`);
      return key;
    }
    if (typeof message === 'string') {
      return fill(message, vars, numbers);
    }
    const count = vars?.count;
    const rule = typeof count === 'number' ? plurals.select(count) : 'other';
    return fill(message[rule] ?? message.other, vars, numbers);
  };
}

const TranslateContext = createContext<Translate | null>(null);
const MessagesContext = createContext<Messages | null>(null);

export interface I18nProviderProps {
  readonly messages: Messages;
  readonly locale?: string;
  readonly children: ReactNode;
}

export function I18nProvider({ messages, locale, children }: I18nProviderProps): ReactNode {
  const translate = useMemo(() => createTranslate(messages, locale), [messages, locale]);
  return (
    <MessagesContext.Provider value={messages}>
      <TranslateContext.Provider value={translate}>{children}</TranslateContext.Provider>
    </MessagesContext.Provider>
  );
}

/** The current `t`. Outside an `I18nProvider` it reads `uiMessages` only. */
export function useT(): Translate {
  const translate = useContext(TranslateContext);
  return translate ?? fallback;
}

const fallback: Translate = createTranslate(uiMessages);

/**
 * The catalog `useT` reads, for a caller that must know whether a key has a message before it
 * translates one (a key chosen from data). Outside an `I18nProvider`, `uiMessages`. Read a key with
 * `Object.hasOwn`: the catalog may grow after the first render (a host adds data copy to it).
 */
export function useMessages(): Messages {
  return useContext(MessagesContext) ?? uiMessages;
}

/** The `{name}` placeholders of a message, each once, in order (a plural message: all its forms). */
export function messagePlaceholders(message: Message): readonly string[] {
  const forms = typeof message === 'string' ? [message] : Object.values(message);
  const names = new Set<string>();
  for (const form of forms) {
    for (const match of (form ?? '').matchAll(/\{(\w+)\}/g)) {
      names.add(match[1] ?? '');
    }
  }
  return [...names];
}
