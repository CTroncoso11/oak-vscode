import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

/** Makes the file of tests that VS Code runs, with one group of them or with all. */
export async function buildSuite(file: string, group = ''): Promise<void> {
  const build = await rolldown({
    input: join(fileURLToPath(new URL('..', import.meta.url)), 'test/vscode/suite.ts'),
    platform: 'browser',
    external: ['vscode'],
    transform: { define: { OAK_GROUP: JSON.stringify(group) } },
  });
  await build.write({ file, format: 'cjs' });
  await build.close();
}
