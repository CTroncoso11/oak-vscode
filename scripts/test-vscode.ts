import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { cp, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { downloadAndUnzipVSCode } from '@vscode/test-electron';
import { buildSuite } from './suite.ts';

/** Runs test/vscode in the VS Code of this computer: each group in a window and a profile of its own, at the same time. */
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const IN_MAC = '/Applications/Visual Studio Code.app/Contents/MacOS/Code';
/** VSCODE_VERSION asks for another version, like the oldest one that the extension takes. */
const VERSION = process.env.VSCODE_VERSION;
const VSCODE = process.env.VSCODE_PATH ?? (!VERSION && existsSync(IN_MAC) ? IN_MAC : await downloadAndUnzipVSCode(VERSION));
const GROUPS = ['text', 'drawing'];
const TIME_LIMIT_MS = 90_000;

// The folder has a short name: VS Code puts a socket in it, and their paths have a limit.
const folder = await mkdtemp(join(process.platform === 'win32' ? tmpdir() : '/tmp', 'oak-'));

/** GitHub shows it beside the job, also to who cannot read its log. */
function annotationOf(group: string, code: number | null, said: string): string {
  const lines = said.split(/\r?\n/);
  const failed = lines.flatMap((line, n) => (line.startsWith('  ✗') ? lines.slice(n, n + 3) : []));
  const text = [`exit code ${code}`, ...(failed.length > 0 ? failed : lines.slice(-25))].join('\n').slice(-3500);
  return `::error title=VS Code, ${group}::${text.replaceAll('%', '%25').replaceAll('\r', '%0D').replaceAll('\n', '%0A')}`;
}

/** The exit code, and what the tests say, without the notes that VS Code writes about itself. */
async function runGroup(group: string): Promise<number> {
  const { ELECTRON_RUN_AS_NODE: _node, ...env } = process.env;
  const profile = join(folder, group);
  const suite = join(folder, `${group}.cjs`);
  const project = join(profile, 'project');
  await buildSuite(suite, group);
  await cp(join(ROOT, 'test/vscode/project'), project, { recursive: true });
  const args = [project, `--extensionDevelopmentPath=${ROOT}`, `--extensionTestsPath=${suite}`, `--user-data-dir=${join(profile, 'u')}`, `--extensions-dir=${join(profile, 'e')}`];
  const child = spawn(VSCODE, [...args, '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--disable-telemetry', ...(process.platform === 'linux' ? ['--no-sandbox'] : [])], { env });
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
      if (!isGood && process.env.GITHUB_ACTIONS) console.log(annotationOf(group, code, said));
      resolve(code ?? 1);
    });
  });
}

try {
  process.exitCode = Math.max(...(await Promise.all(GROUPS.map(runGroup))));
} finally {
  await rm(folder, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
