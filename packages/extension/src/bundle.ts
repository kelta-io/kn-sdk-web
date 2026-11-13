// `kn-extension bundle` (kn-dev spec p4/11 → Guest SDKs): one entry module and everything it
// imports become a bundle, one UTF-8 ES module with no `import`, which the pinned engine then
// compiles as the platform does when it fetches a module version.
import { createHash } from 'node:crypto';
import { type RolldownLog, rolldown } from 'rolldown';
import { compileBundle, type Entry } from './run.ts';

/** A built bundle. */
export interface Bundle {
  /** The bundle's text; its UTF-8 bytes are what the manifest pins. */
  code: string;
  /** The lowercase hex `sha256` of the bytes: the manifest entry's `sha256`. */
  sha256: string;
  /** Which of `beforeSave`, `beforeDelete` and `validate` it exports. */
  exports: Entry[];
}

/** Why an entry gives no bundle. */
export class BundleFailure extends Error {
  override readonly name = 'BundleFailure';
}

/** The lowercase hex `sha256` of a text's UTF-8 bytes. */
export function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex');
}

/**
 * Bundles `entry` (JavaScript or TypeScript) into one ES module. The same sources and the same
 * `@kn/extension` give the same bytes on every machine. It refuses an entry whose bundle would keep
 * an `import` (a module that does not resolve, a Node built-in, a URL), one the engine does not
 * compile, and one that exports none of `beforeSave`, `beforeDelete` and `validate`.
 */
export async function bundle(entry: string): Promise<Bundle> {
  const unresolved: string[] = [];
  let code: string;
  try {
    const build = await rolldown({
      input: entry,
      platform: 'neutral',
      // No tsconfig is read: a bundle does not depend on where it is built.
      tsconfig: false,
      treeshake: true,
      // No `// <path>` comment per module: the bytes do not depend on where the sources are.
      experimental: { attachDebugInfo: 'none' },
      transform: { target: 'es2023' },
      logLevel: 'warn',
      onLog(_level, log: RolldownLog) {
        unresolved.push(log.message);
      },
    });
    const { output } = await build.generate({
      format: 'es',
      codeSplitting: false,
      minify: false,
      sourcemap: false,
      comments: { legal: false, annotation: false, jsdoc: false },
    });
    await build.close();
    const [chunk, ...rest] = output;
    if (rest.length > 0) {
      throw new BundleFailure(
        `${entry} gives ${output.length} files, not one module: ${rest.map((file) => file.fileName).join(', ')}`,
      );
    }
    const kept = [...chunk.imports, ...chunk.dynamicImports];
    if (kept.length > 0) {
      throw new BundleFailure(
        `${entry}: the bundle would keep an import of ${kept.join(', ')}. A bundle is one module with no import: the engine has no module loader.`,
      );
    }
    code = chunk.code;
  } catch (error) {
    if (error instanceof BundleFailure) {
      throw error;
    }
    throw new BundleFailure(`${entry} does not bundle: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (unresolved.length > 0) {
    throw new BundleFailure(`${entry} does not bundle: ${unresolved.join('\n')}`);
  }
  return { code, ...(await checkBundle(code, entry)) };
}

/**
 * Checks a bundle's text as the platform's fetch does: the pinned engine compiles it, so a static
 * `import` or a syntax error is refused, and it exports one of the three functions.
 */
export async function checkBundle(code: string, name = 'the bundle'): Promise<Pick<Bundle, 'sha256' | 'exports'>> {
  const compiled = await compileBundle(code);
  if (!compiled.ok) {
    throw new BundleFailure(`${name} is not a bundle the engine compiles: ${compiled.error.message}`);
  }
  if (compiled.value.exports.length === 0) {
    throw new BundleFailure(`${name} exports none of beforeSave, beforeDelete and validate`);
  }
  return { sha256: sha256(code), exports: compiled.value.exports };
}
