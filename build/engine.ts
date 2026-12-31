import { readdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const ROOT = fileURLToPath(new URL('..', import.meta.url));
export const OAK = dirname(fileURLToPath(import.meta.resolve('oak-format')));

/** What rolldown and Vite have in common, so that the tests read texts with the same engine as the extension. */
interface CommonPlugin {
  name: string;
  enforce: 'pre';
  resolveId(source: string, importer?: string): string | null;
  load(id: string): Promise<string | null>;
}

const isObject = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** The icons that the engine has, from its own files, so that the extension never offers one that it cannot draw nor refuses one that it can. */
async function iconsCode(): Promise<string> {
  const folder = join(OAK, 'icons');
  const files = (await readdir(folder)).filter((file) => file.endsWith('.js'));
  const shards = await Promise.all(files.map(async (file): Promise<unknown> => (await import(pathToFileURL(join(folder, file)).href)).default));
  const entries = shards.flatMap((shard) => Object.entries(isObject(shard) ? shard : {})).sort(([a], [b]) => (a < b ? -1 : 1));
  const brands: [slug: string, title: string][] = [];
  const names: Record<string, string[]> = {};
  for (const [name, entry] of entries) {
    const [, family = '', own = ''] = /^([^:]*):(.*)$/.exec(name) ?? [];
    if (/\s/.test(own) || family === '') throw new Error(`The name of an icon is not as the others: ${name}`);
    (names[family] ??= []).push(own);
    const icon = isObject(entry) ? entry.icon : undefined;
    if (isObject(icon) && icon.kind === 'brand' && typeof icon.title === 'string') brands.push([own, icon.title]);
  }
  const lists = Object.fromEntries(Object.entries(names).map(([family, own]) => [family, own.join(' ')]));
  return `export const brands = ${JSON.stringify(brands)};\nexport const names = ${JSON.stringify(lists)};`;
}

const ICONS = 'virtual:oak-icons';

/** Reads the texts without the parts of Node, and gives the lists of icons. */
export const engine = (): CommonPlugin => ({
  name: 'oak-engine',
  enforce: 'pre',
  resolveId(source, importer) {
    if (source === ICONS) return `\0${ICONS}`;
    const isPlatform = source.endsWith('platform/index.js') && importer?.includes('oak-format');
    return isPlatform ? join(ROOT, 'src/platform.ts') : null;
  },
  load: async (id) => (id === `\0${ICONS}` ? iconsCode() : null),
});
