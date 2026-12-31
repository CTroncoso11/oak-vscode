import type { Platform } from 'oak-format/engine/platform/types.js';

const notHere = (): never => {
  throw new Error('This part of the engine only reads texts: the drawings are made in the preview and in the Markdown worker.');
};

/** The build puts it in place of the platform of Node, so that the extension carries no layout engine. Reading a text asks nothing of it. */
export const platform: Platform = {
  theme: notHere,
  icons: { resolve: () => undefined, symbol: () => undefined },
  elk: notHere,
  lang: { run: (_lang, draw) => draw(), current: () => undefined },
  files: { read: notHere, resolve: notHere },
};
