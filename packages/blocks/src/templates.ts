/**
 * The tenant's message templates as the email step offers them (kn-dev spec p3/10 C15): per key,
 * the variant the tenant's default locale chooses, as kn-notify chooses one for a send without a
 * locale (spec p2/07): `users.locale.default`, its primary language, then
 * `notify.templates.default-locale`. Tags compare in ASCII lower case with `_` as `-`.
 */
import { type ApiClient, fetchAllPages, type JsonApiResource } from '@kn/sdk';
import { useApi } from '@kn/sdk/react';
import { type UseQueryResult, useQuery } from '@tanstack/react-query';

/** One `message-templates` variant: the members a form reads. */
export interface TemplateVariant {
  readonly key: string;
  readonly locale: string;
  readonly name: string;
  readonly variables: unknown;
}

/** Each key once, sorted, with the variant its default locale chooses (`undefined`: none matches). */
export type TemplateKeys = ReadonlyMap<string, TemplateVariant | undefined>;

const TENANT_LOCALE = 'users.locale.default';
const MODULE_LOCALE = 'notify.templates.default-locale';

/** A tag in comparison form, or `undefined` outside spec p2/07's grammar. */
export function normalizeLocale(tag: unknown): string | undefined {
  if (typeof tag !== 'string' || tag.length > 35 || !/^[\x20-\x7e]*$/.test(tag)) {
    return undefined;
  }
  const normalized = tag.replaceAll('_', '-').toLowerCase();
  const [language = '', ...parts] = normalized.split('-');
  return /^[a-z]{2,3}$/.test(language) && parts.every((part) => /^[a-z0-9]{2,8}$/.test(part)) ? normalized : undefined;
}

/** The lookup order of a send without a locale: the tenant's default, its language, the module's default. */
export function localeCandidates(tenantDefault: unknown, moduleDefault: unknown): readonly string[] {
  const candidates: string[] = [];
  const first = normalizeLocale(tenantDefault);
  if (first !== undefined) {
    candidates.push(first);
    const primary = first.split('-')[0] ?? first;
    if (!candidates.includes(primary)) {
      candidates.push(primary);
    }
  }
  const fallback = normalizeLocale(moduleDefault);
  if (fallback !== undefined && !candidates.includes(fallback)) {
    candidates.push(fallback);
  }
  return candidates;
}

/** Each key's chosen variant: the first candidate a variant's locale matches. */
export function chooseVariants(variants: readonly TemplateVariant[], candidates: readonly string[]): TemplateKeys {
  const byKey = new Map<string, Map<string, TemplateVariant>>();
  for (const variant of variants) {
    const locales = byKey.get(variant.key) ?? new Map<string, TemplateVariant>();
    const locale = normalizeLocale(variant.locale);
    if (locale !== undefined && !locales.has(locale)) {
      locales.set(locale, variant);
    }
    byKey.set(variant.key, locales);
  }
  return new Map(
    [...byKey.keys()]
      .sort()
      .map((key) => [key, candidates.map((candidate) => byKey.get(key)?.get(candidate)).find(Boolean)] as const),
  );
}

const text = (value: unknown): string => (typeof value === 'string' ? value : '');

async function readTemplateKeys(client: ApiClient, signal: AbortSignal): Promise<TemplateKeys> {
  const [rows, settings] = await Promise.all([
    fetchAllPages<JsonApiResource>(
      client,
      '/api/message-templates',
      { 'fields[message-templates]': 'key,locale,name,variables', sort: 'key' },
      { signal },
    ),
    client.get<{ readonly data: readonly JsonApiResource[] }>('/api/admin/settings', {
      query: { 'filter[key][in]': `${TENANT_LOCALE},${MODULE_LOCALE}` },
      signal,
    }),
  ]);
  const setting = (key: string): unknown =>
    settings.data.data.find((item) => item.attributes?.key === key)?.attributes?.value;
  const variants = rows.map(({ attributes = {} }) => ({
    key: text(attributes.key),
    locale: text(attributes.locale),
    name: text(attributes.name),
    variables: attributes.variables,
  }));
  return chooseVariants(
    variants.filter((variant) => variant.key !== ''),
    localeCandidates(setting(TENANT_LOCALE), setting(MODULE_LOCALE)),
  );
}

/**
 * The tenant's template keys, read again whenever the window is focused: an author who made a
 * template in another tab comes back to a list that has it.
 */
export function useTemplateKeys(enabled: boolean): UseQueryResult<TemplateKeys> {
  const client = useApi();
  return useQuery({
    queryKey: ['kn', client.slug, 'records', 'message-templates', 'template-keys'],
    queryFn: ({ signal }) => readTemplateKeys(client, signal),
    enabled,
    refetchOnWindowFocus: 'always',
    retry: false,
  });
}
