/**
 * The theme editor's colors (spec p2/23 → Editor): a color input per token and mode, a contrast
 * readout per pair, a preview of the catalog's common surfaces and a warning for a logo the CSP
 * would block. Controlled and API-free: the view reads and writes `ui-themes` through its own
 * data sources and actions, and binds `value`, `logo` and `imageOrigins` (`edge.image-origins`).
 */
import type { UiThemeLogo, UiThemeTokens } from '@kn/sdk';
import {
  applyTokens,
  Badge,
  Button,
  Card,
  COLOR_TOKENS,
  CONTRAST_PAIRS,
  type ColorToken,
  contrastRatio,
  DARK,
  Field,
  Icon,
  Input,
  LIGHT,
  Section,
  type TokenMap,
  useT,
} from '@kn/ui';
import { type ReactNode, useId, useLayoutEffect, useRef, useState } from 'react';

const MODES = ['light', 'dark'] as const;
type Mode = (typeof MODES)[number];

/** What `ui-theme-tokens.v1` admits: lower-case `#rrggbb` and nothing else. */
const COLOR = /^#[0-9a-f]{6}$/;

export interface ThemeTokensProps {
  /** Both modes' complete color maps. Absent or null: the built-in maps. */
  readonly value?: UiThemeTokens | null | undefined;
  /** The theme's logo, checked against `imageOrigins`. */
  readonly logo?: UiThemeLogo | null | undefined;
  /** The origins the shell's CSP lets images load from (`edge.image-origins`). */
  readonly imageOrigins?: readonly string[] | undefined;
  /** Every accepted edit: both modes' complete maps. */
  readonly onChange?: ((tokens: UiThemeTokens) => void) | undefined;
  readonly testId?: string | undefined;
}

/** Both maps complete: the built-in value fills a token the value lacks (a later catalog token). */
function complete(value: UiThemeTokens | null | undefined): UiThemeTokens {
  return { light: { ...LIGHT, ...value?.light }, dark: { ...DARK, ...value?.dark } };
}

function originOf(url: string): string | null {
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/** The modes whose logo comes from an origin the CSP does not list. */
function blockedLogos(
  logo: UiThemeLogo | null,
  imageOrigins: readonly string[],
): readonly { readonly mode: Mode; readonly origin: string }[] {
  if (logo === null) {
    return [];
  }
  const allowed = new Set(imageOrigins.map(originOf).filter((origin) => origin !== null));
  const logos: readonly (readonly [Mode, string])[] = [
    ['light', logo.light],
    ...(logo.dark === undefined ? [] : [['dark', logo.dark] as const]),
  ];
  return logos.flatMap(([mode, url]) => {
    const origin = originOf(url);
    return origin !== null && allowed.has(origin) ? [] : [{ mode, origin: origin ?? url }];
  });
}

export function ThemeTokens({
  value,
  logo = null,
  imageOrigins = [],
  onChange,
  testId = 'theme-tokens',
}: ThemeTokensProps): ReactNode {
  const t = useT();
  const id = useId();
  const incoming = JSON.stringify(value ?? null);
  const [seen, setSeen] = useState(incoming);
  const [tokens, setTokens] = useState<UiThemeTokens>(() => complete(value));
  // What the user typed that is not a color yet, by `<mode>:<token>`.
  const [drafts, setDrafts] = useState<Readonly<Record<string, string>>>({});
  if (seen !== incoming) {
    setSeen(incoming);
    setTokens(complete(value));
    setDrafts({});
  }

  const edit = (mode: Mode, token: ColorToken, typed: string): void => {
    const key = `${mode}:${token}`;
    const color = typed.trim().toLowerCase();
    if (!COLOR.test(color)) {
      setDrafts((current) => ({ ...current, [key]: typed }));
      return;
    }
    setDrafts(({ [key]: _, ...rest }) => rest);
    const next = { ...tokens, [mode]: { ...tokens[mode], [token]: color } };
    setTokens(next);
    onChange?.(next);
  };

  const modeLabel = (mode: Mode): string =>
    mode === 'light' ? t('blocks.themeTokens.mode.light') : t('blocks.themeTokens.mode.dark');
  const blocked = blockedLogos(logo, imageOrigins);

  return (
    <div data-testid={testId} className="flex flex-col gap-4">
      {blocked.map(({ mode, origin }) => (
        <p
          key={mode}
          data-testid={`theme-logo-warning-${mode}`}
          className="flex items-center gap-2 rounded-md border border-warning bg-surface p-2 text-warning text-sm"
        >
          <Icon name="triangle-alert" className="size-4 shrink-0" />
          {t('blocks.themeTokens.logoBlocked', { mode: modeLabel(mode), origin })}
        </p>
      ))}
      {MODES.map((mode) => (
        <Section key={mode} title={modeLabel(mode)}>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {COLOR_TOKENS.map((token) => {
              const color = tokens[mode][token];
              const draft = drafts[`${mode}:${token}`];
              const inputId = `${id}-${mode}-${token}`;
              return (
                <Field
                  key={token}
                  id={inputId}
                  label={t('blocks.themeTokens.token', { token, mode })}
                  error={draft === undefined ? null : t('blocks.themeTokens.invalidColor')}
                >
                  {(aria) => (
                    <div className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className="size-6 shrink-0 rounded-sm border border-border"
                        style={{ backgroundColor: color }}
                      />
                      <Input
                        {...aria}
                        className="font-mono"
                        spellCheck={false}
                        autoComplete="off"
                        maxLength={7}
                        value={draft ?? color}
                        onChange={(event) => edit(mode, token, event.target.value)}
                      />
                    </div>
                  )}
                </Field>
              );
            })}
          </div>
          <Contrast mode={mode} map={tokens[mode]} />
          <Preview mode={mode} label={modeLabel(mode)} map={tokens[mode]} />
        </Section>
      ))}
    </div>
  );
}

function Contrast({ mode, map }: { readonly mode: Mode; readonly map: TokenMap }): ReactNode {
  const t = useT();
  return (
    <ul aria-label={t('blocks.themeTokens.contrast')} className="grid grid-cols-1 gap-1 sm:grid-cols-2 lg:grid-cols-3">
      {CONTRAST_PAIRS.map(({ fg, bg, min }) => {
        const ratio = contrastRatio(map[fg], map[bg]);
        const pass = ratio >= min;
        return (
          <li
            key={`${fg}-${bg}`}
            data-testid={`contrast-${fg}-${bg}-${mode}`}
            data-pass={pass}
            className="flex items-center justify-between gap-2 text-fg text-sm"
          >
            <span>{t('blocks.themeTokens.pair', { fg, bg })}</span>
            <span className="flex items-center gap-2">
              <span className="font-mono">{t('blocks.themeTokens.ratio', { ratio: ratio.toFixed(2) })}</span>
              <Badge tone={pass ? 'success' : 'danger'}>
                {pass
                  ? t('blocks.themeTokens.pass', { min: String(min) })
                  : t('blocks.themeTokens.fail', { min: String(min) })}
              </Badge>
            </span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * The catalog's common surfaces in one mode's colors: the map is set on this element only,
 * through CSSOM (`applyTokens`), never on `<html>` and never as a style element.
 */
function Preview({
  mode,
  label,
  map,
}: {
  readonly mode: Mode;
  readonly label: string;
  readonly map: TokenMap;
}): ReactNode {
  const t = useT();
  const ref = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    if (ref.current !== null) {
      applyTokens(map, ref.current);
    }
  }, [map]);
  return (
    <section
      ref={ref}
      aria-label={t('blocks.themeTokens.preview', { mode: label })}
      data-theme={mode}
      data-testid={`theme-preview-${mode}`}
      className="flex flex-col gap-2 rounded-md border border-border bg-bg p-3 text-fg"
    >
      <p className="text-fg">{t('blocks.themeTokens.sample.text')}</p>
      <p className="text-muted-fg">{t('blocks.themeTokens.sample.mutedText')}</p>
      <Card>{t('blocks.themeTokens.sample.surface')}</Card>
      <p className="rounded-md bg-muted p-2 text-fg">{t('blocks.themeTokens.sample.muted')}</p>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button">{t('blocks.themeTokens.sample.primary')}</Button>
        <Button type="button" variant="secondary">
          {t('blocks.themeTokens.sample.secondary')}
        </Button>
        <Button type="button" variant="danger">
          {t('blocks.themeTokens.sample.danger')}
        </Button>
        <Button type="button" variant="link">
          {t('blocks.themeTokens.sample.link')}
        </Button>
      </div>
      <Input
        aria-label={t('blocks.themeTokens.sample.input', { mode: label })}
        placeholder={t('blocks.themeTokens.sample.placeholder')}
        className="max-w-sm"
      />
      <p className="text-danger">{t('blocks.themeTokens.sample.error')}</p>
      <p className="text-success">{t('blocks.themeTokens.sample.success')}</p>
      <p className="text-warning">{t('blocks.themeTokens.sample.warning')}</p>
    </section>
  );
}
