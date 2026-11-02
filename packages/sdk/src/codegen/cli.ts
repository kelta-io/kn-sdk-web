import { readFile, writeFile } from 'node:fs/promises';
import { type ApiClient, createApiClient } from '../http/client.ts';
import { SLUG_PATTERN } from '../http/destination.ts';
import { tokenSession } from '../http/session.ts';
import { generateTypes } from './generate.ts';
import { schemasFromApi, schemasFromDir } from './sources.ts';

const USAGE =
  'Usage: kn-sdk-types (--base-url <https://host/slug> [--token-env NAME] | --schemas <dir>) --out <file> [--check]';
export async function main(
  args: readonly string[],
  environment: Readonly<Record<string, string | undefined>> = process.env,
): Promise<number> {
  const options = new Map<string, string>();
  let check = false;
  for (let index = 0; index < args.length; index += 1) {
    const key = args[index];
    if (key === '--') continue;
    if (key === '--check' && !check) {
      check = true;
      continue;
    }
    if (
      key === undefined ||
      !['--base-url', '--schemas', '--out', '--token-env'].includes(key) ||
      options.has(key) ||
      args[index + 1] === undefined ||
      args[index + 1]?.startsWith('--')
    ) {
      console.error(USAGE);
      return 2;
    }
    options.set(key, args[index + 1] ?? '');
    index += 1;
  }
  const base = options.get('--base-url'),
    directory = options.get('--schemas'),
    output = options.get('--out');
  if (
    !output ||
    (base === undefined) === (directory === undefined) ||
    (directory !== undefined && options.has('--token-env'))
  ) {
    console.error(USAGE);
    return 2;
  }
  let client: ApiClient | undefined;
  let token: string | undefined;
  const redact = (message: string) => (token ? message.replaceAll(token, '[redacted]') : message);
  if (base !== undefined) {
    token = environment[options.get('--token-env') ?? 'KN_TOKEN'];
    if (!token) {
      console.error('A token environment variable is required');
      return 2;
    }
    try {
      const url = new URL(base);
      const slug = url.pathname.replace(/^\//, '').replace(/\/$/, '');
      if (!SLUG_PATTERN.test(slug) || url.search || url.hash || url.username || url.password)
        throw new TypeError('Invalid base URL');
      client = createApiClient({ origin: url.origin, slug, timeoutMs: () => 30_000, session: tokenSession(token) });
    } catch {
      console.error(USAGE);
      return 2;
    }
  }
  try {
    const inputs = client === undefined ? await schemasFromDir(directory ?? '') : await schemasFromApi(client);
    const generated = generateTypes(inputs);
    if (check) {
      let current: string | undefined;
      try {
        current = await readFile(output, 'utf8');
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
      }
      if (current !== generated) {
        console.error('Generated types are stale');
        return 1;
      }
    } else {
      await writeFile(output, generated);
    }
    console.log(
      redact(
        `Processed ${inputs.length} collection schemas: ${inputs
          .map((input) => input.name)
          .sort()
          .join(', ')}`,
      ),
    );
    return 0;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Type generation failed';
    console.error(redact(message));
    return 1;
  }
}
if (import.meta.main) process.exitCode = await main(process.argv.slice(2));
