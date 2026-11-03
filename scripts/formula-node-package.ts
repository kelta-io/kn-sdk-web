/** Build/check the committed optional Node entry; does not publish, tag or release packages. */
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { build } from 'vite';

const root = fileURLToPath(new URL('../', import.meta.url));
const packageRoot = join(root, 'packages/formula');
const destination = join(packageRoot, 'node');
const write = process.argv.includes('--write');
await mkdir(join(root, 'build'), { recursive: true });
const temporary = await mkdtemp(join(root, 'build/formula-node-'));
const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
async function files(directory: string, prefix = ''): Promise<string[]> {
  const entries = await readdir(directory, { withFileTypes: true });
  return (
    await Promise.all(
      entries.map(async (entry) =>
        entry.isDirectory()
          ? files(join(directory, entry.name), `${prefix}${entry.name}/`)
          : [`${prefix}${entry.name}`],
      ),
    )
  )
    .flat()
    .sort();
}
try {
  const manifest = JSON.parse(await readFile(join(packageRoot, 'wasm/manifest.json'), 'utf8'));
  for (const [name, expected] of Object.entries(manifest.files)) {
    if (digest(await readFile(join(packageRoot, 'wasm', name))) !== expected)
      throw new Error(`Formula WASM hash mismatch: ${name}`);
  }
  const output = join(temporary, 'node');
  await build({
    configFile: false,
    root,
    logLevel: 'silent',
    build: {
      outDir: output,
      emptyOutDir: true,
      target: 'es2023',
      ssr: true,
      lib: { entry: join(packageRoot, 'src/node.ts'), formats: ['es'] },
      rolldownOptions: {
        external: (id) => id.startsWith('node:') || id === '../wasm/core_formula_wasm.js',
        output: { entryFileNames: 'index.js', chunkFileNames: 'chunks/[name]-[hash].js' },
      },
    },
  });
  const source = await readFile(join(output, 'index.js'), 'utf8');
  if (source.includes(root) || !source.includes('../wasm/core_formula_wasm.js'))
    throw new Error('Node formula entry must retain a relative exact-WASM import');
  const config = ts.readConfigFile(join(root, 'tsconfig.json'), ts.sys.readFile);
  if (config.error) throw new Error(ts.flattenDiagnosticMessageText(config.error.messageText, '\n'));
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, root);
  const program = ts.createProgram([join(packageRoot, 'src/node.ts')], {
    ...parsed.options,
    noEmit: false,
    declaration: true,
    emitDeclarationOnly: true,
    declarationMap: false,
    types: ['node'],
    rootDir: packageRoot,
    outDir: join(output, 'types'),
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);
  if (diagnostics.some((item) => item.category === ts.DiagnosticCategory.Error))
    throw new Error(
      ts.formatDiagnosticsWithColorAndContext(diagnostics, {
        getCurrentDirectory: () => root,
        getCanonicalFileName: (name) => name,
        getNewLine: () => '\n',
      }),
    );
  const emitted = program.emit();
  if (emitted.diagnostics.some((item) => item.category === ts.DiagnosticCategory.Error))
    throw new Error('Formula declaration emit failed');
  await readFile(join(output, 'types/src/node.d.ts'));
  const sourceFiles = (await readdir(join(packageRoot, 'src')))
    .filter((name) => name.endsWith('.ts') && !name.endsWith('.test.ts'))
    .sort();
  const sources: Record<string, string> = {};
  for (const name of sourceFiles) sources[`src/${name}`] = digest(await readFile(join(packageRoot, 'src', name)));
  sources['scripts/formula-node-package.ts'] = digest(await readFile(join(root, 'scripts/formula-node-package.ts')));
  await writeFile(
    join(output, 'GENERATED.json'),
    `${JSON.stringify({ generator: 'scripts/formula-node-package.ts', typescript: ts.version, coreSource: manifest.sourceCommit, sources }, null, 2)}\n`,
  );
  if (write) {
    await rm(destination, { recursive: true, force: true });
    await cp(output, destination, { recursive: true });
  } else {
    const generated = await files(output);
    const committed = await files(destination);
    if (JSON.stringify(generated) !== JSON.stringify(committed))
      throw new Error('Formula Node file inventory is stale; run pnpm run build:formula-node');
    for (const name of generated)
      if (!(await readFile(join(output, name))).equals(await readFile(join(destination, name))))
        throw new Error(`Formula Node output is stale: ${name}`);
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}
