import { copyFile, cp, mkdir, rm, stat } from 'node:fs/promises';
import { basename, join } from 'node:path';
import { rolldown, type InputOptions, type OutputOptions, type Plugin } from 'rolldown';
import { OAK, ROOT, engine } from '../build/engine.ts';

const DIST = join(ROOT, 'dist');

/** The extension reads the other files of the engine; the preview has it inside, and only shares the icons. */
const NOT_USED = new Set(['embedded.js', 'oak-format.js', 'react.js']);

/** In a browser the icons come one file at a time, and the layout for Node is not used. */
const partsForWeb: Plugin = {
  name: 'oak-parts-for-web',
  resolveId(source) {
    if (source.endsWith('/icons.js')) return join(ROOT, 'src/worker/icons.ts');
    return source.endsWith('/elk-node.js') ? '\0oak-nothing' : null;
  },
  load: (id) => (id === '\0oak-nothing' ? 'export default "";' : null),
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
  bundle({ input: join(ROOT, 'src/node.ts'), platform: 'node', plugins: [engine()], external: ['vscode'], resolve: { mainFields: ['module', 'main'] } }, { file: join(DIST, 'extension.cjs'), format: 'cjs' }),
  bundle({ input: join(ROOT, 'src/web.ts'), platform: 'browser', plugins: [engine()], external: ['vscode'] }, { file: join(DIST, 'extension.web.cjs'), format: 'cjs' }),
  bundle({ input: join(ROOT, 'src/worker/web.ts'), platform: 'browser', plugins: [partsForWeb], transform: { define: { 'import.meta.url': '"https://oak.invalid/"' } } }, { file: join(DIST, 'markdown-worker.web.js'), format: 'iife' }),
  bundle({ input: join(ROOT, 'src/page/preview.ts'), platform: 'browser' }, { file: join(DIST, 'preview.js'), format: 'es' }),
  bundle({ input: join(ROOT, 'src/worker/node.ts'), platform: 'node', external: ['oak-format'] }, { file: join(DIST, 'markdown-worker.js'), format: 'es', paths: { 'oak-format': './engine/index.js' } }),
  copyFile(join(ROOT, 'src/page/preview.css'), join(DIST, 'preview.css')),
  cp(OAK, join(DIST, 'engine'), { recursive: true, filter: (path) => !path.endsWith('.d.ts') && !NOT_USED.has(basename(path)) }),
]);
// The notices of the libraries stay beside the engine; this copy is where a person looks first.
await copyFile(join(OAK, 'THIRD_PARTY.md'), join(DIST, 'THIRD_PARTY.md'));
for (const file of ['extension.cjs', 'extension.web.cjs', 'preview.js']) console.log(`${file}  ${((await stat(join(DIST, file))).size / 1e6).toFixed(2)} MB`);
