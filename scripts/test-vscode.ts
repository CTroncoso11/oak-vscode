import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { rolldown } from 'rolldown';

/** Runs test/vscode in the VS Code of this computer: each group in a window and a profile of its own, at the same time. */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const VSCODE = process.env.VSCODE_PATH ?? '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
const GROUPS = ['text', 'drawing'];
const TIME_LIMIT_MS = 90_000;

// The folder has a short name: VS Code puts a socket in it, and their paths have a limit.
const folder = await mkdtemp(join(process.platform === 'win32' ? tmpdir() : '/tmp', 'oak-'));
const suite = join(folder, 'suite.cjs');

/** The exit code, and what the tests say, without the notes that VS Code writes about itself. */
function runGroup(group: string): Promise<number> {
  const { ELECTRON_RUN_AS_NODE: _node, ...env } = process.env;
  const profile = join(folder, group);
  const args = [`--extensionDevelopmentPath=${ROOT}`, `--extensionTestsPath=${suite}`, `--user-data-dir=${join(profile, 'u')}`, `--extensions-dir=${join(profile, 'e')}`];
  const child = spawn(VSCODE, [...args, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--disable-telemetry'], { env: { ...env, OAK_GROUP: group } });
  let said = '';
  child.stdout.on('data', (data: Buffer) => (said += data.toString()));
  child.stderr.on('data', (data: Buffer) => (said += data.toString()));
  const timer = setTimeout(() => child.kill('SIGKILL'), TIME_LIMIT_MS);
  return new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('close', (code) => {
      clearTimeout(timer);
      const isGood = code === 0;
      console.log(`${group}\n${isGood ? said.split('\n').filter((line) => line.startsWith('  ✓')).join('\n') : said}`);
      resolve(code ?? 1);
    });
  });
}

try {
  const build = await rolldown({ input: join(ROOT, 'test/vscode/suite.ts'), platform: 'node', external: ['vscode'] });
  await build.write({ file: suite, format: 'cjs' });
  await build.close();
  process.exitCode = Math.max(...(await Promise.all(GROUPS.map(runGroup))));
} finally {
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
