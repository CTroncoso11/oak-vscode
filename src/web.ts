import { Uri, workspace, type ExtensionContext } from 'vscode';
import type { StartDrawer } from './drawer.ts';
import { start, type OakExtension } from './extension.ts';
import type { FromWorker, ToWorker } from './worker/web.ts';

/** VS Code in a browser: there is no Node, and the files of the extension are read through VS Code. */
export function activate(context: ExtensionContext): OakExtension {
  const read = (path: string): Thenable<Uint8Array> => workspace.fs.readFile(Uri.joinPath(context.extensionUri, 'dist', path));

  const startDrawer: StartDrawer = ({ answer, broken }) => {
    const worker = Promise.resolve(read('markdown-worker.web.js')).then((code) => {
      const address = URL.createObjectURL(new Blob([Uint8Array.from(code)], { type: 'text/javascript' }));
      const started = new Worker(address);
      const say = (message: ToWorker): void => started.postMessage(message);
      started.onmessage = ({ data }: MessageEvent<FromWorker>) => {
        if (data.type === 'answer') answer(data.key, data.answer);
        if (data.type === 'file') {
          const { name } = data;
          read(`engine/${name}`).then(
            (file) => say({ type: 'file', name, data: file }),
            () => say({ type: 'file', name }),
          );
        }
      };
      started.onerror = ({ message }) => broken(message);
      return { say, stop: () => (started.terminate(), URL.revokeObjectURL(address)) };
    });
    worker.catch((error: unknown) => broken(String(error)));
    const ignore = (): void => undefined;
    return {
      draw: (key, job) => void worker.then(({ say }) => say({ type: 'draw', key, job }), ignore),
      dispose: () => void worker.then(({ stop }) => stop(), ignore),
    };
  };
  return start(context, startDrawer);
}
