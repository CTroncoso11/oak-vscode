import type { FromWorker } from './web.ts';

/** A file of the engine: its layout or some of its icons. */
export type FileName = 'elk.wasm' | `icons/${number}.js`;

interface Asked {
  file: Promise<Uint8Array>;
  hear(data: Uint8Array | undefined): void;
}

const asked = new Map<FileName, Asked>();

/** A file of the extension. Only the extension can read them, so this thread asks for it, once. */
export function ask(name: FileName): Promise<Uint8Array> {
  const known = asked.get(name);
  if (known) return known.file;
  let hearIt: Asked['hear'] = () => undefined;
  const file = new Promise<Uint8Array>((resolve, reject) => {
    hearIt = (data) => (data ? resolve(data) : reject(new Error(`There is no ${name}.`)));
  });
  asked.set(name, { file, hear: hearIt });
  const message: FromWorker = { type: 'file', name };
  self.postMessage(message);
  return file;
}

export function hear(name: FileName, data: Uint8Array | undefined): void {
  asked.get(name)?.hear(data);
  // One that did not come is asked again the next time.
  if (!data) asked.delete(name);
}
