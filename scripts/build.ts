import { copyFile, cp, mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown, type InputOptions, type OutputOptions, type Plugin } from 'rolldown';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const DIST = join(ROOT, 'dist');
const OAK = dirname(fileURLToPath(import.meta.resolve('oak-format')));

/** Node reads these files; the preview has the engine inside, and only shares the icons. */
const NOT_FOR_NODE = new Set(['elk.wasm', 'embedded.js', 'oak-format.js', 'react.js']);

const PLATFORM = /[\\/]platform[\\/]index\.js$/;
const ourPlatform: Plugin = {
  name: 'oak-platform',
  async resolveId(source, importer) {
    if (!source.endsWith('platform/index.js')) return null;
    const found = await this.resolve(source, importer, { skipSelf: true });
    return found && PLATFORM.test(found.id) ? join(ROOT, 'src/platform.ts') : found;
  },
};

async function bundle(input: InputOptions, output: OutputOptions): Promise<void> {
  const build = await rolldown(input);
  await build.write({ minify: true, codeSplitting: false, ...output });
  await build.close();
}

await rm(DIST, { recursive: true, force: true });
await mkdir(DIST, { recursive: true });
await Promise.all([
  // The CommonJS file of jsonc-parser asks for its parts in a way that no bundler follows, so its modules go first.
  bundle({ input: join(ROOT, 'src/extension.ts'), platform: 'node', plugins: [ourPlatform], external: ['vscode'], resolve: { mainFields: ['module', 'main'] } }, { file: join(DIST, 'extension.cjs'), format: 'cjs' }),
  bundle({ input: join(ROOT, 'src/page/preview.ts'), platform: 'browser' }, { file: join(DIST, 'preview.js'), format: 'es' }),
  bundle({ input: join(ROOT, 'src/markdown-worker.ts'), platform: 'node', external: ['oak-format'] }, { file: join(DIST, 'markdown-worker.js'), format: 'es', paths: { 'oak-format': './engine/index.js' } }),
  copyFile(join(ROOT, 'src/page/preview.css'), join(DIST, 'preview.css')),
  cp(OAK, join(DIST, 'engine'), { recursive: true, filter: (path) => !path.endsWith('.d.ts') && !NOT_FOR_NODE.has(basename(path)) }),
]);
// The notices of the libraries stay beside the engine; this one says so where a person looks first.
await writeFile(join(DIST, 'THIRD_PARTY.md'), await readFile(join(OAK, 'THIRD_PARTY.md')));
for (const file of ['extension.cjs', 'preview.js']) console.log(`${file}  ${((await stat(join(DIST, file))).size / 1e6).toFixed(2)} MB`);
