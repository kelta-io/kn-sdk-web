/** Build a local Node-consumable SDK candidate; this does not tag, publish or release it. */
import { execFileSync } from 'node:child_process';
import { chmod, copyFile, mkdir, mkdtemp, readdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = join(root, 'packages/sdk/src');
const destination = join(root, 'build/sdk-node');
await mkdir(join(root, 'build'), { recursive: true });
const output = await mkdtemp(join(root, 'build/sdk-node-'));
try {
  const entries = {
    index: join(source, 'index.ts'),
    react: join(source, 'react.ts'),
    codegen: join(source, 'codegen/index.ts'),
    cli: join(source, 'codegen/cli.ts'),
  };
  await build({
    configFile: false,
    root,
    logLevel: 'silent',
    build: {
      outDir: join(output, 'dist'),
      emptyOutDir: true,
      target: 'es2023',
      ssr: true,
      lib: { entry: entries, formats: ['es'] },
      rolldownOptions: {
        external: [/^node:/, /^react(?:\/|$)/, '@tanstack/react-query'],
        output: {
          entryFileNames: '[name].js',
          chunkFileNames: 'chunks/[name]-[hash].js',
          banner: (chunk) => (chunk.name === 'cli' ? '#!/usr/bin/env node\n' : ''),
        },
      },
    },
  });
  const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const program = ts.createProgram(Object.values(entries), {
    ...parsed.options,
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    declarationMap: false,
    types: ['node'],
    rootDir: source,
    outDir: join(output, 'types'),
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.some((item) => item.category === ts.DiagnosticCategory.Error)) {
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCurrentDirectory: () => root,
        getCanonicalFileName: (name) => name,
        getNewLine: () => '\n',
      }),
    );
  }
  await rm(join(output, 'types'), { recursive: true, force: true });
  const emitted = program.emit();
  if (emitted.diagnostics.some((item) => item.category === ts.DiagnosticCategory.Error)) {
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(emitted.diagnostics, {
        getCurrentDirectory: () => root,
        getCanonicalFileName: (name) => name,
        getNewLine: () => '\n',
      }),
    );
  }
  // `@kn/protocol` is a workspace package (kn-dev spec ops/monorepo D6), not a dependency a Node
  // consumer installs: ship its declarations as `types/protocol.d.ts` and point every import at it.
  // It holds types only, so its source is a valid declaration file.
  await copyFile(fileURLToPath(import.meta.resolve('@kn/protocol')), join(output, 'types/protocol.d.ts'));
  for (const file of await readdir(join(output, 'types'), { recursive: true })) {
    if (!file.endsWith('.d.ts') || file === 'protocol.d.ts') continue;
    const path = join(output, 'types', file);
    const text = await readFile(path, 'utf8');
    if (!text.includes("'@kn/protocol'")) continue;
    const target = relative(dirname(path), join(output, 'types/protocol.js'));
    await writeFile(path, text.replaceAll("'@kn/protocol'", `'${target.startsWith('.') ? target : `./${target}`}'`));
  }
  // TypeScript marks JSON inputs skipped during declaration-only emit. Verify the required
  // declarations instead of treating that non-error flag as a failed package build.
  for (const file of ['index', 'react', 'codegen/index', 'codegen/cli']) {
    await readFile(join(output, 'types', `${file}.d.ts`));
  }
  const original = JSON.parse(await readFile(join(root, 'packages/sdk/package.json'), 'utf8'));
  const exports = Object.fromEntries(
    Object.entries({ '.': 'index', './react': 'react', './codegen': 'codegen' }).map(([key, name]) => [
      key,
      { types: `./types/${name === 'codegen' ? 'codegen/index' : name}.d.ts`, default: `./dist/${name}.js` },
    ]),
  );
  await mkdir(output, { recursive: true });
  await writeFile(
    join(output, 'package.json'),
    `${JSON.stringify(
      {
        name: original.name,
        version: original.version,
        private: true,
        type: 'module',
        license: original.license,
        description: original.description,
        sideEffects: false,
        engines: { node: '>=24' },
        exports,
        bin: { 'kn-sdk-types': './dist/cli.js' },
        files: ['dist', 'types', 'PROVENANCE.json', 'LICENSE'],
        peerDependencies: original.peerDependencies,
        peerDependenciesMeta: original.peerDependenciesMeta,
      },
      null,
      2,
    )}\n`,
  );
  await copyFile(join(root, 'LICENSE'), join(output, 'LICENSE'));
  await chmod(join(output, 'dist/cli.js'), 0o755);
  await writeFile(
    join(output, 'PROVENANCE.json'),
    `${JSON.stringify(
      {
        repository: 'kelta-io/kn-sdk-web',
        commit: execFileSync('git', ['rev-parse', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim(),
        dirty:
          execFileSync(
            'git',
            [
              'status',
              '--porcelain',
              '--untracked-files=no',
              '--',
              'packages/sdk',
              'scripts/sdk-node-package.ts',
              'package.json',
            ],
            { cwd: root, encoding: 'utf8' },
          ).trim() !== '',
      },
      null,
      2,
    )}\n`,
  );
  await rm(destination, { recursive: true, force: true });
  await rename(output, destination);
  console.log('Built local SDK candidate in build/sdk-node (no publish/tag/release)');
} finally {
  await rm(output, { recursive: true, force: true });
}
