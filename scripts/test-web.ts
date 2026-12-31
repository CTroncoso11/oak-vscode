import { mkdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runTests } from '@vscode/test-web';
import { buildSuite } from './suite.ts';

/** Runs test/vscode in the VS Code of the browser, as in vscode.dev. The first time it downloads it. OAK_GROUP asks for one group. */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const KEPT = join(ROOT, '.vscode-test-web');

// The server of the tests only gives the files of the extension, so the suite is made inside.
const suite = join(ROOT, 'dist-test/suite.cjs');
await mkdir(KEPT, { recursive: true });
try {
  await buildSuite(suite, process.env.OAK_GROUP);
  await runTests({
    browserType: 'chromium',
    headless: true,
    quality: 'stable',
    extensionDevelopmentPath: ROOT,
    extensionTestsPath: suite,
    folderPath: join(ROOT, 'test/vscode/project'),
    testRunnerDataDir: KEPT,
    hideServerLog: true,
  });
} finally {
  await rm(join(ROOT, 'dist-test'), { recursive: true, force: true });
}
