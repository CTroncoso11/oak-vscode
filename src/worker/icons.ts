import { ask } from './files.ts';

/* The build puts it in place of the list of files of icons of the engine, which would come whole. */
const FILES = 256;
const FILE_START = 'export default ';

/** Read as data, and never run. */
async function iconsOf(n: number): Promise<{ default: unknown }> {
  const text = new TextDecoder().decode(await ask(`icons/${n}.js`));
  return { default: JSON.parse(text.slice(text.indexOf(FILE_START) + FILE_START.length).replace(/;\s*$/, '')) };
}

export const shards = Array.from({ length: FILES }, (_, n) => () => iconsOf(n));
