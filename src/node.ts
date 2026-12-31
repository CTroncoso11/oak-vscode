import { Worker } from 'node:worker_threads';
import { Uri, type ExtensionContext } from 'vscode';
import type { DrawAnswer, StartDrawer } from './drawer.ts';
import { start, type OakExtension } from './extension.ts';

export function activate(context: ExtensionContext): OakExtension {
  const startDrawer: StartDrawer = ({ answer, broken }) => {
    const worker = new Worker(Uri.joinPath(context.extensionUri, 'dist/markdown-worker.js').fsPath);
    worker.unref();
    worker.on('message', (said: { key: string; answer: DrawAnswer }) => answer(said.key, said.answer));
    worker.on('error', ({ message }) => broken(message));
    return { draw: (key, job) => worker.postMessage({ key, job }), dispose: () => void worker.terminate() };
  };
  return start(context, startDrawer);
}
