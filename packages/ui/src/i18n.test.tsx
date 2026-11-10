import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { createTranslate, I18nProvider, messagePlaceholders, useMessages, useT } from './i18n.tsx';
import { uiMessages } from './messages.ts';

describe('createTranslate', () => {
  const t = createTranslate({
    hello: 'Hello {name}',
    count: { one: '{count} record', other: '{count} records' },
    big: 'Total {n}',
  });

  it('fills placeholders and formats numbers', () => {
    expect(t('hello', { name: 'Sam' })).toBe('Hello Sam');
    expect(t('hello')).toBe('Hello {name}');
    expect(t('big', { n: 12345 })).toBe('Total 12,345');
  });

  it('picks the plural form with Intl.PluralRules', () => {
    expect(t('count', { count: 1 })).toBe('1 record');
    expect(t('count', { count: 2 })).toBe('2 records');
    expect(t('count', { count: 0 })).toBe('0 records');
    expect(t('count')).toBe('{count} records');
  });

  it('returns the key and warns for an unknown key', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(t('missing.key')).toBe('missing.key');
    expect(warn).toHaveBeenCalledWith(expect.stringContaining('missing.key'));
  });
});

function Greeting() {
  const t = useT();
  return <p>{t('hello', { name: 'Alex' })}</p>;
}

function Close() {
  return <p>{useT()('ui.dialog.close')}</p>;
}

describe('I18nProvider', () => {
  it('gives useT its messages', () => {
    render(
      <I18nProvider messages={{ hello: 'Hi {name}' }}>
        <Greeting />
      </I18nProvider>,
    );
    expect(screen.getByText('Hi Alex')).toBeInTheDocument();
  });

  it("falls back to the catalog's own messages outside a provider", () => {
    render(<Close />);
    expect(screen.getByText('Close')).toBeInTheDocument();
  });
});

function HasKey({ name }: { readonly name: string }) {
  return <p>{Object.hasOwn(useMessages(), name) ? 'yes' : 'no'}</p>;
}

describe('useMessages', () => {
  it("is the provider's catalog, else the catalog's own messages", () => {
    const { unmount } = render(
      <I18nProvider messages={{ hello: 'Hi' }}>
        <HasKey name="hello" />
      </I18nProvider>,
    );
    expect(screen.getByText('yes')).toBeInTheDocument();
    unmount();
    render(<HasKey name="hello" />);
    expect(screen.getByText('no')).toBeInTheDocument();
    expect(Object.hasOwn(uiMessages, 'ui.dialog.close')).toBe(true);
  });
});

describe('messagePlaceholders', () => {
  it("names each placeholder once, across a plural message's forms", () => {
    expect(messagePlaceholders('{a} at {b}, then {a}')).toEqual(['a', 'b']);
    expect(messagePlaceholders({ one: '{count} for {who}', other: '{count} items' })).toEqual(['count', 'who']);
    expect(messagePlaceholders('none')).toEqual([]);
  });
});
